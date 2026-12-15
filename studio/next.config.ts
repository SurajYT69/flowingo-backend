import type { NextConfig } from "next";

// Production: a static export in out/, served by server.py (python server.py -> http://127.0.0.1:8787).
// Development (npm run dev): Next serves the pages and proxies /api and /img to server.py on :8787.
// Static export forbids rewrites, so each mode only gets the setting it supports.
const dev = process.env.NODE_ENV !== "production";
const API = process.env.FLOWINGO_API || "http://127.0.0.1:8787";

const nextConfig: NextConfig = {
  ...(dev
    ? { async rewrites() { return [{ source: "/api/:path*", destination: `${API}/api/:path*` }, { source: "/img", destination: `${API}/img` }]; } }
    : { output: "export" as const }),
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
