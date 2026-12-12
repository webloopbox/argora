#!/usr/bin/env python3
"""Generate the README diagrams in docs/assets/*.svg.

    python3 docs/assets/build-diagrams.py

One shared style for every diagram, matched to the app: zinc neutrals, blue
for the thesis and for the system's own flow, green and red only where they
mean For and Against. Each SVG carries a prefers-color-scheme block, so the
same file follows GitHub's light or dark theme.
"""

from html import escape
from pathlib import Path

OUT = Path(__file__).resolve().parent
W = 1240

STYLE = """
<style>
  text { font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; }
  .bg { fill: #fafafa; }
  .card { fill: #ffffff; stroke: #e4e4e7; }
  .sunk { fill: #f4f4f5; stroke: #e4e4e7; }
  .t1 { fill: #18181b; } .t2 { fill: #52525b; } .t3 { fill: #71717a; }
  .ln { stroke: #a1a1aa; fill: none; } .lnf { fill: #a1a1aa; }
  .bl { fill: #2563eb; } .sbl { stroke: #2563eb; fill: none; }
  .pro { fill: #15803d; } .spro { stroke: #16a34a; fill: none; } .fpro { fill: #16a34a; }
  .ag { fill: #b91c1c; } .sag { stroke: #dc2626; fill: none; } .fag { fill: #dc2626; }
  .tbl { fill: #eff6ff; stroke: #bfdbfe; } .tpro { fill: #f0fdf4; stroke: #bbf7d0; } .tag { fill: #fef2f2; stroke: #fecaca; }
  .bar { fill: #e4e4e7; } .ink { fill: #18181b; } .sink { stroke: #18181b; fill: none; }
  .zone { fill: #dbeafe; }
  @media (prefers-color-scheme: dark) {
    .bg { fill: #18181b; }
    .card { fill: #202024; stroke: #34343b; }
    .sunk { fill: #27272a; stroke: #34343b; }
    .t1 { fill: #fafafa; } .t2 { fill: #b4b4bc; } .t3 { fill: #8b8b95; }
    .ln { stroke: #6b6b74; } .lnf { fill: #6b6b74; }
    .bl { fill: #60a5fa; } .sbl { stroke: #60a5fa; }
    .pro { fill: #4ade80; } .spro { stroke: #4ade80; } .fpro { fill: #4ade80; }
    .ag { fill: #f87171; } .sag { stroke: #f87171; } .fag { fill: #f87171; }
    .tbl { fill: rgba(59,130,246,0.12); stroke: rgba(96,165,250,0.45); }
    .tpro { fill: rgba(34,197,94,0.10); stroke: rgba(74,222,128,0.40); }
    .tag { fill: rgba(239,68,68,0.10); stroke: rgba(248,113,113,0.40); }
    .bar { fill: #3f3f46; } .ink { fill: #fafafa; } .sink { stroke: #fafafa; }
    .zone { fill: rgba(59,130,246,0.28); }
  }
</style>
<defs>
  <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
    <path d="M0 0 L10 5 L0 10 z" class="lnf"/>
  </marker>
  <marker id="arrb" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
    <path d="M0 0 L10 5 L0 10 z" class="bl"/>
  </marker>
</defs>
"""


def svg(name, h, label, body):
    doc = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {h}" width="{W}" height="{h}" '
        f'role="img" aria-label="{escape(label)}">\n{STYLE}\n'
        f'<rect class="bg" x="0" y="0" width="{W}" height="{h}" rx="16"/>\n{body}\n</svg>\n'
    )
    (OUT / f"{name}.svg").write_text(doc)


def t(x, y, s, cls="t1", size=15, weight=400, anchor="start", mono=False):
    c = f"{cls} mono" if mono else cls
    return (
        f'<text x="{x}" y="{y}" class="{c}" font-size="{size}" font-weight="{weight}" '
        f'text-anchor="{anchor}">{escape(s)}</text>'
    )


def lines(x, y, rows, cls="t2", size=15, lh=22, **kw):
    return "\n".join(t(x, y + i * lh, r, cls, size, **kw) for i, r in enumerate(rows))


def rect(x, y, w, h, cls="card", r=12):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" class="{cls}" stroke-width="1"/>'


def path(d, cls="ln", width=1.5, marker="arr", dash=None):
    m = f' marker-end="url(#{marker})"' if marker else ""
    da = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<path d="{d}" class="{cls}" stroke-width="{width}"{m}{da} fill="none"/>'


def header(title, sub):
    return t(56, 66, title, "t1", 28, 600) + "\n" + t(56, 96, sub, "t2", 16)


def tile(x, y, kind, w=150, h=58):
    """A mini argument tile as in the app: tinted card, side tag, two text bars."""
    tint = {"thesis": "tbl", "pro": "tpro", "ag": "tag"}[kind]
    tagc = {"thesis": "bl", "pro": "fpro", "ag": "fag"}[kind]
    return "\n".join(
        [
            rect(x, y, w, h, tint, 10),
            f'<rect x="{x + 12}" y="{y + 11}" width="30" height="8" rx="4" class="{tagc}" opacity="0.85"/>',
            f'<rect x="{x + 12}" y="{y + 27}" width="{w - 30}" height="6" rx="3" class="bar"/>',
            f'<rect x="{x + 12}" y="{y + 39}" width="{w - 62}" height="6" rx="3" class="bar"/>',
        ]
    )


def elbow(x1, y1, x2, y2, kind, width=2):
    mid = (y1 + y2) / 2
    cls = {"pro": "spro", "ag": "sag"}[kind]
    return path(f"M{x1} {y1} V{mid} H{x2} V{y2}", cls, width, marker=None)


def glyph(cx, cy, size):
    """The Argora mark: blue thesis, green and red arguments (ArgoraMark.tsx)."""
    k = size / 100
    X = lambda v: cx + (v - 50) * k  # noqa: E731
    Y = lambda v: cy + (v - 50) * k  # noqa: E731
    return "\n".join(
        [
            f'<line x1="{X(50)}" y1="{Y(22)}" x2="{X(24)}" y2="{Y(78)}" class="spro" stroke-width="{8 * k}" stroke-linecap="round"/>',
            f'<line x1="{X(50)}" y1="{Y(22)}" x2="{X(76)}" y2="{Y(78)}" class="sag" stroke-width="{8 * k}" stroke-linecap="round"/>',
            f'<circle cx="{X(50)}" cy="{Y(20)}" r="{14 * k}" class="bl"/>',
            f'<circle cx="{X(24)}" cy="{Y(78)}" r="{12 * k}" class="fpro"/>',
            f'<circle cx="{X(76)}" cy="{Y(78)}" r="{12 * k}" class="fag"/>',
        ]
    )


# --- hero ---------------------------------------------------------------------------------


def hero():
    b = [glyph(118, 146, 92), t(186, 172, "Argora", "t1", 68, 700)]
    b.append(t(60, 240, "Online debate rebuilt on argumentation trees, not outrage.", "t2", 22))
    # The tree: a thesis, a For and an Against reply, and their replies.
    dx = 40
    th = (855 + dx, 44)
    pro, ag = (705 + dx, 146), (1005 + dx, 146)
    kids = [((625 + dx, 248), "ag", pro), ((785 + dx, 248), "pro", pro), ((1005 + dx, 248), "pro", ag)]
    b.append(elbow(th[0] + 75, th[1] + 58, pro[0] + 75, pro[1], "pro"))
    b.append(elbow(th[0] + 75, th[1] + 58, ag[0] + 75, ag[1], "ag"))
    for (x, y), kind, parent in kids:
        b.append(elbow(parent[0] + 75, parent[1] + 58, x + 75, y, kind))
    b += [tile(*th, "thesis"), tile(*pro, "pro"), tile(*ag, "ag")]
    b += [tile(x, y, kind) for (x, y), kind, _ in kids]
    svg("hero", 340, "Argora, an interactive AI-assisted debate platform built on argumentation trees", "\n".join(b))


# --- cosine similarity ---------------------------------------------------------------------


def cosine():
    b = [header("Cosine similarity over argument embeddings", "A new argument is compared with stored arguments on the same side of the same debate.")]
    # Vector plot.
    ox, oy = 150, 430
    b.append(path(f"M{ox} {oy} H{ox + 370}", "ln", 1.2, marker="arr"))
    b.append(path(f"M{ox} {oy} V{oy - 290}", "ln", 1.2, marker="arr"))
    b.append(f'<path d="M{ox + 300} {oy} A300 300 0 0 0 {ox} {oy - 300}" class="ln" stroke-width="1" stroke-dasharray="3 5" fill="none"/>')
    b.append(path(f"M{ox} {oy} L{ox + 170} {oy - 205}", "sbl", 2.5, marker="arrb"))  # B, stored
    b.append(path(f"M{ox} {oy} L{ox + 228} {oy - 112}", "sink", 2.5, marker=None))  # A, new
    b.append(f'<path d="M{ox + 228} {oy - 112} l-12 -1 l5 10 z" class="ink"/>')
    b.append(path(f"M{ox} {oy} L{ox - 40} {oy - 230}", "ln", 1.8, marker="arr", dash="5 5"))  # C
    b.append(f'<path d="M{ox + 78} {oy - 38} A87 87 0 0 0 {ox + 57} {oy - 68}" class="ln" stroke-width="1.5" fill="none"/>')
    b.append(t(ox + 104, oy - 84, "θ = 19°", "t2", 15))
    b.append(t(ox + 180, oy - 214, "B  stored argument", "bl", 15, 600))
    b.append(t(ox + 238, oy - 112, "A  new argument", "t1", 15, 600))
    b.append(t(ox - 10, oy - 236, "C  unrelated", "t3", 15, 600, "end"))
    b.append(t(ox + 372, oy + 22, "dimension i", "t3", 13, anchor="end"))
    b.append(t(ox - 12, oy - 282, "dimension j", "t3", 13, anchor="end"))
    b.append(lines(56, 480, ["384 dimensions, drawn in two. Only the angle between", "the vectors counts, not how long they are."], "t3", 14, 20))

    # Formula.
    fx = 600
    b.append(rect(fx, 128, 584, 112))
    b.append(t(fx + 24, 172, "cos θ = (A · B) / (‖A‖ ‖B‖)", "t1", 20, mono=True))
    b.append(t(fx + 24, 210, "sim(A, B) = 0.94", "bl", 15, mono=True))
    b.append(t(fx + 220, 210, "sim(A, C) = 0.23", "t3", 15, mono=True))

    # Decision scale: a plain 0..1 axis with the threshold marked.
    x0, x1, y = fx + 24, fx + 560, 330
    sx = lambda v: x0 + v * (x1 - x0)  # noqa: E731
    thr = 0.91
    b.append(t(fx, 278, "Where each pair lands", "t1", 16, 600))
    b.append(f'<rect x="{x0}" y="{y - 6}" width="{x1 - x0}" height="12" rx="6" class="bar"/>')
    b.append(f'<rect x="{sx(thr)}" y="{y - 6}" width="{x1 - sx(thr)}" height="12" rx="6" class="zone"/>')
    for v in (0, 0.25, 0.5, 0.75, 1):
        b.append(f'<line x1="{sx(v)}" y1="{y + 10}" x2="{sx(v)}" y2="{y + 16}" class="ln" stroke-width="1"/>')
        b.append(t(sx(v), y + 34, f"{v:.2f}".rstrip("0").rstrip(".") if v not in (0, 1) else f"{v:.0f}", "t3", 13, anchor="middle"))
    b.append(f'<line x1="{sx(thr)}" y1="{y - 34}" x2="{sx(thr)}" y2="{y + 16}" class="sbl" stroke-width="2"/>')
    b.append(t(sx(thr) - 8, y - 18, "threshold 0.91", "bl", 14, 600, "end"))
    b.append(f'<circle cx="{sx(0.23)}" cy="{y}" r="6" class="t3"/>')
    b.append(t(sx(0.23), y - 18, "C 0.23", "t3", 14, 600, "middle"))
    b.append(f'<circle cx="{sx(0.94)}" cy="{y}" r="7" class="ink"/>')
    b.append(t(sx(0.94) + 2, y - 18, "A 0.94", "t1", 14, 600, "start"))
    b.append(t(fx, y + 62, "0.91 is calibrated for the local multilingual-e5-small model. Gemini embeddings use 0.80.", "t3", 13))

    # Outcomes.
    b.append(rect(fx, 420, 284, 96))
    b.append(t(fx + 20, 450, "Below the threshold", "t1", 16, 600))
    b.append(lines(fx + 20, 476, ["Saved as a new node: the graph", "gains a genuinely new claim."], "t2", 14, 20))
    b.append(rect(fx + 300, 420, 284, 96, "tbl"))
    b.append(t(fx + 320, 450, "At or above it", "t1", 16, 600))
    b.append(lines(fx + 320, 476, ["The author votes for the existing", "argument or publishes a nuance."], "t2", 14, 20))
    svg("cosine-similarity", 550, "Cosine similarity between two argument embeddings and the duplicate threshold that separates a restatement from a distinct claim", "\n".join(b))


# --- duplicate pipeline ---------------------------------------------------------------------


def pipeline():
    b = [header("No argument reaches the graph twice", "A mandatory gate runs before every insert. Nothing is decided for the author.")]
    steps = [
        ("The author submits", ["POST /ai/arguments/", "check-duplicate"], True),
        ("Text becomes a vector", ["384 floats, multilingual. If the", "vendor fails, the argument passes."], False),
        ("Candidates, in SQL", ["Same debate, same side,", "the parent excluded."], False),
        ("Closest match", ["The best score is compared with", "the provider's own threshold."], False),
    ]
    x, y, w, h, gap = 56, 136, 260, 118, 22
    for i, (head, body, code) in enumerate(steps):
        bx = x + i * (w + gap)
        b.append(rect(bx, y, w, h))
        b.append(t(bx + 20, y + 36, head, "t1", 17, 600))
        b.append(lines(bx + 20, y + 66, body, "t2", 14, 20, mono=code) if code else lines(bx + 20, y + 66, body, "t2", 14, 20))
        if i < len(steps) - 1:
            b.append(path(f"M{bx + w + 3} {y + h / 2} H{bx + w + gap - 3}", "ln", 1.5))
    # Branch from the last step.
    lx = x + 3 * (w + gap) + w / 2
    b.append(path(f"M{lx} {y + h} V{y + h + 40} H{x + 200} V{y + h + 78}", "ln", 1.5))
    b.append(path(f"M{lx} {y + h} V{y + h + 78}", "sbl", 1.8, marker="arrb"))
    b.append(t(x + 214, y + h + 32, "below the threshold", "t3", 14))
    b.append(t(lx + 12, y + h + 32, "at or above", "bl", 14, 600))
    oy = y + h + 82
    b.append(rect(x + 40, oy, 330, 104))
    b.append(t(x + 60, oy + 36, "Saved", "t1", 17, 600))
    b.append(lines(x + 60, oy + 64, ["Stored as a new argument. Its embedding", "is computed after the response."], "t2", 14, 20))
    b.append(rect(W - 56 - 480, oy, 480, 104, "tbl"))
    b.append(t(W - 56 - 460, oy + 36, "The author decides, in a dialog", "t1", 17, 600))
    b.append(lines(W - 56 - 460, oy + 64, ["Merge: a vote on the existing argument raises its weight.", "Nuance: publish it, because it adds something new."], "t2", 14, 20))
    svg("duplicate-pipeline", 470, "Duplicate detection pipeline: submit, embed, narrow candidates, compare, human gate", "\n".join(b))


# --- lasso synthesis ------------------------------------------------------------------------


def lasso():
    b = [header("Draw a region, summarise exactly that region", "The lasso picks arguments on the canvas, and the model sees only those.")]
    y0, h = 132, 330
    # Canvas.
    b.append(rect(56, y0, 400, h))
    b.append(t(76, y0 + 32, "Canvas", "t1", 16, 600))
    w, hh = 100, 40
    th, p1, a1 = (223, y0 + 56), (131, y0 + 130), (316, y0 + 130)
    p1a, p1b, a1a = (76, y0 + 204), (186, y0 + 204), (316, y0 + 204)

    def tl(p, kind, bar=True):
        x, y = p
        tint = {"thesis": "tbl", "pro": "tpro", "ag": "tag"}[kind]
        out = rect(x, y, w, hh, tint, 9)
        if bar:
            out += f'<rect x="{x + 12}" y="{y + 17}" width="{w - 30}" height="6" rx="3" class="bar"/>'
        return out

    for p, q, kind in [(p1, th, "pro"), (a1, th, "ag"), (p1a, p1, "ag"), (p1b, p1, "pro"), (a1a, a1, "pro")]:
        b.append(elbow(q[0] + w / 2, q[1] + hh, p[0] + w / 2, p[1], kind, 1.8))
    b.append(tl(th, "thesis", bar=False))
    b += [tl(p1, "pro"), tl(a1, "ag"), tl(p1a, "ag"), tl(p1b, "pro"), tl(a1a, "pro")]
    b.append(t(th[0] + w / 2, th[1] + 25, "thesis", "bl", 13, 600, "middle"))
    # A loose, hand-drawn loop around the left branch only.
    top, bot = y0 + 114, y0 + 262
    b.append(
        f'<path d="M96 {top} C150 {top - 10} 250 {top - 6} 286 {top + 8} C306 {top + 30} 304 {top + 70} 300 {bot - 40} '
        f'C298 {bot - 6} 250 {bot + 4} 170 {bot} C100 {bot + 2} 62 {bot - 8} 62 {bot - 52} C60 {top + 40} 66 {top + 6} 96 {top} Z" '
        f'class="sbl" stroke-width="2" stroke-dasharray="7 6" fill="none"/>'
    )
    b.append(lines(76, y0 + 294, ["A node is selected when its centre", "falls inside the drawn loop."], "t3", 13, 18))

    # API.
    b.append(path(f"M466 {y0 + h / 2} H514", "ln", 1.5))
    b.append(rect(520, y0, 330, h))
    b.append(t(540, y0 + 32, "API", "t1", 16, 600))
    b.append(t(540, y0 + 64, "POST /ai/synthesize", "t1", 14, mono=True))
    b.append(t(540, y0 + 86, "{ debateId, argumentIds, modelId }", "t3", 13, mono=True))
    b.append(lines(540, y0 + 124, ["Keeps only ids that belong to the", "debate. Each entry carries author,", "votes, weight, sentiment, parent", "text and stance toward the thesis."], "t2", 14, 21))
    b.append(rect(540, y0 + 230, 290, 80, "sunk", 10))
    b.append(t(556, y0 + 258, "One path", "t1", 14, 600))
    b.append(lines(556, y0 + 282, ["Summarising the whole debate sends", "every id to the same endpoint."], "t2", 13, 18))

    # Model.
    b.append(path(f"M860 {y0 + h / 2} H908", "ln", 1.5))
    b.append(rect(914, y0, 270, h))
    b.append(t(934, y0 + 32, "Model chosen by the user", "t1", 16, 600))
    b.append(lines(934, y0 + 60, ["Markdown, in the debate's", "own language."], "t2", 14, 20))
    b.append(rect(934, y0 + 108, 230, 202, "sunk", 10))
    yy = y0 + 138
    for head, n in (("What's at stake", 2), ("Arguments for", 2), ("Arguments against", 1), ("Lines of tension", 1)):
        cls = {"Arguments for": "pro", "Arguments against": "ag"}.get(head, "t1")
        b.append(t(950, yy, f"## {head}", cls, 13, 600, mono=True))
        for k in range(n):
            b.append(f'<rect x="950" y="{yy + 10 + k * 12}" width="{190 - 50 * k}" height="5" rx="2.5" class="bar"/>')
        yy += 24 + n * 12
    svg("lasso-synthesis", 490, "A freehand lasso maps canvas coordinates to argument ids, which the API turns into a subgraph carrying the data the model needs", "\n".join(b))


# --- effective stance ----------------------------------------------------------------------


def stance():
    b = [header("A stored side answers the parent, not the thesis", "The synthesis works out each argument's stance on the thesis from its chain of parents.")]
    cx, w, h = 520, 200, 50
    chain = [("Thesis", "tbl", "bl", None), ("side: against", "tag", "ag", ("flip", "against the thesis", "ag")),
             ("side: pro", "tpro", "pro", ("keep", "against the thesis", "ag")), ("side: against", "tag", "ag", ("flip", "for the thesis", "pro"))]
    for i, (label, tint, tc, note) in enumerate(chain):
        y = 132 + i * 74
        if i:
            b.append(f'<line x1="{cx}" y1="{y - 24}" x2="{cx}" y2="{y}" class="{"sag" if tc == "ag" else "spro"}" stroke-width="2"/>')
        b.append(rect(cx - w / 2, y, w, h, tint, 10))
        b.append(t(cx, y + 31, label, tc, 15, 600, "middle", mono=i > 0))
        if note:
            verb, res, rc = note
            b.append(t(cx + w / 2 + 22, y + 31, verb, "t3", 14))
            b.append(path(f"M{cx + w / 2 + 62} {y + 26} H{cx + w / 2 + 88}", "ln", 1.2))
            b.append(t(cx + w / 2 + 98, y + 31, res, rc, 15, 600))
    b.append(rect(56, 132, 300, 132))
    b.append(t(76, 164, "The trap", "t1", 16, 600))
    b.append(lines(76, 190, ["The stored side says whether a node", "agrees with its parent, not with the", "thesis. An objection to an objection", "actually supports the thesis."], "t2", 14, 20))
    b.append(rect(56, 278, 300, 132))
    b.append(t(76, 310, "The rule", "t1", 16, 600))
    b.append(lines(76, 336, ["Walk up to the thesis and flip the", "side at every against link. If a node", "repeats, the walk stops. The synthesis", "prompt uses this one helper."], "t2", 14, 20))
    b.append(rect(884, 132, 300, 278))
    b.append(t(904, 164, "Why it matters", "t1", 16, 600))
    b.append(lines(904, 190, ["The synthesis prompt labels every", "entry for or against the thesis and", "tells the model to treat that label", "as binding.", "", "Get it wrong and a summary puts", "speakers on the side they spent the", "thread arguing against."], "t2", 14, 21))
    svg("effective-stance", 450, "Stored side is relative to the parent, and the stance towards the thesis is derived by reversing it on every against link", "\n".join(b))


# --- architecture ----------------------------------------------------------------------------


def architecture():
    b = [header("One contract package, one guard, one synthesis path", "Every API contract lives in @argora/core, and every debate-scoped route goes through one guard.")]
    y0 = 132
    b.append(rect(56, y0, 300, 296))
    b.append(t(76, y0 + 32, "Client", "t3", 14))
    b.append(t(76, y0 + 58, "React 19 + TypeScript", "t1", 18, 600))
    b.append(lines(76, y0 + 92, ["React Flow with dagre layout", "Lasso hit test, canvas to ids", "Tailwind v4 and HeroUI", "pl / en dictionary", "Route-level code splitting"], "t2", 14, 23))
    b.append(rect(76, y0 + 214, 260, 60, "sunk", 10))
    b.append(t(92, y0 + 240, "Optimistic votes", "t1", 14, 600))
    b.append(t(92, y0 + 260, "reconciled on the server's reply", "t2", 13))

    b.append(path(f"M362 {y0 + 110} H400", "ln", 1.5))
    b.append(t(381, y0 + 100, "REST", "t3", 12, anchor="middle"))
    b.append(rect(406, y0, 330, 296))
    b.append(t(426, y0 + 32, "API", "t3", 14))
    b.append(t(426, y0 + 58, "NestJS 11", "t1", 18, 600))
    b.append(rect(426, y0 + 76, 290, 40, "tbl", 8))
    b.append(t(442, y0 + 101, "VisibilityGuard → req.debate", "bl", 14, 600, mono=True))
    b.append(lines(426, y0 + 146, ["JWT auth, per-route throttling", "class-validator on the shared DTOs", "Soft delete with archivedOn", "Vendor errors mapped to 429 / 503"], "t2", 14, 23))
    b.append(t(426, y0 + 256, "Limits per minute: generate 10,", "t3", 13))
    b.append(t(426, y0 + 274, "duplicate check 20, synthesis 5", "t3", 13))

    b.append(rect(406, y0 + 322, 330, 92, "tbl"))
    b.append(t(426, y0 + 352, "@argora/core", "bl", 15, 600, mono=True))
    b.append(t(426, y0 + 376, "DTOs, enums, limits, validation", "t1", 14))
    b.append(t(426, y0 + 396, "imported by both sides, never copied", "t2", 13))
    b.append(path(f"M206 {y0 + 302} V{y0 + 368} H400", "ln", 1.5, dash="5 5"))
    b.append(path(f"M571 {y0 + 302} V{y0 + 316}", "ln", 1.5, dash="5 5"))

    rx = 786
    for i, (label, head, rows) in enumerate(
        [
            ("AI layer, strategy pattern", "interface LlmProvider", ["watsonx.ai, 3 models", "together.ai, 4 models", "Gemini", "Claude, GPT: not wired"]),
            ("Embeddings, one active vendor", "multilingual-e5-small, 384 dimensions", ["or gemini-embedding-001 or watsonx.", "Switching vendors means re-embedding."]),
            ("PostgreSQL 16 + pgvector", "Archive-only: rows are never deleted", ["partial unique indexes, embeddings as JSONB"]),
        ]
    ):
        hy = [y0, y0 + 206, y0 + 332][i]
        hh = [194, 112, 96][i]
        b.append(path(f"M742 {hy + 50} H{rx - 6}", "ln", 1.5))
        b.append(rect(rx, hy, 398, hh))
        b.append(t(rx + 20, hy + 30, label, "t3", 14))
        b.append(t(rx + 20, hy + 54, head, "t1", 14, 600, mono=i == 0))
        if i == 0:
            b.append(t(rx + 20, hy + 76, "generate, synthesize, classifySide", "t3", 13, mono=True))
            for k, chip in enumerate(rows):
                cxp, cyp = rx + 20 + (k % 2) * 184, hy + 94 + (k // 2) * 40
                b.append(rect(cxp, cyp, 174, 30, "sunk", 7))
                b.append(t(cxp + 12, cyp + 20, chip, "t2", 13))
        else:
            b.append(lines(rx + 20, hy + 78, rows, "t2", 13, 20))
    svg("architecture", 600, "System architecture: React client, NestJS API, PostgreSQL, pluggable LLM and embedding layers", "\n".join(b))


# --- AI-assisted engineering ---------------------------------------------------------------


def workflow():
    b = [header("The architecture is written down, not remembered", "Rules live next to the code they govern, and every change is checked against them.")]
    y0, h, w = 132, 262, 352
    cols = [56, 444, 832]
    b.append(rect(cols[0], y0, w, h))
    b.append(t(cols[0] + 20, y0 + 32, "Where the rules live", "t1", 17, 600))
    b.append(t(cols[0] + 20, y0 + 56, "Four CLAUDE.md files", "t2", 14))
    for k, (p, d) in enumerate([("/", "domain and guardrails"), ("apps/api/", "strategy, guards, SQL"), ("apps/web/", "i18n, visual coding"), ("packages/core/", "contract ownership")]):
        yy = y0 + 92 + k * 26
        b.append(t(cols[0] + 20, yy, p, "t1", 13, mono=True))
        b.append(t(cols[0] + 150, yy, d, "t2", 14))
    b.append(t(cols[0] + 20, y0 + 222, "Load-bearing rules cite the", "t3", 13))
    b.append(t(cols[0] + 20, y0 + 240, "measurement behind them.", "t3", 13))

    b.append(rect(cols[1], y0, w, h))
    b.append(t(cols[1] + 20, y0 + 32, "What they protect", "t1", 17, 600))
    rows = ["one DTO package, no copies", "one guard owns debate access", "one synthesis endpoint", "every string in the pl / en dictionary", "prompts written in both languages", "green, red and orange reserved", "archive, never DELETE"]
    for k, r in enumerate(rows):
        yy = y0 + 64 + k * 26
        b.append(f'<circle cx="{cols[1] + 24}" cy="{yy - 5}" r="2.5" class="t3"/>')
        b.append(t(cols[1] + 36, yy, r, "t2", 14))

    b.append(rect(cols[2], y0, w, h))
    b.append(t(cols[2] + 20, y0 + 32, "How changes are proven", "t1", 17, 600))
    b.append(lines(cols[2] + 20, y0 + 64, ["tsc and eslint, zero findings", "Playwright smoke specs", "CI: build, typecheck, lint", "evaluation scripts for the AI features", "WF1 to WF12 against the live API"], "t2", 14, 26))
    b.append(t(cols[2] + 20, y0 + 222, "Thresholds come from replaying every", "t3", 13))
    b.append(t(cols[2] + 20, y0 + 240, "stored argument, not from feel.", "t3", 13))

    for a, c in ((cols[0] + w, cols[1]), (cols[1] + w, cols[2])):
        b.append(path(f"M{a + 4} {y0 + h / 2} H{c - 4}", "ln", 1.5))
    b.append(path(f"M{cols[2] + w / 2} {y0 + h + 6} V{y0 + h + 40} H{cols[0] + w / 2} V{y0 + h + 10}", "sbl", 1.6, marker="arrb", dash="6 5"))
    b.append(t(W / 2, y0 + h + 32, "what the work uncovers updates the rules", "bl", 14, 600, "middle"))
    svg("ai-workflow", 450, "CLAUDE.md files as machine-readable constraints, the invariants they protect, and how changes are proven", "\n".join(b))


if __name__ == "__main__":
    for build in (hero, cosine, pipeline, lasso, stance, architecture, workflow):
        build()
    print("wrote", ", ".join(sorted(p.name for p in OUT.glob("*.svg"))))
