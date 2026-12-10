#!/usr/bin/env python3
"""Generate the Orbit 3D galaxy backdrop.

Writes two assets (to frontend/public and frontend-dist):
  theme-orbit-galaxy.webp  2880x1620  Milky-Way band with a warm galactic core,
                                      dust lanes, violet/teal nebulae and a dense
                                      star field. Larger than a 16:9 screen so it
                                      can drift/rotate without showing edges.
  theme-orbit-stars.webp   1024x1024  transparent, tileable bright stars used as
                                      a separate twinkling parallax layer.

Procedural with a fixed seed: reproducible, no third-party imagery.
    python3 tools/generate_orbit_background.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

rng = np.random.default_rng(20260923)
ROOT = Path(__file__).resolve().parents[1]
TARGETS = [ROOT / 'frontend' / 'public', ROOT / 'frontend-dist']


def fbm(h, w, octaves=((6, 1.0), (12, .55), (24, .32), (48, .2), (96, .12), (192, .07)), blur=0):
    """Fractal value noise in [0,1] built from upscaled random grids."""
    acc = np.zeros((h, w), np.float32); tot = 0
    for cells, amp in octaves:
        g = rng.random((max(2, int(h / w * cells) + 1), cells + 1)).astype(np.float32)
        up = np.array(Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255
        acc += up * amp; tot += amp
    acc /= tot
    if blur:
        acc = np.array(Image.fromarray((acc * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur)), np.float32) / 255
    return (acc - acc.min()) / (np.ptp(acc) + 1e-6)


def blur(a, r, gain=1.0):
    return np.array(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255 * gain


def galaxy(W=2880, H=1620):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    ang = np.deg2rad(-27)                       # band runs lower-left → upper-right
    cx, cy = W * 0.52, H * 0.52
    u = (xx - cx) * np.cos(ang) - (yy - cy) * np.sin(ang)
    v = (xx - cx) * np.sin(ang) + (yy - cy) * np.cos(ang)
    un, vn = u / W, v / H
    vn = vn + 0.18 * un ** 2                    # gentle arc

    n1 = fbm(H, W, blur=2)
    n2 = fbm(H, W, octaves=((10, 1), (20, .6), (40, .4), (80, .25), (160, .15)), blur=1)
    n3 = fbm(H, W, octaves=((4, 1), (8, .5), (16, .3)), blur=6)

    fine = fbm(H, W, octaves=((60, 1), (120, .8), (240, .6), (480, .4)))
    width = 0.10 + 0.04 * (n3 - .5)
    band = np.exp(-(vn / width) ** 2)
    core = np.exp(-(((un - 0.16) / 0.16) ** 2 + (vn / 0.065) ** 2))
    glow = band * (0.25 + 0.75 * n1) * (0.45 + 0.9 * fine) + core * 0.75 * (0.6 + 0.6 * fine)
    lane = np.clip((n2 - 0.5) * 3.6, 0, 1) * np.exp(-(vn / (width * .5)) ** 2)
    glow *= (1 - 0.9 * lane)

    img = np.zeros((H, W, 3), np.float32) + np.array([3, 5, 12], np.float32)
    img += (np.exp(-(vn / 0.55) ** 2) * 10)[..., None] * np.array([.6, .8, 1.6], np.float32)
    cool = np.array([95, 120, 190], np.float32); warm = np.array([255, 170, 95], np.float32)
    mix = np.clip(core * 1.6, 0, 1)[..., None]
    img += glow[..., None] * (cool * (1 - mix) + warm * mix) * 0.42
    neb_v = np.clip((n3 - .45) * 2.2, 0, 1) * np.exp(-((vn - width * .9) / .12) ** 2)
    neb_t = np.clip((n1 - .5) * 2.4, 0, 1) * np.exp(-((vn + width * 1.1) / .10) ** 2)
    img += neb_v[..., None] * np.array([120, 55, 170], np.float32) * .28
    img += neb_t[..., None] * np.array([30, 110, 150], np.float32) * .26
    tr = np.clip(1 - np.sqrt(((xx - W * 1.02) / (W * .5)) ** 2 + ((yy + H * .08) / (W * .5)) ** 2), 0, 1) ** 2.4
    img += tr[..., None] * np.array([255, 120, 35], np.float32) * .42

    density = 0.25 + 4.0 * band * (0.4 + fine) + 2.5 * core
    n = 70000
    sx = rng.integers(0, W, n); sy = rng.integers(0, H, n)
    keep = rng.random(n) < (density[sy, sx] / density.max())
    sx, sy = sx[keep], sy[keep]
    mag = rng.random(sx.size) ** 5.0
    stars = np.zeros((H, W), np.float32); stars[sy, sx] = 0.12 + mag * 1.5
    stars = blur(stars, .55, 2.4)
    bright = np.zeros((H, W), np.float32)
    for i in np.argsort(-mag)[:90]:
        bright[sy[i], sx[i]] = 1
    sf = np.clip(stars + blur(bright, 3, 26), 0, 1.6)
    tint = np.where((rng.random((H, W)) > .8)[..., None], np.array([255, 210, 165], np.float32), np.array([205, 222, 255], np.float32))
    img += sf[..., None] * tint * .85

    img += rng.standard_normal((H, W, 1)).astype(np.float32) * 1.4
    img = 255 * (1 - np.exp(-img / 170.0)) / (1 - np.exp(-255 / 170.0))
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), 'RGB')


def star_tile(S=1024, count=140):
    """Transparent, seamlessly tileable bright stars (drawn on a 3x3 canvas and cropped)."""
    big = np.zeros((S * 3, S * 3), np.float32)
    xs = rng.integers(0, S, count); ys = rng.integers(0, S, count)
    for dx in range(3):
        for dy in range(3):
            big[ys + dy * S, xs + dx * S] = 1
    core = blur(big, .7, 3.0); halo = blur(big, 2.6, 14.0)
    alpha = np.clip(core + halo * .6, 0, 1)[S:2 * S, S:2 * S]
    rgb = np.zeros((S, S, 3), np.float32) + np.array([225, 235, 255], np.float32)
    rgb[rng.random((S, S)) > .75] = np.array([255, 214, 170], np.float32)
    return Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), 'RGBA')


if __name__ == '__main__':
    g = galaxy(); t = star_tile()
    for target in TARGETS:
        g.save(target / 'theme-orbit-galaxy.webp', 'WEBP', quality=80, method=6)
        t.save(target / 'theme-orbit-stars.webp', 'WEBP', quality=85, method=6)
        old = target / 'theme-orbit-bg.webp'
        if old.exists():
            old.unlink()
        print('wrote', target, (target / 'theme-orbit-galaxy.webp').stat().st_size // 1024, 'KB +',
              (target / 'theme-orbit-stars.webp').stat().st_size // 1024, 'KB')
