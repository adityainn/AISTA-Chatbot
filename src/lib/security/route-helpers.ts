import { z } from "zod";
import { normalizeProviderError, ProviderError, sanitizeErrorForClient } from "@/lib/ai/errors";
import { SECURITY_LIMITS } from "@/lib/security/guards";
import { SlidingWindowRateLimiter } from "@/lib/security/rate-limiter";

export async function parseValidatedJsonBody<TSchema extends z.ZodTypeAny>(
  req: Request,
  schema: TSchema,
  options: {
    sizeErrorMessage: string;
    invalidShapeMessage: string;
    maxBytes?: number;
  }
): Promise<z.infer<TSchema>> {
  const maxBytes = options.maxBytes ?? SECURITY_LIMITS.maxJsonBodyBytes;
  const rawBody = await req.text();

  if (Buffer.byteLength(rawBody, "utf8") > maxBytes) {
    throw new ProviderError({
      code: "INVALID_INPUT",
      statusCode: 413,
      message: options.sizeErrorMessage,
      retryable: false,
    });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    throw new ProviderError({
      code: "INVALID_INPUT",
      message: "Request body must be valid JSON.",
      retryable: false,
    });
  }

  const validated = schema.safeParse(parsedJson);
  if (!validated.success) {
    throw new ProviderError({
      code: "INVALID_INPUT",
      message: options.invalidShapeMessage,
      retryable: false,
    });
  }

  return validated.data;
}

export function buildErrorJsonResponse(
  error: unknown,
  fallbackMessage: string,
  fallbackProviderId?: string
): Response {
  const normalized =
    error instanceof ProviderError
      ? error
      : fallbackProviderId
        ? normalizeProviderError(error, fallbackProviderId)
        : new ProviderError({
            code: "INTERNAL_ERROR",
            message: fallbackMessage,
          });

  const payload = sanitizeErrorForClient(normalized);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  };
  if (normalized.retryAfterSeconds) {
    headers["Retry-After"] = String(normalized.retryAfterSeconds);
  }

  return new Response(JSON.stringify(payload), {
    status: normalized.statusCode,
    headers,
  });
}

export function createConfigurableRateLimiter(options: {
  defaultRpm: number;
  maxConcurrentStreams: number;
}): (rpm: number) => SlidingWindowRateLimiter {
  let configuredRpm = options.defaultRpm;
  let limiter = new SlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: options.defaultRpm,
    maxConcurrentStreams: options.maxConcurrentStreams,
  });

  return (rpm: number) => {
    if (configuredRpm !== rpm) {
      configuredRpm = rpm;
      limiter = new SlidingWindowRateLimiter({
        windowMs: 60_000,
        maxRequests: rpm,
        maxConcurrentStreams: options.maxConcurrentStreams,
      });
    }
    return limiter;
  };
}
