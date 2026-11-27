import bpy,math
from pathlib import Path
from mathutils import Vector
import create_architecture as a

def create_interiors(plan,mats,assets):
    templates={}
    for name in ['sofa','armchair','dining-chair','coffee-table','sideboard','plant']:
        before=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=str(Path(assets)/'furniture'/(name+'.glb')))
        objects=list(set(bpy.data.objects)-before);meshes=[o for o in objects if o.type=='MESH']
        for o in meshes:
            o.data.transform(o.matrix_world);o.matrix_world.identity();o.parent=None
        templates[name]=[(o.data.copy(),o.name) for o in meshes]
        for o in objects:bpy.data.objects.remove(o,do_unlink=True)
    for i,floor in enumerate(plan['floors']):
        a.activate(bpy.data.collections['FURNITURE_%02d'%i],i);e=i*2.9
        def box(n,loc,size,mat='oak',bevel=.015):return a.box(n,loc,size,mats[mat],bevel)
        def imported(kind,w,d,h):
            data=templates[kind]
            coords=[v.co for mesh,_ in data for v in mesh.vertices];lo=Vector(tuple(min(v[k] for v in coords) for k in range(3)));hi=Vector(tuple(max(v[k] for v in coords) for k in range(3)));dim=hi-lo
            for mesh,n in data:
                o=bpy.data.objects.new(kind+'_'+n,mesh);a.CURRENT.objects.link(o);o['floorIndex']=i;o['role']='furniture';o.scale=(w/dim.x,d/dim.y,h/dim.z)
        for f in floor['furniture']:
            before=set(bpy.data.objects);item=f['item'];w,d,h=f['width'],f['length'],f['height'];prefix='F%d_%s'%(i,f.get('id',item))
            if item.startswith('sofa'):imported('sofa',w,d,h)
            elif item=='armchair':imported('armchair',w,d,h)
            elif item=='chair_dining':imported('dining-chair',w,d,h)
            elif item=='table_coffee':imported('coffee-table',w,d,h)
            elif item.startswith('bed'):
                box('Bed timber base',(0,0,.19),(w,d,.28));box('Mattress',(0,0,.40),(w-.04,d-.03,.25),'linen',.09)
                box('Upholstered headboard',(0,d/2-.02,.64),(w+.03,.075,1.05),'fabric',.04)
                box('Duvet',(0,-.23,.55),(w+.04,d*.72,.12),'sage',.08)
                for x in [-w*.24,w*.24]:box('Linen pillow',(x,d*.31,.57),(w*.43,.45,.14),'linen',.08)
                box('Woven bed runner',(0,-d*.32,.619),(w+.05,.37,.025),'fabric',.01)
            elif item in ['wardrobe','closet','counter','cabinet','tv_unit']:
                h=2.25 if item in ['wardrobe','closet'] else h
                box('Carcass',(0,0,h/2),(w,d,h),'oak');panels=max(1,round(w/.55))
                for k in range(panels):
                    x=-w/2+(k+.5)*w/panels
                    box('Inset door',(x,-d/2-.008,h/2),(w/panels-.015,.025,h-.09),'sage' if item=='counter' else 'oak',.005)
                    a.rod('Brass pull',(x+.12,-d/2-.035,h*.53),(x+.12,-d/2-.035,h*.53+.16),.009,mats['brass'])
                if item=='tv_unit':box('Television screen',(0,0,1.15),(min(w,1.25),.055,.65),'dark',.015)
                if item=='counter':box('Stone worktop',(0,0,h+.018),(w+.025,d+.025,.036),'stone',.006)
            elif item.startswith('table') or item=='desk':
                box('Tabletop',(0,0,h-.025),(w,d,.05),'oak',.025)
                for x in [-w*.40,w*.40]:
                    for y in [-d*.37,d*.37]:box('Table leg',(x,y,(h-.05)/2),(.035,.035,h-.05),'metal',.003)
                if item=='table_night':
                    box('Drawer',(0,0,h*.64),(w-.04,d-.02,h*.4),'oak',.008)
                    a.cylinder('Lamp base',(0,0,h+.025),.10,.04,mats['brass']);a.rod('Lamp stem',(0,0,h+.04),(0,0,h+.28),.016,mats['brass']);a.cylinder('Linen shade',(0,0,h+.32),.12,.18,mats['linen'])
                if item=='desk':
                    box('Laptop base',(0,.04,h+.012),(.34,.25,.018),'metal',.005);box('Laptop screen',(0,.15,h+.14),(.34,.015,.25),'dark',.006)
            elif item=='chair_office':
                a.cylinder('Chair foot',(0,0,.05),.25,.04,mats['metal']);a.rod('Chair stem',(0,0,.05),(0,0,.43),.035,mats['metal']);box('Seat',(0,0,.47),(w*.9,d*.85,.09),'fabric',.04);box('Back',(0,d*.38,.73),(w*.9,.09,.50),'fabric',.04)
            elif item=='fridge':
                box('Refrigerator',(0,0,h/2),(w,d,h),'metal',.025)
                for zh,hh in [(h*.70,h*.57),(h*.20,h*.36)]:box('Fridge door',(0,-d/2-.015,zh),(w-.03,.045,hh),'trim',.015)
                a.rod('Refrigerator handle',(w*.3,-d/2-.07,.8),(w*.3,-d/2-.07,1.35),.012,mats['metal'])
            elif item in ['sink','kitchen_sink']:
                zh=.88 if item=='kitchen_sink' else .76
                if item=='sink':box('Vanity',(0,0,.40),(w,d,.72),'oak',.02)
                box('Basin lip',(0,0,zh),(w,d,.07),'ceramic',.025);a.ball('Basin bowl',(0,-.03,zh+.035),(w*.36,d*.32,.035),mats['dark'])
                a.rod('Tap riser',(0,d*.30,zh),(0,d*.30,zh+.24),.016,mats['metal']);a.rod('Tap spout',(0,d*.30,zh+.24),(0,0,zh+.24),.016,mats['metal'])
                # Source windows above the basins take priority over illustrative mirrors.
            elif item=='toilet':
                a.ball('Pedestal',(0,0,.23),(w*.30,d*.30,.23),mats['ceramic']);a.ball('WC bowl',(0,-.05,.40),(w*.48,d*.46,.17),mats['ceramic']);a.ball('Seat opening',(0,-.10,.546),(w*.30,d*.27,.018),mats['dark']);box('Cistern',(0,d*.34,.59),(w*.85,.15,.40),'ceramic',.035);a.cylinder('Flush button',(0,d*.34,.80),.025,.008,mats['metal'])
            elif item=='shower':
                box('Shower tray',(0,0,.04),(w,d,.08),'ceramic',.015)
                for x in [-w/2,w/2]:box('Shower glazing',(x,0,1.03),(.012,d,1.98),'glass',0)
                a.rod('Shower riser',(0,d*.42,.95),(0,d*.42,1.95),.014,mats['metal']);a.rod('Shower arm',(0,d*.42,1.95),(0,0,1.95),.014,mats['metal']);a.cylinder('Rain head',(0,0,1.93),.12,.025,mats['metal']);a.cylinder('Shower drain',(0,0,.085),.045,.004,mats['metal'])
            elif item=='hob':
                box('Induction surface',(0,0,.935),(w,d,.025),'dark',.008)
                for x in [-w*.26,w*.26]:
                    for y in [-d*.25,d*.25]:a.cylinder('Hob ring',(x,y,.950),.09,.004,mats['metal'])
            elif item=='chimney':
                box('Extractor hood',(0,0,1.85),(w,d,.12),'metal',.015);box('Extractor flue',(0,d*.22,2.20),(w*.5,d*.55,.60),'metal',.008)
            elif item=='rug':box('Woven rug',(0,0,.016),(w,d,.015),'fabric',.006)
            elif item=='plant':
                a.cylinder('Planter',(0,0,.25),min(w,d)*.38,.5,mats['stone']);imported('plant',min(w,.40),min(d,.40),.45)
                for o in set(bpy.data.objects)-before:
                    if o.name.startswith('plant_'):o.location.z=.50
            elif item=='tv':box('Television',(0,0,1.15),(w,.05,.68),'dark',.015)
            else:continue
            new=set(bpy.data.objects)-before
            parent=bpy.data.objects.new(prefix,None);a.CURRENT.objects.link(parent);parent.location=(f['x'],f['z'],e);parent.rotation_euler.z=-f['rotation'];
            if item in ['counter','closet','wardrobe']:
                room=next((r for r in floor['rooms'] if r['id']==f.get('roomId')),None)
                if room:
                    vx,vy=room['x']-f['x'],room['z']-f['z'];angle=parent.rotation_euler.z
                    if vx*math.sin(angle)-vy*math.cos(angle)<0:parent.rotation_euler.z+=math.pi
            parent['floorIndex']=i;parent['role']='furniture';parent['source']=f.get('source','plan')
            for o in new:o.parent=parent;o.name=prefix+'_'+o.name;o['role']='furniture'
        # Restrained window treatments placed at the interior side of bedroom/living windows.
        for win in floor['windows']:
            if win['width']<1.3 or win['z']<5 or i==0 and win['z']>9 and win['x']<3.5:continue
            x,y=win['x'],win['z'];angle=-win['angle'];dx,dy=math.cos(angle),math.sin(angle)
            # Interior normal faces the building centre.
            nx,ny=-dy,dx
            if (3.9-x)*nx+(4.72-y)*ny<0:nx,ny=-nx,-ny
            for side in [-1,1]:
                for k in range(8):
                    offset=side*(win['width']/2-.07)+k*.025-.09
                    a.cylinder('F%d_Curtain_fold'%i,(x+dx*offset+nx*(.19+.02*math.cos(k*math.pi)),y+dy*offset+ny*(.19+.02*math.cos(k*math.pi)),e+1.37),.019,2.5,mats['linen'],12)
        for room in floor['rooms']:
            if 'bath' in room['name'].lower() or 'shower' in room['name'].lower():continue
            a.cylinder('F%d_Ceiling_fixture'%i,(room['x'],room['z'],e+2.65),.22,.07,mats['metal']);a.cylinder('F%d_Diffuser'%i,(room['x'],room['z'],e+2.61),.19,.012,mats['lamp'])
