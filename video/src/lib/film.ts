import { FPS, TRANSITION, intro, music, scenes } from "../data/script.mjs";
import { clips } from "../data/clips";
import { planClip, type ClipPlan } from "./clip";
import type { SceneConfig } from "../data/types";

// The film's frame layout: the intro, then every scene, each overlapping the
// next by TRANSITION so cuts can blend.

export interface PlacedScene {
  cfg: SceneConfig;
  plan: ClipPlan;
  start: number; // frame
  frames: number;
}

export const transitionFrames = Math.round(TRANSITION * FPS);
export const introFrames = Math.round(intro.seconds * FPS);

export const placed: PlacedScene[] = (() => {
  const out: PlacedScene[] = [];
  let cursor = introFrames - transitionFrames;
  for (const cfg of scenes) {
    const meta = clips[cfg.clip];
    if (!meta) throw new Error(`clip ${cfg.clip} not recorded - run node recorder/record.mjs`);
    const plan = planClip(meta, cfg, FPS);
    const frames = Math.round(plan.duration * FPS);
    out.push({ cfg, plan, start: cursor, frames });
    cursor += frames - transitionFrames;
  }
  return out;
})();

const last = placed[placed.length - 1]!;
export const totalFrames = last.start + last.frames;

/** Film-time cues the score is composed against (seconds). */
export const musicCues = (() => {
  const bar = (4 * 60) / music.bpm;
  // One bar of keys before the beat drops on the logo.
  const start = intro.logoAt - bar;
  const closing = placed.find((p) => p.cfg.outro);
  const outro = closing
    ? closing.start / FPS +
      closing.plan.out(closing.plan.markSrc(closing.cfg.outro!.at)) +
      (closing.cfg.outro!.delay ?? 0)
    : totalFrames / FPS - 6;
  return { bpm: music.bpm, start, drop: intro.logoAt, outro, end: totalFrames / FPS };
})();
