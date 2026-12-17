"""Pytest fixtures providing an isolated temporary SQLite DB and documents directory per test."""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    data_dir = tmp_path / "medidesk_data"
    data_dir.mkdir(parents=True, exist_ok=True)
    db_path = data_dir / "medidesk.db"

    monkeypatch.setenv("MEDIDESK_DATA_DIR", str(data_dir))
    monkeypatch.setenv("MEDIDESK_DB_PATH", str(db_path))
    monkeypatch.delenv("MEDIDESK_DISABLE_AUTH", raising=False)

    from app import database, security
    from app.main import create_app

    security.revoke_all_tokens()
    test_engine = database.build_engine(db_path)
    monkeypatch.setattr(database, "engine", test_engine)
    database.SessionLocal.configure(bind=test_engine)
    database.init_db(test_engine)

    app = create_app()
    with TestClient(app) as tc:
        yield tc

    test_engine.dispose()


@pytest.fixture()
def authed_client(client: TestClient):
    resp = client.post("/api/auth/setup", json={"pin": "1234"})
    assert resp.status_code == 200
    token = resp.json()["token"]
    client.headers.update({"X-MediDesk-Token": token})
    return client
