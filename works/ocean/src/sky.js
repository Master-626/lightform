import {volume} from './volume.js';
import {randomStream} from './spectrum.js';

export function skyMaps(gpu, src, seed, small) {
  const {gl, texture, target, program, mipmap} = gpu;
  const rng = randomStream(seed * 313);
  const pixels = new Uint8Array(512*512*4);
  for (let i=0; i<pixels.length; i++) pixels[i] = 256*rng();
  const randomMap = texture(512, 512, {format: gl.RGBA8, data: pixels, tile: true});
  const pattern = texture(1024, 1024, {format: gl.RGBA8, mips: true, tile: true});
  program(src('noise'))(target(1024, 1024, {colors:[pattern]}), {randomMap});
  mipmap(pattern);

  const w = Math.min(small ? 2048 : 3584,gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const h = small ? 320 : 512;
  const clouds = texture(w, h, {format: gl.RGBA8, wrapX:true, mips:true});
  const densityMap = volume(gpu,seed);
  program(src('clouds'))(target(w, h, {colors:[clouds]}), {densityMap});
  gpu.release(densityMap);
  mipmap(clouds);
  const bubbles = texture(768,768,{format:gl.RGBA8, mips:true, tile:true});
  program(src('bubbles'))(target(768,768,{colors:[bubbles]}),{pattern,randomMap});
  mipmap(bubbles);
  const coast = terrain(texture, gl, seed);
  return {pattern, randomMap, clouds, coast, bubbles};
}

// Three distant ridgelines. Each profile wraps once around the horizon.
function terrain(texture, gl, seed) {
  const size = Math.min(8192,gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const bytes = new Uint8Array(size*4);
  const random = randomStream(seed + 13);
  const table = Array.from({length: size}, () => random()*2-1);
  function fbm(x, phase) {
    let sum = 0;
    for (let k = 6; k <= 13; k++) {
      const idx = x * (1 << k) + phase;
      const i = Math.floor(idx);
      const a = table[i & (size-1)], b = table[(i+1) & (size-1)];
      const s = idx-i;
      sum += (a * (1-s) + b*s) * .59**(k-6);
    }
    return sum;
  }
  for(let i=0; i<size; i++) {
    const x = i/size;
    const phi = (x-.5)*Math.PI*2;
    const hill = (c, width) => Math.exp(-(((phi-c)/width)**2));
    const headland = hill(-.57,.285) + .68*hill(-1.04,.3) + .4*hill(.88,.27) + .35*hill(2.25,.42);
    const far = .071*headland + .034*hill(-.22,.18) + .027*hill(.56,.14) - .004;
    const mid = .068*headland + .012*hill(-.45,.1) - .012;
    const near = .058*hill(-.85,.41) + .05*hill(.9,.2) + .066*hill(-1.37,.27) - .011;
    [far,mid,near].forEach((z,j) => {
      const h = z + fbm(x, j*1173) * Math.max(0,z+.004)**.72*.16;
      bytes[4*i+j] = Math.max(0, Math.min(255,h*1480));
    });
    bytes[4*i+3] = 255;
  }
  return texture(size, 1, {format:gl.RGBA8, data:bytes, tile:true, mips:true});
}

const mix = (a,b,t) => a.map((v,i) => v+(b[i]-v)*t);
const clamp = x => Math.min(1, Math.max(0,x));
const smooth = (a,b,x) => { const u=clamp((x-a)/(b-a)); return u*u*(3-2*u); };

// Linear radiance at night, during twilight, at the golden hour and in daylight.
// Interpolating on solar altitude also keeps the water and foam in the same light.
export function lighting(hour, storm) {
  const alt = Math.cos((hour-12.3)*Math.PI/12) * .94 + .055;
  const night = 1-smooth(-.17,-.028,alt);
  const gold = smooth(-.07,.089,alt);
  const day = smooth(.082,.44,alt);
  const morning = 1-smooth(9,14,hour);
  const dawn = morning*(1-day)*(1-night)*(1-storm);
  function ramp(dark, twilight, golden, noon, overcast) {
    const sky = mix(mix(mix(dark,twilight,1-night),golden,gold),noon,day);
    return mix(sky,mix(overcast,dark,night*.93),storm);
  }
  const elevation = Math.max(.009,alt*.72) + night*.202;
  const azimuth = .252 - morning*.104 + .023*Math.sin(hour);
  const sun = [Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation),Math.cos(azimuth)*Math.cos(elevation)];
  return {
    sun, day, night, storm, gold, dawn,
    zenith: mix(ramp([.004,.013,.039], [.038,.065,.185], [.011,.057,.114], [.005,.077,.253], [.025,.052,.095]), [.064,.096,.228],dawn),
    horizon: mix(ramp([.061,.124,.197], [.68,.215,.194], [1.26,.348,.054], [.69,.87,1.03], [.296,.381,.425]), [.612,.202,.246],dawn),
    lightColor: mix(ramp([.36,.54,.88], [1.,.225,.119], [1.,.41,.066], [1,.903,.72], [.65,.73,.77]),[1.0,.386,.337],dawn),
    cloudShade: mix(ramp([.004,.012,.026], [.109,.073,.144], [.077,.06,.096], [.31,.415,.53], [.033,.048,.07]), [.158,.119,.206],dawn),
    foamColor: ramp([.062,.13,.213], [.26,.22,.259], [.251,.293,.382], [.7,.904,1.04], [.28,.387,.419]),
    oceanColor: mix(ramp([.003,.018,.037], [.008,.033,.065], [.002,.028,.042], [.001,.06,.092], [.004,.033,.041]),[.018,.058,.124],dawn),
    sourcePower: (.07+.93*gold)*(1-night)+.125*night,
  };
}

// Blend the lighting states themselves on a preset jump. Interpolating only
// the clock would briefly pass through noon on the way from dawn to night.
export function transitionLight(from,to,progress) {
  const u = progress*progress*(3-2*progress);
  const result = {};
  for (const [key, target] of Object.entries(to)) {
    const value = from[key];
    result[key] = Array.isArray(value) ? mix(value,target,u) : value+(target-value)*u;
  }
  const length = Math.hypot(...result.sun);
  result.sun = result.sun.map(n=>n/length);
  return result;
}
