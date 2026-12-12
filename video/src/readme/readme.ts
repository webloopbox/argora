import { scenes } from "../data/script.mjs";
import { clips } from "../data/clips";
import { planClip } from "../lib/clip";
import type { Rect, SceneConfig } from "../data/types";

// The three animations in the repository README (docs/assets/screens). They
// reuse the film's recordings; render them with scripts/readme-media.sh.
export const README_FPS = 24;

export interface ReadmeItem {
  id: string; // composition id
  file: string; // docs/assets/screens/<file>.webp
  clip: string;
  width: number;
  height: number;
  crop?: Rect; // CSS px of the recording; omit to follow the film's camera
  cfg: SceneConfig;
}

const scene = (id: string): SceneConfig => {
  const s = scenes.find((x) => x.id === id);
  if (!s) throw new Error(`no scene ${id}`);
  return { ...s, titles: [], sfx: [] };
};

const bare = (clip: string, from: string, fromOffset: number, to: string, toOffset: number): SceneConfig => ({
  id: clip,
  clip,
  from,
  fromOffset,
  to,
  toOffset,
  narration: "",
  audio: "",
});

// The add-argument drawer: right edge of the 1536x864 viewport.
const panel = (y: number): Rect => ({ x: 1129, y, w: 391, h: 547 });

export const readmeItems: ReadmeItem[] = [
  {
    id: "ReadmeGraph",
    file: "00-argument-graph",
    clip: "s4-lasso",
    width: 1024,
    height: 576,
    // The film reads the whole synthesis; here a few seconds of it is enough,
    // and every extra frame of a scrolling panel costs the README page weight.
    cfg: {
      ...scene("lasso"),
      to: "result",
      toOffset: 8,
      speed: [
        { from: "draw", to: "drawn", rate: 1.35 },
        { from: "result", to: "end", rate: 2 },
      ],
    },
  },
  {
    id: "ReadmeDraft",
    file: "01-ai-draft",
    clip: "s3-ai-generate",
    width: 500,
    height: 700,
    crop: panel(180),
    cfg: bare("s3-ai-generate", "panel", 0.3, "drafted", 1.4),
  },
  {
    id: "ReadmeDuplicate",
    file: "02-duplicate-gate",
    clip: "s5-duplicate",
    width: 500,
    height: 700,
    crop: panel(160),
    cfg: bare("s5-duplicate", "type", -0.5, "merged", 0.5),
  },
];

export const readmePlans = readmeItems.map((item) => {
  const plan = planClip(clips[item.clip]!, item.cfg, README_FPS);
  return { item, plan, frames: Math.round(plan.duration * README_FPS) };
});
