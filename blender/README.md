# Discover Estates - Three-storey house

This model reconstructs the selected Three-story house from its Simple House Planner v3 `.plan` and five-page metric PDF. The other 17 catalogue designs are not remodelled.

## Rebuild

### Current premium browser model

The editable source for the three-storey property is `output/discover_estates_premium.blend`. It contains packed image textures, Principled materials, two stair flights, twelve animated-door pivots, fourteen room groups, a daylight rig and a matched walkthrough camera. The geometry was recovered from the shipped premium GLB. Meshes retain the floor, room and material batches of that export. The living-room upholstery, joinery, lighting bakes and exterior planting are editable in this master.

From the repository root, using Node 24 and Blender 4.5.9 LTS:

```powershell
npm ci --prefix blender/tools --ignore-scripts
npm run export:premium
```

The command checks `BLENDER_BIN`, the local portable Blender installation under `.sites-runtime/blender-4.5.9-windows-x64`, and then the system PATH. It exports the `Premium building` collection into a temporary GLB, preserves the embedded KTX2 mip chains for unchanged PNGs, and encodes new colour maps as WebP with lossless WebP for new data maps. The UV1 indoor diffuse-bounce JPEG is exported beside the GLB from the packed master. Set `BASISU_PATH` to an available Basis Universal encoder to opt into KTX2 for edited textures. The tooling lockfile pins the exporter dependencies separately from the website.

The exporter validates room IDs, stair connections, normals, UV sets, floor AO, scene bounds and structural vertex positions before replacing the viewer GLB. To export to an alternate file, run `node scripts/export-premium.mjs <output.glb> <report.json>`. Content-addressed originals in `assets/premium-ktx2/` allow unchanged maps to bypass a second lossy compression. Packed PNGs in the master remain editable.

To reproduce the matched render, run the following command. The preview script applies the viewer's initial closed-door state in memory and enables adaptive Cycles sampling.

```powershell
blender -b blender/output/discover_estates_premium.blend --python-exit-code 1 -P blender/scripts/render_premium.py -o '//premium/visual-correction/blender-living-' -F PNG -f 1
```

The capture uses the guided living-room camera, a 60-degree vertical field of view and the recorded canvas dimensions. The compositor mirrors the image horizontally to match the browser's reflected plan axis. The Blender lighting rig stays out of the GLB. Current comparison images, timings and verification evidence are in `output/premium/`.

For the browser half, run `npm run build` and start the static server with `node scripts/preview-static.mjs`. In another PowerShell window run:

```powershell
$env:VIEWER_ORIGIN = 'http://127.0.0.1:3002'
$env:CHECK_OUTPUT = 'blender/output/premium/visual-correction'
node scripts/check-premium-appearance.mjs
node scripts/check-viewer-fullscreen.mjs
node scripts/check-unified-stairs.mjs
node blender/tools/compare-renders.mjs visual-correction
```

The comparison checks the captured camera pose and image dimensions before composing the two full-resolution frames. The Chrome checks use the repository's Windows Chrome setup. [Performance and visual report](output/premium/report.md)

### Earlier architectural reconstruction

From the repository root, with Blender 4.5.9 LTS or compatible 4.5.x:

```powershell
& '<path-to-blender.exe>' --background --factory-startup --python-exit-code 1 --python blender/scripts/build_property.py -- --preview all
node scripts/optimize-property.mjs
npm run typecheck
npm test
```

Use `--preview none` to regenerate and export without rendering, or `--preview 06-staircase` for one view. `--output-dir <folder>` selects a fresh build destination. `--samples 48` increases Cycles samples above the default 24. The entry point clears the entire scene, so rerunning never adds duplicate geometry. Source references, textures and furniture are bundled in `blender/assets`. The normalized layout is `public/plans/three-storey-house.json`; regenerate it with the existing `scripts/prepare-assets.mjs` after changing the source drawings.

The web optimizer uses the existing isolated packages under `.sites-runtime/models-tools`: `@gltf-transform/core`, `@gltf-transform/extensions`, `@gltf-transform/functions`, `meshoptimizer`, and `sharp`. It preserves architectural geometry and node metadata, batches static meshes, compresses geometry with Meshopt, and resizes/re-encodes textures. The editable Blender scene retains individual furnishings and construction components. The standard output GLB remains uncompressed for interoperability; the viewer uses the optimized GLB in `public/models/three-storey-house/`.

## Coordinates and architecture

One metre equals one Blender unit. X/Y form the horizontal plan and Z is vertical. All floors share the original plan origin. The elevation drawings confirm levels 0.00, 2.90 and 5.80 m; clear room heights are 2.70 m. The exterior footprint is 8.28 x 9.92 m. Exterior walls are 240 mm and partitions 120 mm. A 200 mm floor assembly is inferred from floor-to-floor minus clear height; its structural composition is unspecified.

The two source stair flights both occupy x=0.10..1.10 m, y=0.15..3.60 m and rise 2.90 m. Upper slabs and finishes are assembled around a shared void x=0.08..1.14 m, y=0.10..3.60 m. The 1.28 m upper landing reaches the adjoining corridor. There is no stair to the roof. Sixteen 181.25 mm risers and fifteen 230 mm goings, railings, concrete waist, guard details and the tight lower side-entry treatment are provisional design choices: no detailed stair section was supplied. These dimensions are not presented as a certified code-compliant stair design.

The flat roof and 400 mm parapet follow the source. No structural columns or beams are invented because no structural schedule was supplied. Site context is level and provisional; the source brief simultaneously says flat and slope=15. Room bounding rectangles are distinct from net usable areas. The PDF net schedules total 212.86 m2; the brief lists 220 m2.

Blender exports glTF with Y up and plan north along -Z. A single Z reflection in the existing viewer matches its legacy +Z plan convention. No arbitrary size normalization or floor-by-floor recentering is applied. Door pivots have stable floorIndex, doorId and role metadata; floors and the stair core remain in one GLB.

## Interiors and appearance

Furniture placement uses the source footprints and existing fitted room metadata. Authored bed and seating dimensions are retained. Cabinets, beds, fixtures, taps, handles, textiles and light fixtures are dimensioned procedural geometry. The sofa, dining chairs and coffee table use existing detailed assets. The plant asset is a tabletop succulent placed on a pedestal, not an invented full-size tree. Added bathroom mirrors were omitted because they overlap source windows. Cabinet fronts face their rooms. Finishes and lighting are illustrative selections, not specified products.

Existing PBR maps are used for wood, plaster, stone and fabric. Brick and white tile maps are deterministic procedural textures included in the assets. Cycles previews use an HDR environment, daylight and interior area lights. The web viewer uses the existing environment and sun plus unshadowed room lights; this delivery does not claim a baked global-illumination lightmap. Preview and browser lighting therefore differ.

## Viewer integration

The three-storey catalogue entry points to the optimized complete-building GLB. Walking keeps the connected shell, stairs and landings visible, and displays furnishings on the active floor. Stair height and floor changes follow the continuous source-aligned flights; guarded side entry and abrupt drops are rejected. Floor isolation keeps the staircase core and upper landings. Dollhouse exposes the floors with wall cutaways; Show roof displays the complete exterior. Floor-plan mode clips above the selected level. Existing room selection, door controls, routes and catalogue remain.

Browser checks: `node scripts/check-viewer-fullscreen.mjs` and `node scripts/check-unified-stairs.mjs`, with `CHECK_OUTPUT` set to a writable directory and the existing local dev server at port 3000. The stair test uses mouse and keyboard controls to ascend both flights and descend back to ground. The broader check exercises all 14 rooms, three floors, dollhouse, roof and plan modes.

## Deliverables and evidence

`output/discover_estates_property.blend` contains packed images and editable collections. `output/discover_estates_property.glb` contains the complete building. `output/previews/` contains the eight requested views. Metadata, headroom-ray checks, web export verification and the source dimensional audit are stored alongside these outputs. The model has been visually reviewed, but no exhaustive certification of all possible furniture/door collision pairs or physical-device GPU performance is implied.

Sofa: Eric Chadwick / Wayfair, CC BY 4.0. Other reused models, textures and HDR: Poly Haven CC0. Exact sources and transformations are in `assets/furniture/credits.json` and `assets/textures/credits.json`. Procedural brick and tile maps were authored for this reconstruction. Original floor-plan licensing is not established by this modelling work.

The project was updated locally. The production source is one commit behind the supplied local checkout. See the delivery status for the release state.

