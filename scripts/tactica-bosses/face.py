"""The look all four bosses share: big glowing eyes under a heavy, slanted lid,
and rows of crooked teeth."""
from kit import *

def eye(b, side_pair, c, r, look, iris, parent, white="#ffe9b8", lid=None, slant=.42, tris=260, slit=False, drop=.30):
    """An eyeball and its lid on both sides. Bones: eyeL/R (looks about) and
    lidL/R (blinks). `c`: centre on his left; `look`: which way it faces."""
    c = np.array(c, float); d = unit(look); b.pair("eye", c, c + d * r, parent); b.pair("lid", c, c + d * r * 1.1, parent)
    up = A(0, 1, 0) - d * d[1]; up = up / np.linalg.norm(up); rt = np.cross(up, d)
    def paint(p, n, h, cv):
        q = (p - c.astype(F)) / r; a = np.arccos(np.clip(q @ d, -1, 1)); x, y = q @ rt, q @ up
        col = mix(flat(p, white), flat(p, "#c0502a"), ramp(a, .85, 1.5) * .8)
        col = mix(col, flat(p, iris), ramp(-a, -.62, -.57)); col = mix(col, flat(p, "#fff2a8"), ramp(-a, -.42, -.2) * .45)
        col = mix(col, rgb(iris) * .25, np.clip(1 - np.abs(a - .60) / .05, 0, 1))
        pu = np.hypot(x / (.10 if slit else .24), y / (.42 if slit else .24)); col = mix(col, flat(p, "#080304"), ramp(-pu, -1.08, -.94))
        g = np.where(a < .6, .85, .28) * (1 - ramp(-pu, -1.08, -.94)); return col, (g, np.full(len(p), .16), None)
    b.piece("eye", lambda p: sph(p, c, r), c - r - .06, c + r + .06, tris, paint, "eye*", v=min(.022, r / 14), both=True)
    if lid:
        # The upper lid: a shell over the top of the ball, cut on a slant toward the nose.
        cutn = unit(up * math.cos(slant) + (-rt if c @ rt > 0 else rt) * math.sin(slant)); R = r * 1.13
        def f(p):
            q = p - c.astype(F); s = np.abs(L(q) - R * .97) - r * .085
            return smax(smax(s, -(q @ cutn - r * drop), r * .06), -(q @ d + r * .55), r * .06)
        b.piece("lid", f, c - R * 1.2, c + R * 1.2, 330, lid, "lid*", v=min(.022, r / 14), both=True)

def tooth(pts, r, n=5): return horn(pts, r, r * .12, n, 1.25)
def ivory(base="#f3e3b8", root="#a8743c", y0=None, down=True, span=.3):
    def paint(p, n, h, c):
        col = flat(p, base)
        if y0 is not None: col = mix(col, flat(p, root), 1 - ramp((y0 - p[:, 1]) * (1 if down else -1), 0, span))
        return col * (1 + .10 * noise(p * A(9, 2, 9)))[:, None], (None, np.full(len(p), .28), None)
    return paint
