# AWS Cloud Architecture & Terraform Plan

> **Important Status Notice:** No AWS resources have been created, deployed, or billed yet. Phase 6 added **optional AWS SDK v3 providers** (`S3StorageProvider` and `sns.service.js`) that stay disabled locally without AWS credentials (`FILE_STORAGE_PROVIDER=local`, `AWS_S3_ENABLED=false`, `AWS_SNS_ENABLED=false`). All ARNs, IDs, CIDR ranges, and region names (`ap-south-1` shown as an example region) are **design targets / placeholders**. Provisioning begins in **Phase 7** only after explicit review.

---

## 1. Cloud Service Inventory (Strict Scope)

Only the six requested AWS core services (plus standard VPC networking primitives required to run EC2 and RDS privately) are used:

| AWS Service | Role in Architecture | Why Chosen |
| :--- | :--- | :--- |
| **Amazon EC2** | Application host (Ubuntu Server, Nginx, Node.js/Express API, PM2, CloudWatch Agent) | Full control, predictable low cost, Free Tier eligibility options (`t3.micro`/`t2.micro` for smoke tests, `t3.small` recommended for comfortable demo memory) |
| **Amazon RDS (MySQL)** | Managed MySQL 8.x relational database (`db.t3.micro` / `db.t4g.micro`) | Automated backups, patching, storage encryption, private subnet isolation, no manual DB ops |
| **Amazon S3** | Private ticket attachment object storage | Durable (11 nines), cheap per-GB, keeps binary blobs out of RDS, supports presigned GET URLs |
| **AWS IAM** | EC2 Instance Profile role + scoped deployment user/role | Zero hardcoded AWS access keys on EC2; enforces least-privilege access to S3 prefix, SNS topics, and CloudWatch Logs |
| **Amazon CloudWatch** | Application/Nginx log aggregation, host metrics, metric alarms | Operational visibility into EC2 CPU/mem/disk, API 5xx errors, and RDS storage/connections |
| **Amazon SNS** | Email notification delivery for ticket/critical-incident events & CloudWatch alarms | Decoupled managed pub/sub with native CloudWatch Alarm integration |

*Intentionally excluded to control cost and complexity:* NAT Gateway (saves ~USD 32+/month idle), Application Load Balancer (documented as scale-up option), ElastiCache, SQS, CloudFront, EKS/ECS, and Secrets Manager (noted as enterprise upgrade).

---

## 2. Target AWS Deployment Diagram

```mermaid
flowchart TB
    USR["Internet Users (HTTPS 443)"] --> IGW["Internet Gateway"]

    subgraph VPC["Custom VPC (10.0.0.0/16) — Example Region: ap-south-1"]
        subgraph PubAZ1["Public Subnet A (10.0.1.0/24, AZ-a)"]
            subgraph EC2["Amazon EC2 Instance + Elastic IP (SG: sg-app)"]
                NGX["Nginx (TLS Termination, SPA Static, /api/v1 Proxy)"]
                NODE["Node.js / Express API (127.0.0.1:5000, PM2)"]
                CWA["CloudWatch Agent"]
            end
        end

        subgraph PrivGroup["Private DB Subnet Group (No Internet Route)"]
            subgraph PrivAZ1["Private Subnet A (10.0.10.0/24, AZ-a)"]
                RDS[("Amazon RDS MySQL 8.x (SG: sg-rds, publicly_accessible=false)")]
            end
            subgraph PrivAZ2["Private Subnet B (10.0.20.0/24, AZ-b)"]
                RDS_SUB["RDS Subnet Group Standby AZ (Single-AZ in budget tier)"]
            end
        end
    end

    IGW --> NGX
    NGX --> NODE
    NODE -->|"TCP 3306 only from sg-app"| RDS
    NODE -->|"HTTPS via IAM Role"| S3["Amazon S3 (Private Attachments Bucket)"]
    NODE -->|"HTTPS via IAM Role"| SNS_APP["Amazon SNS (ticket-notifications)"]
    NODE -->|"HTTPS via IAM Role (Critical)"| SNS_OPS["Amazon SNS (infra-critical-alerts)"]
    CWA -->|"HTTPS via IAM Role"| CW["Amazon CloudWatch (Logs & Alarms)"]
    RDS -->|"Built-in Metrics"| CW
    CW -->|"Alarm Actions"| SNS_OPS
```

---

## 3. VPC, Subnet & Routing Plan

| Subnet | CIDR | AZ | Type | Route Table | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `pub-a` | `10.0.1.0/24` | `az-a` | Public | `0.0.0.0/0 → IGW` | Primary EC2 application host (+ Elastic IP) |
| `pub-b` | `10.0.2.0/24` | `az-b` | Public | `0.0.0.0/0 → IGW` | Reserved for future ALB (2-AZ requirement) |
| `priv-db-a` | `10.0.10.0/24` | `az-a` | Private | Local VPC only (`10.0.0.0/16`) | RDS primary instance |
| `priv-db-b` | `10.0.20.0/24` | `az-b` | Private | Local VPC only (`10.0.0.0/16`) | Required 2nd AZ for RDS DB Subnet Group |

*Why no NAT Gateway?* EC2 sits in `pub-a` with tightly restricted Security Group rules, so it reaches S3/SNS/CloudWatch and OS security updates via the IGW directly without paying for a NAT Gateway. RDS stays completely isolated inside `priv-db-*` with zero internet route and `publicly_accessible = false`.

---

## 4. Security Group Matrix (Least Privilege)

### `sg-app` (Attached to EC2)
| Direction | Protocol / Port | Source / Destination | Purpose |
| :--- | :--- | :--- | :--- |
| Inbound | TCP `443` | `0.0.0.0/0` | HTTPS web portal & API |
| Inbound | TCP `80` | `0.0.0.0/0` | HTTP → HTTPS redirect & ACME Certbot challenge |
| Inbound | TCP `22` | `<ADMIN_PUBLIC_IP>/32` **only** | Emergency SSH administration (never `0.0.0.0/0`!) |
| Outbound | TCP `3306` | `sg-rds` | MySQL connection to RDS |
| Outbound | TCP `443` | `0.0.0.0/0` | AWS APIs (S3/SNS/CloudWatch), npm/OS updates, Certbot |
| Outbound | TCP `80` | `0.0.0.0/0` | Ubuntu apt mirror updates (optional) |

### `sg-rds` (Attached to RDS MySQL)
| Direction | Protocol / Port | Source / Destination | Purpose |
| :--- | :--- | :--- | :--- |
| Inbound | TCP `3306` | **`sg-app` (Security Group ID reference only)** | Allows only the backend EC2 instance |
| Outbound | None required | — | RDS responds to established inbound TCP connections |

*Result:* No device on the internet—and not even another untrusted host in the VPC—can reach MySQL port `3306`.

---

## 5. Amazon RDS MySQL Configuration Plan

- **Engine:** MySQL `8.0` (or `8.4` LTS verified supported in target region at Phase 7)
- **Instance Class:** `db.t3.micro` or `db.t4g.micro` (budget/Free Tier check in Phase 7)
- **Storage:** `20 GB gp3` encrypted at rest (AWS-managed KMS key), autoscaling disabled or capped (e.g., max `50 GB`) to prevent runaway costs
- **Networking:** `db_subnet_group` (`priv-db-a`, `priv-db-b`), `publicly_accessible = false`, `vpc_security_group_ids = [sg-rds]`
- **Backup & Maintenance:** Automated daily backups (`7` days retention), maintenance window off-peak IST, `multi_az = false` for budget tier (`true` documented for enterprise HA), `deletion_protection = false` during dev/teardown testing (`true` when demo-frozen)
- **Initial Admin Access / Migrations:** Executed **from EC2** (never by opening port `3306` to the internet!). Optionally verify with SSH local port forwarding over `sg-app` restricted IP when using a GUI DB tool.
- **Database Account Separation:** Create a dedicated least-privilege MySQL app user (`servicedesk_app`) with `SELECT, INSERT, UPDATE, DELETE` only (run migrations using the master/migration user during deploy, not runtime).

---

## 6. Amazon S3 Attachment Storage Plan

- **Bucket Name Pattern:** `it-servicedesk-attachments-<env>-<ACCOUNT_ID>` (globally unique)
- **Block Public Access:** **All 4 settings ON** (`block_public_acls`, `block_public_policy`, `ignore_public_acls`, `restrict_public_buckets`)
- **Encryption:** Default SSE-S3 (`AES256`) enforced via bucket policy denying unencrypted uploads (`s3:x-amz-server-side-encryption`) and non-HTTPS requests (`aws:SecureTransport = false`)
- **Object Ownership:** `BucketOwnerEnforced` (ACLs disabled)
- **Versioning:** Enabled (protects against accidental deletes)
- **Lifecycle Rule:** Abort incomplete multipart uploads after `7 days`; transition noncurrent versions to expire after `30 days` to keep storage minimal
- **Object Key Format:** `tickets/<ticketId>/<uuid>.<ext>` (randomized server-side; original filename lives strictly in MySQL `ticket_attachments.original_name`)
- **Upload / Download Flow:**
  1. Client `POST`s multipart file to Express API (`≤ 10 MB`).
  2. Backend checks auth, ticket access, allowlist, magic bytes, computes SHA-256, uploads via IAM role (`PutObject`), writes metadata to MySQL.
  3. On download, client calls `GET .../download` → Backend verifies RBAC/ownership → generates **5-minute presigned `GetObject` URL** with `ResponseContentDisposition: attachment; filename="<sanitized>"`.

---

## 7. AWS IAM & Least-Privilege Policy Design

- **EC2 Instance Profile (`it-servicedesk-ec2-profile` → role `it-servicedesk-ec2-role`):**
  - Attached directly to EC2 — the AWS SDK automatically retrieves rotating temporary credentials via IMDSv2 (`http_tokens = "required"` enforced!).
  - **Zero static `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` on EC2 or in `.env`.**
- **Conceptual Inline Policy Scope (Implemented in Terraform Phase 7):**
  - **S3 Policy:** `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` scoped strictly to `arn:aws:s3:::<BUCKET_NAME>/tickets/*` (no `s3:*`, no `ListAllMyBuckets`).
  - **SNS Policy:** `sns:Publish` scoped strictly to `arn:aws:sns:<REGION>:<ACCOUNT_ID>:it-servicedesk-ticket-notifications` and `arn:aws:sns:<REGION>:<ACCOUNT_ID>:it-servicedesk-infra-critical-alerts`.
  - **CloudWatch Logs Policy:** `logs:CreateLogStream`, `logs:PutLogEvents`, `logs:DescribeLogStreams` scoped to `/it-servicedesk/<env>/*`, plus `cloudwatch:PutMetricData` constrained by `cloudwatch:namespace = "ITServiceDesk"`.
- **Developer / Terraform IAM Identity:** Separate IAM user or IAM Identity Center role with MFA enabled for running Terraform locally — never root account keys!

---

## 8. Amazon SNS Notification Plan

Two separate SNS topics cleanly separate operational emails from infrastructure alarms:

1. **`it-servicedesk-ticket-notifications`** — Receives ticket lifecycle events (`TICKET_CREATED`, `TICKET_ASSIGNED`, `TICKET_STATUS`, `TICKET_RESOLVED`) when `sns_notifications_enabled = true`.
2. **`it-servicedesk-infra-critical-alerts`** — Receives `CRITICAL` incident creation events from Express **and** CloudWatch Alarm notifications.

> **Real-World AWS Caveat (Important!):** Amazon SNS email subscriptions **must be manually confirmed** by the recipient clicking the AWS confirmation email link. Therefore, **MySQL `notifications` is the primary guaranteed in-app channel for all users**, while SNS delivers email notifications to confirmed IT team/on-call/demo mailboxes (and Sandbox/SES would be needed for arbitrary unsubscribed enterprise employees — noted as a future enhancement outside the 6 core services).

---

## 9. Amazon CloudWatch Monitoring & Alarms Plan

### Log Groups (14-day retention for cost discipline)
- `/it-servicedesk/prod/app` — Express Winston JSON logs
- `/it-servicedesk/prod/nginx-access` — Nginx request logs
- `/it-servicedesk/prod/nginx-error` — Nginx error/proxy logs

### Metrics Collected (via CloudWatch Agent + Native AWS Metrics)
- **EC2:** CPUUtilization, NetworkIn/Out, StatusCheckFailed, plus Agent custom `mem_used_percent` & `disk_used_percent`
- **RDS:** CPUUtilization, FreeStorageSpace, DatabaseConnections, Read/WriteLatency

### Initial Alarms (Action → `infra-critical-alerts` SNS Topic)
| Alarm | Metric / Condition | Purpose |
| :--- | :--- | :--- |
| `ec2-high-cpu` | CPU > 80% for 10 min | Detect runaway API load |
| `ec2-status-check` | StatusCheckFailed > 0 for 2 min | Detect host outage |
| `ec2-low-disk` | Disk used > 80% | Prevent log/app crash |
| `ec2-high-memory` | Memory used > 85% | Catch Node/Nginx memory pressure |
| `rds-low-storage` | FreeStorageSpace < 2 GB | Avoid read-only DB stall |
| `rds-high-cpu` | CPU > 80% for 10 min | Catch slow unindexed queries |
| `api-error-spike` | Metric filter on `"level":"error"` ≥ 10 in 5 min | Application error alerting |

---

## 10. Application Runtime & HTTPS on EC2

- **OS:** Ubuntu 24.04 LTS
- **Reverse Proxy:** Nginx listening on `80`/`443`:
  - Serves `frontend/dist` with cache headers on hashed JS/CSS assets and `try_files $uri /index.html;` SPA fallback.
  - Proxies `/api/v1/*` → `http://127.0.0.1:5000` forwarding `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`.
  - Sets `client_max_body_size 12m;` (slightly above 10 MB Multer limit to return clean JSON `413` from API).
- **Process Manager:** PM2 (with `pm2 startup` systemd integration and log rotation) running Express on loopback `127.0.0.1:5000` as a non-root user (`appuser`).
- **HTTPS / TLS:** Certbot + Let's Encrypt certificate if a domain name is pointed to the Elastic IP (`https://servicedesk.<yourdomain>`). If testing temporarily with raw Elastic IP before attaching a domain, document TLS completion clearly as mandatory before real production use (and never disable `Secure` cookies in production HTTPS).

---

## 11. Environment Configuration Matrix

| Variable | Local Dev (`backend/.env`) | AWS Production (EC2 `root:appuser` `0640` `.env`) |
| :--- | :--- | :--- |
| `NODE_ENV` | `development` | `production` |
| `PORT` | `5000` | `5000` (bound to `127.0.0.1`) |
| `CORS_ORIGIN` | `http://localhost:5173` | `https://<domain>` |
| `DB_HOST` | `127.0.0.1` | `<rds-endpoint>.rds.amazonaws.com` |
| `DB_PORT` | `3306` | `3306` |
| `DB_NAME` | `it_service_desk` | `it_service_desk` |
| `DB_USER` | `root` or local app user | `servicedesk_app` |
| `DB_PASSWORD` | local secret | strong generated secret (never in git) |
| `DB_SSL` | `false` | `true` (RDS CA bundle) |
| `JWT_ACCESS_SECRET` | random 64-hex dev secret | unique 64-hex prod secret |
| `JWT_ACCESS_EXPIRES_IN` | `15m` | `15m` |
| `REFRESH_TOKEN_DAYS` | `7` | `7` |
| `COOKIE_SECURE` | `false` (HTTP localhost) | `true` (HTTPS) |
| `AWS_REGION` | `ap-south-1` (optional) | `ap-south-1` |
| `FILE_STORAGE_PROVIDER` | `local` | `s3` |
| `LOCAL_UPLOAD_DIR` | `storage/uploads` | `storage/uploads` (temp staging only) |
| `MAX_ATTACHMENT_SIZE_MB` | `10` | `10` |
| `AWS_S3_ENABLED` | `false` | `true` |
| `AWS_S3_BUCKET` | empty | `<terraform-output-bucket>` |
| `AWS_SNS_ENABLED` | `false` | `true` |
| `AWS_SNS_TOPIC_ARN` | empty | `<terraform-output-topic-arn>` |
| `AWS_SNS_CRITICAL_TOPIC_ARN` | empty | `<terraform-output-critical-arn>` |

*(Frontend `frontend/.env.example` contains **only** `VITE_API_BASE_URL=/api/v1` — zero secrets, zero AWS keys, zero DB details!)*

---

## 12. Terraform Infrastructure Plan (Phase 7)

Under `infrastructure/terraform/`:
- `providers.tf` — Pins Terraform version and `hashicorp/aws` provider `~> 5.x` with `default_tags` (`Project = "IT-Service-Desk"`, `Environment`, `ManagedBy = "Terraform"`).
- `variables.tf` — `aws_region`, `environment`, `admin_ssh_cidr`, `ec2_instance_type`, `rds_instance_class`, `db_name`, `db_master_username`, `db_master_password` (`sensitive = true`), `alert_email`, `domain_name`.
- `modules/`: `vpc`, `security_groups`, `iam`, `s3`, `sns`, `rds`, `ec2`, `cloudwatch`.
- `outputs.tf` — `ec2_public_ip`, `rds_endpoint` (non-secret host), `s3_bucket_name`, `sns_ticket_topic_arn`, `sns_critical_topic_arn`, `cloudwatch_log_group`.
- **State Security:** `*.tfstate*` and `terraform.tfvars` are strictly `.gitignore`d (never committed!). For solo student work, local encrypted-disk state is acceptable with strict backup; for teams, configure a versioned/encrypted S3 remote backend.
- **Planned AWS CLI Commands (Phases 7–8):**
  - `aws sts get-caller-identity` (verify IAM identity before Terraform)
  - `aws s3 ls s3://<bucket>/tickets/` (verify uploads)
  - `aws logs tail /it-servicedesk/prod/app --follow` (verify CloudWatch streaming)
  - `aws sns list-subscriptions-by-topic --topic-arn <arn>` (confirm email subscription status)
  - `aws rds describe-db-instances --query 'DBInstances[*].[DBInstanceIdentifier,PubliclyAccessible,DBInstanceStatus]'` (verify private DB evidence for CA-II report!)

---

## 13. Budget Considerations & Enterprise Upgrade Path

- **Student Budget Strategy (No Live Pricing Assumed):** Use Free Tier-eligible sizes where available (`t2.micro`/`t3.micro` for early tests, `db.t3.micro`/`db.t4g.micro` single-AZ, 20 GB gp3, 14-day CloudWatch log retention, **zero NAT Gateway**, **zero ALB**). **Always run `terraform destroy` after final CA-II evaluation** (and set a zero-surprise AWS Billing Budget alarm in your AWS Console!).
- **Enterprise Production Upgrade Path (Post-CA-II):**
  1. Add **ALB + ACM TLS** across 2 public subnets with **Auto Scaling Group** (2+ EC2 instances).
  2. Enable **Multi-AZ RDS** + read replica for reporting queries.
  3. Move runtime secrets from root-owned `.env` to **AWS Secrets Manager / SSM Parameter Store**.
  4. Add **VPC Gateway Endpoint for S3** and **AWS WAF** in front of ALB.
  5. Use **Amazon SES** for transactional emails to arbitrary employees without SNS confirmation steps.
  6. Add CI/CD pipeline (GitHub Actions) running lint, tests, build, and staged deployments.
