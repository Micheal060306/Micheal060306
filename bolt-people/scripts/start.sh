#!/bin/sh
# Production start (Docker / Railway): sync the tables, then serve.
# Demo data is loaded only when SEED_DEMO=1 (never on a real installation: demo accounts share one password).
# A new installation opens /setup to create the first admin.
set -e
npx prisma db push --skip-generate
if [ "$SEED_DEMO" = "1" ] && [ ! -f "${STORAGE_DIR:-./storage}/.seeded" ]; then
  npx tsx prisma/seed.ts
  mkdir -p "${STORAGE_DIR:-./storage}" && touch "${STORAGE_DIR:-./storage}/.seeded"
fi
exec npx next start -H 0.0.0.0 -p "${PORT:-3000}"
