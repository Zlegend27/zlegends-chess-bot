"""The volcano's boss: a fire dragon, hovering. Charcoal scales with embers between."""
from kit import *
from face import *
LOOK = dict(mid=(0, .9, 0), tall=12.5, size=(900, 900), rim="#ff7a30")

def build(b):
    NECK = [(0, 1.35, .45), (0, 2.15, .62), (0, 2.85, .95), (0, 3.42, 1.42)]
    b.bone("root", (0, 0, 0), (0, 1, 0)); b.bone("hips", (0, -.35, -.35), (0, -1.45, -.95), "root", .75); b.bone("chest", (0, -.35, -.35), (0, 1.35, .45), "root", .95)
    for i in range(3): b.bone(f"neck{i}", NECK[i], NECK[i+1], "chest" if i == 0 else f"neck{i-1}", (.55, .45, .4)[i])
    b.bone("head", NECK[3], (0, 3.35, 3.0), "neck2", .45); b.bone("jaw", (0, 3.18, 1.62), (0, 2.62, 2.9), "head", .25)
    TAIL = [(0, -1.45, -.95), (.05, -2.25, -1.65), (.25, -3.15, -1.85), (.75, -3.95, -1.5), (1.45, -4.4, -.85), (2.15, -4.35, -.15), (2.65, -3.95, .35)]
    for i in range(6): b.bone(f"tail{i}", TAIL[i], TAIL[i+1], "hips" if i == 0 else f"tail{i-1}", (.55, .42, .33, .25, .18, .12)[i])
    HIP, KNEE, ANK, TOE = (.72, -1.15, -.65), (1.25, -1.85, .25), (1.15, -2.75, -.15), (1.2, -3.0, .45); b.pair("thigh", HIP, KNEE, "hips", .5); b.pair("shin", KNEE, ANK, "thigh*", .3); b.pair("foot", ANK, TOE, "shin*", .22)
    SH, EL, WR, FI = (.85, .75, .55), (1.45, .05, .75), (1.35, -.35, 1.55), (1.3, -.6, 2.0); b.pair("upper", SH, EL, "chest", .36); b.pair("fore", EL, WR, "upper*", .25); b.pair("claw", WR, FI, "fore*", .2)
    WS, WE, WW = (.62, 1.15, -.35), (1.95, 2.45, -1.05), (2.95, 3.95, -.55)
    TIP = [(4.75, 5.35, -1.0), (5.2, 2.75, -1.5), (4.0, .35, -1.75)]; b.pair("wing", WS, WE, "chest", .28); b.pair("wfore", WE, WW, "wing*", .2)
    for i, t in enumerate(TIP): b.pair(f"web{i}", WW, t, "wfore*", .08)
    glowmask = lambda p: ramp(p[:, 2] * .9 - np.abs(p[:, 0]) * .5 + .3 * noise(p * 1.1, 8), -.1, 1.1) * (p[:, 1] > -1.6) * (1 - .8 * ramp(p[:, 1] + .3 * p[:, 2], 2.9, 3.4))
    SC = 3.6
    def scales(p, n):
        a, c, i = cells(p * A(SC, SC * .8, SC), 21); return .075 * (ramp(c - a, 0, .45) - .55) + .05 * (1 - np.clip(a, 0, 1)) + .012 * noise(p * 9, 1)
    front = lambda p, n: ramp(n[:, 2] * 1.1 + n[:, 1] * -.35, .30, .62) * ramp(-np.abs(p[:, 0] - np.interp(-p[:, 1], [1.4, 2.2, 3.1, 3.9, 4.4], [0, .05, .25, .75, 1.45])), -.80, -.62) * (1 - ramp(-p[:, 1], 2.4, 3.9))
    def hide(p, n, h, c, belly=None):
        a, c2, i = cells(p * A(SC, SC * .8, SC), 21); up = ramp(n[:, 1], -.4, .8); col = mix(flat(p, "#32181a"), flat(p, "#7c2a1e"), up * .6 + .4 * i); col = mix(col, flat(p, "#d86a34"), ramp(c, .35, 1.5) * .55); crack = ramp(-(c2 - a), -.13, -.02)
        gm = glowmask(p); g = crack * gm; col = mix(col, flat(p, "#140a0c"), crack * (1 - gm) * .8); col = mix(col, flat(p, "#ff6a10"), g); return col, (g * .9, .50 - .15 * up, np.full(len(p), .1))
    # Belly: broad plates that glow where they meet.
    def plate(p): s = (p[:, 1] * 1.0 - p[:, 2] * .55) * 2.7; return s - np.floor(s)
    def body_detail(p, n): m = front(p, n); s = plate(p); return scales(p, n) * (1 - m) + m * (.10 * (1 - s) - .05)
    def body_paint(p, n, h, c):
        col, (g, r, m) = hide(p, n, h, c); f = front(p, n); s = plate(p); bc = mix(flat(p, "#c4561c"), flat(p, "#ffb347"), ramp(1 - s, 0, 1)); seam = ramp(s, .84, .97); bc = mix(bc, flat(p, "#ff7a10"), seam); return mix(col, bc, f), (g * (1 - f) + f * (.12 + .85 * seam), r, m * (1 - f))
    q2 = lambda *a: smin(a[0], a[1], a[2])
    def body(p):
        q = mir(p); d = ell(p, (0, .55, .05), (.98, 1.12, .98)); d = smin(d, cone(p, (0, .1, -.2), (0, -1.35, -.85), .88, .66), .35); d = smin(d, path(p, NECK, [.70, .53, .45, .44], .1), .25); d = smin(d, ell(q, (.62, .95, .15), (.48, .55, .52)), .2)
        d = smin(d, path(p, curve(TAIL, 14), np.interp(np.linspace(0, 1, 15), [0, .2, .6, 1], [.62, .46, .24, .06]), .05), .22); d = smin(d, path(q, [HIP, KNEE], [.62, .36], .1), .18); return d
    spine = ["hips", "chest", "neck0", "neck1", "neck2", "head"] + [f"tail{i}" for i in range(6)] + ["thighL", "thighR"]
    b.piece("body", body, (-1.9, -4.9, -2.6), (3, 4.1, 2), 3700, body_paint, spine, detail=body_detail, k=.2)
    b.piece("leg", lambda p: smin(path(p, [KNEE, ANK], [.36, .20], .05), smin(ell(p, (1.18, -2.85, .02), (.25, .17, .32)), path(p, [(1.18, -2.85, .1), (1.18, -2.9, .5)], [.16, .13]), .08), .08), (.6, -3.3, -.6), (1.8, -1.4, .9), 420, hide, ["thigh*", "shin*", "foot*"], detail=lambda p, n: scales(p, n) * .6, both=True, k=.12)
    b.piece("arm", lambda p: smin(path(p, [SH, EL, WR], [.40, .27, .19], .08), ell(p, (1.34, -.42, 1.64), (.24, .16, .24)), .08), (.3, -.9, .1), (2, 1.4, 2.1), 560, hide, ["upper*", "fore*", "claw*"], detail=lambda p, n: scales(p, n) * .6, both=True, k=.12)
    bone_paint = lambda p, n, h, c: (mix(flat(p, "#2a1a18"), flat(p, "#e8c898"), ramp(c, -.2, 1.0) * .8 + .1), (None, np.full(len(p), .3), None))
    def horn_paint(a, z):
        a, z = A(*a), A(*z)
        def f(p, n, h, c): t = np.clip(((p - a) @ (z - a)) / ((z - a) @ (z - a)), 0, 1); col = mix(flat(p, "#2b1614"), flat(p, "#f2d3a0"), t ** .8); return col * (1 - .35 * ramp(np.sin(t * 60), .3, .9) * (1 - t))[:, None], (None, np.full(len(p), .32), None)
        return f
    def horns(name, pts, r, tris, bone, both=True, v=.02, n=8):
        P = np.array(pts); b.piece(name, horn(pts, r, .012, n), P.min(0) - r - .06, P.max(0) + r + .06, tris, horn_paint(pts[0], pts[-1]), bone, both=both, v=v)
    for dx, a in ((-.17, -.25), (0, 0), (.17, .25)):
        horns("talon", [(1.18 + dx, -2.92, .45 if dx == 0 else .30), (1.18 + dx * 1.7, -2.95, .82 if dx == 0 else .66), (1.18 + dx * 1.9, -3.22, 1.02 if dx == 0 else .84)], .105, 60, "foot*", n=5)
        horns("talon", [(1.34 + dx * .95, -.48, 1.80), (1.34 + dx * 1.4, -.52, 2.10), (1.34 + dx * 1.5, -.78, 2.28)], .085, 60, "claw*", n=5)
    # Spines down his back.
    ridge = curve([NECK[3], NECK[2], NECK[1], NECK[0], (0, .3, -.35), (0, -.7, -.65)] + TAIL, 26); R = np.interp(np.linspace(0, 1, 27), [0, .25, .45, .55, .8, 1], [.42, .55, .85, .75, .2, .05]); ax = np.gradient(ridge, axis=0)
    for i in range(1, 25):
        t = ax[i] / np.linalg.norm(ax[i]); o = np.array([0, .35, -1.0]) if i < 14 else np.array([-.25, -.1, -1.0]); o -= t * (o @ t); o /= np.linalg.norm(o); s = .62 * math.sin(math.pi * min(1, (i + 3) / 27)) ** .7 * (.8 + .35 * (i % 2)); a = ridge[i] + o * R[i] * .78
        w = "neck2" if i < 4 else "neck1" if i < 6 else "neck0" if i < 8 else "chest" if i < 11 else "hips" if i < 14 else f"tail{min(5, int((i - 14) / 2))}"; horns("spine", [a, a + o * s * .5 + t * s * .18, a + o * s * .9 + t * s * .62], .15 * s + .04, 46, w, both=False, n=4, v=.024)
    # Head.
    lip = lambda p: 3.20 - .06 * (p[:, 2] - 1.6) + .06 * np.sin((p[:, 2] - 1.6) * 5)
    def head(p):
        q = mir(p); d = ell(p, (0, 3.62, 1.72), (.60, .48, .72)); d = smin(d, cone(p, (0, 3.52, 2.1), (0, 3.36, 3.02), .44, .30), .16); d = smin(d, ell(q, (.18, 3.50, 3.06), (.16, .15, .20)), .08); d = smax(d, -ell(q, (.20, 3.52, 3.24), (.06, .05, .09)), .03)
        d = smin(d, path(q, [(.12, 3.72, 2.72), (.36, 3.90, 2.30), (.62, 4.02, 1.75)], [.09, .17, .10], .04), .07); d = smax(d, -ell(q, (.42, 3.66, 2.22), (.22, .15, .26)), .06); d = smin(d, ell(q, (.52, 3.38, 1.75), (.28, .28, .45)), .14)
        return smax(d, lip(p) - p[:, 1], .05)
    b.piece("head", head, (-1.1, 2.9, .8), (1.1, 4.4, 3.5), 1900, hide, "head", v=.02, detail=lambda p, n: scales(p * 1.7, n) * .42)
    def jaw(p): d = path(p, [(0, 3.10, 1.45), (0, 2.88, 2.2), (0, 2.68, 2.85)], [.46, .33, .23], .06); d = smax(d, p[:, 1] - (3.14 - .36 * (p[:, 2] - 1.6)), .05); return smax(d, -ell(p, (0, 3.02, 2.1), (.26, .16, .85), euler(x=.36)), .05)
    def jaw_paint(p, n, h, c):
        col, (g, r, m) = hide(p, n, h, c); ins = (n[:, 1] > .1) & (np.abs(p[:, 0]) < .27); col = np.where(ins[:, None], rgb("#ff5a14"), col); return col, (np.where(ins, .5, g), r, m)
    b.piece("jaw", jaw, (-.8, 2.2, .8), (.8, 3.4, 3.3), 700, jaw_paint, "jaw", v=.02, detail=lambda p, n: scales(p * 1.7, n) * .3 * (n[:, 1] < .2))
    b.piece("throat", lambda p: ell(p, (0, 3.18, 1.75), (.36, .16, .72)), (-.6, 2.9, .9), (.6, 3.5, 2.7), 160, lambda p, n, h, c: (mix(flat(p, "#ff4a08"), flat(p, "#ffd860"), ramp(-p[:, 2], -2.1, -1.4)), (np.full(len(p), .95), None, None)), "head", v=.024)
    tg = curve([(0, 3.02, 1.6), (0, 2.98, 2.2), (0, 2.80, 2.75), (0, 2.86, 3.1)], 8); b.piece("tongue", lambda p: path(p * A(.7, 1, 1), tg, np.linspace(.11, .02, 9), .02), (-.4, 2.5, 1.3), (.4, 3.3, 3.4), 130, lambda p, n, h, c: (flat(p, "#7a1020"), (None, np.full(len(p), .25), None)), "jaw", v=.018)
    iv = lambda y, dn: ivory("#ffeec8", "#8a4a28", y, dn)
    for x, z, l, r in [(.27, 2.98, .36, .062), (.13, 3.18, .22, .045), (.33, 2.74, .20, .05), (.36, 2.50, .24, .055), (.40, 2.26, .20, .05), (.43, 2.04, .17, .05)]:
        y = float(3.20 - .06 * (z - 1.6) + .06 * math.sin((z - 1.6) * 5)) + .04; b.piece("tooth", tooth([(x, y, z), (x, y - l * .5, z + .02), (x * .96, y - l, z - .03)], r), (x - .15, y - l - .1, z - .2), (x + .15, y + .15, z + .2), 40, iv(y, True), "head", v=.013, both=True)
    for x, z, l, r in [(.19, 2.86, .32, .055), (.24, 2.62, .18, .045), (.29, 2.38, .20, .05), (.33, 2.14, .16, .045)]:
        y = 3.14 - .36 * (z - 1.6) - .06; b.piece("tooth", tooth([(x, y, z), (x, y + l * .5, z + .05), (x * .97, y + l, z + .05)], r), (x - .15, y - .15, z - .2), (x + .15, y + l + .1, z + .25), 40, iv(y, False), "jaw", v=.013, both=True)
    eye(b, None, (.37, 3.67, 2.08), .205, (.55, .05, 1), "#ffc21a", "head", white="#ffb040", slant=.5, drop=.18, slit=True, lid=lambda p, n, h, c: (flat(p, "#3a1814"), (None, np.full(len(p), .5), None)))
    horns("horn", [(.36, 3.92, 1.45), (.72, 4.42, .95), (1.02, 5.05, .72), (1.02, 5.75, .85), (.86, 6.15, 1.12)], .21, 420, "head", n=14)
    horns("horn", [(.52, 3.72, 1.2), (.95, 3.95, .72), (1.25, 4.35, .45)], .13, 120, "head"); horns("horn", [(.60, 3.35, 1.35), (.95, 3.25, .92), (1.2, 3.35, .55)], .11, 100, "head"); horns("horn", [(.42, 3.02, 1.5), (.62, 2.75, 1.15), (.74, 2.7, .8)], .09, 80, "jaw")
    horns("horn", [(0, 3.62, 2.92), (0, 3.84, 2.96), (0, 4.02, 2.84)], .09, 60, "head", both=False, n=5); horns("horn", [(0, 2.52, 2.78), (0, 2.28, 2.86), (0, 2.12, 2.98)], .08, 50, "jaw", both=False, n=5)
    # Wings: long finger bones, with skin stretched between them.
    b.piece("wing", lambda p: path(p, [WS, WE, WW], [.32, .19, .15], .06), (.1, .6, -1.5), (3.4, 4.4, .2), 460, hide, ["chest", "wing*", "wfore*"], detail=lambda p, n: scales(p, n) * .45, both=True, k=.12)
    C = [curve([WW, np.array(WW) * .45 + np.array(t) * .55 + np.array(o), t], 12) for t, o in zip(TIP, [(-.05, .38, .15), (.25, .22, .15), (.25, .0, .15)])]
    for i, c in enumerate(C): b.piece("finger", lambda p, c=c: path(p, c, np.linspace(.115, .035, 13), .02), c.min(0) - .2, c.max(0) + .2, 150, lambda p, n, h, c: (mix(flat(p, "#2b1416"), flat(p, "#7a2c1e"), ramp(n[:, 1], -.3, .9)), None), [f"web{i}*"], both=True, v=.024)
    horns("horn", [WW, (3.05, 4.35, -.25), (2.95, 4.65, .05)], .10, 60, "wfore*", n=5)
    root = curve([WW, WE, (1.15, 1.35, -.75), (.75, .1, -.85), (.55, -1.05, -1.0)], 12)
    def web(P, Q, wa, wb, scal, seed):
        def grid(nu, nv, side):
            u, w = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing="ij"); u, w = u.ravel(), w.ravel(); e = u * (1 - scal * np.sin(np.pi * w) ** .8); at = lambda K, t: np.stack([np.interp(t, np.linspace(0, 1, len(K)), K[:, j]) for j in range(3)], -1)
            p = at(P, e) * (1 - w)[:, None] + at(Q, e) * w[:, None]; p[:, 2] -= .30 * np.sin(np.pi * w) * e + side * .022; i = (np.arange(nu - 1)[:, None] * nv + np.arange(nv - 1)).ravel(); t = np.concatenate([np.stack([i, i + nv, i + nv + 1], -1), np.stack([i, i + nv + 1, i + 1], -1)]); return p.astype(F), t, u, w
        for side in (1, -1):
            p, t, u, w = grid(90, 60, side); lp, lt, lu, lw = grid(13, 9, side); n = normals(p, t)
            if (n[:, 2].mean() < 0) != (side > 0): t, lt, n = t[:, ::-1], lt[:, ::-1], -n
            vein = np.minimum(np.abs(((w - .5) * (1 + .35 * u) * 4 + .25 * np.sin(u * 7 + seed)) % 1 - .5) * 2, 1); v2 = np.abs(fbm(p * 1.7, 2, seed)); h = -.02 * ramp(-vein, -.16, 0) + .03 * noise(p * A(3, 1.5, 3), seed); h = np.clip(h, -.010, .05); p = p + n * h[:, None]  # never through the skin behind
            col = mix(flat(p, "#4a0d12"), flat(p, "#e8461a"), ramp(u + .25 * noise(p, 4), .35, 1.1)); col = mix(col, flat(p, "#3a0a0c"), ramp(-vein, -.20, -.02) * .75); col = mix(col, flat(p, "#4a0d0c"), ramp(-v2, -.07, 0) * .4); col = mix(col, flat(p, "#2a0a0a"), ramp(u, .93, 1.0) * .8)
            O = np.stack([.16 * ramp(u, .1, 1) * (1 - ramp(u, .93, 1)), np.full(len(p), .6), np.zeros(len(p))], -1).astype(F); lw2 = lw
            for s in (1, -1):
                S = "L" if s > 0 else "R"; m = A(s, 1, 1); fl = (lambda q: q[:, ::-1]) if s < 0 else (lambda q: q); W = {}
                for f, q in ((wa, 1 - lw2), (wb, lw2)):
                    for k, x in f(lu, S).items(): W[k] = W.get(k, 0) + x * q
                b.hi.append(("web", p * m, fl(t), col, O)); b.lo.append(("web", lp * m, fl(lt), W))
    F_ = lambda i: (lambda u, S: {f"web{i}{S}": np.ones_like(u)})
    def body_w(u, S): a = ramp(u, .02, .12); c = ramp(u, .28, .48); d = ramp(u, .60, .92); return {f"wfore{S}": (1 - c) * 1.0, f"wing{S}": c * (1 - d), "chest": d * .5, "hips": d * .5}
    web(C[0], C[1], F_(0), F_(1), .20, 1); web(C[1], C[2], F_(1), F_(2), .22, 2); web(C[2], root, F_(2), body_w, .20, 3)
    sa = unit(np.array(TAIL[6]) - TAIL[5]); sx = unit(np.cross(sa, [-.3, .3, 1])); sz = np.cross(sx, sa); SR = np.stack([sx, sa, sz], 1)
    def spade(p): q = (p - A(*TAIL[6])) @ SR.astype(F); y = q[:, 1]; w = np.interp(y, [-.35, -.12, .15, .95], [.05, .46, .40, 0]).astype(F); x = np.abs(q[:, 0]); return np.maximum((x - w) * .7, np.maximum(np.abs(q[:, 2]) - .13 * np.clip(1.1 - x / np.maximum(w, .03), 0, 1) - .012, np.maximum(-.35 - y, y - .97))) * .8
    fin = [(2.45, -4.12, .12), (3.05, -3.6, .75)]; b.piece("spade", spade, (2, -4.7, -.3), (3.6, -2.9, 1.4), 200, bone_paint, "tail5", v=.022)
