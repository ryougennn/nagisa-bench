import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// ---------------------------------------------------------------------------
// Anime schoolgirl character: chestnut bob with two antenna strands, amber
// eyes, cream sailor cardigan with white/red-striped collar & cuffs, navy
// scarf and pleated skirt, knee-high white socks and brown loafers.
// Built entirely in code. Faces +z, feet at y = 0, about 1.6 units tall.
// ---------------------------------------------------------------------------

function buildCharacter() {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  const character = new THREE.Group();
  character.name = "character";
  const rig = new THREE.Group();
  rig.name = "rig";
  character.add(rig);

  // outline / decal helper meshes must not cast shadows (the stage turns
  // castShadow on for every mesh after build, so make the flags read-only)
  function noShadow(obj) {
    for (const k of ["castShadow", "receiveShadow"]) {
      Object.defineProperty(obj, k, { get: () => false, set: () => {}, configurable: true });
    }
    return obj;
  }

  // -------------------------------------------------------------------------
  // Materials & shared textures
  // -------------------------------------------------------------------------
  const gradData = new Uint8Array([126, 180, 222, 248]);
  const gradientMap = new THREE.DataTexture(gradData, gradData.length, 1, THREE.RedFormat);
  gradientMap.minFilter = THREE.NearestFilter;
  gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;

  const toon = (color, opts = {}) =>
    new THREE.MeshToonMaterial({ color, gradientMap, ...opts });
  const flat = (color, opts = {}) =>
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, ...opts });

  const OUT_COL = 0x2c1a15;
  const OUT_SKIN = 0x5c3326;

  // Canvas texture helper: vertical stripes in UV space (v=0 bottom, v=1 top)
  function stripeTexture(width, height, bands, base = "#f7f4ee") {
    const cv = document.createElement("canvas");
    cv.width = width; cv.height = height;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = base; ctx.fillRect(0, 0, width, height);
    for (const [v0, v1, col] of bands) {
      const y0 = Math.round((1 - v1) * height);
      const y1 = Math.round((1 - v0) * height);
      ctx.fillStyle = col;
      ctx.fillRect(0, y0, width, y1 - y0);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  const RED = "#b52f3f";
  const WHITE_CLOTH = "#f7f4ee";
  const collarTex = stripeTexture(256, 256, [
    [0.00, 0.72, WHITE_CLOTH],
    [0.72, 0.80, RED],
    [0.80, 0.85, WHITE_CLOTH],
    [0.85, 0.93, RED],
    [0.93, 1.00, WHITE_CLOTH],
  ]);
  const cuffTex = stripeTexture(128, 256, [
    [0.00, 0.035, WHITE_CLOTH],
    [0.035, 0.29, RED],
    [0.29, 0.36, WHITE_CLOTH],
    [0.36, 0.62, RED],
    [0.62, 1.00, WHITE_CLOTH],
  ]);

  const skinMat = toon(0xfbe0ca, { emissive: 0x8f4c35, emissiveIntensity: 0.52 });
  const hairBase = new THREE.Color(0x874834);
  const hairMat = toon(0xffffff, { vertexColors: true });
  const jacketMat = toon(0xf2dcae);
  const jacketDarkMat = toon(0xe3c792);
  const pocketMat = toon(0xe9cf9c);
  const buttonMat = toon(0xf7f5ed);
  const collarMat = toon(0xffffff, { map: collarTex, side: THREE.DoubleSide });
  const cuffMat = toon(0xffffff, { map: cuffTex, side: THREE.DoubleSide });
  const scarfMat = toon(0x2c3a6a, { side: THREE.DoubleSide });
  const scarfDarkMat = toon(0x24315c);
  const skirtMat = toon(0x33427a, { side: THREE.DoubleSide });
  const sockMat = toon(0xf3f1ee);
  const shoeMat = toon(0x744331);
  const soleMat = toon(0x33201a);
  const strapMat = toon(0x8a543e);
  const clipMat = toon(0xcf3348);

  // outline materials (inverted hull via normal inflation)
  const outlineCache = new Map();
  function outlineMat(thickness, color) {
    const key = thickness.toFixed(4) + ":" + color;
    if (outlineCache.has(key)) return outlineCache.get(key);
    const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uOutlineThickness = { value: thickness };
      shader.vertexShader =
        "uniform float uOutlineThickness;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n\ttransformed += normalize(normal) * uOutlineThickness;"
        );
    };
    m.customProgramCacheKey = () => "outline";
    outlineCache.set(key, m);
    return m;
  }

  // -------------------------------------------------------------------------
  // Bones
  // -------------------------------------------------------------------------
  const boneDefs = [
    ["hips", null, [0, 0.82, 0]],
    ["spine", "hips", [0, 0.95, 0]],
    ["chest", "spine", [0, 1.10, 0]],
    ["neck", "chest", [0, 1.30, 0]],
    ["head", "neck", [0, 1.335, 0]],
    ["leftShoulder", "chest", [0.042, 1.248, 0]],
    ["leftUpperArm", "leftShoulder", [0.126, 1.235, 0]],
    ["leftLowerArm", "leftUpperArm", [0.195, 1.000, 0]],
    ["leftHand", "leftLowerArm", [0.232, 0.790, 0]],
    ["rightShoulder", "chest", [-0.042, 1.248, 0]],
    ["rightUpperArm", "rightShoulder", [-0.126, 1.235, 0]],
    ["rightLowerArm", "rightUpperArm", [-0.195, 1.000, 0]],
    ["rightHand", "rightLowerArm", [-0.232, 0.790, 0]],
    ["leftUpperLeg", "hips", [0.072, 0.80, 0]],
    ["leftLowerLeg", "leftUpperLeg", [0.077, 0.48, 0]],
    ["leftFoot", "leftLowerLeg", [0.086, 0.085, 0]],
    ["rightUpperLeg", "hips", [-0.072, 0.80, 0]],
    ["rightLowerLeg", "rightUpperLeg", [-0.077, 0.48, 0]],
    ["rightFoot", "rightLowerLeg", [-0.086, 0.085, 0]],
  ];
  const boneMap = {};
  const restPos = {};
  const boneList = [];
  for (const [name, parent, wp] of boneDefs) {
    const b = new THREE.Bone();
    b.name = name;
    const w = V3(wp[0], wp[1], wp[2]);
    restPos[name] = w.clone();
    if (parent) {
      const p = restPos[parent];
      b.position.set(w.x - p.x, w.y - p.y, w.z - p.z);
      boneMap[parent].add(b);
    } else {
      b.position.copy(w);
      rig.add(b);
    }
    boneMap[name] = b;
    boneList.push(b);
  }
  const boneIndex = {};
  boneList.forEach((b, i) => (boneIndex[b.name] = i));
  character.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);
  skeleton.calculateInverses();

  // -------------------------------------------------------------------------
  // Geometry helpers
  // -------------------------------------------------------------------------
  function loftGeometry(rings, radialSegments = 28, opts = {}) {
    const { capBottom = true, capTop = true } = opts;
    const n = rings.length, R = radialSegments;
    const pos = [], uvs = [], idx = [];
    for (let j = 0; j < n; j++) {
      const r = rings[j];
      for (let i = 0; i < R; i++) {
        const a = (i / R) * TAU;
        pos.push((r.cx || 0) + r.rx * Math.sin(a), r.y, (r.cz || 0) + r.rz * Math.cos(a));
        uvs.push(i / R, n > 1 ? j / (n - 1) : 0);
      }
    }
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < R; i++) {
        const i2 = (i + 1) % R;
        const a = j * R + i, b = j * R + i2, c = (j + 1) * R + i, d = (j + 1) * R + i2;
        idx.push(a, b, c, b, d, c);
      }
    }
    if (capBottom) {
      const r = rings[0];
      const ci = pos.length / 3;
      pos.push(r.cx || 0, r.y, r.cz || 0); uvs.push(0.5, 0);
      for (let i = 0; i < R; i++) idx.push(ci, (i + 1) % R, i);
    }
    if (capTop) {
      const r = rings[n - 1];
      const ci = pos.length / 3;
      const base = (n - 1) * R;
      pos.push(r.cx || 0, r.y, r.cz || 0); uvs.push(0.5, 1);
      for (let i = 0; i < R; i++) idx.push(ci, base + i, base + ((i + 1) % R));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // loft along z axis, cross-section in XY: x=cx+rx*cos(a), y=cy+ry*sin(a)
  function loftZGeometry(rings, radialSegments = 24) {
    const n = rings.length, R = radialSegments;
    const pos = [], uvs = [], idx = [];
    for (let j = 0; j < n; j++) {
      const r = rings[j];
      for (let i = 0; i < R; i++) {
        const a = (i / R) * TAU;
        pos.push((r.cx || 0) + r.rx * Math.cos(a), r.cy + r.ry * Math.sin(a), r.z);
        uvs.push(i / R, j / (n - 1));
      }
    }
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < R; i++) {
        const i2 = (i + 1) % R;
        const a = j * R + i, b = j * R + i2, c = (j + 1) * R + i, d = (j + 1) * R + i2;
        idx.push(a, b, c, b, d, c);
      }
    }
    // heel cap (z min) faces -z
    {
      const r = rings[0];
      const ci = pos.length / 3;
      pos.push(r.cx || 0, r.cy, r.z); uvs.push(0.5, 0);
      for (let i = 0; i < R; i++) idx.push(ci, (i + 1) % R, i);
    }
    // toe cap (z max) faces +z
    {
      const r = rings[n - 1];
      const ci = pos.length / 3;
      const base = (n - 1) * R;
      pos.push(r.cx || 0, r.cy, r.z); uvs.push(0.5, 1);
      for (let i = 0; i < R; i++) idx.push(ci, base + i, base + ((i + 1) % R));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function ellipsoidGeometry(rx, ry, rz, ws = 24, hs = 18) {
    const g = new THREE.SphereGeometry(1, ws, hs);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, p.getX(i) * rx, p.getY(i) * ry, p.getZ(i) * rz);
    }
    g.computeVertexNormals();
    return g;
  }

  function prismGeometry(outlineXZ, y0, y1) {
    const shape = new THREE.Shape();
    outlineXZ.forEach(([x, z], i) => (i ? shape.lineTo(x, z) : shape.moveTo(x, z)));
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, steps: 1 });
    // (sx, sy, sz) -> (sx, -sz + y1, sy)
    g.applyMatrix4(new THREE.Matrix4().set(
      1, 0, 0, 0,
      0, 0, -1, y1,
      0, 1, 0, 0,
      0, 0, 0, 1
    ));
    g.computeVertexNormals();
    return g;
  }

  // Hair strand / tube along a Catmull-Rom curve.
  function makeStrand(pts, opts = {}) {
    const {
      width = 0.02, thick = 0.01, radial = 9, segments = 16,
      centerRef = V3(0, 0.132, -0.004),
      widthProfile = null, thickProfile = null,
      colorFactor = null, curveType = "centripetal",
    } = opts;
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => Array.isArray(p) ? V3(p[0], p[1], p[2]) : V3(p.x, p.y, p.z)), false, curveType, 0.5);
    const defaultProfile = (t) =>
      Math.pow(Math.max(0, 1 - t), 0.62) * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, t * 1.5)));
    const wp = widthProfile || defaultProfile;
    const tp = thickProfile || widthProfile || defaultProfile;
    const cf = colorFactor || ((t) => 0.76 + 0.42 * Math.sin(Math.PI * Math.pow(clamp(t, 0, 1), 0.72)));

    const pos = [], col = [], idx = [];
    const N = segments;
    const tmpT = V3(), tmpN = V3(), tmpB = V3(), tmpR = V3();
    for (let i = 0; i < N; i++) {
      const t = i / N;
      const P = curve.getPoint(t);
      curve.getTangent(t, tmpT).normalize();
      tmpR.subVectors(P, centerRef);
      tmpN.copy(tmpR).addScaledVector(tmpT, -tmpR.dot(tmpT));
      if (tmpN.lengthSq() < 1e-8) tmpN.set(0, 0, 1).addScaledVector(tmpT, -tmpT.z);
      tmpN.normalize();
      tmpB.crossVectors(tmpT, tmpN).normalize();
      const w = width * wp(t), th = thick * tp(t);
      const f = cf(t);
      const c = hairBase.clone().multiplyScalar(f);
      for (let k = 0; k < radial; k++) {
        const a = (k / radial) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        pos.push(
          P.x + tmpB.x * w * ca + tmpN.x * th * sa,
          P.y + tmpB.y * w * ca + tmpN.y * th * sa,
          P.z + tmpB.z * w * ca + tmpN.z * th * sa
        );
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < N - 1; i++) {
      for (let k = 0; k < radial; k++) {
        const k2 = (k + 1) % radial;
        const a = i * radial + k, b = (i + 1) * radial + k, c = i * radial + k2, d = (i + 1) * radial + k2;
        idx.push(a, b, c, b, d, c);
      }
    }
    // tip
    {
      const P = curve.getPoint(1);
      const f = cf(1);
      const c = hairBase.clone().multiplyScalar(f);
      const ti = pos.length / 3;
      pos.push(P.x, P.y, P.z); col.push(c.r, c.g, c.b);
      const base = (N - 1) * radial;
      for (let k = 0; k < radial; k++) idx.push(base + k, ti, base + ((k + 1) % radial));
    }
    // root cap
    {
      const P = curve.getPoint(0);
      const f = cf(0);
      const c = hairBase.clone().multiplyScalar(f);
      const ri = pos.length / 3;
      pos.push(P.x, P.y, P.z); col.push(c.r, c.g, c.b);
      for (let k = 0; k < radial; k++) idx.push(ri, (k + 1) % radial, k);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // -------------------------------------------------------------------------
  // Skinning helpers
  // -------------------------------------------------------------------------
  function setSkinWeights(geometry, weightFn) {
    const pos = geometry.attributes.position;
    const count = pos.count;
    const si = new Uint16Array(count * 4);
    const sw = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const w = weightFn(pos.getX(i), pos.getY(i), pos.getZ(i));
      const entries = Object.entries(w)
        .filter(([, v]) => v > 1e-4)
        .map(([k, v]) => [boneIndex[k], v])
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);
      let sum = entries.reduce((a, e) => a + e[1], 0) || 1;
      for (let j = 0; j < 4; j++) {
        if (j < entries.length) {
          si[i * 4 + j] = entries[j][0];
          sw[i * 4 + j] = entries[j][1] / sum;
        }
      }
    }
    geometry.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
    geometry.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
    return geometry;
  }

  function makeSkinned(geometry, material, weightFn, outline = null, name = "") {
    setSkinWeights(geometry, weightFn);
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.bind(skeleton, new THREE.Matrix4());
    character.add(mesh);
    if (outline) {
      const om = new THREE.SkinnedMesh(geometry, outlineMat(outline.thickness, outline.color));
      om.frustumCulled = false;
      om.bind(skeleton, new THREE.Matrix4());
      om.name = name + "_outline";
      noShadow(om);
      character.add(om);
    }
    return mesh;
  }

  function addToBone(boneName, geometry, material, outline = null, opts = {}) {
    const parent = boneMap[boneName];
    const mesh = new THREE.Mesh(geometry, material);
    if (opts.worldOffset) {
      const bp = restPos[boneName];
      mesh.position.set(-bp.x, -bp.y, -bp.z);
    }
    parent.add(mesh);
    if (outline) {
      const om = new THREE.Mesh(geometry, outlineMat(outline.thickness, outline.color));
      om.position.copy(mesh.position);
      noShadow(om);
      parent.add(om);
    }
    return mesh;
  }

  // -------------------------------------------------------------------------
  // Torso / jacket
  // -------------------------------------------------------------------------
  const torsoProfile = [
    { y: 0.800, rx: 0.148, rz: 0.108, cz: 0.002 },
    { y: 0.828, rx: 0.147, rz: 0.107, cz: 0.002 },
    { y: 0.868, rx: 0.141, rz: 0.100, cz: 0.001 },
    { y: 0.915, rx: 0.128, rz: 0.093, cz: 0.000 },
    { y: 0.965, rx: 0.112, rz: 0.086, cz: 0.000 },
    { y: 1.015, rx: 0.101, rz: 0.081, cz: 0.001 },
    { y: 1.065, rx: 0.102, rz: 0.083, cz: 0.002 },
    { y: 1.115, rx: 0.113, rz: 0.092, cz: 0.005 },
    { y: 1.155, rx: 0.119, rz: 0.095, cz: 0.006 },
    { y: 1.195, rx: 0.122, rz: 0.089, cz: 0.003 },
    { y: 1.235, rx: 0.114, rz: 0.078, cz: 0.000 },
    { y: 1.262, rx: 0.096, rz: 0.067, cz: -0.002 },
    { y: 1.282, rx: 0.070, rz: 0.053, cz: -0.003 },
    { y: 1.290, rx: 0.049, rz: 0.041, cz: -0.004 },
  ];
  function torsoAt(y) {
    const P = torsoProfile;
    if (y <= P[0].y) return { ...P[0], y };
    if (y >= P[P.length - 1].y) return { ...P[P.length - 1], y };
    for (let i = 0; i < P.length - 1; i++) {
      if (y <= P[i + 1].y) {
        const t = (y - P[i].y) / (P[i + 1].y - P[i].y);
        return {
          y,
          rx: lerp(P[i].rx, P[i + 1].rx, t),
          rz: lerp(P[i].rz, P[i + 1].rz, t),
          cz: lerp(P[i].cz, P[i + 1].cz, t),
        };
      }
    }
    return { ...P[P.length - 1], y };
  }
  function torsoFrontZ(x, y) {
    const p = torsoAt(y);
    const q = 1 - Math.pow(x / p.rx, 2);
    return p.cz + p.rz * Math.sqrt(Math.max(0.0001, q));
  }
  function torsoFrontNormal(x, y) {
    const e = 0.002;
    const zx = (torsoFrontZ(x + e, y) - torsoFrontZ(x - e, y)) / (2 * e);
    const zy = (torsoFrontZ(x, y + e) - torsoFrontZ(x, y - e)) / (2 * e);
    return V3(-zx, -zy, 1).normalize();
  }
  function densifyProfile(P, sub = 3) {
    const out = [];
    const prop = (i, key) => P[clamp(i, 0, P.length - 1)][key];
    for (let i = 0; i < P.length - 1; i++) {
      for (let k = 0; k < sub; k++) {
        const t = k / sub;
        const cat = (p0, p1, p2, p3) =>
          0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
        out.push({
          y: lerp(P[i].y, P[i + 1].y, t),
          rx: cat(prop(i - 1, "rx"), prop(i, "rx"), prop(i + 1, "rx"), prop(i + 2, "rx")),
          rz: cat(prop(i - 1, "rz"), prop(i, "rz"), prop(i + 1, "rz"), prop(i + 2, "rz")),
          cz: cat(prop(i - 1, "cz"), prop(i, "cz"), prop(i + 1, "cz"), prop(i + 2, "cz")),
        });
      }
    }
    out.push({ ...P[P.length - 1] });
    return out;
  }
  function torsoWeights(y) {
    if (y <= 0.855) return { hips: 1 };
    if (y <= 1.00) {
      const t = sstep(0.855, 1.00, y);
      return { hips: 1 - t, spine: t };
    }
    if (y <= 1.145) {
      const t = sstep(1.00, 1.145, y);
      return { spine: 1 - t, chest: t };
    }
    return { chest: 1 };
  }

  {
    const rings = densifyProfile(torsoProfile, 3);
    const g = loftGeometry(rings, 40);
    makeSkinned(g, jacketMat, (x, y) => torsoWeights(y), { thickness: 0.005, color: OUT_COL }, "jacket");
  }

  // front placket seam line
  {
    const pos = [], idx = [];
    const rows = 26;
    for (let j = 0; j < rows; j++) {
      const y = lerp(0.806, 1.175, j / (rows - 1));
      for (let k = 0; k < 2; k++) {
        const x = k === 0 ? -0.0022 : 0.0022;
        pos.push(x, y, torsoFrontZ(x, y) + 0.002);
      }
    }
    for (let j = 0; j < rows - 1; j++) {
      const a = j * 2, b = j * 2 + 1, c = (j + 1) * 2, d = (j + 1) * 2 + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    noShadow(makeSkinned(g, flat(0xdec28d), (x, y) => torsoWeights(y), null, "placket"));
  }

  // buttons
  {
    const parts = [];
    const ys = [1.140, 1.066, 0.992, 0.918];
    for (const y of ys) {
      const g = ellipsoidGeometry(0.0115, 0.0115, 0.006, 16, 12);
      const z = torsoFrontZ(0, y) + 0.006;
      g.translate(0, y, z);
      parts.push(g);
    }
    const g = mergeGeometries(parts, false);
    makeSkinned(g, buttonMat, (x, y) => torsoWeights(y), { thickness: 0.0022, color: 0x6f6252 }, "buttons");
  }

  // pockets
  {
    const parts = [];
    for (const sx of [-1, 1]) {
      const cx = sx * 0.083, cy = 0.893;
      const p0 = V3(cx, cy, torsoFrontZ(cx, cy));
      const n = torsoFrontNormal(cx, cy);
      const right = V3().crossVectors(V3(0, 1, 0), n).normalize();
      const up = V3().crossVectors(n, right).normalize();
      const w = 0.025, h = 0.0065, r = 0.004;
      // rounded rectangle outline as fan
      const pts = [];
      const corners = [
        [w - r, h - r, 0], [-(w - r), h - r, Math.PI / 2],
        [-(w - r), -(h - r), Math.PI], [w - r, -(h - r), Math.PI * 1.5],
      ];
      for (const [ox, oy, a0] of corners) {
        for (let k = 0; k <= 3; k++) {
          const a = a0 + (k / 3) * (Math.PI / 2);
          pts.push([ox + Math.cos(a) * r, oy + Math.sin(a) * r]);
        }
      }
      const pos = [], idx = [];
      const addP = (u, v) => {
        const q = p0.clone().addScaledVector(right, u).addScaledVector(up, v).addScaledVector(n, 0.0028);
        pos.push(q.x, q.y, q.z);
      };
      addP(0, 0);
      for (const [u, v] of pts) addP(u, v);
      const np = pts.length;
      for (let i = 0; i < np; i++) idx.push(0, 1 + i, 1 + ((i + 1) % np));
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      parts.push(g);
    }
    const merged = mergeGeometries(parts, false);
    makeSkinned(merged, pocketMat, (x, y) => torsoWeights(y), { thickness: 0.0018, color: 0x8c6e4a }, "pockets");
  }

  // Emblem on left chest: canvas drawn shield
  {
    const cv = document.createElement("canvas");
    cv.width = 160; cv.height = 200;
    const ctx = cv.getContext("2d");
    const shield = (inset) => {
      ctx.beginPath();
      ctx.moveTo(80, 12 + inset * 1.2);
      ctx.bezierCurveTo(106 - inset * 0.4, 30 + inset, 130 - inset * 0.6, 30 + inset, 142 - inset, 42 + inset);
      ctx.lineTo(142 - inset, 104);
      ctx.bezierCurveTo(142 - inset, 142 + inset, 112, 172 - inset, 80, 190 - inset * 1.4);
      ctx.bezierCurveTo(48, 172 - inset, 18 + inset, 142 + inset, 18 + inset, 104);
      ctx.lineTo(18 + inset, 42 + inset);
      ctx.bezierCurveTo(30 + inset * 0.6, 30 + inset, 54 + inset * 0.4, 30 + inset, 80, 12 + inset * 1.2);
      ctx.closePath();
    };
    // outer gold border and navy field
    shield(0); ctx.fillStyle = "#d9ad45"; ctx.fill();
    shield(7); ctx.fillStyle = "#1d2a5e"; ctx.fill();
    shield(12); ctx.strokeStyle = "#e6c15a"; ctx.lineWidth = 2.5; ctx.stroke();
    // central cross fleur
    ctx.fillStyle = "#f4efe0";
    ctx.beginPath();
    ctx.moveTo(74, 46); ctx.lineTo(86, 46); ctx.lineTo(86, 84); ctx.lineTo(112, 84);
    ctx.lineTo(112, 96); ctx.lineTo(86, 96); ctx.lineTo(86, 132); ctx.lineTo(72, 148);
    ctx.lineTo(72, 96); ctx.lineTo(48, 96); ctx.lineTo(48, 84); ctx.lineTo(72, 84);
    ctx.closePath(); ctx.fill();
    // flare/star around cross
    ctx.fillStyle = "#e6b84a";
    for (const [x, y] of [[80, 44], [116, 90], [44, 90], [80, 140]]) {
      ctx.beginPath();
      ctx.moveTo(x, y - 9); ctx.lineTo(x + 7, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 7, y);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(76, 52, 8, 74);
    ctx.fillRect(58, 86, 44, 8);
    // red ribbon at bottom
    ctx.fillStyle = "#c33a44";
    ctx.beginPath();
    ctx.moveTo(44, 140); ctx.quadraticCurveTo(80, 154, 116, 140);
    ctx.lineTo(112, 160); ctx.quadraticCurveTo(80, 172, 48, 160);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e6c15a";
    ctx.fillRect(66, 146, 28, 4);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.15, side: THREE.DoubleSide });

    const cx = 0.082, cy = 1.112;
    const p0 = V3(cx, cy, torsoFrontZ(cx, cy));
    const n = torsoFrontNormal(cx, cy);
    const right = V3().crossVectors(V3(0, 1, 0), n).normalize();
    const up = V3().crossVectors(n, right).normalize();
    const w = 0.060, h = 0.075;
    const pos = [], uv = [], idx = [];
    // slightly wrap by using 3x2 grid
    for (let j = 0; j <= 2; j++) {
      for (let i = 0; i <= 2; i++) {
        const u = (i / 2 - 0.5) * w, v = (j / 2 - 0.5) * h;
        // compute z from torso surface at world x,y for better wrap
        const qx = cx + right.x * u + up.x * v;
        const qy = cy + right.y * u + up.y * v;
        const qz = torsoFrontZ(qx, qy) + 0.0045 + 0.002 * (1 - Math.abs(u) / (w / 2));
        pos.push(qx, qy, qz);
        uv.push(i / 2, j / 2);
      }
    }
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const a = j * 3 + i, b = j * 3 + i + 1, c = (j + 1) * 3 + i, d = (j + 1) * 3 + i + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    noShadow(makeSkinned(g, mat, (x, y) => torsoWeights(y), null, "emblem"));
  }

  // -------------------------------------------------------------------------
  // Sailor collar
  // -------------------------------------------------------------------------
  function sampleKeys(keys, s) {
    if (s <= keys[0][0]) return V3(keys[0][1], keys[0][2], keys[0][3]);
    const last = keys[keys.length - 1];
    if (s >= last[0]) return V3(last[1], last[2], last[3]);
    let i = 0;
    while (i < keys.length - 2 && s > keys[i + 1][0]) i++;
    const k0 = keys[Math.max(i - 1, 0)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(i + 2, keys.length - 1)];
    const t = (s - k1[0]) / (k2[0] - k1[0]);
    const cat = (p0, p1, p2, p3) =>
      0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
    return V3(
      cat(k0[1], k1[1], k2[1], k3[1]),
      cat(k0[2], k1[2], k2[2], k3[2]),
      cat(k0[3], k1[3], k2[3], k3[3])
    );
  }
  const collarInnerKeys = [
    [0.00, 0.000, 1.1700, 0.1205],
    [0.04, 0.022, 1.2050, 0.1060],
    [0.08, 0.042, 1.2450, 0.0840],
    [0.12, 0.057, 1.2820, 0.0600],
    [0.18, 0.063, 1.3000, 0.0260],
    [0.25, 0.064, 1.3060, 0.0000],
    [0.33, 0.054, 1.3060, -0.0320],
    [0.42, 0.030, 1.3060, -0.0520],
    [0.50, 0.000, 1.3060, -0.0580],
  ];
  const collarOuterKeys = [
    [0.00, 0.000, 1.1680, 0.1210],
    [0.04, 0.039, 1.1880, 0.1120],
    [0.08, 0.081, 1.2100, 0.0950],
    [0.12, 0.117, 1.2300, 0.0670],
    [0.18, 0.153, 1.2400, 0.0260],
    [0.25, 0.166, 1.2380, -0.0130],
    [0.33, 0.129, 1.2050, -0.0720],
    [0.42, 0.072, 1.1450, -0.0960],
    [0.50, 0.000, 1.0800, -0.0990],
  ];
  function collarBoundary(keys, s) {
    if (s <= 0.5) return sampleKeys(keys, s);
    const p = sampleKeys(keys, 1 - s);
    p.x = -p.x;
    return p;
  }
  {
    const ns = 72, nv = 12;
    const pos = [], uvs = [], idx = [];
    for (let i = 0; i <= ns; i++) {
      const s = i / ns;
      const sL = s <= 0.5 ? s : 1 - s;
      const inner = collarBoundary(collarInnerKeys, s);
      const outer = collarBoundary(collarOuterKeys, s);
      const backness = sstep(0.10, 0.36, sL);
      const bulge = lerp(0.005, 0.017, backness);
      for (let j = 0; j <= nv; j++) {
        const v = j / nv;
        const p = inner.clone().lerp(outer, v);
        const rad = V3(p.x, 0, p.z);
        if (rad.lengthSq() > 1e-8) rad.normalize();
        p.addScaledVector(rad, bulge * Math.sin(Math.PI * v));
        pos.push(p.x, p.y, p.z);
        uvs.push(s, v);
      }
    }
    for (let i = 0; i < ns; i++) {
      for (let j = 0; j < nv; j++) {
        const a = i * (nv + 1) + j, b = (i + 1) * (nv + 1) + j;
        const c = i * (nv + 1) + j + 1, d = (i + 1) * (nv + 1) + j + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    makeSkinned(g, collarMat, (x, y) => torsoWeights(y), null, "collar");
  }

  // -------------------------------------------------------------------------
  // Navy scarf: neck wrap + front V drape
  // -------------------------------------------------------------------------
  {
    const rings = [
      { y: 1.185, rx: 0.077, rz: 0.065, cz: 0.000 },
      { y: 1.215, rx: 0.073, rz: 0.062, cz: 0.000 },
      { y: 1.250, rx: 0.068, rz: 0.058, cz: -0.001 },
      { y: 1.280, rx: 0.064, rz: 0.055, cz: -0.002 },
      { y: 1.305, rx: 0.061, rz: 0.054, cz: -0.002 },
      { y: 1.325, rx: 0.056, rz: 0.050, cz: -0.003 },
      { y: 1.343, rx: 0.051, rz: 0.047, cz: -0.004 },
    ];
    const g = loftGeometry(rings, 28);
    makeSkinned(g, scarfDarkMat, (x, y) => torsoWeights(y), { thickness: 0.004, color: OUT_COL }, "scarfNeck");
  }
  {
    // V drape panel hugging chest
    const yTop = 1.300, yBot = 1.140;
    const wKeys = [
      [1.300, 0.066], [1.282, 0.057], [1.245, 0.043], [1.203, 0.024],
      [1.168, 0.007], [1.150, 0.002], [1.140, 0.0005],
    ];
    function halfWidth(y) {
      for (let i = 0; i < wKeys.length - 1; i++) {
        if (y >= wKeys[i + 1][0]) {
          const t = (wKeys[i][0] - y) / (wKeys[i][0] - wKeys[i + 1][0]);
          return lerp(wKeys[i][1], wKeys[i + 1][1], clamp(t, 0, 1));
        }
      }
      return wKeys[wKeys.length - 1][1];
    }
    const rows = 22, cols = 10;
    const pos = [], col = [], idx = [];
    const baseCol = new THREE.Color(0x2f3e70);
    for (let j = 0; j < rows; j++) {
      const t = j / (rows - 1);
      const y = lerp(yBot, yTop, t);
      const hw = halfWidth(y);
      for (let i = 0; i < cols; i++) {
        const u = (i / (cols - 1)) * 2 - 1;
        const x = u * hw;
        const ridge = 0.0045 * (1 - u * u) * Math.sin(Math.PI * clamp((y - yBot) / (yTop - yBot), 0, 1));
        const z = torsoFrontZ(x, y) + 0.006 + ridge;
        pos.push(x, y, z);
        const shade = 0.86 + 0.20 * (1 - Math.abs(u)) * (0.6 + 0.4 * Math.sin(Math.PI * t));
        const c = baseCol.clone().multiplyScalar(shade);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const a = j * cols + i, b = j * cols + i + 1, c = (j + 1) * cols + i, d = (j + 1) * cols + i + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    makeSkinned(g, toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), (x, y) => torsoWeights(y), null, "scarfDrape");
    // small darker fold ribbon across the drape
    const foldPts = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const y = lerp(1.285, 1.172, t);
      const x = lerp(-0.022, 0.012, t) + 0.008 * Math.sin(Math.PI * t);
      const z = torsoFrontZ(x, y) + 0.0108 + 0.0045 * (1 - Math.pow(x / Math.max(0.01, halfWidth(y)), 2)) * Math.sin(Math.PI * clamp((y - yBot) / (yTop - yBot), 0, 1));
      foldPts.push(V3(x, y, z));
    }
    const foldGeom = makeStrand(foldPts, {
      width: 0.011, thick: 0.0035, radial: 8, segments: 12,
      centerRef: V3(0, 1.22, 0.02),
      widthProfile: (t) => 0.55 + 0.45 * Math.sin(Math.PI * t),
      thickProfile: (t) => 0.7 + 0.3 * Math.sin(Math.PI * t),
      colorFactor: () => 1.0,
    });
    // remove vertex color? keep, material uses vertex colors
    // color attribute uses hairBase colors - override with navy tones
    const ca = foldGeom.attributes.color;
    const fc = new THREE.Color(0x42548c);
    for (let i = 0; i < ca.count; i++) ca.setXYZ(i, fc.r, fc.g, fc.b);
    makeSkinned(foldGeom, toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), (x, y) => torsoWeights(y), null, "scarfFold");
  }

  // -------------------------------------------------------------------------
  // Sleeves / cuffs / hands
  // -------------------------------------------------------------------------
  const ARM = {
    shoulder: { x: 0.126, y: 1.235 },
    elbow: { x: 0.195, y: 1.000 },
    wrist: { x: 0.232, y: 0.790 },
  };
  function armCenterX(y, sx) {
    let x;
    if (y >= ARM.shoulder.y) x = ARM.shoulder.x;
    else if (y >= ARM.elbow.y) {
      const t = (ARM.shoulder.y - y) / (ARM.shoulder.y - ARM.elbow.y);
      x = lerp(ARM.shoulder.x, ARM.elbow.x, t);
    } else {
      const t = (ARM.elbow.y - y) / (ARM.elbow.y - ARM.wrist.y);
      x = lerp(ARM.elbow.x, ARM.wrist.x, t);
    }
    return x * sx;
  }
  function armWeights(y) {
    if (y <= 0.955) return { lowerArm: 1 }; // replaced contextually with side
    const t = sstep(0.955, 1.045, y);
    return { t };
  }

  for (const sx of [1, -1]) {
    const side = sx > 0 ? "left" : "right";
    // sleeve rings
    const sleeveDefs = [
      [0.858, 0.0465], [0.900, 0.0450], [0.950, 0.0445], [0.995, 0.0450],
      [1.020, 0.0460], [1.060, 0.0475], [1.110, 0.0495], [1.160, 0.0515],
      [1.200, 0.0530], [1.235, 0.0530], [1.250, 0.0520], [1.265, 0.0450],
      [1.278, 0.0320], [1.286, 0.0160], [1.289, 0.0040],
    ];
    const rings = sleeveDefs.map(([y, r]) => ({ y, rx: r, rz: r, cx: armCenterX(y, sx), cz: 0 }));
    const gSleeve = loftGeometry(rings, 24);
    const wfn = (x, y) => {
      const t = sstep(0.955, 1.045, y);
      return { [side + "LowerArm"]: 1 - t, [side + "UpperArm"]: t };
    };
    makeSkinned(gSleeve, jacketMat, wfn, { thickness: 0.005, color: OUT_COL }, side + "Sleeve");

    // cuff
    const cuffDefs = [
      [0.786, 0.0600], [0.793, 0.0615], [0.806, 0.0610], [0.836, 0.0590],
      [0.866, 0.0560], [0.886, 0.0530], [0.894, 0.0490],
    ];
    const cuffGeom = (() => {
      const rings2 = cuffDefs.map(([y, r]) => ({ y, rx: r, rz: r, cx: armCenterX(y, sx), cz: 0 }));
      const n = rings2.length, R = 32;
      const pos = [], uvs = [], idx = [];
      for (let j = 0; j < n; j++) {
        const r = rings2[j];
        for (let i = 0; i <= R; i++) {
          const a = (i / R) * TAU;
          pos.push(r.cx + r.rx * Math.sin(a), r.y, r.cz + r.rz * Math.cos(a));
          uvs.push(i / R, j / (n - 1));
        }
      }
      for (let j = 0; j < n - 1; j++) {
        for (let i = 0; i < R; i++) {
          const a = j * (R + 1) + i, b = a + 1, c = (j + 1) * (R + 1) + i, d = c + 1;
          idx.push(a, b, c, b, d, c);
        }
      }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      gg.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      gg.setIndex(idx);
      gg.computeVertexNormals();
      return gg;
    })();
    makeSkinned(cuffGeom, cuffMat, (x, y) => ({ [side + "LowerArm"]: 1 }), { thickness: 0.0045, color: OUT_COL }, side + "Cuff");

    // hand (rigid to hand bone)
    buildHand(sx, side);
  }

  function buildHand(sx, side) {
    const wx = sx * 0.232;
    const palmCx = wx + sx * 0.002;
    const palmRings = [
      { y: 0.727, rx: 0.0250, rz: 0.0070 },
      { y: 0.736, rx: 0.0280, rz: 0.0100 },
      { y: 0.752, rx: 0.0285, rz: 0.0125 },
      { y: 0.770, rx: 0.0250, rz: 0.0130 },
      { y: 0.785, rx: 0.0210, rz: 0.0125 },
      { y: 0.797, rx: 0.0185, rz: 0.0115 },
      { y: 0.801, rx: 0.0165, rz: 0.0100 },
    ].map((r) => ({ ...r, cx: palmCx, cz: 0.001 }));
    const parts = [loftGeometry(palmRings, 20)];

    function addCapsule(root, dir, length, radius) {
      const L = Math.max(0.001, length - 2 * radius);
      const g = new THREE.CapsuleGeometry(radius, L, 5, 10);
      const d = dir.clone().normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d);
      g.applyQuaternion(q);
      const mid = root.clone().addScaledVector(d, length / 2);
      g.translate(mid.x, mid.y, mid.z);
      parts.push(g);
    }
    const fingerDefs = [
      { x: 0.0195, len: 0.052, rad: 0.0058, splay: 0.13 },
      { x: 0.0065, len: 0.059, rad: 0.0060, splay: 0.035 },
      { x: -0.0065, len: 0.054, rad: 0.0058, splay: -0.055 },
      { x: -0.0195, len: 0.044, rad: 0.0052, splay: -0.15 },
    ];
    for (const f of fingerDefs) {
      const root = V3(palmCx + sx * f.x, 0.736, 0.001);
      const dir = V3(sx * Math.sin(f.splay), -Math.cos(f.splay), 0.05);
      addCapsule(root, dir, f.len, f.rad);
    }
    // thumb
    {
      const root = V3(palmCx + sx * 0.019, 0.766, 0.003);
      const dir = V3(sx * 0.72, -0.66, 0.10);
      addCapsule(root, dir, 0.043, 0.0068);
    }
    const merged = mergeGeometries(parts, false);
    addToBone(side + "Hand", merged, skinMat, { thickness: 0.0032, color: OUT_SKIN }, { worldOffset: true });
  }

  // -------------------------------------------------------------------------
  // Skirt
  // -------------------------------------------------------------------------
  {
    const skirtProfile = [
      { y: 0.665, rx: 0.171, rz: 0.145 },
      { y: 0.675, rx: 0.170, rz: 0.144 },
      { y: 0.700, rx: 0.160, rz: 0.135 },
      { y: 0.740, rx: 0.143, rz: 0.121 },
      { y: 0.780, rx: 0.130, rz: 0.110 },
      { y: 0.820, rx: 0.117, rz: 0.099 },
      { y: 0.860, rx: 0.103, rz: 0.087 },
      { y: 0.885, rx: 0.094, rz: 0.080 },
    ];
    function skirtAt(y) {
      if (y <= skirtProfile[0].y) return skirtProfile[0];
      const last = skirtProfile[skirtProfile.length - 1];
      if (y >= last.y) return last;
      for (let i = 0; i < skirtProfile.length - 1; i++) {
        if (y <= skirtProfile[i + 1].y) {
          const t = (y - skirtProfile[i].y) / (skirtProfile[i + 1].y - skirtProfile[i].y);
          return {
            rx: lerp(skirtProfile[i].rx, skirtProfile[i + 1].rx, t),
            rz: lerp(skirtProfile[i].rz, skirtProfile[i + 1].rz, t),
          };
        }
      }
      return last;
    }
    function skirtWeights(x, y, z) {
      const t = clamp((0.805 - y) / (0.805 - 0.675), 0, 1);
      const sideLeft = sstep(-0.055, 0.055, x);
      const front = sstep(-0.045, 0.045, z);
      const wLeg = 0.52 * Math.pow(t, 1.2) * front;
      return {
        hips: 1 - wLeg,
        leftUpperLeg: wLeg * sideLeft,
        rightUpperLeg: wLeg * (1 - sideLeft),
      };
    }
    const N = 26;
    const rows = 14;
    const yBot = 0.665, yTop = 0.885;
    const pos = [], col = [], idx = [];
    const baseNavy = new THREE.Color(0x33427a);
    function addStrip(p0, p1, cols, shadeBias) {
      // p in [0,1] pleat fraction, from p0 to p1 (outer or return face)
      const startVertex = pos.length / 3;
      for (let j = 0; j < rows; j++) {
        const ty = j / (rows - 1);
        const y = lerp(yBot, yTop, ty);
        const prof = skirtAt(y);
        const amp = Math.pow(clamp((0.862 - y) / (0.862 - 0.665), 0, 1), 1.15);
        for (let c = 0; c < cols; c++) {
          const p = lerp(p0, p1, c / (cols - 1));
          // sawtooth fold value in [-1,1]
          let f;
          if (p <= 0.72) f = -1 + 2 * (p / 0.72);
          else f = 1 - 2 * ((p - 0.72) / 0.28);
          const theta = ((kPleat + p) / N) * TAU;
          const scale = 1 + 0.088 * amp * f;
          const x = prof.rx * scale * Math.sin(theta);
          const z = prof.rz * scale * Math.cos(theta);
          pos.push(x, y, z);
          const fShade = shadeBias * (0.88 + 0.14 * (f * 0.5 + 0.5)) * (0.82 + 0.18 * ty);
          const cc = baseNavy.clone().multiplyScalar(fShade);
          col.push(cc.r, cc.g, cc.b);
        }
      }
      for (let j = 0; j < rows - 1; j++) {
        for (let c = 0; c < cols - 1; c++) {
          const a = startVertex + j * cols + c, b = a + 1, cc = startVertex + (j + 1) * cols + c, d = cc + 1;
          idx.push(a, b, cc, b, d, cc);
        }
      }
    }
    var kPleat;
    for (kPleat = 0; kPleat < N; kPleat++) {
      addStrip(0.0, 0.72, 4, 1.0);
      addStrip(0.72, 1.0, 3, 0.72);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mat = toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide });
    makeSkinned(g, mat, skirtWeights, { thickness: 0.0045, color: OUT_COL }, "skirt");
  }

  // -------------------------------------------------------------------------
  // Legs, socks, shoes
  // -------------------------------------------------------------------------
  const LEG = {
    hip: { x: 0.072, y: 0.80 },
    knee: { x: 0.077, y: 0.48 },
    ankle: { x: 0.086, y: 0.085 },
  };
  function legCenterX(y, sx) {
    let x;
    if (y >= LEG.knee.y) {
      const t = (LEG.hip.y - y) / (LEG.hip.y - LEG.knee.y);
      x = lerp(LEG.hip.x, LEG.knee.x, t);
    } else {
      const t = (LEG.knee.y - y) / (LEG.knee.y - LEG.ankle.y);
      x = lerp(LEG.knee.x, LEG.ankle.x, t);
    }
    return x * sx;
  }
  for (const sx of [1, -1]) {
    const side = sx > 0 ? "left" : "right";
    // leg skin
    const legDefs = [
      [0.365, 0.0415], [0.385, 0.0425], [0.405, 0.0430], [0.440, 0.0435],
      [0.470, 0.0420], [0.480, 0.0425], [0.500, 0.0440], [0.530, 0.0460],
      [0.570, 0.0485], [0.610, 0.0505], [0.660, 0.0530], [0.710, 0.0555],
      [0.740, 0.0565], [0.765, 0.0550], [0.780, 0.0500], [0.790, 0.0430],
      [0.796, 0.0340], [0.800, 0.0220],
    ];
    const lRings = legDefs.map(([y, r]) => ({ y, rx: r, rz: r, cx: legCenterX(y, sx), cz: 0 }));
    const gLeg = loftGeometry(lRings, 24);
    const wLeg = (x, y) => {
      const t = sstep(0.480 - 0.048, 0.480 + 0.048, y);
      return { [side + "UpperLeg"]: t, [side + "LowerLeg"]: 1 - t };
    };
    makeSkinned(gLeg, skinMat, wLeg, { thickness: 0.0042, color: OUT_SKIN }, side + "Leg");

    // sock
    const sockDefs = [
      [0.048, 0.0230], [0.075, 0.0260], [0.100, 0.0265], [0.130, 0.0275],
      [0.160, 0.0295], [0.200, 0.0340], [0.250, 0.0390], [0.300, 0.0430],
      [0.350, 0.0450], [0.385, 0.0455], [0.398, 0.0460], [0.404, 0.0455],
      [0.4075, 0.0438], [0.4065, 0.0415],
    ];
    const sRings = sockDefs.map(([y, r]) => ({ y, rx: r, rz: r, cx: legCenterX(y, sx), cz: 0 }));
    const gSock = loftGeometry(sRings, 24);
    const wSock = (x, y) => {
      const foot = 1 - sstep(0.055, 0.155, y);
      return { [side + "LowerLeg"]: 1 - foot, [side + "Foot"]: foot };
    };
    makeSkinned(gSock, sockMat, wSock, { thickness: 0.0042, color: 0x4a3830 }, side + "Sock");

    // shoes
    const shoeCx = sx * 0.086;
    const bodyRings = [
      [-0.052, 0.018, 0.018, 0.043],
      [-0.045, 0.030, 0.031, 0.050],
      [-0.025, 0.037, 0.043, 0.060],
      [0.000, 0.040, 0.046, 0.063],
      [0.025, 0.042, 0.041, 0.058],
      [0.050, 0.044, 0.033, 0.050],
      [0.080, 0.045, 0.029, 0.046],
      [0.110, 0.043, 0.027, 0.044],
      [0.132, 0.035, 0.022, 0.040],
      [0.144, 0.020, 0.014, 0.036],
    ].map(([z, rx, ry, cy]) => ({ z, rx, ry, cy, cx: shoeCx }));
    const gShoe = loftZGeometry(bodyRings, 24);
    addToBone(side + "Foot", gShoe, shoeMat, { thickness: 0.0045, color: OUT_COL }, { worldOffset: true });

    // sole: extruded footprint
    const outline = [];
    const soleLen = 0.101, soleW = 0.047, zc = 0.046;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU;
      let ca = Math.cos(a), sa = Math.sin(a);
      // squarer toes, narrower heel
      const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 0.85);
      const sxr = Math.sign(ca) * Math.pow(Math.abs(ca), 0.9);
      const zz = zc + soleLen * sy;
      const widthFactor = 0.86 + 0.14 * sstep(-0.02, 0.07, zc + soleLen * sa);
      outline.push([shoeCx + soleW * widthFactor * sxr, zz]);
    }
    const gSole = prismGeometry(outline, 0.0, 0.019);
    addToBone(side + "Foot", gSole, soleMat, { thickness: 0.0045, color: OUT_COL }, { worldOffset: true });

    // loafer strap over instep
    const zStrap = 0.042;
    // interpolate cross-section at zStrap
    const zA = 0.025, zB = 0.050;
    const tS = (zStrap - zA) / (zB - zA);
    const sRx = lerp(0.042, 0.044, tS), sRy = lerp(0.041, 0.033, tS), sCy = lerp(0.058, 0.050, tS);
    const arcPts = [];
    for (let k = 0; k <= 12; k++) {
      const t = lerp(-1, 1, k / 12);
      const a = Math.PI / 2 + t * 1.85;
      arcPts.push(V3(shoeCx + (sRx + 0.0008) * Math.cos(a), sCy + (sRy + 0.0008) * Math.sin(a), zStrap));
    }
    const gStrap = makeStrand(arcPts, {
      width: 0.0105, thick: 0.0032, radial: 8, segments: 18,
      centerRef: V3(shoeCx, sCy, zStrap),
      widthProfile: (t) => 0.86 + 0.14 * Math.sin(Math.PI * t),
      thickProfile: () => 1,
      colorFactor: () => 1,
    });
    // recolor strap brown
    {
      const ca = gStrap.attributes.color;
      const sc = new THREE.Color(0x85503a);
      for (let i = 0; i < ca.count; i++) ca.setXYZ(i, sc.r, sc.g, sc.b);
    }
    addToBone(side + "Foot", gStrap, toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), { thickness: 0.0020, color: OUT_COL }, { worldOffset: true }).name = side + "Strap";

    // thin toe seam across the loafer
    {
      const zSeam = 0.086;
      const zA2 = 0.080, zB2 = 0.110;
      const t2 = (zSeam - zA2) / (zB2 - zA2);
      const rxA = lerp(0.045, 0.043, t2), ryA = lerp(0.029, 0.027, t2), cyA = lerp(0.046, 0.044, t2);
      const seamPts = [];
      for (let k = 0; k <= 10; k++) {
        const t = lerp(-1, 1, k / 10);
        const a = Math.PI / 2 + t * 1.05;
        seamPts.push(V3(shoeCx + (rxA + 0.0006) * Math.cos(a), cyA + (ryA + 0.0006) * Math.sin(a), zSeam));
      }
      const gSeam = makeStrand(seamPts, {
        width: 0.0018, thick: 0.0014, radial: 6, segments: 12,
        centerRef: V3(shoeCx, cyA, zSeam),
        widthProfile: (t) => 0.5 + 0.5 * Math.sin(Math.PI * t),
        thickProfile: () => 1,
        colorFactor: () => 1,
      });
      const ca = gSeam.attributes.color;
      const sc = new THREE.Color(0x4c2a1d);
      for (let i = 0; i < ca.count; i++) ca.setXYZ(i, sc.r, sc.g, sc.b);
      addToBone(side + "Foot", gSeam, toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), null, { worldOffset: true }).name = side + "Seam";
    }
  }

  // -------------------------------------------------------------------------
  // Head / face
  // -------------------------------------------------------------------------
  const HEAD_LOCAL = restPos.head; // (0, 1.335, 0)
  const HC = { x: 0, y: 0.128, z: 0 };
  const HR = { x: 0.112, y: 0.132, z: 0.112 };

  function faceSurfRaw(x, y) {
    const dy = y - HC.y;
    const ny = clamp(dy / HR.y, -0.9995, 0.9995);
    const taper = ny < 0 ? 1 - 0.28 * Math.pow(-ny, 1.8) : 1;
    const rx = HR.x * taper, rz = HR.z * taper;
    const q = 1 - Math.pow(x / rx, 2) - ny * ny;
    return HC.z + rz * Math.sqrt(Math.max(0, q));
  }
  function facePoint(x, y, offset = 0) {
    const z = faceSurfRaw(x, y);
    const e = 0.001;
    const zx = (faceSurfRaw(x + e, y) - faceSurfRaw(x - e, y)) / (2 * e);
    const zy = (faceSurfRaw(x, y + e) - faceSurfRaw(x, y - e)) / (2 * e);
    const n = V3(-zx, -zy, 1).normalize();
    return V3(x, y, z).addScaledVector(n, offset);
  }

  // head mesh
  {
    const g = new THREE.SphereGeometry(1, 56, 40);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const nx = p.getX(i), ny = p.getY(i), nz = p.getZ(i);
      const taper = ny < 0 ? 1 - 0.28 * Math.pow(-ny, 1.8) : 1;
      p.setXYZ(i, nx * HR.x * taper, HC.y + ny * HR.y, HC.z + nz * HR.z * taper);
    }
    g.computeVertexNormals();
    addToBone("head", g, skinMat, { thickness: 0.0032, color: OUT_SKIN });
  }

  // face decal helpers
  function ellipsePatch(pivot, cx, cy, rx, ry, offset, color, rings = 4, segs = 32, rot = 0) {
    const pos = [], idx = [];
    const push = (X, Y) => {
      const p = facePoint(X, Y, offset).sub(pivot);
      pos.push(p.x, p.y, p.z);
    };
    push(cx, cy);
    for (let r = 1; r <= rings; r++) {
      const rr = r / rings;
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * TAU;
        let ex = rx * rr * Math.cos(a), ey = ry * rr * Math.sin(a);
        if (rot) {
          const c = Math.cos(rot), sn = Math.sin(rot);
          const tx = ex * c - ey * sn, ty = ex * sn + ey * c;
          ex = tx; ey = ty;
        }
        push(cx + ex, cy + ey);
      }
    }
    const ringStart = (r) => 1 + (r - 1) * segs;
    for (let s = 0; s < segs; s++) {
      idx.push(0, ringStart(1) + s, ringStart(1) + ((s + 1) % segs));
    }
    for (let r = 1; r < rings; r++) {
      for (let s = 0; s < segs; s++) {
        const a = ringStart(r) + s, b = ringStart(r) + ((s + 1) % segs);
        const c = ringStart(r + 1) + s, d = ringStart(r + 1) + ((s + 1) % segs);
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = flat(color, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    return noShadow(new THREE.Mesh(g, m));
  }

  function ribbonPatch(pivot, pts, halfWidths, offset, color) {
    // pts: [[x,y],...] absolute head-local; returns Mesh with geom relative to pivot
    const n = pts.length;
    const pos = [], idx = [];
    const hw = (i) => (Array.isArray(halfWidths) ? halfWidths[i] : halfWidths);
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const prev = pts[Math.max(i - 1, 0)], next = pts[Math.min(i + 1, n - 1)];
      let tx = next[0] - prev[0], ty = next[1] - prev[1];
      const len = Math.hypot(tx, ty) || 1;
      tx /= len; ty /= len;
      const nx = -ty, ny = tx;
      const w = hw(i);
      const l = facePoint(p[0] + nx * w, p[1] + ny * w, offset).sub(pivot);
      const r = facePoint(p[0] - nx * w, p[1] - ny * w, offset).sub(pivot);
      pos.push(l.x, l.y, l.z, r.x, r.y, r.z);
    }
    for (let i = 0; i < n - 1; i++) {
      const l0 = i * 2, r0 = i * 2 + 1, l1 = (i + 1) * 2, r1 = (i + 1) * 2 + 1;
      idx.push(l0, r0, l1, r0, r1, l1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = flat(color, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    return noShadow(new THREE.Mesh(g, m));
  }

  const FACE_COL = {
    white: 0xfffaf2,
    irisOuter: 0x3f1d0d,
    irisMain: 0x8c4318,
    irisBright: 0xdc8d35,
    pupil: 0x1a0b07,
    lash: 0x2a1714,
    lowerLash: 0x6b3829,
    brow: 0x6e3c27,
    nose: 0xc08a72,
    mouthLine: 0x7e3d34,
    lipDark: 0x6b2a2f,
    mouthIn: 0x93383d,
    tongue: 0xe58686,
    highlight: 0xffffff,
  };

  function buildEye(sxSign) {
    const cx = sxSign * 0.052, cy = 0.092;
    const out = sxSign; // +1 for left eye (character left, +x), -1 right eye
    const pivot = facePoint(cx, cy, 0);
    const group = new THREE.Group();
    group.position.copy(pivot);
    group.name = sxSign > 0 ? "leftEye" : "rightEye";

    const add = (mesh) => { group.add(mesh); return mesh; };
    // sclera
    add(ellipsePatch(pivot, cx, cy, 0.0298, 0.0330, 0.0025, FACE_COL.white));
    // iris layers
    add(ellipsePatch(pivot, cx, cy - 0.0005, 0.0248, 0.0298, 0.0036, FACE_COL.irisOuter));
    add(ellipsePatch(pivot, cx, cy - 0.0010, 0.0222, 0.0272, 0.0042, FACE_COL.irisMain));
    add(ellipsePatch(pivot, cx, cy - 0.0115, 0.0158, 0.0122, 0.0048, FACE_COL.irisBright));
    add(ellipsePatch(pivot, cx, cy + 0.0020, 0.0100, 0.0160, 0.0054, FACE_COL.pupil));
    // upper iris shade
    add(ellipsePatch(pivot, cx, cy + 0.0160, 0.0175, 0.0110, 0.0058, 0x2e1208));
    // highlights
    add(ellipsePatch(pivot, cx + 0.0068, cy + 0.0085, 0.0068, 0.0085, 0.0064, FACE_COL.highlight));
    add(ellipsePatch(pivot, cx - 0.0080, cy - 0.0095, 0.0033, 0.0037, 0.0064, FACE_COL.highlight));
    add(ellipsePatch(pivot, cx + 0.0125, cy - 0.0040, 0.0018, 0.0022, 0.0064, FACE_COL.highlight));

    // upper lash (thick curved ribbon)
    const lashBase = [
      [-0.0295, 0.004], [-0.0275, 0.017], [-0.019, 0.028], [-0.007, 0.0335],
      [0.007, 0.033], [0.019, 0.027], [0.028, 0.016], [0.0335, 0.004], [0.0375, -0.004],
    ];
    const lashW = [0.0018, 0.0030, 0.0042, 0.0050, 0.0052, 0.0048, 0.0043, 0.0034, 0.0010];
    const lashPts = lashBase.map(([dx, dy]) => [cx + out * dx, cy + dy]);
    add(ribbonPatch(pivot, lashPts, lashW, 0.0062, FACE_COL.lash));
    // lower lash
    const lowBase = [
      [-0.020, -0.0275], [-0.010, -0.0315], [0.002, -0.0325],
      [0.014, -0.0295], [0.023, -0.0225], [0.029, -0.012],
    ];
    const lowW = [0.0009, 0.0012, 0.0013, 0.0013, 0.0011, 0.0008];
    const lowPts = lowBase.map(([dx, dy]) => [cx + out * dx, cy + dy]);
    add(ribbonPatch(pivot, lowPts, lowW, 0.0058, FACE_COL.lowerLash));

    boneMap.head.add(group);
    return group;
  }
  const leftEye = buildEye(1);
  const rightEye = buildEye(-1);

  // eyebrows (stay open during blink)
  for (const sxSign of [1, -1]) {
    const cx = sxSign * 0.052, cy = 0.092;
    const out = sxSign;
    const pivot = V3(0, 0, 0); // absolute coords, add directly to head bone
    const browBase = [
      [-0.028, 0.039], [-0.014, 0.0455], [0.002, 0.048], [0.018, 0.0455], [0.031, 0.0395],
    ];
    const browW = [0.0016, 0.0025, 0.0029, 0.0025, 0.0011];
    const pts = browBase.map(([dx, dy]) => [cx + out * dx, cy + dy]);
    const mesh = ribbonPatch(pivot, pts, browW, 0.0032, FACE_COL.brow);
    boneMap.head.add(mesh);
  }

  // nose
  {
    const pts = [[0.0015, 0.052], [-0.0005, 0.048], [-0.0030, 0.0455]];
    const m = ribbonPatch(V3(0, 0, 0), pts, [0.0009, 0.0014, 0.0007], 0.0026, FACE_COL.nose);
    boneMap.head.add(m);
  }

  // mouth: neutral line + smile group
  const neutralMouth = (() => {
    const pts = [[-0.011, 0.0245], [-0.0055, 0.0228], [0, 0.0222], [0.0055, 0.0228], [0.011, 0.0245]];
    const m = ribbonPatch(V3(0, 0, 0), pts, [0.0008, 0.0014, 0.0015, 0.0014, 0.0008], 0.0028, FACE_COL.mouthLine);
    boneMap.head.add(m);
    return m;
  })();

  const smileGroup = (() => {
    const pivot = facePoint(0, 0.023, 0.0042);
    const grp = new THREE.Group();
    grp.position.copy(pivot);
    grp.name = "smile";
    function smileShape(scale) {
      const s = scale;
      const sh = new THREE.Shape();
      sh.moveTo(-0.035 * s, 0.0100 * s);
      sh.quadraticCurveTo(-0.016 * s, 0.0005 * s, 0, 0.0005 * s);
      sh.quadraticCurveTo(0.016 * s, 0.0005 * s, 0.035 * s, 0.0100 * s);
      sh.bezierCurveTo(0.033 * s, -0.009 * s, 0.018 * s, -0.0195 * s, 0, -0.0195 * s);
      sh.bezierCurveTo(-0.018 * s, -0.0195 * s, -0.033 * s, -0.009 * s, -0.035 * s, 0.0100 * s);
      return new THREE.ShapeGeometry(sh, 10);
    }
    const mk = (geom, color, z) => {
      const m = noShadow(new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })));
      m.position.z = z;
      grp.add(m);
    };
    mk(smileShape(1.07), FACE_COL.lipDark, 0.0);
    mk(smileShape(0.94), FACE_COL.mouthIn, 0.0007);
    // tongue ellipse
    const tg = new THREE.CircleGeometry(1, 20);
    tg.scale(0.0165, 0.0056, 1);
    tg.translate(0, -0.0130, 0);
    const tm = noShadow(new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: FACE_COL.tongue, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 })));
    tm.position.z = 0.0014;
    grp.add(tm);
    grp.visible = false;
    boneMap.head.add(grp);
    return grp;
  })();

  character.userData.face = ({ blink = 0, smile = 0 } = {}) => {
    const b = clamp(blink, 0, 1), s = clamp(smile, 0, 1);
    const sy = 1 - 0.93 * b;
    leftEye.scale.y = sy;
    rightEye.scale.y = sy;
    neutralMouth.visible = s < 0.12;
    smileGroup.visible = s > 0.02;
    if (smileGroup.visible) {
      const e = sstep(0, 1, s);
      smileGroup.scale.set(0.45 + 0.55 * e, 0.07 + 0.93 * e, 1);
    }
  };

  // -------------------------------------------------------------------------
  // Hair
  // -------------------------------------------------------------------------
  // hair cap
  {
    const na = 72, nv = 22;
    const HX = 0, HY = 0.136, HZ = -0.006;
    const RX = 0.132, RY = 0.148, RZ = 0.132;
    const yTop = HY + RY;
    const bKeys = [
      [0.0, 0.203], [0.45, 0.196], [0.80, 0.165], [1.15, 0.095],
      [1.57, 0.020], [2.00, -0.012], [2.50, -0.026], [Math.PI, -0.032],
    ];
    function boundaryY(a) {
      a = Math.abs(a);
      if (a <= bKeys[0][0]) return bKeys[0][1];
      for (let i = 0; i < bKeys.length - 1; i++) {
        if (a <= bKeys[i + 1][0]) {
          const t = (a - bKeys[i][0]) / (bKeys[i + 1][0] - bKeys[i][0]);
          return lerp(bKeys[i][1], bKeys[i + 1][1], t);
        }
      }
      return bKeys[bKeys.length - 1][1];
    }
    function profile(y) {
      const t = (y - HY) / RY;
      if (t >= 1) return 0;
      if (t >= 0) return Math.sqrt(Math.max(0, 1 - t * t));
      return 1 - 0.085 * Math.pow(t * t, 0.9);
    }
    const pos = [], col = [], idx = [];
    function colAt(x, y, z) {
      const frontness = 0.55 + 0.45 * sstep(-0.02, 0.09, z);
      let f = 0.74 + 0.46 * Math.exp(-Math.pow((y - 0.202) / 0.042, 2)) * frontness + 0.06 * sstep(0.17, 0.24, y);
      if (y < 0.02) f *= 0.80 + 0.20 * sstep(-0.035, 0.06, y);
      const c = hairBase.clone().multiplyScalar(f);
      col.push(c.r, c.g, c.b);
    }
    // top pole
    pos.push(HX, yTop, HZ); colAt(HX, yTop, HZ);
    for (let j = 0; j < nv; j++) {
      const v = lerp(0.045, 1.0, j / (nv - 1));
      for (let i = 0; i < na; i++) {
        const a = (i / na) * TAU;
        const aSigned = Math.atan2(Math.sin(a), Math.cos(a));
        const yb = boundaryY(aSigned);
        const y = lerp(yTop, yb, v);
        const pr = profile(y);
        const x = HX + RX * pr * Math.sin(a);
        const z = HZ + RZ * pr * Math.cos(a);
        pos.push(x, y, z);
        colAt(x, y, z);
      }
    }
    // fan from pole to first ring
    for (let i = 0; i < na; i++) idx.push(0, 1 + i, 1 + ((i + 1) % na));
    for (let j = 0; j < nv - 1; j++) {
      for (let i = 0; i < na; i++) {
        const i2 = (i + 1) % na;
        const a = 1 + j * na + i, b = 1 + (j + 1) * na + i, c = 1 + j * na + i2, d = 1 + (j + 1) * na + i2;
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    addToBone("head", g, hairMat, { thickness: 0.0048, color: 0x341a13 });
  }

  // helper to add hair strand mesh to head
  function addHair(pts, width, thick, opts = {}) {
    const g = makeStrand(pts, { width, thick, ...opts });
    addToBone("head", g, hairMat, { thickness: opts.outline ?? 0.0043, color: 0x341a13 });
    return g;
  }

  // Bangs: broad overlapping locks sweeping from the crown across the forehead
  addHair([[-0.018, 0.264, 0.062], [-0.026, 0.230, 0.098], [-0.030, 0.190, 0.116], [-0.024, 0.145, 0.119], [-0.014, 0.121, 0.119]], 0.028, 0.0115);
  addHair([[0.014, 0.262, 0.064], [0.032, 0.228, 0.098], [0.036, 0.185, 0.116], [0.028, 0.145, 0.118], [0.016, 0.122, 0.119]], 0.027, 0.0115);
  addHair([[-0.050, 0.254, 0.052], [-0.066, 0.214, 0.090], [-0.070, 0.174, 0.108], [-0.063, 0.134, 0.112]], 0.029, 0.0115);
  addHair([[0.050, 0.254, 0.052], [0.066, 0.214, 0.091], [0.070, 0.175, 0.109], [0.061, 0.135, 0.113]], 0.029, 0.0115);
  addHair([[-0.082, 0.242, 0.036], [-0.100, 0.200, 0.076], [-0.103, 0.162, 0.094], [-0.090, 0.123, 0.098]], 0.030, 0.012);
  addHair([[0.082, 0.242, 0.036], [0.100, 0.200, 0.076], [0.103, 0.162, 0.094], [0.090, 0.123, 0.098]], 0.030, 0.012);
  addHair([[-0.004, 0.260, 0.070], [-0.012, 0.224, 0.106], [-0.006, 0.188, 0.119], [0.004, 0.156, 0.121]], 0.018, 0.009);
  addHair([[-0.032, 0.258, 0.060], [-0.044, 0.220, 0.096], [-0.046, 0.186, 0.112], [-0.038, 0.154, 0.115]], 0.021, 0.0095);
  addHair([[0.030, 0.258, 0.060], [0.044, 0.220, 0.096], [0.048, 0.188, 0.112], [0.040, 0.158, 0.116]], 0.021, 0.0095);
  addHair([[-0.070, 0.246, 0.046], [-0.088, 0.206, 0.082], [-0.098, 0.172, 0.096], [-0.094, 0.136, 0.096]], 0.025, 0.011);
  addHair([[0.070, 0.246, 0.046], [0.088, 0.206, 0.082], [0.098, 0.172, 0.096], [0.096, 0.136, 0.096]], 0.025, 0.011);
  // thin wisp between the eyes
  addHair([[-0.010, 0.258, 0.068], [-0.020, 0.218, 0.104], [-0.016, 0.178, 0.119], [-0.006, 0.140, 0.123]], 0.015, 0.008);

  // Side locks (face framing, to jaw/shoulder, slight outward flick)
  addHair([[0.100, 0.205, 0.040], [0.120, 0.170, 0.050], [0.132, 0.115, 0.048], [0.134, 0.055, 0.040], [0.132, -0.010, 0.030], [0.140, -0.062, 0.020]], 0.025, 0.015);
  addHair([[-0.100, 0.205, 0.040], [-0.120, 0.170, 0.050], [-0.132, 0.115, 0.048], [-0.134, 0.055, 0.040], [-0.132, -0.010, 0.030], [-0.140, -0.062, 0.020]], 0.025, 0.015);
  addHair([[0.090, 0.198, 0.060], [0.105, 0.150, 0.075], [0.108, 0.095, 0.070], [0.100, 0.040, 0.060], [0.091, 0.000, 0.050]], 0.018, 0.011);
  addHair([[-0.090, 0.198, 0.060], [-0.105, 0.150, 0.075], [-0.108, 0.095, 0.070], [-0.100, 0.040, 0.060], [-0.091, 0.000, 0.050]], 0.018, 0.011);
  // outer side volume layer
  addHair([[0.104, 0.200, 0.012], [0.130, 0.155, 0.016], [0.145, 0.090, 0.008], [0.148, 0.025, -0.006], [0.148, -0.035, -0.018], [0.154, -0.082, -0.026]], 0.023, 0.0145);
  addHair([[-0.104, 0.200, 0.012], [-0.130, 0.155, 0.016], [-0.145, 0.090, 0.008], [-0.148, 0.025, -0.006], [-0.148, -0.035, -0.018], [-0.154, -0.082, -0.026]], 0.023, 0.0145);
  // lower side locks framing neck
  addHair([[0.108, 0.130, 0.010], [0.126, 0.080, 0.016], [0.132, 0.020, 0.008], [0.136, -0.040, -0.004], [0.142, -0.075, -0.010]], 0.022, 0.013);
  addHair([[-0.108, 0.130, 0.010], [-0.126, 0.080, 0.016], [-0.132, 0.020, 0.008], [-0.136, -0.040, -0.004], [-0.142, -0.075, -0.010]], 0.022, 0.013);

  // Back bob strands
  const backAngles = [180, 160, 200, 140, 220, 120, 240, 105, 255];
  for (const deg of backAngles) {
    const a = (deg * Math.PI) / 180;
    const sa = Math.sin(a), ca = Math.cos(a);
    const x = (r) => r * sa;
    const z = (r) => -0.006 + r * ca;
    const flare = deg === 180 ? 1.0 : 1.0;
    addHair([
      [x(0.106), 0.150, z(0.106)],
      [x(0.126), 0.090, z(0.126)],
      [x(0.134), 0.030, z(0.134)],
      [x(0.136), -0.022, z(0.136)],
      [x(0.148 * flare), -0.068, z(0.148 * flare)],
    ], 0.026, 0.0165, { outline: 0.0042 });
  }
  // inner back layer (shorter, adds fullness)
  for (const deg of [180, 150, 210, 125, 235]) {
    const a = (deg * Math.PI) / 180;
    const sa = Math.sin(a), ca = Math.cos(a);
    addHair([
      [0.112 * sa, 0.160, -0.006 + 0.112 * ca],
      [0.130 * sa, 0.080, -0.006 + 0.130 * ca],
      [0.138 * sa, 0.010, -0.006 + 0.138 * ca],
      [0.142 * sa, -0.045, -0.006 + 0.142 * ca],
    ], 0.024, 0.015, { outline: 0.004 });
  }

  // Antenna strands (two long thin loops from the crown)
  const antennaProfile = (t) => 1.0 - 0.33 * t;
  addHair(
    [[-0.004, 0.279, 0.008], [-0.020, 0.318, 0.006], [-0.048, 0.356, 0.002], [-0.078, 0.370, -0.004],
     [-0.106, 0.345, -0.010], [-0.121, 0.296, -0.014], [-0.126, 0.242, -0.015], [-0.115, 0.196, -0.012]],
    0.0042, 0.0042,
    { widthProfile: antennaProfile, thickProfile: antennaProfile, radial: 7, segments: 26, colorFactor: (t) => 1.05, outline: 0.0022 }
  );
  addHair(
    [[0.004, 0.279, 0.008], [0.024, 0.328, 0.006], [0.054, 0.371, 0.000], [0.083, 0.376, -0.006],
     [0.108, 0.348, -0.012], [0.120, 0.300, -0.016], [0.122, 0.246, -0.015], [0.112, 0.200, -0.012]],
    0.0042, 0.0042,
    { widthProfile: antennaProfile, thickProfile: antennaProfile, radial: 7, segments: 26, colorFactor: (t) => 1.05, outline: 0.0022 }
  );

  // Red hair clip on character's left side
  {
    const clipGeo = new THREE.CapsuleGeometry(0.0072, 0.030, 4, 12);
    clipGeo.scale(1, 1, 0.55);
    const dir = V3(0.906, -0.246, 0.347).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), dir);
    const qTilt = new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), -0.32);
    q.multiply(qTilt);
    clipGeo.applyQuaternion(q);
    clipGeo.translate(0.141, 0.094, 0.052);
    addToBone("head", clipGeo, clipMat, { thickness: 0.0025, color: 0x4a1c22 });
  }

  // Cel-shaded surfaces stay clean: don't receive the coarse shadow-map on
  // the character itself (the ground still receives its cast shadow).
  character.traverse((o) => {
    if (o.isMesh) {
      Object.defineProperty(o, "receiveShadow", { get: () => false, set: () => {}, configurable: true });
    }
  });

  // set initial face
  character.userData.face({ blink: 0, smile: 0 });

  return character;
}

export { buildCharacter };
