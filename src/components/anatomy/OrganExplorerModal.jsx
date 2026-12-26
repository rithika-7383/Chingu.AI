import { useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Html } from "@react-three/drei";
import { ArrowLeft, Stethoscope, Search, RotateCcw, Info } from "lucide-react";

function OrganMesh({ organ, selected, hovered, onSelect, onHover, showLabels }) {
  const ref = useRef();

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    if (organ.shape === "heart") {
      const pulse = 1 + Math.pow(Math.max(0, Math.sin(t * 4.2)), 6) * 0.09;
      ref.current.scale.set(
        organ.scale[0] * pulse,
        organ.scale[1] * pulse,
        organ.scale[2] * pulse
      );
    } else if (organ.shape === "lung") {
      const breath = 1 + Math.sin(t * 1.45) * 0.045;
      ref.current.scale.set(
        organ.scale[0] * breath,
        organ.scale[1] * (1 + Math.sin(t * 1.45) * 0.02),
        organ.scale[2] * breath
      );
    }
  });

  const color = selected ? "#f59e0b" : hovered ? "#2dd4bf" : organ.color;
  const emissive = selected ? "#b45309" : hovered ? "#0f766e" : "#000000";
  const emissiveIntensity = selected ? 0.5 : hovered ? 0.3 : 0.05;
  const opacity = organ.opacity ?? 1;
  const mat = (
    <meshStandardMaterial
      color={color}
      emissive={emissive}
      emissiveIntensity={emissiveIntensity}
      roughness={0.38}
      metalness={0.08}
      transparent={opacity < 1}
      opacity={selected ? Math.min(1, opacity + 0.25) : opacity}
      depthWrite={opacity >= 0.75}
    />
  );

  const renderShape = () => {
    switch (organ.shape) {
      case "brain":
        return (
          <group>
            <mesh position={[-0.24, 0, 0]} scale={[0.56, 0.9, 0.95]}>
              <sphereGeometry args={[0.7, 32, 32]} />
              {mat}
            </mesh>
            <mesh position={[0.24, 0, 0]} scale={[0.56, 0.9, 0.95]}>
              <sphereGeometry args={[0.7, 32, 32]} />
              {mat}
            </mesh>
            <mesh position={[0, -0.32, -0.35]} scale={[0.65, 0.36, 0.45]}>
              <sphereGeometry args={[0.45, 24, 24]} />
              {mat}
            </mesh>
          </group>
        );
      case "shell":
        return (
          <mesh>
            <sphereGeometry args={[0.85, 32, 24]} />
            {mat}
          </mesh>
        );
      case "paired_spheres": {
        const s = (organ.spread || 0.25) / (organ.scale[0] || 0.2);
        return (
          <group>
            <mesh position={[-s, 0, 0]}>
              <sphereGeometry args={[0.62, 24, 24]} />
              {mat}
            </mesh>
            <mesh position={[s, 0, 0]}>
              <sphereGeometry args={[0.62, 24, 24]} />
              {mat}
            </mesh>
          </group>
        );
      }
      case "paired_ears": {
        const s = (organ.spread || 0.7) / (organ.scale[0] || 0.12);
        return (
          <group>
            <mesh position={[-s, 0, 0]} rotation={[0, 0.2, 0]}>
              <torusGeometry args={[0.55, 0.22, 16, 28]} />
              {mat}
            </mesh>
            <mesh position={[s, 0, 0]} rotation={[0, -0.2, 0]}>
              <torusGeometry args={[0.55, 0.22, 16, 28]} />
              {mat}
            </mesh>
          </group>
        );
      }
      case "paired_beans": {
        const s = (organ.spread || 0.4) / (organ.scale[0] || 0.18);
        return (
          <group>
            <mesh position={[-s, 0.08, 0]} rotation={[0, 0, 0.2]}>
              <capsuleGeometry args={[0.5, 0.7, 14, 20]} />
              {mat}
            </mesh>
            <mesh position={[s, -0.05, 0]} rotation={[0, 0, -0.2]}>
              <capsuleGeometry args={[0.5, 0.7, 14, 20]} />
              {mat}
            </mesh>
          </group>
        );
      }
      case "heart":
        return (
          <group rotation={[0, 0, -0.25]}>
            <mesh position={[0, -0.08, 0]} scale={[0.9, 1.05, 0.85]}>
              <sphereGeometry args={[0.68, 28, 28]} />
              {mat}
            </mesh>
            <mesh position={[-0.25, 0.32, 0]}>
              <sphereGeometry args={[0.4, 22, 22]} />
              {mat}
            </mesh>
            <mesh position={[0.25, 0.32, 0]}>
              <sphereGeometry args={[0.38, 22, 22]} />
              {mat}
            </mesh>
            {/* Aorta arch */}
            <mesh position={[0.05, 0.65, -0.05]} rotation={[0, 0, 0.3]}>
              <cylinderGeometry args={[0.16, 0.18, 0.55, 16]} />
              {mat}
            </mesh>
          </group>
        );
      case "lung":
        return (
          <group>
            <mesh position={[0, 0.05, 0]} scale={[0.85, 1.2, 0.8]}>
              <sphereGeometry args={[0.65, 28, 28]} />
              {mat}
            </mesh>
            <mesh position={[0, -0.45, 0]} scale={[0.95, 0.5, 0.82]}>
              <sphereGeometry args={[0.58, 24, 24]} />
              {mat}
            </mesh>
          </group>
        );
      case "ribcage":
        return (
          <group>
            {[-0.42, -0.2, 0.02, 0.24, 0.44].map((y, i) => (
              <mesh key={i} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.72 - Math.abs(y) * 0.24, 0.036, 12, 36]} />
                {mat}
              </mesh>
            ))}
            <mesh position={[0, 0.05, 0.68]}>
              <boxGeometry args={[0.14, 0.85, 0.06]} />
              {mat}
            </mesh>
          </group>
        );
      case "liver":
        return (
          <group rotation={[0, 0, -0.15]}>
            <mesh position={[-0.18, 0, 0]} scale={[1.15, 0.85, 0.85]}>
              <sphereGeometry args={[0.56, 26, 26]} />
              {mat}
            </mesh>
            <mesh position={[0.42, 0.12, 0]} scale={[0.7, 0.55, 0.65]}>
              <sphereGeometry args={[0.42, 22, 22]} />
              {mat}
            </mesh>
          </group>
        );
      case "stomach":
        return (
          <group rotation={[0, 0, 0.45]}>
            <mesh scale={[0.78, 1.08, 0.72]}>
              <capsuleGeometry args={[0.44, 0.56, 16, 24]} />
              {mat}
            </mesh>
            <mesh position={[0.32, -0.35, 0]} scale={[0.6, 0.5, 0.6]}>
              <sphereGeometry args={[0.45, 20, 20]} />
              {mat}
            </mesh>
          </group>
        );
      case "coils":
        return (
          <group>
            {[-0.36, -0.12, 0.12, 0.36].map((y, i) => (
              <mesh key={i} position={[0, y, i % 2 === 0 ? 0.08 : -0.05]} rotation={[0, 0, Math.PI / 2]}>
                <capsuleGeometry args={[0.16, 0.85, 10, 18]} />
                {mat}
              </mesh>
            ))}
          </group>
        );
      case "colon":
        return (
          <group>
            <mesh position={[-0.55, -0.05, 0]}>
              <capsuleGeometry args={[0.14, 0.9, 10, 18]} />
              {mat}
            </mesh>
            <mesh position={[0.55, -0.05, 0]}>
              <capsuleGeometry args={[0.14, 0.9, 10, 18]} />
              {mat}
            </mesh>
            <mesh position={[0, 0.48, 0]} rotation={[0, 0, Math.PI / 2]}>
              <capsuleGeometry args={[0.14, 0.92, 10, 18]} />
              {mat}
            </mesh>
          </group>
        );
      case "spine":
        return (
          <group>
            {[-0.55, -0.33, -0.11, 0.11, 0.33, 0.55].map((y, i) => (
              <mesh key={i} position={[0, y, 0]}>
                <cylinderGeometry args={[0.42, 0.42, 0.16, 18]} />
                {mat}
              </mesh>
            ))}
          </group>
        );
      case "rings_tube":
        return (
          <group>
            <mesh>
              <cylinderGeometry args={[0.38, 0.36, 1.0, 20]} />
              {mat}
            </mesh>
            {[-0.3, -0.1, 0.1, 0.3].map((y, i) => (
              <mesh key={i} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.4, 0.05, 10, 24]} />
                {mat}
              </mesh>
            ))}
          </group>
        );
      case "butterfly":
        return (
          <group>
            <mesh position={[-0.45, 0, 0]} scale={[0.75, 1, 0.6]}>
              <sphereGeometry args={[0.55, 22, 22]} />
              {mat}
            </mesh>
            <mesh position={[0.45, 0, 0]} scale={[0.75, 1, 0.6]}>
              <sphereGeometry args={[0.55, 22, 22]} />
              {mat}
            </mesh>
            <mesh position={[0, -0.05, 0.1]}>
              <boxGeometry args={[0.5, 0.25, 0.25]} />
              {mat}
            </mesh>
          </group>
        );
      case "pelvis_ring":
        return (
          <mesh rotation={[Math.PI / 2.2, 0, 0]}>
            <torusGeometry args={[0.58, 0.16, 16, 36]} />
            {mat}
          </mesh>
        );
      case "fingers":
        return (
          <group>
            {[-0.42, -0.14, 0.14, 0.42].map((x, i) => (
              <mesh key={i} position={[x, 0, 0]}>
                <capsuleGeometry args={[0.1, 0.65 - Math.abs(i - 1.5) * 0.1, 8, 12]} />
                {mat}
              </mesh>
            ))}
          </group>
        );
      case "cone":
        return (
          <mesh>
            <coneGeometry args={[0.55, 1.0, 18]} />
            {mat}
          </mesh>
        );
      case "capsule_h":
        return (
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.35, 0.8, 12, 20]} />
            {mat}
          </mesh>
        );
      case "capsule":
      case "appendix":
        return (
          <mesh>
            <capsuleGeometry args={[0.42, 0.72, 12, 20]} />
            {mat}
          </mesh>
        );
      case "box_round":
        return (
          <mesh>
            <boxGeometry args={[0.92, 0.72, 0.72]} />
            {mat}
          </mesh>
        );
      default:
        return (
          <mesh>
            <sphereGeometry args={[0.58, 28, 28]} />
            {mat}
          </mesh>
        );
    }
  };

  return (
    <group
      ref={ref}
      position={organ.position}
      scale={organ.scale}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(organ);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
        onHover(organ.id);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "auto";
        onHover(null);
      }}
    >
      {renderShape()}
      {(showLabels || selected || hovered) && (
        <Html position={[0, 0.9, 0]} center style={{ pointerEvents: "none" }}>
          <div className={`organ-3d-label ${selected ? "selected" : ""}`}>
            {organ.name}
          </div>
        </Html>
      )}
    </group>
  );
}

export default function OrganExplorerModal({
  region,
  onBack,
  onStartAssessment,
  onFindSpecialists,
}) {
  const [selectedOrgan, setSelectedOrgan] = useState(region?.organs?.[0] || null);
  const [hoveredOrganId, setHoveredOrganId] = useState(null);
  const [showLabels, setShowLabels] = useState(true);
  const controlsRef = useRef();

  if (!region) return null;

  return (
    <div className="organ-explorer-overlay" role="dialog" aria-modal="true" aria-label={`${region.name} internal anatomy`}>
      <div className="organ-explorer-topbar">
        <button type="button" className="btn-outline-mint" onClick={onBack}>
          <ArrowLeft size={16} /> Back to Full Body
        </button>
        <div className="organ-explorer-title">
          <span className="eyebrow">INTERNAL ANATOMY EXPLORATION</span>
          <h2>{region.name}</h2>
        </div>
        <div className="organ-topbar-controls">
          <button
            type="button"
            className={`btn-pill ${showLabels ? "active" : ""}`}
            onClick={() => setShowLabels((v) => !v)}
          >
            {showLabels ? "Hide Labels" : "Show Labels"}
          </button>
          <button
            type="button"
            className="btn-pill"
            onClick={() => controlsRef.current?.reset()}
            title="Reset zoom & rotation"
          >
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </div>

      <div className="organ-explorer-body">
        <div className="organ-canvas-wrap">
          <Canvas camera={{ position: [0.3, 0.25, 2.35], fov: 44 }} dpr={[1, 2]}>
            <color attach="background" args={["#0f2b29"]} />
            <ambientLight intensity={0.72} />
            <directionalLight position={[4, 5, 5]} intensity={1.2} />
            <directionalLight position={[-4, -2, -3]} intensity={0.45} color="#7dd3c8" />
            <pointLight position={[0, 1.5, 2]} intensity={0.5} color="#a7f3d0" />

            {region.organs.map((organ) => (
              <OrganMesh
                key={organ.id}
                organ={organ}
                selected={selectedOrgan?.id === organ.id}
                hovered={hoveredOrganId === organ.id}
                onSelect={setSelectedOrgan}
                onHover={setHoveredOrganId}
                showLabels={showLabels}
              />
            ))}

            <OrbitControls
              ref={controlsRef}
              enablePan={false}
              enableDamping
              minDistance={1.1}
              maxDistance={4.8}
            />
          </Canvas>
          <div className="canvas-hint-dark">
            Drag to rotate 360° · Scroll/pinch to zoom · Click any organ to inspect
          </div>
        </div>

        <aside className="organ-info-sidebar">
          <div className="organ-list-section">
            <span className="sidebar-label">STRUCTURES IN {region.name.toUpperCase()}</span>
            <div className="organ-chips">
              {region.organs.map((organ) => (
                <button
                  key={organ.id}
                  type="button"
                  className={`organ-chip ${selectedOrgan?.id === organ.id ? "active" : ""}`}
                  onClick={() => setSelectedOrgan(organ)}
                >
                  <span className="organ-dot" style={{ background: organ.color }} />
                  {organ.name}
                </button>
              ))}
            </div>
          </div>

          {selectedOrgan && (
            <div className="organ-detail-card">
              <div className="organ-detail-head">
                <span className="organ-dot-lg" style={{ background: selectedOrgan.color }} />
                <div>
                  <h3>{selectedOrgan.name}</h3>
                  <small>Related specialist: {selectedOrgan.specialty}</small>
                </div>
              </div>
              <p>{selectedOrgan.description}</p>
              <div className="organ-edu-note">
                <Info size={14} />
                <span>
                  Schematic 3D representation for educational orientation — not a patient-specific medical scan.
                </span>
              </div>
              <div className="organ-detail-actions">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => onStartAssessment(region, selectedOrgan)}
                >
                  <Stethoscope size={16} /> Assess {selectedOrgan.name} Symptoms
                </button>
                <button
                  type="button"
                  className="btn-outline-mint"
                  onClick={() => onFindSpecialists(selectedOrgan.specialty)}
                >
                  <Search size={16} /> Find Nearby {selectedOrgan.specialty}
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
