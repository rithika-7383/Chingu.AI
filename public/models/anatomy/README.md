# 3D Anatomy GLB/GLTF Assets & Attribution

HealthMate.AI includes a **progressive GLB/GLTF loader** inside `src/components/anatomy/AnatomyScene.jsx`.

Because medical-grade segmented male/female/internal-organ GLB files are large external assets with specific open licenses, they are **not bundled by default** inside this repository. Out of the box, HealthMate.AI renders an **interactive, articulated 3D anatomical viewer** built with Three.js / React Three Fiber so all 14 body regions, male/female proportions, 360° camera controls, and internal organ explorations work immediately offline.

## Adding Verified Open-Licensed GLB Models

Download appropriately licensed models and place them in this folder, then enable them in `manifest.json`:

1. **BodyParts3D** (DBCLS, Japan) — *CC BY-SA 2.1 JP* — https://lifesciencedb.jp/bp3d/
2. **Z-Anatomy** (Open-source human anatomy atlas) — *CC BY-SA 4.0* — https://www.z-anatomy.com/
3. **NIH 3D Print Exchange** — *Public Domain / CC licenses (verify per model)* — https://3d.nih.gov/

## Mesh Naming Convention

Set `enabled: true` in `manifest.json` and point `maleBodyUrl`, `femaleBodyUrl`, or per-region `regionModels` to local `/models/anatomy/*.glb` files. Name individual meshes or groups with matching IDs (`head`, `neck`, `chest`, `abdomen`, `pelvis`, `back`, `left_arm`, `right_arm`, `left_hand`, `right_hand`, `left_leg`, `right_leg`, `left_foot`, `right_foot`, or organ IDs like `heart`, `left_lung`, `right_lung`, `brain`, `liver`, `stomach`, `kidneys`).

Always preserve author attribution and share-alike obligations required by the chosen model license.
