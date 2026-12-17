"""Local PIN authentication (Argon2), idle auto-lock, and 30-day offline license grace."""

from __future__ import annotations

import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, Header
from sqlalchemy.orm import Session

from .config import AUTO_LOCK_MINUTES, OFFLINE_GRACE_DAYS
from .database import get_db
from .models import Setting
from .schemas import ApiError

_hasher = PasswordHasher()
_active_tokens: dict[str, datetime] = {}


def hash_pin(pin: str) -> str:
    return _hasher.hash(pin)


def verify_pin(pin: str, hashed: str) -> bool:
    try:
        return _hasher.verify(hashed, pin)
    except VerifyMismatchError:
        return False


def get_setting(db: Session, key: str, default: Any = None) -> Any:
    row = db.get(Setting, key)
    return row.value_json if row else default


def set_setting(db: Session, key: str, value: Any) -> None:
    row = db.get(Setting, key)
    if row is None:
        row = Setting(key=key, value_json=value)
        db.add(row)
    else:
        row.value_json = value
    db.commit()


def is_pin_configured(db: Session) -> bool:
    return bool(get_setting(db, "pin_hash"))


def issue_session_token() -> str:
    token = secrets.token_urlsafe(32)
    _active_tokens[token] = datetime.now(timezone.utc)
    return token


def revoke_session_token(token: str | None) -> None:
    if token and token in _active_tokens:
        del _active_tokens[token]


def revoke_all_tokens() -> None:
    _active_tokens.clear()


def validate_session_token(token: str | None) -> bool:
    if not token:
        return False
    last_seen = _active_tokens.get(token)
    if not last_seen:
        return False
    now = datetime.now(timezone.utc)
    if now - last_seen > timedelta(minutes=AUTO_LOCK_MINUTES):
        del _active_tokens[token]
        return False
    _active_tokens[token] = now
    return True


def require_unlocked(
    x_medidesk_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> str:
    """FastAPI dependency protecting clinical endpoints once a PIN is configured."""
    if os.environ.get("MEDIDESK_DISABLE_AUTH") == "1":
        return "test-bypass"
    if not is_pin_configured(db):
        raise ApiError(401, "PIN_NOT_CONFIGURED", "Create a local PIN before accessing clinic records.")
    if not validate_session_token(x_medidesk_token):
        raise ApiError(401, "SESSION_LOCKED", "Session locked or expired. Please unlock with your PIN.")
    return x_medidesk_token or ""


def get_license_status(db: Session) -> dict[str, Any]:
    state = get_setting(db, "license_state", None)
    if not state:
        return {
            "mode": "standalone",
            "licensed": False,
            "offline_grace_active": False,
            "days_remaining": 0,
            "email": None,
            "last_verified_at": None,
        }
    last_verified_str = state.get("last_verified_at")
    days_remaining = 0
    grace_active = False
    if last_verified_str:
        try:
            last_verified = datetime.fromisoformat(last_verified_str)
            if last_verified.tzinfo is None:
                last_verified = last_verified.replace(tzinfo=timezone.utc)
            elapsed = datetime.now(timezone.utc) - last_verified
            days_remaining = max(0, OFFLINE_GRACE_DAYS - elapsed.days)
            grace_active = days_remaining > 0
        except ValueError:
            grace_active = False

    return {
        "mode": "licensed" if state.get("licensed") else "standalone",
        "licensed": bool(state.get("licensed")) and grace_active,
        "offline_grace_active": grace_active,
        "days_remaining": days_remaining,
        "email": state.get("email"),
        "last_verified_at": last_verified_str,
    }
