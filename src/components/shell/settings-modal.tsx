"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Database,
  Eye,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
  CHAT_MODEL_CATALOG,
  getConfiguredChatModels,
} from "@/lib/ai/registry/models";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function SettingsModal() {
  const router = useRouter();
  const { user, supabaseConfigured } = useAuth();
  const [confirmClear, setConfirmClear] = React.useState(false);
  const [confirmClearCreations, setConfirmClearCreations] =
    React.useState(false);

  const open = useWorkspaceStore((s) => s.settingsOpen);
  const setOpen = useWorkspaceStore((s) => s.setSettingsOpen);
  const selectedModelId = useWorkspaceStore((s) => s.selectedModelId);
  const setSelectedModelId = useWorkspaceStore((s) => s.setSelectedModelId);
  const threads = useWorkspaceStore((s) => s.threads);
  const creations = useWorkspaceStore((s) => s.creations);
  const readiness = useWorkspaceStore((s) => s.readiness);
  const clearAllConversations = useWorkspaceStore((s) => s.clearAllConversations);
  const clearAllCreations = useWorkspaceStore((s) => s.clearAllCreations);
  const setViewingFixture = useWorkspaceStore((s) => s.setViewingFixture);

  const configuredModels = getConfiguredChatModels(readiness);
  const selectableModels =
    configuredModels.length > 0 ? configuredModels : CHAT_MODEL_CATALOG;

  const handleClose = () => {
    setConfirmClear(false);
    setConfirmClearCreations(false);
    setOpen(false);
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Workspace Settings"
      description="Customize appearance, default model preference, and local browser storage."
    >
      <div className="space-y-5 text-sm">
        {/* Theme Section */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium text-foreground">Appearance</p>
            <p className="text-xs text-muted-foreground">
              Dark graphite default, Light warm paper, or System theme.
            </p>
          </div>
          <ThemeToggle />
        </div>

        {/* Default Model */}
        <div className="border-t border-border/70 pt-4">
          <label
            htmlFor="aista-default-model"
            className="block font-medium text-foreground"
          >
            Preferred Chat Model
          </label>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Active for Groq streaming responses.
          </p>
          <select
            id="aista-default-model"
            value={selectedModelId}
            onChange={(e) => setSelectedModelId(e.target.value)}
            className="mt-2 h-9 w-full rounded-lg border border-border bg-surface-main px-3 text-xs text-foreground focus:border-ring focus:outline-none"
          >
            {selectableModels.map((model) => (
              <option key={model.id} value={model.id}>
                {model.displayName} ({model.id})
              </option>
            ))}
          </select>
        </div>

        {/* Server Readiness (Non-secret booleans only) */}
        <div className="border-t border-border/70 pt-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium text-foreground">
              <ShieldCheck className="size-4 text-brand-accent" aria-hidden="true" />
              <span>Infrastructure &amp; Cloud Readiness</span>
            </div>
            {supabaseConfigured ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  handleClose();
                  router.push(user ? "/settings" : "/login");
                }}
              >
                <span>{user ? "Account & Quotas" : "Sign in"}</span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-surface-main px-3 py-2 text-xs">
              <p className="text-muted-foreground">Groq Chat</p>
              <p className="mt-0.5 font-medium text-foreground">
                {readiness.groqChatConfigured ? "Key detected" : "Pending key"}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-surface-main px-3 py-2 text-xs">
              <p className="text-muted-foreground">Cloudflare Images</p>
              <p className="mt-0.5 font-medium text-foreground">
                {readiness.cloudflareImageConfigured
                  ? "Credentials detected"
                  : "Pending credentials"}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-surface-main px-3 py-2 text-xs">
              <p className="text-muted-foreground">Supabase Auth &amp; Cloud</p>
              <p className="mt-0.5 font-medium text-foreground">
                {readiness.supabaseConfigured
                  ? user
                    ? "Signed in"
                    : "Configured (Guest)"
                  : "Pending keys"}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-surface-main px-3 py-2 text-xs">
              <p className="text-muted-foreground">Upstash Redis Quotas</p>
              <p className="mt-0.5 font-medium text-foreground">
                {readiness.upstashConfigured
                  ? "Distributed active"
                  : "Local dev fallback"}
              </p>
            </div>
          </div>
        </div>

        {/* UI Audit Fixture Access */}
        <div className="border-t border-border/70 pt-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium text-foreground">
                Rich Rendering Fixture
              </p>
              <p className="text-xs text-muted-foreground">
                Inspect Markdown, code highlighting, KaTeX math, and image layout
                with clearly labeled sample fixtures.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setViewingFixture(true);
                handleClose();
                router.push("/?fixture=active");
              }}
            >
              <Eye className="size-3.5" aria-hidden="true" />
              <span>Open Fixture</span>
            </Button>
          </div>
        </div>

        {/* Local Storage Management */}
        <div className="space-y-3 border-t border-border/70 pt-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 font-medium text-foreground">
                <Database className="size-4 text-brand-accent" aria-hidden="true" />
                <span>
                  {user ? "Cloud Synced History" : "Local IndexedDB History"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {threads.length} saved{" "}
                {threads.length === 1 ? "conversation" : "conversations"} and{" "}
                {creations.length}{" "}
                {creations.length === 1 ? "creation" : "creations"} stored
                {user ? " in your private cloud account." : " locally on this device."}{" "}
                No API keys are stored in the browser.
              </p>
            </div>

            {!confirmClear ? (
              <Button
                variant="destructive"
                size="sm"
                disabled={threads.length === 0}
                onClick={() => setConfirmClear(true)}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                <span>Clear all</span>
              </Button>
            ) : (
              <div className="flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmClear(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    void clearAllConversations();
                    setConfirmClear(false);
                  }}
                >
                  <AlertTriangle className="size-3.5" aria-hidden="true" />
                  <span>Confirm</span>
                </Button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-surface-main px-3 py-2">
            <p className="text-xs text-muted-foreground">
              My Creations gallery assets persist independently from
              conversations.
            </p>
            {!confirmClearCreations ? (
              <Button
                variant="outline"
                size="sm"
                disabled={creations.length === 0}
                onClick={() => setConfirmClearCreations(true)}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                <span>Clear creations</span>
              </Button>
            ) : (
              <div className="flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmClearCreations(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    void clearAllCreations();
                    setConfirmClearCreations(false);
                  }}
                >
                  <AlertTriangle className="size-3.5" aria-hidden="true" />
                  <span>Confirm</span>
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
