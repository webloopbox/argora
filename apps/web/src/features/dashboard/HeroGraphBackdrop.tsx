import { useEffect, useRef } from "react";
import { useTheme } from "../../app-config/theme-context";

// Decorative backdrop for the dashboard hero: small argument trees grow in
// the empty space beside the headline, edge by edge, with the same elbow
// connectors the real graph uses. Now and then a pulse runs from a thesis down
// one branch, then the tree fades and another grows elsewhere.
//
// It is deliberately monochrome. Green and red mean For / Against everywhere
// in the product, so a decoration must not borrow them; the only colour is the
// blue of the thesis node, as in the logo.
//
// Canvas, not DOM: a few hundred line segments redrawn per frame is cheap on a
// canvas and would be layout churn as elements. The loop stops when the hero
// is off screen or the tab is hidden, and reduced-motion users get one still,
// fully grown frame.

interface TreeNode {
  x: number; // centre, relative to the tree origin
  y: number;
  depth: number;
  parent: number; // index, -1 for the root
  appearAt: number; // seconds after the tree is born
}

interface Tree {
  ox: number;
  oy: number;
  scale: number;
  alpha: number; // depth cue: smaller trees read as farther away and fainter
  born: number;
  life: number; // total lifetime in seconds
  nodes: TreeNode[];
  pulseAt: number[]; // birth-relative start times of pulses
  pulsePath: number[][]; // node indices root -> leaf, one per pulse
  bounds: { w: number; h: number };
}

const NODE_W = 34;
const NODE_H = 15;
const LEVEL_GAP = 50;
const SIBLING_GAP = 12;
const EDGE_TIME = 0.7;
const FADE_IN = 0.45;
const FADE_OUT = 2.6;

interface Palette {
  line: string;
  nodeStroke: string;
  nodeFill: string;
  thesis: string;
  pulse: string;
}

const PALETTES: Record<"light" | "dark", Palette> = {
  light: {
    line: "rgba(113, 113, 122, 0.30)", // zinc-500
    nodeStroke: "rgba(113, 113, 122, 0.38)",
    nodeFill: "rgba(255, 255, 255, 0.85)",
    thesis: "rgba(37, 99, 235, 0.32)", // blue-600
    pulse: "rgba(37, 99, 235, 0.75)",
  },
  dark: {
    line: "rgba(161, 161, 170, 0.20)", // zinc-400
    nodeStroke: "rgba(161, 161, 170, 0.28)",
    nodeFill: "rgba(24, 24, 27, 0.85)", // zinc-900
    thesis: "rgba(96, 165, 250, 0.30)", // blue-400
    pulse: "rgba(96, 165, 250, 0.85)",
  },
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

function buildTree(now: number): Omit<Tree, "ox" | "oy"> {
  // Random branching, shallow and readable: 1-3 children, depth up to 3.
  type Raw = { depth: number; parent: number; children: number[] };
  const raw: Raw[] = [{ depth: 0, parent: -1, children: [] }];
  const maxDepth = Math.random() < 0.5 ? 3 : 2;
  for (let i = 0; i < raw.length; i++) {
    const n = raw[i]!;
    if (n.depth >= maxDepth) continue;
    const k = n.depth === 0 ? (Math.random() < 0.6 ? 2 : 3) : Math.floor(rand(0, 3.2));
    for (let c = 0; c < k; c++) {
      raw.push({ depth: n.depth + 1, parent: i, children: [] });
      n.children.push(raw.length - 1);
    }
  }

  // Tidy layout: leaves get consecutive slots, parents centre over children.
  const xs = new Array<number>(raw.length).fill(0);
  let slot = 0;
  const place = (i: number): number => {
    const n = raw[i]!;
    if (n.children.length === 0) {
      xs[i] = slot++ * (NODE_W + SIBLING_GAP);
      return xs[i]!;
    }
    const cx = n.children.map(place);
    xs[i] = (Math.min(...cx) + Math.max(...cx)) / 2;
    return xs[i]!;
  };
  place(0);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const width = maxX - minX + NODE_W;
  const depth = Math.max(...raw.map((n) => n.depth));

  const nodes: TreeNode[] = raw.map((n, i) => ({
    x: xs[i]! - (minX + maxX) / 2,
    y: n.depth * LEVEL_GAP,
    depth: n.depth,
    parent: n.parent,
    appearAt: 0,
  }));
  // A child appears once the edge from its parent has finished drawing.
  for (let i = 1; i < nodes.length; i++) {
    const p = nodes[nodes[i]!.parent]!;
    nodes[i]!.appearAt = p.appearAt + 0.25 + rand(0, 0.5) + EDGE_TIME;
  }
  const grown = Math.max(...nodes.map((n) => n.appearAt)) + FADE_IN;

  // Pulses: random root -> leaf walks after the tree has grown.
  const pulseAt: number[] = [];
  const pulsePath: number[][] = [];
  const hold = rand(9, 14);
  for (let t = grown + rand(0.6, 1.8); t < grown + hold - 2; t += rand(3.2, 5.5)) {
    const path = [0];
    for (;;) {
      const kids = raw[path[path.length - 1]!]!.children;
      if (!kids.length) break;
      path.push(kids[Math.floor(Math.random() * kids.length)]!);
    }
    if (path.length > 1) {
      pulseAt.push(t);
      pulsePath.push(path);
    }
  }

  // Depth: far (small, faint, slow) to near (larger, clearer).
  const depthCue = Math.random();
  const scale = 0.62 + depthCue * 0.5;
  return {
    scale,
    alpha: 0.45 + depthCue * 0.55,
    born: now,
    life: grown + hold + FADE_OUT,
    nodes,
    pulseAt,
    pulsePath,
    bounds: { w: width * scale, h: (depth * LEVEL_GAP + NODE_H) * scale },
  };
}

/** Elbow connector from the parent's bottom to the child's top. */
function edgePoints(p: TreeNode, c: TreeNode): [number, number][] {
  const y0 = p.y + NODE_H / 2;
  const y1 = c.y - NODE_H / 2;
  const mid = (y0 + y1) / 2;
  return [
    [p.x, y0],
    [p.x, mid],
    [c.x, mid],
    [c.x, y1],
  ];
}

function polyLength(pts: [number, number][]) {
  let l = 0;
  for (let i = 1; i < pts.length; i++)
    l += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  return l;
}

/** Point at distance d along a polyline, plus whether d reached the end. */
function pointAt(pts: [number, number][], d: number): [number, number] {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d <= seg) {
      const k = seg ? d / seg : 0;
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    }
    d -= seg;
  }
  return pts[pts.length - 1]!;
}

function strokePartial(ctx: CanvasRenderingContext2D, pts: [number, number][], d: number) {
  ctx.beginPath();
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d >= seg) {
      ctx.lineTo(b[0], b[1]);
      d -= seg;
    } else {
      const k = seg ? d / seg : 0;
      ctx.lineTo(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k);
      break;
    }
  }
  ctx.stroke();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTree(ctx: CanvasRenderingContext2D, tree: Tree, now: number, pal: Palette) {
  const t = now - tree.born;
  const fade = Math.min(1, Math.max(0, (tree.life - t) / FADE_OUT));
  if (fade <= 0) return;

  ctx.save();
  // Slow upward drift over the tree's life keeps the scene from feeling static.
  // Slower drift for farther trees gives a little parallax.
  ctx.translate(tree.ox, tree.oy - t * 1.6 * tree.scale);
  ctx.scale(tree.scale, tree.scale);
  const base = fade * tree.alpha;
  ctx.globalAlpha = base;
  ctx.lineWidth = 1.1 / tree.scale;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Edges first, so nodes sit on top of their connectors.
  ctx.strokeStyle = pal.line;
  for (let i = 1; i < tree.nodes.length; i++) {
    const c = tree.nodes[i]!;
    const p = tree.nodes[c.parent]!;
    const start = c.appearAt - EDGE_TIME;
    if (t < start) continue;
    const pts = edgePoints(p, c);
    const k = easeOut(Math.min(1, (t - start) / EDGE_TIME));
    strokePartial(ctx, pts, polyLength(pts) * k);
  }

  for (let i = 0; i < tree.nodes.length; i++) {
    const n = tree.nodes[i]!;
    if (t < n.appearAt) continue;
    const k = easeOut(Math.min(1, (t - n.appearAt) / FADE_IN));
    const w = NODE_W * (0.7 + 0.3 * k);
    const h = NODE_H * (0.7 + 0.3 * k);
    ctx.globalAlpha = base * k;
    roundRect(ctx, n.x - w / 2, n.y - h / 2, w, h, 4);
    ctx.fillStyle = pal.nodeFill;
    ctx.fill();
    if (n.depth === 0) {
      ctx.fillStyle = pal.thesis;
      ctx.fill();
    } else {
      ctx.strokeStyle = pal.nodeStroke;
      ctx.stroke();
      // Two faint "text lines" inside the tile.
      ctx.fillStyle = pal.nodeStroke;
      ctx.fillRect(n.x - w / 2 + 5, n.y - 2.5, w * 0.55, 1.4);
      ctx.fillRect(n.x - w / 2 + 5, n.y + 1.5, w * 0.35, 1.4);
    }
  }

  // Pulses travelling root -> leaf.
  ctx.globalAlpha = base;
  for (let p = 0; p < tree.pulseAt.length; p++) {
    const path = tree.pulsePath[p]!;
    const local = t - tree.pulseAt[p]!;
    const perEdge = 0.55;
    const total = perEdge * (path.length - 1);
    if (local < 0 || local > total + 0.3) continue;
    const e = Math.min(path.length - 2, Math.floor(local / perEdge));
    const pts = edgePoints(tree.nodes[path[e]!]!, tree.nodes[path[e + 1]!]!);
    const k = Math.min(1, (local - e * perEdge) / perEdge);
    const [x, y] = pointAt(pts, polyLength(pts) * k);
    const tail = local > total ? 1 - (local - total) / 0.3 : 1;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 9);
    g.addColorStop(0, pal.pulse);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = base * tail;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function HeroGraphBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();
  const themeRef = useRef(theme);
  const redrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    themeRef.current = theme;
    // Under reduced motion nothing animates, so repaint the still frame.
    redrawRef.current?.();
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let trees: Tree[] = [];
    let raf = 0;
    let visible = true;
    let lastSpawn = 0;
    // Monotonic seconds that only advance while the loop runs, so a paused
    // backdrop resumes mid-growth instead of jumping to the end.
    let clock = 0;
    let lastFrame = 0;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = r.width;
      height = r.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const targetCount = () => (width < 640 ? 2 : width < 1100 ? 4 : 6);

    // Place a tree where it overlaps neither the others nor (on wide screens)
    // the headline column on the left.
    const spawn = (now: number, ageOffset = 0) => {
      const base = buildTree(now - ageOffset);
      const leftEdge = width < 900 ? 0.05 : 0.6;
      for (let attempt = 0; attempt < 24; attempt++) {
        const ox = rand(width * leftEdge + base.bounds.w / 2, width - base.bounds.w / 2 - 12);
        const oy = rand(24, Math.max(30, height - base.bounds.h - 30));
        const box = { x0: ox - base.bounds.w / 2 - 16, x1: ox + base.bounds.w / 2 + 16, y0: oy - 16, y1: oy + base.bounds.h + 16 };
        const clash = trees.some((tr) => {
          const o = { x0: tr.ox - tr.bounds.w / 2, x1: tr.ox + tr.bounds.w / 2, y0: tr.oy, y1: tr.oy + tr.bounds.h };
          return box.x0 < o.x1 && box.x1 > o.x0 && box.y0 < o.y1 && box.y1 > o.y0;
        });
        if (!clash) {
          trees.push({ ...base, ox, oy });
          return;
        }
      }
    };

    const frame = (ts: number) => {
      raf = 0;
      const dt = lastFrame ? Math.min(0.1, (ts - lastFrame) / 1000) : 0;
      lastFrame = ts;
      clock += dt;
      const pal = PALETTES[themeRef.current];
      ctx.clearRect(0, 0, width, height);
      trees = trees.filter((tr) => clock - tr.born < tr.life);
      if (!reduced && trees.length < targetCount() && clock - lastSpawn > 1.6) {
        spawn(clock);
        lastSpawn = clock;
      }
      for (const tr of trees) drawTree(ctx, tr, clock, pal);
      if (visible && !reduced) raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (raf || reduced) return;
      lastFrame = 0;
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    resize();
    // Seed the scene already in motion: trees at staggered ages.
    for (let i = 0; i < targetCount(); i++) spawn(clock, reduced ? 30 : i * 3.5);
    if (reduced) {
      // One still frame with every tree fully grown and fully opaque.
      for (const tr of trees) {
        tr.life = 1e9;
        tr.born = clock - 30;
      }
      frame(0);
      redrawRef.current = () => frame(0);
    } else {
      start();
    }

    const ro = new ResizeObserver(() => {
      resize();
      if (reduced) frame(0);
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting && !document.hidden;
      if (visible) start();
      else stop();
    });
    io.observe(canvas);
    const onVis = () => {
      visible = !document.hidden;
      if (visible) start();
      else stop();
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      stop();
      redrawRef.current = null;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full [mask-image:linear-gradient(to_bottom,black_70%,transparent)] md:[mask-image:linear-gradient(to_right,transparent_48%,black_72%),linear-gradient(to_bottom,black_75%,transparent)] md:[mask-composite:intersect]"
    />
  );
}
