"""PDF generation for prescriptions and billing receipts using ReportLab."""

from __future__ import annotations

from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

from ..models import Invoice, Patient, Prescription

GRANITE = colors.HexColor("#466362")
TAUPE = colors.HexColor("#938581")
INK = colors.HexColor("#2B3635")
PAPER = colors.HexColor("#FAF8F7")


def _draw_clinic_header(
    c: canvas.Canvas,
    width: float,
    height: float,
    clinic: dict[str, Any],
    logo_path: Path | None,
    title: str,
) -> float:
    y = height - 20 * mm
    c.setFillColor(GRANITE)
    c.rect(15 * mm, y - 4 * mm, width - 30 * mm, 1.2 * mm, fill=1, stroke=0)

    text_x = 18 * mm
    if logo_path and logo_path.exists():
        try:
            c.drawImage(str(logo_path), 18 * mm, y + 2 * mm, width=18 * mm, height=18 * mm, preserveAspectRatio=True, mask="auto")
            text_x = 40 * mm
        except Exception:
            text_x = 18 * mm

    c.setFillColor(GRANITE)
    c.setFont("Helvetica-Bold", 15)
    c.drawString(text_x, y + 13 * mm, str(clinic.get("clinic_name", "MediDesk Clinic")))

    c.setFillColor(INK)
    c.setFont("Helvetica", 10)
    doctor_line = f"{clinic.get('doctor_name', 'Dr. MediDesk')} · {clinic.get('specialty', 'General Practice')}"
    c.drawString(text_x, y + 7 * mm, doctor_line)

    contact_parts = [p for p in [clinic.get("clinic_address"), clinic.get("clinic_phone")] if p]
    if contact_parts:
        c.setFillColor(TAUPE)
        c.setFont("Helvetica", 9)
        c.drawString(text_x, y + 2 * mm, " | ".join(str(p) for p in contact_parts))

    c.setFillColor(GRANITE)
    c.setFont("Helvetica-Bold", 13)
    c.drawRightString(width - 18 * mm, y + 11 * mm, title)
    c.setFillColor(TAUPE)
    c.setFont("Helvetica", 9)
    c.drawRightString(width - 18 * mm, y + 5 * mm, datetime.now(timezone.utc).strftime("%Y-%m-%d"))

    return y - 14 * mm


def render_prescription_pdf(
    patient: Patient,
    prescriptions: list[Prescription],
    clinic: dict[str, Any],
    logo_path: Path | None = None,
) -> bytes:
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    width, height = A4
    y = _draw_clinic_header(c, width, height, clinic, logo_path, "PRESCRIPTION / ORDONNANCE")

    c.setFillColor(PAPER)
    c.roundRect(15 * mm, y - 22 * mm, width - 30 * mm, 20 * mm, 4 * mm, fill=1, stroke=0)
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(20 * mm, y - 9 * mm, f"Patient: {patient.first_name} {patient.last_name} (ID #{patient.id})")
    c.setFont("Helvetica", 9.5)
    dob_str = patient.dob or "—"
    allergy_str = ", ".join(patient.allergies or []) or "None recorded"
    c.drawString(20 * mm, y - 16 * mm, f"DOB: {dob_str}   |   Phone: {patient.phone or '—'}   |   Allergies: {allergy_str}")

    y -= 34 * mm
    c.setFillColor(GRANITE)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(18 * mm, y, "Rx / Medications")
    y -= 8 * mm

    for idx, rx in enumerate(prescriptions, start=1):
        if y < 35 * mm:
            c.showPage()
            y = height - 25 * mm
        c.setFillColor(INK)
        c.setFont("Helvetica-Bold", 11)
        c.drawString(20 * mm, y, f"{idx}. {rx.drug} {rx.dose}".strip())
        y -= 5.5 * mm
        c.setFont("Helvetica", 10)
        details = " · ".join(
            p
            for p in [
                rx.frequency,
                f"{rx.duration_days} days" if rx.duration_days else "",
                rx.notes or "",
            ]
            if p
        )
        c.drawString(26 * mm, y, details or "As directed")
        y -= 8 * mm

    c.setStrokeColor(TAUPE)
    c.line(width - 75 * mm, 32 * mm, width - 20 * mm, 32 * mm)
    c.setFillColor(TAUPE)
    c.setFont("Helvetica", 9)
    c.drawRightString(width - 20 * mm, 26 * mm, f"Signature: {clinic.get('doctor_name', 'Doctor')}")
    c.setFont("Helvetica", 8)
    c.drawString(18 * mm, 16 * mm, "Generated locally by MediDesk — Your data stays on your clinic computer.")

    c.showPage()
    c.save()
    return buf.getvalue()


def render_receipt_pdf(
    patient: Patient,
    invoice: Invoice,
    clinic: dict[str, Any],
    logo_path: Path | None = None,
) -> bytes:
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    width, height = A4
    y = _draw_clinic_header(c, width, height, clinic, logo_path, f"RECEIPT #{invoice.id}")

    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(18 * mm, y, f"Patient: {patient.first_name} {patient.last_name} (ID #{patient.id})")
    y -= 8 * mm
    c.setFont("Helvetica", 10)
    c.drawString(18 * mm, y, f"Description: {invoice.description}")
    y -= 7 * mm
    c.drawString(18 * mm, y, f"Status: {invoice.status.upper()}")
    y -= 10 * mm

    c.setFillColor(PAPER)
    c.roundRect(18 * mm, y - 24 * mm, width - 36 * mm, 24 * mm, 4 * mm, fill=1, stroke=0)
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(24 * mm, y - 9 * mm, f"Total Amount: {invoice.amount:.2f} {invoice.currency}")
    c.drawString(24 * mm, y - 17 * mm, f"Amount Paid: {invoice.paid_amount:.2f} {invoice.currency}")
    balance = max(0.0, invoice.amount - invoice.paid_amount)
    c.drawRightString(width - 24 * mm, y - 13 * mm, f"Balance Due: {balance:.2f} {invoice.currency}")

    c.setFillColor(TAUPE)
    c.setFont("Helvetica", 8)
    c.drawString(18 * mm, 16 * mm, "Generated locally by MediDesk.")

    c.showPage()
    c.save()
    return buf.getvalue()
