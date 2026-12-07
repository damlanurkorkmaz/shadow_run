"""Uygulama ikonlarını tek bir kare görselden üretir.

    python3 tools/make_icons.py <ikon.png>

- assets/icon.png                  iOS ve genel ikon: 1024x1024, saydamlıksız (App Store şartı)
- assets/android-icon-foreground.png  Android uyarlanabilir ikon ön yüzü (maske ortadan kırpar)
- assets/android-icon-background.png  düz gece mavisi zemin
- assets/favicon.png               web için 48x48
"""
import sys
from PIL import Image

BG = (11, 15, 26)

src = Image.open(sys.argv[1]).convert('RGBA')
side = min(src.size)
left = (src.width - side) // 2
top = (src.height - side) // 2
square = src.crop((left, top, left + side, top + side)).resize((1024, 1024), Image.LANCZOS)

flat = Image.new('RGB', (1024, 1024), BG)
flat.paste(square, (0, 0), square)
flat.save('assets/icon.png', optimize=True)

# Android shows roughly the middle 66% of a 108dp layer, so the art is scaled down
# a little to keep the character inside the visible circle on every launcher.
fg = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
inner = flat.resize((860, 860), Image.LANCZOS)
fg.paste(inner, ((1024 - 860) // 2, (1024 - 860) // 2))
fg.save('assets/android-icon-foreground.png', optimize=True)

Image.new('RGB', (1024, 1024), BG).save('assets/android-icon-background.png', optimize=True)
flat.resize((48, 48), Image.LANCZOS).save('assets/favicon.png', optimize=True)
print('ikonlar hazır')
