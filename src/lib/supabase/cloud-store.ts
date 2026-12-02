import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { assertServerContext, getServerEnv } from "@/lib/ai/config";
import { ProviderError } from "@/lib/ai/errors";
import { decodeAndValidateBase64Image } from "@/lib/ai/providers/image/image-validator";
import { extensionFromMimeType } from "@/lib/image/download";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  extractPlainTextFromParts,
  sanitizePartsForCloudStorage,
  type conversationPatchSchema,
  type conversationUpsertSchema,
  type creationUploadSchema,
  type preferencesPatchSchema,
  type profilePatchSchema,
} from "@/lib/validation/cloud";
import type {
  ConversationThread,
  ImageCreationRecord,
  ImagePart,
  MessagePart,
  UnifiedMessage,
} from "@/types/ai";
import type { UserPreferences } from "@/types/auth";

assertServerContext("Supabase cloud store");

export const CREATIONS_BUCKET = "creations";
const SIGNED_URL_TTL_SECONDS = 900; // 15 minutes

interface DbConversationRow {
  id: string;
  user_id: string;
  client_id: string;
  title: string;
  pinned: boolean;
  preferred_chat_model_id: string | null;
  created_at: string;
  updated_at: string;
}

interface DbMessageRow {
  id: string;
  conversation_id: string;
  user_id: string;
  client_id: string;
  role: UnifiedMessage["role"];
  content_text: string;
  parts: MessagePart[];
  model_metadata: UnifiedMessage["usage"] | null;
  sequence_order: number;
  status: UnifiedMessage["status"];
  error_payload: UnifiedMessage["error"] | null;
  created_at: string;
  updated_at: string;
}

interface DbCreationRow {
  id: string;
  user_id: string;
  conversation_id: string | null;
  message_id: string | null;
  client_id: string;
  scope: "creation" | "thread";
  prompt: string;
  effective_prompt: string | null;
  style: ImageCreationRecord["style"] | null;
  storage_bucket: string;
  storage_path: string;
  mime_type: ImageCreationRecord["mimeType"];
  byte_size: number;
  provider: string;
  model: string;
  width: number;
  height: number;
  aspect_ratio: ImageCreationRecord["aspectRatio"];
  duration_ms: number | null;
  estimated_neurons: number | null;
  steps: number | null;
  seed: number | null;
  created_at: string;
}

export function normalizeCloudDbError(
  error: { code?: string; message?: string } | null | undefined,
  fallbackMessage: string
): ProviderError {
  const code = error?.code ?? "";
  const msg = error?.message ?? fallbackMessage;

  if (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.toLowerCase().includes("does not exist") ||
    msg.toLowerCase().includes("schema cache")
  ) {
    return new ProviderError({
      code: "NOT_IMPLEMENTED",
      statusCode: 503,
      message:
        "Cloud database schema or storage bucket is not initialized yet. Run supabase/migrations/*.sql in your Supabase SQL Editor.",
      retryable: false,
    });
  }

  if (code === "42501" || msg.toLowerCase().includes("row-level security")) {
    return new ProviderError({
      code: "PUBLIC_ACCESS_DISABLED",
      statusCode: 403,
      message: "Access denied by cloud ownership policy.",
      retryable: false,
    });
  }

  return new ProviderError({
    code: "PROVIDER_UNAVAILABLE",
    statusCode: 503,
    message: fallbackMessage,
    retryable: true,
  });
}

async function getServerDbOrThrow(): Promise<SupabaseClient> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    throw new ProviderError({
      code: "MISSING_CREDENTIALS",
      statusCode: 503,
      message: "Supabase backend is not configured.",
      retryable: false,
    });
  }
  return supabase;
}

async function signStoragePaths(
  supabase: SupabaseClient,
  paths: string[]
): Promise<Map<string, string>> {
  const urlMap = new Map<string, string>();
  const uniquePaths = Array.from(new Set(paths.filter(Boolean)));
  if (uniquePaths.length === 0) {
    return urlMap;
  }

  const { data, error } = await supabase.storage
    .from(CREATIONS_BUCKET)
    .createSignedUrls(uniquePaths, SIGNED_URL_TTL_SECONDS);

  if (error || !data) {
    return urlMap;
  }

  for (const entry of data) {
    if (entry.path && entry.signedUrl) {
      urlMap.set(entry.path, entry.signedUrl);
    }
  }
  return urlMap;
}

async function buildSignedImageLookupForUser(
  supabase: SupabaseClient,
  userId: string
): Promise<Map<string, string>> {
  const { data: creations } = await supabase
    .from("creations")
    .select("client_id, storage_path")
    .eq("user_id", userId);

  if (!creations || creations.length === 0) {
    return new Map();
  }

  const paths = creations
    .map((c) => c.storage_path as string)
    .filter((p) => p.startsWith(`${userId}/`));

  const signedByPath = await signStoragePaths(supabase, paths);
  const byClientId = new Map<string, string>();

  for (const row of creations) {
    const signed = signedByPath.get(row.storage_path as string);
    if (signed) {
      byClientId.set(row.client_id as string, signed);
    }
  }

  return byClientId;
}

function mapDbMessagesToThreads(
  convs: DbConversationRow[],
  msgs: DbMessageRow[],
  signedByClientId: Map<string, string>
): ConversationThread[] {
  const convIdToMessages = new Map<string, UnifiedMessage[]>();

  for (const row of msgs) {
    const hydratedParts = (Array.isArray(row.parts) ? row.parts : []).map(
      (part): MessagePart => {
        if (part.kind !== "image") return part;
        const img = part as ImagePart;
        const signedUrl =
          signedByClientId.get(img.imageId) ??
          (img.creationId ? signedByClientId.get(img.creationId) : undefined);
        return {
          ...img,
          url: signedUrl,
        };
      }
    );

    const unified: UnifiedMessage = {
      id: row.client_id,
      threadId: "",
      role: row.role,
      parts: hydratedParts,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      usage: row.model_metadata ?? undefined,
      error: row.error_payload ?? undefined,
    };

    const existing = convIdToMessages.get(row.conversation_id) ?? [];
    existing.push(unified);
    convIdToMessages.set(row.conversation_id, existing);
  }

  return convs.map((conv) => {
    const threadMessages = (convIdToMessages.get(conv.id) ?? []).map((m) => ({
      ...m,
      threadId: conv.client_id,
    }));

    return {
      id: conv.client_id,
      title: conv.title,
      pinned: conv.pinned,
      createdAt: conv.created_at,
      updatedAt: conv.updated_at,
      preferredChatModelId: conv.preferred_chat_model_id ?? undefined,
      messages: threadMessages,
    };
  });
}

export async function listCloudConversations(
  userId: string,
  searchQuery?: string
): Promise<ConversationThread[]> {
  const supabase = await getServerDbOrThrow();

  let convQuery = supabase
    .from("conversations")
    .select("*")
    .eq("user_id", userId)
    .order("pinned", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(200);

  if (searchQuery && searchQuery.trim().length > 0) {
    convQuery = convQuery.ilike("title", `%${searchQuery.trim()}%`);
  }

  const { data: convs, error: convErr } = await convQuery;
  if (convErr) {
    throw normalizeCloudDbError(convErr, "Unable to list cloud conversations.");
  }
  if (!convs || convs.length === 0) {
    return [];
  }

  const convIds = convs.map((c) => c.id as string);
  const { data: msgs, error: msgErr } = await supabase
    .from("messages")
    .select("*")
    .eq("user_id", userId)
    .in("conversation_id", convIds)
    .order("sequence_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (msgErr) {
    throw normalizeCloudDbError(msgErr, "Unable to load conversation messages.");
  }

  const signedLookup = await buildSignedImageLookupForUser(supabase, userId);
  return mapDbMessagesToThreads(
    convs as DbConversationRow[],
    (msgs ?? []) as DbMessageRow[],
    signedLookup
  );
}

export async function getCloudConversationByClientId(
  userId: string,
  clientId: string
): Promise<ConversationThread | null> {
  const supabase = await getServerDbOrThrow();
  const { data: conv, error: convErr } = await supabase
    .from("conversations")
    .select("*")
    .eq("user_id", userId)
    .eq("client_id", clientId)
    .maybeSingle();

  if (convErr) {
    throw normalizeCloudDbError(convErr, "Unable to read conversation.");
  }
  if (!conv) {
    return null;
  }

  const { data: msgs, error: msgErr } = await supabase
    .from("messages")
    .select("*")
    .eq("user_id", userId)
    .eq("conversation_id", conv.id)
    .order("sequence_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (msgErr) {
    throw normalizeCloudDbError(msgErr, "Unable to read conversation messages.");
  }

  const signedLookup = await buildSignedImageLookupForUser(supabase, userId);
  const [mapped] = mapDbMessagesToThreads(
    [conv as DbConversationRow],
    (msgs ?? []) as DbMessageRow[],
    signedLookup
  );
  return mapped ?? null;
}

export async function upsertCloudConversation(
  userId: string,
  input: z.infer<typeof conversationUpsertSchema>
): Promise<{ conversationUuid: string; threadId: string }> {
  const supabase = await getServerDbOrThrow();

  const { data: convRow, error: convErr } = await supabase
    .from("conversations")
    .upsert(
      {
        user_id: userId,
        client_id: input.id,
        title: input.title,
        pinned: input.pinned,
        preferred_chat_model_id: input.preferredChatModelId ?? null,
        created_at: input.createdAt,
        updated_at: input.updatedAt,
      },
      { onConflict: "user_id,client_id" }
    )
    .select("id")
    .single();

  if (convErr || !convRow) {
    throw normalizeCloudDbError(convErr, "Unable to save conversation.");
  }

  const conversationUuid = convRow.id as string;

  if (input.messages.length > 0) {
    const messageRows = input.messages.map((msg, index) => {
      const cleanParts = sanitizePartsForCloudStorage(msg.parts as MessagePart[]);
      return {
        conversation_id: conversationUuid,
        user_id: userId,
        client_id: msg.id,
        role: msg.role,
        content_text: extractPlainTextFromParts(cleanParts),
        parts: cleanParts,
        model_metadata: msg.usage ?? null,
        sequence_order: index,
        status: msg.status,
        error_payload: msg.error ?? null,
        created_at: msg.createdAt,
        updated_at: msg.updatedAt ?? msg.createdAt,
      };
    });

    const { error: msgErr } = await supabase
      .from("messages")
      .upsert(messageRows, { onConflict: "conversation_id,client_id" });

    if (msgErr) {
      throw normalizeCloudDbError(msgErr, "Unable to persist conversation messages.");
    }

    // Remove truncated messages after edit-and-resubmit or regenerate cleanly.
    const { data: existingIds } = await supabase
      .from("messages")
      .select("client_id")
      .eq("conversation_id", conversationUuid)
      .eq("user_id", userId);

    if (existingIds) {
      const retainedSet = new Set(input.messages.map((m) => m.id));
      const staleClientIds = existingIds
        .map((r) => r.client_id as string)
        .filter((cid) => !retainedSet.has(cid));

      if (staleClientIds.length > 0) {
        await supabase
          .from("messages")
          .delete()
          .eq("conversation_id", conversationUuid)
          .eq("user_id", userId)
          .in("client_id", staleClientIds);
      }
    }
  } else {
    await supabase
      .from("messages")
      .delete()
      .eq("conversation_id", conversationUuid)
      .eq("user_id", userId);
  }

  return { conversationUuid, threadId: input.id };
}

export async function patchCloudConversation(
  userId: string,
  clientId: string,
  patch: z.infer<typeof conversationPatchSchema>
): Promise<void> {
  const supabase = await getServerDbOrThrow();

  const updateFields: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.title !== undefined) updateFields.title = patch.title;
  if (patch.pinned !== undefined) updateFields.pinned = patch.pinned;

  const { error } = await supabase
    .from("conversations")
    .update(updateFields)
    .eq("user_id", userId)
    .eq("client_id", clientId);

  if (error) {
    throw normalizeCloudDbError(error, "Unable to update conversation.");
  }
}

export async function deleteCloudConversation(
  userId: string,
  clientId: string
): Promise<void> {
  const supabase = await getServerDbOrThrow();

  const { data: conv } = await supabase
    .from("conversations")
    .select("id")
    .eq("user_id", userId)
    .eq("client_id", clientId)
    .maybeSingle();

  const { data: threadCreations } = conv
    ? await supabase
        .from("creations")
        .select("id, storage_path")
        .eq("user_id", userId)
        .eq("scope", "thread")
        .eq("conversation_id", conv.id as string)
    : { data: [] };

  const { error } = await supabase
    .from("conversations")
    .delete()
    .eq("user_id", userId)
    .eq("client_id", clientId);

  if (error) {
    throw normalizeCloudDbError(error, "Unable to delete conversation.");
  }

  if (threadCreations && threadCreations.length > 0) {
    const paths = threadCreations.map((c) => c.storage_path as string);
    await supabase.storage.from(CREATIONS_BUCKET).remove(paths);
    await supabase
      .from("creations")
      .delete()
      .eq("user_id", userId)
      .in(
        "id",
        threadCreations.map((c) => c.id as string)
      );
  }
}

export async function getUserStorageUsageBytes(
  userId: string
): Promise<{ usedBytes: number; creationsCount: number; quotaBytes: number }> {
  const supabase = await getServerDbOrThrow();
  const env = getServerEnv();
  const { data, error } = await supabase
    .from("creations")
    .select("byte_size")
    .eq("user_id", userId);

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return {
        usedBytes: 0,
        creationsCount: 0,
        quotaBytes: env.AISTA_MAX_STORAGE_BYTES_PER_USER,
      };
    }
    throw normalizeCloudDbError(error, "Unable to measure storage usage.");
  }

  const usedBytes = (data ?? []).reduce(
    (sum, r) => sum + Number(r.byte_size ?? 0),
    0
  );

  return {
    usedBytes,
    creationsCount: data?.length ?? 0,
    quotaBytes: env.AISTA_MAX_STORAGE_BYTES_PER_USER,
  };
}

export async function listCloudCreations(
  userId: string,
  scope: "creation" | "all" = "creation"
): Promise<ImageCreationRecord[]> {
  const supabase = await getServerDbOrThrow();

  let query = supabase
    .from("creations")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (scope === "creation") {
    query = query.eq("scope", "creation");
  }

  const { data, error } = await query;
  if (error) {
    throw normalizeCloudDbError(error, "Unable to load cloud creations.");
  }
  if (!data || data.length === 0) {
    return [];
  }

  const rows = data as DbCreationRow[];
  const signedMap = await signStoragePaths(
    supabase,
    rows.map((r) => r.storage_path)
  );

  return rows.map((row) => ({
    id: row.client_id,
    threadId: undefined,
    prompt: row.prompt,
    effectivePrompt: row.effective_prompt ?? undefined,
    style: row.style ?? "None",
    aspectRatio: row.aspect_ratio,
    width: row.width,
    height: row.height,
    steps: row.steps ?? undefined,
    seed: row.seed ?? undefined,
    modelId: row.model,
    providerId: row.provider,
    mimeType: row.mime_type,
    durationMs: row.duration_ms ?? undefined,
    estimatedNeurons:
      row.estimated_neurons !== null ? Number(row.estimated_neurons) : undefined,
    dataUrl:
      signedMap.get(row.storage_path) ??
      `/api/creations/${encodeURIComponent(row.client_id)}/download?inline=1`,
    createdAt: row.created_at,
  }));
}

export async function uploadCloudCreation(
  userId: string,
  input: z.infer<typeof creationUploadSchema>
): Promise<ImageCreationRecord> {
  const supabase = await getServerDbOrThrow();
  const validated = decodeAndValidateBase64Image({
    base64Input: input.base64Data,
    fallbackWidth: input.width,
    fallbackHeight: input.height,
    providerId: input.providerId,
  });

  const usage = await getUserStorageUsageBytes(userId);
  if (usage.usedBytes + validated.bytes.byteLength > usage.quotaBytes) {
    throw new ProviderError({
      code: "RATE_LIMITED",
      statusCode: 413,
      message: `Cloud image storage limit (${Math.round(usage.quotaBytes / (1024 * 1024))} MB) reached. Delete older creations to free space.`,
      retryable: false,
    });
  }

  let conversationUuid: string | null = null;
  if (input.threadId) {
    const { data: conv } = await supabase
      .from("conversations")
      .select("id")
      .eq("user_id", userId)
      .eq("client_id", input.threadId)
      .maybeSingle();
    if (conv) {
      conversationUuid = conv.id as string;
    }
  }

  const ext = extensionFromMimeType(validated.mimeType);
  const safeClientId = input.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  const safeThreadPrefix =
    input.scope === "thread" && input.threadId
      ? `${input.threadId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48)}_`
      : "";
  const storagePath = `${userId}/${input.scope}/${safeThreadPrefix}${safeClientId}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from(CREATIONS_BUCKET)
    .upload(storagePath, validated.bytes, {
      contentType: validated.mimeType,
      upsert: true,
      cacheControl: "3600",
    });

  if (uploadErr) {
    throw normalizeCloudDbError(uploadErr, "Unable to upload image to private cloud storage.");
  }

  const createdAt = input.createdAt ?? new Date().toISOString();
  const { error: dbErr } = await supabase.from("creations").upsert(
    {
      user_id: userId,
      conversation_id: conversationUuid,
      client_id: safeClientId,
      scope: input.scope,
      prompt: input.prompt,
      effective_prompt: input.effectivePrompt ?? null,
      style: input.style ?? "None",
      storage_bucket: CREATIONS_BUCKET,
      storage_path: storagePath,
      mime_type: validated.mimeType,
      byte_size: validated.bytes.byteLength,
      provider: input.providerId,
      model: input.modelId,
      width: validated.width,
      height: validated.height,
      aspect_ratio: input.aspectRatio,
      duration_ms: input.durationMs ?? null,
      estimated_neurons: input.estimatedNeurons ?? null,
      steps: input.steps ?? null,
      seed: input.seed ?? null,
      created_at: createdAt,
    },
    { onConflict: "user_id,client_id" }
  );

  if (dbErr) {
    // Partial failure rollback: never leave orphaned private blobs behind.
    await supabase.storage.from(CREATIONS_BUCKET).remove([storagePath]);
    throw normalizeCloudDbError(dbErr, "Unable to record image creation metadata.");
  }

  const signedMap = await signStoragePaths(supabase, [storagePath]);

  return {
    id: safeClientId,
    threadId: input.threadId,
    prompt: input.prompt,
    effectivePrompt: input.effectivePrompt,
    style: input.style,
    aspectRatio: input.aspectRatio,
    width: validated.width,
    height: validated.height,
    steps: input.steps,
    seed: input.seed,
    modelId: input.modelId,
    providerId: input.providerId,
    mimeType: validated.mimeType,
    durationMs: input.durationMs,
    estimatedNeurons: input.estimatedNeurons,
    dataUrl:
      signedMap.get(storagePath) ??
      `/api/creations/${encodeURIComponent(safeClientId)}/download?inline=1`,
    createdAt,
  };
}

export async function deleteCloudCreation(
  userId: string,
  clientId: string
): Promise<void> {
  const supabase = await getServerDbOrThrow();

  const { data: row, error: fetchErr } = await supabase
    .from("creations")
    .select("id, storage_path")
    .eq("user_id", userId)
    .eq("client_id", clientId)
    .maybeSingle();

  if (fetchErr) {
    throw normalizeCloudDbError(fetchErr, "Unable to locate creation record.");
  }
  if (!row) {
    return;
  }

  const storagePath = row.storage_path as string;
  if (!storagePath.startsWith(`${userId}/`)) {
    throw new ProviderError({
      code: "PUBLIC_ACCESS_DISABLED",
      statusCode: 403,
      message: "Access denied to creation storage object.",
      retryable: false,
    });
  }

  const { error: removeErr } = await supabase.storage
    .from(CREATIONS_BUCKET)
    .remove([storagePath]);

  if (removeErr) {
    throw normalizeCloudDbError(
      removeErr,
      "Unable to remove image object from private storage."
    );
  }

  const { error: deleteErr } = await supabase
    .from("creations")
    .delete()
    .eq("user_id", userId)
    .eq("id", row.id);

  if (deleteErr) {
    throw normalizeCloudDbError(deleteErr, "Unable to delete creation metadata.");
  }
}

export async function renewCloudCreationSignedUrl(
  userId: string,
  clientId: string
): Promise<{ signedUrl: string; expiresInSeconds: number }> {
  const supabase = await getServerDbOrThrow();

  const { data: row, error } = await supabase
    .from("creations")
    .select("storage_path")
    .eq("user_id", userId)
    .eq("client_id", clientId)
    .maybeSingle();

  if (error) {
    throw normalizeCloudDbError(error, "Unable to find creation.");
  }
  if (!row) {
    throw new ProviderError({
      code: "INVALID_INPUT",
      statusCode: 404,
      message: "Image creation not found.",
      retryable: false,
    });
  }

  const { data: signedData, error: signErr } = await supabase.storage
    .from(CREATIONS_BUCKET)
    .createSignedUrl(row.storage_path as string, SIGNED_URL_TTL_SECONDS);

  if (signErr || !signedData?.signedUrl) {
    throw normalizeCloudDbError(signErr, "Unable to generate signed image URL.");
  }

  return {
    signedUrl: signedData.signedUrl,
    expiresInSeconds: SIGNED_URL_TTL_SECONDS,
  };
}

export async function downloadCloudCreationBlob(
  userId: string,
  clientId: string
): Promise<{
  bytes: ArrayBuffer;
  mimeType: ImageCreationRecord["mimeType"];
  prompt: string;
}> {
  const supabase = await getServerDbOrThrow();

  const { data: row, error } = await supabase
    .from("creations")
    .select("storage_path, mime_type, prompt")
    .eq("user_id", userId)
    .eq("client_id", clientId)
    .maybeSingle();

  if (error) {
    throw normalizeCloudDbError(error, "Unable to locate creation.");
  }
  if (!row) {
    throw new ProviderError({
      code: "INVALID_INPUT",
      statusCode: 404,
      message: "Image creation not found.",
      retryable: false,
    });
  }

  const { data: blob, error: dlErr } = await supabase.storage
    .from(CREATIONS_BUCKET)
    .download(row.storage_path as string);

  if (dlErr || !blob) {
    throw normalizeCloudDbError(dlErr, "Unable to download image from private storage.");
  }

  return {
    bytes: await blob.arrayBuffer(),
    mimeType: row.mime_type as ImageCreationRecord["mimeType"],
    prompt: row.prompt as string,
  };
}

export async function getUserPreferences(
  userId: string
): Promise<UserPreferences> {
  const supabase = await getServerDbOrThrow();
  const { data, error } = await supabase
    .from("user_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return {
        theme: "dark",
        preferredChatModel: null,
        preferredImageModel: null,
        defaultAspectRatio: "1:1",
        defaultImageStyle: "None",
      };
    }
    throw normalizeCloudDbError(error, "Unable to load preferences.");
  }

  return {
    theme: (data?.theme as UserPreferences["theme"]) ?? "dark",
    preferredChatModel: (data?.preferred_chat_model as string | null) ?? null,
    preferredImageModel: (data?.preferred_image_model as string | null) ?? null,
    defaultAspectRatio:
      (data?.default_aspect_ratio as UserPreferences["defaultAspectRatio"]) ??
      "1:1",
    defaultImageStyle:
      (data?.default_image_style as UserPreferences["defaultImageStyle"]) ??
      "None",
    updatedAt: data?.updated_at as string | undefined,
  };
}

export async function updateUserPreferences(
  userId: string,
  patch: z.infer<typeof preferencesPatchSchema>
): Promise<UserPreferences> {
  const supabase = await getServerDbOrThrow();

  const existing = await getUserPreferences(userId);
  const merged = {
    user_id: userId,
    theme: patch.theme ?? existing.theme,
    preferred_chat_model:
      patch.preferredChatModel !== undefined
        ? patch.preferredChatModel
        : existing.preferredChatModel,
    preferred_image_model:
      patch.preferredImageModel !== undefined
        ? patch.preferredImageModel
        : existing.preferredImageModel,
    default_aspect_ratio: patch.defaultAspectRatio ?? existing.defaultAspectRatio,
    default_image_style: patch.defaultImageStyle ?? existing.defaultImageStyle,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from("user_preferences")
    .upsert(merged, { onConflict: "user_id" });

  if (error) {
    throw normalizeCloudDbError(error, "Unable to save preferences.");
  }

  return {
    theme: merged.theme,
    preferredChatModel: merged.preferred_chat_model,
    preferredImageModel: merged.preferred_image_model,
    defaultAspectRatio: merged.default_aspect_ratio,
    defaultImageStyle: merged.default_image_style,
    updatedAt: merged.updated_at,
  };
}

export async function updateUserProfile(
  userId: string,
  patch: z.infer<typeof profilePatchSchema>
): Promise<{ displayName: string; avatarUrl: string | null }> {
  const supabase = await getServerDbOrThrow();

  const { error: dbErr } = await supabase.from("profiles").upsert(
    {
      id: userId,
      display_name: patch.displayName,
      avatar_url: patch.avatarUrl ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );

  if (dbErr) {
    throw normalizeCloudDbError(dbErr, "Unable to update profile.");
  }

  await supabase.auth.updateUser({
    data: {
      display_name: patch.displayName,
      avatar_url: patch.avatarUrl ?? null,
    },
  });

  return {
    displayName: patch.displayName,
    avatarUrl: patch.avatarUrl ?? null,
  };
}
