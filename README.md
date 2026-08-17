# YouDownload 🎬

A beautiful, full-stack video downloader web app supporting **YouTube, Instagram, TikTok, Twitter** and **1000+ more sites** — powered by [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [Next.js](https://nextjs.org/).

## Features
- ⚡ Download MP4 video or MP3 audio
- 🌐 1000+ supported sites via yt-dlp
- 🔍 Auto platform detection from URL
- 🎨 Dark glassmorphism design with smooth animations
- 📱 Fully responsive
- 🚀 Deploy-ready for Railway / Render

---

## Local Development

### Prerequisites
- Node.js 18+
- Internet access (yt-dlp binary auto-downloaded)

### Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start dev server (auto-downloads yt-dlp binary on first run)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

> **Note for Windows users:** ffmpeg is recommended for merging video+audio streams.
> Download from https://ffmpeg.org/download.html and add to PATH.

---

## Deploy to Railway

1. Push this repo to GitHub
2. Go to [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub**
3. Select your repo — Railway auto-detects the `Dockerfile`
4. Click **Deploy** 🎉

The Dockerfile installs `yt-dlp` and `ffmpeg` at build time — no extra config needed.

## Deploy to Render

1. Go to [render.com](https://render.com) → **New Web Service**
2. Connect your GitHub repo
3. Set **Environment**: Docker
4. Click **Create Web Service**

---

## Project Structure

```
you-download/
├── src/
│   └── app/
│       ├── page.tsx           # Main UI
│       ├── layout.tsx         # Root layout + SEO
│       ├── globals.css        # Design system
│       └── api/
│           ├── info/route.ts      # Fetch video metadata
│           └── download/route.ts  # Stream download
├── setup-ytdlp.js             # Auto-downloads yt-dlp binary
├── Dockerfile                 # Production container
├── railway.json               # Railway deployment config
└── package.json
```

---

## Disclaimer

This tool is for personal use only. Please respect copyright laws and the Terms of Service of each platform. Only download content you own or have explicit permission to download.
