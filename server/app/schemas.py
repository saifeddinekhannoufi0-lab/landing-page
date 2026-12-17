"""Pydantic v2 schemas and consistent API error helpers."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class ErrorBody(BaseModel):
    code: str
    message: str
    details: dict[str, Any] = Field(default_factory=dict)


class ApiError(Exception):
    """Application exception rendered as {code, message, details}."""

    def __init__(self, status_code: int, code: str, message: str, details: dict[str, Any] | None = None):
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details or {}
        super().__init__(message)


# ---------- System & Auth ----------

class HealthOut(BaseModel):
    status: str
    version: str
    db_ok: bool


class VersionOut(BaseModel):
    version: str
    app_name: str


class AuthStatusOut(BaseModel):
    pin_configured: bool
    unlocked: bool
    auto_lock_minutes: int
    license: dict[str, Any]


class PinSetupIn(BaseModel):
    pin: str = Field(min_length=4, max_length=128)


class PinUnlockIn(BaseModel):
    pin: str = Field(min_length=1, max_length=128)


class TokenOut(BaseModel):
    token: str
    unlocked: bool


class LicenseActivateIn(BaseModel):
    email: str = Field(min_length=3, max_length=180)
    password: str = Field(min_length=1, max_length=180)


class ClinicSettingsIn(BaseModel):
    clinic_name: str = "MediDesk Clinic"
    doctor_name: str = "Dr. MediDesk"
    specialty: str = "General Practice"
    clinic_phone: str = ""
    clinic_address: str = ""
    work_start: str = "08:30"
    work_end: str = "18:00"
    slot_minutes: int = Field(default=30, ge=5, le=120)
    language: Literal["en", "fr"] = "en"
    currency: str = "EUR"
    logo_filename: str | None = None


# ---------- Patients ----------

class PatientBase(BaseModel):
    first_name: str = Field(min_length=1, max_length=120)
    last_name: str = Field(min_length=1, max_length=120)
    dob: str | None = None
    sex: str | None = None
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    tags: list[str] = Field(default_factory=list)
    allergies: list[str] = Field(default_factory=list)
    chronic_conditions: list[str] = Field(default_factory=list)
    notes: str | None = None


class PatientCreate(PatientBase):
    pass


class PatientUpdate(BaseModel):
    first_name: str | None = Field(default=None, min_length=1, max_length=120)
    last_name: str | None = Field(default=None, min_length=1, max_length=120)
    dob: str | None = None
    sex: str | None = None
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    tags: list[str] | None = None
    allergies: list[str] | None = None
    chronic_conditions: list[str] | None = None
    notes: str | None = None


class AttendanceStats(BaseModel):
    shows: int = 0
    no_shows: int = 0
    cancels: int = 0


class PatientOut(PatientBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime | None = None
    age: int | None = None
    last_visit_date: datetime | None = None
    attendance: AttendanceStats = Field(default_factory=AttendanceStats)


# ---------- Appointments ----------

AppointmentStatus = Literal["booked", "arrived", "in_consultation", "done", "no_show", "cancelled"]


class AppointmentCreate(BaseModel):
    patient_id: int
    start_time: datetime
    end_time: datetime
    reason: str = ""
    status: AppointmentStatus = "booked"
    notes: str | None = None


class AppointmentUpdate(BaseModel):
    patient_id: int | None = None
    start_time: datetime | None = None
    end_time: datetime | None = None
    reason: str | None = None
    status: AppointmentStatus | None = None
    reminder_sent_at: datetime | None = None
    mark_reminder_sent: bool | None = None
    notes: str | None = None


class AppointmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    patient_name: str = ""
    patient_phone: str | None = None
    patient_allergies: list[str] = Field(default_factory=list)
    attendance: AttendanceStats = Field(default_factory=AttendanceStats)
    start_time: datetime
    end_time: datetime
    reason: str
    status: str
    reminder_sent_at: datetime | None = None
    notes: str | None = None
    created_at: datetime
    updated_at: datetime


# ---------- Visits ----------

class SoapNote(BaseModel):
    subjective: str = ""
    objective: str = ""
    assessment: str = ""
    plan: str = ""


class VisitCreate(BaseModel):
    appointment_id: int | None = None
    visit_date: datetime | None = None
    reason: str = ""
    template_name: str | None = None
    soap_json: dict[str, Any] = Field(default_factory=lambda: {"subjective": "", "objective": "", "assessment": "", "plan": ""})
    diagnosis: str | None = None
    followup_date: str | None = None


class VisitOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    appointment_id: int | None = None
    visit_date: datetime
    reason: str
    template_name: str | None = None
    soap_json: dict[str, Any]
    diagnosis: str | None = None
    followup_date: str | None = None
    created_at: datetime
    deleted_at: datetime | None = None


# ---------- Prescriptions ----------

class PrescriptionCheckIn(BaseModel):
    patient_id: int
    drug: str = Field(min_length=1, max_length=180)


class PrescriptionWarning(BaseModel):
    severity: Literal["danger", "warning"]
    type: Literal["allergy", "duplicate_active", "interaction"]
    matched_term: str
    message: str


class PrescriptionCheckOut(BaseModel):
    safe: bool
    warnings: list[PrescriptionWarning]


class PrescriptionCreate(BaseModel):
    visit_id: int | None = None
    drug: str = Field(min_length=1, max_length=180)
    dose: str = ""
    frequency: str = ""
    duration_days: int | None = Field(default=None, ge=1, le=3650)
    status: Literal["active", "stopped"] = "active"
    notes: str | None = None
    override_allergy_warning: bool = False


class PrescriptionUpdate(BaseModel):
    status: Literal["active", "stopped"] | None = None
    notes: str | None = None


class PrescriptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    visit_id: int | None = None
    patient_id: int
    drug: str
    dose: str
    frequency: str
    duration_days: int | None = None
    status: str
    notes: str | None = None
    prescribed_at: datetime


# ---------- Documents ----------

class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    visit_id: int | None = None
    kind: str
    file_path: str
    original_filename: str
    mime_type: str
    label: str
    uploaded_at: datetime


# ---------- Vitals ----------

class VitalCreate(BaseModel):
    recorded_at: datetime | None = None
    vital_type: Literal["weight", "bp", "glucose"]
    value: str = Field(min_length=1, max_length=64)
    unit: str = ""


class VitalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    recorded_at: datetime
    vital_type: str
    value: str
    numeric_value: float | None = None
    unit: str


# ---------- Invoices (P1) ----------

class InvoiceCreate(BaseModel):
    visit_id: int | None = None
    amount: float = Field(ge=0)
    paid_amount: float = Field(default=0.0, ge=0)
    currency: str = "EUR"
    description: str = "Consultation"


class InvoiceUpdate(BaseModel):
    paid_amount: float | None = Field(default=None, ge=0)
    status: Literal["unpaid", "partial", "paid"] | None = None
    description: str | None = None


class InvoiceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    visit_id: int | None = None
    amount: float
    paid_amount: float
    currency: str
    status: str
    description: str
    issued_at: datetime
    paid_at: datetime | None = None


# ---------- Aggregated Patient Dashboard ----------

class PatientDashboardOut(BaseModel):
    patient: PatientOut
    next_appointment: AppointmentOut | None = None
    active_prescriptions: list[PrescriptionOut]
    recent_visits: list[VisitOut]
    latest_vitals: dict[str, VitalOut]
    outstanding_balance: float
    all_visits: list[VisitOut]
    all_prescriptions: list[PrescriptionOut]
    documents: list[DocumentOut]
    vitals: list[VitalOut]
    invoices: list[InvoiceOut]


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    actor: str
    action: str
    entity_type: str
    entity_id: str
    details_json: dict[str, Any]
    created_at: datetime
