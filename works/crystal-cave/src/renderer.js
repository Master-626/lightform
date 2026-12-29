import * as shaders from './shaders.js'
import {createWorld} from './world.js'
import {flightMap} from './flight.js'
import {moths} from './moths.js'
import {generator, cross, add, mul} from './mesh.js'
import {mix, wrap, clamp} from './path.js'

// Focus rays from a periodic wave surface onto a shallow river bed. Storing
// flux in the noise texture's spare channel also gives it a full mip chain.
function caustics(size){
  const flux=new Float32Array(size*size)
  const n=size*2
  const sine=Float32Array.from({length:n},(_,i)=>Math.sin(i*2*Math.PI/n))
  const waves=[[4,3,0],[-2,6,270],[7,-1,164],[3,9,130],[-6,7,100],[9,5,731],[2,-8,81]]
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    let x=i*.5+size,y=j*.5+size
    for(const [a,b,k] of waves){
      const slope=sine[(a*i+b*j+k)&(n-1)]*size*.101/(a*a+b*b)
      x+=a*slope;y+=b*slope
    }
    const u=Math.floor(x),v=Math.floor(y)
    const fx=x-u,fy=y-v
    const a=u%size,b=(u+1)%size,c=(v%size)*size,d=((v+1)%size)*size
    flux[c+a]+=(1-fx)*(1-fy);flux[c+b]+=fx*(1-fy)
    flux[d+a]+=(1-fx)*fy;flux[d+b]+=fx*fy
  }
  return flux
}

// Periodic fractal texture. RG hold the two slopes and B holds mineral density.
function field(size) {
  const rand=generator(4733), image=new Uint8Array(size*size*4)
  const h=new Float32Array(size*size)
  const flux=caustics(size)
  for(let n=4;n<=size;n*=2){
    const grid=Float32Array.from({length:n*n},rand)
    const amp=.68*Math.pow(4/n,.57)
    for(let j=0;j<size;j++){
      const y=j*n/size, b=Math.floor(y), c=(b+1)%n
      const t=y-b,v=t*t*(3-2*t)
      for(let i=0;i<size;i++){
        const x=i*n/size,a=Math.floor(x),d=(a+1)%n
        const s=x-a,u=s*s*(3-2*s)
        const f=mix(mix(grid[b*n+a],grid[b*n+d],u),mix(grid[c*n+a],grid[c*n+d],u),v)
        h[j*size+i]+=amp*(f-.5)
      }
    }
  }
  for(let i=0;i<h.length;i++){
    const x=i%size
    image[4*i]=clamp(128+1430*(h[i+(x? -1:size-1)]-h[i+(x<size-1?1:1-size)]),0,255)
    image[4*i+1]=clamp(128+1430*(h[(i-size+h.length)%h.length]-h[(i+size)%h.length]),0,255)
    image[4*i+2]=clamp(128+h[i]*310,0,255)
    image[4*i+3]=clamp((flux[i]-1.5)*13,0,255)
  }
  return image
}

// Rank nearby emitters once per cell. The shader computes falloff and highlights per fragment.
function lighting(lights) {
  const data=new Float32Array(14*4*16*48)
  for(let j=0;j<48;j++)for(let i=0;i<16;i++){
    const x=i*2-15,z=j*2+1
    for(const l of lights){
      const [a,y,b]=l.p
      const d=(a-x)**2+(wrap(b-z+48)-48)**2+.12*(y-1)**2
      l.score=l.r*l.r/(.8+d)
    }
    lights.sort((a,b)=>b.score-a.score)
    for(let k=0;k<7;k++){
      const l=lights[k]
      data.set([...l.p,1/(l.r*l.r*3.5),...l.c,0],((j*16+i)*7+k)*8)
    }
  }
  return data
}

export function makeRenderer(canvas,seed,quality) {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'})
  if(!gl || !gl.getExtension('EXT_color_buffer_float'))throw Error('This scene needs WebGL 2 with floating-point color buffers.')
  const low=quality==='low'
  const high=quality==='high'
  function program(vertex,fragment) {
    const obj=gl.createProgram()
    for (const [shaderType,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const s=gl.createShader(shaderType)
      gl.shaderSource(s,source.replaceAll('STEPS',high?'36':low?'14':'24'))
      gl.compileShader(s)
      gl.attachShader(obj,s)
      gl.deleteShader(s)
    }
    gl.linkProgram(obj)
    if(!gl.getProgramParameter(obj,gl.LINK_STATUS)){
      throw Error(gl.getAttachedShaders(obj).map(s=>gl.getShaderInfoLog(s)).join(' ')+gl.getProgramInfoLog(obj))
    }
    const p={obj}
    for(let i=0;i<gl.getProgramParameter(obj,gl.ACTIVE_UNIFORMS);i++){
      const name=gl.getActiveUniform(obj,i).name
      p[name]=gl.getUniformLocation(obj,name)
    }
    return p
  }
  const solid={}, pass={}
  for(const name of ['rock','gem','flora','water']) solid[name]=program(shaders.solid,shaders[name])
  const stars=program(shaders.points,shaders.spark)
  const wing=program(shaders.flutter,shaders.silk)
  for(const name of ['scatter','compose','reduce','diffuse','finish'])pass[name]=program(shaders.screen,shaders[name])

  function texture(w,h,data=null,noise=false) {
    const tex=gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D,tex)
    const filter=noise?gl.LINEAR_MIPMAP_LINEAR:data?gl.NEAREST:gl.LINEAR
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,data&&!noise?gl.NEAREST:gl.LINEAR)
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,noise?gl.REPEAT:gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D,0,noise?gl.RGBA8:data?gl.RGBA32F:gl.RGBA16F,w,h,0,gl.RGBA,noise?gl.UNSIGNED_BYTE:gl.FLOAT,data)
    if(noise)gl.generateMipmap(gl.TEXTURE_2D)
    return tex
  }
  const noise=texture(512,512,field(512),true)
  function upload(vertices,indices,sizes) {
    const obj=gl.createVertexArray()
    gl.bindVertexArray(obj)
    const stride=sizes.reduce((a,b)=>a+b)
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW)
    let off=0
    sizes.forEach((sz,i)=>{
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,sz,gl.FLOAT,false,4*stride,4*off)
      off+=sz
    })
    if(indices){
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(indices),gl.STATIC_DRAW)
    }
    gl.bindVertexArray(null)
    return {obj,count:indices?indices.length:vertices.length/stride}
  }
  const {sections,lights}=createWorld(seed,low)
  const fly=flightMap(sections)
  const lamps=texture(14,16*48,lighting(lights))
  const fields=[3,3,3,4]
  const swarm=moths()
  const flyers=upload(swarm.vertices,swarm.indices,fields)
  const water=upload([-70,-70,70,-70,70,70,-70,70].flatMap((x,i,a)=>i%2?[]:[x,0,a[i+1],0,1,0,0,0,0,0,0,0,0]),[0,1,2,2,3,0],fields)
  for(const s of sections) {
    for(const name of ['rock','gem','flora','glints']){
      const star=name==='glints', v=star?s[name]:s[name].vertices
      for(let i=2;i<v.length;i+=star?9:13)v[i]=wrap(v[i]-s.z+48)-48+s.z
      const indices=s[name].indices
      if(name==='flora' && !high){
        // Share one vertex buffer. Distant reflections only need sizeable caps.
        const full=indices.length
        s[name]=upload(v,indices.concat(s.mirrorCaps),fields)
        s[name].count=full
        s[name].distant=s.mirrorCaps.length
      }else s[name]=upload(v,indices,star?[3,3,3]:fields)
    }
    delete s.mirrorCaps
  }
  const targets=[]
  function target(w,h,depth=false){
    w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h))
    const t={w,h,tex:texture(w,h),obj:gl.createFramebuffer()}
    gl.bindFramebuffer(gl.FRAMEBUFFER,t.obj)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.tex,0)
    if(depth){
      t.depth=gl.createRenderbuffer()
      gl.bindRenderbuffer(gl.RENDERBUFFER,t.depth)
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,t.depth)
    }
    targets.push(t)
    return t
  }
  let w,h,mirror,scene,haze,lit,down,swell
  function resize(width,height){
    if(width===w&&height===h)return
    w=canvas.width=width;h=canvas.height=height
    for(const t of targets){
      gl.deleteFramebuffer(t.obj);gl.deleteTexture(t.tex)
      if(t.depth)gl.deleteRenderbuffer(t.depth)
    }
    targets.length=0
    const r=high?.78:low?.37:.52
    mirror=target(w*r,h*r,true)
    scene=target(w,h,true)
    haze=target(w/(low?4:2.5),h/(low?4:2.5))
    lit=target(w,h)
    down=Array.from({length:6},(_,i)=>target(w/(2**(i+1)),h/(2**(i+1))))
    swell=down.slice(0,-1).map(t=>target(t.w,t.h))
  }
  function bind(t){
    gl.bindFramebuffer(gl.FRAMEBUFFER,t?.obj||null)
    gl.viewport(0,0,t?.w||w,t?.h||h)
  }
  function sample(uniform,index,tex) {
    if(!uniform)return
    gl.activeTexture(gl.TEXTURE0+index)
    gl.bindTexture(gl.TEXTURE_2D,tex)
    gl.uniform1i(uniform,index)
  }
  function draw(mesh,distant=false) {
    gl.bindVertexArray(mesh.obj)
    gl.drawElements(gl.TRIANGLES,distant?mesh.distant:mesh.count,gl.UNSIGNED_INT,distant?4*mesh.count:0)
  }
  function render(camera,time,exposure=1,fov=59) {
    const [x,y,z,yaw,pitch,bank]=camera
    const {cos,sin}=Math
    const forward=[sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)]
    const lateral=[cos(yaw),0,-sin(yaw)]
    const right=add(mul(lateral,cos(bank)),mul(cross(forward,lateral),sin(bank)))
    const up=cross(forward,right)
    const zoom=1/Math.tan(fov*Math.PI/360)*Math.min(1,w/h*1.12)
    function use(p,flip=1){
      gl.useProgram(p.obj)
      if(p.eye)gl.uniform3f(p.eye,x,y,z)
      if(p.ahead)gl.uniform3fv(p.ahead,forward)
      if(p.right)gl.uniform3fv(p.right,right)
      if(p.up)gl.uniform3fv(p.up,up)
      if(p.lens)gl.uniform2f(p.lens,zoom*h/w,zoom)
      if(p.time)gl.uniform1f(p.time,time)
      if(p.flip)gl.uniform1f(p.flip,flip)
      if(p.res)gl.uniform2f(p.res,w,h)
      sample(p.noiseMap,2,noise);sample(p.lightMap,3,lamps)
    }
    const visible=[]
    for(const s of sections){
      const d=wrap(s.z-z+48)-48
      if(Math.abs(d)<46 && d*forward[2]>-10.-Math.abs(forward[0])*15)
        visible.push({s,off:Math.round((z-s.z)/96)*96,d:Math.abs(d)})
    }
    visible.sort((a,b)=>a.d-b.d)
    gl.enable(gl.DEPTH_TEST)
    gl.clearColor(.009,.052,.145,48)
    for(const flip of [-1,1]){
      bind(flip<0?mirror:scene)
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      if(flip>0){
        use(solid.water)
        gl.uniform1f(solid.water.shift,z)
        sample(solid.water.reflection,0,mirror.tex)
        draw(water)
      }
      for(const name of ['gem','flora','rock']) {
        const p=solid[name]
        use(p,flip)
        for(const {s,off,d} of visible){
          if(name==='flora'&&d>(flip<0?23:32)) continue
          gl.uniform1f(p.shift,off)
          draw(s[name],name==='flora' && !high && flip<0 && d>(low?9:16))
        }
      }
      if(flip<0&&low)continue
      use(wing,flip)
      draw(flyers)
      gl.depthMask(false)
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE)
      use(stars,flip)
      if(flip<0)gl.uniform2f(stars.res,mirror.w,mirror.h)
      for(const {s,off,d} of visible){
        if(d>(flip<0?20:32))continue
        gl.uniform1f(stars.shift,off)
        gl.bindVertexArray(s.glints.obj)
        gl.drawArrays(gl.POINTS,0,s.glints.count)
      }
      gl.disable(gl.BLEND);gl.depthMask(true)
    }
    gl.bindVertexArray(null)
    gl.disable(gl.DEPTH_TEST)
    function fx(name,t,source,secondary,i){
      const p=pass[name]
      bind(t);use(p)
      sample(p.source,0,source.tex)
      if(secondary)sample(p.secondary,1,secondary.tex)
      if(p.first)gl.uniform1f(p.first,i===0?1:0)
      if(p.exposure)gl.uniform1f(p.exposure,exposure)
      gl.drawArrays(gl.TRIANGLES,0,3)
    }
    fx('scatter',haze,scene,mirror)
    fx('compose',lit,scene,haze)
    down.forEach((target,i)=>fx('reduce',target,down[i-1]||lit,null,i))
    let prev=down[down.length-1]
    for(let i=swell.length-1;i>=0;i--){
      fx('diffuse',swell[i],prev,down[i]);prev=swell[i]
    }
    fx('finish',null,lit,prev)
  }
  return {resize,render,fly}
}
