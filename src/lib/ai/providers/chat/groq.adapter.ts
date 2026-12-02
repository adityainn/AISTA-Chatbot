import { createGroq } from "@ai-sdk/groq";
import { streamText, type UIMessage } from "ai";
import { getServerEnv } from "@/lib/ai/config";
import {
  normalizeProviderError,
  ProviderError,
  sanitizeErrorForClient,
} from "@/lib/ai/errors";
import type {
  ChatCompletionRequest,
  ChatProvider,
} from "@/lib/ai/providers/chat/types";
import type { ChatModelSpec } from "@/lib/ai/registry/models";
import type { StreamEvent, UsageMetadata } from "@/types/ai";

/**
 * Production-oriented Groq chat provider powered by Vercel AI SDK and @ai-sdk/groq.
 * Distinguishes first-token timeout from inter-chunk stall and total response timeout.
 */

export const GROQ_STREAM_TIMEOUT_POLICY = {
  firstChunkMs: 15_000,
  chunkMs: 25_000,
  totalMs: 120_000,
} as const;

export interface GroqStreamFinalizeSummary {
  outcome: "success" | "cancelled" | "failed";
  inputTokens?: number;
  outputTokens?: number;
  durationMs: number;
}

export interface GroqUiStreamOptions {
  modelSpec: ChatModelSpec;
  systemPrompt: string;
  messages: ChatCompletionRequest["messages"];
  originalMessages?: UIMessage[];
  maxOutputTokens: number;
  signal?: AbortSignal;
  onCleanup?: () => void;
  onFinalize?: (summary: GroqStreamFinalizeSummary) => void | Promise<void>;
}

export class GroqChatAdapter implements ChatProvider {
  public readonly providerId = "groq";
  public readonly providerName = "Groq";
  public readonly supportsStreaming = true;

  public isConfigured(): boolean {
    const env = getServerEnv();
    return Boolean(env.GROQ_API_KEY);
  }

  private getClient() {
    const env = getServerEnv();
    if (!env.GROQ_API_KEY) {
      throw new ProviderError({
        code: "MISSING_CREDENTIALS",
        providerId: this.providerId,
        message:
          "Groq API key is missing. Set GROQ_API_KEY in .env.local to enable real chat.",
        retryable: false,
      });
    }
    return createGroq({
      apiKey: env.GROQ_API_KEY,
    });
  }

  private buildProviderOptions(modelSpec: ChatModelSpec) {
    if (!modelSpec.reasoningEffort) {
      return undefined;
    }
    return {
      groq: {
        reasoningFormat: "parsed" as const,
        reasoningEffort: modelSpec.reasoningEffort,
      },
    };
  }

  /**
   * Executes streaming inference and returns a Vercel AI SDK UI message Response.
   */
  public createStreamingUiResponse(options: GroqUiStreamOptions): Response {
    const groqClient = this.getClient();
    const requestStartedMs = performance.now();
    let firstProviderTokenMs: number | undefined;
    let firstChunkTimestampMs: number | undefined;
    let cleanedUp = false;
    let finalized = false;
    let capturedUsage: { inputTokens?: number; outputTokens?: number } = {};

    const cleanupOnce = () => {
      if (!cleanedUp) {
        cleanedUp = true;
        options.onCleanup?.();
      }
    };

    const finalizeOnce = (outcome: GroqStreamFinalizeSummary["outcome"]) => {
      if (finalized) return;
      finalized = true;
      const durationMs = Math.max(1, Math.round(performance.now() - requestStartedMs));
      void options.onFinalize?.({
        outcome,
        inputTokens: capturedUsage.inputTokens,
        outputTokens: capturedUsage.outputTokens,
        durationMs,
      });
    };

    if (options.signal) {
      if (options.signal.aborted) {
        cleanupOnce();
        finalizeOnce("cancelled");
        throw new ProviderError({
          code: "ABORTED",
          providerId: this.providerId,
          message: "Request was aborted before execution.",
          retryable: false,
        });
      }
      options.signal.addEventListener(
        "abort",
        () => {
          cleanupOnce();
          finalizeOnce("cancelled");
        },
        { once: true }
      );
    }

    const result = streamText({
      model: groqClient(options.modelSpec.id),
      system: options.systemPrompt,
      messages: options.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      maxOutputTokens: options.maxOutputTokens,
      // Never auto-retry 401/429 in streaming path; errors surface immediately to UI.
      maxRetries: 0,
      abortSignal: options.signal,
      timeout: GROQ_STREAM_TIMEOUT_POLICY,
      providerOptions: this.buildProviderOptions(options.modelSpec),
      onChunk: ({ chunk }) => {
        if (
          firstProviderTokenMs === undefined &&
          (chunk.type === "text-delta" || chunk.type === "reasoning-delta")
        ) {
          const now = performance.now();
          firstChunkTimestampMs = now;
          firstProviderTokenMs = Math.max(1, Math.round(now - requestStartedMs));
        }
      },
      onAbort: () => {
        cleanupOnce();
        finalizeOnce("cancelled");
      },
      onError: () => {
        cleanupOnce();
        finalizeOnce("failed");
      },
    });

    return result.toUIMessageStreamResponse({
      originalMessages: options.originalMessages,
      sendReasoning: true,
      headers: {
        "Cache-Control": "no-store, no-transform",
      },
      messageMetadata: ({ part }): UsageMetadata | undefined => {
        if (part.type === "start") {
          return {
            providerId: this.providerId,
            modelId: options.modelSpec.id,
            measured: false,
          };
        }

        if (part.type === "finish") {
          const finishedAtMs = performance.now();
          const totalDurationMs = Math.max(
            1,
            Math.round(finishedAtMs - requestStartedMs)
          );
          const outputTokens = part.totalUsage.outputTokens;
          const inputTokens = part.totalUsage.inputTokens;
          capturedUsage = { inputTokens, outputTokens };

          const streamWindowSeconds = firstChunkTimestampMs
            ? Math.max((finishedAtMs - firstChunkTimestampMs) / 1000, 0.05)
            : totalDurationMs / 1000;

          const tokensPerSecond =
            typeof outputTokens === "number" && outputTokens > 0
              ? Math.round((outputTokens / streamWindowSeconds) * 10) / 10
              : undefined;

          return {
            providerId: this.providerId,
            modelId: options.modelSpec.id,
            providerTtftMs: firstProviderTokenMs,
            ttftMs: firstProviderTokenMs,
            totalDurationMs,
            inputTokens,
            outputTokens,
            promptTokens: inputTokens,
            completionTokens: outputTokens,
            tokensPerSecond,
            finishReason: part.finishReason,
            cancelled: false,
            measured: true,
          };
        }

        return undefined;
      },
      onEnd: () => {
        cleanupOnce();
        finalizeOnce("success");
      },
      onError: (error) => {
        cleanupOnce();
        finalizeOnce("failed");
        const safe = sanitizeErrorForClient(
          normalizeProviderError(error, this.providerId)
        );
        return JSON.stringify(safe);
      },
    });
  }

  /**
   * Provider-agnostic AsyncIterable stream implementation for non-HTTP callers/tests.
   */
  public async *streamChat(
    request: ChatCompletionRequest
  ): AsyncIterable<StreamEvent> {
    if (request.signal?.aborted) {
      throw new ProviderError({
        code: "ABORTED",
        providerId: this.providerId,
        message: "Request was aborted before execution.",
        retryable: false,
      });
    }

    const groqClient = this.getClient();
    const requestStartedMs = performance.now();
    let firstTokenMs: number | undefined;

    yield { type: "status", status: "streaming" };

    try {
      const result = streamText({
        model: groqClient(request.modelId),
        system: request.systemPrompt,
        messages: request.messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
        temperature: request.temperature,
        maxOutputTokens: request.maxOutputTokens,
        maxRetries: 0,
        abortSignal: request.signal,
        timeout: GROQ_STREAM_TIMEOUT_POLICY,
      });

      for await (const part of result.fullStream) {
        if (part.type === "text-delta") {
          if (firstTokenMs === undefined) {
            firstTokenMs = Math.max(
              1,
              Math.round(performance.now() - requestStartedMs)
            );
          }
          yield { type: "token", text: part.text };
        } else if (part.type === "reasoning-delta") {
          yield { type: "reasoning", text: part.text };
        } else if (part.type === "finish") {
          const totalDurationMs = Math.max(
            1,
            Math.round(performance.now() - requestStartedMs)
          );
          const outputTokens = part.totalUsage.outputTokens;
          const inputTokens = part.totalUsage.inputTokens;
          yield {
            type: "metadata",
            usage: {
              providerId: this.providerId,
              modelId: request.modelId,
              providerTtftMs: firstTokenMs,
              ttftMs: firstTokenMs,
              totalDurationMs,
              inputTokens,
              outputTokens,
              promptTokens: inputTokens,
              completionTokens: outputTokens,
              finishReason: part.finishReason,
              measured: true,
            },
          };
        } else if (part.type === "error") {
          const normalized = normalizeProviderError(part.error, this.providerId);
          yield {
            type: "error",
            code: normalized.code,
            message: normalized.message,
            retryable: normalized.retryable,
          };
        }
      }

      yield { type: "done" };
    } catch (error) {
      throw normalizeProviderError(error, this.providerId);
    }
  }
}

export const groqChatAdapter = new GroqChatAdapter();
