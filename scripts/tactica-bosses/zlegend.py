"""Zlegend2700, who watches over Puzzle Rush: after his own drawings (public/bot-happy.webp and
bot-angry.webp). Flame of green hair, red domino mask, one gold eye, a wall of teeth, pink jacket,
melon-slice pauldrons, a torn green cape, and one ray gun (Ajiza's call; the drawings show two). He has two mouths, a grin and
gritted teeth, each on its own bone; the game shows one at a time. They are made out in front of him
(APART), so neither is baked onto his face or the other, and the game puts them back (sets/zlegend.js)."""
from kit import *
APART = {"grin": A(3, 0, 5), "grit": A(-3, 0, 5)}
LOOK = dict(mid=(0, 5.6, 0), tall=13, size=(900, 860), rim="#d94bf0", key="#ffffff")

def build(b):
    S, E, W = (1.16, 6.02, -.05), (2.45, 5.42, -.10), (3.10, 6.62, .30)
    b.bone("root", (0, 0, 0), (0, 1, 0)); b.bone("hips", (0, 3.55, 0), (0, 4.1, 0), "root", .5); b.bone("spine", (0, 4.1, 0), (0, 5.0, .02), "hips", .55); b.bone("chest", (0, 5.0, .02), (0, 6.1, 0), "spine", .7); b.bone("neck", (0, 6.25, 0), (0, 6.65, .05), "chest", .28)
    b.bone("head", (0, 6.75, .05), (0, 7.8, .05), "neck", .8); [b.bone(k, v + (.1, 7.0, .8), v + (.1, 7.0, 1.1), "head") for k, v in APART.items()]
    EY = np.array((.41, 7.60, .70)); ed = unit((.20, -.02, 1)); b.bone("eyeL", EY, EY + ed * .25, "head"); b.bone("lidL", EY, EY + ed * .3, "head")
    b.bone("hair0", (.1, 8.7, -.1), (.3, 9.6, -.3), "head", .7); b.bone("hair1", (.3, 9.6, -.3), (.95, 11.0, -.6), "hair0", .4); b.bone("fringe", (.1, 8.5, .6), (-.7, 7.4, 1.0), "head", .4)
    b.pair("upper", S, E, "chest", .33); b.pair("fore", E, W, "upper*", .28); b.pair("hand", W, (3.22, 7.0, .42), "fore*", .22); b.pair("paul", (.75, 6.2, 0), (2.2, 6.8, 0), "chest", .4)
    b.pair("thigh", (.38, 3.5, 0), (.98, 1.95, .10), "hips", .36); b.pair("shin", (.98, 1.95, .10), (1.42, .35, -.05), "thigh*", .3)
    # The cape hangs from the shoulders in five strips of three bones each.
    fan = lambda i, r: np.array((math.sin((i - 2) * .47) * r, 6.25 - math.cos((i - 2) * .47) * r, -.62 - .07 * r))
    strips = []
    for i in range(5):
        for j, (r0, r1) in enumerate(((.6, 2.3), (2.3, 3.9), (3.9, 5.6))): n = f"cape{i}{j}"; b.bone(n, fan(i, r0), fan(i, r1), "chest" if j == 0 else f"cape{i}{j-1}", .3); strips.append(n)

    # ---------- Paints ----------
    def ink(p, k=1.0, s=5):                                     # his artist's scratchy pen strokes
        a = p @ A(.55, .83, .1); q = p @ A(.83, -.55, .3); return np.clip(noise(np.stack([a * 1.3, q * 9, p[:, 2] * 2], -1), s) * 1.5 - .35, 0, 1) * k
    def shade(p, n, c, lo, mid, hi, deep, amt=1.0):
        col = mix(flat(p, lo), flat(p, mid), ramp(fbm(p * 1.1, 2, 3) * .5 + .75 * n[:, 1] + .35 * n[:, 2], -.7, .55)); col = mix(col, flat(p, hi), ramp(c, .25, 1.3) * .6 * amt); return mix(col, flat(p, deep), ramp(-c, .12, .8) * .8 * amt)
    rough = lambda p, r: (None, np.full(len(p), r), None)
    goldc = lambda p, n, h, c: (shade(p, n, c, "#c4861c", "#f7c53c", "#fff0a0", "#6a3a08"), (None, np.full(len(p), .28), np.full(len(p), .55)))
    wine = lambda p, n, h, c: (mix(shade(p, n, c, "#4a0d16", "#7c1822", "#c23a3a", "#1c0408"), flat(p, "#26050a"), ink(p, .75)), rough(p, .5))
    skin = lambda p, n, h, c: (shade(p, n, c, "#1b9ad6", "#35c8f4", "#a4f0ff", "#0f4a80"), rough(p, .42))
    glove = lambda p, n, h, c: (mix(shade(p, n, c, "#23348a", "#3f62cc", "#8fb0ff", "#0e1540"), flat(p, "#16206a"), ink(p, .5, 8)), rough(p, .6))
    folds = lambda p, s=0: fbm(p * A(1.4, 3.2, 1.4), 3, 40 + s)

    # ---------- Body ----------
    def trunk(p):
        q = mir(p); d = ell(p, (0, 5.55, 0), (1.02, .88, .60)); d = smin(d, ell(p, (0, 4.35, 0), (.66, .9, .46)), .35); d = smin(d, ell(q, (.42, 5.72, .30), (.46, .36, .30)), .12); return smin(d, cone(q, (0, 6.15, -.02), (1.12, 6.02, -.05), .36, .36), .18)
    hem = lambda p: p[:, 1] - (3.86 + .10 * np.cos(p[:, 0] * 3))
    jacket = lambda p: smax(trunk(p), -hem(p), .05)
    def pink(p, n, h, c):
        col = shade(p, n, c, "#c85cb4", "#f397de", "#ffd2f6", "#6e226c"); f = p[:, 2] > .1
        # The red mark on his chest: a splash that runs.
        x, y = p[:, 0] - .47, p[:, 1] - 5.62; blot = np.hypot(x / .22, y / .26) - 1 + .25 * noise(p * 7, 3)
        for i, (dx, l, w) in enumerate(((-.16, .50, .035), (-.07, .85, .045), (.02, .62, .04), (.10, 1.0, .04), (.17, .45, .032))): blot = np.minimum(blot, np.maximum((np.abs(x - dx + .02 * np.sin(y * 9 + i)) - w * (1 + y / l * .5)) / .07, np.maximum(y, -l - y) / .07))
        k = ramp(-blot, -.12, .08) * f; col = mix(col, mix(flat(p, "#a01226"), flat(p, "#5a0512"), ink(p, 1, 9)), k); seam = ramp(-np.abs(np.abs(p[:, 0]) - .80 - .10 * (p[:, 1] - 5)), -.035, -.01) * (p[:, 1] < 5.5) * .5; return mix(col, flat(p, "#9a3f90"), seam), (None, .55 - .25 * k, None)
    b.piece("jacket", jacket, (-1.8, 3.6, -1), (1.8, 6.8, 1), 1250, pink, ["hips", "spine", "chest"], detail=lambda p, n: .035 * folds(p) * ramp(-np.abs(p[:, 1] - 4.5), -1.0, -.1) + .012 * folds(p * 2, 3), v=.024)
    b.piece("hem", lambda p: smax(np.abs(trunk(p) - .03) - .05, np.abs(hem(p)) - .07, .03), (-1.1, 3.5, -.9), (1.1, 4.2, .9), 260, goldc, "hips", v=.022)
    b.piece("zip", lambda p: smax(np.abs(trunk(p) - .02) - .045, np.maximum(np.abs(p[:, 0]) - .055, np.maximum(3.9 - p[:, 1], -p[:, 2])), .02), (-.2, 3.8, .1), (.2, 6.7, 1), 220, goldc, ["hips", "spine", "chest"], v=.018)
    b.piece("gem", lambda p: (np.abs(p[:, 0]) * 1.0 + np.abs(p[:, 1] - 5.98) * .62 + np.abs(p[:, 2] - .52) * .9 - .155) * .62, (-.3, 5.6, .2), (.3, 6.35, .85), 60, goldc, "chest", v=.016)
    b.piece("collar", lambda p: smax(np.abs(cone(p, (0, 6.1, -.02), (0, 6.62, .0), .46, .40)) - .05, np.maximum(np.abs(p[:, 1] - 6.38) - .24 + .10 * np.abs(p[:, 0]), .05 - np.abs(p[:, 0]) - (p[:, 2] < 0) * 9), .03), (-.8, 5.9, -.8), (.8, 7, .8), 360, pink, "chest", v=.02)
    b.piece("neck", lambda p: cone(p, (0, 6.2, 0), (0, 6.9, .05), .27, .27), (-.4, 5.9, -.4), (.4, 7.2, .5), 90, skin, "neck", v=.03)
    # Trousers and boots.
    leg = lambda p: smin(path(p, [(.36, 3.6, 0), (.98, 1.95, .10), (1.34, .75, -.02)], [.42, .31, .25], .1), ell(p, (.22, 3.72, 0), (.44, .36, .42)), .15)
    rust = lambda p, n, h, c: (mix(mix(shade(p, n, c, "#5c1c12", "#94341f", "#d8693c", "#220806"), flat(p, "#33090a"), ink(p, .9, 11)), flat(p, "#c25a30"), ink(p + 3, .35, 12)), rough(p, .75))
    b.piece("leg", leg, (-.3, .4, -.7), (1.8, 4.2, .8), 620, rust, ["hips", "thigh*", "shin*"], detail=lambda p, n: .035 * folds(p, 5), both=True, k=.14)
    boot = lambda p: smin(cone(p, (1.24, 1.12, 0), (1.42, .35, -.05), .33, .26), smax(ell(p, (1.52, .20, .28), (.30, .27, .62)), .02 - p[:, 1], .04), .12)
    b.piece("boot", boot, (.7, -.1, -.7), (2.1, 1.6, 1.1), 360, wine, "shin*", both=True, v=.026); b.piece("boottop", lambda p: torus(p, (1.24, 1.14, 0), .33, .07, (-.22, 1, 0)), (.7, .8, -.6), (1.8, 1.5, .6), 150, goldc, "shin*", both=True, v=.024)

    # ---------- Arms ----------
    Sa, Ea, Wa = map(np.array, (S, E, W)); fd = unit(Wa - Ea)
    b.piece("arm", lambda p: smin(path(p, [Sa, Ea, Wa - fd * .1], [.36, .27, .25], .08), sph(p, Ea + [.02, -.03, 0], .27), .1), (.6, 4.9, -.7), (3.6, 7, .8), 640, lambda p, n, h, c: (shade(p, n, c, "#c85cb4", "#f397de", "#ffd2f6", "#6e226c"), rough(p, .55)), ["upper*", "fore*"], detail=lambda p, n: .035 * folds(p * A(1.6, 1, 1.6), 9), both=True, k=.12)
    ca, cz = Ea + (Wa - Ea) * .66, Ea + (Wa - Ea) * 1.02; side = unit(np.cross(fd, [0, 0, 1]))
    along = lambda p: (p - ca.astype(F)) @ fd; point = lambda p: .10 * np.abs((p - ca.astype(F)) @ side) * 2.2
    b.piece("cuff", lambda p: smax(np.abs(cone(p, ca, cz, .32, .35)) - .05, np.maximum(-along(p) - .16 + point(p) * 1.2, (p - cz.astype(F)) @ fd), .03), np.minimum(ca, cz) - .6, np.maximum(ca, cz) + .6, 300, wine, "fore*", both=True, v=.022)
    b.piece("chevron", lambda p: smax(np.abs(cone(p, ca, cz, .32, .35)) - .085, np.abs(along(p) + .10 - point(p) * 1.2) - .06, .03), ca - .75, ca + .75, 260, goldc, "fore*", both=True, v=.02)
    # Fists: blue fingerless gloves over cyan fingers, closed round the grips.
    H = Wa + fd * .26; ax = unit((.10, .62, .78)); wr = -fd; w = unit(wr - ax * (wr @ ax)); R = np.stack([ax, w, np.cross(ax, w)], 1).astype(F); s = 5.6
    lo = lambda p: ((p - H.astype(F)) @ R) / s
    palm = lambda q: smin(ell(q, (0, .014, .002), (.050, .030, .040)), cone(q, (0, .02, 0), (0, .066, 0), .031, .027), .02)
    def fingers(q, first=1):
        d = None
        for i in range(4):
            x = (i - 1.5) * .0235; r = (.0136, .0146, .0142, .0126)[i]; pts = [(x, .014, .036), (x*1.02, -.023, .035), (x, -.039, .004), (x*.95, -.022, -.025)]; e = path(q, pts[first:], [r, r*1.03, r, r*.9][first:], .003); d = e if d is None else smin(d, e, .004)
        return np.minimum(d, path(q, [(.04, -.002, -.036), (.022, -.03, -.036), (.004, -.034, -.034)], [.0145, .013, .0115], .004))
    def fist(p): q = lo(p); d = smin(palm(q), fingers(q, 0), .006); return smin(d, path(q, [(.03, .026, -.02), (.04, -.002, -.036)], [.016, .0145], .004), .006) * s
    def hand(p, n, h, c):
        q = lo(p); k = ramp(-fingers(q), -.004, -.002) * ramp(-q[:, 1], -.002, .004); a, o = glove(p, n, h, c); return mix(a, skin(p, n, h, c)[0], k), rough(p, .5)
    b.piece("fist", fist, H - .62, H + .62, 640, hand, "hand*", both=True, v=.018)
    # His ray gun, in his left hand only, held like a pistol: a fat green body with a cyan window on
    # each side, a ringed barrel, a trigger in its guard, and the grip down through his fist.
    # Its own axes: x to the side, y along the barrel, z up. The game needs mz, gx and the muzzle.
    top = ax; mz = unit(fd - top * (fd @ top)); gx = np.cross(mz, top); G = np.stack([gx, mz, top], 1).astype(F); g0 = H + top * .62; big = 1.22
    gl = lambda p: (p - g0.astype(F)) @ G / big; at = lambda v: g0 + G @ np.array(v, float) * big
    print("GUN barrel", mz.round(3), "side", gx.round(3), "muzzle", at((0, 2.05, 0)).round(3), flush=True)
    def gun(name, f, tris, paint, v=.02, lo_=(-.6, -.9, -.7), hi_=(.6, 2.3, .7)):
        K = np.array([at((x, y, z)) for x in (lo_[0], hi_[0]) for y in (lo_[1], hi_[1]) for z in (lo_[2], hi_[2])]); b.piece(name, lambda p: f(gl(p)) * big, K.min(0), K.max(0), tris, paint, "handL", v=v)
    lime = lambda p, n, h, c: (shade(p, n, c, "#2f8f2a", "#6fdc3c", "#dcffa0", "#0f4018"), rough(p, .25))
    shell = lambda q: smin(smin(ell(q, (0, .18, .04), (.31, .72, .36)), cone(q, (0, .7, .04), (0, 1.0, .04), .22, .16), .12), cone(q, (0, -.42, .04), (0, -.72, .06), .16, .07), .10)
    gun("body", lambda q: smax(shell(q), -ell(mir(q), (.36, .22, .06), (.16, .40, .21)), .03), 560, lime)
    gun("fin", lambda q: smax(np.abs(q[:, 0]) - .045, np.maximum(ell(q * A(0, 1, 1), (0, -.10, .34), (1, .46, .26)), .2 - q[:, 2]), .03), 140, goldc)
    gun("glass", lambda q: ell(mir(q), (.19, .22, .06), (.13, .35, .17)), 220, lambda p, n, h, c: (mix(mix(flat(p, "#1fa8e0"), flat(p, "#7cfff1"), ramp(gl(p)[:, 1], -.1, .5)), flat(p, "#ffffff"), ramp(-np.hypot(gl(p)[:, 1] - .36, gl(p)[:, 2] - .13), -.09, -.05)), (np.full(len(p), .45), .08, None)))
    gun("barrel", lambda q: cone(q, (0, .9, .04), (0, 1.78, .04), .125, .095), 160, lime)
    gun("rings", lambda q: np.minimum.reduce([smax(np.hypot(q[:, 0], q[:, 2] - .04) - r, np.abs(q[:, 1] - y) - .045, .03) for y, r in ((1.04, .27), (1.26, .23), (1.48, .19))]), 420, goldc, v=.018)
    gun("muzzle", lambda q: smin(torus(q, (0, 1.86, .04), .125, .062, (0, 1, 0)), sph(q, (0, 1.82, .04), .085), .02), 170, lambda p, n, h, c: (flat(p, "#ff7a3a"), (np.full(len(p), .8), .3, None)), v=.016)
    gun("sight", lambda q: np.minimum(cone(q, (0, 1.48, .2), (0, 1.48, .34), .035, .03), sph(q, (0, 1.48, .36), .05)), 70, goldc, v=.016)
    gun("guard", lambda q: smax(torus(q, (0, .24, -.36), .185, .036, (1, 0, 0)), q[:, 2] + .16, .02), 150, goldc, v=.016)
    gun("trigger", lambda q: path(q, [(0, .20, -.22), (0, .25, -.34), (0, .20, -.44)], [.04, .035, .025], .01), 50, goldc, v=.014)
    gun("grip", lambda q: cone(q, (0, -.02, -.2), (0, -.02, -.98), .13, .12), 120, wine, lo_=(-.4, -.4, -1.4), hi_=(.4, .4, .1))
    gun("butt", lambda q: ell(q, (0, -.03, -1.02), (.16, .18, .08)), 80, goldc, lo_=(-.4, -.4, -1.4), hi_=(.4, .4, -.7))

    # ---------- Pauldrons: a slice of melon on each shoulder, its tip flung up ----------
    pc = np.array((1.42, 6.42, 0)); u = unit((.90, .44, 0)); vv = np.array((-u[1], u[0], 0)); P = np.stack([u, vv, [0, 0, 1]], 1).astype(F); pl = lambda p: (p - pc.astype(F)) @ P
    top = lambda q: q[:, 1] - .06 - .26 * np.clip(q[:, 0], -1, 2) ** 2 * np.sign(q[:, 0])
    wedge = lambda q, g=0: smax(ell(q, (0, .10, 0), (1.18 + g, .74 + g, .74 + g * .6)), top(q), .03)
    b.piece("pauldron", lambda p: wedge(pl(p)), pc - [1.5, 1.2, 1.1], pc + [1.6, 1.4, 1.1], 420, wine, "paul*", both=True, v=.024)
    b.piece("rim", lambda p: smax(wedge(pl(p), .06), 1.0 - np.hypot(pl(p)[:, 0] / 1.05, (pl(p)[:, 1] - .10) / .62), .04) , pc - [1.5, 1.2, 1.1], pc + [1.6, 1.4, 1.1], 420, goldc, "paul*", both=True, v=.024)

    # ---------- Head ----------
    def skull(p):
        d = ell(p, (0, 7.62, .02), (.88, .92, .86)); d = smin(d, ell(p, (0, 6.98, .30), (.50, .42, .50)), .30); return smin(d, sph(p, (.02, 7.22, .90), .05), .06)
    mouth = np.array((.10, 7.00))
    def tilt(p, a): x, y = p[:, 0] - mouth[0], p[:, 1] - mouth[1]; return x * math.cos(a) + y * math.sin(a), -x * math.sin(a) + y * math.cos(a)
    def smile(p, g=0): x, y = tilt(p, .22); return np.maximum((-.19 + 1.05 * x * x) - y, y - (.13 + .38 * x * x)) * .75 - g
    def snarl(p, g=0): x, y = tilt(p, .10); y = y + .75 * x * x - .03 - .035 * np.sin(x * 9); return np.maximum(np.abs(x) - .37, np.abs(y) - (.135 - .25 * x * x)) - g
    def domino(p):                                              # his mask, seen from the front
        x, y = p[:, 0], p[:, 1]; return np.maximum(y - (7.98 + .10 * np.abs(x)), (7.30 + .16 * np.exp(-(x / .16) ** 2) - .06 * np.sin(np.abs(x) * 7)) - y)
    def face(p, n, h, c):
        a, o = skin(p, n, h, c); k = ramp(-domino(p), -.02, .01) * (p[:, 2] > -.2); return mix(a, wine(p, n, h, c)[0], k), rough(p, .42)
    b.piece("head", lambda p: smax(skull(p), -sph(p, EY + ed * .05, .235), .03), (-1.1, 6.3, -1.1), (1.1, 8.8, 1.2), 900, face, "head", v=.02, detail=lambda p, n: .035 * ramp(-domino(p), -.03, .0) * (p[:, 2] > -.2))
    onface = lambda p, lift, thick: np.abs(skull(p) - lift) - thick
    def teeth(shape, a, split):
        def paint(p, n, h, c):
            x, y = tilt(p, a); line = ramp(-np.abs(((x * 6.4 + .5) % 1) - .5), -.10, -.055)
            if split: line = np.maximum(line, ramp(-np.abs(y + .75 * x * x - .03 - .035 * np.sin(x * 9)), -.024, -.012))
            return mix(mix(flat(p, "#ffffff"), flat(p, "#d8d4ee"), ramp(-n[:, 1], .1, .8)), flat(p, "#2a0a24"), line), (np.full(len(p), .10) * (1 - line), .2, None)
        return paint
    dark = lambda p, n, h, c: (flat(p, "#1c0716"), rough(p, .6)); lo3, hi3 = A(-.75, 6.5, .2), A(.95, 7.6, 1.3)
    for nm, sh, a, sp in (("grin", smile, .22, False), ("grit", snarl, .10, True)):
        o = APART[nm]; tooth = teeth(sh, a, sp); b.piece(nm, lambda p: smax(onface(p - o, .012, .022), sh(p - o, .042), .015), lo3 + o, hi3 + o, 200, dark, nm, v=.014); b.piece(nm, lambda p: smax(onface(p - o, .035, .028), sh(p - o), .02), lo3 + o, hi3 + o, 260, lambda p, n, h, c: tooth(p - o, n, h, c), nm, v=.012)
    # The one eye that shows: gold, with a red iris, under a hard lid.
    er = np.cross([0, 1, 0], ed); er = er / np.linalg.norm(er); eu = np.cross(ed, er)
    def eye(p, n, h, c):
        q = (p - EY.astype(F)) / .25; a = np.arccos(np.clip(q @ ed, -1, 1)); col = mix(flat(p, "#ffe27a"), flat(p, "#e09a20"), ramp(a, .7, 1.4)); col = mix(col, flat(p, "#e8202c"), ramp(-a, -.46, -.41)); col = mix(col, flat(p, "#5a0410"), np.clip(1 - np.abs(a - .44) / .05, 0, 1)); col = mix(col, flat(p, "#1a0206"), ramp(-a, -.21, -.16))
        return mix(col, flat(p, "#ffffff"), ramp(-np.hypot(q @ er + .16, q @ eu - .22), -.11, -.07)), (np.where(a < .46, .75, .5), .15, None)
    b.piece("eye", lambda p: sph(p, EY, .25), EY - .33, EY + .33, 260, eye, "eyeL", v=.016)
    cut = unit(eu * math.cos(.50) + er * -math.sin(.50) * -1)
    def lid(p): q = p - EY.astype(F); return smax(smax(np.abs(L(q) - .272) - .026, -(q @ cut.astype(F) - .075), .015), -(q @ ed + .12), .015)
    b.piece("lid", lid, EY - .4, EY + .4, 300, wine, "lidL", v=.014)
    b.piece("brow", lambda p: path(p, [(.12, 7.70, .98), (.45, 7.93, .92), (.86, 8.10, .58)], [.035, .075, .03], .02), (-.1, 7.4, .3), (1.1, 8.3, 1.2), 110, wine, "head", v=.016)

    # ---------- Hair ----------
    # Each lock is a curved flame, flattened from front to back; together they are one mass.
    def lock(pts, r0, n=9, pw=1.0, thin=1.0): return horn(pts, r0, .012, n, pw)
    crest = [lock([(0, 8.35, -.15), (.10, 9.35, -.28), (.42, 10.25, -.45), (1.10, 11.45, -.60)], 1.12, 12, .80), lock([(-.45, 8.55, -.05), (-.58, 9.40, -.12), (-.30, 10.35, -.25)], .70, 9, .85), lock([(.55, 8.6, -.25), (.95, 9.35, -.42), (1.45, 10.30, -.60)], .74, 9, .85)]
    sides = [lock([(.72, 8.25, -.35), (1.25, 8.75, -.5), (1.62, 9.45, -.62)], .52), lock([(.82, 7.75, -.35), (1.35, 7.95, -.5), (1.86, 8.50, -.6)], .44), lock([(.80, 7.35, -.45), (1.22, 7.15, -.55), (1.66, 7.30, -.6)], .38), lock([(.45, 7.2, -.65), (.72, 6.65, -.85), (1.22, 6.42, -.85)], .42), lock([(-.2, 7.2, -.7), (-.25, 6.55, -.95), (.1, 6.1, -1.0)], .42), lock([(-.78, 7.8, -.3), (-1.28, 7.78, -.42), (-1.68, 8.12, -.5)], .42), lock([(-.72, 7.4, -.42), (-1.08, 7.0, -.5), (-1.42, 7.0, -.5)], .36)]
    bangs = [lock([(.05, 8.55, .45), (-.55, 8.25, .82), (-.98, 7.66, .72), (-1.20, 7.08, .62)], .50, 9, .85), lock([(.10, 8.55, .50), (-.35, 8.22, .92), (-.64, 7.76, .98), (-.72, 7.22, .92)], .50, 9, .85), lock([(.12, 8.50, .52), (-.10, 8.20, .95), (-.26, 7.86, 1.04), (-.24, 7.46, 1.06)], .46, 9, .85), lock([(.2, 8.5, .5), (.28, 8.25, .88), (.30, 7.98, 1.0), (.22, 7.74, 1.06)], .36), lock([(.35, 8.45, .45), (.62, 8.25, .72), (.86, 7.92, .68), (.98, 7.52, .60)], .40, 9, .85)]
    cap = lambda p: smax(ell(p, (0, 7.92, -.14), (1.06, .98, 1.04)), -np.maximum(.22 - p[:, 2], p[:, 1] - 8.12), .08)
    hair = lambda p: blend(.04, cap(p), *[f(p) for f in crest + sides + bangs])
    root = A(.12, 8.35, .25)
    def green(p, n, h, c):
        t = np.clip((p[:, 1] - 7.0) / 4.2, 0, 1); col = mix(flat(p, "#22904a"), flat(p, "#5fdc62"), ramp(t + .35 * n[:, 1] + .25 * n[:, 2], .0, .8)); col = mix(col, flat(p, "#c4ff8c"), ramp(h, .008, .03) * .5 + ramp(c, .5, 1.6) * .35); col = mix(col, flat(p, "#1c6a4c"), ramp(-h, .006, .03) * .7); return mix(col, flat(p, "#0f4236"), ramp(-c, .25, 1.2) * .6), rough(p, .5)
    b.piece("hair", hair, (-2, 5.9, -1.6), (2.2, 11.7, 1.5), 2300, green, ["head", "hair0", "hair1", "fringe"], v=.028, k=.16, detail=lambda p, n: .030 * comb(p, b.tris, n, lambda q: q - root, 3.0, 60))
    # The thin blue band over his hair, its gold diamond, and gold ears with round pieces over them.
    tie = lambda p: (p[:, 1] - 8.72) * .42 - (p[:, 2] - .62) * .9 + 0; smooth = lambda p: smin(ell(p, (0, 7.92, -.10), (1.10, 1.08, 1.12)), hair(p), .25)
    b.piece("band", lambda p: smax(np.abs(smooth(p) - .03) - .05, np.maximum(np.abs(tie(p)) - .055, 7.55 - p[:, 1]), .02), (-1.7, 7.3, -.8), (1.7, 9.3, 1.6), 420, lambda p, n, h, c: (shade(p, n, c, "#2a86c8", "#6fd8ff", "#e0fbff", "#123a70"), rough(p, .25)), "head", v=.02)
    k = np.array((.05, 8.72, .62)); d = unit((0, .55, .83))
    while float(smooth((k[None]).astype(F))[0]) < .06: k = k + d * .02
    bu = np.cross(d, [1, 0, 0]); bu = bu if bu[1] > 0 else -bu
    b.piece("diamond", lambda p: (np.abs(p[:, 0] - k[0]) * 1.0 + np.abs((p - k.astype(F)) @ bu.astype(F)) * .68 + np.abs((p - k.astype(F)) @ d.astype(F)) * 1.1 - .20) * .6, k - .4, k + .4, 60, goldc, "head", v=.016)
    b.piece("ear", lambda p: smin(horn([(.86, 7.45, .10), (1.35, 7.62, .02), (1.98, 8.02, -.22)], .20, .012, 7)(p), ell(p, (1.0, 7.42, .12), (.17, .27, .27)), .04), (.5, 6.9, -.6), (2.3, 8.4, .7), 260, goldc, "head", both=True, v=.02)

    # ---------- Cape ----------
    def sheet(p):
        x, y = p[:, 0], 6.45 - p[:, 1]; r = np.hypot(x, y); a = np.arctan2(x, y); f = r / 5.6
        z = -.55 - .05 * r - .22 * f * (a / 1.1) ** 2 * -2.2 + (.05 + .24 * f) * np.sin(a * 10.5 + .5) + .07 * f * np.sin(a * 23 + r); return x, y, r, a, f, z
    def cape(p):
        x, y, r, a, f, z = sheet(p); s = np.abs(a)
        teeth_ = np.abs(((a * 5.1 + .13 * np.sin(a * 13) + .5) % 1) - .5) * 2; edge = 4.55 + .95 * ramp(s, .15, .95) + .75 * teeth_ ** 1.4 * (.6 + .5 * np.sin(a * 7.3 + 1)) + .10 * noise(np.stack([a * 16, r * 0, a * 0], -1), 5)
        d = np.maximum(r - edge, (s - 1.13 - .05 * np.sin(r * 4)) * np.maximum(r, .3)); d = np.maximum(d, .35 - y)
        for ha, hr, hs in ((-.75, 3.9, .13), (.52, 4.4, .10)): d = np.maximum(d, hs - np.hypot((a - ha) * r * 1.5, r - hr))      # moth holes and tears
        return np.maximum(np.abs(p[:, 2] - z) - .032, d) * .62
    def cloth(p, n, h, c):
        x, y, r, a, f, z = sheet(p); fold = np.sin(a * 10.5 + .5); front = n[:, 2] > 0
        col = mix(flat(p, "#0b6a4e"), flat(p, "#26bd7c"), ramp(fold + .5 * f, -.9, 1.1)); col = np.where(front[:, None], col, mix(flat(p, "#3f9f55"), flat(p, "#86e07a"), ramp(-fold, -.9, 1))); pen = ramp(-np.abs(((a * 6.3 + .06 * np.sin(r * 2)) % 1) - .5), -.030 - 0 * r, -.012) * ramp(noise(np.stack([a * 4, r * .9, a * 0], -1), 6), -.35, .0)
        col = mix(col, flat(p, "#0a4438"), pen * .8); col = mix(col, flat(p, "#0b3f38"), ramp(-r, -2.6, -.9) * .6); edge = ramp(r, 4.6, 5.9); return mix(col, flat(p, "#7ce88a"), edge * .35), rough(p, .8)
    b.piece("cape", cape, (-6.0, .3, -2.2), (6.0, 6.3, 1.0), 2400, cloth, strips, v=.034, k=.30)
