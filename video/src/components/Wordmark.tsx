import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { BRAND } from "../data/script.mjs";
import { palette, sans } from "../theme/ibm";

// The Argora mark (same geometry as apps/web ArgoraMark: blue thesis, green
// and red arguments) with the wordmark. Edges draw out of the thesis, the two
// arguments pop, then the name is revealed left to right.
export const Wordmark: React.FC<{ size?: number; delay?: number }> = ({ size = 140, delay = 0 }) => {
  const frame = useCurrentFrame() - delay;
  const { fps } = useVideoConfig();
  const root = spring({ frame, fps, config: { damping: 14, stiffness: 180 } });
  const edges = spring({ frame: frame - 4, fps, config: { damping: 200, stiffness: 120 } });
  const kids = spring({ frame: frame - 12, fps, config: { damping: 11, stiffness: 200 } });
  const text = spring({ frame: frame - 8, fps, config: { damping: 200, stiffness: 90 } });
  const glyph = size * 1.05;

  const edge = (x2: number, y2: number) => ({
    x2: 50 + (x2 - 50) * edges,
    y2: 22 + (y2 - 22) * edges,
  });
  const l = edge(24, 78);
  const r = edge(76, 78);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.32 }}>
      <svg width={glyph} height={glyph} viewBox="0 0 100 100" style={{ overflow: "visible" }}>
        <line x1={50} y1={22} x2={l.x2} y2={l.y2} stroke={palette.pro} strokeWidth={8} strokeLinecap="round" />
        <line x1={50} y1={22} x2={r.x2} y2={r.y2} stroke={palette.against} strokeWidth={8} strokeLinecap="round" />
        <circle cx={50} cy={20} r={14 * root} fill={palette.thesis} />
        <circle cx={24} cy={78} r={12 * kids} fill={palette.pro} />
        <circle cx={76} cy={78} r={12 * kids} fill={palette.against} />
      </svg>
      <div
        style={{
          fontFamily: sans,
          fontWeight: 700,
          fontSize: size,
          letterSpacing: -size * 0.03,
          color: palette.paper,
          lineHeight: 1,
          clipPath: `inset(-20% ${interpolate(text, [0, 1], [100, -5])}% -20% 0)`,
          transform: `translateX(${interpolate(text, [0, 1], [-size * 0.15, 0])}px)`,
        }}
      >
        {BRAND}
      </div>
    </div>
  );
};
