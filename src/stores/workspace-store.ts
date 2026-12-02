"use client";

import { create } from "zustand";
import type { ProviderReadiness } from "@/lib/ai/config";
import { CHAT_MODEL_CATALOG } from "@/lib/ai/registry/models";
import { conversationRepository } from "@/lib/persistence/indexeddb-repository";
import {
  createStableId,
  deriveThreadTitle,
  updateMessageTextInThread,
} from "@/lib/persistence/thread-helpers";
import type { ConversationThread, UnifiedMessage } from "@/types/ai";

export type RightPanelMode = "details" | "image-settings";

export interface PendingSubmission {
  threadId: string;
  promptText: string;
  modelId: string;
  explicitImageMode: boolean;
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
      const [threads, drafts] = await Promise.all([
        conversationRepository.listThreads(),
        conversationRepository.listDrafts(),
      ]);
      set({
        threads,
        drafts,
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

    const initialMessages: UnifiedMessage[] = explicitImageMode
      ? [
          {
            id: createStableId("msg"),
            threadId,
            role: "user",
            parts: [{ kind: "text", text: trimmed }],
            status: "completed",
            createdAt: now,
          },
        ]
      : [];

    const thread: ConversationThread = {
      id: threadId,
      title: deriveThreadTitle(trimmed),
      pinned: false,
      createdAt: now,
      updatedAt: now,
      messages: initialMessages,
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
        pendingSubmission: explicitImageMode
          ? null
          : {
              threadId: thread.id,
              promptText: trimmed,
              modelId: selectedModelId,
              explicitImageMode: false,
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
