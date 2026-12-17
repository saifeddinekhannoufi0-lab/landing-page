# MediDesk Firebase Cloud Setup & Seeding Guide

MediDesk keeps **100% of patient & clinical data local** on the clinic computer. Firebase is used strictly for non-clinical services:

1. **Hosting** — static landing page (`landing/dist`)
2. **Storage** — public Windows installer (`installers/MediDesk-Setup-1.0.0.exe`)
3. **Auth** — doctor license accounts (`email/password` + custom claim `licensed: true`)
4. **Firestore** — `releases/latest`, `licenses/{uid}`, `demoRequests/{id}`, `downloads/{date}`

## 1. Create a Firebase project

```bash
npm install -g firebase-tools
firebase login
cd cloud
firebase use --add   # select your-firebase-project
```

Enable **Authentication (Email/Password)**, **Cloud Firestore**, **Firebase Storage**, and **Firebase Hosting** in the Firebase Console.

## 2. Deploy Security Rules

```bash
firebase deploy --only firestore:rules,storage:rules
```

## 3. Seed `releases/latest` in Firestore

Create document `releases/latest` (and `releases/1.0.0`):

```json
{
  "version": "1.0.0",
  "sizeLabel": "42 MB",
  "platform": "Windows 10/11 (64-bit)",
  "downloadUrl": "https://firebasestorage.googleapis.com/v0/b/your-firebase-project.appspot.com/o/installers%2FMediDesk-Setup-1.0.0.exe?alt=media",
  "releasedAt": "2026-12-12",
  "notes": "Initial MediDesk release: local SQLite patient files, scheduling with overlap checks, SOAP templates, allergy-checked e-prescriptions & PDF export, encrypted .mdbk backups."
}
```

Upload `installer/output/MediDesk-Setup-1.0.0.exe` to Storage at `installers/MediDesk-Setup-1.0.0.exe`.

## 4. Create the first licensed doctor account

Using the Firebase Admin SDK (Node.js):

```js
const admin = require("firebase-admin");
admin.initializeApp();

async function createDoctor(email, password, clinicName) {
  const user = await admin.auth().createUser({ email, password });
  await admin.auth().setCustomUserClaims(user.uid, { licensed: true });
  await admin.firestore().doc(`licenses/${user.uid}`).set({
    email,
    clinicName,
    plan: "standalone",
    active: true,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  console.log("Created licensed doctor:", user.uid);
}
```

## 5. Testing rules with the Firebase Emulator

```bash
cd cloud
firebase emulators:start --only firestore,auth,storage
```

Verify:
- Unauthenticated `GET /releases/latest` -> **allowed**
- Unauthenticated `POST /demoRequests/{id}` with `{name, email, createdAt}` -> **allowed**
- Unauthenticated `GET /licenses/{uid}` -> **denied**
- Any write to clinical collections (`patients`, `visits`, etc.) -> **denied**
