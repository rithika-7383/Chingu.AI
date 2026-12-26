import { useEffect, useState } from "react";
import {
  Activity,
  Calendar,
  ClipboardList,
  Droplets,
  Home,
  MessageSquareHeart,
  Pill,
  Plus,
  RotateCcw,
  ShieldAlert,
  Stethoscope,
  UserCheck,
  Wind,
  Sparkles,
  AlertTriangle,
  X,
  ArrowRight,
} from "lucide-react";
import {
  fetchHydration,
  addHydration,
  setHydrationGoal,
  resetHydrationToday,
} from "../../api";

const RELIEF_CARDS = [
  {
    id: "headache",
    title: "Headache & Neck Tension",
    subtitle: "Gentle stretches & eye rest",
    duration: "3–5 min",
    color: "mint",
    what: "Pause screen time, hydrate, and gently release tight neck and shoulder muscles.",
    how: [
      "Drink 1 glass of plain water slowly.",
      "Do 5 gentle chin tucks (hold 5 seconds each, no forcing).",
      "Roll shoulders backward 10 times slowly.",
      "Rest eyes using the 20-20-20 rule (look 20 ft away for 20 seconds).",
    ],
    avoid: "Avoid if you had a recent neck/spine injury or pain radiates sharply into your arm.",
    doctor: "Seek urgent care immediately for a sudden 'worst ever' headache, fever + stiff neck, vision loss, confusion, or weakness.",
  },
  {
    id: "stress",
    title: "Stress & Overthinking",
    subtitle: "4-4-6 calm breathing",
    duration: "2–4 min",
    color: "blue",
    what: "Slow your exhale to calm your heart rate and ease tension.",
    how: [
      "Sit comfortably with shoulders dropped.",
      "Breathe in gently through your nose for 4 seconds.",
      "Pause softly for 4 seconds.",
      "Breathe out slowly through pursed lips for 6 seconds. Repeat 5–8 times.",
    ],
    avoid: "Stop and breathe normally if you feel lightheaded.",
    doctor: "Seek immediate emergency help (112 / 108) if accompanied by chest pressure, sweating, or sudden shortness of breath.",
  },
  {
    id: "back",
    title: "Lower Back & Joint Stiffness",
    subtitle: "Seated mobility stretch",
    duration: "3 min",
    color: "emerald",
    what: "Gentle movement lubricates stiff joints after sitting long hours.",
    how: [
      "Sit upright with both feet flat on the floor.",
      "Inhale and gently lift your chest (soft arch).",
      "Exhale and gently round your upper back.",
      "Repeat 6–8 slow cycles, then stand and walk for 1–2 minutes.",
    ],
    avoid: "Avoid twisting or deep bending if you have acute disc pain, numbness, or leg weakness.",
    doctor: "See a doctor promptly if pain shoots down a leg, follows a fall, or causes numbness/weakness.",
  },
  {
    id: "eye",
    title: "Eye Strain & Fatigue",
    subtitle: "Warm blink & screen break",
    duration: "2 min",
    color: "violet",
    what: "Relieve dry, tired eyes from phones or laptops.",
    how: [
      "Close your eyes gently for 20 seconds and relax your forehead.",
      "Blink slowly 10 times to refresh natural tears.",
      "Rub palms warm and cup gently over closed eyes (no pressing).",
      "Increase room lighting and reduce screen glare.",
    ],
    avoid: "Do not press directly on your eyeballs or wear dusty contact lenses.",
    doctor: "Consult an eye specialist urgently for sudden blurred vision, eye pain, flashes, or severe redness.",
  },
];

export default function HomeDashboard({
  user,
  records = [],
  appointmentsCount = 0,
  assessmentsCount = 0,
  backendStatus,
  onNavigate,
  onOpenEmergency,
}) {
  const userId = user?.id || null;
  const hydrationStorageKey = userId ? `chingu_hydration_fallback_${userId}` : null;
  const firstName = user?.name?.split(" ")[0] || "there";
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const [hydration, setHydration] = useState({
    goal_ml: 2000,
    consumed_ml: 0,
    remaining_ml: 2000,
    percent: 0,
    history_7d: [],
    guidance_note:
      "Daily water needs vary by person, activity, climate, and medical conditions. Personalize your goal as advised by your doctor.",
  });
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState("2000");
  const [customMl, setCustomMl] = useState("");
  const [activeRelief, setActiveRelief] = useState(null);
  const [hydBusy, setHydBusy] = useState(false);

  async function loadHydration() {
    if (!userId) return;
    try {
      const data = await fetchHydration();
      setHydration(data);
      setGoalDraft(String(data.goal_ml));
    } catch {
      // Fallback to user-scoped localStorage only if backend temporarily offline
      if (!hydrationStorageKey) return;
      try {
        const local = JSON.parse(localStorage.getItem(hydrationStorageKey) || "null");
        if (local) setHydration(local);
      } catch {}
    }
  }

  useEffect(() => {
    loadHydration();
  }, [userId]);

  async function handleAddWater(ml) {
    if (!ml || ml < 50 || !userId) return;
    setHydBusy(true);
    try {
      const data = await addHydration(ml);
      setHydration(data);
      if (hydrationStorageKey) localStorage.setItem(hydrationStorageKey, JSON.stringify(data));
    } catch {
      setHydration((prev) => {
        const consumed = prev.consumed_ml + ml;
        const next = {
          ...prev,
          consumed_ml: consumed,
          remaining_ml: Math.max(0, prev.goal_ml - consumed),
          percent: Math.min(100, Math.round((consumed / Math.max(1, prev.goal_ml)) * 100)),
        };
        if (hydrationStorageKey) localStorage.setItem(hydrationStorageKey, JSON.stringify(next));
        return next;
      });
    } finally {
      setHydBusy(false);
      setCustomMl("");
    }
  }

  async function handleSaveGoal(e) {
    e.preventDefault();
    const g = Math.max(500, Math.min(6000, Number(goalDraft) || 2000));
    try {
      const data = await setHydrationGoal(g);
      setHydration(data);
    } catch {
      setHydration((prev) => ({
        ...prev,
        goal_ml: g,
        remaining_ml: Math.max(0, g - prev.consumed_ml),
        percent: Math.min(100, Math.round((prev.consumed_ml / g) * 100)),
      }));
    }
    setEditingGoal(false);
  }

  async function handleResetToday() {
    try {
      const data = await resetHydrationToday();
      setHydration(data);
    } catch {
      setHydration((prev) => ({ ...prev, consumed_ml: 0, remaining_ml: prev.goal_ml, percent: 0 }));
    }
  }

  // SVG progress ring math
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference - (hydration.percent / 100) * circumference;
  const maxHist = Math.max(hydration.goal_ml, ...((hydration.history_7d || []).map((d) => d.total_ml)), 1);

  const medsCount = records.reduce((sum, r) => sum + (r.extractedMeds?.length || 0), 0);

  return (
    <div className="home-slide">
      {/* Compact Welcome Header */}
      <div className="home-welcome-bar">
        <div>
          <span className="eyebrow">PERSONAL HEALTHCARE DASHBOARD</span>
          <h1>
            {greeting}, <span>{firstName}</span>
          </h1>
          <p>Stay hydrated, ease everyday tension safely, and open any feature on its own clean screen.</p>
        </div>
        <div className="home-welcome-actions">
          <button type="button" className="primary-button btn-icon-row" onClick={() => onNavigate("anatomy")}>
            <Activity size={16} /> Explore 3D Body
          </button>
          <button type="button" className="em-shortcut-btn" onClick={onOpenEmergency}>
            <ShieldAlert size={16} /> Emergency 112
          </button>
        </div>
      </div>

      {/* PROMINENT HERO ROW: DAILY HYDRATION + RELIEF & WELLNESS */}
      <div className="home-featured-grid">
        {/* Daily Hydration Card */}
        <section className="hydration-hero-card" aria-label="Daily Hydration Tracker">
          <div className="home-section-head">
            <h2 className="title-with-icon">
              <Droplets size={20} /> Daily Hydration
            </h2>
            <div className="hyd-head-actions">
              <button type="button" className="btn-link" onClick={() => setEditingGoal((v) => !v)}>
                {editingGoal ? "Cancel" : "Edit Goal"}
              </button>
              <button type="button" className="btn-icon-tiny" onClick={handleResetToday} title="Reset today">
                <RotateCcw size={13} />
              </button>
            </div>
          </div>

          <div className="hyd-main-row">
            <div className="hyd-ring-wrap">
              <svg width="140" height="140" viewBox="0 0 140 140">
                <circle cx="70" cy="70" r={radius} className="hyd-ring-bg" />
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  className="hyd-ring-fill"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeOffset}
                />
              </svg>
              <div className="hyd-ring-center">
                <strong>{hydration.percent}%</strong>
                <span>{hydration.consumed_ml} ml</span>
              </div>
            </div>

            <div className="hyd-stats-col">
              <div className="hyd-stat-pair">
                <div>
                  <small>Goal today</small>
                  <strong>{hydration.goal_ml} ml</strong>
                </div>
                <div>
                  <small>Remaining</small>
                  <strong>{hydration.remaining_ml} ml</strong>
                </div>
              </div>

              {editingGoal && (
                <form className="hyd-goal-form" onSubmit={handleSaveGoal}>
                  <input
                    type="number"
                    min="500"
                    max="6000"
                    step="50"
                    value={goalDraft}
                    onChange={(e) => setGoalDraft(e.target.value)}
                    aria-label="Daily water goal in ml"
                  />
                  <button type="submit" className="primary-button btn-sm">Save</button>
                </form>
              )}

              <div className="hyd-quick-btns">
                {[150, 250, 500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className="hyd-add-btn"
                    disabled={hydBusy}
                    onClick={() => handleAddWater(amt)}
                  >
                    <Plus size={13} /> {amt} ml
                  </button>
                ))}
              </div>

              <form
                className="hyd-custom-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddWater(Number(customMl));
                }}
              >
                <input
                  type="number"
                  min="50"
                  max="2000"
                  placeholder="Custom ml..."
                  value={customMl}
                  onChange={(e) => setCustomMl(e.target.value)}
                />
                <button type="submit" className="btn-outline-mint btn-sm" disabled={hydBusy || !customMl}>
                  Add
                </button>
              </form>
            </div>
          </div>

          {hydration.history_7d?.length > 0 && (
            <div className="hyd-history-bars" aria-label="Last 7 days water intake">
              {hydration.history_7d.map((day) => {
                const hPct = Math.max(6, Math.round((day.total_ml / maxHist) * 100));
                return (
                  <div key={day.date} className="hyd-bar-col" title={`${day.date}: ${day.total_ml} ml`}>
                    <div className="hyd-bar-track">
                      <div className="hyd-bar-fill" style={{ height: `${hPct}%` }} />
                    </div>
                    <small>{day.date.slice(8)}</small>
                  </div>
                );
              })}
            </div>
          )}

          <p className="hyd-note">{hydration.guidance_note}</p>
        </section>

        {/* Prominent Relief & Wellness Section */}
        <section className="relief-hero-card" aria-label="Relief and Wellness">
          <div className="home-section-head">
            <h2 className="title-with-icon">
              <Sparkles size={20} /> Relief &amp; Wellness
            </h2>
            <button type="button" className="btn-link" onClick={() => onNavigate("assistant")}>
              All exercises <ArrowRight size={13} />
            </button>
          </div>
          <p className="relief-sub">
            Safe, gentle routines for everyday discomfort. Never use these to delay care for emergency warning signs.
          </p>

          <div className="relief-cards-grid">
            {RELIEF_CARDS.map((card) => (
              <button
                key={card.id}
                type="button"
                className={`relief-tile relief-${card.color}`}
                onClick={() => setActiveRelief(card)}
              >
                <Wind size={18} />
                <div>
                  <strong>{card.title}</strong>
                  <small>{card.subtitle} · {card.duration}</small>
                </div>
              </button>
            ))}
          </div>

          <div className="relief-safety-tip">
            <AlertTriangle size={14} />
            <span>
              Chest pressure, trouble breathing, stroke signs, or sudden severe pain? Call <strong>112 / 108</strong> immediately.
            </span>
          </div>
        </section>
      </div>

      {/* Compact KPI Row */}
      <div className="home-kpi-row">
        <button type="button" className="home-kpi-card" onClick={() => onNavigate("medicine")}>
          <div className="kpi-icon kpi-mint"><Pill size={18} /></div>
          <div>
            <strong>{medsCount}</strong>
            <span>Medicine Records</span>
          </div>
        </button>
        <button type="button" className="home-kpi-card" onClick={() => onNavigate("reports")}>
          <div className="kpi-icon kpi-teal"><ClipboardList size={18} /></div>
          <div>
            <strong>{records.length}</strong>
            <span>Medical Reports</span>
          </div>
        </button>
        <button type="button" className="home-kpi-card" onClick={() => onNavigate("appointments")}>
          <div className="kpi-icon kpi-blue"><Calendar size={18} /></div>
          <div>
            <strong>{appointmentsCount}</strong>
            <span>Appointments</span>
          </div>
        </button>
        <button type="button" className="home-kpi-card" onClick={() => onNavigate("history")}>
          <div className="kpi-icon kpi-amber"><Stethoscope size={18} /></div>
          <div>
            <strong>{assessmentsCount}</strong>
            <span>3D Assessments</span>
          </div>
        </button>
      </div>

      {/* Compact Quick Health Actions */}
      <div className="home-quick-strip">
        {[
          { id: "symptoms", label: "Symptom Check", icon: Stethoscope },
          { id: "reports", label: "Plain-Language Reports", icon: ClipboardList },
          { id: "medicine", label: "Simple Medicine Guide", icon: Pill },
          { id: "doctors", label: "Find Nearby Doctors", icon: UserCheck },
          { id: "home_visit", label: "Home Visit", icon: Home },
          { id: "assistant", label: "AI Health Chat", icon: MessageSquareHeart },
        ].map((q) => {
          const Icon = q.icon;
          return (
            <button key={q.id} type="button" className="quick-chip-card" onClick={() => onNavigate(q.id)}>
              <Icon size={16} />
              <span>{q.label}</span>
            </button>
          );
        })}
      </div>

      {/* Relief Step-by-Step Detail Modal */}
      {activeRelief && (
        <div className="relief-modal-backdrop" onClick={() => setActiveRelief(null)}>
          <div className="relief-modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="home-section-head">
              <div>
                <span className="eyebrow">GENTLE RELIEF GUIDE · {activeRelief.duration.toUpperCase()}</span>
                <h2 style={{ margin: "2px 0 0", fontSize: "20px" }}>{activeRelief.title}</h2>
              </div>
              <button type="button" className="hm-back-btn" onClick={() => setActiveRelief(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <p className="relief-modal-lead">{activeRelief.what}</p>
            <h4>How to do it</h4>
            <ol className="relief-steps">
              {activeRelief.how.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <div className="relief-warn-box">
              <strong>When to avoid:</strong> {activeRelief.avoid}
            </div>
            <div className="relief-doc-box">
              <AlertTriangle size={15} />
              <span><strong>When to consult a doctor / emergency:</strong> {activeRelief.doctor}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
