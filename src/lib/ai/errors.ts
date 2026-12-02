/**
 * Normalized provider and orchestration error handling.
 * Prevents raw upstream headers, tokens, or stack traces from leaking to clients.
 */

export type ProviderErrorCode =
  | "MISSING_CREDENTIALS"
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
}

export class ProviderError extends Error {
  public readonly code: ProviderErrorCode;
  public readonly statusCode: number;
  public readonly retryable: boolean;
  public readonly providerId?: string;

  constructor(options: {
    code: ProviderErrorCode;
    message: string;
    statusCode?: number;
    retryable?: boolean;
    providerId?: string;
    cause?: unknown;
  }) {
    super(options.message, { cause: options.cause });
    this.name = "ProviderError";
    this.code = options.code;
    this.statusCode = options.statusCode ?? defaultStatusForCode(options.code);
    this.retryable = options.retryable ?? isCodeRetryable(options.code);
    this.providerId = options.providerId;
  }
}

function defaultStatusForCode(code: ProviderErrorCode): number {
  switch (code) {
    case "INVALID_INPUT":
      return 400;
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

/**
 * Maps any thrown value to a safe, user-facing error payload.
 */
export function sanitizeErrorForClient(error: unknown): SanitizedClientError {
  if (error instanceof ProviderError) {
    return {
      code: error.code,
      message: error.message,
      retryable: error.retryable,
    };
  }

  return {
    code: "INTERNAL_ERROR",
    message: "An unexpected server error occurred. Please try again.",
    retryable: true,
  };
}
