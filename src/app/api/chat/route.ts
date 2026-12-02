import { convertToModelMessages, type UIMessage } from "ai";
import { getServerEnv, getProviderReadiness } from "@/lib/ai/config";
import { prepareConversationContext } from "@/lib/ai/context/context-manager";
import { ProviderError } from "@/lib/ai/errors";
import { buildAistaSystemPrompt } from "@/lib/ai/prompts/system-prompt";
import { groqChatAdapter } from "@/lib/ai/providers/chat/groq.adapter";
import type { ChatTurnMessage } from "@/lib/ai/providers/chat/types";
import { resolveAllowlistedChatModel } from "@/lib/ai/registry/models";
import { createStableId } from "@/lib/persistence/thread-helpers";
import {
  acquireDistributedQuotaLease,
  reconcileUsageEvent,
} from "@/lib/security/distributed-quota";
import {
  assertAiEndpointAuthorized,
  getClientRateLimitKey,
  uiChatRequestSchema,
} from "@/lib/security/guards";
import {
  buildErrorJsonResponse,
  parseValidatedJsonBody,
} from "@/lib/security/route-helpers";
import { getVerifiedServerAuth } from "@/lib/supabase/auth";

export const maxDuration = 120;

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
  const requestId = createStableId("chatreq");
  let releaseLeaseSlot: () => void = () => {};
  let rollbackLeaseDaily: () => Promise<void> = async () => {};
  let subjectKey = "ip:local-client";
  let authUserId: string | null = null;
  let modelIdUsed = "unknown";
  let streamHandedOff = false;

  try {
    assertAiEndpointAuthorized(req);

    const validatedData = await parseValidatedJsonBody(req, uiChatRequestSchema, {
      sizeErrorMessage: "Request payload exceeds the 128 KB size limit.",
      invalidShapeMessage: "Invalid chat request structure or message length.",
    });

    const { messages, modelId, explicitImageMode } = validatedData;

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

    const auth = await getVerifiedServerAuth();
    if (
      !auth &&
      (env.NODE_ENV === "production" || env.AISTA_REQUIRE_AUTH_FOR_AI)
    ) {
      throw new ProviderError({
        code: "INVALID_CREDENTIALS",
        statusCode: 401,
        message: "Authentication required to run AI conversations.",
        retryable: false,
      });
    }

    authUserId = auth?.user.id ?? null;
    subjectKey = authUserId
      ? `user:${authUserId}`
      : `ip:${getClientRateLimitKey(req)}`;

    const modelSpec = resolveAllowlistedChatModel(modelId, readiness);
    if (!modelSpec) {
      throw new ProviderError({
        code: "INVALID_INPUT",
        message: "The requested model is not configured or allowlisted.",
        retryable: false,
      });
    }
    modelIdUsed = modelSpec.id;

    const lease = await acquireDistributedQuotaLease({
      category: "chat",
      subjectKey,
      requestId,
    });
    releaseLeaseSlot = () => {
      void lease.releaseSlot();
    };
    rollbackLeaseDaily = lease.rollbackDaily;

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

    streamHandedOff = true;
    return groqChatAdapter.createStreamingUiResponse({
      modelSpec,
      systemPrompt,
      messages: normalizedTurns,
      originalMessages: originalUiMessages,
      maxOutputTokens: prepared.stats.reservedOutputTokens,
      signal: req.signal,
      onCleanup: releaseLeaseSlot,
      onFinalize: (summary) => {
        if (summary.outcome === "cancelled") {
          void rollbackLeaseDaily();
        }
        void reconcileUsageEvent({
          requestId,
          userId: authUserId,
          subjectKey,
          category: "chat",
          provider: "groq",
          model: modelSpec.id,
          outcome: summary.outcome,
          inputTokens: summary.inputTokens ?? null,
          outputTokens: summary.outputTokens ?? null,
          durationMs: summary.durationMs,
          measurementSource:
            summary.inputTokens !== undefined ||
            summary.outputTokens !== undefined
              ? "provider_reported"
              : "unavailable",
        });
      },
    });
  } catch (error) {
    if (!streamHandedOff) {
      releaseLeaseSlot();
      if (
        error instanceof ProviderError &&
        (error.code === "INVALID_INPUT" ||
          error.code === "MISSING_CREDENTIALS" ||
          error.code === "INVALID_CREDENTIALS" ||
          error.code === "ABORTED")
      ) {
        await rollbackLeaseDaily();
      }
      if (
        error instanceof ProviderError &&
        error.code === "RATE_LIMITED" &&
        modelIdUsed !== "unknown"
      ) {
        await reconcileUsageEvent({
          requestId,
          userId: authUserId,
          subjectKey,
          category: "chat",
          provider: "groq",
          model: modelIdUsed,
          outcome: "rate_limited",
          measurementSource: "unavailable",
        });
      }
    }
    return buildErrorJsonResponse(error, "Unable to complete chat request.");
  }
}
