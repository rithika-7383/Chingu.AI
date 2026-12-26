"""
Chingu.AI — FastAPI Backend Server (Port 8000)

Preserves all existing endpoints:
- GET  /
- GET  /health
- POST /analyze-report
- POST /analyze-document
- POST /analyze-symptoms
- POST /organize-medicine
- POST /chat

Adds upgraded healthcare platform endpoints:
- GET  /api/anatomy/regions
- GET  /api/anatomy/regions/{region_id}
- POST /emergency-screening
- POST /analyze-organ-symptoms
- GET  /api/assessments
- DELETE /api/user-data
- GET  /doctors/nearby
- GET  /doctors/{doctor_id}
- GET  /doctors/{doctor_id}/availability
- GET  /home-visits/providers
- GET/POST/DELETE /appointments
- GET/POST /home-visits
- GET/POST/DELETE /emergency/contacts
- POST /emergency/notify-contact
"""

from __future__ import annotations

import json
import logging
import os
import re
import sys
import traceback
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

load_dotenv()

from ai_service import DISCLAIMER, generate_organ_assessment, is_gemini_configured
from anatomy_data import ANATOMY_REGIONS
from auth import (
    get_optional_user,
    is_production_env,
    is_secret_key_configured,
    require_user,
    router as auth_router,
    validate_auth_config,
)
from database import (
    classify_db_exception,
    clear_user_data,
    get_database_mode,
    init_db,
    list_assessments,
    redact_sensitive_text,
    save_assessment,
)
from emergency_rules import screen_emergency
from routers.care import router as care_router
from routers.providers import router as providers_router
from routers.wellness import router as wellness_router

_LOG_FORMAT = "%(asctime)s %(levelname)s %(name)s: %(message)s"
_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._\-]{1,64}$")


def _redact_sensitive_log_text(text: str) -> str:
    return redact_sensitive_text(text)


class _RedactingFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        return _redact_sensitive_log_text(super().format(record))


class _FlushingStreamHandler(logging.StreamHandler):
    def emit(self, record: logging.LogRecord) -> None:
        super().emit(record)
        self.flush()


logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"), format=_LOG_FORMAT)
_root_logger = logging.getLogger()
if not _root_logger.handlers:
    _fallback_handler = _FlushingStreamHandler(sys.stderr)
    _fallback_handler.setFormatter(_RedactingFormatter(_LOG_FORMAT))
    _root_logger.addHandler(_fallback_handler)
else:
    for _handler in _root_logger.handlers:
        _fmt = getattr(_handler.formatter, "_fmt", None) or _LOG_FORMAT
        _handler.setFormatter(_RedactingFormatter(_fmt))

logger = logging.getLogger("chingu.api")


def _extract_request_id(request: Request) -> str:
    for header_name in ("x-request-id", "rndr-id"):
        val = (request.headers.get(header_name) or "").strip()
        if val and _REQUEST_ID_RE.match(val):
            return val
    return uuid.uuid4().hex[:12]


def _log_unhandled_exception(request: Request, request_id: str, exc: BaseException) -> None:
    sqlstate = getattr(exc, "sqlstate", None)
    hint = classify_db_exception(exc)
    event = {
        "event": "unhandled_exception",
        "request_id": request_id,
        "method": request.method,
        "path": request.url.path,
        "exc_type": type(exc).__name__,
        "sqlstate": str(sqlstate) if sqlstate else None,
        "diagnostic_hint": hint,
        "exc_message": _redact_sensitive_log_text(str(exc))[:400],
    }
    redacted_tb = _redact_sensitive_log_text(traceback.format_exc())
    # Emit a single-line structured JSON event + redacted traceback flushed immediately
    # to stderr so cloud log viewers (Render) reliably capture it with request_id correlation.
    logger.error("%s", json.dumps(event))
    logger.error("Traceback [request_id=%s]:\n%s", request_id, redacted_tb)
    for _handler in logging.getLogger().handlers:
        try:
            _handler.flush()
        except Exception:
            pass

validate_auth_config()
init_db()

app = FastAPI(
    title="Chingu.AI Backend API",
    description="AI-Powered Personal Healthcare Companion & 3D Anatomy Platform",
    version="3.2.0",
)

_default_origins = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"


def _parse_cors_origins(raw: str) -> list[str]:
    entries = [o.strip().rstrip("/") for o in (raw or "").split(",") if o.strip()]
    if "*" in entries:
        logger.warning("Ignoring wildcard '*' in CORS_ORIGINS; configure explicit frontend origins.")
    return [o for o in entries if o and o != "*"]


allowed_origins = _parse_cors_origins(os.getenv("CORS_ORIGINS", _default_origins))
if not allowed_origins and not is_production_env():
    allowed_origins = _parse_cors_origins(_default_origins)

_PRIVATE_PATH_PREFIXES = (
    "/api/auth",
    "/api/hydration",
    "/api/reports",
    "/api/medicines",
    "/api/assessments",
    "/api/user-data",
    "/appointments",
    "/home-visits",
    "/emergency",
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    request_id = _extract_request_id(request)
    try:
        response = await call_next(request)
    except Exception as exc:
        # Handle unexpected errors inside CORSMiddleware so 500 responses still carry
        # security headers, X-Request-ID, and Access-Control-Allow-Origin for allowed origins.
        _log_unhandled_exception(request, request_id, exc)
        response = JSONResponse(
            status_code=500,
            content={"detail": "An internal server error occurred.", "request_id": request_id},
        )
    response.headers.setdefault("X-Request-ID", request_id)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("Permissions-Policy", "geolocation=(self), microphone=(self), camera=()")
    if is_production_env():
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    if request.url.path.startswith(_PRIVATE_PATH_PREFIXES):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    request_id = _extract_request_id(request)
    _log_unhandled_exception(request, request_id, exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred.", "request_id": request_id},
        headers={"X-Request-ID": request_id},
    )


app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "Accept"],
)

app.include_router(auth_router)
app.include_router(providers_router)
app.include_router(care_router)
app.include_router(wellness_router)


# ---------------- REQUEST MODELS ----------------


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)


class SymptomsRequest(BaseModel):
    symptoms: str = Field(..., min_length=1, max_length=2000)
    age: Optional[int] = Field(25, ge=1, le=120)
    gender: Optional[str] = Field("Male", max_length=32)
    duration: Optional[str] = Field("For 10 days", max_length=120)


class ReportRequest(BaseModel):
    # Support both existing backend key `report_text` and legacy frontend key `reports`
    report_text: Optional[str] = Field(None, max_length=50000)
    reports: Optional[str] = Field(None, max_length=50000)
    question: Optional[str] = Field("Explain this in simple everyday words.", max_length=500)


class MedicineRequest(BaseModel):
    medicine_name: str = Field(..., min_length=1, max_length=200)
    dosage: Optional[str] = Field("", max_length=120)
    frequency: Optional[str] = Field("1-0-1", max_length=100)
    instructions: Optional[str] = Field("After food", max_length=200)


class EmergencyScreeningRequest(BaseModel):
    text: str = Field("", max_length=2500)
    red_flags: list[str] = Field(default_factory=list)
    severity: Optional[int] = Field(None, ge=0, le=10)
    region_id: Optional[str] = Field(None, max_length=64)
    associated_symptoms: list[str] = Field(default_factory=list)


class OrganSymptomsRequest(BaseModel):
    region_id: str = Field(..., min_length=1, max_length=64)
    organ_id: Optional[str] = Field("", max_length=64)
    primary_problem: str = Field(..., min_length=1, max_length=1200)
    pain_type: Optional[str] = Field("", max_length=120)
    onset: Optional[str] = Field("", max_length=120)
    duration: Optional[str] = Field("", max_length=120)
    severity: Optional[int] = Field(3, ge=1, le=10)
    pattern: Optional[str] = Field("occasional", max_length=64)
    is_worsening: bool = False
    radiation: Optional[str] = Field("", max_length=200)
    associated_symptoms: list[str] = Field(default_factory=list)
    red_flags: list[str] = Field(default_factory=list)
    relieving_factors: Optional[str] = Field("", max_length=300)
    experienced_before: Optional[str] = Field("", max_length=80)
    medications_taken: Optional[str] = Field("", max_length=300)
    medical_history: Optional[str] = Field("", max_length=400)
    age: Optional[int] = Field(None, ge=1, le=120)
    save_to_history: bool = False


# ---------------- CORE & EXISTING ENDPOINTS ----------------


@app.get("/")
def root():
    return {
        "service": "Chingu.AI Backend API",
        "version": "3.2.0",
        "status": "running",
        "docs": "/docs",
        "health": "/health",
        "disclaimer": DISCLAIMER,
    }


@app.get("/health")
def health_check():
    gemini_ready = is_gemini_configured()
    return {
        "status": "healthy",
        "ai_configured": gemini_ready,
        "ai_mode": "gemini" if gemini_ready else "clinical_knowledge_base",
        "database_mode": get_database_mode(),
        "auth_secret_configured": is_secret_key_configured(),
        "emergency_screening": "deterministic_rules_v2",
        "provider_discovery": "openstreetmap_overpass",
        "google_places_configured": bool(os.getenv("GOOGLE_PLACES_API_KEY", "").strip()),
        "service": "Chingu.AI Backend",
        "version": "3.2.0",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/chat")
def chat_endpoint(payload: ChatRequest):
    q = payload.message.strip()
    em = screen_emergency(text=q)
    if em["is_emergency"]:
        return {
            "reply": (
                f"🚨 **{em['title']}**\n\n"
                f"Detected warning signs: {', '.join(em['reasons'])}.\n\n"
                + "\n".join(f"- {step}" for step in em["immediate_instructions"])
                + "\n\n**In India, call 112 or 108 immediately.**"
            ),
            "emergency_alert": em,
            "disclaimer": DISCLAIMER,
        }

    lower = q.lower()
    if any(k in lower for k in ["bp", "heart", "blood pressure", "cholesterol"]):
        reply = (
            "Here is simple heart & blood-pressure guidance:\n\n"
            "- **Follow Prescribed Schedules:** Use the Medicine Organizer tab to track doctor-prescribed BP or heart tablets.\n"
            "- **Do Not Stop Suddenly:** Never stop heart or BP medicines without consulting your doctor.\n"
            "- **Warning Signs:** If you ever feel chest pressure, shortness of breath, or pain spreading to your arm/jaw, call **112 / 108** immediately."
        )
    elif any(k in lower for k in ["sugar", "diabetes", "hba1c", "glucose"]):
        reply = (
            "Here is simple blood-sugar guidance:\n\n"
            "- **Understand Reports:** Paste your lab report in the Report & Rx Analyzer to compare HbA1c and fasting glucose in plain language.\n"
            "- **Healthy Habits:** Balanced meals, water, and short post-meal walks (when safe) support steady glucose.\n"
            "- **Consult Your Doctor:** Review persistent high or very low readings with your physician."
        )
    elif any(k in lower for k in ["doctor", "hospital", "appointment", "home visit"]):
        reply = (
            "You can find real nearby doctors, clinics, and hospitals using the **Doctor Connect** tab (powered by OpenStreetMap + official Practo/Google Maps links). "
            "If travelling is hard, check **Home Visit Assistance** — and for emergencies, call **112 / 108**."
        )
    else:
        reply = (
            f"Here is simple educational guidance for your question ('{q}'):\n\n"
            "- **3D Body & Symptoms:** Use **Explore 3D Body** to pick the exact body region or organ for a tailored questionnaire.\n"
            "- **Stay Hydrated & Rest:** Drink water regularly and note how long symptoms last.\n"
            "- **Organize Medicines:** Track doctor-prescribed schedules in the **Medicine Organizer** tab."
        )

    return {
        "reply": reply,
        "emergency_alert": None,
        "ai_source": "clinical_knowledge_base",
        "disclaimer": DISCLAIMER,
    }


@app.post("/analyze-symptoms")
def analyze_symptoms(payload: SymptomsRequest):
    em = screen_emergency(text=payload.symptoms)
    is_urgent = em["is_emergency"]

    return {
        "urgency": "URGENT" if is_urgent else "ROUTINE",
        "gender": payload.gender,
        "age": payload.age,
        "duration": payload.duration,
        "warning_signs_detected": em["reasons"],
        "emergency_alert": em if is_urgent else None,
        "ai_analysis": (
            f"### Patient Details Checked\n"
            f"- **Gender:** {payload.gender} | **Age:** {payload.age} years | **Duration:** {payload.duration}\n\n"
            f"### Simple Guidance\n"
            + (
                "🚨 **URGENT:** Potentially serious warning signs were detected. Please seek emergency care or call **112 / 108** immediately."
                if is_urgent
                else f"Rest, stay hydrated with water, and consult a qualified doctor if symptoms continue (reported duration: {payload.duration}). For a more detailed guided check, try **Explore 3D Body**."
            )
        ),
        "disclaimer": DISCLAIMER,
    }


@app.post("/analyze-report")
def analyze_report(payload: ReportRequest):
    text = (payload.report_text or payload.reports or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Please provide report_text (or reports) to analyze.")

    lower = text.lower()
    flagged = []
    if re.search(r"hba1c[^\d]{0,12}([6-9]\.\d|1\d\.\d)", lower):
        flagged.append("Elevated HbA1c detected — discuss blood sugar targets with your doctor.")
    if re.search(r"(fbs|fasting.*glucose|fasting.*sugar)[^\d]{0,15}(1[1-9]\d|[2-9]\d\d)", lower):
        flagged.append("Higher-than-normal fasting blood glucose mentioned — review with your doctor.")
    if re.search(r"hemoglobin[^\d]{0,15}([5-9]\.\d|10\.\d|11\.[0-5])", lower):
        flagged.append("Lower hemoglobin reading mentioned — ask your doctor about iron/anemia evaluation.")
    if re.search(r"ldl[^\d]{0,15}(1[1-9]\d|[2-9]\d\d)", lower):
        flagged.append("Elevated LDL ('bad') cholesterol noted — review heart-healthy diet & follow-up.")

    summary_lines = [
        "### Simple-Language Report Summary",
        f"Reviewed your submitted text ({len(text)} characters) in plain everyday words.",
    ]
    if flagged:
        summary_lines.append("\n### Items Worth Discussing With Your Doctor")
        summary_lines.extend(f"- {item}" for item in flagged)
    else:
        summary_lines.append(
            "\nNo automated critical keywords stood out in this quick backend pass. Always confirm exact lab reference ranges printed on your original laboratory report."
        )

    return {
        "ai_summary": "\n".join(summary_lines),
        "flagged_notes": flagged,
        "disclaimer": DISCLAIMER,
    }


@app.post("/analyze-document")
async def analyze_document(
    file: UploadFile = File(...),
    document_type: str = Form("prescription"),
):
    max_bytes = 10 * 1024 * 1024
    chunk_size = 1024 * 1024
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(status_code=413, detail="Uploaded file exceeds 10 MB limit.")
        chunks.append(chunk)
    content = b"".join(chunks)

    raw_name = Path((file.filename or "upload").replace("\\", "/")).name
    safe_filename = re.sub(r"[\x00-\x1f\x7f]+", "", raw_name)[:180] or "upload"

    extracted_preview = ""
    if (file.content_type or "").startswith("text/") or safe_filename.lower().endswith(".txt"):
        extracted_preview = content.decode("utf-8", errors="ignore")[:500]

    return {
        "filename": safe_filename,
        "document_type": document_type[:80],
        "size_bytes": len(content),
        "extracted_preview": extracted_preview,
        "summary": (
            f"Received {safe_filename} ({document_type[:80]}, {len(content)} bytes). "
            "Note: Server-side OCR for scanned PDFs/images is not enabled without an external OCR engine; "
            "paste key text in Report & Rx Analyzer for detailed value checks."
        ),
        "disclaimer": DISCLAIMER,
    }


@app.post("/organize-medicine")
def organize_medicine(payload: MedicineRequest):
    return {
        "organized_text": (
            f"### Medicine Guide: {payload.medicine_name}\n"
            f"- **Dosage:** {payload.dosage or 'As prescribed by doctor'}\n"
            f"- **Schedule:** {payload.frequency} ({payload.instructions})\n"
            f"- **Reminder:** Confirm exact timing and duration with your prescribing doctor or pharmacist."
        ),
        "disclaimer": DISCLAIMER,
    }


# ---------------- NEW PLATFORM ENDPOINTS ----------------


@app.get("/api/anatomy/regions")
def list_anatomy_regions():
    return {
        "regions": list(ANATOMY_REGIONS.values()),
        "count": len(ANATOMY_REGIONS),
    }


@app.get("/api/anatomy/regions/{region_id}")
def get_anatomy_region(region_id: str):
    region = ANATOMY_REGIONS.get(region_id)
    if not region:
        raise HTTPException(status_code=404, detail=f"Unknown body region: {region_id}")
    return {"region": region}


@app.post("/emergency-screening")
def emergency_screening_endpoint(payload: EmergencyScreeningRequest):
    return screen_emergency(
        text=payload.text,
        red_flags=payload.red_flags,
        severity=payload.severity,
        region_id=payload.region_id,
        associated_symptoms=payload.associated_symptoms,
    )


@app.post("/analyze-organ-symptoms")
async def analyze_organ_symptoms(
    payload: OrganSymptomsRequest,
    current_user: dict[str, Any] | None = Depends(get_optional_user),
):
    if payload.save_to_history and not current_user:
        raise HTTPException(
            status_code=401,
            detail="Authentication required to save symptom assessments to history.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    combined_text = " ".join(
        p for p in [payload.primary_problem, payload.pain_type, payload.radiation, payload.relieving_factors] if p
    )
    emergency_result = screen_emergency(
        text=combined_text,
        red_flags=payload.red_flags,
        severity=payload.severity,
        region_id=payload.region_id,
        associated_symptoms=payload.associated_symptoms,
    )

    assessment = await generate_organ_assessment(payload.model_dump(), emergency_result)

    if payload.save_to_history and current_user:
        save_assessment(
            assessment_id=f"asmt-{uuid.uuid4().hex[:10]}",
            user_id=current_user["id"],
            region_id=payload.region_id,
            organ_id=payload.organ_id or "",
            organ_name=assessment["selected_area"],
            urgency_level=assessment["urgency_level"],
            recommended_specialty=assessment["recommended_specialty"],
            summary=assessment,
        )

    return assessment


@app.get("/api/assessments")
def get_assessment_history(current_user: dict[str, Any] = Depends(require_user)):
    return {"assessments": list_assessments(current_user["id"], 50)}


@app.delete("/api/user-data")
def delete_all_saved_user_data(current_user: dict[str, Any] = Depends(require_user)):
    clear_user_data(current_user["id"])
    return {
        "cleared": True,
        "message": (
            "Your saved appointments, home-visit notes, emergency contacts, consent logs, "
            "hydration records, preferences, reports, medicines, and symptom assessments have been cleared."
        ),
    }
