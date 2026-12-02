import { NextResponse } from "next/server";
import { assertSameOriginRequest } from "@/lib/security/guards";
import {
  buildErrorJsonResponse,
  parseValidatedJsonBody,
} from "@/lib/security/route-helpers";
import { requireApiAuthenticatedUser } from "@/lib/supabase/auth";
import {
  getUserStorageUsageBytes,
  listCloudCreations,
  uploadCloudCreation,
} from "@/lib/supabase/cloud-store";
import {
  CLOUD_VALIDATION_LIMITS,
  creationUploadSchema,
} from "@/lib/validation/cloud";

export async function GET(req: Request): Promise<Response> {
  try {
    const { user } = await requireApiAuthenticatedUser();
    const url = new URL(req.url);
    const scope = url.searchParams.get("scope") === "all" ? "all" : "creation";
    const [creations, storage] = await Promise.all([
      listCloudCreations(user.id, scope),
      getUserStorageUsageBytes(user.id),
    ]);

    return NextResponse.json(
      { creations, storage },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to load creations gallery.");
  }
}

export async function POST(req: Request): Promise<Response> {
  try {
    assertSameOriginRequest(req);
    const { user } = await requireApiAuthenticatedUser();
    const validated = await parseValidatedJsonBody(req, creationUploadSchema, {
      sizeErrorMessage: "Uploaded image payload exceeds safety limit.",
      invalidShapeMessage: "Invalid image creation metadata or binary format.",
      maxBytes: CLOUD_VALIDATION_LIMITS.maxCreationUploadPayloadBytes,
    });

    const creation = await uploadCloudCreation(user.id, validated);
    return NextResponse.json(
      { creation },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to save image creation.");
  }
}
