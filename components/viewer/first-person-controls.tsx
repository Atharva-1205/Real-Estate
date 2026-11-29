'use client';
import {useEffect,useMemo,useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import {Euler,Vector3,Quaternion} from 'three';
import type {Floor,Wall} from '@/types/property';
import {furnitureColliders,moveWithCollision} from '@/lib/collision.mjs';
import {resolveUnifiedStep} from '@/lib/unified-building.mjs';
import {doorColliders,doorKey,nearestDoor} from '@/lib/doors.mjs';
import type {DoorMotion} from './architecture';
export type Movement={forward:boolean;back:boolean;left:boolean;right:boolean};

export function fixedObstacles(floor:Floor):Wall[]{
  return [...floor.walls,...furnitureColliders(floor.furniture),...(floor.stairs||[]).map(s=>({x:s.x,z:s.z,length:s.width,thickness:s.length,height:s.height,y:s.height/2,angle:s.rotation}))];
}

export function FirstPersonControls({floor,floorIndex,movement,motion,onNearby,onToggle,exploring,floors,onLevel}:{floors?:Floor[];onLevel?:(index:number)=>void;exploring:boolean;floor:Floor;floorIndex:number;movement:React.RefObject<Movement>;motion:DoorMotion;onNearby:(key:string|null)=>void;onToggle:(key:string)=>void}){
  const{camera,gl}=useThree();const keys=useRef(new Set<string>()),euler=useRef(new Euler(0,0,0,'YXZ'));
  const drag=useRef<{id:number;x:number;y:number;distance:number}|null>(null),velocity=useRef(new Vector3()),nearby=useRef<string|null>(null),elapsed=useRef(0);
  const walkTouch=useRef<{id:number;x:number;y:number}|null>(null);
  const callbacks=useRef({onNearby,onToggle});callbacks.current={onNearby,onToggle};
  const obstacles=useMemo(()=>floor.unified?[...floor.walls,...furnitureColliders(floor.furniture)]:fixedObstacles(floor),[floor]);
  const surfaces=useMemo(()=>[...(floor.surfaces||[]),...(floor.platforms||[]).filter(p=>!p.elevation)],[floor]);
  const directions=useMemo(()=>({forward:new Vector3(),right:new Vector3(),desired:new Vector3()}),[]);
  const contact=useRef<{feet:number; eye:number; x:number; z:number}|null>(null);
  const lookTarget=useRef(new Quaternion()),lastRotation=useRef(new Quaternion()),looking=useRef(false);
  useEffect(()=>{
    const canvas=gl.domElement;nearby.current=null;canvas.tabIndex=0;canvas.setAttribute('aria-label','3D property view. Drag to look around.');
    const down=(e:KeyboardEvent)=>{
      if((e.target as HTMLElement)?.closest('input,select,textarea,button,a')||!canvas.matches(':focus'))return;
      const key=e.key.toLowerCase();
      if(key==='e'&&!e.repeat){const door=nearestDoor(floor.doors||[],camera.position,floor.walls);if(door){e.preventDefault();callbacks.current.onToggle(doorKey(floorIndex,door.id));}}
      if(exploring&&['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){e.preventDefault();keys.current.add(key);}
    };
    const up=(e:KeyboardEvent)=>keys.current.delete(e.key.toLowerCase());
    const stopTouch=()=>{walkTouch.current=null;movement.current={forward:false,back:false,left:false,right:false};};
    const clear=()=>{keys.current.clear();drag.current=null;stopTouch();velocity.current.set(0,0,0);};
    const start=(e:PointerEvent)=>{
      if(e.button!==0)return;
      canvas.focus({preventScroll:true});
      canvas.setPointerCapture(e.pointerId);
      const bounds=canvas.getBoundingClientRect();
      if(e.pointerType==='touch'&&canvas.closest('.viewer-shell.expanded')&&e.clientX<bounds.left+bounds.width/2){
        walkTouch.current={id:e.pointerId,x:e.clientX,y:e.clientY};
      }else drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,distance:0};
    };
    const end=(e:PointerEvent)=>{
      if(walkTouch.current?.id===e.pointerId)stopTouch();
      if(drag.current?.id===e.pointerId)drag.current=null;
    };
    const look=(e:PointerEvent)=>{
      const touch=walkTouch.current;
      if(touch?.id===e.pointerId){
        const dx=e.clientX-touch.x,dy=e.clientY-touch.y;
        movement.current={forward:dy < -12,back:dy>12,left:dx < -12,right:dx>12};
        return;
      }
      const locked=document.pointerLockElement===canvas,point=drag.current;if(!locked&&point?.id!==e.pointerId)return;
      const dx=locked?e.movementX:e.clientX-point!.x,dy=locked?e.movementY:e.clientY-point!.y;
      if(point){point.x=e.clientX;point.y=e.clientY;point.distance+=Math.abs(dx)+Math.abs(dy);if(point.distance<5)return;}
      if(!looking.current)euler.current.setFromQuaternion(camera.quaternion);
      euler.current.y-=dx*.0022;euler.current.x=Math.max(-.85,Math.min(.85,euler.current.x-dy*.0022));lookTarget.current.setFromEuler(euler.current);lastRotation.current.copy(camera.quaternion);looking.current=true;
    };
    const lock=()=>{if(exploring&&matchMedia('(pointer:fine)').matches)canvas.requestPointerLock?.()?.catch?.(()=>{});};
    window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',clear);
    canvas.addEventListener('pointerdown',start);canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);canvas.addEventListener('lostpointercapture',end);canvas.addEventListener('pointermove',look);canvas.addEventListener('dblclick',lock);
    return()=>{if(!floor.unified)clear();callbacks.current.onNearby(null);window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',clear);canvas.removeEventListener('pointerdown',start);canvas.removeEventListener('pointerup',end);canvas.removeEventListener('pointercancel',end);canvas.removeEventListener('lostpointercapture',end);canvas.removeEventListener('pointermove',look);canvas.removeEventListener('dblclick',lock);if(document.pointerLockElement===canvas)document.exitPointerLock();};
  },[camera,gl,floor,floorIndex,movement,exploring]);
  useFrame((_,dt)=>{
    const delta=Math.min(dt,.05),k=keys.current,m=movement.current;
    // Room navigation/reset owns camera orientation; discard any previous drag target.
    if(looking.current&&camera.quaternion.angleTo(lastRotation.current)>.001)looking.current=false;
    if(looking.current){camera.quaternion.slerp(lookTarget.current,1-Math.exp(-delta*20));lastRotation.current.copy(camera.quaternion);if(camera.quaternion.angleTo(lookTarget.current)<.0001)looking.current=false;}
    const forward=Number(m.forward||k.has('w')||k.has('arrowup'))-Number(m.back||k.has('s')||k.has('arrowdown'));
    const side=Number(m.right||k.has('d')||k.has('arrowright'))-Number(m.left||k.has('a')||k.has('arrowleft'));
    camera.getWorldDirection(directions.forward);directions.forward.y=0;directions.forward.normalize();directions.right.set(-directions.forward.z,0,directions.forward.x);
    directions.desired.copy(directions.forward).multiplyScalar(forward).addScaledVector(directions.right,side);
    if(!exploring)directions.desired.set(0,0,0);
    if(directions.desired.lengthSq()>0)directions.desired.normalize().multiplyScalar(1.35);
    velocity.current.lerp(directions.desired,1-Math.exp(-delta*14));
    if(velocity.current.lengthSq()>.00001){
      const dynamic=[...obstacles,...doorColliders(floor.doors||[],motion.current,floorIndex)];
      const next=moveWithCollision(camera.position,velocity.current.x*delta,velocity.current.z*delta,dynamic,floor.bounds,surfaces);
      if(floor.unified){
        const last=contact.current;
        const same=last&&Math.hypot(camera.position.x-last.x,camera.position.z-last.z)<.005&&Math.abs(camera.position.y-last.eye)<.01;
        const feet=same?last.feet:camera.position.y-1.65;
        const step=resolveUnifiedStep({x:camera.position.x,y:feet+1.65,z:camera.position.z},next);
        if(step){camera.position.x=step.x;camera.position.z=step.z;contact.current={feet:step.elevation,eye:camera.position.y,x:step.x,z:step.z};if(step.floorIndex!==floorIndex)onLevel?.(step.floorIndex);}
      }else camera.position.set(next.x,1.65,next.z);
    }
    const last=contact.current;
    if(floor.unified&&last){
      if(Math.hypot(camera.position.x-last.x,camera.position.z-last.z)>.005||Math.abs(camera.position.y-last.eye)>.01)contact.current=null;
      else {camera.position.y+=(last.feet+1.65-camera.position.y)*(1-Math.exp(-delta*17));last.eye=camera.position.y;}
    }
    elapsed.current+=dt;
    if(elapsed.current>.15){elapsed.current=0;const door=nearestDoor(floor.doors||[],camera.position,floor.walls);const key=door?doorKey(floorIndex,door.id):null;if(nearby.current!==key){nearby.current=key;callbacks.current.onNearby(key);}}
  });
  return null;
}
