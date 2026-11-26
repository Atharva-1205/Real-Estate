import fs from 'node:fs/promises';
import path from 'node:path';

// Next 16.4's client requests flattened segment-cache names, while its Windows
// exporter writes nested segment directories. Keep both paths in the static export.
const root=path.resolve('out');
async function visit(directory){
  for(const entry of await fs.readdir(directory,{withFileTypes:true})){
    const file=path.join(directory,entry.name);
    if(entry.isDirectory())await visit(file);
    else if(entry.name.endsWith('.txt')){
      const parts=path.relative(root,file).split(path.sep),index=parts.findIndex(p=>p.startsWith('__next.'));
      if(index>=0&&index<parts.length-1)await fs.copyFile(file,path.join(root,...parts.slice(0,index),parts.slice(index).join('.')));
    }
  }
}
await visit(root);
