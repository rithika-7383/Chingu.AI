import base64
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import sys
import tempfile
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["DB_PATH"] = _tmp_db.name
os.environ["SECRET_KEY"] = "sec-audit-test-key-must-be-at-least-32-chars-long"
os.environ["GEMINI_API_KEY"] = ""
os.environ["EMERGENCY_WEBHOOK_URL"] = ""

import ai_service  # noqa: E402
import auth as auth_module  # noqa: E402
import database as db_module  # noqa: E402
import main as app_module  # noqa: E402
from routers import care as care_router  # noqa: E402
from routers import providers as providers_router  # noqa: E402

db_module.init_db()
client = TestClient(app_module.app)


def _wipe_temp_db():
    with db_module.get_conn() as conn:
        for tbl in db_module.USER_SCOPED_TABLES:
            conn.execute(f"DELETE FROM {tbl}")
        conn.execute("DELETE FROM users")


def _register_user(name: str, email: str, phone: str = "", password: str = "SafePass123"):
    r = client.post(
        "/api/auth/register",
        json={"name": name, "email": email, "phone": phone, "password": password},
    )
    assert r.status_code == 200, r.text
    data = r.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"], data["access_token"]


def _sign_custom_payload(payload: dict) -> str:
    raw = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    p_b64 = base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")
    sig = hmac.new(auth_module._get_secret_key(), p_b64.encode("ascii"), hashlib.sha256).digest()
    s_b64 = base64.urlsafe_b64encode(sig).rstrip(b"=").decode("ascii")
    return f"{p_b64}.{s_b64}"


@pytest.fixture(autouse=True)
def setup_clean_state(monkeypatch):
    monkeypatch.setenv("DB_PATH", _tmp_db.name)
    monkeypatch.setenv("SECRET_KEY", "sec-audit-test-key-must-be-at-least-32-chars-long")
    monkeypatch.delenv("ENVIRONMENT", raising=False)
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.delenv("RENDER", raising=False)
    db_module.init_db()
    auth_module.reset_rate_limits()
    _wipe_temp_db()
    yield


# ---------------- 1. UNAUTHENTICATED ACCESS PROTECTION ----------------


@pytest.mark.parametrize(
    "method,path,json_body",
    [
        ("GET", "/api/auth/me", None),
        ("GET", "/appointments", None),
        ("POST", "/appointments", {"provider_name": "Clinic A"}),
        ("GET", "/appointments/appt-123", None),
        ("DELETE", "/appointments/appt-123", None),
        ("GET", "/home-visits", None),
        (
            "POST",
            "/home-visits",
            {
                "provider_name": "Home Care",
                "address": "123 Example Street",
                "emergency_confirmed_absent": True,
            },
        ),
        ("GET", "/home-visits/hv-123", None),
        ("GET", "/emergency/contacts", None),
        ("POST", "/emergency/contacts", {"name": "Alice", "phone": "9876543210"}),
        ("DELETE", "/emergency/contacts/ec-123", None),
        ("POST", "/emergency/notify-contact", {"user_consent_granted": True}),
        ("GET", "/api/assessments", None),
        (
            "POST",
            "/analyze-organ-symptoms",
            {"region_id": "chest", "primary_problem": "Mild ache", "save_to_history": True},
        ),
        ("DELETE", "/api/user-data", None),
        ("GET", "/api/hydration", None),
        ("POST", "/api/hydration/add", {"amount_ml": 250}),
        ("POST", "/api/hydration/goal", {"goal_ml": 2500}),
        ("POST", "/api/hydration/reset", None),
        ("GET", "/api/reports", None),
        ("POST", "/api/reports", {"title": "Lab", "original_text": "Hb 12.5 g/dL"}),
        ("DELETE", "/api/reports/rep-123", None),
        ("GET", "/api/medicines", None),
        ("POST", "/api/medicines", {"medicine_name": "Paracetamol 500mg"}),
        ("PUT", "/api/medicines/med-123", {"medicine_name": "Paracetamol 500mg"}),
        ("DELETE", "/api/medicines/med-123", None),
    ],
)
def test_private_endpoints_reject_unauthenticated_and_invalid_tokens(method, path, json_body):
    # No token
    resp_none = client.request(method, path, json=json_body)
    assert resp_none.status_code == 401, f"{method} {path} returned {resp_none.status_code}"
    assert "bearer" in resp_none.headers.get("www-authenticate", "").lower()

    # Forged / invalid token
    resp_bad = client.request(
        method,
        path,
        json=json_body,
        headers={"Authorization": "Bearer forged.invalid-token"},
    )
    assert resp_bad.status_code == 401, f"{method} {path} accepted forged token"


# ---------------- 2. AUTH & TOKEN HARDENING ----------------


def test_auth_validation_phone_login_and_duplicate_checks():
    # Invalid email
    assert (
        client.post(
            "/api/auth/register",
            json={"name": "Bad Email", "email": "not@.com", "password": "StrongPassword1"},
        ).status_code
        == 400
    )
    # Invalid phone
    assert (
        client.post(
            "/api/auth/register",
            json={"name": "Bad Phone", "email": "valid@example.com", "phone": "abc123", "password": "StrongPassword1"},
        ).status_code
        == 400
    )
    # Weak password (no uppercase / no digit)
    assert (
        client.post(
            "/api/auth/register",
            json={"name": "Weak Pw", "email": "weak@example.com", "password": "lowercaseonly"},
        ).status_code
        == 400
    )

    _, user, _ = _register_user("Alice Rao", "Alice.Rao@Example.com", "+91 98765-43210")
    assert user["email"] == "alice.rao@example.com"
    assert user["phone"] == "+919876543210"

    # Duplicate normalized phone rejected
    dup_phone = client.post(
        "/api/auth/register",
        json={"name": "Other", "email": "other@example.com", "phone": "+919876543210", "password": "StrongPassword1"},
    )
    assert dup_phone.status_code == 409

    # Login by normalized phone with spaces/dashes succeeds
    login_phone = client.post(
        "/api/auth/login",
        json={"identifier": "+91 98765 43210", "password": "SafePass123"},
    )
    assert login_phone.status_code == 200
    assert login_phone.json()["user"]["id"] == user["id"]

    # Unknown user returns generic 401
    unknown = client.post(
        "/api/auth/login",
        json={"identifier": "nobody@example.com", "password": "SafePass123"},
    )
    assert unknown.status_code == 401


def test_token_verification_edge_cases_and_deleted_user():
    headers, user, token = _register_user("Bob", "bob@example.com")
    assert client.get("/api/auth/me", headers=headers).status_code == 200

    # Wrong scheme
    assert client.get("/api/auth/me", headers={"Authorization": f"Basic {token}"}).status_code == 401
    # Extra segment
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}.extra"}).status_code == 401
    # Tampered signature
    payload_part, sig_part = token.split(".")
    flipped = ("A" if sig_part[0] != "A" else "B") + sig_part[1:]
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {payload_part}.{flipped}"}).status_code == 401

    now = int(time.time())
    # Expired token
    expired = _sign_custom_payload({"v": 1, "typ": "access", "sub": user["id"], "iat": now - 100, "exp": now - 1})
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401
    # Wrong typ
    wrong_typ = _sign_custom_payload({"v": 1, "typ": "refresh", "sub": user["id"], "iat": now, "exp": now + 60})
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {wrong_typ}"}).status_code == 401
    # Future iat
    future_iat = _sign_custom_payload({"v": 1, "typ": "access", "sub": user["id"], "iat": now + 600, "exp": now + 900})
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {future_iat}"}).status_code == 401
    # Excessive TTL
    long_ttl = _sign_custom_payload(
        {"v": 1, "typ": "access", "sub": user["id"], "iat": now, "exp": now + auth_module.TOKEN_TTL_SECONDS + 100}
    )
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {long_ttl}"}).status_code == 401
    # Boolean exp rejected
    bool_exp = _sign_custom_payload({"v": 1, "typ": "access", "sub": user["id"], "iat": now, "exp": True})
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {bool_exp}"}).status_code == 401

    # Deleted user token must be rejected even if cryptographically valid
    with db_module.get_conn() as conn:
        conn.execute("DELETE FROM users WHERE id = ?", (user["id"],))
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_password_hash_strength_and_legacy_compat():
    # New hashes use 600,000 iterations
    new_hash = auth_module.hash_password("StrongPassword1")
    assert new_hash.startswith("pbkdf2_sha256$600000$")
    assert auth_module.verify_password("StrongPassword1", new_hash) is True
    assert auth_module.verify_password("WrongPassword1", new_hash) is False

    # Legacy 120,000-iteration hash stays verifiable
    salt = secrets.token_bytes(16)
    legacy_digest = hashlib.pbkdf2_hmac("sha256", b"LegacyPass1", salt, 120_000)
    legacy_hash = f"pbkdf2_sha256$120000${salt.hex()}${legacy_digest.hex()}"
    assert auth_module.verify_password("LegacyPass1", legacy_hash) is True

    # Tampered iteration counts rejected safely
    bad_low = f"pbkdf2_sha256$1000${salt.hex()}${legacy_digest.hex()}"
    bad_high = f"pbkdf2_sha256$999999999${salt.hex()}${legacy_digest.hex()}"
    assert auth_module.verify_password("LegacyPass1", bad_low) is False
    assert auth_module.verify_password("LegacyPass1", bad_high) is False


def test_production_requires_strong_secret_key(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("SECRET_KEY", "too-short")
    assert auth_module.is_secret_key_configured() is False
    with pytest.raises(RuntimeError):
        auth_module.validate_auth_config()

    monkeypatch.setenv("SECRET_KEY", "x" * 32)
    assert auth_module.is_secret_key_configured() is True
    auth_module.validate_auth_config()


def test_auth_rate_limit(monkeypatch):
    monkeypatch.setenv("AUTH_RATE_LIMIT_PER_MIN", "3")
    auth_module.reset_rate_limits()
    for _ in range(3):
        r = client.post("/api/auth/login", json={"identifier": "nope@example.com", "password": "Password1"})
        assert r.status_code == 401
    blocked = client.post("/api/auth/login", json={"identifier": "nope@example.com", "password": "Password1"})
    assert blocked.status_code == 429


# ---------------- 3. CROSS-USER DATA ISOLATION & ANTI-SPOOFING ----------------


def test_full_cross_user_isolation_and_spoofing_ignored():
    hdr_a, user_a, _ = _register_user("Alice Private", "alice@example.com", "9876500001")
    hdr_b, user_b, _ = _register_user("Bob Other", "bob@example.com", "9876500002")

    # User A creates one record in every private health category
    appt_a = client.post(
        "/appointments",
        headers=hdr_a,
        json={"provider_name": "Alice Cardio Clinic", "specialty": "Cardiologist"},
    ).json()["appointment"]
    assert "user_id" not in appt_a

    hv_a = client.post(
        "/home-visits",
        headers=hdr_a,
        json={
            "provider_name": "Alice Home Nurse",
            "address": "11 Private Lane, Hyderabad",
            "emergency_confirmed_absent": True,
        },
    ).json()["home_visit"]
    assert "user_id" not in hv_a

    ec_a = client.post(
        "/emergency/contacts",
        headers=hdr_a,
        json={"name": "Alice Mom", "phone": "9999900001", "is_primary": True},
    ).json()["contact"]
    assert "user_id" not in ec_a

    client.post(
        "/analyze-organ-symptoms",
        headers=hdr_a,
        json={"region_id": "head", "primary_problem": "Alice migraine", "save_to_history": True},
    )

    client.post("/api/hydration/goal", headers=hdr_a, json={"goal_ml": 3000})
    client.post("/api/hydration/add", headers=hdr_a, json={"amount_ml": 750})

    rep_a = client.post(
        "/api/reports",
        headers=hdr_a,
        json={"title": "Alice CBC", "original_text": "Haemoglobin: 10.1 g/dL. Anemia noted."},
    ).json()["report"]
    assert "user_id" not in rep_a and "user_email" not in rep_a

    med_a = client.post(
        "/api/medicines",
        headers=hdr_a,
        json={"medicine_name": "Alice Telma 40", "dosage": "1 tab", "frequency_raw": "1-0-0"},
    ).json()["medicine"]
    assert "user_id" not in med_a and "user_email" not in med_a

    # User A logs consent by preparing an emergency message
    notif_a = client.post(
        "/emergency/notify-contact",
        headers=hdr_a,
        json={"contact_id": ec_a["id"], "user_consent_granted": True},
    )
    assert notif_a.status_code == 200
    assert "Alice Private" in notif_a.json()["prepared_message"]

    # User B tries to READ User A's records (including via spoofed user_email query param)
    assert client.get("/appointments", headers=hdr_b).json()["appointments"] == []
    assert client.get(f"/appointments/{appt_a['id']}", headers=hdr_b).status_code == 404
    assert client.get("/home-visits", headers=hdr_b).json()["home_visits"] == []
    assert client.get(f"/home-visits/{hv_a['id']}", headers=hdr_b).status_code == 404
    assert client.get("/emergency/contacts", headers=hdr_b).json()["contacts"] == []
    assert client.get("/api/assessments", headers=hdr_b).json()["assessments"] == []
    assert client.get("/api/hydration?user_email=alice@example.com", headers=hdr_b).json()["consumed_ml"] == 0
    assert client.get("/api/hydration?user_email=alice@example.com", headers=hdr_b).json()["goal_ml"] == 2000
    assert client.get("/api/reports?user_email=alice@example.com", headers=hdr_b).json()["reports"] == []
    assert client.get("/api/medicines?user_email=alice@example.com", headers=hdr_b).json()["medicines"] == []

    # User B tries to MODIFY User A's records (including via spoofed user_email body)
    assert (
        client.put(
            f"/api/medicines/{med_a['id']}",
            headers=hdr_b,
            json={"medicine_name": "TAMPERED", "user_email": "alice@example.com"},
        ).status_code
        == 404
    )
    client.post("/api/hydration/goal", headers=hdr_b, json={"goal_ml": 999, "user_email": "alice@example.com"})
    client.post("/api/hydration/add", headers=hdr_b, json={"amount_ml": 100, "user_email": "alice@example.com"})
    client.post("/api/hydration/reset?user_email=alice@example.com", headers=hdr_b)

    # User B adds a primary emergency contact — must NOT unset Alice's is_primary
    ec_b = client.post(
        "/emergency/contacts",
        headers=hdr_b,
        json={"name": "Bob Friend", "phone": "8888800002", "is_primary": True},
    ).json()["contact"]

    # User B cannot notify Alice's emergency contact
    assert (
        client.post(
            "/emergency/notify-contact",
            headers=hdr_b,
            json={"contact_id": ec_a["id"], "user_consent_granted": True},
        ).status_code
        == 404
    )

    # User B passing spoofed user_name must still emit Bob's verified account name
    notif_b = client.post(
        "/emergency/notify-contact",
        headers=hdr_b,
        json={"contact_id": ec_b["id"], "user_consent_granted": True, "user_name": "Alice Private"},
    )
    assert notif_b.status_code == 200
    assert "Bob Other" in notif_b.json()["prepared_message"]
    assert "Alice Private" not in notif_b.json()["prepared_message"]

    # User B tries to DELETE User A's records
    assert client.delete(f"/appointments/{appt_a['id']}", headers=hdr_b).status_code == 404
    assert client.delete(f"/emergency/contacts/{ec_a['id']}", headers=hdr_b).status_code == 404
    assert client.delete(f"/api/reports/{rep_a['id']}", headers=hdr_b).status_code == 404
    assert client.delete(f"/api/medicines/{med_a['id']}", headers=hdr_b).status_code == 404

    # User B clears ALL their own data — must NOT affect User A
    client.post("/api/reports", headers=hdr_b, json={"title": "Bob Lab", "original_text": "TSH: 2.0 mIU/L"})
    assert client.delete("/api/user-data", headers=hdr_b).status_code == 200
    assert client.get("/emergency/contacts", headers=hdr_b).json()["contacts"] == []
    assert client.get("/api/reports", headers=hdr_b).json()["reports"] == []

    # Confirm 100% of User A's data is intact and unchanged
    assert len(client.get("/appointments", headers=hdr_a).json()["appointments"]) == 1
    assert len(client.get("/home-visits", headers=hdr_a).json()["home_visits"]) == 1
    alice_contacts = client.get("/emergency/contacts", headers=hdr_a).json()["contacts"]
    assert len(alice_contacts) == 1 and alice_contacts[0]["is_primary"] == 1
    assert len(client.get("/api/assessments", headers=hdr_a).json()["assessments"]) == 1
    alice_hyd = client.get("/api/hydration", headers=hdr_a).json()
    assert alice_hyd["goal_ml"] == 3000 and alice_hyd["consumed_ml"] == 750
    assert len(client.get("/api/reports", headers=hdr_a).json()["reports"]) == 1
    alice_meds = client.get("/api/medicines", headers=hdr_a).json()["medicines"]
    assert len(alice_meds) == 1 and alice_meds[0]["medicine_name"] == "Alice Telma 40"

    # Confirm Alice's consent log row survived Bob's DELETE /api/user-data
    with db_module.get_conn() as conn:
        alice_consents = conn.execute(
            "SELECT COUNT(*) AS c FROM consent_logs WHERE user_id = ?", (user_a["id"],)
        ).fetchone()["c"]
        bob_consents = conn.execute(
            "SELECT COUNT(*) AS c FROM consent_logs WHERE user_id = ?", (user_b["id"],)
        ).fetchone()["c"]
    assert alice_consents == 1
    assert bob_consents == 0


# ---------------- 4. INPUT VALIDATION, HEADERS, UPLOADS & MIGRATION ----------------


def test_url_and_phone_validation_upload_limits_and_headers():
    headers, _, _ = _register_user("Carol", "carol@example.com")

    # Reject javascript: / data: booking_url on appointments and home visits
    assert (
        client.post(
            "/appointments",
            headers=headers,
            json={"provider_name": "Evil Clinic", "booking_url": "javascript:alert(1)"},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/home-visits",
            headers=headers,
            json={
                "provider_name": "Evil Home",
                "address": "123 Safe Street",
                "booking_url": "data:text/html,<script>alert(1)</script>",
                "emergency_confirmed_absent": True,
            },
        ).status_code
        == 422
    )
    # Reject malformed phone number in emergency contact
    assert (
        client.post(
            "/emergency/contacts",
            headers=headers,
            json={"name": "Bad Tel", "phone": "123;tel:evil"},
        ).status_code
        == 422
    )

    # Filename path traversal stripped and >10 MB rejected with 413
    doc = client.post(
        "/analyze-document",
        files={"file": ("../../etc/passwd.txt", b"hello", "text/plain")},
        data={"document_type": "note"},
    )
    assert doc.status_code == 200
    assert doc.json()["filename"] == "passwd.txt"

    oversized = client.post(
        "/analyze-document",
        files={"file": ("big.txt", b"a" * (10 * 1024 * 1024 + 10), "text/plain")},
        data={"document_type": "note"},
    )
    assert oversized.status_code == 413

    # Security headers & no-store on private routes
    priv = client.get("/appointments", headers=headers)
    assert priv.headers.get("x-content-type-options") == "nosniff"
    assert priv.headers.get("x-frame-options") == "DENY"
    assert priv.headers.get("referrer-policy") == "no-referrer"
    assert "no-store" in priv.headers.get("cache-control", "")


def test_legacy_sqlite_migration_preserves_data_without_leaking(monkeypatch):
    legacy_file = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
    legacy_file.close()
    try:
        conn = sqlite3.connect(legacy_file.name)
        conn.executescript(
            """
            CREATE TABLE users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                phone TEXT DEFAULT '',
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE assessment_history (
                id TEXT PRIMARY KEY,
                region_id TEXT NOT NULL,
                organ_id TEXT DEFAULT '',
                organ_name TEXT DEFAULT '',
                urgency_level TEXT NOT NULL,
                recommended_specialty TEXT DEFAULT '',
                summary_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE hydration_logs (
                id TEXT PRIMARY KEY,
                user_email TEXT NOT NULL DEFAULT 'default',
                date_str TEXT NOT NULL,
                amount_ml INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE user_preferences (
                user_email TEXT PRIMARY KEY,
                hydration_goal_ml INTEGER NOT NULL DEFAULT 2000,
                skin_tone TEXT NOT NULL DEFAULT 'medium',
                updated_at TEXT NOT NULL
            );
            INSERT INTO users VALUES ('usr-legacy-1', 'Legacy User', 'legacy@example.com', '', 'hash', '2026-01-01T00:00:00Z');
            INSERT INTO assessment_history VALUES ('asmt-orphan', 'chest', 'heart', 'Heart', 'MONITOR', 'Cardiologist', '{}', '2026-01-01T00:00:00Z');
            INSERT INTO hydration_logs VALUES ('hyd-match', 'legacy@example.com', '2026-01-01', 500, '2026-01-01T00:00:00Z');
            INSERT INTO hydration_logs VALUES ('hyd-orphan', 'default', '2026-01-01', 250, '2026-01-01T00:00:00Z');
            INSERT INTO user_preferences VALUES ('legacy@example.com', 2800, 'medium', '2026-01-01T00:00:00Z');
            INSERT INTO user_preferences VALUES ('default', 1800, 'dark', '2026-01-01T00:00:00Z');
            """
        )
        conn.commit()
        conn.close()

        monkeypatch.setenv("DB_PATH", legacy_file.name)
        db_module.init_db()

        conn = sqlite3.connect(legacy_file.name)
        conn.row_factory = sqlite3.Row
        assert conn.execute("SELECT COUNT(*) FROM assessment_history").fetchone()[0] == 1
        assert conn.execute("SELECT user_id FROM assessment_history WHERE id='asmt-orphan'").fetchone()["user_id"] is None
        assert conn.execute("SELECT user_id FROM hydration_logs WHERE id='hyd-match'").fetchone()["user_id"] == "usr-legacy-1"
        assert conn.execute("SELECT user_id FROM hydration_logs WHERE id='hyd-orphan'").fetchone()["user_id"] is None
        assert conn.execute("SELECT hydration_goal_ml FROM user_preferences WHERE user_id='usr-legacy-1'").fetchone()[0] == 2800
        # Unmatched default row preserved in user_preferences_legacy
        assert conn.execute("SELECT COUNT(*) FROM user_preferences_legacy").fetchone()[0] == 2
        conn.close()

        # Unowned legacy row must NEVER be returned to an authenticated user
        assert db_module.list_assessments("usr-legacy-1") == []
    finally:
        Path(legacy_file.name).unlink(missing_ok=True)


def test_postgres_sql_translator_and_url_helpers():
    sql = "SELECT * FROM t WHERE note = 'why?' AND pct = '50%' AND user_id = ? AND x = 'it''s ? ok'"
    translated = db_module._translate_qmark_sql(sql)
    assert translated == "SELECT * FROM t WHERE note = 'why?' AND pct = '50%%' AND user_id = %s AND x = 'it''s ? ok'"

    # Remote Postgres URL enforces sslmode=require and disables server-side prepared statements
    kw = db_module._pg_connect_kwargs("postgresql://user:pass@aws-0-ap-south-1.pooler.supabase.com:6543/postgres")
    assert kw["prepare_threshold"] is None
    assert kw["sslmode"] == "require"

    # Webhook SSRF / scheme safety
    assert care_router._is_safe_webhook_url("https://hooks.example.com/notify") is True
    assert care_router._is_safe_webhook_url("http://evil.example.com/notify") is False
    assert care_router._is_safe_webhook_url("https://user:pass@hooks.example.com/notify") is False

    # Provider URL sanitizer
    assert providers_router._safe_http_url("javascript:alert(1)") == ""
    assert providers_router._safe_http_url("https://hospital.example.com") == "https://hospital.example.com"

    # Gemini model name validation blocks path traversal
    assert ai_service._GEMINI_MODEL_RE.match("gemini-2.0-flash") is not None
    assert ai_service._GEMINI_MODEL_RE.match("../../evil?x=1") is None


def test_cors_origins_normalization_and_production_preflight_and_500_headers():
    import subprocess

    # Trailing slashes normalized, wildcards ignored
    parsed = app_module._parse_cors_origins(
        "https://chingu-ai.vercel.app/, *, http://localhost:5173/ , "
    )
    assert parsed == ["https://chingu-ai.vercel.app", "http://localhost:5173"]

    # Fresh subprocess with production-like CORS_ORIGINS (including accidental trailing slash)
    # ensures preflight OPTIONS, /health, and unhandled 500 errors keep strict CORS + security headers.
    script = """
import os, sys
sys.path.insert(0, os.environ["TEST_BACKEND_DIR"])
os.environ["CORS_ORIGINS"] = "https://chingu-ai.vercel.app/,*"
os.environ["RENDER"] = "true"
os.environ["SECRET_KEY"] = "prod-cors-test-key-must-be-at-least-32-chars"
from fastapi.testclient import TestClient
import main, auth

prod_origin = "https://chingu-ai.vercel.app"
evil_origin = "https://evil.example.com"
client = TestClient(main.app, raise_server_exceptions=False)

# 1. OPTIONS preflight for production origin succeeds
pre = client.options(
    "/api/auth/login",
    headers={
        "Origin": prod_origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,authorization",
    },
)
assert pre.status_code == 200, (pre.status_code, pre.text)
assert pre.headers.get("access-control-allow-origin") == prod_origin
assert "POST" in pre.headers.get("access-control-allow-methods", "")
assert "OPTIONS" in pre.headers.get("access-control-allow-methods", "")
allow_hdrs = pre.headers.get("access-control-allow-headers", "").lower()
assert "authorization" in allow_hdrs and "content-type" in allow_hdrs

# 2. Untrusted origin is rejected on preflight
bad_pre = client.options(
    "/api/auth/login",
    headers={
        "Origin": evil_origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
    },
)
assert bad_pre.headers.get("access-control-allow-origin") is None

# 3. GET /health succeeds with exact production CORS header
health = client.get("/health", headers={"Origin": prod_origin})
assert health.status_code == 200
assert health.json()["status"] == "healthy"
assert health.headers.get("access-control-allow-origin") == prod_origin
assert health.headers.get("access-control-allow-credentials") is None

# 4. Simulated unhandled 500 still carries safe generic body, security headers, and strict CORS
def boom():
    raise RuntimeError("simulated db failure")

auth.get_conn = boom
err_ok = client.post(
    "/api/auth/login",
    headers={"Origin": prod_origin},
    json={"identifier": "user@example.com", "password": "Password1"},
)
assert err_ok.status_code == 500
err_body = err_ok.json()
assert err_body.get("detail") == "An internal server error occurred."
assert err_body.get("request_id")
assert err_ok.headers.get("x-request-id") == err_body["request_id"]
assert err_ok.headers.get("access-control-allow-origin") == prod_origin
assert err_ok.headers.get("x-content-type-options") == "nosniff"
assert err_ok.headers.get("x-frame-options") == "DENY"
assert err_ok.headers.get("referrer-policy") == "no-referrer"
assert "no-store" in err_ok.headers.get("cache-control", "")

# Correlation ID header is propagated and sanitized against newline injection
req_corr = client.post(
    "/api/auth/login",
    headers={"Origin": prod_origin, "X-Request-ID": "req-probe-123"},
    json={"identifier": "user@example.com", "password": "Password1"},
)
assert req_corr.status_code == 500
assert req_corr.json()["request_id"] == "req-probe-123"
assert req_corr.headers.get("x-request-id") == "req-probe-123"

err_evil = client.post(
    "/api/auth/login",
    headers={"Origin": evil_origin},
    json={"identifier": "user@example.com", "password": "Password1"},
)
assert err_evil.status_code == 500
assert err_evil.headers.get("access-control-allow-origin") is None
print("PRODUCTION_CORS_CHECK_OK")
"""
    env = dict(os.environ)
    env["TEST_BACKEND_DIR"] = str(BACKEND_DIR)
    proc = subprocess.run(
        [sys.executable, "-c", script],
        capture_output=True,
        text=True,
        env=env,
        timeout=30,
    )
    assert proc.returncode == 0, f"stdout:\n{proc.stdout}\nstderr:\n{proc.stderr}"
    assert "PRODUCTION_CORS_CHECK_OK" in proc.stdout


def test_postgres_requirements_url_normalization_and_log_redaction(monkeypatch, caplog):
    import logging

    # 1. requirements.txt must NOT exclude Python 3.14 (Render default runtime)
    req_text = (BACKEND_DIR / "requirements.txt").read_text(encoding="utf-8")
    assert "psycopg[binary]>=3.3.0" in req_text
    assert "python_version < '3.14'" not in req_text

    # 2. _normalize_pg_url converts postgres://, strips ORM params, keeps valid libpq params
    raw = (
        "postgres://postgres.projref:sec%40ret@aws-0-ap-south-1.pooler.supabase.com:6543/postgres"
        "?sslmode=require&pgbouncer=true&connection_limit=1&pool_timeout=20&supa=base-pooler.x&schema=public"
    )
    norm = db_module._normalize_pg_url(raw)
    assert norm == "postgresql://postgres.projref:sec%40ret@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require"
    query_part = norm.split("?", 1)[1]
    for bad_param in ("pgbouncer", "connection_limit", "pool_timeout", "supa", "schema"):
        assert bad_param not in query_part
    # Valid URL without ORM params is untouched; uppercase SSLMODE is detected safely
    clean_url = "postgresql://postgres.projref:pass@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require"
    assert db_module._normalize_pg_url(clean_url) == clean_url
    assert "sslmode" not in db_module._pg_connect_kwargs(
        "postgresql://postgres.projref:pass@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?SSLMODE=require"
    )

    # 3. _check_postgres_startup_config warns safely on direct Supabase host without leaking URL/credentials
    monkeypatch.setenv("DATABASE_URL", "postgresql://postgres:TopSecretPw123@db.myprojref.supabase.co:5432/postgres?schema=custom")
    with caplog.at_level(logging.WARNING, logger="chingu.db"):
        db_module._check_postgres_startup_config()
    combined = "\n".join(rec.getMessage() for rec in caplog.records)
    assert "TopSecretPw123" not in combined
    assert "myprojref" not in combined
    assert "postgresql://" not in combined

    # 4. Log redactor scrubs database URIs, password=, Bearer tokens, emails, and SECRET_KEY
    monkeypatch.setenv("SECRET_KEY", "super-secret-signing-value-1234567890")
    redacted = app_module._redact_sensitive_log_text(
        "err connecting to postgresql://user:TopSecretPw123@host:6543/db password='PwValue99' "
        "email=alice@example.com with Bearer abc.def-123 key=super-secret-signing-value-1234567890"
    )
    assert "TopSecretPw123" not in redacted
    assert "PwValue99" not in redacted
    assert "alice@example.com" not in redacted
    assert "abc.def-123" not in redacted
    assert "super-secret-signing-value-1234567890" not in redacted
    assert "[REDACTED_DATABASE_URL]" in redacted
    assert "[REDACTED_EMAIL]" in redacted
    assert "Bearer [REDACTED]" in redacted

    # 5. DB exception classifier emits accurate safe hints without leaking credentials
    class FakePgErr(Exception):
        def __init__(self, msg, sqlstate=""):
            super().__init__(msg)
            self.sqlstate = sqlstate

    assert "postgres.<project-ref>" in (db_module.classify_db_exception(FakePgErr("FATAL: Tenant or user not found")) or "")
    assert "users" in (db_module.classify_db_exception(FakePgErr("relation \"users\" does not exist", "42P01")) or "")
    assert "password" in (db_module.classify_db_exception(FakePgErr("password authentication failed", "28P01")) or "").lower()
    assert "unsupported" in (db_module.classify_db_exception(FakePgErr("invalid URI query parameter: \"supa\"")) or "").lower()
    assert "prepare_threshold=None" in (db_module.classify_db_exception(FakePgErr("prepared statement \"s1\" already exists", "42P05")) or "")


def test_postgres_auth_flow_via_compat_wrapper_and_closed_conn_rollback(monkeypatch):
    # Simulate a PostgreSQL dict_row connection through _PgCompatConn + auth routes
    # to confirm `?` -> `%s` translation, parameter counts, password hashing, and JWT auth.
    users_store: dict[str, dict] = {}
    executed_sql: list[tuple[str, tuple]] = []

    class FakePgCursor:
        def __init__(self, row=None, rowcount=1):
            self._row = row
            self.rowcount = rowcount

        def fetchone(self):
            return self._row

    class FakePgConn:
        closed = False

        def execute(self, sql: str, params=()):
            executed_sql.append((sql, params))
            assert "?" not in sql, f"Untranslated placeholder in SQL: {sql}"
            assert sql.count("%s") == len(params), f"Param mismatch: {sql} vs {params}"
            s_low = " ".join(sql.lower().split())
            if s_low.startswith("select id from users where lower(email) = %s"):
                email = params[0]
                hit = next((u for u in users_store.values() if u["email"].lower() == email), None)
                return FakePgCursor({"id": hit["id"]} if hit else None)
            if s_low.startswith("select id from users where phone != '' and phone = %s"):
                phone = params[0]
                hit = next((u for u in users_store.values() if u["phone"] and u["phone"] == phone), None)
                return FakePgCursor({"id": hit["id"]} if hit else None)
            if s_low.startswith("insert into users"):
                uid, name, email, phone, pw_hash, created_at = params
                users_store[uid] = {
                    "id": uid,
                    "name": name,
                    "email": email,
                    "phone": phone,
                    "password_hash": pw_hash,
                    "created_at": created_at,
                }
                return FakePgCursor(None)
            if "from users where lower(email) = %s or" in s_low:
                ident_email, ident_phone = params
                hit = next(
                    (
                        u for u in users_store.values()
                        if u["email"].lower() == ident_email or (u["phone"] and u["phone"] == ident_phone)
                    ),
                    None,
                )
                return FakePgCursor(dict(hit) if hit else None)
            if "from users where lower(email) = %s limit 1" in s_low:
                ident_email = params[0]
                hit = next((u for u in users_store.values() if u["email"].lower() == ident_email), None)
                return FakePgCursor(dict(hit) if hit else None)
            if s_low.startswith("select id, name, email, phone, session_version from users where id = %s"):
                hit = users_store.get(params[0])
                if not hit:
                    return FakePgCursor(None)
                return FakePgCursor({k: hit.get(k, 0) for k in ("id", "name", "email", "phone", "session_version")})
            if s_low.startswith("select id, name, email, phone from users where id = %s"):
                hit = users_store.get(params[0])
                if not hit:
                    return FakePgCursor(None)
                return FakePgCursor({k: hit[k] for k in ("id", "name", "email", "phone")})
            raise AssertionError(f"Unexpected SQL: {sql}")

        def commit(self):
            pass

        def rollback(self):
            pass

        def close(self):
            self.closed = True

    from contextlib import contextmanager

    @contextmanager
    def fake_pg_get_conn():
        yield db_module._PgCompatConn(FakePgConn())

    monkeypatch.setattr(auth_module, "get_conn", fake_pg_get_conn)

    reg = client.post(
        "/api/auth/register",
        json={"name": "Pg User", "email": "pguser@example.com", "phone": "9876543211", "password": "StrongPassword1"},
    )
    assert reg.status_code == 200, reg.text
    token = reg.json()["access_token"]

    # Duplicate rejected
    dup = client.post(
        "/api/auth/register",
        json={"name": "Pg Dup", "email": "pguser@example.com", "password": "StrongPassword1"},
    )
    assert dup.status_code == 409

    # Wrong password rejected
    bad = client.post("/api/auth/login", json={"identifier": "pguser@example.com", "password": "WrongPassword9"})
    assert bad.status_code == 401

    # Nonexistent account rejected (401, not 500)
    missing = client.post("/api/auth/login", json={"identifier": "nobody-pg@example.com", "password": "WrongPassword9"})
    assert missing.status_code == 401

    # Valid login + /me succeed
    ok = client.post("/api/auth/login", json={"identifier": "pguser@example.com", "password": "StrongPassword1"})
    assert ok.status_code == 200
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["user"]["email"] == "pguser@example.com"
    assert len(executed_sql) >= 5

    # Verify rollback failure on broken psycopg connection never masks the root exception
    import types

    class BrokenPgConn:
        closed = False

        def rollback(self):
            raise RuntimeError("connection already dead")

        def close(self):
            raise RuntimeError("close failed")

    fake_psycopg = types.SimpleNamespace(
        connect=lambda *a, **kw: BrokenPgConn(),
        rows=types.SimpleNamespace(dict_row=object()),
    )
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:pass@localhost:5432/db")
    monkeypatch.setitem(sys.modules, "psycopg", fake_psycopg)
    monkeypatch.setitem(sys.modules, "psycopg.rows", fake_psycopg.rows)

    with pytest.raises(ValueError, match="root query error"):
        with db_module.get_conn():
            raise ValueError("root query error")


def test_password_reset_flow_security_and_session_invalidation(monkeypatch):
    from datetime import datetime, timedelta, timezone
    from urllib.parse import parse_qs, urlparse
    import re

    # 1. Migration 003 exists with default-deny RLS and revoked client grants
    mig3 = BACKEND_DIR / "migrations" / "003_password_reset_and_session_version.sql"
    assert mig3.exists()
    sql3 = mig3.read_text(encoding="utf-8")
    assert "ENABLE ROW LEVEL SECURITY" in sql3
    assert "REVOKE ALL ON TABLE password_reset_tokens" in sql3
    assert "session_version" in sql3

    # 2. Without email config, status is honestly False and forgot-password returns 503
    monkeypatch.delenv("RESEND_API_KEY", raising=False)
    monkeypatch.delenv("EMAIL_FROM", raising=False)
    monkeypatch.delenv("FRONTEND_URL", raising=False)
    st = client.get("/api/auth/password-reset-status")
    assert st.status_code == 200
    assert st.json()["email_delivery_configured"] is False
    unconf = client.post("/api/auth/forgot-password", json={"email": "alice@example.com"})
    assert unconf.status_code == 503

    # 3. Configure Resend mock (never sends real emails)
    monkeypatch.setenv("RESEND_API_KEY", "test-resend-key-not-real")
    monkeypatch.setenv("EMAIL_FROM", "Chingu.AI <no-reply@example.com>")
    monkeypatch.setenv("FRONTEND_URL", "https://chingu-ai.vercel.app")
    assert client.get("/api/auth/password-reset-status").json()["email_delivery_configured"] is True

    sent_emails: list[dict] = []

    class FakeResp:
        status_code = 200

    def fake_post(url, headers=None, json=None, timeout=None):
        assert url == "https://api.resend.com/emails"
        sent_emails.append(json)
        return FakeResp()

    monkeypatch.setattr(auth_module.httpx, "post", fake_post)

    # Register two users to verify cross-user isolation
    hdr_a, user_a, token_a_old = _register_user("Alice Reset", "alice.reset@example.com", "9876511111", "OldPass123")
    hdr_b, user_b, token_b = _register_user("Bob Keep", "bob.keep@example.com", "9876522222", "BobPass123")

    # Unknown email returns identical generic message and sends NO email
    unknown_res = client.post("/api/auth/forgot-password", json={"email": "nobody@example.com"})
    assert unknown_res.status_code == 200
    assert sent_emails == []

    # Valid email returns IDENTICAL message, never exposes token in response
    valid_res = client.post("/api/auth/forgot-password", json={"email": "Alice.Reset@Example.com"})
    assert valid_res.status_code == 200
    assert valid_res.json() == unknown_res.json()
    assert len(sent_emails) == 1
    assert "reset_token=" not in str(valid_res.json())

    # Extract reset token from email body and verify ONLY SHA-256 hash is stored in DB
    m = re.search(r"https://chingu-ai\.vercel\.app/\?reset_token=([A-Za-z0-9_\-]+)", sent_emails[0]["text"])
    assert m is not None
    raw_token_1 = m.group(1)
    assert "reset_token=[REDACTED]" in db_module.redact_sensitive_text(sent_emails[0]["text"])
    assert raw_token_1 not in db_module.redact_sensitive_text(sent_emails[0]["text"])

    with db_module.get_conn() as conn:
        rows = conn.execute("SELECT token_hash, user_id, used_at FROM password_reset_tokens").fetchall()
    assert len(rows) == 1
    assert rows[0]["token_hash"] != raw_token_1
    assert rows[0]["token_hash"] == auth_module._hash_reset_token(raw_token_1)
    assert rows[0]["user_id"] == user_a["id"]
    assert rows[0]["used_at"] is None

    # Requesting a second token invalidates the first unused token
    client.post("/api/auth/forgot-password", json={"email": "alice.reset@example.com"})
    assert len(sent_emails) == 2
    m2 = re.search(r"reset_token=([A-Za-z0-9_\-]+)", sent_emails[1]["text"])
    raw_token_2 = m2.group(1)
    assert raw_token_2 != raw_token_1

    superseded = client.post(
        "/api/auth/reset-password",
        json={"token": raw_token_1, "new_password": "NewPass123", "confirm_password": "NewPass123"},
    )
    assert superseded.status_code == 400

    # Password mismatch and weak password rejected safely
    assert (
        client.post(
            "/api/auth/reset-password",
            json={"token": raw_token_2, "new_password": "NewPass123", "confirm_password": "OtherPass123"},
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/auth/reset-password",
            json={"token": raw_token_2, "new_password": "weakpassword", "confirm_password": "weakpassword"},
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/auth/reset-password",
            json={"token": "not-a-real-reset-token-123456", "new_password": "NewPass123", "confirm_password": "NewPass123"},
        ).status_code
        == 400
    )

    # Expired token rejected
    with db_module.get_conn() as conn:
        past_iso = (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()
        conn.execute(
            "INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, used_at, created_at) VALUES (?, ?, ?, NULL, ?)",
            (auth_module._hash_reset_token("expired-token-sample-123456789"), user_a["id"], past_iso, past_iso),
        )
    assert (
        client.post(
            "/api/auth/reset-password",
            json={"token": "expired-token-sample-123456789", "new_password": "NewPass123", "confirm_password": "NewPass123"},
        ).status_code
        == 400
    )

    # Successful password reset
    ok_reset = client.post(
        "/api/auth/reset-password",
        json={"token": raw_token_2, "new_password": "NewPass456", "confirm_password": "NewPass456"},
    )
    assert ok_reset.status_code == 200
    assert ok_reset.json()["reset"] is True

    # Reused token must fail
    reused = client.post(
        "/api/auth/reset-password",
        json={"token": raw_token_2, "new_password": "AnotherPass7", "confirm_password": "AnotherPass7"},
    )
    assert reused.status_code == 400

    # Old password fails, old session token is immediately invalidated (session_version bumped!)
    assert client.post("/api/auth/login", json={"identifier": "alice.reset@example.com", "password": "OldPass123"}).status_code == 401
    assert client.get("/api/auth/me", headers=hdr_a).status_code == 401

    # Bob's password and active session MUST remain untouched
    assert client.get("/api/auth/me", headers=hdr_b).status_code == 200

    # New password logs in cleanly and new token works
    new_login = client.post("/api/auth/login", json={"identifier": "alice.reset@example.com", "password": "NewPass456"})
    assert new_login.status_code == 200
    new_hdr = {"Authorization": f"Bearer {new_login.json()['access_token']}"}
    assert client.get("/api/auth/me", headers=new_hdr).status_code == 200

    # Rate limit on forgot-password triggers 429 after 5 per email in 15 min window
    auth_module.reset_rate_limits()
    for _ in range(5):
        r = client.post("/api/auth/forgot-password", json={"email": "ratelimit@example.com"})
        assert r.status_code == 200
    assert client.post("/api/auth/forgot-password", json={"email": "ratelimit@example.com"}).status_code == 429
