# Project Overview

## 1. Executive Summary

The **Cloud-Based IT Service Desk & Infrastructure Management System** is an enterprise-style IT Service Management (ITSM) platform designed for **B.Sc. Computer Science — Semester VI Cloud Computing (CA-II)**.

It provides a centralized web portal where employees report IT issues and track hardware assigned to them, technicians triage and resolve support tickets and infrastructure incidents, and administrators govern users, assets, analytics, compliance logs, and system settings. The backend and infrastructure are engineered from day one for clean deployment onto **Amazon Web Services (AWS)** using **Terraform** Infrastructure as Code.

---

## 2. Problem Statement

Small and mid-sized organizations frequently manage IT support through fragmented channels—emails, chat messages, and spreadsheets. This causes:

- **Lost or delayed requests** with no unique ticket tracking ID, priority, or SLA visibility.
- **Zero ownership accountability** for who is resolving an issue or which state it is in.
- **Unreliable IT asset inventories** with conflicting spreadsheets and lost warranty/assignment history.
- **Poor incident coordination** when shared infrastructure (switches, servers, printers) fails and affects multiple users.
- **No operational metrics or audit trails** for IT leadership to measure workload, bottlenecks, or security actions.
- **Insecure file handling and ad-hoc hosting** when screenshots, logs, and credentials are shared informally.

This project solves these problems with a normalized relational data model, strict role-based security, auditable workflows, live SQL-derived analytics, and a least-privilege AWS cloud architecture.

---

## 3. Project Objectives

1. **Enterprise ITSM Workflow** — Deliver complete lifecycles for support tickets, IT assets, and infrastructure incidents with immutable history timelines.
2. **Strict Security & RBAC** — Enforce authentication, server-side authorization, ownership checks, validation, parameterized SQL, and least-privilege AWS IAM across three distinct roles.
3. **Data-Driven Operations** — Compute every dashboard KPI, trend chart, and workload summary from live MySQL queries with zero hardcoded production statistics.
4. **Practical Cloud-Native Design** — Architect cleanly for Amazon EC2, Amazon RDS MySQL (private subnet), Amazon S3, AWS IAM, Amazon CloudWatch, and Amazon SNS.
5. **Reproducible Infrastructure** — Manage AWS resources declaratively using modular Terraform and environment-based configuration.
6. **Academic Feasibility** — Keep complexity balanced as a modular monolith with cost-conscious AWS topology suitable for a Semester VI CA-II timeline and defense.

---

## 4. Scope & Non-Scope

### In Scope (Across Phases 1–9)
- Role-based web portal for **Admin**, **Technician**, and **Employee**.
- Ticket CRUD, assignment, lifecycle transitions, public comments, internal troubleshooting notes, resolution notes, SLA timestamps, and history.
- IT Asset inventory CRUD, conflict-free employee assignment/return history, warranty tracking, and read-only views for employees/technicians.
- Incident management with severity levels, affected asset linkage (M:N), investigation notes, resolution details, and timeline.
- User and technician account provisioning, role management, activation/deactivation, and ticket history lookup.
- Real-time dashboards powered by Recharts and SQL aggregations.
- Persistent in-app notifications + Amazon SNS email notifications for key events and critical incidents.
- Secure ticket file attachments stored in private Amazon S3.
- Global administrative/operational activity log.
- Terraform IaC, Nginx reverse proxy, PM2/systemd runtime, CloudWatch logs/alarms, and HTTPS deployment plan.

### Out of Scope (Intentional Boundaries)
- **Anonymous public self-registration** — Internal enterprise IT portals provision accounts via Admin only.
- **Multi-tenant SaaS billing** — Single-organization deployment keeps RBAC and DB schema focused.
- **Email-to-ticket IMAP ingestion or AI chatbot triage** — Excluded to avoid extra services and scope creep.
- **Microservices / Kubernetes / Message Queues** — Unnecessary operational and cost overhead for this scale.
- **Enterprise SSO (SAML / OIDC)** — Documented as a future enhancement; JWT + rotated refresh tokens cover core requirements.
- **Native mobile apps** — Delivered as a responsive mobile-friendly web portal instead.

---

## 5. Stakeholders & User Personas

| Role | Code | Primary Responsibilities | Navigation Experience |
| :--- | :--- | :--- | :--- |
| **IT Administrator** | `ADMIN` | Governs users/technicians, full asset registry, all tickets & incidents, SLA/system settings, analytics, global audit logs. | Full management console sidebar (9 views) |
| **Support Technician** | `TECHNICIAN` | Works assigned tickets/incidents, logs internal troubleshooting & resolution notes, updates statuses, inspects relevant assets. | Focused operational workbench (6 views) |
| **Employee** | `EMPLOYEE` | Submits IT support tickets, uploads screenshots/logs, replies to technicians, checks personal asset assignments and history. | Clean self-service IT portal (7 views) |

---

## 6. Functional Requirements Summary

| ID | Module | Requirement | Roles |
| :--- | :--- | :--- | :--- |
| FR-01 | Auth | Login, logout, token refresh, session expiry handling, forced change of temp password. | All |
| FR-02 | Users | Admin creates/updates/activates/deactivates accounts, assigns roles, views user ticket history. | Admin (self-read for all) |
| FR-03 | Tickets | Create ticket with auto-generated `TKT-YYYY-XXXX` ID, category, priority, optional asset link. | Employee, Admin |
| FR-04 | Tickets | Assign/reassign technician, transition statuses per state machine, require resolution notes on `RESOLVED`. | Admin, Technician (scoped) |
| FR-05 | Tickets | Post public comments and internal-only technician notes (`is_internal = true` hidden from Employees). | All (internal: Admin/Tech) |
| FR-06 | Attachments | Upload validated files (≤ 10 MB) to private S3 and download via short-lived presigned URLs. | Authorized ticket participants |
| FR-07 | Assets | Track hardware inventory (`AST-YYYY-XXXX`), purchase/warranty dates, location, specs, status. | Admin (write), Tech/Emp (scoped read) |
| FR-08 | Asset Assign | Assign/return assets with complete history and DB-enforced single active owner per asset. | Admin |
| FR-09 | Incidents | Manage `INC-YYYY-XXXX` incidents, severity, affected service/assets (M:N), investigation & resolution timeline. | Admin, Technician (assigned) |
| FR-10 | Dashboards | Live KPIs, status/category charts, ticket trends, technician workload, recent activity from SQL. | Role-scoped for All |
| FR-11 | Notifications | In-app notification inbox + unread counts; SNS email publish on key events and critical incidents. | All (own inbox) |
| FR-12 | Audit Logs | Immutable `activity_logs` capturing admin, auth, ticket, asset, incident, and setting mutations. | Admin (read) |
| FR-13 | Settings | Configure SLA targets, reopen window, upload limits, self-assign toggle, SNS toggle. | Admin |

---

## 7. Non-Functional Requirements (NFRs)

| ID | Category | Target |
| :--- | :--- | :--- |
| NFR-01 | **Security** | bcrypt (cost 12), parameterized SQL only, strict RBAC & ownership checks, zero secrets in git/frontend, HTTPS in production, OWASP Top 10 alignment. |
| NFR-02 | **Performance** | Typical paginated API reads < 300 ms p95 under demo concurrency (50 concurrent users); DB indexes on all FK, status, filter, and date columns. |
| NFR-03 | **Reliability** | RDS automated daily backups, PM2/systemd auto-restart on EC2, graceful DB error handling, CloudWatch health/resource alarms. |
| NFR-04 | **Maintainability** | Clean layered backend, modular React features, ESLint/formatting standards, versioned SQL migrations, comprehensive markdown docs. |
| NFR-05 | **Usability** | WCAG AA contrast, responsive layouts (360 px mobile → 1440 px desktop), skeleton loaders, empty/error states, clear toast feedback. |
| NFR-06 | **Portability & IaC** | Environment-driven config (`.env.example`); AWS infrastructure provisioned reproducibly via Terraform. |
| NFR-07 | **Cost Efficiency** | Single-EC2 + private RDS + no NAT Gateway topology aligned with student Free Tier / low-budget evaluation. |

---

## 8. UI/UX Design Direction

The interface adopts a restrained, high-trust **enterprise SaaS aesthetic** inspired by modern IT operations portals (clean structure without visual clutter):

- **Color Palette**
  - Sidebar & Primary Shell: Deep Navy (`#0B1220` / `#0F172A`)
  - Workspace Canvas: Soft Slate (`#F8FAFC`) with crisp White cards (`#FFFFFF`) and subtle borders (`#E2E8F0`)
  - Primary Accent: Enterprise Blue (`#2563EB`, hover `#1D4ED8`, subtle tint `#EFF6FF`)
  - Neutrals: Slate text hierarchy (`#0F172A` primary, `#475569` secondary, `#64748B` muted)
  - Semantic Status Tokens: Emerald (`RESOLVED` / `AVAILABLE`), Sky/Indigo (`ASSIGNED` / `IN_PROGRESS`), Amber (`MEDIUM` / `REOPENED` / `IN_MAINTENANCE`), Orange (`HIGH`), Rose (`CRITICAL` / `LOST` / deactivated), Slate (`CLOSED` / `RETIRED`).
- **Typography**
  - UI Font: `Inter` (clean sans-serif readability at dense table sizes)
  - Monospace Font: `JetBrains Mono` for ticket/incident/asset IDs, serial numbers, and tabular numeric KPIs (`tabular-nums`).
- **Component & Interaction Standards**
  - Data tables with search, multi-facet filters, sorting, server-side pagination, and compact row actions.
  - Slide-over drawers for quick detail inspection and focused modals for create/assign/transition workflows.
  - Skeleton loading placeholders, meaningful empty states with call-to-action, inline field validation errors, error boundary fallback, and toast notifications.
  - Explicit anti-patterns avoided: no Bootstrap look, no loud gradients, no excessive glassmorphism, no oversized KPI tiles, no dead/dummy buttons.

---

## 9. Academic Alignment (Cloud Computing CA-II)

This architecture directly demonstrates core B.Sc. CS Cloud Computing competencies:

| Competency | Demonstrated By |
| :--- | :--- |
| Cloud Service Models (IaaS / PaaS / Storage) | EC2 (IaaS), RDS MySQL (managed PaaS DB), S3 (object storage) |
| Cloud Networking & Isolation | Custom VPC, public vs. private subnets, Security Group least privilege |
| Identity & Access Management | EC2 IAM Instance Profile role, fine-grained S3/SNS/CloudWatch policies |
| Observability & Eventing | CloudWatch Logs, metrics, alarms, and SNS notification fan-out |
| Infrastructure as Code (IaC) | Modular Terraform configuration with plan/apply verification |
| Cloud Security Best Practices | Private RDS, encrypted S3/RDS, no hardcoded access keys, HTTPS |
| Real-World Full-Stack Engineering | Normalized 3NF schema, REST API, RBAC, audit trails, live analytics |

---

## 10. Current Phase Gate

Phase 1 delivers architecture, schema, API contract, cloud design, security plan, and roadmap documentation only. **No application code or AWS resources are created until Phase 1 review is approved and Phase 2 begins.**
