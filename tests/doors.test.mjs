import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {doorKey,doorPose,doorColliders,advanceDoor,nearestDoor} from '../lib/doors.mjs';
import {collides,moveWithCollision,furnitureColliders,safeRoomPosition} from '../lib/collision.mjs';
const door={id:'a',x:0,z:0,width:1,height:2.1,angle:0,kind:'hinged',hinge:1,swing:1};
test('hinged panels keep their edge pivot for every orientation and opening direction',()=>{
  for(const angle of [0,.4,Math.PI/2,Math.PI])for(const hinge of [-1,1])for(const swing of [-1,1]){
    const d={...door,angle,hinge,swing},closed=doorPose(d,0);
    assert.ok(Math.hypot(closed.x-d.x,closed.z-d.z)<1e-8);
    for(const progress of [.1,.5,1]){const p=doorPose(d,progress);assert.ok(Math.abs(Math.hypot(p.x-p.pivotX,p.z-p.pivotZ)-.46)<1e-8);assert.equal(p.pivotX,closed.pivotX);assert.equal(p.pivotZ,closed.pivotZ);}
  }
});
test('closed doors block passage; open and raised doors allow it, partial panels remain solid',()=>{
  const bounds={minX:-3,maxX:3,minZ:-3,maxZ:3};
  assert.ok(moveWithCollision({x:0,z:1},0,-2,[doorPose(door,0)],bounds).z>0);
  assert.ok(moveWithCollision({x:0,z:1},0,-2,[doorPose(door,1)],bounds).z<-.9);
  const halfway=doorPose(door,.5);assert.ok(collides(halfway.x,halfway.z,[halfway]));
  for(const kind of ['sliding','garage']){assert.ok(collides(0,0,[doorPose({...door,kind},0)]));assert.ok(!collides(0,0,[doorPose({...door,kind},1)]));}
});
test('independent floor keys and rapid reversals do not jump, and doors stop before the player',()=>{
  const progress={[doorKey(0,'a')]:1};assert.equal(doorColliders([door],progress,1)[0].angle,0);
  let p=0;for(let i=0;i<10;i++)p=advanceDoor(door,p,true,.016,null);const previous=p;p=advanceDoor(door,p,false,.016,null);assert.ok(p<previous&&previous-p<.031);
  const next=doorPose(door,p+.016*1.9);assert.equal(advanceDoor(door,p,true,.016,{x:next.x,z:next.z}),p);
  assert.equal(nearestDoor([door],{x:0,z:1},[])?.id,'a');
  assert.equal(nearestDoor([door],{x:0,z:1},[{x:0,z:.5,length:4,thickness:.1,height:2,y:1,angle:0}]),null);
});
test('every authored door reaches both limits; every room has a safe entry with doors closed',()=>{
  let count=0;
  for(const file of fs.readdirSync('public/plans').filter(f=>f.endsWith('.json'))){const plan=JSON.parse(fs.readFileSync(`public/plans/${file}`));
    plan.floors.forEach((floor,index)=>{
      for(const d of floor.doors||[]){if(d.kind==='open')continue;count++;let p=0;for(let i=0;i<50;i++)p=advanceDoor(d,p,true,.016,null);assert.equal(p,1,`${file}:${d.id} opens`);for(let i=0;i<50;i++)p=advanceDoor(d,p,false,.016,null);assert.equal(p,0,`${file}:${d.id} closes`);}
      const obstacles=[...floor.walls,...furnitureColliders(floor.furniture),...doorColliders(floor.doors||[],{},index)];
      for(const room of floor.rooms){const safe=safeRoomPosition(room,floor,obstacles);assert.ok(safe,`${file}:${room.id}`);assert.ok(!collides(safe.x,safe.z,obstacles,.23));}
    });
  }
  assert.ok(count>100);
});
test('solid furniture blocks walking while rugs and wall-mounted fixtures do not',()=>{
  const solid={item:'sofa',x:0,z:0,width:2,length:1,height:.8,rotation:.4};
  assert.ok(collides(0,0,furnitureColliders([solid])));
  assert.equal(furnitureColliders([{...solid,item:'rug'},{...solid,mount:'wall',blocksMovement:false}]).length,0);
});
