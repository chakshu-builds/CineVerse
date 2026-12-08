# CineVerse Phase 2 — API & Setup Documentation

## Setup Instructions
1. Start local PostgreSQL (`prisma dev -n cineverse` or configure `DATABASE_URL` in `.env` from `.env.example`).
2. Apply migrations: `npx prisma migrate dev`
3. Seed 3 movies (`doomsday`, `ramayana`, `king`), 250 seats from `public/theatre/seats.json`, and demo screenings: `node prisma/seed.mjs`
4. Run unit & integration tests: `npm test`
5. Start app: `npm run dev` (or `npm run build && npm run start`)

## API Endpoints

| Method | Endpoint | Purpose | Auth / Security |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/movies` | Active featured movies (`doomsday`, `ramayana`, `king`) | Rate-limited |
| `GET` | `/api/screenings?movieId=...&date=...` | Active demo screenings & live seat counts | Zod query validation |
| `GET` | `/api/screenings/[screeningId]/seats` | Authoritative 250 seat statuses (`AVAILABLE` / `HELD` / `BOOKED`) & `heldByMe` | Releases expired holds; issues HTTP-only `cv_guest_session` cookie |
| `POST` | `/api/holds` | Acquire/refresh 5-min transactional seat holds | Same-origin CSRF + Zod + Serializable TX + DB unique constraint |
| `POST` | `/api/holds/release` | Release active seat holds | Session ownership check (`403` if unowned) |
| `POST` | `/api/bookings` | Confirm demo reservation & issue tickets + QR | `.strict()` Zod (rejects client price/total), server-side paise calculation, idempotency key, Serializable TX |
| `GET` | `/api/bookings` | List bookings for current guest session | HTTP-only signed session cookie |
| `GET` | `/api/bookings/[bookingRef]` | Retrieve booking + QR codes | Session ownership OR matching `x-booking-access-token` |
| `GET` | `/api/tickets/verify?token=...` | Verify opaque QR token | Non-PII response only |

## Known Limitations (Phase 2 Demo)
- No commercial payment gateway or real theatrical POS integration; all reservations are explicitly marked **Demo Reservation**.
- Rate limiting uses an in-memory sliding window suitable for single-node dev/demo deployments.
