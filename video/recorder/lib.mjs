// Scripted screen recorder for the demo film.
//
// Why not Playwright's recordVideo: it encodes VP8 at ~1 Mbit/s in CSS pixels,
// which turns to mush the moment the edit zooms in. Instead we drive a
// GPU-accelerated headless Chromium through CDP's screencast at a device scale
// factor of 2.5 (1536x864 CSS -> 3840x2160 frames), then assemble the
// variable-rate frames into a constant-rate H.264 clip.
//
// Headless Chromium draws no cursor, and that is the point: every pointer
// position, click, camera intent and speed change is logged to a sidecar JSON,
// and the Remotion composition draws its own cursor and drives a virtual camera
// from it (Screen-Studio style). The edit is reproducible: re-record a scene
// and the camera moves with it.

import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(__dirname, "..", "..");
export const VIDEO = path.resolve(__dirname, "..");
const requireFromRepo = createRequire(path.join(REPO, "package.json"));
const { chromium } = requireFromRepo("playwright");

export const VIEW = { width: 1536, height: 864 };
export const DSF = 2.5;
export const FPS_OUT = 60;

export const WEB = process.env.WEB_URL ?? "http://localhost:5173";
export const API = process.env.API_URL ?? "http://localhost:3000";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Date.now() / 1000;

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const root = path.join(os.homedir(), ".cache", "ms-playwright");
  const dirs = fs
    .readdirSync(root)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]));
  for (const d of dirs) {
    const p = path.join(root, d, "chrome-linux64", "chrome");
    if (fs.existsSync(p)) return p;
  }
  return undefined; // let Playwright resolve its own
}

export async function login(email, password) {
  const r = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!r.ok) throw new Error(`login failed: ${r.status}`);
  return (await r.json()).accessToken;
}

// Cosmetic-only CSS for the recording: hide the React Flow minimap (a grey
// slab at 4K) and scrollbars. Nothing functional is altered.
const RECORDING_CSS = `
  .react-flow__minimap { opacity: 0 !important; pointer-events: none !important; }
  ::-webkit-scrollbar { display: none; }
  * { scrollbar-width: none; }
`;

export async function openBrowser({ token, theme = "light", lang = "en" }) {
  const browser = await chromium.launch({
    executablePath: chromePath(),
    args: [
      `--force-device-scale-factor=${DSF}`,
      "--use-gl=angle",
      "--use-angle=gl-egl",
      "--ignore-gpu-blocklist",
      "--enable-gpu-rasterization",
      "--font-render-hinting=none",
    ],
  });
  const context = await browser.newContext({ viewport: VIEW });
  await context.addInitScript(
    ([t, th, l, css]) => {
      localStorage.setItem("brainstorm.token", t);
      localStorage.setItem("brainstorm.lang", l);
      localStorage.setItem("brainstorm.theme", th);
      const inject = () => {
        const s = document.createElement("style");
        s.textContent = css;
        document.head.appendChild(s);
      };
      // No red spell-check squiggles under typed text.
      document.addEventListener("focusin", (e) => { if (e.target && "spellcheck" in e.target) e.target.spellcheck = false; }, true);
      if (document.head) inject();
      else document.addEventListener("DOMContentLoaded", inject);
    },
    [token, theme, lang, RECORDING_CSS],
  );
  const page = await context.newPage();
  return { browser, context, page };
}

// ---------------------------------------------------------------------------
// Recorder: frames + event log
// ---------------------------------------------------------------------------

export class Recorder {
  constructor(page, id) {
    this.page = page;
    this.id = id;
    this.frames = [];
    this.events = [];
    this.mouse = { x: VIEW.width * 0.62, y: VIEW.height * 0.58 };
    this.dir = fs.mkdtempSync(path.join(os.tmpdir(), `rec-${id}-`));
    this.pending = [];
  }

  async start() {
    this.cdp = await this.page.context().newCDPSession(this.page);
    let n = 0;
    this.cdp.on("Page.screencastFrame", (f) => {
      if (this.stopped) return; // a late frame after stop() must not touch the cleaned-up dir
      const file = path.join(this.dir, `f${String(n++).padStart(6, "0")}.jpg`);
      this.frames.push({ file, ts: f.metadata.timestamp });
      this.pending.push(fs.promises.writeFile(file, Buffer.from(f.data, "base64")));
      this.cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
    });
    await this.cdp.send("Page.startScreencast", {
      format: "jpeg",
      quality: 88,
      maxWidth: VIEW.width * DSF,
      maxHeight: VIEW.height * DSF,
    });
    this.t0 = now();
    await this.page.mouse.move(this.mouse.x, this.mouse.y);
    this.log({ type: "pos", x: this.mouse.x, y: this.mouse.y });
    // Force one repaint so the first frame exists even on a static page.
    await this.page.evaluate(() => document.body.style.setProperty("--rec", "1"));
    await sleep(300);
  }

  log(e) {
    this.events.push({ t: +(now() - this.t0).toFixed(4), ...e });
  }

  // --- intent markers consumed by the edit ---------------------------------
  /** Named beat: captions and cuts in script.mjs reference these. */
  mark(name) {
    this.log({ type: "mark", name });
  }
  /** Playback speed from here on (e.g. 6 while waiting on a model). */
  speed(rate) {
    this.log({ type: "speed", rate });
  }
  /**
   * Point the virtual camera. `rect` in CSS px (or a locator / array of them),
   * null for the full frame. `zoom` caps magnification; `follow` keeps the
   * zoom but tracks the cursor.
   */
  async cam(target, opts = {}) {
    const { zoom = 2.2, pad = 40, follow = false, ease } = opts;
    let rect = null;
    if (target) rect = await this.rectOf(target, pad);
    this.log({ type: "cam", rect, zoom, follow, ease });
  }

  async rectOf(target, pad = 0) {
    const list = Array.isArray(target) ? target : [target];
    const boxes = [];
    for (const t of list) {
      if (t && typeof t.boundingBox === "function") {
        const b = await t.boundingBox();
        if (b) boxes.push(b);
      } else if (t && "width" in t) boxes.push(t);
    }
    if (!boxes.length) return null;
    const x0 = Math.min(...boxes.map((b) => b.x)) - pad;
    const y0 = Math.min(...boxes.map((b) => b.y)) - pad;
    const x1 = Math.max(...boxes.map((b) => b.x + b.width)) + pad;
    const y1 = Math.max(...boxes.map((b) => b.y + b.height)) + pad;
    return { x: +x0.toFixed(1), y: +y0.toFixed(1), w: +(x1 - x0).toFixed(1), h: +(y1 - y0).toFixed(1) };
  }

  // --- pointer ----------------------------------------------------------------
  /** Eased, gently arced move, sampled at ~60 Hz so hover states fire. */
  async moveTo(x, y, dur = 0.7) {
    const from = { ...this.mouse };
    const dx = x - from.x;
    const dy = y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;
    // Perpendicular bow, proportional to distance, for a hand-made arc.
    const bow = Math.min(60, dist * 0.12) * (Math.random() < 0.5 ? -1 : 1);
    const cx = from.x + dx / 2 + (-dy / dist) * bow;
    const cy = from.y + dy / 2 + (dx / dist) * bow;
    const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
    const start = now();
    for (;;) {
      const p = Math.min(1, (now() - start) / dur);
      const e = ease(p);
      const px = (1 - e) * (1 - e) * from.x + 2 * (1 - e) * e * cx + e * e * x;
      const py = (1 - e) * (1 - e) * from.y + 2 * (1 - e) * e * cy + e * e * y;
      await this.page.mouse.move(px, py);
      this.mouse = { x: px, y: py };
      this.log({ type: "pos", x: +px.toFixed(1), y: +py.toFixed(1) });
      if (p >= 1) break;
      await sleep(14);
    }
  }

  async point(locator, { dur = 0.7, dx = 0, dy = 0, anchor = "center" } = {}) {
    await locator.waitFor({ state: "visible", timeout: 30000 });
    const b = await locator.boundingBox();
    if (!b) throw new Error(`no box for ${locator}`);
    let x = b.x + b.width / 2;
    let y = b.y + b.height / 2;
    if (anchor === "left") x = b.x + Math.min(24, b.width / 3);
    await this.moveTo(x + dx, y + dy, dur);
  }

  async click({ hold = 0.09 } = {}) {
    this.log({ type: "down" });
    await this.page.mouse.down();
    await sleep(hold * 1000);
    await this.page.mouse.up();
    this.log({ type: "up" });
  }

  async clickOn(locator, opts = {}) {
    await this.point(locator, opts);
    await sleep((opts.pause ?? 0.15) * 1000);
    await this.click();
  }

  /** Drag along a list of points (lasso, pan). */
  async drag(points, dur = 1.2) {
    await this.moveTo(points[0].x, points[0].y, 0.5);
    this.log({ type: "down" });
    await this.page.mouse.down();
    const segs = points.length - 1;
    const start = now();
    for (;;) {
      const p = Math.min(1, (now() - start) / dur);
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const f = e * segs;
      const i = Math.min(segs - 1, Math.floor(f));
      const k = f - i;
      const a = points[i];
      const b = points[i + 1];
      const x = a.x + (b.x - a.x) * k;
      const y = a.y + (b.y - a.y) * k;
      await this.page.mouse.move(x, y);
      this.mouse = { x, y };
      this.log({ type: "pos", x: +x.toFixed(1), y: +y.toFixed(1) });
      if (p >= 1) break;
      await sleep(14);
    }
    await this.page.mouse.up();
    this.log({ type: "up" });
  }

  /** Smooth wheel zoom/scroll at the current pointer. */
  async wheel(totalDy, dur = 1) {
    const steps = Math.max(1, Math.round(dur * 40));
    for (let i = 0; i < steps; i++) {
      await this.page.mouse.wheel(0, totalDy / steps);
      await sleep((dur * 1000) / steps);
    }
  }

  /** Human-ish typing: per-key jitter, short pauses after punctuation. */
  async type(text, { cps = 38 } = {}) {
    this.log({ type: "typing", on: true });
    for (const ch of text) {
      await this.page.keyboard.type(ch);
      let d = 1000 / cps;
      d *= 0.6 + Math.random() * 0.8;
      if (/[,.;—]/.test(ch)) d += 90;
      await sleep(d);
    }
    this.log({ type: "typing", on: false });
  }

  async wait(sec) {
    await sleep(sec * 1000);
  }

  async stop() {
    const tEnd = now();
    this.log({ type: "end" });
    this.stopped = true;
    await this.cdp.send("Page.stopScreencast");
    await Promise.all(this.pending);
    return this.assemble(tEnd);
  }

  assemble(tEnd) {
    const outDir = path.join(VIDEO, "public", "clips");
    fs.mkdirSync(outDir, { recursive: true });
    const mp4 = path.join(outDir, `${this.id}.mp4`);
    const json = path.join(outDir, `${this.id}.json`);

    // The screencast timestamp and our event clock are both wall time; anchor
    // the clip to our t0 so event times index the clip directly.
    const frames = this.frames.filter((f) => f.ts >= this.t0 - 1);
    const lines = [];
    // Hold the first frame from t0 if the first paint arrived late.
    for (let i = 0; i < frames.length; i++) {
      const cur = frames[i];
      const startT = i === 0 ? this.t0 : cur.ts;
      const next = i + 1 < frames.length ? frames[i + 1].ts : tEnd;
      const d = Math.max(0.001, next - startT);
      lines.push(`file '${cur.file}'`, `duration ${d.toFixed(5)}`);
    }
    lines.push(`file '${frames[frames.length - 1].file}'`);
    const list = path.join(this.dir, "list.txt");
    fs.writeFileSync(list, lines.join("\n"));

    const r = spawnSync(
      "ffmpeg",
      [
        "-y", "-v", "error",
        "-f", "concat", "-safe", "0", "-i", list,
        "-vf", `fps=${FPS_OUT},format=yuv420p`,
        "-c:v", "libx264", "-preset", "medium", "-crf", "17",
        "-movflags", "+faststart",
        mp4,
      ],
      { stdio: "inherit" },
    );
    if (r.status !== 0) throw new Error("ffmpeg failed");

    const duration = +(tEnd - this.t0).toFixed(3);
    const meta = {
      id: this.id,
      view: VIEW,
      scale: DSF,
      fps: FPS_OUT,
      duration,
      frames: frames.length,
      events: this.events,
    };
    fs.writeFileSync(json, JSON.stringify(meta));
    fs.rmSync(this.dir, { recursive: true, force: true });
    // Frame pacing while something moves (gaps under 0.25 s; longer gaps are
    // just a static screen, which the screencast does not resend).
    const gaps = [];
    for (let i = 1; i < frames.length; i++) {
      const g = frames[i].ts - frames[i - 1].ts;
      if (g < 0.25) gaps.push(g);
    }
    gaps.sort((a, b) => a - b);
    const q = (p) => (gaps.length ? gaps[Math.floor(p * (gaps.length - 1))] : 0);
    console.log(
      `  ✓ ${this.id}: ${duration.toFixed(1)}s, ${frames.length} frames; ` +
        `in-motion fps median ${(1 / q(0.5)).toFixed(0)}, p90 ${(1 / q(0.9)).toFixed(0)}`,
    );
    return meta;
  }
}
