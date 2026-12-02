import { ProviderError, sanitizeErrorForClient } from "@/lib/ai/errors";
import { multimodalIntentRouter } from "@/lib/ai/router/intent-router";
import {
  assertAiEndpointAuthorized,
  intentRequestSchema,
  SECURITY_LIMITS,
} from "@/lib/security/guards";

/**
 * Classifies multimodal intent (chat vs image_generation vs clarify).
 * Never bypasses downstream authorization or quota controls on /api/chat or /api/images.
 */
export async function POST(req: Request): Promise<Response> {
  try {
    assertAiEndpointAuthorized(req);

    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > SECURITY_LIMITS.maxJsonBodyBytes) {
      throw new ProviderError({
        code: "INVALID_INPUT",
        statusCode: 413,
        message: "Intent request payload exceeds size limit.",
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

    const validated = intentRequestSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new ProviderError({
        code: "INVALID_INPUT",
        message: "Invalid intent classification payload.",
        retryable: false,
      });
    }

    const decision = await multimodalIntentRouter.classify(
      validated.data,
      req.signal
    );

    return Response.json(decision, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const normalized =
      error instanceof ProviderError
        ? error
        : new ProviderError({
            code: "INTERNAL_ERROR",
            message: "Unable to classify intent.",
          });

    return new Response(JSON.stringify(sanitizeErrorForClient(normalized)), {
      status: normalized.statusCode,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  }
}
