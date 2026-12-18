#!/usr/bin/env python3
"""Record one returned kit (a .zip or a folder) as a new run: copy its character.js, put it into
kit/template.html as scene.html, store its submission.json fields, rebuild results.json.

Usage: python3 add.py MODEL_SLUG RETURNED_KIT [--out .]
Use one slug per model (not per effort level): runs are numbered per slug and grouped by "effort" on the site.
Only character.js and submission.json are read; a zip is read in place, never extracted.
A kit with no character.js (a refusal, say) is still recorded.
"""
import argparse, datetime, hashlib, json, re, zipfile
from pathlib import Path

HERE = Path(__file__).parent
FIELDS = ("model", "harness", "features", "effort", "settings", "web access off", "submitted by",
          "input tokens", "output tokens", "cached tokens", "estimated price")


def read_kit(path):
    """(character.js text or None, submission.json text or None) from a returned .zip or folder."""
    p = Path(path)
    if p.is_dir():
        get = lambda name: next((f.read_text() for f in p.rglob(name) if f.is_file()), None)
    else:
        z = zipfile.ZipFile(p)
        names = {Path(n).name: n for n in z.namelist() if not n.startswith("__MACOSX/")}  # zips often have a top folder
        get = lambda name: z.read(names[name]).decode() if name in names else None
    return get("character.js"), get("submission.json")


def parse_fields(text):
    """Known submission.json fields only, as strings of at most 1000 characters; {} if missing or broken."""
    try:
        data = json.loads(text or "{}")
    except json.JSONDecodeError:
        return {}
    text = lambda v: ", ".join(map(str, v)) if isinstance(v, list) else str(v)  # agents sometimes write lists
    return {k: text(v)[:1000] for k, v in data.items() if k in FIELDS and v} if isinstance(data, dict) else {}


def make_scene(code):
    # same as kit/build.py: the model's module runs first, the template's module picks up buildCharacter
    return (HERE / "kit" / "template.html").read_text().replace(
        "/*CHARACTER*/", code + "\nglobalThis.buildCharacter = buildCharacter;")


def write_index(out):
    runs = [json.loads(p.read_text()) | {"dir": str(p.parent.relative_to(out))}
            for p in sorted(Path(out, "runs").glob("*/*/meta.json"))]
    Path(out, "results.json").write_text(json.dumps(runs, indent=1))
    return runs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("slug", help="model name used as the folder name, e.g. gpt-5-codex")
    ap.add_argument("kit", help="the returned kit: a .zip or a folder")
    ap.add_argument("--out", default=".")
    a = ap.parse_args()
    if not re.fullmatch(r"[a-z0-9][a-z0-9._-]*", a.slug):
        ap.error("slug: lowercase letters, digits, . _ - only")

    code, sub = read_kit(a.kit)
    code = code if code and code.strip() else None
    fields = parse_fields(sub)
    runs = Path(a.out, "runs", a.slug)
    # the same kit sent twice would count as two runs and fake the run-to-run variation
    dupe = next((p.parent for p in runs.glob("*/character.js") if code and p.read_text() == code), None)
    if dupe:
        raise SystemExit(f"already recorded as {dupe}: same character.js")
    n = 1 + max((int(p.name) for p in runs.glob("*") if p.name.isdigit()), default=0)
    d = runs / str(n)
    d.mkdir(parents=True)
    if code:
        (d / "character.js").write_text(code)
        (d / "scene.html").write_text(make_scene(code))
    (d / "meta.json").write_text(json.dumps({
        "slug": a.slug, "sample": n, "date": datetime.date.today().isoformat(), "submission": fields,
        "task_sha256": hashlib.sha256((HERE / "kit" / "TASK.md").read_bytes()).hexdigest()[:12],
        "has_code": bool(code),
    }, indent=1))
    print(f"{d}: " + ("ok" if code else "no character.js (refusal?)"), fields)
    if fields.get("web access off", "").lower() != "yes":
        print('  warning: "web access off" is not "yes"')
    print(len(write_index(a.out)), "runs in results.json; run `uv run shoot.py` for the screenshot")


if __name__ == "__main__":
    assert parse_fields('{"model": "X-1", "harness": "", "evil": "no", "settings": 3}') == {"model": "X-1", "settings": "3"}
    assert parse_fields('{"features": ["a", "b"]}') == {"features": "a, b"}
    assert parse_fields("not json") == parse_fields(None) == parse_fields("[1]") == {}
    assert "x\nglobalThis.buildCharacter = buildCharacter;" in make_scene("x")
    main()
