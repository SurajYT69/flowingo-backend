import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SmoothScroll } from "@/components/motion/SmoothScroll";

export const metadata: Metadata = {
  title: "Flowingo: find Instagram creators across India",
  description:
    "Search Instagram creators across India in plain words: niche, city, budget. Real reach, fake-follower checks and ₹ estimates in one place. Join the waitlist.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#6B4EFF",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN">
      <head>
        {/* kit CSS + p.css load without CORS, font files with CORS: they need separate connections */}
        <link rel="preconnect" href="https://use.typekit.net" />
        <link rel="preconnect" href="https://use.typekit.net" crossOrigin="" />
        <link rel="preconnect" href="https://p.typekit.net" />
        {/* Adobe Fonts web project "Flowingo": Gelica + Sofia Pro Soft */}
        <link rel="stylesheet" href="https://use.typekit.net/icn5lzn.css" />
      </head>
      <body>
        <SmoothScroll>{children}</SmoothScroll>
      </body>
    </html>
  );
}
