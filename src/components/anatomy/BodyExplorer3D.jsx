import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, Layers, Stethoscope, Info, AlertCircle, Maximize2 } from "lucide-react";
import AnatomyScene from "./AnatomyScene";
import RegionAnatomyExplorer from "./RegionAnatomyExplorer";
import { BODY_REGIONS, REGION_LIST } from "../../data/anatomyCatalog";
import { SYSTEM_META, VIEW_PRESETS, getMedicalColor } from "../../data/anatomyGlbMapping";

class WebGLErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || "WebGL rendering failed." };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="webgl-fallback">
          <AlertCircle size={30} />
          <h3>3D Anatomy Viewer Could Not Load</h3>
          <p>{this.state.message}</p>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function BodyExplorer3D({ onStartAssessment, onFindSpecialists }) {
  const [gender, setGender] = useState("male");
  const [skinTone, setSkinTone] = useState("medium");
  const [activePreset, setActivePreset] = useState("atlas");
  const [layers, setLayers] = useState(VIEW_PRESETS.atlas.layers);
  const [skinStyle, setSkinStyle] = useState(VIEW_PRESETS.atlas.skinStyle);

  const [catalog, setCatalog] = useState([]);
  const [hoveredKey, setHoveredKey] = useState(null);
  const [selectedRegionId, setSelectedRegionId] = useState("chest");
  const [cameraCommand, setCameraCommand] = useState({ key: "front", nonce: 0 });
  const [explorerState, setExplorerState] = useState(null); // { region, organKey }
  const boundsRef = useRef(null);

  useEffect(() => {
    fetch("/models/anatomy/catalog.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setCatalog(data);
      })
      .catch(() => {});
  }, []);

  const catalogMap = useMemo(() => {
    const map = {};
    catalog.forEach((entry) => {
      map[entry.key] = entry;
    });
    return map;
  }, [catalog]);

  const handleBoundsReady = useCallback((bounds) => {
    boundsRef.current = bounds;
  }, []);

  function applyPreset(presetKey) {
    const p = VIEW_PRESETS[presetKey];
    if (!p) return;
    setActivePreset(presetKey);
    setLayers({ ...p.layers });
    setSkinStyle(p.skinStyle);
  }

  function openRegionExplorer(regionId, organKey = null) {
    const reg = BODY_REGIONS[regionId] || BODY_REGIONS.chest;
    setSelectedRegionId(reg.id);
    setExplorerState({ region: reg, organKey });
  }

  const hoveredMeta = hoveredKey ? catalogMap[hoveredKey] : null;
  const selectedRegion = BODY_REGIONS[selectedRegionId] || BODY_REGIONS.chest;

  return (
    <div className="anatomy-slide-shell">
      {/* Top Toolbar: Male/Female + Medical Atlas Presets + Camera Views */}
      <div className="anatomy-compact-bar">
        <div className="segmented-toggle" role="group" aria-label="Model sex">
          <button type="button" className={gender === "male" ? "active" : ""} onClick={() => setGender("male")}>
            Male
          </button>
          <button type="button" className={gender === "female" ? "active" : ""} onClick={() => setGender("female")}>
            Female
          </button>
        </div>

        <div className="preset-pills" role="group" aria-label="Anatomy visualization presets">
          {Object.entries(VIEW_PRESETS).map(([key, p]) => (
            <button
              key={key}
              type="button"
              className={`btn-pill ${activePreset === key ? "active" : ""}`}
              onClick={() => applyPreset(key)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="camera-btn-group">
          {["front", "back", "left", "right"].map((dir) => (
            <button
              key={dir}
              type="button"
              className={`btn-pill ${cameraCommand.key === dir ? "active" : ""}`}
              onClick={() => setCameraCommand({ key: dir, nonce: Date.now() })}
            >
              {dir.charAt(0).toUpperCase() + dir.slice(1)}
            </button>
          ))}
          <button type="button" className="btn-pill" onClick={() => setCameraCommand({ key: "reset", nonce: Date.now() })}>
            <RotateCcw size={13} /> Reset
          </button>
        </div>
      </div>

      {/* Main 3D Stage + Compact Control Rail */}
      <div className="anatomy-slide-grid">
        <div className={`anatomy-canvas-stage ${skinStyle === "glass" ? "dark" : ""}`}>
          <WebGLErrorBoundary>
            <AnatomyScene
              gender={gender}
              catalogMap={catalogMap}
              layers={layers}
              skinStyle={skinStyle}
              skinTone={skinTone}
              hoveredKey={hoveredKey}
              cameraCommand={cameraCommand}
              darkBg={skinStyle === "glass"}
              onSelectMesh={(hit) => {
                // Directly open full-screen internal anatomy explorer on click!
                if (hit?.regionId) {
                  openRegionExplorer(hit.regionId, hit.isSkinHit ? null : hit.key);
                }
              }}
              onHoverMesh={setHoveredKey}
              onBoundsReady={handleBoundsReady}
            />
          </WebGLErrorBoundary>

          {hoveredMeta && (
            <div className="hover-hud-pill">
              <span className="organ-dot" style={{ background: getMedicalColor(hoveredKey, hoveredMeta) }} />
              {hoveredMeta.label} <small>({hoveredMeta.system}) — click to explore</small>
            </div>
          )}

          {/* Bottom-Left Floating Color-Coded Layer Legend & Toggles */}
          <div className="fs-layer-bar" role="group" aria-label="Toggle body systems">
            {Object.entries(SYSTEM_META).map(([sys, meta]) => (
              <button
                key={sys}
                type="button"
                className={`fs-layer-btn ${layers[sys] ? "active" : ""}`}
                onClick={() => {
                  setActivePreset("custom");
                  setLayers((prev) => ({ ...prev, [sys]: !prev[sys] }));
                }}
              >
                <span className="organ-dot" style={{ background: meta.color }} />
                {meta.label}
              </button>
            ))}
          </div>

          <div className={skinStyle === "glass" ? "canvas-hint-dark" : "canvas-hint-light"}>
            Drag to rotate 360° · Scroll/pinch to zoom · Click any body part or organ to open full-screen explorer
          </div>
        </div>

        {/* Right Quick Rail */}
        <aside className="anatomy-inspector-rail">
          <div className="inspector-card">
            <span className="eyebrow" style={{ margin: 0 }}>CLICK A REGION TO EXPLORE</span>
            <h3>Open Full-Screen Anatomy</h3>
            <p>
              Click directly on the <strong>Chest, Abdomen, Head, Neck, Back, Pelvis, Arms, or Legs</strong> on the 3D model — or pick below — to inspect real internal muscles, bones, organs, blood vessels, and nerves.
            </p>
            <div className="inspector-cta-grid">
              <button
                type="button"
                className="primary-button btn-icon-row"
                onClick={() => openRegionExplorer(selectedRegionId, null)}
              >
                <Maximize2 size={15} /> Open {selectedRegion.name} Explorer
              </button>
              <button
                type="button"
                className="btn-outline-mint btn-sm"
                onClick={() => onStartAssessment(selectedRegion, null)}
              >
                <Stethoscope size={14} /> Assess {selectedRegion.name} Symptoms
              </button>
            </div>
          </div>

          <div className="inspector-card">
            <span className="sidebar-label">SKIN TONE &amp; COLOR LEGEND</span>
            <div className="skin-tone-picker" style={{ margin: "6px 0 10px" }}>
              {[
                { id: "light", color: "#f0c7ad", label: "Light" },
                { id: "medium", color: "#e2ae8d", label: "Medium" },
                { id: "warm", color: "#c48a63", label: "Warm" },
                { id: "deep", color: "#8a5c42", label: "Deep" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`skin-swatch ${skinTone === t.id ? "active" : ""}`}
                  style={{ background: t.color }}
                  title={`Skin tone: ${t.label}`}
                  onClick={() => setSkinTone(t.id)}
                />
              ))}
            </div>
            <div className="legend-chips">
              <span><i style={{ background: "#b5463d" }} /> Muscles</span>
              <span><i style={{ background: "#efe6d2" }} /> Bones</span>
              <span><i style={{ background: "#dc2626" }} /> Arteries</span>
              <span><i style={{ background: "#2563eb" }} /> Veins</span>
              <span><i style={{ background: "#eab308" }} /> Nerves</span>
            </div>
          </div>

          <div className="inspector-card inspector-scroll-card">
            <span className="sidebar-label"><Layers size={12} /> JUMP TO REGION (FULL-SCREEN)</span>
            <div className="region-picker-grid">
              {REGION_LIST.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`region-pick-btn ${selectedRegionId === r.id ? "active" : ""}`}
                  onClick={() => openRegionExplorer(r.id, null)}
                >
                  <span className="organ-dot" style={{ background: r.color }} />
                  {r.name}
                </button>
              ))}
            </div>
          </div>

          <div className="anatomy-attribution-mini">
            <Info size={13} />
            <span>
              <strong>CC BY 4.0:</strong> BodyParts3D (DBCLS), HuBMAP HRA (female organs), MakeHuman (CC0), via open-anatomy-3d. 140+ real segmented meshes.
            </span>
          </div>
        </aside>
      </div>

      {/* Dedicated Full-Screen Real-Mesh Region & Solo-Organ Explorer */}
      {explorerState && (
        <RegionAnatomyExplorer
          region={explorerState.region}
          gender={gender}
          skinTone={skinTone}
          catalog={catalog}
          catalogMap={catalogMap}
          initialOrganKey={explorerState.organKey}
          onBack={() => setExplorerState(null)}
          onStartAssessment={(reg, organ) => {
            setExplorerState(null);
            onStartAssessment(reg, organ);
          }}
          onFindSpecialists={(spec) => {
            setExplorerState(null);
            onFindSpecialists(spec);
          }}
        />
      )}
    </div>
  );
}
