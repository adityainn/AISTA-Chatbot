import { connection } from "next/server";
import { getProviderReadiness, getServerEnv } from "@/lib/ai/config";
import {
  getConfiguredChatModels,
  getConfiguredImageModels,
} from "@/lib/ai/registry/models";
import { localDailyImageQuota } from "@/lib/security/image-safety";

/**
 * Returns safe, non-secret model availability and configuration metadata.
 * Never makes external provider API calls on health checks.
 */
export async function GET() {
  await connection();

  const env = getServerEnv();
  const readiness = getProviderReadiness();
  const chatModels = getConfiguredChatModels(readiness);
  const imageModels = getConfiguredImageModels(readiness);

  return Response.json(
    {
      status: "ok",
      chatConfigured: readiness.groqChatConfigured,
      imageConfigured: readiness.cloudflareImageConfigured,
      supabaseConfigured: Boolean(readiness.supabaseConfigured),
      upstashConfigured: Boolean(readiness.upstashConfigured),
      publicAiEnabled: readiness.publicAiEnabled,
      defaultChatModelId: readiness.groqChatConfigured
        ? (chatModels.find((m) => m.id === readiness.configuredChatModel)?.id ??
          chatModels[0]?.id ??
          null)
        : null,
      defaultImageModelId: readiness.cloudflareImageConfigured
        ? (imageModels.find((m) => m.id === readiness.configuredImageModel)
            ?.id ??
          imageModels[0]?.id ??
          null)
        : null,
      chatModels: chatModels.map((model) => ({
        id: model.id,
        tier: model.tier,
        tierLabel: model.tierLabel,
        providerId: model.providerId,
        providerName: model.providerName,
        displayName: model.displayName,
        underlyingModelName: model.underlyingModelName,
        description: model.description,
        contextWindowTokens: model.contextWindowTokens,
        maxCompletionTokens: model.maxCompletionTokens,
        defaultInputBudgetTokens: model.defaultInputBudgetTokens,
        defaultOutputCapTokens: model.defaultOutputCapTokens,
        recommendedFor: model.recommendedFor,
      })),
      imageModels: imageModels.map((model) => ({
        id: model.id,
        providerName: model.providerName,
        displayName: model.displayName,
        description: model.description,
        license: model.license,
        zeroDataRetention: model.zeroDataRetention,
        supportsCustomDimensions: model.supportsCustomDimensions,
        supportedAspectRatios: model.supportedAspectRatios,
        supportsSteps: model.supportsSteps,
        minSteps: model.minSteps,
        maxSteps: model.maxSteps,
        defaultSteps: model.defaultSteps,
        isHighNeuronCost: model.isHighNeuronCost,
        freeTierNotes: model.freeTierNotes,
      })),
      limitsPolicy: {
        configuredMaxInputTokens: env.GROQ_MAX_INPUT_TOKENS,
        configuredMaxOutputTokens: env.GROQ_MAX_OUTPUT_TOKENS,
        rateLimitRpm: env.AISTA_RATE_LIMIT_RPM,
        imageRateLimitRpm: env.CLOUDFLARE_MAX_IMAGE_RPM,
        dailyImageLocalUsage: localDailyImageQuota.getStatus(
          env.CLOUDFLARE_DAILY_IMAGE_CAP
        ),
        rateLimiterMode: readiness.upstashConfigured
          ? "upstash-redis-distributed"
          : "in-memory-dev-only",
      },
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
