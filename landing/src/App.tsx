import React, { useEffect, useState } from "react";
import en from "@shared/i18n/en.json";
import fr from "@shared/i18n/fr.json";

type Lang = "en" | "fr";

interface ReleaseManifest {
  version: string;
  sizeLabel: string;
  platform: string;
  downloadUrl: string;
  releasedAt: string;
  notes: string;
}

const DEFAULT_MANIFEST: ReleaseManifest = {
  version: "1.0.0",
  sizeLabel: "37.6 MB",
  platform: "Windows 10/11 (64-bit)",
  downloadUrl: "/installers/MediDesk-1.0.0.exe",
  releasedAt: "2026-12-12",
  notes:
    "Initial MediDesk release: offline SQLite patient records, conflict-free day/week scheduling, SOAP templates, allergy-checked prescriptions with PDF export, and AES-GCM encrypted .mdbk backups.",
};

const COPY = {
  en: {
    skip: "Skip to main content",
    nav: en.landing,
    trust: [
      "Works 100% offline",
      "Data stays in your clinic",
      "Install in minutes",
      "No cloud patient records",
    ],
    featuresEyebrow: "Features",
    featuresTitle: "Everything a small practice needs. Nothing it does not.",
    featuresSub: "Six tools that replace the paper folder, the spreadsheet and the sticky notes on your desk.",
    features: [
      { title: "Appointment booking & daily schedule", body: "Reserve consultation slots in two clicks. See your day and your week on one clear screen, with server-checked conflict protection." },
      { title: "Complete patient records & visit history", body: "Personal details, every past visit, SOAP notes and prescriptions in one file. Scroll the history and see the whole story." },
      { title: "Prescriptions with allergy alerts", body: "Write notes during the visit, get automatic warnings against recorded allergies, and print or export the prescription as a PDF." },
      { title: "Instant search across all files", body: "Type a name, a phone number or a tag. The right file opens in under a second, directly from your local database." },
      { title: "One-click reminders & follow-up list", body: "Tomorrow's reminder queue sends prefilled SMS/WhatsApp reminders, while the recall list tracks patients due for follow-up." },
      { title: "Local storage, encrypted backups", body: "Your SQLite database sits on your own disk. Export a single AES-GCM encrypted .mdbk backup anytime." },
    ],
    howEyebrow: "How it works",
    howTitle: "Three steps, and your practice is organized.",
    howSub: "No server room. No IT team. No cloud patient database.",
    steps: [
      { title: "Install on your computer", body: "Download the Windows installer and run it on the practice computer. Double-click the desktop shortcut — no Python or browser setup needed." },
      { title: "Add patients & open your schedule", body: "Create a local clinic PIN, add your first patient file, and view your day and week schedule immediately." },
      { title: "Book consultations and keep every file up to date", body: "Record SOAP notes, prescriptions, vitals, and lab documents during the visit, knowing everything is saved locally." },
    ],
    privacyEyebrow: "Local-first & private",
    privacyTitle: "Patient data never leaves your clinic.",
    privacySub: "Most practice software keeps your records on someone else's server. MediDesk keeps them on your machine, in your room, under your PIN.",
    privacyItems: [
      { title: "No cloud clinical uploads", body: "Zero patient names, visit notes, or prescriptions are sent to cloud servers." },
      { title: "Works without internet", body: "If your connection goes down, your practice keeps running at full speed." },
      { title: "You own the data", body: "Your SQLite database and encrypted .mdbk backups belong strictly to you." },
      { title: "No tracking inside the app", body: "No analytics or telemetry inside the doctor desktop application." },
    ],
    whoEyebrow: "Made for two desks",
    whoTitle: "One app. Two very different days.",
    whoSub: "The doctor needs the full picture. The front desk needs speed. Both get what they need.",
    doctorTag: "For the doctor",
    doctorTitle: "Files, history and notes at a glance",
    doctorSub: "Open a patient and see the last visit, allergies, prescriptions and documents without searching through shelves.",
    doctorList: [
      "Full visit timeline with SOAP templates",
      "Allergy-checked prescriptions & PDF export",
      "Attach lab results and scans locally",
      "Vitals trends and follow-up recall list",
    ],
    deskTag: "For the front desk",
    deskTitle: "Fast booking, clear calendar, fewer no-shows",
    deskSub: "Take a booking while the patient is still on the phone. Prevent double-booking automatically.",
    deskList: [
      "Book a slot in two clicks or create inline",
      "Day and week calendar with drag-to-reschedule",
      "Attendance stats & waiting-room check-in",
      "Tomorrow's SMS/WhatsApp reminder queue",
    ],
    quotesEyebrow: "From the practice",
    quotesTitle: "What doctors notice in the first week.",
    quotesSub: "Illustrative notes from single-doctor and small-clinic workflows.",
    quotesNote: "Illustrative placeholder quotes shown for layout preview.",
    faqEyebrow: "FAQ",
    faqTitle: "Questions doctors ask us first.",
    faqSub: "Short answers. No hidden conditions.",
    faqs: [
      { q: "Does it need internet?", a: "No. MediDesk runs locally on your computer and stores all clinical data in SQLite on disk. You can use it offline every day." },
      { q: "Where is my data stored?", a: "In a local SQLite database and documents folder inside your Windows user data directory. No patient data is sent to Firebase." },
      { q: "Can I back it up?", a: "Yes. One click exports a single passphrase-encrypted .mdbk backup file that you can copy to a USB drive." },
      { q: "What happens if the computer fails?", a: "Install MediDesk on a new Windows computer and restore your latest .mdbk backup with your passphrase." },
    ],
    ctaTitle: "Start your first calm week.",
    ctaSub: "Install MediDesk on the practice computer and add your first patient today.",
    demoSub: "Leave your details and we will follow up by email.",
    nameLabel: "Your name",
    emailLabel: "Email",
    msgLabel: "Message",
    msgPlaceholder: "Your specialty and clinic size.",
    footerTag: "Your clinic, organized. Your data, yours. Local-first software for solo doctors and small clinics.",
    footerLock: "All patient data stays on your device",
  },
  fr: {
    skip: "Aller au contenu principal",
    nav: fr.landing,
    trust: [
      "Fonctionne 100 % hors ligne",
      "Données conservées au cabinet",
      "Installation en quelques minutes",
      "Aucun dossier patient dans le cloud",
    ],
    featuresEyebrow: "Fonctionnalités",
    featuresTitle: "Tout ce dont un petit cabinet a besoin. Rien de superflu.",
    featuresSub: "Six outils qui remplacent les classeurs papier, les tableurs et les notes volantes.",
    features: [
      { title: "Prise de rendez-vous et agenda du jour", body: "Réservez un créneau en deux clics. Consultez la journée et la semaine sans risque de double réservation." },
      { title: "Dossiers patients complets et historique", body: "Identité, antécédents, notes SOAP et ordonnances réunis dans un seul dossier clair." },
      { title: "Ordonnances avec alertes d'allergies", body: "Rédigez pendant la visite, recevez une alerte en cas d'allergie connue et imprimez l'ordonnance en PDF." },
      { title: "Recherche instantanée", body: "Tapez un nom, un numéro de téléphone ou une étiquette. Le dossier s'ouvre immédiatement en local." },
      { title: "Rappels et liste de suivi", body: "Préparez les rappels SMS/WhatsApp du lendemain et suivez les patients attendus cette semaine." },
      { title: "Stockage local et sauvegardes chiffrées", body: "Votre base SQLite reste sur votre disque. Exportez une sauvegarde chiffrée AES-GCM (.mdbk) à tout moment." },
    ],
    howEyebrow: "Comment ça marche",
    howTitle: "Trois étapes et votre cabinet est organisé.",
    howSub: "Pas de serveur. Pas d'équipe informatique. Pas de base patient dans le cloud.",
    steps: [
      { title: "Installez sur votre ordinateur", body: "Téléchargez l'installateur Windows et lancez-le sur le poste du cabinet. Aucun outil technique requis." },
      { title: "Ajoutez vos patients et votre agenda", body: "Créez votre code PIN local, ajoutez un premier patient et planifiez vos créneaux." },
      { title: "Consultez et mettez à jour chaque dossier", body: "Saisissez vos notes SOAP, constantes, ordonnances et bilans en toute confidentialité." },
    ],
    privacyEyebrow: "Local-first et confidentiel",
    privacyTitle: "Les données patients ne quittent jamais le cabinet.",
    privacySub: "MediDesk garde chaque dossier sur votre ordinateur, protégé par votre code PIN.",
    privacyItems: [
      { title: "Aucun envoi clinique vers le cloud", body: "Aucun nom de patient, aucune note ni ordonnance n'est transmis en ligne." },
      { title: "Fonctionne sans internet", body: "Même en cas de coupure réseau, votre journée de consultation continue normalement." },
      { title: "Vous restez propriétaire des données", body: "Votre base SQLite et vos sauvegardes chiffrées .mdbk vous appartiennent." },
      { title: "Aucune télémétrie dans l'application", body: "Aucun suivi d'usage dans le logiciel installé au cabinet." },
    ],
    whoEyebrow: "Pensé pour deux bureaux",
    whoTitle: "Une application. Deux journées complémentaires.",
    whoSub: "Le médecin a besoin de clarté clinique. Le secrétariat a besoin de rapidité.",
    doctorTag: "Pour le médecin",
    doctorTitle: "Dossiers, historique et notes en un coup d'œil",
    doctorSub: "Ouvrez un patient et retrouvez consultations, allergies, constantes et ordonnances instantanément.",
    doctorList: [
      "Historique chronologique avec modèles SOAP",
      "Ordonnances vérifiées contre les allergies et PDF",
      "Pièces jointes locales (bilans, courriers, radios)",
      "Courbes de constantes et liste des suivis",
    ],
    deskTag: "Pour le secrétariat",
    deskTitle: "Rendez-vous rapides et moins d'absences",
    deskSub: "Planifiez pendant l'appel sans double saisie ni conflit d'horaire.",
    deskList: [
      "Réservation rapide ou création inline du patient",
      "Vue jour et semaine avec déplacement par glisser-déposer",
      "Statistiques d'assiduité et file d'attente du jour",
      "File des rappels SMS/WhatsApp pour demain",
    ],
    quotesEyebrow: "Au cabinet",
    quotesTitle: "Ce que les praticiens remarquent dès la première semaine.",
    quotesSub: "Exemples illustratifs d'utilisation en cabinet solo ou à deux médecins.",
    quotesNote: "Citations fictives présentées à titre d'illustration.",
    faqEyebrow: "FAQ",
    faqTitle: "Les questions les plus fréquentes.",
    faqSub: "Des réponses simples, sans conditions cachées.",
    faqs: [
      { q: "Faut-il une connexion internet ?", a: "Non. MediDesk fonctionne hors ligne sur votre ordinateur et conserve toutes les données cliniques localement." },
      { q: "Où sont stockées mes données ?", a: "Dans un fichier SQLite local et un dossier documents sur votre poste Windows. Aucun dossier n'est envoyé vers Firebase." },
      { q: "Puis-je sauvegarder ma base ?", a: "Oui. Exportez en un clic une archive chiffrée .mdbk protégée par votre phrase secrète." },
      { q: "Que faire en cas de panne de l'ordinateur ?", a: "Réinstallez MediDesk sur un nouveau PC Windows et restaurez votre dernière sauvegarde .mdbk." },
    ],
    ctaTitle: "Commencez votre première semaine sereine.",
    ctaSub: "Installez MediDesk sur le poste du cabinet et créez votre premier dossier patient dès aujourd'hui.",
    demoSub: "Laissez vos coordonnées et nous vous répondrons par e-mail.",
    nameLabel: "Votre nom",
    emailLabel: "E-mail",
    msgLabel: "Message",
    msgPlaceholder: "Votre spécialité et taille de cabinet.",
    footerTag: "Votre cabinet organisé. Vos données, chez vous. Logiciel local-first pour médecins et petits cabinets.",
    footerLock: "Toutes les données patients restent sur votre appareil",
  },
} as const;

export default function App() {
  const [lang, setLang] = useState<Lang>("en");
  const [menuOpen, setMenuOpen] = useState(false);
  const [manifest, setManifest] = useState<ReleaseManifest>(DEFAULT_MANIFEST);

  // Demo form state
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [statusMsg, setStatusMsg] = useState<{ state: "ok" | "err"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const c = COPY[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
    const loadLocalManifest = () =>
      fetch("/download-manifest.json")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.version) setManifest({ ...DEFAULT_MANIFEST, ...data });
        })
        .catch(() => {});

    if (projectId && projectId !== "your-firebase-project") {
      fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/releases/latest`)
        .then((r) => (r.ok ? r.json() : null))
        .then((doc) => {
          if (!doc?.fields) return loadLocalManifest();
          const f = doc.fields;
          setManifest({
            version: f.version?.stringValue || DEFAULT_MANIFEST.version,
            sizeLabel: f.sizeLabel?.stringValue || DEFAULT_MANIFEST.sizeLabel,
            platform: f.platform?.stringValue || DEFAULT_MANIFEST.platform,
            downloadUrl: f.downloadUrl?.stringValue || DEFAULT_MANIFEST.downloadUrl,
            releasedAt: f.releasedAt?.stringValue || DEFAULT_MANIFEST.releasedAt,
            notes: f.notes?.stringValue || DEFAULT_MANIFEST.notes,
          });
        })
        .catch(loadLocalManifest);
    } else {
      loadLocalManifest();
    }
  }, []);

  const handleDemoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!name.trim() || !emailRe.test(email.trim())) {
      setStatusMsg({
        state: "err",
        text: lang === "fr" ? "Veuillez renseigner votre nom et un e-mail valide." : "Please enter your name and a valid email address.",
      });
      return;
    }

    setSubmitting(true);
    const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
    try {
      if (projectId && projectId !== "your-firebase-project") {
        const res = await fetch(
          `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/demoRequests`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fields: {
                name: { stringValue: name.trim() },
                email: { stringValue: email.trim() },
                message: { stringValue: message.trim() },
                locale: { stringValue: lang },
                createdAt: { timestampValue: new Date().toISOString() },
              },
            }),
          }
        );
        if (!res.ok) throw new Error("Firestore rejected request");
        setStatusMsg({
          state: "ok",
          text: lang === "fr" ? "Demande enregistrée. Nous vous contacterons bientôt." : "Request received. We will contact you shortly.",
        });
        setName("");
        setEmail("");
        setMessage("");
      } else {
        setStatusMsg({
          state: "ok",
          text:
            lang === "fr"
              ? "Mode aperçu : configurez VITE_FIREBASE_PROJECT_ID pour envoyer vers Firestore, ou écrivez à contact@yourdomain.com."
              : "Preview mode: configure VITE_FIREBASE_PROJECT_ID to submit to Firestore, or email contact@yourdomain.com.",
        });
      }
    } catch {
      setStatusMsg({
        state: "err",
        text: "Could not send request right now. Please email contact@yourdomain.com.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <a
        href="#main"
        style={{
          position: "absolute",
          left: "-9999px",
          top: 0,
          background: "var(--granite)",
          color: "#fff",
          padding: "12px 18px",
          zIndex: 100,
        }}
      >
        {c.skip}
      </a>

      {/* 1. NAVBAR */}
      <header className="site-header">
        <div className="container nav-wrap">
          <a className="brand" href="#top">
            <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
              <rect width="34" height="34" rx="9" fill="#466362" />
              <path d="M17 9.5v15M9.5 17h15" stroke="#FAF8F7" strokeWidth="3.2" strokeLinecap="round" />
              <circle cx="24.5" cy="9.5" r="2.6" fill="#8896AB" />
            </svg>
            <span>MediDesk</span>
          </a>

          <nav className="nav-links" aria-label="Main">
            <a href="#features">{c.nav.navFeatures}</a>
            <a href="#how">{c.nav.navHow}</a>
            <a href="#privacy">{c.nav.navPrivacy}</a>
            <a href="#whats-new">{c.nav.whatsNewEyebrow}</a>
            <a href="#faq">{c.nav.navFaq}</a>
          </nav>

          <div className="nav-actions">
            <button
              type="button"
              className="lang-btn"
              onClick={() => setLang(lang === "en" ? "fr" : "en")}
              aria-label="Switch language"
            >
              {lang === "en" ? "FR" : "EN"}
            </button>
            <a className="btn btn-primary nav-cta-desktop" href={manifest.downloadUrl} download>
              {c.nav.primaryCta}
            </a>
            <button
              type="button"
              className="menu-toggle"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Menu"
            >
              ☰
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="mobile-menu">
            <ul>
              <li><a href="#features" onClick={() => setMenuOpen(false)}>{c.nav.navFeatures}</a></li>
              <li><a href="#how" onClick={() => setMenuOpen(false)}>{c.nav.navHow}</a></li>
              <li><a href="#privacy" onClick={() => setMenuOpen(false)}>{c.nav.navPrivacy}</a></li>
              <li><a href="#whats-new" onClick={() => setMenuOpen(false)}>{c.nav.whatsNewEyebrow}</a></li>
              <li><a href="#faq" onClick={() => setMenuOpen(false)}>{c.nav.navFaq}</a></li>
              <li><a className="btn btn-primary" href={manifest.downloadUrl} download>{c.nav.primaryCta}</a></li>
            </ul>
          </div>
        )}
      </header>

      <main id="main">
        <span id="top" />

        {/* 2. HERO */}
        <section className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <span className="eyebrow">{c.nav.heroEyebrow}</span>
              <h1>{c.nav.heroTitle}</h1>
              <p className="hero-sub">{c.nav.heroSub}</p>
              <div className="hero-actions">
                <a className="btn btn-primary" href={manifest.downloadUrl} download>
                  {c.nav.primaryCta}
                </a>
                <a className="btn btn-secondary" href="#how">
                  {c.nav.secondaryCta}
                </a>
              </div>
              <div className="release-meta">
                <strong>v{manifest.version}</strong>
                <span>·</span>
                <span>{manifest.sizeLabel}</span>
                <span>·</span>
                <span>{manifest.platform}</span>
              </div>
              <p className="hero-note">{c.nav.heroNote}</p>
            </div>

            <div className="mockup" role="img" aria-label="MediDesk schedule and patient file preview">
              <div className="mockup-bar" aria-hidden="true">
                <span className="dot" /><span className="dot" /><span className="dot" />
                <span className="mockup-title">MediDesk — Today</span>
              </div>
              <div className="mockup-body" aria-hidden="true">
                <div className="panel">
                  <div className="panel-head">
                    <span>Tuesday</span>
                    <span className="pill">9 appointments</span>
                  </div>
                  <div className="week">
                    <div>Mon</div><div className="today">Tue</div><div>Wed</div><div>Thu</div><div>Fri</div>
                  </div>
                  <div className="slots">
                    <div className="slot"><b>08:30</b><span>Routine check-up</span></div>
                    <div className="slot is-active"><b>09:00</b><span>S. Haddad — follow-up</span></div>
                    <div className="slot is-soft"><b>09:30</b><span>New patient</span></div>
                    <div className="slot"><b>10:00</b><span>Lab review</span></div>
                    <div className="slot is-soft"><b>10:30</b><span>A. Karim — results</span></div>
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-head">
                    <span>Patient file</span>
                    <span className="pill">Since 2019</span>
                  </div>
                  <div className="patient-card">
                    <div className="patient-row">
                      <div className="avatar">SH</div>
                      <div>
                        <strong>Samir Haddad</strong>
                        <small style={{ display: "block", fontSize: ".72rem", color: "var(--muted)" }}>
                          ID #1042 · 12 visits
                        </small>
                      </div>
                    </div>
                    <div className="meta-grid">
                      <div className="meta"><em>Age</em><span>41</span></div>
                      <div className="meta"><em>Last visit</em><span>18 Nov</span></div>
                      <div className="meta"><em>Allergies</em><span>Penicillin</span></div>
                      <div className="meta"><em>Doctor</em><span>Dr. Benali</span></div>
                    </div>
                    <div className="note-lines"><i /><i /><i /></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. TRUST STRIP */}
        <section className="trust">
          <div className="container">
            <ul>
              {c.trust.map((item) => (
                <li key={item}>
                  <span className="ico" aria-hidden="true">✓</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 4. FEATURES */}
        <section className="section bg-paper" id="features">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">{c.featuresEyebrow}</span>
              <h2>{c.featuresTitle}</h2>
              <p>{c.featuresSub}</p>
            </div>
            <div className="cards">
              {c.features.map((f, idx) => (
                <article className="card" key={f.title}>
                  <div className="card-ico" aria-hidden="true">0{idx + 1}</div>
                  <h3>{f.title}</h3>
                  <p>{f.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 5. HOW IT WORKS */}
        <section className="section bg-taupe-tint" id="how">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">{c.howEyebrow}</span>
              <h2>{c.howTitle}</h2>
              <p>{c.howSub}</p>
            </div>
            <ol className="steps">
              {c.steps.map((s, idx) => (
                <li className="step" key={s.title}>
                  <div className="step-num">{idx + 1}</div>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 6. PRIVACY SPOTLIGHT */}
        <section className="section privacy" id="privacy">
          <div className="container privacy-grid">
            <div>
              <span className="eyebrow">{c.privacyEyebrow}</span>
              <h2>{c.privacyTitle}</h2>
              <p>{c.privacySub}</p>
              <ul className="priv-list">
                {c.privacyItems.map((item) => (
                  <li key={item.title}>
                    <span aria-hidden="true">✓</span>
                    <div><b>{item.title}</b><span>{item.body}</span></div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="diagram">
              <svg viewBox="0 0 480 336" role="img" aria-label="Local-first clinic architecture diagram">
                <circle cx="240" cy="52" r="34" fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="2" strokeDasharray="5 5" />
                <path d="M222 34l36 34" stroke="#938581" strokeWidth="3.5" strokeLinecap="round" />
                <text x="240" y="102" textAnchor="middle" fill="#BFD0CC" fontSize="10" letterSpacing="1.4">NO CLINICAL CLOUD</text>
                <rect x="56" y="124" width="368" height="172" rx="18" fill="rgba(255,255,255,.05)" stroke="rgba(255,255,255,.28)" strokeDasharray="6 6" />
                <text x="240" y="150" textAnchor="middle" fill="#BFD0CC" fontSize="10" letterSpacing="1.8">YOUR CLINIC</text>
                <rect x="104" y="168" width="100" height="64" rx="8" fill="#FAF8F7" stroke="#8896AB" strokeWidth="1.5" />
                <rect x="114" y="178" width="80" height="40" rx="4" fill="#E9EEED" />
                <text x="154" y="264" textAnchor="middle" fill="#E9EEED" fontSize="10.5">MediDesk</text>
                <path d="M212 196h72" stroke="#8896AB" strokeWidth="2.5" strokeLinecap="round" />
                <rect x="300" y="170" width="70" height="18" rx="5" fill="#938581" />
                <rect x="300" y="184" width="62" height="18" rx="5" fill="#8896AB" />
                <rect x="300" y="198" width="54" height="18" rx="5" fill="#E9EEED" opacity=".85" />
                <text x="326" y="264" textAnchor="middle" fill="#E9EEED" fontSize="10.5">SQLite Files</text>
              </svg>
            </div>
          </div>
        </section>

        {/* 7. TWO-AUDIENCE SPLIT */}
        <section className="section bg-paper" id="who">
          <div className="container">
            <div className="section-head center">
              <span className="eyebrow">{c.whoEyebrow}</span>
              <h2>{c.whoTitle}</h2>
              <p>{c.whoSub}</p>
            </div>
            <div className="split">
              <article className="audience">
                <span className="audience-tag">{c.doctorTag}</span>
                <h3>{c.doctorTitle}</h3>
                <p style={{ color: "var(--muted)" }}>{c.doctorSub}</p>
                <ul className="check-list">
                  {c.doctorList.map((item) => <li key={item}>✓ {item}</li>)}
                </ul>
              </article>
              <article className="audience desk">
                <span className="audience-tag">{c.deskTag}</span>
                <h3>{c.deskTitle}</h3>
                <p style={{ color: "var(--muted)" }}>{c.deskSub}</p>
                <ul className="check-list">
                  {c.deskList.map((item) => <li key={item}>✓ {item}</li>)}
                </ul>
              </article>
            </div>
          </div>
        </section>

        {/* WHAT'S NEW CHANGELOG (M6) */}
        <section className="section bg-taupe-tint" id="whats-new">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">{c.nav.whatsNewEyebrow}</span>
              <h2>{c.nav.whatsNewTitle} — v{manifest.version}</h2>
              <p>{manifest.releasedAt} · {manifest.platform} · {manifest.sizeLabel}</p>
            </div>
            <div className="card">
              <p style={{ margin: 0, color: "var(--ink)" }}>{manifest.notes}</p>
            </div>
          </div>
        </section>

        {/* 8. TESTIMONIALS */}
        <section className="section bg-granite-tint">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">{c.quotesEyebrow}</span>
              <h2>{c.quotesTitle}</h2>
              <p>{c.quotesSub}</p>
            </div>
            <div className="quotes">
              <figure className="quote">
                <blockquote>I stopped looking for folders. I type the name and the whole history is there — last visit, prescription, everything.</blockquote>
                <figcaption className="quote-who">
                  <span className="avatar" aria-hidden="true">AB</span>
                  <span><strong>Dr. A. Benali</strong><br /><small>General practitioner</small></span>
                </figcaption>
              </figure>
              <figure className="quote">
                <blockquote>The phone still rings, but I book while I talk. The doctor sees the exact same schedule I see.</blockquote>
                <figcaption className="quote-who">
                  <span className="avatar" aria-hidden="true">LM</span>
                  <span><strong>Leïla M.</strong><br /><small>Front desk, two-doctor clinic</small></span>
                </figcaption>
              </figure>
            </div>
            <p className="placeholder-note">{c.quotesNote}</p>
          </div>
        </section>

        {/* 9. FAQ */}
        <section className="section bg-paper faq" id="faq">
          <div className="container">
            <div className="section-head center">
              <span className="eyebrow">{c.faqEyebrow}</span>
              <h2>{c.faqTitle}</h2>
              <p>{c.faqSub}</p>
            </div>
            <div className="faq-wrap">
              {c.faqs.map((item) => (
                <details key={item.q}>
                  <summary>{item.q} <span>▾</span></summary>
                  <div className="faq-body"><p>{item.a}</p></div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 10. FINAL CTA + DEMO FORM */}
        <section className="section cta" id="download">
          <div className="container cta-grid">
            <div>
              <h2>{c.ctaTitle}</h2>
              <p>{c.ctaSub}</p>
              <div className="cta-actions">
                <a className="btn btn-light" href={manifest.downloadUrl} download>
                  {c.nav.primaryCta} (v{manifest.version})
                </a>
                <a className="btn btn-ghost-light" href="#how">{c.nav.secondaryCta}</a>
              </div>
              <p className="contact-line">
                {manifest.platform} · {manifest.sizeLabel} · <a href="mailto:contact@yourdomain.com">contact@yourdomain.com</a>
              </p>
            </div>

            <div className="form-card">
              <h3>{c.nav.demoTitle}</h3>
              <p style={{ fontSize: "0.86rem", color: "var(--muted)", marginBottom: 16 }}>{c.demoSub}</p>
              <form onSubmit={handleDemoSubmit} noValidate>
                <div className="field">
                  <label htmlFor="demo-name">{c.nameLabel}</label>
                  <input id="demo-name" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div className="field">
                  <label htmlFor="demo-email">{c.emailLabel}</label>
                  <input id="demo-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <div className="field">
                  <label htmlFor="demo-msg">{c.msgLabel}</label>
                  <textarea id="demo-msg" rows={3} placeholder={c.msgPlaceholder} value={message} onChange={(e) => setMessage(e.target.value)} />
                </div>
                <button className="btn btn-primary" type="submit" disabled={submitting} style={{ width: "100%" }}>
                  {c.nav.demoSubmit}
                </button>
                {statusMsg && (
                  <p className="form-status" style={{ color: statusMsg.state === "ok" ? "#2F5D4E" : "#8A3B34" }}>
                    {statusMsg.text}
                  </p>
                )}
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* 11. FOOTER */}
      <footer className="site-footer">
        <div className="container">
          <div className="footer-grid">
            <div>
              <a className="brand" href="#top"><span>MediDesk</span></a>
              <p>{c.footerTag}</p>
            </div>
            <div>
              <h4>Product</h4>
              <div className="footer-links">
                <a href="#features">{c.nav.navFeatures}</a>
                <a href="#how">{c.nav.navHow}</a>
                <a href="#privacy">{c.nav.navPrivacy}</a>
                <a href="#faq">{c.nav.navFaq}</a>
              </div>
            </div>
            <div>
              <h4>Contact</h4>
              <div className="footer-links">
                <a href="mailto:contact@yourdomain.com">contact@yourdomain.com</a>
                <a href="#download">{c.nav.demoTitle}</a>
                <a href="#top">↑</a>
              </div>
            </div>
          </div>
          <div className="footer-bottom">
            <span>© {new Date().getFullYear()} MediDesk. All rights reserved.</span>
            <span>🔒 {c.footerLock}</span>
          </div>
        </div>
      </footer>
    </>
  );
}
