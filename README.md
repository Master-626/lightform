[![Lightform — 37 interactive real-time rendering works](docs/contact-sheet.jpg)](docs/reel.mp4)

# Lightform

**Live demo:** https://master-626.github.io/lightform/

Orbit a spinning black hole, fly past a golden-hour summit or guide a pair of koi through a moonlit pond. **Lightform** is an open-source exhibition of thirty-seven interactive rendering experiments for the browser. Each work pairs a live scene with a guide to its controls and the techniques behind the image. Everything runs from static files, including the shaders, fonts and preview clips.

[Contact sheet](docs/contact-sheet.jpg) · [32-second reel of the original collection](docs/reel.mp4) · [Design references](REFERENCES.md)

## Visit locally

Run this command from the repository root with Python 3 installed.

```sh
python3 serve.py
```

Open [the exhibition](http://127.0.0.1:8000/) or jump straight to [Alpenglow](http://127.0.0.1:8000/#work/alpenglow). Pass a port with `python3 serve.py 8080` if needed. Use HTTP because the demos load ES modules, shader files and binary assets with browser requests. A recent WebGL 2 browser with hardware acceleration is recommended. The gallery, clips and stills also work without WebGL.

You can also play [Anvil Spark Forge · 一锤定音](http://127.0.0.1:8000/#work/anvil-forge) offline by opening [its standalone HTML file](works/anvil-forge/index.html). Hold your phone upright and tap when the white diamond reaches the center of the gold frame. Tap again after the blade shatters to retry. On a keyboard, use Space, Enter or ↓ to play and M to toggle sound.

Play [Neon Core Pin · 钉爆霓虹球](http://127.0.0.1:8000/#work/neon-core-pin) in the gallery or open its [standalone HTML file](works/neon-core-pin/index.html) directly while offline. Tap or press Space to fire. Land twelve pins to break the first crystal. Wait for a gap when the launcher turns red.

## Gallery

Select a title to open the folder containing its standalone `index.html`. In the live gallery, hover over a poster or focus it to play a short clip. Use **Copy link** to share a work.

| **[01 · Alpenglow](works/alpenglow/)** | **[02 · Kerr Umbra](works/blackhole-lensing/)** | **[03 · Abyss](works/bioluminescent-abyss/)** | **[04 · Stormglass](works/volumetric-storm/)** |
| :---: | :---: | :---: | :---: |
| ![Golden-hour mountains](works/alpenglow/previews/poster.webp) | ![Spinning black hole](works/blackhole-lensing/previews/poster.webp) | ![Bioluminescent deep sea](works/bioluminescent-abyss/previews/poster.webp) | ![Volumetric thunderstorm](works/volumetric-storm/previews/poster.webp) |
| **[05 · Aetherfall](works/destructible-citadel/)** | **[06 · Neon Rain](works/cyber-rain-alley/)** | **[07 · Caldera](works/volcanic-caldera/)** | **[08 · Pelagia](works/coral-reef-ecosystem/)** |
| ![Destructible citadel](works/destructible-citadel/previews/poster.webp) | ![Rain-soaked neon alley](works/cyber-rain-alley/previews/poster.webp) | ![Volcano and lava flow](works/volcanic-caldera/previews/poster.webp) | ![Coral reef ecosystem](works/coral-reef-ecosystem/previews/poster.webp) |
| **[09 · Neon Fluid Arena](works/neon-fluid-arena/)** | **[10 · Still North](works/aurora-snow/)** | **[11 · Velum](works/cloth-softbody/)** | **[12 · Strata](works/clouds-flythrough/)** |
| ![Fluid arena game](works/neon-fluid-arena/previews/poster.webp) | ![Aurora & snow](works/aurora-snow/previews/poster.webp) | ![Cloth simulation](works/cloth-softbody/previews/poster.webp) | ![Volumetric clouds](works/clouds-flythrough/previews/poster.webp) |
| **[13 · Amemachi](works/dusk-city/)** | **[14 · Caustica](works/glass-caustics/)** | **[15 · Pelagic](works/ocean/)** | **[16 · Event Horizon](works/cosmos/)** |
| ![Procedural city](works/dusk-city/previews/poster.webp) | ![Spectral glass](works/glass-caustics/previews/poster.webp) | ![Ocean simulation](works/ocean/previews/poster.webp) | ![Gravitational lensing](works/cosmos/previews/poster.webp) |
| **[17 · Inkfall](works/ink-fluid/)** | **[18 · Phosphor](works/crystal-cave/)** | **[19 · Forma](works/particle-sculpture/)** | **[20 · Cinder](works/fire-smoke/)** |
| ![Fluid painting](works/ink-fluid/previews/poster.webp) | ![Luminous caverns](works/crystal-cave/previews/poster.webp) | ![Particle sculpture](works/particle-sculpture/previews/poster.webp) | ![Fire & smoke](works/fire-smoke/previews/poster.webp) |
| **[21 · Emberveil](works/painterly-25d/)** | **[22 · Orbital](works/planet-atmosphere/)** | **[23 · Beacon Bay](works/diorama/)** | **[24 · Umbra](works/fractal-canyon/)** |
| ![2.5D platformer](works/painterly-25d/previews/poster.webp) | ![Planetary atmospheres](works/planet-atmosphere/previews/poster.webp) | ![Miniature diorama](works/diorama/previews/poster.webp) | ![Fractal canyon](works/fractal-canyon/previews/poster.webp) |
| **[25 · Solar Drift](works/game/)** | **[26 · Polaris](works/aurora-glacier-fjord/)** | **[27 · Bamboo Veil](works/ancient-bamboo-mist/)** | **[28 · Helion](works/dyson-ring-megastructure/)** |
| ![Hover racing](works/game/previews/poster.webp) | ![Aurora over an Arctic fjord](works/aurora-glacier-fjord/previews/poster.webp) | ![Misty bamboo valley](works/ancient-bamboo-mist/previews/poster.webp) | ![Orbital Dyson ring](works/dyson-ring-megastructure/previews/poster.webp) |
| **[29 · Steady Hands](works/rage-tower-duel/)** | **[30 · Glass Bridge](works/rage-glass-bridge/)** | **[31 · Sky Island](works/rage-slingshot-island/)** | **[32 · Caustic Cathedral](works/caustic-cathedral/)** |
| ![Precision stacking duel](works/rage-tower-duel/previews/poster.webp) | ![Glass bridge crossing](works/rage-glass-bridge/previews/poster.webp) | ![Floating island duel](works/rage-slingshot-island/previews/poster.webp) | ![Sunlight through a submerged rose window](works/caustic-cathedral/previews/poster.webp) |
| **[33 · Subsurface Imperial Jade](works/subsurface-jade/)** | **[34 · Ferrofluid Crown](works/ferrofluid-crown/)** | **[35 · Anvil Spark Forge · 一锤定音](works/anvil-forge/)** | **[36 · Neon Core Pin · 钉爆霓虹球](works/neon-core-pin/)** |
| ![Carved jade dragon and lotus](works/subsurface-jade/previews/poster.webp) | ![Magnetic ferrofluid crown](works/ferrofluid-crown/previews/poster.webp) | ![A hammer poised over glowing steel](works/anvil-forge/previews/poster.webp) | ![Glowing pins around a spinning crystal](works/neon-core-pin/previews/poster.webp) |
| **[37 · Koi Nocturne · 鲤鱼夜曲](works/koi-nocturne/)** | | | |
| ![Long-finned koi circling among blossoms](works/koi-nocturne/previews/poster.webp) | | | |

The canyon flight keeps its original title *Umbra*. The newer spinning black hole is listed as **Kerr Umbra**, and the earlier black-hole simulator is listed by its first preset, **Event Horizon**.

In [Koi Nocturne](works/koi-nocturne/), drag to guide the pair or tap the water to drop a pearl. A second ripple marks the moment they take it. Follow the light along their scales to the tips of their fins. Use the three swatches or keys 1–3 to change the palette. [Rendering references](works/koi-nocturne/REFERENCES.md) cover the swimming motion, refraction and bloom.

## Exploring the works

- **Browse** by theme, switch between grid and list, or choose **Random work**. Hover or focus a thumbnail to play its muted clip. Select it to load the live demo.
- **Navigate** with the arrow keys. Press Enter on a selection, R for a random work, Esc to return and ? for a guide. Click inside a live scene to use its own controls. Click outside to return keyboard focus to Lightform.
- **Enlarge** a still and use the arrow keys to compare views. **Fullscreen** expands the interactive scene. **Open demo** opens it by itself.
- **Performance** restarts the current demo with a lighter rendering budget. Save any work first. The setting stays in the browser. It passes `quality=low` to most works, `quality=economy` to Umbra, `quality=draft` to Caustica and `quality=eco` to Helion. Switching it off restores the renderer’s default.
- **Reduced motion** keeps the exhibition still until you start a film or a demo. Individual demos have their own playback settings.

## Inside the renderers

| Technique | Where to look |
| --- | --- |
| Terrain and atmosphere | [Eroded mountain relief](works/alpenglow/terrain.js), [storm volumes](works/volumetric-storm/src/sky.js), [lava crust](works/volcanic-caldera/js/scene.js) |
| Relativity and deep water | [Black-hole lensing](works/blackhole-lensing/shaders/lens.glsl), [abyss lighting](works/bioluminescent-abyss/js/water.js), [reef flocking](works/coral-reef-ecosystem/src/fish.js) |
| Ray integration and volume scattering | [Bent light paths](works/cosmos/optics.js), [cloud illumination](works/clouds-flythrough/shaders/trace.glsl), [planetary atmospheres](works/planet-atmosphere/shaders/orbit.frag) |
| Light transport | [Glass and dispersion](works/glass-caustics/shaders/trace.frag), [reflected water](works/ocean/shaders/water.glsl), [underwater caustics](works/caustic-cathedral/index.html) |
| Materials | [Jade scattering](works/subsurface-jade/index.html), [ferrofluid reflections](works/ferrofluid-crown/index.html), [koi scales and translucent fins](works/koi-nocturne/koi.js) |
| Simulation | [Cloth constraints](works/cloth-softbody/src/physics.js), [fluid advection](works/ink-fluid/js/fluid.js), [spectral waves](works/ocean/shaders/fft.glsl) |
| Procedural worlds | [Canyon distance fields](works/fractal-canyon/shaders/world.glsl), [city generation](works/dusk-city/src/city.js), [miniature architecture](works/diorama/src/architecture.js) |
| Animation and play | [GPU particles](works/particle-sculpture/js/renderer.js), [layered landscapes](works/painterly-25d/js/landscape.js), [race camera](works/game/src/camera.js) |
| Auroras, bamboo and orbital structures | [Aurora curtains](works/aurora-glacier-fjord/js/sky.js), [bamboo valley](works/ancient-bamboo-mist/src/garden.js), [Dyson ring](works/dyson-ring-megastructure/src/world.js) |

## GitHub Pages

1. Keep `index.html`, `.nojekyll`, `assets/`, `docs/`, `works/`, the two root modules and `style.css` together at the root of the deployment branch.
2. In **Settings → Pages**, choose **Deploy from a branch**, select that branch and **/ (root)**, then save. See the [GitHub Pages publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
3. Test a deep link such as `#work/ink-fluid` under the project URL. Paths are relative and fragment navigation needs no rewrite rules. On a standard project Pages URL the footer links to the matching repository.
4. Once the public URL is known, replace the relative `og:image` value in [index.html](index.html) with the full HTTPS address of [docs/og.jpg](docs/og.jpg) for social crawlers that require absolute URLs. All works share one preview card.

## Maintaining the collection

[The catalog](catalog.mjs) holds the display order, slugs, captions, controls and image keys. Each demo lives in `works/<slug>/`. Its first listed still supplies the gallery poster. Set `portrait` to a vertical still key to use a 9:16 player with that image while the game loads. A single iframe hosts the active work and is removed on exit.

These optional tools use Node.js 20 or newer. The HTTP check expects the local server to be running. The media script also needs FFmpeg with libx264, libwebp, drawtext and WOFF2 font support.

```sh
node scripts/check-links.mjs
node scripts/check-links.mjs http://127.0.0.1:8000/
node scripts/media.mjs
```

The media script rebuilds the posters, contact sheet, social card and reel from the packaged stills and MP4s. Use `--covers` or `--reel` to rebuild just one set.

## License

Lightform is released under the [MIT License](LICENSE). Existing notices travel with their works. Two demos bundle Three.js under MIT in [Beacon Bay](works/diorama/vendor/LICENSE) and [Solar Drift](works/game/vendor/three.LICENSE). Bundled fonts use the SIL Open Font License, including [Instrument Serif](assets/InstrumentSerif-OFL.txt), [Geist](works/cosmos/vendor/geist/OFL.txt), [Geist Mono](assets/GeistMono-OFL.txt), [DM Sans](works/diorama/vendor/dm-sans-OFL.txt), [Fraunces](works/diorama/vendor/fraunces-OFL.txt) and [Saira](works/game/vendor/saira.LICENSE).
