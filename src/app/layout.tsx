import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  weight: ["300", "400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "YouDownload — Download Videos from YouTube, Instagram & More",
  description:
    "Free online video downloader. Download videos, reels, and shorts from YouTube, Instagram, TikTok, Twitter, Facebook and 1000+ more sites. Supports MP4 and MP3.",
  keywords:
    "video downloader, youtube downloader, instagram reels downloader, tiktok downloader, mp4 download, mp3 download",
  openGraph: {
    title: "YouDownload — Multi-Platform Video Downloader",
    description:
      "Download videos from YouTube, Instagram, TikTok, Twitter and 1000+ sites instantly.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${outfit.variable} font-outfit`}>{children}</body>
    </html>
  );
}
