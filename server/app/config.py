"""Runtime configuration and OS user-data paths for MediDesk."""

from __future__ import annotations

import os
import sys
from pathlib import Path

APP_NAME = "MediDesk"
APP_VERSION = "1.0.0"
DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8741
AUTO_LOCK_MINUTES = 15
OFFLINE_GRACE_DAYS = 30


def get_base_dir() -> Path:
    """Return bundle root when frozen with PyInstaller, otherwise server/."""
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS)  # type: ignore[attr-defined]
    return Path(__file__).resolve().parent.parent


def get_data_dir() -> Path:
    """Return OS user-data directory (e.g. %APPDATA%/MediDesk on Windows)."""
    override = os.environ.get("MEDIDESK_DATA_DIR")
    if override:
        path = Path(override)
    elif os.name == "nt":
        appdata = os.environ.get("APPDATA") or str(Path.home() / "AppData" / "Roaming")
        path = Path(appdata) / APP_NAME
    else:
        xdg = os.environ.get("XDG_DATA_HOME") or str(Path.home() / ".local" / "share")
        path = Path(xdg) / APP_NAME

    path.mkdir(parents=True, exist_ok=True)
    return path


def get_db_path() -> Path:
    override = os.environ.get("MEDIDESK_DB_PATH")
    if override:
        p = Path(override)
        p.parent.mkdir(parents=True, exist_ok=True)
        return p
    return get_data_dir() / "medidesk.db"


def get_documents_dir() -> Path:
    path = get_data_dir() / "documents"
    path.mkdir(parents=True, exist_ok=True)
    return path


def get_branding_dir() -> Path:
    path = get_data_dir() / "branding"
    path.mkdir(parents=True, exist_ok=True)
    return path


def get_static_dir() -> Path:
    return get_base_dir() / "static"


def get_firebase_config() -> dict[str, str]:
    return {
        "projectId": os.environ.get("MEDIDESK_FIREBASE_PROJECT_ID", "your-firebase-project"),
        "apiKey": os.environ.get("MEDIDESK_FIREBASE_API_KEY", ""),
    }
