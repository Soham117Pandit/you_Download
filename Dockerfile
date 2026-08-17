# Use official Node.js LTS slim image
FROM node:20-slim

# Install yt-dlp + system deps (python3 for yt-dlp, curl for download, ffmpeg as fallback)
RUN apt-get update && apt-get install -y \
    python3 \
    curl \
    xz-utils \
    && rm -rf /var/lib/apt/lists/*

# Install yt-dlp globally
RUN curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
    && chmod +x /usr/local/bin/yt-dlp

WORKDIR /app

# Copy package files — npm install will also install ffmpeg-static (bundled ffmpeg binary)
COPY package*.json ./
RUN npm ci

# Copy source and build
COPY . .
RUN npm run build

# Symlink yt-dlp into /app/bin so the app finds it
RUN mkdir -p /app/bin && ln -sf /usr/local/bin/yt-dlp /app/bin/yt-dlp

EXPOSE 3000
ENV NODE_ENV=production
ENV PORT=3000

CMD ["npm", "start"]
