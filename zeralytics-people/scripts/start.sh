#!/bin/sh
# Production start: sync the schema, load demo data on the very first boot only, then serve.
set -e
npx prisma db push --skip-generate
if [ ! -f "${STORAGE_DIR:-./storage}/.seeded" ]; then
  npx tsx prisma/seed.ts
  mkdir -p "${STORAGE_DIR:-./storage}" && touch "${STORAGE_DIR:-./storage}/.seeded"
fi
exec npx next start -H 0.0.0.0 -p "${PORT:-3000}"
