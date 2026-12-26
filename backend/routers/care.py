"""
Chingu.AI — Appointments, Home Visit Requests & Emergency Assistance Router

SECURITY GUARANTEES:
- Every endpoint requires a verified server-side Bearer token.
- Every query, update, and delete is strictly scoped to the authenticated user_id.
- Client-supplied user_email, user_id, or user_name is NEVER trusted for identity.
- URL fields are restricted to http/https schemes to prevent javascript:/data: XSS links.
- Outbound emergency webhooks require HTTPS (localhost HTTP allowed outside production)
  and disable redirects.

Clearly distinguishes booking lifecycle states:
- discovered -> booking_page_opened -> request_submitted -> confirmed (never fakes confirmed)

Emergency contacts & "I am alone" assistance:
- Explicit consent flags stored before sharing location or symptoms.
- Never falsely claims an SMS or ambulance notification was delivered unless a webhook succeeds.
"""

from __future__ import annotations

import logging
import os
import re
import uuid
from typing import Any, Literal
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from auth import is_production_env, require_user
from database import get_conn, log_consent, row_to_dict, utc_now_iso

logger = logging.getLogger("chingu.care")

router = APIRouter(tags=["care"])

_PHONE_RE = re.compile(r"^\+?[0-9][0-9\s\-()]{5,23}$")


def _clean_row(row: dict[str, Any]) -> dict[str, Any]:
    out = dict(row)
    out.pop("user_id", None)
    out.pop("user_email", None)
    return out


def _validate_optional_http_url(value: str) -> str:
    clean = (value or "").strip()
    if not clean:
        return ""
    if any(ch in clean for ch in ("\r", "\n", "\t", "\x00")):
        raise ValueError("URL contains invalid control characters.")
    parsed = urlparse(clean)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc:
        raise ValueError("URL must use http:// or https://.")
    return clean


def _validate_phone_number(value: str) -> str:
    clean = (value or "").strip()
    if not _PHONE_RE.match(clean):
        raise ValueError("Please enter a valid phone number.")
    digits = re.sub(r"\D", "", clean)
    if not (6 <= len(digits) <= 15):
        raise ValueError("Please enter a valid phone number (6 to 15 digits).")
    return clean


def _is_safe_webhook_url(url: str) -> bool:
    parsed = urlparse(url)
    scheme = parsed.scheme.lower()
    host = (parsed.hostname or "").lower()
    if not host or parsed.username or parsed.password:
        return False
    if scheme == "https":
        return True
    if scheme == "http" and not is_production_env() and host in ("localhost", "127.0.0.1"):
        return True
    return False


class AppointmentCreateRequest(BaseModel):
    provider_name: str = Field(..., min_length=2, max_length=160)
    provider_source: str = Field("external_directory", max_length=80)
    specialty: str = Field("", max_length=80)
    facility_name: str = Field("", max_length=160)
    address: str = Field("", max_length=280)
    booking_url: str = Field("", max_length=600)
    preferred_date: str = Field("", max_length=32)
    preferred_time: str = Field("", max_length=32)
    consultation_type: Literal["in_person", "online", "phone"] = "in_person"
    status: Literal[
        "provider_discovered",
        "booking_page_opened",
        "request_submitted",
        "confirmed_by_user",
    ] = "booking_page_opened"
    notes: str = Field("", max_length=500)

    @field_validator("booking_url")
    @classmethod
    def check_booking_url(cls, v: str) -> str:
        return _validate_optional_http_url(v)


class HomeVisitCreateRequest(BaseModel):
    service_type: Literal["doctor_home_visit", "home_nursing", "sample_collection"] = "doctor_home_visit"
    provider_name: str = Field(..., min_length=2, max_length=160)
    provider_source: str = Field("external_directory", max_length=80)
    address: str = Field(..., min_length=5, max_length=320)
    city: str = Field("", max_length=100)
    preferred_window: str = Field("", max_length=80)
    contact_phone: str = Field("", max_length=30)
    booking_url: str = Field("", max_length=600)
    symptoms_summary: str = Field("", max_length=400)
    notes: str = Field("", max_length=400)
    emergency_confirmed_absent: bool = False

    @field_validator("booking_url")
    @classmethod
    def check_booking_url(cls, v: str) -> str:
        return _validate_optional_http_url(v)

    @field_validator("contact_phone")
    @classmethod
    def check_contact_phone(cls, v: str) -> str:
        clean = (v or "").strip()
        if not clean:
            return ""
        return _validate_phone_number(clean)


class EmergencyContactCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    relationship: str = Field("", max_length=60)
    phone: str = Field(..., min_length=6, max_length=24)
    is_primary: bool = False
    consent_to_share_location: bool = False
    consent_to_share_symptoms: bool = False

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        return _validate_phone_number(v)


class EmergencyNotifyRequest(BaseModel):
    contact_id: str | None = Field(None, max_length=64)
    include_location: bool = False
    latitude: float | None = Field(None, ge=-90, le=90)
    longitude: float | None = Field(None, ge=-180, le=180)
    include_symptoms: bool = False
    symptoms_summary: str = Field("", max_length=400)
    user_consent_granted: bool = False
    # Retained as optional/ignored for backwards compatibility — never trusted for identity
    user_name: str | None = Field(None, max_length=80)


# ---------------- APPOINTMENTS ----------------


@router.get("/appointments")
def list_appointments(current_user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    user_id = current_user["id"]
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM appointments WHERE user_id = ? ORDER BY created_at DESC LIMIT 100",
            (user_id,),
        ).fetchall()
    return {"appointments": [_clean_row(dict(r)) for r in rows]}


@router.post("/appointments")
def create_appointment(
    payload: AppointmentCreateRequest,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    user_id = current_user["id"]
    now = utc_now_iso()
    appt_id = f"appt-{uuid.uuid4().hex[:10]}"
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO appointments (
                id, user_id, provider_name, provider_source, specialty, facility_name, address,
                booking_url, preferred_date, preferred_time, consultation_type, status,
                notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                appt_id,
                user_id,
                payload.provider_name.strip(),
                payload.provider_source.strip(),
                payload.specialty.strip(),
                payload.facility_name.strip(),
                payload.address.strip(),
                payload.booking_url.strip(),
                payload.preferred_date.strip(),
                payload.preferred_time.strip(),
                payload.consultation_type,
                payload.status,
                payload.notes.strip(),
                now,
                now,
            ),
        )
        row = row_to_dict(
            conn.execute("SELECT * FROM appointments WHERE id = ? AND user_id = ?", (appt_id, user_id)).fetchone()
        )
    return {
        "appointment": _clean_row(row),
        "note": (
            "Saved to your local Chingu.AI log. Only external providers confirm actual appointment slots "
            "unless you have already confirmed it with the clinic/platform."
        ),
    }


@router.get("/appointments/{appointment_id}")
def get_appointment(
    appointment_id: str,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    user_id = current_user["id"]
    with get_conn() as conn:
        row = row_to_dict(
            conn.execute(
                "SELECT * FROM appointments WHERE id = ? AND user_id = ?",
                (appointment_id, user_id),
            ).fetchone()
        )
    if not row:
        raise HTTPException(status_code=404, detail="Appointment record not found.")
    return {"appointment": _clean_row(row)}


@router.delete("/appointments/{appointment_id}")
def delete_appointment(
    appointment_id: str,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    user_id = current_user["id"]
    with get_conn() as conn:
        cur = conn.execute(
            "DELETE FROM appointments WHERE id = ? AND user_id = ?",
            (appointment_id, user_id),
        )
    if cur.rowcount == 0:
        raise HTTPException(status_code=404, detail="Appointment record not found.")
    return {"deleted": True, "id": appointment_id}


# ---------------- HOME VISITS ----------------


@router.get("/home-visits")
def list_home_visits(current_user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    user_id = current_user["id"]
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM home_visit_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 100",
            (user_id,),
        ).fetchall()
    return {"home_visits": [_clean_row(dict(r)) for r in rows]}


@router.post("/home-visits")
def create_home_visit_request(
    payload: HomeVisitCreateRequest,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    if not payload.emergency_confirmed_absent:
        raise HTTPException(
            status_code=400,
            detail=(
                "Please confirm there are no emergency warning signs (chest pain, breathing difficulty, stroke signs, "
                "severe bleeding, unconsciousness). For emergencies, call 112 or 108 immediately."
            ),
        )

    user_id = current_user["id"]
    now = utc_now_iso()
    req_id = f"hv-{uuid.uuid4().hex[:10]}"
    # Never mark confirmed — only recorded as user-logged external redirect/request
    status = "external_booking_needed"

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO home_visit_requests (
                id, user_id, service_type, provider_name, provider_source, address, city,
                preferred_window, contact_phone, booking_url, symptoms_summary,
                status, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                req_id,
                user_id,
                payload.service_type,
                payload.provider_name.strip(),
                payload.provider_source.strip(),
                payload.address.strip(),
                payload.city.strip(),
                payload.preferred_window.strip(),
                payload.contact_phone.strip(),
                payload.booking_url.strip(),
                payload.symptoms_summary.strip(),
                status,
                payload.notes.strip(),
                now,
                now,
            ),
        )
        row = row_to_dict(
            conn.execute(
                "SELECT * FROM home_visit_requests WHERE id = ? AND user_id = ?",
                (req_id, user_id),
            ).fetchone()
        )

    return {
        "home_visit": _clean_row(row),
        "confirmed_by_provider": False,
        "note": (
            "Your home-visit details have been saved as a personal tracker entry ONLY. "
            "No provider has been booked automatically — please complete the booking directly on the provider's official website or phone line."
        ),
    }


@router.get("/home-visits/{request_id}")
def get_home_visit(
    request_id: str,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    user_id = current_user["id"]
    with get_conn() as conn:
        row = row_to_dict(
            conn.execute(
                "SELECT * FROM home_visit_requests WHERE id = ? AND user_id = ?",
                (request_id, user_id),
            ).fetchone()
        )
    if not row:
        raise HTTPException(status_code=404, detail="Home-visit record not found.")
    return {"home_visit": _clean_row(row)}


# ---------------- EMERGENCY CONTACTS & NOTIFY ----------------


@router.get("/emergency/contacts")
def list_emergency_contacts(current_user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    user_id = current_user["id"]
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM emergency_contacts WHERE user_id = ? ORDER BY is_primary DESC, created_at DESC LIMIT 100",
            (user_id,),
        ).fetchall()
    return {"contacts": [_clean_row(dict(r)) for r in rows]}


@router.post("/emergency/contacts")
def add_emergency_contact(
    payload: EmergencyContactCreateRequest,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    user_id = current_user["id"]
    now = utc_now_iso()
    contact_id = f"ec-{uuid.uuid4().hex[:10]}"
    with get_conn() as conn:
        if payload.is_primary:
            conn.execute("UPDATE emergency_contacts SET is_primary = 0 WHERE user_id = ?", (user_id,))
        conn.execute(
            """
            INSERT INTO emergency_contacts (
                id, user_id, name, relationship, phone, is_primary,
                consent_to_share_location, consent_to_share_symptoms, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                contact_id,
                user_id,
                payload.name.strip(),
                payload.relationship.strip(),
                payload.phone.strip(),
                1 if payload.is_primary else 0,
                1 if payload.consent_to_share_location else 0,
                1 if payload.consent_to_share_symptoms else 0,
                now,
            ),
        )
        row = row_to_dict(
            conn.execute(
                "SELECT * FROM emergency_contacts WHERE id = ? AND user_id = ?",
                (contact_id, user_id),
            ).fetchone()
        )
    return {"contact": _clean_row(row)}


@router.delete("/emergency/contacts/{contact_id}")
def delete_emergency_contact(
    contact_id: str,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    user_id = current_user["id"]
    with get_conn() as conn:
        cur = conn.execute(
            "DELETE FROM emergency_contacts WHERE id = ? AND user_id = ?",
            (contact_id, user_id),
        )
    if cur.rowcount == 0:
        raise HTTPException(status_code=404, detail="Emergency contact not found.")
    return {"deleted": True, "id": contact_id}


@router.post("/emergency/notify-contact")
async def notify_emergency_contact(
    payload: EmergencyNotifyRequest,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    if not payload.user_consent_granted:
        raise HTTPException(
            status_code=400,
            detail="Explicit user permission is required before preparing or sending an emergency message.",
        )

    user_id = current_user["id"]
    contact = None
    with get_conn() as conn:
        if payload.contact_id:
            contact = row_to_dict(
                conn.execute(
                    "SELECT * FROM emergency_contacts WHERE id = ? AND user_id = ?",
                    (payload.contact_id, user_id),
                ).fetchone()
            )
        else:
            contact = row_to_dict(
                conn.execute(
                    "SELECT * FROM emergency_contacts WHERE user_id = ? ORDER BY is_primary DESC, created_at DESC LIMIT 1",
                    (user_id,),
                ).fetchone()
            )

    if not contact:
        raise HTTPException(status_code=404, detail="No trusted emergency contact is registered yet.")

    log_consent(
        user_id,
        "emergency_contact_share",
        True,
        f"location={payload.include_location},symptoms={payload.include_symptoms}",
    )

    sender = (current_user.get("name") or "").strip() or "Me"
    lines = [
        f"URGENT HELP NEEDED ({sender}): I am alone and need immediate assistance. Please call me or check on me right away."
    ]
    if payload.include_location and payload.latitude is not None and payload.longitude is not None:
        lines.append(f"My location: https://maps.google.com/?q={payload.latitude:.6f},{payload.longitude:.6f}")
    if payload.include_symptoms and payload.symptoms_summary.strip():
        lines.append(f"What I'm experiencing: {payload.symptoms_summary.strip()}")
    lines.append("If I do not answer, please call emergency services (112 / 108 in India).")
    prepared_message = " ".join(lines)
    safe_contact = _clean_row(contact)

    # Check if an explicit external SMS/webhook gateway is configured
    webhook_url = os.getenv("EMERGENCY_WEBHOOK_URL", "").strip()
    if webhook_url:
        if not _is_safe_webhook_url(webhook_url):
            logger.warning("EMERGENCY_WEBHOOK_URL rejected due to insecure scheme or invalid host.")
        else:
            try:
                async with httpx.AsyncClient(timeout=8.0, follow_redirects=False) as client:
                    resp = await client.post(
                        webhook_url,
                        json={
                            "to_phone": contact["phone"],
                            "contact_name": contact["name"],
                            "message": prepared_message,
                        },
                    )
                    if 200 <= resp.status_code < 300:
                        return {
                            "delivered": True,
                            "delivery_method": "configured_webhook",
                            "contact": safe_contact,
                            "prepared_message": prepared_message,
                            "status_message": (
                                f"Notification request accepted by your configured webhook for {contact['name']}. "
                                "Please also call 112 if this is an emergency."
                            ),
                        }
            except Exception as exc:
                logger.warning("Emergency webhook delivery failed (%s).", type(exc).__name__)

    # Honest fallback: NEVER claim an SMS was sent automatically without a live gateway
    return {
        "delivered": False,
        "delivery_method": "user_action_required",
        "contact": safe_contact,
        "prepared_message": prepared_message,
        "status_message": (
            f"Prepared a ready-to-send help message for {contact['name']} ({contact['phone']}). "
            "Automatic SMS sending is NOT configured on this server — please tap 'Send SMS' or 'Call Contact' to send it yourself."
        ),
    }
