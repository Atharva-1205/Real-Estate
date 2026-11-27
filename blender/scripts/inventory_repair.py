"""Measure evaluated world geometry for the main property scene. Pass the output JSON path after --."""
import bpy, json, sys, hashlib
from mathutils import Vector
from pathlib import Path
scene=bpy.context.scene;deps=bpy.context.evaluated_depsgraph_get()
def vec(v):return [round(float(x),6) for x in v]
def record(o):
    e=o.evaluated_get(deps);world=e.matrix_world
    points=[world@Vector(p) for p in e.bound_box] if e.type in ('MESH','CAMERA','LIGHT','CURVE') else [world.translation]
    low=Vector([min(p[j] for p in points) for j in range(3)])
    high=Vector([max(p[j] for p in points) for j in range(3)])
    return dict(name=o.name,type=o.type,collections=[c.name for c in o.users_collection],role=o.get('role'),floor=o.get('floorIndex'),
        worldMin=vec(low),worldMax=vec(high),size=vec(high-low),origin=vec(world.translation),worldMatrix=[vec(r) for r in world],
        materials=[s.name for s in o.material_slots] if o.type=='MESH' else [])
file=Path(bpy.data.filepath);records=[record(o) for o in scene.objects]
result=dict(input=str(file),sha256=hashlib.sha256(file.read_bytes()).hexdigest(),blender=bpy.app.version_string,
    mainScene=scene.name,scenes=[s.name for s in bpy.data.scenes],collections=[c.name for c in bpy.data.collections],
    objects=records,slabs=[o for o in records if o['role']=='slab'])
Path(sys.argv[-1]).write_text(json.dumps(result,indent=1))

