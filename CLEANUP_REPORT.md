# CineVerse Final Codebase Cleanup Report

**Date:** 2026-12-09  
**Recovery Checkpoint:** `8dc0ea4` (`recovery/pre-cleanup-20261209`)  

---

## 1. Deleted Files & Assets

### Unused Public Assets (~116 MB freed)
| Path | Reason |
|---|---|
| `public/file.svg`, `public/globe.svg`, `public/next.svg`, `public/vercel.svg`, `public/window.svg` | Unused Next.js starter template SVGs; zero references in `src/`. |
| `public/Streams/kalki/` (67.16 MB) | Obsolete HLS manifest & `.ts` segments for removed *Kalki* movie. Active catalogue uses `doomsday`, `ramayana`, and `king`. |
| `public/videos/doomsday-preview.mp4`, `doomsday-trailer.mp4`, `ramayana-preview.mp4`, `ramayana-trailer.mp4`, `kalki-preview.mp4`, `kalki-trailer.mp4`, `kalki-fallback.webp` (49.03 MB) | Obsolete unsegmented `.mp4` trailers and removed *Kalki* fallback image; trailers stream via HLS (`/streams/<movie>/master.m3u8`). Active fallback images (`*-fallback.webp`, `king-card.webp`) preserved. |
| `public/backdrops/animal.webp`, `dune-part-two.webp`, `kalki.webp` | Unused experimental backdrop images (`doomsday.webp` preserved for admin form default). |
| `public/posters/poster-23.webp` | Unused poster file not referenced in `src/data/posters.ts`. |

---

## 2. Removed Dead Code
- **`src/lib/server/auth.ts`** (-70 lines): Removed unused `VerificationTokenType` import and discontinued customer verification/session helpers (`revokeOtherUserSessions`, `createVerificationToken`, `consumeVerificationToken`) while retaining all admin login, session creation/resolution/rotation, password hashing, and cookie helpers.

---

## 3. Dependency Audit
- Executed `npm uninstall vite vitest --legacy-peer-deps` (`package.json` currently has **20** runtime dependencies and **12** devDependencies; `node --test` is used for all integration tests).
- Preserved all runtime dependencies required by Next.js 16, Prisma, Three.js / R3F / `three-mesh-bvh`, GSAP, `hls.js`, Nodemailer, `jsPDF` (lazy-loaded), `qrcode`, `bcryptjs`, `zod`, and `playwright-core`.

---

## 4. Database Models Retained Without Destructive Changes
No database tables, columns, migration history, or records were dropped. The following schema models from earlier customer-account phases remain unused by the simplified guest booking flow and are intentionally preserved for schema/migration continuity:
- `OAuthAccount`, `VerificationToken`, `WatchlistItem`, `NotificationPreference` (plus optional `User` customer fields).
- All active models (`Movie`, `Auditorium`, `Seat` [250], `Screening`, `ScreeningSeat`, `SeatHold`, `Booking`, `BookingItem`, `Ticket`, `GuestSession`, `User`, `UserSession`, `AuditLog`, `CinemaSettings`) remain intact.

---

## 5. Before vs. After Metrics

| Metric | Before (`8dc0ea4`) | After Cleanup | Change |
|---|---:|---:|---|
| Tracked files (`git ls-files`) | `424` | `338` | **-86 files** |
| Tracked repository asset/code size | `259,763,770` bytes (`247.73 MB`) | `150,269,728` bytes (`143.31 MB`) | **-104.42 MB (-42.1%)** |
| `src/` TypeScript files (`.ts`/`.tsx`) | `54` | `54` | Unchanged |
| `src/` TypeScript line count | `11,559` | `11,489` | **-70 lines** |
| Production JS chunks (`.next/static/chunks`) | `66` files (`3,652,503` B raw / `1,090,512` B gzip) | `66` files (`3,652,503` B raw / `1,090,512` B gzip) | Unchanged |

---

## 6. Final Regression Verification
- **`npm run lint`:** 0 errors, 0 warnings.
- **`npx tsc --noEmit`:** 0 errors.
- **`npm run build`:** Passed (`28/28` routes).
- **Integration Tests (`tests/booking.integration.test.mjs` + `tests/phase4_admin.integration.test.mjs`, isolated DB):** **10/10 passed**.
- **Security Hardening Checks (`verify_security_hardening.mjs`):** Passed (CSP, HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `413` body size limit, `403` CSRF, `401` cron).
- **3-Movie E2E Browser Flow (`doomsday`, `ramayana`, `king`):** All 3 movies completed seat selection, Seat POV, `201` confirmation, and PDF ticket download with `0` page/CSP errors; distributed email rate limiter (`5 / 15 min`) verified live (`CONFIRMATION_EMAIL_RATE_LIMITED` + `CONFIRMATION_EMAIL_PENDING` queued for retry).

---

## 7. Intentionally Retained Files & Known Limitations
- Retained `scripts/performance-*.mjs`, `tests/*.test.mjs`, `SECURITY.md`, `SECURITY_AUDIT_REPORT.md`, `API_DOCUMENTATION.md`, and `README.md`.
- `.env`, `.performance/`, `*.sql`, and `*backup*.json` remain excluded from Git via `.gitignore`.
- No GitHub push or Vercel deployment was performed.
