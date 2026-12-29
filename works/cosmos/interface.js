const byId = id => document.getElementById(id);
const press = (id, fn) => byId(id).addEventListener('click', fn);
const icon = (id, name) => byId(id).querySelector('use').setAttribute('href','#i-'+name);
const clamp = (x,lo,hi) => Math.max(lo,Math.min(hi,x));
const percent = x => Math.round(x*100)+'%';
const angle = x => Number(x.toFixed(1))+'°';
const digits = n => String(n).padStart(2,'0');

export function installInterface(state,{request,preset,save}) {
  const {target} = state;
  const canvas = byId('sky');
  const about = byId('about');
  const panel = byId('panel');
  const rates = byId('rates');
  const pointers = new Map();
  const sliders = [
    ['elevation','Elevation',2,88,0.1,angle],
    ['roll','Camera roll',-90,90,0.5,angle],
    ['exposure','Disk brightness',0,2.5,0.01,percent],
    ['beaming','Doppler beaming',0,1,0.01,percent],
    ['stars','Starfield',0,2,0.01,percent],
    ['bloom','Bloom',0,2,0.01,percent]
  ];
  const colors = [...byId('colors').children];

  function updateInputs() {
    for(const [key,,min,max,,format] of sliders) {
      const input = byId(key);
      input.value = target[key];
      input.style.setProperty('--progress',((target[key]-min)/(max-min))*100+'%');
      input.setAttribute('aria-valuetext',format(target[key]));
      byId(key+'Value').value = format(target[key]);
    }
  }

  function sync() {
    icon('play',state.playing ? 'pause' : 'play');
    byId('play').setAttribute('aria-label',state.playing ? 'Pause' : 'Play');
    byId('orbit').setAttribute('aria-checked',state.orbit);
    byId('speed').querySelector('span').textContent = state.speed+'×';
    byId('counter').textContent = digits(1+state.index);
    byId('name').textContent = target.name;
    byId('quality').value = state.quality;
    for (let i=0; i<rates.children.length; i++) {
      rates.children[i].setAttribute('aria-pressed',state.speed === state.rates[i]);
    }
    colors.forEach((button,i) => button.setAttribute('aria-pressed',i===target.palette));
    updateInputs();
  }

  function togglePanel(open) {
    if (open === !panel.hidden) return;
    panel.hidden = !open;
    byId('controls').setAttribute('aria-expanded',open);
    document.body.classList.toggle('adjusting',open);
    if(open) {
      updateInputs();
      toggleRate(false);
      panel.scrollTop = 0;
      byId('closePanel').focus({preventScroll:true});
    } else {
      byId('controls').focus({preventScroll:true});
    }
  }
  function toggleRate(open) {
    rates.hidden = !open;
    byId('speed').setAttribute('aria-expanded',open);
  }
  function hide(value) {
    state.hidden = value;
    toggleRate(false);
    togglePanel(false);
    document.body.classList.toggle('clean',value);
    if (value) canvas.focus({preventScroll:true});
  }
  function play() {
    state.playing = !state.playing;
    sync();
    request();
  }
  function orbit(enable) {
    state.orbit = enable;
    if(enable) state.playing = true;
    sync();
    request();
  }
  async function fullscreen() {
    try {
      if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      hide(true);
    }
  }
  document.addEventListener('fullscreenchange',()=>{
    icon('fullscreen',document.fullscreenElement ? 'collapse' : 'full');
    byId('fullscreen').setAttribute('aria-label',document.fullscreenElement?'Exit fullscreen':'Enter fullscreen');
  });
  if(!document.fullscreenEnabled) byId('fullscreen').hidden = true;

  for (const [key,label,min,max,step] of sliders) {
    const row = document.createElement('div');
    row.innerHTML = `<label for="${key}">${label}<output id="${key}Value" for="${key}"></output></label>
      <input id="${key}" min="${min}" max="${max}" step="${step}" type="range">`;
    byId('ranges').appendChild(row);
    const input = byId(key);
    input.addEventListener('input',()=>{
      target[key] = input.valueAsNumber;
      if(key === 'elevation') orbit(false);
      updateInputs();
      request();
    });
  }
  for (const speed of state.rates) {
    const button = document.createElement('button');
    button.innerHTML = speed+'×<svg><use href="#i-check"/></svg>';
    button.onclick = () => {
      state.speed = speed;
      toggleRate(false);
      sync();
      request();
    };
    rates.appendChild(button);
  }
  colors.forEach((button,i) => {
    button.onclick = () => {
      target.palette = i;
      request();
      sync();
    };
  });
  byId('quality').onchange = event => {
    state.quality = event.target.value;
    request();
  };
  // Keyboard activation stays with the tabbed button. Pointer activation
  // returns Space to the scene, even when the browser changes focus styles.
  function choose(event,index) {
    preset(index);
    if (event.detail > 0 || event.pointerType) canvas.focus({preventScroll:true});
  }
  press('prev',event=>choose(event,state.index-1));
  press('next',event=>choose(event,state.index+1));
  press('play',play);
  press('speed',()=>toggleRate(rates.hidden));
  press('orbit',()=>orbit(!state.orbit));
  press('reset',()=>preset(state.index,true));
  press('restore',event=>choose(event,state.index));
  press('fullscreen',fullscreen);
  press('controls',()=>togglePanel(panel.hidden));
  press('closePanel',()=>togglePanel(false));
  press('info',()=>{togglePanel(false); byId('info').focus(); about.showModal();});
  press('closeInfo',()=>about.close());
  press('hide',()=>hide(true));
  press('hidePanelUI',()=>hide(true));
  press('save',save);

  about.addEventListener('click',event=>{
    if(event.target !== about) return;
    const {left,right,top,bottom} = about.getBoundingClientRect();
    if(event.clientX<left || event.clientX>right || event.clientY<top || event.clientY>bottom) about.close();
  });
  document.addEventListener('pointerdown',event=>{
    if(!event.target.closest('.rate')) toggleRate(false);
    if(!panel.hidden && canvas===event.target) {
      event.preventDefault();
      togglePanel(false);
    }
  });

  let tapped = false;
  const separation = () => {
    const [a,b] = pointers.values();
    return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
  };
  function zoom(factor) {
    target.zoom = clamp(target.zoom*factor,0.4,2.2);
    request();
  }
  canvas.addEventListener('pointerdown',event=>{
    if (event.button !== 0) return;
    pointers.set(event.pointerId,event);
    tapped = pointers.size === 1;
    canvas.setPointerCapture(event.pointerId);
    request();
  });
  canvas.addEventListener('pointermove',event=>{
    const prev = pointers.get(event.pointerId);
    if (!prev) return;
    const x = event.clientX-prev.clientX, y = event.clientY-prev.clientY;
    if (tapped && Math.abs(x)+Math.abs(y) < 3) return;
    tapped = false;
    const multi = pointers.size >= 2;
    const distance = multi ? separation() : 0;
    pointers.set(event.pointerId,event);
    if(multi) return zoom(separation()/distance);
    if(state.orbit) orbit(false);
    if(event.shiftKey) target.roll = clamp(target.roll+x*0.16,-90,90);
    else {
      target.yaw -= x*0.103;
      target.elevation = clamp(target.elevation+y*0.12,2,88);
    }
    if(!panel.hidden) updateInputs();
    request();
  });
  function release(event) {
    pointers.delete(event.pointerId);
    if(event.type==='pointerup' && tapped && state.hidden) hide(false);
    request();
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,release);
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    const amount = e.deltaY*(e.deltaMode===0?1:24);
    zoom(Math.exp(-clamp(amount,-240,240)*(e.ctrlKey?0.009:0.0012)));
  },{passive:false});
  canvas.addEventListener('dblclick',()=>preset(state.index,true));

  window.addEventListener('keydown',event=>{
    if(byId('ui').inert || about.open || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if(event.target.matches('input,select') && key.startsWith('arrow')) return;
    if(event.target.matches('button,select') && key===' ') return;
    if(event.repeat && !['arrowleft','arrowright','+','-','='].includes(key)) return;
    switch(key) {
      case ' ': play(); break;
      case 'o': orbit(!state.orbit); break;
      case 'r': preset(state.index,true); break;
      case 'f': fullscreen(); break;
      case 'h': hide(!state.hidden); break;
      case 'c': if(!state.hidden) togglePanel(panel.hidden); break;
      case 'arrowleft': preset(state.index-1); break;
      case 'arrowright': preset(state.index+1); break;
      case '=': case '+': zoom(1.1); break;
      case '-': zoom(1/1.1); break;
      case '1': case '2': case '3': case '4': preset(Number(key)-1); break;
      case 'escape':
        if (!rates.hidden) toggleRate(false);
        else if (!panel.hidden) togglePanel(false);
        else hide(false);
        break;
      default: return;
    }
    event.preventDefault();
  });
  sync();
  return {sync,updateInputs,dragging:()=>pointers.size>0,editing:()=>!panel.hidden};
}
