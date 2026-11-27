import bpy,json
from pathlib import Path

def export_glb(output):
    # Keep the editable .blend detailed; batch static export meshes by floor, role and material.
    groups={};deps=bpy.context.evaluated_depsgraph_get()
    for o in list(bpy.context.scene.objects):
        if o.type!='MESH':continue
        parent=o.parent
        if parent and parent.get('role')=='doorPivot':continue
        key=(o.get('floorIndex',-1),o.get('role','detail'),tuple(m.name for m in o.data.materials))
        groups.setdefault(key,[]).append(o)
    for (floor,role,materials),objects in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in objects:o.select_set(True)
        bpy.context.view_layer.objects.active=objects[0]
        bpy.ops.object.convert(target='MESH')
        if len(bpy.context.selected_objects)>1:bpy.ops.object.join()
        o=bpy.context.object;o.name='F%02d_%s_%s'%(floor,role,'_'.join(materials));o['floorIndex']=floor;o['role']=role
        matrix=o.matrix_world.copy();o.parent=None;o.matrix_world=matrix
    # Export an explicit hierarchy instead of Blender-only collections.
    root=bpy.data.objects.new('PROPERTY',None);bpy.context.scene.collection.objects.link(root)
    levels={}
    for i in [-1,0,1,2]:
        p=bpy.data.objects.new('STAIRCASE_CORE' if i<0 else 'FLOOR_%02d'%i,None);bpy.context.scene.collection.objects.link(p);p.parent=root;levels[i]=p
    for o in list(bpy.context.scene.objects):
        if o in [root,*levels.values()] or o.type not in ['MESH','EMPTY']:continue
        if o.parent and o.parent.get('role')=='doorPivot':continue
        matrix=o.matrix_world.copy();o.parent=levels.get(o.get('floorIndex',-1),levels[-1]);o.matrix_world=matrix
    bpy.ops.object.select_all(action='DESELECT')
    for o in bpy.context.scene.objects:
        if o.type in ['MESH','EMPTY']:o.hide_set(False);o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(Path(output)/'discover_estates_property.glb'),export_format='GLB',use_selection=True,export_extras=True,export_yup=True,export_apply=True,export_cameras=False,export_lights=False,export_image_format='AUTO')

def validate_scene(output):
    scene=bpy.context.scene;deps=bpy.context.evaluated_depsgraph_get();from mathutils import Vector
    checks=[]
    # Rays at every tread verify the next slab is absent and the upper stair is high enough.
    for floor in [0,1]:
        for k in range(15):
            y=.15+(k+.5)*3.45/15;z=floor*2.9+(k+1)*2.9/16
            hit,loc,normal,index,obj,matrix=scene.ray_cast(deps,Vector((.6,y,z+.015)),Vector((0,0,1)),distance=2.05)
            checks.append({'flight':floor,'tread':k,'headroom2m':not hit,'obstruction':obj.name if hit else None})
    report={'blender':bpy.app.version_string,'objects':len(scene.objects),'meshObjects':sum(o.type=='MESH' for o in scene.objects),'headroomChecks':checks,'headroomPassed':all(c['headroom2m'] for c in checks),'floorElevations':[0,2.9,5.8],'stairwellVoid':[.08,.10,1.14,3.6]}
    Path(output,'geometry-verification.json').write_text(json.dumps(report,indent=2));assert report['headroomPassed'],'Stair headroom failed: '+str([c for c in checks if not c['headroom2m']])
