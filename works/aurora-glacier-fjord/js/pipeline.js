// WebGL2 frame graph. The reflection and sky share a buffer across the horizon.
function createRenderer(gl) {
  const hdr=!!gl.getExtension("EXT_color_buffer_float");
  const common=`#version 300 es
  precision highp float;
  precision highp int;
  uniform float uTime, intensity, mirror, lens;
  uniform vec2 size;
  uniform vec3 eye, look, right, up, sun, climate;
  uniform sampler2D randomMap;
  vec4 project(vec3 p){
    float z=dot(p,look);
    return vec4(dot(p,right)*size.y/size.x/lens,dot(p,up)/lens,1.000136*z-.100007,z);
  }
  `;
  const quad=common+`
  out vec2 uv;
  void main(){
    uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    gl_Position=vec4(uv*2.-1.,.99999,1.);
  }`;
  const utils=`
  out vec4 frag;
  vec3 ray(){
    vec2 xy=(2.*gl_FragCoord.xy-size)/size.y;
    return normalize(look+lens*(xy.x*right+xy.y*up));
  }
  vec3 hash3(vec2 p) {
    vec3 a=fract(p.xyx*vec3(.1031,.0973,.1099));
    a+=dot(a,a.yzx+31.73);
    return fract((a.xxy+a.yzz)*a.zyx);
  }
  float value(vec2 p){
    return texture(randomMap,p/256.).b;
  }
  float fbm(vec2 p){
    mat2 m=mat2(1.62,-1.23,1.23,1.62);
    float n=value(p)*.526;
    p=m*p+31.1;n+=.259*value(p);
    p=m*p+17.7;n+=.133*value(p);
    p=m*p+57.3;n+=.082*value(p);
    return n;
  }`;
  const screen=common+utils+'in vec2 uv;\n';
  function program(name,vs,fs) {
    const id=gl.createProgram();
    for(const [type,code] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,code);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(name+" "+gl.getShaderInfoLog(shader));
      gl.attachShader(id,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(id);
    if(!gl.getProgramParameter(id,gl.LINK_STATUS)) throw Error(name+" "+gl.getProgramInfoLog(id));
    const locations={};
    for(let i=0;i<gl.getProgramParameter(id,gl.ACTIVE_UNIFORMS);i++){
      const k=gl.getActiveUniform(id,i).name;
      locations[k]=gl.getUniformLocation(id,k);
    }
    return {id,loc:locations};
  }
  const sky=program("Atmosphere",quad,screen+Sky.atmosphere);
  const curtains=program("Curtains",common+Sky.curtainVS,common+utils+Sky.curtainFS);
  const solid=program("Solids",common+Materials.surfaceVS,common+utils+Materials.surfaceFS);
  const ocean=program("Sea",quad,screen+Materials.sea);

  const down=program("Bloom",quad,screen+`
    uniform sampler2D source;
    uniform vec2 stepSize;
    uniform bool extract;
    void main(){
      vec2 a=stepSize*vec2(.98,.98);
      vec2 b=stepSize*vec2(-.98,.98);
      vec3 c=texture(source,uv).rgb*.25;
      c+=(texture(source,uv+a).rgb+texture(source,uv-a).rgb+texture(source,uv+b).rgb+texture(source,uv-b).rgb)*.1875;
      float peak=max(c.g,max(c.r,c.b));
      if(extract)c*=smoothstep(.135,.63,peak);
      frag=vec4(c,1.);
    }`);
  const output=program("Display",quad,screen+`
    uniform sampler2D scene,nearGlow,midGlow,farGlow;
    uniform float exposure;
    float luma(vec3 c) {return dot(c,vec3(.23,.62,.15));}
    vec3 smoothEdges() {
      vec2 d=1./size;
      vec3 m=texture(scene,uv).rgb;
      vec3 a=texture(scene,uv+d*vec2(-.64,.64)).rgb;
      vec3 b=texture(scene,uv+d*.64).rgb;
      vec3 c=texture(scene,uv-d*.64).rgb;
      vec3 e=texture(scene,uv+d*vec2(.64,-.64)).rgb;
      vec4 l=vec4(luma(a),luma(b),luma(c),luma(e));
      float lo=min(min(l.x,l.y),min(l.z,l.w));
      float hi=max(max(l.x,l.y),max(l.z,l.w));
      if(hi-lo<max(.018,hi*.14))return m;
      vec2 tangent=vec2(l.z+l.w-l.x-l.y,l.x+l.z-l.y-l.w);
      vec2 axis=normalize(tangent+vec2(1.e-6))*d;
      vec3 edge=(texture(scene,uv+axis*.58).rgb+texture(scene,uv-axis*.58).rgb)*.5;
      return mix(m,edge,.52)*.89+(a+b+c+e)*.0275;
    }
    vec3 aces(vec3 x) {
      return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
    }
    void main(){
      vec3 light=smoothEdges();
      vec3 bloom=.065*texture(nearGlow,uv).rgb+.105*texture(midGlow,uv).rgb+.18*texture(farGlow,uv).rgb;
      light+=bloom;
      vec2 offset=(uv-.5)*vec2(.86,1.);
      float vignette=1.-.98*dot(offset,offset);
      vec3 display=pow(aces(exposure*vignette*light),vec3(.45455));
      float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      frag=vec4(display+(grain-.5)*.009,1.);
    }`);

  function mesh(data,attributes) {
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data.v),gl.STATIC_DRAW);
    const stride=attributes.reduce((a,b)=>a+b)*4;
    let offset=0;
    attributes.forEach((count,i)=>{
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,count,gl.FLOAT,false,stride,offset);
      offset+=count*4;
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(data.i),gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return {vao,count:data.i.length,ranges:data.ranges};
  }
  const [coast,bergs]=World.landscape().map(batch=>mesh(batch,[3,3,3]));
  const ribbon=mesh(Sky.curtain(),[4]);
  const randomMap=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D,randomMap);
  const noise=Uint8Array.from({length:256*256*4},()=>World.rand()*256);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,noise);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.activeTexture(gl.TEXTURE1);
  const targets=[];
  let width=0,height=0,coastKey;
  function target(w,h,depth) {
    const texture=gl.createTexture(), fb=gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texStorage2D(gl.TEXTURE_2D,1,hdr?gl.RGBA16F:gl.RGBA8,w,h);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    let rb;
    if(depth){
      rb=gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER,rb);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);
    }
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete frame buffer');
    return {texture,fb,rb,w,h};
  }
  function resize(w,h) {
    if(w===width&&h===height)return;
    gl.activeTexture(gl.TEXTURE1);
    coastKey=null;
    width=gl.canvas.width=w;
    height=gl.canvas.height=h;
    for(const t of targets){
      gl.deleteFramebuffer(t.fb); gl.deleteTexture(t.texture);
      if(t.rb) gl.deleteRenderbuffer(t.rb);
    }
    targets.length=0;
    targets.push(target(w,h,true),target(w,h,true));
    // Two full-resolution color/depth caches follow the bloom chain.
    for(let i=1;i<=6;i++)targets.push(target(Math.max(1,w>>i),Math.max(1,h>>i),false));
    targets.push(target(w,h,true),target(w,h,true));
  }
  function bind(t) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,t?t.fb:null);
    gl.viewport(0,0,t?t.w:width,t?t.h:height);
  }
  function read(uniform,t,unit=1) {
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,t.texture);
    gl.uniform1i(uniform,unit);
  }
  function rect(){gl.drawArrays(gl.TRIANGLES,0,3);}
  function frame(o) {
    const {yaw,pitch,eye,time,climate,sun,intensity,exposure,fov,slices}=o;
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    function use(shader) {
      gl.useProgram(shader.id);
      const l=shader.loc;
      gl.uniform2f(l.size,width,height);
      if(l.eye)gl.uniform3fv(l.eye,eye);
      if(l.look){
        gl.uniform3f(l.look,sy*cp,sp,cy*cp);
        gl.uniform3f(l.right,cy,0,-sy);
        gl.uniform3f(l.up,-sy*sp,cp,-cy*sp);
        gl.uniform1f(l.lens,Math.tan(fov*Math.PI/360));
      }
      if(l.sun)gl.uniform3fv(l.sun,sun);
      if(l.climate)gl.uniform3fv(l.climate,climate);
      if(l.uTime)gl.uniform1f(l.uTime,time);
      if(l.intensity)gl.uniform1f(l.intensity,intensity);
      return l;
    }
    // Bound the visible azimuth with two vertical planes. Looking steeply up
    // or down, the frustum can span the whole horizon, so skip rejection.
    const tan=Math.tan(fov*Math.PI/360);
    const half=Math.atan2(tan*width/height,Math.max(0,cp-tan*Math.abs(sp)));
    const c=Math.cos(half),s=Math.sin(half);
    function draw(mesh,mirror) {
      gl.uniform1f(use(solid).mirror,mirror);
      gl.bindVertexArray(mesh.vao);
      let start=0,count=0;
      function flush() {
        if(count)gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,start*4);
        count=0;
      }
      for(const box of mesh.ranges) {
        const x=box.x-eye[0],z=box.z-eye[2];
        if(c>1.e-4 && Math.abs(x*cy-z*sy)*c-(x*sy+z*cy)*s>box.radius)continue;
        if(start+count!==box.first){flush();start=box.first;}
        count+=box.count;
      }
      flush();
      gl.bindVertexArray(null);
    }

    // Only static surfaces are cached. Keep depth with the color so drifting
    // ice can pass both in front of and behind the glacier in either view.
    const [reflection,scene]=targets;
    const key=[...eye,yaw,pitch,fov,...climate,...sun].join(',');
    gl.enable(gl.DEPTH_TEST);
    if(coastKey!==key) {
      for(let i=0;i<2;i++) {
        bind(targets[8+i]);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        draw(coast,i?1:-1);
      }
      coastKey=key;
    }
    function base(index,mirror) {
      bind(targets[index]);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,targets[8+index].fb);
      gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,targets[index].fb);
      draw(bergs,mirror);
      gl.depthMask(false);
    }
    base(0,-1);
    use(sky);
    rect();
    gl.uniform1i(use(curtains).slices,slices);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.bindVertexArray(ribbon.vao);
    gl.drawElementsInstanced(gl.TRIANGLES,ribbon.count,gl.UNSIGNED_INT,0,2*slices);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.depthMask(true);

    base(1,1);
    read(use(ocean).reflection,reflection);
    rect();
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);

    gl.useProgram(down.id);
    for(let i=2;i<8;i++) {
      const src=targets[i-1];
      bind(targets[i]);
      read(down.loc.source,src);
      gl.uniform2f(down.loc.stepSize,1/src.w,1/src.h);
      gl.uniform1i(down.loc.extract,i===2);
      rect();
    }
    bind(null);
    const l=use(output);
    read(l.scene,scene);read(l.nearGlow,targets[3],2);read(l.midGlow,targets[5],3);read(l.farGlow,targets[7],4);
    gl.uniform1f(l.exposure,exposure);
    rect();
  }
  return {resize,frame,hdr};
}
