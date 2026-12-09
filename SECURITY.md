# CineVerse Security Policy & Architecture

## Overview
CineVerse is a Next.js 16 + PostgreSQL (Neon / Prisma) 3D cinema demo booking application with an administrative RBAC/MFA console (`/admin`). All reservations are explicitly demo-only; no real payment processing is active.

## Core Security Controls

### 1. Authentication, Sessions & RBAC
- **Password Hashing:** `bcryptjs` with cost factor `12` (`src/lib/server/auth.ts`) and dummy-hash comparison on unknown login emails to mitigate timing-based account enumeration.
- **Session Cookies:** HMAC-SHA256 signed opaque tokens (`httpOnly`, `sameSite=lax`, `secure` in production, `crypto.timingSafeEqual` verification) stored hashed in PostgreSQL (`UserSession` / `GuestSession`).
- **Fail-Closed Secret Enforcement:** `CINEVERSE_SESSION_SECRET` is required on Vercel (`VERCEL=1`), failing closed rather than falling back to a default secret (`src/lib/server/session.ts`).
- **RBAC & MFA:** Server-side role checks (`CUSTOMER`, `STAFF`, `MANAGER`, `SUPER_ADMIN`) on every `/api/admin/**` route (`src/lib/server/rbac.ts`), with mandatory TOTP MFA (`src/lib/server/mfa.ts`) for privileged admin accounts and automatic session revocation on account suspension.

### 2. Booking Integrity & Anti-Tampering
- **Schema Validation & Strictness:** `Zod` validation on all API inputs; `ConfirmBookingSchema.strict()` rejects unexpected client fields such as price or total overrides.
- **Authoritative Server Pricing:** All monetary amounts are stored as integer paise (`pricePaise`, `subtotalPaise`, `totalPaise`) and computed server-side from `ScreeningSeat` / `Seat` records.
- **Transactional Seat Holds & Double-Booking Prevention:** Atomic Prisma `$transaction` writes with unique constraints on `(screeningId, seatId)` / `SeatHold` ownership and expiry checks.
- **Idempotency & IDOR Protection:** `idempotencyKey` prevents duplicate bookings; booking retrieval requires matching `guestSessionId`, `userId`, or hashed `accessToken`.
- **Opaque QR Verification:** Ticket QR codes encode `/api/tickets/verify?token=<opaqueToken>` without customer PII; redemption in `/api/admin/tickets/redeem` is atomic to prevent duplicate admission.

### 3. Distributed Rate Limiting & Request Limits
- **PostgreSQL-Backed Rate Limiting:** `checkDistributedRateLimit` (`src/lib/server/rateLimit.ts`) and `checkEmailRecipientRateLimit` (`src/lib/server/email.ts`) use the indexed PostgreSQL `AuditLog` table (`@@index([eventType, createdAt])`) with SHA-256 hashed IP/email keys so limits apply across Vercel serverless instances without extra paid services.
- **Payload Size Limits:** `readJsonWithLimit` enforces strict request body limits (`16 KB`–`32 KB`, returning `413 Payload Too Large`) on public write endpoints (`/api/auth/login`, `/api/admin/mfa`, `/api/holds`, `/api/bookings`).
- **CSRF & SSRF Prevention:** `verifySameOrigin` validates `Origin`/`Referer` on state-changing routes; `isSafeMediaUrl` restricts admin movie media/HLS URLs to safe relative paths or public HTTPS URLs.

### 4. Production HTTP Security Headers
Configured in `next.config.mjs`:
- `Content-Security-Policy` (restricting `default-src`, `object-src 'none'`, `frame-ancestors 'none'`, while supporting WebGL/WASM, HLS `blob:` media/workers, QR `data:` images, and PDF `blob:` downloads)
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=()`

### 5. Secrets & Credentials Management
- Local secrets (`.env`), `.performance/` reports, `*.sql`, and `*backup*.json` are excluded from Git via `.gitignore`.
- Database (`DATABASE_URL`, `DIRECT_URL`), Gmail SMTP (`GMAIL_SMTP_USER`, `GMAIL_SMTP_APP_PASSWORD`), session (`CINEVERSE_SESSION_SECRET`), ticket (`CINEVERSE_TICKET_HMAC_SECRET`), and cron (`CRON_SECRET`) credentials are strictly server-side.
- `/api/cron/email-outbox` enforces timing-safe Bearer `CRON_SECRET` authentication.

## Credential Rotation & Incident Response
If any `.env` credential (Neon password, Gmail App Password, `CINEVERSE_SESSION_SECRET`, `CRON_SECRET`) is ever suspected exposed, rotate it immediately in Neon Console / Google Account App Passwords / Vercel Environment Variables and redeploy.
