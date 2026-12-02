import type { SanitizedClientError } from "@/lib/ai/errors";
import type { IntentClassificationResult } from "@/lib/ai/router/types";
import { extractMessagePlainText } from "@/lib/persistence/thread-helpers";
import type {
  DailyImageLocalUsage,
  ImageAspectRatio,
  ImagePart,
  ImageStylePreset,
  UnifiedMessage,
} from "@/types/ai";

export interface GenerateImageApiResponse {
  imageId: string;
  providerId: string;
  modelId: string;
  originalPrompt: string;
  effectivePrompt: string;
  style: ImageStylePreset;
  aspectRatio: ImageAspectRatio;
  mimeType: NonNullable<ImagePart["mimeType"]>;
  base64Data: string;
  dataUrl: string;
  width: number;
  height: number;
  steps?: number;
  seed?: number;
  durationMs: number;
  estimatedNeurons: number;
  dailyImageLocalUsage?: DailyImageLocalUsage;
  createdAt: string;
}

export class ClientApiError extends Error {
  public readonly code: string;
  public readonly retryable: boolean;
  public readonly statusCode: number;
  public readonly retryAfterSeconds?: number;

  constructor(options: {
    code: string;
    message: string;
    retryable: boolean;
    statusCode: number;
    retryAfterSeconds?: number;
  }) {
    super(options.message);
    this.name = "ClientApiError";
    this.code = options.code;
    this.retryable = options.retryable;
    this.statusCode = options.statusCode;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export async function parseClientApiErrorResponse(
  response: Response,
  fallbackMessage: string
): Promise<ClientApiError> {
  try {
    const raw = await response.text();
    if (raw.trim()) {
      const parsed = JSON.parse(raw) as Partial<SanitizedClientError>;
      if (typeof parsed.message === "string" && parsed.message.trim()) {
        return new ClientApiError({
          code:
            typeof parsed.code === "string" ? parsed.code : "PROVIDER_UNAVAILABLE",
          message: parsed.message,
          retryable:
            typeof parsed.retryable === "boolean"
              ? parsed.retryable
              : response.status >= 500 || response.status === 429,
          statusCode: response.status,
          retryAfterSeconds:
            typeof parsed.retryAfterSeconds === "number"
              ? parsed.retryAfterSeconds
              : undefined,
        });
      }
    }
  } catch {
    // Fall back to sanitized generic message.
  }

  return new ClientApiError({
    code: response.status === 429 ? "RATE_LIMITED" : "PROVIDER_UNAVAILABLE",
    message: fallbackMessage,
    retryable: response.status >= 500 || response.status === 429,
    statusCode: response.status,
  });
}

export function buildCompactRecentMessages(
  messages: readonly UnifiedMessage[],
  limit = 6
): Array<{ role: "user" | "assistant" | "system"; content: string }> {
  return messages
    .slice(-limit)
    .map((message) => {
      const content = extractMessagePlainText(message).trim();
      if (!content) {
        return null;
      }
      return {
        role: message.role,
        content: content.length > 1_200 ? content.slice(-1_200) : content,
      };
    })
    .filter(
      (
        item
      ): item is { role: "user" | "assistant" | "system"; content: string } =>
        item !== null
    );
}

export async function classifyIntentRequest(options: {
  prompt: string;
  explicitImageMode?: boolean;
  recentMessages?: Array<{
    role: "user" | "assistant" | "system";
    content: string;
  }>;
  signal?: AbortSignal;
}): Promise<IntentClassificationResult> {
  const response = await fetch("/api/intent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: options.prompt,
      explicitImageMode: Boolean(options.explicitImageMode),
      recentMessages: options.recentMessages,
    }),
    signal: options.signal,
  });

  if (!response.ok) {
    throw await parseClientApiErrorResponse(
      response,
      "Unable to route request intent."
    );
  }

  return (await response.json()) as IntentClassificationResult;
}

export async function generateImageRequest(options: {
  prompt: string;
  modelId?: string;
  style?: ImageStylePreset;
  aspectRatio?: ImageAspectRatio;
  steps?: number;
  seed?: number;
  signal?: AbortSignal;
}): Promise<GenerateImageApiResponse> {
  const response = await fetch("/api/images", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: options.prompt,
      modelId: options.modelId,
      style: options.style,
      aspectRatio: options.aspectRatio,
      steps: options.steps,
      seed: options.seed,
    }),
    signal: options.signal,
  });

  if (!response.ok) {
    throw await parseClientApiErrorResponse(
      response,
      "Unable to generate image. Check configuration and try again."
    );
  }

  return (await response.json()) as GenerateImageApiResponse;
}
