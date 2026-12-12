#!/usr/bin/env python3
"""Pack only the files the site uses into submission.zip."""
import zipfile
from pathlib import Path

here = Path(__file__).parent
with zipfile.ZipFile(here / "submission.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for name in ("character.js", "submission.json"):
        if (here / name).is_file():
            z.write(here / name, name)
print("wrote", here / "submission.zip")
