from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sb=(__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').shipped_script(ROOT, 'script-sandbox.js'))
pro=(__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').shipped_script(ROOT, 'request-pro-next.js'))
asset=(__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_bundle').all_bundles_text(ROOT))
assert "['to','be','been','is','that','which','and','has','have','with','at','of','same']" in sb
assert "Object.defineProperty(api,'not'" in sb
assert "api.throw=api.throws" in sb
assert "ctxWithResponse" in pro and "responseSnapshot" in pro
assert "renderTimingFallback" in pro and "bindTiming" in pro
assert 't.st=\'timing\'' in pro
# V102 moved pm/expect into the one sandbox (script-sandbox.js); the runtime bundle no longer carries it
assert 'expected a function for throw assertion' in sb or 'expected a function for throw assertion' in asset
print('v35 response runtime regression: PASS')
