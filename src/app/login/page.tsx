import { Suspense } from "react";
import Link from "next/link";
import { LoginForm } from "@/components/auth/auth-forms";
import { AuthShell } from "@/components/auth/auth-shell";

export default function LoginPage() {
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to sync conversations, generated artwork, and settings across devices."
      footer={
        <span>
          New to AISTA?{" "}
          <Link
            href="/signup"
            className="font-medium text-brand-accent hover:underline"
          >
            Create an account
          </Link>
        </span>
      }
    >
      <Suspense
        fallback={
          <div className="py-8 text-center text-xs text-muted-foreground">
            Loading sign-in form...
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
