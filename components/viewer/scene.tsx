'use client';
import {useEffect,useRef,useMemo,useState} from 'react';
import {useFrame,useThree,useLoader} from '@react-three/fiber';
import {OrbitControls,OrthographicCamera,PerspectiveCamera,PerformanceMonitor,Environment} from '@react-three/drei';
import {Vector2,Vector3,Raycaster,CanvasTexture,AgXToneMapping,SRGBColorSpace,PCFSoftShadowMap,TextureLoader,EquirectangularReflectionMapping,Object3D,type Sprite} from 'three';
import type {Floor,Room,ViewingMode,Property} from '@/types/property';
import {safeRoomPosition} from '@/lib/collision.mjs';
import {doorColliders} from '@/lib/doors.mjs';
import {FirstPersonControls,fixedObstacles,type Movement} from './first-person-controls';
import {UnifiedModel} from './unified-model';
import {MaterialProvider,useMaterials} from './materials';
import {WindowDrapery} from './window-drapery';
import textureManifest from '@/public/visualization/texture-credits.json';
import {Architecture,type DoorMotion,type DoorTargets} from './architecture';
export type {Movement} from './first-person-controls';

function RoomMarker({room,onSelect,y}:{room:Room;onSelect:()=>void;y:number}){
  const ref=useRef<Sprite>(null),position=useMemo(()=>new Vector3(room.x,y,room.z),[room.x,room.z,y]);
  const texture=useMemo(()=>{const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')!;ctx.font='44px Arial';canvas.width=Math.ceil(ctx.measureText(room.name).width)+64;canvas.height=96;ctx.fillStyle='#faf8f2';ctx.fillRect(0,0,canvas.width,96);ctx.strokeStyle='#b8b1a4';ctx.lineWidth=3;ctx.strokeRect(2,2,canvas.width-4,92);ctx.fillStyle='#393c35';ctx.font='44px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(room.name,canvas.width/2,48);return new CanvasTexture(canvas);},[room.name]);
  useFrame(({camera,viewport,size})=>{const height=32*viewport.getCurrentViewport(camera,position,size).height/size.height;ref.current?.scale.set(height*texture.image.width/96,height,1);});
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <sprite ref={ref} position={position} onClick={e=>{if(e.delta>5)return;e.stopPropagation();onSelect();}}><spriteMaterial map={texture} depthTest={false} depthWrite={false} toneMapped={false}/></sprite>;
}

function CameraRig({floor,floorIndex,mode,room,reset,movement,defaultPosition,motion,onNearby,onToggle,stackHeight,exploring,onReady,floors,onLevel}:{floors?:Floor[];onLevel?:(i:number)=>void;exploring:boolean;onReady:()=>void;floor:Floor;floorIndex:number;mode:ViewingMode;room:Room|null;reset:number;movement:React.RefObject<Movement>;defaultPosition:[number,number,number];stackHeight:number;motion:DoorMotion;onNearby:(key:string|null)=>void;onToggle:(key:string)=>void}){
  const{camera}=useThree();const frames=useRef(0);const lastNavigation=useRef<string>('');const b=floor.bounds,cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2,span=Math.max(b.maxX-b.minX,b.maxZ-b.minZ);
  useEffect(()=>{
    frames.current=0;camera.up.set(0,1,0);const nav=`${camera.uuid}-${mode}-${room?.id}-${reset}`;if(floor.unified&&mode==='walk'&&lastNavigation.current===nav)return;lastNavigation.current=nav;
    if(mode==='walk'){
      const r=room||floor.rooms[0],obstacles=[...fixedObstacles(floor),...doorColliders(floor.doors||[],motion.current,floorIndex)];
      const safe=safeRoomPosition(r,floor,obstacles);
      if(!safe)return;
      camera.position.set(safe.x,1.65+(floor.elevation||0),safe.z);
      const furnishing=floor.furniture.find(f=>f.roomId===r?.id&&/sofa|bed|counter/.test(f.item));
      const lookX=r?.viewTarget?.x??furnishing?.x??safe.x+1,lookZ=r?.viewTarget?.z??furnishing?.z??safe.z-1;
      camera.lookAt(lookX,(floor.elevation||0)+(r?.viewTarget?.height??(1.65-Math.hypot(lookX-safe.x,lookZ-safe.z)*.32)),lookZ);
    }else if(mode==='plan'){
      camera.position.set(cx,span*2+(floor.elevation||0),cz+.001);camera.lookAt(cx,floor.elevation||0,cz);
    }else{
      const targetY=stackHeight>floor.height?stackHeight/2:(floor.elevation||0)+.5,factor=Math.max(span,stackHeight*1.25)/18;camera.position.set(cx+defaultPosition[0]*factor,targetY+defaultPosition[1]*factor*1.55,cz+defaultPosition[2]*factor);camera.lookAt(cx,targetY,cz);
    }
    camera.updateProjectionMatrix();
  },[camera,floor,floorIndex,mode,room,reset,cx,cz,span,defaultPosition,motion,stackHeight]);
  useFrame(()=>{if(++frames.current===3)onReady();});
  if(mode==='walk')return <FirstPersonControls floors={floors} onLevel={onLevel} exploring={exploring} floor={floor} floorIndex={floorIndex} movement={movement} motion={motion} onNearby={onNearby} onToggle={onToggle}/>;
  return <OrbitControls key={`${mode}-${reset}-${floor.name}`} target={[cx,mode==='dollhouse'&&stackHeight>floor.height?stackHeight/2:(floor.elevation||0)+.5,cz]} makeDefault enableRotate={mode!=='plan'} minDistance={2} maxDistance={span*4} maxPolarAngle={Math.PI/2.05} minZoom={3} maxZoom={120} enableDamping dampingFactor={.10}/>;
}

function Lighting({floor,mobile,walk}:{floor:Floor;mobile:boolean;walk:boolean}){
  const {gl}=useThree();
  useEffect(()=>{gl.toneMapping=AgXToneMapping;gl.outputColorSpace=SRGBColorSpace;gl.toneMappingExposure=floor.unified?(walk?2**.35:1.10):1;gl.localClippingEnabled=true;gl.shadowMap.type=PCFSoftShadowMap;},[gl,floor.unified,walk]);
  useEffect(()=>{gl.shadowMap.autoUpdate=false;gl.shadowMap.needsUpdate=true;return()=>{gl.shadowMap.autoUpdate=true;};},[gl,floor,walk,mobile]);
  const b=floor.bounds,cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2,span=Math.max(b.maxX-b.minX,b.maxZ-b.minZ);
  const window=[...(floor.windows||[])].sort((a,b)=>b.width*b.height-a.width*a.height)[0],sun=new Vector3(window?window.x-cx:8,0,window?window.z-cz:-10).normalize().multiplyScalar(18);
  // Match the Blender sun orientation after the viewer's plan-axis reflection.
  if(floor.unified)sun.set(-.543,.8214,-.1745).multiplyScalar(18);
  const target=useMemo(()=>{const object=new Object3D();object.position.set(cx,0,cz);return object;},[cx,cz]);
  const interior=walk&&floor.unified;
  return <><Environment files={textureManifest.environment.hdr} environmentIntensity={walk?(floor.unified?.72:.35):.65}/>{walk&&<GardenBackdrop premium={!!floor.unified}/>}
    <ambientLight color={interior?'#ffe2c3':'white'} intensity={interior?.39:walk?.025:.18}/>
    <primitive object={target}/><directionalLight position={[cx+sun.x,floor.unified?sun.y:9,cz+sun.z]} target={target} intensity={interior?2:walk?3.2:2} color="#fff0d8" castShadow shadow-mapSize={[mobile?1024:2048,mobile?1024:2048]} shadow-camera-left={-span*.7} shadow-camera-right={span*.7} shadow-camera-top={span*.7} shadow-camera-bottom={-span*.7} shadow-camera-near={.1} shadow-camera-far={80} shadow-bias={-.00015} shadow-normalBias={.015} shadow-radius={3}/></>;
}

function GardenBackdrop({premium}:{premium:boolean}){
  const texture=useLoader(TextureLoader,premium?'/models/three-storey-house/garden-4k.jpg':textureManifest.environment.background);
  useMemo(()=>{texture.mapping=EquirectangularReflectionMapping;texture.colorSpace=SRGBColorSpace;},[texture]);
  return <primitive object={texture} attach="background"/>;
}

function CeilingFixtures({floor}:{floor:Floor}){
  const m=useMaterials();
  return <group>{floor.rooms.map(room=><group key={room.id} position={[room.x,floor.height-.045,room.z]}><mesh material={m.trim}><cylinderGeometry args={[.22,.22,.055,24]}/></mesh><mesh position={[0,-.031,0]} rotation={[Math.PI/2,0,0]} material={m.lamp}><circleGeometry args={[.17,24]}/></mesh></group>)}</group>;
}

function Diagnostics({motion,targets}:{motion:DoorMotion;targets:DoorTargets}){
  const{camera,gl,scene}=useThree();const tick=useRef(0);const[enabled]=useState(()=>new URLSearchParams(window.location.search).has('debug3d'));
  useFrame((_,dt)=>{if(!enabled)return;tick.current+=dt;if(tick.current<.15)return;tick.current=0;const canvas=gl.domElement;canvas.dataset.camera=JSON.stringify(camera.position.toArray());canvas.dataset.quaternion=JSON.stringify(camera.quaternion.toArray());canvas.dataset.doorProgress=JSON.stringify(motion.current);canvas.dataset.doorTargets=JSON.stringify(targets);canvas.dataset.drawCalls=String(gl.info.render.calls);canvas.dataset.triangles=String(gl.info.render.triangles);
    canvas.dataset.environment=String(!!scene.environment);canvas.dataset.background=scene.background&&'isTexture' in scene.background?'Texture':'Color';
    canvas.dataset.exposure=String(gl.toneMappingExposure);canvas.dataset.outputSpace=gl.outputColorSpace;
    if('fov' in camera)canvas.dataset.verticalFov=String(camera.fov);
    // The unified GLB records its mesh visibility when the selected view changes.
    if(canvas.dataset.unifiedModel==='true')return;
    let ceilings=0,wallHeight=0;scene.traverse(object=>{if(object.userData.isCeiling)ceilings++;if(object.userData.wallHeight)wallHeight=Math.max(wallHeight,object.userData.wallHeight);});canvas.dataset.ceilings=String(ceilings);canvas.dataset.wallHeight=String(wallHeight);
    const lamps:{id:string;on:boolean;x:number;y:number;distance:number}[]=[];
    scene.traverse(object=>{if(!object.userData.lampId)return;const world=object.localToWorld(new Vector3(0,.35,0)),distance=camera.position.distanceTo(world),point=world.clone().project(camera);if(Math.abs(point.x)<=1&&Math.abs(point.y)<=1&&point.z<1)lamps.push({id:object.userData.lampId,on:object.userData.lampOn,x:(point.x+1)/2,y:(1-point.y)/2,distance});});canvas.dataset.lamps=JSON.stringify(lamps);
    const clickable:{key:string;x:number;y:number}[]=[],ray=new Raycaster();
    scene.traverse(object=>{if(!object.userData.doorKey)return;const point=object.localToWorld(new Vector3(0,1,0)).project(camera);if(Math.abs(point.x)>1||Math.abs(point.y)>1||point.z>1)return;ray.setFromCamera(new Vector2(point.x,point.y),camera);const hit=ray.intersectObjects(scene.children,true)[0];let ancestor=hit?.object;while(ancestor&&!ancestor.userData.doorKey)ancestor=ancestor.parent!;if(ancestor?.userData.doorKey===object.userData.doorKey)clickable.push({key:object.userData.doorKey,x:(point.x+1)/2,y:(1-point.y)/2});});canvas.dataset.clickableDoors=JSON.stringify(clickable);
  });
  return null;
}

function PremiumResolution({mobile,onResolution}:{mobile:boolean;onResolution:(ratio:number)=>void}){
  const sample=useRef({seconds:0,frames:0,stable:0});
  useFrame(({viewport},delta)=>{
    const window=sample.current;
    if(document.hidden || delta>1){window.seconds=window.frames=window.stable=0;return;}
    window.seconds+=delta;
    window.frames++;
    if(window.seconds<.8)return;
    const fps=window.frames/window.seconds;
    window.stable=fps>=58?window.stable+window.seconds:0;
    window.seconds=window.frames=0;
    const current=viewport.dpr;
    if(fps<52){
      onResolution(Math.max(.6,Math.floor(current*Math.sqrt(fps/60)*20)/20));
    }else if(window.stable>4){
      onResolution(Math.min(current+.05,globalThis.devicePixelRatio,mobile?1.15:1.5));
      window.stable=0;
    }
  });
  return null;
}

export function Scene({showRoomMarkers,onResolution,floor,floors,floorIndex,allFloors,mode,room,reset,onRoom,movement,modelUrl,defaultPosition,category,targets,motion,onToggle,onNearby,exploring,onReady,onLevel,showRoof}:{showRoomMarkers:boolean;onResolution:(ratio:number)=>void;showRoof?:boolean;onLevel?:(i:number)=>void;exploring:boolean;onReady:()=>void;floor:Floor;floors:Floor[];floorIndex:number;allFloors:boolean;mode:ViewingMode;room:Room|null;reset:number;onRoom:(r:Room)=>void;movement:React.RefObject<Movement>;modelUrl?:string;defaultPosition:[number,number,number];category:Property['category'];targets:DoorTargets;motion:DoorMotion;onToggle:(key:string)=>void;onNearby:(key:string|null)=>void}){
  const{size,setDpr}=useThree();const[mobile]=useState(()=>matchMedia('(pointer:coarse)').matches||((navigator as Navigator & {deviceMemory?:number}).deviceMemory??8)<=4);const span=Math.max(floor.bounds.maxX-floor.bounds.minX,floor.bounds.maxZ-floor.bounds.minZ);let elevation=0;
  return <>{mode!=='walk'&&<color attach="background" args={['#e5e6dc']}/>}<Lighting floor={floor} mobile={mobile} walk={mode==='walk'}/>{modelUrl?<PremiumResolution mobile={mobile} onResolution={onResolution}/>:<PerformanceMonitor bounds={()=>[42,58]} onChange={({factor})=>setDpr(Math.min(window.devicePixelRatio,.75+factor*(mobile?.35:.75)))} flipflops={3} onFallback={()=>setDpr(.75)}/>}{mode==='plan'?<OrthographicCamera makeDefault zoom={Math.min(size.width,size.height)/(span+3)} near={.1} far={1000}/>:<PerspectiveCamera makeDefault fov={mode==='walk'?60:45} near={.05} far={1000}/>}<CameraRig floors={floors} onLevel={onLevel} exploring={exploring} onReady={onReady} floor={floor} floorIndex={floorIndex} mode={mode} room={room} reset={reset} movement={movement} defaultPosition={defaultPosition} stackHeight={allFloors&&mode==='dollhouse'?modelUrl?8.7:floors.reduce((total,f)=>total+f.height+1,0)-1:floor.height} motion={motion} onNearby={onNearby} onToggle={onToggle}/>{modelUrl?<><UnifiedModel showRoof={showRoof} url={modelUrl} floors={floors} floorIndex={floorIndex} mode={mode} allFloors={allFloors} targets={targets} motion={motion} onToggle={onToggle}/>{showRoomMarkers&&mode!=='walk'&&floor.rooms.map(r=><RoomMarker key={r.id} room={r} y={(floor.elevation||0)+(mode==='plan'?.5:1.45)} onSelect={()=>onRoom(r)}/>)}</>:allFloors&&mode==='dollhouse'?floors.map((f,i)=>{const y=elevation;elevation+=f.height+1;return <MaterialProvider key={i} category={category} floor={f} mode={mode} elevation={y}><group position={[0,y,0]}><Architecture floor={f} floorIndex={i} mode={mode} targets={targets} motion={motion} onToggle={onToggle} elevation={y}/></group></MaterialProvider>;}):<MaterialProvider category={category} floor={floor} mode={mode}><Architecture floor={floor} floorIndex={floorIndex} mode={mode} targets={targets} motion={motion} onToggle={onToggle}/>{mode==='walk'?<><CeilingFixtures floor={floor}/><WindowDrapery floor={floor}/></>:showRoomMarkers&&floor.rooms.map(r=><RoomMarker key={r.id} room={r} y={mode==='plan'?.5:1.45} onSelect={()=>onRoom(r)}/>)}</MaterialProvider>}<Diagnostics motion={motion} targets={targets}/></>;
}

