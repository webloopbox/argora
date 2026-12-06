import type { LlmProviderDto } from '@argora/core';
import type {
  ClassifySideInput,
  GenerateInput,
  LlmProvider,
  SynthesizeInput,
} from '../llm-provider.interface';
import { buildGeneratePrompt } from '../prompts/generate.prompt';
import { buildSynthesisPrompt } from '../prompts/synthesis.prompt';
import {
  buildClassifySidePrompt,
  parseSide,
} from '../prompts/classify-side.prompt';
import {
  CLASSIFY_MAX_TOKENS,
  GENERATE_MAX_TOKENS,
  SYNTHESIS_MAX_TOKENS,
} from '../ai.constants';

// together.ai exposes an OpenAI-compatible chat-completions endpoint for many
// open-weight vendors' models, so - like WatsonxProvider - one class is
// parameterized by modelId rather than one class per vendor.
const API_URL = 'https://api.together.xyz/v1/chat/completions';

export class TogetherProvider implements LlmProvider {
  constructor(
    private readonly apiKey: string,
    private readonly modelId: string,
    private readonly displayName: string,
    private readonly vendor: string,
  ) {}

  getModelInfo(): LlmProviderDto {
    return { id: this.modelId, name: this.displayName, vendor: this.vendor };
  }

  private async chat(
    prompt: string,
    maxTokens: number,
    reasoningEffort?: 'low',
  ): Promise<string> {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.modelId,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: maxTokens,
        ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      const err = new Error(
        `together.ai request failed: ${res.status} ${body}`.trim(),
      ) as Error & { status: number };
      err.status = res.status;
      throw err;
    }

    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    return (json.choices?.[0]?.message?.content ?? '').trim();
  }

  generate(input: GenerateInput): Promise<string> {
    return this.chat(buildGeneratePrompt(input), GENERATE_MAX_TOKENS);
  }

  // Every model in the Together registry reasons before it answers, and on a
  // whole-debate synthesis that hidden reasoning can consume the entire
  // budget: GLM 5.3 spent all 16384 tokens thinking and returned empty
  // content (finish_reason=length) on a 22-argument debate. A low effort keeps
  // the reasoning short (79-3400 tokens instead of 3-16k on the same prompt).
  // With it, all four registered models returned a complete report in 11-19 s.
  // Generation and side classification keep the default effort: they fit
  // their budgets, and the side check benefits from the extra thought.
  synthesize(input: SynthesizeInput): Promise<string> {
    return this.chat(buildSynthesisPrompt(input), SYNTHESIS_MAX_TOKENS, 'low');
  }

  async classifySide(
    input: ClassifySideInput,
  ): Promise<'pro' | 'against' | null> {
    const raw = await this.chat(
      buildClassifySidePrompt(input),
      CLASSIFY_MAX_TOKENS,
    );
    return parseSide(raw);
  }
}
