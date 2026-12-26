import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Environment, Lightformer, Html, useGLTF, useProgress } from "@react-three/drei";
import * as THREE from "three";
import {
  ArrowLeft,
  RotateCcw,
  Pause,
  Play,
  Stethoscope,
  Info,
  Eye,
  Scissors,
  Layers,
  Expand,
} from "lucide-react";
import {
  INTERNAL_ORGAN_MODELS,
  describeInternalSubmesh,
} from "../../data/internalOrganCatalog";
import { isImportantInternalPart } from "../../data/anatomyLabelsConfig";
import { AnatomyLabelOverlay, LabelControlBar } from "./AnatomyLabelOverlay";

function LoaderBox() {
  const { progress } = useProgress();
  return (
    <Html center>
      <div className="glb-loader-card">
        <div className="glb-loader-bar">
          <div style={{ width: `${Math.min(100, Math.round(progress))}%` }} />
        </div>
        <strong>Loading Internal Organ 3D...</strong>
        <small>{Math.round(progress)}% · CC BY 4.0 Medical Mesh</small>
      </div>
    </Html>
  );
}

function OrganCameraRig({ cameraCommand, controlsRef, radius }) {
  const { camera } = useThree();
  const goalPos = useRef(new THREE.Vector3(0.25, 0.2, 2.5));
  const goalTarget = useRef(new THREE.Vector3(0, 0, 0));
  const active = useRef(false);

  useEffect(() => {
    if (!cameraCommand) return;
    if (cameraCommand.pos && cameraCommand.target) {
      goalPos.current.set(...cameraCommand.pos);
      goalTarget.current.set(...cameraCommand.target);
      active.current = true;
      return;
    }
    const d = Math.max(1.2, radius * 2.55);
    const map = {
      front: [0, 0, d],
      back: [0, 0, -d],
      left: [d, 0, 0],
      right: [-d, 0, 0],
      top: [0, d, 0.01],
      bottom: [0, -d, 0.01],
      reset: [d * 0.22, d * 0.14, d * 0.96],
    };
    const p = map[cameraCommand.key] || map.reset;
    goalPos.current.set(...p);
    goalTarget.current.set(0, 0, 0);
    active.current = true;
  }, [cameraCommand, radius]);

  useFrame((_, delta) => {
    if (!active.current || !controlsRef.current) return;
    const t = Math.min(1, delta * 5.2);
    camera.position.lerp(goalPos.current, t);
    controlsRef.current.target.lerp(goalTarget.current, t);
    controlsRef.current.update();
    if (camera.position.distanceTo(goalPos.current) < 0.01) active.current = false;
  });

  return null;
}

function OrganInternalScene({
  organId,
  url,
  viewStyle,
  slicePercent,
  explodeAmount,
  visibleGroups,
  selectedName,
  hoveredName,
  playing,
  hasHeartbeat,
  onPartsReady,
  onSelectPart,
  onHoverPart,
  onRadiusReady,
  onProjectAnchors,
  onFocusRequestRef,
}) {
  const { scene } = useGLTF(url);
  const { gl, camera, size } = useThree();
  const containerRef = useRef();
  const lastProjRef = useRef(0);
  const tmpVec = useMemo(() => new THREE.Vector3(), []);
  const tmpBox = useMemo(() => new THREE.Box3(), []);
  const camDir = useMemo(() => new THREE.Vector3(), []);
  const toPt = useMemo(() => new THREE.Vector3(), []);

  // Enable real-time WebGL local clipping planes for Cutaway / Cross-Section view!
  useEffect(() => {
    gl.localClippingEnabled = true;
  }, [gl]);

  const clipPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 10), []);

  // Clone, center, normalize scale to ~1.6m diameter, assign crisp medical colors, compute explode vectors
  const { root, parts, normRadius, zRange } = useMemo(() => {
    const clone = scene.clone(true);
    clone.updateMatrixWorld(true);
    const fullBox = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    fullBox.getSize(size);
    fullBox.getCenter(center);

    const maxDim = Math.max(0.001, size.x, size.y, size.z);
    const scaleFactor = 1.6 / maxDim;

    clone.position.sub(center);
    const wrapper = new THREE.Group();
    wrapper.add(clone);
    wrapper.scale.setScalar(scaleFactor);
    wrapper.updateMatrixWorld(true);

    const partList = [];
    const seenKeys = new Set();

    clone.traverse((obj) => {
      if (!obj.isMesh) return;
      const rawName = obj.name || obj.parent?.name || "";
      // Filter out empty parent container names when a child mesh already carries the specific name
      if (!rawName || rawName === "VH_M_heart" || rawName === "VH_F_heart") return;
      const desc = describeInternalSubmesh(organId, rawName);
      const uniqueId = `${rawName}__${partList.length}`;
      seenKeys.add(rawName);

      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(desc.color),
        roughness: desc.group === "valves" ? 0.34 : 0.44,
        metalness: desc.group === "valves" ? 0.08 : 0.03,
        side: THREE.DoubleSide,
        clippingPlanes: [],
      });
      obj.material = mat;
      obj.userData.internalId = uniqueId;
      obj.userData.rawName = rawName;
      obj.userData.origPos = obj.position.clone();

      // Compute radial vector from organ center for true 3D Exploded View
      const mb = new THREE.Box3().setFromObject(obj);
      const mc = new THREE.Vector3();
      mb.getCenter(mc);
      const dir = mc.length() > 0.005 ? mc.clone().normalize() : new THREE.Vector3(0, 1, 0);
      // Offset in wrapper-local units scaled back to mesh parent coordinates
      obj.userData.explodeDir = dir.divideScalar(scaleFactor);

      partList.push({
        id: uniqueId,
        rawName,
        mesh: obj,
        origColor: new THREE.Color(desc.color),
        ...desc,
      });
    });

    const normedBox = new THREE.Box3().setFromObject(wrapper);
    const normedSize = new THREE.Vector3();
    normedBox.getSize(normedSize);

    return {
      root: wrapper,
      parts: partList,
      normRadius: Math.max(normedSize.x, normedSize.y, normedSize.z) / 2,
      zRange: [normedBox.min.z, normedBox.max.z],
    };
  }, [scene, organId]);

  useEffect(() => {
    onPartsReady(parts.map(({ mesh, origColor, ...rest }) => rest));
    onRadiusReady(normRadius);
  }, [parts, normRadius, onPartsReady, onRadiusReady]);

  // Dispose cloned materials cleanly on unmount
  useEffect(() => {
    return () => {
      parts.forEach((p) => p.mesh.material?.dispose?.());
    };
  }, [parts]);

  // Apply view mode (solid / transparent / cutaway), explode offset, visibility, highlight
  useEffect(() => {
    const [zMin, zMax] = zRange;
    const sliceZ = zMin + (zMax - zMin) * (1 - slicePercent / 100);
    clipPlane.set(new THREE.Vector3(0, 0, -1), sliceZ);

    const selTint = new THREE.Color("#fef08a");
    const hovTint = new THREE.Color("#5eead4");

    parts.forEach((p) => {
      const mesh = p.mesh;
      const mat = mesh.material;
      const groupOn = visibleGroups[p.group] !== false;
      const isSelected = selectedName === p.id;
      const isHovered = hoveredName === p.id;

      mesh.visible = groupOn || isSelected;
      if (!mesh.visible) return;

      // Exploded view smooth separation
      const targetPos = mesh.userData.origPos
        .clone()
        .addScaledVector(mesh.userData.explodeDir, explodeAmount * 0.42);
      mesh.position.copy(targetPos);

      // Cutaway clipping plane (never slice valves/papillary muscles away when transparent)
      mat.clippingPlanes = viewStyle === "cutaway" ? [clipPlane] : [];

      let opacity = 1.0;
      if (viewStyle === "transparent") {
        opacity = p.group === "chambers" || p.group === "capsule" ? 0.24 : 0.96;
      }
      if (selectedName && !isSelected) {
        opacity = Math.min(opacity, p.group === "valves" || p.group === "papillary" ? 0.55 : 0.34);
      }

      mat.transparent = opacity < 0.99;
      mat.opacity = opacity;
      mat.depthWrite = opacity >= 0.72;

      if (isSelected) {
        mat.color.copy(p.origColor).lerp(selTint, 0.35);
        mat.emissive.set("#d97706");
        mat.emissiveIntensity = 0.45;
      } else if (isHovered) {
        mat.color.copy(p.origColor).lerp(hovTint, 0.3);
        mat.emissive.set("#0d9488");
        mat.emissiveIntensity = 0.35;
      } else {
        mat.color.copy(p.origColor);
        mat.emissive.set("#000000");
        mat.emissiveIntensity = 0;
      }
      mat.needsUpdate = true;
    });
  }, [parts, viewStyle, slicePercent, explodeAmount, visibleGroups, selectedName, hoveredName, clipPlane, zRange]);

  // Focus helper so clicking any 3D label zooms smoothly straight toward that exact mesh!
  useEffect(() => {
    if (!onFocusRequestRef) return;
    onFocusRequestRef.current = (partId) => {
      const targetPart = parts.find((p) => p.id === partId);
      if (!targetPart) return null;
      tmpBox.setFromObject(targetPart.mesh);
      if (tmpBox.isEmpty()) return null;
      const c = new THREE.Vector3();
      const s = new THREE.Vector3();
      tmpBox.getCenter(c);
      tmpBox.getSize(s);
      const dist = Math.max(0.75, Math.min(2.6, Math.max(s.x, s.y, s.z) * 2.8));
      const viewDir = camera.position.clone().sub(c).normalize();
      if (viewDir.lengthSq() < 0.01) viewDir.set(0, 0, 1);
      const pos = c.clone().addScaledVector(viewDir, dist);
      return { pos: [pos.x, pos.y, pos.z], target: [c.x, c.y, c.z] };
    };
  }, [parts, camera, onFocusRequestRef, tmpBox]);

  // Subtle realistic double-peak heartbeat animation + throttled live 3D label projection
  useFrame(({ clock }) => {
    if (containerRef.current && hasHeartbeat && playing) {
      const t = clock.getElapsedTime() % 0.85;
      const lub = Math.exp(-Math.pow((t - 0.12) / 0.055, 2)) * 0.042;
      const dub = Math.exp(-Math.pow((t - 0.28) / 0.045, 2)) * 0.022;
      const s = 1 + lub + dub;
      containerRef.current.scale.set(s, 1 + (lub + dub) * 0.6, s);
    }

    if (!onProjectAnchors || parts.length === 0) return;
    const now = performance.now();
    if (now - lastProjRef.current < 45) return;
    lastProjRef.current = now;

    camera.getWorldDirection(camDir);
    const list = [];
    for (const p of parts) {
      if (!p.mesh.visible) continue;
      tmpBox.setFromObject(p.mesh);
      if (tmpBox.isEmpty()) continue;
      tmpBox.getCenter(tmpVec);
      toPt.copy(tmpVec).sub(camera.position);
      const inFront = toPt.dot(camDir) > 0;
      tmpVec.project(camera);
      list.push({
        id: p.id,
        label: p.label,
        group: p.group,
        important: isImportantInternalPart(p),
        visible: true,
        inFront: inFront && tmpVec.z >= -1 && tmpVec.z <= 1,
        x: (tmpVec.x * 0.5 + 0.5) * size.width,
        y: (-tmpVec.y * 0.5 + 0.5) * size.height,
      });
    }
    onProjectAnchors(list, size.width, size.height);
  });

  return (
    <group ref={containerRef}>
      <primitive
        object={root}
        onPointerMove={(e) => {
          e.stopPropagation();
          if (e.buttons) return;
          const id = e.object?.userData?.internalId;
          if (id) {
            document.body.style.cursor = "pointer";
            onHoverPart(id);
          }
        }}
        onPointerOut={() => {
          document.body.style.cursor = "auto";
          onHoverPart(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta > 5) return;
          const id = e.object?.userData?.internalId;
          if (id) onSelectPart(id);
        }}
      />
    </group>
  );
}

export default function InternalOrganExplorer({
  organId,
  gender = "male",
  onBack,
  onStartAssessment,
}) {
  const config = INTERNAL_ORGAN_MODELS[organId];
  const defaultVariantIdx =
    organId === "heart" && gender === "female" ? 1 : 0;

  const [variantIdx, setVariantIdx] = useState(defaultVariantIdx);
  const [viewStyle, setViewStyle] = useState(organId === "heart" ? "transparent" : "solid");
  const [slicePercent, setSlicePercent] = useState(42);
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [parts, setParts] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [visibleGroups, setVisibleGroups] = useState({});
  const [radius, setRadius] = useState(1.0);
  const [cameraCommand, setCameraCommand] = useState({ key: "reset", nonce: 0 });
  const [labelMode, setLabelMode] = useState("important");
  const [labelSize, setLabelSize] = useState("md");
  const [labelLang, setLabelLang] = useState("en");
  const [labelState, setLabelState] = useState({ anchors: [], width: 0, height: 0 });
  const controlsRef = useRef();
  const focusRequestRef = useRef(null);

  const variant = config?.variants[variantIdx] || config?.variants[0];

  useEffect(() => {
    const init = {};
    (variant?.groups || []).forEach((g) => {
      init[g.id] = true;
    });
    setVisibleGroups(init);
    setSelectedId(null);
    setExplodeAmount(0);
    setCameraCommand({ key: "reset", nonce: Date.now() });
  }, [variant?.id]);

  const handlePartsReady = useCallback((list) => {
    setParts(list);
    if (list.length > 0) setSelectedId((prev) => prev || list[0].id);
  }, []);

  const handleProjectAnchors = useCallback((anchors, width, height) => {
    setLabelState({ anchors, width, height });
  }, []);

  function handleSelectFromLabelOrMesh(id) {
    setSelectedId(id);
    const camGoal = focusRequestRef.current?.(id);
    if (camGoal) {
      setCameraCommand({ ...camGoal, nonce: Date.now() });
    }
  }

  if (!config || !variant) return null;

  const selectedPart = parts.find((p) => p.id === selectedId) || null;
  const hoveredPart = parts.find((p) => p.id === hoveredId) || null;

  return (
    <div className="region-fs-overlay internal-organ-overlay" role="dialog" aria-modal="true" aria-label={config.title}>
      <header className="region-fs-topbar">
        <button type="button" className="btn-outline-mint btn-sm" onClick={onBack}>
          <ArrowLeft size={16} /> Back
        </button>

        <div className="region-fs-title">
          <span className="eyebrow">INTERNAL ORGAN 3D EXPLORER · {variant.source}</span>
          <h2>{config.title}</h2>
        </div>

        <div className="region-fs-controls">
          {["front", "back", "left", "right", "top", "bottom"].map((dir) => (
            <button
              key={dir}
              type="button"
              className="btn-pill-dark"
              onClick={() => setCameraCommand({ key: dir, nonce: Date.now() })}
            >
              {dir.charAt(0).toUpperCase() + dir.slice(1)}
            </button>
          ))}
          <button type="button" className="btn-pill-dark" onClick={() => setCameraCommand({ key: "reset", nonce: Date.now() })}>
            <RotateCcw size={13} /> Reset
          </button>
        </div>
      </header>

      <div className="region-fs-body">
        <div className="region-fs-canvas">
          <Canvas
            dpr={[1, 2.5]}
            camera={{ position: [0.38, 0.24, 2.55], fov: 38, near: 0.05, far: 30 }}
            gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
          >
            <color attach="background" args={["#0a1a1d"]} />
            <ambientLight intensity={0.55} />
            <directionalLight position={[3, 4, 4]} intensity={1.5} color="#fff7ec" />
            <directionalLight position={[-3, 2, -3]} intensity={0.85} color="#bae6fd" />
            <directionalLight position={[0, -3, 2]} intensity={0.5} color="#fce7f3" />
            <Environment resolution={128} frames={1} environmentIntensity={0.45}>
              <Lightformer form="rect" intensity={2.2} position={[0, 5, 3]} scale={[8, 4, 1]} color="#ffffff" />
              <Lightformer form="rect" intensity={1.3} position={[-4, 1, 2]} rotation={[0, Math.PI / 2, 0]} scale={[5, 5, 1]} color="#ccfbf1" />
            </Environment>

            <Suspense fallback={<LoaderBox />}>
              <OrganInternalScene
                key={variant.url}
                organId={organId}
                url={variant.url}
                viewStyle={viewStyle}
                slicePercent={slicePercent}
                explodeAmount={explodeAmount}
                visibleGroups={visibleGroups}
                selectedName={selectedId}
                hoveredName={hoveredId}
                playing={playing}
                hasHeartbeat={Boolean(config.hasHeartbeat)}
                onPartsReady={handlePartsReady}
                onSelectPart={handleSelectFromLabelOrMesh}
                onHoverPart={setHoveredId}
                onRadiusReady={setRadius}
                onProjectAnchors={handleProjectAnchors}
                onFocusRequestRef={focusRequestRef}
              />
            </Suspense>

            <OrganCameraRig cameraCommand={cameraCommand} controlsRef={controlsRef} radius={radius} />
            <OrbitControls ref={controlsRef} enableDamping dampingFactor={0.08} minDistance={0.55} maxDistance={5.5} />
          </Canvas>

          {/* Direct 3D SVG Leader-Line Labels */}
          <AnatomyLabelOverlay
            anchors={labelState.anchors}
            width={labelState.width}
            height={labelState.height}
            mode={labelMode}
            sizeId={labelSize}
            language={labelLang}
            selectedId={selectedId}
            hoveredId={hoveredId}
            theme="dark"
            onSelect={handleSelectFromLabelOrMesh}
            onHover={setHoveredId}
          />

          <LabelControlBar
            mode={labelMode}
            onModeChange={setLabelMode}
            sizeId={labelSize}
            onSizeChange={setLabelSize}
            language={labelLang}
            onLanguageChange={setLabelLang}
          />

          {hoveredPart && labelMode === "none" && (
            <div className="hover-hud-pill">
              <span className="organ-dot" style={{ background: hoveredPart.color }} />
              {hoveredPart.label}
            </div>
          )}

          {/* Top-Left View Style Controls: Solid / Transparent / Cutaway + Heartbeat */}
          <div className="io-top-controls">
            <div className="io-btn-group">
              <button type="button" className={viewStyle === "solid" ? "active" : ""} onClick={() => setViewStyle("solid")}>
                <Eye size={13} /> Solid
              </button>
              <button type="button" className={viewStyle === "transparent" ? "active" : ""} onClick={() => setViewStyle("transparent")}>
                <Layers size={13} /> Transparent
              </button>
              <button type="button" className={viewStyle === "cutaway" ? "active" : ""} onClick={() => setViewStyle("cutaway")}>
                <Scissors size={13} /> Cross-Section
              </button>
            </div>
            {config.hasHeartbeat && (
              <button type="button" className="io-play-btn" onClick={() => setPlaying((p) => !p)}>
                {playing ? <Pause size={13} /> : <Play size={13} />}
                {playing ? "Pause Beat" : "Play Beat"}
              </button>
            )}
          </div>

          {/* Bottom-Left Explode & Cross-Section Sliders */}
          <div className="io-sliders-hud">
            <label>
              <Expand size={13} /> Exploded View ({Math.round(explodeAmount * 100)}%)
              <input
                type="range"
                min="0"
                max="1"
                step="0.02"
                value={explodeAmount}
                onChange={(e) => setExplodeAmount(Number(e.target.value))}
              />
            </label>
            {viewStyle === "cutaway" && (
              <label>
                <Scissors size={13} /> Cutaway Slice ({slicePercent}%)
                <input
                  type="range"
                  min="5"
                  max="95"
                  step="1"
                  value={slicePercent}
                  onChange={(e) => setSlicePercent(Number(e.target.value))}
                />
              </label>
            )}
          </div>
        </div>

        {/* Right Educational Inspector */}
        <aside className="region-fs-sidebar">
          {config.variants.length > 1 && (
            <div className="fs-info-card">
              <span className="sidebar-label">SWITCH 3D MODEL VIEW</span>
              <div className="io-variant-stack">
                {config.variants.map((v, idx) => (
                  <button
                    key={v.id}
                    type="button"
                    className={`region-pick-btn ${variantIdx === idx ? "active" : ""}`}
                    onClick={() => setVariantIdx(idx)}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Selected Internal Structure Info */}
          <div className="fs-info-card">
            <div className="fs-info-head">
              {selectedPart && (
                <span className="organ-dot-lg" style={{ background: selectedPart.color }} />
              )}
              <div>
                <span className="eyebrow" style={{ margin: 0 }}>
                  {selectedPart ? selectedPart.group.toUpperCase() : "SELECT A STRUCTURE"}
                </span>
                <h3>{selectedPart ? selectedPart.label : config.title}</h3>
              </div>
            </div>
            {selectedPart && (
              <div className="fs-info-grid">
                <div>
                  <strong>What it is</strong>
                  <p>{selectedPart.description}</p>
                </div>
                <div>
                  <strong>Its purpose</strong>
                  <p>{selectedPart.purpose}</p>
                </div>
              </div>
            )}
            <button
              type="button"
              className="primary-button btn-icon-row"
              style={{ width: "100%", justifyContent: "center" }}
              onClick={() =>
                onStartAssessment({ id: config.regionId, name: config.regionId }, { id: config.id, name: config.title, specialty: config.specialty })
              }
            >
              <Stethoscope size={15} /> Explore Symptoms Related to This Area
            </button>
          </div>

          {/* Layer Toggles */}
          <div className="fs-info-card">
            <span className="sidebar-label">INTERNAL LAYERS</span>
            <div className="layer-toggle-grid">
              {variant.groups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`layer-pill ${visibleGroups[g.id] !== false ? "active" : ""}`}
                  onClick={() => setVisibleGroups((prev) => ({ ...prev, [g.id]: prev[g.id] === false }))}
                >
                  <span className="organ-dot" style={{ background: g.color }} />
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          {/* All Selectable Real Meshes */}
          <div className="fs-structures-card">
            <span className="sidebar-label">REAL 3D STRUCTURES ({parts.length})</span>
            <div className="fs-struct-list">
              {parts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`fs-struct-item ${selectedId === p.id ? "active" : ""}`}
                  onClick={() => setSelectedId(p.id)}
                >
                  <span className="organ-dot" style={{ background: p.color }} />
                  <span className="fs-struct-name">{p.label}</span>
                  <small>{p.group}</small>
                </button>
              ))}
            </div>
          </div>

          {/* Honest Educational Notes for Unsegmented Structures */}
          {config.referenceOnly?.length > 0 && (
            <div className="fs-info-card">
              <span className="sidebar-label">EDUCATIONAL REFERENCE</span>
              <p className="helper-note" style={{ marginTop: "4px", fontSize: "11px" }}>
                Not separately segmented as standalone meshes in the CC BY 4.0 Visible Human / BodyParts3D GLBs (not faked with decorative shapes):
              </p>
              <div className="ref-only-list">
                {config.referenceOnly.map((item) => (
                  <div key={item.name} className="ref-only-item">
                    <strong>{item.name}</strong>
                    <p>{item.meaning}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="anatomy-attribution-mini">
            <Info size={12} />
            <span>{variant.source}. Educational visualization only — not a diagnosis.</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
