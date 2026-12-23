# Jake in one image: the web (Next.js, port 3000) and its API (Express, port 8080, which only the
# web talks to). start.sh runs both.

# The web is plain JavaScript, so it's built once, on the builder's own architecture.
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS web
WORKDIR /build
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_OUTPUT=standalone API_PROXY_TARGET=http://127.0.0.1:8080
COPY ui.jake/package.json ui.jake/package-lock.json ./
RUN npm ci
COPY ui.jake/ ./
RUN npm run build

# Debian (glibc), not alpine: better-sqlite3 ships prebuilt binaries for it.
FROM node:22-bookworm-slim

# Stockfish does the analysis; zstd unpacks the Lichess puzzle file on the first start.
RUN apt-get update \
  && apt-get install -y --no-install-recommends stockfish zstd \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app/api
COPY api.jake/package.json ./
RUN npm install --omit=dev
COPY api.jake/src/ ./src/

WORKDIR /app/web
COPY --from=web /build/.next/standalone ./
COPY --from=web /build/.next/static ./.next/static
COPY --from=web /build/public ./public

COPY start.sh /app/start.sh
WORKDIR /app/api

# Owned by the non-root user, so a new volume can be written to.
RUN mkdir -p /data && chown -R node:node /data
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 DATA_DIR=/data AUTH_MODE=none
VOLUME /data
EXPOSE 3000
USER node
CMD ["bash", "/app/start.sh"]
