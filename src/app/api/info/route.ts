import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import path from "path";

function getYtDlpBinary(): string {
  if (process.platform === "win32") {
    return path.join(process.cwd(), "bin", "yt-dlp.exe");
  }
  return path.join(process.cwd(), "bin", "yt-dlp");
}

function runYtDlp(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const binary = getYtDlpBinary();
    const proc = spawn(binary, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    proc.stdout.on("data", (d: Buffer) => { stdout += d.toString(); });
    proc.stderr.on("data", (d: Buffer) => { stderr += d.toString(); });
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr.slice(-800) || `yt-dlp exited with code ${code}`));
    });
  });
}

// Quality tiers we expose — min 144p, max 1080p
const QUALITY_TIERS = [1080, 720, 480, 360, 240, 144];

export async function POST(req: NextRequest) {
  try {
    const { url } = await req.json();

    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "A valid URL is required." }, { status: 400 });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url.trim());
    } catch {
      return NextResponse.json({ error: "Invalid URL format." }, { status: 400 });
    }

    const raw = await runYtDlp([
      parsedUrl.href,
      "--dump-json",
      "--no-playlist",
      "--socket-timeout", "30",
      "--no-warnings",
    ]);

    const info = JSON.parse(raw.trim());

    // Collect all unique heights available for this video (capped at 1080p)
    const availableHeights = new Set<number>();
    if (Array.isArray(info.formats)) {
      for (const f of info.formats) {
        if (f.height && f.height > 0 && f.height <= 1080) {
          availableHeights.add(f.height);
        }
      }
    }

    // Map to our fixed quality tiers — include a tier if the video has ANY format
    // at or above that tier's threshold
    const videoQualities: { height: number; label: string }[] = [];

    for (const tier of QUALITY_TIERS) {
      // Check if there's at least one format at or above this tier
      const hasFormat = [...availableHeights].some((h) => h >= tier);
      if (hasFormat) {
        let label = `${tier}p`;
        if (tier === 1080) label = "1080p · FHD";
        else if (tier === 720) label = "720p · HD";
        videoQualities.push({ height: tier, label });
      }
    }

    // Fallback if no format info (e.g. direct video links)
    if (videoQualities.length === 0) {
      videoQualities.push({ height: 720, label: "720p · HD" });
      videoQualities.push({ height: 360, label: "360p" });
    }

    return NextResponse.json({
      title: info.title ?? "Unknown Title",
      thumbnail: info.thumbnail ?? null,
      duration: info.duration ?? null,
      uploader: info.uploader ?? info.channel ?? null,
      viewCount: info.view_count ?? null,
      platform: info.extractor_key ?? info.extractor ?? "Unknown",
      videoQualities,  // e.g. [{height:1080,label:"1080p · FHD"}, {height:720,...}]
      originalUrl: parsedUrl.href,
    });

  } catch (err: unknown) {
    console.error("[/api/info] Error:", err);
    let message = "Failed to fetch video info. Make sure the URL is correct and the video is public.";
    if (err instanceof Error) {
      const msg = err.message;
      if (msg.includes("Unsupported URL") || msg.includes("is not a valid URL")) {
        message = "This URL is not supported. Try YouTube, Instagram, TikTok, or Twitter.";
      } else if (msg.includes("Private video") || msg.includes("Sign in")) {
        message = "This video is private or requires a login.";
      } else if (msg.includes("not found") || msg.includes("No such file")) {
        message = "yt-dlp binary not found. Please run: npm run setup";
      }
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
