import * as THREE from "three";

// Schoolgirl in a cream blazer with a sailor collar, antenna ahoge, short brown hair.
// Body, arms, legs and skirt are skinned to one skeleton; head, hair, hands and shoes ride their bones rigidly.
export function buildCharacter() {
  const root = new THREE.Group();
  root.name = "character";

  const clamp01 = x => Math.min(1, Math.max(0, x));
  const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const deg = d => d * Math.PI / 180;

  // ---------- materials
  const grad = new THREE.DataTexture(new Uint8Array([120, 205, 255]), 3, 1, THREE.RedFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter;
  grad.needsUpdate = true;
  const toon = (color, o = {}) => {
    const m = new THREE.MeshToonMaterial({ color, gradientMap: grad, ...o });
    m.shadowSide = THREE.BackSide; // thin shells must not shadow their own lit side
    return m;
  };
  const olCache = {};
  const outlineMat = (w, color) => {
    const key = w + "_" + color;
    if (olCache[key]) return olCache[key];
    const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace("#include <begin_vertex>",
        `#include <begin_vertex>\ntransformed += normalize(normal) * ${w.toFixed(5)};`);
    };
    m.customProgramCacheKey = () => "outline" + key;
    return (olCache[key] = m);
  };
  // the stage turns on castShadow for every mesh; outline shells and the face decal must never cast
  const noShadow = o => Object.defineProperty(o, "castShadow", { get: () => false, set: () => {} });

  const OL = 0x2b1d1c, OL_HAIR = 0x3a1a10, OL_SKIN = 0x7a4436;
  const SKIN = 0xffe4d2, HAIR = 0x9a5034, HAIR2 = 0x8a4630, NAVY = 0x323d78, SHOE = 0x6e3421;
  const skinGrad = new THREE.DataTexture(new Uint8Array([200, 255]), 2, 1, THREE.RedFormat);
  skinGrad.minFilter = skinGrad.magFilter = THREE.NearestFilter;
  skinGrad.needsUpdate = true;
  const skinMat = toon(SKIN, { gradientMap: skinGrad, emissive: 0x281008 });
  const noReceive = o => Object.defineProperty(o, "receiveShadow", { get: () => false, set: () => {} });
  const hairMat = toon(HAIR, { side: THREE.DoubleSide });
  const hairMat2 = toon(HAIR2);

  // ---------- skeleton
  const BW = {}, bones = {}, boneList = [];
  function mkBone(name, parent, x, y, z) {
    const b = new THREE.Bone();
    b.name = name;
    BW[name] = new THREE.Vector3(x, y, z);
    b.position.set(x, y, z);
    if (parent) { b.position.sub(BW[parent]); bones[parent].add(b); } else root.add(b);
    bones[name] = b;
    boneList.push(b);
  }
  const ARM_A = 0.26, UA = 0.2, LA = 0.19; // arms hang splayed ~15deg so the sleeves clear the blazer hem
  mkBone("hips", null, 0, 0.88, 0);
  mkBone("spine", "hips", 0, 0.98, 0);
  mkBone("chest", "spine", 0, 1.10, 0);
  mkBone("neck", "chest", 0, 1.255, -0.005);
  mkBone("head", "neck", 0, 1.335, -0.005);
  const SIDES = [[1, "left"], [-1, "right"]];
  for (const [s, side] of SIDES) {
    mkBone(side + "Shoulder", "chest", s * 0.045, 1.225, 0);
    const jx = s * 0.128, jy = 1.205;
    mkBone(side + "UpperArm", side + "Shoulder", jx, jy, 0);
    const ex = jx + s * UA * Math.sin(ARM_A), ey = jy - UA * Math.cos(ARM_A);
    mkBone(side + "LowerArm", side + "UpperArm", ex, ey, 0);
    mkBone(side + "Hand", side + "LowerArm", ex + s * LA * Math.sin(ARM_A), ey - LA * Math.cos(ARM_A), 0);
  }
  for (const [s, side] of SIDES) {
    mkBone(side + "UpperLeg", "hips", s * 0.072, 0.80, 0);
    mkBone(side + "LowerLeg", side + "UpperLeg", s * 0.072, 0.46, 0.004);
    mkBone(side + "Foot", side + "LowerLeg", s * 0.072, 0.075, -0.008);
  }
  const BI = {};
  boneList.forEach((b, i) => (BI[b.name] = i));
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);
  const ident = new THREE.Matrix4();

  // ---------- geometry helpers
  // ring-based surface: ringFn(i, th) -> [x,y,z]; rings go top->bottom (or root->tip) so normals face out
  function loft(n, m, ringFn, { th0 = -Math.PI, th1 = Math.PI } = {}) {
    const closed = th1 - th0 > 2 * Math.PI - 1e-6;
    const pos = [], uv = [], idx = [], acc = [0];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= m; j++) pos.push(...ringFn(i, th0 + (th1 - th0) * j / m));
      if (i > 0) {
        let d = 0;
        for (let j = 0; j < m; j++) {
          const a = ((i - 1) * (m + 1) + j) * 3, b = (i * (m + 1) + j) * 3;
          d += Math.hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]);
        }
        acc.push(acc[i - 1] + d / m + 1e-7);
      }
    }
    const tot = acc[n - 1];
    for (let i = 0; i < n; i++) for (let j = 0; j <= m; j++) uv.push(j / m, 1 - acc[i] / tot);
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m; j++) {
      const a = i * (m + 1) + j, b = a + 1, c = a + m + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (closed) { // weld the seam's normals
      const N = g.attributes.normal, v = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        const a = i * (m + 1), b = a + m;
        v.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize();
        N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z);
      }
    }
    g.userData.L = { n, ringFn, acc, th0, th1 };
    return g;
  }
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  function smoothRows(R, sub = 3) {
    const out = [], n = R.length;
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sub; k++) {
      const p0 = R[Math.max(0, i - 1)], p1 = R[i], p2 = R[i + 1], p3 = R[Math.min(n - 1, i + 2)];
      out.push(p1.map((_, c) => cr(p0[c], p1[c], p2[c], p3[c], k / sub)));
    }
    out.push(R[n - 1].slice());
    return out;
  }
  // paint a loft's texture per pixel from the 3D rest position: fn([x,y,z], th) -> [r,g,b(,a)]
  function paint(g, W, H, fn) {
    const { n, ringFn, acc, th0, th1 } = g.userData.L, tot = acc[n - 1];
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d"), img = ctx.createImageData(W, H), D = img.data;
    let i = 0;
    for (let py = 0; py < H; py++) {
      const s = (py + 0.5) / H * tot;
      while (i < n - 2 && acc[i + 1] < s) i++;
      const f = clamp01((s - acc[i]) / (acc[i + 1] - acc[i]));
      for (let px = 0; px < W; px++) {
        const th = th0 + (px + 0.5) / W * (th1 - th0);
        const a = ringFn(i, th), b = ringFn(i + 1, th);
        const c = fn([lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)], th);
        const o = (py * W + px) * 4;
        D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = c.length > 3 ? c[3] : 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  function skin(g, mat, wfn, olw, olc = OL) {
    const P = g.attributes.position, n = P.count;
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const ws = wfn(P.getX(i), P.getY(i), P.getZ(i)).filter(e => e[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = ws.reduce((t, e) => t + e[1], 0);
      ws.forEach((e, k) => { si[i * 4 + k] = BI[e[0]]; sw[i * 4 + k] = e[1] / sum; });
    }
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
    const mesh = new THREE.SkinnedMesh(g, mat);
    root.add(mesh);
    mesh.bind(skeleton, ident);
    if (olw) {
      const o = new THREE.SkinnedMesh(g, outlineMat(olw, olc));
      root.add(o); o.bind(skeleton, ident); noShadow(o);
    }
    return mesh;
  }
  // g is in rest-pose world coordinates
  function rigid(boneName, g, mat, olw, olc = OL) {
    const w = BW[boneName];
    g.translate(-w.x, -w.y, -w.z);
    const m = new THREE.Mesh(g, mat);
    bones[boneName].add(m);
    if (olw) { const o = new THREE.Mesh(g, outlineMat(olw, olc)); bones[boneName].add(o); noShadow(o); }
    return m;
  }

  // ---------- torso (blazer + sailor collar + turtleneck), skinned hips/spine/chest
  const TR = smoothRows([
    // y, rx, rz front, rz back
    [1.305, 0.043, 0.045, 0.043],
    [1.272, 0.046, 0.049, 0.046],
    [1.252, 0.058, 0.060, 0.056],
    [1.240, 0.098, 0.070, 0.068],
    [1.222, 0.124, 0.080, 0.074],
    [1.192, 0.132, 0.088, 0.077],
    [1.150, 0.128, 0.099, 0.076],
    [1.110, 0.121, 0.099, 0.074],
    [1.070, 0.111, 0.086, 0.070],
    [1.020, 0.104, 0.078, 0.068],
    [0.970, 0.106, 0.077, 0.071],
    [0.920, 0.119, 0.086, 0.081],
    [0.860, 0.135, 0.097, 0.092],
    [0.812, 0.146, 0.106, 0.101],
    [0.796, 0.148, 0.108, 0.103],
  ], 3);
  const torsoGeo = loft(TR.length, 96, (i, th) => {
    const [y, rx, rf, rb] = TR[i], c = Math.cos(th);
    return [rx * Math.sin(th), y, c * (c > 0 ? rf : rb)];
  });
  const C_BLZ = [243, 228, 172], C_NAVY = [54, 64, 122], C_NAVY2 = [44, 52, 104], C_WHITE = [252, 252, 250],
    C_RED = [196, 52, 76], C_LINE = [96, 74, 62], C_GOLD = [214, 172, 64], C_BLUE = [36, 58, 150];
  const shield = (dx, dy, k) => Math.abs(dx) < 0.018 - k && dy < 0.021 - k && dy > -0.027 + k * 1.6 &&
    (dy > -0.011 || Math.abs(dx) < (0.018 - k) * (dy + 0.027 - k * 1.6) / 0.016);
  const torsoTex = paint(torsoGeo, 1024, 1024, ([x, y, z], th) => {
    const front = Math.cos(th) > 0, ax = Math.abs(x);
    if (y > 1.254) { // turtleneck with a couple of soft folds
      const fold = Math.abs(((y - 1.254) * 160 + Math.sin(th * 3) * 0.4) % 1 - 0.5);
      return fold < 0.06 ? C_NAVY2 : C_NAVY;
    }
    const vx = 0.054 * (y - 1.176) / (1.254 - 1.176);
    if (front && y > 1.176 && ax < vx) return ax > vx - 0.0018 ? C_LINE : C_NAVY;
    let d;
    if (front) d = y - (1.176 + 0.064 * Math.pow(Math.min(1, ax / 0.15), 0.9));
    else d = ax < 0.112 && z < -0.03 ? Math.min(y - 1.035, 0.112 - ax) : y - 1.236;
    if (d >= 0) {
      if (d < 0.0016) return C_LINE;
      if (d < 0.0042) return C_WHITE;
      if (d < 0.0098) return C_RED;
      if (d < 0.0125) return C_WHITE;
      if (d < 0.0180) return C_RED;
      return C_WHITE;
    }
    if (d > -0.0014) return C_LINE; // collar edge shadow line on the blazer
    if (front) {
      for (const by of [1.143, 1.069, 0.986, 0.903]) {
        const r = Math.hypot(x + 0.004, y - by);
        if (r < 0.0068) return [250, 250, 246];
        if (r < 0.0085) return [150, 138, 124];
      }
      if (Math.abs(x - 0.008) < 0.0011 && y < 1.17) return C_LINE;
      const dx = x - 0.066, dy = y - 1.118;
      if (shield(dx, dy, 0)) {
        if (!shield(dx, dy, 0.0012)) return [120, 90, 30];
        if (!shield(dx, dy, 0.0034)) return C_GOLD;
        if (dy < -0.012 && dy > -0.018 && Math.abs(dx) < 0.012) return C_RED;
        if ((Math.abs(dx + 0.002) < 0.0022 && Math.abs(dy - 0.001) < 0.011) ||
            (Math.abs(dy - 0.006) < 0.0016 && Math.abs(dx) < 0.009) ||
            (Math.abs(dy + 0.004) < 0.0014 && dx > -0.002 && dx < 0.009)) return C_WHITE;
        return C_BLUE;
      }
      for (const cx of [-0.09, 0.09]) {
        const px = Math.abs(x - cx), py = y - 0.9;
        if (px < 0.03 && py > -0.008 && py < 0.008 && (px > 0.0285 || Math.abs(py) > 0.0065)) return C_LINE;
      }
    }
    if (!front && ax < 0.0012 && y < 1.03) return C_LINE; // back seam
    return C_BLZ;
  });
  const torsoW = (x, y) => {
    const wh = 1 - ss(0.915, 0.99, y), wc = ss(1.05, 1.125, y);
    return [["hips", wh], ["spine", Math.max(0, 1 - wh - wc)], ["chest", wc]];
  };
  skin(torsoGeo, toon(0xffffff, { map: torsoTex, side: THREE.DoubleSide }), torsoW, 0.0035);

  // ---------- skirt (knife pleats) + shorts, skinned to hips with a little thigh pull at the front
  const SK = smoothRows([
    [0.885, 0.112, 0.083, 0.085],
    [0.840, 0.127, 0.095, 0.094],
    [0.796, 0.139, 0.105, 0.102],
    [0.720, 0.170, 0.140, 0.128],
    [0.655, 0.198, 0.168, 0.155],
  ], 3);
  const PLEATS = 32;
  const skirtGeo = loft(SK.length, PLEATS * 8, (i, th) => {
    const [y, rx, rf, rb] = SK[i], c = Math.cos(th);
    const u = ((th + Math.PI) * PLEATS / (2 * Math.PI)) % 1;
    const saw = u < 0.82 ? u / 0.82 : (1 - u) / 0.18;
    const k = 1 + 0.07 * ss(0.84, 0.70, y) * (saw - 0.5);
    return [rx * Math.sin(th) * k, y, c * (c > 0 ? rf : rb) * k];
  });
  skin(skirtGeo, toon(NAVY, { side: THREE.DoubleSide }), (x, y, z) => {
    const w = 0.45 * ss(0.81, 0.66, y) * ss(0.0, 0.09, z);
    return [["hips", 1 - w], ["leftUpperLeg", w * ss(-0.02, 0.06, x)], ["rightUpperLeg", w * ss(0.02, -0.06, x)]];
  }, 0.003);
  {
    const g = new THREE.SphereGeometry(1, 24, 16);
    g.scale(0.118, 0.07, 0.086).translate(0, 0.815, 0);
    rigid("hips", g, toon(0x262c55));
  }

  // ---------- arms (sleeves skinned; hands rigid)
  const C_SKIN = [255, 228, 210];
  for (const [s, side] of SIDES) {
    const J = BW[side + "UpperArm"], E = BW[side + "LowerArm"], Wr = BW[side + "Hand"];
    const center = y => {
      if (y >= E.y) { const t = clamp01((J.y - y) / (J.y - E.y)); return [lerp(J.x, E.x, t), lerp(J.z, E.z, t)]; }
      const t = (E.y - y) / (E.y - Wr.y); return [lerp(E.x, Wr.x, t), lerp(E.z, Wr.z, t)];
    };
    const R0 = 0.043, rows = [];
    for (const a of [0.12, 0.4, 0.7, 1.0, 1.3]) rows.push([J.y + 0.55 * R0 * Math.cos(a), R0 * Math.sin(a)]); // flattened shoulder cap
    rows.push(...smoothRows([
      [J.y, R0], [J.y - 0.06, 0.041], [E.y + 0.035, 0.038], [E.y, 0.037], [E.y - 0.04, 0.039],
      [Wr.y + 0.075, 0.043], [Wr.y + 0.045, 0.047], [Wr.y + 0.012, 0.050], [Wr.y - 0.008, 0.051],
    ], 3));
    rows.push([Wr.y - 0.009, 0.046], [Wr.y - 0.004, 0.041], [Wr.y + 0.03, 0.036]); // turned-in cuff lip
    const g = loft(rows.length, 40, (i, th) => {
      const [y, r] = rows[i], [cx, cz] = center(y);
      return [cx + r * Math.sin(th), y, cz + r * Math.cos(th)];
    });
    const endY = Wr.y - 0.008;
    const tex = paint(g, 256, 512, ([, y]) => {
      const d = y - endY;
      if (d < 0.006) return C_RED;
      if (d < 0.009) return C_WHITE;
      if (d < 0.015) return C_RED;
      if (d < 0.05) return C_WHITE;
      if (d < 0.0515) return C_LINE;
      return C_BLZ;
    });
    skin(g, toon(0xffffff, { map: tex }), (x, y) => {
      const l = ss(E.y + 0.03, E.y - 0.03, y);
      return [[side + "UpperArm", 1 - l], [side + "LowerArm", l]];
    }, 0.0032);

    // hand: built pointing down from the wrist, palm facing in, then tilted along the forearm
    const hand = new THREE.Group();
    hand.rotation.order = "ZYX";
    hand.rotation.set(0, s * 0.45, s * ARM_A);
    bones[side + "Hand"].add(hand);
    const part = (geo, olw = 0.0015) => {
      hand.add(new THREE.Mesh(geo, skinMat));
      const o = new THREE.Mesh(geo, outlineMat(olw, OL_SKIN)); noShadow(o); hand.add(o);
    };
    part(new THREE.CylinderGeometry(0.018, 0.017, 0.05, 16).translate(0, 0.012, 0), 0);
    part(new THREE.SphereGeometry(1, 20, 14).scale(0.0125, 0.036, 0.026).translate(0, -0.034, 0));
    [0.038, 0.044, 0.042, 0.034].forEach((len, k) => {
      const f = new THREE.CapsuleGeometry(0.0056, len - 0.011, 4, 8);
      f.translate(0, -len / 2, 0).rotateZ(-s * 0.18).translate(-s * 0.001, -0.06, -0.018 + k * 0.012);
      part(f, 0.0012);
    });
    const th = new THREE.CapsuleGeometry(0.0062, 0.022, 4, 8);
    th.translate(0, -0.016, 0).rotateX(-0.55).rotateZ(-s * 0.25).translate(-s * 0.006, -0.022, 0.022);
    part(th, 0.0012);
  }

  // ---------- legs (skin + knee socks), skinned thigh/shin/foot
  const SOCK = 0.372;
  for (const [s, side] of SIDES) {
    const lx = s * 0.072;
    const rows = smoothRows([
      [0.865, 0.018, 0], [0.848, 0.046, 0], [0.826, 0.060, 0], [0.80, 0.064, 0], [0.72, 0.059, 0.002],
      [0.62, 0.052, 0.003], [0.53, 0.043, 0.002], [0.47, 0.039, 0.004], [0.42, 0.039, 0.0], [0.385, 0.041, -0.004],
      [SOCK + 0.002, 0.0425, -0.005], [SOCK - 0.004, 0.0445, -0.006], [0.33, 0.0445, -0.007], [0.27, 0.041, -0.006],
      [0.20, 0.033, -0.003], [0.14, 0.0275, 0], [0.09, 0.025, 0], [0.05, 0.026, 0.004], [0.025, 0.019, 0.006], [0.012, 0.004, 0.006],
    ], 3);
    const g = loft(rows.length, 36, (i, th) => {
      const [y, r, zc] = rows[i];
      return [lx + r * Math.sin(th), y, zc + r * Math.cos(th)];
    });
    const tex = paint(g, 128, 512, ([, y]) => y > SOCK ? C_SKIN : y > SOCK - 0.003 ? [226, 226, 232] : [250, 250, 252]);
    skin(g, toon(0xffffff, { map: tex }), (x, y) => {
      const l = ss(0.50, 0.42, y), f = ss(0.11, 0.07, y);
      return [[side + "UpperLeg", 1 - l], [side + "LowerLeg", l - f], [side + "Foot", f]];
    }, 0.003, 0x4a3434);

    // loafer: sole, upper, strap
    const FT = smoothRows([
      [-0.056, 0.001, 0.03], [-0.054, 0.012, 0.046], [-0.049, 0.023, 0.056], [-0.04, 0.03, 0.061], [-0.02, 0.033, 0.062], [0.01, 0.036, 0.057],
      [0.04, 0.037, 0.05], [0.07, 0.036, 0.04], [0.095, 0.032, 0.031], [0.11, 0.022, 0.023], [0.118, 0.009, 0.014], [0.121, 0.001, 0.006],
    ], 2);
    const shoePart = (dw, hFn, yb, z0, z1, mat, olw) => {
      const rows2 = FT.filter(r => r[0] >= z0 && r[0] <= z1);
      return rigid(side + "Foot", loft(rows2.length, 32, (i, th) => {
        const [z, w, h] = rows2[i], c = Math.cos(th);
        return [lx + (w + dw) * Math.sin(th), yb + hFn(h) * Math.pow(Math.max(0, c), 0.7), z];
      }), mat, olw);
    };
    shoePart(0.003, () => 0.012, 0.0, -1, 1, toon(0x3a2018), 0.002);
    shoePart(0, h => h, 0.008, -1, 1, toon(SHOE), 0.0025);
    shoePart(0.0022, h => h + 0.0025, 0.008, 0.025, 0.055, toon(0x56261a), 0.0015);
  }

  // ---------- neck
  noReceive(rigid("neck", new THREE.CylinderGeometry(0.028, 0.031, 0.13, 20).translate(0, 1.31, -0.004), skinMat));

  // ---------- head (local frame: skull centre at HC)
  const HC = new THREE.Vector3(0, 1.462, 0.008);
  const toHead = g => g.translate(HC.x, HC.y, HC.z);
  const HR = smoothRows([
    // y, rx, rz front, rz back, front pinch
    [0.106, 0.004, 0.004, 0.004, 0],
    [0.100, 0.036, 0.036, 0.040, 0],
    [0.085, 0.064, 0.062, 0.070, 0],
    [0.060, 0.084, 0.080, 0.090, 0],
    [0.030, 0.095, 0.090, 0.100, 0],
    [0.000, 0.098, 0.093, 0.100, 0],
    [-0.025, 0.097, 0.094, 0.097, 0.03],
    [-0.050, 0.092, 0.092, 0.090, 0.08],
    [-0.075, 0.082, 0.088, 0.080, 0.15],
    [-0.100, 0.065, 0.083, 0.066, 0.25],
    [-0.118, 0.045, 0.075, 0.050, 0.35],
    [-0.131, 0.026, 0.066, 0.032, 0.45],
    [-0.138, 0.010, 0.058, 0.016, 0.5],
    [-0.141, 0.002, 0.050, 0.003, 0.5],
  ], 3);
  const headGeo = loft(HR.length, 64, (i, th) => {
    const [y, rx, rf, rb, pinch] = HR[i], c = Math.cos(th);
    return [rx * Math.sin(th) * (1 - pinch * Math.max(0, c) ** 2), y, c * (c > 0 ? rf : rb)];
  });
  // face decal: the front of the head, lifted a hair, planar-mapped onto a canvas we redraw for blink/smile
  const FX0 = -0.1, FY0 = -0.14, FS = 0.2, FP = 512;
  const decalGeo = (() => {
    const P = headGeo.attributes.position, N = headGeo.attributes.normal, n = P.count;
    const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = P.getX(i) + N.getX(i) * 0.0007;
      pos[i * 3 + 1] = P.getY(i) + N.getY(i) * 0.0007;
      pos[i * 3 + 2] = P.getZ(i) + N.getZ(i) * 0.0007;
      uv[i * 2] = (P.getX(i) - FX0) / FS;
      uv[i * 2 + 1] = (P.getY(i) - FY0) / FS;
    }
    const src = headGeo.index.array, idx = [];
    for (let t = 0; t < src.length; t += 3) {
      if ([0, 1, 2].every(k => P.getZ(src[t + k]) > 0.02 && P.getY(src[t + k]) < 0.07)) idx.push(src[t], src[t + 1], src[t + 2]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  })();
  noReceive(rigid("head", toHead(headGeo), skinMat, 0.003, OL_SKIN)); // hair shadows muddy the face

  const faceCanvas = document.createElement("canvas");
  faceCanvas.width = faceCanvas.height = FP;
  const fctx = faceCanvas.getContext("2d");
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  faceTex.anisotropy = 4;
  const fx = x => (x - FX0) / FS * FP, fy = y => (FY0 + FS - y) / FS * FP, K = FP / FS;

  function drawEye(cx, cy, mir, blink, smile) {
    const c = fctx, W = 0.054 * K, H = 0.062 * K, hw = W / 2;
    c.save();
    c.translate(cx, cy);
    c.scale(mir, 1); // +x local = outer corner
    const U = x => { const t = x / hw; return -H * 0.47 + H * 0.2 * t * t + H * 0.06 * t; };
    const L = x => { const t = Math.min(1, Math.abs(x / hw)); return H * 0.46 * Math.sqrt(1 - t * t) - H * 0.02; };
    const Ub = x => U(x) + (L(x) - U(x)) * blink * 0.97;
    const Ls = x => L(x) - (L(x) - U(x)) * 0.16 * smile * (1 - blink);
    const xs = []; for (let k = 0; k <= 24; k++) xs.push(-hw + W * k / 24);
    if (blink < 0.92) {
      c.beginPath();
      xs.forEach((x, k) => (k ? c.lineTo(x, Ub(x)) : c.moveTo(x, Ub(x))));
      for (let k = xs.length - 1; k >= 0; k--) c.lineTo(xs[k], Ls(xs[k]));
      c.closePath();
      c.fillStyle = "#fdfbfb";
      c.fill();
      c.save();
      c.clip();
      const iy = H * 0.07, irx = W * 0.36, iry = H * 0.43;
      const g = c.createLinearGradient(0, iy - iry, 0, iy + iry);
      g.addColorStop(0, "#3c1808"); g.addColorStop(0.4, "#7e3a12"); g.addColorStop(0.75, "#d27a2a"); g.addColorStop(1, "#f4b860");
      c.fillStyle = g;
      c.beginPath(); c.ellipse(0, iy, irx, iry, 0, 0, Math.PI * 2); c.fill();
      c.lineWidth = 3; c.strokeStyle = "#3a1406"; c.stroke();
      c.fillStyle = "rgba(40,12,4,0.9)";
      c.beginPath(); c.ellipse(0, iy - H * 0.02, W * 0.15, H * 0.2, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(255,210,140,0.55)"; // lower iris glow
      c.beginPath(); c.ellipse(0, iy + iry * 0.62, irx * 0.6, iry * 0.22, 0, 0, Math.PI * 2); c.fill();
      const sh = c.createLinearGradient(0, -H * 0.5, 0, -H * 0.05); // lid shadow
      sh.addColorStop(0, "rgba(70,30,20,0.55)"); sh.addColorStop(1, "rgba(70,30,20,0)");
      c.fillStyle = sh; c.fillRect(-hw, -H * 0.6, W, H * 0.6);
      c.fillStyle = "#ffffff";
      c.beginPath(); c.ellipse(-W * 0.13, -H * 0.1, W * 0.11, H * 0.085, -0.3, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(W * 0.14, H * 0.2, W * 0.045, W * 0.045, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(W * 0.02, -H * 0.02, W * 0.035, W * 0.03, 0, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    // upper lash line (becomes the closed-eye line)
    c.lineCap = "round"; c.lineJoin = "round";
    c.strokeStyle = "#2a1008";
    c.lineWidth = 8;
    c.beginPath();
    xs.forEach((x, k) => (k ? c.lineTo(x, Ub(x)) : c.moveTo(x - 2, Ub(x))));
    c.lineTo(hw + 0.006 * K, Ub(hw) + 0.007 * K * (1 - blink * 0.6));
    c.stroke();
    if (blink < 0.5) { // crease
      c.lineWidth = 2; c.strokeStyle = "rgba(120,60,40,0.55)";
      c.beginPath();
      for (let k = 6; k <= 22; k++) { const x = xs[k], y = U(x) - 0.004 * K; k === 6 ? c.moveTo(x, y) : c.lineTo(x, y); }
      c.stroke();
    }
    c.lineWidth = 2.5; c.strokeStyle = "#7a3422";
    c.beginPath();
    for (let k = 14; k <= 24; k++) { const x = xs[k]; k === 14 ? c.moveTo(x, Ls(x)) : c.lineTo(x, Ls(x)); }
    c.stroke();
    c.restore();
  }
  function drawFace(blink, smile) {
    const c = fctx;
    c.clearRect(0, 0, FP, FP);
    // blush
    for (const m of [-1, 1]) {
      const bx = fx(m * 0.05), by = fy(-0.066);
      const g = c.createRadialGradient(bx, by, 0, bx, by, 0.02 * K);
      g.addColorStop(0, `rgba(255,120,120,${0.32 + 0.25 * smile})`); g.addColorStop(1, "rgba(255,120,120,0)");
      c.fillStyle = g;
      c.save(); c.translate(bx, by); c.scale(1, 0.45); c.translate(-bx, -by);
      c.beginPath(); c.arc(bx, by, 0.02 * K, 0, Math.PI * 2); c.fill(); c.restore();
      c.strokeStyle = `rgba(225,100,100,${0.35 + 0.3 * smile})`; c.lineWidth = 1.6;
      for (let k = -1; k <= 1; k++) {
        c.beginPath(); c.moveTo(bx + k * 9 - 3, by + 4); c.lineTo(bx + k * 9 + 3, by - 4); c.stroke();
      }
    }
    // brows (mostly under the bangs)
    c.strokeStyle = "#7a3a24"; c.lineWidth = 3.5; c.lineCap = "round";
    for (const m of [-1, 1]) {
      c.beginPath();
      c.moveTo(fx(m * 0.018), fy(0.026 + 0.003 * smile));
      c.quadraticCurveTo(fx(m * 0.045), fy(0.034 + 0.004 * smile), fx(m * 0.068), fy(0.024 + 0.003 * smile));
      c.stroke();
    }
    drawEye(fx(-0.041), fy(-0.022), -1, blink, smile);
    drawEye(fx(0.041), fy(-0.022), 1, blink, smile);
    // nose
    c.strokeStyle = "rgba(190,110,90,0.9)"; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(fx(0.002), fy(-0.058)); c.lineTo(fx(-0.0015), fy(-0.064)); c.stroke();
    // mouth
    const mx = fx(0), my = fy(-0.099), w = (0.0065 + 0.009 * smile) * K;
    c.lineCap = "round";
    if (smile < 0.15) {
      c.strokeStyle = "#a0524a"; c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(mx - w, my); c.quadraticCurveTo(mx, my + 1 + 4 * smile, mx + w, my); c.stroke();
    } else {
      const open = 0.007 * K * smile, top = my - 0.0015 * K * smile;
      c.beginPath();
      c.moveTo(mx - w, top);
      c.quadraticCurveTo(mx, top + 0.002 * K * smile, mx + w, top);
      c.quadraticCurveTo(mx + w * 0.6, top + open * 1.6, mx, top + open * 1.7);
      c.quadraticCurveTo(mx - w * 0.6, top + open * 1.6, mx - w, top);
      c.closePath();
      c.fillStyle = "#9c3434"; c.fill();
      c.save(); c.clip();
      c.fillStyle = "#e7787a";
      c.beginPath(); c.ellipse(mx, top + open * 1.6, w * 0.55, open * 0.7, 0, 0, Math.PI * 2); c.fill();
      c.restore();
      c.strokeStyle = "#6a2420"; c.lineWidth = 2; c.stroke();
    }
    faceTex.needsUpdate = true;
  }
  drawFace(0, 0);
  {
    const m = new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    noShadow(rigid("head", toHead(decalGeo), m));
  }
  let lastB = -1, lastS = -1;
  root.userData.face = ({ blink = 0, smile = 0 }) => {
    const b = Math.round(clamp01(blink) * 40) / 40, s = Math.round(clamp01(smile) * 40) / 40;
    if (b === lastB && s === lastS) return;
    lastB = b; lastS = s;
    drawFace(b, s);
  };

  // ---------- hair (head-local, rigid on the head bone)
  const sph = (r, th, ph) => [r * Math.sin(th) * Math.sin(ph), r * Math.cos(th), r * Math.sin(th) * Math.cos(ph)];
  const cyl = (r, y, ph) => [r * Math.sin(ph), y, r * Math.cos(ph)];
  const hairPart = (g, mat = hairMat, olw = 0.0022) => rigid("head", toHead(g), mat, olw, OL_HAIR);
  // helmet: full crown cap plus a back/side band open at the face
  const CAP = smoothRows([
    [0.131, 0.004, 0.004, 0.004], [0.126, 0.045, 0.045, 0.05], [0.112, 0.083, 0.083, 0.09], [0.092, 0.104, 0.103, 0.112],
    [0.066, 0.117, 0.115, 0.123], [0.040, 0.122, 0.118, 0.128],
  ], 3);
  const BAND = smoothRows([
    [0.060, 0.118, 0.116, 0.125], [0.0, 0.126, 0.12, 0.13], [-0.04, 0.125, 0.116, 0.127], [-0.08, 0.12, 0.11, 0.122], [-0.118, 0.116, 0.1, 0.118],
  ], 3);
  const ellRing = R => (i, th) => { const [y, rx, rf, rb] = R[i], c = Math.cos(th); return [rx * Math.sin(th), y, c * (c > 0 ? rf : rb)]; };
  hairPart(loft(CAP.length, 64, ellRing(CAP)));
  hairPart(loft(BAND.length, 56, ellRing(BAND), { th0: 0.95, th1: 2 * Math.PI - 0.95 }));

  function strand(pts, w0, t0, { n = 16, m = 8, rootW = 0.6, tipPow = 1.5, ref = null } = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
    const F = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), p = curve.getPoint(t), T = curve.getTangent(t);
      const out = ref ? ref.clone() : p.clone().normalize();
      const N = out.sub(T.clone().multiplyScalar(out.dot(T))).normalize();
      const X = new THREE.Vector3().crossVectors(N, T).normalize();
      const tp = t < 0.12 ? lerp(rootW, 1, t / 0.12) : 1 - Math.pow((t - 0.12) / 0.88, tipPow);
      F.push({ p, N, X, w: w0 * tp, k: i === n - 1 ? 0 : t0 * Math.max(tp, 0.3) });
    }
    return loft(n, m, (i, th) => {
      const { p, N, X, w, k } = F[i], a = Math.sin(th) * w, b = Math.cos(th) * k;
      return [p.x + X.x * a + N.x * b, p.y + X.y * a + N.y * b, p.z + X.z * a + N.z * b];
    });
  }
  // bangs: [azimuth deg, tip height, width]
  [[-47, -0.03, 0.03], [-35, 0.012, 0.034], [-23, 0.022, 0.034], [-12, 0.006, 0.032], [-2, -0.014, 0.028],
   [8, 0.016, 0.032], [19, 0.002, 0.034], [30, 0.02, 0.034], [41, -0.004, 0.032], [51, -0.032, 0.03]].forEach(([a, ty, w], k) => {
    const ph = deg(a), tth = Math.acos(ty / 0.108);
    hairPart(strand([sph(0.118, 0.25, ph * 0.5), sph(0.127, 0.7, ph * 0.9), sph(0.122, 1.1, ph),
      sph(0.115, (1.1 + tth) / 2, ph * 1.02), sph(0.108, tth, ph * 1.04)], w, 0.008), k % 2 ? hairMat2 : hairMat);
  });
  // side locks framing the face, ends flaring out at the jaw: [azimuth, tip y, tip radius, width]
  for (const s of [1, -1]) {
    [[60, -0.105, 0.112, 0.036], [76, -0.142, 0.135, 0.044], [94, -0.138, 0.142, 0.046], [113, -0.128, 0.138, 0.046]].forEach(([a, ty, tr, w], k) => {
      const ph = deg(a) * s, low = k === 0 ? 0.88 : 0.97;
      hairPart(strand([sph(0.118, 0.35, ph * 0.8), sph(0.128, 0.9, ph), sph(0.127, 1.45, ph),
        cyl(0.123, -0.06, ph * low), cyl(tr, ty, ph * low * 0.97)], w, 0.009, { tipPow: 1.3 }), k % 2 ? hairMat : hairMat2);
    });
  }
  // back of the hair
  for (let a = 128; a <= 232; a += 17) {
    const ph = deg(a);
    hairPart(strand([sph(0.12, 0.22, ph), sph(0.131, 0.9, ph), sph(0.131, 1.5, ph), cyl(0.127, -0.075, ph), cyl(0.136, -0.132, ph)],
      0.05, 0.01, { tipPow: 1.3 }), a % 2 ? hairMat : hairMat2);
  }
  // the two antenna strands
  const FWD = new THREE.Vector3(0, 0, 1);
  hairPart(strand([[-0.004, 0.118, -0.006], [-0.018, 0.17, -0.002], [-0.04, 0.226, 0.003], [-0.066, 0.252, 0.007],
    [-0.088, 0.238, 0.01], [-0.104, 0.198, 0.014], [-0.113, 0.155, 0.018], [-0.116, 0.13, 0.02]], 0.0042, 0.003,
  { n: 40, m: 6, rootW: 1.6, tipPow: 6, ref: FWD }), hairMat2, 0.0014);
  hairPart(strand([[0.004, 0.118, -0.006], [0.008, 0.18, -0.002], [0.016, 0.234, 0.003], [0.032, 0.256, 0.007],
    [0.049, 0.237, 0.01], [0.06, 0.192, 0.014], [0.067, 0.152, 0.018], [0.069, 0.13, 0.02]], 0.0042, 0.003,
  { n: 40, m: 6, rootW: 1.6, tipPow: 6, ref: FWD }), hairMat2, 0.0014);
  // little red hair clip on her left side
  {
    const g = new THREE.CapsuleGeometry(0.0055, 0.016, 4, 10);
    g.rotateZ(0.5).translate(...cyl(0.131, -0.03, deg(64)));
    hairPart(g, toon(0xd23048), 0.0012);
  }

  return root;
}
