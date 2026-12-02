"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, LogIn, LogOut, Settings, Shield, User } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return (name.slice(0, 2) || "U").toUpperCase();
}

export function UserProfileMenu() {
  const router = useRouter();
  const { user, loading, supabaseConfigured, signOut } = useAuth();
  const [open, setOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  if (!supabaseConfigured || loading) {
    return null;
  }

  if (!user) {
    return (
      <Link
        href="/login"
        aria-label="Sign in to AISTA"
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        <LogIn className="size-3.5 text-brand-accent" aria-hidden="true" />
        <span>Sign in</span>
      </Link>
    );
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="User profile menu"
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex h-8 items-center gap-2 rounded-lg border border-border bg-surface-elevated px-2 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="inline-flex size-5 items-center justify-center rounded-full border border-border bg-surface-main text-[10px] font-semibold text-brand-accent">
          {getInitials(user.displayName)}
        </span>
        <span className="hidden max-w-[120px] truncate sm:inline">
          {user.displayName}
        </span>
        <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Account menu"
          className="absolute top-full right-0 z-40 mt-1.5 w-60 rounded-xl border border-border bg-surface-elevated p-1.5 shadow-lg"
        >
          <div className="border-b border-border/70 px-2.5 py-2">
            <p className="truncate text-xs font-medium text-foreground">
              {user.displayName}
            </p>
            {user.email ? (
              <p className="truncate text-[11px] text-muted-foreground">
                {user.email}
              </p>
            ) : null}
          </div>

          <div className="mt-1 space-y-0.5">
            <Link
              role="menuitem"
              href="/settings"
              onClick={() => setOpen(false)}
              className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs text-foreground transition-colors hover:bg-accent"
            >
              <Settings className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Account Settings</span>
            </Link>
            <Link
              role="menuitem"
              href="/settings?tab=usage"
              onClick={() => setOpen(false)}
              className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs text-foreground transition-colors hover:bg-accent"
            >
              <Shield className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Usage &amp; Quotas</span>
            </Link>
            <Link
              role="menuitem"
              href="/settings?tab=personalization"
              onClick={() => setOpen(false)}
              className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs text-foreground transition-colors hover:bg-accent"
            >
              <User className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Preferences</span>
            </Link>
          </div>

          <div className="mt-1 border-t border-border/70 pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={async () => {
                setOpen(false);
                await signOut();
                router.refresh();
              }}
              className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs text-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
