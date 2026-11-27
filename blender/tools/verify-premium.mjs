import fs from 'node:fs/promises';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {MeshoptDecoder} from 'meshoptimizer';

// Compare geometric positions in world space. Quantization and vertex welding
// legitimately change local coordinates, vertex ordering and vertex counts.
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder': MeshoptDecoder});
const [reference, rebuilt, output] = process.argv.slice(2);
const cell = .001;
const key = (x,y,z) => [x,y,z].join(',');
function structure(doc) {
  const groups = new Map();
  for (const node of doc.getRoot().listNodes()) {
    const {role, floorIndex, flight} = node.getExtras();
    if (!['slab','wall','stair','roof','landing'].includes(role) || !node.getMesh()) continue;
    const group = role + '/' + (flight ?? floorIndex);
    if (!groups.has(group)) groups.set(group, new Set());
    const positions = groups.get(group);
    const m = node.getWorldMatrix();
    for (const primitive of node.getMesh().listPrimitives()) {
      const accessor = primitive.getAttribute('POSITION');
      for (let i=0; i<accessor.getCount(); i++) {
        const [x,y,z] = accessor.getElement(i, []);
        const p = [0,1,2].map(j => Math.round((m[j]*x + m[j+4]*y + m[j+8]*z + m[j+12])/cell));
        positions.add(key(...p));
      }
    }
  }
  return groups;
}
function missing(a,b) {
  let count = 0;
  for (const point of a) {
    if (b.has(point)) continue;
    const [x,y,z] = point.split(',').map(Number);
    let found = false;
    for(let i=-1;i<=1 && !found;i++)
      for(let j=-1;j<=1 && !found;j++)
        for(let k=-1;k<=1 && !found;k++) found=b.has(key(x+i,y+j,z+k));
    if (!found) count++;
  }
  return count;
}
const a = structure(await io.read(reference)), b = structure(await io.read(rebuilt));
const result = [];
for (const name of new Set([...a.keys(), ...b.keys()])) {
  const before = a.get(name) ?? new Set(), after = b.get(name) ?? new Set();
  result.push({group:name, originalCells:before.size, rebuiltCells:after.size,
    missing:missing(before,after), added:missing(after,before)});
}
await fs.writeFile(output, JSON.stringify({gridMillimetres:1, neighborCells:1, groups:result}, null, 2));
if (!result.length || result.some(r => r.missing || r.added)) throw Error('Structural positions changed. See '+output);
