import type { ImageAspectRatio, ImageStylePreset } from "@/types/ai";

/**
 * Shared authentication, user profile, preferences, and quota summary types.
 * Safe for both Client and Server Components (no secrets or server-only tokens).
 */

export type ThemePreference = "dark" | "light" | "system";

export interface AuthenticatedUser {
  id: string;
  email: string | null;
  emailConfirmed: boolean;
  displayName: string;
  avatarUrl: string | null;
  createdAt: string | null;
}

export interface UserPreferences {
  theme: ThemePreference;
  preferredChatModel: string | null;
  preferredImageModel: string | null;
  defaultAspectRatio: ImageAspectRatio;
  defaultImageStyle: ImageStylePreset;
  updatedAt?: string;
}

export interface AccountUsageCategory {
  requestsToday: number;
  dailyCap: number;
  remainingRpm: number | null;
  configuredRpm: number;
  resetAtIso: string;
}

export interface AccountUsageSummary {
  distributedBackend: "upstash_redis" | "local_dev_memory" | "unavailable";
  utcDate: string;
  chat: AccountUsageCategory & {
    recordedRequests: number;
    measuredInputTokens: number;
    measuredOutputTokens: number;
    tokenMeasurementNote: string;
  };
  image: AccountUsageCategory & {
    recordedRequests: number;
    estimatedNeuronsTotal: number;
    neuronMeasurementNote: string;
  };
  storage: {
    usedBytes: number;
    quotaBytes: number;
    creationsCount: number;
  };
  recentEvents: Array<{
    id: string;
    category: "chat" | "image" | "intent";
    provider: string;
    model: string;
    outcome: "success" | "failed" | "cancelled" | "rate_limited";
    inputTokens: number | null;
    outputTokens: number | null;
    estimatedNeurons: number | null;
    durationMs: number | null;
    measurementSource: "provider_reported" | "estimated" | "unavailable";
    createdAt: string;
  }>;
}

export interface ImportBatchSummary {
  id: string;
  idempotencyKey: string;
  status: "in_progress" | "completed" | "partial_failed" | "failed";
  threadsTotal: number;
  threadsImported: number;
  creationsTotal: number;
  creationsImported: number;
  errorSummary?: string | null;
  startedAt: string;
  completedAt?: string | null;
}
