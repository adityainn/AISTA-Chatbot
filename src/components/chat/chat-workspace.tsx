"use client";

import * as React from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowDown, RotateCcw, Sparkles } from "lucide-react";
import { MessageItem } from "@/components/chat/message-item";
import { PromptComposer } from "@/components/chat/prompt-composer";
import { WelcomeScreen } from "@/components/chat/welcome-screen";
import {
  buildCompactRecentMessages,
  classifyIntentRequest,
  generateImageRequest,
} from "@/lib/ai/multimodal-client";
import { applyImageStylePreset } from "@/lib/ai/registry/models";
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
import type {
  ConversationThread,
  ImageAspectRatio,
  ImagePart,
  ImageStylePreset,
  UnifiedMessage,
  UsageMetadata,
} from "@/types/ai";

function hasAssistantVisibleContent(message: UIMessage): boolean {
  return message.parts.some(
    (part) =>
      (part.type === "text" || part.type === "reasoning") &&
      typeof part.text === "string" &&
      part.text.trim().length > 0
  );
}

function ActiveChatSession({ thread }: { thread: ConversationThread }) {
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  const scrollEndRef = React.useRef<HTMLDivElement>(null);
  const isNearBottomRef = React.useRef(true);
  const submittingLockRef = React.useRef(false);
  const [showJumpToBottom, setShowJumpToBottom] = React.useState(false);

  const selectedModelId = useWorkspaceStore((s) => s.selectedModelId);
  const selectedImageModelId = useWorkspaceStore((s) => s.selectedImageModelId);
  const imageStyle = useWorkspaceStore((s) => s.imageStyle);
  const imageAspectRatio = useWorkspaceStore((s) => s.imageAspectRatio);
  const imageMode = useWorkspaceStore((s) => s.imageMode);
  const setDraft = useWorkspaceStore((s) => s.setDraft);
  const consumePendingSubmission = useWorkspaceStore(
    (s) => s.consumePendingSubmission
  );
  const syncThreadMessages = useWorkspaceStore((s) => s.syncThreadMessages);
  const saveInlineThreadImage = useWorkspaceStore(
    (s) => s.saveInlineThreadImage
  );
  const setImageHealthMetadata = useWorkspaceStore(
    (s) => s.setImageHealthMetadata
  );

  const [isRoutingIntent, setIsRoutingIntent] = React.useState(false);
  const [activeImageMessageId, setActiveImageMessageId] = React.useState<
    string | null
  >(null);

  const [stoppedIds, setStoppedIds] = React.useState<string[]>([]);
  const [clientTelemetryById, setClientTelemetryById] = React.useState<
    Record<string, Partial<UsageMetadata>>
  >({});

  const requestInitiatedAtRef = React.useRef<number | null>(null);
  const firstTokenCapturedForMsgRef = React.useRef<Set<string>>(new Set());
  const latestUnifiedRef = React.useRef<UnifiedMessage[]>(thread.messages);
  const latestStatusRef = React.useRef<string>("ready");
  const intentAbortRef = React.useRef<AbortController | null>(null);
  const imageAbortRef = React.useRef<AbortController | null>(null);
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

  const applyThreadSnapshot = React.useCallback(
    async (nextMessages: UnifiedMessage[], syncAiSdk = true) => {
      latestUnifiedRef.current = nextMessages;
      if (syncAiSdk) {
        setMessages(toAiSdkUiMessages(nextMessages));
      }
      await syncThreadMessages(thread.id, nextMessages);
    },
    [setMessages, syncThreadMessages, thread.id]
  );

  const executeInlineImageGeneration = React.useCallback(
    async (options: {
      userPromptText: string;
      effectiveSourcePrompt: string;
      modelId?: string;
      style?: ImageStylePreset;
      aspectRatio?: ImageAspectRatio;
      routingDurationMs?: number;
      targetMessageId?: string;
      skipUserMessage?: boolean;
    }) => {
      const resolvedModelId = options.modelId ?? selectedImageModelId;
      const resolvedStyle = options.style ?? imageStyle;
      const resolvedAspectRatio = options.aspectRatio ?? imageAspectRatio;
      const now = new Date().toISOString();
      const nextImageId = createStableId("img");
      const assistantMsgId = options.targetMessageId ?? createStableId("msg");

      const currentStoreMessages =
        useWorkspaceStore
          .getState()
          .threads.find((t) => t.id === thread.id)?.messages ??
        latestUnifiedRef.current;

      const pendingImagePart: ImagePart = {
        kind: "image",
        imageId: nextImageId,
        prompt: options.effectiveSourcePrompt,
        effectivePrompt: applyImageStylePreset(
          options.effectiveSourcePrompt,
          resolvedStyle
        ),
        style: resolvedStyle,
        status: "pending",
        statusMessage: "Preparing your image...",
        modelId: resolvedModelId,
        aspectRatio: resolvedAspectRatio,
        createdAt: now,
      };

      let pendingSnapshot: UnifiedMessage[];
      if (options.targetMessageId) {
        pendingSnapshot = currentStoreMessages.map((msg) => {
          if (msg.id !== options.targetMessageId) {
            return msg;
          }
          return {
            ...msg,
            status: "generating_image",
            error: undefined,
            updatedAt: now,
            parts: [pendingImagePart],
          };
        });
      } else {
        const additions: UnifiedMessage[] = [];
        if (!options.skipUserMessage) {
          additions.push({
            id: createStableId("msg"),
            threadId: thread.id,
            role: "user",
            parts: [{ kind: "text", text: options.userPromptText }],
            status: "completed",
            createdAt: now,
          });
        }
        additions.push({
          id: assistantMsgId,
          threadId: thread.id,
          role: "assistant",
          parts: [pendingImagePart],
          status: "generating_image",
          createdAt: now,
        });
        pendingSnapshot = [...currentStoreMessages, ...additions];
      }

      const abortController = new AbortController();
      imageAbortRef.current = abortController;
      setActiveImageMessageId(assistantMsgId);
      await applyThreadSnapshot(pendingSnapshot);

      let settled = false;
      const stageTimer = window.setTimeout(() => {
        if (settled || abortController.signal.aborted) {
          return;
        }
        const latestMsgs =
          useWorkspaceStore
            .getState()
            .threads.find((t) => t.id === thread.id)?.messages ??
          latestUnifiedRef.current;

        const updatedProgress = latestMsgs.map((msg) => {
          if (msg.id !== assistantMsgId) {
            return msg;
          }
          return {
            ...msg,
            parts: msg.parts.map((part) =>
              part.kind === "image" &&
              part.imageId === nextImageId &&
              part.status === "pending"
                ? { ...part, statusMessage: "Generating your image..." }
                : part
            ),
          };
        });
        void applyThreadSnapshot(updatedProgress, false);
      }, 320);

      try {
        const result = await generateImageRequest({
          prompt: options.effectiveSourcePrompt,
          modelId: resolvedModelId,
          style: resolvedStyle,
          aspectRatio: resolvedAspectRatio,
          signal: abortController.signal,
        });

        settled = true;
        window.clearTimeout(stageTimer);

        if (result.dailyImageLocalUsage) {
          setImageHealthMetadata({
            dailyImageLocalUsage: result.dailyImageLocalUsage,
          });
        }

        const creationId = createStableId("cre");
        const saved = await saveInlineThreadImage({
          threadId: thread.id,
          imageId: nextImageId,
          creationMetadata: {
            id: creationId,
            threadId: thread.id,
            prompt: result.originalPrompt,
            effectivePrompt: result.effectivePrompt,
            style: result.style,
            aspectRatio: result.aspectRatio,
            width: result.width,
            height: result.height,
            steps: result.steps,
            seed: result.seed,
            modelId: result.modelId,
            providerId: result.providerId,
            mimeType: result.mimeType,
            durationMs: result.durationMs,
            estimatedNeurons: result.estimatedNeurons,
            createdAt: result.createdAt,
          },
          base64Data: result.base64Data,
        });

        const latestMsgs =
          useWorkspaceStore
            .getState()
            .threads.find((t) => t.id === thread.id)?.messages ??
          latestUnifiedRef.current;

        const completedPart: ImagePart = {
          kind: "image",
          imageId: nextImageId,
          creationId: saved ? creationId : undefined,
          prompt: result.originalPrompt,
          effectivePrompt: result.effectivePrompt,
          style: result.style,
          status: "ready",
          url: saved?.threadUrl ?? result.dataUrl,
          mimeType: result.mimeType,
          width: result.width,
          height: result.height,
          aspectRatio: result.aspectRatio,
          steps: result.steps,
          seed: result.seed,
          modelId: result.modelId,
          providerId: result.providerId,
          durationMs: result.durationMs,
          estimatedNeurons: result.estimatedNeurons,
          savedToCreations: Boolean(saved),
          createdAt: result.createdAt,
        };

        const completedSnapshot = latestMsgs.map((msg) =>
          msg.id === assistantMsgId
            ? {
                ...msg,
                status: "completed" as const,
                updatedAt: new Date().toISOString(),
                parts: [completedPart],
                usage: {
                  providerId: result.providerId,
                  modelId: result.modelId,
                  routingDurationMs: options.routingDurationMs,
                  totalDurationMs: result.durationMs,
                  estimatedNeurons: result.estimatedNeurons,
                  finishReason: "completed",
                  measured: true,
                },
              }
            : msg
        );

        await applyThreadSnapshot(completedSnapshot);
      } catch (err) {
        settled = true;
        window.clearTimeout(stageTimer);

        const isAborted =
          abortController.signal.aborted ||
          (err instanceof Error && err.name === "AbortError");
        const errorMessage = isAborted
          ? "Image generation was cancelled before completion."
          : err instanceof Error
            ? err.message
            : "Image generation failed.";
        const errorCode =
          err && typeof err === "object" && "code" in err
            ? String((err as { code: unknown }).code)
            : "PROVIDER_UNAVAILABLE";
        const retryable =
          err && typeof err === "object" && "retryable" in err
            ? Boolean((err as { retryable: unknown }).retryable)
            : true;

        const latestMsgs =
          useWorkspaceStore
            .getState()
            .threads.find((t) => t.id === thread.id)?.messages ??
          latestUnifiedRef.current;

        const failedSnapshot = latestMsgs.map((msg) =>
          msg.id === assistantMsgId
            ? {
                ...msg,
                status: isAborted ? ("aborted" as const) : ("error" as const),
                updatedAt: new Date().toISOString(),
                parts: [
                  {
                    ...pendingImagePart,
                    status: isAborted
                      ? ("aborted" as const)
                      : ("error" as const),
                    statusMessage: undefined,
                    errorMessage,
                  },
                ],
                ...(isAborted
                  ? {}
                  : {
                      error: {
                        code: errorCode,
                        message: errorMessage,
                        retryable,
                      },
                    }),
              }
            : msg
        );

        await applyThreadSnapshot(failedSnapshot);
      } finally {
        window.clearTimeout(stageTimer);
        if (imageAbortRef.current === abortController) {
          imageAbortRef.current = null;
        }
        setActiveImageMessageId((current) =>
          current === assistantMsgId ? null : current
        );
      }
    },
    [
      applyThreadSnapshot,
      imageAspectRatio,
      imageStyle,
      saveInlineThreadImage,
      selectedImageModelId,
      thread.id,
      setImageHealthMetadata,
    ]
  );

  const dispatchMultimodalPrompt = React.useCallback(
    async (options: {
      promptText: string;
      explicitImageMode: boolean;
      modelId?: string;
      imageModelId?: string;
      imageStyle?: ImageStylePreset;
      imageAspectRatio?: ImageAspectRatio;
    }) => {
      const trimmed = options.promptText.trim();
      if (!trimmed) {
        return;
      }

      clearError();

      if (options.explicitImageMode) {
        await executeInlineImageGeneration({
          userPromptText: trimmed,
          effectiveSourcePrompt: trimmed,
          modelId: options.imageModelId ?? selectedImageModelId,
          style: options.imageStyle ?? imageStyle,
          aspectRatio: options.imageAspectRatio ?? imageAspectRatio,
        });
        return;
      }

      const routerController = new AbortController();
      intentAbortRef.current = routerController;
      setIsRoutingIntent(true);

      try {
        const recentMessages = buildCompactRecentMessages(
          latestUnifiedRef.current
        );
        const decision = await classifyIntentRequest({
          prompt: trimmed,
          explicitImageMode: false,
          recentMessages,
          signal: routerController.signal,
        });

        setIsRoutingIntent(false);
        if (intentAbortRef.current === routerController) {
          intentAbortRef.current = null;
        }

        if (decision.route === "image_generation") {
          await executeInlineImageGeneration({
            userPromptText: trimmed,
            effectiveSourcePrompt: decision.refinedImagePrompt ?? trimmed,
            modelId: options.imageModelId ?? selectedImageModelId,
            style: options.imageStyle ?? imageStyle,
            aspectRatio: options.imageAspectRatio ?? imageAspectRatio,
            routingDurationMs: decision.routingDurationMs,
          });
          return;
        }

        if (decision.route === "clarify") {
          const now = new Date().toISOString();
          const currentStoreMessages =
            useWorkspaceStore
              .getState()
              .threads.find((t) => t.id === thread.id)?.messages ??
            latestUnifiedRef.current;

          const questionText =
            decision.clarificationQuestion ??
            "Would you like me to generate an image for that or answer in text?";

          const nextSnapshot: UnifiedMessage[] = [
            ...currentStoreMessages,
            {
              id: createStableId("msg"),
              threadId: thread.id,
              role: "user",
              parts: [{ kind: "text", text: trimmed }],
              status: "completed",
              createdAt: now,
            },
            {
              id: createStableId("msg"),
              threadId: thread.id,
              role: "assistant",
              parts: [
                { kind: "text", text: questionText },
                {
                  kind: "clarification",
                  clarificationId: createStableId("clr"),
                  originalPrompt: trimmed,
                  question: questionText,
                  suggestedImagePrompt: decision.refinedImagePrompt ?? trimmed,
                },
              ],
              status: "completed",
              createdAt: now,
              usage: {
                routingDurationMs: decision.routingDurationMs,
                measured: true,
              },
            },
          ];

          await applyThreadSnapshot(nextSnapshot);
          return;
        }
      } catch (err) {
        setIsRoutingIntent(false);
        if (intentAbortRef.current === routerController) {
          intentAbortRef.current = null;
        }
        if (
          routerController.signal.aborted ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          return;
        }
        // On non-abort intent routing failures, let Groq /api/chat handle authorization/provider errors consistently.
      }

      requestInitiatedAtRef.current = window.performance.now();
      await sendMessage(
        { text: trimmed },
        {
          body: {
            modelId: options.modelId ?? selectedModelId,
            explicitImageMode: false,
          },
        }
      );
    },
    [
      applyThreadSnapshot,
      clearError,
      executeInlineImageGeneration,
      imageAspectRatio,
      imageStyle,
      selectedImageModelId,
      selectedModelId,
      sendMessage,
      thread.id,
    ]
  );

  // Consume initial pending prompt created from WelcomeScreen exactly once
  // (deferred by a macrotask so React StrictMode double-mounts do not double-send).
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      const pending = consumePendingSubmission(thread.id);
      if (!pending) {
        return;
      }
      void dispatchMultimodalPrompt({
        promptText: pending.promptText,
        explicitImageMode: pending.explicitImageMode,
        modelId: pending.modelId,
        imageModelId: pending.imageModelId,
        imageStyle: pending.imageStyle,
        imageAspectRatio: pending.imageAspectRatio,
      });
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [thread.id, consumePendingSubmission, dispatchMultimodalPrompt]);

  // Register explicit conversation-switch stopper (avoids aborting on StrictMode remount).
  React.useEffect(() => {
    registerActiveStreamStopper(() => {
      if (intentAbortRef.current) {
        intentAbortRef.current.abort();
        intentAbortRef.current = null;
        setIsRoutingIntent(false);
      }
      if (imageAbortRef.current) {
        imageAbortRef.current.abort();
      }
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

  const handleMessageListScroll = React.useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) {
      return;
    }
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= 96;
    isNearBottomRef.current = nearBottom;
    setShowJumpToBottom(distanceFromBottom > 180);
  }, []);

  const scrollToLatest = React.useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      isNearBottomRef.current = true;
      setShowJumpToBottom(false);
      scrollEndRef.current?.scrollIntoView({ behavior });
    },
    []
  );

  React.useEffect(() => {
    if (!isNearBottomRef.current) {
      return;
    }
    scrollEndRef.current?.scrollIntoView({
      behavior: status === "streaming" ? "auto" : "smooth",
    });
  }, [unifiedMessages, status]);

  const isGenerating =
    isRoutingIntent ||
    activeImageMessageId !== null ||
    status === "submitted" ||
    status === "streaming";
  const parsedError = parseSanitizedStreamError(error);

  const handleSubmitFollowUp = React.useCallback(
    async (promptText: string) => {
      if (isGenerating || submittingLockRef.current) {
        return;
      }
      const trimmed = promptText.trim();
      if (!trimmed) {
        return;
      }

      submittingLockRef.current = true;
      isNearBottomRef.current = true;
      setShowJumpToBottom(false);
      setDraft(thread.id, "");
      try {
        await dispatchMultimodalPrompt({
          promptText: trimmed,
          explicitImageMode: imageMode,
          modelId: selectedModelId,
          imageModelId: selectedImageModelId,
          imageStyle,
          imageAspectRatio,
        });
      } finally {
        submittingLockRef.current = false;
      }
    },
    [
      isGenerating,
      setDraft,
      thread.id,
      dispatchMultimodalPrompt,
      imageMode,
      selectedModelId,
      selectedImageModelId,
      imageStyle,
      imageAspectRatio,
    ]
  );

  const handleStop = React.useCallback(() => {
    if (intentAbortRef.current) {
      intentAbortRef.current.abort();
      intentAbortRef.current = null;
      setIsRoutingIntent(false);
    }
    if (imageAbortRef.current) {
      imageAbortRef.current.abort();
      return;
    }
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

  const handleRegenerateImage = React.useCallback(
    async (messageId: string, part: ImagePart) => {
      if (isGenerating) {
        return;
      }
      await executeInlineImageGeneration({
        userPromptText: part.prompt,
        effectiveSourcePrompt: part.prompt,
        modelId: part.modelId ?? selectedImageModelId,
        style: part.style ?? imageStyle,
        aspectRatio: part.aspectRatio ?? imageAspectRatio,
        targetMessageId: messageId,
      });
    },
    [
      executeInlineImageGeneration,
      imageAspectRatio,
      imageStyle,
      isGenerating,
      selectedImageModelId,
    ]
  );

  const handleResolveClarification = React.useCallback(
    async (options: {
      messageId: string;
      clarificationId: string;
      choice: "chat" | "image";
      originalPrompt: string;
      suggestedImagePrompt?: string;
    }) => {
      if (isGenerating) {
        return;
      }

      const currentStoreMessages =
        useWorkspaceStore
          .getState()
          .threads.find((t) => t.id === thread.id)?.messages ??
        latestUnifiedRef.current;

      const updatedSnapshot = currentStoreMessages.map((msg) => {
        if (msg.id !== options.messageId) {
          return msg;
        }
        return {
          ...msg,
          parts: msg.parts.map((part) =>
            part.kind === "clarification" &&
            part.clarificationId === options.clarificationId
              ? { ...part, resolvedChoice: options.choice }
              : part
          ),
        };
      });

      await applyThreadSnapshot(updatedSnapshot);

      if (options.choice === "image") {
        await executeInlineImageGeneration({
          userPromptText: options.originalPrompt,
          effectiveSourcePrompt:
            options.suggestedImagePrompt ?? options.originalPrompt,
          skipUserMessage: true,
        });
      } else {
        requestInitiatedAtRef.current = window.performance.now();
        await sendMessage(
          { text: options.originalPrompt },
          {
            body: {
              modelId: selectedModelId,
              explicitImageMode: false,
            },
          }
        );
      }
    },
    [
      applyThreadSnapshot,
      executeInlineImageGeneration,
      isGenerating,
      selectedModelId,
      sendMessage,
      thread.id,
    ]
  );

  const handleEditAndResubmit = React.useCallback(
    async (messageId: string, nextText: string) => {
      if (isGenerating || !nextText.trim()) {
        return;
      }
      const snapshot = latestUnifiedRef.current;
      const idx = snapshot.findIndex((m) => m.id === messageId);
      if (idx < 0) {
        return;
      }

      const preceding = snapshot.slice(0, idx);
      await applyThreadSnapshot(preceding);
      await dispatchMultimodalPrompt({
        promptText: nextText.trim(),
        explicitImageMode: imageMode,
        modelId: selectedModelId,
        imageModelId: selectedImageModelId,
        imageStyle,
        imageAspectRatio,
      });
    },
    [
      isGenerating,
      applyThreadSnapshot,
      dispatchMultimodalPrompt,
      imageMode,
      selectedModelId,
      selectedImageModelId,
      imageStyle,
      imageAspectRatio,
    ]
  );

  return (
    <div className="relative flex h-full flex-col">
      <h1 className="sr-only">{thread.title}</h1>
      <div
        ref={scrollContainerRef}
        onScroll={handleMessageListScroll}
        data-testid="chat-scroll-container"
        aria-label="Conversation messages"
        className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6"
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-4">
          {unifiedMessages.map((message, index) => {
            const isLastAssistant =
              message.role === "assistant" &&
              index === unifiedMessages.length - 1;
            const streamingThisMessage =
              isLastAssistant &&
              (status === "submitted" ||
                status === "streaming" ||
                activeImageMessageId === message.id);

            return (
              <MessageItem
                key={message.id}
                message={message}
                isStreaming={streamingThisMessage}
                onEditUserMessage={handleEditAndResubmit}
                onRegenerateMessage={
                  message.role === "assistant" && !isGenerating
                    ? handleRegenerate
                    : undefined
                }
                onRegenerateImage={
                  message.role === "assistant" && !isGenerating
                    ? handleRegenerateImage
                    : undefined
                }
                onRetryImage={
                  message.role === "assistant" && !isGenerating
                    ? handleRegenerateImage
                    : undefined
                }
                onResolveClarification={handleResolveClarification}
                onStop={streamingThisMessage ? handleStop : undefined}
              />
            );
          })}

          {isRoutingIntent ? (
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="size-1.5 animate-pulse rounded-full bg-brand-accent" />
              <span>Understanding your request...</span>
            </div>
          ) : status === "submitted" &&
            unifiedMessages[unifiedMessages.length - 1]?.role === "user" ? (
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="size-1.5 animate-pulse rounded-full bg-brand-accent" />
              <span>Connecting to Groq...</span>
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

      <div className="relative shrink-0 border-t border-border/50 bg-surface-main/95 px-4 pt-3 pb-4 sm:px-6">
        {showJumpToBottom ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-full mb-3 z-20 flex justify-center">
            <button
              type="button"
              onClick={() => scrollToLatest("smooth")}
              aria-label="Jump to latest message"
              className="pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-surface-elevated/95 px-3 text-xs font-medium text-foreground shadow-md transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
            >
              <ArrowDown
                className="size-3.5 text-brand-accent"
                aria-hidden="true"
              />
              <span>Jump to latest</span>
            </button>
          </div>
        ) : null}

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
