import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(path.join(root,'.sites-runtime/models-tools/package.json'));
const {NodeIO,getBounds}=require('@gltf-transform/core');
const {ALL_EXTENSIONS}=require('@gltf-transform/extensions');
const {dedup,weld,meshopt}=require('@gltf-transform/functions');
const {MeshoptEncoder,MeshoptDecoder}=require('meshoptimizer');
const sharp=require('sharp');
await MeshoptEncoder.ready;await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const input=path.join(root,'blender/output/discover_estates_property.glb'),output=path.join(root,'public/models/three-storey-house/discover_estates_property.glb');
const doc=await io.read(input);const original=getBounds(doc.getRoot().listScenes()[0]);
for(const t of doc.getRoot().listTextures()){
 const normal=doc.getRoot().listMaterials().some(m=>m.getNormalTexture()===t),color=doc.getRoot().listMaterials().some(m=>m.getBaseColorTexture()===t||m.getEmissiveTexture()===t);
 const metadata=await sharp(t.getImage()).metadata();const jpeg=color&&!metadata.hasAlpha;
 const pipeline=sharp(t.getImage()).resize({width:color?1024:512,height:color?1024:512,fit:'inside',withoutEnlargement:true});
 t.setImage(await (jpeg?pipeline.jpeg({quality:87}):pipeline.png()).toBuffer()).setMimeType(jpeg?'image/jpeg':'image/png').setURI('');
}
await doc.transform(dedup(),weld(),meshopt({encoder:MeshoptEncoder,level:'high'}));
await fs.mkdir(path.dirname(output),{recursive:true});await io.write(output,doc);
const check=await io.read(output),bounds=getBounds(check.getRoot().listScenes()[0]);
for(let i=0;i<3;i++)if(Math.abs(bounds.min[i]-original.min[i])>.003||Math.abs(bounds.max[i]-original.max[i])>.003)throw Error('Export bounds changed');
const report={bytes:(await fs.stat(output)).size,uncompressedBytes:(await fs.stat(input)).size,bounds,nodes:check.getRoot().listNodes().length,meshes:check.getRoot().listMeshes().length,extensions:check.getRoot().listExtensionsRequired().map(e=>e.extensionName),notes:'Static meshes batched by floor and material. Meshopt compression; architecture not decimated. JPEG colour at up to 1024px, PNG normal/ORM at up to 512px.'};
await fs.writeFile(path.join(root,'blender/output/web-export-verification.json'),JSON.stringify(report,null,2));console.log(report);

