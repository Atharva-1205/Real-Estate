'use client';
import {useState,useMemo,useEffect} from 'react';
import {useThree} from '@react-three/fiber';
import type {Furniture} from '@/types/property';
import {useMaterials} from './materials';
import {Part} from './furniture';

export function InteractiveLamp({f}:{f:Furniture}){
  const [on,setOn]=useState(false),m=useMaterials(),{camera}=useThree();
  const shade=useMemo(()=>{const material=m.lamp.clone();material.emissiveIntensity=on?2.8:.08;return material;},[m,on]);
  useEffect(()=>()=>shade.dispose(),[shade]);
  return <group position={[f.x,(f.elevation||0)+f.height,f.z]} userData={{lampId:f.id,lampOn:on}} onClick={e=>{if(e.delta>5||Math.hypot(camera.position.x-f.x,camera.position.z-f.z)>2.6)return;e.stopPropagation();setOn(v=>!v)}}>
    <Part at={[0,.015,0]} size={[.16,.03,.16]} material="metal" shape="cylinder"/>
    <Part at={[0,.15,0]} size={[.025,.3,.025]} material="metal" shape="cylinder"/>
    <mesh position={[0,.35,0]} material={shade} castShadow><cylinderGeometry args={[.095,.14,.2,24,1,true]}/></mesh>
    {on&&<pointLight position={[0,.35,0]} intensity={2.5} distance={3.5} decay={2} color="#ffd5a1"/>}
  </group>;
}
