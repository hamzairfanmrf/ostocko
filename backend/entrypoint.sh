#!/bin/sh
set -e

if [ -f "./node_modules/.bin/prisma" ]; then
  echo "Running Prisma migrations..."
  node_modules/.bin/prisma migrate deploy

  # Production seed only: idempotent (platform settings, roles, billing
  # registry, and a platform owner from SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD).
  # NODE_ENV is forced so the destructive demo seed can never run here.
  if [ "${RUN_SEED:-true}" = "true" ]; then
    echo "Running production seed..."
    NODE_ENV=production node_modules/.bin/tsx prisma/seed.ts
  fi
else
  echo "Prisma CLI not found in production deps — skipping migrations & seed."
fi

exec node dist/main
