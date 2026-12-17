"""M3 tests: scheduling, 409 overlap detection, rescheduling, and tomorrow reminder queue."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient


def _create_patient(client: TestClient, name: str) -> int:
    r = client.post("/api/patients", json={"first_name": name, "last_name": "Test", "phone": "+212600000001"})
    return r.json()["id"]


def test_booking_conflict_409_and_reschedule(authed_client: TestClient):
    p1 = _create_patient(authed_client, "Alice")
    p2 = _create_patient(authed_client, "Bob")

    base = datetime(2026, 12, 15, 9, 0, tzinfo=timezone.utc)
    a1 = authed_client.post(
        "/api/appointments",
        json={
            "patient_id": p1,
            "start_time": base.isoformat(),
            "end_time": (base + timedelta(minutes=30)).isoformat(),
            "reason": "Check-up",
        },
    )
    assert a1.status_code == 201
    a1_id = a1.json()["id"]

    # Overlapping slot -> 409
    overlap = authed_client.post(
        "/api/appointments",
        json={
            "patient_id": p2,
            "start_time": (base + timedelta(minutes=15)).isoformat(),
            "end_time": (base + timedelta(minutes=45)).isoformat(),
            "reason": "Overlap",
        },
    )
    assert overlap.status_code == 409
    assert overlap.json()["code"] == "APPOINTMENT_CONFLICT"

    # Adjacent slot (09:30 - 10:00) -> 201
    a2 = authed_client.post(
        "/api/appointments",
        json={
            "patient_id": p2,
            "start_time": (base + timedelta(minutes=30)).isoformat(),
            "end_time": (base + timedelta(minutes=60)).isoformat(),
            "reason": "Follow-up",
        },
    )
    assert a2.status_code == 201
    a2_id = a2.json()["id"]

    # Rescheduling a2 onto a1 -> 409
    bad_resched = authed_client.patch(
        f"/api/appointments/{a2_id}",
        json={
            "start_time": base.isoformat(),
            "end_time": (base + timedelta(minutes=30)).isoformat(),
        },
    )
    assert bad_resched.status_code == 409

    # Cancelling a1 frees the slot
    authed_client.patch(f"/api/appointments/{a1_id}", json={"status": "cancelled"})
    ok_resched = authed_client.patch(
        f"/api/appointments/{a2_id}",
        json={
            "start_time": base.isoformat(),
            "end_time": (base + timedelta(minutes=30)).isoformat(),
        },
    )
    assert ok_resched.status_code == 200


def test_tomorrow_reminder_queue(authed_client: TestClient):
    p1 = _create_patient(authed_client, "Nadia")
    tomorrow = datetime.now(timezone.utc) + timedelta(days=1)
    start = tomorrow.replace(hour=10, minute=0, second=0, microsecond=0)
    appt = authed_client.post(
        "/api/appointments",
        json={
            "patient_id": p1,
            "start_time": start.isoformat(),
            "end_time": (start + timedelta(minutes=30)).isoformat(),
            "reason": "Lab review",
        },
    )
    assert appt.status_code == 201
    appt_id = appt.json()["id"]

    queue = authed_client.get("/api/appointments/tomorrow").json()
    assert len(queue) == 1
    assert queue[0]["reminder_sent_at"] is None

    sent = authed_client.patch(f"/api/appointments/{appt_id}", json={"mark_reminder_sent": True})
    assert sent.status_code == 200
    assert sent.json()["reminder_sent_at"] is not None
