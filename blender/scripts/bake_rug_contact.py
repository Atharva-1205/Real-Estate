"""Sample area-light visibility on the flatweave at its own texel density."""
import bpy
import numpy as np
from pathlib import Path

scene=bpy.context.scene
rug=bpy.data.objects['L0 room13 furniture wool-loop']
scratch=Path(__file__).resolve().parents[2]/'.sites-runtime'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.mesh.primitive_plane_add(size=1,location=(5.60,6.74,.024))
receiver=bpy.context.object
receiver.scale=(2.10,1.65,1)
white=bpy.data.materials.new('Irradiance receiver')
white.use_nodes=True
white.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(1,1,1,1)
receiver.data.materials.append(white)
node=white.node_tree.nodes.new('ShaderNodeTexImage')
rug.hide_render=True
def irradiance(name):
    image=bpy.data.images.new(name,384,302,float_buffer=True)
    node.image=image
    white.node_tree.nodes.active=node
    bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=4)
    result=np.empty(384*302*4,dtype=np.float32)
    image.pixels.foreach_get(result)
    return result.reshape(302,384,4)[:,:,:3].mean(axis=2)

scene.cycles.samples=48
scene.cycles.max_bounces=4
full=irradiance('Furnished')
# Both the original scanned frame and the applied stone top intercept daylight.
occluders=[bpy.data.objects[n] for n in ['L0 room13 furniture modern_coffee_table_01','Living room | calacatta']]
for obj in occluders:obj.hide_render=True
clear=irradiance('Unobstructed')
for obj in occluders:obj.hide_render=False
rug.hide_render=False
bpy.data.objects.remove(receiver,do_unlink=True)

def smooth(a):
    p=np.pad(a,3,mode='edge')
    return sum(p[j:j+302,i:i+384] for j in range(7) for i in range(7))/49
factor=np.clip(smooth(full)/np.maximum(smooth(clear),.001),.17,1)
image=bpy.data.images.new('Flatweave contact visibility',384,302,alpha=False)
image.colorspace_settings.name='Non-Color'
pixels=np.ones((302,384,4),dtype=np.float32)
pixels[:,:,:3]=factor[:,:,None]
image.pixels.foreach_set(pixels.ravel())
image.filepath_raw=str(scratch/'Flatweave contact.png')
image.file_format='PNG'
image.save()
image.pack()
m=rug.data.materials[0]
if 'indirectUV' in m:del m['indirectUV']
group=next(n for n in m.node_tree.nodes if n.type=='GROUP' and n.inputs.get('Occlusion'))
tex=m.node_tree.nodes.new('ShaderNodeTexImage')
tex.image=image
uv=m.node_tree.nodes.new('ShaderNodeUVMap')
uv.uv_map=rug.data.uv_layers[0].name
m.node_tree.links.new(uv.outputs['UV'],tex.inputs[0])
m.node_tree.links.new(tex.outputs['Color'],group.inputs['Occlusion'])

# Give Three a local bounding volume for each planting rather than submitting
# the entire garden for every window and transmission pass.
centers=[(-2.5,6.1),(-2.7,9.8),(10.2,6.6),(2.8,12.4)]
for obj in list(scene.objects):
    if obj.get('role')!='landscape':continue
    mesh=obj.data
    groups=[[] for _ in centers]
    for face in mesh.polygons:
        p=face.center
        index=min(range(len(centers)),key=lambda i:(centers[i][0]-p.x)**2+(centers[i][1]-p.y)**2)
        groups[index].append(face)
    for i,faces in enumerate(groups):
        if not faces:continue
        vertices=sorted({v for face in faces for v in face.vertices})
        remap={v:j for j,v in enumerate(vertices)}
        part=bpy.data.meshes.new(mesh.name+' | bed '+str(i+1))
        part.from_pydata([mesh.vertices[v].co[:] for v in vertices],[],[tuple(remap[v] for v in f.vertices) for f in faces])
        part.materials.append(mesh.materials[0])
        uv=part.uv_layers.new(name=mesh.uv_layers[0].name)
        for poly,original in zip(part.polygons,faces):
            poly.use_smooth=original.use_smooth
            for new,old in zip(poly.loop_indices,original.loop_indices):
                uv.data[new].uv=mesh.uv_layers[0].data[old].uv
        copy=obj.copy()
        copy.data=part
        copy.name=part.name
        obj.users_collection[0].objects.link(copy)
    bpy.data.objects.remove(obj,do_unlink=True)
scene.cycles.samples=48
bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath,compress=True)
