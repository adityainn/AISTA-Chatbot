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
  prompt: string;
  status: "pending" | "ready" | "error";
  url?: string;
  mimeType?: "image/png" | "image/jpeg" | "image/webp";
  width?: number;
  height?: number;
  aspectRatio?: ImageAspectRatio;
  modelId?: string;
  seed?: number;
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
  | ToolInvocationPart
  | ToolResultPart
  | AttachmentPart;

/**
 * Actual measured telemetry only. Fields remain undefined when unmeasured.
 */
export interface UsageMetadata {
  providerId?: string;
  modelId?: string;
  clientVisibleTtftMs?: number;
  providerTtftMs?: number;
  ttftMs?: number;
  totalDurationMs?: number;
  tokensPerSecond?: number;
  promptTokens?: number;
  completionTokens?: number;
  inputTokens?: number;
  outputTokens?: number;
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

export interface ImageCreationRecord {
  id: string;
  threadId?: string;
  prompt: string;
  style?: string;
  aspectRatio: ImageAspectRatio;
  width: number;
  height: number;
  modelId: string;
  providerId: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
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
      status: "pending" | "ready" | "error";
      message?: string;
    }
  | { type: "image_result"; image: ImagePart }
  | { type: "metadata"; usage: UsageMetadata }
  | { type: "error"; code: string; message: string; retryable: boolean }
  | { type: "done" };
