"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AistaLogo } from "@/components/brand/aista-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

interface AuthShellProps {
  title: string;
  subtitle: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function AuthShell({ title, subtitle, footer, children }: AuthShellProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-surface-main text-foreground">
      <header className="flex h-14 items-center justify-between border-b border-border/70 px-4 sm:px-6">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            aria-label="AISTA home"
            className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
          >
            <AistaLogo size={24} showWordmark />
          </Link>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <ThemeToggle compactOnMobile />
          <Link
            href="/"
            aria-label="Back to workspace"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Workspace</span>
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-1.5 text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {title}
            </h1>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>

          <section
            aria-label={title}
            className="rounded-2xl border border-border bg-surface-sidebar p-6 sm:p-7"
          >
            {children}
          </section>

          {footer ? (
            <div className="text-center text-xs text-muted-foreground">
              {footer}
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
