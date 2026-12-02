import type { ProviderReadiness } from "@/lib/ai/config";
import type { ImageAspectRatio } from "@/types/ai";

/**
 * Central model & capability registry.
 * Exposes actual third-party model identities rather than misrepresenting them
 * as proprietary AISTA foundation models.
 */

export type ModelModality = "chat" | "image";

export interface ChatModelSpec {
  id: string;
  providerId: "groq";
  providerName: "Groq";
  displayName: string;
  description: string;
  modality: "chat";
  contextWindowTokens: number;
  maxCompletionTokens: number;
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
    id: "llama-3.3-70b-versatile",
    providerId: "groq",
    providerName: "Groq",
    displayName: "Llama 3.3 70B Versatile",
    description: "Balanced general-purpose reasoning, coding, and writing.",
    modality: "chat",
    contextWindowTokens: 131_072,
    maxCompletionTokens: 32_768,
    supportsStreaming: true,
    supportsToolCalling: true,
    recommendedFor: "General chat & coding",
    freeTierNotes: "Groq Free Tier baseline: ~30 RPM / 8,000 TPM / 1,000 RPD.",
  },
  {
    id: "llama-3.1-8b-instant",
    providerId: "groq",
    providerName: "Groq",
    displayName: "Llama 3.1 8B Instant",
    description: "Ultra-low-latency model optimized for rapid responses.",
    modality: "chat",
    contextWindowTokens: 131_072,
    maxCompletionTokens: 131_072,
    supportsStreaming: true,
    supportsToolCalling: true,
    recommendedFor: "Fast Q&A & lightweight tasks",
    freeTierNotes: "Groq Free Tier enforced per model at organization level.",
  },
  {
    id: "openai/gpt-oss-120b",
    providerId: "groq",
    providerName: "Groq",
    displayName: "GPT-OSS 120B",
    description: "Open-weight reasoning model with strong tool-calling and coding.",
    modality: "chat",
    contextWindowTokens: 131_072,
    maxCompletionTokens: 65_536,
    supportsStreaming: true,
    supportsToolCalling: true,
    recommendedFor: "Complex reasoning & architecture",
    freeTierNotes: "Groq Free Tier baseline: ~30 RPM / 8,000 TPM / 1,000 RPD.",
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
  return [...CHAT_MODEL_CATALOG];
}

export function getConfiguredImageModels(
  readiness: ProviderReadiness
): ImageModelSpec[] {
  if (!readiness.cloudflareImageConfigured) {
    return [];
  }
  return [...IMAGE_MODEL_CATALOG];
}
