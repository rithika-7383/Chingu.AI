import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, ContactShadows, Environment, Lightformer, Html, useGLTF, useProgress } from "@react-three/drei";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import * as THREE from "three";
import {
  PICK_PRIORITY,
  SYSTEM_META,
  classifySkinHit,
  doesKeyBelongToRegion,
  getMedicalColor,
  getRegionForKey,
} from "../../data/anatomyGlbMapping";
import { IMPORTANT_BODY_KEYS } from "../../data/anatomyLabelsConfig";

function configureMeshopt(loader) {
  loader.setMeshoptDecoder(MeshoptDecoder);
}

// Translucent Fresnel medical-illustration skin shader (exact technique tuned for BodyParts3D):
// Clear straight-on so muscles/bones/organs/vessels/nerves stay razor-sharp,
// warm sculpted silhouette along grazing edges!
function createMedicalGlassSkinShader(baseHex = "#e9b596", rimHex = "#c97c5b") {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uColor: { value: new THREE.Color(baseHex) },
      uRim: { value: new THREE.Color(rimHex) },
      uOpacityBoost: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uRim;
      uniform float uOpacityBoost;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float f = 1.0 - abs(dot(normalize(vNormal), normalize(vView)));
        float rim = pow(f, 2.0);
        vec3 col = mix(uColor, uRim, rim);
        float light = 0.72 + 0.28 * max(dot(normalize(vNormal), normalize(vec3(0.3, 0.65, 0.8))), 0.0);
        float alpha = clamp((0.06 + 0.56 * rim) * uOpacityBoost, 0.0, 0.88);
        gl_FragColor = vec4(col * light, alpha);
      }
    `,
  });
}

const SKIN_TONES = {
  light: { base: "#f0c7ad", rim: "#cf8f70" },
  medium: { base: "#e2ae8d", rim: "#b97351" },
  warm: { base: "#c48a63", rim: "#915836" },
  deep: { base: "#8a5c42", rim: "#593522" },
};

function LoaderOverlay() {
  const { progress } = useProgress();
  return (
    <Html center>
      <div className="glb-loader-card">
        <div className="glb-loader-bar">
          <div style={{ width: `${Math.min(100, Math.round(progress))}%` }} />
        </div>
        <strong>Loading Medical 3D Atlas...</strong>
        <small>{Math.round(progress)}% · 140+ Real Anatomical Meshes</small>
      </div>
    </Html>
  );
}

function CameraController({ cameraCommand, controlsRef, defaultTarget = [0, 0.9, 0], defaultPos = [0.28, 1.02, 2.55] }) {
  const { camera } = useThree();
  const goalPos = useRef(new THREE.Vector3(...defaultPos));
  const goalTarget = useRef(new THREE.Vector3(...defaultTarget));
  const active = useRef(false);

  useEffect(() => {
    if (!cameraCommand) return;
    if (cameraCommand.pos && cameraCommand.target) {
      goalPos.current.set(...cameraCommand.pos);
      goalTarget.current.set(...cameraCommand.target);
      active.current = true;
      return;
    }
    const [tx, ty, tz] = defaultTarget;
    const dist = cameraCommand.dist || Math.max(0.55, Math.hypot(defaultPos[0] - tx, defaultPos[1] - ty, defaultPos[2] - tz));
    const presets = {
      front: { pos: [tx, ty + dist * 0.05, tz + dist], target: [tx, ty, tz] },
      back: { pos: [tx, ty + dist * 0.05, tz - dist], target: [tx, ty, tz] },
      left: { pos: [tx + dist, ty + dist * 0.05, tz], target: [tx, ty, tz] },
      right: { pos: [tx - dist, ty + dist * 0.05, tz], target: [tx, ty, tz] },
      reset: { pos: defaultPos, target: defaultTarget },
    };
    const chosen = presets[cameraCommand.key] || presets.reset;
    goalPos.current.set(...chosen.pos);
    goalTarget.current.set(...chosen.target);
    active.current = true;
  }, [cameraCommand]);

  useFrame((_, delta) => {
    if (!active.current || !controlsRef.current) return;
    const t = Math.min(1, delta * 5.2);
    camera.position.lerp(goalPos.current, t);
    controlsRef.current.target.lerp(goalTarget.current, t);
    controlsRef.current.update();
    if (
      camera.position.distanceTo(goalPos.current) < 0.008 &&
      controlsRef.current.target.distanceTo(goalTarget.current) < 0.008
    ) {
      active.current = false;
    }
  });

  return null;
}

function findCatalogKey(mesh, catalogMap) {
  let curr = mesh;
  while (curr) {
    if (curr.name && catalogMap[curr.name]) return curr.name;
    curr = curr.parent;
  }
  return null;
}

function AnatomyMeshSet({
  url,
  catalogMap,
  layers,
  skinStyle = "glass",
  skinTone = "medium",
  isolateRegionId = null,
  soloKey = null,
  selectedKey = null,
  hoveredKey = null,
  onSelectMesh,
  onHoverMesh,
  onBoundsReady,
  onProjectAnchors,
  disableSkinRaycast = true,
}) {
  const { scene } = useGLTF(url, true, true, configureMeshopt);
  const { camera, size } = useThree();
  const keyCentersRef = useRef({});
  const lastProjRef = useRef(0);
  const tmpVec = useMemo(() => new THREE.Vector3(), []);
  const camDir = useMemo(() => new THREE.Vector3(), []);
  const toPt = useMemo(() => new THREE.Vector3(), []);
  const tone = SKIN_TONES[skinTone] || SKIN_TONES.medium;

  const glassSkinMat = useMemo(() => createMedicalGlassSkinShader(tone.base, tone.rim), []);
  const solidSkinMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(tone.base),
        roughness: 0.68,
        metalness: 0.02,
      }),
    []
  );

  useEffect(() => {
    glassSkinMat.uniforms.uColor.value.set(tone.base);
    glassSkinMat.uniforms.uRim.value.set(tone.rim);
    solidSkinMat.color.set(tone.base);
  }, [tone, glassSkinMat, solidSkinMat]);

  useEffect(() => {
    return () => {
      glassSkinMat.dispose();
      solidSkinMat.dispose();
    };
  }, [glassSkinMat, solidSkinMat]);

  // Clone GLB once and assign authentic catalog medical colors to EVERY structure!
  const { root, entries, heartEntries, bodyBox } = useMemo(() => {
    const clone = scene.clone(true);
    const box = new THREE.Box3().setFromObject(clone);
    const list = [];
    const hearts = [];

    clone.traverse((obj) => {
      if (!obj.isMesh) return;
      const key = findCatalogKey(obj, catalogMap) || "";
      const meta = catalogMap[key];
      const sys = meta?.system || obj.parent?.name || "organs";

      obj.userData.anatomyKey = key;
      obj.userData.system = sys;
      obj.userData.originalRaycast = obj.userData.originalRaycast || obj.raycast;

      if (sys === "skin") {
        obj.material = glassSkinMat;
        obj.renderOrder = 10;
        obj.castShadow = false;
        obj.receiveShadow = false;
        list.push({ mesh: obj, key, system: "skin", meta, origColor: new THREE.Color(tone.base) });
        return;
      }

      const medHex = getMedicalColor(key, meta);
      const origColor = new THREE.Color(medHex);
      const sysSpec = SYSTEM_META[sys] || SYSTEM_META.organs;

      // Distinct medical colors per structure (NO washed-out grey/pink!)
      const mat = new THREE.MeshStandardMaterial({
        color: origColor.clone(),
        roughness: sysSpec.roughness ?? 0.45,
        metalness: sys === "vessels" ? 0.08 : 0.03,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
      });

      obj.material = mat;
      obj.castShadow = sys === "muscles" || sys === "skeleton";
      obj.receiveShadow = true;

      // Preserve the GLB node's original scale (quantized meshes encode meter sizing in node.scale)
      if (key === "heart") {
        hearts.push({ mesh: obj, baseScale: obj.scale.clone() });
      }

      list.push({ mesh: obj, key, system: sys, meta, origColor });
    });

    return { root: clone, entries: list, heartEntries: hearts, bodyBox: box };
  }, [scene, catalogMap, glassSkinMat, solidSkinMat]);

  // Compute exact world bounding boxes per structure & per region so cameras frame tightly!
  useEffect(() => {
    if (!onBoundsReady || entries.length === 0) return;
    root.updateMatrixWorld(true);
    const byKey = {};
    const byRegion = {};

    entries.forEach(({ mesh, key, system }) => {
      if (!key || system === "skin") return;
      const b = new THREE.Box3().setFromObject(mesh);
      if (b.isEmpty()) return;
      if (!byKey[key]) byKey[key] = b.clone();
      else byKey[key].union(b);
    });

    // Build region bounding boxes
    Object.keys(byKey).forEach((key) => {
      const reg = getRegionForKey(key, catalogMap[key]?.system);
      if (!byRegion[reg]) byRegion[reg] = byKey[key].clone();
      else byRegion[reg].union(byKey[key]);
    });

    const keyBounds = {};
    Object.entries(byKey).forEach(([k, b]) => {
      const c = new THREE.Vector3();
      const s = new THREE.Vector3();
      b.getCenter(c);
      b.getSize(s);
      keyBounds[k] = { center: [c.x, c.y, c.z], size: [s.x, s.y, s.z], maxDim: Math.max(s.x, s.y, s.z) };
    });

    const regionBounds = {};
    Object.entries(byRegion).forEach(([r, b]) => {
      const c = new THREE.Vector3();
      const s = new THREE.Vector3();
      b.getCenter(c);
      b.getSize(s);
      regionBounds[r] = { center: [c.x, c.y, c.z], size: [s.x, s.y, s.z], maxDim: Math.max(s.x, s.y, s.z) };
    });

    keyCentersRef.current = keyBounds;
    onBoundsReady?.({ bodyBox, keyBounds, regionBounds });
  }, [entries, root, bodyBox, catalogMap, onBoundsReady]);

  // Dispose per-clone materials on unmount
  useEffect(() => {
    return () => {
      entries.forEach(({ mesh, system }) => {
        if (system !== "skin" && mesh.material?.dispose) {
          mesh.material.dispose();
        }
      });
    };
  }, [entries]);

  // Apply visibility, layer transparency, region isolation, solo organ, and selection highlight
  useEffect(() => {
    const hoverTint = new THREE.Color("#2dd4bf");
    const selTint = new THREE.Color("#fbbf24");
    const noRay = () => {};

    entries.forEach(({ mesh, key, system, origColor }) => {
      if (system === "skin") {
        // Hide outer skin when isolating a region or soloing an organ so internal anatomy is 100% unobstructed!
        const showSkin = !isolateRegionId && !soloKey && Boolean(layers.skin);
        mesh.visible = showSkin;
        mesh.material = skinStyle === "solid" ? solidSkinMat : glassSkinMat;
        mesh.renderOrder = skinStyle === "solid" ? 0 : 10;
        const allowSkinClick = skinStyle === "solid" || !disableSkinRaycast;
        mesh.raycast = showSkin && allowSkinClick ? mesh.userData.originalRaycast : noRay;
        return;
      }

      let visible = Boolean(layers[system]);
      if (soloKey) {
        visible = key === soloKey;
      } else if (isolateRegionId) {
        visible = visible && doesKeyBelongToRegion(key, isolateRegionId, system);
      }

      // Always keep selected organ visible
      if (selectedKey && key === selectedKey) visible = true;

      mesh.visible = visible;
      mesh.raycast = visible ? mesh.userData.originalRaycast : noRay;
      if (!visible) return;

      const mat = mesh.material;
      const isSelected = Boolean(selectedKey && key === selectedKey);
      const isHovered = Boolean(hoveredKey && key === hoveredKey);

      // Keep bones slightly translucent in full-body Atlas so lungs, heart, brain shine through sharply!
      let opacity = 1.0;
      if (!soloKey) {
        if (system === "skeleton" && layers.organs && !isSelected) {
          opacity = isolateRegionId ? 0.42 : 0.62;
        } else if (system === "muscles" && (layers.organs || layers.skeleton) && !isSelected) {
          opacity = isolateRegionId ? 0.34 : 0.72;
        } else if (selectedKey && !isSelected && isolateRegionId) {
          opacity = 0.25;
        }
      }

      mat.transparent = opacity < 0.99;
      mat.opacity = opacity;
      mat.depthWrite = opacity >= 0.75;

      if (isSelected) {
        mat.color.copy(origColor).lerp(selTint, 0.38);
        mat.emissive.set("#d97706");
        mat.emissiveIntensity = 0.42;
      } else if (isHovered) {
        mat.color.copy(origColor).lerp(hoverTint, 0.32);
        mat.emissive.set("#0d9488");
        mat.emissiveIntensity = 0.35;
      } else {
        mat.color.copy(origColor);
        mat.emissive.set("#000000");
        mat.emissiveIntensity = 0;
      }
      mat.needsUpdate = true;
    });
  }, [entries, layers, skinStyle, isolateRegionId, soloKey, selectedKey, hoveredKey, glassSkinMat, solidSkinMat, disableSkinRaycast]);

  // Subtle biological heartbeat pulse relative to the heart's original GLB scale + throttled 3D label projection
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const pulse = 1 + Math.pow(Math.max(0, Math.sin(t * 4.5)), 8) * 0.03;
    for (const { mesh, baseScale } of heartEntries) {
      if (mesh.visible) {
        mesh.scale.copy(baseScale).multiplyScalar(pulse);
      } else {
        mesh.scale.copy(baseScale);
      }
    }

    if (!onProjectAnchors) return;
    const now = performance.now();
    if (now - lastProjRef.current < 50) return;
    lastProjRef.current = now;

    const centers = keyCentersRef.current;
    camera.getWorldDirection(camDir);
    const seen = new Set();
    const out = [];

    for (const e of entries) {
      if (!e.key || e.system === "skin" || !e.mesh.visible || seen.has(e.key)) continue;
      const kb = centers[e.key];
      if (!kb) continue;
      seen.add(e.key);
      tmpVec.set(kb.center[0], kb.center[1], kb.center[2]);
      toPt.copy(tmpVec).sub(camera.position);
      const inFront = toPt.dot(camDir) > 0;
      tmpVec.project(camera);
      out.push({
        id: e.key,
        label: e.meta?.label || e.key.replace(/_/g, " "),
        group: e.system === "vessels" && (e.key.includes("vein") || e.key.includes("vena")) ? "veins" : e.system === "vessels" ? "arteries" : e.system,
        important: IMPORTANT_BODY_KEYS.has(e.key),
        visible: true,
        inFront: inFront && tmpVec.z >= -1 && tmpVec.z <= 1,
        x: (tmpVec.x * 0.5 + 0.5) * size.width,
        y: (-tmpVec.y * 0.5 + 0.5) * size.height,
      });
    }
    onProjectAnchors(out, size.width, size.height);
  });

  function pickBestIntersection(e) {
    let best = null;
    for (const hit of e.intersections) {
      const obj = hit.object;
      const sys = obj.userData?.system;
      if (!obj.visible || !sys) continue;
      if (sys === "skin") {
        if (skinStyle === "solid" || !disableSkinRaycast) {
          if (!best) best = hit;
        }
        continue;
      }
      if (!best || best.object.userData?.system === "skin") {
        best = hit;
        continue;
      }
      const pBest = PICK_PRIORITY[best.object.userData.system] || 1;
      const pCur = PICK_PRIORITY[sys] || 1;
      if (pCur > pBest && (sys === "organs" || sys === "vessels" || sys === "nerves")) {
        best = hit;
      }
    }
    return best;
  }

  return (
    <primitive
      object={root}
      onPointerMove={(e) => {
        if (!onHoverMesh) return;
        e.stopPropagation();
        if (e.buttons) return; // Don't flicker hover while orbiting
        const hit = pickBestIntersection(e);
        const key = hit?.object?.userData?.anatomyKey || null;
        if (key && key !== "skin") {
          document.body.style.cursor = "pointer";
          if (key !== hoveredKey) onHoverMesh(key);
        } else {
          document.body.style.cursor = skinStyle === "solid" && hit ? "pointer" : "auto";
          if (hoveredKey) onHoverMesh(null);
        }
      }}
      onPointerOut={() => {
        document.body.style.cursor = "auto";
        onHoverMesh?.(null);
      }}
      onClick={(e) => {
        if (!onSelectMesh) return;
        e.stopPropagation();
        // Ignore mouseup at end of an orbit drag
        if (e.delta > 5) return;
        const hit = pickBestIntersection(e);
        if (!hit) return;
        const key = hit.object.userData?.anatomyKey;
        const sys = hit.object.userData?.system;
        if (sys === "skin") {
          const regionId = classifySkinHit(hit.point, bodyBox);
          onSelectMesh({ key: null, regionId, isSkinHit: true, point: hit.point });
          return;
        }
        if (key) {
          onSelectMesh({
            key,
            meta: catalogMap[key],
            regionId: getRegionForKey(key, sys),
            isSkinHit: false,
            point: hit.point,
          });
        }
      }}
    />
  );
}

export default function AnatomyScene({
  gender,
  catalogMap,
  layers,
  skinStyle = "glass",
  skinTone = "medium",
  isolateRegionId = null,
  soloKey = null,
  selectedKey = null,
  hoveredKey = null,
  cameraCommand,
  defaultTarget = [0, 0.9, 0],
  defaultPos = [0.28, 1.02, 2.55],
  darkBg = true,
  onSelectMesh,
  onHoverMesh,
  onBoundsReady,
  onProjectAnchors,
  disableSkinRaycast = true,
}) {
  const controlsRef = useRef();
  const modelUrl =
    gender === "female"
      ? "/models/anatomy/anatomy-female.glb"
      : "/models/anatomy/anatomy-male.glb";

  return (
    <Canvas
      shadows
      dpr={[1, 2.5]}
      camera={{ position: defaultPos, fov: 35, near: 0.01, far: 30 }}
      gl={{
        antialias: true,
        powerPreference: "high-performance",
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
      }}
    >
      <color attach="background" args={[darkBg ? "#0c1f21" : "#eef5f2"]} />
      <ambientLight intensity={darkBg ? 0.42 : 0.55} />
      <directionalLight position={[2.8, 4.2, 3.8]} intensity={1.55} color="#fff9f0" castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-3.2, 2.4, -2.6]} intensity={0.85} color="#cceef2" />
      <directionalLight position={[0, 1.6, -4.0]} intensity={0.75} color="#ffffff" />
      <hemisphereLight args={["#f8fcfb", darkBg ? "#112b2d" : "#cfe6db", 0.55]} />

      <Environment resolution={128} frames={1} environmentIntensity={0.48}>
        <Lightformer form="rect" intensity={2.4} position={[0, 5, 3]} scale={[8, 4, 1]} color="#ffffff" />
        <Lightformer form="rect" intensity={1.5} position={[-4, 2, 2]} rotation={[0, Math.PI / 3, 0]} scale={[4, 6, 1]} color="#d8f5ee" />
        <Lightformer form="rect" intensity={1.3} position={[4, 2, -2]} rotation={[0, -Math.PI / 2, 0]} scale={[5, 6, 1]} color="#ffeedd" />
      </Environment>

      <Suspense fallback={<LoaderOverlay />}>
        <AnatomyMeshSet
          key={modelUrl}
          url={modelUrl}
          catalogMap={catalogMap}
          layers={layers}
          skinStyle={skinStyle}
          skinTone={skinTone}
          isolateRegionId={isolateRegionId}
          soloKey={soloKey}
          selectedKey={selectedKey}
          hoveredKey={hoveredKey}
          onSelectMesh={onSelectMesh}
          onHoverMesh={onHoverMesh}
          onBoundsReady={onBoundsReady}
          onProjectAnchors={onProjectAnchors}
          disableSkinRaycast={disableSkinRaycast}
        />
      </Suspense>

      {!isolateRegionId && !soloKey && (
        <ContactShadows position={[0, 0.002, 0]} opacity={darkBg ? 0.3 : 0.32} scale={2.6} blur={2.2} far={2.0} />
      )}
      <CameraController
        cameraCommand={cameraCommand}
        controlsRef={controlsRef}
        defaultTarget={defaultTarget}
        defaultPos={defaultPos}
      />
      <OrbitControls
        ref={controlsRef}
        enableDamping
        dampingFactor={0.08}
        minDistance={0.18}
        maxDistance={4.8}
        target={defaultTarget}
      />
    </Canvas>
  );
}
