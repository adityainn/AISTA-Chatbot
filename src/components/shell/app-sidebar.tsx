"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  Check,
  Compass,
  FolderHeart,
  HelpCircle,
  Image as ImageIcon,
  MessageSquare,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
  Sun,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useAuth } from "@/components/auth/auth-provider";
import { AistaLogo } from "@/components/brand/aista-logo";
import { groupConversationsByDate } from "@/lib/persistence/date-grouping";
import { searchThreadsByQuery } from "@/lib/persistence/thread-helpers";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/stores/workspace-store";
import type { ConversationThread } from "@/types/ai";

const NAV_ITEMS = [
  { href: "/", label: "Chat", icon: MessageSquare },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/images", label: "AI Images", icon: ImageIcon },
  { href: "/creations", label: "My Creations", icon: FolderHeart },
  { href: "/library", label: "Library", icon: BookOpen },
] as const;

const emptySubscribe = () => () => {};
function useIsMounted() {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface SidebarProps {
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

function SidebarThreadRow({
  thread,
  isActive,
  onSelect,
  onRename,
  onTogglePin,
  onDelete,
}: {
  thread: ConversationThread;
  isActive: boolean;
  onSelect: () => void;
  onRename: (nextTitle: string) => void;
  onTogglePin: () => void;
  onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [draftTitle, setDraftTitle] = React.useState(thread.title);
  const menuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  const commitRename = () => {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== thread.title) {
      onRename(trimmed);
    } else {
      setDraftTitle(thread.title);
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="flex items-center gap-1 rounded-lg bg-surface-elevated px-2 py-1">
        <input
          type="text"
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitRename();
            } else if (e.key === "Escape") {
              setDraftTitle(thread.title);
              setEditing(false);
            }
          }}
          aria-label="Rename conversation"
          autoFocus
          className="h-7 min-w-0 flex-1 rounded bg-surface-main px-2 text-xs text-foreground outline-1 outline-ring"
        />
        <button
          type="button"
          onClick={commitRename}
          aria-label="Save conversation name"
          className="inline-flex size-6 shrink-0 items-center justify-center rounded text-brand-accent hover:bg-accent"
        >
          <Check className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={menuRef}
      className={cn(
        "group relative flex items-center rounded-lg transition-colors",
        isActive
          ? "bg-surface-elevated text-foreground"
          : "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-foreground"
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] leading-snug focus-visible:outline-2 focus-visible:outline-ring"
      >
        {thread.pinned ? (
          <Pin
            className="size-3 shrink-0 text-brand-accent"
            aria-hidden="true"
          />
        ) : null}
        <span className="truncate">{thread.title}</span>
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen((prev) => !prev);
        }}
        aria-label={`Actions for ${thread.title}`}
        aria-expanded={menuOpen}
        className={cn(
          "mr-1 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-opacity hover:bg-surface-main hover:text-foreground focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring",
          menuOpen || isActive
            ? "opacity-100"
            : "opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
        )}
      >
        <MoreHorizontal className="size-3.5" aria-hidden="true" />
      </button>

      {menuOpen ? (
        <div
          role="menu"
          className="absolute top-full right-1 z-40 mt-1 w-36 rounded-lg border border-border bg-surface-elevated p-1 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onTogglePin();
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-foreground hover:bg-accent"
          >
            {thread.pinned ? (
              <>
                <PinOff className="size-3.5" aria-hidden="true" />
                <span>Unpin</span>
              </>
            ) : (
              <>
                <Pin className="size-3.5" aria-hidden="true" />
                <span>Pin</span>
              </>
            )}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              setDraftTitle(thread.title);
              setEditing(true);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-foreground hover:bg-accent"
          >
            <Pencil className="size-3.5" aria-hidden="true" />
            <span>Rename</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onDelete();
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            <span>Delete</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

function SidebarContent({
  collapsed,
  isMobile,
  searchInputRef,
}: {
  collapsed: boolean;
  isMobile: boolean;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { user, supabaseConfigured } = useAuth();
  const mounted = useIsMounted();

  const threads = useWorkspaceStore((s) => s.threads);
  const hydratedNowIso = useWorkspaceStore((s) => s.hydratedNowIso);
  const activeThreadId = useWorkspaceStore((s) => s.activeThreadId);
  const viewingFixture = useWorkspaceStore((s) => s.viewingFixture);
  const searchQuery = useWorkspaceStore((s) => s.searchQuery);

  const setActiveThreadId = useWorkspaceStore((s) => s.setActiveThreadId);
  const startNewChat = useWorkspaceStore((s) => s.startNewChat);
  const setSearchQuery = useWorkspaceStore((s) => s.setSearchQuery);
  const renameThread = useWorkspaceStore((s) => s.renameThread);
  const deleteThread = useWorkspaceStore((s) => s.deleteThread);
  const togglePinThread = useWorkspaceStore((s) => s.togglePinThread);
  const toggleSidebarCollapsed = useWorkspaceStore(
    (s) => s.toggleSidebarCollapsed
  );
  const setMobileSidebarOpen = useWorkspaceStore((s) => s.setMobileSidebarOpen);
  const setSettingsOpen = useWorkspaceStore((s) => s.setSettingsOpen);
  const setHelpOpen = useWorkspaceStore((s) => s.setHelpOpen);

  const filteredThreads = React.useMemo(
    () => searchThreadsByQuery(threads, searchQuery),
    [threads, searchQuery]
  );

  const groupedThreads = React.useMemo(() => {
    if (filteredThreads.length === 0 || !hydratedNowIso) {
      return [];
    }
    return groupConversationsByDate(filteredThreads, new Date(hydratedNowIso));
  }, [filteredThreads, hydratedNowIso]);

  const handleNewChat = () => {
    startNewChat();
    if (pathname !== "/") {
      router.push("/");
    }
  };

  const handleSelectThread = (id: string) => {
    setActiveThreadId(id);
    if (pathname !== "/") {
      router.push("/");
    }
  };

  const activeTheme = mounted ? (theme ?? "dark") : "dark";

  if (collapsed && !isMobile) {
    return (
      <aside
        aria-label="Sidebar navigation (collapsed)"
        className="flex h-full w-16 shrink-0 flex-col items-center border-r border-sidebar-border bg-sidebar py-3 text-sidebar-foreground"
      >
        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          aria-label="Expand sidebar"
          title="Expand sidebar (⌘B)"
          className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <PanelLeftOpen className="size-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={handleNewChat}
          aria-label="New chat"
          title="New Chat"
          className="mt-3 inline-flex size-9 items-center justify-center rounded-lg border border-border bg-surface-elevated text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Plus className="size-4" aria-hidden="true" />
        </button>

        <nav aria-label="Workspace sections" className="mt-4 flex flex-col gap-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const isCurrent = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-label={label}
                title={label}
                className={cn(
                  "inline-flex size-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  isCurrent
                    ? "bg-surface-elevated text-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open settings"
            title="Settings"
            className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Settings className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            aria-label="Open help and feedback"
            title="Help & Feedback"
            className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <HelpCircle className="size-4" aria-hidden="true" />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Sidebar navigation"
      className="flex h-full w-[272px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
    >
      {/* Top Header */}
      <div className="flex h-13 items-center justify-between px-3.5">
        <Link
          href="/"
          onClick={() => startNewChat()}
          className="rounded-md focus-visible:outline-2 focus-visible:outline-ring"
        >
          <AistaLogo size={22} />
        </Link>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label="Collapse sidebar"
            title="Collapse sidebar (⌘B)"
            className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <PanelLeftClose className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Primary Action + Search */}
      <div className="space-y-2 px-3 pb-2">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex h-9 w-full items-center justify-between rounded-lg border border-border bg-surface-elevated px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className="inline-flex items-center gap-2">
            <Plus className="size-3.5 text-brand-accent" aria-hidden="true" />
            <span>New Chat</span>
          </span>
          <span className="text-[10px] text-muted-foreground">
            {user ? "Cloud" : "Local"}
          </span>
        </button>

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            aria-label="Search conversations"
            className="h-8 w-full rounded-lg border border-sidebar-border bg-surface-main/70 pr-7 pl-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-1.5 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:text-foreground"
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Workspace sections" className="space-y-0.5 px-2.5 pb-2">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const isCurrent =
            href === "/"
              ? pathname === "/" && !activeThreadId && !viewingFixture
              : pathname === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={() => {
                if (href === "/") {
                  startNewChat();
                } else {
                  setMobileSidebarOpen(false);
                }
              }}
              className={cn(
                "flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                isCurrent
                  ? "bg-surface-elevated text-foreground"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-foreground"
              )}
            >
              <Icon
                className={cn(
                  "size-4 shrink-0",
                  isCurrent ? "text-brand-accent" : "text-muted-foreground"
                )}
                aria-hidden="true"
              />
              <span className="truncate">{label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Date-grouped Conversation History */}
      <div className="min-h-0 flex-1 overflow-y-auto border-t border-sidebar-border/60 px-2.5 py-2.5">
        {groupedThreads.length === 0 ? (
          <div className="px-2 py-4 text-xs text-muted-foreground">
            {searchQuery
              ? "No conversations match your search."
              : "Your saved conversations will appear here."}
          </div>
        ) : (
          <div className="space-y-4">
            {groupedThreads.map((group) => (
              <div key={group.key}>
                <p className="px-2.5 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground/80">
                  {group.label}
                </p>
                <div className="space-y-0.5">
                  {group.threads.map((thread) => (
                    <SidebarThreadRow
                      key={thread.id}
                      thread={thread}
                      isActive={pathname === "/" && activeThreadId === thread.id}
                      onSelect={() => handleSelectThread(thread.id)}
                      onRename={(nextTitle) => void renameThread(thread.id, nextTitle)}
                      onTogglePin={() => void togglePinThread(thread.id)}
                      onDelete={() => void deleteThread(thread.id)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer: Settings, Help, Guest & Theme Controls */}
      <div className="border-t border-sidebar-border px-2.5 py-2.5">
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setMobileSidebarOpen(false);
              setSettingsOpen(true);
            }}
            className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-sidebar-foreground/85 transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Settings className="size-4 text-muted-foreground" aria-hidden="true" />
            <span>Settings</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileSidebarOpen(false);
              setHelpOpen(true);
            }}
            className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-sidebar-foreground/85 transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <HelpCircle className="size-4 text-muted-foreground" aria-hidden="true" />
            <span>Help &amp; Feedback</span>
          </button>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-sidebar-border/80 bg-surface-main/60 px-2.5 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-border bg-surface-elevated text-muted-foreground">
              <User className="size-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-foreground">
                {user ? user.displayName : "Guest"}
              </p>
              <p className="truncate text-[10px] text-muted-foreground">
                {user
                  ? "Cloud synced"
                  : supabaseConfigured
                    ? "Local · Sign in to sync"
                    : "Local workspace"}
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Sidebar theme switch"
            className="inline-flex shrink-0 items-center rounded-md border border-border bg-surface-elevated p-0.5"
          >
            {[
              { value: "dark", label: "Dark theme", icon: Moon },
              { value: "light", label: "Light theme", icon: Sun },
              { value: "system", label: "System theme", icon: Monitor },
            ].map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => setTheme(value)}
                aria-label={label}
                aria-pressed={activeTheme === value}
                title={label}
                className={cn(
                  "inline-flex size-6 items-center justify-center rounded transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  activeTheme === value
                    ? "bg-surface-main text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}

export function AppSidebar({ searchInputRef }: SidebarProps) {
  const sidebarCollapsed = useWorkspaceStore((s) => s.sidebarCollapsed);
  const mobileSidebarOpen = useWorkspaceStore((s) => s.mobileSidebarOpen);
  const setMobileSidebarOpen = useWorkspaceStore((s) => s.setMobileSidebarOpen);

  React.useEffect(() => {
    if (!mobileSidebarOpen) {
      return;
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileSidebarOpen(false);
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [mobileSidebarOpen, setMobileSidebarOpen]);

  return (
    <>
      {/* Desktop & Tablet Sidebar */}
      <div className="hidden h-full md:block">
        <SidebarContent
          collapsed={sidebarCollapsed}
          isMobile={false}
          searchInputRef={searchInputRef}
        />
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileSidebarOpen ? (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <div
            className="fixed inset-0 bg-black/55"
            onClick={() => setMobileSidebarOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">
            <SidebarContent collapsed={false} isMobile={true} />
          </div>
        </div>
      ) : null}
    </>
  );
}
