import { NextResponse } from "next/server";
import { z } from "zod";
import { ProviderError } from "@/lib/ai/errors";
import { assertSameOriginRequest } from "@/lib/security/guards";
import {
  buildErrorJsonResponse,
  parseValidatedJsonBody,
} from "@/lib/security/route-helpers";
import { requireApiAuthenticatedUser } from "@/lib/supabase/auth";
import { CREATIONS_BUCKET } from "@/lib/supabase/cloud-store";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";

const deleteAccountSchema = z.object({
  confirmation: z.literal("DELETE MY ACCOUNT"),
});

/**
 * Auditable account deletion workflow:
 * 1. Verifies caller session & explicit confirmation string.
 * 2. Removes user storage objects in chunks from private bucket first.
 * 3. Deletes database rows & auth account via service-role admin API when present
 *    or authenticated SECURITY DEFINER RPC `delete_own_account()`.
 * 4. Surfaces partial failure accurately without silently dropping storage objects.
 */
export async function POST(req: Request): Promise<Response> {
  try {
    assertSameOriginRequest(req);
    const { user } = await requireApiAuthenticatedUser();
    await parseValidatedJsonBody(req, deleteAccountSchema, {
      sizeErrorMessage: "Account deletion request exceeds size limit.",
      invalidShapeMessage:
        'Type exactly "DELETE MY ACCOUNT" to confirm permanent deletion.',
    });

    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      throw new ProviderError({
        code: "MISSING_CREDENTIALS",
        statusCode: 503,
        message: "Supabase client unavailable.",
        retryable: false,
      });
    }

    // 1. Enumerate and delete private storage assets first.
    let deletedObjects = 0;
    const { data: creationsRows, error: listErr } = await supabase
      .from("creations")
      .select("storage_path")
      .eq("user_id", user.id);

    if (
      listErr &&
      listErr.code !== "42P01" &&
      listErr.code !== "PGRST205"
    ) {
      throw new ProviderError({
        code: "PROVIDER_UNAVAILABLE",
        statusCode: 503,
        message: "Unable to enumerate cloud storage objects before account deletion.",
        retryable: true,
      });
    }

    const storagePaths = (creationsRows ?? [])
      .map((r) => r.storage_path as string)
      .filter((p) => p.startsWith(`${user.id}/`));

    for (let i = 0; i < storagePaths.length; i += 100) {
      const chunk = storagePaths.slice(i, i + 100);
      const { error: rmErr } = await supabase.storage
        .from(CREATIONS_BUCKET)
        .remove(chunk);

      if (rmErr) {
        throw new ProviderError({
          code: "PROVIDER_UNAVAILABLE",
          statusCode: 503,
          message:
            "Partial deletion halt: unable to remove all private storage objects. Retry before deleting your auth record.",
          retryable: true,
        });
      }
      deletedObjects += chunk.length;
    }

    // 2. Delete user auth record (cascades DB rows cleanly).
    const admin = createSupabaseAdminClient();
    let deletionMethod: "admin_api" | "rpc_self_delete" = "rpc_self_delete";

    if (admin) {
      deletionMethod = "admin_api";
      const { error: adminErr } = await admin.auth.admin.deleteUser(user.id);
      if (adminErr) {
        throw new ProviderError({
          code: "PROVIDER_UNAVAILABLE",
          statusCode: 503,
          message:
            "Storage assets were cleaned up, but server admin deletion failed. Please try again.",
          retryable: true,
        });
      }
    } else {
      const { error: rpcErr } = await supabase.rpc("delete_own_account");
      if (rpcErr) {
        throw new ProviderError({
          code: "NOT_IMPLEMENTED",
          statusCode: 503,
          message:
            "Self-service account deletion requires either supabase/migrations/202612030001_milestone_f_schema.sql (`delete_own_account`) or SUPABASE_SECRET_KEY configured on the server.",
          retryable: false,
        });
      }
    }

    await supabase.auth.signOut({ scope: "local" }).catch(() => {});

    return NextResponse.json(
      {
        deleted: true,
        deletedStorageObjects: deletedObjects,
        deletionMethod,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to delete account.");
  }
}
