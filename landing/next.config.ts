import type { NextConfig } from "next";

// Static export: the landing is one static page (out/index.html). The page body is plain HTML in
// app/page.html, drawn by the tasteskill kit in public/assets (CSS + module scripts).
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  trailingSlash: true,
};

export default nextConfig;
