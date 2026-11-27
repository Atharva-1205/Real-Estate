import bpy,json,sys
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parent.parent
out=root/'output';bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out/'discover_estates_property.glb'))
deps=bpy.context.evaluated_depsgraph_get();checks=[]
for level in [0,1]:
    for k in range(15):
        y=.15+(k+.5)*3.45/15;z=level*2.9+(k+1)*2.9/16
        hit,loc,normal,index,obj,matrix=bpy.context.scene.ray_cast(deps,Vector((.6,y,z+.015)),Vector((0,0,1)),distance=2.05)
        checks.append({'flight':level,'tread':k,'clear':not hit,'obstruction':obj.name if hit else None})
    hit,loc,*_=bpy.context.scene.ray_cast(deps,Vector((.6,3.85,(level+1)*2.9+.10)),Vector((0,0,-1)),distance=.15)
    assert hit and abs(loc.z-((level+1)*2.9+.012))<.02,'Missing upper landing'
assert all(c['clear'] for c in checks),'Round-trip headroom obstruction'
assert not any(o.type in ['CAMERA','LIGHT'] for o in bpy.context.scene.objects),'Unnecessary cameras or lights exported'
report={'openedInBlender':True,'blender':bpy.app.version_string,'meshes':sum(o.type=='MESH' for o in bpy.context.scene.objects),'upperLandingsPresent':True,'stairHeadroomChecks':checks,'camerasAndLightsOmitted':True}
(out/'glb-roundtrip-verification.json').write_text(json.dumps(report,indent=2));print('GLB_ROUNDTRIP_VERIFIED',flush=True)
