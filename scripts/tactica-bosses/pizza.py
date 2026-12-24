"""The bin's boss: a slice of pizza with a temper. The point of the slice is his jaw."""
from kit import *
from face import *

def build(b):
    b.bone("root", (0, -2, -.6), (0, -1, -.6)); b.bone("low", (0, 1.9, 0), (0, 2.8, 0), "root", .6); b.bone("mid", (0, 2.8, 0), (0, 4.2, 0), "low", .8); b.bone("top", (0, 4.2, 0), (0, 5.6, 0), "mid", .8)
    b.bone("jaw", (0, 1.95, -.15), (0, -1.4, .1), "root", .5)
    W = lambda y: 3.42 * np.clip((y + 1.75) / 6.6, 0, 1.05) ** .93          # half width at a height
    bow = lambda x, y: .30 * (1 - (x / 3.4) ** 2) + .035 * np.clip(y - 2.5, 0, 9) ** 2     # the slice bellies toward you, and curls over at the top
    def slab(p, grow, z0, z1, wav=0):
        x, y = np.abs(p[:, 0]), p[:, 1]; w = W(y) + grow + wav * (np.sin(y * 4.3 + 1.2 * np.sign(p[:, 0])) * .6 + .4 * np.sin(y * 9.1))
        side = (x - w) * .9; z = p[:, 2] - bow(p[:, 0], y); mid, half = (z0 + z1) / 2, (z1 - z0) / 2
        return smax(smax(side, np.abs(z - mid) - half, .16), -(y + 1.72 + 0 * x), .25)
    top = lambda p: p[:, 1] - 4.95
    # The mouth: a wide crooked grin cut right into him.
    def grin(p, g=0):
        x, y = p[:, 0], p[:, 1]; up = 2.02 + .20 * (x / 1.7) ** 2 + .06 * np.sin(x * 3 + 1); dn = 1.70 - .55 * np.clip(1 - (x / 1.75) ** 2, 0, 1) ** .8
        return np.maximum(np.maximum(y - up, dn - y), np.abs(x) - 1.78) * .8 - g
    maw = lambda p, g=0: smax(grin(p, g), -(p[:, 2] + .10), .08)
    split = lambda p: 1.86 + .17 * (p[:, 0] / 1.7) ** 2                          # above: head; below: jaw
    drips = [(-2.95, 3.55, .55, .17), (-2.35, 2.35, .75, .15), (2.75, 3.1, .8, .18), (2.1, 1.95, .5, .13), (-3.2, 4.3, .4, .15), (3.2, 4.15, .55, .16)]
    def cheese(p):
        d = slab(p, .02, .02, .34, .10)
        d = smin(d, -(-slab(p, -.35, .1, .42, .1)), .1)
        # Folds of cheese round the mouth, and cheeks bunched up by the sneer.
        q = mir(p); d = smin(d, path(q, [(0, 2.22, .50), (.9, 2.27, .47), (1.75, 2.50, .34), (2.0, 2.2, .22)], [.15, .19, .24, .10], .08), .16)
        d = smin(d, ell(q, (1.75, 2.72, .32), (.55, .34, .32), euler(z=.5)), .22)
        d = smin(d, path(q, [(0, .98, .50), (.7, 1.10, .46), (1.45, 1.55, .32)], [.13, .15, .12], .08), .14)
        d = smin(d, ell(p, (.02, 2.95, .55), (.26, .40, .22)), .2)                 # a lump of a nose
        # Sockets for the eyes.
        d = smax(d, -ell(q, (1.18, 3.42, .62), (.60, .56, .34)), .12)
        return smax(d, top(p), .12)
    def dough(p): return smax(slab(p, .05, -.34, .10, .04), top(p), .1)
    n3 = lambda p, s: fbm(p * s, 3)
    def cheese_paint(p, n, h, c):
        a = n3(p, 1.3); b2 = n3(p + 7, 3.1); col = mix(flat(p, "#ffb91f"), flat(p, "#ffe58a"), ramp(a, -.25, .45)); col = mix(col, flat(p, "#e8791c"), ramp(b2, .12, .55) * .75)
        k, k2, i = cells(p * 1.45, 5); spot = ramp(-k, -.36, -.12) * (i > .45); col = mix(col, flat(p, "#a8480f"), spot * .72); col = mix(col, flat(p, "#4c1a08"), ramp(-k, -.17, -.05) * (i > .72) * .8)
        edge = ramp(np.abs(p[:, 0]) - W(p[:, 1]), -.22, .02) * (p[:, 1] < 4.7); col = mix(col, flat(p, "#d9551a"), edge * .55)
        col = mix(col, flat(p, "#c2331a"), ramp(-c, .25, 1.0) * .55); col = mix(col, flat(p, "#ffe9a0"), ramp(c, .35, 1.3) * .6)
        g = grin(p); col = mix(col, flat(p, "#8c1d12"), ramp(-g, -.16, .02) * .9); return col, (None, .30 + .22 * ramp(b2, -.2, .5) + .2 * spot, None)
    cheese_bump = lambda p, n: .030 * n3(p, 2.6) + .016 * n3(p, 7) - .02 * ramp(-cells(p * 1.45, 5)[0], -.3, -.1)
    def dough_paint(p, n, h, c):
        a = n3(p, 2.2); col = mix(flat(p, "#d99a4c"), flat(p, "#8a4b1c"), ramp(a, -.1, .5)); return mix(col, flat(p, "#b3301a"), ramp(p[:, 2] - bow(p[:, 0], p[:, 1]), -.02, .1) * .85), (None, np.full(len(p), .85), None)
    lo, hi = (-3.9, -2.1, -.7), (3.9, 5.5, 1.6); up = ["low", "mid", "top"]
    cut = lambda f, s: (lambda p: smax(smax(f(p), -maw(p, .02), .07), s * (split(p) - p[:, 1]) + .012, .03))
    b.piece("face", cut(cheese, 1), (lo[0], 1.6, lo[2]), hi, 3400, cheese_paint, up, detail=cheese_bump, k=.5)
    def hang(p):
        d = None
        for x, y, l, r in drips:
            z = float(bow(np.array([x], F), np.array([y], F))[0]) + .16
            e = path(p, [(x * .90, y + .42, z - .02), (x * .99, y - .05, z + .14), (x * 1.01, y - l, z + .14)], [r * 1.9, r * .85, r * 1.1], .06); d = e if d is None else np.minimum(d, e)
        return d
    b.piece("drip", hang, (-3.9, .9, -.4), (3.9, 5, 1.2), 420, cheese_paint, up, k=.5)
    b.piece("chin", cut(cheese, -1), lo, (3.9, 2.3, 1.2), 1300, cheese_paint, "jaw", detail=cheese_bump)
    b.piece("base", cut(dough, 1), (lo[0], 1.6, lo[2]), hi, 700, dough_paint, up, detail=lambda p, n: .03 * n3(p, 3), k=.5)
    b.piece("chinbase", cut(dough, -1), lo, (3.9, 2.3, 1.2), 300, dough_paint, "jaw", detail=lambda p, n: .03 * n3(p, 3))
    # Inside the mouth, a tongue, and crooked teeth.
    b.piece("throat", lambda p: ell(p, (0, 1.72, -.18), (1.72, .62, .16)), (-1.9, .9, -.5), (1.9, 2.6, .2), 160, lambda p, n, h, c: (mix(flat(p, "#4a0a0c"), flat(p, "#120203"), ramp(-np.abs(p[:, 0]), -1.5, -.4)), (.10 * np.ones(len(p)), .5, None)), "low")
    ton = curve([(0, 1.45, -.05), (.05, 1.42, .25), (.12, 1.18, .60), (.2, .86, .74)], 8)
    b.bone("tongue", (0, 1.42, .1), (.2, .9, .7), "jaw", .3)
    b.piece("tongue", lambda p: smax(path((p - A(.08, 0, 0)) * A(.52, 1, 1) + A(.05, 0, 0), ton, np.linspace(.20, .13, 9), .05), -path(p, ton + np.array([0, .24, .14]), [.10] * 9), .08), (-.9, .4, -.4), (1.1, 1.9, 1.1), 420, lambda p, n, h, c: (mix(flat(p, "#e0484e"), flat(p, "#8a1420"), ramp(-c, .1, .9)), (None, np.full(len(p), .22), None)), ["jaw", "tongue"], k=.12)
    teeth = [(-1.42, .34, .12), (-1.08, .46, .15), (-.70, .34, .14), (-.33, .30, .13), (.05, .36, .14), (.44, .30, .13), (.80, .42, .15), (1.14, .54, .16), (1.45, .32, .12)]
    for i, (x, l, r) in enumerate(teeth):
        y = 2.10 + .2 * (x / 1.7) ** 2; t = tooth([(x, y, .26), (x + .02, y - l * .5, .36), (x * .97, y - l, .33)], r); b.piece("tooth", t, (x - .3, y - l - .2, 0), (x + .3, y + .3, .7), 70, ivory(y0=y - .02), "low", v=.02)
    for x, l, r in [(-1.15, .40, .14), (-.74, .26, .12), (-.36, .30, .12), (.42, .28, .12), (.86, .46, .15), (1.22, .28, .11)]:
        y = 1.60 - .52 * (1 - (x / 1.75) ** 2) ** .8; t = tooth([(x, y - .08, .26), (x * 1.02, y + l * .5, .37), (x, y + l, .33)], r); b.piece("tooth", t, (x - .3, y - .4, 0), (x + .3, y + l + .2, .7), 70, ivory(y0=y + .02, down=False), "jaw", v=.02)
    # Strings of cheese from lip to lip: the top end follows his face, the bottom his jaw.
    for x, r in [(-1.28, .045), (-.52, .06), (.62, .04), (1.3, .055)]:
        y1 = 1.68 - .52 * (1 - (x / 1.75) ** 2) ** .8; pts = [(x, 2.12, .44), (x + .03, 1.8, .47), (x + .05, y1 - .08, .43)]
        def wt(p, side, y1=y1): t = ramp(p[:, 1], y1 - .05, 2.12); return {"low": t, "jaw": 1 - t}
        b.piece("string", lambda p: path(p, curve(pts, 6), [r*2.4, r*1.3, r, r*.8, r, r*1.4, r*2.4], .02), (x - .3, y1 - .4, .1), (x + .35, 2.4, .8), 90, lambda p, n, h, c: (flat(p, "#ffcf55"), (None, np.full(len(p), .25), None)), "low", v=.02, weigh=wt)
    # The crust: a fat, blistered roll slumped over his brow.
    roll = curve([(-3.72, 4.50, .25), (-2.9, 4.98, .52), (-1.5, 5.26, .80), (0, 5.36, .90), (1.5, 5.28, .80), (2.9, 4.95, .52), (3.72, 4.46, .25)], 18); rr = .56 + .07 * np.sin(np.arange(19) * 1.9) ; rr[0] = rr[-1] = .42
    blis = [(-2.55, 5.42, .75, .40), (-1.0, 5.80, .92, .34), (.55, 5.72, 1.18, .44), (2.05, 5.58, .85, .36), (3.2, 5.08, .62, .32), (-3.35, 4.95, .55, .28), (-1.75, 5.2, 1.18, .24), (1.35, 5.1, 1.28, .22)]
    def crust(p):
        d = path(p, roll, rr, .12)
        for x, y, z, r in blis: d = smin(d, ell(p, (x, y, z), (r * 1.2, r * .85, r)), .14)
        return d
    def crust_paint(p, n, h, c):
        a = n3(p, 1.6); up2 = ramp(n[:, 1] + .3 * n[:, 2] + .5 * a, .1, 1.15); col = mix(flat(p, "#e3a24e"), flat(p, "#b4632a"), up2); k, _, i = cells(p * 1.1, 9)
        col = mix(col, flat(p, "#4a1d0a"), ramp(up2 + .5 * a, .75, 1.2) * .9); col = mix(col, flat(p, "#f8d08a"), ramp(c, .4, 1.6) * .5); return mix(col, flat(p, "#7a3412"), ramp(-c, .2, 1) * .6), (None, np.full(len(p), .72), None)
    b.piece("crust", crust, (-4.4, 3.8, -.5), (4.4, 6.5, 2), 2300, crust_paint, ["mid", "top"], detail=lambda p, n: .035 * n3(p, 3) + .018 * n3(p, 9), k=.5)
    # Pepperoni cupped round his eyes, with charred rims.
    def pep_paint(cx, cy):
        def f(p, n, h, c):
            r = np.hypot(p[:, 0] - cx, p[:, 1] - cy); k, _, i = cells(p * 6, 3); col = mix(flat(p, "#c22a1c"), flat(p, "#8e1512"), ramp(n3(p, 2), -.3, .4)); col = mix(col, flat(p, "#f07a5a"), ramp(-k, -.3, -.1) * (i > .6) * .7)
            return mix(col, flat(p, "#3a0a08"), ramp(c, .3, 1.2) * .75), (None, .30 + .2 * ramp(c, 0, 1), None)
        return f
    def cup(c, R, th, tilt, depth=.5):
        c = np.array(c); rot = euler(*tilt)
        def f(p):
            q = (p - c.astype(F)) @ rot.astype(F); r = np.hypot(q[:, 0], q[:, 1]); wob = .05 * np.sin(np.arctan2(q[:, 1], q[:, 0]) * 3 + 1); z = q[:, 2] - depth * (r / R) ** 3
            return smax(np.abs(z) - th, r - R * (1 + wob), th * 1.2) * .7
        return f
    b.piece("socket", cup((1.18, 3.42, .50), .86, .075, (-.05, .16, 0)), (.1, 2.3, .1), (2.3, 4.6, 1.5), 620, pep_paint(1.18, 3.42), ["low", "mid", "top"], both=True, k=.5)
    eye(b, None, (1.18, 3.42, .74), .54, (.05, -.04, 1), "#ff7a10", "mid", slant=.48, drop=.16, lid=lambda p, n, h, c: cheese_paint(p, n, h, c))
    # Brows of burnt crust, one for each temper.
    b.pair("brow", (.55, 3.86, 1.28), (1.95, 4.42, 1.1), "mid")
    b.piece("brow", lambda p: smin(path(p, curve([(.42, 3.78, 1.34), (1.1, 4.02, 1.42), (1.75, 4.36, 1.28), (2.05, 4.50, 1.08)], 8), [.17, .21, .24, .25, .24, .22, .19, .15, .10], .06), ell(p, (.95, 4.1, 1.42), (.22, .16, .16)), .08), (.05, 3.4, .8), (2.5, 4.9, 1.8), 420, crust_paint, "brow*", detail=lambda p, n: .03 * n3(p, 5), both=True, v=.024)
    # The toppings.
    for c, R, t, bn in [((2.38, 4.18, .42), .46, (-.1, .3, 0), "top"), ((-2.45, 4.05, .42), .50, (-.05, -.3, .4), "top"), ((.34, .30, .66), .44, (-.08, .1, 0), "jaw")]:
        b.piece("pep", cup(c, R, .06, t, .22), np.array(c) - R * 1.4, np.array(c) + R * 1.4, 170, pep_paint(c[0], c[1]), bn, v=.024)
    green = lambda p, n, h, c: (mix(flat(p, "#4e9a2e"), flat(p, "#bfe06a"), ramp(c, 0, 1.2)), (None, np.full(len(p), .25), None)); dark = lambda p, n, h, c: (mix(flat(p, "#221a26"), flat(p, "#6a5a6e"), ramp(c, .2, 1.2)), (None, np.full(len(p), .2), None))
    for c, bn in [((-2.22, 3.02, .56), "mid"), ((2.38, 3.2, .52), "mid"), ((-.62, .74, .66), "jaw"), ((.62, 4.62, .92), "top")]: b.piece("olive", lambda p, c=c: torus(p, c, .15, .072, (.1, 0, 1), .8), np.array(c) - .3, np.array(c) + .3, 120, dark, bn, v=.018)
    b.piece("pepper", lambda p: path(p, curve([(-1.35, 4.62, .72), (-1.2, 4.42, .86), (-.85, 4.44, .92), (-.72, 4.68, .86)], 8), [.085] * 9, .02), (-1.7, 4.1, .4), (-.4, 5, 1.2), 160, green, "top", v=.02)
    b.piece("pepper", lambda p: path(p, curve([(1.55, 2.62, .74), (1.85, 2.48, .72), (2.15, 2.62, .62), (2.22, 2.88, .56)], 8), [.075] * 9, .02), (.9, 2, .2), (2.4, 3.1, 1), 160, green, "low", v=.02)
    b.piece("pepper", lambda p: path(p, curve([(-.42, -.22, .64), (-.12, -.52, .66), (.2, -.4, .66)], 6), [.07] * 7, .02), (-.7, -.9, .1), (.5, 0, .7), 110, green, "jaw", v=.02)
    # Arms of melted cheese: seven links each, laid along a curve by the game.
    X0, X1, N = 2.5, 6.4, 7; y, z = 3.0, .1; step = (X1 - X0) / N
    for i in range(N): b.pair(f"arm{i}", (X0 + i * step, y, z), (X0 + (i + 1) * step, y, z), "root", .2)
    b.pair("hand", (X1, y, z), (X1 + .5, y, z), "root"); b.pair("fing", (X1 + .62, y, z), (X1 + 1.2, y, z), "hand*", .1); b.pair("tips", (X1 + 1.05, y - .04, z), (X1 + 1.5, y - .2, z), "fing*", .1); b.pair("thumb", (X1 + .25, y, z + .35), (X1 + .6, y, z + .75), "hand*", .1)
    def arm(p):
        u = np.clip((p[:, 0] - X0) / (X1 - X0), 0, 1); r = .50 - .27 * u ** .8 + .035 * np.sin(u * 17); q = np.stack([p[:, 1] - y, p[:, 2] - z], -1); d = np.maximum(L(q) - r, np.maximum(X0 - .3 - p[:, 0], p[:, 0] - X1 - .1)) * .85
        for x, l, rr2 in [(3.1, .62, .09), (3.75, .38, .07), (4.35, .58, .075), (4.95, .34, .06), (5.6, .46, .06)]: d = smin(d, path(p, [(x, y - .15, z), (x, y - .38, z), (x, y - .3 - l, z)], [rr2 * 1.9, rr2 * .7, rr2 * 1.15], .04), .10)
        return d
    b.piece("arm", arm, (X0 - .5, 1.6, -.7), (X1 + .3, 3.8, .9), 900, cheese_paint, [f"arm{i}*" for i in range(N)], detail=lambda p, n: .02 * n3(p, 4), k=.16, both=True)
    def hand(p):
        d = ell(p, (X1 + .32, y, z), (.44, .25, .40))
        for i, (dz, l) in enumerate([(-.29, .86), (0, 1.0), (.27, .88)]):
            d = smin(d, path(p, [(X1 + .5, y, z + dz), (X1 + .5 + l * .5, y + .07, z + dz * 1.25), (X1 + .5 + l, y - .12, z + dz * 1.3)], [.155, .14, .125], .05), .07)
        d = smin(d, path(p, [(X1 + .2, y - .02, z + .28), (X1 + .42, y - .02, z + .62), (X1 + .74, y - .1, z + .82)], [.16, .14, .115], .05), .08)
        for x, dz, l in [(X1 + 1.42, 0, .36), (X1 + 1.0, -.36, .28), (X1 + .3, .1, .46)]: d = smin(d, path(p, [(x, y - .1, z + dz), (x, y - .26, z + dz), (x, y - .22 - l, z + dz)], [.09, .035, .062], .03), .06)
        return d
    b.piece("hand", hand, (X1 - .4, 2.1, -.8), (X1 + 1.9, 3.5, 1.3), 900, cheese_paint, ["hand*", "fing*", "tips*", "thumb*"], detail=lambda p, n: .012 * n3(p, 5), k=.07, both=True, v=.024)
LOOK = dict(mid=(0, 2.4, 0), tall=17, size=(1000, 560))
