import { useEffect, useState } from "react";
import { Calendar, ExternalLink, Trash2, Plus, Info, RefreshCw } from "lucide-react";
import { listAppointments, createAppointment, deleteAppointment } from "../../api";

const STATUS_META = {
  provider_discovered: { label: "Provider Discovered", cls: "status-discovered" },
  booking_page_opened: { label: "Booking Page Opened", cls: "status-opened" },
  request_submitted: { label: "Booking Request Submitted", cls: "status-requested" },
  confirmed_by_user: { label: "Confirmed (Logged by You)", cls: "status-confirmed" },
};

export default function AppointmentsPanel({ onOpenDoctorConnect }) {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    provider_name: "",
    specialty: "General Physician",
    facility_name: "",
    preferred_date: "",
    preferred_time: "",
    consultation_type: "in_person",
    status: "confirmed_by_user",
    booking_url: "",
    notes: "",
  });

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await listAppointments();
      setAppointments(data.appointments || []);
    } catch (err) {
      setError(err.message || "Could not load saved appointments.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSaveManual(e) {
    e.preventDefault();
    setError("");
    try {
      await createAppointment({
        ...form,
        provider_source: "manual_user_record",
      });
      setShowForm(false);
      setForm({
        provider_name: "",
        specialty: "General Physician",
        facility_name: "",
        preferred_date: "",
        preferred_time: "",
        consultation_type: "in_person",
        status: "confirmed_by_user",
        booking_url: "",
        notes: "",
      });
      await load();
    } catch (err) {
      setError(err.message || "Could not save appointment.");
    }
  }

  async function handleDelete(id) {
    try {
      await deleteAppointment(id);
      setAppointments((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setError(err.message || "Failed to delete entry.");
    }
  }

  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">APPOINTMENT TRACKER &amp; EXTERNAL BOOKINGS</span>
        <h2>Appointments &amp; Consultation Links</h2>
        <p>
          Track external booking pages you opened and record appointments once you confirm them directly with the clinic or platform.
        </p>
      </div>

      <div className="status-info-bar">
        <Info size={16} />
        <span>
          Chingu.AI clearly distinguishes <strong>Provider Discovered</strong>, <strong>Booking Page Opened</strong>, <strong>Request Submitted</strong>, and <strong>Confirmed</strong>. We never show a fake confirmation.
        </span>
      </div>

      <div className="provider-btn-row" style={{ marginBottom: "18px" }}>
        <button type="button" className="primary-button" onClick={onOpenDoctorConnect}>
          Find Doctors &amp; Book Externally
        </button>
        <button type="button" className="btn-outline-mint" onClick={() => setShowForm((v) => !v)}>
          <Plus size={16} /> {showForm ? "Cancel" : "Log Confirmed Appointment"}
        </button>
        <button type="button" className="btn-soft-grey" onClick={load}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {showForm && (
        <form className="subcard-form" onSubmit={handleSaveManual}>
          <h3>Log an External Appointment</h3>
          <div className="q-two-col">
            <div>
              <label htmlFor="ap-name">Doctor / Clinic Name *</label>
              <input
                id="ap-name"
                required
                value={form.provider_name}
                onChange={(e) => setForm({ ...form, provider_name: e.target.value })}
                placeholder="e.g. Clinic name from Practo/hospital"
              />
            </div>
            <div>
              <label htmlFor="ap-spec">Specialty</label>
              <input
                id="ap-spec"
                value={form.specialty}
                onChange={(e) => setForm({ ...form, specialty: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="ap-date">Date</label>
              <input
                id="ap-date"
                type="date"
                value={form.preferred_date}
                onChange={(e) => setForm({ ...form, preferred_date: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="ap-time">Time</label>
              <input
                id="ap-time"
                type="time"
                value={form.preferred_time}
                onChange={(e) => setForm({ ...form, preferred_time: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="ap-status">Booking Stage</label>
              <select
                id="ap-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="provider_discovered">Provider Discovered</option>
                <option value="booking_page_opened">Booking Page Opened</option>
                <option value="request_submitted">Booking Request Submitted</option>
                <option value="confirmed_by_user">Appointment Confirmed (by provider)</option>
              </select>
            </div>
            <div>
              <label htmlFor="ap-type">Consultation Type</label>
              <select
                id="ap-type"
                value={form.consultation_type}
                onChange={(e) => setForm({ ...form, consultation_type: e.target.value })}
              >
                <option value="in_person">In-Person Visit</option>
                <option value="online">Online / Video</option>
                <option value="phone">Phone Call</option>
              </select>
            </div>
          </div>
          <label htmlFor="ap-notes" style={{ marginTop: "10px", display: "block" }}>Notes</label>
          <input
            id="ap-notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Booking reference ID, clinic floor, reminders..."
          />
          <button type="submit" className="primary-button" style={{ marginTop: "12px" }}>
            Save Appointment Record
          </button>
        </form>
      )}

      {error && <div className="inline-error">{error}</div>}

      {loading ? (
        <p className="helper-note">Loading saved appointments...</p>
      ) : appointments.length === 0 ? (
        <div className="empty-state-box">
          <Calendar size={30} />
          <h3>No appointments logged yet</h3>
          <p>Use <strong>Doctor Connect</strong> to open official booking pages, or manually record a confirmed appointment here.</p>
        </div>
      ) : (
        <div className="list-cards-stack">
          {appointments.map((ap) => {
            const meta = STATUS_META[ap.status] || STATUS_META.booking_page_opened;
            return (
              <div key={ap.id} className="tracker-card">
                <div className="tracker-card-main">
                  <div className="tracker-badges">
                    <span className={`appt-status-badge ${meta.cls}`}>{meta.label}</span>
                    <span className="pill-info">{ap.consultation_type.replace("_", " ")}</span>
                  </div>
                  <h3>{ap.provider_name}</h3>
                  <p>
                    {ap.specialty && <strong>{ap.specialty} · </strong>}
                    {ap.preferred_date || "Date pending"}
                    {ap.preferred_time ? ` at ${ap.preferred_time}` : ""}
                  </p>
                  {ap.address && <small>{ap.address}</small>}
                  {ap.notes && <p className="tracker-notes">{ap.notes}</p>}
                </div>
                <div className="tracker-card-actions">
                  {ap.booking_url && (
                    <a
                      href={ap.booking_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-outline-mint btn-sm"
                    >
                      <ExternalLink size={14} /> Open Link
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn-danger-outline btn-sm"
                    onClick={() => handleDelete(ap.id)}
                    aria-label="Delete appointment"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
