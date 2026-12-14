#!/bin/sh
set -eu

if [ "$#" -ne 2 ]; then
  echo "Usage: sh scripts/demo/new-rehearsal.sh unique_run_suffix postgres_port" >&2
  exit 2
fi

case "$1" in *[!a-z0-9_]*|"") echo "Use lowercase letters, digits and underscores for the run suffix." >&2; exit 2 ;; esac
case "$2" in *[!0-9]*|"") echo "Enter a local PostgreSQL port." >&2; exit 2 ;; esac
test -n "${BETTER_AUTH_SECRET:-}"
test -n "${SKILLSWAP_REHEARSAL_PASSWORD:-}"

database="skillswap_demo_rehearsal_$1"
if [ "${#database}" -gt 63 ]; then
  echo "Choose a shorter rehearsal suffix." >&2
  exit 2
fi
export DATABASE_URL="postgres://skillswap@127.0.0.1:$2/$database"
export SKILLSWAP_PRODUCT_DEMO=true SKILLSWAP_DATA_ORIGIN=rehearsal
export AUTH_REQUIRE_EMAIL_VERIFICATION=false
unset RESEND_API_KEY AUTH_EMAIL_FROM PGHOSTADDR PGSERVICE PGSERVICEFILE

createdb -h 127.0.0.1 -p "$2" -U skillswap "$database"
npm run db:migrate
node --import tsx scripts/demo/seed-profiles.ts
node --import tsx scripts/demo/seed-analytics.ts
node --import tsx scripts/demo/seed-rehearsal.ts
printf 'Fresh rehearsal database: %s\n' "$DATABASE_URL"
