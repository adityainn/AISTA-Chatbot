import type { ChatStatus, UIMessage } from "ai";
import type { SanitizedClientError } from "@/lib/ai/errors";
import { extractMessagePlainText } from "@/lib/persistence/thread-helpers";
import type { MessagePart, UnifiedMessage, UsageMetadata } from "@/types/ai";

/**
 * Maps between AISTA's provider-agnostic UnifiedMessage format and Vercel AI SDK UIMessage.
 */
export function toAiSdkUiMessages(messages: readonly UnifiedMessage[]): UIMessage[] {
  return messages.map((msg) => {
    const parts: UIMessage["parts"] = [];

    for (const part of msg.parts) {
      if (part.kind === "reasoning" && part.text) {
        parts.push({ type: "reasoning", text: part.text });
      } else if (part.kind === "text" && part.text) {
        parts.push({ type: "text", text: part.text });
      } else if (part.kind === "code") {
        parts.push({
          type: "text",
          text: `\`\`\`${part.language}\n${part.code}\n\`\`\``,
        });
      } else if (part.kind === "image" && part.status === "ready") {
        const promptSummary = part.effectivePrompt ?? part.prompt;
        parts.push({
          type: "text",
          text: `[AISTA Image Context] Generated image (${
            part.style ?? "Default"
          }, ${part.aspectRatio ?? "1:1"}): ${promptSummary}`,
        });
      }
    }

    if (parts.length === 0) {
      const fallback = extractMessagePlainText(msg);
      if (fallback) {
        parts.push({
          type: "text",
          text:
            msg.parts.some((p) => p.kind === "image")
              ? `[AISTA Image Context] ${fallback}`
              : fallback,
        });
      }
    }

    return {
      id: msg.id,
      role: msg.role,
      parts,
      metadata: msg.usage,
    };
  });
}

function isUsageMetadata(value: unknown): value is UsageMetadata {
  return Boolean(
    value &&
      typeof value === "object" &&
      "measured" in value &&
      typeof (value as UsageMetadata).measured === "boolean"
  );
}

export function fromAiSdkUiMessages(options: {
  threadId: string;
  aiMessages: readonly UIMessage[];
  existingMessages?: readonly UnifiedMessage[];
  activeStatus?: ChatStatus;
  stoppedMessageIds?: ReadonlySet<string>;
  clientTelemetryByMessageId?: Record<string, Partial<UsageMetadata>>;
}): UnifiedMessage[] {
  const existingMap = new Map(
    (options.existingMessages ?? []).map((m) => [m.id, m])
  );

  return options.aiMessages.map((msg, idx) => {
    const existing = existingMap.get(msg.id);
    const isLast = idx === options.aiMessages.length - 1;
    const isStreamingNow =
      isLast &&
      msg.role === "assistant" &&
      (options.activeStatus === "submitted" ||
        options.activeStatus === "streaming");

    const parts: MessagePart[] = [];
    let textBuffer = "";
    let reasoningBuffer = "";

    for (const part of msg.parts) {
      if (part.type === "reasoning" && typeof part.text === "string") {
        reasoningBuffer += part.text;
      } else if (part.type === "text" && typeof part.text === "string") {
        if (part.text.startsWith("[AISTA Image Context]")) {
          continue;
        }
        textBuffer += part.text;
      }
    }

    if (reasoningBuffer.trim().length > 0) {
      parts.push({ kind: "reasoning", text: reasoningBuffer });
    }
    if (textBuffer.length > 0) {
      parts.push({ kind: "text", text: textBuffer });
    }

    // Preserve any existing image or clarification parts if present on persisted messages.
    if (existing) {
      for (const existingPart of existing.parts) {
        if (
          existingPart.kind === "image" ||
          existingPart.kind === "clarification"
        ) {
          parts.push(existingPart);
        }
      }
    }

    const serverMeta = isUsageMetadata(msg.metadata) ? msg.metadata : undefined;
    const clientMeta = options.clientTelemetryByMessageId?.[msg.id];
    const wasStopped = options.stoppedMessageIds?.has(msg.id) ?? false;

    const mergedUsage: UsageMetadata | undefined =
      serverMeta || clientMeta
        ? {
            ...(existing?.usage ?? { measured: false }),
            ...(serverMeta ?? {}),
            ...(clientMeta ?? {}),
            ttftMs:
              clientMeta?.clientVisibleTtftMs ??
              serverMeta?.providerTtftMs ??
              existing?.usage?.ttftMs,
            cancelled: wasStopped || serverMeta?.cancelled || false,
            measured: Boolean(serverMeta?.measured || clientMeta?.measured),
          }
        : existing?.usage;

    let status: UnifiedMessage["status"] = "completed";
    if (isStreamingNow) {
      status =
        options.activeStatus === "submitted" ? "routing" : "streaming";
    } else if (wasStopped) {
      status = "aborted";
    } else if (
      existing?.status === "error" ||
      existing?.status === "aborted" ||
      existing?.status === "generating_image"
    ) {
      status = existing.status;
    }

    return {
      id: msg.id,
      threadId: options.threadId,
      role: msg.role,
      parts,
      status,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      usage: mergedUsage,
      ...(existing?.error ? { error: existing.error } : {}),
    };
  });
}

/**
 * Safely parses structured JSON error payloads returned from /api/chat or AI SDK stream errors.
 */
export function parseSanitizedStreamError(
  error: Error | undefined
): SanitizedClientError | null {
  if (!error) {
    return null;
  }

  const raw = error.message?.trim();
  if (!raw) {
    return {
      code: "INTERNAL_ERROR",
      message: "Unable to complete the AI response. Please retry.",
      retryable: true,
    };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<SanitizedClientError>;
    if (typeof parsed.message === "string" && typeof parsed.code === "string") {
      return {
        code: parsed.code,
        message: parsed.message,
        retryable: typeof parsed.retryable === "boolean" ? parsed.retryable : true,
        retryAfterSeconds:
          typeof parsed.retryAfterSeconds === "number"
            ? parsed.retryAfterSeconds
            : undefined,
      };
    }
  } catch {
    // Non-JSON error message; fall through safely.
  }

  // Strip potentially noisy prefixes without exposing stack details.
  return {
    code: "PROVIDER_UNAVAILABLE",
    message: raw.length > 280 ? `${raw.slice(0, 277)}...` : raw,
    retryable: true,
  };
}
