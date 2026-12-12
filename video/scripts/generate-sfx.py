"""Synthesises the film's sound effects into public/sfx/*.wav.

Every sound is built from filtered noise, sines and a short synthetic room, so
the set is coherent, royalty-free and contains no instrument samples (no
guitar stabs, no "magic" chimes). Deterministic: a fixed seed per sound.

    uv run --with numpy video/scripts/generate-sfx.py

Levels are normalised to -3 dBFS peak; per-use loudness is set in the edit.
"""

from __future__ import annotations

import pathlib
import wave

import numpy as np

SR = 48_000
OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "sfx"


# --- building blocks -----------------------------------------------------------

def rng(seed: int) -> np.random.Generator:
    return np.random.default_rng(seed)


def pink(n: int, seed: int) -> np.ndarray:
    """Pink noise by 1/sqrt(f) spectral shaping."""
    white = rng(seed).standard_normal(n)
    spec = np.fft.rfft(white)
    f = np.fft.rfftfreq(n, 1 / SR)
    f[0] = f[1]
    spec /= np.sqrt(f)
    out = np.fft.irfft(spec, n)
    return out / (np.abs(out).max() + 1e-9)


def sweep_band(x: np.ndarray, f0: float, f1: float, bw_oct: float, curve=None) -> np.ndarray:
    """Time-varying band-pass via STFT: a Gaussian band (in octaves) whose centre
    glides from f0 to f1 (log-spaced). `curve` maps 0..1 progress -> 0..1."""
    win, hop = 2048, 256
    pad = np.concatenate([np.zeros(win), x, np.zeros(win)])
    w = np.hanning(win)
    freqs = np.fft.rfftfreq(win, 1 / SR)
    logf = np.log2(np.maximum(freqs, 1.0))
    out = np.zeros_like(pad)
    norm = np.zeros_like(pad)
    frames = (len(pad) - win) // hop
    for i in range(frames):
        s = i * hop
        p = min(1.0, max(0.0, (s - win) / max(1, len(x))))
        if curve is not None:
            p = curve(p)
        fc = np.exp(np.log(f0) + (np.log(f1) - np.log(f0)) * p)
        mask = np.exp(-0.5 * ((logf - np.log2(fc)) / (bw_oct / 2)) ** 2)
        seg = np.fft.irfft(np.fft.rfft(pad[s : s + win] * w) * mask, win)
        out[s : s + win] += seg * w
        norm[s : s + win] += w * w
    out /= np.maximum(norm, 1e-6)
    return out[win : win + len(x)]


def lowpass(x: np.ndarray, fc: float) -> np.ndarray:
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    spec *= 1 / np.sqrt(1 + (f / fc) ** 4)
    return np.fft.irfft(spec, len(x))


def highpass(x: np.ndarray, fc: float) -> np.ndarray:
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    f[0] = 1e-3
    spec *= 1 / np.sqrt(1 + (fc / f) ** 4)
    return np.fft.irfft(spec, len(x))


def bell(n: int, peak: float, attack_pow: float = 2.0, release_pow: float = 2.0) -> np.ndarray:
    """Asymmetric envelope rising to 1 at `peak` (0..1) and back to 0."""
    t = np.linspace(0, 1, n)
    env = np.where(
        t < peak,
        (t / peak) ** attack_pow,
        ((1 - t) / (1 - peak)) ** release_pow,
    )
    return np.sin(env * np.pi / 2) ** 2


def expdecay(n: int, tau: float) -> np.ndarray:
    return np.exp(-np.arange(n) / (tau * SR))


def room(x: np.ndarray, seconds: float = 0.9, wet: float = 0.18, seed: int = 99) -> np.ndarray:
    """Short synthetic room: exponentially decaying, darkened noise IR."""
    n = int(seconds * SR)
    ir = rng(seed).standard_normal(n) * expdecay(n, seconds / 5)
    ir = lowpass(ir, 4500)
    ir /= np.sqrt(np.sum(ir**2))
    tail = np.fft.irfft(np.fft.rfft(np.concatenate([x, np.zeros(n)])) * np.fft.rfft(np.concatenate([ir, np.zeros(len(x))])))
    dry = np.concatenate([x, np.zeros(n)])
    return dry + wet * tail[: len(dry)]


def stereo(left: np.ndarray, right: np.ndarray | None = None) -> np.ndarray:
    right = left if right is None else right
    return np.stack([left, right], axis=1)


def pan(mono: np.ndarray, start: float, end: float) -> np.ndarray:
    """Equal-power pan glide, -1 (left) .. 1 (right)."""
    p = np.linspace(start, end, len(mono))
    a = (p + 1) * np.pi / 4
    return np.stack([mono * np.cos(a), mono * np.sin(a)], axis=1)


def write(name: str, data: np.ndarray, fade_ms: float = 6) -> None:
    if data.ndim == 1:
        data = stereo(data)
    # Remove sub-audible rumble/DC without introducing an offset in the silences.
    data = np.stack([highpass(data[:, c], 20) for c in range(2)], axis=1)
    f = int(fade_ms / 1000 * SR)
    ramp = np.linspace(0, 1, f)[:, None]
    data[:f] *= ramp
    data[-f:] *= ramp[::-1]
    peak = np.abs(data).max()
    data = data / peak * 10 ** (-3 / 20)
    pcm = (np.clip(data, -1, 1) * 32767).astype("<i2")
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / f"{name}.wav"), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print(f"  {name}.wav  {len(data) / SR:.2f}s")


def whoosh(seconds: float, f0: float, f1: float, peak: float, seed: int, bw: float = 1.3) -> np.ndarray:
    n = int(seconds * SR)
    l = sweep_band(pink(n, seed), f0, f1, bw) * bell(n, peak, 1.6, 2.2)
    r = sweep_band(pink(n, seed + 1), f0 * 1.04, f1 * 0.97, bw) * bell(n, peak, 1.6, 2.2)
    return stereo(l, r)


# --- the set -----------------------------------------------------------------------

def main() -> None:
    print("Synthesising SFX ->", OUT)

    # Camera push-in: rises and arrives.
    write("whoosh-in", whoosh(0.75, 260, 2600, 0.68, seed=1))
    # Camera pull-out: falls away.
    write("whoosh-out", whoosh(0.8, 2400, 300, 0.32, seed=3))
    # Slow camera drift: a soft, airy swell.
    write("swell", whoosh(1.8, 420, 1500, 0.55, seed=5, bw=2.0) * 0.8)

    # Scene cut: fast, panned left -> right, with a soft low thump at the cut.
    n = int(0.6 * SR)
    air = sweep_band(pink(n, 7), 700, 4200, 1.1, curve=lambda p: np.sin(p * np.pi)) * bell(n, 0.5, 1.4, 1.8)
    swoosh = pan(air, -0.7, 0.7)
    thump_n = int(0.25 * SR)
    t = np.arange(thump_n) / SR
    thump = np.sin(2 * np.pi * (70 * t - 30 * t**2)) * expdecay(thump_n, 0.06)
    mid = n // 2
    swoosh[mid : mid + thump_n] += stereo(thump * 0.35)
    write("transition", swoosh)

    # Mouse click: tiny bright transient + short resonant body.
    n = int(0.07 * SR)
    t = np.arange(n) / SR
    tick = highpass(rng(11).standard_normal(n), 2500) * expdecay(n, 0.0025)
    body = np.sin(2 * np.pi * 1750 * t) * expdecay(n, 0.012) * 0.45
    write("click", room(tick + body, 0.35, 0.10))

    # Typographic tick for words landing: quieter, higher, drier.
    n = int(0.04 * SR)
    t = np.arange(n) / SR
    write("tick", highpass(rng(13).standard_normal(n), 3500) * expdecay(n, 0.0018) + np.sin(2 * np.pi * 3100 * t) * expdecay(n, 0.006) * 0.3)

    # Node / dialog landing: warm "thock" with a quick pitch drop.
    n = int(0.32 * SR)
    t = np.arange(n) / SR
    f = 230 * np.exp(-t / 0.05) + 135
    phase = 2 * np.pi * np.cumsum(f) / SR
    thock = np.sin(phase) * expdecay(n, 0.09) + 0.12 * np.sin(2 * phase) * expdecay(n, 0.04)
    thock += highpass(rng(17).standard_normal(n), 3000) * expdecay(n, 0.002) * 0.25
    write("pop", room(thock, 0.6, 0.14))

    # Riser into the logo: noise band climbing, crescendo, abrupt end.
    n = int(2.0 * SR)
    rise = sweep_band(pink(n, 19), 180, 3800, 1.4, curve=lambda p: p**1.6)
    env = (np.linspace(0, 1, n) ** 2.4)
    write("riser", stereo(rise * env, sweep_band(pink(n, 20), 185, 3700, 1.4, curve=lambda p: p**1.6) * env), fade_ms=2)

    # Cinematic hit for the logo: sub drop + dark noise burst + room.
    n = int(2.4 * SR)
    t = np.arange(n) / SR
    sub_f = 56 * np.exp(-t / 0.9) + 34
    sub = np.tanh(1.6 * np.sin(2 * np.pi * np.cumsum(sub_f) / SR)) * expdecay(n, 0.55)
    burst = lowpass(pink(n, 23), 900) * expdecay(n, 0.16)
    crack = highpass(rng(24).standard_normal(n), 1800) * expdecay(n, 0.004) * 0.5
    write("impact", room(sub * 0.9 + burst * 0.7 + crack, 1.6, 0.25))

    # Dark mode: a deep power-down sweep.
    write("dark", whoosh(1.1, 1600, 110, 0.25, seed=29, bw=1.6))

    # AI result arriving: an airy high swell, no tones.
    write("air", whoosh(1.4, 2500, 7200, 0.45, seed=31, bw=1.8) * 0.7)


if __name__ == "__main__":
    main()
