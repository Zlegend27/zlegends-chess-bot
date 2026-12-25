import bpy, math, os, sys, random
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion
REPO=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); HERE=os.environ.get('FILM_DIR','/tmp/film'); FPS=24; PS=.78
V=Vector
def C(h): return tuple(((int(h[i:i+2],16)/255+.055)/1.055)**2.4 if int(h[i:i+2],16)>10 else int(h[i:i+2],16)/255/12.92 for i in (1,3,5))
SC=None
def load(blend='binlit.blend'):
    global SC
    bpy.ops.wm.open_mainfile(filepath=f'{HERE}/{blend}'); SC=bpy.context.scene
    for o in list(bpy.data.objects):
        if o.type=='LIGHT' or o.name.startswith('board'): bpy.data.objects.remove(o)
    for o in list(bpy.data.objects):
        if o.hide_render: bpy.data.objects.remove(o)     # the props' originals
    SC.render.fps=FPS
    return SC
def link(o): SC.collection.objects.link(o); return o
def empty(name,parent=None,loc=(0,0,0)):
    o=link(bpy.data.objects.new(name,None)); o.parent=parent; o.location=loc; return o
def lamp(kind,loc,color,power,size=1,to=None,spot=None,blend=.6):
    l=bpy.data.lights.new('L',kind); l.energy=power; l.color=C(color) if isinstance(color,str) else color
    if kind=='SUN': l.angle=size
    elif kind=='AREA': l.size=size
    else: l.shadow_soft_size=size
    if spot: l.spot_size=spot; l.spot_blend=blend
    o=link(bpy.data.objects.new('L',l)); o.location=loc
    if to is not None: o.rotation_euler=(V(to)-V(loc)).to_track_quat('-Z','Y').to_euler()
    return o
def key(o,path,frame,val,interp='BEZIER',idx=-1):
    """Sets and keys a value."""
    if '.' in path or '[' in path:
        pre,_,last=path.rpartition('.'); tgt=o.path_resolve(pre) if pre else o; setattr(tgt,last,val); tgt.keyframe_insert(last,frame=frame)
        return
    setattr(o,path,val); o.keyframe_insert(path,frame=frame,index=idx)
def curves(id_):
    ad=id_.animation_data
    if not ad or not ad.action: return []
    a=ad.action
    if hasattr(a,'fcurves'): return list(a.fcurves)
    return [f for l in a.layers for s in l.strips for b in s.channelbags for f in b.fcurves]
def interp(id_,mode,easing=None):
    for f in curves(id_):
        for k in f.keyframe_points:
            k.interpolation=mode
            if easing: k.easing=easing
# ---------- materials ----------
def nodes(name):
    m=bpy.data.materials.new(name); m.use_nodes=True; return m,m.node_tree.nodes,m.node_tree.links.new
def plain(name,color,rough=.5,metal=0,coat=0,emit=0):
    m,N,K=nodes(name); b=N['Principled BSDF']; c=(*(C(color) if isinstance(color,str) else color),1)
    b.inputs['Base Color'].default_value=c; b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; b.inputs['Coat Weight'].default_value=coat
    if emit: b.inputs['Emission Color'].default_value=c; b.inputs['Emission Strength'].default_value=emit
    return m
def wood(name,color,dark,scale=1,rough=.45,coat=.25,stretch=(1,9,9)):
    """Real grain: stretched noise through a ramp, with a little relief."""
    m,N,K=nodes(name); b=N['Principled BSDF']; tc=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=[s*scale for s in stretch]
    oi=N.new('ShaderNodeObjectInfo'); ad=N.new('ShaderNodeVectorMath'); sc=N.new('ShaderNodeVectorMath'); sc.operation='SCALE'; sc.inputs[0].default_value=(37,19,53); K(oi.outputs['Random'],sc.inputs['Scale']); K(tc.outputs['Object'],ad.inputs[0]); K(sc.outputs[0],ad.inputs[1]); K(ad.outputs[0],mp.inputs[0])
    n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=1.4; n.inputs['Detail'].default_value=4; n.inputs['Roughness'].default_value=.62; n.inputs['Distortion'].default_value=.6; K(mp.outputs[0],n.inputs['Vector'])
    r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.36; r.color_ramp.elements[0].color=(*C(dark),1); r.color_ramp.elements[1].position=.58; r.color_ramp.elements[1].color=(*C(color),1); K(n.outputs[0],r.inputs[0]); K(r.outputs[0],b.inputs['Base Color'])
    bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.12; bp.inputs['Distance'].default_value=.02; K(n.outputs[0],bp.inputs['Height']); K(bp.outputs[0],b.inputs['Normal'])
    b.inputs['Roughness'].default_value=rough; b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.3
    return m
EYEM=None
def eye_mat():
    """An eye drawn from each eyeball's own shape: where it looks and how red it burns are set per object."""
    global EYEM
    if EYEM: return EYEM
    m,N,K=nodes('eye'); b=N['Principled BSDF']
    def at(n):
        a=N.new('ShaderNodeAttribute'); a.attribute_type='OBJECT'; a.attribute_name=n; return a.outputs['Fac']
    def mth(op,a,c=None,cl=False):
        x=N.new('ShaderNodeMath'); x.operation=op; x.use_clamp=cl
        for i,v in enumerate((a,c)):
            if v is None: continue
            if isinstance(v,(int,float)): x.inputs[i].default_value=v
            else: K(v,x.inputs[i])
        return x.outputs[0]
    tc=N.new('ShaderNodeTexCoord'); s=N.new('ShaderNodeSeparateXYZ'); K(tc.outputs['Object'],s.inputs[0])
    # The ball's radius is .047; x to the side, z up, -y forward.
    X=mth('SUBTRACT',mth('DIVIDE',s.outputs[0],.047),at('gx')); Z=mth('SUBTRACT',mth('DIVIDE',s.outputs[2],.047),at('gz'))
    r=mth('SQRT',mth('ADD',mth('MULTIPLY',X,X),mth('MULTIPLY',Z,Z))); front=mth('LESS_THAN',s.outputs[1],0)
    step=lambda v,e,w=.03: mth('MULTIPLY',mth('SUBTRACT',1,mth('DIVIDE',mth('SUBTRACT',v,e),w,True)) ,front)
    def mixc(f,a,c):
        x=N.new('ShaderNodeMix'); x.data_type='RGBA'; K(f,x.inputs[0])
        for i,v in ((6,a),(7,c)):
            if isinstance(v,tuple): x.inputs[i].default_value=(*v,1)
            else: K(v,x.inputs[i])
        return x.outputs[2]
    dark=mth('DIVIDE',mth('SUBTRACT',r,.31),.27,True)
    iris=mixc(dark,C('#8a5a30'),C('#3a2010')); iris=mixc(at('red'),iris,(1,.05,.02))
    col=mixc(step(r,.58),C('#f6f3ea'),iris); col=mixc(step(r,.31),col,(.004,.003,.003))
    gl=N.new('ShaderNodeVectorMath')
    dx=mth('SUBTRACT',X,-.2); dz=mth('SUBTRACT',Z,.24); g=mth('SQRT',mth('ADD',mth('MULTIPLY',dx,dx),mth('MULTIPLY',dz,dz))); gs=step(g,.12,.04)
    col=mixc(gs,col,(1,1,1)); K(col,b.inputs['Base Color'])
    ring=mth('MULTIPLY',step(r,.58),mth('SUBTRACT',1,step(r,.31)))
    e=mth('ADD',mth('MULTIPLY',gs,1.2),mth('MULTIPLY',mth('MULTIPLY',ring,at('red')),14)); K(col,b.inputs['Emission Color']); K(e,b.inputs['Emission Strength'])
    b.inputs['Roughness'].default_value=.12; b.inputs['Coat Weight'].default_value=1; b.inputs['Coat Roughness'].default_value=.05
    EYEM=m; return m
# ---------- characters ----------
_tpl={}
def _template(kind,colour):
    k=(kind,colour)
    if k in _tpl: return _tpl[k]
    before=set(bpy.data.objects); mb=set(bpy.data.materials)
    bpy.ops.import_scene.gltf(filepath=f'{HERE}/{kind}_{colour}.glb')
    new=[o for o in bpy.data.objects if o not in before]
    acts=list(bpy.data.actions)
    for m in [m for m in bpy.data.materials if m not in mb]:
        T=m.node_tree; b=next((n for n in T.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if not b: continue
        inp=b.inputs['Base Color']; a=T.nodes.new('ShaderNodeVertexColor'); a.layer_name='Color'
        users=[o for o in new if o.type=='MESH' and m.name in [x.name for x in o.data.materials]]
        m['vc']=1 if users and users[0].data.color_attributes else 0
        if not m['vc']: continue
        a.layer_name=users[0].data.color_attributes[0].name
        for u in users:
            if u.data.color_attributes: u.data.color_attributes[0].name=a.layer_name
        if any(n.type=='VERTEX_COLOR' and n!=a for n in T.nodes): T.nodes.remove(a); continue
        x=T.nodes.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=1
        if inp.is_linked: T.links.new(inp.links[0].from_socket,x.inputs[6])
        else: x.inputs[6].default_value=inp.default_value
        T.links.new(a.outputs[0],x.inputs[7]); T.links.new(x.outputs[2],inp)
        if inp and any(n.type=='TEX_IMAGE' for n in T.nodes):
            # Finer grain than the game's picture has, for the close-ups.
            tc=T.nodes.new('ShaderNodeTexCoord'); mp=T.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(16,16,2.2); n=T.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=5; n.inputs['Detail'].default_value=3
            bp=T.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.1; bp.inputs['Distance'].default_value=.01
            T.links.new(tc.outputs['Object'],mp.inputs[0]); T.links.new(mp.outputs[0],n.inputs['Vector']); T.links.new(n.outputs[0],bp.inputs['Height']); T.links.new(bp.outputs[0],b.inputs['Normal'])
            b.inputs['Coat Weight'].default_value=.35; b.inputs['Coat Roughness'].default_value=.28; b.inputs['Roughness'].default_value=.48
    for o in new:
        if o.name.split('.')[0] in ('shockwave','dust','streak','streakCore','streakGlow'): o.hide_render=True; o['drop']=1
        for c in list(o.users_collection): c.objects.unlink(o)
        if o.animation_data: o.animation_data_clear()
    root=next(o for o in new if o.parent is None)
    _tpl[k]=(root,new); return _tpl[k]
class Piece:
    def __init__(s,kind,colour='white',loc=(0,0,0),turn=0,asleep=False):
        root,new=_template(kind,colour); mp={}
        s.kind,s.colour=kind,colour
        for o in new:
            if o.get('drop') or (o.parent and o.parent.get('drop')): continue
            n=o.copy(); mp[o]=n; link(n)
        for o,n in mp.items():
            if o.parent in mp: n.parent=mp[o.parent]; n.matrix_parent_inverse=o.matrix_parent_inverse.copy()
        s.model=mp[root]; s.at={o.name.split('.')[0]:n for o,n in mp.items()}
        s.rig=empty('rig'); s.pivot=empty('pivot',s.rig); s.model.parent=s.pivot; s.model.scale=(PS,)*3
        s.rig.location=loc; s.rig.rotation_euler=(0,0,turn)
        s.all=list(mp.values())
        for o in s.all: o.rotation_mode='XYZ' if o.type=='EMPTY' else o.rotation_mode
        s.balls=[]
        for e in ('eyeR','eyeL'):
            for c in s.at[e].children:
                if c.type=='MESH':
                    c.data=c.data.copy(); c.data.materials.clear(); c.data.materials.append(eye_mat()); s.balls.append(c)
                    for k in ('gx','gz','red'): c[k]=0.
        s.rest={n:s.at[n].rotation_euler.copy() for n in ('shoulderR','shoulderL','elbowR','elbowL','head','body','handR','handL')}
        s.eye0=s.at['eyeR'].scale.copy()
        if asleep: s.eyes(0); s.arms(0)
    def eyes(s,k,f=None):
        for e in ('eyeR','eyeL'):
            o=s.at[e]; o.scale=(max(.0001,1 if k>0 else .0001),max(.0001,1 if k>0 else .0001),max(.0001,k))
            if f is not None: o.keyframe_insert('scale',frame=f)
    def arms(s,k,f=None):
        for e in ('shoulderR','shoulderL'):
            o=s.at[e]; o.scale=(max(k,.0001),)*3
            if f is not None: o.keyframe_insert('scale',frame=f)
    def look(s,x,z,f=None,red=None):
        for b in s.balls:
            b['gx']=float(x); b['gz']=float(z)
            if red is not None: b['red']=float(red)
            if f is not None:
                for k in ('gx','gz')+(('red',) if red is not None else ()): b.keyframe_insert(f'["{k}"]',frame=f)
            b.data.update_tag()
    def pose(s,f=None,**k):
        """Turns from the rest pose, in degrees: part=(x, y, z)."""
        for n,r in k.items():
            o=s.at[n]; b=s.rest[n]; o.rotation_euler=[b[i]+math.radians(r[i]) for i in range(3)]
            if f is not None: o.keyframe_insert('rotation_euler',frame=f)
    def smooth(s,mode='BEZIER'):
        for o in s.all+[s.rig,s.pivot]: interp(o,mode)
# ---------- the board ----------
def make_board(parent=None):
    root=empty('boardroot',parent); root.rotation_euler=(.0006,0,0); L=wood('sqL','#D8BC8C','#B08A58'); D=wood('sqD','#8A5229','#4c2610'); F=wood('frame','#5C3317','#2c150a',scale=.7)
    import bmesh
    def box(name,size,loc,m,bev):
        me=bpy.data.meshes.new(name); bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=size,verts=bm.verts)
        bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=2,affect='EDGES'); bm.to_mesh(me); bm.free(); me.materials.append(m)
        o=link(bpy.data.objects.new(name,me)); o.parent=root; o.location=loc; return o
    for i in range(8):
        for j in range(8): box('sq',(.996,.996,.12),(i-3.5,j-3.5,-.06),D if (i+j)%2==0 else L,.006)
    for s in (-1,1):
        box('fr',(8.9,.42,.34),(0,s*4.21,-.12),F,.04); box('fr',(.42,8.0,.34),(s*4.21,0,-.12),F,.04)
    box('under',(8.2,8.2,.14),(0,0,-.22),F,.02)
    return root
# ---------- light you can see ----------
def shaft(a,b,r0,r1,color,strength,layers=3):
    """A beam of light: nested soft cones, bright at `a` and fading to nothing at `b`."""
    a,b=V(a),V(b); L=(b-a).length; out=[]
    m,N,K=nodes('shaft'); N.remove(N['Principled BSDF']); tc=N.new('ShaderNodeTexCoord'); s=N.new('ShaderNodeSeparateXYZ'); K(tc.outputs['Generated'],s.inputs[0])
    lw=N.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value=.5
    ns=N.new('ShaderNodeTexNoise'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(2.2,2.2,.12); K(tc.outputs['Object'],mp.inputs[0]); K(mp.outputs[0],ns.inputs['Vector'])
    def mt(op,x,y=None):
        q=N.new('ShaderNodeMath'); q.operation=op
        for i,v in enumerate((x,y)):
            if v is None: continue
            if isinstance(v,(int,float)): q.inputs[i].default_value=v
            else: K(v,q.inputs[i])
        return q.outputs[0]
    edge=mt('POWER',mt('SUBTRACT',1,lw.outputs['Facing']),2.2); fall=mt('POWER',mt('SUBTRACT',1,s.outputs[2]),1.3)
    k=mt('MULTIPLY',mt('MULTIPLY',edge,fall),mt('ADD',.35,mt('MULTIPLY',ns.outputs[0],1.3)))
    v=N.new('ShaderNodeValue'); v.name='power'; v.outputs[0].default_value=strength/layers
    e=N.new('ShaderNodeEmission'); e.inputs[0].default_value=(*C(color),1); K(mt('MULTIPLY',k,v.outputs[0]),e.inputs[1]); t=N.new('ShaderNodeBsdfTransparent'); ad=N.new('ShaderNodeAddShader'); K(e.outputs[0],ad.inputs[0]); K(t.outputs[0],ad.inputs[1])
    lp=N.new('ShaderNodeLightPath'); mx=N.new('ShaderNodeMixShader'); t2=N.new('ShaderNodeBsdfTransparent'); K(lp.outputs['Is Camera Ray'],mx.inputs[0]); K(t2.outputs[0],mx.inputs[1]); K(ad.outputs[0],mx.inputs[2]); K(mx.outputs[0],N['Material Output'].inputs[0])
    for i in range(layers):
        q=(i+1)/layers; n=64; vs=[]; fs=[]
        for j in range(n):
            t0=2*math.pi*j/n; vs+= [(math.cos(t0)*r0*q,math.sin(t0)*r0*q,0),(math.cos(t0)*r1*q,math.sin(t0)*r1*q,L)]
        for j in range(n): x=2*j; y=2*((j+1)%n); fs.append((x,y,y+1,x+1))
        me=bpy.data.meshes.new('shaft'); me.from_pydata(vs,[],fs); me.polygons.foreach_set('use_smooth',[True]*n); me.materials.append(m)
        o=link(bpy.data.objects.new('shaft',me)); o.location=a; o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler(); o.visible_shadow=False; out.append(o)
    return m.node_tree.nodes['power'].outputs[0]
def dust(n,lo,hi,seed=1,size=(.003,.0095),color='#ffd9a0',emit=1.5,drift=.35,frames=(0,120)):
    rnd=random.Random(seed); m=plain('mote',color,1,0,0,emit); m.cycles.emission_sampling='NONE'; me=bpy.data.meshes.new('mote'); import bmesh; bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1); bm.to_mesh(me); bm.free(); me.materials.append(m)
    for i in range(n):
        o=link(bpy.data.objects.new('mote',me)); s=rnd.uniform(*size); o.scale=(s,)*3; o.visible_shadow=False; o.visible_diffuse=False; o.visible_glossy=False
        p=V([rnd.uniform(lo[k],hi[k]) for k in range(3)]); d=V([rnd.uniform(-1,1)*drift for _ in range(3)]); d.z-=drift*.3
        o.location=p; o.keyframe_insert('location',frame=frames[0]); o.location=p+d*(frames[1]-frames[0])/24; o.keyframe_insert('location',frame=frames[1]); interp(o,'LINEAR')
# ---------- camera and render ----------
def camera(lens=35,fstop=None,focus=None):
    c=bpy.data.cameras.new('cam'); o=link(bpy.data.objects.new('cam',c)); SC.camera=o; c.sensor_fit='VERTICAL'; c.sensor_height=36; c.lens=lens; c.clip_start=.02; c.clip_end=500
    t=empty('target'); k=o.constraints.new('TRACK_TO'); k.target=t; k.track_axis='TRACK_NEGATIVE_Z'; k.up_axis='UP_Y'
    if fstop: c.dof.use_dof=True; c.dof.aperture_fstop=fstop; c.dof.focus_object=focus or t
    return o,t
def world(color,power): 
    w=bpy.data.worlds.new('w'); SC.world=w; w.use_nodes=True; b=w.node_tree.nodes['Background']; b.inputs[0].default_value=(*C(color),1); b.inputs[1].default_value=power
def setup(samples=32,scale=100,blur=True,exposure=0):
    r=SC.render; r.engine='CYCLES'; cy=SC.cycles; cy.device='CPU'; cy.samples=samples; cy.use_adaptive_sampling=True; cy.adaptive_threshold=.05; cy.use_denoising=True; cy.denoiser='OPENIMAGEDENOISE'
    try: cy.denoising_input_passes='RGB_ALBEDO_NORMAL'; cy.denoising_quality='BALANCED'; cy.denoising_prefilter='FAST'
    except Exception as e: print(e)
    cy.max_bounces=3; cy.diffuse_bounces=1; cy.glossy_bounces=2; cy.use_light_tree=False; cy.transparent_max_bounces=16; cy.transmission_bounces=2; cy.sample_clamp_indirect=4; cy.sample_clamp_direct=20; cy.caustics_reflective=False; cy.caustics_refractive=False
    r.resolution_x=720; r.resolution_y=1280; r.resolution_percentage=scale; r.use_motion_blur=blur; r.motion_blur_shutter=.5; r.use_persistent_data=True
    SC.view_settings.view_transform='AgX'; SC.view_settings.look='AgX - Medium High Contrast'; SC.view_settings.exposure=exposure
    r.image_settings.file_format='PNG'; r.image_settings.compression=15; r.threads_mode='AUTO'
def is_fx(o): return o.name.split('.')[0] in ('mote','shaft')
def split_fx(fx):
    """The haze and dust are drawn alone and laid over the picture afterwards: far quicker, and cleaner."""
    for o in bpy.data.objects:
        if o.type in('MESH','LIGHT','FONT'): 
            if is_fx(o): o.hide_render=not fx
            elif fx: o.hide_render=True
    if fx: world('#000000',0); SC.cycles.samples=12; SC.render.resolution_percentage=min(SC.render.resolution_percentage,32); SC.cycles.use_denoising=False; SC.cycles.use_adaptive_sampling=False; SC.view_settings.view_transform='Standard'; SC.view_settings.look='None'; SC.view_settings.exposure=0
def go(shot,frames,which='both'):
    if which!='fx': split_fx(False); render(shot,frames)
    if which!='main': split_fx(True); render(shot+'_fx',frames)
def render(shot,frames):
    import time
    os.makedirs(f'{HERE}/fr/{shot}',exist_ok=True)
    for f in frames:
        if os.path.exists(f'{HERE}/fr/{shot}/{f:04d}.png'): continue
        t=time.time(); SC.frame_set(f); SC.render.filepath=f'{HERE}/fr/{shot}/{f:04d}.png'; bpy.ops.render.render(write_still=True); print('FRAME',shot,f,round(time.time()-t,1),flush=True)
def args():
    """shot script args: scale samples frames(a-b[:step] or list)"""
    a=sys.argv[1:]; sc=int(a[0]); sm=int(a[1]); fr=[]
    for p in a[2].split(','):
        if '-' in p: r,_,st=p.partition(':'); x,y=map(int,r.split('-')); fr+=range(x,y+1,int(st or 1))
        else: fr.append(int(p))
    return sc,sm,fr
