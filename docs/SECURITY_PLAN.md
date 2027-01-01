# Security Plan

## 1. Security Philosophy

Security is embedded across every layer (**defense in depth**): identity, authorization, validation, database access, file storage, HTTP transport, secrets, AWS IAM, and observability. Frontend checks only guide UX; the backend and AWS boundaries are the authoritative enforcement points.

---

## 2. Threat Model Summary (STRIDE)

| Threat Category | Concrete Risk in ITSM | Primary Mitigation |
| :--- | :--- | :--- |
| **Spoofing** | Stolen JWT or brute-forced employee/admin login | Short-lived in-memory JWT (15m), HttpOnly rotated refresh cookie, `bcrypt` cost 12, login rate limiting, `LOGIN_FAILED` audit log |
| **Tampering** | Employee manipulates ticket `status`, `assigned_to`, `isInternal`, or SQL query | Zod schema stripping unknown fields, state machine transition checks, parameterized `mysql2` queries only |
| **Repudiation** | Disputed ticket closure, role change, or asset reassignment | Immutable `ticket_history`, `incident_history`, and global `activity_logs` written inside same DB transaction |
| **Information Disclosure** | IDOR on other employees' tickets/attachments, internal notes leaking to employees, DB/keys exposed | Strict server-side ownership checks, SQL `is_internal = FALSE` filter for Employees, private RDS, private S3 + presigned GET, sanitized errors |
| **Denial of Service** | Upload flooding, huge JSON payloads, login spam, unbounded SQL pagination | `express-rate-limit`, `express.json({ limit: '100kb' })`, Multer `10 MB` file cap, pagination `limit <= 100`, CloudWatch alarms |
| **Elevation of Privilege** | Employee calls Admin routes or Technician alters settings/users; compromised EC2 abuses AWS | Backend `authorize(...)` middleware on every route, fresh DB role lookup, IMDSv2 + least-privilege EC2 IAM role |

---

## 3. Authentication & Password Security

- **Password Hashing:** `bcrypt` with cost factor **12** (never MD5, SHA-1, plain SHA-256, or plaintext).
- **Password Policy (Zod):** Minimum `12` characters with uppercase, lowercase, number, and symbol; max `128` characters (avoids bcrypt DoS/truncation pitfalls).
- **Forced First-Login Change:** Admin-created accounts and resets set `must_change_password = true`, blocking business endpoints (`403 PASSWORD_CHANGE_REQUIRED`) until password is updated.
- **No Open Self-Registration:** Internal enterprise accounts are provisioned solely by `ADMIN`.
- **Generic Login Error Messages:** Always return `"Invalid email or password."` for wrong password, unknown email, or inactive account to prevent user enumeration.
- **Token Architecture:**
  - **Access Token (JWT):** 15-minute expiry, HS256 with strong 256-bit secret (`JWT_ACCESS_SECRET`), kept in **React memory only** (never `localStorage` or `sessionStorage`).
  - **Refresh Token:** Opaque 256-bit `crypto.randomBytes(32)` token stored **SHA-256 hashed** in `refresh_tokens`, sent as `HttpOnly`, `SameSite=Lax`, `Secure` (prod), path `/api/v1/auth` cookie.
  - **Rotation & Reuse Detection:** Every `/auth/refresh` rotates the token and records `replaced_by_hash`. Presenting an already-rotated token revokes the entire user session family (compromise containment).
  - **Immediate Deactivation Cutoff:** `authenticate` middleware verifies `users.is_active = TRUE` on every request, and deactivation revokes all `refresh_tokens`.

---

## 4. Authorization, RBAC & IDOR Prevention

- **Default Deny:** Every `/api/v1/*` route (except `/health*`, `/auth/login`, `/auth/refresh`) requires `authenticate`.
- **Explicit Role Guards:** Every non-public route explicitly chains `authorize(...)` with allowed role codes.
- **Ownership Checks (Anti-IDOR):**
  - Employees accessing `/tickets/:id`, comments, history, or attachments must satisfy `ticket.requester_id === req.user.id`.
  - Technicians accessing `/tickets/:id` or `/incidents/:id` must satisfy `assigned_to === req.user.id` (except read-only `OPEN` queue listing when enabled).
  - Attachment download checks **both** ticket access **and** `attachment.ticket_id === Number(req.params.id)` (prevents cross-ticket attachment IDOR!).
  - Notifications mark-read checks `notification.user_id === req.user.id`.
- **Self-Lockout Guardrails:** Admins cannot deactivate themselves, demote themselves, or deactivate the last active `ADMIN`.
- **Internal Note Isolation:** `is_internal = true` comments are filtered out **in the SQL `WHERE` clause** for Employees and rejected on write.

---

## 5. Application & Web Security Defenses (OWASP Top 10)

| Vulnerability | Defense Strategy |
| :--- | :--- |
| **SQL Injection** | `mysql2/promise` parameterized placeholders (`?`) exclusively; zero string interpolation; dynamic `ORDER BY` checked against strict allowlists |
| **Cross-Site Scripting (XSS)** | React escapes rendered text by default; **ban `dangerouslySetInnerHTML`**; disallow `.svg`/`.html`/`.js` uploads; serve downloads with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`; Helmet CSP headers |
| **CSRF** | Access token passed via `Authorization` header (immune to ambient cookie CSRF); `/auth/refresh` & `/auth/logout` cookie uses `SameSite=Lax` + Origin header verification in production |
| **Mass Assignment** | Zod schemas explicitly whitelist allowed fields; unknown keys rejected or stripped before reaching services |
| **Path Traversal / Unsafe Files** | Never construct filesystem or S3 paths from `originalname`; store randomized `tickets/{ticketId}/{uuid}.{ext}` |
| **Clickjacking / MIME Sniffing** | Helmet + Nginx headers: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security` (over HTTPS) |
| **CORS Misconfiguration** | Explicit single-origin allowlist from `CORS_ORIGIN` env var with `credentials: true`; never `origin: '*'` |
| **Information Leakage** | Production `errorHandler` hides stack traces, SQL errors, table names, and AWS internal errors; `/health/ready` returns status only |
| **Dependency Risks** | Lockfiles (`package-lock.json`) committed; run `npm audit` periodically before Phase 9 |

---

## 6. Secure File Upload & Storage Pipeline (Implemented — Phase 6)

```text
Client Upload (multipart/form-data, single field "file")
  │
  ▼
1. Auth + RBAC + Ticket Ownership Check
2. Rate Limit (20 uploads / 15 min) + Ticket Attachment Count Cap (settings)
3. Multer Disk Staging (backend/storage/uploads/.tmp, max MAX_ATTACHMENT_SIZE_MB default 10 MB, 1 file/req)
4. Extension + Declared MIME Allowlist
   ALLOWED (Phase 6): .pdf, .png, .jpg, .jpeg, .txt
   BLOCKED: .html, .htm, .svg, .js, .exe, .dll, .bat, .sh, .ps1, .php, .zip, office macros
5. Magic-Byte Signature Check (verifies %PDF, PNG header, JPEG FF D8 FF; rejects NUL bytes in .txt)
6. Sanitize Display Filename (strip paths, control chars, CRLF, cap 200 chars)
7. Streaming SHA-256 Checksum
8. Generate Randomized Storage Key: tickets/{ticketId}/{crypto.randomUUID()}.{ext}
9. Storage Provider (selected via FILE_STORAGE_PROVIDER):
   - local: Private filesystem (backend/storage/uploads, gitignored, never publicly served, path-traversal guard)
   - s3: Private S3 Bucket via AWS SDK v3 & IAM Role (ServerSideEncryption: AES256)
10. Persist Metadata Row in MySQL (deletes temp file & orphaned stored object if DB insert fails!)
```

**Download Pipeline:** Re-verifies ticket access + attachment ownership (`attachment.ticket_id === :id`) →
- `local`: streams file with `Content-Disposition: attachment; filename="<sanitized>"`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`.
- `s3`: generates **5-minute presigned `GetObject` URL** with `ResponseContentDisposition: attachment`.

**SNS Notification Safety:** `sns.service.js` is disabled by default (`AWS_SNS_ENABLED=false`), requires the Admin System Setting `sns_notifications_enabled = true`, only publishes email-worthy events, suppresses duplicate retries within a 5-minute in-memory window, logs only safe error names/codes (no secrets, credentials, or user PII), and sets `sns_message_id` only when AWS returns a real `MessageId`.

---

## 7. Secret Management Strategy

- **Local Development:** `.env` files (gitignored); `.env.example` committed with **placeholders only**.
- **Backend Startup Fail-Fast:** `src/config/env.js` validates all required secrets via Zod on boot (e.g., rejects missing/weak `JWT_ACCESS_SECRET` < 32 chars).
- **Frontend Safety:** `VITE_*` variables are publicly bundled into JS by Vite — **strictly zero secrets, DB passwords, JWT secrets, or AWS keys** may ever use the `VITE_` prefix.
- **EC2 Production:** Environment file owned by `root:appuser` with permissions `0640` (or `root:root` `0600` read by systemd `EnvironmentFile`); AWS access handled exclusively via **EC2 IAM Instance Profile** with **IMDSv2 required**.
- **Pre-Commit Discipline:** Never commit `.env`, `*.pem`, `*.tfstate*`, `*.tfvars`, DB dumps, or screenshots showing keys/passwords in CA-II reports (redact before sharing!).

---

## 8. AWS Cloud Security Checklist

- [ ] Root AWS account locked with MFA; no root access keys created.
- [ ] Separate IAM identity with MFA used for Terraform/CLI work.
- [ ] EC2 uses **IAM Instance Profile** (least-privilege S3 prefix, SNS ARNs, CloudWatch group only).
- [ ] EC2 **IMDSv2 required** (`http_tokens = "required"`).
- [ ] SSH port `22` restricted to `<ADMIN_PUBLIC_IP>/32` (never `0.0.0.0/0`).
- [ ] RDS MySQL `publicly_accessible = false`, inside private subnets only.
- [ ] RDS `sg-rds` allows TCP `3306` **only** from `sg-app`.
- [ ] RDS storage encryption at rest enabled + automated backups enabled + TLS connection (`DB_SSL=true`).
- [ ] S3 Block Public Access (all 4 switches ON), ACLs disabled, SSE-S3 encryption, deny HTTP (`aws:SecureTransport=false`).
- [ ] HTTPS enforced via Nginx + Let's Encrypt certificate on production domain.
- [ ] CloudWatch Logs retention set + alarms wired to SNS.
- [ ] AWS Budget alert configured to prevent unexpected charges.

---

## 9. Audit Logging & Redaction

Events written to `activity_logs` (immutable via app code — no `UPDATE`/`DELETE` endpoints exposed):
- Auth: `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGOUT`, `PASSWORD_CHANGED`, `PASSWORD_RESET`, `TOKEN_REUSE_DETECTED`
- Users: `USER_CREATED`, `USER_UPDATED`, `USER_ROLE_CHANGED`, `USER_DEACTIVATED`, `USER_ACTIVATED`
- Tickets: `TICKET_CREATED`, `TICKET_ASSIGNED`, `TICKET_STATUS_CHANGED`, `TICKET_PRIORITY_CHANGED`, `ATTACHMENT_UPLOADED`, `ATTACHMENT_DELETED`
- Assets: `ASSET_CREATED`, `ASSET_UPDATED`, `ASSET_ASSIGNED`, `ASSET_RETURNED`
- Incidents: `INCIDENT_CREATED`, `INCIDENT_UPDATED`, `INCIDENT_ASSIGNED`, `INCIDENT_STATUS_CHANGED`, `INCIDENT_ASSETS_UPDATED`
- Settings: `SETTINGS_UPDATED`

**Strict Redaction Policy:** Never record passwords, password hashes, JWTs, refresh tokens, cookies, presigned URLs, or full uploaded file contents in `activity_logs` or Winston logs.

---

## 10. Phase 9 Security Verification Plan

Before CA-II submission, verify and capture sanitized evidence for:
1. Unauthenticated access returns `401` across all protected routes.
2. Employee calling Admin/Technician routes or another employee's ticket/attachment returns `403`/`404`.
3. Employee never receives `is_internal = true` comments in JSON responses.
4. Deactivated user cannot refresh tokens or access API with existing JWT.
5. Invalid file types (`.html`, `.svg`, spoofed `.exe` renamed `.png`) are rejected.
6. SQL injection payloads in search/filter/sort params are neutralized cleanly.
7. `npm audit` reviewed; zero hardcoded secrets in `git log`.
8. RDS `PubliclyAccessible = false` and S3 public access blocked verified via AWS CLI.
