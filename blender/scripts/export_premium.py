"""Export only the editable architectural collection. Keep preview cameras and lights in Blender."""
import bpy
import sys
from pathlib import Path

destination = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
collection = bpy.data.collections['Premium building']
if bpy.context.scene.get('atelierRevision'):
    bounce=bpy.data.images['interior-bounce.jpg']
    (destination.parent/'interior-bounce.jpg').write_bytes(bounce.packed_file.data)
bpy.ops.object.select_all(action='DESELECT')
for obj in collection.all_objects:
    obj.select_set(True)
result = bpy.ops.export_scene.gltf(
    filepath=str(destination), export_format='GLB', use_selection=True, export_yup=True,
    export_extras=True, export_cameras=False, export_lights=False, export_image_format='AUTO',
)
if result != {'FINISHED'}:
    raise RuntimeError(f'GLB export failed: {result}')
