# Adding submissions to the site

A submission is the `submission.zip` a tester sends back. It holds `character.js` and `submission.json`. A whole zipped kit folder works too.

## One-time setup

You need `python3` and `uv`. Then install the browser used for screenshots once:

```
uv run --with playwright playwright install chromium
```

## Adding a run

From the `nagisa-bench` folder:

1. **Look at what you got.** Open the zip's `submission.json` and check that "model", "effort" and "web access off" are filled in. If something is missing, ask the tester, or fix it after importing (see below).

2. **Import it:**
   ```
   python3 add.py MODEL_SLUG path/to/submission.zip
   ```
   - `MODEL_SLUG` is the model's folder name, e.g. `claude-opus-5-5` or `gpt-5-codex`: lowercase letters, digits, `.`, `_` and `-`.
   - Use **one slug per model**, not per effort level. Runs are numbered #1, #2, #3… under that slug, whoever sent them, and the site groups them by the "effort" field.
   - A zip with no `character.js` is still recorded, as a refusal.
   - `add.py` refuses a `character.js` it has already recorded for that slug, so a resent zip can't count twice.
   - It warns if "web access off" isn't "yes". The run is still recorded, so decide whether to keep it.

3. **Take the screenshot:**
   ```
   uv run shoot.py
   ```
   This screenshots every run that doesn't have one yet and records its console errors. Add `--force` to redo all of them.

4. **Preview locally:**
   ```
   python3 -m http.server
   ```
   Open http://127.0.0.1:8000/, click the new card and check that the scene runs. Stop the server with Ctrl+C.

5. **Publish:**
   ```
   git add runs results.json
   git commit -m "Add MODEL_SLUG run"
   git push
   ```
   GitHub Pages updates within a minute or two.

## Fixing a run's details

Edit `runs/MODEL_SLUG/N/meta.json`. The tester's fields are under `"submission"`, e.g. `"effort": "high"` or `"submitted by": "name"`. Then rebuild the gallery index:

```
python3 -c "from add import write_index; write_index('.')"
```

Effort values are grouped exactly as written, so keep them consistent: `high`, not sometimes `High`.

## Removing a run

Delete its folder and rebuild the index:

```
rm -r runs/MODEL_SLUG/N
python3 -c "from add import write_index; write_index('.')"
```

Numbering continues from the highest run left, so the numbers of other runs never change. If the run had votes, its giscus discussion stays in the repo's Discussions until you delete it there.

## What's in each run folder

| File | What it is |
|---|---|
| `character.js` | the model's code, untouched |
| `scene.html` | that code inside the shared stage (`kit/template.html`); this is what the site runs |
| `meta.json` | date, the tester's fields, the hash of the `TASK.md` it ran against, any console errors |
| `shot.png` | the gallery screenshot |

`results.json` lists every run for the gallery. `add.py` and `shoot.py` rebuild it, so don't edit it by hand.

If you change `kit/TASK.md`, new runs get a different `task_sha256` in `meta.json`, which keeps them distinguishable from older runs.
