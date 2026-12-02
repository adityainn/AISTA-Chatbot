import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOriginRequest } from "@/lib/security/guards";
import {
  buildErrorJsonResponse,
  parseValidatedJsonBody,
} from "@/lib/security/route-helpers";
import { requireApiAuthenticatedUser } from "@/lib/supabase/auth";
import { normalizeCloudDbError } from "@/lib/supabase/cloud-store";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const importLifecycleSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    idempotencyKey: z.string().min(8).max(120),
    threadsTotal: z.number().int().min(0).max(500),
    creationsTotal: z.number().int().min(0).max(500),
  }),
  z.object({
    action: z.literal("finish"),
    idempotencyKey: z.string().min(8).max(120),
    status: z.enum(["completed", "partial_failed", "failed"]),
    threadsImported: z.number().int().min(0).max(500),
    creationsImported: z.number().int().min(0).max(500),
    errorSummary: z.string().max(1_000).nullable().optional(),
  }),
]);

export async function GET(): Promise<Response> {
  try {
    const { user } = await requireApiAuthenticatedUser();
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json(
        { existingThreadIds: [], existingCreationIds: [], batches: [] },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const [threadsRes, creationsRes, batchesRes] = await Promise.all([
      supabase
        .from("conversations")
        .select("client_id")
        .eq("user_id", user.id),
      supabase.from("creations").select("client_id").eq("user_id", user.id),
      supabase
        .from("import_batches")
        .select("*")
        .eq("user_id", user.id)
        .order("started_at", { ascending: false })
        .limit(10),
    ]);

    if (threadsRes.error) {
      if (
        threadsRes.error.code === "42P01" ||
        threadsRes.error.code === "PGRST205"
      ) {
        return NextResponse.json(
          {
            schemaReady: false,
            existingThreadIds: [],
            existingCreationIds: [],
            batches: [],
          },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }
      throw normalizeCloudDbError(
        threadsRes.error,
        "Unable to inspect cloud import history."
      );
    }

    return NextResponse.json(
      {
        schemaReady: true,
        existingThreadIds: (threadsRes.data ?? []).map(
          (r) => r.client_id as string
        ),
        existingCreationIds: (creationsRes.data ?? []).map(
          (r) => r.client_id as string
        ),
        batches: (batchesRes.data ?? []).map((b) => ({
          id: b.id,
          idempotencyKey: b.idempotency_key,
          status: b.status,
          threadsTotal: b.threads_total,
          threadsImported: b.threads_imported,
          creationsTotal: b.creations_total,
          creationsImported: b.creations_imported,
          errorSummary: b.error_summary,
          startedAt: b.started_at,
          completedAt: b.completed_at,
        })),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to inspect guest migration state.");
  }
}

export async function POST(req: Request): Promise<Response> {
  try {
    assertSameOriginRequest(req);
    const { user } = await requireApiAuthenticatedUser();
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      throw normalizeCloudDbError(null, "Supabase client unavailable.");
    }

    const body = await parseValidatedJsonBody(req, importLifecycleSchema, {
      sizeErrorMessage: "Import control payload too large.",
      invalidShapeMessage: "Invalid import batch operation payload.",
    });

    if (body.action === "start") {
      const { data: existing } = await supabase
        .from("import_batches")
        .select("*")
        .eq("user_id", user.id)
        .eq("idempotency_key", body.idempotencyKey)
        .maybeSingle();

      if (existing && existing.status === "completed") {
        return NextResponse.json(
          {
            alreadyCompleted: true,
            batch: {
              id: existing.id,
              idempotencyKey: existing.idempotency_key,
              status: existing.status,
              threadsTotal: existing.threads_total,
              threadsImported: existing.threads_imported,
              creationsTotal: existing.creations_total,
              creationsImported: existing.creations_imported,
            },
          },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }

      const { data: batch, error } = await supabase
        .from("import_batches")
        .upsert(
          {
            user_id: user.id,
            idempotency_key: body.idempotencyKey,
            status: "in_progress",
            threads_total: body.threadsTotal,
            creations_total: body.creationsTotal,
            started_at: new Date().toISOString(),
            completed_at: null,
          },
          { onConflict: "user_id,idempotency_key" }
        )
        .select("*")
        .single();

      if (error || !batch) {
        throw normalizeCloudDbError(error, "Unable to start import batch.");
      }

      return NextResponse.json(
        {
          alreadyCompleted: false,
          batch: {
            id: batch.id,
            idempotencyKey: batch.idempotency_key,
            status: batch.status,
          },
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { error: finishErr } = await supabase
      .from("import_batches")
      .update({
        status: body.status,
        threads_imported: body.threadsImported,
        creations_imported: body.creationsImported,
        error_summary: body.errorSummary ?? null,
        completed_at: new Date().toISOString(),
      })
      .eq("user_id", user.id)
      .eq("idempotency_key", body.idempotencyKey);

    if (finishErr) {
      throw normalizeCloudDbError(finishErr, "Unable to finalize import batch.");
    }

    return NextResponse.json(
      { finalized: true, status: body.status },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to update guest import batch.");
  }
}
