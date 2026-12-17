# -*- mode: python ; coding: utf-8 -*-

from pathlib import Path
import sys

block_cipher = None
server_dir = Path(SPECPATH)
static_dir = server_dir / "static"

datas = []
if static_dir.exists():
    datas.append((str(static_dir), "static"))

binaries = []
python3t_dll = Path(sys.base_prefix) / "abi3t-compat" / "python3t.dll"
if python3t_dll.exists():
    binaries.append((str(python3t_dll), "."))

a = Analysis(
    [str(server_dir / "desktop.py")],
    pathex=[str(server_dir)],
    binaries=binaries,
    datas=datas,
    hiddenimports=[
        "uvicorn.logging",
        "uvicorn.loops",
        "uvicorn.loops.auto",
        "uvicorn.protocols",
        "uvicorn.protocols.http",
        "uvicorn.protocols.http.auto",
        "uvicorn.lifespan",
        "uvicorn.lifespan.on",
        "webview.platforms.winforms",
        "pystray._win32",
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)
pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name="MediDesk",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=False,
    disable_windowed_traceback=False,
)
