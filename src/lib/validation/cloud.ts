import { z } from "zod";
import type { ImagePart, MessagePart, UnifiedMessage } from "@/types/ai";

export const CLOUD_VALIDATION_LIMITS = {
  maxThreadPayloadBytes: 524_288, // 512 KB JSON
  maxCreationUploadPayloadBytes: 22 * 1024 * 1024, // 22 MB JSON (covers 15 MB binary in base64)
  maxImportPayloadBytes: 25 * 1024 * 1024,
  maxMessagesPerThread: 200,
  maxImportThreads: 50,
  maxImportCreations: 30,
} as const;

const aspectRatioSchema = z.enum(["1:1", "16:9", "9:16", "4:3", "3:4"]);
const imageStyleSchema = z.enum([
  "None",
  "Photorealistic",
  "Cinematic",
  "Digital art",
  "Anime",
  "Illustration",
  "Architectural",
  "Minimalist",
  "3D render",
]);

const textPartSchema = z.object({
  kind: z.literal("text"),
  text: z.string().max(100_000),
});

const reasoningPartSchema = z.object({
  kind: z.literal("reasoning"),
  text: z.string().max(100_000),
});

const codePartSchema = z.object({
  kind: z.literal("code"),
  language: z.string().max(64),
  code: z.string().max(100_000),
});

const mathPartSchema = z.object({
  kind: z.literal("math"),
  expression: z.string().max(20_000),
  displayMode: z.boolean(),
});

const imagePartSchema = z.object({
  kind: z.literal("image"),
  imageId: z.string().min(1).max(120),
  creationId: z.string().max(120).optional(),
  prompt: z.string().max(4_000),
  effectivePrompt: z.string().max(4_000).optional(),
  style: imageStyleSchema.optional(),
  status: z.enum(["pending", "ready", "error", "aborted"]),
  statusMessage: z.string().max(400).optional(),
  url: z.string().max(4_096).optional(),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]).optional(),
  width: z.number().int().positive().max(8192).optional(),
  height: z.number().int().positive().max(8192).optional(),
  aspectRatio: aspectRatioSchema.optional(),
  steps: z.number().int().positive().max(100).optional(),
  seed: z.number().int().nonnegative().optional(),
  modelId: z.string().max(160).optional(),
  providerId: z.string().max(64).optional(),
  durationMs: z.number().nonnegative().optional(),
  estimatedNeurons: z.number().nonnegative().optional(),
  savedToCreations: z.boolean().optional(),
  createdAt: z.string().max(64).optional(),
  errorMessage: z.string().max(600).optional(),
});

const clarificationPartSchema = z.object({
  kind: z.literal("clarification"),
  clarificationId: z.string().min(1).max(120),
  originalPrompt: z.string().max(12_000),
  question: z.string().max(1_000),
  suggestedImagePrompt: z.string().max(4_000).optional(),
  resolvedChoice: z.enum(["chat", "image"]).optional(),
});

const messagePartSchema = z.discriminatedUnion("kind", [
  textPartSchema,
  reasoningPartSchema,
  codePartSchema,
  mathPartSchema,
  imagePartSchema,
  clarificationPartSchema,
  z.object({
    kind: z.literal("tool_invocation"),
    toolCallId: z.string().max(120),
    toolName: z.string().max(120),
    state: z.enum(["pending", "completed", "error"]),
    inputSummary: z.string().max(1_000).optional(),
  }),
  z.object({
    kind: z.literal("tool_result"),
    toolCallId: z.string().max(120),
    toolName: z.string().max(120),
    outputSummary: z.string().max(4_000),
  }),
  z.object({
    kind: z.literal("attachment"),
    attachmentId: z.string().max(120),
    fileName: z.string().max(260),
    mimeType: z.string().max(120),
    sizeBytes: z.number().nonnegative(),
    status: z.enum(["unsupported", "pending", "ready", "error"]),
  }),
]);

export const unifiedMessageInputSchema = z.object({
  id: z.string().min(1).max(120),
  threadId: z.string().min(1).max(120),
  role: z.enum(["user", "assistant", "system"]),
  parts: z.array(messagePartSchema).max(40),
  status: z.enum([
    "idle",
    "routing",
    "streaming",
    "generating_image",
    "completed",
    "aborted",
    "error",
  ]),
  createdAt: z.string().min(1).max(64),
  updatedAt: z.string().max(64).optional(),
  usage: z
    .object({
      providerId: z.string().max(64).optional(),
      modelId: z.string().max(160).optional(),
      routingDurationMs: z.number().nonnegative().optional(),
      clientVisibleTtftMs: z.number().nonnegative().optional(),
      providerTtftMs: z.number().nonnegative().optional(),
      ttftMs: z.number().nonnegative().optional(),
      totalDurationMs: z.number().nonnegative().optional(),
      tokensPerSecond: z.number().nonnegative().optional(),
      promptTokens: z.number().nonnegative().optional(),
      completionTokens: z.number().nonnegative().optional(),
      inputTokens: z.number().nonnegative().optional(),
      outputTokens: z.number().nonnegative().optional(),
      estimatedNeurons: z.number().nonnegative().optional(),
      finishReason: z.string().max(64).optional(),
      cancelled: z.boolean().optional(),
      measured: z.boolean(),
    })
    .optional(),
  error: z
    .object({
      code: z.string().max(64),
      message: z.string().max(1_000),
      retryable: z.boolean().optional(),
    })
    .optional(),
});

export const conversationUpsertSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().trim().min(1).max(240),
  pinned: z.boolean(),
  createdAt: z.string().min(1).max(64),
  updatedAt: z.string().min(1).max(64),
  preferredChatModelId: z.string().max(160).optional(),
  messages: z
    .array(unifiedMessageInputSchema)
    .max(CLOUD_VALIDATION_LIMITS.maxMessagesPerThread),
});

export const conversationPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(240).optional(),
    pinned: z.boolean().optional(),
  })
  .refine((v) => v.title !== undefined || v.pinned !== undefined, {
    message: "Provide title or pinned update.",
  });

export const creationUploadSchema = z.object({
  id: z.string().min(1).max(120),
  threadId: z.string().max(120).optional(),
  messageClientId: z.string().max(120).optional(),
  scope: z.enum(["creation", "thread"]).default("creation"),
  prompt: z.string().trim().min(1).max(4_000),
  effectivePrompt: z.string().max(4_000).optional(),
  style: imageStyleSchema.optional().default("None"),
  aspectRatio: aspectRatioSchema.default("1:1"),
  width: z.number().int().positive().max(8192),
  height: z.number().int().positive().max(8192),
  steps: z.number().int().positive().max(100).optional(),
  seed: z.number().int().nonnegative().optional(),
  modelId: z.string().min(1).max(160),
  providerId: z.string().min(1).max(64).default("cloudflare"),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]).optional(),
  durationMs: z.number().nonnegative().optional(),
  estimatedNeurons: z.number().nonnegative().optional(),
  base64Data: z.string().min(16),
  createdAt: z.string().max(64).optional(),
});

export const profilePatchSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(60, "Display name must be at most 60 characters."),
  avatarUrl: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .refine(
      (val) => {
        if (!val) return true;
        try {
          const parsed = new URL(val);
          return parsed.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "Avatar URL must be a valid https:// URL." }
    ),
});

export const preferencesPatchSchema = z.object({
  theme: z.enum(["dark", "light", "system"]).optional(),
  preferredChatModel: z.string().max(160).nullable().optional(),
  preferredImageModel: z.string().max(160).nullable().optional(),
  defaultAspectRatio: aspectRatioSchema.optional(),
  defaultImageStyle: imageStyleSchema.optional(),
});

export const guestImportBatchSchema = z.object({
  idempotencyKey: z.string().min(8).max(120),
  threads: z
    .array(conversationUpsertSchema)
    .max(CLOUD_VALIDATION_LIMITS.maxImportThreads),
  creations: z
    .array(creationUploadSchema)
    .max(CLOUD_VALIDATION_LIMITS.maxImportCreations),
});

export function extractPlainTextFromParts(parts: MessagePart[]): string {
  return parts
    .map((p) => {
      if (p.kind === "text") return p.text;
      if (p.kind === "code") return p.code;
      if (p.kind === "math") return p.expression;
      if (p.kind === "image") return `[Image prompt: ${p.prompt}]`;
      return "";
    })
    .filter(Boolean)
    .join("\n")
    .slice(0, 60_000);
}

/**
 * Strips ephemeral blob:/data: URLs before saving JSONB parts into PostgreSQL.
 */
export function sanitizePartsForCloudStorage(parts: MessagePart[]): MessagePart[] {
  return parts.map((part) => {
    if (part.kind !== "image") {
      return part;
    }
    const cleanImage: ImagePart = {
      ...part,
      url: undefined,
    };
    return cleanImage;
  });
}

export function sanitizeMessagesForCloud(
  messages: UnifiedMessage[]
): UnifiedMessage[] {
  return messages.map((msg) => ({
    ...msg,
    parts: sanitizePartsForCloudStorage(msg.parts),
  }));
}
