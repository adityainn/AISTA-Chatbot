import { buildErrorJsonResponse } from "@/lib/security/route-helpers";
import { requireApiAuthenticatedUser } from "@/lib/supabase/auth";
import {
  getUserPreferences,
  listCloudConversations,
  listCloudCreations,
} from "@/lib/supabase/cloud-store";

export async function GET(): Promise<Response> {
  try {
    const { user } = await requireApiAuthenticatedUser();
    const [preferences, conversations, creations] = await Promise.all([
      getUserPreferences(user.id),
      listCloudConversations(user.id),
      listCloudCreations(user.id, "all"),
    ]);

    const exportPayload = {
      exportedAt: new Date().toISOString(),
      account: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        createdAt: user.createdAt,
      },
      preferences,
      conversations: conversations.map((c) => ({
        ...c,
        messages: c.messages.map((m) => ({
          ...m,
          parts: m.parts.map((p) =>
            p.kind === "image" ? { ...p, url: undefined } : p
          ),
        })),
      })),
      creations: creations.map(({ dataUrl: _omitSignedUrl, ...rest }) => {
        void _omitSignedUrl;
        return rest;
      }),
    };

    return new Response(JSON.stringify(exportPayload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="aista-account-export-${new Date().toISOString().slice(0, 10)}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return buildErrorJsonResponse(error, "Unable to export account data.");
  }
}
