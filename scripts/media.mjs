// Run from the repository root with Node and an FFmpeg build with libwebp,
// libx264, drawtext, FreeType and WOFF2 support. No external assets required.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { works, clip, still, poster, number } from '../catalog.mjs'

const tmp = mkdtempSync(join(tmpdir(), 'lightform-'))
const ff = (...args) => {
  const r = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-nostdin',
      '-y',
      '-filter_threads',
      '2',
      '-filter_complex_threads',
      '2',
      '-threads',
      '2',
      ...args,
    ],
    { timeout: 90000, stdio: 'inherit' }
  )
  if (r.status !== 0) throw r.error || Error('Could not render ' + args.at(-1))
}
const type = (text, x, y, size, font = 'mono', color = '0xfaf7f1') =>
  `drawtext=fontfile=assets/${font}.woff2:text='${text}':fontsize=${size}:x=${x}:y=${y}:fontcolor=${color}`
const jpeg = ['-threads', '1', '-frames:v', '1', '-q:v', '2', '-update', '1']
mkdirSync('docs', { recursive: true })

function covers() {
  for (const [i, w] of works.entries()) {
    ff('-i', still(w), '-vf', 'scale=864:486:flags=lanczos', '-threads', '1', '-quality', '84', poster(w))
    const label = [
      'scale=464:261',
      'pad=484:330:0:0:0x0c0c0e',
      type(number(i + 1), 0, 285, 14, 'mono', '0xfda679'),
      // Use the short README titles. The bundled serif has no CJK glyphs.
      type(w.name.split(' · ')[0], 36, 275, 31, 'serif'),
    ].join(',')
    ff(
      '-i',
      poster(w),
      '-vf',
      label,
      '-threads',
      '1',
      '-frames:v',
      '1',
      '-update',
      '1',
      join(tmp, i + '.png')
    )
  }
  const cols = works.length <= 16 ? 4 : 5
  const rows = Math.ceil(works.length / cols)
  const sheet = [
    'tile=' + cols + 'x' + rows + ':color=0x0c0c0e',
    'pad=' + (cols * 484 + 64) + ':' + (rows * 330 + 160) + ':42:138:0x0c0c0e',
    type('Lightform', 42, 28, 86, 'serif'),
    type('INTERACTIVE EXHIBITION   /   ' + works.length + ' WORKS', 'w-tw-46', 70, 19),
  ].join(',')
  ff('-i', join(tmp, '%d.png'), '-vf', sheet, ...jpeg, 'docs/contact-sheet.jpg')

  const horizon = works.find((w) => w.slug === 'cosmos')
  const fade = [
    'scale=1120:630',
    'crop=854:630:0:0',
    'format=rgba',
    "geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*clip((X-10)/290,0,1)'[film]",
  ].join(',')
  const og = [
    '[black][film]overlay=346:0:shortest=1',
    type('OPEN SOURCE   /   ' + works.length + ' WORKS', 69, 169, 17, 'mono', '0xffb488'),
    type('Lightform', 60, 210, 159, 'serif'),
    type('Interactive rendering exhibition', 70, 414, 19),
  ].join(',')
  ff(
    '-i',
    still(horizon),
    '-filter_complex',
    [fade, 'color=c=0x08090b:s=1200x630[black]', og].join(';'),
    ...jpeg,
    'docs/og.jpg'
  )
}

function reel() {
  const cuts = [
    ['cosmos', 0],
    ['cloth-softbody', 0],
    ['glass-caustics', 0.35],
    ['ocean', 2],
    ['clouds-flythrough', 0],
    ['aurora-snow', 1],
    ['diorama', 1.2],
    ['dusk-city', 1],
    ['fire-smoke', 0.7],
    ['crystal-cave', 0.6],
    ['particle-sculpture', 0.45],
    ['ink-fluid', 3.5],
    ['painterly-25d', 0.9],
    ['game', 1.5],
    ['fractal-canyon', 0],
    ['planet-atmosphere', 0.1],
  ]
  const files = []
  for (const [slug, start] of cuts) {
    const w = works.find((work) => work.slug === slug)
    const file = slug + '.mp4'
    files.push(`file '${file}'`)
    ff(
      '-ss',
      start,
      '-i',
      clip(w),
      '-an',
      '-vf',
      'fps=24,scale=960:540:flags=lanczos:out_color_matrix=bt709,setsar=1,setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv',
      '-frames:v',
      '48',
      '-c:v',
      'libx264',
      '-crf',
      '22',
      '-preset',
      'fast',
      '-threads',
      '2',
      '-pix_fmt',
      'yuv420p',
      join(tmp, file)
    )
  }
  writeFileSync(join(tmp, 'cuts.txt'), files.join('\n'))
  ff(
    '-f',
    'concat',
    '-i',
    join(tmp, 'cuts.txt'),
    '-c',
    'copy',
    '-movflags',
    '+faststart',
    'docs/reel.mp4'
  )
  // Sample the middle of each shot. Local palettes keep the sky and shadow colors.
  ff(
    '-i',
    'docs/reel.mp4',
    '-filter_complex',
    "select='between(mod(n,48),15,32)',setpts=N/24/TB,fps=8,scale=512:-2:flags=lanczos,split[p][q];[p]palettegen=stats_mode=single[pal];[q][pal]paletteuse=new=1:dither=bayer:bayer_scale=3",
    '-loop',
    '0',
    'docs/reel.gif'
  )
}
try {
  if (!process.argv.includes('--reel')) covers()
  if (!process.argv.includes('--covers')) reel()
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
