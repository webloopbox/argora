import React from "react";
import {
  AbsoluteFill,
  Easing,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { intro } from "../data/script.mjs";
import { clips } from "../data/clips";
import { palette, sans } from "../theme/ibm";
import type { SfxCue } from "../data/types";
import { KineticTitle } from "./KineticTitle";
import { Sfx } from "./Sfx";
import { Wordmark } from "./Wordmark";

// Cold open: two hook lines on black, a riser, then the mark lands with a hit
// over the softly blurred dark dashboard (the same growing trees that close
// the film). The intro hands over to the first scene with a zoom-through.
const HOOK_1 = { start: 0.25, dur: 1.9 };
const HOOK_2 = { start: 2.2, dur: 1.85 };
const LOGO_AT = intro.logoAt;

export const Intro: React.FC<{ frames: number; transition: number }> = ({ frames, transition }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = (sec: number) => Math.round(sec * fps);

  // Backdrop: the dark hero from the last recording, blurred and dimmed.
  const dark = clips["s7-dark"]!;
  const home = dark.events.find((e) => e.type === "mark" && e.name === "home")!.t + 2;
  const bg = interpolate(frame, [s(LOGO_AT - 0.25), s(LOGO_AT + 0.6)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const sub = spring({ frame: frame - s(LOGO_AT + 0.75), fps, config: { damping: 200, stiffness: 90 } });
  const hit = spring({ frame: frame - s(LOGO_AT), fps, config: { damping: 9, stiffness: 160 } });

  // Hand-over: zoom through and blur out under the incoming scene.
  const exit = interpolate(frame, [frames - transition - s(0.1), frames], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.cubic) });

  const words = (txt: string, start: number) =>
    txt.split(" ").map((_, i): SfxCue => ({ at: start + 0.05 * i + 0.02, sound: "tick", volume: 0.1 }));
  const cues: SfxCue[] = [
    ...words(intro.hook[0]!, HOOK_1.start),
    ...words(intro.hook[1]!, HOOK_2.start),
    { at: LOGO_AT - 2.0, sound: "riser", volume: 0.42 },
    { at: LOGO_AT - 0.02, sound: "impact", volume: 0.75 },
    { at: (frames - transition) / fps - 0.15, sound: "transition", volume: 0.5 },
  ];

  return (
    <AbsoluteFill style={{ backgroundColor: "#000", overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${1 + 0.35 * exit})`, filter: exit > 0 ? `blur(${exit * 18}px)` : undefined, opacity: 1 - exit * 0.6 }}>
        <AbsoluteFill style={{ opacity: bg }}>
          <Sequence from={0} layout="none">
            <OffthreadVideo
              src={staticFile("clips/s7-dark.mp4")}
              trimBefore={Math.round(home * dark.fps)}
              muted
              style={{
                width: "100%",
                height: "100%",
                transform: `scale(${1.12 - 0.05 * (frame / frames)})`,
                filter: "blur(14px) brightness(0.42) saturate(0.9)",
              }}
            />
          </Sequence>
          <AbsoluteFill style={{ background: "radial-gradient(900px 520px at 50% 50%, rgba(0,0,0,0) 0%, rgba(0,0,0,0.65) 100%)" }} />
        </AbsoluteFill>

        <KineticTitle lines={[intro.hook[0]!]} frame={frame - s(HOOK_1.start)} dur={s(HOOK_1.dur)} size={68} align="center" />
        <KineticTitle lines={[intro.hook[1]!]} frame={frame - s(HOOK_2.start)} dur={s(HOOK_2.dur)} size={68} align="center" />

        {frame >= s(LOGO_AT) ? (
          <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column", transform: `scale(${interpolate(hit, [0, 1], [1.18, 1])})` }}>
            <Sequence from={s(LOGO_AT)} layout="none">
              <Wordmark size={168} />
            </Sequence>
            <div
              style={{
                marginTop: 44,
                fontFamily: sans,
                fontWeight: 400,
                fontSize: 48,
                color: palette.muted,
                opacity: sub,
                transform: `translateY(${interpolate(sub, [0, 1], [18, 0])}px)`,
              }}
            >
              {intro.subtitle}
            </div>
          </AbsoluteFill>
        ) : null}
      </AbsoluteFill>
      <Sfx cues={cues} />
    </AbsoluteFill>
  );
};
