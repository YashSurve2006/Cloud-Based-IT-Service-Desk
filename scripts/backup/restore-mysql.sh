#!/usr/bin/env bash
# ==============================================================================
# CloudDesk ITSM — Safe MySQL Restore Script (Linux / EC2)
# Parses .env literally (no shell eval/source), validates SHA-256 sidecar if
# present, refuses to overwrite non-empty databases, and supports optional
# ADMIN_DB_USER / ADMIN_DB_PASSWORD for least-privilege DB setups.
# ==============================================================================
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <backup.sql|backup.sql.gz> <target_database_name>" >&2
  exit 1
fi

BACKUP_FILE="$1"
TARGET_DB="$2"
ENV_FILE="${ENV_FILE:-/opt/clouddesk/backend/.env}"

if [[ ! -f "$BACKUP_FILE" ]]; then
  echo "ERROR: Backup file not found: $BACKUP_FILE" >&2
  exit 1
fi

if [[ ! "$TARGET_DB" =~ ^[a-zA-Z0-9_]+$ ]]; then
  echo "ERROR: Invalid target database name: $TARGET_DB" >&2
  exit 1
fi

if [[ -f "${BACKUP_FILE}.sha256" ]]; then
  (cd "$(dirname "$BACKUP_FILE")" && sha256sum -c "$(basename "$BACKUP_FILE").sha256")
fi

read_env_var() {
  local key="$1"
  local file="$2"
  local line val
  line="$(grep -E "^[[:space:]]*${key}=" "$file" | tail -n 1 || true)"
  val="${line#*=}"
  printf '%s' "$val"
}

mysql_escape_opt() {
  local s="$1"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  printf '%s' "$s"
}

DB_HOST="${DB_HOST:-$( [[ -f "$ENV_FILE" ]] && read_env_var DB_HOST "$ENV_FILE" || true )}"
DB_PORT="${DB_PORT:-$( [[ -f "$ENV_FILE" ]] && read_env_var DB_PORT "$ENV_FILE" || true )}"
DB_USER="${ADMIN_DB_USER:-$( [[ -f "$ENV_FILE" ]] && read_env_var DB_USER "$ENV_FILE" || true )}"
DB_PASSWORD="${ADMIN_DB_PASSWORD:-$( [[ -f "$ENV_FILE" ]] && read_env_var DB_PASSWORD "$ENV_FILE" || true )}"
DB_SSL="${DB_SSL:-$( [[ -f "$ENV_FILE" ]] && read_env_var DB_SSL "$ENV_FILE" || true )}"

DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
: "${DB_USER:?DB_USER or ADMIN_DB_USER is required}"
: "${DB_PASSWORD:?DB_PASSWORD or ADMIN_DB_PASSWORD is required}"

DEFAULTS_FILE="$(mktemp)"
chmod 600 "$DEFAULTS_FILE"
trap 'rm -f "$DEFAULTS_FILE"' EXIT

{
  printf '[client]\n'
  printf 'host=%s\n' "$DB_HOST"
  printf 'port=%s\n' "$DB_PORT"
  printf 'user=%s\n' "$DB_USER"
  printf 'password="%s"\n' "$(mysql_escape_opt "$DB_PASSWORD")"
} > "$DEFAULTS_FILE"

SSL_ARGS=()
if [[ "${DB_SSL:-false}" == "true" ]]; then
  SSL_ARGS=(--ssl-mode=REQUIRED)
fi

mysql --defaults-extra-file="$DEFAULTS_FILE" "${SSL_ARGS[@]}" \
  -e "CREATE DATABASE IF NOT EXISTS \`${TARGET_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

EXISTING_TABLES="$(mysql --defaults-extra-file="$DEFAULTS_FILE" "${SSL_ARGS[@]}" -N -s \
  -e "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='${TARGET_DB}';")"

if [[ "$EXISTING_TABLES" != "0" ]]; then
  echo "ABORT: Target database '${TARGET_DB}' already contains ${EXISTING_TABLES} table(s). Restore into an empty database only." >&2
  exit 1
fi

if [[ "$BACKUP_FILE" == *.gz ]]; then
  gunzip -c "$BACKUP_FILE" | mysql --defaults-extra-file="$DEFAULTS_FILE" "${SSL_ARGS[@]}" "$TARGET_DB"
else
  mysql --defaults-extra-file="$DEFAULTS_FILE" "${SSL_ARGS[@]}" "$TARGET_DB" < "$BACKUP_FILE"
fi

RESTORED_TABLES="$(mysql --defaults-extra-file="$DEFAULTS_FILE" "${SSL_ARGS[@]}" -N -s \
  -e "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='${TARGET_DB}';")"
echo "RESTORE_OK database=${TARGET_DB} tables=${RESTORED_TABLES}"
