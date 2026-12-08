"""Shadow Run fon müziklerini kodla besteler ve sentezler (dış kaynak, lisans yok).

    python3 tools/make_music.py

assets/ses/muzik_menu.m4a  : "Eski Köşk Ninnisi"  – 3/4 müzik kutusu valsi, sıcak ve gizemli
assets/ses/muzik_oyun.m4a  : "Gölge Peşinde"      – 4/4 muzip, swingli parmak ucu kovalamacası

Her parça kesintisiz döner: notalar dairesel bir tampona yazılır, sona taşan
kuyruklar (yankı dahil) başa eklenir, bu yüzden döngü noktasında tık olmaz.
ffmpeg gerekir. Telefon hoparlörü için 70 Hz altı kesilir, beyaz gürültü kullanılmaz.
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

def marimba(f, bright=1.0):
    """Short wooden mallet: tuned 4th and 10th partials, quick decay."""
    x = tt(0.9)
    out = np.sin(2 * np.pi * f * x) * np.exp(-x / 0.28)
    for ratio, amp, tau in ((4.0, 0.22 * bright, 0.06), (9.9, 0.06 * bright, 0.02)):
        if f * ratio < SR / 2.2:
            out += amp * np.sin(2 * np.pi * f * ratio * x) * np.exp(-x / tau)
    return out * np.clip(x / 0.0015, 0, 1)


def boing(f0=330, f1=880, sec=0.35):
    """Cartoon 'boing': a wobbly upward slide."""
    x = tt(sec)
    f = f0 * (f1 / f0) ** (x / sec) * (1 + 0.04 * np.sin(2 * np.pi * 14 * x))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.clip(x / 0.01, 0, 1) * np.exp(-x / (sec / 2.5))


GCH = {'C': (60, 64, 67), 'F': (60, 65, 69), 'D7': (62, 66, 72), 'G7': (59, 62, 65), 'F#o': (60, 63, 66), 'A7': (61, 64, 67)}
GROOT = {'C': 36, 'F': 41, 'D7': 38, 'G7': 43, 'F#o': 42, 'A7': 45}


def game():
    """Mischievous tiptoe in C: swung oom-pah, grace notes, chromatic slides."""
    bpm, beats, swing = 122, 4, 0.62
    b = 60 / bpm

    def at(beat):  # swing the off-beat eighths
        whole = np.floor(beat)
        frac = beat - whole
        return (whole + (swing if abs(frac - 0.5) < 1e-6 else frac)) * b

    bars = ['C', 'C', 'F', 'C', 'C', 'C', 'D7', 'G7', 'F', 'F#o', 'C', 'A7', 'D7', 'G7', 'C', 'G7']
    # (beat, note, length, grace): grace adds a quick slide-in from a semitone below
    melody = [
        [(0, 79, .5, 0), (.5, 76, .5, 0), (1, 72, .5, 0), (2, 76, .5, 1), (2.5, 79, .5, 0), (3, 84, .5, 0)],
        [(0, 82, .5, 0), (.5, 81, .5, 0), (1, 79, 1, 0), (3, 76, .5, 0)],
        [(0, 77, .5, 0), (.5, 81, .5, 0), (1, 84, .5, 0), (1.5, 81, .5, 0), (2, 81, 1, 1), (3, 77, .5, 0)],
        [(0, 76, .5, 0), (.5, 79, .5, 0), (1, 72, 1, 0), (2.5, 67, .5, 0), (3, 71, .5, 0)],
        [(0, 79, .5, 0), (.5, 76, .5, 0), (1, 72, .5, 0), (2, 76, .5, 1), (2.5, 79, .5, 0), (3, 84, .5, 0)],
        [(0, 84, .5, 0), (.5, 83, .5, 0), (1, 82, .5, 0), (1.5, 81, .5, 0), (2, 79, 1, 0)],
        [(0, 78, .5, 0), (.5, 81, .5, 0), (1, 84, .5, 0), (1.5, 81, .5, 0), (2, 78, .5, 0), (2.5, 74, .5, 0)],
        [(0, 79, .5, 0), (1, 77, .5, 0), (1.5, 74, .5, 0), (2, 71, .5, 0), (3, 67, .5, 0)],
        [(0, 77, .5, 0), (.5, 77, .5, 0), (1, 81, 1, 0), (2, 84, .5, 0), (3, 81, .5, 0)],
        [(0, 78, .5, 0), (.5, 81, .5, 0), (1, 84, .5, 0), (1.5, 87, .5, 0), (2, 84, 1, 0)],
        [(0, 79, .5, 0), (.5, 76, .5, 0), (1, 72, .5, 0), (1.5, 76, .5, 0), (2, 79, 1, 0), (3, 79, .5, 1)],
        [(0, 81, .5, 0), (.5, 85, .5, 0), (1, 88, .5, 0), (1.5, 85, .5, 0), (2, 81, .5, 0), (2.5, 79, .5, 0), (3, 76, .5, 0)],
        [(0, 78, .5, 0), (.5, 74, .5, 0), (1, 78, .5, 0), (1.5, 81, .5, 0), (2, 84, 1, 0), (3, 83, .5, 0)],
        [(0, 82, .5, 0), (.5, 81, .5, 0), (1, 79, .5, 0), (1.5, 77, .5, 0), (2, 74, .5, 0), (2.5, 71, .5, 0), (3, 74, .5, 0)],
        [(0, 72, .5, 0), (1, 76, .5, 1), (2, 79, .5, 0), (3, 84, .5, 0)],
        [(0, 79, .5, 0), (.5, 78, .5, 0), (1, 77, .5, 0), (1.5, 76, .5, 0), (2, 75, .5, 0), (2.5, 74, .5, 0), (3, 71, .5, 0)],
    ]
    # pass 0: oom-pah + ticks, the tune only hinted on pizzicato
    # pass 1: the tune on marimba; pass 2: music box with marimba an octave down
    passes = 3
    bar_s = beats * b
    tr = Track(len(bars) * bar_s * passes)
    for p in range(passes):
        for i, ch in enumerate(bars):
            t0 = (p * len(bars) + i) * bar_s
            r = GROOT[ch]
            # oom-pah: bouncy bass on 1 and 3, short chord on 2 and 4
            tr.add(pluck(midi(r + 12), 0.24, harmonics=12, bright=0.9), t0 + at(0), -0.2, 0.55)
            tr.add(pluck(midi(r + 19), 0.2, harmonics=12, bright=0.9), t0 + at(2), -0.2, 0.45)
            for beat in (1, 3):
                for k, note in enumerate(GCH[ch]):
                    tr.add(pluck(midi(note), 0.12, bright=0.7), t0 + at(beat) + k * 0.006, 0.3 - 0.15 * k, 0.12)
            # tick-tock woodblocks, swung
            for e in range(8):
                tr.add(woodblock(2100 if e % 2 == 0 else 1600), t0 + at(e / 2), 0.4 if e % 2 else -0.4, 0.05 if e % 2 == 0 else 0.04)
            tr.add(soft_drum(), t0 + at(0), 0.0, 0.22)
            if i % 8 == 7 and p > 0:
                tr.add(boing(300, 900), t0 + at(3.5), 0.3, 0.16)
            for beat, note, d, grace in melody[i]:
                t = t0 + at(beat)
                if p == 0:
                    if beat == int(beat):  # only the on-beat notes, as a sneaky hint
                        tr.add(pluck(midi(note - 12), 0.18, bright=0.8), t, 0.2, 0.22)
                    continue
                if grace:
                    tr.add(marimba(midi(note - 1), 0.7), t - 0.055, 0.15, 0.22)
                if p == 1:
                    tr.add(marimba(midi(note)), t, 0.15, 0.48)
                else:
                    tr.add(music_box(midi(note), d * b * 0.6, bright=1.0), t, 0.25, 0.3)
                    tr.add(marimba(midi(note - 12), 0.8), t, -0.15, 0.3)
    reverb(tr, 1.4, 0.18)
    master(tr, 'muzik_oyun')


if __name__ == '__main__':
    menu()
    game()
