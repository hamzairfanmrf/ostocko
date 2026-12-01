# syntax=docker/dockerfile:1
ARG NODE_VERSION=22

# ──────────────────────────────────────────────────────────────
# Base: node alpine + pnpm pinned (avoids corepack hitting registry)
# ──────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION}-alpine AS base
ARG PNPM_VERSION=10.33.0
RUN npm install -g pnpm@${PNPM_VERSION} && npm cache clean --force

# ──────────────────────────────────────────────────────────────
# Fetch: prime the virtual store from the lockfile only.
# This layer is invalidated only when pnpm-lock.yaml changes,
# giving maximum Docker layer cache re-use across builds.
# ──────────────────────────────────────────────────────────────
FROM base AS fetch
WORKDIR /app
COPY pnpm-lock.yaml ./
RUN pnpm fetch

# ──────────────────────────────────────────────────────────────
# Build: full deps + Prisma 7 generate + NestJS compile
# Native modules (bcrypt) require python3/make/g++ on alpine.
# ──────────────────────────────────────────────────────────────
FROM fetch AS build
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY . .
RUN pnpm install --offline --frozen-lockfile
# Prisma 7: output is required in schema.prisma — set to ../src/prisma/generated
# (inside sourceRoot) so the SWC builder emits it into dist.
RUN pnpm exec prisma generate
RUN pnpm build

# ──────────────────────────────────────────────────────────────
# Prod-deps: production dependencies only (no devDeps).
# Also needs native build tools for bcrypt.
# ──────────────────────────────────────────────────────────────
FROM fetch AS prod-deps
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --offline --frozen-lockfile --prod

# ──────────────────────────────────────────────────────────────
# Runner: minimal production image — no build tools, no devDeps
# ──────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION}-alpine AS runner

RUN addgroup --system --gid 1001 nodejs \
 && adduser  --system --uid 1001 nestjs

WORKDIR /app

# Production node_modules (prod deps only)
COPY --from=prod-deps --chown=nestjs:nodejs /app/node_modules ./node_modules

# Compiled NestJS application
COPY --from=build --chown=nestjs:nodejs /app/dist ./dist

# Prisma 7: copy schema, migrations, and generated client
COPY --from=build --chown=nestjs:nodejs /app/prisma        ./prisma
COPY --from=build --chown=nestjs:nodejs /app/src/prisma/generated ./src/prisma/generated
COPY --from=build --chown=nestjs:nodejs /app/prisma.config.ts ./prisma.config.ts
COPY --from=build --chown=nestjs:nodejs /app/package.json  ./package.json

COPY --chown=nestjs:nodejs entrypoint.sh ./
RUN chmod +x entrypoint.sh

USER nestjs
EXPOSE 3001
ENV NODE_ENV=production

# Health check — used by Docker and by the CD deploy script to confirm the
# container is alive before marking the deployment as successful.
# wget is available on alpine; curl is not installed by default.
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget -qO- http://localhost:3001/api/health || exit 1

ENTRYPOINT ["./entrypoint.sh"]
