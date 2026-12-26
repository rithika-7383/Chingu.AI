/**
 * Chingu.AI — Dynamic Region-Aware Symptom Questionnaires &
 * Client-Side Deterministic Emergency Red-Flag Screener
 * (Runs instantly with zero network or AI latency before every questionnaire step.)
 */

export const RED_FLAG_OPTIONS = [
  { id: "chest_pressure", label: "Severe chest pain, pressure, or squeezing tightness" },
  { id: "breathing_difficulty", label: "Sudden or severe difficulty breathing" },
  { id: "facial_drooping", label: "Sudden facial drooping" },
  { id: "weakness_or_speech", label: "Sudden weakness, numbness on one side, or trouble speaking" },
  { id: "unconsciousness", label: "Fainting, collapse, or loss of consciousness" },
  { id: "severe_confusion", label: "Severe confusion or sudden disorientation" },
  { id: "severe_bleeding", label: "Severe or uncontrolled bleeding" },
  { id: "severe_allergic_reaction", label: "Severe allergic reaction (swollen lips/tongue/throat)" },
  { id: "sudden_severe_headache", label: "Sudden 'worst ever' headache with vision/neuro symptoms" },
  { id: "radiating_arm_jaw_pain", label: "Chest discomfort spreading to arm, jaw, neck, or back" },
];

const TEXT_RED_FLAGS = [
  { regex: /\bchest\s*(pain|pressure|tightness|crushing|squeezing)\b/i, reason: "Chest pain or pressure" },
  { regex: /\bheart\s*attack\b/i, reason: "Possible heart attack warning sign" },
  { regex: /\b(difficulty|trouble|severe|cannot|can't)\s*(to\s*)?breath(ing)?\b|\bshortness\s*of\s*breath\b|\bchoking\b/i, reason: "Breathing difficulty" },
  { regex: /\b(facial|face)\s*(droop|drooping)\b|\bslurred\s*speech\b|\bstroke\b|\bsudden\s*weakness\b/i, reason: "Possible stroke warning sign" },
  { regex: /\bunconscious\b|\bpassed\s*out\b|\bfaint(ed|ing)?\b|\bseizure\b/i, reason: "Loss of consciousness or seizure" },
  { regex: /\b(severe|uncontrolled|heavy)\s*bleed(ing)?\b|\bvomiting\s*blood\b/i, reason: "Severe bleeding" },
  { regex: /\b(anaphylax|tongue\s*swelling|throat\s*closing|severe\s*allergic)\b/i, reason: "Possible severe allergic reaction" },
  { regex: /\b(suicid|kill\s*myself|overdose|end\s*my\s*life)\b/i, reason: "Immediate safety / crisis support needed" },
  { regex: /\b(severe\s*confusion|worst\s*headache|thunderclap)\b/i, reason: "Sudden severe neurological warning sign" },
];

export function clientScreenEmergency({ text = "", redFlags = [], associated = [], severity = 0, regionId = "" } = {}) {
  const reasons = [];
  const combined = [text, ...(associated || [])].join(" ");

  for (const id of redFlags || []) {
    const found = RED_FLAG_OPTIONS.find((r) => r.id === id);
    if (found && !reasons.includes(found.label)) reasons.push(found.label);
  }

  for (const rule of TEXT_RED_FLAGS) {
    if (rule.regex.test(combined) && !reasons.includes(rule.reason)) {
      reasons.push(rule.reason);
    }
  }

  if (regionId === "chest" && Number(severity) >= 8 && /pain|tight|pressure|heavy/i.test(combined)) {
    if (!reasons.includes("Severe chest discomfort (8–10/10)")) {
      reasons.push("Severe chest discomfort (8–10/10)");
    }
  }

  const isEmergency = reasons.length > 0;
  return {
    is_emergency: isEmergency,
    severity: isEmergency ? "CRITICAL" : "NONE",
    title: "POTENTIAL MEDICAL EMERGENCY",
    reasons,
    immediate_instructions: isEmergency
      ? [
          "Stop all activity and sit or lie down safely.",
          "Call 112 (National Emergency) or 108 (Ambulance) in India immediately.",
          "Do not drive yourself or wait for a routine doctor appointment or home visit.",
          "If you are alone, contact a trusted person and unlock your door only if safe.",
        ]
      : [],
    emergency_numbers: { national_emergency: "112", ambulance: "108", medical_helpline: "104" },
  };
}

export const REGION_SYMPTOM_SUGGESTIONS = {
  head: ["Headache / pressure", "Dizziness / lightheadedness", "Eye strain / blurred vision", "Ear pain / ringing", "Sinus congestion", "Tooth or jaw ache"],
  neck: ["Sore throat", "Stiff neck", "Difficulty swallowing", "Swelling near thyroid", "Neck pain going to shoulder", "Hoarse voice"],
  chest: ["Mild soreness / muscle ache", "Heartburn / acidity", "Cough or congestion", "Rapid heartbeat / palpitations", "Pain worse when breathing deep", "Tightness or pressure"],
  abdomen: ["Acidity / burning", "Bloating / gas", "Upper stomach pain", "Lower-right belly pain", "Nausea / vomiting", "Constipation or loose motions"],
  pelvis: ["Burning while urinating", "Frequent urination", "Lower abdominal cramping", "Pelvic pressure / ache", "Irregular menstrual symptoms"],
  back: ["Lower back stiffness", "Upper back / shoulder blade ache", "One-sided flank pain", "Pain radiating down leg", "Muscle spasm after lifting"],
  default: ["Aching or soreness", "Stiffness / limited movement", "Swelling", "Tingling or numbness", "Recent bump or sprain", "Sharp pain with motion"],
};

export const REGION_ASSOCIATED_SYMPTOMS = {
  head: ["Fever", "Nausea / vomiting", "Light sensitivity", "Dizziness", "Blurred vision", "Neck stiffness"],
  neck: ["Fever", "Cough", "Swollen glands", "Voice change", "Fatigue", "Arm tingling"],
  chest: ["Cough", "Fever", "Sweating", "Nausea", "Dizziness", "Heartburn after meals"],
  abdomen: ["Fever", "Vomiting", "Loss of appetite", "Diarrhea", "Yellowing eyes/skin", "Burning urination"],
  pelvis: ["Fever", "Burning urination", "Back/flank ache", "Nausea", "Chills"],
  back: ["Fever", "Leg numbness/tingling", "Burning urination", "Stiffness in morning", "Swelling"],
  default: ["Swelling", "Warmth or redness", "Fever", "Bruising", "Tingling/numbness", "Weakness"],
};

export const PAIN_TYPES = [
  "No pain (discomfort / other symptom)",
  "Dull ache",
  "Sharp / stabbing",
  "Burning",
  "Throbbing / pulsing",
  "Cramping / squeezing",
  "Stiffness / tightness",
  "Tingling / numbness",
];

export const DURATION_OPTIONS = [
  "Started just now (< 1 hour)",
  "A few hours today",
  "1–2 days",
  "3–6 days",
  "7–14 days (1–2 weeks)",
  "More than 2 weeks",
  "On and off for months",
];
