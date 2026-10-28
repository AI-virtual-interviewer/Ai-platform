/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",

  // When BACKEND_URL is set (e.g. on Vercel), proxy every /api/* request to the
  // backend server-side. The browser then only talks to this site, so the
  // refresh-token cookie stays first-party and no CORS is involved.
  // Set NEXT_PUBLIC_API_URL to this site's own origin in that case.
  // Leave BACKEND_URL unset for local dev / docker-compose (direct calls).
  async rewrites() {
    const backend = process.env.BACKEND_URL;
    if (!backend) return [];
    return [{ source: "/api/:path*", destination: `${backend.replace(/\/$/, "")}/api/:path*` }];
  },
};

module.exports = nextConfig;
