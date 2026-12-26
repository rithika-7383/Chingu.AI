"""
Chingu.AI — Independent Deterministic Emergency Screening Engine

CRITICAL SAFETY DESIGN:
- Never depends on generative AI, network access, or external APIs.
- Flags potentially life-threatening warning signs immediately.
- Advises emergency number 112 (India national emergency) / 108 (ambulance).
- Never routes emergencies to routine appointment booking or home-visit queues.
"""

from __future__ import annotations

import re
from typing import Any

INDIA_EMERGENCY_NUMBERS = {
    "national_emergency": "112",
    "ambulance": "108",
    "medical_helpline": "104",
    "mental_health_kiran": "1800-599-0019",
}

EMERGENCY_RULES: list[dict[str, Any]] = [
    {
        "id": "cardiac_chest_emergency",
        "category": "Possible Heart / Cardiac Emergency",
        "severity": "CRITICAL",
        "patterns": [
            r"\bchest\s*(pain|pressure|tightness|heaviness|crushing|squeezing)\b",
            r"\bheart\s*attack\b",
            r"\bpain\s*(spreading|radiating)\s*to\s*(left\s*)?(arm|jaw|neck|back|shoulder)\b",
            r"\bcrushing\s*pain\b",
        ],
        "label": "Chest pain, pressure, tightness, or pain spreading to arm/jaw/back",
        "instructions": [
            "Stop all activity immediately and sit or lie down comfortably.",
            "Call 112 or 108 for emergency ambulance services right away. Do not drive yourself.",
            "Loosen tight clothing around your neck and chest.",
            "If you are alone, unlock your front door if safe so help can reach you.",
            "Stay on the line with emergency services and follow their instructions.",
        ],
    },
    {
        "id": "respiratory_emergency",
        "category": "Breathing / Airway Emergency",
        "severity": "CRITICAL",
        "patterns": [
            r"\b(severe|sudden|cannot|can't|trouble|difficulty|struggling)\s*(to\s*)?(breath|breathing)\b",
            r"\bshortness\s*of\s*breath\b",
            r"\bbreathless(ness)?\b",
            r"\bchoking\b",
            r"\bblue\s*(lips|face|fingers|skin)\b",
            r"\bgasping\b",
        ],
        "label": "Sudden or severe difficulty breathing",
        "instructions": [
            "Call 112 or 108 immediately.",
            "Sit upright and lean slightly forward to help your airways stay open.",
            "Loosen tight clothing around your throat or chest.",
            "If you have a doctor-prescribed rescue inhaler or emergency medication, keep it within reach.",
        ],
    },
    {
        "id": "stroke_fast_emergency",
        "category": "Possible Stroke (Brain Emergency)",
        "severity": "CRITICAL",
        "patterns": [
            r"\b(facial|face)\s*(droop|drooping|numb|weak)\b",
            r"\b(slurred|difficulty|trouble|cannot|can't)\s*(speech|speaking|talking)\b",
            r"\bsudden\s*(weakness|numbness|paralysis)\b",
            r"\bone\s*side\s*(weak|numb|paralysis)\b",
            r"\bstroke\b",
            r"\bsudden\s*(vision\s*loss|double\s*vision|blindness)\b",
        ],
        "label": "Possible stroke warning signs (face drooping, arm weakness, speech difficulty)",
        "instructions": [
            "Call 112 or 108 immediately — stroke treatment is extremely time-sensitive.",
            "Note the exact time the symptoms started to tell the emergency team.",
            "Do NOT eat, drink, or take medications by mouth while waiting.",
            "Lie down safely with your head slightly raised on a pillow.",
        ],
    },
    {
        "id": "consciousness_neuro_emergency",
        "category": "Loss of Consciousness / Severe Neurological Warning",
        "severity": "CRITICAL",
        "patterns": [
            r"\bunconscious\b",
            r"\bpassed\s*out\b",
            r"\bfaint(ed|ing)?\b",
            r"\bseizure\b",
            r"\bconvulsion\b",
            r"\bsevere\s*confusion\b",
            r"\bsudden\s*severe\s*headache\b",
            r"\bworst\s*headache\b",
            r"\bthunderclap\s*headache\b",
        ],
        "label": "Unconsciousness, fainting, seizure, severe confusion, or sudden severe headache",
        "instructions": [
            "Call 112 or 108 immediately.",
            "If someone else is present, help the person stay safe from falling or injury.",
            "If unconscious and breathing, gently place them on their side (recovery position).",
            "Do NOT put anything in their mouth.",
        ],
    },
    {
        "id": "severe_bleeding_emergency",
        "category": "Severe Bleeding / Trauma Emergency",
        "severity": "CRITICAL",
        "patterns": [
            r"\b(severe|uncontrolled|heavy|non-?stop)\s*bleed(ing)?\b",
            r"\bvomiting\s*blood\b",
            r"\bcoughing\s*up\s*blood\b",
            r"\bblood\s*in\s*stool.*(heavy|large|severe|black)\b",
        ],
        "label": "Severe or uncontrolled bleeding",
        "instructions": [
            "Call 112 or 108 immediately.",
            "Apply firm, steady pressure on the bleeding area using a clean cloth.",
            "Do not remove a soaked cloth; place another clean cloth on top and keep pressing.",
            "Lie down and stay as calm as possible.",
        ],
    },
    {
        "id": "anaphylaxis_emergency",
        "category": "Possible Severe Allergic Reaction",
        "severity": "CRITICAL",
        "patterns": [
            r"\b(severe\s*allergic|anaphylaxis|anaphylactic)\b",
            r"\b(tongue|throat|lips|face)\s*(swelling|swollen)\b",
            r"\bthroat\s*closing\b",
        ],
        "label": "Severe allergic reaction or swelling of throat/tongue/lips",
        "instructions": [
            "Call 112 or 108 immediately.",
            "If you carry a doctor-prescribed epinephrine auto-injector, use it as instructed by your doctor.",
            "Sit upright if breathing is hard; lie flat with legs raised if feeling dizzy.",
        ],
    },
    {
        "id": "self_harm_crisis",
        "category": "Immediate Mental Health / Safety Support",
        "severity": "CRITICAL",
        "patterns": [
            r"\bsuicid(e|al)\b",
            r"\bkill\s*myself\b",
            r"\bself[\s-]*harm\b",
            r"\bend\s*my\s*life\b",
            r"\boverdose\b",
        ],
        "label": "Possible overdose or immediate safety crisis",
        "instructions": [
            "Please reach out right now: call 112 (Emergency) or Tele-MANAS / Kiran Helpline 1800-599-0019 (India, 24/7 free & confidential).",
            "Move to a safe place and contact a trusted friend or family member immediately.",
            "If you have taken an overdose, call 112 or go to the nearest hospital emergency department right away.",
        ],
    },
    {
        "id": "severe_abdominal_or_fever",
        "category": "High-Risk Acute Warning Sign",
        "severity": "HIGH",
        "patterns": [
            r"\b(unbearable|excruciating|severe\s*sudden)\s*(stomach|abdominal|belly)\s*pain\b",
            r"\b(104|105)\s*°?\s*f\b",
            r"\brigid\s*abdomen\b",
            r"\bstiff\s*neck.*fever\b",
            r"\bfever.*stiff\s*neck\b",
        ],
        "label": "Severe acute abdominal pain or dangerously high fever",
        "instructions": [
            "Seek urgent emergency medical evaluation at the nearest hospital.",
            "Call 112 or 108 if symptoms worsen, you feel faint, or cannot keep fluids down.",
            "Do NOT eat, drink, or take painkillers that may mask symptoms before being examined.",
        ],
    },
]

STRUCTURED_RED_FLAG_MAP: dict[str, tuple[str, list[str]]] = {
    "chest_pressure": (
        "Chest pressure or crushing tightness",
        EMERGENCY_RULES[0]["instructions"],
    ),
    "radiating_arm_jaw_pain": (
        "Pain spreading to arm, jaw, neck, or back",
        EMERGENCY_RULES[0]["instructions"],
    ),
    "breathing_difficulty": (
        "Sudden or severe difficulty breathing",
        EMERGENCY_RULES[1]["instructions"],
    ),
    "facial_drooping": (
        "Sudden facial drooping",
        EMERGENCY_RULES[2]["instructions"],
    ),
    "weakness_or_speech": (
        "Sudden weakness, numbness, or difficulty speaking",
        EMERGENCY_RULES[2]["instructions"],
    ),
    "unconsciousness": (
        "Unconsciousness or fainting",
        EMERGENCY_RULES[3]["instructions"],
    ),
    "severe_confusion": (
        "Severe confusion or sudden disorientation",
        EMERGENCY_RULES[3]["instructions"],
    ),
    "severe_bleeding": (
        "Severe uncontrolled bleeding",
        EMERGENCY_RULES[4]["instructions"],
    ),
    "severe_allergic_reaction": (
        "Severe allergic reaction with breathing or throat swelling",
        EMERGENCY_RULES[5]["instructions"],
    ),
    "sudden_severe_headache": (
        "Sudden severe headache with neurological symptoms",
        EMERGENCY_RULES[3]["instructions"],
    ),
}


def screen_emergency(
    text: str = "",
    red_flags: list[str] | None = None,
    severity: int | None = None,
    region_id: str | None = None,
    associated_symptoms: list[str] | None = None,
) -> dict[str, Any]:
    """
    Screen free text, structured red flags, pain severity, and region for emergencies.
    Returns an immediate deterministic response without calling any LLM.
    """
    combined_parts = [text or ""]
    if associated_symptoms:
        combined_parts.extend(associated_symptoms)
    combined = " ".join(combined_parts).lower().strip()

    matched_reasons: list[str] = []
    matched_categories: list[str] = []
    instructions: list[str] = []
    highest_severity = "NONE"

    # 1. Check structured boolean/checkbox red flags
    for flag in red_flags or []:
        if flag in STRUCTURED_RED_FLAG_MAP:
            label, flag_instructions = STRUCTURED_RED_FLAG_MAP[flag]
            if label not in matched_reasons:
                matched_reasons.append(label)
            for inst in flag_instructions:
                if inst not in instructions:
                    instructions.append(inst)
            highest_severity = "CRITICAL"

    # 2. Check regex text rules
    for rule in EMERGENCY_RULES:
        if any(re.search(pat, combined, re.IGNORECASE) for pat in rule["patterns"]):
            if rule["label"] not in matched_reasons:
                matched_reasons.append(rule["label"])
            if rule["category"] not in matched_categories:
                matched_categories.append(rule["category"])
            for inst in rule["instructions"]:
                if inst not in instructions:
                    instructions.append(inst)
            if rule["severity"] == "CRITICAL":
                highest_severity = "CRITICAL"
            elif highest_severity == "NONE":
                highest_severity = "HIGH"

    # 3. High-severity chest/head combination rule
    if (
        region_id in ("chest", "heart", "lungs", "left_lung", "right_lung")
        and severity is not None
        and severity >= 8
        and ("chest pain" in combined or "pressure" in combined or "tight" in combined or "pain" in combined)
    ):
        label = "Severe chest discomfort (severity 8–10/10)"
        if label not in matched_reasons:
            matched_reasons.append(label)
        for inst in EMERGENCY_RULES[0]["instructions"]:
            if inst not in instructions:
                instructions.append(inst)
        highest_severity = "CRITICAL"

    if (
        region_id in ("head", "brain")
        and severity is not None
        and severity >= 9
        and ("sudden" in combined or "headache" in combined or "vision" in combined or "dizzy" in combined)
    ):
        label = "Sudden very severe head pain (severity 9–10/10)"
        if label not in matched_reasons:
            matched_reasons.append(label)
        for inst in EMERGENCY_RULES[3]["instructions"]:
            if inst not in instructions:
                instructions.append(inst)
        highest_severity = "CRITICAL"

    is_emergency = highest_severity in ("CRITICAL", "HIGH")

    if not instructions and is_emergency:
        instructions = [
            "Call 112 or 108 immediately.",
            "Do not attempt to drive yourself to the hospital.",
        ]

    return {
        "is_emergency": is_emergency,
        "severity": highest_severity,
        "urgency_level": (
            "EMERGENCY"
            if highest_severity == "CRITICAL"
            else "URGENT"
            if highest_severity == "HIGH"
            else "NONE"
        ),
        "title": "POTENTIAL MEDICAL EMERGENCY" if is_emergency else "No immediate emergency red flags detected",
        "reasons": matched_reasons,
        "categories": matched_categories,
        "immediate_instructions": instructions,
        "emergency_numbers": INDIA_EMERGENCY_NUMBERS,
        "block_routine_booking": is_emergency,
        "screening_engine": "deterministic_rules_v2",
        "disclaimer": (
            "This automated red-flag check is for immediate safety awareness and is not a medical diagnosis. "
            "If you feel you are in danger or symptoms are rapidly worsening, call 112 or 108 immediately."
        ),
    }
