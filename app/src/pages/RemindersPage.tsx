import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, MessageSquare, Phone } from "lucide-react";
import { apiFetch } from "../api/client";
import { useI18n } from "../i18n";
import { useToast } from "../components/Toast";
import type { Appointment, ClinicSettings } from "../types";

export function RemindersPage() {
  const { t } = useI18n();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [items, setItems] = useState<Appointment[]>([]);
  const [clinicName, setClinicName] = useState("MediDesk");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const [list, settings] = await Promise.all([
        apiFetch<Appointment[]>("/api/appointments/tomorrow"),
        apiFetch<ClinicSettings>("/api/settings"),
      ]);
      setItems(list);
      if (settings.clinic_name) setClinicName(settings.clinic_name);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markSent = async (appt: Appointment) => {
    await apiFetch(`/api/appointments/${appt.id}`, {
      method: "PATCH",
      body: JSON.stringify({ mark_reminder_sent: true }),
    });
    pushToast("Reminder marked as sent.", "success");
    load();
  };

  const buildMessage = (appt: Appointment) => {
    const time = new Date(appt.start_time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return t("reminders.template", {
      name: appt.patient_name,
      clinic: clinicName,
      time,
    });
  };

  const normalizeWaPhone = (phone: string | null) => (phone ?? "").replace(/[^0-9]/g, "");

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div>
        <h1>{t("reminders.title")}</h1>
        <p style={{ color: "var(--muted)", margin: "4px 0 0" }}>{t("reminders.subtitle")}</p>
      </div>

      {loading ? (
        <div className="card">
          <div className="skeleton" />
        </div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <p style={{ color: "var(--muted)", margin: 0 }}>{t("reminders.empty")}</p>
        </div>
      ) : (
        <div className="card table-wrap" style={{ padding: 0 }}>
          <table className="table">
            <thead>
              <tr>
                <th>Time</th>
                <th>{t("schedule.patient")}</th>
                <th>{t("schedule.phone")}</th>
                <th>{t("common.status")}</th>
                <th>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((appt) => {
                const msg = encodeURIComponent(buildMessage(appt));
                const waDigits = normalizeWaPhone(appt.patient_phone);
                return (
                  <tr key={appt.id}>
                    <td>
                      <strong>
                        {new Date(appt.start_time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </strong>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => navigate(`/patients/${appt.patient_id}`)}
                      >
                        {appt.patient_name}
                      </button>
                    </td>
                    <td>{appt.patient_phone || "—"}</td>
                    <td>
                      {appt.reminder_sent_at ? (
                        <span className="badge badge-granite">
                          {t("reminders.sentAt")} {new Date(appt.reminder_sent_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      ) : (
                        <span className="badge badge-taupe">{t("reminders.notSent")}</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {appt.patient_phone && (
                          <a
                            className="btn btn-secondary btn-sm"
                            href={`sms:${appt.patient_phone}?body=${msg}`}
                            onClick={() => markSent(appt)}
                          >
                            <Phone size={14} />
                            {t("reminders.sendSms")}
                          </a>
                        )}
                        {waDigits && (
                          <a
                            className="btn btn-primary btn-sm"
                            href={`https://wa.me/${waDigits}?text=${msg}`}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => markSent(appt)}
                          >
                            <MessageSquare size={14} />
                            {t("reminders.sendWhatsapp")}
                          </a>
                        )}
                        {!appt.reminder_sent_at && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => markSent(appt)}
                          >
                            <CheckCircle2 size={14} />
                            {t("reminders.markSent")}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
