import {Vector4,type Texture,type MeshStandardMaterial} from 'three';
import type {Floor} from '@/types/property';

export function lightingUrl(floor:Floor){
  let hash=2166136261;const source=JSON.stringify({walls:floor.walls,furniture:floor.furniture,windows:floor.windows,rooms:floor.rooms,height:floor.height,bounds:floor.bounds,doors:floor.doors});
  for(let i=0;i<source.length;i++)hash=Math.imul(hash^source.charCodeAt(i),16777619)>>>0;
  return `/visualization/lighting/${hash.toString(16)}.png`;
}

// Offline window-driven diffuse irradiance and occlusion, trilinearly interpolated
// between six height slices. Dynamic doors intentionally use real-time shadows.
export function architecturalShading(material:MeshStandardMaterial,{floor,bake,elevation=0,scale}:{floor:Floor;bake:Texture;elevation?:number;scale?:number[]}){
  const b=floor.bounds;
  material.onBeforeCompile=shader=>{
    shader.uniforms.bakedIrradiance={value:bake};
    shader.uniforms.bakeBounds={value:new Vector4(b.minX,b.minZ,b.maxX-b.minX,b.maxZ-b.minZ)};
    shader.uniforms.bakeHeight={value:floor.height};shader.uniforms.floorElevation={value:elevation};
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vBakePosition;');
    const world=`vec4 architecturalPosition=vec4(transformed,1.0);
      #ifdef USE_INSTANCING
        architecturalPosition=instanceMatrix*architecturalPosition;
      #endif
      architecturalPosition=modelMatrix*architecturalPosition;
      vBakePosition=architecturalPosition.xyz;`;
    const uv=scale?`vec3 architecturalScale=vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
      #ifdef USE_INSTANCING
        architecturalScale*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      #endif
      vec3 metricPosition=transformed*architecturalScale;
      vec3 an=abs(objectNormal);
      vec2 metricUv=an.y>max(an.x,an.z)?metricPosition.xz:(an.x>an.z?metricPosition.zy:metricPosition.xy);
      metricUv/=vec2(${scale[0].toFixed(5)},${scale[1].toFixed(5)});
      #ifdef USE_MAP
        vMapUv=metricUv;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv=metricUv;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv=metricUv;
      #endif
      #ifdef USE_METALNESSMAP
        vMetalnessMapUv=metricUv;
      #endif
      #ifdef USE_AOMAP
        vAoMapUv=metricUv;
      #endif`:'';
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`${world}\n${uv}\n#include <project_vertex>`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vBakePosition;
      uniform sampler2D bakedIrradiance;
      uniform vec4 bakeBounds;
      uniform float bakeHeight;
      uniform float floorElevation;
      vec4 sampleIrradiance(){
        vec2 p=clamp((vBakePosition.xz-bakeBounds.xy)/bakeBounds.zw,0.0,1.0);
        float y=clamp((vBakePosition.y-floorElevation)/bakeHeight,0.02,0.98);
        float h=y<0.2?(y-0.02)/0.18:(y>0.8?4.0+(y-0.8)/0.18:y*5.0);
        float lo=floor(h),hi=min(5.0,lo+1.0);
        vec2 uv=vec2((0.5+p.x*31.0)/192.0,(0.5+p.y*31.0)/32.0);
        return mix(texture2D(bakedIrradiance,uv+vec2(lo/6.0,0.0)),texture2D(bakedIrradiance,uv+vec2(hi/6.0,0.0)),fract(h));
      }`);
    if(material.userData.paintedPlaster)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb=mix(vec3(0.86,0.84,0.79),diffuseColor.rgb,0.10);');
    if(material.userData.softTextile)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb=mix(diffuse,diffuseColor.rgb,0.18);');
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>
      vec4 bakedLight=sampleIrradiance();
      irradiance+=bakedLight.rgb*2.0;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
      reflectedLight.indirectDiffuse*=mix(0.4,1.0,bakedLight.a);`);
  };
  material.customProgramCacheKey=()=>`architectural-v3-${scale?.join(',')||'authored'}-${!!material.userData.paintedPlaster}-${!!material.userData.softTextile}`;
  return material;
}
