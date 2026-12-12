// Sidecar logs written by recorder/record.mjs next to each clip. Importing
// them statically lets the composition know every scene's length up front.
import s1 from "../../public/clips/s1-discover.json";
import s2 from "../../public/clips/s2-contribute.json";
import s3 from "../../public/clips/s3-ai-generate.json";
import s4 from "../../public/clips/s4-lasso.json";
import s5 from "../../public/clips/s5-duplicate.json";
import s6 from "../../public/clips/s6-sidecheck.json";
import s7 from "../../public/clips/s7-dark.json";
import type { ClipMeta } from "./types";

export const clips: Record<string, ClipMeta> = Object.fromEntries(
  [s1, s2, s3, s4, s5, s6, s7].map((m) => [m.id, m as unknown as ClipMeta]),
);
