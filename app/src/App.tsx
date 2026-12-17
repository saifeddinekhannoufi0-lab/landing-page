import React, { useCallback, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { apiFetch, registerUnauthorizedHandler, setStoredToken } from "./api/client";
import { BookingDrawer } from "./components/BookingDrawer";
import { Layout } from "./components/Layout";
import { PatientModal } from "./components/PatientModal";
import { ToastProvider } from "./components/Toast";
import { I18nProvider } from "./i18n";
import { LoginPage } from "./pages/LoginPage";
import { PatientDashboardPage } from "./pages/PatientDashboardPage";
import { PatientsPage } from "./pages/PatientsPage";
import { RemindersPage } from "./pages/RemindersPage";
import { SchedulePage } from "./pages/SchedulePage";
import { SettingsPage } from "./pages/SettingsPage";
import { TodayPage } from "./pages/TodayPage";
import type { AuthStatus } from "./types";

function AuthenticatedRoutes() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [newPatientOpen, setNewPatientOpen] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const navigate = useNavigate();

  const checkAuth = useCallback(async () => {
    try {
      const status = await apiFetch<AuthStatus>("/api/auth/status");
      setAuthStatus(status);
    } catch {
      // retry silently
    }
  }, []);

  useEffect(() => {
    checkAuth();
    registerUnauthorizedHandler(() => {
      checkAuth();
    });
  }, [checkAuth]);

  const handleLock = async () => {
    await apiFetch("/api/auth/lock", { method: "POST" }).catch(() => {});
    setStoredToken(null);
    checkAuth();
  };

  if (!authStatus) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <span>Loading MediDesk...</span>
      </div>
    );
  }

  if (!authStatus.unlocked) {
    return <LoginPage authStatus={authStatus} onUnlocked={checkAuth} />;
  }

  return (
    <>
      <Routes>
        <Route
          path="/"
          element={
            <Layout
              onLock={handleLock}
              onQuickNewPatient={() => setNewPatientOpen(true)}
              onQuickBook={() => setBookingOpen(true)}
            />
          }
        >
          <Route
            index
            element={
              <TodayPage
                refreshKey={refreshKey}
                onQuickNewPatient={() => setNewPatientOpen(true)}
                onQuickBook={() => setBookingOpen(true)}
              />
            }
          />
          <Route path="schedule" element={<SchedulePage refreshKey={refreshKey} />} />
          <Route path="patients" element={<PatientsPage refreshKey={refreshKey} />} />
          <Route path="patients/:id" element={<PatientDashboardPage />} />
          <Route path="reminders" element={<RemindersPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>

      {newPatientOpen && (
        <PatientModal
          onClose={() => setNewPatientOpen(false)}
          onSaved={(saved) => {
            setNewPatientOpen(false);
            setRefreshKey((k) => k + 1);
            navigate(`/patients/${saved.id}`);
          }}
        />
      )}

      {bookingOpen && (
        <BookingDrawer
          onClose={() => setBookingOpen(false)}
          onSaved={() => {
            setBookingOpen(false);
            setRefreshKey((k) => k + 1);
          }}
        />
      )}
    </>
  );
}

export function App() {
  return (
    <I18nProvider>
      <ToastProvider>
        <BrowserRouter>
          <AuthenticatedRoutes />
        </BrowserRouter>
      </ToastProvider>
    </I18nProvider>
  );
}

export default App;
