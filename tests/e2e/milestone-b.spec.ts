import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR =
  "/Users/adimac/.gemini/antigravity/brain/45a261b3-b937-4067-ab33-3611973dcd71/screenshots";

test.describe("AISTA Milestone B — Conversational Interface & Visual Audit", () => {
  test("full functional, responsive, accessibility, and 9-screenshot visual verification", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    // Isolate Milestone B layout/persistence regression from live /api/intent & /api/chat key checks.
    await page.route("**/api/intent", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          route: "chat",
          confidence: "high",
          rationale: "Mocked Milestone B layout test route.",
          classifierUsed: "fast_path",
          routingDurationMs: 1,
        }),
      });
    });

    await page.route("**/api/chat", async (route) => {
      const sse = [
        'data: {"type":"start","messageId":"mock_b_msg_1"}',
        "",
        'data: {"type":"text-start","id":"t1"}',
        "",
        'data: {"type":"text-delta","id":"t1","delta":"Memory paging divides virtual memory into fixed-size pages mapped via page tables."}',
        "",
        'data: {"type":"text-end","id":"t1"}',
        "",
        'data: {"type":"finish","finishReason":"stop"}',
        "",
        "data: [DONE]",
        "",
        "",
      ].join("\n");
      await route.fulfill({
        status: 200,
        headers: {
          "Content-Type": "text/event-stream",
          "x-vercel-ai-ui-message-stream": "v1",
        },
        body: sse,
      });
    });

    // 1. Desktop 1440px — Dark Mode Welcome Screen
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });

    await expect(page).toHaveTitle(/AISTA/);
    await expect(
      page.getByRole("heading", { level: 1, name: "What can I help you with?" })
    ).toBeVisible();
    await expect(
      page.getByText("Think, create and explore with AISTA.")
    ).toBeVisible();

    const darkBg = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor
    );
    expect(darkBg).toBe("rgb(20, 21, 23)");
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/01-dark-welcome-1440.png`,
    });

    // Test ModelSelector in composer + Help modal + Right Details panel
    await page.getByRole("button", { name: "Select AI model" }).click();
    await expect(page.getByRole("listbox", { name: "Available models" })).toBeVisible();
    await page.getByRole("option", { name: /GPT-OSS 120B/ }).click();
    await expect(
      page.getByRole("button", { name: "Select AI model" })
    ).toBeVisible();

    await page.getByRole("button", { name: "Toggle contextual panel" }).click();
    await expect(page.getByText("Conversation Details")).toBeVisible();
    await page.getByRole("button", { name: "Close contextual panel" }).click();

    await page.getByRole("button", { name: "Help & Feedback" }).click();
    await expect(
      page.getByRole("dialog", { name: "Help & Platform Overview" })
    ).toBeVisible();
    await page.keyboard.press("Escape");

    // 2. Light Mode Welcome Screen
    await page.getByRole("button", { name: "Light theme" }).click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    const lightBg = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor
    );
    expect(lightBg).toBe("rgb(250, 250, 248)");
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/02-light-welcome-1440.png`,
    });

    // Switch back to Dark default
    await page.getByRole("button", { name: "Dark theme" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    // 3. Active Conversation Fixture (Markdown, KaTeX, Shiki, Tables, Image slot)
    await page.goto("/?fixture=active", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: "Binary Search Overview" })
    ).toBeVisible();
    await expect(page.locator("table")).toBeVisible();
    await expect(page.locator(".katex").first()).toBeVisible();
    await expect(page.getByText("binarySearch")).toBeVisible();
    await expect(page.getByText("Sample UI Fixture", { exact: true })).toBeVisible();

    // Wait briefly for lazy Shiki dynamic chunk to finish highlighting
    await page.waitForTimeout(600);
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/03-active-fixture-1440.png`,
    });

    // Test Lightbox preview in fixture
    await page.getByRole("button", { name: "Preview image" }).click();
    await expect(
      page.getByRole("dialog", { name: "Image full-screen preview" })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("dialog", { name: "Image full-screen preview" })
    ).toBeHidden();

    // 4. Create real conversation, persist across reload, rename, pin, search
    await page.getByRole("button", { name: "New Chat Local" }).click();
    await expect(
      page.getByRole("heading", { name: "What can I help you with?" })
    ).toBeVisible();

    // Test suggested action pill
    await page.getByRole("button", { name: "Explain code" }).click();
    const composer = page.getByLabel("Message prompt");
    await expect(composer).toHaveValue(/binary search/i);

    // Clear and test custom Shift+Enter + Enter submit
    await composer.fill("");
    await composer.type("Explain memory paging");
    await composer.press("Shift+Enter");
    await composer.type("with page tables");
    await composer.press("Enter");

    await expect(
      page.getByText(/Memory paging divides virtual memory into fixed-size pages/)
    ).toBeVisible();

    // Reload and verify IndexedDB restoration
    await page.reload({ waitUntil: "networkidle" });
    const historyThread = page
      .getByLabel("Sidebar navigation")
      .getByRole("button", { name: /Explain memory paging/i })
      .first();
    await expect(historyThread).toBeVisible();
    await historyThread.click();
    await expect(
      page
        .getByRole("article", { name: "User message" })
        .getByText(/Explain memory paging/)
    ).toBeVisible();

    // Test pin + rename + search
    await page
      .getByRole("button", { name: /Actions for Explain memory paging/i })
      .click();
    await page.getByRole("menuitem", { name: "Pin" }).click();
    await expect(
      page.getByLabel("Sidebar navigation").getByText("Pinned")
    ).toBeVisible();

    await page
      .getByRole("button", { name: /Actions for Explain memory paging/i })
      .click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    const renameInput = page.getByLabel("Rename conversation");
    await renameInput.fill("OS Virtual Memory Paging");
    await renameInput.press("Enter");
    await expect(
      page
        .getByLabel("Sidebar navigation")
        .getByRole("button", { name: "OS Virtual Memory Paging", exact: true })
    ).toBeVisible();

    // Expanded sidebar screenshot
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/04-expanded-sidebar-1440.png`,
    });

    // Search test
    const searchBox = page.getByLabel("Search conversations");
    await searchBox.fill("Virtual Memory");
    await expect(
      page
        .getByLabel("Sidebar navigation")
        .getByRole("button", { name: "OS Virtual Memory Paging", exact: true })
    ).toBeVisible();
    await searchBox.fill("nonexistent_query_xyz");
    await expect(
      page.getByText("No conversations match your search.")
    ).toBeVisible();
    await page.getByRole("button", { name: "Clear search" }).click();

    // 5. Collapsed Sidebar Screenshot
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect(
      page.getByLabel("Sidebar navigation (collapsed)")
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/05-collapsed-sidebar-1440.png`,
    });

    // Expand sidebar back
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    await expect(
      page.getByLabel("Sidebar navigation", { exact: true })
    ).toBeVisible();

    // 6. AI Images Workspace Screenshot
    await page
      .getByLabel("Sidebar navigation")
      .getByRole("link", { name: "AI Images" })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Create with AISTA" })
    ).toBeVisible();
    await expect(
      page.getByText(/No images generated in local IndexedDB storage yet/i)
    ).toBeVisible();

    // Test model selection & aspect ratio gating
    await page.locator("#aista-image-model").selectOption("@cf/leonardo/lucid-origin");
    await expect(page.getByRole("button", { name: "16:9" })).toBeEnabled();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/06-ai-images-1440.png`,
    });

    // Verify secondary routes (/explore, /creations, /library)
    await page
      .getByLabel("Sidebar navigation")
      .getByRole("link", { name: "Explore" })
      .click();
    await expect(page.getByRole("heading", { level: 1, name: "Explore" })).toBeVisible();

    await page
      .getByLabel("Sidebar navigation")
      .getByRole("link", { name: "My Creations" })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "My Creations" })
    ).toBeVisible();

    await page
      .getByLabel("Sidebar navigation")
      .getByRole("link", { name: "Library" })
      .click();
    await expect(page.getByRole("heading", { level: 1, name: "Library" })).toBeVisible();

    // 7. Settings Modal Screenshot
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(
      page.getByRole("dialog", { name: "Workspace Settings" })
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/09-settings-modal-1440.png`,
    });
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("dialog", { name: "Workspace Settings" })
    ).toBeHidden();

    // Return to welcome screen for responsive checks
    await page.getByRole("button", { name: "New Chat Local" }).click();

    // Laptop 1280px & Tablet 768px overflow check
    for (const vp of [
      { width: 1280, height: 800 },
      { width: 768, height: 1024 },
    ]) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow).toBe(false);
    }

    // 8. Mobile 390px Welcome Screen & Navigation Drawer
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobileOverflow).toBe(false);
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/07-mobile-welcome-390.png`,
    });

    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await expect(
      page.getByRole("dialog", { name: "Mobile navigation drawer" })
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/08-mobile-drawer-390.png`,
    });

    // Delete created test thread cleanly via mobile drawer
    await page
      .getByRole("dialog", { name: "Mobile navigation drawer" })
      .getByRole("button", { name: "Actions for OS Virtual Memory Paging" })
      .click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await expect(
      page
        .getByRole("dialog", { name: "Mobile navigation drawer" })
        .getByText("Your saved conversations will appear here.")
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
