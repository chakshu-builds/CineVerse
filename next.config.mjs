/** @type {import('next').NextConfig} */
const nextConfig = {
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
