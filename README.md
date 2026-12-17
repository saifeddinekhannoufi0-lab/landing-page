# MediDesk — Local-First Doctor–Patient Management System

**Tagline:** *Your clinic, organized. Your data, yours.*

MediDesk is a local-first practice management application for solo doctors and small clinics. Clinical records, scheduling, SOAP visit notes, prescriptions, lab documents, vitals, and encrypted `.mdbk` backups run **100% locally** on the clinic computer using **FastAPI + SQLite (WAL mode) + React + TypeScript**, packaged into a native Windows desktop window (`pywebview` + `PyInstaller` + Inno Setup).

Firebase is strictly limited to non-clinical cloud services (landing page hosting, Windows installer downloads, doctor license auth, and release manifests). **Zero patient or clinical data is ever stored in Firebase.**

---

## Monorepo Layout

```text
├── landing/          # React (Vite + TS) marketing website -> Firebase Hosting
├── app/              # React (Vite + TS) doctor desktop UI -> built into server/static
├── server/           # FastAPI + SQLAlchemy + SQLite, PyInstaller spec, pywebview shell
├── cloud/            # firebase.json, firestore.rules, storage.rules, seed.md
├── installer/        # Inno Setup script (medidesk.iss) & Windows build script (build.ps1)
├── shared/           # design tokens (tokens.css), i18n JSON (en.json, fr.json), OpenAPI TS types
└── README.md
```

---

## Quick Start (< 15 min)

From the repository root, you can also use the root [package.json](package.json) convenience scripts (`npm run dev`, `npm run dev:app`, `npm run build`, `npm test`).

### 1. Python Local Backend (`server/`)

```powershell
cd server
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pytest tests -v
```

Run the API + built React app locally:

```powershell
cd server
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8741 --reload
```

Or launch the native desktop window (`pywebview` + tray icon):

```powershell
cd server
.\.venv\Scripts\python.exe desktop.py
```

### 2. Doctor App UI (`app/`)

```powershell
cd app
npm install
npm run dev      # dev server on http://localhost:5173 (proxies /api -> 127.0.0.1:8741)
npm run build    # outputs production SPA directly into server/static/
```

### 3. Landing Page (`landing/`)

```powershell
cd landing
npm install
npm run dev      # dev server on http://localhost:5174
npm run build    # outputs static marketing site to landing/dist/
```

Optional environment variables for Firebase Hosting deployment (`landing/.env`):

```env
VITE_FIREBASE_PROJECT_ID=your-firebase-project
```

### 4. Regenerate TypeScript Types from OpenAPI

```powershell
cd server
.\.venv\Scripts\python.exe -c "import json; from app.main import app; print(json.dumps(app.openapi()))" > ..\shared\openapi.json
cd ..\app
npx openapi-typescript ..\shared\openapi.json -o ..\shared\api-types.ts
```

---

## Packaging the Windows Installer (`installer/`)

1. Install **Inno Setup 6** (optional, required only for generating `MediDesk-Setup-1.0.0.exe`).
2. Run:

```powershell
.\installer\build.ps1
```

This builds `app/` into `server/static/`, builds `landing/dist/`, bundles `server/desktop.py` into `server/dist/MediDesk.exe` via PyInstaller, and compiles `installer/output/MediDesk-Setup-1.0.0.exe` (per-user install, no admin rights required).

---

## Firebase Cloud Setup (`cloud/`)

See [cloud/seed.md](cloud/seed.md) for creating `releases/latest`, seeding doctor license accounts, and testing `firestore.rules` + `storage.rules` with the Firebase Emulator Suite.
