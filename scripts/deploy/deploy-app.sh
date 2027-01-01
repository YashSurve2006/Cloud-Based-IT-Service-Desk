#!/usr/bin/env bash
# ==============================================================================
# CloudDesk ITSM — EC2 Application Deployment Script
# Run as root (via SSM Session Manager) after pulling clouddesk-release.tar.gz
# and creating /opt/clouddesk/backend/.env (chmod 0640, root:appuser).
# Never overwrites existing .env or database data.
# ==============================================================================
set -euo pipefail

BUNDLE="${1:-/tmp/clouddesk-release.tar.gz}"
APP_ROOT="/opt/clouddesk"
ENV_FILE="${APP_ROOT}/backend/.env"
SKIP_MIGRATE="${SKIP_MIGRATE:-false}"

if [[ ! -f "$BUNDLE" ]]; then
  echo "ERROR: Release bundle not found: $BUNDLE" >&2
  exit 1
fi

if [[ -f "${BUNDLE}.sha256" ]]; then
  (cd "$(dirname "$BUNDLE")" && sha256sum -c "$(basename "$BUNDLE").sha256")
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: Missing production env file at $ENV_FILE. Create it from .env.production.example first." >&2
  exit 1
fi

TMP_EXTRACT="$(mktemp -d)"
trap 'rm -rf "$TMP_EXTRACT"' EXIT
tar -xzf "$BUNDLE" -C "$TMP_EXTRACT"

# Backup existing code (never touches uploads or .env)
TS="$(date -u +%Y%m%d_%H%M%S)"
mkdir -p /var/backups/clouddesk-releases /var/log/clouddesk
if [[ -d "${APP_ROOT}/backend/src" ]]; then
  tar -czf "/var/backups/clouddesk-releases/pre-deploy-${TS}.tar.gz" \
    -C "$APP_ROOT" backend/src backend/migrations frontend/dist 2>/dev/null || true
fi

# Deploy backend & frontend files while preserving backend/.env
rm -rf "${APP_ROOT}/backend/src" "${APP_ROOT}/backend/scripts" "${APP_ROOT}/backend/migrations"
cp -r "${TMP_EXTRACT}/backend/src" "${APP_ROOT}/backend/src"
cp -r "${TMP_EXTRACT}/backend/scripts" "${APP_ROOT}/backend/scripts"
cp -r "${TMP_EXTRACT}/backend/migrations" "${APP_ROOT}/backend/migrations"
cp "${TMP_EXTRACT}/backend/package.json" "${TMP_EXTRACT}/backend/package-lock.json" "${APP_ROOT}/backend/"
cp "${TMP_EXTRACT}/deploy/ecosystem.config.cjs" "${APP_ROOT}/ecosystem.config.cjs"

rm -rf "${APP_ROOT}/frontend/dist"
mkdir -p "${APP_ROOT}/frontend"
cp -r "${TMP_EXTRACT}/frontend/dist" "${APP_ROOT}/frontend/dist"

chown -R appuser:appuser "${APP_ROOT}" /var/log/clouddesk
chown root:appuser "$ENV_FILE"
chmod 640 "$ENV_FILE"

# Install production-only dependencies
su -s /bin/bash appuser -c "cd ${APP_ROOT}/backend && npm ci --omit=dev"

# Apply ONLY pending database migrations (never drops or resets!)
# Note: If runtime DB_USER is least-privilege without DDL rights, pass
# SKIP_MIGRATE=true here and run migrate.js separately with migration credentials.
if [[ "$SKIP_MIGRATE" != "true" ]]; then
  su -s /bin/bash appuser -c "cd ${APP_ROOT}/backend && node scripts/migrate.js --status"
  su -s /bin/bash appuser -c "cd ${APP_ROOT}/backend && node scripts/migrate.js"
fi

# Install Nginx configuration & validate before reload
cp "${TMP_EXTRACT}/deploy/nginx.conf.template" /etc/nginx/sites-available/clouddesk
ln -sf /etc/nginx/sites-available/clouddesk /etc/nginx/sites-enabled/clouddesk
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

# Install backup helper scripts
install -m 750 "${TMP_EXTRACT}/backup/backup-mysql.sh" /usr/local/bin/clouddesk-backup-mysql
install -m 750 "${TMP_EXTRACT}/backup/restore-mysql.sh" /usr/local/bin/clouddesk-restore-mysql

# Start/reload Node.js API under PM2 as non-root appuser
su -s /bin/bash appuser -c "pm2 startOrReload ${APP_ROOT}/ecosystem.config.cjs --update-env && pm2 save"

# Wait for API startup (up to 15s) before asserting liveness & readiness
for i in $(seq 1 15); do
  if curl -fsS http://127.0.0.1:5000/api/v1/health >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

curl -fsS http://127.0.0.1:5000/api/v1/health | jq .
curl -fsS http://127.0.0.1:5000/api/v1/health/ready | jq .
echo "DEPLOY_OK timestamp=${TS}"
