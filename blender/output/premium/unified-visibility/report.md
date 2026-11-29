# Discover Estates viewer verification

The November 28 production build loaded the 10,140,320-byte premium GLB in Chrome. The editable Blender master and released GLB retain their previous geometry. The GLB's SHA-256 is `eda8569f3475d0756ee496376a2c7cc5fafcf161ba4ca9330ae524d9340dabf9`. [Export record](../export.json) · [Layout verification](../layout-verification.json)

## Floors and navigation

| Level | Walkthrough | Floor plan |
| --- | --- | --- |
| Ground, 0.00 m | [Living room and kitchen](walk.png) | [Ground plan](plan-0.png) |
| First, 2.90 m | [Main bedroom](floor-1.png) | [First plan](plan-1.png) |
| Second, 5.80 m | [Study](floor-2.png) | [Second plan](plan-2.png) |

The walkthrough shows the selected floor, the two stair flights, their guards and the connected landings. The GLB uses its upper slabs and roof deck as room ceilings. The viewer selects just the triangles at each ceiling elevation, preserving the original stairwell void. The floor plan cuts the selected level at 1.25 m above its floor. In dollhouse mode, selecting all floors shows all three slabs and the roof control switches between the cutaway and the complete exterior. [Cutaway](dollhouse.png) · [Exterior](full-building.png)

The browser checks selected all 14 rooms at their expected eye elevations and opened all 12 doors, including sliding panels. Each open panel's horizontal position agreed with its collision pose within 2.5 cm. The keyboard and mouse traversal covered both flights in each direction. The viewer recorded zero JavaScript or rendering errors. Chrome's automatic request for a site favicon returned HTTP 404. [Mode and door checks](browser-check.json) · [Stair trace](stair-browser-check.json) · [Ground-to-first flight](flight-0.png) · [First-to-second flight](flight-1.png)

## Model and materials

The GLB contains 260 nodes, 188 meshes and 197 mesh primitives. It has 348,264 triangles in its unique mesh definitions and 474,978 across placed instances. The floor and room groups, flight containers and shared stair core account for most of the 21 nodes without a role. Geometry can also sit below a multi-material node created by GLTFLoader. The viewer resolves role and floor independently through the ancestor chain. The named floor group supplies a fallback when an explicit floor index is absent. Flight meshes retain their authored shared index of −1.

All 197 primitives have normals and UV0. Twenty-nine also have UV1. Of the 41 authored materials, 26 use base colour, normal and packed metallic/roughness maps. Twenty use AO, including eight floor-contact materials on UV1. The 64 KTX2 images contain mip chains, ranging from 208 × 248 contact maps to 1536 × 1536. Chrome loaded the base colour maps as sRGB and the normal, roughness, metalness and AO maps as linear. The renderer applied 4× anisotropic filtering on the test GPU. [GLB export audit](../export.json) · [Runtime material data](browser-check.json)

The window material uses physical transmission of 1, IOR 1.45 and roughness 0.08. The renderer samples transmission at half the drawing buffer's width and height. Panes retain HDR reflections, skip depth writes and do not cast opaque shadows. Bronze window hardware and emissive opal fixtures retain their own materials. The glass remained physically transmissive in both performance runs.

## Matched appearance

The comparison uses the same closed doors, camera position, quaternion, 60° vertical field of view and 1200 × 701 frame as the packed Blender master. Both renderers use AgX. The browser uses sRGB output, an exposure multiplier of 1.275, a garden HDR for reflections, warm ambient fill and at most two nearby room lights. The sun uses an on-demand PCF soft shadow map, 2048² on desktop and 1024² with touch controls. [Matched images](matched-comparison.jpg) · [Camera](camera.json)

The window reveal, ceiling, furniture and wall art align across the two images. The browser shows the garden through the glazing and a warmer plaster finish than the initial walkthrough capture. Cycles gives the coffee table and sofa softer contact shadows, and the wood reads warmer. Chrome shows a brighter patch around the ceiling fixture and rougher edges on the framed artwork. Lighting through multiple bounces and the master’s window area lights are approximated in real time.

## Performance

Headless Chrome used Direct3D 11 on Intel Iris Xe. The desktop sample moved forward for five seconds in the living room. The touch sample stayed stationary on the same GPU. Frame times come from animation callbacks. Draw calls, triangles and drawing-buffer dimensions describe the final sampled view. [Measurements](browser-performance.json)

| View | Mean FPS | Median / p95 frame | Frames over 33.4 ms | Drawing buffer | Draw calls | Triangles |
| --- | ---: | --- | ---: | --- | ---: | ---: |
| Desktop walkthrough | 60 | 16.7 / 16.9 ms | 0 | 1020 × 595 | 112 | 175,542 |
| Touch emulation | 60 | 16.7 / 16.9 ms | 1 | 279 × 393 | 146 | 253,450 |

The ground-floor guided camera reported 166 draw calls. Floor visibility and clipping update on view changes. Door poses and camera motion update in the frame loop without per-frame React state updates for the model. The viewer shares 51 material instances across the building, including wall variants for floor-specific clipping. The 69 runtime texture objects reference about 33.0 MiB of compressed mip data when counted per object. This estimate excludes the HDR, render targets, shadow maps and driver overhead.

In a separate three-second desktop sample, dragging to orbit the three-floor cutaway averaged 60 FPS with a 16.8 ms p95. The final frame reported 472 draw calls and 948,884 submitted triangles across render passes at 750 × 456. The three stationary floor plans each averaged 60 FPS with a 16.9 ms p95, at 169–177 draw calls. [Per-view measurements](browser-check.json)

The 60 FPS measurements cover short local runs. Physical phone GPUs, remote startup and sustained thermal performance are unmeasured. Adaptive drawing-buffer resolution trades fine detail for frame stability. From the staircase it is possible to see the environment through parts of an adjacent floor hidden by walkthrough isolation.
