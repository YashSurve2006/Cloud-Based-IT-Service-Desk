<a id="top"></a>

<div align="center">

<!-- Animated Hero Banner -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0f172a,50:1d4ed8,100:0ea5e9&height=210&section=header&text=CloudDesk%20ITSM&fontSize=56&fontColor=ffffff&animation=fadeIn&fontAlignY=36&desc=Cloud-Based%20IT%20Service%20Desk%20%26%20Infrastructure%20Management&descAlignY=58&descSize=18" width="100%" alt="CloudDesk ITSM Banner" />

<!-- Animated Typing Tagline -->
<a href="https://github.com/YashSurve2006/Cloud-Based-IT-Service-Desk">
  <img src="https://readme-typing-svg.demolab.com?font=Inter&weight=600&size=20&duration=2800&pause=900&color=2563EB&center=true&vCenter=true&width=760&lines=Enterprise+ITSM+Portal+%E2%80%A2+Tickets+%E2%80%A2+Assets+%E2%80%A2+Incidents;React+18+%2B+Node.js+%2B+MySQL+8.0+(29+Tables)+%2B+AWS+SDK+v3;Modular+Terraform+v1.17.3+IaC+%E2%80%A2+CloudFront+HTTPS+%E2%80%A2+Private+S3;82%2F82+Verified+Tests+%E2%80%A2+0+Lint+Errors+%E2%80%A2+Zero+Static+AWS+Keys" alt="Typing SVG" />
</a>

<br />

<!-- Status & Quality Badges -->
<img src="https://img.shields.io/badge/Tests-82%2F82%20Passing-16a34a?style=for-the-badge&logo=vitest&logoColor=white" alt="Tests 82/82 Passing" />
<img src="https://img.shields.io/badge/Lint-0%20Errors-10b981?style=for-the-badge&logo=eslint&logoColor=white" alt="Lint 0 Errors" />
<img src="https://img.shields.io/badge/Terraform-v1.17.3%20Valid-7b42bc?style=for-the-badge&logo=terraform&logoColor=white" alt="Terraform Valid" />
<img src="https://img.shields.io/badge/AWS%20Region-ap--southeast--2-f59e0b?style=for-the-badge&logo=amazonaws&logoColor=white" alt="AWS Region ap-southeast-2" />
<img src="https://img.shields.io/badge/Cloud%20Status-Ready%20%E2%80%A2%20Awaiting%20AWS%20Activation-0284c7?style=for-the-badge&logo=cloud&logoColor=white" alt="Cloud Status" />

<br />

<!-- Tech Stack Badges -->
<img src="https://img.shields.io/badge/React-18.3-61dafb?style=flat-square&logo=react&logoColor=0f172a" alt="React 18" />
<img src="https://img.shields.io/badge/Vite-6.4-646cff?style=flat-square&logo=vite&logoColor=white" alt="Vite 6" />
<img src="https://img.shields.io/badge/Tailwind_CSS-3.4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
<img src="https://img.shields.io/badge/Node.js-24.11-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 24" />
<img src="https://img.shields.io/badge/Express-4.21-0f172a?style=flat-square&logo=express&logoColor=white" alt="Express 4" />
<img src="https://img.shields.io/badge/MySQL-8.0.44-4479a1?style=flat-square&logo=mysql&logoColor=white" alt="MySQL 8.0" />
<img src="https://img.shields.io/badge/AWS_SDK-v3-ff9900?style=flat-square&logo=amazonaws&logoColor=0f172a" alt="AWS SDK v3" />
<img src="https://img.shields.io/badge/Nginx-Reverse_Proxy-009639?style=flat-square&logo=nginx&logoColor=white" alt="Nginx" />
<img src="https://img.shields.io/badge/PM2-Process_Manager-2b037a?style=flat-square&logo=pm2&logoColor=white" alt="PM2" />

<br /><br />

**[Overview](#overview) · [Architecture](#architecture) · [Workflows](#interactive-workflows) · [Modules](#core-modules) · [Security](#security-posture) · [AWS & Terraform](#aws--terraform) · [Quick Start](#quick-start) · [Docs](#documentation-index)**

</div>

---

> [!IMPORTANT]
> **Current Deployment Status — Local Application & IaC Ready; Live AWS Provisioning Blocked**  
> All application modules, **29-table MySQL 8.0 schema**, **82/82 automated tests** (57 backend incl. 10 real MySQL integration tests + 25 frontend), **Terraform `v1.17.3`** (`fmt` + `init` + `validate` — 0 errors, 0 warnings), BOM-free verified backups, release packager, and post-deploy smoke checks are **complete locally**.  
> **Zero AWS resources have been created yet** because the target AWS Free Plan project (`IT SERVICE DESK`, `ap-southeast-2`) currently awaits AWS-side service activation (see [docs/DEPLOYMENT_STATUS.md](docs/DEPLOYMENT_STATUS.md)).

---

<a id="overview"></a>
## 🚀 Project Snapshot

| Metric | Verified Value | Details |
| :--- | :---: | :--- |
| **Database Schema** | `29 tables` | Normalized 3NF MySQL 8.0 (`4` checksummed migrations `001`–`004`) |
| **Local Seeded Dataset** | `18 tickets` · `6 incidents` · `30 assets` | Complete comments, timelines, notifications & audit logs |
| **Backend Tests** | `57 / 57 passing` | `47` unit/API tests + `10` live MySQL 8.0 integration tests |
| **Frontend Tests** | `25 / 25 passing` | React Testing Library across auth, RBAC, tickets, assets & phase 5–7 |
| **Lint & Build** | `0 errors` | `vite build` passes cleanly (`dist-release` tarball: `414.4 KB`) |
| **Infrastructure as Code** | `8 Terraform modules` | `terraform validate` passed (**0 errors, 0 warnings**) |
| **DB Backup Verification** | `29 / 29 tables` | BOM-free UTF-8 `mysqldump` restored cleanly (`270/270` rows, `0` mismatches) |
| **Static AWS Keys** | `0` | EC2 uses **IAM Instance Profile** with **IMDSv2 required** |

### Who Uses CloudDesk ITSM?

| Capability | 👑 Admin | 🛠️ Technician | 👤 Employee |
| :--- | :---: | :---: | :---: |
| Role-specific analytics dashboard (Recharts) | ✅ Full Org | ✅ Queue & SLA | ✅ Personal |
| Create / track tickets & upload attachments | ✅ | Assigned Queue | Own Tickets |
| Internal IT-only troubleshooting notes | ✅ | ✅ | 🔒 Hidden in SQL |
| IT Asset directory, assign & return history | ✅ Manage | 👁️ Read-Only | Own Assets (`My Assets`) |
| Infrastructure Incidents (`INC-YYYY-XXXX`) | ✅ | ✅ | 🚫 `403 Forbidden` |
| Employee Directory, Software & M365 Licenses | ✅ Manage | 👁️ / Permitted Ops | Own Profile Only |
| User provisioning & System Settings | ✅ | 🚫 `403 Forbidden` | 🚫 `403 Forbidden` |
| Global immutable Activity Logs & Audit Trail | ✅ | 🚫 `403 Forbidden` | 🚫 `403 Forbidden` |

---

<a id="architecture"></a>
## 🏗️ Architecture

```mermaid
flowchart TB
    USR["Users (Admin / Technician / Employee)"] -->|"HTTPS (TLS 1.2+)"| CF["Amazon CloudFront (*.cloudfront.net)<br/>/api/* uncached • Static SPA cached"]

    subgraph VPC["Custom VPC (10.0.0.0/16) — ap-southeast-2 (Sydney) • No NAT Gateway"]
        subgraph PUB["Public Subnet (10.0.1.0/24)"]
            subgraph EC2["EC2 t4g.micro (Ubuntu 24.04 • IMDSv2 • Zero SSH Port 22)"]
                NGX["Nginx Reverse Proxy<br/>(X-Origin-Verify • Security Headers)"]
                API["Node.js / Express API<br/>(PM2 • appuser • 127.0.0.1:5000)"]
                DB[("MySQL 8.0 Loopback<br/>(127.0.0.1:3306 • 29 Tables)")]
            end
        end
        subgraph OPT["Optional Option A (enable_rds = true)"]
            RDS[("Private RDS MySQL 8.0<br/>(db.t4g.micro • 20 GB gp3)")]
        end
    end

    CF -->|"Origin HTTP + X-Origin-Verify"| NGX
    NGX -->|"Static SPA Build"| FE["frontend/dist"]
    NGX -->|"/api/v1 Reverse Proxy"| API
    API -->|"Option B (Default)"| DB
    API -.->|"Option A (TLS, sg-app only)"| RDS
    API -->|"IAM Role (SSE AES256 / Presigned GET)"| S3["Amazon S3 (Private Bucket)<br/>tickets/* • backups/mysql/* • releases/*"]
    API -.->|"Optional IAM Role (sns:Publish)"| SNS["Amazon SNS (2 Standard Topics)"]
    API -->|"Log Shipping (14-day retention)"| CW["Amazon CloudWatch Logs & Alarms"]
    ADM["Admin Operator"] -.->|"AWS SSM Session Manager"| EC2
```

---

<a id="interactive-workflows"></a>
## ⚡ Interactive Workflows

### Ticket Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> OPEN: Employee / Admin creates ticket
    OPEN --> ASSIGNED: Admin assigns / Tech self-assigns
    ASSIGNED --> IN_PROGRESS: Work begins
    IN_PROGRESS --> RESOLVED: Mandatory resolution note
    RESOLVED --> CLOSED: Confirmed complete
    RESOLVED --> REOPENED: Issue persists (with reopen note)
    CLOSED --> REOPENED: Within reopen window
    REOPENED --> IN_PROGRESS: Re-investigation
    REOPENED --> RESOLVED: Fixed & verified
```

### Zero-localStorage Auth & Refresh-Token Rotation

```mermaid
sequenceDiagram
    participant UI as React SPA (Memory Only)
    participant API as Express API (/api/v1)
    participant DB as MySQL (refresh_tokens)

    UI->>API: POST /auth/login (email + password)
    API->>DB: Verify bcrypt (cost 12) & store HMAC-SHA256 refresh hash
    API-->>UI: 15m JWT Access Token (JSON) + HttpOnly Secure Refresh Cookie

    Note over UI,API: When 15m access token expires...
    UI->>API: POST /auth/refresh (Cookie + Origin check)
    API->>DB: Rotate token & record replaced_by_hash
    alt Already rotated token reused (Attack!)
        API->>DB: Revoke entire user session family
        API-->>UI: 401 Unauthorized (Cookie cleared)
    else Valid token
        API-->>UI: New 15m JWT + New rotated HttpOnly cookie
    end
```

### Safe Build, Release & Deployment Pipeline

```mermaid
flowchart LR
    DEV["Local Code"] --> LINT["npm run lint<br/>(0 Errors)"]
    LINT --> TEST["82/82 Tests<br/>(Unit + Live MySQL)"]
    TEST --> BKP["BOM-Free MySQL Backup<br/>+ Isolated Restore Verify"]
    BKP --> PKG["build-release.ps1<br/>(414.4 KB • SHA-256 • No .env)"]
    PKG --> S3R["Private S3 releases/<br/>(14-day expiry)"]
    S3R --> SSM["EC2 via SSM<br/>deploy-app.sh"]
    SSM --> CHK["verify-deployment.mjs<br/>(HTTP / DB / Auth / Headers)"]
```

---

<a id="core-modules"></a>
## 🧩 Core Modules

<details>
<summary><b>1. Authentication, RBAC & User Management</b></summary>

- Bcrypt hashing (cost `12`), forced first-login password change, immediate session revocation on deactivation.
- 15-minute in-memory JWT access tokens (never stored in `localStorage` or `sessionStorage`).
- Rotated HttpOnly `SameSite=Lax` `Secure` refresh cookies with HMAC-SHA256 DB hashing and reuse-detection family revocation.
- Admin-only user provisioning (no open self-registration by design for internal enterprise security).

</details>

<details>
<summary><b>2. Tickets, SLA Tracking & Internal Notes</b></summary>

- Race-free `TKT-YYYY-XXXX` numbering backed by transactional `id_sequences`.
- SLA due-date tracking (`CRITICAL` 4h / `HIGH` 12h / `MEDIUM` 48h / `LOW` 96h — Admin-configurable).
- Public replies vs. IT-only internal notes strictly filtered **inside SQL `WHERE` clauses** for Employees.
- Mandatory resolution/reopen notes and immutable `ticket_history` timeline.

</details>

<details>
<summary><b>3. IT Assets, Endpoints & Infrastructure Incidents</b></summary>

- Full inventory (`AST-YYYY-XXXX`) with DB-enforced single active owner, assign/return history, warranty filters, and 10-tab Endpoint Profile (hardware, OS, network, security, maintenance).
- Infrastructure Incidents (`INC-YYYY-XXXX`, Admin/Technician only) with state machine, severity levels, M:N affected assets, root-cause tracking, and immutable timeline.

</details>

<details>
<summary><b>4. Enterprise Directory, Software Inventory & M365 Licenses</b></summary>

- Employee directory profiles, manager hierarchy, software product/seat tracking, and Microsoft 365 license catalog & assignments.
- Adapter boundaries for **Active Directory**, **Microsoft Entra ID / Graph**, and **Windows LAPS** — never fabricates live success when unconfigured.
- Optional **dev-only** simulation mode (`AD_DEV_SIMULATION_MODE=true` in local `backend/.env` only; always `false` in production).

</details>

<details>
<summary><b>5. Dashboards, Notifications Inbox & Secure Attachments</b></summary>

- Live SQL-aggregated **Recharts** dashboards tailored to Admin, Technician, and Employee roles.
- User-scoped Notifications Inbox with ~30s visibility-aware polling, SLA approaching/overdue alerts, and optional Amazon SNS publishing (`AWS_SNS_ENABLED=true` + DB setting `sns_notifications_enabled=true`).
- Secure Ticket Attachments: `.pdf`, `.png`, `.jpg/.jpeg`, `.txt` allowlist, magic-byte validation, streaming SHA-256 checksums, randomized UUID keys, local private storage in dev, and private **S3 SSE-S3 `AES256` + 5-min presigned `GET`** in AWS.

</details>

<details>
<summary><b>🗄️ Full 29-Table MySQL 8.0 Schema Breakdown</b></summary>

| Domain | Tables |
| :--- | :--- |
| **Auth & Users** (`3`) | `roles`, `users`, `refresh_tokens` |
| **Ticketing** (`4`) | `tickets`, `ticket_comments`, `ticket_attachments`, `ticket_history` |
| **Assets & Endpoints** (`7`) | `assets`, `asset_assignments`, `asset_hardware_specs`, `asset_os_info`, `asset_network_info`, `asset_security_info`, `asset_maintenance_history` |
| **Incidents** (`3`) | `incidents`, `incident_assets`, `incident_history` |
| **Enterprise Directory** (`3`) | `employee_directory_profiles`, `directory_integrations`, `password_reset_audit` |
| **Software & M365** (`4`) | `software_products`, `software_assignments`, `m365_license_catalog`, `m365_license_assignments` |
| **System & Audit** (`5`) | `id_sequences`, `notifications`, `activity_logs`, `system_settings`, `schema_migrations` |

</details>

---

<a id="security-posture"></a>
## 🔐 Security Posture

<details>
<summary><b>Click to inspect Defense-in-Depth Controls</b></summary>

- **Zero hardcoded secrets:** Real `.env`, `*.pem`, `*.key`, `*.tfstate*`, `*.tfvars`, `backups/`, and `dist-release/` are `.gitignore`d; `.gitattributes` enforces LF line endings on all Linux scripts and Terraform files.
- **No static AWS keys on EC2:** Uses IAM Instance Profile with **IMDSv2 enforced** (`http_tokens = "required"`).
- **Network isolation:** Zero SSH port `22` open (managed via **AWS SSM Session Manager**); CloudFront managed prefix list + secret `X-Origin-Verify` header blocks direct EC2 HTTP bypass (`403`).
- **Database safety:** MySQL bound strictly to `127.0.0.1:3306` in Option B (or private subnets + `sg-app` only in Option A); parameterized `mysql2` queries exclusively; dedicated least-privilege runtime user (`clouddesk_app`).
- **Storage hardening:** S3 Block Public Access (all 4 ON), `BucketOwnerEnforced`, SSE-S3 `AES256`, versioning, lifecycle expiry, and bucket policies denying HTTP & unencrypted uploads.
- **Web hardening:** Helmet CSP, strict single-origin CORS, rate limiting, Zod validation, `COOKIE_SECURE=true` enforced in production, Nginx security headers preserved in every `location` block, and safe literal `.env` parsing in shell backup scripts (zero `eval`/`source`).

</details>

---

<a id="aws--terraform"></a>
## ☁️ AWS & Terraform (`infrastructure/`)

**Target Region:** `ap-southeast-2` (Sydney) · **Validated Tool:** HashiCorp Terraform `v1.17.3` (`0` errors, `0` warnings)

<details>
<summary><b>Live `ap-southeast-2` Cost Comparison (Pricing API `2026-12-29`, 730 hrs/mo)</b></summary>

| Component | Option B — Default (`enable_rds = false`) | Option A — Managed DB (`enable_rds = true`) |
| :--- | :--- | :--- |
| EC2 Compute | `t4g.micro` ARM64 (`$7.74/mo`) | `t4g.micro` ARM64 (`$7.74/mo`) |
| EBS Root Volume | `20 GB gp3` encrypted (`$1.92/mo`) | `20 GB gp3` encrypted (`$1.92/mo`) |
| Database | Local MySQL 8.0 (`$0.00` extra) | RDS `db.t4g.micro` (`$18.25`) + `20 GB gp3` (`$2.76`) |
| Private S3 Bucket | `~$0.03/mo` (`$0.025/GB-mo`) | `~$0.03/mo` |
| SNS & CloudWatch | Optional / minimal (`$0` within Free Tier) | Optional / minimal (`$0` within Free Tier) |
| Excluded Cost Drivers | No NAT Gateway · No ALB · No Spot/Reserved · No Paid Marketplace | Same |
| **Verified Base Subtotal** | **`$9.69 / mo`** *(excl. IPv4/egress)* | **`$30.70 / mo`** *(excl. IPv4/egress)* |

See full details & unverified SKU notes in [docs/AWS_COST_ESTIMATE.md](docs/AWS_COST_ESTIMATE.md).

</details>

<details>
<summary><b>Terraform Module Breakdown (8 Reusable Modules)</b></summary>

| Module | Responsibility |
| :--- | :--- |
| `network/` | VPC, IGW, public subnet, CloudFront prefix list SG (optional private DB subnets + `sg-rds`) |
| `iam/` | EC2 IAM Role & Instance Profile (SSM Core, scoped S3 `tickets/*`, `backups/mysql/*`, read-only `releases/*`, scoped CW Logs & optional SNS) |
| `storage/` | Private S3 bucket (`AES256`, versioning, Block Public Access, deny-HTTP & deny-unencrypted policy, lifecycle expiry) |
| `notifications/` | Optional 2 SNS standard topics (`enable_sns = false` default) |
| `monitoring/` | 2 CloudWatch Log Groups (14-day retention) + basic metric alarms |
| `compute/` | Ubuntu 24.04 LTS EC2, encrypted `gp3`, IMDSv2, 2 GB swap, Node 22, PM2, Nginx, CW Agent, `logrotate`, optional loopback MySQL 8.0 |
| `database/` | Optional private RDS MySQL 8.0 (`publicly_accessible = false`, autoscaling capped) |
| `cdn_tls/` | CloudFront HTTPS front door (`*.cloudfront.net`, `/api/*` uncached, `X-Origin-Verify` header) |

</details>

---

<a id="quick-start"></a>
## ⚡ Quick Start (Local Development)

```bash
# 1. Install backend & frontend dependencies
npm run install:all

# 2. Configure local environment files (never commit .env!)
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# 3. Create MySQL database `it_service_desk` and run all 4 migrations (29 tables)
npm run migrate

# 4. Seed core roles, settings, and your initial Admin account (via env vars)
npm run seed

# 5. Optional: seed realistic enterprise inventory & demo staff
npm --prefix backend run seed:enterprise

# 6. Start backend & frontend dev servers
npm run dev
```

<details>
<summary><b>🔑 Local Demo Accounts (from <code>seedEnterpriseData.js</code>)</b></summary>

Passwords in MySQL are bcrypt-hashed. When seeded with default `SEED_DEMO_PASSWORD` (`CloudDesk@2027!`):
- **Technician:** `rohan.kulkarni@clouddesk.local` (`TECH-0002`)
- **Employees:** `priya.nair@clouddesk.local` (`EMP-0002`) through `arjun.patel@clouddesk.local` (`EMP-0009`) — *`EMP-0007` is intentionally inactive*

For local-only testing of the **Password Reset Center** without Active Directory, set `AD_DEV_SIMULATION_MODE=true` in `backend/.env` (**always keep `false` in production**).

</details>

<details>
<summary><b>🧪 Testing, Backup, Release & Verification Commands</b></summary>

```powershell
# Quality checks
npm run lint
npm test
npm run build

# Real MySQL 8.0 integration tests (dedicated *_test DB only)
$env:RUN_MYSQL_INTEGRATION_TESTS="true"; $env:TEST_DB_NAME="it_service_desk_test"
npm --prefix backend test -- tests/mysql.integration.test.js

# BOM-free SHA-256-verified local MySQL backup
.\scripts\backup\backup-local-mysql.ps1

# Build leak-free production release tarball (dist-release/clouddesk-release.tar.gz)
.\scripts\deploy\build-release.ps1

# Post-deployment health & security verification
node scripts/health-check/verify-deployment.mjs https://<your-domain-or-cloudfront>

# Terraform local validation (never apply without plan review & approval)
cd infrastructure\terraform
terraform init -backend=false
terraform fmt -check -recursive
terraform validate
```

</details>

<details>
<summary><b>⚙️ Environment Variables (Canonical Production Names)</b></summary>

`backend/src/config/env.js` uses canonical `AWS_*` keys (with backward-compatible alias mapping for legacy `S3_*` / `SNS_*` names). Copy [.env.production.example](.env.production.example) on EC2 (`chmod 0640 root:appuser`):

```env
NODE_ENV=production
TRUST_PROXY=true
COOKIE_SECURE=true
FRONTEND_URL=https://<cloudfront-domain>

FILE_STORAGE_PROVIDER=s3
AWS_REGION=ap-southeast-2
AWS_S3_ENABLED=true
AWS_S3_BUCKET=<private-s3-bucket>
AWS_SNS_ENABLED=false
AWS_SNS_TOPIC_ARN=
AWS_SNS_CRITICAL_TOPIC_ARN=
```

</details>

---

<a id="documentation-index"></a>
## 📚 Documentation Index

| Document | Description |
| :--- | :--- |
| [docs/AWS_DEPLOYMENT_AUDIT.md](docs/AWS_DEPLOYMENT_AUDIT.md) | Live AWS project audit, service blockers & Free Plan SCP verification |
| [docs/AWS_COST_ESTIMATE.md](docs/AWS_COST_ESTIMATE.md) | Live `ap-southeast-2` Pricing API rates & Option A vs B comparison |
| [docs/AWS_DEPLOYMENT_GUIDE.md](docs/AWS_DEPLOYMENT_GUIDE.md) | End-to-end deployment, migration, backup, verify & teardown guide |
| [docs/DEPLOYMENT_STATUS.md](docs/DEPLOYMENT_STATUS.md) | Phase A–E tracker, activation checklist & verification logs |
| [infrastructure/README.md](infrastructure/README.md) | Terraform module reference & validation workflow |
| [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) | Layering, state machines, ADRs & folder layout |
| [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) | 3NF MySQL schema design, ERD & indexing |
| [docs/API_SPECIFICATION.md](docs/API_SPECIFICATION.md) | REST `/api/v1` contract across all modules |
| [docs/SECURITY_PLAN.md](docs/SECURITY_PLAN.md) | STRIDE threat model, OWASP defenses & upload pipeline |
| [docs/AUTHENTICATION_IMPLEMENTATION.md](docs/AUTHENTICATION_IMPLEMENTATION.md) | JWT & refresh-token rotation implementation details |
| [docs/AWS_ARCHITECTURE.md](docs/AWS_ARCHITECTURE.md) | Original cloud architecture blueprint |
| [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md) | Local development setup & troubleshooting |
| [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) | Vision, objectives, FR/NFR requirements |
| [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) | Delivery roadmap & CA-II evidence checklist |

---

## 🗺️ Delivery Roadmap

- [x] **Phase 1:** Project initialization, architecture & documentation
- [x] **Phase 2:** React/Express foundation, auth, RBAC & user management
- [x] **Phase 3:** Ticket lifecycle, SLA tracking & internal/public comments
- [x] **Phase 4:** IT Asset Management & Infrastructure Incident Management
- [x] **Phase 5:** Role-based Recharts dashboards, Activity Logs & System Settings
- [x] **Phase 6:** Notifications Inbox, optional AWS SNS & secure ticket attachments (local + S3)
- [x] **Phase 7 (Enterprise & Local AWS Prep):** 29-table schema, Directory/Software/M365 modules, validated Terraform `v1.17.3` IaC, BOM-free backup/restore scripts, release packager & health checks
- [ ] **Phase 8:** Live AWS provisioning & deployment *(blocked pending AWS project activation — see [DEPLOYMENT_STATUS.md](docs/DEPLOYMENT_STATUS.md))*
- [ ] **Phase 9:** Live cloud E2E verification, monitoring evidence & final CA-II report

<div align="center">

<br />

**[⬆ Back to Top](#top)**

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0ea5e9,50:1d4ed8,100:0f172a&height=120&section=footer" width="100%" alt="CloudDesk ITSM Footer" />

</div>
