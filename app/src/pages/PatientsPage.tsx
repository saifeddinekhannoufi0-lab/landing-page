import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Trash2, UserPlus } from "lucide-react";
import { apiFetch } from "../api/client";
import { useI18n } from "../i18n";
import { PatientModal } from "../components/PatientModal";
import { useToast } from "../components/Toast";
import type { Patient } from "../types";

interface PatientsPageProps {
  refreshKey: number;
}

export function PatientsPage({ refreshKey }: PatientsPageProps) {
  const { t } = useI18n();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Patient | null>(null);

  const load = async () => {
    try {
      const list = await apiFetch<Patient[]>("/api/patients");
      setPatients(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [refreshKey]);

  const allTags = useMemo(() => {
    const s = new Set<string>();
    patients.forEach((p) => p.tags.forEach((tag) => s.add(tag)));
    return Array.from(s).sort();
  }, [patients]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return patients.filter((p) => {
      if (selectedTag && !p.tags.includes(selectedTag)) return false;
      if (!q) return true;
      const hay = `${p.first_name} ${p.last_name} ${p.phone ?? ""} ${p.id} ${p.tags.join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [patients, query, selectedTag]);

  const handleDelete = async (patient: Patient) => {
    await apiFetch(`/api/patients/${patient.id}`, { method: "DELETE" });
    pushToast(`${patient.first_name} ${patient.last_name} archived.`, "success");
    setConfirmDelete(null);
    load();
  };

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1>{t("patients.title")}</h1>
          <p style={{ color: "var(--muted)", margin: "4px 0 0" }}>{t("patients.subtitle")}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowModal(true)}>
          <UserPlus size={16} />
          {t("patients.addPatient")}
        </button>
      </div>

      <div className="card" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 280px" }}>
          <Search
            size={16}
            style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }}
          />
          <input
            data-global-search
            className="input"
            style={{ paddingLeft: 36 }}
            placeholder={t("patients.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="select"
          style={{ width: 220 }}
          value={selectedTag}
          onChange={(e) => setSelectedTag(e.target.value)}
        >
          <option value="">{t("common.all")}</option>
          {allTags.map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="card" style={{ display: "grid", gap: 10 }}>
          <div className="skeleton" />
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h3>{t("patients.emptyTitle")}</h3>
          <p style={{ color: "var(--muted)", maxWidth: 460, margin: 0 }}>{t("patients.emptyBody")}</p>
          <button type="button" className="btn btn-primary" onClick={() => setShowModal(true)}>
            <UserPlus size={16} />
            {t("patients.addPatient")}
          </button>
        </div>
      ) : (
        <div className="card table-wrap" style={{ padding: 0 }}>
          <table className="table">
            <thead>
              <tr>
                <th>{t("patients.columns.patient")}</th>
                <th>{t("patients.columns.age")}</th>
                <th>{t("patients.columns.phone")}</th>
                <th>{t("patients.columns.tags")}</th>
                <th>{t("patients.columns.lastVisit")}</th>
                <th>{t("patients.columns.attendance")}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} className="clickable" onClick={() => navigate(`/patients/${p.id}`)}>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span className="avatar">
                        {p.first_name[0]}
                        {p.last_name[0]}
                      </span>
                      <div>
                        <strong>
                          {p.first_name} {p.last_name}
                        </strong>
                        <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>ID #{p.id}</div>
                      </div>
                    </div>
                  </td>
                  <td>{p.age !== null ? `${p.age}` : "—"}</td>
                  <td>{p.phone || "—"}</td>
                  <td>
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      {p.allergies.length > 0 && (
                        <span className="badge badge-danger">{p.allergies.length} allergy</span>
                      )}
                      {p.tags.map((tag) => (
                        <span key={tag} className="badge badge-granite">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    {p.last_visit_date ? new Date(p.last_visit_date).toLocaleDateString() : "—"}
                  </td>
                  <td>
                    <span className="badge badge-taupe">
                      {p.attendance.shows}✓ / {p.attendance.no_shows}✗
                    </span>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={t("common.delete")}
                      onClick={() => setConfirmDelete(p)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <PatientModal
          onClose={() => setShowModal(false)}
          onSaved={(saved) => {
            setShowModal(false);
            navigate(`/patients/${saved.id}`);
          }}
        />
      )}

      {confirmDelete && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal" style={{ maxWidth: 440 }}>
            <h3>{t("patients.deleteConfirmTitle")}</h3>
            <p style={{ color: "var(--muted)", margin: 0 }}>{t("patients.deleteConfirmBody")}</p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(null)}>
                {t("common.cancel")}
              </button>
              <button type="button" className="btn btn-danger" onClick={() => handleDelete(confirmDelete)}>
                {t("common.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
