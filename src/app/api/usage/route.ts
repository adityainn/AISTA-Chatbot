import { NextResponse } from "next/server";
import { buildErrorJsonResponse } from "@/lib/security/route-helpers";
import { getUserUsageDashboardSummary } from "@/lib/security/distributed-quota";
import { requireApiAuthenticatedUser } from "@/lib/supabase/auth";
import { getUserStorageUsageBytes } from "@/lib/supabase/cloud-store";

export async function GET(): Promise<Response> {
  try {
    const { user } = await requireApiAuthenticatedUser();
    const storageStats = await getUserStorageUsageBytes(user.id);
    const usage = await getUserUsageDashboardSummary(user.id, storageStats);

    return NextResponse.json(
      { usage },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to load usage statistics.");
  }
}
