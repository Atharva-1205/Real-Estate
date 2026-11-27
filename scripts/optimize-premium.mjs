import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile);
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(path.join(repo,'.sites-runtime/models-tools/package.json'));
const {NodeIO,getBounds}=require('@gltf-transform/core');
const {ALL_EXTENSIONS,KHRTextureBasisu}=require('@gltf-transform/extensions');
const {dedup,weld,meshopt}=require('@gltf-transform/functions');
const {MeshoptEncoder,MeshoptDecoder}=require('meshoptimizer');
const sharp=require('sharp');
const [raw,model,reportPath]=process.argv.slice(2);
if(!raw||!model||!reportPath)throw Error('Specify the uncompressed GLB, output GLB and verification JSON.');
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const doc=await io.read(raw),scene=doc.getRoot().listScenes()[0],before=getBounds(scene);
const mats=doc.getRoot().listMaterials();
doc.createExtension(KHRTextureBasisu).setRequired(true);
const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'estate-textures-'));
const encoder=process.env.BASISU_PATH||path.join(repo,'.sites-runtime/texture-tools/node_modules/basisu/bin/win/x64/basisu.exe');
try {
  let index=0;
  for(const t of doc.getRoot().listTextures()){
    const color=mats.some(m=>m.getBaseColorTexture()===t||m.getEmissiveTexture()===t);
    const normal=mats.some(m=>m.getNormalTexture()===t);
    const max=color?1536:normal?512:512;
    const source=path.join(tmp,index+'.png'),target=path.join(tmp,index+'.ktx2');
    await sharp(t.getImage()).resize({width:max,height:max,fit:'inside',withoutEnlargement:true}).png().toFile(source);
    const args=['-ktx2','-file',source,'-output_file',target,'-mipmap','-max_threads','3'];
    if(normal)args.push('-uastc','-uastc_level','1','-uastc_rdo_l','1','-normal_map','-mip_renorm','-no_alpha');
    else {args.push('-q',color?'180':'205');if(!color)args.push('-linear','-no_alpha');}
    await run(encoder,args,{windowsHide:true,maxBuffer:4*1024*1024});
    t.setImage(await fs.readFile(target)).setMimeType('image/ktx2').setURI('');
    index++;console.log('Encoded texture',index);
  }
} finally {await fs.rm(tmp,{recursive:true,force:true});}
await doc.transform(dedup(),weld(),meshopt({encoder:MeshoptEncoder,level:'high'}));
await fs.mkdir(path.dirname(model),{recursive:true});
await io.write(model,doc);
const check=await io.read(model),r=check.getRoot(),bounds=getBounds(r.listScenes()[0]);
for(let i=0;i<3;i++)if(Math.abs(bounds.min[i]-before.min[i])>.004||Math.abs(bounds.max[i]-before.max[i])>.004)throw Error('Bounds changed in optimization');
const ao=r.listMaterials().filter(m=>m.getName().includes('contact')).map(m=>({material:m.getName(),uv:m.getOcclusionTextureInfo()?.getTexCoord(),texture:!!m.getOcclusionTexture()}));
if(!ao.length||ao.some(a=>a.uv!==1||!a.texture))throw Error('Floor contact UV validation failed '+JSON.stringify(ao));
const report={uncompressedBytes:(await fs.stat(raw)).size,optimizedBytes:(await fs.stat(model)).size,nodes:r.listNodes().length,meshes:r.listMeshes().length,materials:r.listMaterials().length,images:r.listTextures().length,rooms:r.listNodes().filter(n=>n.getName().startsWith('room')&&n.getExtras().roomId).length,requiredExtensions:r.listExtensionsRequired().map(e=>e.extensionName),ao,bounds};
await fs.writeFile(reportPath,JSON.stringify(report,null,2));console.log(JSON.stringify(report));

