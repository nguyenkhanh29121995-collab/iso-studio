#!/usr/bin/env python3
"""Generate channel manifest after Tauri has created/signed updater artifacts.

This does not sign an artifact itself. It refuses missing signature/sha256 data so
an unsigned update cannot accidentally be published.
"""
from __future__ import annotations
import argparse, hashlib, json
from datetime import datetime, timezone
from pathlib import Path

p=argparse.ArgumentParser(); p.add_argument('--version',required=True);p.add_argument('--channel',choices=['stable','beta','internal'],required=True);p.add_argument('--platform',required=True);p.add_argument('--arch',required=True);p.add_argument('--artifact',required=True);p.add_argument('--signature',required=True);p.add_argument('--download-url',required=True);p.add_argument('--notes',default='');p.add_argument('--out',required=True);a=p.parse_args()
artifact=Path(a.artifact); sig=Path(a.signature).read_text('utf-8').strip()
if not artifact.is_file() or not sig: raise SystemExit('Artifact and non-empty updater signature are required')
sha=hashlib.sha256(artifact.read_bytes()).hexdigest()
doc={'version':a.version,'channel':a.channel,'platform':a.platform,'arch':a.arch,'downloadUrl':a.download_url,'signature':sig,'sha256':sha,'releaseNotes':a.notes,'publishedAt':datetime.now(timezone.utc).isoformat()}
Path(a.out).write_text(json.dumps(doc,indent=2), 'utf-8'); print(a.out)
