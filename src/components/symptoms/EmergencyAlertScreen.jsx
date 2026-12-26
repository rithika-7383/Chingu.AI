import { useState } from "react";
import { AlertTriangle, Phone, MapPin, Users, X, ShieldAlert } from "lucide-react";

export default function EmergencyAlertScreen({ alert, onClose, onOpenAloneHelp, onFindEmergencyHospitals }) {
  const [locationText, setLocationText] = useState("");
  const [locError, setLocError] = useState("");
  const [locLoading, setLocLoading] = useState(false);

  if (!alert || !alert.is_emergency) return null;

  function requestShareLocation() {
    setLocError("");
    if (!navigator.geolocation) {
      setLocError("Location is not supported in this browser.");
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(5);
        const lng = pos.coords.longitude.toFixed(5);
        setLocationText(`https://maps.google.com/?q=${lat},${lng}`);
        setLocLoading(false);
      },
      () => {
        setLocError("Location permission denied. You can read your address to emergency services directly.");
        setLocLoading(false);
      },
      { timeout: 8000 }
    );
  }

  const reasons = alert.reasons || [];
  const instructions = alert.immediate_instructions || [
    "Call 112 (National Emergency) or 108 (Ambulance) immediately.",
    "Do not drive yourself or wait for a routine doctor appointment or home visit.",
    "Sit or lie down safely while waiting for help.",
  ];

  const shareBody = encodeURIComponent(
    `POTENTIAL MEDICAL EMERGENCY: I detected warning signs (${reasons.join(", ") || "serious symptoms"}). ` +
      (locationText ? `My location: ${locationText}. ` : "") +
      "Please call me or arrange help immediately (India Emergency: 112 / 108)."
  );

  return (
    <div className="emergency-overlay" role="alertdialog" aria-modal="true" aria-labelledby="emergency-title">
      <div className="emergency-modal">
        <div className="emergency-header">
          <div className="emergency-icon-pulse">
            <AlertTriangle size={34} />
          </div>
          <div>
            <span className="emergency-badge">IMMEDIATE SAFETY ALERT</span>
            <h2 id="emergency-title">{alert.title || "POTENTIAL MEDICAL EMERGENCY"}</h2>
            <p>Do not wait for routine appointments, AI analysis, or home visits.</p>
          </div>
          {onClose && (
            <button type="button" className="emergency-close" onClick={onClose} aria-label="Dismiss alert">
              <X size={20} />
            </button>
          )}
        </div>

        {reasons.length > 0 && (
          <div className="emergency-reasons">
            <strong>Warning signs detected:</strong>
            <ul>
              {reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="emergency-actions-grid">
          <a href="tel:112" className="em-btn em-btn-call">
            <Phone size={20} /> Call 112 (Emergency)
          </a>
          <a href="tel:108" className="em-btn em-btn-ambulance">
            <Phone size={20} /> Call 108 (Ambulance)
          </a>
          <a href={`sms:?body=${shareBody}`} className="em-btn em-btn-contact">
            <Users size={20} /> Open SMS Help Alert
          </a>
          <button type="button" className="em-btn em-btn-loc" onClick={requestShareLocation} disabled={locLoading}>
            <MapPin size={20} /> {locLoading ? "Getting Location..." : "Share Location (Consent)"}
          </button>
        </div>

        {locationText && (
          <div className="emergency-loc-box">
            <strong>Your current map link (ready to read or copy):</strong>
            <a href={locationText} target="_blank" rel="noopener noreferrer">{locationText}</a>
          </div>
        )}
        {locError && <p className="emergency-loc-err">{locError}</p>}

        <div className="emergency-instructions">
          <h3>
            <ShieldAlert size={18} /> What to do right now
          </h3>
          <ol>
            {instructions.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>

        <div className="emergency-footer-actions">
          {onOpenAloneHelp && (
            <button type="button" className="em-btn-secondary" onClick={onOpenAloneHelp}>
              Open “I Am Alone and Need Help”
            </button>
          )}
          {onFindEmergencyHospitals && (
            <button type="button" className="em-btn-secondary" onClick={onFindEmergencyHospitals}>
              Find Nearest Emergency Hospitals
            </button>
          )}
        </div>

        <p className="emergency-disclaimer">
          Chingu.AI has <strong>NOT</strong> automatically contacted emergency services or your family. Use the call or SMS buttons above to reach help. This alert is for safety awareness, not a confirmed diagnosis.
        </p>
      </div>
    </div>
  );
}
