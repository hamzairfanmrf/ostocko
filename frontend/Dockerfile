# syntax=docker/dockerfile:1

# ─── base ────────────────────────────────────────────────────────────────────
# corepack is the official way to manage pnpm in Node.js 24 images
FROM node:24-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME/bin:$PATH"
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate

# ─── fetch ───────────────────────────────────────────────────────────────────
# pnpm fetch only needs the lockfile — this layer is only busted when
# dependencies change, not when application code changes
FROM base AS fetch
WORKDIR /app
COPY pnpm-lock.yaml ./
RUN pnpm fetch

# ─── deps ────────────────────────────────────────────────────────────────────
FROM fetch AS deps
COPY package.json ./
# The postinstall hook runs this script, so it must exist before `pnpm install`.
COPY scripts/generate-geo.mjs ./scripts/generate-geo.mjs
RUN pnpm install --frozen-lockfile --offline

# ─── builder ─────────────────────────────────────────────────────────────────
FROM deps AS builder
COPY . .
# NEXT_PUBLIC_* values are inlined into the browser bundle at build time.
ARG NEXT_PUBLIC_API_URL=http://localhost:3001
ARG NEXT_PUBLIC_PADDLE_CLIENT_TOKEN=
ARG NEXT_PUBLIC_PADDLE_ENVIRONMENT=sandbox
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_PADDLE_CLIENT_TOKEN=$NEXT_PUBLIC_PADDLE_CLIENT_TOKEN \
    NEXT_PUBLIC_PADDLE_ENVIRONMENT=$NEXT_PUBLIC_PADDLE_ENVIRONMENT
# STANDALONE_BUILD=1 enables `output: 'standalone'` in next.config.ts.
# Do NOT set this on Vercel — Vercel's own tracing breaks with standalone + pnpm
# (ENOTDIR mkdir .../.pnpm/...). Vercel builds with the default (non-standalone) mode.
ENV STANDALONE_BUILD=1
RUN pnpm run build

# ─── runner ──────────────────────────────────────────────────────────────────
# Minimal production image using Next.js standalone output
FROM node:24-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# standalone output + static assets + public folder
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# i18n message files must be present at runtime
COPY --from=builder --chown=nextjs:nodejs /app/messages ./messages

USER nextjs

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
