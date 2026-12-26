import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  RotateCcw,
  Maximize2,
  Minimize2,
  Stethoscope,
  Search,
  Layers,
  Info,
  Microscope,
} from "lucide-react";
import AnatomyScene from "./AnatomyScene";
import InternalOrganExplorer from "./InternalOrganExplorer";
import { AnatomyLabelOverlay, LabelControlBar } from "./AnatomyLabelOverlay";
import { mapBodyKeyToInternalOrgan } from "../../data/internalOrganCatalog";
import {
  CATEGORY_TO_SPECIALTY,
  SYSTEM_META,
  doesKeyBelongToRegion,
  getMedicalColor,
  getOrganInfo,
} from "../../data/anatomyGlbMapping";

/**
 * DEDICATED FULL-SCREEN INTERNAL REGION & SOLO-ORGAN 3D EXPLORER
 * Uses the ACTUAL BodyParts3D / HuBMAP GLB meshes isolated to the chosen body region!
 * Users can toggle muscles, bones, organs, vessels, and nerves, and click ANY organ
 * to solo/enlarge it in 360° 3D!
 */
export default function RegionAnatomyExplorer({
  region,
  gender,
  skinTone,
  catalog,
  catalogMap,
  initialOrganKey = null,
  onBack,
  onStartAssessment,
  onFindSpecialists,
}) {
  const [layers, setLayers] = useState({
    skin: false,
    muscles: false,
    skeleton: true,
    organs: true,
    vessels: true,
    nerves: true,
  });
  const [selectedKey, setSelectedKey] = useState(initialOrganKey);
  const [soloMode, setSoloMode] = useState(Boolean(initialOrganKey));
  const [deepOrganId, setDeepOrganId] = useState(null);
  const [hoveredKey, setHoveredKey] = useState(null);
  const [cameraCommand, setCameraCommand] = useState(null);
  const [labelMode, setLabelMode] = useState("important");
  const [labelSize, setLabelSize] = useState("md");
  const [labelLang, setLabelLang] = useState("en");
  const [labelState, setLabelState] = useState({ anchors: [], width: 0, height: 0 });
  const boundsRef = useRef(null);

  const handleProjectAnchors = useCallback((anchors, width, height) => {
    setLabelState({ anchors, width, height });
  }, []);

  const deepOrganAvailable = mapBodyKeyToInternalOrgan(selectedKey);

  // Filter real structures belonging to this region (and matching model sex)
  const regionStructures = useMemo(() => {
    return catalog.filter((item) => {
      if (item.system === "skin" || item.system === "joints") return false;
      if (
        gender === "male" &&
        ["uterus", "ovary_l", "ovary_r", "fallopian_tubes", "vagina", "breast_l", "breast_r"].includes(item.key)
      ) {
        return false;
      }
      if (gender === "female" && ["prostate", "reproductive"].includes(item.key)) {
        return false;
      }
      return doesKeyBelongToRegion(item.key, region.id, item.system);
    });
  }, [catalog, region.id, gender]);

  // Auto-select first meaningful organ if none selected
  useEffect(() => {
    if (!selectedKey && regionStructures.length > 0) {
      const preferred =
        regionStructures.find((s) => s.system === "organs") ||
        regionStructures.find((s) => s.system === "skeleton") ||
        regionStructures[0];
      if (preferred) setSelectedKey(preferred.key);
    }
  }, [regionStructures, selectedKey]);

  const frameTarget = useCallback(
    (targetKey, isSolo, dir = null) => {
      const b = boundsRef.current;
      if (!b) return;
      const defaultDir = region.id === "back" ? "back" : "front";
      const chosenDir = dir || defaultDir;
      const offsetFor = (dist) => {
        if (chosenDir === "back") return [0, dist * 0.06, -dist];
        if (chosenDir === "left") return [dist, dist * 0.06, 0];
        if (chosenDir === "right") return [-dist, dist * 0.06, 0];
        return [dir ? 0 : dist * 0.14, dist * 0.08, dist];
      };
      if (isSolo && targetKey && b.keyBounds?.[targetKey]) {
        const { center, maxDim } = b.keyBounds[targetKey];
        const dist = Math.max(0.24, Math.min(1.15, maxDim * 2.5));
        const [ox, oy, oz] = offsetFor(dist);
        setCameraCommand({
          pos: [center[0] + ox, center[1] + oy, center[2] + oz],
          target: center,
          dist,
          nonce: Date.now(),
        });
        return;
      }
      if (b.regionBounds?.[region.id]) {
        const { center, maxDim } = b.regionBounds[region.id];
        const dist = Math.max(0.42, Math.min(1.45, maxDim * 2.05));
        const [ox, oy, oz] = offsetFor(dist);
        setCameraCommand({
          pos: [center[0] + ox, center[1] + oy, center[2] + oz],
          target: center,
          dist,
          nonce: Date.now(),
        });
      }
    },
    [region.id]
  );

  const soloModeRef = useRef(soloMode);
  const selectedKeyRef = useRef(selectedKey);
  useEffect(() => {
    soloModeRef.current = soloMode;
    selectedKeyRef.current = selectedKey;
  }, [soloMode, selectedKey]);

  const handleBoundsReady = useCallback(
    (bounds) => {
      boundsRef.current = bounds;
      frameTarget(soloModeRef.current ? selectedKeyRef.current : null, soloModeRef.current);
    },
    [frameTarget]
  );

  const selectedMeta = selectedKey ? catalogMap[selectedKey] : null;
  const info = selectedKey
    ? getOrganInfo(selectedKey, selectedMeta)
    : {
        name: region.name,
        description: region.summary,
        function: "Select any colored structure in the 3D view or side list to inspect it.",
        location: region.name,
        related: regionStructures.slice(0, 5).map((s) => s.label),
        healthTip: "Use the symptom assessment button below if you are feeling discomfort in this region.",
      };
  const specialty = selectedMeta
    ? CATEGORY_TO_SPECIALTY[selectedMeta.category] || region.specialty
    : region.specialty;

  const hoveredMeta = hoveredKey ? catalogMap[hoveredKey] : null;

  function handleSelectStructure(key) {
    setSelectedKey(key);
    frameTarget(key, soloMode);
  }

  function toggleSolo() {
    if (!selectedKey) return;
    const next = !soloMode;
    setSoloMode(next);
    frameTarget(selectedKey, next);
  }

  if (deepOrganId) {
    return (
      <InternalOrganExplorer
        organId={deepOrganId}
        gender={gender}
        onBack={() => setDeepOrganId(null)}
        onStartAssessment={(reg, organ) => {
          setDeepOrganId(null);
          onStartAssessment(reg, organ);
        }}
      />
    );
  }

  return (
    <div className="region-fs-overlay" role="dialog" aria-modal="true" aria-label={`${region.name} full-screen anatomy`}>
      {/* Top Bar */}
      <header className="region-fs-topbar">
        <button type="button" className="btn-outline-mint btn-sm" onClick={onBack}>
          <ArrowLeft size={16} /> Back to Full Body
        </button>

        <div className="region-fs-title">
          <span className="eyebrow">
            {soloMode && selectedMeta ? "ENLARGED ORGAN VIEW" : "FULL-SCREEN INTERNAL ANATOMY"}
          </span>
          <h2>
            {region.name}
            {selectedMeta ? ` — ${selectedMeta.label}` : ""}
          </h2>
        </div>

        <div className="region-fs-controls">
          {["front", "back", "left", "right"].map((dir) => (
            <button
              key={dir}
              type="button"
              className="btn-pill-dark"
              onClick={() => frameTarget(soloMode ? selectedKey : null, soloMode, dir)}
            >
              {dir.charAt(0).toUpperCase() + dir.slice(1)}
            </button>
          ))}
          <button
            type="button"
            className="btn-pill-dark"
            onClick={() => frameTarget(soloMode ? selectedKey : null, soloMode)}
          >
            <RotateCcw size={13} /> Reset
          </button>
        </div>
      </header>

      {/* Main Split: Maximum Space for 3D + Clean Organ Info Sidebar */}
      <div className="region-fs-body">
        <div className="region-fs-canvas">
          <AnatomyScene
            gender={gender}
            catalogMap={catalogMap}
            layers={layers}
            skinStyle="glass"
            skinTone={skinTone}
            isolateRegionId={soloMode ? null : region.id}
            soloKey={soloMode ? selectedKey : null}
            selectedKey={selectedKey}
            hoveredKey={hoveredKey}
            cameraCommand={cameraCommand}
            darkBg={true}
            onSelectMesh={(hit) => {
              if (hit?.key) handleSelectStructure(hit.key);
            }}
            onHoverMesh={setHoveredKey}
            onBoundsReady={handleBoundsReady}
            onProjectAnchors={handleProjectAnchors}
          />

          <AnatomyLabelOverlay
            anchors={labelState.anchors}
            width={labelState.width}
            height={labelState.height}
            mode={labelMode}
            sizeId={labelSize}
            language={labelLang}
            selectedId={selectedKey}
            hoveredId={hoveredKey}
            theme="dark"
            onSelect={handleSelectStructure}
            onHover={setHoveredKey}
          />

          <LabelControlBar
            mode={labelMode}
            onModeChange={setLabelMode}
            sizeId={labelSize}
            onSizeChange={setLabelSize}
            language={labelLang}
            onLanguageChange={setLabelLang}
          />

          {/* Floating Hover Name (shown when labels are hidden) */}
          {hoveredMeta && labelMode === "none" && (
            <div className="hover-hud-pill">
              <span className="organ-dot" style={{ background: getMedicalColor(hoveredKey, hoveredMeta) }} />
              {hoveredMeta.label} <small>({hoveredMeta.system})</small>
            </div>
          )}

          {/* Layer Toggles Strip Floating Bottom-Left */}
          {!soloMode && (
            <div className="fs-layer-bar" role="group" aria-label="Anatomical layers">
              {["muscles", "skeleton", "organs", "vessels", "nerves"].map((sys) => (
                <button
                  key={sys}
                  type="button"
                  className={`fs-layer-btn ${layers[sys] ? "active" : ""}`}
                  onClick={() => setLayers((prev) => ({ ...prev, [sys]: !prev[sys] }))}
                >
                  <span className="organ-dot" style={{ background: SYSTEM_META[sys].color }} />
                  {SYSTEM_META[sys].label}
                </button>
              ))}
            </div>
          )}

          <div className="canvas-hint-dark">
            Drag to rotate 360° · Scroll/pinch to zoom · Click any structure to highlight
          </div>
        </div>

        {/* Right Beginner-Friendly Organ Info Panel */}
        <aside className="region-fs-sidebar">
          <div className="fs-info-card">
            <div className="fs-info-head">
              {selectedMeta && (
                <span className="organ-dot-lg" style={{ background: getMedicalColor(selectedKey, selectedMeta) }} />
              )}
              <div>
                <span className="eyebrow" style={{ margin: 0 }}>
                  {selectedMeta ? selectedMeta.system.toUpperCase() : "REGION"}
                </span>
                <h3>{info.name}</h3>
              </div>
            </div>

            {deepOrganAvailable && (
              <button
                type="button"
                className="deep-internal-btn"
                onClick={() => setDeepOrganId(deepOrganAvailable)}
              >
                <Microscope size={15} />
                {deepOrganAvailable === "heart"
                  ? "Explore Heart Chambers, Valves & Cutaway"
                  : `Explore Inside ${info.name} (Cross-Section & Exploded)`}
              </button>
            )}

            {selectedKey && (
              <button
                type="button"
                className={`solo-toggle-btn ${soloMode ? "active" : ""}`}
                onClick={toggleSolo}
              >
                {soloMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                {soloMode ? "Show Surrounding Structures" : `Enlarge ${info.name} Solo`}
              </button>
            )}

            <div className="fs-info-grid">
              <div>
                <strong>What it is</strong>
                <p>{info.description}</p>
              </div>
              <div>
                <strong>Main function</strong>
                <p>{info.function}</p>
              </div>
              <div>
                <strong>Location in body</strong>
                <p>{info.location}</p>
              </div>
              {info.related?.length > 0 && (
                <div>
                  <strong>Related structures</strong>
                  <div className="organ-mini-tags">
                    {info.related.map((rel) => (
                      <span key={rel}>{rel}</span>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <strong>Basic health note</strong>
                <p>{info.healthTip}</p>
              </div>
            </div>

            <div className="fs-cta-stack">
              <button
                type="button"
                className="primary-button btn-icon-row"
                onClick={() =>
                  onStartAssessment(
                    region,
                    selectedMeta ? { id: selectedKey, name: selectedMeta.label, specialty } : null
                  )
                }
              >
                <Stethoscope size={15} /> Explore Symptoms Related to This Area
              </button>
              <button
                type="button"
                className="btn-outline-mint btn-sm"
                onClick={() => onFindSpecialists(specialty)}
              >
                <Search size={14} /> Find Nearby {specialty}
              </button>
            </div>
          </div>

          <div className="fs-structures-card">
            <span className="sidebar-label">
              <Layers size={12} /> STRUCTURES IN {region.name.toUpperCase()} ({regionStructures.length})
            </span>
            <div className="fs-struct-list">
              {regionStructures.map((st) => (
                <button
                  key={st.key}
                  type="button"
                  className={`fs-struct-item ${selectedKey === st.key ? "active" : ""}`}
                  onClick={() => handleSelectStructure(st.key)}
                >
                  <span className="organ-dot" style={{ background: getMedicalColor(st.key, st) }} />
                  <span className="fs-struct-name">{st.label}</span>
                  <small>{st.system}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="anatomy-attribution-mini">
            <Info size={12} />
            <span>CC BY 4.0: BodyParts3D (DBCLS), HuBMAP HRA, MakeHuman (CC0). Educational only — not a diagnosis.</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
