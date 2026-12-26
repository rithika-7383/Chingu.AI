import { useEffect, useState } from "react";
import {
  ClipboardList,
  Upload,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Trash2,
  HelpCircle,
  Info,
} from "lucide-react";
import { listSavedReports, createSavedReport, deleteSavedReport } from "../../api";

export default function MedicalReportsPanel({ user, onRecordSaved }) {
  const userId = user?.id || null;
  const [reports, setReports] = useState([]);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Lab Report");
  const [originalText, setOriginalText] = useState("");
  const [ocrNotice, setOcrNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState(null);

  async function loadReports() {
    if (!userId) return;
    try {
      const data = await listSavedReports();
      setReports(data.reports || []);
    } catch {
      // keep existing state if offline
    }
  }

  useEffect(() => {
    loadReports();
  }, [userId]);

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrNotice("");
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, ""));

    if (file.type.startsWith("text/") || file.name.toLowerCase().endsWith(".txt")) {
      const txt = await file.text();
      setOriginalText(txt);
      setOcrNotice("Text file extracted cleanly. Review it below before saving.");
    } else {
      setOcrNotice(
        "Automatic OCR for scanned PDFs/images is not enabled on this server yet. Please paste the visible text from your report below — Chingu.AI will never guess unreadable text."
      );
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!originalText.trim()) {
      setError("Please paste the report text or upload a .txt file.");
      return;
    }
    setLoading(true);
    try {
      const res = await createSavedReport({
        title: title.trim() || `${category} (${new Date().toLocaleDateString()})`,
        category,
        original_text: originalText.trim(),
      });
      const saved = res.report;
      setReports((prev) => [saved, ...prev]);
      setExpandedId(saved.id);
      setTitle("");
      setOriginalText("");
      setOcrNotice("");
      if (onRecordSaved) {
        onRecordSaved({
          id: saved.id,
          title: saved.title,
          date: saved.created_at?.slice(0, 10) || "Today",
          summary: saved.simple_summary,
          extractedTests: saved.findings || [],
          extractedMeds: [],
        });
      }
    } catch (err) {
      setError(err.message || "Could not analyze and save the report.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id) {
    try {
      await deleteSavedReport(id);
      setReports((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err.message || "Could not delete report.");
    }
  }

  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">SIMPLE EVERYDAY LANGUAGE · ORIGINAL PRESERVED</span>
        <h2>Medical Reports &amp; Easy Explanations</h2>
        <p>
          Submit any lab report or medical note to translate difficult medical words into plain, understandable sentences — while keeping the original report safe.
        </p>
      </div>

      <form className="subcard-form" onSubmit={handleSubmit}>
        <div className="q-two-col">
          <div>
            <label htmlFor="mr-title">Report Name</label>
            <input
              id="mr-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Complete Blood Count — Dec 2026"
            />
          </div>
          <div>
            <label htmlFor="mr-cat">Category</label>
            <select id="mr-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="Lab Report">Lab Report</option>
              <option value="Blood Sugar / Diabetes">Blood Sugar / Diabetes</option>
              <option value="Thyroid / Hormone">Thyroid / Hormone</option>
              <option value="Scan / Imaging">Scan / Imaging</option>
              <option value="Discharge Summary">Discharge Summary</option>
              <option value="Prescription Note">Prescription Note</option>
            </select>
          </div>
        </div>

        <div className="mr-upload-row">
          <label className="btn-outline-mint btn-sm" style={{ cursor: "pointer" }}>
            <Upload size={14} /> Upload .txt / Inspect File
            <input type="file" accept=".txt,.pdf,image/*" hidden onChange={handleFileSelect} />
          </label>
          <span className="helper-note" style={{ margin: 0 }}>
            Original text is preserved verbatim.
          </span>
        </div>

        {ocrNotice && (
          <div className="relief-warn-box" style={{ marginTop: "8px" }}>
            {ocrNotice}
          </div>
        )}

        <label htmlFor="mr-text" style={{ display: "block", marginTop: "10px", fontSize: "12px", fontWeight: 700 }}>
          Report Text *
        </label>
        <textarea
          id="mr-text"
          rows={4}
          value={originalText}
          onChange={(e) => setOriginalText(e.target.value)}
          placeholder="Example: Haemoglobin: 10.2 g/dL, HbA1c: 6.8%, TSH: 3.1 mIU/L..."
          style={{ width: "100%", padding: "11px 12px", borderRadius: "12px", border: "1px solid var(--border)" }}
        />

        {error && <div className="inline-error">{error}</div>}
        <button type="submit" className="primary-button" style={{ marginTop: "12px" }} disabled={loading}>
          {loading ? "Translating to simple language..." : "Explain Report in Simple Words"}
        </button>
      </form>

      <div className="history-section" style={{ marginTop: "22px" }}>
        <h3><ClipboardList size={18} /> Saved Report History ({reports.length})</h3>
        {reports.length === 0 ? (
          <div className="empty-state-box">
            <p>No saved reports yet. Paste a report above to see its plain-language explanation.</p>
          </div>
        ) : (
          <div className="list-cards-stack">
            {reports.map((rep) => {
              const isOpen = expandedId === rep.id;
              return (
                <article key={rep.id} className="report-plain-card">
                  <div className="report-card-header" onClick={() => setExpandedId(isOpen ? null : rep.id)}>
                    <div>
                      <div className="tracker-badges">
                        <span className="pill-mint">{rep.category}</span>
                        <span className="pill-info">{new Date(rep.created_at).toLocaleDateString()}</span>
                        {rep.ocr_uncertain && (
                          <span className="appt-status-badge status-opened">Unclear / Short Text</span>
                        )}
                      </div>
                      <h3>{rep.title}</h3>
                      <p className="report-card-summary">{rep.simple_summary}</p>
                    </div>
                    <div className="tracker-card-actions">
                      <button
                        type="button"
                        className="btn-soft-grey btn-sm"
                        aria-label="Toggle full explanation"
                      >
                        {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        {isOpen ? "Hide" : "Full Explanation"}
                      </button>
                      <button
                        type="button"
                        className="btn-danger-outline btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(rep.id);
                        }}
                        aria-label="Delete report"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="report-card-body">
                      <div className="report-block">
                        <h4>What this report says &amp; means in simple words</h4>
                        <p>{rep.simple_summary}</p>
                      </div>

                      {rep.findings?.length > 0 && (
                        <div className="report-block">
                          <h4>Important Findings</h4>
                          <div className="findings-grid">
                            {rep.findings.map((f, idx) => (
                              <div key={idx} className={`finding-item ${f.status.toLowerCase()}`}>
                                <div className="finding-top">
                                  <strong>{f.name}</strong>
                                  <span className={`finding-badge ${f.status.toLowerCase()}`}>
                                    {f.status === "NORMAL" ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                                    {f.status}
                                  </span>
                                </div>
                                <div className="finding-vals">
                                  Value: <strong>{f.value}</strong> · Typical range: {f.reference_range}
                                </div>
                                <p>{f.simple_explanation}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {rep.terms_explained?.length > 0 && (
                        <div className="report-block">
                          <h4>Medical Terms Explained</h4>
                          <ul className="plain-list">
                            {rep.terms_explained.map((t, i) => (
                              <li key={i}>
                                <strong>{t.term}:</strong> {t.meaning}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="report-block">
                        <h4><HelpCircle size={15} /> Questions to ask my doctor</h4>
                        <ul className="plain-list">
                          {(rep.questions_for_doctor || []).map((q, i) => (
                            <li key={i}>{q}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="report-block">
                        <h4>What should I do next?</h4>
                        <p>{rep.what_to_do_next}</p>
                      </div>

                      <details className="original-preview">
                        <summary>View Original Report Text (Unchanged)</summary>
                        <pre>{rep.original_text}</pre>
                      </details>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      <div className="medical-disclaimer-box" style={{ marginTop: "16px" }}>
        <Info size={16} />
        <p>Educational explanation only — never diagnoses a disease or invents missing values. Always confirm lab interpretations with your doctor.</p>
      </div>
    </div>
  );
}
