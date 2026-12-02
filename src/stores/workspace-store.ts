"use client";

import { create } from "zustand";
import type { ProviderReadiness } from "@/lib/ai/config";
import { CHAT_MODEL_CATALOG } from "@/lib/ai/registry/models";
import { conversationRepository } from "@/lib/persistence/indexeddb-repository";
import {
  appendUserMessageToThread,
  createConversationThread,
  updateMessageTextInThread,
} from "@/lib/persistence/thread-helpers";
import type { ConversationThread } from "@/types/ai";

export type RightPanelMode = "details" | "image-settings";

const SIDEBAR_COLLAPSED_STORAGE_KEY = "aista-sidebar-collapsed";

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
  submitUserMessage: (promptText: string) => Promise<ConversationThread | null>;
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
  configuredChatModel: CHAT_MODEL_CATALOG[0]?.id ?? "llama-3.3-70b-versatile",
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

  selectedModelId: CHAT_MODEL_CATALOG[0]?.id ?? "llama-3.3-70b-versatile",
  imageMode: false,
  drafts: {},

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
        state.selectedModelId || readiness.configuredChatModel,
    })),

  setActiveThreadId: (id) =>
    set({
      activeThreadId: id,
      viewingFixture: false,
      mobileSidebarOpen: false,
    }),

  setViewingFixture: (enabled) =>
    set({
      viewingFixture: enabled,
      activeThreadId: enabled ? null : get().activeThreadId,
      mobileSidebarOpen: false,
    }),

  startNewChat: () =>
    set({
      activeThreadId: null,
      viewingFixture: false,
      mobileSidebarOpen: false,
    }),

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

  submitUserMessage: async (promptText) => {
    const trimmed = promptText.trim();
    if (!trimmed) {
      return null;
    }

    const { activeThreadId, threads, selectedModelId } = get();
    const draftKey = activeThreadId ?? "home";
    let updatedThread: ConversationThread;

    if (activeThreadId) {
      const existing = threads.find((t) => t.id === activeThreadId);
      if (existing) {
        updatedThread = appendUserMessageToThread(existing, trimmed);
      } else {
        updatedThread = createConversationThread({
          initialPrompt: trimmed,
          preferredChatModelId: selectedModelId,
        }).thread;
      }
    } else {
      updatedThread = createConversationThread({
        initialPrompt: trimmed,
        preferredChatModelId: selectedModelId,
      }).thread;
    }

    const nextThreads = [
      updatedThread,
      ...threads.filter((t) => t.id !== updatedThread.id),
    ];

    set((state) => {
      const nextDrafts = { ...state.drafts };
      delete nextDrafts[draftKey];
      return {
        threads: nextThreads,
        activeThreadId: updatedThread.id,
        hydratedNowIso: updatedThread.updatedAt,
        viewingFixture: false,
        drafts: nextDrafts,
      };
    });

    try {
      await Promise.all([
        conversationRepository.saveThread(updatedThread),
        conversationRepository.deleteDraft(draftKey),
      ]);
    } catch {
      set({
        storageError:
          "Unable to persist this update to IndexedDB; changes remain active in memory.",
      });
    }

    return updatedThread;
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
