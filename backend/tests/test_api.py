import os
import sys
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

# Use a temporary isolated SQLite DB for tests so user data is never polluted
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["DB_PATH"] = _tmp_db.name
os.environ["SECRET_KEY"] = "test-secret-key-at-least-32-chars-long-0123456789"
os.environ["GEMINI_API_KEY"] = ""
os.environ["EMERGENCY_WEBHOOK_URL"] = ""

import auth as auth_module  # noqa: E402
import main as app_module  # noqa: E402
from database import USER_SCOPED_TABLES, get_conn, init_db  # noqa: E402

init_db()
client = TestClient(app_module.app)


def _wipe_temp_test_db():
    with get_conn() as conn:
        for tbl in USER_SCOPED_TABLES:
            conn.execute(f"DELETE FROM {tbl}")
        conn.execute("DELETE FROM users")


def _register_and_headers(email: str = "test@hm.ai", name: str = "Test User", phone: str = "9876543210"):
    res = client.post(
        "/api/auth/register",
        json={
            "name": name,
            "email": email,
            "phone": phone,
            "password": "StrongPassword1",
        },
    )
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}, res.json()["user"], token


@pytest.fixture(autouse=True)
def clean_db():
    os.environ["DB_PATH"] = _tmp_db.name
    init_db()
    auth_module.reset_rate_limits()
    _wipe_temp_test_db()
    yield


def test_root_and_health():
    r = client.get("/")
    assert r.status_code == 200
    assert r.json()["status"] == "running"

    h = client.get("/health")
    assert h.status_code == 200
    body = h.json()
    assert body["status"] == "healthy"
    assert body["emergency_screening"] == "deterministic_rules_v2"
    assert body["ai_mode"] == "clinical_knowledge_base"
    assert body["auth_secret_configured"] is True


def test_existing_endpoints_preserved():
    c = client.post("/chat", json={"message": "How do I stay healthy?"})
    assert c.status_code == 200
    assert "reply" in c.json()

    s = client.post(
        "/analyze-symptoms",
        json={"symptoms": "Mild headache", "age": 28, "gender": "Female", "duration": "2 days"},
    )
    assert s.status_code == 200
    assert s.json()["urgency"] == "ROUTINE"

    # Both report_text and legacy reports key must succeed
    r1 = client.post("/analyze-report", json={"report_text": "HbA1c 7.4% FBS 132 mg/dL"})
    assert r1.status_code == 200
    assert len(r1.json()["flagged_notes"]) >= 1

    r2 = client.post("/analyze-report", json={"reports": "Hemoglobin 10.8 g/dL"})
    assert r2.status_code == 200
    assert len(r2.json()["flagged_notes"]) >= 1

    m = client.post(
        "/organize-medicine",
        json={"medicine_name": "Tab. Telma 40mg", "dosage": "1 tablet", "frequency": "1-0-0", "instructions": "Morning"},
    )
    assert m.status_code == 200
    assert "Telma" in m.json()["organized_text"]

    doc = client.post(
        "/analyze-document",
        files={"file": ("note.txt", b"Patient prescription sample", "text/plain")},
        data={"document_type": "prescription"},
    )
    assert doc.status_code == 200
    assert doc.json()["filename"] == "note.txt"


def test_anatomy_regions_endpoint():
    r = client.get("/api/anatomy/regions")
    assert r.status_code == 200
    data = r.json()
    ids = {reg["id"] for reg in data["regions"]}
    for required in [
        "head",
        "neck",
        "chest",
        "abdomen",
        "pelvis",
        "back",
        "left_arm",
        "right_arm",
        "left_hand",
        "right_hand",
        "left_leg",
        "right_leg",
        "left_foot",
        "right_foot",
    ]:
        assert required in ids

    chest = client.get("/api/anatomy/regions/chest")
    assert chest.status_code == 200
    organ_ids = {o["id"] for o in chest.json()["region"]["organs"]}
    assert {"heart", "right_lung", "left_lung", "ribs", "breast_tissue"}.issubset(organ_ids)

    missing = client.get("/api/anatomy/regions/nonexistent")
    assert missing.status_code == 404


def test_emergency_screening_deterministic_rules():
    em1 = client.post("/emergency-screening", json={"text": "Severe chest pain and shortness of breath"})
    assert em1.status_code == 200
    assert em1.json()["is_emergency"] is True
    assert em1.json()["block_routine_booking"] is True
    assert em1.json()["emergency_numbers"]["national_emergency"] == "112"

    em2 = client.post("/emergency-screening", json={"red_flags": ["facial_drooping", "weakness_or_speech"]})
    assert em2.status_code == 200
    assert em2.json()["is_emergency"] is True

    safe = client.post("/emergency-screening", json={"text": "Mild knee soreness after walking"})
    assert safe.status_code == 200
    assert safe.json()["is_emergency"] is False


def test_organ_symptom_assessment_and_emergency_override():
    headers, _, _ = _register_and_headers()

    # Non-emergency assessment saved to history (requires auth)
    r = client.post(
        "/analyze-organ-symptoms",
        headers=headers,
        json={
            "region_id": "abdomen",
            "organ_id": "stomach",
            "primary_problem": "Mild acidity after spicy meal",
            "pain_type": "Burning",
            "duration": "1–2 days",
            "severity": 3,
            "pattern": "occasional",
            "save_to_history": True,
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert body["selected_area"] == "Stomach"
    assert body["recommended_specialty"] == "Gastroenterologist"
    assert body["urgency_level"] in ("MONITOR", "CONSULTATION", "URGENT_ASSESSMENT")
    assert len(body["possible_causes"]) >= 2

    hist = client.get("/api/assessments", headers=headers)
    assert hist.status_code == 200
    assert len(hist.json()["assessments"]) == 1

    # Emergency override must immediately flag EMERGENCY even without saving/auth
    er = client.post(
        "/analyze-organ-symptoms",
        json={
            "region_id": "chest",
            "organ_id": "heart",
            "primary_problem": "Crushing chest pressure spreading to left arm",
            "severity": 9,
            "save_to_history": False,
        },
    )
    assert er.status_code == 200
    assert er.json()["urgency_level"] == "EMERGENCY"
    assert er.json()["emergency_alert"]["is_emergency"] is True


def test_appointments_crud_lifecycle():
    headers, _, _ = _register_and_headers()

    create = client.post(
        "/appointments",
        headers=headers,
        json={
            "provider_name": "Sample Verified Clinic",
            "specialty": "Cardiologist",
            "status": "booking_page_opened",
            "booking_url": "https://www.practo.com/",
        },
    )
    assert create.status_code == 200
    appt_id = create.json()["appointment"]["id"]

    fetched = client.get(f"/appointments/{appt_id}", headers=headers)
    assert fetched.status_code == 200
    assert fetched.json()["appointment"]["status"] == "booking_page_opened"

    listed = client.get("/appointments", headers=headers)
    assert len(listed.json()["appointments"]) == 1

    deleted = client.delete(f"/appointments/{appt_id}", headers=headers)
    assert deleted.status_code == 200
    assert client.get(f"/appointments/{appt_id}", headers=headers).status_code == 404


def test_home_visits_emergency_guardrail():
    headers, _, _ = _register_and_headers()

    # Must refuse if user hasn't confirmed no emergencies
    bad = client.post(
        "/home-visits",
        headers=headers,
        json={
            "provider_name": "Portea Medical",
            "address": "123 Main Road, Hyderabad 500034",
            "emergency_confirmed_absent": False,
        },
    )
    assert bad.status_code == 400

    ok = client.post(
        "/home-visits",
        headers=headers,
        json={
            "provider_name": "Portea Medical",
            "address": "123 Main Road, Hyderabad 500034",
            "emergency_confirmed_absent": True,
        },
    )
    assert ok.status_code == 200
    assert ok.json()["confirmed_by_provider"] is False

    dirs = client.get("/home-visits/providers", params={"location": "Hyderabad"})
    assert dirs.status_code == 200
    assert len(dirs.json()["providers"]) >= 1


def test_emergency_contacts_and_honest_notify():
    headers, _, _ = _register_and_headers(name="Rithika")

    add = client.post(
        "/emergency/contacts",
        headers=headers,
        json={
            "name": "Priya",
            "relationship": "Sister",
            "phone": "9876543210",
            "is_primary": True,
        },
    )
    assert add.status_code == 200
    cid = add.json()["contact"]["id"]

    # Must require explicit consent
    denied = client.post(
        "/emergency/notify-contact",
        headers=headers,
        json={"contact_id": cid, "user_consent_granted": False},
    )
    assert denied.status_code == 400

    # Without SMS webhook configured, MUST report delivered=False honestly
    ok = client.post(
        "/emergency/notify-contact",
        headers=headers,
        json={
            "contact_id": cid,
            "user_consent_granted": True,
            "include_location": True,
            "latitude": 17.385,
            "longitude": 78.4867,
            "user_name": "Rithika",
        },
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["delivered"] is False
    assert body["delivery_method"] == "user_action_required"
    assert "maps.google.com" in body["prepared_message"]
    assert "Rithika" in body["prepared_message"]


def test_providers_location_required_and_availability():
    resp = client.get("/doctors/nearby")
    assert resp.status_code == 200
    assert resp.json()["status"] == "location_required"
    assert len(resp.json()["external_search_links"]) >= 2

    avail = client.get("/doctors/osm-node-1/availability")
    assert avail.status_code == 200
    assert avail.json()["live_slots_supported"] is False


def test_hydration_add_goal_and_reset():
    headers, _, _ = _register_and_headers()

    g = client.post("/api/hydration/goal", headers=headers, json={"goal_ml": 2500, "user_email": "test@hm.ai"})
    assert g.status_code == 200
    assert g.json()["goal_ml"] == 2500

    a = client.post("/api/hydration/add", headers=headers, json={"amount_ml": 500, "user_email": "test@hm.ai"})
    assert a.status_code == 200
    assert a.json()["consumed_ml"] == 500
    assert a.json()["remaining_ml"] == 2000
    assert a.json()["percent"] == 20
    assert len(a.json()["history_7d"]) == 7

    r = client.post("/api/hydration/reset", headers=headers)
    assert r.status_code == 200
    assert r.json()["consumed_ml"] == 0


def test_plain_language_reports_and_uncertain_ocr():
    headers, _, _ = _register_and_headers()

    ok = client.post(
        "/api/reports",
        headers=headers,
        json={
            "title": "CBC Check",
            "category": "Lab Report",
            "original_text": "Haemoglobin: 10.2 g/dL. TSH: 2.4 mIU/L. Mild anemia noted.",
        },
    )
    assert ok.status_code == 200
    rep = ok.json()["report"]
    assert rep["ocr_uncertain"] is False
    assert any(f["status"] == "LOW" and "Haemoglobin" in f["name"] for f in rep["findings"])
    assert any(f["status"] == "NORMAL" and "TSH" in f["name"] for f in rep["findings"])
    assert len(rep["terms_explained"]) >= 2
    assert len(rep["questions_for_doctor"]) >= 3

    short = client.post(
        "/api/reports",
        headers=headers,
        json={"title": "Blurry", "original_text": "Hb 10"},
    )
    assert short.status_code == 200
    assert short.json()["report"]["ocr_uncertain"] is True

    listed = client.get("/api/reports", headers=headers)
    assert len(listed.json()["reports"]) == 2
    assert client.delete(f"/api/reports/{rep['id']}", headers=headers).status_code == 200


def test_easy_medicine_organizer_crud():
    headers, _, _ = _register_and_headers()

    m = client.post(
        "/api/medicines",
        headers=headers,
        json={
            "medicine_name": "Tab. Telma 40mg",
            "dosage": "1 tablet",
            "frequency_raw": "1-0-0",
            "doctor_instructions": "Take orally once daily after meals. May cause drowsiness.",
            "original_prescription": "Rx Tab Telma 40mg OD PC",
        },
    )
    assert m.status_code == 200
    med = m.json()["medicine"]
    assert "morning" in med["frequency_simple"].lower()
    assert "by mouth" in med["doctor_instructions_simple"].lower()
    assert "after eating food" in med["doctor_instructions_simple"].lower()
    assert "sleepy" in med["doctor_instructions_simple"].lower()
    assert med["needs_confirmation"] is False

    upd = client.put(
        f"/api/medicines/{med['id']}",
        headers=headers,
        json={
            "medicine_name": "Tab. Telma 40mg",
            "dosage": "",
            "frequency_raw": "",
            "doctor_instructions": "",
        },
    )
    assert upd.status_code == 200
    assert upd.json()["medicine"]["needs_confirmation"] is True

    assert client.delete(f"/api/medicines/{med['id']}", headers=headers).status_code == 200


def test_server_auth_register_login_me():
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Chingu Tester",
            "email": "chingu.tester@example.com",
            "phone": "9876500000",
            "password": "StrongPassword1",
        },
    )
    assert reg.status_code == 200
    token = reg.json()["access_token"]
    assert reg.json()["user"]["email"] == "chingu.tester@example.com"

    # Duplicate email must fail with 409
    dup = client.post(
        "/api/auth/register",
        json={
            "name": "Dup",
            "email": "chingu.tester@example.com",
            "password": "StrongPassword1",
        },
    )
    assert dup.status_code == 409

    # Wrong password must fail with 401
    bad_pw = client.post(
        "/api/auth/login",
        json={"identifier": "chingu.tester@example.com", "password": "WrongPassword9"},
    )
    assert bad_pw.status_code == 401

    # Valid login returns token
    ok_login = client.post(
        "/api/auth/login",
        json={"identifier": "chingu.tester@example.com", "password": "StrongPassword1"},
    )
    assert ok_login.status_code == 200

    # /me rejects missing token and accepts valid Bearer token
    assert client.get("/api/auth/me").status_code == 401
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["user"]["name"] == "Chingu Tester"


def test_rebrand_health_and_postgres_migration_present():
    h = client.get("/health")
    assert h.status_code == 200
    assert h.json()["service"] == "Chingu.AI Backend"
    assert h.json()["database_mode"] == "sqlite"

    mig = BACKEND_DIR / "migrations" / "001_initial_postgres.sql"
    assert mig.exists()
    sql = mig.read_text(encoding="utf-8")
    assert "ENABLE ROW LEVEL SECURITY" in sql
    assert "CREATE TABLE IF NOT EXISTS users" in sql
    assert "REVOKE ALL ON TABLE" in sql
    assert "user_id TEXT NOT NULL REFERENCES users(id)" in sql

    mig2 = BACKEND_DIR / "migrations" / "002_user_isolation_and_rls.sql"
    assert mig2.exists()
    sql2 = mig2.read_text(encoding="utf-8")
    assert "ENABLE ROW LEVEL SECURITY" in sql2
    assert "ADD COLUMN IF NOT EXISTS user_id" in sql2
