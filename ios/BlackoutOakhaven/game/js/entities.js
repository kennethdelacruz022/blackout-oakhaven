// BLACKOUT: OAKHAVEN — Realistic Sculpted Anatomical Human Soldiers & Detailed Zombies with Multi-Limb Ragdolls

import * as THREE from './vendor/three.module.min.js';

function createNameplateSprite(name, color = '#9ed6ff') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 56;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 56);
  ctx.fillStyle = 'rgba(5, 9, 14, 0.72)';
  ctx.fillRect(22, 10, 212, 34);
  ctx.strokeStyle = 'rgba(130, 185, 225, 0.36)';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 10, 212, 34);
  ctx.fillStyle = color;
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 12), 128, 27);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(1.25, 0.28, 1);
  return sp;
}

let _sharedBeamTex = null;
function getBeamGradientTexture() {
  if (_sharedBeamTex) return _sharedBeamTex;
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, 'rgba(255, 248, 232, 0.36)');
  grad.addColorStop(0.22, 'rgba(180, 198, 220, 0.16)');
  grad.addColorStop(0.56, 'rgba(65, 78, 94, 0.045)');
  grad.addColorStop(0.86, 'rgba(0, 0, 0, 0.0)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 128);
  _sharedBeamTex = new THREE.CanvasTexture(c);
  _sharedBeamTex.needsUpdate = true;
  return _sharedBeamTex;
}

let _sharedBeamMat = null;
function createVolumetricBeamMaterial() {
  if (!_sharedBeamMat) {
    _sharedBeamMat = new THREE.MeshBasicMaterial({
      map: getBeamGradientTexture(),
      color: 0xf4f8ff,
      transparent: true,
      opacity: 0.74,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
  }
  return _sharedBeamMat;
}

// =========================================================================
// SHARED ORGANIC ANATOMICAL GEOMETRY & MATERIAL CACHES (Zero-Alloc Spawning!)
// =========================================================================
const _geoCache = {};
const _zMatCache = new Map();

function getCachedGeo(key, factory) {
  if (!_geoCache[key]) _geoCache[key] = factory();
  return _geoCache[key];
}

function getZombieMatSet(type, textures, stats) {
  const key = type || 'stalker';
  let set = _zMatCache.get(key);
  if (set) return set;
  set = {
    skinMat: new THREE.MeshStandardMaterial({
      map: textures.horrorSkin.map, normalMap: textures.horrorSkin.normalMap,
      normalScale: new THREE.Vector2(1.9, 1.9),
      color: stats.tint, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.10
    }),
    faceMat: new THREE.MeshStandardMaterial({
      map: textures.zombieFace.map, normalMap: textures.zombieFace.normalMap,
      normalScale: new THREE.Vector2(2.3, 2.3),
      color: stats.tint, roughness: 0.90, metalness: 0.0, envMapIntensity: 0.14
    }),
    torsoClothMat: new THREE.MeshStandardMaterial({
      map: textures.zombieTorso ? textures.zombieTorso.map : textures.tacUniform.map,
      normalMap: textures.zombieTorso ? textures.zombieTorso.normalMap : textures.tacUniform.normalMap,
      roughnessMap: textures.zombieTorso ? textures.zombieTorso.roughnessMap : textures.tacUniform.roughnessMap,
      normalScale: new THREE.Vector2(1.95, 1.95),
      color: 0xb6aca4, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.10
    }),
    ragMat: new THREE.MeshStandardMaterial({
      map: textures.tacUniform.map, normalMap: textures.tacUniform.normalMap,
      roughnessMap: textures.tacUniform.roughnessMap,
      normalScale: new THREE.Vector2(1.6, 1.6),
      color: stats.shirtColor, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.10
    }),
    bloodyHandMat: new THREE.MeshStandardMaterial({
      map: textures.horrorSkin.map, normalMap: textures.horrorSkin.normalMap,
      normalScale: new THREE.Vector2(1.8, 1.8),
      color: 0x522e2b, roughness: 0.84, metalness: 0.02, envMapIntensity: 0.14
    }),
    goreMat: new THREE.MeshStandardMaterial({
      color: 0x3b0606, roughness: 0.52, metalness: 0.02, envMapIntensity: 0.22
    }),
    eyeMat: new THREE.MeshBasicMaterial({ color: stats.eyeColor }),
    hitMat: new THREE.MeshStandardMaterial({
      map: textures.horrorSkin.map,
      color: stats.tint, emissive: new THREE.Color(0x6e1010), roughness: 0.90, metalness: 0.0
    }),
    ironMat: type === 'warden' ? new THREE.MeshStandardMaterial({
      map: textures.roof.map, normalMap: textures.roof.normalMap, color: 0x261a16, roughness: 0.82, metalness: 0.72
    }) : null,
    coreMat: type === 'warden' ? new THREE.MeshBasicMaterial({ color: 0xc82812 }) : null
  };
  _zMatCache.set(key, set);
  return set;
}

// 1. Vertex-Sculpted Anatomical Human / Zombie Head (Jawline, Cheekbones, Brow, Nose, Chin!)
function getSculptedHeadGeo(isZombie = false) {
  const key = isZombie ? 'head_z' : 'head_h';
  if (_geoCache[key]) return _geoCache[key];

  const geo = new THREE.SphereGeometry(0.118, 24, 20);
  // Rotate so UV u=0.5 (center of face texture) faces -Z!
  geo.rotateY(Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    x *= 0.86;
    y *= 1.12;
    z *= 0.98;

    // Taper lower jaw & sculpt chin toward front (-Z)
    if (y < 0) {
      const t = Math.min(1, -y / 0.13);
      x *= 1.0 - t * 0.34;
      if (z < 0) z -= t * (isZombie ? 0.022 : 0.012);
      else z *= 1.0 - t * 0.32;
    }

    // Front face anatomical sculpting (z < 0)
    if (z < -0.02) {
      if (y > 0.025 && y < 0.058 && Math.abs(x) < 0.07) z -= 0.011;
      if (y > -0.005 && y < 0.032 && Math.abs(x) > 0.018 && Math.abs(x) < 0.062) {
        z += isZombie ? 0.018 : 0.009;
      }
      if (y > -0.032 && y < 0.025 && Math.abs(x) < 0.019) {
        const noseP = Math.cos((x / 0.019) * Math.PI * 0.5);
        z -= noseP * (isZombie ? 0.008 : 0.018);
      }
      if (isZombie && y < -0.01 && y > -0.075 && Math.abs(x) > 0.038) x *= 0.84;
      if (isZombie && y < -0.055) { y -= 0.018; x += 0.006; }
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  _geoCache[key] = geo;
  return geo;
}

// 2. Anatomically Contoured Torso via High-Res LatheGeometry (Shoulders, Chest, Waist, Hips!)
function getAnatomicalTorsoGeo(isZombie = false) {
  const key = isZombie ? 'torso_z' : 'torso_h';
  if (_geoCache[key]) return _geoCache[key];

  const pts = isZombie
    ? [
        new THREE.Vector2(0.01, 0.0),
        new THREE.Vector2(0.14, 0.04),
        new THREE.Vector2(0.13, 0.14),
        new THREE.Vector2(0.115, 0.24),
        new THREE.Vector2(0.155, 0.36),
        new THREE.Vector2(0.195, 0.49),
        new THREE.Vector2(0.15, 0.57),
        new THREE.Vector2(0.068, 0.62)
      ]
    : [
        new THREE.Vector2(0.01, 0.0),
        new THREE.Vector2(0.175, 0.05),
        new THREE.Vector2(0.165, 0.16),
        new THREE.Vector2(0.185, 0.30),
        new THREE.Vector2(0.228, 0.44),
        new THREE.Vector2(0.245, 0.53),
        new THREE.Vector2(0.175, 0.59),
        new THREE.Vector2(0.082, 0.63)
      ];

  const geo = new THREE.LatheGeometry(pts, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    z *= isZombie ? 0.68 : 0.64;
    if (z < 0 && y > 0.32 && y < 0.52) z -= 0.018;
    if (isZombie && z > 0 && y > 0.36) z += 0.032;
    x += Math.sin(y * 34 + x * 22) * 0.0055;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  _geoCache[key] = geo;
  return geo;
}

// 3. Tapered Organic Limb Segment (Bicep->Elbow, Forearm->Wrist, Thigh->Knee, Shin->Ankle!)
function getTaperedLimbGeo(key, rTop, rMid, rBot, len) {
  if (_geoCache[key]) return _geoCache[key];
  const pts = [
    new THREE.Vector2(0.005, -len),
    new THREE.Vector2(rBot, -len + 0.015),
    new THREE.Vector2((rBot + rMid) * 0.52, -len * 0.72),
    new THREE.Vector2(rMid, -len * 0.44),
    new THREE.Vector2(rTop, -len * 0.12),
    new THREE.Vector2(rTop * 0.85, 0.0),
    new THREE.Vector2(0.005, 0.015)
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    pos.setXYZ(i, x + Math.sin(y * 38 + x * 20) * 0.004, y, z * 1.04);
  }
  geo.computeVertexNormals();
  _geoCache[key] = geo;
  return geo;
}

// 4. Sculpted Combat Boot Geometry
function getCombatBootGeo() {
  if (_geoCache.boot) return _geoCache.boot;
  const pts = [
    new THREE.Vector2(0.005, -0.14),
    new THREE.Vector2(0.056, -0.13),
    new THREE.Vector2(0.058, -0.02),
    new THREE.Vector2(0.052, 0.09),
    new THREE.Vector2(0.044, 0.13),
    new THREE.Vector2(0.005, 0.14)
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.rotateX(Math.PI / 2);
  geo.scale(0.95, 0.72, 1.0);
  geo.computeVertexNormals();
  _geoCache.boot = geo;
  return geo;
}

// =========================================================================
// REALISTIC ANATOMICAL HUMAN OPERATOR (REMOTE PLAYERS & AI SQUADMATES)
// =========================================================================
export class RemotePlayerAvatar {
  constructor(scene, textures, id, name, isBot = false) {
    this.scene = scene;
    this.id = id;
    this.name = name || 'SURVIVOR';
    this.isBot = isBot;
    this.alive = true;
    this.hp = 100;
    this.weaponId = 'pistol';
    this.flashlightOn = true;
    this.crouching = false;

    this.pos = new THREE.Vector3(0, 0, 0);
    this.targetPos = new THREE.Vector3(0, 0, 0);
    this.yaw = 0;
    this.targetYaw = 0;
    this.pitch = 0;
    this.targetPitch = 0;
    this.walkPhase = Math.random() * 10;
    this.muzzleTimer = 0;
    this.botState = { goal: new THREE.Vector3(0, 0, 0), goalTimer: 0, fireTimer: 0 };

    this.group = new THREE.Group();
    this._buildRealisticSoldier(textures);
    this.scene.add(this.group);
  }

  _buildRealisticSoldier(textures) {
    const uniformMat = new THREE.MeshStandardMaterial({
      map: textures.tacUniform.map,
      normalMap: textures.tacUniform.normalMap,
      normalScale: new THREE.Vector2(1.55, 1.55),
      roughnessMap: textures.tacUniform.roughnessMap,
      color: this.isBot ? 0x5c685e : 0x646256,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.12
    });
    const vestMat = new THREE.MeshStandardMaterial({
      map: textures.tacVest.map,
      normalMap: textures.tacVest.normalMap,
      normalScale: new THREE.Vector2(1.75, 1.75),
      roughnessMap: textures.tacVest.roughnessMap,
      color: 0x3b423c,
      roughness: 0.94,
      metalness: 0.02,
      envMapIntensity: 0.14
    });
    const faceMat = new THREE.MeshStandardMaterial({
      map: textures.tacFace.map,
      normalMap: textures.tacFace.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.12
    });
    const helmetMat = new THREE.MeshStandardMaterial({
      map: textures.tacVest.map,
      normalMap: textures.tacVest.normalMap,
      color: 0x353c36,
      roughness: 0.86,
      metalness: 0.06,
      envMapIntensity: 0.16
    });
    const gloveBootMat = new THREE.MeshStandardMaterial({
      map: textures.fabric.map,
      normalMap: textures.fabric.normalMap,
      color: 0x1c1e20,
      roughness: 0.90,
      metalness: 0.03,
      envMapIntensity: 0.14
    });
    const gunMat = new THREE.MeshStandardMaterial({
      map: textures.gunmetal.map,
      normalMap: textures.gunmetal.normalMap,
      roughnessMap: textures.gunmetal.roughnessMap,
      color: 0x7a848e,
      roughness: 0.48,
      metalness: 0.84,
      envMapIntensity: 0.9
    });
    const nvgGlow = new THREE.MeshBasicMaterial({ color: 0x35ff88 });

    // 1. Anatomically Tapered Combat Legs
    const thighGeo = getTaperedLimbGeo('op_thigh', 0.095, 0.082, 0.068, 0.42);
    const shinGeo = getTaperedLimbGeo('op_shin', 0.068, 0.064, 0.052, 0.4);
    const bootGeo = getCombatBootGeo();

    const makeLeg = (sx) => {
      const hip = new THREE.Group();
      hip.position.set(sx * 0.12, 0.88, 0);
      const thigh = new THREE.Mesh(thighGeo, uniformMat);
      const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.125, 0.045), gloveBootMat);
      kneePad.position.set(0, -0.41, -0.055);
      const shin = new THREE.Mesh(shinGeo, uniformMat);
      shin.position.set(0, -0.4, 0.01);
      const boot = new THREE.Mesh(bootGeo, gloveBootMat);
      boot.position.set(0, -0.84, -0.045);
      hip.add(thigh, kneePad, shin, boot);
      return hip;
    };
    this.legL = makeLeg(-1);
    this.legR = makeLeg(1);

    // 2. Anatomically Sculpted Torso + Tight MOLLE Plate Carrier + Shoulder Straps + Cummerbund + Sleek Pack
    const torsoMesh = new THREE.Mesh(getAnatomicalTorsoGeo(false), uniformMat);
    torsoMesh.position.set(0, 0.84, 0);
    this.torso = torsoMesh;

    const plateF = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.32, 0.055), vestMat);
    plateF.position.set(0, 1.21, -0.118);
    const plateB = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.055), vestMat);
    plateB.position.set(0, 1.21, 0.116);
    // MOLLE cummerbund wrapping sides & padded shoulder straps bridging front/back plates
    const cumm = new THREE.Mesh(new THREE.CylinderGeometry(0.188, 0.184, 0.16, 16), vestMat);
    cumm.scale.set(1.06, 1.0, 0.72);
    cumm.position.set(0, 1.12, 0);
    this.group.add(cumm);
    for (const sx of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.042, 0.24), vestMat);
      strap.position.set(sx * 0.105, 1.40, 0);
      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), uniformMat);
      shoulderCap.scale.set(0.92, 1.0, 0.90);
      shoulderCap.position.set(sx * 0.195, 1.365, 0);
      this.group.add(strap, shoulderCap);
    }
    for (let m = -1; m <= 1; m++) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.14, 0.048), vestMat);
      pouch.position.set(m * 0.082, 1.12, -0.155);
      this.group.add(pouch);
    }
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.174, 0.072, 16), gloveBootMat);
    belt.scale.set(1.06, 1.0, 0.7); belt.position.set(0, 0.91, 0);
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.13, 0.042), gloveBootMat);
    radio.position.set(-0.175, 1.32, -0.055);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0055, 0.32, 6), gloveBootMat);
    antenna.position.set(-0.185, 1.53, -0.055); antenna.rotation.z = 0.12;
    // Sleek low-profile dark tactical hydration/assault pack hugging the upper back
    const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.14, 8, 12), gloveBootMat);
    pack.scale.set(1.05, 1.0, 0.56);
    pack.position.set(0, 1.24, 0.155);

    // 3. Upper Aim Pivot (Sculpted Head + Eyes/Balaclava + FAST Helmet + ComTac Headset + Two-Joint Arms)
    this.aimPivot = new THREE.Group();
    this.aimPivot.position.set(0, 1.45, 0);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.072, 0.11, 12), gloveBootMat);
    neck.position.set(0, 0.05, 0.01);

    const head = new THREE.Mesh(getSculptedHeadGeo(false), faceMat);
    head.position.set(0, 0.19, -0.005);

    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.124, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
      helmetMat
    );
    helmet.scale.set(0.92, 1.04, 1.05);
    helmet.position.set(0, 0.215, 0.005);

    const earL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.034, 12), gloveBootMat);
    earL.rotation.z = Math.PI / 2; earL.position.set(-0.112, 0.185, 0.0);
    const earR = earL.clone(); earR.position.x = 0.112;

    const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.044, 0.046), gunMat);
    nvgMount.position.set(0, 0.255, -0.122);
    const tubeGeo = new THREE.CylinderGeometry(0.018, 0.02, 0.08, 10);
    tubeGeo.rotateX(Math.PI / 2);
    const nvgL = new THREE.Mesh(tubeGeo, gunMat); nvgL.position.set(-0.035, 0.238, -0.152);
    const nvgR = nvgL.clone(); nvgR.position.x = 0.035;
    const lensGeo = new THREE.CircleGeometry(0.012, 8);
    const lensL = new THREE.Mesh(lensGeo, nvgGlow); lensL.position.set(-0.035, 0.238, -0.193); lensL.rotation.y = Math.PI;
    const lensR = lensL.clone(); lensR.position.x = 0.035;

    const uArmGeo = getTaperedLimbGeo('op_uarm', 0.066, 0.056, 0.048, 0.27);
    const fArmGeo = getTaperedLimbGeo('op_farm', 0.05, 0.044, 0.036, 0.25);

    const armR = new THREE.Group();
    armR.position.set(0.215, -0.04, 0.01);
    const uArmR = new THREE.Mesh(uArmGeo, uniformMat);
    uArmR.rotation.set(0.68, 0, -0.12);
    const fArmR = new THREE.Mesh(fArmGeo, uniformMat);
    fArmR.position.set(-0.02, -0.2, -0.17);
    fArmR.rotation.set(1.42, 0.18, 0.2);
    const handR = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), gloveBootMat);
    handR.scale.set(0.92, 0.78, 1.25);
    handR.position.set(-0.07, -0.2, -0.39);
    armR.add(uArmR, fArmR, handR);

    const armL = new THREE.Group();
    armL.position.set(-0.215, -0.04, 0.01);
    const uArmL = new THREE.Mesh(uArmGeo, uniformMat);
    uArmL.rotation.set(0.88, 0, 0.22);
    const fArmL = new THREE.Mesh(fArmGeo, uniformMat);
    fArmL.position.set(0.05, -0.16, -0.21);
    fArmL.rotation.set(1.48, -0.45, -0.32);
    const handL = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), gloveBootMat);
    handL.scale.set(0.92, 0.78, 1.25);
    handL.position.set(0.18, -0.17, -0.44);
    armL.add(uArmL, fArmL, handL);

    this.heldGun = new THREE.Group();
    this.heldGun.position.set(0.12, -0.17, -0.34);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.1, 0.22), gloveBootMat);
    stock.position.set(0, -0.01, 0.22);
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.072, 0.28), gunMat);
    const handguard = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.22, 10), gloveBootMat);
    handguard.rotation.x = Math.PI / 2; handguard.position.set(0, 0.008, -0.24);
    const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.3, 10), gunMat);
    brl.rotation.x = Math.PI / 2; brl.position.set(0, 0.012, -0.42);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.15, 0.052), gunMat);
    mag.position.set(0, -0.09, -0.06); mag.rotation.x = -0.24;
    const optic = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.075, 10), gunMat);
    optic.rotation.x = Math.PI / 2; optic.position.set(0, 0.056, -0.03);
    this.heldGun.add(stock, rec, handguard, brl, mag, optic);

    // Visible Other Player's High-Lumen Rail-Mounted Tactical Flashlight (Exact 3-Ray Wall-Occluded, ZERO Shadow Pass Overhead!)
    this.spotLight = new THREE.SpotLight(0xfff4dc, 36, 54, Math.PI / 5.4, 0.52, 1.25);
    this.spotLight.map = textures.flashlightCookie || null;
    this.spotLight.position.set(0.07, -0.16, -0.34);
    this.spotLight.castShadow = false; // NEVER toggle castShadow dynamically (prevents shader recompile freezes!)

    this.spotTarget = new THREE.Object3D();
    this.spotTarget.position.set(0.07, -0.16, -16);
    this.aimPivot.add(this.spotTarget);
    this.spotLight.target = this.spotTarget;
    this._spotAttached = false;

    const beamLen = 15.5;
    this._beamMaxLen = beamLen;
    const coneGeo = getCachedGeo('remote_beam_cone', () => {
      const g = new THREE.ConeGeometry(2.45, beamLen, 14, 1, true);
      g.translate(0, -beamLen / 2, 0);
      g.rotateX(Math.PI / 2);
      return g;
    });
    this.beamCone = new THREE.Mesh(coneGeo, createVolumetricBeamMaterial());
    this.beamCone.position.set(0.07, -0.16, -0.34);
    this.aimPivot.add(this.beamCone);

    this.lensFlare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glow, color: 0xfff5dc, blending: THREE.AdditiveBlending,
        transparent: true, opacity: 0.94, depthWrite: false
      })
    );
    this.lensFlare.scale.set(0.42, 0.42, 1);
    this.lensFlare.position.set(0.07, -0.16, -0.36);
    this.aimPivot.add(this.lensFlare);

    this._flOrigin = new THREE.Vector3();
    this._flTarget = new THREE.Vector3();
    this._flDir = new THREE.Vector3();
    this._flRight = new THREE.Vector3();
    this._flRay = new THREE.Vector3();

    // Lightweight additive muzzle flash sprite (replaces expensive per-bot PointLight!)
    this.muzzleSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glow, color: 0xffb84d, blending: THREE.AdditiveBlending,
        transparent: true, opacity: 0, depthWrite: false
      })
    );
    this.muzzleSprite.scale.set(0.48, 0.48, 1);
    this.muzzleSprite.position.set(0.12, -0.15, -0.78);
    this.aimPivot.add(this.muzzleSprite);

    this.aimPivot.add(neck, head, helmet, earL, earR, nvgMount, nvgL, nvgR, lensL, lensR, armR, armL, this.heldGun);

    this.nameplate = createNameplateSprite(this.isBot ? `[AI] ${this.name}` : this.name, this.isBot ? '#ffd080' : '#8fd8ff');
    this.nameplate.position.set(0, 2.02, 0);
    this.group.add(this.legL, this.legR, torsoMesh, plateF, plateB, belt, radio, antenna, pack, this.aimPivot, this.nameplate);
  }

  triggerRemoteShot() { this.muzzleTimer = 0.07; }

  applyNetState(data) {
    if (typeof data.x === 'number') {
      const ny = (typeof data.y === 'number' && Number.isFinite(data.y)) ? data.y : 0;
      const now = performance.now();
      if (!this._netVel) this._netVel = new THREE.Vector3();
      if (!this._tmpNetTarget) this._tmpNetTarget = new THREE.Vector3();
      if (this._netLastTs) {
        const dtNet = (now - this._netLastTs) / 1000;
        const dx = data.x - this.targetPos.x;
        const dy = ny - this.targetPos.y;
        const dz = data.z - this.targetPos.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq > 20.25) {
          // Teleport / respawn snap — snap visual mesh too so player never flies across the map!
          this.pos.set(data.x, ny, data.z);
          this.group.position.set(data.x, ny, data.z);
          this._netVel.set(0, 0, 0);
        } else if (dtNet > 0.02 && dtNet < 0.45) {
          const inv = 1 / dtNet;
          const vx = Math.max(-9.5, Math.min(9.5, dx * inv));
          const vy = Math.max(-10, Math.min(10, dy * inv));
          const vz = Math.max(-9.5, Math.min(9.5, dz * inv));
          this._netVel.x = this._netVel.x * 0.35 + vx * 0.65;
          this._netVel.y = this._netVel.y * 0.35 + vy * 0.65;
          this._netVel.z = this._netVel.z * 0.35 + vz * 0.65;
        } else {
          this._netVel.multiplyScalar(0.5);
        }
      } else {
        this.pos.set(data.x, ny, data.z);
        this.group.position.set(data.x, ny, data.z);
      }
      this.targetPos.set(data.x, ny, data.z);
      this._netLastTs = now;
    }
    if (typeof data.yaw === 'number') this.targetYaw = data.yaw;
    if (typeof data.pitch === 'number') this.targetPitch = data.pitch;
    if (typeof data.fl === 'boolean') this.flashlightOn = data.fl;
    if (typeof data.hp === 'number') this.hp = data.hp;
    if (typeof data.alive === 'boolean') this.alive = data.alive;
    if (typeof data.cr === 'boolean') this.crouching = data.cr;
    if (data.wpn) this.weaponId = data.wpn;
  }

  update(dt, settings, distToLocalPlayer, world = null) {
    if (!this.isBot) {
      const k = 1 - Math.exp(-18 * dt);
      if (this._netVel && this._netLastTs) {
        const age = Math.max(0, (performance.now() - this._netLastTs) / 1000);
        const lead = Math.min(0.085, age);
        const tx = this.targetPos.x + this._netVel.x * lead;
        const tz = this.targetPos.z + this._netVel.z * lead;
        // True terrain-aware vertical tracking (works in negative-Y canals/subways/basements AND on crates/jumps — NEVER clamps to 0 or overshoots upward!)
        const floorY = (world && typeof world.getGroundY === 'function') ? world.getGroundY(tx, tz) : -10;
        let ty = this.targetPos.y;
        // If remote player is walking on ground/ramps (not actively jumping high above floor), hug floor smoothly!
        if (Math.abs(ty - floorY) < 0.22 && Math.abs(this._netVel.y) < 1.2) {
          ty = floorY;
        } else if (ty < floorY) {
          ty = floorY;
        }
        this._tmpNetTarget.set(tx, ty, tz);
        if (age > 0.14) this._netVel.multiplyScalar(Math.exp(-10 * dt));
        this.pos.lerp(this._tmpNetTarget, k);
      } else {
        this.pos.lerp(this.targetPos, k);
      }
      let dy = this.targetYaw - this.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.yaw += dy * k;
      this.pitch += (this.targetPitch - this.pitch) * k;
    }

    this.group.visible = true;
    if (!this.alive) {
      this.deathFall = Math.min(1, (this.deathFall || 0) + dt * 2.1);
      const ease = this.deathFall < 0.75
        ? Math.pow(this.deathFall / 0.75, 2.0)
        : 1.0 - Math.sin(((this.deathFall - 0.75) / 0.25) * Math.PI) * 0.05;
      const side = this.deathRollDir || (this.deathRollDir = (this.id.charCodeAt(this.id.length - 1) % 2 === 0 ? 1 : -1));
      this.group.position.set(this.pos.x, this.pos.y + 0.14 * ease, this.pos.z);
      this.group.rotation.set(-ease * (Math.PI * 0.48), this.yaw, ease * 0.24 * side);
      this.legL.rotation.x *= 0.85;
      this.legR.rotation.x *= 0.85;
      const useFullLight = settings.remoteLightsMode === 'full' && distToLocalPlayer < 36;
      this.spotLight.intensity = this.flashlightOn && useFullLight ? 8 : 0;
      this.beamCone.visible = false;
      this.lensFlare.visible = false;
      return;
    }

    if (this.deathFall) {
      this.deathFall = 0;
      this.group.rotation.x = 0;
      this.group.rotation.z = 0;
    }

    if (this.isBot && world && typeof world.getGroundY === 'function') {
      const gy = world.getGroundY(this.pos.x, this.pos.z);
      this.pos.y += (gy - this.pos.y) * (1 - Math.exp(-14 * dt));
    }
    const moved = this.group.position.distanceTo(this.pos);
    this.group.position.lerp(this.pos, 1 - Math.exp(-22 * dt));
    this.group.rotation.y = this.yaw;
    this.aimPivot.rotation.x = Math.max(-1.1, Math.min(1.1, this.pitch));
    this.aimPivot.position.y = this.crouching ? 1.15 : 1.45;

    if (moved > 0.005) {
      this.walkPhase += dt * 9.5;
      const swing = Math.sin(this.walkPhase) * 0.48;
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
    } else {
      this.legL.rotation.x *= 0.85;
      this.legR.rotation.x *= 0.85;
    }

    const isLong = this.weaponId === 'rifle' || this.weaponId === 'm4a1' || this.weaponId === 'scar' || this.weaponId === 'm249' || this.weaponId === 'shotgun' || this.weaponId === 'spas12' || this.weaponId === 'sniper' || this.weaponId === 'barrett';
    this.heldGun.scale.z = (this.weaponId === 'knife' || this.weaponId === 'fireaxe') ? 0.42 : this.weaponId === 'barrett' ? 1.38 : isLong ? 1.12 : 0.72;

    // Attach real SpotLight ONLY in 'full' mode so mobile/medium presets remove 3 full SpotLights from the GPU shader!
    const wantSpot = settings.remoteLightsMode === 'full';
    if (wantSpot && !this._spotAttached) {
      this.aimPivot.add(this.spotLight);
      this._spotAttached = true;
    } else if (!wantSpot && this._spotAttached) {
      this.aimPivot.remove(this.spotLight);
      this._spotAttached = false;
    }
    const useFullLight = wantSpot && distToLocalPlayer < 48;
    this.spotLight.intensity = this.flashlightOn && useFullLight ? 36 : 0;
    this.beamCone.visible = settings.volumetricBeams && this.flashlightOn && distToLocalPlayer < 58;
    this.lensFlare.visible = this.flashlightOn && distToLocalPlayer < 58;

    // Wall occlusion clipping throttled to ~15Hz (stops volumetric cone dead on solid walls with 90% less CPU!)
    this._beamRayTimer = (this._beamRayTimer || 0) + dt;
    if (this.flashlightOn && distToLocalPlayer < 52 && world && world.raycastWallDistance && this._beamRayTimer >= 0.066) {
      this._beamRayTimer = 0;
      this.group.updateMatrixWorld(false);
      this.beamCone.getWorldPosition(this._flOrigin);
      this.spotTarget.getWorldPosition(this._flTarget);
      this._flDir.subVectors(this._flTarget, this._flOrigin).normalize();

      const ox = this._flOrigin.x, oy = this._flOrigin.y, oz = this._flOrigin.z;
      const dCenter = world.raycastWallDistance(ox, oy, oz, this._flDir.x, this._flDir.y, this._flDir.z, 48);
      let dBeam = dCenter;
      let dLightMax = dCenter;

      if (useFullLight) {
        this._flRight.set(0, 1, 0).cross(this._flDir);
        if (this._flRight.lengthSq() < 1e-4) this._flRight.set(1, 0, 0);
        else this._flRight.normalize();
        this._flRay.copy(this._flDir).addScaledVector(this._flRight, 0.16).normalize();
        const dR = world.raycastWallDistance(ox, oy, oz, this._flRay.x, this._flRay.y, this._flRay.z, 48);
        this._flRay.copy(this._flDir).addScaledVector(this._flRight, -0.16).normalize();
        const dL = world.raycastWallDistance(ox, oy, oz, this._flRay.x, this._flRay.y, this._flRay.z, 48);
        dBeam = Math.min(dCenter, dL, dR);
        dLightMax = Math.max(dCenter, dL, dR);
      }

      const beamRatio = Math.max(0.015, Math.min(1.0, (dBeam - 0.04) / this._beamMaxLen));
      this.beamCone.scale.set(beamRatio, beamRatio, beamRatio);
      if (useFullLight) {
        this.spotLight.distance = Math.min(54, Math.max(1.2, dLightMax + Math.min(0.4, dLightMax * 0.12 + 0.14)));
      }
    }

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      this.muzzleSprite.material.opacity = 0.92;
    } else {
      this.muzzleSprite.material.opacity = 0;
    }
  }

  dispose() { this.scene.remove(this.group); }
}

// =========================================================================
// REALISTIC SCULPTED HUMANOID ZOMBIES WITH TEETH, RAGS, GORE & RAGDOLLS!
// =========================================================================
export class HorrorEnemy {
  constructor(scene, textures, id, type, x, z, diffCfg = null, forceRunner = null) {
    this.scene = scene;
    this.id = id;
    this.type = type;
    this.pos = new THREE.Vector3(x, 0, z);
    this.targetPos = new THREE.Vector3(x, 0, z);
    this.yaw = Math.random() * Math.PI * 2;
    this.smoothYaw = this.yaw;
    this.velX = 0;
    this.velZ = 0;
    this.alive = true;
    this.spottedByPlayer = false;

    const stats = {
      // NMRiH-inspired undead horror roster (9 distinct archetypes — mixed shamblers & sudden runners!)
      stalker:  { hp: 160, speed: 1.55, runSpeed: 4.65, damage: 11, attackRange: 1.98, scale: 1.0,  eyeColor: 0xe6f8ff, tint: 0x857b74, shirtColor: 0x3b3532 },
      twitcher: { hp: 125, speed: 5.10, runSpeed: 5.10, damage: 10, attackRange: 1.92, scale: 0.96, eyeColor: 0xffd2d2, tint: 0x917c75, shirtColor: 0x452d2a },
      crawler:  { hp: 105, speed: 1.85, runSpeed: 2.35, damage: 9,  attackRange: 1.82, scale: 0.84, eyeColor: 0xffe49c, tint: 0x766860, shirtColor: 0x2e2a28 },
      screamer: { hp: 145, speed: 1.72, runSpeed: 4.75, damage: 12, attackRange: 2.00, scale: 1.05, eyeColor: 0xffffff, tint: 0xa29d97, shirtColor: 0x484440 },
      bloater:  { hp: 295, speed: 1.55, runSpeed: 1.95, damage: 14, attackRange: 2.18, scale: 1.26, eyeColor: 0x9dff3b, tint: 0x677858, shirtColor: 0x2f3b28 },
      butcher:  { hp: 410, speed: 2.65, runSpeed: 3.15, damage: 18, attackRange: 2.32, scale: 1.24, eyeColor: 0xff5a2a, tint: 0x6e5a56, shirtColor: 0x3c1717 },
      phantom:  { hp: 145, speed: 4.90, runSpeed: 4.90, damage: 13, attackRange: 2.08, scale: 1.12, eyeColor: 0xffffff, tint: 0xb7bdc4, shirtColor: 0x1a1d22 },
      hazmat:   { hp: 270, speed: 1.52, runSpeed: 4.25, damage: 12, attackRange: 2.00, scale: 1.06, eyeColor: 0xfff066, tint: 0x87836a, shirtColor: 0x9a841e },
      warden:   { hp: 820, speed: 2.55, runSpeed: 3.05, damage: 22, attackRange: 2.60, scale: 1.50, eyeColor: 0xff281c, tint: 0x5c5050, shirtColor: 0x261d1c }
    }[type] || { hp: 160, speed: 1.55, runSpeed: 4.65, damage: 11, attackRange: 1.98, scale: 1.0, eyeColor: 0xe6f8ff, tint: 0x857b74, shirtColor: 0x3b3532 };

    const hpMul = diffCfg?.hpMult ?? 1.0;
    const spdMul = diffCfg?.speedMult ?? 1.0;
    const dmgMul = diffCfg?.dmgMult ?? 1.0;

    // NMRiH Crowd Gait Split: most walkers shamble slowly while a terrifying subset sprints!
    const alwaysRunner = (type === 'twitcher' || type === 'phantom');
    const neverRunner = (type === 'bloater' || type === 'crawler' || type === 'butcher' || type === 'warden');
    if (alwaysRunner) {
      this.isRunner = true;
    } else if (neverRunner) {
      this.isRunner = false;
    } else if (forceRunner !== null && forceRunner !== undefined) {
      this.isRunner = Boolean(forceRunner);
    } else {
      const biasScale = (diffCfg?.runnerBias ?? 0.24) / 0.24;
      const baseChance = type === 'screamer' ? 0.36 : type === 'hazmat' ? 0.18 : 0.26;
      this.isRunner = Math.random() < Math.max(0.10, Math.min(0.55, baseChance * biasScale));
    }

    const baseSpeed = this.isRunner
      ? (stats.runSpeed + (Math.random() - 0.35) * 0.52)
      : (stats.speed + (Math.random() - 0.5) * 0.42);
    this.limpSide = Math.random() < 0.5 ? -1 : 1;
    this.limpStrength = this.isRunner ? 0 : (0.55 + Math.random() * 0.65);

    this.scale = stats.scale;
    this.maxHp = Math.round(stats.hp * hpMul);
    this.hp = this.maxHp;
    this.speed = +Math.max(1.05, baseSpeed * spdMul).toFixed(3);
    this.damage = Math.max(4, Math.round(stats.damage * dmgMul));
    this.attackRange = stats.attackRange;
    this.attackCooldown = 0;
    this.attackAnim = 0;       // 0..1 normalized arm-swipe attack animation
    this.attackDuration = 0.72;
    this.attackStyle = 0;      // 0: right claw slash, 1: left hook slash, 2: double-arm grab lunge
    this.attackHitPending = false;
    this.staggerTimer = 0;     // NMRiH Shove stagger duration!
    this.staggerVel = new THREE.Vector3();
    this.reachBlend = 0;       // Smoothly raises outstretched arms when approaching a player!
    this.growlTimer = 1.5 + Math.random() * 4.5;
    this.hitFlash = 0;
    this.animPhase = Math.random() * 10;

    // Smart Zombie AI & A* Pathfinding State
    this.aiState = 'idle';          // 'idle' | 'investigate' | 'chase'
    this.alertTimer = 0;            // Remains alert/hunting even after losing sight
    this.investigatePos = null;     // Last heard gunshot / last seen player corner!
    this.aggroTargetId = null;      // Prioritizes whoever shot this zombie!
    this.aggroTimer = 0;
    this.flankSlot = (Math.floor(Math.random() * 3) - 1); // -1 left flank, 0 direct, +1 right flank
    this.weavePhase = Math.random() * Math.PI * 2;
    this.path = null;               // Cached A* world waypoints [{x,z}, ...]
    this.pathIdx = 0;
    this.pathTimer = Math.random() * 0.4;
    this.packAlertCd = 0;
    this.progressPos = new THREE.Vector3(x, 0, z);
    this.progressTimer = 0;

    this.isRagdoll = false;
    this.ragdollSettled = false;
    this.ragdollTime = 0;
    this.ragdoll = {
      vel: new THREE.Vector3(),
      pitch: 0, pitchVel: 0, roll: 0, rollVel: 0, fallDir: 1,
      targetArmL: { x: 0, z: 0 }, targetArmR: { x: 0, z: 0 },
      targetLegL: { x: 0, z: 0 }, targetLegR: { x: 0, z: 0 },
      targetHead: { x: 0, z: 0 }
    };

    this.group = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.group.add(this.bodyPivot);
    this.hitMeshes = [];
    this._buildRealisticZombie(textures, stats);
    this.group.position.copy(this.pos);
    this.scene.add(this.group);
  }

  _buildRealisticZombie(textures, stats) {
    const mats = getZombieMatSet(this.type, textures, stats);
    const { skinMat, faceMat, torsoClothMat, ragMat, bloodyHandMat, goreMat, eyeMat, hitMat } = mats;
    this.skinMat = skinMat;
    this.faceMat = faceMat;
    this._hitMat = hitMat;
    this._flashing = false;
    this.eyeMeshes = [];

    const s = stats.scale;
    const isCrawler = this.type === 'crawler';

    const torsoGrp = new THREE.Group();
    torsoGrp.position.set(0, isCrawler ? 0.36 : 0.84 * s, 0);
    if (isCrawler) torsoGrp.rotation.x = 1.05;
    this.torsoGrp = torsoGrp;

    const torsoMesh = new THREE.Mesh(getAnatomicalTorsoGeo(true), torsoClothMat);
    torsoMesh.scale.setScalar(s);
    torsoMesh.userData.enemyId = this.id;
    torsoMesh.userData.hitbox = 'body';
    this.torsoMesh = torsoMesh;
    this._torsoBaseMat = torsoClothMat;
    torsoGrp.add(torsoMesh);

    // Sculpted hunched shoulder caps & torn collar (shared cached geometries!)
    const shCapGeo = getCachedGeo('z_shcap', () => new THREE.SphereGeometry(0.072, 10, 8));
    for (const sx of [-1, 1]) {
      const shCap = new THREE.Mesh(shCapGeo, ragMat);
      shCap.scale.set(0.95 * s, 1.08 * s, 0.92 * s);
      shCap.position.set(sx * 0.175 * s, 0.495 * s, -0.008 * s);
      torsoGrp.add(shCap);
    }
    const collarGeo = getCachedGeo('z_collar', () => new THREE.TorusGeometry(0.078, 0.026, 6, 12));
    const collar = new THREE.Mesh(collarGeo, ragMat);
    collar.scale.setScalar(s);
    collar.rotation.x = Math.PI / 2 + 0.18;
    collar.position.set(0, 0.595 * s, -0.015 * s);
    torsoGrp.add(collar);

    const neckStumpGeo = getCachedGeo('z_neck_stump', () => new THREE.CylinderGeometry(0.052, 0.064, 0.11, 8));
    this.neckStump = new THREE.Mesh(neckStumpGeo, goreMat);
    this.neckStump.scale.setScalar(s);
    this.neckStump.position.set(0, isCrawler ? 0.66 : 1.46 * s, isCrawler ? -0.4 : -0.06 * s);
    this.neckStump.visible = false;

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, isCrawler ? 0.70 : 1.49 * s, isCrawler ? -0.44 : -0.08 * s);

    const neckGeo = getCachedGeo('z_neck', () => new THREE.CylinderGeometry(0.046, 0.064, 0.11, 8));
    const neck = new THREE.Mesh(neckGeo, skinMat);
    neck.scale.setScalar(s);
    neck.position.set(0, -0.03 * s, 0.025 * s); neck.rotation.x = 0.34;

    const headMesh = new THREE.Mesh(getSculptedHeadGeo(true), faceMat);
    headMesh.scale.setScalar(s);
    headMesh.position.set(0, 0.085 * s, 0);
    headMesh.userData.enemyId = this.id;
    headMesh.userData.hitbox = 'head';
    this.headMesh = headMesh;

    // Smaller eerie pinpoint eye glints recessed inside the deep sunken orbital sockets
    const eyeGeo = getCachedGeo('z_eye', () => new THREE.SphereGeometry(0.0082, 6, 6));
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.scale.setScalar(s); eyeL.position.set(-0.035 * s, 0.098 * s, -0.096 * s);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.scale.setScalar(s); eyeR.position.set(0.035 * s, 0.098 * s, -0.096 * s);
    this.eyeMeshes.push(eyeL, eyeR);
    this.headGroup.add(neck, headMesh, eyeL, eyeR);

    const zUArmGeo = getTaperedLimbGeo('z_uarm', 0.056, 0.044, 0.038, 0.3);
    const zFArmGeo = getTaperedLimbGeo('z_farm', 0.039, 0.034, 0.027, 0.3);
    // Single sculpted clawed hand geometry (replaces 5 separate finger/palm draw calls per arm -> saves 112+ draw calls!)
    const zClawHandGeo = getCachedGeo('z_claw_hand', () => {
      const g = new THREE.SphereGeometry(0.034, 8, 6);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        vx *= 0.96;
        vy *= 0.56;
        if (vz < 0) {
          vz *= 2.35; // elongated reaching claw tips
          vy -= Math.abs(vz) * 0.28; // hooked downward curl
        } else {
          vz *= 1.1;
        }
        pos.setXYZ(i, vx, vy, vz);
      }
      g.computeVertexNormals();
      return g;
    });

    const makeArm = (sx) => {
      const grp = new THREE.Group();
      grp.position.set(sx * 0.175 * s, isCrawler ? 0.62 : 1.34 * s, -0.015 * s);
      const upper = new THREE.Mesh(zUArmGeo, ragMat);
      upper.scale.setScalar(s); upper.rotation.x = 0.65; upper.userData.enemyId = this.id;

      // Articulated elbow joint pivot so forearm & clawed hand bend dynamically during swipes/grabs!
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.23 * s, -0.18 * s);
      const fore = new THREE.Mesh(zFArmGeo, skinMat);
      fore.scale.setScalar(s); fore.rotation.x = 1.15;

      const clawHand = new THREE.Mesh(zClawHandGeo, bloodyHandMat);
      clawHand.scale.setScalar(s);
      clawHand.position.set(0, -0.12 * s, -0.26 * s);

      elbow.add(fore, clawHand);
      grp.add(upper, elbow);
      grp.userData.elbow = elbow;
      return grp;
    };
    this.armL = makeArm(-1);
    this.armR = makeArm(1);

    const zThighGeo = getTaperedLimbGeo('z_thigh', 0.075, 0.062, 0.052, 0.42);
    const zShinGeo = getTaperedLimbGeo('z_shin', 0.052, 0.046, 0.036, 0.42);

    const makeLeg = (sx) => {
      const grp = new THREE.Group();
      grp.position.set(sx * 0.115 * s, 0.86 * s, 0);
      const thigh = new THREE.Mesh(zThighGeo, ragMat);
      thigh.scale.setScalar(s);
      const shin = new THREE.Mesh(zShinGeo, skinMat);
      shin.scale.setScalar(s); shin.position.set(0, -0.4 * s, 0.015 * s);
      grp.add(thigh, shin);
      return grp;
    };
    this.legL = makeLeg(-1);
    this.legR = makeLeg(1);

    this.bodyPivot.add(torsoGrp, this.neckStump, this.headGroup, this.armL, this.armR, this.legL, this.legR);
    this.hitMeshes.push(torsoMesh, headMesh);

    if (this.type === 'warden') {
      const ironCollarGeo = getCachedGeo('z_w_collar', () => new THREE.TorusGeometry(0.22, 0.034, 6, 14));
      const ironCollar = new THREE.Mesh(ironCollarGeo, mats.ironMat);
      ironCollar.scale.setScalar(s);
      ironCollar.rotation.x = Math.PI / 2; ironCollar.position.set(0, 1.44 * s, -0.04 * s);
      const coreGeo = getCachedGeo('z_w_core', () => new THREE.SphereGeometry(0.072, 8, 8));
      const core = new THREE.Mesh(coreGeo, mats.coreMat);
      core.scale.setScalar(s);
      core.position.set(0, 1.24 * s, -0.14 * s);
      const barGeo = getCachedGeo('z_w_bar', () => new THREE.CylinderGeometry(0.012, 0.012, 0.32, 6));
      for (let b = -1.5; b <= 1.5; b += 1) {
        const bar = new THREE.Mesh(barGeo, mats.ironMat);
        bar.scale.setScalar(s);
        bar.position.set(b * 0.045 * s, 1.24 * s, -0.19 * s);
        this.bodyPivot.add(bar);
      }
      this.wardenGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.glow, color: 0xff3b18, blending: THREE.AdditiveBlending,
          transparent: true, opacity: 0.72, depthWrite: false
        })
      );
      this.wardenGlow.scale.set(0.75 * s, 0.75 * s, 1);
      this.wardenGlow.position.set(0, 1.24 * s, -0.2 * s);
      // Note: Warden's real red PointLight is served by world.setWardenLight() fixed pool (ZERO shader recompile on spawn/death!)
      this.bodyPivot.add(ironCollar, core, this.wardenGlow);
    } else if (this.type === 'bloater') {
      // Swollen grotesque toxic gut & glowing green bile pustules!
      const bellyGeo = getCachedGeo('z_bloat_belly', () => new THREE.SphereGeometry(0.28, 10, 8));
      const pustuleGeo = getCachedGeo('z_bloat_pust', () => new THREE.SphereGeometry(0.068, 7, 7));
      const bileMat = getCachedGeo('z_bloat_mat', () => new THREE.MeshStandardMaterial({
        color: 0x76b832, emissive: 0x458014, emissiveIntensity: 0.75, roughness: 0.28, metalness: 0.08
      }));
      const belly = new THREE.Mesh(bellyGeo, skinMat);
      belly.scale.set(1.18 * s, 1.05 * s, 1.25 * s);
      belly.position.set(0, 0.24 * s, -0.10 * s);
      torsoGrp.add(belly);
      const pustPos = [
        [-0.14, 0.34, -0.28], [0.16, 0.26, -0.26], [0.02, 0.14, -0.34],
        [-0.18, 0.48, -0.08], [0.18, 0.44, 0.10], [0.0, 0.36, 0.18]
      ];
      for (const [px, py, pz] of pustPos) {
        const p = new THREE.Mesh(pustuleGeo, bileMat);
        p.scale.setScalar(s);
        p.position.set(px * s, py * s, pz * s);
        torsoGrp.add(p);
      }
      this.bloaterMat = bileMat;
    } else if (this.type === 'butcher') {
      // Welded iron executioner face-plate, bloodied leather apron & massive meat cleaver on right forearm!
      const maskGeo = getCachedGeo('z_butch_mask', () => new THREE.BoxGeometry(0.20, 0.22, 0.05));
      const apronGeo = getCachedGeo('z_butch_apron', () => new THREE.BoxGeometry(0.36, 0.78, 0.04));
      const cleaverGeo = getCachedGeo('z_butch_cleave', () => new THREE.BoxGeometry(0.022, 0.13, 0.48));
      const ironMat = getCachedGeo('z_butch_iron', () => new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.55, metalness: 0.78 }));
      const apronMat = getCachedGeo('z_butch_apronm', () => new THREE.MeshStandardMaterial({ color: 0x3d0d0d, roughness: 0.42, metalness: 0.12 }));
      const mask = new THREE.Mesh(maskGeo, ironMat);
      mask.scale.setScalar(s);
      mask.position.set(0, 0.085 * s, -0.105 * s);
      this.headGroup.add(mask);
      const apron = new THREE.Mesh(apronGeo, apronMat);
      apron.scale.setScalar(s);
      apron.position.set(0, 0.10 * s, -0.145 * s);
      torsoGrp.add(apron);
      const cleaver = new THREE.Mesh(cleaverGeo, ironMat);
      cleaver.scale.setScalar(s);
      cleaver.position.set(0, -0.14 * s, -0.44 * s);
      if (this.armR.userData.elbow) this.armR.userData.elbow.add(cleaver);
    } else if (this.type === 'phantom') {
      // Tall skeletal hollow wraith: gaunt limbs, elongated razor claws, unsettling spectral silhouette!
      torsoGrp.scale.set(0.76, 1.12, 0.78);
      this.armL.scale.set(0.82, 1.24, 1.25);
      this.armR.scale.set(0.82, 1.24, 1.25);
      const wisp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.glow, color: 0xcfe8ff, blending: THREE.AdditiveBlending,
          transparent: true, opacity: 0.24, depthWrite: false
        })
      );
      wisp.scale.set(0.95 * s, 1.35 * s, 1);
      wisp.position.set(0, 1.25 * s, 0);
      this.bodyPivot.add(wisp);
      this.wardenGlow = wisp;
    } else if (this.type === 'hazmat') {
      // Torn quarantine yellow biohazard hood, cracked dark visor & dented oxygen tank on back!
      const visorGeo = getCachedGeo('z_haz_visor', () => new THREE.BoxGeometry(0.18, 0.11, 0.06));
      const tankGeo = getCachedGeo('z_haz_tank', () => new THREE.CylinderGeometry(0.085, 0.085, 0.44, 10));
      const visorMat = getCachedGeo('z_haz_vmat', () => new THREE.MeshStandardMaterial({ color: 0x162226, roughness: 0.18, metalness: 0.85 }));
      const tankMat = getCachedGeo('z_haz_tmat', () => new THREE.MeshStandardMaterial({ color: 0x9c821e, roughness: 0.48, metalness: 0.55 }));
      const visor = new THREE.Mesh(visorGeo, visorMat);
      visor.scale.setScalar(s);
      visor.position.set(0, 0.095 * s, -0.098 * s);
      this.headGroup.add(visor);
      const tank = new THREE.Mesh(tankGeo, tankMat);
      tank.scale.setScalar(s);
      tank.position.set(0, 0.36 * s, 0.16 * s);
      torsoGrp.add(tank);
    }
  }

  takeDamage(amount, hitDir = null, knockForce = 3.2, isHeadshot = false) {
    if (!this.alive) return false;
    // Armored Butchers & Hazmats resist body shots (aim for the head!)
    let dmg = amount;
    if (!isHeadshot && (this.type === 'butcher' || this.type === 'hazmat')) {
      dmg *= 0.72;
    }
    this.hp -= dmg;
    this.hitFlash = 0.14;
    if (this.hp <= 0) {
      this.hp = 0;
      this.startRagdoll(hitDir, knockForce, isHeadshot);
      return true;
    }
    return false;
  }

  startRagdoll(hitDir = null, knockForce = 3.2, isHeadshot = false) {
    if (this.isRagdoll) return;
    this.alive = false;
    this.isRagdoll = true;
    this.ragdollSettled = false;
    this.ragdollTime = 0;

    for (const em of this.eyeMeshes) em.visible = false;
    if (this.wardenLight) this.wardenLight.intensity = 0.5;
    if (this.wardenGlow) this.wardenGlow.material.opacity = 0.14;

    if (isHeadshot && this.type !== 'warden' && this.type !== 'butcher') {
      this.headGroup.visible = false;
      this.neckStump.visible = true;
    }

    const dir = hitDir
      ? new THREE.Vector3(hitDir.x || 0, 0, hitDir.z || 0).normalize()
      : new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    const heavyMult = (this.type === 'warden' || this.type === 'butcher' || this.type === 'bloater') ? 0.5 : 1.0;
    const speed = Math.min(7.5, knockForce * heavyMult);
    this.ragdoll.vel.set(dir.x * speed, 0.65 + Math.random() * 0.45, dir.z * speed);

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const dot = dir.dot(forward);
    this.ragdoll.fallDir = this.type === 'crawler' ? -1 : (dot <= 0.25 ? 1 : -1);
    this.ragdoll.pitch = 0;
    this.ragdoll.pitchVel = this.ragdoll.fallDir * (3.6 + Math.random() * 2.2);
    this.ragdoll.roll = 0;
    this.ragdoll.rollVel = (Math.random() - 0.5) * 3.4;

    this.ragdoll.targetArmL = { x: -0.9 - Math.random() * 1.1, z: -0.55 - Math.random() * 0.75 };
    this.ragdoll.targetArmR = { x: -0.4 - Math.random() * 1.2, z: 0.45 + Math.random() * 0.8 };
    this.ragdoll.targetLegL = { x: (Math.random() - 0.5) * 0.5, z: -0.15 - Math.random() * 0.35 };
    this.ragdoll.targetLegR = { x: (Math.random() - 0.5) * 0.5, z: 0.15 + Math.random() * 0.35 };
    this.ragdoll.targetHead = { x: this.ragdoll.fallDir * 0.55, z: (Math.random() - 0.5) * 0.85 };
  }

  triggerAttack(style = null) {
    if (!this.alive || this.isRagdoll || this.staggerTimer > 0) return;
    this.attackAnim = 0.001;
    this.attackHitPending = true;
    this.attackStyle = style !== null ? style : Math.floor(Math.random() * 3); // 0=R slash, 1=L slash, 2=double-arm grab lunge
    this.attackDuration = (this.type === 'twitcher' || this.type === 'phantom') ? 0.52 : (this.type === 'warden' || this.type === 'butcher') ? 0.84 : 0.72;
  }

  applyShove(pushDir, strength = 5.4) {
    if (!this.alive || this.isRagdoll) return;
    const isHeavy = this.type === 'warden' || this.type === 'butcher' || this.type === 'bloater';
    const scale = isHeavy ? 0.40 : (this.type === 'hazmat' ? 0.65 : 1.0);
    this.staggerTimer = isHeavy ? 0.45 : (this.type === 'hazmat' ? 0.75 : 1.15);
    this.attackAnim = 0;
    this.attackHitPending = false; // Interrupts zombie attack wind-up!
    this.attackCooldown = Math.max(this.attackCooldown, 0.85);
    this.staggerVel.set((pushDir.x || 0) * strength * scale, 0, (pushDir.z || 0) * strength * scale);
  }

  updateVisual(dt, time, world = null, distToPlayer = 99, maxVisDist = 66) {
    if (distToPlayer > maxVisDist && (!this.isRagdoll || this.ragdollSettled)) {
      this.group.visible = false;
      this.group.position.copy(this.pos);
      return;
    }
    this.group.visible = true;

    if (this.isRagdoll) {
      if (!this.ragdollSettled) {
        this.ragdollTime += dt;
        const r = this.ragdoll;

        const nextX = this.pos.x + r.vel.x * dt;
        const nextZ = this.pos.z + r.vel.z * dt;
        if (world) world.resolveMovement(this.pos, nextX, nextZ, 0.48, this.pos.y);
        else { this.pos.x = nextX; this.pos.z = nextZ; }

        const sampleFloorY = (sx, sz) => {
          const gy = (world && typeof world.getGroundY === 'function') ? world.getGroundY(sx, sz) : 0;
          const house = (world && typeof world.getHouseAt === 'function') ? Boolean(world.getHouseAt(sx, sz)) : false;
          return house ? Math.max(gy, 0.17) : gy;
        };
        const floorY = sampleFloorY(this.pos.x, this.pos.z);

        // Conform corpse pitch to ramps/slopes so head & torso never float over a slope or step!
        const bodyLen = 1.35 * this.scale;
        const headX = this.pos.x + r.fallDir * Math.sin(this.smoothYaw) * bodyLen;
        const headZ = this.pos.z + r.fallDir * Math.cos(this.smoothYaw) * bodyLen;
        const headFloorY = sampleFloorY(headX, headZ);
        const slopeDelta = Math.abs(headFloorY - floorY) <= 1.25 ? (headFloorY - floorY) : 0;
        const slopeAngle = Math.max(-0.55, Math.min(0.55, Math.atan2(slopeDelta, bodyLen)));

        r.vel.y -= 18.5 * dt;
        this.pos.y += r.vel.y * dt;
        if (this.pos.y <= floorY) {
          this.pos.y = floorY;
          if (Math.abs(r.vel.y) > 1.2) {
            r.vel.y = Math.abs(r.vel.y) * 0.16;
            r.vel.x *= 0.52; r.vel.z *= 0.52;
          } else {
            r.vel.y = 0;
            r.vel.x *= Math.pow(0.015, dt); r.vel.z *= Math.pow(0.015, dt);
          }
        }

        const targetPitch = r.fallDir * (Math.PI * 0.5 - slopeAngle);
        r.pitch += r.pitchVel * dt;
        if ((r.fallDir > 0 && r.pitch > targetPitch) || (r.fallDir < 0 && r.pitch < targetPitch)) {
          r.pitch = targetPitch;
          r.pitchVel = -r.pitchVel * 0.18;
        } else {
          r.pitchVel += r.fallDir * 11.5 * dt;
        }

        r.roll += r.rollVel * dt;
        r.rollVel *= Math.pow(0.08, dt);
        r.roll = Math.max(-0.45, Math.min(0.45, r.roll));

        const limbK = 1 - Math.exp(-7.5 * dt);
        this.armL.rotation.x += (r.targetArmL.x - this.armL.rotation.x) * limbK;
        this.armL.rotation.z += (r.targetArmL.z - this.armL.rotation.z) * limbK;
        this.armR.rotation.x += (r.targetArmR.x - this.armR.rotation.x) * limbK;
        this.armR.rotation.z += (r.targetArmR.z - this.armR.rotation.z) * limbK;
        this.legL.rotation.x += (r.targetLegL.x - this.legL.rotation.x) * limbK;
        this.legL.rotation.z += (r.targetLegL.z - this.legL.rotation.z) * limbK;
        this.legR.rotation.x += (r.targetLegR.x - this.legR.rotation.x) * limbK;
        this.legR.rotation.z += (r.targetLegR.z - this.legR.rotation.z) * limbK;
        this.headGroup.rotation.x += (r.targetHead.x - this.headGroup.rotation.x) * limbK;
        this.headGroup.rotation.z += (r.targetHead.z - this.headGroup.rotation.z) * limbK;

        // Flatten hunched crawler torso & head so dead crawlers rest flush on the floor instead of hovering
        if (this.type === 'crawler' && this.torsoGrp) {
          this.torsoGrp.rotation.x += (0 - this.torsoGrp.rotation.x) * limbK;
          this.torsoGrp.position.y += (0.72 * this.scale - this.torsoGrp.position.y) * limbK;
          this.headGroup.position.y += (1.10 * this.scale - this.headGroup.position.y) * limbK;
          this.headGroup.position.z += (-0.06 * this.scale - this.headGroup.position.z) * limbK;
          if (this.neckStump) {
            this.neckStump.position.y += (1.06 * this.scale - this.neckStump.position.y) * limbK;
            this.neckStump.position.z += (-0.05 * this.scale - this.neckStump.position.z) * limbK;
          }
        }

        const flushOffset = Math.abs(Math.sin(r.pitch)) * 0.065 * this.scale;
        this.group.position.copy(this.pos);
        this.group.rotation.y = this.smoothYaw;
        this.bodyPivot.rotation.set(r.pitch, 0, r.roll);
        // Keep corpse flush on floor (single thin half-torso thickness offset, ZERO floating gap!)
        this.bodyPivot.position.y = flushOffset;

        if (this.hitFlash > 0) {
          this.hitFlash -= dt;
          if (!this._flashing) {
            this._flashing = true;
            if (this.headMesh) this.headMesh.material = this._hitMat;
            if (this.torsoMesh) this.torsoMesh.material = this._hitMat;
          }
        } else if (this._flashing) {
          this._flashing = false;
          if (this.headMesh) this.headMesh.material = this.faceMat;
          if (this.torsoMesh) this.torsoMesh.material = this._torsoBaseMat;
        }

        const onFloor = this.pos.y <= floorY + 0.02 && Math.abs(r.vel.y) < 0.05;
        const pitchFlat = Math.abs(r.pitch - targetPitch) < 0.08 && Math.abs(r.pitchVel) < 0.35;
        if ((this.ragdollTime > 1.4 && onFloor && pitchFlat && Math.hypot(r.vel.x, r.vel.z) < 0.05) || (this.ragdollTime > 3.2 && onFloor)) {
          this.pos.y = floorY;
          r.vel.set(0, 0, 0);
          r.pitch = targetPitch;
          r.pitchVel = 0;
          this.group.position.copy(this.pos);
          this.bodyPivot.rotation.set(r.pitch, 0, r.roll);
          this.bodyPivot.position.y = Math.abs(Math.sin(r.pitch)) * 0.065 * this.scale;
          this.ragdollSettled = true;
          if (this._flashing) {
            this._flashing = false;
            if (this.headMesh) this.headMesh.material = this.faceMat;
            if (this.torsoMesh) this.torsoMesh.material = this._torsoBaseMat;
          }
        }
      }
      return;
    }

    // Smooth angular turning (eliminates snappy robotic yaw!)
    let dy = this.yaw - this.smoothYaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.smoothYaw += dy * (1 - Math.exp(-9.5 * dt));

    // Apply NMRiH shove knockback glide if staggered
    if (this.staggerTimer > 0) {
      this.staggerTimer = Math.max(0, this.staggerTimer - dt);
      const nx = this.pos.x + this.staggerVel.x * dt;
      const nz = this.pos.z + this.staggerVel.z * dt;
      if (world) world.resolveMovement(this.pos, nx, nz, 0.42, this.pos.y);
      else { this.pos.x = nx; this.pos.z = nz; }
      const damp = Math.exp(-5.5 * dt);
      this.staggerVel.x *= damp;
      this.staggerVel.z *= damp;
    }

    if (world && typeof world.getGroundY === 'function') {
      const gy = world.getGroundY(this.pos.x, this.pos.z);
      const inHouse = typeof world.getHouseAt === 'function' ? Boolean(world.getHouseAt(this.pos.x, this.pos.z)) : false;
      const targetY = inHouse ? Math.max(gy, 0.17) : gy;
      this.pos.y += (targetY - this.pos.y) * (1 - Math.exp(-14 * dt));
    }
    this.group.position.lerp(this.pos, 1 - Math.exp(-22 * dt));
    this.group.rotation.y = this.smoothYaw;

    // Advance attack animation timer
    if (this.attackAnim > 0) {
      this.attackAnim += dt / this.attackDuration;
      if (this.attackAnim >= 1.0) {
        this.attackAnim = 0;
        this.attackHitPending = false;
      }
    }

    // NMRiH Crowd Gait: eerie idle sway vs heavy limping shambler vs frantic hunched runner!
    const velMag = Math.hypot(this.velX || 0, this.velZ || 0);
    const isMoving = velMag > 0.28 || this.aiState === 'chase' || this.aiState === 'investigate';
    const moveScale = this.staggerTimer > 0 ? 0.3 : (isMoving ? 1.0 : 0.18);
    const animRate = this.isRunner
      ? (this.speed * 2.55)
      : (isMoving ? Math.max(2.1, this.speed * 2.0) : 1.15);
    this.animPhase += dt * animRate * (this.staggerTimer > 0 ? 0.35 : 1.0);
    const stride = Math.sin(this.animPhase);

    // Leg stride: runners pump hard; shamblers drag their limp leg asymmetrically!
    if (this.isRunner) {
      this.legL.rotation.x = stride * 0.86 * moveScale;
      this.legR.rotation.x = -stride * 0.86 * moveScale;
    } else {
      const dragL = this.limpSide < 0 ? (0.48 - this.limpStrength * 0.16) : 0.56;
      const dragR = this.limpSide > 0 ? (0.48 - this.limpStrength * 0.16) : 0.56;
      this.legL.rotation.x = stride * dragL * moveScale;
      this.legR.rotation.x = -stride * dragR * moveScale;
    }

    // Smoothly lift outstretched zombie arms when closing in on a player (NMRiH shambling reach!)
    const reachDist = this.isRunner ? 8.5 : 6.2;
    const targetReach = distToPlayer < reachDist && this.staggerTimer <= 0 ? Math.min(1, (reachDist - distToPlayer) / 3.4) : 0;
    this.reachBlend += (targetReach - this.reachBlend) * (1 - Math.exp(-6.0 * dt));

    // Base arm & torso pose (limping shambler vs hunched sprinting runner!)
    let armLX, armRX, armLZ, armRZ, elbowLX, elbowRX, bodyPitch, bodyYaw, bodyRoll, headPitch;
    if (this.isRunner && isMoving) {
      // Frantic hunched sprint — forward lean, bent elbows pumping fast, reaching claws when close!
      armLX = 0.24 + this.reachBlend * 0.68 + Math.cos(this.animPhase) * (0.68 - this.reachBlend * 0.24);
      armRX = 0.24 + this.reachBlend * 0.72 - Math.cos(this.animPhase) * (0.68 - this.reachBlend * 0.24);
      armLZ = -0.14 - this.reachBlend * 0.08 + Math.sin(time * 5.2 + this.animPhase * 0.5) * 0.09;
      armRZ = 0.14 + this.reachBlend * 0.08 - Math.sin(time * 5.6 + this.animPhase * 0.5) * 0.09;
      elbowLX = 0.62 - this.reachBlend * 0.34;
      elbowRX = 0.62 - this.reachBlend * 0.34;
      bodyPitch = 0.28 + this.reachBlend * 0.12 + Math.abs(stride) * 0.08;
      bodyYaw = Math.sin(this.animPhase) * 0.13;
      bodyRoll = Math.cos(this.animPhase) * 0.07;
      headPitch = -0.14 + Math.abs(stride) * 0.06;
    } else {
      // Classic NMRiH Shambler — heavy side-to-side lurch, drooping shoulder, outstretched groaning arms!
      const limp = this.limpStrength || 0.75;
      const shamReach = Math.max(this.reachBlend, isMoving ? 0.28 : 0.12);
      armLX = shamReach * 0.62 + Math.cos(this.animPhase) * (0.28 - shamReach * 0.10) * moveScale;
      armRX = shamReach * 0.66 - Math.cos(this.animPhase) * (0.28 - shamReach * 0.10) * moveScale;
      armLZ = -0.05 - shamReach * 0.08 + Math.sin(time * 2.1 + this.animPhase * 0.5) * 0.09;
      armRZ = 0.05 + shamReach * 0.08 - Math.sin(time * 2.4 + this.animPhase * 0.5) * 0.09;
      elbowLX = shamReach * 0.22;
      elbowRX = shamReach * 0.22;
      bodyPitch = 0.10 + shamReach * 0.10 + Math.abs(stride) * 0.05 * moveScale;
      bodyYaw = Math.sin(this.animPhase) * (0.10 + limp * 0.04) * moveScale;
      bodyRoll = (Math.cos(this.animPhase) * (0.09 + limp * 0.06) + this.limpSide * 0.05 * limp) * (isMoving ? 1.0 : 0.55);
      headPitch = 0.08 + Math.sin(time * 1.7 + this.animPhase * 0.4) * 0.06;
    }

    // 3-PHASE VISCERAL ARM ATTACK ANIMATION (Wind-up -> Violent Swipe/Grab -> Follow-through!)
    if (this.attackAnim > 0) {
      const p = this.attackAnim;
      let swing = 0; // +1 at peak wind-up, -1 at full downward/forward follow-through
      let lunge = 0;
      if (p < 0.28) {
        const k = p / 0.28;
        const e = k * k * (3 - 2 * k); // smoothstep wind-up
        swing = e;
        lunge = -e * 0.45;
      } else if (p < 0.58) {
        const k = (p - 0.28) / 0.30;
        const e = 1 - Math.pow(1 - k, 3); // snappy whip-down strike!
        swing = 1.0 - e * 2.0;
        lunge = -0.45 + e * 1.45;
      } else {
        const k = (p - 0.58) / 0.42;
        const e = k * k * (3 - 2 * k); // smooth recovery
        swing = -1.0 * (1 - e);
        lunge = 1.0 * (1 - e);
      }

      if (this.attackStyle === 0) {
        // Style 0: Vicious Right Overhead Claw Slash across the screen!
        armRX = 0.55 + swing * 1.08;          // lifts high (+1.63) -> whips down (-0.53)
        armRZ = 0.22 + swing * 0.45 - Math.max(0, lunge) * 0.65; // sweeps diagonally across chest!
        elbowRX = swing > 0 ? swing * 0.55 : -0.28 * Math.max(0, lunge);
        armLX = 0.35 - swing * 0.28;          // off-hand counter-balances
        bodyYaw = swing * 0.36 - Math.max(0, lunge) * 0.32;
        bodyPitch = 0.10 + lunge * 0.28;
        headPitch = lunge * 0.24;
      } else if (this.attackStyle === 1) {
        // Style 1: Heavy Left Cross-Hook Claw Swipe!
        armLX = 0.55 + swing * 1.08;
        armLZ = -0.22 - swing * 0.45 + Math.max(0, lunge) * 0.65;
        elbowLX = swing > 0 ? swing * 0.55 : -0.28 * Math.max(0, lunge);
        armRX = 0.35 - swing * 0.28;
        bodyYaw = -swing * 0.36 + Math.max(0, lunge) * 0.32;
        bodyPitch = 0.10 + lunge * 0.28;
        headPitch = lunge * 0.24;
      } else {
        // Style 2: NMRiH Double-Arm Lunge & Grab / Bite!
        armLX = 0.72 + swing * 0.78;
        armRX = 0.72 + swing * 0.78;
        armLZ = -0.14 - swing * 0.48 + Math.max(0, lunge) * 0.44;
        armRZ = 0.14 + swing * 0.48 - Math.max(0, lunge) * 0.44;
        elbowLX = 0.25 + swing * 0.42;
        elbowRX = 0.25 + swing * 0.42;
        bodyPitch = 0.08 + lunge * 0.36;
        headPitch = -swing * 0.22 + Math.max(0, lunge) * 0.34;
      }
    } else if (this.staggerTimer > 0) {
      // NMRiH Shove Recoil: reels backward with arms flung wide defensively!
      const st = Math.min(1, this.staggerTimer / 0.55);
      bodyPitch = -0.34 * st;
      bodyRoll = Math.sin(this.staggerTimer * 12) * 0.14 * st;
      armLX = 0.85 * st;
      armRX = 0.85 * st;
      armLZ = -0.68 * st;
      armRZ = 0.68 * st;
      elbowLX = 0.45 * st;
      elbowRX = 0.45 * st;
      headPitch = -0.38 * st;
    }

    // Exponentially damp limb angles so every transition (shamble -> reach -> slash -> stagger) is buttery smooth!
    const poseK = 1 - Math.exp(-18 * dt);
    this.armL.rotation.x += (armLX - this.armL.rotation.x) * poseK;
    this.armL.rotation.z += (armLZ - this.armL.rotation.z) * poseK;
    this.armR.rotation.x += (armRX - this.armR.rotation.x) * poseK;
    this.armR.rotation.z += (armRZ - this.armR.rotation.z) * poseK;
    if (this.armL.userData.elbow) this.armL.userData.elbow.rotation.x += (elbowLX - this.armL.userData.elbow.rotation.x) * poseK;
    if (this.armR.userData.elbow) this.armR.userData.elbow.rotation.x += (elbowRX - this.armR.userData.elbow.rotation.x) * poseK;

    this.bodyPivot.rotation.x += (bodyPitch - this.bodyPivot.rotation.x) * poseK;
    this.bodyPivot.rotation.y += (bodyYaw - this.bodyPivot.rotation.y) * poseK;
    this.bodyPivot.rotation.z += (bodyRoll - this.bodyPivot.rotation.z) * poseK;

    const spasmRate = this.type === 'twitcher' ? 38 : this.type === 'screamer' ? 28 : 21;
    const closeCreep = distToPlayer < 11 ? (1 - distToPlayer / 11) : 0;
    const spasmThresh = (this.type === 'twitcher' ? 0.56 : 0.84) - closeCreep * 0.14;
    const twitch = Math.sin(time * spasmRate + this.animPhase) > spasmThresh ? (Math.random() - 0.5) * (0.72 + closeCreep * 0.45) : 0;
    const eerieTilt = 0.28 * Math.sin(time * 2.1 + this.animPhase * 0.3) + (closeCreep * 0.18 * Math.sin(time * 6.5));
    this.headGroup.rotation.x += (headPitch - this.headGroup.rotation.x) * poseK;
    this.headGroup.rotation.z += ((eerieTilt + twitch) - this.headGroup.rotation.z) * poseK;

    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      if (!this._flashing) {
        this._flashing = true;
        if (this.headMesh) this.headMesh.material = this._hitMat;
        if (this.torsoMesh) this.torsoMesh.material = this._hitMat;
      }
    } else if (this._flashing) {
      this._flashing = false;
      if (this.headMesh) this.headMesh.material = this.faceMat;
      if (this.torsoMesh) this.torsoMesh.material = this._torsoBaseMat;
    }
  }

  dispose() { this.scene.remove(this.group); }
}
