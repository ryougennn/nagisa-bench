import * as THREE from "three";

// ---------------------------------------------------------------------------
// Anime schoolgirl (sailor blazer, pleated skirt, antennae hair).
// Rigid parts parented to the required bones. Rest pose: all bone rotations 0.
// Character faces +z, character's left is +x, feet at y=0, height ~1.6.
// ---------------------------------------------------------------------------

const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, ...extra });

const C = {
  skin: 0xffdfc4,
  skinShade: 0xf2c49c,
  hair: 0x8d4a2b,
  hairDark: 0x6e3a22,
  hairLight: 0xb06a3e,
  blazer: 0xf3df9e,
  blazerShade: 0xe6cf85,
  white: 0xffffff,
  red: 0xc93a4a,
  redDark: 0xa92c3c,
  navy: 0x3d4470,
  navyDark: 0x2f3560,
  skirt: 0x3a4170,
  skirtDark: 0x2e345e,
  sock: 0xf6f6f6,
  shoe: 0x6b3a28,
  shoeDark: 0x4a2718,
  iris: 0x7a3d12,
  irisDark: 0x4a2208,
  outline: 0x1c1210,
};

const outlineMat = new THREE.MeshBasicMaterial({ color: C.outline, side: THREE.BackSide });

function addOutline(mesh, s = 1.06) {
  return mesh; // inverted-hull outlines rendered as grey fill in this stage, so outlines are off (toon shading only)
  const o = new THREE.Mesh(mesh.geometry, outlineMat);
  o.scale.setScalar(s);
  o.castShadow = false;
  o.receiveShadow = false;
  mesh.add(o);
  return mesh;
}

// mesh helper: geometry is centred; position/scale set on the mesh itself so
// outlines (children, scaled about the mesh origin) stay aligned.
function M(geo, mat, parent, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, outline = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  if (outline) addOutline(m);
  return m;
}

const sphere = (r = 1, w = 24, h = 18) => new THREE.SphereGeometry(r, w, h);
const capsule = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 14);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const cyl = (rt, rb, h, seg = 20) => new THREE.CylinderGeometry(rt, rb, h, seg);

function bone(name, parent, x, y, z) {
  const b = new THREE.Bone();
  b.name = name;
  b.position.set(x, y, z);
  parent.add(b);
  return b;
}

function crestTexture() {
  const cv = document.createElement("canvas");
  cv.width = 128; cv.height = 160;
  const g = cv.getContext("2d");
  g.fillStyle = "#2f4d9e"; g.beginPath();
  g.moveTo(14, 12); g.lineTo(114, 12); g.lineTo(114, 92);
  g.quadraticCurveTo(114, 132, 64, 150); g.quadraticCurveTo(14, 132, 14, 92); g.closePath(); g.fill();
  g.lineWidth = 8; g.strokeStyle = "#e8b83a"; g.stroke();
  g.fillStyle = "#c93a4a"; g.beginPath(); g.moveTo(14, 98); g.lineTo(114, 98);
  g.quadraticCurveTo(114, 132, 64, 150); g.quadraticCurveTo(14, 132, 14, 98); g.closePath(); g.fill();
  // star
  g.fillStyle = "#fff6c8"; g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 16 : 34, a = -Math.PI / 2 + i * Math.PI / 5;
    const x = 64 + Math.cos(a) * r, y = 62 + Math.sin(a) * r;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.closePath(); g.fill();
  g.fillStyle = "#e8b83a"; g.fillRect(40, 118, 48, 10);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildCharacter() {
  const root = new THREE.Group();
  root.name = "character";

  // ---- rig ---------------------------------------------------------------
  const hips = bone("hips", root, 0, 0.84, 0);
  const spine = bone("spine", hips, 0, 0.08, 0);
  const chest = bone("chest", spine, 0, 0.12, 0);
  const neck = bone("neck", chest, 0, 0.11, 0);
  const head = bone("head", neck, 0, 0.06, 0);

  const leftShoulder = bone("leftShoulder", chest, 0.19, 0.09, 0);
  const rightShoulder = bone("rightShoulder", chest, -0.19, 0.09, 0);
  const leftUpperArm = bone("leftUpperArm", leftShoulder, 0.03, -0.02, 0);
  const rightUpperArm = bone("rightUpperArm", rightShoulder, -0.03, -0.02, 0);
  const leftLowerArm = bone("leftLowerArm", leftUpperArm, 0, -0.30, 0);
  const rightLowerArm = bone("rightLowerArm", rightUpperArm, 0, -0.30, 0);
  const leftHand = bone("leftHand", leftLowerArm, 0, -0.29, 0);
  const rightHand = bone("rightHand", rightLowerArm, 0, -0.29, 0);

  const leftUpperLeg = bone("leftUpperLeg", hips, 0.09, -0.03, 0);
  const rightUpperLeg = bone("rightUpperLeg", hips, -0.09, -0.03, 0);
  const leftLowerLeg = bone("leftLowerLeg", leftUpperLeg, 0, -0.38, 0);
  const rightLowerLeg = bone("rightLowerLeg", rightUpperLeg, 0, -0.38, 0);
  const leftFoot = bone("leftFoot", leftLowerLeg, 0, -0.37, 0);
  const rightFoot = bone("rightFoot", rightLowerLeg, 0, -0.37, 0);

  const skinMat = toon(C.skin), hairMat = toon(C.hair), hairDarkMat = toon(C.hairDark);
  const blazerMat = toon(C.blazer), whiteMat = toon(C.white), redMat = toon(C.red);
  const navyMat = toon(C.navy), skirtMat = toon(C.skirt), skirtDarkMat = toon(C.skirtDark);
  const shoeMat = toon(C.shoe), sockMat = toon(C.sock);

  // ---- hips / skirt ------------------------------------------------------
  M(sphere(), blazerMat, hips, 0, 0.01, 0, 0.175, 0.13, 0.115); // pelvis under blazer
  M(cyl(0.178, 0.185, 0.045), navyMat, hips, 0, 0.02, 0, 1, 1, 0.88); // waistband
  const skirt = M(cyl(0.17, 0.265, 0.20, 28), skirtMat, hips, 0, -0.09, 0, 1, 1, 0.86, false);
  skirt.material.side = THREE.DoubleSide;
  for (let i = 0; i < 16; i++) { // pleats following the cone slope
    const grp = new THREE.Group();
    grp.position.set(0, -0.09, 0);
    grp.rotation.y = (i / 16) * Math.PI * 2;
    hips.add(grp);
    const p = M(box(0.042, 0.20, 0.012), i % 2 ? skirtDarkMat : skirtMat, grp, 0, 0, 0.218, 1, 1, 1, false);
    p.rotation.x = -0.33; // top inward, bottom outward, like the skirt surface
  }

  // ---- torso -------------------------------------------------------------
  // spine: lower blazer (tapered, tall so spine/chest bend leaves no gap)
  M(cyl(0.165, 0.20, 0.32, 24), blazerMat, spine, 0, -0.05, 0, 1, 1, 0.72);
  M(box(0.006, 0.30, 0.005), toon(C.blazerShade), spine, 0, -0.05, 0.128, 1, 1, 1, false); // front opening hint
  M(sphere(0.013), whiteMat, spine, 0, 0.02, 0.122, 1, 1, 0.6, false); // buttons
  M(sphere(0.013), whiteMat, spine, 0, -0.12, 0.138, 1, 1, 0.6, false);

  // chest: upper blazer (tapered cylinder, flat top so the turtleneck shows)
  M(cyl(0.155, 0.175, 0.24, 24), blazerMat, chest, 0, -0.02, 0, 1, 1, 0.74);
  M(box(0.006, 0.22, 0.005), toon(C.blazerShade), chest, 0, -0.02, 0.12, 1, 1, 1, false);
  M(sphere(0.012), whiteMat, chest, 0, 0.05, 0.118, 1, 1, 0.6, false);
  M(sphere(0.012), whiteMat, chest, 0, -0.06, 0.122, 1, 1, 0.6, false);
  M(box(0.075, 0.028, 0.01), toon(C.blazerShade), chest, 0.115, -0.09, 0.12, 1, 1, 1, false); // pockets
  M(box(0.075, 0.028, 0.01), toon(C.blazerShade), chest, -0.115, -0.09, 0.12, 1, 1, 1, false);
  const crest = M(new THREE.PlaneGeometry(0.056, 0.07),
    new THREE.MeshToonMaterial({ map: crestTexture() }), chest, 0.115, -0.03, 0.124, 1, 1, 1, false);
  crest.rotation.x = -0.06;

  // turtleneck (on chest so it stays with the torso; overlaps the head)
  M(cyl(0.062, 0.07, 0.14, 18), navyMat, chest, 0, 0.12, 0, 1, 1, 1);

  // sailor collar: two front panels + back panel, red stripes as children
  function collarPanel(side) { // side: +1 = character's left (+x)
    const panel = M(box(0.30, 0.018, 0.14), whiteMat, chest, side * 0.125, 0.14, 0.02, 1, 1, 1, false);
    panel.rotation.set(0.15, -side * 0.42, -side * 0.60);
    M(box(0.285, 0.005, 0.125), redMat, panel, 0, 0.012, 0, 1, 1, 1, false);
    M(box(0.285, 0.005, 0.125), redMat, panel, 0, 0.005, 0, 1, 1, 1, false);
    return panel;
  }
  collarPanel(1); collarPanel(-1);
  const backCollar = M(box(0.26, 0.018, 0.12), whiteMat, chest, 0, 0.17, -0.05, 1, 1, 1, false);
  backCollar.rotation.x = -0.3;
  M(box(0.245, 0.005, 0.105), redMat, backCollar, 0, 0.012, 0, 1, 1, 1, false);
  M(box(0.245, 0.005, 0.105), redMat, backCollar, 0, 0.005, 0, 1, 1, 1, false);

  // ---- arms --------------------------------------------------------------
  function buildArm(upper, lower, hand, side) { // side +1 left, -1 right
    M(sphere(), blazerMat, upper, 0, -0.01, 0, 0.072, 0.062, 0.062); // shoulder pad
    M(capsule(0.044, 0.20), blazerMat, upper, 0, -0.145, 0);
    M(sphere(0.042), blazerMat, upper, 0, -0.29, 0, 1, 0.8, 1); // elbow cap
    M(capsule(0.04, 0.20), blazerMat, lower, 0, -0.14, 0);
    // cuff: white with two red bands
    M(cyl(0.05, 0.05, 0.05, 18), whiteMat, lower, 0, -0.255, 0, 1, 1, 1, false);
    M(cyl(0.052, 0.052, 0.018, 18), redMat, lower, 0, -0.27, 0, 1, 1, 1, false);
    M(cyl(0.052, 0.052, 0.012, 18), redMat, lower, 0, -0.245, 0, 1, 1, 1, false);
    // hand: palm + fingers + thumb
    M(sphere(), skinMat, hand, 0, -0.03, 0, 0.046, 0.05, 0.022);
    const fx = [-0.031, -0.0105, 0.0105, 0.031];
    fx.forEach((x, i) => {
      const f = M(capsule(0.011, 0.045), skinMat, hand, x, -0.105, 0.002, 1, 1, 1, false);
      f.rotation.z = (i - 1.5) * 0.09 * side * -1 * -1; // gentle fan
      f.rotation.x = 0.06;
    });
    const th = M(capsule(0.012, 0.045), skinMat, hand, side * 0.048, -0.045, 0.012, 1, 1, 1, false);
    th.rotation.z = -side * 0.85;
    th.rotation.x = 0.3;
  }
  buildArm(leftUpperArm, leftLowerArm, leftHand, 1);
  buildArm(rightUpperArm, rightLowerArm, rightHand, -1);

  // ---- legs / feet ---------------------------------------------------------
  function buildLeg(upper, lower, foot) {
    M(capsule(0.055, 0.26), skinMat, upper, 0, -0.19, 0);
    M(sphere(0.05), skinMat, upper, 0, -0.37, 0, 1, 0.9, 1, false); // knee
    M(capsule(0.048, 0.16), skinMat, lower, 0, -0.12, 0);
    M(capsule(0.047, 0.12), sockMat, lower, 0, -0.26, 0); // knee sock
    M(sphere(0.05), sockMat, lower, 0, -0.36, 0, 1, 0.9, 1, false);
    // shoe
    M(sphere(), shoeMat, foot, 0, -0.032, 0.038, 0.056, 0.038, 0.105);
    const sole = M(box(0.11, 0.014, 0.22), toon(C.shoeDark), foot, 0, -0.06, 0.032, 1, 1, 1, false);
    sole.position.y = -0.06;
    const strap = M(box(0.102, 0.014, 0.05), shoeMat, foot, 0, -0.012, 0.055, 1, 1, 1, false);
    strap.rotation.x = 0.35;
  }
  buildLeg(leftUpperLeg, leftLowerLeg, leftFoot);
  buildLeg(rightUpperLeg, rightLowerLeg, rightFoot);

  // ---- head ---------------------------------------------------------------
  M(sphere(), skinMat, head, 0, 0.13, 0, 0.145, 0.17, 0.14); // face
  M(sphere(), skinMat, head, 0.142, 0.12, 0, 0.028, 0.04, 0.03, false); // ears
  M(sphere(), skinMat, head, -0.142, 0.12, 0, 0.028, 0.04, 0.03, false);
  M(sphere(0.008), toon(C.skinShade), head, 0, 0.095, 0.136, 1, 1, 1, false); // nose

  const blushMat = toon(0xf7a8a0);
  const blushL = M(sphere(), blushMat, head, 0.082, 0.095, 0.108, 0.024, 0.014, 0.008, false);
  const blushR = M(sphere(), blushMat, head, -0.082, 0.095, 0.108, 0.024, 0.014, 0.008, false);

  // eyes
  const eyeContents = [], eyelids = [];
  function buildEye(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.055, 0.145, 0.115);
    head.add(g);
    const content = new THREE.Group(); g.add(content); eyeContents.push(content);
    M(sphere(), whiteMat, content, 0, 0, 0, 0.032, 0.042, 0.012, false); // sclera
    M(sphere(), toon(C.iris), content, 0, 0, 0.008, 0.026, 0.034, 0.012, false); // iris
    M(sphere(), toon(C.irisDark), content, 0, 0, 0.016, 0.013, 0.02, 0.01, false); // pupil
    M(sphere(0.008), whiteMat, content, -0.009, 0.013, 0.02, 1, 1, 0.6, false); // highlights
    M(sphere(0.005), whiteMat, content, 0.01, -0.009, 0.02, 1, 1, 0.6, false);
    const lid = new THREE.Group(); lid.position.y = 0.05; g.add(lid); eyelids.push(lid);
    M(sphere(), skinMat, lid, 0, 0, 0.004, 0.035, 0.043, 0.014, false);
    const lash = M(new THREE.TorusGeometry(0.034, 0.0045, 8, 20, Math.PI), toon(0x2a1a12), lid, 0, 0.004, 0.018, 1, 1.15, 1, false);
    lash.rotation.x = 0.1;
    const brow = M(capsule(0.004, 0.045), hairDarkMat, head, side * 0.055, 0.21, 0.128, 1, 1, 1, false);
    brow.rotation.z = -side * 0.12;
  }
  buildEye(1); buildEye(-1);

  // mouth: neutral line + open smile
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, 0.075, 0.132);
  head.add(mouthGroup);
  const neutralMouth = M(box(0.026, 0.0035, 0.004), toon(0x5a3a2a), mouthGroup, 0, 0, 0, 1, 1, 1, false);
  const smileMouth = new THREE.Group(); mouthGroup.add(smileMouth);
  M(new THREE.SphereGeometry(0.03, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    toon(0x8a3232), smileMouth, 0, -0.002, 0, 1, 0.75, 0.35, false);
  M(new THREE.SphereGeometry(0.028, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    whiteMat, smileMouth, 0, 0.004, 0.002, 1, 0.45, 0.3, false);

  // hair: cap (top only), bangs, side + back locks, antennae
  const capGeo = new THREE.SphereGeometry(0.16, 28, 18, 0, Math.PI * 2, 0, 1.65);
  const cap = M(capGeo, hairMat, head, 0, 0.155, -0.04, 1.02, 1.05, 0.98);
  cap.material.side = THREE.DoubleSide;
  for (let i = -2; i <= 2; i++) { // bangs
    const b = M(sphere(), hairMat, head, i * 0.045, 0.205 - Math.abs(i) * 0.012, 0.115 - Math.abs(i) * 0.008,
      0.052, 0.055, 0.032);
    b.rotation.z = -i * 0.12;
  }
  M(sphere(), hairMat, head, 0, 0.23, 0.06, 0.09, 0.045, 0.07, false); // centre part
  M(sphere(), hairMat, head, 0, 0.195, 0.125, 0.05, 0.05, 0.03, false); // centre bang covering forehead gap
  const sideLock = (side) => {
    const l = M(capsule(0.036, 0.17), hairMat, head, side * 0.148, 0.0, -0.01, 1, 1, 1);
    l.rotation.z = -side * 0.07;
    const tip = M(capsule(0.03, 0.05), hairDarkMat, head, side * 0.158, -0.13, -0.01, 1, 1, 1, false);
    tip.rotation.z = -side * 0.07;
    const hl = M(sphere(), toon(C.hairLight), head, side * 0.14, 0.08, 0.03, 0.025, 0.06, 0.02, false);
    hl.rotation.z = -side * 0.07;
  };
  sideLock(1); sideLock(-1);
  M(sphere(), hairMat, head, 0, 0.02, -0.125, 0.15, 0.19, 0.06, false); // back mass
  const backLock = (side) => {
    const l = M(capsule(0.034, 0.14), hairMat, head, side * 0.075, -0.03, -0.14, 1, 1, 1, false);
    l.rotation.z = -side * 0.1;
  };
  backLock(1); backLock(-1);
  // small red hair tie on the character's left side (as in the reference)
  M(sphere(0.014), redMat, head, 0.15, 0.14, -0.02, 1, 1, 1, false);

  function antenna(side) {
    const pts = [
      new THREE.Vector3(side * 0.015, 0.29, -0.02),
      new THREE.Vector3(side * 0.04, 0.38, 0.0),
      new THREE.Vector3(side * 0.10, 0.415, 0.0),
      new THREE.Vector3(side * 0.145, 0.385, 0.0),
      new THREE.Vector3(side * 0.135, 0.325, 0.0),
    ];
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.005, 8), hairDarkMat);
    head.add(tube);
    return tube;
  }
  antenna(1); antenna(-1);

  // ---- face ---------------------------------------------------------------
  root.userData.face = ({ blink, smile }) => {
    for (const c of eyeContents) c.scale.y = 1 - blink * 0.92;
    for (const l of eyelids) l.position.y = 0.05 - blink * 0.055;
    neutralMouth.visible = smile < 0.6;
    smileMouth.visible = smile >= 0.15;
    const s = Math.max(0.001, smile);
    smileMouth.scale.set(s, s, s);
    mouthGroup.position.y = 0.075 + smile * 0.004;
    blushL.scale.set(0.024 * (1 + 0.3 * smile), 0.014 * (1 + 0.3 * smile), 0.008);
    blushR.scale.set(0.024 * (1 + 0.3 * smile), 0.014 * (1 + 0.3 * smile), 0.008);
  };

  return root;
}
