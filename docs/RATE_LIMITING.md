# AISTA — Distributed Rate Limiting & Usage Accounting

Implemented in [src/lib/security/distributed-quota.ts](../src/lib/security/distributed-quota.ts) using **Upstash Redis** (`@upstash/redis`, `@upstash/ratelimit`).

## 1. Protected Quota Layers

| Scope | Control | Env Variable (Configurable Default) | Window / Reset |
| :--- | :--- | :--- | :--- |
| Per-User Chat RPM | `@upstash/ratelimit` sliding window | `AISTA_UPSTASH_CHAT_RPM` (`20`) | 1 minute |
| Global Chat RPM | `@upstash/ratelimit` sliding window | `AISTA_UPSTASH_GLOBAL_CHAT_RPM` (`120`) | 1 minute |
| Per-User Daily Chat Cap | Atomic Redis `INCR` + `EXPIRE` | `AISTA_UPSTASH_DAILY_CHAT_CAP` (`200`) | 00:00 UTC |
| Chat Concurrency | Atomic Redis semaphore (TTL `180s`) | `3` concurrent streams/subject | On stream finish/abort |
| Per-User Image RPM | `@upstash/ratelimit` sliding window | `AISTA_UPSTASH_IMAGE_RPM` (`10`) | 1 minute |
| Global Image RPM | `@upstash/ratelimit` sliding window | `AISTA_UPSTASH_GLOBAL_IMAGE_RPM` (`40`) | 1 minute |
| Per-User Daily Image Cap | Atomic Redis `INCR` + `EXPIRE` | `min(CLOUDFLARE_DAILY_IMAGE_CAP, AISTA_UPSTASH_DAILY_IMAGE_CAP)` (`25`) | 00:00 UTC |
| Image Concurrency | Atomic Redis semaphore (TTL `90s`) | `2` concurrent images/subject | On completion/abort |
| Intent Routing RPM | `@upstash/ratelimit` sliding window | `40` RPM | 1 minute |

## 2. Reservation, Reconciliation & Rollback Lifecycle

1. **Pre-Execution Lease:** Routes call `acquireDistributedQuotaLease()` using `user:${user.id}` when authenticated (or `ip:${clientIp}` in local dev guest mode).
2. **Pre-Dispatch Failure Rollback:** If upstream fails before inference (`MISSING_CREDENTIALS`, `INVALID_CREDENTIALS`, `INVALID_INPUT`, pre-flight `ABORTED`), `rollbackDaily()` decrements the reserved daily counter and `releaseSlot()` frees the concurrency slot.
3. **Idempotent Usage Reconciliation:** `reconcileUsageEvent()` uses `SET aista:rec:${requestId} 1 NX EX 3600` in Upstash Redis so retried callbacks cannot double-count requests, provider-reported input/output tokens, or estimated Cloudflare Neurons. Verified user events are also appended to PostgreSQL `public.usage_events`.
4. **Honest Measurement Classification:** Token counts are recorded as `provider_reported` when returned by Groq; image Neurons are explicitly tagged `estimated` using Cloudflare model pricing formulas; missing metrics remain `unavailable` rather than fabricated.

## 3. Fail-Closed Production Guarantee

When `NODE_ENV === "production"`, missing Upstash configuration or Redis connectivity failures throw HTTP `503 PROVIDER_UNAVAILABLE` rather than falling back to unrestricted local memory. Single-process in-memory limiters remain active only for local development/unit tests without Redis configured.
