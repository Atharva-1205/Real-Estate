import test from 'node:test';
import assert from 'node:assert/strict';
import {LEVELS,STAIR,resolveUnifiedStep} from '../lib/unified-building.mjs';

test('walk both repaired winders and north landings in both directions',()=>{
  const route=[[1.75,.54],[1.24,.54]];
  for(let i=1;i<=30;i++){
    const angle=i*Math.PI/60;
    route.push([1.24-.64*Math.sin(angle),1.18-.64*Math.cos(angle)]);
  }
  route.push([.60,4.45],[1.75,4.45]);
  for(const base of LEVELS.slice(0,2)){
    let p={x:route[0][0],z:route[0][1],y:base+STAIR.finish+1.65};
    function follow(points){
      for(const [x,z] of points){
        const start={...p};const count=Math.max(1,Math.ceil(Math.hypot(x-p.x,z-p.z)/.025));
        for(let j=1;j<=count;j++){
          const next=resolveUnifiedStep(p,{x:start.x+(x-start.x)*j/count,z:start.z+(z-start.z)*j/count});
          assert.ok(next,'blocked at '+JSON.stringify(p));
          assert.ok(Math.abs(next.elevation+1.65-p.y)<.19);
          p={x:next.x,z:next.z,y:next.elevation+1.65};
        }
      }
    }
    follow(route);assert.ok(Math.abs(p.y-(base+2.9+STAIR.finish+1.65))<.0001);
    follow([...route].reverse());assert.ok(Math.abs(p.y-(base+STAIR.finish+1.65))<.0001);
  }
});
test('rail margins, central newel and top floor entry reject sideways access',()=>{
  for(const [x,z,y] of [[1.24,2,4.562],[1.2,1.14,1.85],[1.27,.55,7.462],[.6,2,1.662]]){
    assert.equal(resolveUnifiedStep({x:1.5,z,y},{x,z}),null);
  }
});

