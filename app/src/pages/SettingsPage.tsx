import React, { useEffect, useState } from "react";
import { Download, FileArchive, ImagePlus, KeyRound, ShieldCheck, Upload } from "lucide-react";
import { apiFetch, apiFetchBlob, ApiRequestError } from "../api/client";
import { useI18n } from "../i18n";
import { useToast } from "../components/Toast";
import type { AuditLogEntry, AuthStatus, ClinicSettings } from "../types";

export function SettingsPage() {
  const { t, lang, setLang } = useI18n();
  const { pushToast } = useToast();

  const [settings, setSettings] = useState<ClinicSettings>({
    clinic_name: "MediDesk Clinic",
    doctor_name: "Dr. MediDesk",
    specialty: "General Practice",
    clinic_phone: "",
    clinic_address: "",
    work_start: "08:30",
    work_end: "18:00",
    slot_minutes: 30,
    language: lang,
    currency: "EUR",
  });
  const [newPin, setNewPin] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [logoFilename, setLogoFilename] = useState<string | null>(null);
  const [logoVersion, setLogoVersion] = useState(0);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [version, setVersion] = useState("1.0.0");
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const load = async () => {
    const [s, a, v, logs] = await Promise.all([
      apiFetch<ClinicSettings>("/api/settings"),
      apiFetch<AuthStatus>("/api/auth/status"),
      apiFetch<{ version: string }>("/api/version"),
      apiFetch<AuditLogEntry[]>("/api/audit?limit=25"),
    ]);
    setSettings(s);
    setAuthStatus(a);
    setVersion(v.version);
    setAuditLogs(logs);
  };

  useEffect(() => {
    load();
  }, []);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await apiFetch<ClinicSettings>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    });
    setSettings(updated);
    setLang(updated.language);
    pushToast("Clinic settings saved.", "success");
  };

  const handleLogoUpload = async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    const updated = await apiFetch<ClinicSettings>("/api/settings/logo", {
      method: "POST",
      body: fd,
    });
    setSettings(updated);
    setLogoFilename(file.name);
    setLogoVersion((v) => v + 1);
    pushToast("Clinic logo updated.", "success");
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin.length < 4) {
      pushToast(t("auth.pinTooShort"), "error");
      return;
    }
    await apiFetch("/api/auth/change-pin", {
      method: "POST",
      body: JSON.stringify({ pin: newPin }),
    });
    setNewPin("");
    pushToast("PIN updated. Re-unlock required on next session.", "success");
  };

  const handleExportBackup = async () => {
    if (passphrase.length < 4) {
      pushToast("Enter at least 4 characters for the backup passphrase.", "error");
      return;
    }
    const fd = new FormData();
    fd.append("passphrase", passphrase);
    const blob = await apiFetchBlob("/api/backup", { method: "POST", body: fd });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `medidesk-backup-${new Date().toISOString().slice(0, 10)}.mdbk`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast("Encrypted .mdbk backup downloaded.", "success");
  };

  const handleRestoreBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreFile || passphrase.length < 4) {
      pushToast("Select a .mdbk file and enter its passphrase.", "error");
      return;
    }
    const fd = new FormData();
    fd.append("passphrase", passphrase);
    fd.append("file", restoreFile);
    try {
      await apiFetch("/api/restore", { method: "POST", body: fd });
      pushToast("Backup restored successfully.", "success");
      load();
    } catch (err) {
      pushToast(err instanceof ApiRequestError ? err.message : "Restore failed.", "error");
    }
  };

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <h1>{t("settings.title")}</h1>

      <form className="card" onSubmit={saveSettings} style={{ display: "grid", gap: 16 }}>
        <h3>{t("settings.clinicSection")}</h3>
        <div className="grid-2">
          <div className="field">
            <label>{t("settings.clinicName")}</label>
            <input
              className="input"
              value={settings.clinic_name}
              onChange={(e) => setSettings({ ...settings, clinic_name: e.target.value })}
            />
          </div>
          <div className="field">
            <label>{t("settings.doctorName")}</label>
            <input
              className="input"
              value={settings.doctor_name}
              onChange={(e) => setSettings({ ...settings, doctor_name: e.target.value })}
            />
          </div>
          <div className="field">
            <label>{t("settings.specialty")}</label>
            <input
              className="input"
              value={settings.specialty}
              onChange={(e) => setSettings({ ...settings, specialty: e.target.value })}
            />
          </div>
          <div className="field">
            <label>{t("settings.clinicPhone")}</label>
            <input
              className="input"
              value={settings.clinic_phone}
              onChange={(e) => setSettings({ ...settings, clinic_phone: e.target.value })}
            />
          </div>
        </div>
        <div className="field">
          <label>{t("settings.clinicAddress")}</label>
          <input
            className="input"
            value={settings.clinic_address}
            onChange={(e) => setSettings({ ...settings, clinic_address: e.target.value })}
          />
        </div>

        <div className="field">
          <label>{t("settings.logoUpload")}</label>
          <label className="file-picker" style={{ cursor: "pointer" }}>
            <input
              type="file"
              accept=".png,.jpg,.jpeg"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleLogoUpload(f);
              }}
            />
            {settings.logo_filename && (
              <img
                src={`/api/settings/logo?v=${logoVersion}`}
                alt="Clinic logo"
                className="file-picker-thumb"
              />
            )}
            <span className="file-picker-btn">
              <ImagePlus size={15} />
              {t("settings.chooseImage")}
            </span>
            <span className="file-picker-meta">
              {logoFilename || settings.logo_filename || t("settings.noFileSelected")}
            </span>
          </label>
        </div>

        <h3>{t("settings.scheduleSection")}</h3>
        <div className="grid-3">
          <div className="field">
            <label>{t("settings.workStart")}</label>
            <input
              className="input"
              type="time"
              value={settings.work_start}
              onChange={(e) => setSettings({ ...settings, work_start: e.target.value })}
            />
          </div>
          <div className="field">
            <label>{t("settings.workEnd")}</label>
            <input
              className="input"
              type="time"
              value={settings.work_end}
              onChange={(e) => setSettings({ ...settings, work_end: e.target.value })}
            />
          </div>
          <div className="field">
            <label>{t("settings.slotMinutes")}</label>
            <select
              className="select"
              value={settings.slot_minutes}
              onChange={(e) => setSettings({ ...settings, slot_minutes: Number(e.target.value) })}
            >
              {[15, 30, 45, 60].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid-2">
          <div className="field">
            <label>{t("settings.languageSection")}</label>
            <select
              className="select"
              value={settings.language}
              onChange={(e) => setSettings({ ...settings, language: e.target.value as "en" | "fr" })}
            >
              <option value="en">English</option>
              <option value="fr">Français</option>
            </select>
          </div>
          <div className="field">
            <label>Currency</label>
            <input
              className="input"
              value={settings.currency}
              onChange={(e) => setSettings({ ...settings, currency: e.target.value })}
            />
          </div>
        </div>

        <div>
          <button type="submit" className="btn btn-primary">
            {t("common.save")}
          </button>
        </div>
      </form>

      {/* Backup & Restore */}
      <section className="card" style={{ display: "grid", gap: 14 }}>
        <h3>{t("settings.backupSection")}</h3>
        <p style={{ color: "var(--muted)", margin: 0 }}>{t("settings.backupHint")}</p>
        <div className="field" style={{ maxWidth: 380 }}>
          <label>{t("settings.backupPassphrase")}</label>
          <input
            className="input"
            type="password"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            placeholder="Min. 4 characters"
          />
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" className="btn btn-primary" onClick={handleExportBackup}>
            <Download size={16} />
            {t("settings.exportBackup")}
          </button>

          <form onSubmit={handleRestoreBackup} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <label className="file-picker" style={{ cursor: "pointer", padding: "6px 12px" }}>
              <input
                type="file"
                accept=".mdbk"
                style={{ display: "none" }}
                onChange={(e) => setRestoreFile(e.target.files?.[0] ?? null)}
              />
              <span className="file-picker-btn">
                <FileArchive size={15} />
                {t("settings.chooseBackupFile")}
              </span>
              <span className="file-picker-meta">
                {restoreFile ? restoreFile.name : t("settings.noFileSelected")}
              </span>
            </label>
            <button type="submit" className="btn btn-secondary">
              <Upload size={16} />
              {t("settings.restoreBackup")}
            </button>
          </form>
        </div>
      </section>

      <div className="grid-2">
        <form className="card" onSubmit={handleChangePin} style={{ display: "grid", gap: 12 }}>
          <h3>{t("settings.securitySection")}</h3>
          <div className="field">
            <label>{t("settings.changePin")}</label>
            <input
              className="input"
              type="password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="New PIN (min 4 chars)"
            />
          </div>
          <button type="submit" className="btn btn-secondary">
            <KeyRound size={15} />
            {t("settings.changePin")}
          </button>
        </form>

        <section className="card" style={{ display: "grid", gap: 10 }}>
          <h3>{t("settings.updatesSection")}</h3>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldCheck size={18} color="#466362" />
            <span>
              MediDesk v{version} ·{" "}
              {authStatus?.license.licensed
                ? `${t("auth.licenseActive")} (${authStatus.license.days_remaining}d offline grace)`
                : t("auth.licenseTrial")}
            </span>
          </div>
        </section>
      </div>

      {/* Audit Log */}
      <section className="card" style={{ display: "grid", gap: 12 }}>
        <h3>{t("settings.auditSection")}</h3>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td>{new Date(log.created_at).toLocaleString()}</td>
                  <td>
                    <span className="badge badge-lavender">{log.action}</span>
                  </td>
                  <td>
                    {log.entity_type} #{log.entity_id}
                  </td>
                  <td style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                    {JSON.stringify(log.details_json)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
