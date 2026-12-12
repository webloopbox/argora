import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile } from "remotion";
import { hasMusic } from "./data/music-present.mjs";
import { FPS, intro, music } from "./data/script.mjs";
import { hasAudio } from "./data/audio-present.mjs";
import { introFrames, musicCues, placed, totalFrames, transitionFrames } from "./lib/film";
import { ClipScene } from "./components/ClipScene";
import { Intro } from "./components/Intro";
import { Sfx } from "./components/Sfx";

// Intro, then every recorded scene full-bleed, each overlapping the next so
// the cut can zoom through. Later scenes sit on top of earlier ones.
export const Film: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <Sequence from={0} durationInFrames={introFrames}>
        <Intro frames={introFrames} transition={transitionFrames} />
        {hasAudio(intro.id) ? <Audio src={staticFile(intro.audio)} /> : null}
      </Sequence>
      {placed.map((p, i) => (
        <Sequence key={p.cfg.id} from={p.start} durationInFrames={p.frames}>
          <ClipScene scene={p} transition={transitionFrames} isLast={i === placed.length - 1} />
          {i < placed.length - 1 ? (
            // Cut whoosh, centred on the next scene's entrance.
            <Sfx cues={[{ at: (p.frames - transitionFrames) / FPS - 0.18, sound: "transition", volume: 0.42 }]} />
          ) : null}
        </Sequence>
      ))}
      {hasMusic ? (
        <Sequence from={Math.round(musicCues.start * FPS)} layout="none">
          <Audio
            src={staticFile(music.file)}
            volume={(f) =>
              music.volume *
              interpolate(f, [0, 8, totalFrames - Math.round(musicCues.start * FPS) - 50, totalFrames - Math.round(musicCues.start * FPS)], [0, 1, 1, 0], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              })
            }
          />
        </Sequence>
      ) : null}
    </AbsoluteFill>
  );
};
