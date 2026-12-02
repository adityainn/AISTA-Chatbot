import { NextResponse } from "next/server";
import { assertSameOriginRequest } from "@/lib/security/guards";
import {
  buildErrorJsonResponse,
  parseValidatedJsonBody,
} from "@/lib/security/route-helpers";
import { requireApiAuthenticatedUser } from "@/lib/supabase/auth";
import {
  listCloudConversations,
  upsertCloudConversation,
} from "@/lib/supabase/cloud-store";
import {
  CLOUD_VALIDATION_LIMITS,
  conversationUpsertSchema,
} from "@/lib/validation/cloud";

export async function GET(req: Request): Promise<Response> {
  try {
    const { user } = await requireApiAuthenticatedUser();
    const url = new URL(req.url);
    const searchQuery = url.searchParams.get("q") ?? undefined;
    const threads = await listCloudConversations(user.id, searchQuery);

    return NextResponse.json(
      { threads },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to load conversations.");
  }
}

export async function POST(req: Request): Promise<Response> {
  try {
    assertSameOriginRequest(req);
    const { user } = await requireApiAuthenticatedUser();
    const validated = await parseValidatedJsonBody(
      req,
      conversationUpsertSchema,
      {
        sizeErrorMessage: "Conversation payload exceeds 512 KB limit.",
        invalidShapeMessage: "Invalid conversation payload structure.",
        maxBytes: CLOUD_VALIDATION_LIMITS.maxThreadPayloadBytes,
      }
    );

    const saved = await upsertCloudConversation(user.id, validated);
    return NextResponse.json(
      { saved: true, ...saved },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to save conversation.");
  }
}
