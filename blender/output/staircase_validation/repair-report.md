# Three-storey house | Staircase repair

The ground, first and second floors now have a continuous walking route through the existing west stair hall. Enter each flight from the east, turn north over three winders, and step out onto the upper hall. On the first floor, the east aisle leads from the arrival landing to the next flight.

## Diagnosis and intervention

The original upper slabs already contained rectangular openings. The three storeys were correctly spaced. The apparent stacking problem came from two extra landing objects embedded 50 mm in their upper slabs. Both flights also began just 150 mm from the south wall. A person approaching from the side had only the depth of the first tread available, and the open ground-floor front door projected across that approach. The original second-floor guard left 770 mm of the lower end of the east edge open.

The repair replaces both straight starts with full-width, side-entry winders. It joins each arrival directly to the hall floor, cuts both slab and finish to the new profile, and closes the redundant side entry on the second floor with a guard. The front door now hinges on the east jamb of its existing frame. The route is open with the door fully open. All repairs are real mesh geometry in the main property scene.

## Measured geometry

Dimensions are in metres. X and Y follow the plan. North is positive Y and Z is up.

| Level | Slab underside | Structural top | Finished walking surface |
| --- | ---: | ---: | ---: |
| Ground | −0.200 | 0.000 | 0.012 |
| First | 2.700 | 2.900 | 2.912 |
| Second | 5.600 | 5.800 | 5.812 |

| Feature | Repaired geometry |
| --- | --- |
| Treads and rails | 1.000 m tread width, about 0.912 m between inside faces of straight handrails |
| Rise and run per storey | 16 equal rises of 0.18125 m. Three turning goings and twelve straight goings of 0.230 m lead to the upper landing |
| Quarter-turn | Centre at X 1.240, Y 1.180. The three 30° winders have an inner radius of 0.140 m and an arc going of 0.335 m at the 0.640 m walking radius |
| Entry | The full-width first riser faces east at X 1.240, from Y 0.040 to 1.040. The aisle to the partition is 1.160 m deep before door hardware or trim |
| Arrival | Last riser at Y 3.940. Both upper landings extend to the north wall face at Y 4.920, giving 0.980 m of clear landing depth before the turn east |
| Upper openings | Identical stepped through-openings on the first and second floors. From Y 0.025 to 1.180 the opening spans X 0.080 to 1.240. From Y 1.180 to 3.940 it spans X 0.080 to 1.130 |
| Opening area | 4.2378 m² per upper floor. Each 200 mm structural slab is a single welded, closed mesh. Each hall finish uses the same opening perimeter |
| Supports | The first-floor departure waist meets the side-entry slab at X 1.240. At each arrival a 150 mm deep-in-plan concrete downstand extends 220 mm below the slab and meets the waist at Y 3.940 |
| Measured headroom | Minimum 2.468 m across the sampled routes, including beneath the new arrival supports |

The original project and its source elevations establish the storey spacing, exterior envelope, hall walls and orientation of the main runs. The original model supplies the stair width, riser count, straight going, slab thickness and finish offset. The source lacks a detailed stair section, reinforcement layout and door-hanging schedule. The quarter-turn winders, extended opening, concrete joints, guard details and reversed front-door handing are provisional modelling decisions. The structural checks here concern geometry and contact. Load capacity and building-code compliance require separate design review.

## Objects and preservation

The main scene contains 1,318 objects after repair. The change manifest lists the 142 removed and 335 added objects by exact name. This includes replacement of the old stair-core meshes, both sets of four upper slab segments and the corresponding four hall-finish rectangles per upper floor.

- **Upper decks.** `F01_Slab_Stairwell` and `F02_Slab_Stairwell` replace the old segmented slabs. `F01_Hall_and_Arrival` and `F02_Hall_and_Arrival` provide the level arrival surfaces. The original separate upper landing blocks are removed.
- **Stairs.** The `STAIRCASE_CORE` collection contains editable concrete supports, timber treads, handrails, pickets and landing guards for both connections. Both arrivals have a concrete member beneath the slab edge.
- **Door.** The four retained objects with changed world transforms are `F0_door14_Pivot`, its leaf and its two handles. The frame stays in its source opening.
- **Rest of the house.** The other 979 retained objects match the original inventory in world bounds, dimensions, origin, transform, collection membership, material slots and role, using a numerical tolerance of 0.000002. The ground slab, all walls, roof, room furnishings and windows are among these objects.

## Verification

Blender 4.5.9 LTS reopened the saved editable project. Surface and headroom probes followed three lateral paths on both connections, including the return aisle, entry, winders, straight run, upper landing and turn into the hall. All 1,344 probes found the expected walking surface. The minimum overhead clearance was 2.468 m. Another 6,630 swept line segments checked the route at heights from 0.24 to 2.04 m. All cleared the geometry.

Each upper structural slab passed 6,000 solid-or-void sample checks. Both had zero non-manifold edges, outward-facing horizontal surfaces and positive signed volume within 0.00003 m³ of the analytical volume. Interface checks located each concrete arrival joint and the first-floor departure joint at its specified plane.

The separate **Staircase Validation** scene links the actual stair meshes and uses clipped copies of the repaired slabs and finishes. The ten Cycles renders include the complete house, both connections, the core cutaway, three plan views, a bare opening, and two interiors with all surrounding walls present. The main property scene opens on the complete building. The upper plan views show the descending flight through its opening.

A fresh Blender process imported the complete GLB as one scene with 126 mesh objects, 24 materials and 38 embedded images. It repeated the 1,344 support/headroom probes and 6,630 body sweeps with zero failures. The export keeps both stair runs addressable and omits the validation studio, cameras and lights.

The existing Discover Estates property page also loaded the repaired GLB in Chrome through a local test server. All three floor selectors and the all-floor dollhouse ran without a page error. The recorded dollhouse frame used 145 draw calls. The test substituted the model URL for that session. The website's walking controller still describes the earlier straight-flight layout.

## Files and reproduction

The two deliverables beside this directory are `discover_estates_property_repaired.blend` and `discover_estates_property_repaired.glb`. The original Blender file's SHA-256 is `3d6988f61a111c05e8148879448be0e2e954450a0d5b39f9f1c5166583c84fe0`.

The diagnostic and verification files are `before-inspection.md`, `before-world-geometry.json`, `after-world-geometry.json`, `changes.json`, `preservation-check.json`, `geometry-checks.json` and `glb-roundtrip.json`. The inventories include every main-scene object's evaluated world-space extents, dimensions, origin, 4 × 4 world matrix and collection membership. `inspection-sheet.jpg` is an index to the ten full-resolution PNGs.

From the project root, with Blender on PATH, run the following PowerShell commands. Each background process opens a specific input. Only the repair script saves a Blender project.

```powershell
$folder = 'blender/output'
$original = "$folder/discover_estates_property.blend"
$repaired = "$folder/discover_estates_property_repaired.blend"
blender -b $original --python-exit-code 1 -P blender/scripts/repair_staircase.py -- $folder
blender -b $repaired --python-exit-code 1 -P blender/scripts/validation_views.py
blender -b $repaired --python-exit-code 1 -P blender/scripts/inventory_repair.py -- "$folder/staircase_validation/after-world-geometry.json"
blender -b $repaired --python-exit-code 1 -P blender/scripts/export_repaired.py
blender -b --factory-startup --python-exit-code 1 -P blender/scripts/check_repaired_glb.py -- "$folder/discover_estates_property_repaired.glb"
```
