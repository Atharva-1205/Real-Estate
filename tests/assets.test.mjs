import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {footprint, isFreeSpawn, fitsFurniture, enrichFloor} from '../scripts/interior-assets.mjs';
import {collides, furnitureColliders} from '../lib/collision.mjs';

const catalogue = JSON.parse(fs.readFileSync(new URL('../data/catalogue.json', import.meta.url)));
const load = p => JSON.parse(fs.readFileSync(new URL(`../public${p}`, import.meta.url)));
const near = (a, b, message) => assert.ok(Math.abs(a - b) < .0003, `${message}: ${a} != ${b}`);
const structureFor = elements => elements.filter(e => e.type === 'Wall').map(w => ({x:(w.from[0]+w.to[0])/2000,z:(w.from[1]+w.to[1])/2000,
  length:Math.hypot(w.to[0]-w.from[0],w.to[1]-w.from[1])/1000,angle:Math.atan2(-(w.to[1]-w.from[1]),w.to[0]-w.from[0]),thickness:(w.thickness||120)/1000}));

test('all source doors, windows, staircases and platforms survive normalization at their authored locations', () => {
  for (const p of catalogue.filter(p => p.modelKind === 'plan')) {
    const raw = load(p.sourceFiles.find(s => s.name.endsWith('.plan')).url), model = load(p.planUrl);
    for (const [index, f] of model.floors.entries()) {
      const original = raw.floors[index], elements = original.elements;
      for (const [type, key] of [['Door','doors'],['Window','windows'],['Stair','stairs'],['Platform','platforms']]) {
        const source = elements.filter(e => e.type === type);
        assert.equal(f[key].length, source.length, `${p.slug} ${type} count`);
        for (const e of source) {
          const normalized = f[key].find(n => n.id === e.id);
          assert.ok(normalized, `${p.slug} ${e.id}`);
          near(normalized.width, e.width/1000, `${e.id} width`);
          if (type === 'Door' || type === 'Window') {
            const w = elements.find(w => w.id === e.wall), dx=w.to[0]-w.from[0], dz=w.to[1]-w.from[1], length=Math.hypot(dx,dz);
            near(normalized.x,(w.from[0]+dx*e.offset/length)/1000,`${e.id} x`);
            near(normalized.z,(w.from[1]+dz*e.offset/length)/1000,`${e.id} z`);
            near(normalized.height,e.height/1000,`${e.id} height`);
            if (type === 'Door') {assert.equal(normalized.kind,e.kind||'hinged');assert.equal(normalized.swing,e.opensOutward?-1:1);}
            else near(normalized.sill,(e.sill||0)/1000,`${e.id} sill`);
          }
        }
      }
      // Segment volumes include lintels and window sills, and exclude only
      // the authored aperture volumes. This catches accidental lost walls.
      const expected = elements.filter(e => e.type === 'Wall').reduce((sum,w) => {
        const length=Math.hypot(w.to[0]-w.from[0],w.to[1]-w.from[1])/1000,h=(original.height||2700)/1000,t=(w.thickness||120)/1000;
        const apertures=elements.filter(e=>/^(Door|Window)$/.test(e.type)&&e.wall===w.id).reduce((s,e)=>s+Math.max(0,Math.min(length,(e.offset+e.width/2)/1000)-Math.max(0,(e.offset-e.width/2)/1000))*Math.min(e.height/1000,h-(e.sill||0)/1000)*t,0);
        return sum+length*h*t-apertures;
      },0);
      const actual=f.walls.reduce((sum,w)=>sum+w.length*w.height*w.thickness,0);
      assert.ok(Math.abs(actual-expected)<.002,`${p.slug} wall volume changed: ${actual} vs ${expected}`);
      for (const source of elements.filter(e=>e.type==='Furnishing'&&e.at&&!/tree|shrub|dining_set/.test(e.item))) {
        const item=f.furniture.find(i=>i.id===source.id);assert.ok(item,`${p.slug} missing ${source.id}`);
        near(item.x,source.at[0]/1000,'authored furnishing x');near(item.z,source.at[1]/1000,'authored furnishing z');
        near(item.width,(source.width||500)/1000,'authored furnishing width');near(item.length,(source.length||500)/1000,'authored furnishing depth');
      }
    }
  }
});

test('every floor has room-specific finishes and a collision-free spawn in every room', () => {
  for (const p of catalogue) for (const f of load(p.planUrl).floors) {
    assert.equal(new Set(f.doors.map(d=>d.id)).size,f.doors.length,'unique door IDs');
    assert.equal(new Set(f.furniture.map(d=>d.id)).size,f.furniture.length,'unique furnishing IDs');
    assert.ok(f.surfaces.length>=f.rooms.length);
    const obstacles=[...f.walls,...furnitureColliders(f.furniture),...f.stairs.map(s=>({x:s.x,z:s.z,length:s.width,thickness:s.length,height:s.height,y:s.height/2,angle:s.rotation})),
      ...f.doors.filter(d=>d.kind!=='open').map(d=>({x:d.x,z:d.z,length:d.width,thickness:.08,height:d.height,y:d.height/2,angle:d.angle}))];
    for (const r of f.rooms) {
      assert.ok(r.spawn,`${p.slug}/${r.name}`);
      assert.ok(isFreeSpawn(f,r.spawn.x,r.spawn.z,r.id),`${p.slug}/${r.name} spawn overlaps furniture`);
      assert.ok(!collides(r.spawn.x,r.spawn.z,obstacles,.23),`${p.slug}/${r.name} runtime collision at spawn`);
      if (/bedroom/i.test(r.name)) assert.equal(r.finish,'wood');
      if (/bathroom/i.test(r.name)) assert.equal(r.finish,'bath');
    }
  }
});

test('floor zoning leaves the L-shaped courtyard outside the building and aligns room boundaries', () => {
  const f=load('/plans/l-shaped-house.json').floors[0];
  assert.ok(!f.surfaces.some(s=>Math.abs(s.x-3)<s.width/2&&Math.abs(s.z-15)<s.length/2),'exterior recess must stay empty');
  for (const p of catalogue.filter(p=>p.modelKind==='plan')) {
    const source=load(p.sourceFiles.find(s=>s.name.endsWith('.plan')).url);
    for (const [i,f] of load(p.planUrl).floors.entries()) {
      for (const s of f.surfaces.slice(0,-f.doors.length)) {
        const b=footprint(s);
        for (const wall of structureFor(source.floors[i].elements)) {
          const w=footprint(wall);
          assert.ok(!(b.minX<w.maxX-.0002&&b.maxX>w.minX+.0002&&b.minZ<w.maxZ-.0002&&b.maxZ>w.minZ+.0002),`${p.slug} floor overlaps a structural wall`);
        }
      }
    }
  }
});

test('fitted solids avoid source furniture, walls, windows, door sweeps and stairs', () => {
  for (const p of catalogue.filter(p=>p.modelKind==='plan')) {
    const raw=load(p.sourceFiles.find(s=>s.name.endsWith('.plan')).url);
    for (const [i,f] of load(p.planUrl).floors.entries()) {
      const structure=structureFor(raw.floors[i].elements);
      for (const item of f.furniture.filter(item=>item.source==='fitted'&&item.blocksMovement)) {
        // Decorative wall pieces have no floor collision; rugs intentionally
        // extend under furnishings. Dining chairs are fitted as one envelope.
        const others={...f,furniture:f.furniture.filter(o=>o!==item&&o.mount!=='wall'&&o.mount!=='countertop')};
        assert.ok(fitsFurniture(others,item,f.rooms.find(r=>r.id===item.roomId),structure),`${p.slug}/${item.id} failed fit`);
      }
    }
  }
});

test('illustrative layouts keep their existing wall geometry and do not invent source windows or stairs', () => {
  for (const p of catalogue.filter(p=>p.modelKind==='illustrative')) for (const f of load(p.planUrl).floors) {
    assert.equal(f.windows.length,0);assert.equal(f.stairs.length,0);assert.equal(f.doors.length,4);assert.equal(f.walls.length,15);
    assert.ok(f.furniture.some(x=>x.item==='tv_unit'));
    assert.ok(f.furniture.some(x=>x.item==='bed_double'));
    assert.ok(f.furniture.some(x=>x.item==='rug'));
  }
});

test('room zoning and furnishing are deterministic', () => {
  const source=load('/source-plans/tiny-house-one-bedroom-tiny-house.plan'), original=load('/plans/tiny-house.json').floors[0];
  const base={name:original.name,height:original.height,walls:original.walls,bounds:original.bounds,
    rooms:source.floors[0].elements.filter(e=>e.type==='Room').map(e=>({id:e.id,name:e.name,x:e.at[0]/1000,z:e.at[1]/1000})),furniture:[]};
  const one=enrichFloor(structuredClone(base),structureFor(source.floors[0].elements),source.floors[0].elements);
  const two=enrichFloor(structuredClone(base),structureFor(source.floors[0].elements),source.floors[0].elements);
  assert.deepEqual(one,two);
});
