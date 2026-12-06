// Output token budgets shared across every LLM provider so the Strategy
// implementations stay consistent and there is a single place to tune them.
//
// Synthesis produces a full Markdown report over a whole debate (or subgraph)
// and needs plenty of headroom - Polish tokenizes to more tokens per word than
// English, so a low cap truncated reports mid-sentence. Single-argument
// generation is capped to ~3 sentences, so a small budget is enough.
//
// The cap also has to cover hidden reasoning. All four Together models spend
// reasoning tokens before the answer, and on a full 22-argument Polish debate
// that took 4.8-6.2k of the 8192 tokens, leaving ~2k for the report itself.
// Nemotron and DeepSeek both stopped mid-sentence with finish_reason=length
// (measured 2026-12-06). Models stop when the report is done, so a report
// that fit under 8192 costs and takes the same under 16384.
export const SYNTHESIS_MAX_TOKENS = 16384;
export const GENERATE_MAX_TOKENS = 2048;
// Side classification needs only a single word BACK (ZA / PRZECIW), but the
// budget cannot be sized to that answer alone: reasoning models (DeepSeek V4
// Flash and Gemma 4, in the Together registry when this was measured) spend
// the whole allowance on `message.reasoning` and return an EMPTY
// `message.content` with finish_reason=length. `parseSide` then reads that as "no opinion" and
// `checkArgumentSide` silently skips the mismatch warning, so the feature is
// dead for those vendors rather than visibly broken. At 20 tokens both models
// answered nothing on 79 of 80 classifications; at 512 they answer correctly
// on the same prompts.
export const CLASSIFY_MAX_TOKENS = 512;
