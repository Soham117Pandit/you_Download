import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["yt-dlp-wrap", "ffmpeg-static"],
};

export default nextConfig;
