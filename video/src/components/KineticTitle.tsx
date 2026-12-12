import React from "react";
import { interpolate, spring, useVideoConfig } from "remotion";
import { sans } from "../theme/ibm";

// Headline in two modes. "left": a dark glass lower-third panel that wipes
// open from the left, words rising out of a mask one by one. "center": bare
// type on black for the cold open. On the way out the block lifts and fades.
export const KineticTitle: React.FC<{
  lines: string[];
  /** Frames since the title started. */
  frame: number;
  /** Total frames on screen. */
  dur: number;
  size?: number;
  align?: "left" | "center";
}> = ({ lines, frame, dur, size, align = "left" }) => {
  const { fps } = useVideoConfig();
  if (frame < 0 || frame > dur) return null;
  const fontSize = size ?? (align === "left" ? 60 : 68);
  const exitLen = Math.round(0.32 * fps);
  const exit = interpolate(frame, [dur - exitLen, dur], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const panel = spring({ frame, fps, config: { damping: 26, stiffness: 170 } });

  let wordIndex = 0;
  const text = lines.map((line, li) => (
    <div key={li} style={{ overflow: "hidden", paddingBottom: fontSize * 0.06 }}>
      {line.split(" ").map((w, wi) => {
        const p = spring({
          frame: frame - 3 - wordIndex++ * 3 - li * 3,
          fps,
          config: { damping: 18, stiffness: 160, mass: 0.7 },
        });
        return (
          <span
            key={wi}
            style={{
              display: "inline-block",
              marginRight: fontSize * 0.24,
              transform: `translateY(${interpolate(p, [0, 1], [110, 0])}%)`,
              opacity: interpolate(p, [0, 0.4, 1], [0, 1, 1]),
            }}
          >
            {w}
          </span>
        );
      })}
    </div>
  ));

  const typeStyle: React.CSSProperties = {
    fontFamily: sans,
    fontWeight: 700,
    fontSize,
    lineHeight: 1.08,
    letterSpacing: -fontSize * 0.022,
    color: "#fafafa",
  };

  if (align === "center") {
    return (
      <div
        style={{
          ...typeStyle,
          position: "absolute",
          left: 0,
          right: 0,
          top: "50%",
          textAlign: "center",
          transform: `translateY(-50%) translateY(${-20 * exit}px)`,
          opacity: 1 - exit,
          paddingLeft: fontSize * 0.24, // balances the trailing word gap
        }}
      >
        {text}
      </div>
    );
  }

  return (
    <div
      style={{
        position: "absolute",
        left: 96,
        bottom: 88,
        transform: `translateY(${-18 * exit}px)`,
        opacity: 1 - exit,
      }}
    >
      <div
        style={{
          ...typeStyle,
          padding: `${fontSize * 0.36}px ${fontSize * 0.5}px ${fontSize * 0.3}px ${fontSize * 0.5 + fontSize * 0.24 * 0}px`,
          paddingRight: fontSize * 0.26,
          borderRadius: 24,
          background: "rgba(12, 12, 14, 0.86)",
          backdropFilter: "blur(18px)",
          boxShadow: "0 24px 60px rgba(0,0,0,0.28), inset 0 0 0 1px rgba(255,255,255,0.07)",
          clipPath: `inset(0 ${interpolate(panel, [0, 1], [100, 0])}% 0 0 round 24px)`,
        }}
      >
        {text}
      </div>
    </div>
  );
};
