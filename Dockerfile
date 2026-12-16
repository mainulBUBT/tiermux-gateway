# Node 22 for the built-in node:sqlite module: no native build toolchain, no
# better-sqlite3 compile step, so the image builds identically on arm64 and amd64.
FROM node:22-alpine

WORKDIR /app

# Dependencies first so a source-only change reuses the cached layer.
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

COPY src ./src
COPY node-entry.js ./

ENV NODE_ENV=production
ENV PORT=8788
ENV DATA_DIR=/data

# Declared so a `docker run` with no -v still keeps state across restarts.
VOLUME ["/data"]
EXPOSE 8788

# The panel's own endpoint, which needs no credential and touches no provider.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8788/api/hello || exit 1

# Run unprivileged; /data is chowned so the volume stays writable.
RUN mkdir -p /data && chown -R node:node /data /app
USER node

CMD ["node", "node-entry.js"]
