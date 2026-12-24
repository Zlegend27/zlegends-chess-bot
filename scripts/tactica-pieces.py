"""Chess Tactica characters, modelled in Blender.

Run:  blender -b --factory-startup -P scripts/tactica-pieces.py -- out.glb
then  npx @gltf-transform/cli meshopt out.glb public/tactica/pieces.glb

Everything is written in the game's axes (front +Z, up +Y, base on y = 0) and
turned to Blender's on the way in; the glTF exporter turns it back. Each
object is one part that moves on its own, named "<kind>_<part>"; its origin is
the joint it turns about, which is where src/tactica/pieces/*.js puts it.
Materials are only names here: the game has the real ones (pieces/pawn.js).
Turned parts are lathed; the horse head, the hands and the brows are sculpted
as smooth blended volumes and turned into a light mesh."""
import sys, math
import bpy, bmesh
import numpy as np
import openvdb as vdb
from mathutils import Vector

OUT = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
SEG = 48
MATS = {}
def mat(name):
    if name not in MATS:
        MATS[name] = bpy.data.materials.new(name)
    return MATS[name]

to_bl = lambda v: (v[0], -v[2], v[1])

class Part:
    """Collects faces with materials and uvs, then becomes one object."""
    def __init__(self, name):
        self.name, self.v, self.f, self.fm, self.uv, self.n = name, [], [], [], [], []
        self.mats = []
    def slot(self, m):
        if m not in self.mats: self.mats.append(m)
        return self.mats.index(m)
    def add(self, verts, faces, uvs, m, normals=None):
        """uvs: one per face corner list, or one per vertex."""
        b = len(self.v); s = self.slot(m)
        self.v += [tuple(map(float, p)) for p in verts]
        self.n += [None] * len(verts) if normals is None else [tuple(map(float, n)) for n in normals]
        for i, f in enumerate(faces):
            self.f.append([b + k for k in f]); self.fm.append(s)
            self.uv.append([uvs[k] for k in f] if len(uvs) == len(verts) else uvs[i])
    def build(self):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([to_bl(p) for p in self.v], [], self.f)
        for m in self.mats: me.materials.append(mat(m))
        me.polygons.foreach_set("material_index", self.fm)
        me.polygons.foreach_set("use_smooth", [True] * len(self.f))
        l = me.uv_layers.new(name="UVMap")
        l.data.foreach_set("uv", [c for f in self.uv for uv in f for c in uv])
        me.update()
        vn = [me.vertices[i].normal.copy() if n is None else Vector(to_bl(n)) for i, n in enumerate(self.n)]
        me.normals_split_custom_set_from_vertices(vn)
        o = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(o)
        return o

# ---------- Turning ----------
def chaikin(p, n=2):
    for _ in range(n):
        o = [p[0]]
        for a, b in zip(p, p[1:]):
            o += [(.75*a[0]+.25*b[0], .75*a[1]+.25*b[1]), (.25*a[0]+.75*b[0], .25*a[1]+.75*b[1])]
        p = o + [p[-1]]
    return p
def simplify(p, slack=.0024):
    keep = {0, len(p) - 1}
    def go(a, b):
        A, B = np.array(p[a]), np.array(p[b]); d = B - A; L = np.hypot(*d) or 1
        w, at = slack, -1
        for i in range(a + 1, b):
            q = np.array(p[i]) - A; e = abs(q[0]*d[1] - q[1]*d[0]) / L
            if e > w: w, at = e, i
        if at >= 0: keep.add(at); go(a, at); go(at, b)
    go(0, len(p) - 1)
    return [p[i] for i in sorted(keep)]
def lathe(part, prof, m, seg=SEG, raw=False, wave=None, uvs=1.0, y0=0, grain=None):
    """prof: (radius, height) from bottom to top, outside to the right."""
    p = prof if raw else simplify(chaikin(prof))
    length = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(p, p[1:])])])
    vs, uv, fs = [], [], []
    for j in range(seg + 1):
        a = 2 * math.pi * j / seg
        for i, (r, y) in enumerate(p):
            rr, yy = (r, y) if wave is None else wave(a, r, y)
            vs.append((math.sin(a) * rr, yy + y0, math.cos(a) * rr))
            uv.append((j / seg, length[i] / 1.6 * uvs))
    k = len(p)
    # Exact outline normals, so the seam at the back never shows.
    nr = []
    for i in range(k):
        a, b = p[max(i-1, 0)], p[min(i+1, k-1)]
        d = np.array([b[1]-a[1], -(b[0]-a[0])]); nr.append(d / (np.hypot(*d) or 1))
    ns = None if wave else [(math.sin(2*math.pi*j/seg)*n[0], n[1], math.cos(2*math.pi*j/seg)*n[0]) for j in range(seg+1) for n in nr]
    for j in range(seg):
        for i in range(k - 1):
            a, b, c, d = j*k+i, (j+1)*k+i, (j+1)*k+i+1, j*k+i+1
            q = [a, b, c, d]
            if p[i][0] < 1e-6: q = [a, c, d]
            elif p[i+1][0] < 1e-6: q = [a, b, c]
            fs.append(q)
    part.add(vs, fs, uv, m, ns)
def ring(part, r, y, w, h, m, seg=40, n=5):
    """A half-round bead of width w (outwards) and height h, let into a groove."""
    prof = [(r + w * math.sin(math.pi * i / (n-1)) - .006, y - h * math.cos(math.pi * i / (n-1))) for i in range(n)]
    lathe(part, prof, m, seg=seg, raw=True)
def ball(part, c, r, m, seg=20, rows=10, s=(1, 1, 1)):
    vs, uv, fs, ns = [], [], [], []
    for j in range(seg + 1):
        for i in range(rows + 1):
            t, a = math.pi * i / rows, 2 * math.pi * j / seg
            d = np.array([math.sin(t)*math.sin(a), -math.cos(t), math.sin(t)*math.cos(a)])
            vs.append(d * r * np.array(s) + np.array(c)); n = d / np.array(s); ns.append(n / np.linalg.norm(n)); uv.append((j/seg, i/rows*.5))
    k = rows + 1
    for j in range(seg):
        for i in range(rows):
            a, b, c2, d = j*k+i, (j+1)*k+i, (j+1)*k+i+1, j*k+i+1
            fs.append([a, c2, d] if i == 0 else [a, b, c2] if i == rows-1 else [a, b, c2, d])
    part.add(vs, fs, uv, m, ns)

# ---------- Sculpting: distance fields ----------
def L(p): return np.sqrt((p * p).sum(-1))
def sph(p, c, r): return L(p - np.array(c)) - r
def ell(p, c, r):
    r = np.array(r); q = (p - np.array(c)); a = L(q / r); b = L(q / (r * r))
    return a * (a - 1) / np.maximum(b, 1e-6)
def cone(p, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float); d = b - a
    t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    return L(p - a - t[..., None] * d) - (ra + (rb - ra) * t)
def path(p, pts, rs, k=0):
    d = None
    for i in range(len(pts) - 1):
        e = cone(p, pts[i], pts[i+1], rs[i], rs[i+1]); d = e if d is None else (smin(d, e, k) if k else np.minimum(d, e))
    return d
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)

def sculpt(part, f, lo, hi, voxel, tris, m, uvf, tf=None):
    """Meshes f(points) = 0, thins it to about `tris` triangles, then lays the
    points back on the true surface with the surface's own normals."""
    lo, hi = np.array(lo), np.array(hi)
    n = np.ceil((hi - lo) / voxel).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * voxel for i in range(3)]
    d = f(np.stack(np.meshgrid(*ax, indexing="ij"), -1)).astype(np.float32) / voxel
    g = vdb.FloatGrid(4.0); g.copyFromArray(np.clip(d, -4, 4))
    pts, tri, quads = g.convertToPolygons(isovalue=0.0, adaptivity=0.0)
    faces = [list(map(int, q)) for q in quads] + [list(map(int, t)) for t in tri]
    me = bpy.data.meshes.new("tmp"); me.from_pydata((np.array(pts) * voxel + lo).tolist(), [], faces); me.update()
    o = bpy.data.objects.new("tmp", me); bpy.context.scene.collection.objects.link(o)
    count = sum(len(q) - 2 for q in faces)
    md = o.modifiers.new("d", "DECIMATE"); md.ratio = min(1, tris / count)
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m2 = ev.to_mesh()
    v = np.array([x.co[:] for x in m2.vertices]); fs = [list(p.vertices) for p in m2.polygons]
    ev.to_mesh_clear(); bpy.data.objects.remove(o)
    e = .0015
    def grad(v): return np.stack([f(v + e*np.eye(3)[i]) - f(v - e*np.eye(3)[i]) for i in range(3)], -1) / (2*e)
    for _ in range(3):
        gr = grad(v); v = v - np.clip(f(v), -voxel, voxel)[:, None] * gr / np.maximum((gr*gr).sum(-1), .25)[:, None]
    nn = grad(v); nn /= np.maximum(L(nn), 1e-6)[:, None]
    # Outward winding, whichever way the mesher wound it.
    s = 0
    for q in fs[:400]:
        s += np.sign(np.dot(np.cross(v[q[1]]-v[q[0]], v[q[2]]-v[q[0]]), nn[q[0]]))
    if s < 0: fs = [q[::-1] for q in fs]
    uv = [uvf(q) for q in v]
    if tf is not None: v = v @ tf.T; nn = nn @ tf.T
    part.add(v, fs, uv, m, nn)
    return v
def march(f, a, d, far=.6):
    """Where a ray from outside first meets the surface, coming in along -d."""
    d = np.array(d, float); d /= np.linalg.norm(d); t = far
    for _ in range(200):
        t -= max(1e-5, float(f((np.array(a) + d * t)[None])[0]) * .6)
    return np.array(a) + d * t, d

EYES = {}
def eyes(kind, f, spots, sink=.012):
    for s in (-1, 1):
        a, d = spots(s); p, d = march(f, a, d)
        EYES[(kind, s)] = (p - d * sink, d)
        e = bpy.data.objects.new(f"{kind}_eye{'R' if s < 0 else 'L'}", None); bpy.context.scene.collection.objects.link(e)
        e.location = to_bl(p - d * sink)
        # The way it looks, as a second marker.
        g = bpy.data.objects.new(f"{kind}_look{'R' if s < 0 else 'L'}", None); bpy.context.scene.collection.objects.link(g)
        g.location = to_bl(d)
BROW = {  # inner lift, outer lift, height above the eye, thickness: the character's temper
    "pawn": (.020, -.012, .086, .0095), "bishop": (.004, -.004, .092, .0085),
    "rook": (-.018, .004, .074, .0145), "queen": (-.004, .010, .096, .0075), "king": (-.012, .004, .092, .0175)}
def brows(part, kind, f, width=.056):
    inner, outer, up, th = BROW[kind]
    for s in (-1, 1):
        c, d = EYES[(kind, s)]
        right = np.cross([0, 1, 0], d); right /= np.linalg.norm(right); upv = np.cross(d, right)
        out = right if right[0] * s > 0 else -right
        ps = []
        for t in np.linspace(-1, 1, 5):
            lift = inner * max(0, -t) + outer * max(0, t) + .010 * (1 - t*t)
            q, _ = march(f, c + out * t * width + upv * (up + lift), d, .25); ps.append(q)
        rs = [th*.85, th, th, th*.8, th*.45]
        g = lambda p, ps=ps, rs=rs: path(p, ps, rs, .004)
        P = np.array(ps)
        sculpt(part, g, P.min(0) - .035, P.max(0) + .035, .004, 170, "brow", lambda q: (0, 0))

# ---------- Outlines ----------
FOOT = [(0, .03), (.47, .03), (.5, .045), (.507, .085), (.49, .112), (.452, .128), (.468, .15)]
def body(kind, rest, waist, collar, neck):
    """waist, collar: (radius, height) of the two team rings; neck: the ring under the head."""
    p = Part(kind + "_body"); lathe(p, FOOT + rest, "wood")
    ring(p, .455, .129, .021, .014, "trim")
    ring(p, waist[0], waist[1], .024, .021, "team"); ring(p, collar[0], collar[1], .026, .024, "team")
    if neck: ring(p, neck[0], neck[1], .010, .009, "trim", seg=40, n=5)
    lathe(p, [(0, 0), (.468, 0), (.478, .006), (.478, .03), (0, .034)], "felt", seg=40, raw=True)
    return p
B = {}
B["pawn"] = body("pawn", [(.486, .2), (.47, .27), (.41, .335), (.31, .375), (.255, .39), (.25, .405), (.255, .45), (.215, .47),
    (.172, .51), (.137, .59), (.115, .68), (.108, .74), (.108, .79), (.118, .835), (.16, .86), (.25, .872), (.266, .895), (.25, .918), (.13, .928), (.0, .935)],
    (.262, .423), (.112, .765), None)
B["knight"] = B_k = body("knight", [(.486, .2), (.47, .27), (.41, .335), (.31, .375), (.255, .39), (.25, .405), (.255, .45), (.215, .47),
    (.172, .51), (.137, .59), (.118, .68), (.112, .74), (.112, .79), (.125, .835), (.17, .86), (.255, .872), (.272, .895), (.255, .918), (.13, .928), (.0, .935)],
    (.262, .423), (.116, .765), None)
def tall(top, shaft):
    return [(.486, .21), (.472, .29), (.41, .355), (.31, .395), (.258, .41), (.252, .425), (.258, .47), (.22, .49), (.175, .54)] + shaft + top
B["bishop"] = body("bishop", tall([(.13, .87), (.21, .89), (.252, .905), (.262, .925), (.245, .948), (.17, .958), (.15, .972), (.2, .984), (.218, 1.002), (.2, 1.02), (.13, 1.03), (0, 1.045)],
    [(.143, .62), (.128, .7), (.122, .78), (.122, .83)]), (.264, .447), (.124, .8), (.158, .966))
B["rook"] = body("rook", tall([(.205, .885), (.235, .915), (.262, .94), (.262, .965), (.2, .98), (0, .99)],
    [(.212, .56), (.198, .65), (.188, .78), (.19, .85)]), (.264, .447), (.189, .83), None)
B["queen"] = body("queen", tall([(.13, .97), (.21, .988), (.262, 1.005), (.272, 1.025), (.255, 1.048), (.17, 1.058), (.15, 1.072), (.21, 1.084), (.228, 1.102), (.21, 1.12), (.13, 1.13), (0, 1.145)],
    [(.143, .66), (.128, .78), (.121, .87), (.121, .93)]), (.264, .447), (.124, .9), (.158, 1.066))
B["king"] = body("king", tall([(.137, 1.07), (.22, 1.088), (.272, 1.105), (.283, 1.125), (.265, 1.148), (.18, 1.158), (.155, 1.172), (.215, 1.184), (.234, 1.202), (.215, 1.22), (.13, 1.23), (0, 1.245)],
    [(.148, .68), (.133, .84), (.126, .95), (.126, 1.02)]), (.264, .447), (.129, .99), (.163, 1.166))

# ---------- Heads ----------
H = {k: Part(k + "_head") for k in B}
def turned_field(prof):
    """Distance-like field of a turned outline, for seating eyes and brows."""
    pr = np.array(simplify(chaikin(prof)))
    def f(p):
        r = np.hypot(p[..., 0], p[..., 2]); y = p[..., 1]
        R = np.interp(y, pr[:, 1], pr[:, 0], left=0, right=0)
        return (r - R) * .8
    return f
# Pawn: a slightly egg-shaped ball with cheeks, not a bare sphere.
pf = lambda p: smin(ell(p, (0, 0, 0), (.236, .24, .232)), ell(p, (0, -.075, .03), (.205, .15, .195)), .05)
wood_uv = lambda q: (q[0] * 1.1 + q[2] * .35, q[1] * .8)
sculpt(H["pawn"], pf, (-.28,)*3, (.28,)*3, .012, 1500, "wood", wood_uv)
spot = lambda th, y, up=.05: (lambda s: ((0, y, 0), (math.sin(s*th), up, math.cos(s*th))))
eyes("pawn", pf, spot(.36, .02)); brows(H["pawn"], "pawn", pf)

BISHOP = [(0, 0), (.1, 0), (.105, .03), (.13, .1), (.19, .2), (.228, .3), (.238, .38), (.23, .47), (.202, .56), (.158, .65), (.107, .73), (.054, .8), (.018, .84), (0, .845)]
lathe(H["bishop"], BISHOP, "wood")
ball(H["bishop"], (0, .885, 0), .06, "finial"); ring(H["bishop"], .045, .835, .014, .012, "trim", seg=24, n=5)
bf = turned_field(BISHOP); eyes("bishop", bf, spot(.36, .315, .02)); brows(H["bishop"], "bishop", bf)

# Rook: a battlemented turret on corbels, with a team band.
DRUM = [(0, 0), (.185, 0), (.225, .012), (.25, .035), (.262, .06), (.262, .185), (.27, .196), (.292, .208), (.296, .222), (.29, .24), (.212, .24), (.208, .21), (0, .205)]
lathe(H["rook"], simplify(chaikin(DRUM, 1), .001), "wood", raw=True)
def block(part, a, span, r0, r1, y0, y1, m, bev=.009, n=5):
    bm = bmesh.new(); rows = []
    for i in range(n + 1):
        t = a - span/2 + span * i / n
        rows.append([bm.verts.new((math.sin(t)*r, y, math.cos(t)*r)) for r, y in ((r0, y0), (r1, y0), (r1, y1), (r0, y1))])
    for A, C in zip(rows, rows[1:]):
        for i in range(4): bm.faces.new((A[i], C[i], C[(i+1) % 4], A[(i+1) % 4]))
    bm.faces.new(rows[0]); bm.faces.new(rows[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ed = [e for e in bm.edges if e.calc_face_angle(0) > .8]
    bmesh.ops.bevel(bm, geom=ed, offset=bev, segments=2, profile=.6, affect="EDGES")
    bm.normal_update(); bm.verts.index_update()
    # Weighted by face size, so the flats stay flat and the bevels round.
    ns = []
    for v in bm.verts:
        n0 = sum((f.normal * f.calc_area()**1.5 for f in v.link_faces), Vector()); ns.append(n0.normalized())
    part.add([v.co[:] for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], [(v.co.x*1.2+v.co.z*.5, v.co.y) for v in bm.verts], m, ns)
    bm.free()
for i in range(6): block(H["rook"], (i + .5) * math.pi / 3, .66, .208, .293, .225, .345, "wood")
ring(H["rook"], .258, .05, .014, .013, "trim", n=5)
rf = turned_field([(0, 0), (.25, .001), (.262, .06), (.262, .4), (0, .401)]); eyes("rook", rf, spot(.33, .098, 0)); brows(H["rook"], "rook", rf, .05)

# Queen: a coronet whose edge rises into eight flared points with pearls.
QUEEN = [(0, 0), (.1, 0), (.11, .04), (.14, .12), (.19, .22), (.217, .3), (.223, .355)]
def crown(part, base, n, r, lift, flare, thick, m):
    rows = [(0, 0), (.45, .3), (1, 1)]; seg = n * 8; vs, fs, uv = [], [], []
    tooth = lambda a: abs(math.cos(a * n / 2)) ** 1.5
    prof = lambda t, a: (r + flare * t * (.35 + .65*tooth(a)), base + lift[0]*t + lift[1]*t*tooth(a))
    T = [0, .5, 1]
    for j in range(seg + 1):
        a = 2*math.pi*j/seg
        outer = [prof(t, a) for t in T]; inner = [(q[0]-thick, q[1]) for q in outer[::-1]]
        for q in outer + inner: vs.append((math.sin(a)*q[0], q[1], math.cos(a)*q[0])); uv.append((j/seg, q[1]))
    k = 6
    for j in range(seg):
        for i in range(k - 1): fs.append([j*k+i, (j+1)*k+i, (j+1)*k+i+1, j*k+i+1])
    part.add(vs, fs, uv, m)
    return [(math.sin(2*math.pi*j/n), prof(1, 0), math.cos(2*math.pi*j/n)) for j in range(n)]
lathe(H["queen"], QUEEN + [(.215, .372), (.14, .385), (.12, .43), (.075, .475), (0, .49)], "wood")
for x, q, z in crown(H["queen"], .362, 8, .222, (.045, .085), .048, .016, "trim"):
    ball(H["queen"], (x*(q[0]-.006), q[1]+.008, z*(q[0]-.006)), .019, "finial", 10, 6)
ring(H["queen"], .221, .362, .018, .017, "team")
ball(H["queen"], (0, .53, 0), .062, "finial")
qf = turned_field(QUEEN + [(.25, .6), (0, .61)]); eyes("queen", qf, spot(.36, .195, .13)); brows(H["queen"], "queen", qf)
for s in (-1, 1):          # lashes at the outer corners
    c, d = EYES[("queen", s)]; out = np.cross([0, 1, 0], d); out = out / np.linalg.norm(out) * s
    for a, l in ((.35, .034), (.75, .03)):
        v = out * math.cos(a) + np.cross(d, out) * s * math.sin(a); p0 = c + v * .056 + d * .012; ps = [p0, p0 + v * l + np.array([0, .012, 0])]
        P = np.array(ps); sculpt(H["queen"], lambda p, ps=ps: cone(p, ps[0], ps[1], .0085, .003), P.min(0)-.02, P.max(0)+.02, .003, 60, "brow", lambda q: (0, 0))

# King: a heavier crown, closed with four ribs under a ball.
KING = [(0, 0), (.1, 0), (.115, .05), (.15, .15), (.2, .26), (.23, .34), (.238, .385)]
lathe(H["king"], KING + [(.236, .4), (.19, .415), (.175, .47), (.12, .535), (.05, .565), (0, .57)], "wood")
tips = crown(H["king"], .392, 8, .238, (.05, .055), .055, .02, "trim")
for x, q, z in tips: ball(H["king"], (x*(q[0]-.008), q[1]+.008, z*(q[0]-.008)), .021, "trim", 10, 6)
ring(H["king"], .236, .392, .024, .021, "team")
for i in range(4):
    a = math.pi/4 + i*math.pi/2; ps = [(math.sin(a)*r, y, math.cos(a)*r) for r, y in ((.225, .42), (.215, .51), (.15, .585), (.03, .615))]
    P = np.array(ps); sculpt(H["king"], lambda p, ps=ps: path(p, ps, [.015, .017, .017, .015], .02), P.min(0)-.04, P.max(0)+.04, .008, 150, "trim", lambda q: (0, 0))
ball(H["king"], (0, .685, 0), .074, "finial"); ring(H["king"], .04, .612, .018, .014, "trim", seg=24, n=5)
kf = turned_field(KING + [(.27, .6), (0, .61)]); eyes("king", kf, spot(.35, .215, .13)); brows(H["king"], "king", kf, .06)

# Knight: a carved horse's head.
MANE = np.array([(.045, .635), (-.035, .645), (-.115, .6), (-.175, .52), (-.21, .42), (-.225, .31), (-.22, .2), (-.2, .09), (-.17, -.01)])
fine = np.linspace(0, 8, 90); MF = np.stack([np.interp(fine, range(9), MANE[:, i]) for i in (0, 1)], -1)
for _ in range(6): MF[1:-1] = (MF[:-2] + 2*MF[1:-1] + MF[2:]) / 4
def horse(p, eye=True):
    X = p.copy(); X[..., 0] = np.abs(X[..., 0])
    d = path(p, [(0, -.04, -.03), (0, .15, -.07), (0, .33, -.075), (0, .47, -.03)], [.165, .135, .118, .112], .03)
    d = smin(d, ell(p, (0, .5, .035), (.108, .118, .145)), .04)
    d = smin(d, ell(X, (.05, .415, .075), (.066, .112, .108)), .022)                 # cheeks
    d = smin(d, cone(p, (0, .505, .12), (0, .345, .315), .078, .056), .035)             # bridge of the nose
    d = smin(d, ell(p, (0, .312, .345), (.066, .06, .066)), .03)                      # muzzle
    d = smin(d, ell(X, (.034, .33, .366), (.034, .032, .034)), .016)                   # nostril swell
    d = smin(d, cone(p, (0, .35, .14), (0, .262, .305), .062, .034), .02)               # lower jaw
    d = smin(d, cone(X, (.066, .47, .17), (.046, .365, .3), .012, .008), .03)           # cheekbone ridge
    d = smin(d, cone(X, (.075, .555, .135), (.112, .53, .06), .022, .018), .025)        # brow bone
    d = smax(d, -ell(X, (.112, .49, .135), (.03, .036, .042)), .02)                    # eye hollow
    d = smax(d, -ell(X, (.047, .338, .402), (.013, .018, .016)), .008)                 # nostril
    d = smax(d, -path(X, [(0, .283, .415), (.045, .284, .385), (.07, .297, .31), (.062, .315, .25)], [.007, .007, .0065, .003]), .006)  # mouth
    # Ears: leaf shaped, scooped at the front.
    ear = path(X, [(.058, .585, -.015), (.082, .665, -.02), (.094, .755, -.012)], [.034, .035, .006], .01)
    ear = smax(ear, -path(X, [(.064, .62, .028), (.085, .68, .02), (.094, .735, .008)], [.018, .021, .004]), .008)
    d = smin(d, ear, .014)
    # Mane: a crest following the neck, cut into locks that sweep back.
    q = np.stack([p[..., 2], p[..., 1]], -1).reshape(-1, 2)
    best = np.full(len(q), 9.0); at = np.zeros(len(q))
    for i, c in enumerate(MF):
        e = np.hypot(q[:, 0]-c[0], q[:, 1]-c[1]); w = e < best; best[w] = e[w]; at[w] = i
    # Between samples, so the locks are smooth.
    i0 = np.clip(at.astype(int), 0, len(MF)-2); a = MF[i0]; b = MF[i0+1]; ab = b - a
    t = np.clip(((q-a)*ab).sum(-1) / np.maximum((ab*ab).sum(-1), 1e-9), -1, 1); s = (i0 + t).reshape(p.shape[:-1]); best = best.reshape(p.shape[:-1])
    ph = (s/90*11 + np.abs(p[..., 0])*7) % 1
    lock = np.abs(ph - .5) * 2
    crest = (np.sqrt((p[..., 0]/.95)**2 + (best*.82)**2) - (.058 - .017*lock**3)) * .8
    d = smin(d, crest, .006)
    # Forelock between the ears.
    d = smin(d, path(X, [(.0, .64, .03), (.012, .615, .1), (.008, .565, .148)], [.03, .024, .006], .01), .005)
    return smax(d, -(p[..., 1] + .02), .004)
sculpt(H["knight"], horse, (-.2, -.05, -.32), (.2, .8, .46), .0055, 4600, "wood", lambda q: (q[2]*1.3 + q[0]*.7, q[1]*1.3))
eyes("knight", horse, lambda s: ((s*.03, .488, .095), (s*.86, .06, .5)), .017)

# ---------- Arms and hands ----------
ARMS = {"pawn": (.17, .18), "knight": (.17, .18), "bishop": None, "rook": (.2, .21), "queen": (.21, .22), "king": (.22, .23)}
ARMS["bishop"] = (.2, .21)
for kind, (up, fo) in ARMS.items():
    p = Part(kind + "_upper"); ball(p, (0, 0, 0), .036, "joint", 14, 8)
    lathe(p, simplify(chaikin([(0, -up+.018), (.02, -up+.018), (.026, -up+.03), (.0285, -up*.62), (.034, -up*.38), (.031, -.04), (.024, -.022), (0, -.022)]), .0009), "wood", seg=14, raw=True)
    P1 = p; p = Part(kind + "_fore"); ball(p, (0, 0, 0), .028, "joint", 12, 6)
    lathe(p, simplify(chaikin([(0, -fo+.022), (.019, -fo+.022), (.022, -fo+.045), (.027, -fo*.6), (.032, -fo*.36), (.027, -.03), (.021, -.016), (0, -.016)]), .0009), "wood", seg=14, raw=True)
    ring(p, .024, -fo+.05, .011, .012, "team", seg=14, n=4)
    B[kind + "u"], B[kind + "f"] = P1, p

def fist(point=False):
    """Closed round the A axis (x here), the wrist toward +y, knuckles toward +z."""
    def f(p):
        d = smin(ell(p, (0, .014, .002), (.047, .026, .036)), cone(p, (0, .02, 0), (0, .062, 0), .027, .021), .02)
        for i in range(4):
            x = (i - 1.5) * .0215; r = (.0128, .0136, .0134, .0118)[i]
            if point and i == 3: continue
            d = smin(d, path(p, [(x, .014, .035), (x*1.02, -.021, .034), (x*1.0, -.036, .004), (x*.95, -.021, -.024)], [r, r*1.03, r, r*.9], .003), .0045)
        if point:
            d = smin(d, path(p, [(.031, .012, .028), (.031, -.04, .026), (.03, -.082, .016), (.029, -.118, .012)], [.0142, .0135, .0125, .0105], .003), .007)
        return smin(d, path(p, [(.03, .026, -.02), (.04, -.002, -.036), (.022, -.03, -.036), (.004, -.034, -.034)], [.015, .0142, .013, .0115], .004), .006)
    return f
unit = lambda v: np.array(v, float) / np.linalg.norm(v)
def hand(name, axis, side, point=False, hint=(0, 1, 0)):
    a = unit(axis); w = np.array(hint, float); w = unit(w - a * (w @ a)); k = np.cross(a, w)
    tf = np.stack([a, w, k], 1)          # columns: where x, y, z go
    p = Part(name); f = fist(point)
    g = (lambda q: f(q * np.array([1, 1, -1]))) if side == "L" else f
    # A left hand is the right one mirrored front to back.
    sculpt(p, g, (-.075, -.15, -.07), (.075, .085, .07), .0032, 800, "wood", lambda q: (q[0]*2, q[1]*2), tf * 1.12)
    B[name] = p
hand("pawn_handR", (-.744, -.52, .419), "R"); hand("pawn_handL", (.8, 0, .6), "L")
hand("bishop_handR", (-.838, -.343, -.425), "R"); hand("bishop_handL", (.6, -.2, -.77), "L")
hand("rook_handR", (-.195, .978, .066), "R", hint=(.8, .3, .6)); hand("rook_handL", (1, 0, .1), "L")
hand("queen_handR", (-.393, -.124, .911), "R"); hand("queen_handL", (1, 0, .1), "L")
hand("king_handR", (1, 0, 0), "R", True); hand("king_handL", (1, 0, .1), "L")

objs = [p.build() for p in list(B.values()) + list(H.values())]

# Bishop's mitre: the slit is really cut out of the wood.
mitre = bpy.data.objects["bishop_head"]
bpy.ops.mesh.primitive_cube_add(size=1); cut = bpy.context.object
nrm = Vector(to_bl((-.62, 1, 0))).normalized()
cut.scale = (.5, .7, .034); cut.rotation_mode = "QUATERNION"; cut.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(nrm)
# The cut stops short of the left side, so the tip stays joined on.
along = Vector(to_bl((1, .62, 0))).normalized(); cut.location = Vector(to_bl((0, .575, 0))) + along * -.215
cut.data.materials.append(mat("groove")); mitre.data.materials.append(mat("groove"))
bo = mitre.modifiers.new("cut", "BOOLEAN"); bo.object = cut; bo.operation = "DIFFERENCE"; bo.solver = "EXACT"; bo.material_mode = "TRANSFER"
bpy.context.view_layer.update()
nm = bpy.data.meshes.new_from_object(mitre.evaluated_get(bpy.context.evaluated_depsgraph_get()))
mitre.modifiers.clear(); mitre.data = nm; bpy.data.objects.remove(cut)
slot = [m.name for m in nm.materials].index("groove")
for f in nm.polygons:
    if f.material_index == slot: f.use_smooth = False

# ---------- Soft contact shade, painted into the points ----------
HEAD_Y = dict(pawn=1.14, knight=.92, bishop=1.03, rook=.97, queen=1.13, king=1.23)
sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 96
sc.world = bpy.data.worlds.new("w"); sc.world.light_settings.distance = .28
for o in objs:
    o.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT"); o.data.color_attributes.active_color_index = 0
    kind, part = o.name.split("_")
    if part == "head": o.location = (0, 0, HEAD_Y[kind])
def bake(group):
    for o in objs: o.hide_render = o not in group
    bpy.ops.object.select_all(action="DESELECT")
    for o in group:
        o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type="AO", target="VERTEX_COLORS"); o.select_set(False)
for k in HEAD_Y: bake([o for o in objs if o.name in (k + "_body", k + "_head")])
for o in objs:
    if o.name.split("_")[1] not in ("body", "head"): bake([o])
for o in objs:
    o.location = (0, 0, 0)
    c = o.data.color_attributes[0].data; a = np.zeros(len(c)*4); c.foreach_get("color", a); a = a.reshape(-1, 4)
    v = .42 + .58 * np.clip(a[:, :1], 0, 1) ** .9; a[:, :3] = v; a[:, 3] = 1; c.foreach_set("color", a.ravel())
    o.data.calc_loop_triangles(); print("TRIS", o.name, len(o.data.loop_triangles))
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_materials="EXPORT", export_vertex_color="ACTIVE",
    export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_animations=False, export_normals=True, export_texcoords=True)
