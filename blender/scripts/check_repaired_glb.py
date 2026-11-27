"""Fresh-process glTF reimport and seam, support, clearance, and embedded asset checks."""
from pathlib import Path
import bpy,sys,json,struct,hashlib
from mathutils import Vector
path=Path(sys.argv[-1]).resolve();qa=path.parent/'staircase_validation'
data=path.read_bytes();magic,ver,size,n,typ=struct.unpack_from('<4sIIII',data)
assert magic==b'glTF' and ver==2 and size==len(data)
gltf=json.loads(data[20:20+n]);assert len(gltf['scenes'])==1
assert all('bufferView' in im for im in gltf.get('images',[]))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(path))
scene=bpy.context.scene;deps=bpy.context.evaluated_depsgraph_get()
route=json.loads((qa/'geometry-checks.json').read_text())['route']
errors=[];heights=[];body=0
def cast(p,d,l):
    hit,v,normal,idx,o,m=scene.ray_cast(deps,Vector(p),Vector(d),distance=l)
    return (v,o.name) if hit else (None,None)
for k,(level,segment,x,y,z,support,_,__) in enumerate(route):
    foot,hit=cast((x,y,z+.03),(0,0,-1),.07)
    if foot is None or abs(foot.z-z)>.002:errors.append(['support',k,hit])
    top,hit=cast((x,y,z+.004),(0,0,1),16)
    if top is not None:
        heights.append(top.z-z)
        if top.z-z<2.05:errors.append(['clearance',k,hit])
    if k and not (segment=='east aisle' and route[k-1][1]!='east aisle'):
        p=Vector(route[k-1][2:5]);d=Vector((x,y,z))-p
        if d.length>.0001:
            for h in (.24,.65,1.1,1.65,2.04):
                v,hit=cast(p+Vector((0,0,h)),d.normalized(),d.length);body+=1
                if v is not None:errors.append(['body',k,hit])
names=[o.name for o in scene.objects]
assert all(name in names for name in ('PROPERTY','FLOOR_00','FLOOR_01','FLOOR_02','Flight_00_to_01','Flight_01_to_02'))
assert not any(o.type in ('CAMERA','LIGHT') or o.name.startswith('Validation') for o in scene.objects)
res=dict(glb=path.name,sha256=hashlib.sha256(data).hexdigest(),bytes=size,blender=bpy.app.version_string,
    importedMeshes=sum(o.type=='MESH' for o in scene.objects),gltfScenes=len(gltf['scenes']),materials=len(gltf['materials']),
    embeddedImages=len(gltf['images']),routeSamples=len(route),bodySweepSegments=body,minimumHeadroom=min(heights),
    separateRunNodes=True,validationStudioOmitted=True,failures=errors)
(qa/'glb-roundtrip.json').write_text(json.dumps(res,indent=2));print('ROUNDTRIP',res,flush=True)
assert not errors

