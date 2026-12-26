"""The climb out of the bin, shown before the icy lake:  climb.py <rim|down|away> <scale %> <samples> <frames> [main|fx|both]

Night, snow: the pawn is first over the rim, they come down the rubbish heaped
against the bin, and set off toward the mountains (the icy lake's own sky)."""
from lib import *
import lib
SHOT=sys.argv.pop(1); WHICH=sys.argv[4] if len(sys.argv)>4 else 'both'; sc,sm,fr=args()
LEN=dict(rim=62,down=66,away=76); N=LEN[SHOT]; rad=math.radians; rnd=random.Random(5)
def noise(x,y,n=5):
    """Soft layered noise (value noise on a fixed grid)."""
    P=np.random.default_rng(3).random((64,64)); x,y=np.asarray(x,float),np.asarray(y,float); s=0; t=0; a=1
    for o in range(n):
        i,j=np.floor(x).astype(int),np.floor(y).astype(int); f,g=x-i,y-j; f,g=f*f*(3-2*f),g*g*(3-2*g); q=lambda u,v: P[u%64,v%64]
        s=s+a*((q(i,j)*(1-f)+q(i+1,j)*f)*(1-g)+(q(i,j+1)*(1-f)+q(i+1,j+1)*f)*g); t+=a; a*=.5; x,y=x*2.03+17.1,y*2.03+5.3
    return s/t
ss=lambda a,b,v: (lambda t: t*t*(3-2*t))(np.clip((np.asarray(v,float)-a)/(b-a),0,1))
bpy.ops.wm.read_factory_settings(use_empty=True); lib.SC=S=bpy.context.scene; S.render.fps=FPS
R=8.2; TOP=12; RIM=TOP+.33
def heap(x,y):
    """The snow over the ground and over the rubbish leaning on the bin."""
    d=np.hypot(x,y)-R; k=ss(9.5,0,d+.9*np.abs(x)*.35)*ss(8,3,np.abs(x)); return .55*noise(x*.22+3,y*.22)-.2+k*9.6*(.86+.28*noise(x*.5,y*.5))+.35*noise(x*.9,y*.9)*ss(12,3,np.abs(x))
def grid(name,X,Y,Z,m):
    n,k=X.shape; me=bpy.data.meshes.new(name); me.from_pydata(np.stack([X,Y,Z],-1).reshape(-1,3).tolist(),[],[(i*k+j,(i+1)*k+j,(i+1)*k+j+1,i*k+j+1) for i in range(n-1) for j in range(k-1)]); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); me.materials.append(m); return link(bpy.data.objects.new(name,me))
def snow_mat():
    m,Nn,K=nodes('snow'); b=Nn['Principled BSDF']; b.inputs['Base Color'].default_value=(.82,.88,.96,1); b.inputs['Roughness'].default_value=.75; b.inputs['Sheen Weight'].default_value=.3
    tc=Nn.new('ShaderNodeTexCoord'); n=Nn.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=7; n.inputs['Detail'].default_value=6; bp=Nn.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.35; bp.inputs['Distance'].default_value=.12; K(tc.outputs['Object'],n.inputs['Vector']); K(n.outputs[0],bp.inputs['Height']); K(bp.outputs[0],b.inputs['Normal']); return m
SNOW=snow_mat()
def falling(n,lo,hi,seed=1,size=(.016,.045),fall=2.6,wind=.7):
    """Snow in the air (drawn with the haze: see split_fx)."""
    r=random.Random(seed); m=plain('mote','#eaf2ff',1,0,0,.75); m.cycles.emission_sampling='NONE'; import bmesh; me=bpy.data.meshes.new('mote'); bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1); bm.to_mesh(me); bm.free(); me.materials.append(m)
    for i in range(n):
        o=link(bpy.data.objects.new('mote',me)); s=r.uniform(*size); o.scale=(s,)*3; o.visible_shadow=False; o.visible_diffuse=False; o.visible_glossy=False; p=V([r.uniform(lo[k],hi[k]) for k in range(3)]); q=r.uniform(.7,1.3)
        for f in (-4,N+4): t=(f-N/2)/24; o.location=p+V((wind*q*t,.2*q*t,-fall*q*t)); o.keyframe_insert('location',frame=f)
        interp(o,'LINEAR')
def tex(name,scale,tint,metal=.4):
    E=f'{lib.REPO}/public/tactica/env/bin/'; m,Nn,K=nodes(name); b=Nn['Principled BSDF']; tc=Nn.new('ShaderNodeTexCoord'); mp=Nn.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=scale; K(tc.outputs['UV'],mp.inputs[0])
    for f,s in (('diff','Base Color'),('rough','Roughness'),('nor','Normal')):
        i=Nn.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(E+f'wall_{f}.jpg'); K(mp.outputs[0],i.inputs[0])
        if f!='diff': i.image.colorspace_settings.name='Non-Color'
        if f=='diff': x=Nn.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=1; x.inputs[7].default_value=(*C(tint),1); K(i.outputs[0],x.inputs[6]); K(x.outputs[2],b.inputs[s])
        elif f=='nor': n=Nn.new('ShaderNodeNormalMap'); K(i.outputs[0],n.inputs['Color']); K(n.outputs[0],b.inputs[s])
        else: K(i.outputs[0],b.inputs[s])
    b.inputs['Metallic'].default_value=metal; return m
def tube(prof,m,seg=96):
    vs=[];fs=[];uv=[]; k=len(prof)
    for j in range(seg+1):
        a=2*math.pi*j/seg
        for r,z in prof: vs.append((math.sin(a)*r,-math.cos(a)*r,z)); uv.append((j/seg*6,z/9))
    for j in range(seg):
        for i in range(k-1): fs.append((j*k+i,(j+1)*k+i,(j+1)*k+i+1,j*k+i+1))
    me=bpy.data.meshes.new('tube'); me.from_pydata(vs,[],fs); l=me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv',[c for f in fs for v in f for c in uv[v]]); me.polygons.foreach_set('use_smooth',[True]*len(fs)); me.materials.append(m); return link(bpy.data.objects.new('tube',me))
def the_bin():
    iron=tex('iron',(1,1,1),'#b8dcc4'); rimm=tex('rim',(3,3,1),'#b9c4b8',.7)
    tube([(R+(.25 if any(abs(z-q)<.35 for q in (3,7,10.2)) else 0),z) for z in np.linspace(-2,TOP,60)],iron); tube([(R-.18,TOP),(R-.18,-2)],iron); tube([(R+.05+.3*math.cos(a),TOP+.3*math.sin(a)) for a in np.linspace(0,2*math.pi,14)],rimm)
    # Snow lying along the rim, worn away in front where they come over.
    a=np.linspace(0,2*math.pi,300); u=np.linspace(0,math.pi,9); A,U=np.meshgrid(a,u,indexing='ij'); q=(.25+.75*ss(.10,.5,np.abs((A+math.pi)%(2*math.pi)-math.pi)))*(.7+.6*noise(A*9,0*A+2)); grid('cap',np.sin(A)*(R+.05+.34*np.cos(U)),-np.cos(A)*(R+.05+.34*np.cos(U)),TOP+.16+.36*np.sin(U)*q,SNOW)
    bpy.ops.mesh.primitive_circle_add(vertices=48,radius=R-.1,fill_type='NGON',location=(0,0,9.2)); bpy.context.object.data.materials.append(plain('deep','#120d0a',1))
    # The lid, leaning open behind.
    bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=8.9,depth=.4,location=(-8.5,11.5,14.5),rotation=(rad(72),rad(-24),0)); bpy.context.object.data.materials.append(iron); bpy.ops.mesh.primitive_torus_add(major_radius=8.8,minor_radius=.3,location=(-8.5,11.5,14.5),rotation=(rad(72),rad(-24),0)); bpy.context.object.data.materials.append(rimm)
def the_yard():
    bpy.ops.mesh.primitive_plane_add(size=1,location=(0,34,18),rotation=(math.pi/2,0,0)); w=bpy.context.object; w.scale=(110,70,1); m,Nn,K=nodes('brick'); br=Nn.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value=34; br.inputs['Color1'].default_value=(*C('#8a5244'),1); br.inputs['Color2'].default_value=(*C('#5a3a38'),1); br.inputs['Mortar'].default_value=(*C('#262228'),1); K(br.outputs[0],Nn['Principled BSDF'].inputs[0]); w.data.materials.append(m)
    for x,z,wd,h,c,e in ((-12,29,4,6.4,'#ffb45e',3.4),(1,29,4,6.4,'#26324a',.5),(14,29,4,6.4,'#ffa850',2.4),(-12,16,4,6.4,'#26324a',.5),(1.5,16,4,6.4,'#ffb45e',3.2),(14,16,4,6.4,'#ffb45e',2.8),(1,42,4,6.4,'#ffb45e',2.6),(-12,42,4,6.4,'#26324a',.5)):
        bpy.ops.mesh.primitive_plane_add(size=1,location=(x,33.7,z),rotation=(math.pi/2,0,0)); q=bpy.context.object; q.scale=(wd,h,1); mm=plain('win',c,1,0,0,e); mm.cycles.emission_sampling='NONE'; q.data.materials.append(mm); f=plain('sash','#2a2422',.6)
        for dx,dz,sx,sz in ((0,0,.22,h),(0,0,wd,.22),(0,-h/2,wd+1,.7),(0,h/2,wd+.6,.5),(-wd/2,0,.4,h),(wd/2,0,.4,h)): bpy.ops.mesh.primitive_cube_add(size=1,location=(x+dx,33.4,z+dz)); b=bpy.context.object; b.scale=(sx,.5,sz); b.data.materials.append(f)
        bpy.ops.mesh.primitive_cube_add(size=1,location=(x,33,z-h/2+.55)); b=bpy.context.object; b.scale=(wd+1,1,.4); b.data.materials.append(SNOW)
    x,y=np.meshgrid(np.linspace(-34,34,340),np.linspace(-44,34,390),indexing='ij'); grid('ground',x,y,heap(x,y),SNOW)
    import bmesh
    bag,card,card2=plain('bag','#15161b',.28),plain('card','#a5713f',.95),plain('card2','#7d5230',.95)
    for i in range(30):        # what the snow has fallen on
        a=rnd.uniform(-1.15,1.15); d=R+rnd.uniform(.6,8); x0,y0=math.sin(a)*d,-math.cos(a)*d
        if abs(x0)<2.0: x0=math.copysign(2.0+rnd.uniform(0,2.6),x0)
        z0=float(heap(np.array(x0),np.array(y0)))
        if i%4:
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5,radius=rnd.uniform(1.0,1.9),location=(x0,y0,z0)); o=bpy.context.object; co=np.array([v.co[:] for v in o.data.vertices]); L=np.linalg.norm(co,axis=1)[:,None]; e=co/L; w=.82+.5*(noise(e[:,0]*3+i,e[:,1]*3+e[:,2]*2)-.5)+.12*np.abs(np.sin(np.arctan2(e[:,1],e[:,0])*9+e[:,2]*4))*e[:,2]; o.data.vertices.foreach_set('co',(e*w[:,None]*L*np.array([1.1,1.1,.85])).ravel()); o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons)); o.data.materials.append(bag)
        else: bpy.ops.mesh.primitive_cube_add(size=rnd.uniform(1.4,2.4),location=(x0,y0,z0+.2),rotation=(rnd.uniform(-.4,.4),rnd.uniform(-.4,.4),rnd.uniform(0,3))); bpy.context.object.data.materials.append(card if i%2 else card2)
def ahead():
    """The icy lake's own sky and peaks, all round the far end."""
    m,Nn,K=nodes('far'); Nn.remove(Nn['Principled BSDF']); i=Nn.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(f'{lib.REPO}/public/tactica/worlds/ice/far.jpg'); e=Nn.new('ShaderNodeEmission'); K(i.outputs[0],e.inputs[0]); e.inputs[1].default_value=1.15; K(e.outputs[0],Nn['Material Output'].inputs[0])
    n,k,D=90,20,260; vs=[];uv=[];fs=[]
    for a in range(n+1):
        for b in range(k+1): h=rad(-100+200*a/n); el=rad(-9+59*b/k); vs.append((-math.sin(h)*D,-math.cos(h)*D-20,math.tan(el)*D+3)); uv.append((a/n,b/k))
    for a in range(n):
        for b in range(k): fs.append((a*(k+1)+b,a*(k+1)+b+1,(a+1)*(k+1)+b+1,(a+1)*(k+1)+b))
    me=bpy.data.meshes.new('far'); me.from_pydata(vs,[],fs); l=me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv',[c for f in fs for v in f for c in uv[v]]); me.materials.append(m); o=link(bpy.data.objects.new('far',me)); o.visible_shadow=False
def cam(lens,path,fstop=2.8,focus=None):
    c,t=camera(lens,fstop,focus)
    for f,a,b in path: c.location=a; t.location=b; c.keyframe_insert('location',frame=f); t.keyframe_insert('location',frame=f)
    return c,t
def hop(p,f0,f1,a,b,h=.6,land=1):
    """Springs from a to b, squashing before and after."""
    P=p.pivot; g=lambda s,f: [setattr(P,'scale',(1/math.sqrt(s),1/math.sqrt(s),s)),P.keyframe_insert('scale',frame=f)]
    g(1,f0-5); g(.80,f0-1); g(1.12,f0+2); g(1.04,(f0+f1)//2+1); g(1.0,f1-1); g(.76 if land else .9,f1+2); g(1.06,f1+5); g(1,f1+8)
    for f in range(f0,f1+1): t=(f-f0)/(f1-f0); q=V(a).lerp(V(b),t); q.z+=4*h*t*(1-t); p.rig.location=q; p.rig.keyframe_insert('location',frame=f)
    p.pose(f0-1,shoulderR=(24,0,-6),shoulderL=(24,0,6)); p.pose(f0+4,shoulderR=(-70,0,-34),shoulderL=(-70,0,34)); p.pose(f1+1,shoulderR=(-20,0,-40),shoulderL=(-20,0,40)); p.pose(f1+8,shoulderR=(0,0,0),shoulderL=(0,0,0))
def blink(p,f):
    for d,k in ((0,1),(2,.05),(4,1)): p.eyes(k,f+d)
moon=dict(color='#9dbcf0')
if SHOT in ('rim','down'):
    world('#24365c',.55); the_bin(); the_yard()
    lamp('SUN',(0,0,0),'#a9c4ff',1.5,.1,(-.55,.75,-1.0)); lamp('SPOT',(-13,-9,27),'#ffbe7a',21000,.8,(0,-9,9),1.0); lamp('AREA',(9,14,24),'#7fa8ff',5200,4,(0,0,12)); lamp('AREA',(0,-1,10),'#ffb060',260,3,(0,-6,14)); lamp('AREA',(5,-24,7),'#8fb0f0',9000 if SHOT=='rim' else 4200,6,(0,-8,9)); lamp('AREA',(-7,20,14),'#ffb878',9000,8,(0,34,18)); lamp('AREA',(12,22,24),'#ffc890',7000,8,(6,34,22))
if SHOT=='rim':
    falling(420,(-9,-15,8),(9,10,21),2); back=(-.35,-6.9,9.6); on=(-.35,-8.25,RIM)
    p=Piece('pawn','white',back); p.rig.location=back; p.rig.keyframe_insert('location',frame=-6)
    # First its hands and eyes over the edge, then up.
    for f,z in ((-6,10.6),(5,11.55),(9,11.45),(14,11.5),(17,11.35)): p.rig.location=(on[0],-7.45,z); p.rig.keyframe_insert('location',frame=f)
    hop(p,18,27,(on[0],-7.45,11.35),on,.75); p.look(0,.1,0); p.look(-.25,.1,8); p.look(.25,.1,13); p.look(0,.05,18); p.look(0,.1,34); p.look(0,.5,44); blink(p,36)
    p.pose(-6,shoulderR=(-95,0,-14),shoulderL=(-95,0,14)); p.pose(14,shoulderR=(-95,0,-14),shoulderL=(-95,0,14)); p.pose(40,head=(0,0,0)); p.pose(48,head=(-16,0,0)); p.pose(N,head=(-18,0,0))
    for i,(k,x,f0) in enumerate((('knight',.95,30),('bishop',-1.6,36),('queen',2.15,43))):
        q=Piece(k,'white',(x,-7.4,9.4)); q.rig.location=(x,-7.4,9.6); q.rig.keyframe_insert('location',frame=f0-8); y=-math.sqrt((R+.05)**2-x*x); hop(q,f0,f0+9,(x,y+.9,11.0),(x,y,RIM),.8); q.look(0,.1,0); q.look(0,.45,f0+14)
    cam(46,((0,(1.3,-13.6,12.5),(-.3,-8,12.8)),(26,(1.1,-13.3,12.5),(-.2,-8.2,13.0)),(N,(.5,-15.6,12.8),(.15,-8.2,13.5))),1.6,empty('fo',None,(0,-8.2,12.8))); setup(sm,sc,exposure=.15)
elif SHOT=='down':
    falling(620,(-9,-31,0),(9,-6,17),3); order=(('pawn',-.2,0),('knight',1.1,7),('rook',-1.5,12),('queen',.6,20),('bishop',-.9,27),('king',.3,35))
    for i,(k,x,t0) in enumerate(order):
        p=Piece(k,'white',(0,0,0)); at=[(x*.7,-math.sqrt((R+.05)**2-(x*.7)**2),RIM)]; y=-9.6
        while y>-21.5: at.append((x*(1+(-y-9)*.09)+rnd.uniform(-.25,.25),y,float(heap(np.array(x*(1+(-y-9)*.09)),np.array(y)))+.02)); y-=2.0+.12*i%3*.2
        f=t0-14+0; p.rig.location=at[0]; p.rig.keyframe_insert('location',frame=-20); p.look(0,-.2,0)
        for a,b in zip(at,at[1:]):
            hop(p,f,f+8,a,b,.55); f+=9
        for j in range(-20,f,9): p.pivot.rotation_euler=(rad(-7),0,rad(5*(-1)**(j//9))); p.pivot.keyframe_insert('rotation_euler',frame=j)
    cam(30,((0,(3.4,-27.5,3.4),(-.1,-10,8.6)),(N,(2.4,-28.6,2.2),(0,-14,5.4))),4,empty('fo',None,(0,-13,6))); setup(sm,sc,exposure=.15)
else:
    WALK=(('pawn',-.3,-11.7),('knight',-1.35,-10.6),('bishop',1.35,-10.7),('rook',-2.6,-9.4),('queen',2.55,-9.5),('king',.75,-8.9))
    world('#2c4a7c',.8); ahead(); x,y=np.meshgrid(np.concatenate([np.linspace(-60,-4,150),np.linspace(-3.9,3.9,200),np.linspace(4,60,150)]),np.concatenate([np.linspace(-190,-20,320),np.linspace(-19.9,4,420)]),indexing='ij'); d=np.abs(x+1.5*np.sin(y*.06)); marks=np.zeros(x.shape)
    for k,x0,y0 in WALK: near=(np.abs(x-x0)<.6)&(y>y0-6)&(y<4); u=(y[near]-y0)/.62; j=np.round(u); marks[near]=np.minimum(marks[near],-.13*ss(.36,.20,np.hypot(x[near]-x0-.12*(-1)**j,(u-j)*.62)))
    grid('ground',x,y,marks+.5*noise(x*.16+3,y*.16)+.12*noise(x*.8,y*.8)+3.4*ss(5,34,d)*noise(x*.05+1,y*.05)-.35-1.2*ss(-60,-190,y),SNOW)
    G=lambda x,y: float(.5*noise(np.array(x*.16+3),np.array(y*.16))+.12*noise(np.array(x*.8),np.array(y*.8))+3.4*ss(5,34,abs(x+1.5*math.sin(y*.06)))*noise(np.array(x*.05+1),np.array(y*.05))-.35)
    lamp('SUN',(0,0,0),'#a8c6ff',2.2,.06,(.35,.8,-.62)); lamp('AREA',(-5,-2,7),'#ffc890',900,3,(0,-12,0)); lamp('AREA',(-9,-30,14),'#5affc0',900,12,(0,-13,1)); falling(560,(-7,-30,0),(7,-2,10),4)
    for i,(k,x,y0) in enumerate(WALK):
        p=Piece(k,'white',(x,y0,0)); per=11+i%3; ph=i*4
        for f in range(-2,N+4):
            u=(f+ph)/per; w=abs(math.sin(u*math.pi)); yy=y0-f*.075; p.rig.location=(x+.1*math.sin(u*math.pi),yy,G(x,yy)+.16*w); p.rig.keyframe_insert('location',frame=f); p.pivot.rotation_euler=(rad(-5),rad(6*math.sin(u*math.pi)),0); p.pivot.keyframe_insert('rotation_euler',frame=f); s=1-.09*(1-w)**3; p.pivot.scale=(1/math.sqrt(s),1/math.sqrt(s),s); p.pivot.keyframe_insert('scale',frame=f)
            if f%4==0: p.pose(f,shoulderR=(18*math.sin(u*math.pi),0,-6),shoulderL=(-18*math.sin(u*math.pi),0,6))
    cam(33,((0,(.7,-4.6,1.25),(0,-13,1.35)),(30,(.4,-4.9,1.7),(0,-16,1.9)),(N,(0,-3.6,5.2),(0,-30,5.4))),5,empty('fo',None,(0,-12,1))); setup(sm,sc,exposure=.1)
go(SHOT,fr,WHICH)
