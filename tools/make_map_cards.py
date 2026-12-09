"""Harita kartları: oyunun kendi çizim kurallarıyla, her haritadan bir "oyun anı".

    python3 tools/make_map_cards.py

Kart, oyuncunun oyunda göreceği görüntünün aynısıdır: aynı görseller, aynı karakter boyları,
aynı karanlık, fener konisi, ışık küreleri ve Gölge'nin ayak izleri (GameCanvas.tsx ile aynı
değerler). Yalnızca kamera, haritanın en karakteristik köşesine konur.
Çıktı: assets/harita/kapak/<harita>.jpg
"""
import json
import math
import os
import subprocess

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'harita', 'kapak')
FOLDER = {'kosk': '', 'sera': 'sera/', 'kutuphane': 'kutuphane/'}
S = 2  # render at twice the world scale for crisp cards

# GameCanvas.tsx / tuning.ts
HEIGHT = {'kacak': 66, 'golge': 92}
VISION_KACAK = 125
LANTERN_RANGE = 250
LANTERN_HALF = 0.5


def load(js):
    out = subprocess.run(['npx', 'tsx', '-e', js], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def asset(map_id, name):
    for folder in (FOLDER[map_id], ''):
        p = os.path.join(ROOT, 'assets', 'harita', folder, name + '.png')
        if os.path.exists(p):
            return Image.open(p).convert('RGBA')
    raise FileNotFoundError(name)


def sprite(path):
    return Image.open(os.path.join(ROOT, 'assets', path)).convert('RGBA')


def colour(c):
    if c.startswith('rgba'):
        r, g, b, a = [float(v) for v in c[5:-1].split(',')]
        return (int(r), int(g), int(b), int(a * 255))
    c = c.lstrip('#')
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), 255)


def radial(size, stops):
    """Radial gradient as an L mask: stops are (t, value 0..255) from centre (0) to edge (1)."""
    m = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(m)
    n = 48
    for i in range(n, 0, -1):
        t = i / n
        for (t0, v0), (t1, v1) in zip(stops, stops[1:]):
            if t0 <= t <= t1:
                v = v0 + (v1 - v0) * (t - t0) / (t1 - t0)
                break
        r = size / 2 * t
        d.ellipse([size / 2 - r, size / 2 - r, size / 2 + r, size / 2 + r], fill=int(v))
    return m.filter(ImageFilter.GaussianBlur(size / 60))


def paste_mask(dst, mask, cx, cy):
    """Adds a centred mask into dst (lighter wins), like a dstOut cut."""
    x, y = int(cx - mask.width / 2), int(cy - mask.height / 2)
    region = Image.new('L', dst.size, 0)
    region.paste(mask, (x, y))
    return ImageChops.lighter(dst, region)


def render(m, scene):
    mid = m['id']
    th = m['theme']
    W, H = m['w'] * S, m['h'] * S
    img = Image.new('RGBA', (W, H), (10, 12, 20, 255))

    z = asset(mid, th['floor'])
    ts = int(z.width * th['floorScale'] * S)
    z = z.resize((ts, ts), Image.LANCZOS)
    for x in range(0, W, ts):
        for y in range(0, H, ts):
            img.paste(z, (x, y))
    rug = asset(mid, th['rug'])
    for r in m['rugs']:
        w = r['w'] * S
        h = int(w * rug.height / rug.width)
        img.alpha_composite(rug.resize((w, h), Image.LANCZOS), (int(r['x'] * S - w / 2), int(r['y'] * S - h / 2)))
    d = ImageDraw.Draw(img)
    for w in m['walls']:
        d.rectangle([w['x'] * S, w['y'] * S, (w['x'] + w['w']) * S, (w['y'] + w['h']) * S], fill=colour(th['wall']))
        d.rectangle([w['x'] * S, w['y'] * S, (w['x'] + w['w']) * S, (w['y'] + min(6, w['h'])) * S], fill=colour(th['wallTop']))

    # the shadow's footprints, newest brightest
    iz = sprite('efekt/iz.png')
    n = len(scene.get('prints', []))
    for i, (x, y, ang) in enumerate(scene.get('prints', [])):
        age = (n - 1 - i) / max(1, n) * 0.85
        p = iz.resize((14 * S, 28 * S), Image.LANCZOS).rotate(-math.degrees(ang + math.pi / 2), expand=True, resample=Image.BICUBIC)
        a = p.getchannel('A').point(lambda v: int(v * max(0, 1 - age) * 0.95))
        p.putalpha(a)
        img.alpha_composite(p, (int(x * S - p.width / 2), int(y * S - p.height / 2)))

    # props and actors, back to front
    items = [('prop', p['y'], p) for p in m['props']]
    for a in scene['actors']:
        items.append(('actor', a['y'], a))
    for kind, _, it in sorted(items, key=lambda t: t[1]):
        if kind == 'prop':
            im = asset(mid, it['kind'])
            h = it['h'] * S
            w = int(h * im.width / im.height)
            img.alpha_composite(im.resize((w, h), Image.LANCZOS), (int(it['x'] * S - w / 2), int(it['y'] * S - h)))
            continue
        if it['role'] == 'golge' and not it.get('seen'):
            continue
        im = sprite(f"karakter/{it['char']}/{it.get('pose', 'idle')}.png")
        h = HEIGHT[it['role']] * S
        w = int(h * im.width / im.height)
        im = im.resize((w, h), Image.LANCZOS)
        if it.get('flip'):
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        if it['role'] == 'golge':
            im.putalpha(im.getchannel('A').point(lambda v: int(v * 0.94)))
        r = (20 if it['role'] == 'golge' else 18) * S
        sh = Image.new('RGBA', img.size, (0, 0, 0, 0))
        ImageDraw.Draw(sh).ellipse([it['x'] * S - r, it['y'] * S - 5 * S, it['x'] * S + r, it['y'] * S + 5 * S], fill=(0, 0, 0, 115))
        img.alpha_composite(sh)
        lift = -6 * S if it['role'] == 'golge' else 0
        img.alpha_composite(im, (int(it['x'] * S - w / 2), int(it['y'] * S - h + lift)))

    # darkness with holes cut out for every light
    cut = Image.new('L', img.size, 0)
    v = scene['viewer']
    R = int(VISION_KACAK * m['vision']['kacak'] * S)
    cut = paste_mask(cut, radial(2 * R, [(0, 255), (0.5, 230), (1, 0)]), v['x'] * S, (v['y'] - 20) * S)
    for a in scene['actors']:
        if a['role'] == 'kacak' and a is not v:
            cut = paste_mask(cut, radial(92 * S, [(0, 170), (1, 0)]), a['x'] * S, (a['y'] - 20) * S)
        if a.get('lantern'):
            cone = Image.new('L', img.size, 0)
            cd = ImageDraw.Draw(cone)
            pts = [(a['x'] * S, a['y'] * S)]
            for i in range(9):
                ang = a['dir'] - LANTERN_HALF + 2 * LANTERN_HALF * i / 8
                pts.append((a['x'] * S + math.cos(ang) * LANTERN_RANGE * S, a['y'] * S + math.sin(ang) * LANTERN_RANGE * S))
            cd.polygon(pts, fill=255)
            fall = Image.new('L', img.size, 0)
            fall.paste(radial(2 * LANTERN_RANGE * S, [(0, 255), (0.5, 230), (1, 0)]), (int(a['x'] * S - LANTERN_RANGE * S), int(a['y'] * S - LANTERN_RANGE * S)))
            cut = ImageChops.lighter(cut, ImageChops.multiply(cone, fall))
    for l in m['lights']:
        rr = int(l['r'] * 1.25 * S)
        cut = paste_mask(cut, radial(2 * rr, [(0, 238), (0.5, 170), (1, 0)]), l['x'] * S, l['y'] * S)
    for (ox, oy) in scene.get('orbs', []):
        cut = paste_mask(cut, radial(128 * S, [(0, 204), (1, 0)]), ox * S, (oy - 22) * S)
    night = scene.get('dark', 245)
    dark = Image.new('RGBA', img.size, (2, 3, 9, night))
    dark.putalpha(ImageChops.subtract(Image.new('L', img.size, night), cut))
    img.alpha_composite(dark)

    # warm light on top of the dark
    def glow(cx, cy, r, color, peak):
        g = Image.new('RGBA', (2 * r, 2 * r), (*color, 0))
        g.putalpha(radial(2 * r, [(0, peak), (0.5, int(peak * 0.4)), (1, 0)]))
        img.alpha_composite(g, (int(cx - r), int(cy - r)))

    for l in m['lights']:
        glow(l['x'] * S, l['y'] * S, int(l['r'] * S), (255, 190, 90), 76)
        ImageDraw.Draw(img).ellipse([(l['x'] - l['r']) * S, (l['y'] - l['r']) * S, (l['x'] + l['r']) * S, (l['y'] + l['r']) * S], outline=(255, 207, 107, 56), width=S + 1)
    for a in scene['actors']:
        if a.get('lantern'):
            cone = Image.new('L', img.size, 0)
            pts = [(a['x'] * S, a['y'] * S)]
            for i in range(9):
                ang = a['dir'] - LANTERN_HALF + 2 * LANTERN_HALF * i / 8
                pts.append((a['x'] * S + math.cos(ang) * LANTERN_RANGE * S, a['y'] * S + math.sin(ang) * LANTERN_RANGE * S))
            ImageDraw.Draw(cone).polygon(pts, fill=255)
            fall = Image.new('L', img.size, 0)
            fall.paste(radial(2 * LANTERN_RANGE * S, [(0, 82), (1, 0)]), (int(a['x'] * S - LANTERN_RANGE * S), int(a['y'] * S - LANTERN_RANGE * S)))
            warm = Image.new('RGBA', img.size, (255, 207, 107, 0))
            warm.putalpha(ImageChops.multiply(cone, fall))
            img.alpha_composite(warm)
    orb = sprite('efekt/isik.png').resize((34 * S, 34 * S), Image.LANCZOS)
    for (ox, oy) in scene.get('orbs', []):
        glow(ox * S, (oy - 23) * S, 30 * S, (255, 207, 107), 140)
        img.alpha_composite(orb, (int((ox - 17) * S), int((oy - 40) * S)))
    for (x, y, _) in scene.get('prints', [])[-3:]:
        glow(x * S, y * S, 12 * S, (127, 211, 255), 90)
    for a in scene['actors']:
        if a['role'] == 'golge' and not a.get('seen') and a.get('eyes'):
            for dx in (-7, 7):
                ImageDraw.Draw(img).ellipse([(a['x'] + dx - 3.5) * S, (a['y'] - 52 - 3.5) * S, (a['x'] + dx + 3.5) * S, (a['y'] - 52 + 3.5) * S], fill=(232, 240, 255, 230))

    cx, cy, cw, ch = scene['crop']
    card = img.crop((int((cx - cw / 2) * S), int((cy - ch / 2) * S), int((cx + cw / 2) * S), int((cy + ch / 2) * S)))
    return card.convert('RGB').resize((1080, int(1080 * ch / cw)), Image.LANCZOS)


def trail(x0, y0, x1, y1, n):
    """Footprints from (x0, y0) to (x1, y1), alternating left and right like the game lays them."""
    ang = math.atan2(y1 - y0, x1 - x0)
    out = []
    for i in range(n):
        t = i / max(1, n - 1)
        side = 6 if i % 2 else -6
        out.append((x0 + (x1 - x0) * t - math.sin(ang) * side, y0 + (y1 - y0) * t + math.cos(ang) * side, ang))
    return out


SCENES = {
    # Eski Köşk: through the door between two rooms, lantern in hand, something following
    'kosk': {
        'crop': (470, 340, 860, 637),
        'dark': 120,
        'actors': [
            {'role': 'kacak', 'char': 'fener', 'x': 600, 'y': 395, 'dir': math.pi, 'lantern': True, 'pose': 'kos', 'flip': True, 'viewer': True},
            {'role': 'kacak', 'char': 'mumkedi', 'x': 330, 'y': 430},
            {'role': 'golge', 'char': 'perde', 'x': 690, 'y': 380, 'eyes': True},
        ],
        'prints': trail(800, 300, 712, 368, 5),
        'orbs': [(410, 470)],
    },
    # Kış Bahçesi: open ground round the fountain, two runners after the lights
    'sera': {
        'crop': (800, 590, 860, 637),
        'dark': 120,
        'actors': [
            {'role': 'kacak', 'char': 'bocu', 'x': 640, 'y': 650, 'dir': -0.35, 'lantern': True, 'pose': 'kos', 'viewer': True},
            {'role': 'kacak', 'char': 'kurbaga', 'x': 850, 'y': 730, 'pose': 'kos'},
            {'role': 'golge', 'char': 'perde', 'x': 950, 'y': 560},
        ],
        'prints': trail(1060, 470, 960, 552, 6),
        'orbs': [(700, 520), (905, 720)],
    },
    # Kütüphane: the shadow steps into a candle pool and shows itself
    'kutuphane': {
        'crop': (740, 560, 860, 637),
        'dark': 120,
        'actors': [
            {'role': 'kacak', 'char': 'baykus', 'x': 600, 'y': 600, 'dir': 0.35, 'lantern': True, 'pose': 'korku', 'viewer': True},
            {'role': 'kacak', 'char': 'mantar', 'x': 540, 'y': 470, 'pose': 'kos'},
            {'role': 'golge', 'char': 'perde', 'x': 745, 'y': 655, 'seen': True, 'pose': 'atil'},
        ],
        'prints': trail(890, 715, 765, 662, 5),
        'orbs': [(900, 520)],
    },
}


if __name__ == '__main__':
    maps = load("import { MAPS } from './src/game/map'; console.log(JSON.stringify(MAPS));")
    os.makedirs(OUT, exist_ok=True)
    for mid, scene in SCENES.items():
        scene['viewer'] = next(a for a in scene['actors'] if a.get('viewer'))
        card = render(maps[mid], scene)
        path = os.path.join(OUT, mid + '.jpg')
        card.save(path, quality=85, optimize=True, progressive=True)
        print(path, card.size, os.path.getsize(path) // 1024, 'KB')
