#!/usr/bin/env python3
"""Synthesise the film's lo-fi score: public/music/lofi.wav.

    npm run music      # = music-cues.ts | generate-music.py

No samples and no guitar. An FM electric piano plays a ii-V-I-VI loop in C
(Dm9, G13, Cmaj9, A7b13) over a round sine bass, a soft kick, a brushed
snare and swung hats, then the whole bus is warmed: gentle saturation, a
low-pass, a little tape wow and vinyl crackle.

The arrangement follows cues from the edit (film seconds, read as JSON on
stdin or from the path given as the first argument):
  start  the file's first sample sits here: one bar of filtered keys
  drop   the beat comes in, on the logo hit
  outro  the drums stop at the next bar and a last Cmaj9 rings out
  end    the film's last frame
"""

import json
import sys
import wave
from pathlib import Path

import numpy as np

SR = 48_000
RNG = np.random.default_rng(7)
OUT = Path(__file__).resolve().parent.parent / "public" / "music"
PRESENT = Path(__file__).resolve().parent.parent / "src" / "data" / "music-present.mjs"


def midi_hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def spectral(x, curve):
    """Filter a whole signal through a magnitude curve over frequency (Hz)."""
    n = len(x)
    spec = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(n, 1 / SR)
    g = curve(f)
    return np.fft.irfft(spec * (g[:, None] if spec.ndim == 2 else g), n=n, axis=0)


def lowpass(fc, order=2):
    return lambda f: 1 / np.sqrt(1 + (f / fc) ** (2 * order))


def highpass(fc, order=2):
    return lambda f: 1 / np.sqrt(1 + (fc / np.maximum(f, 1e-3)) ** (2 * order))


# --- voices -----------------------------------------------------------------------------


def ep_note(midi, dur, vel=0.6, decay=None):
    """Rhodes-like FM tone: a 1:1 pair whose index decays, plus a faint tine."""
    f = midi_hz(midi)
    ring = dur + 0.6
    t = np.arange(int(ring * SR)) / SR
    decay = decay or (1.6 if midi < 60 else 1.1)
    amp = (1 - np.exp(-t / 0.004)) * np.exp(-t / decay)
    rel = np.clip((dur + 0.6 - t) / 0.6, 0, 1)  # release after the note's length
    amp *= np.minimum(1, np.where(t > dur, rel, 1))
    index = (1.4 + 1.2 * vel) * np.exp(-t / 0.22) + 0.35
    y = np.sin(2 * np.pi * f * t + index * np.sin(2 * np.pi * f * t))
    y += 0.06 * np.sin(2 * np.pi * f * 13.9 * t) * np.exp(-t / 0.025)
    return y * amp * vel


def bass_note(midi, dur, vel=0.8):
    f = midi_hz(midi)
    t = np.arange(int((dur + 0.15) * SR)) / SR
    amp = (1 - np.exp(-t / 0.012)) * (0.75 + 0.25 * np.exp(-t / 0.25))
    amp *= np.clip((dur + 0.15 - t) / 0.15, 0, 1)
    y = np.sin(2 * np.pi * f * t) + 0.22 * np.sin(4 * np.pi * f * t) + 0.06 * np.sin(6 * np.pi * f * t)
    return y * amp * vel


def kick(vel=1.0):
    t = np.arange(int(0.5 * SR)) / SR
    freq = 46 + 72 * np.exp(-t / 0.032)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    y = np.sin(phase) * np.exp(-t / 0.26) * (1 - np.exp(-t / 0.0015))
    y += 0.12 * RNG.standard_normal(len(t)) * np.exp(-t / 0.004)
    return spectral(y, lowpass(3500)) * vel


def brush(vel=1.0):
    n = int(0.45 * SR)
    t = np.arange(n) / SR
    noise = spectral(RNG.standard_normal(n), lambda f: np.exp(-((np.log(np.maximum(f, 1) / 3200)) ** 2) / 0.9))
    noise /= np.abs(noise).max()
    y = noise * (1 - np.exp(-t / 0.006)) * np.exp(-t / 0.14)
    y += 0.25 * np.sin(2 * np.pi * 185 * t) * np.exp(-t / 0.045)
    return y * vel


def hat(vel=1.0):
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    noise = spectral(RNG.standard_normal(n), highpass(7000, 3))
    noise /= np.abs(noise).max()
    return noise * np.exp(-t / 0.028) * vel


# --- arrangement ------------------------------------------------------------------------

CHORDS = [  # (bass, voicing, melody: (beat, midi))
    (38, [53, 57, 60, 64], [(0.5, 77), (1.0, 76), (2.5, 74)]),  # Dm9
    (43, [53, 57, 59, 64], [(0.5, 74), (1.5, 71), (3.0, 69)]),  # G13
    (36, [52, 55, 59, 62], [(0.0, 71), (1.0, 72), (2.0, 76)]),  # Cmaj9
    (45, [55, 61, 65], [(0.5, 73), (1.5, 76), (3.0, 77)]),  # A7b13
]


def place(bus, y, at, gain=1.0, pan=0.0):
    i = int(round(at * SR))
    if i >= len(bus) or i + len(y) <= 0:
        return
    if i < 0:
        y, i = y[-i:], 0
    y = y[: len(bus) - i]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    bus[i : i + len(y), 0] += y * gain * l * np.sqrt(2)
    bus[i : i + len(y), 1] += y * gain * r * np.sqrt(2)


def render(cues):
    beat = 60 / cues["bpm"]
    bar = 4 * beat
    start = cues["start"]
    length = cues["end"] - start + 0.3
    n = int(length * SR)
    keys = np.zeros((n, 2))
    low = np.zeros((n, 2))  # bass
    drums = np.zeros((n, 2))
    drop = cues["drop"] - start  # = one bar
    # The beat stops on the first bar line after the closing card appears.
    last_bar = int(np.ceil((cues["outro"] - start - drop) / bar))
    stop = drop + last_bar * bar
    kicks = []

    b = 0
    while b * bar < stop:
        t0 = b * bar
        ci = b % len(CHORDS)
        bass, voicing, melody = CHORDS[ci]
        groove = t0 >= drop - 1e-6
        # Keys: a strummed hit on 1 and a softer push on the "and" of 2.
        for k, m in enumerate(voicing):
            pan = -0.35 + 0.7 * k / max(1, len(voicing) - 1)
            if groove:
                place(keys, ep_note(m, 1.45 * beat, 0.5), t0 + 0.018 * k, 0.55, pan)
            else:  # the lead-in bar: one chord that holds until the drop
                place(keys, ep_note(m, bar - 0.05, 0.5, decay=3.0), t0 + 0.03 * k, 0.6, pan)
            if groove and b % 2 == 1:
                place(keys, ep_note(m, 1.2 * beat, 0.32), t0 + 2.5 * beat + 0.012 * k, 0.45, pan)
            elif groove:
                place(keys, ep_note(m, 1.6 * beat, 0.4), t0 + 2.0 * beat + 0.014 * k, 0.45, pan)
        phrase = (b // 4) % 2 == 1 and groove
        if phrase:
            for bt, m in melody:
                place(keys, ep_note(m, 0.9 * beat, 0.42), t0 + bt * beat + 0.01, 0.42, 0.15)
        if groove:
            place(low, bass_note(bass, 1.6 * beat), t0, 0.55)
            place(low, bass_note(bass + (7 if b % 2 else 12), 0.45 * beat, 0.6), t0 + 2.5 * beat, 0.5)
            place(low, bass_note(bass, 0.9 * beat, 0.7), t0 + 3.0 * beat, 0.5)
            fill = b % 8 == 7
            for k in (0, 2.5):
                place(drums, kick(0.95 if k == 0 else 0.7), t0 + k * beat, 0.8)
                kicks.append(t0 + k * beat)
            for k in (1, 3):
                place(drums, brush(0.6 + 0.08 * RNG.standard_normal()), t0 + k * beat + 0.012, 0.42, 0.1)
            for e in range(8):
                if fill and e >= 6:
                    continue
                swing = 0.13 * beat if e % 2 else 0.0
                vel = (0.55 if e % 2 == 0 else 0.38) * (1 + 0.15 * RNG.standard_normal())
                place(drums, hat(max(0.15, vel)), t0 + e * beat / 2 + swing, 0.22, 0.3)
        b += 1

    # Closing chord: Cmaj9 with the bass, ringing into the fade.
    ring = length - stop
    for k, m in enumerate([48, 52, 55, 59, 62, 67]):
        place(keys, ep_note(m, ring, 0.45, decay=3.2), stop + 0.03 * k, 0.6, -0.3 + 0.12 * k)
    place(low, bass_note(36, min(ring, 4.0), 0.7), stop, 0.5)

    # The first bar opens up from a muffled low-pass.
    muffled = spectral(keys, lowpass(500, 2))
    t = np.arange(n) / SR
    open_ = np.clip(t / drop, 0, 1) ** 1.5
    keys = muffled * (1 - open_[:, None]) + keys * open_[:, None]

    # Keys and bass breathe around the kick.
    duck = np.ones(n)
    for k in kicks:
        i = int(k * SR)
        m = min(n - i, int(0.35 * SR))
        duck[i : i + m] *= 1 - 0.28 * np.exp(-np.arange(m) / SR / 0.11)
    keys *= duck[:, None]
    low *= duck[:, None]

    # Tremolo on the keys, opposite phase per side.
    trem = 0.12 * np.sin(2 * np.pi * 4.2 * t)
    keys[:, 0] *= 1 + trem
    keys[:, 1] *= 1 - trem

    mix = keys * 0.9 + spectral(low, lowpass(900)) * 0.8 + drums * 0.75
    mix = np.tanh(1.3 * mix / np.abs(mix).max()) / np.tanh(1.3)

    # Tape wow: a slow, tiny wobble in playback speed.
    warp = t + 0.0011 * np.sin(2 * np.pi * 0.52 * t) + 0.0004 * np.sin(2 * np.pi * 1.7 * t + 1)
    mix = np.stack([np.interp(warp, t, mix[:, c]) for c in range(2)], axis=1)
    mix = spectral(mix, lambda f: lowpass(6500, 2)(f) * highpass(35, 2)(f))

    # Vinyl: a low hiss plus sparse crackle.
    hiss = spectral(RNG.standard_normal((n, 2)), lambda f: highpass(1500)(f) * lowpass(7000)(f))
    mix += hiss / np.abs(hiss).max() * 0.006
    crackle = np.zeros((n, 2))
    for _ in range(int(length * 5)):
        i = RNG.integers(0, n - 400)
        a = RNG.uniform(0.004, 0.03) * (3 if RNG.random() < 0.15 else 1)  # an occasional pop
        crackle[i : i + 200, RNG.integers(0, 2)] += a * np.exp(-np.arange(200) / 25) * RNG.choice([-1, 1])
    mix += spectral(crackle, lambda f: highpass(900)(f) * lowpass(9000)(f))

    # Fade the tail with the picture.
    fade = np.clip((length - 0.3 - t) / 3.5, 0, 1)
    mix *= fade[:, None]
    return mix / np.abs(mix).max() * 10 ** (-3 / 20)


def main():
    src = open(sys.argv[1]) if len(sys.argv) > 1 else sys.stdin
    cues = json.load(src)
    mix = render(cues)
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / "lofi.wav"
    pcm = (np.clip(mix, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    PRESENT.write_text(
        "// Written by scripts/generate-music.py. The film renders without a score\n"
        "// until the file exists.\nexport const hasMusic = true;\n"
    )
    print(f"wrote {path} ({len(mix) / SR:.1f} s, cues {cues})")


if __name__ == "__main__":
    main()
