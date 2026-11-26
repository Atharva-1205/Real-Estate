/**
 * Offline diffuse-light probes for the authored architecture. This is a compact
 * visibility/proximity approximation, not path tracing or an architectural
 * daylight certification. Doors are excluded because they move at runtime.
 * Run: node scripts/bake-interior-lighting.mjs
 * Requires isolated sharp: npm install --prefix .sites-runtime/texture-tools --ignore-scripts sharp
 */
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SLICE_HEIGHTS = [.02, .2, .4, .6, .8, .98];
export const RESOLUTION = 32;

export function floorHash(floor) {
  let hash = 2166136261;
  const text = JSON.stringify({walls:floor.walls,furniture:floor.furniture,windows:floor.windows,rooms:floor.rooms,height:floor.height,bounds:floor.bounds,doors:floor.doors});
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}

function box(wall, strength = .22) {
  return { ...wall, c: Math.cos(wall.angle), s: Math.sin(wall.angle), hx: wall.length / 2, hy: wall.height / 2, hz: wall.thickness / 2, strength };
}
function localPoint(p, b) {
  const dx = p.x - b.x, dz = p.z - b.z;
  return [dx * b.c - dz * b.s, p.y - b.y, dx * b.s + dz * b.c];
}
function distanceToBox(p, b) {
  const v = localPoint(p, b);
  return Math.hypot(Math.max(0, Math.abs(v[0]) - b.hx), Math.max(0, Math.abs(v[1]) - b.hy), Math.max(0, Math.abs(v[2]) - b.hz));
}
// Slab intersection with an oriented box; both endpoints are world coordinates.
function rayBlocked(start, end, b) {
  const a = localPoint(start, b), t = localPoint(end, b), half = [b.hx, b.hy, b.hz];
  // Grid cells can fall inside the solid. Avoid a self-hit when interpolating
  // their value onto the wall surface; the other walls still provide occlusion.
  if (a.every((coordinate, axis) => Math.abs(coordinate) < half[axis] + .015)) return false;
  let near = 0, far = 1;
  for (let axis = 0; axis < 3; axis++) {
    const direction = t[axis] - a[axis];
    if (Math.abs(direction) < 1e-9) { if (Math.abs(a[axis]) > half[axis]) return false; continue; }
    let first = (-half[axis] - a[axis]) / direction;
    let last = (half[axis] - a[axis]) / direction;
    if (first > last) [first, last] = [last, first];
    near = Math.max(near, first); far = Math.min(far, last);
    if (near > far) return false;
  }
  return near < .985 && far > .015;
}
function visible(start, end, boxes) { return !boxes.some(b => rayBlocked(start, end, b)); }

function sourcesForFloor(floor) {
  const bounds = floor.bounds;
  const glazing = (floor.windows || []).map(window => ({ ...window }));
  for (const door of floor.doors || []) {
    const exterior = Math.min(Math.abs(door.x - bounds.minX), Math.abs(door.x - bounds.maxX), Math.abs(door.z - bounds.minZ), Math.abs(door.z - bounds.maxZ)) < .5;
    if (door.kind === 'sliding' && exterior) glazing.push({ ...door, sill: .08 });
  }
  return glazing.map(w => ({ ...w, area: w.width * w.height, nx: Math.sin(w.angle), nz: Math.cos(w.angle), samples: [-.27, 0, .27].map(offset => ({ x: w.x + Math.cos(w.angle) * w.width * offset, y: w.sill + w.height * (.5 + offset * .45), z: w.z - Math.sin(w.angle) * w.width * offset })) }));
}

export function createProbeSampler(floor) {
  const walls = floor.walls.map(wall => box(wall));
  const furniture = floor.furniture.filter(f => f.blocksMovement !== false && !/rug|mirror|hob|kitchen_sink|plant|shower/.test(f.item)).map(f => box({ x: f.x, z: f.z, y: (f.elevation || 0) + f.height / 2, length: f.width, thickness: f.length, height: f.height, angle: f.rotation }, .13));
  const solids = [...walls, ...furniture];
  const windows = sourcesForFloor(floor);
  const lights = floor.rooms.map(room => ({ x: room.x, y: floor.height - .18, z: room.z, strength: /bath|toilet|utility/i.test(room.name) ? .2 : .3 }));
  return p => {
    let sky = 0, bounce = 0, warm = 0;
    for (const window of windows) {
      const centre = window.samples[1];
      const dx = p.x - centre.x, dz = p.z - centre.z;
      const distance2 = dx * dx + dz * dz + (p.y - centre.y) ** 2;
      const facing = Math.abs(dx * window.nx + dz * window.nz) / Math.max(.1, Math.hypot(dx, dz));
      const unoccluded = window.samples.reduce((sum, target) => sum + Number(visible(p, target, solids)), 0) / window.samples.length;
      const solidAngle = window.area * Math.max(.12, facing) / (Math.PI * distance2 + window.area);
      sky += unoccluded * solidAngle * 1.8;
      // Low-frequency, wall-reflected contribution decays with window distance;
      // an occluded room receives only a small fraction of this indirect term.
      bounce += Math.exp(-Math.sqrt(distance2) / 4.5) * Math.min(.16, window.area * .045) * (.18 + .82 * unoccluded);
    }
    for (const lamp of lights) {
      const d2 = (p.x - lamp.x) ** 2 + (p.y - lamp.y) ** 2 + (p.z - lamp.z) ** 2;
      if (d2 < 60 && visible(p, lamp, walls)) warm += lamp.strength / (1 + d2 * .23);
    }
    const occlusions = solids.map(solid => solid.strength * Math.exp(-distanceToBox(p, solid) / .32)).sort((a, b) => b - a);
    const occlusion = occlusions.slice(0, 4).reduce((sum, value) => sum + value, 0);
    const ao = Math.max(.34, 1 - occlusion);
    const heightBounce = .025 * (1 - p.y / floor.height);
    const base = windows.length ? .17 : .21;
    return [
      Math.min(1, base + sky * .84 + bounce * 1.07 + warm + heightBounce),
      Math.min(1, base * .97 + sky * .91 + bounce + warm * .76 + heightBounce * .8),
      Math.min(1, base * .94 + sky + bounce * .84 + warm * .52 + heightBounce * .6),
      ao,
    ];
  };
}

export function bakeFloor(floor, resolution = RESOLUTION) {
  const sample = createProbeSampler(floor), width = resolution * SLICE_HEIGHTS.length, height = resolution;
  const data = Buffer.alloc(width * height * 4);
  const { minX, maxX, minZ, maxZ } = floor.bounds;
  for (let slice = 0; slice < SLICE_HEIGHTS.length; slice++) for (let z = 0; z < resolution; z++) for (let x = 0; x < resolution; x++) {
    const probe = sample({ x: minX + (maxX - minX) * x / (resolution - 1), y: floor.height * SLICE_HEIGHTS[slice], z: minZ + (maxZ - minZ) * z / (resolution - 1) });
    const index = (z * width + slice * resolution + x) * 4;
    probe.forEach((value, channel) => { data[index + channel] = Math.round(Math.max(0, Math.min(1, value)) * 255); });
  }
  return { data, width, height };
}

async function main() {
  const require = createRequire(path.join(root, '.sites-runtime/texture-tools/package.json'));
  const sharp = require('sharp');
  const output = path.join(root, 'public/visualization/lighting');
  await mkdir(output, { recursive: true });
  const manifest = {
    version: 1, resolution: RESOLUTION, slices: SLICE_HEIGHTS, atlasSize: [RESOLUTION * SLICE_HEIGHTS.length, RESOLUTION],
    colorSpace: 'linear', channels: { rgb: 'diffuse irradiance', a: 'ambient visibility' },
    method: 'Offline window solid-angle visibility with oriented wall/furniture ray tests, distance-weighted warm diffuse bounce, room fixture irradiance and static near-field occlusion. Approximate diffuse probes; not path-traced global illumination.',
    coordinates: { x: 'minX + column / 31 * (maxX - minX)', z: 'minZ + row / 31 * (maxZ - minZ)', y: 'normalizedSliceHeight * floor.height', u: '(sliceIndex * 32 + 0.5 + normalizedX * 31) / 192', v: '(0.5 + normalizedZ * 31) / 32', textureFlipY: false, filtering: 'linear; no mipmaps; clamp to edge; interpolate the two neighbouring height slices' },
    hash: 'FNV-1a uint32 hexadecimal over UTF-16 code units of serialized walls, furniture, windows, rooms, height, bounds and doors (in that order)',
    dynamicDoors: 'Excluded from bake; opening panels remain independently animated and use runtime light and shadows.',
    floors: {},
  };
  let count = 0;
  for (const filename of (await readdir(path.join(root, 'public/plans'))).filter(file => file.endsWith('.json')).sort()) {
    const plan = JSON.parse(await readFile(path.join(root, 'public/plans', filename), 'utf8'));
    for (let index = 0; index < plan.floors.length; index++) {
      const floor = plan.floors[index], hash = floorHash(floor);
      const baked = bakeFloor(floor);
      const url = `/visualization/lighting/${hash}.png`;
      // sharp's default strip-metadata output has no sRGB/iCCP/gAMA chunks.
      const png = await sharp(baked.data, { raw: { width: baked.width, height: baked.height, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
      await writeFile(path.join(output, `${hash}.png`), png);
      const source = { plan: filename, floorIndex: index, name: floor.name };
      if (manifest.floors[hash]) manifest.floors[hash].sources.push(source);
      else manifest.floors[hash] = { url, bounds: floor.bounds, height: floor.height, slices: SLICE_HEIGHTS, resolution: RESOLUTION, bytes: png.length, windows: (floor.windows || []).length, sources: [source] };
      count++;
      console.log(`Baked ${filename} floor ${index}: ${hash} (${png.length} bytes)`);
    }
  }
  manifest.floorCount = count;
  await writeFile(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
