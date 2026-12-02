import { Suspense } from "react";
import { AccountSettingsView } from "@/components/settings/account-settings-view";
import { getUserUsageDashboardSummary } from "@/lib/security/distributed-quota";
import { requireAuthenticatedPageUser } from "@/lib/supabase/auth";
import {
  getUserPreferences,
  getUserStorageUsageBytes,
} from "@/lib/supabase/cloud-store";

async function SettingsPageLoader() {
  const { user } = await requireAuthenticatedPageUser("/settings");
  const [preferences, storageStats] = await Promise.all([
    getUserPreferences(user.id),
    getUserStorageUsageBytes(user.id),
  ]);
  const usage = await getUserUsageDashboardSummary(user.id, storageStats);

  return (
    <AccountSettingsView
      initialUser={user}
      initialPreferences={preferences}
      initialUsage={usage}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center p-8 text-xs text-muted-foreground">
          Loading account settings...
        </div>
      }
    >
      <SettingsPageLoader />
    </Suspense>
  );
}
