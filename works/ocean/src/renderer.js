import {makeSloop} from './sloop.js';
import {graphics, sources} from './gl.js';
import {makeOcean} from './spectrum.js';
import {skyMaps} from './sky.js';
import {makePicker} from './picker.js';

function mesh({gl,create}, width, height) {
  const vertexArray = create('VertexArray');
  gl.bindVertexArray(vertexArray);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, create('Buffer'));
  const indices = new Uint32Array((width-1)*(height-1)*6);
  let k = 0;
  for(let j=0;j<height-1;j++) for(let i=0;i<width-1;i++) {
    const a = j*width+i;
    indices[k++] = a; indices[k++] = a+width; indices[k++] = a+1;
    indices[k++] = a+1; indices[k++] = a+width; indices[k++] = a+width+1;
  }
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return () => {
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(vertexArray);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_INT,0);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
  };
}

export function view(camera, aspect, swellHeight=0) {
  const {yaw, pitch, height, fov} = camera;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const p = Math.cos(pitch), q = Math.sin(pitch);
  const basis = [cos,0,-sin,sin*q,p,cos*q,sin*p,-q,cos*p];
  // Keep portrait views wide enough for the composition, with the bottom
  // edge of the frustum still in front of the camera at maximum depression.
  const lens = Math.min(Math.tan(fov*.5)*Math.max(1,.87/aspect),
    Math.tan(1.49-Math.max(0,pitch)));
  const orbit = 8;
  // Leave over four RMS elevations plus clearance for the near plane.
  // The lens can still zoom in when the requested altitude hits this floor.
  const altitude = Math.max(height,1.04*swellHeight+.32);
  return {basis, lens: [lens*aspect,lens], eye: [-sin*orbit,altitude,orbit*(1-cos)]};
}

// Context restoration can reuse the last working GLSL even if the static
// host is temporarily unavailable. A failed first load can still be retried.
let shaders;
export async function renderer(canvas, options) {
  const src = shaders || await sources('grid water atmosphere ripples noise clouds sky evolve fft derive bloom grade sloop canvas gulls feather bubbles spray mist');
  const gpu = graphics(canvas);
  try {
    const instance = build(canvas, gpu, src, options);
    shaders = src;
    return instance;
  } catch (error) {
    if (!gpu.gl.isContextLost()) gpu.dispose();
    throw error;
  }
}

function build(canvas, gpu, src, {seed,quality}) {
  const {gl, target, program} = gpu;
  const small = quality === 'low';
  const grid = small ? [232,182] : quality === 'high' ? [540,424] : [368,302];
  const draw = mesh(gpu,...grid);
  const sail = makeSloop(gpu);
  const picker = makePicker(gpu);
  const droplets = program(src('mist'),src('spray'));
  const birds = program(src('feather'),src('gulls'));
  const sloop = program(src('canvas'),src('sloop'));
  const sky = program(src('sky')), water = program(src('water'),src('grid'));
  const downsample = program(src('bloom')), grade = program(src('grade'));
  const simulate = makeOcean(gpu,src,seed,small?128:256);
  const maps = skyMaps(gpu,src,seed,small);
  let scene, pyramid, waves, mirror, projection;

  function resize(width,height) {
    if(scene && scene.w === width && scene.h === height) return;
    canvas.width = width;
    canvas.height = height;
    if (scene) {
      scene.dispose();
      mirror.dispose();
      pyramid.forEach(p => p.dispose());
    }
    scene = target(width,height,{depth:true});
    mirror = target(Math.ceil(width*.65),Math.ceil(height*.65),{depth:true});
    pyramid = [2,4,8,16,32].map(d => target(Math.max(1,width/d|0),Math.max(1,height/d|0)));
  }

  function render({camera,settings,light,t,dt,drops,reset,updateOcean}) {
    if (!waves || reset || updateOcean) waves = simulate(t,dt,settings,reset);
    projection = view(camera,scene.w/scene.h,waves.height);
    const params = {...waves, ...maps, ...settings, ...light,
      ...projection, t, grid, pixelAngle: 2*projection.lens[1]/scene.h,
      drops: drops.length ? drops : [0,0,0,1], dropCount:drops.length/4};
    const drift = 2*Math.PI*.000086*t;
    params.cloudRotation = [Math.cos(drift), Math.sin(drift)];
    params.boat = [-33.5 + 3.5*Math.sin(.064*t), 111];
    params.reflectMap = mirror.tex;
    if (settings.boatEnabled) sloop(mirror,{...params,mirror:-1,pixelAngle:2*projection.lens[1]/mirror.h},() => sail(true));
    sky(scene,params);
    if(settings.birds && params.night < .7) {
      birds(scene,params,() => {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,42,7);
        gl.disable(gl.BLEND);
      });
    }
    water(scene,params,draw);
    if (settings.boatEnabled) sloop(scene,{...params,mirror:1},sail);
    if (settings.foam>.01 && settings.wind>5 && !small) {
      droplets(scene,params,()=>{
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);
        gl.drawArrays(gl.POINTS,0,65536);
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        gl.disable(gl.DEPTH_TEST);
      });
    }
    pyramid.forEach((out,i) => downsample(out, {source:i?pyramid[i-1].tex:scene.tex, extract:i===0?1:0}));
    grade(null,{source:scene.tex,bloom1:pyramid[0].tex,bloom2:pyramid[2].tex,bloom3:pyramid[3].tex,bloom4:pyramid[4].tex});
    return waves.height;
  }
  return {resize,render,
    pick: picker.request, pollPicks: () => picker.poll(scene,projection),
    cancelPicks: picker.clear,
    dispose() { picker.clear(); gpu.dispose(); },
    maxSize: Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))};
}
