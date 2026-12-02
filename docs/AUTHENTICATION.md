# AISTA — Authentication Architecture

AISTA integrates **Supabase Auth** with **Next.js `16.4.6` App Router**, cookie-based SSR session management (`@supabase/ssr`), Next.js `proxy.ts`, and `cacheComponents: true` compliance.

## 1. Core Modules

- [src/lib/supabase/config.ts](../src/lib/supabase/config.ts) — Reads `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` cleanly and provides `sanitizeRedirectPath()` to block open-redirect attacks (`//evil.com`, `https://`, `\`, control chars).
- [src/lib/supabase/client.ts](../src/lib/supabase/client.ts) — Browser singleton using `createBrowserClient()`.
- [src/lib/supabase/server.ts](../src/lib/supabase/server.ts) — Request-scoped server client (`createSupabaseServerClient()`) backed by Next.js async `cookies()` `getAll`/`setAll`, plus optional admin client (`createSupabaseAdminClient()`, initialized only if privileged server keys exist).
- [src/lib/supabase/auth.ts](../src/lib/supabase/auth.ts) — Server-side Data Access Layer (`getVerifiedServerAuth()`, `requireAuthenticatedPageUser()`, `requireApiAuthenticatedUser()`, `ensureUserProfileBootstrap()`). Always verifies identity via `supabase.auth.getUser()`, never trusting client-supplied `userId` payloads or unverified cookies.
- [src/proxy.ts](../src/proxy.ts) — Next.js 16 Proxy convention refreshing auth cookies across navigations, enforcing `/login?next=...` redirects on protected routes (`/settings`, `/account`), and redirecting already-authenticated users off `/login` and `/signup`.

## 2. Authentication Routes & Flows

- **`/login`** ([src/app/login/page.tsx](../src/app/login/page.tsx)) — Email & password sign-in with handling for invalid credentials and unconfirmed emails (including *Resend verification email*).
- **`/signup`** ([src/app/signup/page.tsx](../src/app/signup/page.tsx)) — Registration with Zod password strength rules, display name capture, email verification instructions, and auto-provisioning support.
- **`/forgot-password`** ([src/app/forgot-password/page.tsx](../src/app/forgot-password/page.tsx)) — Password recovery email trigger redirecting to `/auth/callback?next=/reset-password`.
- **`/reset-password`** ([src/app/reset-password/page.tsx](../src/app/reset-password/page.tsx)) — Recovery session check and password update via `supabase.auth.updateUser({ password })`.
- **`/auth/callback`** ([src/app/auth/callback/route.ts](../src/app/auth/callback/route.ts)) — PKCE `?code=...` exchange (`exchangeCodeForSession`) and `?token_hash=...&type=...` verification (`verifyOtp`), profile bootstrap, and sanitized redirect.
- **`/auth/signout`** & **`/api/auth/session`** — Server-side cookie sign-out and verified session inspection (`Cache-Control: no-store`).

*(Nonfunctional OAuth buttons are intentionally omitted until OAuth client secrets are configured.)*

## 3. Supabase Redirect URL Setup

Add the following redirect URLs in **Supabase Dashboard -> Authentication -> URL Configuration**:

- Site URL: `http://localhost:3000`
- Allowed Redirect URLs: `http://localhost:3000/auth/callback`, `http://localhost:3000/reset-password`
