import * as THREE from "three";

// Nagisa Furukawa (Clannad) in the Hikarizaka winter uniform, built entirely in code.
// Everything is modelled in rest-pose world space and skinned to one skeleton:
// soft parts (jacket, sleeves, legs, skirt) get blended weights, hard parts (head, hair, hands, shoes) one bone.

// ---------------------------------------------------------------- math helpers
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = a => Math.hypot(a[0], a[1], a[2]);
const nrm = a => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const linspace = (a, b, n) => Array.from({ length: n }, (_, i) => lerp(a, b, i / (n - 1)));

// smooth piecewise-cubic curve through keys [[t, value], ...]
function curve(keys) {
  const n = keys.length, ts = keys.map(k => k[0]), vs = keys.map(k => k[1]);
  const m = vs.map((v, i) => i === 0 ? (vs[1] - vs[0]) / (ts[1] - ts[0])
    : i === n - 1 ? (vs[n - 1] - vs[n - 2]) / (ts[n - 1] - ts[n - 2])
      : (vs[i + 1] - vs[i - 1]) / (ts[i + 1] - ts[i - 1]));
  return t => {
    if (t <= ts[0]) return vs[0];
    if (t >= ts[n - 1]) return vs[n - 1];
    let i = 0; while (t > ts[i + 1]) i++;
    const h = ts[i + 1] - ts[i], u = (t - ts[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * vs[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * vs[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}
// Catmull-Rom through 3D points, s in 0..1
function spline3(pts) {
  const n = pts.length;
  return s => {
    const f = clamp(s) * (n - 1), i = Math.min(n - 2, Math.floor(f)), u = f - i;
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    const u2 = u * u, u3 = u2 * u, o = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      o[k] = 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3);
    }
    return o;
  };
}

// ---------------------------------------------------------------- geometry accumulator
class Geo {
  constructor() { this.P = []; this.UV = []; this.SK = []; this.OS = []; this.HARD = []; this.I = []; }
  vert(p, uv, skin, os = 1, hard = false) {
    this.P.push(p[0], p[1], p[2]); this.UV.push(uv[0], uv[1]); this.SK.push(skin); this.OS.push(os); this.HARD.push(hard);
    return this.P.length / 3 - 1;
  }
  tri(a, b, c, flip) { if (flip) this.I.push(a, c, b); else this.I.push(a, b, c); }
  quad(a, b, c, d, flip) { this.tri(a, b, c, flip); this.tri(a, c, d, flip); }
  build() {
    const P = this.P, I = this.I, n = P.length / 3;
    const fn = new Float32Array(n * 3);
    for (let k = 0; k < I.length; k += 3) {
      const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      fn[a] += nx; fn[a + 1] += ny; fn[a + 2] += nz;
      fn[b] += nx; fn[b + 1] += ny; fn[b + 2] += nz;
      fn[c] += nx; fn[c + 1] += ny; fn[c + 2] += nz;
    }
    // weld normals of coincident vertices: closes seams for shading and keeps the outline hull watertight
    const sums = new Map(), keys = new Array(n);
    for (let i = 0; i < n; i++) {
      const k = Math.round(P[i * 3] * 2e4) + "_" + Math.round(P[i * 3 + 1] * 2e4) + "_" + Math.round(P[i * 3 + 2] * 2e4);
      keys[i] = k;
      let s = sums.get(k); if (!s) sums.set(k, s = [0, 0, 0]);
      const l = Math.hypot(fn[i * 3], fn[i * 3 + 1], fn[i * 3 + 2]) || 1;
      s[0] += fn[i * 3] / l; s[1] += fn[i * 3 + 1] / l; s[2] += fn[i * 3 + 2] / l;
    }
    const normal = new Float32Array(n * 3), onormal = new Float32Array(n * 3);
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const w = nrm(sums.get(keys[i])), own = nrm([fn[i * 3], fn[i * 3 + 1], fn[i * 3 + 2]]);
      const sh = this.HARD[i] ? own : w;
      normal.set(sh, i * 3);
      onormal.set(mul(w, this.OS[i]), i * 3);
      const sk = this.SK[i];
      if (typeof sk === "number") { si[i * 4] = sk; sw[i * 4] = 1; }
      else {
        let tot = 0; for (const e of sk) tot += e[1];
        let q = 0;
        for (const e of sk) { if (e[1] <= 1e-4 || q > 3) continue; si[i * 4 + q] = e[0]; sw[i * 4 + q] = e[1] / tot; q++; }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    g.setAttribute("onormal", new THREE.BufferAttribute(onormal, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.UV, 2));
    g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
    g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
    g.setIndex(I);
    g.computeBoundingSphere();
    return g;
  }
}

// A lofted surface: cross-sections are super-ellipses that change along an axis.
// rows: [t, rx, rFront, rBack, cx, cz, exponent]; frame {o, u, d, w} must be right-handed (u x d = w).
function loft(rows, frame = {}) {
  const f = [1, 2, 3, 4, 5, 6].map(c => curve(rows.map(r => [r[0], r[c]])));
  const O = frame.o || [0, 0, 0], D = frame.d || [0, 1, 0], U = frame.u || [1, 0, 0], W = frame.w || [0, 0, 1];
  const S0 = (th, t) => {
    const rx = f[0](t), rf = f[1](t), rb = f[2](t), cx = f[3](t), cz = f[4](t), n = f[5](t);
    const s = Math.sin(th), c = Math.cos(th), b = c >= 0 ? rf : rb;
    const r = Math.pow(Math.pow(Math.abs(s) / rx, n) + Math.pow(Math.abs(c) / b, n), -1 / n);
    const lx = cx + r * s, lz = cz + r * c;
    return [O[0] + D[0] * t + U[0] * lx + W[0] * lz, O[1] + D[1] * t + U[1] * lx + W[1] * lz, O[2] + D[2] * t + U[2] * lx + W[2] * lz];
  };
  const dTh = (th, t) => sub(S0(th + 2e-3, t), S0(th - 2e-3, t)).map(v => v / 4e-3);
  const dT = (th, t) => sub(S0(th, t + 1e-3), S0(th, t - 1e-3)).map(v => v / 2e-3);
  const N = (th, t) => nrm(cross(dTh(th, t), dT(th, t)));
  const S = (th, t, off = 0) => off ? add(S0(th, t), mul(N(th, t), off)) : S0(th, t);
  const center = t => { const cx = f[3](t), cz = f[4](t); return [O[0] + D[0] * t + U[0] * cx + W[0] * cz, O[1] + D[1] * t + U[1] * cx + W[1] * cz, O[2] + D[2] * t + U[2] * cx + W[2] * cz]; };
  // ring spec for addTube
  const ring = (t, o = {}) => ({ t, P: th => S(th, t, o.off || 0), ...o });
  return { S, N, dTh, dT, center, ring, t0: rows[0][0], t1: rows[rows.length - 1][0] };
}

// Build a tube from ring specs {P(theta), v?, hard?, t?}. Rings run from the start cap to the end cap.
// opts: N, th0, skin(p, ring, th), uv(p, ring, u), capStart/capEnd (true or point), mirror, os
function addTube(geo, rings, opts) {
  const N = opts.N || 32, th0 = opts.th0 || 0, mir = !!opts.mirror, os = opts.os ?? 1;
  const M = rings.length;
  const fix = p => mir ? [-p[0], p[1], p[2]] : p;
  const rows = [];
  for (let i = 0; i < M; i++) {
    const r = rings[i], row = [];
    for (let j = 0; j <= N; j++) {
      const th = th0 + TAU * (j % N) / N;
      const p = r.P(th);
      const uv = opts.uv ? opts.uv(p, r, j / N, th) : [j / N, r.v ?? i / (M - 1)];
      row.push(geo.vert(fix(p), uv, opts.skin(p, r, th), (r.os ?? 1) * os, !!r.hard));
    }
    rows.push(row);
  }
  for (let i = 0; i < M - 1; i++) {
    if (rings[i].hard && rings[i + 1].hard && rings[i].seam) continue; // duplicate ring pair: no faces between
    for (let j = 0; j < N; j++) geo.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j], mir);
  }
  const cap = (which, row, r) => {
    let c = which;
    if (c === true) { c = [0, 0, 0]; for (let j = 0; j < N; j++) c = add(c, r.P(th0 + TAU * j / N)); c = mul(c, 1 / N); }
    const uv = opts.uv ? opts.uv(c, r, 0.5, 0) : [0.5, r.v ?? 0];
    const ci = geo.vert(fix(c), uv, opts.skin(c, r, 0), (r.os ?? 1) * os, !!r.hard);
    return ci;
  };
  if (opts.capStart) { const ci = cap(opts.capStart, rows[0], rings[0]); for (let j = 0; j < N; j++) geo.tri(ci, rows[0][j + 1], rows[0][j], mir); }
  if (opts.capEnd) { const ci = cap(opts.capEnd, rows[M - 1], rings[M - 1]); for (let j = 0; j < N; j++) geo.tri(ci, rows[M - 1][j], rows[M - 1][j + 1], mir); }
}
// a crease: emit the ring twice so each side gets its own shading normal
const crease = r => [{ ...r, hard: true, seam: true }, { ...r, hard: true, seam: true }];

// Tube swept along a path. rad(s) -> [across, thick]; ref is the "front" direction of the cross-section.
function sweepRings(path, rad, ref, M, o = {}) {
  const rings = [];
  if (o.ss) M = o.ss.length;
  for (let i = 0; i < M; i++) {
    const s = o.ss ? o.ss[i] : i / (M - 1);
    const p = path(s), T = nrm(sub(path(Math.min(1, s + 1e-3)), path(Math.max(0, s - 1e-3))));
    const rf = typeof ref === "function" ? ref(s, p) : ref;
    const Wv = nrm(sub(rf, mul(T, dot(rf, T)))), Uv = cross(T, Wv);
    const [ra, rb, rbBack] = rad(s);
    rings.push({
      t: s, v: s, T, Wv, Uv, c: p,
      P: th => { const sn = Math.sin(th), cs = Math.cos(th); const k = cs >= 0 ? rb : (rbBack ?? rb); return [p[0] + Uv[0] * ra * sn + Wv[0] * k * cs, p[1] + Uv[1] * ra * sn + Wv[1] * k * cs, p[2] + Uv[2] * ra * sn + Wv[2] * k * cs]; },
    });
  }
  return rings;
}
function addEllipsoid(geo, c, r, skin, uv, o = {}) {
  const M = o.M || 10, rings = [];
  for (let i = 1; i < M; i++) {
    const a = -Math.PI / 2 + Math.PI * i / M, y = Math.sin(a), k = Math.cos(a);
    rings.push({ P: th => { let p = [r[0] * k * Math.sin(th), r[1] * y, r[2] * k * Math.cos(th)]; if (o.rot) p = o.rot(p); return add(c, p); } });
  }
  const pole = s => { let p = [0, s * r[1], 0]; if (o.rot) p = o.rot(p); return add(c, p); };
  addTube(geo, rings, { N: o.N || 16, skin: () => skin, uv: () => uv, capStart: pole(-1), capEnd: pole(1), mirror: o.mirror, os: o.os });
}

// ---------------------------------------------------------------- toon shading
// The stage has a hemisphere light (1.5) and one shadow-casting key light (2.5). With a hard two-step
// gradient map the key light is either fully on or off, so colour and emissive are solved to hit an exact
// "lit" and "shade" colour per material: lit = K*(H+D)+E, shade = K*H+E.
const KEY = 2.5 / Math.PI, HEMI = 0.31;
let GRAD = null;
function gradientMap() {
  if (GRAD) return GRAD;
  const d = new Uint8Array(256);
  for (let i = 0; i < 256; i++) d[i] = Math.round(255 * sstep(0.07, 0.13, i / 255 * 2 - 1));
  GRAD = new THREE.DataTexture(d, 256, 1, THREE.RedFormat);
  GRAD.minFilter = GRAD.magFilter = THREE.LinearFilter;
  GRAD.needsUpdate = true;
  return GRAD;
}
function toon(lit, shade, map) {
  const L = new THREE.Color(lit), S = new THREE.Color(shade);
  const m = new THREE.MeshToonMaterial({ gradientMap: gradientMap() });
  if (map) {
    // textured: map holds the lit colours, the shade is the map times a tint
    const t = [S.r / L.r, S.g / L.g, S.b / L.b];
    const k = t.map(v => (1 - v) / KEY);
    m.color.setRGB(k[0], k[1], k[2]);
    m.emissive.setRGB(Math.max(0, t[0] - HEMI * k[0]), Math.max(0, t[1] - HEMI * k[1]), Math.max(0, t[2] - HEMI * k[2]));
    m.map = map; m.emissiveMap = map;
  } else {
    const k = [(L.r - S.r) / KEY, (L.g - S.g) / KEY, (L.b - S.b) / KEY];
    m.color.setRGB(k[0], k[1], k[2]);
    m.emissive.setRGB(Math.max(0, S.r - HEMI * k[0]), Math.max(0, S.g - HEMI * k[1]), Math.max(0, S.b - HEMI * k[2]));
  }
  return m;
}
// opt a material out of the shadow map (used for the face: hair shadows at this map size are too blocky for it)
function noShadow(m) {
  m.onBeforeCompile = sh => { sh.fragmentShader = "#undef USE_SHADOWMAP\n" + sh.fragmentShader; };
  return m;
}
// inverted-hull outline: back faces pushed out along the welded normals, roughly constant on screen
function outlineMat(color, thick) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.shadowSide = THREE.BackSide; // in the shadow pass behave like the base mesh instead of a fatter shell
  m.onBeforeCompile = sh => {
    sh.uniforms.uThick = { value: thick };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 onormal;\nuniform float uThick;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n  float oDist = clamp( -( modelViewMatrix * vec4( transformed, 1.0 ) ).z / 4.2, 0.4, 1.5 );\n  transformed += onormal * ( uThick * oDist );");
  };
  return m;
}
// shadow pass: casters are pushed slightly away from the light so thin double shells (skirt, cuffs) do not
// speckle their own lit side; outline shells are skipped, the base mesh already casts.
function shadowMats() {
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n  mvPosition.z -= 0.012;\n  gl_Position = projectionMatrix * mvPosition;");
  };
  const none = new THREE.ShaderMaterial({ vertexShader: "void main() { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); }", fragmentShader: "void main() { gl_FragColor = vec4( 1.0 ); }" });
  return { depth, none };
}
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  if (draw) draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ================================================================= the character
function buildCharacter() {
  const root = new THREE.Group();
  root.name = "Nagisa";

  // ---------------------------------------------------------------- skeleton
  const ARM_A = 13 * DEG, UA = 0.205, LA = 0.195;          // arm hangs slightly out, like the reference
  const SH = [0.124, 1.165, 0];
  const armD = [Math.sin(ARM_A), -Math.cos(ARM_A), 0];       // left arm direction
  const EL = add(SH, mul(armD, UA)), WR = add(SH, mul(armD, UA + LA));
  const HIP = [0.069, 0.80, 0], KNEE = [0.074, 0.46, 0.002], ANK = [0.080, 0.075, -0.012];
  const mirror = p => [-p[0], p[1], p[2]];
  const REST = {
    hips: [null, [0, 0.86, 0]], spine: ["hips", [0, 0.95, 0]], chest: ["spine", [0, 1.07, 0]],
    neck: ["chest", [0, 1.24, -0.004]], head: ["neck", [0, 1.285, 0]],
    leftShoulder: ["chest", [0.05, 1.2, 0]], leftUpperArm: ["leftShoulder", SH], leftLowerArm: ["leftUpperArm", EL], leftHand: ["leftLowerArm", WR],
    rightShoulder: ["chest", [-0.05, 1.2, 0]], rightUpperArm: ["rightShoulder", mirror(SH)], rightLowerArm: ["rightUpperArm", mirror(EL)], rightHand: ["rightLowerArm", mirror(WR)],
    leftUpperLeg: ["hips", HIP], leftLowerLeg: ["leftUpperLeg", KNEE], leftFoot: ["leftLowerLeg", ANK],
    rightUpperLeg: ["hips", mirror(HIP)], rightLowerLeg: ["rightUpperLeg", mirror(KNEE)], rightFoot: ["rightLowerLeg", mirror(ANK)],
  };
  const bones = [], B = {}, boneObj = {};
  for (const [name, [parent, pos]] of Object.entries(REST)) {
    const b = new THREE.Bone(); b.name = name;
    const pp = parent ? REST[parent][1] : [0, 0, 0];
    b.position.set(pos[0] - pp[0], pos[1] - pp[1], pos[2] - pp[2]);
    (parent ? boneObj[parent] : root).add(b);
    boneObj[name] = b; B[name] = bones.length; bones.push(b);
  }
  const sideBone = (side, n) => B[(side > 0 ? "left" : "right") + n];

  // ---------------------------------------------------------------- palette
  const C = {
    skin: ["#ffe9d8", "#f2b9a4"], hair: ["#a85a48", "#6b3230"], cream: ["#fdeec6", "#e6c696"],
    white: ["#ffffff", "#cbc8dc"], navy: ["#4a5591", "#2b3160"], shoe: ["#7a463f", "#4a2726"],
    sole: ["#4a2a26", "#2c1716"], red: ["#d6455c", "#8c2b40"],
  };
  const G = {};          // geometry buckets, one per material
  for (const k of ["skin", "face", "hair", "jacket", "trim", "navy", "skirt", "shoe", "sole", "red"]) G[k] = new Geo();

  // ================================================================ TORSO (jacket)
  const torso = loft([
    // y,    rx,    rf,    rb,   cx, cz,   n
    [0.795, 0.150, 0.104, 0.106, 0, 0.000, 2.5],
    [0.840, 0.144, 0.099, 0.102, 0, 0.000, 2.5],
    [0.886, 0.132, 0.090, 0.093, 0, 0.000, 2.4],
    [0.930, 0.115, 0.079, 0.079, 0, 0.000, 2.3],
    [0.977, 0.100, 0.071, 0.068, 0, 0.000, 2.3],
    [1.030, 0.100, 0.076, 0.068, 0, 0.000, 2.3],
    [1.090, 0.108, 0.085, 0.071, 0, 0.000, 2.3],
    [1.130, 0.121, 0.080, 0.073, 0, 0.000, 2.4],
    [1.160, 0.141, 0.072, 0.071, 0, 0.000, 2.6],
    [1.185, 0.150, 0.066, 0.067, 0, 0.000, 2.7],
    [1.203, 0.142, 0.062, 0.064, 0, 0.000, 2.6],
    [1.225, 0.113, 0.057, 0.060, 0, -0.001, 2.4],
    [1.245, 0.086, 0.052, 0.056, 0, -0.002, 2.2],
    [1.262, 0.066, 0.049, 0.052, 0, -0.003, 2.1],
    [1.282, 0.057, 0.046, 0.050, 0, -0.004, 2.0],
  ]);
  const HEM = 0.795, JTOP = 1.262;
  const torsoSkin = p => {
    const y = p[1], ws = sstep(0.885, 1.0, y), wc = sstep(1.0, 1.12, y);
    return [[B.hips, 1 - ws], [B.spine, ws * (1 - wc)], [B.chest, ws * wc]];
  };
  {
    const ts = [...linspace(HEM, 1.13, 24), ...linspace(1.142, JTOP, 14)];
    const rings = [torso.ring(HEM + 0.016, { off: -0.014, v: 0.01 }), ...crease(torso.ring(HEM, { v: 0 })), ...ts.slice(1).map(t => torso.ring(t))];
    addTube(G.jacket, rings, {
      N: 80, th0: -Math.PI, skin: torsoSkin, capStart: [0, HEM + 0.02, 0], capEnd: [0, JTOP, -0.003],
      uv: (p, r, u) => [u, r.v ?? (r.t - HEM) / (JTOP - HEM)],
    });
  }
  // theta on the torso for a given world x at height y (front or back half)
  const thetaAt = (x, y, back) => {
    let a = 0, b = Math.PI / 2;
    for (let i = 0; i < 28; i++) { const m = (a + b) / 2; if (torso.S(back ? Math.PI - m : m, y)[0] < Math.abs(x)) a = m; else b = m; }
    const th = back ? Math.PI - (a + b) / 2 : (a + b) / 2;
    return x < 0 ? -th : th;
  };

  // jacket texture: placket, pockets and the school crest (u = theta from the back seam, v = height)
  const JW = 2048, JH = 1024;
  const jacketTex = canvasTex(JW, JH, ctx => {
    const px = (x, y) => [(thetaAt(x, y) + Math.PI) / TAU * JW, (1 - (y - HEM) / (JTOP - HEM)) * JH];
    ctx.fillStyle = C.cream[0]; ctx.fillRect(0, 0, JW, JH);
    const seam = "#c79e68";
    ctx.strokeStyle = seam; ctx.lineWidth = 3.2; ctx.lineCap = "round"; ctx.lineJoin = "round";
    // front placket
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) { const y = lerp(1.15, HEM, i / 40), [X, Y] = px(0.011, y); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
    ctx.stroke();
    // little split at the hem
    { const [x0, y0] = px(0.011, HEM + 0.035), [x1, y1] = px(0.019, HEM), [x2, y2] = px(0.003, HEM);
      ctx.fillStyle = "#39406f"; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1 + 4); ctx.lineTo(x2, y2 + 4); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    // pocket flaps
    for (const s of [1, -1]) {
      const c = [[0.066, 0.897], [0.121, 0.906], [0.121, 0.884], [0.066, 0.875]].map(([x, y]) => px(s * x, y));
      ctx.lineWidth = 2.8; ctx.beginPath();
      ctx.moveTo((c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2);
      for (const k of [1, 2, 3, 0]) ctx.arcTo(c[k][0], c[k][1], c[(k + 1) % 4][0], c[(k + 1) % 4][1], 7);
      ctx.closePath(); ctx.stroke();
    }
    // crest on her left chest
    {
      const cx = 0.060, cy = 1.083, [X, Y] = px(cx, cy);
      const sx = (px(cx + 0.01, cy)[0] - px(cx - 0.01, cy)[0]) / 0.02, sy = JH / (JTOP - HEM);
      ctx.save(); ctx.translate(X, Y); ctx.scale(sx, -sy);       // local units = metres, y up
      const shield = (w, top, bot) => {
        ctx.beginPath(); ctx.moveTo(-w, top); ctx.quadraticCurveTo(-w * 0.5, top + 0.0025, 0, top - 0.0005); ctx.quadraticCurveTo(w * 0.5, top + 0.0025, w, top);
        ctx.lineTo(w, bot + w * 0.75); ctx.quadraticCurveTo(w * 0.95, bot + w * 0.25, 0, bot); ctx.quadraticCurveTo(-w * 0.95, bot + w * 0.25, -w, bot + w * 0.75); ctx.closePath();
      };
      ctx.lineJoin = "round";
      shield(0.0285, 0.036, -0.040); ctx.fillStyle = "#fbe8bb"; ctx.fill(); ctx.strokeStyle = "#b98f5e"; ctx.lineWidth = 0.0014; ctx.stroke();
      shield(0.0215, 0.027, -0.029); ctx.fillStyle = "#e9a21c"; ctx.fill();
      shield(0.0180, 0.0235, -0.0245); ctx.fillStyle = "#27408c"; ctx.fill();
      // cross lines
      ctx.strokeStyle = "#e9a21c"; ctx.lineWidth = 0.0011;
      ctx.beginPath(); ctx.moveTo(0, 0.023); ctx.lineTo(0, -0.02); ctx.moveTo(-0.0175, 0.003); ctx.lineTo(0.0175, 0.003); ctx.stroke();
      // white emblem: tall mark with a star on each side
      const star = (x, y, r) => { ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * 0.42 : r; ctx.lineTo(x + Math.sin(a) * q, y + Math.cos(a) * q); } ctx.closePath(); ctx.fill(); ctx.stroke(); };
      ctx.fillStyle = "#fffdf4"; ctx.strokeStyle = "#f0b93c"; ctx.lineWidth = 0.0008;
      star(-0.0095, 0.003, 0.0062); star(0.0095, 0.003, 0.0062);
      ctx.beginPath(); ctx.moveTo(-0.0035, 0.016); ctx.lineTo(0.0035, 0.016); ctx.lineTo(0.0022, -0.006); ctx.lineTo(0.0065, -0.010); ctx.lineTo(-0.0065, -0.010); ctx.lineTo(-0.0022, -0.006); ctx.closePath(); ctx.fill(); ctx.stroke();
      star(0, 0.0165, 0.0058);
      // red ribbon
      ctx.fillStyle = "#cf4f5e"; ctx.strokeStyle = "#f0b93c"; ctx.lineWidth = 0.0007;
      ctx.beginPath(); ctx.moveTo(-0.0125, -0.0115); ctx.quadraticCurveTo(0, -0.0155, 0.0125, -0.0115); ctx.lineTo(0.0115, -0.0175); ctx.quadraticCurveTo(0, -0.0215, -0.0115, -0.0175); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  });

  // buttons
  for (const y of [1.132, 1.057, 0.978, 0.899]) {
    const th = thetaAt(-0.003, y), c = torso.S(th, y, 0.002), n = torso.N(th, y);
    const ux = nrm(cross([0, 1, 0], n)), uy = cross(ux, n);
    addEllipsoid(G.trim, c, [0.0095, 0.0045, 0.0095], torsoSkin(c), [0.75, 0.9], { M: 6, N: 14, os: 0.5, rot: p => add(add(mul(ux, p[0]), mul(n, p[1])), mul(uy, p[2])) });
  }

  // ================================================================ SAILOR COLLAR
  // Outline is traced on the torso surface, then rows are marched inwards at fixed distances so the
  // two red stripes keep a constant width and mitre at the corners.
  const CT = 1.280;                                   // top of the collar where it stands at the neck
  {
    const yV = 1.146, xC = 0.133, yC = 1.2015, xE = 0.094, yE = 1.108, yVi = yV + 0.027, mIn = 1.25;
    const half = [];                                  // [theta, t] from front centre round her left to back centre
    const K1 = 26; for (let i = 0; i <= K1; i++) { const x = xC * i / K1, y = lerp(yV, yC, i / K1); half.push([i ? thetaAt(x, y) : 0, y]); }
    { const a = half[half.length - 1][0], b = thetaAt(xC, yC, true); for (let i = 1; i < 5; i++) half.push([lerp(a, b, i / 5), yC]); }
    const K2 = 16; for (let i = 0; i <= K2; i++) { const y = lerp(yC, yE, i / K2), x = lerp(xC, xE, i / K2); half.push([thetaAt(x, y, true), y]); }
    const K3 = 16; for (let i = 1; i <= K3; i++) { const x = xE * (1 - i / K3); half.push([i === K3 ? Math.PI : thetaAt(x, yE, true), yE]); }
    const loop = [...half, ...half.slice(1, -1).reverse().map(([th, t]) => [-th, t])];
    const M = loop.length;
    const E = loop.map(([th, t]) => torso.S(th, t)), Nn = loop.map(([th, t]) => torso.N(th, t));
    const dist = [0, 0.0035, 0.0085, 0.0115, 0.0165, 0.0205];
    const vOf = d => d / 0.041;
    const tInner = th => {                             // where the V opening starts on this column
      if (Math.abs(th) > Math.PI / 2) return CT;
      let a = 1.1, b = CT;
      const g = t => { const p = torso.S(th, t); return p[1] - (yVi + mIn * Math.abs(p[0])); };
      if (g(b) < 0) return CT;
      for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (g(m) < 0) a = m; else b = m; }
      return (a + b) / 2;
    };
    const OFF = 0.0075, cols = [];
    // move a surface point by a 3D direction, staying on the surface
    const stepOn = (th, t, dir, dl) => {
      const A = torso.dTh(th, t), Bv = torso.dT(th, t);
      const aa = dot(A, A), ab = dot(A, Bv), bb = dot(Bv, Bv), ra = dot(A, dir), rb = dot(Bv, dir), det = aa * bb - ab * ab;
      const da = (ra * bb - rb * ab) / det, db = (rb * aa - ra * ab) / det;
      const l = vlen(add(mul(A, da), mul(Bv, db))) || 1;
      return [th + da / l * dl, t + db / l * dl];
    };
    const mitre = i => {
      const e = E[i], n = Nn[i], pv = E[(i + M - 1) % M], nx = E[(i + 1) % M];
      const t1 = nrm(sub(e, pv)), t2 = nrm(sub(nx, e));
      const n1 = nrm(cross(n, t1)), n2 = nrm(cross(n, t2)), m = nrm(add(n1, n2));
      return { m, n1, turn: Math.acos(clamp(dot(t1, t2), -1, 1)), q: nrm(cross(m, n)) };   // q: along the edge, across the mitre line
    };
    const MI = E.map((_, i) => mitre(i));
    const corners = []; for (let i = 0; i < M; i++) if (MI[i].turn > 0.4) corners.push(i);
    for (const c of corners) if (dot(MI[c].q, sub(E[(c + 1) % M], E[c])) < 0) MI[c].q = mul(MI[c].q, -1);
    const march = (i, snapTo) => {
      const mdir = MI[i].m, sc = 1 / Math.max(0.55, dot(mdir, MI[i].n1));
      const lim = [];                                   // corners close enough to matter: [corner, side]
      for (const c of corners) { const d = ((i - c + M + M / 2) % M) - M / 2; if (d !== 0 && Math.abs(d) <= 14) lim.push([c, Math.sign(d)]); }
      let [th, t] = loop[i];
      const left = i <= half.length - 1, lo = left ? 0 : -Math.PI, hi = left ? Math.PI : 0;
      const rows = [[th, t]];
      for (let k = 1; k < dist.length; k++) {
        const steps = 3, dl = (dist[k] - dist[k - 1]) * sc / steps;
        let snapped = false;
        for (let s = 0; s < steps && !snapped; s++) {
          [th, t] = stepOn(th, t, mdir, dl);
          for (const [c, side] of lim) {
            const over = -side * dot(sub(torso.S(th, t), E[c]), MI[c].q);
            if (over > 0) {
              if (snapTo && snapTo[c]) { [th, t] = snapTo[c][k]; snapped = true; break; }
              [th, t] = stepOn(th, t, mul(MI[c].q, side), over);
            }
          }
          th = clamp(th, lo, hi); t = Math.min(CT, t);
        }
        rows.push([th, t]);
      }
      return rows;
    };
    const cornerRows = {}; for (const c of corners) cornerRows[c] = march(c, null);
    for (let i = 0; i < M; i++) {
      const rows = cornerRows[i] || march(i, cornerRows);
      const col = [{ th: rows[0][0], t: rows[0][1], off: 0.0006, v: vOf(0), hard: true }, { th: rows[0][0], t: rows[0][1], off: OFF, v: vOf(0), hard: true }];
      for (let k = 1; k < dist.length; k++) col.push({ th: rows[k][0], t: rows[k][1], off: OFF, v: vOf(dist[k]) });
      const [th, t] = rows[dist.length - 1];
      const ti = Math.max(t + 0.002, tInner(th));
      const x5 = torso.S(th, t)[0], back = Math.abs(th) > Math.PI / 2;
      const inner = k => {
        const tt = lerp(t, ti, k / 6);
        return back ? { th: thetaAt(lerp(x5, x5 * 0.4, k / 6), tt, true), t: tt } : { th, t: tt };
      };
      for (let k = 1; k <= 6; k++) col.push({ ...inner(k), off: OFF, v: 0.75, hard: k === 6 });
      col.push({ ...inner(6), off: 0.0006, v: 0.75, hard: true });
      cols.push(col);
    }
    const R = cols[0].length, idx = [];
    for (let i = 0; i < M; i++) idx.push(cols[i].map(c => { const p = torso.S(c.th, c.t, c.off); return G.trim.vert(p, [0.25, c.v], B.chest, 1, c.hard); }));
    for (let i = 0; i < M; i++) for (let r = 0; r < R - 1; r++) {
      const j = (i + 1) % M;
      G.trim.quad(idx[i][r], idx[i][r + 1], idx[j][r + 1], idx[j][r], true);
    }
    // navy turtleneck front seen through the V
    const y0p = yV + 0.012, tsV = linspace(y0p, CT, 16), gi = [];
    for (const t of tsV) {
      const xm = Math.min((t - y0p) / 0.9 + 0.0005, torso.S(1.25, t)[0]), thm = thetaAt(xm, t);
      gi.push(linspace(-thm, thm, 17).map(th => G.navy.vert(torso.S(th, t, 0.0025), [0.5, 0.5], B.chest)));
    }
    for (let i = 0; i < tsV.length - 1; i++) for (let j = 0; j < 16; j++) G.navy.quad(gi[i][j], gi[i][j + 1], gi[i + 1][j + 1], gi[i + 1][j]);
  }

  // ================================================================ NECK + TURTLENECK
  {
    const nk = loft([[1.20, 0.08, 0.06, 0.06, 0, -0.004, 2], [1.245, 0.076, 0.053, 0.057, 0, -0.004, 2], [1.262, 0.067, 0.050, 0.053, 0, -0.004, 2], [1.275, 0.055, 0.044, 0.048, 0, -0.004, 2], [1.286, 0.048, 0.040, 0.045, 0, -0.004, 2], [1.296, 0.045, 0.038, 0.043, 0, -0.004, 2]]);
    const fold = (t, k) => 0.0035 * k * Math.exp(-Math.pow((t - 1.272) / 0.006, 2)) + 0.003 * k * Math.exp(-Math.pow((t - 1.256) / 0.006, 2));
    const rings = linspace(1.215, 1.296, 16).map(t => ({ t, P: th => nk.S(th, t, fold(t, 1) ) }));
    rings.push(...crease({ t: 1.296, P: th => nk.S(th, 1.296) }), { t: 1.296, P: th => nk.S(th, 1.296, -0.007) }, { t: 1.28, P: th => nk.S(th, 1.28, -0.012) });
    addTube(G.navy, rings, { N: 40, skin: () => B.neck, uv: () => [0.5, 0.5], capStart: true, capEnd: true });
    const skinNeck = loft([[1.24, 0.031, 0.029, 0.031, 0, -0.004, 2], [1.33, 0.029, 0.028, 0.030, 0, -0.002, 2]]);
    addTube(G.skin, linspace(1.24, 1.33, 6).map(t => skinNeck.ring(t)), { N: 24, skin: () => B.neck, uv: () => [0.5, 0.5], capStart: true, capEnd: true });
  }

  // ================================================================ ARMS (sleeve, cuff, hand)
  for (const side of [1, -1]) {
    const mir = side < 0;
    const bU = sideBone(side, "UpperArm"), bL = sideBone(side, "LowerArm"), bH = sideBone(side, "Hand");
    const fr = { o: SH, d: armD, u: [armD[1], -armD[0], 0], w: [0, 0, 1] };   // built for the left arm, mirrored for the right
    const R0 = 0.0435;
    const rSleeve = curve([[0, R0], [0.05, 0.0425], [0.12, 0.041], [UA, 0.040], [0.28, 0.0445], [0.335, 0.0495]]);
    const circ = (t, r, o = {}) => ({ t, P: th => { const s = Math.sin(th) * r, c = Math.cos(th) * r; return [fr.o[0] + fr.d[0] * t + fr.u[0] * s, fr.o[1] + fr.d[1] * t + fr.u[1] * s, fr.o[2] + c]; }, ...o });
    const armSkin = (p, r) => { const w = sstep(UA - 0.045, UA + 0.045, r.t); return [[bU, 1 - w], [bL, w]]; };
    const rings = [];
    for (let i = 1; i <= 6; i++) { const a = Math.PI / 2 * (1 - i / 6); rings.push(circ(-R0 * Math.sin(a), R0 * Math.cos(a))); }   // ball at the shoulder
    for (const t of linspace(0, 0.335, 22).slice(1)) rings.push(circ(t, rSleeve(t)));
    addTube(G.jacket, rings, { N: 28, skin: armSkin, uv: () => [0.5, 0.04], capStart: add(SH, mul(armD, -R0)), capEnd: true, mirror: mir });
    // cuff: white with two red bands
    const cu = [circ(0.327, 0.046, { v: 0.9 }), ...crease(circ(0.331, 0.0545, { v: 0.9 })), circ(0.366, 0.0562, { v: 0.49 }), circ(0.379, 0.0568, { v: 0.33 }), circ(0.385, 0.0571, { v: 0.25 }),
      ...crease(circ(0.405, 0.058, { v: 0.0 })), circ(0.405, 0.051, { v: 0.02 }), circ(0.385, 0.049, { v: 0.02 })];
    addTube(G.trim, cu, { N: 28, skin: () => bL, uv: (p, r) => [0.75, r.v], capStart: true, capEnd: true, mirror: mir });

    // hand: palm faces forward like the reference (so the wave shows the palm)
    const fh = { o: WR, d: armD, u: fr.u, w: [0, 0, 1] };
    const lat = [Math.cos(ARM_A), Math.sin(ARM_A), 0];           // away from the body
    const palm = loft([
      [-0.04, 0.0185, 0.0165, 0.0165, 0, 0, 2.0], [0.0, 0.0185, 0.0140, 0.0140, 0, 0, 2.1], [0.012, 0.0235, 0.0125, 0.0130, 0, 0.0005, 2.4],
      [0.028, 0.0275, 0.0110, 0.0125, 0, 0.001, 2.6], [0.045, 0.0280, 0.0100, 0.0115, 0, 0.001, 2.7], [0.056, 0.0255, 0.0080, 0.0090, 0, 0.001, 2.6], [0.062, 0.0180, 0.0045, 0.0050, 0, 0.001, 2.3]], fh);
    addTube(G.skin, [-0.04, -0.02, 0, 0.006, 0.012, 0.02, 0.028, 0.037, 0.045, 0.051, 0.056, 0.060, 0.062].map(t => palm.ring(t)),
      { N: 20, skin: () => bH, uv: () => [0.5, 0.5], capStart: true, capEnd: true, mirror: mir, os: 0.55 });
    const HP = (l, t, f) => add(add(add(WR, mul(lat, l)), mul(armD, t)), [0, 0, f]);
    const finger = (base, dir, len, r, curl) => {
      const p0 = base, p1 = add(add(base, mul(dir, len * 0.55)), [0, 0, curl * 0.25]), p2 = add(add(base, mul(dir, len)), [0, 0, curl]);
      const path = s => { const a = mix3(p0, p1, s), b = mix3(p1, p2, s); return mix3(a, b, s); };
      const tip = r * 0.8 / len;                         // tip is a half sphere
      const rad = s => { const k = (1 - 0.2 * s) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (s - (1 - tip)) / tip), 2))); return [r * k, r * 0.9 * k]; };
      const ss = [0, 0.14, 0.28, 0.42, 0.56, 0.70, 1 - tip, 1 - tip * 0.74, 1 - tip * 0.45, 1 - tip * 0.2, 1 - tip * 0.05];
      addTube(G.skin, sweepRings(path, rad, [0, 0, 1], 0, { ss }), { N: 10, skin: () => bH, uv: () => [0.5, 0.5], capStart: true, capEnd: p2, mirror: mir, os: 0.5 });
    };
    const fdir = a => nrm(add(mul(armD, Math.cos(a)), mul(lat, Math.sin(a))));
    finger(HP(0.0195, 0.050, 0.001), fdir(8 * DEG), 0.047, 0.0068, 0.010);
    finger(HP(0.0065, 0.053, 0.001), fdir(2 * DEG), 0.053, 0.0070, 0.012);
    finger(HP(-0.0068, 0.052, 0.001), fdir(-4 * DEG), 0.049, 0.0067, 0.013);
    finger(HP(-0.0195, 0.048, 0.001), fdir(-11 * DEG), 0.039, 0.0060, 0.012);
    finger(HP(0.021, 0.012, 0.003), nrm(add(add(mul(armD, 0.62), mul(lat, 0.72)), [0, 0, 0.3])), 0.041, 0.0082, 0.004);   // thumb
  }

  // ================================================================ LEGS, SOCKS
  const legRows = [
    // y,    rx,     rf,     rb,    cx,    cz,     n
    [0.030, 0.0270, 0.0300, 0.0270, 0.0800, -0.008, 2.0],
    [0.075, 0.0240, 0.0250, 0.0260, 0.0800, -0.012, 2.0],
    [0.110, 0.0232, 0.0240, 0.0250, 0.0795, -0.012, 2.0],
    [0.170, 0.0270, 0.0260, 0.0310, 0.0790, -0.011, 2.0],
    [0.250, 0.0365, 0.0320, 0.0420, 0.0780, -0.008, 2.0],
    [0.330, 0.0425, 0.0380, 0.0470, 0.0765, -0.004, 2.0],
    [0.390, 0.0405, 0.0400, 0.0420, 0.0752, 0.000, 2.0],
    [0.430, 0.0395, 0.0420, 0.0390, 0.0745, 0.002, 2.0],
    [0.460, 0.0400, 0.0440, 0.0390, 0.0740, 0.003, 2.0],
    [0.500, 0.0420, 0.0440, 0.0410, 0.0735, 0.002, 2.0],
    [0.580, 0.0480, 0.0480, 0.0480, 0.0720, 0.000, 2.0],
    [0.680, 0.0540, 0.0540, 0.0560, 0.0700, 0.000, 2.0],
    [0.760, 0.0560, 0.0560, 0.0600, 0.0690, 0.000, 2.0],
    [0.810, 0.0530, 0.0540, 0.0580, 0.0680, 0.000, 2.0],
    [0.850, 0.0400, 0.0420, 0.0450, 0.0670, 0.000, 2.0],
  ];
  const leg = loft(legRows);
  const SOCK = 0.372;
  for (const side of [1, -1]) {
    const mir = side < 0, bU = sideBone(side, "UpperLeg"), bL = sideBone(side, "LowerLeg"), bF = sideBone(side, "Foot");
    const legSkin = p => {
      const y = p[1], wk = sstep(KNEE[1] + 0.05, KNEE[1] - 0.05, y), wf = sstep(0.115, 0.045, y);
      return [[bU, 1 - wk], [bL, wk * (1 - wf)], [bF, wk * wf]];
    };
    addTube(G.skin, [...linspace(0.335, 0.42, 5), ...linspace(0.435, 0.50, 7), ...linspace(0.52, 0.85, 14)].map(t => leg.ring(t)),
      { N: 28, skin: legSkin, uv: () => [0.5, 0.5], capStart: true, capEnd: true, mirror: mir });
    const so = 0.0032;
    const rings = [...linspace(0.030, 0.13, 7), ...linspace(0.15, SOCK, 12)].map(t => leg.ring(t, { off: so }));
    rings.push(...crease(leg.ring(SOCK, { off: so + 0.0012 })), leg.ring(SOCK, { off: -0.002 }), leg.ring(SOCK - 0.02, { off: -0.004 }));
    addTube(G.trim, rings, { N: 28, skin: legSkin, uv: () => [0.75, 0.9], capStart: true, capEnd: true, mirror: mir });
    // instep of the sock showing in the loafer opening
    const ip = spline3([[0.080, 0.078, -0.010], [0.080, 0.060, 0.020], [0.080, 0.040, 0.055]]);
    addTube(G.trim, sweepRings(ip, s => [lerp(0.0255, 0.021, s), lerp(0.027, 0.016, s)], [0, 1, 0.4], 6), { N: 16, skin: () => bF, uv: () => [0.75, 0.9], capStart: true, capEnd: true, mirror: mir });

    // loafer
    const fs = { o: [ANK[0], 0, ANK[2]], d: [0, 0, 1], u: [-1, 0, 0], w: [0, 1, 0] };
    const shoeRows = [
      // z,     rx,     up,     down,   cx, cy,     n
      [-0.066, 0.0060, 0.0080, 0.0080, 0, 0.0330, 2.2],
      [-0.062, 0.0165, 0.0225, 0.0210, 0, 0.0320, 2.4],
      [-0.050, 0.0270, 0.0270, 0.0240, 0, 0.0320, 2.7],
      [-0.028, 0.0330, 0.0200, 0.0240, 0, 0.0320, 2.9],
      [-0.005, 0.0360, 0.0130, 0.0240, 0, 0.0320, 3.0],
      [0.018, 0.0380, 0.0150, 0.0240, 0, 0.0320, 3.0],
      [0.034, 0.0390, 0.0215, 0.0240, 0, 0.0320, 2.9],
      [0.058, 0.0395, 0.0200, 0.0240, 0, 0.0320, 2.8],
      [0.085, 0.0385, 0.0140, 0.0240, 0, 0.0320, 2.8],
      [0.108, 0.0350, 0.0080, 0.0240, 0, 0.0320, 2.7],
      [0.124, 0.0280, 0.0035, 0.0230, 0, 0.0310, 2.5],
      [0.134, 0.0170, 0.0030, 0.0190, 0, 0.0280, 2.3],
      [0.138, 0.0060, 0.0030, 0.0120, 0, 0.0240, 2.2],
    ];
    const shoe = loft(shoeRows, fs);
    const zs = [-0.066, -0.062, -0.056, -0.050, -0.039, -0.028, -0.016, -0.005, 0.006, 0.018, 0.026, 0.034, 0.046, 0.058, 0.072, 0.085, 0.097, 0.108, 0.117, 0.124, 0.130, 0.134, 0.138];
    const fSkin = { N: 28, skin: () => bF, uv: () => [0.5, 0.5], capStart: true, capEnd: true, mirror: mir };
    addTube(G.shoe, zs.map(t => shoe.ring(t)), fSkin);
    // saddle strap
    const st = [shoe.ring(0.027, { off: -0.001 }), ...crease(shoe.ring(0.029, { off: 0.0032 })), shoe.ring(0.041, { off: 0.0038 }), ...crease(shoe.ring(0.053, { off: 0.0032 })), shoe.ring(0.055, { off: -0.001 })];
    addTube(G.shoe, st, { ...fSkin, os: 0.6 });
    // apron: raised U panel on the toe
    {
      const z0 = 0.060, z1 = 0.130, nz = 10, nt = 10, grid = [];
      const thX = (z, x) => { let lo = 0, hi = Math.PI / 2; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (Math.abs(shoe.S(m, z)[0] - fs.o[0]) < x) lo = m; else hi = m; } return (lo + hi) / 2; };
      for (let i = 0; i <= nz; i++) {
        const u = i / nz, z = lerp(z0, z1, u);
        const hw = Math.abs(shoe.S(Math.PI / 2, z)[0] - fs.o[0]) * 0.70 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (u - 0.5) / 0.5), 2.4)));
        const row = [];
        for (let j = 0; j <= nt; j++) {
          const v = j / nt * 2 - 1, edge = Math.abs(v) >= 1 || i === 0 || i === nz;
          const pp = shoe.S(Math.sign(v) * thX(z, Math.abs(v) * hw), z, edge ? -0.0006 : 0.0026);
          row.push(G.shoe.vert(mir ? [-pp[0], pp[1], pp[2]] : pp, [0.5, 0.5], bF, 0.6, edge));
        }
        grid.push(row);
      }
      // theta runs towards -x on the unmirrored shoe, so this order faces outwards
      for (let i = 0; i < nz; i++) for (let j = 0; j < nt; j++) G.shoe.quad(grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j], mir);
    }
    // sole and heel
    const soleRows = shoeRows.map(r => [r[0] * 1.012, r[1] + 0.0025, 0.0060, 0.0060, 0, 0.0060, 6]);
    const sole = loft(soleRows, fs);
    addTube(G.sole, zs.map(t => sole.ring(t * 1.012)), fSkin);
    const heelRows = shoeRows.slice(0, 5).map(r => [r[0] * 1.012, r[1] + 0.0025, 0.0095, 0.0095, 0, 0.0095, 6]);
    heelRows.push([-0.006, 0.0375, 0.0095, 0.0095, 0, 0.0095, 6]);
    const heel = loft(heelRows, fs);
    addTube(G.sole, [-0.0668, -0.063, -0.057, -0.050, -0.039, -0.028, -0.016, -0.006].map(t => heel.ring(t)), fSkin);
  }

  // ================================================================ PELVIS + SKIRT
  {
    const pel = loft([[0.735, 0.060, 0.045, 0.050, 0, 0, 2.2], [0.76, 0.108, 0.070, 0.078, 0, 0, 2.4], [0.80, 0.122, 0.080, 0.090, 0, 0, 2.4], [0.86, 0.112, 0.078, 0.084, 0, 0, 2.3], [0.90, 0.095, 0.068, 0.070, 0, 0, 2.3]]);
    addTube(G.navy, linspace(0.735, 0.90, 10).map(t => pel.ring(t)), { N: 32, skin: () => B.hips, uv: () => [0.5, 0.5], capStart: true, capEnd: true });

    const sk = loft([
      [0.650, 0.186, 0.138, 0.146, 0, 0, 2.2], [0.700, 0.171, 0.123, 0.130, 0, 0, 2.2], [0.760, 0.150, 0.104, 0.110, 0, 0, 2.3],
      [0.800, 0.136, 0.092, 0.097, 0, 0, 2.3], [0.850, 0.118, 0.080, 0.084, 0, 0, 2.3], [0.885, 0.104, 0.071, 0.074, 0, 0, 2.3]]);
    const NP = 28, YT = 0.885, YB = 0.652;
    const ys = linspace(YB, YT, 10);
    // knife pleats: each pleat is a wide face and a narrow return face, hard-edged
    const pleatPt = (k, e, y, inner) => {
      // e: 0 = start of wide face (tucked), 1 = end of wide face (proud), 2 = end of return (= next start)
      const depth = lerp(0.013, 0.0015, sstep(YB, YT, y));
      const th = -Math.PI + TAU * (k + (e === 0 ? 0 : e === 1 ? 0.82 : 1)) / NP;
      const off = (e === 1 ? depth * 0.5 : -depth * 0.5) - (inner ? 0.004 : 0);
      const drop = e === 1 ? -0.004 * sstep(YT, YB, y) : 0;           // proud edge hangs a touch lower -> zigzag hem
      const p = sk.S(th, y, off); p[1] += y === YB ? drop : 0;
      return p;
    };
    const skirtSkin = p => {
      const y = p[1], k = 0.55 * sstep(0.79, 0.655, y);
      const a = Math.atan2(p[0], p[2]);                               // 0 = front, + = her left
      const lobe = c => { const d = Math.abs(a - c); return d < 1.25 ? Math.pow(Math.cos(d / 1.25 * Math.PI / 2), 1.5) : 0; };
      const wl = k * lobe(0.62), wr = k * lobe(-0.62);
      return [[B.hips, 1 - wl - wr], [B.leftUpperLeg, wl], [B.rightUpperLeg, wr]];
    };
    for (const inner of [false, true]) {
      for (let k = 0; k < NP; k++) for (const [e0, e1] of [[0, 1], [1, 2]]) {
        const uv = [inner || e0 === 1 ? 0.75 : 0.25, 0.5];
        const col = ys.map(y => {
          const a = pleatPt(k, e0, y, inner), b = pleatPt(k, e1, y, inner);
          return [G.skirt.vert(a, uv, skirtSkin(a), 1, true), G.skirt.vert(b, uv, skirtSkin(b), 1, true)];
        });
        for (let i = 0; i < ys.length - 1; i++) G.skirt.quad(col[i][0], col[i][1], col[i + 1][1], col[i + 1][0], inner);
      }
    }
    // hem: close outer to inner shell
    for (let k = 0; k < NP; k++) for (const [e0, e1] of [[0, 1], [1, 2]]) {
      const q = [pleatPt(k, e0, YB, false), pleatPt(k, e1, YB, false), pleatPt(k, e1, YB, true), pleatPt(k, e0, YB, true)].map(p => G.skirt.vert(p, [0.75, 0.5], skirtSkin(p), 1, true));
      G.skirt.quad(q[0], q[3], q[2], q[1]);
    }
  }

  // ================================================================ HEAD
  const HY = 1.297;                                   // chin height
  const headRows = [
    // h,     w,      zFront, zBack,  n
    [0.000, 0.0040, 0.0660, 0.0560, 2.0],
    [0.004, 0.0170, 0.0730, 0.0400, 2.1],
    [0.012, 0.0350, 0.0795, 0.0120, 2.2],
    [0.025, 0.0560, 0.0845, -0.0200, 2.3],
    [0.040, 0.0700, 0.0872, -0.0450, 2.5],
    [0.055, 0.0770, 0.0890, -0.0620, 2.8],
    [0.075, 0.0870, 0.0905, -0.0780, 3.1],
    [0.092, 0.0945, 0.0905, -0.0880, 3.3],
    [0.120, 0.0985, 0.0915, -0.0970, 3.2],
    [0.150, 0.0990, 0.0920, -0.1000, 3.0],
    [0.190, 0.0940, 0.0850, -0.0970, 2.7],
    [0.225, 0.0790, 0.0680, -0.0820, 2.5],
    [0.248, 0.0520, 0.0420, -0.0520, 2.3],
    [0.258, 0.0100, 0.0080, -0.0100, 2.0],
  ];
  const head = loft(headRows.map(([h, w, zf, zb, n]) => [HY + h, w, (zf - zb) / 2, (zf - zb) / 2, 0, (zf + zb) / 2, n]));
  const noseBump = p => { if (p[2] < 0) return p; const d = Math.exp(-Math.pow(p[0] / 0.0075, 2) - Math.pow((p[1] - (HY + 0.083)) / 0.009, 2)); return [p[0], p[1], p[2] + 0.0055 * d]; };
  const FACE = { x0: -0.11, y0: 1.28, s: 0.22 };       // world window covered by the face texture
  {
    const hs = [0.002, 0.004, 0.008, 0.012, 0.018, 0.025, 0.032, 0.040, 0.0475, 0.055, 0.062, 0.069, 0.075, 0.080, 0.084, 0.088, 0.092, 0.099, 0.106, 0.113, 0.120, 0.130, 0.140, 0.150, 0.163, 0.177, 0.190, 0.202, 0.214, 0.225, 0.237, 0.248, 0.254];
    const rings = hs.map(h => ({ t: HY + h, P: th => noseBump(head.S(th, HY + h)) }));
    addTube(G.face, rings, {
      N: 72, th0: -Math.PI, skin: () => B.head, os: 0.8,
      uv: p => [(p[0] - FACE.x0) / FACE.s, p[2] < 0 ? 0.012 : (p[1] - FACE.y0) / FACE.s],
      capStart: [0, HY, 0.061], capEnd: [0, HY + 0.258, 0.001],
    });
    // ears (mostly under the hair)
    for (const s of [1, -1]) addEllipsoid(G.skin, [s * 0.097, 1.387, -0.004], [0.010, 0.022, 0.015], B.head, [0.5, 0.5], { M: 6, N: 10, os: 0.5 });
  }

  // ================================================================ HAIR
  {
    const HC = [0, 1.44, 0];
    const profLong = [[0.0, 0.128], [0.045, 0.125], [0.086, 0.107], [0.116, 0.070], [0.129, 0.012], [0.127, -0.05], [0.119, -0.105], [0.114, -0.14], [0.121, -0.168]];
    const profBang = [[0.0, 0.128], [0.045, 0.125], [0.086, 0.107], [0.113, 0.072], [0.124, 0.025], [0.123, -0.015], [0.115, -0.048]];
    const profFlip = [[0.0, 0.128], [0.045, 0.125], [0.086, 0.107], [0.117, 0.070], [0.132, 0.012], [0.139, -0.035], [0.156, -0.066]];
    const mk = prof => { const sp = spline3(prof.map(p => [p[0], p[1], 0])); return s => sp(s); };
    const PR = { long: mk(profLong), bang: mk(profBang), flip: mk(profFlip) };
    const surfPt = (prof, az, s, lift = 0) => {
      const [rho, h] = PR[prof](s), sn = Math.sin(az), cs = Math.cos(az);
      const r = rho + lift;
      return [HC[0] + r * sn * 1.0, HC[1] + h + lift * 0.3, HC[2] + r * cs * (cs > 0 ? 0.93 : 1.08) - 0.004];
    };
    const hairUV = (p, u) => [u, (p[1] - 1.24) / 0.36];
    // one lock: a tapered blade following the hair volume from the crown
    const lock = (o) => {
      const { prof = "long", a0, a1 = a0, s0 = 0.05, s1 = 1, w, lift = 0, tipOut = 0, tipSide = 0, thick = 0.4, taper = 0.5 } = o;
      const path = s => {
        const u = lerp(s0, s1, s), az = lerp(a0, a1, Math.pow(s, 1.5)) * DEG;
        const p = surfPt(prof, az, u, lift);
        if (tipOut || tipSide) {
          const k = Math.pow(sstep(0.6, 1, s), 2);
          const out = nrm([Math.sin(az), 0, Math.cos(az)]), sd = [Math.cos(az), 0, -Math.sin(az)];
          return add(add(p, mul(out, tipOut * k)), mul(sd, tipSide * k));
        }
        return p;
      };
      const ref = (s, p) => nrm(sub(p, [HC[0], Math.min(p[1], HC[1] + 0.04), HC[2]]));
      const rad = s => {
        const k = Math.min(1, 0.3 + 2.6 * s) * Math.pow(1 - sstep(taper, 1, s), 0.85);
        const ww = Math.max(0.0006, w * k), th = Math.max(0.0006, Math.min(w * thick, 0.014) * Math.min(1, 0.5 + 2 * s) * Math.pow(1 - sstep(0.62, 1, s), 0.7));
        return [ww, th, th * 0.55];
      };
      const rings = sweepRings(o.pts ? spline3(o.pts) : path, o.pts ? (s => { const r = rad(lerp(0.12, 1, s)); return r; }) : rad, ref, o.M || 16);
      const uo = o.uo ?? 0;
      addTube(G.hair, rings, { N: 10, skin: () => B.head, uv: (p, r, u) => hairUV(p, u + uo), capStart: true, capEnd: o.pts ? o.pts[o.pts.length - 1] : path(1), os: 0.85 });
    };
    const both = (pts, o) => { lock({ ...o, pts }); lock({ ...o, pts: pts.map(q => [-q[0], q[1], q[2]]), uo: (o.uo || 0) + 0.37 }); };
    // under-cap hugging the skull so nothing shows through between locks
    {
      const line = th => { const a = Math.abs(th) / DEG; return a < 40 ? lerp(0.212, 0.196, a / 40) : a < 68 ? lerp(0.196, 0.150, (a - 40) / 28) : a < 84 ? lerp(0.150, 0.085, (a - 68) / 16) : a < 105 ? lerp(0.085, 0.045, (a - 84) / 21) : a < 125 ? lerp(0.045, 0.014, (a - 105) / 20) : 0.014; };
      const Nc = 64, Mc = 16, rows = [];
      for (let i = 0; i <= Mc; i++) {
        const row = [];
        for (let j = 0; j <= Nc; j++) {
          const th = -Math.PI + TAU * (j % Nc) / Nc, hl = line(th), u = i / Mc;
          const h = lerp(0.2565, hl, Math.pow(u, 0.9));
          const nape = sstep(100, 125, Math.abs(th) / DEG);              // at the back the rim stays outside the skin
          const off = lerp(0.011, lerp(-0.004, 0.005, nape), sstep(0.72, 1, u));
          const pp = head.S(th, HY + h, off);
          row.push(G.hair.vert(pp, hairUV(pp, j / Nc * 6), B.head, 0.6));
        }
        rows.push(row);
      }
      for (let i = 0; i < Mc; i++) for (let j = 0; j < Nc; j++) G.hair.quad(rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]);
      const tp = [0, HY + 0.258 + 0.011, 0], top = G.hair.vert(tp, hairUV(tp, 0.5), B.head, 0.6);
      for (let j = 0; j < Nc; j++) G.hair.tri(top, rows[0][j], rows[0][j + 1]);
    }
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // long layer: sides and back down to the shoulders
    const nLong = 15;
    for (let i = 0; i < nLong; i++) {
      const a = lerp(78, 282, i / (nLong - 1)), j = rnd();
      lock({ a0: a, a1: a + (rnd() - 0.5) * 8, s1: 0.93 + 0.07 * j, w: 0.039, lift: (i % 2) * 0.005, tipOut: 0.004 + 0.01 * rnd(), tipSide: (rnd() - 0.5) * 0.02, M: 20, uo: rnd() });
    }
    // side locks in front of the ears
    lock({ a0: 66, a1: 70, s1: 0.90, w: 0.034, lift: 0.004, tipOut: 0.004, tipSide: -0.006, M: 18, uo: 0.3 });
    lock({ a0: -66, a1: -70, s1: 0.92, w: 0.034, lift: 0.004, tipOut: 0.004, tipSide: 0.006, M: 18, uo: 0.7 });
    // flips: shorter outer layer that kicks outwards, bigger on her right
    lock({ prof: "flip", a0: -84, a1: -92, s1: 1.0, w: 0.036, lift: 0.010, tipSide: -0.012, uo: 0.15 });
    lock({ prof: "flip", a0: -108, a1: -112, s1: 0.96, w: 0.036, lift: 0.012, tipSide: -0.008, uo: 0.55 });
    lock({ prof: "flip", a0: -132, a1: -134, s1: 0.9, w: 0.034, lift: 0.010, uo: 0.9 });
    lock({ prof: "flip", a0: 92, a1: 98, s1: 0.78, w: 0.034, lift: 0.006, tipSide: 0.010, uo: 0.4 });
    lock({ prof: "flip", a0: 118, a1: 122, s1: 0.78, w: 0.034, lift: 0.007, uo: 0.05 });
    lock({ prof: "flip", a0: 160, a1: 164, s1: 0.82, w: 0.036, lift: 0.011, uo: 0.65 });
    lock({ prof: "flip", a0: 200, a1: 196, s1: 0.82, w: 0.036, lift: 0.011, uo: 0.25 });
    // bangs: a centre mass and one mass over each eye, with narrow gaps above the inner eye corners
    const CR = [0, 1.567, 0.002];
    const BG = { taper: 0.6, M: 18 };
    lock({ ...BG, pts: [CR, [-0.004, 1.563, 0.062], [-0.010, 1.524, 0.108], [-0.014, 1.468, 0.119], [-0.0126, 1.407, 0.111]], w: 0.034, uo: 0.1 });
    lock({ ...BG, pts: [CR, [0.010, 1.562, 0.064], [0.018, 1.524, 0.108], [0.021, 1.482, 0.116], [0.016, 1.443, 0.113]], w: 0.026, uo: 0.6 });
    lock({ ...BG, pts: [CR, [-0.016, 1.562, 0.062], [-0.030, 1.524, 0.104], [-0.037, 1.486, 0.113], [-0.036, 1.448, 0.110]], w: 0.026, uo: 0.85 });
    lock({ ...BG, pts: [CR, [0.028, 1.561, 0.058], [0.050, 1.522, 0.101], [0.057, 1.470, 0.111], [0.054, 1.413, 0.105]], w: 0.033, uo: 0.35 });
    lock({ ...BG, pts: [CR, [-0.030, 1.561, 0.057], [-0.054, 1.522, 0.099], [-0.062, 1.470, 0.109], [-0.060, 1.410, 0.103]], w: 0.033, uo: 0.5 });
    lock({ ...BG, pts: [CR, [0.044, 1.559, 0.050], [0.078, 1.520, 0.088], [0.087, 1.466, 0.098], [0.082, 1.408, 0.092]], w: 0.033, uo: 0.8 });
    lock({ ...BG, pts: [CR, [-0.045, 1.559, 0.049], [-0.080, 1.520, 0.086], [-0.089, 1.466, 0.096], [-0.085, 1.405, 0.090]], w: 0.033, uo: 0.95 });
    // strands that frame the face: over the outer eye corners, and down along the cheeks
    both([[0.010, 1.567, 0.006], [0.056, 1.553, 0.050], [0.094, 1.516, 0.078], [0.106, 1.462, 0.084], [0.103, 1.414, 0.078], [0.093, 1.372, 0.070]], { w: 0.028, uo: 0.12, M: 18 });
    both([[0.016, 1.567, 0.000], [0.070, 1.551, 0.030], [0.108, 1.510, 0.054], [0.119, 1.452, 0.058], [0.117, 1.390, 0.052], [0.110, 1.335, 0.047], [0.106, 1.296, 0.048]], { w: 0.030, uo: 0.52, M: 20 });

    // the two antenna strands
    const ahoge = pts => {
      const path = spline3(pts);
      addTube(G.hair, sweepRings(path, s => { const r = 0.0042 * (1 - 0.55 * s) * Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.max(0, (s - 0.9) / 0.1), 2))); return [r, r]; }, [0, 0.2, 1], 40),
        { N: 8, skin: () => B.head, uv: () => [0.5, 0.05], capStart: true, capEnd: true, os: 0.5 });
    };
    ahoge([[-0.002, 1.557, 0.004], [-0.022, 1.612, 0.016], [-0.060, 1.655, 0.034], [-0.085, 1.652, 0.050], [-0.112, 1.618, 0.074], [-0.127, 1.565, 0.102], [-0.122, 1.512, 0.124], [-0.098, 1.462, 0.138], [-0.078, 1.440, 0.140]]);
    ahoge([[0.002, 1.557, 0.004], [0.004, 1.614, 0.016], [0.012, 1.658, 0.034], [0.026, 1.648, 0.052], [0.045, 1.605, 0.078], [0.057, 1.550, 0.106], [0.055, 1.495, 0.126], [0.044, 1.452, 0.138], [0.038, 1.434, 0.140]]);

    // red hair clip on her left
    for (const [dy, tilt] of [[0.006, 0.5], [-0.007, -0.35]]) {
      const c = add(surfPt("long", 62 * DEG, 0.585, 0.02), [0, dy, 0]);
      const out = nrm([Math.sin(62 * DEG), 0, Math.cos(62 * DEG)]), sd = [Math.cos(62 * DEG), 0, -Math.sin(62 * DEG)];
      const ax = nrm(add(mul(sd, Math.cos(tilt)), [0, Math.sin(tilt), 0]));
      const path = s => add(c, mul(ax, (s - 0.5) * 0.026));
      addTube(G.red, sweepRings(path, s => { const k = Math.sqrt(Math.max(0.04, 1 - Math.pow(2 * s - 1, 2))); return [0.0052 * k, 0.0035 * k]; }, out, 8), { N: 10, skin: () => B.head, uv: () => [0.5, 0.5], capStart: true, capEnd: true, os: 0.5 });
    }
  }

  // ================================================================ FACE TEXTURE (eyes, brows, mouth, blush)
  const FS = 1024, PXU = FS / FACE.s;                  // pixels per world unit
  const faceCanvas = document.createElement("canvas"); faceCanvas.width = faceCanvas.height = FS;
  const fctx = faceCanvas.getContext("2d");
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace; faceTex.anisotropy = 8;
  const fx = x => (x - FACE.x0) * PXU, fy = y => FS - (y - FACE.y0) * PXU;
  function drawFace(blink, smile) {
    const g = fctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = C.skin[0]; g.fillRect(0, 0, FS, FS);
    // soft shadow the fringe throws on the forehead and temples
    {
      g.fillStyle = "rgba(240,178,158,0.62)";
      g.beginPath(); g.moveTo(0, 0); g.lineTo(FS, 0); g.lineTo(FS, fy(1.36));
      const pts = [[0.105, 1.40], [0.094, 1.418], [0.086, 1.430], [0.066, 1.434], [0.045, 1.438], [0.030, 1.452], [0.016, 1.444], [0.0, 1.432], [-0.012, 1.428], [-0.024, 1.446], [-0.036, 1.452], [-0.05, 1.438], [-0.07, 1.434], [-0.088, 1.430], [-0.096, 1.418], [-0.105, 1.40]];
      for (const [x, y] of pts) g.lineTo(fx(x), fy(y));
      g.lineTo(0, fy(1.36)); g.closePath(); g.fill();
    }
    // blush
    for (const s of [1, -1]) {
      const bx = fx(s * 0.058), by = fy(1.353), r = 0.03 * PXU;
      const gr = g.createRadialGradient(bx, by, 0, bx, by, r);
      const al = 0.30 + 0.22 * smile;
      gr.addColorStop(0, `rgba(255,150,140,${al})`); gr.addColorStop(1, "rgba(255,150,140,0)");
      g.fillStyle = gr; g.save(); g.translate(bx, by); g.scale(1.25, 0.62); g.translate(-bx, -by); g.beginPath(); g.arc(bx, by, r, 0, TAU); g.fill(); g.restore();
      g.strokeStyle = `rgba(232,128,120,${0.55 + 0.25 * smile})`; g.lineWidth = 3; g.lineCap = "round";
      for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(bx + i * 20 + 9, by - 12); g.lineTo(bx + i * 20 - 9, by + 12); g.stroke(); }
    }
    // nose: small shadow tick
    g.strokeStyle = "#d9957c"; g.lineWidth = 4; g.lineCap = "round";
    g.beginPath(); g.moveTo(fx(0.0012), fy(1.3835)); g.quadraticCurveTo(fx(-0.0022), fy(1.379), fx(0.0008), fy(1.3765)); g.stroke();
    // eyes
    const a = 0.0250 * PXU, b = 0.0315 * PXU;
    for (const s of [1, -1]) {
      g.save(); g.translate(fx(s * 0.0605), fy(1.3915)); g.scale(s, 1);   // local +x = outer side
      const squint = 0.14 * smile;
      const up = x => -b * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x / a), 3.0)), 1 / 3.0) * (1 - 0.05 * smile) + 0.07 * b * (x / a);
      const lo = x => b * (1 - squint) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x / a), 2.3)), 1 / 2.3) + 0.07 * b * (x / a);
      const shut = x => b * (0.50 - 0.26 * Math.pow(x / a, 2)) + 0.07 * b * (x / a);
      const cl = sstep(0.55, 1, blink);
      const lid = x => lerp(up(x), shut(x), blink);
      const low = x => lerp(lo(x), shut(x), cl);
      const xs = linspace(-a, a, 41);
      const open = 1 - blink;
      if (open > 0.02) {
        g.save();
        g.beginPath(); xs.forEach((x, i) => i ? g.lineTo(x, lid(x)) : g.moveTo(x, lid(x)));
        for (let i = xs.length - 1; i >= 0; i--) g.lineTo(xs[i], Math.max(lid(xs[i]), low(xs[i])));
        g.closePath(); g.clip();
        // white with a soft shadow under the lid
        const wg = g.createLinearGradient(0, -b, 0, b);
        wg.addColorStop(0, "#b9b0c6"); wg.addColorStop(0.32, "#f3eef2"); wg.addColorStop(1, "#ffffff");
        g.fillStyle = wg; g.fillRect(-a * 1.2, -b * 1.2, a * 2.4, b * 2.4);
        // iris
        const icx = -0.04 * a, icy = 0.05 * b, irx = 0.80 * a, iry = 0.97 * b;
        const ig = g.createLinearGradient(0, icy - iry, 0, icy + iry);
        ig.addColorStop(0, "#2a0a04"); ig.addColorStop(0.36, "#4f1a0a"); ig.addColorStop(0.62, "#7c3410"); ig.addColorStop(0.84, "#b5611a"); ig.addColorStop(1, "#e8982f");
        g.fillStyle = ig; g.beginPath(); g.ellipse(icx, icy, irx, iry, 0, 0, TAU); g.fill();
        // lower glow
        const gg = g.createRadialGradient(icx, icy + iry * 0.62, 0, icx, icy + iry * 0.62, irx * 0.95);
        gg.addColorStop(0, "rgba(255,186,84,0.75)"); gg.addColorStop(0.7, "rgba(240,150,60,0.12)"); gg.addColorStop(1, "rgba(240,150,60,0)");
        g.fillStyle = gg; g.beginPath(); g.ellipse(icx, icy, irx, iry, 0, 0, TAU); g.fill();
        // pupil
        g.fillStyle = "#2a0a05"; g.beginPath(); g.ellipse(icx, icy - 0.02 * b, irx * 0.40, iry * 0.43, 0, 0, TAU); g.fill();
        // iris rim
        g.strokeStyle = "#2a0a05"; g.lineWidth = a * 0.085; g.beginPath(); g.ellipse(icx, icy, irx, iry, 0, 0, TAU); g.stroke();
        // lid shadow over the top of the iris
        const sg = g.createLinearGradient(0, -b, 0, -b * 0.2);
        sg.addColorStop(0, "rgba(20,4,2,0.75)"); sg.addColorStop(1, "rgba(20,4,2,0)");
        g.fillStyle = sg; g.fillRect(-a, -b, 2 * a, b);
        // highlights (same side on both eyes: light from the viewer's upper right)
        g.fillStyle = "#ffffff";
        const hx = s * 0.36 * a;
        g.beginPath(); g.ellipse(hx, -0.47 * b, 0.21 * a, 0.135 * b, -0.35 * s, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(-s * 0.36 * a, 0.50 * b, 0.10 * a, 0.075 * b, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(-s * 0.10 * a, 0.68 * b, 0.055 * a, 0.04 * b, 0, 0, TAU); g.fill();
        g.restore();
      }
      // upper lash: thick band that follows the lid, with a flick at the outer corner
      const lash = "#3a1510";
      g.fillStyle = lash; g.beginPath();
      const th = x => b * (0.105 + 0.06 * Math.pow(Math.max(0, x / a), 2) + 0.035 * (1 - Math.abs(x / a))) * lerp(1, 0.75, blink);
      const xl = linspace(-a * 1.04, a * 1.10, 45), lidx = x => lid(clamp(x, -a, a));
      xl.forEach((x, i) => { const y = lidx(x) - th(x); i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.lineTo(a * 1.22, lidx(a) + 0.10 * b * open + 0.02 * b);
      for (let i = xl.length - 1; i >= 0; i--) g.lineTo(xl[i], lidx(xl[i]) + (xl[i] > a * 0.9 ? 0.02 * b : 0));
      g.closePath(); g.fill();
      // side lines of the eye and the lower lash
      g.strokeStyle = lash; g.lineCap = "round"; g.lineWidth = a * 0.06 * open + 0.5;
      if (open > 0.05) {
        g.beginPath(); for (let i = 0; i <= 12; i++) { const x = lerp(a * 0.45, a, i / 12); const y = low(x); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
        g.lineWidth = a * 0.04; g.strokeStyle = "#6b3323";
        g.beginPath(); for (let i = 0; i <= 12; i++) { const x = lerp(-a * 0.55, a * 0.45, i / 12); i ? g.lineTo(x, low(x)) : g.moveTo(x, low(x)); } g.stroke();
      }
      // eyelid crease
      g.strokeStyle = "rgba(190,118,96,0.9)"; g.lineWidth = 3;
      g.beginPath(); for (let i = 0; i <= 16; i++) { const x = lerp(-a * 0.7, a * 0.95, i / 16); const y = lerp(up(x) - b * 0.2, lid(x) - b * 0.17, blink); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      // eyebrow
      g.strokeStyle = "#8a4636"; g.lineWidth = 6.5;
      const by = -b * 1.62 - 0.04 * b * smile;
      g.beginPath(); g.moveTo(-a * 0.75, by + b * 0.05); g.quadraticCurveTo(a * 0.1, by - b * 0.13, a * 1.0, by + b * 0.12); g.stroke();
      g.restore();
    }
    // mouth
    {
      const mx = fx(0), my = fy(1.3445);
      const hw = lerp(0.0056, 0.0165, smile) * PXU, rise = 0.0030 * smile * PXU, sag = lerp(0.0008, 0.0034, smile) * PXU;
      const openA = sstep(0.3, 1, smile), depth = openA * 0.0125 * PXU;
      g.lineCap = "round"; g.lineJoin = "round";
      if (openA > 0.01) {
        const mp = new Path2D();
        mp.moveTo(mx - hw, my - rise); mp.quadraticCurveTo(mx, my + sag * 2 - rise, mx + hw, my - rise);
        mp.bezierCurveTo(mx + hw * 0.8, my + depth * 1.25, mx - hw * 0.8, my + depth * 1.25, mx - hw, my - rise); mp.closePath();
        g.fillStyle = "#a23a42"; g.fill(mp);
        g.save(); g.clip(mp); g.fillStyle = "#ee8a84"; g.beginPath(); g.ellipse(mx, my + depth * 1.12, hw * 0.62, depth * 0.40, 0, 0, TAU); g.fill(); g.restore();
        g.strokeStyle = "#8a3a34"; g.lineWidth = 4.5; g.stroke(mp);
      } else {
        g.strokeStyle = "#b25f4c"; g.lineWidth = 4.5;
        g.beginPath(); g.moveTo(mx - hw, my - rise); g.quadraticCurveTo(mx, my + sag * 2 - rise, mx + hw, my - rise); g.stroke();
      }
    }
    faceTex.needsUpdate = true;
  }
  drawFace(0, 0);

  // ================================================================ materials + meshes
  const trimTex = canvasTex(64, 256, (g, w, h) => {
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
    g.fillStyle = C.red[0];
    const band = (u0, v0, v1) => g.fillRect(u0 * w, (1 - v1) * h, w / 2, (v1 - v0) * h);
    band(0, 0.0035 / 0.041, 0.0085 / 0.041); band(0, 0.0115 / 0.041, 0.0165 / 0.041);   // collar stripes
    band(0.5, -0.1, 0.25); band(0.5, 0.33, 0.49);                                         // cuff bands
  });
  const hairTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = C.hair[0]; g.fillRect(0, 0, w, h);
    let sd = 11; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let i = 0; i < 46; i++) {
      const x = rn() * w, ww = 6 + rn() * 34, dark = rn() < 0.55;
      g.fillStyle = dark ? `rgba(104,44,40,${0.10 + 0.22 * rn()})` : `rgba(226,150,118,${0.10 + 0.20 * rn()})`;
      g.fillRect(x, 0, ww, h); if (x + ww > w) g.fillRect(x - w, 0, ww, h);
    }
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(86,34,32,${0.15 + 0.2 * rn()})`; g.fillRect(rn() * w, 0, 1.5 + rn() * 2, h); }
    // highlight band around the crown (v is world height)
    const vy = y => (1 - (y - 1.24) / 0.36) * h;
    g.fillStyle = "rgba(232,160,126,0.55)"; g.beginPath();
    const n = 40, top = [], bot = [];
    for (let i = 0; i <= n; i++) { const k = i % 2; top.push([i / n * w, vy(1.532 + (k ? 0.012 : -0.002) + rn() * 0.006)]); bot.push([i / n * w, vy(1.512 - (k ? -0.003 : 0.012) - rn() * 0.006)]); }
    top.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); bot.reverse().forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill();
  });
  hairTex.wrapS = THREE.RepeatWrapping;
  const skirtTex = canvasTex(8, 4, (g, w, h) => { g.fillStyle = C.navy[0]; g.fillRect(0, 0, w, h); g.fillStyle = "#333c75"; g.fillRect(w / 2, 0, w / 2, h); });
  skirtTex.magFilter = skirtTex.minFilter = THREE.NearestFilter; skirtTex.generateMipmaps = false;
  const MATS = {
    skin: [toon(...C.skin), "#8a4a3c"], face: [noShadow(toon(C.skin[0], C.skin[1], faceTex)), "#8a4a3c"], hair: [toon(C.hair[0], C.hair[1], hairTex), "#3b1917"],
    jacket: [toon(C.cream[0], C.cream[1], jacketTex), "#8a6238"], trim: [toon(C.white[0], C.white[1], trimTex), "#6f6a82"],
    navy: [toon(...C.navy), "#151936"], skirt: [toon(C.navy[0], C.navy[1], skirtTex), "#151936"], shoe: [toon(...C.shoe), "#2a1211"], sole: [toon(...C.sole), "#1c0d0c"], red: [toon(...C.red), "#5c1626"],
  };
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const ident = new THREE.Matrix4(), SM = shadowMats();
  for (const k of Object.keys(G)) {
    if (!G[k].I.length) continue;
    const geo = G[k].build();
    const mesh = new THREE.SkinnedMesh(geo, MATS[k][0]); mesh.name = k;
    mesh.bind(skeleton, ident); mesh.customDepthMaterial = SM.depth; root.add(mesh);
    const ol = new THREE.SkinnedMesh(geo, outlineMat(MATS[k][1], 0.0034)); ol.name = k + "_outline";
    ol.bind(skeleton, ident); ol.customDepthMaterial = SM.none; root.add(ol);
  }

  // ================================================================ expression hook
  let lastB = -1, lastS = -1;
  root.userData.face = ({ blink = 0, smile = 0 } = {}) => {
    const b = Math.round(clamp(blink) * 12) / 12, s = Math.round(clamp(smile) * 16) / 16;
    if (b === lastB && s === lastS) return;
    lastB = b; lastS = s;
    drawFace(b, s);
  };
  return root;
}
