"use client";

import { useState, useRef, useCallback } from "react";

/* ── Types ── */
interface VideoInfo {
  title: string;
  thumbnail: string | null;
  duration: number | null;
  uploader: string | null;
  viewCount: number | null;
  platform: string;
  qualityLabel: string; // e.g. "1080p · FHD" — best available
  originalUrl: string;
}

/* ── Helpers ── */
function formatDuration(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatViews(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M views`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K views`;
  return `${n} views`;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2)} GB`;
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  if (bytes >= 1_024) return `${(bytes / 1_024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function detectPlatform(url: string): { name: string; icon: string } | null {
  if (!url) return null;
  const lower = url.toLowerCase();
  if (lower.includes("youtube.com") || lower.includes("youtu.be")) return { name: "YouTube", icon: "▶️" };
  if (lower.includes("instagram.com")) return { name: "Instagram", icon: "📷" };
  if (lower.includes("tiktok.com")) return { name: "TikTok", icon: "🎵" };
  if (lower.includes("twitter.com") || lower.includes("x.com")) return { name: "Twitter / X", icon: "🐦" };
  if (lower.includes("facebook.com") || lower.includes("fb.watch")) return { name: "Facebook", icon: "👤" };
  if (lower.includes("reddit.com")) return { name: "Reddit", icon: "🤖" };
  if (lower.includes("vimeo.com")) return { name: "Vimeo", icon: "🎬" };
  if (lower.includes("twitch.tv")) return { name: "Twitch", icon: "🎮" };
  return null;
}

function platformStyle(platform: string): { bg: string; color: string } {
  const p = platform.toLowerCase();
  if (p.includes("youtube")) return { bg: "rgba(255,0,0,0.15)", color: "#ff6b6b" };
  if (p.includes("instagram")) return { bg: "rgba(225,48,108,0.15)", color: "#ff6b9d" };
  if (p.includes("tiktok")) return { bg: "rgba(105,201,208,0.15)", color: "#69c9d0" };
  if (p.includes("twitter") || p.includes("x")) return { bg: "rgba(29,161,242,0.15)", color: "#1da1f2" };
  if (p.includes("facebook")) return { bg: "rgba(24,119,242,0.15)", color: "#4299e1" };
  return { bg: "rgba(168,85,247,0.15)", color: "#a855f7" };
}

/* ── Main Page ── */
export default function HomePage() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [videoInfo, setVideoInfo] = useState<VideoInfo | null>(null);
  const [formatType, setFormatType] = useState<"video" | "audio">("video");
  const [downloading, setDownloading] = useState(false);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const detectedPlatform = detectPlatform(url);

  const handleFetch = useCallback(async () => {
    if (!url.trim()) {
      setError("Please paste a video URL first.");
      return;
    }
    setLoading(true);
    setError(null);
    setVideoInfo(null);
    setDownloadError(null);

    try {
      const res = await fetch("/api/info", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch video info.");
      setVideoInfo(data);
      setFormatType("video");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [url]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleFetch();
  };

  const handleDownload = async () => {
    if (!videoInfo) return;
    setDownloading(true);
    setDownloadedBytes(0);
    setTotalBytes(0);
    setDownloadError(null);

    try {
      const res = await fetch("/api/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: videoInfo.originalUrl,
          isAudio: formatType === "audio",
          title: videoInfo.title,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Download failed.");
      }

      if (!res.body) throw new Error("No response body from server.");

      // Read Content-Length for progress percentage (set by server after temp file is ready)
      const contentLength = parseInt(res.headers.get("Content-Length") ?? "0", 10);
      if (contentLength > 0) setTotalBytes(contentLength);

      // Stream response chunks — shows live bytes as they transfer
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.byteLength;
        setDownloadedBytes(received);
      }

      if (received === 0) {
        throw new Error("Received 0 bytes. Please try again.");
      }

      // Build blob and trigger browser save
      const ct = res.headers.get("Content-Type") ?? "";
      const ext = ct.includes("audio") ? "m4a" : "mp4";
      const blob = new Blob(chunks, { type: ct || "application/octet-stream" });
      const safeTitle = videoInfo.title.slice(0, 80).replace(/[^\w\s\-().]/g, "").trim();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `${safeTitle}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch (err: unknown) {
      setDownloadError(err instanceof Error ? err.message : "Download failed.");
    } finally {
      setDownloading(false);
    }
  };

  const ps = videoInfo ? platformStyle(videoInfo.platform) : null;

  // Progress percentage (0–100) if we know the total size
  const progressPct = totalBytes > 0 ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)) : 0;

  return (
    <>
      {/* Animated background */}
      <div className="bg-canvas">
        <div className="bg-orb bg-orb-1" />
        <div className="bg-orb bg-orb-2" />
        <div className="bg-orb bg-orb-3" />
      </div>
      <div className="bg-grid" />

      <div className="page-wrapper">
        {/* Navbar */}
        <nav className="navbar">
          <div className="container">
            <div className="navbar-inner">
              <a href="/" className="logo">
                <span className="logo-icon">⬇️</span>
                <span className="logo-text">YouDownload</span>
              </a>
              <span className="nav-badge">1000+ Sites</span>
            </div>
          </div>
        </nav>

        <main>
          <div className="container">
            {/* Hero */}
            <section className="hero">
              <div className="hero-eyebrow">
                <span className="hero-eyebrow-dot" />
                Free · No Signup · Best Quality
              </div>
              <h1 className="hero-title">
                Download Any Video,{" "}
                <span className="gradient-text">Anywhere</span>
              </h1>
              <p className="hero-subtitle">
                Paste a link from YouTube, Instagram, TikTok, Twitter and 1000+
                more sites. Always downloads the highest available quality automatically.
              </p>

              {/* Platform chips */}
              <div className="platforms-strip">
                {[
                  { icon: "▶️", name: "YouTube" },
                  { icon: "📷", name: "Instagram" },
                  { icon: "🎵", name: "TikTok" },
                  { icon: "🐦", name: "Twitter / X" },
                  { icon: "👤", name: "Facebook" },
                  { icon: "🎮", name: "Twitch" },
                  { icon: "🎬", name: "Vimeo" },
                  { icon: "🤖", name: "Reddit" },
                  { icon: "✨", name: "+1000 more" },
                ].map((p) => (
                  <div key={p.name} className="platform-chip">
                    <span className="icon">{p.icon}</span>
                    {p.name}
                  </div>
                ))}
              </div>
            </section>

            {/* Downloader Card */}
            <div className="downloader-card">
              <p className="input-label">Paste your video link</p>
              <div className="url-input-wrapper">
                <input
                  ref={inputRef}
                  id="url-input"
                  className={`url-input${url ? " has-value" : ""}`}
                  type="url"
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    setError(null);
                    setVideoInfo(null);
                    setDownloadError(null);
                  }}
                  onKeyDown={handleKeyDown}
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  id="fetch-btn"
                  className="btn-fetch"
                  onClick={handleFetch}
                  disabled={loading}
                >
                  {loading ? (
                    <><span className="spinner" /> Fetching…</>
                  ) : (
                    "Get Video ⚡"
                  )}
                </button>
              </div>

              {/* Platform detected */}
              {detectedPlatform && !videoInfo && (
                <div className="platform-detected">
                  <span>{detectedPlatform.icon}</span>
                  {detectedPlatform.name} detected
                </div>
              )}

              {/* Error */}
              {error && (
                <div className="error-banner" role="alert">⚠️ {error}</div>
              )}
            </div>

            {/* Video Info Card */}
            {videoInfo && (
              <div className="video-card">
                <div className="video-card-inner">
                  {/* Thumbnail */}
                  <div className="video-thumbnail-wrap">
                    {videoInfo.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        className="video-thumbnail"
                        src={videoInfo.thumbnail}
                        alt={videoInfo.title}
                      />
                    ) : (
                      <div style={{ width: "100%", height: "100%", minHeight: 160, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "3rem", background: "rgba(168,85,247,0.1)" }}>
                        🎬
                      </div>
                    )}
                    {videoInfo.duration && (
                      <div className="video-duration-badge">
                        {formatDuration(videoInfo.duration)}
                      </div>
                    )}
                  </div>

                  {/* Info */}
                  <div className="video-info">
                    {/* Platform badge */}
                    {ps && (
                      <span className="video-platform-badge" style={{ background: ps.bg, color: ps.color }}>
                        {videoInfo.platform}
                      </span>
                    )}

                    <h2 className="video-title">{videoInfo.title}</h2>

                    <div className="video-meta">
                      {videoInfo.uploader && (
                        <span className="video-meta-item">👤 {videoInfo.uploader}</span>
                      )}
                      {videoInfo.viewCount != null && (
                        <span className="video-meta-item">👁️ {formatViews(videoInfo.viewCount)}</span>
                      )}
                      {videoInfo.duration && (
                        <span className="video-meta-item">⏱️ {formatDuration(videoInfo.duration)}</span>
                      )}
                    </div>

                    {/* Format selector — Video or Audio only */}
                    <div className="format-section">
                      <p className="format-label">Download As</p>

                      <div className="format-tabs">
                        <button
                          id="tab-video"
                          className={`format-tab${formatType === "video" ? " active" : ""}`}
                          onClick={() => { setFormatType("video"); setDownloadError(null); }}
                        >
                          🎬 Video (MP4)
                        </button>
                        <button
                          id="tab-audio"
                          className={`format-tab${formatType === "audio" ? " active" : ""}`}
                          onClick={() => { setFormatType("audio"); setDownloadError(null); }}
                        >
                          🎵 Audio (M4A)
                        </button>
                      </div>

                      {/* Quality badge — shows best available for this video */}
                      <div className="quality-badge-row">
                        <span className="quality-badge">
                          {formatType === "video" ? (
                            <>✨ Best available: <strong>{videoInfo.qualityLabel}</strong></>
                          ) : (
                            <>✨ Best available audio</>
                          )}
                        </span>
                      </div>

                      {/* Download button */}
                      <button
                        id="download-btn"
                        className="btn-download"
                        onClick={handleDownload}
                        disabled={downloading}
                      >
                        {downloading ? (
                          <>
                            <span className="spinner" />
                            {downloadedBytes > 0
                              ? `Downloading… ${formatBytes(downloadedBytes)}${totalBytes > 0 ? ` / ${formatBytes(totalBytes)}` : ""}`
                              : "Preparing… (merging streams)"}
                          </>
                        ) : (
                          <>
                            ⬇️ Download {formatType === "video" ? "Video" : "Audio"}
                          </>
                        )}
                      </button>

                      {/* Progress bar */}
                      {downloading && (
                        <div className="download-progress">
                          <div className="progress-bar-track">
                            {totalBytes > 0 ? (
                              // Determinate: we know the file size
                              <div
                                className="progress-bar-fill"
                                style={{ width: `${progressPct}%` }}
                              />
                            ) : (
                              // Indeterminate: server still preparing / merging
                              <div className="progress-bar-fill progress-bar-indeterminate" />
                            )}
                          </div>
                          {downloadedBytes > 0 && totalBytes > 0 && (
                            <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 6, textAlign: "center" }}>
                              {progressPct}% complete · {formatBytes(downloadedBytes)} of {formatBytes(totalBytes)}
                            </p>
                          )}
                          {downloadedBytes === 0 && (
                            <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 6, textAlign: "center" }}>
                              Server is downloading &amp; merging streams…
                            </p>
                          )}
                        </div>
                      )}

                      {downloadError && (
                        <div className="error-banner" role="alert">
                          ⚠️ {downloadError}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Features */}
            <section className="features-section">
              <h2 className="features-title">Why YouDownload?</h2>
              <div className="features-grid">
                <div className="feature-card">
                  <div className="feature-icon feature-icon-purple">🌐</div>
                  <p className="feature-name">1000+ Supported Sites</p>
                  <p className="feature-desc">
                    Powered by yt-dlp. YouTube, Instagram, TikTok, Twitter and many more — all in one place.
                  </p>
                </div>
                <div className="feature-card">
                  <div className="feature-icon feature-icon-red">🏆</div>
                  <p className="feature-name">Always Best Quality</p>
                  <p className="feature-desc">
                    Automatically selects the highest available resolution — up to 4K on supported platforms.
                  </p>
                </div>
                <div className="feature-card">
                  <div className="feature-icon feature-icon-blue">🎬</div>
                  <p className="feature-name">Video or Audio</p>
                  <p className="feature-desc">
                    Download the full video as MP4, or extract just the audio as a high-quality M4A file.
                  </p>
                </div>
                <div className="feature-card">
                  <div className="feature-icon feature-icon-cyan">🔒</div>
                  <p className="feature-name">No Account Needed</p>
                  <p className="feature-desc">
                    No sign-up, no tracking. Paste your link and download. Completely free, forever.
                  </p>
                </div>
              </div>
            </section>
          </div>
        </main>

        {/* Footer */}
        <footer className="footer">
          <div className="container">
            <p className="footer-text">
              © {new Date().getFullYear()} YouDownload · Built with Next.js &amp; yt-dlp
            </p>
            <p className="footer-disclaimer">
              For personal use only. Respect copyright laws and platform Terms of Service.
              Only download content you own or have permission to download.
            </p>
          </div>
        </footer>
      </div>
    </>
  );
}
