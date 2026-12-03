# Build stage: bundles, minifies and precompresses the site. Dev tools never reach the runtime image.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY src ./src
COPY scripts ./scripts
COPY content ./content
RUN node scripts/build.mjs

# Runtime stage: Node + the zero-dependency server + static files only (no node_modules).
FROM node:24-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
WORKDIR /app
COPY --chown=node:node server ./server
COPY --chown=node:node --from=build /app/dist ./dist
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
# Heap capped well under the container limit (the server holds no data in memory).
# --lite-mode disables the optimizing compilers: measured RSS after 9000 requests 93 MB -> 57 MB (docs/memoire.md).
CMD ["node", "--max-old-space-size=48", "--lite-mode", "server/server.mjs", "--root=dist"]
