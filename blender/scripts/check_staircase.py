import json, math, bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def validate(house, qa):
    deps=bpy.context.evaluated_depsgraph_get()
    def ray(point,direction,dist):
        hit,loc,normal,idx,obj,m=house.ray_cast(deps,Vector(point),Vector(direction),distance=dist)
        return (obj.name,tuple(loc)) if hit else (None,None)
    tests=[];errors=[]; minhead=100
    def check(floor,where,x,y,expected):
        nonlocal minhead
        name,p=ray((x,y,expected+.035),(0,0,-1),.08)
        if not p or abs(p[2]-expected)>.002:errors.append(('foot',floor,where,x,y,expected,name,p))
        ceiling,above=ray((x,y,expected+.004),(0,0,1),15)
        head=above[2]-expected if above else None
        if head is not None:minhead=min(minhead,head)
        if head is not None and head<2.05:errors.append(('head',floor,where,x,y,expected,ceiling,head))
        tests.append([floor,where,round(x,4),round(y,4),round(expected,5),name,round(head,4) if head else None,ceiling])
    def corridor(floor,z,lo,hi,n,code):
        for j in range(n+1):
            t=j/n;x=lo[0]*(1-t)+hi[0]*t;y=lo[1]*(1-t)+hi[1]*t
            check(floor,code,x,y,z)
    for lvl in (0,1):
        base=lvl*2.9+.012
        for offset in (-.23,0,.23):
            r=.64+offset
            corridor(lvl,base,(1.76+offset,4.46),(1.76+offset,1.18-r),75,'east aisle')
            corridor(lvl,base,(1.76+offset,1.18-r),(1.245,1.18-r),15,'boarding')
            for k in range(3):
                for j in range(9):
                    t=(k+(j+.5)/9)/3;a=-math.pi/2-t*math.pi/2
                    x=1.24+r*math.cos(a);y=1.18+r*math.sin(a)
                    check(lvl,'turn',x,y,base+(k+1)*2.9/16)
            for k in range(12):
                for j in range(5):
                    y=1.18+(k+(j+.5)/5)*.23
                    check(lvl,'straight',1.24-r,y,base+(k+4)*2.9/16)
            corridor(lvl+1,base+2.9,(1.24-r,3.945),(1.24-r,4.44+offset),15,'arrival')
            corridor(lvl+1,base+2.9,(1.24-r,4.44+offset),(1.76+offset,4.44+offset),28,'landing turn')
    sweeps=0
    # Sweep between sample positions at body heights. A fresh aisle starts a new lane.
    for a,b in zip(tests,tests[1:]):
        p=Vector((a[2],a[3],a[4]));q=Vector((b[2],b[3],b[4]))
        if b[1]=='east aisle' and a[1]!='east aisle':continue
        length=(q-p).length
        if length<.0001:continue
        for height in (.24,.65,1.10,1.65,2.04):
            hit,where=ray(p+Vector((0,0,height)),(q-p).normalized(),length)
            sweeps+=1
            if hit:errors.append(('body sweep',a[:5],b[:5],height,hit))
    manifold=[];hole=[]
    for lvl in (1,2):
        o=bpy.data.objects[f'F{lvl:02}_Slab_Stairwell']
        bm=bmesh.new();bm.from_mesh(o.data)
        tree=BVHTree.FromBMesh(bm)
        boundary=sum(not e.is_manifold for e in bm.edges);vol=bm.calc_volume(signed=True)
        area=(1.24-.08)*(1.18-.025)+(1.13-.08)*(3.94-1.18)
        target=(8.28*9.92-area)*.2
        inverted=sum((f.normal.z<.999 if abs(f.calc_center_median().z-lvl*2.9)<.0001 else f.normal.z>-.999) for f in bm.faces if abs(f.normal.z)>.9)
        manifold.append(dict(level=lvl,badEdges=boundary,signedVolume=vol,expectedVolume=target,incorrectHorizontalNormals=inverted))
        if boundary or abs(vol-target)>.0001 or inverted:errors.append(('slab topology',manifold[-1]))
        misses=hits=0
        for i in range(50):
            for j in range(120):
                x=-.02+(i+.41)*.034;y=-.01+(j+.37)*.038
                hit=tree.ray_cast(Vector((x,y,lvl*2.9+.1)),Vector((0,0,-1)),.35)[0] is not None
                inside=.025<y<3.94 and .08<x<(1.24 if y<1.18 else 1.13)
                if inside==hit:errors.append(('slab occupancy',lvl,x,y))
                if hit:hits+=1
                else:misses+=1
        hole.append(dict(level=lvl,voidSamples=misses,solidSamples=hits,openingArea=area))
        bm.free()
    joints=[]
    for lvl in (0,1):
        landing=(lvl+1)*2.9
        # At mid-depth both the last waist and the landing downstand terminate on Y=3.94.
        for sign,part in ((1,'Support_15'),(-1,'Arrival_header')):
            name,pt=ray((.60,3.94+sign*.018,landing-.29),(0,-sign,0),.04)
            # Ray starts in the adjacent solid. Its exit and the opposite entry coincide.
            if not pt or abs(pt[1]-3.94)>.0001:errors.append(('concrete arrival joint',lvl,name,pt))
            joints.append(dict(flight=lvl,interface='waist / landing downstand',fromSide=sign,y=pt[1] if pt else None))
    name,pt=ray((1.255,.54,2.80),(-1,0,0),.035)
    if not pt or abs(pt[0]-1.24)>.0001:errors.append(('departure bearing',name,pt))
    joints.append(dict(flight=1,interface='side-entry waist / first-floor slab',x=pt[0] if pt else None))
    result=dict(routeColumns=['departureOrLandingLevel','segment','x','y','finishedFootZ','support','clearHeight','overheadObject'],
        testedRouteSamples=len(tests),bodySweepSegments=sweeps,minimumMeasuredHeadroom=minhead,requiredHeadroom=2.05,manifold=manifold,
        slabOccupancy=hole,concreteInterfaces=joints,route=tests,failures=errors)
    (qa/'geometry-checks.json').write_text(json.dumps(result,indent=1))
    print('GEOMETRY',len(tests),'min headroom',minhead,'failures',len(errors),errors[:5],flush=True)
    assert not errors,'Geometry failed, see geometry-checks.json'

