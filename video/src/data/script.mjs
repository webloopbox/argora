// @ts-check
// Single source of truth for the film: which recording each scene uses, where
// it is trimmed (by the recorder's named marks), how it is speed-ramped, the
// on-screen titles, the hand-placed sound accents and the voiceover lines.
// Camera moves, the cursor, clicks and their whooshes come from the
// recording's own event log (public/clips/<clip>.json), so re-recording a
// scene re-cuts it automatically.
//
// The ElevenLabs generator (scripts/generate-voiceover.mjs) reads `narrated`.

export const FPS = 60;
export const WIDTH = 1920;
export const HEIGHT = 1080;
export const BRAND = "Argora";

/** Cross-cut length between scenes, seconds. */
export const TRANSITION = 0.45;

/** @type {import("./types").IntroConfig} */
export const intro = {
  id: "intro",
  seconds: 7.2,
  /** The mark lands (and the music's beat drops) here, in seconds. */
  logoAt: 4.15,
  hook: ["Online debates sprawl into endless threads.", "What if you could see the whole argument?"],
  title: BRAND,
  subtitle: "Where debate becomes a map.",
  audio: "audio/intro.mp3",
  narration:
    "Online debates sprawl into endless threads. What if you could see the whole argument at once? This is Argora.",
};

/** Background score, synthesised by scripts/generate-music.py. */
export const music = { file: "music/lofi.wav", bpm: 84, volume: 0.15 };

/** @type {import("./types").SceneConfig[]} */
export const scenes = [
  {
    id: "discover",
    clip: "s1-discover",
    from: "hero",
    to: "end",
    entry: "tilt",
    speed: [
      { from: "hero", to: "scroll", rate: 1 },
      { from: "open", to: "graph", rate: 3 },
      { from: "pan", to: "end", rate: 1.5 },
    ],
    titles: [
      { at: "hero", delay: 1.3, dur: 2.9, lines: ["Every debate,", "one living map."] },
      { at: "thesis", delay: 0, dur: 2.6, lines: ["One thesis at the core."] },
      { at: "pan", delay: 0.2, dur: 2.8, lines: ["Green supports.", "Red challenges."] },
    ],
    sfx: [{ at: "graph", offset: -0.2, sound: "air", volume: 0.35 }],
    audio: "audio/discover.mp3",
    narration:
      "Every debate is a living map. Open one, and everything grows from a single thesis: green arguments support the claim above them, red ones challenge it, layer after layer.",
  },
  {
    id: "contribute",
    clip: "s2-contribute",
    from: "start",
    fromOffset: 0.4,
    to: "end",
    toOffset: -0.4,
    speed: [{ from: "landed", to: "vote", rate: 1 }],
    titles: [
      { at: "type", delay: 0.2, dur: 2.6, lines: ["Add your argument."] },
      { at: "vote", delay: 0.3, dur: 3.0, lines: ["Every vote adds weight —", "even a thumbs-down."] },
    ],
    sfx: [
      { at: "landed", offset: -1.2, sound: "pop", volume: 0.55 },
      { at: "vote", offset: 0.38, sound: "pop", volume: 0.35 },
    ],
    audio: "audio/contribute.mp3",
    narration:
      "Adding your voice takes one click: pick a side and make your point. It lands on the map instantly, and every reaction adds weight — even a thumbs-down — so controversy rises and only silence sinks.",
  },
  {
    id: "ai-generate",
    clip: "s3-ai-generate",
    from: "start",
    fromOffset: 0.4,
    to: "end",
    toOffset: -0.3,
    titles: [
      { at: "ai-on", delay: 0, dur: 2.8, lines: ["Let AI extend", "the reasoning."] },
      { at: "drafted", delay: 0.1, dur: 2.4, lines: ["Any model you like."] },
    ],
    sfx: [
      { at: "typing", sound: "air", volume: 0.3 },
      { at: "landed", offset: -1.0, sound: "pop", volume: 0.55 },
    ],
    audio: "audio/ai-generate.mp3",
    narration:
      "Stuck for a counterpoint? Let AI draft the next argument — pick any model, hit generate, and it writes itself into the debate, marked as AI.",
  },
  {
    id: "lasso",
    clip: "s4-lasso",
    from: "start",
    fromOffset: 0.4,
    to: "end",
    toOffset: -0.6,
    speed: [
      { from: "draw", to: "drawn", rate: 1.35 },
      { from: "result", to: "end", rate: 1.6 },
    ],
    titles: [
      { at: "draw", delay: 0, dur: 2.6, lines: ["Lasso any branch."] },
      { at: "result", delay: 0.4, dur: 3.2, lines: ["AI reads just that branch —", "not the whole tree."] },
    ],
    sfx: [{ at: "result", sound: "air", volume: 0.45 }],
    audio: "audio/lasso.mp3",
    narration:
      "Draw a lasso around any branch, and AI synthesizes just that sub-debate: what's at stake, the strongest voices on each side, and the questions still open.",
  },
  {
    id: "duplicate",
    clip: "s5-duplicate",
    from: "start",
    fromOffset: 0.4,
    to: "end",
    toOffset: -0.4,
    titles: [
      { at: "type", delay: 0.2, dur: 2.4, lines: ["Repeat an existing point…"] },
      { at: "dialog", delay: 0.2, dur: 2.8, lines: ["…and Argora catches it."] },
      { at: "orig", delay: 0.2, dur: 2.6, lines: ["Merge it into a vote."] },
    ],
    sfx: [{ at: "dialog", sound: "pop", volume: 0.5 }],
    audio: "audio/duplicate.mp3",
    narration:
      "Post a point that already exists, and the semantic guard catches it before it's saved. Merge it into a vote for the original, or keep it if it adds real nuance.",
  },
  {
    id: "sidecheck",
    clip: "s6-sidecheck",
    from: "start",
    fromOffset: 0.4,
    to: "end",
    toOffset: -0.3,
    titles: [
      { at: "type", delay: 0.4, dur: 2.6, lines: ["Argue for the wrong side…"] },
      { at: "dialog", delay: 0.2, dur: 2.8, lines: ["…AI flags it", "before it's saved."] },
    ],
    sfx: [
      { at: "dialog", sound: "pop", volume: 0.5 },
      { at: "landed", offset: -1.1, sound: "pop", volume: 0.5 },
    ],
    audio: "audio/sidecheck.mp3",
    narration:
      "And if what you wrote contradicts the side you picked, AI flags the mismatch — one click files it where it belongs.",
  },
  {
    id: "dark",
    clip: "s7-dark",
    from: "start",
    fromOffset: 0.4,
    to: "end",
    speed: [
      { from: "pullback", to: "home", rate: 1.9 },
      { from: "home", to: "end", rate: 1 },
    ],
    titles: [{ at: "dark", delay: 0.5, dur: 2.4, lines: ["Built for day and night."] }],
    sfx: [{ at: "dark", offset: -0.05, sound: "dark", volume: 0.55 }],
    outro: { at: "home", delay: 1.4 },
    audio: "audio/dark.mp3",
    narration: "Built for day and night. Argora — think together, and see the argument.",
  },
];

export const outroCopy = {
  title: BRAND,
  subtitle: "Think together. See the argument.",
};

/** Every item with a narration line (used by the TTS generator). */
export const narrated = [intro, ...scenes];
