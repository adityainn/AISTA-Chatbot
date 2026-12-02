// @vitest-environment node
import { APICallError, LoadAPIKeyError } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as chatPost } from "@/app/api/chat/route";
import { GET as modelsHealthGet } from "@/app/api/health/models/route";
import { normalizeProviderError } from "@/lib/ai/errors";
import { groqChatAdapter } from "@/lib/ai/providers/chat/groq.adapter";
import { assertAiEndpointAuthorized } from "@/lib/security/guards";
import { SlidingWindowRateLimiter } from "@/lib/security/rate-limiter";

vi.mock("next/server", () => ({
  connection: vi.fn(async () => undefined),
}));

describe("Security Guards & Rate Limiter", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("enforces sliding-window request limits and concurrent stream slots", async () => {
    const limiter = new SlidingWindowRateLimiter({
      windowMs: 60_000,
      maxRequests: 2,
      maxConcurrentStreams: 1,
    });

    expect((await limiter.check("ip-1")).allowed).toBe(true);
    expect((await limiter.check("ip-1")).allowed).toBe(true);
    expect((await limiter.check("ip-1")).allowed).toBe(false);

    const slot1 = limiter.acquireConcurrentSlot("ip-1");
    expect(slot1.allowed).toBe(true);
    const slot2 = limiter.acquireConcurrentSlot("ip-1");
    expect(slot2.allowed).toBe(false);

    slot1.release();
    slot1.release(); // idempotent release check
    const slot3 = limiter.acquireConcurrentSlot("ip-1");
    expect(slot3.allowed).toBe(true);
    slot3.release();
  });

  it("enforces fail-closed production guard and cross-origin rejection", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AISTA_ENABLE_PUBLIC_AI", "false");

    expect(() => assertAiEndpointAuthorized()).toThrow(/Public AI access/);

    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AISTA_DEV_ALLOW_LOCAL_AI", "true");

    const crossOriginReq = new Request("http://localhost:3000/api/chat", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "https://evil.example",
      },
    });
    expect(() => assertAiEndpointAuthorized(crossOriginReq)).toThrow(
      /Cross-origin/
    );
  });

  it("normalizes provider HTTP and network errors cleanly without credential leaks", () => {
    const keyErr = normalizeProviderError(
      new LoadAPIKeyError({ message: "GROQ_API_KEY missing" })
    );
    expect(keyErr.code).toBe("MISSING_CREDENTIALS");

    const authErr = normalizeProviderError(
      new APICallError({
        message: "invalid api key gsk_secret_123",
        url: "https://api.groq.com",
        requestBodyValues: {},
        statusCode: 401,
        isRetryable: false,
      })
    );
    expect(authErr.code).toBe("INVALID_CREDENTIALS");
    expect(authErr.message).not.toContain("gsk_secret_123");

    const rateErr = normalizeProviderError(
      new APICallError({
        message: "Too many requests",
        url: "https://api.groq.com",
        requestBodyValues: {},
        statusCode: 429,
        responseHeaders: { "retry-after": "12" },
        isRetryable: true,
      })
    );
    expect(rateErr.code).toBe("RATE_LIMITED");
    expect(rateErr.retryAfterSeconds).toBe(12);
  });
});

describe("/api/health/models and /api/chat route handlers", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("GET /api/health/models returns non-secret model readiness without exposing keys", async () => {
    delete process.env.GROQ_API_KEY;
    const unconfiguredRes = await modelsHealthGet();
    const unconfiguredJson = await unconfiguredRes.json();
    expect(unconfiguredRes.status).toBe(200);
    expect(unconfiguredJson.chatConfigured).toBe(false);
    expect(unconfiguredJson.chatModels).toEqual([]);

    process.env.GROQ_API_KEY = "gsk_test_dummy_do_not_expose";
    const configuredRes = await modelsHealthGet();
    const configuredJson = await configuredRes.json();
    expect(configuredJson.chatConfigured).toBe(true);
    expect(configuredJson.chatModels.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(configuredJson)).not.toContain("gsk_test_dummy");
  });

  it("POST /api/chat validates missing credentials, image mode, and disallowed models", async () => {
    delete process.env.GROQ_API_KEY;
    const missingKeyReq = new Request("http://localhost:3000/api/chat", {
      method: "POST",
      body: JSON.stringify({
        messages: [{ role: "user", parts: [{ type: "text", text: "Hello" }] }],
      }),
    });
    const missingKeyRes = await chatPost(missingKeyReq);
    expect(missingKeyRes.status).toBe(503);
    const missingKeyBody = await missingKeyRes.json();
    expect(missingKeyBody.code).toBe("MISSING_CREDENTIALS");

    process.env.GROQ_API_KEY = "gsk_test_dummy";

    const imageModeReq = new Request("http://localhost:3000/api/chat", {
      method: "POST",
      body: JSON.stringify({
        explicitImageMode: true,
        messages: [
          { role: "user", parts: [{ type: "text", text: "Draw a moon" }] },
        ],
      }),
    });
    const imageModeRes = await chatPost(imageModeReq);
    expect(imageModeRes.status).toBe(501);

    const badModelReq = new Request("http://localhost:3000/api/chat", {
      method: "POST",
      body: JSON.stringify({
        modelId: "unlisted/evil-model",
        messages: [{ role: "user", parts: [{ type: "text", text: "Hello" }] }],
      }),
    });
    const badModelRes = await chatPost(badModelReq);
    expect(badModelRes.status).toBe(400);
  });

  it("POST /api/chat invokes GroqChatAdapter with system prompt and returns UI stream", async () => {
    process.env.GROQ_API_KEY = "gsk_test_dummy";
    const spy = vi
      .spyOn(groqChatAdapter, "createStreamingUiResponse")
      .mockImplementation((opts) => {
        opts.onCleanup?.();
        return new Response('data: {"type":"done"}\n\n', {
          status: 200,
          headers: {
            "Content-Type": "text/event-stream",
            "x-vercel-ai-ui-message-stream": "v1",
          },
        });
      });

    const req = new Request("http://localhost:3000/api/chat", {
      method: "POST",
      body: JSON.stringify({
        modelId: "openai/gpt-oss-20b",
        messages: [
          {
            role: "user",
            parts: [{ type: "text", text: "Explain binary search" }],
          },
        ],
      }),
    });

    const res = await chatPost(req);
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(1);
    const callArg = spy.mock.calls[0]?.[0];
    expect(callArg?.modelSpec.id).toBe("openai/gpt-oss-20b");
    expect(callArg?.systemPrompt).toContain("You are AISTA");
    expect(callArg?.messages[0]?.content).toBe("Explain binary search");
  });
});
