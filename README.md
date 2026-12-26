# ✚ Chingu.AI — AI-Powered Personal Healthcare Companion

**Chingu.AI** is a modern, privacy-first, multi-screen healthcare companion ([github.com/rithika-7383/Chingu.AI](https://github.com/rithika-7383/Chingu.AI)) combining:

- **Interactive 3D Human Anatomy Atlas (`Three.js` + `React Three Fiber` + `Drei`)**: Real CC BY 4.0 male & female bodies (`BodyParts3D 4.0` + `MakeHuman CC0` + `HuBMAP HRA`), translucent Fresnel medical glass skin shader, color-coded systems (**Muscles, Bones, Organs, Red Arteries, Blue Veins, Yellow Nerves**), and 14 independently selectable body regions.
- **Full-Screen Internal Organ Explorer & Direct 3D Labels**: Dedicated full-screen 3D views for **Heart** (Male & Female chambers/valves/septum/papillary muscles + BodyParts3D great vessels & coronaries), **Liver**, **Kidney**, **Pancreas**, and **Spleen** — with **Solid / Transparent / Cross-Section Cutaway / Exploded View** sliders, **heartbeat animation**, and **live SVG elbow leader-line labels** directly on the 3D models.
- **Dynamic Symptom Assessment & Independent Emergency Detection**: Region/organ-specific questionnaires, voice input, 10-point educational assessment, and rule-based instant **112 / 108** red emergency alerts.
- **Plain-Language Medical Reports & Easy Medicine Organizer**: Converts complicated lab terms & prescription shorthand (`1-0-1`, `BD`, `HS`, `PC`, `"may cause drowsiness"`) into everyday words while preserving originals verbatim.
- **Prominent Daily Hydration & Relief Dashboard**: Large SVG water progress ring, customizable goal, quick-add buttons, 7-day history, and step-by-step gentle relief guides.
- **Smart Doctor Connect, Appointments & Home Visits**: Live **OpenStreetMap Overpass & Nominatim** discovery, official Practo/Google Maps links, honest external booking lifecycle tracking, and official Indian home-care directories.
- **"I Am Alone & Need Help"**: Accessible emergency hub with `112`/`108` calling, trusted contacts, explicit consent checkboxes, and honest SMS/share preparation.
- **Production-Ready PWA & Cloud Stack**: Safe service worker (`public/sw.js`), **PBKDF2-SHA256** server-side auth (`backend/auth.py`), dual **SQLite / Supabase PostgreSQL** support (`backend/database.py`), plus **Vercel** (`vercel.json`) and **Render** (`render.yaml`) deployment configs.

---
## 📸 Application Preview

![Chingu.AI Dashboard](chingu-dashboard.png)

🌐 **Live Demo:** https://chingu-ai.vercel.app
## Run Locally

```powershell
# 0. Clone the repository
git clone https://github.com/rithika-7383/Chingu.AI.git
cd Chingu.AI

# 1. Start FastAPI Backend (http://127.0.0.1:8000)
cd backend
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000

# 2. Start React + Vite Frontend (http://localhost:5173)
cd ..
npm.cmd run dev

# 3. Run Full Backend Test Suite & Production Build
backend\.venv\Scripts\python.exe -m pytest backend\tests -v
npm.cmd run build
```

For full cloud deployment (GitHub → Supabase PostgreSQL → Render → Vercel), see **[DEPLOYMENT.md](./DEPLOYMENT.md)**.

---

## License & Medical Attribution
- Code: **MIT** — see [`LICENSE`](./LICENSE).
- 3D Anatomy GLBs: **CC BY 4.0** — *BodyParts3D © DBCLS*, *HuBMAP Human Reference Atlas (NLM Visible Human)*, *MakeHuman (CC0)*, *open-anatomy-3d*, *OrganUI*. See `public/models/anatomy/ATTRIBUTION.md` and `public/models/organs/ATTRIBUTION.md`.

## Safety Disclaimer
*Chingu.AI provides educational health support only and is NOT a certified medical device or confirmed diagnosis. Never stop prescribed medicines without consulting your doctor. In a medical emergency in India, call **112** or **108** immediately.*
