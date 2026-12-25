"""The opening film, shot by shot:  shots.py <shot> <scale %> <samples> <frames> [main|fx|both]"""
from lib import *
import lib
SHOT=sys.argv.pop(1); WHICH=sys.argv[4] if len(sys.argv)>4 else 'both'; sc,sm,fr=args()
LEN=dict(pour=50,fall=54,light=78,eyes=48,rise1=29,rise2=22,rise3=22,rise4=21,group=68,hold=48,yes=60,refused=48)
N=LEN[SHOT]; rad=math.radians
HEAD=dict(pawn=(.24,1.16),knight=(.17,1.45),bishop=(.22,1.45),rook=(.3,1.15),queen=(.28,1.5),king=(.29,1.65))
SPOT=dict(rook=(-1.42,.95),knight=(-.98,-.4),king=(0,1.15),queen=(1.15,1.0),bishop=(1.2,-.45),pawn=(.2,-1.35))
FACE=dict(rook=.25,knight=.55,king=0,queen=-.12,bishop=-.22,pawn=0)
FALL=dict(rook=2.2,knight=-1.9,king=1.75,queen=-2.0,bishop=1.2,pawn=1.57)     # which way each lies
SM=lambda t: t*t*(3-2*t)

def lie(p,phi,face=0,k=1):
    """Puts a character on its side, its head toward `phi`."""
    r,h=HEAD[p.kind]; r*=PS; h*=PS; R=.505*PS; tilt=math.pi/2+math.asin((R-r)/h)
    p.rig.rotation_euler=(0,0,phi); p.model.rotation_euler=(0,0,face-phi); p.tilt=tilt; p.lowz=R*math.sin(tilt)+.0
    p.pivot.rotation_euler=(tilt*k,0,0); p.pivot.location=(0,0,p.lowz*k)
def rise(p,f,hop=.35,quick=1):
    """Springs up: a rattle, the leap, past upright and back, a squash as it lands."""
    t,z=p.tilt,p.lowz; P=p.pivot
    K=[(-6,t,z,1),(-4,t-.10,z+.02,1),(-2,t+.02,z,1),(0,t-.04,z,1),(3,t*.62,z*.8+hop*.7,1.05),(6,t*.10,hop,1.06),(8,-.13,hop*.35,1.03),(10,-.10,0,.90),(13,.05,0,1.05),(16,-.015,0,.99),(19,0,0,1)]
    for d,a,h,s in K:
        g=f+d*quick; P.rotation_euler=(a,0,0); P.location=(0,0,h); q=1/math.sqrt(s); P.scale=(q,q,s)
        for c in('rotation_euler','location','scale'): P.keyframe_insert(c,frame=g)
    for d,k in ((6,0),(9,.75),(12,1.16),(15,.95),(18,1)): p.arms(k,f+d*quick)
    p.pose(f+6*quick,shoulderR=(0,0,0),shoulderL=(0,0,0)); p.pose(f+12*quick,shoulderR=(-22,0,-26),shoulderL=(-22,0,26)); p.pose(f+20*quick,shoulderR=(0,0,0),shoulderL=(0,0,0))
def open_eyes(p,f):
    for d,k in ((0,0),(2,.12),(6,.2),(9,.06),(12,.7),(15,1.12),(18,1)): p.eyes(k,f+d)
def blink(p,f):
    for d,k in ((0,1),(2,.05),(4,1)): p.eyes(k,f+d)

# ---------- inside the bin ----------
HOLE=V((-1.4,9.5,7.2))
class Bin:
    def __init__(s,on=1,warm='#ffd9a8'):
        load(); lib.SC=bpy.context.scene; world('#1a2438',.22); make_board()
        s.spot=lamp('SPOT',HOLE,warm,2900,.3,(0,.1,0),1.1); s.rim=lamp('SPOT',(-1.4,9,7),warm,1700,.6,(0,0,1),.7)
        s.fill=lamp('AREA',(-4,-7,5),'#fff0dc',330,2.5,(0,0,.8)); s.cool=lamp('POINT',(6,3,2),'#7fb4e8',420,1)
        s.bake=bpy.data.materials['baked'].node_tree.nodes['bake'].outputs[0]; s.beam=shaft(HOLE+V((0,.3,.1)),(.25,-1.8,-1.2),.3,3.4,warm,.2)
        s.on(on)
    def on(s,k,f=None):
        for l,p in ((s.spot,2900),(s.rim,1700),(s.fill,330),(s.cool,420)):
            l.data.energy=p*k
            if f is not None: l.data.keyframe_insert('energy',frame=f)
        s.bake.default_value=.72*k; s.beam.default_value=.2*k; bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value=.22*min(k,1)
        if f is not None:
            s.bake.keyframe_insert('default_value',frame=f); s.beam.keyframe_insert('default_value',frame=f); bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].keyframe_insert('default_value',frame=f)
def cast(asleep,up=()):
    c={}
    for k,(x,y) in SPOT.items():
        p=c[k]=Piece(k,'white',(x,y,0),asleep=asleep and k not in up)
        p.tilt=None
        if asleep and k not in up: lie(p,FALL[k],FACE[k])
        else: p.rig.rotation_euler=(0,0,0); p.model.rotation_euler=(0,0,FACE[k])
    return c
def litter(seed=4):
    """The rest of the set, lying where it fell."""
    rnd=random.Random(seed)
    for k,col,x,y,z in (('pawn','black',-3.1,2.4,0),('rook','black',2.9,2.6,0),('knight','black',3.4,-.4,0),('pawn','white',-3.3,-.9,0),('queen','black',-.8,3.3,0),('pawn','black',2.6,-2.9,0),('bishop','black',-2.7,-2.9,0),('pawn','white',1.6,3.1,0)):
        p=Piece(k,col,(x,y,z),asleep=True); lie(p,rnd.uniform(-3.1,3.1),rnd.uniform(-3,3))
def breathe(c,n,period=48,amp=1,off=0):
    for i,p in enumerate(c.values()):
        for f in range(-2,n+6,4):
            a=2*math.pi*((f+off)/period)+i*1.1; p.pose(f,shoulderR=(4*amp*math.sin(a),0,-2*amp*math.sin(a)),shoulderL=(4*amp*math.sin(a+.4),0,2*amp*math.sin(a)),head=(1.4*amp*math.sin(a+.8),1.2*amp*math.sin(a),0))
def cam(lens,path,fstop=2.4,focus=None):
    """path: (frame, place, looking at) ..."""
    c,t=camera(lens,fstop,focus)
    for f,a,b in path:
        c.location=a; t.location=b; c.keyframe_insert('location',frame=f); t.keyframe_insert('location',frame=f)
    return c,t
GROUP_END=((.12,-9.7,2.9),(-.08,0,1.12))

if SHOT=='pour':
    lib.SC=bpy.context.scene; bpy.ops.wm.read_factory_settings(use_empty=True); lib.SC=S=bpy.context.scene; S.render.fps=FPS
    world('#5b7397',.55)
    W=bpy.data.worlds[-1]
    E=f'{lib.REPO}/public/tactica/env/bin/'
    def tex(name,scale,tint,rough=.55,metal=.4):
        m,Nn,K=nodes(name); b=Nn['Principled BSDF']; tc=Nn.new('ShaderNodeTexCoord'); mp=Nn.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=scale; K(tc.outputs['UV'],mp.inputs[0])
        for f,s in (('diff','Base Color'),('rough','Roughness'),('nor','Normal')):
            i=Nn.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(E+f'wall_{f}.jpg'); K(mp.outputs[0],i.inputs[0])
            if f=='diff': x=Nn.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=1; x.inputs[7].default_value=(*C(tint),1); K(i.outputs[0],x.inputs[6]); K(x.outputs[2],b.inputs[s])
            elif f=='nor': i.image.colorspace_settings.name='Non-Color'; n=Nn.new('ShaderNodeNormalMap'); K(i.outputs[0],n.inputs['Color']); K(n.outputs[0],b.inputs[s])
            else: i.image.colorspace_settings.name='Non-Color'; K(i.outputs[0],b.inputs[s])
        b.inputs['Metallic'].default_value=metal; return m
    R=8.2; TOP=12
    def tube(prof,m,seg=96):
        vs=[];fs=[];uv=[]; k=len(prof)
        for j in range(seg+1):
            a=2*math.pi*j/seg
            for r,z in prof: vs.append((math.sin(a)*r,-math.cos(a)*r,z)); uv.append((j/seg*6,z/9))
        for j in range(seg):
            for i in range(k-1): fs.append((j*k+i,(j+1)*k+i,(j+1)*k+i+1,j*k+i+1))
        me=bpy.data.meshes.new('tube'); me.from_pydata(vs,[],fs); l=me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv',[c for f in fs for v in f for c in uv[v]]); me.polygons.foreach_set('use_smooth',[True]*len(fs)); me.materials.append(m); return link(bpy.data.objects.new('tube',me))
    iron=tex('iron',(1,1,1),'#8fb09c'); rimm=tex('rim',(3,3,1),'#b9c4b8',metal=.7)
    ribs=[(R+(.25 if any(abs(z-q)<.35 for q in (3,7,10.2)) else 0),z) for z in np.linspace(-2,TOP,60)]
    tube(ribs,iron); tube([(R-.18,TOP),(R-.18,-2)],iron); tube([(R+.05+.3*math.cos(a),TOP+.3*math.sin(a)) for a in np.linspace(0,2*math.pi,14)],rimm)
    bpy.ops.mesh.primitive_circle_add(vertices=48,radius=R,fill_type='NGON',location=(0,0,1)); bpy.context.object.data.materials.append(plain('deep','#050505',1))
    # The yard behind: a brick wall, a lit window, a lamp, all far out of focus.
    bpy.ops.mesh.primitive_plane_add(size=1,location=(0,34,18),rotation=(math.pi/2,0,0)); w=bpy.context.object; w.scale=(80,60,1); m,Nn,K=nodes('brick'); br=Nn.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value=26; br.inputs['Color1'].default_value=(*C('#5b3428'),1); br.inputs['Color2'].default_value=(*C('#3c241f'),1); br.inputs['Mortar'].default_value=(*C('#20191a'),1); K(br.outputs[0],Nn['Principled BSDF'].inputs[0]); w.data.materials.append(m)
    for x,z,wd,h,c,e in ((-4.2,25,1.5,2.4,'#ffb45e',5),(-2.3,25,1.5,2.4,'#ffb45e',4),(6.5,29,1.5,2.4,'#ffa850',2.2),(6.8,19,.7,.7,'#ffd9a0',60),(-7.4,16,.5,.5,'#ff9a50',50),(2.2,21,.35,.35,'#ff8a40',46),(-1,18.5,.3,.3,'#ffc070',40)):
        bpy.ops.mesh.primitive_circle_add(vertices=24,radius=.5,fill_type='NGON',location=(x,33.6,z),rotation=(math.pi/2,0,0)) if wd<1 else bpy.ops.mesh.primitive_plane_add(size=1,location=(x,33.6,z),rotation=(math.pi/2,0,0)); q=bpy.context.object; q.scale=(wd,h,1); mm=plain('win',c,1,0,0,e); mm.cycles.emission_sampling='NONE'; q.data.materials.append(mm)
    # The board, tipped by someone out of the picture; the whole set slides.
    S.frame_start=-20; S.frame_end=N+4
    bpy.ops.rigidbody.world_add(); rw=S.rigidbody_world; rw.substeps_per_frame=30; rw.solver_iterations=20; rw.point_cache.frame_start=-20; rw.point_cache.frame_end=N+4; S.gravity=(0,0,-26)
    pivot=empty('tip',None,(0,5.2,15.2)); b=make_board(pivot); b.location=(0,4.45,0)
    bpy.ops.mesh.primitive_cube_add(size=1); col=bpy.context.object; col.data.transform(Matrix.Diagonal((8.9,8.9,1,1))); col.hide_render=True; col.rotation_mode='QUATERNION'
    bpy.ops.rigidbody.object_add(type='PASSIVE'); col.rigid_body.kinematic=True; col.rigid_body.friction=.62; col.rigid_body.collision_shape='BOX'; col.rigid_body.use_margin=True; col.rigid_body.collision_margin=.005
    for f,a,z in ((-20,8,15.4),(-8,17,15.4),(4,31,15.3),(20,42,15.3),(40,55,15.4),(60,62,15.7)): key(pivot,'rotation_euler',f,(rad(a),rad(-a*.16),0)); key(pivot,'location',f,(0,5.4,z))
    for f in range(-20,N+5):
        S.frame_set(f); m_=pivot.matrix_world@Matrix.Translation((0,4.45,-.5)); col.location=m_.translation; col.rotation_quaternion=m_.to_quaternion(); col.keyframe_insert('location',frame=f); col.keyframe_insert('rotation_quaternion',frame=f)
    S.frame_set(-20)
    back='rook knight bishop queen king bishop knight rook'.split(); proxies=[]; rnd=random.Random(3); bpy.context.view_layer.update()
    def hull(kind):
        import bmesh
        root,new=lib._template(kind,'white'); bm=bmesh.new(); dg=None
        q=Piece(kind,'white',(0,0,0),asleep=True); bpy.context.view_layer.update()
        for o in q.all:
            if o.type!='MESH' or o.parent not in (q.at['body'],q.at['head']): continue
            for v in list(o.data.vertices)[::3]: bm.verts.new(o.matrix_world@v.co)
        bmesh.ops.convex_hull(bm,input=bm.verts[:]); bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS'); me=bpy.data.meshes.new('hull_'+kind); bm.to_mesh(me); bm.free()
        for o in q.all+[q.rig,q.pivot]: bpy.data.objects.remove(o)
        return me
    hulls={k:hull(k) for k in set(back)|{'pawn'}}; S.frame_set(-20); M=pivot.matrix_world.copy()
    # A game half played, some already down: they leave in ones and twos, not in rows.
    cells=[(i,r) for i in range(8) for r in range(8)]; rnd.shuffle(cells); cells=sorted(cells[:44],key=lambda c:c[1]+rnd.uniform(0,3))[:32]; bag=[(c_,k) for c_ in ('white','black') for k in back+['pawn']*8]; rnd.shuffle(bag)
    for (i,r),(col_,kind) in zip(cells,bag):
        if 1:
            if 1:
                h=link(bpy.data.objects.new('px',hulls[kind])); h.hide_render=True
                h.matrix_world=M@Matrix.Translation((i-3.5+rnd.uniform(-.09,.09),4.45+r-3.5+rnd.uniform(-.09,.09),.012 if (up:=rnd.random()<.72) else .41))@Matrix.Rotation(rnd.uniform(-3.1,3.1),4,'Z')@Matrix.Rotation(0 if up else math.pi/2,4,'X')
                bpy.context.view_layer.objects.active=h; bpy.ops.object.select_all(action='DESELECT'); h.select_set(True); bpy.ops.rigidbody.object_add(type='ACTIVE'); rb=h.rigid_body
                rb.collision_shape='CONVEX_HULL'; rb.friction=rnd.uniform(.34,.8); rb.restitution=.22; rb.mass=.3+.15*len(kind)/4; rb.linear_damping=.02; rb.angular_damping=.05; rb.use_margin=True; rb.collision_margin=.004
                p=Piece(kind,col_,(0,0,0),asleep=True); proxies.append((h,p))
    tr={}
    for f in range(-20,N+4):
        S.frame_set(f); dg=bpy.context.evaluated_depsgraph_get()
        for i,(h,p) in enumerate(proxies): tr[f,i]=h.evaluated_get(dg).matrix_world.copy()
    for i,(h,p) in enumerate(proxies):
        p.rig.rotation_mode='QUATERNION'; last=None
        for f in range(-1,N+4):
            l,q,_=tr[f,i].decompose()
            if last and last.dot(q)<0: q.negate()
            last=q; p.rig.location=l; p.rig.rotation_quaternion=q; p.rig.keyframe_insert('location',frame=f); p.rig.keyframe_insert('rotation_quaternion',frame=f)
        interp(p.rig,'LINEAR'); bpy.data.objects.remove(h)
    if os.environ.get('SIMDBG'):
        for i in (0,1,3,4,8,20):
            k='pawn' if i%2 else back[i//2%8]; a=np.array([w.co[:] for w in hulls[k].vertices]); print(i,k,[tuple(round(x,2) for x in tr[f,i].translation) for f in (-20,-19,-18,-17,-15,-12)],len(a),a.min(0).round(2),a.max(0).round(2))
        os._exit(0)
    print('SIM',[(f,sum(1 for i in range(32) if tr[f,i].translation.y>5),sum(1 for i in range(32) if tr[f,i].translation.z<10),sum(1 for i in range(32) if tr[f,i].translation.z>30)) for f in range(-20,N,6)],flush=True)
    bpy.data.objects.remove(col); bpy.ops.rigidbody.world_remove()
    lamp('SUN',(0,0,0),'#9db8e6',1.1,.2,(.5,1,-1.3)); lamp('AREA',(-9,-4,24),'#ffc98a',3600,3,(0,5,15)); lamp('AREA',(9,14,24),'#88b0ff',4200,4,(0,5,14)); lamp('AREA',(0,-3,19),'#ffd2a0',800,2,(0,7,10))
    cam(44,((0,(1.7,-7.4,14.6),(-.2,4.8,15.7)),(26,(1.4,-7.2,14.7),(-.2,4.6,14.9)),(N,(1.0,-6.6,15.6),(-.2,3.2,12.6))),.22,empty('fo',None,(0,3.4,15)))
    setup(sm,sc,exposure=.25)

elif SHOT=='fall':
    load('bin.blend'); lib.SC=S=bpy.context.scene; world('#38557f',.6)
    for o in list(bpy.data.objects):
        if o.type=='MESH' and not o.name.startswith('wall'): bpy.data.objects.remove(o)
    for m in bpy.data.materials:
        if m.node_tree:
            for n in m.node_tree.nodes:
                if n.type=='BUMP': [m.node_tree.links.remove(l) for l in list(n.outputs[0].links)]
    # The lid, on its hinge.
    h=empty('hinge',None,(0,10.6,12.1)); bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=10.9,depth=.3); L=bpy.context.object; L.parent=h; L.location=(0,-10.6,0); L.data.materials.append(plain('lidm','#3a4a42',.55,.4))
    for f,a in ((0,-128),(20,-124),(31,-92),(40,-36),(45,0),(47,-2.2),(50,0)): key(h,'rotation_euler',f,(rad(a),0,0))
    interp(h,'BEZIER'); rnd=random.Random(8)
    lamp('AREA',(-9,3,19),'#ffbe82',7000,3,(3,0,2)); lamp('AREA',(6,-6,17),'#a9c4ff',4200,5,(0,0,3)); lamp('AREA',(3,-5,-1.6),'#ffd9b0',420,3,(0,0,5))
    sky=bpy.context.scene.world.node_tree.nodes['Background'].inputs[1]
    for f,v in ((0,.6),(37,.6),(45,0)): sky.default_value=v; sky.keyframe_insert('default_value',frame=f)
    for o in bpy.data.objects:
        if o.type=='LIGHT':
            e0=o.data.energy
            for f,v in ((0,e0),(35,e0),(44,0)): o.data.energy=v; o.data.keyframe_insert('energy',frame=f)
    kinds='pawn knight bishop rook queen king'.split()
    for i in range(30):
        hero=i==0; k='king' if hero else rnd.choice(kinds); p=Piece(k,'white' if hero or i%2 else 'black',asleep=True); a=rnd.uniform(0,6.28); d=rnd.uniform(1.1,4.6); t0=rnd.uniform(-10,34) if not hero else 13
        x,y=(math.cos(a)*d,math.sin(a)*d) if not hero else (.35,-.1); g=17 if not hero else 13; p.rig.rotation_mode='XYZ'; r0=[rnd.uniform(0,6.28) for _ in range(3)] if not hero else (2.6,.3,.2); w=[rnd.uniform(-3.4,3.4) for _ in range(3)] if not hero else (-1.7,.5,.7)
        for f in range(-1,N+3):
            t=(f-t0)/24; z=15.5-2*t-.5*g*t*t if t>0 else 15.5+(-t)*9; p.rig.location=(x*(1-.0*t),y,max(z,-6)); p.rig.rotation_euler=[r0[j]+w[j]*t for j in range(3)]; p.rig.keyframe_insert('location',frame=f); p.rig.keyframe_insert('rotation_euler',frame=f)
        interp(p.rig,'LINEAR')
    c,t=cam(14,((0,(0,-.6,-1.5),(0,.6,12)),(N,(0,-.3,-1.9),(0,.2,12))),4,empty('fo',None,(0,0,5)))
    setup(sm,sc,exposure=-.2)

elif SHOT=='light':
    B=Bin(0); c=cast(True); litter(); dust(109,(-3,-4,0),(3,6,6),seed=3,frames=(-10,N+10))
    for f,k in ((0,0),(9,0),(10,.5),(12,.12),(15,.75),(17,.45),(24,1),(N,1)): B.on(k,f)
    for l in (B.fill,): 
        for f,k in ((0,0),(24,80),(N,200)): l.data.energy=k; l.data.keyframe_insert('energy',frame=f)
    cam(40,((0,(.9,-6.6,6.4),(0,.8,1.4)),(20,(.85,-6.3,5.7),(0,.7,1.1)),(N,(.5,-4.6,1.9),(.45,-1.2,.35))),2.2)
    setup(sm,sc,exposure=.1)

elif SHOT in('eyes','rise1'):
    B=Bin(1); c=cast(True); litter(); dust(67,(-2,-3,0),(2.5,4,4),seed=5,frames=(-10,N+10)); p=c['pawn']; B.fill.data.energy=220
    if SHOT=='eyes':
        open_eyes(p,8); blink(p,38)
        for f,x,z in ((0,0,0),(17,0,0),(19,-.3,.05),(26,-.3,.05),(28,.32,.1),(35,.32,.1),(37,0,0),(48,0,.0)): p.look(x,z,f)
        lamp('AREA',(.2,-4.2,2.6),'#fff3e2',62,1.2,(1,-1.4,.3))
        cam(55,((0,(1.12,-3.75,.62),(1.02,-1.35,.36)),(N,(1.08,-3.15,.5),(1.04,-1.35,.36))),1.8)
    else:
        p.eyes(1); rise(p,5); 
        for f,x,z in ((0,0,0),(12,0,.0),(21,0,0)): p.look(x,z,f)
        lamp('AREA',(-1.4,-4.6,2.6),'#fff3e2',95,1.4,(.2,-1.3,.8))
        cam(42,((0,(.75,-5.3,.62),(.6,-1.35,.45)),(9,(.6,-5.1,.6),(.35,-1.35,.7)),(N,(.4,-4.7,.62),(.2,-1.35,.82))),2.0)
    setup(sm,sc,exposure=.1)

elif SHOT.startswith('rise'):
    pairs=dict(rise2=('knight','bishop'),rise3=('rook','queen'),rise4=('king',))[SHOT]; order=['pawn','knight','bishop','rook','queen','king']; done=order[:order.index(pairs[0])]
    B=Bin(1); c=cast(True,done); litter(); dust(50,(-2.5,-3,0),(2.5,4,4),seed=6,frames=(-10,N+10)); B.fill.data.energy=260
    for i,k in enumerate(pairs):
        p=c[k]; p.eyes(0); rise(p,(0 if i==0 else 3) if len(pairs)>1 else 1,hop=.4)
        for f,e in ((3+3*i,0),(7+3*i,.2),(10+3*i,1.1),(12+3*i,1)): p.eyes(e,f)
    if SHOT=='rise2': path=((0,(-.3,-5.6,.7),(.12,-.45,1.15)),(N,(-.1,-5.1,.72),(.14,-.45,1.3))); L=27; c['pawn'].rig.location=(.2,-9,0)
    elif SHOT=='rise3': path=((0,(.2,-4.3,.5),(-.12,.95,1.2)),(N,(.05,-3.95,.5),(-.12,.95,1.4))); L=27; [setattr(c[k].rig,'location',(0,-12,0)) for k in ('pawn','knight','bishop')]
    else: path=((0,(.5,-2.9,.5),(0,1.15,.7)),(9,(.42,-2.75,.48),(0,1.15,1.15)),(N,(.3,-2.45,.45),(0,1.15,1.32))); L=36; [setattr(c[k].rig,'location',(0,-12,0)) for k in ('pawn','knight','bishop')]
    lamp('AREA',(-2,-5,3),'#fff3e2',125,1.6,(0,.5,.9)); cam(L,path,2.4); setup(sm,sc,exposure=.1)

elif SHOT in('group','hold','yes','refused'):
    SPOT.update(rook=(-1.6,1.0),queen=(1.58,1.0),knight=(-.86,-.45),bishop=(.92,-.45),pawn=(.06,-1.4),king=(0,1.2))
    B=Bin(1); c=cast(False); litter(9); lamp('AREA',(2.5,-7,2.2),'#ffeeda',170,2,(0,0,1)); a,t=GROUP_END
    if SHOT=='group':
        breathe(c,N,off=-20); dust(92,(-3,-4,0),(3,5,6),seed=7,frames=(-10,N+10))
        cam(50,((0,(2.7,-6.0,.6),(.0,.1,.95)),(38,(.9,-8.4,1.9),(-.04,0,1.08)),(58,a,t),(N+4,a,t)),2.8)
        for i,(k,p) in enumerate(c.items()):
            for f,x,z in ((0,-.18+.07*i,.16),(32+i*2,-.18+.07*i,.16),(35+i*2,.02,.02)): p.look(x,z,f)
            blink(p,32+i*2)
            T=dict(pawn=.35,knight=-.3,bishop=.4,rook=-.35,queen=.3,king=.2)[k]
            for f,r in ((0,T),(30+i*2,T),(40+i*2,0)): p.model.rotation_euler=(0,0,FACE[k]+r); p.model.keyframe_insert('rotation_euler',frame=f)
    else:
        breathe(c,N,48,1 if SHOT=='hold' else .3); dust(92,(-3,-4,0),(3,5,6),seed=7,frames=(-10,N+10)); cam(50,((0,a,t),(N,a,t)),2.8)
        [p.look(.02,.02) for p in c.values()]
        if SHOT=='hold': blink(c['pawn'],20); blink(c['queen'],31); blink(c['rook'],9)
    if SHOT=='yes':
        # The light floods in, weapons go up, and the name is there.
        for f,k in ((0,1),(3,3.2),(14,1.5),(N,1.35)): B.on(k*.8 if f==3 else k,f)
        for l,p0 in ((B.fill,330),):
            for f,k in ((0,1),(6,1.4),(N,1.2)): l.data.energy=p0*k; l.data.keyframe_insert('energy',frame=f)
        for i,(k,p) in enumerate(c.items()):
            f=2+i; j=p.pivot
            for d,z,s in ((0,0,1),(3,0,.90),(7,.22,1.07),(11,0,.93),(15,0,1.02),(19,0,1)): j.location=(0,0,z); q=1/math.sqrt(s); j.scale=(q,q,s); j.keyframe_insert('location',frame=f+d); j.keyframe_insert('scale',frame=f+d)
            up=dict(pawn=(-62,0,-18),knight=(-55,0,-30),bishop=(-58,0,-16),rook=(-40,0,-18),queen=(-46,0,-14),king=(-60,0,-14))[k]; ul=dict(knight=(-55,0,30)).get(k,(-10,0,10))
            for o in ('shoulderR','shoulderL'): p.at[o].animation_data_clear()
            p.pose(f+2,shoulderR=(8,0,0),shoulderL=(6,0,0)); p.pose(f+8,shoulderR=[1.1*q for q in up],shoulderL=[1.1*q for q in ul]); p.pose(f+13,shoulderR=up,shoulderL=ul); p.pose(N,shoulderR=[.94*q for q in up],shoulderL=ul)
        font=bpy.data.fonts.load(f'{HERE}/cinzel.ttf'); gold=plain('gold','#f0b44a',.26,1,0,.42); 
        for i,(txt,z,sz) in enumerate((('CHESS',3.46,.66),('TACTICA',2.86,.66))):
            cu=bpy.data.curves.new('title','FONT'); cu.body=txt; cu.font=font; cu.align_x='CENTER'; cu.size=sz; cu.extrude=.06; cu.bevel_depth=.007; cu.bevel_resolution=2; cu.space_character=1.05; cu.materials.append(gold); o=link(bpy.data.objects.new('title',cu)); o.rotation_euler=(rad(90-3),0,0)
            for f,yy,s in ((5+i*2,-5.4,1.9),(12+i*2,-1.0,.98),(16+i*2,-1.0,1.0),(N,-1.35,1.0)): o.location=(-.02,yy,z); o.scale=(s,)*3; o.keyframe_insert('location',frame=f); o.keyframe_insert('scale',frame=f)
            o.hide_render=False
            for f,v in ((0,.0001),(5+i*2-1,.0001)): o.scale=(v,)*3; o.keyframe_insert('scale',frame=f)
        l=lamp('AREA',(-5,-5,4.6),'#fff2d8',1100,.8,(0,-1.2,3.2))
        for f,x in ((8,-6),(30,1),(N,3)): l.location=(x,-5.5,5); l.keyframe_insert('location',frame=f)
    if SHOT=='refused':
        for f,k in ((0,1),(5,.15),(7,.5),(10,.05),(20,.10),(N,.10)): B.on(k,f)
        r=lamp('AREA',(0,-5,.3),'#ff2a14',0,3,(0,0,1)); 
        for f,k in ((0,0),(12,0),(16,210),(N,150)): r.data.energy=k; r.data.keyframe_insert('energy',frame=f)
        for i,p in enumerate(c.values()):
            for f,k in ((0,1),(9,1),(11,.04),(14,.04),(16,.72),(N,.66)): p.eyes(k,f)
            for f,q in ((0,0),(12,0),(14,1),(N,1)): p.look(0,0,f,red=q)
            p.at['head'].animation_data_clear(); p.pose(12,head=(0,0,0)); p.pose(20,head=(9,0,0)); p.pose(N,head=(12,0,0))
    setup(sm,sc,exposure=.1)
go(SHOT,fr,WHICH)
