import {useEffect,useMemo,useRef} from 'react';
import {InstancedMesh,Matrix4,Quaternion,Vector3} from 'three';
import type {Floor} from '@/types/property';

// Low, neutral footprints keep the plan legible without loading another model set.
export function PlanFurniture({floor}:{floor:Floor}){
  const ref=useRef<InstancedMesh>(null);
  const items=useMemo(()=>floor.furniture.filter(f=>f.mount!=='countertop'&&!/rug|mirror|wall_|hob|chimney/.test(f.item)),[floor]);
  useEffect(()=>{
    const mesh=ref.current;if(!mesh)return;
    const matrix=new Matrix4(),rotation=new Quaternion(),axis=new Vector3(0,1,0);
    items.forEach((f,i)=>{
      rotation.setFromAxisAngle(axis,f.rotation);
      matrix.compose(new Vector3(f.x,.045,f.z),rotation,new Vector3(f.width,.05,f.length));
      mesh.setMatrixAt(i,matrix);
    });
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  },[items]);
  return <instancedMesh ref={ref} args={[undefined,undefined,items.length]}><boxGeometry/><meshBasicMaterial color="#d5cfc2"/></instancedMesh>;
}
