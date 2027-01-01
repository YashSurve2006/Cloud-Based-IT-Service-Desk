# REST API Specification

## 1. General Conventions

- **Base URL:** `/api/v1` (local dev via Vite proxy to `http://localhost:5000/api/v1`; production same-origin via Nginx).
- **Content Type:** `application/json` (except file uploads: `multipart/form-data`).
- **Authentication:** `Authorization: Bearer <accessToken>` header (15-minute JWT). Refresh token travels strictly in an `HttpOnly`, `Secure` (prod), `SameSite=Lax` cookie scoped to `/api/v1/auth`.
- **Date/Time Format:** ISO-8601 UTC strings (e.g., `2027-01-15T09:30:00.000Z`).
- **Pagination Query Params:** `?page=1&limit=20&sortBy=created_at&sortDir=desc&search=...`
  - `limit` clamped server-side to `[1, 100]` (default `20`).
  - `sortBy` validated against a strict per-endpoint allowlist (never interpolated directly into SQL).
- **ID Handling:** Routes accept numeric `id` (e.g., `/tickets/42`). Responses include both `id` and human-readable code (`ticketNumber`, `incidentNumber`, `assetTag`).

### Standard Success Envelope
```json
{
  "success": true,
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "totalItems": 142,
    "totalPages": 8
  }
}
```
*(Omits `meta` for non-paginated responses.)*

### Standard Error Envelope
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [{ "field": "priority", "message": "Invalid enum value" }],
    "requestId": "9f4c2f3b-..."
  }
}
```

### Canonical Error Codes & HTTP Statuses
| HTTP | Code | Meaning |
| :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` / `BAD_REQUEST` | Invalid payload, query, param, or file type |
| `401` | `UNAUTHENTICATED` / `TOKEN_EXPIRED` / `INVALID_CREDENTIALS` | Missing, expired, or invalid credentials/token |
| `403` | `FORBIDDEN` / `PASSWORD_CHANGE_REQUIRED` | Authenticated but lacking role/ownership permission |
| `404` | `NOT_FOUND` | Resource does not exist (or hidden for anti-IDOR where configured) |
| `409` | `CONFLICT` / `INVALID_STATE_TRANSITION` | Duplicate email/serial, asset already assigned, illegal workflow transition |
| `413` | `PAYLOAD_TOO_LARGE` | File exceeds max attachment size (10 MB) |
| `429` | `RATE_LIMITED` | Too many requests |
| `500` | `INTERNAL_ERROR` | Unexpected server error (sanitized, no stack trace) |
| `503` | `SERVICE_UNAVAILABLE` | DB/dependency readiness failure |

### Rate Limiting Tiers
- `POST /api/v1/auth/login`: **10 requests / 15 min per IP**
- `POST /api/v1/auth/refresh`: **30 requests / 15 min per IP**
- File uploads (`POST .../attachments`): **20 requests / 15 min per user**
- General `/api/v1/*`: **200 requests / min per IP/user**

---

## 2. Health Module (`/health`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Liveness probe returning `{ status: "ok", uptimeSeconds }` |
| `GET` | `/health/ready` | Public | Readiness probe verifying MySQL pool (`SELECT 1`); returns `503` if unavailable |

---

## 3. Authentication Module (`/auth`)

| Method | Path | Auth | Request / Key Rules | Success Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Public | `{ email, password }` (Zod validated) | `200` `{ accessToken, user }` + `Set-Cookie: rt` |
| `POST` | `/auth/refresh` | Cookie `rt` | Rotates opaque refresh token in DB transaction; detects reuse | `200` `{ accessToken, user }` + new cookie `rt` |
| `POST` | `/auth/logout` | Authenticated / Cookie `rt` | Revokes current `refresh_tokens` row, clears cookie | `200` `{ loggedOut: true }` |
| `POST` | `/auth/logout-all` | Authenticated | Revokes all active sessions for `req.user.id` | `200` `{ revokedCount }` |
| `GET` | `/auth/me` | Authenticated | Returns active user profile + role | `200` `{ user }` |
| `PATCH` | `/auth/me` | Authenticated | Self-editable non-privileged fields only: `{ fullName?, phone?, location? }` | `200` `{ user }` |
| `POST` | `/auth/change-password` | Authenticated | `{ currentPassword, newPassword }` (min 12 chars, complexity rules); clears `must_change_password` & revokes other sessions | `200` `{ changed: true }` |

*Note: When `user.mustChangePassword === true`, the API allows only `/auth/me`, `/auth/change-password`, `/auth/logout`, and `/auth/refresh`, returning `403 PASSWORD_CHANGE_REQUIRED` on all other routes.*

---

## 4. Users & Technicians Module (`/users`)

| Method | Path | Roles | Description & Key Rules |
| :--- | :--- | :--- | :--- |
| `GET` | `/users` | `ADMIN` | Paginated user list. Filters: `role`, `isActive`, `department`, `search`. Never returns `password_hash`. |
| `GET` | `/users/technicians` | `ADMIN`, `TECHNICIAN` | Active technicians list (`id`, `fullName`, `employeeCode`, `department`, open workload count) for assignment dropdowns. |
| `GET` | `/users/:id` | `ADMIN` | Full user detail (no `password_hash`) + assigned assets summary & ticket stats. |
| `POST` | `/users` | `ADMIN` | Create user (`fullName`, `email`, `employeeCode`, `roleCode`, `department?`, `jobTitle?`, `phone?`, `location?`, `temporaryPassword`). Sets `must_change_password = true`. Logs `USER_CREATED`. |
| `PATCH` | `/users/:id` | `ADMIN` | Update profile/department/role. Prevents demoting the last active `ADMIN`. |
| `PATCH` | `/users/:id/status` | `ADMIN` | `{ isActive: boolean }`. Prevents self-deactivation and last-Admin deactivation. Revokes all active refresh tokens when set to `false`. |
| `POST` | `/users/:id/reset-password` | `ADMIN` | Sets new temporary password, forces `must_change_password = true`, revokes active refresh tokens. Audited. |
| `GET` | `/users/:id/tickets` | `ADMIN` (or own `id`) | Paginated ticket history where user is requester or assignee. |

---

## 5. Dashboard & Analytics Module (`/dashboard`)

All values are computed dynamically via parameterized SQL aggregations.

| Method | Path | Roles | Returned Live Metrics |
| :--- | :--- | :--- | :--- |
| `GET` | `/dashboard/admin` | `ADMIN` | KPIs (`totalTickets`, `openTickets`, `assignedTickets`, `inProgressTickets`, `resolvedTickets`, `closedTickets`, `reopenedTickets`, `overdueTickets`, `criticalIncidents`, `totalAssets`, `availableAssets`, `assignedAssets`, `maintenanceAssets`), `?days=30` ticket trend series, category distribution, priority distribution, technician workload array, recent `activity_logs` feed. |
| `GET` | `/dashboard/technician` | `TECHNICIAN` | My assigned ticket counts by status, overdue count, resolved this week/month, active assigned incidents, unassigned queue count (if self-assign enabled), recent updates on assigned tickets. |
| `GET` | `/dashboard/employee` | `EMPLOYEE` | Own ticket counts by status, count of assigned assets, recent own tickets, recent notifications. |

---

## 6. Tickets Module (`/tickets`)

### Core Ticket Endpoints
| Method | Path | Roles & Scoping | Description / Validation |
| :--- | :--- | :--- | :--- |
| `GET` | `/tickets` | `ADMIN`: all; `TECHNICIAN`: assigned (`?scope=queue` for unassigned `OPEN` if enabled); `EMPLOYEE`: own only | Filters: `status`, `priority`, `category`, `assignedTo`, `requesterId` (Admin), `overdue`, `fromDate`, `toDate`, `search`. |
| `POST` | `/tickets` | `EMPLOYEE`, `ADMIN` | `{ title, description, category, priority, assetId?, requesterId? (Admin only) }`. Validates linked `assetId` belongs to requester (for Employee). Computes `due_at` SLA, generates `TKT-YYYY-XXXX`, writes `ticket_history` + `notifications` + optional SNS. Returns `201`. |
| `GET` | `/tickets/:id` | `ADMIN`, assigned `TECHNICIAN`, owning `EMPLOYEE` | Ticket detail + linked asset summary + requester/assignee info + comment count + attachment count. |
| `PATCH` | `/tickets/:id` | `ADMIN` (full safe fields); `TECHNICIAN` (priority on assigned if permitted); `EMPLOYEE` (edit title/description only while `OPEN`) | Validates field permissions & records changes in `ticket_history`. |
| `POST` | `/tickets/:id/assign` | `ADMIN` (or `TECHNICIAN` self-assigning `OPEN` if setting ON) | `{ assigneeId, note? }`. Verifies target user is active `TECHNICIAN`/`ADMIN`. Transitions `OPEN`/`REOPENED` → `ASSIGNED` (or logs `REASSIGNED`). Notifies technician & requester + SNS. |
| `POST` | `/tickets/:id/status` | Role + State-Machine Scoped | `{ status, resolutionNotes?, reason? }`. Enforces valid transition map; requires `resolutionNotes` for `RESOLVED` and `reason` for `REOPENED`. Sets `first_responded_at` / `resolved_at` / `closed_at`. Updates `ticket_history`, notifies stakeholders + SNS. |
| `GET` | `/tickets/:id/history` | `ADMIN`, assigned `TECHNICIAN`, owning `EMPLOYEE` | Chronological immutable `ticket_history` timeline. |

### Comments & Troubleshooting Notes
| Method | Path | Roles & Scoping | Description / Security Rule |
| :--- | :--- | :--- | :--- |
| `GET` | `/tickets/:id/comments` | `ADMIN`, assigned `TECHNICIAN`, owning `EMPLOYEE` | SQL strictly adds `AND is_internal = FALSE` when requester is `EMPLOYEE`. |
| `POST` | `/tickets/:id/comments` | `ADMIN`, assigned `TECHNICIAN`, owning `EMPLOYEE` | `{ body, isInternal? }`. Forces `isInternal = false` (or `403`) if Employee attempts `isInternal: true`. Writes `ticket_history` + notifies counterpart (skipping requester notification for internal notes!). |

### Ticket Attachments (Private Local Storage or Amazon S3 — Phase 6)
| Method | Path | Roles & Scoping | Description / Security Rule |
| :--- | :--- | :--- | :--- |
| `GET` | `/tickets/:id/attachments` | `ADMIN`, assigned `TECHNICIAN`, owning `EMPLOYEE` | Lists metadata (`id`, `ticketId`, `storageProvider`, `originalName`, `mimeType`, `fileSizeBytes`, `sha256Checksum`, `uploadedBy`, `createdAt`). Never exposes raw disk paths or S3 bucket keys to client. |
| `POST` | `/tickets/:id/attachments` | `ADMIN`, assigned `TECHNICIAN`, owning `EMPLOYEE` | `multipart/form-data` field `file` (1 file/req, rate-limited `20 / 15 min`, max `MAX_ATTACHMENT_SIZE_MB` default `10 MB` + DB count cap). Strictly allows **PDF, PNG, JPG/JPEG, TXT**; verifies extension, MIME, and magic bytes + streaming SHA-256 checksum; stores under random `tickets/{ticketId}/{uuid}.{ext}` key; cleans up temp/orphan object on DB failure. Returns `201`. |
| `GET` | `/tickets/:id/attachments/:attachmentId/download` | `ADMIN`, assigned `TECHNICIAN`, owning `EMPLOYEE` | Verifies attachment belongs to `:id` and user has ticket access. When `storageProvider === 'local'`, streams privately with `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`. When `storageProvider === 's3'`, returns JSON `{ mode: "presigned_url", downloadUrl, expiresInSeconds: 300, originalName }`. |
| `DELETE` | `/tickets/:id/attachments/:attachmentId` | `ADMIN`, or uploader while ticket not `CLOSED` | Deletes DB metadata row transactionally (logs `ATTACHMENT_DELETED`), then removes stored object from local disk or private S3. |

---

## 7. IT Assets Module (`/assets`)

| Method | Path | Roles & Scoping | Description / Validation |
| :--- | :--- | :--- | :--- |
| `GET` | `/assets` | `ADMIN` (all), `TECHNICIAN` (read-only directory/linked assets) | Filters: `category`, `status`, `location`, `warrantyExpiringDays`, `search`. Joins active `asset_assignments` for current holder. |
| `GET` | `/assets/my` | `EMPLOYEE`, `TECHNICIAN`, `ADMIN` | Assets currently assigned to `req.user.id` (`returned_at IS NULL`), optional `?includeHistory=true`. |
| `GET` | `/assets/:id` | `ADMIN`, `TECHNICIAN` (read-only), assigned `EMPLOYEE` | Full asset record, current active holder, past assignment count, linked tickets/incidents count. |
| `POST` | `/assets` | `ADMIN` | Generates `AST-YYYY-XXXX`. Fields: `assetName`, `category`, `brand`, `model`, `serialNumber`, `purchaseDate?`, `warrantyExpiry?`, `location?`, `specifications?`, `notes?`. Returns `201`. |
| `PATCH` | `/assets/:id` | `ADMIN` | Update metadata or status (`IN_MAINTENANCE`, `RETIRED`, `LOST`). Blocks setting `RETIRED`/`AVAILABLE` directly if active assignment exists (must return first). |
| `POST` | `/assets/:id/assign` | `ADMIN` | `{ userId, conditionOut?, notes? }`. Transaction checks asset is `AVAILABLE` and user is active, inserts `asset_assignments` (`UNIQUE active_asset_id` backs race safety), updates `assets.status = 'ASSIGNED'`, writes `activity_logs`. |
| `POST` | `/assets/:id/return` | `ADMIN` | `{ conditionIn?, nextStatus?: 'AVAILABLE' | 'IN_MAINTENANCE' | 'RETIRED', notes? }`. Transaction closes active assignment (`returned_at = NOW()`), updates `assets.status`, writes `activity_logs`. |
| `GET` | `/assets/:id/assignments` | `ADMIN` | Complete historical assignment chain for this asset. |

---

## 8. Incidents Module (`/incidents`)

*(Strictly restricted from `EMPLOYEE` role — returns `403 FORBIDDEN`.)*

| Method | Path | Roles & Scoping | Description / Validation |
| :--- | :--- | :--- | :--- |
| `GET` | `/incidents` | `ADMIN` (all), `TECHNICIAN` (assigned) | Filters: `severity`, `status`, `assignedTo`, `fromDate`, `toDate`, `search`. |
| `POST` | `/incidents` | `ADMIN` | `{ title, description, severity, affectedService?, assignedTo?, affectedAssetIds?: number[], detectedAt? }`. Generates `INC-YYYY-XXXX`, links `incident_assets`, writes `incident_history`. If `severity === 'CRITICAL'`, notifies all active Admins + publishes SNS `infra-critical-alerts`. Returns `201`. |
| `GET` | `/incidents/:id` | `ADMIN`, assigned `TECHNICIAN` | Incident detail + linked assets + assignee info. |
| `PATCH` | `/incidents/:id` | `ADMIN` (all safe fields), assigned `TECHNICIAN` (notes/root cause/resolution) | Updates `investigationNotes`, `rootCause`, `resolutionDetails`, `affectedService`, `severity` (Admin). Audited in `incident_history`. |
| `POST` | `/incidents/:id/assign` | `ADMIN` | `{ assigneeId, note? }`. Assigns/reassigns lead technician + notifies. |
| `POST` | `/incidents/:id/status` | `ADMIN`, assigned `TECHNICIAN` (cannot `CLOSE` — Admin only) | Enforces incident state machine; requires `resolutionDetails` when moving to `RESOLVED`. |
| `PUT` | `/incidents/:id/assets` | `ADMIN` | `{ assetIds: number[] }`. Replaces M:N `incident_assets` inside transaction and logs `ASSET_LINKED`/`ASSET_UNLINKED`. |
| `POST` | `/incidents/:id/notes` | `ADMIN`, assigned `TECHNICIAN` | `{ note }`. Appends investigation timeline entry to `incident_history`. |
| `GET` | `/incidents/:id/history` | `ADMIN`, assigned `TECHNICIAN` | Chronological immutable `incident_history` timeline. |

---

## 9. Notifications Module (`/notifications` — Phase 6)

| Method | Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/notifications` | All authenticated | Paginated notifications strictly where `user_id = req.user.id`. Filters: `isRead=true\|false`. Includes `unreadCount` in `meta` and `snsDelivered` boolean (true only when SNS returned a real `MessageId`). Triggers throttled SLA approaching/overdue alert sync for Admin/Technician. |
| `GET` | `/notifications/unread-count` | All authenticated | Lightweight unread count endpoint (`{ unreadCount }`) polled by the frontend header bell every ~30s while the tab is visible. |
| `PATCH` | `/notifications/:id/read` | Owner only | Marks single owned notification read (`is_read = true`, `read_at = UTC_TIMESTAMP()`); returns `404` for nonexistent or other users' IDs (anti-IDOR). |
| `PATCH` | `/notifications/read-all` | All authenticated | Marks all unread notifications for `req.user.id` as read; returns `{ updatedCount, unreadCount: 0 }`. |
| `DELETE` | `/notifications/:id` | Owner only | Deletes single owned notification; returns `404` for nonexistent or other users' IDs. |

---

## 10. Activity Logs Module (`/activity-logs`)

| Method | Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/activity-logs` | `ADMIN` | Paginated global immutable audit feed. Filters: `actorId`, `action`, `entityType`, `entityId`, `fromDate`, `toDate`, `search`. |

---

## 11. System Settings Module (`/settings`)

| Method | Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/settings` | `ADMIN` | Lists all configurable `system_settings` entries parsed by `value_type`. |
| `PATCH` | `/settings` | `ADMIN` | `{ settings: [{ key, value }] }`. Strictly validates each key's type and allowed range (e.g., SLA hours `1..720`, max upload MB `1..25`). Audited in `activity_logs`. |

---

## 12. API Versioning & Change Policy

Breaking payload changes require a new route prefix (`/api/v2`). Non-breaking optional fields may be added to `/api/v1` responses and documented in this specification.
