import { screen, pool, shrink, surface } from './pond.js'
import * as koi from './koi.js'
import * as motes from './motes.js'

export function renderer(gl, low) {
  const canvas = gl.canvas
  const hdr = !low && gl.getExtension('EXT_color_buffer_float')
  const path = texture(256, 2, gl.RGBA32F, null, gl.NEAREST)
  const data = new Float32Array(256 * 2 * 4)
  let seed = 2053
  const noise = Uint8Array.from({ length: 256 * 256 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed >>> 24
  })
  const grain = texture(256, 256, gl.R8, noise)
  const backdrop = program(screen, pool)
  const fish = program(koi.vertex, koi.fragment)
  const dust = program(motes.particles, motes.glints)
  const sakura = program(motes.flotsam, motes.flowers)
  const reduce = program(screen, shrink)
  const finish = program(screen, surface)
  const simple = upload(koi.koiMesh(true))
  const detailed = low ? simple : upload(koi.koiMesh(false))
  let mesh = detailed

  function upload({ vertices, indices, train }) {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    return { vao, train, count: indices.length }
  }

  function texture(w, h, format, bytes, filter = gl.LINEAR) {
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    const wrap = bytes ? gl.REPEAT : gl.CLAMP_TO_EDGE
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
    const type = format === gl.RGBA32F ? gl.FLOAT : format === gl.RGBA16F ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE
    gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, format === gl.R8 ? gl.RED : gl.RGBA, type, bytes)
    return tex
  }

  function program(vertex, fragment) {
    const handle = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(handle, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(handle)
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
      const errors = gl.getAttachedShaders(handle).map(shader => gl.getShaderInfoLog(shader))
      throw Error(errors.join('\n') + gl.getProgramInfoLog(handle))
    }
    const locations = {}
    for (let i = 0; i < gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(handle, i).name
      locations[name.replace('[0]', '')] = gl.getUniformLocation(handle, name)
    }
    return { handle, locations }
  }

  function target(width, height) {
    const image = texture(width, height, hdr ? gl.RGBA16F : gl.RGBA8, null)
    const fbo = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('Incomplete render target')
    return { image, fbo, width, height }
  }

  let layers = []
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE)
  const full = low ? 400000 : 2073600
  let budget = full
  function resize(still = false) {
    mesh = !still && budget <= 620000 ? simple : detailed
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight)
    const dpr = Math.min(devicePixelRatio, low ? 1.1 : 2.25, limit / Math.max(w, h),
      Math.sqrt((still ? full : budget) / (w * h)))
    const width = Math.max(1, Math.round(w * dpr))
    const height = Math.max(1, Math.round(h * dpr))
    const unit = Math.min(w, h)
    const view = [w / unit, h / unit]
    if (layers.length && canvas.width === width && canvas.height === height) return view
    canvas.width = width
    canvas.height = height
    for (const layer of layers) {
      gl.deleteFramebuffer(layer.fbo)
      gl.deleteTexture(layer.image)
    }
    layers = Array.from({length: 6}, (_, i) =>
      target(Math.ceil(canvas.width / 2 ** i), Math.ceil(canvas.height / 2 ** i)))
    return view
  }

  function lighten(ms) {
    // Only step down after sustained slow rendering. Never shrink a small iframe.
    const pixels = canvas.width * canvas.height
    const ratio = Math.max(.34, Math.min(.78, 40 / ms))
    const next = Math.max(low ? 210000 : 390000, Math.round(pixels * ratio))
    if (next < pixels * .95) {
      budget = next
      resize()
    }
  }

  function pass(program, output, textures, state) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, output.fbo || null)
    gl.viewport(0, 0, output.width, output.height)
    gl.useProgram(program.handle)
    const loc = program.locations
    if (loc.time) gl.uniform1f(loc.time, state.time)
    if (loc.view) gl.uniform2fv(loc.view, state.view)
    if (loc.palette) gl.uniform3fv(loc.palette, state.palette)
    if (loc.pearlPos) gl.uniform3fv(loc.pearlPos, state.pearl)
    if (loc.pulse) gl.uniform1f(loc.pulse, state.pulse)
    if (loc.unit) gl.uniform1f(loc.unit, Math.min(canvas.width, canvas.height) * .5)
    if (loc.waves) gl.uniform4fv(loc.waves, state.waves)
    let slot = 0
    for (const [key, tex] of Object.entries(textures)) {
      gl.activeTexture(gl.TEXTURE0 + slot)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.uniform1i(loc[key], slot++)
    }
  }
  const quad = () => gl.drawArrays(gl.TRIANGLES, 0, 3)
  function draw(state) {
    pose(data, state)
    gl.bindTexture(gl.TEXTURE_2D, path)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 2, gl.RGBA, gl.FLOAT, data)
    // Borrow the first bloom level for the low-frequency water pass. Resolve
    // it before drawing fine scales and specks at the full canvas resolution.
    const bed = layers[1]
    pass(backdrop, bed, { grain, path }, state)
    quad()
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, layers[0].fbo)
    gl.blitFramebuffer(0, 0, bed.width, bed.height, 0, 0, canvas.width, canvas.height,
      gl.COLOR_BUFFER_BIT, gl.LINEAR)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    pass(fish, layers[0], { grain, path }, state)
    gl.bindVertexArray(mesh.vao)
    // Draw both trains before either head.
    gl.drawElementsInstanced(gl.TRIANGLES, mesh.train, gl.UNSIGNED_SHORT, 0, 2)
    gl.drawElementsInstanced(gl.TRIANGLES, mesh.count - mesh.train, gl.UNSIGNED_SHORT, mesh.train * 2, 2)
    gl.bindVertexArray(null)
    gl.blendFunc(gl.ONE, gl.ONE)
    pass(dust, layers[0], { grain, path }, state)
    const counts = low ? [1500, 2700, 480, 140] : [3200, 6400, 960, 320]
    for (let i = 0; i < counts.length; i++) {
      if (i === 2 && !state.waves[state.newest + 3]) continue
      if (i === 3 && !state.pearl[2]) continue
      gl.uniform1i(dust.locations.group, i)
      gl.drawArrays(gl.POINTS, 0, counts[i])
    }
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    pass(sakura, layers[0], {}, state)
    gl.drawArrays(gl.POINTS, 0, 46)
    gl.disable(gl.BLEND)
    const inputs = { image: layers[0].image }
    for (let i = 1; i < layers.length; i++) {
      pass(reduce, layers[i], { image: layers[i-1].image }, state)
      gl.uniform1i(reduce.locations.extract, i === 1)
      quad()
      inputs['halo' + (i-1)] = layers[i].image
    }
    pass(finish, canvas, inputs, state)
    quad()
  }
  return { resize, draw, lighten }
}

// Sample each spine at constant parameter intervals. Tail strokes travel
// backwards with increasing amplitude. The enclosing orbit follows the screen.
function pose(data, { time, view, lure }) {
  const sx = Math.min(1.47, 1 + .7 * (view[0] - 1))
  const sy = Math.min(1.68, 1 + .69 * (view[1] - 1))
  // As the orbit moves off centre, the outer arc bows back towards the pond.
  // A bounded delay along the spine keeps fast reversals from folding the tail.
  const trailX = lure.tailX - lure.x, trailY = lure.tailY - lure.y
  const delay = .32 / Math.max(.32, Math.hypot(trailX, trailY))
  const reach = Math.max(Math.abs(lure.x) / view[0], Math.abs(lure.y) / view[1])
  const scale = 1 - .25 * Math.min(1, (reach / .44) ** 2)
  const bend = (p, offset, extent) => scale * p + offset * (1 - .78 * (p / extent) ** 2)
  for (let id = 0; id < 2; id++) {
    const base = id * 1024
    const pace = (id ? -.07 : .07) * Math.sin(time * .48)
    const phi = .975 + id * Math.PI - time * .205 + (sy - 1) * 1.85 + lure.weight * .32 + pace
    const orbit = s => phi + 1.94 * s - .237 * s * s
    // Let the two noses converge while their trains still circle the last spot.
    for (let i = 0; i < 256; i++) {
      const s = (i - 5) * .01
      const phase = 5.7 * s - time * 2.1 - 2.2 * id
      const a = orbit(s)
      const stroke = (.048 + .019 * lure.weight) * Math.sin(Math.min(1, .7 * s) * 1.57) ** 2
      const r = .266 + .248 * (1 - Math.exp(-3.8 * s)) + .086 * s + (.013 + stroke) * Math.sin(phase)
      const j = base + i * 4
      const margin = .036 * Math.max(0, s - .92)
      const radius = r - margin - lure.weight * (.024 + .185 * Math.exp(-s * 2.85))
      const f = Math.min(1, Math.max(0, s - .12) * .71)
      const lag = f * f * (3 - 2 * f) * delay
      data[j] = bend(sx * radius * Math.cos(a), lure.x + lag * trailX, view[0])
      data[j+1] = bend(sy * radius * Math.sin(a), lure.y + lag * trailY, view[1])
    }
    // Keep the skull rigid even when the current turns sharply.
    for (let i = 31; i >= 0; i--) {
      const j = base + i * 4
      const gills = base + 88
      const f = (i - 22) / 17
      const blend = Math.max(0, (i - 12) / 20)
      const mix = blend * blend * (3 - 2 * blend)
      for (let c = 0; c < 2; c++) {
        const start = data[gills+c]
        const value = start + (start - data[base+20+c]) * f
        data[j+c] = mix * data[j+c] + (1 - mix) * value
      }
    }
    for (let i = 0; i < 256; i++) {
      const j = base + i * 4
      const span = Math.round(Math.max(6, Math.min(15, (i - 72) / 2))) * 4
      const prev = Math.max(base, j - span), next = Math.min(base + 1020, j + span)
      const dx = data[next] - data[prev], dy = data[next+1] - data[prev+1]
      const length = Math.max(1e-6, Math.hypot(dx, dy))
      const fan = Math.min(1, Math.max(0, (i - 83) * .017))
      const s = (i - 5) * .01
      const a = orbit(s)
      data[j+2] = scale * ((1 - .64 * fan) * dy / length + .64 * fan * Math.cos(a))
      data[j+3] = scale * (-(1 - .64 * fan) * dx / length + .64 * fan * Math.sin(a))
    }
  }
}
