/** One-time recovery of editable PNG textures and floating point meshes from the shipped model. */
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dequantize} from '@gltf-transform/functions';
import {MeshoptDecoder} from 'meshoptimizer';
import sharp from 'sharp';

const [source, target] = process.argv.slice(2);
if (!source || !target) throw Error('Expected input GLB and editable import GLB paths.');
const require = createRequire(import.meta.url);
const basis = await require('../../public/visualization/basis/basis_transcoder.js')({
  wasmBinary: await fs.readFile(new URL('../../public/visualization/basis/basis_transcoder.wasm', import.meta.url)),
});
basis.initializeBasis();
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder': MeshoptDecoder});
const document = await io.read(source);
// Preserve the authored GPU mip chains when the master's packed PNG is unchanged.
const library = new URL('../assets/premium-ktx2/', import.meta.url);
await fs.mkdir(library, {recursive:true});
for (const image of document.getRoot().listTextures()) {
  const file = new basis.KTX2File(image.getImage());
  try {
    const rgba = new Uint8Array(file.getImageTranscodedSizeInBytes(0, 0, 0, 13));
    if (!file.startTranscoding() || !file.transcodeImage(rgba, 0, 0, 0, 13, 0, -1, -1)) {
      throw Error('Cannot decode ' + image.getName());
    }
    const pixels = sharp(rgba, {raw: {width: file.getWidth(), height: file.getHeight(), channels: 4}});
    const png = await pixels.png().toBuffer();
    const digest = createHash('sha256').update(png).digest('hex');
    await fs.writeFile(new URL(digest + '.ktx2', library), image.getImage());
    image.setImage(png).setMimeType('image/png').setURI('');
  } finally {
    file.close();
    file.delete();
  }
}
await document.transform(dequantize());
for (const extension of document.getRoot().listExtensionsUsed()) {
  if (['KHR_texture_basisu','EXT_meshopt_compression'].includes(extension.extensionName)) extension.dispose();
}
await io.write(target, document);
