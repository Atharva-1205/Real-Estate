'use client';
import {useMemo} from 'react';
import {useLoader,useThree} from '@react-three/fiber';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {Mesh,MeshStandardMaterial,TextureLoader,NoColorSpace} from 'three';
import type {Furniture,Floor} from '@/types/property';
import models from '@/public/visualization/model-credits.json';
import {textureLoader} from './asset-loaders';
import {architecturalShading,lightingUrl} from './baked-lighting';
import {useModelMaterials} from './materials';

export function furnitureAsset(f:Furniture):keyof typeof models.models|null{
  if(/sofa/.test(f.item)&&f.width>1.3)return 'sofa';
  if(/chair|seat/.test(f.item))return f.width>.75?'armchair':'dining-chair';
  if(f.item==='table_coffee')return 'coffee-table';
  if(/cabinet|storage/.test(f.item)&&f.height<.85&&f.width>1.3)return 'sideboard';
  if(/plant/.test(f.item)&&f.height<.65)return 'plant';
  return null;
}
export function ModelFurniture({f,floor,elevation=0}:{f:Furniture;floor:Floor;elevation?:number}){
  const key=furnitureAsset(f)!,asset=models.models[key],{gl}=useThree();
  const gltf=useLoader(GLTFLoader,asset.url,loader=>loader.setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(textureLoader(gl)));
  const bake=useLoader(TextureLoader,lightingUrl(floor));
  const materials=useModelMaterials();
  const object=useMemo(()=>{
    bake.flipY=false;bake.colorSpace=NoColorSpace;bake.needsUpdate=true;
    const copy=gltf.scene.clone(true);
    copy.traverse(node=>{if(!(node instanceof Mesh))return;node.castShadow=node.receiveShadow=true;
      const adapt=(m:MeshStandardMaterial)=>{let next=materials.get(m);if(!next){next=m.clone();next.envMapIntensity=.6;if(/fabric_champagne/.test(m.name)){next.color.setRGB(.52,.43,.32);next.normalScale.multiplyScalar(.2);}architecturalShading(next,{floor,bake,elevation});materials.set(m,next);}return next;};
      node.material=Array.isArray(node.material)?node.material.map(adapt):adapt(node.material);
    });
    return copy;
  },[gltf,floor,bake,elevation,materials]);
  const [w,h,d]=asset.bounds.size,turn=f.source==='plan'&&!/cabinet/.test(f.item)?Math.PI:0;
  return <group position={[f.x,f.elevation||0,f.z]} rotation={[0,f.rotation+turn,0]} scale={[f.width/w,f.height/h,f.length/d]}><primitive object={object} dispose={null}/></group>;
}
