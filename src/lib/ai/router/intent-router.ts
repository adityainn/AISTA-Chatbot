import { createGroq } from "@ai-sdk/groq";
import { generateText } from "ai";
import { z } from "zod";
import { getServerEnv } from "@/lib/ai/config";
import type { ChatTurnMessage } from "@/lib/ai/providers/chat/types";
import type {
  IntentClassificationInput,
  IntentClassificationResult,
  IntentRouter,
} from "@/lib/ai/router/types";

const structuredIntentSchema = z.object({
  route: z.enum(["chat", "image_generation", "clarify"]),
  refinedImagePrompt: z.string().max(1_800).optional().nullable(),
  clarificationQuestion: z.string().max(400).optional().nullable(),
  rationale: z.string().max(240).optional(),
});

const EXPLICIT_CHAT_META_PATTERNS = [
  /^\s*(explain|what is|what are|how does|how do|how to|why does|why do|when should|compare|summarize|debug|fix|review|refactor|translate|solve|calculate|prove|list|tell me about)\b/i,
  /\b(write|draft|craft|give me|suggest|create|generate)\s+(?:a|an|the|some|\d+)?\s*(?:good\s+|detailed\s+)?(prompts?|python|c\+\+|cpp|javascript|typescript|java|rust|go|sql|html|css|bash|regex|program|script|function|code|algorithm|essay|article|email|story|outline|summary|table|report)\b/i,
  /\bhow\s+(ai\s+)?image\s+generation\s+works\b/i,
];

const DIRECT_IMAGE_NOUN_PATTERN =
  /\b(generate|create|draw|paint|sketch|render|illustrate|design|make)\b.{0,45}\b(image|picture|photo|photograph|artwork|illustration|portrait|wallpaper|poster|painting|sketch|3d render|visual)\b/i;

const DIRECT_DRAW_SCENE_PATTERN =
  /^\s*(draw|paint|sketch|illustrate|render)\s+(a|an|the|me)?\s*[a-z0-9]/i;

const CLEAR_VISUAL_CREATE_PATTERN =
  /^\s*(create|generate|make)\s+(a|an|the)?\s*(cinematic|photorealistic|realistic|minimalist|futuristic|surreal|architectural|3d|anime|oil painting|watercolor)\b/i;

const CONTEXTUAL_REFERENCE_PATTERN =
  /\b(that|it|this|them|same concept|another version|cinematic version|different style|what it would look like|look like)\b/i;

const AMBIGUOUS_REFINEMENT_PATTERN =
  /^\s*(make it|make that|do it|refine it|improve it|change it|update it)\b/i;

function summarizeContextForPrompt(recentMessages?: ChatTurnMessage[]): string {
  if (!recentMessages || recentMessages.length === 0) {
    return "";
  }
  const relevant = recentMessages
    .filter((m) => m.role !== "system" && m.content.trim().length > 0)
    .slice(-4)
    .map((m) => `${m.role.toUpperCase()}: ${m.content.trim().slice(0, 320)}`);

  return relevant.join("\n");
}

function synthesizeContextualImagePrompt(
  prompt: string,
  recentMessages?: ChatTurnMessage[]
): string {
  const cleanPrompt = prompt.trim();
  if (!recentMessages || recentMessages.length === 0) {
    return cleanPrompt;
  }

  // If user directly references prior subject ("that city", "that landscape", "what it would look like"),
  // append a concise context anchor from the preceding turn without overriding the user's words.
  if (!CONTEXTUAL_REFERENCE_PATTERN.test(cleanPrompt)) {
    return cleanPrompt;
  }

  const priorUserOrAssistant = [...recentMessages]
    .reverse()
    .find((m) => m.role === "user" || m.role === "assistant");

  if (!priorUserOrAssistant) {
    return cleanPrompt;
  }

  const snippet = priorUserOrAssistant.content
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);

  if (!snippet) {
    return cleanPrompt;
  }

  return `${cleanPrompt} (visual subject from conversation context: ${snippet})`.slice(
    0,
    1_800
  );
}

function lastTurnWasImageRelated(recentMessages?: ChatTurnMessage[]): boolean {
  if (!recentMessages || recentMessages.length === 0) {
    return false;
  }
  const last = recentMessages[recentMessages.length - 1];
  if (!last) {
    return false;
  }
  return (
    last.content.includes("[Image prompt:") ||
    DIRECT_IMAGE_NOUN_PATTERN.test(last.content)
  );
}

function extractFirstJsonObject(raw: string): unknown {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) {
    return null;
  }
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
}

export class MultimodalIntentRouter implements IntentRouter {
  public async classify(
    input: IntentClassificationInput,
    signal?: AbortSignal
  ): Promise<IntentClassificationResult> {
    const startedMs = performance.now();
    const prompt = input.prompt.trim();

    if (input.explicitImageMode) {
      return {
        route: "image_generation",
        confidence: "explicit",
        refinedImagePrompt: synthesizeContextualImagePrompt(
          prompt,
          input.recentMessages
        ),
        rationale: "Explicit image generation mode enabled by user.",
        classifierUsed: "explicit_mode",
        routingDurationMs: Math.max(
          1,
          Math.round(performance.now() - startedMs)
        ),
      };
    }

    // 1. Zero-latency fast path for unambiguous conversational/coding/prompt-writing requests
    if (EXPLICIT_CHAT_META_PATTERNS.some((pattern) => pattern.test(prompt))) {
      return {
        route: "chat",
        confidence: "high",
        rationale: "Clear informational, coding, or text-authoring intent.",
        classifierUsed: "fast_path",
        routingDurationMs: Math.max(
          1,
          Math.round(performance.now() - startedMs)
        ),
      };
    }

    // 2. Clear direct visual generation request
    if (
      DIRECT_IMAGE_NOUN_PATTERN.test(prompt) ||
      DIRECT_DRAW_SCENE_PATTERN.test(prompt) ||
      CLEAR_VISUAL_CREATE_PATTERN.test(prompt)
    ) {
      // If it relies on conversation context ("that city", "that landscape"), resolve cleanly
      const hasAnaphora =
        CONTEXTUAL_REFERENCE_PATTERN.test(prompt) &&
        Boolean(input.recentMessages?.length);

      if (!hasAnaphora) {
        return {
          route: "image_generation",
          confidence: "high",
          refinedImagePrompt: prompt,
          rationale: "Direct natural-language visual generation request.",
          classifierUsed: "fast_path",
          routingDurationMs: Math.max(
            1,
            Math.round(performance.now() - startedMs)
          ),
        };
      }
    }

    // 3. Ambiguous or contextual requests: use fast structured Groq classification if configured
    const env = getServerEnv();
    const contextSummary = summarizeContextForPrompt(input.recentMessages);
    const needsContextualOrAmbiguousCheck =
      CONTEXTUAL_REFERENCE_PATTERN.test(prompt) ||
      AMBIGUOUS_REFINEMENT_PATTERN.test(prompt) ||
      /\b(create|generate|show|make|visualize)\b/i.test(prompt);

    if (!needsContextualOrAmbiguousCheck) {
      return {
        route: "chat",
        confidence: "high",
        rationale: "Standard conversational prompt.",
        classifierUsed: "fast_path",
        routingDurationMs: Math.max(
          1,
          Math.round(performance.now() - startedMs)
        ),
      };
    }

    if (env.GROQ_API_KEY) {
      try {
        const groq = createGroq({ apiKey: env.GROQ_API_KEY });
        const classifierModel = env.GROQ_FAST_MODEL ?? "openai/gpt-oss-20b";
        const timeoutSignal = AbortSignal.timeout(5_000);
        const combinedSignal = signal
          ? AbortSignal.any([signal, timeoutSignal])
          : timeoutSignal;

        const { text } = await generateText({
          model: groq(classifierModel),
          maxOutputTokens: 220,
          maxRetries: 0,
          abortSignal: combinedSignal,
          providerOptions: {
            groq: {
              reasoningFormat: "hidden",
              reasoningEffort: "low",
            },
          },
          system: `You are AISTA's multimodal intent router. Classify the user's latest request into exactly one JSON object with keys:
- "route": "chat" | "image_generation" | "clarify"
- "refinedImagePrompt": string | null (ONLY when route is "image_generation", write a concise standalone text-to-image prompt incorporating relevant context while preserving the user's intended subject)
- "clarificationQuestion": string | null (ONLY when route is "clarify", ask one short question)
- "rationale": short reason

Rules:
- Informational questions, coding tasks, explanations, and "write a prompt for generating an image" -> "chat".
- Requests to create/draw/show/visualize an actual picture or "another/cinematic version" of an existing visual scene -> "image_generation".
- Vague follow-ups like "Make it more professional" when unsure whether the user wants edited text or a new image -> "clarify".
Return valid JSON ONLY.`,
          prompt: contextSummary
            ? `Recent conversation:\n${contextSummary}\n\nLatest user message:\n${prompt}`
            : `Latest user message:\n${prompt}`,
        });

        const parsedJson = extractFirstJsonObject(text);
        const validated = structuredIntentSchema.safeParse(parsedJson);
        if (validated.success) {
          return {
            route: validated.data.route,
            confidence:
              validated.data.route === "clarify" ? "ambiguous" : "high",
            refinedImagePrompt:
              validated.data.route === "image_generation"
                ? (validated.data.refinedImagePrompt?.trim() ||
                  synthesizeContextualImagePrompt(prompt, input.recentMessages))
                : undefined,
            clarificationQuestion:
              validated.data.route === "clarify"
                ? (validated.data.clarificationQuestion?.trim() ||
                  "Would you like me to respond with text or generate a new image?")
                : undefined,
            rationale:
              validated.data.rationale?.trim() ||
              "Classified with structured multimodal router.",
            classifierUsed: "groq_classifier",
            routingDurationMs: Math.max(
              1,
              Math.round(performance.now() - startedMs)
            ),
          };
        }
      } catch {
        // Fall through cleanly to deterministic heuristic fallback.
      }
    }

    // 4. Deterministic fallback if Groq key is absent or classifier fails
    if (
      DIRECT_IMAGE_NOUN_PATTERN.test(prompt) ||
      DIRECT_DRAW_SCENE_PATTERN.test(prompt) ||
      CLEAR_VISUAL_CREATE_PATTERN.test(prompt) ||
      (/\b(show me what it would look like|visualize)\b/i.test(prompt) &&
        Boolean(input.recentMessages?.length))
    ) {
      return {
        route: "image_generation",
        confidence: "high",
        refinedImagePrompt: synthesizeContextualImagePrompt(
          prompt,
          input.recentMessages
        ),
        rationale: "Visual generation intent resolved via heuristic fallback.",
        classifierUsed: "heuristic_fallback",
        routingDurationMs: Math.max(
          1,
          Math.round(performance.now() - startedMs)
        ),
      };
    }

    if (
      AMBIGUOUS_REFINEMENT_PATTERN.test(prompt) ||
      /\b(another version|cinematic version|different style)\b/i.test(prompt)
    ) {
      if (
        /\b(cinematic version|different style)\b/i.test(prompt) &&
        lastTurnWasImageRelated(input.recentMessages)
      ) {
        return {
          route: "image_generation",
          confidence: "high",
          refinedImagePrompt: synthesizeContextualImagePrompt(
            prompt,
            input.recentMessages
          ),
          rationale: "Follow-up visual variation in image context.",
          classifierUsed: "heuristic_fallback",
          routingDurationMs: Math.max(
            1,
            Math.round(performance.now() - startedMs)
          ),
        };
      }

      return {
        route: "clarify",
        confidence: "ambiguous",
        clarificationQuestion:
          "Would you like me to revise the text response or generate a new image?",
        rationale: "Ambiguous refinement request.",
        classifierUsed: "heuristic_fallback",
        routingDurationMs: Math.max(
          1,
          Math.round(performance.now() - startedMs)
        ),
      };
    }

    return {
      route: "chat",
      confidence: "high",
      rationale: "Default conversational route.",
      classifierUsed: "heuristic_fallback",
      routingDurationMs: Math.max(
        1,
        Math.round(performance.now() - startedMs)
      ),
    };
  }
}

export const multimodalIntentRouter = new MultimodalIntentRouter();
