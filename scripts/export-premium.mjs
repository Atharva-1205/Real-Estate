import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const master = path.join(root, 'blender/output/discover_estates_premium.blend');
const target = path.resolve(process.argv[2] ?? path.join(root, 'public/models/three-storey-house/discover_estates_premium.glb'));
const report = path.resolve(process.argv[3] ?? path.join(root, 'blender/output/premium/export.json'));
const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'discover-estates-'));
const raw = path.join(scratch, 'building.glb');
const portable = path.join(root, '.sites-runtime/blender-4.5.9-windows-x64/blender.exe');
const localBlender = process.platform === 'win32' && await fs.access(portable).then(()=>true,()=>false);
const blender = process.env.BLENDER_BIN || (localBlender ? portable : 'blender');
await fs.mkdir(path.dirname(target), {recursive: true});
const staging = await fs.mkdtemp(path.join(path.dirname(target), '.premium-'));
try {
  const model = path.join(staging, 'building.glb');
  const verification = path.join(scratch, 'export.json');
  execFileSync(blender, [
    '--background', master, '--python-exit-code', '1', '--python',
    path.join(root, 'blender/scripts/export_premium.py'), '--', raw,
  ], {stdio: 'inherit'});
  execFileSync(process.execPath, [path.join(root, 'scripts/optimize-premium.mjs'), raw, model, verification], {stdio: 'inherit'});
  const layout = path.join(scratch, 'layout.json');
  execFileSync(process.execPath, [path.join(root, 'blender/tools/verify-premium.mjs'), raw, model, layout], {stdio: 'inherit'});
  const summary = JSON.parse(await fs.readFile(verification, 'utf8'));
  summary.sha256 = createHash('sha256').update(await fs.readFile(model)).digest('hex');
  summary.structuralComparison = JSON.parse(await fs.readFile(layout, 'utf8'));
  await fs.mkdir(path.dirname(report), {recursive: true});
  await fs.writeFile(report, JSON.stringify(summary, null, 2));
  const bounce=path.join(scratch,'interior-bounce.jpg');
  if(await fs.access(bounce).then(()=>true,()=>false))await fs.copyFile(bounce,path.join(path.dirname(target),'interior-bounce.jpg'));
  await fs.rename(model, target);
} finally {
  await fs.rm(scratch, {recursive: true, force: true});
  await fs.rm(staging, {recursive: true, force: true});
}
