# CloudDesk ITSM — Deployment Status & Activation Checklist

**Last Updated:** 2027-01-01 17:53 IST  
**AWS Project:** `IT SERVICE DESK` (`ap-southeast-2`, CLI profile `clouddesk-itsm`)  
**Current Overall Status:** **LOCAL PREPARATION COMPLETE — AWS DEPLOYMENT BLOCKED PENDING PROJECT ACTIVATION**

---

## 1. Phase Tracker

| Phase | Status | Summary |
| :--- | :--- | :--- |
| **Phase A — Application Preparation** | **COMPLETE** | Baseline lint/tests/build passed; AWS env var mismatch fixed with backward compatibility (`backend/src/config/env.js` + `backend/.env` + `backend/.env.example` + `.env.production.example` + `backend/tests/env.test.js`); verified MySQL backup & isolated restore passed (29 tables, 270 rows, 4 migrations, 0 mismatches); Terraform IaC + deploy/backup/health-check scripts created. |
| **Phase B — Infrastructure Validation** | **LOCAL VALIDATION PASSED / AWS PLAN BLOCKED** | HashiCorp Terraform **`v1.17.3`** installed from official source; `terraform init -backend=false`, `terraform fmt -check -recursive`, and `terraform validate` all exited **`0` with 0 errors and 0 warnings**. `terraform plan` remains blocked because AWS still returns `OptInRequired` / `NotSignedUp` / `SubscriptionRequiredException` / `UnauthorizedException`. |
| **Phase C — Deployment Approval** | **PENDING** | Waiting for (1) AWS project activation, (2) live `terraform plan` review, and (3) your explicit approval before creating any resource. |
| **Phase D — Provisioning & Deployment** | **NOT STARTED** | **Zero AWS resources have been created.** |
| **Phase E — Post-Deploy Verification** | **NOT STARTED** | Will run `scripts/health-check/verify-deployment.mjs` + full end-to-end checks after Phase D. |

---

## 2. Active AWS Blocker (Verified Three Times: 17:20, 17:25, 17:53 IST)

Every tested infrastructure service returns an activation/subscription error:

- **`EC2`, `RDS`, `SNS`, `CloudWatch Alarms`, `CloudFront`, `Route 53`, `Elastic Beanstalk`, `SES`, `SQS`:** `OptInRequired`
- **`S3`:** `NotSignedUp`
- **`CloudWatch Logs`, `ACM`, `Lightsail`, `Lambda`, `DynamoDB`, `ECS`, `SSM`, `KMS`, `Secrets Manager`:** `SubscriptionRequiredException`
- **`Amplify` (verbatim):** `UnauthorizedException: Please complete sign-up for your AWS Account and ensure a payment method has been added.`
- **`aws freetier get-account-plan-state`:**
  - `accountPlanType`: `"PAID"`
  - `accountPlanStatus`: **`"NOT_STARTED"`**
  - `accountPlanRemainingCredits`: **`$100.00 USD`** (expires `2027-07-01`)
- **`CloudDesk-ITSM-Budget`:** `$10.00 USD / month`, Actual Spend `$0.00 USD`.

> [!WARNING]
> **Do NOT upgrade to the Paid Plan, activate Advanced Features, or bypass restrictions.**  
> `ap-southeast-2` is already `ENABLED_BY_DEFAULT`, so this is an account/project activation issue — not a Region opt-in issue.

---

## 3. Manual Project Activation Checklist (Complete in Your Browser)

1. Open **[AWS Settings](https://settings.aws.com/)** and sign in to project **`IT SERVICE DESK`** (`ap-southeast-2`).
2. Check **Home / Overview / Billing / Payments** for any pending **complete sign-up**, **identity/phone verification**, or **payment method verification** prompt. Complete only the verification required to finish initial sign-up — **do not** select **Upgrade to Paid Plan** or **Activate Advanced Features**.
3. Confirm and note:
   - Your actual **plan type** (why the CLI reports `accountPlanType: "PAID"`, `accountPlanStatus: "NOT_STARTED"` while your UI says Free Plan).
   - Your actual **remaining credit balance** (`$20 USD` shown in UI vs `$100 USD` reported by API; note `$20` matches the single completed Budgets activity reward).
   - Whether a **spend limit** is active on the project.
4. Wait up to **24 hours** if you just completed sign-up today (`2027-01-01`). If services still return `OptInRequired` / `NotSignedUp` after 24 hours, open a free **Account & Billing Support** case in AWS Support Center requesting activation review.
5. Once active, reply here so I can re-run the read-only audit, run `terraform validate` + `terraform plan`, and present the exact resource/cost approval table.

---

## 4. Application Design Note (Authentication)

- CloudDesk ITSM is an **internal enterprise IT portal** — **public self-registration does not exist by design**. Accounts are provisioned exclusively by an `ADMIN` user via `/api/v1/users` (see `backend/src/routes/auth.routes.js` and `docs/SECURITY_PLAN.md`). Phase E verification will test Admin login, Admin user provisioning, forced temp-password change, Technician/Employee RBAC, refresh-token rotation, and logout.

---

## 5. Pending Agent Toolkit Items (`setup.md`)

- `setup.md` Step 6 (`aws agent-toolkit list-available-skills --region us-east-1`): **PASS (139 skills available)**.
- `setup.md` Step 5 (`aws configure agent-toolkit --yes --region us-east-1 --profile clouddesk-itsm` + `AWS_MCP_PROXY_PROFILES=clouddesk-itsm`): **Pending your confirmation** (interactive wizard modifies global AI tool MCP configs).
- `setup.md` Step 7 (adding `aws-starter-rules.md` to `AGENTS.md`/`GEMINI.md`): **Pending your confirmation**.

---

## 6. Local Deliverables Created

- [backend/src/config/env.js](file:///J:/Cloud-Based%20IT%20Service%20Desk/backend/src/config/env.js) — Backward-compatible legacy AWS env alias support + `ap-southeast-2` default
- [backend/tests/env.test.js](file:///J:/Cloud-Based%20IT%20Service%20Desk/backend/tests/env.test.js) — Unit tests for env alias normalization & canonical precedence
- [.env.production.example](file:///J:/Cloud-Based%20IT%20Service%20Desk/.env.production.example) — Safe production env template (zero secrets)
- [infrastructure/](file:///J:/Cloud-Based%20IT%20Service%20Desk/infrastructure/README.md) — Modular Terraform IaC (`network`, `iam`, `storage`, `notifications`, `monitoring`, `compute`, `database`, `cdn_tls`)
- [scripts/backup/](file:///J:/Cloud-Based%20IT%20Service%20Desk/scripts/backup/backup-local-mysql.ps1) — `backup-local-mysql.ps1`, `backup-mysql.sh`, `restore-mysql.sh`
- [scripts/deploy/](file:///J:/Cloud-Based%20IT%20Service%20Desk/scripts/deploy/build-release.ps1) — `build-release.ps1`, `deploy-app.sh`, `ecosystem.config.cjs`, `nginx.conf.template`
- [scripts/health-check/verify-deployment.mjs](file:///J:/Cloud-Based%20IT%20Service%20Desk/scripts/health-check/verify-deployment.mjs) — Automated post-deploy HTTP/API/security verification script
- [docs/AWS_DEPLOYMENT_AUDIT.md](file:///J:/Cloud-Based%20IT%20Service%20Desk/docs/AWS_DEPLOYMENT_AUDIT.md) — Live service & Free Plan audit
- [docs/AWS_COST_ESTIMATE.md](file:///J:/Cloud-Based%20IT%20Service%20Desk/docs/AWS_COST_ESTIMATE.md) — Verified `ap-southeast-2` Pricing API estimate
- [docs/AWS_DEPLOYMENT_GUIDE.md](file:///J:/Cloud-Based%20IT%20Service%20Desk/docs/AWS_DEPLOYMENT_GUIDE.md) — End-to-end deployment, backup/restore, and teardown guide
- Local verified DB backup (gitignored, **BOM-free UTF-8**): `backups/it_service_desk_20270101_173203.sql` (`104,507 bytes`, SHA-256 `dc7dfb0c47c7d7f216a5075e32a45a636e04185d78dd7c9ae9cf4f01276e2e15`, restored cleanly to isolated test DB: 29 tables, 270 rows, 4 migrations, 0 mismatches).
- Live MySQL 8.0 integration suite (`RUN_MYSQL_INTEGRATION_TESTS=true`): **`10/10` passed** against `it_service_desk_test`.
- Live backend smoke test (`verify-deployment.mjs` on `http://127.0.0.1:5000`): **`5/5` API & security checks passed** (liveness, DB readiness, `401` auth guard, `404` JSON, no `X-Powered-By`).
- Production `npm audit --omit=dev` (reported, not auto-forced to avoid breaking changes): backend `tar` via `@mapbox/node-pre-gyp` + `zod <4.6.6` (major v4 upgrade); frontend `react-router` / `react-router-dom` (major v7 upgrade).
- Verified `infrastructure/terraform/`: `terraform init -backend=false`, `terraform fmt -check -recursive`, and `terraform validate` passed (**0 errors, 0 warnings**).
