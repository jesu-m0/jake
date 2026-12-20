# Debian slim (glibc) like api.kage: better-sqlite3 ships prebuilt glibc
# binaries, so `npm install` needs no C toolchain. Stockfish comes from the
# Debian repo (bookworm ships Stockfish 15.1 — server-analysis strength) and
# lands at /usr/games/stockfish; the analysis is 100% local, no external AI.
# zstd decompresses the Lichess puzzle file on the first boot (core/puzzleImport.js).

FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends stockfish zstd \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Manifest first for Docker layer caching.
COPY package.json ./
RUN npm install --omit=dev

# Source (includes src/db/schema.sql).
COPY src/ ./src/

# Data dir for the SQLite file (profiles + games + analyses). Owned by the
# non-root user so the named volume inherits writable ownership on first creation.
RUN mkdir -p /data && chown -R node:node /data
ENV DATA_DIR=/data

EXPOSE 8080

USER node

CMD ["node", "src/server.js"]
