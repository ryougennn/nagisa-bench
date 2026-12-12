import * as THREE from "three";

// ============================================================================
// Procedural Cel-Shading Gradients & Canvas2D Textures (Zero External Assets)
// ============================================================================

function makeToonRamp(stops) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 1;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(256, 1);
  for (let x = 0; x < 256; x++) {
    const u = x / 255;
    let val = stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      const [p0, v0, feather = 0.03] = stops[i - 1];
      const [p1, v1] = stops[i];
      if (u >= p1 - feather && u <= p1 + feather) {
        const t = (u - (p1 - feather)) / (2 * feather);
        const s = t * t * (3 - 2 * t);
        val = v0 + (v1 - v0) * s;
        break;
      } else if (u < p1 - feather) {
        val = v0;
        break;
      } else {
        val = v1;
      }
    }
    const c = Math.max(0, Math.min(255, Math.round(val * 255)));
    img.data[x * 4 + 0] = c;
    img.data[x * 4 + 1] = c;
    img.data[x * 4 + 2] = c;
    img.data[x * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

// Configures MeshToonMaterial for clean anime cel shading without blotchy shadow-map
// self-acne under template.html's zero-bias DirectionalLight, while preserving full
// crisp shadow casting onto the turntable ground disc.
function makeAnimeToonMaterial(params) {
  const mat = new THREE.MeshToonMaterial(params);
  mat.shadowSide = THREE.BackSide;
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_fragment_begin>",
      THREE.ShaderChunk.lights_fragment_begin.replace(/\bgetShadow\s*\(/g, "1.0 + 0.0 * getShadow(")
    );
  };
  return mat;
}

function makeHairTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  // Warm chestnut-reddish-brown gradient calibrated to reference.png under scene lights
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, "#592822");   // crown whorl deep chestnut root
  grad.addColorStop(0.15, "#87473c");  // upper warm brown
  grad.addColorStop(0.35, "#965145");  // mid chestnut
  grad.addColorStop(0.75, "#7f3f35");  // lower body
  grad.addColorStop(1.0, "#54231d");   // tapered dark tips
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Fine vertical anime hair brush strands
  for (let i = 0; i < 200; i++) {
    const x = (i / 200) * 512 + Math.sin(i * 3.7) * 2.0;
    const w = 1.0 + (i % 3) * 0.8;
    ctx.fillStyle = i % 2 === 0 ? "rgba(55, 18, 15, 0.20)" : "rgba(210, 140, 125, 0.14)";
    ctx.fillRect(x, 0, w, 512);
  }

  // Iconic Key/Clannad zig-zag glossy anime hair highlight halo band
  ctx.save();
  const haloY = 148;
  const haloGrad = ctx.createLinearGradient(0, haloY - 34, 0, haloY + 34);
  haloGrad.addColorStop(0.0, "rgba(235, 182, 168, 0.0)");
  haloGrad.addColorStop(0.35, "rgba(235, 182, 168, 0.30)");
  haloGrad.addColorStop(0.5, "rgba(250, 214, 202, 0.52)");
  haloGrad.addColorStop(0.65, "rgba(235, 182, 168, 0.28)");
  haloGrad.addColorStop(1.0, "rgba(235, 182, 168, 0.0)");
  ctx.fillStyle = haloGrad;

  ctx.beginPath();
  ctx.moveTo(0, haloY - 32);
  const spikes = 34;
  for (let i = 0; i <= spikes; i++) {
    const x = (i / spikes) * 512;
    const dy = (i % 2 === 0 ? -14 : 12) + Math.sin(i * 1.9) * 4;
    ctx.lineTo(x, haloY - 10 + dy);
  }
  for (let i = spikes; i >= 0; i--) {
    const x = (i / spikes) * 512;
    const dy = (i % 2 === 0 ? 15 : -9) + Math.cos(i * 1.7) * 4;
    ctx.lineTo(x, haloY + 12 + dy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeEyeIrisTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, 512, 512);
  const cx = 256, cy = 258, rx = 232, ry = 244;

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  // Key/Clannad style large luminous amber-brown iris:
  // Deep espresso upper dome -> warm mahogany -> bright golden-honey lower crescent
  const baseGrad = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
  baseGrad.addColorStop(0.0, "#170301");
  baseGrad.addColorStop(0.32, "#380b04");
  baseGrad.addColorStop(0.54, "#7a2c12");
  baseGrad.addColorStop(0.76, "#d9822b");
  baseGrad.addColorStop(0.92, "#ffd97d");
  baseGrad.addColorStop(1.0, "#853814");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Luminous golden-amber lower U-crescent glow
  const glowGrad = ctx.createRadialGradient(cx, cy + 110, 14, cx, cy + 88, 185);
  glowGrad.addColorStop(0.0, "rgba(255, 244, 175, 0.98)");
  glowGrad.addColorStop(0.48, "rgba(246, 162, 56, 0.80)");
  glowGrad.addColorStop(1.0, "rgba(120, 38, 12, 0.0)");
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Crisp radial iris fibers
  ctx.strokeStyle = "rgba(54, 12, 4, 0.38)";
  ctx.lineWidth = 5;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 66, cy + Math.sin(a) * 74);
    ctx.lineTo(cx + Math.cos(a) * (rx - 10), cy + Math.sin(a) * (ry - 10));
    ctx.stroke();
  }

  // Deep upper lash shadow across top 40% of iris
  const topShade = ctx.createLinearGradient(0, cy - ry, 0, cy + 8);
  topShade.addColorStop(0.0, "rgba(18, 3, 1, 0.96)");
  topShade.addColorStop(0.62, "rgba(40, 8, 3, 0.72)");
  topShade.addColorStop(1.0, "rgba(40, 8, 3, 0.0)");
  ctx.fillStyle = topShade;
  ctx.fillRect(0, 0, 512, 512);

  // Dark vertical oval pupil
  const pupGrad = ctx.createRadialGradient(cx, cy - 6, 10, cx, cy - 6, 98);
  pupGrad.addColorStop(0.0, "#120200");
  pupGrad.addColorStop(0.70, "#280602");
  pupGrad.addColorStop(1.0, "rgba(65, 16, 6, 0.0)");
  ctx.fillStyle = pupGrad;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 6, 84, 102, 0, 0, Math.PI * 2);
  ctx.fill();

  // Golden inner rim spark around bottom of pupil
  ctx.strokeStyle = "rgba(255, 220, 128, 0.78)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy + 8, 80, 0.16 * Math.PI, 0.84 * Math.PI);
  ctx.stroke();

  // Rich dark outer limbal ring
  ctx.strokeStyle = "#230502";
  ctx.lineWidth = 24;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - 8, ry - 8, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();

  // Large glossy white anime catchlights (matching reference.png!)
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(cx + 76, cy - 72, 52, 64, -0.22, 0, Math.PI * 2);
  ctx.fill();

  // Secondary lower-left white catchlight
  ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
  ctx.beginPath();
  ctx.ellipse(cx - 82, cy + 70, 26, 32, 0.20, 0, Math.PI * 2);
  ctx.fill();

  // Subtle lower sparkle dot
  ctx.fillStyle = "rgba(255, 250, 230, 0.92)";
  ctx.beginPath();
  ctx.arc(cx + 46, cy + 102, 14, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSailorBorderTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#e8eaf2";
  ctx.fillRect(0, 0, 64, 512);

  // Soft lavender-blue anime collar fold shading near inner neck (v=1 -> y=0)
  const shade = ctx.createLinearGradient(0, 0, 0, 180);
  shade.addColorStop(0.0, "rgba(165, 175, 205, 0.36)");
  shade.addColorStop(1.0, "rgba(232, 234, 242, 0.0)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 64, 180);

  // Double crimson sailor stripes near outer edge (v=0 -> y=512)
  const drawStripe = (y0, y1) => {
    ctx.fillStyle = "#9e2836";
    ctx.fillRect(0, y0, 64, y1 - y0);
    ctx.fillStyle = "#5e131c";
    ctx.fillRect(0, y0, 64, 3);
    ctx.fillRect(0, y1 - 3, 64, 3);
  };
  drawStripe(398, 432);
  drawStripe(454, 488);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeCuffTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#e8eaf2";
  ctx.fillRect(0, 0, 64, 256);

  ctx.fillStyle = "#6e5c4a";
  ctx.fillRect(0, 0, 64, 5);

  // First crimson stripe
  ctx.fillStyle = "#9e2836";
  ctx.fillRect(0, 120, 64, 42);
  ctx.fillStyle = "#5c121b";
  ctx.fillRect(0, 118, 64, 4);
  ctx.fillRect(0, 160, 64, 4);

  // Bottom crimson band
  ctx.fillStyle = "#962432";
  ctx.fillRect(0, 192, 64, 64);
  ctx.fillStyle = "#5c121b";
  ctx.fillRect(0, 190, 64, 4);
  ctx.fillRect(0, 250, 64, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeCrestEmblemTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 256, 256);

  // Outer cream-gold shield border matching crop_torso.png
  ctx.beginPath();
  ctx.moveTo(30, 20);
  ctx.quadraticCurveTo(128, 14, 226, 20);
  ctx.lineTo(220, 150);
  ctx.quadraticCurveTo(214, 202, 128, 240);
  ctx.quadraticCurveTo(42, 202, 36, 150);
  ctx.closePath();
  ctx.fillStyle = "#ebd7a7";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#705638";
  ctx.stroke();

  // Inner notched deep-navy shield with ornate golden border
  ctx.beginPath();
  ctx.moveTo(52, 42);
  ctx.quadraticCurveTo(90, 54, 128, 38);
  ctx.quadraticCurveTo(166, 54, 204, 42);
  ctx.lineTo(198, 148);
  ctx.quadraticCurveTo(190, 188, 128, 218);
  ctx.quadraticCurveTo(66, 188, 58, 148);
  ctx.closePath();
  ctx.fillStyle = "#1c3160";
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = "#d9a944";
  ctx.stroke();

  // Golden quadrant crosshairs
  ctx.strokeStyle = "#cfa03c";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 48);
  ctx.lineTo(128, 198);
  ctx.moveTo(64, 118);
  ctx.lineTo(192, 118);
  ctx.stroke();

  // Stylized white-and-gold school crest emblem in center (flared cross + side wings)
  ctx.fillStyle = "#fff6dc";
  ctx.strokeStyle = "#cf982c";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(110, 64);
  ctx.lineTo(146, 64);
  ctx.lineTo(140, 100);
  ctx.lineTo(176, 94);
  ctx.lineTo(176, 134);
  ctx.lineTo(140, 128);
  ctx.lineTo(146, 162);
  ctx.lineTo(110, 162);
  ctx.lineTo(116, 128);
  ctx.lineTo(80, 134);
  ctx.lineTo(80, 94);
  ctx.lineTo(116, 100);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner navy/gold monogram detail
  ctx.fillStyle = "#263f78";
  ctx.fillRect(120, 84, 16, 58);
  ctx.fillStyle = "#e0aa38";
  ctx.beginPath();
  ctx.arc(128, 113, 12, 0, Math.PI * 2);
  ctx.fill();

  // Crimson curved ribbon banner across lower shield
  ctx.beginPath();
  ctx.moveTo(72, 174);
  ctx.quadraticCurveTo(128, 198, 184, 174);
  ctx.lineTo(178, 194);
  ctx.quadraticCurveTo(128, 218, 78, 194);
  ctx.closePath();
  ctx.fillStyle = "#b82c38";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#e8be58";
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// Outline & Geometry Helpers
// ============================================================================

// Unconditionally discards every shadow-map fragment on inverted-hull BackSide outline
// meshes even after template.html sets `o.castShadow = true` on all meshes!
const NO_SHADOW_DEPTH_MAT = new THREE.MeshDepthMaterial({
  depthPacking: THREE.RGBADepthPacking,
});
NO_SHADOW_DEPTH_MAT.onBeforeCompile = (shader) => {
  shader.fragmentShader = "void main() { discard; }";
};

function buildOutlineGeometry(srcGeom, thickness) {
  const geom = srcGeom.clone();
  geom.computeVertexNormals();
  const pos = geom.attributes.position;
  const nrm = geom.attributes.normal;

  // Weld normals across UV seams so outline extrusion never splits open seams
  const map = new Map();
  for (let i = 0; i < pos.count; i++) {
    const kx = Math.round(pos.getX(i) * 10000);
    const ky = Math.round(pos.getY(i) * 10000);
    const kz = Math.round(pos.getZ(i) * 10000);
    const key = `${kx}_${ky}_${kz}`;
    let acc = map.get(key);
    if (!acc) {
      acc = [0, 0, 0];
      map.set(key, acc);
    }
    acc[0] += nrm.getX(i);
    acc[1] += nrm.getY(i);
    acc[2] += nrm.getZ(i);
  }

  for (let i = 0; i < pos.count; i++) {
    const kx = Math.round(pos.getX(i) * 10000);
    const ky = Math.round(pos.getY(i) * 10000);
    const kz = Math.round(pos.getZ(i) * 10000);
    const acc = map.get(`${kx}_${ky}_${kz}`);
    const len = Math.hypot(acc[0], acc[1], acc[2]) || 1;
    pos.setXYZ(
      i,
      pos.getX(i) + (acc[0] / len) * thickness,
      pos.getY(i) + (acc[1] / len) * thickness,
      pos.getZ(i) + (acc[2] / len) * thickness
    );
  }
  pos.needsUpdate = true;
  return geom;
}

function addRigidWithOutline(parent, geom, mat, outlineMat, thickness = 0.0020) {
  const mesh = new THREE.Mesh(geom, mat);
  parent.add(mesh);
  if (outlineMat && thickness > 0) {
    const outMesh = new THREE.Mesh(buildOutlineGeometry(geom, thickness), outlineMat);
    outMesh.customDepthMaterial = NO_SHADOW_DEPTH_MAT;
    parent.add(outMesh);
  }
  return mesh;
}

function addSkinnedWithOutline(root, skeleton, geom, mat, outlineMat, thickness = 0.0022) {
  const mesh = new THREE.SkinnedMesh(geom, mat);
  mesh.bind(skeleton);
  root.add(mesh);
  if (outlineMat && thickness > 0) {
    const outMesh = new THREE.SkinnedMesh(buildOutlineGeometry(geom, thickness), outlineMat);
    outMesh.customDepthMaterial = NO_SHADOW_DEPTH_MAT;
    outMesh.bind(skeleton);
    root.add(outMesh);
  }
  return mesh;
}

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function evalProfile(table, y) {
  if (y <= table[0][0]) return table[0].slice(1);
  for (let i = 1; i < table.length; i++) {
    if (y <= table[i][0]) {
      const [y0, ...v0] = table[i - 1];
      const [y1, ...v1] = table[i];
      const t = smoothstep(y0, y1, y);
      return v0.map((a, k) => a + (v1[k] - a) * t);
    }
  }
  return table[table.length - 1].slice(1);
}

function normalizeWeights(idx4, w4) {
  const sum = w4[0] + w4[1] + w4[2] + w4[3];
  if (sum <= 1e-6) return [idx4[0], 0, 0, 0, 1, 0, 0, 0];
  return [
    idx4[0], idx4[1], idx4[2], idx4[3],
    w4[0] / sum, w4[1] / sum, w4[2] / sum, w4[3] / sum,
  ];
}

function buildLoftedTube({ ny, nx, sampleVertex, skinFn, capBottom = false, capTop = false }) {
  const positions = [];
  const uvs = [];
  const skinIndices = [];
  const skinWeights = [];
  const indices = [];

  for (let j = 0; j <= ny; j++) {
    const v = j / ny;
    for (let i = 0; i <= nx; i++) {
      const u = i / nx;
      const theta = (i % nx) / nx * Math.PI * 2;
      const pt = sampleVertex(u, v, theta);
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(pt.u ?? u, pt.v ?? v);
      if (skinFn) {
        const sw = skinFn(pt.x, pt.y, pt.z, u, v, theta);
        skinIndices.push(sw[0], sw[1], sw[2], sw[3]);
        skinWeights.push(sw[4], sw[5], sw[6], sw[7]);
      }
    }
  }

  const stride = nx + 1;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const p00 = j * stride + i;
      const p10 = p00 + 1;
      const p01 = p00 + stride;
      const p11 = p01 + 1;
      indices.push(p00, p10, p11, p00, p11, p01);
    }
  }

  if (capBottom) {
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < nx; i++) {
      cx += positions[i * 3 + 0];
      cy += positions[i * 3 + 1];
      cz += positions[i * 3 + 2];
    }
    cx /= nx; cy /= nx; cz /= nx;
    const cIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(0.5, 0);
    if (skinFn) {
      const sw = skinFn(cx, cy, cz, 0.5, 0, 0);
      skinIndices.push(sw[0], sw[1], sw[2], sw[3]);
      skinWeights.push(sw[4], sw[5], sw[6], sw[7]);
    }
    for (let i = 0; i < nx; i++) {
      indices.push(cIdx, i + 1, i);
    }
  }

  if (capTop) {
    const base = ny * stride;
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < nx; i++) {
      cx += positions[(base + i) * 3 + 0];
      cy += positions[(base + i) * 3 + 1];
      cz += positions[(base + i) * 3 + 2];
    }
    cx /= nx; cy /= nx; cz /= nx;
    const cIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(0.5, 1);
    if (skinFn) {
      const sw = skinFn(cx, cy, cz, 0.5, 1, 0);
      skinIndices.push(sw[0], sw[1], sw[2], sw[3]);
      skinWeights.push(sw[4], sw[5], sw[6], sw[7]);
    }
    for (let i = 0; i < nx; i++) {
      indices.push(cIdx, base + i, base + i + 1);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  if (skinFn) {
    geom.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4));
    geom.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4));
  }
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

// ============================================================================
// Specialized Anime Sculpting Builders (Head, Hair Locks)
// ============================================================================

// Smooth convex Key/Clannad bishoujo head sculpt (local origin at `head` bone y_world = 1.275)
const HEAD_PROFILE = [
  [-0.003, 0.012, 0.014, 0.014, 0.068],  // soft dainty chin tip
  [ 0.008, 0.044, 0.036, 0.036, 0.048],  // smooth convex lower jaw curve (zero concavity!)
  [ 0.026, 0.074, 0.059, 0.060, 0.030],  // full soft Key-style lower cheeks
  [ 0.052, 0.092, 0.079, 0.083, 0.013],  // rounded mid-cheek
  [ 0.084, 0.096, 0.086, 0.096, 0.002],  // lower eye plane
  [ 0.118, 0.097, 0.088, 0.102, -0.002], // upper eye plane / brow
  [ 0.155, 0.097, 0.089, 0.105, -0.004], // forehead
  [ 0.195, 0.092, 0.084, 0.099, -0.006], // upper cranium
  [ 0.232, 0.072, 0.066, 0.078, -0.007], // crown dome
  [ 0.256, 0.034, 0.032, 0.036, -0.008], // crown cap near whorl
  [ 0.264, 0.004, 0.004, 0.004, -0.008], // apex
];

function evalHeadPoint(y, theta) {
  const [rx, rzF, rzB, zc] = evalProfile(HEAD_PROFILE, y);
  const s = Math.sin(theta);
  const c = Math.cos(theta);

  let x = rx * s;
  let rz = c >= 0 ? rzF : rzB;
  let z = zc + rz * c;

  // Gently flatten anime front eye plane so large eyes sit flush
  if (c > 0.25) {
    const eyeBand = Math.exp(-Math.pow((y - 0.095) / 0.035, 2));
    z -= 0.0065 * eyeBand * smoothstep(0.25, 0.85, c);
  }

  // Soft convex cheek fullness
  if (c > 0.15) {
    const cheekBand = Math.exp(-Math.pow((y - 0.046) / 0.030, 2));
    const cheekSide = Math.exp(-Math.pow((Math.abs(s) - 0.56) / 0.30, 2));
    z += 0.0055 * cheekBand * cheekSide;
    x += Math.sign(s) * 0.0035 * cheekBand * cheekSide;
  }

  // Delicate tiny 3D anime nose bump at y ~ 0.063
  if (c > 0.85) {
    const noseX = Math.exp(-Math.pow(s / 0.080, 2));
    const noseY = Math.exp(-Math.pow((y - 0.063) / 0.014, 2));
    z += 0.0095 * noseX * noseY;
  }

  // Clean under-jaw tuck strictly behind ears/neck (c < -0.15) so visible cheek silhouette stays buttery smooth
  if (y < 0.042 && c < -0.15) {
    const backMask = smoothstep(-0.15, -0.75, c);
    const lowMask = 1 - smoothstep(-0.003, 0.042, y);
    z = lerp(z, -0.012 + 0.028 * c, 0.50 * backMask * lowMask);
    x *= 1 - 0.24 * backMask * lowMask;
  }

  return { x, y, z };
}

function buildAnimeHeadGeometry() {
  return buildLoftedTube({
    ny: 48,
    nx: 60,
    capBottom: true,
    capTop: true,
    sampleVertex: (u, v, theta) => evalHeadPoint(lerp(-0.003, 0.264, v), theta),
  });
}

function buildHairLockGeometry(points, {
  widthStart = 0.028,
  widthMid = 0.034,
  widthEnd = 0.0018,
  thickStart = 0.011,
  thickMid = 0.015,
  thickEnd = 0.0015,
  headCenter = new THREE.Vector3(0, 0.135, -0.005),
  ridgeBoost = 0.18,
  twist = 0,
  uOffset = 0,
  uSpan = 0.18,
  steps = 30,
  radialSegs = 14,
} = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const positions = [];
  const uvs = [];
  const indices = [];

  const T = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const P = new THREE.Vector3();

  for (let j = 0; j <= steps; j++) {
    const t = j / steps;
    curve.getPoint(t, P);
    curve.getTangent(t, T).normalize();

    N.subVectors(P, headCenter);
    if (N.lengthSq() < 1e-6) N.set(0, 0, 1);
    N.addScaledVector(T, -N.dot(T));
    if (N.lengthSq() < 1e-6) N.set(0, 0, 1).addScaledVector(T, -T.z);
    N.normalize();

    B.crossVectors(T, N).normalize();

    if (twist !== 0) {
      const ang = twist * t;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const nx = N.x * ca + B.x * sa;
      const ny = N.y * ca + B.y * sa;
      const nz = N.z * ca + B.z * sa;
      B.set(B.x * ca - N.x * sa, B.y * ca - N.y * sa, B.z * ca - N.z * sa).normalize();
      N.set(nx, ny, nz).normalize();
    }

    let hw, ht;
    if (t < 0.35) {
      const k = smoothstep(0, 0.35, t);
      hw = lerp(widthStart, widthMid, k);
      ht = lerp(thickStart, thickMid, k);
    } else {
      const k = Math.pow((t - 0.35) / 0.65, 1.45);
      hw = lerp(widthMid, widthEnd, k);
      ht = lerp(thickMid, thickEnd, k);
    }

    for (let i = 0; i <= radialSegs; i++) {
      const phi = ((i % radialSegs) / radialSegs) * Math.PI * 2;
      const sp = Math.sin(phi);
      const cp = Math.cos(phi);
      const ridge = cp > 0 ? 1 + ridgeBoost * Math.pow(cp, 2) * (1 - Math.abs(sp) * 0.5) : 0.76;
      const wFactor = Math.sign(sp) * Math.pow(Math.abs(sp), 0.90);

      const vx = P.x + B.x * (hw * wFactor) + N.x * (ht * cp * ridge);
      const vy = P.y + B.y * (hw * wFactor) + N.y * (ht * cp * ridge);
      const vz = P.z + B.z * (hw * wFactor) + N.z * (ht * cp * ridge);
      positions.push(vx, vy, vz);
      uvs.push(uOffset + (i / radialSegs) * uSpan, 1 - t);
    }
  }

  const stride = radialSegs + 1;
  for (let j = 0; j < steps; j++) {
    for (let i = 0; i < radialSegs; i++) {
      const p00 = j * stride + i;
      const p10 = p00 + 1;
      const p01 = p00 + stride;
      const p11 = p01 + 1;
      indices.push(p00, p10, p11, p00, p11, p01);
    }
  }

  const capRing = (rowBase, flip) => {
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < radialSegs; i++) {
      cx += positions[(rowBase + i) * 3 + 0];
      cy += positions[(rowBase + i) * 3 + 1];
      cz += positions[(rowBase + i) * 3 + 2];
    }
    cx /= radialSegs; cy /= radialSegs; cz /= radialSegs;
    const cIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(uOffset + 0.5 * uSpan, flip ? 1 : 0);
    for (let i = 0; i < radialSegs; i++) {
      if (flip) indices.push(cIdx, rowBase + i + 1, rowBase + i);
      else indices.push(cIdx, rowBase + i, rowBase + i + 1);
    }
  };
  capRing(0, true);
  capRing(steps * stride, false);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

// ============================================================================
// Main Character Builder: Nagisa Furukawa (reference.png)
// ============================================================================

export function buildCharacter() {
  const root = new THREE.Group();
  root.name = "character";

  // ---- 1. Required 19-Bone Skeleton (Identity / Zero Rest Rotations) ----
  // Sleek petite anime shoulders (+-0.110, 1.134) tucked smoothly beneath the
  // sloping white sailor collar, with a natural relaxed ~9-deg rest hang.
  const B = {
    HIPS: 0, SPINE: 1, CHEST: 2, NECK: 3, HEAD: 4,
    L_SHOULDER: 5, L_UPPER_ARM: 6, L_LOWER_ARM: 7, L_HAND: 8,
    R_SHOULDER: 9, R_UPPER_ARM: 10, R_LOWER_ARM: 11, R_HAND: 12,
    L_UPPER_LEG: 13, L_LOWER_LEG: 14, L_FOOT: 15,
    R_UPPER_LEG: 16, R_LOWER_LEG: 17, R_FOOT: 18,
  };

  const boneDefs = [
    ["hips",          null,             [ 0.000,  0.780,  0.000]],
    ["spine",         "hips",           [ 0.000,  0.920,  0.000]],
    ["chest",         "spine",          [ 0.000,  1.060,  0.000]],
    ["neck",          "chest",          [ 0.000,  1.215,  0.000]],
    ["head",          "neck",           [ 0.000,  1.275,  0.000]],
    ["leftShoulder",  "chest",          [ 0.052,  1.158, -0.004]],
    ["leftUpperArm",  "leftShoulder",   [ 0.110,  1.134, -0.004]],
    ["leftLowerArm",  "leftUpperArm",   [ 0.142,  0.950, -0.004]],
    ["leftHand",      "leftLowerArm",   [ 0.174,  0.768,  0.006]],
    ["rightShoulder", "chest",          [-0.052,  1.158, -0.004]],
    ["rightUpperArm", "rightShoulder",  [-0.110,  1.134, -0.004]],
    ["rightLowerArm", "rightUpperArm",  [-0.142,  0.950, -0.004]],
    ["rightHand",     "rightLowerArm",  [-0.174,  0.768,  0.006]],
    ["leftUpperLeg",  "hips",           [ 0.054,  0.755,  0.000]],
    ["leftLowerLeg",  "leftUpperLeg",   [ 0.054,  0.448,  0.005]],
    ["leftFoot",      "leftLowerLeg",   [ 0.054,  0.088, -0.005]],
    ["rightUpperLeg", "hips",           [-0.054,  0.755,  0.000]],
    ["rightLowerLeg", "rightUpperLeg",  [-0.054,  0.448,  0.005]],
    ["rightFoot",     "rightLowerLeg",  [-0.054,  0.088, -0.005]],
  ];

  const boneMap = {};
  const worldPos = {};
  const bones = [];

  for (const [name, parentName, wp] of boneDefs) {
    const bone = new THREE.Bone();
    bone.name = name;
    worldPos[name] = wp;
    boneMap[name] = bone;
    bones.push(bone);
    if (parentName === null) {
      bone.position.set(wp[0], wp[1], wp[2]);
      root.add(bone);
    } else {
      const pwp = worldPos[parentName];
      bone.position.set(wp[0] - pwp[0], wp[1] - pwp[1], wp[2] - pwp[2]);
      boneMap[parentName].add(bone);
    }
  }

  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);

  // ---- 2. Calibrated Anime Cel Materials & Ink Outlines ----
  // Calibrated under template.html's DirectionalLight(2.5) + HemisphereLight(1.5)
  // so lit values sit around 0.85-0.95 linear without channel clipping/yellowing!
  const skinRamp = makeToonRamp([[0.0, 0.56, 0.035], [0.40, 0.72, 0.035], [0.80, 0.76, 0.035]]);
  const clothRamp = makeToonRamp([[0.0, 0.50, 0.028], [0.44, 0.70, 0.028], [0.82, 0.76, 0.028]]);
  const hairRamp = makeToonRamp([[0.0, 0.50, 0.022], [0.42, 0.72, 0.022], [0.78, 0.80, 0.022]]);

  const skinMat = makeAnimeToonMaterial({
    color: 0xfbe0d2, // warm rosy peach-porcelain
    gradientMap: skinRamp,
  });

  const hairMat = makeAnimeToonMaterial({
    color: 0xffffff,
    map: makeHairTexture(),
    gradientMap: hairRamp,
  });

  const blazerMat = makeAnimeToonMaterial({
    color: 0xf5e1b5, // distinct warm pastel cream-vanilla blazer matching reference.png
    gradientMap: clothRamp,
  });

  const turtleneckMat = makeAnimeToonMaterial({
    color: 0x414c75, // muted anime slate-navy matching reference.png
    gradientMap: clothRamp,
  }, 0.0);

  const skirtMat = makeAnimeToonMaterial({
    color: 0x333e6b, // rich uniform navy matching reference.png
    gradientMap: clothRamp,
  }, 0.0);

  const sailorCollarMat = makeAnimeToonMaterial({
    color: 0xffffff,
    map: makeSailorBorderTexture(),
    gradientMap: clothRamp,
  }, 0.0);

  const cuffMat = makeAnimeToonMaterial({
    color: 0xffffff,
    map: makeCuffTexture(),
    gradientMap: clothRamp,
  }, 0.0);

  const buttonMat = makeAnimeToonMaterial({
    color: 0xf4f5fa,
    gradientMap: clothRamp,
  }, 0.0);

  const sockMat = makeAnimeToonMaterial({
    color: 0xeeeff6,
    gradientMap: clothRamp,
  }, 0.0);

  const loaferMat = makeAnimeToonMaterial({
    color: 0x5e3730,
    gradientMap: hairRamp,
  }, 0.0);

  const loaferSoleMat = makeAnimeToonMaterial({
    color: 0x2e1916,
    gradientMap: hairRamp,
  }, 0.0);

  const hairClipMat = makeAnimeToonMaterial({
    color: 0xd93850,
    gradientMap: clothRamp,
  }, 0.0);

  const darkCavityMat = new THREE.MeshBasicMaterial({ color: 0x24181a });

  // Clean anime ink outlines
  const skinOutlineMat = new THREE.MeshBasicMaterial({ color: 0x5c342c, side: THREE.BackSide });
  const hairOutlineMat = new THREE.MeshBasicMaterial({ color: 0x3b1814, side: THREE.BackSide });
  const blazerOutlineMat = new THREE.MeshBasicMaterial({ color: 0x69543e, side: THREE.BackSide });
  const navyOutlineMat = new THREE.MeshBasicMaterial({ color: 0x181c36, side: THREE.BackSide });
  const whiteOutlineMat = new THREE.MeshBasicMaterial({ color: 0x5b5d72, side: THREE.BackSide });
  const shoeOutlineMat = new THREE.MeshBasicMaterial({ color: 0x291412, side: THREE.BackSide });

  // ---- 3. Skinned Neck + Navy Mock-Turtleneck Inner Shirt ----
  const neckSkinGeom = buildLoftedTube({
    ny: 10,
    nx: 28,
    sampleVertex: (u, v, theta) => {
      const y = lerp(1.225, 1.310, v);
      const r = lerp(0.035, 0.032, v);
      return { x: r * Math.sin(theta), y, z: r * 0.94 * Math.cos(theta) + 0.004 };
    },
    skinFn: (x, y) => {
      const wHead = smoothstep(1.250, 1.295, y);
      const wChest = 1 - smoothstep(1.225, 1.250, y);
      const wNeck = Math.max(0, 1 - wHead - wChest);
      return normalizeWeights([B.CHEST, B.NECK, B.HEAD, 0], [wChest, wNeck, wHead, 0]);
    },
  });
  addSkinnedWithOutline(root, skeleton, neckSkinGeom, skinMat, skinOutlineMat, 0.0017);

  // Navy mock-turtleneck inner shirt: tucked cleanly inside blazer below y=1.116,
  // and filling 100% of the sailor-collar V-opening above y=1.120 with zero protrusion below the V-tip!
  const turtleTable = [
    [1.095, 0.062, 0.064, 0.052, 0.004],
    [1.118, 0.062, 0.072, 0.052, 0.004],
    [1.135, 0.064, 0.085, 0.054, 0.005],
    [1.170, 0.058, 0.066, 0.050, 0.004],
    [1.202, 0.043, 0.042, 0.040, 0.004],
    [1.232, 0.040, 0.038, 0.038, 0.004],
    [1.252, 0.039, 0.037, 0.037, 0.004],
  ];
  const turtleGeom = buildLoftedTube({
    ny: 22,
    nx: 36,
    capTop: true,
    sampleVertex: (u, v, theta) => {
      const y = lerp(1.075, 1.252, v);
      const [rx, rzF, rzB, zc] = evalProfile(turtleTable, y);
      const s = Math.sin(theta), c = Math.cos(theta);
      const fold = y > 1.15 && c > 0.2 ? 0.0015 * Math.sin((y - 1.15) * 140) * Math.max(0, c) : 0;
      const rz = (c >= 0 ? rzF : rzB) + fold;
      return { x: (rx + fold * 0.4) * s, y, z: zc + rz * c };
    },
    skinFn: (x, y) => {
      const wNeck = smoothstep(1.185, 1.235, y);
      const wHead = smoothstep(1.235, 1.265, y) * 0.25;
      const wChest = Math.max(0, 1 - wNeck - wHead);
      return normalizeWeights([B.CHEST, B.NECK, B.HEAD, 0], [wChest, wNeck, wHead, 0]);
    },
  });
  addSkinnedWithOutline(root, skeleton, turtleGeom, turtleneckMat, navyOutlineMat, 0.0018);

  // ---- 4. Skinned 24-Fold Navy Pleated Mini Skirt + Under-Shorts Cap ----
  const NUM_PLEATS = 24;
  const skirtTable = [
    [0.650, 0.165, 0.128, 0.130, 0.002],
    [0.705, 0.145, 0.112, 0.114, 0.001],
    [0.760, 0.123, 0.094, 0.096, 0.000],
    [0.805, 0.101, 0.077, 0.080, 0.000],
    [0.828, 0.093, 0.071, 0.074, 0.000],
  ];

  const skirtSkinWeight = (x, y, z) => {
    const down = 1 - smoothstep(0.650, 0.800, y);
    const frontBias = smoothstep(-0.04, 0.09, z) * 0.45 + 0.55;
    const legInfluence = down * (0.28 + 0.44 * frontBias);
    const lShare = smoothstep(-0.025, 0.045, x);
    const rShare = 1 - lShare;
    const wL = legInfluence * lShare;
    const wR = legInfluence * rShare;
    const wSpine = smoothstep(0.790, 0.830, y) * 0.25;
    const wHips = Math.max(0, 1 - wL - wR - wSpine);
    return normalizeWeights([B.HIPS, B.SPINE, B.L_UPPER_LEG, B.R_UPPER_LEG], [wHips, wSpine, wL, wR]);
  };

  const skirtGeom = buildLoftedTube({
    ny: 24,
    nx: NUM_PLEATS * 5,
    capTop: true,
    sampleVertex: (u, v, theta) => {
      const y = lerp(0.650, 0.828, v);
      const [rx, rzF, rzB, zc] = evalProfile(skirtTable, y);
      const s = Math.sin(theta), c = Math.cos(theta);

      const phase = ((theta / (Math.PI * 2)) * NUM_PLEATS) % 1;
      let pleatWave;
      if (phase < 0.66) {
        pleatWave = 0.4 + 0.6 * (phase / 0.66);
      } else if (phase < 0.82) {
        const k = (phase - 0.66) / 0.16;
        pleatWave = 1.0 - 2.0 * k;
      } else {
        const k = (phase - 0.82) / 0.18;
        pleatWave = -1.0 + 1.4 * k;
      }
      const pleatDepth = lerp(0.0085, 0.0012, smoothstep(0.650, 0.815, y));
      const dr = pleatWave * pleatDepth;
      const rz = (c >= 0 ? rzF : rzB) + dr;
      return { x: (rx + dr) * s, y, z: zc + rz * c };
    },
    skinFn: (x, y, z) => skirtSkinWeight(x, y, z),
  });
  addSkinnedWithOutline(root, skeleton, skirtGeom, skirtMat, navyOutlineMat, 0.0020);

  const innerSkirtCap = buildLoftedTube({
    ny: 8,
    nx: 32,
    capBottom: true,
    sampleVertex: (u, v, theta) => {
      const y = lerp(0.695, 0.785, v);
      const rx = lerp(0.116, 0.096, v);
      const rz = lerp(0.086, 0.072, v);
      return { x: rx * Math.sin(theta), y, z: rz * Math.cos(theta) };
    },
    skinFn: (x, y, z) => skirtSkinWeight(x, y, z),
  });
  const innerSkirtMesh = new THREE.SkinnedMesh(innerSkirtCap, turtleneckMat);
  innerSkirtMesh.bind(skeleton);
  root.add(innerSkirtMesh);

  // ---- 5. Skinned Tailored Cream Blazer Body + 4 Pearl Buttons + 2 Pocket Flaps + Crest ----
  // Narrower, gracefully sloped petite shoulders tucked cleanly BELOW the white sailor collar!
  const blazerTable = [
    [0.758, 0.138, 0.104, 0.104, 0.002], // flared peplum bottom hem
    [0.825, 0.122, 0.092, 0.090, 0.002], // hip curve
    [0.895, 0.104, 0.080, 0.076, 0.002], // lower waist
    [0.950, 0.092, 0.075, 0.071, 0.002], // narrowest nipped waist
    [1.015, 0.100, 0.086, 0.075, 0.004], // under-bust ribcage
    [1.072, 0.106, 0.097, 0.079, 0.005], // soft feminine bust contour
    [1.122, 0.112, 0.085, 0.078, 0.001], // upper chest
    [1.154, 0.110, 0.068, 0.068, -0.002], // sloped shoulder (tucked under sailor collar!)
    [1.174, 0.076, 0.052, 0.054, -0.002], // inner collar base (well below sailor collar y=1.19..1.21)
  ];

  const blazerSkinFn = (x, y, z) => {
    const wHips = 1 - smoothstep(0.81, 0.94, y);
    const wChest = smoothstep(0.96, 1.09, y);
    const wSpine = Math.max(0, 1 - wHips - wChest);

    const lowHem = (1 - smoothstep(0.755, 0.825, y)) * smoothstep(0.0, 0.08, z) * 0.26;
    const lLeg = lowHem * smoothstep(-0.01, 0.05, x);
    const rLeg = lowHem * (1 - smoothstep(-0.05, 0.01, x));
    const torsoScale = 1 - lLeg - rLeg;

    return normalizeWeights(
      [B.HIPS, B.SPINE, B.CHEST, lLeg >= rLeg ? B.L_UPPER_LEG : B.R_UPPER_LEG],
      [wHips * torsoScale, wSpine * torsoScale, wChest * torsoScale, Math.max(lLeg, rLeg)]
    );
  };

  const blazerGeom = buildLoftedTube({
    ny: 36,
    nx: 64,
    capBottom: true,
    capTop: true,
    sampleVertex: (u, v, theta) => {
      let y = lerp(0.758, 1.174, v);
      const s = Math.sin(theta), c = Math.cos(theta);

      // Center-front inverted-V blazer cutaway split at bottom hem (reveals navy skirt pleat!)
      if (c > 0.7 && Math.abs(s) < 0.16 && v < 0.25) {
        const notch = (1 - Math.abs(s) / 0.16) * (1 - v / 0.25);
        y += 0.045 * notch;
      }
      // Subtle center-back vent notch
      if (c < -0.8 && Math.abs(s) < 0.09 && v < 0.16) {
        const vent = (1 - Math.abs(s) / 0.09) * (1 - v / 0.16);
        y += 0.020 * vent;
      }

      // Front V-neck cutout strictly ABOVE the sailor collar's outer V-tip (y=1.114)
      // so zero turtleneck pokes out below the V-tip and zero blazer pokes inside the V!
      let vNeckRecess = 0;
      if (c > 0.38 && y > 1.116) {
        const vMask = (1 - Math.min(1, Math.abs(s) / 0.52)) * smoothstep(1.116, 1.174, y);
        y -= 0.050 * vMask;
        vNeckRecess = 0.022 * vMask;
      }

      const [rx2, rzF2, rzB2, zc2] = evalProfile(blazerTable, y);
      let x = rx2 * s;
      let rz = (c >= 0 ? rzF2 : rzB2) - vNeckRecess;

      // Natural two-cup anime bust shaping
      if (c > 0.25 && vNeckRecess < 0.004) {
        const bustY = Math.exp(-Math.pow((y - 1.070) / 0.046, 2));
        const bustSep = 0.82 + 0.24 * Math.exp(-Math.pow((Math.abs(s) - 0.36) / 0.24, 2));
        rz *= 1 + 0.052 * bustY * (bustSep - 0.85);
      }

      // Subtle center-front button placket overlap step
      if (c > 0.92 && y > 0.80 && y < 1.115 && vNeckRecess < 0.003) {
        if (s > -0.04 && s < 0.10) {
          rz += 0.0026;
        }
      }

      let z = zc2 + rz * c;
      return { x, y, z };
    },
    skinFn: (x, y, z) => blazerSkinFn(x, y, z),
  });
  addSkinnedWithOutline(root, skeleton, blazerGeom, blazerMat, blazerOutlineMat, 0.0022);

  function attachToBlazerSkin(geom, mat, outlineMat = null, outlineThick = 0.0013) {
    const pos = geom.attributes.position;
    const si = [], sw = [];
    for (let i = 0; i < pos.count; i++) {
      const w = blazerSkinFn(pos.getX(i), pos.getY(i), pos.getZ(i));
      si.push(w[0], w[1], w[2], w[3]);
      sw.push(w[4], w[5], w[6], w[7]);
    }
    geom.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
    geom.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
    return addSkinnedWithOutline(root, skeleton, geom, mat, outlineMat, outlineThick);
  }

  // 4 White Pearl Front Buttons (matching reference.png!)
  const buttonHeights = [1.096, 1.019, 0.940, 0.864];
  for (const by of buttonHeights) {
    const [, rzF, , zc] = evalProfile(blazerTable, by);
    const btnGeom = new THREE.CylinderGeometry(0.0080, 0.0080, 0.0046, 18);
    btnGeom.rotateX(Math.PI / 2);
    btnGeom.scale(0.88, 1.06, 1.0);
    btnGeom.translate(-0.003, by, zc + rzF + 0.0040);
    attachToBlazerSkin(btnGeom, buttonMat, whiteOutlineMat, 0.0013);
  }

  // 2 Waist Pocket Flaps (preserving positive +lx -> +theta orientation on BOTH sides so normals stay outward!)
  for (const side of [-1, 1]) {
    const py = 0.876;
    const [rxP] = evalProfile(blazerTable, py);
    const flapGeom = new THREE.BoxGeometry(0.043, 0.014, 0.0045, 6, 2, 1);
    const fPos = flapGeom.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const lx = fPos.getX(i);
      const ly = fPos.getY(i);
      const lz = fPos.getZ(i);
      // Do NOT multiply lx by `side`, otherwise triangle winding inverts on side = -1!
      const theta = side * 0.46 + (lx / rxP) * 0.88;
      const yCur = py + ly - side * lx * 0.09;
      const [rxC, rzFC, , zcC] = evalProfile(blazerTable, yCur);
      const surfX = rxC * Math.sin(theta);
      const surfZ = zcC + rzFC * Math.cos(theta);
      const nx = Math.sin(theta), nz = Math.cos(theta);
      fPos.setXYZ(i, surfX + nx * (lz + 0.0026), yCur, surfZ + nz * (lz + 0.0026));
    }
    flapGeom.computeVertexNormals();
    attachToBlazerSkin(flapGeom, blazerMat, blazerOutlineMat, 0.0012);
  }

  // Left-Chest Hikarizaka School Crest Emblem (+x)
  {
    const crestMat = makeAnimeToonMaterial({
      color: 0xffffff,
      map: makeCrestEmblemTexture(),
      gradientMap: clothRamp,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    }, 0.0);
    const crestGeom = new THREE.PlaneGeometry(0.048, 0.054, 8, 8);
    const cPos = crestGeom.attributes.position;
    const cy = 1.060;
    for (let i = 0; i < cPos.count; i++) {
      const lx = cPos.getX(i);
      const ly = cPos.getY(i);
      const yCur = cy + ly;
      const [rxC, rzFC, , zcC] = evalProfile(blazerTable, yCur);
      const theta = 0.50 + lx / Math.max(0.06, rxC);
      const s = Math.sin(theta), c = Math.cos(theta);
      const bustY = Math.exp(-Math.pow((yCur - 1.070) / 0.046, 2));
      const bustSep = 0.82 + 0.24 * Math.exp(-Math.pow((Math.abs(s) - 0.36) / 0.24, 2));
      const rz = rzFC * (1 + 0.052 * bustY * (bustSep - 0.85));
      const surfX = rxC * s;
      const surfZ = zcC + rz * c;
      cPos.setXYZ(i, surfX + s * 0.0036, yCur, surfZ + c * 0.0036);
    }
    crestGeom.computeVertexNormals();
    attachToBlazerSkin(crestGeom, crestMat, null, 0);
  }

  // ---- 6. Skinned 3D White Sailor Collar (Front V-Lapels + Sloped Shoulders + Rectangular Back Flap) ----
  // Weighted cleanly to chest + neck (ZERO arm pull so the back flap NEVER drags under the armpit during wave!)
  // and contoured generously over the shoulders so zero yellow blazer pokes through!
  {
    const nu = 76;
    const nv = 14;
    const topPts = [];
    const botPts = [];

    function sampleCollarPoint(u, v) {
      const theta = u * Math.PI * 2;
      const s = Math.sin(theta);
      const c = Math.cos(theta);

      // Inner neck opening curve (v = 1) hugging the dark navy turtleneck cleanly
      let inX, inY, inZ;
      if (c > 0.18) {
        const frontT = (c - 0.18) / 0.82;
        inX = s * lerp(0.045, 0.006, Math.pow(frontT, 1.35));
        inY = lerp(1.208, 1.120, Math.pow(frontT, 1.50));
        inZ = lerp(0.012, 0.094, Math.pow(frontT, 1.08));
      } else {
        inX = 0.044 * s;
        inY = 1.208 + 0.005 * (-c);
        inZ = 0.004 + 0.043 * c;
      }

      // Outer double-striped border curve (v = 0)
      let outX, outY, outZ;
      const signX = s >= 0 ? 1 : -1;

      if (c >= 0.04) {
        // Front V-lapels sweeping from V-tip (0, 1.112) up over sloped shoulders (+-0.146, 1.168)
        const k = smoothstep(1.0, 0.04, c);
        outX = signX * lerp(0.002, 0.146, Math.pow(k, 0.80));
        outY = lerp(1.112, 1.168, Math.pow(k, 0.82)) - 0.004 * Math.sin(k * Math.PI);
        const [, rzFB, , zcB] = evalProfile(blazerTable, Math.min(1.16, outY));
        outZ = lerp(zcB + rzFB + 0.011, 0.008, Math.pow(k, 1.05));
      } else {
        // Sloped shoulder -> Tailored Rectangular Back Sailor Flap (tapered to +-0.096 within back torso width so it never peeks out under raised armpits!)
        const b = smoothstep(-0.04, -0.72, c);
        const backHoriz = Math.max(-1, Math.min(1, s / 0.72));
        const squareX = signX * 0.096 * Math.min(1, Math.abs(backHoriz));
        outX = lerp(signX * 0.146, squareX, b);
        outY = lerp(1.168, 1.058, Math.pow(b, 0.82));
        const [, , rzBB, zcB] = evalProfile(blazerTable, Math.max(1.04, Math.min(1.16, outY)));
        outZ = lerp(0.006, zcB - rzBB - 0.011, Math.pow(b, 0.65));
      }

      const arch = Math.sin(v * Math.PI);
      const x = lerp(outX, inX, v);
      let y = lerp(outY, inY, v) + 0.015 * arch;
      let z = lerp(outZ, inZ, v) + (c >= 0 ? 0.008 : -0.007) * arch;

      // Guarantee collar sits cleanly outside the blazer surface everywhere (zero yellow poke-through!)
      if (y < 1.180) {
        const [rxB, rzFB, rzBB, zcB] = evalProfile(blazerTable, Math.max(0.95, y));
        const rzB = z >= zcB ? rzFB : rzBB;
        const ell = Math.hypot(x / (rxB + 0.011), (z - zcB) / (rzB + 0.011));
        if (ell < 1.0 && ell > 1e-4) {
          const push = 1.0 / ell;
          z = zcB + (z - zcB) * push;
        }
      }

      return new THREE.Vector3(x, y, z);
    }

    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const rowT = [], rowB = [];
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        const p = sampleCollarPoint(u, v);
        const n = new THREE.Vector3(p.x * 0.65, 0.60, p.z).normalize();
        rowT.push(p.clone().addScaledVector(n, 0.0025));
        rowB.push(p.clone().addScaledVector(n, -0.0015));
      }
      topPts.push(rowT);
      botPts.push(rowB);
    }

    const positions = [], uvs = [], skinIndices = [], skinWeights = [], indices = [];
    const collarSkin = (p) => {
      const wNeck = smoothstep(1.185, 1.220, p.y) * 0.40;
      const wChest = 1 - wNeck;
      return normalizeWeights([B.CHEST, B.NECK, 0, 0], [wChest, wNeck, 0, 0]);
    };

    const stride = nu + 1;
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      for (let i = 0; i <= nu; i++) {
        const p = topPts[j][i];
        positions.push(p.x, p.y, p.z);
        uvs.push((i / nu) * 4, v);
        const sw = collarSkin(p);
        skinIndices.push(sw[0], sw[1], sw[2], sw[3]);
        skinWeights.push(sw[4], sw[5], sw[6], sw[7]);
      }
    }
    const botOffset = positions.length / 3;
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      for (let i = 0; i <= nu; i++) {
        const p = botPts[j][i];
        positions.push(p.x, p.y, p.z);
        uvs.push((i / nu) * 4, v);
        const sw = collarSkin(p);
        skinIndices.push(sw[0], sw[1], sw[2], sw[3]);
        skinWeights.push(sw[4], sw[5], sw[6], sw[7]);
      }
    }

    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = j * stride + i, b = a + 1, c = a + stride, d = c + 1;
        indices.push(a, b, d, a, d, c);
        const a2 = botOffset + a, b2 = botOffset + b, c2 = botOffset + c, d2 = botOffset + d;
        indices.push(a2, d2, b2, a2, c2, d2);
      }
    }
    for (let i = 0; i < nu; i++) {
      const t0 = i, t1 = i + 1, b0 = botOffset + i, b1 = botOffset + i + 1;
      indices.push(t0, b0, b1, t0, b1, t1);
      const tn0 = nv * stride + i, tn1 = tn0 + 1, bn0 = botOffset + tn0, bn1 = bn0 + 1;
      indices.push(tn0, tn1, bn1, tn0, bn1, bn0);
    }

    const collarGeom = new THREE.BufferGeometry();
    collarGeom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    collarGeom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    collarGeom.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4));
    collarGeom.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4));
    collarGeom.setIndex(indices);
    collarGeom.computeVertexNormals();
    addSkinnedWithOutline(root, skeleton, collarGeom, sailorCollarMat, whiteOutlineMat, 0.0017);
  }

  // ---- 7. Skinned Sleek Sloped Blazer Sleeves + Striped Cuffs + Sculpted Hands ----
  // Spherical shoulder dome is centered precisely at UpperArm joint (+-0.110, 1.134, -0.004)
  // with sleek radius 0.036 so its top (y = 1.170) tucks smoothly under the sailor collar
  // in rest pose AND rotates cleanly without shoulder-pad boxiness during the wave!
  for (const side of [1, -1]) {
    const isLeft = side === 1;
    const upperIdx = isLeft ? B.L_UPPER_ARM : B.R_UPPER_ARM;
    const lowerIdx = isLeft ? B.L_LOWER_ARM : B.R_LOWER_ARM;
    const handBone = isLeft ? boneMap.leftHand : boneMap.rightHand;

    const pSh = new THREE.Vector3(side * 0.110, 1.134, -0.004);
    const pEl = new THREE.Vector3(side * 0.142, 0.950, -0.004);
    const pWr = new THREE.Vector3(side * 0.174, 0.768,  0.006);
    const armDir = new THREE.Vector3().subVectors(pEl, pSh).normalize();
    const pCapTop = pSh.clone().addScaledVector(armDir, -0.031);
    const armCurve = new THREE.CatmullRomCurve3([pCapTop, pSh, pEl, pWr]);

    const sleeveSkin = (t) => {
      const wLower = smoothstep(0.47, 0.63, t);
      return normalizeWeights([upperIdx, lowerIdx, 0, 0], [1 - wLower, wLower, 0, 0]);
    };

    const sleeveGeom = buildLoftedTube({
      ny: 30,
      nx: 28,
      capTop: true,
      capBottom: true,
      sampleVertex: (u, v, theta) => {
        const t = lerp(0.88, 0.0, v);
        const cPt = armCurve.getPoint(t);
        let r;
        if (t < 0.10) {
          const dome = Math.sqrt(Math.max(0.01, 1 - Math.pow((0.10 - t) / 0.10, 2)));
          r = 0.037 * dome;
        } else {
          const k = (t - 0.10) / 0.78;
          r = lerp(0.037, 0.043, Math.pow(k, 0.75));
        }
        // Orient sleeve cross-section orthogonal to natural sloped arm direction
        const tang = armCurve.getTangent(t);
        const nx = Math.cos(Math.atan2(tang.x, -tang.y));
        const ny = Math.sin(Math.atan2(tang.x, -tang.y));
        const radX = r * Math.sin(theta);
        return {
          x: cPt.x + radX * nx,
          y: cPt.y + radX * ny,
          z: cPt.z + r * 0.93 * Math.cos(theta),
          u,
          v,
        };
      },
      skinFn: (x, y, z, u, v) => sleeveSkin(lerp(0.88, 0.0, v)),
    });
    addSkinnedWithOutline(root, skeleton, sleeveGeom, blazerMat, blazerOutlineMat, 0.0020);

    // Turned-Back White & Double-Crimson-Striped Cuff
    const cuffGeom = buildLoftedTube({
      ny: 12,
      nx: 30,
      capTop: true,
      capBottom: true,
      sampleVertex: (u, v, theta) => {
        const t = lerp(1.01, 0.77, v);
        const cPt = armCurve.getPoint(t);
        const tang = armCurve.getTangent(t);
        const ang = Math.atan2(tang.x, -tang.y);
        const flare = lerp(0.052, 0.044, v);
        const radX = flare * Math.sin(theta);
        return {
          x: cPt.x + radX * Math.cos(ang),
          y: cPt.y + radX * Math.sin(ang),
          z: cPt.z + flare * 0.90 * Math.cos(theta),
          u,
          v,
        };
      },
      skinFn: () => normalizeWeights([lowerIdx, 0, 0, 0], [1, 0, 0, 0]),
    });
    addSkinnedWithOutline(root, skeleton, cuffGeom, cuffMat, whiteOutlineMat, 0.0019);

    const cuffHole = new THREE.CylinderGeometry(0.044, 0.044, 0.008, 24);
    cuffHole.scale(1.0, 1.0, 0.88);
    cuffHole.rotateZ(side * 0.16);
    cuffHole.translate(0, 0.002, 0);
    handBone.add(new THREE.Mesh(cuffHole, darkCavityMat));

    // Sculpted Expressive Anime Hand (matching reference.png open-palm A-pose & wave orientation!)
    const handGroup = new THREE.Group();
    handGroup.rotation.z = side * 0.16;  // aligns naturally with sloped forearm
    handGroup.rotation.y = -side * 0.18;
    handBone.add(handGroup);

    const wristGeom = new THREE.CylinderGeometry(0.016, 0.018, 0.036, 16);
    wristGeom.scale(1.04, 1.0, 0.78);
    wristGeom.translate(0, -0.004, 0);
    addRigidWithOutline(handGroup, wristGeom, skinMat, skinOutlineMat, 0.0014);

    const palmGeom = new THREE.SphereGeometry(0.024, 18, 14);
    palmGeom.scale(1.02, 1.18, 0.54);
    palmGeom.translate(0, -0.031, 0.002);
    addRigidWithOutline(handGroup, palmGeom, skinMat, skinOutlineMat, 0.0014);

    const fingerSpecs = [
      { ox:  0.0150 * side, oy: -0.051, len: 0.039, r: 0.0050, splayZ:  0.15 * side, curlX: 0.05 },
      { ox:  0.0050 * side, oy: -0.054, len: 0.044, r: 0.0052, splayZ:  0.04 * side, curlX: 0.04 },
      { ox: -0.0050 * side, oy: -0.053, len: 0.041, r: 0.0050, splayZ: -0.06 * side, curlX: 0.05 },
      { ox: -0.0142 * side, oy: -0.049, len: 0.032, r: 0.0045, splayZ: -0.18 * side, curlX: 0.07 },
    ];
    for (const f of fingerSpecs) {
      const fg = new THREE.CapsuleGeometry(f.r, f.len - f.r * 2, 6, 12);
      fg.scale(0.95, 1.0, 0.85);
      fg.translate(0, -f.len * 0.5, 0);
      fg.rotateX(f.curlX);
      fg.rotateZ(f.splayZ);
      fg.translate(f.ox, f.oy, 0.003);
      addRigidWithOutline(handGroup, fg, skinMat, skinOutlineMat, 0.0012);
    }

    const thumbGeom = new THREE.CapsuleGeometry(0.0054, 0.024, 6, 12);
    thumbGeom.scale(0.95, 1.0, 0.86);
    thumbGeom.translate(0, -0.017, 0);
    thumbGeom.rotateZ(side * 0.70);
    thumbGeom.rotateX(0.10);
    thumbGeom.translate(side * 0.020, -0.029, 0.005);
    addRigidWithOutline(handGroup, thumbGeom, skinMat, skinOutlineMat, 0.0012);
  }

  // ---- 8. Skinned Anime Legs + Calf-High White Socks + Sculpted Brown Penny Loafers ----
  const legProfile = [
    [0.085, 0.028, 0.031, 0.000],
    [0.145, 0.027, 0.029, 0.000],
    [0.245, 0.036, 0.038, -0.004],
    [0.315, 0.041, 0.043, -0.006],
    [0.385, 0.038, 0.040, -0.002],
    [0.448, 0.038, 0.040, 0.004],
    [0.545, 0.044, 0.046, 0.003],
    [0.655, 0.050, 0.053, 0.001],
    [0.765, 0.054, 0.057, 0.000],
  ];

  for (const side of [1, -1]) {
    const isLeft = side === 1;
    const uLegIdx = isLeft ? B.L_UPPER_LEG : B.R_UPPER_LEG;
    const lLegIdx = isLeft ? B.L_LOWER_LEG : B.R_LOWER_LEG;
    const footIdx = isLeft ? B.L_FOOT : B.R_FOOT;
    const footBone = isLeft ? boneMap.leftFoot : boneMap.rightFoot;
    const legX = side * 0.054;

    const legSkinFn = (y) => {
      const wFoot = 1 - smoothstep(0.080, 0.135, y);
      const wUpper = smoothstep(0.415, 0.485, y);
      const wHips = smoothstep(0.735, 0.775, y) * 0.25;
      const wLower = Math.max(0, 1 - wFoot - wUpper);
      return normalizeWeights(
        [B.HIPS, uLegIdx, lLegIdx, footIdx],
        [wHips, Math.max(0, wUpper - wHips), wLower, wFoot]
      );
    };

    const bareLegGeom = buildLoftedTube({
      ny: 22,
      nx: 28,
      capTop: true,
      capBottom: true,
      sampleVertex: (u, v, theta) => {
        const y = lerp(0.380, 0.765, v);
        const [rx, rz, zOff] = evalProfile(legProfile, y);
        return { x: legX + rx * Math.sin(theta), y, z: zOff + rz * Math.cos(theta) };
      },
      skinFn: (x, y) => legSkinFn(y),
    });
    addSkinnedWithOutline(root, skeleton, bareLegGeom, skinMat, skinOutlineMat, 0.0019);

    const sockGeom = buildLoftedTube({
      ny: 22,
      nx: 28,
      capTop: true,
      capBottom: true,
      sampleVertex: (u, v, theta) => {
        const topY = 0.388 - 0.005 * (side * Math.sin(theta));
        const y = lerp(0.075, topY, v);
        const [rx, rz, zOff] = evalProfile(legProfile, y);
        const cuffBump = v > 0.90 ? 0.0014 * Math.sin(((v - 0.90) / 0.10) * Math.PI) : 0;
        const gather = Math.exp(-Math.pow((y - 0.115) / 0.018, 2)) * 0.0016;
        const pad = 0.0012 + cuffBump + gather;
        return { x: legX + (rx + pad) * Math.sin(theta), y, z: zOff + (rz + pad) * Math.cos(theta) };
      },
      skinFn: (x, y) => legSkinFn(y),
    });
    addSkinnedWithOutline(root, skeleton, sockGeom, sockMat, whiteOutlineMat, 0.0019);

    // Sculpted Brown Penny Loafer (sole touches ground y = 0.000 exactly)
    const shoeGroup = new THREE.Group();
    footBone.add(shoeGroup);

    function buildLoaferShell(yBot, yTop, ny, scaleXZ = 1.0, zShift = 0.0) {
      return buildLoftedTube({
        ny,
        nx: 32,
        capBottom: true,
        capTop: true,
        sampleVertex: (u, v, theta) => {
          const y = lerp(yBot, yTop, v);
          const s = Math.sin(theta), c = Math.cos(theta);
          const hNorm = (y - (-0.088)) / 0.095;
          let rx = lerp(0.043, 0.034, Math.pow(Math.max(0, hNorm), 0.85)) * scaleXZ;
          let zFront = lerp(0.116, 0.042, Math.pow(Math.max(0, Math.max(0, hNorm - 0.25) / 0.75), 0.75)) * scaleXZ;
          let zBack = lerp(0.046, 0.040, Math.max(0, hNorm)) * scaleXZ;

          if (c > 0 && hNorm > 0.28) {
            const dome = Math.min(1, (hNorm - 0.28) / 0.55);
            rx *= lerp(1.0, 0.88, dome * c);
          }
          let yAdj = y;
          if (v > 0.75 && yTop > -0.03) {
            const rimT = (v - 0.75) / 0.25;
            const tongue = Math.max(0, c) * 0.012;
            const counter = Math.max(0, -c) * 0.008;
            const sideCut = -Math.pow(Math.abs(s), 1.5) * 0.014;
            yAdj += rimT * (tongue + counter + sideCut);
          }

          const se = Math.pow(Math.abs(s), 1.85) + Math.pow(Math.abs(c), 1.85);
          const sqBoost = Math.pow(se, -1 / 1.85);
          const x = rx * s * lerp(1.0, sqBoost, 0.35);
          const z = zShift + (c >= 0 ? zFront : zBack) * c * lerp(1.0, sqBoost, 0.28);
          return { x, y: yAdj, z };
        },
      });
    }

    const soleGeom = buildLoaferShell(-0.088, -0.073, 4, 1.04, 0.005);
    addRigidWithOutline(shoeGroup, soleGeom, loaferSoleMat, shoeOutlineMat, 0.0015);

    const heelGeom = new THREE.CylinderGeometry(0.038, 0.039, 0.017, 20);
    heelGeom.scale(1.02, 1.0, 0.92);
    heelGeom.translate(0, -0.0795, -0.010);
    addRigidWithOutline(shoeGroup, heelGeom, loaferSoleMat, null, 0);

    const upperGeom = buildLoaferShell(-0.074, -0.002, 14, 1.0, 0.005);
    addRigidWithOutline(shoeGroup, upperGeom, loaferMat, shoeOutlineMat, 0.0017);

    const shoeInGeom = new THREE.CylinderGeometry(0.030, 0.032, 0.014, 20);
    shoeInGeom.scale(0.96, 1.0, 1.15);
    shoeInGeom.translate(0, -0.004, 0.002);
    shoeGroup.add(new THREE.Mesh(shoeInGeom, darkCavityMat));

    const apronPts = [];
    for (let i = 0; i <= 18; i++) {
      const a = lerp(-Math.PI * 0.45, Math.PI * 0.45, i / 18);
      apronPts.push(new THREE.Vector3(
        0.031 * Math.sin(a),
        -0.044 + 0.010 * (1 - Math.cos(a)),
        0.025 + 0.070 * Math.cos(a)
      ));
    }
    const apronGeom = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(apronPts), 20, 0.0024, 8, false);
    shoeGroup.add(new THREE.Mesh(apronGeom, loaferMat));
    const apronOut = new THREE.Mesh(buildOutlineGeometry(apronGeom, 0.0008), shoeOutlineMat);
    apronOut.customDepthMaterial = NO_SHADOW_DEPTH_MAT;
    shoeGroup.add(apronOut);

    const strapPts = [];
    for (let i = 0; i <= 14; i++) {
      const a = lerp(-1.12, 1.12, i / 14);
      strapPts.push(new THREE.Vector3(
        0.037 * Math.sin(a),
        -0.050 + 0.024 * Math.cos(a),
        0.042 + 0.014 * Math.cos(a)
      ));
    }
    const strapGeom = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strapPts), 18, 0.0068, 10, false);
    strapGeom.scale(1.0, 0.72, 1.35);
    strapGeom.translate(0, -0.009, -0.014);
    addRigidWithOutline(shoeGroup, strapGeom, loaferMat, shoeOutlineMat, 0.0011);
  }

  // ---- 9. Anime Head, Ears, Key/Clannad Large Expressive Eyes, Face Rig, & Chestnut Hair ----
  const headBone = boneMap.head;

  const headGeom = buildAnimeHeadGeometry();
  addRigidWithOutline(headBone, headGeom, skinMat, skinOutlineMat, 0.0020);

  for (const side of [1, -1]) {
    const earGeom = new THREE.SphereGeometry(0.018, 14, 12);
    earGeom.scale(0.45, 1.15, 0.72);
    earGeom.rotateY(side * -0.28);
    earGeom.rotateZ(side * -0.14);
    earGeom.translate(side * 0.094, 0.075, -0.002);
    addRigidWithOutline(headBone, earGeom, skinMat, skinOutlineMat, 0.0014);
  }

  // Dainty anime nose accent shadow dot
  {
    const noseDotMat = new THREE.MeshBasicMaterial({ color: 0x6b352c });
    const noseDotGeom = new THREE.SphereGeometry(0.0021, 8, 8);
    noseDotGeom.scale(0.62, 1.55, 0.55);
    noseDotGeom.translate(-0.0012, 0.063, 0.0975);
    headBone.add(new THREE.Mesh(noseDotGeom, noseDotMat));
  }

  // Exact conformal head surface projection matching evalHeadPoint()
  function headSurfaceZ(x, y, extraOffset = 0.002) {
    const [rx, rzF, , zc] = evalProfile(HEAD_PROFILE, y);
    const s = Math.max(-0.97, Math.min(0.97, x / Math.max(0.015, rx)));
    const c = Math.sqrt(Math.max(0, 1 - s * s));
    let z = zc + rzF * c;
    if (c > 0.25) {
      const eyeBand = Math.exp(-Math.pow((y - 0.095) / 0.035, 2));
      z -= 0.0065 * eyeBand * smoothstep(0.25, 0.85, c);
    }
    if (c > 0.15) {
      const cheekBand = Math.exp(-Math.pow((y - 0.046) / 0.030, 2));
      const cheekSide = Math.exp(-Math.pow((Math.abs(s) - 0.56) / 0.30, 2));
      z += 0.0055 * cheekBand * cheekSide;
    }
    return z + extraOffset;
  }

  function makeConformalPatch(w, h, segX, segY, cx, cy, zOff, shapeFn = null) {
    const geom = new THREE.PlaneGeometry(w, h, segX, segY);
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let lx = pos.getX(i);
      let ly = pos.getY(i);
      if (shapeFn) {
        const adj = shapeFn(lx / (w * 0.5), ly / (h * 0.5));
        lx = adj[0] * (w * 0.5);
        ly = adj[1] * (h * 0.5);
      }
      const wx = cx + lx;
      const wy = cy + ly;
      pos.setXYZ(i, wx, wy, headSurfaceZ(wx, wy, zOff));
    }
    geom.computeVertexNormals();
    return geom;
  }

  // Warm Rosy Key/Clannad Cheek Blush + Diagonal Anime Blush Strokes
  const blushCanvas = document.createElement("canvas");
  blushCanvas.width = 128;
  blushCanvas.height = 64;
  {
    const bctx = blushCanvas.getContext("2d");
    const rg = bctx.createRadialGradient(64, 32, 4, 64, 32, 54);
    rg.addColorStop(0.0, "rgba(242, 128, 120, 0.68)");
    rg.addColorStop(0.6, "rgba(242, 140, 132, 0.32)");
    rg.addColorStop(1.0, "rgba(242, 140, 132, 0.0)");
    bctx.fillStyle = rg;
    bctx.fillRect(0, 0, 128, 64);
    bctx.strokeStyle = "rgba(216, 96, 88, 0.55)";
    bctx.lineWidth = 3;
    for (let k = -2; k <= 2; k++) {
      bctx.beginPath();
      bctx.moveTo(56 + k * 11, 44);
      bctx.lineTo(68 + k * 11, 20);
      bctx.stroke();
    }
  }
  const blushTex = new THREE.CanvasTexture(blushCanvas);
  blushTex.colorSpace = THREE.SRGBColorSpace;
  const blushMat = new THREE.MeshBasicMaterial({
    map: blushTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  for (const side of [1, -1]) {
    const bg = makeConformalPatch(0.038, 0.019, 6, 4, side * 0.056, 0.056, 0.0022);
    headBone.add(new THREE.Mesh(bg, blushMat));
  }

  // Large Key/Clannad Expressive Amber-Brown Eyes (wide iris filling ~90% of eye width!)
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xf9f7fa });
  const lashMat = new THREE.MeshBasicMaterial({ color: 0x240905 });
  const creaseMat = new THREE.MeshBasicMaterial({ color: 0x7d4338 });
  const browMat = new THREE.MeshBasicMaterial({ color: 0x693026 });
  const sharedIrisTex = makeEyeIrisTexture();
  const eyeStates = [];

  for (const side of [1, -1]) {
    const ex = side * 0.049;
    const ey = 0.093;
    const ew = 0.044;
    const eh = 0.052;

    const eyeShapeFn = (nx, ny) => {
      const outer = side * nx;
      const archTop = 1 - 0.16 * nx * nx + 0.05 * outer;
      const archBot = 1 - 0.20 * nx * nx - 0.04 * outer;
      const sy = ny >= 0 ? ny * archTop : ny * archBot;
      return [nx, sy];
    };
    const scleraGeom = makeConformalPatch(ew, eh, 12, 12, ex, ey, 0.0018, eyeShapeFn);
    const scleraMesh = new THREE.Mesh(scleraGeom, scleraMat);
    headBone.add(scleraMesh);

    const irisMat = new THREE.MeshBasicMaterial({
      map: sharedIrisTex,
      transparent: true,
      alphaTest: 0.12,
    });
    // Iris fills ~91% of eye width & ~96% of eye height, matching crop_head.png!
    const irisGeom = makeConformalPatch(ew * 0.91, eh * 0.96, 10, 10, ex - side * 0.0012, ey - 0.0008, 0.0028);
    const irisMesh = new THREE.Mesh(irisGeom, irisMat);
    headBone.add(irisMesh);

    // Subtle anime upper eyelid fold crease line above top lash
    const creaseGeom = makeConformalPatch(ew * 0.80, 0.0014, 10, 1, ex, ey + eh * 0.56, 0.0033, (nx, ny) => {
      return [nx, ny - 2.6 * nx * nx];
    });
    const creaseMesh = new THREE.Mesh(creaseGeom, creaseMat);
    headBone.add(creaseMesh);

    // Dynamic Upper Eyelid Skin Cover (matches skinMat cleanly!)
    const lidSegX = 12, lidSegY = 6;
    const lidGeom = new THREE.BufferGeometry();
    const lidPos = new Float32Array((lidSegX + 1) * (lidSegY + 1) * 3);
    const lidIdx = [];
    for (let j = 0; j < lidSegY; j++) {
      for (let i = 0; i < lidSegX; i++) {
        const a = j * (lidSegX + 1) + i, b = a + 1, c = a + (lidSegX + 1), d = c + 1;
        lidIdx.push(a, b, d, a, d, c);
      }
    }
    lidGeom.setAttribute("position", new THREE.BufferAttribute(lidPos, 3));
    lidGeom.setIndex(lidIdx);
    const lidMesh = new THREE.Mesh(lidGeom, skinMat);
    headBone.add(lidMesh);

    // Dynamic Lower Smile Lid
    const lowLidGeom = new THREE.BufferGeometry();
    const lowLidPos = new Float32Array((lidSegX + 1) * 3 * 3);
    const lowLidIdx = [];
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < lidSegX; i++) {
        const a = j * (lidSegX + 1) + i;
        lowLidIdx.push(a, a + 1, a + lidSegX + 2, a, a + lidSegX + 2, a + lidSegX + 1);
      }
    }
    lowLidGeom.setAttribute("position", new THREE.BufferAttribute(lowLidPos, 3));
    lowLidGeom.setIndex(lowLidIdx);
    const lowLidMesh = new THREE.Mesh(lowLidGeom, skinMat);
    headBone.add(lowLidMesh);

    // Dynamic 3D Thick Arched Upper Eyelash Ribbon
    const lashSegs = 16;
    const lashGeom = new THREE.BufferGeometry();
    const lashPos = new Float32Array((lashSegs + 1) * 2 * 3);
    const lashIdx = [];
    for (let i = 0; i < lashSegs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      lashIdx.push(a, c, d, a, d, b);
    }
    lashGeom.setAttribute("position", new THREE.BufferAttribute(lashPos, 3));
    lashGeom.setIndex(lashIdx);
    const lashMesh = new THREE.Mesh(lashGeom, lashMat);
    headBone.add(lashMesh);

    // Crisp arched lower eyelash line matching crop_head.png
    const lowLashGeom = makeConformalPatch(ew * 0.80, 0.0026, 10, 1, ex + side * 0.001, ey - eh * 0.47, 0.0034, (nx, ny) => {
      return [nx, ny + 1.6 * nx * nx];
    });
    const lowLashMesh = new THREE.Mesh(lowLashGeom, lashMat);
    headBone.add(lowLashMesh);

    // Delicate Curved Chestnut Eyebrow
    const browSegs = 12;
    const browGeom = new THREE.BufferGeometry();
    const browPos = new Float32Array((browSegs + 1) * 2 * 3);
    const browIdx = [];
    for (let i = 0; i < browSegs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      browIdx.push(a, c, d, a, d, b);
    }
    browGeom.setAttribute("position", new THREE.BufferAttribute(browPos, 3));
    browGeom.setIndex(browIdx);
    const browMesh = new THREE.Mesh(browGeom, browMat);
    headBone.add(browMesh);

    eyeStates.push({
      side, ex, ey, ew, eh,
      scleraMesh, irisMesh, creaseMesh, lidGeom, lowLidGeom, lashGeom, lowLashMesh, browGeom,
      lidSegX, lidSegY, lashSegs, browSegs,
    });
  }

  // Dynamic Mouth (`smile` 0 -> 1)
  const mouthLineMat = new THREE.MeshBasicMaterial({ color: 0x6b2824, side: THREE.DoubleSide });
  const mouthInnerMat = new THREE.MeshBasicMaterial({ color: 0xd95f66, side: THREE.DoubleSide });
  const mouthTongueMat = new THREE.MeshBasicMaterial({ color: 0xf49396, side: THREE.DoubleSide });

  const mSegs = 16;
  const mouthStrokeGeom = new THREE.BufferGeometry();
  const mouthStrokePos = new Float32Array((mSegs + 1) * 2 * 3);
  const mouthStrokeIdx = [];
  for (let i = 0; i < mSegs; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    mouthStrokeIdx.push(a, c, d, a, d, b);
  }
  mouthStrokeGeom.setAttribute("position", new THREE.BufferAttribute(mouthStrokePos, 3));
  mouthStrokeGeom.setIndex(mouthStrokeIdx);
  headBone.add(new THREE.Mesh(mouthStrokeGeom, mouthLineMat));

  const mouthFillGeom = new THREE.BufferGeometry();
  mouthFillGeom.setAttribute("position", new THREE.BufferAttribute(new Float32Array((mSegs + 1) * 2 * 3), 3));
  mouthFillGeom.setIndex(mouthStrokeIdx);
  const mouthFillMesh = new THREE.Mesh(mouthFillGeom, mouthInnerMat);
  headBone.add(mouthFillMesh);

  const mouthBotLineGeom = new THREE.BufferGeometry();
  mouthBotLineGeom.setAttribute("position", new THREE.BufferAttribute(new Float32Array((mSegs + 1) * 2 * 3), 3));
  mouthBotLineGeom.setIndex(mouthStrokeIdx);
  const mouthBotLineMesh = new THREE.Mesh(mouthBotLineGeom, mouthLineMat);
  headBone.add(mouthBotLineMesh);

  const tongueGeom = new THREE.BufferGeometry();
  tongueGeom.setAttribute("position", new THREE.BufferAttribute(new Float32Array((mSegs + 1) * 2 * 3), 3));
  tongueGeom.setIndex(mouthStrokeIdx);
  const tongueMesh = new THREE.Mesh(tongueGeom, mouthTongueMat);
  headBone.add(tongueMesh);

  function updateFace({ blink = 0, smile = 0 } = {}) {
    const b = Math.max(0, Math.min(1, blink));
    const s = Math.max(0, Math.min(1, smile));

    blushMat.opacity = 0.68 + 0.28 * s;

    for (const st of eyeStates) {
      const { side, ex, ey, ew, eh, scleraMesh, irisMesh, creaseMesh, lidGeom, lowLidGeom, lashGeom, lowLashMesh, browGeom, lidSegX, lidSegY, lashSegs, browSegs } = st;

      const topBaseY = ey + eh * 0.50;
      const closedTargetY = ey - eh * 0.30 + s * 0.008;

      const fullyClosed = b > 0.90;
      scleraMesh.visible = !fullyClosed;
      irisMesh.visible = !fullyClosed;
      creaseMesh.visible = b < 0.55;
      lowLashMesh.visible = b < 0.75;

      const lPos = lidGeom.attributes.position;
      for (let j = 0; j <= lidSegY; j++) {
        const vj = j / lidSegY;
        for (let i = 0; i <= lidSegX; i++) {
          const nx = (i / lidSegX) * 2 - 1;
          const outer = side * nx;
          const openArch = (1 - 0.30 * nx * nx + 0.05 * outer) * (eh * 0.48);
          const closedArch = (s > 0.35 ? (1 - nx * nx) * 0.0038 * s : -(1 - nx * nx) * 0.0045);
          const edgeOpenY = ey + openArch + 0.001;
          const edgeClosedY = closedTargetY + closedArch;
          const curEdgeY = lerp(edgeOpenY, edgeClosedY, b);
          const anchorTopY = topBaseY + 0.007;

          const wx = ex + nx * (ew * 0.57);
          const wy = lerp(curEdgeY, anchorTopY, vj);
          const idx = j * (lidSegX + 1) + i;
          lPos.setXYZ(idx, wx, wy, headSurfaceZ(wx, wy, 0.0035));
        }
      }
      lPos.needsUpdate = true;
      lidGeom.computeVertexNormals();

      const llPos = lowLidGeom.attributes.position;
      for (let j = 0; j <= 2; j++) {
        const vj = j / 2;
        for (let i = 0; i <= lidSegX; i++) {
          const nx = (i / lidSegX) * 2 - 1;
          const lowArch = -(1 - 0.24 * nx * nx) * (eh * 0.48);
          const smileLift = (1 - 0.55 * nx * nx) * 0.0052 * s * (1 - b * 0.6);
          const anchorBotY = ey + lowArch - 0.005;
          const topEdgeY = ey + lowArch + smileLift;
          const wx = ex + nx * (ew * 0.55);
          const wy = lerp(anchorBotY, topEdgeY, vj);
          const idx = j * (lidSegX + 1) + i;
          llPos.setXYZ(idx, wx, wy, headSurfaceZ(wx, wy, 0.0033));
        }
      }
      llPos.needsUpdate = true;
      lowLidGeom.computeVertexNormals();

      const laPos = lashGeom.attributes.position;
      for (let i = 0; i <= lashSegs; i++) {
        const nx = (i / lashSegs) * 2 - 1;
        const outer = side * nx;
        const openArch = (1 - 0.32 * nx * nx + 0.05 * outer) * (eh * 0.47);
        const closedArch = (s > 0.35 ? (1 - nx * nx) * 0.0038 * s : -(1 - nx * nx) * 0.0045);
        const yCenter = lerp(ey + openArch, closedTargetY + closedArch, b);
        const thick = (0.0036 + 0.0028 * (1 - nx * nx) + (outer > 0.45 ? 0.0015 : 0)) * lerp(1.0, 0.78, b);
        const wx = ex + nx * (ew * 0.58);
        const wyBot = yCenter - thick * 0.35;
        const wyTop = yCenter + thick * 0.65;
        laPos.setXYZ(i * 2 + 0, wx, wyBot, headSurfaceZ(wx, wyBot, 0.0042));
        laPos.setXYZ(i * 2 + 1, wx, wyTop, headSurfaceZ(wx, wyTop, 0.0042));
      }
      laPos.needsUpdate = true;

      const brPos = browGeom.attributes.position;
      for (let i = 0; i <= browSegs; i++) {
        const nx = (i / browSegs) * 2 - 1;
        const outer = side * nx;
        const arch = (1 - 0.55 * nx * nx) * 0.0055 - outer * 0.0022 + s * 0.0026 * (1 - 0.3 * nx * nx) - b * 0.0018;
        const by = ey + eh * 0.67 + arch;
        const thick = 0.0018 * (1 - 0.45 * Math.abs(nx));
        const wx = ex + nx * (ew * 0.48);
        brPos.setXYZ(i * 2 + 0, wx, by - thick * 0.5, headSurfaceZ(wx, by - thick * 0.5, 0.0036));
        brPos.setXYZ(i * 2 + 1, wx, by + thick * 0.5, headSurfaceZ(wx, by + thick * 0.5, 0.0036));
      }
      brPos.needsUpdate = true;
    }

    const my = 0.036;
    const halfW = lerp(0.0052, 0.0168, s);
    const cornerLift = lerp(-0.0003, 0.0040, s);
    const openDepth = Math.max(0, smoothstep(0.10, 1.0, s)) * 0.0128;

    const msPos = mouthStrokeGeom.attributes.position;
    const mfPos = mouthFillGeom.attributes.position;
    const mbPos = mouthBotLineGeom.attributes.position;
    const tgPos = tongueGeom.attributes.position;

    const showOpen = openDepth > 0.0006;
    mouthFillMesh.visible = showOpen;
    mouthBotLineMesh.visible = showOpen;
    tongueMesh.visible = openDepth > 0.0025;

    for (let i = 0; i <= mSegs; i++) {
      const nx = (i / mSegs) * 2 - 1;
      const wx = nx * halfW;
      const dome = 1 - nx * nx;

      const topY = my + cornerLift * (nx * nx) + 0.0008 * dome * (1 - s);
      const lineThick = lerp(0.0016, 0.0019, s) * (0.65 + 0.35 * dome);

      msPos.setXYZ(i * 2 + 0, wx, topY - lineThick * 0.5, headSurfaceZ(wx, topY - lineThick * 0.5, 0.0032));
      msPos.setXYZ(i * 2 + 1, wx, topY + lineThick * 0.5, headSurfaceZ(wx, topY + lineThick * 0.5, 0.0032));

      const botY = topY - openDepth * Math.pow(Math.max(0, dome), 0.72);
      mfPos.setXYZ(i * 2 + 0, wx, botY, headSurfaceZ(wx, botY, 0.0026));
      mfPos.setXYZ(i * 2 + 1, wx, topY, headSurfaceZ(wx, topY, 0.0026));

      mbPos.setXYZ(i * 2 + 0, wx, botY - lineThick * 0.75, headSurfaceZ(wx, botY - lineThick * 0.75, 0.0031));
      mbPos.setXYZ(i * 2 + 1, wx, botY + lineThick * 0.25, headSurfaceZ(wx, botY + lineThick * 0.25, 0.0031));

      const tSpan = Math.max(0, 1 - Math.pow(nx / 0.78, 2));
      const tx = nx * halfW * 0.76;
      const tBot = topY - openDepth * Math.pow(Math.max(0, 1 - (tx / Math.max(1e-4, halfW)) ** 2), 0.72);
      const tTop = tBot + openDepth * 0.52 * tSpan;
      tgPos.setXYZ(i * 2 + 0, tx, tBot + 0.0003, headSurfaceZ(tx, tBot, 0.0029));
      tgPos.setXYZ(i * 2 + 1, tx, Math.min(topY - 0.0005, tTop), headSurfaceZ(tx, tTop, 0.0029));
    }
    msPos.needsUpdate = true;
    mfPos.needsUpdate = true;
    mbPos.needsUpdate = true;
    tgPos.needsUpdate = true;
  }

  updateFace({ blink: 0, smile: 0 });
  root.userData.face = updateFace;

  // ---- 10. Layered 3D Chestnut-Brown Hair + Side Clips + Twin Looping Ahoge ----
  const hairGroup = new THREE.Group();
  headBone.add(hairGroup);

  // 10a. Smooth Base Skull Hair Cap
  {
    const capProfile = [
      [0.050, 0.092, 0.040, 0.104, -0.020],
      [0.095, 0.102, 0.068, 0.112, -0.014],
      [0.145, 0.106, 0.094, 0.116, -0.006],
      [0.192, 0.102, 0.094, 0.110, -0.005],
      [0.232, 0.082, 0.076, 0.088, -0.006],
      [0.260, 0.044, 0.040, 0.046, -0.007],
      [0.270, 0.005, 0.005, 0.005, -0.007],
    ];
    const capGeom = buildLoftedTube({
      ny: 22,
      nx: 44,
      capTop: true,
      capBottom: true,
      sampleVertex: (u, v, theta) => {
        const s = Math.sin(theta), c = Math.cos(theta);
        const minY = c > 0.15 ? lerp(0.050, 0.148, smoothstep(0.15, 0.75, c)) : 0.045;
        const y = lerp(minY, 0.270, v);
        const [rx, rzF, rzB, zc] = evalProfile(capProfile, y);
        return { x: rx * s, y, z: zc + (c >= 0 ? rzF : rzB) * c, u, v: lerp(0.45, 1.0, v) };
      },
    });
    addRigidWithOutline(hairGroup, capGeom, hairMat, hairOutlineMat, 0.0020);
  }

  // 10b. Back & Back-Side Bob Locks (smooth interlocking locks cupping inward at nape)
  const backAngles = [-2.05, -1.75, -1.46, -1.18, -0.88, -0.58, -0.28, 0.0, 0.28, 0.58, 0.88, 1.18, 1.46, 1.75, 2.05];
  backAngles.forEach((ang, idx) => {
    const sx = Math.sin(ang);
    const cz = -Math.cos(ang);
    const tipVar = ((idx % 3) - 1) * 0.007;
    const flare = (idx % 2 === 0 ? 0.004 : -0.003);

    const pts = [
      [sx * 0.012, 0.264, -0.008 + cz * 0.012],
      [sx * 0.072, 0.236, -0.006 + cz * 0.074],
      [sx * (0.110 + flare), 0.165, -0.006 + cz * (0.116 + flare)],
      [sx * (0.116 + flare), 0.082, -0.005 + cz * (0.118 + flare)],
      [sx * (0.106 + flare * 0.8), 0.016, -0.002 + cz * (0.102 + flare)],
      [sx * 0.084, -0.024 + tipVar, 0.004 + cz * 0.078],
    ];
    const lockGeom = buildHairLockGeometry(pts, {
      widthStart: 0.023,
      widthMid: 0.038,
      widthEnd: 0.0020,
      thickStart: 0.012,
      thickMid: 0.017,
      thickEnd: 0.0018,
      uOffset: (idx * 0.09) % 0.8,
    });
    addRigidWithOutline(hairGroup, lockGeom, hairMat, hairOutlineMat, 0.0019);
  });

  // 10c. Cheek-Framing Inner & Outer Side Bob Locks
  for (const side of [1, -1]) {
    const sideLocks = [
      {
        pts: [
          [side * 0.015, 0.263, 0.002],
          [side * 0.074, 0.232, 0.048],
          [side * 0.104, 0.160, 0.054],
          [side * 0.105, 0.086, 0.044],
          [side * 0.093, 0.020, 0.038],
          [side * 0.070, -0.026, 0.036],
        ],
        wMid: 0.028, tMid: 0.013,
      },
      {
        pts: [
          [side * 0.016, 0.263, -0.002],
          [side * 0.082, 0.228, 0.020],
          [side * 0.113, 0.155, 0.018],
          [side * 0.117, 0.076, 0.014],
          [side * 0.111, 0.012, 0.014],
          [side * 0.092, -0.030, 0.016],
        ],
        wMid: 0.030, tMid: 0.014,
      },
      {
        pts: [
          [side * 0.095, 0.145, 0.004],
          [side * 0.122, 0.082, 0.006],
          [side * 0.128, 0.022, 0.010],
          [side * 0.122, -0.028, 0.014],
        ],
        wStart: 0.012, wMid: 0.015, tMid: 0.008,
      },
    ];

    sideLocks.forEach((spec, k) => {
      const lg = buildHairLockGeometry(spec.pts, {
        widthStart: spec.wStart ?? 0.020,
        widthMid: spec.wMid,
        widthEnd: 0.0018,
        thickStart: 0.010,
        thickMid: spec.tMid,
        thickEnd: 0.0015,
        uOffset: 0.15 * k,
      });
      addRigidWithOutline(hairGroup, lg, hairMat, hairOutlineMat, 0.0018);
    });
  }

  // 10d. Signature Asymmetric Flaring Side-Wing Locks on Her Right Side (-x, viewer's left!)
  {
    const rightWings = [
      {
        pts: [
          [-0.012, 0.262, 0.004],
          [-0.086, 0.228, 0.038],
          [-0.142, 0.178, 0.044],
          [-0.164, 0.122, 0.042],
          [-0.156, 0.070, 0.040],
        ],
        wMid: 0.030, tMid: 0.013,
      },
      {
        pts: [
          [-0.082, 0.212, 0.042],
          [-0.128, 0.158, 0.048],
          [-0.142, 0.102, 0.046],
          [-0.126, 0.048, 0.045],
        ],
        wMid: 0.025, tMid: 0.012,
      },
    ];
    for (const w of rightWings) {
      const wg = buildHairLockGeometry(w.pts, {
        widthStart: 0.018,
        widthMid: w.wMid,
        widthEnd: 0.0018,
        thickStart: 0.009,
        thickMid: w.tMid,
        thickEnd: 0.0015,
        uOffset: 0.22,
      });
      addRigidWithOutline(hairGroup, wg, hairMat, hairOutlineMat, 0.0017);
    }
  }

  // 10e. Crimson-Red Side Hair Clip sitting CLEARLY on the outside of her left side lock (+x, viewer's right!)
  // Positioned so it peeks out cleanly from the front view (matching crop_head.png!) and reads crisply from 3/4 & side!
  {
    const clipGroup = new THREE.Group();
    clipGroup.position.set(0.120, 0.098, 0.042);
    clipGroup.rotation.z = 0.34;
    clipGroup.rotation.y = -0.28;
    for (const barDy of [0.0052, -0.0052]) {
      const barGeom = new THREE.CapsuleGeometry(0.0042, 0.025, 6, 10);
      barGeom.rotateZ(Math.PI / 2);
      barGeom.scale(1.0, 0.90, 0.78);
      barGeom.translate(0, barDy, 0);
      addRigidWithOutline(clipGroup, barGeom, hairClipMat, hairOutlineMat, 0.0012);
    }
    hairGroup.add(clipGroup);
  }

  // 10f. Sculpted Front Asymmetric Forehead Bangs
  {
    const frontBangs = [
      {
        pts: [
          [-0.010, 0.264, 0.006],
          [-0.064, 0.232, 0.068],
          [-0.094, 0.172, 0.078],
          [-0.092, 0.106, 0.072],
          [-0.078, 0.068, 0.068],
        ],
        wMid: 0.026, tMid: 0.012,
      },
      {
        pts: [
          [-0.008, 0.264, 0.008],
          [-0.044, 0.234, 0.082],
          [-0.068, 0.180, 0.098],
          [-0.068, 0.132, 0.094],
        ],
        wMid: 0.024, tMid: 0.011,
      },
      {
        pts: [
          [-0.006, 0.264, 0.010],
          [-0.024, 0.236, 0.088],
          [-0.028, 0.176, 0.104],
          [-0.020, 0.122, 0.098],
        ],
        wMid: 0.021, tMid: 0.011,
      },
      {
        pts: [
          [-0.004, 0.264, 0.010],
          [-0.006, 0.235, 0.092],
          [-0.004, 0.174, 0.108],
          [-0.006, 0.122, 0.103],
          [-0.004, 0.086, 0.096],
        ],
        wMid: 0.020, tMid: 0.011,
      },
      {
        pts: [
          [-0.002, 0.264, 0.010],
          [ 0.014, 0.236, 0.090],
          [ 0.022, 0.178, 0.106],
          [ 0.028, 0.126, 0.099],
          [ 0.030, 0.098, 0.094],
        ],
        wMid: 0.022, tMid: 0.011,
      },
      {
        pts: [
          [ 0.002, 0.264, 0.008],
          [ 0.038, 0.234, 0.084],
          [ 0.064, 0.182, 0.098],
          [ 0.070, 0.134, 0.093],
        ],
        wMid: 0.024, tMid: 0.011,
      },
      {
        pts: [
          [ 0.006, 0.264, 0.006],
          [ 0.062, 0.232, 0.068],
          [ 0.092, 0.172, 0.078],
          [ 0.094, 0.110, 0.068],
          [ 0.084, 0.072, 0.064],
        ],
        wMid: 0.026, tMid: 0.012,
      },
    ];

    frontBangs.forEach((bSpec, i) => {
      const bg = buildHairLockGeometry(bSpec.pts, {
        widthStart: 0.016,
        widthMid: bSpec.wMid,
        widthEnd: 0.0016,
        thickStart: 0.009,
        thickMid: bSpec.tMid,
        thickEnd: 0.0014,
        uOffset: (i * 0.11) % 0.75,
      });
      addRigidWithOutline(hairGroup, bg, hairMat, hairOutlineMat, 0.0017);
    });
  }

  // 10g. Iconic Twin Long Looping Ahoge / Antenna Strands
  {
    const ahogeSpecs = [
      [
        [-0.008, 0.260,  0.006],
        [-0.042, 0.320,  0.036],
        [-0.076, 0.350,  0.064],
        [-0.106, 0.312,  0.092],
        [-0.116, 0.236,  0.114],
        [-0.100, 0.164,  0.118],
        [-0.068, 0.122,  0.108],
      ],
      [
        [-0.002, 0.260,  0.006],
        [ 0.012, 0.322,  0.038],
        [ 0.028, 0.348,  0.066],
        [ 0.050, 0.304,  0.094],
        [ 0.060, 0.228,  0.116],
        [ 0.052, 0.160,  0.118],
        [ 0.034, 0.118,  0.108],
      ],
    ];

    for (const pts of ahogeSpecs) {
      const ag = buildHairLockGeometry(pts, {
        widthStart: 0.0060,
        widthMid: 0.0070,
        widthEnd: 0.0012,
        thickStart: 0.0044,
        thickMid: 0.0050,
        thickEnd: 0.0010,
        ridgeBoost: 0.16,
        steps: 36,
        radialSegs: 12,
      });
      addRigidWithOutline(hairGroup, ag, hairMat, hairOutlineMat, 0.0013);
    }
  }

  return root;
}
