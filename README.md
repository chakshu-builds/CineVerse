# CINEVERSE

> An immersive 3D luxury cinema ticket booking platform built with Next.js 16, Three.js / React Three Fiber, HLS streaming, PostgreSQL (Neon + Prisma), Nodemailer Gmail SMTP, and an RBAC/MFA-protected Cinema Management Admin Console.

*(All reservations in CineVerse are **demo reservations**; no real payment gateway is active.)*

---

## Screenshots

### Desktop Experience (1440×900)
| Homepage & HLS Hero | Interactive 3D Auditorium (250 Seats) |
|---|---|
| ![CineVerse Desktop Hero](docs/screenshots/desktop-home.png) | ![CineVerse Desktop 3D Auditorium](docs/screenshots/desktop-theatre.png) |

### Mobile Experience (390×844)
| Mobile Hero | Mobile 3D Auditorium |
|---|---|
| ![CineVerse Mobile Hero](docs/screenshots/mobile-home.png) | ![CineVerse Mobile 3D Auditorium](docs/screenshots/mobile-theatre.png) |

---

## Features & Technology Stack

- **Cinematic Opening & HLS Hero:** GSAP-animated countdown and velvet curtain reveal (`OpeningSequence`), adaptive HLS trailer streaming (`hls.js`) with crossfading dual video layers across featured films (*Avengers: Doomsday*, *Ramayana*, *KING*).
- **Interactive 3D Auditorium:** 250 individual Blender-exported seats (`CineVerse_Web.glb` + `seats.json`) with spatial Z-zone `InstancedMesh` batching, `three-mesh-bvh` accelerated raycasting, Main Floor / Balcony / Royal Lounge presets, individual seat POV camera transitions (`Preview View`), independent Royal Sofa occupant selection, live HLS trailer projection on `CINEMA_SCREEN`, and synchronized 2D accessible seat map fallback.
- **In-Theatre Floating Booking Flow:** Calendar date selector, showtime switcher (automatically releasing stale holds on switch), full-width cinema & language selectors, live 5-minute seat hold countdown, and customer contact inputs (`Full Name`, `Email`, `+91` mobile) inside the single floating booking card.
- **Transactional Booking Engine & Digital Tickets:** Atomic PostgreSQL seat holds, double-booking prevention, server-side integer-paise pricing, idempotency keys, opaque HMAC-signed QR verification tokens (`/api/tickets/verify`), and lazy-loaded PDF cinema pass generation (`jsPDF` + `qrcode`).
- **Durable Email Delivery:** PostgreSQL `AuditLog` transactional outbox + Next.js `after()` fast-path + Hobby-compatible Vercel Cron (`/api/cron/email-outbox`), delivering Burgundy & Porcelain White HTML confirmations with attached PDF tickets via Gmail SMTP (`nodemailer`).
- **Protected Admin Panel (`/admin`):** Role-based access control (`CUSTOMER`, `STAFF`, `MANAGER`, `SUPER_ADMIN`), mandatory TOTP MFA (`mfaVerified`), movie/screening/seat/reservation management, atomic QR ticket redemption scanner, analytics, safe CSV export, and immutable audit logs.

| Layer | Technologies |
|---|---|
| Frontend | Next.js `16.5.1` (App Router), React `19.3.1`, TypeScript `5`, Tailwind CSS `3.4`, GSAP `3.15`, Lucide Icons |
| 3D & Media | Three.js `0.187`, `@react-three/fiber`, `@react-three/drei`, `three-mesh-bvh`, `hls.js` |
| Backend & DB | PostgreSQL (Neon Cloud Serverless + PgBouncer), Prisma ORM `6.19.3`, Zod `4.6` |
| Email & Tickets | Nodemailer `10.6` (Gmail SMTP TLS 465), `jsPDF` `4.2` (dynamic import), `qrcode` |
| Testing & CI | Node `node:test`, Playwright Core, ESLint `9`, GitHub Actions (CI, Security, CodeQL) |

---

## System & Database Architecture

```mermaid
flowchart LR
  User["Browser (Next.js + R3F WebGL + hls.js)"] -->|HTTPS + Same-Origin CSRF| API["Next.js Route Handlers"]
  API -->|Pooled PgBouncer URL| Neon["Neon Cloud PostgreSQL"]
  API -->|Direct URL| Migrations["Prisma Migrate"]
  API -->|after() fast-path| Outbox["AuditLog Durable Outbox"]
  Cron["Vercel Cron (/api/cron/email-outbox)"] -->|Bearer CRON_SECRET| Outbox
  Outbox -->|TLS 465 + PDF/QR| Gmail["Gmail SMTP (Nodemailer)"]
```

### Database Schema (`prisma/schema.prisma`)
Normalized PostgreSQL models with foreign keys, unique constraints, and `(eventType, createdAt)` indexes:
- **Core Booking:** `Movie`, `Auditorium`, `Seat` (250 real seats), `Screening`, `ScreeningSeat`, `SeatHold`, `Booking`, `BookingItem`, `Ticket`, `GuestSession`, `CinemaSettings`.
- **Admin, Security & Durable Outbox:** `User`, `UserSession`, `AuditLog` (handles admin audit trails, distributed sliding-window rate limits, and `CONFIRMATION_EMAIL_*` outbox state transitions).
- **Retained Legacy Models (non-destructive continuity):** `OAuthAccount`, `VerificationToken`, `WatchlistItem`, `NotificationPreference`.

---

## 3D Seat Booking Workflow

1. **Select Movie:** Choose *Avengers: Doomsday*, *Ramayana*, or *KING* on `/` and click **Book Tickets** (`/book?movie=<slug>`).
2. **Select Screening & Seats:** Pick date, showtime, auditorium, and language in the floating card; select seats directly in the 3D auditorium (or 2D **Seat map**) and preview exact seat sightlines with **Preview View**.
3. **Hold & Contact Details:** Selected seats acquire a 5-minute atomic PostgreSQL hold (`POST /api/holds`); enter Full Name, Email Address, and `+91` Mobile Number.
4. **Confirm & Receive Digital Pass:** `POST /api/bookings` validates holds, recalculates integer-paise totals server-side, creates the booking + opaque QR ticket in one transaction, queues the Gmail SMTP PDF pass via `after()` + durable outbox, and displays **Download Ticket** immediately in-card.

---

## Before vs. After Performance Benchmarks

Measured on **Intel(R) UHD Graphics** (`31.0.101.4502`), Desktop `1440×900` (`dpr=1`) and Mobile `390×844` (`dpr=2`, touch enabled), Next.js `16.5.1` production server:

| Metric | Baseline | Final | Improvement |
|---|---:|---:|---|
| **Desktop 3D Renderer FPS** | `15` | **`63`** | **4.2× faster** |
| **Desktop rAF FPS** | `18.9` | **`38.0`** | **2.0× faster** |
| **Desktop 3D Draw Calls** | `1,137` | **`212`** | **-81.4%** |
| **Mobile 3D Renderer FPS** | `27` | **`80`** | **3.0× faster** |
| **Mobile 3D Draw Calls** | `497` | **`146`** | **-70.6%** |
| **Lighthouse Desktop Performance** | `79` | **`99`** | FCP `0.4s`, LCP `0.5s`, TBT `0ms` |
| **Lighthouse Mobile Performance** | `49` | **`90`** | LCP `22.1s → 2.6s`, **CLS `0.167 → 0`** |
| **Seat Availability API (median)** | `512.9 ms` (`9` queries) | **`173.5 ms`** (`1` query; `100 ms` on Neon) | **-66%** |

---

## Security Implementation

See [SECURITY.md](SECURITY.md) and [SECURITY_AUDIT_REPORT.md](SECURITY_AUDIT_REPORT.md) for complete details:
- **HTTP Security Headers (`next.config.mjs`):** `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`.
- **Distributed Rate Limiting & Payload Limits:** PostgreSQL-backed `checkDistributedRateLimit` (hashed client IPs), per-recipient email rate limiting (`5 / 15 min`), and `readJsonWithLimit` (`413 Payload Too Large`) across write endpoints.
- **Booking & Admin Protections:** `ConfirmBookingSchema.strict()`, Same-Origin CSRF checks, IDOR ownership checks, `bcryptjs` (`12` rounds) + timing-safe session cookies, fail-closed `CINEVERSE_SESSION_SECRET` on Vercel, mandatory admin TOTP MFA, and SSRF URL validation.

---

## Installation & Local Setup

```bash
# 1. Install dependencies
npm ci --legacy-peer-deps

# 2. Configure environment variables
cp .env.example .env
# Fill in DATABASE_URL, DIRECT_URL, secrets, and Gmail SMTP credentials

# 3. Generate Prisma Client, deploy migrations, and seed 250 seats + movies
npx prisma generate
npx prisma migrate deploy
node prisma/seed.mjs

# 4. Build and run production server
npm run build
npm run start
```

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | Neon pooled PostgreSQL URL (`-pooler` + `?sslmode=require&pgbouncer=true`) |
| `DIRECT_URL` | Yes | Neon unpooled PostgreSQL URL (`?sslmode=require`) for `prisma migrate deploy` |
| `LOCAL_DATABASE_URL` | Optional | Isolated local PostgreSQL database URL for integration tests |
| `CINEVERSE_SESSION_SECRET` | Yes | 64-char random hex secret for HMAC session signing (required on Vercel) |
| `CINEVERSE_TICKET_HMAC_SECRET` | Yes | 64-char random hex secret for ticket verification tokens |
| `CINEVERSE_HOLD_MINUTES` | Yes | Seat hold expiry duration in minutes (default `5`) |
| `CINEVERSE_DEMO_FEE_PAISE` | Yes | Demo convenience fee in integer paise (`2900` = ₹29) |
| `SMTP_HOST` / `SMTP_PORT` | For Email | Gmail SMTP host (`smtp.gmail.com`) and TLS port (`465`) |
| `GMAIL_SMTP_USER` / `GMAIL_SMTP_APP_PASSWORD` | For Email | Gmail sender address and 16-character Google App Password |
| `CRON_SECRET` | For Cron | Secret Bearer token protecting `/api/cron/email-outbox` |

---

## Known Limitations

- **Demo-Only Booking:** No real payment gateway is integrated; all tickets carry demo reservation disclosures.
- **Dev Dependency Advisories (`npm audit`):** 4 `high`-severity transitive advisories exist in `prisma@6.19.3` CLI dependencies (`@prisma/config`, `deepmerge-ts`, `effect`); resolving them requires a breaking major upgrade to Prisma 7+. None ship in the client runtime bundle.
- **Vercel Hobby Cron Cadence:** Failed `after()` email dispatches are retried at the daily `0 2 * * *` Hobby cron schedule.
- **CSP `script-src 'unsafe-inline'`:** Required for Next.js App Router inline hydration scripts unless migrated to per-request nonce middleware.
