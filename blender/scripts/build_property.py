import bpy,sys,json,argparse
from pathlib import Path
SCRIPT=Path(__file__).resolve().parent;sys.path.insert(0,str(SCRIPT))
from create_architecture import collection,architecture,activate,box,clean_wall_junctions
from create_materials import create_materials
from create_staircases import create_staircases
from create_interiors import create_interiors
from setup_lighting import setup_lighting,cameras
from export_glb import export_glb,validate_scene

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--output-dir',type=Path);parser.add_argument('--preview',default='all');parser.add_argument('--samples',type=int,default=24);args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    root=SCRIPT.parent;project=root.parent;output=args.output_dir or root/'output';output.mkdir(parents=True,exist_ok=True);(output/'previews').mkdir(exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.preferences.filepaths.save_version=0
    bpy.context.scene.unit_settings.system='METRIC';bpy.context.scene.unit_settings.scale_length=1
    plan=json.loads((project/'public/plans/three-storey-house.json').read_text());property=collection('PROPERTY');mats=create_materials(root/'assets')
    architecture(plan,mats,property);clean_wall_junctions();stair=create_staircases(property,mats);create_interiors(plan,mats,root/'assets');setup_lighting(property,plan,root/'assets');cams=cameras(property)
    bpy.context.scene.cycles.samples=args.samples
    metadata={'property':'three-storey-house','units':'metres','blenderAxes':'X east, Y north, Z up','gltfAxes':'X east, Y up, Z south; viewer reflects Z to match legacy plan coordinates','floors':[{'id':n,'elevation':i*2.9,'clearHeight':2.7} for i,n in enumerate(['ground','first','second'])],'staircase':stair}
    (output/'building-metadata.json').write_text(json.dumps(metadata,indent=2))
    validate_scene(output)
    bpy.context.scene.camera=cams['01-exterior'];bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(output/'discover_estates_property.blend'))
    # Inspectable preview states are restored before export and saving.
    if args.preview!='none':
        for name,cam in cams.items():
            if args.preview!='all' and name!=args.preview:continue
            bpy.context.scene.camera=cam;hidden=[]
            for o in bpy.context.scene.objects:
                role=o.get('role');floor=o.get('floorIndex',-1)
                hide=(name=='07-dollhouse' and (role=='roof' or role=='slab' and floor>0 or role=='wall' and o.location.y<.1)) or (name=='08-floor-plan' and (role=='roof' or floor>0 or o.name.startswith('STAIR_1') or o.name.startswith('Landing') or 'Ceiling_fixture' in o.name or 'Diffuser' in o.name))
                if hide:o.hide_render=True;hidden.append(o)
            bpy.context.scene.render.filepath=str(output/'previews'/(name+'.png'));bpy.ops.render.render(write_still=True)
            for o in hidden:o.hide_render=False
    export_glb(output)
    print('PROPERTY_BUILD_COMPLETE',str(output),flush=True)

if __name__=='__main__':main()


