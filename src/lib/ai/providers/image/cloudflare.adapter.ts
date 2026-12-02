import { getServerEnv } from "@/lib/ai/config";
import { ProviderError } from "@/lib/ai/errors";
import type {
  ImageGenerationRequest,
  ImageGenerationResult,
  ImageProvider,
} from "@/lib/ai/providers/image/types";

/**
 * Cloudflare Workers AI image provider boundary (Milestone A skeleton).
 * Real Workers AI REST integration is scheduled for Milestone D.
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

  public async generateImage(
    request: ImageGenerationRequest
  ): Promise<ImageGenerationResult> {
    if (!this.isConfigured()) {
      throw new ProviderError({
        code: "MISSING_CREDENTIALS",
        providerId: this.providerId,
        message:
          "Cloudflare Workers AI credentials are not configured. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env.local.",
      });
    }

    if (request.signal?.aborted) {
      throw new ProviderError({
        code: "ABORTED",
        providerId: this.providerId,
        message: "Image generation was cancelled before execution.",
      });
    }

    throw new ProviderError({
      code: "NOT_IMPLEMENTED",
      providerId: this.providerId,
      message:
        "Image generation is not active during Milestone A. Real Workers AI integration activates in Milestone D.",
      retryable: false,
    });
  }
}
