import { describe, expect, it } from "vitest";
import type { ProviderReadiness } from "@/lib/ai/config";
import { prepareConversationContext } from "@/lib/ai/context/context-manager";
import { ProviderError } from "@/lib/ai/errors";
import {
  AISTA_SYSTEM_PROMPT_VERSION,
  buildAistaSystemPrompt,
} from "@/lib/ai/prompts/system-prompt";
import {
  CHAT_MODEL_CATALOG,
  getConfiguredChatModels,
  resolveAllowlistedChatModel,
} from "@/lib/ai/registry/models";

describe("AISTA System Prompt & Model Registry", () => {
  it("builds versioned behavioral system instructions with honest capability metadata", () => {
    const model = CHAT_MODEL_CATALOG[0];
    expect(model).toBeDefined();
    expect(AISTA_SYSTEM_PROMPT_VERSION).toBe("1.0.0");

    const prompt = buildAistaSystemPrompt({
      model: model!,
      webSearchEnabled: false,
      imageGenerationEnabled: false,
    });

    expect(prompt).toContain("You are AISTA");
    expect(prompt).toContain(model!.id);
    expect(prompt).toContain("Web search tool: not connected");
    expect(prompt).toContain("Image generation engine: not yet active");
  });

  it("exposes configured models only and enforces server-side model allowlisting", () => {
    const unconfigured: ProviderReadiness = {
      groqChatConfigured: false,
      cloudflareImageConfigured: false,
      publicAiEnabled: false,
      configuredChatModel: "openai/gpt-oss-120b",
      configuredFastModel: "openai/gpt-oss-20b",
      configuredImageModel: "@cf/black-forest-labs/flux-1-schnell",
    };

    expect(getConfiguredChatModels(unconfigured)).toEqual([]);
    expect(
      resolveAllowlistedChatModel("openai/gpt-oss-120b", unconfigured)
    ).toBeNull();

    const configured: ProviderReadiness = {
      ...unconfigured,
      groqChatConfigured: true,
    };

    const models = getConfiguredChatModels(configured);
    expect(models.length).toBeGreaterThanOrEqual(2);
    expect(
      resolveAllowlistedChatModel("openai/gpt-oss-20b", configured)?.tierLabel
    ).toBe("AISTA Fast");
    expect(
      resolveAllowlistedChatModel("unknown/disallowed-model", configured)
    ).toBeNull();
  });
});

describe("Conversation Context Manager", () => {
  const modelSpec = CHAT_MODEL_CATALOG[0]!;
  const systemPrompt = "System prompt";

  it("preserves chronological order and trims oldest messages under tight input budget", () => {
    const result = prepareConversationContext({
      systemPrompt,
      modelSpec,
      maxInputTokensOverride: 95,
      maxOutputTokensOverride: 1024,
      messages: [
        { role: "user", content: "Old message 1 ".repeat(12) },
        { role: "assistant", content: "Old reply 1 ".repeat(12) },
        { role: "user", content: "Explain binary search in C++" },
        { role: "assistant", content: "Binary search halves the range." },
        { role: "user", content: "What is its time complexity?" },
      ],
    });

    expect(result.stats.droppedMessageCount).toBeGreaterThan(0);
    expect(result.messages[result.messages.length - 1]?.content).toBe(
      "What is its time complexity?"
    );
    expect(result.stats.reservedOutputTokens).toBe(1024);
  });

  it("rejects when the current user message alone exceeds effective input budget", () => {
    expect(() =>
      prepareConversationContext({
        systemPrompt,
        modelSpec,
        maxInputTokensOverride: 40,
        messages: [{ role: "user", content: "x".repeat(400) }],
      })
    ).toThrow(ProviderError);
  });
});
