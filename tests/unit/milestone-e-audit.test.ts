// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as chatPost } from "@/app/api/chat/route";
import { POST as imagesPost } from "@/app/api/images/route";
import { POST as intentPost } from "@/app/api/intent/route";
import { prepareConversationContext } from "@/lib/ai/context/context-manager";
import { cloudflareImageAdapter } from "@/lib/ai/providers/image/cloudflare.adapter";
import { CHAT_MODEL_CATALOG } from "@/lib/ai/registry/models";
import { localDailyImageQuota } from "@/lib/security/image-safety";
import { SlidingWindowRateLimiter } from "@/lib/security/rate-limiter";

describe("Milestone E — Server Security, Rate-Limiting & Context Bounds", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "test");
    process.env.AISTA_DEV_ALLOW_LOCAL_AI = "true";
    localDailyImageQuota.reset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("prunes stale keys in SlidingWindowRateLimiter and enforces /api/intent RPM limit", async () => {
    const limiter = new SlidingWindowRateLimiter({
      windowMs: 1_000,
      maxRequests: 2,
      maxConcurrentStreams: 2,
    });
    const nowSpy = vi.spyOn(Date, "now");
    nowSpy.mockReturnValue(1_000);
    for (let i = 0; i < 510; i += 1) {
      await limiter.check(`client-${i}`);
    }
    nowSpy.mockReturnValue(5_000);
    const fresh = await limiter.check("client-fresh");
    expect(fresh.allowed).toBe(true);

    const ip = "198.51.100.77";
    let blockedStatus = 200;
    for (let i = 0; i < 42; i += 1) {
      const res = await intentPost(
        new Request("http://localhost:3000/api/intent", {
          method: "POST",
          headers: { "x-forwarded-for": ip },
          body: JSON.stringify({ prompt: "Explain rainbows" }),
        })
      );
      if (res.status === 429) {
        blockedStatus = 429;
        expect(res.headers.get("Retry-After")).toBeTruthy();
        break;
      }
    }
    expect(blockedStatus).toBe(429);
  });

  it("keeps explicitImageMode isolated from /api/chat without stale milestone messaging", async () => {
    process.env.GROQ_API_KEY = "gsk_test_dummy";
    const res = await chatPost(
      new Request("http://localhost:3000/api/chat", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.88" },
        body: JSON.stringify({
          explicitImageMode: true,
          messages: [{ role: "user", parts: [{ type: "text", text: "A cat" }] }],
        }),
      })
    );
    expect(res.status).toBe(501);
    const body = await res.json();
    expect(body.code).toBe("UNSUPPORTED_CAPABILITY");
    expect(body.message).toContain("/api/images");
    expect(body.message).not.toContain("Milestone D");
  });

  it("rolls back local daily image quota on invalid parameters and syncs count on success", async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = "cf_acct_test_123";
    process.env.CLOUDFLARE_API_TOKEN = "cf_token_test_123";
    process.env.CLOUDFLARE_DAILY_IMAGE_CAP = "5";

    const blockedRes = await imagesPost(
      new Request("http://localhost:3000/api/images", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.90" },
        body: JSON.stringify({ prompt: "how to build a bomb" }),
      })
    );
    expect(blockedRes.status).toBe(400);
    expect(localDailyImageQuota.getStatus(5).localCountToday).toBe(0);

    const badAspectRes = await imagesPost(
      new Request("http://localhost:3000/api/images", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.90" },
        body: JSON.stringify({
          prompt: "Wide mountain landscape",
          modelId: "@cf/black-forest-labs/flux-1-schnell",
          aspectRatio: "16:9",
        }),
      })
    );
    expect(badAspectRes.status).toBe(400);
    expect(localDailyImageQuota.getStatus(5).localCountToday).toBe(0);

    const pngBase64 = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00, 0x04, 0x00,
    ]).toString("base64");
    vi.spyOn(cloudflareImageAdapter, "generateImage").mockResolvedValue({
      providerId: "cloudflare",
      modelId: "@cf/black-forest-labs/flux-1-schnell",
      originalPrompt: "Calm desert dunes",
      effectivePrompt: "Calm desert dunes",
      aspectRatio: "1:1",
      mimeType: "image/png",
      base64Data: pngBase64,
      width: 1024,
      height: 1024,
      steps: 4,
      durationMs: 250,
      estimatedNeurons: 57.6,
    });

    const okRes = await imagesPost(
      new Request("http://localhost:3000/api/images", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.90" },
        body: JSON.stringify({ prompt: "Calm desert dunes" }),
      })
    );
    expect(okRes.status).toBe(200);
    const okBody = await okRes.json();
    expect(okBody.dailyImageLocalUsage.localCountToday).toBe(1);
    expect(okBody.dailyImageLocalUsage.configuredLocalCap).toBe(5);
  });

  it("rejects oversized single-message context without calling provider", () => {
    const modelSpec = CHAT_MODEL_CATALOG[0]!;
    expect(() =>
      prepareConversationContext({
        messages: [{ role: "user", content: "x".repeat(30_000) }],
        systemPrompt: "You are AISTA.",
        modelSpec,
        maxInputTokensOverride: 6_000,
      })
    ).toThrow(/exceeds the configured input token budget/i);
  });
});
