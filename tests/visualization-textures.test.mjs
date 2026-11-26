import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { read as readKTX } from 'three/examples/jsm/libs/ktx-parse.module.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const manifest = JSON.parse(await readFile(path.join(root, 'visualization/texture-credits.json'), 'utf8'));

test('architectural materials contain compressed, mipmapped PBR maps with correct colour spaces', async () => {
  let total = 0;
  for (const key of ['plaster', 'wood', 'stone', 'tile', 'fabric', 'bath', 'outdoor', 'leather', 'oak']) {
    const material = manifest.materials[key];
    assert.equal(material.license, 'CC0-1.0', `${key} has an asset license`);
    assert.match(material.source, /^https:\/\/polyhaven.com\/a\//);
    assert.ok(material.scaleMeters.every(scale => scale > 0 && scale < 20));
    assert.deepEqual(material.channels.orm, { r: 'occlusion', g: 'roughness', b: 'metalness' });
    for (const kind of ['albedo', 'normal', 'orm']) {
      const url = material.maps[kind];
      assert.match(url, /^\/visualization\/textures\/[a-z]+-[a-z]+\.ktx2$/);
      const bytes = await readFile(path.join(root, url));
      const ktx = readKTX(bytes);
      total += bytes.length;
      assert.equal(bytes.length, material.bytes[kind]);
      assert.deepEqual([ktx.pixelWidth, ktx.pixelHeight], material.mapDimensions[kind]);
      assert.ok(ktx.pixelWidth <= 1024 && ktx.pixelHeight <= 1024);
      assert.equal(ktx.levels.length, Math.log2(ktx.pixelWidth) + 1, `${key}/${kind} has complete mipmaps`);
      assert.equal(ktx.dataFormatDescriptor[0].transferFunction, kind === 'albedo' ? 2 : 1, `${key}/${kind} colour space`);
      assert.equal(ktx.supercompressionScheme, kind === 'normal' ? 2 : 1, `${key}/${kind} uses genuine Basis supercompression`);
      for (const level of ktx.levels) assert.ok(level.levelData.length > 0);
      assert.match(material.sourceMaps[kind].url, /^https:\/\/dl.polyhaven.org\//);
    }
  }
  assert.ok(total < 5 * 1024 * 1024, `Texture payload ${total} exceeds the 5 MiB budget`);
});

test('garden environment and local decoder are deployable assets', async () => {
  const env = manifest.environment;
  assert.equal(env.license, 'CC0-1.0');
  const hdr = await readFile(path.join(root, env.hdr));
  assert.match(hdr.subarray(0, 200).toString(), /#\?RADIANCE/);
  assert.match(hdr.subarray(0, 500).toString(), /-Y 512 \+X 1024/);
  assert.equal(hdr.length, env.bytes.hdr);
  assert.ok(hdr.length < 3 * 1024 * 1024);
  const background = await readFile(path.join(root, env.background));
  assert.equal(background.readUInt16BE(), 0xffd8, 'background is a real JPEG');
  assert.equal(background.length, env.bytes.background);
  assert.ok(background.length < 1024 * 1024);
  const wasm = await readFile(path.join(root, 'visualization/basis/basis_transcoder.wasm'));
  assert.deepEqual([...wasm.subarray(0, 4)], [0, 97, 115, 109]);
  assert.ok((await stat(path.join(root, 'visualization/basis/basis_transcoder.js'))).size > 10000);
});
