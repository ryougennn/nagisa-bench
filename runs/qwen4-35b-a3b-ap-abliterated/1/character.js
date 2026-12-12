/* Nagisa (CLANNAD) — anime schoolgirl, rigid ball-jointed rig, toon shaded.
   Stands at origin, feet at y=0, faces +z, ~1.6 units tall. */
import * as THREE from "three";

const PI = Math.PI, TAU = PI * 2;

/* ---------- cel shading ---------- */
const ramp = new THREE.DataTexture(new Uint8Array([112, 170, 224, 255]), 4, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;
const toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...o });

const INK = 0x38251d;
function inkMat(th) {
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace(
      "#include <begin_vertex>",
      "vec3 transformed = vec3( position ) + normalize( normal ) * " + th.toFixed(4) + ";");
  };
  m.customProgramCacheKey = () => "ink" + th;
  return m;
}
/* mesh + inverted-hull outline */
function part(geo, mat, th = 0.008) {
  const m = new THREE.Mesh(geo, mat);
  if (th > 0) m.add(new THREE.Mesh(geo, inkMat(th)));
  return m;
}

/* ---------- geometry helpers ---------- */
function ellipsoid(rx, ry, rz, ws = 18, hs = 12) {
  const g = new THREE.SphereGeometry(1, ws, hs); g.scale(rx, ry, rz); return g;
}
/* flip index winding so face normals point radially outward */
function ensureOutward(g, pos, test) {
  const n = g.attributes.normal;
  let dot = 0;
  for (let i = 0; i < pos.length / 3 && dot === 0; i++) {
    const t = test(pos, i);
    if (t) dot = n.getX(i) * t[0] + n.getZ(i) * t[1];
  }
  if (dot < 0) {
    const idx = g.index.array;
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    g.index.needsUpdate = true;
    g.computeVertexNormals();
  }
  return g;
}
/* vertical tube from rings [{y, rx, rz?, cx?, cz?}], open ends */
function tubeY(rings, seg = 22) {
  const pos = [], uv = [], idx = [];
  rings.forEach((r, i) => {
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU;
      pos.push((r.cx || 0) + Math.cos(a) * r.rx, r.y, (r.cz || 0) + Math.sin(a) * (r.rz ?? r.rx));
      uv.push(j / seg, i / (rings.length - 1));
    }
  });
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return ensureOutward(g, pos, (p, i) => {
    const cx = rings[i / (seg + 1) | 0].cx || 0, cz = rings[i / (seg + 1) | 0].cz || 0;
    const dx = p[i * 3] - cx, dz = p[i * 3 + 2] - cz;
    return (dx || dz) ? [dx, dz] : null;
  });
}
/* parametric surface fn(u,v)->Vector3; canvas row of the texture == v */
function surf(fn, nu, nv) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) {
    const p = fn(j / nu, i / nv);
    pos.push(p.x, p.y, p.z); uv.push(j / nu, 1 - i / nv);
  }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) {
    const a = i * (nu + 1) + j, b = a + nu + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return ensureOutward(g, pos, (p, i) => {
    const dx = p[i * 3], dz = p[i * 3 + 2];
    return (dx || dz) ? [dx, dz] : null;
  });
}
function canvasTex(size, draw) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  draw(cv.getContext("2d"), size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- palette ---------- */
const C = {
  skin: 0xf8d7c2, hair: 0x9c5836, cream: 0xead9b0, white: 0xf6f3ec,
  navy: 0x47527e, navyD: 0x39426b, red: 0xa8434a, shoe: 0x66412e,
  sole: 0x4a3226, ink: INK,
};
const M = {
  skin: toon(C.skin), hair: toon(C.hair), cream: toon(C.cream), white: toon(C.white),
  navy: toon(C.navy, { side: THREE.DoubleSide }), navyD: toon(C.navyD),
  red: toon(C.red), shoe: toon(C.shoe), sole: toon(C.sole),
};

/* ---------- face texture ---------- */
const faceCv = document.createElement("canvas");
faceCv.width = faceCv.height = 512;
const faceTex = new THREE.CanvasTexture(faceCv);
faceTex.colorSpace = THREE.SRGBColorSpace;

function drawFace(blink, smile) {
  const c = faceCv.getContext("2d");
  c.clearRect(0, 0, 512, 512);
  const line = (col, w) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = "round"; };

  // blush
  c.fillStyle = "rgba(240,138,114," + (0.16 + 0.16 * smile).toFixed(3) + ")";
  for (const bx of [148, 364]) {
    c.beginPath(); c.ellipse(bx, 352, 42, 22, 0, 0, TAU); c.fill();
  }

  // eyes
  const open = 1 - blink;
  for (const s of [-1, 1]) {
    const cx = 256 + 92 * s;
    if (open > 0.15) {
      c.save(); c.translate(cx, 292); c.scale(1, Math.max(0.1, open));
      c.fillStyle = "#fbf7f1";
      c.beginPath(); c.ellipse(0, 0, 60, 72, 0, 0, TAU); c.fill();
      const g = c.createLinearGradient(0, -70, 0, 74);
      g.addColorStop(0, "#57320e"); g.addColorStop(0.55, "#a86a24"); g.addColorStop(1, "#e2a352");
      c.fillStyle = g;
      c.beginPath(); c.ellipse(0, 4, 50, 62, 0, 0, TAU); c.fill();
      line("#3a2208", 6);
      c.beginPath(); c.ellipse(0, 4, 50, 62, 0, 0, TAU); c.stroke();
      c.fillStyle = "#2a1608";
      c.beginPath(); c.ellipse(0, 6, 21, 29, 0, 0, TAU); c.fill();
      c.fillStyle = "rgba(255,214,150,0.55)";
      c.beginPath(); c.ellipse(0, 36, 26, 17, 0, 0, TAU); c.fill();
      c.fillStyle = "#ffffff";
      c.beginPath(); c.arc(-22, -26, 14, 0, TAU); c.fill();
      c.beginPath(); c.arc(20, 20, 7, 0, TAU); c.fill();
      c.beginPath(); c.arc(27, -32, 4, 0, TAU); c.fill();
      line("#2c1a0e", 14);                       // upper lash
      c.beginPath(); c.ellipse(0, -2, 61, 73, 0, PI * 1.06, PI * 1.94); c.stroke();
      line("#2c1a0e", 8);                        // outer flick
      c.beginPath(); c.moveTo(56 * s, -20); c.lineTo(72 * s, -34); c.stroke();
      c.restore();
    } else {
      line("#2c1a0e", 9);                        // closed lid
      c.beginPath(); c.moveTo(cx - 50, 292); c.quadraticCurveTo(cx, 308, cx + 50, 292); c.stroke();
      c.beginPath(); c.moveTo(cx + 48 * s, 292); c.lineTo(cx + 62 * s, 284); c.stroke();
    }
    line("#7a4526", 7);                          // brow
    c.beginPath(); c.moveTo(cx - 38, 220); c.quadraticCurveTo(cx, 206, cx + 38, 218); c.stroke();
  }

  // nose
  line("#d9a088", 5);
  c.beginPath(); c.moveTo(254, 362); c.lineTo(260, 366); c.stroke();

  // mouth
  const w = 28 + 38 * smile, my = 398, d = 8 + 24 * smile;
  if (smile > 0.5) {
    c.fillStyle = "#7c3430";
    c.beginPath();
    c.moveTo(256 - w, my + 2);
    c.quadraticCurveTo(256, my + 10 + 30 * smile, 256 + w, my + 2);
    c.quadraticCurveTo(256, my + 12, 256 - w, my + 2);
    c.fill();
  }
  line("#a8574a", 7);
  c.beginPath(); c.moveTo(256 - w, my); c.quadraticCurveTo(256, my + d, 256 + w, my); c.stroke();
}
drawFace(0, 0);

/* ---------- crest + collar textures ---------- */
const crestTex = canvasTex(128, (c, S) => {
  c.clearRect(0, 0, S, S);
  c.beginPath();
  c.moveTo(64, 12); c.lineTo(110, 28); c.lineTo(104, 72); c.lineTo(64, 116); c.lineTo(24, 72); c.lineTo(18, 28);
  c.closePath();
  c.fillStyle = "#2e3a66"; c.fill();
  c.lineWidth = 7; c.strokeStyle = "#d8b04a"; c.stroke();
  c.fillStyle = "#f2efe6";
  c.fillRect(58, 34, 12, 62); c.fillRect(36, 54, 56, 12);
  c.fillStyle = "#e8c860";
  c.beginPath(); c.arc(64, 60, 9, 0, TAU); c.fill();
});
const collarTex = canvasTex(256, (c, S) => {
  c.fillStyle = "#f4f1e8"; c.fillRect(0, 0, S, S);
  c.fillStyle = "#a8434a";
  c.fillRect(0, S * 0.80, S, S * 0.055);
  c.fillRect(0, S * 0.895, S, S * 0.055);
  c.fillStyle = "#39426b";
  c.fillRect(0, 0, S, S * 0.035);
});

/* ---------- jacket profile (world y -> rx, rz) ---------- */
const JPROF = [
  [0.97, 0.128, 0.102], [1.06, 0.136, 0.106], [1.14, 0.150, 0.112],
  [1.22, 0.157, 0.112], [1.28, 0.150, 0.108], [1.31, 0.118, 0.094], [1.33, 0.072, 0.068],
];
function jR(y) {
  if (y <= JPROF[0][0]) return [JPROF[0][1], JPROF[0][2]];
  for (let i = 1; i < JPROF.length; i++) if (y <= JPROF[i][0]) {
    const t = (y - JPROF[i - 1][0]) / (JPROF[i][0] - JPROF[i - 1][0]);
    return [JPROF[i - 1][1] + t * (JPROF[i][1] - JPROF[i - 1][1]),
            JPROF[i - 1][2] + t * (JPROF[i][2] - JPROF[i - 1][2])];
  }
  const l = JPROF[JPROF.length - 1]; return [l[1], l[2]];
}
/* radius of the jacket ellipse at angle phi (from +z) and height y */
function ellR(phi, y) {
  const [rx, rz] = jR(y);
  return 1 / Math.sqrt(Math.pow(Math.sin(phi) / rx, 2) + Math.pow(Math.cos(phi) / rz, 2));
}

/* ---------- build ---------- */
export function buildCharacter() {
  const root = new THREE.Group();
  root.name = "nagisa";
  const pend = [];                                 // [obj, bone, x,y,z] world-anchored
  const wp = (o, b, x, y, z) => { o.position.set(x, y, z); pend.push([o, b, x, y, z]); return o; };
  const bone = (name, parent, x, y, z) => {
    const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z);
    (parent || root).add(b); return b;
  };

  const B = {};
  B.hips = bone("hips", root, 0, 0.86, 0);
  B.spine = bone("spine", B.hips, 0, 0.12, 0);
  B.chest = bone("chest", B.spine, 0, 0.16, 0);
  B.neck = bone("neck", B.chest, 0, 0.17, 0);
  B.head = bone("head", B.neck, 0, 0.09, 0);

  const headC = new THREE.Vector3(0, 0.05, -0.008); // head sphere center, local to head bone
  const capC = new THREE.Vector3(0, 0.052, -0.014);

  /* ----- head + face ----- */
  {
    const head = part(ellipsoid(0.1104, 0.1196, 0.1127), M.skin, 0.008);
    head.position.copy(headC); B.head.add(head);
    const face = new THREE.Mesh(
      new THREE.SphereGeometry(0.1172, 32, 20, PI / 2 - 1.05, 2.1, 0.30 * PI, 0.44 * PI),
      toon(0xffffff, { map: faceTex, transparent: true, alphaTest: 0.08 }));
    face.position.copy(headC); B.head.add(face);

    // hair cap with face opening
    const cap = part(new THREE.SphereGeometry(0.1235, 28, 18, PI / 2 + 1.25, TAU - 2.5, 0, PI * 0.66), M.hair, 0.009);
    cap.position.copy(capC); B.head.add(cap);

    const tuft = (rx, ry, rz, dir, rot) => {
      const t = part(ellipsoid(rx, ry, rz, 12, 9), M.hair, 0.0075);
      t.position.copy(capC).addScaledVector(dir, 1);
      t.rotation.set(rot[0], rot[1], rot[2]);
      B.head.add(t); return t;
    };
    const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
    // bangs
    const bangs = [[-0.72, 0.048], [-0.43, 0.060], [-0.145, 0.052], [0.145, 0.052], [0.43, 0.060], [0.72, 0.048]];
    for (const [a, ry] of bangs) {
      const d = V(Math.sin(a) * 0.844, 0.536, Math.cos(a) * 0.844);
      tuft(0.033, ry, 0.024, d.clone().multiplyScalar(0.118), [-0.30, a * 0.35, a * 0.6]);
    }
    // side locks
    for (const s of [-1, 1]) {
      const d = V(Math.sin(1.16 * s) * 0.968, 0.249, Math.cos(1.16 * s) * 0.968);
      tuft(0.034, 0.100, 0.028, d.clone().multiplyScalar(0.120), [-0.12, 0, 0.45 * s]);
    }
    // back bob flicks
    for (const s of [-1.05, -0.52, 0, 0.52, 1.05]) {
      const phi = -PI / 2 + s, th = 0.55 * PI;
      const d = V(-Math.cos(phi) * Math.sin(th), Math.cos(th), Math.sin(phi) * Math.sin(th));
      tuft(0.040, 0.088, 0.032, d.clone().multiplyScalar(0.122), [0.5, 0, -0.7 * s]);
    }
    // ahoge
    const ahoge = (pts, r) => {
      const cur = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
      const t = part(new THREE.TubeGeometry(cur, 24, r, 6), M.hair, 0.004);
      B.head.add(t);
    };
    ahoge([[0.012, 0.15, 0.030], [0.060, 0.28, 0.050], [0.025, 0.40, 0.020], [-0.030, 0.30, -0.015]], 0.0055);
    ahoge([[-0.015, 0.15, 0.035], [-0.055, 0.27, 0.065], [0.005, 0.37, 0.055], [0.050, 0.28, 0.010]], 0.0048);
    // red hair pins (her left temple)
    for (const p of [[0.62, 0.42, 0.66], [0.76, 0.28, 0.58]]) {
      const pin = part(ellipsoid(0.008, 0.008, 0.008, 8, 6), M.red, 0.003);
      pin.position.copy(capC).addScaledVector(V(...p), 0.121);
      B.head.add(pin);
    }
  }

  /* ----- torso ----- */
  {
    const lower = part(tubeY([
      { y: 0.80, rx: 0.150, rz: 0.112 }, { y: 0.86, rx: 0.146, rz: 0.110 },
      { y: 0.92, rx: 0.136, rz: 0.105 }, { y: 1.00, rx: 0.128, rz: 0.102 },
    ]), M.cream);
    wp(lower, B.spine, 0, 0, 0);

    const upper = part(tubeY([
      { y: 0.97, rx: 0.128, rz: 0.102 }, { y: 1.06, rx: 0.136, rz: 0.106 },
      { y: 1.14, rx: 0.150, rz: 0.112 }, { y: 1.22, rx: 0.157, rz: 0.112 },
      { y: 1.28, rx: 0.150, rz: 0.108 }, { y: 1.31, rx: 0.118, rz: 0.094 },
      { y: 1.33, rx: 0.072, rz: 0.068 },
    ]), M.cream);
    wp(upper, B.chest, 0, 0, 0);

    for (const y of [1.235, 1.155, 1.075, 0.995]) {
      const b = part(ellipsoid(0.0085, 0.0085, 0.006, 10, 8), M.white, 0.003);
      wp(b, B.chest, 0, y, ellR(0, y) + 0.004);
    }
    const crest = new THREE.Mesh(surf((u, v) => {
      const phi = 0.62 - 0.21 + 0.42 * u, y = 1.205 - 0.10 * v;
      const r = ellR(phi, y) + 0.004;
      return new THREE.Vector3(r * Math.sin(phi), y, r * Math.cos(phi));
    }, 16, 6), toon(0xffffff, { map: crestTex, transparent: true, alphaTest: 0.08 }));
    wp(crest, B.chest, 0, 0, 0);

    // navy turtleneck + neck
    wp(part(tubeY([{ y: 1.24, rx: 0.056 }, { y: 1.33, rx: 0.052 }, { y: 1.385, rx: 0.050 }]), M.navyD, 0.005), B.chest, 0, 0, 0);
    wp(part(tubeY([{ y: 1.26, rx: 0.046 }, { y: 1.34, rx: 0.044 }, { y: 1.385, rx: 0.044 }]), M.skin, 0.005), B.chest, 0, 0, 0);

    // sailor collar: offset shell of the jacket
    const collar = part(surf((u, v) => {
      const phi = 0.5 + (TAU - 1.0) * u;
      const q = Math.abs(phi - PI) / (PI - 0.5);
      const yE = 1.04 + 0.13 * q;
      const y = 1.33 + (yE - 1.33) * Math.pow(v, 1.1);
      const r = ellR(phi, 1.33) + (ellR(phi, yE) - ellR(phi, 1.33)) * Math.pow(v, 0.9) + 0.018 * v;
      return new THREE.Vector3(r * Math.sin(phi), y, r * Math.cos(phi));
    }, 72, 10), toon(0xffffff, { map: collarTex, side: THREE.DoubleSide }), 0.008);
    wp(collar, B.chest, 0, 0, 0);
  }

  /* ----- skirt ----- */
  {
    const skirt = part(surf((u, v) => {
      const phi = u * TAU;
      const base = 0.148 + 0.150 * Math.pow(v, 1.15);
      const fold = 1 + 0.12 * v * (0.5 + 0.5 * Math.cos(12 * phi));
      const r = base * fold;
      return new THREE.Vector3(r * Math.cos(phi), 0.98 - 0.36 * v, r * Math.sin(phi));
    }, 120, 8), M.navy, 0.009);
    wp(skirt, B.hips, 0, 0, 0);
  }

  /* ----- arms ----- */
  for (const s of [1, -1]) {
    const S = s > 0 ? "left" : "right";
    B[S + "Shoulder"] = bone(S + "Shoulder", B.chest, 0.10 * s, 0.13, 0);
    B[S + "UpperArm"] = bone(S + "UpperArm", B[S + "Shoulder"], 0.065 * s, 0, 0);
    const fr = new THREE.Group();
    fr.position.set(0, 0, 0); fr.rotation.z = 0.10 * s;
    B[S + "UpperArm"].add(fr);

    const sh = part(ellipsoid(0.052, 0.052, 0.048), M.cream);
    sh.position.y = -0.012; fr.add(sh);
    fr.add(part(tubeY([
      { y: -0.005, rx: 0.050, rz: 0.047 }, { y: -0.06, rx: 0.054, rz: 0.050 },
      { y: -0.27, rx: 0.046, rz: 0.043 },
    ]), M.cream));
    const el = part(ellipsoid(0.046, 0.046, 0.043), M.cream);
    el.position.y = -0.27; fr.add(el);

    B[S + "LowerArm"] = bone(S + "LowerArm", fr, 0, -0.27, 0);
    const la = B[S + "LowerArm"];
    la.add(part(tubeY([
      { y: 0.01, rx: 0.046, rz: 0.043 }, { y: -0.10, rx: 0.044, rz: 0.041 },
      { y: -0.20, rx: 0.041, rz: 0.039 },
    ]), M.cream));
    la.add(part(tubeY([                                    // wide cuff
      { y: -0.195, rx: 0.050, rz: 0.048 }, { y: -0.25, rx: 0.050, rz: 0.048 },
    ]), M.white));
    for (const y of [-0.212, -0.232]) {
      const st = part(tubeY([{ y: y, rx: 0.052, rz: 0.050 }, { y: y - 0.011, rx: 0.052, rz: 0.050 }]), M.red, 0.0035);
      la.add(st);
    }
    const capD = part(new THREE.CircleGeometry(0.0495, 20), M.white, 0);
    capD.rotation.x = -PI / 2; capD.position.y = -0.194; la.add(capD);
    const wr = part(ellipsoid(0.033, 0.033, 0.031), M.skin, 0.005);
    wr.position.y = -0.25; la.add(wr);

    B[S + "Hand"] = bone(S + "Hand", la, 0, -0.25, 0);
    const hd = new THREE.Group();          // rest twist: palms face out, not the thigh
    hd.rotation.y = 1.0 * s;
    B[S + "Hand"].add(hd);
    const palm = part(ellipsoid(0.016, 0.038, 0.030), M.skin, 0.005);
    palm.position.set(0, -0.030, 0.002); hd.add(palm);
    const fing = part(ellipsoid(0.013, 0.040, 0.026), M.skin, 0.005);
    fing.position.set(0, -0.080, 0.006); hd.add(fing);
    const th = part(ellipsoid(0.011, 0.020, 0.011, 10, 8), M.skin, 0.004);
    th.position.set(-0.020 * s, -0.036, 0.016); th.rotation.z = -0.5 * s; hd.add(th);
  }

  /* ----- legs ----- */
  for (const s of [1, -1]) {
    const S = s > 0 ? "left" : "right";
    B[S + "UpperLeg"] = bone(S + "UpperLeg", B.hips, 0.085 * s, -0.02, 0);
    const ul = B[S + "UpperLeg"];
    ul.add(part(tubeY([
      { y: 0.01, rx: 0.058, rz: 0.056 }, { y: -0.20, rx: 0.055, rz: 0.053 },
      { y: -0.37, rx: 0.048, rz: 0.047 },
    ]), M.skin));
    const kn = part(ellipsoid(0.048, 0.048, 0.047), M.skin, 0.006);
    kn.position.y = -0.37; ul.add(kn);

    B[S + "LowerLeg"] = bone(S + "LowerLeg", ul, 0, -0.37, 0);
    const ll = B[S + "LowerLeg"];
    ll.add(part(tubeY([
      { y: 0.01, rx: 0.047, rz: 0.046 }, { y: -0.17, rx: 0.043, rz: 0.042 },
      { y: -0.36, rx: 0.033, rz: 0.032 },
    ]), M.skin));
    ll.add(part(tubeY([                                   // knee-high sock
      { y: -0.06, rx: 0.0475, rz: 0.0465 }, { y: -0.25, rx: 0.042, rz: 0.041 },
      { y: -0.365, rx: 0.0355, rz: 0.0345 },
    ]), M.white, 0.006));
    const sd = part(new THREE.CircleGeometry(0.0472, 20), M.white, 0);
    sd.rotation.x = -PI / 2; sd.position.y = -0.061; ll.add(sd);

    B[S + "Foot"] = bone(S + "Foot", ll, 0, -0.36, 0);
    const ff = new THREE.Group();
    ff.rotation.y = 0.14 * s; B[S + "Foot"].add(ff);
    const ank = part(ellipsoid(0.033, 0.033, 0.032), M.skin, 0.005); ff.add(ank);
    const shoe = part(ellipsoid(0.042, 0.034, 0.078), M.shoe, 0.006);
    shoe.position.set(0, -0.050, 0.020); ff.add(shoe);
    const sole = part(ellipsoid(0.044, 0.014, 0.080), M.sole, 0.005);
    sole.position.set(0, -0.086, 0.020); ff.add(sole);
  }

  /* ----- anchor world-space meshes to bones ----- */
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  for (const [o, b, x, y, z] of pend) {
    b.add(o);
    o.position.set(x, y, z).sub(b.getWorldPosition(v));
  }

  /* ----- face driver ----- */
  let lastB = -1, lastS = -1, biased = false;
  root.userData.face = ({ blink, smile }) => {
    if (!biased && root.parent) {          // soften self-shadow acne of the hull outlines
      biased = true;
      const light = root.parent.parent && root.parent.parent.children.find(c => c.isDirectionalLight);
      if (light) { light.shadow.bias = -0.0012; light.shadow.normalBias = 0.025; }
    }
    const b = Math.round(blink * 24) / 24, s = Math.round(smile * 24) / 24;
    if (b === lastB && s === lastS) return;
    lastB = b; lastS = s;
    drawFace(b, s);
    faceTex.needsUpdate = true;
  };
  root.userData.face({ blink: 0, smile: 0 });

  return root;
}