// Shapes shared by the film config (script.mjs), the recorder's sidecar JSON
// and the edit.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ClipEvent {
  t: number;
  type: "pos" | "down" | "up" | "cam" | "mark" | "speed" | "typing" | "end";
  x?: number;
  y?: number;
  name?: string;
  rate?: number;
  on?: boolean;
  rect?: Rect | null;
  zoom?: number;
  follow?: boolean;
  ease?: "slow";
}

export interface ClipMeta {
  id: string;
  view: { width: number; height: number };
  scale: number;
  fps: number;
  duration: number;
  frames: number;
  events: ClipEvent[];
}

export type SoundName =
  | "whoosh-in"
  | "whoosh-out"
  | "swell"
  | "transition"
  | "click"
  | "tick"
  | "pop"
  | "riser"
  | "impact"
  | "dark"
  | "air";

export interface SfxCue {
  at: number; // seconds, scene-relative (out-time)
  sound: SoundName;
  volume: number;
}

export interface TitleCue {
  at: string; // mark
  delay?: number; // out-seconds after the mark
  dur: number; // out-seconds on screen
  lines: string[];
}

export interface SpeedRange {
  from: string;
  fromOffset?: number;
  to: string | "end";
  toOffset?: number;
  rate: number;
}

export interface SceneConfig {
  id: string;
  clip: string; // public/clips/<clip>.mp4 + .json
  from: string; // mark
  fromOffset?: number;
  to: string; // mark
  toOffset?: number;
  rate?: number; // default playback rate for plain navigation
  typingRate?: number;
  speed?: SpeedRange[];
  titles?: TitleCue[];
  sfx?: { at: string; offset?: number; sound: SoundName; volume?: number }[];
  /** Out-seconds to hold the opening camera framing before following the log. */
  camHold?: number;
  /** First scene after the intro: the footage flies in as a tilted plane. */
  entry?: "tilt";
  /** Closing card over this scene, starting at a mark. */
  outro?: { at: string; delay?: number };
  narration: string;
  audio: string;
}

export interface IntroConfig {
  id: string;
  seconds: number;
  logoAt: number;
  hook: string[];
  title: string;
  subtitle: string;
  narration: string;
  audio: string;
}
