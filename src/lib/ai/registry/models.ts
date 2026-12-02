import type { ProviderReadiness } from "@/lib/ai/config";
import type { ImageAspectRatio, ImageStylePreset } from "@/types/ai";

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

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface ImageModelSpec {
  id: string;
  providerId: "cloudflare";
  providerName: "Cloudflare Workers AI";
  displayName: string;
  description: string;
  modality: "image";
  license: string;
  commercialUseNotes: string;
  zeroDataRetention: boolean;
  supportsCustomDimensions: boolean;
  supportedAspectRatios: ImageAspectRatio[];
  dimensionsByAspectRatio: Partial<Record<ImageAspectRatio, ImageDimensions>>;
  supportsSteps: boolean;
  minSteps: number;
  maxSteps: number;
  defaultSteps: number;
  supportsGuidance: boolean;
  defaultGuidance?: number;
  supportsSeed: boolean;
  isHighNeuronCost: boolean;
  estimatedNeuronsPerRun: (params: {
    width: number;
    height: number;
    steps: number;
  }) => number;
  freeTierNotes: string;
}

export const IMAGE_STYLE_PRESETS: readonly {
  id: ImageStylePreset;
  label: string;
  promptSuffix: string;
}[] = [
  { id: "None", label: "None (exact prompt)", promptSuffix: "" },
  {
    id: "Photorealistic",
    label: "Photorealistic",
    promptSuffix: "photorealistic, natural lighting, sharp optical detail",
  },
  {
    id: "Cinematic",
    label: "Cinematic",
    promptSuffix: "cinematic composition, dramatic lighting, filmic atmosphere",
  },
  {
    id: "Digital art",
    label: "Digital art",
    promptSuffix: "refined digital art, cohesive color harmony, detailed brushwork",
  },
  {
    id: "Anime",
    label: "Anime",
    promptSuffix: "clean anime illustration style, expressive linework, cel shading",
  },
  {
    id: "Illustration",
    label: "Illustration",
    promptSuffix: "editorial illustration style, crisp shapes, textured shading",
  },
  {
    id: "Architectural",
    label: "Architectural",
    promptSuffix: "architectural photography, balanced geometry, clean perspective",
  },
  {
    id: "Minimalist",
    label: "Minimalist",
    promptSuffix: "minimalist aesthetic, restrained palette, clean negative space",
  },
  {
    id: "3D render",
    label: "3D render",
    promptSuffix: "physically based 3D render, studio global illumination, clean surfaces",
  },
] as const;

export function applyImageStylePreset(
  prompt: string,
  style?: ImageStylePreset
): string {
  const cleanPrompt = prompt.trim();
  if (!style || style === "None") {
    return cleanPrompt;
  }
  const preset = IMAGE_STYLE_PRESETS.find((item) => item.id === style);
  if (!preset || !preset.promptSuffix) {
    return cleanPrompt;
  }
  return `${cleanPrompt}, ${preset.promptSuffix}`.slice(0, 2_048);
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
      "Fast 12B rectified flow model (default). Best Neuron efficiency on Cloudflare's free tier.",
    modality: "image",
    license: "Apache 2.0",
    commercialUseNotes:
      "Apache 2.0 open weights permit commercial & public use subject to Cloudflare Acceptable Use.",
    zeroDataRetention: true,
    supportsCustomDimensions: false,
    supportedAspectRatios: ["1:1"],
    dimensionsByAspectRatio: {
      "1:1": { width: 1024, height: 1024 },
    },
    supportsSteps: true,
    minSteps: 1,
    maxSteps: 8,
    defaultSteps: 4,
    supportsGuidance: false,
    supportsSeed: true,
    isHighNeuronCost: false,
    estimatedNeuronsPerRun: ({ width, height, steps }) => {
      const tiles = Math.max(1, (width / 512) * (height / 512));
      return Math.round((4.8 * tiles + 9.6 * steps) * 10) / 10;
    },
    freeTierNotes:
      "4.80 Neurons/512×512 tile + 9.60 Neurons/step inside Cloudflare's 10,000 free Neurons/day pool.",
  },
  {
    id: "@cf/leonardo/lucid-origin",
    providerId: "cloudflare",
    providerName: "Cloudflare Workers AI",
    displayName: "Leonardo Lucid Origin",
    description:
      "Prompt-responsive partner model supporting custom aspect ratios and zero data retention.",
    modality: "image",
    license: "Leonardo Partner Terms",
    commercialUseNotes:
      "Partner model governed by Leonardo.ai terms and Cloudflare platform agreements.",
    zeroDataRetention: true,
    supportsCustomDimensions: true,
    supportedAspectRatios: ["1:1", "16:9", "9:16", "4:3", "3:4"],
    dimensionsByAspectRatio: {
      "1:1": { width: 1024, height: 1024 },
      "16:9": { width: 1280, height: 720 },
      "9:16": { width: 720, height: 1280 },
      "4:3": { width: 1152, height: 864 },
      "3:4": { width: 864, height: 1152 },
    },
    supportsSteps: true,
    minSteps: 1,
    maxSteps: 40,
    defaultSteps: 20,
    supportsGuidance: true,
    defaultGuidance: 4.5,
    supportsSeed: true,
    isHighNeuronCost: true,
    estimatedNeuronsPerRun: ({ width, height, steps }) => {
      const tiles = Math.max(1, (width / 512) * (height / 512));
      return Math.round((636 * tiles + 12 * steps) * 10) / 10;
    },
    freeTierNotes:
      "High Neuron cost (~636/tile + 12/step). A single image can consume >2,500 of the 10,000 free Neurons/day.",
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

export function resolveAllowlistedImageModel(
  requestedModelId: string | undefined,
  readiness: ProviderReadiness
): ImageModelSpec | null {
  const configured = getConfiguredImageModels(readiness);
  if (configured.length === 0) {
    return null;
  }

  if (requestedModelId) {
    return configured.find((m) => m.id === requestedModelId) ?? null;
  }

  return (
    configured.find((m) => m.id === readiness.configuredImageModel) ??
    configured[0] ??
    null
  );
}
