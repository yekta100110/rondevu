#!/bin/sh
set -eu

# Replace the statically built BUILT_NEXT_PUBLIC_WEBAPP_URL with run-time NEXT_PUBLIC_WEBAPP_URL
# NOTE: if these values are the same, this will be skipped.
if [ -n "${BUILT_NEXT_PUBLIC_WEBAPP_URL:-}" ] && [ -n "${NEXT_PUBLIC_WEBAPP_URL:-}" ]; then
  scripts/replace-placeholder.sh "$BUILT_NEXT_PUBLIC_WEBAPP_URL" "$NEXT_PUBLIC_WEBAPP_URL"
fi

DB_HOST="${DATABASE_HOST:-}"
if [ -z "$DB_HOST" ] && [ -n "${DATABASE_URL:-}" ]; then
  # Extract host:port from postgresql://user:pass@host:port/db
  DB_HOST=$(printf '%s' "$DATABASE_URL" | sed -E 's#^[a-zA-Z0-9+.-]+://([^/@]+@)?([^/?]+).*#\2#')
fi

if [ -n "$DB_HOST" ]; then
  scripts/wait-for-it.sh "$DB_HOST" -- echo "database is up"
fi

npx prisma migrate deploy --schema packages/prisma/schema.prisma
npx ts-node --transpile-only scripts/seed-app-store.ts
exec yarn start
