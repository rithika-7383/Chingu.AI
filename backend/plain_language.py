"""
Chingu.AI — Plain-Language Medical Report & Medicine Explainer

Converts complex laboratory terminology and prescription shorthand into simple,
everyday English while preserving the original doctor-provided text verbatim.
NEVER diagnoses diseases, invents missing lab values, or changes prescribed dosages.
"""

from __future__ import annotations

import re
from typing import Any

# Simple glossary of common laboratory terms (educational only)
MEDICAL_TERM_GLOSSARY: list[dict[str, Any]] = [
    {
        "id": "hemoglobin",
        "patterns": [r"\bha?emoglobin\b", r"\bhb\b"],
        "term": "Haemoglobin (Hb)",
        "unit": "g/dL",
        "ref_min": 12.0,
        "ref_max": 17.0,
        "simple_definition": "Haemoglobin is a protein in your red blood cells that carries oxygen around your body.",
        "low_explanation": "Your haemoglobin level appears lower than the usual range shown on this report. A low result can have several causes (such as low iron, vitamin gaps, or other medical reasons). Please discuss it with your doctor.",
        "high_explanation": "Your haemoglobin level appears higher than the usual range shown on this report. Dehydration or other health factors can affect this. Please review it with your doctor.",
        "normal_explanation": "Your haemoglobin level looks within the usual range for carrying oxygen in the blood.",
    },
    {
        "id": "hba1c",
        "patterns": [r"\bhba1c\b", r"\ba1c\b", r"\bglycated\s*ha?emoglobin\b"],
        "term": "HbA1c (3-Month Blood Sugar Average)",
        "unit": "%",
        "ref_min": 4.0,
        "ref_max": 5.6,
        "simple_definition": "HbA1c estimates your average blood sugar level over the past 2 to 3 months.",
        "low_explanation": "This value is below the usual reference range. Ask your doctor if this is expected for you.",
        "high_explanation": "This average blood sugar level is above the usual range shown. That means more sugar has been present in your blood over recent months. Talk with your doctor about next steps.",
        "normal_explanation": "This 3-month average blood sugar reading is within the usual reference range.",
    },
    {
        "id": "fbs",
        "patterns": [r"\bfasting\s*(?:blood)?\s*(?:sugar|glucose)\b", r"\bfbs\b"],
        "term": "Fasting Blood Sugar (FBS)",
        "unit": "mg/dL",
        "ref_min": 70.0,
        "ref_max": 99.0,
        "simple_definition": "This measures how much sugar is in your blood after you have not eaten for several hours (usually overnight).",
        "low_explanation": "This reading is lower than usual. Low blood sugar can cause dizziness, shakiness, or sweating. Please share this result with your doctor.",
        "high_explanation": "Your morning blood sugar is higher than the usual fasting range. Meals, stress, sleep, or blood-sugar conditions can play a role. Please consult your doctor.",
        "normal_explanation": "Your fasting blood sugar is within the usual reference range.",
    },
    {
        "id": "ldl",
        "patterns": [r"\bldl(?:\s*cholesterol)?\b"],
        "term": "LDL ('Bad') Cholesterol",
        "unit": "mg/dL",
        "ref_min": 0.0,
        "ref_max": 100.0,
        "simple_definition": "LDL is a type of fat in the blood. Over time, extra LDL can build up inside blood vessels.",
        "low_explanation": "Lower LDL cholesterol is generally favorable, though your doctor can interpret it alongside your full report.",
        "high_explanation": "Your LDL cholesterol is higher than the usual target range. Your doctor can explain whether diet, exercise, or follow-up testing is appropriate for you.",
        "normal_explanation": "Your LDL cholesterol appears within the typical heart-healthy range.",
    },
    {
        "id": "total_cholesterol",
        "patterns": [r"\btotal\s*cholesterol\b"],
        "term": "Total Cholesterol",
        "unit": "mg/dL",
        "ref_min": 120.0,
        "ref_max": 200.0,
        "simple_definition": "Measures the overall amount of cholesterol (a fatty substance your body uses to build cells) in your blood.",
        "low_explanation": "Your total cholesterol is below the usual reference range shown. Ask your doctor if any follow-up is needed.",
        "high_explanation": "Your overall cholesterol is higher than the typical range. Your doctor will look at HDL, LDL, and triglycerides together to guide you.",
        "normal_explanation": "Your total cholesterol is within the usual reference range.",
    },
    {
        "id": "triglycerides",
        "patterns": [r"\btriglycerides\b"],
        "term": "Triglycerides",
        "unit": "mg/dL",
        "ref_min": 40.0,
        "ref_max": 150.0,
        "simple_definition": "Triglycerides are a type of blood fat made from extra calories, sweets, and energy your body stores.",
        "low_explanation": "Low triglycerides are usually not a concern on their own.",
        "high_explanation": "Your triglycerides are above the usual range. Recent meals, sweets, or certain health conditions can raise this value. Discuss it with your doctor.",
        "normal_explanation": "Your triglyceride level looks within the usual reference range.",
    },
    {
        "id": "tsh",
        "patterns": [r"\btsh\b", r"\bthyroid\s*stimulating\s*hormone\b"],
        "term": "TSH (Thyroid Test)",
        "unit": "mIU/L",
        "ref_min": 0.45,
        "ref_max": 4.5,
        "simple_definition": "TSH tells your thyroid gland how hard to work. The thyroid helps control your energy, weight, and body temperature.",
        "low_explanation": "A low TSH can sometimes mean the thyroid is more active than usual. Please review this with your doctor.",
        "high_explanation": "A higher TSH can sometimes mean the thyroid is working a bit slower than usual. Please discuss this reading with your doctor.",
        "normal_explanation": "Your TSH level is within the usual reference range.",
    },
    {
        "id": "vitamin_d",
        "patterns": [r"\bvitamin\s*d(?:\s*\(?25[-\s]*(?:oh|hydroxy)\)?)?\b"],
        "term": "Vitamin D (25-OH)",
        "unit": "ng/mL",
        "ref_min": 30.0,
        "ref_max": 100.0,
        "simple_definition": "Vitamin D helps your body absorb calcium for strong bones, teeth, muscles, and immune support.",
        "low_explanation": "Your Vitamin D is lower than the typical range shown. Limited sunlight or diet can contribute. Ask your doctor before starting any supplement dose.",
        "high_explanation": "Your Vitamin D is above the usual range shown. Too much Vitamin D can cause side effects — please ask your doctor about any supplements you take.",
        "normal_explanation": "Your Vitamin D level is within the usual reference range.",
    },
    {
        "id": "creatinine",
        "patterns": [r"\b(?:serum\s*)?creatinine\b"],
        "term": "Serum Creatinine (Kidney Filter Check)",
        "unit": "mg/dL",
        "ref_min": 0.6,
        "ref_max": 1.2,
        "simple_definition": "Creatinine is a natural waste product filtered out of your blood by your kidneys.",
        "low_explanation": "Slightly low creatinine is often linked to lower muscle mass, though your doctor can confirm.",
        "high_explanation": "Creatinine above the usual range can mean your kidneys need a closer check or you were mildly dehydrated. Please discuss this with your doctor.",
        "normal_explanation": "Your creatinine level appears within the usual range for healthy kidney filtering.",
    },
    {
        "id": "wbc",
        "patterns": [r"\bwbc\b", r"\bwhite\s*blood\s*cell", r"\bleucocytes\b", r"\btotal\s*count\b"],
        "term": "WBC (White Blood Cells)",
        "unit": "/µL",
        "ref_min": 4000.0,
        "ref_max": 11000.0,
        "simple_definition": "White blood cells are part of your immune system and help fight infections.",
        "low_explanation": "Your white blood cell count looks lower than the usual range. Please consult your doctor to interpret this safely.",
        "high_explanation": "A higher white blood cell count can occur during infection, inflammation, or stress. Please ask your doctor what this means for you.",
        "normal_explanation": "Your white blood cell count looks within the usual reference range.",
    },
]

# Non-numeric terms commonly appearing in reports
CONCEPT_GLOSSARY: dict[str, str] = {
    "hypertension": "High blood pressure — meaning blood pushes harder against the walls of your blood vessels than usual.",
    "dyslipidemia": "Unbalanced cholesterol or fat levels in the blood.",
    "anemia": "Having fewer healthy red blood cells or lower haemoglobin than usual, which can make you feel tired.",
    "anaemia": "Having fewer healthy red blood cells or lower haemoglobin than usual, which can make you feel tired.",
    "hypothyroidism": "An underactive thyroid gland that may slow energy levels and metabolism.",
    "benign": "Non-cancerous / generally harmless growth or finding.",
    "bilateral": "Present on both the left and right sides.",
    "mild": "Slight or small in degree — not severe.",
    "unremarkable": "Normal-looking; nothing unusual stood out in this part of the test.",
    "negative": "The test did NOT find the specific germ or condition it was checking for.",
    "positive": "The test detected what it was checking for — ask your doctor what that means in your case.",
    "pyrexia": "A medical word for fever (higher body temperature than usual).",
    "dyspepsia": "Indigestion, stomach discomfort, or acidity after eating.",
    "myalgia": "Muscle ache or soreness.",
    "edema": "Swelling caused by extra fluid trapped in body tissues.",
    "tachycardia": "A heartbeat that is faster than usual at rest.",
    "bradycardia": "A heartbeat that is slower than usual at rest.",
}


def explain_medical_report(original_text: str, category: str = "Lab Report") -> dict[str, Any]:
    text = (original_text or "").strip()
    lower = text.lower()
    findings: list[dict[str, Any]] = []
    terms_explained: list[dict[str, str]] = []
    seen_terms: set[str] = set()

    for entry in MEDICAL_TERM_GLOSSARY:
        for pat in entry["patterns"]:
            m = re.search(rf"(?:{pat})[^\d\n]{{0,22}}?(\d+(?:\.\d+)?)", text, re.IGNORECASE)
            if m and entry["id"] not in seen_terms:
                seen_terms.add(entry["id"])
                try:
                    val = float(m.group(1))
                except ValueError:
                    continue
                ref_min, ref_max = entry["ref_min"], entry["ref_max"]
                if val < ref_min:
                    status = "LOW"
                    meaning = entry["low_explanation"]
                elif val > ref_max:
                    status = "HIGH"
                    meaning = entry["high_explanation"]
                else:
                    status = "NORMAL"
                    meaning = entry["normal_explanation"]

                findings.append(
                    {
                        "name": entry["term"],
                        "value": f"{val:g} {entry['unit']}",
                        "reference_range": f"{ref_min:g} – {ref_max:g} {entry['unit']}",
                        "status": status,
                        "simple_explanation": meaning,
                    }
                )
                terms_explained.append(
                    {"term": entry["term"], "meaning": entry["simple_definition"]}
                )
                break

    for word, definition in CONCEPT_GLOSSARY.items():
        if re.search(rf"\b{word}\b", lower) and word not in seen_terms:
            seen_terms.add(word)
            terms_explained.append({"term": word.title(), "meaning": definition})

    abnormal = [f for f in findings if f["status"] != "NORMAL"]
    normal = [f for f in findings if f["status"] == "NORMAL"]
    uncertain = len(text) < 20

    if uncertain:
        summary = (
            "The uploaded text is very short or unclear, so Chingu.AI cannot safely interpret it. "
            "Please paste more text or upload a clearer photo/PDF of your report."
        )
    elif abnormal:
        summary = (
            f"We read your {category} and found {len(abnormal)} result(s) outside the typical reference range "
            f"and {len(normal)} result(s) within the usual range. Only your doctor can confirm what these mean together for your health."
        )
    elif findings:
        summary = (
            f"All {len(normal)} automatically recognized value(s) in your {category} appear within typical reference ranges. "
            "Always confirm against the exact reference ranges printed by your laboratory."
        )
    else:
        summary = (
            f"We preserved your original {category} text and explained any recognized medical terms below. "
            "No standard numeric lab values were automatically detected — please avoid guessing and review the original sheet with your doctor."
        )

    questions = [
        "Which results on this report are most important for my age and medical history?",
        "Do any of these values need a repeat test or follow-up check?",
        "Are there safe lifestyle or diet steps I should consider based on this report?",
    ]
    if abnormal:
        questions.insert(
            0,
            f"My {abnormal[0]['name']} appears {abnormal[0]['status'].lower()} ({abnormal[0]['value']}). What could cause this in my case?",
        )

    next_steps = (
        "Share this report with your doctor or prescribing physician for a personalized interpretation. "
        "Do not start, stop, or change any prescribed medicine based only on this summary."
    )

    return {
        "simple_summary": summary,
        "findings": findings,
        "normal_count": len(normal),
        "abnormal_count": len(abnormal),
        "terms_explained": terms_explained,
        "questions_for_doctor": questions,
        "what_to_do_next": next_steps,
        "ocr_uncertain": uncertain,
    }


# ---------------- MEDICINE PLAIN-LANGUAGE CONVERTER ----------------

FREQUENCY_PLAIN_MAP = {
    "1-0-0": ("Once every day, in the morning", "Morning"),
    "0-1-0": ("Once every day, in the afternoon", "Afternoon"),
    "0-0-1": ("Once every day, at night", "Night"),
    "1-0-1": ("Two times a day — once in the morning and once at night", "Morning & Night"),
    "1-1-1": ("Three times a day — morning, afternoon, and night", "Morning, Afternoon & Night"),
    "1-1-0": ("Two times a day — morning and afternoon", "Morning & Afternoon"),
    "0-1-1": ("Two times a day — afternoon and night", "Afternoon & Night"),
    "od": ("Once a day (follow the exact time your doctor wrote)", "Once Daily"),
    "bd": ("Two times a day (about 12 hours apart, unless your doctor advised otherwise)", "Twice Daily"),
    "bid": ("Two times a day (about 12 hours apart, unless your doctor advised otherwise)", "Twice Daily"),
    "tds": ("Three times a day", "Three Times Daily"),
    "tid": ("Three times a day", "Three Times Daily"),
    "qid": ("Four times a day", "Four Times Daily"),
    "hs": ("Once at bedtime (right before sleep)", "Bedtime"),
    "sos": ("Only when needed for the symptom — do not take regularly unless instructed", "As Needed (SOS)"),
    "prn": ("Only when needed for the symptom — do not take regularly unless instructed", "As Needed"),
    "weekly": ("Once a week (on the same day each week)", "Once Weekly"),
}

MEDICINE_EDUCATION_DB = {
    "metformin": {
        "used_for": "Helps lower and steady blood sugar levels (commonly prescribed for Type 2 diabetes).",
        "precautions": "Usually taken with or after food to reduce stomach upset. Do not stop suddenly without talking to your doctor.",
        "side_effects": "Mild stomach upset, nausea, or loose motions (often improve over time).",
        "storage": "Keep in a cool, dry place away from direct sunlight and moisture.",
    },
    "glycomet": {
        "used_for": "Helps manage blood sugar levels (usually prescribed for Type 2 diabetes).",
        "precautions": "Take exactly as prescribed around meal times. Carry a small sweet snack if your doctor warned about low blood sugar.",
        "side_effects": "Stomach upset, dizziness, or low blood sugar if meals are skipped.",
        "storage": "Store in a cool, dry place out of children's reach.",
    },
    "telmisartan": {
        "used_for": "Helps relax blood vessels to lower high blood pressure and protect the heart and kidneys.",
        "precautions": "Never stop taking blood-pressure medicine suddenly without checking with your doctor. Stand up slowly if you feel dizzy.",
        "side_effects": "Mild dizziness when standing up, fatigue, or headache.",
        "storage": "Keep in original foil strip at room temperature, away from moisture.",
    },
    "telma": {
        "used_for": "Helps lower high blood pressure and support heart health (contains telmisartan).",
        "precautions": "Take regularly at the same time each day as prescribed. Do not stop on your own.",
        "side_effects": "Occasional lightheadedness or mild tiredness.",
        "storage": "Store dry at room temperature in the blister pack.",
    },
    "atorvastatin": {
        "used_for": "Helps lower 'bad' (LDL) cholesterol and protect blood vessels supplying the heart.",
        "precautions": "Tell your doctor if you notice unusual muscle pain or weakness.",
        "side_effects": "Mild muscle soreness, digestive discomfort, or headache.",
        "storage": "Keep in a cool, dry place below 25°C.",
    },
    "atorva": {
        "used_for": "Helps lower blood cholesterol to protect your heart (contains atorvastatin).",
        "precautions": "Do not skip or stop without medical advice. Report unusual muscle aches to your doctor.",
        "side_effects": "Occasional mild muscle ache or stomach upset.",
        "storage": "Store in a cool, dry place away from heat.",
    },
    "pantoprazole": {
        "used_for": "Reduces excess stomach acid to ease acidity, heartburn, or protect the stomach lining.",
        "precautions": "Doctors commonly advise taking this before breakfast on an empty stomach. Follow your prescription.",
        "side_effects": "Headache, mild nausea, or gas.",
        "storage": "Keep tightly sealed at room temperature, away from moisture.",
    },
    "paracetamol": {
        "used_for": "Commonly used to relieve mild-to-moderate pain and reduce fever.",
        "precautions": "Avoid taking more than one medicine containing paracetamol at the same time. Follow the dose on your prescription.",
        "side_effects": "Generally well tolerated at prescribed doses; overdose can seriously harm the liver.",
        "storage": "Store in a cool, dry place out of reach of children.",
    },
    "aspirin": {
        "used_for": "At low doctor-prescribed doses, helps prevent blood clots to protect the heart or brain.",
        "precautions": "Do NOT take or stop low-dose aspirin without checking with your doctor, as it can irritate the stomach or cause bleeding.",
        "side_effects": "Stomach irritation, acidity, or easier bruising.",
        "storage": "Keep dry at room temperature.",
    },
    "ecosprin": {
        "used_for": "Low-dose aspirin prescribed by doctors to help prevent blood clots and protect heart arteries.",
        "precautions": "Take exactly as your doctor instructed (often after food). Never stop heart medicines without medical guidance.",
        "side_effects": "Mild acidity, stomach discomfort, or easy bruising.",
        "storage": "Keep in original strip, away from heat and humidity.",
    },
}


def simplify_instruction_text(raw: str) -> str:
    txt = (raw or "").strip()
    if not txt:
        return "Follow the exact instruction given by your prescribing doctor or pharmacist."
    s = txt
    replacements = [
        (r"\bpo\b|\borally\b", "by mouth"),
        (r"\btwice\s+daily\b|\bbid\b|\bbd\b", "two times a day"),
        (r"\bonce\s+daily\b|\bod\b", "once a day"),
        (r"\bthree\s+times\s+daily\b|\btid\b|\btds\b", "three times a day"),
        (r"\bpc\b|\bafter\s+meals?\b|\bafter\s+food\b", "after eating food"),
        (r"\bac\b|\bbefore\s+meals?\b|\bbefore\s+food\b", "before eating food"),
        (r"\bhs\b|\bat\s+bedtime\b", "right before you go to sleep"),
        (r"\bempty\s+stomach\b", "on an empty stomach (before eating)"),
        (r"\bmay\s+cause\s+drowsiness\b", "this medicine may make you feel sleepy — be careful when driving or doing tasks that need full attention"),
    ]
    for pattern, repl in replacements:
        s = re.sub(pattern, repl, s, flags=re.IGNORECASE)
    return s


def build_plain_medicine_record(
    medicine_name: str,
    dosage: str = "",
    frequency_raw: str = "",
    doctor_instructions: str = "",
    original_prescription: str = "",
) -> dict[str, Any]:
    name_clean = medicine_name.strip()
    freq_key = (frequency_raw or "").strip().lower()
    freq_simple, when_label = FREQUENCY_PLAIN_MAP.get(
        freq_key,
        (
            simplify_instruction_text(frequency_raw)
            if frequency_raw.strip()
            else "Frequency not confirmed — check your original prescription or ask your pharmacist.",
            "Confirm timing with doctor",
        ),
    )

    edu = None
    lower_name = name_clean.lower()
    for key, info in MEDICINE_EDUCATION_DB.items():
        if key in lower_name:
            edu = info
            break

    needs_confirmation = not dosage.strip() or not frequency_raw.strip()

    return {
        "medicine_name": name_clean,
        "dosage": dosage.strip() or "Not specified — confirm on prescription",
        "frequency_raw": frequency_raw.strip(),
        "frequency_simple": freq_simple,
        "when_to_take": when_label,
        "doctor_instructions": doctor_instructions.strip() or "",
        "doctor_instructions_simple": simplify_instruction_text(doctor_instructions),
        "used_for": (
            edu["used_for"]
            if edu
            else "General educational info for this exact brand is not in our local list. Confirm its purpose with your doctor or pharmacist."
        ),
        "precautions": (
            edu["precautions"]
            if edu
            else "Follow only your doctor's exact prescribed dose. Do not start, stop, or adjust medicines on your own."
        ),
        "side_effects": (
            edu["side_effects"]
            if edu
            else "Check the medicine leaflet or ask your pharmacist about possible side effects."
        ),
        "storage_info": (
            edu["storage"]
            if edu
            else "Store in a cool, dry place away from direct sunlight and out of reach of children."
        ),
        "original_prescription": original_prescription.strip(),
        "needs_confirmation": needs_confirmation,
        "source_note": "Doctor-provided dosage & instructions are kept separate from general educational information.",
    }
