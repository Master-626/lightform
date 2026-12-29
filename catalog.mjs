// The first still is the cover. Keep slugs identical to the standalone directory names.
export const works = [
  {
    slug: 'alpenglow',
    name: 'Alpenglow',
    theme: 'Nature',
    medium: 'Golden-hour mountains',
    stills: ['first-light', 'sunbreak', 'traverse', 'afterglow'],
    alt: 'Orange light tracing a snowy ridge above blue valley clouds.',
    description:
      'Watch the opening flight over a fictional mountain range, then drag around the summit or lower the sun until the valley turns blue. Windblown snow streams off the crest while cloud fills the passes.',
    techniques: ['Eroded terrain', 'Volumetric clouds', 'Temporal reprojection'],
    controls: [
      ['Drag', 'Orbit the summit'],
      ['Scroll', 'Dolly in or out'],
      ['1 – 4', 'Switch view'],
      ['S', 'Light, clouds and exposure'],
    ],
  },
  {
    slug: 'blackhole-lensing',
    name: 'Kerr Umbra',
    theme: 'Space',
    medium: 'Spinning black hole',
    stills: ['horizon', 'edge-on', 'polar', 'quasar'],
    alt: 'A gold and ice-blue accretion disk folding above and below a black hole shadow.',
    description:
      'Orbit a rotating black hole and follow the bright inner edge of the disk across the foreground, over the shadow and back underneath it. Those arcs are different views of the same orbiting gas.',
    techniques: ['Kerr geodesics', 'Relativistic beaming', 'Polar jets'],
    controls: [
      ['Drag', 'Orbit the black hole'],
      ['Scroll', 'Zoom'],
      ['1 – 4', 'Change views'],
      ['J', 'Toggle the jets'],
    ],
  },
  {
    slug: 'bioluminescent-abyss',
    name: 'Abyss',
    theme: 'Nature',
    medium: 'Bioluminescent deep sea',
    stills: ['twilight', 'bloom', 'vent', 'midnight'],
    alt: 'A translucent pink jellyfish above a sunlit trench.',
    description:
      'Descend from a rippled blue ceiling to a colony of luminous bells. Drag through a cloud of plankton, watch the currents pull on the tentacles, or let the camera sink on its own.',
    techniques: ['Caustics', 'Soft-body tentacles', 'GPU particles'],
    controls: [
      ['Drag', 'Orbit'],
      ['Move pointer', 'Stir the plankton'],
      ['1 – 4', 'Choose a depth'],
      ['Space', 'Pause'],
    ],
  },
  {
    slug: 'volumetric-storm',
    name: 'Stormglass',
    theme: 'Nature',
    medium: 'Volumetric thunderstorm',
    stills: ['supercell', 'squall', 'lightning', 'clearing'],
    alt: 'A branching lightning flash reaching a ridge across a lake.',
    description:
      'Drag across the horizon of a highland lake, move in under the base of a supercell, or stop time during a return stroke. Three storm scenes contain bright flashes. After-Storm Break has no automatic lightning.',
    techniques: ['Volumetric raymarching', 'Lightning', 'Atmospheric scattering'],
    controls: [
      ['Drag', 'Orbit'],
      ['Scroll', 'Zoom'],
      ['L', 'Trigger lightning'],
      ['1 – 4', 'Choose a scene'],
    ],
  },
  {
    slug: 'destructible-citadel',
    name: 'Aetherfall',
    theme: 'Play',
    medium: 'Destructible citadel',
    stills: ['bastion', 'eclipse', 'siege', 'shatter'],
    alt: 'A Gothic citadel with a glowing crystal suspended above a golden cloud sea.',
    description:
      'Aim at a tower, fire through a row of arches, or watch the cathedral come apart at quarter speed above a sea of clouds.',
    techniques: ['Rigid-body physics', 'Fracture', 'Procedural architecture'],
    controls: [
      ['Click', 'Fire at a wall'],
      ['Drag', 'Orbit'],
      ['Space', 'Shockwave'],
      ['S', 'Slow motion'],
    ],
  },
  {
    slug: 'cyber-rain-alley',
    name: 'Neon Rain',
    theme: 'Worlds',
    medium: 'Rain-soaked neon alley',
    stills: ['midnight', 'puddle', 'overpass', 'drizzle'],
    alt: 'A red umbrella in a narrow alley lit by neon signs.',
    description:
      'Walk a narrow lane between lanterns, storefronts and blue neon while rain spreads across the road. Look down into the puddles to see the signs reflected.',
    techniques: ['Screen-space reflections', 'Procedural signage', 'Rain particles'],
    controls: [
      ['Drag', 'Look around'],
      ['W A S D', 'Move'],
      ['1 – 4', 'Choose a view'],
      ['Space', 'Pause the rain'],
    ],
  },
  {
    slug: 'volcanic-caldera',
    name: 'Caldera',
    theme: 'Worlds',
    medium: 'Volcano and lava flow',
    stills: ['overlook', 'lava-river', 'fissure', 'ash'],
    alt: 'Dusk over an erupting cone, a molten lake and basalt cliffs.',
    description:
      'Follow a winding lava channel up to the cone, get close to the folding crust, or watch a vent break through the surface at twilight.',
    techniques: ['Procedural terrain', 'Lava shading', 'Embers and ash'],
    controls: [
      ['Drag', 'Orbit'],
      ['Scroll', 'Zoom'],
      ['1 – 4', 'Choose a view'],
      ['R', 'Reset the camera'],
    ],
  },
  {
    slug: 'coral-reef-ecosystem',
    name: 'Pelagia',
    theme: 'Nature',
    medium: 'Coral reef ecosystem',
    stills: ['crest', 'surface', 'school', 'golden'],
    alt: 'A turtle banking above a silver school of fish between branching corals.',
    description:
      'Follow a turtle and a school of fish through a coral pass, look up into the refracted sky, or move the pointer through the water to part the fish.',
    techniques: ['GPU flocking', 'Refraction', 'Procedural coral'],
    controls: [
      ['Drag', 'Orbit'],
      ['Move pointer', 'Scatter the fish'],
      ['Thumbnails', 'Change view'],
      ['Space', 'Pause'],
    ],
  },
  {
    slug: 'neon-fluid-arena',
    name: 'Neon Fluid Arena',
    theme: 'Play',
    medium: 'Fluid arena game',
    stills: ['desktop', 'duel'],
    alt: 'Blue and magenta plasma pilots chasing a luminous ball.',
    description:
      'Paint a vortex, chase a high score or play a first-to-three duel on one screen. Fluid wakes trail each pilot across the arena.',
    techniques: ['GPU fluid simulation', 'Local two-player', 'Canvas fallback'],
    controls: [
      ['1 / 2 / 3', 'Solo, duel or Zen'],
      ['Drag', 'Steer or paint'],
      ['W A S D + Space', 'Blue player in a duel'],
      ['Arrows + Enter', 'Pink player in a duel'],
    ],
  },
  {
    slug: 'aurora-snow',
    name: 'Still North',
    theme: 'Nature',
    medium: 'Aurora & snow',
    stills: ['fjord', 'iris', 'ember'],
    alt: 'Turquoise and violet curtains of light above a cabin on a frozen lake.',
    description:
      'A cabin casts a small pool of amber light across the ice. Turn toward the mountains and watch the aurora change the color of the snow, right down to the cracks in the lake.',
    techniques: ['Volumetric raymarching', 'Planar reflection', 'Bloom'],
    controls: [
      ['Drag', 'Look around'],
      ['1 – 3', 'Change the sky'],
      ['C', 'Cycle cameras'],
      ['S', 'Toggle snowfall'],
    ],
  },
  {
    slug: 'cloth-softbody',
    name: 'Velum',
    theme: 'Matter',
    medium: 'Cloth simulation',
    stills: ['drift', 'drape', 'orbit', 'detail'],
    alt: 'A ribbon of silk catches blue and violet light along its folds.',
    description:
      'Catch the edge of a silk ribbon and pull it toward you. As it settles, light travels in two directions along the weave. Switch studies to drape cloth over a sphere or squeeze an inflated ring.',
    techniques: ['Verlet integration', 'Self-collision', 'Anisotropic shading'],
    controls: [
      ['Drag', 'Pull the fabric'],
      ['Shift + drag', 'Orbit the camera'],
      ['1 – 3', 'Select a study'],
      ['C', 'Change dye'],
    ],
  },
  {
    slug: 'clouds-flythrough',
    name: 'Strata',
    theme: 'Nature',
    medium: 'Volumetric clouds',
    stills: ['golden', 'sunset', 'blue', 'day'],
    alt: 'Sunlight spills through a gap between towering clouds at golden hour.',
    description:
      'Slip between cloud towers and climb into the last light of the day. Leave the flight path to enter the cloud deck, where the sun dissolves into a soft, even glow.',
    techniques: ['Volume scattering', '3D noise', 'Temporal reprojection'],
    controls: [
      ['1 – 4', 'Choose the light'],
      ['F', 'Toggle free flight'],
      ['W A S D', 'Fly freely'],
      ['M', 'Adjust weather'],
    ],
  },
  {
    slug: 'dusk-city',
    name: 'Amemachi',
    theme: 'Worlds',
    medium: 'Procedural city',
    stills: ['01-crossing', '02-avenue', '03-skyline', '04-night', '05-green'],
    alt: 'Red traffic lights and blue lettering reflected on a wet city crossing.',
    description:
      'The light turns green and a line of taxis moves into the intersection. Each sign, window and rooftop belongs to a city grown from a single seed. Ride above the traffic or watch from the curb.',
    techniques: ['Instanced geometry', 'Volumetric fog', 'Wet reflections'],
    controls: [
      ['1 – 3', 'Switch perspective'],
      ['Drag', 'Look around'],
      ['Wheel / pinch', 'Zoom'],
      ['R', 'Reset camera'],
    ],
  },
  {
    slug: 'glass-caustics',
    name: 'Caustica',
    theme: 'Matter',
    medium: 'Spectral glass',
    stills: ['solstice', 'nocturne', 'ember', 'detail'],
    low: 'draft',
    alt: 'A fluted green glass vase and clear spheres casting caustics on stone.',
    description:
      'A fluted vessel bends a window of light across a stone table. Orbit the glass, then hold still as the image resolves. Look through a sphere to see the room turn upside down.',
    techniques: ['Path tracing', 'Baked caustics', 'Dispersion'],
    controls: [
      ['Drag', 'Orbit the glass'],
      ['1 – 3', 'Switch lighting'],
      ['A', 'Adjust the lens'],
      ['O', 'Toggle auto orbit'],
    ],
  },
  {
    slug: 'ocean',
    name: 'Pelagic',
    theme: 'Nature',
    medium: 'Ocean simulation',
    stills: ['sunset', 'storm', 'day', 'dawn', 'night', 'breaker'],
    alt: 'A single sailboat crossing a sunlit swell under a golden sky.',
    description:
      'Follow a small sailboat from a gentle swell into a squall. Three scales of waves run together under the hull. Draw a wake across the water and watch it break up among the whitecaps.',
    techniques: ['GPU FFT', 'Wave spectra', 'Crest transmission'],
    controls: [
      ['Tap', 'Drop a ripple'],
      ['Shift + drag', 'Draw a wake'],
      ['1 – 5', 'Change sea state'],
      ['C', 'Adjust wind and foam'],
    ],
  },
  {
    slug: 'cosmos',
    name: 'Event Horizon',
    theme: 'Space',
    medium: 'Gravitational lensing',
    stills: ['horizon', 'blueshift', 'plasma', 'photon'],
    alt: 'An incandescent disk bends into a bright arch around a black hole.',
    description:
      'Lower the camera until the disk becomes a line. A bright arch still hangs above the shadow. Bent light gives you a second view of the same gas, all the way around the black hole.',
    techniques: ['Ray integration', 'Accretion disk', 'Redshift'],
    controls: [
      ['Drag', 'Orbit the disk'],
      ['Shift + drag', 'Roll the camera'],
      ['1 – 4', 'Choose a preset'],
      ['O', 'Toggle auto orbit'],
    ],
  },
  {
    slug: 'ink-fluid',
    name: 'Inkfall',
    theme: 'Matter',
    medium: 'Fluid painting',
    stills: ['river', 'pond', 'grove'],
    alt: 'An ink landscape of misty peaks and a little skiff beneath a red sun.',
    description:
      'A slow brush leaves a pool of ink. A flick leaves a thread. Paint over the misty mountains, disturb a pond of koi or start with bare paper and watch wet marks bleed into one another.',
    techniques: ['Fluid advection', 'Pigment diffusion', 'Procedural brushes'],
    controls: [
      ['Drag', 'Lay down ink'],
      ['1 – 6', 'Select a color'],
      ['W', 'Adjust water'],
      ['Ctrl / ⌘ Z', 'Undo a stroke'],
    ],
  },
  {
    slug: 'crystal-cave',
    name: 'Phosphor',
    theme: 'Worlds',
    medium: 'Luminous caverns',
    stills: ['glasswater', 'orchid', 'cathedral', 'pool'],
    alt: 'Cyan crystals and clusters of pink mushrooms reflected in a cave river.',
    description:
      'Golden moths lead the way down a river through three chambers. Drift under a canopy of luminous caps, then look up for the shaft of daylight above the tallest crystal.',
    techniques: ['Procedural meshes', 'Light shafts', 'Water refraction'],
    controls: [
      ['1 – 3', 'Visit a chamber'],
      ['Drag', 'Leave the route'],
      ['W A S D', 'Fly freely'],
      ['C', 'Toggle guided flight'],
    ],
  },
  {
    slug: 'particle-sculpture',
    name: 'Forma',
    theme: 'Matter',
    medium: 'Particle sculpture',
    stills: ['butterfly', 'crossing', 'trefoil', 'orbit', 'bloom', 'wave', 'galaxy'],
    alt: 'Fine threads of gold and turquoise particles trace a butterfly in the dark.',
    description:
      'A butterfly unwinds into a knot. A pair of rings contracts into a flower. Six forms share a cloud of particles that part as you move through them and gather under a steady hand.',
    techniques: ['Transform feedback', 'Depth shading', 'Motion trails'],
    controls: [
      ['Move', 'Repel particles'],
      ['Hold', 'Draw particles in'],
      ['1 – 6', 'Choose a form'],
      ['A', 'Toggle auto morph'],
    ],
  },
  {
    slug: 'fire-smoke',
    name: 'Cinder',
    theme: 'Nature',
    medium: 'Fire & smoke',
    stills: ['clearing', 'wind', 'embers'],
    alt: 'Sparks and smoke rise from a campfire in a moonlit forest clearing.',
    description:
      'Send a gust across a campfire in a pine clearing. The flame bends first, then a ribbon of smoke follows. When only embers remain, tap the coals to lift a shower of sparks.',
    techniques: ['Particle deposition', 'Volume rendering', 'Heat refraction'],
    controls: [
      ['Tap', 'Stoke the fire'],
      ['Drag', 'Push the wind'],
      ['1 – 3', 'Change the fire'],
      ['C', 'Cycle cameras'],
    ],
  },
  {
    slug: 'painterly-25d',
    name: 'Emberveil',
    theme: 'Play',
    medium: '2.5D platformer',
    stills: ['02-moon', '04-flight', '03-seal', '01-vermilion'],
    alt: 'A traveler in a white mask carries a lantern beneath a full moon.',
    description:
      'Carry a lantern through three painted mountain passes. Cross the gates, collect embers and use a second jump to climb above the spirits. Every tree and tiled roof begins as a brushstroke in code.',
    techniques: ['Canvas 2D', 'Parallax layers', 'Paper shading'],
    controls: [
      ['Enter', 'Begin the journey'],
      ['A / D', 'Move left or right'],
      ['Space', 'Jump or double jump'],
      ['P', 'Pause or resume'],
    ],
  },
  {
    slug: 'planet-atmosphere',
    name: 'Orbital',
    theme: 'Space',
    medium: 'Planetary atmospheres',
    stills: ['nightfall', 'sunset', 'aurora', 'cloudscape', 'vesper', 'cinder', 'niveus'],
    alt: 'A spiral storm and a web of city lights at the edge of a blue planet.',
    description:
      'Watch city lights emerge beneath the clouds as the day ends on Terra. Travel to three other worlds to find an ice cap under an aurora, a cratered desert and the long shadow of a ring.',
    techniques: ['Atmospheric scattering', 'Cloud shells', 'Ring shadows'],
    controls: [
      ['Drag', 'Orbit the planet'],
      ['Wheel / pinch', 'Zoom to the surface'],
      ['1 – 4', 'Change worlds'],
      ['G', 'Browse views'],
    ],
  },
  {
    slug: 'diorama',
    name: 'Beacon Bay',
    theme: 'Worlds',
    medium: 'Miniature diorama',
    stills: ['dusk', 'harbour', 'midnight', 'snow'],
    alt: 'A striped lighthouse towers above a tiny island of cottages at dusk.',
    description:
      'A village, its harbor and a slice of sea turn together like a model on a table. Visit the pier to find the cat. Stay until dusk to see warm light spill from the windows.',
    techniques: ['Three.js', 'Light volumes', 'Tilt shift'],
    controls: [
      ['Drag', 'Turn the island'],
      ['1 – 4', 'Choose a view'],
      ['W', 'Cycle weather'],
      ['Space', 'Run the clock'],
    ],
  },
  {
    slug: 'fractal-canyon',
    name: 'Umbra',
    theme: 'Worlds',
    medium: 'Fractal canyon',
    stills: ['solar', 'ice', 'transit', 'overlook'],
    low: 'economy',
    alt: 'An eclipse glows over a river between cliffs veined with molten gold.',
    description:
      'Glide along a channel cut into a folded mathematical landscape. Drop to the waterline for a second eclipse in the ripples, or climb above the canyon to see the repeating rock formations.',
    techniques: ['Distance fields', 'Raymarching', 'Orbit traps'],
    controls: [
      ['Drag', 'Look around'],
      ['1 – 3', 'Switch scenes'],
      ['C', 'Cycle cameras'],
      ['↑ / ↓', 'Change speed'],
    ],
  },
  {
    slug: 'game',
    name: 'Solar Drift',
    theme: 'Play',
    medium: 'Hover racing',
    stills: ['boost', 'arches', 'night', 'smash'],
    alt: 'A white hover racer leaving blue trails between sandstone towers.',
    description:
      'Chase a line of blue crystals through a sunlit canyon. Save a little boost for the red barriers. At full speed, smashing through one earns points and keeps your shields intact.',
    techniques: ['Three.js', 'Procedural track', 'Emissive bloom'],
    controls: [
      ['Enter', 'Start or retry'],
      ['A / D', 'Steer the ship'],
      ['Space', 'Hold to boost'],
      ['P', 'Pause or resume'],
    ],
  },
]

export const featured = ['blackhole-lensing', 'alpenglow', 'volumetric-storm', 'bioluminescent-abyss']
export const number = (n) => String(n).padStart(2, '0')
export const base = (work) => `works/${work.slug}/`
export const still = (work, shot = work.stills[0]) => `${base(work)}previews/final-${shot}.webp`
export const clip = (work) => `${base(work)}previews/preview.mp4`
export const poster = (work) => `${base(work)}previews/poster.webp`
export const link = (work) => `#work/${work.slug}`
export const demo = (work, lite) => base(work) + (lite ? `?quality=${work.low || 'low'}` : '')
