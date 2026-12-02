import type { ProviderReadiness } from "@/lib/ai/config";
import type { ImageAspectRatio } from "@/types/ai";

/**
 * Central model & capability registry.
 * Exposes actual third-party model identities rather than misrepresenting them
 * as proprietary AISTA foundation models.
 */

export type ModelModality = "chat" | "image";
export type ChatExperienceTier = "fast" | "advanced";

export interface ChatModelSpec {
  id: string;
  tier: ChatExperienceTier;
  tierLabel: "AISTA Fast" | "AISTA Advanced";
  providerId: "groq";
  providerName: "Groq";
  displayName: string;
  underlyingModelName: string;
  description: string;
  modality: "chat";
  contextWindowTokens: number;
  maxCompletionTokens: number;
  defaultInputBudgetTokens: number;
  defaultOutputCapTokens: number;
  reasoningEffort?: "low" | "medium";
  supportsStreaming: true;
  supportsToolCalling: boolean;
  recommendedFor: string;
  freeTierNotes: string;
}

export interface ImageModelSpec {
  id: string;
  providerId: "cloudflare";
  providerName: "Cloudflare Workers AI";
  displayName: string;
  description: string;
  modality: "image";
  license: string;
  supportsCustomDimensions: boolean;
  supportedAspectRatios: ImageAspectRatio[];
  maxSteps: number;
  freeTierNotes: string;
}

export const CHAT_MODEL_CATALOG: readonly ChatModelSpec[] = [
  {
    id: "openai/gpt-oss-120b",
    tier: "advanced",
    tierLabel: "AISTA Advanced",
    providerId: "groq",
    providerName: "Groq",
    displayName: "AISTA Advanced · GPT-OSS 120B",
    underlyingModelName: "OpenAI GPT-OSS 120B",
    description:
      "Flagship open-weight reasoning model for coding, math, and technical analysis (~500 tps).",
    modality: "chat",
    contextWindowTokens: 131_072,
    maxCompletionTokens: 65_536,
    defaultInputBudgetTokens: 6_000,
    defaultOutputCapTokens: 4_096,
    reasoningEffort: "medium",
    supportsStreaming: true,
    supportsToolCalling: true,
    recommendedFor: "Complex reasoning, coding & architecture",
    freeTierNotes:
      "Groq Free Tier org-level caps per model (typically 30 RPM / 8K TPM / 1K RPD; verify in console.groq.com/settings/limits).",
  },
  {
    id: "openai/gpt-oss-20b",
    tier: "fast",
    tierLabel: "AISTA Fast",
    providerId: "groq",
    providerName: "Groq",
    displayName: "AISTA Fast · GPT-OSS 20B",
    underlyingModelName: "OpenAI GPT-OSS 20B",
    description:
      "Ultra-low-latency open-weight model for everyday Q&A, summaries, and quick coding (~1,000 tps).",
    modality: "chat",
    contextWindowTokens: 131_072,
    maxCompletionTokens: 65_536,
    defaultInputBudgetTokens: 6_000,
    defaultOutputCapTokens: 3_072,
    reasoningEffort: "low",
    supportsStreaming: true,
    supportsToolCalling: true,
    recommendedFor: "Low-latency chat & quick explanations",
    freeTierNotes:
      "Groq Free Tier org-level caps per model (official migration target replacing deprecated Llama 3.1 8B Instant).",
  },
] as const;

export const IMAGE_MODEL_CATALOG: readonly ImageModelSpec[] = [
  {
    id: "@cf/black-forest-labs/flux-1-schnell",
    providerId: "cloudflare",
    providerName: "Cloudflare Workers AI",
    displayName: "FLUX.1 [schnell]",
    description:
      "Fast 12B rectified flow model for sharp text-to-image generation.",
    modality: "image",
    license: "Apache 2.0",
    supportsCustomDimensions: false,
    supportedAspectRatios: ["1:1"],
    maxSteps: 8,
    freeTierNotes:
      "Shares Cloudflare's 10,000 free Neurons/day pool (4.80/tile + 9.60/step).",
  },
  {
    id: "@cf/leonardo/lucid-origin",
    providerId: "cloudflare",
    providerName: "Cloudflare Workers AI",
    displayName: "Leonardo Lucid Origin",
    description:
      "Prompt-responsive image model supporting custom dimensions and zero data retention.",
    modality: "image",
    license: "Leonardo Partner Terms",
    supportsCustomDimensions: true,
    supportedAspectRatios: ["1:1", "16:9", "9:16", "4:3", "3:4"],
    maxSteps: 40,
    freeTierNotes:
      "Higher Neuron cost (636/tile + 12/step) within the 10,000 free Neurons/day limit.",
  },
] as const;

export function getConfiguredChatModels(
  readiness: ProviderReadiness
): ChatModelSpec[] {
  if (!readiness.groqChatConfigured) {
    return [];
  }

  const configuredIds = new Set<string>([
    ...CHAT_MODEL_CATALOG.map((m) => m.id),
    readiness.configuredChatModel,
    readiness.configuredFastModel,
  ]);

  const results: ChatModelSpec[] = [...CHAT_MODEL_CATALOG];

  for (const extraId of configuredIds) {
    if (!results.some((m) => m.id === extraId)) {
      results.push({
        id: extraId,
        tier: "advanced",
        tierLabel: "AISTA Advanced",
        providerId: "groq",
        providerName: "Groq",
        displayName: `Custom Groq · ${extraId}`,
        underlyingModelName: extraId,
        description: "Custom Groq model configured via server environment.",
        modality: "chat",
        contextWindowTokens: 32_768,
        maxCompletionTokens: 8_192,
        defaultInputBudgetTokens: 6_000,
        defaultOutputCapTokens: 4_096,
        supportsStreaming: true,
        supportsToolCalling: true,
        recommendedFor: "Configured server override",
        freeTierNotes: "Rate limits depend on Groq organization account tier.",
      });
    }
  }

  return results;
}

export function resolveAllowlistedChatModel(
  requestedModelId: string | undefined,
  readiness: ProviderReadiness
): ChatModelSpec | null {
  const configured = getConfiguredChatModels(readiness);
  if (configured.length === 0) {
    return null;
  }

  if (requestedModelId) {
    const match = configured.find((m) => m.id === requestedModelId);
    if (match) {
      return match;
    }
    return null;
  }

  return (
    configured.find((m) => m.id === readiness.configuredChatModel) ??
    configured[0] ??
    null
  );
}

export function getConfiguredImageModels(
  readiness: ProviderReadiness
): ImageModelSpec[] {
  if (!readiness.cloudflareImageConfigured) {
    return [];
  }
  return [...IMAGE_MODEL_CATALOG];
}
