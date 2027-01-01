# Phase 2 Test & Verification Report

## 1. Execution Environment

- **Date:** 2027-01-01
- **OS:** Windows (PowerShell 5.1)
- **Node.js / npm:** `v24.11.1` / `11.18.0`
- **Git:** `2.51.0`
- **Local MySQL:** `MySQL80` (`Ver 8.0.44 for Win64`) configured locally via gitignored `backend/.env`. Both `it_service_desk` and `it_service_desk_test` (`utf8mb4` / `utf8mb4_unicode_ci`) were created, migrated, seeded, and verified live.

> **Verification Scope:** Automated API/RBAC tests (`api.test.js`), **live MySQL 8.0.44 integration tests** (`mysql.integration.test.js`), migration idempotency, reference seeding, and frontend lint/test/build checks have all passed. Only initial `ADMIN` account creation remains for you to run locally with your own chosen password (never hardcoded or printed).

---

## 2. Lint, Test & Build Results

| Check | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| **Backend Lint** | `npm --prefix backend run lint` | **PASS** | 0 errors, 0 warnings |
| **Backend API & RBAC Tests** | `npm --prefix backend test` | **PASS (17/17)** | `tests/api.test.js` — 17 passed |
| **Backend Live MySQL Integration** | `npx vitest run tests/mysql.integration.test.js` *(in `backend/`)* | **PASS (5/5)** | `it_service_desk_test` on MySQL 8.0.44 — 5 passed in 748ms |
| **Dev DB Migration & Idempotency** | `npm run migrate` (x2) & `npm run migrate:status` | **PASS** | `001_initial_schema.sql` applied in 599ms; 2nd run skipped cleanly |
| **Dev & Test DB Seed (Ref Data)** | `npm run seed` | **PASS** | Seeded 3 `roles` and 10 `system_settings` (admin skipped pending user password) |
| **Frontend Lint** | `npm --prefix frontend run lint` | **PASS** | 0 errors, 2 warnings (`react-refresh/only-export-components` in `AuthContext.jsx` & `ToastContext.jsx`) |
| **Frontend Tests** | `npm --prefix frontend test` | **PASS (6/6)** | `src/test/auth.test.jsx` — 6 passed in 1.74s |
| **Frontend Production Build** | `npm --prefix frontend run build` | **PASS** | `vite build` completed in 6.01s (`dist/assets/index-*.js` 320.12 kB / 97.96 kB gzip, CSS 24.43 kB / 5.08 kB gzip) |

---

## 3. Verified Backend Test Coverage (`backend/tests/api.test.js`)

1. `GET /api/v1/health` returns `200 ok` with `X-Request-Id` header.
2. `GET /api/v1/health/ready` returns `200` when DB healthy and `503 SERVICE_UNAVAILABLE` when DB unreachable.
3. Valid login sets `HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth` cookie and omits `passwordHash`/`password_hash`.
4. Invalid password returns generic `401` (`"Invalid email or password."`).
5. Inactive user login returns generic `401` (`"Invalid email or password."`).
6. Refresh token rotation issues a new cookie; replaying the old rotated cookie triggers `TOKEN_REUSE_DETECTED` and revokes **all** active sessions (confirmed even the newer cookie is rejected afterwards).
7. Cross-origin `POST /api/v1/auth/refresh` returns `403`.
8. `POST /api/v1/auth/logout` and `POST /api/v1/auth/logout-all` revoke targeted and all active sessions cleanly.
9. `POST /api/v1/auth/change-password` enforces password policy (`400 VALIDATION_ERROR`) and clears `mustChangePassword`.
10. Unauthenticated requests to `/api/v1/auth/me` and `/api/v1/users` return `401`.
11. `TECHNICIAN` and `EMPLOYEE` calling `/api/v1/users` or `/api/v1/users/1` receive `403`.
12. `ADMIN` with `mustChangePassword = true` receives `403 PASSWORD_CHANGE_REQUIRED` on `/api/v1/users`.
13. Mass-assignment attempt (`roleCode: "ADMIN"` on `PATCH /api/v1/auth/me`) fails with `400 VALIDATION_ERROR`.
14. Deactivating a user blocks access immediately even with an unexpired JWT (`401`).
15. `ADMIN` full user lifecycle (`list`, `create` with uppercase normalization & `mustChangePassword=true`, `patch`, `status` deactivation) works and blocks self-deactivation (`409`).
16. Login rate limiter enforces `429 RATE_LIMITED` after 10 attempts per IP window.

---

## 4. Verified Frontend Test Coverage (`frontend/src/test/auth.test.jsx`)

1. Unauthenticated access to `/admin/dashboard` redirects to `/login`.
2. Invalid login surfaces the backend error message inside `role="alert"`.
3. Valid `ADMIN` login navigates to `/admin/dashboard` and renders `Users & Technicians` sidebar link.
4. `EMPLOYEE` navigating directly to `/admin/users` sees `Access Denied (403)` and no Admin navigation link.
5. `TECHNICIAN` renders `Technician Workbench` without Admin navigation links.
6. Users with `mustChangePassword: true` are redirected to `/change-password`.

*(Non-blocking note: React Router v6 emitted two standard v7 future-flag console warnings during Vitest runs.)*

---

## 5. Dependency Audit & Supply-Chain Notes

- `npm --prefix backend audit --omit=dev` reported 3 transitive/version advisories:
  - `tar <= 8.2.0` (critical) pulled in by `@mapbox/node-pre-gyp` under `bcrypt@5.1.1` (build/install-time dependency, not used at request runtime; fixable in a planned dependency upgrade pass).
  - `zod < 4.6.6` (high — oversized collection memory exhaustion; mitigated at runtime by `express.json({ limit: '100kb' })` and `.max(...)` bounds; upgrading to Zod v4 is deferred to a dedicated breaking-change pass).
- `npm --prefix frontend audit --omit=dev` reported 2 advisories on `react-router` / `react-router-dom` `6.x` (fixed in `7.18.8`, a breaking major upgrade deferred to a dedicated upgrade pass). SSR hydration is unused (Vite SPA), and post-login redirect paths are constrained strictly to single-slash relative internal paths (`/` prefix, rejecting `//` and `\`).
- Both `backend` and `frontend` lockfiles (`package-lock.json`) are generated.
- No secrets, `.env` files, or credentials exist anywhere in the repository.

---

## 6. Real MySQL 8.0.44 Issues Caught & Fixed

Running `001_initial_schema.sql` against live MySQL 8.0.44 caught and fixed two schema compatibility issues:

1. **Reserved Keyword `LAST_VALUE`:** `id_sequences.last_value` triggered a MySQL 8.0 syntax error because `LAST_VALUE()` is a reserved window function. Renamed to `current_value` in both `backend/migrations/001_initial_schema.sql` and `docs/DATABASE_DESIGN.md`.
2. **Generated Column FK Rule:** `asset_assignments.fk_aa_asset` failed with `Cannot add foreign key constraint` because InnoDB forbids `ON UPDATE CASCADE` on a base column (`asset_id`) used by a `STORED` generated column (`active_asset_id`). Updated `fk_aa_asset` to `ON DELETE RESTRICT ON UPDATE RESTRICT`.

## 7. Remaining Step for You Locally

`backend/.env` is configured and ignored by `.gitignore`, and both databases are migrated and seeded with reference data. Create your initial `ADMIN` account using your own chosen password (see [LOCAL_SETUP.md](LOCAL_SETUP.md)), then run `npm run dev` to test login and user management in the browser.
