"""The strip of the four worlds on the menu's Chess Run button, cut from the
worlds' own pictures. Run again after re-rendering a world (needs Pillow):
    python3 scripts/tactica-run-art.py
Writes public/tactica/portraits/run.webp."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent / "public/tactica"
W, H, SLANT, UP = 960, 216, 34, 2
# World, the middle of the view (0 to 1 across and down), how much of its height is shown, brightness.
CUTS = [("bin", 0.455, 0.60, 0.62, 1.5), ("ice", 0.50, 0.60, 0.56, 1.1), ("volcano", 0.522, 0.66, 0.60, 1.1), ("demon", 0.455, 0.36, 0.52, 1.25)]

strip = Image.new("RGB", (W * UP, H * UP))
pane = W / len(CUTS)
for i, (world, x, y, tall, light) in enumerate(CUTS):
    src = Image.open(ROOT / "worlds" / world / "far.jpg").convert("RGB")
    w, h = int((pane + 2 * SLANT) * UP), H * UP
    ch = src.height * tall
    cw = ch * w / h
    left, top = min(max(0, src.width * x - cw / 2), src.width - cw), min(max(0, src.height * y - ch / 2), src.height - ch)
    view = ImageEnhance.Brightness(src.crop((int(left), int(top), int(left + cw), int(top + ch))).resize((w, h), Image.LANCZOS)).enhance(light)
    mask = Image.new("L", (w, h), 0)
    a = -w if i == 0 else 0
    b = 2 * w if i == len(CUTS) - 1 else 0
    s = SLANT * UP
    ImageDraw.Draw(mask).polygon([(s * 1.5 + a, 0), (w - s * 0.5 + b, 0), (w - s * 1.5 + b, h), (s * 0.5 + a, h)], fill=255)
    strip.paste(view, (int((i * pane - SLANT) * UP), 0), mask)
draw = ImageDraw.Draw(strip)
for i in range(1, len(CUTS)):
    x = i * pane * UP
    draw.line([(x + SLANT * UP / 2, 0), (x - SLANT * UP / 2, H * UP)], fill="#e9b552", width=4 * UP)
strip.resize((W, H), Image.LANCZOS).save(ROOT / "portraits/run.webp", quality=80, method=6)
