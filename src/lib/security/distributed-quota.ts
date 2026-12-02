import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { assertServerContext, getServerEnv } from "@/lib/ai/config";
import { ProviderError } from "@/lib/ai/errors";
import { localDailyImageQuota } from "@/lib/security/image-safety";
import { SlidingWindowRateLimiter } from "@/lib/security/rate-limiter";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import type { AccountUsageSummary } from "@/types/auth";

assertServerContext("distributed Upstash quota service");

export type QuotaCategory = "chat" | "image" | "intent";
export type QuotaBackendMode = "upstash_redis" | "local_dev_memory" | "unavailable";

export interface DistributedQuotaLease {
  backend: QuotaBackendMode;
  category: QuotaCategory;
  subjectKey: string;
  utcDate: string;
  requestId: string;
  releaseSlot: () => Promise<void>;
  rollbackDaily: () => Promise<void>;
  getDailyStatus: () => Promise<{
    utcDate: string;
    localCountToday: number;
    configuredLocalCap: number;
  }>;
}

export interface UsageReconciliationInput {
  requestId: string;
  userId: string | null;
  subjectKey: string;
  category: QuotaCategory;
  provider: string;
  model: string;
  outcome: "success" | "failed" | "cancelled" | "rate_limited";
  inputTokens?: number | null;
  outputTokens?: number | null;
  estimatedNeurons?: number | null;
  durationMs?: number | null;
  measurementSource: "provider_reported" | "estimated" | "unavailable";
}

const localChatLimiter = new SlidingWindowRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
  maxConcurrentStreams: 3,
});
const localImageLimiter = new SlidingWindowRateLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  maxConcurrentStreams: 2,
});
const localIntentLimiter = new SlidingWindowRateLimiter({
  windowMs: 60_000,
  maxRequests: 40,
  maxConcurrentStreams: 4,
});

let cachedRedisClient: Redis | null = null;
let cachedRedisSignature: string | null = null;

export function getUpstashRedisClient(): Redis | null {
  const env = getServerEnv();
  // Keep unit tests hermetic unless explicitly testing Redis.
  if (
    env.NODE_ENV === "test" &&
    process.env.AISTA_ENABLE_REDIS_IN_TESTS !== "true"
  ) {
    return null;
  }

  if (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) {
    return null;
  }

  const signature = `${env.UPSTASH_REDIS_REST_URL}|${env.UPSTASH_REDIS_REST_TOKEN.length}`;
  if (cachedRedisClient && cachedRedisSignature === signature) {
    return cachedRedisClient;
  }

  cachedRedisClient = new Redis({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
  });
  cachedRedisSignature = signature;
  return cachedRedisClient;
}

export function getCurrentUtcDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getNextUtcMidnightIso(): string {
  const now = new Date();
  const next = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1,
      0,
      0,
      0,
      0
    )
  );
  return next.toISOString();
}

function getLocalFallbackLimiter(category: QuotaCategory): SlidingWindowRateLimiter {
  switch (category) {
    case "chat":
      return localChatLimiter;
    case "image":
      return localImageLimiter;
    case "intent":
      return localIntentLimiter;
  }
}

function getCategoryLimits(category: QuotaCategory) {
  const env = getServerEnv();
  switch (category) {
    case "chat":
      return {
        userRpm: env.AISTA_UPSTASH_CHAT_RPM,
        globalRpm: env.AISTA_UPSTASH_GLOBAL_CHAT_RPM,
        dailyCap: env.AISTA_UPSTASH_DAILY_CHAT_CAP,
        maxConcurrent: 3,
        slotTtlSeconds: 180,
      };
    case "image":
      return {
        userRpm: env.AISTA_UPSTASH_IMAGE_RPM,
        globalRpm: env.AISTA_UPSTASH_GLOBAL_IMAGE_RPM,
        dailyCap: Math.min(
          env.CLOUDFLARE_DAILY_IMAGE_CAP,
          env.AISTA_UPSTASH_DAILY_IMAGE_CAP
        ),
        maxConcurrent: 2,
        slotTtlSeconds: 90,
      };
    case "intent":
      return {
        userRpm: 40,
        globalRpm: 240,
        dailyCap: 1_000,
        maxConcurrent: 4,
        slotTtlSeconds: 30,
      };
  }
}

export async function acquireDistributedQuotaLease(options: {
  category: QuotaCategory;
  subjectKey: string;
  requestId: string;
  redisOverride?: Redis | null;
}): Promise<DistributedQuotaLease> {
  const env = getServerEnv();
  const limits = getCategoryLimits(options.category);
  const utcDate = getCurrentUtcDateString();
  const redis =
    options.redisOverride !== undefined
      ? options.redisOverride
      : getUpstashRedisClient();

  // Fail closed in production when distributed Redis quota infrastructure is missing.
  if (!redis) {
    if (env.NODE_ENV === "production") {
      throw new ProviderError({
        code: "PROVIDER_UNAVAILABLE",
        statusCode: 503,
        message:
          "Distributed quota service is unavailable. Production requests fail closed until Upstash Redis is reachable.",
        retryable: true,
      });
    }

    const limiter = getLocalFallbackLimiter(options.category);
    const rpmLimit =
      options.category === "chat"
        ? env.AISTA_RATE_LIMIT_RPM
        : options.category === "image"
          ? env.CLOUDFLARE_MAX_IMAGE_RPM
          : 40;
    const rateCheck = await limiter.check(options.subjectKey, rpmLimit);

    if (!rateCheck.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((rateCheck.resetAtMs - Date.now()) / 1000)
      );
      throw new ProviderError({
        code: "RATE_LIMITED",
        retryAfterSeconds,
        message: `Local rate limit exceeded (${rpmLimit}/min). Wait ~${retryAfterSeconds}s.`,
        retryable: true,
      });
    }

    const slot = limiter.acquireConcurrentSlot(options.subjectKey);
    if (!slot.allowed) {
      throw new ProviderError({
        code: "RATE_LIMITED",
        message: `Too many concurrent ${options.category} requests in progress.`,
        retryable: true,
      });
    }

    let consumedLocalImage = false;
    if (options.category === "image") {
      if (!localDailyImageQuota.consumeIfAllowed(env.CLOUDFLARE_DAILY_IMAGE_CAP)) {
        slot.release();
        throw new ProviderError({
          code: "RATE_LIMITED",
          message: `Local daily image safety cap (${env.CLOUDFLARE_DAILY_IMAGE_CAP}/day) reached to protect Cloudflare free-tier Neurons.`,
          retryable: false,
        });
      }
      consumedLocalImage = true;
    }

    return {
      backend: "local_dev_memory",
      category: options.category,
      subjectKey: options.subjectKey,
      utcDate,
      requestId: options.requestId,
      releaseSlot: async () => {
        slot.release();
      },
      rollbackDaily: async () => {
        if (consumedLocalImage) {
          localDailyImageQuota.rollback();
          consumedLocalImage = false;
        }
      },
      getDailyStatus: async () =>
        localDailyImageQuota.getStatus(env.CLOUDFLARE_DAILY_IMAGE_CAP),
    };
  }

  // Real Upstash Redis Distributed Quota Path
  let slotKeyHeld = false;
  let dailyIncremented = false;
  let currentDailyCount = 0;

  const userLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(limits.userRpm, "1 m"),
    prefix: `aista:rl:${options.category}:u`,
  });
  const globalLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(limits.globalRpm, "1 m"),
    prefix: `aista:rl:${options.category}:g`,
  });

  const concKey = `aista:conc:${options.category}:${options.subjectKey}`;
  const dailyKey = `aista:daily:${utcDate}:${options.category}:${options.subjectKey}`;

  try {
    const [userResult, globalResult] = await Promise.all([
      userLimiter.limit(options.subjectKey),
      globalLimiter.limit("all"),
    ]);

    if (!userResult.success) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((userResult.reset - Date.now()) / 1000)
      );
      throw new ProviderError({
        code: "RATE_LIMITED",
        retryAfterSeconds,
        message: `Rate limit exceeded (${limits.userRpm}/min). Wait ~${retryAfterSeconds}s.`,
        retryable: true,
      });
    }

    if (!globalResult.success) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((globalResult.reset - Date.now()) / 1000)
      );
      throw new ProviderError({
        code: "RATE_LIMITED",
        retryAfterSeconds,
        message: `Global provider capacity limit reached. Retry in ~${retryAfterSeconds}s.`,
        retryable: true,
      });
    }

    // Atomic concurrency gate with failsafe TTL
    const activeSlots = await redis.incr(concKey);
    await redis.expire(concKey, limits.slotTtlSeconds);
    if (activeSlots > limits.maxConcurrent) {
      await redis.decr(concKey);
      throw new ProviderError({
        code: "RATE_LIMITED",
        message: `Too many concurrent ${options.category} requests in progress.`,
        retryable: true,
      });
    }
    slotKeyHeld = true;

    // Atomic daily reservation (skip hard daily count increment on fast intent router)
    if (options.category === "chat" || options.category === "image") {
      const newDaily = await redis.incr(dailyKey);
      await redis.expire(dailyKey, 90_000);
      if (newDaily > limits.dailyCap) {
        await redis.decr(dailyKey);
        throw new ProviderError({
          code: "RATE_LIMITED",
          message: `Daily ${options.category} limit (${limits.dailyCap}/day) reached. Resets at 00:00 UTC.`,
          retryable: false,
        });
      }
      dailyIncremented = true;
      currentDailyCount = newDaily;
    }
  } catch (error) {
    if (slotKeyHeld) {
      await redis.decr(concKey).catch(() => {});
    }
    if (error instanceof ProviderError) {
      throw error;
    }
    // Fail closed if Upstash Redis itself errors out
    throw new ProviderError({
      code: "PROVIDER_UNAVAILABLE",
      statusCode: 503,
      message:
        "Distributed quota verification failed (Upstash Redis unreachable). Failing closed to protect free-tier resources.",
      retryable: true,
    });
  }

  let released = false;
  let rolledBack = false;

  return {
    backend: "upstash_redis",
    category: options.category,
    subjectKey: options.subjectKey,
    utcDate,
    requestId: options.requestId,
    releaseSlot: async () => {
      if (released) return;
      released = true;
      try {
        const remaining = await redis.decr(concKey);
        if (remaining <= 0) {
          await redis.del(concKey);
        }
      } catch {
        // Failsafe TTL ensures eventual slot release.
      }
    },
    rollbackDaily: async () => {
      if (!dailyIncremented || rolledBack) return;
      rolledBack = true;
      try {
        const after = await redis.decr(dailyKey);
        currentDailyCount = Math.max(0, after);
        if (after < 0) {
          await redis.set(dailyKey, 0, { ex: 90_000 });
        }
      } catch {
        // Best-effort rollback on Redis errors.
      }
    },
    getDailyStatus: async () => ({
      utcDate,
      localCountToday: currentDailyCount,
      configuredLocalCap: limits.dailyCap,
    }),
  };
}

export async function reconcileUsageEvent(
  input: UsageReconciliationInput,
  redisOverride?: Redis | null
): Promise<void> {
  const utcDate = getCurrentUtcDateString();
  const redis =
    redisOverride !== undefined ? redisOverride : getUpstashRedisClient();

  if (redis) {
    try {
      const idempKey = `aista:rec:${input.requestId}`;
      const acquired = await redis.set(idempKey, "1", { nx: true, ex: 3_600 });
      if (acquired === "OK") {
        const metricsKey = `aista:metrics:${utcDate}:${input.category}:${input.subjectKey}`;
        const p = redis.pipeline();
        p.hincrby(metricsKey, "requests", 1);
        p.hincrby(metricsKey, `outcome:${input.outcome}`, 1);
        if (typeof input.inputTokens === "number" && input.inputTokens > 0) {
          p.hincrby(metricsKey, "inputTokens", Math.round(input.inputTokens));
        }
        if (typeof input.outputTokens === "number" && input.outputTokens > 0) {
          p.hincrby(metricsKey, "outputTokens", Math.round(input.outputTokens));
        }
        if (
          typeof input.estimatedNeurons === "number" &&
          input.estimatedNeurons > 0
        ) {
          p.hincrby(
            metricsKey,
            "milliNeurons",
            Math.round(input.estimatedNeurons * 100)
          );
        }
        p.expire(metricsKey, 172_800);
        await p.exec();
      }
    } catch {
      // Never crash completed AI response stream on telemetry write issues.
    }
  }

  if (input.userId) {
    try {
      const admin = createSupabaseAdminClient();
      if (admin) {
        await admin.from("usage_events").upsert(
          {
            user_id: input.userId,
            request_id: input.requestId,
            provider: input.provider,
            model: input.model,
            category: input.category,
            input_tokens: input.inputTokens ?? null,
            output_tokens: input.outputTokens ?? null,
            estimated_neurons: input.estimatedNeurons ?? null,
            outcome: input.outcome,
            duration_ms: input.durationMs ?? null,
            measurement_source: input.measurementSource,
          },
          { onConflict: "user_id,request_id", ignoreDuplicates: true }
        );
      } else {
        const supabase = await createSupabaseServerClient();
        if (supabase) {
          await supabase.rpc("append_usage_event", {
            p_request_id: input.requestId,
            p_provider: input.provider,
            p_model: input.model,
            p_category: input.category,
            p_input_tokens: input.inputTokens ?? null,
            p_output_tokens: input.outputTokens ?? null,
            p_estimated_neurons: input.estimatedNeurons ?? null,
            p_outcome: input.outcome,
            p_duration_ms: input.durationMs ?? null,
            p_measurement_source: input.measurementSource,
          });
        }
      }
    } catch {
      // Graceful degradation if SQL migrations have not been applied yet.
    }
  }
}

export async function getUserUsageDashboardSummary(
  userId: string,
  storageStats: { usedBytes: number; quotaBytes: number; creationsCount: number }
): Promise<AccountUsageSummary> {
  const env = getServerEnv();
  const utcDate = getCurrentUtcDateString();
  const resetAtIso = getNextUtcMidnightIso();
  const subjectKey = `user:${userId}`;
  const redis = getUpstashRedisClient();

  let distributedBackend: AccountUsageSummary["distributedBackend"] = redis
    ? "upstash_redis"
    : env.NODE_ENV === "production"
      ? "unavailable"
      : "local_dev_memory";

  let chatDaily = 0;
  let imageDaily = 0;
  let chatMetrics: Record<string, string | number> = {};
  let imageMetrics: Record<string, string | number> = {};

  if (redis) {
    try {
      const [cDaily, iDaily, cHash, iHash] = await Promise.all([
        redis.get<number>(`aista:daily:${utcDate}:chat:${subjectKey}`),
        redis.get<number>(`aista:daily:${utcDate}:image:${subjectKey}`),
        redis.hgetall<Record<string, number>>(
          `aista:metrics:${utcDate}:chat:${subjectKey}`
        ),
        redis.hgetall<Record<string, number>>(
          `aista:metrics:${utcDate}:image:${subjectKey}`
        ),
      ]);
      chatDaily = Number(cDaily ?? 0);
      imageDaily = Number(iDaily ?? 0);
      chatMetrics = cHash ?? {};
      imageMetrics = iHash ?? {};
    } catch {
      distributedBackend = "unavailable";
    }
  } else if (env.NODE_ENV !== "production") {
    imageDaily = localDailyImageQuota.getStatus(
      env.CLOUDFLARE_DAILY_IMAGE_CAP
    ).localCountToday;
  }

  let recentEvents: AccountUsageSummary["recentEvents"] = [];
  let dbChatRequests = 0;
  let dbImageRequests = 0;
  let dbInputTokens = 0;
  let dbOutputTokens = 0;
  let dbNeurons = 0;

  try {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { data: events } = await supabase
        .from("usage_events")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(25);

      if (events) {
        recentEvents = events.map((ev) => ({
          id: ev.id as string,
          category: ev.category as "chat" | "image" | "intent",
          provider: ev.provider as string,
          model: ev.model as string,
          outcome: ev.outcome as "success" | "failed" | "cancelled" | "rate_limited",
          inputTokens: ev.input_tokens !== null ? Number(ev.input_tokens) : null,
          outputTokens: ev.output_tokens !== null ? Number(ev.output_tokens) : null,
          estimatedNeurons:
            ev.estimated_neurons !== null ? Number(ev.estimated_neurons) : null,
          durationMs: ev.duration_ms !== null ? Number(ev.duration_ms) : null,
          measurementSource:
            (ev.measurement_source as
              | "provider_reported"
              | "estimated"
              | "unavailable") ?? "unavailable",
          createdAt: ev.created_at as string,
        }));

        for (const ev of recentEvents) {
          if (ev.category === "chat") {
            dbChatRequests += 1;
            dbInputTokens += ev.inputTokens ?? 0;
            dbOutputTokens += ev.outputTokens ?? 0;
          } else if (ev.category === "image") {
            dbImageRequests += 1;
            dbNeurons += ev.estimatedNeurons ?? 0;
          }
        }
      }
    }
  } catch {
    // Usage events table may be uninitialized cleanly.
  }

  const redisInputTokens = Number(chatMetrics.inputTokens ?? 0);
  const redisOutputTokens = Number(chatMetrics.outputTokens ?? 0);
  const redisNeurons = Number(imageMetrics.milliNeurons ?? 0) / 100;

  const effectiveInputTokens = Math.max(redisInputTokens, dbInputTokens);
  const effectiveOutputTokens = Math.max(redisOutputTokens, dbOutputTokens);
  const effectiveNeurons = Math.max(redisNeurons, dbNeurons);

  return {
    distributedBackend,
    utcDate,
    chat: {
      requestsToday: Math.max(chatDaily, Number(chatMetrics.requests ?? 0)),
      dailyCap: env.AISTA_UPSTASH_DAILY_CHAT_CAP,
      remainingRpm: null,
      configuredRpm: env.AISTA_UPSTASH_CHAT_RPM,
      resetAtIso,
      recordedRequests: Math.max(chatDaily, dbChatRequests),
      measuredInputTokens: effectiveInputTokens,
      measuredOutputTokens: effectiveOutputTokens,
      tokenMeasurementNote:
        effectiveInputTokens > 0 || effectiveOutputTokens > 0
          ? "Provider-reported token counts from completed Groq streams."
          : "No provider token telemetry recorded today yet.",
    },
    image: {
      requestsToday: Math.max(imageDaily, Number(imageMetrics.requests ?? 0)),
      dailyCap: Math.min(
        env.CLOUDFLARE_DAILY_IMAGE_CAP,
        env.AISTA_UPSTASH_DAILY_IMAGE_CAP
      ),
      remainingRpm: null,
      configuredRpm: env.AISTA_UPSTASH_IMAGE_RPM,
      resetAtIso,
      recordedRequests: Math.max(imageDaily, dbImageRequests),
      estimatedNeuronsTotal: Math.round(effectiveNeurons * 100) / 100,
      neuronMeasurementNote:
        "Estimated Neurons from Cloudflare model formulas (exact account balance requires Cloudflare dashboard).",
    },
    storage: storageStats,
    recentEvents,
  };
}
