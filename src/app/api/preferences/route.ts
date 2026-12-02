import { NextResponse } from "next/server";
import { assertSameOriginRequest } from "@/lib/security/guards";
import {
  buildErrorJsonResponse,
  parseValidatedJsonBody,
} from "@/lib/security/route-helpers";
import { requireApiAuthenticatedUser } from "@/lib/supabase/auth";
import {
  getUserPreferences,
  updateUserPreferences,
} from "@/lib/supabase/cloud-store";
import { preferencesPatchSchema } from "@/lib/validation/cloud";

export async function GET(): Promise<Response> {
  try {
    const { user } = await requireApiAuthenticatedUser();
    const preferences = await getUserPreferences(user.id);
    return NextResponse.json(
      { preferences },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to load preferences.");
  }
}

export async function PATCH(req: Request): Promise<Response> {
  try {
    assertSameOriginRequest(req);
    const { user } = await requireApiAuthenticatedUser();
    const patch = await parseValidatedJsonBody(req, preferencesPatchSchema, {
      sizeErrorMessage: "Preferences payload exceeds size limit.",
      invalidShapeMessage: "Invalid user preferences update.",
    });

    const preferences = await updateUserPreferences(user.id, patch);
    return NextResponse.json(
      { preferences },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to save preferences.");
  }
}
