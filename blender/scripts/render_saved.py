import bpy,sys
from pathlib import Path
out=Path(bpy.data.filepath).parent
scene=bpy.context.scene
scene.cycles.samples=24
for name in ['01-exterior','02-living','03-kitchen','04-bedroom','05-bathroom','06-staircase','07-dollhouse','08-floor-plan']:
    scene.camera=bpy.data.objects[name];hidden=[]
    for o in scene.objects:
        role=o.get('role');floor=o.get('floorIndex',-1)
        hide=(name=='07-dollhouse' and (role=='roof' or role=='slab' and floor>0 or role=='wall' and o.location.y<.1)) or (name=='08-floor-plan' and (role=='roof' or floor>0 or o.name.startswith('STAIR_1') or o.name.startswith('Landing') or 'Ceiling_fixture' in o.name or 'Diffuser' in o.name))
        if hide:o.hide_render=True;hidden.append(o)
    scene.render.filepath=str(out/'previews'/(name+'.png'));bpy.ops.render.render(write_still=True)
    for o in hidden:o.hide_render=False
    print('PREVIEW_COMPLETE',name,flush=True)
