# Local Development Setup Guide

## 1. Prerequisites

| Tool | Required Version | Notes |
| :--- | :--- | :--- |
| **Node.js** | `>= 20.11.0` (LTS recommended) | Verified locally on `v24.11.1` |
| **npm** | `>= 10.x` | Verified locally on `11.18.0` |
| **MySQL Server** | `8.0+` or `8.4 LTS` | Verified installed locally (`MySQL80`, `8.0.44`) |
| **Git** | `2.x` | Verified installed locally (`2.51.0`) |

---

## 2. Install Dependencies

From the repository root (`j:/Cloud-Based IT Service Desk`):

```bash
npm run install:all
```

Or individually:

```bash
npm --prefix backend install
npm --prefix frontend install
```

---

## 3. Configure Environment Variables

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and replace placeholder values:

```powershell
Copy-Item backend\.env.example backend\.env
```

Generate two distinct cryptographically strong secrets for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Minimum local values to update:
- `DB_HOST=127.0.0.1`
- `DB_PORT=3306`
- `DB_NAME=it_service_desk`
- `DB_USER=root` *(or a dedicated local MySQL user)*
- `DB_PASSWORD=<your local MySQL password>`
- `JWT_ACCESS_SECRET=<random 96-hex-char secret>`
- `JWT_REFRESH_SECRET=<different random 96-hex-char secret>`
- `FRONTEND_URL=http://localhost:5173`
- `COOKIE_SECURE=false` *(HTTP localhost only; must be `true` over HTTPS in production)*

### Frontend (`frontend/.env`)

Optional for local dev (Vite defaults to `/api/v1` proxied to `http://127.0.0.1:5000`):

```powershell
Copy-Item frontend\.env.example frontend\.env
```

> **Security Rule:** Never put database passwords, JWT secrets, or AWS keys inside `frontend/.env` or any `VITE_*` variable. Never commit `.env` files.

---

## 4. Create the Local MySQL Database

Log in to MySQL 8.x and create both the development database and (optionally) the dedicated test database:

```sql
CREATE DATABASE IF NOT EXISTS it_service_desk
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS it_service_desk_test
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

---

## 5. Run Migrations (All 16 Tables)

Check pending migrations:

```bash
npm run migrate:status
```

Apply pending migrations:

```bash
npm run migrate
```

The migration runner (`backend/scripts/migrate.js`) creates `schema_migrations`, records a SHA-256 checksum for every applied `.sql` file, skips already-applied migrations safely, and halts if a historical migration is modified or fails. It never drops databases or tables.

---

## 6. Create the Initial Administrator Safely

Do **not** hardcode passwords in scripts or commit them to Git. Supply initial admin credentials via `backend/.env` or one-time shell variables:

```powershell
$env:SEED_ADMIN_FULL_NAME="System Administrator"
$env:SEED_ADMIN_EMAIL="admin@company.local"
$env:SEED_ADMIN_EMPLOYEE_CODE="ADM-0001"
$env:SEED_ADMIN_PASSWORD="<Strong-12+-Char-Password!>"
$env:SEED_ADMIN_DEPARTMENT="IT Operations"
npm run seed
Remove-Item Env:SEED_ADMIN_PASSWORD
```

`backend/scripts/seed.js`:
1. Seeds/verifies `roles` (`ADMIN`, `TECHNICIAN`, `EMPLOYEE`).
2. Seeds default `system_settings` keys (non-destructively with `INSERT IGNORE`).
3. Enforces the password policy on `SEED_ADMIN_PASSWORD` and hashes it with `bcrypt` (cost factor 12).
4. Skips creation if an account with the same email or employee code already exists.
5. Never prints the password or hash in terminal logs.

After the Admin signs in, provision **Technician** and **Employee** accounts directly from **Users & Technicians** in the Admin Console.

---

## 7. Run the Application Locally

Start both backend (`http://127.0.0.1:5000/api/v1`) and frontend (`http://localhost:5173`) from the repo root:

```bash
npm run dev
```

Or run in separate terminals:

```bash
npm run dev:backend
npm run dev:frontend
```

Verify health:
- Liveness: `http://localhost:5000/api/v1/health`
- Database readiness: `http://localhost:5000/api/v1/health/ready`

---

## 8. Useful Verification Commands

```bash
npm run lint           # ESLint across backend and frontend
npm run build          # Production Vite build (frontend/dist)
npm test               # Backend API/RBAC unit tests + Frontend Vitest suite
```

To run the real MySQL schema integration test against your dedicated `*_test` database (never your dev database), run from inside `backend/` so Vitest loads `backend/vitest.config.js`:

```powershell
Push-Location backend
$env:RUN_MYSQL_INTEGRATION_TESTS="true"
$env:TEST_DB_NAME="it_service_desk_test"
npx vitest run tests/mysql.integration.test.js
Remove-Item Env:RUN_MYSQL_INTEGRATION_TESTS
Remove-Item Env:TEST_DB_NAME
Pop-Location
```

---

## 9. Troubleshooting

| Symptom | Resolution |
| :--- | :--- |
| `Invalid environment configuration` on backend boot | Check `backend/.env` exists and `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` are distinct and ≥ 32 chars. |
| `Unable to connect to MySQL at startup` | Confirm `MySQL80` service is running and `DB_HOST`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` match your local server. |
| `ER_ACCESS_DENIED_ERROR` during migrate/seed | Verify the password in `backend/.env` for your local MySQL user. |
| `Cross-origin cookie request rejected` | Ensure `FRONTEND_URL` in `backend/.env` matches the exact browser origin (e.g., `http://localhost:5173`). |
| `bcrypt` native addon build issues | Ensure Node.js LTS matches the lockfile platform; on Windows/Linux install build tools only if prebuilt binaries are unavailable. |
