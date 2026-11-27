import bpy,math
from mathutils import Vector
from pathlib import Path
import create_architecture as a

def area(name,loc,target,power,size,color=(1,.87,.70)):
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;d.color=color;o=bpy.data.objects.new(name,d);a.CURRENT.objects.link(o);o.location=loc;o.visible_camera=False;o.visible_glossy=False;o.visible_transmission=False;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler();return o

def setup_lighting(root,plan,assets):
    a.activate(a.collection('LIGHTING',root))
    scene=bpy.context.scene;world=bpy.data.worlds.new('Daylight environment');world.use_nodes=True;scene.world=world
    p=Path(assets)/'textures'/'garden.hdr'
    if p.exists():
        env=world.node_tree.nodes.new('ShaderNodeTexEnvironment');env.image=bpy.data.images.load(str(p));world.node_tree.links.new(env.outputs['Color'],world.node_tree.nodes['Background'].inputs['Color'])
    world.node_tree.nodes['Background'].inputs['Strength'].default_value=.25
    sun=bpy.data.lights.new('Late morning sun','SUN');sun.energy=2;sun.angle=.12;o=bpy.data.objects.new('Late morning sun',sun);a.CURRENT.objects.link(o);o.rotation_euler=(math.radians(25),math.radians(-25),math.radians(-30))
    for i,f in enumerate(plan['floors']):
        for w in f['windows']:
            v=Vector((3.9-w['x'],4.72-w['z'],0)).normalized();loc=(w['x']+v.x*.18,w['z']+v.y*.18,i*2.9+w['sill']+w['height']/2)
            area('Window daylight',loc,(w['x']+v.x,w['z']+v.y,loc[2]-.2),60*w['width']*w['height'],max(.6,w['width']),(1,.93,.82))
        for r in f['rooms']:area('Interior soft light',(r['x'],r['z'],i*2.9+2.58),(r['x'],r['z'],i*2.9),65 if 'bed' in r['name'].lower() else 95,1.2)
    scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=True;scene.cycles.max_bounces=5
    scene.render.resolution_x=1000;scene.render.resolution_y=750;scene.render.resolution_percentage=100
    scene.view_settings.view_transform='AgX';scene.view_settings.exposure=.35
    scene.render.image_settings.file_format='PNG';scene.render.film_transparent=False

def cameras(root):
    a.activate(a.collection('CAMERAS',root));result={}
    views={
      '01-exterior':((16,-18,13),(3.9,4.1,4.2),43),
      '02-living':((7.4,8.9,1.55),(4.7,5.55,1.0),22),
      '03-kitchen':((4.1,6.4,1.6),(1.4,9.1,1.0),24),
      '04-bedroom':((.75,5.9,4.45),(2.2,8.45,3.6),23),
      '05-bathroom':((2.85,1.8,4.45),(4.65,1.8,3.8),18),
      '06-staircase':((.60,1.15,2.50),(.60,4.1,3.6),22),
      '07-dollhouse':((17,-20,20),(3.8,4.6,3.6),42),
      '08-floor-plan':((3.9,4.72,24),(3.9,4.72,0),45)}
    for name,(loc,target,lens) in views.items():
        d=bpy.data.cameras.new(name);d.lens=lens;d.clip_start=.03;o=bpy.data.objects.new(name,d);a.CURRENT.objects.link(o);o.location=loc;o.visible_camera=False;o.visible_glossy=False;o.visible_transmission=False;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
        if name=='08-floor-plan':d.type='ORTHO';d.ortho_scale=15.5
        result[name]=o
    return result
