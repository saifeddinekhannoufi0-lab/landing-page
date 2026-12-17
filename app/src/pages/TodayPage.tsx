import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarPlus, Clock, UserCheck, UserPlus } from "lucide-react";
import { apiFetch } from "../api/client";
import { useI18n } from "../i18n";
import { useToast } from "../components/Toast";
import type { AppointmentStatus, FollowupDue, TodayReport } from "../types";

interface TodayPageProps {
  onQuickNewPatient: () => void;
  onQuickBook: () => void;
  refreshKey: number;
}

export function TodayPage({ onQuickNewPatient, onQuickBook, refreshKey }: TodayPageProps) {
  const { t } = useI18n();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [report, setReport] = useState<TodayReport | null>(null);
  const [followups, setFollowups] = useState<FollowupDue[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const [rep, fu] = await Promise.all([
        apiFetch<TodayReport>("/api/reports/today"),
        apiFetch<FollowupDue[]>("/api/followups/due"),
      ]);
      setReport(rep);
      setFollowups(fu);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [refreshKey]);

  const updateStatus = async (apptId: number, status: AppointmentStatus) => {
    await apiFetch(`/api/appointments/${apptId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    pushToast(`Status updated to ${status}`, "success");
    load();
  };

  const fmtTime = (iso: string) =>
    new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  if (loading) {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div className="skeleton" style={{ width: 220, height: 32 }} />
        <div className="grid-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="card">
              <div className="skeleton" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1>{t("today.title")}</h1>
          <p style={{ color: "var(--muted)", margin: "4px 0 0" }}>{t("today.subtitle")}</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn btn-secondary" onClick={onQuickNewPatient}>
            <UserPlus size={16} />
            {t("nav.newPatient")}
          </button>
          <button type="button" className="btn btn-primary" onClick={onQuickBook}>
            <CalendarPlus size={16} />
            {t("nav.newAppointment")}
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid-4">
        <div className="card">
          <small style={{ color: "var(--muted)" }}>{t("today.quickStats.total")}</small>
          <div style={{ fontSize: "1.8rem", fontWeight: 700, color: "var(--granite)" }}>
            {report?.counts.total ?? 0}
          </div>
        </div>
        <div className="card">
          <small style={{ color: "var(--muted)" }}>{t("today.quickStats.arrived")}</small>
          <div style={{ fontSize: "1.8rem", fontWeight: 700, color: "var(--lavender)" }}>
            {(report?.counts.arrived ?? 0) + (report?.counts.in_consultation ?? 0)}
          </div>
        </div>
        <div className="card">
          <small style={{ color: "var(--muted)" }}>{t("today.quickStats.done")}</small>
          <div style={{ fontSize: "1.8rem", fontWeight: 700, color: "var(--taupe-dark)" }}>
            {report?.counts.done ?? 0}
          </div>
        </div>
        <div className="card">
          <small style={{ color: "var(--muted)" }}>{t("today.quickStats.revenue")}</small>
          <div style={{ fontSize: "1.8rem", fontWeight: 700, color: "var(--granite)" }}>
            {report?.revenue.collected.toFixed(0) ?? "0"} / {report?.revenue.billed.toFixed(0) ?? "0"}
          </div>
        </div>
      </div>

      <div className="grid-2">
        {/* Next Patient Card */}
        <section className="card-tint" style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Clock size={18} color="#466362" />
            <h3>{t("today.nextPatient")}</h3>
          </div>
          {report?.next_patient ? (
            <div className="card" style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <div>
                  <strong style={{ fontSize: "1.1rem" }}>{report.next_patient.patient_name}</strong>
                  <div style={{ color: "var(--muted)", fontSize: "0.88rem" }}>
                    {fmtTime(report.next_patient.start_time)} – {fmtTime(report.next_patient.end_time)} ·{" "}
                    {report.next_patient.reason || "Consultation"}
                  </div>
                </div>
                <span className="badge badge-granite">
                  {t(`schedule.statuses.${report.next_patient.status}`)}
                </span>
              </div>
              {report.next_patient.patient_allergies.length > 0 && (
                <div className="badge badge-danger">
                  {t("dashboard.allergyBanner")}: {report.next_patient.patient_allergies.join(", ")}
                </div>
              )}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => navigate(`/patients/${report.next_patient!.patient_id}`)}
                >
                  {t("today.openDashboard")}
                </button>
                {report.next_patient.status === "booked" && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => updateStatus(report.next_patient!.id, "arrived")}
                  >
                    {t("today.checkIn")}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <p style={{ color: "var(--muted)", margin: 0 }}>{t("today.noNextPatient")}</p>
          )}
        </section>

        {/* Waiting Room Queue (P1) */}
        <section className="card" style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <UserCheck size={18} color="#466362" />
            <h3>{t("today.waitingQueue")}</h3>
          </div>
          {report && report.waiting_queue.length > 0 ? (
            <div style={{ display: "grid", gap: 8 }}>
              {report.waiting_queue.map((appt) => (
                <div
                  key={appt.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 12px",
                    background: "var(--lavender-tint)",
                    borderRadius: 12,
                  }}
                >
                  <div>
                    <strong>{appt.patient_name}</strong>
                    <div style={{ fontSize: "0.82rem", color: "var(--muted)" }}>
                      {fmtTime(appt.start_time)} · {t(`schedule.statuses.${appt.status}`)}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {appt.status === "arrived" && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => updateStatus(appt.id, "in_consultation")}
                      >
                        {t("today.startVisit")}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => updateStatus(appt.id, "done")}
                    >
                      {t("today.markDone")}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: "var(--muted)", margin: 0 }}>—</p>
          )}
        </section>
      </div>

      {/* Today's full appointment list */}
      <section className="card" style={{ display: "grid", gap: 14 }}>
        <h3>{t("today.todayAppointments")}</h3>
        {report && report.appointments.length > 0 ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>{t("schedule.patient")}</th>
                  <th>{t("schedule.reason")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {report.appointments.map((appt) => (
                  <tr key={appt.id}>
                    <td>
                      <strong>{fmtTime(appt.start_time)}</strong>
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
                    <td>{appt.reason || "—"}</td>
                    <td>
                      <span className="badge badge-lavender">{t(`schedule.statuses.${appt.status}`)}</span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {appt.status === "booked" && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => updateStatus(appt.id, "arrived")}
                          >
                            {t("today.checkIn")}
                          </button>
                        )}
                        {(appt.status === "booked" || appt.status === "arrived") && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => updateStatus(appt.id, "in_consultation")}
                          >
                            {t("today.startVisit")}
                          </button>
                        )}
                        {appt.status !== "done" && appt.status !== "cancelled" && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => updateStatus(appt.id, "done")}
                          >
                            {t("today.markDone")}
                          </button>
                        )}
                        {appt.status === "booked" && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => updateStatus(appt.id, "no_show")}
                          >
                            {t("today.markNoShow")}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <p style={{ margin: 0, color: "var(--muted)" }}>{t("today.emptyAppointments")}</p>
            <button type="button" className="btn btn-primary" onClick={onQuickBook}>
              {t("today.bookFirst")}
            </button>
          </div>
        )}
      </section>

      {/* Recall list: follow-ups due this week */}
      <section className="card" style={{ display: "grid", gap: 12 }}>
        <h3>{t("today.followupsDue")}</h3>
        {followups.length > 0 ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("schedule.patient")}</th>
                  <th>{t("schedule.phone")}</th>
                  <th>{t("dashboard.visits.followupDate")}</th>
                  <th>{t("dashboard.visits.diagnosis")}</th>
                </tr>
              </thead>
              <tbody>
                {followups.map((item) => (
                  <tr
                    key={`${item.patient_id}-${item.visit_id}`}
                    className="clickable"
                    onClick={() => navigate(`/patients/${item.patient_id}`)}
                  >
                    <td>
                      <strong>{item.patient_name}</strong>
                    </td>
                    <td>{item.phone || "—"}</td>
                    <td>
                      <span className="badge badge-taupe">{item.followup_date}</span>
                    </td>
                    <td>{item.reason || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ color: "var(--muted)", margin: 0 }}>{t("today.noFollowups")}</p>
        )}
      </section>
    </div>
  );
}
