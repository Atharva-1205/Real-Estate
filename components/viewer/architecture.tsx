'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {useFrame,useThree,type ThreeEvent} from '@react-three/fiber';
import {BufferGeometry,Float32BufferAttribute,Group,InstancedMesh,Matrix4,Quaternion,Vector3} from 'three';
import type {Door,Floor,FloorSurface,ViewingMode,WindowOpening} from '@/types/property';
import {advanceDoor,doorKey} from '@/lib/doors.mjs';
import {useMaterials,CutawayMaterials} from './materials';
import {Part} from './furniture';
import {StaticInteriors} from './static-interiors';
import {PlanFurniture} from './plan-furniture';

export type DoorMotion=React.RefObject<Record<string,number>>;
export type DoorTargets=Record<string,boolean>;

function WallInstances({floor,mode,skirting=false}:{floor:Floor;mode:ViewingMode;skirting?:boolean}){
  const ref=useRef<InstancedMesh>(null);const materials=useMaterials(),{gl}=useThree();
  const walls=useMemo(()=>floor.walls.filter(w=>!skirting||w.y-w.height/2<.05).filter(w=>mode!=='plan'||w.y-w.height/2<.1).filter(w=>mode!=='dollhouse'||w.y-w.height/2<1.25),[floor,mode,skirting]);
  useEffect(()=>{const mesh=ref.current;if(!mesh)return;const matrix=new Matrix4(),q=new Quaternion(),axis=new Vector3(0,1,0);walls.forEach((w,i)=>{
    const bottom=w.y-w.height/2,height=mode==='dollhouse'?Math.min(w.height,1.25-bottom):w.height;
    q.setFromAxisAngle(axis,w.angle);matrix.compose(new Vector3(w.x,skirting?.06:mode==='plan'?.11:bottom+height/2,w.z),q,new Vector3(w.length,skirting?.12:mode==='plan'?.22:height,w.thickness+(skirting?.018:0)));mesh.setMatrixAt(i,matrix);
  });mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();gl.shadowMap.needsUpdate=true;},[walls,mode,skirting,gl]);
  return <instancedMesh ref={ref} args={[undefined,undefined,walls.length]} userData={{wallHeight:skirting?0:mode==='walk'?floor.height:mode==='dollhouse'?1.25:.22}} material={skirting?materials.trim:mode==='plan'?materials.dark:materials.plaster} castShadow receiveShadow><boxGeometry args={[1,1,1]}/></instancedMesh>;
}

function SurfaceMesh({surfaces,finish,y=0,ceiling=false,plan=false}:{plan?:boolean;surfaces:FloorSurface[];finish:FloorSurface['finish'];y?:number;ceiling?:boolean}){
  const m=useMaterials();
  const geometry=useMemo(()=>{
    const positions:number[]=[],uv:number[]=[],normals:number[]=[];
    for(const s of surfaces){
      const x=s.x-s.width/2,z=s.z-s.length/2;
      const points=ceiling?[[x,z],[x+s.width,z],[x+s.width,z+s.length],[x,z],[x+s.width,z+s.length],[x,z+s.length]]:[[x,z],[x,z+s.length],[x+s.width,z+s.length],[x,z],[x+s.width,z+s.length],[x+s.width,z]];
      for(const [px,pz] of points){positions.push(px,y,pz);uv.push(px/(finish==='wood'?2.4:.8),pz/(finish==='wood'?1:.8));normals.push(0,ceiling?-1:1,0);}
    }
    const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(positions,3));g.setAttribute('uv',new Float32BufferAttribute(uv,2));g.setAttribute('normal',new Float32BufferAttribute(normals,3));return g;
  },[surfaces,finish,y,ceiling]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <mesh geometry={geometry} userData={{isCeiling:ceiling}} material={plan?m.trim:ceiling?m.plaster:finish==='wood'?m.floorWood:m[finish]} receiveShadow castShadow={ceiling}/>;
}

function FinishedFloors({floor,mode}:{floor:Floor;mode:ViewingMode}){
  const surfaces=useMemo(()=>floor.surfaces?.length?floor.surfaces:[{x:(floor.bounds.minX+floor.bounds.maxX)/2,z:(floor.bounds.minZ+floor.bounds.maxZ)/2,width:floor.bounds.maxX-floor.bounds.minX,length:floor.bounds.maxZ-floor.bounds.minZ,finish:'stone' as const,roomId:''}],[floor]);
  const groups=useMemo(()=>Object.fromEntries(['wood','stone','tile','bath','outdoor'].map(f=>[f,surfaces.filter(s=>s.finish===f)])),[surfaces]);
  return <>{Object.entries(groups).map(([finish,list])=>list.length?<SurfaceMesh key={finish} finish={finish as FloorSurface['finish']} surfaces={list} plan={mode==='plan'} y={.008}/>:null)}{mode==='walk'&&<SurfaceMesh surfaces={surfaces} finish="stone" ceiling y={floor.height-.015}/>}</>;
}

function WindowFrame({window:w}:{window:WindowOpening}){
  return <group position={[w.x,w.sill,w.z]} rotation={[0,w.angle,0]}>{[-1,1].map(side=><Part key={side} at={[side*(w.width/2-.025),w.height/2,0]} size={[.05,w.height,w.thickness+.03]} material="dark"/>)}{[0,w.height].map(y=><Part key={y} at={[0,y,0]} size={[w.width,.05,w.thickness+.03]} material="dark"/>)}<Part at={[0,w.height/2,0]} size={[.035,w.height,.05]} material="dark"/><Part at={[0,w.height/2,0]} size={[w.width-.09,w.height-.07,.012]} material="glass" cast={false}/><Part at={[0,-.025,0]} size={[w.width+.08,.04,w.thickness+.12]} material="stone"/></group>;
}

function DoorObject({door:d,floorIndex,mode,targets,motion,onToggle,interactive=true}:{door:Door;floorIndex:number;mode:ViewingMode;targets:DoorTargets;motion:DoorMotion;onToggle:(key:string)=>void;interactive?:boolean}){
  const panel=useRef<Group>(null),{camera,gl}=useThree();const[hover,setHover]=useState(false);const key=doorKey(floorIndex,d.id),width=d.width-.08,hinge=d.hinge||1;
  useFrame((_,dt)=>{
    const previous=motion.current[key]||0,progress=advanceDoor(d,previous,!!targets[key],dt,mode==='walk'?camera.position:null);motion.current[key]=progress;if(progress!==previous)gl.shadowMap.needsUpdate=true;
    if(panel.current){
      if(d.kind==='sliding')panel.current.position.x=progress*d.width*hinge;
      else if(d.kind==='garage')panel.current.position.y=progress*d.height;
      else panel.current.rotation.y=(d.swing||1)*Math.PI/2*progress;
    }
  });
  useEffect(()=>{if(hover)gl.domElement.style.cursor='pointer';return()=>{gl.domElement.style.cursor='';}},[hover,gl]);
  const click=(e:ThreeEvent<MouseEvent>)=>{
    if(!interactive||d.kind==='open'||e.delta>5)return;
    e.stopPropagation();
    if(mode==='walk'&&Math.hypot(camera.position.x-d.x,camera.position.z-d.z)>2.6)return;
    onToggle(key);
  };
  const framed=hover?'metal':'wood';
  return <group position={[d.x,0,d.z]} rotation={[0,d.angle,0]}>
    {[-1,1].map(side=><Part key={side} at={[side*(d.width/2-.025),d.height/2,0]} size={[.05,d.height,d.thickness+.04]} material="trim"/>)}
    <Part at={[0,d.height,0]} size={[d.width+.04,.07,d.thickness+.04]} material="trim"/>
    {d.kind!=='open'&&<group onClick={click} onPointerOver={e=>{e.stopPropagation();if(interactive)setHover(true)}} onPointerOut={()=>setHover(false)}>
      <group ref={panel} position={d.kind==='hinged'?[-hinge*width/2,0,0]:[0,0,0]}>
        <group userData={{doorKey:key}} position={d.kind==='hinged'?[hinge*width/2,0,0]:[0,0,0]}>
          <Part at={[0,d.height/2,0]} size={[width,d.height-.035,.045]} material={d.kind==='sliding'?'glass':framed}/>
          {d.kind==='sliding'?<>{[-1,1].map(x=><Part key={x} at={[x*width/2,d.height/2,0]} size={[.035,d.height,.05]} material="dark"/>)}{[.025,d.height-.025].map(y=><Part key={y} at={[0,y,0]} size={[width,.04,.05]} material="dark"/>)}</>:<>{[.57,1.52].map(y=><Part key={y} at={[0,Math.min(y,d.height*.75),.025]} size={[width*.73,d.height*.3,.01]} material="wood"/>)}</>}
          {[-1,1].map(z=><group key={z}><Part at={[hinge*(width/2-.09),1.02,z*.04]} size={[.04,.12,.02]} material="metal"/><Part at={[hinge*(width/2-.15),1.05,z*.06]} size={[.14,.025,.025]} material="metal"/></group>)}
        </group>
      </group>
    </group>}
  </group>;
}

function StairsAndTerraces({floor}:{floor:Floor}){
  return <>{floor.stairs?.map(s=><group key={s.id} position={[s.x,0,s.z]} rotation={[0,s.rotation,0]}>
    {Array.from({length:Math.min(22,s.steps)},(_,i)=>{const count=Math.min(22,s.steps),h=(i+1)*s.height/count;return <Part key={i} at={[0,h/2,-s.length/2+(i+.5)*s.length/count]} size={[s.width,h,s.length/count]} material="wood"/>})}
    {[-1,1].flatMap(side=>Array.from({length:5},(_,i)=><Part key={`${side}-${i}`} at={[side*s.width/2,(i/4)*s.height+.45,-s.length/2+i*s.length/4]} size={[.025,.9,.025]} material="metal"/>))}
    {[-1,1].map(side=><Part key={`rail-${side}`} at={[side*s.width/2,s.height/2+.9,0]} size={[.045,.045,Math.hypot(s.height,s.length)]} rotation={[-Math.atan2(s.height,s.length),0,0]} material="wood"/>)}
  </group>)}{floor.platforms?.map(p=><group key={p.id} position={[p.x,p.elevation||0,p.z]} rotation={[0,p.rotation,0]}><Part at={[0,-p.height/2,0]} size={[p.width,p.height,p.length]} material="outdoor"/>{p.railing&&[-1,1].map(side=><group key={side}><Part at={[side*p.width/2,.52,0]} size={[.02,1.04,p.length]} material="glass" cast={false}/><Part at={[side*p.width/2,1.05,0]} size={[.04,.04,p.length]} material="metal"/></group>)}</group>)}</>;
}

export function Architecture({floor,floorIndex,mode,targets,motion,onToggle,interactive=true,elevation=0}:{floor:Floor;floorIndex:number;mode:ViewingMode;targets:DoorTargets;motion:DoorMotion;onToggle:(key:string)=>void;interactive?:boolean;elevation?:number}){
  const openings=<>{mode!=='plan'&&floor.windows?.map(w=><WindowFrame key={w.id} window={w}/>)}{floor.doors?.map(d=><DoorObject key={d.id} door={d} floorIndex={floorIndex} mode={mode} targets={targets} motion={motion} onToggle={onToggle} interactive={interactive}/>)}</>;
  return <><FinishedFloors floor={floor} mode={mode}/><WallInstances floor={floor} mode={mode}/>{mode!=='plan'&&<WallInstances floor={floor} mode={mode} skirting/>}{mode==='plan'?<PlanFurniture floor={floor}/>:<StaticInteriors floor={floor} elevation={elevation}/>}{mode!=='walk'?<CutawayMaterials height={elevation+(mode==='plan'?.22:1.25)}>{openings}</CutawayMaterials>:openings}<StairsAndTerraces floor={floor}/></>;
}


