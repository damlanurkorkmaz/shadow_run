"""Shadow Run fon müziklerini kodla besteler ve sentezler (dış kaynak, lisans yok).

    python3 tools/make_music.py

assets/ses/muzik_menu.m4a  : "Eski Köşk Ninnisi"  – 3/4 müzik kutusu valsi, sıcak ve gizemli
assets/ses/muzik_yakalandi.m4a: "Yakalandın" – yakalanınca çalan dehşet döngüsü
assets/ses/dehset.wav      : yakalanma anındaki korku vurgusu
assets/ses/muzik_oyun.m4a  : "Gölge Peşinde"      – mistik kovalamaca: çelesta arpejleri, hayalet koro, theremin

Her parça kesintisiz döner: notalar dairesel bir tampona yazılır, sona taşan
kuyruklar (yankı dahil) başa eklenir, bu yüzden döngü noktasında tık olmaz.
ffmpeg gerekir. Telefon hoparlörü için 70 Hz altı kesilir; sürekli gürültü katmanı yoktur.
"""
import os
import subprocess
import tempfile
import wave

import numpy as np
from scipy.signal import butter, sosfilt

SR = 32000
OUT = 'assets/ses'
rng = np.random.default_rng(11)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def tt(sec):
    return np.arange(int(SR * sec)) / SR


class Track:
    def __init__(self, seconds):
        self.n = int(round(seconds * SR))
        self.buf = np.zeros((2, self.n))

    def add(self, sig, at_sec, pan=0.0, gain=1.0):
        """Writes sig at at_sec; anything past the end wraps to the start."""
        start = int(round(at_sec * SR))
        idx = (start + np.arange(len(sig))) % self.n
        l = np.cos((pan + 1) * np.pi / 4) * gain
        r = np.sin((pan + 1) * np.pi / 4) * gain
        np.add.at(self.buf[0], idx, sig * l)
        np.add.at(self.buf[1], idx, sig * r)


# ---------- instruments ----------

def music_box(f, dur, bright=1.0):
    """Celesta / music box: bell-like partials, each decaying at its own rate."""
    length = dur + 1.8
    x = tt(length)
    out = np.zeros_like(x)
    for ratio, amp, tau in ((1, 1.0, 1.3), (2.0, 0.28 * bright, 0.55), (3.0, 0.1 * bright, 0.35), (4.18, 0.07 * bright, 0.2)):
        if f * ratio > SR / 2.2:
            continue
        out += amp * np.sin(2 * np.pi * f * ratio * x) * np.exp(-x / tau)
    att = np.clip(x / 0.002, 0, 1)
    # damp after the written length so long notes ring and short ones stay neat
    damp = np.where(x > dur + 0.25, np.exp(-(x - dur - 0.25) / 0.35), 1.0)
    return out * att * damp


def pluck(f, decay=0.6, harmonics=10, bright=1.0):
    """Harp / pizzicato string: additive harmonics, higher ones die faster."""
    length = decay * 4
    x = tt(length)
    out = np.zeros_like(x)
    for k in range(1, harmonics + 1):
        if f * k > SR / 2.2:
            break
        amp = (1 / k ** 1.25) * (bright if k > 1 else 1)
        out += amp * np.sin(2 * np.pi * f * k * x + rng.uniform(0, 0.3)) * np.exp(-x * (1 / decay) * (1 + 0.35 * (k - 1) ** 1.2))
    att = np.clip(x / 0.003, 0, 1)
    return out * att


def pad(freqs, dur, attack=0.9, release=1.2, cutoff=1400):
    """Soft string pad: detuned saw-ish voices, low-passed, slow swell."""
    length = dur + release
    x = tt(length)
    out = np.zeros_like(x)
    for f in freqs:
        for cents in (-7, 0, 7):
            fc = f * 2 ** (cents / 1200)
            ph = rng.uniform(0, 2 * np.pi)
            for k in range(1, 9):
                if fc * k > SR / 2.2:
                    break
                out += (1 / k) * np.sin(2 * np.pi * fc * k * x + ph * k)
    env = np.clip(x / attack, 0, 1) ** 2
    env *= np.where(x > dur, np.exp(-(x - dur) / (release / 3)), 1.0)
    out *= env
    sos = butter(2, cutoff, 'low', fs=SR, output='sos')
    return sosfilt(sos, out)


def woodblock(pitch=1700):
    x = tt(0.12)
    return (np.sin(2 * np.pi * pitch * x) + 0.4 * np.sin(2 * np.pi * pitch * 1.48 * x)) * np.exp(-x / 0.018)


def soft_drum():
    x = tt(0.4)
    f = 95 * (1 + 0.6 * np.exp(-x * 25))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x / 0.12) * np.clip(x / 0.004, 0, 1)


# ---------- mixing ----------

def reverb(track, seconds=2.4, wet=0.28, cutoff=3500):
    """Circular convolution with a soft decaying noise tail (seamless)."""
    n = track.n
    m = min(int(seconds * SR), n)
    x = tt(m / SR)
    sos = butter(2, cutoff, 'low', fs=SR, output='sos')
    out = np.empty_like(track.buf)
    for ch in range(2):
        ir = sosfilt(sos, rng.standard_normal(m)) * np.exp(-x / (seconds / 5))
        ir[: int(0.012 * SR)] = 0  # small pre-delay
        ir /= np.sqrt(np.sum(ir ** 2))
        irp = np.zeros(n)
        irp[:m] = ir
        w = np.fft.irfft(np.fft.rfft(track.buf[ch]) * np.fft.rfft(irp), n)
        out[ch] = track.buf[ch] + wet * w
    track.buf = out


def master(track, name, peak=0.82):
    y = track.buf
    # cut rumble the phone speaker turns into buzz; filter twice around the loop so it stays seamless
    sos = butter(2, 70, 'high', fs=SR, output='sos')
    y = np.stack([sosfilt(sos, np.concatenate([c, c]))[len(c):] for c in y])
    y = y / np.max(np.abs(y)) * 1.15
    y = np.tanh(y)  # gentle limiter
    y = y / np.max(np.abs(y)) * peak
    os.makedirs(OUT, exist_ok=True)
    pcm = (y.T * 32767).astype('<i2')
    # AAC in an .m4a keeps the app small; the mp4 edit list keeps the loop gapless
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, name + '.wav')
        with wave.open(wav, 'wb') as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        dst = os.path.join(OUT, name + '.m4a')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-c:a', 'aac', '-b:a', '96k', dst], check=True)
    print(name, f'{track.n / SR:.1f}s')


# chord tones (MIDI)
CH = {
    'Dm': (62, 65, 69), 'Bb': (58, 62, 65), 'F': (60, 65, 69), 'C': (60, 64, 67),
    'Gm': (58, 62, 67), 'A': (61, 64, 69), 'A7': (61, 64, 67), 'Am': (60, 64, 69),
}
ROOT = {'Dm': 38, 'Bb': 34, 'F': 41, 'C': 36, 'Gm': 43, 'A': 45, 'A7': 45, 'Am': 45}


# ================= menu: "Eski Köşk Ninnisi" =================

def menu():
    bpm, beats = 80, 3
    b = 60 / bpm
    bars = ['Dm', 'Bb', 'F', 'C', 'Dm', 'Gm', 'A7', 'Dm', 'Bb', 'F', 'Gm', 'Dm', 'Bb', 'C', 'A', 'Dm']
    melody = [
        [(0, 69, 1), (1, 74, 1), (2, 77, 1)],
        [(0, 81, 2), (2, 79, 1)],
        [(0, 77, 1), (1, 76, 1), (2, 77, 1)],
        [(0, 79, 2), (2, 76, 1)],
        [(0, 69, 1), (1, 74, 1), (2, 77, 1)],
        [(0, 82, 2), (2, 81, 1)],
        [(0, 79, 1), (1, 76, 1), (2, 73, 1)],
        [(0, 74, 3)],
        [(0, 77, 1), (1, 82, 1), (2, 81, 1)],
        [(0, 81, 2), (2, 77, 1)],
        [(0, 79, 1), (1, 82, 1), (2, 86, 1)],
        [(0, 81, 2), (2, 77, 1)],
        [(0, 86, 1), (1, 84, 1), (2, 82, 1)],
        [(0, 81, 1), (1, 79, 1), (2, 76, 1)],
        [(0, 76, 1), (1, 73, 1), (2, 69, 1)],
        [(0, 74, 3)],
    ]
    passes = 2  # second pass: melody an octave up, softer, with counter-line
    bar_s = beats * b
    tr = Track(len(bars) * bar_s * passes)
    for p in range(passes):
        for i, ch in enumerate(bars):
            t0 = (p * len(bars) + i) * bar_s
            # waltz left hand: low harp root, then two soft chord plucks
            tr.add(pluck(midi(ROOT[ch]), 0.9, bright=0.7), t0, -0.25, 0.55)
            for beat in (1, 2):
                for k, note in enumerate(CH[ch]):
                    tr.add(pluck(midi(note), 0.5, bright=0.5), t0 + beat * b + k * 0.012, 0.25 - 0.15 * k, 0.12)
            # warm pad underneath
            tr.add(pad([midi(n) for n in CH[ch]], bar_s, attack=1.0, release=1.4, cutoff=1100), t0, 0.0, 0.035)
            for beat, note, d in melody[i]:
                up = 12 if p == 1 else 0
                tr.add(music_box(midi(note + up), d * b, bright=0.9), t0 + beat * b, 0.15, 0.42 if p == 0 else 0.3)
                if p == 1:  # soft lower echo on the second pass
                    tr.add(music_box(midi(note), d * b, bright=0.6), t0 + beat * b + b / 2, -0.3, 0.12)
    reverb(tr, 2.8, 0.34)
    master(tr, 'muzik_menu')


# ================= game: "Gölge Peşinde" =================

def theremin(notes, b, total_sec):
    """One continuous gliding voice: portamento between notes, vibrato, soft swells.
    notes: list of (start_beat, midi, beats)."""
    n = int(total_sec * SR)
    x = np.arange(n) / SR
    target = np.full(n, np.nan)
    amp = np.zeros(n)
    for beat, note, d in notes:
        s0 = int(beat * b * SR)
        s1 = min(n, int((beat + d) * b * SR))
        target[s0:s1] = midi(note)
        seg = np.arange(s1 - s0) / SR
        dur = (s1 - s0) / SR
        # swell in, sing, ease out a little before the next note
        amp[s0:s1] = np.clip(seg / 0.12, 0, 1) * (0.75 + 0.25 * np.exp(-seg / 0.5)) * np.clip((dur - seg) / 0.08 + 0.55, 0.55, 1)
    # hold pitch through gaps, then glide (one-pole) for portamento
    last = midi(62)
    for i in range(n):
        if np.isnan(target[i]):
            target[i] = last
        last = target[i]
    k = 1 - np.exp(-1 / (0.07 * SR))
    f = np.empty(n)
    acc = target[0]
    for i in range(n):
        acc += k * (target[i] - acc)
        f[i] = acc
    vib = 1 + 0.007 * np.sin(2 * np.pi * 5.4 * x)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    tone = np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.07 * np.sin(3 * ph)
    amp = sosfilt(butter(1, 30, 'low', fs=SR, output='sos'), amp)  # no clicks at note edges
    return tone * amp


def choir(freqs, dur, attack=1.4, release=1.6):
    """Ghostly 'ooh': harmonics shaped by two vowel formants, slow vibrato."""
    length = dur + release
    x = tt(length)
    out = np.zeros_like(x)
    for f in freqs:
        for cents in (-6, 0, 6):
            fc = f * 2 ** (cents / 1200)
            vib = 1 + 0.004 * np.sin(2 * np.pi * (4.6 + cents / 20) * x + rng.uniform(0, 6))
            ph = 2 * np.pi * np.cumsum(fc * vib) / SR
            for k in range(1, 14):
                fk = fc * k
                if fk > SR / 2.2:
                    break
                a = np.exp(-((fk - 350) / 180) ** 2) + 0.45 * np.exp(-((fk - 820) / 240) ** 2) + 0.02
                out += a * np.sin(k * ph)
    env = np.clip(x / attack, 0, 1) ** 2 * np.where(x > dur, np.exp(-(x - dur) / (release / 3)), 1.0)
    return out * env


def bell(f, sec=4.0):
    x = tt(sec)
    out = np.zeros_like(x)
    for ratio, a, tau in ((1, 1, 2.2), (2.0, 0.5, 1.4), (2.42, 0.35, 1.0), (3.0, 0.25, 0.8), (4.5, 0.18, 0.5), (5.9, 0.1, 0.3)):
        out += a * np.sin(2 * np.pi * f * ratio * x) * np.exp(-x / tau)
    return out * np.clip(x / 0.003, 0, 1)


def breath_pulse(f, sec):
    """Soft low swell, felt more than heard: keeps a sense of motion without a beat."""
    x = tt(sec)
    tone = np.sin(2 * np.pi * f * x) + 0.4 * np.sin(4 * np.pi * f * x) + 0.15 * np.sin(6 * np.pi * f * x)
    return tone * np.sin(np.pi * np.clip(x / sec, 0, 1)) ** 2


GCH = {'Dm': (62, 65, 69), 'Bb': (62, 65, 70), 'Eb': (63, 67, 70), 'A': (61, 64, 69), 'Gm': (62, 67, 70)}
GROOT = {'Dm': 50, 'Bb': 46, 'Eb': 51, 'A': 45, 'Gm': 43}
HARMONIC_MINOR = [62, 64, 65, 67, 69, 70, 73]


def game():
    """Mystic chase in D harmonic minor: rolling celesta, ghost choir, theremin tune, no drums."""
    bpm, beats = 112, 4
    b = 60 / bpm
    intro = ['Dm', 'Bb', 'Eb', 'A'] * 2
    verse = ['Dm', 'Bb', 'Eb', 'A'] * 2
    bridge = ['Gm', 'Dm', 'Bb', 'A', 'Gm', 'Eb', 'A', 'A']
    sections = [('intro', intro), ('verse', verse), ('bridge', bridge)]
    tunes = {
        'verse': [
            [(0, 74, 1), (1, 77, 1), (2, 81, 2)],
            [(0, 82, 1.5), (1.5, 81, .5), (2, 77, 2)],
            [(0, 79, 1), (1, 82, 1), (2, 87, 1.5), (3.5, 86, .5)],
            [(0, 85, 2), (2, 81, 1), (3, 76, 1)],
            [(0, 74, 1), (1, 77, 1), (2, 81, 1), (3, 86, 1)],
            [(0, 84, 1), (1, 82, 1), (2, 81, 2)],
            [(0, 82, 1), (1, 79, 1), (2, 75, 1), (3, 79, 1)],
            [(0, 76, 1), (1, 73, 1), (2, 69, 2)],
        ],
        'bridge': [
            [(0, 79, 1), (1, 82, 1), (2, 86, 2)],
            [(0, 86, 1), (1, 84, 1), (2, 81, 2)],
            [(0, 82, 1), (1, 81, 1), (2, 79, 1), (3, 77, 1)],
            [(0, 76, 1), (1, 77, 1), (2, 79, 1), (3, 81, 1)],
            [(0, 82, 2), (2, 86, 2)],
            [(0, 87, 2), (2, 86, 1), (3, 82, 1)],
            [(0, 85, 2), (2, 81, 2)],
            [(0, 81, 2), (2, 80, 1), (3, 81, 1)],
        ],
    }
    bar_s = beats * b
    total = sum(len(c) for _, c in sections)
    tr = Track(total * bar_s)
    bar = 0
    for name, chords in sections:
        sec_start = bar * bar_s
        line = []
        for i, ch in enumerate(chords):
            t0 = bar * bar_s
            tones = GCH[ch]
            r = GROOT[ch]
            # rolling celesta arpeggio, up and back down over two octaves (16ths once the tune is in)
            arp = [tones[0], tones[1], tones[2], tones[0] + 12, tones[1] + 12, tones[0] + 12, tones[2], tones[1]]
            per = 8 if name == 'intro' else 16
            step = bar_s / per
            for k in range(per):
                note = arp[k % 8]
                g = 0.12 if k % 8 == 0 else (0.08 if per == 8 else 0.06)
                tr.add(music_box(midi(note + 12), step * 0.8, bright=0.6), t0 + k * step, -0.45 if k % 2 else 0.45, g)
            # soft pizzicato bass walking in eighths, gives the chase its feet
            if name != 'intro':
                for k, off in enumerate((0, 7, 12, 7, 0, 7, 12, 7)):
                    tr.add(pluck(midi(r - 12 + off if r > 47 else r + off), 0.18, bright=0.7), t0 + k * b / 2, -0.15, 0.2 if k % 4 == 0 else 0.13)
            # ghost choir and a breathing low pulse twice a bar
            tr.add(choir([midi(n) for n in tones], bar_s, attack=1.0, release=1.2), t0, 0.0, 0.02)
            for beat in range(4):
                tr.add(breath_pulse(midi(r - 12 if r > 47 else r), b), t0 + beat * b, 0.0, 0.14 if beat % 2 == 0 else 0.09)
            if i % 4 == 0:
                tr.add(bell(midi(r - 12 if r > 47 else r)), t0, -0.2, 0.16)
            if i == len(chords) - 1:  # harp glissando into the next section
                run = [n + 12 * o for o in (0, 1) for n in HARMONIC_MINOR]
                for k, note in enumerate(run):
                    tr.add(pluck(midi(note), 0.5, bright=0.6), t0 + 3 * b + k * (b / len(run)), -0.3 + k * 0.04, 0.08)
            if name in tunes:
                for beat, note, d in tunes[name][i]:
                    line.append((i * beats + beat, note, d))
            bar += 1
        if line:
            voice = theremin(line, b, len(chords) * bar_s + 0.5)
            tr.add(voice, sec_start, 0.1, 0.2)
            # a ghost of the tune an octave up on music box in the bridge
            if name == 'bridge':
                for beat, note, d in line:
                    tr.add(music_box(midi(note + 12), d * b * 0.5, bright=0.7), sec_start + beat * b, -0.25, 0.06)
    reverb(tr, 3.0, 0.36, cutoff=3000)
    master(tr, 'muzik_oyun')


# ================= caught: "Yakalandın" =================

def warped_box(notes, b, total_sec):
    """Out-of-tune music box with tape wobble: the lullaby gone wrong."""
    out = np.zeros(int(total_sec * SR))
    for beat, note, d in notes:
        sig = music_box(midi(note), d * b, bright=0.8)
        x = np.arange(len(sig)) / SR
        wob = 1 + 0.018 * np.sin(2 * np.pi * 0.7 * x + rng.uniform(0, 6)) - 0.012 * x  # sags as it rings
        idx = np.clip(np.cumsum(wob), 0, len(sig) - 1)
        sig = np.interp(idx, np.arange(len(sig)), sig)
        s0 = int(beat * b * SR)
        e = min(len(out), s0 + len(sig))
        out[s0:e] += sig[: e - s0]
    return out


def heartbeat():
    x = tt(0.6)
    def thump(at, f, g):
        y = np.zeros_like(x)
        m = x >= at
        xx = x[m] - at
        y[m] = g * np.sin(2 * np.pi * f * (1 + 0.4 * np.exp(-xx * 30)) * xx) * np.exp(-xx / 0.09)
        return y
    return thump(0, 85, 1.0) + thump(0.22, 78, 0.7)


def caught():
    """Dread loop: dissonant drone, warped lullaby, irregular heartbeat, bell tolls."""
    b = 1.0  # 60 BPM, loose
    total = 32.0
    tr = Track(total)
    # dissonant drone: D, Eb, Ab (tritone) – slow swells, overlapping across the loop
    for k, start in enumerate(np.arange(0, total, 8.0)):
        tr.add(choir([midi(50), midi(51), midi(56)], 8.5, attack=3.0, release=3.0), start, -0.2 + 0.4 * (k % 2), 0.035)
        tr.add(pad([midi(38 + 12), midi(39 + 12)], 8.0, attack=2.5, release=2.5, cutoff=600), start, 0.0, 0.05)
    # glassy beating high cluster, very soft
    for start in (4.0, 20.0):
        x = tt(10.0)
        glass = (np.sin(2 * np.pi * 1175 * x) + np.sin(2 * np.pi * 1245 * x)) * np.sin(np.pi * x / 10.0) ** 2
        tr.add(glass, start, 0.5 if start < 10 else -0.5, 0.012)
    # the lullaby, slow and sagging
    lull = [(0, 81, 2), (2, 80, 2), (4, 77, 2), (6, 76, 3), (10, 74, 2), (12, 73, 2), (14, 70, 4),
            (18, 81, 2), (20, 82, 1), (21, 81, 1), (22, 77, 3), (26, 75, 2), (28, 74, 3.5)]
    tr.add(warped_box(lull, b, total), 0.5, 0.2, 0.33)
    # irregular heartbeat, getting closer together
    t = 1.5
    gap = 2.6
    while t < total - 0.5:
        tr.add(heartbeat(), t, 0.0, 0.5)
        t += gap
        gap = max(1.1, gap * 0.9)
    for start in (0.0, 16.0):
        tr.add(bell(midi(38 + 12), 6.0), start, -0.3, 0.2)
        tr.add(bell(midi(44 + 12), 6.0), start + 0.03, 0.3, 0.08)  # tritone overtone
    reverb(tr, 4.5, 0.5, cutoff=2600)
    master(tr, 'muzik_yakalandi', peak=0.8)


def scare_sting():
    """One-shot when you are caught: cluster stab, a falling shriek and a low boom (mono SFX)."""
    sec = 2.2
    x = tt(sec)
    stab_ = np.zeros_like(x)
    for n in (50, 51, 56, 57, 62, 63, 68):
        for cents in (-15, 15):
            f = midi(n) * 2 ** (cents / 1200)
            for k in range(1, 7):
                stab_ += np.sin(2 * np.pi * f * k * x) / k
    stab_ *= np.clip(x / 0.004, 0, 1) * np.exp(-x / 0.45)
    f = 1100 * (120 / 1100) ** np.clip(x / 1.4, 0, 1)
    shriek = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.03 * np.sin(2 * np.pi * 9 * x))) / SR) * np.exp(-x / 0.6) * np.clip(x / 0.02, 0, 1)
    bf = 60 * (1 + 1.5 * np.exp(-x * 12))
    boom = np.sin(2 * np.pi * np.cumsum(bf) / SR) * np.exp(-x / 0.5)
    y = stab_ * 0.06 + shriek * 0.5 + boom * 0.9
    y = sosfilt(butter(2, 60, 'high', fs=SR, output='sos'), y)
    y = np.tanh(y / np.max(np.abs(y)) * 1.3)
    y = y / np.max(np.abs(y)) * 0.9
    with wave.open(os.path.join(OUT, 'dehset.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((y * 32767).astype('<i2').tobytes())
    print('dehset', f'{sec:.1f}s')



if __name__ == '__main__':
    menu()
    game()
    caught()
    scare_sting()
