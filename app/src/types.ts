export type Language = "en" | "fr";

export interface AttendanceStats {
  shows: number;
  no_shows: number;
  cancels: number;
}

export interface Patient {
  id: number;
  first_name: string;
  last_name: string;
  dob: string | null;
  sex: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  tags: string[];
  allergies: string[];
  chronic_conditions: string[];
  notes: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  age: number | null;
  last_visit_date: string | null;
  attendance: AttendanceStats;
}

export type AppointmentStatus =
  | "booked"
  | "arrived"
  | "in_consultation"
  | "done"
  | "no_show"
  | "cancelled";

export interface Appointment {
  id: number;
  patient_id: number;
  patient_name: string;
  patient_phone: string | null;
  patient_allergies: string[];
  attendance: AttendanceStats;
  start_time: string;
  end_time: string;
  reason: string;
  status: AppointmentStatus;
  reminder_sent_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface SoapNote {
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
}

export interface Visit {
  id: number;
  patient_id: number;
  appointment_id: number | null;
  visit_date: string;
  reason: string;
  template_name: string | null;
  soap_json: SoapNote;
  diagnosis: string | null;
  followup_date: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface Prescription {
  id: number;
  visit_id: number | null;
  patient_id: number;
  drug: string;
  dose: string;
  frequency: string;
  duration_days: number | null;
  status: "active" | "stopped";
  notes: string | null;
  prescribed_at: string;
}

export interface PrescriptionWarning {
  severity: "danger" | "warning";
  type: "allergy" | "duplicate_active" | "interaction";
  matched_term: string;
  message: string;
}

export interface DocumentItem {
  id: number;
  patient_id: number;
  visit_id: number | null;
  kind: string;
  file_path: string;
  original_filename: string;
  mime_type: string;
  label: string;
  uploaded_at: string;
}

export interface Vital {
  id: number;
  patient_id: number;
  recorded_at: string;
  vital_type: "weight" | "bp" | "glucose";
  value: string;
  numeric_value: number | null;
  unit: string;
}

export interface Invoice {
  id: number;
  patient_id: number;
  visit_id: number | null;
  amount: number;
  paid_amount: number;
  currency: string;
  status: "unpaid" | "partial" | "paid";
  description: string;
  issued_at: string;
  paid_at: string | null;
}

export interface PatientDashboard {
  patient: Patient;
  next_appointment: Appointment | null;
  active_prescriptions: Prescription[];
  recent_visits: Visit[];
  latest_vitals: Record<string, Vital>;
  outstanding_balance: number;
  all_visits: Visit[];
  all_prescriptions: Prescription[];
  documents: DocumentItem[];
  vitals: Vital[];
  invoices: Invoice[];
}

export interface ClinicSettings {
  clinic_name: string;
  doctor_name: string;
  specialty: string;
  clinic_phone: string;
  clinic_address: string;
  work_start: string;
  work_end: string;
  slot_minutes: number;
  language: Language;
  currency: string;
  logo_filename?: string | null;
}

export interface AuthStatus {
  pin_configured: boolean;
  unlocked: boolean;
  auto_lock_minutes: number;
  license: {
    mode: string;
    licensed: boolean;
    offline_grace_active: boolean;
    days_remaining: number;
    email: string | null;
    last_verified_at: string | null;
  };
}

export interface TodayReport {
  date: string;
  appointments: Appointment[];
  waiting_queue: Appointment[];
  next_patient: Appointment | null;
  counts: {
    total: number;
    arrived: number;
    in_consultation: number;
    done: number;
    no_show: number;
  };
  revenue: {
    billed: number;
    collected: number;
  };
}

export interface FollowupDue {
  patient_id: number;
  patient_name: string;
  phone: string | null;
  followup_date: string;
  reason: string;
  visit_id: number;
}

export interface AuditLogEntry {
  id: number;
  actor: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details_json: Record<string, unknown>;
  created_at: string;
}
