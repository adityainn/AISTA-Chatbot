"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  Menu,
  PanelRight,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AistaLogo } from "@/components/brand/aista-logo";
import { AppSidebar } from "@/components/shell/app-sidebar";
import { HelpModal } from "@/components/shell/help-modal";
import { RightPanel } from "@/components/shell/right-panel";
import { SettingsModal } from "@/components/shell/settings-modal";
import type { ProviderReadiness } from "@/lib/ai/config";
import { RICH_CONVERSATION_FIXTURE } from "@/lib/persistence/fixtures";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";

interface WorkspaceShellProps {
  readiness: ProviderReadiness;
  children: React.ReactNode;
}

export function WorkspaceShell({ readiness, children }: WorkspaceShellProps) {
  const pathname = usePathname();
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const hydrate = useWorkspaceStore((s) => s.hydrate);
  const setReadiness = useWorkspaceStore((s) => s.setReadiness);
  const setImageHealthMetadata = useWorkspaceStore(
    (s) => s.setImageHealthMetadata
  );
  const threads = useWorkspaceStore((s) => s.threads);
  const activeThreadId = useWorkspaceStore((s) => s.activeThreadId);
  const viewingFixture = useWorkspaceStore((s) => s.viewingFixture);
  const setMobileSidebarOpen = useWorkspaceStore((s) => s.setMobileSidebarOpen);
  const toggleSidebarCollapsed = useWorkspaceStore(
    (s) => s.toggleSidebarCollapsed
  );
  const rightPanelOpen = useWorkspaceStore((s) => s.rightPanelOpen);
  const toggleRightPanel = useWorkspaceStore((s) => s.toggleRightPanel);
  const storageError = useWorkspaceStore((s) => s.storageError);
  const dismissStorageError = useWorkspaceStore((s) => s.dismissStorageError);

  React.useEffect(() => {
    setReadiness(readiness);
    void hydrate();

    let cancelled = false;
    fetch("/api/health/models", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data || typeof data !== "object") {
          return;
        }
        setReadiness({
          ...readiness,
          groqChatConfigured: Boolean(data.chatConfigured),
          cloudflareImageConfigured: Boolean(data.imageConfigured),
          publicAiEnabled: Boolean(data.publicAiEnabled),
          configuredChatModel:
            typeof data.defaultChatModelId === "string"
              ? data.defaultChatModelId
              : readiness.configuredChatModel,
          configuredImageModel:
            typeof data.defaultImageModelId === "string"
              ? data.defaultImageModelId
              : readiness.configuredImageModel,
        });
        setImageHealthMetadata({
          imageModels: Array.isArray(data.imageModels)
            ? data.imageModels
            : undefined,
          dailyImageLocalUsage:
            data.limitsPolicy?.dailyImageLocalUsage ?? null,
        });
      })
      .catch(() => {
        // Keep server-injected readiness fallback if health endpoint is unreachable.
      });

    return () => {
      cancelled = true;
    };
  }, [readiness, setReadiness, setImageHealthMetadata, hydrate]);

  React.useEffect(() => {
    const handleShortcuts = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "b") {
        event.preventDefault();
        toggleSidebarCollapsed();
      } else if (key === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleShortcuts);
    return () => window.removeEventListener("keydown", handleShortcuts);
  }, [toggleSidebarCollapsed]);

  const activeThread = viewingFixture
    ? RICH_CONVERSATION_FIXTURE
    : threads.find((t) => t.id === activeThreadId) ?? null;

  const isImageRoute = pathname === "/images" || pathname === "/creations";

  const headerLabel = (() => {
    if (pathname === "/images") return "AI Images";
    if (pathname === "/explore") return "Explore";
    if (pathname === "/creations") return "My Creations";
    if (pathname === "/library") return "Library";
    if (activeThread) return activeThread.title;
    return "AISTA";
  })();

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-surface-main text-foreground">
      <AppSidebar searchInputRef={searchInputRef} />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Minimalist Top Bar */}
        <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-surface-main/90 px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring md:hidden"
            >
              <Menu className="size-4" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2 md:hidden">
              <AistaLogo size={20} showWordmark={false} />
            </div>

            <span className="truncate text-sm font-medium text-foreground">
              {headerLabel}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {viewingFixture ? (
              <span className="hidden rounded-full border border-border bg-surface-elevated px-2.5 py-0.5 text-[11px] font-medium text-brand-accent sm:inline-flex">
                UI Sample Fixture
              </span>
            ) : null}

            <button
              type="button"
              onClick={() =>
                toggleRightPanel(isImageRoute ? "image-settings" : "details")
              }
              aria-label="Toggle contextual panel"
              aria-expanded={rightPanelOpen}
              title={
                isImageRoute
                  ? "Image engine specifications"
                  : "Conversation details"
              }
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                rightPanelOpen
                  ? "border-border bg-surface-elevated text-foreground"
                  : "border-transparent text-muted-foreground hover:border-border hover:bg-accent hover:text-foreground"
              )}
            >
              {isImageRoute ? (
                <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              ) : (
                <PanelRight className="size-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {isImageRoute ? "Specs" : "Details"}
              </span>
            </button>
          </div>
        </header>

        {storageError ? (
          <div
            role="status"
            className="flex items-center justify-between gap-3 border-b border-border bg-surface-elevated px-4 py-2 text-xs text-muted-foreground"
          >
            <span className="inline-flex items-center gap-2">
              <AlertCircle
                className="size-3.5 shrink-0 text-brand-accent"
                aria-hidden="true"
              />
              <span>{storageError}</span>
            </span>
            <button
              type="button"
              onClick={dismissStorageError}
              aria-label="Dismiss storage notice"
              className="rounded p-1 hover:bg-accent hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <main className="min-h-0 flex-1 overflow-hidden">{children}</main>
      </div>

      <RightPanel />
      <SettingsModal />
      <HelpModal />
    </div>
  );
}
