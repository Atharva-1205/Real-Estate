// Make one seamless 2.40 m oak parquet repeat from the project's photographed oak.
import sharp from 'sharp';
import path from 'node:path';
import fs from 'node:fs/promises';
const out=process.argv[2];
await fs.mkdir(out,{recursive:true});
const n=1536,tiles=20,length=5,sourceSize=1024;
const wrap=(x,n)=>((x%n)+n)%n;
for(const kind of ['albedo','normal','orm']){
  const source=await sharp('blender/assets/textures/oak-'+kind+'.png').removeAlpha().resize(sourceSize,sourceSize).raw().toBuffer();
  const pixels=Buffer.alloc(n*n*3);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n*tiles,v=y/n*tiles,i=Math.floor(u),j=Math.floor(v);
    const diagonal=wrap(i-j,length*2),horizontal=diagonal<length;
    const along=horizontal?diagonal+u-i:2*length-1-diagonal+v-j;
    const across=horizontal?v-j:u-i;
    const bx=wrap(horizontal?i-diagonal:i,tiles),by=wrap(horizontal?j:j-(2*length-1-diagonal),tiles);
    const seed=((bx+13)*131+(by+5)*167+(bx+2)*(by+8)*97)%2017;
    const sx=wrap(Math.floor(seed*13+across*138),sourceSize),sy=wrap(Math.floor(seed*31+along*138),sourceSize);
    const src=(sy*sourceSize+sx)*3,dst=(y*n+x)*3;
    const edge=Math.min(across,1-across,along,length-along),joint=Math.max(0,1-edge/.012);
    const tint=.90+.18*(seed/2017);
    for(let k=0;k<3;k++)pixels[dst+k]=source[src+k];
    if(kind==='albedo')for(let k=0;k<3;k++)pixels[dst+k]=Math.min(255,source[src+k]*tint*(1-.31*joint)*[1.035,1,.95][k]);
    if(kind==='orm'){pixels[dst]=255-55*joint;pixels[dst+1]=Math.min(230,58+.53*source[src+1]+joint*30);pixels[dst+2]=0;}
    if(kind==='normal'){
      const nx=(source[src]-128)*.45,ny=(source[src+1]-128)*.45;
      const bevel=joint*(across<.5?-1:1)*22;
      pixels[dst]=128+(horizontal?-ny:nx+bevel);pixels[dst+1]=128+(horizontal?nx+bevel:ny);pixels[dst+2]=253;
    }
  }
  await sharp(pixels,{raw:{width:n,height:n,channels:3}}).png().toFile(path.join(out,'Oak parquet '+kind+'.png'));
}

// Slub yarn and basket weave share a periodic height field for colour and normals.
const size=512,heights=new Float32Array(size*size);
for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const warp=Math.cos(x*Math.PI/4+.32*Math.sin(y*Math.PI/32));
  const weft=Math.cos(y*Math.PI/4+.31*Math.sin(x*Math.PI/16));
  const over=(Math.floor(x/8)+Math.floor(y/8))%2;
  heights[y*size+x]=.65*(over?warp:weft)+.18*(over?weft:warp)+.17*Math.sin((x+y*3)*Math.PI/8);
}
for(const kind of ['albedo','normal','orm']){
  const pixels=Buffer.alloc(size*size*3);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x,h=heights[i],dx=h-heights[y*size+(x+1)%size],dy=h-heights[(y+1)%size*size+x];
    const col=kind==='albedo'?[139+20*h,132+18*h,108+18*h]:kind==='normal'?[128+40*dx,128-40*dy,248]:[255,207-15*h,0];
    for(let k=0;k<3;k++)pixels[i*3+k]=col[k];
  }
  await sharp(pixels,{raw:{width:size,height:size,channels:3}}).png().toFile(path.join(out,'Sage hopsack '+kind+'.png'));
}
const rug=Buffer.alloc(1536*1200*3);
for(let y=0;y<1200;y++)for(let x=0;x<1536;x++){
  const edge=Math.min(x,1535-x,y,1199-y),weave=heights[(y%size)*size+(x%size)];
  const stripe=(edge>28&&edge<35)||(edge>46&&edge<50);
  const fleck=10*weave+3*Math.sin(x*.17+y*.54)+3*Math.sin(y*.042);
  const base=stripe?[97,89,74]:[183,169,144];
  for(let k=0;k<3;k++)rug[(y*1536+x)*3+k]=base[k]+fleck;
}
await sharp(rug,{raw:{width:1536,height:1200,channels:3}}).png().toFile(path.join(out,'Bound wool flatweave.png'));
