'use client';
import {createContext,useContext,useEffect,useMemo} from 'react';
import {CanvasTexture,MeshStandardMaterial,MeshBasicMaterial,RepeatWrapping,SRGBColorSpace} from 'three';

function pattern(kind:string){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const c=canvas.getContext('2d')!;
  const colors:Record<string,string>={wood:'#b28a61',stone:'#ddd3c1',tile:'#d2d0c4',bath:'#6f7974',outdoor:'#a9a392',plaster:'#eee9dd',fabric:'#c8c6b8'};
  c.fillStyle=colors[kind]||colors.stone;c.fillRect(0,0,256,256);
  // Deterministic grain: no downloaded textures, consistent scale in metres.
  let seed=17;const rand=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  for(let i=0;i<1600;i++){
    c.fillStyle=`rgba(${kind==='wood'?'55,30,12':'70,65,52'},${rand()*.065})`;
    const x=rand()*256,y=rand()*256;
    c.fillRect(x,y,kind==='wood'?rand()*65+5:1,1);
  }
  if(kind==='wood'){
    c.strokeStyle='#836341';c.lineWidth=1;
    for(let y=0;y<256;y+=64){c.beginPath();c.moveTo(0,y);c.lineTo(256,y);c.stroke();const x=(y/64%2)*128+50;c.beginPath();c.moveTo(x,y);c.lineTo(x,y+64);c.stroke();}
  }else if(!['plaster','fabric'].includes(kind)){
    c.strokeStyle=kind==='bath'?'#555f59':'#b7b3a7';c.lineWidth=2;c.strokeRect(0,0,256,256);
    if(kind==='stone'){c.strokeStyle='#b9b3a346';c.lineWidth=.7;for(let i=0;i<5;i++){c.beginPath();c.moveTo(rand()*256,0);c.bezierCurveTo(rand()*256,80,rand()*256,180,rand()*256,256);c.stroke();}}
  }
  const texture=new CanvasTexture(canvas);texture.wrapS=texture.wrapT=RepeatWrapping;texture.colorSpace=SRGBColorSpace;texture.anisotropy=4;return texture;
}

function makeMaterials(premium:boolean,rustic:boolean){
  const textures={wood:pattern('wood'),stone:pattern('stone'),tile:pattern('tile'),bath:pattern('bath'),outdoor:pattern('outdoor'),plaster:pattern('plaster'),fabric:pattern('fabric')};
  const mat=(color:string,roughness=.65,metalness=0)=>new MeshStandardMaterial({color,roughness,metalness});
  return{
    plaster:new MeshStandardMaterial({color:'#faf6ed',map:textures.plaster,roughness:.94,bumpMap:textures.plaster,bumpScale:.008}),
    trim:mat('#f4f0e5',.6),wood:new MeshStandardMaterial({map:textures.wood,roughness:rustic?.8:.5}),
    stone:new MeshStandardMaterial({map:textures.stone,roughness:premium?.32:.65}),
    tile:new MeshStandardMaterial({map:textures.tile,roughness:.6}),bath:new MeshStandardMaterial({map:textures.bath,roughness:.9}),outdoor:new MeshStandardMaterial({map:textures.outdoor,roughness:.95}),
    fabric:new MeshStandardMaterial({color:premium?'#e0d7c6':rustic?'#bdc0a5':'#d4d1c6',map:textures.fabric,roughness:.97}),
    cushion:mat(rustic?'#6f7e59':'#929d83',.96),linen:mat('#f9f4e7',.98),dark:mat('#303b36',.6),metal:mat(premium?'#a79365':'#6b716b',.28,.72),ceramic:mat('#f1f0e8',.23),black:mat('#1c2221',.28,.2),leaf:mat('#5c7650',.85),soil:mat('#554135',1),terracotta:mat('#b38d73',.9),
    glass:new MeshStandardMaterial({color:'#c3d8d4',transparent:true,opacity:.18,roughness:.15,metalness:.08,depthWrite:false}),
    mirror:mat('#b6c7c4',.12,.85),screen:new MeshStandardMaterial({color:'#293d42',roughness:.2,emissive:'#1c292e',emissiveIntensity:.2}),
    lamp:new MeshStandardMaterial({color:'#f5e7c8',roughness:.65,emissive:'#ffd8a1',emissiveIntensity:.5}),
    shadow:new MeshBasicMaterial({color:'#453e33',transparent:true,opacity:.08,depthWrite:false}),
    textures,
  };
}
export type InteriorMaterials=ReturnType<typeof makeMaterials>;
const MaterialContext=createContext<InteriorMaterials|null>(null);
export function MaterialProvider({category,children}:{category:string;children:React.ReactNode}){
  const materials=useMemo(()=>makeMaterials(category==='Villas',category==='Farmhouses'),[category]);
  useEffect(()=>()=>{for(const value of Object.values(materials))if('dispose' in value)value.dispose();Object.values(materials.textures).forEach(t=>t.dispose());},[materials]);
  return <MaterialContext.Provider value={materials}>{children}</MaterialContext.Provider>;
}
export function useMaterials(){const value=useContext(MaterialContext);if(!value)throw Error('Interior materials unavailable');return value;}
