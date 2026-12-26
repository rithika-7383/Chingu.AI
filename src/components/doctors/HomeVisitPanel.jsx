import { useEffect, useState } from "react";
import { Home, ExternalLink, AlertTriangle, Search, CheckCircle2, Info } from "lucide-react";
import { fetchHomeVisitProviders, createHomeVisit, listHomeVisits } from "../../api";

export default function HomeVisitPanel({ onEmergencyTrigger }) {
  const [city, setCity] = useState("Hyderabad");
  const [serviceType, setServiceType] = useState("all");
  const [directory, setDirectory] = useState(null);
  const [savedRequests, setSavedRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [form, setForm] = useState({
    provider_name: "",
    service_type: "doctor_home_visit",
    address: "",
    preferred_window: "Today / Tomorrow",
    symptoms_summary: "",
    emergency_confirmed_absent: false,
  });

  async function searchDirectories(loc = city, svc = serviceType) {
    setLoading(true);
    setError("");
    try {
      const data = await fetchHomeVisitProviders({ location: loc, service_type: svc });
      setDirectory(data);
    } catch (err) {
      setError(err.message || "Could not load home-visit directories.");
    } finally {
      setLoading(false);
    }
  }

  async function loadSaved() {
    try {
      const data = await listHomeVisits();
      setSavedRequests(data.home_visits || []);
    } catch {
      // non-fatal
    }
  }

  useEffect(() => {
    searchDirectories();
    loadSaved();
  }, []);

  async function handleLogRequest(e) {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    if (!form.emergency_confirmed_absent) {
      setError("Please confirm there are no emergency warning signs first. For emergencies, call 112 or 108.");
      return;
    }
    try {
      const res = await createHomeVisit({
        ...form,
        city,
        provider_source: "external_directory",
      });
      setSuccessMsg(res.note);
      setForm({
        provider_name: "",
        service_type: "doctor_home_visit",
        address: "",
        preferred_window: "Today / Tomorrow",
        symptoms_summary: "",
        emergency_confirmed_absent: false,
      });
      await loadSaved();
    } catch (err) {
      setError(err.message || "Could not save home-visit entry.");
    }
  }

  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">HOME HEALTHCARE &amp; SAMPLE COLLECTION</span>
        <h2>Request a Doctor at Home</h2>
        <p>
          For users who cannot easily travel to a clinic. Confirm your city to explore official home-care, home nursing, and home lab-sample collection platforms.
        </p>
      </div>

      <div className="emergency-inline-strip">
        <AlertTriangle size={18} />
        <div>
          <strong>Not for emergencies!</strong> For chest pain, breathing trouble, stroke signs, severe bleeding, or unconsciousness, call <strong>112 / 108</strong> immediately.
        </div>
        <button
          type="button"
          className="em-btn-mini"
          onClick={() =>
            onEmergencyTrigger &&
            onEmergencyTrigger({
              is_emergency: true,
              title: "EMERGENCY ASSISTANCE (112 / 108)",
              reasons: ["User selected emergency help from Home Visit page"],
            })
          }
        >
          Emergency Alert
        </button>
      </div>

      <div className="provider-search-box">
        <div className="provider-search-row">
          <div className="q-select-group" style={{ flex: 1.4 }}>
            <label htmlFor="hv-city">City / Locality</label>
            <input
              id="hv-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Hyderabad, Mumbai, Bengaluru"
            />
          </div>
          <div className="q-select-group" style={{ flex: 1 }}>
            <label htmlFor="hv-svc">Service Needed</label>
            <select
              id="hv-svc"
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value)}
            >
              <option value="all">All Home Services</option>
              <option value="doctor_home_visit">Doctor Home Visit</option>
              <option value="home_nursing">Home Nursing</option>
              <option value="sample_collection">Home Lab Sample Collection</option>
              <option value="online_consultation">Online Video Consultation</option>
            </select>
          </div>
        </div>
        <div className="provider-btn-row">
          <button
            type="button"
            className="primary-button"
            onClick={() => searchDirectories(city, serviceType)}
            disabled={loading}
          >
            <Search size={16} /> Find Home-Visit Platforms
          </button>
        </div>
      </div>

      {directory && (
        <div className="provider-results-wrap">
          <div className="status-info-bar">
            <Info size={16} />
            <span>{directory.message}</span>
          </div>

          <div className="provider-cards-grid">
            {(directory.providers || []).map((p) => (
              <article key={p.id} className="provider-card">
                <div className="provider-card-top">
                  <div>
                    <span className="facility-badge clinic">
                      <Home size={12} /> OFFICIAL DIRECTORY
                    </span>
                    <h3>{p.name}</h3>
                  </div>
                </div>
                <p className="provider-addr">{p.coverage_note}</p>
                <div className="organ-mini-tags" style={{ marginBottom: "10px" }}>
                  {(p.service_types || []).map((t) => (
                    <span key={t}>{t.replace(/_/g, " ")}</span>
                  ))}
                </div>
                <p className="provider-data-note">{p.disclaimer}</p>
                <div className="provider-card-actions">
                  <a
                    href={p.official_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="primary-button btn-sm"
                  >
                    <ExternalLink size={14} /> Open Official Website
                  </a>
                  <button
                    type="button"
                    className="btn-outline-mint btn-sm"
                    onClick={() => setForm((prev) => ({ ...prev, provider_name: p.name }))}
                  >
                    Track in My Log
                  </button>
                </div>
              </article>
            ))}
          </div>

          {directory.search_links?.length > 0 && (
            <div className="ext-link-grid" style={{ marginTop: "14px" }}>
              {directory.search_links.map((s) => (
                <a key={s.label} href={s.url} target="_blank" rel="noopener noreferrer" className="ext-link-card">
                  <strong>{s.label}</strong>
                  <ExternalLink size={15} />
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      <form className="subcard-form" onSubmit={handleLogRequest} style={{ marginTop: "22px" }}>
        <h3>Track Your Home-Visit Request (Personal Note Only)</h3>
        <p className="helper-note" style={{ marginTop: 0 }}>
          This does <strong>not</strong> dispatch a doctor automatically. Complete booking on the provider&apos;s official site above.
        </p>
        <div className="q-two-col">
          <div>
            <label htmlFor="hvf-prov">Provider Name *</label>
            <input
              id="hvf-prov"
              required
              value={form.provider_name}
              onChange={(e) => setForm({ ...form, provider_name: e.target.value })}
              placeholder="e.g. Portea Medical / Local Clinic"
            />
          </div>
          <div>
            <label htmlFor="hvf-win">Preferred Window</label>
            <input
              id="hvf-win"
              value={form.preferred_window}
              onChange={(e) => setForm({ ...form, preferred_window: e.target.value })}
            />
          </div>
        </div>
        <label htmlFor="hvf-addr" style={{ marginTop: "10px", display: "block" }}>Home Address *</label>
        <input
          id="hvf-addr"
          required
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
          placeholder="House/flat number, street, landmark, PIN code"
        />
        <label className="q-inline-check">
          <input
            type="checkbox"
            checked={form.emergency_confirmed_absent}
            onChange={(e) => setForm({ ...form, emergency_confirmed_absent: e.target.checked })}
          />
          I confirm I am NOT experiencing chest pain, breathing trouble, stroke signs, severe bleeding, or unconsciousness.
        </label>
        {error && <div className="inline-error">{error}</div>}
        {successMsg && (
          <div className="inline-success">
            <CheckCircle2 size={15} /> {successMsg}
          </div>
        )}
        <button type="submit" className="primary-button" style={{ marginTop: "10px" }}>
          Save Personal Tracker Entry
        </button>
      </form>

      {savedRequests.length > 0 && (
        <div className="list-cards-stack" style={{ marginTop: "18px" }}>
          <span className="sidebar-label">YOUR SAVED HOME-VISIT NOTES</span>
          {savedRequests.map((req) => (
            <div key={req.id} className="tracker-card">
              <div className="tracker-card-main">
                <span className="appt-status-badge status-opened">External Booking Needed</span>
                <h3>{req.provider_name}</h3>
                <p>{req.service_type.replace(/_/g, " ")} · {req.preferred_window}</p>
                <small>{req.address}</small>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
