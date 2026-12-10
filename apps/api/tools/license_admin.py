#!/usr/bin/env python3
"""API Engineering Workspace — offline license administration (for the product owner).

  1. Create the signing key pair once (keep the private key secret, NEVER ship it):
       py tools/license_admin.py keygen --out C:\\secure\\aew-license --install
     --install writes the PUBLIC key into app/services/license_public_key.txt, so every build
     you ship trusts licenses signed with your private key.

  2. Find a machine's device id (on that machine; also shown in Settings › License):
       py tools/license_admin.py device-id

  3. Issue a license file:
       py tools/license_admin.py issue --key C:\\secure\\aew-license\\license-private.key ^
           --customer "Nguyen Van A" --plan personal --days 365 --device <device id> ^
           --out "Nguyen Van A.aewlic"
     Omit --device for a license that works on any machine. --expires 2027-12-31 instead of
     --days, or --perpetual for no expiry.

  4. The customer opens Settings › License › Import license file (or pastes it).

     py tools/license_admin.py verify --file "Nguyen Van A.aewlic"   # check a file

  Your own development machine: issue a license WITHOUT --device and install it machine-wide, so
  every data folder (and every test run's temporary workspace) is licensed:
     py tools/license_admin.py issue --key ... --customer "Owner" --perpetual --out owner.aewlic
     py tools/license_admin.py install --file owner.aewlic

Signing uses the `cryptography` package when installed, otherwise a pure-Python Ed25519.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.services import ed25519_pure  # noqa: E402

PRODUCT = "api-engineering-workspace"
BUNDLED = ROOT / "app" / "services" / "license_public_key.txt"
ALL_FEATURES = ["api-discovery", "workflow-debugger", "git-sync", "ai-byok", "performance", "monitors", "mocks"]


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _public_from_private(secret: bytes) -> bytes:
    try:
        from cryptography.hazmat.primitives import serialization
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
        return Ed25519PrivateKey.from_private_bytes(secret).public_key().public_bytes(
            serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    except ImportError:
        return ed25519_pure.public_key(secret)


def _sign(secret: bytes, message: bytes) -> bytes:
    try:
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
        return Ed25519PrivateKey.from_private_bytes(secret).sign(message)
    except ImportError:
        return ed25519_pure.sign(secret, message)


def read_private(path: str) -> bytes:
    text = "".join(ln.strip() for ln in Path(path).read_text("utf-8").splitlines() if ln.strip() and not ln.startswith("#"))
    secret = unb64(text)
    if len(secret) != 32:
        raise SystemExit("not an Ed25519 private key file: %s" % path)
    return secret


def cmd_keygen(args):
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    private_path, public_path = out / "license-private.key", out / "license-public.key"
    if private_path.exists() and not args.force:
        raise SystemExit("%s already exists — use --force to replace it (licenses signed with the old key stop working)" % private_path)
    secret = os.urandom(32)
    public = _public_from_private(secret)
    private_path.write_text("# API Engineering Workspace license SIGNING key — keep secret, never ship it\n%s\n" % b64(secret), "utf-8")
    try:
        os.chmod(private_path, 0o600)
    except OSError:
        pass
    public_path.write_text(b64(public) + "\n", "utf-8")
    print("private key : %s   (keep it secret and backed up)" % private_path)
    print("public key  : %s" % b64(public))
    if args.install:
        BUNDLED.write_text("# Public key for offline licenses (tools/license_admin.py keygen --install)\n%s\n" % b64(public), "utf-8")
        print("installed   : %s  (ship this file with the app)" % BUNDLED)


def device_id(data_dir=None) -> str:
    # Same data folder as `py app.py` uses: --data-dir, else API_WORKSPACE_DATA_DIR, else the app folder.
    from app.services.application_data import ApplicationDataPaths
    from app.services.license import LicenseService
    root = data_dir or os.environ.get("API_WORKSPACE_DATA_DIR") or str(ROOT)
    return LicenseService(ApplicationDataPaths.from_env(root)).device_id()


def cmd_device_id(args):
    print(device_id(args.data_dir))


def cmd_issue(args):
    secret = read_private(args.key)
    now = datetime.now(timezone.utc).replace(microsecond=0)
    if args.perpetual:
        expires = None
    elif args.expires:
        expires = datetime.fromisoformat(args.expires).replace(tzinfo=timezone.utc)
        if len(args.expires) <= 10:
            expires = expires.replace(hour=23, minute=59, second=59)
    else:
        expires = now + timedelta(days=args.days)
    document = {
        "product": PRODUCT, "licenseId": str(uuid.uuid4()), "customer": args.customer, "plan": args.plan,
        "features": args.features.split(",") if args.features else ALL_FEATURES,
        "issuedAt": now.isoformat(), "expiresAt": expires.isoformat() if expires else None,
        "graceDays": args.grace_days, "deviceLimit": args.device_limit,
    }
    if args.device:
        document["deviceId"] = args.device.strip()
    payload = b64(json.dumps(document, separators=(",", ":"), sort_keys=True).encode("utf-8"))
    token = payload + "." + b64(_sign(secret, payload.encode("ascii")))
    header = ["# API Engineering Workspace license",
              "# Customer : %s" % args.customer,
              "# Plan     : %s" % args.plan,
              "# Expires  : %s" % (document["expiresAt"] or "never"),
              "# Device   : %s" % (document.get("deviceId") or "any machine"),
              "# Import it in Settings > License > Import license file."]
    text = "\n".join(header) + "\n" + token + "\n"
    if args.out:
        Path(args.out).write_text(text, "utf-8")
        print("license written to %s" % args.out)
    else:
        print(text)


def cmd_verify(args):
    from app.services.license import clean_token, verify_signature
    token = clean_token(Path(args.file).read_text("utf-8"))
    public = args.public_key or "".join(
        ln.strip() for ln in BUNDLED.read_text("utf-8").splitlines() if ln.strip() and not ln.startswith("#"))
    payload, sig = token.split(".", 1)
    ok = verify_signature(public, payload.encode("ascii"), unb64(sig))
    print(json.dumps(json.loads(unb64(payload)), indent=2))
    print("signature: %s" % ("VALID" if ok else "INVALID"))
    raise SystemExit(0 if ok else 1)


def cmd_install(args):
    from app.services.application_data import ApplicationDataPaths
    from app.services.license import LicenseService
    svc = LicenseService(ApplicationDataPaths.from_env(args.data_dir or os.environ.get("API_WORKSPACE_DATA_DIR") or str(ROOT)))
    text = Path(args.file).read_text("utf-8")
    from app.services.license import clean_token
    svc._verify_entitlement(clean_token(text))                     # refuse files this app would not accept
    target = svc.machine_entitlement_path()
    target.write_text(text, "utf-8")
    print("installed for this machine: %s" % target)
    print("every data folder on this computer is now licensed (use a license issued WITHOUT --device)")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    k = sub.add_parser("keygen", help="create the signing key pair")
    k.add_argument("--out", required=True, help="folder for license-private.key / license-public.key")
    k.add_argument("--install", action="store_true", help="also write the public key into the app")
    k.add_argument("--force", action="store_true")
    k.set_defaults(fn=cmd_keygen)
    d = sub.add_parser("device-id", help="print this machine's device id")
    d.add_argument("--data-dir", help="the app's data folder if app.py is started with --data-dir")
    d.set_defaults(fn=cmd_device_id)
    i = sub.add_parser("issue", help="issue a signed license file")
    i.add_argument("--key", required=True, help="license-private.key")
    i.add_argument("--customer", required=True)
    i.add_argument("--plan", default="personal")
    i.add_argument("--features", default="", help="comma separated; default: all")
    g = i.add_mutually_exclusive_group()
    g.add_argument("--days", type=int, default=365)
    g.add_argument("--expires", help="YYYY-MM-DD")
    g.add_argument("--perpetual", action="store_true")
    i.add_argument("--device", help="bind to this device id (Settings › License shows it)")
    i.add_argument("--grace-days", type=int, default=7)
    i.add_argument("--device-limit", type=int, default=1)
    i.add_argument("--out")
    i.set_defaults(fn=cmd_issue)
    m = sub.add_parser("install", help="install a license for the whole machine (all data folders, test runs)")
    m.add_argument("--file", required=True)
    m.add_argument("--data-dir")
    m.set_defaults(fn=cmd_install)
    v = sub.add_parser("verify", help="check a license file")
    v.add_argument("--file", required=True)
    v.add_argument("--public-key")
    v.set_defaults(fn=cmd_verify)
    args = ap.parse_args(argv)
    args.fn(args)


if __name__ == "__main__":
    main()
