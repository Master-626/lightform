import {add,cross,unit,makeWorld,randomSource} from './world.js';
import {makeNoise,makePlume,makeSpectrum,grid,spanGrid,warpLimit,size} from './fire.js';
import {timberline} from './forest.js';
import * as scene from './scene.js';
import * as volume from './volume.js';

export function renderer(canvas,seed,assets={}){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true});
  if(!gl||!gl.getExtension('EXT_color_buffer_float'))throw Error('This scene needs WebGL 2 with floating point render targets.');
  const {TEXTURE_2D:T,TEXTURE_3D:V,FRAMEBUFFER:F,ARRAY_BUFFER:A,DEPTH_TEST:D}=gl;
  const limit=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
  const [maxWidth,maxHeight]=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  if(limit<1024||gl.getParameter(gl.MAX_3D_TEXTURE_SIZE)<Math.max(...grid)||
     gl.getParameter(gl.MAX_DRAW_BUFFERS)<2)throw Error('This display cannot fit the scene buffers.');
  function program(vs,fs){
    const p=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src);gl.compileShader(shader);
      gl.attachShader(p,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)){
      const errors=gl.getAttachedShaders(p).map(s=>gl.getShaderInfoLog(s));
      throw Error(errors.join(' ')+gl.getProgramInfoLog(p));
    }
    const uniforms={};
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      let u=gl.getActiveUniform(p,i);
      uniforms[u.name]=gl.getUniformLocation(p,u.name);
    }
    return {p,uniforms};
  }
  const screen=fs=>program(scene.plane,fs);
  const shadow=program(scene.shadowVS,scene.shadowFS),solid=program(scene.objectVS,scene.objectFS);
  const sky=screen(scene.skyFS),focus=screen(scene.focusFS),march=screen(volume.march);
  const resolve=screen(volume.resolve);
  const embers=program(volume.sparkVS,volume.sparkFS),down=screen(volume.down),grade=screen(volume.grade);
  function texture(type=T,repeat=false){
    const t=gl.createTexture();
    if(!t)throw Error('Unable to allocate graphics memory.');
    gl.bindTexture(type,t);
    for(const wrap of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])
      gl.texParameteri(type,wrap,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
    for(const prop of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(type,prop,gl.LINEAR);
    return {t,type};
  }
  const noiseTex=texture(V,true);
  gl.texImage3D(V,0,gl.RGBA8,64,64,64,0,gl.RGBA,gl.UNSIGNED_BYTE,makeNoise(seed));
  const plume=texture(V),simulate=makePlume(seed);
  gl.texStorage3D(V,1,gl.RG8,...grid);
  const spans=texture();
  gl.texStorage2D(T,1,gl.RG8,...spanGrid);
  const blackbody=texture();
  gl.texImage2D(T,0,gl.RGBA16F,256,1,0,gl.RGBA,gl.FLOAT,makeSpectrum());
  const forest=texture();
  // Restore the exact raster used at startup. Repainting fine twigs with a
  // different canvas backend can change the paused frame after a GPU reset.
  if(!assets.forest||assets.forest.width>limit)assets.forest=timberline(seed,limit);
  gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,assets.forest);
  function target(w,h,layers=1,depth=false){
    const fb=gl.createFramebuffer(),colors=[],attachments=[];
    let rb=null;
    function dispose(){
      colors.forEach(o=>gl.deleteTexture(o.t));
      if(fb)gl.deleteFramebuffer(fb);
      if(rb)gl.deleteRenderbuffer(rb);
    }
    try{
      if(!fb)throw Error('Unable to allocate a framebuffer.');
      gl.bindFramebuffer(F,fb);
      for(let i=0;i<layers;i++){
        colors.push(texture());attachments.push(gl.COLOR_ATTACHMENT0+i);
        gl.texStorage2D(T,1,gl.RGBA16F,w,h);
        gl.framebufferTexture2D(F,attachments[i],T,colors[i].t,0);
      }
      gl.drawBuffers(attachments);
      if(depth){
        rb=gl.createRenderbuffer();
        if(!rb)throw Error('Unable to allocate a depth buffer.');
        gl.bindRenderbuffer(gl.RENDERBUFFER,rb);
        gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
        gl.framebufferRenderbuffer(F,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);
      }
      const status=gl.checkFramebufferStatus(F);
      if(gl.getError()!==gl.NO_ERROR||status!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete render target');
      return {fb,colors,w,h,dispose};
    }catch(e){
      dispose();throw e;
    }
  }
  const global={noiseTex,plume,spans,warpLimit,box:size,blackbody,forest};
  function pass(shader,dst,params={},mesh=null){
    const {p,uniforms}=shader;
    gl.bindFramebuffer(F,dst?.fb||null);gl.viewport(0,0,dst?.w||canvas.width,dst?.h||canvas.height);
    gl.useProgram(p);
    let slot=0;
    for(const [name,loc] of Object.entries(uniforms)){
      const v=params[name]??global[name];
      if(v===undefined)continue;
      if(v.t){
        gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(v.type,v.t);gl.uniform1i(loc,slot++);
      }else if(typeof v==='number')gl.uniform1f(loc,v);
      else gl['uniform'+v.length+'fv'](loc,v);
    }
    gl.bindVertexArray(mesh);
    if(mesh===world){
      gl.enable(D);gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES,indexCount,gl.UNSIGNED_INT,0);gl.disable(D);
    }else if(mesh===points)gl.drawArraysInstanced(gl.TRIANGLES,0,6,sparkCount);
    else gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindVertexArray(null);
  }
  function layout(widths,divisor=0){
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(A,gl.createBuffer());
    let offset=0;
    const stride=widths.reduce((a,b)=>a+b)*4;
    widths.forEach((width,i)=>{
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,width,gl.FLOAT,false,stride,offset);
      gl.vertexAttribDivisor(i,divisor);offset+=4*width;
    });
    return vao;
  }
  const world=layout([3,3,4,3]);
  const data=makeWorld(seed),indexCount=data.indices.length;
  gl.bufferData(A,data.vertices,gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data.indices,gl.STATIC_DRAW);
  const points=layout([4,4],1),sparkBuffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
  const pointData=new Float32Array(8*700);
  let sparkCount=0;
  gl.bindVertexArray(null);
  const shadowBuffer=target(1024,1024,1,true);
  gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT);
  pass(shadow,shadowBuffer,{},world);global.shadows=shadowBuffer.colors[0];
  let bg,frame,raw,levels=[],layoutKey,steps;
  const cameras={
    // Eye, aim point, vertical half-angle tangent and projected foot of the stone ring.
    clearing:[[0,1.43,4.94],[0,.80,0],.389,.82],
    close:[[-1.4,1.51,3.56],[0,.96,0],.407,.977],
    low:[[1.34,.72,4.03],[0,.9,0],.368,.89]
  };
  function resize(camera,q,width,height,bottom,level){
    if(width<1||height<1)return;
    const maxPixels=({auto:1350000,low:480000,high:2100000,ultra:4300000})[q];
    const scale=q==='auto'?[1,.83,.67][level]:1;
    const ratio=Math.min(devicePixelRatio,Math.sqrt(maxPixels/(width*height)))*scale;
    const [eye,center,fov,foot]=cameras[camera];
    const look=unit(add(center,eye,-1)),right=unit(cross(look,[0,1,0])),up=cross(right,look);
    const aspect=Math.max(1,.85*height/width);
    // Fit the stone ring above the controls, holding the flame tips near their
    // original height with an off-axis projection shared by meshes and rays.
    const room=1-bottom/height-.016;
    const fit=Math.max(.68,Math.min(1,(room-.06)/(.44+(foot-.5)/aspect)));
    const lift=.88*(1-fit);
    steps=q==='auto'?[55,42,32][level]:{low:30,high:78,ultra:108}[q];

    // Stage replacements while the last complete frame is still present.
    // Fall back to a smaller buffer on memory pressure, without changing CSS.
    let factor=Math.min(ratio,limit/width,limit/height,maxWidth/width,maxHeight/height);
    for(let attempt=0;attempt<3;attempt++,factor*=.68){
      const w=Math.max(1,Math.round(width*factor)),h=Math.max(1,Math.round(height*factor));
      const key=[camera,w,h,aspect,fit].join('/');
      if(key===layoutKey)return;
      const span=fov*aspect/fit;
      const cameraData={eye,look,right,up,lift,lens:[span*w/h,span],texel:[1/w,1/h]};
      const staged=[];
      function allocate(...args){
        const t=target(...args);staged.push(t);
        return t;
      }
      try{
        // At small output sizes give thin foliage more coverage in the
        // cached scene only. Keep the per-frame ray and bloom budget intact.
        const coverage=Math.min(attempt?1:1.4,Math.max(1,Math.sqrt(720000/(w*h))),
          limit/w,limit/h,maxWidth/w,maxHeight/h);
        const g=allocate(Math.round(w*coverage),Math.round(h*coverage),2,true);
        const focused=allocate(w,h,2);
        pass(sky,g,cameraData);
        pass(solid,g,cameraData,world);
        pass(focus,focused,{...cameraData,worldA:g.colors[0],worldB:g.colors[1],
          focus:Math.hypot(...add(eye,center,-1)),coverage});
        g.dispose();staged.shift();
        if(!frame||frame.w!==w||frame.h!==h){
          const nextFrame=allocate(w,h),nextRaw=allocate(w,h);
          const pyramid=Array.from({length:5},(_,i)=>allocate(Math.max(1,w>>(i+1)),Math.max(1,h>>(i+1))));
          canvas.width=w;canvas.height=h;
          if(gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h)throw Error('Drawing buffer unavailable');
          for(const t of [raw,frame,...levels])t?.dispose();
          frame=nextFrame;raw=nextRaw;levels=pyramid;
        }
        bg?.dispose();bg=focused;
        Object.assign(global,cameraData,{base:bg.colors[0],lit:bg.colors[1]});
        layoutKey=key;
        return;
      }catch(error){
        for(const t of staged)t.dispose();
        if(gl.isContextLost())throw error;
        if(frame&&(canvas.width!==frame.w||canvas.height!==frame.h)){
          canvas.width=frame.w;canvas.height=frame.h;
        }
      }
    }
    throw Error('The scene did not fit in graphics memory. Try a smaller view or lower detail.');
  }
  function sparks(time,windAt,power,pop,loop){
    const rand=randomSource(seed+302),{sin,cos}=Math;
    sparkCount=0;
    for(let i=0;i<580;i++){
      const a=rand()*6.28, r=rand()*.63, speed=.28+rand()*1.08;
      const phase=rand(),speedRate=speed*.33;
      // A whole number of flights per clip keeps even high sparks continuous.
      const rate=i<380?(loop?Math.max(1,Math.round(speedRate*4))/4:speedRate):.54+phase*.82;
      const elapsed=time*rate+phase;
      const u=i<380?elapsed-Math.floor(elapsed):pop*rate;
      const strength=rand()**2, offset=rand()*9, bright=rand()**2;
      const lift=(1.06+2.6*strength)*Math.min(.57+power*.52,1.25);
      const size=.0024+.005*bright;
      if(u<0||u>1)continue;
      if(i<380&&i>380*Math.min(1,.14+.86*power))continue;
      const wind=windAt(u/rate);
      const h=u*lift;
      const k=(loop?u/rate:time)*1.54+offset+u*7;
      // A handful of flakes peel away from the column towards the lens.
      const outward=i%11===0?2.14:0;
      const x=cos(a)*(r+u*(.37+outward*.58))+sin(k)*u*.34+wind*h*(.23+.57*u);
      const z=sin(a)*(r+u*.47)+cos(k*.77)*u*.28+outward*u;
      const y=.22+h;
      // Trace each streak along the tangent of its own flight path.
      const frequency=1.54+7*rate;
      const vx=(cos(a)*(.37+outward*.58)+sin(k)*.34+wind*lift*(.23+1.14*u))*rate+cos(k)*frequency*u*.34;
      const vz=(sin(a)*.47+cos(k*.77)*.28+outward)*rate-sin(k*.77)*frequency*.77*u*.28;
      const shutter=i<380?.022:.012;
      pointData.set([x,y,z,size, vx*shutter,(.16+rate*lift)*shutter,vz*shutter,
        (.36+10*bright)*(1-u*u)*(.68+.32*sin(k*3))*Math.min(1,power+.24)*Math.min(1,u*19)],sparkCount++*8);
    }
    gl.bindBuffer(A,sparkBuffer);
    gl.bufferData(A,pointData,gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    pass(embers,frame,{},points);
    gl.disable(gl.BLEND);
  }
  function draw(time,windAt,fuel,pop=Infinity,clip=null){
    const loop=clip!==null;
    const flare=.68*(1-Math.exp(-pop*16))*Math.exp(-pop*2.8);
    const power=fuel+flare;
    const t=time+(seed%64)*.67;
    const data=simulate(time,windAt,power,loop);
    const beat=v=>Math.sin(t*(loop?Math.round(v*2/Math.PI)*Math.PI/2:v));
    const flicker=1+.058*beat(7)+.044*beat(12.1)+.032*beat(19.7);
    const blend=loop?Math.min(1,Math.max(0,(clip-2.55)/1.35)):0;
    global.loopFade=blend*blend*(3-2*blend);
    const intensity=(.075+.7*power+.225*data.heat/9.25)*flicker;
    // Reduce each scrolling octave in double precision before sending it to
    // WebGL. The curl texture repeats every 64 lattice sites on each axis.
    const scroll=v=>(t%(64/Math.abs(v)))*v;
    global.driftA=[scroll(-1.63*2.2),scroll(.41)];
    global.driftB=[scroll(.32),scroll(-1.63*4.15-.83),scroll(.1)];
    global.driftC=[scroll(-1.63*9.6),scroll(-1.63*18)];
    global.driftD=[scroll(-12.6),scroll(.54),scroll(-.73)];
    global.grainPhase=(t% (1/7.9))*7.9;
    global.center=data.center;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(V,plume.t);
    gl.texSubImage3D(V,0,0,0,0,...grid,gl.RG,gl.UNSIGNED_BYTE,data.field);
    gl.bindTexture(T,spans.t);
    gl.texSubImage2D(T,0,0,0,...spanGrid,gl.RG,gl.UNSIGNED_BYTE,data.spans);
    pass(march,raw,{wind:windAt(.55),power,intensity,steps});
    pass(resolve,frame,{src:raw.colors[0]});
    sparks(t,windAt,fuel,pop,loop);
    let source=frame;
    const params={src:frame.colors[0]};
    levels.forEach((dst,i)=>{
      pass(down,dst,{src:source.colors[0],texel:[1/source.w,1/source.h],first:i===0?1:0});
      source=dst;params['b'+i]=dst.colors[0];
    });
    pass(grade,null,params);
  }
  return {resize,draw};
}
