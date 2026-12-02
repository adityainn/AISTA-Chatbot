import { getProviderReadiness, getServerEnv } from "@/lib/ai/config";
import { ProviderError } from "@/lib/ai/errors";
import { cloudflareImageAdapter } from "@/lib/ai/providers/image/cloudflare.adapter";
import { resolveAllowlistedImageModel } from "@/lib/ai/registry/models";
import { createStableId } from "@/lib/persistence/thread-helpers";
import {
  assertAiEndpointAuthorized,
  getClientRateLimitKey,
  imageRequestSchema,
} from "@/lib/security/guards";
import {
  assertSafeImagePrompt,
  localDailyImageQuota,
} from "@/lib/security/image-safety";
import {
  buildErrorJsonResponse,
  createConfigurableRateLimiter,
  parseValidatedJsonBody,
} from "@/lib/security/route-helpers";

export const maxDuration = 60;

const getImageRateLimiter = createConfigurableRateLimiter({
  defaultRpm: 10,
  maxConcurrentStreams: 2,
});

export async function POST(req: Request): Promise<Response> {
  let releaseSlot: () => void = () => {};
  let consumedDailyQuota = false;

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

    assertSafeImagePrompt(validatedData.prompt);

    const clientKey = getClientRateLimitKey(req);
    const limiter = getImageRateLimiter(env.CLOUDFLARE_MAX_IMAGE_RPM);
    const rateCheck = await limiter.check(clientKey);
    if (!rateCheck.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((rateCheck.resetAtMs - Date.now()) / 1000)
      );
      throw new ProviderError({
        code: "RATE_LIMITED",
        providerId: "cloudflare",
        retryAfterSeconds,
        message: `Local image rate limit exceeded (${env.CLOUDFLARE_MAX_IMAGE_RPM}/min). Wait ~${retryAfterSeconds}s.`,
        retryable: true,
      });
    }

    const slot = limiter.acquireConcurrentSlot(clientKey);
    if (!slot.allowed) {
      throw new ProviderError({
        code: "RATE_LIMITED",
        providerId: "cloudflare",
        message:
          "Too many concurrent image generations in progress. Wait for an active image to finish or cancel it.",
        retryable: true,
      });
    }
    releaseSlot = slot.release;

    if (!localDailyImageQuota.consumeIfAllowed(env.CLOUDFLARE_DAILY_IMAGE_CAP)) {
      throw new ProviderError({
        code: "RATE_LIMITED",
        providerId: "cloudflare",
        message: `Local daily image safety cap (${env.CLOUDFLARE_DAILY_IMAGE_CAP}/day) reached to protect Cloudflare free-tier Neurons.`,
        retryable: false,
      });
    }
    consumedDailyQuota = true;

    const result = await cloudflareImageAdapter.generateImage({
      prompt: validatedData.prompt,
      modelId: modelSpec.id,
      aspectRatio: validatedData.aspectRatio,
      style: validatedData.style,
      steps: validatedData.steps,
      seed: validatedData.seed,
      signal: req.signal,
    });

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
        dailyImageLocalUsage: localDailyImageQuota.getStatus(
          env.CLOUDFLARE_DAILY_IMAGE_CAP
        ),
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
      consumedDailyQuota &&
      error instanceof ProviderError &&
      (error.code === "INVALID_INPUT" ||
        error.code === "MISSING_CREDENTIALS" ||
        error.code === "INVALID_CREDENTIALS")
    ) {
      localDailyImageQuota.rollback();
    }
    return buildErrorJsonResponse(
      error,
      "Unable to generate image.",
      "cloudflare"
    );
  } finally {
    releaseSlot();
  }
}
