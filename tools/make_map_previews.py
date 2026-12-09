"""Kuş bakışı harita önizlemeleri (harita seçimi ve lobi kartları için).

    python3 tools/make_map_previews.py

Harita verisini oyunun kendi tanımından (src/game/map.ts) okur; harita değişince bu komutu
yeniden çalıştırmak yeter. Çıktı: assets/harita/onizleme/<harita>.jpg
"""
import json
import math
import os
import subprocess

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'harita', 'onizleme')

FOLDER = {'kosk': '', 'sera': 'sera/', 'kutuphane': 'kutuphane/'}


def load_maps():
    js = "import { MAPS } from './src/game/map'; console.log(JSON.stringify(MAPS));"
    out = subprocess.run(['npx', 'tsx', '-e', js], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def asset(map_id, name):
    """Map art lives in assets/harita/ (old house) or a sub-folder per map."""
    for folder in (FOLDER[map_id], ''):
        p = os.path.join(ROOT, 'assets', 'harita', folder, name + '.png')
        if os.path.exists(p):
            return Image.open(p).convert('RGBA')
    raise FileNotFoundError(name)


def char(cid, pose='idle'):
    return Image.open(os.path.join(ROOT, 'assets', 'karakter', cid, pose + '.png')).convert('RGBA')


def glow(size, color, alpha):
    """Soft round light, brightest in the middle."""
    g = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(g)
    for i in range(40, 0, -1):
        r = size / 2 * i / 40
        a = int(alpha * (1 - i / 40) ** 1.4)
        d.ellipse([size / 2 - r, size / 2 - r, size / 2 + r, size / 2 + r], fill=(*color, a))
    return g


def render(m):
    W, H = m['w'], m['h']
    mid = m['id']
    th = m['theme']
    out = Image.new('RGBA', (W, H), (10, 12, 20, 255))

    # floor, tiled like the game draws it
    z = asset(mid, th['floor'])
    ts = int(z.width * th['floorScale'])
    z = z.resize((ts, ts), Image.LANCZOS)
    for x in range(0, W, ts):
        for y in range(0, H, ts):
            out.paste(z, (x, y))

    rug = asset(mid, th['rug'])
    for r in m['rugs']:
        w = r['w']
        h = int(w * rug.height / rug.width)
        out.alpha_composite(rug.resize((w, h), Image.LANCZOS), (int(r['x'] - w / 2), int(r['y'] - h / 2)))

    # candlelight pools (library)
    for l in m['lights']:
        s = int(l['r'] * 2.6)
        out.alpha_composite(glow(s, (255, 190, 90), 120), (int(l['x'] - s / 2), int(l['y'] - s / 2)))

    walls = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(walls)

    def colour(c):
        if c.startswith('rgba'):
            r, g, b, a = [float(v) for v in c[5:-1].split(',')]
            return (int(r), int(g), int(b), int(a * 255))
        c = c.lstrip('#')
        return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), 255)

    for w in m['walls']:
        d.rectangle([w['x'], w['y'], w['x'] + w['w'], w['y'] + w['h']], fill=colour(th['wall']))
        d.rectangle([w['x'], w['y'], w['x'] + w['w'], w['y'] + min(6, w['h'])], fill=colour(th['wallTop']))
    out.alpha_composite(walls)

    # props and a few players, back to front
    k = m['kacakSpawns']
    cx, cy = W / 2, H / 2
    runners = [
        ('fener', k[0]['x'] + 40, k[0]['y'] - 30, True),
        ('bocu', (k[0]['x'] + cx) / 2, (k[0]['y'] + cy) / 2 + 40, False),
        ('kurbaga', cx + W * 0.18, cy + H * 0.12, False),
    ]
    g = m['golgeSpawn']
    shadow = (g['x'] * 0.6 + cx * 0.4, g['y'] * 0.6 + cy * 0.4)
    drawables = [('prop', p['y'], p) for p in m['props']]
    drawables += [('runner', y, (cid, x, y, lamp)) for cid, x, y, lamp in runners]
    drawables.append(('shadow', shadow[1], shadow))
    for kind, _, item in sorted(drawables, key=lambda d: d[1]):
        if kind == 'prop':
            p = item
            im = asset(mid, p['kind'])
            h = p['h']
            w = int(h * im.width / im.height)
            sh = Image.new('RGBA', (W, H), (0, 0, 0, 0))
            ImageDraw.Draw(sh).ellipse([p['x'] - w * 0.42, p['y'] - 10, p['x'] + w * 0.42, p['y'] + 8], fill=(0, 0, 0, 100))
            out.alpha_composite(sh)
            out.alpha_composite(im.resize((w, h), Image.LANCZOS), (int(p['x'] - w / 2), int(p['y'] - h)))
        elif kind == 'runner':
            cid, x, y, lamp = item
            if lamp:
                s = 420
                out.alpha_composite(glow(s, (255, 205, 120), 110), (int(x - s / 2), int(y - 30 - s / 2)))
            im = char(cid)
            h = 92
            w = int(h * im.width / im.height)
            out.alpha_composite(im.resize((w, h), Image.LANCZOS), (int(x - w / 2), int(y - h)))
        else:
            x, y = item
            im = char('perde')
            h = 118
            w = int(h * im.width / im.height)
            ghost = im.resize((w, h), Image.LANCZOS)
            r, gg, b, a = ghost.split()
            ghost = Image.merge('RGBA', (r.point(lambda v: v // 3), gg.point(lambda v: v // 3), b.point(lambda v: min(255, v // 2 + 40)), a.point(lambda v: int(v * 0.55))))
            out.alpha_composite(ghost, (int(x - w / 2), int(y - h)))

    # night: darker towards the edges, so it reads as the game does
    vig = Image.new('L', (W, H), 0)
    vd = ImageDraw.Draw(vig)
    for i in range(30):
        t = i / 30
        vd.ellipse([-W * 0.25 + W * 0.25 * t, -H * 0.25 + H * 0.25 * t, W * 1.25 - W * 0.25 * t, H * 1.25 - H * 0.25 * t], fill=int(150 * (1 - t) ** 1.5))
    vig = vig.filter(ImageFilter.GaussianBlur(60))
    dark = Image.new('RGBA', (W, H), (4, 6, 14, 255))
    out = Image.composite(dark, out, vig)

    return out.convert('RGB').resize((960, 600), Image.LANCZOS)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for mid, m in load_maps().items():
        img = render(m)
        path = os.path.join(OUT, mid + '.jpg')
        img.save(path, quality=82, optimize=True, progressive=True)
        print(path, os.path.getsize(path) // 1024, 'KB')
