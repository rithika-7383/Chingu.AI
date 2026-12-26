"""
Chingu.AI — AI Assessment Service
Uses Google Gemini REST API only when GEMINI_API_KEY is configured in environment.
Always falls back safely to a transparent, deterministic educational knowledge base.
Never prescribes medicines or claims a confirmed diagnosis.
"""

from __future__ import annotations

import json
import os
import re
from typing import Any

import httpx

_GEMINI_MODEL_RE = re.compile(r"^[a-zA-Z0-9._-]+$")

from anatomy_data import get_region_and_organ

DISCLAIMER = (
    "Chingu.AI provides educational health information only and is NOT a confirmed medical diagnosis "
    "or substitute for a qualified doctor. Do not start or stop prescribed medicines without consulting "
    "your doctor. In a medical emergency in India, call 112 or 108 immediately."
)


def is_gemini_configured() -> bool:
    return bool(os.getenv("GEMINI_API_KEY", "").strip())


def _rule_based_organ_assessment(
    payload: dict[str, Any],
    emergency_result: dict[str, Any],
) -> dict[str, Any]:
    region_id = payload.get("region_id", "")
    organ_id = payload.get("organ_id", "")
    region, organ = get_region_and_organ(region_id, organ_id)

    target_name = organ["name"] if organ else (region["name"] if region else region_id or "Selected area")
    region_name = region["name"] if region else region_id or "Body"
    specialty = (
        organ["specialty"]
        if organ
        else (region["specialty"] if region else "General Physician")
    )

    symptoms_desc = (payload.get("primary_problem") or payload.get("symptoms") or "").strip()
    pain_type = (payload.get("pain_type") or "").strip()
    duration = (payload.get("duration") or "Not specified").strip()
    severity = int(payload.get("severity") or 0)
    pattern = (payload.get("pattern") or "Not specified").strip()
    worsening = bool(payload.get("is_worsening", False))
    radiation = (payload.get("radiation") or "").strip()
    associated = payload.get("associated_symptoms") or []
    age = payload.get("age")
    history = (payload.get("medical_history") or "").strip()
    meds_taken = (payload.get("medications_taken") or "").strip()
    relieving_factors = (payload.get("relieving_factors") or "").strip()

    # Classify urgency into 4 required tiers
    if emergency_result.get("is_emergency"):
        urgency_level = "EMERGENCY"
        urgency_label = "Potential medical emergency"
    elif severity >= 7 or worsening or any(
        w in " ".join(associated).lower() + " " + symptoms_desc.lower()
        for w in ["high fever", "persistent vomiting", "blood", "swelling", "yellow", "severe", "cannot walk"]
    ):
        urgency_level = "URGENT_ASSESSMENT"
        urgency_label = "Urgent medical assessment required"
    elif any(k in duration.lower() for k in ["week", "month", "7", "8", "9", "10", "14"]) or severity >= 4 or history:
        urgency_level = "CONSULTATION"
        urgency_label = "Medical consultation recommended"
    else:
        urgency_level = "MONITOR"
        urgency_label = "General information / monitor symptoms"

    possible_causes_map: dict[str, list[str]] = {
        "head": [
            "Tension headache from stress, eye strain, dehydration, or neck posture",
            "Migraine or sinus congestion/inflammation",
            "Sleep disruption or blood pressure/blood sugar changes",
            "Less commonly, infection or neurological causes requiring medical evaluation",
        ],
        "neck": [
            "Cervical muscle strain or awkward sleeping/desk posture",
            "Upper respiratory or throat irritation/infection",
            "Thyroid-related enlargement or hormonal imbalance (if swelling/fatigue present)",
            "Cervical nerve irritation if pain spreads into the shoulder or arm",
        ],
        "chest": [
            "Muscle or rib-cage wall strain (pain worse on twisting or pressing)",
            "Acid reflux / heartburn or digestive discomfort",
            "Respiratory irritation, bronchitis, or asthma-related airway sensitivity",
            "Heart or lung circulation issues — always evaluate chest symptoms carefully",
        ],
        "abdomen": [
            "Acid reflux, gastritis, indigestion, or food sensitivity",
            "Gas, bloating, mild stomach infection, or bowel habit changes",
            "Gallbladder, liver, kidney, or appendix irritation depending on exact location",
            "Muscle strain in the abdominal wall",
        ],
        "pelvis": [
            "Urinary tract irritation or infection (especially if burning/frequency occurs)",
            "Muscle tension or pelvic floor strain",
            "Hormonal, menstrual, or reproductive-organ causes requiring clinical review",
            "Lower digestive tract discomfort or constipation",
        ],
        "back": [
            "Muscular strain, prolonged sitting, or heavy lifting",
            "Postural stiffness or mild joint/disc irritation",
            "Flank/kidney-related discomfort if pain is one-sided with urinary symptoms",
        ],
    }
    possible_causes = possible_causes_map.get(
        region_id,
        [
            "Muscle strain, overuse, or minor joint irritation",
            "Mild sprain, tendon inflammation, or posture-related load",
            "Nerve irritation or localized swelling if tingling/numbness occurs",
            "Underlying joint or circulation condition if persistent or worsening",
        ],
    )

    common_associated = (organ.get("common_symptoms") if organ else None) or [
        "Localized soreness or stiffness",
        "Mild fatigue",
        "Changes in comfort with movement or rest",
    ]

    precautions = [
        "Do not ignore rapidly worsening pain, high fever, faintness, or breathing difficulty.",
        "Avoid self-medicating with leftover prescription drugs or unverified painkillers.",
        "Keep notes of when symptoms started, what triggers them, and any temperature/BP readings.",
        "If symptoms persist beyond a few days or interfere with daily tasks, arrange a doctor visit.",
    ]

    safe_self_care = [
        "Rest the affected area or take quiet screen/activity breaks.",
        "Stay adequately hydrated with water or oral fluids (unless a doctor has restricted fluids).",
        "Use gentle comfort measures such as warm or cool compresses where appropriate for mild muscle aches.",
        "Maintain light, easy-to-digest meals if you have stomach discomfort.",
    ]

    when_to_consult = [
        "Symptoms last more than 3–5 days without improvement, or continue past 7–10 days.",
        "Pain interferes with sleep, eating, breathing, walking, or normal daily work.",
        "You notice new fever, persistent vomiting, unexplained swelling, numbness, or bleeding.",
        "You have existing heart, diabetes, blood pressure, kidney, or pregnancy considerations.",
    ]

    if urgency_level == "EMERGENCY":
        explanation = (
            f"Your reported details for the {target_name} triggered immediate safety red flags: "
            f"{'; '.join(emergency_result.get('reasons', ['Critical warning signs']))}. "
            "Do not wait for routine appointments or home visits. Call 112 or 108 immediately."
        )
    else:
        explanation = (
            f"This educational summary considers your {target_name} ({region_name}) report "
            f"(severity {severity}/10, duration: {duration}, pattern: {pattern}). "
            f"Based on the symptoms described, seeing a {specialty} or General Physician is recommended "
            f"for a proper physical exam if symptoms persist or worsen."
        )

    reported_summary = [
        f"Selected area: {target_name} ({region_name})",
        f"Main concern: {symptoms_desc or 'Not specified'}",
        f"Pain type: {pain_type or 'Not specified'} | Pattern: {pattern}",
        f"Severity: {severity}/10 | Duration: {duration}",
    ]
    if age:
        reported_summary.append(f"Age: {age} years")
    if radiation:
        reported_summary.append(f"Spreads to: {radiation}")
    if associated:
        reported_summary.append(f"Other symptoms: {', '.join(associated)}")
    if relieving_factors:
        reported_summary.append(f"Better / worse with: {relieving_factors}")
    if meds_taken:
        reported_summary.append(f"Medicines taken: {meds_taken}")
    if history:
        reported_summary.append(f"Medical history: {history}")

    return {
        "selected_area": target_name,
        "region_id": region_id,
        "organ_id": organ_id,
        "reported_symptoms": reported_summary,
        "possible_causes": possible_causes,
        "common_associated_symptoms": common_associated,
        "precautions": precautions,
        "safe_self_care": safe_self_care,
        "when_to_consult_doctor": when_to_consult,
        "recommended_specialty": specialty,
        "urgency_level": urgency_level,
        "urgency_label": urgency_label,
        "explanation": explanation,
        "emergency_alert": emergency_result if emergency_result.get("is_emergency") else None,
        "ai_source": "clinical_knowledge_base",
        "disclaimer": DISCLAIMER,
    }


async def generate_organ_assessment(
    payload: dict[str, Any],
    emergency_result: dict[str, Any],
) -> dict[str, Any]:
    """
    Generate structured 10-point organ health assessment.
    If emergency flags are triggered, return deterministic emergency guidance immediately
    without waiting for an LLM call.
    """
    baseline = _rule_based_organ_assessment(payload, emergency_result)
    if emergency_result.get("is_emergency") or not is_gemini_configured():
        return baseline

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model = os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip()
    if not _GEMINI_MODEL_RE.match(model):
        model = "gemini-2.0-flash"

    prompt = (
        "You are an educational healthcare assistant for Chingu.AI (India). "
        "Provide safe, beginner-friendly, non-diagnostic educational guidance ONLY as valid JSON. "
        "Never prescribe medicines, never diagnose, never suggest stopping prescribed medication.\n"
        f"Patient input JSON: {json.dumps(payload)}\n"
        f"Baseline organ info: {baseline['selected_area']} ({baseline['recommended_specialty']})\n"
        "Return JSON with exactly these keys:\n"
        '{"possible_causes": [str], "common_associated_symptoms": [str], "precautions": [str], '
        '"safe_self_care": [str], "when_to_consult_doctor": [str], "recommended_specialty": str, '
        '"urgency_level": "MONITOR|CONSULTATION|URGENT_ASSESSMENT", "explanation": str}'
    )

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                headers={"x-goog-api-key": api_key},
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
                },
            )
            resp.raise_for_status()
            data = resp.json()
            raw = data["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(raw)

            for key in (
                "possible_causes",
                "common_associated_symptoms",
                "precautions",
                "safe_self_care",
                "when_to_consult_doctor",
            ):
                if isinstance(parsed.get(key), list) and parsed[key]:
                    baseline[key] = [str(item) for item in parsed[key][:6]]

            if parsed.get("recommended_specialty"):
                baseline["recommended_specialty"] = str(parsed["recommended_specialty"])
            if parsed.get("urgency_level") in ("MONITOR", "CONSULTATION", "URGENT_ASSESSMENT"):
                baseline["urgency_level"] = parsed["urgency_level"]
                label_map = {
                    "MONITOR": "General information / monitor symptoms",
                    "CONSULTATION": "Medical consultation recommended",
                    "URGENT_ASSESSMENT": "Urgent medical assessment required",
                }
                baseline["urgency_label"] = label_map[baseline["urgency_level"]]
            if parsed.get("explanation"):
                baseline["explanation"] = str(parsed["explanation"])
            baseline["ai_source"] = f"gemini:{model}"
    except Exception:
        # Safe fallback to deterministic educational knowledge base
        baseline["ai_source"] = "clinical_knowledge_base"

    return baseline
