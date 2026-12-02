import { getProviderReadiness, getServerEnv } from "@/lib/ai/config";
import { ProviderError } from "@/lib/ai/errors";
import {
  decodeAndValidateBase64Image,
  MAX_IMAGE_RESPONSE_BYTES,
  validateImageBytes,
} from "@/lib/ai/providers/image/image-validator";
import type {
  ImageGenerationRequest,
  ImageGenerationResult,
  ImageProvider,
} from "@/lib/ai/providers/image/types";
import {
  applyImageStylePreset,
  resolveAllowlistedImageModel,
  type ImageModelSpec,
} from "@/lib/ai/registry/models";

interface CloudflareJsonEnvelope {
  success?: boolean;
  result?: {
    image?: string;
    images?: string[];
  };
  image?: string;
  errors?: Array<{ code?: number; message?: string }>;
}

/**
 * Cloudflare Workers AI text-to-image adapter using documented REST contracts.
 */
export class CloudflareImageAdapter implements ImageProvider {
  public readonly providerId = "cloudflare";
  public readonly providerName = "Cloudflare Workers AI";
  public readonly supportedAspectRatios = [
    "1:1",
    "16:9",
    "9:16",
    "4:3",
    "3:4",
  ] as const;

  public isConfigured(): boolean {
    const env = getServerEnv();
    return Boolean(env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN);
  }

  private resolveModel(modelId?: string): ImageModelSpec {
    const readiness = getProviderReadiness();
    const spec = resolveAllowlistedImageModel(modelId, readiness);
    if (!spec) {
      throw new ProviderError({
        code: "INVALID_INPUT",
        providerId: this.providerId,
        message: "The requested image model is not configured or allowlisted.",
        retryable: false,
      });
    }
    return spec;
  }

  private buildProviderPayload(
    spec: ImageModelSpec,
    effectivePrompt: string,
    request: ImageGenerationRequest
  ): {
    body: Record<string, unknown>;
    aspectRatio: ImageGenerationResult["aspectRatio"];
    width: number;
    height: number;
    steps: number;
  } {
    const aspectRatio = request.aspectRatio ?? "1:1";
    if (!spec.supportedAspectRatios.includes(aspectRatio)) {
      throw new ProviderError({
        code: "INVALID_INPUT",
        providerId: this.providerId,
        message: `${spec.displayName} does not support ${aspectRatio} dimensions. Supported: ${spec.supportedAspectRatios.join(", ")}.`,
        retryable: false,
      });
    }

    const dims = spec.dimensionsByAspectRatio[aspectRatio] ?? {
      width: 1024,
      height: 1024,
    };
    const steps = request.steps ?? spec.defaultSteps;
    if (steps < spec.minSteps || steps > spec.maxSteps) {
      throw new ProviderError({
        code: "INVALID_INPUT",
        providerId: this.providerId,
        message: `${spec.displayName} requires steps between ${spec.minSteps} and ${spec.maxSteps}.`,
        retryable: false,
      });
    }

    if (spec.id === "@cf/black-forest-labs/flux-1-schnell") {
      const body: Record<string, unknown> = {
        prompt: effectivePrompt,
        steps,
      };
      if (request.seed !== undefined) {
        body.seed = request.seed;
      }
      return {
        body,
        aspectRatio: "1:1",
        width: dims.width,
        height: dims.height,
        steps,
      };
    }

    // @cf/leonardo/lucid-origin supports width, height, steps, guidance, seed
    const body: Record<string, unknown> = {
      prompt: effectivePrompt,
      width: dims.width,
      height: dims.height,
      steps,
    };
    if (spec.supportsGuidance && spec.defaultGuidance !== undefined) {
      body.guidance = spec.defaultGuidance;
    }
    if (request.seed !== undefined) {
      body.seed = request.seed;
    }
    return {
      body,
      aspectRatio,
      width: dims.width,
      height: dims.height,
      steps,
    };
  }

  private normalizeHttpFailure(
    status: number,
    payloadText: string
  ): ProviderError {
    const lower = payloadText.toLowerCase();

    if (
      lower.includes("nsfw") ||
      lower.includes("safety") ||
      lower.includes("content policy") ||
      lower.includes("flagged")
    ) {
      return new ProviderError({
        code: "INVALID_INPUT",
        statusCode: 400,
        providerId: this.providerId,
        message:
          "The prompt was blocked by the provider's content safety policy. Please adjust the description.",
        retryable: false,
      });
    }

    if (status === 401 || status === 403) {
      return new ProviderError({
        code: "INVALID_CREDENTIALS",
        statusCode: status,
        providerId: this.providerId,
        message:
          "Cloudflare Workers AI rejected the credentials or account access. Verify CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env.local.",
        retryable: false,
      });
    }

    if (status === 404) {
      return new ProviderError({
        code: "INVALID_INPUT",
        statusCode: 400,
        providerId: this.providerId,
        message:
          "Cloudflare Workers AI returned 404. Verify CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_IMAGE_MODEL.",
        retryable: false,
      });
    }

    if (status === 429) {
      const neuronQuota =
        lower.includes("neuron") ||
        lower.includes("daily") ||
        lower.includes("quota");
      return new ProviderError({
        code: "RATE_LIMITED",
        statusCode: 429,
        providerId: this.providerId,
        message: neuronQuota
          ? "Cloudflare Workers AI free daily Neuron allocation (10,000/day, resets 00:00 UTC) appears exhausted."
          : "Cloudflare Workers AI rate limit reached. Please wait briefly before retrying.",
        retryable: !neuronQuota,
      });
    }

    if (status === 400 || status === 422) {
      return new ProviderError({
        code: "INVALID_INPUT",
        statusCode: 400,
        providerId: this.providerId,
        message:
          "Cloudflare Workers AI rejected the image parameters or prompt.",
        retryable: false,
      });
    }

    if (status === 408 || status === 504) {
      return new ProviderError({
        code: "TIMEOUT",
        statusCode: 504,
        providerId: this.providerId,
        message: "Cloudflare Workers AI timed out while generating the image.",
        retryable: true,
      });
    }

    return new ProviderError({
      code: "PROVIDER_UNAVAILABLE",
      statusCode: 503,
      providerId: this.providerId,
      message:
        "Cloudflare Workers AI is temporarily unavailable. Please try again shortly.",
      retryable: true,
    });
  }

  public async generateImage(
    request: ImageGenerationRequest
  ): Promise<ImageGenerationResult> {
    const env = getServerEnv();
    if (!env.CLOUDFLARE_ACCOUNT_ID || !env.CLOUDFLARE_API_TOKEN) {
      throw new ProviderError({
        code: "MISSING_CREDENTIALS",
        providerId: this.providerId,
        message:
          "Cloudflare Workers AI credentials are not configured. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env.local.",
        retryable: false,
      });
    }

    if (request.signal?.aborted) {
      throw new ProviderError({
        code: "ABORTED",
        providerId: this.providerId,
        message: "Image generation was cancelled before execution.",
        retryable: false,
      });
    }

    const spec = this.resolveModel(request.modelId);
    const effectivePrompt = applyImageStylePreset(request.prompt, request.style);
    const built = this.buildProviderPayload(spec, effectivePrompt, request);

    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
      env.CLOUDFLARE_ACCOUNT_ID
    )}/ai/run/${spec.id}`;

    const timeoutSignal = AbortSignal.timeout(env.CLOUDFLARE_IMAGE_TIMEOUT_MS);
    const combinedSignal = request.signal
      ? AbortSignal.any([request.signal, timeoutSignal])
      : timeoutSignal;

    const startedMs = performance.now();

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(built.body),
        signal: combinedSignal,
      });
    } catch (error) {
      if (request.signal?.aborted) {
        throw new ProviderError({
          code: "ABORTED",
          providerId: this.providerId,
          message:
            "Generation cancelled locally. Note: an already-dispatched request may still complete on Cloudflare.",
          retryable: false,
          cause: error,
        });
      }
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new ProviderError({
          code: "TIMEOUT",
          providerId: this.providerId,
          message:
            "Image generation exceeded the 45-second timeout limit. Please retry.",
          retryable: true,
          cause: error,
        });
      }
      throw new ProviderError({
        code: "PROVIDER_UNAVAILABLE",
        providerId: this.providerId,
        message:
          "Unable to reach Cloudflare Workers AI over the network. Please check connectivity.",
        retryable: true,
        cause: error,
      });
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw this.normalizeHttpFailure(response.status, errorText);
    }

    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    const contentLengthHeader = Number(response.headers.get("content-length"));
    if (
      Number.isFinite(contentLengthHeader) &&
      contentLengthHeader > MAX_IMAGE_RESPONSE_BYTES
    ) {
      throw new ProviderError({
        code: "PROVIDER_UNAVAILABLE",
        providerId: this.providerId,
        message: "Provider response exceeded AISTA's 15 MB size limit.",
        retryable: false,
      });
    }

    let validated;
    if (contentType.startsWith("image/")) {
      const arrayBuf = await response.arrayBuffer();
      validated = validateImageBytes({
        bytes: new Uint8Array(arrayBuf),
        fallbackWidth: built.width,
        fallbackHeight: built.height,
        providerId: this.providerId,
      });
    } else if (contentType.includes("application/json")) {
      const json = (await response.json().catch(() => null)) as
        | CloudflareJsonEnvelope
        | null;
      if (!json || json.success === false) {
        const msg = json?.errors?.[0]?.message ?? "";
        throw this.normalizeHttpFailure(400, msg);
      }
      const base64Image =
        json.result?.image ?? json.result?.images?.[0] ?? json.image ?? "";
      validated = decodeAndValidateBase64Image({
        base64Input: base64Image,
        fallbackWidth: built.width,
        fallbackHeight: built.height,
        providerId: this.providerId,
      });
    } else {
      throw new ProviderError({
        code: "PROVIDER_UNAVAILABLE",
        providerId: this.providerId,
        message: `Unexpected Content-Type received from image provider.`,
        retryable: true,
      });
    }

    const durationMs = Math.max(1, Math.round(performance.now() - startedMs));

    return {
      providerId: this.providerId,
      modelId: spec.id,
      originalPrompt: request.prompt.trim(),
      effectivePrompt,
      style: request.style,
      aspectRatio: built.aspectRatio,
      mimeType: validated.mimeType,
      base64Data: validated.base64Data,
      width: validated.width,
      height: validated.height,
      steps: built.steps,
      seed: request.seed,
      durationMs,
      estimatedNeurons: spec.estimatedNeuronsPerRun({
        width: validated.width,
        height: validated.height,
        steps: built.steps,
      }),
    };
  }
}

export const cloudflareImageAdapter = new CloudflareImageAdapter();
