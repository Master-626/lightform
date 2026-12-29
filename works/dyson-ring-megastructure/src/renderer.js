'use strict';
function renderer(canvas) {
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false,preserveDrawingBuffer:false});
  if(!gl) throw Error('WebGL2 is required. Enable hardware acceleration or try another browser.');
  const floating=gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const rangeScale=floating?1:1/8;
  function program(vertex,fragment) {
    const p=gl.createProgram();
    function attach(type,code){
      const s=gl.createShader(type);
      gl.shaderSource(s,code);
      gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(p,s);
      gl.deleteShader(s);
    }
    attach(gl.VERTEX_SHADER,vertex);attach(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const props={};
    for(let i=0; i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS); i++){
      const {name,type}=gl.getActiveUniform(p,i);
      props[name]={type,loc:gl.getUniformLocation(p,name)};
    }
    return {program:p,props};
  }
  const sky=program(fullscreen,skyFrag), dots=program(starVert,starFrag), hullShader=program(ringVert,ringFrag),
        fleet=program(shipVert,shipFrag), blur=program(fullscreen,blurFrag), down=program(fullscreen,downFrag),
        scatter=program(fullscreen,raysFrag),tone=program(fullscreen,toneFrag),aa=program(fullscreen,aaFrag);
  function array(data,attrs,stride,instance=false) {
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    for(const [i,size,start] of attrs){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,size,gl.FLOAT,false,stride*4,start*4);
      if(instance) gl.vertexAttribDivisor(i,1);
    }
    return data.length/stride;
  }
  const ring=gl.createVertexArray();
  gl.bindVertexArray(ring);
  const verts=[],idx=[];
  for(let axis=0;axis<3;axis++) for(const sign of [1,-1]){
    const n=verts.length/6;
    for(let j=0;j<4;j++){
      const p=[0,0,0],normal=[0,0,0];
      normal[axis]=sign;
      p[axis]=sign*.5;p[(axis+1)%3]=((j&1)-.5)*sign;p[(axis+2)%3]=(j>>1)-.5;
      verts.push(...p,...normal);
    }
    idx.push(n,n+1,n+2,n+2,n+1,n+3);
  }
  array(new Float32Array(verts),[[0,3,0],[1,3,3]],6);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(idx),gl.STATIC_DRAW);
  const parts=array(buildRing(),[[2,4,0],[3,4,4],[4,1,8]],9,true);
  const starfield=gl.createVertexArray();
  gl.bindVertexArray(starfield);
  const points=array(stars(),[[0,3,0],[1,3,3]],6);
  const ships=gl.createVertexArray();
  gl.bindVertexArray(ships);
  const trails=array(convoys(),[[0,4,0],[1,3,4]],7,true);
  gl.bindVertexArray(null);

  function texture(w,h,format,type,bytes=null,mips=false) {
    const tex=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,format===gl.RG8?gl.RG:gl.RGBA,type,bytes);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    if(!bytes) {
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    }
    if(mips)gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }
  const noiseMap=texture(256,256,gl.RG8,gl.UNSIGNED_BYTE,noiseTable());
  const hull=texture(1024,1024,gl.RGBA8,gl.UNSIGNED_BYTE,hullTile(),true);
  const buffers=[];
  function target(w,h,depth=false,hdr=true){
    w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));
    const f=gl.createFramebuffer(), useFloat=hdr&&floating;
    gl.bindFramebuffer(gl.FRAMEBUFFER,f);
    const tex=texture(w,h,useFloat?gl.RGBA16F:gl.RGBA8,useFloat?gl.HALF_FLOAT:gl.UNSIGNED_BYTE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
    let z;
    if(depth){
      z=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,z);
      gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,w,h);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,z,0);
    }
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Render target unavailable');
    const obj={w,h,f,tex,z,pixel:[1/w,1/h]};
    buffers.push(obj);
    return obj;
  }
  let main,ldr,volume,soft,levels,screen;
  function resize(width,height,scale) {
    const w=Math.max(2,Math.round(width*scale)),h=Math.max(2,Math.round(height*scale));
    if(main?.w===w && main.h===h && canvas.width===width && canvas.height===height) return;
    if(canvas.width!==width) canvas.width=width;
    if(canvas.height!==height) canvas.height=height;
    screen={w:width,h:height,f:null};
    for(const b of buffers) {
      gl.deleteTexture(b.tex);gl.deleteFramebuffer(b.f);if(b.z)gl.deleteTexture(b.z);
    }
    buffers.length=0;
    main=target(w,h,true);
    ldr=target(w,h,false,false);
    volume=target(w/3,h/3,false,false);
    soft=target(w/3,h/3,false,false);
    levels=Array.from({length:5},(_,i)=>{
      let k=2**(i+1);
      return [target(w/k,h/k),target(w/k,h/k)];
    });
  }
  // Limit outstanding work to one frame. On a slow device this keeps
  // input responsive and lets the governor measure completed frames.
  let shared, fence;
  function ready(){
    if(!fence) return true;
    if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED) return false;
    gl.deleteSync(fence);
    fence=null;
    return true;
  }
  function pass(p,b,values,vao=null){
    gl.useProgram(p.program);
    gl.bindVertexArray(vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER,b.f);
    gl.viewport(0,0,b.w,b.h);
    let slot=0;
    for(const name in p.props){
      const {type,loc}=p.props[name], value=values[name]??shared[name];
      switch(type) {
        case gl.FLOAT:gl.uniform1f(loc,value);break;
        case gl.FLOAT_VEC2:gl.uniform2fv(loc,value);break;
        case gl.FLOAT_VEC3:gl.uniform3fv(loc,value);break;
        case gl.INT:gl.uniform1i(loc,value);break;
        case gl.SAMPLER_2D:
          gl.activeTexture(gl.TEXTURE0+slot);
          gl.bindTexture(gl.TEXTURE_2D,value.tex??value);
          gl.uniform1i(loc,slot++);break;
      }
    }
    if(!vao)gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function draw(cam,t,opts){
    const {eye,rightDir,front,up,lens,offset}=cam;
    const aspect=main.w/main.h, forward=dot(mul(eye,-1),front);
    const pos=Math.max(.02,(forward+Math.hypot(...eye))*.5);
    const source=[.5+.5*(offset[0]-dot(eye,rightDir)*lens/pos/aspect),.5+.5*(offset[1]-dot(eye,up)*lens/pos)];
    shared={eye,rightDir,front,up,lens,offset,size:[main.w,main.h],t,source,radius:.5*SUN*lens/pos,sunRadius:SUN,
       rangeScale,spin:t*.009,noiseMap,hull,moon:[11.1,-7.35,-.9], ...opts};
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
    gl.bindFramebuffer(gl.FRAMEBUFFER,main.f);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    pass(sky,main,{});
    gl.enable(gl.CULL_FACE);
    pass(hullShader,main,{},ring);
    gl.drawElementsInstanced(gl.TRIANGLES,36,gl.UNSIGNED_SHORT,0,parts);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);gl.enable(gl.BLEND);
    gl.blendFuncSeparate(floating?gl.ONE:gl.ONE_MINUS_DST_COLOR,gl.ONE,gl.ZERO,gl.ONE);
    pass(dots,main,{},starfield);gl.drawArrays(gl.POINTS,0,points);
    if(opts.traffic) {
      pass(fleet,main,{},ships);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,trails);
    }
    gl.disable(gl.BLEND);gl.depthMask(true);gl.disable(gl.DEPTH_TEST);
    let prev=main;
    for(let i=0;i<levels.length;i++){
      const [a,b]=levels[i];
      pass(down,a,{src:prev,pixel:prev.pixel,first:i===0?1:0});
      pass(blur,b,{src:a,stepUV:[1/a.w,0]});
      pass(blur,a,{src:b,stepUV:[0,1/a.h]});
      shared['b'+i]=a;prev=a;
    }
    const rays=opts.rays*clamp(forward/SUN,0,1);
    if(rays>0){
      pass(scatter,volume,{src:main,depthMap:main.z,steps:main.w<850?22:36});
      // Smooth the point-source penumbra at one third resolution.
      pass(blur,soft,{src:volume,stepUV:[.43/volume.w,0]});
      pass(blur,volume,{src:soft,stepUV:[0,.43/volume.h]});
    }
    pass(tone,ldr,{src:main,scatter:volume,rays});
    pass(aa,screen,{src:ldr,pixel:ldr.pixel});
    if(fence) gl.deleteSync(fence);
    fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    gl.flush();
  }
  return {resize,draw,ready,parts,trails,hdr:!!floating,error:()=>gl.getError()};
}
