"use client";

import { create } from "zustand";
import type { ProviderReadiness } from "@/lib/ai/config";
import {
  CHAT_MODEL_CATALOG,
  IMAGE_MODEL_CATALOG,
} from "@/lib/ai/registry/models";
import { conversationRepository } from "@/lib/persistence/indexeddb-repository";
import { saveThreadImageFromBase64 } from "@/lib/persistence/thread-images";
import {
  createStableId,
  deriveThreadTitle,
  updateMessageTextInThread,
} from "@/lib/persistence/thread-helpers";
import { creationStorage } from "@/lib/storage/indexeddb-creations";
import type { CreationMetadataInput } from "@/lib/storage/types";
import type {
  ConversationThread,
  DailyImageLocalUsage,
  ImageAspectRatio,
  ImageCreationRecord,
  ImageModelHealthSummary,
  ImageStylePreset,
  UnifiedMessage,
} from "@/types/ai";

export type RightPanelMode = "details" | "image-settings";

export interface PendingSubmission {
  threadId: string;
  promptText: string;
  modelId: string;
  explicitImageMode: boolean;
  imageModelId?: string;
  imageStyle?: ImageStylePreset;
  imageAspectRatio?: ImageAspectRatio;
}

function sanitizeInterruptedThreads(
  threads: ConversationThread[]
): ConversationThread[] {
  return threads.map((thread) => {
    let changed = false;
    const nextMessages = thread.messages.map((message) => {
      const wasInFlight =
        message.status === "routing" ||
        message.status === "streaming" ||
        message.status === "generating_image";

      let partsChanged = false;
      const nextParts = message.parts.map((part) => {
        if (part.kind === "image" && part.status === "pending") {
          partsChanged = true;
          changed = true;
          return {
            ...part,
            status: "aborted" as const,
            statusMessage: undefined,
            errorMessage: "Generation stopped before completion.",
          };
        }
        return part;
      });

      if (!wasInFlight && !partsChanged) {
        return message;
      }
      changed = true;
      return {
        ...message,
        status: wasInFlight ? ("aborted" as const) : message.status,
        parts: partsChanged ? nextParts : message.parts,
      };
    });

    return changed ? { ...thread, messages: nextMessages } : thread;
  });
}

const SIDEBAR_COLLAPSED_STORAGE_KEY = "aista-sidebar-collapsed";

let activeStreamAbortHandler: (() => void) | null = null;

export function registerActiveStreamStopper(fn: (() => void) | null): void {
  activeStreamAbortHandler = fn;
}

interface WorkspaceState {
  initialized: boolean;
  isHydrating: boolean;
  hydratedNowIso: string | null;
  storageError: string | null;
  readiness: ProviderReadiness;

  threads: ConversationThread[];
  activeThreadId: string | null;
  viewingFixture: boolean;
  searchQuery: string;

  selectedModelId: string;
  selectedImageModelId: string;
  imageStyle: ImageStylePreset;
  imageAspectRatio: ImageAspectRatio;
  availableImageModels: ImageModelHealthSummary[];
  dailyImageLocalUsage: DailyImageLocalUsage | null;
  creations: ImageCreationRecord[];
  imageMode: boolean;
  drafts: Record<string, string>;
  pendingSubmission: PendingSubmission | null;

  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  rightPanelOpen: boolean;
  rightPanelMode: RightPanelMode;
  settingsOpen: boolean;
  helpOpen: boolean;

  hydrate: () => Promise<void>;
  setReadiness: (readiness: ProviderReadiness) => void;
  setActiveThreadId: (id: string | null) => void;
  setViewingFixture: (enabled: boolean) => void;
  startNewChat: () => void;
  setSearchQuery: (query: string) => void;
  setSelectedModelId: (modelId: string) => void;
  setSelectedImageModelId: (modelId: string) => void;
  setImageStyle: (style: ImageStylePreset) => void;
  setImageAspectRatio: (aspectRatio: ImageAspectRatio) => void;
  setImageHealthMetadata: (payload: {
    imageModels?: ImageModelHealthSummary[];
    dailyImageLocalUsage?: DailyImageLocalUsage | null;
  }) => void;
  setImageMode: (enabled: boolean) => void;
  toggleImageMode: () => void;

  setDraft: (scopeKey: string, text: string) => void;
  beginConversation: (
    promptText: string,
    explicitImageMode: boolean
  ) => Promise<ConversationThread | null>;
  consumePendingSubmission: (threadId: string) => PendingSubmission | null;
  syncThreadMessages: (
    threadId: string,
    messages: UnifiedMessage[]
  ) => Promise<void>;
  appendMessageToThread: (
    threadId: string,
    message: UnifiedMessage
  ) => Promise<void>;
  updateMessageInThread: (
    threadId: string,
    messageId: string,
    updater: (msg: UnifiedMessage) => UnifiedMessage
  ) => Promise<void>;
  saveInlineThreadImage: (options: {
    threadId: string;
    imageId: string;
    creationMetadata: CreationMetadataInput;
    base64Data: string;
  }) => Promise<{ threadUrl: string; creation: ImageCreationRecord } | null>;
  addCreationFromBase64: (
    metadata: CreationMetadataInput,
    base64Data: string
  ) => Promise<ImageCreationRecord | null>;
  deleteCreation: (creationId: string) => Promise<void>;
  clearAllCreations: () => Promise<void>;

  editUserMessage: (
    threadId: string,
    messageId: string,
    nextText: string
  ) => Promise<void>;
  renameThread: (threadId: string, title: string) => Promise<void>;
  deleteThread: (threadId: string) => Promise<void>;
  togglePinThread: (threadId: string) => Promise<void>;
  clearAllConversations: () => Promise<void>;

  toggleSidebarCollapsed: () => void;
  setMobileSidebarOpen: (open: boolean) => void;
  openRightPanel: (mode: RightPanelMode) => void;
  closeRightPanel: () => void;
  toggleRightPanel: (mode: RightPanelMode) => void;
  setSettingsOpen: (open: boolean) => void;
  setHelpOpen: (open: boolean) => void;
  dismissStorageError: () => void;
}

const DEFAULT_READINESS: ProviderReadiness = {
  groqChatConfigured: false,
  cloudflareImageConfigured: false,
  publicAiEnabled: false,
  configuredChatModel: CHAT_MODEL_CATALOG[0]?.id ?? "openai/gpt-oss-120b",
  configuredFastModel: CHAT_MODEL_CATALOG[1]?.id ?? "openai/gpt-oss-20b",
  configuredImageModel: "@cf/black-forest-labs/flux-1-schnell",
};

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  initialized: false,
  isHydrating: false,
  hydratedNowIso: null,
  storageError: null,
  readiness: DEFAULT_READINESS,

  threads: [],
  activeThreadId: null,
  viewingFixture: false,
  searchQuery: "",

  selectedModelId: CHAT_MODEL_CATALOG[0]?.id ?? "openai/gpt-oss-120b",
  selectedImageModelId:
    IMAGE_MODEL_CATALOG[0]?.id ?? "@cf/black-forest-labs/flux-1-schnell",
  imageStyle: "None",
  imageAspectRatio: "1:1",
  availableImageModels: [],
  dailyImageLocalUsage: null,
  creations: [],
  imageMode: false,
  drafts: {},
  pendingSubmission: null,

  sidebarCollapsed: false,
  mobileSidebarOpen: false,
  rightPanelOpen: false,
  rightPanelMode: "details",
  settingsOpen: false,
  helpOpen: false,

  hydrate: async () => {
    if (get().initialized || get().isHydrating) {
      return;
    }

    set({ isHydrating: true });

    let collapsed = false;
    try {
      if (typeof window !== "undefined") {
        collapsed =
          window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === "true";
      }
    } catch {
      collapsed = false;
    }

    try {
      const [rawThreads, drafts, creations] = await Promise.all([
        conversationRepository.listThreads(),
        conversationRepository.listDrafts(),
        creationStorage.listCreations(),
      ]);
      const threads = sanitizeInterruptedThreads(rawThreads);
      set({
        threads,
        drafts,
        creations,
        hydratedNowIso: new Date().toISOString(),
        sidebarCollapsed: collapsed,
        initialized: true,
        isHydrating: false,
        storageError: null,
      });
    } catch {
      set({
        threads: [],
        drafts: {},
        creations: [],
        hydratedNowIso: new Date().toISOString(),
        sidebarCollapsed: collapsed,
        initialized: true,
        isHydrating: false,
        storageError:
          "Local IndexedDB storage is unavailable; conversations will stay in memory for this session.",
      });
    }
  },

  setReadiness: (readiness) =>
    set((state) => ({
      readiness,
      selectedModelId:
        state.selectedModelId &&
        CHAT_MODEL_CATALOG.some((m) => m.id === state.selectedModelId)
          ? state.selectedModelId
          : readiness.configuredChatModel,
      selectedImageModelId:
        state.selectedImageModelId &&
        IMAGE_MODEL_CATALOG.some((m) => m.id === state.selectedImageModelId)
          ? state.selectedImageModelId
          : readiness.configuredImageModel,
    })),

  setActiveThreadId: (id) => {
    if (get().activeThreadId !== id && activeStreamAbortHandler) {
      activeStreamAbortHandler();
    }
    set({
      activeThreadId: id,
      viewingFixture: false,
      mobileSidebarOpen: false,
    });
  },

  setViewingFixture: (enabled) => {
    if (enabled && activeStreamAbortHandler) {
      activeStreamAbortHandler();
    }
    set({
      viewingFixture: enabled,
      activeThreadId: enabled ? null : get().activeThreadId,
      mobileSidebarOpen: false,
    });
  },

  startNewChat: () => {
    if (activeStreamAbortHandler) {
      activeStreamAbortHandler();
    }
    set({
      activeThreadId: null,
      viewingFixture: false,
      mobileSidebarOpen: false,
      pendingSubmission: null,
    });
  },

  setSearchQuery: (query) => set({ searchQuery: query }),

  setSelectedModelId: (modelId) => set({ selectedModelId: modelId }),

  setSelectedImageModelId: (modelId) => set({ selectedImageModelId: modelId }),

  setImageStyle: (style) => set({ imageStyle: style }),

  setImageAspectRatio: (aspectRatio) => set({ imageAspectRatio: aspectRatio }),

  setImageHealthMetadata: ({ imageModels, dailyImageLocalUsage }) =>
    set((state) => ({
      availableImageModels: imageModels ?? state.availableImageModels,
      dailyImageLocalUsage:
        dailyImageLocalUsage !== undefined
          ? dailyImageLocalUsage
          : state.dailyImageLocalUsage,
    })),

  setImageMode: (enabled) => set({ imageMode: enabled }),

  toggleImageMode: () => set((state) => ({ imageMode: !state.imageMode })),

  setDraft: (scopeKey, text) => {
    set((state) => {
      const nextDrafts = { ...state.drafts };
      if (!text) {
        delete nextDrafts[scopeKey];
      } else {
        nextDrafts[scopeKey] = text;
      }
      return { drafts: nextDrafts };
    });

    void conversationRepository.saveDraft(scopeKey, text).catch(() => {
      // Ignore transient draft persistence errors without blocking typing.
    });
  },

  beginConversation: async (promptText, explicitImageMode) => {
    const trimmed = promptText.trim();
    if (!trimmed) {
      return null;
    }

    const now = new Date().toISOString();
    const threadId = createStableId("thr");
    const selectedModelId = get().selectedModelId;
    const selectedImageModelId = get().selectedImageModelId;
    const imageStyle = get().imageStyle;
    const imageAspectRatio = get().imageAspectRatio;

    const thread: ConversationThread = {
      id: threadId,
      title: deriveThreadTitle(trimmed),
      pinned: false,
      createdAt: now,
      updatedAt: now,
      messages: [],
      preferredChatModelId: selectedModelId,
    };

    set((state) => {
      const nextDrafts = { ...state.drafts };
      delete nextDrafts.home;
      return {
        threads: [thread, ...state.threads],
        activeThreadId: thread.id,
        hydratedNowIso: now,
        viewingFixture: false,
        drafts: nextDrafts,
        pendingSubmission: {
          threadId: thread.id,
          promptText: trimmed,
          modelId: selectedModelId,
          explicitImageMode,
          imageModelId: selectedImageModelId,
          imageStyle,
          imageAspectRatio,
        },
      };
    });

    try {
      await Promise.all([
        conversationRepository.saveThread(thread),
        conversationRepository.deleteDraft("home"),
      ]);
    } catch {
      set({
        storageError:
          "Unable to persist this conversation to IndexedDB; it remains active in memory.",
      });
    }

    return thread;
  },

  consumePendingSubmission: (threadId) => {
    const current = get().pendingSubmission;
    if (!current || current.threadId !== threadId) {
      return null;
    }
    set({ pendingSubmission: null });
    return current;
  },

  syncThreadMessages: async (threadId, messages) => {
    const existing = get().threads.find((t) => t.id === threadId);
    if (!existing) {
      return;
    }

    const now = new Date().toISOString();
    const firstUserText =
      messages
        .find((m) => m.role === "user")
        ?.parts.find((p) => p.kind === "text")?.text ?? "";

    const updatedThread: ConversationThread = {
      ...existing,
      title:
        existing.title === "New conversation" && firstUserText
          ? deriveThreadTitle(firstUserText)
          : existing.title,
      updatedAt: now,
      preferredChatModelId: get().selectedModelId,
      messages,
    };

    set((state) => ({
      threads: [
        updatedThread,
        ...state.threads.filter((t) => t.id !== threadId),
      ],
      hydratedNowIso: now,
    }));

    try {
      await conversationRepository.saveThread(updatedThread);
    } catch {
      set({
        storageError:
          "Unable to save updated messages to IndexedDB; changes remain active in memory.",
      });
    }
  },

  appendMessageToThread: async (threadId, message) => {
    const existing = get().threads.find((t) => t.id === threadId);
    if (!existing) {
      return;
    }
    const now = new Date().toISOString();
    const firstUserText =
      message.role === "user"
        ? (message.parts.find((p) => p.kind === "text")?.text ?? "")
        : "";

    const updatedThread: ConversationThread = {
      ...existing,
      title:
        existing.title === "New conversation" && firstUserText
          ? deriveThreadTitle(firstUserText)
          : existing.title,
      updatedAt: now,
      messages: [...existing.messages, message],
    };

    set((state) => ({
      threads: [
        updatedThread,
        ...state.threads.filter((t) => t.id !== threadId),
      ],
      hydratedNowIso: now,
    }));

    try {
      await conversationRepository.saveThread(updatedThread);
    } catch {
      set({
        storageError:
          "Unable to save new message to IndexedDB; changes remain active in memory.",
      });
    }
  },

  updateMessageInThread: async (threadId, messageId, updater) => {
    const existing = get().threads.find((t) => t.id === threadId);
    if (!existing) {
      return;
    }

    const now = new Date().toISOString();
    const updatedThread: ConversationThread = {
      ...existing,
      updatedAt: now,
      messages: existing.messages.map((msg) =>
        msg.id === messageId ? updater(msg) : msg
      ),
    };

    set((state) => ({
      threads: [
        updatedThread,
        ...state.threads.filter((t) => t.id !== threadId),
      ],
      hydratedNowIso: now,
    }));

    try {
      await conversationRepository.saveThread(updatedThread);
    } catch {
      set({
        storageError:
          "Unable to update message in IndexedDB; changes remain active in memory.",
      });
    }
  },

  saveInlineThreadImage: async ({
    threadId,
    imageId,
    creationMetadata,
    base64Data,
  }) => {
    try {
      const [{ url }, creation] = await Promise.all([
        saveThreadImageFromBase64({
          imageId,
          threadId,
          mimeType: creationMetadata.mimeType,
          base64Data,
          createdAt: creationMetadata.createdAt,
        }),
        creationStorage.saveCreationFromBase64(creationMetadata, base64Data),
      ]);

      set((state) => ({
        creations: [
          creation,
          ...state.creations.filter((item) => item.id !== creation.id),
        ],
      }));

      return { threadUrl: url, creation };
    } catch (error) {
      set({
        storageError:
          error instanceof Error && error.message
            ? error.message
            : "Unable to persist generated image to local IndexedDB storage.",
      });
      return null;
    }
  },

  addCreationFromBase64: async (metadata, base64Data) => {
    try {
      const creation = await creationStorage.saveCreationFromBase64(
        metadata,
        base64Data
      );
      set((state) => ({
        creations: [
          creation,
          ...state.creations.filter((item) => item.id !== creation.id),
        ],
      }));
      return creation;
    } catch (error) {
      set({
        storageError:
          error instanceof Error && error.message
            ? error.message
            : "Unable to persist creation to local IndexedDB storage.",
      });
      return null;
    }
  },

  deleteCreation: async (creationId) => {
    set((state) => ({
      creations: state.creations.filter((item) => item.id !== creationId),
    }));

    try {
      await creationStorage.deleteCreation(creationId);
    } catch {
      set({
        storageError: "Unable to delete creation from IndexedDB.",
      });
    }
  },

  clearAllCreations: async () => {
    set({ creations: [] });
    try {
      await creationStorage.clearAllCreations();
    } catch {
      set({
        storageError: "Unable to clear My Creations from IndexedDB.",
      });
    }
  },

  editUserMessage: async (threadId, messageId, nextText) => {
    const trimmed = nextText.trim();
    if (!trimmed) {
      return;
    }

    const target = get().threads.find((t) => t.id === threadId);
    if (!target) {
      return;
    }

    const updated = updateMessageTextInThread(target, messageId, trimmed);
    set((state) => ({
      threads: [updated, ...state.threads.filter((t) => t.id !== threadId)],
    }));

    try {
      await conversationRepository.saveThread(updated);
    } catch {
      set({
        storageError: "Unable to save edited message to IndexedDB.",
      });
    }
  },

  renameThread: async (threadId, title) => {
    const clean = title.trim();
    if (!clean) {
      return;
    }
    const now = new Date().toISOString();
    set((state) => ({
      threads: state.threads.map((t) =>
        t.id === threadId ? { ...t, title: clean, updatedAt: now } : t
      ),
    }));

    try {
      await conversationRepository.renameThread(threadId, clean);
    } catch {
      set({ storageError: "Unable to rename conversation in IndexedDB." });
    }
  },

  deleteThread: async (threadId) => {
    set((state) => {
      const nextDrafts = { ...state.drafts };
      delete nextDrafts[threadId];
      return {
        threads: state.threads.filter((t) => t.id !== threadId),
        activeThreadId:
          state.activeThreadId === threadId ? null : state.activeThreadId,
        drafts: nextDrafts,
      };
    });

    try {
      await Promise.all([
        conversationRepository.deleteThread(threadId),
        conversationRepository.deleteDraft(threadId),
      ]);
    } catch {
      set({ storageError: "Unable to delete conversation from IndexedDB." });
    }
  },

  togglePinThread: async (threadId) => {
    const target = get().threads.find((t) => t.id === threadId);
    if (!target) {
      return;
    }
    const nextPinned = !target.pinned;

    set((state) => ({
      threads: state.threads.map((t) =>
        t.id === threadId ? { ...t, pinned: nextPinned } : t
      ),
    }));

    try {
      await conversationRepository.togglePinThread(threadId, nextPinned);
    } catch {
      set({ storageError: "Unable to update pinned status in IndexedDB." });
    }
  },

  clearAllConversations: async () => {
    set({
      threads: [],
      activeThreadId: null,
      viewingFixture: false,
      drafts: {},
      pendingSubmission: null,
    });
    try {
      await conversationRepository.clearAllThreads();
    } catch {
      set({ storageError: "Unable to clear IndexedDB conversations." });
    }
  },

  toggleSidebarCollapsed: () => {
    const next = !get().sidebarCollapsed;
    set({ sidebarCollapsed: next });
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
      }
    } catch {
      // Ignore storage failures.
    }
  },

  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),

  openRightPanel: (mode) =>
    set({ rightPanelOpen: true, rightPanelMode: mode }),

  closeRightPanel: () => set({ rightPanelOpen: false }),

  toggleRightPanel: (mode) =>
    set((state) => {
      if (state.rightPanelOpen && state.rightPanelMode === mode) {
        return { rightPanelOpen: false };
      }
      return { rightPanelOpen: true, rightPanelMode: mode };
    }),

  setSettingsOpen: (open) => set({ settingsOpen: open }),

  setHelpOpen: (open) => set({ helpOpen: open }),

  dismissStorageError: () => set({ storageError: null }),
}));
