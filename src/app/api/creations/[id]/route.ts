import { NextResponse } from "next/server";
import { assertSameOriginRequest } from "@/lib/security/guards";
import { buildErrorJsonResponse } from "@/lib/security/route-helpers";
import { requireApiAuthenticatedUser } from "@/lib/supabase/auth";
import {
  deleteCloudCreation,
  renewCloudCreationSignedUrl,
} from "@/lib/supabase/cloud-store";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    assertSameOriginRequest(req);
    const { user } = await requireApiAuthenticatedUser();
    const { id } = await context.params;
    const signed = await renewCloudCreationSignedUrl(user.id, id);

    return NextResponse.json(signed, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to refresh signed image URL.");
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
    await deleteCloudCreation(user.id, id);

    return NextResponse.json(
      { deleted: true },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to delete creation.");
  }
}
