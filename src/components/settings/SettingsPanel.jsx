import { useState } from "react";
import { ShieldCheck, Trash2, Server, Info, CheckCircle2 } from "lucide-react";
import { clearBackendUserData, getApiBaseUrl } from "../../api";

export default function SettingsPanel({ backendStatus, onClearLocalRecords }) {
  const [clearing, setClearing] = useState(false);
  const [notice, setNotice] = useState("");

  async function handleClearEverything() {
    if (!window.confirm("Clear ALL saved local records, appointments, home-visit notes, emergency contacts, and saved symptom assessments?")) {
      return;
    }
    setClearing(true);
    setNotice("");
    try {
      onClearLocalRecords();
      await clearBackendUserData();
      setNotice("All local browser records and backend SQLite entries have been cleared.");
    } catch {
      setNotice("Local browser records cleared. Backend database could not be reached.");
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">PRIVACY, CONSENT &amp; SYSTEM STATUS</span>
        <h2>Settings &amp; Transparency</h2>
        <p>Inspect how Chingu.AI runs, which external services are enabled, and manage your saved data.</p>
      </div>

      <div className="assessment-grid">
        <div className="assess-card">
          <h3><Server size={16} /> Backend &amp; AI Status</h3>
          <ul>
            <li><strong>API target:</strong> {getApiBaseUrl()}</li>
            <li><strong>Status:</strong> {backendStatus?.online ? "Online (Connected)" : "Offline"}</li>
            <li><strong>AI Mode:</strong> {backendStatus?.ai_mode || "clinical_knowledge_base"}</li>
            <li><strong>Emergency Engine:</strong> {backendStatus?.emergency_screening || "deterministic_rules_v2"}</li>
            <li><strong>Doctor Discovery:</strong> {backendStatus?.provider_discovery || "OpenStreetMap Overpass (free)"}</li>
            <li><strong>Google Places Key:</strong> {backendStatus?.google_places_configured ? "Configured" : "Not set (using free OSM)"}</li>
          </ul>
        </div>

        <div className="assess-card">
          <h3><ShieldCheck size={16} /> Privacy &amp; Consent Guarantees</h3>
          <ul>
            <li>Location access is requested only when you tap a location button.</li>
            <li>Emergency contact details are shared only after your explicit consent.</li>
            <li>API keys live exclusively in backend environment variables (<code>backend/.env</code>).</li>
            <li>No fabricated doctors, ratings, fees, or fake appointment confirmations.</li>
            <li>Educational guidance only — not a certified medical device or diagnosis.</li>
          </ul>
        </div>
      </div>

      <div className="subcard-form" style={{ marginTop: "18px" }}>
        <h3><Trash2 size={16} /> Delete My Stored Data</h3>
        <p className="helper-note" style={{ marginTop: 0 }}>
          Removes saved medicines/reports from browser storage and clears appointments, home-visit notes, emergency contacts, consent logs, and saved assessments from the backend SQLite database.
        </p>
        <button type="button" className="btn-danger-outline" onClick={handleClearEverything} disabled={clearing}>
          <Trash2 size={15} /> {clearing ? "Clearing..." : "Clear All My Records & History"}
        </button>
        {notice && (
          <div className="inline-success" style={{ marginTop: "10px" }}>
            <CheckCircle2 size={15} /> {notice}
          </div>
        )}
      </div>

      <div className="medical-disclaimer-box" style={{ marginTop: "18px" }}>
        <Info size={16} />
        <p>
          <strong>Optional Keys (backend/.env):</strong> Set <code>GEMINI_API_KEY</code> to enable live Gemini AI enrichment, <code>GOOGLE_PLACES_API_KEY</code> for paid Places lookup, or <code>EMERGENCY_WEBHOOK_URL</code> for automated emergency webhook delivery.
        </p>
      </div>
    </div>
  );
}
