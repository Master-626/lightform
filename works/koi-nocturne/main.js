import { renderer } from './renderer.js'

const canvas = document.querySelector('canvas')
const play = document.querySelector('#play')
const save = document.querySelector('#save')
const swatches = [...document.querySelectorAll('.colors button')]
const message = document.querySelector('#message')
const low = new URLSearchParams(location.search).get('quality') === 'low'
const state = {
  time: 0,
  palette: [1, 0, 0],
  pearl: [0, 0, 0],
  pulse: 3,
  waves: new Float32Array(32),
  newest: 0,
  lure: { x: 0, y: 0, tailX: 0, tailY: 0, weight: 0 }
}
const goal = { x: 0, y: 0, until: 0, pending: false }
let scene, previous, frame, pointer
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches
let palette = 0
let count = 0, sampleStart

function ripple(x, y, strength) {
  // Keep each burst in its own slot so its particle seeds survive the next drop.
  const { waves } = state
  state.newest = (state.newest + 4) % waves.length
  waves.set([x, y, paused ? .24 : .01, strength], state.newest)
}

// A drop strikes exactly under the finger. Near the shore the current carries
// the pearl inwards, leaving room for both fish to turn around it.
function reach(x, extent) {
  const bank = Math.min(1.24, extent * .6)
  const start = extent - 1.5 * bank
  const over = Math.max(0, Math.abs(x) - start)
  return x - Math.sign(x) * over * over / (over + bank * .75)
}

function advance(dt) {
  state.time += dt
  const { lure, waves, pearl, view } = state
  const mix = 1 - Math.exp(-dt * 6)
  const active = pointer !== undefined || state.time < goal.until
  const weight = active ? 1 : 0
  const x = reach(goal.x, view[0]), y = reach(goal.y, view[1])
  pearl[0] += (x - pearl[0]) * mix
  pearl[1] += (y - pearl[1]) * mix
  state.pulse += dt * 1.48
  if (!goal.pending) pearl[2] = Math.max(0, pearl[2] - dt * 4)
  lure.weight += (weight - lure.weight) * (active ? mix : 1 - Math.exp(-dt * 1.74))
  const pursuit = 1 - Math.exp(-dt * (active ? 4.5 : 1.5))
  lure.x += (x * weight - lure.x) * pursuit
  lure.y += (y * weight - lure.y) * pursuit
  const follow = 1 - Math.exp(-dt * 2.65)
  lure.tailX += (lure.x - lure.tailX) * follow
  lure.tailY += (lure.y - lure.tailY) * follow
  const arrived = lure.weight > .96 && Math.hypot(x - lure.x, y - lure.y) < .05
  if (goal.pending && pointer === undefined && (arrived || !active)) {
    goal.pending = false
    state.pulse = 0
    ripple(x, y, .72)
  }
  for (let i = 0; i < waves.length; i += 4) {
    if (!waves[i+3]) continue
    waves[i+2] += dt
    waves[i+3] *= Math.exp(-dt * 1.6)
    if (waves[i+2] > 2.5) waves[i+3] = 0
  }
  state.palette.forEach((value, i) => {
    state.palette[i] += (Number(i === palette) - value) * mix
  })
}

function render(now) {
  // Ignore startup and resize stalls, then check 24 frames against 20 fps.
  if (count === 4) sampleStart = now
  if (++count === 29) {
    const ms = (now - sampleStart) / 24
    if (ms > 50) scene.lighten(ms)
    count = 0
  }
  if (previous) advance(Math.min(.16, (now - previous) / 1000))
  previous = now
  scene.draw(state)
  frame = requestAnimationFrame(render)
}

function resize() {
  if (!scene) return
  count = 0
  const old = state.view
  state.view = scene.resize()
  if (old) {
    // Keep a live gesture in the same place on screen across rotations.
    const sx = state.view[0] / old[0], sy = state.view[1] / old[1]
    for (const point of [goal, state.lure]) {
      point.x *= sx
      point.y *= sy
    }
    state.lure.tailX *= sx
    state.lure.tailY *= sy
    state.pearl[0] *= sx
    state.pearl[1] *= sy
    for (let i = 0; i < state.waves.length; i += 4) {
      state.waves[i] *= sx
      state.waves[i+1] *= sy
    }
  }
  if (paused) scene.draw(state)
}

function playback() {
  cancelAnimationFrame(frame)
  count = 0
  previous = 0
  document.body.classList.toggle('paused', paused)
  play.title = (paused ? 'Play' : 'Pause') + ' (Space)'
  play.setAttribute('aria-label', paused ? 'Play' : 'Pause')
  if (scene && !paused && !document.hidden) frame = requestAnimationFrame(render)
}

function toggle() {
  paused = !paused
  release()
  playback()
}

function choose(index) {
  palette = index
  swatches.forEach((button, i) => {
    button.setAttribute('aria-pressed', i === index)
    if (paused) state.palette[i] = Number(i === index)
  })
  document.querySelector('#color').textContent = swatches[index].getAttribute('aria-label')
  if (paused) scene.draw(state)
}

function feed(x, y, first) {
  if (first || paused) state.pearl = [x, y, 1]
  goal.x = x
  goal.y = y
  goal.pending = true
  goal.until = state.time + 1.45
  const { waves, newest: i } = state
  if (first || waves[i+2] >= .075 || Math.hypot(waves[i] - x, waves[i+1] - y) >= .12)
    ripple(x, y, first ? 1.1 : .53)
  if (paused) scene.draw(state)
}

function release(event) {
  if (pointer === undefined || (event && event.pointerId !== pointer)) return
  pointer = undefined
  goal.until = Math.max(goal.until, state.time + .52)
}

function guide(event) {
  const first = event.type === 'pointerdown'
  if (!scene) return
  if (first && event.button === 0 && pointer === undefined) {
    pointer = event.pointerId
    canvas.setPointerCapture(pointer)
  }
  if (event.pointerId !== pointer) return
  const rect = canvas.getBoundingClientRect()
  const x = 2 * ((event.clientX - rect.left) / rect.width) - 1
  const y = 1 - 2 * ((event.clientY - rect.top) / rect.height)
  const clamp = a => Math.max(-1, Math.min(a, 1))
  feed(clamp(x) * state.view[0], clamp(y) * state.view[1], first)
}

function capture() {
  // Export at the selected quality even after a live downshift.
  const { width, height } = canvas
  scene.resize(true)
  scene.draw(state)
  canvas.toBlob(blob => {
    if (!blob) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'koi-nocturne.png'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  })
  if (width !== canvas.width || height !== canvas.height) {
    scene.resize()
    scene.draw(state)
  }
}

function initScene() {
  try {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false })
    if (!gl) throw Error('WebGL2 unavailable')
    scene = renderer(gl, low)
    resize()
    playback()
    message.hidden = true
    document.body.classList.remove('fallback')
  } catch (error) {
    scene = null
    console.warn(error)
    message.textContent = 'Live water requires WebGL 2. Showing a still.'
    message.hidden = false
    document.body.classList.add('fallback')
  }
}

function start() {
  initScene()
  if (!scene) return
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    cancelAnimationFrame(frame)
    scene = null
    release()
    message.textContent = 'Restoring the pond…'
    message.hidden = false
    document.body.classList.add('fallback')
  })
  canvas.addEventListener('webglcontextrestored', initScene)
  play.onclick = toggle
  save.onclick = capture
  swatches.forEach((button, i) => { button.onclick = () => choose(i) })
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) release()
    playback()
  })
  window.addEventListener('blur', () => release())
  canvas.addEventListener('pointerdown', guide)
  canvas.addEventListener('pointermove', guide)
  canvas.addEventListener('pointerup', release)
  canvas.addEventListener('pointercancel', release)
  canvas.addEventListener('lostpointercapture', release)
  window.addEventListener('keydown', event => {
    if (!scene || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return
    const key = event.key.toLowerCase()
    if (key === ' ' || key === 'enter') {
      if (event.target instanceof HTMLButtonElement) return
      event.preventDefault()
      if (key === ' ') toggle()
      else feed(0, 0, true)
    }
    if (key === 's') capture()
    if (key === 'h') document.body.classList.toggle('clean')
    if (['1', '2', '3'].includes(key)) choose(+key - 1)
  })
}
start()
