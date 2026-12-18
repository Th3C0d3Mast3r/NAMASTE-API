# Build context: repository root (see docker-compose.yml)
FROM node:24-slim AS build
WORKDIR /app
COPY . .
RUN npm ci --no-audit --no-fund \
 && npm run build -w apps/offline

FROM node:24-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app/apps/offline/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/offline/.next/static ./apps/offline/.next/static
USER node
EXPOSE 3000
CMD ["node", "apps/offline/server.js"]
