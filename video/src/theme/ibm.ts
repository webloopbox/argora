import { loadFont as loadSans } from "@remotion/google-fonts/IBMPlexSans";

// IBM Plex Sans for every piece of type the edit adds. Remotion holds the
// render until the font is ready, so using `sans` immediately is safe.
export const { fontFamily: sans } = loadSans("normal", {
  weights: ["400", "600", "700"],
  subsets: ["latin"],
});

export const palette = {
  ink: "#09090b", // zinc-950, the app's dark background
  paper: "#fafafa",
  muted: "#a1a1aa", // zinc-400
  // The logo glyph, matching apps/web ArgoraMark on dark surfaces.
  thesis: "#3b82f6", // blue-500
  pro: "#22c55e", // pro-500
  against: "#ef4444", // against-500
} as const;
