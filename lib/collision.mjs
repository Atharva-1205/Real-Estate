// All obstacles use metre-based coordinates and Three.js Y rotation.
export function collides(x,z,obstacles,radius=.18) {
  return obstacles.some(w=>{
    if(w.y-w.height/2>1.78||w.y+w.height/2<.12)return false;
    const dx=x-w.x,dz=z-w.z,c=Math.cos(w.angle),s=Math.sin(w.angle);
    const qx=Math.max(Math.abs(dx*c-dz*s)-w.length/2,0);
    const qz=Math.max(Math.abs(dx*s+dz*c)-w.thickness/2,0);
    return qx*qx+qz*qz<radius*radius;
  });
}
export function furnitureColliders(furniture) {
  return furniture.filter(f=>f.blocksMovement!==false&&!/rug|hob|kitchen_sink|mirror|wall_|chimney/.test(f.item)&&f.mount!=='countertop').map(f=>({x:f.x,z:f.z,length:f.width,thickness:f.length,height:f.height,y:f.height/2,angle:f.rotation}));
}
export function onFloor(x,z,bounds,surfaces) {
  if(surfaces?.length)return surfaces.some(s=>{const c=Math.cos(s.rotation||0),r=Math.sin(s.rotation||0),dx=x-s.x,dz=z-s.z;return Math.abs(dx*c-dz*r)<=s.width/2+.15&&Math.abs(dx*r+dz*c)<=s.length/2+.15;});
  return x>bounds.minX-.6&&x<bounds.maxX+.6&&z>bounds.minZ-.6&&z<bounds.maxZ+.6;
}
export function moveWithCollision(position,dx,dz,obstacles,bounds,surfaces) {
  let x=position.x,z=position.z;
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.06));
  for(let i=0;i<steps;i++){
    const nx=x+dx/steps,nz=z+dz/steps;
    if(onFloor(nx,z,bounds,surfaces)&&!collides(nx,z,obstacles))x=nx;
    if(onFloor(x,nz,bounds,surfaces)&&!collides(x,nz,obstacles))z=nz;
  }
  return{x,z};
}
export function safeRoomPosition(room,floor,obstacles) {
  const preferred=room?.spawn||room||{x:(floor.bounds.minX+floor.bounds.maxX)/2,z:(floor.bounds.minZ+floor.bounds.maxZ)/2};
  const surfaces=floor.surfaces?.filter(s=>!room||s.roomId===room.id);
  const valid=(x,z)=>!collides(x,z,obstacles,.23)&&onFloor(x,z,floor.bounds,surfaces?.length?surfaces:floor.surfaces);
  if(valid(preferred.x,preferred.z))return{x:preferred.x,z:preferred.z};
  for(let radius=.2;radius<12;radius+=.2)for(let i=0;i<32;i++){
    const x=preferred.x+Math.cos(i*Math.PI/16)*radius,z=preferred.z+Math.sin(i*Math.PI/16)*radius;
    if(valid(x,z))return{x,z};
  }
  return null;
}
