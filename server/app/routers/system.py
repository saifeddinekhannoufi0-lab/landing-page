"""System, authentication, settings, license, update check, backup/restore, and audit routes."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
from fastapi import APIRouter, Depends, File, Form, Header, Response, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..config import (
    APP_NAME,
    APP_VERSION,
    AUTO_LOCK_MINUTES,
    get_branding_dir,
    get_db_path,
    get_documents_dir,
    get_firebase_config,
)
from ..database import get_db
from ..models import AuditLog
from ..schemas import (
    ApiError,
    AuditLogOut,
    AuthStatusOut,
    ClinicSettingsIn,
    HealthOut,
    LicenseActivateIn,
    PinSetupIn,
    PinUnlockIn,
    TokenOut,
    VersionOut,
)
from ..security import (
    get_license_status,
    get_setting,
    hash_pin,
    is_pin_configured,
    issue_session_token,
    require_unlocked,
    revoke_all_tokens,
    revoke_session_token,
    set_setting,
    validate_session_token,
    verify_pin,
)
from ..services.audit import record_audit
from ..services.backup import create_encrypted_backup, restore_encrypted_backup

router = APIRouter(prefix="/api", tags=["system"])

DEFAULT_CLINIC_SETTINGS = ClinicSettingsIn().model_dump()


@router.get("/health", response_model=HealthOut)
def health_check(db: Session = Depends(get_db)) -> HealthOut:
    db_ok = False
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False
    return HealthOut(status="ok" if db_ok else "degraded", version=APP_VERSION, db_ok=db_ok)


@router.get("/version", response_model=VersionOut)
def get_version() -> VersionOut:
    return VersionOut(version=APP_VERSION, app_name=APP_NAME)


@router.get("/updates/check")
def check_updates() -> dict[str, Any]:
    """Non-blocking check against Firestore releases/latest if internet & project configured."""
    cfg = get_firebase_config()
    project_id = cfg["projectId"]
    if not project_id or project_id == "your-firebase-project":
        return {"update_available": False, "current_version": APP_VERSION, "latest_version": APP_VERSION, "checked": False}

    url = f"https://firestore.googleapis.com/v1/projects/{project_id}/databases/(default)/documents/releases/latest"
    try:
        resp = httpx.get(url, timeout=2.5)
        if resp.status_code != 200:
            return {"update_available": False, "current_version": APP_VERSION, "latest_version": APP_VERSION, "checked": False}
        fields = resp.json().get("fields", {})
        latest = fields.get("version", {}).get("stringValue", APP_VERSION)
        download_url = fields.get("downloadUrl", {}).get("stringValue", "")
        notes = fields.get("notes", {}).get("stringValue", "")
        return {
            "update_available": latest != APP_VERSION,
            "current_version": APP_VERSION,
            "latest_version": latest,
            "download_url": download_url,
            "notes": notes,
            "checked": True,
        }
    except Exception:
        return {"update_available": False, "current_version": APP_VERSION, "latest_version": APP_VERSION, "checked": False}


@router.get("/auth/status", response_model=AuthStatusOut)
def auth_status(
    x_medidesk_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> AuthStatusOut:
    return AuthStatusOut(
        pin_configured=is_pin_configured(db),
        unlocked=validate_session_token(x_medidesk_token),
        auto_lock_minutes=AUTO_LOCK_MINUTES,
        license=get_license_status(db),
    )


@router.post("/auth/setup", response_model=TokenOut)
def setup_pin(payload: PinSetupIn, db: Session = Depends(get_db)) -> TokenOut:
    if is_pin_configured(db):
        raise ApiError(409, "PIN_ALREADY_SET", "Local PIN is already configured. Unlock and update from Settings.")
    set_setting(db, "pin_hash", hash_pin(payload.pin))
    record_audit(db, "pin_created", "auth", "local")
    db.commit()
    return TokenOut(token=issue_session_token(), unlocked=True)


@router.post("/auth/unlock", response_model=TokenOut)
def unlock_app(payload: PinUnlockIn, db: Session = Depends(get_db)) -> TokenOut:
    stored = get_setting(db, "pin_hash")
    if not stored:
        raise ApiError(400, "PIN_NOT_CONFIGURED", "No PIN has been configured yet.")
    if not verify_pin(payload.pin, stored):
        raise ApiError(401, "INVALID_PIN", "Incorrect PIN.")
    return TokenOut(token=issue_session_token(), unlocked=True)


@router.post("/auth/lock")
def lock_app(x_medidesk_token: str | None = Header(default=None)) -> dict[str, bool]:
    revoke_session_token(x_medidesk_token)
    return {"locked": True}


@router.post("/auth/change-pin")
def change_pin(
    payload: PinSetupIn,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    set_setting(db, "pin_hash", hash_pin(payload.pin))
    revoke_all_tokens()
    record_audit(db, "pin_changed", "auth", "local")
    db.commit()
    return {"updated": True}


@router.post("/license/activate")
def activate_license(
    payload: LicenseActivateIn,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Activate doctor license via Firebase Auth REST API when configured, or offline/demo fallback."""
    cfg = get_firebase_config()
    now_iso = datetime.now(timezone.utc).isoformat()
    licensed = False

    if cfg["apiKey"]:
        try:
            url = f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={cfg['apiKey']}"
            resp = httpx.post(
                url,
                json={"email": payload.email, "password": payload.password, "returnSecureToken": True},
                timeout=5.0,
            )
            if resp.status_code != 200:
                raise ApiError(401, "LICENSE_AUTH_FAILED", "Invalid Firebase account credentials.")
            licensed = True
        except ApiError:
            raise
        except Exception as exc:
            raise ApiError(503, "LICENSE_OFFLINE", "Could not reach license server while activating.") from exc
    else:
        # Local development / offline standalone mode when Firebase key is not bundled yet
        licensed = "@" in payload.email and len(payload.password) >= 4

    if not licensed:
        raise ApiError(401, "LICENSE_AUTH_FAILED", "Invalid license credentials.")

    state = {
        "licensed": True,
        "email": payload.email,
        "last_verified_at": now_iso,
    }
    set_setting(db, "license_state", state)
    record_audit(db, "license_activated", "license", payload.email)
    db.commit()
    return get_license_status(db)


@router.get("/settings")
def read_settings(
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    saved = get_setting(db, "clinic_settings", {})
    return {**DEFAULT_CLINIC_SETTINGS, **(saved or {})}


@router.put("/settings")
def update_settings(
    payload: ClinicSettingsIn,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    data = payload.model_dump()
    existing = get_setting(db, "clinic_settings", {}) or {}
    if not data.get("logo_filename") and existing.get("logo_filename"):
        data["logo_filename"] = existing["logo_filename"]
    set_setting(db, "clinic_settings", data)
    record_audit(db, "settings_updated", "settings", "clinic")
    db.commit()
    return data


@router.post("/settings/logo")
async def upload_clinic_logo(
    file: UploadFile = File(...),
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ext = Path(file.filename or "logo.png").suffix.lower()
    if ext not in {".png", ".jpg", ".jpeg"}:
        raise ApiError(400, "INVALID_LOGO_FORMAT", "Logo must be a PNG or JPG image.")
    target = get_branding_dir() / f"clinic_logo{ext}"
    content = await file.read()
    target.write_bytes(content)
    current = {**DEFAULT_CLINIC_SETTINGS, **(get_setting(db, "clinic_settings", {}) or {})}
    current["logo_filename"] = target.name
    set_setting(db, "clinic_settings", current)
    record_audit(db, "logo_uploaded", "settings", target.name)
    db.commit()
    return current


@router.get("/settings/logo")
def get_clinic_logo(db: Session = Depends(get_db)):
    current = get_setting(db, "clinic_settings", {}) or {}
    filename = current.get("logo_filename")
    if not filename:
        raise ApiError(404, "LOGO_NOT_FOUND", "No clinic logo configured.")
    path = get_branding_dir() / filename
    if not path.exists():
        raise ApiError(404, "LOGO_NOT_FOUND", "Logo file missing.")
    return FileResponse(path)


@router.get("/audit", response_model=list[AuditLogOut])
def list_audit_log(
    limit: int = 50,
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> list[AuditLog]:
    return db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(min(limit, 200)).all()


@router.post("/backup")
def export_backup(
    passphrase: str = Form(...),
    _token: str = Depends(require_unlocked),
    db: Session = Depends(get_db),
) -> Response:
    if len(passphrase) < 4:
        raise ApiError(400, "WEAK_PASSPHRASE", "Backup passphrase must be at least 4 characters.")
    blob = create_encrypted_backup(
        db_path=get_db_path(),
        documents_dir=get_documents_dir(),
        branding_dir=get_branding_dir(),
        passphrase=passphrase,
    )
    record_audit(db, "backup_exported", "backup", "local", {"bytes": len(blob)})
    db.commit()
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    return Response(
        content=blob,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="medidesk-backup-{stamp}.mdbk"'},
    )


@router.post("/restore")
async def restore_backup(
    passphrase: str = Form(...),
    file: UploadFile = File(...),
    _token: str = Depends(require_unlocked),
) -> dict[str, Any]:
    payload = await file.read()
    try:
        result = restore_encrypted_backup(
            payload=payload,
            passphrase=passphrase,
            db_path=get_db_path(),
            documents_dir=get_documents_dir(),
            branding_dir=get_branding_dir(),
        )
    except ValueError as exc:
        raise ApiError(400, "RESTORE_FAILED", str(exc)) from exc
    return {"restored": True, **result}
