# Desktop shell

The project now contains two desktop shells. The recommended production shell
is **Tauri 2** in `src-tauri/`; the earlier pywebview launcher remains available
as a compatibility option. Both preserve the current React interface and start
the Python engine on loopback only.

## Tauri 2 (recommended)

Install Rust, the Tauri system prerequisites and PyInstaller, then build the
sidecar for the same target triple as the desktop bundle:

Run every command below from the extracted `api-engineering-workspace` root;
do not move `src-tauri` or `frontend` out of that directory.
The first Tauri build automatically runs `npm ci --include=dev` when
`frontend/node_modules` is missing, so TypeScript and Vite are available.
The build hook searches upward for the workspace root, making it safe to invoke
Tauri from either the root, `frontend`, or `src-tauri` directory.
The release includes a complete Tauri icon set in `src-tauri/icons`; regenerate
it after changing `app-icon.svg` with `cargo tauri icon src-tauri/icons/app-icon.svg`.

Apple Silicon (`uname -m` returns `arm64`):

```bash
python3 -m pip install pyinstaller
python3 desktop/build_sidecar.py --target aarch64-apple-darwin
cargo tauri build --target aarch64-apple-darwin
```

Intel Mac (`uname -m` returns `x86_64`):

```bash
python3 -m pip install pyinstaller
python3 desktop/build_sidecar.py --target x86_64-apple-darwin
cargo tauri build --target x86_64-apple-darwin
```

For a resilient macOS build, use the project helper after building the sidecar:

```bash
./tools/build_macos_app.sh
```

It builds the `.app` first and then the DMG. If Tauri's Finder/AppleScript-based
`bundle_dmg.sh` fails, the valid `.app` is preserved and the helper creates a
plain drag-to-Applications DMG with Apple's `hdiutil`. The complete Tauri DMG
output is saved as `dmg-build.log` beside the bundle directories.

The first installed launch may take longer while macOS verifies and PyInstaller
unpacks the embedded Python engine. The shell displays a local loading window
immediately, checks engine readiness on a background thread for up to 90 seconds,
and writes startup milestones to:

```text
~/Library/Application Support/com.apiengineering.workspace/startup.log
```

Python sidecar stdout, stderr and termination events are captured separately in
`engine.log` in the same directory. Startup errors remain visible in the loading
window and do not unwind through the macOS AppKit launch callback.

The desktop login page preserves the per-launch `desktopToken`, sends it in the
`X-Desktop-Token` header before React is mounted, and carries it into the React
workspace after authentication. A rebuild updates the executable and bundled
assets only; the SQLite workspace remains outside the `.app` at
`~/Library/Application Support/com.apiengineering.workspace/workspace.db`.

If startup fails, the app now shows the error and that log path instead of
closing silently. For a locally built unsigned app, use Finder's **Open** action
from the context menu once. Check Gatekeeper and the nested sidecar with:

```bash
spctl --assess --type execute --verbose=4 "/Applications/API Engineering Workspace.app"
codesign --verify --deep --strict --verbose=4 "/Applications/API Engineering Workspace.app"
```

Use an appropriate Linux or Windows target when building AppImage/MSI packages.
Tauri stores the SQLite database
and encryption key in the operating system app-data directory. A random token
is required on every local API call, so another local page cannot call the
desktop engine without it.

## Compatibility launcher

```bash
python -m pip install -r requirements-desktop.txt
python desktop/launcher.py
```

Deep links can be forwarded with:

```bash
python desktop/launcher.py --open api-workspace://workflow/WORKFLOW_ID
```

Local Tauri builds intentionally omit `tauri-plugin-updater`. Register it only
for a signed release that includes a valid updater public key and HTTPS endpoint;
initializing the plugin with a missing/null `plugins.updater` configuration makes
Tauri exit before the Python sidecar or main window can start.

For a distributable directory:

```bash
pyinstaller --noconfirm --windowed --name APIEngineeringWorkspace \
  --add-data "frontend-dist:frontend-dist" \
  --add-data "postman-clone.html:." \
  desktop/launcher.py
```

An MSI/DMG/AppImage wrapper should package the resulting `dist` directory; the
workspace database and encryption key must remain in an OS user-data directory
and must not be embedded in the installer.
