# System Architecture

## 1. Architectural Style

The platform is designed as a **Layered Modular Monolith** with a **Single-Page Application (SPA)** frontend:

- **Frontend (`frontend/`)** — Feature-organized React + Vite SPA communicating over JSON REST with `/api/v1`.
- **Backend (`backend/`)** — Single Node.js/Express service cleanly split into vertical feature modules and horizontal architectural layers (`routes → middleware → validators → controllers → services → repositories`).
- **Database** — Normalized MySQL 8.x relational database accessed strictly via `mysql2/promise` connection pool and parameterized SQL.
- **Cloud Integrations** — Encapsulated behind adapter services (`s3.service.js`, `sns.service.js`) so local development works cleanly without live AWS credentials (using safe local dev stubs or disabled flags).

---

## 2. High-Level System Context

```mermaid
flowchart TB
    subgraph Clients["Client Browsers (Desktop / Mobile)"]
        EMP["Employee Portal"]
        TECH["Technician Workbench"]
        ADM["Admin Console"]
    end

    subgraph Edge["Amazon EC2 — Application Host (Public Subnet)"]
        NGX["Nginx Reverse Proxy & Static Server (HTTPS / TLS)"]
        API["Node.js / Express REST API (PM2 :5000)"]
        CWA["CloudWatch Agent"]
    end

    subgraph Data["Private Data Tier (Private Subnets, 2 AZs)"]
        DB[("Amazon RDS MySQL 8.x")]
    end

    subgraph AWS["AWS Managed Services (via IAM Instance Profile)"]
        S3["Amazon S3 (Private Attachments)"]
        SNS["Amazon SNS (Email Topics)"]
        CW["Amazon CloudWatch (Logs & Alarms)"]
    end

    EMP --> NGX
    TECH --> NGX
    ADM --> NGX
    NGX -->|"Static Assets / SPA Fallback"| EMP
    NGX -->|"Proxy /api/v1"| API
    API -->|"TCP 3306 (Pool, Parameterized SQL)"| DB
    API -->|"PutObject / Presigned GetObject"| S3
    API -->|"Publish Event"| SNS
    API -->|"JSON Log File"| CWA
    NGX -->|"Access & Error Logs"| CWA
    CWA --> CW
    CW -->|"Metric Alarms"| SNS
```

---

## 3. Complete Monorepo Folder Structure

> **Implementation Note (Phase 2):** The backend layout was refined during Phase 2 to flat layered folders (`backend/src/{config,constants,database,routes,controllers,services,repositories,middleware,validators,utils,integrations}`, plus `backend/migrations/`, `backend/scripts/`, `backend/tests/`), and structured logging uses **Pino** with redaction instead of Winston. All architectural decisions (ADR-001–ADR-010), API contracts, database schema (16 tables), and RBAC rules remain unchanged.

```text
IT-Service-Desk/                            # Workspace root (j:\Cloud-Based IT Service Desk)
├── .gitignore                              # Secrets, node_modules, dist, tfstate, logs
├── README.md                               # Root overview & documentation index
│
├── docs/                                   # Active Architecture, Security & AWS Docs
│   ├── SYSTEM_ARCHITECTURE.md
│   ├── DATABASE_DESIGN.md
│   ├── API_SPECIFICATION.md
│   ├── SECURITY_PLAN.md
│   ├── AWS_DEPLOYMENT_AUDIT.md
│   ├── AWS_COST_ESTIMATE.md
│   ├── AWS_DEPLOYMENT_GUIDE.md
│   └── DEPLOYMENT_STATUS.md
│
├── frontend/                               # Phase 2+ — React + Vite + Tailwind SPA
│   ├── .env.example                        # VITE_API_BASE_URL=/api/v1
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js                      # Dev proxy /api -> http://localhost:5000
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   ├── eslint.config.js
│   ├── public/
│   │   └── favicon.svg
│   └── src/
│       ├── main.jsx
│       ├── App.jsx                         # Providers, Router, ErrorBoundary
│       ├── index.css                       # Tailwind directives & CSS tokens
│       ├── api/
│       │   ├── axiosClient.js              # Base instance, auth header, 401 refresh queue
│       │   ├── authApi.js
│       │   ├── dashboardApi.js
│       │   ├── ticketsApi.js
│       │   ├── assetsApi.js
│       │   ├── incidentsApi.js
│       │   ├── usersApi.js
│       │   ├── notificationsApi.js
│       │   ├── activityLogsApi.js
│       │   └── settingsApi.js
│       ├── context/
│       │   ├── AuthContext.jsx             # In-memory access token, user, login/logout
│       │   └── ToastContext.jsx            # Global toast notification queue
│       ├── hooks/
│       │   ├── useAuth.js
│       │   ├── useDebounce.js
│       │   ├── usePagination.js
│       │   └── useNotifications.js
│       ├── routes/
│       │   ├── AppRoutes.jsx               # Role-aware route definitions
│       │   ├── ProtectedRoute.jsx          # Redirects unauthenticated to /login
│       │   └── RoleGuard.jsx               # Enforces allowed roles + /unauthorized
│       ├── layouts/
│       │   ├── AuthLayout.jsx              # Clean enterprise split login screen
│       │   ├── AppShell.jsx                # Responsive sidebar + topbar + outlet
│       │   ├── Sidebar.jsx                 # Renders menu config per user role
│       │   ├── Topbar.jsx                  # Page title, quick search, bell, user menu
│       │   └── navigationConfig.js         # Separate nav menus: ADMIN / TECH / EMPLOYEE
│       ├── components/
│       │   ├── ui/                         # Button, Input, Select, Textarea, Card, Badge,
│       │   │                               # Modal, Drawer, Table, Pagination, Skeleton,
│       │   │                               # EmptyState, ErrorState, ConfirmDialog, Tooltip
│       │   ├── charts/                     # Reusable Recharts wrappers with dark/light tooltips
│       │   ├── shared/                     # StatusBadge, PriorityBadge, SeverityBadge,
│       │   │                               # EntityIdChip, Timeline, FileDropzone,
│       │   │                               # RoleAvatar, DateTimeText, ErrorBoundary
│       │   └── feedback/                   # ToastContainer, GlobalBanner (maintenance/offline)
│       ├── features/
│       │   ├── auth/                       # LoginPage, ForcePasswordChangePage
│       │   ├── dashboard/                  # AdminDashboard, TechnicianDashboard, EmployeeDashboard
│       │   ├── tickets/                    # TicketListPage, CreateTicketModal, TicketDetailPage,
│       │   │                               # TicketComments, TicketAttachments, TicketHistory
│       │   ├── assets/                     # AssetListPage, AssetFormModal, AssetDetailDrawer,
│       │   │                               # AssignAssetModal, MyAssetsPage
│       │   ├── incidents/                  # IncidentListPage, IncidentFormModal, IncidentDetailPage,
│       │   │                               # IncidentTimeline, AffectedAssetsPicker
│       │   ├── users/                      # UserListPage, UserFormModal, UserDetailDrawer
│       │   ├── notifications/              # NotificationsPage, NotificationDropdown
│       │   ├── activity/                   # ActivityLogsPage (Admin only)
│       │   ├── settings/                   # SystemSettingsPage (Admin only)
│       │   └── profile/                    # ProfilePage, ChangePasswordForm
│       └── utils/
│           ├── constants.js                # Enums/labels matching backend contract
│           ├── formatters.js               # Dates (local TZ), file sizes, names
│           └── permissions.js              # UI helper mirrors (never replaces backend RBAC!)
│
├── backend/                                # Phase 2+ — Node.js + Express REST API
│   ├── .env.example                        # Placeholder config only (never secrets)
│   ├── package.json
│   ├── eslint.config.js
│   └── src/
│       ├── server.js                       # Entry point: env check, DB check, listen, graceful shutdown
│       ├── app.js                          # Express pipeline: Helmet, CORS, parsers, routes, error handler
│       ├── config/
│       │   ├── env.js                      # Zod-validated environment config (fail-fast)
│       │   ├── database.js                 # mysql2/promise pool + UTC timezone + health ping
│       │   ├── logger.js                   # Winston JSON structured logger
│       │   └── aws.js                      # S3 & SNS SDK clients (IAM role default provider chain)
│       ├── constants/
│       │   ├── roles.js                    # ADMIN, TECHNICIAN, EMPLOYEE
│       │   ├── ticketStates.js             # Valid transitions map + enums
│       │   ├── incidentStates.js           # Valid transitions map + enums
│       │   ├── assetStates.js              # Status & category enums
│       │   └── errorCodes.js               # Canonical machine-readable error codes
│       ├── database/
│       │   ├── migrations/                 # Sequential SQL files (001_initial_schema.sql, ...)
│       │   ├── seeds/                      # Idempotent CLI seeders (roles, settings, env-driven admin)
│       │   └── migrate.js                  # Simple migration runner tracking schema_migrations
│       ├── middleware/
│       │   ├── requestId.js                # Correlates logs via X-Request-Id
│       │   ├── authenticate.js             # Verifies Bearer JWT + loads fresh active user/role
│       │   ├── authorize.js                # Role guard middleware: authorize('ADMIN', 'TECHNICIAN')
│       │   ├── validate.js                 # Zod validator for body / query / params
│       │   ├── rateLimiter.js              # Strict login/refresh limits + global API limit
│       │   ├── upload.js                   # Multer memoryStorage, 10 MB cap, MIME/ext filter
│       │   ├── notFound.js                 # Standardized 404 JSON response
│       │   └── errorHandler.js             # Centralized error mapping & safe sanitization
│       ├── utils/
│       │   ├── ApiError.js                 # Typed operational error class
│       │   ├── asyncHandler.js             # Wraps async controllers to forward rejections
│       │   ├── idGenerator.js              # Transactional TKT/INC/AST-YYYY-XXXX via id_sequences
│       │   ├── fileSecurity.js             # Magic-byte verification, filename sanitizer, SHA-256
│       │   ├── pagination.js               # Parses page/limit/sort safely against allowlists
│       │   └── crypto.js                   # Token hashing (SHA-256), secure random token bytes
│       ├── modules/                        # Vertical domain modules
│       │   ├── health/                     # health.routes.js, health.controller.js
│       │   ├── auth/                       # routes, validator, controller, service, repository
│       │   ├── users/                      # routes, validator, controller, service, repository
│       │   ├── dashboard/                  # routes, validator, controller, service, repository
│       │   ├── tickets/                    # routes, validator, controller, service, repository
│       │   ├── attachments/                # routes, validator, controller, service, repository
│       │   ├── assets/                     # routes, validator, controller, service, repository
│       │   ├── incidents/                  # routes, validator, controller, service, repository
│       │   ├── notifications/              # routes, validator, controller, service, repository
│       │   ├── activityLogs/               # routes, validator, controller, service, repository
│       │   └── settings/                   # routes, validator, controller, service, repository
│       └── integrations/
│           ├── s3.service.js               # uploadObject, getPresignedDownloadUrl, deleteObject
│           └── sns.service.js              # publishTicketEvent, publishCriticalIncidentAlert
│
├── infrastructure/                         # Phase 7 — Infrastructure as Code & Ops
│   ├── terraform/
│   │   ├── main.tf
│   │   ├── providers.tf                    # AWS provider pinned version
│   │   ├── variables.tf
│   │   ├── outputs.tf
│   │   ├── terraform.tfvars.example        # Non-secret example values
│   │   └── modules/
│   │       ├── vpc/                        # VPC, 2 public + 2 private subnets, IGW, route tables
│   │       ├── security_groups/            # ec2_sg, rds_sg
│   │       ├── iam/                        # ec2_role, instance_profile, least-privilege policies
│   │       ├── s3/                         # Private bucket, encryption, public access block, lifecycle
│   │       ├── sns/                        # ticket-notifications & infra-critical-alerts topics
│   │       ├── rds/                        # Private MySQL 8.x instance, subnet group, backups
│   │       ├── ec2/                        # Ubuntu host, user-data bootstrap, Elastic IP
│   │       └── cloudwatch/                 # Log groups, dashboard, CPU/5xx/RDS alarms
│   ├── nginx/
│   │   └── service-desk.conf.example       # Reverse proxy, security headers, TLS block
│   ├── pm2/
│   │   └── ecosystem.config.cjs.example    # Process management config
│   └── cloudwatch/
│       └── amazon-cloudwatch-agent.json.example
│
└── tests/                                  # Phase 9 — Automated Verification
    ├── backend/
    │   ├── unit/                           # State machine, validators, fileSecurity, idGenerator
    │   └── integration/                    # Supertest API, auth refresh, RBAC/IDOR, SQL filters
    └── e2e/                                # Critical user journey smoke tests / UAT checklists
```

---

## 4. Backend Layer Responsibilities & Request Flow

Every API request flows cleanly down one direction—never bypassing validation or authorization:

```mermaid
flowchart LR
    REQ["HTTP Request"] --> SEC["RequestId + Helmet + CORS + Rate Limit"]
    SEC --> AUTH["authenticate (JWT)"]
    AUTH --> AUTHZ["authorize (RBAC)"]
    AUTHZ --> VAL["validate (Zod)"]
    VAL --> CTL["Controller (HTTP In/Out)"]
    CTL --> SVC["Service (Business Rules, Ownership, Tx, Events)"]
    SVC --> REPO["Repository (Parameterized mysql2 SQL)"]
    REPO --> DB[("MySQL")]
    SVC --> EXT["Integrations (S3 / SNS / Activity Log)"]
    CTL -.->|"Error"| ERR["errorHandler (Sanitized JSON)"]
```

| Layer | Allowed Responsibilities | Strictly Forbidden |
| :--- | :--- | :--- |
| **Routes** | Declare HTTP paths, chain middleware (`authenticate`, `authorize`, `validate`, `upload`). | SQL queries, business logic. |
| **Middleware** | Cross-cutting concerns (auth, RBAC, validation, rate limits, file checks, error formatting). | Domain-specific DB mutations. |
| **Controllers** | Extract validated inputs (`req.body`, `req.query`, `req.params`, `req.user`), invoke service, format HTTP response & status code. | Direct SQL, AWS SDK calls, workflow rules. |
| **Services** | Enforce state machines, ownership checks, MySQL transactions, emit `ticket_history` / `activity_logs` / `notifications` / SNS events. | Reading raw `req`/`res` objects. |
| **Repositories** | Execute parameterized SQL queries (`?`), accept optional transaction `conn`, return plain objects/rows. | HTTP status codes, role decisions, string-interpolated SQL. |
| **Integrations** | Wrap AWS SDK (`S3`, `SNS`) with timeouts, error translation, and dev-mode disablement flags. | Direct Express coupling. |

---

## 5. Frontend Module Boundaries & Separate Role Navigation

### Role-Based Route Map

| Route | Admin | Technician | Employee | Component |
| :--- | :---: | :---: | :---: | :--- |
| `/login` | Public | Public | Public | `LoginPage` |
| `/change-password` | Forced/Auth | Forced/Auth | Forced/Auth | `ForcePasswordChangePage` |
| `/admin/dashboard` | Yes | — | — | `AdminDashboard` |
| `/technician/dashboard` | — | Yes | — | `TechnicianDashboard` |
| `/employee/dashboard` | — | — | Yes | `EmployeeDashboard` |
| `/tickets` | All + Queue | Assigned (+ opt. queue) | Own only | `TicketListPage` |
| `/tickets/new` | Yes | — | Yes | `CreateTicketPage` / Modal |
| `/tickets/:id` | Full | Assigned (notes/resolve) | Own (public only) | `TicketDetailPage` |
| `/assets` | Full CRUD | Scoped Read-Only | — | `AssetListPage` |
| `/my-assets` | — | Own (if assigned) | Own Read-Only | `MyAssetsPage` |
| `/incidents` | Full CRUD | Assigned (+ opt. view) | — | `IncidentListPage` |
| `/incidents/:id` | Full | Assigned (investigate/resolve) | — | `IncidentDetailPage` |
| `/users` | Full CRUD | — | — | `UserListPage` |
| `/activity-logs` | Read-Only | — | — | `ActivityLogsPage` |
| `/history` | — | — | Own Closed Tickets | `SupportHistoryPage` |
| `/notifications` | Own | Own | Own | `NotificationsPage` |
| `/settings` | Full | — | — | `SystemSettingsPage` |
| `/profile` | Own | Own | Own | `ProfilePage` |

> **Golden Rule:** Frontend `RoleGuard` and `permissions.js` control **UX visibility only**. Every single data read and mutation is enforced independently on the backend.

### Distinct Sidebar Configurations
- **Admin:** `Overview`, `All Tickets`, `Unassigned Queue`, `Incidents`, `IT Assets`, `Users & Technicians`, `Activity Logs`, `Notifications`, `Settings`
- **Technician:** `My Workbench`, `My Tickets`, `Assigned Incidents`, `Assets Directory`, `Notifications`, `Profile`
- **Employee:** `My IT Portal`, `Create Ticket`, `My Tickets`, `My Assets`, `Support History`, `Notifications`, `Profile`

---

## 6. Workflow State Machines

### 6.1 Ticket Lifecycle

```mermaid
stateDiagram-v2
    [*] --> OPEN: Employee / Admin creates
    OPEN --> ASSIGNED: Admin assigns (or Tech self-assigns if enabled)
    OPEN --> CLOSED: Owner cancels / Admin closes invalid
    ASSIGNED --> IN_PROGRESS: Assigned Tech / Admin starts
    ASSIGNED --> OPEN: Admin unassigns
    IN_PROGRESS --> RESOLVED: Assigned Tech / Admin (resolution_notes required)
    IN_PROGRESS --> ASSIGNED: Admin reassigns
    RESOLVED --> CLOSED: Owner confirms / Admin closes
    RESOLVED --> REOPENED: Owner rejects / Admin reopens (reason required)
    CLOSED --> REOPENED: Admin (or Owner within reopen window)
    REOPENED --> ASSIGNED: Admin reassigns
    REOPENED --> IN_PROGRESS: Assigned Tech resumes
    CLOSED --> [*]
```

Note: Reassignment within `ASSIGNED` or `IN_PROGRESS` keeps status intact and writes a `REASSIGNED` row in `ticket_history`.

### 6.2 Incident Lifecycle

```mermaid
stateDiagram-v2
    [*] --> OPEN: Admin reports incident
    OPEN --> INVESTIGATING: Assigned Tech / Admin begins triage
    INVESTIGATING --> IDENTIFIED: Root cause identified
    IDENTIFIED --> MONITORING: Fix applied, observing stability
    IDENTIFIED --> RESOLVED: Issue confirmed resolved
    MONITORING --> RESOLVED: Stable period complete
    MONITORING --> INVESTIGATING: Regression detected
    RESOLVED --> CLOSED: Admin closes after post-incident notes
    RESOLVED --> REOPENED: Issue recurs
    CLOSED --> REOPENED: Admin reopens
    REOPENED --> INVESTIGATING: Resume investigation
    CLOSED --> [*]
```

---

## 7. Authentication & RBAC Strategy

```mermaid
sequenceDiagram
    participant C as React SPA
    participant A as Express API
    participant DB as MySQL

    C->>A: POST /api/v1/auth/login (email, password)
    A->>DB: Find user by email + role
    A->>A: bcrypt.compare(password, password_hash)
    A->>DB: Insert SHA-256(refreshToken) into refresh_tokens
    A-->>C: 200 OK { accessToken (15m), user } + Set-Cookie: rt (HttpOnly, Secure, SameSite=Lax)
    Note over C: accessToken held in React memory ONLY (never localStorage)

    C->>A: GET /api/v1/tickets (Authorization: Bearer accessToken)
    A->>A: Verify JWT signature & exp
    A->>DB: Check user.is_active & current role_code
    A-->>C: 200 OK (RBAC-filtered rows)

    C->>A: Access token expires -> 401 TOKEN_EXPIRED
    C->>A: POST /api/v1/auth/refresh (HttpOnly Cookie rt)
    A->>DB: Validate hashed rt, rotate token atomically
    A-->>C: 200 OK { newAccessToken } + Set-Cookie: new rt
    C->>A: Retry original request transparently

    C->>A: POST /api/v1/auth/logout
    A->>DB: Revoke refresh token row
    A-->>C: 200 OK + Clear Cookie rt
```

### Role-Based Access Control Matrix

| Resource / Action | Admin | Technician | Employee |
| :--- | :---: | :---: | :---: |
| Auth: Login / Refresh / Logout / Own Profile | Yes | Yes | Yes |
| Users: List / Create / Edit / Toggle Active | Yes | No | No |
| Users: View Requesters of Assigned Tickets | Yes | Scoped (read) | No |
| Dashboard Analytics | Global | Personal queue & workload | Personal tickets & assets |
| Tickets: Create | Yes | No | Yes |
| Tickets: List / Read | All | Assigned (+ opt. `OPEN` queue) | Own only (`requester_id`) |
| Tickets: Assign / Reassign | Yes | Self-assign `OPEN` if setting ON | No |
| Tickets: Change Status | All valid | Assigned (valid transitions) | Cancel `OPEN`, confirm `RESOLVED→CLOSED`, reopen own |
| Tickets: Change Priority | Yes | Assigned (audited; `CRITICAL` alerts Admin) | No |
| Tickets: Public Comments | All | Assigned | Own |
| Tickets: Internal Notes (`is_internal=true`) | All | Assigned | **Never (read or write)** |
| Ticket Attachments: Upload / Download | All | Assigned | Own |
| Assets: Create / Edit / Retire / Assign / Return | Yes | No | No |
| Assets: View | All | Linked/relevant (read-only) | Currently assigned to self |
| Incidents: Create / Close / Reassign | Yes | No | No |
| Incidents: View / Investigate / Resolve | All | Assigned only | **No (403)** |
| Notifications: Read / Mark Read | Own | Own | Own |
| Activity Logs (Global) | Read | No | No |
| System Settings | Read / Write | No | No |

*Exact enforcement rules for edge cases (like Technician priority escalation or Employee reopen window) live in backend services backed by `system_settings`.*

---

## 8. Key Architectural Decision Records (ADRs)

| ADR | Decision | Rationale | Trade-off / Future Evolution |
| :--- | :--- | :--- | :--- |
| **ADR-001** | Modular Monolith (single Express API) | Right-sized for student timeline; ACID transactions across tickets/history/logs; zero RPC overhead. | Can extract notifications or reporting later if traffic grows. |
| **ADR-002** | Same-Origin Hosting via Nginx | Serves React build + proxies `/api/v1` under one TLS origin; avoids CORS headaches and cookie friction; saves ALB cost. | Single EC2 SPOF acceptable for academic CA-II; ALB + ASG for enterprise HA. |
| **ADR-003** | In-Memory JWT (15m) + Rotated HttpOnly Refresh Cookie (7d) | Blocks XSS token theft from `localStorage`; allows immediate server-side revocation & deactivated-user lockout. | Requires refresh-queue logic in Axios interceptor (implemented once cleanly). |
| **ADR-004** | Zod for Request & Env Validation | Concise, composable, zero-dependency, uniform error formatting, reuses schemas for startup env fail-fast check. | Slightly newer than Joi; strong ecosystem adoption. |
| **ADR-005** | `BIGINT UNSIGNED` PK + `id_sequences` Business Codes | Fast compact InnoDB joins plus race-free human-readable `TKT-YYYY-XXXX`, `INC-YYYY-XXXX`, `AST-YYYY-XXXX`. | Minor extra locked counter write inside entity creation transaction. |
| **ADR-006** | Backend-Mediated S3 Upload + Presigned `GET` Downloads | Allows server-side magic-byte inspection & size cap before S3 storage; eliminates S3 CORS config & orphan objects; presigned GET protects private files. | Proxy uses EC2 bandwidth for ≤ 10 MB files; switch to presigned `PUT` if large media added. |
| **ADR-007** | Entity Timelines + Global `activity_logs` | Fast indexed per-ticket/incident timelines plus cross-system Admin audit stream. | Minor extra insert per mutation inside same DB transaction. |
| **ADR-008** | UTC `DATETIME` + Soft Deactivation | Avoids MySQL `TIMESTAMP` 2038 limit and timezone drift; preserves audit integrity via `is_active = false` and `ON DELETE RESTRICT`. | Frontend converts UTC ISO strings to user local timezone. |
| **ADR-009** | Live SQL Analytics Queries | Guarantees dashboards always reflect true database state with zero hardcoded metrics or stale caches. | Add summary materialized tables only if row counts reach millions. |
| **ADR-010** | Cost-Conscious Single-AZ EC2 + Private 2-AZ RDS Subnet Group | Fits AWS Free Tier / student budget; no NAT Gateway (`USD 0` extra idle spend). | Enterprise production adds ALB, Multi-AZ RDS, NAT Gateway, and WAF. |

---

## 9. Centralized Response & Error Architecture

All REST responses follow a predictable envelope (detailed in [API_SPECIFICATION.md](API_SPECIFICATION.md)):
- **Success:** `{ success: true, data: ..., meta?: { pagination } }`
- **Error:** `{ success: false, error: { code, message, details?, requestId } }`

The Express `errorHandler` maps `ApiError`, `ZodError`, `MulterError`, `mysql2` constraint errors (`ER_DUP_ENTRY` → `409`, `ER_NO_REFERENCED_ROW_2` → `400`), and JWT errors cleanly without ever exposing stack traces, SQL queries, or internal hostnames in production responses.

---

## 10. Logging & Observability Design

- **Structured JSON Logs (`winston`)** written to stdout and rotating local files consumed by CloudWatch Agent: `timestamp`, `level`, `requestId`, `method`, `path`, `statusCode`, `durationMs`, `userId`, `role`, `errorCode`.
- **No Sensitive Fields in Logs** — middleware redacts `password`, `authorization`, `cookie`, `refreshToken`, `passwordHash`, and file buffers before logging.
- **Health Endpoints** — `/api/v1/health` (liveness) and `/api/v1/health/ready` (verifies MySQL `SELECT 1` without leaking DB host/credentials).
