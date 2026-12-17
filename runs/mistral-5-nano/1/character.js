import * as THREE from "three";

const TAU = Math.PI * 2;

function smooth01(value) {
  const x = THREE.MathUtils.clamp(value, 0, 1);
  return x * x * (3 - 2 * x);
}

function shapeGeometry(points, zFunction = () => 0) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], index) => {
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setZ(i, zFunction(position.getX(i), position.getY(i)));
  }
  geometry.computeVertexNormals();
  return geometry;
}

function quadGeometry(points) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  return geometry;
}

function tubeGeometry(points, radius, tubularSegments = 24, radialSegments = 6) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((point) => new THREE.Vector3(...point))
  );
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}

// A tapered, slightly flattened tube makes a pointed anime hair lock.
function lockGeometry(points, rootRadius, tipRadius, flatten = 0.72, segments = 14) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((point) => new THREE.Vector3(...point))
  );
  const frames = curve.computeFrenetFrames(segments, false);
  const radialSegments = 8;
  const positions = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const point = curve.getPointAt(t);
    const baseRadius = THREE.MathUtils.lerp(rootRadius, tipRadius, Math.pow(t, 0.82));
    const radius = baseRadius * (0.35 + 0.65 * smooth01(t / 0.16));
    const normal = frames.normals[i];
    const binormal = frames.binormals[i];
    for (let j = 0; j < radialSegments; j++) {
      const angle = (j / radialSegments) * TAU;
      const vertex = point.clone()
        .addScaledVector(normal, Math.cos(angle) * radius)
        .addScaledVector(binormal, Math.sin(angle) * radius * flatten);
      positions.push(vertex.x, vertex.y, vertex.z);
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const next = (j + 1) % radialSegments;
      const a = i * radialSegments + j;
      const b = i * radialSegments + next;
      const c = (i + 1) * radialSegments + j;
      const d = (i + 1) * radialSegments + next;
      indices.push(a, b, c, b, d, c);
    }
  }

  // Close both ends so the locks remain solid from every turntable angle.
  const start = curve.getPointAt(0);
  const startIndex = positions.length / 3;
  positions.push(start.x, start.y, start.z);
  for (let j = 0; j < radialSegments; j++) {
    indices.push(startIndex, (j + 1) % radialSegments, j);
  }
  const end = curve.getPointAt(1);
  const endIndex = positions.length / 3;
  positions.push(end.x, end.y, end.z);
  const lastRing = segments * radialSegments;
  for (let j = 0; j < radialSegments; j++) {
    indices.push(endIndex, lastRing + j, lastRing + (j + 1) % radialSegments);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function torsoGeometry() {
  const profile = [
    [0.76, 0.170, 0.105],
    [0.84, 0.178, 0.110],
    [0.94, 0.155, 0.100],
    [1.06, 0.180, 0.110],
    [1.15, 0.190, 0.105],
    [1.20, 0.130, 0.085],
  ];
  const rings = 15;
  const segments = 32;
  const positions = [];
  const indices = [];

  function profileAt(y) {
    for (let i = 1; i < profile.length; i++) {
      if (y <= profile[i][0]) {
        const a = profile[i - 1];
        const b = profile[i];
        const t = (y - a[0]) / (b[0] - a[0]);
        return [THREE.MathUtils.lerp(a[1], b[1], t), THREE.MathUtils.lerp(a[2], b[2], t)];
      }
    }
    return [profile[profile.length - 1][1], profile[profile.length - 1][2]];
  }

  for (let i = 0; i <= rings; i++) {
    const y = THREE.MathUtils.lerp(0.76, 1.20, i / rings);
    const [rx, rz] = profileAt(y);
    for (let j = 0; j < segments; j++) {
      const angle = (j / segments) * TAU;
      positions.push(Math.cos(angle) * rx, y, Math.sin(angle) * rz);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segments; j++) {
      const next = (j + 1) % segments;
      const a = i * segments + j;
      const b = i * segments + next;
      const c = (i + 1) * segments + j;
      const d = (i + 1) * segments + next;
      indices.push(a, c, b, b, c, d);
    }
  }

  const bottomCenter = positions.length / 3;
  positions.push(0, 0.76, 0);
  const topCenter = positions.length / 3;
  positions.push(0, 1.20, 0);
  for (let j = 0; j < segments; j++) {
    const next = (j + 1) % segments;
    indices.push(bottomCenter, next, j);
    const top = rings * segments;
    indices.push(topCenter, top + j, top + next);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const HAIR_BANGS = [
  [-0.13, 0.16, 0.035], [-0.07, 0.18, 0.035], [-0.015, 0.155, 0.025],
  [0.035, 0.18, 0.035], [0.09, 0.17, 0.035], [0.14, 0.15, 0.030],
];

function hairlineAt(x) {
  let line = 0.23;
  for (const [center, tip, width] of HAIR_BANGS) {
    const distance = Math.abs(x - center);
    if (distance < width) {
      line = Math.min(line, tip + (0.23 - tip) * (distance / width));
    }
  }
  return line;
}

function hairShellGeometry() {
  const phiSegments = 96;
  const thetaSegments = 48;
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];
  const dark = new THREE.Color(0x7d4034);
  const light = new THREE.Color(0x99533e);
  for (let it = 0; it <= thetaSegments; it++) {
    const theta = (it / thetaSegments) * Math.PI * 0.88;
    const sinTheta = Math.sin(theta);
    for (let ip = 0; ip <= phiSegments; ip++) {
      const phi = (ip / phiSegments) * TAU;
      const x = -0.205 * Math.cos(phi) * sinTheta;
      const y = 0.12 + 0.235 * Math.cos(theta);
      const z = -0.015 + 0.185 * Math.sin(phi) * sinTheta;
      positions.push(x, y, z);
      uvs.push(ip / phiSegments, 1 - it / thetaSegments);
      const shade = 0.5 + 0.5 * Math.cos(phi * 3 + theta * 2);
      const color = dark.clone().lerp(light, shade * 0.32);
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let it = 0; it < thetaSegments; it++) {
    for (let ip = 0; ip < phiSegments; ip++) {
      const a = it * (phiSegments + 1) + ip;
      const b = a + 1;
      const c = a + phiSegments + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function hairAlphaTexture() {
  const width = 512;
  const height = 256;
  const data = new Uint8Array(width * height * 4);
  const thetaMax = Math.PI * 0.88;
  for (let iy = 0; iy < height; iy++) {
    const v = (iy + 0.5) / height;
    const theta = (1 - v) * thetaMax;
    const sinTheta = Math.sin(theta);
    for (let ix = 0; ix < width; ix++) {
      const phi = ((ix + 0.5) / width) * TAU;
      const x = -0.205 * Math.cos(phi) * sinTheta;
      const y = 0.12 + 0.235 * Math.cos(theta);
      const z = -0.015 + 0.185 * Math.sin(phi) * sinTheta;
      const opening = z > 0.015 && Math.abs(x) < 0.155 && y < hairlineAt(x);
      const alpha = opening ? 0 : 255;
      const index = (iy * width + ix) * 4;
      data[index] = alpha;
      data[index + 1] = alpha;
      data[index + 2] = alpha;
      data[index + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

function limbGeometry(x, yTop, yBottom, radiusAt, cap = 0.035, radialSegments = 20, rings = 22) {
  const positions = [];
  const indices = [];
  for (let i = 0; i <= rings; i++) {
    const y = THREE.MathUtils.lerp(yTop, yBottom, i / rings);
    const distanceToEnd = Math.min(yTop - y, y - yBottom);
    const capFactor = distanceToEnd < cap
      ? Math.sqrt(Math.max(0.015, 1 - Math.pow((cap - distanceToEnd) / cap, 2)))
      : 1;
    const radius = radiusAt(y) * capFactor;
    for (let j = 0; j < radialSegments; j++) {
      const angle = (j / radialSegments) * TAU;
      positions.push(x + Math.cos(angle) * radius, y, Math.sin(angle) * radius * 0.92);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const next = (j + 1) % radialSegments;
      const a = i * radialSegments + j;
      const b = i * radialSegments + next;
      const c = (i + 1) * radialSegments + j;
      const d = (i + 1) * radialSegments + next;
      indices.push(a, b, c, b, d, c);
    }
  }
  const topCenter = positions.length / 3;
  positions.push(x, yTop, 0);
  const bottomCenter = positions.length / 3;
  positions.push(x, yBottom, 0);
  const lastRing = rings * radialSegments;
  for (let j = 0; j < radialSegments; j++) {
    const next = (j + 1) % radialSegments;
    indices.push(topCenter, next, j);
    indices.push(bottomCenter, lastRing + j, lastRing + next);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function skirtGeometry() {
  const rings = 7;
  const segments = 48;
  const positions = [];
  const indices = [];
  const colors = [];
  const dark = new THREE.Color(0x17264f);
  const light = new THREE.Color(0x2c3d70);

  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const y = -0.20 * t;
    const rx = THREE.MathUtils.lerp(0.170, 0.250, t);
    const rz = THREE.MathUtils.lerp(0.105, 0.170, t);
    for (let j = 0; j < segments; j++) {
      const angle = (j / segments) * TAU;
      const pleat = 1 + 0.075 * Math.cos(12 * angle) * t;
      positions.push(Math.cos(angle) * rx * pleat, y, Math.sin(angle) * rz * pleat);
      const shade = 0.5 + 0.5 * Math.cos(12 * angle);
      const color = dark.clone().lerp(light, shade * 0.55 * t);
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segments; j++) {
      const next = (j + 1) % segments;
      const a = i * segments + j;
      const b = i * segments + next;
      const c = (i + 1) * segments + j;
      const d = (i + 1) * segments + next;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function facePatchGeometry() {
  const columns = 24;
  const rows = 24;
  const positions = [];
  const uvs = [];
  const indices = [];
  const xMin = -0.145;
  const xMax = 0.145;
  const yMin = -0.035;
  const yMax = 0.255;

  for (let iy = 0; iy <= rows; iy++) {
    const v = iy / rows;
    const y = THREE.MathUtils.lerp(yMin, yMax, v);
    for (let ix = 0; ix <= columns; ix++) {
      const u = ix / columns;
      const x = THREE.MathUtils.lerp(xMin, xMax, u);
      const ny = (y - 0.12) / 0.19;
      const taper = y < 0.12 ? 1 + 0.28 * ny : 1;
      const nx = x / (0.18 * taper);
      const inside = Math.max(0.08, 1 - nx * nx - ny * ny);
      const z = 0.155 * taper * Math.sqrt(inside) + 0.009;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }
  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < columns; ix++) {
      const a = iy * (columns + 1) + ix;
      const b = a + 1;
      const c = a + columns + 1;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function buildCharacter() {
  const character = new THREE.Group();
  character.name = "Nagisa";
  // The design is drawn at a convenient size, then uniformly fitted to 1.6 units.
  character.scale.setScalar(0.92);

  const gradient = new THREE.DataTexture(
    new Uint8Array([70, 135, 205, 255]), 4, 1, THREE.RedFormat
  );
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;

  function toon(color, extra = {}) {
    return new THREE.MeshToonMaterial({ color, gradientMap: gradient, ...extra });
  }

  const skin = toon(0xffd8bf);
  const skinShade = toon(0xe7aa91);
  const hair = toon(0x7d4034, { side: THREE.DoubleSide });
  const hairLight = toon(0xa15b42, { side: THREE.DoubleSide });
  const hairDark = toon(0x45211f, { side: THREE.DoubleSide });
  const cream = toon(0xf1dda9);
  const creamShade = toon(0xd5ba82);
  const navy = toon(0x17264f, { side: THREE.DoubleSide });
  const navyLight = toon(0x2c3d70, { side: THREE.DoubleSide });
  const red = toon(0xb83b4d);
  const white = toon(0xf5f2e9, { side: THREE.DoubleSide });
  const socks = toon(0xf1f0f2);
  const shoe = toon(0x5c2927);
  const shoeDark = toon(0x321a1c);
  const buttonMat = toon(0xd9d5c7);
  const gold = new THREE.MeshBasicMaterial({ color: 0xe6bd62, side: THREE.DoubleSide });
  const crestWhite = new THREE.MeshBasicMaterial({ color: 0xfff1c9, side: THREE.DoubleSide });
  const crestNavy = new THREE.MeshBasicMaterial({ color: 0x202c59, side: THREE.DoubleSide });

  const outlineMaterials = new Map();
  function outlineMaterial(color) {
    if (!outlineMaterials.has(color)) {
      outlineMaterials.set(color, new THREE.MeshBasicMaterial({
        color,
        side: THREE.BackSide,
      }));
    }
    return outlineMaterials.get(color);
  }

  function part(parent, geometry, material, position = [0, 0, 0], scale = [1, 1, 1], outline = null, outlineScale = 1.035) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    parent.add(mesh);
    if (outline !== null) {
      const outlineMesh = new THREE.Mesh(geometry, outlineMaterial(outline));
      outlineMesh.scale.setScalar(outlineScale);
      mesh.add(outlineMesh);
    }
    return mesh;
  }

  function tube(parent, points, radius, material, tubularSegments = 24) {
    return part(parent, tubeGeometry(points, radius, tubularSegments), material);
  }

  function lock(parent, points, rootRadius, tipRadius, material = hair, flatten = 0.72) {
    return part(parent, lockGeometry(points, rootRadius, tipRadius, flatten), material);
  }

  const boneNames = [
    "hips", "spine", "chest", "neck", "head",
    "leftShoulder", "leftUpperArm", "leftLowerArm", "leftHand",
    "rightShoulder", "rightUpperArm", "rightLowerArm", "rightHand",
    "leftUpperLeg", "leftLowerLeg", "leftFoot",
    "rightUpperLeg", "rightLowerLeg", "rightFoot",
  ];
  const bones = {};
  function bone(name, parent, position) {
    const result = new THREE.Bone();
    result.name = name;
    result.position.set(...position);
    parent.add(result);
    bones[name] = result;
    return result;
  }

  const hips = bone("hips", character, [0, 0.76, 0]);
  const spine = bone("spine", hips, [0, 0.14, 0]);
  const chest = bone("chest", spine, [0, 0.16, 0]);
  const neck = bone("neck", chest, [0, 0.16, 0]);
  const head = bone("head", neck, [0, 0.03, 0]);

  const leftShoulder = bone("leftShoulder", chest, [0.16, 0.07, 0]);
  const leftUpperArm = bone("leftUpperArm", leftShoulder, [0.05, 0, 0]);
  const leftLowerArm = bone("leftLowerArm", leftUpperArm, [0, -0.25, 0]);
  const leftHand = bone("leftHand", leftLowerArm, [0, -0.24, 0]);
  const rightShoulder = bone("rightShoulder", chest, [-0.16, 0.07, 0]);
  const rightUpperArm = bone("rightUpperArm", rightShoulder, [-0.05, 0, 0]);
  const rightLowerArm = bone("rightLowerArm", rightUpperArm, [0, -0.25, 0]);
  const rightHand = bone("rightHand", rightLowerArm, [0, -0.24, 0]);

  const leftUpperLeg = bone("leftUpperLeg", hips, [0.10, 0, 0]);
  const leftLowerLeg = bone("leftLowerLeg", leftUpperLeg, [0, -0.36, 0]);
  const leftFoot = bone("leftFoot", leftLowerLeg, [0, -0.29, 0]);
  const rightUpperLeg = bone("rightUpperLeg", hips, [-0.10, 0, 0]);
  const rightLowerLeg = bone("rightLowerLeg", rightUpperLeg, [0, -0.36, 0]);
  const rightFoot = bone("rightFoot", rightLowerLeg, [0, -0.29, 0]);

  const unitSphere = new THREE.SphereGeometry(1, 32, 20);
  const headSphere = new THREE.SphereGeometry(1, 48, 32);
  const headPosition = headSphere.attributes.position;
  for (let i = 0; i < headPosition.count; i++) {
    const y = headPosition.getY(i);
    if (y < 0) {
      const taper = 1 + 0.28 * y;
      headPosition.setX(i, headPosition.getX(i) * taper);
      headPosition.setZ(i, headPosition.getZ(i) * taper);
    }
  }
  headSphere.computeVertexNormals();

  // Pelvis, blazer, and the pleated skirt.
  part(hips, new THREE.CylinderGeometry(0.171, 0.171, 0.035, 32), navy,
    [0, -0.005, 0], [1, 1, 0.64], 0x101a38, 1.025);

  const skinnedParts = [];
  const boneIndices = Object.fromEntries(boneNames.map((name, index) => [name, index]));
  function torsoWeights(x, y, z) {
    if (y <= 0.84) return [["hips", 1]];
    if (y < 0.94) {
      const t = smooth01((y - 0.84) / 0.10);
      return [["hips", 1 - t], ["spine", t]];
    }
    if (y < 1.08) {
      const t = smooth01((y - 0.94) / 0.14);
      return [["spine", 1 - t], ["chest", t]];
    }
    return [["chest", 1]];
  }

  function registerSkinned(geometry, material, weightFunction = torsoWeights) {
    const position = geometry.attributes.position;
    const skinIndices = [];
    const skinWeights = [];
    for (let i = 0; i < position.count; i++) {
      const weights = weightFunction(position.getX(i), position.getY(i), position.getZ(i));
      const total = weights.reduce((sum, entry) => sum + entry[1], 0) || 1;
      const entries = weights.slice(0, 4);
      for (let j = 0; j < 4; j++) {
        const entry = entries[j];
        skinIndices.push(entry ? boneIndices[entry[0]] : 0);
        skinWeights.push(entry ? entry[1] / total : 0);
      }
    }
    geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4));
    geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4));
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.frustumCulled = false;
    character.add(mesh);
    skinnedParts.push(mesh);
    return mesh;
  }

  registerSkinned(torsoGeometry(), cream);

  const skirt = skirtGeometry();
  skirt.translate(0, 0.76, 0);
  registerSkinned(skirt, toon(0xffffff, {
    vertexColors: true,
    side: THREE.DoubleSide,
  }), (x, y, z) => {
    const hem = smooth01((0.76 - y) / 0.18);
    const leftSide = smooth01((x + 0.08) / 0.22);
    const front = smooth01((z + 0.04) / 0.20);
    const influence = 0.88 * hem * leftSide * front;
    return [["hips", 1 - influence], ["leftUpperLeg", influence]];
  });

  // Front buttons follow the same smooth torso weights as the blazer.
  for (const y of [0.85, 0.95, 1.05, 1.14]) {
    const z = y < 0.94 ? 0.119 : y < 1.08 ? 0.122 : 0.116;
    const geometry = unitSphere.clone();
    geometry.scale(0.018, 0.018, 0.012);
    geometry.translate(0, y, z);
    registerSkinned(geometry, buttonMat);
  }

  // School crest: navy shield, gold inset, and a small white cross.
  const crestOuter = shapeGeometry([
    [0, 0.052], [0.037, 0.035], [0.032, -0.018], [0, -0.052],
    [-0.032, -0.018], [-0.037, 0.035],
  ]);
  crestOuter.translate(0.095, 1.055, 0.116);
  registerSkinned(crestOuter, crestNavy);
  const crestInner = shapeGeometry([
    [0, 0.041], [0.028, 0.027], [0.024, -0.013], [0, -0.039],
    [-0.024, -0.013], [-0.028, 0.027],
  ]);
  crestInner.translate(0.095, 1.055, 0.120);
  registerSkinned(crestInner, gold);
  const crossVertical = new THREE.BoxGeometry(0.012, 0.047, 0.004);
  crossVertical.translate(0.095, 1.057, 0.125);
  registerSkinned(crossVertical, crestWhite);
  const crossHorizontal = new THREE.BoxGeometry(0.037, 0.012, 0.004);
  crossHorizontal.translate(0.095, 1.061, 0.126);
  registerSkinned(crossHorizontal, crestWhite);

  // Pocket flaps sit on the lower blazer and remain with the pelvis during a bow.
  for (const side of [-1, 1]) {
    part(hips, new THREE.BoxGeometry(0.078, 0.026, 0.009), creamShade,
      [side * 0.102, 0.066, 0.113], [1, 1, 1], 0xb99e6d, 1.07);
  }

  // Sailor collar, with separate colored piping on the front and back.
  const collarMaterial = white;
  const leftCollarPoints = [
    [0.045, 0.17], [0.18, 0.12], [0.17, 0.055], [0.025, -0.015], [0.015, 0.09],
  ];
  const rightCollarPoints = leftCollarPoints.map(([x, y]) => [-x, y]).reverse();
  for (const points of [leftCollarPoints, rightCollarPoints]) {
    const geometry = shapeGeometry(points, (x, y) => {
      const drape = smooth01((0.17 - y) / 0.12);
      return 0.075 + 0.055 * (1 - Math.min(1, Math.abs(x) / 0.20)) * drape;
    });
    part(chest, geometry, collarMaterial);
  }
  for (const side of [-1, 1]) {
    tube(chest, [
      [side * 0.18, 0.12, 0.080],
      [side * 0.165, 0.065, 0.095],
      [side * 0.025, -0.015, 0.130],
    ], 0.010, navy, 18);
    tube(chest, [
      [side * 0.174, 0.128, 0.090],
      [side * 0.153, 0.077, 0.108],
      [side * 0.025, 0.002, 0.140],
    ], 0.005, red, 18);
    part(chest, quadGeometry([
      [side * 0.18, 0.12, 0.080], [side * 0.18, 0.14, -0.085],
      [side * 0.16, 0.035, -0.105], [side * 0.17, 0.055, 0.095],
    ]), collarMaterial);
    tube(chest, [
      [side * 0.18, 0.12, 0.080], [side * 0.19, 0.10, -0.020], [side * 0.18, 0.14, -0.085],
    ], 0.010, navy, 18);
    tube(chest, [
      [side * 0.174, 0.128, 0.090], [side * 0.184, 0.108, -0.020], [side * 0.174, 0.148, -0.095],
    ], 0.005, red, 18);
  }
  const backCollar = shapeGeometry([
    [-0.18, 0.14], [0.18, 0.14], [0.16, 0.035], [0, -0.005], [-0.16, 0.035],
  ], (x) => -(0.085 + 0.035 * (1 - Math.min(1, Math.abs(x) / 0.20))));
  part(chest, backCollar, collarMaterial);
  tube(chest, [
    [-0.16, 0.035, -0.105], [0, -0.005, -0.125], [0.16, 0.035, -0.105],
  ], 0.010, navy, 20);
  tube(chest, [
    [-0.15, 0.047, -0.115], [0, 0.009, -0.135], [0.15, 0.047, -0.115],
  ], 0.005, red, 20);

  // High navy neck scarf and the long triangular tie.
  part(chest, new THREE.CylinderGeometry(0.065, 0.075, 0.13, 24), navy,
    [0, 0.16, 0], [1, 1, 0.88], 0x101a38, 1.035);
  const tie = shapeGeometry([
    [-0.055, 0.17], [0.055, 0.17], [0.027, 0.09], [0, 0.005], [-0.027, 0.09],
  ], (x, y) => 0.075 + 0.060 * smooth01((0.17 - y) / 0.10));
  part(chest, tie, navyLight);
  tube(chest, [[0, 0.155, 0.080], [0, 0.09, 0.137], [0, 0.025, 0.140]], 0.004, navy, 12);

  // Neck and head.
  part(neck, new THREE.CylinderGeometry(0.052, 0.058, 0.13, 20), skin,
    [0, -0.02, 0], [1, 1, 1], 0xa96f5c, 1.025);
  part(head, headSphere, skin, [0, 0.12, 0], [0.18, 0.19, 0.155], 0x9b6255, 1.025);
  for (const side of [-1, 1]) {
    part(head, unitSphere, skin, [side * 0.176, 0.11, 0], [0.026, 0.045, 0.018], 0xa96f5c, 1.04);
    part(head, unitSphere, skinShade, [side * 0.184, 0.11, 0.012], [0.012, 0.025, 0.009]);
  }
  part(head, unitSphere, skin, [0, 0.075, 0.145], [0.010, 0.013, 0.014]);

  // Canvas-drawn anime face. It is redrawn only when the expression changes.
  const faceCanvas = document.createElement("canvas");
  faceCanvas.width = 1024;
  faceCanvas.height = 1024;
  const context = faceCanvas.getContext("2d");
  context.scale(2, 2);
  const faceTexture = new THREE.CanvasTexture(faceCanvas);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  faceTexture.minFilter = THREE.LinearFilter;
  faceTexture.magFilter = THREE.LinearFilter;
  const faceMaterial = new THREE.MeshBasicMaterial({
    map: faceTexture,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    alphaTest: 0.01,
    toneMapped: false,
  });
  const faceMesh = new THREE.Mesh(facePatchGeometry(), faceMaterial);
  faceMesh.renderOrder = 3;
  head.add(faceMesh);

  let previousBlink = -1;
  let previousSmile = -1;
  function drawFace(blink, smile) {
    const b = THREE.MathUtils.clamp(blink, 0, 1);
    const s = THREE.MathUtils.clamp(smile, 0, 1);
    context.clearRect(0, 0, 512, 512);
    context.lineCap = "round";
    context.lineJoin = "round";

    if (s > 0.05) {
      context.fillStyle = `rgba(239, 112, 119, ${0.18 * s})`;
      for (const x of [92, 420]) {
        context.beginPath();
        context.ellipse(x, 302, 30, 15, 0, 0, TAU);
        context.fill();
      }
    }

    // Eyebrows remain subtle beneath the bangs.
    context.strokeStyle = "#6b362e";
    context.lineWidth = 7;
    for (const [cx, direction] of [[137, -1], [375, 1]]) {
      context.beginPath();
      context.moveTo(cx - 48, 116);
      context.quadraticCurveTo(cx, 96 - direction * 4, cx + 48, 112);
      context.stroke();
    }

    for (const cx of [137, 375]) {
      const cy = 207;
      const width = 150;
      const height = 170;
      if (b < 0.96) {
        const open = Math.max(0.055, 1 - b);
        context.save();
        context.translate(cx, cy);
        context.scale(1, open);
        context.beginPath();
        context.moveTo(-width / 2, 0);
        context.quadraticCurveTo(0, -height * 0.75, width / 2, 0);
        context.quadraticCurveTo(0, height * 0.62, -width / 2, 0);
        context.closePath();
        context.fillStyle = "#fffaf2";
        context.fill();
        context.clip();

        const iris = context.createRadialGradient(-12, -18, 4, 0, 8, 60);
        iris.addColorStop(0, "#d88a35");
        iris.addColorStop(0.45, "#9b4c24");
        iris.addColorStop(1, "#3b1c1c");
        context.fillStyle = iris;
        context.beginPath();
        context.ellipse(0, 8, width * 0.34, height * 0.39, 0, 0, TAU);
        context.fill();
        context.fillStyle = "#2b1719";
        context.beginPath();
        context.ellipse(0, 13, width * 0.14, height * 0.25, 0, 0, TAU);
        context.fill();
        context.fillStyle = "#fffdf4";
        context.beginPath();
        context.ellipse(-18, -22, 15, 21, -0.25, 0, TAU);
        context.fill();
        context.beginPath();
        context.ellipse(20, 22, 7, 11, 0.2, 0, TAU);
        context.fill();
        context.restore();

        context.strokeStyle = "#3b2024";
        context.lineWidth = 10;
        context.beginPath();
        context.moveTo(cx - width / 2, cy);
        context.quadraticCurveTo(cx, cy - height * 0.75, cx + width / 2, cy);
        context.stroke();
        context.lineWidth = 4;
        context.beginPath();
        context.moveTo(cx - width * 0.42, cy + height * 0.25);
        context.quadraticCurveTo(cx, cy + height * 0.62, cx + width * 0.42, cy + height * 0.25);
        context.stroke();
      }
      if (b > 0.72) {
        context.globalAlpha = smooth01((b - 0.72) / 0.28);
        context.strokeStyle = "#3b2024";
        context.lineWidth = 9;
        context.beginPath();
        context.moveTo(cx - width / 2, cy);
        context.quadraticCurveTo(cx, cy + 24, cx + width / 2, cy);
        context.stroke();
        context.lineWidth = 5;
        context.beginPath();
        context.moveTo(cx + (cx < 256 ? -width / 2 : width / 2), cy);
        context.lineTo(cx + (cx < 256 ? -width / 2 - 13 : width / 2 + 13), cy - 9);
        context.stroke();
        context.globalAlpha = 1;
      }
    }

    // Tiny nose and an expression-sensitive mouth.
    context.strokeStyle = "#b77968";
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(256, 270);
    context.lineTo(251, 282);
    context.lineTo(259, 283);
    context.stroke();

    const mouthWidth = 26 + 66 * s;
    const mouthDrop = 4 + 30 * s;
    if (s > 0.12) {
      context.fillStyle = "#8e4447";
      context.beginPath();
      context.moveTo(256 - mouthWidth / 2, 347);
      context.quadraticCurveTo(256, 347 + mouthDrop * 1.65, 256 + mouthWidth / 2, 347);
      context.quadraticCurveTo(256, 347 + mouthDrop * 0.35, 256 - mouthWidth / 2, 347);
      context.fill();
      context.fillStyle = "#e58b8b";
      context.beginPath();
      context.ellipse(256, 350 + mouthDrop * 0.65, mouthWidth * 0.25, 4 + 5 * s, 0, 0, TAU);
      context.fill();
    }
    context.strokeStyle = "#7d3c3c";
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(256 - mouthWidth / 2, 347);
    context.quadraticCurveTo(256, 347 + mouthDrop, 256 + mouthWidth / 2, 347);
    context.stroke();
    faceTexture.needsUpdate = true;
  }

  drawFace(0, 0);
  character.userData.face = ({ blink = 0, smile = 0 } = {}) => {
    if (Math.abs(blink - previousBlink) > 0.004 || Math.abs(smile - previousSmile) > 0.004) {
      previousBlink = blink;
      previousSmile = smile;
      drawFace(blink, smile);
    }
  };

  // One continuous shell forms the cap, pointed bangs, sides, and back of the bob.
  part(head, hairShellGeometry(), toon(0xffffff, {
    vertexColors: true,
    side: THREE.DoubleSide,
    alphaMap: hairAlphaTexture(),
    alphaTest: 0.5,
  }));

  // A few side locks soften the shell edge and frame the cheeks.
  for (const side of [-1, 1]) {
    lock(head, [
      [side * 0.15, 0.22, -0.035], [side * 0.185, 0.15, -0.025],
      [side * 0.18, 0.04, -0.015], [side * 0.15, -0.09, -0.025],
    ], 0.035, 0.001, hair, 0.68);
    lock(head, [
      [side * 0.12, 0.23, 0.015], [side * 0.15, 0.15, 0.035],
      [side * 0.145, 0.04, 0.025], [side * 0.12, -0.04, -0.005],
    ], 0.024, 0.001, hairLight, 0.62);
  }

  // Back layers emerge from inside the shell and extend the bob to the collar.
  for (const [index, x] of [-0.15, -0.10, -0.05, 0, 0.05, 0.10, 0.15].entries()) {
    lock(head, [
      [x, 0.20, -0.10], [x * 1.10 + (index - 3) * 0.008, 0.11, -0.21],
      [x * 1.15 - (index - 3) * 0.008, -0.01, -0.22],
      [x * 1.06 + (index - 3) * 0.006, -0.12 - index * 0.003, -0.17],
    ], 0.036, 0.001, index % 2 ? hairLight : hair, 0.66);
  }

  // The two distinctive long ahoge antennae.
  tube(head, [
    [-0.015, 0.31, 0.015], [-0.07, 0.40, 0.02], [-0.14, 0.47, 0.015],
    [-0.17, 0.49, 0], [-0.18, 0.45, -0.005],
  ], 0.006, hairDark, 28);
  tube(head, [
    [0.015, 0.31, 0.015], [0.06, 0.42, 0.02], [0.10, 0.49, 0.015],
    [0.13, 0.50, 0], [0.15, 0.45, -0.01],
  ], 0.006, hairDark, 28);

  // Continuous skinned sleeves bend at the elbow without capsule seams.
  function buildArm(upper, lower, hand, side) {
    const upperName = upper.name;
    const lowerName = lower.name;
    const armWeights = (x, y, z) => {
      const blend = smooth01((y - 0.835) / 0.09);
      if (y >= 0.925) return [[upperName, 1]];
      if (y <= 0.835) return [[lowerName, 1]];
      return [[lowerName, 1 - blend], [upperName, blend]];
    };
    const sleeve = limbGeometry(side * 0.21, 1.155, 0.635, (y) => {
      if (y >= 0.88) return 0.052 + 0.004 * smooth01((y - 0.88) / 0.275);
      return THREE.MathUtils.lerp(0.052, 0.044, (0.88 - y) / 0.245);
    }, 0.035, 20, 26);
    registerSkinned(sleeve, cream, armWeights);

    part(lower, new THREE.CylinderGeometry(0.048, 0.048, 0.07, 20), white,
      [0, -0.215, 0], [1, 1, 1], 0xb7b4b2, 1.025);
    part(lower, new THREE.CylinderGeometry(0.049, 0.049, 0.018, 20), red,
      [0, -0.245, 0]);
    part(lower, new THREE.CylinderGeometry(0.049, 0.049, 0.008, 20), navy,
      [0, -0.261, 0]);

    part(hand, unitSphere, skin, [0, -0.055, 0], [0.052, 0.068, 0.032], 0xa96f5c, 1.035);
    const lengths = [0.045, 0.055, 0.052, 0.043];
    for (let i = 0; i < 4; i++) {
      const finger = part(hand, new THREE.CapsuleGeometry(0.0075, lengths[i], 4, 8), skin,
        [(i - 1.5) * 0.018, -0.125, 0.002], [1, 1, 1], 0xb77968, 1.04);
      finger.rotation.z = (i - 1.5) * -0.07 * side;
    }
    const thumb = part(hand, new THREE.CapsuleGeometry(0.009, 0.040, 4, 8), skin,
      [-side * 0.052, -0.075, 0.005], [1, 1, 1], 0xb77968, 1.04);
    thumb.rotation.z = -side * 0.45;
  }
  buildArm(leftUpperArm, leftLowerArm, leftHand, 1);
  buildArm(rightUpperArm, rightLowerArm, rightHand, -1);

  // Continuous legs and socks share knee weights, keeping the joint covered.
  function buildLeg(upper, lower, foot, side) {
    const upperName = upper.name;
    const lowerName = lower.name;
    const legWeights = (x, y, z) => {
      const blend = smooth01((y - 0.35) / 0.10);
      if (y >= 0.45) return [[upperName, 1]];
      if (y <= 0.35) return [[lowerName, 1]];
      return [[lowerName, 1 - blend], [upperName, blend]];
    };
    const leg = limbGeometry(side * 0.10, 0.77, 0.10, (y) => {
      if (y >= 0.40) return THREE.MathUtils.lerp(0.052, 0.064, (y - 0.40) / 0.37);
      return THREE.MathUtils.lerp(0.045, 0.052, (y - 0.10) / 0.30);
    }, 0.04, 20, 28);
    registerSkinned(leg, skin, legWeights);
    const sock = limbGeometry(side * 0.10, 0.39, 0.105, () => 0.056, 0.025, 20, 20);
    registerSkinned(sock, socks, legWeights);

    part(foot, unitSphere, shoe, [0, -0.052, 0.055], [0.075, 0.058, 0.145]);
    part(foot, unitSphere, shoeDark, [0, -0.096, 0.055], [0.077, 0.014, 0.148]);
    part(foot, unitSphere, shoeDark, [0, 0.005, 0.075], [0.066, 0.012, 0.035], 0x2d1719, 1.04);
    tube(foot, [
      [-0.052, -0.020, 0.145], [0, -0.012, 0.165], [0.052, -0.020, 0.145],
    ], 0.003, shoeDark, 12);
  }
  buildLeg(leftUpperLeg, leftLowerLeg, leftFoot, 1);
  buildLeg(rightUpperLeg, rightLowerLeg, rightFoot, -1);

  // Bind all torso-weighted pieces to the same skeleton. The rest rotations remain identity.
  character.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneNames.map((name) => bones[name]));
  for (const mesh of skinnedParts) mesh.bind(skeleton);
  character.updateMatrixWorld(true);

  // The stage enables shadows on every mesh. Keep this character out of the
  // shadow pass to avoid acne on thin decals and overlapping hair geometry.
  character.traverse((object) => {
    if (!object.isMesh) return;
    for (const property of ["castShadow", "receiveShadow"]) {
      Object.defineProperty(object, property, {
        configurable: true,
        get: () => false,
        set: () => {},
      });
    }
  });

  character.userData.rig = bones;
  return character;
}
