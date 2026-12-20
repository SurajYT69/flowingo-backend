import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display-face", weight: ["400", "500", "600", "700"] });
const sans = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

const title = "Flowingo: Instagram workspace for Indian brands, agencies and creators";
const description =
  "Analytics, a content planner, competitor tracking, creator campaigns and comment-to-DM for Instagram, on Meta's official API, with prices in rupees. Join the beta.";

export const metadata: Metadata = {
  metadataBase: new URL("https://flowingo-landing.vercel.app"),
  title,
  description,
  openGraph: { type: "website", title, description, images: ["/share.jpg"] },
  twitter: { card: "summary_large_image" },
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }, { url: "/favicon.ico", sizes: "48x48" }],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = { themeColor: "#fafafa", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
