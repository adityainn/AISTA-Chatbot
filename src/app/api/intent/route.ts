import { ProviderError } from "@/lib/ai/errors";
import { multimodalIntentRouter } from "@/lib/ai/router/intent-router";
import {
  assertAiEndpointAuthorized,
  getClientRateLimitKey,
  intentRequestSchema,
} from "@/lib/security/guards";
import {
  buildErrorJsonResponse,
  parseValidatedJsonBody,
} from "@/lib/security/route-helpers";
import { SlidingWindowRateLimiter } from "@/lib/security/rate-limiter";

const intentRateLimiter = new SlidingWindowRateLimiter({
  windowMs: 60_000,
  maxRequests: 40,
  maxConcurrentStreams: 4,
});

/**
 * Classifies multimodal intent (chat vs image_generation vs clarify).
 * Enforces origin, authorization, payload bounds, and local rate limiting.
 */
export async function POST(req: Request): Promise<Response> {
  let releaseSlot: () => void = () => {};

  try {
    assertAiEndpointAuthorized(req);

    const validatedData = await parseValidatedJsonBody(
      req,
      intentRequestSchema,
      {
        sizeErrorMessage: "Intent request payload exceeds size limit.",
        invalidShapeMessage: "Invalid intent classification payload.",
      }
    );

    const clientKey = getClientRateLimitKey(req);
    const rateCheck = await intentRateLimiter.check(clientKey);
    if (!rateCheck.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((rateCheck.resetAtMs - Date.now()) / 1000)
      );
      throw new ProviderError({
        code: "RATE_LIMITED",
        retryAfterSeconds,
        message: `Local routing rate limit exceeded. Please wait ~${retryAfterSeconds}s.`,
        retryable: true,
      });
    }

    const slot = intentRateLimiter.acquireConcurrentSlot(clientKey);
    if (!slot.allowed) {
      throw new ProviderError({
        code: "RATE_LIMITED",
        message: "Too many concurrent routing requests in progress.",
        retryable: true,
      });
    }
    releaseSlot = slot.release;

    const decision = await multimodalIntentRouter.classify(
      validatedData,
      req.signal
    );

    return Response.json(decision, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to classify intent.");
  } finally {
    releaseSlot();
  }
}
