"""Renders every object into img/3d (needs g++, numpy, Pillow).  Run from the repo root: python3 tools/render3d.py"""
import os, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'img', '3d')
TMP = tempfile.mkdtemp()
EXE = os.path.join(TMP, 'r3')

def shot(scene, w, h, spp, par=0):
    f = os.path.join(TMP, 'x.pam')
    subprocess.check_call([EXE, scene, str(w), str(h), str(spp), str(par), f])
    raw = open(f, 'rb').read().split(b'ENDHDR\n', 1)[1]
    return np.frombuffer(raw, np.uint8).reshape(h, w, 4).astype(np.float32) / 255

def denoise(a, sigma=.07, r=2):
    """Small bilateral filter: evens out grain, keeps edges."""
    out, tot = np.zeros_like(a), np.zeros(a.shape[:2] + (1,), np.float32)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            b = np.roll(a, (dy, dx), (0, 1))
            w = np.exp(-((a - b) ** 2).sum(2, keepdims=True) / (2 * sigma ** 2) - (dx * dx + dy * dy) / 5) * (.02 + b[..., 3:])
            out += b * w; tot += w
    return out / tot

def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')

def copies(n):
    """160px and 256px copies with a touch of sharpening, so small pictures are crisp and light on every screen."""
    big = Image.open(os.path.join(OUT, n + '.webp')).convert('RGBA')
    for tag, px in (('-s', 160), ('-m', 256)):
        big.resize((px, px), Image.LANCZOS).filter(ImageFilter.UnsharpMask(.7, 55, 1)).save(os.path.join(OUT, n + tag + '.webp'), quality=90, method=6)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    subprocess.check_call(['g++', '-O3', '-march=native', '-ffast-math', '-fopenmp', os.path.join(ROOT, 'tools', 'render3d.cpp'), '-o', EXE])
    want = sys.argv[1:]
    for n in 'iron probiotic magnesium zinc d3 b12 b12a b12b great tired lowSugar nausea ring bead drop bell gear bowl shield heart flame clock check tube book lemon egg apple toast tea avocado fish chicken potato pan rice oats meatballs'.split():
        if want and n not in want: continue
        size = 96 if n == 'bead' else 512
        img(denoise(shot(n, size, size, 380))).save(os.path.join(OUT, n + '.webp'), quality=90, method=6)
        if n != 'bead': copies(n)
        print(n, flush=True)
    if not want or 'glass' in want:  # one strip, 21 water levels
        W, H = 336, 436
        strip = Image.new('RGBA', (W * 21, H))
        for i in range(21): strip.paste(img(denoise(denoise(shot('glass', W, H, 220, i / 20), .13), .1)), (i * W, 0))
        strip.save(os.path.join(OUT, 'glass.webp'), quality=64, alpha_quality=80, method=6)
        print('glass')
