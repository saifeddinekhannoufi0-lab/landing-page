"""M2 tests: patient CRUD, search, soft-delete, and audit log."""

from fastapi.testclient import TestClient


def test_patient_crud_search_and_soft_delete(authed_client: TestClient):
    # Create two patients
    p1 = authed_client.post(
        "/api/patients",
        json={
            "first_name": "Samir",
            "last_name": "Haddad",
            "dob": "1985-04-12",
            "sex": "M",
            "phone": "+212600112233",
            "tags": ["diabetic", "hypertension"],
            "allergies": ["Penicillin"],
            "chronic_conditions": ["Type 2 Diabetes"],
        },
    )
    assert p1.status_code == 201
    p1_id = p1.json()["id"]

    p2 = authed_client.post(
        "/api/patients",
        json={
            "first_name": "Amina",
            "last_name": "Karim",
            "phone": "+212611998877",
            "tags": ["pediatric"],
        },
    )
    assert p2.status_code == 201

    # Search by name and phone
    by_name = authed_client.get("/api/patients?q=Samir").json()
    assert len(by_name) == 1
    assert by_name[0]["id"] == p1_id

    by_phone = authed_client.get("/api/patients?q=998877").json()
    assert len(by_phone) == 1
    assert by_phone[0]["first_name"] == "Amina"

    by_tag = authed_client.get("/api/patients?tag=diabetic").json()
    assert len(by_tag) == 1

    # Update
    upd = authed_client.patch(f"/api/patients/{p1_id}", json={"notes": "Prefers morning slots"})
    assert upd.status_code == 200
    assert upd.json()["notes"] == "Prefers morning slots"

    # Soft delete
    deleted = authed_client.delete(f"/api/patients/{p1_id}")
    assert deleted.status_code == 200

    assert len(authed_client.get("/api/patients?q=Samir").json()) == 0
    assert authed_client.get(f"/api/patients/{p1_id}").status_code == 404

    # Audit log recorded mutations
    audit = authed_client.get("/api/audit").json()
    actions = {a["action"] for a in audit}
    assert {"patient_created", "patient_updated", "patient_soft_deleted"}.issubset(actions)
