import {KTX2Loader} from 'three/examples/jsm/loaders/KTX2Loader.js';
import type {WebGLRenderer} from 'three';

// A transcoder belongs to its renderer's capabilities; cached GLTF/textures share it.
const transcoders=new WeakMap<WebGLRenderer,KTX2Loader>();
export function textureLoader(gl:WebGLRenderer){
  let loader=transcoders.get(gl);
  if(!loader){loader=new KTX2Loader().setTranscoderPath('/visualization/basis/').setWorkerLimit(2).detectSupport(gl);transcoders.set(gl,loader);}
  return loader;
}
