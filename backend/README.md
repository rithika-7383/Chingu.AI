# ✚ Chingu.AI — FastAPI Backend API Server

This folder contains the production **Python / FastAPI** backend powering **Chingu.AI** on `http://127.0.0.1:8000` (local) and Render (production).

## Key Files
- `main.py` — FastAPI entry point, security headers, strict CORS, redacted structured logging, and core routes (`/`, `/health`, `/chat`, `/analyze-symptoms`, `/analyze-report`, `/analyze-document`, `/organize-medicine`, `/api/anatomy/*`, `/emergency-screening`, `/analyze-organ-symptoms`, `/api/assessments`, `/api/user-data`).
- `auth.py` — PBKDF2-HMAC-SHA256 authentication (600,000 iterations), Bearer token verification, rate limiting, and Forgot/Reset Password endpoints.
- `database.py` — Dual-mode persistence layer (SQLite locally + Supabase PostgreSQL in production via `psycopg` v3).
- `routers/care.py` — User-scoped appointments, home-visit requests, and emergency contacts.
- `routers/wellness.py` — User-scoped hydration logs, plain-language reports, and medicine organizer.
- `routers/providers.py` — OpenStreetMap Overpass & Nominatim healthcare discovery + official external links.
- `migrations/` — Idempotent PostgreSQL migrations (`001_initial_postgres.sql`, `002_user_isolation_and_rls.sql`, `003_password_reset_and_session_version.sql`). Run manually in the Supabase SQL Editor (automatic migrations are disabled in production).
- `tests/` — Automated API, auth, password-reset, CORS, and user-isolation tests (`test_api.py`, `test_security.py`).

## Run Locally
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

## Run Tests
```powershell
.\.venv\Scripts\python.exe -m pytest tests -v
```

Copy `.env.example` to `.env` for local overrides. Never commit `.env`, database files, or private keys to Git.
