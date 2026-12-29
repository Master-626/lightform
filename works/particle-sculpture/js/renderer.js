import { targets } from './targets.js';
import * as shader from './shaders.js';

export const qualityLevels = {
  low:    { count: 196608,  pixels: 1400000 },
  medium: { count: 327680,  pixels: 2200000 },
  high:   { count: 524288,  pixels: 4100000 },
  ultra:  { count: 1048576, pixels: 8500000 }
};
const tiers = Object.keys(qualityLevels);
class AllocationError extends Error {}

function link(gl, vertex, fragment, outputs) {
  const id = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const part = gl.createShader(type);
    gl.shaderSource(part,src);
    gl.compileShader(part);
    gl.attachShader(id,part);
    if (!gl.getShaderParameter(part,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part));
    gl.deleteShader(part);
  }
  if (outputs) gl.transformFeedbackVaryings(id,outputs,gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(id);
  if (!gl.getProgramParameter(id,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(id));
  const setters = {};
  for (let j=0; j<gl.getProgramParameter(id,gl.ACTIVE_UNIFORMS); j++) {
    const {type,name} = gl.getActiveUniform(id,j);
    const loc = gl.getUniformLocation(id,name);
    const key = name.replace('[0]','');
    switch (type) {
      case gl.FLOAT: setters[key] = v=>gl.uniform1f(loc,v); break;
      case gl.UNSIGNED_INT: setters[key] = v=>gl.uniform1ui(loc,v); break;
      case gl.FLOAT_VEC2: setters[key] = v=>gl.uniform2fv(loc,v); break;
      case gl.FLOAT_VEC3: setters[key] = v=>gl.uniform3fv(loc,v); break;
      case gl.FLOAT_VEC4: setters[key] = v=>gl.uniform4fv(loc,v); break;
      case gl.FLOAT_MAT3: setters[key] = v=>gl.uniformMatrix3fv(loc,false,v); break;
      default: setters[key] = v=>gl.uniform1i(loc,v);
    }
  }
  return (values={})=>{
    gl.useProgram(id);
    for (const k in setters) setters[k](values[k]);
  };
}

function makeSurface(gl, w, h, hdr) {
  const fbo=gl.createFramebuffer(), tex=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texStorage2D(gl.TEXTURE_2D,1,hdr ? gl.RGBA16F : gl.RGBA8,w,h);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
  if (!tex || !fbo || gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteTexture(tex);
    gl.deleteFramebuffer(fbo);
    gl.getError(); // Consume the allocation error before retrying.
    throw new AllocationError('Could not create the light buffer.');
  }
  return {
    w, h,
    bind() {
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
      gl.viewport(0,0,w,h);
    },
    read(unit=0) {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D,tex);
    },
    dispose() {
      gl.deleteTexture(tex);
      gl.deleteFramebuffer(fbo);
    }
  };
}

function rotation(yaw,pitch,roll) {
  const y=Math.cos(yaw), a=Math.sin(yaw), x=Math.cos(pitch), b=Math.sin(pitch);
  const z=Math.cos(roll), c=Math.sin(roll);
  return [z*y-c*a*b, c*y+z*a*b, -a*x, -c*x, z*x, b, z*a+c*y*b, c*a-z*y*b, x*y];
}

// Projected half-width, upper and lower reach in view space. These bound the
// luminous surfaces throughout their animation, excluding the loose spray.
const reach = [
  [4.13,2.72,2.94], [3.86,2.84,2.97], [4.65,3.32,2.74],
  [3.94,2.80,2.77], [4.24,2.87,2.49], [5.24,2.65,2.68]
];
const helix = [4.48,2.77,2.76];
const tips = [[2.6,2.39,-.4],[3.32,2.22,-.69],[3.26,1.59,-.77],
  [2.67,-1.34,-.43],[2.39,-1.74,-.41],[1.56,-2.43,-.34]];
const distance = 10.8;

function fitWings(bounds, camera, time) {
  // Reproject the longest scallops with the same hinge and lens as the GPU.
  for (const [x,y,z] of tips) {
    const a=.28+.28*Math.sin(time*1.76-.38*y);
    const X=x*Math.cos(a)-(z-.46)*Math.sin(a);
    const Y=y+.063*Math.sin(time*1.76);
    const Z=x*Math.sin(a)+(z-.46)*Math.cos(a)+.46;
    for (const side of [-1,1]) {
      const depth=camera[2]*side*X+camera[5]*Y+camera[8]*Z;
      const lens=distance/(distance-depth);
      const px=(camera[0]*side*X+camera[3]*Y+camera[6]*Z)*lens;
      const py=(camera[1]*side*X+camera[4]*Y+camera[7]*Z)*lens;
      bounds[0]=Math.max(bounds[0],Math.abs(px)+.16);
      const edge=.16+.12*Math.abs(camera[2]);
      bounds[1]=Math.max(bounds[1],py+edge);
      bounds[2]=Math.max(bounds[2],-py+edge);
    }
  }
}

function framing(o,camera,snapshot) {
  const a=o.formA===-1 ? snapshot : reach[o.formA], b=reach[o.formB];
  const t=o.morph;
  // Ease out toward the wider braid, allowing for stagger and spring lag.
  const s=Math.min(1,Math.max(0,(Math.min(t,1-t)-.13)/.3));
  const lift=s*s*(3-2*s);
  const bounds=a.map((value,i)=>{
    const endpoint=t<.5 ? value : b[i];
    const middle=Math.max(helix[i],value,b[i]);
    return endpoint+(middle-endpoint)*lift;
  });
  if(o.formA===3 || o.formB===3) {
    // The moving wing tips can reach above the next form. Release that
    // extra headroom before the segment ends so the camera never snaps.
    const wing=o.formA===3 ? 1-t : t;
    if(wing>=.30) fitWings(bounds,camera,o.time);
    else if(wing>0) {
      const projected=bounds.slice();
      fitWings(projected,camera,o.time);
      const f=wing/.30;
      for(let i=0;i<3;i++) bounds[i]+=(projected[i]-bounds[i])*f*f*(3-2*f);
    }
  }
  return bounds;
}

export class Renderer {
  constructor(canvas, quality, seed) {
    const gl=canvas.getContext('webgl2',{
      alpha:false, depth:false, antialias:false, stencil:false, powerPreference:'high-performance'
    });
    if (!gl) throw Error('Please enable WebGL 2 in a hardware-accelerated browser.');
    this.gl=gl;
    this.seed = seed;
    this.hdr=!!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.DITHER);
    this.make = link(gl,targets,shader.empty,['destination','surface']);
    this.step = link(gl,shader.dynamics,shader.empty,['nextPos','nextVel']);
    this.freeze = link(gl,shader.snapshot,shader.empty,['destination','surface']);
    this.draw = link(gl,shader.dots,shader.dotFrag);
    this.thickness = link(gl,shader.thickness,shader.thicknessFrag);
    this.dust = link(gl,shader.atmosphere,shader.dotFrag);
    this.fade = link(gl,shader.fullscreen,shader.empty);
    this.filter = link(gl,shader.fullscreen,shader.filter);
    this.grade = link(gl,shader.fullscreen,shader.composite);
    this.fbos = [];
    this.buffers = new Map();
    this.states = [];
    this.spares = [];
    this.setQuality(quality);
  }

  allocate() {
    const gl=this.gl;
    const buf=gl.createBuffer();
    if (!buf) throw new AllocationError('Could not allocate particle storage.');
    gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,this.count*32,gl.DYNAMIC_COPY);
    gl.bindBuffer(gl.ARRAY_BUFFER,null);
    if (gl.getError()!==gl.NO_ERROR) {
      gl.deleteBuffer(buf);
      throw new AllocationError('Could not allocate particle storage.');
    }
    return buf;
  }

  setQuality(quality) {
    const gl=this.gl;
    if(this.vao) gl.deleteVertexArray(this.vao);
    if(this.stateVao) gl.deleteVertexArray(this.stateVao);
    this.vao=gl.createVertexArray();
    this.stateVao=gl.createVertexArray();
    for (const b of [...this.states,...this.buffers.values(),...this.spares]) gl.deleteBuffer(b);
    this.states.length=this.spares.length=0;
    this.buffers.clear();
    this.quality=quality;
    this.count=qualityLevels[quality].count;
    this.clear=true;
    try {
      // Reserve the complete working set up front so an interruption cannot
      // run out of space halfway through a transform feedback pass.
      for(let i=0;i<2;i++) this.states.push(this.allocate());
      for(let i=0;i<3;i++) this.spares.push(this.allocate());
      this.resize();
    } catch(error) {
      this.retry(error);
    }
  }

  retry(error) {
    const smaller=tiers[tiers.indexOf(this.quality)-1];
    if(!smaller || !(error instanceof AllocationError) || this.gl.isContextLost()) throw error;
    this.setQuality(smaller);
  }

  resize() {
    const gl=this.gl;
    const scale=Math.min(window.devicePixelRatio || 1,2,
      Math.sqrt(qualityLevels[this.quality].pixels / (innerWidth*innerHeight)));
    let w=Math.max(1,Math.round(scale*innerWidth));
    let h=Math.max(1,Math.round(scale*innerHeight));
    if(this.fbos[0]?.w===w && this.fbos[0]?.h===h && this.fbos.length===7) return;
    gl.canvas.width=w;
    gl.canvas.height=h;
    for (const f of this.fbos) f.dispose();
    this.fbos=[];
    try {
      for (let i=0;i<7;i++) {
        this.fbos.push(makeSurface(gl,w,h,this.hdr));
        w=Math.max(1,Math.floor(w/2)); h=Math.max(1,Math.floor(h/2));
      }
    } catch(error) {
      this.retry(error);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    this.clear=true;
  }

  stateAttributes(stride=32) {
    this.attributes([this.states[0]],stride);
  }

  attributes(buffers,stride=32) {
    const gl=this.gl;
    // A disabled attribute still references its buffer. Keep snapshots and
    // point drawing on a VAO that has never referenced a target buffer.
    gl.bindVertexArray(buffers.length===1 ? this.stateVao : this.vao);
    buffers.forEach((b,i)=>{
      gl.bindBuffer(gl.ARRAY_BUFFER,b);
      for(let j=0;j<2;j++){
        const slot=i*2+j;
        gl.vertexAttribPointer(slot,4,gl.FLOAT,false,stride,j*16);
        gl.enableVertexAttribArray(slot);
      }
    });
    gl.bindBuffer(gl.ARRAY_BUFFER,null);
  }

  feedback(buffer) {
    const gl=this.gl;
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,buffer);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS,0,this.count);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
    gl.bindVertexArray(null);
  }

  // Keep at most three target buffers, including any interruption snapshot.
  target(form) {
    let dest=this.buffers.get(form);
    if (dest) {
      this.buffers.delete(form);
    } else {
      if(this.buffers.size>=3) {
        const key=this.buffers.keys().next().value;
        dest=this.buffers.get(key);
        this.buffers.delete(key);
      } else dest=this.spares.pop();
      if (form !== -1) {
        this.make({form,seed:this.seed});
        this.feedback(dest);
      }
    }
    this.buffers.set(form,dest);
    return dest;
  }

  snapshot() {
    this.frozenBounds=this.bounds;
    const dest=this.target(-1);
    this.stateAttributes();
    this.freeze();
    this.feedback(dest);
  }

  // Keep at most one animation frame in flight. This also keeps input responsive
  // if the browser is using a software implementation of WebGL.
  ready() {
    if (!this.fence) return true;
    const gl=this.gl;
    if (gl.clientWaitSync(this.fence,0,0)===gl.TIMEOUT_EXPIRED) return false;
    gl.deleteSync(this.fence);
    this.fence=null;
    return true;
  }

  frame(o) {
    const gl=this.gl, [scene, halo]=this.fbos;
    const from=this.target(o.formA), to=this.target(o.formB);
    const aspect=scene.w/scene.h;
    const camera=rotation(
      o.yaw+.18*Math.sin(o.time*.28),
      o.pitch+.095*Math.sin(o.time*.32-.31),
      .069*Math.sin(o.time*.23));
    this.bounds=framing(o,camera,this.frozenBounds);
    const [width,up,down]=this.bounds;
    const [top,bottom]=o.ui ? o.margins : [.068,.068];
    const fit=Math.min(.278,.918*aspect*o.stageWidth/width,2*(1-top-bottom)/(up+down));
    const scale=fit*o.zoom;
    const view=[scale/aspect,scale,bottom-top-(up-down)*fit*.5,distance];
    const panX=Math.min(0,1.918*o.stageWidth-1-width*fit/aspect);
    const shared={...o, seed:this.seed, view, camera,panX};
    this.attributes([this.states[0],from,to]);
    this.step(shared);
    this.feedback(this.states[1]);
    this.states.reverse();

    gl.enable(gl.BLEND);
    const flight = Math.sin(Math.PI*o.morph);
    // Reuse a bloom mip before filtering. Every fourth particle contributes
    // to the depth estimate, then the complete set samples it while drawing.
    const depth=this.fbos[3];
    const strength=[2.23,1.46,.28,0,1.65,1.34];
    const opacityA=strength[o.formA] ?? .8;
    const absorption=opacityA+(strength[o.formB]-opacityA)*o.morph+flight*.72;
    if(absorption>0) {
      depth.bind();
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.blendFunc(gl.ONE,gl.ONE);
      this.stateAttributes(128);
      const weight=.025*(524288/this.count)*(scene.h/540)**2*(scale/.25)**2;
      this.thickness({...shared,weight});
      gl.drawArrays(gl.POINTS,0,this.count/4);
      gl.bindVertexArray(null);
    }
    scene.bind();
    depth.read();
    const persistence = .015+.067*flight+.026*Math.abs(o.pointer[2]);
    let decay = 0;
    if (o.reset || this.clear || !o.trails || o.delta===0) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.clear=false;
    } else {
      // RGBA8 must round even the last nonzero level down to black.
      decay = Math.min(this.hdr ? .92 : .48,Math.exp(-o.delta/(persistence*o.trails)));
      gl.blendColor(0,0,0,decay);
      gl.blendFunc(gl.ZERO,gl.CONSTANT_ALPHA);
      this.fade();
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    const screenScale = Math.min(1,fit/.255);
    const uniforms={
      ...shared, pixel:scene.h/1040*Math.pow(screenScale,.58),
      gain:(1.-decay), density:.167*(524288/this.count)*Math.pow(screenScale,.84)
    };
    gl.blendFunc(gl.ONE,gl.ONE);
    this.dust({...uniforms,panX:0});
    gl.drawArrays(gl.POINTS,0,6800);
    this.stateAttributes();
    this.draw({...uniforms,blockers:0,absorption});
    gl.drawArrays(gl.POINTS,0,this.count);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);

    // The downsample chain becomes the destination of additive upsampling.
    const blur=(src,dest,d,amount)=>{
      dest.bind();
      src.read();
      this.filter({source:0, offset:[d/src.w,d/src.h], amount});
      gl.drawArrays(gl.TRIANGLES,0,3);
    };
    const last=this.fbos.length-1;
    if(o.bloom>0) {
      for (let i=1;i<=last;i++) blur(this.fbos[i-1],this.fbos[i],1.05,1);
      gl.enable(gl.BLEND);
      for (let i=last;i>1;i--) blur(this.fbos[i],this.fbos[i-1],.84,.78);
      gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,scene.w,scene.h);
    scene.read(); halo.read(1); this.fbos[last].read(2);
    this.grade({source:0,halo:1,fog:2,exposure:o.exposure,bloom:o.bloom,aspect,colors:o.colors,time:o.time});
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(this.fence) gl.deleteSync(this.fence);
    this.fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  }
}

