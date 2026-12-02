"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Database,
  Download,
  Loader2,
  LogOut,
  Shield,
  Sliders,
  Trash2,
  User,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { GuestImportDialog } from "@/components/auth/guest-import-dialog";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  CHAT_MODEL_CATALOG,
  IMAGE_MODEL_CATALOG,
  IMAGE_STYLE_PRESETS,
} from "@/lib/ai/registry/models";
import {
  detectEligibleGuestMigration,
  type GuestImportCandidateSummary,
} from "@/lib/persistence/guest-migration";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { resetPasswordSchema } from "@/lib/validation/auth";
import { useWorkspaceStore } from "@/stores/workspace-store";
import type { ImageAspectRatio, ImageStylePreset } from "@/types/ai";
import type {
  AccountUsageSummary,
  AuthenticatedUser,
  UserPreferences,
} from "@/types/auth";
import { cn } from "@/lib/utils";

type SettingsTab = "account" | "personalization" | "data" | "usage";

interface AccountSettingsViewProps {
  initialUser: AuthenticatedUser;
  initialPreferences: UserPreferences;
  initialUsage: AccountUsageSummary;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AccountSettingsView({
  initialUser,
  initialPreferences,
  initialUsage,
}: AccountSettingsViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setTheme } = useTheme();
  const { user: liveUser, refreshSession, signOut } = useAuth();
  const activeUser = liveUser ?? initialUser;

  const threads = useWorkspaceStore((s) => s.threads);
  const creations = useWorkspaceStore((s) => s.creations);
  const clearAllConversations = useWorkspaceStore((s) => s.clearAllConversations);
  const clearAllCreations = useWorkspaceStore((s) => s.clearAllCreations);
  const setSelectedModelId = useWorkspaceStore((s) => s.setSelectedModelId);
  const setSelectedImageModelId = useWorkspaceStore(
    (s) => s.setSelectedImageModelId
  );
  const setImageAspectRatio = useWorkspaceStore((s) => s.setImageAspectRatio);
  const setImageStyle = useWorkspaceStore((s) => s.setImageStyle);

  const initialTabParam = searchParams.get("tab");
  const resolvedTab: SettingsTab =
    initialTabParam === "personalization" ||
    initialTabParam === "data" ||
    initialTabParam === "usage"
      ? initialTabParam
      : "account";

  const [tab, setTab] = React.useState<SettingsTab>(resolvedTab);

  // Account tab state
  const [displayName, setDisplayName] = React.useState(activeUser.displayName);
  const [avatarUrl, setAvatarUrl] = React.useState(activeUser.avatarUrl ?? "");
  const [profileSaving, setProfileSaving] = React.useState(false);
  const [profileStatus, setProfileStatus] = React.useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [passwordSaving, setPasswordSaving] = React.useState(false);
  const [passwordStatus, setPasswordStatus] = React.useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  // Personalization state
  const [prefs, setPrefs] = React.useState<UserPreferences>(initialPreferences);
  const [prefSaving, setPrefSaving] = React.useState(false);
  const [prefStatus, setPrefStatus] = React.useState<string | null>(null);

  // Data controls state
  const [confirmClearThreads, setConfirmClearThreads] = React.useState(false);
  const [confirmClearCreations, setConfirmClearCreations] =
    React.useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = React.useState("");
  const [deletingAccount, setDeletingAccount] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [importCandidates, setImportCandidates] =
    React.useState<GuestImportCandidateSummary | null>(null);
  const [importModalOpen, setImportModalOpen] = React.useState(false);
  const [importScanMessage, setImportScanMessage] = React.useState<
    string | null
  >(null);

  // Usage state
  const [usage, setUsage] = React.useState<AccountUsageSummary>(initialUsage);
  const [refreshingUsage, setRefreshingUsage] = React.useState(false);

  const selectTab = (nextTab: SettingsTab) => {
    setTab(nextTab);
    router.replace(`/settings?tab=${nextTab}`, { scroll: false });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileStatus(null);
    setProfileSaving(true);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          avatarUrl: avatarUrl.trim() ? avatarUrl.trim() : null,
        }),
      });
      const json = (await res.json()) as { message?: string };
      if (!res.ok) {
        setProfileStatus({
          kind: "error",
          text: json.message ?? "Unable to save profile.",
        });
        return;
      }
      await refreshSession();
      setProfileStatus({ kind: "success", text: "Profile updated cleanly." });
    } catch {
      setProfileStatus({
        kind: "error",
        text: "Network error while saving profile.",
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);

    const parsed = resetPasswordSchema.safeParse({
      password: newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      setPasswordStatus({
        kind: "error",
        text: parsed.error.issues[0]?.message ?? "Invalid password.",
      });
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setPasswordStatus({
        kind: "error",
        text: "Authentication client is unavailable.",
      });
      return;
    }

    setPasswordSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });
      if (error) {
        setPasswordStatus({ kind: "error", text: error.message });
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      setPasswordStatus({
        kind: "success",
        text: "Password updated cleanly.",
      });
    } catch {
      setPasswordStatus({
        kind: "error",
        text: "Unable to update password.",
      });
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleSavePreferences = async (patch: Partial<UserPreferences>) => {
    setPrefSaving(true);
    setPrefStatus(null);
    const optimistic = { ...prefs, ...patch };
    setPrefs(optimistic);

    if (patch.theme) {
      setTheme(patch.theme);
    }
    if (patch.preferredChatModel) {
      setSelectedModelId(patch.preferredChatModel);
    }
    if (patch.preferredImageModel) {
      setSelectedImageModelId(patch.preferredImageModel);
    }
    if (patch.defaultAspectRatio) {
      setImageAspectRatio(patch.defaultAspectRatio);
    }
    if (patch.defaultImageStyle) {
      setImageStyle(patch.defaultImageStyle);
    }

    try {
      const res = await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as {
          message?: string;
        } | null;
        setPrefStatus(
          json?.message ?? "Saved locally; cloud preferences sync pending schema."
        );
        return;
      }
      setPrefStatus("Preferences saved to your cloud profile.");
    } catch {
      setPrefStatus("Saved locally; unable to reach cloud preferences endpoint.");
    } finally {
      setPrefSaving(false);
    }
  };

  const handleScanGuestMigration = async () => {
    setImportScanMessage(null);
    const candidates = await detectEligibleGuestMigration(activeUser.id);
    if (candidates.threads.length === 0 && candidates.creations.length === 0) {
      setImportScanMessage(
        "All local IndexedDB guest items are already synced to your account (or none exist on this browser)."
      );
      return;
    }
    setImportCandidates(candidates);
    setImportModalOpen(true);
  };

  const handleRefreshUsage = async () => {
    setRefreshingUsage(true);
    try {
      const res = await fetch("/api/usage", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as { usage: AccountUsageSummary };
        setUsage(json.usage);
      }
    } finally {
      setRefreshingUsage(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    if (deleteConfirmText.trim() !== "DELETE MY ACCOUNT") {
      setDeleteError('Enter "DELETE MY ACCOUNT" verbatim to confirm.');
      return;
    }

    setDeletingAccount(true);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: "DELETE MY ACCOUNT" }),
      });
      const json = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (!res.ok) {
        setDeleteError(json?.message ?? "Unable to delete account cleanly.");
        return;
      }

      await signOut();
      router.replace("/login");
      router.refresh();
    } catch {
      setDeleteError("Network error during account deletion.");
    } finally {
      setDeletingAccount(false);
    }
  };

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "account", label: "Account", icon: User },
    { id: "personalization", label: "Personalization", icon: Sliders },
    { id: "data", label: "Data Controls", icon: Database },
    { id: "usage", label: "Usage & Quotas", icon: Activity },
  ];

  const storagePct =
    usage.storage.quotaBytes > 0
      ? Math.min(
          100,
          Math.round((usage.storage.usedBytes / usage.storage.quotaBytes) * 100)
        )
      : 0;

  return (
    <div className="h-full overflow-y-auto px-4 py-7 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Account &amp; Workspace Settings
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Manage your AISTA identity, synced preferences, cloud data, and distributed free-tier usage.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex h-8 items-center justify-center rounded-lg border border-border bg-surface-elevated px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            Back to Chat
          </Link>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Settings sections"
          className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-surface-sidebar p-1.5"
        >
          {tabs.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectTab(id)}
                className={cn(
                  "inline-flex h-8 items-center gap-2 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  active
                    ? "bg-surface-elevated text-foreground border border-border"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Account */}
        {tab === "account" ? (
          <div className="space-y-5">
            <section className="rounded-2xl border border-border bg-surface-sidebar p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Profile Information
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Verified Supabase Auth session details.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-2.5 py-0.5 text-[11px] font-medium text-brand-accent">
                  <Shield className="size-3" aria-hidden="true" />
                  <span>
                    {activeUser.emailConfirmed
                      ? "Verified email"
                      : "Pending email verification"}
                  </span>
                </span>
              </div>

              <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="settings-display-name"
                      className="block text-xs font-medium text-foreground"
                    >
                      Display name
                    </label>
                    <input
                      id="settings-display-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="h-9 w-full rounded-lg border border-border bg-surface-elevated px-3 text-sm text-foreground focus:border-ring focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="settings-email"
                      className="block text-xs font-medium text-foreground"
                    >
                      Email address
                    </label>
                    <input
                      id="settings-email"
                      type="email"
                      value={activeUser.email ?? ""}
                      readOnly
                      className="h-9 w-full rounded-lg border border-border bg-surface-main/70 px-3 text-sm text-muted-foreground focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="settings-avatar-url"
                    className="block text-xs font-medium text-foreground"
                  >
                    Avatar HTTPS URL (optional)
                  </label>
                  <input
                    id="settings-avatar-url"
                    type="url"
                    placeholder="https://..."
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-surface-elevated px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
                  />
                </div>

                {profileStatus ? (
                  <p
                    role={profileStatus.kind === "error" ? "alert" : "status"}
                    className={cn(
                      "flex items-center gap-2 text-xs",
                      profileStatus.kind === "error"
                        ? "text-destructive"
                        : "text-brand-accent"
                    )}
                  >
                    {profileStatus.kind === "error" ? (
                      <AlertCircle className="size-3.5" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    )}
                    <span>{profileStatus.text}</span>
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Button type="submit" size="sm" disabled={profileSaving}>
                    {profileSaving ? "Saving..." : "Save profile"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      await signOut();
                      router.replace("/");
                      router.refresh();
                    }}
                  >
                    <LogOut className="size-3.5" aria-hidden="true" />
                    <span>Sign out</span>
                  </Button>
                </div>
              </form>
            </section>

            <section className="rounded-2xl border border-border bg-surface-sidebar p-5">
              <h2 className="text-base font-semibold text-foreground">
                Password Management
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Update the password associated with your active session.
              </p>

              <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="settings-new-pw"
                      className="block text-xs font-medium text-foreground"
                    >
                      New password
                    </label>
                    <input
                      id="settings-new-pw"
                      type="password"
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="h-9 w-full rounded-lg border border-border bg-surface-elevated px-3 text-sm text-foreground focus:border-ring focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="settings-confirm-pw"
                      className="block text-xs font-medium text-foreground"
                    >
                      Confirm new password
                    </label>
                    <input
                      id="settings-confirm-pw"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="h-9 w-full rounded-lg border border-border bg-surface-elevated px-3 text-sm text-foreground focus:border-ring focus:outline-none"
                    />
                  </div>
                </div>

                {passwordStatus ? (
                  <p
                    role={passwordStatus.kind === "error" ? "alert" : "status"}
                    className={cn(
                      "text-xs",
                      passwordStatus.kind === "error"
                        ? "text-destructive"
                        : "text-brand-accent"
                    )}
                  >
                    {passwordStatus.text}
                  </p>
                ) : null}

                <Button type="submit" variant="outline" size="sm" disabled={passwordSaving}>
                  {passwordSaving ? "Updating..." : "Update password"}
                </Button>
              </form>
            </section>
          </div>
        ) : null}

        {/* Tab 2: Personalization */}
        {tab === "personalization" ? (
          <section className="space-y-5 rounded-2xl border border-border bg-surface-sidebar p-5">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Synced Preferences
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Defaults automatically restore across signed-in sessions.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Theme</p>
                <p className="text-xs text-muted-foreground">
                  Sync theme selection to your profile.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <ThemeToggle />
                <select
                  aria-label="Sync theme preference"
                  value={prefs.theme}
                  disabled={prefSaving}
                  onChange={(e) =>
                    void handleSavePreferences({
                      theme: e.target.value as UserPreferences["theme"],
                    })
                  }
                  className="h-8 rounded-lg border border-border bg-surface-elevated px-2.5 text-xs text-foreground"
                >
                  <option value="dark">Sync Dark</option>
                  <option value="light">Sync Light</option>
                  <option value="system">Sync System</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 border-t border-border/70 pt-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="pref-chat-model"
                  className="block text-xs font-medium text-foreground"
                >
                  Preferred Groq Chat Model
                </label>
                <select
                  id="pref-chat-model"
                  value={prefs.preferredChatModel ?? CHAT_MODEL_CATALOG[0]?.id ?? ""}
                  disabled={prefSaving}
                  onChange={(e) =>
                    void handleSavePreferences({
                      preferredChatModel: e.target.value || null,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-border bg-surface-elevated px-3 text-xs text-foreground"
                >
                  {CHAT_MODEL_CATALOG.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName} ({m.id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="pref-image-model"
                  className="block text-xs font-medium text-foreground"
                >
                  Preferred Cloudflare Image Model
                </label>
                <select
                  id="pref-image-model"
                  value={prefs.preferredImageModel ?? IMAGE_MODEL_CATALOG[0]?.id ?? ""}
                  disabled={prefSaving}
                  onChange={(e) =>
                    void handleSavePreferences({
                      preferredImageModel: e.target.value || null,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-border bg-surface-elevated px-3 text-xs text-foreground"
                >
                  {IMAGE_MODEL_CATALOG.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName} ({m.id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="pref-aspect-ratio"
                  className="block text-xs font-medium text-foreground"
                >
                  Default Image Aspect Ratio
                </label>
                <select
                  id="pref-aspect-ratio"
                  value={prefs.defaultAspectRatio}
                  disabled={prefSaving}
                  onChange={(e) =>
                    void handleSavePreferences({
                      defaultAspectRatio: e.target.value as ImageAspectRatio,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-border bg-surface-elevated px-3 text-xs text-foreground"
                >
                  {["1:1", "16:9", "9:16", "4:3", "3:4"].map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="pref-style"
                  className="block text-xs font-medium text-foreground"
                >
                  Default Image Style
                </label>
                <select
                  id="pref-style"
                  value={prefs.defaultImageStyle}
                  disabled={prefSaving}
                  onChange={(e) =>
                    void handleSavePreferences({
                      defaultImageStyle: e.target.value as ImageStylePreset,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-border bg-surface-elevated px-3 text-xs text-foreground"
                >
                  {IMAGE_STYLE_PRESETS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {prefStatus ? (
              <p role="status" className="text-xs text-brand-accent">
                {prefStatus}
              </p>
            ) : null}
          </section>
        ) : null}

        {/* Tab 3: Data Controls */}
        {tab === "data" ? (
          <div className="space-y-5">
            <section className="space-y-4 rounded-2xl border border-border bg-surface-sidebar p-5">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Cloud Workspace &amp; Guest Migration
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Currently synced: {threads.length} cloud conversations and{" "}
                  {creations.length} gallery creations.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleScanGuestMigration()}
                >
                  <CloudUpload className="size-3.5" aria-hidden="true" />
                  <span>Import Local Guest Data</span>
                </Button>

                <a
                  href="/api/account/export"
                  download
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  <span>Export Account JSON</span>
                </a>
              </div>

              {importScanMessage ? (
                <p role="status" className="text-xs text-muted-foreground">
                  {importScanMessage}
                </p>
              ) : null}

              <div className="space-y-3 border-t border-border/70 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">
                    Remove all cloud conversations ({threads.length})
                  </span>
                  {confirmClearThreads ? (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={async () => {
                          await clearAllConversations();
                          setConfirmClearThreads(false);
                        }}
                      >
                        Confirm delete
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setConfirmClearThreads(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={threads.length === 0}
                      onClick={() => setConfirmClearThreads(true)}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      <span>Delete conversations</span>
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">
                    Remove all cloud creations ({creations.length})
                  </span>
                  {confirmClearCreations ? (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={async () => {
                          await clearAllCreations();
                          setConfirmClearCreations(false);
                        }}
                      >
                        Confirm delete
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setConfirmClearCreations(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={creations.length === 0}
                      onClick={() => setConfirmClearCreations(true)}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      <span>Delete creations</span>
                    </Button>
                  )}
                </div>
              </div>
            </section>

            {/* Permanent Account Deletion */}
            <section className="rounded-2xl border border-destructive/40 bg-surface-sidebar p-5">
              <div className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="size-4" aria-hidden="true" />
                <h2 className="text-base font-semibold">Delete Account</h2>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Permanently deletes your private Supabase Storage images, cloud
                conversations, preferences, usage history, and login account. Local
                IndexedDB guest backups (if any) stay untouched in this browser.
              </p>

              <form onSubmit={handleDeleteAccount} className="mt-4 space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="delete-account-confirm"
                    className="block text-xs font-medium text-foreground"
                  >
                    Type <code className="text-destructive">DELETE MY ACCOUNT</code>{" "}
                    to confirm
                  </label>
                  <input
                    id="delete-account-confirm"
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="DELETE MY ACCOUNT"
                    className="h-9 w-full max-w-sm rounded-lg border border-border bg-surface-elevated px-3 text-xs text-foreground focus:border-destructive focus:outline-none"
                  />
                </div>

                {deleteError ? (
                  <p role="alert" className="text-xs text-destructive">
                    {deleteError}
                  </p>
                ) : null}

                <Button
                  type="submit"
                  variant="destructive"
                  size="sm"
                  disabled={
                    deletingAccount ||
                    deleteConfirmText.trim() !== "DELETE MY ACCOUNT"
                  }
                >
                  {deletingAccount ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                      <span>Deleting account...</span>
                    </>
                  ) : (
                    <span>Permanently delete account</span>
                  )}
                </Button>
              </form>
            </section>
          </div>
        ) : null}

        {/* Tab 4: Usage & Quotas */}
        {tab === "usage" ? (
          <div className="space-y-5">
            <section className="space-y-4 rounded-2xl border border-border bg-surface-sidebar p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Actual Usage &amp; Distributed Free-Tier Quotas
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    UTC Date: {usage.utcDate} · Backend:{" "}
                    <span className="font-medium text-foreground">
                      {usage.distributedBackend}
                    </span>{" "}
                    · Daily reset at {usage.chat.resetAtIso.slice(11, 16)} UTC
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={refreshingUsage}
                  onClick={() => void handleRefreshUsage()}
                >
                  {refreshingUsage ? "Refreshing..." : "Refresh metrics"}
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-border bg-surface-elevated p-3.5 text-xs">
                  <p className="text-muted-foreground">Chat Requests Today</p>
                  <p className="mt-1 text-lg font-semibold text-foreground">
                    {usage.chat.requestsToday} / {usage.chat.dailyCap}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    RPM Limit: {usage.chat.configuredRpm}/min · Input:{" "}
                    {usage.chat.measuredInputTokens.toLocaleString()} tok · Output:{" "}
                    {usage.chat.measuredOutputTokens.toLocaleString()} tok
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-surface-elevated p-3.5 text-xs">
                  <p className="text-muted-foreground">Images Generated Today</p>
                  <p className="mt-1 text-lg font-semibold text-foreground">
                    {usage.image.requestsToday} / {usage.image.dailyCap}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    RPM Limit: {usage.image.configuredRpm}/min · Est. Neurons:{" "}
                    {usage.image.estimatedNeuronsTotal}
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-surface-elevated p-3.5 text-xs">
                  <p className="text-muted-foreground">Private Cloud Storage</p>
                  <p className="mt-1 text-lg font-semibold text-foreground">
                    {formatBytes(usage.storage.usedBytes)} /{" "}
                    {formatBytes(usage.storage.quotaBytes)}
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-main">
                    <div
                      className="h-full bg-brand-accent"
                      style={{ width: `${storagePct}%` }}
                    />
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-muted-foreground">
                {usage.chat.tokenMeasurementNote} {usage.image.neuronMeasurementNote}
              </p>

              <div className="border-t border-border/70 pt-4">
                <h3 className="text-xs font-semibold text-foreground">
                  Recent Recorded Usage Events
                </h3>
                {usage.recentEvents.length === 0 ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    No usage events recorded yet. Run a Groq chat or Cloudflare image generation while signed in.
                  </p>
                ) : (
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-border text-muted-foreground">
                          <th className="py-2 pr-3 font-medium">Category</th>
                          <th className="py-2 pr-3 font-medium">Model</th>
                          <th className="py-2 pr-3 font-medium">Outcome</th>
                          <th className="py-2 pr-3 font-medium">Usage</th>
                          <th className="py-2 font-medium">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {usage.recentEvents.map((ev) => (
                          <tr key={ev.id}>
                            <td className="py-2 pr-3 capitalize text-foreground">
                              {ev.category}
                            </td>
                            <td className="py-2 pr-3 font-mono text-[11px] text-muted-foreground">
                              {ev.model}
                            </td>
                            <td className="py-2 pr-3 capitalize">{ev.outcome}</td>
                            <td className="py-2 pr-3 text-muted-foreground">
                              {ev.category === "chat"
                                ? ev.inputTokens !== null || ev.outputTokens !== null
                                  ? `${ev.inputTokens ?? 0} in / ${ev.outputTokens ?? 0} out`
                                  : "Unavailable"
                                : ev.estimatedNeurons !== null
                                  ? `~${ev.estimatedNeurons} Neurons`
                                  : "Unavailable"}
                            </td>
                            <td className="py-2 text-muted-foreground">
                              {ev.createdAt.slice(0, 19).replace("T", " ")} UTC
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          </div>
        ) : null}
      </div>

      <GuestImportDialog
        open={importModalOpen}
        userId={activeUser.id}
        candidates={importCandidates}
        onClose={() => setImportModalOpen(false)}
      />
    </div>
  );
}
