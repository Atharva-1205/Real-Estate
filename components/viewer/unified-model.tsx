'use client';
import {useEffect,useMemo,useRef} from 'react';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {textureLoader} from './asset-loaders';
import {useFrame,useThree,useLoader} from '@react-three/fiber';
import {Mesh,Plane,Vector3,Material,Object3D,Group,PointLight,MeshPhysicalMaterial} from 'three';
import type {Floor,ViewingMode} from '@/types/property';
import {advanceDoor,doorKey} from '@/lib/doors.mjs';
import type {DoorMotion,DoorTargets} from './architecture';

function RoomLights({floor}:{floor:Floor}){
  const group=useRef<Group>(null);
  const last=useRef(new Vector3(Infinity,Infinity,Infinity));
  const lights=useMemo(()=>floor.rooms.map(room=>({room,distance:0})),[floor]);
  useEffect(()=>{last.current.set(Infinity,Infinity,Infinity);},[floor]);
  useFrame(({camera})=>{
    if(!group.current || last.current.distanceToSquared(camera.position)<.015)return;
    last.current.copy(camera.position);
    for(const light of lights)light.distance=Math.hypot(light.room.x-camera.position.x,light.room.z-camera.position.z);
    lights.sort((a,b)=>a.distance-b.distance);
    // Fade at the third-room boundary so replacing a distant fixture is continuous.
    const cutoff=lights[2]?.distance??Infinity;
    group.current.children.forEach((child,index)=>{
      const {room,distance}=lights[index];
      const light=child as PointLight;
      light.position.set(room.x,(floor.elevation??0)+2.45,room.z);
      light.intensity=10*Math.min(1,(cutoff-distance)/.8);
    });
  });
  return <group ref={group}>{lights.slice(0,2).map((_,i)=><pointLight key={i} intensity={0}
    distance={7} decay={2} color="#fff0dc"/>)}</group>;
}

export function UnifiedModel({url,floors,floorIndex,mode,allFloors,targets,motion,onToggle,showRoof}:{showRoof?:boolean;url:string;floors:Floor[];floorIndex:number;mode:ViewingMode;allFloors:boolean;targets:DoorTargets;motion:DoorMotion;onToggle:(key:string)=>void}){
  const {camera,gl}=useThree();
  const {scene:source}=useLoader(GLTFLoader,url,loader=>loader.setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(textureLoader(gl)));
  const scene=useMemo(()=>{
    const copy=source.clone(true);
    copy.traverse(node=>{
      node.updateMatrix();
      // R3F applies the viewer's plan-axis reflection to the root after mounting.
      node.matrixAutoUpdate=node===copy || ['doorPivot','doorPanel'].includes(node.userData.role);
    });
    return copy;
  },[source]);
  const diagnostics=useMemo(()=>new URLSearchParams(window.location.search).has('debug3d'),[]);
  const debugTime=useRef(0);
  const materials=useMemo(()=>{const list:Material[]=[];const cache=new Map<string,Material>();scene.traverse(o=>{if(o instanceof Mesh){o.userData.role??=o.parent?.userData.role;o.userData.floorIndex??=o.parent?.userData.floorIndex;o.castShadow=true;o.receiveShadow=true;const old=Array.isArray(o.material)?o.material:[o.material];const copies=old.map(m=>{const key=m.uuid+'|'+(o.userData.role==='wall'?o.userData.floorIndex:'shared');const previous=cache.get(key);if(previous)return previous;
        const c=m.clone();cache.set(key,c);
        for(const texture of [m.map,m.normalMap,m.roughnessMap])if(texture)texture.anisotropy=Math.min(4,gl.capabilities.getMaxAnisotropy());
        // Thin window panes use alpha blending and environment reflections in the browser.
        if(c instanceof MeshPhysicalMaterial && c.transmission>0){c.transmission=0;c.transparent=true;c.opacity=.14;c.depthWrite=false;}
        if(c.transparent){o.castShadow=false;c.forceSinglePass=true;}
        list.push(c);return c;});o.material=Array.isArray(o.material)?copies:copies[0];}});return list;},[scene,gl]);
  useEffect(()=>()=>materials.forEach(m=>m.dispose()),[materials]);
  useEffect(()=>{
    scene.traverse(o=>{
      const f=o.userData.floorIndex,role=o.userData.role;
      const shared=f===-1||f===undefined||role==='stair'||role==='landing';
      const shell=role==='wall'||role==='slab'||role==='floor'||role==='glass';
      o.visible=shared||f===floorIndex||(mode==='walk'?shell:allFloors);
      if(role==='roof')o.visible=mode==='walk'||!!showRoof;
      if(mode==='plan'&&f!==undefined&&f>floorIndex)o.visible=false;
      if(o instanceof Mesh){
        const ms=Array.isArray(o.material)?o.material:[o.material];
        ms.forEach(m=>{m.clippingPlanes=mode==='plan'?[new Plane(new Vector3(0,-1,0),floorIndex*2.9+1.25)]:mode==='dollhouse'&&!showRoof&&role==='wall'?[new Plane(new Vector3(0,-1,0),Math.max(0,f||0)*2.9+1.25)]:[];m.clipShadows=true;m.needsUpdate=true;});
      }
    });gl.shadowMap.needsUpdate=true;
  },[scene,mode,floorIndex,allFloors,showRoof,gl]);
  const pivots=useMemo(()=>{const list:Object3D[]=[];scene.traverse(o=>{if(o.userData.role==='doorPivot'){o.userData.closedPosition=o.position.toArray();list.push(o);}});return list;},[scene,gl]);
  useFrame((_,dt)=>{for(const o of pivots){const i=o.userData.floorIndex,d=floors[i]?.doors?.find(d=>d.id===o.userData.doorId);if(!d)continue;const key=doorKey(i,d.id),prev=motion.current[key]||0,p=advanceDoor(d,prev,!!targets[key],dt,mode==='walk'&&i===floorIndex?camera.position:null);if(p===prev && o.userData.appliedProgress===p)continue;
      o.userData.appliedProgress=p;
      motion.current[key]=p;
      // The root reflection maps Blender plan Y to legacy plan Z; use the matching hinge transform.
      o.rotation.set(0,o.userData.baseAngle-Math.PI/2*p,0);
      if(d.kind==='sliding'){o.rotation.set(0,o.userData.baseAngle,0);const base=o.userData.closedPosition;o.position.x=base[0]+Math.cos(o.userData.baseAngle)*p*d.width;o.position.z=base[2]-Math.sin(o.userData.baseAngle)*p*d.width;for(const child of o.children){if(child.userData.role==='doorPanel')child.position.x=(d.width-.07)/2;}}
      if(p!==prev)gl.shadowMap.needsUpdate=true;
    }
    debugTime.current+=dt;if(diagnostics&&debugTime.current>.20){debugTime.current=0;const centers:Record<string,number[]>={};for(const o of pivots){const panel=o.children.find(c=>c.userData.role==='doorPanel');if(panel)centers[doorKey(o.userData.floorIndex,o.userData.doorId)]=panel.getWorldPosition(new Vector3()).toArray();}gl.domElement.dataset.unifiedDoorCenters=JSON.stringify(centers);}
    if(diagnostics&&!gl.domElement.dataset.contactAo)gl.domElement.dataset.contactAo=String(materials.filter(m=>'aoMap' in m&&(m.aoMap as {channel?:number}|null)?.channel===1).length);gl.domElement.dataset.unifiedModel='true';gl.domElement.dataset.activeLevel=String(floorIndex);
  });
  return <>{mode==='walk'&&<RoomLights floor={floors[floorIndex]}/>}<primitive object={scene} scale={[1,1,-1]} onClick={(e:{object:Object3D;delta:number;stopPropagation:()=>void})=>{let o:Object3D|null=e.object;while(o&&o.userData.role!=='doorPivot')o=o.parent;if(!o||e.delta>5)return;const i=o.userData.floorIndex,d=floors[i]?.doors?.find(d=>d.id===o!.userData.doorId);if(!d)return;if(mode==='walk'&&Math.hypot(camera.position.x-d.x,camera.position.z-d.z)>2.6)return;e.stopPropagation();onToggle(doorKey(i,d.id));}}/></>;
}
