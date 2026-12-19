/** @type {import('next').NextConfig} */
const backendUrl = process.env.BACKEND_URL || "http://191.101.190.235:8000";

const nextConfig = {
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return [
      {
        source: "/api-backend/uploads/:path*",
        destination: `${backendUrl}/uploads/:path*`,
      },
      {
        source: "/api-backend/images/:path*",
        destination: `${backendUrl}/images/:path*`,
      },
      {
        source: "/api-backend/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
      {
        source: "/uploads/:path*",
        destination: `${backendUrl}/uploads/:path*`,
      },
      {
        source: "/images/:path*",
        destination: `${backendUrl}/images/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;