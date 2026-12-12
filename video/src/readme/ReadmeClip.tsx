import React from "react";
import { AbsoluteFill, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Cursor } from "../components/Cursor";
import { readmePlans } from "./readme";

// A silent, title-free cut of one recording for the repository README
// (rendered to animated WebP by scripts/readme-media.sh). With `crop` the
// frame is a fixed window onto the recording (a side panel, say); without it
// the virtual camera from the recording's log drives the framing, as in the
// film.
// Props stay serialisable (Remotion stores them as JSON), so the plan is
// looked up by composition id rather than passed in.
export const ReadmeClip: React.FC<{ id: string }> = ({ id }) => {
  const entry = readmePlans.find((p) => p.item.id === id);
  if (!entry) throw new Error(`no README clip ${id}`);
  const { plan } = entry;
  const { clip, crop } = entry.item;
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const view = plan.meta.view;

  // CSS px of the recording -> output px, and the recording point at the centre.
  let s: number;
  let cx: number;
  let cy: number;
  if (crop) {
    s = width / crop.w;
    cx = crop.x + crop.w / 2;
    cy = crop.y + crop.h / 2;
  } else {
    const cam = plan.camAt(frame);
    s = (width / view.width) * cam.s;
    cx = cam.x;
    cy = cam.y;
  }

  const cur = plan.cursorAt(plan.src(frame / fps));
  const tOut = frame / fps;
  let sinceClick = Infinity;
  for (const c of plan.clicks) if (c <= tOut) sinceClick = tOut - c;

  const src = staticFile(`clips/${clip}.mp4`);
  return (
    <AbsoluteFill style={{ backgroundColor: "#fff", overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          width: view.width,
          height: view.height,
          transformOrigin: "0 0",
          transform: `translate(${width / 2 - cx * s}px, ${height / 2 - cy * s}px) scale(${s})`,
        }}
      >
        {plan.segments.map((seg, i) => {
          const a = Math.round(seg.outStart * fps);
          const b = Math.round(seg.outEnd * fps);
          return (
            <Sequence key={i} from={a} durationInFrames={Math.max(1, b - a + (i === plan.segments.length - 1 ? 2 : 0))} layout="none">
              <OffthreadVideo
                src={src}
                trimBefore={Math.round(seg.srcStart * fps)} // composition frames
                playbackRate={seg.rate}
                muted
                style={{ position: "absolute", left: 0, top: 0, width: view.width, height: view.height }}
              />
            </Sequence>
          );
        })}
      </div>
      <Cursor
        x={(cur.x - cx) * s + width / 2}
        y={(cur.y - cy) * s + height / 2}
        sinceClick={sinceClick}
        size={crop ? 22 : 24}
      />
    </AbsoluteFill>
  );
};
