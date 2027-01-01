# CloudDesk ITSM — AWS Deployment Guide (`ap-southeast-2`)

> **Prerequisite Gate:** Do **not** begin Step 2 until the project activation blocker documented in [DEPLOYMENT_STATUS.md](DEPLOYMENT_STATUS.md) is cleared and every target service passes read-only checks.

---

## Architecture Summary

- **Default (Option B — Credit-Saver, `enable_rds = false`):**  
  `Users (HTTPS) → CloudFront (*.cloudfront.net) → EC2 t4g.micro (Nginx + Node.js/PM2 + loopback MySQL 8.0) → Private S3 (attachments & backups) + CloudWatch Logs/Alarms`
- **Optional (Option A — Managed DB, `enable_rds = true`):**  
  Adds two private DB subnets + `sg-rds` (TCP `3306` from `sg-app` only) + private RDS MySQL 8.0 (`db.t4g.micro`, encrypted `20 GB gp3`).
- **Remote Administration:** AWS SSM Session Manager (**no SSH port `22` open to the internet**).
- **Secrets & AWS Credentials:** Zero static AWS access keys on EC2 — AWS SDK v3 uses the EC2 IAM Instance Profile with **IMDSv2 required**.

---

## Step 1 — Local Preparation & Verified Backup

```powershell
# 1. Run quality checks
npm run lint
npm test
npm run build

# 2. Create SHA-256-verified MySQL backup (never modifies source DB)
.\scripts\backup\backup-local-mysql.ps1

# 3. Build leak-free release tarball (dist-release/clouddesk-release.tar.gz)
.\scripts\deploy\build-release.ps1
```

---

## Step 2 — Re-Verify AWS Activation & Plan State

```powershell
aws sts get-caller-identity --profile clouddesk-itsm
aws freetier get-account-plan-state --profile clouddesk-itsm
aws ec2 describe-availability-zones --region ap-southeast-2 --profile clouddesk-itsm
aws s3api list-buckets --region ap-southeast-2 --profile clouddesk-itsm
aws logs describe-log-groups --region ap-southeast-2 --profile clouddesk-itsm
```

Stop immediately if any command returns `OptInRequired`, `NotSignedUp`, `SubscriptionRequiredException`, or `UnauthorizedException`.

---

## Step 3 — Terraform Validation & Plan (Approval Gate)

*(Terraform `v1.17.3` is already installed locally and `terraform init -backend=false`, `fmt`, and `validate` have passed with 0 errors / 0 warnings.)*

```powershell
cd "J:\Cloud-Based IT Service Desk\infrastructure\terraform"
Copy-Item terraform.tfvars.example terraform.tfvars
terraform init
terraform fmt -check -recursive
terraform validate
terraform plan -out=tfplan
```

Review every resource, check [AWS_COST_ESTIMATE.md](AWS_COST_ESTIMATE.md), verify `Free Plan` eligibility, and **obtain explicit approval** before running:

```powershell
terraform apply tfplan
terraform output
```

---

## Step 4 — Database Setup & Safe Migration (Zero Data Loss)

1. Connect via SSM Session Manager (command from `terraform output ssm_connect_command`):
   - **Option B (local MySQL 8.0):** Create database `it_service_desk` (`utf8mb4_unicode_ci`) and a dedicated least-privilege MySQL app user (`clouddesk_app` with `SELECT, INSERT, UPDATE, DELETE` only — run `scripts/migrate.js` using a migration user during deploy only).
   - **Option A (private RDS):** Connect from EC2 only (`DB_SSL=true`).
2. Upload your verified `.sql` dump + `.sha256` privately via S3 `backups/mysql/` (delete temp transfer copy after verifying).
3. Restore into an **empty** database using the safe restore helper:

```bash
sudo ENV_FILE=/opt/clouddesk/backend/.env \
  /usr/local/bin/clouddesk-restore-mysql /tmp/it_service_desk_backup.sql it_service_desk
```

4. Check migration status (never drops or resets existing tables):

```bash
sudo -u appuser bash -c "cd /opt/clouddesk/backend && node scripts/migrate.js --status"
```

---

## Step 5 — Configure Production `.env` & Deploy App

1. Copy `.env.production.example` to `/opt/clouddesk/backend/.env` (`chown root:appuser`, `chmod 0640`).
2. Set real values (never commit or paste in chat):
   - `FRONTEND_URL` → `https://<cloudfront-domain>` from `terraform output public_https_url`
   - `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_SSL` (`false` for Option B loopback, `true` for Option A RDS)
   - Unique 96-hex `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`
   - `COOKIE_SECURE=true`, `TRUST_PROXY=true`, `AWS_REGION=ap-southeast-2`
   - `FILE_STORAGE_PROVIDER=s3`, `AWS_S3_ENABLED=true`, `AWS_S3_BUCKET=<terraform output s3_bucket_name>`
   - `AWS_SNS_ENABLED=false` (set `true` only after creating topics, confirming emails, and toggling `sns_notifications_enabled` in Admin → System Settings)
3. Upload `dist-release/clouddesk-release.tar.gz` (and `.sha256`) privately from Windows via AWS CLI to the `releases/` prefix (14-day auto-expiry, read-only `s3:GetObject` granted to the EC2 IAM role), then pull & deploy inside SSM Session Manager:

```powershell
aws s3 cp "J:\Cloud-Based IT Service Desk\dist-release\clouddesk-release.tar.gz" `
  "s3://<s3-bucket-name>/releases/clouddesk-release.tar.gz" --sse AES256 --profile clouddesk-itsm
aws s3 cp "J:\Cloud-Based IT Service Desk\dist-release\clouddesk-release.tar.gz.sha256" `
  "s3://<s3-bucket-name>/releases/clouddesk-release.tar.gz.sha256" --sse AES256 --profile clouddesk-itsm
```

```bash
aws s3 cp s3://<s3-bucket-name>/releases/clouddesk-release.tar.gz /tmp/clouddesk-release.tar.gz --region ap-southeast-2
aws s3 cp s3://<s3-bucket-name>/releases/clouddesk-release.tar.gz.sha256 /tmp/clouddesk-release.tar.gz.sha256 --region ap-southeast-2
mkdir -p /tmp/cd-extract && tar -xzf /tmp/clouddesk-release.tar.gz -C /tmp/cd-extract deploy/deploy-app.sh
sudo SKIP_MIGRATE=true bash /tmp/cd-extract/deploy/deploy-app.sh /tmp/clouddesk-release.tar.gz
```

*(Pass `SKIP_MIGRATE=true` when `DB_USER` is the least-privilege `clouddesk_app` account without DDL rights; apply future SQL migrations separately with migration credentials.)*

4. Enable PM2 startup across reboots:

```bash
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u appuser --hp /home/appuser
```

---

## Step 6 — Post-Deployment Verification

```powershell
node scripts/health-check/verify-deployment.mjs https://<cloudfront-domain>
```

Then verify in browser:
- Admin login, dashboard, and Admin user provisioning (internal ITSM — no public self-registration).
- Technician & Employee RBAC restrictions (Employees get `403` on Admin/Technician routes and never see internal notes).
- Ticket creation, assignment, resolution, attachments (private S3 + presigned download), and notifications.
- Direct HTTP access to EC2 public IP returns **`403`** when CloudFront `X-Origin-Verify` is active.

---

## Step 7 — Backups, Restoration & Teardown

- **Automated daily MySQL backup (Option B or A):** Add a root cron job running `/usr/local/bin/clouddesk-backup-mysql` (uploads gzipped SHA-256-verified dump to private `s3://<bucket>/backups/mysql/` with 30-day expiry).
- **Restore test:** Always test restore into a **separate empty database** first using `/usr/local/bin/clouddesk-restore-mysql`.
- **Clean teardown (avoid ongoing spend):** Export DB + S3 locally first, then run `terraform destroy` in `infrastructure/terraform/`.
