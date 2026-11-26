'use client';
import {memo,useMemo,useEffect} from 'react';
import {BoxGeometry,CylinderGeometry,SphereGeometry,TorusGeometry,PlaneGeometry,DoubleSide,Mesh,type Raycaster,type Intersection} from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type {Furniture,WindowOpening} from '@/types/property';
import {useMaterials,type InteriorMaterials} from './materials';

type Vec=[number,number,number];
type MaterialKey=Exclude<keyof InteriorMaterials,'textures'>;
function clippedRaycast(this:Mesh,ray:Raycaster,hits:Intersection[]){
  const candidates:Intersection[]=[];Mesh.prototype.raycast.call(this,ray,candidates);
  const material=Array.isArray(this.material)?this.material[0]:this.material;
  hits.push(...candidates.filter(hit=>!material.clippingPlanes?.some(plane=>plane.distanceToPoint(hit.point)<0)));
}
function pillowGeometry(){
  const geometry=new SphereGeometry(1,40,24),p=geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    // Inflated fabric tapers to a pinched perimeter instead of flat box sides.
    const px=Math.sign(x)*Math.pow(Math.abs(x),.55)*.5,pz=Math.sign(z)*Math.pow(Math.abs(z),.55)*.5;
    const crease=.018*Math.sin(px*48+pz*7)*Math.pow(Math.max(Math.abs(px),Math.abs(pz))*2,6);
    p.setXYZ(i,px,y*(.48+crease),pz);
  }
  geometry.computeVertexNormals();return geometry;
}
const geometries={box:new BoxGeometry(1,1,1),soft:new RoundedBoxGeometry(1,1,1,2,.07),pillow:pillowGeometry(),cylinder:new CylinderGeometry(.5,.5,1,12),sphere:new SphereGeometry(.5,12,8),ring:new TorusGeometry(.35,.04,6,16)};
function Duvet({w,d,h}:{w:number;d:number;h:number}){
  const materials=useMaterials();
  const cloth=useMemo(()=>{
    const geometry=new PlaneGeometry(w*1.08,d*.71,36,28);geometry.rotateX(-Math.PI/2);
    const position=geometry.attributes.position;
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),z=position.getZ(i),edge=Math.max(0,Math.abs(x)-w*.45);
      const folds=.006*Math.sin(z*18+x*6)+.003*Math.sin(x*29-z*7);
      position.setY(i,folds-edge*1.8-Math.max(0,z-d*.26)*1.1);
    }
    geometry.computeVertexNormals();const material=materials.cushion.clone();material.side=DoubleSide;material.onBeforeCompile=materials.cushion.onBeforeCompile;material.customProgramCacheKey=materials.cushion.customProgramCacheKey;
    return {geometry,material};
  },[w,d,materials]);
  useEffect(()=>()=>{cloth.geometry.dispose();cloth.material.dispose();},[cloth]);
  return <mesh position={[0,h+.075,d*.15]} geometry={cloth.geometry} material={cloth.material} castShadow receiveShadow/>;
}
export function Part({at=[0,0,0],size=[1,1,1],material='wood',shape='box',rotation=[0,0,0],cast=true}:{at?:Vec;size?:Vec;material?:MaterialKey;shape?:keyof typeof geometries;rotation?:Vec;cast?:boolean}){
  const m=useMaterials();return <mesh geometry={geometries[shape]} material={m[material]} raycast={clippedRaycast} position={at} scale={size} rotation={rotation} castShadow={cast} receiveShadow/>;
}
function Legs({w,d,h,y=0}:{w:number;d:number;h:number;y?:number}){return <>{[-1,1].flatMap(x=>[-1,1].map(z=><Part key={`${x}-${z}`} at={[x*(w/2-.09),y+h/2,z*(d/2-.09)]} size={[.055,h,.055]} material="dark"/>))}</>}
function Plant({height=1}:{height?:number}){return <><Part at={[0,height*.15,0]} size={[height*.3,height*.3,height*.3]} shape="cylinder" material="terracotta"/><Part at={[0,height*.302,0]} size={[height*.25,.01,height*.25]} shape="cylinder" material="soil"/>{[0,1,2,3,4].map(i=><group key={i} rotation={[0,i*2.4,0]}><Part at={[height*.1,height*(.5+i*.07),0]} size={[height*.04,height*.5,height*.04]} shape="cylinder" material="leaf" rotation={[0,0,-.25]}/><Part at={[height*.15,height*(.6+i*.07),0]} size={[height*.35,height*.13,height*.18]} shape="sphere" material="leaf" rotation={[0,0,.3]}/></group>)}</>}
function Bed({w,d,h,headboard}:{w:number;d:number;h:number;headboard:number}){return <><Legs w={w} d={d} h={.14}/><Part at={[0,.23,0]} size={[w,.25,d]} material="wood"/><Part at={[0,h-.08,0]} size={[w*.97,.24,d*.96]} shape="soft" material="linen"/><Duvet w={w} d={d} h={h}/><Part at={[0,headboard/2,-d/2+.04]} size={[w,headboard,.08]} material="fabric" shape="soft"/>{[-1,1].map(x=><Part key={x} at={[x*w*.24,h+.1,-d*.33]} size={[w*.43,.16,.42]} shape="pillow" material="linen"/>)}</>}
function Sofa({w,d,h}:{w:number;d:number;h:number}){const n=w>1.7?3:2;return <><Legs w={w} d={d} h={.13}/><Part at={[0,.27,0]} size={[w,.3,d]} shape="soft" material="fabric"/><Part at={[0,h*.72,-d*.4]} size={[w,h*.55,d*.2]} shape="soft" material="fabric"/>{[-1,1].map(x=><Part key={x} at={[x*(w/2-.1),h*.52,0]} size={[.2,h*.65,d]} shape="soft" material="fabric"/>)}{Array.from({length:n},(_,i)=><Part key={i} at={[(i-(n-1)/2)*(w-.4)/n,.5,d*.04]} size={[(w-.45)/n,.17,d*.7]} shape="soft" material="linen"/>)}{[-1,1].map(x=><Part key={`p${x}`} at={[x*w*.3,.67,-d*.17]} size={[.35,.35,.15]} shape="soft" material="cushion" rotation={[.12,0,x*.15]}/>)}</>}
function Table({w,d,h,dining=false}:{w:number;d:number;h:number;dining?:boolean}){return <><Legs w={w} d={d} h={h-.08}/><Part at={[0,h-.04,0]} size={[w,.08,d]} material="wood" shape="soft"/><Part at={[w*.2,h+.015,0]} size={[w*.24,.03,d*.35]} material="linen"/>{dining?<><Part at={[0,h+.1,0]} size={[.16,.2,.16]} shape="cylinder" material="ceramic"/><Part at={[0,h+.28,0]} size={[.25,.25,.25]} shape="sphere" material="leaf"/></>:<Part at={[-w*.2,h+.04,0]} size={[.2,.07,.2]} shape="cylinder" material="terracotta"/>}</>}
function Chair({w,d,h}:{w:number;d:number;h:number}){return <><Legs w={w} d={d} h={.42}/><Part at={[0,.45,0]} size={[w,.09,d]} material="fabric" shape="soft"/><Part at={[0,(h+.48)/2,-d*.42]} size={[w,h-.46,.075]} material="wood" shape="soft"/></>}
function Cabinet({w,d,h,wardrobe=false}:{w:number;d:number;h:number;wardrobe?:boolean}){const n=Math.max(1,Math.ceil(w/.65));return <><Part at={[0,h/2,0]} size={[w,h,d]} material={wardrobe?'wood':'cushion'}/><Part at={[0,.05,d*.42]} size={[w,.1,.04]} material="dark"/>{Array.from({length:n},(_,i)=>{const x=(i-(n-1)/2)*w/n;return <group key={i}><Part at={[x,h/2,d/2+.008]} size={[w/n-.014,h-.06,.018]} material={wardrobe?'wood':'cushion'}/><Part at={[x+w/n*.3,h*.65,d/2+.04]} size={[.018,wardrobe?.25:.12,.025]} material="metal"/></group>})}{!wardrobe&&<Part at={[0,h+.025,0]} size={[w+.03,.05,d+.025]} material="stone"/>}</>}
function Basin({w,d,h,kitchen=false}:{w:number;d:number;h:number;kitchen?:boolean}){return <>{!kitchen&&<Cabinet w={w} d={d} h={h-.1}/>}<Part at={[0,h,0]} size={[w*.85,.1,d*.9]} material="ceramic" shape="soft"/><Part at={[0,h+.055,0]} size={[w*.61,.015,d*.62]} material="dark" shape="soft"/><Part at={[0,h+.13,-d*.35]} size={[.035,.25,.035]} material="metal" shape="cylinder"/><Part at={[0,h+.25,-d*.17]} size={[.035,.035,d*.35]} material="metal"/></>}
function Toilet({w,d}:{w:number;d:number}){return <><Part at={[0,.22,.04]} size={[w*.6,.44,d*.55]} shape="soft" material="ceramic"/><Part at={[0,.43,d*.08]} size={[w,.16,d*.75]} shape="sphere" material="ceramic"/><Part at={[0,.5,d*.08]} size={[w*.72,.025,d*.55]} shape="sphere" material="dark"/><Part at={[0,.52,-d*.38]} size={[w*.9,.6,d*.25]} shape="soft" material="ceramic"/><Part at={[0,.83,-d*.38]} size={[.08,.01,.05]} material="metal"/></>}
function Shower({w,d,h}:{w:number;d:number;h:number}){return <><Part at={[0,.035,0]} size={[w,.07,d]} material="ceramic"/><Part at={[w/2-.01,h/2,0]} size={[.02,h,d]} material="glass" cast={false}/><Part at={[w/2-.01,h/2,d/2]} size={[.025,h,.025]} material="metal"/><Part at={[0,h*.6,-d*.45]} size={[.025,h*.65,.025]} shape="cylinder" material="metal"/><Part at={[0,h-.15,-d*.25]} size={[.2,.03,.22]} material="metal"/><Part at={[0,.075,0]} size={[.08,.01,.08]} material="metal"/></>}

export const Furnishing=memo(function Furnishing({f,windows=[]}:{f:Furniture;windows?:WindowOpening[]}){
  const {width:w,length:d,height:h,item}=f;
  const turn=f.source==='plan'&&!/counter|cabinet|hob|kitchen_sink/.test(item)?Math.PI:0;
  const angle=f.rotation+turn,backX=f.x-Math.sin(angle)*d/2,backZ=f.z-Math.cos(angle)*d/2;
  const headboard=windows.reduce((height,window)=>{const dx=backX-window.x,dz=backZ-window.z,c=Math.cos(window.angle),s=Math.sin(window.angle);return Math.abs(dx*s+dz*c)<.35&&Math.abs(dx*c-dz*s)<(window.width+w)/2?Math.min(height,Math.max(.5,window.sill-.08)):height;},1.1);
  let object:React.ReactNode;
  if(/bed/.test(item))object=<Bed w={w} d={d} h={h} headboard={headboard}/>;
  else if(/sofa/.test(item))object=<Sofa w={w} d={d} h={h}/>;
  else if(/chair|seat/.test(item))object=<Chair w={w} d={d} h={h}/>;
  else if(/table_dining|dining_set/.test(item))object=<Table w={w} d={d} h={h} dining/>;
  else if(/table_coffee|desk|dressing/.test(item))object=<Table w={w} d={d} h={h}/>;
  else if(/wardrobe|shelves|storage/.test(item))object=<Cabinet w={w} d={d} h={h} wardrobe/>;
  else if(/counter|cabinet/.test(item))object=<Cabinet w={w} d={d} h={h}/>;
  else if(item==='fridge')object=<><Part at={[0,h/2,0]} size={[w,h,d]} material="ceramic" shape="soft"/><Part at={[0,h*.34,d/2+.01]} size={[w*.96,.012,.02]} material="metal"/><Part at={[w*.35,h*.65,d/2+.035]} size={[.025,h*.25,.035]} material="metal"/></>;
  else if(item==='toilet')object=<Toilet w={w} d={d}/>;
  else if(item==='shower')object=<Shower w={w} d={d} h={h}/>;
  else if(/sink|basin/.test(item))object=<Basin w={w} d={d} h={h} kitchen={item==='kitchen_sink'}/>;
  else if(item==='hob')object=<><Part at={[0,h,0]} size={[w,.035,d]} material="black"/>{[-1,1].flatMap(x=>[-1,1].map(z=><Part key={`${x}${z}`} at={[x*w*.25,h+.02,z*d*.25]} size={[.2,.2,.2]} shape="ring" material="metal" rotation={[-Math.PI/2,0,0]}/>))}</>;
  else if(item==='tv_wall')object=<><Part at={[0,h/2,0]} size={[w,h,.045]} material="black"/><Part at={[0,h/2,.027]} size={[w*.96,h*.94,.008]} material="screen"/></>;
  else if(item==='chimney')object=<><Part at={[0,h*.15,0]} size={[w,h*.3,d]} material="metal"/><Part at={[0,h*.65,-d*.2]} size={[w*.4,h*.7,d*.5]} material="metal"/></>;
  else if(/tv|television/.test(item))object=<><Cabinet w={w} d={d} h={Math.min(h,.5)}/><Part at={[0,1,-d*.15]} size={[w*.9,.67,.045]} material="black"/><Part at={[0,1,-d*.15+.025]} size={[w*.86,.61,.008]} material="screen"/><Part at={[0,.6,-d*.15]} size={[.12,.2,.08]} material="dark"/></>;
  else if(/rug/.test(item))object=<><Part at={[0,.025,0]} size={[w,.025,d]} material="linen" cast={false}/><Part at={[0,.04,0]} size={[w*.9,.008,d*.9]} material="fabric" cast={false}/></>;
  else if(/plant|shrub/.test(item))object=<Plant height={h}/>;
  else if(/table_night|table_side/.test(item))object=<Cabinet w={w} d={d} h={h}/>;
  else if(/mirror/.test(item))object=<Part at={[0,h/2,0]} size={[w,h,.035]} material="mirror"/>;
  else if(/washing_machine|dryer/.test(item))object=<><Part at={[0,h/2,0]} size={[w,h,d]} material="ceramic"/><Part at={[0,h*.46,d/2+.01]} size={[w*.65,.05,w*.65]} material="dark" shape="cylinder" rotation={[Math.PI/2,0,0]}/><Part at={[w*.3,h*.87,d/2+.01]} size={[.06,.03,.06]} material="metal" shape="cylinder" rotation={[Math.PI/2,0,0]}/></>;
  else if(item==='carport')object=<><Part at={[0,h,0]} size={[w,.12,d]} material="wood"/>{[-1,1].flatMap(x=>[-1,1].map(z=><Part key={`${x}${z}`} at={[x*(w/2-.08),h/2,z*(d/2-.08)]} size={[.1,h,.1]} material="dark"/>))}</>;
  else if(/car/.test(item))object=<><Part at={[0,.5,0]} size={[w,.6,d]} material="dark" shape="soft"/><Part at={[0,1,0]} size={[w*.85,.6,d*.55]} material="glass" shape="soft"/>{[-1,1].flatMap(x=>[-1,1].map(z=><Part key={`${x}${z}`} at={[x*w*.45,.3,z*d*.3]} size={[.5,.2,.5]} material="black" shape="cylinder" rotation={[0,0,Math.PI/2]}/>))}</>;
  else object=<Cabinet w={w} d={d} h={h}/>;
  return <group position={[f.x,f.elevation||0,f.z]} rotation={[0,f.rotation+turn,0]}>{object}{f.blocksMovement!==false&&h>.15&&<Part at={[0,.011,0]} size={[w*1.04,.009,d*1.04]} material="shadow" cast={false}/>}</group>;
});
