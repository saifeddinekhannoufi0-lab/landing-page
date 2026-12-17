"""Patient CRUD, instant search, soft-delete, and aggregated patient dashboard routes."""

from __future__ import annotations

from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Appointment, Document, Invoice, Patient, Prescription, Visit, Vital
from ..schemas import (
    ApiError,
    AppointmentOut,
    AttendanceStats,
    PatientCreate,
    PatientDashboardOut,
    PatientOut,
    PatientUpdate,
)
from ..security import require_unlocked
from ..services.audit import record_audit

router = APIRouter(prefix="/api/patients", tags=["patients"])


def _compute_age(dob: str | None) -> int | None:
    if not dob:
        return None
    try:
        born = date.fromisoformat(dob[:10])
        today = date.today()
        return today.year - born.year - ((today.month, today.day) < (born.month, born.day))
    except ValueError:
        return None


def compute_attendance_stats(db: Session, patient_id: int) -> AttendanceStats:
    rows = db.query(Appointment.status).filter(Appointment.patient_id == patient_id).all()
    shows = sum(1 for (s,) in rows if s == "done")
    no_shows = sum(1 for (s,) in rows if s == "no_show")
    cancels = sum(1 for (s,) in rows if s == "cancelled")
    return AttendanceStats(shows=shows, no_shows=no_shows, cancels=cancels)


def serialize_patient(db: Session, patient: Patient) -> PatientOut:
    last_visit = (
        db.query(Visit.visit_date)
        .filter(Visit.patient_id == patient.id, Visit.deleted_at.is_(None))
        .order_by(Visit.visit_date.desc())
        .first()
    )
    return PatientOut(
        id=patient.id,
        first_name=patient.first_name,
        last_name=patient.last_name,
        dob=patient.dob,
        sex=patient.sex,
        phone=patient.phone,
        email=patient.email,
        address=patient.address,
        tags=patient.tags or [],
        allergies=patient.allergies or [],
        chronic_conditions=patient.chronic_conditions or [],
        notes=patient.notes,
        created_at=patient.created_at,
        updated_at=patient.updated_at,
        deleted_at=patient.deleted_at,
        age=_compute_age(patient.dob),
        last_visit_date=last_visit[0] if last_visit else None,
        attendance=compute_attendance_stats(db, patient.id),
    )


def get_active_patient_or_404(db: Session, patient_id: int) -> Patient:
    patient = (
        db.query(Patient)
        .filter(Patient.id == patient_id, Patient.deleted_at.is_(None))
        .first()
    )
    if not patient:
        raise ApiError(404, "PATIENT_NOT_FOUND", f"Patient #{patient_id} was not found.")
    return patient


@router.get("", response_model=list[PatientOut])
def list_patients(
    q: str | None = Query(default=None),
    tag: str | None = Query(default=None),
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> list[PatientOut]:
    query = db.query(Patient).filter(Patient.deleted_at.is_(None))
    if q:
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Patient.first_name.ilike(term),
                Patient.last_name.ilike(term),
                Patient.phone.ilike(term),
                Patient.email.ilike(term),
            )
        )
    patients = query.order_by(Patient.last_name.asc(), Patient.first_name.asc()).all()
    if tag:
        tag_norm = tag.strip().lower()
        patients = [p for p in patients if any(tag_norm in str(t).lower() for t in (p.tags or []))]
    return [serialize_patient(db, p) for p in patients]


@router.post("", response_model=PatientOut, status_code=201)
def create_patient(
    payload: PatientCreate,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> PatientOut:
    patient = Patient(**payload.model_dump())
    db.add(patient)
    db.flush()
    record_audit(db, "patient_created", "patient", patient.id, {"name": f"{patient.first_name} {patient.last_name}"})
    db.commit()
    db.refresh(patient)
    return serialize_patient(db, patient)


@router.get("/{patient_id}", response_model=PatientOut)
def get_patient(
    patient_id: int,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> PatientOut:
    patient = get_active_patient_or_404(db, patient_id)
    return serialize_patient(db, patient)


@router.patch("/{patient_id}", response_model=PatientOut)
def update_patient(
    patient_id: int,
    payload: PatientUpdate,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> PatientOut:
    patient = get_active_patient_or_404(db, patient_id)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(patient, field, value)
    patient.updated_at = datetime.now(timezone.utc)
    record_audit(db, "patient_updated", "patient", patient.id, {"fields": list(updates.keys())})
    db.commit()
    db.refresh(patient)
    return serialize_patient(db, patient)


@router.delete("/{patient_id}")
def soft_delete_patient(
    patient_id: int,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    patient = get_active_patient_or_404(db, patient_id)
    patient.deleted_at = datetime.now(timezone.utc)
    record_audit(db, "patient_soft_deleted", "patient", patient.id)
    db.commit()
    return {"deleted": True}


@router.get("/{patient_id}/dashboard", response_model=PatientDashboardOut)
def get_patient_dashboard(
    patient_id: int,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> PatientDashboardOut:
    patient = get_active_patient_or_404(db, patient_id)
    patient_out = serialize_patient(db, patient)

    now = datetime.now(timezone.utc)
    next_appt_row = (
        db.query(Appointment)
        .filter(
            Appointment.patient_id == patient_id,
            Appointment.start_time >= now,
            Appointment.status.in_(["booked", "arrived", "in_consultation"]),
        )
        .order_by(Appointment.start_time.asc())
        .first()
    )

    next_appt_out = None
    if next_appt_row:
        next_appt_out = AppointmentOut(
            id=next_appt_row.id,
            patient_id=next_appt_row.patient_id,
            patient_name=f"{patient.first_name} {patient.last_name}",
            patient_phone=patient.phone,
            patient_allergies=patient.allergies or [],
            attendance=patient_out.attendance,
            start_time=next_appt_row.start_time,
            end_time=next_appt_row.end_time,
            reason=next_appt_row.reason,
            status=next_appt_row.status,
            reminder_sent_at=next_appt_row.reminder_sent_at,
            notes=next_appt_row.notes,
            created_at=next_appt_row.created_at,
            updated_at=next_appt_row.updated_at,
        )

    visits = (
        db.query(Visit)
        .filter(Visit.patient_id == patient_id, Visit.deleted_at.is_(None))
        .order_by(Visit.visit_date.desc())
        .all()
    )
    prescriptions = (
        db.query(Prescription)
        .filter(Prescription.patient_id == patient_id)
        .order_by(Prescription.prescribed_at.desc())
        .all()
    )
    active_prescriptions = [rx for rx in prescriptions if rx.status == "active"]
    documents = (
        db.query(Document)
        .filter(Document.patient_id == patient_id)
        .order_by(Document.uploaded_at.desc())
        .all()
    )
    vitals = (
        db.query(Vital)
        .filter(Vital.patient_id == patient_id)
        .order_by(Vital.recorded_at.desc())
        .all()
    )
    latest_vitals = {}
    for v in vitals:
        if v.vital_type not in latest_vitals:
            latest_vitals[v.vital_type] = v

    invoices = (
        db.query(Invoice)
        .filter(Invoice.patient_id == patient_id)
        .order_by(Invoice.issued_at.desc())
        .all()
    )
    outstanding = sum(max(0.0, inv.amount - inv.paid_amount) for inv in invoices)

    return PatientDashboardOut(
        patient=patient_out,
        next_appointment=next_appt_out,
        active_prescriptions=active_prescriptions,
        recent_visits=visits[:3],
        latest_vitals=latest_vitals,
        outstanding_balance=round(outstanding, 2),
        all_visits=visits,
        all_prescriptions=prescriptions,
        documents=documents,
        vitals=vitals,
        invoices=invoices,
    )
