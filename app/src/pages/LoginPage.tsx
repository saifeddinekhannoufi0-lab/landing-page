import React, { useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { apiFetch, ApiRequestError, setStoredToken } from "../api/client";
import { useI18n } from "../i18n";
import type { AuthStatus } from "../types";

interface LoginPageProps {
  authStatus: AuthStatus;
  onUnlocked: () => void;
}

export function LoginPage({ authStatus, onUnlocked }: LoginPageProps) {
  const { t, lang, setLang } = useI18n();
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [showLicense, setShowLicense] = useState(false);
  const [licEmail, setLicEmail] = useState("");
  const [licPass, setLicPass] = useState("");
  const [licMsg, setLicMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!authStatus.pin_configured) {
      if (pin.length < 4) {
        setError(t("auth.pinTooShort"));
        return;
      }
      if (pin !== confirmPin) {
        setError(t("auth.pinMismatch"));
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = authStatus.pin_configured ? "/api/auth/unlock" : "/api/auth/setup";
      const res = await apiFetch<{ token: string; unlocked: boolean }>(endpoint, {
        method: "POST",
        body: JSON.stringify({ pin }),
      });
      setStoredToken(res.token);
      onUnlocked();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : t("auth.invalidPin"));
    } finally {
      setLoading(false);
    }
  };

  const handleActivateLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    setLicMsg(null);
    try {
      const res = await apiFetch<{ licensed: boolean; days_remaining: number }>("/api/license/activate", {
        method: "POST",
        body: JSON.stringify({ email: licEmail, password: licPass }),
      });
      setLicMsg(
        res.licensed
          ? `${t("auth.licenseActive")} (${res.days_remaining}d offline grace)`
          : t("auth.licenseTrial")
      );
    } catch (err) {
      setLicMsg(err instanceof ApiRequestError ? err.message : "Activation failed.");
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "linear-gradient(180deg, var(--paper) 0%, var(--granite-tint) 100%)",
      }}
    >
      <div className="card" style={{ width: "min(460px, 100%)", display: "grid", gap: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
              <rect width="34" height="34" rx="9" fill="#466362" />
              <path d="M17 9.5v15M9.5 17h15" stroke="#FAF8F7" strokeWidth="3.2" strokeLinecap="round" />
              <circle cx="24.5" cy="9.5" r="2.6" fill="#8896AB" />
            </svg>
            <div>
              <strong>MediDesk</strong>
              <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>{t("brand.tagline")}</div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setLang(lang === "en" ? "fr" : "en")}
          >
            {lang.toUpperCase()}
          </button>
        </div>

        <div>
          <h1 style={{ fontSize: "1.45rem" }}>
            {authStatus.pin_configured ? t("auth.unlockTitle") : t("auth.setupTitle")}
          </h1>
          <p style={{ color: "var(--muted)", margin: "6px 0 0" }}>
            {authStatus.pin_configured ? t("auth.unlockSubtitle") : t("auth.setupSubtitle")}
          </p>
        </div>

        {error && <div className="allergy-banner">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
          <div className="field">
            <label>{t("auth.pinLabel")}</label>
            <input
              className="input"
              type="password"
              autoFocus
              required
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
          </div>

          {!authStatus.pin_configured && (
            <div className="field">
              <label>{t("auth.confirmPinLabel")}</label>
              <input
                className="input"
                type="password"
                required
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
              />
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={loading}>
            <KeyRound size={16} />
            <span>{authStatus.pin_configured ? t("auth.unlockBtn") : t("auth.createPinBtn")}</span>
          </button>
        </form>

        <div style={{ borderTop: "1px solid var(--line)", paddingTop: 12, display: "grid", gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.84rem" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--granite)" }}>
              <ShieldCheck size={15} />
              {authStatus.license.licensed
                ? `${t("auth.licenseActive")} (${authStatus.license.days_remaining}d)`
                : t("auth.licenseTrial")}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowLicense((v) => !v)}
            >
              {t("auth.activateLicense")}
            </button>
          </div>

          {showLicense && (
            <form onSubmit={handleActivateLicense} className="card-tint" style={{ display: "grid", gap: 8 }}>
              <input
                className="input"
                type="email"
                placeholder={t("auth.email")}
                value={licEmail}
                onChange={(e) => setLicEmail(e.target.value)}
                required
              />
              <input
                className="input"
                type="password"
                placeholder={t("auth.password")}
                value={licPass}
                onChange={(e) => setLicPass(e.target.value)}
                required
              />
              <button type="submit" className="btn btn-secondary btn-sm">
                {t("auth.activateBtn")}
              </button>
              {licMsg && <small>{licMsg}</small>}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
