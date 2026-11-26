'use client';
import {useEffect,useMemo} from 'react';
import {DoubleSide,PlaneGeometry} from 'three';
import type {Floor,Wall,WindowOpening} from '@/types/property';
import {collides,furnitureColliders} from '@/lib/collision.mjs';
import {useMaterials} from './materials';

function Drapery({window:w,floor}:{window:WindowOpening;floor:Floor}){
  const materials=useMaterials();
  const room=[...floor.rooms].sort((a,b)=>Math.hypot(a.x-w.x,a.z-w.z)-Math.hypot(b.x-w.x,b.z-w.z))[0];
  const c=Math.cos(w.angle),s=Math.sin(w.angle);
  const inward=room&&((room.x-w.x)*s+(room.z-w.z)*c)<0?-1:1;
  const depth=inward*(w.thickness/2+.13),width=Math.min(.32,w.width*.2);
  const obstacles:Wall[]=furnitureColliders(floor.furniture);
  const panels=[-1,1].map(side=>{const x=side*(w.width/2-width/2);return {side,x,wx:w.x+x*c+depth*s,wz:w.z-x*s+depth*c};});
  // Window-length curtains above a bed or sideboard; full-length where clear.
  const bottom=Math.max(.06,...obstacles.filter(o=>panels.some(p=>collides(p.wx,p.wz,[o],width/2+.04))).map(o=>o.height+.07));
  const height=Math.max(.1,floor.height-.1-bottom);
  const geometry=useMemo(()=>{
    const g=new PlaneGeometry(width,height,32,12),p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),t=(y+height/2)/height;
      p.setXYZ(i,x*(1+.06*(1-t)),y,.035*Math.sin(x/width*Math.PI*10)+.008*Math.sin(t*8+x*17));
    }
    g.computeVertexNormals();return g;
  },[width,height]);
  const fabric=useMemo(()=>{const m=materials.linen.clone();m.side=DoubleSide;m.onBeforeCompile=materials.linen.onBeforeCompile;m.customProgramCacheKey=materials.linen.customProgramCacheKey;return m;},[materials.linen]);
  useEffect(()=>()=>{geometry.dispose();fabric.dispose();},[geometry,fabric]);
  // Keep new dressing clear of furniture and door openings; skip wet/service rooms.
  if(!room||!/living|bed|lounge|dining|salon/i.test(room.name)||w.width<.7||height<.6||bottom>w.sill+.35||w.sill+w.height>floor.height-.08)return null;
  const sides=panels.filter(p=>!(floor.doors||[]).some(d=>Math.hypot(d.x-p.wx,d.z-p.wz)<d.width/2+.35)).map(p=>p.side);
  if(!sides.length)return null;
  return <group position={[w.x,0,w.z]} rotation={[0,w.angle,0]} userData={{windowDrapery:true}}>
    <mesh position={[0,floor.height-.07,depth]} material={materials.metal}><boxGeometry args={[w.width+.12,.025,.025]}/></mesh>
    {sides.map(side=><mesh key={side} position={[side*(w.width/2-width/2),height/2+bottom,depth]} geometry={geometry} material={fabric} castShadow receiveShadow/>)}
  </group>;
}

export function WindowDrapery({floor}:{floor:Floor}){
  return <>{floor.windows?.map(w=><Drapery key={w.id} window={w} floor={floor}/>)}</>;
}
