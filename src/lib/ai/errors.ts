import { APICallError, LoadAPIKeyError } from "ai";

/**
 * Normalized provider and orchestration error handling.
 * Prevents raw upstream headers, tokens, or stack traces from leaking to clients.
 */

export type ProviderErrorCode =
  | "MISSING_CREDENTIALS"
  | "INVALID_CREDENTIALS"
  | "PROVIDER_UNAVAILABLE"
  | "RATE_LIMITED"
  | "INVALID_INPUT"
  | "TIMEOUT"
  | "ABORTED"
  | "PUBLIC_ACCESS_DISABLED"
  | "UNSUPPORTED_CAPABILITY"
  | "NOT_IMPLEMENTED"
  | "INTERNAL_ERROR";

export interface SanitizedClientError {
  code: ProviderErrorCode;
  message: string;
  retryable: boolean;
  retryAfterSeconds?: number;
}

export class ProviderError extends Error {
  public readonly code: ProviderErrorCode;
  public readonly statusCode: number;
  public readonly retryable: boolean;
  public readonly providerId?: string;
  public readonly retryAfterSeconds?: number;

  constructor(options: {
    code: ProviderErrorCode;
    message: string;
    statusCode?: number;
    retryable?: boolean;
    providerId?: string;
    retryAfterSeconds?: number;
    cause?: unknown;
  }) {
    super(options.message, { cause: options.cause });
    this.name = "ProviderError";
    this.code = options.code;
    this.statusCode = options.statusCode ?? defaultStatusForCode(options.code);
    this.retryable = options.retryable ?? isCodeRetryable(options.code);
    this.providerId = options.providerId;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

function defaultStatusForCode(code: ProviderErrorCode): number {
  switch (code) {
    case "INVALID_INPUT":
      return 400;
    case "INVALID_CREDENTIALS":
      return 401;
    case "PUBLIC_ACCESS_DISABLED":
      return 403;
    case "RATE_LIMITED":
      return 429;
    case "ABORTED":
      return 499;
    case "UNSUPPORTED_CAPABILITY":
    case "NOT_IMPLEMENTED":
      return 501;
    case "MISSING_CREDENTIALS":
    case "PROVIDER_UNAVAILABLE":
      return 503;
    case "TIMEOUT":
      return 504;
    default:
      return 500;
  }
}

function isCodeRetryable(code: ProviderErrorCode): boolean {
  return (
    code === "RATE_LIMITED" ||
    code === "PROVIDER_UNAVAILABLE" ||
    code === "TIMEOUT"
  );
}

function parseRetryAfterSeconds(
  headers?: Record<string, string>
): number | undefined {
  if (!headers) {
    return undefined;
  }
  const raw = headers["retry-after"] ?? headers["Retry-After"];
  if (!raw) {
    return undefined;
  }
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.ceil(num) : undefined;
}

/**
 * Converts raw AI SDK / upstream HTTP / network errors into safe ProviderError instances.
 */
export function normalizeProviderError(
  error: unknown,
  providerId = "groq"
): ProviderError {
  if (error instanceof ProviderError) {
    return error;
  }

  if (LoadAPIKeyError.isInstance(error)) {
    return new ProviderError({
      code: "MISSING_CREDENTIALS",
      providerId,
      message:
        "Groq API key is missing on the server. Configure GROQ_API_KEY in .env.local.",
      retryable: false,
      cause: error,
    });
  }

  if (APICallError.isInstance(error)) {
    const status = error.statusCode;
    const retryAfterSeconds = parseRetryAfterSeconds(error.responseHeaders);

    if (status === 400 || status === 413 || status === 422) {
      return new ProviderError({
        code: "INVALID_INPUT",
        statusCode: 400,
        providerId,
        message:
          status === 413
            ? "This conversation exceeds the provider's request payload limit. Try shortening your message."
            : "The AI provider rejected the request format or model parameter.",
        retryable: false,
        cause: error,
      });
    }

    if (status === 401) {
      return new ProviderError({
        code: "INVALID_CREDENTIALS",
        statusCode: 401,
        providerId,
        message:
          "The configured Groq API key was rejected (401 Unauthorized). Check GROQ_API_KEY in .env.local.",
        retryable: false,
        cause: error,
      });
    }

    if (status === 403) {
      return new ProviderError({
        code: "INVALID_CREDENTIALS",
        statusCode: 403,
        providerId,
        message:
          "Access to the requested Groq model or endpoint was denied (403 Forbidden).",
        retryable: false,
        cause: error,
      });
    }

    if (status === 429) {
      return new ProviderError({
        code: "RATE_LIMITED",
        statusCode: 429,
        providerId,
        retryAfterSeconds,
        message: retryAfterSeconds
          ? `Rate limit reached on Groq. Please wait ~${retryAfterSeconds}s before retrying.`
          : "Groq free-tier rate or token limit reached. Please wait briefly before retrying.",
        retryable: true,
        cause: error,
      });
    }

    if (status === 408 || status === 504) {
      return new ProviderError({
        code: "TIMEOUT",
        statusCode: 504,
        providerId,
        message: "The AI provider timed out before completing the response.",
        retryable: true,
        cause: error,
      });
    }

    if (status && status >= 500) {
      return new ProviderError({
        code: "PROVIDER_UNAVAILABLE",
        statusCode: 503,
        providerId,
        message:
          "Groq is temporarily unavailable. Please try again in a moment.",
        retryable: true,
        cause: error,
      });
    }
  }

  if (error instanceof Error) {
    if (error.name === "AbortError") {
      return new ProviderError({
        code: "ABORTED",
        providerId,
        message: "Generation was stopped.",
        retryable: false,
        cause: error,
      });
    }
    if (error.name === "TimeoutError") {
      return new ProviderError({
        code: "TIMEOUT",
        providerId,
        message: "The AI provider took too long to respond. Please retry.",
        retryable: true,
        cause: error,
      });
    }

    const msg = error.message.toLowerCase();
    if (
      msg.includes("fetch failed") ||
      msg.includes("econnrefused") ||
      msg.includes("enotfound") ||
      msg.includes("network")
    ) {
      return new ProviderError({
        code: "PROVIDER_UNAVAILABLE",
        providerId,
        message:
          "Unable to reach the AI provider over the network. Check your connection and try again.",
        retryable: true,
        cause: error,
      });
    }
  }

  return new ProviderError({
    code: "INTERNAL_ERROR",
    providerId,
    message: "An unexpected server error occurred while generating the response.",
    retryable: true,
    cause: error,
  });
}

/**
 * Maps any thrown value to a safe, user-facing error payload.
 */
export function sanitizeErrorForClient(error: unknown): SanitizedClientError {
  const normalized =
    error instanceof ProviderError
      ? error
      : normalizeProviderError(error);

  return {
    code: normalized.code,
    message: normalized.message,
    retryable: normalized.retryable,
    retryAfterSeconds: normalized.retryAfterSeconds,
  };
}
