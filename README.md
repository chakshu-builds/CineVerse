# CineVerse

An immersive private cinema booking and 3D auditorium experience built with Next.js, React 19, Three.js, Tailwind CSS, and Framer Motion.

## Features

- **Cinematic Hero & Discovery**: Auto-playing local MP4 hero trailers (`KING`, `Ramayana`, `Avengers: Doomsday`), responsive YouTube trailer fallback for catalog titles, and expanding portrait-to-landscape movie cards.
- **Pan-India City Selector**: Searchable city/district modal with landmark photography and Browser Geolocation detection.
- **Dynamic Showtimes**: 7-day `Asia/Kolkata` schedule generation with runtime/turnaround spacing, language/format/price/time filters, and city-specific auditorium mappings.
- **Interactive 3D Auditoriums**:
  - **Infinity Vision** (`/book`)
  - **IMAX** (`/imax`)
  - **ScreenX 270° Panoramic** (`/screenx`) — continuous custom GLSL panoramic projection across front and side wings, 379 interactive seats, seated eye-level POV with 360° head rotation, and synchronized trailer audio.
- **Checkout & E-Ticket Delivery**: 7-minute seat hold countdown, simulated payment, `localStorage` booking persistence, downloadable PDF e-tickets with QR codes, and Gmail SMTP email delivery via `/api/send-ticket`.

## Project Structure

```
src/
├── app/                   # Next.js App Router pages, layouts & /api/send-ticket
├── components/            # Shared brand, layout & UI primitives
├── config/                # Application configuration
├── features/
│   ├── booking/           # Booking details, payment, confirmation & digital ticket
│   ├── home/              # Hero trailer showcase & discovery carousels
│   ├── location/          # Indian cities dataset & LocationContext modal
│   ├── movies/            # Movie catalogue, details & trailer modal
│   ├── opening/           # Opening curtain sequence
│   ├── showtimes/         # Showtime scheduling & ShowtimesView
│   └── theatre/           # Shared HallAuditorium, overlays & ScreenX shader
├── hooks/                 # Shared React hooks
├── lib/
│   ├── client/            # Video stream attachment & client PDF generator
│   ├── server/            # Server-only Nodemailer + PDF/QR email delivery
│   └── validation/        # Validation schemas
├── services/              # LocalStorage-backed booking, checkout & inventory services
└── utils/                 # Shared formatting helpers
```

## Getting Started

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env.local` and add a Gmail address + 16-character App Password:
   ```env
   GMAIL_USER=your-gmail-address@gmail.com
   GMAIL_APP_PASSWORD=your-16-char-app-password
   ```

3. **Run development server**:
   ```bash
   npm run dev
   ```

4. **Production build**:
   ```bash
   npm run build
   npm run start
   ```

## Auditorium & Trailer Asset Notes

- **Active 3D GLBs** (`public/theatres/`):
  - `IMAX_Full_Hall.glb`
  - `InfinityVision_Full_Hall.glb`
  - `screenx/cinema_full_hall.glb` (requires `screen_front`, `screen_side*`, and `seat*`/`recliner*` node names)
### Trailer CDN

Set NEXT_PUBLIC_VIDEO_CDN_URL to the public HTTPS Vercel Blob base URL before
building. The object paths in src/config/trailerAssets.json require anonymous
CORS and HTTP byte-range support. The three featured trailers are CDN-only.
