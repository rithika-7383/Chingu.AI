import { useEffect, useState } from "react";
import {
  Phone,
  AlertTriangle,
  MapPin,
  Users,
  Trash2,
  Plus,
  Share2,
  Copy,
  Check,
  Hospital,
} from "lucide-react";
import {
  listEmergencyContacts,
  addEmergencyContact,
  deleteEmergencyContact,
  notifyEmergencyContact,
} from "../../api";

export default function EmergencyAssistancePanel({
  user,
  latestSymptomSummary = "",
  onFindEmergencyHospitals,
}) {
  const [contacts, setContacts] = useState([]);
  const [selectedContactId, setSelectedContactId] = useState("");
  const [isEmergencyNow, setIsEmergencyNow] = useState(null);
  const [includeLocation, setIncludeLocation] = useState(false);
  const [includeSymptoms, setIncludeSymptoms] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [coords, setCoords] = useState(null);
  const [locStatus, setLocStatus] = useState("");
  const [prepared, setPrepared] = useState(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const [newContact, setNewContact] = useState({
    name: "",
    relationship: "Family",
    phone: "",
    is_primary: true,
    consent_to_share_location: true,
    consent_to_share_symptoms: false,
  });

  async function loadContacts() {
    try {
      const data = await listEmergencyContacts();
      const list = data.contacts || [];
      setContacts(list);
      if (list.length > 0 && !selectedContactId) {
        setSelectedContactId(list[0].id);
      }
    } catch {
      // ignore initial offline error until action
    }
  }

  useEffect(() => {
    loadContacts();
  }, []);

  async function handleAddContact(e) {
    e.preventDefault();
    setError("");
    try {
      const res = await addEmergencyContact(newContact);
      await loadContacts();
      if (res.contact?.id) setSelectedContactId(res.contact.id);
      setNewContact({
        name: "",
        relationship: "Family",
        phone: "",
        is_primary: false,
        consent_to_share_location: true,
        consent_to_share_symptoms: false,
      });
    } catch (err) {
      setError(err.message || "Could not save emergency contact.");
    }
  }

  async function handleDeleteContact(id) {
    try {
      await deleteEmergencyContact(id);
      const next = contacts.filter((c) => c.id !== id);
      setContacts(next);
      if (selectedContactId === id) setSelectedContactId(next[0]?.id || "");
    } catch (err) {
      setError(err.message || "Could not delete contact.");
    }
  }

  function handleGetLocation() {
    setLocStatus("");
    if (!navigator.geolocation) {
      setLocStatus("Location is not supported by this browser.");
      return;
    }
    setLocStatus("Requesting your permission for GPS location...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setIncludeLocation(true);
        setLocStatus(`Location ready: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`);
      },
      () => {
        setLocStatus("Location permission denied. You can still call or send an SMS without GPS.");
      },
      { timeout: 8000 }
    );
  }

  async function handlePrepareHelpMessage() {
    setError("");
    setPrepared(null);
    if (!selectedContactId) {
      setError("Please add and select a trusted emergency contact first.");
      return;
    }
    if (!consentChecked) {
      setError("Please check the consent box confirming you want to share this message.");
      return;
    }
    try {
      const res = await notifyEmergencyContact({
        contact_id: selectedContactId,
        include_location: includeLocation && Boolean(coords),
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        include_symptoms: includeSymptoms,
        symptoms_summary: latestSymptomSummary,
        user_consent_granted: true,
        user_name: user?.name || "",
      });
      setPrepared(res);
    } catch (err) {
      setError(err.message || "Could not prepare help message.");
    }
  }

  async function handleShareOrCopy() {
    if (!prepared?.prepared_message) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Urgent Help Needed", text: prepared.prepared_message });
        return;
      } catch {
        // fall through to copy
      }
    }
    await navigator.clipboard.writeText(prepared.prepared_message);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="panel emergency-page">
      <div className="panel-heading">
        <span className="eyebrow" style={{ color: "#b91c1c" }}>EMERGENCY &amp; SOLO-USER SUPPORT</span>
        <h2>I Am Alone and Need Help</h2>
        <p>
          Simple, large buttons designed for quick use if you feel unwell, unsafe, or live alone. We never share your location or health details without your permission.
        </p>
      </div>

      {/* Step 1: Immediate Triage Question */}
      <div className="alone-triage-card">
        <h3>Are you experiencing a medical emergency right now?</h3>
        <div className="alone-triage-btns">
          <button
            type="button"
            className={`em-big-choice danger ${isEmergencyNow === true ? "selected" : ""}`}
            onClick={() => setIsEmergencyNow(true)}
          >
            <AlertTriangle size={22} /> YES — I need urgent help
          </button>
          <button
            type="button"
            className={`em-big-choice calm ${isEmergencyNow === false ? "selected" : ""}`}
            onClick={() => setIsEmergencyNow(false)}
          >
            <Users size={22} /> I need to reach a trusted person
          </button>
        </div>
      </div>

      {/* Always Visible Big Emergency Call Buttons */}
      <div className="alone-call-grid">
        <a href="tel:112" className="em-btn em-btn-call em-huge">
          <Phone size={24} />
          <div>
            <strong>Call 112</strong>
            <small>India National Emergency</small>
          </div>
        </a>
        <a href="tel:108" className="em-btn em-btn-ambulance em-huge">
          <Phone size={24} />
          <div>
            <strong>Call 108</strong>
            <small>Ambulance Services</small>
          </div>
        </a>
        <button
          type="button"
          className="em-btn em-btn-loc em-huge"
          onClick={onFindEmergencyHospitals}
        >
          <Hospital size={24} />
          <div>
            <strong>Nearest Hospitals</strong>
            <small>Open Emergency Discovery</small>
          </div>
        </button>
      </div>

      {isEmergencyNow === true && (
        <div className="emergency-reasons" style={{ marginBottom: "20px" }}>
          <strong>Simple steps while waiting for help:</strong>
          <ol>
            <li>Call <strong>112</strong> or <strong>108</strong> right now using the buttons above.</li>
            <li>Sit or lie down somewhere safe so you do not fall.</li>
            <li>If safe and close by, unlock your main door so responders or neighbors can enter.</li>
            <li>Keep your phone within reach and speak clearly to the operator.</li>
          </ol>
        </div>
      )}

      {/* Trusted Emergency Contacts */}
      <div className="subcard-form">
        <h3><Users size={18} /> Trusted Emergency Contacts</h3>
        {contacts.length > 0 ? (
          <div className="contacts-list">
            {contacts.map((c) => (
              <div
                key={c.id}
                className={`contact-row ${selectedContactId === c.id ? "selected" : ""}`}
                onClick={() => setSelectedContactId(c.id)}
              >
                <input
                  type="radio"
                  name="selectedContact"
                  checked={selectedContactId === c.id}
                  onChange={() => setSelectedContactId(c.id)}
                />
                <div className="contact-info">
                  <strong>
                    {c.name} {c.is_primary ? <span className="pill-mint">Primary</span> : null}
                  </strong>
                  <small>{c.relationship} · {c.phone}</small>
                </div>
                <a
                  href={`tel:${c.phone}`}
                  className="btn-outline-mint btn-sm"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Phone size={13} /> Call
                </a>
                <button
                  type="button"
                  className="btn-danger-outline btn-sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteContact(c.id);
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="helper-note">No trusted contact registered yet. Add one below (stored locally in SQLite).</p>
        )}

        <form onSubmit={handleAddContact} className="add-contact-inline">
          <input
            required
            placeholder="Contact name"
            value={newContact.name}
            onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
          />
          <input
            placeholder="Relationship (e.g. Son, Friend)"
            value={newContact.relationship}
            onChange={(e) => setNewContact({ ...newContact, relationship: e.target.value })}
          />
          <input
            required
            type="tel"
            placeholder="Phone number"
            value={newContact.phone}
            onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
          />
          <button type="submit" className="btn-outline-mint">
            <Plus size={15} /> Add Contact
          </button>
        </form>
      </div>

      {/* Consent-Gated Help Message Builder */}
      <div className="subcard-form" style={{ marginTop: "18px" }}>
        <h3>Prepare a Help Message (Explicit Permission Required)</h3>
        <div className="provider-btn-row" style={{ marginBottom: "10px" }}>
          <button type="button" className="btn-outline-mint" onClick={handleGetLocation}>
            <MapPin size={15} /> Attach My Location (Ask Permission)
          </button>
          {locStatus && <span className="helper-note" style={{ margin: 0 }}>{locStatus}</span>}
        </div>

        <label className="q-inline-check">
          <input
            type="checkbox"
            checked={includeLocation}
            onChange={(e) => setIncludeLocation(e.target.checked)}
            disabled={!coords}
          />
          Include my GPS location link {coords ? "(ready)" : "(tap button above first)"}
        </label>
        <label className="q-inline-check">
          <input
            type="checkbox"
            checked={includeSymptoms}
            onChange={(e) => setIncludeSymptoms(e.target.checked)}
            disabled={!latestSymptomSummary}
          />
          Include my latest symptom summary {latestSymptomSummary ? "" : "(none recorded in this session)"}
        </label>
        <label className="q-inline-check">
          <input
            type="checkbox"
            checked={consentChecked}
            onChange={(e) => setConsentChecked(e.target.checked)}
          />
          <strong>I give permission</strong> to prepare this help message with the selected details.
        </label>

        {error && <div className="inline-error">{error}</div>}

        <button
          type="button"
          className="primary-button"
          style={{ marginTop: "10px" }}
          onClick={handlePrepareHelpMessage}
        >
          Prepare Help Message
        </button>

        {prepared && (
          <div className="prepared-msg-box">
            <p className="prepared-status">
              <strong>{prepared.delivered ? "Delivered via Webhook" : "Action Needed — Message Not Sent Automatically"}:</strong>{" "}
              {prepared.status_message}
            </p>
            <textarea readOnly rows={3} value={prepared.prepared_message} />
            <div className="provider-btn-row">
              <a
                href={`sms:${encodeURIComponent(prepared.contact.phone)}?body=${encodeURIComponent(prepared.prepared_message)}`}
                className="primary-button btn-sm"
              >
                <Phone size={14} /> Open SMS App
              </a>
              <button type="button" className="btn-outline-mint btn-sm" onClick={handleShareOrCopy}>
                {copied ? <Check size={14} /> : <Share2 size={14} />}
                {copied ? "Copied!" : "Share / Copy Message"}
              </button>
              <button
                type="button"
                className="btn-soft-grey btn-sm"
                onClick={() => {
                  navigator.clipboard.writeText(prepared.prepared_message);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                <Copy size={14} /> Copy
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
