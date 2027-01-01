# Cloud-Based IT Service Desk & Infrastructure Management System

An enterprise-style **IT Service Management (ITSM)** web platform and AWS cloud deployment blueprint built for **B.Sc. Computer Science — Semester VI (Cloud Computing CA-II)**.

> **Current Status: Local Preparation & Enterprise Data Complete — AWS Deployment Blocked Pending Project Activation**
> Auth, RBAC, users, **29-table MySQL 8.0 schema** (migrations `001`–`004`), Tickets, IT Assets, Incidents, live SQL-aggregated Recharts dashboards (Admin/Technician/Employee), immutable searchable Activity Logs, System Settings, Notifications Inbox (30s unread polling + optional AWS SNS provider), Secure Ticket Attachments (private local storage + optional AWS S3 provider), and Enterprise IT modules (Employee Directory, Software Inventory, M365 Licenses) are implemented and verified locally (**57/57 backend tests incl. 10 real MySQL integration tests, 25/25 frontend tests, 0 lint errors**). Modular **Terraform `v1.17.3` IaC** (`infrastructure/`, validated with 0 errors/0 warnings), BOM-free verified MySQL backup/restore scripts, leak-free release packager, and health-check scripts are ready locally — **no AWS resources have been provisioned yet** (see [docs/DEPLOYMENT_STATUS.md](docs/DEPLOYMENT_STATUS.md)).

---

## Project Overview

Organizations rely on structured IT Service Management platforms to track employee support requests, manage hardware assets, resolve infrastructure incidents, and monitor IT operations with accountability.

This system models a production-oriented internal enterprise IT portal supporting three primary roles:

- **Admin** — Full platform administration: users, technicians, IT assets, all tickets and incidents, analytics, global activity logs, and system settings.
- **Technician** — Assigned ticket workbench: accept and resolve tickets, add troubleshooting notes and resolutions, view relevant IT assets, and investigate assigned incidents.
- **Employee** — Self-service IT portal: create support tickets, track live progress, add comments and file attachments, view assigned assets, and review personal support history.

---

## Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React.js, Vite, JavaScript (ES2022+) | SPA framework and fast build toolchain |
| **Styling & UI** | Tailwind CSS, Lucide React | Enterprise slate/navy/blue design system and icons |
| **Routing & Data** | React Router, Axios, Recharts | Role-aware routing, HTTP client, live analytics charts |
| **Backend** | Node.js, Express.js (REST `/api/v1`) | Modular API server and business logic |
| **Auth & Security** | JWT, bcrypt, Zod, Helmet, CORS, Rate Limiting | Stateless access tokens, rotated refresh tokens, RBAC, validation |
| **Database** | MySQL 8.x (`mysql2/promise`) | Normalized 3NF relational schema with parameterized queries |
| **Cloud (AWS)** | EC2, RDS MySQL, S3, IAM, CloudWatch, SNS | Compute, private managed DB, attachment storage, access control, monitoring, notifications |
| **DevOps & IaC** | Terraform, AWS CLI, Git/GitHub | Reproducible infrastructure, operations, version control |

*Note: Local workspace currently runs Node.js `v24.11.1` and npm `11.18.0`. Exact dependency versions will be locked via `package-lock.json` during Phase 2.*

---

## Planned & Implemented Modules

1. **Authentication & Authorization *(Implemented — Phase 2)*** — Login/logout/logout-all, bcrypt password hashing (cost 12), 15-minute in-memory JWT access token + rotated HttpOnly HMAC-SHA256-hashed refresh token cookie with reuse detection, RBAC route guards, forced temporary password change, and self-profile management.
2. **Employee & Technician Management *(Implemented — Phase 2)*** — Admin-provisioned accounts, role assignments, activation/deactivation with session revocation, temp password reset, search/filter/pagination, and summary stats.
3. **Dashboard & Analytics *(Implemented — Phase 5)*** — Role-specific Admin, Technician, and Employee dashboards powered by live SQL aggregations and Recharts visualizations (ticket trends, SLA compliance %, priority/category/status/severity distributions, technician workload, upcoming SLA deadlines, and recent activity feed).
4. **Ticket Management *(Implemented — Phase 3)*** — End-to-end lifecycle (`OPEN → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED`, plus `REOPENED`), race-free `TKT-YYYY-XXXX` IDs, SLA due-date tracking, technician assignment & optional self-assign queue, public replies vs. internal IT-only notes (strictly isolated in SQL and history), mandatory resolution/reopen notes, and complete ticket activity timeline.
5. **IT Asset Management *(Implemented — Phase 4)*** — Inventory tracking for laptops, desktops, monitors, keyboards, mice, printers, networking gear, and peripherals (`AST-YYYY-XXXX`), DB-enforced single active owner (`UNIQUE(active_asset_id)`), assign/return history, warranty expiry filters, Employee `My Assets` portal, Technician read-only directory, and ticket-to-asset linking.
6. **Incident Management *(Implemented — Phase 4)*** — Infrastructure incident tracking (`INC-YYYY-XXXX`, Admin/Technician only; `403` for Employees), state machine (`OPEN → INVESTIGATING → IDENTIFIED → MONITORING → RESOLVED → CLOSED` + `REOPENED`), severity levels (`CRITICAL` notifies all Admins), M:N affected assets, investigation/root-cause/resolution editor, and immutable timeline.
7. **Notifications & Activity Logs *(Implemented — Phases 5 & 6)*** — Immutable, searchable, filterable audit trail (`GET /api/v1/activity-logs`) with JSON metadata inspector, Admin-configurable SLA/ticket/incident/org settings (`GET/PATCH /api/v1/settings`), full user-scoped Notifications Inbox (`/notifications`, header bell with ~30s visibility-aware polling, All/Unread/Read filters, mark read/read-all/delete, automatic event hooks + SLA approaching/overdue alerts), and optional Amazon SNS email publishing (`AWS_SNS_ENABLED=false` by default).
8. **Secure File Attachments *(Implemented — Phase 6)*** — Ticket Detail → Attachments tab with drag-and-drop upload, PDF/PNG/JPG/JPEG/TXT allowlist, magic-byte validation, streaming SHA-256 checksums, randomized storage keys, private `LocalStorageProvider` (`backend/storage/uploads`) for local dev, and optional `S3StorageProvider` (AWS SDK v3, SSE-S3 `AES256`, 5-minute presigned `GET` URLs) when `FILE_STORAGE_PROVIDER=s3` and `AWS_S3_ENABLED=true`.

---

## Architecture Overview

```mermaid
flowchart LR
    U["Users (Admin / Technician / Employee)"] -->|"HTTPS (TLS)"| N["Nginx on Amazon EC2"]
    N -->|"Static SPA Build"| FE["React + Vite Frontend"]
    N -->|"/api/v1 Reverse Proxy"| BE["Node.js / Express API (PM2)"]
    BE -->|"Private TCP 3306 (Parameterized SQL)"| RDS["Amazon RDS MySQL (Private Subnet)"]
    BE -->|"IAM Role (Put / Presigned Get)"| S3["Amazon S3 (Private Attachments Bucket)"]
    BE -->|"IAM Role (Publish Events)"| SNS["Amazon SNS (Email Notifications)"]
    BE -->|"Structured Logs"| CW["Amazon CloudWatch (Logs & Alarms)"]
    CW -->|"Infra Alarm Triggers"| SNS
```

Key architectural principles:
- **Modular Monolith** on EC2 with strict separation of routes, middleware, validators, controllers, services, and repositories.
- **Same-Origin Production Routing** via Nginx to simplify TLS, CORS, and cookie security while keeping hosting costs low.
- **Private Database Tier** (`publicly_accessible = false` inside multi-AZ private DB subnets) reachable only from the EC2 backend Security Group.
- **Zero Hardcoded Credentials** — `.env` files for local dev, IAM Instance Profile role on EC2, and `.gitignore` protections from day one.

---

## Planned Repository Structure

```text
IT-Service-Desk/                    # Workspace root: j:\Cloud-Based IT Service Desk
├── .gitignore                      # Created in Phase 1
├── README.md                       # Created in Phase 1
├── docs/                           # Created in Phase 1 (Architecture & Design Docs)
│   ├── PROJECT_OVERVIEW.md
│   ├── SYSTEM_ARCHITECTURE.md
│   ├── DATABASE_DESIGN.md
│   ├── API_SPECIFICATION.md
│   ├── AWS_ARCHITECTURE.md
│   ├── SECURITY_PLAN.md
│   └── DEVELOPMENT_ROADMAP.md
├── frontend/                       # Planned — Phase 2+ (React + Vite + Tailwind)
├── backend/                        # Planned — Phase 2+ (Node.js + Express + MySQL2)
├── infrastructure/                 # Planned — Phase 7 (Terraform IaC, Nginx, deploy scripts)
└── tests/                          # Planned — Phase 9 (Integration, RBAC & E2E suites)
```

See [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) for the complete expanded directory layout.

---

## Local Development Setup & Execution

Full instructions (including MySQL database creation and troubleshooting) are in [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md).

```bash
# 1. Install dependencies for backend and frontend
npm run install:all

# 2. Configure local environment variables (never commit .env!)
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# 3. Create MySQL database `it_service_desk`, then run migrations (all 16 tables)
npm run migrate

# 4. Seed roles, default settings, and your initial Admin account via env vars
npm run seed

# 5. Start backend (:5050 if 5000 is occupied) and frontend (:5175 if 5173 is occupied)
npm run dev
```

### Local Demo Accounts (`seedEnterpriseData.js`)

Passwords in MySQL are **bcrypt-hashed**. The enterprise seed script (`npm --prefix backend run seed:enterprise`) provisions demo staff using `SEED_DEMO_PASSWORD` (default: `CloudDesk@2027!`):
- **Technician:** `rohan.kulkarni@clouddesk.local` (`TECH-0002`)
- **Employee:** `priya.nair@clouddesk.local` (`EMP-0002`) *(and `EMP-0003`–`EMP-0009`; `EMP-0007` is intentionally inactive)*

To test the **Password Reset Center** UI locally without a live Active Directory server, set `AD_DEV_SIMULATION_MODE=true` in `backend/.env` (**never enable in production**).

### Phase 6 Environment Variables (`backend/.env`)

Local development works completely **without AWS credentials** using private local file storage and disabled SNS publishing:

```env
FILE_STORAGE_PROVIDER=local
LOCAL_UPLOAD_DIR=storage/uploads
MAX_ATTACHMENT_SIZE_MB=10
AWS_REGION=ap-southeast-2
AWS_S3_ENABLED=false
AWS_S3_BUCKET=
AWS_SNS_ENABLED=false
AWS_SNS_TOPIC_ARN=
AWS_SNS_CRITICAL_TOPIC_ARN=
```

### Optional AWS SNS & S3 Setup (For Cloud Phases 7–8)

1. **Create SNS Topic(s):** In AWS SNS, create standard topics (e.g., `it-servicedesk-ticket-notifications` and `it-servicedesk-infra-critical-alerts`).
2. **Subscribe & Confirm Emails:** Add `Email` protocol subscriptions for IT/on-call recipients; each recipient **must click the AWS confirmation link** in their inbox before SNS delivers messages.
3. **Grant Least-Privilege IAM Permissions:** Attach an IAM policy allowing `sns:Publish` strictly on those topic ARNs, and `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` strictly on `arn:aws:s3:::<bucket>/tickets/*` to the EC2 Instance Profile role (never commit AWS keys).
4. **Enable in Backend `.env`:** Set `AWS_SNS_ENABLED=true`, `AWS_SNS_TOPIC_ARN`, `AWS_SNS_CRITICAL_TOPIC_ARN`, and toggle `sns_notifications_enabled = true` in Admin → System Settings. For S3 attachments, set `FILE_STORAGE_PROVIDER=s3`, `AWS_S3_ENABLED=true`, and `AWS_S3_BUCKET=<private-bucket>`.

```bash

# Verification commands
npm run lint
npm run build
npm test
```

---

## Cloud Deployment Overview

- **Compute:** Amazon EC2 running Ubuntu Server, Nginx, Node.js, PM2, and CloudWatch Agent inside a public subnet of a custom VPC.
- **Database:** Amazon RDS for MySQL inside private subnets across two Availability Zones (no public IP, automated backups, encryption at rest).
- **Storage:** Private Amazon S3 bucket with Block Public Access enabled, SSE encryption, and lifecycle policies.
- **Identity:** Least-privilege AWS IAM Instance Profile attached to EC2 — no AWS access keys stored in code or environment files.
- **Observability & Alerts:** CloudWatch Logs, custom memory/disk metrics, and metric alarms publishing to Amazon SNS.
- **Cost Discipline:** Designed to avoid NAT Gateways and unnecessary managed services during academic evaluation. No AWS resources have been provisioned yet.

---

## Documentation Index

| Document | Description |
| :--- | :--- |
| [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) | Vision, objectives, stakeholders, FR/NFR requirements, UI/UX direction |
| [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) | Full folder structure, layering, state machines, auth/RBAC, ADRs |
| [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) | 3NF MySQL schema (16 tables), ERD, constraints, indexes, query patterns |
| [docs/API_SPECIFICATION.md](docs/API_SPECIFICATION.md) | REST `/api/v1` contract across every module with RBAC and payloads |
| [docs/AWS_ARCHITECTURE.md](docs/AWS_ARCHITECTURE.md) | VPC/SG layout, IAM policies, S3/SNS/CloudWatch design, Terraform plan |
| [docs/SECURITY_PLAN.md](docs/SECURITY_PLAN.md) | Threat model, OWASP defenses, upload pipeline, secret & cloud security |
| [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) | 9-phase delivery plan, testing strategy, risks, CA-II evidence checklist |
| [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md) | Step-by-step local setup, MySQL migrations, admin seeding, troubleshooting |
| [docs/AWS_DEPLOYMENT_AUDIT.md](docs/AWS_DEPLOYMENT_AUDIT.md) | Live AWS project audit, service blockers, Free Plan policy check |
| [docs/AWS_COST_ESTIMATE.md](docs/AWS_COST_ESTIMATE.md) | Live `ap-southeast-2` Pricing API rates and Option A/B comparison |
| [docs/AWS_DEPLOYMENT_GUIDE.md](docs/AWS_DEPLOYMENT_GUIDE.md) | Step-by-step deployment, migration, backup, verification, and teardown guide |
| [docs/DEPLOYMENT_STATUS.md](docs/DEPLOYMENT_STATUS.md) | Current Phase A–E status and manual activation checklist |
| [docs/AUTHENTICATION_IMPLEMENTATION.md](docs/AUTHENTICATION_IMPLEMENTATION.md) | Implemented JWT/refresh rotation, reuse detection, RBAC & security details |
| [docs/PHASE_2_TEST_REPORT.md](docs/PHASE_2_TEST_REPORT.md) | Executed lint, build, backend/frontend test results, and MySQL status |

---

## Implementation Phases

- [x] **Phase 1:** Project initialization, architecture, and documentation
- [x] **Phase 2:** Frontend & backend foundation, DB migration, auth, RBAC, and user management
- [x] **Phase 3:** Ticket management and full ticket lifecycle
- [x] **Phase 4:** IT asset management and incident management
- [x] **Phase 5:** Role-based dashboards, live analytics, and activity logs
- [x] **Phase 6:** Notifications inbox, optional Amazon SNS provider, and secure ticket file attachments (local + optional S3)
- [x] **Phase 7 (Local Prep):** Modular Terraform `v1.17.3` IaC (`infrastructure/`, validated with 0 errors/0 warnings), backup/restore scripts, release packager, health checks, and AWS audit/cost/deployment docs
- [ ] **Phase 8:** AWS resource provisioning & cloud deployment (blocked pending AWS project activation — see [docs/DEPLOYMENT_STATUS.md](docs/DEPLOYMENT_STATUS.md))
- [ ] **Phase 9:** Live cloud E2E testing, monitoring evidence, and final CA-II report
