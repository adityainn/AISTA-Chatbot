import { Suspense } from "react";
import Link from "next/link";
import { SignupForm } from "@/components/auth/auth-forms";
import { AuthShell } from "@/components/auth/auth-shell";

export default function SignupPage() {
  return (
    <AuthShell
      title="Create your AISTA account"
      subtitle="Unlock cloud conversation sync, private image storage, and personalized defaults."
      footer={
        <span>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-brand-accent hover:underline"
          >
            Sign in
          </Link>
        </span>
      }
    >
      <Suspense
        fallback={
          <div className="py-8 text-center text-xs text-muted-foreground">
            Loading registration form...
          </div>
        }
      >
        <SignupForm />
      </Suspense>
    </AuthShell>
  );
}
