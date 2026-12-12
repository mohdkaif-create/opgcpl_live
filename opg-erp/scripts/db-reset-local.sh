#!/usr/bin/env bash
# Local development only: drops and recreates the schema, applies all migration SQL files in order.
# (Equivalent to `prisma migrate reset` where the Prisma schema engine is available.)
set -euo pipefail
URL="${DATABASE_URL:-postgresql://postgres@127.0.0.1:5432/opg_erp}"
psql "$URL" -q -c 'DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;'
for f in prisma/migrations/*/migration.sql; do psql "$URL" -q -v ON_ERROR_STOP=1 -f "$f" 2>&1 | grep -v NOTICE || true; done
echo "Schema recreated from migrations."
