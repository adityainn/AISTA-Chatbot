import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR =
  "/Users/adimac/.gemini/antigravity/brain/45a261b3-b937-4067-ab33-3611973dcd71/screenshots";

function buildUiStreamBody(options: {
  messageId: string;
  chunks: string[];
  modelId?: string;
  outputTokens?: number;
  inputTokens?: number;
}): string {
  const startMeta = JSON.stringify({
    providerId: "groq",
    modelId: options.modelId ?? "openai/gpt-oss-120b",
    measured: false,
  });
  const finishMeta = JSON.stringify({
    providerId: "groq",
    modelId: options.modelId ?? "openai/gpt-oss-120b",
    providerTtftMs: 42,
    totalDurationMs: 185,
    inputTokens: options.inputTokens ?? 110,
    outputTokens: options.outputTokens ?? 95,
    tokensPerSecond: 510.2,
    finishReason: "stop",
    cancelled: false,
    measured: true,
  });

  const lines: string[] = [
    `data: ${JSON.stringify({ type: "start", messageId: options.messageId, messageMetadata: JSON.parse(startMeta) })}`,
    "",
    `data: ${JSON.stringify({ type: "text-start", id: "txt_1" })}`,
    "",
  ];

  for (const chunk of options.chunks) {
    lines.push(
      `data: ${JSON.stringify({ type: "text-delta", id: "txt_1", delta: chunk })}`,
      ""
    );
  }

  lines.push(
    `data: ${JSON.stringify({ type: "text-end", id: "txt_1" })}`,
    "",
    `data: ${JSON.stringify({ type: "finish", finishReason: "stop", messageMetadata: JSON.parse(finishMeta) })}`,
    "",
    "data: [DONE]",
    "",
    ""
  );

  return lines.join("\n");
}

test.describe("AISTA Milestone C — Streaming Chat, Context, Actions, Errors & Security", () => {
  test("verifies unmocked health & missing-key endpoints without leaking secrets", async ({
    request,
  }) => {
    const healthRes = await request.get("/api/health/models");
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();

    expect(healthJson.status).toBe("ok");
    expect(typeof healthJson.chatConfigured).toBe("boolean");
    expect(JSON.stringify(healthJson)).not.toContain("gsk_");

    if (!healthJson.chatConfigured) {
      const chatRes = await request.post("/api/chat", {
        data: {
          messages: [{ role: "user", parts: [{ type: "text", text: "Hello" }] }],
        },
      });
      const errBody = await chatRes.json();
      if (chatRes.status() === 403) {
        // Production server (`next start`) enforces fail-closed public AI guard.
        expect(errBody.code).toBe("PUBLIC_ACCESS_DISABLED");
      } else {
        expect(chatRes.status()).toBe(503);
        expect(errBody.code).toBe("MISSING_CREDENTIALS");
        expect(errBody.message).toContain("GROQ_API_KEY");
      }
    }
  });

  test("executes streaming conversation, context, math/code rendering, stop, regenerate, edit, persistence, and error mocks", async ({
    page,
  }) => {
    const capturedPayloads: Array<{
      messages?: Array<{ role: string; parts?: Array<{ text?: string }> }>;
      modelId?: string;
    }> = [];
    let callCounter = 0;

    await page.route("**/api/intent", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          route: "chat",
          confidence: "high",
          rationale: "Mocked chat route for Milestone C streaming suite.",
          classifierUsed: "fast_path",
          routingDurationMs: 1,
        }),
      });
    });

    await page.route("**/api/images", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          code: "MISSING_CREDENTIALS",
          message:
            "Cloudflare Workers AI credentials are not configured for this chat-only mock.",
          retryable: false,
        }),
      });
    });

    await page.route("**/api/chat", async (route) => {
      callCounter += 1;
      const body = route.request().postDataJSON() as {
        messages?: Array<{ role: string; parts?: Array<{ text?: string }> }>;
        modelId?: string;
      };
      capturedPayloads.push(body);

      const lastText =
        body.messages?.[body.messages.length - 1]?.parts?.[0]?.text ?? "";

      // Controlled error test trigger
      if (lastText.includes("__TRIGGER_429__")) {
        await route.fulfill({
          status: 429,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: "RATE_LIMITED",
            message:
              "Groq free-tier rate or token limit reached. Please wait briefly before retrying.",
            retryable: true,
          }),
        });
        return;
      }

      if (lastText.includes("__TRIGGER_SLOW__")) {
        await new Promise((resolve) => setTimeout(resolve, 4000));
        await route.fulfill({
          status: 200,
          headers: {
            "Content-Type": "text/event-stream",
            "x-vercel-ai-ui-message-stream": "v1",
          },
          body: buildUiStreamBody({
            messageId: `asst_${callCounter}`,
            chunks: ["Delayed response"],
          }),
        });
        return;
      }

      if (lastText.includes("__TRIGGER_401__")) {
        await route.fulfill({
          status: 401,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: "INVALID_CREDENTIALS",
            message:
              "The configured Groq API key was rejected (401 Unauthorized).",
            retryable: false,
          }),
        });
        return;
      }

      // First turn: C++ binary search + KaTeX math
      if (lastText.includes("binary search")) {
        const markdown = [
          "### Binary Search in C++\n\n",
          "Binary search repeatedly halves a sorted array. Its worst-case complexity is $O(\\log n)$:\n\n",
          "$$\nT(n) = T(n/2) + O(1) \\implies O(\\log n)\n$$\n\n",
          "```cpp\nint binarySearch(const std::vector<int>& nums, int target) {\n  int l = 0, r = static_cast<int>(nums.size()) - 1;\n  while (l <= r) {\n    int m = l + (r - l) / 2;\n    if (nums[m] == target) return m;\n    if (nums[m] < target) l = m + 1;\n    else r = m - 1;\n  }\n  return -1;\n}\n```\n",
        ];

        await route.fulfill({
          status: 200,
          headers: {
            "Content-Type": "text/event-stream",
            "x-vercel-ai-ui-message-stream": "v1",
          },
          body: buildUiStreamBody({
            messageId: `asst_${callCounter}`,
            chunks: markdown,
            modelId: body.modelId,
          }),
        });
        return;
      }

      // Follow-up context check
      if (lastText.includes("time complexity")) {
        await route.fulfill({
          status: 200,
          headers: {
            "Content-Type": "text/event-stream",
            "x-vercel-ai-ui-message-stream": "v1",
          },
          body: buildUiStreamBody({
            messageId: `asst_${callCounter}`,
            chunks: [
              "For **binary search**, the time complexity is $O(\\log n)$ worst-case and $O(1)$ best-case.",
            ],
          }),
        });
        return;
      }

      // Edited or regenerated response
      await route.fulfill({
        status: 200,
        headers: {
          "Content-Type": "text/event-stream",
          "x-vercel-ai-ui-message-stream": "v1",
        },
        body: buildUiStreamBody({
          messageId: `asst_${callCounter}`,
          chunks: [`Updated response #${callCounter} for: ${lastText}`],
        }),
      });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });

    // 1. Submit C++ Binary Search prompt
    const composer = page.getByLabel("Message prompt");
    await composer.fill("Explain binary search with a C++ example.");
    await composer.press("Enter");

    await expect(
      page.getByRole("heading", { name: "Binary Search in C++" })
    ).toBeVisible();
    await expect(page.locator(".katex").first()).toBeVisible();
    await expect(page.getByText("binarySearch")).toBeVisible();

    await page.waitForTimeout(450);
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/10-milestone-c-stream-cpp.png`,
    });

    // Check unobtrusive metrics popover renders measured values
    await page.getByRole("button", { name: "Response telemetry" }).first().click();
    await expect(page.getByText("Measured Telemetry")).toBeVisible();
    await expect(page.getByText("510.2 tok/s")).toBeVisible();
    await page.getByRole("button", { name: "Response telemetry" }).first().click();

    // 2. Follow-up multi-turn context verification
    const followUpComposer = page.getByLabel("Message prompt");
    await followUpComposer.fill("What is its time complexity?");
    await followUpComposer.press("Enter");

    await expect(
      page.getByText(/For binary search, the time complexity is/i)
    ).toBeVisible();

    // Verify full chronological multi-turn messages were sent to /api/chat
    expect(capturedPayloads[1]?.messages?.length).toBe(3);

    // 3. Regenerate second assistant response
    const regenButtons = page.getByRole("button", { name: "Regenerate" });
    await regenButtons.last().click();
    await expect(
      page.getByText(/For binary search, the time complexity is/i)
    ).toBeVisible();
    expect(callCounter).toBe(3);

    // 4. Edit & Resubmit first user message -> verifies consistent truncated history
    await page.getByRole("button", { name: "Edit message" }).first().click();
    const editBox = page.getByLabel("Edit user message");
    await editBox.fill("Explain merge sort briefly.");
    await page.getByRole("button", { name: "Save & Resubmit" }).click();

    await expect(
      page.getByText(/Updated response #4 for: Explain merge sort briefly\./)
    ).toBeVisible();

    // 5. Persistence across page reload
    await page.reload({ waitUntil: "networkidle" });
    const savedThread = page
      .getByLabel("Sidebar navigation")
      .getByRole("button", { name: /Explain binary search/i })
      .first();
    await expect(savedThread).toBeVisible();
    await savedThread.click();
    await expect(
      page.getByText(/Updated response #4 for: Explain merge sort briefly\./)
    ).toBeVisible();

    // 6. Image mode guard (must route to /api/images and never to Groq /api/chat)
    const beforeImageModeCalls = callCounter;
    await page.getByRole("button", { name: "Image" }).click();
    const activeComposer = page.getByLabel("Message prompt");
    await activeComposer.fill("Astronaut on the moon");
    await activeComposer.press("Enter");
    await expect(page.getByTestId("inline-image-error")).toBeVisible();
    expect(callCounter).toBe(beforeImageModeCalls);
    await page.getByRole("button", { name: "Disable image generation mode" }).click();

    // 7. Stop generation mid-request
    await activeComposer.fill("__TRIGGER_SLOW__");
    await activeComposer.press("Enter");
    const stopBtn = page.getByRole("button", { name: "Stop generation" });
    await expect(stopBtn).toBeVisible();
    await stopBtn.click();
    await expect(page.getByRole("button", { name: "Send message" })).toBeVisible();

    // 8. Controlled error handling (429 rate limit + Retry)
    await activeComposer.fill("__TRIGGER_429__");
    await activeComposer.press("Enter");
    await expect(
      page.getByRole("alert").getByText(/rate or token limit reached/i)
    ).toBeVisible();
    await expect(
      page.getByRole("alert").getByRole("button", { name: "Retry", exact: true })
    ).toBeVisible();

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/11-milestone-c-error-handling.png`,
    });

    // Clean up test thread
    await page
      .getByRole("button", { name: /Actions for Explain binary search/i })
      .click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
  });
});
