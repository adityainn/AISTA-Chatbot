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

function buildValidTestPngBase64(
  width = 128,
  height = 128,
  rgb: [number, number, number] = [92, 118, 145]
): string {
  const signature = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // no filter
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 3;
      const accent = (x + y) % 16 === 0 ? 35 : 0;
      raw[px] = Math.min(255, rgb[0] + accent);
      raw[px + 1] = Math.min(255, rgb[1] + accent);
      raw[px + 2] = Math.min(255, rgb[2] + accent);
    }
  }

  const compressed = deflateSync(raw);
  const pngBuffer = Buffer.concat([
    signature,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", compressed),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);

  return pngBuffer.toString("base64");
}

function buildTextStreamResponse(messageId: string, text: string): string {
  const metaStart = {
    providerId: "groq",
    modelId: "openai/gpt-oss-120b",
    measured: false,
  };
  const metaFinish = {
    providerId: "groq",
    modelId: "openai/gpt-oss-120b",
    providerTtftMs: 38,
    totalDurationMs: 140,
    inputTokens: 96,
    outputTokens: 64,
    tokensPerSecond: 457.1,
    finishReason: "stop",
    cancelled: false,
    measured: true,
  };
  return [
    `data: ${JSON.stringify({ type: "start", messageId, messageMetadata: metaStart })}`,
    "",
    `data: ${JSON.stringify({ type: "text-start", id: "t1" })}`,
    "",
    `data: ${JSON.stringify({ type: "text-delta", id: "t1", delta: text })}`,
    "",
    `data: ${JSON.stringify({ type: "text-end", id: "t1" })}`,
    "",
    `data: ${JSON.stringify({ type: "finish", finishReason: "stop", messageMetadata: metaFinish })}`,
    "",
    "data: [DONE]",
    "",
    "",
  ].join("\n");
}

test.describe("AISTA Milestone D — Multimodal Image Engine, Routing & Gallery", () => {
  test("verifies unmocked /api/health/models, /api/images, and /api/intent safety without exposing secrets", async ({
    request,
  }) => {
    const healthRes = await request.get("/api/health/models");
    expect(healthRes.status()).toBe(200);
    const health = await healthRes.json();

    expect(health.status).toBe("ok");
    expect(typeof health.imageConfigured).toBe("boolean");
    const serialized = JSON.stringify(health);
    expect(serialized).not.toContain("CLOUDFLARE_API_TOKEN");
    expect(serialized).not.toContain("gsk_");

    const imageRes = await request.post("/api/images", {
      data: { prompt: "Minimalist horizon" },
    });
    const imageBody = await imageRes.json();
    expect([403, 503]).toContain(imageRes.status());
    expect(["PUBLIC_ACCESS_DISABLED", "MISSING_CREDENTIALS"]).toContain(
      imageBody.code
    );

    const intentRes = await request.post("/api/intent", {
      data: { prompt: "Explain rainbows" },
    });
    expect([200, 403]).toContain(intentRes.status());
  });

  test("executes mixed multimodal chat, intent routing, clarification, regeneration, download, reload persistence & isolation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    const chatPayloads: Array<{ messages?: Array<{ role: string; parts?: Array<{ text?: string }> }> }> = [];
    const imageRequests: Array<{
      prompt: string;
      modelId?: string;
      aspectRatio?: string;
      style?: string;
    }> = [];

    const pngA = buildValidTestPngBase64(160, 160, [82, 109, 133]);
    const pngB = buildValidTestPngBase64(160, 160, [145, 118, 92]);

    await page.route("**/api/intent", async (route) => {
      const body = route.request().postDataJSON() as {
        prompt: string;
        explicitImageMode?: boolean;
      };
      const lower = body.prompt.toLowerCase();

      if (lower.includes("make it more dramatic")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            route: "clarify",
            confidence: "ambiguous",
            clarificationQuestion:
              "Would you like a dramatic visual render or a rewritten text summary?",
            refinedImagePrompt:
              "Cinematic black hole surrounded by a dramatic glowing accretion disk in deep space",
            rationale: "Ambiguous refinement prompt.",
            classifierUsed: "groq_classifier",
            routingDurationMs: 12,
          }),
        });
        return;
      }

      if (lower.includes("generate a cinematic image")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            route: "image_generation",
            confidence: "high",
            refinedImagePrompt: body.prompt,
            rationale: "Direct visual generation ask.",
            classifierUsed: "fast_path",
            routingDurationMs: 1,
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          route: "chat",
          confidence: "high",
          rationale: "Conversational science prompt.",
          classifierUsed: "fast_path",
          routingDurationMs: 1,
        }),
      });
    });

    let chatTurn = 0;
    await page.route("**/api/chat", async (route) => {
      chatTurn += 1;
      const body = route.request().postDataJSON();
      chatPayloads.push(body);
      const reply =
        chatTurn === 1
          ? "A black hole forms when massive stellar collapse concentrates mass inside an event horizon."
          : "Material in the accretion disk heats to millions of kelvin via viscous friction and magnetic turbulence.";

      await route.fulfill({
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "x-vercel-ai-ui-message-stream": "v1",
        },
        body: buildTextStreamResponse(`chat_msg_${chatTurn}`, reply),
      });
    });

    await page.route("**/api/images", async (route) => {
      const body = route.request().postDataJSON() as {
        prompt: string;
        modelId?: string;
        aspectRatio?: string;
        style?: string;
      };
      imageRequests.push(body);
      const chosenBase64 = imageRequests.length % 2 === 1 ? pngA : pngB;
      const isLucid = body.modelId === "@cf/leonardo/lucid-origin";

      await new Promise((r) => setTimeout(r, 120));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          imageId: `img_srv_${imageRequests.length}`,
          providerId: "cloudflare",
          modelId:
            body.modelId ?? "@cf/black-forest-labs/flux-1-schnell",
          originalPrompt: body.prompt,
          effectivePrompt:
            body.style && body.style !== "None"
              ? `${body.prompt}, ${body.style.toLowerCase()} style`
              : body.prompt,
          style: body.style ?? "None",
          aspectRatio: body.aspectRatio ?? "1:1",
          mimeType: "image/png",
          base64Data: chosenBase64,
          dataUrl: `data:image/png;base64,${chosenBase64}`,
          width: isLucid ? 1280 : 1024,
          height: isLucid ? 720 : 1024,
          steps: isLucid ? 20 : 4,
          seed: 777 + imageRequests.length,
          durationMs: 310,
          estimatedNeurons: isLucid ? 2784 : 57.6,
          createdAt: new Date().toISOString(),
        }),
      });
    });

    await page.goto("/", { waitUntil: "networkidle" });

    // 1. Conversational turn -> Groq stream
    const composer = page.getByLabel("Message prompt");
    await composer.fill("Explain how black holes work.");
    await composer.press("Enter");
    await expect(
      page.getByText(/concentrates mass inside an event horizon/i)
    ).toBeVisible();
    expect(chatPayloads).toHaveLength(1);

    // 2. Natural-language image generation inside SAME conversation (without clicking Image toggle)
    await composer.fill(
      "Now generate a cinematic image of a black hole surrounded by an accretion disk"
    );
    await composer.press("Enter");

    const readyCard = page.getByTestId("inline-image-ready").first();
    await expect(readyCard).toBeVisible();
    await expect(readyCard.getByText("Saved to My Creations")).toBeVisible();
    expect(chatPayloads).toHaveLength(1); // Must NOT send image prompt to Groq!
    expect(imageRequests).toHaveLength(1);

    // Verify rendered PNG truly decoded in Chromium
    const imgNaturalWidth = await readyCard
      .locator("img")
      .evaluate((el: HTMLImageElement) => el.naturalWidth);
    expect(imgNaturalWidth).toBeGreaterThan(0);

    // Verify collapsible details
    await readyCard.getByRole("button", { name: "Image details" }).click();
    await expect(readyCard.getByText(/Est\. compute/i)).toBeVisible();

    // Screenshot dark inline multimodal chat
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/12-milestone-d-inline-chat-1440.png`,
    });

    // 3. Lightbox preview & sanitized Download
    await readyCard.getByRole("button", { name: "Preview image" }).click();
    const lightbox = page.getByRole("dialog", {
      name: "Image full-screen preview",
    });
    await expect(lightbox).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/13-milestone-d-lightbox-1440.png`,
    });
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      lightbox.getByRole("button", { name: "Download previewed image" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^aista-.*\.png$/);
    await lightbox.getByRole("button", { name: "Close image preview" }).click();

    // 4. Conversational follow-up includes concise [AISTA Image Context] without base64 bloat
    await composer.fill("What temperature does that accretion disk reach?");
    await composer.press("Enter");
    await expect(
      page.getByText(/heats to millions of kelvin/i)
    ).toBeVisible();
    expect(chatPayloads).toHaveLength(2);
    const serializedContext = JSON.stringify(chatPayloads[1]);
    expect(serializedContext).toContain("AISTA Image Context");
    expect(serializedContext).not.toContain(pngA);

    // 5. Ambiguous prompt triggers ClarificationCard -> clicking "Generate image" resolves inline
    await composer.fill("Make it more dramatic");
    await composer.press("Enter");
    const clarifyCard = page.getByTestId("clarification-card");
    await expect(clarifyCard).toBeVisible();
    await clarifyCard.getByRole("button", { name: "Generate image" }).click();
    await expect(page.getByTestId("inline-image-ready")).toHaveCount(2);

    // 6. Reload persistence -> both Blobs rehydrate as live images
    await page.reload({ waitUntil: "networkidle" });
    await page
      .getByLabel("Sidebar navigation")
      .getByRole("button", { name: /Explain how black holes work/i })
      .first()
      .click();
    await expect(page.getByTestId("inline-image-ready")).toHaveCount(2);
    const reloadedWidth = await page
      .getByTestId("inline-image-ready")
      .first()
      .locator("img")
      .evaluate((el: HTMLImageElement) => el.naturalWidth);
    expect(reloadedWidth).toBeGreaterThan(0);

    // 7. Regenerate second inline image
    const beforeRegenCount = imageRequests.length;
    await page
      .getByTestId("inline-image-ready")
      .nth(1)
      .getByRole("button", { name: "Regenerate image" })
      .click();
    await expect.poll(() => imageRequests.length).toBe(beforeRegenCount + 1);
    await expect(page.getByTestId("inline-image-ready")).toHaveCount(2);

    // 8. My Creations gallery & deletion isolation
    await page
      .getByLabel("Sidebar navigation")
      .getByRole("link", { name: "My Creations" })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "My Creations" })
    ).toBeVisible();
    await expect(page.getByTestId("creation-card")).toHaveCount(3);
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/16-milestone-d-creations-1440.png`,
    });

    // Delete newest creation from My Creations -> original chat image must STILL survive!
    await page
      .getByTestId("creation-card")
      .first()
      .getByRole("button", { name: "Delete creation" })
      .click();
    await expect(page.getByTestId("creation-card")).toHaveCount(2);

    await page
      .getByLabel("Sidebar navigation")
      .getByRole("link", { name: "Chat" })
      .click();
    await expect(page.getByTestId("inline-image-ready")).toHaveCount(2);
    const survivingInlineWidth = await page
      .getByTestId("inline-image-ready")
      .nth(1)
      .locator("img")
      .evaluate((el: HTMLImageElement) => el.naturalWidth);
    expect(survivingInlineWidth).toBeGreaterThan(0);
  });

  test("handles cancellation, 429 recovery, /images Studio controls & mobile viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const pngStudio = buildValidTestPngBase64(192, 108, [70, 95, 120]);

    let mode: "slow" | "fail429" | "succeed" = "slow";
    await page.route("**/api/images", async (route) => {
      const body = route.request().postDataJSON() as {
        prompt: string;
        modelId?: string;
        aspectRatio?: string;
        style?: string;
      };
      if (mode === "slow") {
        await new Promise((r) => setTimeout(r, 4_000));
        await route.abort();
        return;
      }
      if (mode === "fail429") {
        await route.fulfill({
          status: 429,
          contentType: "application/json",
          body: JSON.stringify({
            code: "RATE_LIMITED",
            message:
              "Cloudflare Workers AI free daily Neuron allocation appears exhausted.",
            retryable: true,
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          imageId: "img_studio_1",
          providerId: "cloudflare",
          modelId: body.modelId ?? "@cf/leonardo/lucid-origin",
          originalPrompt: body.prompt,
          effectivePrompt: `${body.prompt}, cinematic composition`,
          style: body.style ?? "Cinematic",
          aspectRatio: body.aspectRatio ?? "16:9",
          mimeType: "image/png",
          base64Data: pngStudio,
          dataUrl: `data:image/png;base64,${pngStudio}`,
          width: 1280,
          height: 720,
          steps: 20,
          seed: 912,
          durationMs: 415,
          estimatedNeurons: 2784,
          createdAt: new Date().toISOString(),
        }),
      });
    });

    await page.goto("/", { waitUntil: "networkidle" });

    // Explicit Image Mode + Cancel mid-generation
    await page.getByRole("button", { name: "Image", exact: true }).click();
    const composer = page.getByLabel("Message prompt");
    await composer.fill("Minimalist basalt bridge");
    await composer.press("Enter");

    const cancelBtn = page.getByRole("button", {
      name: "Cancel image generation",
    });
    await expect(cancelBtn).toBeVisible();
    await cancelBtn.click();
    await expect(page.getByTestId("inline-image-aborted")).toBeVisible();

    // Retry against 429 -> controlled error + retry
    mode = "fail429";
    await page.getByRole("button", { name: "Retry image generation" }).click();
    await expect(page.getByTestId("inline-image-error")).toBeVisible();
    await expect(
      page.getByText(/Neuron allocation appears exhausted/i)
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/14-milestone-d-error-recovery-1440.png`,
    });

    // Dedicated AI Images Studio (/images)
    mode = "succeed";
    await page
      .getByLabel("Sidebar navigation")
      .getByRole("link", { name: "AI Images" })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Create with AISTA" })
    ).toBeVisible();

    // Verify FLUX.1 [schnell] locks 16:9
    await expect(page.getByRole("button", { name: "16:9" })).toBeDisabled();

    // Switch to Lucid Origin -> requires high-Neuron confirmation gate
    await page
      .locator("#aista-image-model")
      .selectOption("@cf/leonardo/lucid-origin");
    await expect(page.getByRole("button", { name: "16:9" })).toBeEnabled();
    await page.getByRole("button", { name: "16:9" }).click();
    await page.locator("#aista-image-style").selectOption("Cinematic");
    await page.locator("#aista-studio-prompt").fill("Fjord observatory at twilight");

    const generateBtn = page.getByRole("button", { name: "Generate image" });
    await expect(generateBtn).toBeDisabled();
    await page.getByLabel("Confirm Lucid Origin run").check();
    await expect(generateBtn).toBeEnabled();
    await generateBtn.click();

    await expect(page.getByTestId("studio-latest-creation")).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/15-milestone-d-studio-1440.png`,
    });

    // Mobile responsive check (390px) — no horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/17-milestone-d-mobile-studio-390.png`,
    });
  });
});
