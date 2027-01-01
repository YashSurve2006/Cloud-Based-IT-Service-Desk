# Database Design

## 1. Design Principles

- **Engine & Charset:** MySQL 8.x, `InnoDB` storage engine (ACID transactions, row-level locking, enforced foreign keys), `utf8mb4` / `utf8mb4_unicode_ci`.
- **Normalization (3NF):** Eliminates redundant derived state (e.g., `assets` does **not** duplicate `assigned_to`; the active owner comes exclusively from `asset_assignments WHERE returned_at IS NULL`).
- **Keys:** Surrogate `BIGINT UNSIGNED AUTO_INCREMENT` primary keys for compact InnoDB clustered indexes + unique human-readable codes (`TKT-YYYY-XXXX`, `INC-YYYY-XXXX`, `AST-YYYY-XXXX`).
- **Timestamps:** Stored in **UTC** as `DATETIME` (`mysql2` configured with `timezone: 'Z'`). Avoids `TIMESTAMP` 2038 range limits and implicit MySQL session timezone conversions.
- **Audit & Retention Integrity:** Users and assets are soft-deactivated/retired rather than hard-deleted. Foreign keys pointing to historical records use `ON DELETE RESTRICT` (or `SET NULL` where optional).
- **Parameterized Queries Only:** Every repository query uses `mysql2` placeholders (`?`). Dynamic `ORDER BY` columns are strictly validated against backend allowlists.

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    roles ||--o{ users : "assigns"
    users ||--o{ refresh_tokens : "owns"
    users ||--o{ tickets : "requests"
    users ||--o{ tickets : "assigned_to"
    assets ||--o{ tickets : "referenced_by"
    tickets ||--o{ ticket_comments : "has"
    users ||--o{ ticket_comments : "writes"
    tickets ||--o{ ticket_attachments : "stores_meta"
    users ||--o{ ticket_attachments : "uploads"
    tickets ||--o{ ticket_history : "audits"
    users ||--o{ ticket_history : "acts_in"
    assets ||--o{ asset_assignments : "assigned_via"
    users ||--o{ asset_assignments : "receives"
    users ||--o{ asset_assignments : "issued_by"
    users ||--o{ incidents : "reports"
    users ||--o{ incidents : "assigned_to"
    incidents ||--o{ incident_assets : "impacts"
    assets ||--o{ incident_assets : "affected_by"
    incidents ||--o{ incident_history : "audits"
    users ||--o{ incident_history : "acts_in"
    users ||--o{ notifications : "receives"
    users ||--o{ activity_logs : "performs"
    users ||--o{ system_settings : "updates"

    roles {
        tinyint id PK
        varchar code UK
        varchar name
    }
    users {
        bigint id PK
        varchar employee_code UK
        varchar full_name
        varchar email UK
        varchar password_hash
        tinyint role_id FK
        boolean is_active
        boolean must_change_password
    }
    refresh_tokens {
        bigint id PK
        bigint user_id FK
        char token_hash UK
        datetime expires_at
        datetime revoked_at
    }
    id_sequences {
        varchar entity_type PK
        smallint year_num PK
        int current_value
    }
    assets {
        bigint id PK
        varchar asset_tag UK
        varchar asset_name
        enum category
        varchar serial_number UK
        enum status
    }
    asset_assignments {
        bigint id PK
        bigint asset_id FK
        bigint user_id FK
        bigint assigned_by FK
        datetime assigned_at
        datetime returned_at
        bigint active_asset_id UK
    }
    tickets {
        bigint id PK
        varchar ticket_number UK
        bigint requester_id FK
        bigint assigned_to FK
        bigint asset_id FK
        enum category
        enum priority
        enum status
    }
    ticket_comments {
        bigint id PK
        bigint ticket_id FK
        bigint author_id FK
        text body
        boolean is_internal
    }
    ticket_attachments {
        bigint id PK
        bigint ticket_id FK
        bigint uploaded_by FK
        varchar s3_key UK
        varchar mime_type
        bigint file_size_bytes
    }
    ticket_history {
        bigint id PK
        bigint ticket_id FK
        bigint actor_id FK
        varchar action
        datetime created_at
    }
    incidents {
        bigint id PK
        varchar incident_number UK
        enum severity
        enum status
        bigint reported_by FK
        bigint assigned_to FK
    }
    incident_assets {
        bigint incident_id PK
        bigint asset_id PK
    }
    incident_history {
        bigint id PK
        bigint incident_id FK
        bigint actor_id FK
        varchar action
        datetime created_at
    }
    notifications {
        bigint id PK
        bigint user_id FK
        varchar type
        boolean is_read
        datetime created_at
    }
    activity_logs {
        bigint id PK
        bigint actor_id FK
        varchar action
        varchar entity_type
        datetime created_at
    }
    system_settings {
        varchar setting_key PK
        text setting_value
        bigint updated_by FK
    }
```

---

## 3. Relationship Cardinality Summary

| Relationship | Cardinality | Optionality / Delete Rule |
| :--- | :--- | :--- |
| `roles` → `users` | `1 : N` | Mandatory role; `ON DELETE RESTRICT` |
| `users` → `refresh_tokens` | `1 : N` | User owns 0+ active/revoked sessions; `ON DELETE CASCADE` |
| `users` → `tickets` (requester) | `1 : N` | Mandatory creator; `ON DELETE RESTRICT` |
| `users` → `tickets` (assignee) | `1 : N` | Nullable until assigned; `ON DELETE RESTRICT` |
| `assets` → `tickets` | `1 : N` | Nullable optional link; `ON DELETE SET NULL` |
| `tickets` → `ticket_comments` | `1 : N` | `ON DELETE CASCADE` (no hard deletes in normal workflow) |
| `tickets` → `ticket_attachments` | `1 : N` | `ON DELETE CASCADE` (S3 cleanup handled before any delete) |
| `tickets` → `ticket_history` | `1 : N` | Immutable trail; `ON DELETE RESTRICT` |
| `assets` → `asset_assignments` | `1 : N` | At most **1 active** (`returned_at IS NULL`) enforced via `UNIQUE (active_asset_id)` |
| `users` → `asset_assignments` (holder) | `1 : N` | `ON DELETE RESTRICT` |
| `users` → `asset_assignments` (issuer) | `1 : N` | `ON DELETE RESTRICT` |
| `incidents` ↔ `assets` (via `incident_assets`) | `M : N` | Composite PK `(incident_id, asset_id)`; `ON DELETE CASCADE` on incident, `RESTRICT` on asset |
| `incidents` → `incident_history` | `1 : N` | Immutable trail; `ON DELETE RESTRICT` |
| `users` → `notifications` | `1 : N` | `ON DELETE CASCADE` |
| `users` → `activity_logs` | `1 : N` | Nullable `actor_id` for system events; `ON DELETE SET NULL` |
| `users` → `system_settings` | `1 : N` | Nullable `updated_by` on initial seed; `ON DELETE SET NULL` |

---

## 4. Complete Table Dictionary (16 Tables)

### 4.1 `roles`
Static lookup table for RBAC roles.

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `TINYINT UNSIGNED` | `PK` | Fixed IDs: `1=ADMIN`, `2=TECHNICIAN`, `3=EMPLOYEE` |
| `code` | `VARCHAR(20)` | `NOT NULL UNIQUE` | `ADMIN`, `TECHNICIAN`, `EMPLOYEE` |
| `name` | `VARCHAR(50)` | `NOT NULL` | Display name |
| `description` | `VARCHAR(255)` | `NULL` | Role scope summary |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |

### 4.2 `users`
Organizational accounts (employees, technicians, administrators).

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK AUTO_INCREMENT` | Internal key |
| `employee_code` | `VARCHAR(30)` | `NOT NULL UNIQUE` | e.g., `EMP-0001` |
| `full_name` | `VARCHAR(120)` | `NOT NULL` | Full display name |
| `email` | `VARCHAR(190)` | `NOT NULL UNIQUE` | Normalized lowercase login identifier |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | `bcrypt` hash (cost factor 12) |
| `role_id` | `TINYINT UNSIGNED` | `NOT NULL FK -> roles.id` | `ON DELETE RESTRICT` |
| `department` | `VARCHAR(100)` | `NULL` | e.g., `IT`, `Finance`, `Engineering` |
| `job_title` | `VARCHAR(100)` | `NULL` | Optional role title |
| `phone` | `VARCHAR(30)` | `NULL` | Contact number |
| `location` | `VARCHAR(100)` | `NULL` | Office / floor / remote |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Soft deactivation blocks login & token use |
| `must_change_password` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Forced on Admin-issued temp passwords |
| `last_login_at` | `DATETIME` | `NULL` | Updated on login |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |
| `updated_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | UTC |

**Indexes:** `UNIQUE(email)`, `UNIQUE(employee_code)`, `INDEX idx_users_role_active (role_id, is_active)`, `INDEX idx_users_department (department)`.

### 4.3 `refresh_tokens`
Supports secure JWT refresh token rotation, logout revocation, and session tracking.

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK AUTO_INCREMENT` | Internal key |
| `user_id` | `BIGINT UNSIGNED` | `NOT NULL FK -> users.id` | `ON DELETE CASCADE` |
| `token_hash` | `CHAR(64)` | `NOT NULL UNIQUE` | SHA-256 hex digest (raw token never stored!) |
| `replaced_by_hash` | `CHAR(64)` | `NULL` | Supports reuse detection on rotated tokens |
| `user_agent` | `VARCHAR(255)` | `NULL` | Optional audit context |
| `ip_address` | `VARCHAR(45)` | `NULL` | IPv4 / IPv6 |
| `expires_at` | `DATETIME` | `NOT NULL` | Default 7 days |
| `revoked_at` | `DATETIME` | `NULL` | Set on logout / password change / deactivation |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |

**Indexes:** `UNIQUE(token_hash)`, `INDEX idx_rt_user_active (user_id, revoked_at, expires_at)`.

### 4.4 `id_sequences`
Provides race-condition-free yearly sequence numbers (`TKT-2027-0001`, `INC-2027-0001`, `AST-2027-0001`).

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `entity_type` | `VARCHAR(10)` | `PK` | `TKT`, `INC`, `AST` |
| `year_num` | `SMALLINT UNSIGNED` | `PK` | UTC year (e.g., `2027`) |
| `current_value` | `INT UNSIGNED` | `NOT NULL DEFAULT 0` | Incremented via `FOR UPDATE` inside tx *(renamed from `last_value` — reserved window function in MySQL 8.0)* |

### 4.5 `assets`
Organizational IT equipment registry (strictly normalized — owner lives in `asset_assignments`).

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK AUTO_INCREMENT` | Internal key |
| `asset_tag` | `VARCHAR(30)` | `NOT NULL UNIQUE` | Business ID `AST-YYYY-XXXX` |
| `asset_name` | `VARCHAR(150)` | `NOT NULL` | e.g., `Dell Latitude 5540` |
| `category` | `ENUM('LAPTOP','DESKTOP','MONITOR','KEYBOARD','MOUSE','PRINTER','NETWORKING','PERIPHERAL')` | `NOT NULL` | Matches hardware types |
| `brand` | `VARCHAR(80)` | `NOT NULL` | Manufacturer |
| `model` | `VARCHAR(100)` | `NOT NULL` | Model identifier |
| `serial_number` | `VARCHAR(120)` | `NOT NULL UNIQUE` | OEM serial number |
| `status` | `ENUM('AVAILABLE','ASSIGNED','IN_MAINTENANCE','RETIRED','LOST')` | `NOT NULL DEFAULT 'AVAILABLE'` | Lifecycle state |
| `purchase_date` | `DATE` | `NULL` | Acquisition date |
| `warranty_expiry` | `DATE` | `NULL` | Warranty expiration date |
| `location` | `VARCHAR(120)` | `NULL` | Building / room / stockroom |
| `specifications` | `JSON` | `NULL` | Flexible specs (`cpu`, `ramGb`, `storage`, `os`, `mac`) |
| `notes` | `TEXT` | `NULL` | Condition or admin notes |
| `created_by` | `BIGINT UNSIGNED` | `NOT NULL FK -> users.id` | `ON DELETE RESTRICT` |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |
| `updated_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | UTC |

**Indexes:** `UNIQUE(asset_tag)`, `UNIQUE(serial_number)`, `INDEX idx_assets_status_cat (status, category)`, `INDEX idx_assets_warranty (warranty_expiry)`, `INDEX idx_assets_location (location)`.

### 4.6 `asset_assignments`
Tracks every assignment and return of an IT asset with a **DB-enforced single active owner invariant**.

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK AUTO_INCREMENT` | Internal key |
| `asset_id` | `BIGINT UNSIGNED` | `NOT NULL FK -> assets.id` | `ON DELETE RESTRICT` |
| `user_id` | `BIGINT UNSIGNED` | `NOT NULL FK -> users.id` | Assigned employee (`ON DELETE RESTRICT`) |
| `assigned_by` | `BIGINT UNSIGNED` | `NOT NULL FK -> users.id` | Admin who issued (`ON DELETE RESTRICT`) |
| `returned_to` | `BIGINT UNSIGNED` | `NULL FK -> users.id` | Admin who accepted return |
| `assigned_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |
| `returned_at` | `DATETIME` | `NULL` | `NULL` = currently active assignment |
| `active_asset_id` | `BIGINT UNSIGNED` | `GENERATED ALWAYS AS (CASE WHEN returned_at IS NULL THEN asset_id ELSE NULL END) STORED UNIQUE` | Guarantees max 1 active row per asset |
| `condition_out` | `VARCHAR(255)` | `NULL` | Condition when issued |
| `condition_in` | `VARCHAR(255)` | `NULL` | Condition upon return |
| `notes` | `TEXT` | `NULL` | Optional handover notes |

**Indexes:** `UNIQUE(active_asset_id)`, `INDEX idx_aa_asset_dates (asset_id, returned_at)`, `INDEX idx_aa_user_active (user_id, returned_at)`.

> **Why no `assigned_to` column on `assets`?** Keeping ownership strictly in `asset_assignments` prevents split-brain sync bugs between two tables and satisfies 3NF. Transactions that assign/return an asset update both `asset_assignments` and `assets.status` atomically.

### 4.7 `tickets`
Core IT support request records.

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK AUTO_INCREMENT` | Internal key |
| `ticket_number` | `VARCHAR(30)` | `NOT NULL UNIQUE` | `TKT-YYYY-XXXX` |
| `title` | `VARCHAR(160)` | `NOT NULL` | Concise issue summary |
| `description` | `TEXT` | `NOT NULL` | Detailed problem description |
| `category` | `ENUM('HARDWARE','SOFTWARE','NETWORK','ACCESS_ACCOUNT','EMAIL','PRINTER_PERIPHERAL','SECURITY','OTHER')` | `NOT NULL` | Analytics breakdown |
| `priority` | `ENUM('LOW','MEDIUM','HIGH','CRITICAL')` | `NOT NULL DEFAULT 'MEDIUM'` | Drives SLA `due_at` |
| `status` | `ENUM('OPEN','ASSIGNED','IN_PROGRESS','RESOLVED','CLOSED','REOPENED')` | `NOT NULL DEFAULT 'OPEN'` | Enforced by backend state machine |
| `requester_id` | `BIGINT UNSIGNED` | `NOT NULL FK -> users.id` | Ticket owner (`ON DELETE RESTRICT`) |
| `assigned_to` | `BIGINT UNSIGNED` | `NULL FK -> users.id` | Assigned technician (`ON DELETE RESTRICT`) |
| `asset_id` | `BIGINT UNSIGNED` | `NULL FK -> assets.id` | Optional affected asset (`ON DELETE SET NULL`) |
| `resolution_notes` | `TEXT` | `NULL` | Mandatory before entering `RESOLVED` |
| `reopened_count` | `SMALLINT UNSIGNED` | `NOT NULL DEFAULT 0` | Quality metric |
| `due_at` | `DATETIME` | `NULL` | Computed SLA target from `system_settings` |
| `first_responded_at` | `DATETIME` | `NULL` | Set on first technician response/start |
| `resolved_at` | `DATETIME` | `NULL` | Set when moved to `RESOLVED` |
| `closed_at` | `DATETIME` | `NULL` | Set when moved to `CLOSED` |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |
| `updated_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | UTC |

**Indexes:** `UNIQUE(ticket_number)`, `INDEX idx_tickets_status_priority (status, priority)`, `INDEX idx_tickets_requester (requester_id, status, created_at)`, `INDEX idx_tickets_assignee (assigned_to, status, due_at)`, `INDEX idx_tickets_category_created (category, created_at)`, `INDEX idx_tickets_created (created_at)`, `INDEX idx_tickets_asset (asset_id)`.

### 4.8 `ticket_comments`
Supports both requester-visible replies and internal technician/admin troubleshooting notes.

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK AUTO_INCREMENT` | Internal key |
| `ticket_id` | `BIGINT UNSIGNED` | `NOT NULL FK -> tickets.id` | `ON DELETE CASCADE` |
| `author_id` | `BIGINT UNSIGNED` | `NOT NULL FK -> users.id` | `ON DELETE RESTRICT` |
| `body` | `TEXT` | `NOT NULL` | Plain text / escaped on render (no raw HTML) |
| `is_internal` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | `TRUE` hidden strictly from Employees |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |
| `updated_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | UTC |

**Indexes:** `INDEX idx_tc_ticket_internal (ticket_id, is_internal, created_at)`.

### 4.9 `ticket_attachments`
Metadata pointers to private objects in Amazon S3 (no binary blobs stored in MySQL).

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK AUTO_INCREMENT` | Internal key |
| `ticket_id` | `BIGINT UNSIGNED` | `NOT NULL FK -> tickets.id` | `ON DELETE CASCADE` |
| `uploaded_by` | `BIGINT UNSIGNED` | `NOT NULL FK -> users.id` | `ON DELETE RESTRICT` |
| `s3_bucket` | `VARCHAR(100)` | `NOT NULL` | Private bucket name |
| `s3_key` | `VARCHAR(300)` | `NOT NULL UNIQUE` | Randomized `tickets/{ticketId}/{uuid}.{ext}` |
| `original_name` | `VARCHAR(255)` | `NOT NULL` | Sanitized display filename only |
| `mime_type` | `VARCHAR(120)` | `NOT NULL` | Verified server-side MIME |
| `file_size_bytes` | `BIGINT UNSIGNED` | `NOT NULL` | Verified byte length (≤ 10 MB) |
| `sha256_checksum` | `CHAR(64)` | `NOT NULL` | Integrity verification |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |

**Indexes:** `UNIQUE(s3_key)`, `INDEX idx_ta_ticket (ticket_id, created_at)`.

### 4.10 `ticket_history`
Immutable per-ticket audit trail powering the Ticket Timeline UI.

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK AUTO_INCREMENT` | Internal key |
| `ticket_id` | `BIGINT UNSIGNED` | `NOT NULL FK -> tickets.id` | `ON DELETE RESTRICT` |
| `actor_id` | `BIGINT UNSIGNED` | `NOT NULL FK -> users.id` | `ON DELETE RESTRICT` |
| `action` | `VARCHAR(40)` | `NOT NULL` | `CREATED`, `ASSIGNED`, `REASSIGNED`, `STATUS_CHANGED`, `PRIORITY_CHANGED`, `COMMENT_ADDED`, `ATTACHMENT_ADDED`, `RESOLVED`, `REOPENED`, `CLOSED` |
| `field_name` | `VARCHAR(50)` | `NULL` | Changed column name |
| `old_value` | `VARCHAR(255)` | `NULL` | Previous value |
| `new_value` | `VARCHAR(255)` | `NULL` | New value |
| `note` | `TEXT` | `NULL` | Optional context (e.g., reopen reason) |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |

**Indexes:** `INDEX idx_th_ticket_time (ticket_id, created_at)`.

### 4.11 `incidents`
Infrastructure and multi-user service disruption records.

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK AUTO_INCREMENT` | Internal key |
| `incident_number` | `VARCHAR(30)` | `NOT NULL UNIQUE` | `INC-YYYY-XXXX` |
| `title` | `VARCHAR(160)` | `NOT NULL` | Incident headline |
| `description` | `TEXT` | `NOT NULL` | Scope & observed impact |
| `severity` | `ENUM('LOW','MEDIUM','HIGH','CRITICAL')` | `NOT NULL` | `CRITICAL` triggers SNS alert |
| `status` | `ENUM('OPEN','INVESTIGATING','IDENTIFIED','MONITORING','RESOLVED','CLOSED','REOPENED')` | `NOT NULL DEFAULT 'OPEN'` | State-machine enforced |
| `affected_service` | `VARCHAR(120)` | `NULL` | e.g., `Corp Wi-Fi`, `ERP Server`, `VPN Gateway` |
| `reported_by` | `BIGINT UNSIGNED` | `NOT NULL FK -> users.id` | Creator (`ON DELETE RESTRICT`) |
| `assigned_to` | `BIGINT UNSIGNED` | `NULL FK -> users.id` | Lead technician (`ON DELETE RESTRICT`) |
| `investigation_notes` | `TEXT` | `NULL` | Running triage details |
| `root_cause` | `TEXT` | `NULL` | Identified cause |
| `resolution_details` | `TEXT` | `NULL` | Remediation summary (required for `RESOLVED`) |
| `detected_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |
| `resolved_at` | `DATETIME` | `NULL` | Set on `RESOLVED` |
| `closed_at` | `DATETIME` | `NULL` | Set on `CLOSED` |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |
| `updated_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | UTC |

**Indexes:** `UNIQUE(incident_number)`, `INDEX idx_inc_status_sev (status, severity)`, `INDEX idx_inc_assignee (assigned_to, status)`, `INDEX idx_inc_detected (detected_at)`.

### 4.12 `incident_assets`
Normalized M:N junction linking an incident to all affected IT assets.

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `incident_id` | `BIGINT UNSIGNED` | `PK FK -> incidents.id` | `ON DELETE CASCADE` |
| `asset_id` | `BIGINT UNSIGNED` | `PK FK -> assets.id` | `ON DELETE RESTRICT` |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |

**Indexes:** `PRIMARY KEY (incident_id, asset_id)`, `INDEX idx_ia_asset (asset_id)`.

### 4.13 `incident_history`
Immutable timeline for incident investigation and status progression.

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK AUTO_INCREMENT` | Internal key |
| `incident_id` | `BIGINT UNSIGNED` | `NOT NULL FK -> incidents.id` | `ON DELETE RESTRICT` |
| `actor_id` | `BIGINT UNSIGNED` | `NOT NULL FK -> users.id` | `ON DELETE RESTRICT` |
| `action` | `VARCHAR(40)` | `NOT NULL` | `CREATED`, `STATUS_CHANGED`, `SEVERITY_CHANGED`, `ASSIGNED`, `NOTE_ADDED`, `ASSET_LINKED`, `ASSET_UNLINKED`, `RESOLVED`, `REOPENED`, `CLOSED` |
| `field_name` | `VARCHAR(50)` | `NULL` | Changed field |
| `old_value` | `VARCHAR(255)` | `NULL` | Previous value |
| `new_value` | `VARCHAR(255)` | `NULL` | New value |
| `note` | `TEXT` | `NULL` | Investigation note or reason |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |

**Indexes:** `INDEX idx_ih_incident_time (incident_id, created_at)`.

### 4.14 `notifications`
Persistent in-app notification inbox per user (SNS supplements email delivery).

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK AUTO_INCREMENT` | Internal key |
| `user_id` | `BIGINT UNSIGNED` | `NOT NULL FK -> users.id` | Recipient (`ON DELETE CASCADE`) |
| `type` | `VARCHAR(50)` | `NOT NULL` | `TICKET_CREATED`, `TICKET_ASSIGNED`, `TICKET_STATUS`, `TICKET_RESOLVED`, `TICKET_COMMENT`, `CRITICAL_INCIDENT`, `INCIDENT_ASSIGNED` |
| `title` | `VARCHAR(160)` | `NOT NULL` | Short headline |
| `message` | `VARCHAR(500)` | `NOT NULL` | Body summary |
| `entity_type` | `VARCHAR(30)` | `NULL` | `TICKET`, `INCIDENT`, `ASSET` |
| `entity_id` | `BIGINT UNSIGNED` | `NULL` | Target entity PK for deep-linking |
| `is_read` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Unread badge counter |
| `read_at` | `DATETIME` | `NULL` | When marked read |
| `sns_message_id` | `VARCHAR(120)` | `NULL` | Recorded if also published to SNS |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |

**Indexes:** `INDEX idx_notif_user_unread (user_id, is_read, created_at)`.

### 4.15 `activity_logs`
Global immutable security, administrative, and operational audit stream.

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK AUTO_INCREMENT` | Internal key |
| `actor_id` | `BIGINT UNSIGNED` | `NULL FK -> users.id` | Nullable for system events (`ON DELETE SET NULL`) |
| `actor_role` | `VARCHAR(20)` | `NULL` | Snapshot role at event time |
| `action` | `VARCHAR(60)` | `NOT NULL` | e.g., `USER_CREATED`, `USER_DEACTIVATED`, `ASSET_ASSIGNED`, `SETTINGS_UPDATED`, `LOGIN_FAILED` |
| `entity_type` | `VARCHAR(30)` | `NOT NULL` | `USER`, `TICKET`, `ASSET`, `INCIDENT`, `SETTING`, `AUTH` |
| `entity_id` | `BIGINT UNSIGNED` | `NULL` | Entity PK |
| `description` | `VARCHAR(500)` | `NOT NULL` | Human-readable audit line |
| `metadata_json` | `JSON` | `NULL` | Non-sensitive structured context (never passwords/tokens!) |
| `ip_address` | `VARCHAR(45)` | `NULL` | Client IP |
| `user_agent` | `VARCHAR(255)` | `NULL` | Client agent truncated |
| `created_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | UTC |

**Indexes:** `INDEX idx_al_created (created_at)`, `INDEX idx_al_actor (actor_id, created_at)`, `INDEX idx_al_entity (entity_type, entity_id)`, `INDEX idx_al_action (action)`.

### 4.16 `system_settings`
Admin-managed key-value runtime configuration.

| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `setting_key` | `VARCHAR(80)` | `PK` | e.g., `sla_hours_critical` |
| `setting_value` | `TEXT` | `NOT NULL` | Serialized value validated by `value_type` |
| `value_type` | `ENUM('STRING','NUMBER','BOOLEAN','JSON')` | `NOT NULL` | Ensures safe parsing |
| `description` | `VARCHAR(255)` | `NOT NULL` | Shown in Admin Settings UI |
| `updated_by` | `BIGINT UNSIGNED` | `NULL FK -> users.id` | `ON DELETE SET NULL` |
| `updated_at` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | UTC |

Default seeded keys:
- `sla_hours_critical` (`4`), `sla_hours_high` (`12`), `sla_hours_medium` (`48`), `sla_hours_low` (`96`)
- `ticket_reopen_window_days` (`7`)
- `allow_technician_self_assign` (`true`)
- `max_attachment_size_mb` (`10`)
- `max_attachments_per_ticket` (`10`)
- `sns_notifications_enabled` (`false` in local dev, `true` on AWS)
- `organization_name` (`Enterprise IT Service Desk`)

*(Note: A lightweight `schema_migrations` table will be created automatically by the Phase 2 migration runner.)*

---

## 5. Key Transactional & Indexing Patterns

### Race-Free Business ID Generation (Inside Transaction)
```sql
-- 1. Ensure the yearly counter row exists (safe no-op if already present)
INSERT IGNORE INTO id_sequences (entity_type, year_num, current_value)
VALUES (?, ?, 0);

-- 2. Lock the row exclusively for this transaction and read current value
SELECT current_value
FROM id_sequences
WHERE entity_type = ? AND year_num = ?
FOR UPDATE;

-- 3. Increment atomically before commit
UPDATE id_sequences
SET current_value = current_value + 1
WHERE entity_type = ? AND year_num = ?;
```
Formatted in application code as `${entityType}-${year}-${String(nextVal).padStart(4, '0')}` (e.g., `TKT-2027-0001`), where `nextVal = current_value + 1`. This avoids any `LAST_INSERT_ID()` ambiguity on the very first row of a new year.

### Dashboard Analytics Queries (100% Live SQL)
- **Ticket KPI Counts:** Single `SELECT COUNT(*) AS total, SUM(status='OPEN') ... FROM tickets` (uses `idx_tickets_status_priority`).
- **30-Day Ticket Trend:** `SELECT DATE(created_at) AS day, COUNT(*) ... FROM tickets WHERE created_at >= ? GROUP BY DATE(created_at)` (uses `idx_tickets_created`).
- **Category Distribution:** `SELECT category, COUNT(*) FROM tickets GROUP BY category` (uses `idx_tickets_category_created`).
- **Technician Workload:** `LEFT JOIN tickets t ON t.assigned_to = u.id AND t.status IN ('ASSIGNED','IN_PROGRESS','REOPENED') WHERE u.role_id = 2 AND u.is_active = TRUE GROUP BY u.id`.
- **Asset Availability:** `SELECT status, COUNT(*) FROM assets GROUP BY status`.

---

## 6. Seeding & Backup Strategy

- **Migrations:** Sequential versioned SQL files under `backend/src/database/migrations/` executed idempotently.
- **Seeds:** Seed `roles` and default `system_settings` automatically. Provision the **initial Admin account** via a one-time CLI script reading `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` from environment variables (never hardcoded!). Optional demo data seed script (`--demo`) may populate realistic test tickets/assets in **local dev only**, never run automatically in production.
- **Backups (AWS RDS):** Automated daily backups (7-day retention in student setup), manual snapshot prior to major migrations, deletion protection enabled for final demo.
