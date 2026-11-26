'use client';
import {createContext,useContext,useEffect,useMemo} from 'react';
import {useLoader,useThree} from '@react-three/fiber';
import {KTX2Loader} from 'three/examples/jsm/loaders/KTX2Loader.js';
import {MeshStandardMaterial,MeshPhysicalMaterial,MeshBasicMaterial,RepeatWrapping,SRGBColorSpace,NoColorSpace,TextureLoader,LinearFilter,Vector2,Plane,Vector3,type Material} from 'three';
import manifest from '@/public/visualization/texture-credits.json';
import type {Floor,ViewingMode} from '@/types/property';
import {architecturalShading,lightingUrl} from './baked-lighting';

const entries=Object.entries(manifest.materials);
const urls=entries.flatMap(([,v])=>[v.maps.albedo,v.maps.normal,v.maps.orm]);
function usePalette(floor:Floor,category:string,elevation:number,mode:ViewingMode){
  const {gl}=useThree();
  const textures=useLoader(KTX2Loader,urls,loader=>{loader.setTranscoderPath('/visualization/basis/').setWorkerLimit(2).detectSupport(gl);});
  const bake=useLoader(TextureLoader,lightingUrl(floor));
  return useMemo(()=>{
    bake.colorSpace=NoColorSpace;bake.flipY=false;bake.generateMipmaps=false;bake.minFilter=LinearFilter;bake.needsUpdate=true;
    const mapped=(key:keyof typeof manifest.materials,color='#ffffff')=>{
      const index=entries.findIndex(([k])=>k===key)*3,[map,normalMap,orm]=textures.slice(index,index+3);
      for(const t of [map,normalMap,orm]){t.wrapS=t.wrapT=RepeatWrapping;t.anisotropy=Math.min(8,gl.capabilities.getMaxAnisotropy());}
      map.colorSpace=SRGBColorSpace;normalMap.colorSpace=orm.colorSpace=NoColorSpace;
      const material=new MeshStandardMaterial({color,map,normalMap,roughnessMap:orm,aoMap:orm,metalnessMap:orm,metalness:1,roughness:1,normalScale:new Vector2(key==='plaster'?.12:.45,key==='plaster'?.12:.45),envMapIntensity:.45});
      material.userData.paintedPlaster=key==='plaster';
      material.userData.softTextile=key==='fabric';
      return architecturalShading(material,{floor,bake,elevation,scale:manifest.materials[key].scaleMeters});
    };
    const mat=(color:string,roughness=.65,metalness=0)=>architecturalShading(new MeshStandardMaterial({color,roughness,metalness,envMapIntensity:.45}),{floor,bake,elevation});
    const materials={
      plaster:mapped('plaster'),trim:mat('#f4f0e5',.55),wood:mapped('oak'),
      floorWood:mapped('wood'),stone:mapped('stone'),tile:mapped('tile'),bath:mapped('bath'),outdoor:mapped('wood','#a9a092'),lawn:mapped('outdoor','#8daa72'),
      fabric:mapped('fabric',category==='Farmhouses'?'#c5c2a2':'#e7dfd1'),leather:mapped('leather'),
      cushion:mapped('fabric','#8d9b80'),linen:mapped('fabric','#fff8ea'),dark:mat('#303b36',.5),metal:mat(category==='Villas'?'#ad9665':'#a0a5a3',.24,.95),ceramic:mat('#f1f0e8',.19),black:mat('#161a19',.27,.2),leaf:mat('#5c7650',.85),soil:mat('#554135',1),terracotta:mat('#b38d73',.9),
      // Thin panes use a single transparent surface: no opaque tint or refraction render target on mobile.
      glass:new MeshPhysicalMaterial({color:'#ffffff',transparent:true,opacity:.13,roughness:.055,metalness:0,ior:1.5,reflectivity:.65,envMapIntensity:1.1,depthWrite:false}),
      mirror:mat('#e5edea',.055,1),screen:new MeshStandardMaterial({color:'#293d42',roughness:.18,emissive:'#1c292e',emissiveIntensity:.2}),
      lamp:new MeshStandardMaterial({color:'#fff2db',roughness:.65,emissive:'#ffd6a0',emissiveIntensity:2}),
      shadow:new MeshBasicMaterial({color:'#453e33',transparent:true,opacity:0,depthWrite:false}),
    };
    return materials;
  },[textures,bake,gl,floor,category,elevation,mode]);
}
export type InteriorMaterials=ReturnType<typeof usePalette>;
const MaterialContext=createContext<InteriorMaterials|null>(null);
const ModelMaterialContext=createContext<Map<MeshStandardMaterial,MeshStandardMaterial>|null>(null);
export function MaterialProvider({category,floor,elevation=0,mode,children}:{category:string;floor:Floor;elevation?:number;mode:ViewingMode;children:React.ReactNode}){
  const materials=usePalette(floor,category,elevation,mode);
  const modelMaterials=useMemo(()=>new Map<MeshStandardMaterial,MeshStandardMaterial>(),[floor,elevation]);
  useEffect(()=>()=>Object.values(materials).forEach(value=>value.dispose()),[materials]);
  useEffect(()=>()=>modelMaterials.forEach(value=>value.dispose()),[modelMaterials]);
  return <ModelMaterialContext.Provider value={modelMaterials}><MaterialContext.Provider value={materials}>{children}</MaterialContext.Provider></ModelMaterialContext.Provider>;
}
export function CutawayMaterials({height,children}:{height:number;children:React.ReactNode}){
  const original=useMaterials();
  const clipped=useMemo(()=>Object.fromEntries(Object.entries(original).map(([key,value])=>{
    const material=value.clone();material.onBeforeCompile=value.onBeforeCompile;material.customProgramCacheKey=value.customProgramCacheKey;
    material.clippingPlanes=[new Plane(new Vector3(0,-1,0),height)];material.clipShadows=true;return [key,material];
  })) as InteriorMaterials,[original,height]);
  useEffect(()=>()=>Object.values(clipped).forEach((value:Material)=>value.dispose()),[clipped]);
  return <MaterialContext.Provider value={clipped}>{children}</MaterialContext.Provider>;
}
export function useMaterials(){const value=useContext(MaterialContext);if(!value)throw Error('Interior materials unavailable');return value;}
export function useModelMaterials(){const value=useContext(ModelMaterialContext);if(!value)throw Error('Model materials unavailable');return value;}
