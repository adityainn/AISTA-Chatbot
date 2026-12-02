import { z } from "zod";
import { getServerEnv } from "@/lib/ai/config";
import { ProviderError } from "@/lib/ai/errors";

/**
 * Input validation limits and access-control boundaries.
 * Enforces payload bounds, Origin verification, and production fail-closed guards.
 */

export const SECURITY_LIMITS = {
  maxJsonBodyBytes: 131_072, // 128 KB
  maxPromptChars: 12_000,
  maxMessagesPerRequest: 48,
  maxImagePromptChars: 2_048,
  chatRequestTimeoutMs: 120_000,
  imageRequestTimeoutMs: 45_000,
} as const;

const uiMessagePartSchema = z.object({
  type: z.string().min(1).max(64),
  text: z.string().max(SECURITY_LIMITS.maxPromptChars * 2).optional(),
}).passthrough();

const uiMessageInputSchema = z.object({
  id: z.string().min(1).max(120).optional(),
  role: z.enum(["user", "assistant", "system"]),
  parts: z.array(uiMessagePartSchema).min(1).max(24).optional(),
  content: z.string().max(SECURITY_LIMITS.maxPromptChars * 2).optional(),
  metadata: z.unknown().optional(),
});

export const uiChatRequestSchema = z.object({
  id: z.string().max(120).optional(),
  modelId: z.string().min(1).max(120).optional(),
  explicitImageMode: z.boolean().optional().default(false),
  messages: z
    .array(uiMessageInputSchema)
    .min(1)
    .max(SECURITY_LIMITS.maxMessagesPerRequest),
});

export const chatRequestSchema = z.object({
  modelId: z.string().min(1).max(120).optional(),
  explicitImageMode: z.boolean().optional().default(false),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant", "system"]),
        content: z.string().trim().min(1).max(SECURITY_LIMITS.maxPromptChars),
      })
    )
    .min(1)
    .max(SECURITY_LIMITS.maxMessagesPerRequest),
});

export const imageRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(SECURITY_LIMITS.maxImagePromptChars),
  modelId: z.string().min(1).max(120).optional(),
  aspectRatio: z.enum(["1:1", "16:9", "9:16", "4:3", "3:4"]).optional(),
  style: z
    .enum([
      "None",
      "Photorealistic",
      "Cinematic",
      "Digital art",
      "Anime",
      "Illustration",
      "Architectural",
      "Minimalist",
      "3D render",
    ])
    .optional(),
  steps: z.number().int().min(1).max(40).optional(),
  seed: z.number().int().nonnegative().optional(),
});

export const intentRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(SECURITY_LIMITS.maxPromptChars),
  explicitImageMode: z.boolean().optional().default(false),
  recentMessages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant", "system"]),
        content: z.string().max(SECURITY_LIMITS.maxPromptChars),
      })
    )
    .max(8)
    .optional(),
});

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
}

export interface RateLimiter {
  check(identifier: string): Promise<RateLimitResult>;
}

/**
 * Extracts a client identifier from request headers without leaking secrets.
 */
export function getClientRateLimitKey(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }
  return "local-client";
}

export function assertSameOriginRequest(req: Request): void {
  const origin = req.headers.get("origin");
  if (!origin) {
    return;
  }

  const host = req.headers.get("host");
  if (!host) {
    return;
  }

  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.host !== host) {
      throw new ProviderError({
        code: "PUBLIC_ACCESS_DISABLED",
        statusCode: 403,
        message: "Cross-origin requests to AISTA endpoints are not permitted.",
        retryable: false,
      });
    }
  } catch (err) {
    if (err instanceof ProviderError) {
      throw err;
    }
    throw new ProviderError({
      code: "INVALID_INPUT",
      statusCode: 400,
      message: "Invalid request Origin header.",
      retryable: false,
    });
  }
}

/**
 * Enforces explicit local development authorization and fail-closed production protection.
 * Does not rely exclusively on NODE_ENV.
 */
export function assertAiEndpointAuthorized(req?: Request): void {
  const env = getServerEnv();

  if (req) {
    assertSameOriginRequest(req);
  }

  if (env.NODE_ENV === "production") {
    if (!env.AISTA_ENABLE_PUBLIC_AI) {
      throw new ProviderError({
        code: "PUBLIC_ACCESS_DISABLED",
        message:
          "Public AI access is disabled until user authentication, distributed quotas, and moderation are enabled.",
        retryable: false,
      });
    }
    return;
  }

  if (!env.AISTA_DEV_ALLOW_LOCAL_AI) {
    throw new ProviderError({
      code: "PUBLIC_ACCESS_DISABLED",
      message:
        "Local AI endpoint execution is disabled by AISTA_DEV_ALLOW_LOCAL_AI=false.",
      retryable: false,
    });
  }
}
