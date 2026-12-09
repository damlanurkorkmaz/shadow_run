"""Ham Higgsfield görsellerini oyuna hazırlar: kırpar, küçültür, yarı saydam kenar kirini temizler.

    python3 tools/process_assets.py <ham klasör> assets
"""
import os, sys
from PIL import Image

SRC = sys.argv[1]
OUT = sys.argv[2]

CHAR = {
    'fener': {'idle': 'Single-game-sprite-of-this-exact-charact.png', 'kos': 'kacak_kos.png', 'korku': 'kacak_korku.png'},
    'mumkedi': {'idle': 'mumkedi_idle.png', 'kos': 'mumkedi_kos.png', 'korku': 'mumkedi_korku.png'},
    'bocu': {'idle': 'bocu_idle.png', 'kos': 'bocu_kos.png', 'korku': 'bocu_korku.png'},
    'kurbaga': {'idle': 'kurbaga_idle.png', 'kos': 'kurbaga_kos.png', 'korku': 'kurbaga_korku.png'},
    'baykus': {'idle': 'baykus_idle.png', 'kos': 'baykus_kos.png', 'korku': 'baykus_korku.png'},
    'mantar': {'idle': 'mantar_idle.png', 'kos': 'mantar_kos.png', 'korku': 'mantar_korku.png'},
    'kivilcim': {'idle': 'kivilcim_idle.png', 'kos': 'kivilcim_kos.png', 'korku': 'kivilcim_korku.png'},
    'murekkep': {'idle': 'golge_idle.png', 'atil': 'golge_atil.png'},
    'perde': {'idle': 'perde_idle.png', 'atil': 'perde_atil.png'},
    'dolap': {'idle': 'dolap_idle.png', 'atil': 'dolap_atil.png'},
}
PROPS = ['koltuk', 'kitaplik', 'masa', 'kutu', 'lamba', 'bitki']
FX = {'isik': 128, 'iz': 96, 'kucuk_golge': 256}

def clean(im, size):
    im = im.convert('RGBA')
    r, g, b, a = im.split()
    a = a.point(lambda v: 0 if v < 24 else v)
    im = Image.merge('RGBA', (r, g, b, a))
    box = a.getbbox()
    if box:
        im = im.crop(box)
    im.thumbnail((size, size), Image.LANCZOS)
    return im

def save(im, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, optimize=True)
    print(path, im.size, os.path.getsize(path) // 1024, 'KB')

for cid, poses in CHAR.items():
    for pose, fn in poses.items():
        save(clean(Image.open(os.path.join(SRC, fn)), 320), f'{OUT}/karakter/{cid}/{pose}.png')
for p in PROPS:
    save(clean(Image.open(os.path.join(SRC, p + '.png')), 400), f'{OUT}/harita/{p}.png')
save(clean(Image.open(os.path.join(SRC, 'hali.png')), 560), f'{OUT}/harita/hali.png')
z = Image.open(os.path.join(SRC, 'zemin.png')).convert('RGB').resize((512, 512), Image.LANCZOS)
save(z, f'{OUT}/harita/zemin.png')
for name, size in FX.items():
    save(clean(Image.open(os.path.join(SRC, name + '.png')), size), f'{OUT}/efekt/{name}.png')

# Kış Bahçesi (sera) – processed only when its raw files are in SRC
SERA_PROPS = {'cesme': 420, 'bank': 400, 'palmiye': 420, 'monstera': 400, 'raf': 400, 'fener_direk': 400, 'el_arabasi': 400}
if os.path.exists(os.path.join(SRC, 'cesme.png')):
    for name, size in SERA_PROPS.items():
        save(clean(Image.open(os.path.join(SRC, name + '.png')), size), f'{OUT}/harita/sera/{name}.png')
    save(clean(Image.open(os.path.join(SRC, 'yosun.png')), 480), f'{OUT}/harita/sera/yosun.png')
    zs = Image.open(os.path.join(SRC, 'zemin_sera.png')).convert('RGB').resize((512, 512), Image.LANCZOS)
    # moonlit: darker and a touch cooler than the raw terracotta
    r, g, b = zs.split()
    zs = Image.merge('RGB', (r.point(lambda v: int(v * 0.62)), g.point(lambda v: int(v * 0.68)), b.point(lambda v: int(v * 0.8))))
    save(zs, f'{OUT}/harita/sera/zemin_sera.png')

# Kütüphane – processed only when its raw files are in SRC
LIB_PROPS = {'raf_uzun': 480, 'okuma_masasi': 420, 'merdiven': 420, 'kure': 400, 'kitap_yigini': 360, 'samdan': 420}
if os.path.exists(os.path.join(SRC, 'raf_uzun.png')):
    for name, size in LIB_PROPS.items():
        save(clean(Image.open(os.path.join(SRC, name + '.png')), size), f'{OUT}/harita/kutuphane/{name}.png')
    save(clean(Image.open(os.path.join(SRC, 'hali_kutuphane.png')), 560), f'{OUT}/harita/kutuphane/hali_kutuphane.png')
    zk = Image.open(os.path.join(SRC, 'zemin_kutuphane.png')).convert('RGB').resize((512, 512), Image.LANCZOS)
    zk = zk.point(lambda v: int(v * 0.7))  # candlelit, not daylight
    save(zk, f'{OUT}/harita/kutuphane/zemin_kutuphane.png')

# Harita kapakları (harita seçimi ve lobi kartları) – SRC'de varsa işlenir
for mid in ('kosk', 'sera', 'kutuphane'):
    src = os.path.join(SRC, f'kapak_{mid}.png')
    if os.path.exists(src):
        os.makedirs(f'{OUT}/harita/kapak', exist_ok=True)
        Image.open(src).convert('RGB').resize((1024, 688), Image.LANCZOS).save(f'{OUT}/harita/kapak/{mid}.jpg', quality=84, optimize=True, progressive=True)
