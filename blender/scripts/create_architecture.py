import bpy, math
from mathutils import Vector

ROOT = None
CURRENT = None
FLOOR = -1

def collection(name, parent=None):
    c = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(c)
    return c

def activate(c, floor=-1):
    global CURRENT, FLOOR
    CURRENT, FLOOR = c, floor

def register(o, material=None, role='detail'):
    for c in list(o.users_collection): c.objects.unlink(o)
    CURRENT.objects.link(o)
    o['floorIndex'] = FLOOR
    o['role'] = role
    if material: o.data.materials.append(material)
    return o

def box(name, loc, size, mat, bevel=0.008, angle=0, role='detail'):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o=bpy.context.object; o.name=name; o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    # Explicit metric UVs; image maps survive glTF export.
    uv=o.data.uv_layers.active
    for p in o.data.polygons:
        axis=max(range(3),key=lambda i:abs(p.normal[i])); axes=[i for i in range(3) if i!=axis]
        for li in p.loop_indices:
            v=o.data.vertices[o.data.loops[li].vertex_index].co
            uv.data[li].uv=(v[axes[0]],v[axes[1]])
    o.rotation_euler.z=angle
    register(o,mat,role)
    if bevel:
        m=o.modifiers.new('Crafted edge','BEVEL');m.width=min(bevel,min(size)*.2);m.segments=2
        o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    return o

def cylinder(name,loc,radius,depth,mat,vertices=20):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=radius,depth=depth,location=loc)
    o=bpy.context.object;o.name=name;register(o,mat)
    for p in o.data.polygons:p.use_smooth=True
    return o

def ball(name,loc,size,mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,location=loc)
    o=bpy.context.object;o.name=name;o.scale=size;register(o,mat)
    for p in o.data.polygons:p.use_smooth=True
    return o

def rod(name,a,b,r,mat):
    a,b=Vector(a),Vector(b);o=cylinder(name,(a+b)/2,r,(b-a).length,mat)
    o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler();return o

def split_rect(x0,y0,x1,y1,hole):
    if not hole:return [(x0,y0,x1,y1)]
    a,b,c,d=hole;a=max(x0,a);b=max(y0,b);c=min(x1,c);d=min(y1,d)
    if c<=a or d<=b:return [(x0,y0,x1,y1)]
    return [r for r in [(x0,y0,a,y1),(c,y0,x1,y1),(a,y0,c,b),(a,d,c,y1)] if r[2]-r[0]>.0001 and r[3]-r[1]>.0001]

HOLE=(.08,.10,1.14,3.60)

def architecture(plan,mats,root):
    structure=collection('STRUCTURE',root)
    exterior=collection('EXTERIOR_WALLS',structure);interior=collection('INTERIOR_WALLS',structure)
    collection('COLUMNS',structure)
    floors=[]
    for i,f in enumerate(plan['floors']):
        z=i*2.9;c=collection('FLOOR_%02d'%i,root);floors.append(c)
        slab=collection('FLOOR_SLAB_%02d'%i,c);activate(slab,i)
        for n,(x0,y0,x1,y1) in enumerate(split_rect(-.24,-.24,8.04,9.68,HOLE if i else None)):
            box('F%02d_Slab_%d'%(i,n),((x0+x1)/2,(y0+y1)/2,z-.10),(x1-x0,y1-y0,.20),mats['plaster'],0,role='slab')
        rooms=collection('ROOMS_%02d'%i,c);activate(rooms,i)
        for s in f['surfaces']:
            for n,(x0,y0,x1,y1) in enumerate(split_rect(s['x']-s['width']/2,s['z']-s['length']/2,s['x']+s['width']/2,s['z']+s['length']/2,HOLE if i else None)):
                box('F%02d_Finish_%s_%d'%(i,s['roomId'],n),((x0+x1)/2,(y0+y1)/2,z+.006),(x1-x0,y1-y0,.012),mats['wood'] if s['roomId']=='room13' else mats.get(s['finish'],mats['stone']),0,role='landing' if s['roomId'] in ['room10','room71','room112'] and s['x']<1.3 else 'floor')
        for j,w in enumerate(f['walls']):
            activate(exterior if w['thickness']>.2 else interior,i)
            wall_obj=box('F%02d_Wall_%03d'%(i,j),(w['x'],w['z'],z+w['y']),(w['length'],w['thickness'],w['height']),mats['brick'] if w['thickness']>.2 else mats['plaster'],0,-w['angle'],'wall')
            if w['thickness']>.2:
                wall_obj.data.materials.append(mats['plaster'])
                toward=Vector((3.9-w['x'],4.72-w['z'],0))
                for poly in wall_obj.data.polygons:
                    normal=wall_obj.rotation_euler.to_matrix()@poly.normal
                    if normal.dot(toward)>0:poly.material_index=1
            wall_obj.data.materials.append(mats['walltile'])
            tile_slot=len(wall_obj.data.materials)-1
            for poly in wall_obj.data.polygons:
                normal=wall_obj.rotation_euler.to_matrix()@poly.normal
                pt=wall_obj.matrix_world@poly.center+normal*.015
                for room in f['rooms']:
                    b=room.get('bounds')
                    if b and ('bath' in room['name'].lower() or 'shower' in room['name'].lower()) and b['minX']<=pt.x<=b['maxX'] and b['minZ']<=pt.y<=b['maxZ']:poly.material_index=tile_slot
            if w['y']-w['height']/2<.01:
                box('F%02d_Skirting_%03d'%(i,j),(w['x'],w['z'],z+.055),(w['length'],w['thickness']+.018,.11),mats['trim'],.004,-w['angle'])
        doors=collection('DOORS_%02d'%i,c);activate(doors,i)
        for d in f.get('doors',[]):
            a=-d['angle'];dx,dy=math.cos(a),math.sin(a);w,h=d['width'],d['height']
            for sign in [-1,1]:box('F%d_%s_Jamb%d'%(i,d['id'],sign),(d['x']+dx*sign*(w/2-.025),d['z']+dy*sign*(w/2-.025),z+h/2),(.05,d['thickness']+.035,h),mats['trim'],.004,a)
            box('F%d_%s_Lintel'%(i,d['id']),(d['x'],d['z'],z+h-.025),(w,d['thickness']+.035,.05),mats['trim'],.004,a)
            if d['kind']=='open':continue
            # An open panel is exported for Blender renders. Viewer uses the same hinge metadata.
            pivot=bpy.data.objects.new('F%d_%s_Pivot'%(i,d['id']),None);CURRENT.objects.link(pivot);pivot.location=(d['x']-dx*(w/2-.035),d['z']-dy*(w/2-.035),z);pivot.rotation_euler.z=a
            pivot['floorIndex']=i;pivot['role']='doorPivot';pivot['doorId']=d['id'];pivot['baseAngle']=a;pivot['hinge']=1;pivot['swing']=1;pivot['kind']=d['kind']
            panel=box('F%d_%s_Panel'%(i,d['id']),(w/2-.035,0,h/2),(w-.07,.045,h-.04),mats['glass'] if d['kind']=='sliding' else mats['oak'],.008,role='doorPanel');panel.parent=pivot
            for sy in [-.036,.036]:
                handle=rod('F%d_%s_Handle'%(i,d['id']),(w-.20,sy,1.02),(w-.08,sy,1.02),.012,mats['metal']);handle.parent=pivot
            pivot.rotation_euler.z=a+(math.pi/2 if d['kind']!='sliding' else 0)
            if d['kind']=='sliding':panel.location.x+=w*.5
        windows=collection('WINDOWS_%02d'%i,c);activate(windows,i)
        for d in f['windows']:
            a=-d['angle'];dx,dy=math.cos(a),math.sin(a);w,h=d['width'],d['height'];cz=z+d['sill']+h/2
            box('F%d_%s_Glass'%(i,d['id']),(d['x'],d['z'],cz),(w-.09,.018,h-.09),mats['glass'],0,a,'glass')
            for sign in [-1,1]:
                box('F%d_%s_FrameV%d'%(i,d['id'],sign),(d['x']+dx*sign*(w/2-.035),d['z']+dy*sign*(w/2-.035),cz),(.07,.10,h),mats['metal'],.004,a)
                box('F%d_%s_FrameH%d'%(i,d['id'],sign),(d['x'],d['z'],cz+sign*(h/2-.035)),(w,.10,.07),mats['metal'],.004,a)
            box('F%d_%s_Sill'%(i,d['id']),(d['x'],d['z'],z+d['sill']-.025),(w+.09,.32,.05),mats['stone'],.005,a)
            if w>1.2:box('F%d_%s_Mullion'%(i,d['id']),(d['x'],d['z'],cz),(.04,.08,h),mats['metal'],.003,a)
        collection('FURNITURE_%02d'%i,c)
    roof=collection('ROOF',structure);activate(roof,-1)
    box('Roof_Slab',(3.9,4.72,8.60),(8.28,9.92,.20),mats['stone'],.01,role='roof')
    for x in [-.15,7.95]:box('Roof_Parapet',(x,4.72,8.9),(.18,9.92,.40),mats['plaster'],.01,role='roof')
    for y in [-.15,9.59]:box('Roof_Parapet',(3.9,y,8.9),(8.10,.18,.40),mats['plaster'],.01,role='roof')
    site=collection('SITE',root);activate(site,-1)
    box('Site_ground',(3.9,8,-.25),(16,28,.08),mats['outdoor'],0,role='site')
    box('Entrance_path',(1.75,-3.12,-.19),(1.2,5.76,.035),mats['stone'],.004,role='site')
    box('North_patio',(3.9,11.48,-.18),(6,3.6,.05),mats['stone'],.006,role='site')
    return floors


def clean_wall_junctions():
    """Union overlapping interior wall segments so coplanar T-junction faces cannot flicker."""
    c=bpy.data.collections.get('INTERIOR_WALLS')
    for i in range(3):
        walls=[o for o in c.objects if o.type=='MESH' and o.get('role')=='wall' and o.get('floorIndex')==i]
        if len(walls)<2:continue
        base=walls[0];others=walls[1:];operands=collection('Temporary_wall_union')
        for o in others:operands.objects.link(o)
        bpy.ops.object.select_all(action='DESELECT');base.select_set(True);bpy.context.view_layer.objects.active=base
        mod=base.modifiers.new('Continuous wall junctions','BOOLEAN');mod.operation='UNION';mod.solver='EXACT';mod.operand_type='COLLECTION';mod.collection=operands
        bpy.ops.object.modifier_apply(modifier=mod.name)
        for o in others:bpy.data.objects.remove(o,do_unlink=True)
        bpy.data.collections.remove(operands);base.name='F%02d_InteriorWalls'%i
