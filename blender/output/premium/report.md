# Discover Estates premium model verification

The latest furniture, daylight, material and landscape revision is documented in the [visual correction report](visual-correction/report.md).

The November 28 viewer revision uses physical window transmission and floor-specific interior visibility. The latest report includes the matched Cycles/Chrome comparison, screenshots from every floor, stair traversal and frame timings. The earlier export and performance measurements below document the model's history. [Current viewer verification](unified-visibility/report.md)

The editable master contains 260 building objects, 41 assigned Principled materials and 65 packed images including the HDR environment. All mesh objects have UVs. The master uses metres, and the archived repaired construction scene remains available for work on individual building parts. Premium furnishings retain the room and material grouping recovered from the shipped model. [Master audit](master-audit.json)

## Export and layout

Blender 4.5.9 LTS exported the building collection from the reopened master. Independent runs produced a 10,140,320-byte GLB with SHA-256 `eda8569f3475d0756ee496376a2c7cc5fafcf161ba4ca9330ae524d9340dabf9`. The preceding premium GLB was 10,457,724 bytes. All 64 GPU textures reused their authored KTX2 data. The viewer loads Meshopt meshes and applies the eight floor contact maps on UV set 1. [Export verification](export.json)

The layout comparison checked world-space vertices in both directions across twelve groups covering the roof, three levels of walls, slabs and landings, and both stair flights. All occupied millimetre cells had a match in the same or an immediately adjacent cell. The browser walked from the ground level through 2.90 m to 5.80 m and returned using the movement controls. [Layout comparison](layout-verification.json) · [Stair traversal](stairs/stair-browser-check.json) · [Upper landing](stairs/second-landing.png)

## Matched camera

Both images use the living-room guided camera at browser coordinates (7.4, 1.65, 8.9), a vertical field of view of 60 degrees and a 1200 × 701 frame. The Blender compositor accounts for the reflected plan axis. Its preview uses the viewer's closed-door state. The browser capture uses the actual adaptive drawing buffer, scaled by Chrome to the canvas size. [Recorded camera](browser/camera.json) · [Comparison](matched-comparison.jpg)

The door, picture frames, furniture silhouettes and window openings align in the two captures. The Cycles render has warmer indirect light on the back wall, a softer shadow under the coffee table, and smoother fabric and rug edges. Chrome shows a stronger ceiling hotspot, less contact shading beneath the furniture, and visible stair-stepping on the line artwork. The browser uses two local room lights, environment reflections and alpha-blended glass. Cycles uses the packed HDR, area lights and path-traced light transport. The garden is brighter through the browser window. These are visible rendering differences even though the export retained the texture mip chains. The comparison trims one rounding pixel from the bottom of Chrome's element capture.

## Performance

The benchmark uses the static production export, local HTTP, headless Chrome 158, Direct3D 11 and Intel Iris Xe graphics. Each desktop sample holds forward for five seconds after loading and expanding the living-room walkthrough. Touch emulation samples a stationary view on the same GPU. The frame times come from browser animation callbacks. Page-ready time includes navigation, initial asset loading and viewer initialization.

The optimized viewer updates static mesh transforms once, skips unchanged door poses, draws transparent panes in a single pass and uses the two nearest room lights with a distance-based fade. The viewer adjusts its drawing-buffer resolution to observed frame intervals, keeps that setting across toolbar updates and disables multisample antialiasing on the premium canvas. UI elements stay at the display resolution.

| Device and run | Mean FPS | Median frame | 95th percentile | Frames over 33.4 ms | Final drawing buffer |
| --- | ---: | ---: | ---: | ---: | --- |
| Iris Xe desktop baseline | 24 | 33.5 ms | 83.3 ms | 62 | 1200 × 700 |
| Iris Xe desktop optimized | 60 | 16.7 ms | 16.9 ms | 0 | 780 × 455 |
| Iris Xe desktop independent repeat | 59 | 16.7 ms | 16.9 ms | 1 | 900 × 525 |
| Touch emulation baseline | 60 | 16.7 ms | 16.8 ms | 0 | 412 × 580 |
| Touch emulation optimized | 60 | 16.7 ms | 16.8 ms | 0 | 279 × 393 |
| Touch emulation independent repeat | 60 | 16.7 ms | 16.8 ms | 0 | 279 × 393 |

Desktop ready time was 10.6 s at baseline and 16.7 s and 8.3 s in the optimized runs. Startup varied between runs. The desktop cost reduction includes fewer shaded pixels, with a visible loss of detail in high-frequency patterns. The measurements cover short local sessions. Physical mobile hardware, remote transfer time and long-session thermal performance remain unmeasured. [Baseline](baseline/browser-performance.json) · [Optimized](browser/browser-performance.json) · [Repeat](browser/repeat-performance.json)

The production build and all 28 automated tests passed. Live Chrome checks exercised fourteen room selections, all three floor views, doors against collision coordinates, roof and dollhouse toggles, and both flights in both directions. The final browser checks recorded zero page errors. [Viewer checks](browser/room-door-check.json)

