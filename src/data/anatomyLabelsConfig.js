/**
 * Direct 3D Anatomy Label Configuration & Extensible Language Dictionary
 * Prioritizes textbook-important structures, assigns crisp medical colors
 * (Red = Arteries, Blue = Veins, Yellow = Nerves), and prepares i18n hooks.
 */

export const LABEL_MODES = [
  { id: "important", label: "Important" },
  { id: "all", label: "All Labels" },
  { id: "selected", label: "Selected Only" },
  { id: "none", label: "Hide All" },
];

export const LABEL_SIZES = [
  { id: "sm", label: "S", fontSize: 10, rowHeight: 22 },
  { id: "md", label: "M", fontSize: 11.5, rowHeight: 26 },
  { id: "lg", label: "L", fontSize: 13, rowHeight: 30 },
];

export const LABEL_LANGUAGES = [
  { code: "en", name: "English" },
  { code: "hi", name: "हिन्दी (Beta)" },
  { code: "te", name: "తెలుగు (Beta)" },
  { code: "ta", name: "தமிழ் (Beta)" },
];

// Extensible medical label dictionary (falls back cleanly to English label)
const LABEL_TRANSLATIONS = {
  hi: {
    "Right Atrium": "दायाँ अलिंद (Right Atrium)",
    "Left Atrium": "बायाँ अलिंद (Left Atrium)",
    "Right Ventricle": "दायाँ निलय (Right Ventricle)",
    "Left Ventricle": "बायाँ निलय (Left Ventricle)",
    "Tricuspid Valve": "ट्राइकस्पिड वाल्व",
    "Mitral Valve (Bicuspid Valve)": "माइट्रल वाल्व",
    "Pulmonary Valve": "पल्मोनरी वाल्व",
    "Aortic Valve": "एओर्टिक वाल्व",
    "Interventricular Septum": "इंटरवेंट्रिकुलर सेप्टम",
    "Ascending Aorta": "महाधमनी (Aorta)",
    "Aortic Arch": "एओर्टिक आर्च",
    "Superior Vena Cava": "सुपीरियर वेना कावा",
    "Pulmonary Trunk": "पल्मोनरी ट्रंक",
    Heart: "हृदय (Heart)",
    Brain: "मस्तिष्क (Brain)",
    Liver: "यकृत (Liver)",
    Stomach: "आमाशय (Stomach)",
  },
  te: {
    "Right Atrium": "కుడి కర్ణిక (Right Atrium)",
    "Left Atrium": "ఎడమ కర్ణిక (Left Atrium)",
    "Right Ventricle": "కుడి జఠరిక (Right Ventricle)",
    "Left Ventricle": "ఎడమ జఠరిక (Left Ventricle)",
    Heart: "గుండె (Heart)",
    Brain: "మెదడు (Brain)",
    Liver: "కాలేయం (Liver)",
    Stomach: "జీర్ణాశయం (Stomach)",
  },
  ta: {
    "Right Atrium": "வலது ஏட்ரியம்",
    "Left Atrium": "இடது ஏட்ரியம்",
    "Right Ventricle": "வலது வென்ட்ரிக்கிள்",
    "Left Ventricle": "இடது வென்ட்ரிக்கிள்",
    Heart: "இதயம் (Heart)",
    Brain: "மூளை (Brain)",
    Liver: "கல்லீரல் (Liver)",
    Stomach: "வயிறு (Stomach)",
  },
};

export function localizeLabel(englishLabel, lang = "en") {
  if (lang === "en") return englishLabel;
  return LABEL_TRANSLATIONS[lang]?.[englishLabel] || englishLabel;
}

// Structures highlighted when "Important Structures Only" mode is selected
const IMPORTANT_INTERNAL_KEYWORDS = [
  "atrium",
  "ventricle",
  "tricuspid",
  "mitral",
  "pulmonary_valve",
  "aortic_valve",
  "interventricular_septum",
  "aorta",
  "aortic-arch",
  "pulmonary-trunk",
  "superior-vena-cava",
  "coronary",
  "anterior papillary",
  "right lobe of liver",
  "left lobe of liver",
  "caudate lobe",
  "porta hepatis",
  "cortex",
  "medulla",
  "hilum",
  "pyramid_l_a",
  "head of pancreas",
  "body of pancreas",
  "tail of pancreas",
  "neck of pancreas",
  "gastric surface",
  "diaphragmatic surface",
];

export const IMPORTANT_BODY_KEYS = new Set([
  // Head
  "brain", "cerebellum", "brainstem", "skull", "mandible", "eye_l", "eye_r", "cranial_nerves",
  // Neck
  "spine_cervical", "trachea", "larynx", "pharynx", "carotid_l", "carotid_r",
  // Chest
  "heart", "lung_l", "lung_r", "bronchi", "ribs_l", "ribs_r", "sternum", "diaphragm", "aorta", "vena_cava_superior", "pulmonary_vessels", "coronary_arteries",
  // Abdomen
  "liver", "gallbladder", "stomach", "pancreas", "spleen", "small_intestine", "colon", "appendix", "kidney_l", "kidney_r", "vena_cava_inferior",
  // Pelvis
  "bladder", "pelvis", "uterus", "ovary_l", "prostate",
  // Back
  "spine_thoracic", "spine_lumbar", "spinal_cord", "scapula_l",
  // Limbs
  "humerus_l", "forearm_l", "hand_l", "humerus_r", "forearm_r", "hand_r",
  "femur_l", "patella_l", "lower_leg_l", "foot_l", "femur_r", "patella_r", "lower_leg_r", "foot_r",
]);

export function isImportantInternalPart(part) {
  const hay = `${part.rawName || ""} ${part.label || ""}`.toLowerCase();
  if (hay.includes("papillary") && !hay.includes("anterior papillary")) return false;
  if (hay.includes("impression") || hay.includes("bare area")) return false;
  if (hay.includes("papilla_l_")) return false;
  if (hay.includes("pyramid_l_") && !hay.includes("pyramid_l_a")) return false;
  return IMPORTANT_INTERNAL_KEYWORDS.some((kw) => hay.includes(kw));
}

export function getSystemBorderColor(systemOrGroup, label = "") {
  const l = (label || "").toLowerCase();
  const s = (systemOrGroup || "").toLowerCase();
  if (s === "arteries" || l.includes("artery") || l.includes("aorta") || l.includes("coronary")) return "#ef4444";
  if (s === "veins" || l.includes("vein") || l.includes("vena cava") || l.includes("pulmonary trunk")) return "#3b82f6";
  if (s === "nerves" || l.includes("nerve") || l.includes("spinal cord")) return "#eab308";
  if (s === "valves" || l.includes("valve")) return "#f59e0b";
  if (s === "septum" || l.includes("septum")) return "#a855f7";
  if (s === "papillary" || l.includes("papillary")) return "#ec4899";
  if (s === "skeleton" || s === "bones") return "#e5dec9";
  if (s === "muscles") return "#dc6256";
  return "#2dd4bf";
}
