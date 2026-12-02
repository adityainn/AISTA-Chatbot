import type { RateLimitResult, RateLimiter } from "@/lib/security/guards";

/**
 * In-memory sliding-window rate limiter & concurrent stream tracker.
 *
 * NOTE: Suitable only for local development and single-instance processes.
 * Replace with a distributed store (e.g. Redis / Upstash) before multi-instance
 * public deployment.
 */
export class SlidingWindowRateLimiter implements RateLimiter {
  private readonly timestamps = new Map<string, number[]>();
  private readonly activeStreams = new Map<string, number>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly maxConcurrentStreams: number;

  constructor(options?: {
    windowMs?: number;
    maxRequests?: number;
    maxConcurrentStreams?: number;
  }) {
    this.windowMs = options?.windowMs ?? 60_000;
    this.maxRequests = options?.maxRequests ?? 20;
    this.maxConcurrentStreams = options?.maxConcurrentStreams ?? 3;
  }

  private pruneExpiredKeys(cutoff: number): void {
    for (const [key, entries] of this.timestamps.entries()) {
      const active = entries.filter((t) => t > cutoff);
      if (active.length === 0) {
        this.timestamps.delete(key);
      } else {
        this.timestamps.set(key, active);
      }
    }
  }

  public async check(
    identifier: string,
    maxRequestsOverride?: number
  ): Promise<RateLimitResult> {
    const effectiveLimit = maxRequestsOverride ?? this.maxRequests;
    const now = Date.now();
    const cutoff = now - this.windowMs;
    if (this.timestamps.size > 500) {
      this.pruneExpiredKeys(cutoff);
    }
    const recent = (this.timestamps.get(identifier) ?? []).filter(
      (t) => t > cutoff
    );

    if (recent.length >= effectiveLimit) {
      const oldest = recent[0] ?? now;
      return {
        allowed: false,
        remaining: 0,
        resetAtMs: oldest + this.windowMs,
      };
    }

    recent.push(now);
    this.timestamps.set(identifier, recent);

    return {
      allowed: true,
      remaining: Math.max(0, effectiveLimit - recent.length),
      resetAtMs: now + this.windowMs,
    };
  }

  public acquireConcurrentSlot(identifier: string): {
    allowed: boolean;
    release: () => void;
  } {
    const current = this.activeStreams.get(identifier) ?? 0;
    if (current >= this.maxConcurrentStreams) {
      return {
        allowed: false,
        release: () => {},
      };
    }

    this.activeStreams.set(identifier, current + 1);
    let released = false;

    return {
      allowed: true,
      release: () => {
        if (released) {
          return;
        }
        released = true;
        const latest = this.activeStreams.get(identifier) ?? 0;
        if (latest <= 1) {
          this.activeStreams.delete(identifier);
        } else {
          this.activeStreams.set(identifier, latest - 1);
        }
      },
    };
  }

  public reset(): void {
    this.timestamps.clear();
    this.activeStreams.clear();
  }
}

export const defaultChatRateLimiter = new SlidingWindowRateLimiter();
