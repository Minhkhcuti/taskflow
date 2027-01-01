#!/bin/bash
set -eu
export AUTH_ORIGIN="${AUTH_ORIGIN:-${RENDER_EXTERNAL_URL:-}}"
: "${AUTH_ORIGIN:?Set the HTTPS public origin}"
: "${JWT_SECRET:?Set a random Base64 secret}"
: "${DB_USERNAME:?Missing PostgreSQL username}"
: "${DB_PASSWORD:?Missing PostgreSQL password}"
export DB_URL="${DB_URL:-jdbc:postgresql://${PGHOST:?}:${PGPORT:-5432}/${PGDATABASE:?}}"
export AUTH_COOKIE_SECURE=true
java -XX:MaxRAMPercentage=55 -jar /app/app.jar --server.address=127.0.0.1 --server.port=8091 &
api=$!
caddy run --config /app/Caddyfile --adapter caddyfile &
edge=$!
trap 'kill "$api" "$edge" 2>/dev/null || true' EXIT
trap 'exit 0' TERM INT
wait -n
exit 1
