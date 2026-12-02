import { Suspense } from "react";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { AuthShell } from "@/components/auth/auth-shell";

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Set a strong password for your AISTA account."
      footer={
        <Link
          href="/login"
          className="font-medium text-brand-accent hover:underline"
        >
          Back to sign in
        </Link>
      }
    >
      <Suspense
        fallback={
          <div className="py-8 text-center text-xs text-muted-foreground">
            Verifying reset session...
          </div>
        }
      >
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
