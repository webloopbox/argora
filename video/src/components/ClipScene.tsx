import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { PlacedScene } from "../lib/film";
import { hasAudio } from "../data/audio-present.mjs";
import { palette } from "../theme/ibm";
import { Cursor } from "./Cursor";
import { KineticTitle } from "./KineticTitle";
import { OutroCard } from "./OutroCard";
import { Sfx } from "./Sfx";

// One recorded scene, full-bleed: speed-ramped footage under a virtual camera,
// the drawn cursor, kinetic titles and the sound that follows the camera.
export const ClipScene: React.FC<{
  scene: PlacedScene;
  transition: number; // frames of overlap with neighbours
  isLast: boolean;
}> = ({ scene, transition, isLast }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const { cfg, plan, frames } = scene;
  const view = plan.meta.view;
  const k = width / view.width; // CSS px of the recording -> output px

  const cam = plan.camAt(frame);
  const prev = plan.camAt(frame - 1);
  // A whisper of blur only while the camera is really moving.
  const speed = Math.hypot(cam.x - prev.x, cam.y - prev.y) * cam.s * k + Math.abs(Math.log(cam.s / prev.s)) * 900;
  const motionBlur = Math.min(2.2, Math.max(0, speed - 6) * 0.08);

  const tSrc = plan.src(frame / fps);
  const cur = plan.cursorAt(tSrc);
  const cursorX = (cur.x - cam.x) * cam.s * k + width / 2;
  const cursorY = (cur.y - cam.y) * cam.s * k + height / 2;
  const tOut = frame / fps;
  let sinceClick = Infinity;
  for (const c of plan.clicks) if (c <= tOut) sinceClick = tOut - c;

  // --- transitions -------------------------------------------------------------------
  const enter = cfg.entry === "tilt" ? 1 : interpolate(frame, [0, transition], [0, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const exitP = isLast ? 0 : interpolate(frame, [frames - transition, frames], [0, 1], { extrapolateLeft: "clamp", easing: Easing.in(Easing.cubic) });
  const stageScale = (1.05 - 0.05 * enter) * (1 + 0.07 * exitP);
  const stageBlur = (1 - enter) * 12 + exitP * 14;

  // First scene: the product flies in as a tilted plane and lands flat.
  const tilt = cfg.entry === "tilt" ? spring({ frame: frame - 2, fps, config: { damping: 22, stiffness: 55, mass: 1.1 } }) : 1;
  const tiltStyle: React.CSSProperties =
    cfg.entry === "tilt"
      ? {
          transform: `translateY(${(1 - tilt) * 90}px) rotateX(${(1 - tilt) * 26}deg) rotateZ(${(1 - tilt) * -4}deg) scale(${0.66 + 0.34 * tilt})`,
          borderRadius: (1 - tilt) * 30,
          boxShadow: `0 ${60 * (1 - tilt)}px ${140 * (1 - tilt)}px rgba(0,0,0,${0.55 * (1 - tilt)})`,
          opacity: interpolate(frame, [0, 0.25 * fps], [0, 1], { extrapolateRight: "clamp" }),
        }
      : {};

  // --- footage segments -----------------------------------------------------------------
  const src = staticFile(`clips/${cfg.clip}.mp4`);
  const videos = plan.segments.map((seg, i) => {
    const a = Math.round(seg.outStart * fps);
    const b = Math.round(seg.outEnd * fps);
    return (
      <Sequence key={i} from={a} durationInFrames={Math.max(1, b - a + (i === plan.segments.length - 1 ? 2 : 0))} layout="none">
        <OffthreadVideo
          src={src}
          trimBefore={Math.round(seg.srcStart * fps)} // composition frames
          playbackRate={seg.rate}
          muted
          style={{ position: "absolute", left: 0, top: 0, width, height }}
        />
      </Sequence>
    );
  });

  // --- titles ------------------------------------------------------------------------------
  const titles = (cfg.titles ?? []).map((t, i) => {
    const start = Math.round((plan.out(plan.markSrc(t.at)) + (t.delay ?? 0)) * fps);
    return <KineticTitle key={i} lines={t.lines} frame={frame - start} dur={Math.round(t.dur * fps)} />;
  });
  const titleTicks = (cfg.titles ?? []).map((t) => ({
    at: plan.out(plan.markSrc(t.at)) + (t.delay ?? 0),
    sound: "tick" as const,
    volume: 0.22,
  }));

  const outroStart = cfg.outro ? Math.round((plan.out(plan.markSrc(cfg.outro.at)) + (cfg.outro.delay ?? 0)) * fps) : null;
  const finalFade = isLast ? interpolate(frame, [frames - 0.8 * fps, frames - 2], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: palette.ink, perspective: 2400, overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${stageScale})`, filter: stageBlur > 0.05 ? `blur(${stageBlur}px)` : undefined, opacity: enter }}>
        <AbsoluteFill style={{ ...tiltStyle, overflow: "hidden", transformOrigin: "50% 60%" }}>
          <div
            style={{
              position: "absolute",
              width,
              height,
              transformOrigin: "0 0",
              transform: `translate(${width / 2 - cam.x * cam.s * k}px, ${height / 2 - cam.y * cam.s * k}px) scale(${cam.s})`,
              filter: motionBlur > 0.15 ? `blur(${motionBlur}px)` : undefined,
            }}
          >
            {videos}
          </div>
          <Cursor x={cursorX} y={cursorY} sinceClick={sinceClick} size={30} />
          {titles}
          {outroStart !== null ? (
            <Sequence from={outroStart} layout="none">
              <OutroCard />
            </Sequence>
          ) : null}
        </AbsoluteFill>
      </AbsoluteFill>
      {finalFade > 0 ? <AbsoluteFill style={{ backgroundColor: "#000", opacity: finalFade }} /> : null}

      <Sfx cues={[...plan.sfx, ...titleTicks, ...(outroStart !== null ? [{ at: outroStart / fps, sound: "impact" as const, volume: 0.32 }] : [])]} />
      {hasAudio(cfg.id) ? <Audio src={staticFile(cfg.audio)} /> : null}
    </AbsoluteFill>
  );
};
