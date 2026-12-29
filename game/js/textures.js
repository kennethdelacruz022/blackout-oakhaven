// BLACKOUT: OAKHAVEN — Photorealistic PBR Texture & Normal/Roughness Map Factory
// Generates 512x512 Albedo + Sobel Tangent-Space Normal Maps + Roughness Maps + Flashlight Cookie + Organic Foliage Alpha Cards

import * as THREE from './vendor/three.module.min.js';

function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Fast tileable 2D value noise (FBM) for photorealistic organic grime, mud, plaster, stone & skin
function makeNoiseGrid(gridSize, rand) {
  const g = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  return (x, y) => {
    const gx = ((x % gridSize) + gridSize) % gridSize;
    const gy = ((y % gridSize) + gridSize) % gridSize;
    const x0 = Math.floor(gx), y0 = Math.floor(gy);
    const x1 = (x0 + 1) % gridSize, y1 = (y0 + 1) % gridSize;
    const fx = gx - x0, fy = gy - y0;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = g[y0 * gridSize + x0];
    const b = g[y0 * gridSize + x1];
    const c = g[y1 * gridSize + x0];
    const d = g[y1 * gridSize + x1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
}

// Converts any grayscale height canvas into a crisp Tangent-Space Normal Map using fast inlined Sobel operator
function heightToNormalCanvas(heightCanvas, strength = 2.6) {
  const w = heightCanvas.width, h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const outC = makeCanvas(w, h);
  const outCtx = outC.getContext('2d');
  const dstImg = outCtx.createImageData(w, h);
  const dst = dstImg.data;
  const inv255 = strength / 255;

  for (let y = 0; y < h; y++) {
    const ym = ((y === 0 ? h - 1 : y - 1) * w);
    const y0 = y * w;
    const yp = ((y === h - 1 ? 0 : y + 1) * w);
    for (let x = 0; x < w; x++) {
      const xm = x === 0 ? w - 1 : x - 1;
      const xp = x === w - 1 ? 0 : x + 1;
      const tl = src[(ym + xm) << 2], t = src[(ym + x) << 2], tr = src[(ym + xp) << 2];
      const l = src[(y0 + xm) << 2], r = src[(y0 + xp) << 2];
      const bl = src[(yp + xm) << 2], b = src[(yp + x) << 2], br = src[(yp + xp) << 2];

      const dx = (tr + (r << 1) + br - (tl + (l << 1) + bl)) * inv255;
      const dy = (bl + (b << 1) + br - (tl + (t << 1) + tr)) * inv255;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1.0);

      const idx = (y0 + x) << 2;
      dst[idx] = ((-dx * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      dst[idx + 1] = ((-dy * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      dst[idx + 2] = ((invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(dstImg, 0, 0);
  return outC;
}

let _maxAniso = 2;
function wrapTex(canvas, rx = 1, ry = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = _maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function makePbrSet(colorC, heightC, roughC, rx, ry, normalStrength = 2.6) {
  const normalC = heightToNormalCanvas(heightC, normalStrength);
  return {
    map: wrapTex(colorC, rx, ry, true),
    normalMap: wrapTex(normalC, rx, ry, false),
    roughnessMap: roughC ? wrapTex(roughC, rx, ry, false) : null
  };
}

export function createTextureLibrary(renderer) {
  _maxAniso = Math.min(2, renderer?.capabilities?.getMaxAnisotropy?.() || 2);
  const rand = seededRand(884217);
  const S = 256;
  const fbmLow = makeNoiseGrid(16, rand);
  const fbmMid = makeNoiseGrid(32, rand);
  const fbmHi = makeNoiseGrid(64, rand);

  const fbm = (x, y, scale = 1) => {
    const u = x / S * scale, v = y / S * scale;
    return fbmLow(u * 16, v * 16) * 0.55 + fbmMid(u * 32, v * 32) * 0.3 + fbmHi(u * 64, v * 64) * 0.15;
  };

  // =========================================================================
  // 1. REALISTIC WET MUDDY VILLAGE EARTH & DEAD GRASS (Albedo + Normal + Wet Puddle Roughness!)
  // =========================================================================
  const gCol = makeCanvas(S), gH = makeCanvas(S), gR = makeCanvas(S);
  {
    const cCtx = gCol.getContext('2d'), hCtx = gH.getContext('2d'), rCtx = gR.getContext('2d');
    const cImg = cCtx.createImageData(S, S), hImg = hCtx.createImageData(S, S), rImg = rCtx.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const n = fbm(x, y, 1.0);
        const micro = fbmHi(x * 0.45, y * 0.45);
        const puddle = n < 0.36; // low dips fill with dark reflective rainwater!
        const i = (y * S + x) * 4;
        const grass = n > 0.56 ? (n - 0.56) * 2.1 : 0;
        const grain = (micro - 0.5) * 18;
        cImg.data[i]     = Math.max(0, Math.min(255, (puddle ? 16 : 36 - grass * 10) + grain));
        cImg.data[i + 1] = Math.max(0, Math.min(255, (puddle ? 18 : 34 + grass * 18) + grain));
        cImg.data[i + 2] = Math.max(0, Math.min(255, (puddle ? 20 : 25 - grass * 6) + grain));
        cImg.data[i + 3] = 255;

        const hv = puddle ? 42 : Math.round((n * 0.72 + micro * 0.28) * 255);
        hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv; hImg.data[i + 3] = 255;

        // Matte dark earth (zero unnatural floor glare/shining in blackout!)
        const rv = puddle ? 185 : Math.round(215 + micro * 38);
        rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rv; rImg.data[i + 3] = 255;
      }
    }
    cCtx.putImageData(cImg, 0, 0); hCtx.putImageData(hImg, 0, 0); rCtx.putImageData(rImg, 0, 0);
  }

  // =========================================================================
  // 2. WEATHERED CRACKED DARK ASPHALT ROAD WITH TIRE TRACKS & FADED LANE PAINT
  // =========================================================================
  const rdCol = makeCanvas(S), rdH = makeCanvas(S), rdR = makeCanvas(S);
  {
    const cCtx = rdCol.getContext('2d'), hCtx = rdH.getContext('2d'), rCtx = rdR.getContext('2d');
    const cImg = cCtx.createImageData(S, S), hImg = hCtx.createImageData(S, S), rImg = rCtx.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S;
        const rutL = Math.exp(-Math.pow((u - 0.27) / 0.095, 2));
        const rutR = Math.exp(-Math.pow((u - 0.73) / 0.095, 2));
        const rut = Math.max(rutL, rutR);
        const edgeGrime = Math.pow(Math.max(0, Math.abs(u - 0.5) - 0.36) / 0.14, 1.8);
        const n = fbm(x, y, 1.5);
        const pebble = fbmHi(x * 0.9, y * 0.9);
        const dampPatch = (rut > 0.36 && n < 0.54) || n < 0.33;
        const i = (y * S + x) * 4;

        let rC = dampPatch ? 20 : 34 + (pebble - 0.5) * 24 - rut * 10 - edgeGrime * 8;
        let gC = dampPatch ? 21 : 35 + (pebble - 0.5) * 22 - rut * 10 - edgeGrime * 6;
        let bC = dampPatch ? 23 : 37 + (pebble - 0.5) * 22 - rut * 9 - edgeGrime * 10;

        // Faded worn yellow dashed double-centerline paint (authentic quarantine town street!)
        const isCenterStripe = (Math.abs(u - 0.482) < 0.011 || Math.abs(u - 0.518) < 0.011) && ((y % 128) < 76);
        if (isCenterStripe && n > 0.38 && !dampPatch) {
          const wear = Math.min(1, (n - 0.35) * 2.2) * 0.52;
          rC = rC * (1 - wear) + 148 * wear;
          gC = gC * (1 - wear) + 114 * wear;
          bC = bC * (1 - wear) + 42 * wear;
        }

        cImg.data[i]     = Math.max(0, Math.min(255, rC));
        cImg.data[i + 1] = Math.max(0, Math.min(255, gC));
        cImg.data[i + 2] = Math.max(0, Math.min(255, bC));
        cImg.data[i + 3] = 255;

        const hv = dampPatch ? 72 : Math.max(0, Math.min(255, Math.round((0.56 - rut * 0.25 + pebble * 0.34 + n * 0.16) * 255)));
        hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv; hImg.data[i + 3] = 255;

        // Realistic matte weathered asphalt (eliminates white/blue floor shining!)
        const rv = dampPatch ? 182 : Math.round(205 + pebble * 46);
        rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rv; rImg.data[i + 3] = 255;
      }
    }
    cCtx.putImageData(cImg, 0, 0); hCtx.putImageData(hImg, 0, 0); rCtx.putImageData(rImg, 0, 0);

    // Jagged dark tar cracks across the asphalt (matte roughness so cracks don't shine!)
    for (let cr = 0; cr < 14; cr++) {
      let cx = rand() * S, cy = rand() * S;
      cCtx.strokeStyle = 'rgba(6,7,9,0.78)'; cCtx.lineWidth = 1.4 + rand() * 1.4;
      hCtx.strokeStyle = '#101010'; hCtx.lineWidth = 2.4;
      rCtx.strokeStyle = '#d8d8d8'; rCtx.lineWidth = 2.2;
      cCtx.beginPath(); hCtx.beginPath(); rCtx.beginPath();
      cCtx.moveTo(cx, cy); hCtx.moveTo(cx, cy); rCtx.moveTo(cx, cy);
      for (let s = 0; s < 10; s++) {
        cx += (rand() - 0.5) * 44;
        cy += 12 + rand() * 28;
        cCtx.lineTo(cx, cy); hCtx.lineTo(cx, cy); rCtx.lineTo(cx, cy);
      }
      cCtx.stroke(); hCtx.stroke(); rCtx.stroke();
    }
  }

  // =========================================================================
  // 3. WEATHERED ROTTING WOOD CLAPBOARD SIDING (Detailed Wood Grain + Nails + Damp Rot)
  // =========================================================================
  const wCol = makeCanvas(S), wH = makeCanvas(S), wR = makeCanvas(S);
  {
    const c = wCol.getContext('2d'), h = wH.getContext('2d'), r = wR.getContext('2d');
    c.fillStyle = '#2c241d'; c.fillRect(0, 0, S, S);
    h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);
    r.fillStyle = '#d4d4d4'; r.fillRect(0, 0, S, S);

    const planks = 10;
    const ph = S / planks;
    for (let p = 0; p < planks; p++) {
      const y = p * ph;
      const base = 42 + Math.floor(rand() * 22);
      const gradC = c.createLinearGradient(0, y, 0, y + ph);
      gradC.addColorStop(0, `rgb(${base + 14},${base + 6},${base - 2})`);
      gradC.addColorStop(0.85, `rgb(${base},${base - 5},${base - 11})`);
      gradC.addColorStop(1, '#0e0a07');
      c.fillStyle = gradC;
      c.fillRect(0, y, S, ph);

      // Sloped clapboard height profile for crisp flashlight rim shading!
      const gradH = h.createLinearGradient(0, y, 0, y + ph);
      gradH.addColorStop(0, '#626262');
      gradH.addColorStop(0.88, '#e8e8e8');
      gradH.addColorStop(0.92, '#181818');
      gradH.addColorStop(1, '#101010');
      h.fillStyle = gradH;
      h.fillRect(0, y, S, ph);

      // Fine horizontal wood grain streaks & knots
      for (let g = 0; g < 28; g++) {
        const gy = y + 3 + rand() * (ph - 7);
        const alpha = 0.08 + rand() * 0.22;
        c.strokeStyle = rand() > 0.35 ? `rgba(12,8,5,${alpha})` : `rgba(84,68,52,${alpha * 0.8})`;
        c.lineWidth = 1 + rand() * 1.4;
        c.beginPath();
        c.moveTo(0, gy);
        for (let sx = 0; sx <= S; sx += 32) {
          c.lineTo(sx, gy + Math.sin(sx * 0.03 + g) * 1.8);
        }
        c.stroke();

        h.strokeStyle = `rgba(30,30,30,${alpha * 0.7})`;
        h.beginPath(); h.moveTo(0, gy); h.lineTo(S, gy); h.stroke();
      }

      // Vertical plank joint & rusty nail heads
      const jointX = Math.floor(((p * 173) % (S - 80)) + 40);
      c.fillStyle = '#110d0a'; c.fillRect(jointX, y, 2, ph);
      h.fillStyle = '#141414'; h.fillRect(jointX, y, 3, ph);
      for (const nx of [jointX - 10, jointX + 10]) {
        c.fillStyle = '#47281a';
        c.beginPath(); c.arc(nx, y + ph * 0.32, 2.2, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(nx, y + ph * 0.72, 2.2, 0, Math.PI * 2); c.fill();
      }
    }

    // Damp mildew & rainwater drip streaks
    for (let i = 0; i < 45; i++) {
      const dx = rand() * S, dy = rand() * S, dw = 10 + rand() * 28, dh = 40 + rand() * 140;
      const g = c.createLinearGradient(dx, dy, dx, dy + dh);
      g.addColorStop(0, 'rgba(12,18,10,0.42)');
      g.addColorStop(1, 'rgba(12,18,10,0)');
      c.fillStyle = g;
      c.fillRect(dx, dy, dw, dh);
      // Damp streaks are slightly glossier!
      r.fillStyle = 'rgba(70,70,70,0.45)';
      r.fillRect(dx, dy, dw, dh * 0.7);
    }
  }

  // =========================================================================
  // 4. CRACKED PEELING HORROR PLASTER & DAMP WALLPAPER (Interiors)
  // =========================================================================
  const pCol = makeCanvas(S), pH = makeCanvas(S), pR = makeCanvas(S);
  {
    const c = pCol.getContext('2d'), h = pH.getContext('2d'), r = pR.getContext('2d');
    c.fillStyle = '#464138'; c.fillRect(0, 0, S, S);
    h.fillStyle = '#909090'; h.fillRect(0, 0, S, S);
    r.fillStyle = '#dfdfdf'; r.fillRect(0, 0, S, S);

    // Subtle faded vintage vertical wallpaper stripes
    for (let x = 0; x < S; x += 24) {
      c.fillStyle = 'rgba(25,22,18,0.16)';
      c.fillRect(x, 0, 8, S);
    }
    // Exposed patches of raw rough plaster where wallpaper peeled off
    for (let i = 0; i < 18; i++) {
      const px = rand() * S, py = rand() * S, rad = 18 + rand() * 52;
      c.fillStyle = 'rgba(84,78,68,0.52)';
      c.beginPath(); c.arc(px, py, rad, 0, Math.PI * 2); c.fill();
      h.fillStyle = '#5a5a5a';
      h.beginPath(); h.arc(px, py, rad, 0, Math.PI * 2); h.fill();
    }
    // Dark damp rot rising from floorboards and dripping from ceiling
    const grad = c.createLinearGradient(0, 0, 0, S);
    grad.addColorStop(0, 'rgba(10,12,8,0.68)');
    grad.addColorStop(0.22, 'rgba(14,16,12,0.12)');
    grad.addColorStop(0.76, 'rgba(18,14,10,0.14)');
    grad.addColorStop(1, 'rgba(8,10,6,0.78)');
    c.fillStyle = grad; c.fillRect(0, 0, S, S);

    // Deep branching wall cracks
    for (let k = 0; k < 14; k++) {
      let cx = rand() * S, cy = rand() * S;
      c.strokeStyle = 'rgba(12,10,8,0.78)'; c.lineWidth = 1.6;
      h.strokeStyle = '#101010'; h.lineWidth = 3.0;
      c.beginPath(); h.beginPath();
      c.moveTo(cx, cy); h.moveTo(cx, cy);
      for (let st = 0; st < 8; st++) {
        cx += (rand() - 0.5) * 38;
        cy += rand() * 30;
        c.lineTo(cx, cy); h.lineTo(cx, cy);
      }
      c.stroke(); h.stroke();
    }
  }

  // =========================================================================
  // 5. WORN OAK FLOORBOARDS (Deep Seams + Wood Grain + Dusty Specular Sheen)
  // =========================================================================
  const fCol = makeCanvas(S), fH = makeCanvas(S), fR = makeCanvas(S);
  {
    const c = fCol.getContext('2d'), h = fH.getContext('2d'), r = fR.getContext('2d');
    c.fillStyle = '#1e150e'; c.fillRect(0, 0, S, S);
    h.fillStyle = '#181818'; h.fillRect(0, 0, S, S);
    r.fillStyle = '#b8b8b8'; r.fillRect(0, 0, S, S);

    const cols = 12;
    const bw = S / cols;
    for (let i = 0; i < cols; i++) {
      const x = i * bw;
      const v = 34 + Math.floor(rand() * 24);
      c.fillStyle = `rgb(${v + 16},${v + 5},${v - 4})`;
      c.fillRect(x + 2, 0, bw - 3, S);
      h.fillStyle = '#c8c8c8';
      h.fillRect(x + 2, 0, bw - 3, S);
      r.fillStyle = `rgb(${135 + Math.floor(rand() * 55)},${135 + Math.floor(rand() * 55)},${135 + Math.floor(rand() * 55)})`;
      r.fillRect(x + 2, 0, bw - 3, S);

      for (let g = 0; g < 16; g++) {
        const gx = x + 3 + rand() * (bw - 6);
        c.strokeStyle = `rgba(14,8,4,${0.12 + rand() * 0.22})`;
        c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx + (rand() - 0.5) * 4, S); c.stroke();
      }
      // Cross-board seam
      const sy = Math.floor(rand() * S);
      c.fillStyle = '#0c0805'; c.fillRect(x, sy, bw, 3);
      h.fillStyle = '#101010'; h.fillRect(x, sy, bw, 4);
    }
  }

  // =========================================================================
  // 6. RUSTED CORRUGATED GALVANIZED IRON (Roofs & Substation)
  // =========================================================================
  const rfCol = makeCanvas(S), rfH = makeCanvas(S), rfR = makeCanvas(S);
  {
    const c = rfCol.getContext('2d'), h = rfH.getContext('2d'), r = rfR.getContext('2d');
    for (let x = 0; x < S; x++) {
      const wave = Math.sin((x / S) * Math.PI * 2 * 22) * 0.5 + 0.5;
      const m = Math.round(36 + wave * 34);
      c.fillStyle = `rgb(${m},${m + 3},${m + 6})`; c.fillRect(x, 0, 1, S);
      const hv = Math.round(40 + wave * 200);
      h.fillStyle = `rgb(${hv},${hv},${hv})`; h.fillRect(x, 0, 1, S);
      const rv = Math.round(75 + (1 - wave) * 60);
      r.fillStyle = `rgb(${rv},${rv},${rv})`; r.fillRect(x, 0, 1, S);
    }
    // Heavy orange-brown oxidation rust blooms (matte roughness)
    for (let i = 0; i < 120; i++) {
      const rx = rand() * S, ry = rand() * S, rad = 6 + rand() * 34;
      c.fillStyle = `rgba(${96 + Math.floor(rand() * 44)},${38 + Math.floor(rand() * 20)},16,${0.18 + rand() * 0.42})`;
      c.beginPath(); c.arc(rx, ry, rad, 0, Math.PI * 2); c.fill();
      r.fillStyle = 'rgba(235,235,235,0.65)';
      r.beginPath(); r.arc(rx, ry, rad, 0, Math.PI * 2); r.fill();
    }
  }

  // =========================================================================
  // 7. ANCIENT WEATHERED STONE MASONRY (Chapel, Clinic, Well & Foundations)
  // =========================================================================
  const stCol = makeCanvas(S), stH = makeCanvas(S), stR = makeCanvas(S);
  {
    const c = stCol.getContext('2d'), h = stH.getContext('2d'), r = stR.getContext('2d');
    c.fillStyle = '#1b1d1c'; c.fillRect(0, 0, S, S);
    h.fillStyle = '#1e1e1e'; h.fillRect(0, 0, S, S);
    r.fillStyle = '#e6e6e6'; r.fillRect(0, 0, S, S);

    const rows = 10, rh = S / rows;
    for (let row = 0; row < rows; row++) {
      let x = -((row % 2) * 34);
      while (x < S) {
        const bw = 48 + Math.floor(rand() * 44);
        const shade = 48 + Math.floor(rand() * 36);
        const moss = rand() < 0.25 ? 10 : 0;
        c.fillStyle = `rgb(${shade},${shade + moss + 2},${shade + 1})`;
        c.fillRect(x + 3, row * rh + 3, bw - 6, rh - 6);
        h.fillStyle = `rgb(${155 + Math.floor(rand() * 75)},${155 + Math.floor(rand() * 75)},${155 + Math.floor(rand() * 75)})`;
        h.fillRect(x + 3, row * rh + 3, bw - 6, rh - 6);
        r.fillStyle = `rgb(${165 + Math.floor(rand() * 60)},${165 + Math.floor(rand() * 60)},${165 + Math.floor(rand() * 60)})`;
        r.fillRect(x + 3, row * rh + 3, bw - 6, rh - 6);
        x += bw;
      }
    }
  }

  // =========================================================================
  // 8. DEEP FURROWED TREE BARK
  // =========================================================================
  const bkCol = makeCanvas(256), bkH = makeCanvas(256);
  {
    const c = bkCol.getContext('2d'), h = bkH.getContext('2d');
    c.fillStyle = '#201914'; c.fillRect(0, 0, 256, 256);
    h.fillStyle = '#555555'; h.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 240; i++) {
      const x = rand() * 256, y = rand() * 256, w = 2 + rand() * 6, len = 24 + rand() * 75;
      const hi = rand() > 0.45;
      c.fillStyle = hi ? 'rgba(54,43,34,0.55)' : 'rgba(10,7,5,0.75)';
      c.fillRect(x, y, w, len);
      h.fillStyle = hi ? '#c8c8c8' : '#181818';
      h.fillRect(x, y, w, len);
    }
  }

  // =========================================================================
  // 9. BRUSHED ANODIZED GUNMETAL & KNURLED WEAPON PBR TEXTURE
  // =========================================================================
  const gmCol = makeCanvas(256), gmH = makeCanvas(256), gmR = makeCanvas(256);
  {
    const c = gmCol.getContext('2d'), h = gmH.getContext('2d'), r = gmR.getContext('2d');
    c.fillStyle = '#262b30'; c.fillRect(0, 0, 256, 256);
    h.fillStyle = '#808080'; h.fillRect(0, 0, 256, 256);
    r.fillStyle = '#6e6e6e'; r.fillRect(0, 0, 256, 256);
    // Fine horizontal brushed machining lines + edge wear scratches
    for (let y = 0; y < 256; y++) {
      const v = 34 + Math.floor(rand() * 18);
      c.fillStyle = `rgb(${v},${v + 3},${v + 7})`; c.fillRect(0, y, 256, 1);
      const hv = 115 + Math.floor(rand() * 32);
      h.fillStyle = `rgb(${hv},${hv},${hv})`; h.fillRect(0, y, 256, 1);
    }
    for (let s = 0; s < 35; s++) {
      const x1 = rand() * 256, y1 = rand() * 256;
      c.strokeStyle = 'rgba(155,168,180,0.32)';
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 + (rand() - 0.5) * 45, y1 + (rand() - 0.5) * 14); c.stroke();
      r.strokeStyle = '#262626';
      r.beginPath(); r.moveTo(x1, y1); r.lineTo(x1 + 22, y1 + 4); r.stroke();
    }
  }

  // =========================================================================
  // 10. CREEPY ORGANIC HORROR FLESH / DECAYED SKIN (for Stalkers, Crawlers & Warden!)
  // =========================================================================
  const skCol = makeCanvas(256), skH = makeCanvas(256), skR = makeCanvas(256);
  {
    const c = skCol.getContext('2d'), h = skH.getContext('2d'), r = skR.getContext('2d');
    c.fillStyle = '#2e2928'; c.fillRect(0, 0, 256, 256);
    h.fillStyle = '#808080'; h.fillRect(0, 0, 256, 256);
    r.fillStyle = '#929292'; r.fillRect(0, 0, 256, 256);
    // Pale sickly bruised blotches + dark veins + wet glistening lesions
    for (let i = 0; i < 65; i++) {
      const x = rand() * 256, y = rand() * 256, rad = 8 + rand() * 28;
      c.fillStyle = rand() > 0.4 ? 'rgba(64,56,54,0.35)' : 'rgba(26,14,16,0.45)';
      c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2); c.fill();
      h.fillStyle = rand() > 0.5 ? 'rgba(180,180,180,0.35)' : 'rgba(55,55,55,0.35)';
      h.beginPath(); h.arc(x, y, rad * 0.8, 0, Math.PI * 2); h.fill();
    }
    // Dark pulsing veins
    for (let v = 0; v < 24; v++) {
      let vx = rand() * 256, vy = rand() * 256;
      c.strokeStyle = 'rgba(42,12,14,0.68)'; c.lineWidth = 1.6;
      h.strokeStyle = '#d4d4d4'; h.lineWidth = 2.2;
      r.strokeStyle = '#383838'; r.lineWidth = 2.5;
      c.beginPath(); h.beginPath(); r.beginPath();
      c.moveTo(vx, vy); h.moveTo(vx, vy); r.moveTo(vx, vy);
      for (let st = 0; st < 7; st++) {
        vx += (rand() - 0.5) * 32; vy += (rand() - 0.5) * 32;
        c.lineTo(vx, vy); h.lineTo(vx, vy); r.lineTo(vx, vy);
      }
      c.stroke(); h.stroke(); r.stroke();
    }
  }

  // =========================================================================
  // 11. REALISTIC TACTICAL FABRIC / CAMO UNIFORM (for Remote Players!)
  // =========================================================================
  const fbCol = makeCanvas(256), fbH = makeCanvas(256);
  {
    const c = fbCol.getContext('2d'), h = fbH.getContext('2d');
    c.fillStyle = '#252b29'; c.fillRect(0, 0, 256, 256);
    h.fillStyle = '#808080'; h.fillRect(0, 0, 256, 256);
    // Fine ripstop weave grid
    for (let i = 0; i < 256; i += 4) {
      c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(i, 0, 1, 256); c.fillRect(0, i, 256, 1);
      h.fillStyle = '#a0a0a0'; h.fillRect(i, 0, 1, 256); h.fillRect(0, i, 256, 1);
    }
    // Subtle dark urban/forest grime mottling
    for (let i = 0; i < 50; i++) {
      c.fillStyle = rand() > 0.5 ? 'rgba(18,22,20,0.45)' : 'rgba(48,54,48,0.28)';
      c.beginPath(); c.arc(rand() * 256, rand() * 256, 10 + rand() * 26, 0, Math.PI * 2); c.fill();
    }
  }

  // =========================================================================
  // 12. ORGANIC PINE / DEAD BRANCH FOLIAGE ALPHA CARD (Eliminates Poly Cone Trees!)
  // =========================================================================
  const folC = makeCanvas(256);
  {
    const ctx = folC.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    // Central woody branch stem
    ctx.strokeStyle = '#201812';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(128, 250); ctx.lineTo(128, 22); ctx.stroke();
    // Radiating organic pine needles & twigs
    for (let b = 0; b < 36; b++) {
      const t = b / 36;
      const y = 30 + t * 205;
      const side = b % 2 === 0 ? 1 : -1;
      const len = (24 + Math.sin(t * Math.PI) * 88) * (0.75 + rand() * 0.45);
      const ex = 128 + side * len;
      const ey = y - 16 + rand() * 24;
      ctx.strokeStyle = '#1b1510';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(128, y); ctx.lineTo(ex, ey); ctx.stroke();

      // Pine needle clusters along each twig
      for (let n = 0; n < 18; n++) {
        const u = n / 18;
        const nx = 128 + (ex - 128) * u;
        const ny = y + (ey - y) * u;
        const shade = 18 + Math.floor(rand() * 22);
        ctx.strokeStyle = `rgb(${shade},${shade + 12},${shade + 2})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(nx, ny);
        ctx.lineTo(nx + (rand() - 0.5) * 26, ny - 6 + (rand() - 0.5) * 22);
        ctx.stroke();
      }
    }
  }
  const foliageCard = new THREE.CanvasTexture(folC);
  foliageCard.colorSpace = THREE.SRGBColorSpace;
  foliageCard.needsUpdate = true;

  // =========================================================================
  // 13. REALISTIC TACTICAL LED FLASHLIGHT COOKIE (SpotLight.map!)
  // =========================================================================
  const cookieC = makeCanvas(256);
  {
    const ctx = cookieC.getContext('2d');
    ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, 256, 256);
    const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 124);
    g.addColorStop(0.0, 'rgba(255,252,244,1.0)');
    g.addColorStop(0.24, 'rgba(255,246,230,0.92)');
    g.addColorStop(0.46, 'rgba(225,232,242,0.48)');
    g.addColorStop(0.68, 'rgba(205,218,234,0.28)'); // classic tactical reflector spill ring!
    g.addColorStop(0.76, 'rgba(180,198,220,0.34)');
    g.addColorStop(0.92, 'rgba(90,104,120,0.08)');
    g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    // Subtle realistic dust smudges on lens glass
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.09)';
      ctx.beginPath();
      ctx.arc(45 + rand() * 166, 45 + rand() * 166, 6 + rand() * 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const flashlightCookie = new THREE.CanvasTexture(cookieC);
  flashlightCookie.colorSpace = THREE.SRGBColorSpace;
  flashlightCookie.needsUpdate = true;

  // =========================================================================
  // 14. WINDOWS (Dirty Glass + Cracks + Mullions), QUARANTINE SIGN & GLOW SPRITE
  // =========================================================================
  function makeWindowCanvas(glowColor) {
    const c = makeCanvas(256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = glowColor || '#070a0f';
    ctx.fillRect(0, 0, 256, 256);
    if (glowColor) {
      const rad = ctx.createRadialGradient(128, 128, 16, 128, 128, 145);
      rad.addColorStop(0, glowColor);
      rad.addColorStop(0.7, glowColor);
      rad.addColorStop(1, '#120c08');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, 256, 256);
    }
    // Dirt & condensation streaks on glass
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.arc(rand() * 256, rand() * 256, 8 + rand() * 24, 0, Math.PI * 2); ctx.fill();
    }
    // Cracked glass lines
    ctx.strokeStyle = 'rgba(200,220,235,0.28)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(40, 25); ctx.lineTo(95, 112); ctx.lineTo(70, 190); ctx.stroke();
    // Wooden frame & mullions
    ctx.fillStyle = '#18130e';
    ctx.fillRect(0, 0, 256, 14); ctx.fillRect(0, 242, 256, 14);
    ctx.fillRect(0, 0, 14, 256); ctx.fillRect(242, 0, 14, 256);
    ctx.fillRect(122, 0, 12, 256); ctx.fillRect(0, 122, 256, 12);
    return c;
  }

  const signC = makeCanvas(256);
  {
    const sg = signC.getContext('2d');
    sg.fillStyle = '#2d251c'; sg.fillRect(0, 0, 256, 256);
    sg.strokeStyle = '#140f0a'; sg.lineWidth = 12; sg.strokeRect(6, 6, 244, 244);
    sg.fillStyle = '#a82219'; sg.font = 'bold 34px Georgia, serif'; sg.textAlign = 'center';
    sg.fillText('OAKHAVEN', 128, 76);
    sg.fillStyle = '#c4b49a'; sg.font = 'bold 22px monospace';
    sg.fillText('BLACKOUT ZONE', 128, 126);
    sg.fillStyle = '#a82219'; sg.font = 'bold 19px monospace';
    sg.fillText('DO NOT TURN OFF', 128, 176);
    sg.fillText('YOUR LIGHT', 128, 204);
  }

  const glowC = makeCanvas(128);
  {
    const gl = glowC.getContext('2d');
    const gg = gl.createRadialGradient(64, 64, 2, 64, 64, 64);
    gg.addColorStop(0, 'rgba(255,252,240,1)');
    gg.addColorStop(0.24, 'rgba(235,244,255,0.62)');
    gg.addColorStop(0.6, 'rgba(170,195,220,0.14)');
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    gl.fillStyle = gg; gl.fillRect(0, 0, 128, 128);
  }

  // =========================================================================
  // 15. PROCEDURAL STORMY NIGHT SKY ENVIRONMENT MAP (PMREM for Real PBR Specular Reflections!)
  // =========================================================================
  let envMap = null;
  if (renderer) {
    const envC = makeCanvas(512, 256);
    const ectx = envC.getContext('2d');
    const skyGrad = ectx.createLinearGradient(0, 0, 0, 256);
    skyGrad.addColorStop(0.0, '#010204');
    skyGrad.addColorStop(0.35, '#030508');
    skyGrad.addColorStop(0.50, '#05080d');
    skyGrad.addColorStop(0.54, '#020203');
    skyGrad.addColorStop(1.0, '#000000');
    ectx.fillStyle = skyGrad;
    ectx.fillRect(0, 0, 512, 256);
    // Faint pitch-black storm clouds (keeps map blackout while giving gun steel subtle dark sheen!)
    for (let i = 0; i < 24; i++) {
      const cx = rand() * 512, cy = 18 + rand() * 88;
      const rg = ectx.createRadialGradient(cx, cy, 4, cx, cy, 40 + rand() * 44);
      rg.addColorStop(0, 'rgba(38,50,68,0.14)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ectx.fillStyle = rg;
      ectx.fillRect(cx - 88, cy - 88, 176, 176);
    }
    const mg = ectx.createRadialGradient(145, 58, 2, 145, 58, 28);
    mg.addColorStop(0, 'rgba(135,158,190,0.42)');
    mg.addColorStop(0.4, 'rgba(60,78,104,0.14)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ectx.fillStyle = mg;
    ectx.fillRect(110, 25, 70, 70);

    const eqTex = new THREE.CanvasTexture(envC);
    eqTex.mapping = THREE.EquirectangularReflectionMapping;
    eqTex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    envMap = pmrem.fromEquirectangular(eqTex).texture;
    pmrem.dispose();
    eqTex.dispose();
  }

  // =========================================================================
  // 16. REALISTIC TACTICAL COMBAT UNIFORM (512px Cloth Folds, Seams, Mud & Matte Roughness)
  // =========================================================================
  const uCol = makeCanvas(S), uH = makeCanvas(S), uR = makeCanvas(S);
  {
    const c = uCol.getContext('2d'), h = uH.getContext('2d'), r = uR.getContext('2d');
    c.fillStyle = '#242925'; c.fillRect(0, 0, S, S);
    h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);
    r.fillStyle = '#ebe8e8'; r.fillRect(0, 0, S, S);

    // Subtle dark multi-camo / distressed olive-charcoal mottling
    for (let i = 0; i < 110; i++) {
      const x = rand() * S, y = rand() * S, rx = 14 + rand() * 44, ry = 8 + rand() * 28;
      const t = rand();
      c.fillStyle = t < 0.45 ? 'rgba(20,24,21,0.52)' : t < 0.8 ? 'rgba(46,52,42,0.34)' : 'rgba(54,44,34,0.28)';
      c.beginPath(); c.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2); c.fill();
    }
    // Fine ripstop weave micro-grid
    c.fillStyle = 'rgba(0,0,0,0.14)';
    h.fillStyle = 'rgba(160,160,160,0.25)';
    for (let i = 0; i < S; i += 4) {
      c.fillRect(i, 0, 1, S); c.fillRect(0, i, S, 1);
      h.fillRect(i, 0, 1, S); h.fillRect(0, i, S, 1);
    }
    // Realistic fabric tension wrinkles & diagonal cloth folds (gives non-poly realism!)
    for (let f = 0; f < 34; f++) {
      const fx = rand() * S, fy = rand() * S, len = 45 + rand() * 120, ang = (rand() - 0.5) * 0.85;
      const ex = fx + Math.cos(ang) * len, ey = fy + Math.sin(ang) * len;
      c.strokeStyle = 'rgba(8,10,8,0.45)'; c.lineWidth = 4 + rand() * 5;
      c.beginPath(); c.moveTo(fx, fy); c.lineTo(ex, ey); c.stroke();
      h.strokeStyle = '#303030'; h.lineWidth = 6 + rand() * 5;
      h.beginPath(); h.moveTo(fx, fy); h.lineTo(ex, ey); h.stroke();
      h.strokeStyle = '#d4d4d4'; h.lineWidth = 3;
      h.beginPath(); h.moveTo(fx, fy - 4); h.lineTo(ex, ey - 4); h.stroke();
    }
    // Double-stitched vertical jacket/trouser seam lines
    for (const sx of [S * 0.25, S * 0.75]) {
      c.strokeStyle = 'rgba(14,16,14,0.75)'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(sx, 0); c.lineTo(sx, S); c.stroke();
      h.strokeStyle = '#1a1a1a'; h.lineWidth = 4;
      h.beginPath(); h.moveTo(sx, 0); h.lineTo(sx, S); h.stroke();
    }
    // Wet mud & dark grime near lower cuffs/hem
    const mudGrad = c.createLinearGradient(0, S * 0.65, 0, S);
    mudGrad.addColorStop(0, 'rgba(30,22,16,0)');
    mudGrad.addColorStop(1, 'rgba(26,18,12,0.72)');
    c.fillStyle = mudGrad; c.fillRect(0, S * 0.65, S, S * 0.35);
  }

  // =========================================================================
  // 17. BALLISTIC MOLLE PLATE CARRIER VEST (512px Cordura Webbing & Stitching)
  // =========================================================================
  const vCol = makeCanvas(S), vH = makeCanvas(S), vR = makeCanvas(S);
  {
    const c = vCol.getContext('2d'), h = vH.getContext('2d'), r = vR.getContext('2d');
    c.fillStyle = '#1b1f1e'; c.fillRect(0, 0, S, S);
    h.fillStyle = '#606060'; h.fillRect(0, 0, S, S);
    r.fillStyle = '#e2e2e2'; r.fillRect(0, 0, S, S);

    // Coarse 1000D Cordura nylon weave
    for (let y = 0; y < S; y += 3) {
      c.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.16)';
      c.fillRect(0, y, S, 1);
    }
    // Horizontal MOLLE webbing straps + vertical bar-tack stitches
    for (let y = 26; y < S - 20; y += 46) {
      c.fillStyle = '#252b28'; c.fillRect(0, y, S, 24);
      c.fillStyle = '#0d100f'; c.fillRect(0, y + 24, S, 4);
      h.fillStyle = '#dadada'; h.fillRect(0, y, S, 24);
      h.fillStyle = '#141414'; h.fillRect(0, y + 24, S, 5);
      for (let x = 22; x < S; x += 48) {
        c.fillStyle = '#121514'; c.fillRect(x, y, 4, 24);
        h.fillStyle = '#242424'; h.fillRect(x, y, 4, 24);
      }
    }
    // Grime & dusty wear
    for (let i = 0; i < 40; i++) {
      c.fillStyle = 'rgba(42,36,28,0.22)';
      c.beginPath(); c.arc(rand() * S, rand() * S, 10 + rand() * 34, 0, Math.PI * 2); c.fill();
    }
  }

  // =========================================================================
  // 18. REALISTIC OPERATOR BALACLAVA & HUMAN EYES FACE TEXTURE (256px)
  // =========================================================================
  const tfCol = makeCanvas(256), tfH = makeCanvas(256);
  {
    const c = tfCol.getContext('2d'), h = tfH.getContext('2d');
    // Dark tactical knit balaclava base
    c.fillStyle = '#16191b'; c.fillRect(0, 0, 256, 256);
    h.fillStyle = '#808080'; h.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 3) {
      c.fillStyle = 'rgba(255,255,255,0.03)'; c.fillRect(0, y, 256, 1);
      h.fillStyle = y % 6 === 0 ? '#989898' : '#686868'; h.fillRect(0, y, 256, 1);
    }
    // Centered balaclava eye slit opening (front face at u=0.5 -> x=128)
    const skinG = c.createRadialGradient(128, 118, 6, 128, 118, 52);
    skinG.addColorStop(0, '#9e7c66');
    skinG.addColorStop(0.65, '#7a5c4a');
    skinG.addColorStop(1, '#36271f');
    c.fillStyle = skinG;
    c.beginPath(); c.ellipse(128, 118, 46, 20, 0, 0, Math.PI * 2); c.fill();
    // Stitched balaclava opening rim
    c.strokeStyle = '#0d0f10'; c.lineWidth = 5;
    c.beginPath(); c.ellipse(128, 118, 46, 20, 0, 0, Math.PI * 2); c.stroke();
    h.strokeStyle = '#dcdcdc'; h.lineWidth = 6;
    h.beginPath(); h.ellipse(128, 118, 48, 22, 0, 0, Math.PI * 2); h.stroke();

    // Realistic brow shadows, eyes, sclera & irises
    for (const ex of [110, 146]) {
      c.fillStyle = 'rgba(28,18,14,0.65)';
      c.beginPath(); c.ellipse(ex, 114, 13, 6, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#c4bab0';
      c.beginPath(); c.ellipse(ex, 118, 8.5, 4.2, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2c3a40';
      c.beginPath(); c.arc(ex, 118, 3.6, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#0a0b0c';
      c.beginPath(); c.arc(ex, 118, 1.8, 0, Math.PI * 2); c.fill();
    }
    // Nose bridge contour & fabric breathing vent folds over mouth
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.fillRect(125, 118, 6, 16);
    for (let my = 152; my <= 176; my += 6) {
      c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(108, my); c.lineTo(148, my); c.stroke();
    }
  }

  // =========================================================================
  // 19. HORRIFYING DECAYED ZOMBIE FACE (256px Sunken Sockets, Blood & Exposed Teeth!)
  // =========================================================================
  const zfCol = makeCanvas(256), zfH = makeCanvas(256);
  {
    const c = zfCol.getContext('2d'), h = zfH.getContext('2d');
    c.fillStyle = '#625a54'; c.fillRect(0, 0, 256, 256);
    h.fillStyle = '#888888'; h.fillRect(0, 0, 256, 256);
    // Rotting mottled corpse skin & bruised patches
    for (let i = 0; i < 95; i++) {
      const x = rand() * 256, y = rand() * 256, rad = 6 + rand() * 24;
      c.fillStyle = rand() > 0.45 ? 'rgba(42,35,34,0.38)' : 'rgba(98,88,78,0.28)';
      c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2); c.fill();
      h.fillStyle = rand() > 0.5 ? 'rgba(180,180,180,0.28)' : 'rgba(45,45,45,0.3)';
      h.beginPath(); h.arc(x, y, rad, 0, Math.PI * 2); h.fill();
    }
    // Deep sunken black orbital eye sockets (at u=0.5 -> x=128)
    for (const ex of [108, 148]) {
      const sg = c.createRadialGradient(ex, 114, 4, ex, 114, 18);
      sg.addColorStop(0, '#070303');
      sg.addColorStop(0.65, '#1e0f10');
      sg.addColorStop(1, 'rgba(50,35,34,0)');
      c.fillStyle = sg;
      c.beginPath(); c.arc(ex, 114, 18, 0, Math.PI * 2); c.fill();
      h.fillStyle = '#141414';
      h.beginPath(); h.arc(ex, 114, 14, 0, Math.PI * 2); h.fill();
    }
    // Hollow rotting nose cavity
    c.fillStyle = '#120808';
    c.beginPath(); c.moveTo(128, 122); c.lineTo(121, 140); c.lineTo(135, 140); c.closePath(); c.fill();
    h.fillStyle = '#101010';
    c.beginPath(); h.fillRect(122, 126, 12, 14);
    // Torn bloody gaping mouth with jagged yellowed teeth!
    c.fillStyle = '#380505';
    c.beginPath(); c.ellipse(128, 168, 28, 19, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#120202';
    c.beginPath(); c.ellipse(128, 168, 22, 13, 0, 0, Math.PI * 2); c.fill();
    h.fillStyle = '#0e0e0e';
    h.beginPath(); h.ellipse(128, 168, 24, 15, 0, 0, Math.PI * 2); h.fill();
    // Upper & lower jagged rotting teeth
    c.fillStyle = '#b8aa88';
    for (let tx = 109; tx <= 145; tx += 6) {
      c.fillRect(tx, 156, 4, 6 + (tx % 3));
      c.fillRect(tx + 1, 174, 4, 6);
    }
    // Dried blood dripping down chin & cheeks
    for (let b = 0; b < 14; b++) {
      const bx = 98 + rand() * 60;
      c.fillStyle = 'rgba(84,7,7,0.72)';
      c.fillRect(bx, 170 + rand() * 14, 2 + rand() * 5, 16 + rand() * 44);
    }
  }

  // =========================================================================
  // 20. TATTERED BLOODY ZOMBIE TORSO & EXPOSED RIBS PBR TEXTURE (512px)
  // =========================================================================
  const ztCol = makeCanvas(S), ztH = makeCanvas(S), ztR = makeCanvas(S);
  {
    const c = ztCol.getContext('2d'), h = ztH.getContext('2d'), r = ztR.getContext('2d');
    c.fillStyle = '#332e2a'; c.fillRect(0, 0, S, S);
    h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);
    r.fillStyle = '#f0eded'; r.fillRect(0, 0, S, S);

    // Dirty weathered civilian jacket/shirt fabric mottling & ash grime
    for (let i = 0; i < 140; i++) {
      const x = rand() * S, y = rand() * S, rx = 10 + rand() * 38, ry = 8 + rand() * 28;
      c.fillStyle = rand() > 0.5 ? 'rgba(20,17,15,0.52)' : 'rgba(66,58,50,0.34)';
      c.beginPath(); c.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2); c.fill();
    }
    // Coarse cloth weave & heavy vertical/diagonal wrinkles
    for (let i = 0; i < S; i += 4) {
      c.fillStyle = 'rgba(0,0,0,0.14)';
      c.fillRect(i, 0, 1, S); c.fillRect(0, i, S, 1);
    }
    for (let f = 0; f < 46; f++) {
      const fx = rand() * S, fy = rand() * S, len = 45 + rand() * 140, ang = (rand() - 0.5) * 1.1;
      const ex = fx + Math.cos(ang) * len, ey = fy + Math.sin(ang) * len;
      c.strokeStyle = 'rgba(10,8,7,0.58)'; c.lineWidth = 4 + rand() * 5;
      c.beginPath(); c.moveTo(fx, fy); c.lineTo(ex, ey); c.stroke();
      h.strokeStyle = '#282828'; h.lineWidth = 6 + rand() * 5;
      h.beginPath(); h.moveTo(fx, fy); h.lineTo(ex, ey); h.stroke();
      h.strokeStyle = '#d8d8d8'; h.lineWidth = 3;
      h.beginPath(); h.moveTo(fx, fy - 4); h.lineTo(ex, ey - 4); h.stroke();
    }

    // Torn open front jacket collar & chest gash centered at u=0.5 (x=256), upper-mid chest (y=120..300)
    // Dark coagulated blood soaking into fabric around the chest tear
    const soakG = c.createRadialGradient(256, 200, 18, 256, 215, 118);
    soakG.addColorStop(0.0, 'rgba(54,8,8,0.95)');
    soakG.addColorStop(0.55, 'rgba(42,9,9,0.72)');
    soakG.addColorStop(1.0, 'rgba(30,10,10,0.0)');
    c.fillStyle = soakG;
    c.beginPath(); c.ellipse(256, 215, 115, 128, 0, 0, Math.PI * 2); c.fill();

    // Jagged ripped fabric opening exposing decayed chest flesh & darkened ribs
    c.fillStyle = '#240505';
    c.beginPath();
    c.moveTo(222, 115); c.lineTo(290, 118); c.lineTo(304, 178); c.lineTo(286, 255);
    c.lineTo(256, 286); c.lineTo(224, 248); c.lineTo(208, 176); c.closePath();
    c.fill();
    h.fillStyle = '#181818';
    h.beginPath();
    h.moveTo(222, 115); h.lineTo(290, 118); h.lineTo(304, 178); h.lineTo(286, 255);
    h.lineTo(256, 286); h.lineTo(224, 248); h.lineTo(208, 176); h.closePath();
    h.fill();
    // Slightly damp roughness only inside the wound cavity (still dark, NOT shiny plastic!)
    r.fillStyle = '#9a9a9a';
    r.beginPath(); r.ellipse(256, 195, 42, 68, 0, 0, Math.PI * 2); r.fill();

    // Exposed weathered ribs & dark sinew inside the chest rip
    for (let ry = 144; ry <= 238; ry += 22) {
      c.strokeStyle = '#7e7060'; c.lineWidth = 6;
      c.beginPath(); c.moveTo(222, ry); c.quadraticCurveTo(256, ry + 10, 290, ry); c.stroke();
      c.strokeStyle = '#4a0909'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(226, ry + 6); c.quadraticCurveTo(256, ry + 14, 286, ry + 6); c.stroke();
      h.strokeStyle = '#e8e8e8'; h.lineWidth = 6;
      h.beginPath(); h.moveTo(222, ry); h.quadraticCurveTo(256, ry + 10, 290, ry); h.stroke();
    }
    // Dried blood drips down shirt front
    for (let d = 0; d < 24; d++) {
      const dx = 185 + rand() * 142;
      c.fillStyle = 'rgba(48,6,6,0.78)';
      c.fillRect(dx, 220 + rand() * 80, 3 + rand() * 7, 35 + rand() * 130);
    }
    // Torn ragged shirt hem & collar stitching
    c.strokeStyle = '#120f0d'; c.lineWidth = 4;
    c.strokeRect(2, 6, S - 4, 22);
  }

  // =========================================================================
  // 21. REALISTIC PARKERIZED GUN STEEL, STIPPLED POLYMER & LAMINATE WOOD (512px!)
  // =========================================================================
  const gsCol = makeCanvas(S), gsH = makeCanvas(S), gsR = makeCanvas(S);
  {
    const c = gsCol.getContext('2d'), h = gsH.getContext('2d'), r = gsR.getContext('2d');
    c.fillStyle = '#24292f'; c.fillRect(0, 0, S, S);
    h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);
    r.fillStyle = '#787878'; r.fillRect(0, 0, S, S);
    // Fine horizontal CNC brushed machining striations
    for (let y = 0; y < S; y += 2) {
      const v = rand();
      c.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)';
      c.fillRect(0, y, S, 1);
      h.fillStyle = v > 0.5 ? '#8e8e8e' : '#707070';
      h.fillRect(0, y, S, 1);
      r.fillStyle = v > 0.6 ? '#606060' : '#8c8c8c';
      r.fillRect(0, y, S, 1);
    }
    // Subtle gun-oil sheen patches & weathered combat scratches
    for (let i = 0; i < 65; i++) {
      const x = rand() * S, y = rand() * S, rad = 12 + rand() * 44;
      c.fillStyle = rand() > 0.5 ? 'rgba(65,76,88,0.12)' : 'rgba(12,14,16,0.22)';
      c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2); c.fill();
      r.fillStyle = rand() > 0.5 ? 'rgba(65,65,65,0.35)' : 'rgba(155,155,155,0.25)';
      r.beginPath(); r.arc(x, y, rad, 0, Math.PI * 2); r.fill();
    }
    for (let s = 0; s < 52; s++) {
      const sx = rand() * S, sy = rand() * S, len = 10 + rand() * 55, ang = (rand() - 0.5) * 0.5;
      c.strokeStyle = 'rgba(175,188,202,0.26)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len); c.stroke();
      h.strokeStyle = '#383838'; h.lineWidth = 1.4;
      h.beginPath(); h.moveTo(sx, sy); h.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len); h.stroke();
      r.strokeStyle = '#383838'; r.lineWidth = 1.4;
      r.beginPath(); r.moveTo(sx, sy); r.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len); r.stroke();
    }
  }

  const gpCol = makeCanvas(S), gpH = makeCanvas(S), gpR = makeCanvas(S);
  {
    const c = gpCol.getContext('2d'), h = gpH.getContext('2d'), r = gpR.getContext('2d');
    c.fillStyle = '#181a1d'; c.fillRect(0, 0, S, S);
    h.fillStyle = '#707070'; h.fillRect(0, 0, S, S);
    r.fillStyle = '#d4d4d4'; r.fillRect(0, 0, S, S);
    // Sharp tactical diamond stippling / grip checkering micro-pattern
    for (let y = 0; y < S; y += 8) {
      for (let x = 0; x < S; x += 8) {
        const ox = (y % 16 === 0) ? 0 : 4;
        c.fillStyle = 'rgba(255,255,255,0.045)';
        c.fillRect((x + ox) % S, y, 3, 3);
        c.fillStyle = 'rgba(0,0,0,0.38)';
        c.fillRect((x + ox + 3) % S, y + 3, 3, 3);
        h.fillStyle = '#c8c8c8';
        h.fillRect((x + ox) % S, y, 4, 4);
        h.fillStyle = '#2a2a2a';
        h.fillRect((x + ox + 4) % S, y + 4, 4, 4);
      }
    }
    // Palm wear polish & dust grime
    for (let i = 0; i < 40; i++) {
      c.fillStyle = rand() > 0.5 ? 'rgba(38,42,46,0.22)' : 'rgba(8,10,12,0.32)';
      c.beginPath(); c.arc(rand() * S, rand() * S, 12 + rand() * 34, 0, Math.PI * 2); c.fill();
    }
  }

  const gwCol = makeCanvas(S), gwH = makeCanvas(S), gwR = makeCanvas(S);
  {
    const c = gwCol.getContext('2d'), h = gwH.getContext('2d'), r = gwR.getContext('2d');
    c.fillStyle = '#4e2c1a'; c.fillRect(0, 0, S, S);
    h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);
    r.fillStyle = '#929292'; r.fillRect(0, 0, S, S);
    // Rich dark oiled walnut / Russian laminate wood grain
    for (let y = 0; y < S; y += 3) {
      const wave = Math.sin(y * 0.045) * 18 + Math.cos(y * 0.12) * 8;
      const shade = Math.floor(38 + Math.sin(y * 0.16 + wave * 0.08) * 18);
      c.fillStyle = `rgb(${shade + 38},${Math.floor(shade * 0.62 + 16)},${Math.floor(shade * 0.35 + 8)})`;
      c.fillRect(0, y, S, 3);
      h.fillStyle = `rgb(${115 + (shade % 28)},${115 + (shade % 28)},${115 + (shade % 28)})`;
      h.fillRect(0, y, S, 2);
    }
    for (let i = 0; i < 45; i++) {
      const x = rand() * S, y = rand() * S;
      c.strokeStyle = 'rgba(20,10,5,0.42)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + 30 + rand() * 70, y + (rand() - 0.5) * 10); c.stroke();
    }
  }

  // =========================================================================
  // 22. WEATHERED POURED QUARANTINE CONCRETE (Formwork Seams, Rust Streaks & Moss!)
  // =========================================================================
  const ccCol = makeCanvas(S), ccH = makeCanvas(S), ccR = makeCanvas(S);
  {
    const c = ccCol.getContext('2d'), h = ccH.getContext('2d'), r = ccR.getContext('2d');
    const cImg = c.createImageData(S, S), hImg = h.createImageData(S, S), rImg = r.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const n = fbm(x, y, 1.3);
        const grit = fbmHi(x * 0.9, y * 0.9);
        const dampBase = Math.max(0, (y / S - 0.62) / 0.38);
        const i = (y * S + x) * 4;
        const base = 74 + (n - 0.5) * 28 + (grit - 0.5) * 22 - dampBase * 24;
        cImg.data[i]     = Math.max(0, Math.min(255, base));
        cImg.data[i + 1] = Math.max(0, Math.min(255, base + dampBase * 5));
        cImg.data[i + 2] = Math.max(0, Math.min(255, base - 3));
        cImg.data[i + 3] = 255;
        const hv = Math.max(0, Math.min(255, Math.round((0.5 + (grit - 0.5) * 0.42 + (n - 0.5) * 0.28) * 255)));
        hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv; hImg.data[i + 3] = 255;
        const rv = Math.round(185 + grit * 60 - dampBase * 45);
        rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rv; rImg.data[i + 3] = 255;
      }
    }
    c.putImageData(cImg, 0, 0); h.putImageData(hImg, 0, 0); r.putImageData(rImg, 0, 0);
    // Horizontal formwork seams + tie-rod holes + rust water runoff streaks
    for (const sy of [128, 256, 384]) {
      c.fillStyle = 'rgba(14,16,18,0.58)'; c.fillRect(0, sy, S, 3);
      h.fillStyle = '#202020'; h.fillRect(0, sy, S, 4);
    }
    for (let tx = 64; tx < S; tx += 128) {
      for (const ty of [64, 192, 320, 448]) {
        c.fillStyle = 'rgba(18,16,14,0.8)'; c.beginPath(); c.arc(tx, ty, 5, 0, Math.PI * 2); c.fill();
        h.fillStyle = '#141414'; h.beginPath(); h.arc(tx, ty, 6, 0, Math.PI * 2); h.fill();
        const rg = c.createLinearGradient(tx, ty, tx, ty + 68);
        rg.addColorStop(0, 'rgba(66,34,18,0.48)'); rg.addColorStop(1, 'rgba(66,34,18,0)');
        c.fillStyle = rg; c.fillRect(tx - 4, ty, 8, 68);
      }
    }
  }

  // =========================================================================
  // 23. GALVANIZED QUARANTINE CHAIN-LINK FENCE ALPHA TEXTURE
  // =========================================================================
  const clC = makeCanvas(256);
  {
    const ctx = clC.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = '#7c858e';
    ctx.lineWidth = 2.6;
    const step = 24;
    for (let i = -256; i < 512; i += step) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 256, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i + 256, 0); ctx.lineTo(i, 256); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(20,24,28,0.55)';
    ctx.lineWidth = 1.2;
    for (let i = -256; i < 512; i += step) {
      ctx.beginPath(); ctx.moveTo(i + 1.5, 0); ctx.lineTo(i + 257.5, 256); ctx.stroke();
    }
  }
  const chainlinkTex = wrapTex(clC, 4, 2, true);

  return {
    ground: makePbrSet(gCol, gH, gR, 28, 28, 3.0),
    road: makePbrSet(rdCol, rdH, rdR, 1.8, 26, 3.4),
    woodExt: makePbrSet(wCol, wH, wR, 2, 1.4, 3.2),
    plaster: makePbrSet(pCol, pH, pR, 2, 1.2, 2.8),
    floor: makePbrSet(fCol, fH, fR, 2.5, 2.5, 2.6),
    roof: makePbrSet(rfCol, rfH, rfR, 3, 2, 3.5),
    stone: makePbrSet(stCol, stH, stR, 2.5, 1.5, 3.4),
    concrete: makePbrSet(ccCol, ccH, ccR, 2, 1.2, 3.2),
    chainlink: chainlinkTex,
    bark: makePbrSet(bkCol, bkH, null, 1, 3, 3.4),
    gunmetal: makePbrSet(gmCol, gmH, gmR, 2, 2, 1.8),
    gunSteel: makePbrSet(gsCol, gsH, gsR, 1.6, 1.6, 2.2),
    gunPolymer: makePbrSet(gpCol, gpH, gpR, 2.2, 2.2, 2.6),
    gunWood: makePbrSet(gwCol, gwH, gwR, 1.4, 1.4, 2.0),
    horrorSkin: makePbrSet(skCol, skH, skR, 2, 2, 3.0),
    fabric: makePbrSet(fbCol, fbH, null, 3, 3, 2.0),
    tacUniform: makePbrSet(uCol, uH, uR, 1.5, 1.5, 2.8),
    tacVest: makePbrSet(vCol, vH, vR, 1.2, 1.2, 3.0),
    tacFace: makePbrSet(tfCol, tfH, null, 1, 1, 2.2),
    zombieFace: makePbrSet(zfCol, zfH, null, 1, 1, 3.0),
    zombieTorso: makePbrSet(ztCol, ztH, ztR, 1, 1, 3.4),
    foliageCard,
    flashlightCookie,
    windowDark: wrapTex(makeWindowCanvas(null), 1, 1, true),
    windowWarm: wrapTex(makeWindowCanvas('#ffbd62'), 1, 1, true),
    windowClinic: wrapTex(makeWindowCanvas('#92ecc0'), 1, 1, true),
    windowRed: wrapTex(makeWindowCanvas('#d82a1e'), 1, 1, true),
    sign: wrapTex(signC, 1, 1, true),
    glow: new THREE.CanvasTexture(glowC),
    envMap
  };
}
