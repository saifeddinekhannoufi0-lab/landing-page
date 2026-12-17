import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileText,
  Pill,
  Printer,
  Stethoscope,
  UploadCloud,
} from "lucide-react";
import { apiFetch, apiFetchBlob, ApiRequestError } from "../api/client";
import { useI18n } from "../i18n";
import { BookingDrawer } from "../components/BookingDrawer";
import { PatientModal } from "../components/PatientModal";
import { useToast } from "../components/Toast";
import type { PatientDashboard, PrescriptionWarning, Vital } from "../types";

type TabKey = "overview" | "visits" | "prescriptions" | "documents" | "vitals" | "billing";

const VISIT_TEMPLATES: Record<string, { subjective: string; objective: string; assessment: string; plan: string }> = {
  "SOAP General": {
    subjective: "Chief complaint: \nDuration: \nAssociated symptoms: ",
    objective: "General appearance: Alert, comfortable.\nVitals: \nExam: ",
    assessment: "",
    plan: "1. Medications:\n2. Lifestyle / advice:\n3. Follow-up:",
  },
  "Chronic Follow-up": {
    subjective: "Medication adherence: Good.\nSide effects: None reported.\nHome readings: ",
    objective: "BP / Weight / Exam: ",
    assessment: "Stable chronic condition.",
    plan: "Continue current regimen. Repeat labs in 3 months.",
  },
  "Acute Respiratory": {
    subjective: "Fever / cough / sore throat onset: ",
    objective: "Temp:   SpO2:   Oropharynx:   Lungs: Clear bilaterally.",
    assessment: "Acute upper respiratory tract infection.",
    plan: "Symptomatic treatment, hydration, return if fever > 3 days or dyspnea.",
  },
};

const QUICK_PHRASES = [
  "No known drug allergies verified.",
  "Afebrile, lungs clear bilaterally, heart regular rate and rhythm.",
  "Discussed red-flag symptoms and return precautions.",
  "Medication adherence confirmed; no adverse effects.",
];

function VitalSparkline({ vitals, title, color }: { vitals: Vital[]; title: string; color: string }) {
  const points = [...vitals].filter((v) => v.numeric_value !== null).reverse();
  if (points.length === 0) {
    return (
      <div className="card" style={{ display: "grid", gap: 6 }}>
        <strong style={{ fontSize: "0.9rem" }}>{title}</strong>
        <small style={{ color: "var(--muted)" }}>No numeric data yet</small>
      </div>
    );
  }

  const values = points.map((p) => p.numeric_value as number);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 260;
  const h = 76;
  const pad = 10;

  const coords = points.map((p, idx) => {
    const x = points.length === 1 ? w / 2 : pad + (idx / (points.length - 1)) * (w - pad * 2);
    const y = h - pad - (((p.numeric_value as number) - min) / span) * (h - pad * 2);
    return { x, y, val: p.value };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(" ");

  return (
    <div className="card" style={{ display: "grid", gap: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <strong style={{ fontSize: "0.92rem" }}>{title}</strong>
        <span className="badge badge-granite">
          {points[points.length - 1].value} {points[points.length - 1].unit}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: 76 }}>
        <polyline fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" points={polyline} />
        {coords.map((c, i) => (
          <circle key={i} cx={c.x} cy={c.y} r="3.5" fill={color} />
        ))}
      </svg>
    </div>
  );
}

export function PatientDashboardPage() {
  const { id } = useParams<{ id: string }>();
  const patientId = Number(id);
  const { t } = useI18n();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState<PatientDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>("overview");
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);

  // Visit editor state
  const [showVisitEditor, setShowVisitEditor] = useState(false);
  const [expandedVisitId, setExpandedVisitId] = useState<number | null>(null);
  const [visitTemplate, setVisitTemplate] = useState("SOAP General");
  const [visitReason, setVisitReason] = useState("");
  const [soap, setSoap] = useState(VISIT_TEMPLATES["SOAP General"]);
  const [diagnosis, setDiagnosis] = useState("");
  const [followupDate, setFollowupDate] = useState("");

  // Prescription editor state
  const [drug, setDrug] = useState("");
  const [dose, setDose] = useState("");
  const [frequency, setFrequency] = useState("");
  const [durationDays, setDurationDays] = useState("7");
  const [rxNotes, setRxNotes] = useState("");
  const [rxWarnings, setRxWarnings] = useState<PrescriptionWarning[]>([]);
  const [overrideAllergy, setOverrideAllergy] = useState(false);

  // Document upload state
  const [docKind, setDocKind] = useState("lab_result");
  const [docLabel, setDocLabel] = useState("");
  const [docVisitId, setDocVisitId] = useState("");
  const [draggingDoc, setDraggingDoc] = useState(false);

  // Vital form state
  const [vitalType, setVitalType] = useState<"weight" | "bp" | "glucose">("weight");
  const [vitalValue, setVitalValue] = useState("");

  // Billing form state
  const [invAmount, setInvAmount] = useState("50");
  const [invPaid, setInvPaid] = useState("50");
  const [invDesc, setInvDesc] = useState("Consultation");

  const load = async () => {
    try {
      const dash = await apiFetch<PatientDashboard>(`/api/patients/${patientId}/dashboard`);
      setData(dash);
    } catch {
      pushToast("Patient record not found.", "error");
      navigate("/patients");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [patientId]);

  const vitalsByType = useMemo(() => {
    const all = data?.vitals ?? [];
    return {
      weight: all.filter((v) => v.vital_type === "weight"),
      bp: all.filter((v) => v.vital_type === "bp"),
      glucose: all.filter((v) => v.vital_type === "glucose"),
    };
  }, [data]);

  const handleSaveVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(`/api/patients/${patientId}/visits`, {
      method: "POST",
      body: JSON.stringify({
        reason: visitReason,
        template_name: visitTemplate,
        soap_json: soap,
        diagnosis: diagnosis || null,
        followup_date: followupDate || null,
      }),
    });
    pushToast("Visit saved.", "success");
    setShowVisitEditor(false);
    setVisitReason("");
    setDiagnosis("");
    setFollowupDate("");
    load();
  };

  const runAllergyCheck = async (drugName: string) => {
    if (!drugName.trim()) {
      setRxWarnings([]);
      return;
    }
    const res = await apiFetch<{ safe: boolean; warnings: PrescriptionWarning[] }>("/api/prescriptions/check", {
      method: "POST",
      body: JSON.stringify({ patient_id: patientId, drug: drugName }),
    });
    setRxWarnings(res.warnings);
  };

  const handleSavePrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/patients/${patientId}/prescriptions`, {
        method: "POST",
        body: JSON.stringify({
          drug,
          dose,
          frequency,
          duration_days: durationDays ? Number(durationDays) : null,
          notes: rxNotes || null,
          override_allergy_warning: overrideAllergy,
        }),
      });
      pushToast("Prescription saved.", "success");
      setDrug("");
      setDose("");
      setFrequency("");
      setRxNotes("");
      setRxWarnings([]);
      setOverrideAllergy(false);
      load();
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 409) {
        const w = (err.details.warnings as PrescriptionWarning[] | undefined) ?? [];
        setRxWarnings(
          w.length > 0
            ? w
            : [{ severity: "danger", type: "allergy", matched_term: drug, message: err.message }]
        );
        pushToast(err.message, "error");
      } else {
        pushToast("Failed to save prescription.", "error");
      }
    }
  };

  const handleStopPrescription = async (rxId: number) => {
    await apiFetch(`/api/prescriptions/${rxId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "stopped" }),
    });
    pushToast("Medication stopped.", "success");
    load();
  };

  const openAuthenticatedBlob = async (url: string) => {
    const blob = await apiFetchBlob(url);
    const objUrl = URL.createObjectURL(blob);
    window.open(objUrl, "_blank", "noopener,noreferrer");
  };

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const fd = new FormData();
    fd.append("file", files[0]);
    fd.append("kind", docKind);
    fd.append("label", docLabel || files[0].name);
    if (docVisitId) fd.append("visit_id", docVisitId);

    try {
      await apiFetch(`/api/patients/${patientId}/documents`, {
        method: "POST",
        body: fd,
      });
      pushToast("Document attached.", "success");
      setDocLabel("");
      load();
    } catch (err) {
      pushToast(err instanceof ApiRequestError ? err.message : "Upload failed.", "error");
    }
  };

  const handleSaveVital = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(`/api/patients/${patientId}/vitals`, {
      method: "POST",
      body: JSON.stringify({ vital_type: vitalType, value: vitalValue }),
    });
    setVitalValue("");
    pushToast("Vital recorded.", "success");
    load();
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(`/api/patients/${patientId}/invoices`, {
      method: "POST",
      body: JSON.stringify({
        amount: Number(invAmount),
        paid_amount: Number(invPaid),
        description: invDesc,
      }),
    });
    pushToast("Invoice created.", "success");
    load();
  };

  const handleMarkInvoicePaid = async (invoiceId: number) => {
    await apiFetch(`/api/invoices/${invoiceId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "paid" }),
    });
    pushToast("Invoice marked as paid.", "success");
    load();
  };

  if (loading || !data) {
    return (
      <div className="card" style={{ display: "grid", gap: 12 }}>
        <div className="skeleton" style={{ width: 280, height: 28 }} />
        <div className="skeleton" style={{ height: 120 }} />
      </div>
    );
  }

  const { patient } = data;

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate("/patients")}>
          <ArrowLeft size={15} />
          {t("common.back")}
        </button>
      </div>

      {/* Patient Header Card */}
      <section className="card" style={{ display: "grid", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 14 }}>
          <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
            <span className="avatar avatar-lg">
              {patient.first_name[0]}
              {patient.last_name[0]}
            </span>
            <div style={{ display: "grid", gap: 4 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <h1 style={{ fontSize: "1.55rem" }}>
                  {patient.first_name} {patient.last_name}
                </h1>
                <span className="badge badge-lavender">ID #{patient.id}</span>
                {patient.age !== null && (
                  <span className="badge badge-granite">
                    {patient.age} {t("dashboard.yearsOld")}
                  </span>
                )}
              </div>
              <div style={{ fontSize: "0.88rem", color: "var(--muted)", display: "flex", gap: 12, flexWrap: "wrap" }}>
                <span>{patient.phone || "No phone"}</span>
                <span>·</span>
                <span>
                  {patient.attendance.shows} {t("dashboard.attendance.shows")} /{" "}
                  {patient.attendance.no_shows} {t("dashboard.attendance.noShows")} /{" "}
                  {patient.attendance.cancels} {t("dashboard.attendance.cancels")}
                </span>
                <span>·</span>
                <span>
                  {t("dashboard.nextAppt")}:{" "}
                  {data.next_appointment
                    ? new Date(data.next_appointment.start_time).toLocaleString([], {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : t("dashboard.noNextAppt")}
                </span>
              </div>
              {patient.tags.length > 0 && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 2 }}>
                  {patient.tags.map((tag) => (
                    <span key={tag} className="badge badge-taupe">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setTab("visits");
                setShowVisitEditor(true);
              }}
            >
              <Stethoscope size={15} />
              {t("dashboard.quickActions.newVisit")}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setBookingOpen(true)}>
              <CalendarPlus size={15} />
              {t("dashboard.quickActions.book")}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTab("prescriptions")}>
              <Pill size={15} />
              {t("dashboard.quickActions.prescribe")}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditModalOpen(true)}>
              <Edit3 size={15} />
              {t("dashboard.quickActions.editPatient")}
            </button>
          </div>
        </div>

        {/* Allergy Banner in red-tinted taupe */}
        {patient.allergies.length > 0 ? (
          <div className="allergy-banner" role="alert">
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <AlertTriangle size={18} color="#A2635C" />
              <strong>{t("dashboard.allergyBanner")}:</strong>
              <span>{patient.allergies.join(", ")}</span>
            </span>
          </div>
        ) : (
          <div style={{ fontSize: "0.84rem", color: "var(--muted)" }}>{t("dashboard.noAllergies")}</div>
        )}
      </section>

      {/* Tabs */}
      <div className="tabs" role="tablist">
        {(["overview", "visits", "prescriptions", "documents", "vitals", "billing"] as TabKey[]).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`tab ${tab === key ? "active" : ""}`}
            onClick={() => setTab(key)}
          >
            {t(`dashboard.tabs.${key}`)}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW */}
      {tab === "overview" && (
        <div className="grid-2">
          <div className="card" style={{ display: "grid", gap: 12 }}>
            <h3>{t("dashboard.overview.chronicConditions")}</h3>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {patient.chronic_conditions.length > 0 ? (
                patient.chronic_conditions.map((c) => (
                  <span key={c} className="badge badge-granite">
                    {c}
                  </span>
                ))
              ) : (
                <span style={{ color: "var(--muted)" }}>{t("common.none")}</span>
              )}
            </div>

            <h3 style={{ marginTop: 8 }}>{t("dashboard.overview.activeMeds")}</h3>
            {data.active_prescriptions.length > 0 ? (
              <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4 }}>
                {data.active_prescriptions.map((rx) => (
                  <li key={rx.id}>
                    <strong>{rx.drug}</strong> {rx.dose} — {rx.frequency}
                  </li>
                ))}
              </ul>
            ) : (
              <span style={{ color: "var(--muted)" }}>{t("common.none")}</span>
            )}

            <h3 style={{ marginTop: 8 }}>{t("dashboard.overview.generalNotes")}</h3>
            <p style={{ margin: 0, color: "var(--muted)" }}>{patient.notes || "—"}</p>
          </div>

          <div className="card" style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3>{t("dashboard.overview.latestVitals")}</h3>
              <span className="badge badge-taupe">
                {t("dashboard.overview.outstandingBalance")}: {data.outstanding_balance.toFixed(2)}
              </span>
            </div>
            <div className="grid-3">
              {(["weight", "bp", "glucose"] as const).map((vt) => {
                const v = data.latest_vitals[vt];
                return (
                  <div key={vt} className="card-tint" style={{ padding: 12 }}>
                    <small style={{ color: "var(--muted)" }}>{t(`dashboard.vitals.${vt}`)}</small>
                    <div style={{ fontWeight: 700, fontSize: "1.1rem" }}>
                      {v ? `${v.value} ${v.unit}` : "—"}
                    </div>
                  </div>
                );
              })}
            </div>

            <h3 style={{ marginTop: 6 }}>{t("dashboard.overview.recentVisits")}</h3>
            {data.recent_visits.length > 0 ? (
              <div style={{ display: "grid", gap: 8 }}>
                {data.recent_visits.map((v) => (
                  <div
                    key={v.id}
                    style={{
                      padding: "10px 12px",
                      borderRadius: 12,
                      border: "1px solid var(--line)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <strong>{v.diagnosis || v.reason || "Visit"}</strong>
                      <small style={{ color: "var(--muted)" }}>
                        {new Date(v.visit_date).toLocaleDateString()}
                      </small>
                    </div>
                    <small style={{ color: "var(--muted)" }}>{v.soap_json?.assessment || v.soap_json?.plan}</small>
                  </div>
                ))}
              </div>
            ) : (
              <span style={{ color: "var(--muted)" }}>{t("dashboard.visits.empty")}</span>
            )}
          </div>
        </div>
      )}

      {/* TAB: VISITS */}
      {tab === "visits" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3>{t("dashboard.tabs.visits")}</h3>
            <button type="button" className="btn btn-primary" onClick={() => setShowVisitEditor((s) => !s)}>
              <Stethoscope size={16} />
              {t("dashboard.visits.newVisit")}
            </button>
          </div>

          {showVisitEditor && (
            <form className="card" onSubmit={handleSaveVisit} style={{ display: "grid", gap: 12 }}>
              <div className="grid-2">
                <div className="field">
                  <label>{t("dashboard.visits.template")}</label>
                  <select
                    className="select"
                    value={visitTemplate}
                    onChange={(e) => {
                      const next = e.target.value;
                      setVisitTemplate(next);
                      if (VISIT_TEMPLATES[next]) setSoap(VISIT_TEMPLATES[next]);
                    }}
                  >
                    {Object.keys(VISIT_TEMPLATES).map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>{t("dashboard.visits.reason")}</label>
                  <input
                    className="input"
                    required
                    value={visitReason}
                    onChange={(e) => setVisitReason(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                <small style={{ color: "var(--muted)" }}>{t("dashboard.visits.quickPhrases")}:</small>
                {QUICK_PHRASES.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      setSoap((prev) => ({
                        ...prev,
                        objective: prev.objective ? `${prev.objective}\n${phrase}` : phrase,
                      }))
                    }
                  >
                    + {phrase.slice(0, 28)}…
                  </button>
                ))}
              </div>

              <div className="grid-2">
                <div className="field">
                  <label>{t("dashboard.visits.subjective")}</label>
                  <textarea
                    className="textarea"
                    rows={3}
                    value={soap.subjective}
                    onChange={(e) => setSoap({ ...soap, subjective: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>{t("dashboard.visits.objective")}</label>
                  <textarea
                    className="textarea"
                    rows={3}
                    value={soap.objective}
                    onChange={(e) => setSoap({ ...soap, objective: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>{t("dashboard.visits.assessment")}</label>
                  <textarea
                    className="textarea"
                    rows={3}
                    value={soap.assessment}
                    onChange={(e) => setSoap({ ...soap, assessment: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>{t("dashboard.visits.plan")}</label>
                  <textarea
                    className="textarea"
                    rows={3}
                    value={soap.plan}
                    onChange={(e) => setSoap({ ...soap, plan: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label>{t("dashboard.visits.diagnosis")}</label>
                  <input className="input" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} />
                </div>
                <div className="field">
                  <label>{t("dashboard.visits.followupDate")}</label>
                  <input
                    className="input"
                    type="date"
                    value={followupDate}
                    onChange={(e) => setFollowupDate(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowVisitEditor(false)}>
                  {t("common.cancel")}
                </button>
                <button type="submit" className="btn btn-primary">
                  {t("dashboard.visits.saveVisit")}
                </button>
              </div>
            </form>
          )}

          {data.all_visits.length === 0 ? (
            <div className="empty-state">
              <p style={{ margin: 0, color: "var(--muted)" }}>{t("dashboard.visits.empty")}</p>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {data.all_visits.map((v) => {
                const open = expandedVisitId === v.id;
                const visitDocs = data.documents.filter((d) => d.visit_id === v.id);
                const visitRx = data.all_prescriptions.filter((r) => r.visit_id === v.id);
                return (
                  <div key={v.id} className="card" style={{ display: "grid", gap: 10 }}>
                    <div
                      style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}
                      onClick={() => setExpandedVisitId(open ? null : v.id)}
                    >
                      <div>
                        <strong>{v.reason || "Consultation"}</strong>
                        <div style={{ fontSize: "0.84rem", color: "var(--muted)" }}>
                          {new Date(v.visit_date).toLocaleString()} · {v.diagnosis || "No diagnosis"}
                        </div>
                      </div>
                      {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </div>

                    {open && (
                      <div style={{ borderTop: "1px solid var(--line)", paddingTop: 10, display: "grid", gap: 8 }}>
                        <div className="grid-2">
                          <div>
                            <strong>S:</strong> <pre style={{ margin: 0, whiteSpace: "pre-wrap", fontFamily: "inherit" }}>{v.soap_json?.subjective || "—"}</pre>
                          </div>
                          <div>
                            <strong>O:</strong> <pre style={{ margin: 0, whiteSpace: "pre-wrap", fontFamily: "inherit" }}>{v.soap_json?.objective || "—"}</pre>
                          </div>
                          <div>
                            <strong>A:</strong> <pre style={{ margin: 0, whiteSpace: "pre-wrap", fontFamily: "inherit" }}>{v.soap_json?.assessment || "—"}</pre>
                          </div>
                          <div>
                            <strong>P:</strong> <pre style={{ margin: 0, whiteSpace: "pre-wrap", fontFamily: "inherit" }}>{v.soap_json?.plan || "—"}</pre>
                          </div>
                        </div>
                        {visitRx.length > 0 && (
                          <div>
                            <strong>Prescriptions:</strong> {visitRx.map((r) => r.drug).join(", ")}
                          </div>
                        )}
                        {visitDocs.length > 0 && (
                          <div>
                            <strong>Documents:</strong> {visitDocs.map((d) => d.label).join(", ")}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: PRESCRIPTIONS */}
      {tab === "prescriptions" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <h3>{t("dashboard.tabs.prescriptions")}</h3>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => openAuthenticatedBlob(`/api/patients/${patientId}/prescriptions/pdf`)}
            >
              <Printer size={16} />
              {t("dashboard.prescriptions.printRx")}
            </button>
          </div>

          <form className="card" onSubmit={handleSavePrescription} style={{ display: "grid", gap: 12 }}>
            <h4>{t("dashboard.prescriptions.newRx")}</h4>
            <div className="grid-4">
              <div className="field">
                <label>{t("dashboard.prescriptions.drug")} *</label>
                <input
                  className="input"
                  required
                  value={drug}
                  onChange={(e) => {
                    setDrug(e.target.value);
                    runAllergyCheck(e.target.value);
                  }}
                />
              </div>
              <div className="field">
                <label>{t("dashboard.prescriptions.dose")}</label>
                <input className="input" placeholder="500 mg" value={dose} onChange={(e) => setDose(e.target.value)} />
              </div>
              <div className="field">
                <label>{t("dashboard.prescriptions.frequency")}</label>
                <input
                  className="input"
                  placeholder="Twice daily"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value)}
                />
              </div>
              <div className="field">
                <label>{t("dashboard.prescriptions.durationDays")}</label>
                <input
                  className="input"
                  type="number"
                  min={1}
                  value={durationDays}
                  onChange={(e) => setDurationDays(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label>{t("dashboard.prescriptions.notes")}</label>
              <input className="input" value={rxNotes} onChange={(e) => setRxNotes(e.target.value)} />
            </div>

            {rxWarnings.length > 0 && (
              <div className="allergy-banner" role="alert">
                <div style={{ display: "grid", gap: 4 }}>
                  {rxWarnings.map((w, idx) => (
                    <div key={idx} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <AlertTriangle size={16} color="#A2635C" />
                      <strong>{t("dashboard.prescriptions.allergyWarning")}:</strong>
                      <span>{w.message}</span>
                    </div>
                  ))}
                  {rxWarnings.some((w) => w.type === "allergy") && (
                    <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
                      <input
                        type="checkbox"
                        checked={overrideAllergy}
                        onChange={(e) => setOverrideAllergy(e.target.checked)}
                      />
                      <span>Clinician override: prescribe despite allergy alert</span>
                    </label>
                  )}
                </div>
              </div>
            )}

            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={() => runAllergyCheck(drug)}>
                {t("dashboard.prescriptions.checkButton")}
              </button>
              <button type="submit" className="btn btn-primary">
                {t("dashboard.prescriptions.saveRx")}
              </button>
            </div>
          </form>

          <div className="card table-wrap" style={{ padding: 0 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{t("dashboard.prescriptions.drug")}</th>
                  <th>{t("dashboard.prescriptions.dose")}</th>
                  <th>{t("dashboard.prescriptions.frequency")}</th>
                  <th>{t("common.date")}</th>
                  <th>{t("common.status")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data.all_prescriptions.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ color: "var(--muted)" }}>
                      {t("dashboard.prescriptions.empty")}
                    </td>
                  </tr>
                ) : (
                  data.all_prescriptions.map((rx) => (
                    <tr key={rx.id}>
                      <td>
                        <strong>{rx.drug}</strong>
                      </td>
                      <td>{rx.dose || "—"}</td>
                      <td>
                        {rx.frequency || "—"} {rx.duration_days ? `(${rx.duration_days}d)` : ""}
                      </td>
                      <td>{new Date(rx.prescribed_at).toLocaleDateString()}</td>
                      <td>
                        <span className={`badge ${rx.status === "active" ? "badge-granite" : "badge-taupe"}`}>
                          {t(`dashboard.prescriptions.${rx.status}`)}
                        </span>
                      </td>
                      <td>
                        {rx.status === "active" && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleStopPrescription(rx.id)}
                          >
                            {t("dashboard.prescriptions.stopRx")}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: DOCUMENTS */}
      {tab === "documents" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div className="card" style={{ display: "grid", gap: 12 }}>
            <div className="grid-3">
              <div className="field">
                <label>{t("dashboard.documents.kind")}</label>
                <select className="select" value={docKind} onChange={(e) => setDocKind(e.target.value)}>
                  <option value="lab_result">{t("dashboard.documents.kinds.lab_result")}</option>
                  <option value="scan">{t("dashboard.documents.kinds.scan")}</option>
                  <option value="letter">{t("dashboard.documents.kinds.letter")}</option>
                  <option value="other">{t("dashboard.documents.kinds.other")}</option>
                </select>
              </div>
              <div className="field">
                <label>{t("dashboard.documents.label")}</label>
                <input
                  className="input"
                  placeholder="CBC lab report..."
                  value={docLabel}
                  onChange={(e) => setDocLabel(e.target.value)}
                />
              </div>
              <div className="field">
                <label>{t("dashboard.documents.linkVisit")}</label>
                <select className="select" value={docVisitId} onChange={(e) => setDocVisitId(e.target.value)}>
                  <option value="">--</option>
                  {data.all_visits.map((v) => (
                    <option key={v.id} value={v.id}>
                      {new Date(v.visit_date).toLocaleDateString()} — {v.reason || "Visit"}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDraggingDoc(true);
              }}
              onDragLeave={() => setDraggingDoc(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDraggingDoc(false);
                handleUploadFiles(e.dataTransfer.files);
              }}
              style={{
                border: `2px dashed ${draggingDoc ? "var(--granite)" : "var(--taupe)"}`,
                background: draggingDoc ? "var(--granite-tint)" : "var(--paper)",
                borderRadius: 14,
                padding: 26,
                textAlign: "center",
                cursor: "pointer",
                display: "grid",
                gap: 8,
                justifyItems: "center",
              }}
            >
              <UploadCloud size={26} color="#466362" />
              <span>{t("dashboard.documents.uploadTitle")}</span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                style={{ display: "none" }}
                onChange={(e) => handleUploadFiles(e.target.files)}
              />
            </label>
          </div>

          <div className="card table-wrap" style={{ padding: 0 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{t("dashboard.documents.label")}</th>
                  <th>{t("dashboard.documents.kind")}</th>
                  <th>{t("common.date")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data.documents.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ color: "var(--muted)" }}>
                      {t("dashboard.documents.empty")}
                    </td>
                  </tr>
                ) : (
                  data.documents.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <FileText size={16} color="#466362" />
                          <strong>{d.label}</strong>
                        </span>
                      </td>
                      <td>
                        <span className="badge badge-lavender">{d.kind}</span>
                      </td>
                      <td>{new Date(d.uploaded_at).toLocaleDateString()}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openAuthenticatedBlob(`/api/documents/${d.id}/file`)}
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: VITALS */}
      {tab === "vitals" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div className="grid-3">
            <VitalSparkline vitals={vitalsByType.weight} title={t("dashboard.vitals.weight")} color="#466362" />
            <VitalSparkline vitals={vitalsByType.bp} title={t("dashboard.vitals.bp")} color="#8896AB" />
            <VitalSparkline vitals={vitalsByType.glucose} title={t("dashboard.vitals.glucose")} color="#938581" />
          </div>

          <form className="card" onSubmit={handleSaveVital} style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
            <div className="field" style={{ minWidth: 200 }}>
              <label>{t("dashboard.vitals.recordVital")}</label>
              <select
                className="select"
                value={vitalType}
                onChange={(e) => setVitalType(e.target.value as "weight" | "bp" | "glucose")}
              >
                <option value="weight">{t("dashboard.vitals.weight")}</option>
                <option value="bp">{t("dashboard.vitals.bp")}</option>
                <option value="glucose">{t("dashboard.vitals.glucose")}</option>
              </select>
            </div>
            <div className="field" style={{ flex: "1 1 180px" }}>
              <label>{t("dashboard.vitals.value")}</label>
              <input
                className="input"
                required
                placeholder={vitalType === "bp" ? "120/80" : vitalType === "weight" ? "72.5" : "98"}
                value={vitalValue}
                onChange={(e) => setVitalValue(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary">
              {t("common.add")}
            </button>
          </form>

          <div className="card table-wrap" style={{ padding: 0 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{t("common.date")}</th>
                  <th>Type</th>
                  <th>{t("dashboard.vitals.value")}</th>
                </tr>
              </thead>
              <tbody>
                {data.vitals.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ color: "var(--muted)" }}>
                      {t("dashboard.vitals.empty")}
                    </td>
                  </tr>
                ) : (
                  data.vitals.map((v) => (
                    <tr key={v.id}>
                      <td>{new Date(v.recorded_at).toLocaleString()}</td>
                      <td>{t(`dashboard.vitals.${v.vital_type}`)}</td>
                      <td>
                        <strong>
                          {v.value} {v.unit}
                        </strong>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: BILLING (P1) */}
      {tab === "billing" && (
        <div style={{ display: "grid", gap: 16 }}>
          <form className="card" onSubmit={handleCreateInvoice} style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
            <div className="field" style={{ flex: "1 1 200px" }}>
              <label>{t("dashboard.billing.newInvoice")}</label>
              <input className="input" value={invDesc} onChange={(e) => setInvDesc(e.target.value)} required />
            </div>
            <div className="field" style={{ width: 120 }}>
              <label>{t("dashboard.billing.amount")}</label>
              <input className="input" type="number" step="0.01" value={invAmount} onChange={(e) => setInvAmount(e.target.value)} required />
            </div>
            <div className="field" style={{ width: 120 }}>
              <label>{t("dashboard.billing.paidAmount")}</label>
              <input className="input" type="number" step="0.01" value={invPaid} onChange={(e) => setInvPaid(e.target.value)} required />
            </div>
            <button type="submit" className="btn btn-primary">
              {t("common.add")}
            </button>
          </form>

          <div className="card table-wrap" style={{ padding: 0 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{t("common.date")}</th>
                  <th>Description</th>
                  <th>{t("dashboard.billing.amount")}</th>
                  <th>{t("dashboard.billing.paidAmount")}</th>
                  <th>{t("common.status")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data.invoices.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ color: "var(--muted)" }}>
                      {t("dashboard.billing.empty")}
                    </td>
                  </tr>
                ) : (
                  data.invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td>{new Date(inv.issued_at).toLocaleDateString()}</td>
                      <td>{inv.description}</td>
                      <td>
                        {inv.amount.toFixed(2)} {inv.currency}
                      </td>
                      <td>
                        {inv.paid_amount.toFixed(2)} {inv.currency}
                      </td>
                      <td>
                        <span className={`badge ${inv.status === "paid" ? "badge-granite" : "badge-taupe"}`}>
                          {t(`dashboard.billing.statuses.${inv.status}`)}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6 }}>
                          {inv.status !== "paid" && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleMarkInvoicePaid(inv.id)}
                            >
                              {t("dashboard.billing.markPaid")}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => openAuthenticatedBlob(`/api/invoices/${inv.id}/pdf`)}
                          >
                            <Printer size={14} />
                            {t("dashboard.billing.printReceipt")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editModalOpen && (
        <PatientModal
          patient={patient}
          onClose={() => setEditModalOpen(false)}
          onSaved={() => {
            setEditModalOpen(false);
            load();
          }}
        />
      )}

      {bookingOpen && (
        <BookingDrawer
          preselectedPatientId={patient.id}
          onClose={() => setBookingOpen(false)}
          onSaved={() => {
            setBookingOpen(false);
            load();
          }}
        />
      )}
    </div>
  );
}
