import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Mic,
  MicOff,
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Loader2,
} from "lucide-react";
import { BODY_REGIONS, REGION_LIST } from "../../data/anatomyCatalog";
import {
  RED_FLAG_OPTIONS,
  REGION_SYMPTOM_SUGGESTIONS,
  REGION_ASSOCIATED_SYMPTOMS,
  PAIN_TYPES,
  DURATION_OPTIONS,
  clientScreenEmergency,
} from "../../data/symptomQuestionnaires";
import { analyzeOrganSymptoms, screenEmergency } from "../../api";
import HealthAssessmentReport from "./HealthAssessmentReport";

const TOTAL_STEPS = 6;

export default function SymptomQuestionnaire({
  initialRegion,
  initialOrgan,
  onEmergencyTrigger,
  onFindSpecialists,
  onOpenHomeVisits,
  onAssessmentSaved,
}) {
  const [regionId, setRegionId] = useState(initialRegion?.id || "chest");
  const [organId, setOrganId] = useState(initialOrgan?.id || "");
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState(null);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);

  const [form, setForm] = useState({
    red_flags: [],
    primary_problem: "",
    pain_type: "Dull ache",
    onset: "",
    duration: "1–2 days",
    severity: 4,
    pattern: "occasional",
    is_worsening: false,
    radiation: "",
    associated_symptoms: [],
    relieving_factors: "",
    experienced_before: "First time",
    medications_taken: "",
    medical_history: "",
    age: "30",
    save_to_history: true,
  });

  const region = BODY_REGIONS[regionId] || BODY_REGIONS.chest;
  const organ = region.organs.find((o) => o.id === organId) || null;
  const suggestions = REGION_SYMPTOM_SUGGESTIONS[regionId] || REGION_SYMPTOM_SUGGESTIONS.default;
  const associatedOptions = REGION_ASSOCIATED_SYMPTOMS[regionId] || REGION_ASSOCIATED_SYMPTOMS.default;

  function triggerImmediateCheck(nextForm = form) {
    const localAlert = clientScreenEmergency({
      text: [nextForm.primary_problem, nextForm.radiation, nextForm.pain_type].join(" "),
      redFlags: nextForm.red_flags,
      associated: nextForm.associated_symptoms,
      severity: nextForm.severity,
      regionId,
    });
    if (localAlert.is_emergency) {
      onEmergencyTrigger(localAlert);
      // Fire backend confirmation in background (non-blocking)
      screenEmergency({
        text: [nextForm.primary_problem, nextForm.radiation].join(" "),
        red_flags: nextForm.red_flags,
        associated_symptoms: nextForm.associated_symptoms,
        severity: Number(nextForm.severity),
        region_id: regionId,
      })
        .then((res) => {
          if (res?.is_emergency) onEmergencyTrigger(res);
        })
        .catch(() => {});
      return true;
    }
    return false;
  }

  function toggleArrayItem(field, value) {
    setForm((prev) => {
      const exists = prev[field].includes(value);
      const next = {
        ...prev,
        [field]: exists ? prev[field].filter((x) => x !== value) : [...prev[field], value],
      };
      if (field === "red_flags" || field === "associated_symptoms") {
        triggerImmediateCheck(next);
      }
      return next;
    });
  }

  function startVoiceInput() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError("Voice input is not supported in this browser. Please type or select an option.");
      return;
    }
    setError("");
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setForm((prev) => {
          const next = {
            ...prev,
            primary_problem: prev.primary_problem ? `${prev.primary_problem} ${transcript}` : transcript,
          };
          triggerImmediateCheck(next);
          return next;
        });
      }
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  function handleNext() {
    setError("");
    if (triggerImmediateCheck()) return;
    if (step === 1 && !form.primary_problem.trim()) {
      setError("Please describe or select what you are experiencing.");
      return;
    }
    setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1));
  }

  async function handleSubmit() {
    setError("");
    if (triggerImmediateCheck()) return;
    setLoading(true);
    try {
      const payload = {
        region_id: regionId,
        organ_id: organId,
        primary_problem: form.primary_problem.trim() || "General discomfort",
        pain_type: form.pain_type,
        onset: form.onset,
        duration: form.duration,
        severity: Number(form.severity),
        pattern: form.pattern,
        is_worsening: form.is_worsening,
        radiation: form.radiation,
        associated_symptoms: form.associated_symptoms,
        red_flags: form.red_flags,
        relieving_factors: form.relieving_factors,
        experienced_before: form.experienced_before,
        medications_taken: form.medications_taken,
        medical_history: form.medical_history,
        age: form.age ? Number(form.age) : null,
        save_to_history: form.save_to_history,
      };
      const result = await analyzeOrganSymptoms(payload);
      if (result.emergency_alert?.is_emergency) {
        onEmergencyTrigger(result.emergency_alert);
      }
      setReport(result);
      if (onAssessmentSaved) onAssessmentSaved(result);
    } catch (err) {
      setError(err.message || "Could not reach the backend assessment service.");
    } finally {
      setLoading(false);
    }
  }

  if (report) {
    return (
      <HealthAssessmentReport
        report={report}
        onFindSpecialists={onFindSpecialists}
        onOpenHomeVisits={onOpenHomeVisits}
        onRestart={() => {
          setReport(null);
          setStep(0);
        }}
        onEmergencyTrigger={onEmergencyTrigger}
      />
    );
  }

  const progress = Math.round(((step + 1) / TOTAL_STEPS) * 100);

  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">GUIDED AI SYMPTOM ASSESSMENT</span>
        <h2>
          {organ ? `${organ.name} (${region.name})` : region.name} Symptom Questionnaire
        </h2>
        <p>
          Answer simple questions one step at a time. Emergency warning signs trigger an immediate safety alert — you never have to finish the questionnaire in an emergency.
        </p>
      </div>

      {/* Selected Area Bar */}
      <div className="q-area-bar">
        <div className="q-select-group">
          <label htmlFor="q-region">Body Region</label>
          <select
            id="q-region"
            value={regionId}
            onChange={(e) => {
              setRegionId(e.target.value);
              setOrganId("");
            }}
          >
            {REGION_LIST.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <div className="q-select-group">
          <label htmlFor="q-organ">Organ / Structure (Optional)</label>
          <select id="q-organ" value={organId} onChange={(e) => setOrganId(e.target.value)}>
            <option value="">General {region.name}</option>
            {region.organs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </div>
        <div className="q-select-group" style={{ maxWidth: "110px" }}>
          <label htmlFor="q-age">Age</label>
          <input
            id="q-age"
            type="number"
            min="1"
            max="120"
            value={form.age}
            onChange={(e) => setForm({ ...form, age: e.target.value })}
          />
        </div>
      </div>

      {/* Stepper Progress */}
      <div className="q-progress-wrap">
        <div className="q-progress-track">
          <div className="q-progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <span>
          Step {step + 1} of {TOTAL_STEPS}
        </span>
      </div>

      {/* Step Cards */}
      <div className="q-card">
        {step === 0 && (
          <div>
            <div className="q-safety-banner">
              <AlertTriangle size={18} />
              <strong>First, quick safety check:</strong> Are you having any of these right now?
            </div>
            <div className="q-checkbox-grid">
              {RED_FLAG_OPTIONS.map((flag) => (
                <label key={flag.id} className="q-check-card">
                  <input
                    type="checkbox"
                    checked={form.red_flags.includes(flag.id)}
                    onChange={() => toggleArrayItem("red_flags", flag.id)}
                  />
                  <span>{flag.label}</span>
                </label>
              ))}
            </div>
            <p className="q-helper">
              If <strong>none</strong> of these apply, click Next to continue safely.
            </p>
          </div>
        )}

        {step === 1 && (
          <div>
            <h3>What problem are you experiencing in your {organ ? organ.name : region.name}?</h3>
            <div className="q-chips">
              {suggestions.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  className={`suggestion ${form.primary_problem === sug ? "active" : ""}`}
                  onClick={() => {
                    const next = { ...form, primary_problem: sug };
                    setForm(next);
                    triggerImmediateCheck(next);
                  }}
                >
                  {sug}
                </button>
              ))}
            </div>
            <div className="q-textarea-row">
              <textarea
                rows={3}
                value={form.primary_problem}
                onChange={(e) => setForm({ ...form, primary_problem: e.target.value })}
                onBlur={() => triggerImmediateCheck()}
                placeholder="Describe in your own words what feels wrong..."
              />
              <button
                type="button"
                className={`voice-btn ${listening ? "listening" : ""}`}
                onClick={startVoiceInput}
                title="Voice input (where supported by browser)"
              >
                {listening ? <MicOff size={18} /> : <Mic size={18} />}
                <span>{listening ? "Stop" : "Speak"}</span>
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h3>What kind of pain or sensation, and how severe is it?</h3>
            <div className="q-chips">
              {PAIN_TYPES.map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`suggestion ${form.pain_type === p ? "active" : ""}`}
                  onClick={() => setForm({ ...form, pain_type: p })}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="q-severity-box">
              <div className="q-sev-header">
                <label htmlFor="severity-range">Severity scale (1 = mild, 10 = worst imaginable)</label>
                <span className={`sev-pill ${form.severity >= 8 ? "high" : form.severity >= 5 ? "mid" : "low"}`}>
                  {form.severity} / 10
                </span>
              </div>
              <input
                id="severity-range"
                type="range"
                min="1"
                max="10"
                value={form.severity}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  const next = { ...form, severity: val };
                  setForm(next);
                  if (val >= 8) triggerImmediateCheck(next);
                }}
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <h3>When did it start, and how does it behave?</h3>
            <div className="q-chips">
              {DURATION_OPTIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`suggestion ${form.duration === d ? "active" : ""}`}
                  onClick={() => setForm({ ...form, duration: d })}
                >
                  {d}
                </button>
              ))}
            </div>
            <div className="q-two-col">
              <div>
                <label htmlFor="q-pattern">Is it constant or occasional?</label>
                <select
                  id="q-pattern"
                  value={form.pattern}
                  onChange={(e) => setForm({ ...form, pattern: e.target.value })}
                >
                  <option value="occasional">Occasional / comes and goes</option>
                  <option value="constant">Constant / continuous</option>
                  <option value="activity_triggered">Only during movement / meals</option>
                </select>
              </div>
              <div>
                <label htmlFor="q-radiation">Does it spread to another body part?</label>
                <input
                  id="q-radiation"
                  value={form.radiation}
                  onChange={(e) => setForm({ ...form, radiation: e.target.value })}
                  onBlur={() => triggerImmediateCheck()}
                  placeholder="e.g. No, or spreads to left shoulder/back"
                />
              </div>
            </div>
            <label className="q-inline-check">
              <input
                type="checkbox"
                checked={form.is_worsening}
                onChange={(e) => setForm({ ...form, is_worsening: e.target.checked })}
              />
              The pain or discomfort is getting worse over time
            </label>
          </div>
        )}

        {step === 4 && (
          <div>
            <h3>Are you experiencing any other symptoms?</h3>
            <div className="q-checkbox-grid">
              {associatedOptions.map((sym) => (
                <label key={sym} className="q-check-card">
                  <input
                    type="checkbox"
                    checked={form.associated_symptoms.includes(sym)}
                    onChange={() => toggleArrayItem("associated_symptoms", sym)}
                  />
                  <span>{sym}</span>
                </label>
              ))}
            </div>
            <div className="q-two-col" style={{ marginTop: "14px" }}>
              <div>
                <label htmlFor="q-relieve">Does anything make it better or worse?</label>
                <input
                  id="q-relieve"
                  value={form.relieving_factors}
                  onChange={(e) => setForm({ ...form, relieving_factors: e.target.value })}
                  placeholder="e.g. Better with rest, worse after eating"
                />
              </div>
              <div>
                <label htmlFor="q-before">Have you experienced this before?</label>
                <select
                  id="q-before"
                  value={form.experienced_before}
                  onChange={(e) => setForm({ ...form, experienced_before: e.target.value })}
                >
                  <option value="First time">First time</option>
                  <option value="Yes, occasionally">Yes, occasionally</option>
                  <option value="Yes, diagnosed previously">Yes, diagnosed before</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div>
            <h3>Medicines, medical history &amp; review</h3>
            <div className="q-two-col">
              <div>
                <label htmlFor="q-meds">Have you taken any medication for this?</label>
                <input
                  id="q-meds"
                  value={form.medications_taken}
                  onChange={(e) => setForm({ ...form, medications_taken: e.target.value })}
                  placeholder="e.g. None, or doctor-prescribed tablet"
                />
              </div>
              <div>
                <label htmlFor="q-history">Relevant medical history (optional)</label>
                <input
                  id="q-history"
                  value={form.medical_history}
                  onChange={(e) => setForm({ ...form, medical_history: e.target.value })}
                  placeholder="e.g. Diabetes, high BP, asthma, pregnancy"
                />
              </div>
            </div>

            <div className="q-review-summary">
              <div className="q-review-head">
                <strong>Quick review before generating guidance</strong>
                <button type="button" className="btn-link" onClick={() => setStep(1)}>
                  <Edit3 size={14} /> Edit answers
                </button>
              </div>
              <ul>
                <li><strong>Area:</strong> {organ ? `${organ.name} (${region.name})` : region.name}</li>
                <li><strong>Symptom:</strong> {form.primary_problem || "Not specified"}</li>
                <li><strong>Pain / Severity:</strong> {form.pain_type} · {form.severity}/10</li>
                <li><strong>Duration / Pattern:</strong> {form.duration} · {form.pattern}{form.is_worsening ? " (worsening)" : ""}</li>
                {form.associated_symptoms.length > 0 && (
                  <li><strong>Other symptoms:</strong> {form.associated_symptoms.join(", ")}</li>
                )}
              </ul>
            </div>

            <label className="q-inline-check">
              <input
                type="checkbox"
                checked={form.save_to_history}
                onChange={(e) => setForm({ ...form, save_to_history: e.target.checked })}
              />
              Save this educational assessment summary to my Health History (stored locally on this computer).
            </label>
          </div>
        )}
      </div>

      {error && <div className="inline-error">{error}</div>}

      <div className="q-nav-row">
        <button
          type="button"
          className="btn-outline-mint"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0 || loading}
        >
          <ArrowLeft size={16} /> Back
        </button>

        {step < TOTAL_STEPS - 1 ? (
          <button type="button" className="primary-button" onClick={handleNext}>
            Next Step <ArrowRight size={16} />
          </button>
        ) : (
          <button type="button" className="primary-button" onClick={handleSubmit} disabled={loading}>
            {loading ? <Loader2 size={16} className="spin" /> : <CheckCircle2 size={16} />}
            {loading ? "Generating Assessment..." : "Generate Health Assessment"}
          </button>
        )}
      </div>
    </div>
  );
}
