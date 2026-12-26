"""
Chingu.AI — Persistent Hydration, Plain-Language Reports & Simple Medicine Organizer Router

SECURITY GUARANTEES:
- Every endpoint requires a verified server-side Bearer token.
- All records are strictly isolated by authenticated `user_id` derived from the server token.
- Any `user_email` or `user_id` supplied by the frontend is IGNORED and never trusted.
"""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from auth import require_user
from database import get_conn, row_to_dict, utc_now_iso
from plain_language import build_plain_medicine_record, explain_medical_report

router = APIRouter(tags=["wellness-records"])


def _today_str() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _clean_row(row: dict[str, Any]) -> dict[str, Any]:
    out = dict(row)
    out.pop("user_id", None)
    out.pop("user_email", None)
    return out


def _get_goal_ml(conn: Any, user_id: str) -> int:
    row = conn.execute(
        "SELECT hydration_goal_ml FROM user_preferences WHERE user_id = ?",
        (user_id,),
    ).fetchone()
    return int(row["hydration_goal_ml"]) if row else 2000


def _build_hydration_status(user_id: str) -> dict[str, Any]:
    today = _today_str()
    with get_conn() as conn:
        goal_ml = _get_goal_ml(conn, user_id)
        today_rows = conn.execute(
            "SELECT * FROM hydration_logs WHERE user_id = ? AND date_str = ? ORDER BY created_at DESC",
            (user_id, today),
        ).fetchall()
        total_ml = sum(int(r["amount_ml"]) for r in today_rows)

        # Last 7 days rollup
        history = []
        for offset in range(6, -1, -1):
            d_str = (datetime.now(timezone.utc) - timedelta(days=offset)).strftime("%Y-%m-%d")
            s_row = conn.execute(
                "SELECT COALESCE(SUM(amount_ml), 0) AS total FROM hydration_logs WHERE user_id = ? AND date_str = ?",
                (user_id, d_str),
            ).fetchone()
            history.append({"date": d_str, "total_ml": int(s_row["total"] or 0)})

    return {
        "date": today,
        "goal_ml": goal_ml,
        "consumed_ml": total_ml,
        "remaining_ml": max(0, goal_ml - total_ml),
        "percent": min(100, round((total_ml / max(1, goal_ml)) * 100)),
        "entries": [_clean_row(dict(r)) for r in today_rows],
        "history_7d": history,
        "guidance_note": (
            "Daily water needs vary based on age, activity, climate, and medical conditions "
            "(such as kidney or heart restrictions). Adjust your goal based on your doctor's advice."
        ),
    }


# ---------------- HYDRATION MODELS & ROUTES ----------------


class HydrationAddRequest(BaseModel):
    amount_ml: int = Field(..., ge=50, le=2000)
    # Retained as optional/ignored for backwards compatibility — never trusted for identity
    user_email: str | None = Field(None, max_length=160)


class HydrationGoalRequest(BaseModel):
    goal_ml: int = Field(..., ge=500, le=6000)
    # Retained as optional/ignored for backwards compatibility — never trusted for identity
    user_email: str | None = Field(None, max_length=160)


@router.get("/api/hydration")
def get_hydration_status(current_user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    return _build_hydration_status(current_user["id"])


@router.post("/api/hydration/add")
def add_hydration_entry(
    payload: HydrationAddRequest,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    user_id = current_user["id"]
    today = _today_str()
    entry_id = f"hyd-{uuid.uuid4().hex[:10]}"
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO hydration_logs (id, user_id, date_str, amount_ml, created_at) VALUES (?, ?, ?, ?, ?)",
            (entry_id, user_id, today, payload.amount_ml, utc_now_iso()),
        )
    return _build_hydration_status(user_id)


@router.post("/api/hydration/goal")
def update_hydration_goal(
    payload: HydrationGoalRequest,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    user_id = current_user["id"]
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO user_preferences (user_id, hydration_goal_ml, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET hydration_goal_ml = excluded.hydration_goal_ml, updated_at = excluded.updated_at
            """,
            (user_id, payload.goal_ml, utc_now_iso()),
        )
    return _build_hydration_status(user_id)


@router.post("/api/hydration/reset")
def reset_today_hydration(current_user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    user_id = current_user["id"]
    today = _today_str()
    with get_conn() as conn:
        conn.execute(
            "DELETE FROM hydration_logs WHERE user_id = ? AND date_str = ?",
            (user_id, today),
        )
    return _build_hydration_status(user_id)


# ---------------- PLAIN-LANGUAGE MEDICAL REPORTS ----------------


class ReportCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=180)
    category: str = Field("Lab Report", max_length=80)
    original_text: str = Field(..., min_length=1, max_length=50000)
    # Retained as optional/ignored for backwards compatibility — never trusted for identity
    user_email: str | None = Field(None, max_length=160)


def _deserialize_report(row: dict[str, Any]) -> dict[str, Any]:
    out = _clean_row(row)
    for json_col, target in [
        ("findings_json", "findings"),
        ("terms_explained_json", "terms_explained"),
        ("questions_json", "questions_for_doctor"),
    ]:
        try:
            out[target] = json.loads(out.pop(json_col, "[]"))
        except json.JSONDecodeError:
            out[target] = []
    out["ocr_uncertain"] = bool(out.get("ocr_uncertain"))
    return out


@router.get("/api/reports")
def list_reports(current_user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    user_id = current_user["id"]
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM health_reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 100",
            (user_id,),
        ).fetchall()
    return {"reports": [_deserialize_report(dict(r)) for r in rows]}


@router.post("/api/reports")
def create_report(
    payload: ReportCreateRequest,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    user_id = current_user["id"]
    explained = explain_medical_report(payload.original_text, payload.category)
    rep_id = f"rep-{uuid.uuid4().hex[:10]}"
    now = utc_now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO health_reports (
                id, user_id, title, category, original_text, simple_summary,
                findings_json, terms_explained_json, questions_json,
                what_to_do_next, ocr_uncertain, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rep_id,
                user_id,
                payload.title.strip(),
                payload.category.strip(),
                payload.original_text.strip(),
                explained["simple_summary"],
                json.dumps(explained["findings"]),
                json.dumps(explained["terms_explained"]),
                json.dumps(explained["questions_for_doctor"]),
                explained["what_to_do_next"],
                1 if explained["ocr_uncertain"] else 0,
                now,
            ),
        )
        row = row_to_dict(
            conn.execute("SELECT * FROM health_reports WHERE id = ? AND user_id = ?", (rep_id, user_id)).fetchone()
        )
    return {
        "report": _deserialize_report(row),
        "disclaimer": "Educational plain-language explanation only — not a medical diagnosis. Confirm results with your doctor.",
    }


@router.delete("/api/reports/{report_id}")
def delete_report(
    report_id: str,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    user_id = current_user["id"]
    with get_conn() as conn:
        cur = conn.execute(
            "DELETE FROM health_reports WHERE id = ? AND user_id = ?",
            (report_id, user_id),
        )
    if cur.rowcount == 0:
        raise HTTPException(status_code=404, detail="Report not found.")
    return {"deleted": True, "id": report_id}


# ---------------- SIMPLE MEDICINE ORGANIZER ----------------


class MedicineCreateRequest(BaseModel):
    medicine_name: str = Field(..., min_length=1, max_length=180)
    dosage: str = Field("", max_length=120)
    frequency_raw: str = Field("", max_length=100)
    doctor_instructions: str = Field("", max_length=400)
    original_prescription: str = Field("", max_length=1000)
    # Retained as optional/ignored for backwards compatibility — never trusted for identity
    user_email: str | None = Field(None, max_length=160)


@router.get("/api/medicines")
def list_medicines(current_user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    user_id = current_user["id"]
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM user_medicines WHERE user_id = ? ORDER BY created_at DESC LIMIT 100",
            (user_id,),
        ).fetchall()
    meds = []
    for r in rows:
        item = _clean_row(dict(r))
        item["needs_confirmation"] = bool(item.get("needs_confirmation"))
        meds.append(item)
    return {"medicines": meds}


@router.post("/api/medicines")
def create_medicine(
    payload: MedicineCreateRequest,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    user_id = current_user["id"]
    built = build_plain_medicine_record(
        medicine_name=payload.medicine_name,
        dosage=payload.dosage,
        frequency_raw=payload.frequency_raw,
        doctor_instructions=payload.doctor_instructions,
        original_prescription=payload.original_prescription,
    )
    med_id = f"med-{uuid.uuid4().hex[:10]}"
    now = utc_now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO user_medicines (
                id, user_id, medicine_name, dosage, frequency_raw, frequency_simple,
                when_to_take, doctor_instructions, doctor_instructions_simple, used_for,
                precautions, side_effects, storage_info, original_prescription,
                needs_confirmation, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                med_id,
                user_id,
                built["medicine_name"],
                built["dosage"],
                built["frequency_raw"],
                built["frequency_simple"],
                built["when_to_take"],
                built["doctor_instructions"],
                built["doctor_instructions_simple"],
                built["used_for"],
                built["precautions"],
                built["side_effects"],
                built["storage_info"],
                built["original_prescription"],
                1 if built["needs_confirmation"] else 0,
                now,
                now,
            ),
        )
        row = row_to_dict(
            conn.execute("SELECT * FROM user_medicines WHERE id = ? AND user_id = ?", (med_id, user_id)).fetchone()
        )
    out = _clean_row(row)
    out["needs_confirmation"] = bool(out.get("needs_confirmation"))
    return {"medicine": out}


@router.put("/api/medicines/{med_id}")
def update_medicine(
    med_id: str,
    payload: MedicineCreateRequest,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    user_id = current_user["id"]
    built = build_plain_medicine_record(
        medicine_name=payload.medicine_name,
        dosage=payload.dosage,
        frequency_raw=payload.frequency_raw,
        doctor_instructions=payload.doctor_instructions,
        original_prescription=payload.original_prescription,
    )
    now = utc_now_iso()
    with get_conn() as conn:
        cur = conn.execute(
            """
            UPDATE user_medicines SET
                medicine_name=?, dosage=?, frequency_raw=?, frequency_simple=?,
                when_to_take=?, doctor_instructions=?, doctor_instructions_simple=?,
                used_for=?, precautions=?, side_effects=?, storage_info=?,
                original_prescription=?, needs_confirmation=?, updated_at=?
            WHERE id=? AND user_id=?
            """,
            (
                built["medicine_name"],
                built["dosage"],
                built["frequency_raw"],
                built["frequency_simple"],
                built["when_to_take"],
                built["doctor_instructions"],
                built["doctor_instructions_simple"],
                built["used_for"],
                built["precautions"],
                built["side_effects"],
                built["storage_info"],
                built["original_prescription"],
                1 if built["needs_confirmation"] else 0,
                now,
                med_id,
                user_id,
            ),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Medicine record not found.")
        row = row_to_dict(
            conn.execute("SELECT * FROM user_medicines WHERE id = ? AND user_id = ?", (med_id, user_id)).fetchone()
        )
    out = _clean_row(row)
    out["needs_confirmation"] = bool(out.get("needs_confirmation"))
    return {"medicine": out}


@router.delete("/api/medicines/{med_id}")
def delete_medicine(
    med_id: str,
    current_user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    user_id = current_user["id"]
    with get_conn() as conn:
        cur = conn.execute(
            "DELETE FROM user_medicines WHERE id = ? AND user_id = ?",
            (med_id, user_id),
        )
    if cur.rowcount == 0:
        raise HTTPException(status_code=404, detail="Medicine record not found.")
    return {"deleted": True, "id": med_id}
