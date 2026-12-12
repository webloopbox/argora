// Records the demo scenes against the locally running app.
//
//   node recorder/record.mjs            # reset demo state, record every scene
//   node recorder/record.mjs s5-lasso   # (re)record one scene, no reset
//   node recorder/record.mjs --reset    # only reset demo state
//
// Requires: API on :3000, web on :5173, the AGI debate seeded
// (pnpm seed:agi:en), at least one LLM provider configured.
//
// Scenes write public/clips/<id>.mp4 (3840x2160, 60 fps) and <id>.json (cursor,
// clicks, camera intents, speed ramps, named marks) for the Remotion edit.

import { createRequire } from "node:module";
import * as path from "node:path";
import { Recorder, REPO, VIEW, login, openBrowser, WEB } from "./lib.mjs";

const requireFromRepo = createRequire(path.join(REPO, "package.json"));
const pg = requireFromRepo("pg");
const { loadEnv } = await import(path.join(REPO, "scripts/lib/env.mjs"));
loadEnv(path.join(REPO, ".env"));

const OWNER = { email: "demo-owner-en@brainstorm.test", password: "haslo1234" };
const THESIS = "Artificial general intelligence (AGI) poses an existential threat";
const MODEL_GENERATE = process.env.DEMO_MODEL_GENERATE ?? "GLM 5.3";
const MODEL_SYNTH = process.env.DEMO_MODEL_SYNTH ?? "GLM 5.3";

export const TEXT = {
  contribute:
    "A superintelligence could flood our information channels with tailored persuasion, dissolving the shared reality we would need to even recognise a threat and coordinate a response.",
  duplicate:
    "Military rivalry between great powers will force the hasty rollout of weaponised AGI that slips beyond human control.",
  wrongSide:
    "Fears of an AGI apocalypse are science fiction — today's systems are narrow statistical tools with no goals, no agency, and no path to seizing control of anything.",
  dupOriginal: "Geopolitical and military competition will drive rapid deployment",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function db(fn) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

async function debateId() {
  return db(async (c) => {
    const r = await c.query(
      "select id from debates where thesis like $1 and archived_on is null order by created_at limit 1",
      [THESIS + "%"],
    );
    if (!r.rows[0]) throw new Error("AGI debate not found - run pnpm seed:agi:en");
    return r.rows[0].id;
  });
}

// Puts the debate back to its seeded state: removes only what the demo owner
// (who has no seeded arguments or votes there) added during earlier takes.
async function reset(id) {
  await db(async (c) => {
    const owner = (await c.query("select id from users where email=$1", [OWNER.email])).rows[0].id;
    const v = await c.query(
      "delete from votes where user_id=$1 and argument_id in (select id from arguments where debate_id=$2)",
      [owner, id],
    );
    const a = await c.query("delete from arguments where debate_id=$1 and author_id=$2", [id, owner]);
    console.log(`  reset: removed ${a.rowCount} demo argument(s), ${v.rowCount} demo vote(s)`);
  });
}

// --- graph helpers -----------------------------------------------------------

const nodeByText = (page, text) =>
  page.locator(".react-flow__node").filter({ hasText: text }).first();

async function gotoDebate(page, id) {
  await page.goto(`${WEB}/dyskusje/${id}`);
  await page.locator(".react-flow__node-thesis").waitFor({ timeout: 30000 });
  await sleep(1800); // initial fitView + layout settle
}

/** A point on the empty pane (so a drag pans instead of grabbing a node). */
async function emptyPanePoint(page, near) {
  return page.evaluate(([nx, ny]) => {
    const cands = [];
    for (let dy = -200; dy <= 200; dy += 20)
      for (let dx = -300; dx <= 300; dx += 20) cands.push([nx + dx, ny + dy]);
    cands.sort((a, b) => Math.hypot(a[0] - nx, a[1] - ny) - Math.hypot(b[0] - nx, b[1] - ny));
    for (const [x, y] of cands) {
      if (x < 40 || y < 120 || x > innerWidth - 40 || y > innerHeight - 40) continue;
      const el = document.elementFromPoint(x, y);
      if (el && el.classList.contains("react-flow__pane")) return { x, y };
    }
    return null;
  }, [near.x, near.y]);
}

/** Pan so `box` centre lands on `to`. With rec, the drag is on camera. */
async function panTo(page, rec, box, to, dur = 1.1) {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const dx = to.x - cx;
  const dy = to.y - cy;
  const start = await emptyPanePoint(page, { x: VIEW.width / 2 - dx / 2, y: VIEW.height / 2 - dy / 2 });
  if (!start) throw new Error("no empty pane point");
  const end = { x: start.x + dx, y: start.y + dy };
  if (rec) {
    await rec.drag([start, end], dur);
  } else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 20 });
    await page.mouse.up();
  }
  await sleep(250);
}

async function zoomAt(page, x, y, dy, steps = 10) {
  await page.mouse.move(x, y);
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, dy / steps);
    await sleep(30);
  }
  await sleep(300);
}

// Chaikin-smoothed convex hull around rects: reads as a hand-drawn lasso.
function lassoAround(boxes, pad = 26) {
  // Follow the branch row by row (not a convex hull): a hull bridges the gap
  // where a wide lower row juts out and swallows a neighbouring tree's node.
  const rows = [];
  for (const b of [...boxes].sort((p, q) => p.y - q.y)) {
    const r = rows.find((row) => Math.abs(row.y0 - b.y) < 30);
    if (r) {
      r.x0 = Math.min(r.x0, b.x);
      r.x1 = Math.max(r.x1, b.x + b.width);
      r.y1 = Math.max(r.y1, b.y + b.height);
    } else rows.push({ y0: b.y, y1: b.y + b.height, x0: b.x, x1: b.x + b.width });
  }
  const right = [];
  const left = [];
  rows.forEach((r, i) => {
    const top = i === 0 ? r.y0 - pad : (rows[i - 1].y1 + r.y0) / 2;
    const bottom = i === rows.length - 1 ? r.y1 + pad : (r.y1 + rows[i + 1].y0) / 2;
    right.push([r.x1 + pad, top], [r.x1 + pad, bottom]);
    left.push([r.x0 - pad, top], [r.x0 - pad, bottom]);
  });
  let hull = right.concat(left.reverse());
  for (let k = 0; k < 3; k++) {
    const next = [];
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i];
      const b = hull[(i + 1) % hull.length];
      next.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
      next.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    hull = next;
  }
  // Start at the top-left-most point and close the loop with a little overshoot.
  const startIdx = hull.reduce((best, p, i) => (p[0] + p[1] < hull[best][0] + hull[best][1] ? i : best), 0);
  const ordered = hull.slice(startIdx).concat(hull.slice(0, startIdx));
  ordered.push(ordered[0], ordered[1], ordered[2]);
  return ordered.map(([x, y]) => ({ x: +x.toFixed(1), y: +y.toFixed(1) }));
}

async function pickModel(page, rec, scope, name) {
  const picker = scope.locator("div.relative.flex-1 > button").first();
  await rec.clickOn(picker, { dur: 0.6 });
  await sleep(350);
  const option = page.getByRole("button", { name, exact: false }).last();
  await rec.clickOn(option, { dur: 0.55 });
  await sleep(250);
}

const panel = (page) => page.locator("aside, [role=dialog], form").filter({ has: page.locator("textarea") }).first();

// --- scenes ------------------------------------------------------------------

const scenes = {
  // Dashboard -> open the AGI debate -> whole tree -> dive to the thesis -> pan a branch.
  async "s1-discover"({ page, rec, id }) {
    await page.goto(`${WEB}/`);
    await page.getByText("Public debates").waitFor();
    await sleep(1200);
    await rec.start();
    await rec.cam(null);
    rec.mark("hero");
    // The backdrop trees stay ambient here: no push-in, just the page.
    await rec.wait(2.6);
    await rec.moveTo(760, 420, 0.8);
    rec.mark("scroll");
    await rec.moveTo(800, 560, 0.5);
    await rec.wheel(560, 1.2);
    await rec.wait(0.3);
    rec.mark("cards");
    const title = page.locator("h3", { hasText: "Artificial general intelligence (AGI) poses" }).first();
    const card = title.locator("xpath=ancestor::*[.//button][1]");
    await rec.cam(card, { zoom: 1.7, pad: 60 });
    await rec.point(title, { dur: 0.9 });
    await rec.wait(0.7);
    const manage = card.getByRole("button", { name: /Manage|Open/ }).first();
    await rec.point(manage, { dur: 0.6 });
    await rec.wait(0.25);
    await rec.click();
    rec.mark("open");
    await rec.cam(null);
    await page.locator(".react-flow__node-thesis").waitFor({ timeout: 30000 });
    await rec.wait(2.2);
    rec.mark("graph");
    // Bring the thesis out from under the floating toolbar, then frame it.
    const thesis = page.locator(".react-flow__node-thesis");
    rec.mark("dive");
    await panTo(page, rec, await thesis.boundingBox(), { x: VIEW.width * 0.5, y: 330 }, 1.0);
    await rec.wait(0.2);
    await rec.cam(thesis, { zoom: 2.3, pad: 70 });
    const tb = await thesis.boundingBox();
    await rec.moveTo(tb.x + tb.width * 0.62, tb.y + tb.height + 26, 0.8);
    rec.mark("thesis");
    await rec.wait(1.8);
    await rec.cam(null);
    rec.mark("pan");
    const p0 = await emptyPanePoint(page, { x: 1100, y: 640 });
    await rec.drag([p0, { x: p0.x - 160, y: p0.y - 200 }, { x: p0.x - 360, y: p0.y - 380 }], 4.0);
    await rec.wait(1.0);
    rec.mark("end");
    await rec.wait(0.4);
  },

  // Add a For argument under the thesis, see it land, then a thumbs-down raises its weight.
  async "s2-contribute"({ page, rec, id }) {
    await gotoDebate(page, id);
    await rec.start();
    await rec.cam(null);
    rec.mark("start");
    const addFor = page.getByRole("button", { name: "Add For argument" }).first();
    await rec.cam(addFor, { zoom: 1.8, pad: 120 });
    await rec.clickOn(addFor, { dur: 1.0 });
    rec.mark("panel");
    const textarea = page.locator("textarea").first();
    await textarea.waitFor();
    await rec.wait(0.6);
    const form = page.locator("form").filter({ has: textarea }).first();
    await rec.cam(form, { zoom: 1.9, pad: 30 });
    await rec.clickOn(textarea, { dur: 0.7, dy: -20 });
    rec.mark("type");
    await rec.type(TEXT.contribute, { cps: 30 });
    rec.mark("typed");
    await rec.wait(0.5);
    const submit = form.locator("button[type=submit]");
    await rec.clickOn(submit, { dur: 0.6 });
    rec.mark("submit");
    rec.speed(3); // duplicate + side gates run before the write
    await rec.cam(null);
    const node = nodeByText(page, "A superintelligence could flood");
    await node.waitFor({ timeout: 30000 });
    rec.speed(1);
    await rec.wait(1.4); // fitView to the new node animates
    rec.mark("landed");
    await rec.cam(node, { zoom: 2.4, pad: 50 });
    await rec.wait(1.4);
    const down = node.getByRole("button", { name: "Vote Against" });
    await rec.point(down, { dur: 0.9 });
    rec.mark("vote");
    await rec.wait(0.35);
    await rec.click();
    await rec.wait(1.2);
    // Hover the weight badge to reveal the tooltip.
    const weight = node.locator('[role=group] > *:nth-child(2)');
    await rec.point(weight, { dur: 0.5 });
    rec.mark("weight");
    await rec.wait(2.6);
    rec.mark("end");
  },

  // AI drafts a reply to the argument we just added.
  async "s3-ai-generate"({ page, rec, id }) {
    await gotoDebate(page, id);
    const node = nodeByText(page, "A superintelligence could flood");
    await node.waitFor();
    // Bring it to the upper-middle without recording.
    await panTo(page, null, await node.boundingBox(), { x: VIEW.width * 0.36, y: VIEW.height * 0.38 });
    await rec.start();
    await rec.cam(null);
    rec.mark("start");
    await rec.cam(node, { zoom: 1.9, pad: 60 });
    await rec.clickOn(node.locator("p").first(), { dur: 1.0 });
    rec.mark("panel");
    const textarea = page.locator("textarea").first();
    await textarea.waitFor();
    await rec.wait(0.7);
    const form = page.locator("form").filter({ has: textarea }).first();
    await rec.cam(form, { zoom: 2.0, pad: 30 });
    const aiToggle = form.getByText("Generate with AI");
    await rec.clickOn(aiToggle, { dur: 0.8, anchor: "left" });
    rec.mark("ai-on");
    await rec.wait(0.5);
    await pickModel(page, rec, form, MODEL_GENERATE);
    rec.mark("model");
    const gen = form.getByRole("button", { name: "Generate" });
    await rec.clickOn(gen, { dur: 0.6 });
    rec.mark("generate");
    rec.speed(4);
    // Wait for the typewriter to start, then play it at speed 1.
    await page.waitForFunction(() => (document.querySelector("form textarea")?.value ?? "").length > 3, null, { timeout: 120000 });
    rec.speed(1.6);
    rec.mark("typing");
    await page.waitForFunction(() => !document.querySelector("form textarea")?.disabled, null, { timeout: 120000 });
    rec.speed(1);
    rec.mark("drafted");
    await rec.wait(1.4);
    const submit = form.locator("button[type=submit]");
    await rec.clickOn(submit, { dur: 0.6 });
    rec.mark("submit");
    rec.speed(2);
    await rec.cam(null);
    await page.locator(".react-flow__node").filter({ has: page.getByText("AI", { exact: true }) }).first().waitFor({ timeout: 60000 });
    rec.speed(1);
    await rec.wait(1.3);
    const aiNode = page.locator(".react-flow__node").filter({ has: page.getByText("AI", { exact: true }) }).first();
    rec.mark("landed");
    await rec.cam([node, aiNode], { zoom: 1.8, pad: 40 });
    await rec.wait(2.8);
    rec.mark("end");
  },

  // Lasso one branch, synthesize just that branch.
  async "s4-lasso"({ page, rec, id }) {
    await gotoDebate(page, id);
    // Frame the PRO2 subtree (the "geopolitical" branch) before recording.
    const root = nodeByText(page, TEXT.dupOriginal);
    await root.waitFor();
    await panTo(page, null, await root.boundingBox(), { x: VIEW.width * 0.42, y: VIEW.height * 0.3 });
    const subtree = await page.evaluate((rootText) => {
      // Collect the branch via edges: source -> target ids.
      const nodes = [...document.querySelectorAll(".react-flow__node")];
      const rootEl = nodes.find((n) => n.textContent.includes(rootText));
      const edges = [...document.querySelectorAll(".react-flow__edge")].map((e) => {
        const id = e.getAttribute("data-id") || e.id || "";
        return id;
      });
      return { rootId: rootEl?.getAttribute("data-id"), edges };
    }, TEXT.dupOriginal);
    const ids = await page.evaluate(({ rootId }) => {
      const edgeEls = [...document.querySelectorAll(".react-flow__edge")];
      // React Flow edge ids are "e-<source>-<target>" in our layout; fall back to aria.
      const pairs = edgeEls
        .map((e) => e.getAttribute("data-id") || "")
        .map((s) => s.match(/([0-9a-f-]{36}).*?([0-9a-f-]{36})/))
        .filter(Boolean)
        .map((m) => [m[1], m[2]]);
      const out = new Set([rootId]);
      let grew = true;
      while (grew) {
        grew = false;
        for (const [s, t] of pairs) if (out.has(s) && !out.has(t)) { out.add(t); grew = true; }
      }
      return [...out];
    }, subtree);
    console.log(`  lasso subtree: ${ids.length} nodes`);
    const boxes = [];
    for (const nid of ids) {
      const b = await page.locator(`.react-flow__node[data-id="${nid}"]`).boundingBox();
      if (b) boxes.push(b);
    }
    const poly = lassoAround(boxes);
    // Same rule as useLassoSelection: a node is picked when its centre is inside.
    const picked = await page.evaluate((polygon) => {
      const inside = (x, y) => {
        let c = false;
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
          const a = polygon[i], b = polygon[j];
          if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
        }
        return c;
      };
      return [...document.querySelectorAll(".react-flow__node:not(.react-flow__node-thesis)")]
        .filter((n) => {
          const r = n.getBoundingClientRect();
          return inside(r.x + r.width / 2, r.y + r.height / 2);
        })
        .map((n) => n.getAttribute("data-id"));
    }, poly);
    const foreign = picked.filter((p) => !ids.includes(p));
    const missed = ids.filter((p) => !picked.includes(p));
    console.log(`  lasso subtree ${ids.length}, picks ${picked.length} (foreign ${foreign.length}, missed ${missed.length})`);
    if (foreign.length || missed.length) throw new Error("lasso outline does not match the branch");
    const hull = await (async () => {
      const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
      return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    })();

    await rec.start();
    await rec.cam(null);
    rec.mark("start");
    const toggle = page.getByRole("button", { name: "Select arguments" });
    await rec.clickOn(toggle, { dur: 1.0 });
    rec.mark("lasso-on");
    await rec.wait(0.5);
    await rec.cam(hull, { zoom: 1.4, pad: 30 });
    await rec.moveTo(poly[0].x, poly[0].y, 0.9);
    await rec.wait(0.3);
    rec.mark("draw");
    await rec.drag(poly, 3.4);
    rec.mark("drawn");
    await rec.cam(null);
    const synthPanel = page.locator("[aria-label='Summary of selected context']");
    await synthPanel.waitFor({ timeout: 10000 });
    await rec.wait(1.0);
    await rec.cam(synthPanel, { zoom: 1.5, pad: 20 });
    await pickModel(page, rec, synthPanel, MODEL_SYNTH);
    const start = synthPanel.getByRole("button", { name: "Summarize selected context" });
    await rec.clickOn(start, { dur: 0.6 });
    rec.mark("synth");
    rec.speed(6);
    await synthPanel.locator("h1, h2, h3, ul, strong").first().waitFor({ timeout: 180000 });
    rec.speed(1);
    rec.mark("result");
    await rec.wait(1.2);
    // Read through the result: scroll the panel body.
    const body = synthPanel.locator("div.overflow-y-auto").first();
    const bb = await body.boundingBox().catch(() => null);
    if (bb) await rec.moveTo(bb.x + bb.width * 0.6, bb.y + bb.height * 0.45, 0.8);
    await rec.cam(synthPanel, { zoom: 1.7, pad: 10, follow: true });
    for (let i = 0; i < 4; i++) {
      await rec.wheel(260, 1.2);
      await rec.wait(0.9);
    }
    rec.mark("end");
    await rec.wait(0.5);
  },

  // Semantic duplicate -> merge adds a vote to the existing argument.
  async "s5-duplicate"({ page, rec, id }) {
    await gotoDebate(page, id);
    await rec.start();
    await rec.cam(null);
    rec.mark("start");
    const addFor = page.getByRole("button", { name: "Add For argument" }).first();
    await rec.clickOn(addFor, { dur: 0.9 });
    const textarea = page.locator("textarea").first();
    await textarea.waitFor();
    await rec.wait(0.5);
    const form = page.locator("form").filter({ has: textarea }).first();
    await rec.cam(form, { zoom: 1.9, pad: 30 });
    await rec.clickOn(textarea, { dur: 0.6, dy: -20 });
    rec.mark("type");
    await rec.type(TEXT.duplicate, { cps: 32 });
    await rec.wait(0.4);
    await rec.clickOn(form.locator("button[type=submit]"), { dur: 0.6 });
    rec.mark("submit");
    rec.speed(3);
    const dialog = page.locator("[aria-labelledby='merge-dialog-title']");
    await dialog.waitFor({ timeout: 30000 });
    rec.speed(1);
    await rec.wait(0.4);
    rec.mark("dialog");
    await rec.cam(dialog, { zoom: 2.2, pad: 20 });
    await rec.wait(1.2);
    const cards = dialog.locator("p");
    await rec.point(dialog.getByText("Existing argument"), { dur: 0.8 });
    await rec.wait(0.9);
    await rec.point(dialog.getByText("Your argument"), { dur: 0.7 });
    await rec.wait(0.9);
    const merge = dialog.getByRole("button", { name: "Merge (add vote)" });
    await rec.clickOn(merge, { dur: 0.7 });
    rec.mark("merged");
    await rec.cam(null);
    await rec.wait(1.0);
    // Show the existing node with its new vote.
    const orig = nodeByText(page, TEXT.dupOriginal);
    await panTo(page, rec, await orig.boundingBox(), { x: VIEW.width * 0.45, y: VIEW.height * 0.5 }, 1.1);
    await rec.wait(0.3);
    rec.mark("orig");
    await rec.cam(orig, { zoom: 2.6, pad: 40 });
    await rec.point(orig.getByRole("button", { name: /Vote For|Undo For vote/ }), { dur: 0.8 });
    await rec.wait(2.4);
    rec.mark("end");
  },

  // Content contradicts the chosen side -> AI flags it -> one click files it right.
  async "s6-sidecheck"({ page, rec, id }) {
    await gotoDebate(page, id);
    await rec.start();
    await rec.cam(null);
    rec.mark("start");
    const addFor = page.getByRole("button", { name: "Add For argument" }).first();
    await rec.clickOn(addFor, { dur: 0.9 });
    const textarea = page.locator("textarea").first();
    await textarea.waitFor();
    await rec.wait(0.5);
    const form = page.locator("form").filter({ has: textarea }).first();
    await rec.cam(form, { zoom: 1.9, pad: 30 });
    // Linger on "For" being selected.
    await rec.point(form.getByText("For", { exact: true }).first(), { dur: 0.7 });
    await rec.wait(0.5);
    await rec.clickOn(textarea, { dur: 0.6, dy: -20 });
    rec.mark("type");
    await rec.type(TEXT.wrongSide, { cps: 34 });
    await rec.wait(0.4);
    await rec.clickOn(form.locator("button[type=submit]"), { dur: 0.6 });
    rec.mark("submit");
    rec.speed(3);
    const dialog = page.locator("[aria-labelledby='side-mismatch-dialog-title']");
    await dialog.waitFor({ timeout: 60000 });
    rec.speed(1);
    await rec.wait(0.4);
    rec.mark("dialog");
    await rec.cam(dialog, { zoom: 2.2, pad: 20 });
    await rec.wait(1.6);
    const sw = dialog.getByRole("button", { name: "Switch to Against and add" });
    await rec.clickOn(sw, { dur: 0.8 });
    rec.mark("switched");
    rec.speed(2);
    await rec.cam(null);
    const node = nodeByText(page, "Fears of an AGI apocalypse");
    await node.waitFor({ timeout: 30000 });
    rec.speed(1);
    await rec.wait(1.3);
    rec.mark("landed");
    await rec.cam(node, { zoom: 2.3, pad: 50 });
    await rec.wait(2.8);
    rec.mark("end");
  },

  // Dark mode, then a slow pull-back over the whole tree.
  async "s7-dark"({ page, rec, id }) {
    await gotoDebate(page, id);
    await rec.start();
    await rec.cam(null);
    rec.mark("start");
    const toggle = page.getByRole("button", { name: "Toggle theme" });
    await rec.cam(toggle, { zoom: 2.0, pad: 160 });
    await rec.clickOn(toggle, { dur: 1.0 });
    rec.mark("dark");
    await rec.wait(0.6);
    await rec.cam(null);
    await rec.wait(0.8);
    await rec.moveTo(VIEW.width * 0.55, VIEW.height * 0.62, 0.8);
    rec.mark("pullback");
    await rec.wheel(700, 3.0);
    await rec.wait(1.4);
    // Back to the dashboard: the dark hero with its growing trees closes the film.
    await rec.clickOn(page.getByRole("link", { name: /Discover/ }).or(page.getByRole("button", { name: /Discover/ })).first(), { dur: 1.0 });
    rec.mark("home");
    await page.getByText("Public debates").waitFor();
    await rec.moveTo(VIEW.width * 0.3, VIEW.height * 0.9, 0.9);
    await rec.cam({ x: VIEW.width * 0.5, y: 70, width: VIEW.width * 0.5, height: 420 }, { zoom: 1.5, pad: 0, ease: "slow" });
    await rec.wait(7.0);
    rec.mark("end");
    await rec.wait(0.3);
  },
};

// --- main --------------------------------------------------------------------

const args = process.argv.slice(2);
const id = await debateId();
if (args.includes("--reset")) {
  await reset(id);
  process.exit(0);
}
const wanted = args.filter((a) => !a.startsWith("--"));
const order = wanted.length ? wanted : Object.keys(scenes);
if (!wanted.length) await reset(id);

const token = await login(OWNER.email, OWNER.password);
for (const name of order) {
  const scene = scenes[name];
  if (!scene) throw new Error(`unknown scene ${name}; have: ${Object.keys(scenes).join(", ")}`);
  console.log(`● ${name}`);
  const { browser, page } = await openBrowser({ token });
  const rec = new Recorder(page, name);
  try {
    await scene({ page, rec, id });
    await rec.stop();
  } catch (e) {
    await page.screenshot({ path: path.join(REPO, "video", "out", `fail-${name}.png`) }).catch(() => {});
    throw e;
  } finally {
    await browser.close();
  }
}
