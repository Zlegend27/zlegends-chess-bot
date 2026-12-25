"""The icy lake's boss: a polar bear, up on his hind legs, ice grown into his back."""
from kit import *
from face import *
LOOK = dict(mid=(0, 3.9, 0), tall=8.8, size=(720, 720), rim="#7ab8ff", key="#fff2e0")

def crystal(a, b, r, seed=0):
    """A six-sided spike of ice."""
    a, b = np.array(a, float), np.array(b, float); d = unit(b - a); l = np.linalg.norm(b - a); s = unit(np.cross(d, [.3, .1, 1])); t = np.cross(d, s); an = [(i + .3 * math.sin(i * 7 + seed)) * math.pi / 3 for i in range(6)]
    N = np.array([s * math.cos(x) + t * math.sin(x) for x in an], F); o = a.astype(F)
    def f(p):
        q = p - o; h = q @ d; side = (q @ N.T).max(-1); return np.maximum(np.maximum(side - r, (side + (h - l) * .42) * .92), -h - r) * .9
    return f

def build(b):
    b.bone("root", (0, 0, 0), (0, 1, 0)); b.bone("hips", (0, 1.9, 0), (0, 2.9, .1), "root", 1.0); b.bone("spine", (0, 2.9, .1), (0, 4.2, .05), "hips", 1.1); b.bone("chest", (0, 4.2, .05), (0, 5.3, .05), "spine", 1.15)
    b.bone("neck", (0, 5.3, .15), (0, 6.15, .65), "chest", .8); b.bone("head", (0, 6.2, .75), (0, 6.4, 1.8), "neck", .7); b.bone("jaw", (0, 5.98, 1.05), (0, 5.45, 2.3), "head", .3)
    b.pair("ear", (.72, 7.02, .62), (.86, 7.42, .6), "head", .15)
    b.pair("upper", (1.65, 4.95, .05), (2.62, 3.62, .15), "chest", .62); b.pair("fore", (2.62, 3.62, .15), (3.02, 2.25, 1.0), "upper*", .5); b.pair("paw", (3.02, 2.25, 1.0), (3.1, 1.7, 1.5), "fore*", .45); b.pair("claw", (3.1, 1.72, 1.62), (3.12, 1.42, 2.2), "paw*", .2)
    b.pair("thigh", (.95, 2.0, .05), (1.15, 1.05, .5), "hips", .65); b.pair("shin", (1.15, 1.05, .5), (1.15, .3, .15), "thigh*", .45); b.pair("foot", (1.15, .3, .15), (1.15, .2, 1.1), "shin*", .3)
    # Fur: broad combed locks, with fine strands over them.
    down = lambda p: A(0, -1, .12) + .25 * np.stack([noise(p * .8, 3), np.zeros(len(p), F), np.zeros(len(p), F)], -1) + mir(p) * A(.06, 0, 0) * np.sign(p[:, :1])
    along = lambda p: A(.35, -1, .45) + .2 * np.stack([noise(p, 3), np.zeros(len(p), F), noise(p, 5)], -1)
    fromnose = lambda p: p - A(0, 6.45, 2.9)
    def fur(way, amp=.05, f=4.2):
        return lambda p, n: amp * comb(p, b.tris, n, way, f, 26, 1) + amp * .38 * comb(p, b.tris, n, way, f * 3.2, 16, 5)
    def fur_paint(p, n, h, c):
        a = fbm(p * .8, 2, 4); col = mix(flat(p, "#efe6d6"), flat(p, "#ffffff"), ramp(h, .0, .06)); col = mix(col, flat(p, "#8d9fbd"), ramp(-h, .004, .06) * .75); col = mix(col, flat(p, "#d9c39a"), ramp(a, .15, .7) * .45)
        col = mix(col, flat(p, "#6f86ad"), ramp(-n[:, 1], .1, .9) * .45); frost = ramp(p[:, 1] - 4.6 - 1.2 * np.abs(n[:, 0]) + .9 * n[:, 2], .3, 1.2) * ramp(-p[:, 2], -.2, .7); col = mix(col, flat(p, "#9fdcff"), frost * .7)
        return col, (None, np.full(len(p), .82), None)
    def tufts(p, L0, k=.05):
        d = None
        for a, t, r in L0: e = path(p, [a, (np.array(a) * .45 + np.array(t) * .55 + np.array([0, .04, .05])), t], [r, r * .72, r * .08], .02); d = e if d is None else smin(d, e, .03)
        return d
    rng = np.random.default_rng(4)
    def body(p):
        q = mir(p); d = ell(p, (0, 2.75, .12), (1.62, 1.6, 1.34)); d = smin(d, ell(p, (0, 4.35, .05), (1.72, 1.35, 1.22)), .5); d = smin(d, ell(p, (0, 5.25, -.4), (1.25, .85, .9)), .4); d = smin(d, ell(q, (1.45, 4.98, 0), (.86, .74, .80)), .3)
        d = smin(d, cone(p, (0, 5.2, .1), (0, 6.1, .6), 1.06, .82), .3); d = smin(d, path(q, [(.95, 2.0, .05), (1.15, 1.05, .45), (1.15, .45, .15)], [.86, .66, .50], .1), .25); return smin(d, ell(q, (1.15, .28, .48), (.56, .32, .82)), .15)
    sh = [((s * x, y, z), (s * (x + .34), y - .5, z), .2) for s in (1, -1) for x, y, z in [(1.95, 5.2, .35), (2.1, 5.0, -.1), (1.85, 5.25, -.5), (1.62, 3.0, .1), (1.66, 3.6, -.2)]]
    b.piece("body", lambda p: smin(body(p), tufts(p, sh), .10), (-2.7, -.15, -1.6), (2.7, 6.9, 1.9), 3600, fur_paint, ["hips", "spine", "chest", "neck", "thighL", "thighR", "shinL", "shinR", "footL", "footR"], v=.03, detail=fur(down, .055), k=.28)
    # Head. The face is drawn into a snarl: brows down, lip up off the fangs.
    lipline = lambda p: 5.92 + .10 * np.clip(p[:, 2] - 1.4, 0, 2) + .10 * np.sin(np.clip((p[:, 2] - 1.5) * 2.6, 0, 3.1))
    def head(p):
        q = mir(p); d = ell(p, (0, 6.48, .92), (.90, .80, .92)); d = smin(d, cone(p, (0, 6.38, 1.45), (0, 6.26, 2.42), .54, .37), .22); d = smin(d, ell(q, (.17, 6.18, 2.40), (.27, .27, .34)), .12)
        d = smin(d, ell(q, (.72, 6.12, .95), (.42, .55, .55)), .25); d = smin(d, path(q, [(.10, 6.72, 1.78), (.42, 6.90, 1.66), (.80, 6.98, 1.30)], [.17, .20, .12], .05), .10); d = smax(d, -ell(q, (.42, 6.62, 1.80), (.25, .20, .22)), .08)
        for z in (1.92, 2.08, 2.23): d = smin(d, path(q, [(.0, 6.66 - (z - 1.9) * .18, z), (.24, 6.56 - (z - 1.9) * .18, z - .10), (.36, 6.36, z - .16)], [.065, .055, .02], .02), .045)     # snarl creases
        gap = np.maximum((p[:, 1] - lipline(p)) * .9, np.maximum((1.22 - p[:, 2]) * .8, (q[:, 0] - .50) * .8)); d = smax(d, -gap, .06)
        return d
    cheek = [((s * x, y, z), (s * (x + dx), y - l, z - .28), r) for s in (1, -1) for x, y, z, dx, l, r in [(.86, 6.45, .85, .42, .30, .20), (.92, 6.15, .85, .46, .42, .22), (.82, 5.85, .85, .34, .55, .20), (.6, 5.62, .8, .2, .55, .18), (.72, 6.8, .7, .36, .12, .16)]]
    def head_paint(p, n, h, c):
        col, orm = fur_paint(p, n, h, c); q = np.abs(p[:, 0]); col = mix(col, flat(p, "#b7a894"), ramp(p[:, 2], 1.9, 2.5) * .55); lip = ramp(-(p[:, 1] - lipline(p)), -.13, -.05) * (p[:, 2] > 1.28) * (q < .50); col = mix(col, flat(p, "#15131a"), lip)
        eyep = np.hypot(np.hypot(q - .42, (p[:, 1] - 6.62) * 1.2), (p[:, 2] - 1.72)); col = mix(col, flat(p, "#2a2630"), ramp(-eyep, -.36, -.22)); col = mix(col, flat(p, "#4a5678"), ramp(-c, .25, 1.1) * .7)
        return col, (None, .82 - .5 * lip, None)
    b.piece("head", lambda p: smin(head(p), tufts(p, cheek), .06), (-1.6, 4.9, -.2), (1.6, 7.5, 3), 2700, head_paint, ["head", "neck"], v=.022, detail=lambda p, n: fur(fromnose, .036, 6)(p, n) * (1 - .72 * ramp(p[:, 2], 1.4, 2.2)), k=.2)
    b.piece("nose", lambda p: smax(smin(ell(p, (0, 6.42, 2.72), (.24, .16, .15)), ell(mir(p), (.13, 6.35, 2.70), (.13, .11, .13)), .05), -ell(mir(p), (.12, 6.34, 2.84), (.055, .04, .08)), .03), (-.4, 6.1, 2.4), (.4, 6.7, 3), 240, lambda p, n, h, c: (mix(flat(p, "#0e0d12"), flat(p, "#4a4a5a"), ramp(c, .1, 1)), (None, np.full(len(p), .16), None)), "head", v=.016)
    # Scar down over his right eye.
    b.piece("scar", lambda p: path(p, [(-.62, 7.12, 1.46), (-.50, 6.9, 1.80), (-.34, 6.42, 1.95), (-.42, 6.2, 1.9)], [.02, .045, .045, .015], .02), (-.9, 6, 1.2), (-.1, 7.3, 2.2), 90, lambda p, n, h, c: (flat(p, "#a4545e"), (None, np.full(len(p), .4), None)), "head", v=.014)
    def ear(p): c = (.74, 7.14, .62); return smax(ell(p, c, (.31, .33, .19), euler(z=-.3)), -ell(p, (.76, 7.16, .80), (.19, .21, .16)), .05)
    b.piece("ear", ear, (.3, 6.6, .2), (1.2, 7.7, 1.1), 260, lambda p, n, h, c: (mix(fur_paint(p, n, h, c)[0], flat(p, "#5a4650"), ramp(-(np.hypot(p[:, 0] - .76, p[:, 1] - 7.16)), -.2, -.1) * (n[:, 2] > .2)), None), "ear*", both=True, v=.022, detail=fur(down, .02, 7))
    eye(b, None, (.42, 6.62, 1.70), .185, (.22, -.02, 1), "#38d8ff", "head", white="#dff4ff", slant=.55, drop=.10, lid=lambda p, n, h, c: (flat(p, "#3a3644"), (None, np.full(len(p), .5), None)))
    # The mouth: gums, teeth, tongue.
    red = lambda p, n, h, c: (mix(flat(p, "#a02838"), flat(p, "#2a060c"), ramp(-p[:, 2], -2.0, -1.2)), (None, np.full(len(p), .25), None))
    b.piece("palate", lambda p: smax(ell(p, (0, 6.02, 1.70), (.38, .15, .85)), -ell(p, (0, 5.86, 1.75), (.24, .14, .7)), .04), (-.6, 5.7, .7), (.6, 6.3, 2.7), 300, red, "head", v=.02)
    jl = curve([(0, 5.78, 1.0), (0, 5.62, 1.6), (0, 5.48, 2.22)], 4)
    def jaw(p):
        d = smin(path(p * A(1, 1, 1), jl, [.46, .43, .38, .33, .27], .05), ell(p, (0, 5.36, 2.15), (.27, .20, .30)), .1); d = smax(d, (p[:, 1] - (5.92 - .30 * (p[:, 2] - .9))), .06); return smax(d, -ell(p, (0, 5.80 - .12, 1.75), (.27, .16, .74), euler(x=.28)), .05)
    beard = [((s * x, y, z), (s * x * 1.3, y - l, z - .1), r) for s in (1, -1) for x, y, z, l, r in [(.3, 5.35, 1.35, .42, .16), (.12, 5.25, 1.7, .36, .14), (.2, 5.25, 2.0, .24, .11)]]
    def jaw_paint(p, n, h, c):
        col = fur_paint(p, n, h, c)[0]; top = p[:, 1] - (5.92 - .30 * (p[:, 2] - .9)); lip = ramp(top, -.16, -.08); col = mix(col, flat(p, "#15131a"), lip); ins = (n[:, 1] > .1) & (np.abs(p[:, 0]) < .27) & (top < -.02); col = np.where(ins[:, None], rgb("#8a2030"), col); return col, (None, .8 - .5 * lip, None)
    b.piece("jaw", lambda p: smin(jaw(p), tufts(p, beard), .05), (-.8, 4.6, .4), (.8, 6.1, 2.7), 900, jaw_paint, "jaw", v=.02, detail=lambda p, n: fur(fromnose, .025, 6)(p, n) * (n[:, 1] < .2))
    tg = curve([(0, 5.62, 1.2), (0, 5.62, 1.7), (.03, 5.52, 2.15)], 6); b.piece("tongue", lambda p: path(p * A(.6, 1, 1), tg, [.12, .13, .13, .125, .12, .11, .08], .03), (-.4, 5.2, .9), (.4, 5.9, 2.5), 200, lambda p, n, h, c: (mix(flat(p, "#e06a78"), flat(p, "#8a2436"), ramp(-c, .1, .8)), (None, np.full(len(p), .2), None)), "jaw", v=.02)
    iv = ivory("#fff6dc", "#b8925a", 6.0)
    for x, z, l, r in [(.25, 2.50, .52, .085), (.10, 2.62, .17, .05), (.31, 2.24, .20, .06), (.33, 2.02, .22, .065), (.34, 1.80, .20, .065), (.35, 1.58, .17, .06)]:
        y = float(5.92 + .10 * (z - 1.4) + .10 * math.sin(min(3.1, max(0, (z - 1.5) * 2.6)))) + .05; b.piece("tooth", tooth([(x, y, z), (x * 1.02, y - l * .5, z + .02), (x * .94, y - l, z - .03)], r), (x - .2, y - l - .15, z - .2), (x + .2, y + .2, z + .25), 60, iv, "head", v=.014, both=True)
    for x, z, l, r in [(.19, 2.34, .42, .075), (.07, 2.42, .14, .045), (.26, 2.08, .17, .055), (.30, 1.86, .18, .06), (.32, 1.62, .16, .06)]:
        y = 5.92 - .30 * (z - .9) - .07; b.piece("tooth", tooth([(x, y, z), (x * 1.04, y + l * .5, z + .05), (x, y + l, z + .04)], r), (x - .2, y - .2, z - .2), (x + .2, y + l + .15, z + .3), 60, ivory("#fff6dc", "#b8925a", y, False), "jaw", v=.014, both=True)
    # Arms: heavy, with a cuff of long fur over the paws.
    def arm(p):
        d = path(p, [(1.65, 4.95, .05), (2.55, 3.65, .12), (2.98, 2.45, .88)], [.80, .66, .58], .15); d = smin(d, ell(p, (1.95, 4.6, .05), (.72, .85, .74), euler(z=.6)), .2); d = smin(d, ell(p, (3.08, 1.92, 1.30), (.60, .46, .66), euler(x=.55)), .15)
        for i, x in enumerate((-.40, -.14, .13, .39)): d = smin(d, ell(p, (3.10 + x, 1.62 + .03 * abs(i - 1.5), 1.72 - .06 * abs(i - 1.5)), (.175, .20, .26)), .05)
        cuff = [((2.98 + .5 * math.cos(t), 2.55, .85 + .45 * math.sin(t)), (3.06 + .72 * math.cos(t), 1.98, 1.02 + .62 * math.sin(t)), .19) for t in np.linspace(0, 6.28, 9)[:-1]]; elb = [((2.75, 3.6, -.45), (3.0, 3.05, -.72), .2), ((3.1, 3.55, -.1), (3.45, 3.0, -.15), .2), ((2.3, 4.6, -.55), (2.6, 4.05, -.8), .2), ((2.55, 4.55, .1), (2.95, 4.05, .1), .2)]
        return smin(d, tufts(p, cuff + elb), .08)
    b.piece("arm", arm, (.7, 1.0, -1.3), (4.2, 6, 2.4), 2100, fur_paint, ["upper*", "fore*", "paw*"], detail=lambda p, n: fur(along, .05)(p, n) * (1 - .6 * ramp(-p[:, 1], -2, -1.7)), k=.2, both=True)
    pad = lambda p, n, h, c: (flat(p, "#2a2730"), (None, np.full(len(p), .6), None))
    b.piece("pad", lambda p: ell(p, (3.08, 1.55, 1.18), (.34, .18, .30), euler(x=.55)), (2.6, 1.2, .7), (3.6, 1.9, 1.7), 90, pad, "paw*", both=True, v=.024)
    for i, x in enumerate((-.40, -.14, .13, .39)):
        z = 1.90 - .06 * abs(i - 1.5); b.piece("claw", horn([(3.10 + x, 1.62, z), (3.10 + x * 1.05, 1.60, z + .26), (3.10 + x * 1.08, 1.40, z + .52)], .085, .008, 6), (2.5, 1.2, 1.7), (3.8, 1.9, 2.7), 70, lambda p, n, h, c: (mix(flat(p, "#1c1a22"), flat(p, "#8a93a8"), ramp(p[:, 2], 2.0, 2.45)), (None, np.full(len(p), .18), None)), ["paw*", "claw*"], both=True, v=.018, k=.05)
        b.piece("toe", horn([(1.15 + x * .85, .22, 1.22), (1.15 + x * .9, .18, 1.42), (1.15 + x * .95, .04, 1.58)], .07, .01, 4), (.5, -.1, 1), (1.9, .5, 1.8), 30, pad, "foot*", both=True, v=.02)
    # Ice grown through his shoulders and back.
    def ice_paint(p, n, h, c):
        t = ramp(p[:, 1], 4.9, 6.6); col = mix(flat(p, "#1f7fd0"), flat(p, "#c8f4ff"), t); col = mix(col, flat(p, "#ffffff"), ramp(c, .5, 1.6) * .8); return col, (.10 + .30 * t, np.full(len(p), .10), None)
    for a, t, r, sd in [((1.35, 5.2, -.35), (2.0, 6.75, -.65), .25, 1), ((1.75, 5.0, -.2), (2.75, 6.1, -.3), .21, 2), ((.95, 5.4, -.7), (1.3, 6.55, -1.35), .22, 3), ((1.75, 4.8, -.55), (2.7, 5.4, -1.0), .17, 4), ((1.55, 5.3, .05), (2.15, 6.05, .12), .14, 5)]:
        b.piece("ice", crystal(a, t, r, sd), np.minimum(a, t) - .4, np.maximum(a, t) + .4, 60, ice_paint, "chest", both=True, v=.024)
    b.piece("ice", crystal((0, 5.8, -.95), (0, 7.05, -1.75), .24, 7), (-.5, 5.2, -2.2), (.5, 7.4, -.5), 60, ice_paint, "chest", v=.024)
