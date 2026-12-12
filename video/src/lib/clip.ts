// Turns a recorded clip's event log (recorder/lib.mjs) into everything the
// edit needs: a speed-ramped time map, a spring-smoothed virtual camera, the
// cursor path, and the sound effects that follow the camera and the clicks.
//
// Two clocks are in play. "src" is seconds into the recording, which is what
// every logged event uses. "out" is seconds into the edited scene, after trims
// and speed ramps. Camera smoothing runs in out-time so a push-in feels the
// same whether the footage under it is playing at 1x or 4x.

import type { ClipMeta, ClipEvent, SceneConfig, SfxCue } from "../data/types";

export interface Segment {
  srcStart: number;
  srcEnd: number;
  rate: number;
  outStart: number;
  outEnd: number;
}

export interface Cam {
  x: number; // view centre, CSS px of the recorded viewport
  y: number;
  s: number; // magnification, 1 = whole viewport
}

export interface ClipPlan {
  meta: ClipMeta;
  segments: Segment[];
  duration: number; // out seconds
  src: (out: number) => number;
  out: (src: number) => number;
  markSrc: (name: string) => number;
  camAt: (frame: number) => Cam;
  cursorAt: (src: number) => { x: number; y: number };
  clicks: number[]; // out seconds of mouse-down
  sfx: SfxCue[];
}

const DEFAULT_RATE = 1.25; // UI navigation reads snappier slightly sped up
const TYPING_RATE = 2.6;

export function planClip(meta: ClipMeta, cfg: SceneConfig, fps: number): ClipPlan {
  const ev = meta.events;
  const marks = new Map<string, number>();
  for (const e of ev) if (e.type === "mark" && e.name) marks.set(e.name, e.t);
  const markSrc = (name: string): number => {
    const t = marks.get(name);
    if (t === undefined) throw new Error(`${meta.id}: no mark "${name}"`);
    return t;
  };

  const from = markSrc(cfg.from) + (cfg.fromOffset ?? 0);
  const to = Math.min(meta.duration, markSrc(cfg.to) + (cfg.toOffset ?? 0));
  const base = cfg.rate ?? DEFAULT_RATE;

  // --- time map ------------------------------------------------------------------
  // Rate at a source time, by priority: explicit ranges in the scene config,
  // then the recorder's own speed markers (waits on a model), then typing.
  const speedEvents = ev.filter((e) => e.type === "speed");
  const typing = ev.filter((e) => e.type === "typing");
  const overrides = (cfg.speed ?? []).map((r) => ({
    a: markSrc(r.from) + (r.fromOffset ?? 0),
    b: r.to === "end" ? to : markSrc(r.to) + (r.toOffset ?? 0),
    rate: r.rate,
  }));
  const rateAt = (t: number): number => {
    for (const o of overrides) if (t >= o.a && t < o.b) return o.rate;
    let rec = 1;
    for (const s of speedEvents) if (s.t <= t) rec = s.rate ?? 1;
    if (rec !== 1) return rec;
    let typingOn = false;
    for (const s of typing) if (s.t <= t) typingOn = !!s.on;
    if (typingOn) return cfg.typingRate ?? TYPING_RATE;
    return base;
  };
  const cuts = new Set<number>([from, to]);
  for (const e of [...speedEvents, ...typing]) if (e.t > from && e.t < to) cuts.add(e.t);
  for (const o of overrides) for (const t of [o.a, o.b]) if (t > from && t < to) cuts.add(t);
  const bounds = [...cuts].sort((a, b) => a - b);
  const segments: Segment[] = [];
  let outT = 0;
  for (let i = 0; i < bounds.length - 1; i++) {
    const a = bounds[i]!;
    const b = bounds[i + 1]!;
    if (b - a < 1e-3) continue;
    const rate = rateAt((a + b) / 2);
    const prev = segments[segments.length - 1];
    if (prev && prev.rate === rate) {
      prev.srcEnd = b;
      prev.outEnd = prev.outStart + (b - prev.srcStart) / rate;
      outT = prev.outEnd;
      continue;
    }
    const d = (b - a) / rate;
    segments.push({ srcStart: a, srcEnd: b, rate, outStart: outT, outEnd: outT + d });
    outT += d;
  }
  const duration = outT;

  const src = (o: number): number => {
    for (const s of segments) if (o < s.outEnd) return s.srcStart + Math.max(0, o - s.outStart) * s.rate;
    const last = segments[segments.length - 1]!;
    return last.srcEnd;
  };
  const out = (t: number): number => {
    if (t <= from) return 0;
    for (const s of segments) if (t < s.srcEnd) return s.outStart + (t - s.srcStart) / s.rate;
    return duration;
  };

  // --- cursor -----------------------------------------------------------------------
  const pos = ev.filter((e) => e.type === "pos") as Required<Pick<ClipEvent, "t" | "x" | "y">>[];
  const cursorAt = (t: number) => {
    if (!pos.length) return { x: meta.view.width / 2, y: meta.view.height / 2 };
    if (t <= pos[0]!.t) return { x: pos[0]!.x, y: pos[0]!.y };
    let lo = 0;
    let hi = pos.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (pos[mid]!.t <= t) lo = mid;
      else hi = mid;
    }
    const a = pos[lo]!;
    const b = pos[hi]!;
    if (t >= b.t) return { x: b.x, y: b.y };
    const k = (t - a.t) / Math.max(1e-6, b.t - a.t);
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  };

  // --- camera -----------------------------------------------------------------------
  const W = meta.view.width;
  const H = meta.view.height;
  const cams = ev.filter((e) => e.type === "cam");
  const targetFor = (e: ClipEvent | undefined, t: number): Cam => {
    if (!e || !e.rect) return { x: W / 2, y: H / 2, s: 1 };
    const r = e.rect;
    let s = Math.min(e.zoom ?? 2, W / r.w, H / r.h);
    s = Math.max(1, s);
    let x = r.x + r.w / 2;
    let y = r.y + r.h / 2;
    if (e.follow) {
      const c = cursorAt(t);
      x = c.x;
      y = c.y;
    }
    const hw = W / (2 * s);
    const hh = H / (2 * s);
    x = Math.min(W - hw, Math.max(hw, x));
    y = Math.min(H - hh, Math.max(hh, y));
    return { x, y, s };
  };
  const camEventAt = (t: number) => {
    let cur: ClipEvent | undefined;
    for (const c of cams) if (c.t <= t + 1e-6) cur = c;
    return cur;
  };

  // Critically damped springs on centre and log-scale, simulated in out-time.
  const totalFrames = Math.ceil(duration * fps) + 1;
  const camTrack: Cam[] = new Array(totalFrames);
  {
    const first = cfg.camHold ? targetFor(undefined, from) : targetFor(camEventAt(from), from);
    let x = first.x;
    let y = first.y;
    let ls = Math.log(first.s);
    let vx = 0;
    let vy = 0;
    let vs = 0;
    const dt = 1 / fps;
    const sub = 4;
    for (let f = 0; f < totalFrames; f++) {
      const t = src(f / fps);
      // Optionally hold the opening framing (e.g. while an entry animation lands).
      const held = f / fps < (cfg.camHold ?? 0);
      const e = held ? undefined : camEventAt(t);
      const tgt = targetFor(e, t); // no event -> the whole viewport
      const omega = e?.ease === "slow" ? 1.9 : 6.2;
      for (let k = 0; k < sub; k++) {
        const h = dt / sub;
        const ax = omega * omega * (tgt.x - x) - 2 * omega * vx;
        const ay = omega * omega * (tgt.y - y) - 2 * omega * vy;
        const as = omega * omega * (Math.log(tgt.s) - ls) - 2 * omega * vs;
        vx += ax * h;
        vy += ay * h;
        vs += as * h;
        x += vx * h;
        y += vy * h;
        ls += vs * h;
      }
      const s = Math.exp(ls);
      // Keep the view inside the frame even mid-flight.
      const hw = W / (2 * s);
      const hh = H / (2 * s);
      camTrack[f] = {
        x: Math.min(W - hw, Math.max(hw, x)),
        y: Math.min(H - hh, Math.max(hh, y)),
        s: Math.max(1, s),
      };
    }
  }
  const camAt = (frame: number): Cam => camTrack[Math.max(0, Math.min(totalFrames - 1, Math.round(frame)))]!;

  // --- sound ---------------------------------------------------------------------------
  const inRange = (t: number) => t >= from - 1e-6 && t <= to;
  const clicks = ev.filter((e) => e.type === "down" && inRange(e.t)).map((e) => out(e.t));
  const sfx: SfxCue[] = clicks.map((t) => ({ at: t, sound: "click", volume: 0.42 }));

  let prevScale = targetFor(camEventAt(from), from).s;
  let lastWhoosh = -10;
  for (const c of cams) {
    if (!inRange(c.t) || c.t - from < 0.25) {
      if (c.t <= from) prevScale = targetFor(c, c.t).s;
      continue;
    }
    const s = targetFor(c, c.t).s;
    const ratio = s / prevScale;
    prevScale = s;
    const at = out(c.t);
    if (at - lastWhoosh < 0.45) continue;
    const mag = Math.min(1, Math.abs(Math.log(ratio)) / Math.log(2.2));
    if (c.ease === "slow") {
      sfx.push({ at: at - 0.1, sound: "swell", volume: 0.32 + 0.2 * mag });
      lastWhoosh = at;
    } else if (ratio > 1.12) {
      sfx.push({ at: at - 0.18, sound: "whoosh-in", volume: 0.2 + 0.3 * mag });
      lastWhoosh = at;
    } else if (ratio < 0.89) {
      sfx.push({ at: at - 0.08, sound: "whoosh-out", volume: 0.18 + 0.26 * mag });
      lastWhoosh = at;
    }
  }
  for (const m of cfg.sfx ?? []) {
    const t = out(markSrc(m.at) + (m.offset ?? 0));
    sfx.push({ at: t, sound: m.sound, volume: m.volume ?? 0.5 });
  }

  return { meta, segments, duration, src, out, markSrc, camAt, cursorAt, clicks, sfx };
}
