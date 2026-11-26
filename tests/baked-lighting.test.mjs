import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {floorHash,createProbeSampler} from '../scripts/bake-interior-lighting.mjs';

test('all catalogue floors have matching baked lighting without stale geometry aliases',()=>{
  const manifest=JSON.parse(fs.readFileSync('public/visualization/lighting/manifest.json'));
  let floors=0;
  for(const file of fs.readdirSync('public/plans').filter(f=>f.endsWith('.json'))){
    for(const floor of JSON.parse(fs.readFileSync(`public/plans/${file}`)).floors){
      const entry=manifest.floors[floorHash(floor)];assert.ok(entry,`${file}/${floor.name}`);
      assert.deepEqual(entry.bounds,floor.bounds);assert.equal(entry.height,floor.height);
      const png=fs.readFileSync(`public${entry.url}`);assert.equal(png.readUInt32BE(16),192);assert.equal(png.readUInt32BE(20),32);floors++;
    }
  }
  assert.equal(floors,27);assert.equal(manifest.floorCount,floors);
});
test('window visibility, surface proximity and geometry changes affect the bake',()=>{
  const floor={height:3,bounds:{minX:0,maxX:8,minZ:0,maxZ:8},walls:[],furniture:[],rooms:[],windows:[{x:0,z:4,width:2,height:1.5,sill:1,angle:Math.PI/2}],doors:[]};
  const sample=createProbeSampler(floor),near=sample({x:.5,y:1.6,z:4}),far=sample({x:7,y:1.6,z:4});
  assert.ok(near[0]>far[0]+.2);
  const blocked={...floor,walls:[{x:1,z:4,length:8,thickness:.2,height:3,y:1.5,angle:Math.PI/2}]};
  assert.ok(createProbeSampler(blocked)({x:2,y:1.6,z:4})[0]<sample({x:2,y:1.6,z:4})[0]);
  assert.notEqual(floorHash(floor),floorHash({...floor,furniture:[{item:'sofa',x:4,z:4,width:2,length:1,height:.8,rotation:0}]}));
});
