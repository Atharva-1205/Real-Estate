# Habitat 3D

A Next.js App Router frontend demo built around the 18 supplied architectural designs. Uses React, TypeScript, Tailwind CSS, Three.js, React Three Fiber, Drei, Framer Motion, React Hook Form, and Lucide.

## Run locally

```sh
npm install
npm run dev
```

Open http://127.0.0.1:3000. `npm run build` exports the complete site into `out/`; no backend or server-side GPU is needed. `npm test` checks catalogue integrity, filters, and collision behavior. `node scripts/browser-check.mjs` runs browser checks against a running local server using installed Windows Chrome.

## Design assets

Original files remain unchanged in the workspace `assets/` folder and are copied into `public/source-plans/`. Run `node scripts/prepare-assets.mjs` from this project to regenerate the catalogue, normalized models, and previews from those assets.

- 11 tours reconstruct walls, openings, rooms, and furniture footprints from structured `.plan` files.
- 7 DXF-only designs use clearly identified illustrative layouts, alongside actual DXF linework previews and downloadable original files.
- Materials, furniture forms, and rectangular bounding slabs are simplified. These are exploratory models, not construction documentation. Upper floors are accessed with the floor selector; continuous stair climbing is not implemented.
- Catalogue dimensions come from source briefs or documented estimates. Photographs are architectural inspiration, not photographs of the supplied plans. There are no sale prices or availability claims.

## Model registry

`data/catalogue.json` is generated from the supplied designs; `data/properties.ts` adds thumbnails, default cameras, and supported modes. Each normalized file at `public/plans/<slug>.json` contains floor geometry and room metadata. `Property.modelUrl` optionally loads GLB/GLTF through Drei's GLTFLoader-backed `useGLTF`; normalization and loading/error boundaries are provided. For a replacement model, supply matching room positions and collision walls in its `planUrl`; their coordinates must align with the normalized model. No GLB is bundled in this demo.

## Controls

- Dollhouse: orbit, zoom, pan; choose floors or an exploded view of all floors.
- Floor plan: overhead orthographic camera, zoom/pan, click room markers to enter.
- Walkthrough: WASD/arrow keys and drag-to-look. Double-click for pointer lock; Escape releases it. Touch movement pad and drag-to-look are included. Wall collision uses substeps to prevent tunnelling.
- Mobile/tablet: portrait rotation overlay, landscape canvas, optional fullscreen with best-effort orientation locking. Browser orientation APIs vary; the overlay remains the fallback.

The contact form validates locally and explicitly reports that nothing is sent or stored. Social/contact placeholders are labelled and do not navigate to invented profiles.

## Photography

Locally stored illustrative photographs from Unsplash image IDs: `photo-1600607687920-4e2a09cf159d`, `photo-1600596542815-ffad4c1539a9`, `photo-1600210492486-724fe5c67fb0`, `photo-1600047509807-ba8f99d2cdde`, and `photo-1449158743715-0a90ebb6d2d8`.

## Integration

All listings are local data. Future backend integration can replace the catalogue data adapter without changing the viewer. No authentication, enquiry delivery, or persistent storage is implemented.
