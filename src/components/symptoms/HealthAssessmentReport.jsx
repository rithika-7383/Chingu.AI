import { AlertTriangle, CheckCircle, ShieldAlert, Search, Home, RotateCcw, Info } from "lucide-react";

const URGENCY_META = {
  MONITOR: {
    className: "urg-monitor",
    icon: CheckCircle,
    label: "General Information / Monitor Symptoms",
  },
  CONSULTATION: {
    className: "urg-consult",
    icon: Info,
    label: "Medical Consultation Recommended",
  },
  URGENT_ASSESSMENT: {
    className: "urg-urgent",
    icon: AlertTriangle,
    label: "Urgent Medical Assessment Required",
  },
  EMERGENCY: {
    className: "urg-emergency",
    icon: ShieldAlert,
    label: "Potential Medical Emergency",
  },
};

export default function HealthAssessmentReport({
  report,
  onFindSpecialists,
  onOpenHomeVisits,
  onRestart,
  onEmergencyTrigger,
}) {
  if (!report) return null;

  const meta = URGENCY_META[report.urgency_level] || URGENCY_META.CONSULTATION;
  const UrgencyIcon = meta.icon;
  const isEmergency = report.urgency_level === "EMERGENCY";

  return (
    <div className="panel assessment-report">
      <div className={`urgency-banner ${meta.className}`}>
        <UrgencyIcon size={26} />
        <div>
          <span className="eyebrow" style={{ color: "inherit", opacity: 0.9 }}>
            URGENCY CLASSIFICATION
          </span>
          <h2>{report.urgency_label || meta.label}</h2>
          <p>{report.explanation}</p>
        </div>
      </div>

      {isEmergency && (
        <div className="inline-emergency-cta">
          <button
            type="button"
            className="em-btn em-btn-call"
            onClick={() => onEmergencyTrigger && onEmergencyTrigger(report.emergency_alert || { is_emergency: true, title: "POTENTIAL MEDICAL EMERGENCY", reasons: report.reported_symptoms })}
          >
            Open Emergency Alert Screen (Call 112 / 108)
          </button>
        </div>
      )}

      <div className="assessment-grid">
        <div className="assess-card">
          <h3>1. Selected Body Area</h3>
          <p className="assess-highlight">{report.selected_area}</p>
          <p className="assess-sub">
            Recommended specialist: <strong>{report.recommended_specialty}</strong>
          </p>
        </div>

        <div className="assess-card">
          <h3>2. Reported Symptoms</h3>
          <ul>
            {(report.reported_symptoms || []).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="assess-card">
          <h3>3. Possible Explanations</h3>
          <ul>
            {(report.possible_causes || []).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="assess-card">
          <h3>4. Common Associated Symptoms</h3>
          <ul>
            {(report.common_associated_symptoms || []).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="assess-card">
          <h3>5. Precautions</h3>
          <ul>
            {(report.precautions || []).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="assess-card">
          <h3>6. Safe General Self-Care</h3>
          <ul>
            {(report.safe_self_care || []).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="assess-card assess-card-wide">
          <h3>7. When to Consult a Doctor</h3>
          <ul>
            {(report.when_to_consult_doctor || []).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="assess-source-row">
        <span className="pill-info">
          Source: {report.ai_source?.startsWith("gemini") ? `Live AI (${report.ai_source})` : "Built-in Educational Clinical Knowledge Base"}
        </span>
      </div>

      <div className="assess-actions">
        {!isEmergency && (
          <>
            <button
              type="button"
              className="primary-button"
              onClick={() => onFindSpecialists(report.recommended_specialty)}
            >
              <Search size={16} /> Find Nearby {report.recommended_specialty}
            </button>
            <button
              type="button"
              className="btn-outline-mint"
              onClick={onOpenHomeVisits}
            >
              <Home size={16} /> Explore Home-Visit Services
            </button>
          </>
        )}
        <button type="button" className="btn-soft-grey" onClick={onRestart}>
          <RotateCcw size={15} /> Start Another Check
        </button>
      </div>

      <div className="medical-disclaimer-box">
        <Info size={16} />
        <p>{report.disclaimer}</p>
      </div>
    </div>
  );
}
