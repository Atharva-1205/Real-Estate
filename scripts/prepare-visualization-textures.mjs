/**
 * Rebuild the CC0, locally hosted architecture materials. No network at runtime.
 * One-time tooling (isolated from application dependencies):
 * npm install --prefix .sites-runtime/texture-tools --ignore-scripts basisu sharp
 * node scripts/prepare-visualization-textures.mjs
 * Set BASISU_PATH for a different/platform-native Basis Universal encoder.
 */
import { mkdir, readFile, writeFile, copyFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const toolRoot = path.join(root, '.sites-runtime/texture-tools');
const require = createRequire(path.join(toolRoot, 'package.json'));
const sharp = require('sharp');
const encoder = process.env.BASISU_PATH || path.join(toolRoot, 'node_modules/basisu/bin/win/x64/basisu.exe');
const cache = path.join(toolRoot, 'cache');
const output = path.join(root, 'public/visualization');
const license = 'CC0-1.0';
const specs = [
  { key: 'plaster', id: 'painted_plaster_wall', size: 512 },
  { key: 'wood', id: 'wood_floor', size: 1024 },
  { key: 'stone', id: 'marble_01', size: 1024 },
  { key: 'tile', id: 'interior_tiles', size: 1024 },
  { key: 'fabric', id: 'denim_fabric_05', size: 512 },
  { key: 'bath', id: 'slate_floor_02', size: 1024 },
  { key: 'outdoor', id: 'grass_ground', size: 1024 },
  { key: 'leather', id: 'brown_leather', size: 512 },
  { key: 'oak', id: 'oak_veneer_01', size: 1024 },
];
await Promise.all(['textures', 'environment', 'basis'].map(p => mkdir(path.join(output, p), { recursive: true })));
await mkdir(cache, { recursive: true });

async function fetchCached(url, name) {
  const filename = path.join(cache, name);
  try { return await readFile(filename); } catch {}
  const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error(`${response.status}: ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  await writeFile(filename, bytes);
  return bytes;
}
async function api(id, endpoint) {
  return JSON.parse(await fetchCached(`https://api.polyhaven.com/${endpoint}/${id}`, `${id}-${endpoint}.json`));
}
function encode(input, target, kind) {
  const args = ['-ktx2', '-file', input, '-output_file', target, '-mipmap', '-max_threads', '4', '-no_alpha'];
  if (kind === 'normal') args.push('-uastc', '-uastc_level', '2', '-uastc_rdo_l', '0.75', '-normal_map', '-mip_renorm');
  else { args.push('-q', '180'); if (kind === 'orm') args.push('-linear'); }
  return new Promise((resolve, reject) => {
    const child = spawn(encoder, args, { cwd: cache, windowsHide: true });
    let errors = '';
    child.stderr.on('data', chunk => { errors += chunk; });
    child.stdout.resume();
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error(`basisu failed (${code}): ${errors}`)));
  });
}
const manifest = {
  version: 1,
  licenseUrl: 'https://polyhaven.com/license',
  encoding: { albedo: 'KTX2 ETC1S / sRGB', normal: 'KTX2 UASTC / linear OpenGL +Y', orm: 'KTX2 ETC1S / linear', mipmaps: true },
  materials: {},
};
const requestedMaterial = process.argv.find(arg => arg.startsWith('--material='))?.split('=')[1];
if (requestedMaterial) {
  Object.assign(manifest.materials, JSON.parse(await readFile(path.join(output, 'texture-credits.json'), 'utf8')).materials);
  if (!specs.some(spec => spec.key === requestedMaterial)) throw new Error(`Unknown material: ${requestedMaterial}`);
}
const previews = [];
for (const spec of specs) {
  if (requestedMaterial && spec.key !== requestedMaterial) continue;
  const [info, files] = await Promise.all([api(spec.id, 'info'), api(spec.id, 'files')]);
  const material = {
    assetId: spec.id, name: info.name, source: `https://polyhaven.com/a/${spec.id}`,
    license, authors: Object.keys(info.authors),
    scaleMeters: info.dimensions.map(d => Number((d / 1000).toFixed(3))),
    size: spec.size, maps: {}, sourceMaps: {}, bytes: {}, mapDimensions: {},
    channels: { orm: { r: 'occlusion', g: 'roughness', b: 'metalness' } },
    colorSpace: { albedo: 'srgb', normal: 'linear', orm: 'linear' },
  };
  for (const [kind, sourceKey] of Object.entries({ albedo: spec.diffuse || 'Diffuse', normal: 'nor_gl', orm: 'arm' })) {
    const file = files[sourceKey]?.['1k']?.png || files[sourceKey]?.['1k']?.jpg;
    if (!file) throw new Error(`${spec.id} has no ${sourceKey} map`);
    const bytes = await fetchCached(file.url, `${spec.id}-${kind}${path.extname(new URL(file.url).pathname)}`);
    const size = kind === 'albedo' ? spec.size : 512;
    const png = path.join(cache, `${spec.key}-${kind}-${size}.png`);
    await sharp(bytes).resize(size, size, { fit: 'fill' }).removeAlpha().png().toFile(png);
    const filename = `${spec.key}-${kind}.ktx2`;
    const target = path.join(output, 'textures', filename);
    await encode(png, target, kind);
    material.maps[kind] = `/visualization/textures/${filename}`;
    material.sourceMaps[kind] = { url: file.url, md5: file.md5 };
    material.bytes[kind] = (await stat(target)).size;
    material.mapDimensions[kind] = [size, size];
    if (kind === 'albedo') previews.push({ input: await sharp(bytes).resize(256, 256).png().toBuffer(), left: (previews.length % 3) * 256, top: Math.floor(previews.length / 3) * 256 });
  }
  manifest.materials[spec.key] = material;
  console.log(`Prepared ${spec.key}: ${Object.values(material.bytes).reduce((a, b) => a + b, 0)} bytes`);
}
await sharp({ create: { width: 768, height: Math.ceil(previews.length / 3) * 256, channels: 3, background: '#ffffff' } }).composite(previews).jpeg({ quality: 88 }).toFile(path.join(cache, 'material-contact-sheet.jpg'));

const envId = 'symmetrical_garden';
const [envInfo, envFiles] = await Promise.all([api(envId, 'info'), api(envId, 'files')]);
await writeFile(path.join(output, 'environment/garden.hdr'), await fetchCached(envFiles.hdri['1k'].hdr.url, 'garden.hdr'));
const background = await fetchCached(envFiles.tonemapped.url, 'garden-source.jpg');
await sharp(background).resize(2048, 1024).jpeg({ quality: 88, mozjpeg: true }).toFile(path.join(output, 'environment/garden.jpg'));
manifest.environment = {
  assetId: envId, name: envInfo.name, source: `https://polyhaven.com/a/${envId}`, license,
  authors: Object.keys(envInfo.authors), hdr: '/visualization/environment/garden.hdr',
  background: '/visualization/environment/garden.jpg',
  resolution: { hdr: [1024, 512], background: [2048, 1024] },
  sourceFiles: { hdr: envFiles.hdri['1k'].hdr.url, background: envFiles.tonemapped.url },
  bytes: { hdr: (await stat(path.join(output, 'environment/garden.hdr'))).size, background: (await stat(path.join(output, 'environment/garden.jpg'))).size },
};
for (const filename of ['basis_transcoder.js', 'basis_transcoder.wasm']) {
  await copyFile(path.join(root, 'node_modules/three/examples/jsm/libs/basis', filename), path.join(output, 'basis', filename));
}
manifest.transcoder = { version: JSON.parse(await readFile(path.join(root, 'node_modules/three/package.json'), 'utf8')).version, source: 'https://github.com/mrdoob/three.js/tree/dev/examples/jsm/libs/basis', license: 'Apache-2.0', licenseUrl: 'https://github.com/BinomialLLC/basis_universal/blob/master/LICENSE' };
await writeFile(path.join(output, 'texture-credits.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('Prepared texture manifest, HDR environment, JPEG background and Basis transcoder.');
