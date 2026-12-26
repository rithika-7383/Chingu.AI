"""
Chingu.AI — Dual-Mode Persistence Layer (SQLite locally + Supabase PostgreSQL in production)

- If DATABASE_URL starts with "postgres://" or "postgresql://", connects via psycopg (v3).
- Otherwise stores locally in SQLite (DB_PATH, default data/healthmate.db — preserves existing data).

SECURITY INVARIANTS:
- Every private table stores an owning `user_id` referencing `users(id)`.
- Every read/write/delete helper requires an explicit authenticated `user_id`.
- Idempotent migrations preserve existing legacy rows without exposing them across users.
- PostgreSQL connections disable server-side prepared statements for Supabase PgBouncer
  transaction-pooler compatibility and enforce TLS (`sslmode=require`) for remote hosts.
"""

from __future__ import annotations

import json
import logging
import os
import re
import sqlite3
import sys
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Generator
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

logger = logging.getLogger("chingu.db")

BASE_DIR = Path(__file__).resolve().parent
_raw_db_path = os.getenv("DB_PATH", "data/healthmate.db")
DB_PATH = Path(_raw_db_path) if Path(_raw_db_path).is_absolute() else BASE_DIR / _raw_db_path

USER_SCOPED_TABLES = (
    "appointments",
    "home_visit_requests",
    "emergency_contacts",
    "assessment_history",
    "consent_logs",
    "hydration_logs",
    "user_preferences",
    "health_reports",
    "user_medicines",
)


def get_database_url() -> str:
    return os.getenv("DATABASE_URL", "").strip()


def is_postgres() -> bool:
    url = get_database_url().lower()
    return url.startswith("postgres://") or url.startswith("postgresql://")


def get_database_mode() -> str:
    return "postgresql" if is_postgres() else "sqlite"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _get_sqlite_path() -> Path:
    raw = os.getenv("DB_PATH", "").strip()
    if raw:
        p = Path(raw)
        return p if p.is_absolute() else BASE_DIR / p
    return DB_PATH


def _translate_qmark_sql(sql: str) -> str:
    """
    Convert SQLite `?` placeholders to psycopg `%s` placeholders safely,
    escaping literal `%` characters and ignoring characters inside single-quoted literals.
    """
    out: list[str] = []
    in_quote = False
    i = 0
    n = len(sql)
    while i < n:
        ch = sql[i]
        if ch == "'":
            out.append(ch)
            if in_quote and i + 1 < n and sql[i + 1] == "'":
                out.append("'")
                i += 2
                continue
            in_quote = not in_quote
        elif not in_quote and ch == "?":
            out.append("%s")
        elif ch == "%":
            out.append("%%")
        else:
            out.append(ch)
        i += 1
    return "".join(out)


_STRIP_NON_LIBPQ_PARAMS = ("pgbouncer", "connection_limit", "pool_timeout", "supa", "sslaccept")
_UNSUPPORTED_LIBPQ_PARAMS = _STRIP_NON_LIBPQ_PARAMS + ("schema", "ssl")

_PG_URI_RE = re.compile(r"postgres(?:ql)?://[^\s'\"\)]+", re.IGNORECASE)
_BEARER_RE = re.compile(r"(Bearer\s+)[A-Za-z0-9._\-]+", re.IGNORECASE)
_RESET_TOKEN_RE = re.compile(r"(reset_token=)[A-Za-z0-9._\-]+", re.IGNORECASE)
_KV_SECRET_RE = re.compile(r"\b(password|passwd|secret|token|apikey|api_key)\s*=\s*(?:'[^']*'|\"[^\"]*\"|[^\s,;)]+)", re.IGNORECASE)
_EMAIL_REDACT_RE = re.compile(r"\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b")


def redact_sensitive_text(text: str) -> str:
    """Scrub database URLs, credentials, Bearer tokens, reset tokens, SECRET_KEY, and emails from logs."""
    out = _PG_URI_RE.sub("[REDACTED_DATABASE_URL]", text or "")
    out = _BEARER_RE.sub(r"\1[REDACTED]", out)
    out = _RESET_TOKEN_RE.sub(r"\1[REDACTED]", out)
    out = _KV_SECRET_RE.sub(r"\1=[REDACTED]", out)
    raw_db_url = os.getenv("DATABASE_URL", "").strip()
    if len(raw_db_url) >= 8 and raw_db_url in out:
        out = out.replace(raw_db_url, "[REDACTED_DATABASE_URL]")
    secret = os.getenv("SECRET_KEY", "").strip()
    if len(secret) >= 8 and secret in out:
        out = out.replace(secret, "[REDACTED_SECRET]")
    out = _EMAIL_REDACT_RE.sub("[REDACTED_EMAIL]", out)
    return out


def classify_db_exception(exc: BaseException) -> str | None:
    """Return a safe, human-readable diagnostic hint for common PostgreSQL/psycopg failures."""
    if isinstance(exc, ImportError):
        return (
            f"psycopg driver is not installed on Python {sys.version_info.major}."
            f"{sys.version_info.minor}.{sys.version_info.micro}; install psycopg[binary]>=3.3.0."
        )
    sqlstate = str(getattr(exc, "sqlstate", "") or "").upper()
    msg_low = str(exc).lower()
    if sqlstate == "42P01" or ("relation" in msg_low and "does not exist" in msg_low):
        return "Required table (e.g., users) does not exist in the target database/schema."
    if sqlstate == "42703" or ("column" in msg_low and "does not exist" in msg_low):
        return "Required column is missing in the target table."
    if sqlstate == "42501" or "permission denied" in msg_low:
        return "Database role lacks privilege on the table (check role grants / RLS setup)."
    if sqlstate == "28P01" or "password authentication failed" in msg_low:
        return "Database password authentication failed (check DATABASE_URL password and URL-encoding)."
    if "tenant or user not found" in msg_low:
        return "Supabase Pooler rejected the username; use postgres.<project-ref> format on port 6543."
    if "invalid uri query parameter" in msg_low:
        return "DATABASE_URL contains a query parameter unsupported by psycopg/libpq."
    if "network is unreachable" in msg_low:
        return "Network unreachable (likely IPv6 direct host port 5432); switch to Transaction Pooler port 6543."
    if "prepared statement" in msg_low or sqlstate in ("42P05", "26000"):
        return "Prepared statement conflict on Transaction Pooler; ensure prepare_threshold=None."
    if "circuit breaker" in msg_low:
        return "Supabase Pooler circuit breaker is open (check project status and auth credentials)."
    if "ssl" in msg_low and ("required" in msg_low or "error" in msg_low or "certificate" in msg_low):
        return "TLS/SSL negotiation failed with PostgreSQL (verify sslmode=require)."
    if "timeout expired" in msg_low or "timed out" in msg_low:
        return "PostgreSQL connection timed out (check Supabase project is awake and not paused)."
    if sqlstate.startswith("08") or "could not translate host name" in msg_low:
        return "PostgreSQL host/connection could not be established (check Supabase pooler host and status)."
    return None


def _normalize_pg_url(url: str) -> str:
    clean = url.strip()
    if clean.startswith("postgres://"):
        clean = "postgresql://" + clean[len("postgres://"):]
    parsed = urlparse(clean)
    if parsed.query:
        pairs = parse_qsl(parsed.query, keep_blank_values=True)
        filtered = []
        removed = []
        for k, v in pairs:
            k_low = k.lower()
            if k_low in _STRIP_NON_LIBPQ_PARAMS:
                removed.append(k)
                continue
            if k_low == "schema" and v.strip().lower() == "public":
                removed.append(k)
                continue
            filtered.append((k, v))
        if removed:
            logger.warning(
                "Stripped unsupported PostgreSQL URI parameter(s) %s; "
                "psycopg handles PgBouncer via prepare_threshold=None.",
                ", ".join(removed),
            )
            clean = urlunparse(parsed._replace(query=urlencode(filtered)))
    return clean


def _probe_postgres_readiness() -> None:
    """Safe, read-only startup check (never modifies data or runs migrations)."""
    import psycopg
    from psycopg.rows import dict_row

    url = _normalize_pg_url(get_database_url())
    kwargs = _pg_connect_kwargs(url)
    kwargs["connect_timeout"] = 5
    required_cols = {"id", "name", "email", "phone", "password_hash"}
    conn = None
    try:
        conn = psycopg.connect(url, row_factory=dict_row, **kwargs)
        rows = conn.execute(
            """
            SELECT column_name
              FROM information_schema.columns
             WHERE table_schema = current_schema()
               AND table_name = 'users'
            """
        ).fetchall()
        found_cols = {str(r["column_name"]) for r in rows}
        if not found_cols:
            logger.error(
                "PostgreSQL startup check: table 'users' was NOT found in current_schema()."
            )
            return
        missing = sorted(required_cols - found_cols)
        if missing:
            logger.error(
                "PostgreSQL startup check: table 'users' is missing required column(s): %s.",
                ", ".join(missing),
            )
            return
        logger.info("PostgreSQL startup check passed (users table and required columns found).")
    except Exception as exc:
        sqlstate = getattr(exc, "sqlstate", None)
        hint = classify_db_exception(exc)
        logger.error(
            "PostgreSQL startup check FAILED: exc_type=%s sqlstate=%s hint=%s detail=%s",
            type(exc).__name__,
            sqlstate,
            hint or "none",
            redact_sensitive_text(str(exc))[:300],
        )
    finally:
        if conn is not None:
            try:
                if not getattr(conn, "closed", False):
                    conn.close()
            except Exception:
                pass


def _check_postgres_startup_config() -> None:
    """Emit safe, non-secret PostgreSQL readiness warnings without touching user data."""
    try:
        import psycopg  # noqa: F401
    except ImportError:
        logger.error(
            "PostgreSQL DATABASE_URL is configured, but 'psycopg' is not installed "
            "on Python %d.%d.%d. Install psycopg[binary]>=3.3.0 and redeploy.",
            sys.version_info.major,
            sys.version_info.minor,
            sys.version_info.micro,
        )
        return

    raw_url = get_database_url()
    if raw_url.startswith("postgres://"):
        raw_url = "postgresql://" + raw_url[len("postgres://"):]
    try:
        parsed = urlparse(raw_url)
        port = parsed.port
    except ValueError:
        logger.error(
            "DATABASE_URL could not be parsed cleanly. If your password has special characters "
            "(#, @, ?, /, %%), URL-encode the password."
        )
        return

    host = (parsed.hostname or "").lower()
    if host.startswith("db.") and host.endswith(".supabase.co") and (port is None or port == 5432):
        logger.warning(
            "Direct Supabase database host detected (port 5432). If Render fails with "
            "'Network is unreachable' (IPv6), switch DATABASE_URL to Supabase's "
            "Transaction Pooler URI (port 6543, username postgres.<project-ref>)."
        )

    pairs = parse_qsl(parsed.query, keep_blank_values=True)
    other_bad = sorted(
        {
            k.lower()
            for k, v in pairs
            if (k.lower() == "schema" and v.strip().lower() != "public") or k.lower() == "ssl"
        }
    )
    if other_bad:
        logger.warning(
            "DATABASE_URL contains query parameter(s) not supported by psycopg/libpq: %s. "
            "Remove them from DATABASE_URL.",
            ", ".join(other_bad),
        )

    if os.getenv("RENDER", "").strip().lower() == "true":
        _probe_postgres_readiness()


def _pg_connect_kwargs(url: str) -> dict[str, Any]:
    kwargs: dict[str, Any] = {
        "connect_timeout": 10,
        # Required for Supabase Transaction Pooler (PgBouncer port 6543)
        "prepare_threshold": None,
    }
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    qs_keys = {k.lower() for k, _ in parse_qsl(parsed.query, keep_blank_values=True)}
    if "sslmode" not in qs_keys and host not in ("localhost", "127.0.0.1", "::1", ""):
        kwargs["sslmode"] = "require"
    return kwargs


def is_unique_violation(exc: Exception) -> bool:
    if isinstance(exc, sqlite3.IntegrityError):
        return "unique" in str(exc).lower()
    # psycopg v3 UniqueViolation uses SQLSTATE 23505
    if getattr(exc, "sqlstate", None) == "23505":
        return True
    return type(exc).__name__ == "UniqueViolation"


def _strip_private_db_fields(row: dict[str, Any]) -> dict[str, Any]:
    out = dict(row)
    out.pop("user_id", None)
    out.pop("user_email", None)
    return out


class _PgCompatConn:
    """Thin wrapper making psycopg v3 execute('...?...', params) match sqlite3 ergonomics."""

    def __init__(self, pg_conn: Any):
        self._conn = pg_conn

    def execute(self, sql: str, params: tuple[Any, ...] = ()) -> Any:
        pg_sql = _translate_qmark_sql(sql)
        return self._conn.execute(pg_sql, params)

    def executescript(self, script: str) -> None:
        self._conn.execute(script)


def _sqlite_table_columns(conn: sqlite3.Connection, table: str) -> set[str]:
    rows = conn.execute(f"PRAGMA table_info({table})").fetchall()
    return {str(r["name"]) for r in rows}


def _sqlite_ensure_column(conn: sqlite3.Connection, table: str, col_name: str, col_def: str) -> None:
    if col_name not in _sqlite_table_columns(conn, table):
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}")


def _migrate_sqlite_schema(conn: sqlite3.Connection) -> None:
    """
    Non-destructive idempotent SQLite migration from legacy schema to user_id isolation.
    Preserves all existing rows; unmatched legacy rows remain unowned (user_id IS NULL)
    so no authenticated user can ever read another user's or unassigned data.
    """
    _sqlite_ensure_column(conn, "users", "session_version", "INTEGER NOT NULL DEFAULT 0")
    for table in (
        "appointments",
        "home_visit_requests",
        "emergency_contacts",
        "assessment_history",
        "consent_logs",
        "hydration_logs",
        "health_reports",
        "user_medicines",
    ):
        _sqlite_ensure_column(conn, table, "user_id", "TEXT")

    for email_table in ("hydration_logs", "health_reports", "user_medicines"):
        cols = _sqlite_table_columns(conn, email_table)
        if "user_email" in cols:
            conn.execute(
                f"""
                UPDATE {email_table}
                   SET user_id = (
                       SELECT u.id FROM users u
                        WHERE LOWER(u.email) = LOWER({email_table}.user_email)
                        LIMIT 1
                   )
                 WHERE user_id IS NULL
                   AND user_email IS NOT NULL
                   AND user_email != ''
                   AND user_email != 'default'
                """
            )

    # Migrate user_preferences primary key from user_email -> user_id without losing rows
    pref_cols = _sqlite_table_columns(conn, "user_preferences")
    if "user_email" in pref_cols and "user_id" not in pref_cols:
        legacy_exists = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='user_preferences_legacy'"
        ).fetchone()
        if not legacy_exists:
            conn.execute("ALTER TABLE user_preferences RENAME TO user_preferences_legacy")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS user_preferences (
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                hydration_goal_ml INTEGER NOT NULL DEFAULT 2000,
                skin_tone TEXT NOT NULL DEFAULT 'medium',
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO user_preferences (user_id, hydration_goal_ml, skin_tone, updated_at)
            SELECT u.id, p.hydration_goal_ml, p.skin_tone, p.updated_at
              FROM user_preferences_legacy p
              JOIN users u ON LOWER(p.user_email) = LOWER(u.email)
            """
        )

    conn.executescript(
        """
        CREATE INDEX IF NOT EXISTS idx_appointments_user ON appointments (user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_home_visits_user ON home_visit_requests (user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_emergency_contacts_user ON emergency_contacts (user_id, is_primary DESC, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_assessments_user ON assessment_history (user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_consent_logs_user ON consent_logs (user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_hydration_user_id_date ON hydration_logs (user_id, date_str);
        CREATE INDEX IF NOT EXISTS idx_reports_user_id ON health_reports (user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_medicines_user_id ON user_medicines (user_id, created_at DESC);
        """
    )


def init_db() -> None:
    if is_postgres():
        logger.info(
            "PostgreSQL detected. Automatic migrations are disabled. "
            "Manage production schema through Supabase SQL Editor."
        )
        _check_postgres_startup_config()
        return

    db_path = _get_sqlite_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                phone TEXT NOT NULL DEFAULT '',
                password_hash TEXT NOT NULL,
                session_version INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS password_reset_tokens (
                token_hash TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at TEXT NOT NULL,
                used_at TEXT,
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_pwd_reset_user ON password_reset_tokens (user_id, expires_at DESC);

            CREATE TABLE IF NOT EXISTS appointments (
                id TEXT PRIMARY KEY,
                user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
                provider_name TEXT NOT NULL,
                provider_source TEXT NOT NULL,
                specialty TEXT NOT NULL DEFAULT '',
                facility_name TEXT NOT NULL DEFAULT '',
                address TEXT NOT NULL DEFAULT '',
                booking_url TEXT NOT NULL DEFAULT '',
                preferred_date TEXT NOT NULL DEFAULT '',
                preferred_time TEXT NOT NULL DEFAULT '',
                consultation_type TEXT NOT NULL DEFAULT 'in_person',
                status TEXT NOT NULL,
                notes TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS home_visit_requests (
                id TEXT PRIMARY KEY,
                user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
                service_type TEXT NOT NULL,
                provider_name TEXT NOT NULL,
                provider_source TEXT NOT NULL,
                address TEXT NOT NULL,
                city TEXT NOT NULL DEFAULT '',
                preferred_window TEXT NOT NULL DEFAULT '',
                contact_phone TEXT NOT NULL DEFAULT '',
                booking_url TEXT NOT NULL DEFAULT '',
                symptoms_summary TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL,
                notes TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS emergency_contacts (
                id TEXT PRIMARY KEY,
                user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                relationship TEXT NOT NULL DEFAULT '',
                phone TEXT NOT NULL,
                is_primary INTEGER NOT NULL DEFAULT 0,
                consent_to_share_location INTEGER NOT NULL DEFAULT 0,
                consent_to_share_symptoms INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS assessment_history (
                id TEXT PRIMARY KEY,
                user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
                region_id TEXT NOT NULL,
                organ_id TEXT NOT NULL DEFAULT '',
                organ_name TEXT NOT NULL DEFAULT '',
                urgency_level TEXT NOT NULL,
                recommended_specialty TEXT NOT NULL DEFAULT '',
                summary_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS consent_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
                consent_type TEXT NOT NULL,
                granted INTEGER NOT NULL,
                context TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS hydration_logs (
                id TEXT PRIMARY KEY,
                user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
                date_str TEXT NOT NULL,
                amount_ml INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS user_preferences (
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                hydration_goal_ml INTEGER NOT NULL DEFAULT 2000,
                skin_tone TEXT NOT NULL DEFAULT 'medium',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS health_reports (
                id TEXT PRIMARY KEY,
                user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                category TEXT NOT NULL DEFAULT 'Lab Report',
                original_text TEXT NOT NULL,
                simple_summary TEXT NOT NULL,
                findings_json TEXT NOT NULL DEFAULT '[]',
                terms_explained_json TEXT NOT NULL DEFAULT '[]',
                questions_json TEXT NOT NULL DEFAULT '[]',
                what_to_do_next TEXT NOT NULL DEFAULT '',
                ocr_uncertain INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS user_medicines (
                id TEXT PRIMARY KEY,
                user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
                medicine_name TEXT NOT NULL,
                dosage TEXT NOT NULL DEFAULT '',
                frequency_raw TEXT NOT NULL DEFAULT '',
                frequency_simple TEXT NOT NULL DEFAULT '',
                when_to_take TEXT NOT NULL DEFAULT '',
                doctor_instructions TEXT NOT NULL DEFAULT '',
                doctor_instructions_simple TEXT NOT NULL DEFAULT '',
                used_for TEXT NOT NULL DEFAULT '',
                precautions TEXT NOT NULL DEFAULT '',
                side_effects TEXT NOT NULL DEFAULT '',
                storage_info TEXT NOT NULL DEFAULT '',
                original_prescription TEXT NOT NULL DEFAULT '',
                needs_confirmation INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )
        _migrate_sqlite_schema(conn)


@contextmanager
def get_conn() -> Generator[Any, None, None]:
    if is_postgres():
        import psycopg
        from psycopg.rows import dict_row

        url = _normalize_pg_url(get_database_url())
        conn = psycopg.connect(url, row_factory=dict_row, **_pg_connect_kwargs(url))
        try:
            yield _PgCompatConn(conn)
            conn.commit()
        except Exception:
            try:
                if not getattr(conn, "closed", False):
                    conn.rollback()
            except Exception:
                pass
            raise
        finally:
            try:
                if not getattr(conn, "closed", False):
                    conn.close()
            except Exception:
                pass
        return

    db_path = _get_sqlite_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 10000")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def row_to_dict(row: Any | None) -> dict[str, Any] | None:
    if row is None:
        return None
    return dict(row)


def _require_non_empty_user_id(user_id: str) -> str:
    clean = (user_id or "").strip()
    if not clean:
        raise ValueError("Authenticated user_id is required for user-scoped database operations.")
    return clean


def log_consent(user_id: str, consent_type: str, granted: bool, context: str = "") -> None:
    uid = _require_non_empty_user_id(user_id)
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO consent_logs (user_id, consent_type, granted, context, created_at) VALUES (?, ?, ?, ?, ?)",
            (uid, consent_type, 1 if granted else 0, context[:200], utc_now_iso()),
        )


def save_assessment(
    assessment_id: str,
    user_id: str,
    region_id: str,
    organ_id: str,
    organ_name: str,
    urgency_level: str,
    recommended_specialty: str,
    summary: dict[str, Any],
) -> None:
    uid = _require_non_empty_user_id(user_id)
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO assessment_history
            (id, user_id, region_id, organ_id, organ_name, urgency_level, recommended_specialty, summary_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                assessment_id,
                uid,
                region_id,
                organ_id,
                organ_name,
                urgency_level,
                recommended_specialty,
                json.dumps(summary),
                utc_now_iso(),
            ),
        )


def list_assessments(user_id: str, limit: int = 30) -> list[dict[str, Any]]:
    uid = _require_non_empty_user_id(user_id)
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM assessment_history WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
            (uid, max(1, min(limit, 100))),
        ).fetchall()
    result = []
    for row in rows:
        item = _strip_private_db_fields(dict(row))
        try:
            item["summary"] = json.loads(item.pop("summary_json", "{}"))
        except json.JSONDecodeError:
            item["summary"] = {}
        result.append(item)
    return result


_PG_SCHEMA_CACHE: dict[str, tuple[bool, float]] = {}
_PG_SCHEMA_MISSING_TTL = 60.0


def _pg_schema_check(cache_key: str, query: str) -> bool:
    if not is_postgres():
        return True
    now = time.monotonic()
    cached = _PG_SCHEMA_CACHE.get(cache_key)
    if cached and (cached[0] or (now - cached[1]) < _PG_SCHEMA_MISSING_TTL):
        return cached[0]
    try:
        with get_conn() as conn:
            found = conn.execute(query).fetchone() is not None
        _PG_SCHEMA_CACHE[cache_key] = (found, now)
        return found
    except Exception:
        return False


def has_session_version_column() -> bool:
    return _pg_schema_check(
        "users.session_version",
        """
        SELECT 1 FROM information_schema.columns
         WHERE table_schema = current_schema()
           AND table_name = 'users'
           AND column_name = 'session_version'
        LIMIT 1
        """,
    )


def has_password_reset_table() -> bool:
    return _pg_schema_check(
        "password_reset_tokens",
        """
        SELECT 1 FROM information_schema.tables
         WHERE table_schema = current_schema()
           AND table_name = 'password_reset_tokens'
        LIMIT 1
        """,
    )


def clear_user_data(user_id: str) -> None:
    """Delete ONLY the specified authenticated user's private records (preserves all other users)."""
    uid = _require_non_empty_user_id(user_id)
    with get_conn() as conn:
        for tbl in USER_SCOPED_TABLES:
            conn.execute(f"DELETE FROM {tbl} WHERE user_id = ?", (uid,))
