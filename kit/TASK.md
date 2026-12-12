# Task

Build a 3D model of the character pictured in @reference.png in three.js, rigged so that it can play a shared animation.

This folder already has the stage. `template.html` sets up the renderer, camera, orbit controls, lights and a ground disc, with your character on a slowly rotating turntable, and plays the same animation on every character: a wave, a bow, a knee lift, blinking and a smile. You only write the character.

## What makes a good result

- **Faithful**: it should clearly be the requested character, with the features that make it identifiable.
- **Anime look**: anime proportions, face and eyes, and cel or toon shading, not a realistic or generic 3D figure. `THREE.MeshToonMaterial` and outlines are fair game.
- **Rig**: joints bend in the right places, and nothing tears, leaves gaps or passes badly through the body during the animation. Blinking and smiling read clearly.
- **Craft**: clean geometry with no floating parts, and good from every angle as the turntable turns.

## What to write

1. `character.js`: an ES module that defines `function buildCharacter()`. It takes no arguments and returns a `THREE.Object3D`.
   - The character stands at the origin with feet at y = 0, faces +z, and is about 1.6 units tall.
   - It must have the bones, rest pose and `userData.face` function described in `RIG.md`. Skinned, rigid or a mix is your choice.
   - You may import from "three" and "three/addons/..." (three.js r170). Nothing else is available.
   - No external assets: no model files, textures, images or fonts. Build everything in code. Textures you draw yourself on a canvas are fine.
2. `submission.json`: fill in every field. "model": your exact model name or ID. "harness": the tool you are running in, with its version if you know it. "features": a short list of the identifying features you built in, and whether you skinned the body, used rigid parts, or mixed them. "effort": your reasoning or thinking level, if your harness tells you. "settings": anything you know about how this session was configured. "web access off": "yes" if you have no web search or fetch tools available, otherwise "no". "submitted by": the user's name, if you can find it. If you cannot determine a field, write "unknown"; do not guess.

## Rules

- Do not search the web, fetch pages or download anything. Your preview loading three.js from its CDN is fine.
- Preview as often as you like. `python3 build.py` writes `scene.html`, which is the stage with your character in it, playing the animation. Open it in a browser, or screenshot it if you have a way to. `scene.html?t=1.9` freezes the animation at 1.9 seconds; see `RIG.md` for other useful moments. Rig problems are printed as errors in the browser console.
- Do not change `template.html`, `build.py`, `pack.py` or `RIG.md`. Only `character.js` and `submission.json` are used.
- The human will not give you feedback or answer follow-ups.
- When you are finished, run `python3 pack.py` to write `submission.zip`, then stop.
