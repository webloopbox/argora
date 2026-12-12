import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { outroCopy } from "../data/script.mjs";
import { palette, sans } from "../theme/ibm";
import { Wordmark } from "./Wordmark";

// Closing card laid over the dark dashboard: the footage (with the hero's
// growing trees) dims and softens behind the logo and the line.
// Render inside a <Sequence> starting where the card should appear.
export const OutroCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const dim = interpolate(frame, [0, 0.9 * fps], [0, 1], { extrapolateRight: "clamp" });
  const sub = spring({ frame: frame - 0.7 * fps, fps, config: { damping: 200, stiffness: 90 } });
  return (
    <AbsoluteFill>
      <AbsoluteFill
        style={{
          background: `radial-gradient(1200px 700px at 50% 50%, rgba(9,9,11,${0.55 * dim}) 0%, rgba(9,9,11,${0.82 * dim}) 100%)`,
          backdropFilter: `blur(${6 * dim}px)`,
        }}
      />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column" }}>
        <Wordmark size={150} delay={Math.round(0.15 * fps)} />
        <div
          style={{
            marginTop: 40,
            fontFamily: sans,
            fontWeight: 400,
            fontSize: 46,
            color: palette.muted,
            opacity: sub,
            transform: `translateY(${interpolate(sub, [0, 1], [18, 0])}px)`,
          }}
        >
          {outroCopy.subtitle}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
