#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-https://rondevu.org}"
CHECK_HEALTH="${2:-}"

check_route() {
  local label="$1"
  local path="$2"
  shift 2
  local tmp_body
  tmp_body="$(mktemp)"
  trap 'rm -f "$tmp_body"' RETURN

  local status
  status="$(curl -sS -L -o "$tmp_body" -w "%{http_code}" "$@" "${BASE_URL}${path}")"
  if [ "$status" -ne 200 ]; then
    echo "[FAIL] ${label} (${path}): expected HTTP 200, got HTTP ${status}" >&2
    exit 1
  fi

  if grep -qE "__next_error__|Application error: a server-side exception|502 Bad Gateway|503 Service" "$tmp_body"; then
    echo "[FAIL] ${label} (${path}): HTTP 200 but error marker detected in HTML" >&2
    exit 1
  fi

  echo "[PASS] ${label} (${path}) -> HTTP ${status}"
}

check_route "login" "/login"
check_route "auth-login" "/auth/login"
check_route "login-malformed-cookie" "/login" -H "Cookie: next-auth.session-token=corrupted.invalid.token; __Secure-next-auth.session-token=corrupted.invalid.token"

if [ "$CHECK_HEALTH" = "--check-health" ]; then
  health_body="$(curl -sS -w "\n%{http_code}" "${BASE_URL}/api/health")"
  health_status="$(echo "$health_body" | tail -n 1)"
  health_json="$(echo "$health_body" | sed '$d')"
  if [ "$health_status" -ne 200 ] || ! echo "$health_json" | grep -q '"ok":true'; then
    echo "[FAIL] health (/api/health) -> HTTP ${health_status} body=${health_json}" >&2
    exit 1
  fi
  echo "[PASS] health (/api/health) -> HTTP ${health_status} ${health_json}"
fi
