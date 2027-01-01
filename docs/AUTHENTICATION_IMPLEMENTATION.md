# Authentication & RBAC Implementation

## 1. Overview

Phase 2 implements the complete production-oriented authentication, session lifecycle, password management, and Role-Based Access Control (RBAC) design specified in Phase 1 (`SYSTEM_ARCHITECTURE.md`, `API_SPECIFICATION.md`, `SECURITY_PLAN.md`).

---

## 2. Token & Session Design

| Artifact | Storage (Client) | Storage (Server / DB) | Lifetime | Security Controls |
| :--- | :--- | :--- | :--- | :--- |
| **Access Token (JWT HS256)** | React module memory (`axiosClient.js`) — **never** `localStorage` or `sessionStorage` | Stateless verification (`JWT_ACCESS_SECRET`, issuer/audience pinned) | `15m` | Short TTL limits exposure; fresh DB active/role check on every request |
| **Refresh Token (Opaque 256-bit)** | Browser cookie (`HttpOnly`, `SameSite=Lax`, `Secure` in prod, `Path=/api/v1/auth`) | Only **HMAC-SHA256** digest (`JWT_REFRESH_SECRET` keyed hash) stored in `refresh_tokens.token_hash` | `7 days` | Rotation on every refresh, reuse detection revoking all sessions, Origin check |

> **Phase 2 Alignment Note on `JWT_REFRESH_SECRET`:** Consistent with Phase 1 ADR-003 (opaque refresh tokens) and the Phase 2 environment contract, `JWT_REFRESH_SECRET` is required at startup (distinct from `JWT_ACCESS_SECRET`, min 32 chars) and serves as the HMAC-SHA256 key when hashing opaque refresh tokens before persisting them in MySQL. Raw refresh tokens are never stored in the database or logs.

---

## 3. Lifecycle Flows

### Login (`POST /api/v1/auth/login`)
1. Rate-limited (`10 / 15 min / IP`) and Zod-validated (email lowercased/trimmed, password checked).
2. Fetches user + role; runs a dummy `bcrypt.compare` if email is unknown to equalize timing.
3. Rejects unknown email, wrong password, or inactive account (`is_active = false`) with identical `401 INVALID_CREDENTIALS` (`"Invalid email or password."`).
4. Inside a MySQL transaction: inserts hashed refresh token, updates `last_login_at`, appends `LOGIN_SUCCESS` to `activity_logs`.
5. Sets `HttpOnly` refresh cookie and returns `{ accessToken, user }` (password hash never serialized).

### Silent Refresh & Reuse Detection (`POST /api/v1/auth/refresh`)
1. Rate-limited (`30 / 15 min / IP`) and protected by `verifyCookieOrigin`.
2. Inside a MySQL transaction, locks the matching `refresh_tokens` row with `FOR UPDATE`.
3. **Reuse Detection:** If `revoked_at IS NOT NULL`, revokes **every** active refresh token for that user, writes `TOKEN_REUSE_DETECTED` to `activity_logs`, commits the revocation (does **not** roll back!), clears cookie, and returns `401`.
4. Rejects expired tokens or inactive users (revoking sessions).
5. Marks the presented token revoked with `replaced_by_hash`, issues a new opaque refresh token + cookie, and returns a new 15-min access token + safe user object.

### Frontend Concurrent Refresh Deduplication
- `frontend/src/services/axiosClient.js` shares a single `inflightRefreshPromise` singleton so:
  - React 18 `StrictMode` double-mount on boot sends **only one** `/auth/refresh` request (preventing accidental reuse-detection trips).
  - Multiple simultaneous `401 TOKEN_EXPIRED` API responses queue behind one refresh call and retry transparently with the new Bearer token.

### Logout (`POST /api/v1/auth/logout`) & Logout-All (`POST /api/v1/auth/logout-all`)
- `logout` revokes the cookie's refresh token hash even if the short-lived access token already expired (`optionalAuthenticate` records the actor when valid) and clears the cookie.
- `logout-all` requires valid authentication, revokes all active rows in `refresh_tokens` for `req.user.id`, logs `LOGOUT_ALL`, and clears the cookie.

### Password Change (`POST /api/v1/auth/change-password`) & Temporary Passwords
- Enforces policy via Zod: `12..128` chars with uppercase, lowercase, number, and symbol; must differ from current password.
- Verifies `currentPassword` with `bcrypt.compare`.
- Transactionally hashes new password (`bcrypt` cost 12), clears `must_change_password`, revokes all existing sessions, creates a fresh rotated session for the active client, and logs `PASSWORD_CHANGED`.
- Accounts created or password-reset by an Admin have `must_change_password = true`; backend middleware `requirePasswordChanged` returns `403 PASSWORD_CHANGE_REQUIRED` on business endpoints (e.g., `/api/v1/users`) until changed, and the frontend redirects to `/change-password`.

---

## 4. Middleware Pipeline & RBAC Enforcement

- **`authenticate` (`src/middleware/authenticate.js`)**: Verifies `Bearer` JWT signature, algorithm (`HS256`), issuer, audience, and expiry, then queries MySQL (`findByIdWithRole`) to confirm `is_active = TRUE` and hydrate the **current** role from DB (never trusting stale JWT role claims or client headers).
- **`requirePasswordChanged` (`src/middleware/enforcePasswordChange.js`)**: Blocks access while `mustChangePassword === true`.
- **`authorizeRoles(...roles)` (`src/middleware/authorizeRoles.js`)**: Default-deny role guard returning `403 FORBIDDEN`.
- **`validateRequest(schemas)` (`src/middleware/validateRequest.js`)**: Strict Zod schemas with `.strict()` on mutation payloads to prevent mass-assignment (e.g., attempting to pass `roleCode: 'ADMIN'` on `PATCH /api/v1/auth/me` fails with `400 VALIDATION_ERROR`).
- **Admin Guardrails (`src/services/user.service.js`)**: Inside a transaction using `SELECT ... FOR UPDATE` on active Admins, blocks self-deactivation, self-demotion, and disabling/demoting the last active `ADMIN` (`409 CONFLICT`). Role changes, deactivation, and password resets revoke all active refresh tokens immediately.

---

## 5. Logging & Secret Hygiene

- Structured JSON logging uses **Pino** with explicit `redact` rules for `authorization`, `cookie`, `set-cookie`, `password`, `currentPassword`, `newPassword`, `temporaryPassword`, `passwordHash`, `refreshToken`, `accessToken`, and env secrets.
- `activity_logs` records security events without ever storing plaintext passwords, hashes, or tokens.
