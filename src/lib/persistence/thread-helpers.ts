import type { ConversationThread, UnifiedMessage } from "@/types/ai";

export function createStableId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

export function deriveThreadTitle(prompt: string): string {
  const normalized = prompt.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return "New conversation";
  }
  const maxLen = 52;
  if (normalized.length <= maxLen) {
    return normalized;
  }
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

export function createUserMessage(
  threadId: string,
  text: string
): UnifiedMessage {
  const now = new Date().toISOString();
  return {
    id: createStableId("msg"),
    threadId,
    role: "user",
    parts: [{ kind: "text", text }],
    status: "completed",
    createdAt: now,
  };
}

export function createConversationThread(options: {
  initialPrompt: string;
  preferredChatModelId?: string;
}): { thread: ConversationThread; message: UnifiedMessage } {
  const now = new Date().toISOString();
  const threadId = createStableId("thr");
  const message = createUserMessage(threadId, options.initialPrompt);

  const thread: ConversationThread = {
    id: threadId,
    title: deriveThreadTitle(options.initialPrompt),
    pinned: false,
    createdAt: now,
    updatedAt: now,
    messages: [message],
    preferredChatModelId: options.preferredChatModelId,
  };

  return { thread, message };
}

export function appendUserMessageToThread(
  thread: ConversationThread,
  text: string
): ConversationThread {
  const message = createUserMessage(thread.id, text);
  return {
    ...thread,
    updatedAt: message.createdAt,
    messages: [...thread.messages, message],
  };
}

export function updateMessageTextInThread(
  thread: ConversationThread,
  messageId: string,
  nextText: string
): ConversationThread {
  const now = new Date().toISOString();
  return {
    ...thread,
    updatedAt: now,
    messages: thread.messages.map((msg) => {
      if (msg.id !== messageId) {
        return msg;
      }
      return {
        ...msg,
        updatedAt: now,
        parts: [{ kind: "text", text: nextText }],
      };
    }),
  };
}

export function extractMessagePlainText(message: UnifiedMessage): string {
  return message.parts
    .map((part) => {
      switch (part.kind) {
        case "text":
          return part.text;
        case "reasoning":
          return part.text;
        case "code":
          return `\`\`\`${part.language}\n${part.code}\n\`\`\``;
        case "math":
          return part.expression;
        case "image":
          return `[Image prompt: ${part.effectivePrompt ?? part.prompt}]`;
        case "clarification":
          return part.question;
        case "tool_invocation":
          return `[Tool: ${part.toolName}]`;
        case "tool_result":
          return part.outputSummary;
        case "attachment":
          return `[Attachment: ${part.fileName}]`;
      }
    })
    .join("\n\n");
}

export function searchThreadsByQuery(
  threads: readonly ConversationThread[],
  rawQuery: string
): ConversationThread[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return [...threads];
  }

  return threads.filter((thread) => {
    if (thread.title.toLowerCase().includes(query)) {
      return true;
    }
    return thread.messages.some((message) =>
      extractMessagePlainText(message).toLowerCase().includes(query)
    );
  });
}
