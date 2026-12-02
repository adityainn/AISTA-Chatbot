/**
 * Unified multimodal intent routing contracts.
 * Determines whether a turn routes to conversational AI, image generation,
 * or asks a concise clarification when intent is ambiguous.
 */

export type IntentRoute = "chat" | "image_generation" | "clarify";

export interface IntentClassificationInput {
  prompt: string;
  explicitImageMode?: boolean;
  recentContextSummary?: string;
}

export interface IntentClassificationResult {
  route: IntentRoute;
  confidence: "explicit" | "high" | "ambiguous";
  refinedImagePrompt?: string;
  clarificationQuestion?: string;
  rationale: string;
}

export interface IntentRouter {
  classify(
    input: IntentClassificationInput,
    signal?: AbortSignal
  ): Promise<IntentClassificationResult>;
}
