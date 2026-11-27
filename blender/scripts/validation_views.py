"""Build a separate inspection scene from the actual repaired stair and clipped copies of the hall decks."""
import bpy, math
from mathutils import Vector
from pathlib import Path

def cut_copy(obj,target,deps,cutter):
    temp=obj.copy();temp.data=obj.data.copy()
    bpy.context.scene.collection.objects.link(temp)
    mod=temp.modifiers.new('Section at hall perimeter','BOOLEAN')
    mod.operation='INTERSECT';mod.solver='EXACT';mod.object=cutter
    bpy.context.view_layer.update()
    data=bpy.data.meshes.new_from_object(temp.evaluated_get(deps),depsgraph=deps,preserve_all_data_layers=True)
    o=bpy.data.objects.new('Section '+obj.name,data);target.objects.link(o)
    o.matrix_world=obj.matrix_world.copy()
    bpy.data.objects.remove(temp,do_unlink=True)
    return o

def make_scene(house):
    scene=bpy.data.scenes.new('Staircase Validation')
    scene['description']='Three hall decks and two stair runs shown in section. The stair objects are linked from the property. Slab and finish copies are clipped to the hall perimeter.'
    def coll(name):
        c=bpy.data.collections.new(name);scene.collection.children.link(c);return c
    decks=[coll('Validation - Hall %02d'%i) for i in range(3)]
    runs=[coll('Validation - Run %02d to %02d'%(i,i+1)) for i in range(2)]
    guards=[coll('Validation - Edge guard %02d'%i) for i in (1,2)]
    gear=coll('Validation - Studio')
    for o in bpy.data.collections['STAIRCASE_CORE'].objects:
        (guards if o['role']=='guard' else runs)[o['flight']].objects.link(o)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(1.14,2.40,3))
    cutter=bpy.context.object;cutter.dimensions=(2.52,5.04,9)
    bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get()
    for i in range(3):
        for name in (['F00_Slab_0','F00_Finish_room10_0'] if i==0 else [f'F{i:02}_Slab_Stairwell',f'F{i:02}_Hall_and_Arrival']):
            cut_copy(bpy.data.objects[name],decks[i],deps,cutter)
    bpy.data.objects.remove(cutter,do_unlink=True)
    # Matte dark studio ground makes the through-openings legible in the orthographic views.
    matte=bpy.data.materials.new('Validation | Charcoal backdrop');matte.diffuse_color=(.055,.070,.075,1)
    me=bpy.data.meshes.new('Validation backdrop');me.from_pydata([(-200,-200,-.24),(200,-200,-.24),(200,200,-.24),(-200,200,-.24)],[],[(0,1,2,3)])
    o=bpy.data.objects.new('Studio ground',me);gear.objects.link(o);me.materials.append(matte)
    def camera(name,loc,target,scale):
        d=bpy.data.cameras.new(name);d.type='ORTHO';d.ortho_scale=scale;d.clip_end=200
        o=bpy.data.objects.new(name,d);gear.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
        return o
    for lvl in range(2):
        h=2.9*lvl
        camera('Inspect - Connection %d to %d'%(lvl,lvl+1),(-8,-2.7,5.65+h),(1.04,2.34,1.85+h),6.25)
    camera('Inspect - Complete cutaway',(-10,-3.4,7.60),(.99,2.32,3.19),8.65)
    for i in range(3):
        # Set roll explicitly so north is up.
        cam=camera('Inspect - Plan %02d'%i,(1.14,2.4,15),(1.14,2.4,0),5.88)
        cam.rotation_euler=(0,0,0)
    scene.camera=bpy.data.objects['Inspect - Complete cutaway']
    scene.world=bpy.data.worlds.new('Validation overcast studio');scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.65,.70,.75,1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value=.6
    for name,loc,power,size,col in [('Softbox west',(-4,-2,10),1600,6,(1,.88,.75)),('Softbox northeast',(4,6,9),1200,5,(.82,.9,1))]:
        d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;d.color=col
        l=bpy.data.objects.new(name,d);gear.objects.link(l);l.location=loc;l.rotation_euler=(Vector((1,2,3))-l.location).to_track_quat('-Z','Y').to_euler()
    scene.render.engine='CYCLES';scene.cycles.samples=14;scene.cycles.use_denoising=True;scene.cycles.max_bounces=4
    scene.render.resolution_x=800;scene.render.resolution_y=800;scene.render.resolution_percentage=100;scene.view_settings.view_transform='AgX'
    scene.render.image_settings.file_format='PNG'
    return scene

def render_views(out):
    house=bpy.context.scene;scene=bpy.data.scenes['Staircase Validation']
    def render(s,cam,name):
        s.camera=bpy.data.objects[cam];s.render.filepath=str(out/(name+'.png'));bpy.ops.render.render(scene=s.name,write_still=True)
        print('VALIDATION_RENDER',name,flush=True)
    house.render.resolution_x=980;house.render.resolution_y=750;house.cycles.samples=16
    render(house,'01-exterior','01-complete-building')
    children=scene.view_layers[0].layer_collection.children
    def show(decks,runs,guards):
        for c in children:
            n=c.name
            if 'Hall ' in n:c.exclude=int(n[-2:]) not in decks
            if 'Run ' in n:c.exclude=int(n[-2:])-1 not in runs
            if 'Edge guard ' in n:c.exclude=int(n[-2:]) not in guards
    for i in (0,1):
        show([i,i+1],[i],[i+1])
        render(scene,f'Inspect - Connection {i} to {i+1}',f'0{i+2}-connection-{i}-to-{i+1}')
    show([0,1,2],[0,1],[1,2]);render(scene,'Inspect - Complete cutaway','04-complete-cutaway')
    for i in range(3):
        # Upper plans look directly through the arrival opening at the descending treads.
        show([i],[max(0,i-1)],[i] if i else [])
        render(scene,f'Inspect - Plan {i:02}',f'0{i+5}-plan-floor-{i:02}')
    show([2],[],[]);render(scene,'Inspect - Plan 02','08-through-opening')
    # Inspect the entrance and upper exit inside the complete furnished house with all walls present.
    house.render.resolution_x=860;house.render.resolution_y=650
    for name,loc,target,lens in [
        ('09-ground-boarding',(2.12,2.88,1.52),(.93,.72,.75),20),
        ('10-first-floor-exit',(2.10,4.57,4.46),(.56,3.43,3.40),19)]:
        data=bpy.data.cameras.new(name);data.lens=lens;data.clip_start=.025
        cam=bpy.data.objects.new(name,data);house.collection.objects.link(cam);cam.location=loc
        cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler()
        render(house,name,name)
if __name__=='__main__':
    render_views(Path(bpy.data.filepath).parent/'staircase_validation')

