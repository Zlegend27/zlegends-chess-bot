"""The small cats adrift round Puzzle Rush: one cat, painted white, that the game tints
(src/tactica/sets/spaceRush.js). Paws out, tail up, enjoying the lack of gravity."""
from kit import *
LOOK = dict(mid=(0, .1, 0), tall=4, size=(600, 600), rim="#d94bf0", key="#ffffff")

def build(b):
    b.bone("root", (0, -.5, 0), (0, 0, 0)); b.bone("head", (0, .35, .1), (0, 1.0, .1), "root", .6); b.pair("arm", (.42, .05, .15), (.95, .25, .45), "root", .16); b.pair("leg", (.32, -.65, .1), (.55, -1.15, .40), "root", .18)
    b.bone("tail0", (0, -.7, -.35), (.45, -.75, -.85), "root", .14); b.bone("tail1", (.45, -.75, -.85), (.95, -.1, -.95), "tail0", .12)
    fur = lambda p: smin(ell(p, (0, .72, .12), (.80, .66, .62)), ell(p, (0, -.30, 0), (.52, .62, .46)), .12)
    def body(p):
        q = mir(p); d = smin(fur(p), horn([(.44, 1.10, .08), (.58, 1.45, .06), (.66, 1.72, .02)], .26, .05, 5)(q), .08); d = smax(d, -ell(q, (.56, 1.34, .26), (.13, .20, .10)), .04)
        d = smin(d, cone(q, (.42, .02, .15), (.95, .25, .45), .17, .19), .08); d = smin(d, cone(q, (.30, -.62, .08), (.55, -1.12, .40), .21, .20), .08); d = smin(d, path(p, curve([(0, -.6, -.3), (.35, -.85, -.75), (.85, -.55, -1.0), (.95, .05, -.95)], 9), [.13] * 10, .02), .06)
        return smin(d, ell(q, (.10, .50, .70), (.15, .11, .11)), .05)
    def coat(p, n, h, c):
        x, y = np.abs(p[:, 0]), p[:, 1]; f = p[:, 2] > .2; col = mix(flat(p, "#d8d2e4"), flat(p, "#ffffff"), ramp(n[:, 1] + .4 * n[:, 2], -.6, .5)); st = ramp(np.sin(p[:, 1] * 9 + 2.2 * np.abs(p[:, 0])), .55, .75) * ((p[:, 2] < .18) | ((y > 1.02) & (x < .32))); col = mix(col, flat(p, "#8f869f"), st * .75)
        col = mix(col, flat(p, "#ff9cc4"), ramp(-ell(p * A(1, 1, 1), (0, 1.30, .28), (9, 9, 9)) * 0 - np.hypot((x - .56) / .12, (y - 1.34) / .2), -1.05, -.8) * (p[:, 2] > .02)); col = mix(col, flat(p, "#ffb0cc"), ramp(-np.hypot((x - .56) / .15, (y - .50) / .09), -1.2, -.6) * f * .8)
        m = np.minimum(np.abs(np.hypot(x - .085, y - .47) - .085) + 9 * (y > .47), np.abs(x) + 9 * (np.abs(y - .50) > .05)); col = mix(col, flat(p, "#2a1a30"), ramp(-m, -.030, -.012) * (p[:, 2] > .6)); return col, (None, np.full(len(p), .7), None)
    b.piece("cat", body, (-1.4, -1.6, -1.4), (1.4, 2, 1.1), 1500, coat, ["root", "head", "armL", "armR", "legL", "legR", "tail0", "tail1"], v=.022, k=.10, detail=lambda p, n: .014 * fbm(p * 6, 2))
    def eye(p, n, h, c):
        x, y = np.abs(p[:, 0]) - .33, p[:, 1] - .70; col = flat(p, "#1c0f2a"); return mix(col, flat(p, "#ffffff"), np.maximum(ramp(-np.hypot(x + .05, y - .07), -.055, -.04), ramp(-np.hypot(x - .05, y + .06), -.03, -.02))), (None, np.full(len(p), .12), None)
    b.piece("eye", lambda p: ell(p, (.33, .70, .60), (.135, .165, .12)), (.1, .4, .4), (.6, 1, .8), 110, eye, "head", both=True, v=.014)
    b.piece("nose", lambda p: ell(p, (0, .565, .80), (.05, .035, .04)), (-.1, .45, .7), (.1, .7, .9), 40, lambda p, n, h, c: (flat(p, "#ff6fa8"), (None, np.full(len(p), .3), None)), "head", v=.010)
