'use client';
import {memo,useLayoutEffect,useRef} from 'react';
import {Group,InstancedMesh,Matrix4,Mesh,type Material} from 'three';
import type {Floor} from '@/types/property';
import {Furnishing} from './furniture';
import {useMaterials} from './materials';

// Furniture stays in local floor coordinates. Repeated geometry/material pairs
// share one draw call; interactive door panels remain separate animated objects.
export const StaticInteriors=memo(function StaticInteriors({floor}:{floor:Floor}){
  const source=useRef<Group>(null),batches=useRef<Group>(null),materials=useMaterials();
  useLayoutEffect(()=>{
    if(!source.current||!batches.current)return;
    const target=batches.current,originals:Mesh[]=[],groups=new Map<string,Mesh[]>();
    source.current.updateWorldMatrix(true,true);target.updateWorldMatrix(true,false);
    const inverse=new Matrix4().copy(target.matrixWorld).invert();
    source.current.traverse(object=>{
      if(!(object instanceof Mesh)||Array.isArray(object.material)||(object.material as Material).transparent)return;
      const key=`${object.geometry.uuid}:${object.material.uuid}:${object.castShadow}`;
      const meshes=groups.get(key)||[];meshes.push(object);groups.set(key,meshes);
    });
    const instances:InstancedMesh[]=[];
    for(const meshes of groups.values()){
      const first=meshes[0],batch=new InstancedMesh(first.geometry,first.material,meshes.length);
      batch.castShadow=first.castShadow;batch.receiveShadow=true;
      meshes.forEach((mesh,i)=>{batch.setMatrixAt(i,new Matrix4().multiplyMatrices(inverse,mesh.matrixWorld));mesh.visible=false;originals.push(mesh);});
      batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();target.add(batch);instances.push(batch);
    }
    return()=>{originals.forEach(mesh=>mesh.visible=true);instances.forEach(mesh=>{target.remove(mesh);mesh.dispose();});};
  },[floor,materials]);
  return <><group ref={source}>{floor.furniture.map((f,i)=><Furnishing key={f.id||i} f={f} windows={floor.windows}/>)}</group><group ref={batches}/></>;
});
