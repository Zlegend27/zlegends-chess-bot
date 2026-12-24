"""The last boss: a four-armed demon in black iron. Greatsword, axe, spear, and a hand of lightning."""
from kit import *
from face import *
LOOK = dict(mid=(0, 4.4, 0), tall=11, size=(900, 860), rim="#b070ff", key="#ffd8d0")

def build(b):
    b.bone("root", (0, 0, 0), (0, 1, 0)); b.bone("hips", (0, 2.65, 0), (0, 3.1, 0), "root", .7); b.bone("spine", (0, 3.1, 0), (0, 4.1, .05), "hips", .75); b.bone("chest", (0, 4.1, .05), (0, 5.25, 0), "spine", .95); b.bone("neck", (0, 5.25, .05), (0, 5.75, .3), "chest", .4)
    b.bone("head", (0, 5.8, .32), (0, 6.6, .5), "neck", .5); b.bone("jaw", (0, 5.82, .42), (0, 5.42, 1.05), "head", .2)
    S1, E1, W1 = (1.62, 5.0, 0), (2.62, 4.05, -.05), (3.12, 3.05, .85); S2, E2, W2 = (1.02, 3.95, .2), (1.92, 3.05, .35), (2.25, 2.35, 1.30)
    b.pair("upper", S1, E1, "chest", .42); b.pair("fore", E1, W1, "upper*", .36); b.pair("hand", W1, (3.32, 2.68, 1.2), "fore*", .3); b.pair("lupper", S2, E2, "spine", .32); b.pair("lfore", E2, W2, "lupper*", .28); b.pair("lhand", W2, (2.38, 2.05, 1.65), "lfore*", .25)
    b.pair("thigh", (.6, 2.6, 0), (.78, 1.45, .2), "hips", .5); b.pair("shin", (.78, 1.45, .2), (.82, .3, -.05), "thigh*", .4)
    b.bone("tab0", (0, 2.6, .6), (0, 1.75, .85), "hips", .3); b.bone("tab1", (0, 1.75, .85), (0, .75, .9), "tab0", .3)
    skinc = lambda p, n, h, c: skin(p, n, h, c)
    def skin(p, n, h, c):
        a = fbm(p * 1.3, 3, 2); col = mix(flat(p, "#8e1422"), flat(p, "#d63a2c"), ramp(a + .6 * n[:, 1], -.5, .8)); col = mix(col, flat(p, "#ff8a5c"), ramp(c, .35, 1.5) * .6); col = mix(col, flat(p, "#3a0616"), ramp(-c, .12, .8) * .8); return col, (None, np.full(len(p), .46), None)
    skin_d = lambda p, n: .018 * fbm(p * 5, 3) - .010 * ramp(-np.abs(noise(p * A(2.2, 1.2, 2.2), 6)), -.08, 0)
    # Iron: hammered plate, worn bright at the edges, embers in its cracks.
    def cracks(p, s=1.05): w = p + .22 * np.stack([noise(p * 2.3, k) for k in (31, 32, 33)], -1); a, c, i = cells(w * s, 41); return ramp(-(c - a), -.055, -.012) * (noise(p * .8, 44) > -.05)
    def iron(p, n, h, c):
        a = fbm(p * 2.4, 3, 9); col = mix(flat(p, "#1d1a28"), flat(p, "#4b4662"), ramp(a + .7 * n[:, 1], -.4, .9)); col = mix(col, flat(p, "#c9c4e2"), ramp(c, .45, 1.6) * .7); col = mix(col, flat(p, "#0a0810"), ramp(-c, .2, 1) * .7); k = cracks(p); col = mix(col, flat(p, "#ff4a18"), k); return col, (k * .95, .40 + .15 * a, np.full(len(p), .55) * (1 - k))
    iron_d = lambda p, n: .014 * fbm(p * 3, 2, 9) - .05 * cracks(p)
    gold = lambda p, n, h, c: (mix(mix(flat(p, "#a86a1e"), flat(p, "#ffd37a"), ramp(c, 0, 1.4)), flat(p, "#4a2408"), ramp(-c, .1, .8)), (None, np.full(len(p), .30), np.full(len(p), .7)))
    steel = lambda p, n, h, c: (mix(flat(p, "#6a6f86"), flat(p, "#f0f3ff"), ramp(c, .1, 1.4)), (None, np.full(len(p), .24), np.full(len(p), .7)))
    hornp = lambda base, tip: (lambda p, n, h, c: (mix(flat(p, "#1a1016"), flat(p, "#e8c8a0"), np.clip(((p - A(*base)) @ (A(*tip) - A(*base))) / ((A(*tip) - A(*base)) @ (A(*tip) - A(*base))), 0, 1) ** 1.3) * (1 + .5 * np.clip(c, -1, 1))[:, None].clip(.4, 1.5), (None, np.full(len(p), .34), None)))
    def spikes(name, pts, r, tris, bone, both=True, n=6, paint=None, v=.02): P = np.array(pts); b.piece(name, horn(pts, r, .012, n), P.min(0) - r - .06, P.max(0) + r + .06, tris, paint or hornp(pts[0], pts[-1]), bone, both=both, v=v)
    # Flesh of the trunk and neck: a great wedge of muscle.
    def trunk(p):
        q = mir(p); d = ell(p, (0, 4.55, 0), (1.42, 1.0, .86)); d = smin(d, ell(p, (0, 3.45, .02), (.92, .95, .66)), .35); d = smin(d, ell(q, (.62, 4.72, .52), (.72, .50, .46)), .12); d = smin(d, cone(q, (0, 5.45, .0), (1.25, 5.15, -.05), .55, .50), .25); d = smin(d, cone(p, (0, 5.2, .1), (0, 5.9, .35), .52, .42), .15); d = smin(d, ell(q, (1.0, 3.95, .12), (.48, .46, .46)), .15)
        for i, y in enumerate((3.95, 3.60, 3.25)): d = smin(d, ell(q, (.24, y, .60 - .03 * i), (.24, .17, .15)), .05)
        return smin(d, ell(p, (0, 2.75, 0), (.85, .55, .62)), .2)
    b.piece("trunk", trunk, (-2.2, 2, -1.2), (2.2, 6.4, 1.4), 1900, skin, ["hips", "spine", "chest", "neck"], detail=skin_d, k=.22)
    # Arms.
    def arm(S, E, W, r):
        S, E, W = map(np.array, (S, E, W)); m = (S + E) / 2; f = E * .7 + W * .3
        return lambda p: smin(smin(path(p, [S, E, W], [r, r * .72, r * .56], .08), sph(p, m + [0, .06, .10], r * .98), .15), sph(p, f + [0, .02, .06], r * .84), .14)
    b.piece("arm", arm(S1, E1, W1, .46), (.9, 2.6, -.8), (3.8, 5.7, 1.5), 720, skin, ["upper*", "fore*"], detail=skin_d, both=True, k=.12); b.piece("larm", arm(S2, E2, W2, .37), (.5, 1.9, -.4), (2.9, 4.6, 1.9), 560, skin, ["lupper*", "lfore*"], detail=skin_d, both=True, k=.12)
    def bracer(E, W, r0, r1, bone, spike):
        E, W = np.array(E), np.array(W); d = W - E; a, z = E + d * .34, E + d * .92; u = unit(d); side = unit(np.cross(u, [0, 0, 1]) + np.array([.6, 0, 0]))
        b.piece("bracer", lambda p: smax(np.abs(cone(p, a, z, r0, r1)) - .045, np.maximum((p - a.astype(F)) @ -u, (p - z.astype(F)) @ u), .03), np.minimum(a, z) - .6, np.maximum(a, z) + .6, 340, iron, bone, detail=iron_d, both=True, v=.024)
        for c, r in ((a, r0), (z, r1)): b.piece("rim", lambda p, c=c, r=r: torus(p, c, r + .02, .055, u), c - .75, c + .75, 170, gold, bone, both=True, v=.022)
        for t in spike: c = a + (z - a) * t; spikes("spike", [c + side * r0 * .8, c + side * (r0 + .3) - u * .12, c + side * (r0 + .55) - u * .34], .11, 60, bone, n=5)
    bracer(E1, W1, .44, .34, "fore*", (.2, .65)); bracer(E2, W2, .35, .28, "lfore*", (.4,))
    # Hands. `fist` closes round the first axis; `wrist` points back up the arm.
    def frame(axis, wrist): a = unit(axis); w = np.array(wrist, float); w = unit(w - a * (w @ a)); return np.stack([a, w, np.cross(a, w)], 1)
    def fist(c, rot, s):
        c = np.array(c)
        def f(p):
            p = ((p - c.astype(F)) @ rot.astype(F)) / s; d = smin(ell(p, (0, .014, .002), (.050, .028, .038)), cone(p, (0, .02, 0), (0, .066, 0), .029, .025), .02)
            for i in range(4): x = (i - 1.5) * .0225; r = (.0132, .0140, .0138, .0122)[i]; d = smin(d, path(p, [(x, .014, .035), (x*1.02, -.021, .034), (x, -.036, .004), (x*.95, -.021, -.024)], [r, r*1.03, r, r*.9], .003), .0045)
            return smin(d, path(p, [(.03, .026, -.02), (.04, -.002, -.036), (.022, -.03, -.036), (.004, -.034, -.034)], [.015, .0142, .013, .0115], .004), .006) * s
        return f
    H1 = np.array(W1) + unit(np.array(W1) - np.array(E1)) * .30; H2 = np.array(W2) + unit(np.array(W2) - np.array(E2)) * .26; M = np.array([-1, 1, 1.])
    AX = {"axe": unit((-.05, .72, .70)), "sword": unit((.10, .72, .70)), "spear": unit((.05, .86, .50))}
    def hold(name, c, ax, wr, s, bone): b.piece("fist", fist(c, frame(ax, wr), s), c - .65, c + .65, 560, skin, bone, v=.02, detail=lambda p, n: .006 * fbm(p * 7, 2))
    up1 = np.array(E1) - np.array(W1); up2 = np.array(E2) - np.array(W2)
    hold("axe", H1, AX["axe"], up1, 5.6, "handL"); hold("sword", H1 * M, AX["sword"], up1 * M, 5.6, "handR"); hold("spear", H2 * M, AX["spear"], up2 * M, 4.6, "lhandR")
    # The lightning hand: open, clawed, a storm in the palm.
    c = H2; pal = frame((1, .1, -.35), (.1, .5, .85))
    def claw(p):
        q = (p - c.astype(F)) @ pal.astype(F); d = smin(ell(q, (0, 0, 0), (.24, .11, .22)), cone(q, (0, .05, -.12), (-.1, .3, -.36), .15, .17), .1)
        for i in range(4): x = (i - 1.5) * .13; d = smin(d, path(q, [(x, .02, .14), (x * 1.6, .13, .38), (x * 1.75, .34, .50)], [.075, .066, .05], .02), .04)
        return smin(d, path(q, [(-.18, .02, 0), (-.38, .14, .10), (-.42, .32, .22)], [.08, .068, .05], .02), .05)
    b.piece("open", claw, c - .9, c + .9, 640, skin, "lhandL", v=.02); g2 = lambda v: c + pal @ np.array(v, float)
    for i in range(4): x = (i - 1.5) * .13; spikes("nail", [g2((x * 1.75, .32, .50)), g2((x * 1.75, .46, .50)), g2((x * 1.6, .60, .42))], .055, 40, "lhandL", both=False, n=4, v=.014)
    spikes("nail", [g2((-.42, .30, .22)), g2((-.42, .44, .24)), g2((-.36, .56, .24))], .055, 40, "lhandL", both=False, n=4, v=.014)
    # Weapons. Each stands along its own axis through the fist.
    def tool(c, ax, face=(1, 0, 0)): a = unit(ax); x = np.array(face, float); x = unit(x - a * (x @ a)); R = np.stack([x, a, np.cross(x, a)], 1); return (lambda p: (p - c.astype(F)) @ R.astype(F)), (lambda v: c + R @ np.array(v, float))
    def wpiece(name, loc, at, f, lo, hi, tris, paint, bone, v=.024, detail=None):
        K = np.array([at((x, y, z)) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]); b.piece(name, lambda p: f(loc(p)), K.min(0) - .05, K.max(0) + .05, tris, (lambda p, n, h, c: paint(loc(p), n, h, c)), bone, v=v, detail=detail)
    grip = lambda p, n, h, c: (mix(flat(p, "#2a1218"), flat(p, "#6a2a2c"), ramp(np.sin(p[:, 1] * 28 + 3 * np.arctan2(p[:, 0], p[:, 2])), -.2, .6)), (None, np.full(len(p), .7), None))
    lo_, at_ = tool(H1 * M, AX["sword"], (1, 0, -.25))
    def blade(q):
        y = q[:, 1]; w = np.interp(y, [.45, .8, 1.2, 2.6, 3.4, 4.25], [.30, .24, .33, .30, .36, 0]).astype(F) + .035 * np.abs(((y * 1.7) % 1) - .5); x = np.abs(q[:, 0]); return np.maximum(np.maximum((x - w) * .8, np.abs(q[:, 2]) * 1.0 - .095 * np.clip(1 - x / np.maximum(w, .02), 0, 1) - .006), np.maximum(.42 - y, y - 4.3)) * .8
    def blade_paint(q, n, h, c):
        x = np.abs(q[:, 0]); w = np.interp(q[:, 1], [.45, .8, 1.2, 2.6, 3.4, 4.25], [.30, .24, .33, .30, .36, 0]); core = ramp(-(x + .03 * np.sin(q[:, 1] * 11)), -.085, -.04) * (q[:, 1] < 3.7); col = mix(flat(q, "#2a2436"), flat(q, "#dfe4ff"), ramp(x / np.maximum(w, .02), .55, .95)); return mix(col, flat(q, "#ff5a18"), core), (core * .95, np.full(len(q), .25), .6 * (1 - core))
    wpiece("sword", lo_, at_, blade, (-.45, .35, -.15), (.45, 4.4, .15), 420, blade_paint, "handR"); wpiece("sword", lo_, at_, lambda q: np.minimum(cone(q, (0, -.62, 0), (0, .4, 0), .075, .085), sph(q, (0, -.72, 0), .14)), (-.2, -.95, -.2), (.2, .5, .2), 150, grip, "handR")
    wpiece("sword", lo_, at_, lambda q: smin(path(mir(q), [(0, .42, 0), (.38, .46, 0), (.66, .72, 0)], [.14, .11, .03], .03), sph(q, (0, .45, 0), .17), .05), (-.9, .15, -.3), (.9, .95, .3), 220, gold, "handR")
    lo2, at2 = tool(H1, AX["axe"], (1, 0, .2)); wpiece("axe", lo2, at2, lambda q: cone(q, (0, -1.15, 0), (0, 3.15, 0), .085, .075), (-.2, -1.4, -.2), (.2, 3.4, .2), 130, grip, "handL")
    def axe(q):
        s = np.where(q[:, 0] > 0, 1, .72).astype(F); x = np.abs(q[:, 0]) / s; y = q[:, 1] - 2.55; d = smax(smax(np.hypot(x - .10, y) - 1.12, -(np.hypot(x - .26, y - 1.16) - .84), .03), -(np.hypot(x - .26, y + 1.16) - .84), .03); th = .10 * np.clip(1.18 - np.hypot(x - .10, y), 0, 1) ** .8 + .008; return np.maximum(d, np.abs(q[:, 2]) - th) * .7
    def axe_paint(q, n, h, c): r = np.hypot(np.abs(q[:, 0]) / np.where(q[:, 0] > 0, 1, .72) - .12, q[:, 1] - 2.55); k = cracks(q, 1.9) * (r < .8); col = mix(flat(q, "#2a2436"), flat(q, "#e6eaff"), ramp(r, .82, 1.04)); return mix(col, flat(q, "#ff5a18"), k), (k * .95, np.full(len(q), .26), .6 * (1 - k))
    wpiece("axe", lo2, at2, axe, (-1.1, 1.3, -.2), (1.4, 3.8, .2), 460, axe_paint, "handL"); wpiece("axe", lo2, at2, lambda q: np.minimum(torus(q, (0, 2.12, 0), .10, .05), np.minimum(torus(q, (0, 2.98, 0), .10, .05), cone(q, (0, 3.1, 0), (0, 3.75, 0), .12, .01))), (-.3, 1.9, -.3), (.3, 3.9, .3), 200, gold, "handL")
    lo3, at3 = tool(H2 * M, AX["spear"], (1, 0, 0)); wpiece("spear", lo3, at3, lambda q: cone(q, (0, -1.7, 0), (0, 3.2, 0), .06, .06), (-.2, -1.9, -.2), (.2, 3.4, .2), 120, grip, "lhandR")
    def point(q): y = q[:, 1]; w = np.interp(y, [3.1, 3.45, 3.7, 4.7], [.08, .27, .20, 0]).astype(F); x = np.abs(q[:, 0]); d = np.maximum(np.maximum((x - w) * .8, np.abs(q[:, 2]) - .09 * np.clip(1 - x / np.maximum(w, .02), 0, 1) - .006), np.maximum(3.1 - y, y - 4.72)) * .8; return np.minimum(d, path(mir(q), [(0, 3.15, 0), (.34, 3.2, 0), (.44, 3.65, 0)], [.07, .06, .008], .02))
    wpiece("spear", lo3, at3, point, (-.6, 2.95, -.15), (.6, 4.8, .15), 300, lambda q, n, h, c: steel(q, n, h, c), "lhandR")
    # Breastplate with an ember heart.
    def plate(p):
        q = mir(p); s = smin(smin(ell(p, (0, 4.56, .03), (1.50, 1.02, .98)), ell(p, (0, 3.55, .05), (1.06, 1.05, .80)), .3), ell(q, (.58, 4.70, .46), (.76, .56, .52)), .28); d = np.abs(s) - .06; y = p[:, 1]; x = q[:, 0]; d = smax(d, -(y - (3.72 - .42 * np.clip(1 - x, 0, 1))), .04); d = smax(d, y - (5.42 - .30 * np.clip(1 - x / .8, 0, 1)), .04); d = smax(d, x - 1.38, .05); return smax(d, -(p[:, 2] + .55), .04)
    b.piece("plate", plate, (-1.8, 3.4, -.8), (1.8, 5.6, 1.5), 1300, iron, ["chest", "spine"], detail=iron_d, v=.024)
    b.piece("trim", lambda p: path(mir(p), [(0, 5.10, .84), (.45, 5.24, .80), (.9, 5.38, .56), (1.3, 5.36, .15)], [.065] * 4, .02), (-1.6, 4.7, .0), (1.6, 5.5, 1.3), 300, gold, "chest", v=.022); b.piece("trim", lambda p: path(mir(p), [(0, 3.28, .84), (.45, 3.46, .80), (.86, 3.64, .58), (1.10, 3.70, .15)], [.065] * 4, .02), (-1.6, 3.0, 0), (1.6, 4.0, 1.2), 300, gold, ["chest", "spine"], v=.022)
    b.piece("heart", lambda p: (np.abs(p[:, 0]) * .8 + np.abs(p[:, 1] - 4.52) * .55 + np.abs(p[:, 2] - 1.02) * .8 - .20) * .7, (-.4, 4.0, .7), (.4, 5.05, 1.4), 60, lambda p, n, h, c: (mix(flat(p, "#ff3a10"), flat(p, "#ffe08a"), ramp(c, -.2, 1.2)), (np.ones(len(p)), .1, None)), "chest", v=.018); b.piece("heartrim", lambda p: np.abs(np.abs(p[:, 0]) * .82 + np.abs(p[:, 1] - 4.52) * .57 - .30) + np.maximum(np.abs(p[:, 2] - 1.0) - .10, 0) - .055, (-.6, 3.8, .7), (.6, 5.25, 1.3), 220, gold, "chest", v=.02)
    # Pauldrons: three plates each, spiked.
    for i, (dx, dy, r) in enumerate([(0, .12, .80), (.30, -.18, .70), (.55, -.50, .58)]):
        c0 = np.array([1.72 + dx, 5.10 + dy, 0]); up = unit((.62 + .16 * i, .8, 0)); f = lambda p, c0=c0, r=r, up=up: smax(np.abs(ell(p, c0, (r, r * .82, r * 1.02))) - .05, -((p - c0.astype(F)) @ up) + .10, .04)
        b.piece("pauldron", f, c0 - r - .15, c0 + r + .15, 420, iron, "chest" if i == 0 else ["chest", "upper*"], detail=iron_d, both=True, v=.024); ex = np.cross(up, [0, 0, 1])
        b.piece("rim", lambda p, c0=c0, r=r, up=up: smax(np.abs(ell(p, c0, (r + .02, r * .82 + .02, r * 1.02 + .02))) - .055, np.abs((p - c0.astype(F)) @ up - .12) - .055, .03), c0 - r - .2, c0 + r + .2, 260, gold, "chest" if i == 0 else ["chest", "upper*"], both=True, v=.022)
    for a, t, r in [((1.75, 5.80, .05), (2.05, 6.85, -.15), .16), ((2.15, 5.60, .30), (2.75, 6.35, .35), .13), ((2.15, 5.55, -.35), (2.70, 6.25, -.6), .13), ((1.38, 5.82, .32), (1.42, 6.45, .45), .11)]: a, t = np.array(a), np.array(t); spikes("spike", [a, (a + t) / 2 + [.05, .05, 0], t], r, 90, "chest")
    # Belt, tassets, a torn war-cloth.
    b.piece("belt", lambda p: smax(np.abs(ell(p, (0, 2.85, 0), (.98, .9, .74))) - .07, np.abs(p[:, 1] - 2.88) - .19, .04), (-1.2, 2.5, -1), (1.2, 3.3, 1), 340, iron, "hips", detail=iron_d, v=.024)
    b.piece("skull", lambda p: smax(smin(ell(p, (0, 2.95, .80), (.25, .24, .18)), ell(p, (0, 2.74, .84), (.15, .16, .13)), .06), -np.minimum(ell(mir(p), (.10, 2.94, .97), (.065, .07, .1)), ell(p, (0, 2.82, .98), (.03, .05, .07))), .02), (-.4, 2.4, .5), (.4, 3.3, 1.2), 300, gold, "hips", v=.018)
    for i, x in enumerate((.52, .92)): b.piece("tasset", lambda p, x=x, i=i: smax(np.abs(ell(p, (x * .75, 2.15, 0), (.52, .95, .82 - .1 * i))) - .05, np.maximum(np.maximum(np.abs(p[:, 0] - x) - .24, -(p[:, 2] - .05 + .4 * i)), np.maximum(p[:, 1] - 2.72, 1.75 - .1 * i + .5 * np.abs(p[:, 0] - x) - p[:, 1])), .03), (0, 1.4, -.8), (1.8, 3, 1.2), 220, iron, ["hips", "thigh*"], detail=iron_d, both=True, v=.026)
    def cloth(p): t = np.clip((2.7 - p[:, 1]) / 2.0, 0, 1); z = .74 + .20 * t + .07 * np.sin(p[:, 0] * 9 + p[:, 1]) * t; rag = .78 + .30 * np.abs(((p[:, 0] * 3.1 + .2) % 1) - .5) * 2 + .18 * np.sin(p[:, 0] * 7); return np.maximum(np.maximum(np.abs(p[:, 2] - z) - .035, np.abs(p[:, 0]) - .36 - .10 * t), np.maximum(p[:, 1] - 2.7, rag - p[:, 1])) * .75
    b.piece("cloth", cloth, (-.7, .4, .5), (.7, 2.9, 1.3), 340, lambda p, n, h, c: (mix(mix(flat(p, "#8a1230"), flat(p, "#2a0614"), ramp(-p[:, 1], -2.3, -.9)), flat(p, "#e0a040"), ((np.abs(np.abs(p[:, 0]) - .30) < .035) & (p[:, 1] > 1.4)).astype(F)), (None, np.full(len(p), .85), None)), ["tab0", "tab1"], v=.022, k=.25)
    b.piece("leg", lambda p: smin(path(p, [(.6, 2.6, 0), (.78, 1.45, .2), (.82, .35, -.05)], [.56, .42, .32], .1), ell(p, (.84, .2, .22), (.34, .22, .56)), .1), (0, -.1, -.8), (1.5, 3.2, 1), 460, iron, ["thigh*", "shin*"], detail=iron_d, both=True, k=.15); spikes("knee", [(.80, 1.5, .55), (.82, 1.68, .82), (.84, 2.0, .98)], .15, 60, "shin*")
    # Head: a horned brute, tusks and a crown of iron.
    lip = lambda p: 5.83 + .05 * np.cos(p[:, 0] * 7)
    def head(p):
        q = mir(p); d = ell(p, (0, 6.22, .38), (.52, .58, .56)); d = smin(d, ell(q, (.30, 6.02, .72), (.22, .19, .22)), .10); d = smin(d, ell(p, (0, 5.94, .74), (.33, .22, .26)), .12)
        d = smin(d, path(q, [(.04, 6.24, .98), (.26, 6.36, .95), (.50, 6.52, .68)], [.10, .12, .07], .03), .05); d = smin(d, path(p, [(0, 6.26, .94), (0, 6.02, 1.10)], [.07, .11], .02), .06); d = smin(d, ell(q, (.09, 6.0, 1.06), (.07, .055, .08)), .03); d = smax(d, -ell(q, (.235, 6.19, .98), (.145, .10, .17)), .04)
        d = smin(d, path(q, [(.48, 6.12, .3), (.80, 6.28, .05), (1.02, 6.42, -.2)], [.15, .11, .015], .02), .05)          # ears
        return smax(d, lip(p) - p[:, 1], .04)
    b.piece("head", head, (-1.2, 5.6, -.4), (1.2, 7, 1.4), 1500, skin, "head", v=.018, detail=lambda p, n: .010 * fbm(p * 7, 3))
    def jaw(p): d = smin(ell(p, (0, 5.66, .62), (.40, .22, .40)), ell(p, (0, 5.52, .88), (.24, .17, .19)), .1); return smax(smax(d, p[:, 1] - (5.76 - .10 * (p[:, 2] - .4)), .04), -ell(p, (0, 5.80, .70), (.26, .14, .30)), .04)
    b.piece("jaw", jaw, (-.6, 5.2, .1), (.6, 6, 1.3), 520, skin, "jaw", v=.018, detail=lambda p, n: .010 * fbm(p * 7, 3)); b.piece("maw", lambda p: ell(p, (0, 5.84, .58), (.32, .10, .34)), (-.5, 5.6, .1), (.5, 6.1, 1.1), 90, lambda p, n, h, c: (flat(p, "#c02010"), (np.full(len(p), .35), None, None)), "head", v=.02)
    beard = [((x, 5.44, .92 - abs(x) * .4), (x * 1.2, 5.05 + abs(x) * .3, 1.02 - abs(x) * .3), .07) for x in (-.24, 0, .24)]
    for a, t, r in beard: spikes("beard", [a, (np.array(a) + t) / 2 + [0, 0, .05], t], r, 40, "jaw", both=False, n=4, v=.016)
    for x, z, l, r in [(.06, 1.04, .10, .035), (.16, 1.00, .13, .038), (.27, .92, .17, .042)]: b.piece("tooth", tooth([(x, 5.90, z), (x, 5.90 - l * .6, z + .02), (x, 5.90 - l - .04, z)], r), (x - .1, 5.6, z - .15), (x + .1, 6, z + .15), 36, ivory(y0=5.86), "head", v=.012, both=True)
    b.piece("tusk", tooth([(.24, 5.68, .90), (.30, 5.88, 1.02), (.33, 6.10, 1.00)], .066), (.1, 5.5, .7), (.5, 6.25, 1.2), 70, ivory(y0=5.7, down=False), "jaw", v=.013, both=True); b.piece("tooth", tooth([(.09, 5.66, 1.0), (.10, 5.76, 1.04), (.10, 5.86, 1.03)], .036), (0, 5.5, .8), (.25, 6, 1.2), 36, ivory(y0=5.68, down=False), "jaw", v=.012, both=True)
    eye(b, None, (.235, 6.19, .86), .115, (.18, -.02, 1), "#ffd020", "head", white="#ff9a30", slant=.55, drop=.12, lid=lambda p, n, h, c: (flat(p, "#5a0a18"), (None, np.full(len(p), .5), None)))
    H = [(.38, 6.55, .36), (.92, 6.78, .22), (1.45, 7.12, .30), (1.68, 7.72, .55), (1.45, 8.22, .85), (1.12, 8.38, 1.0)]; cv = curve(H, 30); rs = np.array([.235 - .215 * (i / 30) ** 1.15 + .016 * abs(math.sin(i * 1.25)) * (1 - i / 30) for i in range(31)])
    b.piece("horn", lambda p: path(p, cv, rs, .006), (.0, 6.1, -.2), (2.1, 8.7, 1.4), 620, hornp((.4, 6.5, .36), (1.7, 8.0, .7)), "head", v=.02, both=True); b.piece("ring", lambda p: torus(p, tuple(cv[5]), .225, .045, cv[6] - cv[4]), cv[5] - .4, cv[5] + .4, 160, gold, "head", v=.018, both=True)
    b.piece("circlet", lambda p: smax(np.abs(ell(p, (0, 6.22, .38), (.56, .62, .60))) - .045, np.abs(p[:, 1] - 6.58 - .10 * (p[:, 2] - .4) - .10 * np.clip(1 - np.abs(p[:, 0]) * 4, 0, 1)) - .085, .03), (-.8, 6.2, -.4), (.8, 7, 1.3), 340, iron, "head", v=.018)
    for x, y, l in [(0, 6.74, .56), (.20, 6.72, .36)]: spikes("crown", [(x, y, .76 - x * .2), (x * 1.15, y + l * .55, .80 - x * .2), (x * 1.25, y + l, .72 - x * .2)], .085, 50, "head", both=x > 0, n=4, v=.016)
    b.piece("gem", lambda p: (np.abs(p[:, 0]) + np.abs(p[:, 1] - 6.66) * .7 + np.abs(p[:, 2] - .92) - .11) * .57, (-.2, 6.4, .7), (.2, 6.95, 1.15), 40, lambda p, n, h, c: (flat(p, "#38a8e8"), (np.full(len(p), .35), .1, None)), "head", v=.014)
