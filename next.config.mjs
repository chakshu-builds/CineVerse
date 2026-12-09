/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return ["theatre", "posters", "curtains", "backdrops", "videos", "Streams"].map(directory => ({
      source: `/${directory}/:path*`,
      headers: [{ key: "Cache-Control", value: "public, max-age=3600, must-revalidate" }],
    }));
  },
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return [
      {
        source: "/streams/:path*",
        destination: "/Streams/:path*",
      },
    ];
  },
};

export default nextConfig;
