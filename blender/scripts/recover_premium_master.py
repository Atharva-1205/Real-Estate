"""Recover the premium scene once. The saved master is the source for subsequent exports."""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Quaternion, Vector

sys.dont_write_bytecode = True
scripts = Path(__file__).resolve().parent
sys.path.insert(0, str(scripts))
from setup_lighting import setup_lighting

root = scripts.parents[1]
source, pose_path, output = map(Path, sys.argv[sys.argv.index("--") + 1:])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.import_scene.gltf(filepath=str(source.resolve()), import_pack_images=True)
scene = bpy.context.scene
scene.name = "Discover Estates | Premium"
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 1
asset = bpy.data.collections.new("Premium building")
scene.collection.children.link(asset)

def organize(obj, collection):
    # Mirror semantic empties in the outliner without altering parent transforms.
    if obj.type == 'EMPTY' and (obj.name.startswith(('FLOOR', 'room', 'Flight', 'STAIR'))):
        group = bpy.data.collections.new(obj.name)
        collection.children.link(group)
        collection = group
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    collection.objects.link(obj)
    for child in list(obj.children):
        organize(child, collection)

for obj in [obj for obj in scene.objects if obj.parent is None]:
    organize(obj, asset)
plan = json.loads((root / 'public/plans/three-storey-house.json').read_text())
setup_lighting(scene.collection, plan, root / 'blender/assets')
pose = json.loads(pose_path.read_text())
rotation = Quaternion((pose['quaternion'][3], *pose['quaternion'][:3]))
def to_blender(vector):
    return Vector((vector.x, vector.z, vector.y))
direction = to_blender(rotation @ Vector((0, 0, -1)))
up = to_blender(rotation @ Vector((0, 1, 0)))
from mathutils import Matrix
camera = bpy.data.objects.new("Matched living room", bpy.data.cameras.new("Browser perspective"))
scene.collection.objects.link(camera)
camera.location = to_blender(Vector(pose['position']))
camera.rotation_euler = Matrix((direction.cross(up).normalized(), up, -direction)).transposed().to_euler()
camera.data.sensor_fit = 'VERTICAL'
camera.data.lens = camera.data.sensor_height / (2 * math.tan(math.radians(pose['verticalFov']) / 2))
scene.camera = camera
scene.render.resolution_x, scene.render.resolution_y = pose['width'], pose['height']
scene.cycles.samples = 48
# The viewer reflects glTF Z. Match its handedness after the pinhole projection.
scene.use_nodes = True
tree = scene.node_tree
flip = tree.nodes.new('CompositorNodeFlip')
flip.axis = 'X'
tree.links.new(tree.nodes.get('Render Layers').outputs['Image'], flip.inputs['Image'])
tree.links.new(flip.outputs['Image'], tree.nodes.get('Composite').inputs['Image'])
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        area.spaces.active.region_3d.view_perspective = 'CAMERA'
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.file.pack_all()
output.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(output.resolve()), compress=True)
