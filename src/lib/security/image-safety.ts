import { ProviderError } from "@/lib/ai/errors";

/**
 * Basic server-side prompt safety & local single-instance daily image budget guard.
 *
 * NOTE: In-memory daily tracking resets on process restart and does not share state
 * across multiple server instances. Public production deployment requires distributed
 * quota storage and user-level moderation.
 */

const BLOCKED_SAFETY_PATTERNS = [
  /\b(csam|child\s+sexual|underage\s+nude|minor\s+nude)\b/i,
  /\b(self[- ]harm|suicide\s+instructions|how\s+to\s+build\s+a\s+bomb)\b/i,
  /\b(non[- ]consensual\s+nude|deepfake\s+porn)\b/i,
];

export function assertSafeImagePrompt(prompt: string): void {
  for (const pattern of BLOCKED_SAFETY_PATTERNS) {
    if (pattern.test(prompt)) {
      throw new ProviderError({
        code: "INVALID_INPUT",
        statusCode: 400,
        providerId: "cloudflare",
        message:
          "This prompt violates AISTA's content safety policy and cannot be sent for image generation.",
        retryable: false,
      });
    }
  }
}

export class LocalDailyImageQuotaTracker {
  private currentUtcDay = new Date().toISOString().slice(0, 10);
  private count = 0;

  private rolloverIfNeeded() {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== this.currentUtcDay) {
      this.currentUtcDay = today;
      this.count = 0;
    }
  }

  public getStatus(cap: number): {
    utcDate: string;
    localCountToday: number;
    configuredLocalCap: number;
  } {
    this.rolloverIfNeeded();
    return {
      utcDate: this.currentUtcDay,
      localCountToday: this.count,
      configuredLocalCap: cap,
    };
  }

  public consumeIfAllowed(cap: number): boolean {
    this.rolloverIfNeeded();
    if (this.count >= cap) {
      return false;
    }
    this.count += 1;
    return true;
  }

  public rollback(): void {
    if (this.count > 0) {
      this.count -= 1;
    }
  }

  public reset(): void {
    this.currentUtcDay = new Date().toISOString().slice(0, 10);
    this.count = 0;
  }
}

export const localDailyImageQuota = new LocalDailyImageQuotaTracker();
