# Python sidecar

Build `app.py` with PyInstaller/Nuitka and copy the executable here using
Tauri's target-triple suffix, for example:

`api-workspace-engine-x86_64-pc-windows-msvc.exe`

The shell passes `--desktop`, a random `--desktop-token`, an unused loopback
port and an OS-specific `--data-dir`. The backend binds only to `127.0.0.1` in
desktop mode and rejects API traffic without the token.
