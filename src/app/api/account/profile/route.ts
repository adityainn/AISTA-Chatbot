import { NextResponse } from "next/server";
import { assertSameOriginRequest } from "@/lib/security/guards";
import {
  buildErrorJsonResponse,
  parseValidatedJsonBody,
} from "@/lib/security/route-helpers";
import { requireApiAuthenticatedUser } from "@/lib/supabase/auth";
import {
  getUserPreferences,
  updateUserProfile,
} from "@/lib/supabase/cloud-store";
import { profilePatchSchema } from "@/lib/validation/cloud";

export async function GET(): Promise<Response> {
  try {
    const { user } = await requireApiAuthenticatedUser();
    const preferences = await getUserPreferences(user.id);
    return NextResponse.json(
      { user, preferences },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to load profile.");
  }
}

export async function PATCH(req: Request): Promise<Response> {
  try {
    assertSameOriginRequest(req);
    const { user } = await requireApiAuthenticatedUser();
    const patch = await parseValidatedJsonBody(req, profilePatchSchema, {
      sizeErrorMessage: "Profile payload exceeds size limit.",
      invalidShapeMessage: "Invalid profile update parameters.",
    });

    const updated = await updateUserProfile(user.id, patch);
    return NextResponse.json(
      { profile: updated },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to update profile.");
  }
}
