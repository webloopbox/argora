<p align="center">
  <img src="docs/assets/hero.svg" alt="Argora - an AI-assisted debate platform built on argumentation trees" width="100%">
</p>

<p align="center">
  <img alt="TypeScript" src="https://img.shields.io/badge/-TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="NestJS" src="https://img.shields.io/badge/NestJS-11-E0234E?style=flat-square&logo=nestjs&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-16%20%2B%20pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white">
  <img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-6E7681?style=flat-square">
</p>

<p align="center">
  <a href="https://youtu.be/5mUwM-8Z3Ak"><b>Video walkthrough</b></a> &nbsp;·&nbsp;
  <a href="#how-the-ai-works"><b>How the AI works</b></a> &nbsp;·&nbsp;
  <a href="#architecture"><b>Architecture</b></a> &nbsp;·&nbsp;
  <a href="#how-the-ai-features-are-measured"><b>How it is measured</b></a> &nbsp;·&nbsp;
  <a href="#run-it-locally"><b>Run it locally</b></a>
</p>

---

## The problem this solves

A comment thread is a **timeline**. It rewards whoever posts most often and most loudly, it forgets what was already said, and after two hundred replies nobody can tell you what the disagreement actually is.

Argora replaces the timeline with a **tree**. Every claim is attached to the claim it answers, so the shape of the discussion means something: a deep branch shows where the disagreement is sharpest, and an objection with no replies is one that nobody has answered yet. Three AI features are built on that structure: semantic de-duplication, synthesis of a selected region, and context-aware generation.

> Built as the practical part of an MSc thesis. Awarded **2nd place and the AI Implementation Mastery Distinction** at the **IBM Innovation Project - Country Challenge 2026**. <br>A [video walkthrough](https://youtu.be/5mUwM-8Z3Ak) shows the running application end to end.

---

## See it

<p align="center">
  <img src="docs/assets/screens/00-argument-graph.webp" alt="Lassoing one branch of the argument tree and having a model summarise exactly the nine arguments inside it, naming each author and the weight of their argument" width="100%">
</p>

<table>
<tr>
<td width="50%"><img src="docs/assets/screens/01-ai-draft.webp" alt="Drafting a reply with model assistance: choosing a model, generating, and the proposal typing itself into the field"></td>
<td width="50%"><img src="docs/assets/screens/02-duplicate-gate.webp" alt="Writing an argument that restates an existing one, and the gate catching it before it is saved: the two texts side by side, with the choice to merge or add as a nuance"></td>
</tr>
<tr>
<td><b>Drafting with a model.</b> Pick a side and a model, and the generated text appears in the field as a proposal. Nothing is published until a person sends it.</td>
<td><b>Duplicate gate.</b> A near-identical claim is caught before it is saved, and the author decides what happens next.</td>
</tr>
</table>

---

## How the AI works

### 1. Semantic de-duplication

Two people routinely submit the same claim in different words, and keyword matching cannot catch it: _"commuting eats hours of my week"_ and _"remote work gives people their time back"_ share no words, yet they make the same point.

A multilingual model turns every argument into a vector, and similarity is the **cosine of the angle** between two vectors. The meaning lies in the direction of a vector, so the formula ignores its length.

<p align="center">
  <img src="docs/assets/cosine-similarity.svg" alt="Cosine similarity between two argument embeddings and the duplicate threshold that separates a restatement from a distinct claim" width="100%">
</p>

```ts
// apps/api/src/ai/embedding.service.ts
cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
```

The threshold belongs to the embedding model, not to the subject being debated, so each provider has its own value instead of sharing one global constant. Each value was calibrated on pairs of different arguments that sit on the same side of the same debate, 924 to 994 pairs depending on the model. Such a pair is never a duplicate, because both arguments were accepted as separate claims. Every stored argument was then replayed as if it were being submitted now, and the measurement counted how often the gate still reported a match:

| embedding model                 | dims | median score of a pair | threshold | submissions falsely flagged |
| ------------------------------- | ---- | ---------------------- | --------- | --------------------------- |
| `gemini-embedding-001`          | 3072 | 0.618                  | **0.80**  | 6.0%                        |
| `multilingual-e5-small` (local) | 384  | 0.834                  | **0.91**  | 4.6%                        |

The median shows where a pair of different arguments typically lands. Gemini puts it at 0.618 and the local model at 0.834. The local model leaves much less room between ordinary pairs and real duplicates, which is why its threshold is higher.

The thresholds were chosen by the last column, the share of submissions flagged by mistake, and not by how often a single pair of arguments scores too high. The gate compares a new argument with every candidate and keeps the **highest** score. A submission therefore gets many chances to cross the threshold, and it is flagged several times more often than any single pair. These thresholds cannot be swapped: using Gemini's 0.80 with the local model falsely flags all **153 of 153** submissions. Each provider therefore has its own default threshold, and `DUPLICATE_THRESHOLD` only overrides it during testing.

When no remote embedding vendor has credentials, the API uses the local model. It runs inside the API process through ONNX Runtime, so duplicate detection works right after a fresh clone. The model is chosen once, when the API starts. If the configured vendor fails during a request, the API does not switch to the local model, because its vectors cannot be compared with the ones already stored. The argument is then saved without the check.

<p align="center">
  <img src="docs/assets/duplicate-pipeline.svg" alt="Duplicate detection pipeline: submit, embed, narrow candidates, compare, human gate" width="100%">
</p>

Beyond the formula:

- **The comparison set is narrowed in SQL**, so the database returns only the rows that can match, instead of the API loading every argument and filtering them in JavaScript. A row qualifies if it is in the same debate, on the same stored side, and already has an embedding. The parent of the new argument is excluded, because a reply repeats the wording of what it answers and would otherwise be flagged every time.
- **A failing embedding provider must not block the user.** `EmbeddingService.embed` returns `null` when the call fails, the check reports no similarity, and the argument is saved.
- **The gate never decides on its own.** At or above the threshold the user sees both texts and chooses: _merge_ casts a vote that raises the existing argument's weight, _nuance_ publishes the new argument anyway.
- **Embeddings are computed after the response is sent.** Saving stays fast, and the vector is written a moment later.

### 2. Lasso context extraction

A summary of the whole debate merges every branch into one answer, but the question is often about a single branch.

<p align="center">
  <img src="docs/assets/lasso-synthesis.svg" alt="A freehand lasso maps canvas coordinates to argument ids, which the API turns into a subgraph carrying the data the model needs" width="100%">
</p>

The client decides which nodes fall inside the lasso, using React Flow canvas coordinates. The API receives **ids only** and keeps the ones that belong to the debate, discarding anything else. Each selected node is passed to the model together with its author, vote counts, weight, sentiment, parent text and stance towards the thesis, so the model can see how the nodes relate without the prompt having to nest them.

Summarising a whole debate calls the same endpoint with every id passed in. There is one synthesis path, so there is no second implementation that could diverge from it.

### 3. Generation, and the stance problem

Generated text appears as a **proposal in the textarea**. The published argument gets an AI badge only if its text came from a successful generation. Opening the assist panel is not enough, and the next argument starts without the badge. Before publishing, a second model call checks the argument against the side the author picked, and offers to switch sides if the two do not match. If every provider fails, the argument is submitted anyway.

<p align="center">
  <img src="docs/assets/effective-stance.svg" alt="Stored side is relative to the parent, and the stance towards the thesis is derived by reversing it on every against link" width="100%">
</p>

A node's stored `side` says whether it agrees with its **immediate parent**, not with the thesis. An objection to an objection is stored as _against_, yet it supports the thesis. If the synthesis took the stored value as a stance on the thesis, it would put speakers on the side they spent the whole thread arguing against. One helper therefore walks up the chain of parents and flips the stance at every _against_ link. The synthesis prompt uses that helper and tells the model to treat the resulting label as binding.

---

## Architecture

<p align="center">
  <img src="docs/assets/architecture.svg" alt="System architecture: React client, NestJS API, PostgreSQL, pluggable LLM and embedding layers" width="100%">
</p>

### Design decisions

| Decision                                                | Why it is this way                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Contracts are defined in `@argora/core`**             | Every DTO, enum and limit is declared once and imported by both sides. The minimum and maximum argument lengths are exported constants, so the form check, the server validator and the error message cannot disagree.                                                                              |
| **One `VisibilityGuard` for every debate-scoped route** | It resolves the debate from the route parameter, from an `:argumentId`, or from the request body, then attaches that row to the request. Services read `req.debate` instead of loading the debate and checking access again, because a rule written in two places eventually disagrees with itself. |
| **Provider-agnostic AI layer**                          | One `LlmProvider` interface, one class per vendor. The registry creates a provider for every vendor the environment has credentials for. With no credentials the registry stays empty, the API still starts, and the AI features are simply unavailable.                                            |
| **One active embedding vendor**                         | Vectors from different models cannot be compared, so the vendor is chosen once for the whole process rather than per request. Switching vendors means re-computing every stored embedding, and there is a script for that.                                                                          |
| **Archive, never delete**                               | Every table has an `archivedOn` column. Reads go through one `activeWhere` helper, and archiving a row also archives its children inside a single transaction. The full history stays available for analysis.                                                                                       |
| **Two partial unique indexes**                          | "One pending invitation per pair" and "one active vote per pair" are conditional constraints. A TypeORM `@Unique` cannot include a `WHERE` clause, so both are declared as partial unique `@Index` definitions on their entities and the database enforces them.                                    |
| **Per-route rate limits**                               | Each AI route uses one named rate limit and explicitly skips the other three, because a single shared guard would otherwise apply the strictest limit to all of them.                                                                                                                               |
| **Vendor errors are never shown raw**                   | Every provider call goes through one wrapper that turns rate-limit errors into 429 and everything else into 503, with a message written for the user instead of the text returned by the SDK.                                                                                                       |
| **The debate's language, not the reader's**             | A generated argument is saved as a node, so it must be in the same language as the tree it joins. Prompt builders take the debate's language, and a missing translation is a compile error rather than a silent fallback.                                                                           |

---

## How the AI features are measured

Each AI feature has a script that measures it on the seeded debates. A script picks its material by a fixed rule, so a second run measures the same points.

| Feature                   | What the script measures                                                                                                                                                                                        | Script                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Duplicate gate            | False flags per submission across a sweep of thresholds, compared with a word-overlap baseline. The threshold table above comes from this script.                                                               | [`eval-duplicate-detection.mjs`](scripts/eval-duplicate-detection.mjs) |
| Lasso synthesis           | How much of the selected branch the summary covers, and which sentences have no support in the debate. A person confirms or corrects each match in a [review sheet](scripts/eval-subgraph-synthesis-review.md). | [`eval-subgraph-synthesis.mjs`](scripts/eval-subgraph-synthesis.mjs)   |
| Generation and side check | Language models compared on drafting a premise and on classifying its side.                                                                                                                                     | [`eval-model-comparison.mjs`](scripts/eval-model-comparison.mjs)       |
| Latency and cost          | Time and price per call, as the median of nine calls for each model and task.                                                                                                                                   | [`eval-latency-cost.mjs`](scripts/eval-latency-cost.mjs)               |
| Requirements WF1 to WF12  | Each functional requirement, checked over the live HTTP API. Rules that live in the visual layer are reported as out of scope, not as passed.                                                                   | [`verify-requirements.mjs`](scripts/verify-requirements.mjs)           |

---

## Run it locally

**Prerequisites:** Node ≥ 22, pnpm ≥ 10, Docker Desktop.

```bash
pnpm install
cp .env.example .env            # defaults work for local development
docker compose up -d            # PostgreSQL 16 + pgvector on :5432
pnpm --filter @argora/core build

pnpm dev:api                    # http://localhost:3000
pnpm dev:web                    # http://localhost:5173
```

Tables are created on first boot. AI features depend on which vendor is configured: add `IBM_CLOUD_API_KEY` + `WATSONX_PROJECT_ID` + `WATSONX_URL`, `TOGETHER_API_KEY`, or `GEMINI_API_KEY` to `.env` and the registry enables whichever of them are present. With no keys at all the app still runs: the model picker is simply empty, and duplicate detection keeps working on the local embedding model, which needs no credentials.

```bash
pnpm seed:nuclear:pl            # a 4-level Polish debate
pnpm seed:agi:en                # a large English debate
pnpm test:e2e                   # Playwright smoke suite
```

Full setup, test-database preparation and troubleshooting: **[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)**.

---

## Repository layout

```text
apps/
  api/          NestJS: auth, debates, arguments, votes, groups, AI
  web/          React 19 + Vite: graph canvas, panels, i18n dictionary
  e2e/          Playwright smoke specs
packages/
  core/         DTOs, enums, limits - the contract both apps import
scripts/        Seeding and evaluation scripts (plain Node, .mjs)
  lib/          Shared .env reader, HTTP client, domain mirrors, prompt copy
db/init.sql     pgvector extension (the partial unique indexes are
                declared on the entities)
docs/assets/    Diagrams and screenshots used by this README
```

---

## Roadmap

- **Richer relation language** beyond pro/against: _condition_, _example with a source_, _refinement of scope_.
- **Real-time collaboration** - several people shaping one graph at the same time.
- **Checking factual claims** made in a debate against retrieved sources.
- **Search using pgvector directly** - the extension is already enabled. The dimension of a `vector` column is part of its type, so moving embeddings out of `jsonb` would tie the schema to one embedding model.

---

Screenshots show the real interface with seeded demo data. Released under the [MIT licence](LICENSE).
