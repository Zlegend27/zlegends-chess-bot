"""What the Chess Tactica characters hold, modelled in Blender.

Run:  blender -b --factory-startup -P scripts/tactica-weapons.py -- out.glb
then  npx @gltf-transform/cli meshopt out.glb public/tactica/weapons.glb

Written in the game's axes, like tactica-pieces.py. Each object is one thing
held, named "<kind>_<part>", in the space its builder in src/tactica/pieces/
gives it: weapons run along +Y with the fist at the origin, so the attacks
play as they always have. Materials are only names; pieces/carved.js has the
real ones, in each side's colours. Kept light: there can be sixteen pawns."""
import sys, os, math
import bpy, bmesh
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tactica_shapes import Part, lathe, ring, ball

OUT = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
unit = lambda v: np.array(v, float) / (np.linalg.norm(v) or 1)

def turned_to(part, axis, at, fn):
    """Runs fn, then turns what it added so its +Y points along `axis`, at `at`."""
    b = len(part.v); fn()
    y = unit(axis); h = np.array([0, 0, 1.0]) if abs(y[2]) < .9 else np.array([0, 1.0, 0])
    x = unit(np.cross(y, h)); z = np.cross(x, y); M = np.stack([x, y, z], 1)
    part.v[b:] = [tuple(M @ np.array(p) + np.array(at)) for p in part.v[b:]]
    part.n[b:] = [None if n is None else tuple(M @ np.array(n)) for n in part.n[b:]]

def facet(part, rows, m):
    """A strip two points wide, its normals its own, so its long edges stay crisp."""
    rows = [np.array(r, float) for r in rows]; ns = []
    for i in range(len(rows)):
        a, b = rows[max(i - 1, 0)], rows[min(i + 1, len(rows) - 1)]
        n = np.cross(b.mean(0) - a.mean(0), rows[i][1] - rows[i][0])
        if np.linalg.norm(n) < 1e-9: n = np.cross(b.mean(0) - a.mean(0), a[1] - a[0]) if np.linalg.norm(a[1] - a[0]) > 1e-9 else np.cross(b.mean(0) - a.mean(0), b[1] - b[0])
        ns.append(unit(n))
    vs = [p for r in rows for p in r]
    part.add(vs, [[2*i, 2*i+2, 2*i+3, 2*i+1] for i in range(len(rows) - 1)], [(0, 0)] * len(vs), m, [n for n in ns for _ in (0, 1)])

def blade(part, ys, section, mats):
    """section(y) gives the outline at that height, (x, z) points going round
    clockwise seen from the tip; one strip of `mats` to each side."""
    S = [[(x, y, z) for x, z in section(i, y)] for i, y in enumerate(ys)]; k = len(S[0])
    for j in range(k): facet(part, [(s[j], s[(j + 1) % k]) for s in S], mats[j])

def tube(part, pts, radii, m, seg=8, squash=1.0):
    P = [np.array(p, float) for p in pts]; vs, ns, fs = [], [], []
    up = np.array([0, 0, 1.0])
    for i, p in enumerate(P):
        t = unit(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]); u = unit(np.cross(t, up)); w = np.cross(u, t)
        for j in range(seg):
            a = 2 * math.pi * j / seg; d = u * math.cos(a) + w * math.sin(a) * squash
            vs.append(p + d * radii[i]); ns.append(unit(u * math.cos(a) + w * math.sin(a) / squash))
    for i in range(len(P) - 1):
        for j in range(seg): fs.append([i*seg+j, i*seg+(j+1) % seg, (i+1)*seg+(j+1) % seg, (i+1)*seg+j])
    b = len(vs); vs += [P[0], P[-1]]; ns += [unit(P[0] - P[1]), unit(P[-1] - P[-2])]; e = (len(P) - 1) * seg
    for j in range(seg): fs += [[b, (j+1) % seg, j], [b+1, e+j, e+(j+1) % seg]]
    part.add(vs, fs, [(0, 0)] * len(vs), m, ns)

def plate(part, outline, y0, y1, bevel, m, face):
    """A flat plate cut to `outline` ((x, z) points), its edge bevelled in `m`."""
    o = np.array(outline, float); inner = o * (1 - bevel / np.linalg.norm(o, axis=1, keepdims=True)); k = len(o)
    levels = [(inner, y0), (o, y0 + bevel), (o, y1 - bevel), (inner, y1)]
    for (a, ya), (b, yb) in zip(levels, levels[1:]):
        vs, ns = [], []
        for j in range(k):
            out = unit(o[(j+1) % k] - o[j-1])
            n = unit((-out[1], 0 if ya > y0 and yb < y1 else (-.8 if yb <= y0 + bevel else .8), out[0]))
            if n[0] * o[j][0] + n[2] * o[j][1] < 0: n = n * np.array([-1, 1, -1])
            vs += [(a[j][0], ya, a[j][1]), (b[j][0], yb, b[j][1])]; ns += [n, n]
        part.add(vs, [[2*j, 2*((j+1) % k), 2*((j+1) % k)+1, 2*j+1] for j in range(k)], [(0, 0)] * len(vs), m, ns)
    for y, s in ((y0, -1), (y1, 1)):
        vs = [(0, y, 0)] + [(p[0], y, p[1]) for p in inner]
        part.add(vs, [[0, 1 + j, 1 + (j+1) % k] for j in range(k)], [(0, 0)] * len(vs), face, [(0, s, 0)] * len(vs))

W = {}
def wrapped(part, r, y0, y1, turns, m, depth=.0022, seg=12):
    """A grip with leather or silk wound round it."""
    pr = [(0, y0)]
    for i in range(turns):
        a, b = y0 + (y1 - y0) * i / turns, y0 + (y1 - y0) * (i + 1) / turns
        pr += [(r, a + (b-a)*.08), (r + depth, (a+b)/2), (r, b - (b-a)*.08)]
    lathe(part, pr + [(0, y1)], m, seg=seg, raw=True)

# ---------- Pawn: a broad short sword and a domed shield ----------
p = W["sword"] = Part("pawn_sword")
wrapped(p, .0155, -.058, .058, 5, "leather")
ys = [.078, .12, .19, .27, .335, .385, .425, .452]
wide = [.0235, .0225, .024, .0285, .0295, .0235, .0125, .0004]
def sword(i, y):
    w = wide[i]; f = w * .42; t = .0062 * min(1, w / .02 + .1)
    return [(w, 0), (f, -t), (-f, -t), (-w, 0), (-f, t), (f, t)]
blade(p, ys, sword, ["edge", "steel", "edge", "edge", "steel", "edge"])
# The guard sweeps up at its ends.
tube(p, [(x, .064 + 9 * x * x * .33, 0) for x in np.linspace(-.082, .082, 7)], [.0085, .0098, .0108, .0125, .0108, .0098, .0085], "trim", 8, .85)
for s in (-1, 1): ball(p, (s*.085, .087, 0), .0135, "trim", 10, 6)
ball(p, (0, .068, 0), .0165, "team", 10, 6, (1, .8, 1.05))
ball(p, (0, -.074, 0), .0225, "trim", 12, 7, (1, .85, 1))

p = W["shield"] = Part("pawn_shield")
def bez(a, b, c, d, n): return [tuple((1-t)**3*np.array(a) + 3*(1-t)**2*t*np.array(b) + 3*(1-t)*t*t*np.array(c) + t**3*np.array(d)) for t in np.linspace(0, 1, n, endpoint=False)]
hw = .152
right = bez((0, .2), (hw*.6, .197), (hw*.97, .165), (hw, .1), 7) + bez((hw, .1), (hw, -.05), (hw*.6, -.17), (0, -.24), 9)
R = np.array(right + [(0, -.24)])
top = lambda x: np.interp(abs(x), R[:8, 0], R[:8, 1])
low = lambda x: np.interp(abs(x), R[7:, 0][::-1], R[7:, 1][::-1])
dome = lambda x, y: .016 + .034 * max(0, 1 - (x/hw)**2 - ((y + .02)/.235)**2 * .8)
planks = np.linspace(-hw*.99, hw*.99, 6)
for i, (a, b) in enumerate(zip(planks, planks[1:])):
    cols = [a, a + .0035, (a+b)/2, b - .0035, b]; dip = [-.007, 0, .0012, 0, -.007]
    vs, fs = [], []
    for x, dz in zip(cols, dip):
        y0, y1 = low(x), top(x)
        for y in np.linspace(y0, y1, 6): vs.append((x, y, dome(x, y) + dz))
    for c in range(4):
        for r in range(5): fs.append([c*6+r, (c+1)*6+r, (c+1)*6+r+1, c*6+r+1])
    p.add(vs, fs, [(0, 0)] * len(vs), "plank" if i % 2 else "plank2")
L = [(-x, y) for x, y in right[1:][::-1]]
outline = right + [(0, -.24)] + L
# The back, seen when he is turned away.
vs = [(0, -.02, .006)] + [(x, y, .006) for x, y in outline]; n = len(outline)
p.add(vs, [[0, 1 + i, 1 + (i+1) % n] for i in range(n)], [(0, 0)] * len(vs), "plank2", [(0, 0, -1)] * len(vs))
rim = outline + [outline[0]]; tube(p, [(x, y, .014) for x, y in rim], [.0135] * len(rim), "trim", 6, 1.1)
def boss():
    lathe(p, [(.06, -.012), (.064, .004), (.057, .012), (.046, .013)], "team", seg=18, raw=True)
    lathe(p, [(.047, .004), (.046, .014), (.036, .028), (.019, .037), (0, .04)], "trim", seg=16, raw=True)
turned_to(p, (0, 0, 1), (0, -.005, dome(0, 0)), boss)
for x, y in ((-.098, .118), (.098, .118), (0, -.165), (0, .15)): ball(p, (x, y, dome(x, y) + .001), .0095, "trim", 8, 4, (1, 1, .7))

# ---------- Knight: a mace head for each fist ----------
p = W["gauntlet"] = Part("knight_gauntlet")
BIG, CUFF, LIFT = 1.6, 1.28, .018     # the fist and its ball are oversized, on a cuff that still fits the arm
lathe(p, [(.034, .008), (.037, .03), (.041, .06), (.05, .09), (.0525, .094), (.05, .098), (.044, .092), (.036, .06)], "steel", seg=16, raw=True)
ring(p, .0495, .091, .011, .009, "trim", seg=16, n=5); ring(p, .0385, .045, .009, .011, "team", seg=16, n=5)
p.v = [(x * CUFF, y * CUFF + LIFT, z * CUFF) for x, y, z in p.v]
fist = len(p.v)
ball(p, (0, 0, 0), .05, "steel", 14, 8, (1.05, .92, 1.1))
C, r = np.array([0, -.1, 0]), .074
ball(p, C, r, "iron", 18, 10)
g = (1 + 5 ** .5) / 2
dirs = [unit(d) for d in ((0, 1, g), (0, 1, -g), (0, -1, g), (0, -1, -g), (1, g, 0), (-1, g, 0), (1, -g, 0), (-1, -g, 0), (g, 0, 1), (g, 0, -1), (-g, 0, 1), (-g, 0, -1))]
# Turned so one spike points straight out from the knuckles.
a0 = dirs[6]; ang = math.atan2(a0[0], -a0[1]); c, s = math.cos(ang), math.sin(ang)
for d in dirs:
    d = np.array([d[0]*c + d[1]*s, -d[0]*s + d[1]*c, d[2]])
    if d[1] > .75: continue
    def spike():
        lathe(p, [(.031, -.008), (.033, .006), (.026, .012)], "trim", seg=8, raw=True)
        lathe(p, [(.0255, .008), (.0135, .045), (0, .082)], "edge", seg=6, raw=True)
    turned_to(p, d, C + d * (r - .004), spike)
p.v[fist:] = [(x * BIG, y * BIG, z * BIG) for x, y, z in p.v[fist:]]

# ---------- Bishop: a long curved blade ----------
p = W["katana"] = Part("bishop_katana")
wrapped(p, .0205, -.2, .044, 7, "team", .0025, 12)
for i in range(6):     # ivory diamonds between the windings
    y = -.2 + .244 * (i + 1) / 7
    for z in (-1, 1):
        q = [(0, y - .013, z*.0225), (.0095, y, z*.0225), (0, y + .013, z*.0225), (-.0095, y, z*.0225)]
        p.add(q, [[0, 1, 2, 3] if z > 0 else [3, 2, 1, 0]], [(0, 0)] * 4, "ivory", [(0, 0, z)] * 4)
lathe(p, [(0, -.222), (.019, -.219), (.0245, -.208), (.024, -.194), (0, -.192)], "trim", seg=12, raw=True)
plate(p, [((.05 + .005 * math.cos(4*a)) * math.cos(a), (.05 + .005 * math.cos(4*a)) * math.sin(a) * .9) for a in np.linspace(0, 2*math.pi, 32, endpoint=False)], .043, .058, .0065, "trim", "iron")
lathe(p, [(0, .056), (.026, .056), (.025, .082), (0, .084)], "trim", seg=10, raw=True, wave=lambda a, r, y: (r * (.55 + .45 * abs(math.sin(a))), y))
LEN = .81; ts = [0, .12, .25, .38, .5, .62, .74, .84, .91, .96, 1]
TIP = {8: (.72, .85), 9: (.42, .6), 10: (.02, .05)}     # how much width and thickness is left
def katana(i, y):
    t = ts[i]; w = .052 - .01 * t; back = -.055 * t * t - w/2; kw, kz = TIP.get(i, (1, 1))
    e = back + w * kw; m = (back + e) / 2; z = .0052 * kz
    return [(e, 0), (m, -z), (back, -z*.7), (back, z*.7), (m, z)]
blade(p, [.074 + LEN * t for t in ts], katana, ["edge", "steel", "steel", "steel", "edge"])

# ---------- Rook: a winged spear ----------
p = W["spear"] = Part("rook_spear")
lathe(p, [(0, -.56), (.0185, -.56), (.0185, -.42), (.023, -.41), (.023, -.395), (.018, -.385), (.0175, -.1), (.0175, .1), (.017, .5), (.022, .51), (.022, .525), (.0165, .535), (.016, .74), (0, .74)], "shaft", seg=12, raw=True)
wrapped(p, .019, -.075, .075, 6, "leather", .002, 12)
lathe(p, [(0, -.625), (.009, -.612), (.022, -.572), (.0245, -.555), (.021, -.54), (0, -.54)], "trim", seg=12, raw=True)
lathe(p, [(0, .705), (.021, .705), (.027, .716), (.0225, .73), (.019, .78), (.024, .79), (.017, .805), (0, .81)], "trim", seg=12, raw=True)
for s in (-1, 1): tube(p, [(s*.012, .745, 0), (s*.045, .748, 0), (s*.07, .768, 0), (s*.078, .8, 0)], [.0105, .01, .0085, .002], "trim", 6)
lathe(p, [(.015, .712), (.027, .695), (.034, .66), (.041, .612), (.028, .616), (.012, .64)][::-1], "team", seg=24, raw=True, wave=lambda a, r, y: (r * (1 + .16 * math.cos(8*a)), y - (.008 * math.cos(8*a) if y < .65 else 0)))
ys = [.795, .815, .845, .875, .905, .94, .975, 1.01]; wide = [.013, .028, .047, .0535, .049, .036, .019, .0004]
blade(p, ys, lambda i, y: [(wide[i], 0), (0, -.0135 * min(1, wide[i]/.02 + .15)), (-wide[i], 0), (0, .0135 * min(1, wide[i]/.02 + .15))], ["edge", "steel", "edge", "steel"])

# ---------- Queen: a staff whose claws hold her light ----------
p = W["staff"] = Part("queen_staff")
lathe(p, [(0, -.63), (.0185, -.63), (.0185, -.5), (.0235, -.488), (.0235, -.47), (.018, -.46), (.0165, 0), (.016, .28), (.021, .29), (.021, .306), (.0155, .316), (.0155, .6), (0, .6)], "shaft", seg=12, raw=True)
lathe(p, [(0, -.69), (.012, -.675), (.022, -.64), (.0245, -.622), (.02, -.61), (0, -.61)], "trim", seg=12, raw=True)
ring(p, .016, .2, .009, .009, "trim", seg=14, n=5); ring(p, .016, .56, .011, .013, "team", seg=14, n=5)
lathe(p, [(0, .575), (.017, .575), (.021, .59), (.019, .605), (.034, .628), (.047, .652), (.044, .66), (.02, .655), (0, .655)], "trim", seg=14, raw=True)
for i in range(4):
    a = math.pi/4 + i * math.pi/2; d = np.array([math.sin(a), 0, math.cos(a)])
    tube(p, [d*q + np.array([0, y, 0]) for q, y in ((.034, .642), (.066, .668), (.077, .71), (.071, .755), (.052, .792), (.036, .812))], [.0095, .0095, .0088, .0078, .006, .001], "trim", 6)
    ball(p, d*.08 + np.array([0, .7, 0]), .0105, "team", 8, 4)

objs = [p.build() for p in W.values()]
# Every strip faces out, whichever way it was wound.
for o in objs:
    me = o.data; keep = [Vector(n.vector) for n in me.corner_normals]
    flip = [f.index for f in me.polygons if f.normal.dot(sum((keep[i] for i in f.loop_indices), Vector())) < 0]
    if flip:
        want = [Vector((0, 0, 1))] * len(me.vertices)
        for l in me.loops: want[l.vertex_index] = keep[l.index]
        bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
        bmesh.ops.reverse_faces(bm, faces=[bm.faces[i] for i in flip]); bm.to_mesh(me); bm.free()
        me.normals_split_custom_set_from_vertices(want)

# ---------- Soft contact shade, painted into the points ----------
sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 64
sc.world = bpy.data.worlds.new("w"); sc.world.light_settings.distance = .1
for o in objs:
    o.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT"); o.data.color_attributes.active_color_index = 0
for o in objs:
    for q in objs: q.hide_render = q is not o
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    c = o.data.color_attributes[0].data; a = np.zeros(len(c)*4); c.foreach_get("color", a); a = a.reshape(-1, 4)
    a[:, :3] = .45 + .55 * np.clip(a[:, :1], 0, 1) ** .8; a[:, 3] = 1; c.foreach_set("color", a.ravel())
    o.data.calc_loop_triangles(); print("TRIS", o.name, len(o.data.loop_triangles))
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_materials="EXPORT", export_vertex_color="ACTIVE",
    export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_animations=False, export_normals=True, export_texcoords=True)
