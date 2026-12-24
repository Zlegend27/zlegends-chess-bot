"""The sculpting kit the four Chess Tactica bosses share (see build.py).

A boss is a skeleton plus pieces. Each piece is a distance field, meshed
finely, given surface detail and paint, and thinned to a light copy that is
hung on the skeleton. The fine version is then baked onto the light one:
colour with soft shade, bumps, and a map of glow / roughness / metal.
Game axes throughout: front +Z, up +Y, his left on +X."""
import math, os
import bpy, bmesh
import numpy as np
import openvdb as vdb
from mathutils import Vector

F = np.float32
A = lambda *v: np.array(v, F)
to_bl = lambda v: (float(v[0]), float(-v[2]), float(v[1]))
def blv(v): v = np.asarray(v); return np.stack([v[:, 0], -v[:, 2], v[:, 1]], -1)

# ---------- Distance fields ----------
def L(p): return np.sqrt((p * p).sum(-1))
def sph(p, c, r): return L(p - A(*c)) - r
def ell(p, c, r, rot=None):
    q = p - A(*c)
    if rot is not None: q = q @ rot.astype(F)
    r = A(*r); a = L(q / r); return a * (a - 1) / np.maximum(L(q / (r * r)), 1e-6)
def cone(p, a, b, ra, rb):
    a, b = A(*a), A(*b); d = b - a; q = p - a
    t = np.clip((q @ d) / max(float(d @ d), 1e-9), 0, 1)
    return L(q - t[..., None] * d) - (ra + (rb - ra) * t)
def box(p, c, r, rnd=.05, rot=None):
    q = p - A(*c)
    if rot is not None: q = q @ rot.astype(F)
    q = np.abs(q) - (A(*r) - rnd)
    return L(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - rnd
def torus(p, c, R, r, axis=(0, 1, 0), sq=1.0):
    ax = unit(axis); q = p - A(*c); h = q @ ax; s = L(q - h[..., None] * ax) - R
    return np.sqrt(s * s + (h * sq) ** 2) - r
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def path(p, pts, rs, k=0):
    d = None
    for i in range(len(pts) - 1):
        e = cone(p, pts[i], pts[i+1], rs[i], rs[i+1]); d = e if d is None else (smin(d, e, k) if k else np.minimum(d, e))
    return d
def blend(k, *ds):
    d = ds[0]
    for e in ds[1:]: d = smin(d, e, k)
    return d
def mir(p): q = p.copy(); q[..., 0] = np.abs(q[..., 0]); return q
def unit(v): v = np.array(v, F); return v / np.linalg.norm(v)
def euler(x=0, y=0, z=0):
    """A turn, to hand to ell/box (columns are the turned axes)."""
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    return (np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]))
def curve(pts, n):
    """A smooth line through the points (Catmull-Rom), n+1 samples."""
    P = np.array(pts, float); P = np.vstack([2*P[0]-P[1], P, 2*P[-1]-P[-2]]); out = []
    for t in np.linspace(0, len(pts) - 1, n + 1):
        i = min(int(t), len(pts) - 2); u = t - i; a, b, c, d = P[i:i+4]
        out.append(.5 * (2*b + (c-a)*u + (2*a-5*b+4*c-d)*u*u + (3*b-a-3*c+d)*u**3))
    return np.array(out)
def horn(pts, r0, r1, n=10, pw=1.0):
    c = curve(pts, n); r = [r0 + (r1 - r0) * (i / n) ** pw for i in range(n + 1)]
    return lambda p: path(p, c, r, .01)

# ---------- Noise ----------
def _hash(i, s):
    i = i.astype(np.int64); h = (i[..., 0]*374761393 + i[..., 1]*668265263 + i[..., 2]*2147483647 + s*1274126177) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; return ((h ^ (h >> 16)) & 0xffff).astype(F) / 65535
def noise(p, s=0):
    """Smooth value noise, about -1 to 1."""
    i = np.floor(p); f = (p - i).astype(F); u = f*f*(3-2*f); o = 0
    for k in range(8):
        c = np.array([k & 1, k >> 1 & 1, k >> 2]); w = np.prod(np.where(c, u, 1-u), -1); o = o + w * _hash(i + c, s)
    return o * 2 - 1
def fbm(p, n=3, s=0): return sum(noise(p * 2**k, s + k) / 2**k for k in range(n)) / 1.75
def cells(p, s=0, jit=.85):
    """Worley noise: distance to the nearest and second nearest seed, and the
    nearest one's random number."""
    i = np.floor(p); a = np.full(p.shape[:-1], 9, F); b = a.copy(); idn = np.zeros_like(a)
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            for z in (-1, 0, 1):
                c = i + np.array([x, y, z]); q = c + .5 + jit * (np.stack([_hash(c, s+k) for k in (1, 2, 3)], -1) - .5)
                d = L((q - p).astype(F)); n = d < a; b = np.where(n, a, np.minimum(b, d)); idn = np.where(n, _hash(c, s+4), idn); a = np.where(n, d, a)
    return a, b, idn

# ---------- Colour ----------
def rgb(h):
    c = np.array([int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]); return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4).astype(F)
def mix(a, b, t): t = np.clip(t, 0, 1)[..., None]; return a * (1 - t) + b * t
def ramp(t, lo, hi): t = np.clip((t - lo) / (hi - lo), 0, 1); return t*t*(3-2*t)
def flat(p, h): return np.broadcast_to(rgb(h), p.shape).copy()

# ---------- Meshing ----------
def mesh(f, lo, hi, v):
    """Meshes f = 0, working only in the blocks the surface passes through."""
    lo, hi = np.array(lo, float), np.array(hi, float); B = 8; n = np.ceil((hi - lo) / (v * B)).astype(int)
    gi = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing="ij"), -1).reshape(-1, 3)
    c = (lo + (gi + .5) * B * v).astype(F); d = np.concatenate([f(c[i:i+200000]) for i in range(0, len(c), 200000)])
    near = np.abs(d) < B * v * 1.7; g = vdb.FloatGrid(4.0)
    for b in gi[(d < 0) & ~near]:
        k = tuple(int(x) for x in b * B); g.fill(k, tuple(x + B - 1 for x in k), -4.0, False)
    off = np.stack(np.meshgrid(*[np.arange(B)] * 3, indexing="ij"), -1).reshape(-1, 3); bl = gi[near]
    for i in range(0, len(bl), 500):
        s = bl[i:i+500]; q = (lo + (s[:, None] * B + off) * v).astype(F)
        val = np.clip(f(q.reshape(-1, 3)).reshape(len(s), B, B, B) / v, -4, 4).astype(F)
        for b, a in zip(s, val): g.copyFromArray(a, ijk=tuple(int(x) for x in b * B))
    pts, tri, quads = g.convertToPolygons(isovalue=0.0, adaptivity=0.0)
    q = np.asarray(quads, np.int64).reshape(-1, 4); t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]], np.asarray(tri, np.int64).reshape(-1, 3)])
    p = (np.asarray(pts) * v + lo).astype(F)
    # Outward winding.
    n0 = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    if (n0 * p[t[:, 0]]).sum() < 0: t = t[:, ::-1]
    return p, t
def normals(p, t):
    n = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); o = np.zeros((len(p), 3))
    for k in range(3):
        for j in range(3): o[:, j] += np.bincount(t[:, k], n[:, j], len(p))
    return (o / np.maximum(np.linalg.norm(o, axis=1), 1e-9)[:, None]).astype(F)
def around(p, t, a, times=1):
    """Averages a value over each point's neighbours."""
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); c = np.maximum(np.bincount(e[:, 0], minlength=len(p)), 1); a = a if a.ndim > 1 else a[:, None]
    for _ in range(times): a = np.stack([np.bincount(e[:, 0], a[e[:, 1], j], len(p)) / c for j in range(a.shape[1])], -1)
    return a
def bump(p, t, n, steps=6):
    """How far each point stands out of its surroundings: + on ridges, - in creases."""
    q = around(p, t, p, steps); return ((p - q) * n).sum(-1)
def comb(p, t, n, way, freq=6.0, steps=22, seed=1):
    """Combed hair: noise smeared along the way the fur lies, over the surface
    itself, so locks follow any shape. About -1 to 1."""
    d = way(p); d = d - n * (d * n).sum(-1, keepdims=True); d /= np.maximum(L(d), 1e-6)[:, None]
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); v = p[e[:, 1]] - p[e[:, 0]]; v /= np.maximum(L(v), 1e-9)[:, None]
    w = np.abs((v * d[e[:, 0]]).sum(-1)) ** 10 + 1e-4; tot = np.bincount(e[:, 0], w, len(p)) + .35
    h = noise(p * freq, seed) + .6 * noise(p * freq * 2.1, seed + 1)
    for _ in range(steps): h = (np.bincount(e[:, 0], w * h[e[:, 1]], len(p)) + .35 * h) / tot
    return np.clip(h / max(h.std() * 2, 1e-6), -1.4, 1.4).astype(F)
def obj(name, p, t):
    me = bpy.data.meshes.new(name); me.vertices.add(len(p)); me.vertices.foreach_set("co", blv(p).ravel().astype(F))
    me.loops.add(len(t) * 3); me.loops.foreach_set("vertex_index", np.asarray(t).ravel().astype(np.int32))
    me.polygons.add(len(t)); me.polygons.foreach_set("loop_start", np.arange(0, len(t) * 3, 3, dtype=np.int32)); me.polygons.foreach_set("loop_total", np.full(len(t), 3, np.int32))
    me.polygons.foreach_set("use_smooth", np.ones(len(t), bool)); me.update(calc_edges=True); me.validate()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def back(me):
    p = np.zeros(len(me.vertices) * 3, F); me.vertices.foreach_get("co", p); p = p.reshape(-1, 3); me.calc_loop_triangles()
    t = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get("vertices", t); return np.stack([p[:, 0], p[:, 2], -p[:, 1]], -1), t.reshape(-1, 3)
def thin(p, t, tris):
    if tris >= len(t): return p, t
    o = obj("thin", p, t); m = o.modifiers.new("d", "DECIMATE"); m.ratio = tris / len(t)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); r = back(e.to_mesh()); e.to_mesh_clear(); bpy.data.objects.remove(o); return r

class Boss:
    def __init__(self, name): self.name, self.bones, self.hi, self.lo, self.quick = name, {}, [], [], False
    def bone(self, name, head, tail, parent=None, r=.3): self.bones[name] = (np.array(head, float), np.array(tail, float), parent, r)
    def pair(self, name, head, tail, parent=None, r=.3):
        """The same bone on both sides: nameL on +x, nameR on -x. A parent ending in * follows its side."""
        for s, x in (("L", 1), ("R", -1)): self.bone(name + s, (head[0]*x, *head[1:]), (tail[0]*x, *tail[1:]), parent.replace("*", s) if parent else None, r)
    def weights(self, p, names, k):
        if isinstance(names, str): return {names: np.ones(len(p), F)}
        d = np.stack([cone(p, self.bones[b][0], self.bones[b][1], self.bones[b][3], self.bones[b][3]) for b in names], -1)
        w = np.exp(-(d - d.min(-1, keepdims=True)) / k); s = np.sort(w, -1)[:, ::-1]
        if w.shape[1] > 4: w = np.where(w >= s[:, 3:4], w, 0)
        w[w < .02] = 0; w /= w.sum(-1, keepdims=True); return {b: w[:, i] for i, b in enumerate(names)}
    def piece(self, name, f, lo, hi, tris, paint, bones, v=.03, detail=None, k=.18, both=False, weigh=None):
        """`paint(p, n, h, c)` gives the colour, and maybe (glow, rough, metal);
        `detail(p, n)` how far to raise the surface. both: mirrored to his right too."""
        if self.quick: v = max(v, .036)
        p, t = mesh(f, lo, hi, v); lp, lt = thin(p, t, tris); n = normals(p, t); h = np.zeros(len(p), F); self.tris = t
        if detail is not None: h = detail(p, n).astype(F); p = p + n * h[:, None]; n = normals(p, t)
        c = bump(p, t, n) / v; col = paint(p, n, h, c); orm = None
        if isinstance(col, tuple): col, orm = col
        O = np.tile(A(0, .6, 0), (len(p), 1))
        if orm is not None:
            for i, x in enumerate(orm):
                if x is not None: O[:, i] = x
        self.put(name, p, t, col, O, lp, lt, bones, k, both, weigh)
    def put(self, name, p, t, col, O, lp, lt, bones, k=.18, both=False, weigh=None):
        for s in ((1, -1) if both else (1,)):
            m = A(s, 1, 1); fl = (lambda q: q[:, ::-1]) if s < 0 else (lambda q: q)
            side = "L" if s > 0 else "R"; nm = bones.replace("*", side) if isinstance(bones, str) else [b.replace("*", side) for b in bones]
            w = weigh(lp * m, side) if weigh else self.weights(lp * m, nm, k)
            self.hi.append((name, p * m, fl(t), col, O)); self.lo.append((name, lp * m, fl(lt), w))
        print("PIECE", name, "fine", len(t), "light", len(lt), flush=True)

    # ---------- Putting it together ----------
    def _join(self, parts):
        off = np.cumsum([0] + [len(x[1]) for x in parts])
        return np.concatenate([x[1] for x in parts]), np.concatenate([x[2] + o for x, o in zip(parts, off)]), off
    def fine(self):
        p, t, _ = self._join(self.hi); o = obj("fine", p, t)
        for nm, i in (("Col", 3), ("Orm", 4)):
            a = o.data.color_attributes.new(nm, "FLOAT_COLOR", "POINT"); c = np.concatenate([x[i] for x in self.hi]); a.data.foreach_set("color", np.concatenate([c, np.ones((len(c), 1))], 1).ravel().astype(F))
        o.data.materials.append(shader("Col")); return o
    def light(self):
        p, t, off = self._join([x for x in self.lo]); o = obj("body", p, t)
        for i, x in enumerate(self.lo):
            for b, w in x[3].items():
                g = o.vertex_groups.get(b) or o.vertex_groups.new(name=b)
                for q in np.unique(np.round(w, 2)):
                    if q > 0: g.add((np.nonzero(np.round(w, 2) == q)[0] + off[i]).tolist(), float(q), "REPLACE")
        return o
    def skeleton(self):
        ar = bpy.data.armatures.new("rig"); o = bpy.data.objects.new("rig", ar); bpy.context.scene.collection.objects.link(o)
        bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode="EDIT")
        for n, (h, tl, par, r) in self.bones.items():
            b = ar.edit_bones.new(n); b.head = to_bl(h); b.tail = to_bl(tl)
            if par: b.parent = ar.edit_bones[par]
        bpy.ops.object.mode_set(mode="OBJECT"); return o

def shader(attr, image=None):
    m = bpy.data.materials.new("m" + attr); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); out = nt.nodes.new("ShaderNodeOutputMaterial")
    a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = attr; e = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(a.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], out.inputs[0]); return m
def lit(attr="Col"):
    m = bpy.data.materials.new("lit"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Col"; r = nt.nodes.new("ShaderNodeVertexColor"); r.layer_name = "Orm"; s = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(a.outputs[0], b.inputs["Base Color"]); nt.links.new(r.outputs[0], s.inputs[0]); nt.links.new(s.outputs[1], b.inputs["Roughness"]); nt.links.new(s.outputs[2], b.inputs["Metallic"])
    nt.links.new(a.outputs[0], b.inputs["Emission Color"]); mu = nt.nodes.new("ShaderNodeMath"); mu.operation = "MULTIPLY"; mu.inputs[1].default_value = 3; nt.links.new(s.outputs[0], mu.inputs[0]); nt.links.new(mu.outputs[0], b.inputs["Emission Strength"]); return m

def picture(o, out, views, size=(520, 640), key="#ffe2c0", rim="#ff8040", mid=(0, 2, 0), tall=9.5):
    """A quick look at the fine sculpt, lit like the game."""
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = 20; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = size
    sc.view_settings.view_transform = "Standard"; o.data.materials.clear(); o.data.materials.append(lit()); w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (*rgb("#2a3040"), 1); w.node_tree.nodes["Background"].inputs[1].default_value = .9
    def sun(d, c, e):
        l = bpy.data.lights.new("s", "SUN"); l.color = rgb(c); l.energy = e; l.angle = .2; x = bpy.data.objects.new("s", l); sc.collection.objects.link(x); x.rotation_mode = "QUATERNION"; x.rotation_quaternion = Vector(to_bl(d)).to_track_quat("Z", "Y")
    sun((-.5, .9, .8), key, 3.2); sun((.8, .5, -1), rim, 4); sun((-1, .2, -.8), rim, 2)
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = tall; co = bpy.data.objects.new("c", cam); sc.collection.objects.link(co); sc.camera = co
    for i, d in enumerate(views):
        d = Vector(to_bl(unit(d))); co.location = Vector(to_bl(mid)) + d * 30; co.rotation_mode = "QUATERNION"; co.rotation_quaternion = d.to_track_quat("Z", "Y")
        sc.render.filepath = f"{out}_{i}.png"; bpy.ops.render.render(write_still=True)

def finish(boss, out, size=1024, reach=.06):
    """Bakes the fine sculpt onto the light one and writes the game's file."""
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"
    hi, lo = boss.fine(), boss.light(); view = bpy.context.view_layer
    bpy.ops.object.select_all(action="DESELECT"); lo.select_set(True); view.objects.active = lo
    lo.data.uv_layers.new(name="UVMap"); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=.0, area_weight=.3); bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.pack_islands(margin=3 / size, rotate=True); bpy.ops.object.mode_set(mode="OBJECT")
    m = bpy.data.materials.new("boss"); m.use_nodes = True; nt = m.node_tree; bs = nt.nodes["Principled BSDF"]; lo.data.materials.append(m); im = {}
    def image(k, s, data): im[k] = bpy.data.images.new(k, s, s, alpha=False, float_buffer=False, is_data=data); n = nt.nodes.new("ShaderNodeTexImage"); n.image = im[k]; return n
    nodes = {"col": image("col", size, False), "nor": image("nor", size, True), "orm": image("orm", size // 2, True), "ao": image("ao", size, True)}
    hi.select_set(True)
    def bake(k, kind, samples, attr="Col"):
        hi.data.materials.clear(); hi.data.materials.append(shader(attr)); nt.nodes.active = nodes[k]; sc.cycles.samples = samples
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=reach, max_ray_distance=reach * 2.5, margin=6, normal_space="TANGENT")
    bake("col", "EMIT", 4); bake("orm", "EMIT", 1, "Orm"); bake("nor", "NORMAL", 2)
    sc.world = bpy.data.worlds.new("w"); sc.world.light_settings.distance = 1.3; bake("ao", "AO", 24)
    px = lambda i: np.array(i.pixels[:], F).reshape(-1, 4); c, a = px(im["col"]), px(im["ao"])[:, :1]
    # Where a ray met the inside of something, the surface would light from behind: flat there instead.
    q = px(im["nor"]); q[q[:, 2] < .56, :3] = (.5, .5, 1); im["nor"].pixels.foreach_set(q.ravel()); im["nor"].update()
    # Shade is laid in cool and coloured rather than grey, as paint would be.
    sh = .40 + .60 * np.clip(a, 0, 1) ** .85; c[:, :3] *= np.concatenate([sh ** 1.0, sh ** 1.12, sh ** 1.02], 1); im["col"].pixels.foreach_set(c.ravel()); im["col"].update()
    nm = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(nodes["nor"].outputs[0], nm.inputs["Color"]); nt.links.new(nm.outputs[0], bs.inputs["Normal"]); nt.links.new(nodes["col"].outputs[0], bs.inputs["Base Color"])
    sp = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(nodes["orm"].outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], bs.inputs["Roughness"]); nt.links.new(sp.outputs[2], bs.inputs["Metallic"])
    nt.nodes.remove(nodes["ao"]); bpy.data.objects.remove(hi)
    rig = boss.skeleton(); lo.parent = rig; md = lo.modifiers.new("rig", "ARMATURE"); md.object = rig
    bpy.ops.object.select_all(action="DESELECT"); print("LIGHT", boss.name, len(lo.data.polygons), "bones", len(boss.bones), flush=True)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_animations=False, export_skins=True, export_image_format="WEBP", export_image_quality=88, export_influence_nb=4, export_def_bones=False, export_rest_position_armature=True)
