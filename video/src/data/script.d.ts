// Types for the plain-JS single source of truth in script.mjs.
import type { IntroConfig, SceneConfig } from "./types";

export const FPS: number;
export const WIDTH: number;
export const HEIGHT: number;
export const BRAND: string;
export const TRANSITION: number;
export const intro: IntroConfig;
export const music: { file: string; bpm: number; volume: number };
export const scenes: SceneConfig[];
export const outroCopy: { title: string; subtitle: string };
export const narrated: (IntroConfig | SceneConfig)[];
