# /// script
# dependencies = ["playwright"]
# ///
"""Screenshot every runs/*/*/scene.html and record its console errors, then rebuild results.json.

Usage: uv run shoot.py [--out .] [--force]
Needs once: uv run --with playwright playwright install chromium
"""
import argparse, functools, http.server, json, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
from add import write_index

ap = argparse.ArgumentParser()
ap.add_argument("--out", default=".")
ap.add_argument("--force", action="store_true", help="re-shoot runs that already have shot.png")
a = ap.parse_args()
out = Path(a.out).resolve()

# serve over http: module imports from the CDN behave like on GitHub Pages, unlike file://
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_): pass
handler = functools.partial(Quiet, directory=out)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{srv.server_port}/"

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])  # software WebGL in headless
    for scene in sorted(out.glob("runs/*/*/scene.html")):
        d = scene.parent
        if (d / "shot.png").exists() and not a.force:
            continue
        print(d.relative_to(out), flush=True)
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        errors = []
        page.on("console", lambda m: m.type == "error" and errors.append(m.text))
        page.on("pageerror", lambda e: errors.append(str(e)))
        try:
            page.goto(base + str(scene.relative_to(out)) + "?still", wait_until="load", timeout=30000)
        except Exception as e:
            errors.append(f"load: {e}")
        page.wait_for_timeout(4000)  # let the scene build and animate a bit
        page.screenshot(path=d / "shot.png")
        page.close()
        meta = json.loads((d / "meta.json").read_text())
        meta["errors"] = errors[:20]
        (d / "meta.json").write_text(json.dumps(meta, indent=1))
        print(f"  {len(errors)} errors")
    browser.close()

print(len(write_index(out)), "runs in results.json")
