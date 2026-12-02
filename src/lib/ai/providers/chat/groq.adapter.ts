import { getServerEnv } from "@/lib/ai/config";
import { ProviderError } from "@/lib/ai/errors";
import type {
  ChatCompletionRequest,
  ChatProvider,
} from "@/lib/ai/providers/chat/types";
import type { StreamEvent } from "@/types/ai";

/**
 * Groq conversational provider boundary (Milestone A skeleton).
 * Real Vercel AI SDK streaming execution is scheduled for Milestone C.
 */
export class GroqChatAdapter implements ChatProvider {
  public readonly providerId = "groq";
  public readonly providerName = "Groq";
  public readonly supportsStreaming = true;

  public isConfigured(): boolean {
    const env = getServerEnv();
    return Boolean(env.GROQ_API_KEY);
  }

  public async *streamChat(
    request: ChatCompletionRequest
  ): AsyncIterable<StreamEvent> {
    if (!this.isConfigured()) {
      throw new ProviderError({
        code: "MISSING_CREDENTIALS",
        providerId: this.providerId,
        message:
          "Groq API credentials are not configured. Set GROQ_API_KEY in .env.local.",
      });
    }

    if (request.signal?.aborted) {
      throw new ProviderError({
        code: "ABORTED",
        providerId: this.providerId,
        message: "Request was aborted before execution.",
      });
    }

    throw new ProviderError({
      code: "NOT_IMPLEMENTED",
      providerId: this.providerId,
      message:
        "Chat inference is not active during Milestone A. Real streaming activates in Milestone C.",
      retryable: false,
    });
  }
}
