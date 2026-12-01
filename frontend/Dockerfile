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
RUN pnpm install --frozen-lockfile --offline

# ─── builder ─────────────────────────────────────────────────────────────────
FROM deps AS builder
COPY . .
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
