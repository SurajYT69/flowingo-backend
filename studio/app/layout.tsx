import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/shell/app-shell";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Flowingo", template: "%s · Flowingo" },
  description: "Run your Instagram from one place: answer messages, plan posts and see what is working.",
  icons: { icon: "/favicon.svg", apple: "/apple-touch-icon.png" },
};

// cover: the bottom bar knows about the iPhone's home line. resizes-content: on Android the buttons at the bottom move above the keyboard.
export const viewport: Viewport = { themeColor: "#F7F8FC", viewportFit: "cover", interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${geistSans.variable} ${geistMono.variable} h-full`}>
      <body className="min-h-full">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
