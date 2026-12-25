"""Turned shapes and mesh parts shared by the Chess Tactica models:
tactica-pieces.py (the characters) and tactica-weapons.py (what they hold)."""
import math
import bpy
import numpy as np
from mathutils import Vector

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
