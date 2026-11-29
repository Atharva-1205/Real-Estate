'use client';
import {useEffect,useMemo,useRef} from 'react';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {RectAreaLightUniformsLib} from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {textureLoader} from './asset-loaders';
import {useFrame,useThree,useLoader} from '@react-three/fiber';
import {BufferGeometry,Mesh,Plane,Vector3,Object3D,Group,SpotLight,MeshPhysicalMaterial,MeshStandardMaterial,Texture,TextureLoader,SRGBColorSpace,type Material} from 'three';
import type {Floor,ViewingMode} from '@/types/property';
import {advanceDoor,doorKey} from '@/lib/doors.mjs';
import type {DoorMotion,DoorTargets} from './architecture';

function RoomLights({floor}:{floor:Floor}){
  const group=useRef<Group>(null);
  const window=useMemo(()=>[...(floor.windows??[])].sort((a,b)=>b.width*b.height-a.width*a.height)[0],[floor]);
  useMemo(()=>RectAreaLightUniformsLib.init(),[]);
  const last=useRef(new Vector3(Infinity,Infinity,Infinity));
  const lights=useMemo(()=>floor.rooms.map(room=>({room,distance:0})),[floor]);
  useEffect(()=>{last.current.set(Infinity,Infinity,Infinity);},[floor]);
  useFrame(({camera})=>{
    if(!group.current || last.current.distanceToSquared(camera.position)<.015)return;
    last.current.copy(camera.position);
    for(const light of lights)light.distance=Math.hypot(light.room.x-camera.position.x,light.room.z-camera.position.z);
    lights.sort((a,b)=>a.distance-b.distance);
    // Fade the overhead fixture at the boundary between its two nearest rooms.
    const cutoff=lights[1]?.distance??Infinity;
    group.current.children.forEach((child,index)=>{
      const {room,distance}=lights[index];
      const light=child as SpotLight;
      light.position.set(room.x,(floor.elevation??0)+2.45,room.z);
      light.target.position.set(room.x,(floor.elevation??0),room.z);
      light.target.updateMatrixWorld();
      light.intensity=5*Math.min(1,(cutoff-distance)/.8);
    });
  });
  const centerX=(floor.bounds.minX+floor.bounds.maxX)/2,centerZ=(floor.bounds.minZ+floor.bounds.maxZ)/2;
  const y=(floor.elevation??0)+(window?.sill??0)+(window?.height??0)/2;
  return <><group ref={group}>{lights.slice(0,1).map((_,i)=><spotLight key={i} intensity={0} angle={1.32} penumbra={.85}
    distance={7} decay={2} color="#fff0dc"/>)}</group>
    {window&&<rectAreaLight position={[window.x,y,window.z]} width={window.width} height={window.height}
      intensity={8} color="#fff0dc" onUpdate={light=>light.lookAt(centerX,y-.25,centerZ)}/>}</>;
}

type ModelMetadata={floorIndex?:number;role?:string};

function resolveModelMetadata(object:Object3D):ModelMetadata{
  let role:string|undefined,floorIndex:number|undefined,groupFloor:number|undefined;
  for(let current:Object3D|null=object;current;current=current.parent){
    if(role===undefined&&typeof current.userData.role==='string')role=current.userData.role;
    if(floorIndex===undefined&&typeof current.userData.floorIndex==='number')floorIndex=current.userData.floorIndex;
    if(groupFloor===undefined&&/^FLOOR_\d+$/.test(current.name))groupFloor=Number(current.name.slice(6));
  }
  return {role,floorIndex:floorIndex??groupFloor};
}

function isVisibleInMode({floorIndex:objectFloor,role}:ModelMetadata,selectedFloor:number,mode:ViewingMode,allFloors:boolean,showRoof:boolean){
  if(role==='roof')return mode==='dollhouse'&&showRoof;
  if(role==='stair'||role==='guard')return true;
  if(role==='landing'&&mode!=='plan')return true;
  if(role==='ceiling')return mode==='walk'&&objectFloor===selectedFloor;
  if(role==='site')return mode==='dollhouse'&&allFloors;
  if(role==='landscape')return mode==='walk'||(mode==='dollhouse'&&allFloors&&showRoof);
  if(objectFloor===undefined)return true;
  if(objectFloor===-1)return mode!=='walk';
  if(mode==='walk')return objectFloor===selectedFloor;
  if(mode==='dollhouse')return allFloors||objectFloor===selectedFloor;
  return objectFloor===selectedFloor;
}

// Keep only faces at the room's ceiling elevation. The slab's stairwell void
// stays open and its top and fascia never enter the interior view.
function ceilingFaces(mesh:Mesh,height:number){
  const source=mesh.geometry,position=source.getAttribute('position'),index=source.index;
  const onCeiling=new Uint8Array(position.count),point=new Vector3();
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
    if(Math.abs(point.y-height)<.002)onCeiling[i]=1;
  }
  const triangles:number[]=[];
  for(let i=0;i<(index?.count??position.count);i+=3){
    const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;
    if(onCeiling[a]&&onCeiling[b]&&onCeiling[c])triangles.push(a,b,c);
  }
  if(!triangles.length)return;
  const geometry=new BufferGeometry();
  for(const [name,attribute] of Object.entries(source.attributes))geometry.setAttribute(name,attribute);
  geometry.setIndex(triangles);
  return geometry;
}

export function UnifiedModel({url,floors,floorIndex,mode,allFloors,targets,motion,onToggle,showRoof}:{showRoof?:boolean;url:string;floors:Floor[];floorIndex:number;mode:ViewingMode;allFloors:boolean;targets:DoorTargets;motion:DoorMotion;onToggle:(key:string)=>void}){
  const {camera,gl}=useThree();
  const bounce=useLoader(TextureLoader,'/models/three-storey-house/interior-bounce.jpg');
  const {scene:source}=useLoader(GLTFLoader,url,loader=>loader.setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(textureLoader(gl)));
  const {scene,metadata,materials,ceilings,textures}=useMemo(()=>{
    bounce.colorSpace=SRGBColorSpace;
    bounce.flipY=false;
    bounce.channel=1;
    const scene=source.clone(true);
    scene.updateMatrixWorld(true);
    const meshes:Mesh[]=[],ceilings:BufferGeometry[]=[];
    const metadata=new WeakMap<Object3D,ModelMetadata>();
    scene.traverse(node=>{
      node.matrixAutoUpdate=node===scene || ['doorPivot','doorPanel'].includes(node.userData.role);
      metadata.set(node,resolveModelMetadata(node));
      if(node instanceof Mesh)meshes.push(node);
    });
    const plaster=meshes.find(m=>metadata.get(m)?.role==='slab')?.material;
    for(const mesh of meshes.slice()){
      const {role,floorIndex:level}=metadata.get(mesh)!;
      if(role!=='slab'&&role!=='roof')continue;
      const below=role==='roof'?floors.length-1:(level??0)-1;
      const floor=floors[below];
      if(!floor||!plaster)continue;
      const geometry=ceilingFaces(mesh,(floor.elevation??0)+floor.height);
      if(!geometry)continue;
      const underside=mesh.clone(false);
      underside.name=`Ceiling underside ${below}`;
      underside.geometry=geometry;
      underside.material=plaster;
      underside.userData={floorIndex:below,role:'ceiling'};
      mesh.parent!.add(underside);
      metadata.set(underside,underside.userData);
      ceilings.push(geometry);
      meshes.push(underside);
    }
    const cache=new Map<string,Material>(),textures=new Set<Texture>();
    const anisotropy=Math.min(4,gl.capabilities.getMaxAnisotropy());
    for(const mesh of meshes){
      const model=metadata.get(mesh)!;
      mesh.castShadow=true;
      mesh.receiveShadow=true;
      const originals=Array.isArray(mesh.material)?mesh.material:[mesh.material];
      const copies=originals.map(original=>{
        const key=original.uuid+'|'+(model.role==='wall'?model.floorIndex:'shared');
        let copy=cache.get(key);
        if(!copy){
          copy=original.clone() as Material;
          cache.set(key,copy);
          if(copy instanceof MeshStandardMaterial&&original.userData.indirectUV===1){
            copy.lightMap=bounce;
            copy.lightMapIntensity=.72;
          }
          for(const texture of Object.values(copy))if(texture instanceof Texture)textures.add(texture);
          if(copy instanceof MeshPhysicalMaterial&&copy.transmission>0){
            copy.opacity=1;
            copy.transparent=false;
            copy.depthWrite=false;
          }
          if(copy.transparent)copy.forceSinglePass=true;
        }
        if(copy.transparent||(copy instanceof MeshPhysicalMaterial&&copy.transmission>0))mesh.castShadow=false;
        return copy;
      });
      mesh.material=Array.isArray(mesh.material)?copies:copies[0];
    }
    for(const texture of textures)if(texture.anisotropy!==anisotropy){
      texture.anisotropy=anisotropy;
      texture.needsUpdate=true;
    }
    return {scene,metadata,materials:[...cache.values()],ceilings,textures};
  },[source,gl,floors,bounce]);
  const diagnostics=useMemo(()=>new URLSearchParams(window.location.search).has('debug3d'),[]);
  const debugTime=useRef(0);
  useEffect(()=>{
    const scale=gl.transmissionResolutionScale;
    gl.transmissionResolutionScale=matchMedia('(pointer:coarse)').matches?.5:.75;
    return ()=>{gl.transmissionResolutionScale=scale;materials.forEach(m=>m.dispose());ceilings.forEach(g=>g.dispose());};
  },[gl,materials,ceilings]);
  useEffect(()=>{
    scene.traverse(o=>{
      const model=metadata.get(o)!;
      const {floorIndex:objectFloor,role}=model;
      if(o instanceof Mesh){
        o.visible=isVisibleInMode(model,floorIndex,mode,allFloors,!!showRoof);
        const ms=Array.isArray(o.material)?o.material:[o.material];
        const cutFloor=mode==='plan'?floorIndex:objectFloor??0;
        const cut=mode==='plan'||(mode==='dollhouse'&&!showRoof&&role==='wall');
        const clipping=cut?[new Plane(new Vector3(0,-1,0),(floors[cutFloor]?.elevation??0)+1.25)]:[];
        ms.forEach(m=>{const previous=m.clippingPlanes?.[0];if(previous?.constant!==clipping[0]?.constant||m.clippingPlanes?.length!==clipping.length){m.clippingPlanes=clipping;m.clipShadows=clipping.length>0;m.needsUpdate=true;}});
      }
    });
    gl.shadowMap.needsUpdate=true;
    if(diagnostics){
      const visibility:Record<string,number>={};
      scene.traverseVisible(o=>{
        if(!(o instanceof Mesh))return;
        const model=metadata.get(o)!;
        const key=`${model.role||'detail'}/${model.floorIndex??'none'}`;
        visibility[key]=(visibility[key]||0)+1;
      });
      const data=gl.domElement.dataset;
      data.modelVisibility=JSON.stringify(visibility);
      data.contactAo=String(materials.filter(m=>'aoMap' in m&&(m.aoMap as Texture|null)?.channel===1).length);
      data.modelMaterials=String(materials.length);
      data.modelTextures=String(textures.size);
      data.compressedMipBytes=String([...textures].reduce((sum,t)=>sum+(t.mipmaps??[]).reduce((n,m)=>n+('data' in m?m.data.byteLength:0),0),0));
      data.transmissiveMaterials=String(materials.filter(m=>m instanceof MeshPhysicalMaterial&&m.transmission>0).length);
      const maps:Record<string,Set<string>>={};
      for(const material of materials)for(const [slot,texture] of Object.entries(material)){
        if(texture instanceof Texture)(maps[slot]??=new Set()).add(texture.colorSpace||'non-color');
      }
      data.textureSpaces=JSON.stringify(Object.fromEntries(Object.entries(maps).map(([slot,spaces])=>[slot,[...spaces]])));
      data.anisotropy=String(Math.max(...[...textures].map(texture=>texture.anisotropy)));
      data.unifiedModel='true';
      data.activeLevel=String(floorIndex);
    }
  },[scene,metadata,mode,floors,floorIndex,allFloors,showRoof,gl,materials,textures,diagnostics]);
  const pivots=useMemo(()=>{
    const list:{o:Object3D;i:number;d:NonNullable<Floor['doors']>[number];key:string;panel:Object3D|undefined}[]=[];
    scene.traverse(o=>{
      if(o.userData.role!=='doorPivot')return;
      const i=metadata.get(o)?.floorIndex,d=floors[i??-1]?.doors?.find(d=>d.id===o.userData.doorId);
      if(i===undefined||!d)return;
      o.userData.closedPosition=o.position.toArray();
      list.push({o,i,d,key:doorKey(i,d.id),panel:o.children.find(c=>c.userData.role==='doorPanel')});
    });
    return list;
  },[scene,metadata,floors]);
  useFrame((_,dt)=>{for(const {o,i,d,key} of pivots){const prev=motion.current[key]||0,p=advanceDoor(d,prev,!!targets[key],dt,mode==='walk'&&i===floorIndex?camera.position:null);if(p===prev && o.userData.appliedProgress===p)continue;
      o.userData.appliedProgress=p;
      motion.current[key]=p;
      // The root reflection maps Blender plan Y to legacy plan Z; use the matching hinge transform.
      o.rotation.set(0,o.userData.baseAngle-Math.PI/2*p,0);
      if(d.kind==='sliding'){o.rotation.set(0,o.userData.baseAngle,0);const base=o.userData.closedPosition;o.position.x=base[0]+Math.cos(o.userData.baseAngle)*p*d.width;o.position.z=base[2]-Math.sin(o.userData.baseAngle)*p*d.width;for(const child of o.children){if(child.userData.role==='doorPanel')child.position.x=(d.width-.07)/2;}}
      if(p!==prev)gl.shadowMap.needsUpdate=true;
    }
    if(!diagnostics)return;
    debugTime.current+=dt;if(debugTime.current>.20){debugTime.current=0;const centers:Record<string,number[]>={};for(const {panel,key} of pivots){if(panel)centers[key]=panel.getWorldPosition(new Vector3()).toArray();}gl.domElement.dataset.unifiedDoorCenters=JSON.stringify(centers);}
  });
  return <>{mode==='walk'&&<RoomLights floor={floors[floorIndex]}/>}<primitive object={scene} scale={[1,1,-1]} onClick={(e:{object:Object3D;delta:number;stopPropagation:()=>void})=>{
    if(!e.object.visible||e.delta>5)return;
    let pivot:Object3D|null=e.object;
    while(pivot&&pivot.userData.role!=='doorPivot')pivot=pivot.parent;
    const door=pivots.find(entry=>entry.o===pivot);
    if(!door)return;
    if(mode==='walk'&&Math.hypot(camera.position.x-door.d.x,camera.position.z-door.d.z)>2.6)return;
    e.stopPropagation();
    onToggle(door.key);
  }}/></>;
}
