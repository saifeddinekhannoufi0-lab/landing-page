import React, { useState } from "react";
import { X } from "lucide-react";
import { apiFetch, ApiRequestError } from "../api/client";
import { useI18n } from "../i18n";
import { useToast } from "./Toast";
import type { Patient } from "../types";

interface PatientModalProps {
  patient?: Patient | null;
  onClose: () => void;
  onSaved: (patient: Patient) => void;
}

export function PatientModal({ patient, onClose, onSaved }: PatientModalProps) {
  const { t } = useI18n();
  const { pushToast } = useToast();

  const [firstName, setFirstName] = useState(patient?.first_name ?? "");
  const [lastName, setLastName] = useState(patient?.last_name ?? "");
  const [dob, setDob] = useState(patient?.dob ?? "");
  const [sex, setSex] = useState(patient?.sex ?? "F");
  const [phone, setPhone] = useState(patient?.phone ?? "");
  const [email, setEmail] = useState(patient?.email ?? "");
  const [address, setAddress] = useState(patient?.address ?? "");
  const [tags, setTags] = useState((patient?.tags ?? []).join(", "));
  const [allergies, setAllergies] = useState((patient?.allergies ?? []).join(", "));
  const [chronic, setChronic] = useState((patient?.chronic_conditions ?? []).join(", "));
  const [notes, setNotes] = useState(patient?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const splitList = (raw: string) =>
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      dob: dob || null,
      sex: sex || null,
      phone: phone.trim() || null,
      email: email.trim() || null,
      address: address.trim() || null,
      tags: splitList(tags),
      allergies: splitList(allergies),
      chronic_conditions: splitList(chronic),
      notes: notes.trim() || null,
    };

    try {
      const saved = patient
        ? await apiFetch<Patient>(`/api/patients/${patient.id}`, { method: "PATCH", body: JSON.stringify(payload) })
        : await apiFetch<Patient>("/api/patients", { method: "POST", body: JSON.stringify(payload) });
      pushToast(`${saved.first_name} ${saved.last_name} saved.`, "success");
      onSaved(saved);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Failed to save patient.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <form className="modal" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2>{patient ? t("dashboard.quickActions.editPatient") : t("patients.addPatient")}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label={t("common.close")}>
            <X size={16} />
          </button>
        </div>

        {error && <div className="allergy-banner">{error}</div>}

        <div className="grid-2">
          <div className="field">
            <label>{t("patients.form.firstName")} *</label>
            <input className="input" required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </div>
          <div className="field">
            <label>{t("patients.form.lastName")} *</label>
            <input className="input" required value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </div>
          <div className="field">
            <label>{t("patients.form.dob")}</label>
            <input className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
          </div>
          <div className="field">
            <label>{t("patients.form.sex")}</label>
            <select className="select" value={sex} onChange={(e) => setSex(e.target.value)}>
              <option value="F">{t("patients.form.sexOptions.F")}</option>
              <option value="M">{t("patients.form.sexOptions.M")}</option>
              <option value="O">{t("patients.form.sexOptions.O")}</option>
            </select>
          </div>
          <div className="field">
            <label>{t("patients.form.phone")}</label>
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="field">
            <label>{t("patients.form.email")}</label>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>

        <div className="field">
          <label>{t("patients.form.address")}</label>
          <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} />
        </div>

        <div className="grid-2">
          <div className="field">
            <label>{t("patients.form.allergies")}</label>
            <input
              className="input"
              placeholder="Penicillin, Ibuprofen"
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
            />
          </div>
          <div className="field">
            <label>{t("patients.form.chronic")}</label>
            <input
              className="input"
              placeholder="Hypertension, Type 2 Diabetes"
              value={chronic}
              onChange={(e) => setChronic(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label>{t("patients.form.tags")}</label>
          <input className="input" placeholder="diabetic, VIP" value={tags} onChange={(e) => setTags(e.target.value)} />
        </div>

        <div className="field">
          <label>{t("patients.form.notes")}</label>
          <textarea className="textarea" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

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
