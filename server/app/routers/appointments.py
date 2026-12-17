"""Scheduling routes with server-side 409 slot-conflict detection and tomorrow reminders."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Appointment
from ..schemas import ApiError, AppointmentCreate, AppointmentOut, AppointmentUpdate
from ..security import require_unlocked
from ..services.audit import record_audit
from .patients import compute_attendance_stats, get_active_patient_or_404

router = APIRouter(prefix="/api/appointments", tags=["appointments"])


def _normalize_dt(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _find_overlapping_appointment(
    db: Session,
    start_time: datetime,
    end_time: datetime,
    exclude_id: int | None = None,
) -> Appointment | None:
    query = db.query(Appointment).filter(
        Appointment.status != "cancelled",
        Appointment.start_time < end_time,
        Appointment.end_time > start_time,
    )
    if exclude_id is not None:
        query = query.filter(Appointment.id != exclude_id)
    return query.first()


def serialize_appointment(db: Session, appt: Appointment) -> AppointmentOut:
    patient = appt.patient
    return AppointmentOut(
        id=appt.id,
        patient_id=appt.patient_id,
        patient_name=f"{patient.first_name} {patient.last_name}" if patient else f"Patient #{appt.patient_id}",
        patient_phone=patient.phone if patient else None,
        patient_allergies=(patient.allergies or []) if patient else [],
        attendance=compute_attendance_stats(db, appt.patient_id),
        start_time=appt.start_time,
        end_time=appt.end_time,
        reason=appt.reason,
        status=appt.status,
        reminder_sent_at=appt.reminder_sent_at,
        notes=appt.notes,
        created_at=appt.created_at,
        updated_at=appt.updated_at,
    )


@router.get("", response_model=list[AppointmentOut])
def list_appointments(
    from_dt: datetime | None = Query(default=None, alias="from"),
    to_dt: datetime | None = Query(default=None, alias="to"),
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> list[AppointmentOut]:
    query = db.query(Appointment)
    if from_dt:
        query = query.filter(Appointment.end_time >= _normalize_dt(from_dt))
    if to_dt:
        query = query.filter(Appointment.start_time <= _normalize_dt(to_dt))
    appts = query.order_by(Appointment.start_time.asc()).all()
    return [serialize_appointment(db, a) for a in appts]


@router.get("/tomorrow", response_model=list[AppointmentOut])
def list_tomorrow_appointments(
    target_date: date | None = Query(default=None),
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> list[AppointmentOut]:
    day = target_date or (date.today() + timedelta(days=1))
    start = datetime.combine(day, time.min, tzinfo=timezone.utc)
    end = datetime.combine(day, time.max, tzinfo=timezone.utc)
    appts = (
        db.query(Appointment)
        .filter(
            Appointment.start_time >= start,
            Appointment.start_time <= end,
            Appointment.status != "cancelled",
        )
        .order_by(Appointment.start_time.asc())
        .all()
    )
    return [serialize_appointment(db, a) for a in appts]


@router.post("", response_model=AppointmentOut, status_code=201)
def create_appointment(
    payload: AppointmentCreate,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> AppointmentOut:
    get_active_patient_or_404(db, payload.patient_id)
    start_utc = _normalize_dt(payload.start_time)
    end_utc = _normalize_dt(payload.end_time)
    if end_utc <= start_utc:
        raise ApiError(400, "INVALID_TIME_RANGE", "End time must be after start time.")

    if payload.status != "cancelled":
        conflict = _find_overlapping_appointment(db, start_utc, end_utc)
        if conflict:
            raise ApiError(
                409,
                "APPOINTMENT_CONFLICT",
                "This time slot overlaps with an existing appointment.",
                {
                    "conflicting_appointment_id": conflict.id,
                    "conflict_start": conflict.start_time.isoformat(),
                    "conflict_end": conflict.end_time.isoformat(),
                },
            )

    appt = Appointment(
        patient_id=payload.patient_id,
        start_time=start_utc,
        end_time=end_utc,
        reason=payload.reason,
        status=payload.status,
        notes=payload.notes,
    )
    db.add(appt)
    db.flush()
    record_audit(
        db,
        "appointment_created",
        "appointment",
        appt.id,
        {"patient_id": appt.patient_id, "start": start_utc.isoformat()},
    )
    db.commit()
    db.refresh(appt)
    return serialize_appointment(db, appt)


@router.patch("/{appointment_id}", response_model=AppointmentOut)
def update_appointment(
    appointment_id: int,
    payload: AppointmentUpdate,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> AppointmentOut:
    appt = db.get(Appointment, appointment_id)
    if not appt:
        raise ApiError(404, "APPOINTMENT_NOT_FOUND", f"Appointment #{appointment_id} was not found.")

    new_start = _normalize_dt(payload.start_time) if payload.start_time else _normalize_dt(appt.start_time)
    new_end = _normalize_dt(payload.end_time) if payload.end_time else _normalize_dt(appt.end_time)
    new_status = payload.status if payload.status is not None else appt.status

    if new_end <= new_start:
        raise ApiError(400, "INVALID_TIME_RANGE", "End time must be after start time.")

    if new_status != "cancelled":
        conflict = _find_overlapping_appointment(db, new_start, new_end, exclude_id=appt.id)
        if conflict:
            raise ApiError(
                409,
                "APPOINTMENT_CONFLICT",
                "Rescheduled time overlaps with an existing appointment.",
                {
                    "conflicting_appointment_id": conflict.id,
                    "conflict_start": conflict.start_time.isoformat(),
                    "conflict_end": conflict.end_time.isoformat(),
                },
            )

    if payload.patient_id is not None:
        get_active_patient_or_404(db, payload.patient_id)
        appt.patient_id = payload.patient_id
    appt.start_time = new_start
    appt.end_time = new_end
    appt.status = new_status
    if payload.reason is not None:
        appt.reason = payload.reason
    if payload.notes is not None:
        appt.notes = payload.notes
    if payload.mark_reminder_sent:
        appt.reminder_sent_at = datetime.now(timezone.utc)
    elif payload.reminder_sent_at is not None:
        appt.reminder_sent_at = _normalize_dt(payload.reminder_sent_at)

    appt.updated_at = datetime.now(timezone.utc)
    record_audit(
        db,
        "appointment_updated",
        "appointment",
        appt.id,
        {"status": appt.status, "start": appt.start_time.isoformat()},
    )
    db.commit()
    db.refresh(appt)
    return serialize_appointment(db, appt)
