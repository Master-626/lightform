import { works, featured, number, still, clip, poster, link, demo } from './catalog.mjs'

const $ = (selector) => document.querySelector(selector)
const $$ = (selector) => [...document.querySelectorAll(selector)]
const icon = (name) => `<svg aria-hidden="true"><use href="#${name}"/></svg>`
const find = (slug) => works.find((work) => work.slug === slug)
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const motion = () => (reduce.matches ? 'instant' : 'smooth')
const spin = (i, length) => (i + length) % length
const media = $('#media')
const about = $('#about')
const gallery = $('.works')
const stage = $('.stage')
const quality = $('.quality')
const homeTitle = document.title
let current, trigger, savedY, shot, copyTimer
let lite = false
try {
  lite = localStorage.getItem('lightform.performance') === 'true'
} catch {}
history.scrollRestoration = 'manual'

// A project Pages URL gives us the repository without hard-coding an account.
const pages = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/)
const repo = location.pathname.match(/^\/([\w.-]+)\/(?:index\.html)?$/)
if (pages && repo) {
  $('#repo').href = 'https://github.com/' + pages[1] + '/' + repo[1]
  $('#repo').hidden = false
  $('#guide').href = $('#repo').href + '#readme'
}

// A motion preference never blocks explicit playback.
const featuredWorks = featured.map(find)
let featureIndex = 0
let playing = !reduce.matches && !navigator.connection?.saveData
let film,
  onScreen = false
function toggleIcon() {
  const play = $('#feature-play')
  play.setAttribute('aria-label', (playing ? 'Pause' : 'Play') + ' featured film')
  play.innerHTML = icon(playing ? 'pause' : 'play')
}
function syncFilm() {
  if (!film) return
  if (!playing || !onScreen || current || document.hidden || about.open || media.open) {
    film.pause()
    return
  }
  const active = film
  if (!film.hasAttribute('src')) film.src = clip(featuredWorks[featureIndex])
  film.play().catch((error) => {
    if (active === film && error.name !== 'AbortError') {
      playing = false
      toggleIcon()
    }
  })
}
function feature(step = 0) {
  featureIndex = spin(featureIndex + step, featuredWorks.length)
  const work = featuredWorks[featureIndex]
  const old = $('.film .frame:last-child')
  const layer = document.createElement('div')
  layer.className = 'frame ' + work.slug
  layer.innerHTML = `<img alt="" src="${still(work)}" fetchpriority="high"><video muted playsinline loop preload="none" poster="${still(work)}"></video>`
  if (old) {
    film.pause()
    layer.style.opacity = '0'
    const reveal = () => {
      layer.style.opacity = '1'
      old.style.opacity = '0'
      setTimeout(() => old.remove(), reduce.matches ? 0 : 620)
    }
    layer.querySelector('img').decode().then(reveal, reveal)
  }
  $('.film').append(layer)
  film = layer.querySelector('video')
  film.muted = true
  film.addEventListener('playing', () => layer.querySelector('video').classList.add('ready'), {
    once: true,
  })
  $('#feature-index').textContent = number(featureIndex + 1)
  $('#feature-link').href = link(work)
  $('#feature-link span').textContent = work.name
  toggleIcon()
  syncFilm()
}
$('#feature-prev').onclick = () => feature(-1)
$('#feature-next').onclick = () => feature(1)
$('#feature-play').onclick = () => {
  playing = !playing
  toggleIcon()
  syncFilm()
}
new IntersectionObserver(
  ([entry]) => {
    onScreen = entry.isIntersecting && entry.intersectionRatio >= 0.01
    syncFilm()
  },
  { threshold: 0.01 }
).observe($('.hero'))
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopPreview()
  syncFilm()
})
reduce.addEventListener('change', () => {
  stopPreview()
  playing = !reduce.matches
  toggleIcon()
  syncFilm()
})

// Only one hover video is attached, and only after a short dwell.
let previewTimer, previewCard
function stopPreview(card = previewCard) {
  if (!card || card !== previewCard) return
  clearTimeout(previewTimer)
  const video = card.querySelector('video:not([data-retiring])')
  card.querySelector('.cover').classList.remove('video-ready')
  if (video) {
    video.dataset.retiring = ''
    video.pause()
    setTimeout(() => {
      video.removeAttribute('src')
      video.load()
      video.remove()
    }, 370)
  }
  previewCard = null
}
function preview(card, work) {
  if (reduce.matches || navigator.connection?.saveData || card === previewCard || current) return
  stopPreview()
  previewCard = card
  previewTimer = setTimeout(() => {
    const cover = card.querySelector('.cover')
    const video = document.createElement('video')
    video.setAttribute('aria-hidden', 'true')
    video.muted = video.playsInline = video.loop = true
    video.poster = poster(work)
    video.src = clip(work)
    cover.append(video)
    video
      .play()
      .then(() => {
        if (card === previewCard) cover.classList.add('video-ready')
      })
      .catch(() => video.remove())
  }, 155)
}

let filter = 'All'
const visible = () => works.filter((w) => filter === 'All' || w.theme === filter)
const coverObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) if (!entry.isIntersecting) stopPreview(entry.target)
})
const cards = works.map((work, i) => {
  const card = document.createElement('a')
  card.className = work.portrait ? 'work portrait' : 'work'
  card.href = link(work)
  card.innerHTML = `
    <div class="cover"><img src="${poster(work)}" width="864" height="486" loading="lazy" alt="${work.alt}"></div>
    <span class="work-number">${number(i + 1)}</span>
    <span class="work-name">${work.name}<span class="work-medium">${work.medium}</span></span>
    <span class="work-theme">${work.theme}</span>
    <svg class="arrow" aria-hidden="true"><use href="#open"/></svg>`
  card.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'touch') preview(card, work)
  })
  card.addEventListener('pointerleave', () => stopPreview(card))
  card.addEventListener('focus', () => {
    if (card.matches(':focus-visible')) preview(card, work)
  })
  card.addEventListener('blur', () => stopPreview(card))
  gallery.append(card)
  coverObserver.observe(card)
  return card
})
function transition(element) {
  if (!reduce.matches)
    element.animate(
      [
        { opacity: 0.5, translate: '0 7px' },
        { opacity: 1, translate: '0 0' },
      ],
      { duration: 360, easing: 'ease-out' }
    )
}
function setFilter(theme) {
  stopPreview()
  filter = theme
  for (const b of $$('.filters button')) b.setAttribute('aria-pressed', b.textContent === theme)
  cards.forEach((card, i) => {
    card.hidden = theme !== 'All' && works[i].theme !== theme
  })
  $('.tools sup').textContent = visible().length
  transition(gallery)
}
for (const theme of ['All', 'Nature', 'Matter', 'Worlds', 'Space', 'Play']) {
  const button = document.createElement('button')
  button.textContent = theme
  button.setAttribute('aria-pressed', theme === filter)
  button.onclick = () => setFilter(theme)
  $('.filters').append(button)
}
for (const button of $$('.switch button')) {
  button.onclick = () => {
    for (const b of $$('.switch button')) b.setAttribute('aria-pressed', b === button)
    gallery.classList.toggle('list', button.dataset.layout === 'list')
    transition(gallery)
  }
}

// Standalone renderers own input inside the iframe. The gallery owns navigation outside it.
function loadWork(launch = true) {
  const url = demo(current, lite)
  $('.standalone').href = $('.fullscreen').href = url
  quality.setAttribute('aria-checked', lite)
  stage.replaceChildren()
  stage.style.backgroundImage = `url("${still(current, current.portrait)}")`
  if (!launch) {
    const button = document.createElement('button')
    button.className = 'pill primary start'
    button.innerHTML = icon('play') + 'Start demo'
    button.onclick = () => loadWork()
    stage.append(button)
    return
  }
  const frame = document.createElement('iframe')
  frame.title = current.name + ' interactive demo'
  frame.allow = 'fullscreen'
  frame.addEventListener('load', () => frame.classList.add('ready'), { once: true })
  frame.src = url
  stage.append(frame)
}
quality.onclick = () => {
  lite = !lite
  try {
    localStorage.setItem('lightform.performance', String(lite))
  } catch {}
  loadWork(!stage.querySelector('.start'))
}
$('.fullscreen').onclick = (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || !stage.requestFullscreen) return
  e.preventDefault()
  if (!stage.querySelector('iframe')) loadWork()
  // Fullscreen the actual frame so the original controls keep their full viewport.
  const frame = stage.querySelector('iframe')
  frame.requestFullscreen().catch(() => window.open(frame.src, '_blank', 'noopener'))
}
$('.copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href)
    $('.copy span').textContent = 'Link copied'
    clearTimeout(copyTimer)
    copyTimer = setTimeout(() => ($('.copy span').textContent = 'Copy link'), 2000)
  } catch {
    window.prompt('Copy this work link', location.href)
  }
}
function detail(work) {
  const filtered = visible()
  const group = filtered.includes(work) ? filtered : works
  const index = group.indexOf(work)
  $('.before').href = link(group[spin(index - 1, group.length)])
  $('.after').href = link(group[spin(index + 1, group.length)])
  $('.viewer-nav .counter').innerHTML = `<span>${number(index + 1)}</span> / ${number(group.length)}`
  $('#theme').textContent = work.theme + ' / ' + work.medium
  $('#title').textContent = work.name
  $('.description').textContent = work.description
  $('.techniques').innerHTML = work.techniques.map((t) => `<span>${t}</span>`).join('')
  $('.work-notes dl').innerHTML = work.controls
    .map(([key, action]) => `<div><dt><kbd>${key}</kbd></dt><dd>${action}</dd></div>`)
    .join('')
  $('.stills div').innerHTML = work.stills
    .map(
      (key, i) =>
        `<button aria-label="Enlarge still ${i + 1}"><img src="${still(work, key)}" alt="${i === 0 ? work.alt : shotName(key)}" loading="lazy"></button>`
    )
    .join('')
  $$('.stills button').forEach((button, i) => (button.onclick = () => showStill(i)))
  $('.copy span').textContent = 'Copy link'
  loadWork(!reduce.matches)
  $('#title').focus({ preventScroll: true })
  transition($('#detail'))
}

function show(dialog) {
  stopPreview()
  dialog.showModal()
  syncFilm()
}
for (const b of $$('.about-open')) b.onclick = () => show(about)
for (const dialog of [about, media]) {
  dialog.querySelector('.dismiss').onclick = () => dialog.close()
  dialog.onclick = (e) => {
    if (e.target !== dialog) return
    const rect = dialog.getBoundingClientRect()
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
      dialog.close()
  }
  dialog.onclose = () => {
    if (dialog === media) $('.media-content').replaceChildren()
    syncFilm()
  }
}
$('.watch').onclick = () => {
  $('.media-head span').textContent = 'Lightform — Exhibition reel'
  $('.media-nav').hidden = true
  $('.media-content').innerHTML =
    '<video controls playsinline muted loop autoplay src="docs/reel.mp4" aria-label="A silent film of the original sixteen works"></video>'
  show(media)
}
const shotName = (key) =>
  key
    .replace(/^\d+-/, '')
    .replace(/-/g, ' ')
    .replace(/^./, (c) => c.toUpperCase())
function showStill(i) {
  const { name, stills } = current
  shot = spin(i, stills.length)
  const key = stills[shot]
  const label = name + ' — ' + shotName(key)
  $('.media-head span').textContent = label
  $('.media-nav').hidden = false
  $('.media-nav .counter').textContent = number(shot + 1) + ' / ' + number(stills.length)
  $('.media-content').innerHTML =
    `<img alt="${shot === 0 ? current.alt : label}" src="${still(current, key)}">`
  if (!media.open) show(media)
}
$('.shot-prev').onclick = () => showStill(shot - 1)
$('.shot-next').onclick = () => showStill(shot + 1)

function random() {
  const options = visible().filter((work) => work !== current)
  location.hash = link(options[Math.floor(Math.random() * options.length)])
}
$('.random').onclick = random
function route() {
  if (media.open) media.close()
  if (about.open) about.close()
  const work = find(location.hash.match(/^#work\/([a-z0-9-]+)$/)?.[1])
  const previous = current
  if (!previous && work) savedY = window.scrollY
  current = work
  document.body.classList.toggle('viewing', !!work)
  document.body.classList.toggle('portrait', !!work?.portrait)
  $('#home').hidden = !!work
  $('#detail').hidden = !work
  $('.viewer-nav').hidden = !work
  document.title = work ? work.name + ' — Lightform' : homeTitle
  stopPreview()
  if (work) {
    syncFilm()
    window.scrollTo(0, 0)
    detail(work)
  } else {
    stage.replaceChildren()
    stage.style.backgroundImage = ''
    if (!film) feature()
    if (previous && savedY !== undefined && location.hash !== '#home') {
      window.scrollTo(0, savedY)
      trigger?.focus({ preventScroll: true })
    } else if (location.hash === '#gallery') {
      $('#gallery').scrollIntoView()
      $('#gallery').focus({ preventScroll: true })
    } else {
      window.scrollTo(0, 0)
    }
    trigger = undefined
    savedY = undefined
    syncFilm()
  }
}
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  const anchor = e.target.closest('a')
  if (!anchor) return
  if (!current && anchor.hash.startsWith('#work/')) trigger = anchor
  if (anchor.hash === '#home' || anchor.hash === '#gallery') {
    e.preventDefault()
    const back = anchor.classList.contains('back')
    const hash = anchor.hash
    if (current) {
      if (!back || !trigger?.classList.contains('work')) savedY = undefined
      location.hash = hash
    } else {
      history.replaceState(null, '', hash)
      if (hash === '#gallery') $('#gallery').focus({ preventScroll: true })
      window.scrollTo({ top: $(hash).offsetTop, behavior: motion() })
    }
  }
})
document.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || about.open) return
  const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (media.open) {
    if (step && current) showStill(shot + step)
    return
  }
  if (e.key === '?') return show(about)
  if (e.key.toLowerCase() === 'r') return random()
  if (current) {
    if (e.key === 'Escape' && !document.fullscreenElement) $('.back').click()
    if (step) location.hash = $(step === 1 ? '.after' : '.before').hash
    return
  }
  if (!e.key.startsWith('Arrow')) return
  const card = e.target.closest('.work')
  if (
    !card &&
    !e.target.closest('#gallery') &&
    $('.hero').getBoundingClientRect().bottom > innerHeight / 3
  ) {
    if (step) feature(step)
    return
  }
  if (!card && !step) return
  e.preventDefault()
  const available = cards.filter((c) => !c.hidden)
  const columns = gallery.classList.contains('list')
    ? 1
    : getComputedStyle(gallery).gridTemplateColumns.split(' ').length
  const delta = step || (e.key === 'ArrowDown' ? columns : -columns)
  const index = card
    ? spin(available.indexOf(card) + delta, available.length)
    : step > 0
      ? 0
      : available.length - 1
  available[index].focus({ preventScroll: true })
  available[index].scrollIntoView({ block: 'nearest', behavior: motion() })
})
addEventListener('hashchange', route)
route()
