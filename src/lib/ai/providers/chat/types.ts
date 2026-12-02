import type { StreamEvent } from "@/types/ai";

/**
 * Provider-agnostic conversational LLM interface.
 * Concrete provider adapters (Groq, Gemini, Ollama) implement this contract.
 */

export interface ChatTurnMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatCompletionRequest {
  modelId: string;
  systemPrompt?: string;
  messages: ChatTurnMessage[];
  temperature?: number;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}

export interface ChatProvider {
  readonly providerId: string;
  readonly providerName: string;
  readonly supportsStreaming: boolean;
  isConfigured(): boolean;
  streamChat(request: ChatCompletionRequest): AsyncIterable<StreamEvent>;
}
