"""Make the app icons, Play Store artwork and transparent logos from the two master JPEGs.

usage: python scripts/make_brand_assets.py
(reads branding/*-original.jpeg, writes public/ and branding/)
"""
from pathlib import Path

import numpy as np
from PIL import Image

app_src, word_src = 'branding/BrewTheoryAppLogo-original.jpeg', 'branding/BrewTheoryLogo-original.jpeg'
public, branding = Path('public'), Path('branding')
branding.mkdir(exist_ok=True)
CREAM = (246, 241, 234)  # the app's --bg, so icons match the splash screen


def cut_out(path):
    """Remove the cream background, with soft alpha on the anti-aliased edges."""
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    h, w, _ = im.shape
    edge = np.concatenate([im[0], im[-1], im[:, 0], im[:, -1]])
    bg = np.median(edge, axis=0)
    dist = np.sqrt(((im - bg) ** 2).sum(axis=2))
    LO, HI = 14.0, 70.0  # below LO: background; above HI: logo
    # Everything near the background colour becomes see-through, including the
    # holes inside letters (B, e, o, a), which don't touch the edge. The logo's
    # own colours (orange, dark brown, the highlight) are all far from it.
    alpha = np.clip((dist - LO) / (HI - LO), 0, 1).astype(np.float32)
    # Un-mix the background from semi-transparent rim pixels.
    a3 = np.maximum(alpha, 1e-3)[..., None]
    rgb = np.clip((im - (1 - a3) * bg) / a3, 0, 255)
    out = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    img = Image.fromarray(out, 'RGBA')
    return img.crop(img.getbbox())


def fit(mark, size, scale, bg=None):
    """The mark centred in a square, its longest side `scale` of the square."""
    canvas = Image.new('RGBA', (size, size), bg + (255,) if bg else (0, 0, 0, 0))
    m = mark.copy()
    k = size * scale / max(m.size)
    m = m.resize((round(m.width * k), round(m.height * k)), Image.LANCZOS)
    canvas.alpha_composite(m, ((size - m.width) // 2, (size - m.height) // 2))
    return canvas


mark = cut_out(app_src)
word = cut_out(word_src)

# ---- Masters (kept in the repo, not shipped with the app)
mark.save(branding / 'brewtheory-mark.png', optimize=True)
word.save(branding / 'brewtheory-logo.png', optimize=True)
fit(mark, 1024, 0.86).save(branding / 'brewtheory-mark-1024.png', optimize=True)
# Play Store: 512 x 512, 32-bit PNG, full square (Google rounds the corners), content in the middle.
fit(mark, 512, 0.68, CREAM).convert('RGB').save(branding / 'play-store-icon-512.png', optimize=True)
# Play Store feature graphic: 1024 x 500, no transparency.
fg = Image.new('RGBA', (1024, 500), CREAM + (255,))
w2 = word.copy(); k = min(860 / w2.width, 300 / w2.height)
w2 = w2.resize((round(w2.width * k), round(w2.height * k)), Image.LANCZOS)
fg.alpha_composite(w2, ((1024 - w2.width) // 2, (500 - w2.height) // 2))
fg.convert('RGB').save(branding / 'play-feature-graphic-1024x500.png', optimize=True)
# Link previews (WhatsApp, Reddit...): 1200 x 630.
og = Image.new('RGBA', (1200, 630), CREAM + (255,))
w3 = word.copy(); k = min(1000 / w3.width, 360 / w3.height)
w3 = w3.resize((round(w3.width * k), round(w3.height * k)), Image.LANCZOS)
og.alpha_composite(w3, ((1200 - w3.width) // 2, (630 - w3.height) // 2))
og.convert('RGB').save(public / 'og-image.png', optimize=True)

# ---- App icons (shipped)
fit(mark, 192, 0.88).save(public / 'icon-192.png', optimize=True)
fit(mark, 512, 0.88).save(public / 'icon-512.png', optimize=True)
# Maskable: Android may crop to a circle, so keep the mark inside the middle 80%.
fit(mark, 512, 0.62, CREAM).save(public / 'icon-512-maskable.png', optimize=True)
# iOS fills transparency with black, so this one is opaque.
fit(mark, 180, 0.78, CREAM).convert('RGB').save(public / 'apple-touch-icon.png', optimize=True)
fit(mark, 32, 0.96).save(public / 'favicon-32.png', optimize=True)
fit(mark, 256, 0.96).save(public / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
# In-app header/about use: a small transparent wordmark.
w4 = word.copy(); k = 720 / w4.width
w4.resize((720, round(w4.height * k)), Image.LANCZOS).save(public / 'logo.png', optimize=True)


def light_lettering(img):
    """The wordmark with its dark brown lettering turned cream, for dark backgrounds."""
    a = np.asarray(img).astype(np.float32)
    x0 = int(a.shape[1] * 0.30)  # the lettering sits right of the bean
    rgb = a[:, x0:, :3]
    d = np.sqrt(((rgb - np.array([46, 29, 23], np.float32)) ** 2).sum(axis=2))
    t = np.clip((90 - d) / 50, 0, 1)[..., None]
    rgb[:] = rgb * (1 - t) + np.array([243, 235, 227]) * t
    a[:, x0:, :3] = rgb
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


light_lettering(word).save(branding / 'brewtheory-logo-on-dark.png', optimize=True)
light_lettering(Image.open(public / 'logo.png')).save(public / 'logo-dark.png', optimize=True)

for p in sorted(list(public.glob('*.png')) + list(public.glob('*.ico')) + list(branding.glob('*.png'))):
    im = Image.open(p)
    print(f'{p.as_posix():60} {im.size[0]}x{im.size[1]} {im.mode:5} {p.stat().st_size // 1024} KB')
