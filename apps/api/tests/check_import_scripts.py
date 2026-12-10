import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app._legacy import import_collection, export_collection


def main():
    doc = {
        "info": {"name": "Script import regression"},
        "event": [
            {"listen": "prerequest", "script": {"exec": ["console.log('collection pre');"]}},
            {"listen": "test", "script": {"exec": ["pm.test('collection post',()=>{});"]}},
        ],
        "item": [{
            "name": "Folder",
            "event": [
                {"listen": "prerequest", "script": {"exec": ["console.log('folder pre');"]}},
                {"listen": "test", "script": {"exec": ["pm.test('folder post',()=>{});"]}},
            ],
            "item": [{
                "name": "Request",
                "event": [
                    {"listen": "prerequest", "script": {"exec": ["pm.variables.set('x','1');"]}},
                    {"listen": "test", "script": {"exec": ["pm.test('request post',()=>{});"]}},
                ],
                "request": {"method": "GET", "url": {"raw": "https://example.test"}},
            }],
        }],
    }
    collection = import_collection(doc)
    req = collection["items"][0]["req"]
    assert "collection pre" in req["preRequest"]
    assert "folder pre" in req["preRequest"]
    assert "pm.variables.set" in req["preRequest"]
    assert req["preRequest"].index("collection pre") < req["preRequest"].index("folder pre") < req["preRequest"].index("pm.variables.set")
    assert "request post" in req["tests"]
    assert "folder post" in req["tests"]
    assert "collection post" in req["tests"]
    assert req["tests"].index("request post") < req["tests"].index("folder post") < req["tests"].index("collection post")
    exported = export_collection(collection)
    listens = [event.get("listen") for event in exported["item"][0].get("event", [])]
    assert listens == ["prerequest", "test"]
    print("Import scripts: PASS")


if __name__ == "__main__":
    main()
