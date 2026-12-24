"""Halves each world's sky photo (public/tactica/env/<world>/sky.hdr) to 512 by
256. They only light the characters and show in their polish, never on screen,
so the full 1024 by 512 was a megabyte a world nobody saw.

    python scripts/shrink-skies.py      (needs numpy; one already small is left)
"""
import glob
import numpy as np


def read(path):
    data = open(path, "rb").read()
    head, rest = data.split(b"\n\n", 1)
    size, rest = rest.split(b"\n", 1)
    _, h, _, w = size.split()
    h, w, at = int(h), int(w), 0
    out = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        assert rest[at] == 2 and rest[at + 1] == 2, "not the packed kind of HDR"
        at += 4
        for c in range(4):
            x = 0
            while x < w:
                n = rest[at]
                if n > 128:
                    out[y, x:x + n - 128, c] = rest[at + 1]
                    x, at = x + n - 128, at + 2
                else:
                    out[y, x:x + n, c] = np.frombuffer(rest, np.uint8, n, at + 1)
                    x, at = x + n, at + 1 + n
    return out


def pack(row):
    """One channel of one row, runs of four or more kept as runs."""
    out, i, start = bytearray(), 0, 0
    row = row.tolist()

    def plain(a, b):
        while a < b:
            n = min(128, b - a)
            out.append(n)
            out.extend(row[a:a + n])
            a += n

    while i < len(row):
        j = i
        while j < len(row) and row[j] == row[i] and j - i < 127:
            j += 1
        if j - i >= 4:
            plain(start, i)
            out.extend((128 + j - i, row[i]))
            start = j
        i = j
    plain(start, len(row))
    return bytes(out)


for path in sorted(glob.glob("public/tactica/env/*/sky.hdr")):
    rgbe = read(path)
    h, w, _ = rgbe.shape
    if w <= 512:
        continue
    light = rgbe[..., :3] * np.ldexp(1.0, rgbe[..., 3:].astype(int) - 136)
    light = light.reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3))
    power = np.frexp(light.max(-1))[1]
    small = np.zeros((h // 2, w // 2, 4), np.uint8)
    small[..., :3] = np.clip(np.floor(light * np.ldexp(1.0, 8 - power)[..., None]), 0, 255)
    small[..., 3] = power + 128
    w, h = w // 2, h // 2
    with open(path, "wb") as f:
        f.write(b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n" % (h, w))
        for row in small:
            f.write(bytes((2, 2, w >> 8, w & 255)))
            for c in range(4):
                f.write(pack(row[:, c]))
