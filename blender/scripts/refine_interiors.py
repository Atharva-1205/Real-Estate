"""One-time revision of the recovered premium master. Run on the pre-revision file."""
import math
import random
import sys
from collections import defaultdict
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[2]
scratch = root / '.sites-runtime'
target = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
scene = bpy.context.scene
room = next(o for o in scene.objects if o.name.startswith('room13 |'))
collection = next(o for o in room.children if o.type == 'MESH').users_collection[0]
mats = bpy.data.materials
mats['Architectural clear glass'].node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.028
tau = math.tau
bpy.context.preferences.filepaths.save_version = 0
if scene.get('atelierRevision'):
    raise RuntimeError('This master already includes the interior revision')


def material(name, rgb, roughness, metal=0):
    m = mats.new(name)
    m.use_nodes = True
    node = m.node_tree.nodes.get('Principled BSDF')
    for socket, value in [('Base Color', (*rgb, 1)), ('Roughness', roughness), ('Metallic', metal)]:
        node.inputs[socket].default_value = value
    return m


def remove_region(obj, low, high):
    """Remove only the old fitting inside a measured box in the material batch."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    vertices = []
    for v in bm.verts:
        p = obj.matrix_world @ v.co
        if all(a <= b <= c for a, b, c in zip(low, p, high)):
            vertices.append(v)
    bmesh.ops.delete(bm, geom=vertices, context='VERTS')
    bm.to_mesh(obj.data)
    bm.free()


class Surface:
    """Accumulate finished parts by material so repeated trim does not add draw calls."""
    def __init__(self):
        self.vertices, self.faces = [], []

    def rings(self, rings, cap=True):
        start = len(self.vertices)
        count = len(rings[0])
        for ring in rings:
            self.vertices.extend(ring)
        for row in range(len(rings)-1):
            first = start + row*count
            for i in range(count):
                a, b = first+i, first+(i+1)%count
                self.faces.append((a,b,b+count,a+count))
        if cap:
            self.faces.append(tuple(range(start+count-1,start-1,-1)))
            self.faces.append(tuple(range(len(self.vertices)-count,len(self.vertices))))

    def finish(self, name, mat, parent, role):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.materials.append(mat)
        mesh.update()
        obj = bpy.data.objects.new(name,mesh)
        collection.objects.link(obj)
        obj.parent = parent
        obj['floorIndex'] = 0 if role=='furniture' else -1
        obj['role'] = role
        uv = mesh.uv_layers.new(name='Grain in metres')
        for face in mesh.polygons:
            face.use_smooth = len(face.vertices)<=4
            axis = max(range(3),key=lambda i:abs(face.normal[i]))
            for loop in face.loop_indices:
                x,y,z = mesh.vertices[mesh.loops[loop].vertex_index].co
                uv.data[loop].uv = ((y,z) if axis==0 else (x,z) if axis==1 else (x,y))
        return obj


surfaces = defaultdict(Surface)
linen = mats['flax-linen']
walnut = mats['smoked-walnut']
brass = mats['burnished-bronze']
bronze = mats['dark']
oat = linen.copy()
oat.name = 'Undyed flax upholstery'
stone = mats['calacatta']
pipe = material('Linen welt cord', (.27,.225,.16), .86)
glaze = material('Reactive celadon glaze', (.15,.205,.147), .28)
paper = material('Pleated parchment', (.73,.53,.31), .74)


def profile(mat, center, radius, sections, power=2, segments=96, flutes=0, relief=0, tilt=0):
    """Loft a section profile; exponent controls the oval/rounded rectangular plan."""
    rings = []
    for z, scale in sections:
        ring = []
        for i in range(segments):
            a = tau*i/segments
            k = scale*(1+relief*math.cos(flutes*a))
            x = radius[0]*math.copysign(abs(math.cos(a))**(2/power),math.cos(a))*k
            y = radius[1]*math.copysign(abs(math.sin(a))**(2/power),math.sin(a))*k
            ring.append((center[0]+x,center[1]+y*math.cos(tilt)-z*math.sin(tilt),
                         center[2]+y*math.sin(tilt)+z*math.cos(tilt)))
        rings.append(ring)
    surfaces[mat].rings(rings)


def old(name):
    return bpy.data.objects['L0 room13 furniture '+name]


# Fit the tailored upholstery to the existing tapered metal underframe.
def image_file(name, color=True):
    image=bpy.data.images.load(str(scratch/'finish-maps'/(name+'.png')),check_existing=True)
    image.colorspace_settings.name='sRGB' if color else 'Non-Color'
    return image

for node in oat.node_tree.nodes:
    if node.type=='TEX_IMAGE':
        channel=node.image.name.split('-')[-1]
        node.image=image_file('Sage hopsack '+{'color':'albedo','normal':'normal','orm':'orm'}[channel],channel=='color')
oat.name='Sage hopsack upholstery'
oat.node_tree.nodes.get('Principled BSDF').inputs['Sheen Weight'].default_value=.22
bpy.data.objects.remove(old('moss-boucle'),do_unlink=True)
remove_region(old('flax-linen'), (4.48,5.05,.22),(6.72,5.97,.9))
bpy.data.objects.remove(old('saddle-leather'),do_unlink=True)
def pad(center, radii, thickness, tilt, mat):
    h = thickness/2
    profile(mat,center,radii,[(-h,.72),(-h*.87,.93),(-h*.55,.985),(0,1),
        (h*.55,.985),(h*.85,.94),(h*.99,.72),(h*1.06,.38)],5,80,tilt=tilt)
    profile(pipe,center,radii,[(h*.48,.988),(h*.52,.994),(h*.57,.994),(h*.60,.986)],5,80,tilt=tilt)

profile(oat,(5.60,5.51,0),(1.084,.438),[(.223,.95),(.239,.99),(.26,1),(.334,1),(.355,.97)],6)
for x in (5.139,6.061):
    pad((x,5.602,.401),(.459,.340),.135,-.035,oat)
    pad((x,5.243,.646),(.462,.206),.158,1.78,oat)
# Tailored arms rise towards the backrest; rounded end caps roll into the inside seam.
for x in (4.594,6.606):
    rings=[]
    for j in range(33):
        t=j/32
        radius=max(.02,math.sin(math.pi*min(t/.14,1,(1-t)/.14)/2)**.66)
        top=.78-.21*t+.025*math.sin(t*math.pi)
        ring=[]
        for i in range(48):
            a=-tau*i/48
            across=math.copysign(abs(math.cos(a))**.63,math.cos(a))
            up=math.copysign(abs(math.sin(a))**.68,math.sin(a))
            ring.append((x+.094*across*radius,5.072+t*.875,(.245+top)/2+up*(top-.245)*radius/2))
        rings.append(ring)
    surfaces[oat].rings(rings)
pad((4.98,5.43,.598),(.176,.156),.104,1.45,linen)
pad((6.23,5.41,.584),(.213,.119),.104,1.46,mats['saddle-leather'])

# New dining joinery at the plan's original footprint and tabletop elevation.
remove_region(old('smoked-walnut'), (1.96,7.33,-.01),(3.20,8.16,.752))
profile(walnut,(2.58,7.74,0),(.60,.40),[(.704,.94),(.714,.982),(.731,1),(.745,.999),(.75,.986)],3.3)
for x in (2.265,2.895):
    profile(brass,(x,7.74,0),(.108,.16),[(.003,.92),(.012,1),(.024,1)])
    profile(walnut,(x,7.74,0),(.121,.17),[(.021,.96),(.03,1),(.08,1),(.62,.72),(.711,.78)],
            segments=160,flutes=32,relief=.029)

# Retain the scanned oak coffee table's frame and dress its inset top in stone.
profile(stone,(5.60,6.74,.45),(.591,.291),[(0,.983),(.004,1),(.013,.998),(.017,.984)],14)
profile(stone,(4.2,5.31,.55),(.247,.247),[(0,.965),(.005,1),(.016,1),(.020,.973)],7)
# Horizontal media cabinet: tambour fascia, twin finger pulls and recessed feet.
for i in range(80):
    y=4.298+i*.0196
    profile(walnut,(7.253,y,0),(.012,.009),[(.078,.8),(.083,1),(.487,1),(.494,.82)],segments=12)
for y in (4.70,5.45):
    profile(brass,(7.239,y,0),(.008,.060),[(.454,.7),(.46,1),(.465,.75)],power=5,segments=20)

# Replace the dining tabletop ornament with a turned open-neck vessel.
remove_region(old('Ivory stoneware'),(2.55,7.59,.749),(2.81,7.88,1.06))
profile(glaze,(2.68,7.74,.751),(.091,.091),[(0,.46),(.007,.51),(.033,.77),(.076,1),
    (.106,.97),(.136,.75),(.155,.43),(.174,.38),(.182,.41),(.186,.38),(.183,.32),(.157,.30),(.12,.56)])
# Two pleated pendant shades with rolled rims and recessed opal diffusers.
for x,z in ((2.28,1.83),(2.88,1.94)):
    profile(paper,(x,7.74,z),(.202,.202),[(0,1),(.007,1),(.203,.53),(.218,.49),
        (.217,.46),(.201,.494),(.005,.972)],segments=192,flutes=48,relief=.021)
    profile(brass,(x,7.74,z),(.204,.204),[(-.002,.997),(0,1),(.005,1),(.007,.992)])
    profile(mats['Opal glass'],(x,7.74,z),(.174,.174),[(.010,.97),(.016,1),(.022,.98)])
bpy.data.objects.remove(old('Opal glass'),do_unlink=True)
# Sill-height stone upstand beneath the kitchen window, with eased top edges.
profile(stone,(1.3275,9.424,0),(1.223,.012),[(.936,.998),(1.033,1),(1.04,.995)],power=40,segments=128)
for mat,surface in surfaces.items():
    obj=surface.finish('Living room | '+mat.name,mat,room,'furniture')
    if mat==oat:
        for uv in obj.data.uv_layers.active.data:uv.uv*=5

# Reupholster the curved scanned chair backs without losing their existing seams.
chair=old('dining_chair_02')
chair.data.materials.append(oat)
for face in chair.data.polygons:
    if (chair.matrix_world@face.center).z<.279:continue
    face.material_index=1
    normal=chair.matrix_world.to_3x3().inverted().transposed()@face.normal
    axis=max(range(3),key=lambda i:abs(normal[i]))
    for i in face.loop_indices:
        p=chair.matrix_world@chair.data.vertices[chair.data.loops[i].vertex_index].co
        chair.data.uv_layers[0].data[i].uv=((p.y if axis==0 else p.x)*5,(p.y if axis==2 else p.z)*5)
rug=old('wool-loop')
rug_mat=rug.data.materials[0].copy()
rug_mat.name='Bound wool flatweave'
rug.data.materials[0]=rug_mat
for node in rug_mat.node_tree.nodes:
    if node.type=='TEX_IMAGE' and node.image.name.endswith('-color'):
        node.image=image_file('Bound wool flatweave')
for loop in rug.data.loops:
    p=rug.matrix_world@rug.data.vertices[loop.vertex_index].co
    rug.data.uv_layers[0].data[loop.index].uv=((p.x-4.55)/2.10,(p.y-5.915)/1.65)

# UV0 follows 120 x 600 mm parquet blocks; preserve the existing UV1 floor AO.
for m in mats:
    if not m.name.startswith('wood | floor'): continue
    for node in m.node_tree.nodes:
        if node.type!='TEX_IMAGE' or not node.image: continue
        kind={'wood-albedo':'albedo','wood-normal':'normal','wood-orm':'orm'}.get(node.image.name)
        if kind:
            image=bpy.data.images.load(str(scratch/'finish-maps'/('Oak parquet '+kind+'.png')),check_existing=True)
            image.colorspace_settings.name='sRGB' if kind=='albedo' else 'Non-Color'
            node.image=image
for obj in scene.objects:
    if obj.type!='MESH' or obj.get('role')!='floor' or 'wood | floor' not in obj.name: continue
    uv=obj.data.uv_layers[0]
    for loop in obj.data.loops:
        p=obj.matrix_world@obj.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv=((p.x+p.y)/3.3941,(p.y-p.x)/3.3941)

# Multi-stem garden planting. Branch taper and leaf folds are modeled at real scale.
bark=material('Serviceberry bark',(.12,.075,.041),.87)
greens=[material('Serviceberry leaves '+str(i),col,.64) for i,col in enumerate([
    (.052,.122,.030),(.088,.176,.043),(.15,.22,.055)])]
garden=defaultdict(Surface)
rng=random.Random(92)
def twig(a,b,r1,r2):
    direction=(b-a).normalized()
    u=direction.cross(Vector((0,1,0))).normalized()
    v=direction.cross(u)
    garden[bark].rings([[p+r*(u*math.cos(tau*i/6)+v*math.sin(tau*i/6)) for i in range(6)] for p,r in [(a,r1),(b,r2)]])
def branch(a,d,length,r,order):
    b=a+d*length
    twig(a,b,r,r*.61)
    if order:
        for j in range(3):
            angle=rng.uniform(0,tau)
            vec=Vector((math.cos(angle),math.sin(angle),rng.uniform(.18,.95)))
            branch(a.lerp(b,.53+j*.22),(d*.48+vec).normalized(),length*rng.uniform(.58,.75),r*.51,order-1)
    if order<=1:
        for j in range(9):
            at=a.lerp(b,(j+.5)/9)
            angle=j*2.4+rng.uniform(-.3,.3)
            leaf=Vector((math.cos(angle),math.sin(angle),rng.uniform(-.4,.55)))*rng.uniform(.052,.095)
            wide=Vector((-leaf.y,leaf.x,0))*.31
            mid=at+leaf*.50
            s=garden[rng.choice(greens)]
            start=len(s.vertices)
            s.vertices.extend((at,mid+wide,mid+Vector((0,0,.009)),at+leaf,mid-wide))
            s.faces.extend(tuple(start+i for i in face) for face in ((0,1,2),(1,3,2),(3,4,2),(4,0,2)))

for x,y,scale in [(-2.5,6.1,1.02),(-2.7,9.8,.85),(10.2,6.6,1),(2.8,12.4,.91)]:
    for j in range(5):
        a=j*tau/5+.3
        branch(Vector((x+.1*math.cos(a),y+.1*math.sin(a),-.23)),
               Vector((.44*math.cos(a),.44*math.sin(a),1)).normalized(),1.49*scale,.047,4)
for mat,surface in garden.items():surface.finish('Garden | '+mat.name,mat,room.parent.parent,'landscape')

# Use the high-resolution photographic environment for Cycles. The browser only
# needs a tone-mapped background plus its small prefiltered reflection source.
env=bpy.data.images.load(str(scratch/'symmetrical_garden_4k.hdr'))
next(n for n in scene.world.node_tree.nodes if n.type=='TEX_ENVIRONMENT').image=env
env.name='Symmetrical Garden 4K | Poly Haven CC0'
scene.render.image_settings.file_format='JPEG'
scene.render.image_settings.quality=91
env.save_render(str(scratch/'garden-4k.jpg'),scene=scene)
scene.render.image_settings.file_format='PNG'
scene['atelierRevision']=1
scene.cycles.samples=48
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(target),compress=True)
