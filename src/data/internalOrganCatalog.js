/**
 * Structured Internal Organ Sub-Mesh Catalog
 * Maps EXACT real node/mesh names inside our CC BY 4.0 HuBMAP Visible Human
 * and BodyParts3D 4.0 GLB files to beginner-friendly medical explanations & distinct colors.
 */

export const INTERNAL_ORGAN_MODELS = {
  heart: {
    id: "heart",
    title: "Heart — Complete Internal Anatomy",
    regionId: "chest",
    specialty: "Cardiologist",
    hasHeartbeat: true,
    variants: [
      {
        id: "internal_male",
        label: "Chambers, Valves & Muscles (Male)",
        url: "/models/organs/vh-heart-male.glb",
        source: "HuBMAP Visible Human Male v1.3 (CC BY 4.0)",
        groups: [
          { id: "chambers", label: "4 Chambers", color: "#dc2626" },
          { id: "valves", label: "4 Valves", color: "#f59e0b" },
          { id: "septum", label: "Septum", color: "#a855f7" },
          { id: "papillary", label: "Papillary Muscles", color: "#ec4899" },
        ],
      },
      {
        id: "internal_female",
        label: "Chambers, Valves & Muscles (Female)",
        url: "/models/organs/vh-heart-female.glb",
        source: "HuBMAP Visible Human Female v1.3 (CC BY 4.0)",
        groups: [
          { id: "chambers", label: "4 Chambers", color: "#dc2626" },
          { id: "valves", label: "4 Valves", color: "#f59e0b" },
          { id: "septum", label: "Septum", color: "#a855f7" },
          { id: "papillary", label: "Papillary Muscles", color: "#ec4899" },
        ],
      },
      {
        id: "vessels",
        label: "Great Vessels & Coronaries",
        url: "/models/organs/bp3d-heart-detail.glb",
        source: "BodyParts3D 4.0 via OrganUI (CC BY 4.0)",
        groups: [
          { id: "chambers", label: "Chambers & Wall", color: "#b91c1c" },
          { id: "arteries", label: "Arteries & Aorta", color: "#ef4444" },
          { id: "veins", label: "Veins & SVC", color: "#2563eb" },
        ],
      },
    ],
    // Honest educational reference for structures NOT separately segmented in our CC BY 4.0 GLBs
    referenceOnly: [
      {
        name: "Interatrial Septum",
        group: "Septum",
        meaning: "Thin muscular wall separating the right atrium and left atrium so oxygen-rich and oxygen-poor blood do not mix.",
      },
      {
        name: "Chordae Tendineae",
        group: "Valves & Support",
        meaning: "Strong fibrous 'heart strings' connecting the papillary muscles to the tricuspid and mitral valve flaps, keeping valves from flipping backward when the ventricles squeeze.",
      },
      {
        name: "Trabeculae Carneae",
        group: "Ventricular Wall",
        meaning: "Irregular muscular ridges lining the inside of both ventricles that help the heart muscle contract smoothly and prevent suction against the walls.",
      },
    ],
  },
  liver: {
    id: "liver",
    title: "Liver — Lobes & Segments",
    regionId: "abdomen",
    specialty: "Gastroenterologist",
    variants: [
      {
        id: "liver_main",
        label: "Couinaud Segments & Lobes",
        url: "/models/organs/vh-liver.glb",
        source: "HuBMAP Visible Human Male v1.2 (CC BY 4.0)",
        groups: [
          { id: "capsule", label: "Capsule & Surfaces", color: "#92400e" },
          { id: "right_lobe", label: "Right Lobe", color: "#b45309" },
          { id: "left_lobe", label: "Left Lobe", color: "#d97706" },
          { id: "landmarks", label: "Landmarks & Caudate", color: "#dc2626" },
        ],
      },
    ],
    referenceOnly: [],
  },
  kidney_l: {
    id: "kidney_l",
    title: "Kidney (Left) — Internal Structure",
    regionId: "abdomen",
    specialty: "Nephrologist",
    variants: [
      {
        id: "kidney_main",
        label: "Cortex, Medulla & Pyramids",
        url: "/models/organs/vh-kidney-l.glb",
        source: "HuBMAP Visible Human Male v1.3 (CC BY 4.0)",
        groups: [
          { id: "capsule", label: "Capsule", color: "#9a3412" },
          { id: "cortex", label: "Cortex & Columns", color: "#ea580c" },
          { id: "medulla", label: "Medulla & Pyramids", color: "#be123c" },
          { id: "papilla", label: "Papillae & Hilum", color: "#eab308" },
        ],
      },
    ],
    referenceOnly: [],
  },
  pancreas: {
    id: "pancreas",
    title: "Pancreas — Internal Regions",
    regionId: "abdomen",
    specialty: "Gastroenterologist",
    variants: [
      {
        id: "pancreas_main",
        label: "Head, Neck, Body & Tail",
        url: "/models/organs/vh-pancreas.glb",
        source: "HuBMAP Visible Human Male v1.2 (CC BY 4.0)",
        groups: [
          { id: "regions", label: "Anatomical Regions", color: "#f59e0b" },
        ],
      },
    ],
    referenceOnly: [],
  },
  spleen: {
    id: "spleen",
    title: "Spleen — Surfaces & Hilum",
    regionId: "abdomen",
    specialty: "General Physician",
    variants: [
      {
        id: "spleen_main",
        label: "Anatomical Surfaces",
        url: "/models/organs/vh-spleen.glb",
        source: "HuBMAP Visible Human Male v1.3 (CC BY 4.0)",
        groups: [
          { id: "surfaces", label: "Surfaces & Hilum", color: "#9333ea" },
        ],
      },
    ],
    referenceOnly: [],
  },
};

export function mapBodyKeyToInternalOrgan(bodyKey) {
  if (!bodyKey) return null;
  if (bodyKey === "heart") return "heart";
  if (bodyKey === "liver") return "liver";
  if (bodyKey === "kidney_l" || bodyKey === "kidney_r") return "kidney_l";
  if (bodyKey === "pancreas") return "pancreas";
  if (bodyKey === "spleen") return "spleen";
  return null;
}

/**
 * Classifies any raw GLB node name into { label, group, color, description, purpose }.
 */
export function describeInternalSubmesh(organId, rawName) {
  const n = (rawName || "").toLowerCase();

  if (organId === "heart") {
    if (n.includes("right_cardiac_atrium") || n === "right-atrium") {
      return {
        label: "Right Atrium",
        group: "chambers",
        color: "#2563eb",
        description: "Upper-right receiving chamber of the heart (color-coded blue for oxygen-poor blood).",
        purpose: "Collects oxygen-poor blood returning from the entire body and passes it down through the tricuspid valve into the right ventricle.",
      };
    }
    if (n.includes("left_cardiac_atrium") || n === "left-atrium") {
      return {
        label: "Left Atrium",
        group: "chambers",
        color: "#ef4444",
        description: "Upper-left receiving chamber of the heart (color-coded red for oxygen-rich blood).",
        purpose: "Receives freshly oxygenated blood from both lungs and passes it through the mitral valve into the left ventricle.",
      };
    }
    if (n.includes("right_ventricle") || n === "right-ventricle") {
      return {
        label: "Right Ventricle",
        group: "chambers",
        color: "#3b82f6",
        description: "Lower-right muscular pumping chamber.",
        purpose: "Pumps oxygen-poor blood through the pulmonary valve out to the lungs to pick up oxygen.",
      };
    }
    if (n.includes("left_ventricle") || n === "left-ventricle") {
      return {
        label: "Left Ventricle",
        group: "chambers",
        color: "#dc2626",
        description: "Strongest, thickest lower-left pumping chamber.",
        purpose: "Squeezes forcefully to pump oxygen-rich blood through the aortic valve and aorta to the entire body.",
      };
    }
    if (n.includes("ventricular-wall")) {
      return {
        label: "Ventricular Wall (Myocardium)",
        group: "chambers",
        color: "#991b1b",
        description: "Thick heart muscle wrapping around both lower pumping chambers.",
        purpose: "Contracts rhythmically every heartbeat to drive blood through the lungs and body.",
      };
    }
    if (n.includes("tricuspid_valve")) {
      return {
        label: "Tricuspid Valve",
        group: "valves",
        color: "#fbbf24",
        description: "Three-leaflet one-way valve between the right atrium and right ventricle.",
        purpose: "Opens to let blood flow down into the right ventricle and shuts tightly to stop backward leakage.",
      };
    }
    if (n.includes("pulmonary_valve")) {
      return {
        label: "Pulmonary Valve",
        group: "valves",
        color: "#34d399",
        description: "Half-moon shaped one-way valve between the right ventricle and pulmonary artery.",
        purpose: "Opens when the right ventricle squeezes so blood travels toward the lungs without flowing back.",
      };
    }
    if (n.includes("mitral_valve")) {
      return {
        label: "Mitral Valve (Bicuspid Valve)",
        group: "valves",
        color: "#f97316",
        description: "Two-leaflet one-way valve between the left atrium and left ventricle.",
        purpose: "Allows oxygen-rich blood into the left ventricle and prevents backward flow during powerful pumping.",
      };
    }
    if (n.includes("aortic_valve")) {
      return {
        label: "Aortic Valve",
        group: "valves",
        color: "#fde047",
        description: "Three-cusp high-pressure valve between the left ventricle and the aorta.",
        purpose: "Opens to send oxygen-rich blood to the body and closes tightly between beats.",
      };
    }
    if (n.includes("interventricular_septum")) {
      return {
        label: "Interventricular Septum",
        group: "septum",
        color: "#a855f7",
        description: "Thick muscular dividing wall between the right and left ventricles.",
        purpose: "Keeps oxygen-poor blood (right) strictly separated from oxygen-rich blood (left).",
      };
    }
    if (n.includes("papillary_muscle")) {
      const part = n.includes("anterolateral") || n.includes("antlat")
        ? "Anterolateral"
        : n.includes("posteromedial") || n.includes("posmed")
        ? "Posteromedial"
        : n.includes("anterior") || n.includes("_ant")
        ? "Anterior"
        : n.includes("posterior") || n.includes("_pos")
        ? "Posterior"
        : n.includes("medial") || n.includes("_med")
        ? "Medial"
        : "";
      return {
        label: `${part ? part + " " : ""}Papillary Muscle`,
        group: "papillary",
        color: "#ec4899",
        description: "Cone-shaped muscle anchored to the inner ventricular wall.",
        purpose: "Pulls on the chordae tendineae to keep the tricuspid and mitral valves closed smoothly during pumping.",
      };
    }
    if (n.includes("aorta") || n.includes("aortic-arch")) {
      return {
        label: n.includes("arch") ? "Aortic Arch" : "Ascending Aorta",
        group: "arteries",
        color: "#ef4444",
        description: "Main curved trunk of the body's largest artery leaving the heart.",
        purpose: "Distributes oxygen-rich blood upward to the brain/arms and downward to the rest of the body.",
      };
    }
    if (n.includes("pulmonary-trunk")) {
      return {
        label: "Pulmonary Trunk",
        group: "veins",
        color: "#8b5cf6",
        description: "Large vessel rising from the right ventricle before branching to both lungs.",
        purpose: "Carries oxygen-poor blood from the right heart to the lungs for oxygen exchange.",
      };
    }
    if (n.includes("superior-vena-cava")) {
      return {
        label: "Superior Vena Cava",
        group: "veins",
        color: "#2563eb",
        description: "Major blue vein entering the top of the right atrium.",
        purpose: "Returns used oxygen-poor blood from the head, neck, arms, and upper chest.",
      };
    }
    if (n.includes("coronary")) {
      return {
        label: n.includes("left") ? "Left Coronary Artery" : "Right Coronary Artery",
        group: "arteries",
        color: "#f43f5e",
        description: "Vital blood vessel running across the outer surface of the heart muscle.",
        purpose: "Delivers oxygen and nutrients directly to the heart muscle itself so it keeps beating strongly.",
      };
    }
  }

  if (organId === "liver") {
    const clean = rawName.replace(/^VH_M_/, "").replace(/_/g, " ");
    const group = n.includes("capsule") || n.includes("surface") || n.includes("impression")
      ? "capsule"
      : n.includes("right_")
      ? "right_lobe"
      : n.includes("left_")
      ? "left_lobe"
      : "landmarks";
    const colors = { capsule: "#92400e", right_lobe: "#b45309", left_lobe: "#d97706", landmarks: "#dc2626" };
    return {
      label: clean.replace(/\b\w/g, (c) => c.toUpperCase()),
      group,
      color: colors[group],
      description: `Anatomical region of the liver: ${clean}.`,
      purpose: "Part of the liver's blood-filtering, bile-making, and metabolic network.",
    };
  }

  if (organId === "kidney_l") {
    const clean = rawName.replace(/^VH_M_/, "").replace(/_L/g, "").replace(/_/g, " ");
    const group = n.includes("capsule")
      ? "capsule"
      : n.includes("cortex") || n.includes("column")
      ? "cortex"
      : n.includes("medulla") || n.includes("pyramid")
      ? "medulla"
      : "papilla";
    const colors = { capsule: "#9a3412", cortex: "#ea580c", medulla: "#be123c", papilla: "#eab308" };
    return {
      label: clean.replace(/\b\w/g, (c) => c.toUpperCase()),
      group,
      color: colors[group],
      description: `Internal kidney structure: ${clean}.`,
      purpose:
        group === "cortex"
          ? "Contains microscopic filtering units (nephrons) that clean blood."
          : group === "medulla"
          ? "Concentrates urine and balances water & salt levels."
          : group === "papilla"
          ? "Channels finished urine out toward the ureter and bladder."
          : "Tough outer membrane shielding the delicate kidney tissue.",
    };
  }

  if (organId === "pancreas") {
    const clean = rawName.replace(/^VH_M_/, "").replace(/_/g, " ");
    const palette = { head: "#f59e0b", neck: "#fbbf24", body: "#d97706", tail: "#eab308", uncinate: "#f97316" };
    const matched = Object.keys(palette).find((k) => n.includes(k));
    return {
      label: clean.replace(/\b\w/g, (c) => c.toUpperCase()),
      group: "regions",
      color: palette[matched] || "#f59e0b",
      description: `Region of the pancreas: ${clean}.`,
      purpose: "Produces digestive enzymes and blood-sugar hormones (insulin & glucagon).",
    };
  }

  // Spleen default
  const clean = rawName.replace(/^VH_M_/, "").replace(/_/g, " ");
  return {
    label: clean.replace(/\b\w/g, (c) => c.toUpperCase()),
    group: "surfaces",
    color: n.includes("hilum") ? "#dc2626" : n.includes("gastric") ? "#a855f7" : n.includes("renal") ? "#7c3aed" : "#9333ea",
    description: `Anatomical surface/region of the spleen: ${clean}.`,
    purpose: "Filters aged red blood cells and supports the immune system.",
  };
}
