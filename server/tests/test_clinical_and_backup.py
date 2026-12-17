"""M4, M5, M7 tests: dashboard, visits, allergy alerts, PDF, documents, vitals, invoices, and .mdbk backup round-trip."""

from datetime import date, timedelta
from io import BytesIO

from fastapi.testclient import TestClient


def test_patient_dashboard_allergy_pdf_docs_and_backup_roundtrip(authed_client: TestClient):
    p = authed_client.post(
        "/api/patients",
        json={
            "first_name": "Karim",
            "last_name": "Mansouri",
            "dob": "1979-08-20",
            "phone": "+212655443322",
            "allergies": ["Penicillin"],
            "chronic_conditions": ["Hypertension"],
        },
    ).json()
    pid = p["id"]

    # Visit with follow-up due in 3 days
    followup = (date.today() + timedelta(days=3)).isoformat()
    visit = authed_client.post(
        f"/api/patients/{pid}/visits",
        json={
            "reason": "BP follow-up",
            "template_name": "SOAP General",
            "soap_json": {"subjective": "Mild headache", "objective": "BP 145/90", "assessment": "HTN", "plan": "Adjust med"},
            "diagnosis": "Essential hypertension",
            "followup_date": followup,
        },
    )
    assert visit.status_code == 201
    vid = visit.json()["id"]

    # Follow-up due endpoint picks it up
    due = authed_client.get("/api/followups/due").json()
    assert any(item["patient_id"] == pid for item in due)

    # Allergy check catches cross-reactive Amoxicillin for Penicillin allergy
    check = authed_client.post("/api/prescriptions/check", json={"patient_id": pid, "drug": "Amoxicillin 500mg"}).json()
    assert check["safe"] is False
    assert check["warnings"][0]["type"] == "allergy"

    # Attempting to prescribe without override returns 409
    blocked = authed_client.post(
        f"/api/patients/{pid}/prescriptions",
        json={"visit_id": vid, "drug": "Amoxicillin", "dose": "500mg", "frequency": "TID", "duration_days": 7},
    )
    assert blocked.status_code == 409
    assert blocked.json()["code"] == "ALLERGY_CONFLICT"

    # Safe prescription succeeds + PDF renders
    ok_rx = authed_client.post(
        f"/api/patients/{pid}/prescriptions",
        json={"visit_id": vid, "drug": "Amlodipine", "dose": "5mg", "frequency": "Once daily", "duration_days": 30},
    )
    assert ok_rx.status_code == 201

    pdf_resp = authed_client.get(f"/api/patients/{pid}/prescriptions/pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content.startswith(b"%PDF")

    # Document upload & retrieval
    doc_resp = authed_client.post(
        f"/api/patients/{pid}/documents",
        data={"kind": "lab_result", "label": "Lipid panel", "visit_id": str(vid)},
        files={"file": ("lipid.pdf", BytesIO(b"%PDF-1.4 sample"), "application/pdf")},
    )
    assert doc_resp.status_code == 201
    doc_id = doc_resp.json()["id"]
    fetched_doc = authed_client.get(f"/api/documents/{doc_id}/file")
    assert fetched_doc.status_code == 200
    assert fetched_doc.content.startswith(b"%PDF-1.4")

    # Vitals
    vital_resp = authed_client.post(
        f"/api/patients/{pid}/vitals",
        json={"vital_type": "weight", "value": "78.5", "unit": "kg"},
    )
    assert vital_resp.status_code == 201

    # Invoice (P1) + receipt PDF
    inv = authed_client.post(
        f"/api/patients/{pid}/invoices",
        json={"visit_id": vid, "amount": 50.0, "paid_amount": 20.0, "description": "Consultation"},
    ).json()
    assert inv["status"] == "partial"

    # Aggregated dashboard returns all data in one call
    dash = authed_client.get(f"/api/patients/{pid}/dashboard").json()
    assert dash["patient"]["id"] == pid
    assert dash["outstanding_balance"] == 30.0
    assert len(dash["all_visits"]) == 1
    assert len(dash["active_prescriptions"]) == 1
    assert len(dash["documents"]) == 1

    # Encrypted .mdbk backup & restore round-trip
    backup_resp = authed_client.post("/api/backup", data={"passphrase": "clinic-secret-pass"})
    assert backup_resp.status_code == 200
    mdbk_bytes = backup_resp.content
    assert mdbk_bytes.startswith(b"MDBK1")

    # Delete patient, then restore backup -> patient comes back!
    authed_client.delete(f"/api/patients/{pid}")
    assert authed_client.get(f"/api/patients/{pid}").status_code == 404

    wrong_pw = authed_client.post(
        "/api/restore",
        data={"passphrase": "wrong-pass"},
        files={"file": ("backup.mdbk", BytesIO(mdbk_bytes), "application/octet-stream")},
    )
    assert wrong_pw.status_code == 400

    restore_ok = authed_client.post(
        "/api/restore",
        data={"passphrase": "clinic-secret-pass"},
        files={"file": ("backup.mdbk", BytesIO(mdbk_bytes), "application/octet-stream")},
    )
    assert restore_ok.status_code == 200
    assert restore_ok.json()["restored"] is True
    assert authed_client.get(f"/api/patients/{pid}").status_code == 200
