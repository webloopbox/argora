import React from "react";
import { Composition } from "remotion";
import { FPS, WIDTH, HEIGHT } from "./data/script.mjs";
import { totalFrames } from "./lib/film";
import { Film } from "./Film";
import { ReadmeClip } from "./readme/ReadmeClip";
import { README_FPS, readmePlans } from "./readme/readme";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="ArgoraDemo" component={Film} durationInFrames={totalFrames} fps={FPS} width={WIDTH} height={HEIGHT} />
    {readmePlans.map(({ item, frames }) => (
      <Composition
        key={item.id}
        id={item.id}
        component={ReadmeClip}
        durationInFrames={frames}
        fps={README_FPS}
        width={item.width}
        height={item.height}
        defaultProps={{ id: item.id }}
      />
    ))}
  </>
);
