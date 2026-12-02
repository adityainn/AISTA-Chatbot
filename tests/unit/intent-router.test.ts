// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { multimodalIntentRouter } from "@/lib/ai/router/intent-router";

const generateTextMock = vi.hoisted(() => vi.fn());

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    generateText: generateTextMock,
  };
});

describe("MultimodalIntentRouter", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "test");
    delete process.env.GROQ_API_KEY;
    generateTextMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("routes explicit image mode directly without invoking Groq", async () => {
    process.env.GROQ_API_KEY = "gsk_test_dummy";
    const result = await multimodalIntentRouter.classify({
      prompt: "A quiet coastal lighthouse in fog",
      explicitImageMode: true,
    });
    expect(result.route).toBe("image_generation");
    expect(result.classifierUsed).toBe("explicit_mode");
    expect(generateTextMock).not.toHaveBeenCalled();
  });

  it("routes conversational, coding, informational, and prompt-authoring asks to chat", async () => {
    const prompts = [
      "Explain how neural networks learn.",
      "Write a React hook for debouncing.",
      "How does AI image generation work?",
      "Write a prompt I can use to generate an image of a desert citadel.",
    ];

    for (const prompt of prompts) {
      const res = await multimodalIntentRouter.classify({ prompt });
      expect(res.route, `Expected chat for "${prompt}"`).toBe("chat");
      expect(res.classifierUsed).toBe("fast_path");
    }
  });

  it("routes direct natural-language visual creation requests to image_generation", async () => {
    const prompts = [
      "Generate an image of a quiet Japanese library at night.",
      "Draw a botanical illustration of a fern.",
      "Create a cinematic painting of an alpine observatory.",
    ];

    for (const prompt of prompts) {
      const res = await multimodalIntentRouter.classify({ prompt });
      expect(res.route, `Expected image_generation for "${prompt}"`).toBe(
        "image_generation"
      );
      expect(res.refinedImagePrompt).toBe(prompt);
    }
  });

  it("resolves contextual visual follow-ups and enriches refinedImagePrompt from history", async () => {
    const res = await multimodalIntentRouter.classify({
      prompt: "Now show me what it would look like at sunrise.",
      recentMessages: [
        {
          role: "user",
          content: "Describe a minimalist bamboo pavilion overlooking Kyoto.",
        },
        {
          role: "assistant",
          content:
            "A timber-and-glass bamboo pavilion nestled above misty Kyoto hills with a shallow reflecting pool.",
        },
      ],
    });

    expect(res.route).toBe("image_generation");
    expect(res.refinedImagePrompt).toContain("pavilion");
  });

  it("asks concise clarification on ambiguous standalone refinement turns", async () => {
    const res = await multimodalIntentRouter.classify({
      prompt: "Make it more dramatic",
      recentMessages: [
        {
          role: "assistant",
          content: "Here is a short product release paragraph.",
        },
      ],
    });

    expect(res.route).toBe("clarify");
    expect(res.clarificationQuestion).toBeTruthy();
  });

  it("uses Groq structured classifier when configured and falls back cleanly on invalid JSON", async () => {
    process.env.GROQ_API_KEY = "gsk_test_dummy";
    generateTextMock.mockResolvedValueOnce({
      text: JSON.stringify({
        route: "image_generation",
        refinedImagePrompt:
          "Minimalist bamboo pavilion in soft amber dawn light",
        clarificationQuestion: null,
        rationale: "User wants a visual depiction of prior subject.",
      }),
    });

    const groqClassified = await multimodalIntentRouter.classify({
      prompt: "Visualize that scene for me",
      recentMessages: [
        { role: "assistant", content: "A minimalist bamboo pavilion." },
      ],
    });
    expect(groqClassified.classifierUsed).toBe("groq_classifier");
    expect(groqClassified.route).toBe("image_generation");
    expect(groqClassified.refinedImagePrompt).toContain("bamboo pavilion");

    // Malformed classifier output degrades safely to heuristic fallback
    generateTextMock.mockResolvedValueOnce({
      text: "not valid json output",
    });
    const fallback = await multimodalIntentRouter.classify({
      prompt: "Make it sharper",
      recentMessages: [{ role: "assistant", content: "Sample draft." }],
    });
    expect(fallback.classifierUsed).toBe("heuristic_fallback");
    expect(fallback.route).toBe("clarify");
  });
});
