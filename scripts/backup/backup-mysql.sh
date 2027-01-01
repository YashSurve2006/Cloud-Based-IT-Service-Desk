#!/usr/bin/env bash
# ==============================================================================
# CloudDesk ITSM — Production MySQL Backup Script (Linux / EC2)
# Parses .env literally (no shell eval/source), writes gzipped SHA-256-verified
# mysqldump, and optionally uploads to private S3 backups/mysql/ via IAM role.
# ==============================================================================
set -euo pipefail

ENV_FILE="${ENV_FILE:-/opt/clouddesk/backend/.env}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/clouddesk}"
KEEP_LOCAL_DAYS="${KEEP_LOCAL_DAYS:-7}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: Env file not found: $ENV_FILE" >&2
  exit 1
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

DB_HOST="${BACKUP_DB_HOST:-$(read_env_var DB_HOST "$ENV_FILE")}"
DB_PORT="${BACKUP_DB_PORT:-$(read_env_var DB_PORT "$ENV_FILE")}"
DB_NAME="${BACKUP_DB_NAME:-$(read_env_var DB_NAME "$ENV_FILE")}"
DB_USER="${BACKUP_DB_USER:-$(read_env_var DB_USER "$ENV_FILE")}"
DB_PASSWORD="${BACKUP_DB_PASSWORD:-$(read_env_var DB_PASSWORD "$ENV_FILE")}"
DB_SSL="$(read_env_var DB_SSL "$ENV_FILE")"
AWS_S3_ENABLED="$(read_env_var AWS_S3_ENABLED "$ENV_FILE")"
AWS_S3_BUCKET="$(read_env_var AWS_S3_BUCKET "$ENV_FILE")"
AWS_REGION="$(read_env_var AWS_REGION "$ENV_FILE")"

DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
AWS_REGION="${AWS_REGION:-ap-southeast-2}"

: "${DB_NAME:?DB_NAME is required}"
: "${DB_USER:?DB_USER is required}"
: "${DB_PASSWORD:?DB_PASSWORD is required}"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

TS="$(date -u +%Y%m%d_%H%M%S)"
DUMP_PATH="${BACKUP_DIR}/${DB_NAME}_${TS}.sql.gz"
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

mysqldump --defaults-extra-file="$DEFAULTS_FILE" \
  "${SSL_ARGS[@]}" \
  --single-transaction \
  --routines \
  --triggers \
  --events \
  --hex-blob \
  --default-character-set=utf8mb4 \
  --set-gtid-purged=OFF \
  --no-tablespaces \
  "$DB_NAME" | gzip -9 > "$DUMP_PATH"

chmod 600 "$DUMP_PATH"
(cd "$BACKUP_DIR" && sha256sum "$(basename "$DUMP_PATH")" > "$(basename "$DUMP_PATH").sha256")
echo "Backup created: $DUMP_PATH ($(stat -c%s "$DUMP_PATH") bytes)"

if [[ "${AWS_S3_ENABLED:-false}" == "true" && -n "${AWS_S3_BUCKET:-}" ]]; then
  aws s3 cp "$DUMP_PATH" "s3://${AWS_S3_BUCKET}/backups/mysql/$(basename "$DUMP_PATH")" \
    --region "$AWS_REGION" --sse AES256 --only-show-errors
  aws s3 cp "${DUMP_PATH}.sha256" "s3://${AWS_S3_BUCKET}/backups/mysql/$(basename "$DUMP_PATH").sha256" \
    --region "$AWS_REGION" --sse AES256 --only-show-errors
  echo "Uploaded backup to s3://${AWS_S3_BUCKET}/backups/mysql/"
fi

find "$BACKUP_DIR" -name "${DB_NAME}_*.sql.gz*" -mtime +"$KEEP_LOCAL_DAYS" -delete
