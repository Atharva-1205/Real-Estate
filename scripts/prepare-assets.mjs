import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enrichFloor } from './interior-assets.mjs';

// Converts the supplied design catalogue. Original files are copied unchanged.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = [path.join(root, 'assets'), path.resolve(root, '../assets')].find(candidate => fs.existsSync(candidate));
if (!source) throw new Error('Design assets folder not found. Expected habitat-3d/assets.');
const publicDir = path.join(root, 'public');
for (const dir of ['plans', 'source-plans', 'plan-previews']) fs.mkdirSync(path.join(publicDir, dir), { recursive: true });
fs.mkdirSync(path.join(root, 'data'), { recursive: true });
const round = n => Math.round(n * 10000) / 10000;
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

const definitions = [
  ['tiny-house', 'The Little Retreat', 'Apartments', 1, 1, 1, 40, 'A compact one-bedroom design with an open living space and a garden-facing deck.'],
  ['cottage', 'The Garden Cottage', 'Apartments', 1, 1, 1, 65, 'A generous one-bedroom cottage, designed around quiet corners and everyday comfort.'],
  ['modern-one-bedroom', 'The Modern Studio', 'Apartments', 1, 1, 1, 85, 'A modern one-bedroom home with a simple, light-filled arrangement.'],
  ['two-bedroom-apartment', 'The Courtyard Apartment', 'Apartments', 2, 2, 1, 99, 'A two-bedroom apartment concept with a balcony and a connected living and dining area.'],
  ['two-bedroom-garage', 'The Parkside House', 'Independent houses', 2, 2, 1, 151.5, 'A two-bedroom house concept with a study, utility room and integrated single-car garage.'],
  ['two-bedroom-duplex', 'The Linden Duplex', 'Independent houses', 2, 2, 2, 125, 'A two-storey, two-bedroom layout with room to work, gather and unwind.'],
  ['compact-three-bedroom', 'The Family Courtyard', 'Independent houses', 3, 2, 1, 112, 'A thoughtfully arranged three-bedroom home with all living spaces on one level.'],
  ['three-bedroom-duplex', 'The Terrace House', 'Independent houses', 3, 2, 2, 130, 'A three-bedroom home that balances shared living with a private upper floor.'],
  ['l-shaped-house', 'The L-shaped Residence', 'Independent houses', 3, 2, 1, 170, 'An expansive three-bedroom layout with an L-shaped footprint and garden connections.'],
  ['indian-bungalow', 'The Northlight Bungalow', 'Bungalows', 3, 3, 2, 291.7155, 'A north-facing G+1 bungalow concept, with separate ground and first-floor source drawings.'],
  ['modern-bungalow', 'The Linear Bungalow', 'Bungalows', 3, 2, 2, 280, 'A modern 14 × 10 metre G+1 house concept with three bedrooms and two distinct living levels.'],
  ['three-storey-house', 'The Three-level Residence', 'Bungalows', 4, 4, 3, 220, 'A vertical family home with four bedrooms arranged over three storeys.'],
  ['forty-sixty-villa', 'The Courtyard Villa', 'Villas', 2, 2, 1, 157.9352, 'A ground-floor villa design for a 40 × 60 foot plot, with two suites and a double-height lounge.'],
  ['mediterranean-villa', 'The Mediterranean Villa', 'Villas', 4, 5, 2, 428.6, 'A four-bedroom villa concept with a loggia, family rooms and generous entertaining spaces.'],
  ['two-storey-villa', 'The Horizon Villa', 'Villas', 4, 3, 2, 336, 'A contemporary two-storey villa concept with four bedrooms and open family spaces.'],
  ['small-farmhouse', 'The Field House', 'Farmhouses', 2, 2, 1, 110, 'An intimate two-bedroom farmhouse with an easy connection to the outdoors.'],
  ['single-storey-farmhouse', 'The Meadow Farmhouse', 'Farmhouses', 3, 2, 1, 165, 'A single-storey farmhouse with three bedrooms and generous shared living spaces.'],
  ['modern-farmhouse', 'The Modern Farmhouse', 'Farmhouses', 4, 3, 2, 205, 'A modern four-bedroom farmhouse with a spacious layout across two floors.'],
];

function normalizePlan(plan) {
  return { floors: plan.floors.map(floor => {
    const elements = floor.elements;
    const walls = [];
    const rawWalls = elements.filter(e => e.type === 'Wall');
    const height = (floor.height || 2700) / 1000;
    const xs = rawWalls.flatMap(w => [w.from[0], w.to[0]]).map(v => v / 1000);
    const zs = rawWalls.flatMap(w => [w.from[1], w.to[1]]).map(v => v / 1000);
    const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
    for (const wall of rawWalls) {
      const dx = (wall.to[0] - wall.from[0]) / 1000;
      const dz = (wall.to[1] - wall.from[1]) / 1000;
      const length = Math.hypot(dx, dz);
      if (!length) continue;
      const angle = Math.atan2(-dz, dx);
      const segments = [];
      const openings = elements.filter(e => /^(Door|Window)$/.test(e.type) && e.wall === wall.id).map(e => ({
        start: Math.max(0, (e.offset - e.width / 2) / 1000),
        end: Math.min(length, (e.offset + e.width / 2) / 1000),
        sill: e.type === 'Window' ? (e.sill || 0) / 1000 : 0,
        height: (e.height || 2100) / 1000,
      })).sort((a, b) => a.start - b.start);
      let cursor = 0;
      for (const opening of openings) {
        if (opening.start > cursor) segments.push([cursor, opening.start, 0, height]);
        if (opening.sill > 0) segments.push([opening.start, opening.end, 0, opening.sill]);
        const top = Math.min(height, opening.sill + opening.height);
        if (top < height) segments.push([opening.start, opening.end, top, height]);
        cursor = Math.max(cursor, opening.end);
      }
      if (cursor < length) segments.push([cursor, length, 0, height]);
      for (const [a, b, bottom, top] of segments) {
        if (b - a < 0.001 || top - bottom < 0.001) continue;
        const distance = (a + b) / 2;
        walls.push({ x: round(wall.from[0] / 1000 + dx * distance / length), z: round(wall.from[1] / 1000 + dz * distance / length),
          length: round(b - a), angle: round(angle), thickness: (wall.thickness || 120) / 1000,
          height: round(top - bottom), y: round((bottom + top) / 2) });
      }
    }
    const rooms = elements.filter(e => e.type === 'Room').map(e => ({ id: e.id, name: e.name, x: e.at[0] / 1000, z: e.at[1] / 1000 }));
    const furniture = elements.filter(e => e.type === 'Furnishing' && e.at && !/tree|shrub|dining_set/.test(e.item)).map(e => ({
      id: e.id, item: e.item, x: e.at[0] / 1000, z: e.at[1] / 1000, width: (e.width || 500) / 1000,
      length: (e.length || 500) / 1000, height: (e.height || 800) / 1000, rotation: -(e.rotation || 0) * Math.PI / 180,
    }));
    for (const e of elements.filter(e => e.type === 'BuiltIn' && e.from && e.to)) {
      furniture.push({ id: e.id, item: e.style || 'counter', x: (e.from[0] + e.to[0]) / 2000, z: (e.from[1] + e.to[1]) / 2000,
        width: Math.hypot(e.to[0] - e.from[0], e.to[1] - e.from[1]) / 1000,
        length: 0.6, height: 0.9, rotation: Math.atan2(-(e.to[1] - e.from[1]), e.to[0] - e.from[0]) });
    }
    const structure = rawWalls.map(w => ({ x: (w.from[0] + w.to[0]) / 2000, z: (w.from[1] + w.to[1]) / 2000,
      length: Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]) / 1000,
      angle: Math.atan2(-(w.to[1] - w.from[1]), w.to[0] - w.from[0]), thickness: (w.thickness || 120) / 1000 }));
    return enrichFloor({ name: floor.name, height, walls, rooms, furniture, bounds }, structure, elements);
  }) };
}

// This geometry is explicitly illustrative and never presented as a DXF reconstruction.
function illustrativePlan(bedrooms, floorCount, index) {
  const width = 10 + index % 3, depth = 9 + index % 2;
  return { floors: Array.from({ length: floorCount }, (_, floor) => {
    const walls = [], structure = [], doors = [];
    function wall(x1, z1, x2, z2, opening = false) {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const angle = Math.atan2(-(z2 - z1), x2 - x1);
      structure.push({ x: (x1 + x2) / 2, z: (z1 + z2) / 2, length: len, angle, thickness: .16 });
      if (opening) doors.push({ id: `door-${floor}-${doors.length}`, x: (x1 + x2) / 2, z: (z1 + z2) / 2,
        width: 1.2, height: 2.15, angle, thickness: .16, kind: 'hinged', hinge: 1, swing: 1, label: 'Door' });
      const add = (a, b, height = 2.8, y = 1.4) => walls.push({ x: x1 + (x2 - x1) * (a + b) / 2 / len, z: z1 + (z2 - z1) * (a + b) / 2 / len,
        length: b - a, angle, thickness: 0.16, height, y });
      if (opening) { add(0, len / 2 - 0.6); add(len / 2 + 0.6, len); add(len / 2 - 0.6, len / 2 + 0.6, 0.65, 2.475); }
      else add(0, len);
    }
    wall(0, 0, width, 0, true); wall(width, 0, width, depth); wall(width, depth, 0, depth); wall(0, depth, 0, 0);
    wall(width * 0.57, 0, width * 0.57, depth / 2, true); wall(width * 0.57, depth / 2, width * 0.57, depth, true);
    wall(width * 0.57, depth / 2, width, depth / 2, true);
    const rooms = [{ id: `living-${floor}`, name: floor ? 'Family lounge' : 'Living & dining', x: width * 0.28, z: depth * 0.55 },
      { id: `bedroom-${floor}`, name: `Bedroom ${floor + 1}`, x: width * 0.79, z: depth * 0.73 },
      { id: `kitchen-${floor}`, name: floor ? `Bedroom ${Math.min(bedrooms, floor + 2)}` : 'Kitchen', x: width * 0.79, z: depth * 0.25 }];
    const furniture = [
      { item: 'sofa_triple', x: 1, z: depth / 2, width: 2.3, length: 0.9, height: 0.8, rotation: Math.PI / 2 },
      { item: 'table_coffee', x: 2.3, z: depth / 2, width: 0.7, length: 1.1, height: 0.4, rotation: 0 },
      { item: 'bed_double', x: width - 1.5, z: depth - 1.7, width: 1.6, length: 2, height: 0.5, rotation: 0 },
      floor ? { item: 'bed_double', x: width - 1.5, z: 1.65, width: 1.6, length: 2, height: .5, rotation: Math.PI }
        : { item: 'counter', x: width - 0.5, z: 2, width: 2.8, length: 0.6, height: 0.9, rotation: Math.PI / 2 },
    ];
    return enrichFloor({ name: ['Ground floor', 'First floor', 'Second floor'][floor], height: 2.8, walls, rooms, furniture, doors,
      bounds: { minX: 0, maxX: width, minZ: 0, maxZ: depth } }, structure);
  }) };
}

function planSvg(model, title) {
  const floor = model.floors[0], b = floor.bounds;
  const scale = Math.min(740 / (b.maxX - b.minX + 1), 470 / (b.maxZ - b.minZ + 1));
  const px = x => (x - b.minX) * scale + 80, py = z => (z - b.minZ) * scale + 50;
  const lines = floor.walls.filter(w => w.y - w.height / 2 < 0.1).map(w => {
    const dx = Math.cos(w.angle) * w.length / 2, dz = -Math.sin(w.angle) * w.length / 2;
    return `<line x1="${px(w.x - dx)}" y1="${py(w.z - dz)}" x2="${px(w.x + dx)}" y2="${py(w.z + dz)}" stroke-width="${Math.max(2, w.thickness * scale)}"/>`;
  }).join('');
  const labels = floor.rooms.map(r => `<text x="${px(r.x)}" y="${py(r.z)}" text-anchor="middle" font-size="12" fill="#687168">${escape(r.name)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 620" role="img" aria-label="${escape(title)} ground-floor drawing"><rect width="900" height="620" fill="#f5f2ec"/><g stroke="#4e5d50" stroke-linecap="square">${lines}</g><g font-family="Arial,sans-serif">${labels}<text x="50" y="584" font-size="18" fill="#263e33">${escape(title)} · Ground floor</text></g></svg>`;
}

function dxfSvg(contents, title) {
  const lines = contents.split(/\r?\n/), entities = [], blocks = new Map();
  let section = '', entity = null, block = null;
  function consume() {
    if (!entity) return;
    if (section === 'ENTITIES') entities.push(entity);
    if (section === 'BLOCKS') {
      if (entity.type === 'BLOCK') { block = { name: entity.pairs.find(p => p[0] === '2')?.[1], entities: [] }; blocks.set(block.name, block); }
      else if (entity.type === 'ENDBLK') block = null;
      else if (block) block.entities.push(entity);
    }
  }
  for (let i = 0; i < lines.length - 1; i += 2) {
    const code = lines[i].trim(), value = lines[i + 1].trim();
    if (code === '2' && ['ENTITIES', 'BLOCKS', 'HEADER', 'TABLES', 'OBJECTS'].includes(value)) section = value;
    if (code === '0') {
      consume();
      entity = { type: value, pairs: [] };
      if (value === 'ENDSEC') section = '';
    } else if (entity) entity.pairs.push([code, value]);
  }
  const primitives = [];
  const points = [];
  const get = (e, c, fallback = 0) => Number(e.pairs.find(p => p[0] === c)?.[1] ?? fallback);
  function draw(e, transform = p => p, depth = 0) {
    if (get(e, '67') === 1 || depth > 6) return; // Exclude paper-space duplicates.
    if (e.type === 'INSERT') {
      const name = e.pairs.find(p => p[0] === '2')?.[1], nested = blocks.get(name);
      if (!nested) return;
      const x = get(e, '10'), z = get(e, '20'), sx = get(e, '41', 1), sy = get(e, '42', 1), a = get(e, '50') * Math.PI / 180;
      const nestedTransform = p => transform([x + p[0] * sx * Math.cos(a) + p[1] * sy * Math.sin(a), -z - p[0] * sx * Math.sin(a) + p[1] * sy * Math.cos(a)]);
      for (const child of nested.entities) draw(child, nestedTransform, depth + 1);
      return;
    }
    const start = primitives.length;
    if (e.type === 'LINE') {
      const p1 = [get(e, '10'), -get(e, '20')], p2 = [get(e, '11'), -get(e, '21')];
      points.push(p1, p2); primitives.push({ kind: 'line', points: [p1, p2] });
    } else if (e.type === 'LWPOLYLINE') {
      const pp = [];
      for (let i = 0; i < e.pairs.length; i++) if (e.pairs[i][0] === '10') pp.push([Number(e.pairs[i][1]), -Number(e.pairs.slice(i + 1).find(p => p[0] === '20')?.[1] || 0)]);
      if ((get(e, '70') & 1) && pp.length) pp.push(pp[0]);
      points.push(...pp); primitives.push({ kind: 'polyline', points: pp });
    } else if (e.type === 'CIRCLE' || e.type === 'ARC') {
      const cx = get(e, '10'), cy = get(e, '20'), r = get(e, '40');
      let a = e.type === 'ARC' ? get(e, '50') : 0, z = e.type === 'ARC' ? get(e, '51') : 360;
      if (z < a) z += 360;
      const pp = Array.from({ length: 25 }, (_, n) => { const t = (a + (z - a) * n / 24) * Math.PI / 180; return [cx + Math.cos(t) * r, -(cy + Math.sin(t) * r)]; });
      points.push(...pp); primitives.push({ kind: 'polyline', points: pp });
    } else if (e.type === 'TEXT') {
      const p = [get(e, '10'), -get(e, '20')];
      points.push(p); primitives.push({ kind: 'text', points: [p], height: get(e, '40', 100), text: e.pairs.find(p => p[0] === '1')?.[1] || '' });
    }
    for (let i = start; i < primitives.length; i++) primitives[i].points = primitives[i].points.map(transform);
  }
  for (const e of entities) draw(e);
  points.length = 0;
  for (const primitive of primitives) points.push(...primitive.points);
  if (!points.length) throw new Error(`No drawable DXF entities in ${title}`);
  const minX = Math.min(...points.map(p => p[0])), maxX = Math.max(...points.map(p => p[0]));
  const minY = Math.min(...points.map(p => p[1])), maxY = Math.max(...points.map(p => p[1]));
  const scale = Math.min(800 / (maxX - minX), 490 / (maxY - minY));
  const p = point => `${round((point[0] - minX) * scale + 50)},${round((point[1] - minY) * scale + 30)}`;
  const body = primitives.map(e => e.kind === 'text'
    ? `<text x="${p(e.points[0]).split(',')[0]}" y="${p(e.points[0]).split(',')[1]}" font-size="${Math.max(3, e.height * scale)}" fill="#526155">${escape(e.text)}</text>`
    : `<polyline points="${e.points.map(p).join(' ')}" fill="none" stroke="#526155" stroke-width="0.7"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 620" role="img" aria-label="${escape(title)} source DXF linework"><rect width="900" height="620" fill="#f5f2ec"/><g font-family="Arial,sans-serif">${body}<text x="50" y="575" font-size="18" fill="#263e33">${escape(title)}</text><text x="50" y="600" font-size="12" fill="#687168">Source DXF preview · Download the original drawing for full detail</text></g></svg>`;
}

const dirs = fs.readdirSync(source, { withFileTypes: true }).filter(d => d.isDirectory()).sort((a,b) => a.name.localeCompare(b.name))
  .flatMap(category => fs.readdirSync(path.join(source, category.name), { withFileTypes: true }).filter(d => d.isDirectory()).sort((a,b) => a.name.localeCompare(b.name)).map(d => path.join(source, category.name, d.name)));
const catalogue = [];
for (const [index, dir] of dirs.entries()) {
  const [slug, name, category, defaultBedrooms, defaultBathrooms, defaultFloors, defaultArea, description] = definitions[index];
  const filenames = fs.readdirSync(dir).sort();
  const sourceFiles = filenames.map(filename => {
    const destName = `${slug}-${filename}`;
    fs.copyFileSync(path.join(dir, filename), path.join(publicDir, 'source-plans', destName));
    return { name: filename, url: `/source-plans/${destName}` };
  });
  const planName = filenames.find(n => n.endsWith('.plan'));
  const raw = planName ? JSON.parse(fs.readFileSync(path.join(dir, planName), 'utf8')) : null;
  const bedrooms = raw?.brief.bedrooms || defaultBedrooms, bathrooms = raw?.brief.bathrooms || defaultBathrooms;
  const floorCount = raw?.floors.length || defaultFloors;
  const model = raw ? normalizePlan(raw) : illustrativePlan(bedrooms, floorCount, index);
  model.modelKind = raw ? 'plan' : 'illustrative';
  model.sourceNote = raw ? 'Simplified geometry derived from the supplied .plan. Walls, openings, room locations and furniture footprints follow the plan; materials and furniture forms are illustrative.'
    : 'Illustrative demo geometry. This model is not a reconstruction of the supplied DXF drawing. Refer to the original source drawing for the actual design.';
  if(slug==='three-storey-house'){model.floors.forEach((floor,i)=>{floor.elevation=i*2.9;floor.unified=true;});const ground=model.floors[0];
    Object.assign(ground.doors.find(d=>d.id==='door14'),{hinge:-1,swing:1,label:'Front entry door'});
    Object.assign(ground.rooms.find(r=>r.id==='room13'),{spawn:{x:7.4,z:8.9},viewTarget:{x:4.7,z:5.55,height:1}});
    model.sourceNote='Unified Blender reconstruction. Levels 0/2.9/5.8 m follow source elevations; stair detailing and finishes are provisional. See building metadata.';}
  fs.writeFileSync(path.join(publicDir, 'plans', `${slug}.json`), JSON.stringify(model));
  const dxfName = filenames.find(n => n.includes('ground-floor') && n.endsWith('.dxf')) || filenames.find(n => n.endsWith('.dxf'));
  const preview = raw ? planSvg(model, name) : dxfSvg(fs.readFileSync(path.join(dir, dxfName), 'utf8'), name);
  fs.writeFileSync(path.join(publicDir, 'plan-previews', `${slug}.svg`), preview);
  catalogue.push({ slug, name, category, configuration: `${bedrooms}BHK`, bedrooms, bathrooms,
    area: Math.round((raw?.brief.area || defaultArea) * 10.7639104), floorCount, location: 'Concept design', description,
    modelKind: model.modelKind, planUrl: `/plans/${slug}.json`, previewUrl: `/plan-previews/${slug}.svg`, sourceFiles, thumbnailUrl: '',
    measurementNote: raw ? 'Area and room counts from the source plan brief.' : 'Concept specifications. Check source drawings for dimensions; illustrative model is not to scale.',
  });
}
fs.writeFileSync(path.join(root, 'data', 'catalogue.json'), JSON.stringify(catalogue, null, 2));
console.log(`Prepared ${catalogue.length} designs: ${catalogue.filter(p => p.modelKind === 'plan').length} plan-derived models and ${catalogue.filter(p => p.modelKind === 'illustrative').length} illustrative models.`);
