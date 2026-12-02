import { NextResponse } from "next/server";
import { ProviderError } from "@/lib/ai/errors";
import { assertSameOriginRequest } from "@/lib/security/guards";
import {
  buildErrorJsonResponse,
  parseValidatedJsonBody,
} from "@/lib/security/route-helpers";
import { requireApiAuthenticatedUser } from "@/lib/supabase/auth";
import {
  deleteCloudConversation,
  getCloudConversationByClientId,
  patchCloudConversation,
} from "@/lib/supabase/cloud-store";
import { conversationPatchSchema } from "@/lib/validation/cloud";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const { user } = await requireApiAuthenticatedUser();
    const { id } = await context.params;
    const thread = await getCloudConversationByClientId(user.id, id);
    if (!thread) {
      throw new ProviderError({
        code: "INVALID_INPUT",
        statusCode: 404,
        message: "Conversation not found.",
        retryable: false,
      });
    }

    return NextResponse.json(
      { thread },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to load conversation.");
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    assertSameOriginRequest(req);
    const { user } = await requireApiAuthenticatedUser();
    const { id } = await context.params;
    const patch = await parseValidatedJsonBody(req, conversationPatchSchema, {
      sizeErrorMessage: "Patch payload exceeds size limit.",
      invalidShapeMessage: "Invalid conversation update parameters.",
    });

    await patchCloudConversation(user.id, id, patch);
    return NextResponse.json(
      { updated: true },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to update conversation.");
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    assertSameOriginRequest(req);
    const { user } = await requireApiAuthenticatedUser();
    const { id } = await context.params;
    await deleteCloudConversation(user.id, id);

    return NextResponse.json(
      { deleted: true },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to delete conversation.");
  }
}
