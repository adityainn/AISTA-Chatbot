import { z } from "zod";

/**
 * Server-only environment configuration and readiness checks.
 * Never import this file from Client Components and never log credential values.
 */

function assertServerContext() {
  if (typeof window !== "undefined") {
    throw new Error(
      "Security violation: server environment config cannot be accessed in browser code."
    );
  }
}

const optionalNonEmptyString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().min(1).optional()
);

const optionalPositiveInt = (fallback: number, max: number) =>
  z.preprocess(
    (value) => {
      if (typeof value !== "string" || value.trim() === "") {
        return fallback;
      }
      const n = Number(value);
      return Number.isFinite(n) ? Math.floor(n) : fallback;
    },
    z.number().int().min(1).max(max).default(fallback)
  );

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  GROQ_API_KEY: optionalNonEmptyString,
  GROQ_MODEL: optionalNonEmptyString.default("openai/gpt-oss-120b"),
  GROQ_FAST_MODEL: optionalNonEmptyString.default("openai/gpt-oss-20b"),
  GROQ_MAX_INPUT_TOKENS: optionalPositiveInt(6_000, 120_000),
  GROQ_MAX_OUTPUT_TOKENS: optionalPositiveInt(4_096, 65_536),
  CLOUDFLARE_ACCOUNT_ID: optionalNonEmptyString,
  CLOUDFLARE_API_TOKEN: optionalNonEmptyString,
  CLOUDFLARE_IMAGE_MODEL: optionalNonEmptyString.default(
    "@cf/black-forest-labs/flux-1-schnell"
  ),
  CLOUDFLARE_IMAGE_TIMEOUT_MS: optionalPositiveInt(45_000, 180_000),
  CLOUDFLARE_MAX_IMAGE_RPM: optionalPositiveInt(10, 120),
  CLOUDFLARE_DAILY_IMAGE_CAP: optionalPositiveInt(25, 1_000),
  AISTA_ENABLE_PUBLIC_AI: z
    .enum(["true", "false"])
    .optional()
    .default("false")
    .transform((v) => v === "true"),
  AISTA_DEV_ALLOW_LOCAL_AI: z
    .enum(["true", "false"])
    .optional()
    .default("true")
    .transform((v) => v === "true"),
  AISTA_RATE_LIMIT_RPM: optionalPositiveInt(20, 300),
});

export type ServerEnvConfig = z.infer<typeof serverEnvSchema>;

export interface ProviderReadiness {
  groqChatConfigured: boolean;
  cloudflareImageConfigured: boolean;
  publicAiEnabled: boolean;
  configuredChatModel: string;
  configuredFastModel: string;
  configuredImageModel: string;
}

export function getServerEnv(): ServerEnvConfig {
  assertServerContext();

  const parsed = serverEnvSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GROQ_MODEL: process.env.GROQ_MODEL,
    GROQ_FAST_MODEL: process.env.GROQ_FAST_MODEL,
    GROQ_MAX_INPUT_TOKENS: process.env.GROQ_MAX_INPUT_TOKENS,
    GROQ_MAX_OUTPUT_TOKENS: process.env.GROQ_MAX_OUTPUT_TOKENS,
    CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID,
    CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN,
    CLOUDFLARE_IMAGE_MODEL: process.env.CLOUDFLARE_IMAGE_MODEL,
    CLOUDFLARE_IMAGE_TIMEOUT_MS: process.env.CLOUDFLARE_IMAGE_TIMEOUT_MS,
    CLOUDFLARE_MAX_IMAGE_RPM: process.env.CLOUDFLARE_MAX_IMAGE_RPM,
    CLOUDFLARE_DAILY_IMAGE_CAP: process.env.CLOUDFLARE_DAILY_IMAGE_CAP,
    AISTA_ENABLE_PUBLIC_AI: process.env.AISTA_ENABLE_PUBLIC_AI,
    AISTA_DEV_ALLOW_LOCAL_AI: process.env.AISTA_DEV_ALLOW_LOCAL_AI,
    AISTA_RATE_LIMIT_RPM: process.env.AISTA_RATE_LIMIT_RPM,
  });

  if (!parsed.success) {
    return {
      NODE_ENV: "development",
      GROQ_API_KEY: undefined,
      GROQ_MODEL: "openai/gpt-oss-120b",
      GROQ_FAST_MODEL: "openai/gpt-oss-20b",
      GROQ_MAX_INPUT_TOKENS: 6_000,
      GROQ_MAX_OUTPUT_TOKENS: 4_096,
      CLOUDFLARE_ACCOUNT_ID: undefined,
      CLOUDFLARE_API_TOKEN: undefined,
      CLOUDFLARE_IMAGE_MODEL: "@cf/black-forest-labs/flux-1-schnell",
      CLOUDFLARE_IMAGE_TIMEOUT_MS: 45_000,
      CLOUDFLARE_MAX_IMAGE_RPM: 10,
      CLOUDFLARE_DAILY_IMAGE_CAP: 25,
      AISTA_ENABLE_PUBLIC_AI: false,
      AISTA_DEV_ALLOW_LOCAL_AI: true,
      AISTA_RATE_LIMIT_RPM: 20,
    };
  }

  return parsed.data;
}

/**
 * Returns non-secret boolean readiness flags safe to pass to the UI.
 */
export function getProviderReadiness(): ProviderReadiness {
  const env = getServerEnv();
  return {
    groqChatConfigured: Boolean(env.GROQ_API_KEY),
    cloudflareImageConfigured: Boolean(
      env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN
    ),
    publicAiEnabled: env.AISTA_ENABLE_PUBLIC_AI,
    configuredChatModel: env.GROQ_MODEL ?? "openai/gpt-oss-120b",
    configuredFastModel: env.GROQ_FAST_MODEL ?? "openai/gpt-oss-20b",
    configuredImageModel:
      env.CLOUDFLARE_IMAGE_MODEL ?? "@cf/black-forest-labs/flux-1-schnell",
  };
}
