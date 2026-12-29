// Periodic value noise. Octaves are filtered once at startup, then sampled
// as a tiled paint texture and a trilinearly filtered volume on the GPU.
function makeNoise(size,volume) {
  let seed=8472;
  function random(){seed=Math.imul(seed,16807)>>>0;return seed/4294967296}
  const total=size*size*(volume?size:1), n=new Float32Array(total);
  const step=x=>x*x*(3-2*x);
  let weight=.69;
  for(let k=volume?4:8;k<=size;k*=2){
    const layer=k*k, data=Float32Array.from({length:layer*(volume?k:1)},()=>random()-.5);
    const mask=k-1;
    for(let i=0;i<total;i++){
      let u=(i%size)*k/size,v=(Math.floor(i/size)%size)*k/size,w=volume?Math.floor(i/size/size)*k/size:0;
      let x=u|0,y=v|0,z=w|0,a=(x+1)&mask,b=((y+1)&mask)*k;
      u=step(u-x);v=step(v-y);w=step(w-z);
      y*=k;
      let c=z*layer,d=((z+1)&mask)*layer;
      let value=(data[c+y+x]*(1-u)+data[c+y+a]*u)*(1-v)+(data[c+b+x]*(1-u)+data[c+b+a]*u)*v;
      if(volume)value=value*(1-w)+w*((data[d+y+x]*(1-u)+data[d+y+a]*u)*(1-v)+(data[d+b+x]*(1-u)+data[d+b+a]*u)*v);
      n[i]+=weight*value;
    }
    weight*=.57
  }
  if(volume)return Uint8Array.from(n,x=>Math.min(255,Math.max(0,128+255*x)));
  let rgb=new Uint8Array(total*3);
  for(let i=0;i<total;i++){
    rgb[i*3]=Math.min(255,Math.max(0,128+255*n[i]));
    rgb[i*3+1]=Math.min(255,Math.max(0,128+n[(i+13141)%total]*244));
    rgb[i*3+2]=random()*255
  }
  return rgb
}

function brushAtlas(){
  const sheet=document.createElement('canvas');sheet.width=1536;sheet.height=512;
  const ctx=sheet.getContext('2d');
  let seed=913;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const dab=(x,y,w,h,a,l)=>{
    ctx.fillStyle='rgb('+l+','+l+','+l+')';
    ctx.beginPath();ctx.ellipse(x,y,w,h,a,0,6.284);ctx.fill()
  };
  // Ink daubs form individual tiers of a pine, broadleaf sprays and
  // distant conifers. The bottom row in texture coordinates is at y=0.
  for(let i=0;i<3;i++){
    ctx.save();ctx.translate(i*512,0);ctx.beginPath();ctx.rect(2,2,508,508);ctx.clip();
    for(let k=0;k<(i===2?65:160);k++){
      let t=random(),dx=random()*2-1;
      let x=256+dx*(i===2?216*(1-t):202*Math.sqrt(1-dx*dx*.32));
      let y=i===2?70+t*402:125+t*(i===1?287:231)*(1-.41*dx*dx)+36*Math.cos(x*.06);
      let w=28+random()*36;
      if(i===2){w*=1-t*.67;y-=Math.abs(dx)*16}
      let lum=96+random()*68+40*t;
      for(let j=0;j<110;j++){
        let a=random()*6.284,r=Math.sqrt(random()),u=Math.cos(a)*w*r,v=Math.sin(a)*w*r;
        let span=random()*13+3;
        dab(x+u,y+v*(i===1?.75:.58),span,2+random()*5,a*.35-.99+dx*.4,lum+random()*57+v)
      }
    }
    ctx.restore();
  }
  return sheet
}

// Group the static triangles into small world-space cells. Frustum tests
// reject entire cells of bamboo above, behind or beside the camera.
// Keep cutout foliage in a separate pass so solid surfaces can use early Z.
function partitionGarden(vertices,indices,solid){
  const groups=[new Map(),new Map()];
  for(let i=0;i<solid;i+=3){
    const a=9*indices[i], b=9*indices[i+1], c=9*indices[i+2];
    const m=vertices[c+6], cut=m===8||m===9||m===23;
    const group=groups[Number(cut)];
    const size=Math.abs(vertices[a+2])>53?24:Math.abs(vertices[a+2])>16?7:3;
    const key=size*1e6+Math.floor(vertices[a]/size)*1e4+
              Math.floor(vertices[a+1]/size)*100+Math.floor(vertices[a+2]/size);
    let cell=group.get(key);
    if(!cell) {
      cell={list:[],low:[Infinity,Infinity,Infinity],high:[-Infinity,-Infinity,-Infinity]};
      group.set(key,cell);
    }
    cell.list.push(indices[i],indices[i+1],indices[i+2]);
    for(let j=0;j<3;j++) {
      cell.low[j]=Math.min(cell.low[j],vertices[a+j],vertices[b+j],vertices[c+j]);
      cell.high[j]=Math.max(cell.high[j],vertices[a+j],vertices[b+j],vertices[c+j]);
    }
  }
  let first=0;
  return groups.map(group=>Array.from(group.values(),({list,low,high})=>{
    indices.set(list,first);
    const offset=4*first,count=list.length;
    first+=count;
    const margin=high[1]>8?1.6:.48;
    return {offset,count,lo:low.map(n=>n-margin),hi:high.map(n=>n+margin),depth:0};
  }));
}

function visibleCells(cells,{eye,forwardV,rightV,upV},{aspect,scaleY}){
  const planes=[forwardV];
  for(let sign of [-1,1]){
    planes.push(forwardV.map((x,k)=>x*scaleY*aspect+sign*rightV[k]));
    planes.push(forwardV.map((x,k)=>x*scaleY+sign*upV[k]));
  }
  const visible=cells.filter(cell=>{
    let {lo,hi}=cell;
    for(let p of planes){
      let support=0;
      for(let i=0;i<3;i++)support+=p[i]*((p[i]>0?hi[i]:lo[i])-eye[i]);
      if(support<0)return false;
    }
    let depth=0;
    for(let i=0;i<3;i++)depth+=forwardV[i]*((hi[i]+lo[i])*.5-eye[i]);
    cell.depth=depth;
    return true;
  });
  return visible.sort((a,b)=>a.depth-b.depth)
}

function createView(canvas){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
  if(!gl)throw new Error('WebGL2 required');
  let hdr=!!gl.getExtension('EXT_color_buffer_float');
  const gl2=gl.TEXTURE_2D;
  const makeShader=(type,source)=>{
    let s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  function program(vert,frag){
    let p=gl.createProgram();
    gl.attachShader(p,makeShader(gl.VERTEX_SHADER,vert));gl.attachShader(p,makeShader(gl.FRAGMENT_SHADER,frag));
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
    const u={};gl.useProgram(p);
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      let name=gl.getActiveUniform(p,i).name;
      u[name]=gl.getUniformLocation(p,name);
      const n=['noiseMap','paintMap','cloud','frame','depthMap','mistMap','bloom0','bloom1','bloom2','bloom3'].indexOf(name);
      if(n>=0)gl.uniform1i(u[name],n);
    }
    return {p,u};
  }
  const mesh=program(geomVert,geomFrag);
  const brush=program(geomVert,geomFrag.replace('#version 300 es','#version 300 es\n#define BRUSH_PASS'));
  const sky=program(fullVert,skyFrag),fog=program(fullVert,fogFrag),combine=program(fullVert,compositeFrag),bright=program(fullVert,brightFrag),final=program(fullVert,finalFrag);
  function bind(slot,img,type=gl2){gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(type,img)}
  function texture(type=gl2,filter=gl.LINEAR,wrap=gl.REPEAT){
    let t=gl.createTexture();gl.bindTexture(type,t);
    gl.texParameteri(type,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(type,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(type,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(type,gl.TEXTURE_WRAP_T,wrap);
    return t
  }
  const noise=texture();
  gl.texImage2D(gl2,0,gl.RGB8,512,512,0,gl.RGB,gl.UNSIGNED_BYTE,makeNoise(512,false));
  const paint=texture(gl2,gl.LINEAR,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl2,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,brushAtlas());
  gl.generateMipmap(gl2);gl.texParameteri(gl2,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  const tex3=gl.TEXTURE_3D,volume=texture(tex3);
  gl.texImage3D(tex3,0,gl.R8,64,64,64,0,gl.RED,gl.UNSIGNED_BYTE,makeNoise(64,true));
  const {vertices,indices,solid,opaque}=makeGarden();
  const [blocks,leaves]=partitionGarden(vertices,indices,solid);
  const multiDraw=gl.getExtension('WEBGL_multi_draw');
  const counts=new Int32Array(Math.max(blocks.length,leaves.length));
  const offsets=new Int32Array(counts.length);
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  const pos=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,pos);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  const elements=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,12*i)}
  gl.bindVertexArray(null);

  const targets=[];
  function target(w,h,withDepth=false){
    const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    const color=texture(gl2,gl.LINEAR,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl2,0,hdr?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl2,color,0);
    let depth;
    if(withDepth){
      depth=texture(gl2,gl.NEAREST,gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl2,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl2,depth,0)
    }
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
      throw new Error('The graphics driver could not allocate a render target.');
    }
    let out={fb,color,depth,w,h};
    targets.push(out);
    return out
  }
  let scene,mist,lit,pyramid,steps;
  function resize(w,h,quality){
    for(let t of targets){
      gl.deleteFramebuffer(t.fb);gl.deleteTexture(t.color);if(t.depth)gl.deleteTexture(t.depth)
    }
    targets.length=0;canvas.width=w;canvas.height=h;
    scene=target(w,h,true);
    let fraction=quality>1?.58:quality===1?.46:.36;
    steps=quality>1?40:quality===1?26:17;
    mist=target(Math.ceil(w*fraction),Math.ceil(h*fraction));
    lit=target(w,h);
    pyramid=[2,4,8,16].map(k=>target(Math.ceil(w/k),Math.ceil(h/k)));
    bind(0,noise);bind(1,paint);bind(2,volume,tex3)
  }
  function render(state){
    const {eye,yaw,pitch,fov,time,wind,mood,speed,sun,gain}=state;
    const {cos,sin}=Math;
    const vectors={eye,rightV:[cos(yaw),0,-sin(yaw)],upV:[-sin(yaw)*sin(pitch),cos(pitch),-cos(yaw)*sin(pitch)],forwardV:[sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)],mood,lookSun:sun};
    const floats={mistWeight:state.mistWeight??1,time,wind,speed,gain,aspect:scene.w/scene.h,scaleY:Math.tan(.5*fov)};
    function use(shader,t){
      gl.bindFramebuffer(gl.FRAMEBUFFER,t?t.fb:null);
      gl.viewport(0,0,t?t.w:scene.w,t?t.h:scene.h);
      let {p,u}=shader;
      gl.useProgram(p);
      for(let key in vectors)if(u[key])gl.uniform3fv(u[key],vectors[key]);
      for(let key in floats)if(u[key])gl.uniform1f(u[key],floats[key]);
      return u
    }
    function screen(){gl.drawArrays(gl.TRIANGLES,0,3)}
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.depthMask(true);
    use(mesh,scene);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(vao);
    function drawCells(cells){
      const batch=visibleCells(cells,vectors,floats);
      if(multiDraw && batch.length){
        batch.forEach((b,i)=>{counts[i]=b.count;offsets[i]=b.offset});
        multiDraw.multiDrawElementsWEBGL(gl.TRIANGLES,counts,0,gl.UNSIGNED_INT,offsets,0,batch.length);
      }else{
        for(let b of batch)gl.drawElements(gl.TRIANGLES,b.count,gl.UNSIGNED_INT,b.offset);
      }
    }
    drawCells(blocks);
    gl.drawElements(gl.TRIANGLES,opaque-solid,gl.UNSIGNED_INT,4*solid);
    use(brush,scene);
    drawCells(leaves);
    gl.bindVertexArray(null);
    gl.depthMask(false);gl.depthFunc(gl.LEQUAL);
    use(sky,scene);screen();
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    use(mesh,scene);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES,indices.length-opaque,gl.UNSIGNED_INT,4*opaque);
    gl.bindVertexArray(null);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
    bind(4,scene.depth);
    let u=use(fog,mist);gl.uniform1i(u.samples,steps);screen();
    bind(3,scene.color);bind(5,mist.color);use(combine,lit);screen();
    let src=lit;
    for(let t of pyramid){
      u=use(bright,t);bind(3,src.color);
      gl.uniform2f(u.pixel,1/src.w,1/src.h);gl.uniform1f(u.first,src===lit?1:0);
      screen();src=t
    }
    bind(3,lit.color);pyramid.forEach((t,i)=>bind(6+i,t.color));
    u=use(final,null);
    gl.uniform2f(u.pixel,1/scene.w,1/scene.h);
    screen();
  }
  // Permit a single frame in flight. Poll on animation frames rather than
  // blocking the browser or piling up draws when the driver falls behind.
  let fence=null;
  function submit(state){
    render(state);
    if(fence)gl.deleteSync(fence);
    fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    gl.flush();
  }
  function ready(){
    if(!fence)return true;
    if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)return false;
    gl.deleteSync(fence);
    fence=null;
    return true;
  }
  return {resize,render:submit,ready,hdr}
}
