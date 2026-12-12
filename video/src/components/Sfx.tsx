import React from "react";
import { Audio, Sequence, staticFile, useVideoConfig } from "remotion";
import type { SfxCue } from "../data/types";

// Places sound cues (scene-relative seconds) as short audio sequences.
export const Sfx: React.FC<{ cues: SfxCue[] }> = ({ cues }) => {
  const { fps } = useVideoConfig();
  return (
    <>
      {cues.map((c, i) => {
        const from = Math.round(c.at * fps);
        // A cue that would start before the scene is trimmed from its head.
        const trim = from < 0 ? -from : 0;
        return (
          <Sequence key={i} from={Math.max(0, from)} durationInFrames={5 * fps} layout="none">
            <Audio src={staticFile(`sfx/${c.sound}.wav`)} volume={c.volume} trimBefore={trim || undefined} />
          </Sequence>
        );
      })}
    </>
  );
};
