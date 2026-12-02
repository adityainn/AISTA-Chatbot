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

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  GROQ_API_KEY: optionalNonEmptyString,
  GROQ_MODEL: optionalNonEmptyString.default("llama-3.3-70b-versatile"),
  CLOUDFLARE_ACCOUNT_ID: optionalNonEmptyString,
  CLOUDFLARE_API_TOKEN: optionalNonEmptyString,
  CLOUDFLARE_IMAGE_MODEL: optionalNonEmptyString.default(
    "@cf/black-forest-labs/flux-1-schnell"
  ),
  AISTA_ENABLE_PUBLIC_AI: z
    .enum(["true", "false"])
    .optional()
    .default("false")
    .transform((v) => v === "true"),
});

export type ServerEnvConfig = z.infer<typeof serverEnvSchema>;

export interface ProviderReadiness {
  groqChatConfigured: boolean;
  cloudflareImageConfigured: boolean;
  publicAiEnabled: boolean;
  configuredChatModel: string;
  configuredImageModel: string;
}

export function getServerEnv(): ServerEnvConfig {
  assertServerContext();

  const parsed = serverEnvSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GROQ_MODEL: process.env.GROQ_MODEL,
    CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID,
    CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN,
    CLOUDFLARE_IMAGE_MODEL: process.env.CLOUDFLARE_IMAGE_MODEL,
    AISTA_ENABLE_PUBLIC_AI: process.env.AISTA_ENABLE_PUBLIC_AI,
  });

  if (!parsed.success) {
    // Return safe defaults without logging raw process.env values.
    return {
      NODE_ENV: "development",
      GROQ_API_KEY: undefined,
      GROQ_MODEL: "llama-3.3-70b-versatile",
      CLOUDFLARE_ACCOUNT_ID: undefined,
      CLOUDFLARE_API_TOKEN: undefined,
      CLOUDFLARE_IMAGE_MODEL: "@cf/black-forest-labs/flux-1-schnell",
      AISTA_ENABLE_PUBLIC_AI: false,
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
    configuredChatModel: env.GROQ_MODEL ?? "llama-3.3-70b-versatile",
    configuredImageModel:
      env.CLOUDFLARE_IMAGE_MODEL ?? "@cf/black-forest-labs/flux-1-schnell",
  };
}
