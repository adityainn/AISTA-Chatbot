import type { ImageAspectRatio, ImageStylePreset } from "@/types/ai";

/**
 * Provider-agnostic text-to-image generation interface.
 */

export interface ImageGenerationRequest {
  prompt: string;
  modelId: string;
  aspectRatio?: ImageAspectRatio;
  style?: ImageStylePreset;
  steps?: number;
  seed?: number;
  signal?: AbortSignal;
}

export interface ImageGenerationResult {
  providerId: string;
  modelId: string;
  originalPrompt: string;
  effectivePrompt: string;
  style?: ImageStylePreset;
  aspectRatio: ImageAspectRatio;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  base64Data: string;
  width: number;
  height: number;
  steps: number;
  seed?: number;
  durationMs: number;
  estimatedNeurons?: number;
}

export interface ImageProvider {
  readonly providerId: string;
  readonly providerName: string;
  readonly supportedAspectRatios: readonly ImageAspectRatio[];
  isConfigured(): boolean;
  generateImage(request: ImageGenerationRequest): Promise<ImageGenerationResult>;
}
