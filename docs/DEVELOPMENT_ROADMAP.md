# Development Roadmap

## 1. Phased Implementation Plan

Estimated academic pace: **~8–10 weeks** (adjustable to Semester VI CA-II deadline). Each phase concludes with a review gate before starting the next.

| Phase | Title | Focus | Est. Effort | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 1** | Project Initialization, Architecture & Docs | Monorepo plan, ERD, API spec, AWS/Terraform plan, security plan, README, `.gitignore` | Week 1 | **Complete** |
| **Phase 2** | Foundation, DB, Auth & RBAC | Scaffold `frontend/` & `backend/`, migrations, seeds, JWT + refresh rotation, RBAC, AppShell & role sidebars | Weeks 2–3 | **Complete (MySQL 8.0 verified)** |
| **Phase 3** | Ticket Management & Lifecycle | Ticket CRUD, `TKT-YYYY-XXXX`, state machine, assignment, comments/internal notes, ticket history UI | Week 4 | **Complete (MySQL 8.0 verified)** |
| **Phase 4** | Asset & Incident Management | Asset CRUD, conflict-free assign/return, `My Assets`, Incidents CRUD, M:N assets, investigation timeline | Week 5 | **Complete (MySQL 8.0 verified)** |
| **Phase 5** | Dashboards, Analytics & Activity Logs | Live SQL dashboards for Admin/Tech/Employee, Recharts visualizations, global immutable `activity_logs`, Admin settings UI | Week 6 | **Complete (MySQL 8.0 verified)** |
| **Phase 6** | Notifications & Secure S3 Attachments | In-app notification inbox, SNS integration service, Multer + magic-byte upload, private local storage + optional S3 presigned GET downloads | Week 7 | **Complete (local + MySQL 8.0 verified; AWS providers optional)** |
| **Phase 7** | AWS Infrastructure & Terraform | Modular Terraform code (`vpc`, `sg`, `iam`, `s3`, `sns`, `rds`, `ec2`, `cloudwatch`), plan/apply verification | Week 8 | Pending |
| **Phase 8** | Cloud Deployment, Monitoring & Security | Deploy to EC2, Nginx/TLS/PM2, RDS migrations, CloudWatch Agent + alarms, SNS email confirm, hardening | Week 9 | Pending |
| **Phase 9** | Testing, Optimization & CA-II Evidence | Automated backend tests, RBAC/IDOR audit, UI responsiveness polish, screenshots, report & viva demo prep | Week 10 | Pending |

---

## 2. Detailed Phase Deliverables & Exit Criteria

### Phase 1 — Project Initialization & Architecture Design *(Current)*
- **Deliverables:** `.gitignore`, `README.md`, 7 documentation specs under `docs/`.
- **Exit Criteria:** Architecture, 16-table schema, `/api/v1` API contract, RBAC matrix, AWS topology, and security plan reviewed and approved.

### Phase 2 — Foundation, Database Connectivity, Auth & RBAC
- **Deliverables:**
  - `backend/` scaffold (`server.js`, `app.js`, Zod `env.js`, `database.js`, `logger.js`, `errorHandler.js`, `rateLimiter.js`, `health` endpoints).
  - SQL migration runner + `001_initial_schema.sql` (all 16 tables with indexes & constraints) + safe CLI seeders (`roles`, `system_settings`, env-driven initial Admin).
  - Full `/api/v1/auth` & `/api/v1/users` modules (bcrypt cost 12, rotated HttpOnly refresh cookie, forced password change, deactivation lockout).
  - `frontend/` scaffold (Vite, Tailwind tokens, `Inter` + `JetBrains Mono`, Axios refresh-queue interceptor, `AuthContext`, `ToastContext`, `AppShell` + separate Admin/Tech/Employee sidebars, `LoginPage`, `ForcePasswordChangePage`, `UsersPage`, `ProfilePage`, UI primitives).
  - `backend/.env.example` and `frontend/.env.example`.
- **Exit Criteria:** Login/refresh/logout works end-to-end across all 3 seeded test roles; unauthorized route access blocked server-side and client-side; `/health/ready` confirms live MySQL.

### Phase 3 — Ticket Management & Ticket Lifecycle
- **Deliverables:**
  - `/api/v1/tickets` module with `id_sequences` (`TKT-YYYY-XXXX`), SLA `due_at` calculation, strict transition state machine, assignment/reassignment, public comments vs. internal notes isolation, and `ticket_history`.
  - Frontend Ticket List (filters, search, server pagination, sorting), Create Ticket form/modal, Ticket Detail page with tabs (Conversation, History Timeline, Attachments placeholder slot for Phase 6), status/assign modals.
- **Exit Criteria:** Complete lifecycle (`OPEN → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED → REOPENED`) verified; Employee cannot view internal notes or other users' tickets.

### Phase 4 — IT Asset Management & Incident Management
- **Deliverables:**
  - `/api/v1/assets` module (`AST-YYYY-XXXX`, atomic assign/return honoring `UNIQUE(active_asset_id)`, warranty tracking, `My Assets`).
  - `/api/v1/incidents` module (`INC-YYYY-XXXX`, M:N `incident_assets`, severity levels, investigation/root-cause/resolution workflow, `incident_history`).
  - Frontend Asset Inventory, Assign/Return modals, Asset History Drawer, `My Assets` page, Incident List, Create/Edit Incident, Incident Detail with affected asset picker & timeline.
- **Exit Criteria:** Double-assigning an asset fails cleanly with `409`; Employee gets `403` on `/incidents`; returning an asset restores `AVAILABLE` atomically.

### Phase 5 — Role Dashboards, Live Analytics & Activity Logs
- **Deliverables:**
  - `/api/v1/dashboard/{admin,technician,employee}`, `/api/v1/activity-logs`, `/api/v1/settings`.
  - Admin Dashboard (KPI cards, 30-day ticket trend line/area chart, category bar/donut chart, asset status breakdown, technician workload chart, recent activity feed).
  - Technician Workbench & Employee Portal dashboards powered exclusively by live SQL.
  - Admin Activity Logs viewer with filters & System Settings page.
- **Exit Criteria:** Creating/resolving a ticket or assigning an asset visibly updates dashboard metrics on refresh with zero hardcoded statistics.

### Phase 6 — Notifications & Secure File Attachments *(Complete — Local + Optional AWS Providers)*
- **Deliverables Implemented:**
  - Migration `003_phase6_notifications_attachments.sql` (`ticket_attachments.storage_provider ENUM('local','s3')`, `idx_notif_dedup`).
  - `/api/v1/notifications` (`GET /`, `GET /unread-count`, `PATCH /:id/read`, `PATCH /read-all`, `DELETE /:id`) + `NotificationContext` (30s visibility-aware polling) + Topbar bell badge + `NotificationsPage.jsx`.
  - Automatic event hooks for Tickets (`TICKET_CREATED`, `TICKET_ASSIGNED`, `TICKET_COMMENT`, `TICKET_RESOLVED`, `TICKET_REOPENED`, throttled `SLA_APPROACHING` / `SLA_OVERDUE`), Assets (`ASSET_ASSIGNED`, `ASSET_RETURNED`), and Incidents (`CRITICAL_INCIDENT`, `INCIDENT_ALERT`, `INCIDENT_ASSIGNED`, `INCIDENT_ESCALATED`, `INCIDENT_RESOLVED`, `INCIDENT_REOPENED`).
  - `sns.service.js` optional AWS SDK v3 provider with feature flag, System Setting check, event allowlist, 5-min dedup cache, safe warn logging, and no fake delivery claims.
  - `/api/v1/tickets/:id/attachments` with Multer disk temp staging, PDF/PNG/JPG/JPEG/TXT allowlist, magic-byte check, streaming SHA-256, `LocalStorageProvider` (`backend/storage/uploads`), optional `S3StorageProvider` (AWS SDK v3, `AES256`, 5-min presigned GET URLs), orphan cleanup, and `TicketAttachmentsTab.jsx`.
- **Exit Criteria Met:** Invalid/spoofed/oversized files rejected; local uploads/downloads/deletes enforce RBAC & safe headers; notifications enforce ownership/IDOR protection and internal-note privacy; local dev works without AWS credentials. Live AWS S3/SNS delivery awaits Phases 7–8 provisioning.

### Phase 7 — AWS Infrastructure Setup & Terraform Configuration
- **Deliverables:**
  - Complete modular Terraform under `infrastructure/terraform/` (`vpc`, `security_groups`, `iam`, `s3`, `sns`, `rds`, `ec2`, `cloudwatch`).
  - `terraform.tfvars.example`, `terraform fmt`, `terraform validate`, `terraform plan` reviewed before `apply`.
  - AWS CLI sanity verification scripts/commands.
- **Exit Criteria:** Clean `terraform apply` provisions isolated RDS, private S3, IAM profile, SNS topics, CloudWatch log groups/alarms, and EC2 host with zero wildcard `0.0.0.0/0` SSH or DB exposure.

### Phase 8 — Cloud Deployment, Monitoring & Security Hardening
- **Deliverables:**
  - Build React SPA (`npm run build`), deploy backend + frontend to EC2, configure Nginx reverse proxy + HTTPS (Certbot/TLS if domain attached), PM2 startup, run MySQL migrations on private RDS, install & configure CloudWatch Agent.
  - Confirm SNS email subscription(s), verify CloudWatch logs & trigger a test alarm, validate S3 attachment upload & presigned download from live EC2 using IAM role (no keys!).
- **Exit Criteria:** Live end-to-end portal working on AWS with verified RDS privacy, S3 encryption, CloudWatch log streaming, and SNS email delivery.

### Phase 9 — Testing, Debugging, Optimization & CA-II Report Evidence
- **Deliverables:**
  - Unit tests (`tests/backend/unit/`) for state machines, Zod schemas, `fileSecurity`, `idGenerator`.
  - Integration & RBAC/IDOR tests (`tests/backend/integration/`) with Supertest against dedicated test DB.
  - Performance checks (SQL `EXPLAIN` on dashboard/list queries, frontend bundle size check).
  - Mobile (`360px`) & desktop (`1440px`) UI polish pass, WCAG contrast & empty/error states audit.
  - **CA-II Submission Evidence Pack** (sanitized, secrets redacted!): architecture diagram, ERD, live UI screenshots (all 3 roles), AWS VPC/SG/RDS/S3/IAM/CloudWatch/SNS screenshots, Terraform output snippets, test summary, live demo script.
  - Post-evaluation teardown checklist (`terraform destroy` to stop ongoing AWS costs).

---

## 3. Development Prerequisites & Local Tooling

- **Already Detected in Workspace Host:**
  - Node.js `v24.11.1` *(pin exact LTS target in `.nvmrc` during Phase 2 for EC2 parity)*
  - npm `11.18.0`
- **Needed in Phase 2:**
  - Git (run `git init` and connect private/public GitHub repo)
  - MySQL Server `8.0` or `8.4` (local install or container)
- **Needed in Phase 7:**
  - Terraform CLI `>= 1.6`
  - AWS CLI v2 configured with a **non-root** MFA-protected IAM profile
  - Active AWS account with a **Billing Budget alarm** enabled first

---

## 4. Git Workflow & Coding Standards

- **Branching:** `main` (stable/tagged milestones), `develop` (integration), `feature/<phase>-<short-name>` (e.g., `feature/p3-ticket-lifecycle`).
- **Commit Style:** Conventional Commits (`feat(tickets): enforce state transition guard`, `docs: finalize API spec`, `infra(rds): restrict sg ingress`).
- **PR / Self-Review Checklist:** No secrets or `.env`, lint passes, Zod validation covers inputs, parameterized SQL only, RBAC checked, docs updated if API/DB changed.

---

## 5. Testing Pyramid

1. **Unit Tests (Fast):** Ticket/incident state transitions, SLA calculation, magic-byte file validator, pagination allowlist parser, Zod validators.
2. **Integration & Security Tests:** Auth login/refresh/rotation/reuse/logout, deactivation lockout, RBAC matrix (`401`/`403`), IDOR tests on tickets/comments/attachments, asset double-assignment `409`, SQL injection string fuzzing.
3. **End-to-End / UAT Verification:** Walk through Admin, Technician, and Employee journeys end-to-end (locally and on live AWS EC2 + RDS + S3 + SNS).

---

## 6. Risk Register & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| Unexpected AWS charges | High | Zero NAT Gateway/ALB, Free Tier-eligible sizing, Billing Budget alarm, `terraform destroy` right after evaluation |
| SNS email not arriving | Medium | Document & test manual AWS email confirmation link; keep MySQL in-app inbox always working |
| Node/bcrypt native build error on EC2 or Windows | Low | Verify `bcrypt` install in Phase 2 on Windows & Ubuntu; keep C++ build tools note or prebuilt binaries |
| Raw IP without domain blocks Let's Encrypt HTTPS | Medium | Plan low-cost student domain (e.g., GitHub Student Pack/subdomain) before Phase 8; clearly label staging vs. HTTPS prod |
| Scope creep delaying CA-II | High | Strict non-scope list in `PROJECT_OVERVIEW.md`; finish core Phases 2–6 before starting Terraform Phase 7 |
| Accidentally committing `.env` or `.tfstate` | Critical | `.gitignore` committed in Phase 1 before any code; review `git status` & `git diff` before every commit |

---

## 7. Ready for Phase 2 Checklist (Approval Gate)

Proceed to **Phase 2** only once you confirm:
- [ ] Monorepo layout & naming look good.
- [ ] 16-table 3NF MySQL schema covers all project requirements.
- [ ] Ticket & Incident lifecycles and RBAC matrix match expectations.
- [ ] Auth design (15m in-memory JWT + rotated HttpOnly refresh cookie) is approved.
- [ ] AWS topology (6 requested services, no NAT Gateway/ALB) fits budget & CA-II rubric.
- [ ] Local MySQL 8.x is available (or ready to install) for Phase 2 connectivity.
