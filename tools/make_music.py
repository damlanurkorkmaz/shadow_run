"""Shadow Run fon müziklerini kodla besteler ve sentezler (dış kaynak, lisans yok).

    python3 tools/make_music.py

assets/ses/muzik_menu.m4a  : "Eski Köşk Ninnisi"  – 3/4 müzik kutusu valsi, sıcak ve gizemli
assets/ses/muzik_oyun.m4a  : "Gölge Peşinde"      – 4/4, 150 BPM adrenalinli kovalamaca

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

def lead(f, dur, bright=1.0):
    """Bright plucked lead: saw-ish harmonics, fast decay, cuts through the mix."""
    length = dur + 0.4
    x = tt(length)
    out = np.zeros_like(x)
    for k in range(1, 12):
        if f * k > SR / 2.2:
            break
        out += (bright ** (k - 1)) / k * np.sin(2 * np.pi * f * k * x) * np.exp(-x * (3 + 1.2 * k))
    sustain = 0.35 * np.sin(2 * np.pi * f * x) * np.exp(-x / 0.5)  # a little body under the pluck
    out = out + sustain
    out *= np.clip(x / 0.002, 0, 1) * np.where(x > dur, np.exp(-(x - dur) / 0.06), 1.0)
    return out


def stab(freqs, sec=0.22):
    """Short brassy chord hit."""
    x = tt(sec + 0.2)
    out = np.zeros_like(x)
    for f in freqs:
        for cents in (-8, 8):
            fc = f * 2 ** (cents / 1200)
            for k in range(1, 9):
                if fc * k > SR / 2.2:
                    break
                out += np.sin(2 * np.pi * fc * k * x) / k
    out *= np.clip(x / 0.01, 0, 1) * np.where(x > sec, np.exp(-(x - sec) / 0.05), np.exp(-x / 0.4))
    return sosfilt(butter(2, 2400, 'low', fs=SR, output='sos'), out)


def kick():
    x = tt(0.35)
    f = 70 * (1 + 2.2 * np.exp(-x * 40))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x / 0.11)
    click = np.sin(2 * np.pi * 3000 * x) * np.exp(-x / 0.002) * 0.3
    return body + click


def snare():
    """Tight snare: tonal body + a very short band of noise (no lingering hiss)."""
    x = tt(0.2)
    body = np.sin(2 * np.pi * 190 * x) * np.exp(-x / 0.05)
    burst = rng.standard_normal(len(x)) * np.exp(-x / 0.035)
    burst = sosfilt(butter(2, [1500, 5000], 'band', fs=SR, output='sos'), burst)
    return body * 0.6 + burst * 1.4


def hat(open_=False):
    """Metallic tick from inharmonic sines (no noise)."""
    x = tt(0.12 if open_ else 0.05)
    out = sum(np.sin(2 * np.pi * f * x) for f in (5200, 6930, 8100, 9540) if f < SR / 2.2)
    return out * np.exp(-x / (0.04 if open_ else 0.012))


def tom(f0):
    x = tt(0.3)
    f = f0 * (1 + 0.5 * np.exp(-x * 20))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x / 0.12)


def riser(sec, f0=200, f1=1400):
    x = tt(sec)
    f = f0 * (f1 / f0) ** (x / sec)
    ph = 2 * np.pi * np.cumsum(f) / SR
    out = sum(np.sin(ph * k) / k for k in range(1, 6))
    return out * (x / sec) ** 2


GCH = {'Dm': (62, 65, 69), 'Bb': (62, 65, 70), 'C': (60, 64, 67), 'A': (61, 64, 69), 'Gm': (62, 67, 70)}
GROOT = {'Dm': 38, 'Bb': 34, 'C': 36, 'A': 45, 'Gm': 43}


def game():
    """Adrenaline chase in D minor: galloping bass, 16th strings, drums, a build and a climax."""
    bpm, beats = 150, 4
    b = 60 / bpm
    s16 = b / 4
    intro = ['Dm', 'Bb', 'C', 'A'] * 2
    verse = ['Dm', 'Bb', 'C', 'A'] * 2
    build = ['Gm', 'Gm', 'Bb', 'Bb', 'A', 'A', 'A', 'A']
    climax = ['Dm', 'Bb', 'C', 'A'] * 2
    sections = [('intro', intro), ('verse', verse), ('build', build), ('climax', climax)]
    tune = [
        [(0, 74, .5), (.5, 77, .5), (1, 81, .75), (1.75, 79, .25), (2, 77, .5), (2.5, 76, .5), (3, 77, 1)],
        [(0, 74, .5), (.5, 77, .5), (1, 82, 1), (2, 81, .5), (2.5, 79, .5), (3, 77, .5), (3.5, 74, .5)],
        [(0, 76, .5), (.5, 79, .5), (1, 84, .75), (1.75, 82, .25), (2, 81, .5), (2.5, 79, .5), (3, 76, 1)],
        [(0, 73, .5), (.5, 76, .5), (1, 81, 1), (2, 80, .5), (2.5, 81, .5), (3, 85, 1)],
        [(0, 74, .5), (.5, 77, .5), (1, 81, .75), (1.75, 79, .25), (2, 77, .5), (2.5, 76, .5), (3, 77, 1)],
        [(0, 86, .5), (.5, 84, .5), (1, 82, .5), (1.5, 81, .5), (2, 82, 1), (3, 77, 1)],
        [(0, 79, .5), (.5, 81, .5), (1, 84, .5), (1.5, 86, .5), (2, 88, 1), (3, 84, 1)],
        [(0, 85, 1.5), (1.5, 81, .5), (2, 85, .5), (2.5, 88, .5), (3, 81, 1)],
    ]
    bar_s = beats * b
    total = sum(len(c) for _, c in sections)
    tr = Track(total * bar_s)
    bar = 0
    for name, chords in sections:
        for i, ch in enumerate(chords):
            t0 = bar * bar_s
            r = GROOT[ch]
            tones = GCH[ch]
            last = i == len(chords) - 1
            # galloping bass: da-da-DUM on every beat
            for beat in range(4):
                for off, g in ((0, 0.55), (0.5, 0.35), (0.75, 0.35)):
                    tr.add(pluck(midi(r + 12), 0.12, harmonics=14, bright=0.95), t0 + (beat + off) * b, -0.1, g)
            # 16th-note string ostinato, climbing in the build
            lift = 12 if name == 'build' and i >= 4 else 0
            pattern = [tones[0], tones[2], tones[1], tones[2]]
            for k in range(16):
                note = pattern[k % 4] + 12 + lift
                g = 0.12 if k % 4 == 0 else 0.08
                if name == 'intro' and bar < 2:
                    g *= 0.6
                tr.add(pluck(midi(note), 0.07, bright=0.8), t0 + k * s16, 0.35 if k % 2 else -0.35, g)
            # drums
            if not (name == 'intro' and i < 2):
                for beat in range(4):
                    tr.add(kick(), t0 + beat * b, 0.0, 0.5 if beat in (0, 2) else 0.3)
                    if beat in (1, 3):
                        tr.add(snare(), t0 + beat * b, 0.05, 0.32)
                for k in range(8):
                    tr.add(hat(open_=(k % 4 == 3)), t0 + k * b / 2, 0.3, 0.05 if k % 2 else 0.08)
            if last:  # tom fill into the next section
                for k, f in enumerate((220, 200, 180, 160, 140, 120, 110, 100)):
                    tr.add(tom(f), t0 + 2 * b + k * s16, -0.3 + k * 0.08, 0.3)
            # brassy hits on the downbeat and a syncopated push
            if name in ('verse', 'climax', 'build'):
                tr.add(stab([midi(n) for n in tones]), t0, 0.0, 0.07)
                if i % 2 == 1:
                    tr.add(stab([midi(n) for n in tones], 0.12), t0 + 2.5 * b, 0.0, 0.06)
            if name == 'build':
                tr.add(pad([midi(n + 12) for n in tones], bar_s, attack=0.3, release=0.4, cutoff=2400), t0, 0.0, 0.035)
                if i == 6:
                    tr.add(riser(2 * bar_s - 0.1), t0, 0.0, 0.05)
            if name in ('verse', 'climax'):
                up = 12 if name == 'climax' else 0
                for beat, note, d in tune[i]:
                    tr.add(lead(midi(note), d * b * 0.9, bright=0.75), t0 + beat * b, 0.1, 0.28)
                    tr.add(music_box(midi(note + up), d * b * 0.5, bright=1.0), t0 + beat * b, -0.15, 0.16 if up else 0.1)
            bar += 1
    reverb(tr, 1.2, 0.14)
    master(tr, 'muzik_oyun')


if __name__ == '__main__':
    menu()
    game()
