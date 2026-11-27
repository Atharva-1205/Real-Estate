import bpy
from pathlib import Path

def material(name,color,rough=.5,metallic=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metallic;return m

def create_materials(assets):
    result={}
    colors={'outdoor':(.25,.32,.12),'walltile':(.8,.8,.78),'brick':(.55,.50,.42),'oak':(.45,.25,.10),'wood':(.48,.30,.16),'stone':(.55,.54,.49),'plaster':(.8,.78,.72),'bath':(.7,.75,.73),'fabric':(.32,.38,.27),'tile':(.6,.6,.55)}
    for name,color in colors.items():
        m=material(name,color,.55);n=m.node_tree.nodes;l=m.node_tree.links;p=n.get('Principled BSDF')
        for kind in ['albedo','normal','orm']:
            path=Path(assets)/'textures'/(name+'-'+kind+'.png')
            if not path.exists():continue
            t=n.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(path),check_existing=True);t.extension='REPEAT'
            if kind=='albedo':l.new(t.outputs['Color'],p.inputs['Base Color'])
            else:
                t.image.colorspace_settings.name='Non-Color'
                if kind=='normal':
                    normal=n.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.35;l.new(t.outputs['Color'],normal.inputs['Color']);l.new(normal.outputs['Normal'],p.inputs['Normal'])
                else:
                    sep=n.new('ShaderNodeSeparateColor');l.new(t.outputs['Color'],sep.inputs['Color']);l.new(sep.outputs['Green'],p.inputs['Roughness']);l.new(sep.outputs['Blue'],p.inputs['Metallic'])
        result[name]=m
    for name,color,rough,metal in [('trim',(.78,.77,.71),.35,0),('metal',(.055,.065,.065),.26,.8),('brass',(.42,.27,.10),.27,.8),('ceramic',(.87,.86,.81),.18,0),('linen',(.75,.70,.58),.85,0),('sage',(.22,.30,.22),.8,0),('dark',(.015,.02,.02),.2,.1),('water',(.3,.48,.50),.05,0)]:result[name]=material(name,color,rough,metal)
    m=material('Architectural clear glass',(.91,.96,.97),.08);p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Transmission Weight'].default_value=1;p.inputs['IOR'].default_value=1.45;p.inputs['Alpha'].default_value=.22;m.surface_render_method='DITHERED';result['glass']=m
    m=material('Warm diffuser',(1,.86,.65),.3);p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Emission Color'].default_value=(1,.76,.43,1);p.inputs['Emission Strength'].default_value=3;result['lamp']=m
    return result
