"""Export the repaired property from its main scene, keeping runs and floor guards addressable."""
import bpy
from pathlib import Path
from collections import defaultdict

file=Path(bpy.data.filepath)
assert file.stem.endswith('_repaired')
scene=bpy.context.scene
assert scene.name!='Staircase Validation'
# Work on an expendable in-memory copy. The saved editable file keeps individual pickets and treads.
validation=bpy.data.scenes['Staircase Validation']
bpy.data.scenes.remove(validation)
def empty(name,parent=None):
    o=bpy.data.objects.new(name,None);scene.collection.objects.link(o);o.parent=parent;return o
root=empty('PROPERTY');core=empty('STAIRCASE_CORE',root)
floors={i:empty('FLOOR_%02d'%i,root) for i in range(3)}
runs={i:empty('Flight_%02d_to_%02d'%(i,i+1),core) for i in range(2)}
for i,o in runs.items():o['connects']=[i,i+1]
groups=defaultdict(list)
for o in list(scene.objects):
    if o.type!='MESH' or (o.parent and o.parent.get('role')=='doorPivot'):continue
    key=(o.get('floorIndex',-1),o.get('role','detail'),o.get('flight',-1),tuple(s.name for s in o.material_slots))
    groups[key].append(o)
for (floor,role,flight,mats),objects in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:o.hide_set(False);o.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    bpy.ops.object.convert(target='MESH')
    if len(bpy.context.selected_objects)>1:bpy.ops.object.join()
    o=bpy.context.object
    o.name=(f'Run{flight:02}' if flight>=0 else f'F{floor:02}')+'_'+role+'_'+'_'.join(mats)
    mat=o.matrix_world.copy();o.parent=runs[flight] if flight>=0 else floors.get(floor,root);o.matrix_world=mat
    o['floorIndex']=floor;o['role']=role
for o in list(scene.objects):
    if o.get('role')=='doorPivot':
        mat=o.matrix_world.copy();o.parent=floors[o['floorIndex']];o.matrix_world=mat
bpy.ops.object.select_all(action='DESELECT')
for o in scene.objects:
    if o.type in ('MESH','EMPTY'):o.hide_set(False);o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(file.with_suffix('.glb')),export_format='GLB',use_selection=True,
    export_extras=True,export_yup=True,export_apply=True,export_cameras=False,export_lights=False,export_image_format='AUTO')

