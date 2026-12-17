"""Desktop shell entrypoint: starts local FastAPI on 127.0.0.1:8741, opens pywebview window + tray icon."""

from __future__ import annotations

import os
import socket
import sys
import threading
import time
import urllib.request
from pathlib import Path

import uvicorn
from PIL import Image, ImageDraw

from app.config import APP_NAME, DEFAULT_HOST, DEFAULT_PORT, get_data_dir, get_db_path
from app.main import app


def _ensure_std_streams() -> None:
    """In PyInstaller windowed mode (console=False), sys.stdout/stderr are None; redirect to log file."""
    if sys.stdout is None or sys.stderr is None:
        log_path = get_data_dir() / "medidesk.log"
        stream = open(log_path, "a", encoding="utf-8", buffering=1)
        if sys.stdout is None:
            sys.stdout = stream
        if sys.stderr is None:
            sys.stderr = stream


def _find_available_port(host: str, preferred: int) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if s.connect_ex((host, preferred)) != 0:
            return preferred
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind((host, 0))
        return int(s.getsockname()[1])


def _make_tray_icon() -> Image.Image:
    img = Image.new("RGBA", (64, 64), (70, 99, 98, 255))
    draw = ImageDraw.Draw(img)
    draw.rectangle((28, 16, 36, 48), fill=(250, 248, 247, 255))
    draw.rectangle((16, 28, 48, 36), fill=(250, 248, 247, 255))
    return img


def _wait_for_server(url: str, timeout_s: float = 10.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{url}/api/health", timeout=1.0) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.15)


def main() -> None:
    _ensure_std_streams()
    smoke_test = "--smoke-test" in sys.argv or os.environ.get("MEDIDESK_SMOKE_TEST") == "1"
    port = _find_available_port(DEFAULT_HOST, DEFAULT_PORT)
    base_url = f"http://{DEFAULT_HOST}:{port}"

    config = uvicorn.Config(app, host=DEFAULT_HOST, port=port, log_level="warning", log_config=None)
    server = uvicorn.Server(config)
    server_thread = threading.Thread(target=server.run, daemon=True)
    server_thread.start()

    _wait_for_server(base_url)

    if smoke_test:
        import webview  # noqa: F401
        with urllib.request.urlopen(f"{base_url}/api/health", timeout=2.0) as resp:
            assert resp.status == 200, f"Unexpected health status: {resp.status}"
        with urllib.request.urlopen(f"{base_url}/", timeout=2.0) as resp:
            body = resp.read().decode("utf-8", errors="ignore")
            assert resp.status == 200 and "MediDesk" in body, "SPA index failed to serve"
        server.should_exit = True
        server_thread.join(timeout=3.0)
        return

    import webview

    window = webview.create_window(
        title=APP_NAME,
        url=base_url,
        width=1280,
        height=840,
        min_size=(960, 640),
    )

    tray_icon = None
    try:
        import pystray

        def on_open(_icon, _item):
            try:
                window.show()
                window.restore()
            except Exception:
                pass

        def on_backup_folder(_icon, _item):
            target = get_db_path().parent
            if os.name == "nt":
                os.startfile(str(target))  # type: ignore[attr-defined]

        def on_quit(icon, _item):
            server.should_exit = True
            icon.stop()
            try:
                window.destroy()
            except Exception:
                pass

        tray_icon = pystray.Icon(
            APP_NAME,
            _make_tray_icon(),
            APP_NAME,
            menu=pystray.Menu(
                pystray.MenuItem("Open MediDesk", on_open, default=True),
                pystray.MenuItem("Open Data Folder", on_backup_folder),
                pystray.MenuItem("Quit", on_quit),
            ),
        )
        threading.Thread(target=tray_icon.run, daemon=True).start()
    except Exception:
        tray_icon = None

    try:
        webview.start()
    finally:
        server.should_exit = True
        if tray_icon is not None:
            try:
                tray_icon.stop()
            except Exception:
                pass


if __name__ == "__main__":
    main()
