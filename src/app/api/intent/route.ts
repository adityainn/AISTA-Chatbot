import { multimodalIntentRouter } from "@/lib/ai/router/intent-router";
import { createStableId } from "@/lib/persistence/thread-helpers";
import { acquireDistributedQuotaLease } from "@/lib/security/distributed-quota";
import {
  assertAiEndpointAuthorized,
  getClientRateLimitKey,
  intentRequestSchema,
} from "@/lib/security/guards";
import {
  buildErrorJsonResponse,
  parseValidatedJsonBody,
} from "@/lib/security/route-helpers";
import { getVerifiedServerAuth } from "@/lib/supabase/auth";

export async function POST(req: Request): Promise<Response> {
  const requestId = createStableId("intentreq");
  let releaseLeaseSlot: () => Promise<void> = async () => {};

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

    const auth = await getVerifiedServerAuth();
    const subjectKey = auth
      ? `user:${auth.user.id}`
      : `ip:${getClientRateLimitKey(req)}`;

    const lease = await acquireDistributedQuotaLease({
      category: "intent",
      subjectKey,
      requestId,
    });
    releaseLeaseSlot = lease.releaseSlot;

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
    await releaseLeaseSlot();
  }
}
