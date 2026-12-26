/**
 * Complete medical mapping for BodyParts3D 4.0 + HuBMAP HRA + open-anatomy-3d GLB catalog.
 * Preserves authentic medical visualization colors:
 * - Muscles: rich reddish-brown striated tones
 * - Bones: warm ivory/cream
 * - Arteries: vivid red
 * - Veins: vivid blue
 * - Nerves: golden yellow
 * - Organs: natural distinguishable medical colors
 */

export const SYSTEM_META = {
  skin: { label: "Skin", color: "#e9b596", opacity: 0.25 },
  muscles: { label: "Muscles", color: "#b5463d", opacity: 0.96, roughness: 0.56 },
  skeleton: { label: "Bones", color: "#efe6d2", opacity: 0.92, roughness: 0.65 },
  organs: { label: "Organs", color: "#c94c4c", opacity: 1.0, roughness: 0.36 },
  vessels: { label: "Vessels", color: "#c0392b", opacity: 1.0, roughness: 0.38 },
  nerves: { label: "Nerves", color: "#f2c14e", opacity: 1.0, roughness: 0.42 },
};

export const PICK_PRIORITY = {
  skin: 0,
  muscles: 2,
  skeleton: 3,
  vessels: 4,
  nerves: 5,
  organs: 6,
  joints: 7,
};

export const VIEW_PRESETS = {
  atlas: {
    label: "Anatomy Atlas",
    layers: { skin: true, muscles: false, skeleton: true, organs: true, vessels: true, nerves: true },
    skinStyle: "glass",
  },
  muscular: {
    label: "Muscular Body",
    layers: { skin: true, muscles: true, skeleton: false, organs: false, vessels: false, nerves: false },
    skinStyle: "glass",
  },
  skeletal: {
    label: "Skeleton & Nerves",
    layers: { skin: true, muscles: false, skeleton: true, organs: false, vessels: false, nerves: true },
    skinStyle: "glass",
  },
  vascular: {
    label: "Vessels & Organs",
    layers: { skin: true, muscles: false, skeleton: false, organs: true, vessels: true, nerves: false },
    skinStyle: "glass",
  },
  solid_skin: {
    label: "Outer Body",
    layers: { skin: true, muscles: false, skeleton: false, organs: false, vessels: false, nerves: false },
    skinStyle: "solid",
  },
};

export const CATEGORY_TO_SPECIALTY = {
  Cardiovascular: "Cardiologist",
  Respiratory: "Pulmonologist",
  Digestive: "Gastroenterologist",
  Neurological: "Neurologist",
  Endocrine: "Endocrinologist",
  "Renal / Urinary": "Urologist",
  Reproductive: "Gynaecologist",
  "Eye / Sensory": "Ophthalmologist",
  "Oral / ENT": "ENT Specialist",
  "Immune / Lymphatic": "General Physician",
  Skin: "Dermatologist",
  Musculoskeletal: "Orthopaedic Specialist",
  Skeletal: "Orthopaedic Specialist",
};

/**
 * Returns crisp, anatomically accurate medical color for every catalog entry.
 */
export function getMedicalColor(key, meta) {
  if (meta?.color) return meta.color;
  const k = (key || "").toLowerCase();
  const sys = meta?.system || "";
  if (sys === "vessels") {
    if (k.includes("pulmonary")) return "#8e4bb0";
    if (k.includes("vein") || k.includes("vena_cava")) return "#2563eb";
    return "#dc2626";
  }
  if (sys === "nerves") return "#eab308";
  if (sys === "skeleton") return "#efe6d2";
  if (sys === "muscles") return "#b5463d";
  return "#c94c4c";
}

export const KEY_TO_REGION = {
  // Head
  brain: "head",
  cerebellum: "head",
  brainstem: "head",
  pituitary: "head",
  skull: "head",
  mandible: "head",
  teeth: "head",
  tongue: "head",
  salivary_glands: "head",
  eye_l: "head",
  eye_r: "head",
  cranial_nerves: "head",
  arteries_head: "head",
  // Neck
  spine_cervical: "neck",
  pharynx: "neck",
  larynx: "neck",
  trachea: "neck",
  carotid_l: "neck",
  carotid_r: "neck",
  neck_muscles_l: "neck",
  neck_muscles_r: "neck",
  // Chest
  heart: "chest",
  lung_l: "chest",
  lung_r: "chest",
  bronchi: "chest",
  thymus: "chest",
  esophagus: "chest",
  ribs_l: "chest",
  ribs_r: "chest",
  sternum: "chest",
  clavicle_l: "chest",
  clavicle_r: "chest",
  breast_l: "chest",
  breast_r: "chest",
  chest_muscles_l: "chest",
  chest_muscles_r: "chest",
  diaphragm: "chest",
  aorta: "chest",
  coronary_arteries: "chest",
  pulmonary_vessels: "chest",
  vena_cava_superior: "chest",
  arteries_thorax: "chest",
  veins_thorax: "chest",
  // Abdomen
  liver: "abdomen",
  gallbladder: "abdomen",
  stomach: "abdomen",
  pancreas: "abdomen",
  spleen: "abdomen",
  small_intestine: "abdomen",
  colon: "abdomen",
  appendix: "abdomen",
  kidney_l: "abdomen",
  kidney_r: "abdomen",
  adrenal_l: "abdomen",
  adrenal_r: "abdomen",
  abdominal_muscles: "abdomen",
  arteries_abdomen: "abdomen",
  veins_abdomen: "abdomen",
  vena_cava_inferior: "abdomen",
  // Pelvis
  pelvis: "pelvis",
  bladder: "pelvis",
  ureter_l: "pelvis",
  ureter_r: "pelvis",
  uterus: "pelvis",
  ovary_l: "pelvis",
  ovary_r: "pelvis",
  fallopian_tubes: "pelvis",
  vagina: "pelvis",
  prostate: "pelvis",
  reproductive: "pelvis",
  arteries_pelvis: "pelvis",
  veins_pelvis: "pelvis",
  // Back
  spine_thoracic: "back",
  spine_lumbar: "back",
  spinal_cord: "back",
  back_muscles_l: "back",
  back_muscles_r: "back",
  scapula_l: "back",
  scapula_r: "back",
  gluteal_l: "back",
  gluteal_r: "back",
  // Arms
  humerus_l: "left_arm",
  forearm_l: "left_arm",
  deltoid_l: "left_arm",
  upper_arm_muscles_l: "left_arm",
  forearm_muscles_l: "left_arm",
  arteries_arm_l: "left_arm",
  veins_arm_l: "left_arm",
  humerus_r: "right_arm",
  forearm_r: "right_arm",
  deltoid_r: "right_arm",
  upper_arm_muscles_r: "right_arm",
  forearm_muscles_r: "right_arm",
  arteries_arm_r: "right_arm",
  veins_arm_r: "right_arm",
  // Hands
  hand_l: "left_hand",
  hand_muscles_l: "left_hand",
  hand_r: "right_hand",
  hand_muscles_r: "right_hand",
  // Legs
  femur_l: "left_leg",
  patella_l: "left_leg",
  lower_leg_l: "left_leg",
  thigh_muscles_l: "left_leg",
  hamstring_l: "left_leg",
  calf_l: "left_leg",
  shin_muscles_l: "left_leg",
  hip_muscles_l: "left_leg",
  arteries_leg_l: "left_leg",
  veins_leg_l: "left_leg",
  femur_r: "right_leg",
  patella_r: "right_leg",
  lower_leg_r: "right_leg",
  thigh_muscles_r: "right_leg",
  hamstring_r: "right_leg",
  calf_r: "right_leg",
  shin_muscles_r: "right_leg",
  hip_muscles_r: "right_leg",
  arteries_leg_r: "right_leg",
  veins_leg_r: "right_leg",
  // Feet
  foot_l: "left_foot",
  foot_muscles_l: "left_foot",
  foot_r: "right_foot",
  foot_muscles_r: "right_foot",
};

/**
 * Extra contextual keys included when exploring a region in full-screen
 * so e.g. Chest also shows thoracic spine & spinal cord, Abdomen shows aorta & IVC.
 */
export const REGION_CONTEXT_KEYS = {
  chest: ["spine_thoracic", "spinal_cord", "aorta", "vena_cava_superior"],
  abdomen: ["aorta", "vena_cava_inferior", "spine_lumbar", "diaphragm"],
  head: ["carotid_l", "carotid_r", "spine_cervical"],
  neck: ["trachea", "esophagus", "arteries_head", "spinal_cord"],
  back: ["kidney_l", "kidney_r", "ribs_l", "ribs_r", "pelvis"],
  pelvis: ["spine_lumbar", "colon", "arteries_pelvis", "veins_pelvis"],
};

export function getRegionForKey(key, entrySystem = "") {
  if (KEY_TO_REGION[key]) return KEY_TO_REGION[key];
  const k = (key || "").toLowerCase();
  if (k.includes("head") || k.includes("skull") || k.includes("brain") || k.includes("face") || k.includes("eye")) return "head";
  if (k.includes("neck") || k.includes("carotid") || k.includes("cervical") || k.includes("larynx") || k.includes("pharynx")) return "neck";
  if (k.includes("heart") || k.includes("lung") || k.includes("thorax") || k.includes("rib") || k.includes("chest") || k.includes("pectoral") || k.includes("sternum") || k.includes("coronary") || k.includes("pulmonary")) return "chest";
  if (k.includes("abdom") || k.includes("liver") || k.includes("stomach") || k.includes("kidney") || k.includes("pancreas") || k.includes("spleen") || k.includes("intestin") || k.includes("colon") || k.includes("gall") || k.includes("appendix")) return "abdomen";
  if (k.includes("pelv") || k.includes("bladder") || k.includes("uterus") || k.includes("ovary") || k.includes("prostate")) return "pelvis";
  if (k.includes("spine") || k.includes("back") || k.includes("glute") || k.includes("scapula") || k.includes("latissimus") || k.includes("trapezius")) return "back";
  if (k.includes("hand")) return k.endsWith("_l") ? "left_hand" : "right_hand";
  if (k.includes("foot")) return k.endsWith("_l") ? "left_foot" : "right_foot";
  if (k.includes("arm") || k.includes("humerus") || k.includes("forearm") || k.includes("deltoid") || k.includes("bicep") || k.includes("tricep")) {
    return k.endsWith("_l") ? "left_arm" : "right_arm";
  }
  if (k.includes("leg") || k.includes("thigh") || k.includes("calf") || k.includes("femur") || k.includes("patella") || k.includes("shin") || k.includes("hamstring") || k.includes("quad") || k.includes("hip")) {
    return k.endsWith("_l") ? "left_leg" : "right_leg";
  }
  return entrySystem === "organs" ? "abdomen" : "chest";
}

export function doesKeyBelongToRegion(key, regionId, system = "") {
  if (getRegionForKey(key, system) === regionId) return true;
  return (REGION_CONTEXT_KEYS[regionId] || []).includes(key);
}

/**
 * Beginner-friendly medical details shown inside the full-screen organ explorer.
 */
export const ORGAN_DETAILS = {
  heart: {
    description: "A strong muscular organ about the size of a fist that pumps blood continuously.",
    function: "Sends oxygen-rich blood to the body and returns oxygen-poor blood to the lungs.",
    location: "Center-left of the chest, tucked behind the breastbone and between both lungs.",
    related: ["Left Lung", "Right Lung", "Aorta", "Coronary Arteries", "Superior Vena Cava"],
    healthTip: "Regular brisk walking, heart-healthy food, sleep, and blood pressure checks support heart health.",
  },
  lung_l: {
    description: "Two-lobed spongy breathing organ with a notch making room for the heart.",
    function: "Brings oxygen into the bloodstream and removes carbon dioxide when you breathe out.",
    location: "Left side of the chest inside the rib cage, resting on the diaphragm.",
    related: ["Right Lung", "Heart", "Bronchi", "Trachea", "Ribs"],
    healthTip: "Avoid tobacco smoke and polluted air; seek care early for persistent cough or breathlessness.",
  },
  lung_r: {
    description: "Three-lobed spongy breathing organ (slightly larger than the left lung).",
    function: "Absorbs oxygen from inhaled air and clears carbon dioxide from the blood.",
    location: "Right side of the chest inside the rib cage, sitting above the liver.",
    related: ["Left Lung", "Bronchi", "Trachea", "Diaphragm", "Liver"],
    healthTip: "Deep breathing and clean air help keep lung tissue flexible and strong.",
  },
  brain: {
    description: "The control center of the nervous system made of billions of nerve cells.",
    function: "Handles thinking, memory, emotions, language, vision, hearing, and body movement.",
    location: "Inside the protective bony skull at the top of the head.",
    related: ["Skull", "Cerebellum", "Brainstem", "Cranial Nerves", "Carotid Arteries"],
    healthTip: "Quality sleep, hydration, physical activity, and managing blood pressure protect brain health.",
  },
  liver: {
    description: "The body's largest internal solid organ and natural chemical filter.",
    function: "Filters blood, produces bile to digest fats, stores energy, and processes medicines.",
    location: "Upper right side of the abdomen, just below the rib cage and diaphragm.",
    related: ["Gallbladder", "Stomach", "Pancreas", "Diaphragm"],
    healthTip: "Limit excess alcohol, sugar, and unprescribed painkillers to protect liver cells.",
  },
  stomach: {
    description: "A stretchy J-shaped muscular sac that begins breaking down swallowed food.",
    function: "Mixes food with digestive acids and enzymes before moving it to the small intestine.",
    location: "Upper left-center abdomen, below the ribs and beside the liver.",
    related: ["Esophagus", "Liver", "Pancreas", "Small Intestine", "Spleen"],
    healthTip: "Regular balanced meals and staying upright after eating can reduce acidity and discomfort.",
  },
  kidney_l: {
    description: "Left bean-shaped blood-filtering organ roughly the size of a bar of soap.",
    function: "Removes waste products and extra fluid from the blood to form urine and balance salts.",
    location: "Left upper-back wall of the abdomen, shielded by the lower ribs.",
    related: ["Right Kidney", "Ureter (L)", "Urinary Bladder", "Aorta"],
    healthTip: "Stay well hydrated (as appropriate for you) and monitor blood pressure and blood sugar.",
  },
  kidney_r: {
    description: "Right bean-shaped filter (sits slightly lower than the left to make room for the liver).",
    function: "Filters waste, balances minerals, regulates blood pressure, and produces urine.",
    location: "Right upper-back wall of the abdomen, behind the liver.",
    related: ["Left Kidney", "Ureter (R)", "Liver", "Urinary Bladder"],
    healthTip: "Avoid excessive over-the-counter NSAID painkillers unless guided by your doctor.",
  },
  pancreas: {
    description: "A soft leaf-shaped gland nestled behind the stomach.",
    function: "Makes digestive enzymes and releases insulin to regulate blood sugar levels.",
    location: "Deep in the upper abdomen, behind the stomach and across the spine.",
    related: ["Stomach", "Liver", "Gallbladder", "Small Intestine"],
    healthTip: "Balanced diets and regular checkups help catch blood sugar changes early.",
  },
  spleen: {
    description: "A fist-sized immune and blood-filtering organ on the upper left side.",
    function: "Recycles old red blood cells and helps defend against infections.",
    location: "Upper left abdomen beneath the lower rib cage.",
    related: ["Stomach", "Pancreas", "Ribs (L)"],
    healthTip: "Protect the upper-left abdomen from blunt injury during contact sports.",
  },
  gallbladder: {
    description: "A small pear-shaped pouch tucked beneath the liver.",
    function: "Stores and releases bile to help digest fatty foods after meals.",
    location: "Underneath the right edge of the liver.",
    related: ["Liver", "Pancreas", "Small Intestine"],
    healthTip: "Moderate fat intake and steady hydration support comfortable digestion.",
  },
  small_intestine: {
    description: "A long coiled digestive tube stretching several meters.",
    function: "Absorbs most vitamins, minerals, water, and nutrients from digested food.",
    location: "Central and lower abdomen, framed by the large intestine.",
    related: ["Stomach", "Large Intestine", "Liver", "Pancreas"],
    healthTip: "Fiber-rich foods, safe drinking water, and regular meals keep digestion smooth.",
  },
  colon: {
    description: "The large intestine forming an arch around the small intestine.",
    function: "Absorbs remaining water and salts from food waste to form stool.",
    location: "Outer border of the lower and mid abdomen leading to the pelvis.",
    related: ["Small Intestine", "Appendix", "Urinary Bladder"],
    healthTip: "Vegetables, fruit, hydration, and movement support regular bowel health.",
  },
  appendix: {
    description: "A narrow finger-shaped pouch attached near the start of the large intestine.",
    function: "May play a small role in supporting beneficial gut bacteria and immune defense.",
    location: "Lower right side of the abdomen.",
    related: ["Large Intestine (Colon)", "Small Intestine"],
    healthTip: "Worsening lower-right belly pain with fever or nausea needs prompt medical evaluation.",
  },
  bladder: {
    description: "A flexible hollow muscular sac inside the pelvis.",
    function: "Stores urine filtered by both kidneys until it leaves the body.",
    location: "Lower center of the pelvis behind the pubic bone.",
    related: ["Kidneys", "Ureters", "Pelvic Bones"],
    healthTip: "Drink adequate water and consult a doctor promptly if urination burns or becomes unusually frequent.",
  },
  skull: {
    description: "The interlocking bony frame forming the head and face.",
    function: "Protects the brain and eyes while anchoring jaw and facial muscles.",
    location: "Head.",
    related: ["Brain", "Jaw (Mandible)", "Cervical Spine", "Eyes"],
    healthTip: "Always wear helmets when riding two-wheelers to prevent serious head injury.",
  },
  spinal_cord: {
    description: "A vital bundle of nerve fibers running down the center of the backbone.",
    function: "Carries messages back and forth between the brain and the entire body.",
    location: "Protected inside the cervical, thoracic, and lumbar spine.",
    related: ["Brainstem", "Cervical Spine", "Thoracic Spine", "Lumbar Spine"],
    healthTip: "Good posture and careful lifting protect the spine and nerves.",
  },
  aorta: {
    description: "The largest artery in the body emerging from the top of the heart.",
    function: "Distributes oxygen-rich blood downward to every major organ and limb.",
    location: "Starts at the heart and travels through chest and abdomen along the spine.",
    related: ["Heart", "Coronary Arteries", "Arteries — Chest", "Arteries — Abdomen"],
    healthTip: "Healthy blood pressure and cholesterol keep the aortic wall strong.",
  },
};

export function getOrganInfo(key, meta) {
  const known = ORGAN_DETAILS[key];
  const label = meta?.label || key.replace(/_/g, " ");
  if (known) {
    return { name: label, ...known };
  }
  const regionId = getRegionForKey(key, meta?.system);
  const regionNames = {
    head: "Head",
    neck: "Neck",
    chest: "Chest",
    abdomen: "Abdomen",
    pelvis: "Pelvic region",
    back: "Back & Spine",
    left_arm: "Left Arm",
    right_arm: "Right Arm",
    left_hand: "Left Hand",
    right_hand: "Right Hand",
    left_leg: "Left Leg",
    right_leg: "Right Leg",
    left_foot: "Left Foot",
    right_foot: "Right Foot",
  };
  const sysText = {
    muscles: "Provides movement, strength, posture, and joint stability.",
    skeleton: "Supports body weight, protects vital organs, and anchors muscles.",
    organs: "Performs specialized biological functions supporting overall health.",
    vessels: key.includes("vein") || key.includes("vena")
      ? "Returns oxygen-poor blood back toward the heart."
      : "Carries oxygen-rich blood from the heart to body tissues.",
    nerves: "Transmits rapid electrical signals controlling sensation and movement.",
  }[meta?.system] || "An important anatomical structure of the human body.";

  return {
    name: label,
    description: `${label} is part of the ${meta?.system || "body"} system${meta?.category ? ` (${meta.category})` : ""}.`,
    function: sysText,
    location: regionNames[regionId] || "Human body",
    related: [`Neighboring ${meta?.system || "anatomical"} structures in the ${regionNames[regionId] || "area"}`],
    healthTip: "If you have persistent pain, swelling, or discomfort in this area, consult a qualified doctor.",
  };
}

export function classifySkinHit(point, box) {
  const height = Math.max(0.01, box.max.y - box.min.y);
  const width = Math.max(0.01, box.max.x - box.min.x);
  const centerX = (box.min.x + box.max.x) / 2;
  const centerZ = (box.min.z + box.max.z) / 2;
  const ny = (point.y - box.min.y) / height;
  const nx = (point.x - centerX) / width;
  const nz = point.z - centerZ;

  if (ny >= 0.875) return "head";
  if (ny >= 0.82 && Math.abs(nx) < 0.16) return "neck";
  if (ny >= 0.44 && ny < 0.82 && Math.abs(nx) > 0.21) {
    const isLeft = nx > 0;
    if (ny < 0.525) return isLeft ? "left_hand" : "right_hand";
    return isLeft ? "left_arm" : "right_arm";
  }
  if (ny >= 0.47 && ny < 0.82) {
    if (nz < -0.025) return "back";
    if (ny >= 0.67) return "chest";
    if (ny >= 0.54) return "abdomen";
    return "pelvis";
  }
  if (ny >= 0.44 && ny < 0.54 && Math.abs(nx) <= 0.21) {
    return nz < -0.03 ? "back" : "pelvis";
  }
  const isLeft = nx >= 0;
  if (ny < 0.085) return isLeft ? "left_foot" : "right_foot";
  return isLeft ? "left_leg" : "right_leg";
}
