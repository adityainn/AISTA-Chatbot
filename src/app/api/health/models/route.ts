import { connection } from "next/server";
import { getProviderReadiness, getServerEnv } from "@/lib/ai/config";
import {
  getConfiguredChatModels,
  getConfiguredImageModels,
} from "@/lib/ai/registry/models";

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
      publicAiEnabled: readiness.publicAiEnabled,
      defaultChatModelId: readiness.groqChatConfigured
        ? (chatModels.find((m) => m.id === readiness.configuredChatModel)?.id ??
          chatModels[0]?.id ??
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
        supportedAspectRatios: model.supportedAspectRatios,
      })),
      limitsPolicy: {
        configuredMaxInputTokens: env.GROQ_MAX_INPUT_TOKENS,
        configuredMaxOutputTokens: env.GROQ_MAX_OUTPUT_TOKENS,
        rateLimitRpm: env.AISTA_RATE_LIMIT_RPM,
        rateLimiterMode: "in-memory-dev-only",
      },
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
