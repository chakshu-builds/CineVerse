<div align="center">

<img src="public/brand/wordmark-monochrome.svg" alt="CineVerse wordmark" width="235">

# CineVerse

**Experience Cinema Before You Book.**

[Live Demo](https://cineverse-alpha-gold.vercel.app/) · [Features](#features) · [Architecture](#architecture) · [Getting Started](#getting-started)

[![Next.js](https://img.shields.io/badge/Next.js-App%20Router-171717?style=flat-square&logo=nextdotjs)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL-171717?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![Vercel](https://img.shields.io/badge/Vercel-Hosting%20and%20Blob-171717?style=flat-square&logo=vercel)](https://vercel.com/)

[<img src="public/brand/cineverse-social.jpg" width="900" alt="CineVerse banner with cinema seating and the project tagline">](https://cineverse-alpha-gold.vercel.app/)

</div>

CineVerse explores a practical question that seat maps leave unanswered. What will the screen look like from the seat I choose? The app connects movie discovery and showtimes to a 3D preview of the auditorium, then carries the selected seats into a simulated checkout.

## Project preview

The images below are the auditorium artwork used in the application. The live demo shows the cinematic homepage, discovery, showtimes, interactive seat previews and digital tickets.

| IMAX | ScreenX | Infinity Vision |
| --- | --- | --- |
| ![IMAX auditorium artwork](public/images/auditoriums/imax.jpg) | ![ScreenX auditorium artwork](public/images/auditoriums/screenx.jpg) | ![Infinity Vision auditorium artwork](public/images/auditoriums/infinity-vision.jpg) |
| Curved projection | Panoramic projection for direct MP4 trailers | Flat projection |

## Features

- Browse movies with a cinematic trailer hero, poster carousels, search and a city selector.
- Filter showtimes by language, format, price and time.
- Select individual seats in IMAX, ScreenX or Infinity Vision and preview the view at seated eye level.
- Play featured MP4 trailers from Vercel Blob. Other supported trailers use official YouTube embeds.
- Complete a simulated payment, revisit browser-stored bookings and download a PDF ticket with a QR code.
- Send the branded e-ticket and its PDF attachment through the server-side Gmail SMTP integration.

## Technology stack

| Technology | Responsibility |
| --- | --- |
| Next.js App Router and React | Page routing, server-rendered metadata, interactive views and the ticket email API |
| TypeScript | Shared catalogue, booking and renderer types |
| Three.js, WebGL and meshoptimizer | GLB rendering, instancing, raycasting and precomputed seat geometry variants |
| Tailwind CSS, Framer Motion and GSAP | Responsive presentation and cinematic transitions |
| Vercel and Vercel Blob | Production hosting and direct MP4 delivery |
| jsPDF and QRCode | Downloadable ticket PDFs, email attachments and scannable ticket references |
| Nodemailer and Gmail SMTP | Server-side email delivery |

## Architecture

~~~mermaid
flowchart LR
    Home[Next.js frontend] --> Catalog[Movie catalogue]
    Catalog --> Shows[Showtime selection]
    Shows --> Hall[3D auditorium]
    Hall --> Checkout[Checkout and simulated payment]
    Checkout --> Confirmation[Booking confirmation]
    Blob[Vercel Blob MP4s] --> Home
    Blob --> Hall
    YT[Official YouTube embeds] --> Hall
    Checkout <--> Session[Browser session storage]
    Confirmation <--> Bookings[Browser local storage]
    Confirmation --> PDF[PDF download and QR generation]
    Confirmation --> API[Ticket email API]
    API --> Gmail[Gmail SMTP with PDF attachment]
~~~

## 3D rendering engine

- **Model loading** starts with the selected auditorium GLB. Concurrent requests share a download, unused requests can be cancelled, and the short-lived byte cache is bounded.
- **Seats and selection** use instanced visual batches and separate hitboxes. Seat IDs and raycasting stay stable when IMAX or ScreenX switches geometry detail by distance.
- **Camera controls** provide a bounded entrance view and damped seated head movement. Dragging and tapping are handled separately so camera movement does not select a seat.
- **Projection** uses one VideoTexture for the direct trailer in each hall. ScreenX maps the image continuously across its panoramic surfaces, while IMAX and Infinity Vision use their existing curved and flat geometry. YouTube embeds follow the theatre camera as CSS3D front-screen panels.
- **Cleanup** releases video sources, event listeners, frame callbacks and renderer-owned GPU resources on exit.

## Performance optimizations

The homepage initializes the active trailer while the opening sequence runs and keeps its artwork visible until a decoded frame is available. Responsive images are sized for their layout, and card previews wait for hover intent. Theatre code loads behind its route boundary. Showtime intent warms the selected auditorium, and committing to a showtime can hand a prebuffered trailer to its renderer. IMAX and ScreenX use spatial instancing, distance-based seat LODs and adaptive pixel ratios. PDF and QR dependencies are loaded when the ticket feature needs them.

## Folder structure

~~~text
src/
  app/           Next.js routes, metadata and the ticket email endpoint
  components/    Shared layout and branding
  config/        Site metadata and media configuration
  features/      Home, movies, location, showtimes, theatre, booking and tickets
  hooks/         Shared browser and React hooks
  lib/           Media lifecycle and server-side ticket email
  services/      Showtimes, seat inventory, checkout and browser bookings
  utils/         Shared formatting
public/          Branding, catalogue images, auditorium GLBs and seat LOD data
scripts/         Catalogue import, seat LOD generation and Next.js launcher
~~~

## Getting started

Use Node.js 22 or later and npm. An HTTPS video CDN is needed for the featured trailers. Gmail SMTP credentials are needed for sending tickets.

~~~bash
git clone https://github.com/chakshu-builds/CineVerse.git
cd CineVerse
npm ci
~~~

Copy `.env.example` to `.env.local` and supply the values below.

~~~bash
npm run dev
~~~

Open [http://localhost:3000](http://localhost:3000). To run a production build locally, use:

~~~bash
npm run build
npm run start
~~~

## Environment variables

~~~dotenv
NEXT_PUBLIC_VIDEO_CDN_URL=
GMAIL_USER=
GMAIL_APP_PASSWORD=
~~~

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_VIDEO_CDN_URL` | Public HTTPS base URL for the featured MP4 objects. The CDN must support anonymous CORS and HTTP byte ranges. |
| `GMAIL_USER` | Gmail account used by the server to send tickets. |
| `GMAIL_APP_PASSWORD` | Gmail app password for SMTP authentication. Keep it server-side. |

## Deployment

The existing Vercel project deploys automatically from GitHub’s `main` branch. Configure the three environment variables in the Vercel project settings before deploying. The public CDN setting is included at build time. Gmail settings are used by the server endpoint.

## Current limitations

Payments are simulated, and tickets do not grant cinema admission. Bookings and seat holds live in the browser. They do not synchronize across users or devices, and clearing browser storage removes local records. YouTube availability depends on the publisher’s embedding settings.

## Future roadmap

- Server-backed inventory and reservations with concurrency protection.
- Account authentication and persistent booking history.
- Payment gateway integration and cinema partner schedules.
- Expanded accessibility for seat selection and navigation.

## Author

[Chakshu Arora](https://github.com/chakshu-builds)

---

CineVerse combines cinema discovery with seat-level previews as a software engineering portfolio project. Movie data and artwork are sourced from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB. Trailers, movie artwork and cinema marks belong to their respective rights holders.
