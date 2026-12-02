import { Suspense } from "react";
import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";
import { AuthShell } from "@/components/auth/auth-shell";

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your registered email address and we will send a secure recovery link."
      footer={
        <span>
          Remembered your password?{" "}
          <Link
            href="/login"
            className="font-medium text-brand-accent hover:underline"
          >
            Back to sign in
          </Link>
        </span>
      }
    >
      <Suspense
        fallback={
          <div className="py-8 text-center text-xs text-muted-foreground">
            Loading recovery form...
          </div>
        }
      >
        <ForgotPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
