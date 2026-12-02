"use client";

import * as React from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Info, RotateCcw, Sparkles } from "lucide-react";
import { MessageItem } from "@/components/chat/message-item";
import { PromptComposer } from "@/components/chat/prompt-composer";
import { WelcomeScreen } from "@/components/chat/welcome-screen";
import {
  fromAiSdkUiMessages,
  parseSanitizedStreamError,
  toAiSdkUiMessages,
} from "@/lib/ai/ui-message-mapper";
import { RICH_CONVERSATION_FIXTURE } from "@/lib/persistence/fixtures";
import { createStableId } from "@/lib/persistence/thread-helpers";
import {
  registerActiveStreamStopper,
  useWorkspaceStore,
} from "@/stores/workspace-store";
import type { ConversationThread, UnifiedMessage, UsageMetadata } from "@/types/ai";

function hasAssistantVisibleContent(message: UIMessage): boolean {
  return message.parts.some(
    (part) =>
      (part.type === "text" || part.type === "reasoning") &&
      typeof part.text === "string" &&
      part.text.trim().length > 0
  );
}

function ActiveChatSession({ thread }: { thread: ConversationThread }) {
  const scrollEndRef = React.useRef<HTMLDivElement>(null);

  const selectedModelId = useWorkspaceStore((s) => s.selectedModelId);
  const imageMode = useWorkspaceStore((s) => s.imageMode);
  const setDraft = useWorkspaceStore((s) => s.setDraft);
  const consumePendingSubmission = useWorkspaceStore(
    (s) => s.consumePendingSubmission
  );
  const syncThreadMessages = useWorkspaceStore((s) => s.syncThreadMessages);

  const [imageModeNotice, setImageModeNotice] = React.useState<string | null>(
    thread.messages.length === 1 &&
      thread.messages[0]?.role === "user" &&
      imageMode
      ? "Image generation mode is selected, but Cloudflare Workers AI image generation activates in Milestone D. Turn off Image mode to send conversational chat."
      : null
  );

  const [stoppedIds, setStoppedIds] = React.useState<string[]>([]);
  const [clientTelemetryById, setClientTelemetryById] = React.useState<
    Record<string, Partial<UsageMetadata>>
  >({});

  const requestInitiatedAtRef = React.useRef<number | null>(null);
  const firstTokenCapturedForMsgRef = React.useRef<Set<string>>(new Set());
  const latestUnifiedRef = React.useRef<UnifiedMessage[]>(thread.messages);
  const latestStatusRef = React.useRef<string>("ready");
  const stoppedSet = React.useMemo(() => new Set(stoppedIds), [stoppedIds]);

  const initialAiMessages = React.useMemo(
    () => toAiSdkUiMessages(thread.messages),
    // Initialize once per mounted thread instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [thread.id]
  );

  const transport = React.useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
      }),
    []
  );

  const {
    messages: aiMessages,
    sendMessage,
    regenerate,
    setMessages,
    stop,
    status,
    error,
    clearError,
  } = useChat({
    id: thread.id,
    messages: initialAiMessages,
    transport,
    throttle: 40,
    onFinish: ({ message, messages: finishedMessages, isAbort, finishReason }) => {
      const completedAtMs = window.performance.now();
      const totalClientMs = requestInitiatedAtRef.current
        ? Math.max(1, Math.round(completedAtMs - requestInitiatedAtRef.current))
        : undefined;

      const nextStoppedSet = new Set(stoppedSet);
      if (isAbort && message?.id) {
        nextStoppedSet.add(message.id);
        setStoppedIds((prev) =>
          prev.includes(message.id) ? prev : [...prev, message.id]
        );
      }

      let nextTelemetryMap = clientTelemetryById;
      if (message?.id) {
        const existingClient = clientTelemetryById[message.id] ?? {};
        const mergedClient: Partial<UsageMetadata> = {
          ...existingClient,
          totalDurationMs:
            (message.metadata as UsageMetadata | undefined)?.totalDurationMs ??
            totalClientMs,
          finishReason: finishReason ?? existingClient.finishReason,
          cancelled: isAbort,
          measured: true,
        };
        nextTelemetryMap = {
          ...clientTelemetryById,
          [message.id]: mergedClient,
        };
        setClientTelemetryById(nextTelemetryMap);
      }

      requestInitiatedAtRef.current = null;

      const unified = fromAiSdkUiMessages({
        threadId: thread.id,
        aiMessages: finishedMessages,
        existingMessages: latestUnifiedRef.current,
        activeStatus: "ready",
        stoppedMessageIds: nextStoppedSet,
        clientTelemetryByMessageId: nextTelemetryMap,
      });
      latestUnifiedRef.current = unified;
      void syncThreadMessages(thread.id, unified);
    },
    onError: () => {
      requestInitiatedAtRef.current = null;
      const unified = fromAiSdkUiMessages({
        threadId: thread.id,
        aiMessages,
        existingMessages: latestUnifiedRef.current,
        activeStatus: "ready",
        stoppedMessageIds: stoppedSet,
        clientTelemetryByMessageId: clientTelemetryById,
      });
      latestUnifiedRef.current = unified;
      void syncThreadMessages(thread.id, unified);
    },
  });

  React.useEffect(() => {
    latestStatusRef.current = status;
  }, [status]);

  // Measure real client-visible TTFT on the first streaming token.
  React.useEffect(() => {
    if (status !== "streaming" && status !== "submitted") {
      return;
    }
    const last = aiMessages[aiMessages.length - 1];
    if (
      last &&
      last.role === "assistant" &&
      !firstTokenCapturedForMsgRef.current.has(last.id) &&
      hasAssistantVisibleContent(last) &&
      requestInitiatedAtRef.current !== null
    ) {
      firstTokenCapturedForMsgRef.current.add(last.id);
      const clientVisibleTtftMs = Math.max(
        1,
        Math.round(window.performance.now() - requestInitiatedAtRef.current)
      );
      setClientTelemetryById((prev) => ({
        ...prev,
        [last.id]: {
          ...(prev[last.id] ?? {}),
          clientVisibleTtftMs,
          ttftMs: clientVisibleTtftMs,
          measured: true,
        },
      }));
    }
  }, [aiMessages, status]);

  // Persist user message immediately when submitted so reload never drops prompts.
  React.useEffect(() => {
    if (status === "submitted" && aiMessages.length > 0) {
      const snapshot = fromAiSdkUiMessages({
        threadId: thread.id,
        aiMessages,
        existingMessages: latestUnifiedRef.current,
        activeStatus: "ready",
        stoppedMessageIds: stoppedSet,
        clientTelemetryByMessageId: clientTelemetryById,
      });
      latestUnifiedRef.current = snapshot;
      void syncThreadMessages(thread.id, snapshot);
    }
  }, [
    status,
    aiMessages,
    thread.id,
    syncThreadMessages,
    stoppedSet,
    clientTelemetryById,
  ]);

  // Consume initial pending prompt created from WelcomeScreen exactly once
  // (deferred by a macrotask so React StrictMode double-mounts do not double-send).
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      const pending = consumePendingSubmission(thread.id);
      if (!pending) {
        return;
      }
      requestInitiatedAtRef.current = window.performance.now();
      void sendMessage(
        { text: pending.promptText },
        {
          body: {
            modelId: pending.modelId,
            explicitImageMode: pending.explicitImageMode,
          },
        }
      );
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [thread.id, consumePendingSubmission, sendMessage]);

  // Register explicit conversation-switch stopper (avoids aborting on StrictMode remount).
  React.useEffect(() => {
    registerActiveStreamStopper(() => {
      if (
        latestStatusRef.current === "submitted" ||
        latestStatusRef.current === "streaming"
      ) {
        void stop();
        void syncThreadMessages(
          thread.id,
          latestUnifiedRef.current.map((m, idx, arr) =>
            idx === arr.length - 1 && m.role === "assistant"
              ? { ...m, status: "aborted" }
              : m
          )
        );
      }
    });

    return () => {
      registerActiveStreamStopper(null);
    };
  }, [stop, syncThreadMessages, thread.id]);

  const unifiedMessages = React.useMemo(
    () =>
      fromAiSdkUiMessages({
        threadId: thread.id,
        aiMessages,
        existingMessages: thread.messages,
        activeStatus: status,
        stoppedMessageIds: stoppedSet,
        clientTelemetryByMessageId: clientTelemetryById,
      }),
    [thread.id, thread.messages, aiMessages, status, stoppedSet, clientTelemetryById]
  );

  React.useEffect(() => {
    latestUnifiedRef.current = unifiedMessages;
  }, [unifiedMessages]);

  React.useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [unifiedMessages.length, status]);

  const isGenerating = status === "submitted" || status === "streaming";
  const parsedError = parseSanitizedStreamError(error);

  const handleSubmitFollowUp = React.useCallback(
    async (promptText: string) => {
      if (isGenerating) {
        return;
      }
      const trimmed = promptText.trim();
      if (!trimmed) {
        return;
      }

      if (imageMode) {
        const nextUserMsg: UIMessage = {
          id: createStableId("msg"),
          role: "user",
          parts: [{ type: "text", text: trimmed }],
        };
        const updatedAi = [...aiMessages, nextUserMsg];
        setMessages(updatedAi);
        setDraft(thread.id, "");
        setImageModeNotice(
          "Image generation mode is selected, but Cloudflare Workers AI activates in Milestone D. Turn off Image mode for text chat."
        );
        const snapshot = fromAiSdkUiMessages({
          threadId: thread.id,
          aiMessages: updatedAi,
          existingMessages: latestUnifiedRef.current,
          activeStatus: "ready",
          stoppedMessageIds: stoppedSet,
          clientTelemetryByMessageId: clientTelemetryById,
        });
        await syncThreadMessages(thread.id, snapshot);
        return;
      }

      setImageModeNotice(null);
      clearError();
      setDraft(thread.id, "");
      requestInitiatedAtRef.current = window.performance.now();

      await sendMessage(
        { text: trimmed },
        {
          body: {
            modelId: selectedModelId,
            explicitImageMode: false,
          },
        }
      );
    },
    [
      isGenerating,
      imageMode,
      aiMessages,
      setMessages,
      setDraft,
      thread.id,
      stoppedSet,
      clientTelemetryById,
      syncThreadMessages,
      clearError,
      sendMessage,
      selectedModelId,
    ]
  );

  const handleStop = React.useCallback(() => {
    const last = aiMessages[aiMessages.length - 1];
    if (last?.role === "assistant") {
      setStoppedIds((prev) =>
        prev.includes(last.id) ? prev : [...prev, last.id]
      );
    }
    void stop();
  }, [aiMessages, stop]);

  const handleRegenerate = React.useCallback(
    async (assistantMessageId?: string) => {
      if (isGenerating) {
        return;
      }
      clearError();
      setImageModeNotice(null);
      requestInitiatedAtRef.current = window.performance.now();
      await regenerate({
        messageId: assistantMessageId,
        body: {
          modelId: selectedModelId,
          explicitImageMode: false,
        },
      });
    },
    [isGenerating, clearError, regenerate, selectedModelId]
  );

  const handleEditAndResubmit = React.useCallback(
    async (messageId: string, nextText: string) => {
      if (isGenerating || !nextText.trim()) {
        return;
      }
      const idx = aiMessages.findIndex((m) => m.id === messageId);
      if (idx < 0) {
        return;
      }

      clearError();
      setImageModeNotice(null);
      const preceding = aiMessages.slice(0, idx);
      setMessages(preceding);
      requestInitiatedAtRef.current = window.performance.now();

      await sendMessage(
        { text: nextText.trim() },
        {
          body: {
            modelId: selectedModelId,
            explicitImageMode: false,
          },
        }
      );
    },
    [isGenerating, aiMessages, clearError, setMessages, sendMessage, selectedModelId]
  );

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-4">
          {unifiedMessages.map((message, index) => {
            const isLastAssistant =
              message.role === "assistant" &&
              index === unifiedMessages.length - 1;
            const streamingThisMessage = isLastAssistant && isGenerating;

            return (
              <MessageItem
                key={message.id}
                message={message}
                isStreaming={streamingThisMessage}
                onEditUserMessage={(msgId, nextText) =>
                  void handleEditAndResubmit(msgId, nextText)
                }
                onRegenerate={
                  message.role === "assistant" && !isGenerating
                    ? () => void handleRegenerate(message.id)
                    : undefined
                }
                onStop={streamingThisMessage ? handleStop : undefined}
              />
            );
          })}

          {status === "submitted" &&
          unifiedMessages[unifiedMessages.length - 1]?.role === "user" ? (
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="size-1.5 animate-pulse rounded-full bg-brand-accent" />
              <span>Connecting to Groq...</span>
            </div>
          ) : null}

          {imageModeNotice ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-border bg-surface-sidebar/80 px-4 py-3 text-xs text-muted-foreground"
            >
              <Info
                className="mt-0.5 size-4 shrink-0 text-brand-accent"
                aria-hidden="true"
              />
              <p className="leading-relaxed">{imageModeNotice}</p>
            </div>
          ) : null}

          {parsedError && parsedError.message.trim().length > 0 ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-foreground"
            >
              <span className="inline-flex items-center gap-2">
                <AlertCircle
                  className="size-4 shrink-0 text-destructive"
                  aria-hidden="true"
                />
                <span>{parsedError.message}</span>
              </span>
              {parsedError.retryable ? (
                <button
                  type="button"
                  onClick={() => void handleRegenerate()}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-surface-elevated px-2.5 text-xs font-medium hover:bg-accent"
                >
                  <RotateCcw className="size-3" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              ) : null}
            </div>
          ) : null}

          <div ref={scrollEndRef} />
        </div>
      </div>

      <div className="shrink-0 border-t border-border/50 bg-surface-main/95 px-4 pt-3 pb-4 sm:px-6">
        <div className="mx-auto w-full max-w-3xl">
          <PromptComposer
            scopeKey={thread.id}
            onSubmit={handleSubmitFollowUp}
            onStop={handleStop}
            isGenerating={isGenerating}
            variant="docked"
          />
        </div>
      </div>
    </div>
  );
}

export function ChatWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const threads = useWorkspaceStore((s) => s.threads);
  const activeThreadId = useWorkspaceStore((s) => s.activeThreadId);
  const viewingFixture = useWorkspaceStore((s) => s.viewingFixture);
  const setViewingFixture = useWorkspaceStore((s) => s.setViewingFixture);
  const startNewChat = useWorkspaceStore((s) => s.startNewChat);
  const beginConversation = useWorkspaceStore((s) => s.beginConversation);
  const imageMode = useWorkspaceStore((s) => s.imageMode);

  React.useEffect(() => {
    if (searchParams.get("fixture") === "active") {
      setViewingFixture(true);
    }
  }, [searchParams, setViewingFixture]);

  const activeThread = viewingFixture
    ? RICH_CONVERSATION_FIXTURE
    : threads.find((t) => t.id === activeThreadId) ?? null;

  const handleStartConversation = async (promptText: string) => {
    await beginConversation(promptText, imageMode);
  };

  if (!activeThread) {
    return <WelcomeScreen onSubmitPrompt={handleStartConversation} />;
  }

  if (viewingFixture) {
    return (
      <div className="flex h-full flex-col">
        <div className="border-b border-border bg-surface-elevated/80 px-4 py-2">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 text-foreground">
              <Sparkles
                className="size-3.5 text-brand-accent"
                aria-hidden="true"
              />
              <span>
                <strong>Sample UI Fixture</strong> — Read-only rendering audit
                (not live AI, not saved to history).
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                startNewChat();
                router.replace("/");
              }}
              className="rounded-md border border-border bg-surface-main px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent"
            >
              Exit fixture
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-4">
            {RICH_CONVERSATION_FIXTURE.messages.map((message) => (
              <MessageItem
                key={message.id}
                message={message}
                isFixture={true}
              />
            ))}
          </div>
        </div>

        <div className="shrink-0 border-t border-border/50 bg-surface-main/95 px-4 pt-3 pb-4 sm:px-6">
          <div className="mx-auto w-full max-w-3xl">
            <PromptComposer
              scopeKey="home"
              onSubmit={handleStartConversation}
              variant="docked"
            />
          </div>
        </div>
      </div>
    );
  }

  return <ActiveChatSession key={activeThread.id} thread={activeThread} />;
}
