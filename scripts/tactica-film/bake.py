from lib import *
import time
load('bin.blend'); SC=bpy.context.scene; world('#1a2438',.25)
make=make_board(); make.rotation_euler=(.0005,0,0)   # so the board's own shadow and bounce are in it
lamp('SPOT',(-1.4,9.2,7),'#ffd09a',5200,.35,(0,.5,0),1.1); lamp('POINT',(-1.4,9.4,6.9),'#ffbe78',420,.3); lamp('AREA',(-5,-7,6),'#ffe2c4',300,3,(0,0,.8)); lamp('POINT',(6.5,3,2.5),'#6fa8d8',260,1); lamp('POINT',(0,0,2.6),'#ffb878',260,2); lamp('POINT',(0,5,10),'#a8c4e4',500,3)
setup(12,100); SC.cycles.max_bounces=3; SC.cycles.diffuse_bounces=2
objs=[o for o in bpy.data.objects if o.type=='MESH' and o.name.split('.')[0] in('wall','paper','base')]
bpy.ops.object.select_all(action='DESELECT'); t=time.time()
for o in objs:
    c=o.data.polygons[len(o.data.polygons)//2]; print('n',o.name,c.normal[:],c.center[:]) if o.name in('wall','base','paper') else None
    if not o.name.startswith('wall'): continue
    b=o.data; import bmesh; bm=bmesh.new(); bm.from_mesh(b); bmesh.ops.reverse_faces(bm,faces=bm.faces); bm.to_mesh(b); bm.free()
for o in objs:
    o.data.color_attributes.new('lit','FLOAT_COLOR','POINT'); o.data.color_attributes.active_color=o.data.color_attributes['lit']; o.select_set(True); bpy.context.view_layer.objects.active=o
r=SC.render.bake; r.use_pass_direct=True; r.use_pass_indirect=True; r.use_pass_color=False
for m in bpy.data.materials:      # light only; the paint is put back below
    b=m.node_tree and m.node_tree.nodes.get('Principled BSDF')
    if b: b.inputs['Metallic'].default_value=0
bpy.ops.object.bake(type='DIFFUSE',target='VERTEX_COLORS'); print('baked',time.time()-t,flush=True)
def blur(a,ax,n,wrap):
    out=np.zeros_like(a)
    for i in range(-n,n+1):
        if wrap: out+=np.roll(a,i,ax)
        else: out+=np.take(a,np.clip(np.arange(a.shape[ax])+i,0,a.shape[ax]-1),ax)
    return out/(2*n+1)
for o in objs:
    n=len(o.data.vertices); a=np.zeros(n*4,np.float32); o.data.color_attributes['lit'].data.foreach_get('color',a); a=a.reshape(-1,4); c=np.zeros(n*4,np.float32); o.data.attributes['col'].data.foreach_get('color',c); c=c.reshape(-1,4)
    if o.name.startswith('wall'):
        w=int(3600*.36); g=a.reshape(-1,w,4)
        for _ in range(2): g=blur(blur(g,1,3,True),0,3,False)
        a=g.reshape(-1,4)
        fine=np.random.default_rng(2)
    a=a*c; a[:,3]=1; o.data.color_attributes['lit'].data.foreach_set('color',a.astype(np.float32).ravel())
m,N,K=nodes('baked'); N.remove(N['Principled BSDF']); a=N.new('ShaderNodeVertexColor'); a.layer_name='lit'; e=N.new('ShaderNodeEmission'); v=N.new('ShaderNodeValue'); v.name='bake'; v.outputs[0].default_value=1; K(a.outputs[0],e.inputs[0]); K(v.outputs[0],e.inputs[1]); K(e.outputs[0],N['Material Output'].inputs[0]); m.cycles.emission_sampling='NONE'; m.use_fake_user=True
for o in objs: o['orig']=o.data.materials[0]; o.data.materials.clear(); o.data.materials.append(m); 
for o in list(bpy.data.objects):
    if o.type=='LIGHT' or o==make or o.parent==make: bpy.data.objects.remove(o)
bpy.ops.wm.save_as_mainfile(filepath=f'{HERE}/binlit.blend')
