"""
Chingu.AI — Hardened Server-Side Authentication Module

Uses Python standard library only (zero fragile native build deps):
- PBKDF2-HMAC-SHA256 password hashing (600,000 iterations + 16-byte random salt)
  while remaining backwards-compatible with existing 120,000-iteration hashes
- Constant-time password and signature verification (hmac.compare_digest)
- Signed stateless Bearer tokens verified against the live `users` table
- Strict production SECRET_KEY enforcement (>= 32 characters)
- Lightweight in-memory rate limiting for registration and login endpoints
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import threading
import time
import uuid
from collections import deque
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field

from database import (
    get_conn,
    has_password_reset_table,
    has_session_version_column,
    is_unique_violation,
    row_to_dict,
    utc_now_iso,
)

logger = logging.getLogger("chingu.auth")

router = APIRouter(prefix="/api/auth", tags=["auth"])

_EPHEMERAL_FALLBACK_KEY = secrets.token_hex(32)
_WARNED_EPHEMERAL = False

TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7  # 7 days
RESET_TOKEN_TTL_MINUTES = 30
PBKDF2_ITERATIONS = 600_000
MIN_SECRET_KEY_LENGTH = 32
MAX_TOKEN_LENGTH = 2048

_GENERIC_RESET_REQUEST_MESSAGE = (
    "If an account matches that email address, we have sent a password reset link. "
    "Please check your inbox and spam folder."
)
_INVALID_RESET_TOKEN_MESSAGE = (
    "This password reset link is invalid or has expired. Please request a new reset link."
)

_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
_PHONE_ALLOWED_RE = re.compile(r"^\+?[0-9][0-9\s\-()]{5,22}$")

_DUMMY_HASH_LOCK = threading.Lock()
_DUMMY_HASH: str | None = None

_RATE_LOCK = threading.Lock()
_RATE_BUCKETS: dict[str, deque[float]] = {}
_MAX_RATE_BUCKETS = 10_000


def is_production_env() -> bool:
    for var in ("ENVIRONMENT", "ENV", "APP_ENV"):
        if os.getenv(var, "").strip().lower() == "production":
            return True
    return os.getenv("RENDER", "").strip().lower() == "true"


def is_secret_key_configured() -> bool:
    return len(os.getenv("SECRET_KEY", "").strip()) >= MIN_SECRET_KEY_LENGTH


def validate_auth_config() -> None:
    """Fail fast in production if SECRET_KEY is missing or weak; warn in dev/test."""
    global _WARNED_EPHEMERAL
    env_key = os.getenv("SECRET_KEY", "").strip()
    if len(env_key) >= MIN_SECRET_KEY_LENGTH:
        return
    if is_production_env():
        raise RuntimeError(
            f"SECRET_KEY environment variable must be set to a random string of at least "
            f"{MIN_SECRET_KEY_LENGTH} characters in production."
        )
    if not _WARNED_EPHEMERAL:
        _WARNED_EPHEMERAL = True
        logger.warning(
            "SECRET_KEY is not set (or shorter than %d chars). Using an ephemeral in-memory key "
            "for non-production execution; tokens will be invalidated on restart.",
            MIN_SECRET_KEY_LENGTH,
        )


def _get_secret_key() -> bytes:
    env_key = os.getenv("SECRET_KEY", "").strip()
    if len(env_key) >= MIN_SECRET_KEY_LENGTH:
        return env_key.encode("utf-8")
    if is_production_env():
        raise RuntimeError(
            f"SECRET_KEY environment variable must be at least {MIN_SECRET_KEY_LENGTH} characters in production."
        )
    validate_auth_config()
    return _EPHEMERAL_FALLBACK_KEY.encode("utf-8")


def _get_dummy_hash() -> str:
    global _DUMMY_HASH
    with _DUMMY_HASH_LOCK:
        if _DUMMY_HASH is None:
            _DUMMY_HASH = hash_password(secrets.token_urlsafe(24))
        return _DUMMY_HASH


def _normalize_phone(phone: str) -> str:
    raw = (phone or "").strip()
    if not raw:
        return ""
    if not _PHONE_ALLOWED_RE.match(raw):
        return ""
    cleaned = re.sub(r"[\s\-()]+", "", raw)
    digits = cleaned.lstrip("+")
    if not digits.isdigit() or not (6 <= len(digits) <= 15):
        return ""
    return cleaned


def _rate_limit_check(bucket_key: str, max_requests: int | None = None, window_seconds: int = 60) -> None:
    if max_requests is None:
        raw = os.getenv("AUTH_RATE_LIMIT_PER_MIN", "20").strip()
        try:
            max_requests = max(1, int(raw))
        except ValueError:
            max_requests = 20

    now = time.monotonic()
    cutoff = now - window_seconds
    with _RATE_LOCK:
        if len(_RATE_BUCKETS) > _MAX_RATE_BUCKETS:
            stale_keys = [k for k, dq in _RATE_BUCKETS.items() if not dq or dq[-1] < cutoff]
            for k in stale_keys:
                _RATE_BUCKETS.pop(k, None)
            if len(_RATE_BUCKETS) > _MAX_RATE_BUCKETS:
                _RATE_BUCKETS.pop(next(iter(_RATE_BUCKETS)), None)

        dq = _RATE_BUCKETS.setdefault(bucket_key, deque())
        while dq and dq[0] < cutoff:
            dq.popleft()
        if len(dq) >= max_requests:
            raise HTTPException(
                status_code=429,
                detail="Too many authentication attempts. Please wait a minute and try again.",
                headers={"Retry-After": str(window_seconds)},
            )
        dq.append(now)


def reset_rate_limits() -> None:
    """Clear in-memory auth rate limit buckets (intended for automated tests)."""
    with _RATE_LOCK:
        _RATE_BUCKETS.clear()


def _client_ip(request: Request) -> str:
    return (request.client.host if request.client else "") or "unknown"


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        parts = stored_hash.split("$")
        if len(parts) != 4:
            return False
        algo, iter_str, salt_hex, hash_hex = parts
        if algo != "pbkdf2_sha256":
            return False
        iters = int(iter_str)
        if not (100_000 <= iters <= 2_000_000):
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(hash_hex)
        if len(salt) < 16 or len(expected) != 32:
            return False
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iters)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    pad = "=" * ((4 - len(data) % 4) % 4)
    return base64.urlsafe_b64decode(data + pad)


def _hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _get_frontend_base_url() -> str:
    raw = os.getenv("FRONTEND_URL", "").strip().rstrip("/")
    if not raw:
        return ""
    parsed = urlparse(raw)
    if not parsed.netloc:
        return ""
    host = (parsed.hostname or "").lower()
    if is_production_env():
        if parsed.scheme.lower() != "https" or host in ("localhost", "127.0.0.1", "0.0.0.0"):
            return ""
    elif parsed.scheme.lower() not in ("http", "https"):
        return ""
    return raw


def is_email_delivery_configured() -> bool:
    """True only when Resend HTTPS API credentials, sender address, and valid FRONTEND_URL are set."""
    api_key = os.getenv("RESEND_API_KEY", "").strip()
    sender = os.getenv("EMAIL_FROM", "").strip()
    frontend = _get_frontend_base_url()
    return bool(api_key and sender and frontend)


def _send_reset_email_via_resend(to_email: str, user_name: str, reset_url: str) -> bool:
    api_key = os.getenv("RESEND_API_KEY", "").strip()
    sender = os.getenv("EMAIL_FROM", "").strip()
    if not api_key or not sender:
        return False

    safe_name = (user_name or "there").strip()[:60]
    text_body = (
        f"Hello {safe_name},\n\n"
        f"We received a request to reset your Chingu.AI password. "
        f"Use the link below within {RESET_TOKEN_TTL_MINUTES} minutes:\n\n"
        f"{reset_url}\n\n"
        f"If you did not request this, you can safely ignore this email — your password will stay unchanged.\n"
    )
    html_body = (
        f"<div style=\"font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#1b3336\">"
        f"<h2 style=\"color:#087e78\">Reset your Chingu.AI password</h2>"
        f"<p>Hello,</p>"
        f"<p>We received a request to reset your Chingu.AI password. "
        f"Click the button below within {RESET_TOKEN_TTL_MINUTES} minutes:</p>"
        f"<p style=\"margin:24px 0\">"
        f"<a href=\"{reset_url}\" style=\"background:#087e78;color:#ffffff;padding:12px 22px;"
        f"border-radius:10px;text-decoration:none;font-weight:bold;display:inline-block\">"
        f"Reset Password</a></p>"
        f"<p style=\"font-size:12px;color:#637576\">If you did not request this, you can safely ignore this email. "
        f"Your account password will not change.</p>"
        f"</div>"
    )
    try:
        resp = httpx.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "from": sender,
                "to": [to_email],
                "subject": "Reset your Chingu.AI password",
                "text": text_body,
                "html": html_body,
            },
            timeout=8.0,
        )
        if 200 <= resp.status_code < 300:
            return True
        logger.warning("Password reset email provider returned HTTP %d.", resp.status_code)
        return False
    except Exception as exc:
        logger.warning("Password reset email delivery failed (%s).", type(exc).__name__)
        return False


def _parse_utc_timestamp(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str) and value.strip():
        try:
            dt = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            return None
    return None


def create_access_token(user_id: str, email: str, name: str, session_version: int = 0) -> str:
    now = int(time.time())
    payload = {
        "v": 1,
        "typ": "access",
        "jti": uuid.uuid4().hex,
        "sub": user_id,
        "email": email,
        "name": name,
        "sv": int(session_version or 0),
        "iat": now,
        "exp": now + TOKEN_TTL_SECONDS,
    }
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(_get_secret_key(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    return f"{payload_b64}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> dict[str, Any] | None:
    if not isinstance(token, str) or not token or len(token) > MAX_TOKEN_LENGTH:
        return None
    try:
        parts = token.split(".")
        if len(parts) != 2:
            return None
        payload_b64, sig_b64 = parts
        if not payload_b64 or not sig_b64:
            return None
        expected_sig = hmac.new(_get_secret_key(), payload_b64.encode("ascii"), hashlib.sha256).digest()
        if not hmac.compare_digest(_b64url_encode(expected_sig), sig_b64):
            return None

        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if not isinstance(payload, dict):
            return None
        if payload.get("v") != 1 or payload.get("typ") != "access":
            return None

        sub = payload.get("sub")
        if not isinstance(sub, str) or not sub.strip():
            return None

        iat = payload.get("iat")
        exp = payload.get("exp")
        if isinstance(iat, bool) or isinstance(exp, bool) or not isinstance(iat, int) or not isinstance(exp, int):
            return None

        now = int(time.time())
        if exp <= now or iat > now + 60 or exp <= iat or (exp - iat) > TOKEN_TTL_SECONDS:
            return None
        return payload
    except Exception:
        return None


def _load_user_by_id(user_id: str) -> dict[str, Any] | None:
    include_sv = has_session_version_column()
    select_cols = "id, name, email, phone, session_version" if include_sv else "id, name, email, phone"
    with get_conn() as conn:
        row = row_to_dict(
            conn.execute(
                f"SELECT {select_cols} FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
        )
    if not row:
        return None
    return {
        "id": row["id"],
        "sub": row["id"],
        "name": row["name"],
        "email": row["email"],
        "phone": row.get("phone", ""),
        "session_version": int(row.get("session_version") or 0),
    }


def get_optional_user(authorization: str | None = Header(default=None)) -> dict[str, Any] | None:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    token = parts[1].strip()
    claims = decode_access_token(token)
    if not claims:
        return None
    user = _load_user_by_id(claims["sub"])
    if not user:
        return None
    raw_sv = claims.get("sv", 0)
    if isinstance(raw_sv, bool) or not isinstance(raw_sv, int):
        return None
    if raw_sv != int(user.get("session_version") or 0):
        return None
    return user


def require_user(user: dict[str, Any] | None = Depends(get_optional_user)) -> dict[str, Any]:
    if not user:
        raise HTTPException(
            status_code=401,
            detail="Authentication required. Please sign in to Chingu.AI.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., min_length=5, max_length=160)
    phone: str = Field("", max_length=24)
    password: str = Field(..., min_length=8, max_length=128)


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=1, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=256)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)


@router.post("/register")
def register_user(payload: RegisterRequest, request: Request) -> dict[str, Any]:
    _rate_limit_check(f"register:{_client_ip(request)}")

    clean_name = payload.name.strip()
    if len(clean_name) < 2:
        raise HTTPException(status_code=400, detail="Please enter your full name (at least 2 characters).")

    email = payload.email.strip().lower()
    if not _EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    raw_phone = payload.phone.strip()
    phone = ""
    if raw_phone:
        phone = _normalize_phone(raw_phone)
        if not phone:
            raise HTTPException(status_code=400, detail="Please enter a valid phone number.")

    if not any(c.isupper() for c in payload.password) or not any(c.isdigit() for c in payload.password):
        raise HTTPException(
            status_code=400,
            detail="Password must be at least 8 characters and include 1 uppercase letter and 1 number.",
        )

    user_id = f"usr-{uuid.uuid4().hex[:12]}"
    pw_hash = hash_password(payload.password)
    now = utc_now_iso()

    try:
        with get_conn() as conn:
            existing_email = conn.execute("SELECT id FROM users WHERE LOWER(email) = ?", (email,)).fetchone()
            if existing_email:
                raise HTTPException(status_code=409, detail="An account with this email already exists.")
            if phone:
                existing_phone = conn.execute(
                    "SELECT id FROM users WHERE phone != '' AND phone = ?",
                    (phone,),
                ).fetchone()
                if existing_phone:
                    raise HTTPException(status_code=409, detail="An account with this phone number already exists.")
            conn.execute(
                """
                INSERT INTO users (id, name, email, phone, password_hash, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (user_id, clean_name, email, phone, pw_hash, now),
            )
    except HTTPException:
        raise
    except Exception as exc:
        if is_unique_violation(exc):
            raise HTTPException(status_code=409, detail="An account with this email already exists.") from exc
        raise

    token = create_access_token(user_id, email, clean_name)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user_id,
            "name": clean_name,
            "email": email,
            "phone": phone,
        },
    }


@router.post("/login")
def login_user(payload: LoginRequest, request: Request) -> dict[str, Any]:
    _rate_limit_check(f"login:{_client_ip(request)}")

    raw_ident = payload.identifier.strip()
    ident_email = raw_ident.lower()
    ident_phone = _normalize_phone(raw_ident)
    include_sv = has_session_version_column()
    select_cols = (
        "id, name, email, phone, password_hash, session_version"
        if include_sv
        else "id, name, email, phone, password_hash"
    )

    with get_conn() as conn:
        if ident_phone:
            row = row_to_dict(
                conn.execute(
                    f"SELECT {select_cols} FROM users WHERE LOWER(email) = ? OR (phone != '' AND phone = ?) LIMIT 1",
                    (ident_email, ident_phone),
                ).fetchone()
            )
        else:
            row = row_to_dict(
                conn.execute(
                    f"SELECT {select_cols} FROM users WHERE LOWER(email) = ? LIMIT 1",
                    (ident_email,),
                ).fetchone()
            )

    if not row:
        # Equalize work to avoid timing-based account enumeration
        verify_password(payload.password, _get_dummy_hash())
        raise HTTPException(
            status_code=401,
            detail="Invalid email/phone or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(
            status_code=401,
            detail="Invalid email/phone or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = create_access_token(
        row["id"],
        row["email"],
        row["name"],
        session_version=int(row.get("session_version") or 0),
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "phone": row.get("phone", ""),
        },
    }


@router.get("/password-reset-status")
def password_reset_status() -> dict[str, Any]:
    return {
        "email_delivery_configured": is_email_delivery_configured(),
        "reset_link_ttl_minutes": RESET_TOKEN_TTL_MINUTES,
    }


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, request: Request) -> dict[str, Any]:
    _rate_limit_check(f"forgot-ip:{_client_ip(request)}", max_requests=10, window_seconds=900)

    email = payload.email.strip().lower()
    if not _EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    email_bucket = hashlib.sha256(email.encode("utf-8")).hexdigest()[:16]
    _rate_limit_check(f"forgot-email:{email_bucket}", max_requests=5, window_seconds=900)

    if not is_email_delivery_configured():
        logger.warning("Forgot-password request received, but email delivery is not configured.")
        raise HTTPException(
            status_code=503,
            detail=(
                "Password reset email delivery is not configured on this server yet. "
                "Configure RESEND_API_KEY, EMAIL_FROM, and FRONTEND_URL to enable reset emails."
            ),
        )

    if not has_password_reset_table() or not has_session_version_column():
        logger.warning("Forgot-password request received, but password_reset_tokens schema is not applied.")
        raise HTTPException(
            status_code=503,
            detail=(
                "Password reset storage is not configured on this server yet. "
                "Run migration 003_password_reset_and_session_version.sql in Supabase SQL Editor."
            ),
        )

    user_row = None
    with get_conn() as conn:
        user_row = row_to_dict(
            conn.execute(
                "SELECT id, name, email FROM users WHERE LOWER(email) = ? LIMIT 1",
                (email,),
            ).fetchone()
        )

    if user_row:
        raw_token = secrets.token_urlsafe(32)
        token_hash = _hash_reset_token(raw_token)
        now_dt = datetime.now(timezone.utc)
        now_iso = now_dt.isoformat()
        expires_iso = (now_dt + timedelta(minutes=RESET_TOKEN_TTL_MINUTES)).isoformat()

        with get_conn() as conn:
            conn.execute(
                "UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
                (now_iso, user_row["id"]),
            )
            conn.execute(
                """
                INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, used_at, created_at)
                VALUES (?, ?, ?, NULL, ?)
                """,
                (token_hash, user_row["id"], expires_iso, now_iso),
            )

        reset_url = f"{_get_frontend_base_url()}/?reset_token={raw_token}"
        sent = _send_reset_email_via_resend(user_row["email"], user_row["name"], reset_url)
        if not sent:
            with get_conn() as conn:
                conn.execute(
                    "UPDATE password_reset_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL",
                    (utc_now_iso(), token_hash),
                )

    return {"message": _GENERIC_RESET_REQUEST_MESSAGE}


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, request: Request) -> dict[str, Any]:
    _rate_limit_check(f"reset-ip:{_client_ip(request)}", max_requests=15, window_seconds=900)

    if not has_password_reset_table() or not has_session_version_column():
        raise HTTPException(
            status_code=503,
            detail=(
                "Password reset storage is not configured on this server yet. "
                "Run migration 003_password_reset_and_session_version.sql in Supabase SQL Editor."
            ),
        )

    if payload.new_password != payload.confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match.")

    if not any(c.isupper() for c in payload.new_password) or not any(c.isdigit() for c in payload.new_password):
        raise HTTPException(
            status_code=400,
            detail="Password must be at least 8 characters and include 1 uppercase letter and 1 number.",
        )

    clean_token = payload.token.strip()
    if not clean_token:
        raise HTTPException(status_code=400, detail=_INVALID_RESET_TOKEN_MESSAGE)

    token_hash = _hash_reset_token(clean_token)
    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.isoformat()
    new_hash = hash_password(payload.new_password)

    with get_conn() as conn:
        row = row_to_dict(
            conn.execute(
                "SELECT token_hash, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ? LIMIT 1",
                (token_hash,),
            ).fetchone()
        )
        if not row or row.get("used_at"):
            raise HTTPException(status_code=400, detail=_INVALID_RESET_TOKEN_MESSAGE)

        expires_dt = _parse_utc_timestamp(row.get("expires_at"))
        if not expires_dt or expires_dt <= now_dt:
            raise HTTPException(status_code=400, detail=_INVALID_RESET_TOKEN_MESSAGE)

        # Atomic single-use claim prevents concurrent token reuse
        claim = conn.execute(
            "UPDATE password_reset_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL",
            (now_iso, token_hash),
        )
        if claim.rowcount != 1:
            raise HTTPException(status_code=400, detail=_INVALID_RESET_TOKEN_MESSAGE)

        # Invalidate any other outstanding reset tokens for this user
        conn.execute(
            "UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
            (now_iso, row["user_id"]),
        )

        # Update password and bump session_version to revoke all previously issued Bearer tokens
        upd = conn.execute(
            """
            UPDATE users
               SET password_hash = ?,
                   session_version = COALESCE(session_version, 0) + 1
             WHERE id = ?
            """,
            (new_hash, row["user_id"]),
        )
        if upd.rowcount != 1:
            raise HTTPException(status_code=400, detail=_INVALID_RESET_TOKEN_MESSAGE)

    return {
        "reset": True,
        "message": "Your password has been updated. Please sign in with your new password.",
    }


@router.get("/me")
def get_me(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    return {
        "user": {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"],
        }
    }
