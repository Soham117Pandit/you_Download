#!/usr/bin/env node
/**
 * setup-ytdlp.js
 * Downloads the yt-dlp binary into ./bin/ for the current platform.
 * Run this once before starting the server: node setup-ytdlp.js
 */

const https = require("https");
const fs = require("fs");
const path = require("path");

const BIN_DIR = path.join(__dirname, "bin");
const RELEASES_URL =
  "https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest";

function getBinaryName() {
  const platform = process.platform;
  if (platform === "win32") return "yt-dlp.exe";
  if (platform === "darwin") return "yt-dlp_macos";
  return "yt-dlp"; // linux
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    const get = (u) => {
      https.get(u, { headers: { "User-Agent": "YouDownload-Setup" } }, (res) => {
        if (res.statusCode === 302 || res.statusCode === 301) {
          get(res.headers.location);
          return;
        }
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        const total = parseInt(res.headers["content-length"] || "0", 10);
        let downloaded = 0;
        res.on("data", (chunk) => {
          downloaded += chunk.length;
          if (total > 0) {
            const pct = ((downloaded / total) * 100).toFixed(0);
            process.stdout.write(`\r  Downloading... ${pct}%`);
          }
          file.write(chunk);
        });
        res.on("end", () => {
          file.end();
          console.log("\n  ✅ Done.");
          resolve();
        });
        res.on("error", reject);
      }).on("error", reject);
    };
    get(url);
  });
}

async function main() {
  console.log("🔧 YouDownload — yt-dlp Setup\n");

  if (!fs.existsSync(BIN_DIR)) {
    fs.mkdirSync(BIN_DIR, { recursive: true });
  }

  const binaryName = getBinaryName();
  const destPath = path.join(BIN_DIR, binaryName);

  // Normalise: on Linux/macOS the binary is just "yt-dlp"
  const finalPath =
    process.platform === "win32"
      ? destPath
      : path.join(BIN_DIR, "yt-dlp");

  if (fs.existsSync(finalPath)) {
    console.log(`✅ yt-dlp already present at ${finalPath}\n`);
    return;
  }

  console.log("📡 Fetching latest release info from GitHub...");
  const releaseInfo = await new Promise((resolve, reject) => {
    https.get(
      RELEASES_URL,
      { headers: { "User-Agent": "YouDownload-Setup" } },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve(JSON.parse(data)));
        res.on("error", reject);
      }
    );
  });

  const asset = releaseInfo.assets.find((a) => a.name === binaryName);
  if (!asset) {
    console.error(`❌ Could not find asset "${binaryName}" in the latest release.`);
    process.exit(1);
  }

  console.log(`📦 Downloading yt-dlp ${releaseInfo.tag_name} for ${process.platform}...`);
  await download(asset.browser_download_url, finalPath);

  // Make executable on unix
  if (process.platform !== "win32") {
    fs.chmodSync(finalPath, 0o755);
    console.log("  🔑 Made binary executable.");
  }

  console.log(`\n✅ yt-dlp is ready at: ${finalPath}`);
  console.log("   You can now start the app with: npm run dev\n");
}

main().catch((err) => {
  console.error("❌ Setup failed:", err.message);
  process.exit(1);
});
