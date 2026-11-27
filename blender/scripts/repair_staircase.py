"""Blender background repair. Open the original house and pass the delivery directory after --."""
import bpy, bmesh, math, json, sys, hashlib
from mathutils import Vector
from pathlib import Path

OUT = Path(sys.argv[-1]).resolve()
QA = OUT / 'staircase_validation'
QA.mkdir(parents=True,exist_ok=True)
HOUSE = bpy.context.scene
CORE = bpy.data.collections['STAIRCASE_CORE']
RISE = 2.9/16
GOING = .23
END = 3.94
X0,Y0 = 1.24,1.18
ORIGINAL = Path(bpy.data.filepath)
assert ORIGINAL.name == 'discover_estates_property.blend'
before = {o.name for o in HOUSE.objects}
STEM = 'discover_estates_property_repaired'
def mesh(name, verts, faces, coll, mat, floor, role):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.update()
    bm=bmesh.new(); bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(data); bm.free(); data.update()
    uv=data.uv_layers.new(name='Metric UV')
    for p in data.polygons:
        axis=max(range(3),key=lambda i: abs(p.normal[i]))
        axes=[i for i in range(3) if i!=axis]
        for li in p.loop_indices:
            v=data.vertices[data.loops[li].vertex_index].co
            uv.data[li].uv=(v[axes[0]],v[axes[1]])
    o=bpy.data.objects.new(name,data);coll.objects.link(o);data.materials.append(bpy.data.materials[mat])
    o['floorIndex']=floor;o['role']=role
    return o
def rect_solid(name, envelope, zlow, zhigh, coll, mat, floor, role, cut=True):
    lx,ly,hx,hy=envelope
    xs=sorted({lx,hx,*([.08,1.13,1.24] if cut else [])})
    ys=sorted({ly,hy,*([.025,1.18,END] if cut else [])})
    cells=set()
    for i in range(len(xs)-1):
        for j in range(len(ys)-1):
            x=(xs[i]+xs[i+1])/2;y=(ys[j]+ys[j+1])/2
            if cut and .025<y<END and .08<x<(1.24 if y<1.18 else 1.13):continue
            cells.add((i,j))
    verts=[];ids={};faces=[]
    def vertex(i,j,k):
        key=i,j,k
        if key not in ids:
            ids[key]=len(verts);verts.append((xs[i],ys[j],(zlow,zhigh)[k]))
        return ids[key]
    for i,j in sorted(cells):
        ring=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)]
        top=[vertex(a,b,1) for a,b in ring];bot=[vertex(a,b,0) for a,b in ring]
        faces.extend([top,bot[::-1]])
        for q,(a,b) in enumerate([(0,-1),(1,0),(0,1),(-1,0)]):
            if (i+a,j+b) not in cells:
                n=(q+1)%4;faces.append([bot[q],bot[n],top[n],top[q]])
    return mesh(name,verts,faces,coll,mat,floor,role)
def remove(o):bpy.data.objects.remove(o,do_unlink=True)
for o in list(CORE.objects):remove(o)
for level,room in [(1,71),(2,112)]:
    z=level*2.9
    for i in range(4):
        remove(bpy.data.objects[f'F{level:02}_Slab_{i}'])
        remove(bpy.data.objects[f'F{level:02}_Finish_room{room}_{i}'])
    rect_solid(f'F{level:02}_Slab_Stairwell',(-.24,-.24,8.04,9.68),z-.2,z,bpy.data.collections[f'FLOOR_SLAB_{level:02}'],'plaster',level,'slab')
    rect_solid(f'F{level:02}_Hall_and_Arrival',(0,0,2.4,4.92),z,z+.012,bpy.data.collections[f'ROOMS_{level:02}'],'stone',level,'landing')
pivot=bpy.data.objects['F0_door14_Pivot']
pivot.location.x=2.215;pivot['baseAngle']=math.pi;pivot['swing']=-1;pivot['hinge']=-1

def arc(t,r,square=False):
    a=-math.pi/2-t*math.pi/2;c,s=math.cos(a),math.sin(a)
    if square:r/=max(abs(c),abs(s))
    return X0+r*c,Y0+r*s
def tread_outline(k):
    if k<3:
        tang=[(k+i/6)/3 for i in range(7)]
        return [(arc(t,1.14,True),3*t-k) for t in tang]+[(arc(t,.14),3*t-k) for t in reversed(tang)]
    y=Y0+(k-3)*GOING
    return [((.10,y),0),((1.10,y),0),((1.10,y+GOING),1),((.10,y+GOING),1)]
def layered(name,outline,lower,upper,material,level):
    pts=[(x,y,h(t)) for h in [lower,upper] for (x,y),t in outline]
    n=len(outline)
    faces=[list(reversed(range(n))),list(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    # The sloped underside of a turning tread is a ruled, twisted strip.
    # Triangulate between corresponding radial stations, preserving its actual boundary.
    if n==14:
        faces=faces[2:]
        for off in (0,n):
            for i in range(6):
                a,b,c,d=[off+j for j in (i,i+1,12-i,13-i)]
                faces.extend([(a,b,c),(a,c,d)])
    obj=mesh(name,pts,faces,CORE,material,-1,'stair');obj['flight']=level
    return obj
def tube(name,points,r,mat,level,role):
    pts=[Vector(p) for p in points];v=[];f=[];n=10
    # Parallel transport keeps the round cross section stable through the bends.
    side=None
    for i,p in enumerate(pts):
        d=(pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
        if side is None:side=d.cross(Vector((0,0,1)) if abs(d.z)<.9 else Vector((1,0,0))).normalized()
        side=(side-d*side.dot(d)).normalized();up=d.cross(side)
        for j in range(n):
            ang=j*2*math.pi/n;v.append(tuple(p+r*(side*math.cos(ang)+up*math.sin(ang))))
    for i in range(len(pts)-1):
        for j in range(n):
            a=i*n+j;b=i*n+(j+1)%n;f.append((a,b,b+n,a+n))
    f.extend([list(reversed(range(n))),list(range(len(v)-n,len(v)))])
    o=mesh(name,v,f,CORE,mat,-1,role);o['flight']=level
    for face in o.data.polygons:
        if len(face.vertices)==4:face.use_smooth=True
    return o
for level in [0,1]:
    z=.012+level*2.9
    for k in range(15):
        outline=tread_outline(k);top=z+(k+1)*RISE
        # On ground the first step bears on the finished floor. Upstairs its front face
        # continues down to the structural slab so the side-entry waist meets concrete.
        layered(f'STAIR_{level}_Support_{k+1:02}',outline,lambda t:max(z if level==0 else z-.212,top-.395+RISE*t),lambda t:top-.035,'plaster',level)
        layered(f'STAIR_{level}_Oak_{k+1:02}',outline,lambda t:top-.035,lambda t:top,'oak',level)
    for side in ('inside','outside'):
        def line(s):
            r=.16 if side=='inside' else 1.12
            if s<=3:x,y=arc(s/3,r,side=='outside')
            else:x,y=X0-r,Y0+(s-3)*GOING
            return x,y,z+(s+1)*RISE+.95
        # Last point meets the landing-side handrail level.
        tube(f'STAIR_{level}_{side}_Handrail',[line(i/6) for i in range(91)],.024,'oak',level,'stair')
        for i in range(15):
            a,b=line(i),line(i+1)
            length=sum((Vector(line(i+(j+1)/6))-Vector(line(i+j/6))).xy.length for j in range(6))
            for j in range(max(1,math.ceil(length/.11))):
                s=i+(j+.5)/max(1,math.ceil(length/.11));x,y,h=line(s)
                tube(f'STAIR_{level}_{side}_Picket_{i:02}_{j}',[(x,y,z+(i+1)*RISE),(x,y,h-.018)],.009,'metal',level,'stair')
    # Downstand at the slab edge provides a full-depth concrete joint to the last waist.
    landing=(level+1)*2.9
    header=rect_solid(f'STAIR_{level}_Arrival_header',(.08,END,1.13,END+.15),landing-.42,landing-.20,CORE,'plaster',-1,'stair',False)
    header['flight']=level
    # Guard is mounted on the solid side of the slab, including the full redundant opening at the top.
    upper=level+1;h=z+2.9
    path=[(1.273,.032 if upper==2 else 1.045),(1.273,1.215),(1.163,1.215),(1.163,END),(1.08,END)]
    tube(f'LandingGuard_{upper}_Return',[(x,y,h+.95) for x,y in path],.024,'oak',level,'guard')
    for j,(a,b) in enumerate(zip(path,path[1:])):
        if j==len(path)-2:continue
        length=math.dist(a,b);count=max(1,math.ceil(length/.108))
        for i in range(count+1 if j==2 else count):
            t=i/count;x=a[0]+(b[0]-a[0])*t;y=a[1]+(b[1]-a[1])*t
            tube(f'LandingGuard_{upper}_Picket_{j}_{i:02}',[(x,y,h),(x,y,h+.931)],.009,'metal',level,'guard')
bpy.context.view_layer.update()
HOUSE['stairFloorDatums']=[0.,2.9,5.8]
HOUSE['stairFinishedLandingElevations']=[.012,2.912,5.812]
HOUSE['stairDesign']='Three lower winders followed by twelve straight goings and a slab-integral north landing.'
after={o.name for o in HOUSE.objects}
(QA/'changes.json').write_text(json.dumps(dict(removed=sorted(before-after),added=sorted(after-before),modified=['F0_door14_Pivot','F0_door14_Panel and two handles inherit the changed pivot']),indent=2))
sys.path.insert(0,str(Path(__file__).resolve().parent))
from check_staircase import validate
validate(HOUSE,QA)
from validation_views import make_scene
make_scene(HOUSE)
bpy.context.preferences.filepaths.save_version=0
HOUSE.camera=bpy.data.objects['01-exterior']
HOUSE['staircaseRepair']='See staircase_validation/repair-report.md and geometry-checks.json.'
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/(STEM+'.blend')),compress=True)

