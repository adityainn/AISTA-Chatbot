import { expect, test } from "@playwright/test";

test.describe("AISTA Milestone F — Authentication, Protected Routes, Quotas & UI", () => {
  test("verifies unauthenticated protected route redirect (/settings -> /login) and API 401 enforcement", async ({
    page,
    request,
  }) => {
    await page.goto("/settings", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/login\?next=%2Fsettings/);
    await expect(
      page.getByRole("heading", { name: "Welcome back" })
    ).toBeVisible();

    for (const ep of [
      { method: "get", url: "/api/conversations" },
      { method: "get", url: "/api/creations" },
      { method: "get", url: "/api/preferences" },
      { method: "get", url: "/api/usage" },
      { method: "get", url: "/api/import" },
      { method: "get", url: "/api/account/export" },
    ] as const) {
      const res = await request.get(ep.url);
      expect(res.status(), `${ep.url} must reject unauthenticated`).toBe(401);
    }

    const delRes = await request.post("/api/account/delete", {
      data: { confirmation: "DELETE MY ACCOUNT" },
    });
    expect(delRes.status()).toBe(401);
  });

  test("validates auth forms, dark/light themes, keyboard navigation, and 4 responsive viewports", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const viewports = [
      { width: 1440, height: 900 },
      { width: 1280, height: 800 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ];

    for (const route of ["/login", "/signup", "/forgot-password", "/reset-password"]) {
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(page.locator("h1")).toHaveCount(1);
      for (const vp of viewports) {
        await page.setViewportSize(vp);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(overflow, `Overflow on ${route} at ${vp.width}px`).toBe(false);
      }
    }

    // Form validation & Light/Dark toggle on /signup
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/signup", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(
      page.getByText(/Display name must be at least 2 characters/i)
    ).toBeVisible();
    await expect(page.getByText(/Enter a valid email address/i)).toBeVisible();

    await page.getByLabel("Light theme").click();
    await expect(page.locator("html")).toHaveClass(/light/);
    await page.getByLabel("Dark theme").click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    // Verify no nonfunctional OAuth placeholder buttons exist
    await page.goto("/login", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("button", { name: /Google/i })
    ).toHaveCount(0);

    // Keyboard tab reachability through login inputs
    await page.getByLabel("Email address", { exact: true }).focus();
    await expect(page.getByLabel("Email address", { exact: true })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Password", { exact: true })).toBeFocused();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("verifies authenticated UI navigation, guest import dialog, cloud isolation on sign-out (mocked auth session)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    // Seed one guest IndexedDB conversation before authenticating
    await page.goto("/", { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      const req = indexedDB.open("aista_workspace", 2);
      await new Promise<void>((resolve, reject) => {
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("threads")) {
            db.createObjectStore("threads", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("drafts")) {
            db.createObjectStore("drafts", { keyPath: "key" });
          }
          if (!db.objectStoreNames.contains("creations")) {
            db.createObjectStore("creations", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("thread_images")) {
            db.createObjectStore("thread_images", { keyPath: "imageId" });
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction("threads", "readwrite");
          tx.objectStore("threads").put({
            id: "thr_guest_seed_1",
            title: "Guest IndexedDB Thread",
            pinned: false,
            createdAt: "2026-12-03T00:00:00.000Z",
            updatedAt: "2026-12-03T00:00:00.000Z",
            messages: [
              {
                id: "msg_guest_1",
                threadId: "thr_guest_seed_1",
                role: "user",
                parts: [{ kind: "text", text: "Local question" }],
                status: "completed",
                createdAt: "2026-12-03T00:00:00.000Z",
              },
            ],
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });
    });

    let signedIn = true;
    const cloudThreads = [
      {
        id: "thr_cloud_1",
        title: "Cloud Thread Alpha",
        pinned: true,
        createdAt: "2026-12-03T01:00:00.000Z",
        updatedAt: "2026-12-03T01:00:00.000Z",
        messages: [
          {
            id: "msg_c1",
            threadId: "thr_cloud_1",
            role: "user",
            parts: [{ kind: "text", text: "Sync test" }],
            status: "completed",
            createdAt: "2026-12-03T01:00:00.000Z",
          },
        ],
      },
    ];

    await page.route("**/api/auth/session", async (route) => {
      if (!signedIn) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ configured: true, authenticated: false, user: null }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          configured: true,
          authenticated: true,
          user: {
            id: "00000000-0000-4000-8000-000000000001",
            email: "usera@example.com",
            emailConfirmed: true,
            displayName: "User Alpha",
            avatarUrl: null,
            createdAt: "2026-12-03T00:00:00.000Z",
          },
        }),
      });
    });

    await page.route("**/api/conversations**", async (route) => {
      const method = route.request().method();
      if (method === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ threads: signedIn ? cloudThreads : [] }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ saved: true, threadId: "thr_guest_seed_1" }),
      });
    });

    await page.route("**/api/creations**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          creations: [],
          storage: { usedBytes: 0, creationsCount: 0, quotaBytes: 104857600 },
        }),
      });
    });

    await page.route("**/api/preferences", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          preferences: {
            theme: "dark",
            preferredChatModel: "openai/gpt-oss-120b",
            preferredImageModel: "@cf/black-forest-labs/flux-1-schnell",
            defaultAspectRatio: "1:1",
            defaultImageStyle: "None",
          },
        }),
      });
    });

    await page.route("**/api/import", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            schemaReady: true,
            existingThreadIds: ["thr_cloud_1"],
            existingCreationIds: [],
            batches: [],
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ alreadyCompleted: false, finalized: true }),
      });
    });

    await page.route("**/api/auth/signout", async (route) => {
      signedIn = false;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ signedOut: true }),
      });
    });

    await page.goto("/", { waitUntil: "networkidle" });

    // 1. Authenticated sidebar & profile menu rendered; guest import prompt appears
    await expect(page.getByText("Cloud Thread Alpha")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "User profile menu" })
    ).toBeVisible();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Found 1 conversation/i)).toBeVisible();

    await dialog.getByRole("button", { name: "Import to account" }).click();
    await expect(dialog.getByText(/Imported 1 conversations/i)).toBeVisible();
    await dialog.getByRole("button", { name: "Done" }).click();

    // 2. Sign out clears cloud thread immediately and returns isolated local guest workspace
    await page.getByRole("button", { name: "User profile menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(
      page.getByRole("link", { name: "Sign in to AISTA" })
    ).toBeVisible();
    await expect(page.getByText("Cloud Thread Alpha")).toHaveCount(0);
    // Original local IndexedDB data remains preserved after sign-out!
    await expect(page.getByText("Guest IndexedDB Thread")).toBeVisible();
  });
});
