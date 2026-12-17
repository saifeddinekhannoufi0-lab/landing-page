import React, { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { apiFetch, ApiRequestError } from "../api/client";
import { useI18n } from "../i18n";
import { useToast } from "./Toast";
import type { Appointment, Patient } from "../types";

interface BookingDrawerProps {
  defaultStartIso?: string;
  preselectedPatientId?: number;
  appointment?: Appointment | null;
  onClose: () => void;
  onSaved: (appt: Appointment) => void;
}

function toLocalInputValue(iso?: string): string {
  const dt = iso ? new Date(iso) : new Date();
  if (!iso) {
    dt.setMinutes(dt.getMinutes() < 30 ? 30 : 0);
    if (dt.getMinutes() === 0) dt.setHours(dt.getHours() + 1);
    dt.setSeconds(0, 0);
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export function BookingDrawer({
  defaultStartIso,
  preselectedPatientId,
  appointment,
  onClose,
  onSaved,
}: BookingDrawerProps) {
  const { t } = useI18n();
  const { pushToast } = useToast();

  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState("");
  const [patientId, setPatientId] = useState<number | "">(
    appointment?.patient_id ?? preselectedPatientId ?? ""
  );
  const [inlineCreate, setInlineCreate] = useState(false);
  const [newFirst, setNewFirst] = useState("");
  const [newLast, setNewLast] = useState("");
  const [newPhone, setNewPhone] = useState("");

  const [startLocal, setStartLocal] = useState(() =>
    toLocalInputValue(appointment?.start_time ?? defaultStartIso)
  );
  const [duration, setDuration] = useState<number>(() => {
    if (appointment) {
      return Math.max(
        15,
        Math.round(
          (new Date(appointment.end_time).getTime() - new Date(appointment.start_time).getTime()) / 60000
        )
      );
    }
    return 30;
  });
  const [reason, setReason] = useState(appointment?.reason ?? "");
  const [status, setStatus] = useState(appointment?.status ?? "booked");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<Patient[]>(`/api/patients${search ? `?q=${encodeURIComponent(search)}` : ""}`)
      .then((list) => setPatients(list))
      .catch(() => {});
  }, [search]);

  const selectedPatient = patients.find((p) => p.id === Number(patientId));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      let targetPatientId = Number(patientId);
      if (inlineCreate) {
        const created = await apiFetch<Patient>("/api/patients", {
          method: "POST",
          body: JSON.stringify({
            first_name: newFirst.trim(),
            last_name: newLast.trim(),
            phone: newPhone.trim() || null,
          }),
        });
        targetPatientId = created.id;
      }

      if (!targetPatientId) {
        setError("Please select or create a patient.");
        setSaving(false);
        return;
      }

      const startDt = new Date(startLocal);
      const endDt = new Date(startDt.getTime() + duration * 60000);

      const saved = appointment
        ? await apiFetch<Appointment>(`/api/appointments/${appointment.id}`, {
            method: "PATCH",
            body: JSON.stringify({
              patient_id: targetPatientId,
              start_time: startDt.toISOString(),
              end_time: endDt.toISOString(),
              reason,
              status,
            }),
          })
        : await apiFetch<Appointment>("/api/appointments", {
            method: "POST",
            body: JSON.stringify({
              patient_id: targetPatientId,
              start_time: startDt.toISOString(),
              end_time: endDt.toISOString(),
              reason,
              status,
            }),
          });

      pushToast("Appointment saved.", "success");
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 409) {
        setError(t("schedule.conflictError"));
      } else if (err instanceof ApiRequestError) {
        setError(err.message);
      } else {
        setError("Failed to save appointment.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <form className="modal" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2>{appointment ? t("schedule.editBooking") : t("schedule.bookSlot")}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {error && (
          <div className="allergy-banner" role="alert">
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <AlertTriangle size={18} color="#A2635C" />
              <strong>{error}</strong>
            </span>
          </div>
        )}

        {!inlineCreate ? (
          <div className="field">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label>{t("schedule.patient")} *</label>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setInlineCreate(true)}
              >
                {t("schedule.createInlinePatient")}
              </button>
            </div>
            <input
              className="input"
              placeholder={t("schedule.searchOrCreate")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="select"
              value={patientId}
              onChange={(e) => setPatientId(e.target.value ? Number(e.target.value) : "")}
              required
            >
              <option value="">-- {t("schedule.patient")} --</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.first_name} {p.last_name} {p.phone ? `(${p.phone})` : ""}
                </option>
              ))}
            </select>
            {selectedPatient && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                <span className="badge badge-taupe">
                  {selectedPatient.attendance.shows} {t("dashboard.attendance.shows")} ·{" "}
                  {selectedPatient.attendance.no_shows} {t("dashboard.attendance.noShows")}
                </span>
                {selectedPatient.allergies.length > 0 && (
                  <span className="badge badge-danger">
                    {t("dashboard.allergyBanner")}: {selectedPatient.allergies.join(", ")}
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="card-tint" style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong>{t("schedule.createInlinePatient")}</strong>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setInlineCreate(false)}>
                {t("common.cancel")}
              </button>
            </div>
            <div className="grid-2">
              <div className="field">
                <label>{t("schedule.firstName")} *</label>
                <input className="input" required value={newFirst} onChange={(e) => setNewFirst(e.target.value)} />
              </div>
              <div className="field">
                <label>{t("schedule.lastName")} *</label>
                <input className="input" required value={newLast} onChange={(e) => setNewLast(e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label>{t("schedule.phone")}</label>
              <input className="input" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
            </div>
          </div>
        )}

        <div className="grid-2">
          <div className="field">
            <label>{t("schedule.startTime")} *</label>
            <input
              className="input"
              type="datetime-local"
              required
              value={startLocal}
              onChange={(e) => setStartLocal(e.target.value)}
            />
          </div>
          <div className="field">
            <label>{t("schedule.duration")}</label>
            <select className="select" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              {[15, 30, 45, 60].map((m) => (
                <option key={m} value={m}>
                  {m} {t("schedule.minutes")}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label>{t("schedule.reason")}</label>
          <input
            className="input"
            placeholder="Routine follow-up, lab review..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>

        {appointment && (
          <div className="field">
            <label>{t("common.status")}</label>
            <select className="select" value={status} onChange={(e) => setStatus(e.target.value as Appointment["status"])}>
              <option value="booked">{t("schedule.statuses.booked")}</option>
              <option value="arrived">{t("schedule.statuses.arrived")}</option>
              <option value="in_consultation">{t("schedule.statuses.in_consultation")}</option>
              <option value="done">{t("schedule.statuses.done")}</option>
              <option value="no_show">{t("schedule.statuses.no_show")}</option>
              <option value="cancelled">{t("schedule.statuses.cancelled")}</option>
            </select>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? t("common.loading") : t("common.save")}
          </button>
        </div>
      </form>
    </div>
  );
}
