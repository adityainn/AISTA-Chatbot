/**
 * Unified multimodal domain types shared across AISTA's orchestration layer,
 * persistence adapters, and UI components without exposing provider SDKs.
 */

export type MessageRole = "user" | "assistant" | "system";

export type GenerationStatus =
  | "idle"
  | "routing"
  | "streaming"
  | "generating_image"
  | "completed"
  | "aborted"
  | "error";

export type ImageAspectRatio = "1:1" | "16:9" | "9:16" | "4:3" | "3:4";

export type ImageStylePreset =
  | "None"
  | "Photorealistic"
  | "Cinematic"
  | "Digital art"
  | "Anime"
  | "Illustration"
  | "Architectural"
  | "Minimalist"
  | "3D render";

export interface TextPart {
  kind: "text";
  text: string;
}

export interface ReasoningPart {
  kind: "reasoning";
  text: string;
}

export interface CodeBlockPart {
  kind: "code";
  language: string;
  code: string;
}

export interface MathPart {
  kind: "math";
  expression: string;
  displayMode: boolean;
}

export interface ImagePart {
  kind: "image";
  imageId: string;
  creationId?: string;
  prompt: string;
  effectivePrompt?: string;
  style?: ImageStylePreset;
  status: "pending" | "ready" | "error" | "aborted";
  statusMessage?: string;
  url?: string;
  mimeType?: "image/png" | "image/jpeg" | "image/webp";
  width?: number;
  height?: number;
  aspectRatio?: ImageAspectRatio;
  steps?: number;
  seed?: number;
  modelId?: string;
  providerId?: string;
  durationMs?: number;
  estimatedNeurons?: number;
  savedToCreations?: boolean;
  createdAt?: string;
  errorMessage?: string;
}

export interface ToolInvocationPart {
  kind: "tool_invocation";
  toolCallId: string;
  toolName: string;
  state: "pending" | "completed" | "error";
  inputSummary?: string;
}

export interface ToolResultPart {
  kind: "tool_result";
  toolCallId: string;
  toolName: string;
  outputSummary: string;
}

export interface ClarificationPart {
  kind: "clarification";
  clarificationId: string;
  originalPrompt: string;
  question: string;
  suggestedImagePrompt?: string;
  resolvedChoice?: "chat" | "image";
}

export interface AttachmentPart {
  kind: "attachment";
  attachmentId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: "unsupported" | "pending" | "ready" | "error";
}

export type MessagePart =
  | TextPart
  | ReasoningPart
  | CodeBlockPart
  | MathPart
  | ImagePart
  | ClarificationPart
  | ToolInvocationPart
  | ToolResultPart
  | AttachmentPart;

/**
 * Actual measured telemetry only. Fields remain undefined when unmeasured.
 */
export interface UsageMetadata {
  providerId?: string;
  modelId?: string;
  routingDurationMs?: number;
  clientVisibleTtftMs?: number;
  providerTtftMs?: number;
  ttftMs?: number;
  totalDurationMs?: number;
  tokensPerSecond?: number;
  promptTokens?: number;
  completionTokens?: number;
  inputTokens?: number;
  outputTokens?: number;
  estimatedNeurons?: number;
  finishReason?: string;
  cancelled?: boolean;
  measured: boolean;
}

export interface UnifiedMessage {
  id: string;
  threadId: string;
  role: MessageRole;
  parts: MessagePart[];
  status: GenerationStatus;
  createdAt: string;
  updatedAt?: string;
  usage?: UsageMetadata;
  error?: {
    code: string;
    message: string;
    retryable?: boolean;
  };
}

export interface ConversationThread {
  id: string;
  title: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  messages: UnifiedMessage[];
  preferredChatModelId?: string;
}

export interface ImageModelHealthSummary {
  id: string;
  providerName: string;
  displayName: string;
  description: string;
  license: string;
  zeroDataRetention: boolean;
  supportsCustomDimensions: boolean;
  supportedAspectRatios: ImageAspectRatio[];
  supportsSteps: boolean;
  minSteps: number;
  maxSteps: number;
  defaultSteps: number;
  isHighNeuronCost: boolean;
  freeTierNotes: string;
}

export interface DailyImageLocalUsage {
  utcDate: string;
  localCountToday: number;
  configuredLocalCap: number;
}

export interface ImageCreationRecord {
  id: string;
  threadId?: string;
  prompt: string;
  effectivePrompt?: string;
  style?: ImageStylePreset;
  aspectRatio: ImageAspectRatio;
  width: number;
  height: number;
  steps?: number;
  seed?: number;
  modelId: string;
  providerId: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  durationMs?: number;
  estimatedNeurons?: number;
  /** Ephemeral Object URL for rendering (revoked on cleanup; binary stored as Blob in IndexedDB). */
  dataUrl: string;
  createdAt: string;
}

export type StreamEvent =
  | { type: "status"; status: GenerationStatus }
  | { type: "token"; text: string }
  | { type: "reasoning"; text: string }
  | {
      type: "image_status";
      imageId: string;
      status: "pending" | "ready" | "error" | "aborted";
      message?: string;
    }
  | { type: "image_result"; image: ImagePart }
  | { type: "metadata"; usage: UsageMetadata }
  | { type: "error"; code: string; message: string; retryable: boolean }
  | { type: "done" };
