import math,bpy
from create_architecture import collection,activate,box,rod,HOLE

def create_staircases(root,mats):
    c=collection('STAIRCASE_CORE',root);activate(c,-1)
    # Source footprint is retained. 16 risers / 15 goings; lower side entry is provisional.
    for level in [0,1]:
        z=level*2.9;n=16;rise=2.9/n;going=3.45/(n-1)
        for k in range(n-1):
            y=.15+(k+.5)*going;h=(k+1)*rise
            o=box('STAIR_%d_Tread_%02d'%(level,k),(.6,y,z+h-.025),(1,going+.012,.05),mats['oak'],.006,role='stair');o['connects']=[level,level+1]

        box('STAIR_%d_TopRiser'%level,(.6,3.60,z+2.9-rise/2),(1,.025,rise),mats['plaster'],.002,role='stair')
        # Sloping structural strings leave headroom under the flight above.
        waist(level,mats['plaster'])
        for x in [.10,1.10]:
            start=.15 if x<.5 else .84
            rod('STAIR_%d_Handrail'%level,(x,start,z+(start-.15)/3.45*2.9+.92),(x,3.60,z+3.82),.025,mats['oak'])
            for k in range(4 if x>.5 else 0,16,2):
                y=.15+k*going;h=min(2.9,(k+1)*rise)
                rod('STAIR_%d_Baluster'%level,(x,y,z+h),(x,y,z+(y-.15)/3.45*2.9+.92),.012,mats['metal'])
        rod('STAIR_%d_Rail_transition'%level,(1.10,3.60,z+3.82),(1.16,3.60,z+3.92),.025,mats['oak'])
        # Shared upper landing surface is part of the permanently visible core.
        box('STAIR_%d_UpperLanding'%level,(.6,4.24,z+2.9-.025),(1.08,1.28,.05),mats['stone'],.004,role='landing')
    for i in [1,2]:
        z=i*2.9
        # Side guard protects the descending void; start/end openings permit entry and exit.
        rod('LandingGuard_%d'%i,(1.16,.87,z+1.02),(1.16,3.60,z+1.02),.024,mats['oak'])
        for k in range(27):
            y=.9+k*.10;rod('LandingSpindle_%d_%d'%(i,k),(1.16,y,z),(1.16,y,z+1.02),.009,mats['metal'])
    return {'connects':['ground','first','second'],'continuous':True,'void':list(HOLE),'width':1.0,'rise':2.9/16,'going':3.45/15,'risersPerStorey':16,'provisional':['Lower side-entry landing and guard termination','Riser count, tread profile and concrete waist']}


def waist(level,material):
    """Closed concrete stair body supports every tread without intersecting its exposed top."""
    import create_architecture as a
    z=level*2.9;rise=2.9/16;going=3.45/15
    profile=[(.15,z-.12),(.15,z+rise-.05)]
    for k in range(15):
        y=.15+(k+1)*going;profile.append((y,z+(k+1)*rise-.05))
        if k<14:profile.append((y,z+(k+2)*rise-.05))
    profile.append((3.6,z+2.45));n=len(profile)
    vertices=[(x,y,h) for x in [.1,1.1] for y,h in profile]
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(k,(k+1)%n,(k+1)%n+n,k+n) for k in range(n)]
    mesh=bpy.data.meshes.new('Continuous_stair_body');mesh.from_pydata(vertices,[],[tuple(reversed(f)) for f in faces]);mesh.update()
    uv=mesh.uv_layers.new()
    for poly in mesh.polygons:
        axis=max(range(3),key=lambda k:abs(poly.normal[k]));axes=[k for k in range(3) if k!=axis]
        for li in poly.loop_indices:
            v=mesh.vertices[mesh.loops[li].vertex_index].co;uv.data[li].uv=(v[axes[0]],v[axes[1]])
    obj=bpy.data.objects.new('STAIR_%d_Concrete_waist'%level,mesh);a.CURRENT.objects.link(obj);obj['floorIndex']=-1;obj['role']='stair';obj.data.materials.append(material)
