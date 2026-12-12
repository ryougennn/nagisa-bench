# Rig rules

`template.html` plays the same 8-second animation loop on every character. For it to work on yours, your character needs the bones and the face function below.

## Bones

Somewhere inside the object `buildCharacter()` returns, create one object per row, named exactly as shown and nested under the listed parent. Other objects may sit in between, and you may add extra bones of your own, but the animation only drives these. Use `THREE.Bone`.

| Bone | Parent |
|---|---|
| `hips` | (root of the rig) |
| `spine` | `hips` |
| `chest` | `spine` |
| `neck` | `chest` |
| `head` | `neck` |
| `leftShoulder`, `rightShoulder` | `chest` |
| `leftUpperArm` / `rightUpperArm` | `leftShoulder` / `rightShoulder` |
| `leftLowerArm` / `rightLowerArm` | the upper arm on the same side |
| `leftHand` / `rightHand` | the lower arm on the same side |
| `leftUpperLeg`, `rightUpperLeg` | `hips` |
| `leftLowerLeg` / `rightLowerLeg` | the upper leg on the same side |
| `leftFoot` / `rightFoot` | the lower leg on the same side |

"Left" is the character's own left. The character faces +z, so its left side is +x.

Place each bone at its joint: hips at the pelvis, upper arm at the shoulder joint, lower arm at the elbow, hand at the wrist, upper leg at the hip joint, lower leg at the knee, foot at the ankle, head at the base of the skull.

## Rest pose

- Build the character standing straight, arms hanging down at its sides, legs straight, facing +z.
- **Every bone's rotation must be zero** (identity) when `buildCharacter()` returns. Positions are up to you. The animation's rotations are applied on top of this rest pose, so a bone that starts rotated will move wrongly.

## Attaching the body: skinned or rigid, your choice

- **Skinned**: a `THREE.SkinnedMesh` bound to a `THREE.Skeleton` of these bones, with skin weights, so the surface bends smoothly at the joints.
- **Rigid**: separate meshes added as children of the bones, so each part moves with its bone like a jointed figure.

You can mix the two, for example a skinned body with rigid hair pieces. Either way, parts must not tear apart, leave gaps or pass through each other badly while the animation plays.

## Face

Set `userData.face` on the returned object to a function. The template calls it every frame:

```js
character.userData.face = ({ blink, smile }) => { /* ... */ };
```

- `blink`: 0 = eyes open, 1 = eyes fully closed.
- `smile`: 0 = neutral expression, 1 = full smile.

How you show them is up to you: morph targets, moving or scaling eyelid and mouth meshes, redrawing a canvas texture, and so on.

## What the animation does

| Time (s) | Motion |
|---|---|
| 0.2, 2.6, 4.9, 7.0 | blink |
| 0.4 – 3.4 | right arm raises high to the side and waves; head tilts; smile starts at 0.8 |
| 3.8 – 5.5 | small bow from the spine and chest |
| 5.6 – 6.1 | smile fades |
| 5.9 – 7.3 | left knee lifts, foot flexes |
| always | slight breathing and sway |

## Checking your work

`python3 build.py` writes `scene.html`. Open it in a browser to watch the loop. Add `?t=SECONDS` to the address to freeze one moment, e.g. `scene.html?t=1.9` (mid-wave, smiling) or `scene.html?t=4.5` (bowing). Rig problems the template can detect, such as missing bones, rotated rest pose, wrong parent or a missing face function, are printed as errors in the browser console.
