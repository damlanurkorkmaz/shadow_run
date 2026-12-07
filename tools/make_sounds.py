"""Oyunun ses efektlerini kodla üretir (dışarıdan ses dosyası gerekmez).

    python3 tools/make_sounds.py

assets/ses/*.wav dosyalarını yazar. Hepsi 22.05 kHz, mono, 16-bit.
"""
import os
import wave

import numpy as np

SR = 22050
OUT = 'assets/ses'
rng = np.random.default_rng(7)


def t(sec):
    return np.arange(int(SR * sec)) / SR


def env(n, attack=0.005, release=0.2, sec=None):
    """Simple attack + exponential release envelope."""
    x = np.arange(n) / SR
    a = np.clip(x / max(attack, 1e-4), 0, 1)
    r = np.exp(-x / max(release, 1e-4))
    return a * r


def lowpass(x, cutoff):
    # one-pole low-pass, good enough for soft noises
    rc = 1 / (2 * np.pi * cutoff)
    k = (1 / SR) / (rc + 1 / SR)
    y = np.zeros_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc += k * (v - acc)
        y[i] = acc
    return y


def save(name, x, peak=0.85):
    x = np.asarray(x, dtype=np.float64)
    m = np.max(np.abs(x)) or 1
    x = x / m * peak
    os.makedirs(OUT, exist_ok=True)
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())
    print(name, f'{len(x) / SR:.2f}s')


def thump(freq=55, sec=0.18, drop=0.5):
    x = t(sec)
    f = freq * (1 + drop * np.exp(-x * 30))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * env(len(x), 0.003, sec / 3)


# heartbeat: lub-dub
beat = np.zeros(int(SR * 0.6))
lub = thump(58, 0.2)
dub = thump(50, 0.2) * 0.7
beat[: len(lub)] += lub
o = int(SR * 0.22)
beat[o : o + len(dub)] += dub
save('kalp', beat, 0.95)

# orb pickup: bright two-note chime
x = t(0.7)
chime = (np.sin(2 * np.pi * 1046 * x) + 0.5 * np.sin(2 * np.pi * 1568 * x)) * env(len(x), 0.002, 0.18)
x2 = t(0.6)
chime2 = (np.sin(2 * np.pi * 1568 * x2) + 0.4 * np.sin(2 * np.pi * 2093 * x2)) * env(len(x2), 0.002, 0.22)
out = np.zeros(int(SR * 0.8))
out[: len(chime)] += chime
out[int(SR * 0.07) : int(SR * 0.07) + len(chime2)] += chime2 * 0.8
save('isik', out, 0.7)

# lantern on/off: switch click with a tiny buzz
def click(pitch):
    n = int(SR * 0.09)
    noise = rng.standard_normal(n) * env(n, 0.0005, 0.006)
    x = t(0.09)
    tone = np.sin(2 * np.pi * pitch * x) * env(n, 0.001, 0.03) * 0.5
    return noise + tone

save('fener_ac', click(2200), 0.6)
save('fener_kapa', click(1300), 0.5)

# caught: falling whoosh and a low hit
x = t(0.9)
f = 700 * np.exp(-x * 3.2) + 90
sweep = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(x), 0.01, 0.4)
noise = lowpass(rng.standard_normal(len(x)), 1200) * env(len(x), 0.02, 0.3) * 2
hit = np.zeros(len(x))
th = thump(45, 0.4, 1.2)
hit[int(SR * 0.35) : int(SR * 0.35) + len(th)] += th * 1.4
save('yakalandi', sweep + noise + hit, 0.9)

# blackout: deep boom with a sucked-in swell before it
x = t(1.6)
swell = lowpass(rng.standard_normal(len(x)), 500) * np.clip(x / 0.6, 0, 1) ** 2 * (x < 0.6)
boom = np.zeros(len(x))
b = thump(38, 1.0, 1.5)
boom[int(SR * 0.6) : int(SR * 0.6) + len(b)] += b * 2.5
save('karartma', swell * 3 + boom, 0.95)

# dash: quick airy whoosh
x = t(0.35)
n = rng.standard_normal(len(x))
w = lowpass(n, 2500) - lowpass(n, 400)
shape = np.sin(np.pi * np.clip(x / 0.35, 0, 1)) ** 2
save('atil', w * shape, 0.7)

# shadow step: muffled soft pad
n = int(SR * 0.16)
step = lowpass(rng.standard_normal(n), 380) * env(n, 0.004, 0.04)
save('adim', step, 0.8)

# UI tick for the draw and countdown
x = t(0.06)
save('tik', np.sin(2 * np.pi * 1800 * x) * env(len(x), 0.0008, 0.012), 0.5)

# win / lose stingers
def arp(notes, step_s=0.11, decay=0.35):
    out = np.zeros(int(SR * (step_s * len(notes) + 0.8)))
    for i, fr in enumerate(notes):
        x = t(0.8)
        tone = (np.sin(2 * np.pi * fr * x) + 0.3 * np.sin(2 * np.pi * fr * 2 * x)) * env(len(x), 0.003, decay)
        o = int(SR * step_s * i)
        out[o : o + len(tone)] += tone
    return out

save('kazandi', arp([523, 659, 784, 1046]), 0.7)
save('kaybetti', arp([440, 349, 294, 220], 0.16, 0.5), 0.7)

# ambience: 8 s seamless low drone with slow air (loops cleanly: whole cycles)
sec = 8.0
x = t(sec)
drone = (
    np.sin(2 * np.pi * 55 * x)
    + 0.6 * np.sin(2 * np.pi * 82.5 * x + 0.3 * np.sin(2 * np.pi * 0.25 * x))
    + 0.3 * np.sin(2 * np.pi * 110.25 * x)
)
air = lowpass(rng.standard_normal(len(x)), 300)
air = air * (0.6 + 0.4 * np.sin(2 * np.pi * x / sec) ** 2)
mix = drone * 0.5 + air * 4
fade = int(SR * 0.4)
# crossfade the tail into the head so the loop has no click
mix[:fade] = mix[:fade] * np.linspace(0, 1, fade) + mix[-fade:] * np.linspace(1, 0, fade)
mix = mix[: len(mix) - fade]
save('ambiyans', mix, 0.45)
