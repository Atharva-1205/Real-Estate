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
- These are exploratory models, not construction documentation. Furniture and finishes are illustrative. Upper floors are accessed with the floor selector; continuous stair climbing is not implemented.
- Catalogue dimensions come from source briefs or documented estimates. Photographs are architectural inspiration, not photographs of the supplied plans. There are no sale prices or availability claims.

## Model registry

`data/catalogue.json` is generated from the supplied designs; `data/properties.ts` adds thumbnails, default cameras, and supported modes. Each normalized file at `public/plans/<slug>.json` contains floor geometry and room metadata. `Property.modelUrl` optionally loads GLB/GLTF through Drei's GLTFLoader-backed `useGLTF`; normalization and loading/error boundaries are provided. For a replacement model, supply matching room positions and collision walls in its `planUrl`; their coordinates must align with the normalized model. No GLB is bundled in this demo.

## Controls

- Dollhouse: orbit, zoom, pan; choose floors or an exploded view of all floors.
- Floor plan: overhead orthographic camera, zoom/pan, click room markers to enter.
- Walkthrough: WASD/arrow keys and drag-to-look. Double-click for pointer lock; Escape releases it. Touch movement pad and drag-to-look are included. Movement uses acceleration smoothing and substeps against walls, furniture and the current animated door panel.
- Doors: click/tap a panel or press E/use the nearby action button. The Doors menu in dollhouse/floor-plan modes also exposes each door to keyboard users. Repeated toggles reverse the same animation; panels stop before intersecting the visitor. Door state persists between floors and viewing modes, and resets when switching properties.
- Mobile/tablet: portrait rotation overlay, landscape canvas, optional fullscreen with best-effort orientation locking. Browser orientation APIs vary; the overlay remains the fallback.

The contact form validates locally and explicitly reports that nothing is sent or stored. Social/contact placeholders are labelled and do not navigate to invented profiles.

## Rendering budget

The viewer loads lazily. Seven deterministic 256px textures are generated locally and reused, avoiding texture downloads; these canvas textures are uncompressed. Geometry and materials are shared; furniture, walls and skirting use instancing, and room surfaces are merged by finish. Desktop uses one 1024px shadow map; coarse-pointer devices disable real-time shadows and cap pixel ratio at 1.25. Frame-rate monitoring lowers pixel ratio when needed. Browser touch emulation verifies controls; physical-device GPU performance still needs device testing. Add `?debug3d` locally to expose camera, door and draw statistics on the canvas for the browser audit.

## Photography

Locally stored illustrative photographs from Unsplash image IDs: `photo-1600607687920-4e2a09cf159d`, `photo-1600596542815-ffad4c1539a9`, `photo-1600210492486-724fe5c67fb0`, `photo-1600047509807-ba8f99d2cdde`, and `photo-1449158743715-0a90ebb6d2d8`.

## Integration

All listings are local data. Future backend integration can replace the catalogue data adapter without changing the viewer. No authentication, enquiry delivery, or persistent storage is implemented.
