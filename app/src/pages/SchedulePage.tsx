import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarPlus, ChevronLeft, ChevronRight } from "lucide-react";
import { apiFetch, ApiRequestError } from "../api/client";
import { useI18n } from "../i18n";
import { BookingDrawer } from "../components/BookingDrawer";
import { useToast } from "../components/Toast";
import type { Appointment } from "../types";

interface SchedulePageProps {
  refreshKey: number;
}

const HOURS = Array.from({ length: 11 }, (_, i) => 8 + i); // 08:00 - 18:00

function startOfDay(d: Date): Date {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

function addDays(d: Date, n: number): Date {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}

export function SchedulePage({ refreshKey }: SchedulePageProps) {
  const { t } = useI18n();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [view, setView] = useState<"day" | "week">("day");
  const [cursorDate, setCursorDate] = useState<Date>(() => startOfDay(new Date()));
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [defaultStartIso, setDefaultStartIso] = useState<string | undefined>(undefined);
  const [editingAppt, setEditingAppt] = useState<Appointment | null>(null);
  const [draggedAppt, setDraggedAppt] = useState<Appointment | null>(null);

  const range = useMemo(() => {
    const start =
      view === "day"
        ? startOfDay(cursorDate)
        : addDays(startOfDay(cursorDate), -((cursorDate.getDay() + 6) % 7));
    const end = addDays(start, view === "day" ? 1 : 7);
    return { start, end };
  }, [cursorDate, view]);

  const load = async () => {
    const params = new URLSearchParams({
      from: range.start.toISOString(),
      to: range.end.toISOString(),
    });
    const list = await apiFetch<Appointment[]>(`/api/appointments?${params.toString()}`);
    setAppointments(list);
  };

  useEffect(() => {
    load();
  }, [range.start.getTime(), range.end.getTime(), refreshKey]);

  const weekDays = useMemo(() => {
    if (view === "day") return [range.start];
    return Array.from({ length: 6 }, (_, i) => addDays(range.start, i)); // Mon-Sat
  }, [range.start, view]);

  const openSlot = (day: Date, hour: number) => {
    const slot = new Date(day);
    slot.setHours(hour, 0, 0, 0);
    setEditingAppt(null);
    setDefaultStartIso(slot.toISOString());
    setDrawerOpen(true);
  };

  const handleDropOnSlot = async (day: Date, hour: number) => {
    if (!draggedAppt) return;
    const durationMs =
      new Date(draggedAppt.end_time).getTime() - new Date(draggedAppt.start_time).getTime();
    const nextStart = new Date(day);
    nextStart.setHours(hour, 0, 0, 0);
    const nextEnd = new Date(nextStart.getTime() + durationMs);

    try {
      await apiFetch(`/api/appointments/${draggedAppt.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          start_time: nextStart.toISOString(),
          end_time: nextEnd.toISOString(),
        }),
      });
      pushToast("Appointment rescheduled.", "success");
      load();
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 409) {
        pushToast(t("schedule.conflictError"), "error");
      } else {
        pushToast("Could not reschedule appointment.", "error");
      }
    } finally {
      setDraggedAppt(null);
    }
  };

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1>{t("schedule.title")}</h1>
          <p style={{ color: "var(--muted)", margin: "4px 0 0", fontSize: "0.86rem" }}>
            {t("schedule.dragHint")}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setCursorDate((d) => addDays(d, view === "day" ? -1 : -7))}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setCursorDate(startOfDay(new Date()))}
          >
            {t("schedule.todayBtn")}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setCursorDate((d) => addDays(d, view === "day" ? 1 : 7))}
          >
            <ChevronRight size={16} />
          </button>

          <div style={{ display: "inline-flex", border: "1px solid var(--line-warm)", borderRadius: 12, overflow: "hidden" }}>
            <button
              type="button"
              className={`btn btn-sm ${view === "day" ? "btn-primary" : "btn-ghost"}`}
              style={{ borderRadius: 0 }}
              onClick={() => setView("day")}
            >
              {t("schedule.dayView")}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${view === "week" ? "btn-primary" : "btn-ghost"}`}
              style={{ borderRadius: 0 }}
              onClick={() => setView("week")}
            >
              {t("schedule.weekView")}
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingAppt(null);
              setDefaultStartIso(undefined);
              setDrawerOpen(true);
            }}
          >
            <CalendarPlus size={16} />
            {t("schedule.bookSlot")}
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${weekDays.length}, minmax(220px, 1fr))`,
          }}
        >
          {weekDays.map((day) => {
            const dayLabel = day.toLocaleDateString(undefined, {
              weekday: "short",
              month: "short",
              day: "numeric",
            });
            return (
              <div key={day.toISOString()} style={{ borderRight: "1px solid var(--line)" }}>
                <div
                  style={{
                    padding: "12px 14px",
                    borderBottom: "1px solid var(--line-warm)",
                    background: "var(--granite-tint)",
                    fontWeight: 700,
                    color: "var(--granite)",
                  }}
                >
                  {dayLabel}
                </div>

                {HOURS.map((hour) => {
                  const slotStart = new Date(day);
                  slotStart.setHours(hour, 0, 0, 0);
                  const slotEnd = new Date(day);
                  slotEnd.setHours(hour + 1, 0, 0, 0);

                  const inSlot = appointments.filter((a) => {
                    const s = new Date(a.start_time);
                    return s >= slotStart && s < slotEnd;
                  });

                  return (
                    <div
                      key={hour}
                      className="calendar-slot"
                      onClick={() => {
                        if (inSlot.length === 0) openSlot(day, hour);
                      }}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDropOnSlot(day, hour);
                      }}
                    >
                      <div className="calendar-hour">{String(hour).padStart(2, "0")}:00</div>
                      <div style={{ flex: 1, display: "grid", gap: 6 }}>
                        {inSlot.map((appt) => (
                          <div
                            key={appt.id}
                            draggable
                            onDragStart={() => setDraggedAppt(appt)}
                            className={`appt-chip status-${appt.status}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingAppt(appt);
                              setDrawerOpen(true);
                            }}
                          >
                            <div>
                              <strong>{appt.patient_name}</strong>
                              <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                                {new Date(appt.start_time).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}{" "}
                                · {appt.reason || "Consultation"}
                              </div>
                            </div>
                            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                              <span className="badge badge-taupe">
                                {t(`schedule.statuses.${appt.status}`)}
                              </span>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/patients/${appt.patient_id}`);
                                }}
                              >
                                File
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {drawerOpen && (
        <BookingDrawer
          defaultStartIso={defaultStartIso}
          appointment={editingAppt}
          onClose={() => setDrawerOpen(false)}
          onSaved={() => {
            setDrawerOpen(false);
            load();
          }}
        />
      )}
    </div>
  );
}
