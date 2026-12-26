import { useEffect, useState } from "react";
import {
  Pill,
  Plus,
  Edit3,
  Trash2,
  AlertTriangle,
  ShieldCheck,
  Info,
  Clock,
} from "lucide-react";
import {
  listSavedMedicines,
  createSavedMedicine,
  updateSavedMedicine,
  deleteSavedMedicine,
} from "../../api";

const EMPTY_FORM = {
  medicine_name: "",
  dosage: "",
  frequency_raw: "1-0-1",
  doctor_instructions: "",
  original_prescription: "",
};

export default function MedicineOrganizerPanel({ user }) {
  const userId = user?.id || null;
  const [medicines, setMedicines] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function loadMeds() {
    if (!userId) return;
    try {
      const data = await listSavedMedicines();
      setMedicines(data.medicines || []);
    } catch {
      // keep existing state if offline
    }
  }

  useEffect(() => {
    loadMeds();
  }, [userId]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!form.medicine_name.trim()) {
      setError("Please enter the medicine name from your prescription.");
      return;
    }
    setLoading(true);
    try {
      const payload = { ...form };
      if (editingId) {
        const res = await updateSavedMedicine(editingId, payload);
        setMedicines((prev) => prev.map((m) => (m.id === editingId ? res.medicine : m)));
        setEditingId(null);
      } else {
        const res = await createSavedMedicine(payload);
        setMedicines((prev) => [res.medicine, ...prev]);
      }
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(err.message || "Could not save medicine.");
    } finally {
      setLoading(false);
    }
  }

  function startEdit(med) {
    setEditingId(med.id);
    setForm({
      medicine_name: med.medicine_name || "",
      dosage: med.dosage?.includes("Not specified") ? "" : med.dosage || "",
      frequency_raw: med.frequency_raw || "",
      doctor_instructions: med.doctor_instructions || "",
      original_prescription: med.original_prescription || "",
    });
  }

  async function handleDelete(id) {
    try {
      await deleteSavedMedicine(id);
      setMedicines((prev) => prev.filter((m) => m.id !== id));
    } catch (err) {
      setError(err.message || "Could not remove medicine.");
    }
  }

  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">SENIOR-FRIENDLY · PLAIN EVERYDAY LANGUAGE</span>
        <h2>Easy Medicine Organizer</h2>
        <p>
          Turns confusing prescription shorthand (like <code>1-0-1</code>, <code>BD</code>, <code>HS</code>, or <code>after meals</code>) into simple everyday instructions. We never change your doctor&apos;s dose.
        </p>
      </div>

      <form className="subcard-form" onSubmit={handleSubmit}>
        <h3>{editingId ? "Edit Medicine Entry" : <><Plus size={16} /> Add a Prescribed Medicine</>}</h3>
        <div className="q-two-col">
          <div>
            <label htmlFor="med-name">Medicine Name (as on strip/prescription) *</label>
            <input
              id="med-name"
              required
              value={form.medicine_name}
              onChange={(e) => setForm({ ...form, medicine_name: e.target.value })}
              placeholder="e.g. Tab. Telma 40mg, Metformin 500mg"
            />
          </div>
          <div>
            <label htmlFor="med-dose">Prescribed Dosage</label>
            <input
              id="med-dose"
              value={form.dosage}
              onChange={(e) => setForm({ ...form, dosage: e.target.value })}
              placeholder="e.g. 1 tablet (exact doctor dose)"
            />
          </div>
          <div>
            <label htmlFor="med-freq">How Often (shorthand or plain words)</label>
            <select
              id="med-freq"
              value={form.frequency_raw}
              onChange={(e) => setForm({ ...form, frequency_raw: e.target.value })}
            >
              <option value="1-0-0">1-0-0 (Once in the morning)</option>
              <option value="0-1-0">0-1-0 (Once in the afternoon)</option>
              <option value="0-0-1">0-0-1 (Once at night)</option>
              <option value="1-0-1">1-0-1 (Morning &amp; Night)</option>
              <option value="1-1-1">1-1-1 (Morning, Afternoon &amp; Night)</option>
              <option value="OD">OD (Once daily)</option>
              <option value="BD">BD (Twice daily)</option>
              <option value="TDS">TDS (Three times daily)</option>
              <option value="HS">HS (At bedtime)</option>
              <option value="SOS">SOS (Only when needed)</option>
              <option value="Weekly">Once Weekly</option>
            </select>
          </div>
          <div>
            <label htmlFor="med-inst">Doctor&apos;s Instructions (exact words)</label>
            <input
              id="med-inst"
              value={form.doctor_instructions}
              onChange={(e) => setForm({ ...form, doctor_instructions: e.target.value })}
              placeholder="e.g. Take orally twice daily after meals. May cause drowsiness."
            />
          </div>
        </div>
        <label htmlFor="med-rx" style={{ display: "block", marginTop: "10px", fontSize: "12px", fontWeight: 700 }}>
          Original Prescription Line (Optional — kept unchanged)
        </label>
        <input
          id="med-rx"
          value={form.original_prescription}
          onChange={(e) => setForm({ ...form, original_prescription: e.target.value })}
          placeholder="Paste original line written by your doctor"
        />

        {error && <div className="inline-error">{error}</div>}
        <div className="provider-btn-row" style={{ marginTop: "12px" }}>
          <button type="submit" className="primary-button" disabled={loading}>
            {editingId ? "Update Medicine" : "Save & Simplify Medicine"}
          </button>
          {editingId && (
            <button
              type="button"
              className="btn-soft-grey"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_FORM);
              }}
            >
              Cancel Edit
            </button>
          )}
        </div>
      </form>

      <div className="history-section" style={{ marginTop: "22px" }}>
        <h3><Pill size={18} /> Your Medicine Cards ({medicines.length})</h3>
        {medicines.length === 0 ? (
          <div className="empty-state-box">
            <p>No medicines saved yet. Add one above to see its plain-language schedule and safety guide.</p>
          </div>
        ) : (
          <div className="med-easy-grid">
            {medicines.map((med) => (
              <article key={med.id} className="med-easy-card">
                <div className="med-easy-head">
                  <div>
                    <div className="tracker-badges">
                      <span className="pill-mint"><Clock size={11} /> {med.when_to_take}</span>
                      {med.needs_confirmation && (
                        <span className="appt-status-badge status-opened">
                          <AlertTriangle size={11} /> Confirm details
                        </span>
                      )}
                    </div>
                    <h3>{med.medicine_name}</h3>
                    <p className="med-dose-line">Prescribed dose: <strong>{med.dosage}</strong></p>
                  </div>
                  <div className="tracker-card-actions">
                    <button type="button" className="btn-soft-grey btn-sm" onClick={() => startEdit(med)} aria-label="Edit">
                      <Edit3 size={14} />
                    </button>
                    <button type="button" className="btn-danger-outline btn-sm" onClick={() => handleDelete(med.id)} aria-label="Delete">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="med-section-box doctor">
                  <small>DOCTOR&apos;S INSTRUCTION (PRESERVED)</small>
                  <p><strong>How often:</strong> {med.frequency_simple}</p>
                  <p><strong>How to take:</strong> {med.doctor_instructions_simple}</p>
                  {med.doctor_instructions && (
                    <p className="med-orig-note">Exact words: &ldquo;{med.doctor_instructions}&rdquo;</p>
                  )}
                </div>

                <div className="med-section-box edu">
                  <small><ShieldCheck size={12} /> GENERAL EDUCATIONAL INFO</small>
                  <p><strong>Usually used for:</strong> {med.used_for}</p>
                  <p><strong>Precautions:</strong> {med.precautions}</p>
                  <p><strong>Possible side effects:</strong> {med.side_effects}</p>
                  <p><strong>Storage:</strong> {med.storage_info}</p>
                </div>

                {med.original_prescription && (
                  <details className="original-preview">
                    <summary>View Original Prescription Text</summary>
                    <pre>{med.original_prescription}</pre>
                  </details>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      <div className="medical-disclaimer-box" style={{ marginTop: "16px" }}>
        <Info size={16} />
        <p>Never change, skip, or stop a prescribed medicine without talking to your doctor or pharmacist first.</p>
      </div>
    </div>
  );
}
