"""Encrypted local backup & restore (.mdbk): ZIP + AES-GCM with PBKDF2-HMAC-SHA256 key."""

from __future__ import annotations

import json
import os
import shutil
import sqlite3
import tempfile
import zipfile
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

MAGIC = b"MDBK1"
SALT_LEN = 16
NONCE_LEN = 12
ITERATIONS = 390_000


def _derive_key(passphrase: str, salt: bytes) -> bytes:
    if not passphrase:
        raise ValueError("Passphrase cannot be empty.")
    kdf = PBKDF2HMAC(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        iterations=ITERATIONS,
    )
    return kdf.derive(passphrase.encode("utf-8"))


def create_encrypted_backup(
    db_path: Path,
    documents_dir: Path,
    branding_dir: Path,
    passphrase: str,
) -> bytes:
    """Snapshot SQLite safely + documents/branding into a ZIP, then encrypt with AES-256-GCM."""
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        snapshot_db = tmp_path / "medidesk.db"

        if db_path.exists():
            src_conn = sqlite3.connect(str(db_path))
            dst_conn = sqlite3.connect(str(snapshot_db))
            try:
                src_conn.backup(dst_conn)
            finally:
                dst_conn.close()
                src_conn.close()

        zip_buf = BytesIO()
        with zipfile.ZipFile(zip_buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            manifest = {
                "format": "mdbk",
                "version": 1,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            zf.writestr("manifest.json", json.dumps(manifest))
            if snapshot_db.exists():
                zf.write(snapshot_db, arcname="medidesk.db")

            for folder_name, folder_path in [("documents", documents_dir), ("branding", branding_dir)]:
                if folder_path.exists():
                    for file in folder_path.rglob("*"):
                        if file.is_file():
                            rel = file.relative_to(folder_path).as_posix()
                            zf.write(file, arcname=f"{folder_name}/{rel}")

        plaintext = zip_buf.getvalue()

    salt = os.urandom(SALT_LEN)
    nonce = os.urandom(NONCE_LEN)
    key = _derive_key(passphrase, salt)
    ciphertext = AESGCM(key).encrypt(nonce, plaintext, MAGIC)
    return MAGIC + salt + nonce + ciphertext


def restore_encrypted_backup(
    payload: bytes,
    passphrase: str,
    db_path: Path,
    documents_dir: Path,
    branding_dir: Path,
) -> dict[str, int]:
    """Decrypt a .mdbk archive and atomically restore SQLite DB and documents."""
    if len(payload) < len(MAGIC) + SALT_LEN + NONCE_LEN + 16 or not payload.startswith(MAGIC):
        raise ValueError("Invalid .mdbk backup file header.")

    offset = len(MAGIC)
    salt = payload[offset : offset + SALT_LEN]
    offset += SALT_LEN
    nonce = payload[offset : offset + NONCE_LEN]
    offset += NONCE_LEN
    ciphertext = payload[offset:]

    key = _derive_key(passphrase, salt)
    try:
        plaintext = AESGCM(key).decrypt(nonce, ciphertext, MAGIC)
    except Exception as exc:
        raise ValueError("Incorrect passphrase or corrupted backup file.") from exc

    restored_docs = 0
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        with zipfile.ZipFile(BytesIO(plaintext), "r") as zf:
            zf.extractall(tmp_path)

        extracted_db = tmp_path / "medidesk.db"
        if not extracted_db.exists():
            raise ValueError("Backup archive does not contain medidesk.db.")

        db_path.parent.mkdir(parents=True, exist_ok=True)
        src_conn = sqlite3.connect(str(extracted_db))
        dst_conn = sqlite3.connect(str(db_path))
        try:
            src_conn.backup(dst_conn)
        finally:
            dst_conn.close()
            src_conn.close()

        for folder_name, target_dir in [("documents", documents_dir), ("branding", branding_dir)]:
            src_dir = tmp_path / folder_name
            target_dir.mkdir(parents=True, exist_ok=True)
            if src_dir.exists():
                for item in src_dir.rglob("*"):
                    if item.is_file():
                        rel = item.relative_to(src_dir)
                        dest = target_dir / rel
                        dest.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copy2(item, dest)
                        if folder_name == "documents":
                            restored_docs += 1

    return {"restored_documents": restored_docs}
