import { useEffect, useState } from "react";
import { History, FileText, Stethoscope, RefreshCw } from "lucide-react";
import { fetchAssessmentHistory } from "../../api";

export default function HealthHistoryPanel({ records = [], onOpenTab }) {
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const data = await fetchAssessmentHistory();
      setAssessments(data.assessments || []);
    } catch {
      setAssessments([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">PERSONAL TIMELINE &amp; SAVED SUMMARIES</span>
        <h2>Health History</h2>
        <p>
          Review your saved 3D symptom assessments (stored locally in SQLite) alongside your submitted prescriptions and lab reports.
        </p>
      </div>

      <div className="provider-btn-row" style={{ marginBottom: "16px" }}>
        <button type="button" className="btn-outline-mint" onClick={load}>
          <RefreshCw size={15} /> Refresh History
        </button>
        <button type="button" className="btn-soft-grey" onClick={() => onOpenTab("anatomy")}>
          New 3D Symptom Check
        </button>
      </div>

      <div className="history-section">
        <h3><Stethoscope size={18} /> Saved 3D Symptom Assessments ({assessments.length})</h3>
        {loading ? (
          <p className="helper-note">Loading assessments...</p>
        ) : assessments.length === 0 ? (
          <div className="empty-state-box">
            <History size={24} />
            <p>No saved symptom assessments yet. Complete a guided check from <strong>Explore 3D Body</strong> or <strong>Symptom Checker</strong>.</p>
          </div>
        ) : (
          <div className="list-cards-stack">
            {assessments.map((a) => (
              <div key={a.id} className="tracker-card">
                <div className="tracker-card-main">
                  <div className="tracker-badges">
                    <span className={`appt-status-badge ${a.urgency_level === "EMERGENCY" ? "status-danger" : a.urgency_level === "URGENT_ASSESSMENT" ? "status-opened" : "status-confirmed"}`}>
                      {a.urgency_level}
                    </span>
                    <span className="pill-info">{new Date(a.created_at).toLocaleString()}</span>
                  </div>
                  <h3>{a.organ_name || a.region_id}</h3>
                  <p>Recommended specialty: <strong>{a.recommended_specialty}</strong></p>
                  {a.summary?.explanation && <p className="tracker-notes">{a.summary.explanation}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="history-section" style={{ marginTop: "24px" }}>
        <h3><FileText size={18} /> Submitted Reports &amp; Medicines ({records.length})</h3>
        {records.length === 0 ? (
          <div className="empty-state-box">
            <p>No lab reports or prescriptions saved yet. Open <strong>Health Reports</strong> or <strong>Medicine Organizer</strong> to add one.</p>
          </div>
        ) : (
          <div className="list-cards-stack">
            {records.map((rec) => (
              <div key={rec.id} className="tracker-card">
                <div className="tracker-card-main">
                  <span className="pill-info">{rec.date || "Recent"}</span>
                  <h3>{rec.title || "Submitted Health Record"}</h3>
                  <p>{rec.summary || `${rec.extractedMeds?.length || 0} medicines · ${rec.extractedTests?.length || 0} tests`}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
