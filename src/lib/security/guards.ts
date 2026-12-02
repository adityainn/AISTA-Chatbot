import { z } from "zod";
import { getServerEnv } from "@/lib/ai/config";
import { ProviderError } from "@/lib/ai/errors";

/**
 * Input validation limits and access-control boundaries.
 * Enforces strict request caps to protect Groq's 8,000 TPM free-tier ceiling
 * and prevent unauthenticated public abuse.
 */

export const SECURITY_LIMITS = {
  maxPromptChars: 12_000,
  maxMessagesPerRequest: 40,
  maxImagePromptChars: 2_048,
  chatRequestTimeoutMs: 30_000,
  imageRequestTimeoutMs: 45_000,
} as const;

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
  style: z.string().trim().max(80).optional(),
  steps: z.number().int().min(1).max(40).optional(),
  seed: z.number().int().nonnegative().optional(),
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
 * Blocks public production access to AI endpoints until authentication,
 * persistent quotas, and abuse controls are explicitly enabled.
 */
export function assertAiEndpointAuthorized(): void {
  const env = getServerEnv();
  if (env.NODE_ENV === "production" && !env.AISTA_ENABLE_PUBLIC_AI) {
    throw new ProviderError({
      code: "PUBLIC_ACCESS_DISABLED",
      message:
        "Public AI access is disabled until authentication and usage quotas are active.",
      retryable: false,
    });
  }
}
