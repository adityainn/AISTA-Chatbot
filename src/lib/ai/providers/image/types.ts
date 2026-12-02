import type { ImageAspectRatio } from "@/types/ai";

/**
 * Provider-agnostic text-to-image generation interface.
 */

export interface ImageGenerationRequest {
  prompt: string;
  modelId: string;
  aspectRatio?: ImageAspectRatio;
  style?: string;
  steps?: number;
  seed?: number;
  signal?: AbortSignal;
}

export interface ImageGenerationResult {
  providerId: string;
  modelId: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  base64Data: string;
  width: number;
  height: number;
  seed?: number;
  durationMs: number;
}

export interface ImageProvider {
  readonly providerId: string;
  readonly providerName: string;
  readonly supportedAspectRatios: readonly ImageAspectRatio[];
  isConfigured(): boolean;
  generateImage(request: ImageGenerationRequest): Promise<ImageGenerationResult>;
}
