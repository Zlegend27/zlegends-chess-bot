"""Chess Tactica worlds, built and lit in Blender.

Run:  blender -b --factory-startup -P scripts/tactica-worlds.py -- <world> <out folder> [quick] [pano | above]
      <world>: bin | ice | volcano | demon | space (Puzzle Rush), or one of the
      places in tactica-places.py (the bots' worlds, the memories, the ending)

A phone can't light a mountain range or a storm in real time, so each world is
lit here once (Cycles) and kept as pictures on simple shapes:
  far.jpg, back.jpg   what is seen all round from the board: ahead, and behind
  near.jpg, mid.jpg   the ground, seen from straight above
  ground.glb          the shape of that ground, which the pictures are laid on
  crystals.glb        space only: the crystals and loose stones, their light painted on
                      (pack it and ground.glb with: npx @gltf-transform/cli meshopt in.glb out.glb)
src/tactica/sets/baked.js puts them together; the water, lava, snow, bosses and
lights that move stay live in each world's own file.

Axes are the game's (front +Z, up +Y, one square = 1); W() turns them to
Blender's. Heights are functions of (x, z), so the picture and the shape of the
ground come from the same numbers."""
import sys, math, os
import bpy
import numpy as np
from mathutils import Vector

A = sys.argv[sys.argv.index("--") + 1:]
WORLD, OUT, QUICK = A[0], A[1], "quick" in A
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
rnd = np.random.default_rng(7)
SIZE = .45 if QUICK else 1
Q = SIZE*(.7 if WORLD == "cave" else 1)    # the ground's detail; the cave's whole shell at full runs out of memory

# What each picture covers. Kept in step with baked.js.
EYE = {"bin": (0, 4, 0), "space": (0, 14, 10)}.get(WORLD, (0, 3, 4))
EL = {"bin": (-40, 52), "demon": (-55, 50), "space": (-90, 50)}.get(WORLD, (-9, 50))
PLACES = {"alley": ((0, 5, 3), (-42, 52)), "cave": ((0, 4, 3), (-12, 60)), "hoard": ((0, 4, 3), (-12, 56)), "throne": ((0, 5, 3), (-60, 52)), "moon": ((0, 3, 4), (-9, 50)),
          "opera": ((0, 6, 3), (-62, 50)), "cafe": ((0, 6, 3), (-62, 50)), "club": ((0, 6, 3), (-62, 50)), "roads": ((0, 3, 4), (-9, 50)), "room": ((0, 6, 3), (-62, 50))}
if WORLD in PLACES: EYE, EL = PLACES[WORLD]
FRONT = 200
NEAR = (0, 0, 24)             # centre x, z, width
MID = (0, -2, 48) if WORLD == "alley" else (0, -8, 72)

# ---------- Noise ----------
PERM = np.random.default_rng(3).random(1 << 16).astype(np.float32)
def h3(i, j, k): return PERM[(i * 73856093 ^ j * 19349663 ^ k * 83492791) & 0xffff]
def vn(x, y, z=0.0):
    x, y, z = np.broadcast_arrays(np.asarray(x, np.float64), y, z)
    i, j, k = (np.floor(a).astype(np.int64) for a in (x, y, z)); f, g, h = x - i, y - j, z - k
    f, g, h = (a*a*a*(a*(a*6-15)+10) for a in (f, g, h))
    L = lambda a, b, t: a + (b - a) * t
    return L(L(L(h3(i,j,k), h3(i+1,j,k), f), L(h3(i,j+1,k), h3(i+1,j+1,k), f), g),
             L(L(h3(i,j,k+1), h3(i+1,j,k+1), f), L(h3(i,j+1,k+1), h3(i+1,j+1,k+1), f), g), h)
def fbm(x, y, z=0.0, n=5, gain=.5):
    s, a, t = 0, 1, 0
    for o in range(n):
        s = s + a * vn(x, y, z); t += a; a *= gain
        x, y, z = x*2.03+17.1, y*2.03+5.3, np.asarray(z)*2.03+9.7
    return s / t
def ridged(x, y, z=0.0, n=6, gain=.5):
    s, a, t, w = 0, 1, 0, 1
    for o in range(n):
        r = (1 - np.abs(2*vn(x, y, z) - 1))**2 * w; s = s + a*r; t += a; a *= gain; w = np.clip(r*1.8, 0, 1)
        x, y, z = x*2.07+11.7, y*2.07+3.1, np.asarray(z)*2.07+6.3
    return s / t
def eroded(x, z, n=10):
    """Mountains worn by weather: each finer layer fades where the slope is already steep."""
    h, b, dx, dz, e = 0, 1, 0, 0, 1e-3
    for o in range(n):
        v = vn(x, z, o*3.7); gx, gz = (vn(x+e, z, o*3.7)-v)/e, (vn(x, z+e, o*3.7)-v)/e; dx, dz = dx+gx, dz+gz
        h = h + b*(v if o else 1-np.abs(2*v-1)*.9)/(1+.8*(dx*dx+dz*dz)); b *= .5; x, z = 1.62*x-1.18*z+3.1, 1.18*x+1.62*z+7.7
    return h
def ss(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t*t*(3-2*t)
def cells(x, z, jitter=.8, seed=0):
    """Nearest and second nearest jittered cell: (d1, d2, id noise, centre x, z)."""
    ix, iz = np.floor(x).astype(np.int64), np.floor(z).astype(np.int64)
    d1 = np.full(x.shape, 9.); d2 = d1.copy(); cid = np.zeros(x.shape); cx = np.zeros(x.shape); cz = np.zeros(x.shape)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            px = ix+a+.5+(h3(ix+a, iz+b, seed+1)-.5)*jitter; pz = iz+b+.5+(h3(ix+a, iz+b, seed+2)-.5)*jitter
            d = np.hypot(px-x, pz-z); n = d < d1
            d2 = np.where(n, d1, np.minimum(d2, d)); d1 = np.where(n, d, d1)
            cid = np.where(n, h3(ix+a, iz+b, seed+3), cid); cx = np.where(n, px, cx); cz = np.where(n, pz, cz)
    return d1, d2, cid, cx, cz
mix = lambda a, b, t: np.asarray(a, float) + (np.asarray(b, float) - np.asarray(a, float)) * np.asarray(t)[..., None]
def C(h): return np.array([((int(h[i:i+2], 16)/255 + .055)/1.055)**2.4 if int(h[i:i+2], 16) > 10 else int(h[i:i+2], 16)/255/12.92 for i in (1, 3, 5)])

# ---------- Scene helpers ----------
W = lambda p: (p[0], -p[2], p[1])
def link(o): SC.collection.objects.link(o); return o
def grid_mesh(name, X, Y, Z, wrap=False):
    """A mesh from three equal 2D arrays of game coordinates."""
    n, m = X.shape; co = np.stack([X, -Z, Y], -1).reshape(-1, 3).astype(np.float32)
    i = np.arange(n*m).reshape(n, m)
    if wrap: i = np.concatenate([i, i[:, :1]], 1)
    q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new(name); me.vertices.add(len(co)); me.vertices.foreach_set("co", co.ravel())
    me.loops.add(q.size); me.loops.foreach_set("vertex_index", q.ravel().astype(np.int32))
    me.polygons.add(len(q)); me.polygons.foreach_set("loop_start", np.arange(0, q.size, 4, dtype=np.int32))
    me.polygons.foreach_set("use_smooth", np.ones(len(q), bool)); me.update(calc_edges=True)
    return link(bpy.data.objects.new(name, me))
def paint(o, name, rgb):
    a = o.data.attributes.new(name, "FLOAT_COLOR", "POINT"); v = np.ones((len(o.data.vertices), 4), np.float32)
    v[:, :3] = np.broadcast_to(rgb, (*np.shape(rgb)[:-1], 3)).reshape(-1, 3); a.data.foreach_set("color", v.ravel())
def material(name, color=None, rough=.8, metal=0, emit=False, power=1, fog=None, bump=None, sss=0, coat=0):
    """color: a colour, or None for the painted attribute. fog: (colour, near, far, most)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; T = m.node_tree; N, K = T.nodes, T.links.new
    b = N["Principled BSDF"]; b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal; b.inputs["Coat Weight"].default_value = coat
    if color is None: a = N.new("ShaderNodeAttribute"); a.attribute_name = "col"; K(a.outputs["Color"], b.inputs["Base Color"])
    else: b.inputs["Base Color"].default_value = (*color, 1)
    if sss: b.inputs["Subsurface Weight"].default_value = sss; b.inputs["Subsurface Radius"].default_value = (.3, .6, 1); b.inputs["Subsurface Scale"].default_value = .4
    if emit: e = N.new("ShaderNodeAttribute"); e.attribute_name = "emit"; K(e.outputs["Color"], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = power
    if bump:
        g = N.new("ShaderNodeTexCoord"); n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = bump[0]; n.inputs["Detail"].default_value = 8; n.inputs["Roughness"].default_value = .65
        u = N.new("ShaderNodeBump"); u.inputs["Strength"].default_value = bump[1]; u.inputs["Distance"].default_value = bump[2]
        K(g.outputs["Object"], n.inputs["Vector"]); K(n.outputs[0], u.inputs["Height"]); K(u.outputs[0], b.inputs["Normal"])
    if fog:
        c, near, far, most = fog; out = N["Material Output"]; d = N.new("ShaderNodeCameraData"); r = N.new("ShaderNodeMapRange")
        r.inputs[1].default_value = near; r.inputs[2].default_value = far; r.inputs[4].default_value = most; K(d.outputs["View Distance"], r.inputs[0])
        lp = N.new("ShaderNodeLightPath"); mu = N.new("ShaderNodeMath"); mu.operation = "MULTIPLY"; K(r.outputs[0], mu.inputs[0]); K(lp.outputs["Is Camera Ray"], mu.inputs[1])
        e = N.new("ShaderNodeEmission"); e.inputs[0].default_value = (*c, 1); s = N.new("ShaderNodeMixShader"); K(mu.outputs[0], s.inputs[0]); K(b.outputs[0], s.inputs[1]); K(e.outputs[0], s.inputs[2]); K(s.outputs[0], out.inputs[0])
    return m
def put(o, m): o.data.materials.append(m); return o
def sun(d, color, power, angle=2):
    l = bpy.data.lights.new("sun", "SUN"); l.energy = power; l.color = color; l.angle = math.radians(angle); o = link(bpy.data.objects.new("sun", l))
    o.rotation_euler = (-Vector(W(d))).to_track_quat("-Z", "Y").to_euler(); return o
def lamp(p, color, power, size=1, spot=None, to=None):
    l = bpy.data.lights.new("lamp", "SPOT" if spot else "POINT"); l.energy = power; l.color = color; l.shadow_soft_size = size
    if spot: l.spot_size = spot; l.spot_blend = .8
    o = link(bpy.data.objects.new("lamp", l)); o.location = W(p)
    if to: o.rotation_euler = (Vector(W(to)) - o.location).to_track_quat("-Z", "Y").to_euler()
    return o
def sky(f, power=1, h=1536):
    """f(dx, dy, dz) -> linear rgb, for game directions; becomes the world's light too."""
    h = h // 2 if QUICK else h; w = 2*h; rows = []
    u = (np.arange(w)+.5)/w; az = -(u-.5)*2*math.pi
    for part in np.array_split(np.arange(h), 12):
        el = ((part+.5)/h-.5)*math.pi; ce = np.cos(el)[:, None]; bx, by = ce*np.cos(az), ce*np.sin(az); dy = np.repeat(np.sin(el)[:, None], w, 1)
        rows.append(f(bx, dy, -by))
    px = np.concatenate(rows).astype(np.float32); img = bpy.data.images.new("sky", w, h, float_buffer=True); a = np.ones((h, w, 4), np.float32); a[..., :3] = px
    img.pixels.foreach_set(a.ravel()); img.pack()
    wd = bpy.data.worlds.new("w"); SC.world = wd; wd.use_nodes = True; n = wd.node_tree.nodes.new("ShaderNodeTexEnvironment"); n.image = img
    wd.node_tree.links.new(n.outputs[0], wd.node_tree.nodes["Background"].inputs[0]); wd.node_tree.nodes["Background"].inputs[1].default_value = power
def stars(dx, dy, dz, n=330, amount=.004):
    q = [np.floor(d*n).astype(np.int64) for d in (dx, dy, dz)]; v = h3(*q); c = [d*n-np.floor(d*n)-.5 for d in (dx, dy, dz)]
    return (v < amount) * np.exp(-(c[0]**2+c[1]**2+c[2]**2)*14) * (.3 + 2*h3(q[1], q[2], q[0])**4)
def rock(name, c, r, seed, squash=(1, 1, 1), amount=.45, freq=1.1, n=180, under=0):
    """A boulder or floating island: a ball pushed about by ridged noise."""
    th, ph = np.meshgrid(np.linspace(0, math.pi, n//2), np.linspace(0, 2*math.pi, n, endpoint=False), indexing="ij")
    d = np.stack([np.sin(th)*np.sin(ph), np.cos(th), np.sin(th)*np.cos(ph)])
    k = 1 + amount*(ridged(d[0]*freq+seed, d[1]*freq, d[2]*freq+seed*2)-.45) + .12*(fbm(d[0]*5+seed, d[1]*5, d[2]*5)-.5)
    y = d[1]*k*squash[1]
    if under: y = np.where(y > 0, y*.22, y*under*(1+.9*(ridged(d[0]*2.2+seed, d[2]*2.2)-.3)))
    o = grid_mesh(name, c[0]+d[0]*k*r*squash[0], c[1]+y*r, c[2]+d[2]*k*r*squash[2], wrap=True); return o

# ---------- Ground ----------
def ground(H, look, mat, floor, near_n=1500, mid_n=1500, clip=False, mid=True):
    """H(x, z) -> height. look(x, z, y, slope) -> (colour, emission). clip: end the light
    version cleanly at the floor, for ground that hangs in the air."""
    def patch(name, c, n, hole=None):
        n = int(n*Q); cx, cz, w = c; a = np.linspace(-w/2, w/2, n); z, x = np.meshgrid(cz+a, cx+a, indexing="ij"); y = H(x, z)
        if hole: y = np.where((np.abs(x-hole[0]) < hole[2]/2-.1) & (np.abs(z-hole[1]) < hole[2]/2-.1), y-1.0, y)
        gz, gx = np.gradient(y, a[1]-a[0]); s = 1/np.sqrt(1+gx*gx+gz*gz); o = put(grid_mesh(name, x, y, z), mat); c, e = look(x, z, y, s); paint(o, "col", c); paint(o, "emit", e); return o
    patch("near", NEAR, near_n)
    if mid: patch("mid", MID, mid_n, NEAR)
    # The light version for the game: no more than it needs, and nothing under the surface.
    out = []
    for name, c, n, tris in (("near", NEAR, 260, 13000), ("mid", MID, 300, 9000))[:1+mid]:
        cx, cz, w = c; t = np.linspace(-w/2, w/2, n); z, x = np.meshgrid(cz+t, cx+t, indexing="ij"); y = H(x, z)
        o = grid_mesh("low_"+name, x, y, z); import bmesh; bm = bmesh.new(); bm.from_mesh(o.data)
        if clip: bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0, 0, floor), plane_no=(0, 0, 1), clear_inner=True)
        dead = [f for f in bm.faces if max(v.co.z for v in f.verts) < floor or (name == "mid" and all(abs(v.co.x) < NEAR[2]/2 and abs(v.co.y) < NEAR[2]/2 for v in f.verts))]
        bmesh.ops.delete(bm, geom=dead, context="FACES"); bm.to_mesh(o.data); cnt = len(bm.faces)*2; bm.free()
        if cnt:
            m = o.modifiers.new("d", "DECIMATE"); m.ratio = min(1, tris/cnt); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me
            uv = me.uv_layers.new(name="UVMap"); li = np.zeros(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", li); co = np.zeros(len(me.vertices)*3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)[li]
            uv.data.foreach_set("uv", np.stack([(co[:, 0]-cx)/w+.5, (co[:, 1]+cz)/w+.5], -1).ravel().astype(np.float32))
        o.hide_render = True; out.append(o)
    return out
def board(half=4.45, low=-.45):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (half*2, half*2, -low); o.location = (0, 0, low/2-.02); put(o, material("board", (.12, .05, .025))); o.visible_camera = False

# ---------- Pictures ----------
def render(name, w, h, samples):
    r = SC.render; r.engine = "CYCLES"; p = bpy.context.preferences.addons["cycles"].preferences
    try:
        p.compute_device_type = "OPTIX"; p.get_devices()
        for d in p.devices: d.use = d.type == "OPTIX"
        SC.cycles.device = "GPU"
    except Exception as e: print("no gpu", e)
    SC.cycles.samples = int(samples*(.3 if QUICK else .4 if WORLD == "space" else .16 if WORLD in ("cafe", "club", "roads", "opera") else .25 if WORLD in PLACES else 1)); SC.cycles.adaptive_threshold = .05 if WORLD in PLACES else .01; SC.cycles.use_denoising = True; SC.cycles.denoiser = "OPENIMAGEDENOISE"; SC.cycles.max_bounces = 5; SC.cycles.sample_clamp_indirect = 4
    SC.view_settings.view_transform = "Standard"; r.resolution_x, r.resolution_y = int(w*SIZE), int(h*SIZE); r.image_settings.file_format = "JPEG"; r.image_settings.quality = 86; r.filepath = os.path.join(OUT, name); bpy.ops.render.render(write_still=True)
def camera(): c = bpy.data.cameras.new("c"); o = link(bpy.data.objects.new("c", c)); SC.camera = o; c.clip_end = 3000; return o, c
def pano():
    o, c = camera(); c.type = "PANO"; o.location = W(EYE); o.rotation_euler = (math.pi/2, 0, 0)
    t = c if hasattr(c, "longitude_min") else c.cycles; t.panorama_type = "EQUIRECTANGULAR"; t.latitude_min, t.latitude_max = (math.radians(e) for e in EL)
    s = math.radians(FRONT/2); t.longitude_min, t.longitude_max = -s, s; w = 2560 if WORLD in ("cafe", "club", "roads", "opera") else 3072 if WORLD in ("demon", "space") or WORLD in PLACES else 4096; render("far.jpg", w, round(w/FRONT*(EL[1]-EL[0])), 128)
    o.rotation_euler = (math.pi/2, 0, math.pi); s = math.radians((360-FRONT)/2); t.longitude_min, t.longitude_max = -s, s; w = w//2; render("back.jpg", w, round(w/(360-FRONT)*(EL[1]-EL[0])), 96)
def above(lows, mid=True):
    for name, c in (("near", NEAR), ("mid", MID)):
        if name == "mid" and not mid: continue
        o, k = camera(); k.type = "ORTHO"; k.ortho_scale = c[2]; o.location = W((c[0], 60, c[1])); o.rotation_euler = (0, 0, 0); n = 1280 if WORLD in PLACES else 2048; render(name+".jpg", n, n, 120 if WORLD in PLACES else 160)
    bpy.ops.object.select_all(action="DESELECT")
    for o in lows:
        if len(o.data.polygons): o.hide_render = False; o.select_set(True); o.data.materials.clear()
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "ground.glb"), export_format="GLB", use_selection=True, export_yup=True, export_materials="NONE", export_animations=False, export_normals=False)
FAR_ONLY = []       # hidden for the pictures from above

# ---------- The icy lake: moonlit peaks under the northern lights ----------
def ice():
    water = -1.55
    def aurora(dx, dy, dz):
        a = math.radians(38); dx, dz = dx*math.cos(a)-dz*math.sin(a), dx*math.sin(a)+dz*math.cos(a)       # its brightest band over the far shore
        full = np.zeros((*dx.shape, 3)); on = dy > .03
        if not on.any(): return full
        dx, dy, dz = dx[on], dy[on], dz[on]; up = dy; out = np.zeros((*dx.shape, 3))
        for i in range(30):
            k = (i+PERM[np.arange(dx.size) * 40503 & 0xffff])/30; h = 1 + k*.75; x, z = dx/up*h, dz/up*h
            wx = x + 1.1*fbm(x*.35+3, z*.35, n=2); wz = z + 1.1*fbm(x*.35, z*.35+8, n=2)
            n = 1-np.abs(2*vn(wx*.42+4, wz*.75)-1); ray = .25+1.1*vn(wx*9, wz*9)**1.6
            out += (n**14*ray*np.exp(-k*2.4))[..., None] * mix(C("#2cffa0"), C("#7a3cff"), np.full(dx.shape, k**.8))
        full[on] = out/30*ss(.03, .22, dy)[..., None]*3.9*np.clip(1.25+dz*-.4, .5, 1.6)[..., None]; return full
    def f(dx, dy, dz):
        t = ss(-.05, .75, dy); c = mix(C("#3c6a92"), C("#0a1836"), t); c = c + mix(C("#000000"), C("#5f86a8"), np.exp(-np.abs(dy)*9)*.55)
        c = c + aurora(dx, dy, dz) + (stars(dx, dy, dz)*ss(.05, .3, dy)*2.2)[..., None]
        m = np.array([.17, .235, -.95]); m /= np.linalg.norm(m); a = np.arccos(np.clip(dx*m[0]+dy*m[1]+dz*m[2], -1, 1))
        disc = ss(.036, .033, a); c = c + (disc*(.75+.5*fbm(dx*40, dy*40, dz*40)))[..., None]*C("#fff6e0")*1.3 + (np.exp(-a*9)*.35+np.exp(-a*2.6)*.12)[..., None]*C("#a8c8ff")
        return c
    sky(f, 1.0); sun((.45, .38, -.62), C("#cfe0ff"), 2.4, 3); sun((-.5, .75, .5), C("#a9c4ff"), 1.0, 12)
    na, nr = int(3200*Q), int(520*Q); az = np.linspace(0, 2*math.pi, na, endpoint=False); r = 48*(480/48)**np.linspace(0, 1, nr); R, AZ = np.meshgrid(r, az, indexing="ij"); x, z = np.sin(AZ)*R, -np.cos(AZ)*R
    wx, wz = x+22*fbm(x*.016, z*.016, n=3), z+22*fbm(x*.016+7, z*.016+3, n=3)
    env = ss(60, 270, R)*(.45+.95*fbm(np.sin(AZ)*2.2+4, np.cos(AZ)*2.2+4, n=3)); ri = eroded(wx*.0125, wz*.0125)
    y = water-1.5+env*(ri*74-9)+ss(48, 70, R)*fbm(x*.08, z*.08)*5
    gr = np.gradient(y, axis=0)/np.gradient(R, axis=0); ga = np.gradient(y, axis=1)/(R*2*math.pi/na); s = 1/np.sqrt(1+gr*gr+ga*ga); snow = ss(.40, .60, s+.30*(fbm(x*.09, z*.09)-.5)+.10*(fbm(x*.5, z*.5)-.5))
    o = grid_mesh("range", x, y, z, wrap=True); paint(o, "col", mix(C("#26303d"), C("#e6eef6"), snow)); put(o, material("range", rough=.7, fog=(C("#33567c"), 60, 520, .82), bump=(.25, .5, 1.5))); FAR_ONLY.append(o)
    # Pines along the shore.
    for i in range(420):
        a = rnd.uniform(0, 2*math.pi); d = rnd.uniform(56, 120); h = rnd.uniform(2.6, 5.6); px, pz = math.sin(a)*d, -math.cos(a)*d; j = min(np.searchsorted(r, d), nr-1); py = y[j, int(a/2/math.pi*na) % na]
        if py < water+.6 or vn(px*.07, pz*.07) < .5: continue
        t = np.linspace(0, 1, 49); b = np.linspace(0, 2*math.pi, 18, endpoint=False); T, BB = np.meshgrid(t, b, indexing="ij"); fr = (T*8) % 1; rr = (1-T)**.85*h*.21*(1-.55*fr)*(.6+.8*vn(np.cos(BB)*3+i, np.sin(BB)*3, T*22))*(T > .04)+.01; o = grid_mesh("pine", px+np.cos(BB)*rr, py-.3+T*h, pz+np.sin(BB)*rr, wrap=True)
        paint(o, "col", mix(C("#16262a"), C("#dfeaf2"), ss(.45, .7, vn(np.cos(BB)*4+i, np.sin(BB)*4, T*14))*.75)); put(o, bpy.data.materials.get("pine") or material("pine", rough=.9, fog=(C("#33567c"), 60, 520, .82))); FAR_ONLY.append(o)
    # The floe, a shelf of blue ice, and broken pack ice with a way across for the bear.
    def H(x, z):
        rr = np.hypot(x, z); a = np.arctan2(x, z); ec = cells(x*.75+.6*fbm(x, z), z*.75+.6*fbm(z+5, x), .95, 21); edge = 6.95+2.6*(fbm(np.sin(a)*2.6+9, np.cos(a)*2.6, n=4)-.5)+1.0*(ec[2]-.5)
        main = -.24+.34*ss(5.0, 6.4, rr)*fbm(x*.9, z*.9, n=5)+.10*ss(4.7, 5.6, rr)*ridged(x*.7, z*.7, n=4); drop = ss(edge-.12, edge+.55, rr); shelf = np.where(rr < edge+1.5, -1.2+.75*(ec[2]-.35)-.2*ss(.12, 0, ec[1]-ec[0]), -4)
        m = np.where(drop < 1, main*(1-drop)+(-1.3)*drop, -4); m = np.maximum(m, shelf - 3*ss(edge+.8, edge+1.5, rr))
        d1, d2, cid, cx, cz = cells(x*.29+.5*fbm(x*.5, z*.5), z*.29+.5*fbm(z*.5+4, x*.5), .85, 5); cx, cz = cx/.29, cz/.29; crack = (d2-d1)
        way = np.exp(-(((x-(-9+(z+30)*.36))/4.5)**2))*ss(-40, -32, z)*ss(-5, -12, z); keep = cid > .74-.62*np.clip(way+np.exp(-((x+9)**2+(z+33)**2)/60), 0, 1); keep &= np.hypot(cx, cz) > 11.5
        pack = np.where(keep, water+.02+(.3+.5*cid)*ss(.03, .13, crack)+.22*ss(.05, .3, crack)*fbm(x*1.1, z*1.1), -4)
        return np.maximum(m, pack)
    def look(x, z, y, s):
        deep = ss(-.5, -1.45, y); frost = fbm(x*3, z*3); c = mix(C("#dbe8f2"), C("#9fc3dc"), frost*.55); side = ss(.93, .6, s); c = mix(c, C("#2f9cc4"), side*.85); c = mix(c, C("#12506e"), deep*.8)
        rr = np.hypot(x, z); d1, d2, *_ = cells(x*.42+.8*fbm(x*.6, z*.6), z*.42+.8*fbm(z*.6+9, x*.6), .95, 9); cr = ss(.035, .0, d2-d1)*ss(.96, .985, s); c = mix(c, C("#3f8fb4"), cr*.7); return c, C("#0a6a94")*(side*.16)[..., None]
    lows = ground(H, look, material("ice", rough=.42, emit=True, bump=(6, .35, .06), sss=.15), water-.1); board(); return lows

# ---------- The volcano: basalt columns over a lava sea ----------
def cloud(dx, dy, dz, k, seed=0, warp=1.2):
    x, z = dx/(np.abs(dy)+.18)*k, dz/(np.abs(dy)+.18)*k; q = fbm(x+seed, z, n=4); return fbm(x+warp*q*2+seed, z+warp*fbm(x, z+5+seed, n=4)*2, n=7, gain=.55)
def volcano():
    sea = -2.6; CR = np.array([16., 0, -290.])
    def f(dx, dy, dz):
        n = cloud(dx, dy, dz, 1.1, 2); t = ss(0, .8, dy); c = mix(C("#c23a10"), C("#1a0c12"), ss(-.02, .42, dy)); lit = np.clip(n*1.9-.62, 0, 1)
        az = np.arctan2(dx, -dz); vaz = math.atan2(CR[0], -CR[2]); glow = np.exp(-((az-vaz)/.55)**2)*np.exp(-np.abs(dy-.3)*2.4); c = mix(c, C("#120a10"), ss(.42, .66, n)*.8)
        c = c + (lit**2*np.exp(-dy*1.8))[..., None]*C("#ff5a1c")*.75 + (glow*(.35+1.1*lit))[..., None]*C("#ff6a22")*.85
        # The plume: billows climbing from the crater and bending on the wind.
        w = .05+.30*np.clip(dy-.25, 0, 1)**.8; mid = vaz+.55*np.clip(dy-.25, 0, 1)**1.4+.05*(fbm(dy*9, az*3)-.5); b = fbm(az*13+3*fbm(az*7, dy*7), dy*13, 3.3, n=7); d = np.abs(az-mid)/w+(b-.5)*1.7; p = ss(1.12, .6, d)*ss(.22, .29, dy)
        shade = np.clip((b-.38)*2.6, 0, 1); heat = np.exp(-np.clip(dy-.25, 0, 1)*4.2); pc = mix(C("#2a1613"), C("#8a5646"), shade)+(heat*shade**1.5)[..., None]*C("#ff6a1e")*1.7
        return mix(c, pc, p)
    sky(f, 1.0); sun((.1, .45, -.9), C("#ff9a5a"), 1.6, 8); sun((-.4, .8, .5), C("#ffc9a0"), 1.1, 14)
    na, nr = int(3200*Q), int(560*Q); az = np.linspace(0, 2*math.pi, na, endpoint=False); r = 46*(480/46)**np.linspace(0, 1, nr); R, AZ = np.meshgrid(r, az, indexing="ij"); x, z = np.sin(AZ)*R, -np.cos(AZ)*R
    D = np.hypot(x-CR[0], z-CR[2]); th = np.arctan2(x-CR[0], z-CR[2]); gul = ridged(np.sin(th)*3.6+D*.006, np.cos(th)*3.6, D*.012, n=6); cone = 112*np.exp(-np.clip(D-13, 0, None)/62)-ss(15, 5, D)*17; cone = cone*(.80+.30*gul)-12
    env = ss(60, 170, R)*(.25+1.05*fbm(np.sin(AZ)*3+1, np.cos(AZ)*3+6, n=3))*ss(.12, .5, np.abs(((AZ-math.atan2(CR[0], -CR[2])+math.pi) % (2*math.pi))-math.pi)); jag = eroded(x*.017, z*.017)
    hill = sea-3+env*(jag*58-7); hc = sea-3+np.where(D < 215, cone, -9); y = np.maximum(hill, hc); y += (fbm(x*.12, z*.12)-.5)*4*ss(sea, sea+8, y)
    flow = ss(.30, .12, gul)*ss(200, 40, D)*(D < 200); river = np.exp(-((((th+.32+.25*np.sin(D*.05)+.3*(fbm(D*.03, 2)-.5)+math.pi) % (2*math.pi))-math.pi)/(.05+2.2/np.clip(D, 8, None)))**2); river2 = np.exp(-((((th-.42-.3*np.sin(D*.04+1)+math.pi) % (2*math.pi))-math.pi)/(.03+1.5/np.clip(D, 8, None)))**2)
    hot = np.clip(np.maximum(river, river2*.9)*ss(195, 150, D)+ss(15, 9, D)+flow*.10, 0, 1)*(.55+.75*fbm(x*.25, z*.25))*ss(-.5, 1.5, hc-hill); shore = ss(sea+1.6, sea-.2, y)*(.4+.6*fbm(x*.2, z*.2))
    o = grid_mesh("range", x, y, z, wrap=True); paint(o, "col", mix(C("#191215"), C("#4a3532"), fbm(x*.07, z*.07)*.8)); paint(o, "emit", hot[..., None]*mix(C("#ff3a06"), C("#ffb24a"), hot)*3.2+shore[..., None]*C("#ff4a10")*.55)
    put(o, material("range", rough=.9, emit=True, fog=(C("#6b1f10"), 70, 560, .66), bump=(.3, .6, 1.6))); FAR_ONLY.append(o)
    # Lava light from below, on everything.
    lava = grid_mesh("lava", *(lambda a: (a[1], np.full(a[0].shape, sea), a[0]))(np.meshgrid(np.linspace(-400, 400, 40), np.linspace(-400, 400, 40), indexing="ij"))); paint(lava, "col", C("#200500")); paint(lava, "emit", C("#ff4a0c")*1.5); put(lava, material("lava", emit=True)); lava.visible_camera = False
    def H(x, z):
        rr = np.hypot(x, z); d1, d2, cid, cx, cz = cells(x*1.25, z*1.25, .85, 3); cx, cz = cx/1.25, cz/1.25; cr = np.hypot(cx, cz); fb = np.maximum(np.abs(cx), np.abs(cz)); n = fbm(cx*.5+3, cz*.5, n=3)
        top = -.34+(cid-.5)*.12*ss(4.9, 5.6, fb); wall = ss(5.4, 6.6, cr)*np.clip(n*2.6-1.0, 0, 1)*1.15; fall = ss(6.7, 8.9, cr+1.5*(n-.5))*2.9; out = np.where(cr > 9.0+2*(n-.5), -9, 0)
        isl = np.zeros(x.shape)-9
        for ix, iz, ir, ih in ((-12.5, -9, 3.2, 3.6), (13, -13, 4, 5.2), (-16, 5, 2.8, 2.6), (16, 3, 3.2, 3.2), (3, -20, 3.6, 2.4), (-20, -24, 5, 7), (22, -30, 6, 9), (-6, -36, 4, 4), (-28, -8, 5, 6), (29, -10, 5, 7)):
            q = np.hypot(cx-ix, cz-iz)/ir+(n-.5)*.7; isl = np.maximum(isl, np.where(q < 1.1, sea-.2+ih*np.clip(1.1-q, 0, 1)**.8*(.7+.5*cid), -9))
        g = ss(.0, .09, d2-d1); return np.maximum(top+wall-fall+out, isl)-.13*(1-g)
    def look(x, z, y, s):
        d1, d2, cid, *_ = cells(x*1.25, z*1.25, .85, 3); g = ss(.09, .02, d2-d1); rr = np.hypot(x, z); c = mix(C("#1d1719"), C("#57484a"), np.clip(fbm(x*2.5, z*2.5)*.6+cid*.45-.1, 0, 1)); c = mix(c, C("#7a6a66"), ss(.6, .8, fbm(x*1.2+7, z*1.2))*.5*(s > .9)); low = ss(-1.0, -2.5, y); vein = g*np.clip(ss(.50, .66, fbm(x*.35+2, z*.35, n=3))*ss(4.7, 5.6, np.maximum(np.abs(x), np.abs(z)))+low, 0, 1)
        return c, vein[..., None]*C("#ff5a14")*3.0+(low*.35*(.4+fbm(x*2, z*2)))[..., None]*C("#ff3a08")
    lows = ground(H, look, material("basalt", rough=.62, emit=True, bump=(7, .4, .06)), sea-.1); board(); return lows

# ---------- The demon's realm: a broken shrine under the storm ----------
def demon():
    CO = np.array([-.16, .40, -.9]); CO /= np.linalg.norm(CO); U = np.cross([0, 1, 0], CO); U /= np.linalg.norm(U); V = np.cross(CO, U)
    def f(dx, dy, dz):
        a, b, c0 = dx*U[0]+dy*U[1]+dz*U[2], (dx*V[0]+dy*V[1]+dz*V[2])*1.55, dx*CO[0]+dy*CO[1]+dz*CO[2]; r = np.arctan2(np.hypot(a, b), c0); t = np.arctan2(b, a)+3.4*np.log(r+.07)
        sp = fbm(np.cos(t)*2.2*r**.35+r*2.4, np.sin(t)*2.2*r**.35, r*3.2, n=7, gain=.55); arms = .5+.5*np.sin(t*2+5*sp); n = np.clip(sp*.75+arms*.38-.12, 0, 1); c = mix(C("#0b0716"), C("#5a3a86"), n**1.9*1.1); c = mix(c, C("#b04a9a"), n**4*.55)
        c = c+(np.exp(-(r/.10)**2)*2.0)[..., None]*C("#ff9a7a")+(np.exp(-r*4.6)*1.2*(.35+n))[..., None]*C("#ff2f4a"); hz = np.exp(-np.abs(dy+.02)*7); c = c+(hz*(.35+.5*fbm(dx*5, dy*9, dz*5)))[..., None]*C("#7a2350")*1.1
        mist = ss(.05, -.45, dy)*(.25+1.1*fbm(dx*3.2, dy*4, dz*3.2)**1.6); c = c*(1-.6*ss(0, -.5, dy))[..., None]+mist[..., None]*C("#8a2f7a")*.75+(ss(-.45, -.95, dy)*.5)[..., None]*C("#ff4a5a")*.35
        return c+(stars(dx, dy, dz, amount=.003)*ss(.5, .25, n)*1.6)[..., None]*C("#d8c8ff")
    sky(f, 1.0); sun(CO*1.0, C("#ff7a86"), 2.6, 6); sun((.6, .7, .5), C("#9a86ff"), 1.3, 14)
    fog = (C("#3a1a44"), 30, 330, .78); st = material("stone", (.075, .06, .085), .85, fog=fog, bump=(.7, .7, .7)); win = material("win", (0, 0, 0)); wn = win.node_tree.nodes["Principled BSDF"]; wn.inputs["Emission Color"].default_value = (1, .12, .06, 1); wn.inputs["Emission Strength"].default_value = 6
    for i in range(26):                                             # islands hanging in the storm
        a = rnd.uniform(-2.4, 2.4) if i > 6 else -1.25+i*.42; d = rnd.uniform(48, 190); s = rnd.uniform(3, 10)*(1+d/120); FAR_ONLY.append(put(rock("isle", (math.sin(a)*d, rnd.uniform(-10, 34)*(d/110)-4, -math.cos(a)*d), s, i*3.7, (1.25, 1, 1), .6, 1.5, under=rnd.uniform(1.2, 2.2)), st))
    def tower(x, y, z, r, h, roof=True, tilt=0):
        n, k = 8, 14; T, B = np.meshgrid(np.array([0, .02, .5, .52, .54, .86, .9, .93, .97, 1.0]), np.linspace(0, 2*math.pi, n*4, endpoint=False), indexing="ij"); pr = np.array([1.35, 1.2, 1.0, 1.12, 1.0, .95, 1.25, 1.3, 1.3, 1.25])[:, None]*(1-.05*np.cos(B*n)); FAR_ONLY.append(put(grid_mesh("tower", x+np.sin(B)*pr*r+tilt*T*h, y+T*h, z+np.cos(B)*pr*r, wrap=True), st))
        for f_ in FAR_ONLY[-1].data.polygons: f_.use_smooth = False
        if roof:
            T, B = np.meshgrid(np.linspace(0, 1, 8), np.linspace(0, 2*math.pi, 8, endpoint=False), indexing="ij"); q = r*1.45*(1-T)**1.35; FAR_ONLY.append(put(grid_mesh("roof", x+np.sin(B)*q+tilt*h, y+h+T*r*5.2, z+np.cos(B)*q, wrap=True), st))
        for j in range(int(h/3)):
            bpy.ops.mesh.primitive_cube_add(size=1, location=W((x+rnd.uniform(-.55, .55)*r, y+h*rnd.uniform(.2, .84), z+r*1.0))); o = bpy.context.object; o.scale = (r*.13, r*.25, r*.42); put(o, win); FAR_ONLY.append(o)
    # The castle on its crag, under the eye of the storm.
    FAR_ONLY.append(put(rock("crag", (-22, -8, -150), 48, 5.1, (1.25, 1, 1), .7, 1.6, 420, under=1.5), st)); 
    for x, h, r, dz in ((-22, 50, 5.4, 0), (-34, 34, 4.2, 6), (-10, 36, 4.2, 6), (-45, 24, 3.6, 10), (1, 24, 3.6, 10), (-28, 42, 2.6, 8), (-16, 44, 2.6, 8), (-54, 15, 3, 14), (11, 16, 3, 14), (-38, 28, 2.2, 14), (-6, 27, 2.2, 14)): tower(x, -4, -150+dz, r, h)
    for x0, x1, h, dz in ((-46, 2, 15, 9), (-36, -8, 22, 5)):
        bpy.ops.mesh.primitive_cube_add(size=1, location=W(((x0+x1)/2, -4+h/2, -150+dz))); o = bpy.context.object; o.scale = (x1-x0, 3, h); put(o, st); FAR_ONLY.append(o)
        for i in range(int((x1-x0)/2)): bpy.ops.mesh.primitive_cube_add(size=1, location=W((x0+i*2+.6, -4+h+.8, -150+dz))); o = bpy.context.object; o.scale = (1.1, 3, 1.8); put(o, st); FAR_ONLY.append(o)
    for x, z, h, t in ((-34, -44, 26, .03), (36, -50, 31, -.04), (52, -18, 24, .05), (-52, -12, 28, -.03), (20, 60, 26, .02), (-26, 56, 30, -.02)): tower(x, -14, z, 2.6, h, False, t); FAR_ONLY.append(put(rock("base", (x, -14, z), 8, x, (1.2, 1, 1.1), .6, 1.5, under=1.9), st))
    def H(x, z):
        rr = np.hypot(x, z); a = np.arctan2(x, z); edge = 7.7*(1+.17*(ridged(np.sin(a)*2.5+3, np.cos(a)*2.5, n=4)-.4)); n = fbm(x*1.4, z*1.4)
        rows = (4.9, 5.55, 6.2, 6.95, 9); y = np.full(x.shape, -.40)
        i = np.clip(np.searchsorted(rows, rr), 1, 4)-1; cnt = np.array([26, 30, 22, 26])[i]; joint = np.abs(((a/2/math.pi*cnt+i*.37) % 1)-.5); seam = np.minimum((.5-joint)*2*math.pi*rr/cnt, np.min([np.abs(rr-q) for q in rows], 0)); tid = h3((np.floor(a/2/math.pi*cnt+i*.37)).astype(np.int64), i, 7)
        y = y+(tid-.5)*.07*(rr > 4.9)-.07*ss(.05, .0, seam)*(rr > 4.8); y = y+np.where((rr > 6.95), (tid > .45)*.22*(tid), 0); y = y-.09*ss(.10, .07, np.abs(rr-6.58)); drop = ss(edge-.15, edge+1.3, rr); y = y-drop*(2.4+5*ridged(x*.6, z*.6)); return np.where(rr > edge+1.5, -12, y+.03*(n-.5))
    def look(x, z, y, s):
        rr = np.hypot(x, z); a = np.arctan2(x, z); c = mix(C("#2a2430"), C("#6a5c70"), np.clip(fbm(x*2.2, z*2.2)*1.3-.25, 0, 1)); c = mix(c, C("#120e16"), ss(-.6, -2, y))
        # A channel of fire with runes cut between its two rings.
        e = ss(.085, .03, np.abs(rr-6.58))*.9; q = a/2/math.pi*28; k = np.floor(q).astype(np.int64); u = (q-k-.5)*2.4; v = (rr-5.87)/.24; g = np.zeros(x.shape)
        for j in range(4):
            p = [h3(k, j, t)*2-1 for t in (11, 12, 13, 14)]; p[0], p[2] = p[0]*.55, p[2]*.55; ab = (p[2]-p[0], p[3]-p[1]); t = np.clip(((u-p[0])*ab[0]+(v-p[1])*ab[1])/np.maximum(ab[0]**2+ab[1]**2, 1e-3), 0, 1); g = np.maximum(g, ss(.17, .07, np.hypot(u-p[0]-t*ab[0], v-p[1]-t*ab[1])))
        e = np.maximum(e, g*(np.abs(v) < 1.3)*.85); crack = cells(x*.6+fbm(x, z), z*.6+fbm(z, x), .9, 4); e = np.maximum(e, ss(.03, .0, crack[1]-crack[0])*ss(6.7, 7.8, rr)*.7); return c, e[..., None]*mix(C("#ff1c22"), C("#ff7a3a"), e**3)*3.4
    lows = ground(H, look, material("dais", rough=.55, emit=True, bump=(8, .35, .05)), -7.5, mid_n=400); board(); return lows

# ---------- The bin: rusted iron and a heap of rubbish ----------
# Rubbish: real scanned things, plus crumpled paper, bags and card.
def scanned():
    MD = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "public", "tactica", "models")); kinds = []
    for id_, size in (("trashbag", 4.2), ("cardboard_box_01", 3.6), ("can_rusted", 1.7), ("plastic_bottle_gallon", 3.0), ("bleach_bottle", 2.6), ("russian_food_cans_01", 2.2), ("spray_paint_bottles", 2.4), ("cigarette_pack", 1.5), ("wine_bottles_01", 3.6), ("long_life_food", 2.0), ("cement_bag", 3.8), ("pizza", 2.6)):
        p = os.path.join(MD, id_, id_+".gltf")
        if not os.path.exists(p): print("missing", id_); continue
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=p); new = [o for o in bpy.data.objects if o not in before]; ms = [o for o in new if o.type == "MESH"]
        if any("_LOD" in o.name for o in ms): ms = [o for o in ms if "_LOD1" in o.name] or ms[:1]
        for o in ms:
            co = np.array([(o.matrix_world @ Vector(b))[:] for b in o.bound_box]); kinds.append((o, size/max(np.ptp(co, 0).max(), 1e-4), co.mean(0)))
        for o in new: o.hide_render = True
    return kinds
def crumple(kind, c, s, seed):
    nn = 80; th, ph = np.meshgrid(np.linspace(0, math.pi, nn), np.linspace(0, 2*math.pi, nn*2, endpoint=False), indexing="ij"); d = np.stack([np.sin(th)*np.sin(ph), np.cos(th), np.sin(th)*np.cos(ph)]); c1 = cells(d[0]*2.6+seed+d[1]*1.3, d[2]*2.6+d[1]*1.9, .95, seed); c2 = cells(d[0]*5.5+seed-d[1]*2, d[2]*5.5+d[1]*3.7, .95, seed+4); k = .74+.20*c1[0]+.07*c2[0]+.42*(fbm(d[0]*1.6+seed, d[1]*1.6, d[2]*1.6)-.3)
    o = grid_mesh("paper", c[0]+d[0]*k*s, c[1]+d[1]*k*s*.8, c[2]+d[2]*k*s, wrap=True); col = {"paper": C("#d9d0bd"), "foil": C("#b9bcc2"), "brown": C("#9a6d3e"), "red": C("#a3352a"), "green": C("#3f6a4a"), "news": C("#b9b3a2")}[kind]; sm = fbm(d[0]*6+seed, d[1]*6, d[2]*6); paint(o, "col", mix(col*.45, col, np.clip(sm*1.8-.3, 0, 1))); put(o, bpy.data.materials.get("p_"+kind) or material("p_"+kind, rough=.28 if kind == "foil" else .85, metal=1 if kind == "foil" else 0)); return o
def lying(src, s, mid, x, y, z, turn, k):
    from mathutils import Matrix, Euler
    o = link(bpy.data.objects.new("junk", src.data)); o.matrix_world = Matrix.Translation(W((x, y, z))) @ Euler((rnd.uniform(-.7, .7)+(math.pi/2)*turn, rnd.uniform(-.6, .6), rnd.uniform(0, 6.28))).to_matrix().to_4x4() @ Matrix.Scale(s*k, 4) @ Matrix.Translation(-Vector(mid)) @ src.matrix_world; return o
def seen_from_above(name, c, inside, top, tris, N=230, w=None):
    """The heap's shape for the game: what a look straight down meets. inside(x, z): where to look; c: the picture it is laid on."""
    cx, cz, wide = c; w = w or wide; dg = bpy.context.evaluated_depsgraph_get(); dg.update(); t = np.linspace(-w/2, w/2, N); z, x = np.meshgrid(cz+t, cx+t, indexing="ij"); y = np.full(x.shape, -99.); here = inside(x, z)
    for i, j in zip(*np.nonzero(here)):
        h, p, *_ = SC.ray_cast(dg, Vector((x[i, j], -z[i, j], 11)), Vector((0, 0, -1))); y[i, j] = min(p[2], top) if h else -99
    ok = y > -90; yb = y.copy(); near_ = [np.where(ok[q], y[q], y[1:-1, 1:-1]) for q in ((slice(None, -2), slice(1, -1)), (slice(2, None), slice(1, -1)), (slice(1, -1), slice(None, -2)), (slice(1, -1), slice(2, None)))]
    yb[1:-1, 1:-1] = np.where(ok[1:-1, 1:-1], y[1:-1, 1:-1]*.6+.1*sum(near_), -99)
    o = grid_mesh(name, x, yb, z); import bmesh; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if min(v.co.z for v in f.verts) < -90], context="FACES"); bm.to_mesh(o.data); cnt = len(bm.faces)*2; bm.free()
    md = o.modifiers.new("d", "DECIMATE"); md.ratio = min(1, tris/cnt); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; uv = me.uv_layers.new(name="UVMap")
    li = np.zeros(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", li); co = np.zeros(len(me.vertices)*3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)[li]; uv.data.foreach_set("uv", np.stack([(co[:, 0]-cx)/wide+.5, (co[:, 1]+cz)/wide+.5], -1).ravel().astype(np.float32)); o.hide_render = True; return o

def bin_():
    R, LOW, TOP = 10.5, -4.2, 12; HOLE = np.array([-1.4, 5.4, -10.05]); hz = math.atan2(HOLE[0], -HOLE[2])
    wd = bpy.data.worlds.new("w"); SC.world = wd; wd.use_nodes = True; wd.node_tree.nodes["Background"].inputs[0].default_value = (.10, .14, .22, 1); wd.node_tree.nodes["Background"].inputs[1].default_value = .35
    n, m = int(3600*Q), int(1100*Q); T, AZ = np.meshgrid(np.linspace(LOW, TOP, m), np.linspace(0, 2*math.pi, n, endpoint=False), indexing="ij"); arc = AZ*R
    rib = sum(.24*np.exp(-((T-q)/.17)**4) for q in (1.2, 4.6, 8.2))+.10*ss(.975, .99, np.cos(AZ*5+.6)); dent = sum(d*np.exp(-(((np.mod(AZ-a+math.pi, 2*math.pi)-math.pi)*R/w)**2+((T-y)/w)**2)) for a, y, w, d in ((.75, 6, 1.5, .5), (-.95, 2.6, 1.9, .55), (2.2, 5, 2, .6), (-2.3, 7, 1.6, .5), (.25, 9.5, 1.3, .35)))
    per = lambda f, k: (np.sin(AZ)*f*R*k, np.cos(AZ)*f*R*k)
    X1, Z1 = per(1, .35); big = fbm(X1, Z1, T*.35, n=6); X2, Z2 = per(1, 1.6); fine = fbm(X2, Z2, T*1.6, n=6); X3, Z3 = per(1, 2.2); run = fbm(X3, Z3, T*.12, n=4)
    r = R-rib-dent+.02*(fine-.5); o = grid_mesh("wall", np.sin(AZ)*r, T, -np.cos(AZ)*r, wrap=True)
    under = sum(np.exp(-np.clip(q-.2-T, 0, 9)/.9)*(T < q-.1) for q in (1.2, 4.6, 8.2)); rust = np.clip(ss(.52, .66, big*.72+fine*.22+.05*run+.08*ss(1, -2, T))+under*ss(.5, .72, run)*.8+ss(.64, .78, fine)*.4, 0, 1); c = mix(C("#4c6a5c"), C("#7d9384"), fine); c = mix(c, C("#2c3835"), ss(.5, .75, run)*.55); c = mix(c, mix(C("#3f2415"), C("#8f5a30"), ss(.3, .7, fine)), rust*.92); c = mix(c, C("#1b1511"), ss(1.5, -3.2, T)*.72)
    # An old stencil stripe, half worn off.
    st = (np.abs(T-3.1) < .34)*(((arc*.55+T*.9) % 2) < 1)*ss(.62, .42, fine*.6+big*.4); c = mix(c, C("#c79a2c"), st*.62*(np.abs(T-3.1) < .34)); paint(o, "col", c); put(o, material("wall", rough=.5, metal=.35, bump=(5, .3, .05)))
    bpy.ops.mesh.primitive_circle_add(vertices=128, radius=R, fill_type="NGON", location=(0, 0, TOP)); lid = bpy.context.object; put(lid, material("lid", (.05, .055, .05), .6, .4, bump=(3, .4, .1))); FAR_ONLY.append(lid)
    # Light through the hole, and what it throws back off the board.
    lamp(HOLE+[.0, 0, .9], C("#ffcf8a"), 2600, .35, 1.5, (.3, 0, .8)); g = lamp(HOLE+[0, 0, .75], C("#ffb765"), 260, .3); lamp((0, 2.4, 0), C("#ffb878"), 420, 3); lamp((0, 9.5, 5), C("#a8c4e4"), 900, 3); lamp((-6, 1, 5), C("#ff9a52"), 90, 1.5); lamp((6.5, .8, -4), C("#7fb0c8"), 140, 1.5)
    mound = lambda x, z: np.maximum(LOW+.4, -.55-np.maximum(0, np.hypot(x, z)-4.8)*.30+.3*np.sin(x*1.3+1)*np.cos(z*1.1)*(np.hypot(x, z) > 4.8))
    a = np.linspace(-R, R, 300); z, x = np.meshgrid(a, a, indexing="ij"); base = grid_mesh("base", x, mound(x, z)-.35, z); paint(base, "col", mix(C("#2c2219"), C("#7a6040"), fbm(x*2, z*2))); put(base, material("base", rough=.9)); stuff = [base]
    kinds = scanned()
    k = 0
    for i in range(460):
        a = rnd.uniform(0, 2*math.pi); d = math.sqrt(rnd.uniform(5.3**2, 10.2**2)); x, z = math.sin(a)*d, math.cos(a)*d; y = float(mound(np.array(x), np.array(z))); front = z > 4.4 and abs(x) < 6.5; y -= .55*front
        if not kinds or (i % 3 if not front else i % 4 == 0): stuff.append(crumple(rnd.choice(["paper", "paper", "news", "brown", "brown", "foil", "red", "green"]), (x, y+rnd.uniform(-.2, .15), z), rnd.uniform(.28, .8), i))
        else:
            src, s, mid = kinds[k % len(kinds)]; k += 1; s = s*(1.35 if front else 1)*(.55 if front and max(src.dimensions)*s > 3.2 else 1); stuff.append(lying(src, s, mid, x, y+.05, z, i % 2, rnd.uniform(.8, 1.1)*(.5 if front else 1)))
    # The pizza box under the board.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -.47)); px = bpy.context.object; px.scale = (9.8, 9.8, .14); px.rotation_euler[2] = .06; put(px, material("card", C("#a9743f"), .9, bump=(4, .3, .04)))
    bpy.context.view_layer.update(); lid.hide_viewport = True
    for o, *_ in kinds: o.hide_viewport = True          # the originals, still at the middle
    o = seen_from_above("low_near", NEAR, lambda x, z: np.hypot(x, z) < R-.8, 1.6, 26000)
    board(4.45, -.4); return [o]

# ---------- Puzzle Rush: a rock adrift over a ringed giant ----------
def space():
    # The game looks down at this board from high up, so the giant hangs low: its edge climbs
    # across the view from the left, and the board's surroundings are its clouds and the void.
    def way(az, el): a, e = math.radians(az), math.radians(el); return np.array([math.sin(a)*math.cos(e), math.sin(e), -math.cos(a)*math.cos(e)])
    PC, PR = way(62, -56), math.sin(math.radians(50)); SUN = way(-62, 6)*.86+way(20, 60)*.5; SUN /= np.linalg.norm(SUN)
    AX = np.cross(PC, way(-28, -18)); AX /= np.linalg.norm(AX); AX = AX*.30+(-PC)*.55+np.array([0, .55, 0]); AX /= np.linalg.norm(AX); E1 = np.cross(AX, [1, 0, 0]); E1 /= np.linalg.norm(E1); E2 = np.cross(AX, E1)
    def f(dx, dy, dz):
        d = (dx, dy, dz); dot = lambda v: dx*v[0]+dy*v[1]+dz*v[2]
        # The void: folds of violet and magenta gas with dark lanes through them.
        q = fbm(dx*1.7+4, dy*1.7, dz*1.7, n=4); w = [v*2.3+2.0*fbm(dx*1.5+k, dy*1.5+3*k, dz*1.5, n=3) for k, v in enumerate(d)]; n = fbm(w[0], w[1], w[2], n=7, gain=.55); lane = ridged(w[0]*.9+5, w[1]*.9, w[2]*.9, n=5)
        c = mix(C("#0b0620"), C("#4a1c8c"), np.clip(n*2.1-.55, 0, 1)); c = mix(c, C("#c23ae0"), np.clip(n*q*4.6-.95, 0, 1)**1.5*.85); c = mix(c, C("#2aa8d8"), np.clip(fbm(w[2]*.8, w[0]*.8+9, w[1]*.8, n=5)*2.7-1.45, 0, 1)*.6); c = c*(1-.62*ss(.42, .75, lane))[..., None]
        c = c+(np.exp(-(np.arccos(np.clip(dot(way(-10, -16)), -1, 1))/.34)**2)*(.35+1.3*n))[..., None]*C("#e060ff")*.42
        # The giant: bands of cloud, torn and curled by the winds between them.
        b = dot(PC); hit = b*b-(1-PR*PR); on = (hit > 0) & (b > 0); t = b-np.sqrt(np.clip(hit, 0, None)); N = [(d[i]*t-PC[i])/PR for i in range(3)]; nd = lambda v: N[0]*v[0]+N[1]*v[1]+N[2]*v[2]
        lat = nd(AX); lx, lz = nd(E1), nd(E2); big = fbm(lx*2.2+3, lat*5, lz*2.2, n=4)-.5; curl = fbm(lx*5+3*big, lat*13+4*big, lz*5, n=6, gain=.58)-.5; v = lat*7.5+1.5*big+1.15*curl; band = .5+.5*np.sin(v*2.1)+.22*np.sin(v*5.3+1); fil = fbm(lx*9+5*curl, lat*46+9*curl, lz*9, n=5, gain=.6)
        g = mix(C("#2c1160"), C("#8b3fe0"), np.clip(band*.75+fil*.5-.2, 0, 1)); g = mix(g, C("#f08af0"), ss(.72, 1.15, band+(fil-.5)*.9)*.62); g = mix(g, C("#1f8fc0"), ss(.60, .86, .5+.5*np.sin(v*1.05+2)+(fil-.5)*.5)*.50)
        for az, sz in ((.55, .17), (2.5, .10), (4.2, .13)):                 # the great storms
            sc = E1*math.cos(az)*.86+E2*math.sin(az)*.86+AX*(.42-az*.14); sc = sc/np.linalg.norm(sc); u, h_ = nd(np.cross(AX, sc)), lat-float(AX @ sc); rr = np.hypot(u*.62, h_*1.3)/sz; sw = np.arctan2(h_*1.3, u*.62)+4.5*np.exp(-rr*1.2)+rr*2.2; near = nd(sc) > .3
            g = mix(g, mix(C("#5a1ea8"), C("#8ff4ff"), np.clip(.5+.5*np.sin(sw*2)+(fil-.5), 0, 1)), ss(1.25, .5, rr)*near*.75)
        lam = nd(SUN); day = ss(-.30, .85, lam); face = np.clip(-(N[0]*dx+N[1]*dy+N[2]*dz), 0, 1); g = g*(.10+1.05*day)[..., None]; g = g+((1-face)**3.2*(.10+1.1*ss(-.5, .7, lam)))[..., None]*C("#6fe0ff")*1.15
        # Its air, glowing past the edge on the side toward the sun.
        off = np.clip(np.arccos(np.clip(b, -1, 1))-math.asin(PR), 0, 9); sunny = ss(-.55, .75, (dot(SUN)-b*float(PC @ SUN))); air = (np.exp(-off/.018)*1.0+np.exp(-off/.085)*.34)*(.12+sunny)
        c = c+air[..., None]*mix(C("#58c8ff"), C("#b050ff"), ss(0, .1, off))*1.15; edge = ss(-.001, .006, hit)*(b > 0); c = mix(c, g, edge)
        # The rings: thousands of thin bands of ice, in front of the giant and behind it.
        den = dot(AX); tr = float(PC @ AX)/np.where(np.abs(den) < 1e-5, 1e-5, den); p = [d[i]*tr-PC[i] for i in range(3)]; rad = np.sqrt(p[0]**2+p[1]**2+p[2]**2)/PR; seen = (tr > 0) & (rad > 1.13) & (rad < 1.29) & ~(on & (tr > t))
        k = vn(rad*70, 2.5)*.5+vn(rad*260, 7.5)*.3+vn(rad*900, 1.5)*.2; al = np.clip(k*1.7-.32, 0, 1)*ss(1.13, 1.145, rad)*ss(1.29, 1.27, rad)*(1-.85*ss(.004, .0, np.abs(rad-1.228))); sh = p[0]*SUN[0]+p[1]*SUN[1]+p[2]*SUN[2]; far_ = np.sqrt(np.clip((rad*PR)**2-sh**2, 0, None)); dark = ss(PR*1.02, PR*.97, far_)*(sh < 0)
        return mix(c, mix(C("#a878f0"), C("#ffe2ff"), k)*(1.0-.88*dark)[..., None], al*seen*.9)
    sky(f, 1.0, h=2560); sun(SUN, C("#fff0ff"), 3.0, 3); sun((.25, .9, .45), C("#b9a4ff"), .9, 16)
    # A belt of rocks far off, for the pictures.
    belt = material("belt", (.17, .15, .24), .9, bump=(.5, .6, .5), fog=(C("#5a2a9c"), 60, 330, .6))
    for i in range(70):
        a = rnd.uniform(-180, 180); d = rnd.uniform(70, 240); e = -14-.24*a*(1 if abs(a) < 120 else 0)+rnd.normal(0, 9); p = np.array(EYE)+way(a, np.clip(e, -80, 30))*d; FAR_ONLY.append(put(rock("belt", p, d*rnd.uniform(.006, .022)*(2.0 if i % 9 == 0 else 1), i*2.3, (1.3, .9, 1), .7, 1.5, 140), belt))
    # The crystals: they light the rock around them, and go to the game as shapes of their own.
    vs, cs, fs = [], [], []; spots = [(-6.1, -5.7, 1.5, 9), (6.3, -5.3, 1.7, 10), (-6.5, .6, 1.05, 7), (6.6, 1.9, 1.0, 7), (-5.6, 6.0, .80, 8), (5.2, 6.5, .85, 8), (-.9, 7.2, .5, 5), (2.2, 6.2, .32, 4), (-3.2, 6.3, .34, 4), (-3.9, -6.6, .7, 5), (4.0, -6.7, .75, 5)]
    def crystals(H):
        for x0, z0, big, count in spots:
            tone = C("#d94bf0") if h3(int(x0*10), int(z0*10), 5) > .42 else C("#3ee7f5"); y0 = float(H(np.array([x0]), np.array([z0]))[0])
            lamp((x0, y0+big*.7, z0), tone, 60*big**1.6, .3)
            for i in range(count):
                a = rnd.uniform(0, 6.28); out = (0 if i == 0 else rnd.uniform(.25, .75))*big*.75; h = big*(1.25 if i == 0 else rnd.uniform(.35, .95)); r = h*rnd.uniform(.13, .19); px, pz = x0+math.sin(a)*out, z0+math.cos(a)*out; gy = float(H(np.array([px]), np.array([pz]))[0])-.12
                if gy < -2.2: continue
                up = np.array([math.sin(a)*out/big*.75+rnd.uniform(-.1, .1), 1, math.cos(a)*out/big*.75+rnd.uniform(-.1, .1)]); up /= np.linalg.norm(up); e = np.cross(up, [0, 0, 1]); e /= np.linalg.norm(e); g = np.cross(up, e); base = np.array([px, gy, pz]); tw = rnd.uniform(0, 1); ring = lambda k, rr, hh: [base+up*hh+(e*math.cos(tw+j*math.pi/3)+g*math.sin(tw+j*math.pi/3))*rr for j in range(6)]
                lo, hi = ring(0, r*.8, 0), ring(1, r, h*.74); tip = base+up*h+e*r*.25
                for j in range(6):
                    q = (j+1) % 6
                    for tri, lev in (((lo[j], lo[q], hi[q]), (0, 0, 1)), ((lo[j], hi[q], hi[j]), (0, 1, 1)), ((hi[j], hi[q], tip), (1, 1, 1.35))):
                        nn = np.cross(tri[1]-tri[0], tri[2]-tri[0]); nn = nn/max(np.linalg.norm(nn), 1e-6); nn = nn if nn @ (sum(tri)/3-base-up*h*.4) > 0 else -nn; lit = .34+.5*max(0, nn @ SUN)+.42*max(0, nn[1])
                        for p_, l in zip(tri, lev): vs.append(p_); cs.append(np.clip((tone*.16+C("#2a0f5c")*.3)*(1-min(l, 1))+tone*lit*min(l, 1)*1.05+(l > 1)*np.ones(3)*.35, 0, 1))
        # Loose stones hanging round the rock, painted with the same light.
        for i, (x, y, z, q) in enumerate(((8.9, -.9, -7.4, .95), (10.4, -2.4, -5.0, .6), (-9.6, -2.6, 3.4, .6), (-8.0, -1.8, 7.6, .6), (8.3, -1.7, 7.9, .75), (-2.6, -2.4, 9.6, .5), (2.4, -2.9, 9.9, .38), (5.6, -3.4, 10.4, .45), (-5.4, -3.6, 10.6, .7), (-3.8, -1.5, -8.8, .45), (4.6, -1.9, -9.0, .5), (12.4, -5.0, 1.6, .9))):
            m, n = 17, 24; th, ph = np.meshgrid(np.linspace(0, math.pi, m), np.linspace(0, 2*math.pi, n, endpoint=False), indexing="ij"); D = np.stack([np.sin(th)*np.sin(ph), np.cos(th), np.sin(th)*np.cos(ph)], -1); k = 1+.75*(ridged(D[..., 0]*1.3+i*3.1, D[..., 1]*1.3, D[..., 2]*1.3, n=4)-.45); V = np.array([x, y, z])+D*(k*q)[..., None]*[1.15, .85, 1]; T = np.cross(np.gradient(V, axis=0), np.roll(V, -1, 1)-np.roll(V, 1, 1)); T /= np.maximum(np.linalg.norm(T, axis=-1, keepdims=True), 1e-6); T = np.where((T*D).sum(-1, keepdims=True) < 0, -T, T); T[0], T[-1] = [0, 1, 0], [0, -1, 0]
            shade = lambda nn, r: C("#77729c")*(.08+.66*max(0, nn @ SUN)+.32*max(0, nn[1]))*min(1.15, .35+.75*r)+C("#7a3cff")*.05+C("#d94bf0")*.10*max(0, -nn[1]+.2)
            for u in range(m-1):
                for v in range(n):
                    a, b, c, d = (u, v), (u+1, v), (u+1, (v+1) % n), (u, (v+1) % n)
                    for tri in ((a, b, c), (a, c, d)):
                        if np.linalg.norm(np.cross(V[tri[1]]-V[tri[0]], V[tri[2]]-V[tri[0]])) < 1e-6: continue
                        for p_ in tri: vs.append(V[p_]); cs.append(np.clip(shade(T[p_], k[p_]), 0, 1))
        me = bpy.data.meshes.new("crystals"); me.from_pydata([W(v) for v in vs], [], [(i, i+1, i+2) for i in range(0, len(vs), 3)]); o = link(bpy.data.objects.new("crystals", me)); a = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER"); a.data.foreach_set("color", np.concatenate([np.array(cs), np.ones((len(cs), 1))], 1).ravel().astype(np.float32)); me.color_attributes.active_color = a
        bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "crystals.glb"), export_format="GLB", use_selection=True, export_yup=True, export_materials="NONE", export_animations=False, export_normals=False, export_vertex_color="ACTIVE"); o.hide_render = True
    def H(x, z):
        rr = np.hypot(x, z); a = np.arctan2(x, z); sq = np.maximum(np.abs(x), np.abs(z)); r_ = .55*rr+.45*sq*1.12; edge = 7.35+2.7*(fbm(np.sin(a)*2.7+6, np.cos(a)*2.7+2, n=5)-.5); n = ridged(x*.42+3, z*.42, n=6); d1, d2, cid, *_ = cells(x*.62+.7*fbm(x*.7, z*.7), z*.62+.7*fbm(z*.7+5, x*.7), .9, 13)
        y = -.42+ss(4.7, 6.2, sq)*(n*.95-.30+(cid-.5)*.34)+.10*fbm(x*2.6, z*2.6)-.16*ss(.07, 0, d2-d1)*ss(4.6, 5.3, sq); y = y-ss(edge-.7, edge+1.1, r_)*(2.8+1.8*ridged(x*.9, z*.9, n=4)); y = np.where(r_ > edge+1.6, -9, y)
        return y
    def look(x, z, y, s):
        d1, d2, cid, *_ = cells(x*.62+.7*fbm(x*.7, z*.7), z*.62+.7*fbm(z*.7+5, x*.7), .9, 13); n = fbm(x*2.1, z*2.1); c = mix(C("#262338"), C("#8a86a8"), np.clip(n*1.5-.35+cid*.25, 0, 1)); c = mix(c, C("#cdbcf0"), ss(.62, .85, ridged(x*1.3, z*1.3))*.35*(s > .75)); c = mix(c, C("#0d0720"), ss(-.7, -2.5, y)*.95)
        v = ss(.055, .012, d2-d1)*ss(.46, .66, fbm(x*.35+8, z*.35, n=3))*ss(4.7, 5.5, np.maximum(np.abs(x), np.abs(z)))*ss(.55, .85, s)*ss(-1.5, -.6, y); return c, v[..., None]*mix(C("#b030ff"), C("#40e0ff"), ss(.42, .6, fbm(x*.2, z*.2+4, n=2)))*1.7
    crystals(H); lows = ground(H, look, material("moonrock", rough=.8, emit=True, bump=(7, .45, .06)), -2.6, mid_n=60, clip=True); board(); return lows

WORLDS = {"ice": ice, "volcano": volcano, "demon": demon, "bin": bin_, "space": space}
NO_MID = {"bin", "space"}
if WORLD in PLACES: exec(compile(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "tactica-places.py")).read(), "tactica-places.py", "exec"))
lows = WORLDS[WORLD]()
grounds = [o for o in bpy.data.objects if o.name in ("near", "mid")]
if WORLD in PLACES:          # there, but not seen: a room's floor must still keep the light out
    grounds = [o for o in bpy.data.objects if o.type in ("MESH", "CURVE") and o not in FAR_ONLY and o.visible_camera]
    for o in grounds: o.visible_camera = False
else:
    for o in grounds: o.hide_render = True
if "above" not in A: pano()
for o in grounds: o.hide_render, o.visible_camera = o.hide_render and WORLD in PLACES, True
for o in FAR_ONLY: o.hide_render = True
if "pano" not in A: above(lows, WORLD not in NO_MID)
