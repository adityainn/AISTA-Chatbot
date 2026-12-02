import { getProviderReadiness, getServerEnv } from "@/lib/ai/config";
import {
  normalizeProviderError,
  ProviderError,
  sanitizeErrorForClient,
} from "@/lib/ai/errors";
import { cloudflareImageAdapter } from "@/lib/ai/providers/image/cloudflare.adapter";
import { resolveAllowlistedImageModel } from "@/lib/ai/registry/models";
import { createStableId } from "@/lib/persistence/thread-helpers";
import {
  assertAiEndpointAuthorized,
  getClientRateLimitKey,
  imageRequestSchema,
  SECURITY_LIMITS,
} from "@/lib/security/guards";
import {
  assertSafeImagePrompt,
  localDailyImageQuota,
} from "@/lib/security/image-safety";
import { SlidingWindowRateLimiter } from "@/lib/security/rate-limiter";

export const maxDuration = 60;

let configuredImageRpm = 10;
let runtimeImageLimiter = new SlidingWindowRateLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  maxConcurrentStreams: 2,
});

function getImageRateLimiter(maxRpm: number): SlidingWindowRateLimiter {
  if (configuredImageRpm !== maxRpm) {
    configuredImageRpm = maxRpm;
    runtimeImageLimiter = new SlidingWindowRateLimiter({
      windowMs: 60_000,
      maxRequests: maxRpm,
      maxConcurrentStreams: 2,
    });
  }
  return runtimeImageLimiter;
}

function errorResponse(error: unknown): Response {
  const normalized =
    error instanceof ProviderError
      ? error
      : normalizeProviderError(error, "cloudflare");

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

export async function POST(req: Request): Promise<Response> {
  let releaseSlot: () => void = () => {};
  let consumedDailyQuota = false;

  try {
    assertAiEndpointAuthorized(req);

    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > SECURITY_LIMITS.maxJsonBodyBytes) {
      throw new ProviderError({
        code: "INVALID_INPUT",
        statusCode: 413,
        message: "Image request payload exceeds size limit.",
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

    const validated = imageRequestSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new ProviderError({
        code: "INVALID_INPUT",
        message: "Invalid image generation parameters or prompt length.",
        retryable: false,
      });
    }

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
      validated.data.modelId,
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

    assertSafeImagePrompt(validated.data.prompt);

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
      prompt: validated.data.prompt,
      modelId: modelSpec.id,
      aspectRatio: validated.data.aspectRatio,
      style: validated.data.style,
      steps: validated.data.steps,
      seed: validated.data.seed,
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
      error.code === "INVALID_INPUT"
    ) {
      localDailyImageQuota.rollback();
    }
    return errorResponse(error);
  } finally {
    releaseSlot();
  }
}
