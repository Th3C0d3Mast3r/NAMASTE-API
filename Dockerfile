# One file for every image, so the slow layers (packages, language model) are built once and shared.
# Targets: seed (loads Neo4j), offline (the app), web (the static online app)
FROM node:24-slim AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 MODELS_DIR=/app/models
COPY package.json package-lock.json ./
COPY apps/offline/package.json apps/offline/
COPY apps/web/package.json apps/web/
COPY packages/core/package.json packages/core/
COPY packages/ui/package.json packages/ui/
COPY scripts/package.json scripts/
# No package here needs its install script; onnxruntime's would download GPU files.
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY packages/core/src/config.json packages/core/src/
COPY packages/core/src/embed packages/core/src/embed
COPY scripts/bin/fetch-model.js scripts/bin/
COPY scripts/src/paths.js scripts/src/
RUN node scripts/bin/fetch-model.js

FROM deps AS seed
ENV MODELS_OFFLINE=1
COPY packages packages
COPY scripts scripts
COPY data data
# Does nothing unless data/raw, the model or the thresholds changed since data/index was built.
RUN node scripts/bin/build-index.js
CMD ["node", "scripts/bin/seed.js"]

FROM deps AS build-offline
COPY packages packages
COPY apps/offline apps/offline
COPY data/index/manifest.json data/index/
RUN npm run build -w apps/offline

FROM node:24-slim AS offline
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 MODELS_DIR=/app/models MODELS_OFFLINE=1
COPY --from=build-offline --chown=node:node /app/apps/offline/.next/standalone ./
COPY --from=build-offline --chown=node:node /app/apps/offline/.next/static ./apps/offline/.next/static
COPY --from=deps --chown=node:node /app/models ./models
USER node
EXPOSE 3000
CMD ["node", "apps/offline/server.js"]

FROM seed AS build-web
COPY apps/web apps/web
RUN node scripts/bin/build-bundle.js --with-model && npm run build -w apps/web

FROM nginx:stable-alpine AS web
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build-web /app/apps/web/out /usr/share/nginx/html
EXPOSE 80
