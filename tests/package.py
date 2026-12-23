# SPDX-License-Identifier: GPL-3.0-or-later
"""Validate release metadata and the exact contents of the upload archive."""
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
src = root / "extension"
meta = json.loads((src / "metadata.json").read_text())
schema = "org.gnome.shell.extensions.focus-ink"
xml = f"schemas/{schema}.gschema.xml"
assert meta["url"] == "https://github.com/anacortest/focus-ink"
assert meta["donations"]["custom"] == "https://www.paypal.com/donate/?hosted_button_id=B9X7MVK25XRS6"
assert meta["name"] == "Focus Ink"
assert meta["uuid"] == "focus-ink@anacortest.github.io"
assert meta["settings-schema"] == schema
assert meta["description"].strip() and meta["shell-version"] == ["50", "51"]
assert "version" not in meta, "GNOME Extensions assigns the upload version"
node = ET.parse(src / xml).find("schema")
assert node.get("id") == schema
assert node.get("path") == "/" + schema.replace(".", "/") + "/"
keys = {key.get("name") for key in node.findall("key")}
assert all(f"focus-ink-{op}" in keys for op in ("live", "zoom", "draw", "in", "out"))

if len(sys.argv) > 1:
    path = Path(sys.argv[1])
    assert path.name == meta["uuid"] + ".shell-extension.zip"
    files = ("metadata.json", "extension.js", "prefs.js", "view.js", "touch.js", "pad.js", "stylesheet.css", xml)
    expected = {name: src / name for name in files}
    expected["LICENSE"] = root / "LICENSE"
    with ZipFile(path) as archive:
        names = [entry.filename for entry in archive.infolist() if not entry.is_dir()]
        assert sorted(names) == sorted(expected), names
        for name, source in expected.items():
            assert archive.read(name) == source.read_bytes(), name
    print("Release archive verified")
