import React, { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Bell,
  Calendar,
  CalendarPlus,
  Lock,
  Settings,
  ShieldCheck,
  UserPlus,
  Users,
  Sun,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { useI18n } from "../i18n";
import type { ClinicSettings } from "../types";

interface LayoutProps {
  onLock: () => void;
  onQuickNewPatient: () => void;
  onQuickBook: () => void;
}

export function Layout({ onLock, onQuickNewPatient, onQuickBook }: LayoutProps) {
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const [clinicName, setClinicName] = useState("MediDesk");
  const [updateInfo, setUpdateInfo] = useState<{ update_available: boolean; latest_version: string } | null>(null);

  useEffect(() => {
    apiFetch<ClinicSettings>("/api/settings")
      .then((s) => {
        if (s.clinic_name) setClinicName(s.clinic_name);
        if (s.language === "en" || s.language === "fr") {
          setLang(s.language);
        }
      })
      .catch(() => {});

    apiFetch<{ update_available: boolean; latest_version: string }>("/api/updates/check")
      .then((res) => setUpdateInfo(res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      if (inInput) return;

      if (e.key === "/") {
        e.preventDefault();
        const searchInput = document.querySelector<HTMLInputElement>("[data-global-search]");
        if (searchInput) {
          searchInput.focus();
        } else {
          navigate("/patients");
        }
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        onQuickNewPatient();
      } else if (e.key === "b" || e.key === "B") {
        e.preventDefault();
        onQuickBook();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate, onQuickNewPatient, onQuickBook]);

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Primary Navigation">
        <NavLink to="/" className="sidebar-brand">
          <svg width="32" height="32" viewBox="0 0 34 34" aria-hidden="true">
            <rect width="34" height="34" rx="9" fill="#FAF8F7" />
            <path d="M17 9.5v15M9.5 17h15" stroke="#466362" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="24.5" cy="9.5" r="2.6" fill="#8896AB" />
          </svg>
          <div>
            <span>{t("brand.name")}</span>
            <small>{clinicName}</small>
          </div>
        </NavLink>

        <nav className="sidebar-nav">
          <NavLink to="/" end className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}>
            <Sun size={18} />
            <span>{t("nav.today")}</span>
          </NavLink>
          <NavLink to="/schedule" className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}>
            <Calendar size={18} />
            <span>{t("nav.schedule")}</span>
          </NavLink>
          <NavLink to="/patients" className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}>
            <Users size={18} />
            <span>{t("nav.patients")}</span>
          </NavLink>
          <NavLink to="/reminders" className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}>
            <Bell size={18} />
            <span>{t("nav.reminders")}</span>
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}>
            <Settings size={18} />
            <span>{t("nav.settings")}</span>
          </NavLink>
        </nav>

        <div className="sidebar-quick">
          <button type="button" className="btn btn-sidebar" onClick={onQuickNewPatient}>
            <UserPlus size={16} />
            <span>{t("nav.newPatient")} (N)</span>
          </button>
          <button type="button" className="btn btn-sidebar" onClick={onQuickBook}>
            <CalendarPlus size={16} />
            <span>{t("nav.newAppointment")} (B)</span>
          </button>
        </div>

        <div className="sidebar-footer">
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <ShieldCheck size={16} />
            <span>{t("common.offlineNotice")}</span>
          </div>
          <button type="button" className="btn btn-sidebar btn-sm" onClick={onLock}>
            <Lock size={14} />
            <span>{t("nav.lock")}</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-meta">
            <span className="badge badge-granite">SQLite Local · 127.0.0.1</span>
            {updateInfo?.update_available && (
              <NavLink to="/settings" className="badge badge-lavender" style={{ textDecoration: "none" }}>
                {t("common.updateAvailable")}: v{updateInfo.latest_version}
              </NavLink>
            )}
          </div>
          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setLang(lang === "en" ? "fr" : "en")}
              aria-label="Switch language"
            >
              {lang === "en" ? "EN / FR" : "FR / EN"}
            </button>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
