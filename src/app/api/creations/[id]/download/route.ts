import { buildSanitizedImageFilename } from "@/lib/image/download";
import { buildErrorJsonResponse } from "@/lib/security/route-helpers";
import { requireApiAuthenticatedUser } from "@/lib/supabase/auth";
import { downloadCloudCreationBlob } from "@/lib/supabase/cloud-store";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    const { user } = await requireApiAuthenticatedUser();
    const { id } = await context.params;
    const url = new URL(req.url);
    const inline = url.searchParams.get("inline") === "1";

    const file = await downloadCloudCreationBlob(user.id, id);
    const filename = buildSanitizedImageFilename(file.prompt, file.mimeType, id);

    return new Response(file.bytes, {
      status: 200,
      headers: {
        "Content-Type": file.mimeType,
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to download creation image.");
  }
}
