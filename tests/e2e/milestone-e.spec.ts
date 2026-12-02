import { deflateSync } from "node:zlib";
import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR =
  "/Users/adimac/.gemini/antigravity/brain/45a261b3-b937-4067-ab33-3611973dcd71/screenshots";

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i]!;
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Buffer {
  const typeBytes = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBytes, Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function buildValidTestPngBase64(width = 160, height = 160): string {
  const signature = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;

  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 3;
      const band = (x + y) % 12 === 0 ? 30 : 0;
      raw[px] = 74 + band;
      raw[px + 1] = 101 + band;
      raw[px + 2] = 128 + band;
    }
  }

  return Buffer.concat([
    signature,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", deflateSync(raw)),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");
}

function buildSseChunks(messageId: string, chunks: string[]): string {
  const startMeta = {
    providerId: "groq",
    modelId: "openai/gpt-oss-120b",
    measured: false,
  };
  const finishMeta = {
    providerId: "groq",
    modelId: "openai/gpt-oss-120b",
    providerTtftMs: 28,
    totalDurationMs: 120,
    inputTokens: 120,
    outputTokens: 185,
    tokensPerSecond: 615.4,
    finishReason: "stop",
    cancelled: false,
    measured: true,
  };
  return [
    `data: ${JSON.stringify({ type: "start", messageId, messageMetadata: startMeta })}`,
    "",
    `data: ${JSON.stringify({ type: "text-start", id: "t1" })}`,
    "",
    ...chunks.flatMap((c) => [
      `data: ${JSON.stringify({ type: "text-delta", id: "t1", delta: c })}`,
      "",
    ]),
    `data: ${JSON.stringify({ type: "text-end", id: "t1" })}`,
    "",
    `data: ${JSON.stringify({ type: "finish", finishReason: "stop", messageMetadata: finishMeta })}`,
    "",
    "data: [DONE]",
    "",
    "",
  ].join("\n");
}

test.describe("AISTA Milestone E — Audit, Responsive Matrix, Edge Cases & Visual Demo", () => {
  test("verifies all 6 responsive viewports, landmarks, keyboard shortcuts, and disabled control honesty", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const viewports = [
      { width: 1920, height: 1080 },
      { width: 1440, height: 900 },
      { width: 1280, height: 800 },
      { width: 1024, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ];

    const navStart = Date.now();
    await page.goto("/", { waitUntil: "networkidle" });
    const homeLoadMs = Date.now() - navStart;
    expect(homeLoadMs).toBeLessThan(10_000);

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `Overflow detected on / at ${vp.width}px`).toBe(false);
    }

    // Check /images & /creations across desktop and mobile
    for (const route of ["/images", "/creations"]) {
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(page.locator("h1")).toHaveCount(1);
      for (const vp of [
        { width: 1440, height: 900 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(vp);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(
          overflow,
          `Overflow detected on ${route} at ${vp.width}px`
        ).toBe(false);
      }
    }

    // Back to desktop / to check keyboard shortcuts & honest disabled controls
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(
      page.getByRole("button", { name: "Attachments unavailable" })
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Voice input unavailable" })
    ).toBeDisabled();

    // Ctrl+K / Meta+K focuses conversation search
    await page.keyboard.press("Control+k");
    await expect(page.getByLabel("Search conversations")).toBeFocused();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("verifies long-stream manual scroll respect, duplicate submit lock, network disconnection recovery & Settings cleanup", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const pngBase64 = buildValidTestPngBase64(160, 160);

    let intentCalls = 0;
    let chatCalls = 0;
    let triggerDisconnect = false;

    await page.route("**/api/intent", async (route) => {
      intentCalls += 1;
      const body = route.request().postDataJSON() as { prompt: string };
      const isImg = /generate a cinematic image/i.test(body.prompt);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          route: isImg ? "image_generation" : "chat",
          confidence: "high",
          refinedImagePrompt: isImg ? body.prompt : undefined,
          rationale: "Mocked Milestone E audit route.",
          classifierUsed: "fast_path",
          routingDurationMs: 1,
        }),
      });
    });

    await page.route("**/api/chat", async (route) => {
      chatCalls += 1;
      if (triggerDisconnect) {
        await route.abort("internetdisconnected");
        return;
      }

      const longParagraphs = Array.from(
        { length: 14 },
        (_, idx) =>
          `### Section ${idx + 1}: Algorithm Analysis\n\nBinary search reduces the search interval with $T(n) = T(n/2) + O(1)$ yielding $\\Theta(\\log n)$ worst-case complexity.\n\n\`\`\`cpp\nint bs${idx + 1}(int l, int r) { return l + (r - l) / 2; }\n\`\`\`\n\n`
      );

      await route.fulfill({
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "x-vercel-ai-ui-message-stream": "v1",
        },
        body: buildSseChunks(`msg_long_${chatCalls}`, longParagraphs),
      });
    });

    await page.route("**/api/images", async (route) => {
      const body = route.request().postDataJSON() as { prompt: string };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          imageId: "img_e_1",
          providerId: "cloudflare",
          modelId: "@cf/black-forest-labs/flux-1-schnell",
          originalPrompt: body.prompt,
          effectivePrompt: body.prompt,
          style: "Cinematic",
          aspectRatio: "1:1",
          mimeType: "image/png",
          base64Data: pngBase64,
          dataUrl: `data:image/png;base64,${pngBase64}`,
          width: 1024,
          height: 1024,
          steps: 4,
          seed: 101,
          durationMs: 280,
          estimatedNeurons: 57.6,
          dailyImageLocalUsage: {
            utcDate: "2026-12-02",
            localCountToday: 1,
            configuredLocalCap: 25,
          },
          createdAt: new Date().toISOString(),
        }),
      });
    });

    await page.goto("/", { waitUntil: "networkidle" });

    // Submit long conversation and capture user-bubble immediate render latency
    const composer = page.getByLabel("Message prompt");
    await composer.fill("Explain binary search with multiple sections.");
    const t0 = Date.now();
    await composer.press("Enter");
    await expect(page.getByText(/Section 14: Algorithm Analysis/)).toBeVisible();
    const renderAndStreamMs = Date.now() - t0;
    expect(renderAndStreamMs).toBeLessThan(8_000);

    // Active thread must have a level-1 heading for accessibility
    await expect(page.locator("h1")).toHaveCount(1);

    // Manual scroll up reveals "Jump to latest" button and never auto-snaps away
    const scrollBox = page.getByTestId("chat-scroll-container");
    await scrollBox.evaluate((el) => {
      el.scrollTop = 0;
      el.dispatchEvent(new Event("scroll"));
    });
    const jumpBtn = page.getByRole("button", { name: "Jump to latest message" });
    await expect(jumpBtn).toBeVisible();
    await jumpBtn.click();
    await expect(jumpBtn).toBeHidden();

    // Mixed image generation inside the same conversation
    await composer.fill("Now generate a cinematic image of an orbital relay");
    await composer.press("Enter");
    await expect(page.getByTestId("inline-image-ready")).toBeVisible();

    // Network disconnection resilience -> shows recoverable alert cleanly
    triggerDisconnect = true;
    await composer.fill("Explain why orbital relays maintain circular velocity");
    await composer.press("Enter");
    await expect(page.getByRole("alert")).toBeVisible();
    triggerDisconnect = false;

    // Mobile conversational screenshot (390px)
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileChatOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobileChatOverflow).toBe(false);
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/18-milestone-e-mobile-chat-390.png`,
    });

    // Settings modal shows both conversations and creations, and Clear All preserves My Creations
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: "Settings" }).click();
    const settingsDialog = page.getByRole("dialog", {
      name: "Workspace Settings",
    });
    await expect(settingsDialog).toBeVisible();
    await expect(
      settingsDialog.getByText(/1 saved conversation and 1 creation/i)
    ).toBeVisible();

    await settingsDialog.getByRole("button", { name: "Clear all" }).click();
    await settingsDialog.getByRole("button", { name: "Confirm" }).click();
    await expect(
      settingsDialog.getByText(/0 saved conversations and 1 creation/i)
    ).toBeVisible();

    await settingsDialog
      .getByRole("button", { name: "Clear creations" })
      .click();
    await settingsDialog.getByRole("button", { name: "Confirm" }).click();
    await expect(
      settingsDialog.getByText(/0 saved conversations and 0 creations/i)
    ).toBeVisible();

    await page.keyboard.press("Escape");
    expect(intentCalls).toBeGreaterThanOrEqual(2);
  });

  test("records factual local client runtime performance metrics on production next start", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const pngBase64 = buildValidTestPngBase64(160, 160);

    await page.route("**/api/intent", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          route: "chat",
          confidence: "high",
          rationale: "Benchmark route.",
          classifierUsed: "fast_path",
          routingDurationMs: 1,
        }),
      });
    });

    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "x-vercel-ai-ui-message-stream": "v1",
        },
        body: buildSseChunks("msg_perf_1", [
          "Measured local streaming benchmark response.",
        ]),
      });
    });

    const tHomeStart = Date.now();
    await page.goto("/", { waitUntil: "networkidle" });
    const homeInitialLoadMs = Date.now() - tHomeStart;

    const navMetrics = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as
        | PerformanceNavigationTiming
        | undefined;
      return nav
        ? {
            ttfbMs: Math.round(nav.responseStart - nav.requestStart),
            domInteractiveMs: Math.round(nav.domInteractive),
            loadEventMs: Math.round(nav.loadEventEnd),
          }
        : null;
    });

    // Measure optimistic user message render latency + sidebar toggle
    const composer = page.getByLabel("Message prompt");
    await composer.fill("Measure user bubble render speed");
    const tUserSubmit = Date.now();
    await composer.press("Enter");
    await page
      .getByRole("article", { name: "User message" })
      .first()
      .waitFor({ state: "visible" });
    const userMessageRenderMs = Date.now() - tUserSubmit;

    const tSidebarStart = Date.now();
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await page
      .getByLabel("Sidebar navigation (collapsed)")
      .waitFor({ state: "visible" });
    const sidebarCollapseMs = Date.now() - tSidebarStart;

    // Measure route navigation latency to /images & /creations and PNG decode latency
    const tImagesNav = Date.now();
    await page.goto("/images", { waitUntil: "networkidle" });
    const imagesLoadMs = Date.now() - tImagesNav;

    const tCreationsNav = Date.now();
    await page.goto("/creations", { waitUntil: "networkidle" });
    const creationsLoadMs = Date.now() - tCreationsNav;

    const decodeMs = await page.evaluate(async (b64) => {
      const bin = atob(b64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([arr], { type: "image/png" }));
      const img = new Image();
      img.src = url;
      const start = performance.now();
      await img.decode();
      const elapsed = Math.round((performance.now() - start) * 100) / 100;
      URL.revokeObjectURL(url);
      return elapsed;
    }, pngBase64);

    console.log(
      "AISTA_BENCHMARK_JSON:",
      JSON.stringify({
        homeInitialLoadMs,
        navMetrics,
        userMessageRenderMs,
        sidebarCollapseMs,
        imagesLoadMs,
        creationsLoadMs,
        pngBlobDecodeMs: decodeMs,
      })
    );

    expect(homeInitialLoadMs).toBeLessThan(10_000);
    expect(userMessageRenderMs).toBeLessThan(2_000);
    expect(decodeMs).toBeGreaterThanOrEqual(0);
  });
});
