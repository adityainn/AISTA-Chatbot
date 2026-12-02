import { ProviderError } from "@/lib/ai/errors";
import type { ChatTurnMessage } from "@/lib/ai/providers/chat/types";
import type { ChatModelSpec } from "@/lib/ai/registry/models";

/**
 * Multi-turn conversation context management.
 * Preserves chronological order, keeps system instructions separate,
 * guarantees retention of the latest user turn, and reserves output capacity.
 */

export interface ContextPreparationInput {
  messages: ChatTurnMessage[];
  systemPrompt: string;
  modelSpec: ChatModelSpec;
  maxInputTokensOverride?: number;
  maxOutputTokensOverride?: number;
}

export interface ContextBudgetStats {
  contextWindowTokens: number;
  reservedOutputTokens: number;
  effectiveInputBudgetTokens: number;
  estimatedSystemTokens: number;
  estimatedInputTokens: number;
  retainedMessageCount: number;
  droppedMessageCount: number;
}

export interface PreparedContextResult {
  messages: ChatTurnMessage[];
  stats: ContextBudgetStats;
}

/**
 * Conservative character-based token estimate (~3.5 chars/token + message framing).
 */
export function estimateTextTokens(text: string): number {
  if (!text) {
    return 0;
  }
  return Math.ceil(text.length / 3.5) + 4;
}

export function prepareConversationContext(
  input: ContextPreparationInput
): PreparedContextResult {
  const cleanMessages = input.messages
    .map((m) => ({
      role: m.role,
      content: m.content.trim(),
    }))
    .filter((m) => m.role !== "system" && m.content.length > 0);

  if (cleanMessages.length === 0) {
    throw new ProviderError({
      code: "INVALID_INPUT",
      message: "At least one non-empty message is required.",
      retryable: false,
    });
  }

  const latestMessage = cleanMessages[cleanMessages.length - 1];
  if (!latestMessage || latestMessage.role !== "user") {
    throw new ProviderError({
      code: "INVALID_INPUT",
      message: "The latest message in the conversation must be a user message.",
      retryable: false,
    });
  }

  const reservedOutputTokens = Math.min(
    input.maxOutputTokensOverride ?? input.modelSpec.defaultOutputCapTokens,
    input.modelSpec.maxCompletionTokens
  );

  const maxContextInputAllowed = Math.max(
    1_024,
    input.modelSpec.contextWindowTokens - reservedOutputTokens
  );

  const configuredInputCeiling =
    input.maxInputTokensOverride ?? input.modelSpec.defaultInputBudgetTokens;

  const effectiveInputBudgetTokens = Math.min(
    configuredInputCeiling,
    maxContextInputAllowed
  );

  const estimatedSystemTokens = estimateTextTokens(input.systemPrompt);
  const latestTokens = estimateTextTokens(latestMessage.content);

  if (estimatedSystemTokens + latestTokens > effectiveInputBudgetTokens) {
    throw new ProviderError({
      code: "INVALID_INPUT",
      message:
        "Your current message exceeds the configured input token budget. Please shorten the prompt and try again.",
      retryable: false,
    });
  }

  let runningTokens = estimatedSystemTokens + latestTokens;
  const retainedHistory: ChatTurnMessage[] = [];

  for (let i = cleanMessages.length - 2; i >= 0; i -= 1) {
    const candidate = cleanMessages[i];
    if (!candidate) {
      continue;
    }
    const candidateTokens = estimateTextTokens(candidate.content);
    if (runningTokens + candidateTokens > effectiveInputBudgetTokens) {
      break;
    }
    runningTokens += candidateTokens;
    retainedHistory.unshift(candidate);
  }

  const finalMessages = [...retainedHistory, latestMessage];

  return {
    messages: finalMessages,
    stats: {
      contextWindowTokens: input.modelSpec.contextWindowTokens,
      reservedOutputTokens,
      effectiveInputBudgetTokens,
      estimatedSystemTokens,
      estimatedInputTokens: runningTokens,
      retainedMessageCount: finalMessages.length,
      droppedMessageCount: cleanMessages.length - finalMessages.length,
    },
  };
}
