import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import path from "path";
import os from "os";
import fs from "fs";
import crypto from "crypto";
import ffmpegPath from "ffmpeg-static";

function getYtDlpBinary(): string {
  if (process.platform === "win32") {
    return path.join(process.cwd(), "bin", "yt-dlp.exe");
  }
  return path.join(process.cwd(), "bin", "yt-dlp");
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^\w\s\-().]/g, "").trim().slice(0, 100) || "download";
}

export async function POST(req: NextRequest) {
  const tmpFilesToClean: string[] = [];

  try {
    const { url, heightLabel, isAudio, title } = await req.json();

    if (!url) {
      return NextResponse.json({ error: "url is required." }, { status: 400 });
    }

    const binary = getYtDlpBinary();
    const filename = sanitizeFilename(title ?? "download");

    // ── Format selector — always best available quality ──────────────────
    // No user quality choice: yt-dlp picks the highest quality the platform offers.
    // fallback chain: native mp4 merge → any codec merge → single best stream
    let formatSelector: string;
    let ext: string;
    let contentType: string;

    if (isAudio) {
      formatSelector = "bestaudio[ext=m4a]/bestaudio";
      ext = "m4a";
      contentType = "audio/mp4";
    } else {
      formatSelector = "bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best";
      ext = "mp4";
      contentType = "video/mp4";
    }

    // ── Download to temp file (NOT stdout pipe) ──────────────────────────
    // MP4 requires seekable output for header rewriting — piping (`-o -`) causes
    // ffmpeg to crash with exit code 3436169992 (0xCCCFCB08) on Windows.
    // Writing to disk first, then streaming the completed file, fixes this.
    const tmpId = crypto.randomBytes(8).toString("hex");
    // Use %(ext)s so yt-dlp picks the correct extension after merging
    const tmpTemplate = path.join(os.tmpdir(), `ydl-${tmpId}.%(ext)s`);
    const expectedFile = path.join(os.tmpdir(), `ydl-${tmpId}.${ext}`);
    tmpFilesToClean.push(expectedFile);

    const args: string[] = [
      url,
      "--no-playlist",
      "--socket-timeout", "60",
      "-f", formatSelector,
      "--no-part",
      "-o", tmpTemplate,
    ];

    if (!isAudio) {
      args.push("--merge-output-format", "mp4");
    }

    // Inject ffmpeg-static path so yt-dlp can merge streams
    if (ffmpegPath) {
      args.push("--ffmpeg-location", path.dirname(ffmpegPath));
    }

    // Run yt-dlp and wait for full completion before responding
    let stderrOutput = "";
    await new Promise<void>((resolve, reject) => {
      const proc = spawn(binary, args, { stdio: ["ignore", "pipe", "pipe"] });

      proc.stderr.on("data", (d: Buffer) => {
        stderrOutput += d.toString();
      });

      proc.on("error", (err) => reject(err));

      proc.on("close", (code) => {
        if (code === 0) {
          resolve();
        } else {
          // Extract most relevant error message from stderr
          const lines = stderrOutput.split("\n");
          const errLine =
            lines.find((l) => l.includes("ERROR:"))
              ?.replace(/^.*ERROR:\s*/, "")
              .trim() ||
            lines.find((l) => l.includes("error") && !l.includes("[download]"))
              ?.trim();
          reject(
            new Error(
              errLine ||
                `yt-dlp/ffmpeg failed (code ${code}). Please try a different quality.`
            )
          );
        }
      });
    });

    // ── Verify the output file ───────────────────────────────────────────
    // yt-dlp may have chosen a different extension after merging
    let actualFile = expectedFile;
    if (!fs.existsSync(actualFile)) {
      // Search for any file with our tmpId prefix in case the extension differs
      const tmpDir = os.tmpdir();
      const matches = fs
        .readdirSync(tmpDir)
        .filter((f) => f.startsWith(`ydl-${tmpId}`))
        .map((f) => path.join(tmpDir, f));

      if (matches.length === 0) {
        throw new Error(
          "Output file was not created. The URL or quality may be unsupported."
        );
      }
      actualFile = matches[0];
      tmpFilesToClean.push(actualFile);
    }

    const stats = fs.statSync(actualFile);
    if (stats.size === 0) {
      throw new Error("Downloaded file is empty (0 bytes). Please try a different quality.");
    }

    // ── Stream the completed file to the browser ─────────────────────────
    // This is a local disk → browser stream: fast and reliable.
    const fileStream = fs.createReadStream(actualFile);

    const webStream = new ReadableStream({
      start(controller) {
        fileStream.on("data", (chunk: Buffer) => {
          controller.enqueue(new Uint8Array(chunk));
        });
        fileStream.on("end", () => {
          try { controller.close(); } catch { /* already closed */ }
          // Clean up temp files after streaming
          for (const f of tmpFilesToClean) {
            try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch { /* ignore */ }
          }
        });
        fileStream.on("error", (err) => {
          try { controller.error(err); } catch { /* already closed */ }
        });
      },
      cancel() {
        fileStream.destroy();
        for (const f of tmpFilesToClean) {
          try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch { /* ignore */ }
        }
      },
    });

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}.${ext}"`,
        "Content-Length": String(stats.size), // enables real progress bar in browser
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });

  } catch (err: unknown) {
    // Clean up any temp files on error
    for (const f of tmpFilesToClean) {
      try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch { /* ignore */ }
    }
    console.error("[/api/download] Error:", err);
    const message =
      err instanceof Error ? err.message : "Download failed. Please try again.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
