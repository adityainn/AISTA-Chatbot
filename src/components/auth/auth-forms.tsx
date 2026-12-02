"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Mail,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import {
  getAuthSiteOrigin,
  sanitizeRedirectPath,
} from "@/lib/supabase/config";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  forgotPasswordSchema,
  loginSchema,
  PASSWORD_RULES,
  resetPasswordSchema,
  signupSchema,
} from "@/lib/validation/auth";
import { cn } from "@/lib/utils";

interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  error?: string;
}

function AuthInputField({ id, label, error, className, ...props }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-medium text-foreground"
      >
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(
          "h-10 w-full rounded-lg border bg-surface-elevated px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none",
          error ? "border-destructive" : "border-border",
          className
        )}
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface PasswordFieldProps extends Omit<FieldProps, "type"> {
  showChecklist?: boolean;
  value: string;
}

function PasswordInputField({
  id,
  label,
  error,
  showChecklist = false,
  value,
  ...props
}: PasswordFieldProps) {
  const [visible, setVisible] = React.useState(false);

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-medium text-foreground"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(
            "h-10 w-full rounded-lg border bg-surface-elevated pr-10 pl-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none",
            error ? "border-destructive" : "border-border"
          )}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {visible ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      {showChecklist ? (
        <ul className="mt-1.5 space-y-1" aria-label="Password requirements">
          {PASSWORD_RULES.map((rule) => {
            const passed = rule.test(value);
            return (
              <li
                key={rule.id}
                className={cn(
                  "flex items-center gap-1.5 text-[11px]",
                  passed ? "text-brand-accent" : "text-muted-foreground"
                )}
              >
                <Check className="size-3 shrink-0" aria-hidden="true" />
                <span>{rule.label}</span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function StatusAlert({
  kind,
  message,
  children,
}: {
  kind: "error" | "success" | "info";
  message: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={cn(
        "rounded-xl border px-3.5 py-3 text-xs leading-relaxed",
        kind === "error"
          ? "border-destructive/40 bg-destructive/10 text-foreground"
          : kind === "success"
            ? "border-brand-accent/40 bg-brand-accent/10 text-foreground"
            : "border-border bg-surface-elevated text-muted-foreground"
      )}
    >
      <div className="flex items-start gap-2.5">
        {kind === "error" ? (
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
        ) : kind === "success" ? (
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-accent" aria-hidden="true" />
        ) : (
          <Mail className="mt-0.5 size-4 shrink-0 text-brand-accent" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <p>{message}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshSession, supabaseConfigured } = useAuth();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(() => {
    const paramErr = searchParams.get("error");
    if (paramErr === "auth_not_configured") {
      return "Supabase authentication is not configured in .env.local.";
    }
    return paramErr;
  });
  const [needsEmailVerify, setNeedsEmailVerify] = React.useState(false);
  const [resendMessage, setResendMessage] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "/");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setResendMessage(null);
    setNeedsEmailVerify(false);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrs[key]) nextErrs[key] = issue.message;
      }
      setFieldErrors(nextErrs);
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase || !supabaseConfigured) {
      setFormError(
        "Supabase credentials are missing. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local."
      );
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes("email not confirmed")) {
          setNeedsEmailVerify(true);
          setFormError(
            "Your email address is not verified yet. Check your inbox or resend the verification email below."
          );
        } else {
          setFormError("Invalid email or password. Please try again.");
        }
        return;
      }

      await refreshSession();
      router.replace(nextPath);
      router.refresh();
    } catch {
      setFormError("Unable to reach authentication service. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !email.trim()) return;
    setResendMessage(null);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: {
        emailRedirectTo: `${getAuthSiteOrigin()}/auth/callback?next=${encodeURIComponent(nextPath)}`,
      },
    });
    if (error) {
      setFormError(error.message);
      return;
    }
    setResendMessage("Verification link sent. Check your inbox and spam folder.");
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {formError ? (
        <StatusAlert kind="error" message={formError}>
          {needsEmailVerify ? (
            <button
              type="button"
              onClick={() => void handleResendVerification()}
              className="text-xs font-medium text-brand-accent underline underline-offset-2 hover:opacity-90"
            >
              Resend verification email
            </button>
          ) : null}
        </StatusAlert>
      ) : null}

      {resendMessage ? <StatusAlert kind="success" message={resendMessage} /> : null}

      <AuthInputField
        id="login-email"
        label="Email address"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldErrors.email}
        disabled={submitting}
      />

      <div className="space-y-1">
        <PasswordInputField
          id="login-password"
          label="Password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          disabled={submitting}
        />
        <div className="flex justify-end pt-1">
          <Link
            href="/forgot-password"
            className="text-xs text-muted-foreground transition-colors hover:text-brand-accent"
          >
            Forgot password?
          </Link>
        </div>
      </div>

      <Button type="submit" className="w-full h-10" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            <span>Signing in...</span>
          </>
        ) : (
          <span>Sign in</span>
        )}
      </Button>
    </form>
  );
}

export function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshSession, supabaseConfigured } = useAuth();

  const [displayName, setDisplayName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [verificationEmailSentTo, setVerificationEmailSentTo] = React.useState<
    string | null
  >(null);
  const [resendStatus, setResendStatus] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "/");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setResendStatus(null);

    const parsed = signupSchema.safeParse({
      displayName,
      email,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      const nextErrs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrs[key]) nextErrs[key] = issue.message;
      }
      setFieldErrors(nextErrs);
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase || !supabaseConfigured) {
      setFormError(
        "Supabase credentials are missing. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local."
      );
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: {
            display_name: parsed.data.displayName,
          },
          emailRedirectTo: `${getAuthSiteOrigin()}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });

      if (error) {
        setFormError(error.message);
        return;
      }

      // If identities is empty on existing confirmed account, Supabase prevents enumeration safely
      if (data.session) {
        await refreshSession();
        router.replace(nextPath);
        router.refresh();
        return;
      }

      setVerificationEmailSentTo(parsed.data.email);
    } catch {
      setFormError("Unable to create account right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !verificationEmailSentTo) return;
    setResendStatus(null);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: verificationEmailSentTo,
      options: {
        emailRedirectTo: `${getAuthSiteOrigin()}/auth/callback?next=${encodeURIComponent(nextPath)}`,
      },
    });
    if (error) {
      setResendStatus(error.message);
      return;
    }
    setResendStatus("Verification email resent cleanly.");
  };

  if (verificationEmailSentTo) {
    return (
      <div className="space-y-4">
        <StatusAlert
          kind="success"
          message={`We sent a verification link to ${verificationEmailSentTo}. Open the link in your email to activate your AISTA account and sync across devices.`}
        />
        {resendStatus ? <StatusAlert kind="info" message={resendStatus} /> : null}
        <div className="flex flex-col gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => void handleResend()}
          >
            Resend verification email
          </Button>
          <Link
            href="/login"
            className="inline-flex h-9 w-full items-center justify-center rounded-lg text-xs font-medium text-brand-accent hover:underline"
          >
            Go to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {formError ? <StatusAlert kind="error" message={formError} /> : null}

      <AuthInputField
        id="signup-name"
        label="Display name"
        type="text"
        autoComplete="name"
        placeholder="Aditya Kumar"
        value={displayName}
        onChange={(e) => setDisplayName(e.target.value)}
        error={fieldErrors.displayName}
        disabled={submitting}
      />

      <AuthInputField
        id="signup-email"
        label="Email address"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldErrors.email}
        disabled={submitting}
      />

      <PasswordInputField
        id="signup-password"
        label="Password"
        autoComplete="new-password"
        placeholder="Create a strong password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={fieldErrors.password}
        showChecklist
        disabled={submitting}
      />

      <PasswordInputField
        id="signup-confirm"
        label="Confirm password"
        autoComplete="new-password"
        placeholder="Re-enter your password"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        error={fieldErrors.confirmPassword}
        disabled={submitting}
      />

      <Button type="submit" className="w-full h-10" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            <span>Creating account...</span>
          </>
        ) : (
          <span>Create account</span>
        )}
      </Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const { supabaseConfigured } = useAuth();
  const [email, setEmail] = React.useState("");
  const [fieldError, setFieldError] = React.useState<string | undefined>();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitted, setSubmitted] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(undefined);
    setFormError(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase || !supabaseConfigured) {
      setFormError("Authentication service is not configured.");
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        parsed.data.email,
        {
          redirectTo: `${getAuthSiteOrigin()}/auth/callback?next=/reset-password`,
        }
      );

      if (error) {
        setFormError(error.message);
        return;
      }

      setSubmitted(true);
    } catch {
      setFormError("Unable to send recovery email right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="space-y-4">
        <StatusAlert
          kind="success"
          message="If an account matches that email address, a password recovery link has been sent. Open it on this browser to choose a new password."
        />
        <Link
          href="/login"
          className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-border bg-surface-elevated text-xs font-medium text-foreground hover:bg-accent"
        >
          Return to sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {formError ? <StatusAlert kind="error" message={formError} /> : null}

      <AuthInputField
        id="forgot-email"
        label="Email address"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldError}
        disabled={submitting}
      />

      <Button type="submit" className="w-full h-10" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            <span>Sending recovery link...</span>
          </>
        ) : (
          <span>Send recovery email</span>
        )}
      </Button>
    </form>
  );
}

export function ResetPasswordForm() {
  const router = useRouter();
  const { user, loading, refreshSession, supabaseConfigured } = useAuth();
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const nextErrs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrs[key]) nextErrs[key] = issue.message;
      }
      setFieldErrors(nextErrs);
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase || !supabaseConfigured) {
      setFormError("Authentication service is not configured.");
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });
      if (error) {
        setFormError(error.message);
        return;
      }
      await refreshSession();
      setDone(true);
    } catch {
      setFormError("Unable to update password. Request a fresh recovery link and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="space-y-4">
        <StatusAlert
          kind="success"
          message="Your password has been updated cleanly."
        />
        <Button
          type="button"
          className="w-full h-10"
          onClick={() => {
            router.replace("/");
            router.refresh();
          }}
        >
          Continue to AISTA
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {!loading && !user ? (
        <StatusAlert
          kind="info"
          message="Open the password recovery link sent to your email to verify your reset session before setting a new password."
        />
      ) : null}

      {formError ? <StatusAlert kind="error" message={formError} /> : null}

      <PasswordInputField
        id="reset-password"
        label="New password"
        autoComplete="new-password"
        placeholder="Enter new password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={fieldErrors.password}
        showChecklist
        disabled={submitting}
      />

      <PasswordInputField
        id="reset-confirm"
        label="Confirm new password"
        autoComplete="new-password"
        placeholder="Confirm new password"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        error={fieldErrors.confirmPassword}
        disabled={submitting}
      />

      <Button
        type="submit"
        className="w-full h-10"
        disabled={submitting || (!loading && !user)}
      >
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            <span>Updating password...</span>
          </>
        ) : (
          <span>Update password</span>
        )}
      </Button>
    </form>
  );
}
