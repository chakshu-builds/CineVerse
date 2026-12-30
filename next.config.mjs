import { parseVideoCdn } from "./src/config/videoCdn.mjs";

/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV === "development";
const scriptSrc = isDev
  ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://www.youtube.com blob:"
  : "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://www.youtube.com blob:";

const videoOrigin = parseVideoCdn(process.env.NEXT_PUBLIC_VIDEO_CDN_URL)?.origin;

const cspDirectives = [
  "default-src 'self'",
  scriptSrc,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  ["media-src 'self' blob:", videoOrigin].filter(Boolean).join(" "),
  "connect-src 'self' blob:",
  "worker-src 'self' blob:",
  "font-src 'self' data:",
  "frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig = {
  // Wait for metadata in the document head for crawlers and link previews.
  htmlLimitedBots: /[\w-]-Google|Google-[\w-]|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|TelegramBot|SkypeUriPreview|Yeti|googleweblight/i,
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    const assetHeaders = ["theatres", "posters", "curtains", "backdrops", "videos", "Streams"].map(
      (directory) => ({
        source: `/${directory}/:path*`,
        headers: [{ key: "Cache-Control", value: "public, max-age=3600, must-revalidate" }],
      })
    );
    return [
      ...assetHeaders,
      ...["booking", "bookings", "my-bookings", "ticket", "admin", "book", "imax", "screenx"].map(path => ({
        source: "/" + path + "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
      {
        source: "/api/send-ticket",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: cspDirectives },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
  images: {
    formats: ["image/webp"],
    qualities: [75, 85],
    minimumCacheTTL: 3600,
  },
  async rewrites() {
    return [
      {
        source: "/streams/:path*",
        destination: "/Streams/:path*",
      },
      {
        source: "/theatre/:path*",
        destination: "/theatres/grand/:path*",
      },
    ];
  },
};

export default nextConfig;
