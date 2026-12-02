import type { ChatTurnMessage } from "@/lib/ai/providers/chat/types";

/**
 * Unified multimodal intent routing contracts.
 * Determines whether a turn routes to conversational AI, image generation,
 * or asks a concise clarification when intent is ambiguous.
 */

export type IntentRoute = "chat" | "image_generation" | "clarify";

export interface IntentClassificationInput {
  prompt: string;
  explicitImageMode?: boolean;
  recentMessages?: ChatTurnMessage[];
}

export interface IntentClassificationResult {
  route: IntentRoute;
  confidence: "explicit" | "high" | "ambiguous";
  refinedImagePrompt?: string;
  clarificationQuestion?: string;
  rationale: string;
  classifierUsed: "explicit_mode" | "fast_path" | "groq_classifier" | "heuristic_fallback";
  routingDurationMs: number;
}

export interface IntentRouter {
  classify(
    input: IntentClassificationInput,
    signal?: AbortSignal
  ): Promise<IntentClassificationResult>;
}
