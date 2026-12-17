"""M1 & M6 tests: health, version, Argon2 PIN auth, lock/unlock, and 30-day offline license grace."""

from fastapi.testclient import TestClient


def test_health_and_version(client: TestClient):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["db_ok"] is True

    v = client.get("/api/version")
    assert v.status_code == 200
    assert v.json()["app_name"] == "MediDesk"


def test_pin_setup_unlock_lock_flow(client: TestClient):
    # Initially unconfigured -> protected endpoint returns 401
    unauth = client.get("/api/patients")
    assert unauth.status_code == 401
    assert unauth.json()["code"] == "PIN_NOT_CONFIGURED"

    setup = client.post("/api/auth/setup", json={"pin": "4321"})
    assert setup.status_code == 200
    token = setup.json()["token"]

    # Wrong PIN fails
    bad = client.post("/api/auth/unlock", json={"pin": "9999"})
    assert bad.status_code == 401
    assert bad.json()["code"] == "INVALID_PIN"

    # Valid token accesses protected routes
    ok = client.get("/api/patients", headers={"X-MediDesk-Token": token})
    assert ok.status_code == 200

    # Lock revokes token
    client.post("/api/auth/lock", headers={"X-MediDesk-Token": token})
    locked = client.get("/api/patients", headers={"X-MediDesk-Token": token})
    assert locked.status_code == 401


def test_license_activation_and_offline_grace(authed_client: TestClient):
    res = authed_client.post(
        "/api/license/activate",
        json={"email": "dr.benali@clinic.local", "password": "secret-password"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["licensed"] is True
    assert data["offline_grace_active"] is True
    assert data["days_remaining"] == 30
