import { getProviderReadiness, getServerEnv } from "@/lib/ai/config";
import { ProviderError } from "@/lib/ai/errors";
import { cloudflareImageAdapter } from "@/lib/ai/providers/image/cloudflare.adapter";
import { resolveAllowlistedImageModel } from "@/lib/ai/registry/models";
import { createStableId } from "@/lib/persistence/thread-helpers";
import {
  acquireDistributedQuotaLease,
  reconcileUsageEvent,
} from "@/lib/security/distributed-quota";
import {
  assertAiEndpointAuthorized,
  getClientRateLimitKey,
  imageRequestSchema,
} from "@/lib/security/guards";
import { assertSafeImagePrompt } from "@/lib/security/image-safety";
import {
  buildErrorJsonResponse,
  parseValidatedJsonBody,
} from "@/lib/security/route-helpers";
import { getVerifiedServerAuth } from "@/lib/supabase/auth";

export const maxDuration = 60;

export async function POST(req: Request): Promise<Response> {
  const requestId = createStableId("imgreq");
  let releaseLeaseSlot: () => Promise<void> = async () => {};
  let rollbackLeaseDaily: () => Promise<void> = async () => {};
  let authUserId: string | null = null;
  let subjectKey = "ip:local-client";
  let modelIdUsed = "@cf/black-forest-labs/flux-1-schnell";

  try {
    assertAiEndpointAuthorized(req);

    const validatedData = await parseValidatedJsonBody(req, imageRequestSchema, {
      sizeErrorMessage: "Image request payload exceeds size limit.",
      invalidShapeMessage:
        "Invalid image generation parameters or prompt length.",
    });

    const env = getServerEnv();
    const readiness = getProviderReadiness();

    if (!readiness.cloudflareImageConfigured) {
      throw new ProviderError({
        code: "MISSING_CREDENTIALS",
        providerId: "cloudflare",
        message:
          "Cloudflare Workers AI credentials are not configured. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env.local.",
        retryable: false,
      });
    }

    const auth = await getVerifiedServerAuth();
    if (
      !auth &&
      (env.NODE_ENV === "production" || env.AISTA_REQUIRE_AUTH_FOR_AI)
    ) {
      throw new ProviderError({
        code: "INVALID_CREDENTIALS",
        statusCode: 401,
        message: "Authentication required to generate images.",
        retryable: false,
      });
    }

    authUserId = auth?.user.id ?? null;
    subjectKey = authUserId
      ? `user:${authUserId}`
      : `ip:${getClientRateLimitKey(req)}`;

    const modelSpec = resolveAllowlistedImageModel(
      validatedData.modelId,
      readiness
    );
    if (!modelSpec) {
      throw new ProviderError({
        code: "INVALID_INPUT",
        providerId: "cloudflare",
        message: "The requested image model is not configured or allowlisted.",
        retryable: false,
      });
    }
    modelIdUsed = modelSpec.id;

    assertSafeImagePrompt(validatedData.prompt);

    const lease = await acquireDistributedQuotaLease({
      category: "image",
      subjectKey,
      requestId,
    });
    releaseLeaseSlot = lease.releaseSlot;
    rollbackLeaseDaily = lease.rollbackDaily;

    const result = await cloudflareImageAdapter.generateImage({
      prompt: validatedData.prompt,
      modelId: modelSpec.id,
      aspectRatio: validatedData.aspectRatio,
      style: validatedData.style,
      steps: validatedData.steps,
      seed: validatedData.seed,
      signal: req.signal,
    });

    await reconcileUsageEvent({
      requestId,
      userId: authUserId,
      subjectKey,
      category: "image",
      provider: "cloudflare",
      model: result.modelId,
      outcome: "success",
      estimatedNeurons: result.estimatedNeurons,
      durationMs: result.durationMs,
      measurementSource: "estimated",
    });

    const dailyImageLocalUsage = await lease.getDailyStatus();
    const imageId = createStableId("img");
    const createdAt = new Date().toISOString();

    return Response.json(
      {
        imageId,
        providerId: result.providerId,
        modelId: result.modelId,
        originalPrompt: result.originalPrompt,
        effectivePrompt: result.effectivePrompt,
        style: result.style ?? "None",
        aspectRatio: result.aspectRatio,
        mimeType: result.mimeType,
        base64Data: result.base64Data,
        dataUrl: `data:${result.mimeType};base64,${result.base64Data}`,
        width: result.width,
        height: result.height,
        steps: result.steps,
        seed: result.seed,
        durationMs: result.durationMs,
        estimatedNeurons: result.estimatedNeurons,
        dailyImageLocalUsage,
        quotaBackend: lease.backend,
        createdAt,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    if (
      error instanceof ProviderError &&
      (error.code === "INVALID_INPUT" ||
        error.code === "MISSING_CREDENTIALS" ||
        error.code === "INVALID_CREDENTIALS" ||
        error.code === "ABORTED")
    ) {
      await rollbackLeaseDaily();
    }

    const outcome =
      error instanceof ProviderError && error.code === "ABORTED"
        ? "cancelled"
        : error instanceof ProviderError && error.code === "RATE_LIMITED"
          ? "rate_limited"
          : "failed";

    if (authUserId) {
      await reconcileUsageEvent({
        requestId,
        userId: authUserId,
        subjectKey,
        category: "image",
        provider: "cloudflare",
        model: modelIdUsed,
        outcome,
        measurementSource: "unavailable",
      });
    }

    return buildErrorJsonResponse(
      error,
      "Unable to generate image with Cloudflare Workers AI.",
      "cloudflare"
    );
  } finally {
    await releaseLeaseSlot();
  }
}
