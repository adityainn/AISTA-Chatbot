import { convertToModelMessages, type UIMessage } from "ai";
import { getServerEnv, getProviderReadiness } from "@/lib/ai/config";
import { prepareConversationContext } from "@/lib/ai/context/context-manager";
import { ProviderError } from "@/lib/ai/errors";
import { buildAistaSystemPrompt } from "@/lib/ai/prompts/system-prompt";
import { groqChatAdapter } from "@/lib/ai/providers/chat/groq.adapter";
import type { ChatTurnMessage } from "@/lib/ai/providers/chat/types";
import { resolveAllowlistedChatModel } from "@/lib/ai/registry/models";
import {
  assertAiEndpointAuthorized,
  getClientRateLimitKey,
  uiChatRequestSchema,
} from "@/lib/security/guards";
import {
  buildErrorJsonResponse,
  createConfigurableRateLimiter,
  parseValidatedJsonBody,
} from "@/lib/security/route-helpers";

export const maxDuration = 120;

const getRateLimiter = createConfigurableRateLimiter({
  defaultRpm: 20,
  maxConcurrentStreams: 3,
});

function extractTextFromUiMessage(message: {
  role: "user" | "assistant" | "system";
  parts?: Array<{ type: string; text?: string }>;
  content?: string;
}): string {
  if (Array.isArray(message.parts)) {
    const text = message.parts
      .filter((p) => p.type === "text" && typeof p.text === "string")
      .map((p) => p.text as string)
      .join("");
    if (text.trim().length > 0) {
      return text;
    }
  }
  return typeof message.content === "string" ? message.content : "";
}

export async function POST(req: Request): Promise<Response> {
  let releaseSlot: () => void = () => {};

  try {
    assertAiEndpointAuthorized(req);

    const validatedData = await parseValidatedJsonBody(req, uiChatRequestSchema, {
      sizeErrorMessage: "Request payload exceeds the 128 KB size limit.",
      invalidShapeMessage: "Invalid chat request structure or message length.",
    });

    const { messages, modelId, explicitImageMode } = validatedData;

    // Never forward explicit image generation requests to Groq chat models.
    if (explicitImageMode) {
      throw new ProviderError({
        code: "UNSUPPORTED_CAPABILITY",
        message:
          "Image generation requests must be routed to /api/images rather than /api/chat.",
        retryable: false,
      });
    }

    const env = getServerEnv();
    const readiness = getProviderReadiness();

    if (!readiness.groqChatConfigured) {
      throw new ProviderError({
        code: "MISSING_CREDENTIALS",
        providerId: "groq",
        message:
          "Groq API credentials are not configured. Add GROQ_API_KEY to .env.local and restart the server.",
        retryable: false,
      });
    }

    const modelSpec = resolveAllowlistedChatModel(modelId, readiness);
    if (!modelSpec) {
      throw new ProviderError({
        code: "INVALID_INPUT",
        message: "The requested model is not configured or allowlisted.",
        retryable: false,
      });
    }

    const clientKey = getClientRateLimitKey(req);
    const limiter = getRateLimiter(env.AISTA_RATE_LIMIT_RPM);
    const rateCheck = await limiter.check(clientKey);
    if (!rateCheck.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((rateCheck.resetAtMs - Date.now()) / 1000)
      );
      throw new ProviderError({
        code: "RATE_LIMITED",
        retryAfterSeconds,
        message: `Local rate limit exceeded (${env.AISTA_RATE_LIMIT_RPM} requests/min). Please wait ~${retryAfterSeconds}s.`,
        retryable: true,
      });
    }

    const slot = limiter.acquireConcurrentSlot(clientKey);
    if (!slot.allowed) {
      throw new ProviderError({
        code: "RATE_LIMITED",
        message:
          "Too many concurrent generations in progress. Stop an active stream or wait for it to finish.",
        retryable: true,
      });
    }
    releaseSlot = slot.release;

    // Normalize UIMessages to text-only chronological turns for context budgeting.
    const rawTurns: ChatTurnMessage[] = messages.map((msg) => ({
      role: msg.role,
      content: extractTextFromUiMessage(msg),
    }));

    const systemPrompt = buildAistaSystemPrompt({
      model: modelSpec,
      webSearchEnabled: false,
      imageGenerationEnabled: false,
    });

    const prepared = prepareConversationContext({
      messages: rawTurns,
      systemPrompt,
      modelSpec,
      maxInputTokensOverride: env.GROQ_MAX_INPUT_TOKENS,
      maxOutputTokensOverride: env.GROQ_MAX_OUTPUT_TOKENS,
    });

    // Convert prepared turns through official Vercel AI SDK message converter.
    const textOnlyUiMessages: Array<Omit<UIMessage, "id">> =
      prepared.messages.map((turn) => ({
        role: turn.role,
        parts: [{ type: "text", text: turn.content }],
      }));
    const modelMessages = await convertToModelMessages(textOnlyUiMessages);

    const normalizedTurns: ChatTurnMessage[] = modelMessages.map((msg) => ({
      role:
        msg.role === "assistant"
          ? "assistant"
          : msg.role === "system"
            ? "system"
            : "user",
      content:
        typeof msg.content === "string"
          ? msg.content
          : msg.content
              .filter((p) => p.type === "text")
              .map((p) => p.text)
              .join(""),
    }));

    const originalUiMessages: UIMessage[] = messages.map((m, idx) => ({
      id: m.id ?? `msg_${idx}`,
      role: m.role,
      parts: [{ type: "text", text: extractTextFromUiMessage(m) }],
    }));

    return groqChatAdapter.createStreamingUiResponse({
      modelSpec,
      systemPrompt,
      messages: normalizedTurns,
      originalMessages: originalUiMessages,
      maxOutputTokens: prepared.stats.reservedOutputTokens,
      signal: req.signal,
      onCleanup: releaseSlot,
    });
  } catch (error) {
    releaseSlot();
    return buildErrorJsonResponse(error, "Unable to complete chat request.");
  }
}
