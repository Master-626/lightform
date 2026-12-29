import {max,min,floor,random,view,mul} from './math.js'
import {heart} from './island.js'
import * as s from './shaders.js'

// A seamless octave texture supplies roughness, wisps and fine volume detail.
function noise(size){
  const rand=random(32889),field=new Float32Array(size*size)
  let amp=.56
  for(let g=4;g<=size;g*=2){
    const lut=Float32Array.from({length:g*g},()=>rand(-1,1))
    const smooth=x=>x*x*(3-2*x)
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const u=x*g/size,v=y*g/size,i=floor(u),j=floor(v),dx=smooth(u-i),dy=smooth(v-j)
      const a=(i+1)%g,b=(j+1)%g
      field[y*size+x]+=amp*((lut[i+j*g]*(1-dx)+lut[a+j*g]*dx)*(1-dy)+(lut[i+b*g]*(1-dx)+lut[a+b*g]*dx)*dy)
    }
    amp*=.76
  }
  return Uint8Array.from(field,x=>min(255,max(0,128+x*104)))
}
export function renderer(canvas,scene,sky){
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false,powerPreference:'high-performance'})
  if(!gl)throw Error('WebGL2 is required')
  const hdr=!!gl.getExtension('EXT_color_buffer_float')
  const tex=gl.TEXTURE_2D,fb=gl.FRAMEBUFFER,rgba=gl.RGBA,float=gl.FLOAT
  const rangeScale=hdr?1:.32
  function compile(vs,fs){
    const prog=gl.createProgram()
    for(const [type,code] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const sh=gl.createShader(type)
      gl.shaderSource(sh,s.common+code);gl.compileShader(sh)
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
      gl.attachShader(prog,sh);gl.deleteShader(sh)
    }
    gl.linkProgram(prog)
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog))
    const uniforms=[]
    for(let i=0;i<gl.getProgramParameter(prog,gl.ACTIVE_UNIFORMS);i++){
      const {name,type}=gl.getActiveUniform(prog,i)
      uniforms.push({name,type,loc:gl.getUniformLocation(prog,name)})
    }
    return (params)=>{
      gl.useProgram(prog)
      let slot=0
      for(const {name,type,loc} of uniforms){
        const val=params[name]
        switch(type){
          case gl.FLOAT:gl.uniform1f(loc,val);break
          case gl.FLOAT_VEC2:gl.uniform2fv(loc,val);break
          case gl.FLOAT_VEC3:gl.uniform3fv(loc,val);break
          case gl.FLOAT_VEC4:gl.uniform4fv(loc,val);break
          case gl.FLOAT_MAT4:gl.uniformMatrix4fv(loc,false,val);break
          case gl.SAMPLER_2D:case gl.SAMPLER_2D_SHADOW:
            gl.uniform1i(loc,slot);gl.activeTexture(gl.TEXTURE0+slot++)
            gl.bindTexture(tex,val);break
        }
      }
    }
  }
  function texture(filter=gl.LINEAR,wrap=gl.CLAMP_TO_EDGE){
    const t=gl.createTexture();gl.bindTexture(tex,t)
    gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(tex,gl.TEXTURE_MAG_FILTER,filter)
    gl.texParameteri(tex,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(tex,gl.TEXTURE_WRAP_T,wrap)
    return t
  }
  const skyMap=texture(gl.LINEAR,gl.MIRRORED_REPEAT)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true)
  gl.texImage2D(tex,0,rgba,rgba,gl.UNSIGNED_BYTE,sky)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
  const noiseMap=texture(gl.LINEAR,gl.REPEAT)
  gl.texImage2D(tex,0,gl.R8,512,512,0,gl.RED,gl.UNSIGNED_BYTE,noise(512))
  gl.generateMipmap(tex);gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  const pieces=texture(gl.NEAREST),rows=Math.ceil(scene.bodies.length/256)
  const poses=new Float32Array(512*rows*4)
  gl.texImage2D(tex,0,gl.RGBA32F,512,rows,0,rgba,float,poses)
  let dirty=true
  function update(){
    gl.bindTexture(tex,pieces)
    gl.texSubImage2D(tex,0,0,0,512,rows,rgba,float,poses)
    dirty=true
  }
  function target(w,h,depth=false,shadow=false){
    const f=gl.createFramebuffer()
    gl.bindFramebuffer(fb,f)
    let t,d
    if(!shadow){
      t=texture()
      gl.texImage2D(tex,0,hdr?gl.RGBA16F:gl.RGBA8,w,h,0,rgba,hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null)
      gl.framebufferTexture2D(fb,gl.COLOR_ATTACHMENT0,tex,t,0)
    }else{gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)}
    if(depth){
      d=texture(shadow?gl.LINEAR:gl.NEAREST)
      gl.texImage2D(tex,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null)
      if(shadow)gl.texParameteri(tex,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE)
      gl.framebufferTexture2D(fb,gl.DEPTH_ATTACHMENT,tex,d,0)
    }
    if(gl.checkFramebufferStatus(fb)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete render target')
    return {f,t,d,w,h,free(){gl.deleteFramebuffer(f);if(t)gl.deleteTexture(t);if(d)gl.deleteTexture(d)}}
  }
  function mesh(layout,data,dynamic=false){
    const vao=gl.createVertexArray(),buf=gl.createBuffer(),stride=layout.reduce((a,b)=>a+b)
    const size=data.length
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf)
    gl.bufferData(gl.ARRAY_BUFFER,data,dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW)
    let offset=0
    layout.forEach((n,i)=>{
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,n,float,false,stride*4,offset*4)
      offset+=n
    })
    gl.bindVertexArray(null)
    return (input,length)=>{
      gl.bindVertexArray(vao)
      if(input){
        gl.bindBuffer(gl.ARRAY_BUFFER,buf)
        gl.bufferSubData(gl.ARRAY_BUFFER,0,input,0,length)
      }
      gl.drawArrays(gl.TRIANGLES,0,(length||size)/stride)
      gl.bindVertexArray(null)
    }
  }
  const solids=mesh([3,3,4,1],scene.data)
  const shadow=compile(s.modelVS,'void main(){}'),opaque=compile(s.modelVS,s.modelFS)
  const skybox=compile(s.full,s.skyFS),volume=compile(s.full,s.fogFS)
  const down=compile(s.full,s.extractFS),film=compile(s.full,s.finalFS)
  let world,air,light,blooms,lastSun
  function resize(w,h,low=false){
    if(world)[world,air,light,...blooms].forEach(t=>t.free())
    canvas.width=w;canvas.height=h
    world=target(w,h,true)
    air=target(max(1,w/(low?4:3)|0),max(1,h/(low?4:3)|0))
    blooms=[1,2,3,4].map(k=>target(max(1,w>>k),max(1,h>>k)))
    const size=low?1024:2048
    light=target(size,size,true,true)
    dirty=true
  }
  function pass(t){
    gl.bindFramebuffer(fb,t?t.f:null)
    gl.viewport(0,0,t?t.w:world.w,t?t.h:world.h)
  }
  function screen(shader,params){
    shader(params);gl.drawArrays(gl.TRIANGLES,0,3)
  }
  function draw(cam,preset,time,fx){
    const lightVP=view(mul(preset.sun,85),[0,0,0],28,1,true).m
    const p={...preset,time,lightVP,heart,rangeScale,skyMap,noiseMap,pieces,shadowMap:light.d,
      vp:cam.m,eye:cam.eye,right:cam.r,up:cam.u,forward:cam.f,aspect:world.w/world.h,scaleY:1/cam.sy,
      px:[1/world.w,1/world.h],impact:fx.impact,flash:fx.flash,shock:fx.shock}
    if(dirty||lastSun!==preset.sun){
      pass(light)
      gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,2)
      shadow({...p,vp:lightVP});solids()
      gl.disable(gl.POLYGON_OFFSET_FILL)
      dirty=false;lastSun=preset.sun
    }
    pass(world);gl.disable(gl.DEPTH_TEST)
    screen(skybox,p)
    gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT)
    opaque(p);solids()
    if(fx.draw)fx.draw(p,cam)
    gl.disable(gl.DEPTH_TEST)
    pass(air)
    screen(volume,{...p,depthMap:world.d})
    let source=world
    for(const b of blooms){
      pass(b)
      screen(down,{...p,src:source.t,threshold:source===world?.71:0,px:[1/source.w,1/source.h]})
      source=b
    }
    pass(null)
    screen(film,{...p,src:world.t,depthMap:world.d,volume:air.t,bloom0:blooms[0].t,bloom1:blooms[1].t,bloom2:blooms[2].t,bloom3:blooms[3].t})
  }
  return {gl,draw,resize,poses,update,compile,mesh}
}
