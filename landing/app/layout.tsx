import type { Metadata, Viewport } from "next";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The whole body is static HTML (app/page.html). React never re-renders it, so the kit's scripts
// (public/assets) may change the DOM after load without hydration conflicts.
const body = readFileSync(join(process.cwd(), "app", "page.html"), "utf8");

const title = "Flowingo: Instagram creator search for Indian brands and agencies";
const description =
  "Find Instagram creators across India in plain words or Hinglish, with engagement, fake-follower risk and a rupee price per reel. Join the waitlist.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { type: "website", title, description: "Search Instagram creators across India and see engagement, fake-follower risk and a ₹ price per reel.", images: ["/share.jpg"] },
  twitter: { card: "summary_large_image" },
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }, { url: "/favicon.ico", sizes: "48x48" }],
    apple: "/apple-touch-icon.png",
  },
  other: { "site-kind": "software", "page-type": "software" },
};

export const viewport: Viewport = {
  themeColor: "#FAFAFA",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const enter = "document.documentElement.classList.add('m-enter');setTimeout(()=>document.documentElement.classList.add('m-enter-done'),700);document.documentElement.classList.add('mo-js');setTimeout(()=>document.documentElement.classList.add('mo-safe'),2500)";

export default function RootLayout() {
  return (
    <html lang="en-IN" data-type="software" data-radius="soft" data-ground="sand" data-buttons="solid" data-motion="" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400..700&family=Geist+Mono:wght@400..500&display=swap" rel="stylesheet" />
        <link rel="stylesheet" href="/assets/system.css" />
        <link rel="stylesheet" href="/assets/ui/cards.css" />
        <link rel="stylesheet" href="/assets/motion/motion.css" />
        <link rel="stylesheet" href="/assets/backgrounds/backgrounds.css" />
        <link rel="stylesheet" href="/assets/layout/layout.css" />
        <link rel="stylesheet" href="/assets/icons/icon.css" />
        <link rel="stylesheet" href="/assets/ui/base.css" />
        <link rel="stylesheet" href="/assets/ui/window/fragment.css" />
        <link rel="stylesheet" href="/assets/diagrams/diagram.css" />
        <link rel="stylesheet" href="/assets/moments/pinned-chapters/moment.css" />
        <link rel="stylesheet" href="/assets/moments/word-highlight/moment.css" />
        <link rel="stylesheet" href="/flowingo.css" />
        <script dangerouslySetInnerHTML={{ __html: enter }} />
        <script src="/assets/backgrounds/backgrounds.js" />
        <link rel="modulepreload" href="/assets/moments/moments.js" />
        <link rel="modulepreload" href="/assets/moments/lib.js" />
        <link rel="modulepreload" href="/assets/moments/pinned-chapters/moment.js" />
        <link rel="modulepreload" href="/assets/moments/word-highlight/moment.js" />
      </head>
      <body dangerouslySetInnerHTML={{ __html: body }} />
    </html>
  );
}
