"""Bake shared UV1 contact and diffuse bounce atlases for walls and the living rug."""
import bpy
import numpy as np
import sys
from collections import defaultdict
from pathlib import Path

root=Path(__file__).resolve().parents[2]
scene=bpy.context.scene
scratch=root/'.sites-runtime'
target=Path(sys.argv[sys.argv.index('--')+1]).resolve()
bpy.context.preferences.filepaths.save_version=0
objects=[o for o in scene.objects if o.type=='MESH' and
         ((o.get('role')=='wall' and len(o.material_slots)>1) or 'room13 furniture wool-loop' in o.name)]
bpy.ops.object.select_all(action='DESELECT')
variants={}
for obj in objects:
    obj.select_set(True)
    if obj.data.users>1:obj.data=obj.data.copy()
    assert len(obj.data.uv_layers)==1, obj.name
    obj.data.uv_layers.new(name='Baked room lighting')
    obj.data.uv_layers.active_index=1
    obj.data.uv_layers[0].active_render=True
    for slot in obj.material_slots:
        original=slot.material
        if original not in variants:
            m=original.copy()
            m.name=original.name+' | baked daylight'
            m['indirectUV']=1
            variants[original]=m
        slot.material=variants[original]
bpy.context.view_layer.objects.active=objects[0]
# Each planar wall elevation gets a continuous chart. Smart projection fragments
# the recovered triangulated walls into tiny islands, which bleed at lower mips.
charts=defaultdict(list)
for obj in objects:
    normal_matrix=obj.matrix_world.to_3x3().inverted().transposed()
    for f in obj.data.polygons:
        normal=normal_matrix@f.normal
        axis=max(range(3),key=lambda i:abs(normal[i]))
        axes=[i for i in range(3) if i!=axis]
        center=obj.matrix_world@f.center
        key=(obj.name,axis,normal[axis]>0,round(center[axis]*12))
        for i in f.loop_indices:
            p=obj.matrix_world@obj.data.vertices[obj.data.loops[i].vertex_index].co
            charts[key].append((obj,i,p[axes[0]],p[axes[1]]))
rects=[]
for points in charts.values():
    u,v=np.array([(p[2],p[3]) for p in points]).T
    rects.append((points,u.min(),v.min(),max(.02,np.ptp(u)),max(.02,np.ptp(v))))
rects.sort(key=lambda r:-r[4])
size=1536
def pack(density):
    x=y=h=0
    placements=[]
    for _,_,_,w,height in rects:
        width=int(np.ceil(w*density))+17
        tall=int(np.ceil(height*density))+17
        if x+width>size:x=0;y+=h;h=0
        if y+tall>size:return None
        placements.append((x+8,y+8))
        x+=width;h=max(h,tall)
    return placements
density=90
while not (placements:=pack(density)):density-=1
for (points,u,v,_,_),(left,bottom) in zip(rects,placements):
    for obj,i,x,y in points:
        obj.data.uv_layers[1].data[i].uv=((left+(x-u)*density)/size,(bottom+(y-v)*density)/size)

scene.cycles.samples=32
scene.cycles.max_bounces=4
scene.render.bake.margin=7
scene.render.bake.margin_type='EXTEND'
def bake_image(name,kind,passes):
    image=bpy.data.images.new(name,size,size,alpha=True,float_buffer=True)
    if kind=='EMIT':image.colorspace_settings.name='Non-Color'
    for m in variants.values():
        node=m.node_tree.nodes.new('ShaderNodeTexImage')
        node.image=image
        m.node_tree.nodes.active=node
    result=bpy.ops.object.bake(type=kind,pass_filter=passes,uv_layer='Baked room lighting')
    if result!={'FINISHED'}:raise RuntimeError('Bake failed: '+name)
    for m in variants.values():m.node_tree.nodes.remove(m.node_tree.nodes.active)
    return image

def filter_bake(image, radius, occlusion=False):
    values=np.empty(size*size*4,dtype=np.float32)
    image.pixels.foreach_get(values)
    rgba=values.reshape(size,size,4)
    alpha=rgba[:,:,3:4]
    # Normalized convolution avoids sampling the black unoccupied atlas gutters.
    def box(a):
        padded=np.pad(a,((radius,radius),(radius,radius),(0,0)),mode='edge')
        integral=np.pad(padded,((1,0),(1,0),(0,0))).cumsum(0,dtype=np.float64).cumsum(1)
        n=radius*2+1
        return integral[n:,n:]-integral[:-n,n:]-integral[n:,:-n]+integral[:-n,:-n]
    weight=box(alpha)
    rgb=box(np.clip(rgba[:,:,:3],0,1.3)*alpha)/np.maximum(.001,weight)
    rgba[:,:,:3]=np.where(weight>.01,.60+.40*rgb,1) if occlusion else rgb
    rgba[:,:,3]=1
    image.pixels.foreach_set(values)
    image.update()

def write_image(image,path,fmt):
    settings=scene.view_settings
    original=settings.view_transform,settings.exposure,scene.render.image_settings.file_format
    settings.view_transform='Standard'
    settings.exposure=0
    scene.render.image_settings.file_format=fmt
    image.save_render(str(path),scene=scene)
    settings.view_transform,settings.exposure,scene.render.image_settings.file_format=original

indirect=bake_image('Diffuse interreflection','DIFFUSE',{'INDIRECT'})
filter_bake(indirect,4)
destination=scratch/'interior-bounce.jpg'
write_image(indirect,destination,'JPEG')
packed=bpy.data.images.load(str(destination))
packed.use_fake_user=True
packed.pack()

outputs={}
for m in variants.values():
    tree=m.node_tree
    output=next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL')
    outputs[m]=output.inputs['Surface'].links[0].from_socket
    ao=tree.nodes.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value=.82
    ao.samples=16
    emit=tree.nodes.new('ShaderNodeEmission')
    tree.links.new(ao.outputs['Color'],emit.inputs['Color'])
    tree.links.new(emit.outputs[0],output.inputs['Surface'])
scene.cycles.samples=2
ao=bake_image('Near-field occlusion','EMIT',{'EMIT'})
filter_bake(ao,2,True)
ao_path=scratch/'Room contact.png'
scene.view_settings.view_transform='Standard'
scene.view_settings.exposure=0
# AO is linear data; bypass the display transform when writing it.
ao.filepath_raw=str(ao_path)
ao.file_format='PNG'
values=np.empty(len(ao.pixels),dtype=np.float32)
ao.pixels.foreach_get(values)
if values[::4].max()<.1:raise RuntimeError('Empty occlusion bake')
ao.save()
ao_tex=bpy.data.images.load(str(ao_path))
ao_tex.colorspace_settings.name='Non-Color'
for m in variants.values():
    tree=m.node_tree
    out=next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL')
    tree.links.new(outputs[m],out.inputs['Surface'])
    for n in list(tree.nodes):
        if n.type in ('AMBIENT_OCCLUSION','EMISSION'):tree.nodes.remove(n)
    group=next((n for n in tree.nodes if n.type=='GROUP' and n.inputs.get('Occlusion')),None)
    if not group:
        template=next(n for ma in bpy.data.materials if ma.use_nodes for n in ma.node_tree.nodes
                      if n.type=='GROUP' and n.inputs.get('Occlusion'))
        group=tree.nodes.new('ShaderNodeGroup')
        group.node_tree=template.node_tree
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.image=ao_tex
    uv=tree.nodes.new('ShaderNodeUVMap')
    uv.uv_map='Baked room lighting'
    tree.links.new(uv.outputs[0],tex.inputs[0])
    tree.links.new(tex.outputs[0],group.inputs['Occlusion'])
for obj in objects:
    obj.data.uv_layers.active_index=0
    obj.data.uv_layers[0].active_render=True
scene.view_settings.view_transform='AgX'
scene.view_settings.exposure=.35
scene.cycles.samples=48
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(target),compress=True)
