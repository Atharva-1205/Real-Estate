import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const directory=fileURLToPath(new URL('../output/premium/',import.meta.url));
const readPose=async folder=>JSON.parse(await fs.readFile(path.join(directory,folder,'camera.json'),'utf8'));
const browserFolder=process.argv[2]||'browser';
const pose=await readPose(browserFolder);
assert.deepEqual(pose,await readPose('baseline'),'Camera/framing differs from the pose used to create the master');
const newReference=path.join(browserFolder,'blender-living-0001.png');
const views=[await fs.access(path.join(directory,newReference)).then(()=>newReference,()=> 'blender-living-0001.png'),path.join(browserFolder,'browser-living.png')];
const panels=[];
for(const [i,file] of views.entries()){
  const input=path.join(directory,file);
  const meta=await sharp(input).metadata();
  // Chrome rounds a fractional CSS bounding box outward when capturing the element.
  const padding=i===1?1:0;
  assert.ok(meta.width>=pose.width && meta.width<=pose.width+padding);
  assert.ok(meta.height>=pose.height && meta.height<=pose.height+padding);
  const pixels=await sharp(input).extract({left:0,top:0,width:pose.width,height:pose.height}).png().toBuffer();
  panels.push({input:pixels,left:i*pose.width,top:54});
}
const width=pose.width*2;
const labels=Buffer.from(`<svg width="${width}" height="54" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="#f5f4ef"/>
  <g fill="#282922" font-family="Arial" font-size="23">
    <text x="18" y="35">Blender · Cycles</text>
    <text x="${pose.width+18}" y="35">Chrome · interactive WebGL</text>
  </g>
</svg>`);
await sharp({create:{width,height:pose.height+54,channels:3,background:'#f5f4ef'}})
  .composite([{input:labels,left:0,top:0},...panels])
  .jpeg({quality:92,chromaSubsampling:'4:4:4'}).toFile(path.join(directory,process.argv[2]||'','matched-comparison.jpg'));
