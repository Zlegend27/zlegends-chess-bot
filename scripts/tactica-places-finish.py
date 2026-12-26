"""The last touches on the places' pictures, after tactica-places.py has drawn them:

    python3 scripts/tactica-places-finish.py <world> <folder>

Run it once on fresh pictures; it writes over them. Then copy the .jpg files to
public/tactica/worlds/<world>/ and pack ground.glb with `npx @gltf-transform/cli meshopt`.
"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter

WORLD, DIR = sys.argv[1], sys.argv[2]
path = lambda f: os.path.join(DIR, f + ".jpg")
load = lambda f: np.asarray(Image.open(path(f)).convert("RGB")).astype(np.float32)
save = lambda f, a, q=87: Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(path(f), quality=q)


def noise(h, w, sy, sx, seed):
    n = np.random.default_rng(seed).normal(size=(h // sy + 2, w // sx + 2))
    return np.asarray(Image.fromarray((n * 40 + 128).clip(0, 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32)[..., None] / 128


def lift(f, k):
    """Brightens the dark parts and keeps every colour."""
    a = load(f) / 255; m = np.maximum(a.max(-1, keepdims=True), 1e-3)
    save(f, a * np.minimum(m ** k / m, 2.6) * 255)


if WORLD == "throne":            # a faint purple floor where the step hides the real one
    for f in ("far", "back"):
        a = load(f); h, w, _ = a.shape; k = np.clip((np.arange(h)[:, None, None] / h - .62) / .06, 0, 1)
        save(f, a + np.array([30, 13, 24]) * (.75 + .35 * noise(h, w, 24, 24, 3)) * k * np.clip(1 - a.max(-1, keepdims=True) / 45, 0, 1))
    for f in ("far", "back", "near"): lift(f, .72)
if WORLD == "opera":             # the missing stretch of cornice on the left, copied from the right
    a = load("far"); h, w, _ = a.shape; x, y = np.arange(w)[None] / w * 2000, np.arange(h)[:, None] / h * 1120
    k = Image.fromarray((((x > 505) & (x < 990) & (y > 225) & (y < 365)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))
    k = (np.asarray(k).astype(np.float32) / 255 * (x <= 870))[..., None]; save("far", a * (1 - k) + a[:, ::-1] * k)
if WORLD == "roads":             # earth where the ground near the board is left out of the far picture
    for f in ("far", "back"):
        a = load(f); h, w, _ = a.shape; y = np.arange(h)[:, None]; bright, lo = a.max(-1), int(h * .8)
        bad = ((a[..., 0] > 120) & (a[..., 0] > a[..., 2] * 1.25) | (bright < 14)) & (y > lo); k = np.zeros((h, w), bool); run = np.ones(w, bool)
        for r in range(h - 1, lo, -1): run &= bad[r]; k[r] = run
        k |= (bright < 26) & (y > int(h * .86))
        m = Image.fromarray((k * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.2)); m = np.asarray(m).astype(np.float32)[..., None] / 255
        save(f, a * (1 - m) + np.array([62, 50, 40]) * (.7 + .4 * noise(h, w, 20, 40, 2)) * m)
    for f in ("near", "mid"): lift(f, .74)
if WORLD == "cave":              # the thin line where the close ground was cut out of the wide one
    a = load("mid"); h = a.shape[0]
    for b, at in ((a, (.4445, .776)), (a.swapaxes(0, 1), (.334, .6656))):
        for c in at: i, t = int(c * h), np.linspace(0, 1, 11)[:, None, None]; b[i-5:i+6] = b[i-6] * (1 - t) + b[i+6] * t
    save("mid", a)
if WORLD == "cafe":
    for f in ("far", "back"): lift(f, .68)
if WORLD == "club":
    for f in ("far", "back"): lift(f, .7)
for f in ("far", "back", "near", "mid"):        # no picture heavier than it needs to be
    if os.path.exists(path(f)) and os.path.getsize(path(f)) > 360000: Image.open(path(f)).save(path(f), quality=74, progressive=True)
