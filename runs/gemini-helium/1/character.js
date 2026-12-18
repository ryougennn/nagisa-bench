import * as THREE from "three";

/**
 * Nagisa Furukawa (Clannad) — Hikarizaka High School Winter Uniform
 * Rigged for template.html's 8-second animation loop.
 *
 * Conventions:
 * - Feet soles at y = 0, facing +z, character's own left is +x.
 * - Head crown at y ≈ 1.56, arched ahoge loops reach y ≈ 1.72.
 * - All 17 required THREE.Bone nodes start at zero (identity) local rotation.
 * - Mixed rig: skinned continuous body/blazer/skirt/sleeves/legs + rigid head/hair/eyes/hands/shoes.
 * - userData.face({ blink, smile }) animates curved eyelid shutters, dynamic lash curves,
 *   eyebrows, cheek blush, and crisp redrawn mouth canvas.
 */

// ---------------------------------------------------------------------------
// Palette (sampled from reference.png, tuned for clean anime cel shading)
// ---------------------------------------------------------------------------
const PAL = {
  skin: 0xfde4cd,
  skinShadow: "#f3c3a6",
  hairMain: "#b56350",
  hairLight: "#d8876e",
  hairHighlight: "#f4b99d",
  hairDark: "#7e3d33",
  hairOutline: 0x4b241d,
  hairClip: 0xd9485d,
  turtleneck: "#4c568c",
  turtleneckDark: "#303864",
  collarWhite: "#f8f7fb",
  stripeRed: "#bf3850",
  stripeRedDark: "#972438",
  blazer: "#f7e9bc",
  blazerShadow: "#e4c995",
  blazerOutline: 0x6e5640,
  button: 0xf5f5fa,
  buttonRim: 0xbcb8c2,
  skirtMain: "#465086",
  skirtDark: "#2a315a",
  skirtOutline: 0x202546,
  sockWhite: "#f5f4f9",
  sockShadow: "#d8d8e6",
  shoeMain: 0x6e433d,
  shoeDark: 0x442724,
  shoeOutline: 0x2f1917,
  skinOutline: 0x8d5846,
  navyOutline: 0x23294d,
  lashColor: 0x2b130e,
};

// ---------------------------------------------------------------------------
// Procedural Canvas Textures & Toon Gradient Maps
// ---------------------------------------------------------------------------
function makeGradientMap(stops) {
  const w = stops.length;
  const data = new Uint8Array(w * 4);
  for (let i = 0; i < w; i++) {
    const v = Math.round(stops[i] * 255);
    data[i * 4 + 0] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, w, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function toTex(canvas, { srgb = true, wrap = THREE.ClampToEdgeWrapping } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeHairTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext("2d");

  // Warm vertical gradient (slightly darker at root/tips, luminous mid-crown)
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0.0, "#9c4d3e");
  bg.addColorStop(0.18, PAL.hairMain);
  bg.addColorStop(0.42, "#c6715b");
  bg.addColorStop(0.75, PAL.hairMain);
  bg.addColorStop(1.0, "#8f473a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Fine vertical hair strand striations
  for (let i = 0; i < 160; i++) {
    const x = (i / 160) * 512 + Math.sin(i * 12.7) * 2.5;
    const w = 1.2 + (i % 5) * 0.7;
    ctx.fillStyle = i % 3 === 0 ? "rgba(105,46,37,0.22)" : "rgba(232,155,128,0.16)";
    ctx.fillRect(x, 0, w, 512);
  }

  // Soft Key/Clannad anime glossy halo highlight band across upper-mid hair
  const haloY = 175;
  const hg = ctx.createLinearGradient(0, haloY - 52, 0, haloY + 56);
  hg.addColorStop(0.0, "rgba(244,185,157,0.0)");
  hg.addColorStop(0.35, "rgba(244,185,157,0.28)");
  hg.addColorStop(0.5, "rgba(255,216,192,0.52)");
  hg.addColorStop(0.68, "rgba(244,185,157,0.22)");
  hg.addColorStop(1.0, "rgba(244,185,157,0.0)");
  ctx.fillStyle = hg;
  ctx.fillRect(0, haloY - 52, 512, 108);

  // Jagged anime highlight breakups inside the halo band
  ctx.fillStyle = "rgba(165,80,66,0.28)";
  for (let i = 0; i < 18; i++) {
    const x = i * 30 + (i % 2) * 7;
    ctx.beginPath();
    ctx.moveTo(x, haloY - 40);
    ctx.lineTo(x + 9, haloY);
    ctx.lineTo(x + 15, haloY + 42);
    ctx.lineTo(x + 4, haloY + 42);
    ctx.closePath();
    ctx.fill();
  }

  return toTex(c, { wrap: THREE.RepeatWrapping });
}

function makeHairCrownTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext("2d");
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0.0, "#9a4b3d");
  bg.addColorStop(0.28, "#bf6b56");
  bg.addColorStop(0.62, PAL.hairMain);
  bg.addColorStop(1.0, "#8d463a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 200; i++) {
    const x = (i / 200) * 512;
    ctx.fillStyle = i % 2 === 0 ? "rgba(100,45,35,0.18)" : "rgba(235,160,130,0.15)";
    ctx.fillRect(x, 0, 1.5 + (i % 3) * 0.6, 512);
  }

  // Soft crown highlight ring
  const hg = ctx.createLinearGradient(0, 110, 0, 210);
  hg.addColorStop(0, "rgba(255,214,190,0.0)");
  hg.addColorStop(0.45, "rgba(255,214,190,0.44)");
  hg.addColorStop(0.6, "rgba(255,222,200,0.30)");
  hg.addColorStop(1, "rgba(255,214,190,0.0)");
  ctx.fillStyle = hg;
  ctx.fillRect(0, 110, 512, 100);

  return toTex(c, { wrap: THREE.RepeatWrapping });
}

function makeFaceSkinTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fde6d2";
  ctx.fillRect(0, 0, 512, 512);

  // Soft anime bangs shadow band across top forehead only (stays clean & luminous around eyes/cheeks!)
  const fg = ctx.createLinearGradient(0, 0, 0, 175);
  fg.addColorStop(0.0, "rgba(222,168,142,0.42)");
  fg.addColorStop(0.55, "rgba(232,182,158,0.18)");
  fg.addColorStop(1.0, "rgba(232,182,158,0.0)");
  ctx.fillStyle = fg;
  ctx.fillRect(0, 0, 512, 175);

  // Gentle soft warm shadow under chin edge
  const cg = ctx.createLinearGradient(0, 462, 0, 512);
  cg.addColorStop(0.0, "rgba(226,174,150,0.0)");
  cg.addColorStop(1.0, "rgba(226,174,150,0.28)");
  ctx.fillStyle = cg;
  ctx.fillRect(0, 462, 512, 50);

  // Very subtle rosy base warmth around cheeks
  for (const cx of [185, 327]) {
    const rg = ctx.createRadialGradient(cx, 318, 4, cx, 318, 56);
    rg.addColorStop(0, "rgba(248,162,150,0.20)");
    rg.addColorStop(1, "rgba(248,162,150,0.0)");
    ctx.fillStyle = rg;
    ctx.fillRect(cx - 64, 256, 128, 128);
  }
  return toTex(c);
}

function makeBlushTexture() {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 256, 128);

  const g = ctx.createRadialGradient(128, 64, 6, 128, 64, 96);
  g.addColorStop(0.0, "rgba(244,122,126,0.85)");
  g.addColorStop(0.55, "rgba(246,144,142,0.42)");
  g.addColorStop(1.0, "rgba(246,144,142,0.0)");
  ctx.save();
  ctx.scale(1.2, 0.72);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128 / 1.2, 64 / 0.72, 96, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle cute anime diagonal blush hash strokes
  ctx.strokeStyle = "rgba(232,102,110,0.45)";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  for (let i = -2; i <= 2; i++) {
    const x = 128 + i * 24;
    ctx.beginPath();
    ctx.moveTo(x - 6, 80);
    ctx.lineTo(x + 6, 48);
    ctx.stroke();
  }
  return toTex(c);
}

function makeEyeTexture() {
  // Huge warm Key/Clannad chestnut-amber eye with sparkle glow & dual white highlights
  const c = makeCanvas(512, 512);
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 512, 512);

  // Clip to rounded anime eye socket shape (slightly boxy/soft-rectangular Clannad style)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(32, 232);
  ctx.bezierCurveTo(36, 98, 128, 52, 258, 52);
  ctx.bezierCurveTo(392, 52, 476, 112, 482, 240);
  ctx.bezierCurveTo(486, 374, 412, 456, 260, 458);
  ctx.bezierCurveTo(108, 460, 28, 376, 32, 232);
  ctx.closePath();
  ctx.clip();

  // Sclera base
  ctx.fillStyle = "#fdfcfe";
  ctx.fillRect(0, 0, 512, 512);

  // Soft cool lavender-gray top shadow cast by upper lashes
  const sg = ctx.createLinearGradient(0, 50, 0, 200);
  sg.addColorStop(0.0, "#b8a8be");
  sg.addColorStop(0.45, "#d8cedc");
  sg.addColorStop(1.0, "rgba(255,255,255,0.0)");
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, 512, 205);

  // Iris outer ellipse (slightly tall oval, big Clannad iris filling ~72% width!)
  const ix = 258, iy = 258, irx = 186, iry = 202;

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(ix, iy, irx, iry, 0, 0, Math.PI * 2);
  ctx.clip();

  // Deep espresso upper-to-amber lower gradient
  const ig = ctx.createLinearGradient(0, iy - iry, 0, iy + iry);
  ig.addColorStop(0.0, "#1c0703");
  ig.addColorStop(0.28, "#3e1206");
  ig.addColorStop(0.55, "#7d3110");
  ig.addColorStop(0.76, "#c97422");
  ig.addColorStop(0.92, "#f0b44a");
  ig.addColorStop(1.0, "#752c0c");
  ctx.fillStyle = ig;
  ctx.fillRect(0, 0, 512, 512);

  // Bright warm golden-amber crescent glow at lower iris
  const gg = ctx.createRadialGradient(ix, iy + 112, 16, ix, iy + 100, 150);
  gg.addColorStop(0.0, "rgba(255,232,126,0.98)");
  gg.addColorStop(0.42, "rgba(244,172,56,0.86)");
  gg.addColorStop(0.78, "rgba(182,82,18,0.25)");
  gg.addColorStop(1.0, "rgba(120,40,8,0.0)");
  ctx.fillStyle = gg;
  ctx.beginPath();
  ctx.ellipse(ix, iy + 96, 148, 118, 0, 0, Math.PI * 2);
  ctx.fill();

  // Radiating fine iris spokes
  ctx.save();
  ctx.translate(ix, iy);
  for (let i = 0; i < 42; i++) {
    const ang = (i / 42) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? "rgba(38,10,4,0.34)" : "rgba(255,205,98,0.26)";
    ctx.lineWidth = i % 3 === 0 ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * 48, Math.sin(ang) * 52);
    ctx.lineTo(Math.cos(ang) * 182, Math.sin(ang) * 198);
    ctx.stroke();
  }
  ctx.restore();

  // Dark upper shadow hood across top 40% of iris
  const hood = ctx.createLinearGradient(0, iy - iry, 0, iy + 22);
  hood.addColorStop(0.0, "rgba(18,4,2,0.94)");
  hood.addColorStop(0.55, "rgba(42,11,4,0.68)");
  hood.addColorStop(1.0, "rgba(42,11,4,0.0)");
  ctx.fillStyle = hood;
  ctx.fillRect(0, iy - iry, 512, iry + 30);

  // Dark crisp pupil
  ctx.fillStyle = "#160402";
  ctx.beginPath();
  ctx.ellipse(ix, iy + 4, 72, 92, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft warm amber ring gleam right inside bottom pupil rim (signature Clannad jewel gleam)
  ctx.strokeStyle = "rgba(255,220,115,0.68)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(ix, iy + 18, 92, 108, 0, 0.25 * Math.PI, 0.75 * Math.PI);
  ctx.stroke();

  // Small twinkling 4-point star sparkle in lower amber region
  const drawStar = (sx, sy, r, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const rad = k % 2 === 0 ? r : r * 0.3;
      const px = sx + Math.cos(a) * rad;
      const py = sy + Math.sin(a) * rad;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };
  drawStar(ix - 2, iy + 114, 34, "rgba(255,250,210,0.92)");
  drawStar(ix + 68, iy + 90, 18, "rgba(255,244,185,0.75)");

  // Deep crisp outer iris ring border
  ctx.strokeStyle = "#210803";
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.ellipse(ix, iy, irx - 6, iry - 6, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();

  // Big glossy pure-white anime highlight oval (upper-left consistently on BOTH eyes)
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(174, 152, 54, 42, -0.32, 0, Math.PI * 2);
  ctx.fill();

  // Secondary lower-right bright sparkle dot
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.beginPath();
  ctx.ellipse(358, 338, 28, 24, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Tiny upper-right glossy bead
  ctx.fillStyle = "rgba(255,252,240,0.88)";
  ctx.beginPath();
  ctx.ellipse(362, 168, 17, 14, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Subtle lower-left bright rim pearl
  ctx.fillStyle = "rgba(255,248,225,0.78)";
  ctx.beginPath();
  ctx.ellipse(166, 356, 22, 12, 0.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Thin crisp dark lower eyelid outline right along the bottom edge
  ctx.strokeStyle = "#3a1610";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(88, 412);
  ctx.bezierCurveTo(158, 456, 360, 456, 434, 408);
  ctx.stroke();

  return toTex(c);
}

function makeSailorCollarTexture() {
  // u wraps left-front -> right-back -> left-back -> right-front, v = 0 (neck) -> 1 (outer edge)
  const c = makeCanvas(1024, 512);
  const ctx = c.getContext("2d");

  ctx.fillStyle = PAL.collarWhite;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle soft lavender-blue crease shading near neck fold
  const ng = ctx.createLinearGradient(0, 0, 0, 140);
  ng.addColorStop(0.0, "#dcd9e6");
  ng.addColorStop(0.6, "rgba(248,247,251,0.0)");
  ctx.fillStyle = ng;
  ctx.fillRect(0, 0, 1024, 140);

  // Double crimson-rose stripes near the outer edge (v ~ 0.62..0.92)
  const drawStripe = (y, h) => {
    ctx.fillStyle = PAL.stripeRed;
    ctx.fillRect(0, y, 1024, h);
    ctx.fillStyle = "rgba(130,22,42,0.22)";
    ctx.fillRect(0, y + h - 4, 1024, 4);
  };
  drawStripe(326, 34);
  drawStripe(396, 34);

  // Crisp subtle navy/rose edge trim line at very bottom rim
  ctx.fillStyle = "#e3e0ec";
  ctx.fillRect(0, 488, 1024, 24);

  return toTex(c, { wrap: THREE.RepeatWrapping });
}

function makeCuffTexture() {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext("2d");

  ctx.fillStyle = PAL.collarWhite;
  ctx.fillRect(0, 0, 512, 256);

  // Top shadow where cream sleeve overlaps cuff edge
  const tg = ctx.createLinearGradient(0, 0, 0, 36);
  tg.addColorStop(0, "#d9d6e4");
  tg.addColorStop(1, "rgba(248,247,251,0.0)");
  ctx.fillStyle = tg;
  ctx.fillRect(0, 0, 512, 36);

  // Matching double crimson-rose stripes around white cuff
  ctx.fillStyle = PAL.stripeRed;
  ctx.fillRect(0, 74, 512, 32);
  ctx.fillRect(0, 136, 512, 32);

  // Subtle dark underside edge shading
  ctx.fillStyle = PAL.stripeRedDark;
  ctx.fillRect(0, 102, 512, 4);
  ctx.fillRect(0, 164, 512, 4);

  const bg = ctx.createLinearGradient(0, 210, 0, 256);
  bg.addColorStop(0, "rgba(220,218,232,0)");
  bg.addColorStop(1, "rgba(205,202,220,0.5)");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 210, 512, 46);

  return toTex(c, { wrap: THREE.RepeatWrapping });
}

function makeBlazerTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext("2d");

  ctx.fillStyle = PAL.blazer;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical waist/hip shade bands for tailored anime look
  const vg = ctx.createLinearGradient(0, 0, 0, 512);
  vg.addColorStop(0.0, "#eed7a8");
  vg.addColorStop(0.14, "#f9ecc2");
  vg.addColorStop(0.54, "#f4e1ad");
  vg.addColorStop(0.68, "#f9ecc2");
  vg.addColorStop(0.95, "#f2dca8");
  vg.addColorStop(1.0, "#dfc08c");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, 512, 512);

  // Soft fold highlights under chest and near waist (u = 0.25 is front +z)
  const frontX = 256;
  ctx.strokeStyle = "rgba(195,155,104,0.34)";
  ctx.lineWidth = 4;
  // Center front placket seam
  ctx.beginPath();
  ctx.moveTo(frontX, 95);
  ctx.lineTo(frontX, 415);
  ctx.stroke();

  // Subtle waist dart crease hints
  ctx.strokeStyle = "rgba(195,155,104,0.22)";
  ctx.lineWidth = 3;
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(frontX + sx * 42, 190);
    ctx.quadraticCurveTo(frontX + sx * 36, 280, frontX + sx * 46, 370);
    ctx.stroke();
    // Back seam hints
    ctx.beginPath();
    ctx.moveTo(sx > 0 ? 48 : 464, 150);
    ctx.lineTo(sx > 0 ? 52 : 460, 440);
    ctx.stroke();
  }

  return toTex(c, { wrap: THREE.RepeatWrapping });
}

function makeEmblemTexture() {
  // Hikarizaka High School shield crest (royal blue, gold border, crimson ribbon scroll)
  const c = makeCanvas(256, 256);
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 256, 256);

  const shieldPath = (pad = 0) => {
    ctx.beginPath();
    ctx.moveTo(128, 22 + pad);
    ctx.quadraticCurveTo(192 - pad * 0.4, 24 + pad, 214 - pad, 48 + pad);
    ctx.lineTo(208 - pad, 134);
    ctx.bezierCurveTo(202 - pad, 188 - pad * 0.3, 166, 218 - pad * 0.5, 128, 234 - pad);
    ctx.bezierCurveTo(90, 218 - pad * 0.5, 54 + pad, 188 - pad * 0.3, 48 + pad, 134);
    ctx.lineTo(42 + pad, 48 + pad);
    ctx.quadraticCurveTo(64 + pad * 0.4, 24 + pad, 128, 22 + pad);
    ctx.closePath();
  };

  // Outer dark gold border rim
  shieldPath(0);
  ctx.fillStyle = "#8a621c";
  ctx.fill();

  // Bright golden shield frame
  shieldPath(7);
  ctx.fillStyle = "#f2c652";
  ctx.fill();

  // Royal navy blue inner field
  shieldPath(20);
  const fg = ctx.createLinearGradient(0, 40, 0, 220);
  fg.addColorStop(0, "#1c3f88");
  fg.addColorStop(1, "#0e2252");
  ctx.fillStyle = fg;
  ctx.fill();

  // Inner thin white-gold pin border
  shieldPath(27);
  ctx.strokeStyle = "#f7df96";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Central ornate gold cross / star emblem
  ctx.fillStyle = "#f6d268";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(128, 62);
  ctx.lineTo(140, 96);
  ctx.lineTo(176, 98);
  ctx.lineTo(146, 120);
  ctx.lineTo(160, 158);
  ctx.lineTo(128, 138);
  ctx.lineTo(96, 158);
  ctx.lineTo(110, 120);
  ctx.lineTo(80, 98);
  ctx.lineTo(116, 96);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Center jewel circle
  ctx.fillStyle = "#fff8dc";
  ctx.beginPath();
  ctx.arc(128, 114, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1c3f88";
  ctx.beginPath();
  ctx.arc(128, 114, 9, 0, Math.PI * 2);
  ctx.fill();

  // Crimson ribbon scroll near bottom of shield
  ctx.fillStyle = "#c4384e";
  ctx.strokeStyle = "#7a1b2b";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 174);
  ctx.quadraticCurveTo(128, 198, 192, 174);
  ctx.lineTo(186, 196);
  ctx.quadraticCurveTo(128, 218, 70, 196);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Little gold highlight dots on ribbon
  ctx.fillStyle = "#f5d47a";
  ctx.fillRect(102, 189, 52, 4);

  return toTex(c);
}

function makeTurtleneckTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext("2d");
  ctx.fillStyle = PAL.turtleneck;
  ctx.fillRect(0, 0, 256, 256);

  // Fine vertical knit ribs
  for (let i = 0; i < 64; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(32,38,72,0.28)" : "rgba(116,128,186,0.20)";
    ctx.fillRect(i * 4, 0, 2, 256);
  }
  // Subtle horizontal fold creases under chin
  const fg = ctx.createLinearGradient(0, 0, 0, 256);
  fg.addColorStop(0.0, "rgba(24,28,58,0.38)");
  fg.addColorStop(0.2, "rgba(120,132,190,0.14)");
  fg.addColorStop(0.45, "rgba(24,28,58,0.22)");
  fg.addColorStop(0.7, "rgba(110,124,180,0.08)");
  fg.addColorStop(1.0, "rgba(24,28,58,0.25)");
  ctx.fillStyle = fg;
  ctx.fillRect(0, 0, 256, 256);

  return toTex(c, { wrap: THREE.RepeatWrapping });
}

function makeSkirtTexture(numPleats) {
  const c = makeCanvas(1024, 256);
  const ctx = c.getContext("2d");
  ctx.fillStyle = PAL.skirtMain;
  ctx.fillRect(0, 0, 1024, 256);

  const pw = 1024 / numPleats;
  for (let i = 0; i < numPleats; i++) {
    const x0 = i * pw;
    // Align baked AO precisely with 3D knife-pleat fold profile (valley at 0.80..1.0/0.0..0.16)
    const pg = ctx.createLinearGradient(x0, 0, x0 + pw, 0);
    pg.addColorStop(0.00, "#242b52");
    pg.addColorStop(0.14, "#364072");
    pg.addColorStop(0.18, "#5865a0");
    pg.addColorStop(0.62, "#49548c");
    pg.addColorStop(0.80, "#3b4578");
    pg.addColorStop(0.84, "#252c54");
    pg.addColorStop(1.00, "#242b52");
    ctx.fillStyle = pg;
    ctx.fillRect(x0, 0, pw + 0.5, 256);
  }

  // Slight AO darkening near top waistband under blazer
  const tg = ctx.createLinearGradient(0, 0, 0, 72);
  tg.addColorStop(0, "rgba(16,20,42,0.62)");
  tg.addColorStop(1, "rgba(16,20,42,0)");
  ctx.fillStyle = tg;
  ctx.fillRect(0, 0, 1024, 72);

  // Subtle crisp hem stitch line near bottom
  ctx.fillStyle = "rgba(24,30,58,0.45)";
  ctx.fillRect(0, 240, 1024, 6);
  ctx.fillStyle = "rgba(116,128,188,0.22)";
  ctx.fillRect(0, 236, 1024, 3);

  return toTex(c, { wrap: THREE.RepeatWrapping });
}

function makeLegTexture(sockLineV) {
  // v = 0 at hip top, v = 1 at ankle bottom (flipped via flipY=true? Canvas y=0 is v=1!)
  // So remember CanvasTexture default flipY = true: canvas y=0 -> UV v=1 (top), canvas y=H -> UV v=0 (bottom).
  const c = makeCanvas(256, 512);
  const ctx = c.getContext("2d");

  // Fair warm anime skin upper leg
  ctx.fillStyle = "#fde4cd";
  ctx.fillRect(0, 0, 256, 512);

  // Soft knee shading around UV v = 0.51 -> canvas y = (1 - 0.51)*512 = 250
  const kneeY = 235;
  const kg = ctx.createRadialGradient(128, kneeY, 10, 128, kneeY, 72);
  kg.addColorStop(0.0, "rgba(242,188,162,0.46)");
  kg.addColorStop(0.55, "rgba(248,208,184,0.22)");
  kg.addColorStop(1.0, "rgba(253,228,205,0.0)");
  ctx.fillStyle = kg;
  ctx.fillRect(0, kneeY - 80, 256, 160);

  // Cute anime knee highlight ovals
  ctx.fillStyle = "rgba(255,246,238,0.55)";
  ctx.beginPath();
  ctx.ellipse(128, kneeY - 12, 26, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // White calf-length sock from sockLineV down to ankle bottom
  const sockY = Math.round((1 - sockLineV) * 512);
  // Tiny contact shadow on skin directly above sock elastic cuff
  const sg = ctx.createLinearGradient(0, sockY - 12, 0, sockY + 2);
  sg.addColorStop(0, "rgba(180,128,110,0.0)");
  sg.addColorStop(1, "rgba(180,128,110,0.34)");
  ctx.fillStyle = sg;
  ctx.fillRect(0, sockY - 12, 256, 14);

  // Crisp white sock fill
  ctx.fillStyle = PAL.sockWhite;
  ctx.fillRect(0, sockY, 256, 512 - sockY);

  // Ribbed top sock cuff band
  ctx.fillStyle = "#e6e5f0";
  ctx.fillRect(0, sockY + 12, 256, 4);
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = "rgba(198,196,214,0.24)";
    ctx.fillRect(i * 8, sockY, 2, 14);
  }

  // Soft vertical sheen along center front of sock
  const shinG = ctx.createLinearGradient(0, sockY, 0, 512);
  shinG.addColorStop(0, "rgba(220,220,236,0.16)");
  shinG.addColorStop(0.5, "rgba(255,255,255,0.24)");
  shinG.addColorStop(1, "rgba(206,206,226,0.38)");
  ctx.fillStyle = shinG;
  ctx.fillRect(0, sockY, 256, 512 - sockY);

  return toTex(c, { wrap: THREE.RepeatWrapping });
}

function drawMouth(ctx, w, h, smile) {
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h * 0.44;
  const s = THREE.MathUtils.clamp(smile, 0, 1);

  if (s < 0.08) {
    // Classic tiny calm Nagisa neutral anime dot-dash (reference.png)
    ctx.strokeStyle = "#622c26";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy + 4);
    ctx.quadraticCurveTo(cx, cy + 2, cx + 16, cy + 4);
    ctx.stroke();
    return;
  }

  // Smooth transition from sweet closed curve to bright cheerful open anime smile!
  const width = THREE.MathUtils.lerp(24, 96, s);
  const openH = s > 0.25 ? THREE.MathUtils.smoothstep(s, 0.25, 1.0) * 62 : 0;
  const dip = THREE.MathUtils.lerp(2, 10, s);

  if (openH > 4) {
    // Open happy D-shape anime smile interior
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - width, cy - dip);
    ctx.quadraticCurveTo(cx, cy - dip * 0.1 + 10, cx + width, cy - dip);
    ctx.bezierCurveTo(
      cx + width * 0.88, cy + openH * 1.18,
      cx - width * 0.88, cy + openH * 1.18,
      cx - width, cy - dip
    );
    ctx.closePath();

    // Rosy coral-crimson interior
    const mg = ctx.createLinearGradient(0, cy - 8, 0, cy + openH + 14);
    mg.addColorStop(0.0, "#b84452");
    mg.addColorStop(0.55, "#de6670");
    mg.addColorStop(1.0, "#ec868a");
    ctx.fillStyle = mg;
    ctx.fill();

    ctx.clip();

    // Soft bright tongue arc at bottom
    ctx.fillStyle = "#f7a4a4";
    ctx.beginPath();
    ctx.ellipse(cx, cy + openH * 0.92, width * 0.62, openH * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp subtle white upper teeth band right below top lip
    ctx.fillStyle = "#fffaf8";
    ctx.fillRect(cx - width * 0.78, cy - dip - 4, width * 1.56, 16);

    ctx.restore();

    // Warm dark-brown crisp anime outline around smile
    ctx.strokeStyle = "#5a241f";
    ctx.lineWidth = 7.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(cx - width, cy - dip);
    ctx.quadraticCurveTo(cx, cy - dip * 0.1 + 10, cx + width, cy - dip);
    ctx.bezierCurveTo(
      cx + width * 0.88, cy + openH * 1.18,
      cx - width * 0.88, cy + openH * 1.18,
      cx - width, cy - dip
    );
    ctx.closePath();
    ctx.stroke();
  } else {
    // Gentle closed upturned smile arc during early transition
    const curve = THREE.MathUtils.lerp(4, 24, s);
    ctx.strokeStyle = "#5e2822";
    ctx.lineWidth = 7.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - width, cy - curve * 0.35);
    ctx.quadraticCurveTo(cx, cy + curve, cx + width, cy - curve * 0.35);
    ctx.stroke();
  }
}

// ---------------------------------------------------------------------------
// Geometry Builders: Loft, Hair Strands, Outline Hulls
// ---------------------------------------------------------------------------
/**
 * Build a smooth lofted BufferGeometry from ring descriptors.
 * Each ring: { y, rx, rz, cx=0, cz=0, v, deform?(theta, ringIdx, p) }
 * theta = 0 faces +z, increasing CCW toward +x (so +z=0, +x=PI/2, -z=PI, -x=3PI/2).
 */
function buildLoft(rings, segs, { capTop = false, capBottom = false, doubleSided = false, uOffset = 0, deform: optDeform = null } = {}) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const stride = segs + 1;

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const v = ring.v !== undefined ? ring.v : r / Math.max(1, rings.length - 1);
    const cx = ring.cx || 0;
    const cz = ring.cz || 0;
    const deformFn = ring.deform || optDeform;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const theta = u * Math.PI * 2 + uOffset;
      let px = cx + Math.sin(theta) * ring.rx;
      let py = ring.y;
      let pz = cz + Math.cos(theta) * ring.rz;
      if (deformFn) {
        const out = deformFn(theta, r, px, py, pz, u, v);
        if (out) { px = out[0]; py = out[1]; pz = out[2]; }
      }
      positions.push(px, py, pz);
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      // Outer CCW winding when rings go from bottom -> top or top -> bottom
      const goingUp = rings[rings.length - 1].y > rings[0].y;
      if (goingUp) {
        indices.push(a, b, d, a, d, c);
        if (doubleSided) indices.push(a, d, b, a, c, d);
      } else {
        indices.push(a, d, b, a, c, d);
        if (doubleSided) indices.push(a, b, d, a, d, c);
      }
    }
  }

  const addCap = (ringIdx, isTop) => {
    const ring = rings[ringIdx];
    const centerIdx = positions.length / 3;
    positions.push(ring.cx || 0, ring.y, ring.cz || 0);
    uvs.push(0.5, isTop ? 1 : 0);
    for (let s = 0; s < segs; s++) {
      const a = ringIdx * stride + s;
      const b = a + 1;
      if (isTop) indices.push(centerIdx, a, b);
      else indices.push(centerIdx, b, a);
    }
  };

  if (capBottom) addCap(0, rings[0].y > rings[rings.length - 1].y);
  if (capTop) addCap(rings.length - 1, rings[rings.length - 1].y > rings[0].y);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Stitch seam normals at s=0 and s=segs so there's no hard vertical lighting crease
  const norm = geo.getAttribute("normal");
  for (let r = 0; r < rings.length; r++) {
    const i0 = r * stride;
    const i1 = i0 + segs;
    const nx = norm.getX(i0) + norm.getX(i1);
    const ny = norm.getY(i0) + norm.getY(i1);
    const nz = norm.getZ(i0) + norm.getZ(i1);
    const len = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(i0, nx / len, ny / len, nz / len);
    norm.setXYZ(i1, nx / len, ny / len, nz / len);
  }
  norm.needsUpdate = true;
  return geo;
}

/**
 * Attach skinIndex / skinWeight attributes to a geometry from a weight function.
 * weightFn(x, y, z) -> array of [boneIdx, weight] pairs (normalized automatically).
 */
function applySkinWeights(geo, weightFn) {
  const pos = geo.getAttribute("position");
  const n = pos.count;
  const skinIndices = new Uint16Array(n * 4);
  const skinWeights = new Float32Array(n * 4);

  for (let i = 0; i < n; i++) {
    const pairs = weightFn(pos.getX(i), pos.getY(i), pos.getZ(i))
      .filter(p => p[1] > 1e-4)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    let sum = 0;
    for (const [, w] of pairs) sum += w;
    if (sum < 1e-5) { pairs.length = 0; pairs.push([0, 1]); sum = 1; }
    for (let k = 0; k < 4; k++) {
      if (k < pairs.length) {
        skinIndices[i * 4 + k] = pairs[k][0];
        skinWeights[i * 4 + k] = pairs[k][1] / sum;
      }
    }
  }
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4));
  return geo;
}

/**
 * Build a volumetric anime hair strand along a 3D curve with a lens/diamond cross-section
 * so it catches soft cel highlights and tapers cleanly at root and tip.
 */
function buildHairStrand(points, {
  width = 0.042,
  thickness = 0.018,
  taperStart = 0.85,
  taperEnd = 0.02,
  curveSegs = 18,
  ringSegs = 8,
  upHint = null,
  archPower = 0.85,
  ribRidge = 0.16,
  twist = 0,
  flattenOutward = true,
} = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2])));
  const positions = [];
  const uvs = [];
  const indices = [];

  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const worldOut = new THREE.Vector3();

  for (let i = 0; i <= curveSegs; i++) {
    const t = i / curveSegs;
    const p = curve.getPoint(t);
    curve.getTangent(t, tangent).normalize();

    if (upHint) {
      normal.copy(upHint).normalize();
    } else if (flattenOutward) {
      // Orient thickness normal radially outward from head center (0, 1.40, -0.01)
      worldOut.set(p.x, (p.y - 1.40) * 0.45, p.z + 0.01);
      if (worldOut.lengthSq() < 1e-5) worldOut.set(0, 0, 1);
      worldOut.normalize();
      normal.copy(worldOut);
    } else {
      normal.set(0, 0, 1);
    }

    // Orthogonalize normal to tangent
    normal.addScaledVector(tangent, -normal.dot(tangent));
    if (normal.lengthSq() < 1e-5) normal.set(0, 1, 0).cross(tangent);
    normal.normalize();
    binormal.crossVectors(tangent, normal).normalize();

    if (twist !== 0) {
      const ang = twist * t;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const nx = normal.x * ca + binormal.x * sa;
      const ny = normal.y * ca + binormal.y * sa;
      const nz = normal.z * ca + binormal.z * sa;
      const bx = -normal.x * sa + binormal.x * ca;
      const by = -normal.y * sa + binormal.y * ca;
      const bz = -normal.z * sa + binormal.z * ca;
      normal.set(nx, ny, nz);
      binormal.set(bx, by, bz);
    }

    // Smooth plump belly near 0.25..0.55 tapering nicely to tip
    let env;
    if (t < 0.22) {
      env = THREE.MathUtils.lerp(taperStart, 1.0, Math.sin((t / 0.22) * Math.PI * 0.5));
    } else {
      const u = (t - 0.22) / 0.78;
      env = THREE.MathUtils.lerp(1.0, taperEnd, Math.pow(u, archPower));
    }
    const w = width * 0.5 * env;
    const th = thickness * 0.5 * env;

    for (let j = 0; j <= ringSegs; j++) {
      const u = j / ringSegs;
      const a = u * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Diamond/lens cross-section with crisp central anime ridge on outer side
      const bx = ca * w;
      const ny = sa * th * (1.0 - 0.32 * Math.abs(ca)) + (sa > 0 ? ribRidge * th * Math.pow(sa, 3) : 0);
      positions.push(
        p.x + binormal.x * bx + normal.x * ny,
        p.y + binormal.y * bx + normal.y * ny,
        p.z + binormal.z * bx + normal.z * ny
      );
      uvs.push(u, 1.0 - t);
    }
  }

  const stride = ringSegs + 1;
  for (let i = 0; i < curveSegs; i++) {
    for (let j = 0; j < ringSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create an inverted-hull anime outline mesh (rigid or skinned).
 * Slightly pushes vertices along their normals; uses BackSide colored dark ink.
 */
function makeOutlineGeometry(sourceGeo, thickness) {
  const geo = sourceGeo.clone();
  const pos = geo.getAttribute("position");
  const norm = geo.getAttribute("normal");
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + norm.getX(i) * thickness,
      pos.getY(i) + norm.getY(i) * thickness,
      pos.getZ(i) + norm.getZ(i) * thickness
    );
  }
  pos.needsUpdate = true;
  return geo;
}

const _outlineDepthMat = new THREE.MeshDepthMaterial({
  depthWrite: false,
  colorWrite: false,
  side: THREE.BackSide,
});

function addOutlineMesh(parent, sourceGeo, color, thickness, { skeleton = null } = {}) {
  const oGeo = makeOutlineGeometry(sourceGeo, thickness);
  const oMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
  let mesh;
  if (skeleton) {
    mesh = new THREE.SkinnedMesh(oGeo, oMat);
    mesh.bind(skeleton);
  } else {
    mesh = new THREE.Mesh(oGeo, oMat);
  }
  // Keep outline hulls from writing offset depth into the stage shadow map (eliminates moire)
  mesh.customDepthMaterial = _outlineDepthMat;
  parent.add(mesh);
  return mesh;
}

/**
 * Helper to smoothly evaluate anime head radius at (y, theta) so eyes, lids, lashes,
 * brows, blush, mouth, and nose hug the EXACT sculpted face contour without floating or clipping!
 */
function headSurfacePoint(uAngle, vElev) {
  // vElev: 0 = bottom chin (y=1.292), 1 = top crown (y=1.545)
  // Parametric head sphere center at y = 1.422, semi-axes softened into Key/Clannad egg shape
  const phi = vElev * Math.PI; // 0 = bottom, PI = top
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const yCenter = 1.422;
  const ry = 0.128;
  let y = yCenter - cosPhi * ry;

  // Base horizontal radii
  let rx = 0.106 * sinPhi;
  let rz = 0.104 * sinPhi;

  // Slight soft anime cheek fullness around eye/cheek height (vElev ~ 0.25..0.52)
  const frontness = Math.max(0, Math.cos(uAngle));
  const cheekBand = Math.exp(-Math.pow((vElev - 0.34) / 0.16, 2));
  rx *= 1.0 + 0.08 * cheekBand;
  // Slightly fuller forward cheek contour, gently tapered lower chin
  const chinBand = Math.pow(Math.max(0, 1.0 - vElev * 2.2), 1.6);
  const jawNarrow = 1.0 - 0.28 * chinBand * (0.45 + 0.55 * frontness);
  rx *= jawNarrow;
  rz *= 1.0 - 0.14 * chinBand;

  // Subtle flat/soft forward anime face plane (eyes sit nicely forward without bulging sphere snout)
  const faceFlat = 1.0 - 0.09 * Math.pow(frontness, 2.2) * Math.exp(-Math.pow((vElev - 0.44) / 0.26, 2));
  rz *= faceFlat;

  // Tiny soft rounded cranium extension at upper back (-z)
  const backness = Math.max(0, -Math.cos(uAngle));
  rz *= 1.0 + 0.10 * backness * Math.exp(-Math.pow((vElev - 0.62) / 0.28, 2));

  // Soft chin drop right at front bottom tip
  if (vElev < 0.25) {
    y -= 0.008 * frontness * Math.pow(1.0 - vElev / 0.25, 1.5);
  }

  return new THREE.Vector3(Math.sin(uAngle) * rx, y, Math.cos(uAngle) * rz);
}

/**
 * Given world-space-like target (x, y) on the front face (+z), find exact point on the
 * contoured face surface pushed outward along the surface normal by `offset`.
 */
function sampleFrontFace(x, y, offset = 0.0) {
  // Invert headSurfacePoint numerically for vElev and uAngle
  let v = THREE.MathUtils.clamp((y - 1.294) / 0.256, 0.04, 0.96);
  let u = Math.asin(THREE.MathUtils.clamp(x / 0.106, -0.92, 0.92));
  for (let iter = 0; iter < 6; iter++) {
    const p = headSurfacePoint(u, v);
    const py = headSurfacePoint(u, Math.min(0.98, v + 0.004));
    const px = headSurfacePoint(u + 0.004, v);
    const dy = (py.y - p.y) / 0.004 || 0.25;
    const dx = (px.x - p.x) / 0.004 || 0.1;
    v = THREE.MathUtils.clamp(v + (y - p.y) / dy * 0.7, 0.03, 0.97);
    u = THREE.MathUtils.clamp(u + (x - p.x) / dx * 0.7, -1.25, 1.25);
  }
  const p = headSurfacePoint(u, v);
  // Finite-difference outward normal
  const pu = headSurfacePoint(u + 0.01, v).sub(headSurfacePoint(u - 0.01, v));
  const pv = headSurfacePoint(u, Math.min(0.99, v + 0.01)).sub(headSurfacePoint(u, Math.max(0.01, v - 0.01)));
  const n = new THREE.Vector3().crossVectors(pu, pv).normalize();
  if (n.z < 0) n.negate();
  return p.addScaledVector(n, offset);
}

/**
 * Create a curved BufferGeometry patch conforming to the contoured front face around (cx, cy).
 */
function makeFacePatch(cx, cy, w, h, offset, segX = 10, segY = 8) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let j = 0; j <= segY; j++) {
    const v = j / segY;
    const y = cy + (v - 0.5) * h;
    for (let i = 0; i <= segX; i++) {
      const u = i / segX;
      const x = cx + (u - 0.5) * w;
      const p = sampleFrontFace(x, y, offset);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }
  const stride = segX + 1;
  for (let j = 0; j < segY; j++) {
    for (let i = 0; i < segX; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = (j + 1) * stride + i;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a ribbon mesh along an array of 3D front-face points with per-point half-width.
 */
function makeRibbonMesh(material, numSegs = 16) {
  const vertCount = (numSegs + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const indices = [];
  for (let i = 0; i < numSegs; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;

  const update = (pts2d, halfWidths, zOffset) => {
    const arr = geo.getAttribute("position").array;
    for (let i = 0; i <= numSegs; i++) {
      const t = i / numSegs;
      const idxF = t * (pts2d.length - 1);
      const i0 = Math.floor(idxF);
      const i1 = Math.min(pts2d.length - 1, i0 + 1);
      const f = idxF - i0;
      const x = THREE.MathUtils.lerp(pts2d[i0][0], pts2d[i1][0], f);
      const y = THREE.MathUtils.lerp(pts2d[i0][1], pts2d[i1][1], f);
      const hw = typeof halfWidths === "function" ? halfWidths(t) : halfWidths;

      // Normal in XY plane perpendicular to stroke tangent
      const px0 = pts2d[Math.max(0, i0 - 1)][0];
      const py0 = pts2d[Math.max(0, i0 - 1)][1];
      const px1 = pts2d[Math.min(pts2d.length - 1, i1)][0];
      const py1 = pts2d[Math.min(pts2d.length - 1, i1)][1];
      let tx = px1 - px0, ty = py1 - py0;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl; ty /= tl;
      const nx = -ty, ny = tx;

      const pTop = sampleFrontFace(x + nx * hw, y + ny * hw, zOffset);
      const pBot = sampleFrontFace(x - nx * hw, y - ny * hw, zOffset);
      const o = i * 6;
      arr[o + 0] = pTop.x; arr[o + 1] = pTop.y; arr[o + 2] = pTop.z;
      arr[o + 3] = pBot.x; arr[o + 4] = pBot.y; arr[o + 5] = pBot.z;
    }
    geo.getAttribute("position").needsUpdate = true;
    geo.computeVertexNormals();
  };

  return { mesh, update };
}

/**
 * Helper to build a cute sculpted anime hand (palm + 5 tapered fingers, palm facing +z).
 * side = +1 (left hand, thumb on +x outer side), -1 (right hand, thumb on -x outer side).
 */
function buildHand(side, skinMat) {
  const hand = new THREE.Group();

  // Contoured rounded palm
  const palmGeo = buildLoft([
    { y: 0.004, rx: 0.017, rz: 0.009 },
    { y: -0.010, rx: 0.022, rz: 0.010 },
    { y: -0.032, rx: 0.026, rz: 0.0095 },
    { y: -0.050, rx: 0.027, rz: 0.0085 },
  ], 14, { capTop: true, capBottom: true });
  const palm = new THREE.Mesh(palmGeo, skinMat);
  hand.add(palm);
  addOutlineMesh(hand, palmGeo, PAL.skinOutline, 0.0020);

  // Soft tapered finger builder along a slight natural curve
  const makeFinger = (pts, rBase, rTip) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
    const segs = 7, rSegs = 8;
    const positions = [], uvs = [], indices = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = curve.getPoint(t);
      const tang = curve.getTangent(t).normalize();
      const ref = new THREE.Vector3(0, 0, 1);
      const b1 = new THREE.Vector3().crossVectors(tang, ref);
      if (b1.lengthSq() < 1e-4) b1.set(1, 0, 0);
      b1.normalize();
      const b2 = new THREE.Vector3().crossVectors(b1, tang).normalize();
      const r = THREE.MathUtils.lerp(rBase, rTip, t * t * 0.6 + t * 0.4);
      for (let j = 0; j <= rSegs; j++) {
        const a = (j / rSegs) * Math.PI * 2;
        positions.push(
          p.x + (b1.x * Math.cos(a) + b2.x * Math.sin(a)) * r,
          p.y + (b1.y * Math.cos(a) + b2.y * Math.sin(a)) * r,
          p.z + (b1.z * Math.cos(a) + b2.z * Math.sin(a)) * r
        );
        uvs.push(j / rSegs, t);
      }
    }
    const stride = rSegs + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < rSegs; j++) {
        const a = i * stride + j;
        // Outward CCW winding so peach skin faces camera (not inverted brown outline!)
        indices.push(a, a + stride + 1, a + 1, a, a + stride, a + stride + 1);
      }
    }
    // Rounded fingertip cap
    const tipP = curve.getPoint(1);
    const tipIdx = positions.length / 3;
    positions.push(tipP.x, tipP.y, tipP.z);
    uvs.push(0.5, 1);
    const lastRing = segs * stride;
    for (let j = 0; j < rSegs; j++) indices.push(tipIdx, lastRing + j, lastRing + j + 1);

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, skinMat);
    hand.add(m);
    addOutlineMesh(hand, g, PAL.skinOutline, 0.0017);
  };

  // Thumb on outer anatomical side (palm faces +z: left hand thumb = +x, right hand thumb = -x)
  makeFinger([
    [side * 0.020, -0.022, 0.004],
    [side * 0.036, -0.036, 0.011],
    [side * 0.045, -0.052, 0.014],
  ], 0.0072, 0.0046);

  // Index, middle, ring, pinky (slightly splayed & gently relaxed toward +z like reference.png)
  makeFinger([
    [side * 0.018, -0.048, 0.001],
    [side * 0.022, -0.072, 0.004],
    [side * 0.025, -0.094, 0.006],
  ], 0.0060, 0.0038);

  makeFinger([
    [side * 0.006, -0.050, 0.000],
    [side * 0.006, -0.077, 0.004],
    [side * 0.006, -0.102, 0.007],
  ], 0.0062, 0.0039);

  makeFinger([
    [-side * 0.007, -0.049, 0.000],
    [-side * 0.010, -0.075, 0.004],
    [-side * 0.013, -0.097, 0.007],
  ], 0.0058, 0.0037);

  makeFinger([
    [-side * 0.019, -0.046, 0.000],
    [-side * 0.024, -0.066, 0.003],
    [-side * 0.028, -0.084, 0.006],
  ], 0.0051, 0.0034);

  return hand;
}

/**
 * Helper to build a cute glossy brown penny loafer (flat sole sitting strictly at world y = 0).
 * Local coordinates are relative to ankle bone (0, 0.095, 0).
 */
function buildLoafer(ankleY, shoeMat, darkMat) {
  const shoe = new THREE.Group();
  const base = -ankleY; // world y=0 -> local y=-ankleY

  // Main upper shoe body (built along z axis via rotated loft)
  const zStations = [
    { z: -0.056, halfW: 0.025, hBot: 0.014, hTop: 0.054 },
    { z: -0.042, halfW: 0.032, hBot: 0.013, hTop: 0.056 },
    { z: -0.016, halfW: 0.034, hBot: 0.011, hTop: 0.054 },
    { z:  0.018, halfW: 0.036, hBot: 0.010, hTop: 0.056 },
    { z:  0.056, halfW: 0.040, hBot: 0.009, hTop: 0.051 },
    { z:  0.092, halfW: 0.039, hBot: 0.009, hTop: 0.042 },
    { z:  0.118, halfW: 0.030, hBot: 0.010, hTop: 0.033 },
    { z:  0.129, halfW: 0.015, hBot: 0.012, hTop: 0.024 },
  ];
  const segs = 18;
  const positions = [], uvs = [], indices = [];
  for (let i = 0; i < zStations.length; i++) {
    const st = zStations[i];
    const v = i / (zStations.length - 1);
    for (let j = 0; j <= segs; j++) {
      const u = j / segs;
      const a = u * Math.PI * 2;
      const cx = Math.sin(a) * st.halfW;
      const sy = Math.cos(a);
      // Flat bottom sole, rounded upper toe box / instep
      let py;
      if (sy >= 0) {
        py = base + THREE.MathUtils.lerp(st.hBot, st.hTop, Math.pow(sy, 0.72));
      } else {
        py = base + st.hBot * (1 + sy * 0.15);
      }
      positions.push(cx, py, st.z);
      uvs.push(u, v);
    }
  }
  const stride = segs + 1;
  for (let i = 0; i < zStations.length - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * stride + j;
      indices.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  // Heel & toe caps
  const addZCap = (stationIdx, front) => {
    const st = zStations[stationIdx];
    const cIdx = positions.length / 3;
    positions.push(0, base + (st.hBot + st.hTop) * 0.5, st.z);
    uvs.push(0.5, front ? 1 : 0);
    for (let j = 0; j < segs; j++) {
      const a = stationIdx * stride + j;
      if (front) indices.push(cIdx, a + 1, a);
      else indices.push(cIdx, a, a + 1);
    }
  };
  addZCap(0, false);
  addZCap(zStations.length - 1, true);

  const upperGeo = new THREE.BufferGeometry();
  upperGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  upperGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  upperGeo.setIndex(indices);
  upperGeo.computeVertexNormals();
  const upperMesh = new THREE.Mesh(upperGeo, shoeMat);
  shoe.add(upperMesh);
  addOutlineMesh(shoe, upperGeo, PAL.shoeOutline, 0.0028);

  // Flat dark sole plate strictly grounded at y = 0.000
  const soleShape = new THREE.Shape();
  soleShape.moveTo(0, -0.058);
  soleShape.bezierCurveTo(0.036, -0.056, 0.041, -0.015, 0.042, 0.032);
  soleShape.bezierCurveTo(0.044, 0.095, 0.036, 0.132, 0, 0.133);
  soleShape.bezierCurveTo(-0.036, 0.132, -0.044, 0.095, -0.042, 0.032);
  soleShape.bezierCurveTo(-0.041, -0.015, -0.036, -0.056, 0, -0.058);
  const soleGeo = new THREE.ExtrudeGeometry(soleShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.0015,
    bevelSegments: 2,
  });
  soleGeo.rotateX(Math.PI / 2);
  soleGeo.computeBoundingBox();
  // Pin absolute bottom of shoe sole precisely at world y = 0.000
  soleGeo.translate(0, base - soleGeo.boundingBox.min.y, 0);
  soleGeo.computeVertexNormals();
  const sole = new THREE.Mesh(soleGeo, darkMat);
  shoe.add(sole);

  // Low heel block at rear (bottom flush at world y=0)
  const heelGeo = new THREE.BoxGeometry(0.068, 0.016, 0.046);
  heelGeo.translate(0, base + 0.008, -0.032);
  const heel = new THREE.Mesh(heelGeo, darkMat);
  shoe.add(heel);

  // Classic penny-loafer horizontal saddle strap visible & snug across instep
  const strapGeo = new THREE.TorusGeometry(0.0395, 0.0058, 10, 22, Math.PI * 0.96);
  strapGeo.rotateZ(Math.PI * 0.02);
  strapGeo.scale(1.03, 0.62, 1.72);
  strapGeo.translate(0, base + 0.0315, 0.044);
  const strap = new THREE.Mesh(strapGeo, new THREE.MeshToonMaterial({ color: 0x56302b, shadowSide: THREE.BackSide }));
  shoe.add(strap);

  // Subtle dark leather trim ring right where white sock exits ankle collar
  const collarTrim = new THREE.TorusGeometry(0.033, 0.0042, 8, 20);
  collarTrim.rotateX(Math.PI / 2);
  collarTrim.scale(0.95, 1.28, 1.0);
  collarTrim.translate(0, base + 0.056, 0.002);
  const trim = new THREE.Mesh(collarTrim, darkMat);
  shoe.add(trim);

  return shoe;
}

// ---------------------------------------------------------------------------
// Main Character Builder
// ---------------------------------------------------------------------------
export function buildCharacter() {
  const root = new THREE.Group();
  root.name = "NagisaFurukawa";

  // Toon gradient maps (bright warm sunny cel shading!)
  const toonSkin = makeGradientMap([0.88, 0.96, 1.0]);
  const toonCloth = makeGradientMap([0.74, 0.91, 1.0]);
  const toonHair = makeGradientMap([0.76, 0.92, 1.0]);
  const toonShoe = makeGradientMap([0.66, 0.86, 1.0]);

  // Procedural textures
  const hairTex = makeHairTexture();
  const hairCrownTex = makeHairCrownTexture();
  const faceSkinTex = makeFaceSkinTexture();
  const blushTex = makeBlushTexture();
  const eyeTex = makeEyeTexture();
  const collarTex = makeSailorCollarTexture();
  const cuffTex = makeCuffTexture();
  const blazerTex = makeBlazerTexture();
  const emblemTex = makeEmblemTexture();
  const turtleneckTex = makeTurtleneckTexture();
  const NUM_PLEATS = 18;
  const skirtTex = makeSkirtTexture(NUM_PLEATS);
  const SOCK_LINE_V = 0.56; // white sock rises slightly below knee (y ≈ 0.378)
  const legTex = makeLegTexture(SOCK_LINE_V);

  // Materials (shadowSide: BackSide eliminates self-shadow acne / moire banding!)
  const skinMat = new THREE.MeshToonMaterial({
    color: PAL.skin,
    emissive: 0x422d22,
    emissiveIntensity: 0.38,
    gradientMap: toonSkin,
    shadowSide: THREE.BackSide,
  });
  const faceSkinMat = new THREE.MeshBasicMaterial({
    map: faceSkinTex,
  });
  const lidMat = new THREE.MeshBasicMaterial({
    color: 0xfde6d2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const hairMat = new THREE.MeshToonMaterial({
    map: hairTex,
    emissive: 0x2c130c,
    emissiveIntensity: 0.34,
    gradientMap: toonHair,
    shadowSide: THREE.BackSide,
  });
  const hairCrownMat = new THREE.MeshToonMaterial({
    map: hairCrownTex,
    emissive: 0x2c130c,
    emissiveIntensity: 0.34,
    gradientMap: toonHair,
    shadowSide: THREE.BackSide,
  });
  const hairClipMat = new THREE.MeshToonMaterial({
    color: PAL.hairClip,
    emissive: 0x3a0f16,
    emissiveIntensity: 0.32,
    gradientMap: toonCloth,
    shadowSide: THREE.BackSide,
  });
  const turtleneckMat = new THREE.MeshToonMaterial({
    map: turtleneckTex,
    gradientMap: toonCloth,
    emissive: 0x10152b,
    emissiveIntensity: 0.28,
    shadowSide: THREE.BackSide,
  });
  const collarMat = new THREE.MeshToonMaterial({
    map: collarTex,
    gradientMap: toonCloth,
    emissive: 0x2b2938,
    emissiveIntensity: 0.32,
    side: THREE.DoubleSide,
    shadowSide: THREE.BackSide,
  });
  const cuffMat = new THREE.MeshToonMaterial({
    map: cuffTex,
    gradientMap: toonCloth,
    emissive: 0x2b2938,
    emissiveIntensity: 0.32,
    shadowSide: THREE.BackSide,
  });
  const cuffInnerMat = new THREE.MeshBasicMaterial({
    color: 0xd0c6b0,
    side: THREE.BackSide,
  });
  const blazerMat = new THREE.MeshToonMaterial({
    map: blazerTex,
    gradientMap: toonCloth,
    emissive: 0x3b301c,
    emissiveIntensity: 0.34,
    side: THREE.DoubleSide,
    shadowSide: THREE.BackSide,
  });
  const blazerSleeveMat = new THREE.MeshToonMaterial({
    color: 0xf9ecc2,
    gradientMap: toonCloth,
    emissive: 0x3b301c,
    emissiveIntensity: 0.34,
    shadowSide: THREE.BackSide,
  });
  const buttonMat = new THREE.MeshToonMaterial({
    color: PAL.button,
    gradientMap: toonCloth,
    emissive: 0x2a2a32,
    emissiveIntensity: 0.32,
    shadowSide: THREE.BackSide,
  });
  const buttonRimMat = new THREE.MeshToonMaterial({
    color: PAL.buttonRim,
    gradientMap: toonCloth,
    shadowSide: THREE.BackSide,
  });
  const skirtMat = new THREE.MeshToonMaterial({
    map: skirtTex,
    gradientMap: toonCloth,
    emissive: 0x10142c,
    emissiveIntensity: 0.28,
    side: THREE.DoubleSide,
    shadowSide: THREE.BackSide,
  });
  const skirtLiningMat = new THREE.MeshBasicMaterial({
    color: 0x1c203d,
    side: THREE.DoubleSide,
  });
  const legMat = new THREE.MeshToonMaterial({
    map: legTex,
    emissive: 0x352824,
    emissiveIntensity: 0.34,
    gradientMap: toonSkin,
    shadowSide: THREE.BackSide,
  });
  const shoeMat = new THREE.MeshToonMaterial({
    color: PAL.shoeMain,
    gradientMap: toonShoe,
    emissive: 0x1f0d0a,
    emissiveIntensity: 0.26,
    shadowSide: THREE.BackSide,
  });
  const shoeDarkMat = new THREE.MeshToonMaterial({
    color: PAL.shoeDark,
    gradientMap: toonShoe,
    shadowSide: THREE.BackSide,
  });
  const emblemMat = new THREE.MeshToonMaterial({
    map: emblemTex,
    transparent: true,
    alphaTest: 0.15,
    gradientMap: toonCloth,
    emissive: 0x222226,
    emissiveIntensity: 0.28,
    shadowSide: THREE.BackSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // -------------------------------------------------------------------------
  // 1. Exact Required Skeleton (17 THREE.Bone nodes, identity rest rotations)
  // -------------------------------------------------------------------------
  const makeBone = (name, parent, x, y, z) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };

  // World positions reference:
  // hips = (0, 0.815, 0)
  // spine = (0, 0.955, 0)
  // chest = (0, 1.120, 0)
  // neck = (0, 1.255, 0)
  // head = (0, 1.315, 0)
  // leftShoulder = (+0.055, 1.225, 0)
  // leftUpperArm = (+0.160, 1.210, 0)
  // leftLowerArm = (+0.180, 0.985, 0)
  // leftHand     = (+0.194, 0.785, 0)
  // leftUpperLeg = (+0.068, 0.790, 0)
  // leftLowerLeg = (+0.068, 0.455, 0)
  // leftFoot     = (+0.068, 0.095, 0)
  const hips = makeBone("hips", root, 0, 0.815, 0);
  const spine = makeBone("spine", hips, 0, 0.140, 0);
  const chest = makeBone("chest", spine, 0, 0.165, 0);
  const neck = makeBone("neck", chest, 0, 0.135, 0);
  const head = makeBone("head", neck, 0, 0.060, 0);

  const leftShoulder = makeBone("leftShoulder", chest, 0.055, 0.105, 0);
  const leftUpperArm = makeBone("leftUpperArm", leftShoulder, 0.105, -0.015, 0);
  const leftLowerArm = makeBone("leftLowerArm", leftUpperArm, 0.020, -0.225, 0);
  const leftHand = makeBone("leftHand", leftLowerArm, 0.014, -0.200, 0);

  const rightShoulder = makeBone("rightShoulder", chest, -0.055, 0.105, 0);
  const rightUpperArm = makeBone("rightUpperArm", rightShoulder, -0.105, -0.015, 0);
  const rightLowerArm = makeBone("rightLowerArm", rightUpperArm, -0.020, -0.225, 0);
  const rightHand = makeBone("rightHand", rightLowerArm, -0.014, -0.200, 0);

  const leftUpperLeg = makeBone("leftUpperLeg", hips, 0.068, -0.025, 0);
  const leftLowerLeg = makeBone("leftLowerLeg", leftUpperLeg, 0, -0.335, 0);
  const leftFoot = makeBone("leftFoot", leftLowerLeg, 0, -0.360, 0);

  const rightUpperLeg = makeBone("rightUpperLeg", hips, -0.068, -0.025, 0);
  const rightLowerLeg = makeBone("rightLowerLeg", rightUpperLeg, 0, -0.335, 0);
  const rightFoot = makeBone("rightFoot", rightLowerLeg, 0, -0.360, 0);

  const boneList = [
    hips, spine, chest, neck, head,
    leftShoulder, leftUpperArm, leftLowerArm, leftHand,
    rightShoulder, rightUpperArm, rightLowerArm, rightHand,
    leftUpperLeg, leftLowerLeg, leftFoot,
    rightUpperLeg, rightLowerLeg, rightFoot,
  ];
  const BI = Object.fromEntries(boneList.map((b, i) => [b.name, i]));

  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);

  const skinnedGroup = new THREE.Group();
  skinnedGroup.name = "SkinnedBody";
  root.add(skinnedGroup);

  const addSkinned = (geo, mat, { outlineColor = null, outlineThick = 0.0028 } = {}) => {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.bind(skeleton);
    skinnedGroup.add(m);
    if (outlineColor !== null) {
      addOutlineMesh(skinnedGroup, geo, outlineColor, outlineThick, { skeleton });
    }
    return m;
  };

  // Weight helper for torso height (hips -> spine -> chest -> neck)
  const torsoWeight = (x, y, z) => {
    const tSpine = THREE.MathUtils.smoothstep(y, 0.85, 0.99);
    const tChest = THREE.MathUtils.smoothstep(y, 1.01, 1.15);
    const tNeck = THREE.MathUtils.smoothstep(y, 1.22, 1.28);
    let wHips = 1 - tSpine;
    let wSpine = tSpine * (1 - tChest);
    let wChest = tChest * (1 - tNeck);
    let wNeck = tNeck;
    return [
      [BI.hips, wHips],
      [BI.spine, wSpine],
      [BI.chest, wChest],
      [BI.neck, wNeck],
    ];
  };

  // Weight helper for blazer skirt hem / pleated skirt so raised knee lifts front smoothly!
  const skirtLegWeight = (x, y, z, legFactor = 0.72) => {
    const base = torsoWeight(x, y, z);
    const low = 1.0 - THREE.MathUtils.smoothstep(y, 0.65, 0.90);
    // Front (+z) lifts strongly with thigh; outer sides gently; back barely moves
    const frontFactor = THREE.MathUtils.smoothstep(z, -0.05, 0.10);
    const sideL = THREE.MathUtils.smoothstep(x, -0.03, 0.08);
    const sideR = THREE.MathUtils.smoothstep(-x, -0.03, 0.08);
    const wl = low * frontFactor * sideL * legFactor;
    const wr = low * frontFactor * sideR * legFactor;
    const remain = Math.max(0.05, 1.0 - wl - wr);
    return [
      ...base.map(([bi, w]) => [bi, w * remain]),
      [BI.leftUpperLeg, wl],
      [BI.rightUpperLeg, wr],
    ];
  };

  // -------------------------------------------------------------------------
  // 2. Dark Blue Turtleneck Sweater & Neck Skin
  // -------------------------------------------------------------------------
  const turtleneckGeo = buildLoft([
    { y: 1.09, rx: 0.072, rz: 0.068, v: 0.0 },
    { y: 1.15, rx: 0.068, rz: 0.065, v: 0.25 },
    { y: 1.21, rx: 0.054, rz: 0.054, v: 0.55 },
    { y: 1.252, rx: 0.048, rz: 0.048, v: 0.72 },
    { y: 1.288, rx: 0.046, rz: 0.046, v: 0.92 },
    { y: 1.298, rx: 0.041, rz: 0.041, v: 1.0 },
  ], 24, { capTop: true });
  applySkinWeights(turtleneckGeo, torsoWeight);
  addSkinned(turtleneckGeo, turtleneckMat, { outlineColor: PAL.navyOutline, outlineThick: 0.0022 });

  // Small inner neck skin column seamlessly tucked inside turtleneck into head base
  const neckSkinGeo = buildLoft([
    { y: 1.275, rx: 0.039, rz: 0.039 },
    { y: 1.320, rx: 0.038, rz: 0.038 },
    { y: 1.355, rx: 0.042, rz: 0.040 },
  ], 18);
  applySkinWeights(neckSkinGeo, (x, y) => {
    const h = THREE.MathUtils.smoothstep(y, 1.29, 1.34);
    return [[BI.neck, 1 - h], [BI.head, h]];
  });
  addSkinned(neckSkinGeo, skinMat);

  // -------------------------------------------------------------------------
  // 3. Cream School Blazer Body (with waist curve, front inverted-V hem split,
  //    buttons, welt pockets, Hikarizaka emblem crest)
  // -------------------------------------------------------------------------
  const blazerRings = [
    { y: 0.805, rx: 0.172, rz: 0.132, v: 0.00 }, // cleanly clears flared pleated skirt below!
    { y: 0.855, rx: 0.154, rz: 0.118, v: 0.13 },
    { y: 0.915, rx: 0.128, rz: 0.098, v: 0.28 },
    { y: 0.955, rx: 0.109, rz: 0.088, v: 0.37 }, // smooth waist taper
    { y: 0.985, rx: 0.102, rz: 0.083, v: 0.45 }, // narrow waist
    { y: 1.020, rx: 0.108, rz: 0.087, v: 0.54 }, // smooth bust rise
    { y: 1.055, rx: 0.118, rz: 0.092, v: 0.62 },
    { y: 1.115, rx: 0.128, rz: 0.095, v: 0.77 }, // bust level
    { y: 1.175, rx: 0.133, rz: 0.085, v: 0.90 },
    { y: 1.222, rx: 0.132, rz: 0.070, v: 0.98 }, // shoulders tucked under collar & sleeve caps
    { y: 1.238, rx: 0.104, rz: 0.060, v: 1.00 },
  ];
  const blazerGeo = buildLoft(blazerRings, 44, {
    capTop: true,
    uOffset: Math.PI, // put u=0 seam at center back (-z), u=0.5 at front (+z)!
    deform: (theta, rIdx, px, py, pz) => {
      // Gentle bust fullness around y = 1.11 on front (+z)
      const front = Math.max(0, Math.cos(theta));
      if (rIdx >= 6 && rIdx <= 8 && front > 0.1) {
        const bustY = Math.exp(-Math.pow((py - 1.115) / 0.062, 2));
        pz += 0.014 * bustY * Math.pow(front, 1.3);
      }
      // Classic subtle inverted-V open slit at center front hem (below bottom button)
      if (rIdx <= 1 && Math.cos(theta) > 0.85) {
        const centerAmt = THREE.MathUtils.smoothstep(Math.cos(theta), 0.92, 1.0);
        const hAmt = 1.0 - rIdx * 0.72;
        py += 0.056 * centerAmt * hAmt;
        pz -= 0.008 * centerAmt;
      }
      // Subtle recess behind exposed front V-neck dark blue turtleneck
      if (rIdx >= 8 && Math.cos(theta) > 0.65) {
        const vRecess = THREE.MathUtils.smoothstep(Math.cos(theta), 0.65, 0.98);
        pz -= 0.022 * vRecess;
      }
      // Gently round off shoulder caps slightly downward near sides
      if (rIdx === 9) {
        py -= 0.012 * Math.pow(Math.abs(Math.sin(theta)), 2);
      }
      // Tiny waist indentation at back center
      if (rIdx === 4 && Math.cos(theta) < -0.5) {
        pz += 0.008 * Math.abs(Math.cos(theta));
      }
      return [px, py, pz];
    },
  });
  applySkinWeights(blazerGeo, (x, y, z) => {
    if (y < 0.95) return skirtLegWeight(x, y, z, 0.76);
    // Subtle shoulder weight blend near top outer corners
    const base = torsoWeight(x, y, z);
    const shL = THREE.MathUtils.smoothstep(x, 0.105, 0.16) * THREE.MathUtils.smoothstep(y, 1.15, 1.24);
    const shR = THREE.MathUtils.smoothstep(-x, 0.105, 0.16) * THREE.MathUtils.smoothstep(y, 1.15, 1.24);
    const rem = Math.max(0.25, 1.0 - 0.30 * (shL + shR));
    return [
      ...base.map(([bi, w]) => [bi, w * rem]),
      [BI.leftShoulder, 0.30 * shL],
      [BI.rightShoulder, 0.30 * shR],
    ];
  });
  addSkinned(blazerGeo, blazerMat, { outlineColor: PAL.blazerOutline, outlineThick: 0.0028 });

  // 3 White pearl buttons down center front placket
  const buttonYs = [1.098, 1.022, 0.946];
  const buttonZs = [0.114, 0.095, 0.096];
  for (let i = 0; i < 3; i++) {
    const bGeo = new THREE.CylinderGeometry(0.0105, 0.0105, 0.006, 14);
    bGeo.rotateX(Math.PI / 2);
    bGeo.translate(0, buttonYs[i], buttonZs[i]);
    applySkinWeights(bGeo, (x, y, z) => torsoWeight(x, y, z));
    const bm = addSkinned(bGeo, buttonMat);
    bm.customDepthMaterial = _outlineDepthMat;

    const rGeo = new THREE.TorusGeometry(0.0102, 0.0018, 6, 14);
    rGeo.translate(0, buttonYs[i], buttonZs[i] + 0.0025);
    applySkinWeights(rGeo, (x, y, z) => torsoWeight(x, y, z));
    const rm = addSkinned(rGeo, buttonRimMat);
    rm.customDepthMaterial = _outlineDepthMat;
  }

  // 2 Neat horizontal welt pocket flaps on lower waist (cleanly outside flared blazer)
  for (const s of [-1, 1]) {
    const pGeo = new THREE.BoxGeometry(0.050, 0.011, 0.008);
    pGeo.rotateY(s * 0.32);
    pGeo.translate(s * 0.084, 0.896, 0.095);
    applySkinWeights(pGeo, (x, y, z) => skirtLegWeight(x, y, z, 0.58));
    const pm = addSkinned(pGeo, blazerSleeveMat, { outlineColor: PAL.blazerOutline, outlineThick: 0.0014 });
    pm.customDepthMaterial = _outlineDepthMat;
  }

  // Hikarizaka High School Emblem Crest on LEFT chest (+x, viewer's right!)
  const crestGeo = new THREE.PlaneGeometry(0.064, 0.066, 6, 6);
  const cp = crestGeo.getAttribute("position");
  for (let i = 0; i < cp.count; i++) {
    const lx = cp.getX(i);
    const ly = cp.getY(i);
    // Curve gently across the left chest bust surface
    const wx = 0.072 + lx;
    const wy = 1.092 + ly;
    const wz = 0.100 - (lx * lx) * 1.4 - (wx - 0.055) * 0.28 - (ly * 0.09);
    cp.setXYZ(i, wx, wy, wz + 0.014);
  }
  cp.needsUpdate = true;
  crestGeo.computeVertexNormals();
  applySkinWeights(crestGeo, (x, y, z) => torsoWeight(x, y, z));
  addSkinned(crestGeo, emblemMat);

  // -------------------------------------------------------------------------
  // 4. White Sailor Collar with Double Crimson-Rose Stripes (Front V + Back Flap)
  // -------------------------------------------------------------------------
  // Draped cleanly outside blazer chest, shoulders & rectangular back flap!
  // NO BackSide outline hull on this DoubleSide sheet so zero brown z-fighting patches.
  const collarRings = [];
  const colSegs = 56;
  const colSteps = 6;
  for (let ri = 0; ri < colSteps; ri++) {
    const v = ri / (colSteps - 1); // 0 = neck edge, 1 = outer stripe border
    collarRings.push({
      y: 1.245,
      rx: 1,
      rz: 1,
      v: 1.0 - v, // canvas v=1 at neck, v=0 (double crimson stripes) at outer rim
      deform: (theta) => {
        const c = Math.cos(theta); // +1 front, -1 back
        const s = Math.sin(theta); // +1 left, -1 right
        const absS = Math.abs(s);

        // Neck ring sits snug around dark blue turtleneck
        const neckRx = 0.054;
        const neckRz = 0.055;
        const neckY = 1.264 - 0.036 * Math.pow(Math.max(0, c), 1.6);

        // Outer edge contour cleanly proud of the blazer bust, shoulders & back!
        let outRx, outRz, outY;
        if (c >= 0) {
          // Front V-shape meeting right above top button (y ≈ 1.132)
          const vFactor = Math.pow(c, 0.78);
          outRx = THREE.MathUtils.lerp(0.178, 0.090, Math.pow(c, 1.5));
          outRz = THREE.MathUtils.lerp(0.126, 0.132, Math.pow(c, 0.9));
          outY = THREE.MathUtils.lerp(1.206, 1.134, vFactor);
        } else {
          // Back wide rectangular sailor flap draping to y ≈ 1.072
          const bc = -c;
          outRx = 0.176;
          outRz = 0.122 + 0.015 * bc;
          const flap = THREE.MathUtils.smoothstep(absS, 0.92, 0.48);
          outY = THREE.MathUtils.lerp(1.206, 1.074, flap * 0.94 + bc * 0.06);
        }

        let rx = THREE.MathUtils.lerp(neckRx, outRx, Math.pow(v, 0.88));
        let rz = THREE.MathUtils.lerp(neckRz, outRz, Math.pow(v, 0.75));
        let py = THREE.MathUtils.lerp(neckY, outY, Math.pow(v, 0.82));
        let px = s * rx;
        let pz = c * rz;

        // Arch generously over shoulder & upper bust so zero cream shoulder peeks through!
        if (c >= 0) {
          py += 0.022 * Math.sin(v * Math.PI) * (0.45 + 0.55 * absS);
          pz += 0.016 * Math.sin(v * Math.PI) * c;
          // Crisp V tip meeting neatly at center front chest
          const frontTip = Math.pow(c, 3.2);
          px *= (1.0 - 0.92 * frontTip * Math.pow(v, 1.2));
          // Open V gap around dark blue turtleneck near neck
          const vGap = THREE.MathUtils.smoothstep(c, 0.72, 1.0) * (1.0 - Math.pow(v, 1.6));
          py -= 0.032 * vGap;
          pz += 0.008 * vGap;
        } else {
          // Back flat rectangular flap clearance
          const backFlat = THREE.MathUtils.smoothstep(-c, 0.20, 0.60);
          px = THREE.MathUtils.lerp(px, Math.sign(s || 1) * Math.min(0.154, Math.abs(px) * 1.12), backFlat * 0.45 * v);
          pz -= 0.015 * Math.sin(v * Math.PI) * (-c);
          py += 0.020 * Math.sin(v * Math.PI) * (0.5 + 0.5 * absS);
        }
        return [px, py, pz];
      },
    });
  }
  const collarGeo = buildLoft(collarRings, colSegs, { doubleSided: true });
  applySkinWeights(collarGeo, () => [
    [BI.chest, 0.88],
    [BI.neck, 0.12],
  ]);
  const collarMesh = addSkinned(collarGeo, collarMat);
  // Prevent thin DoubleSide sailor collar from casting diagonal shadow speckles onto itself
  collarMesh.customDepthMaterial = _outlineDepthMat;

  // Flat recessed dark blue turtleneck panel nestled smoothly inside the sailor V opening
  const vFillGeo = new THREE.PlaneGeometry(0.088, 0.125, 8, 6);
  const vp = vFillGeo.getAttribute("position");
  for (let i = 0; i < vp.count; i++) {
    const lx = vp.getX(i);
    const ly = vp.getY(i); // -0.0625 .. +0.0625
    const t = (ly + 0.0625) / 0.125; // 0 bottom V tip -> 1 top neck
    const nx = lx * (0.12 + 0.88 * Math.pow(t, 0.85));
    const ny = 1.202 + ly;
    const nz = THREE.MathUtils.lerp(0.112, 0.056, t) - (nx * nx) * 2.4;
    vp.setXYZ(i, nx, ny, nz);
  }
  vp.needsUpdate = true;
  vFillGeo.computeVertexNormals();
  applySkinWeights(vFillGeo, (x, y, z) => torsoWeight(x, y, z));
  const vFillMat = new THREE.MeshToonMaterial({
    map: turtleneckTex,
    gradientMap: toonCloth,
    emissive: 0x10152b,
    emissiveIntensity: 0.28,
    side: THREE.DoubleSide,
    shadowSide: THREE.BackSide,
  });
  const vFillMesh = addSkinned(vFillGeo, vFillMat);
  vFillMesh.customDepthMaterial = _outlineDepthMat;

  // -------------------------------------------------------------------------
  // 5. Real 3D Knife-Pleated Navy School Skirt (18 crisp folded pleats)
  // -------------------------------------------------------------------------
  const skirtSegs = NUM_PLEATS * 5;
  const buildPleatRing = (y, rWaist, rDelta, pleatDepth, v) => ({
    y,
    rx: 1,
    rz: 1,
    v,
    deform: (theta) => {
      const uNorm = (theta / (Math.PI * 2)) % 1;
      const pPhase = (uNorm * NUM_PLEATS) % 1;
      // Sharp asymmetric knife-pleat profile
      let fold;
      if (pPhase < 0.16) fold = THREE.MathUtils.lerp(-1, 1, pPhase / 0.16);
      else if (pPhase < 0.80) fold = THREE.MathUtils.lerp(1, 0.25, (pPhase - 0.16) / 0.64);
      else fold = THREE.MathUtils.lerp(0.25, -1, (pPhase - 0.80) / 0.20);
      const r = rWaist + rDelta + fold * pleatDepth;
      // Slightly oval cross-section (wider side-to-side than front-to-back)
      const rx = r * 1.13;
      const rz = r * 0.96;
      return [Math.sin(theta) * rx, y, Math.cos(theta) * rz];
    },
  });

  const skirtGeo = buildLoft([
    buildPleatRing(0.655, 0.150, 0.000, 0.013, 0.0),  // crisp flared hem
    buildPleatRing(0.715, 0.136, 0.000, 0.012, 0.28),
    buildPleatRing(0.775, 0.120, 0.000, 0.010, 0.56),
    buildPleatRing(0.835, 0.105, 0.000, 0.007, 0.82),
    buildPleatRing(0.895, 0.094, 0.000, 0.003, 1.00), // tucked cleanly inside flared blazer!
  ], skirtSegs, { doubleSided: true });
  applySkinWeights(skirtGeo, (x, y, z) => skirtLegWeight(x, y, z, 0.78));
  addSkinned(skirtGeo, skirtMat, { outlineColor: PAL.skirtOutline, outlineThick: 0.0022 });

  // Inner dark modesty skirt cap/lining so low angles never show hollow voids
  const liningGeo = buildLoft([
    { y: 0.745, rx: 0.130, rz: 0.112 },
    { y: 0.840, rx: 0.102, rz: 0.088 },
  ], 24, { capTop: true, doubleSided: true });
  applySkinWeights(liningGeo, () => [[BI.hips, 1.0]]);
  addSkinned(liningGeo, skirtLiningMat);

  // -------------------------------------------------------------------------
  // 6. Seamless Skinned Sleeves + Double-Striped White Bell Cuffs
  // -------------------------------------------------------------------------
  const buildArmSleeve = (side) => {
    const shName = side > 0 ? "leftShoulder" : "rightShoulder";
    const uaName = side > 0 ? "leftUpperArm" : "rightUpperArm";
    const laName = side > 0 ? "leftLowerArm" : "rightLowerArm";
    const hName = side > 0 ? "leftHand" : "rightHand";

    // Joint centerline:
    // shoulder joint = (side*0.160, 1.210, 0)
    // elbow joint    = (side*0.180, 0.985, 0)
    // wrist joint    = (side*0.194, 0.785, 0)
    const armRing = (y, radX, radZ, cxOverride = null) => {
      const t = THREE.MathUtils.clamp((1.210 - y) / (1.210 - 0.785), -0.1, 1.1);
      const cx = cxOverride !== null ? cxOverride : side * THREE.MathUtils.lerp(0.160, 0.194, THREE.MathUtils.clamp(t, 0, 1));
      return { y, cx, cz: 0, rx: radX, rz: radZ };
    };

    // Cream blazer sleeve (full rounded deltoid shoulder cap down to white cuff top y=0.865)
    const sleeveGeo = buildLoft([
      armRing(0.865, 0.039, 0.039),
      armRing(0.920, 0.036, 0.036),
      armRing(0.985, 0.035, 0.035), // elbow
      armRing(1.060, 0.037, 0.037),
      armRing(1.135, 0.042, 0.041),
      armRing(1.168, 0.047, 0.045, side * 0.156),
      armRing(1.196, 0.050, 0.047, side * 0.148),
      armRing(1.220, 0.046, 0.044, side * 0.132),
      armRing(1.236, 0.039, 0.038, side * 0.116),
      armRing(1.246, 0.026, 0.026, side * 0.100),
    ], 24, { capTop: true });

    const armWeight = (x, y) => {
      // Smooth wide blend across shoulder & elbow so raising arm to -2.4 bends roundly!
      const tUA = THREE.MathUtils.smoothstep(1.25 - y, 0.00, 0.11);
      const tLA = THREE.MathUtils.smoothstep(1.035 - y, 0.00, 0.10);
      const tChest = Math.max(0, 1.0 - THREE.MathUtils.smoothstep(Math.abs(x), 0.10, 0.165)) * (1.0 - tUA * 0.82);
      const wSh = (1.0 - tUA) * (1.0 - tChest);
      const wUA = tUA * (1.0 - tLA);
      const wLA = tLA;
      return [
        [BI.chest, tChest],
        [BI[shName], wSh],
        [BI[uaName], wUA],
        [BI[laName], wLA],
      ];
    };
    applySkinWeights(sleeveGeo, armWeight);
    addSkinned(sleeveGeo, blazerSleeveMat, { outlineColor: PAL.blazerOutline, outlineThick: 0.0024 });

    // Wide crisp white bell cuff (FrontSide outer + dark inner wall — zero brown z-fighting!)
    const cuffGeo = buildLoft([
      { ...armRing(0.800, 0.047, 0.046), v: 0.0 },
      { ...armRing(0.835, 0.0435, 0.0425), v: 0.5 },
      { ...armRing(0.870, 0.0405, 0.0395), v: 1.0 },
    ], 24);
    applySkinWeights(cuffGeo, () => [[BI[laName], 1.0]]);
    addSkinned(cuffGeo, cuffMat, { outlineColor: PAL.blazerOutline, outlineThick: 0.0022 });
    const cuffInnerGeo = buildLoft([
      { ...armRing(0.802, 0.045, 0.044), v: 0.0 },
      { ...armRing(0.868, 0.0385, 0.0375), v: 1.0 },
    ], 20);
    applySkinWeights(cuffInnerGeo, () => [[BI[laName], 1.0]]);
    addSkinned(cuffInnerGeo, cuffInnerMat);

    // Recessed wrist skin connecting inside cuff to rigid hand bone
    const wristGeo = buildLoft([
      armRing(0.778, 0.017, 0.012),
      armRing(0.808, 0.019, 0.014),
      armRing(0.838, 0.021, 0.016),
    ], 14);
    applySkinWeights(wristGeo, (x, y) => {
      const h = THREE.MathUtils.smoothstep(0.80 - y, 0.0, 0.025);
      return [[BI[laName], 1 - h], [BI[hName], h]];
    });
    addSkinned(wristGeo, skinMat);

    // Rigid sculpted cute anime hand attached directly to leftHand / rightHand bone
    const handBone = side > 0 ? leftHand : rightHand;
    const handMesh = buildHand(side, skinMat);
    handBone.add(handMesh);
  };
  buildArmSleeve(1);
  buildArmSleeve(-1);

  // -------------------------------------------------------------------------
  // 7. Continuous Seamless Skinned Legs (thigh -> knee -> calf -> sock -> ankle)
  // -------------------------------------------------------------------------
  const buildLeg = (side) => {
    const cx = side * 0.068;
    const ulName = side > 0 ? "leftUpperLeg" : "rightUpperLeg";
    const llName = side > 0 ? "leftLowerLeg" : "rightLowerLeg";
    const ftName = side > 0 ? "leftFoot" : "rightFoot";

    // Seamless leg from hidden hip top (y=0.800) down into loafer collar (y=0.055)
    // v=0 bottom (ankle), v=1 top (hip); sock top step at y=0.380 (v ~ 0.44 ->Wait! match SOCK_LINE_V!)
    // Exact leg height range: 0.055 .. 0.800 (span = 0.745)
    const yBot = 0.055, yTop = 0.800;
    const legV = (y) => (y - yBot) / (yTop - yBot);
    const sockTopY = yBot + (1.0 - SOCK_LINE_V) * (yTop - yBot); // Wait: UV v=0 is bottom (yBot), canvas y=H is v=0!
    // Double check makeLegTexture: sockY = (1 - SOCK_LINE_V) * 512.
    // Canvas y=sockY corresponds to UV v = 1 - sockY/512 = SOCK_LINE_V!
    // So sock spans UV v = 0 .. SOCK_LINE_V! Wait: we want sock top around y = 0.378!
    // With yBot=0.055, yTop=0.800: legV(0.378) = 0.433! Better set sockTopY right at v=SOCK_LINE_V
    // by mapping our custom ring v values directly so SOCK_LINE_V matches y = 0.378!
    const mapV = (y) => {
      if (y <= 0.378) return (y - yBot) / (0.378 - yBot) * SOCK_LINE_V;
      return SOCK_LINE_V + (y - 0.378) / (yTop - 0.378) * (1.0 - SOCK_LINE_V);
    };

    const legRings = [
      { y: 0.055, cx, cz: 0.002, rx: 0.025, rz: 0.028, v: mapV(0.055) },
      { y: 0.095, cx, cz: 0.000, rx: 0.026, rz: 0.029, v: mapV(0.095) }, // ankle
      { y: 0.145, cx, cz: -0.002, rx: 0.028, rz: 0.030, v: mapV(0.145) },
      { y: 0.225, cx, cz: -0.004, rx: 0.034, rz: 0.036, v: mapV(0.225) },
      { y: 0.310, cx, cz: -0.006, rx: 0.041, rz: 0.043, v: mapV(0.310) }, // soft calf curve
      { y: 0.375, cx, cz: -0.003, rx: 0.042, rz: 0.043, v: mapV(0.375) }, // sock cuff top
      { y: 0.379, cx, cz: -0.003, rx: 0.040, rz: 0.041, v: mapV(0.379) }, // slight 3D step to skin!
      { y: 0.455, cx, cz:  0.002, rx: 0.039, rz: 0.041, v: mapV(0.455) }, // knee joint!
      { y: 0.540, cx, cz:  0.002, rx: 0.046, rz: 0.048, v: mapV(0.540) },
      { y: 0.640, cx, cz:  0.001, rx: 0.052, rz: 0.054, v: mapV(0.640) },
      { y: 0.740, cx, cz:  0.000, rx: 0.056, rz: 0.058, v: mapV(0.740) },
      { y: 0.800, cx, cz:  0.000, rx: 0.056, rz: 0.057, v: mapV(0.800) },
    ];
    const legGeo = buildLoft(legRings, 24, {
      uOffset: Math.PI, // center seam at back (-z)
      deform: (theta, rIdx, px, py, pz) => {
        // Gentle knee patella shape forward on knee ring
        if (rIdx === 7 && Math.cos(theta) > 0.3) {
          pz += 0.004 * Math.pow(Math.cos(theta), 2);
        }
        // Subtle calf fullness at rear
        if (rIdx === 4 && Math.cos(theta) < -0.2) {
          pz -= 0.004 * Math.pow(-Math.cos(theta), 1.5);
        }
        return [px, py, pz];
      },
    });
    applySkinWeights(legGeo, (x, y) => {
      const tKnee = THREE.MathUtils.smoothstep(0.505 - y, 0.0, 0.10); // blends smoothly over knee y=0.455
      const tAnkle = THREE.MathUtils.smoothstep(0.115 - y, 0.0, 0.045);
      const tHip = THREE.MathUtils.smoothstep(y, 0.75, 0.80) * 0.25;
      const wUL = (1.0 - tKnee) * (1.0 - tHip);
      const wLL = tKnee * (1.0 - tAnkle);
      const wFt = tAnkle;
      return [
        [BI.hips, tHip],
        [BI[ulName], wUL],
        [BI[llName], wLL],
        [BI[ftName], wFt],
      ];
    });
    addSkinned(legGeo, legMat, { outlineColor: PAL.skinOutline, outlineThick: 0.0022 });

    // Subtle 3D white sock top cuff band torus so the below-knee sock pops in silhouette!
    const cuffTorus = new THREE.TorusGeometry(0.0415, 0.0028, 8, 22);
    cuffTorus.rotateX(Math.PI / 2);
    cuffTorus.scale(1.0, 1.04, 1.0);
    cuffTorus.translate(cx, 0.376, -0.003);
    applySkinWeights(cuffTorus, () => [[BI[llName], 1.0]]);
    addSkinned(cuffTorus, new THREE.MeshToonMaterial({ color: PAL.sockWhite, gradientMap: toonSkin }));

    // Rigid penny loafer attached to foot bone (sole strictly grounded at y=0)
    const footBone = side > 0 ? leftFoot : rightFoot;
    const shoe = buildLoafer(0.095, shoeMat, shoeDarkMat);
    footBone.add(shoe);
  };
  buildLeg(1);
  buildLeg(-1);

  // -------------------------------------------------------------------------
  // 8. Sculpted Anime Head (Rigid child of `head` bone — local y=0 is world y=1.315)
  // -------------------------------------------------------------------------
  const headWorldY = 1.315;
  const headGroup = new THREE.Group();
  headGroup.name = "HeadGroup";
  headGroup.position.set(0, -headWorldY, 0); // inside headGroup, coordinates match REST WORLD coordinates!
  head.add(headGroup);

  // Contoured anime egg head mesh matching headSurfacePoint() EXACTLY
  const hSegU = 40, hSegV = 30;
  const hPos = [], hUvs = [], hIdx = [];
  for (let j = 0; j <= hSegV; j++) {
    const v = j / hSegV;
    for (let i = 0; i <= hSegU; i++) {
      const u = i / hSegU;
      const theta = u * Math.PI * 2 + Math.PI; // seam at back (-z), front at u=0.5!
      const p = headSurfacePoint(theta, v);
      hPos.push(p.x, p.y, p.z);
      hUvs.push(u, v);
    }
  }
  const hStride = hSegU + 1;
  for (let j = 0; j < hSegV; j++) {
    for (let i = 0; i < hSegU; i++) {
      const a = j * hStride + i;
      hIdx.push(a, a + 1, a + hStride + 1, a, a + hStride + 1, a + hStride);
    }
  }
  const headGeo = new THREE.BufferGeometry();
  headGeo.setAttribute("position", new THREE.Float32BufferAttribute(hPos, 3));
  headGeo.setAttribute("uv", new THREE.Float32BufferAttribute(hUvs, 2));
  headGeo.setIndex(hIdx);
  headGeo.computeVertexNormals();
  const headMesh = new THREE.Mesh(headGeo, faceSkinMat);
  headGroup.add(headMesh);
  addOutlineMesh(headGroup, headGeo, PAL.skinOutline, 0.0024);

  // Cute tiny sculpted anime nose bump + warm shadow dot
  const nosePos = sampleFrontFace(0, 1.356, 0.0018);
  const noseGeo = new THREE.ConeGeometry(0.0048, 0.011, 8);
  noseGeo.rotateX(Math.PI * 0.42);
  noseGeo.translate(nosePos.x, nosePos.y, nosePos.z);
  const noseMesh = new THREE.Mesh(noseGeo, new THREE.MeshBasicMaterial({ color: 0xf7dac0 }));
  headGroup.add(noseMesh);

  const noseDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.0020, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xd09278 })
  );
  noseDot.scale.set(0.9, 1.2, 0.5);
  const ndPos = sampleFrontFace(0, 1.352, 0.0042);
  noseDot.position.copy(ndPos);
  headGroup.add(noseDot);

  // Subtle cute ears (mostly nestled inside bob hair)
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), skinMat);
    ear.scale.set(0.42, 1.15, 0.78);
    ear.position.set(s * 0.106, 1.380, -0.010);
    headGroup.add(ear);
  }

  // -------------------------------------------------------------------------
  // 9. Expressive Clannad Anime Eyes + Dynamic Eyelids, Lashes, Brows, Blush & Mouth
  // -------------------------------------------------------------------------
  const eyeCenterX = 0.048;
  const eyeCenterY = 1.386;
  const eyeW = 0.061;
  const eyeH = 0.056;

  const eyeMat = new THREE.MeshBasicMaterial({
    map: eyeTex,
    transparent: true,
    alphaTest: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const blushMat = new THREE.MeshBasicMaterial({
    map: blushTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.40,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const lashMat = new THREE.MeshBasicMaterial({
    color: PAL.lashColor,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const browMat = new THREE.MeshBasicMaterial({
    color: 0x622f26,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

  const eyeControls = [];
  for (const side of [-1, 1]) {
    const cx = side * eyeCenterX;

    // Curved anime eye quad hugging contoured face surface
    const eyeGeo = makeFacePatch(cx, eyeCenterY, eyeW, eyeH, 0.0022, 10, 8);
    const eyeMesh = new THREE.Mesh(eyeGeo, eyeMat);
    headGroup.add(eyeMesh);

    // Soft cheek blush patch right below eye
    const blushGeo = makeFacePatch(cx + side * 0.008, eyeCenterY - 0.036, 0.044, 0.022, 0.0018, 6, 4);
    const blushMesh = new THREE.Mesh(blushGeo, blushMat);
    headGroup.add(blushMesh);

    // Curved skin-toned upper eyelid shutter (slides cleanly down from top of eye when blink: 0 -> 1!)
    const lidSegX = 10, lidSegY = 6;
    const lidGeo = new THREE.BufferGeometry();
    const lidPos = new Float32Array((lidSegX + 1) * (lidSegY + 1) * 3);
    const lidIdx = [];
    for (let j = 0; j < lidSegY; j++) {
      for (let i = 0; i < lidSegX; i++) {
        const a = j * (lidSegX + 1) + i;
        const b = a + 1;
        const c = (j + 1) * (lidSegX + 1) + i;
        const d = c + 1;
        lidIdx.push(a, b, d, a, d, c);
      }
    }
    lidGeo.setAttribute("position", new THREE.BufferAttribute(lidPos, 3));
    lidGeo.setIndex(lidIdx);
    const lidMesh = new THREE.Mesh(lidGeo, lidMat);
    lidMesh.frustumCulled = false;
    headGroup.add(lidMesh);

    // Dynamic curved upper eyelash ribbon (sweeps smoothly from open arch to cute closed blink line!)
    const lash = makeRibbonMesh(lashMat, 14);
    headGroup.add(lash.mesh);

    // Dynamic soft anime eyebrow ribbon (gently raises on smile!)
    const brow = makeRibbonMesh(browMat, 8);
    headGroup.add(brow.mesh);

    eyeControls.push({ side, cx, lidGeo, lidMesh, lidSegX, lidSegY, lash, brow });
  }

  // Dynamic crisp redrawn Mouth canvas (256x128 -> curved patch hugging chin/face)
  const mouthCanvas = makeCanvas(256, 128);
  const mouthCtx = mouthCanvas.getContext("2d");
  const mouthTex = toTex(mouthCanvas);
  const mouthMat = new THREE.MeshBasicMaterial({
    map: mouthTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const mouthGeo = makeFacePatch(0, 1.326, 0.068, 0.036, 0.0036, 10, 6);
  const mouthMesh = new THREE.Mesh(mouthGeo, mouthMat);
  headGroup.add(mouthMesh);

  let lastBlink = -1;
  let lastSmile = -1;

  const updateFace = ({ blink = 0, smile = 0 } = {}) => {
    const b = THREE.MathUtils.clamp(blink, 0, 1);
    const s = THREE.MathUtils.clamp(smile, 0, 1);
    const sChanged = Math.abs(s - lastSmile) > 0.004;
    const bChanged = Math.abs(b - lastBlink) > 0.002;

    // Redraw mouth canvas whenever smile changes meaningfully
    if (sChanged) {
      drawMouth(mouthCtx, mouthCanvas.width, mouthCanvas.height, s);
      mouthTex.needsUpdate = true;
      lastSmile = s;
    }

    // Brighten cheek blush sweetly when smiling
    blushMat.opacity = 0.38 + 0.44 * s;

    if (bChanged || sChanged) {
      const yTopBase = eyeCenterY + eyeH * 0.48;
      const yBotBase = eyeCenterY - eyeH * 0.46;
      const happyArc = s * 0.0075;

      for (const ec of eyeControls) {
        const { side, cx, lidGeo, lidMesh, lidSegX, lidSegY, lash, brow } = ec;
        const innerX = cx - side * (eyeW * 0.48);
        const outerX = cx + side * (eyeW * 0.54);
        const midX = cx;

        // Eyelid shutter covers from top down to closing line
        lidMesh.visible = b > 0.015;
        if (b > 0.015) {
          const arr = lidGeo.getAttribute("position").array;
          let k = 0;
          const coverTop = yTopBase + 0.009;
          const coverEdge = THREE.MathUtils.lerp(yTopBase + 0.004, yBotBase - 0.006, Math.pow(b, 0.85));
          for (let j = 0; j <= lidSegY; j++) {
            const vf = j / lidSegY;
            for (let i = 0; i <= lidSegX; i++) {
              const uf = i / lidSegX;
              const px = cx + (uf - 0.5) * (eyeW * 1.18);
              // Gentle curve along eyelid bottom edge matching the eyelash arc!
              const arch = Math.sin(uf * Math.PI);
              const edgeY = coverEdge + arch * THREE.MathUtils.lerp(0.008, happyArc * 1.5 - 0.005, b);
              const py = THREE.MathUtils.lerp(edgeY, coverTop, vf);
              const sp = sampleFrontFace(px, py, 0.0056);
              arr[k++] = sp.x;
              arr[k++] = sp.y;
              arr[k++] = sp.z;
            }
          }
          lidGeo.getAttribute("position").needsUpdate = true;
          lidGeo.computeVertexNormals();
        }

        // Upper eyelash curves: iconic thick rectangular-arched upper lash open -> clean curved blink arc closed!
        const lashYClosed = THREE.MathUtils.lerp(eyeCenterY - 0.006, eyeCenterY - 0.001, s);
        const lashOpen = [
          [innerX, eyeCenterY + eyeH * 0.25],
          [cx - side * (eyeW * 0.24), eyeCenterY + eyeH * 0.44],
          [midX, eyeCenterY + eyeH * 0.45],
          [cx + side * (eyeW * 0.28), eyeCenterY + eyeH * 0.42],
          [outerX, eyeCenterY + eyeH * 0.24],
        ];
        // When blinking & smiling -> joyful gentle upward arc; neutral blink -> sweet peaceful flat-down arc
        const closedMidOffset = THREE.MathUtils.lerp(-0.009, 0.007, s);
        const lashClosed = [
          [innerX, lashYClosed + 0.002],
          [cx - side * (eyeW * 0.20), lashYClosed + closedMidOffset * 0.85],
          [midX, lashYClosed + closedMidOffset],
          [cx + side * (eyeW * 0.26), lashYClosed + closedMidOffset * 0.72],
          [outerX + side * 0.004, lashYClosed + THREE.MathUtils.lerp(0.004, -0.002, s)],
        ];
        const lashPts = lashOpen.map((p, idx) => [
          THREE.MathUtils.lerp(p[0], lashClosed[idx][0], b),
          THREE.MathUtils.lerp(p[1], lashClosed[idx][1], b),
        ]);
        lash.update(
          lashPts,
          t => {
            const taper = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);
            const thick = THREE.MathUtils.lerp(0.0044, 0.0036, b);
            return Math.max(0.0009, thick * (0.35 + 0.75 * Math.pow(taper, 0.55)));
          },
          0.0072
        );

        // Soft warm-brown eyebrow arcs (gently lift on smile)
        const browLift = s * 0.007 - b * 0.003;
        const browPts = [
          [innerX + side * 0.002, eyeCenterY + 0.044 + browLift],
          [cx, eyeCenterY + 0.050 + browLift + s * 0.002],
          [outerX - side * 0.002, eyeCenterY + 0.042 + browLift],
        ];
        brow.update(
          browPts,
          t => 0.0018 * (0.5 + 0.6 * Math.sin(t * Math.PI)),
          0.0068
        );
      }
      lastBlink = b;
    }
  };
  updateFace({ blink: 0, smile: 0 });

  // -------------------------------------------------------------------------
  // 10. Signature Chestnut-Brown Bob Hair + Asymmetric Puff + Clip + Giant Ahoge!
  // -------------------------------------------------------------------------
  const hairGroup = new THREE.Group();
  hairGroup.name = "HairGroup";
  headGroup.add(hairGroup);

  const addStrand = (pts, opts = {}, outThick = 0.0022) => {
    const g = buildHairStrand(pts, opts);
    const m = new THREE.Mesh(g, hairMat);
    // Avoid harsh vertical shadow stripes across the forehead and eyes
    m.customDepthMaterial = _outlineDepthMat;
    hairGroup.add(m);
    if (outThick > 0) addOutlineMesh(hairGroup, g, PAL.hairOutline, outThick);
    return m;
  };

  // Full sculpted base hair skullcap (pulls cleanly behind front face so skin & eyes show!)
  const capGeo = buildLoft([
    { y: 1.245, rx: 0.118, rz: 0.105, cz: -0.032 },
    { y: 1.320, rx: 0.128, rz: 0.118, cz: -0.026 },
    { y: 1.395, rx: 0.132, rz: 0.124, cz: -0.018 },
    { y: 1.460, rx: 0.130, rz: 0.124, cz: -0.012 },
    { y: 1.515, rx: 0.112, rz: 0.108, cz: -0.006 },
    { y: 1.548, rx: 0.072, rz: 0.070, cz: -0.003 },
    { y: 1.564, rx: 0.018, rz: 0.018, cz:  0.000 },
  ], 36, {
    capTop: true,
    uOffset: Math.PI,
    deform: (theta, rIdx, px, py, pz) => {
      // Open front generously so face, cheeks, forehead and chin are completely clear!
      const c = Math.cos(theta);
      if (c > 0.0 && py < 1.505) {
        const frontAmt = THREE.MathUtils.smoothstep(c, 0.0, 0.48);
        const lowAmt = THREE.MathUtils.smoothstep(1.505 - py, 0.0, 0.085);
        // Tuck cleanly behind z=0.010 inside the skull so zero brown hair pokes through face
        const targetZ = 0.005 - 0.035 * frontAmt;
        pz = THREE.MathUtils.lerp(pz, Math.min(pz, targetZ), frontAmt * lowAmt);
        // Narrow slightly at front lower jaw so cap never sticks out past cheeks
        if (py < 1.38) {
          px *= (1.0 - 0.22 * frontAmt * THREE.MathUtils.smoothstep(1.38 - py, 0.0, 0.10));
        }
      }
      // Subtle wider fluff on viewer's left (character's RIGHT -x) matching reference.png
      if (px < -0.02 && py > 1.33 && py < 1.50) {
        const rightFluff = THREE.MathUtils.smoothstep(-px, 0.02, 0.12) * Math.exp(-Math.pow((py - 1.43) / 0.07, 2));
        px -= 0.016 * rightFluff;
      }
      return [px, py, pz];
    },
  });
  const capMesh = new THREE.Mesh(capGeo, hairCrownMat);
  hairGroup.add(capMesh);
  addOutlineMesh(hairGroup, capGeo, PAL.hairOutline, 0.0026);

  // Crown base hair swirl knot where both giant ahoge antennae sprout!
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), hairCrownMat);
  knot.scale.set(1.2, 0.65, 1.1);
  knot.position.set(0.0, 1.560, 0.012);
  hairGroup.add(knot);

  // Feathery layered FRONT BANGS across forehead (gently parted/angled, eyes stay wide & clear!)
  const bangSpecs = [
    // [xStart, xMid, xTip, yTip, zMid, zTip, width, thickness]
    [-0.088, -0.094, -0.092, 1.392, 0.095, 0.096, 0.036, 0.018],
    [-0.068, -0.066, -0.056, 1.406, 0.110, 0.106, 0.034, 0.016],
    [-0.046, -0.038, -0.024, 1.392, 0.118, 0.112, 0.032, 0.016],
    [-0.024, -0.014,  0.002, 1.376, 0.122, 0.116, 0.034, 0.017], // center wispy tip dipping between eyes
    [ 0.002,  0.014,  0.030, 1.392, 0.120, 0.114, 0.034, 0.016],
    [ 0.026,  0.036,  0.052, 1.404, 0.116, 0.108, 0.034, 0.016],
    [ 0.050,  0.062,  0.078, 1.398, 0.108, 0.100, 0.034, 0.016],
    [ 0.076,  0.090,  0.098, 1.384, 0.094, 0.088, 0.036, 0.018],
  ];
  for (const [xs, xm, xt, yt, zm, zt, w, th] of bangSpecs) {
    addStrand([
      [xs * 0.48, 1.548, 0.048],
      [xm,        1.482, zm],
      [xt,        yt,    zt],
    ], { width: w, thickness: th, taperStart: 0.72, taperEnd: 0.04, archPower: 0.78 }, 0.0019);
  }

  // Subtle side wispy overlay bangs framing forehead corners
  addStrand([
    [-0.065, 1.525, 0.065],
    [-0.105, 1.455, 0.086],
    [-0.112, 1.365, 0.074],
  ], { width: 0.034, thickness: 0.017, taperStart: 0.7, taperEnd: 0.03 }, 0.0018);
  addStrand([
    [0.068, 1.522, 0.062],
    [0.106, 1.452, 0.082],
    [0.110, 1.362, 0.070],
  ], { width: 0.034, thickness: 0.017, taperStart: 0.7, taperEnd: 0.03 }, 0.0018);

  // Signature ASYMMETRIC fluffy outward-swept tufts on her RIGHT side (-x, viewer's left!)
  addStrand([
    [-0.048, 1.525, 0.020],
    [-0.146, 1.470, 0.036],
    [-0.174, 1.396, 0.032],
    [-0.160, 1.344, 0.020],
  ], { width: 0.068, thickness: 0.028, taperStart: 0.85, taperEnd: 0.06, archPower: 0.85 }, 0.0021);
  addStrand([
    [-0.052, 1.508, -0.012],
    [-0.156, 1.452,  0.004],
    [-0.174, 1.370,  0.004],
  ], { width: 0.058, thickness: 0.026, taperStart: 0.85, taperEnd: 0.05 }, 0.0020);
  addStrand([
    [-0.062, 1.490, 0.052],
    [-0.138, 1.430, 0.066],
    [-0.144, 1.352, 0.058],
  ], { width: 0.044, thickness: 0.020, taperStart: 0.80, taperEnd: 0.04 }, 0.0019);

  // Cheek-framing bob side locks (left & right curving slightly inward below cheeks)
  for (const s of [-1, 1]) {
    addStrand([
      [s * 0.088, 1.485, 0.032],
      [s * 0.124, 1.385, 0.054],
      [s * 0.114, 1.300, 0.046],
      [s * 0.086, 1.258, 0.036],
    ], { width: 0.044, thickness: 0.021, taperStart: 0.78, taperEnd: 0.05 }, 0.0021);

    // Outer slight flip lower side tuft (classic Nagisa bob silhouette!)
    addStrand([
      [s * 0.098, 1.445, -0.020],
      [s * 0.132, 1.340, -0.022],
      [s * 0.136, 1.252, -0.028],
      [s * 0.146, 1.224, -0.030],
    ], { width: 0.048, thickness: 0.022, taperStart: 0.80, taperEnd: 0.06 }, 0.0021);
  }

  // Full sculpted layered BACK bob hair fanning cleanly down to neck/upper sailor collar (y ≈ 1.22..1.24)
  const numBack = 12;
  for (let i = 0; i < numBack; i++) {
    const f = (i / (numBack - 1)) * 2 - 1; // -1 .. +1
    const ang = f * 1.25; // spans rear arc cleanly side to side
    const rxMid = 0.136;
    const rxTip = 0.138 + Math.abs(f) * 0.012;
    const yTip = 1.218 + Math.abs(f) * 0.012 + (i % 2) * 0.008;
    addStrand([
      [Math.sin(ang) * 0.068, 1.505, -Math.cos(ang) * 0.072],
      [Math.sin(ang) * rxMid, 1.375, -Math.cos(ang) * 0.130],
      [Math.sin(ang) * rxTip, yTip,  -Math.cos(ang) * 0.128],
    ], {
      width: 0.060,
      thickness: 0.026,
      taperStart: 0.85,
      taperEnd: 0.14,
      archPower: 1.20,
    }, 0.0020);
  }

  // Cute sculpted reddish-pink hair ribbon tie peeking behind her LEFT side (+x, viewer's right!)
  const clipGroup = new THREE.Group();
  clipGroup.position.set(0.126, 1.326, 0.016);
  clipGroup.rotation.z = -0.30;
  clipGroup.rotation.y = 0.25;
  const clipKnot = new THREE.Mesh(new THREE.SphereGeometry(0.010, 10, 8), hairClipMat);
  clipKnot.scale.set(0.85, 0.95, 1.1);
  clipGroup.add(clipKnot);
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0045, 8, 14), hairClipMat);
    loop.position.set(0.006, s * 0.011, 0.002);
    loop.rotation.y = Math.PI * 0.4;
    loop.scale.set(1.2, 0.9, 0.8);
    clipGroup.add(loop);
  }
  const tail1 = new THREE.Mesh(new THREE.ConeGeometry(0.0065, 0.032, 8), hairClipMat);
  tail1.position.set(0.012, -0.020, 0.006);
  tail1.rotation.z = 0.50;
  tail1.rotation.x = 0.12;
  clipGroup.add(tail1);
  const tail2 = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.026, 8), hairClipMat);
  tail2.position.set(0.014, -0.016, -0.005);
  tail2.rotation.z = 0.68;
  tail2.rotation.x = -0.15;
  clipGroup.add(tail2);
  hairGroup.add(clipGroup);

  // TWO ICONIC GIANT ARCHED AHOGE ANTENNAE (unmistakable Nagisa Furukawa silhouette!)
  // Right-side (viewer's left, -x): BIG taller wide sweeping arch dropping down near outer right eye!
  addStrand([
    [ 0.000, 1.558, 0.012],
    [-0.028, 1.644, 0.026],
    [-0.068, 1.710, 0.042],
    [-0.108, 1.702, 0.056],
    [-0.130, 1.630, 0.072],
    [-0.126, 1.512, 0.096],
    [-0.104, 1.392, 0.114],
  ], {
    width: 0.0155,
    thickness: 0.0095,
    taperStart: 0.88,
    taperEnd: 0.10,
    curveSegs: 36,
    ringSegs: 8,
    archPower: 0.92,
    flattenOutward: false,
    upHint: new THREE.Vector3(0, 0, 1),
  }, 0.0019);

  // Left-side (viewer's right, +x): slightly narrower sweeping arch curving down to left brow/bangs!
  addStrand([
    [0.000, 1.558, 0.012],
    [0.020, 1.634, 0.024],
    [0.048, 1.688, 0.038],
    [0.076, 1.678, 0.052],
    [0.088, 1.610, 0.070],
    [0.078, 1.512, 0.096],
    [0.058, 1.430, 0.112],
  ], {
    width: 0.0145,
    thickness: 0.009,
    taperStart: 0.88,
    taperEnd: 0.10,
    curveSegs: 34,
    ringSegs: 8,
    archPower: 0.92,
    flattenOutward: false,
    upHint: new THREE.Vector3(0, 0, 1),
  }, 0.0018);

  // -------------------------------------------------------------------------
  // 11. Expose required userData.face({ blink, smile }) callback
  // -------------------------------------------------------------------------
  root.userData.face = updateFace;

  return root;
}
