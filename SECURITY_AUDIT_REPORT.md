# CineVerse Final Security Audit Report

**Audit Date:** 2026-12-09  
**Baseline Commit / Tag:** `f5b3cc2` (`final/cineverse-verified-20261209`)  
**Scope:** Full-stack Next.js 16, Prisma/Neon PostgreSQL, Gmail SMTP outbox, 3D WebGL/HLS booking flow, and `/admin` RBAC/MFA surface.

---

## 1. Security Scanning Results

| Scanner | Status | Result / Notes |
|---|---|---|
| **`npm audit`** | **Executed** | `0 critical`, `4 high` (all inside dev/CLI `@prisma/config` → `deepmerge-ts`, `effect`, `prisma@6.19.3`; fix requires major Prisma upgrade). `0` runtime bundle critical/high issues. |
| **Git History Secret Scan** | **Executed** | `git log --all --stat -- .env*` and `git log -S` against Neon/Gmail secrets returned **0 matches**. |
| **Custom Security Regression Suite** | **Executed** | Verified HTTP security headers, `413 Payload Too Large`, `403` cross-origin CSRF rejection, and `401` unauthenticated `/api/cron/email-outbox`. |
| **Playwright CSP & 3-Movie E2E** | **Executed** | Verified `doomsday`, `ramayana`, and `king` under active CSP with **0 `pageerror`s**, **0 CSP errors**, PDF downloads, and Gmail SMTP delivery. |
| **Gitleaks** | **Unavailable** | `gitleaks` CLI not installed in environment; Docker Desktop daemon not running. |
| **Semgrep** | **Unavailable** | `semgrep` CLI not installed in environment; Docker Desktop daemon not running. |
| **CodeQL** | **Unavailable** | `codeql` CLI not installed in environment. |
| **Trivy** | **Unavailable** | `trivy` CLI not installed in environment; Docker Desktop daemon not running. |
| **OWASP ZAP** | **Unavailable** | `zap.bat` / `zaproxy` not installed and Docker Desktop daemon not running (`npipe:////./pipe/dockerDesktopLinuxEngine` unavailable). |

---

## 2. Remediated Vulnerabilities & Hardening Applied

1. **Missing Production HTTP Security Headers (High)**
   - **Finding:** `next.config.mjs` previously set only `Cache-Control` headers for static asset directories, omitting `Content-Security-Policy`, `HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy`.
   - **Remediation:** Added full security headers to `next.config.mjs` for `/:path*`, verified compatible with Three.js WebGL/WASM, `hls.js` workers/media, GSAP, QR data URLs, and jsPDF `blob:` downloads.

2. **In-Memory Rate Limiting Not Shared Across Serverless Instances (High)**
   - **Finding:** `src/lib/server/rateLimit.ts` and `src/lib/server/email.ts` used process-local `Map` buckets, which reset across Vercel serverless cold starts and parallel lambda instances.
   - **Remediation:** Added `checkDistributedRateLimit` (backed by Neon PostgreSQL `AuditLog` with hashed client IPs) on `/api/auth/login`, `/api/admin/mfa`, `/api/holds`, and `/api/bookings`, and migrated `checkEmailRecipientRateLimit` in `email.ts` to PostgreSQL `AuditLog` (`CONFIRMATION_EMAIL_RATE:<sha256>`).

3. **Unbounded JSON Request Body Parsing (Medium)**
   - **Finding:** Public write routes called `await req.json()` without checking payload size.
   - **Remediation:** Added `readJsonWithLimit` (`16 KB`–`32 KB`, returning `413 Payload Too Large`) to `/api/auth/login`, `/api/admin/mfa`, `/api/holds`, and `/api/bookings`.

4. **Fallback Session Secret Guard on Vercel (Medium)**
   - **Finding:** `getSessionSecret()` in `src/lib/server/session.ts` fell back to a literal dev string if `CINEVERSE_SESSION_SECRET` was unset.
   - **Remediation:** Enforced fail-closed error when `VERCEL === "1"` and `CINEVERSE_SESSION_SECRET` is missing.

5. **Git Exclusion of Sensitive Artifacts (Low)**
   - **Remediation:** Added `.performance/`, `*.sql`, and `*backup*.json` to `.gitignore` alongside `.env*`.

---

## 3. Verified Security Controls

- **Booking Security:** `ConfirmBookingSchema.strict()`, Prisma parameterized queries, `verifySameOrigin` CSRF checks, guest/user/accessToken IDOR checks, atomic seat hold ownership & concurrency locking, server-side integer paise calculation, idempotency keys, opaque QR verification (`/api/tickets/verify`), and atomic ticket redemption (`/api/admin/tickets/redeem`).
- **Admin Security:** Server-side `requireAdminPermission` across `/api/admin/**`, mandatory TOTP MFA (`mfaVerified`) for privileged roles, privilege escalation prevention, bcryptjs + timing-safe dummy hash login, and distributed login/MFA brute-force throttling.
- **Credentials & Privacy:** No database, SMTP, session, or cron secrets in client bundles, Git history, or API error responses.

---

## 4. Remaining Risks & Limitations

1. **Unavailable External Scanners:** `gitleaks`, `semgrep`, `codeql`, `trivy`, and `OWASP ZAP` could not be executed locally because their CLIs are not installed and Docker Desktop daemon is not running. Running them in CI/GitHub Actions is recommended before any public launch.
2. **Prisma CLI Transitive Advisories (`npm audit`):** 4 `high` findings in `@prisma/config` / `deepmerge-ts` / `effect` (`prisma@6.19.3` dev-time CLI) remain unpatched without a breaking major Prisma upgrade.
3. **CSP `'unsafe-inline'` in `script-src`:** Required by Next.js App Router inline hydration scripts unless migrated to per-request nonce middleware.
4. **Vercel Hobby Cron Cadence:** Failed `after()` email dispatches are retried at the daily `0 2 * * *` Hobby cron schedule.
5. **Credential Hygiene Note:** Gmail SMTP and Neon credentials were provided in local `.env` during development; rotate them before public production deployment.

---

## 5. Final Verification Results

- **ESLint (`npm run lint`):** 0 errors, 0 warnings.
- **TypeScript (`npx tsc --noEmit`):** 0 errors.
- **Production Build (`npm run build`):** Passed (`28/28` routes).
- **Security Hardening Checks (`verify_security_hardening.mjs`):** Passed (headers, `413`, `403` CSRF, `401` cron).
- **Regression Integration Tests (Isolated Local DB):** **10/10 passed** (`tests/booking.integration.test.mjs` + `tests/phase4_admin.integration.test.mjs`).
- **3-Movie Browser Verification (Neon + Gmail SMTP under CSP):**
  - `doomsday`: `CV-DEMO-C62F0D`, PDF `CineVerse-CV-DEMO-C62F0D.pdf`, `emailSent: true`, `pageErrors: 0`
  - `ramayana`: `CV-DEMO-70D237`, PDF `CineVerse-CV-DEMO-70D237.pdf`, `emailSent: true`, `pageErrors: 0`
  - `king`: `CV-DEMO-416521`, PDF `CineVerse-CV-DEMO-416521.pdf`, `emailSent: true`, `pageErrors: 0`
