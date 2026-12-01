#!/bin/sh
set -e

if [ -f "./node_modules/.bin/prisma" ]; then
  echo "Running Prisma migrations..."
  node_modules/.bin/prisma migrate deploy

  echo "Running seed..."
  node_modules/.bin/tsx prisma/seed.ts
else
  echo "Prisma CLI not found in production deps — skipping migrations & seed."
fi

exec node dist/main
