// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetUser, mockRpc } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockRpc: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
    rpc: mockRpc,
  })),
  createSupabaseAdminClient: vi.fn(() => null),
}));

import { POST as accountDeletePost } from "@/app/api/account/delete/route";
import { GET as accountExportGet } from "@/app/api/account/export/route";
import { PATCH as profilePatch } from "@/app/api/account/profile/route";
import {
  GET as conversationsGet,
  POST as conversationsPost,
} from "@/app/api/conversations/route";
import {
  DELETE as conversationDelete,
  PATCH as conversationPatch,
} from "@/app/api/conversations/[id]/route";
import {
  GET as creationsGet,
  POST as creationsPost,
} from "@/app/api/creations/route";
import { GET as creationDownloadGet } from "@/app/api/creations/[id]/download/route";
import { GET as importGet, POST as importPost } from "@/app/api/import/route";
import { GET as prefsGet, PATCH as prefsPatch } from "@/app/api/preferences/route";
import { GET as usageGet } from "@/app/api/usage/route";
import {
  acquireDistributedQuotaLease,
  reconcileUsageEvent,
} from "@/lib/security/distributed-quota";
import { sanitizeRedirectPath } from "@/lib/supabase/config";
import { passwordSchema, signupSchema } from "@/lib/validation/auth";
import {
  profilePatchSchema,
  sanitizePartsForCloudStorage,
} from "@/lib/validation/cloud";

describe("Milestone F — Auth Validation, Open-Redirect & Cloud Security", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "test");
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_key";
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    process.env = { ...originalEnv };
    vi.clearAllMocks();
  });

  it("prevents open-redirect attacks in sanitizeRedirectPath", () => {
    expect(sanitizeRedirectPath("/settings?tab=usage")).toBe(
      "/settings?tab=usage"
    );
    expect(sanitizeRedirectPath("//evil.example/steal")).toBe("/");
    expect(sanitizeRedirectPath("https://evil.example")).toBe("/");
    expect(sanitizeRedirectPath("/\\evil.example")).toBe("/");
    expect(sanitizeRedirectPath("/\revil")).toBe("/");
    expect(sanitizeRedirectPath(undefined, "/login")).toBe("/login");
  });

  it("enforces strong password rules and safe profile/cloud sanitization", () => {
    expect(passwordSchema.safeParse("short1").success).toBe(false);
    expect(passwordSchema.safeParse("onlyletters").success).toBe(false);
    expect(passwordSchema.safeParse("12345678").success).toBe(false);
    expect(passwordSchema.safeParse("ValidPass9").success).toBe(true);

    expect(
      signupSchema.safeParse({
        displayName: "Adi",
        email: "adi@example.com",
        password: "ValidPass9",
        confirmPassword: "Mismatch9",
      }).success
    ).toBe(false);

    expect(
      profilePatchSchema.safeParse({
        displayName: "Aditya",
        avatarUrl: "javascript:alert(1)",
      }).success
    ).toBe(false);

    expect(
      profilePatchSchema.safeParse({
        displayName: "Aditya",
        avatarUrl: "https://example.com/avatar.png",
      }).success
    ).toBe(true);

    const scrubbed = sanitizePartsForCloudStorage([
      {
        kind: "image",
        imageId: "img_1",
        prompt: "Desert dunes",
        status: "ready",
        url: "blob:http://localhost:3000/abc-123",
      },
      { kind: "text", text: "Hello" },
    ]);
    expect(scrubbed[0]).toMatchObject({ kind: "image", imageId: "img_1" });
    expect((scrubbed[0] as { url?: string }).url).toBeUndefined();
    expect(scrubbed[1]).toEqual({ kind: "text", text: "Hello" });
  });

  it("rejects unauthenticated requests (HTTP 401) across all cloud/account endpoints", async () => {
    const reqInit = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    };

    const responses = await Promise.all([
      conversationsGet(new Request("http://localhost:3000/api/conversations")),
      conversationsPost(new Request("http://localhost:3000/api/conversations", reqInit)),
      conversationPatch(
        new Request("http://localhost:3000/api/conversations/thr_1", {
          method: "PATCH",
          body: JSON.stringify({ title: "Hi" }),
        }),
        { params: Promise.resolve({ id: "thr_1" }) }
      ),
      conversationDelete(
        new Request("http://localhost:3000/api/conversations/thr_1", {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: "thr_1" }) }
      ),
      creationsGet(new Request("http://localhost:3000/api/creations")),
      creationsPost(new Request("http://localhost:3000/api/creations", reqInit)),
      creationDownloadGet(
        new Request("http://localhost:3000/api/creations/cre_1/download"),
        { params: Promise.resolve({ id: "cre_1" }) }
      ),
      importGet(),
      importPost(new Request("http://localhost:3000/api/import", reqInit)),
      prefsGet(),
      prefsPatch(
        new Request("http://localhost:3000/api/preferences", {
          method: "PATCH",
          body: JSON.stringify({ theme: "light" }),
        })
      ),
      usageGet(),
      profilePatch(
        new Request("http://localhost:3000/api/account/profile", {
          method: "PATCH",
          body: JSON.stringify({ displayName: "Tester" }),
        })
      ),
      accountExportGet(),
      accountDeletePost(
        new Request("http://localhost:3000/api/account/delete", {
          method: "POST",
          body: JSON.stringify({ confirmation: "DELETE MY ACCOUNT" }),
        })
      ),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.code).toBe("INVALID_CREDENTIALS");
    }
  });

  it("rejects cross-origin requests cleanly on authenticated cloud routes", async () => {
    const crossReq = new Request("http://localhost:3000/api/conversations", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "https://attacker.example",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    const res = await conversationsPost(crossReq);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("PUBLIC_ACCESS_DISABLED");
  });
});

describe("Milestone F8 — Distributed Upstash Quotas & Fail-Closed Production Behavior", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("fails closed in production when Upstash Redis is unavailable", async () => {
    vi.stubEnv("NODE_ENV", "production");

    await expect(
      acquireDistributedQuotaLease({
        category: "chat",
        subjectKey: "user:u_1",
        requestId: "req_prod_1",
        redisOverride: null,
      })
    ).rejects.toMatchObject({
      code: "PROVIDER_UNAVAILABLE",
      statusCode: 503,
    });
  });

  it("enforces atomic Redis concurrency slots, daily caps, rollbacks, and idempotent usage reconciliation", async () => {
    const kv = new Map<string, number | string>();
    const hashes = new Map<string, Map<string, number>>();
    const pipelineOps: Array<() => void> = [];

    const mockRedis = {
      // Used by @upstash/ratelimit eval/evalsha
      eval: vi.fn(async () => [1, 19, Date.now() + 60_000]),
      evalsha: vi.fn(async () => [1, 19, Date.now() + 60_000]),
      scriptLoad: vi.fn(async () => "sha_mock"),
      incr: vi.fn(async (key: string) => {
        const next = Number(kv.get(key) ?? 0) + 1;
        kv.set(key, next);
        return next;
      }),
      decr: vi.fn(async (key: string) => {
        const next = Number(kv.get(key) ?? 0) - 1;
        kv.set(key, next);
        return next;
      }),
      expire: vi.fn(async () => 1),
      del: vi.fn(async (key: string) => {
        kv.delete(key);
        return 1;
      }),
      set: vi.fn(async (key: string, val: unknown, opts?: { nx?: boolean }) => {
        if (opts?.nx && kv.has(key)) return null;
        kv.set(key, String(val));
        return "OK";
      }),
      pipeline: vi.fn(() => {
        pipelineOps.length = 0;
        const p = {
          hincrby: (key: string, field: string, amount: number) => {
            pipelineOps.push(() => {
              const h = hashes.get(key) ?? new Map<string, number>();
              h.set(field, (h.get(field) ?? 0) + amount);
              hashes.set(key, h);
            });
            return p;
          },
          expire: () => p,
          exec: async () => {
            for (const op of pipelineOps) op();
            return [];
          },
        };
        return p;
      }),
    };

    const lease1 = await acquireDistributedQuotaLease({
      category: "image",
      subjectKey: "user:u_test",
      requestId: "req_img_1",
      redisOverride: mockRedis as never,
    });
    expect(lease1.backend).toBe("upstash_redis");

    const lease2 = await acquireDistributedQuotaLease({
      category: "image",
      subjectKey: "user:u_test",
      requestId: "req_img_2",
      redisOverride: mockRedis as never,
    });

    // Max concurrent images is 2; 3rd concurrent request fails with 429 RATE_LIMITED
    await expect(
      acquireDistributedQuotaLease({
        category: "image",
        subjectKey: "user:u_test",
        requestId: "req_img_3",
        redisOverride: mockRedis as never,
      })
    ).rejects.toMatchObject({
      code: "RATE_LIMITED",
      statusCode: 429,
    });

    await lease1.rollbackDaily();
    await lease1.releaseSlot();
    await lease2.releaseSlot();

    // Idempotent usage reconciliation runs only once per requestId
    await reconcileUsageEvent(
      {
        requestId: "req_rec_once",
        userId: null,
        subjectKey: "user:u_test",
        category: "chat",
        provider: "groq",
        model: "openai/gpt-oss-120b",
        outcome: "success",
        inputTokens: 120,
        outputTokens: 340,
        measurementSource: "provider_reported",
      },
      mockRedis as never
    );
    await reconcileUsageEvent(
      {
        requestId: "req_rec_once",
        userId: null,
        subjectKey: "user:u_test",
        category: "chat",
        provider: "groq",
        model: "openai/gpt-oss-120b",
        outcome: "success",
        inputTokens: 120,
        outputTokens: 340,
        measurementSource: "provider_reported",
      },
      mockRedis as never
    );

    const utcDate = new Date().toISOString().slice(0, 10);
    const chatHash = hashes.get(`aista:metrics:${utcDate}:chat:user:u_test`);
    expect(chatHash?.get("requests")).toBe(1);
    expect(chatHash?.get("inputTokens")).toBe(120);
    expect(chatHash?.get("outputTokens")).toBe(340);
  });
});
