import {collides} from './collision.mjs';
export function doorKey(floorIndex,doorId){return `${floorIndex}:${doorId}`;}
// Rendering and collision use the same hinge transform, including partial motion.
export function doorPose(door,progress=0){
  const c=Math.cos(door.angle),s=Math.sin(door.angle),hinge=door.hinge||1,width=Math.max(.2,door.width-.08);
  if(door.kind==='sliding'){
    const slide=progress*door.width*hinge;
    return{x:door.x+c*slide,z:door.z-s*slide,y:door.height/2,angle:door.angle,length:width,thickness:.045,height:door.height-.035};
  }
  if(door.kind==='garage')return{x:door.x,z:door.z,y:door.height/2+door.height*progress,angle:door.angle,length:width,thickness:.055,height:door.height-.035};
  const pivotX=door.x-c*hinge*width/2,pivotZ=door.z+s*hinge*width/2;
  const angle=door.angle+(door.swing||1)*Math.PI/2*progress;
  return{x:pivotX+Math.cos(angle)*hinge*width/2,z:pivotZ-Math.sin(angle)*hinge*width/2,y:door.height/2,angle,length:width,thickness:.045,height:door.height-.035,pivotX,pivotZ};
}
export function doorColliders(doors,progress,floorIndex){return doors.filter(d=>d.kind!=='open').map(d=>doorPose(d,progress[doorKey(floorIndex,d.id)]||0));}
export function advanceDoor(door,current,target,delta,player){
  const difference=(target?1:0)-current;if(Math.abs(difference)<.0001)return current;
  const next=current+Math.sign(difference)*Math.min(Math.abs(difference),Math.min(delta,.05)*1.9);
  if(player&&collides(player.x,player.z,[doorPose(door,next)],.23))return current;
  return next;
}
export function nearestDoor(doors,position,walls,maxDistance=2.3){
  let nearest=null,distance=maxDistance;
  for(const door of doors){
    if(door.kind==='open')continue;
    const d=Math.hypot(door.x-position.x,door.z-position.z);if(d>=distance)continue;
    let blocked=false;
    for(let t=.15;t<d-.12;t+=.15){const ratio=t/d;if(collides(position.x+(door.x-position.x)*ratio,position.z+(door.z-position.z)*ratio,walls,.025)){blocked=true;break;}}
    if(!blocked){nearest=door;distance=d;}
  }
  return nearest;
}
