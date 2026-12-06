import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { LlmProviderDto } from '@argora/core';
import type { LlmProvider } from './llm-provider.interface';
import { WatsonxProvider } from './providers/watsonx.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { TogetherProvider } from './providers/together.provider';

// watsonx.ai foundation models exposed in the "generate argument" / "synthesize"
// UI, all served through the same IBM watsonx.ai account (one auth, one
// endpoint) - verified against this project's live catalog
// (GET /ml/v1/foundation_model_specs) to make sure every id is actually
// entitled and not deprecated/withdrawn. Registered independently of any
// other vendor below, so losing Watsonx credentials/availability only drops
// these three entries, never the whole registry.
const WATSONX_MODELS: { modelId: string; name: string }[] = [
  { modelId: 'ibm/granite-4-h-small', name: 'IBM Granite 4' },
  { modelId: 'meta-llama/llama-3-3-70b-instruct', name: 'Meta Llama 3.3' },
  {
    modelId: 'mistralai/mistral-small-3-1-24b-instruct-2503',
    name: 'Mistral Small 3.1',
  },
];

@Injectable()
export class LlmRegistry {
  private readonly providers = new Map<string, LlmProvider>();

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('IBM_CLOUD_API_KEY');
    const projectId = config.get<string>('WATSONX_PROJECT_ID');
    const serviceUrl = config.get<string>('WATSONX_URL');

    if (apiKey && projectId && serviceUrl) {
      for (const { modelId, name } of WATSONX_MODELS) {
        const p = new WatsonxProvider(
          apiKey,
          serviceUrl,
          projectId,
          modelId,
          name,
        );
        this.providers.set(p.getModelInfo().id, p);
      }
    }

    const geminiKey = config.get<string>('GEMINI_API_KEY');
    if (geminiKey) {
      const gemini = new GeminiProvider(geminiKey);
      this.providers.set(gemini.getModelInfo().id, gemini);
    }

    // together.ai stands in for the Watsonx-hosted comparison set above
    // while the IBM Cloud account is unreachable: four models from four
    // vendors, picked from what Together serves serverless.
    //
    // Together moves models off the serverless route without notice. The
    // previous trio (Llama 3.3 70B Turbo, DeepSeek V4 Flash 0731, Gemma 4
    // 31B) started failing with model_not_available / endpoint_not_configured,
    // which the API surfaces only as a generic 503. We re-probed this set on
    // 2026-12-06 against the real Polish prompts and token limits of all
    // three calls (generate, classifySide, synthesize); each answered every
    // run. A 6-argument synthesis passed for all four, but on a full
    // 22-argument debate GLM 5.3 reasoned until the budget ran out and
    // returned nothing, which is why TogetherProvider.synthesize asks for a
    // low reasoning effort. Models that need `stream: true` (current Qwen)
    // are out because this provider does not stream. We dropped several
    // otherwise-working models for returning empty content on classifySide
    // or for 25-30 s syntheses. Re-probe before relying on the list.
    const togetherKey = config.get<string>('TOGETHER_API_KEY');
    if (togetherKey) {
      const TOGETHER_MODELS: {
        modelId: string;
        name: string;
        vendor: string;
      }[] = [
        {
          modelId: 'deepseek-ai/DeepSeek-V4.1-Flash',
          name: 'DeepSeek V4.1 Flash (Together)',
          vendor: 'deepseek',
        },
        {
          modelId: 'openai/gpt-oss-120b',
          name: 'OpenAI gpt-oss 120B (Together)',
          vendor: 'openai',
        },
        {
          modelId: 'nvidia/NVIDIA-Nemotron-3.5-Super-VL',
          name: 'NVIDIA Nemotron 3.5 Super (Together)',
          vendor: 'nvidia',
        },
        {
          modelId: 'zai-org/GLM-5.3',
          name: 'GLM 5.3 (Together)',
          vendor: 'zhipu',
        },
      ];

      for (const { modelId, name, vendor } of TOGETHER_MODELS) {
        const p = new TogetherProvider(togetherKey, modelId, name, vendor);
        this.providers.set(p.getModelInfo().id, p);
      }
    }
  }

  getActive(): LlmProviderDto[] {
    return Array.from(this.providers.values()).map((p) => p.getModelInfo());
  }

  get(modelId: string): LlmProvider | undefined {
    return this.providers.get(modelId);
  }
}
