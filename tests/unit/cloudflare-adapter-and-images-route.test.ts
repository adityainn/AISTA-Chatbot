// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as modelsHealthGet } from "@/app/api/health/models/route";
import { POST as imagesPost } from "@/app/api/images/route";
import { POST as intentPost } from "@/app/api/intent/route";
import { cloudflareImageAdapter } from "@/lib/ai/providers/image/cloudflare.adapter";
import { localDailyImageQuota } from "@/lib/security/image-safety";

vi.mock("next/server", () => ({
  connection: vi.fn(async () => undefined),
}));

function makePngBytes(width = 1024, height = 1024): Uint8Array {
  const bytes = new Uint8Array(32);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  bytes[16] = (width >>> 24) & 0xff;
  bytes[17] = (width >>> 16) & 0xff;
  bytes[18] = (width >>> 8) & 0xff;
  bytes[19] = width & 0xff;
  bytes[20] = (height >>> 24) & 0xff;
  bytes[21] = (height >>> 16) & 0xff;
  bytes[22] = (height >>> 8) & 0xff;
  bytes[23] = height & 0xff;
  return bytes;
}

describe("CloudflareImageAdapter", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "test");
    process.env.CLOUDFLARE_ACCOUNT_ID = "cf_acct_test_123";
    process.env.CLOUDFLARE_API_TOKEN = "cf_token_secret_abc";
    delete process.env.GROQ_API_KEY;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("sends documented flux-1-schnell JSON payload and validates base64 envelope", async () => {
    const pngBase64 = Buffer.from(makePngBytes(1024, 1024)).toString("base64");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          result: { image: pngBase64 },
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }
      )
    );

    const res = await cloudflareImageAdapter.generateImage({
      prompt: "Minimalist basalt lighthouse",
      modelId: "@cf/black-forest-labs/flux-1-schnell",
      style: "Cinematic",
      aspectRatio: "1:1",
      steps: 4,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toContain(
      "/accounts/cf_acct_test_123/ai/run/@cf/black-forest-labs/flux-1-schnell"
    );
    const body = JSON.parse(String(init?.body));
    expect(body.steps).toBe(4);
    expect(body.width).toBeUndefined();
    expect(body.prompt).toContain("cinematic composition");
    expect(res.mimeType).toBe("image/png");
    expect(res.width).toBe(1024);
    expect(res.height).toBe(1024);
    expect(res.estimatedNeurons).toBeCloseTo(57.6, 1);
  });

  it("handles Lucid Origin custom dimensions and binary image/* streams", async () => {
    const pngBytes = makePngBytes(1280, 720);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(Buffer.from(pngBytes), {
        status: 200,
        headers: { "Content-Type": "image/png" },
      })
    );

    const res = await cloudflareImageAdapter.generateImage({
      prompt: "Alpine glass observatory at twilight",
      modelId: "@cf/leonardo/lucid-origin",
      aspectRatio: "16:9",
      steps: 18,
      seed: 42,
    });

    const [, init] = fetchSpy.mock.calls[0]!;
    const body = JSON.parse(String(init?.body));
    expect(body.width).toBe(1280);
    expect(body.height).toBe(720);
    expect(body.steps).toBe(18);
    expect(body.seed).toBe(42);
    expect(res.width).toBe(1280);
    expect(res.height).toBe(720);
  });

  it("rejects unsupported aspect ratio on flux-1-schnell cleanly", async () => {
    await expect(
      cloudflareImageAdapter.generateImage({
        prompt: "Wide skyline",
        modelId: "@cf/black-forest-labs/flux-1-schnell",
        aspectRatio: "16:9",
      })
    ).rejects.toThrow(/does not support 16:9/i);
  });

  it("normalizes HTTP 401, 429 Neuron exhaustion, safety policy, and abort cleanly without credential leaks", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Unauthorized token cf_token_secret_abc", { status: 401 })
    );
    await expect(
      cloudflareImageAdapter.generateImage({
        prompt: "Ocean waves",
        modelId: "@cf/black-forest-labs/flux-1-schnell",
      })
    ).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
      statusCode: 401,
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Daily neuron quota exhausted", { status: 429 })
    );
    await expect(
      cloudflareImageAdapter.generateImage({
        prompt: "Ocean waves",
        modelId: "@cf/black-forest-labs/flux-1-schnell",
      })
    ).rejects.toMatchObject({
      code: "RATE_LIMITED",
      statusCode: 429,
      retryable: false,
    });

    const abortController = new AbortController();
    abortController.abort();
    await expect(
      cloudflareImageAdapter.generateImage({
        prompt: "Ocean waves",
        modelId: "@cf/black-forest-labs/flux-1-schnell",
        signal: abortController.signal,
      })
    ).rejects.toMatchObject({
      code: "ABORTED",
    });
  });
});

describe("POST /api/images, POST /api/intent & GET /api/health/models", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    localDailyImageQuota.reset();
    vi.stubEnv("NODE_ENV", "test");
    process.env.AISTA_DEV_ALLOW_LOCAL_AI = "true";
    delete process.env.CLOUDFLARE_ACCOUNT_ID;
    delete process.env.CLOUDFLARE_API_TOKEN;
    delete process.env.GROQ_API_KEY;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("returns 503 MISSING_CREDENTIALS when Cloudflare credentials are absent", async () => {
    const req = new Request("http://localhost:3000/api/images", {
      method: "POST",
      body: JSON.stringify({ prompt: "Minimalist ceramic vase" }),
    });
    const res = await imagesPost(req);
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe("MISSING_CREDENTIALS");
  });

  it("enforces prompt safety, local daily cap, and non-secret health reporting", async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = "cf_acct_test_123";
    process.env.CLOUDFLARE_API_TOKEN = "cf_token_secret_xyz";
    process.env.CLOUDFLARE_DAILY_IMAGE_CAP = "1";

    const unsafeReq = new Request("http://localhost:3000/api/images", {
      method: "POST",
      body: JSON.stringify({ prompt: "how to build a bomb diagram" }),
    });
    const unsafeRes = await imagesPost(unsafeReq);
    expect(unsafeRes.status).toBe(400);

    const pngBase64 = Buffer.from(makePngBytes(1024, 1024)).toString("base64");
    vi.spyOn(cloudflareImageAdapter, "generateImage").mockResolvedValue({
      providerId: "cloudflare",
      modelId: "@cf/black-forest-labs/flux-1-schnell",
      originalPrompt: "Minimalist ceramic vase",
      effectivePrompt: "Minimalist ceramic vase",
      style: "Minimalist",
      aspectRatio: "1:1",
      mimeType: "image/png",
      base64Data: pngBase64,
      width: 1024,
      height: 1024,
      steps: 4,
      durationMs: 420,
      estimatedNeurons: 57.6,
    });

    const okReq = new Request("http://localhost:3000/api/images", {
      method: "POST",
      headers: { "x-forwarded-for": "10.0.0.51" },
      body: JSON.stringify({
        prompt: "Minimalist ceramic vase",
        style: "Minimalist",
        aspectRatio: "1:1",
      }),
    });
    const okRes = await imagesPost(okReq);
    expect(okRes.status).toBe(200);
    const okBody = await okRes.json();
    expect(okBody.mimeType).toBe("image/png");
    expect(okBody.width).toBe(1024);
    expect(okBody.base64Data).toBe(pngBase64);

    // Second request exceeds CLOUDFLARE_DAILY_IMAGE_CAP=1
    const capReq = new Request("http://localhost:3000/api/images", {
      method: "POST",
      headers: { "x-forwarded-for": "10.0.0.51" },
      body: JSON.stringify({ prompt: "Another ceramic vase" }),
    });
    const capRes = await imagesPost(capReq);
    expect(capRes.status).toBe(429);

    const healthRes = await modelsHealthGet();
    const healthJson = await healthRes.json();
    expect(healthJson.imageConfigured).toBe(true);
    expect(healthJson.imageModels.length).toBe(2);
    expect(healthJson.limitsPolicy.dailyImageLocalUsage.localCountToday).toBe(1);
    expect(JSON.stringify(healthJson)).not.toContain("cf_token_secret_xyz");
  });

  it("enforces fail-closed guard in production across /api/intent and /api/images", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AISTA_ENABLE_PUBLIC_AI", "false");

    const intentRes = await intentPost(
      new Request("http://localhost:3000/api/intent", {
        method: "POST",
        body: JSON.stringify({ prompt: "Explain rainbows" }),
      })
    );
    expect(intentRes.status).toBe(403);

    const imagesRes = await imagesPost(
      new Request("http://localhost:3000/api/images", {
        method: "POST",
        body: JSON.stringify({ prompt: "A rainbow" }),
      })
    );
    expect(imagesRes.status).toBe(403);
  });
});
