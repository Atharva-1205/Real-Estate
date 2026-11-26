/** Rebuild locally hosted furniture. Tooling is isolated from application dependencies:
 * npm install --prefix .sites-runtime/models-tools @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 @gltf-transform/functions@4.5.1 meshoptimizer@1.3.0 sharp@0.35.5
 * npm install --prefix .sites-runtime/texture-tools --ignore-scripts basisu@1.16.3
 * node scripts/prepare-visualization-models.mjs
 * Source models remain cached under .sites-runtime; only optimized GLBs are published.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, '.sites-runtime/models-tools/package.json'));
const { NodeIO, getBounds } = require('@gltf-transform/core');
const { ALL_EXTENSIONS, KHRTextureBasisu } = require('@gltf-transform/extensions');
const { center, dedup, prune, weld, simplify, meshopt } = require('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = require('meshoptimizer');
const sharp = require('sharp');
const encoder = process.env.BASISU_PATH || path.join(root, '.sites-runtime/texture-tools/node_modules/basisu/bin/win/x64/basisu.exe');
const output = path.join(root, 'public/visualization/models');
const cache = path.join(root, '.sites-runtime/models-tools/sources');
const sources = [
  { key: 'sofa', id: 'GlamVelvetSofa', provider: 'khronos', yaw: 0 },
  { key: 'armchair', id: 'modern_arm_chair_01', yaw: 0 },
  { key: 'dining-chair', id: 'dining_chair_02', yaw: 0 },
  { key: 'coffee-table', id: 'modern_coffee_table_01', yaw: Math.PI / 2 },
  { key: 'sideboard', id: 'modern_wooden_cabinet', yaw: 0 },
  { key: 'plant', id: 'potted_plant_04', yaw: 0 },
];

async function download(url, destination) {
  try { return await fs.readFile(destination); } catch {}
  await fs.mkdir(path.dirname(destination), { recursive: true });
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status}: ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  await fs.writeFile(destination, bytes);
  return bytes;
}
async function json(url, destination) { return JSON.parse(await download(url, destination)); }
function triangleCount(doc) {
  return doc.getRoot().listMeshes().reduce((sum, mesh) => sum + mesh.listPrimitives().reduce((n, p) => n + (p.getIndices()?.getCount() || p.getAttribute('POSITION').getCount()) / 3, 0), 0);
}

await Promise.all([fs.mkdir(output, { recursive: true }), MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const manifest = { version: 1, convention: 'Metres, +Y up, grounded Y=0, horizontally centered, front +Z and back -Z.', models: {} };

for (const spec of sources) {
  const folder = path.join(cache, spec.id);
  let input, source;
  if (spec.provider === 'khronos') {
    const url = `https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/${spec.id}/glTF-Binary/${spec.id}.glb`;
    input = path.join(folder, `${spec.id}.glb`);
    await download(url, input);
    source = { name: 'Glam Velvet Sofa', url: `https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/${spec.id}`, author: 'Eric Chadwick', copyright: '© 2021 Wayfair, LLC', license: 'CC-BY-4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/', modifications: 'Removed sample lighting and material variants; selected champagne upholstery; centered, grounded, simplified and compressed geometry; resized and KTX2-compressed textures.' };
  } else {
    const files = await json(`https://api.polyhaven.com/files/${spec.id}`, path.join(folder, 'files.json'));
    const info = await json(`https://api.polyhaven.com/info/${spec.id}`, path.join(folder, 'info.json'));
    const gltf = files.gltf['1k'].gltf;
    input = path.join(folder, `${spec.id}.gltf`);
    await download(gltf.url, input);
    for (const [relative, resource] of Object.entries(gltf.include)) await download(resource.url, path.join(folder, relative));
    source = { name: info.name, url: `https://polyhaven.com/a/${spec.id}`, author: Object.keys(info.authors).join(', '), license: 'CC0-1.0', licenseUrl: 'https://polyhaven.com/license', modifications: 'Centered and grounded, simplified and compressed geometry; resized and KTX2-compressed textures.' };
  }
  const doc = await io.read(input);
  // Sample lights must never multiply with every furniture instance in the property.
  for (const extension of doc.getRoot().listExtensionsUsed()) {
    if (['KHR_lights_punctual', 'KHR_materials_variants'].includes(extension.extensionName)) extension.dispose();
  }
  for (const camera of doc.getRoot().listCameras()) camera.dispose();
  if (spec.key === 'sofa') {
    const fabric = doc.getRoot().listMaterials().find(m => /champagne/i.test(m.getName()));
    if (fabric) for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
      if (p.getMaterial()?.getExtension('KHR_materials_sheen')) p.setMaterial(fabric);
    }
  }
  if (spec.yaw) for (const scene of doc.getRoot().listScenes()) {
    const wrapper = doc.createNode('Front +Z').setRotation([0, Math.sin(spec.yaw/2), 0, Math.cos(spec.yaw/2)]);
    for (const child of scene.listChildren()) wrapper.addChild(child);
    scene.addChild(wrapper);
  }
  await doc.transform(dedup(), prune(), weld());
  const originalTriangles = triangleCount(doc);
  if (originalTriangles > 12000) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 11500 / originalTriangles, error: 0.003 }));
  await doc.transform(center({ pivot: 'below' }), prune());
  const originalBounds = getBounds(doc.getRoot().listScenes()[0]);
  const textures = [];
  for (let i = 0; i < doc.getRoot().listTextures().length; i++) {
    const texture = doc.getRoot().listTextures()[i];
    const materials = doc.getRoot().listMaterials();
    const normal = materials.some(m => m.getNormalTexture() === texture);
    const srgb = materials.some(m => m.getBaseColorTexture() === texture || m.getEmissiveTexture() === texture);
    const size = normal && spec.key === 'sofa' ? 1024 : 512;
    const png = path.join(folder, `optimized-${i}.png`);
    const ktx = path.join(folder, `optimized-${i}.ktx2`);
    const metadata = await sharp(texture.getImage()).resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true }).png().toFile(png);
    const args = ['-ktx2', '-file', png, '-output_file', ktx, '-mipmap', '-no_multithreading'];
    if (normal) args.push('-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1.0', '-uastc_rdo_m', '-linear');
    else args.push('-q', '160', ...(srgb ? [] : ['-linear']));
    execFileSync(encoder, args, { stdio: 'pipe', windowsHide: true });
    texture.setImage(await fs.readFile(ktx)).setMimeType('image/ktx2').setURI('');
    textures.push({ name: texture.getName(), width: metadata.width, height: metadata.height, type: normal ? 'normal' : srgb ? 'color' : 'data', encoding: normal ? 'UASTC' : 'ETC1S' });
  }
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const destination = path.join(output, `${spec.key}.glb`);
  await io.write(destination, doc);
  const bytes = await fs.readFile(destination);
  const verified = await io.read(destination);
  const bounds = getBounds(verified.getRoot().listScenes()[0]);
  const size = bounds.max.map((v, i) => v - bounds.min[i]);
  manifest.models[spec.key] = { url: `/visualization/models/${spec.key}.glb`, bounds: { ...bounds, size }, triangles: triangleCount(verified), originalTriangles, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), source, orientation: { front: '+Z', up: '+Y', authoredYaw: spec.yaw }, textures, extensionsRequired: verified.getRoot().listExtensionsRequired().map(e => e.extensionName), normalizedBoundsBeforeQuantization: originalBounds };
  console.log(`${spec.key}: ${Math.round(bytes.length/1024)}KB, ${triangleCount(verified)} triangles, dimensions ${size.map(v=>v.toFixed(3)).join(' × ')}`);
}
await fs.writeFile(path.join(root, 'public/visualization/model-credits.json'), JSON.stringify(manifest, null, 2) + '\n');
