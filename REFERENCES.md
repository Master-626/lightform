# Looking at exhibition design on GitHub

I looked at how established creative-coding collections move from the first image to a working example. Popularity figures below are approximate readings from GitHub during research. They describe the repositories, including their libraries, not individual examples.

| Project | Observation | Decision for Lightform |
| --- | --- | --- |
| [three.js](https://github.com/mrdoob/three.js) · 123k stars | The [examples browser](https://threejs.org/examples/) pairs a filterable, illustrated index with a viewer. Its [source](https://github.com/mrdoob/three.js/blob/dev/examples/index.html) uses lazy screenshot images, a hash for the selected work and a single iframe. | Give each work a stable address and a still. Let the grid handle discovery, spend GPU time only in the chosen scene and remove that frame on exit. Keep the filtered collection available on return. |
| [React Three Fiber](https://github.com/pmndrs/react-three-fiber) · 34.7k stars | Its [README](https://github.com/pmndrs/react-three-fiber/blob/master/readme.md) makes the banner a route into examples and pairs a code sample with a moving result. The [examples collection](https://github.com/pmndrs/examples) also separates individual projects into their own directories. | Lead the README with a linked silent reel, follow with a visual index and give each renderer a self-contained folder that can be served independently. |
| [Awesome Creative Coding](https://github.com/terkelg/awesome-creative-coding) · 15.8k stars | An extensive collection remains browsable because the contents are grouped by interest and entries have short descriptions. | Use a small set of visual themes and a one-line medium for scanning. Keep the deeper technical notes beside the live experience. Provide a compact list as well as a grid. |
| [Codrops expanding preview](https://github.com/codrops/ThumbnailGridExpandingPreview) | This smaller interaction study uses an [expanding selection](https://tympanus.net/Tutorials/ThumbnailGridExpandingPreview/) to connect a thumbnail with a larger view. The reader keeps a sense of where the selection came from. | Fade a muted clip over the same crop on hover or keyboard focus. Carry the still into the viewer while the scene opens. Return to the original scroll position and focus. Reduced motion keeps the still and skips transitions. |

## How the pieces fit

An exhibition of moving images needs a different first impression from an API index. The opening film fills the page width, with type on the quiet edge of the frame. Visitors can pause it, change the featured study, watch the complete reel or jump directly to the collection. The film and grid never require a WebGL context.

The previous Lightform draft suggested grid and list views, a small theme vocabulary and fragment addresses. The first edition included sixteen works, with locally packaged media, working renderers and individual control guides. The design, code and exhibition copy are new. The external projects above are design references. All pictures and clips come from the supplied works.

## Later additions

The public rendering projects listed below informed the techniques and art direction of later additions to Lightform. No third-party code, models, textures or fonts from these projects are bundled, except the notices already listed in the license section of the README.

| Work | References consulted |
| --- | --- |
| Alpenglow | [Orometry terrain synthesis](https://github.com/oargudo/orometry-terrains), [MARTINI](https://github.com/mapbox/martini), [Structured Volume Sampling](https://github.com/huwb/volsample), [Filament](https://github.com/google/filament) |
| Kerr Umbra | [black_hole_shader](https://github.com/ebruneton/black_hole_shader), [blackhole](https://github.com/0xydev/blackhole), [geodesic raytracing](https://github.com/20k/geodesic_raytracing) |
| Abyss | [Aurelia](https://github.com/holtsetio/aurelia), [WebGL Water](https://github.com/evanw/webgl-water), [Minamo](https://github.com/kanaworksai-hue/minamo) |
| Stormglass | [Cloud Lab](https://github.com/lovisdotio/cloud-lab), [three-geospatial clouds](https://github.com/takram-design-engineering/three-geospatial/tree/main/packages/clouds), [Three.js](https://github.com/mrdoob/three.js) |
| Aetherfall | [Cloudscape](https://github.com/Fishypants/cloudscape), [cannon-es](https://github.com/pmndrs/cannon-es), [Three.js](https://github.com/mrdoob/three.js) |
| Neon Rain | [Three.js Reflector](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/objects/Reflector.js), [postprocessing](https://github.com/pmndrs/postprocessing), [drei](https://github.com/pmndrs/drei) |
| Caldera | [Filament](https://github.com/google/filament), [webgl-noise](https://github.com/stegu/webgl-noise), [Three.js](https://github.com/mrdoob/three.js) |
| Pelagia | [Three.js GPU birds](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_gpgpu_birds.html), [Ultra-Water](https://github.com/Humpalumps/Ultra-Water), [WebGL Water](https://github.com/evanw/webgl-water) |
| Neon Fluid Arena | [WebGL Fluid Simulation](https://github.com/ant-design/WebGL-Fluid-Simulation), [regl](https://github.com/regl-project/regl), [Game Feel Lab](https://github.com/CodingQuests/godot-game-feel-lab) |
| Polaris | [A-Starry-Sky](https://github.com/Dante83/A-Starry-Sky#enabling-aurora-borealis), [Erosion](https://github.com/ctkrug/erosion), [Three.js](https://github.com/mrdoob/three.js) |
| Bamboo Veil | [Shan, Shui](https://github.com/LingDong-/shan-shui-inf#readme), [three-volumetric-pass](https://github.com/Ameobea/three-volumetric-pass#readme) |
| Helion | [postprocessing](https://github.com/pmndrs/postprocessing), [webgl-noise](https://github.com/ashima/webgl-noise), [d3-geo](https://github.com/d3/d3-geo) |
| Koi Nocturne | [Koi no Yume](https://github.com/sloemo01/koi-no-yume/blob/main/src/fish.js), [WebGL Water](https://github.com/evanw/webgl-water/blob/master/water.js), [jQuery Ripples](https://github.com/sirxemic/jquery.ripples/blob/master/src/main.js) · [Rendering notes and licenses](works/koi-nocturne/REFERENCES.md) |
