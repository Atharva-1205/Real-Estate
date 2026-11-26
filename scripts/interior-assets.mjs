// Offline, deterministic enrichment. Original wall segments and furnishing footprints
// remain authoritative; fitted objects are admitted only where space is available.
const round = n => Math.round(n * 10000) / 10000;
const EPS = .0001;
export function footprint(item, padding = 0) {
  const a = item.rotation ?? item.angle ?? 0;
  const width = item.width ?? item.length;
  const depth = item.width === undefined ? item.thickness : item.length;
  const dx = (Math.abs(Math.cos(a)) * width + Math.abs(Math.sin(a)) * depth) / 2 + padding;
  const dz = (Math.abs(Math.sin(a)) * width + Math.abs(Math.cos(a)) * depth) / 2 + padding;
  return { minX: item.x - dx, maxX: item.x + dx, minZ: item.z - dz, maxZ: item.z + dz };
}
const overlap = (a, b) => a.minX < b.maxX - EPS && a.maxX > b.minX + EPS && a.minZ < b.maxZ - EPS && a.maxZ > b.minZ + EPS;
const contains = (b, x, z, r = 0) => x - r >= b.minX - EPS && x + r <= b.maxX + EPS && z - r >= b.minZ - EPS && z + r <= b.maxZ + EPS;
const finishFor = name => /bath|toilet|wc/i.test(name) ? 'bath' : /bedroom|study|office/i.test(name) ? 'wood'
  : /balcony|terrace|deck|porch/i.test(name) ? 'outdoor' : /kitchen|utility|laundry|garage/i.test(name) ? 'tile' : 'stone';

// Partition along every physical wall edge, then flood connected open cells.
// Doors are sealed for room zoning only; their thresholds are added afterwards.
// Unbounded cells are exterior, including the recess in an L-shaped footprint.
export function zoneRooms(floor, structure) {
  const b = floor.bounds, solids = structure.map(w => footprint(w));
  const axis = (min, max, lo, hi) => [...new Set([min, max, ...solids.flatMap(w => [Math.max(min, w[lo]), Math.min(max, w[hi])])].map(round))]
    .filter(v => v >= min - EPS && v <= max + EPS).sort((a, z) => a - z);
  const xs = axis(b.minX, b.maxX, 'minX', 'maxX'), zs = axis(b.minZ, b.maxZ, 'minZ', 'maxZ');
  const nx = xs.length - 1, nz = zs.length - 1, cells = new Map();
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    const x = (xs[ix] + xs[ix + 1]) / 2, z = (zs[iz] + zs[iz + 1]) / 2;
    if (solids.some(w => contains(w, x, z))) continue;
    cells.set(iz * nx + ix, { ix, iz, x, z, bounds: { minX: xs[ix], maxX: xs[ix + 1], minZ: zs[iz], maxZ: zs[iz + 1] } });
  }
  const regions = [];
  for (const cell of cells.values()) {
    if (cell.region !== undefined) continue;
    const region = { cells: [], exterior: false, rooms: [] }, queue = [cell];
    cell.region = regions.length;
    for (let i = 0; i < queue.length; i++) {
      const c = queue[i]; region.cells.push(c);
      if (c.ix === 0 || c.iz === 0 || c.ix === nx - 1 || c.iz === nz - 1) region.exterior = true;
      for (const [ix, iz] of [[c.ix - 1, c.iz], [c.ix + 1, c.iz], [c.ix, c.iz - 1], [c.ix, c.iz + 1]]) {
        if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue;
        const other = cells.get(iz * nx + ix);
        if (other && other.region === undefined) { other.region = cell.region; queue.push(other); }
      }
    }
    regions.push(region);
  }
  for (const room of floor.rooms) {
    let cell = [...cells.values()].find(c => contains(c.bounds, room.x, room.z));
    // Labels are annotation points; a label on a wall should resolve to its
    // nearest enclosed face rather than accidentally assigning the courtyard.
    if (!cell || regions[cell.region].exterior) cell = [...cells.values()].filter(c => !regions[c.region].exterior)
      .sort((a, b) => Math.hypot(a.x - room.x, a.z - room.z) - Math.hypot(b.x - room.x, b.z - room.z))[0];
    if (!cell) throw new Error(`No enclosed room face for ${floor.name}: ${room.name}`);
    regions[cell.region].rooms.push(room);
    room.finish = finishFor(room.name);
  }
  const surfaces = [];
  for (const region of regions) {
    if (region.exterior) continue;
    if (!region.rooms.length) {
      const middle = region.cells[0];
      region.rooms.push([...floor.rooms].sort((a, b) => Math.hypot(a.x - middle.x, a.z - middle.z) - Math.hypot(b.x - middle.x, b.z - middle.z))[0]);
    }
    for (const c of region.cells) {
      const room = [...region.rooms].sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0];
      c.roomId = room.id;
      surfaces.push({ x: round(c.x), z: round(c.z), width: round(c.bounds.maxX - c.bounds.minX), length: round(c.bounds.maxZ - c.bounds.minZ), finish: room.finish, roomId: room.id });
    }
  }
  // Merge adjacent cells only if the union remains an exact rectangle.
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < surfaces.length; i++) for (let j = i + 1; j < surfaces.length; j++) {
      const a = surfaces[i], c = surfaces[j];
      if (a.roomId !== c.roomId) continue;
      const horizontal = Math.abs(a.z - c.z) < EPS && Math.abs(a.length - c.length) < EPS && Math.abs(Math.abs(a.x - c.x) - (a.width + c.width) / 2) < EPS;
      const vertical = Math.abs(a.x - c.x) < EPS && Math.abs(a.width - c.width) < EPS && Math.abs(Math.abs(a.z - c.z) - (a.length + c.length) / 2) < EPS;
      if (!horizontal && !vertical) continue;
      const aa = footprint(a), cc = footprint(c);
      a.x = round((Math.min(aa.minX, cc.minX) + Math.max(aa.maxX, cc.maxX)) / 2);
      a.z = round((Math.min(aa.minZ, cc.minZ) + Math.max(aa.maxZ, cc.maxZ)) / 2);
      a.width = round(Math.max(aa.maxX, cc.maxX) - Math.min(aa.minX, cc.minX));
      a.length = round(Math.max(aa.maxZ, cc.maxZ) - Math.min(aa.minZ, cc.minZ));
      surfaces.splice(j, 1); merged = true; break outer;
    }
  }
  floor.surfaces = surfaces;
  for (const room of floor.rooms) {
    const faces = surfaces.filter(s => s.roomId === room.id).map(s => footprint(s));
    if (!faces.length) throw new Error(`No floor surface for ${room.name}`);
    room.bounds = { minX: Math.min(...faces.map(f => f.minX)), maxX: Math.max(...faces.map(f => f.maxX)), minZ: Math.min(...faces.map(f => f.minZ)), maxZ: Math.max(...faces.map(f => f.maxZ)) };
  }
}

function sourceArchitecture(floor, elements) {
  const sourceWalls = new Map(elements.filter(e => e.type === 'Wall').map(w => [w.id, w]));
  const opening = e => {
    const w = sourceWalls.get(e.wall);
    if (!w) throw new Error(`Opening ${e.id} references absent wall ${e.wall}`);
    const dx = w.to[0] - w.from[0], dz = w.to[1] - w.from[1], length = Math.hypot(dx, dz);
    return { id: e.id, x: round((w.from[0] + dx * e.offset / length) / 1000), z: round((w.from[1] + dz * e.offset / length) / 1000),
      width: e.width / 1000, height: (e.height || 2100) / 1000, angle: round(Math.atan2(-dz, dx)), thickness: (w.thickness || 120) / 1000 };
  };
  floor.doors ??= elements.filter(e => e.type === 'Door').map(e => ({ ...opening(e),
    kind: ['open', 'sliding', 'garage'].includes(e.kind) ? e.kind : 'hinged', hinge: 1, swing: e.opensOutward ? -1 : 1, label: e.kind === 'sliding' ? 'Sliding door' : e.kind === 'garage' ? 'Garage door' : e.kind === 'open' ? 'Open doorway' : 'Door' }));
  floor.windows = elements.filter(e => e.type === 'Window').map(e => ({ ...opening(e), sill: (e.sill || 0) / 1000 }));
  floor.stairs = elements.filter(e => e.type === 'Stair').map(e => ({ id: e.id, x: (e.from[0] + e.to[0]) / 2000, z: (e.from[1] + e.to[1]) / 2000,
    width: e.width / 1000, length: Math.hypot(e.to[0] - e.from[0], e.to[1] - e.from[1]) / 1000, height: e.height / 1000,
    rotation: Math.atan2(e.to[0] - e.from[0], e.to[1] - e.from[1]), steps: Math.max(3, Math.round(e.height / 180)) }));
  floor.platforms = elements.filter(e => e.type === 'Platform').map(e => ({ id: e.id, x: e.at[0] / 1000, z: e.at[1] / 1000, width: e.width / 1000,
    length: e.length / 1000, height: .16, elevation: (e.elevation || 0) / 1000, rotation: -(e.rotation || 0) * Math.PI / 180, railing: !!e.railing && e.railing !== 'none' }));
}

function roomAt(floor, x, z) {
  const face = floor.surfaces.find(s => contains(footprint(s), x, z));
  return floor.rooms.find(r => r.id === face?.roomId) || [...floor.rooms].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
}

// Split cabinetry around full-height appliances. Sinks and hobs intentionally
// share the countertop footprint and remain authored at their original positions.
function prepareFurniture(floor) {
  const output = [];
  for (const [i, item] of floor.furniture.entries()) {
    item.id ??= `furniture-${i}`;
    item.source = 'plan'; item.roomId = roomAt(floor, item.x, item.z).id;
    item.blocksMovement = !/^(hob|kitchen_sink|rug|wall_|mirror)/.test(item.item);
    if (/^(hob|kitchen_sink)$/.test(item.item)) item.mount = 'countertop';
    if (item.item !== 'counter') { output.push(item); continue; }
    let spans = [[-item.width / 2, item.width / 2]];
    const c = Math.cos(item.rotation), s = Math.sin(item.rotation);
    for (const appliance of floor.furniture.filter(f => /^(fridge|washing_machine|dryer)$/.test(f.item))) {
      const dx = appliance.x - item.x, dz = appliance.z - item.z;
      const x = c * dx - s * dz, z = s * dx + c * dz;
      const rel = footprint({ ...appliance, x: 0, z: 0, rotation: appliance.rotation - item.rotation });
      if (Math.abs(z) >= item.length / 2 + rel.maxZ) continue;
      const low = x - rel.maxX - .025, high = x + rel.maxX + .025;
      spans = spans.flatMap(([a, b]) => high <= a || low >= b ? [[a, b]] : [[a, Math.min(low, b)], [Math.max(high, a), b]].filter(([a, b]) => b - a > .15));
    }
    for (const [index, [a, b]] of spans.entries()) output.push({ ...item, id: `${item.id}-${index}`, x: round(item.x + c * (a + b) / 2),
      z: round(item.z - s * (a + b) / 2), width: round(b - a) });
  }
  floor.furniture = output;
}

function doorClearance(door) {
  // Reserve the entire swing square and approach on both sides. This is more
  // conservative than the swept panel and protects either side of the doorway.
  return footprint({ x: door.x, z: door.z, width: door.width + .3, length: door.kind === 'hinged' ? door.width * 2 + .4 : 1.3, rotation: door.angle });
}

export function fitsFurniture(floor, item, room, structure, { rug = false } = {}) {
  const b = footprint(item, rug ? 0 : .09), corners = [[b.minX, b.minZ], [b.minX, b.maxZ], [b.maxX, b.minZ], [b.maxX, b.maxZ], [item.x, item.z]];
  if (!corners.every(([x, z]) => floor.surfaces.some(s => s.roomId === room.id && contains(footprint(s), x, z)))) return false;
  if (structure.some(w => overlap(b, footprint(w)))) return false;
  if (floor.doors.some(d => overlap(b, doorClearance(d)))) return false;
  if (floor.stairs.some(s => overlap(b, footprint(s, .5)))) return false;
  if (!rug && floor.windows.some(w => overlap(b, footprint({ x: w.x, z: w.z, width: w.width + .08, length: .65, rotation: w.angle })))) return false;
  if (!rug && floor.furniture.some(f => f.item !== 'rug' && overlap(b, footprint(f, .08)))) return false;
  return true;
}

function fittedFurniture(floor, structure) {
  const add = (room, spec, candidates, options) => {
    for (const candidate of candidates) {
      const item = { id: `fitted-${room.id}-${spec.item}`, ...spec, ...candidate, roomId: room.id, source: 'fitted', blocksMovement: spec.item !== 'rug' };
      if (fitsFurniture(floor, item, room, structure, options)) { floor.furniture.push(item); return item; }
    }
    return null;
  };
  const edges = (room, width, length) => {
    const b = room.bounds, pad = .18, list = [];
    const fractions = [.5, .25, .75, .1, .9];
    for (const t of fractions) {
      const x = b.minX + width / 2 + pad + t * Math.max(0, b.maxX - b.minX - width - pad * 2);
      const z = b.minZ + width / 2 + pad + t * Math.max(0, b.maxZ - b.minZ - width - pad * 2);
      list.push({ x, z: b.minZ + length / 2 + pad, rotation: 0 }, { x, z: b.maxZ - length / 2 - pad, rotation: Math.PI },
        { x: b.minX + length / 2 + pad, z, rotation: -Math.PI / 2 }, { x: b.maxX - length / 2 - pad, z, rotation: Math.PI / 2 });
    }
    return list;
  };
  for (const room of floor.rooms) {
    const local = () => floor.furniture.filter(f => f.roomId === room.id);
    const name = room.name;
    if (/bedroom/i.test(name)) {
      if (!local().some(f => f.item.startsWith('bed_'))) add(room, { item: 'bed_double', width: 1.4, length: 2, height: .55 }, edges(room, 1.4, 2));
      add(room, { item: 'wardrobe', width: 1.5, length: .58, height: 2.25 }, edges(room, 1.5, .58))
        || add(room, { item: 'wardrobe', width: .9, length: .55, height: 2.2 }, edges(room, .9, .55));
      if (!local().some(f => f.item === 'table_night')) add(room, { item: 'table_night', width: .42, length: .42, height: .52 }, edges(room, .42, .42));
    }
    if (/living|lounge/i.test(name)) {
      add(room, { item: 'tv_unit', width: 1.6, length: .36, height: .55 }, edges(room, 1.6, .36))
        || add(room, { item: 'tv_unit', width: 1, length: .3, height: .5 }, edges(room, 1, .3));
      if (!local().some(f => /table_dining/.test(f.item))) {
        const b = room.bounds, spots = [.5, .3, .7].flatMap(tx => [.7, .3, .5].map(tz => ({ x: b.minX + (b.maxX - b.minX) * tx, z: b.minZ + (b.maxZ - b.minZ) * tz, rotation: 0 })));
        const envelope = { item: 'dining_clearance', width: 1.4, length: 2, height: .8 };
        const spot = spots.find(p => fitsFurniture(floor, { ...envelope, ...p }, room, structure));
        if (spot) {
          floor.furniture.push({ id: `fitted-${room.id}-dining`, item: 'table_dining_4', width: 1.2, length: .8, height: .75, ...spot, roomId: room.id, source: 'fitted', blocksMovement: true });
          for (const [i, [x, z]] of [[-.32, -.72], [.32, -.72], [-.32, .72], [.32, .72]].entries()) floor.furniture.push({ id: `fitted-${room.id}-chair-${i}`, item: 'chair_dining', x: spot.x + x, z: spot.z + z, width: .43, length: .46, height: .85, rotation: z < 0 ? Math.PI : 0, roomId: room.id, source: 'fitted', blocksMovement: true });
        }
      }
      if (!local().some(f => f.item === 'table_side')) add(room, { item: 'table_side', width: .4, length: .4, height: .5 }, edges(room, .4, .4));
    }
    if (/kitchen/i.test(name) && !local().some(f => f.item === 'fridge')) add(room, { item: 'fridge', width: .65, length: .65, height: 1.85 }, edges(room, .65, .65));
    if (/living|lounge|bedroom/i.test(name)) {
      const anchor = local().find(f => /table_coffee|bed_/.test(f.item));
      const candidates = anchor ? [{ x: anchor.x, z: anchor.z, rotation: anchor.rotation }, { x: room.x, z: room.z, rotation: 0 }] : [{ x: room.x, z: room.z, rotation: 0 }];
      add(room, { item: 'rug', width: /bedroom/i.test(name) ? 1.9 : 2.1, length: /bedroom/i.test(name) ? 2.5 : 1.65, height: .015 }, candidates, { rug: true });
      add(room, { item: 'plant', width: .36, length: .36, height: .95 }, edges(room, .36, .36));
    }
  }
}

function mountedFurniture(floor, structure) {
  const add = (base, spec) => {
    const item = { id: `fitted-${base.id}-${spec.item}`, x: base.x, z: base.z, rotation: base.rotation, roomId: base.roomId, source: 'fitted', blocksMovement: false, ...spec };
    if (item.item === 'mirror' || item.item === 'wall_cabinet' || item.item === 'tv_wall') {
      const wall = structure.map(w => {
        const horizontal = Math.abs(Math.sin(w.angle)) < .01;
        const along = horizontal ? Math.abs(base.x - w.x) : Math.abs(base.z - w.z);
        const distance = horizontal ? Math.abs(base.z - w.z) : Math.abs(base.x - w.x);
        return { w, horizontal, distance: along + item.width / 2 <= w.length / 2 + EPS ? distance : Infinity };
      }).sort((a, b) => a.distance - b.distance)[0];
      if (!wall || wall.distance > .8) return;
      const sign = Math.sign(wall.horizontal ? base.z - wall.w.z : base.x - wall.w.x) || 1;
      if (wall.horizontal) { item.z = wall.w.z + sign * (wall.w.thickness / 2 + item.length / 2 + .015); item.rotation = sign > 0 ? 0 : Math.PI; }
      else { item.x = wall.w.x + sign * (wall.w.thickness / 2 + item.length / 2 + .015); item.rotation = sign > 0 ? Math.PI / 2 : -Math.PI / 2; }
    }
    const box = footprint(item, .03), bottom = item.elevation ?? 0, top = bottom + item.height;
    if (floor.windows.some(w => top > w.sill && bottom < w.sill + w.height && overlap(box, footprint({ x: w.x, z: w.z, width: w.width, length: w.thickness + .45, rotation: w.angle })))) return;
    if (floor.doors.some(d => bottom < d.height && overlap(box, footprint({ x: d.x, z: d.z, width: d.width, length: d.thickness + .45, rotation: d.angle })))) return;
    if (floor.furniture.some(f => f.mount === 'wall' && overlap(box, footprint(f, .05)) && bottom < (f.elevation || 0) + f.height && top > (f.elevation || 0))) return;
    if (floor.furniture.some(f => f.blocksMovement && overlap(box, footprint(f)) && bottom < f.height)) return;
    floor.furniture.push(item);
    return item;
  };
  for (const room of floor.rooms) {
    const items = floor.furniture.filter(f => f.roomId === room.id);
    if (/living|lounge/i.test(room.name) && !items.some(f => f.item === 'tv_unit')) {
      const candidates = [];
      for (const wall of structure) for (const t of [.5, .25, .75]) for (const sign of [-1, 1]) {
        const distance = wall.length * (t - .5), c = Math.cos(wall.angle), s = Math.sin(wall.angle);
        const base = { id: room.id, roomId: room.id, x: wall.x + c * distance + s * sign * (wall.thickness / 2 + .2),
          z: wall.z - s * distance + c * sign * (wall.thickness / 2 + .2), rotation: wall.angle };
        if (floor.surfaces.some(surface => surface.roomId === room.id && contains(footprint(surface), base.x, base.z))) candidates.push(base);
      }
      const sofa = items.find(f => /sofa/.test(f.item)) || room;
      const facing = sofa.source === 'plan' ? -1 : 1, angle = sofa.rotation || 0;
      const forward = p => (p.x - sofa.x) * Math.sin(angle) * facing + (p.z - sofa.z) * Math.cos(angle) * facing;
      candidates.sort((a, b) => forward(b) / Math.max(1, Math.hypot(b.x - sofa.x, b.z - sofa.z)) - forward(a) / Math.max(1, Math.hypot(a.x - sofa.x, a.z - sofa.z)));
      for (const base of candidates.filter(p => forward(p) > .6)) if (add(base, { item: 'tv_wall', width: .9, length: .06, height: .52, elevation: 1.15, mount: 'wall' })) break;
    }
    const counters = items.filter(f => f.item === 'counter').sort((a, b) => b.width - a.width);
    if (counters.length && !items.some(f => f.item === 'hob')) {
      const c = counters[0];
      if (c.width >= 1.7) for (const [item, offset] of [['hob', -.45], ['kitchen_sink', .45]]) {
        floor.furniture.push({ id: `fitted-${room.id}-${item}`, item, x: c.x + Math.cos(c.rotation) * offset, z: c.z - Math.sin(c.rotation) * offset,
          width: .6, length: .48, height: .92, rotation: c.rotation, roomId: room.id, source: 'fitted', mount: 'countertop', blocksMovement: false });
      }
    }
    for (const item of floor.furniture.filter(f => f.roomId === room.id)) {
      if (item.item === 'hob') add(item, { item: 'chimney', width: item.width, length: .48, height: .6, elevation: 1.85, mount: 'wall' });
      if (item.item === 'sink') add(item, { item: 'mirror', width: Math.max(.5, item.width), length: .05, height: .65, elevation: 1.15, mount: 'wall' });
    }
    for (const c of counters) {
      const step = .65, count = Math.floor(c.width / step);
      for (let n = 0; n < count; n++) {
        const offset = -c.width / 2 + step * (n + .5);
        const base = { ...c, id: `${c.id}-${n}`, x: c.x + Math.cos(c.rotation) * offset, z: c.z - Math.sin(c.rotation) * offset };
        add(base, { item: 'wall_cabinet', width: .6, length: .32, height: .65, elevation: 1.65, mount: 'wall' });
      }
    }
  }
}

export function isFreeSpawn(floor, x, z, roomId, radius = .24) {
  const sample = [[x, z], [x - radius, z], [x + radius, z], [x, z - radius], [x, z + radius]];
  if (!sample.every(([px, pz]) => floor.surfaces.some(s => s.roomId === roomId && contains(footprint(s), px, pz)))) return false;
  const body = { minX: x - radius, maxX: x + radius, minZ: z - radius, maxZ: z + radius };
  if (floor.furniture.some(f => f.blocksMovement !== false && overlap(body, footprint(f)))) return false;
  if (floor.stairs.some(s => overlap(body, footprint(s, .12)))) return false;
  if (floor.doors.some(d => d.kind !== 'open' && overlap(body, footprint({ ...d, length: d.thickness + .12, rotation: d.angle })))) return false;
  return true;
}

export function enrichFloor(floor, structure, elements = []) {
  sourceArchitecture(floor, elements);
  zoneRooms(floor, structure);
  prepareFurniture(floor);
  fittedFurniture(floor, structure);
  mountedFurniture(floor, structure);
  for (const room of floor.rooms) {
    const candidates = [{ x: room.x, z: room.z }], b = room.bounds;
    for (let z = b.minZ + .27; z <= b.maxZ - .27; z += .2) for (let x = b.minX + .27; x <= b.maxX - .27; x += .2) candidates.push({ x: round(x), z: round(z) });
    candidates.sort((a, b) => Math.hypot(a.x - room.x, a.z - room.z) - Math.hypot(b.x - room.x, b.z - room.z));
    room.spawn = candidates.find(p => isFreeSpawn(floor, p.x, p.z, room.id));
    if (!room.spawn) throw new Error(`No collision-free spawn in ${floor.name}: ${room.name}`);
  }
  // Threshold strips fill only authored openings, keeping room face boundaries
  // exact while avoiding a visible seam through the wall thickness.
  for (const door of floor.doors) {
    const room = roomAt(floor, door.x, door.z), b = footprint({ x: door.x, z: door.z, width: door.width, length: door.thickness, rotation: door.angle });
    floor.surfaces.push({ x: door.x, z: door.z, width: round(b.maxX - b.minX), length: round(b.maxZ - b.minZ), finish: room.finish, roomId: room.id });
    door.label = `${room.name} ${door.kind === 'open' ? 'doorway' : door.kind === 'sliding' ? 'sliding door' : door.kind === 'garage' ? 'garage door' : 'door'}`;
  }
  return floor;
}
