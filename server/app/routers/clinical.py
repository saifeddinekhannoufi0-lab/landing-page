"""Clinical routes: visits, prescriptions + allergy checks + PDF, documents, vitals, billing, daily reports."""

from __future__ import annotations

import re
import uuid
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ..config import get_branding_dir, get_documents_dir
from ..database import get_db
from ..models import Appointment, Document, Invoice, Patient, Prescription, Visit, Vital
from ..schemas import (
    ApiError,
    DocumentOut,
    InvoiceCreate,
    InvoiceOut,
    InvoiceUpdate,
    PrescriptionCheckIn,
    PrescriptionCheckOut,
    PrescriptionCreate,
    PrescriptionOut,
    PrescriptionUpdate,
    VisitCreate,
    VisitOut,
    VitalCreate,
    VitalOut,
)
from ..security import get_setting, require_unlocked
from ..services.allergy import check_prescription_safety
from ..services.audit import record_audit
from ..services.pdf import render_prescription_pdf, render_receipt_pdf
from .appointments import serialize_appointment
from .patients import get_active_patient_or_404
from .system import DEFAULT_CLINIC_SETTINGS

router = APIRouter(prefix="/api", tags=["clinical"])


def _get_clinic_branding(db: Session) -> tuple[dict[str, Any], Path | None]:
    clinic = {**DEFAULT_CLINIC_SETTINGS, **(get_setting(db, "clinic_settings", {}) or {})}
    logo_name = clinic.get("logo_filename")
    logo_path = (get_branding_dir() / logo_name) if logo_name else None
    return clinic, logo_path


def _parse_numeric_vital(vital_type: str, value: str) -> float | None:
    match = re.search(r"-?\d+(?:[.,]\d+)?", value)
    if not match:
        return None
    try:
        return float(match.group(0).replace(",", "."))
    except ValueError:
        return None


# ---------- Visits ----------

@router.get("/patients/{patient_id}/visits", response_model=list[VisitOut])
def list_visits(
    patient_id: int,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> list[Visit]:
    get_active_patient_or_404(db, patient_id)
    return (
        db.query(Visit)
        .filter(Visit.patient_id == patient_id, Visit.deleted_at.is_(None))
        .order_by(Visit.visit_date.desc())
        .all()
    )


@router.post("/patients/{patient_id}/visits", response_model=VisitOut, status_code=201)
def create_visit(
    patient_id: int,
    payload: VisitCreate,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> Visit:
    get_active_patient_or_404(db, patient_id)
    visit = Visit(
        patient_id=patient_id,
        appointment_id=payload.appointment_id,
        visit_date=payload.visit_date or datetime.now(timezone.utc),
        reason=payload.reason,
        template_name=payload.template_name,
        soap_json=payload.soap_json,
        diagnosis=payload.diagnosis,
        followup_date=payload.followup_date,
    )
    db.add(visit)
    db.flush()
    record_audit(db, "visit_created", "visit", visit.id, {"patient_id": patient_id, "diagnosis": visit.diagnosis})
    db.commit()
    db.refresh(visit)
    return visit


@router.delete("/visits/{visit_id}")
def soft_delete_visit(
    visit_id: int,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    visit = db.query(Visit).filter(Visit.id == visit_id, Visit.deleted_at.is_(None)).first()
    if not visit:
        raise ApiError(404, "VISIT_NOT_FOUND", f"Visit #{visit_id} was not found.")
    visit.deleted_at = datetime.now(timezone.utc)
    record_audit(db, "visit_soft_deleted", "visit", visit.id, {"patient_id": visit.patient_id})
    db.commit()
    return {"deleted": True}


# ---------- Prescriptions & Allergy Checks ----------

@router.post("/prescriptions/check", response_model=PrescriptionCheckOut)
def check_prescription(
    payload: PrescriptionCheckIn,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> PrescriptionCheckOut:
    patient = get_active_patient_or_404(db, payload.patient_id)
    active_rx = (
        db.query(Prescription)
        .filter(Prescription.patient_id == payload.patient_id, Prescription.status == "active")
        .all()
    )
    warnings = check_prescription_safety(patient, payload.drug, active_rx)
    return PrescriptionCheckOut(safe=len(warnings) == 0, warnings=warnings)


@router.get("/patients/{patient_id}/prescriptions", response_model=list[PrescriptionOut])
def list_prescriptions(
    patient_id: int,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> list[Prescription]:
    get_active_patient_or_404(db, patient_id)
    return (
        db.query(Prescription)
        .filter(Prescription.patient_id == patient_id)
        .order_by(Prescription.prescribed_at.desc())
        .all()
    )


@router.post("/patients/{patient_id}/prescriptions", response_model=PrescriptionOut, status_code=201)
def create_prescription(
    patient_id: int,
    payload: PrescriptionCreate,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> Prescription:
    patient = get_active_patient_or_404(db, patient_id)
    active_rx = (
        db.query(Prescription)
        .filter(Prescription.patient_id == patient_id, Prescription.status == "active")
        .all()
    )
    warnings = check_prescription_safety(patient, payload.drug, active_rx)
    allergy_warnings = [w for w in warnings if w.type == "allergy"]
    if allergy_warnings and not payload.override_allergy_warning:
        raise ApiError(
            409,
            "ALLERGY_CONFLICT",
            allergy_warnings[0].message,
            {"warnings": [w.model_dump() for w in warnings]},
        )

    rx = Prescription(
        patient_id=patient_id,
        visit_id=payload.visit_id,
        drug=payload.drug,
        dose=payload.dose,
        frequency=payload.frequency,
        duration_days=payload.duration_days,
        status=payload.status,
        notes=payload.notes,
    )
    db.add(rx)
    db.flush()
    record_audit(
        db,
        "prescription_created",
        "prescription",
        rx.id,
        {
            "patient_id": patient_id,
            "drug": rx.drug,
            "allergy_override": bool(allergy_warnings and payload.override_allergy_warning),
        },
    )
    db.commit()
    db.refresh(rx)
    return rx


@router.patch("/prescriptions/{prescription_id}", response_model=PrescriptionOut)
def update_prescription(
    prescription_id: int,
    payload: PrescriptionUpdate,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> Prescription:
    rx = db.get(Prescription, prescription_id)
    if not rx:
        raise ApiError(404, "PRESCRIPTION_NOT_FOUND", f"Prescription #{prescription_id} not found.")
    if payload.status is not None:
        rx.status = payload.status
    if payload.notes is not None:
        rx.notes = payload.notes
    record_audit(db, "prescription_updated", "prescription", rx.id, {"status": rx.status})
    db.commit()
    db.refresh(rx)
    return rx


@router.get("/patients/{patient_id}/prescriptions/pdf")
def download_prescription_pdf(
    patient_id: int,
    rx_id: int | None = None,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> Response:
    patient = get_active_patient_or_404(db, patient_id)
    query = db.query(Prescription).filter(Prescription.patient_id == patient_id)
    if rx_id is not None:
        query = query.filter(Prescription.id == rx_id)
    else:
        query = query.filter(Prescription.status == "active")
    items = query.order_by(Prescription.prescribed_at.desc()).all()
    if not items:
        items = db.query(Prescription).filter(Prescription.patient_id == patient_id).order_by(Prescription.prescribed_at.desc()).limit(5).all()
    clinic, logo_path = _get_clinic_branding(db)
    pdf_bytes = render_prescription_pdf(patient, items, clinic, logo_path)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="prescription-patient-{patient_id}.pdf"'},
    )


# ---------- Documents ----------

@router.get("/patients/{patient_id}/documents", response_model=list[DocumentOut])
def list_documents(
    patient_id: int,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> list[Document]:
    get_active_patient_or_404(db, patient_id)
    return (
        db.query(Document)
        .filter(Document.patient_id == patient_id)
        .order_by(Document.uploaded_at.desc())
        .all()
    )


@router.post("/patients/{patient_id}/documents", response_model=DocumentOut, status_code=201)
async def upload_document(
    patient_id: int,
    file: UploadFile = File(...),
    kind: str = Form(default="lab_result"),
    label: str = Form(default=""),
    visit_id: int | None = Form(default=None),
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> Document:
    get_active_patient_or_404(db, patient_id)
    original = file.filename or "document"
    ext = Path(original).suffix.lower()
    if ext not in {".pdf", ".png", ".jpg", ".jpeg", ".webp"}:
        raise ApiError(400, "UNSUPPORTED_FILE_TYPE", "Only PDF, PNG, JPG, and WEBP files are supported.")

    patient_dir = get_documents_dir() / f"patient_{patient_id}"
    patient_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{ext}"
    stored_path = patient_dir / stored_name
    content = await file.read()
    stored_path.write_bytes(content)

    rel_path = f"patient_{patient_id}/{stored_name}"
    doc = Document(
        patient_id=patient_id,
        visit_id=visit_id,
        kind=kind,
        file_path=rel_path,
        original_filename=original,
        mime_type=file.content_type or "application/octet-stream",
        label=label or original,
    )
    db.add(doc)
    db.flush()
    record_audit(db, "document_uploaded", "document", doc.id, {"patient_id": patient_id, "kind": kind})
    db.commit()
    db.refresh(doc)
    return doc


@router.get("/documents/{document_id}/file")
def get_document_file(
    document_id: int,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
):
    doc = db.get(Document, document_id)
    if not doc:
        raise ApiError(404, "DOCUMENT_NOT_FOUND", f"Document #{document_id} not found.")
    full_path = get_documents_dir() / doc.file_path
    if not full_path.exists():
        raise ApiError(404, "DOCUMENT_FILE_MISSING", "Stored document file could not be found on disk.")
    return FileResponse(full_path, media_type=doc.mime_type, filename=doc.original_filename)


# ---------- Vitals ----------

@router.get("/patients/{patient_id}/vitals", response_model=list[VitalOut])
def list_vitals(
    patient_id: int,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> list[Vital]:
    get_active_patient_or_404(db, patient_id)
    return (
        db.query(Vital)
        .filter(Vital.patient_id == patient_id)
        .order_by(Vital.recorded_at.desc())
        .all()
    )


@router.post("/patients/{patient_id}/vitals", response_model=VitalOut, status_code=201)
def create_vital(
    patient_id: int,
    payload: VitalCreate,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> Vital:
    get_active_patient_or_404(db, patient_id)
    default_units = {"weight": "kg", "bp": "mmHg", "glucose": "mg/dL"}
    vital = Vital(
        patient_id=patient_id,
        recorded_at=payload.recorded_at or datetime.now(timezone.utc),
        vital_type=payload.vital_type,
        value=payload.value,
        numeric_value=_parse_numeric_vital(payload.vital_type, payload.value),
        unit=payload.unit or default_units.get(payload.vital_type, ""),
    )
    db.add(vital)
    db.flush()
    record_audit(db, "vital_recorded", "vital", vital.id, {"patient_id": patient_id, "type": vital.vital_type})
    db.commit()
    db.refresh(vital)
    return vital


# ---------- Billing / Invoices (P1) ----------

@router.get("/patients/{patient_id}/invoices", response_model=list[InvoiceOut])
def list_invoices(
    patient_id: int,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> list[Invoice]:
    get_active_patient_or_404(db, patient_id)
    return (
        db.query(Invoice)
        .filter(Invoice.patient_id == patient_id)
        .order_by(Invoice.issued_at.desc())
        .all()
    )


@router.post("/patients/{patient_id}/invoices", response_model=InvoiceOut, status_code=201)
def create_invoice(
    patient_id: int,
    payload: InvoiceCreate,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> Invoice:
    get_active_patient_or_404(db, patient_id)
    status = "unpaid"
    paid_at = None
    if payload.paid_amount >= payload.amount and payload.amount > 0:
        status = "paid"
        paid_at = datetime.now(timezone.utc)
    elif payload.paid_amount > 0:
        status = "partial"

    inv = Invoice(
        patient_id=patient_id,
        visit_id=payload.visit_id,
        amount=payload.amount,
        paid_amount=payload.paid_amount,
        currency=payload.currency,
        status=status,
        description=payload.description,
        paid_at=paid_at,
    )
    db.add(inv)
    db.flush()
    record_audit(db, "invoice_created", "invoice", inv.id, {"patient_id": patient_id, "amount": inv.amount})
    db.commit()
    db.refresh(inv)
    return inv


@router.patch("/invoices/{invoice_id}", response_model=InvoiceOut)
def update_invoice(
    invoice_id: int,
    payload: InvoiceUpdate,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> Invoice:
    inv = db.get(Invoice, invoice_id)
    if not inv:
        raise ApiError(404, "INVOICE_NOT_FOUND", f"Invoice #{invoice_id} not found.")
    if payload.paid_amount is not None:
        inv.paid_amount = payload.paid_amount
    if payload.description is not None:
        inv.description = payload.description
    if payload.status is not None:
        inv.status = payload.status
        if payload.status == "paid" and inv.paid_amount < inv.amount:
            inv.paid_amount = inv.amount
    else:
        inv.status = "paid" if inv.paid_amount >= inv.amount else ("partial" if inv.paid_amount > 0 else "unpaid")
    if inv.status == "paid" and not inv.paid_at:
        inv.paid_at = datetime.now(timezone.utc)
    record_audit(db, "invoice_updated", "invoice", inv.id, {"status": inv.status})
    db.commit()
    db.refresh(inv)
    return inv


@router.get("/invoices/{invoice_id}/pdf")
def download_receipt_pdf(
    invoice_id: int,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> Response:
    inv = db.get(Invoice, invoice_id)
    if not inv:
        raise ApiError(404, "INVOICE_NOT_FOUND", f"Invoice #{invoice_id} not found.")
    patient = get_active_patient_or_404(db, inv.patient_id)
    clinic, logo_path = _get_clinic_branding(db)
    pdf_bytes = render_receipt_pdf(patient, inv, clinic, logo_path)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="receipt-{invoice_id}.pdf"'},
    )


# ---------- Daily Reports & Follow-up Recall List ----------

@router.get("/reports/today")
def today_report(
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    today = date.today()
    start = datetime.combine(today, time.min, tzinfo=timezone.utc)
    end = datetime.combine(today, time.max, tzinfo=timezone.utc)

    appts = (
        db.query(Appointment)
        .filter(Appointment.start_time >= start, Appointment.start_time <= end)
        .order_by(Appointment.start_time.asc())
        .all()
    )
    serialized = [serialize_appointment(db, a) for a in appts]
    waiting = [a for a in serialized if a.status in ("arrived", "in_consultation")]
    next_patient = next((a for a in serialized if a.status in ("booked", "arrived")), None)

    today_invoices = (
        db.query(Invoice)
        .filter(Invoice.issued_at >= start, Invoice.issued_at <= end)
        .all()
    )
    billed = sum(i.amount for i in today_invoices)
    collected = sum(i.paid_amount for i in today_invoices)

    return {
        "date": today.isoformat(),
        "appointments": serialized,
        "waiting_queue": waiting,
        "next_patient": next_patient,
        "counts": {
            "total": len(serialized),
            "arrived": sum(1 for a in serialized if a.status == "arrived"),
            "in_consultation": sum(1 for a in serialized if a.status == "in_consultation"),
            "done": sum(1 for a in serialized if a.status == "done"),
            "no_show": sum(1 for a in serialized if a.status == "no_show"),
        },
        "revenue": {"billed": round(billed, 2), "collected": round(collected, 2)},
    }


@router.get("/followups/due")
def followups_due(
    days: int = 7,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    today = date.today()
    cutoff = (today + timedelta(days=days)).isoformat()
    visits = (
        db.query(Visit)
        .filter(
            Visit.deleted_at.is_(None),
            Visit.followup_date.is_not(None),
            Visit.followup_date <= cutoff,
        )
        .order_by(Visit.followup_date.asc())
        .all()
    )

    seen_patients: set[int] = set()
    results: list[dict[str, Any]] = []
    for v in visits:
        if v.patient_id in seen_patients:
            continue
        patient = db.query(Patient).filter(Patient.id == v.patient_id, Patient.deleted_at.is_(None)).first()
        if not patient:
            continue
        seen_patients.add(v.patient_id)
        results.append(
            {
                "patient_id": patient.id,
                "patient_name": f"{patient.first_name} {patient.last_name}",
                "phone": patient.phone,
                "followup_date": v.followup_date,
                "reason": v.diagnosis or v.reason,
                "visit_id": v.id,
            }
        )
    return results
