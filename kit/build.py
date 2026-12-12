#!/usr/bin/env python3
"""Put character.js into the stage: writes scene.html next to this file. Open it in a browser."""
from pathlib import Path

here = Path(__file__).parent
code = (here / "character.js").read_text()
# same as make_scene() in the site's add.py, so the preview matches what gets published
(here / "scene.html").write_text((here / "template.html").read_text().replace(
    "/*CHARACTER*/", code + "\nglobalThis.buildCharacter = buildCharacter;"))
print("wrote", here / "scene.html")
