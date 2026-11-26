import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const publicRoot = path.resolve('public');
const manifest = JSON.parse(fs.readFileSync(path.join(publicRoot, 'visualization/model-credits.json')));

function readGLB(bytes) {
  assert.equal(bytes.toString('utf8', 0, 4), 'glTF');
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const jsonLength = bytes.readUInt32LE(12);
  assert.equal(bytes.toString('utf8', 16, 20), 'JSON');
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  const binaryStart = 20 + jsonLength + 8;
  return { json, binary: bytes.subarray(binaryStart) };
}

test('detailed furniture stays within a shared mobile payload budget', () => {
  assert.ok(Object.keys(manifest.models).length >= 5);
  const total = Object.values(manifest.models).reduce((n, model) => n + model.bytes, 0);
  assert.ok(total < 6 * 1024 * 1024, `Furniture payload ${total} exceeds 6MB`);
});

for (const [key, model] of Object.entries(manifest.models)) {
  test(`${key}: licensed, self-contained, compressed and dimensionally grounded`, () => {
    const bytes = fs.readFileSync(path.join(publicRoot, model.url));
    assert.equal(bytes.length, model.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), model.sha256);
    assert.ok(['CC0-1.0', 'CC-BY-4.0'].includes(model.source.license));
    assert.ok(model.source.author && model.source.url.startsWith('https://') && model.source.licenseUrl);
    assert.ok(model.source.modifications);
    if (model.source.license === 'CC-BY-4.0') assert.ok(model.source.copyright, 'Attribution must preserve the copyright notice');
    const { json, binary } = readGLB(bytes);
    assert.ok(json.extensionsRequired.includes('EXT_meshopt_compression'));
    assert.ok(json.extensionsRequired.includes('KHR_texture_basisu'));
    assert.ok(json.bufferViews.some(view => view.extensions?.EXT_meshopt_compression));
    assert.equal(json.extensionsUsed.includes('KHR_lights_punctual'), false, 'Instance must not inject its own sample lights');
    assert.equal((json.cameras || []).length, 0);
    assert.ok(json.buffers.every(buffer => !buffer.uri), 'All resources must be embedded');
    const triangles = json.meshes.flatMap(mesh => mesh.primitives).reduce((sum, p) => sum + json.accessors[p.indices ?? p.attributes.POSITION].count / 3, 0);
    assert.equal(triangles, model.triangles);
    assert.ok(triangles > 2000 && triangles <= 15000, `Expected detailed but optimized mesh: ${triangles}`);
    for (const image of json.images) {
      assert.equal(image.mimeType, 'image/ktx2');
      assert.equal(image.uri, undefined);
      const view = json.bufferViews[image.bufferView];
      const texture = binary.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
      assert.equal(texture.subarray(0, 12).toString('hex'), 'ab4b5458203230bb0d0a1a0a');
      assert.ok(texture.readUInt32LE(20) <= 1024 && texture.readUInt32LE(24) <= 1024);
      assert.ok(texture.readUInt32LE(40) > 1, 'Compressed textures include mipmaps');
    }
    const { min, max, size } = model.bounds;
    assert.ok(Math.abs(min[1]) < .001, 'Furniture must rest on floor');
    assert.ok(Math.abs(min[0] + max[0]) < .001 && Math.abs(min[2] + max[2]) < .001, 'Footprint centered');
    assert.ok(size.every(n => Number.isFinite(n) && n > .1 && n < 3));
  });
}
