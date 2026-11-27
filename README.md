# Habitat 3D

A Next.js App Router frontend demo built around the 18 supplied architectural designs. Uses React, TypeScript, Tailwind CSS, Three.js, React Three Fiber, Drei, Framer Motion, React Hook Form, and Lucide.

## Run locally

```sh
npm install
npm run dev
```

Open http://127.0.0.1:3000. To inspect the exported production build, run `node scripts/preview-static.mjs` and open http://127.0.0.1:3002. `npm run build` exports the complete site into `out/`; no backend or server-side GPU is needed. `npm test` checks catalogue integrity, source geometry, furnishing clearance, room entry, door mechanics and collision behavior. `node scripts/browser-check.mjs` checks the existing pages; `node scripts/viewer-check.mjs` exercises all 18 tours, every room and door, and desktop/phone/tablet landscape interaction against a running local server using installed Windows Chrome.

## Design assets

Original files remain unchanged in the workspace `assets/` folder and are copied into `public/source-plans/`. Run `node scripts/prepare-assets.mjs` from this project to regenerate the catalogue, normalized models, and previews from those assets.

- 11 tours reconstruct walls, openings, rooms, and furniture footprints from structured `.plan` files.
- 7 DXF-only designs use clearly identified illustrative layouts, alongside actual DXF linework previews and downloadable original files.
- Room surfaces follow wall partitions and use wood, stone, ceramic, bathroom and outdoor finishes. Reusable furnishings add cushions, mattresses, cabinet fronts, handles, appliances and fixtures. Authored furniture footprints are retained; additional furniture is fitted with clearance checks. Tight rooms omit optional pieces that cannot fit safely.
- Doors have independent animated panels, frames and handles, with hinged, sliding and raised garage behavior. Windows, authored staircases and platforms are retained. Ceilings are hidden in dollhouse mode and visible during walkthroughs.
- These are exploratory models, not construction documentation. Furniture and finishes are illustrative. The three-storey house uses a unified Blender GLB with continuous stair climbing and levels 0/2.9/5.8 m. Other catalogue properties retain their previous floor-selector behavior.
- Catalogue dimensions come from source briefs or documented estimates. Photographs are architectural inspiration, not photographs of the supplied plans. There are no sale prices or availability claims.

## Model registry

`data/catalogue.json` is generated from the supplied designs; `data/properties.ts` adds thumbnails, default cameras, and supported modes. Each normalized file at `public/plans/<slug>.json` contains floor geometry and room metadata. Six optimized furniture GLBs are bundled in `public/visualization/models`, with source attribution, dimensions and compression metadata in `model-credits.json`. Suitable furniture footprints use these assets; custom cabinetry, beds and bathroom fixtures retain dimensioned geometry. `Property.modelUrl` optionally loads a complete replacement GLB/GLTF; provide matching room positions and collision walls in its `planUrl`.

## Controls

- Dollhouse: orbit, zoom, pan; choose floors or an exploded view of all floors.
- Floor plan: overhead orthographic camera, zoom/pan, click room markers to enter.
- Walkthrough: WASD/arrow keys and drag-to-look. Double-click for pointer lock; Escape releases it. Touch movement pad and drag-to-look are included. Movement uses acceleration smoothing and substeps against walls, furniture and the current animated door panel.
- Doors: click/tap a panel or press E/use the nearby action button. The Doors menu in dollhouse/floor-plan modes also exposes each door to keyboard users. Repeated toggles reverse the same animation; panels stop before intersecting the visitor. Door state persists between floors and viewing modes, and resets when switching properties.
- Bedside lamps: tap within reach to switch the warm light on or off. Camera rotation and movement both ease toward input; room navigation resets the view immediately.
- Mobile/tablet: portrait rotation overlay, landscape canvas, optional fullscreen with best-effort orientation locking. Browser orientation APIs vary; the overlay remains the fallback.

The contact form validates locally and explicitly reports that nothing is sent or stored. Social/contact placeholders are labelled and do not navigate to invented profiles.

## Rendering budget

The viewer loads lazily with AgX tone mapping, explicit sRGB output, HDR garden illumination/reflections, a separate panorama, and thin reflective glazing. The installed Three.js r181 already uses physical light units; deprecated legacy-light switches are not used. Walkthroughs retain ceilings and full walls at 1.65m eye height / 60° vertical FOV. Dollhouse walls and openings cut away at 1.25m.

Nine real PBR texture sets use KTX2 (ETC1S colour/ORM, UASTC normals) with mipmaps and metre-based projection. Furniture GLBs contain KTX2 textures and Meshopt geometry. Texture and model credits are available below every viewer. Shared geometry, instancing and merged floor surfaces limit draw calls. One soft sun shadow uses 2048px on desktop and 1024px on coarse-pointer devices; interior fixture illumination is baked, and bedside lights activate on demand. The premium model adapts rendering resolution to frame times, down to a 0.6 pixel ratio under load, and limits walkthrough lighting to the two nearest rooms. Other catalogue models retain their existing adaptive resolution settings. Physical-device GPU performance still needs device testing.

`node scripts/bake-interior-lighting.mjs` regenerates small six-height irradiance/occlusion atlases for every source floor. This is an approximate offline window-visibility and diffuse-bounce bake, not path-traced GI. Dynamic doors retain runtime shadows and collisions; the static bake does not change when they open. Re-bake after geometry/furniture changes; hashes include every relevant layout input. Generation scripts for textures and models document their isolated tooling and original asset URLs. No source design coordinates are changed by the visual upgrade.

For production browser checks, set `VIEWER_BASE_URL=http://127.0.0.1:3002`. `node scripts/archviz-check.mjs` checks asset loading, shaders, viewing modes, the garden background and lamp interaction. Add `?debug3d` to expose camera, door and draw statistics on the canvas. `npm test` also validates asset compression, licensing, budgets and baked-light coverage across all 27 floors. The production build includes static segment-cache aliases needed by Next's client navigation on Windows exports.

## Photography

Locally stored illustrative photographs from Unsplash image IDs: `photo-1600607687920-4e2a09cf159d`, `photo-1600596542815-ffad4c1539a9`, `photo-1600210492486-724fe5c67fb0`, `photo-1600047509807-ba8f99d2cdde`, and `photo-1449158743715-0a90ebb6d2d8`.

## Integration

All listings are local data. Future backend integration can replace the catalogue data adapter without changing the viewer. No authentication, enquiry delivery, or persistent storage is implemented.

## Blender property model

The three-storey viewer uses the packed editable master in `blender/output/discover_estates_premium.blend`. Run `npm ci --prefix blender/tools --ignore-scripts` once, then `npm run export:premium` to rebuild its compressed GLB. The Blender guide covers tool versions, the original procedural reconstruction, texture editing and the matched camera. The comparison images, frame timings and staircase trace are in `blender/output/premium/`.
