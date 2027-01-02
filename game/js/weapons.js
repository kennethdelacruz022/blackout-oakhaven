// BLACKOUT: OAKHAVEN — Realistic Multi-Stage FPS Reloads, Blowback Shooting, Brass Shells, Dual-Beam Flashlight & Gore FX

import * as THREE from './vendor/three.module.min.js';
import { WEAPONS } from './config.js';

export class WeaponSystem {
  constructor(scene, camera, textures) {
    this.scene = scene;
    this.camera = camera;
    this.textures = textures;

    this.unlocked = {
      knife: true,
      pistol: true,
      revolver: false,
      shotgun: false,
      spas12: false,
      smg: false,
      rifle: false,
      m4a1: false,
      m249: false,
      sniper: false
    };
    this.models = {};
    this.haptics = true;
    this.ammo = {};
    this.resetInventory(false);

    this.currentId = 'pistol';
    this.visualId = 'pistol';
    this.switchPhase = 'idle';
    this.switchProgress = 0;
    this.switchLowerDur = 0.125;
    this.switchRaiseDur = 0.26;
    this.audio = null;
    this.fireCooldown = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.ads = false;
    this.adsLerp = 0;
    this.sprintLerp = 0;

    // Realistic layered recoil & blowback state
    this.recoilOffset = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.recoilRoll = 0;
    this.slideKick = 0;
    this.cameraKick = 0;
    this.fovKick = 0;
    this.knifeSwing = 0;
    this.shoveAnim = 0;
    this.smoothSpeed = 0;
    this.smoothBobX = 0;
    this.smoothBobY = 0;
    this.smoothBobRoll = 0;
    this.smoothFlX = 0;
    this.smoothFlY = 0;
    this._sprintLatched = false;
    this.muzzleTimer = 0;
    this.swayX = 0;
    this.swayY = 0;

    // Flashlight state (with smooth hand inertia lag!)
    this.flashlightOn = true;
    this.flashlightFlicker = 1.0;
    this.flLagX = 0;
    this.flLagY = 0;

    this.rig = new THREE.Group();
    this.camera.add(this.rig);

    this._buildViewmodels();
    this._buildDualBeamFlashlight();
    this._buildMuzzleShellsAndGore();
    this.equip('pistol', true);
  }

  resetInventory(doEquip = true) {
    this.unlocked = {
      knife: true,
      fireaxe: false,
      pistol: true,
      deagle: false,
      revolver: false,
      shotgun: false,
      spas12: false,
      smg: false,
      ump45: false,
      vector: false,
      rifle: false,
      m4a1: false,
      scar: false,
      m249: false,
      sniper: false,
      barrett: false
    };
    this.ammo = {};
    for (const [id, w] of Object.entries(WEAPONS)) {
      this.ammo[id] = { mag: w.magSize || 0, reserve: w.startReserve || 0 };
    }
    this.reloading = false;
    this.reloadTimer = 0;
    this.ads = false;
    this.switchPhase = 'idle';
    this.switchProgress = 0;
    if (doEquip) this.equip('pistol', true);
  }

  _buildViewmodels() {
    const t = this.textures;
    const gs = t.gunSteel || t.gunmetal;
    const gp = t.gunPolymer || t.fabric;
    const gw = t.gunWood || t.woodExt;

    const gunMetal = new THREE.MeshStandardMaterial({
      map: gs.map, normalMap: gs.normalMap, roughnessMap: gs.roughnessMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      color: 0x76808c, roughness: 0.38, metalness: 0.88, envMapIntensity: 1.55
    });
    const darkSteel = new THREE.MeshStandardMaterial({
      map: gs.map, normalMap: gs.normalMap, roughnessMap: gs.roughnessMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      color: 0x424a52, roughness: 0.44, metalness: 0.86, envMapIntensity: 1.35
    });
    const chromeSteel = new THREE.MeshStandardMaterial({
      map: gs.map, normalMap: gs.normalMap,
      color: 0xc4ced8, roughness: 0.18, metalness: 0.96, envMapIntensity: 1.85
    });
    const polymer = new THREE.MeshStandardMaterial({
      map: gp.map, normalMap: gp.normalMap, roughnessMap: gp.roughnessMap,
      normalScale: new THREE.Vector2(1.5, 1.5),
      color: 0x2a2e34, roughness: 0.82, metalness: 0.08, envMapIntensity: 0.36
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      map: gp.map, normalMap: gp.normalMap,
      color: 0x141618, roughness: 0.94, metalness: 0.02, envMapIntensity: 0.14
    });
    const walnut = new THREE.MeshStandardMaterial({
      map: gw.map, normalMap: gw.normalMap, roughnessMap: gw.roughnessMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      color: 0x5c3720, roughness: 0.64, metalness: 0.05, envMapIntensity: 0.38
    });
    const bakelite = new THREE.MeshStandardMaterial({
      map: gw.map, normalMap: gw.normalMap,
      color: 0x562614, roughness: 0.52, metalness: 0.08, envMapIntensity: 0.42
    });
    const shellRed = new THREE.MeshStandardMaterial({
      color: 0x5e0e0d, roughness: 0.56, metalness: 0.06, envMapIntensity: 0.25
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0x947430, roughness: 0.38, metalness: 0.88, envMapIntensity: 1.05
    });
    const bladeSteel = new THREE.MeshStandardMaterial({
      map: gs.map, normalMap: gs.normalMap,
      color: 0xbac4ce, roughness: 0.22, metalness: 0.95, envMapIntensity: 1.55
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      map: t.tacUniform ? t.tacUniform.map : t.fabric.map,
      normalMap: t.tacUniform ? t.tacUniform.normalMap : t.fabric.normalMap,
      roughnessMap: t.tacUniform ? t.tacUniform.roughnessMap : undefined,
      normalScale: new THREE.Vector2(1.45, 1.45),
      color: 0x161a18, roughness: 0.98, metalness: 0.0, envMapIntensity: 0.06
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      map: t.tacVest ? t.tacVest.map : t.fabric.map,
      normalMap: t.tacVest ? t.tacVest.normalMap : t.fabric.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      color: 0x141619, roughness: 0.94, metalness: 0.02, envMapIntensity: 0.08
    });
    const knuckleMat = new THREE.MeshStandardMaterial({
      map: t.fabric.map, normalMap: t.fabric.normalMap,
      color: 0x15171a, roughness: 0.68, metalness: 0.10, envMapIntensity: 0.22
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      map: t.fabric.map, normalMap: t.fabric.normalMap,
      color: 0x16181a, roughness: 0.93, metalness: 0.02, envMapIntensity: 0.14
    });
    const watchDialMat = new THREE.MeshStandardMaterial({
      color: 0x0c1412, emissive: 0x16422a, emissiveIntensity: 0.7, roughness: 0.25, metalness: 0.2
    });
    const opticGlass = new THREE.MeshStandardMaterial({
      color: 0x1e4c6b, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.34
    });
    const sightGlow = new THREE.MeshBasicMaterial({ color: 0x3dff7a });
    const redDotMat = new THREE.MeshBasicMaterial({ color: 0xff2820 });

    // Anatomically tapered combat sleeve along +Y: wider elbow at -0.19, slim wrist cuff at +0.19 (length 0.38m)
    const sleeveLen = 0.38;
    const sleevePts = [];
    for (let i = 0; i <= 16; i++) {
      const f = i / 16; // 0 = elbow/upper forearm, 1 = wrist
      const y = -sleeveLen * 0.5 + f * sleeveLen;
      let r = 0.058 - f * 0.021; // tapers naturally from muscular forearm (5.8cm) to wrist (3.7cm)
      r += Math.sin(f * Math.PI * 5.5) * 0.0020; // subtle rolled/creased jacket fabric folds
      if (f > 0.90) r += 0.0022; // crisp cuff hem
      sleevePts.push(new THREE.Vector2(r, y));
    }
    const sleeveGeo = new THREE.LatheGeometry(sleevePts, 18);
    sleeveGeo.computeVertexNormals();

    // Organic sculpted gloved palm
    const palmGeo = new THREE.SphereGeometry(0.036, 14, 12);
    const pPos = palmGeo.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      let x = pPos.getX(i), y = pPos.getY(i), z = pPos.getZ(i);
      x *= 0.86;
      y *= 0.58;
      z *= 1.16;
      pPos.setXYZ(i, x, y, z);
    }
    palmGeo.computeVertexNormals();

    const knuckleGeo = new THREE.CapsuleGeometry(0.0078, 0.034, 6, 10);
    const fingerSegGeo = new THREE.CapsuleGeometry(0.0068, 0.019, 6, 8);
    const fingerTipGeo = new THREE.CapsuleGeometry(0.0060, 0.016, 6, 8);
    const thumbBaseGeo = new THREE.CapsuleGeometry(0.0086, 0.022, 6, 8);
    const thumbTipGeo = new THREE.CapsuleGeometry(0.0074, 0.018, 6, 8);
    const cuffGeo = new THREE.CylinderGeometry(0.034, 0.039, 0.052, 16);
    const strapGeo = new THREE.CylinderGeometry(0.0365, 0.0375, 0.015, 16);
    const UP_AXIS = new THREE.Vector3(0, 1, 0);

    // Helper: aligns sleeve, wrist cuff, strap & watch EXACTLY along the vector from elbow -> wrist!
    const attachForearm = (parent, wristPt, elbowPt, isLeft) => {
      const dir = new THREE.Vector3().subVectors(wristPt, elbowPt);
      const len = dir.length();
      const unit = dir.clone().normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(UP_AXIS, unit);

      const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
      sleeve.position.copy(elbowPt).addScaledVector(unit, len * 0.46);
      sleeve.quaternion.copy(q);
      sleeve.scale.set(1, (len * 0.94) / sleeveLen, 1);
      parent.add(sleeve);

      const cuff = new THREE.Mesh(cuffGeo, cuffMat);
      cuff.position.copy(wristPt).addScaledVector(unit, -0.020);
      cuff.quaternion.copy(q);
      parent.add(cuff);

      const strap = new THREE.Mesh(strapGeo, knuckleMat);
      strap.position.copy(wristPt).addScaledVector(unit, -0.016);
      strap.quaternion.copy(q);
      parent.add(strap);

      if (isLeft) {
        // Matte tactical field watch sitting cleanly on the top-outer face of the left wrist
        const wCase = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0165, 0.0085, 14), knuckleMat);
        wCase.position.copy(wristPt).addScaledVector(unit, -0.032).add(new THREE.Vector3(-0.022, 0.022, 0.0));
        wCase.rotation.set(0.35, 0.15, 0.62);
        const wDial = new THREE.Mesh(new THREE.CircleGeometry(0.012, 14), watchDialMat);
        wDial.position.y = 0.0046;
        wDial.rotation.x = -Math.PI / 2;
        wCase.add(wDial);
        parent.add(wCase);
      }
    };

    // Helper: realistic curved 2-segment finger wrapping around a grip/handguard
    const makeWrappedFinger = (px, py, pz, rx, ry, rz, curl, scale = 1.0) => {
      const fGrp = new THREE.Group();
      fGrp.position.set(px, py, pz);
      fGrp.rotation.set(rx, ry, rz);
      const p1 = new THREE.Mesh(fingerSegGeo, gloveMat);
      p1.rotation.x = Math.PI / 2;
      p1.scale.y = scale;
      p1.position.set(0, 0, -0.011 * scale);
      const p2 = new THREE.Mesh(fingerTipGeo, gloveMat);
      p2.rotation.x = Math.PI / 2 + curl;
      p2.scale.y = scale;
      p2.position.set(0, -Math.sin(curl) * 0.011 * scale, (-0.021 - Math.cos(curl) * 0.008) * scale);
      fGrp.add(p1, p2);
      return fGrp;
    };

    // Anatomically posed gloved hand + shoulder-aligned tactical arm
    // pose: 'rifle_right' | 'pistol_right' | 'pistol_left' | 'forend_left' | 'knife_right' | 'torch_left'
    const makeArm = (hx, hy, hz, isLeft = false, pose = null) => {
      const grp = new THREE.Group();
      const mode = pose || (isLeft ? 'forend_left' : 'rifle_right');

      if (mode === 'rifle_right' || mode === 'pistol_right') {
        // RIGHT FIRING HAND: wraps around the right side & backstrap of pistol grip, index on trigger!
        const palm = new THREE.Mesh(palmGeo, gloveMat);
        palm.position.set(0.018, 0.002, 0.010);
        palm.rotation.set(0.18, 0.15, -1.28); // palm pressed vertically onto right side of grip
        grp.add(palm);

        const knuck = new THREE.Mesh(knuckleGeo, knuckleMat);
        knuck.position.set(0.026, 0.004, -0.018);
        knuck.rotation.set(0.18, 0.12, -0.08);
        grp.add(knuck);

        // Extended index trigger finger reaching smoothly along right side of frame into trigger guard!
        const trigBase = new THREE.Mesh(fingerSegGeo, gloveMat);
        trigBase.rotation.set(Math.PI / 2 - 0.10, 0, 0.14);
        trigBase.position.set(0.020, 0.024, -0.032);
        const trigTip = new THREE.Mesh(fingerTipGeo, gloveMat);
        trigTip.rotation.set(Math.PI / 2, 0, 0.72); // curves inward onto the trigger face!
        trigTip.position.set(0.010, 0.025, -0.050);
        grp.add(trigBase, trigTip);

        // Middle, ring & pinky tightly curled horizontally around the front of the grip
        const gripYs = [0.006, -0.011, -0.027];
        const gripSc = [1.04, 0.96, 0.84];
        for (let i = 0; i < 3; i++) {
          const f = new THREE.Group();
          f.position.set(0.022, gripYs[i], -0.020 + i * 0.004);
          f.rotation.set(0.10, 0.88, -0.08); // wraps across front of grip toward -X
          const s1 = new THREE.Mesh(fingerSegGeo, gloveMat);
          s1.rotation.x = Math.PI / 2; s1.scale.y = gripSc[i]; s1.position.set(0, 0, -0.012);
          const s2 = new THREE.Mesh(fingerTipGeo, gloveMat);
          s2.rotation.set(Math.PI / 2, 0.85, 0); s2.scale.y = gripSc[i]; s2.position.set(-0.012, 0, -0.020);
          f.add(s1, s2);
          grp.add(f);
        }

        // Right thumb wrapping cleanly over the LEFT side of the grip tang/beavertail!
        const th1 = new THREE.Mesh(thumbBaseGeo, gloveMat);
        th1.position.set(-0.012, 0.024, 0.004);
        th1.rotation.set(0.75, -0.45, 0.65);
        const th2 = new THREE.Mesh(thumbTipGeo, gloveMat);
        th2.position.set(-0.020, 0.022, -0.016);
        th2.rotation.set(1.28, -0.18, 0.25);
        grp.add(th1, th2);

        const wristPt = new THREE.Vector3(0.026, -0.018, 0.056);
        const elbowPt = mode === 'pistol_right'
          ? new THREE.Vector3(0.18, -0.22, 0.36)
          : new THREE.Vector3(0.16, -0.21, 0.38);
        attachForearm(grp, wristPt, elbowPt, false);
      } else if (mode === 'pistol_left') {
        // LEFT TWO-HANDED PISTOL SUPPORT HAND (Thumbs-forward Weaver/Isosceles grip!)
        const palm = new THREE.Mesh(palmGeo, gloveMat);
        palm.position.set(-0.024, -0.004, -0.002);
        palm.rotation.set(0.15, -0.12, 1.32); // pressed squarely onto left side of grip
        grp.add(palm);

        const knuck = new THREE.Mesh(knuckleGeo, knuckleMat);
        knuck.position.set(-0.028, -0.006, -0.028);
        knuck.rotation.set(0.15, -0.15, 0.08);
        grp.add(knuck);

        // 4 left support fingers wrapping tightly over the front of the right hand's fingers
        for (let i = 0; i < 4; i++) {
          const f = new THREE.Group();
          f.position.set(-0.024, 0.012 - i * 0.0145, -0.032 + i * 0.003);
          f.rotation.set(0.08, -0.98, 0.06);
          const s1 = new THREE.Mesh(fingerSegGeo, gloveMat);
          s1.rotation.x = Math.PI / 2; s1.position.set(0, 0, -0.013);
          const s2 = new THREE.Mesh(fingerTipGeo, gloveMat);
          s2.rotation.set(Math.PI / 2, -0.75, 0); s2.position.set(0.012, 0, -0.022);
          f.add(s1, s2);
          grp.add(f);
        }

        // Left thumb pointing straight forward along the left side of the pistol frame!
        const th1 = new THREE.Mesh(thumbBaseGeo, gloveMat);
        th1.position.set(-0.022, 0.026, -0.028);
        th1.rotation.set(1.42, 0.10, -0.15);
        const th2 = new THREE.Mesh(thumbTipGeo, gloveMat);
        th2.position.set(-0.020, 0.032, -0.056);
        th2.rotation.set(1.52, 0.06, -0.08);
        grp.add(th1, th2);

        attachForearm(grp, new THREE.Vector3(-0.038, -0.024, 0.044), new THREE.Vector3(-0.27, -0.22, 0.35), true);
      } else if (mode === 'forend_left') {
        // LEFT LONG-GUN SUPPORT HAND: palm cupped UNDER handguard/pump, fingers curling UP right side, thumb C-clamped on left!
        const palm = new THREE.Mesh(palmGeo, gloveMat);
        palm.position.set(-0.008, -0.016, 0.004);
        palm.rotation.set(-0.12, 0.14, 0.58); // cupped upward cradling the bottom-left of handguard/pump
        grp.add(palm);

        const knuck = new THREE.Mesh(knuckleGeo, knuckleMat);
        knuck.position.set(-0.024, -0.010, -0.012);
        knuck.rotation.set(0.18, 1.35, 0.38);
        grp.add(knuck);

        // 4 fingers curling UP cleanly around the RIGHT underside of the forend/pump!
        for (let i = 0; i < 4; i++) {
          const fz = -0.028 + i * 0.0165;
          const sc = i === 1 ? 1.06 : (i === 3 ? 0.86 : 0.98);
          const f = new THREE.Group();
          f.position.set(0.014, -0.018, fz);
          f.rotation.set(0, 0, 0.62); // sweeps up right side of forend
          const s1 = new THREE.Mesh(fingerSegGeo, gloveMat);
          s1.rotation.z = Math.PI / 2 - 0.35; s1.scale.y = sc; s1.position.set(0.010, 0.006, 0);
          const s2 = new THREE.Mesh(fingerTipGeo, gloveMat);
          s2.rotation.z = 0.25; s2.scale.y = sc; s2.position.set(0.015, 0.022, 0);
          f.add(s1, s2);
          grp.add(f);
        }

        // Left thumb gripping UP along the left side of the handguard/pump (classic modern tactical C-clamp!)
        const th1 = new THREE.Mesh(thumbBaseGeo, gloveMat);
        th1.position.set(-0.024, 0.008, -0.014);
        th1.rotation.set(0.88, 0.22, -0.22);
        const th2 = new THREE.Mesh(thumbTipGeo, gloveMat);
        th2.position.set(-0.023, 0.022, -0.036);
        th2.rotation.set(1.28, 0.18, -0.18);
        grp.add(th1, th2);

        attachForearm(grp, new THREE.Vector3(-0.034, -0.034, 0.056), new THREE.Vector3(-0.26, -0.23, 0.42), true);
      } else if (mode === 'knife_right') {
        // RIGHT KNIFE COMBAT GRIP: tight clenched fist around the ribbed handle, thumb locked over guard!
        const palm = new THREE.Mesh(palmGeo, gloveMat);
        palm.position.set(0.016, -0.002, 0.004);
        palm.rotation.set(0.22, 0.12, -1.22);
        grp.add(palm);

        const knuck = new THREE.Mesh(knuckleGeo, knuckleMat);
        knuck.position.set(0.024, 0.006, -0.018);
        knuck.rotation.set(0.2, 0.1, -0.1);
        grp.add(knuck);

        for (let i = 0; i < 4; i++) {
          grp.add(makeWrappedFinger(0.016, 0.012 - i * 0.013, -0.016, 0.12, 0.92, -0.1, 0.92, i === 3 ? 0.85 : 1.0));
        }

        const th1 = new THREE.Mesh(thumbBaseGeo, gloveMat);
        th1.position.set(-0.012, 0.024, -0.008);
        th1.rotation.set(1.05, -0.35, 0.42);
        grp.add(th1);

        attachForearm(grp, new THREE.Vector3(0.026, -0.018, 0.058), new THREE.Vector3(0.20, -0.21, 0.36), false);
      } else if (mode === 'torch_left') {
        // LEFT HAND HOLDING FLASHLIGHT (shown ONLY when wielding the M9 Bayonet knife!)
        const palm = new THREE.Mesh(palmGeo, gloveMat);
        palm.position.set(-0.012, -0.010, 0.006);
        palm.rotation.set(-0.1, 0.15, 0.88);
        grp.add(palm);
        for (let i = 0; i < 4; i++) {
          grp.add(makeWrappedFinger(0.008, -0.014, -0.022 + i * 0.015, 0.1, -1.15, 0.45, 0.95, 0.94));
        }
        const th1 = new THREE.Mesh(thumbBaseGeo, gloveMat);
        th1.position.set(-0.016, 0.016, -0.006);
        th1.rotation.set(1.18, 0.2, -0.25);
        grp.add(th1);
        attachForearm(grp, new THREE.Vector3(-0.028, -0.026, 0.056), new THREE.Vector3(-0.22, -0.22, 0.38), true);
      }

      grp.position.set(hx, hy, hz);
      grp.userData.basePos = grp.position.clone();
      return grp;
    };

    // Helper: extrude a 2D (forward = u -> -z, up = v -> +y) weapon profile along width X with chamfered bevels!
    const makeProfile = (pts, width, mat, bevel = 0.0028) => {
      const sh = new THREE.Shape();
      sh.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
      sh.closePath();
      const innerW = Math.max(0.002, width - bevel * 2);
      const geo = new THREE.ExtrudeGeometry(sh, {
        depth: innerW, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2
      });
      geo.translate(0, 0, -innerW / 2);
      geo.rotateY(Math.PI / 2);
      geo.computeVertexNormals();
      return new THREE.Mesh(geo, mat);
    };

    const addPicatinnyRail = (parent, y, zStart, zEnd, width, mat) => {
      const len = Math.abs(zEnd - zStart);
      const midZ = (zStart + zEnd) * 0.5;
      const base = new THREE.Mesh(new THREE.BoxGeometry(width, 0.0055, len), mat);
      base.position.set(0, y, midZ);
      parent.add(base);
      const steps = Math.max(3, Math.floor(len / 0.014));
      for (let i = 0; i < steps; i++) {
        const tz = zStart + (zEnd - zStart) * ((i + 0.5) / steps);
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(width * 1.06, 0.0045, 0.0065), mat);
        tooth.position.set(0, y + 0.004, tz);
        parent.add(tooth);
      }
    };

    // SureFire-style rail-mounted tactical flashlight with cooling fins, offset clamp & reflector lens!
    const tacLensMat = new THREE.MeshBasicMaterial({ color: 0xfff5dc });
    const addWeaponLight = (parent, x, y, z) => {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.095, 14), darkSteel);
      body.rotation.x = Math.PI / 2;
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.012, 0.028, 14), gunMetal);
      head.rotation.x = Math.PI / 2; head.position.z = -0.056;
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.012, 12), tacLensMat);
      lens.position.z = -0.0705; lens.rotation.y = Math.PI;
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.011, 0.018, 12), rubberMat);
      tail.rotation.x = Math.PI / 2; tail.position.z = 0.054;
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.014, 0.026), darkSteel);
      clamp.position.set(x < 0 ? 0.014 : -0.014, 0, 0.006);
      grp.add(body, head, lens, tail, clamp);
      grp.position.set(x, y, z);
      parent.add(grp);
    };

    // Machined fire selector lever, takedown receiver pins & tactical sling swivel loop
    const addSideControls = (parent, sideX, pinZ1, pinZ2, selZ, selY) => {
      for (const pz of [pinZ1, pinZ2]) {
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.0038, Math.abs(sideX) * 2 + 0.005, 8), chromeSteel);
        pin.rotation.z = Math.PI / 2;
        pin.position.set(0, selY - 0.014, pz);
        parent.add(pin);
      }
      const sel = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.009, 0.028), gunMetal);
      sel.position.set(sideX, selY, selZ);
      sel.rotation.x = 0.28;
      parent.add(sel);
    };

    // =========================================================================
    // 1. M9 BAYONET COMBAT KNIFE (Sculpted Clip-Point Bowie Blade + Sawback + Ribbed Grip!)
    // =========================================================================
    const knife = new THREE.Group();
    const kBlade = makeProfile([
      [0.015, 0.006], [0.22, 0.007], [0.285, 0.016], [0.335, 0.032],
      [0.255, 0.042], [0.215, 0.044], [0.015, 0.044]
    ], 0.0075, bladeSteel, 0.0014);
    const kFuller = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.007, 0.165), darkSteel);
    kFuller.position.set(0, 0.031, -0.13);
    // Sawback spine teeth
    for (let i = 0; i < 9; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.0065, 0.005, 0.006), darkSteel);
      st.position.set(0, 0.0465, -0.055 - i * 0.014);
      st.rotation.x = 0.45;
      knife.add(st);
    }
    const kGuard = makeProfile([
      [-0.008, -0.012], [0.012, -0.012], [0.012, 0.062], [-0.008, 0.062]
    ], 0.022, darkSteel, 0.002);
    const kMuzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0032, 8, 14), darkSteel);
    kMuzzleRing.position.set(0, 0.056, -0.002);
    const kGripCore = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.125, 14), polymer);
    kGripCore.rotation.x = Math.PI / 2.08; kGripCore.scale.set(0.82, 1, 1.18); kGripCore.position.set(0, 0.014, 0.065);
    for (let r = 0; r < 6; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0028, 6, 14), rubberMat);
      rib.scale.set(0.84, 1.16, 1); rib.position.set(0, 0.017 - r * 0.002, 0.016 + r * 0.017);
      knife.add(rib);
    }
    const kPommel = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.024, 14), darkSteel);
    kPommel.rotation.x = Math.PI / 2.08; kPommel.scale.set(0.84, 1, 1.15); kPommel.position.set(0, 0.005, 0.135);
    knife.add(kBlade, kFuller, kGuard, kMuzzleRing, kGripCore, kPommel, makeArm(0, 0.014, 0.072, false, 'knife_right'));
    knife.userData.hipPos = new THREE.Vector3(0.24, -0.22, -0.34);
    knife.userData.adsPos = new THREE.Vector3(0.14, -0.16, -0.32);
    this.models.knife = knife;

    // =========================================================================
    // 2. BERETTA M9A3 TACTICAL 9MM PISTOL (Beveled Slide, Serrations, Ejection Port, Under-Rail!)
    // =========================================================================
    const pistol = new THREE.Group();
    const pSlideGrp = new THREE.Group();
    // Machined beveled slide profile (rear at z=+0.085, muzzle at z=-0.165)
    const pSlideMain = makeProfile([
      [-0.085, 0.009], [0.162, 0.009], [0.168, 0.020], [0.162, 0.052], [-0.078, 0.052], [-0.088, 0.036]
    ], 0.036, gunMetal, 0.0032);
    // Open-top M9 barrel hood & ejection port recess
    const pPort = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.022, 0.058), chromeSteel);
    pPort.position.set(0.002, 0.044, -0.032);
    // Rear slide cocking serrations (7 crisp machined grooves on both sides!)
    for (let s = 0; s < 7; s++) {
      const gz = 0.026 + s * 0.0072;
      const ser = new THREE.Mesh(new THREE.BoxGeometry(0.0385, 0.028, 0.0026), rubberMat);
      ser.position.set(0, 0.030, gz);
      ser.rotation.x = 0.16;
      pSlideGrp.add(ser);
    }
    // Novak-style rear sight housing + front blade + 3-dot tritium sights
    const pRearSightL = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.011, 0.016), darkSteel);
    pRearSightL.position.set(-0.011, 0.058, 0.072);
    const pRearSightR = pRearSightL.clone(); pRearSightR.position.x = 0.011;
    const pFrontPost = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.012, 0.014), darkSteel);
    pFrontPost.position.set(0, 0.058, -0.152);
    const pSightL = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 8), sightGlow);
    pSightL.position.set(-0.011, 0.059, 0.080);
    const pSightR = pSightL.clone(); pSightR.position.x = 0.011;
    const pSightF = pSightL.clone(); pSightF.position.set(0, 0.060, -0.145);
    pSlideGrp.add(pSlideMain, pPort, pRearSightL, pRearSightR, pFrontPost, pSightL, pSightR, pSightF);
    pSlideGrp.userData.baseZ = 0;

    // Sculpted alloy frame with dust cover, beaver-tail, trigger guard & stippled grip
    const pFrame = makeProfile([
      [-0.082, -0.014], [-0.015, -0.018], [0.158, -0.014], [0.162, 0.008],
      [-0.095, 0.008], [-0.104, 0.000], [-0.092, -0.012]
    ], 0.033, darkSteel, 0.0025);
    // Ergonomic angled grip + stippled side panels
    const pGrip = makeProfile([
      [-0.082, -0.008], [-0.025, -0.008], [-0.052, -0.118], [-0.108, -0.112]
    ], 0.032, darkSteel, 0.003);
    const pGripPanel = makeProfile([
      [-0.078, -0.018], [-0.034, -0.018], [-0.056, -0.104], [-0.098, -0.100]
    ], 0.036, polymer, 0.0022);
    // External hammer, squared tactical trigger guard & curved trigger
    const pHammer = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.009, 10), darkSteel);
    pHammer.rotation.z = Math.PI / 2; pHammer.position.set(0, 0.022, 0.088);
    const pGuard = makeProfile([
      [-0.025, -0.012], [0.048, -0.012], [0.042, -0.046], [-0.032, -0.046],
      [-0.032, -0.039], [0.035, -0.039], [0.039, -0.018], [-0.025, -0.018]
    ], 0.012, darkSteel, 0.0014);
    const pTrigger = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.022, 0.006), chromeSteel);
    pTrigger.position.set(0, -0.025, -0.006); pTrigger.rotation.x = -0.35;
    // Extended threaded barrel + compact under-rail tactical laser/light module
    const pBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0105, 0.082, 16), chromeSteel);
    pBarrel.rotation.x = Math.PI / 2; pBarrel.position.set(0, 0.035, -0.155);
    const pMuzzleBore = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0072, 0.012, 12), rubberMat);
    pMuzzleBore.rotation.x = Math.PI / 2; pMuzzleBore.position.set(0, 0.035, -0.194);
    const pTacLight = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0125, 0.072, 12), rubberMat);
    pTacLight.rotation.x = Math.PI / 2; pTacLight.position.set(0, -0.024, -0.112);

    // Detachable 3D steel magazine with polymer basepad
    const pMag = new THREE.Group();
    const pMagBody = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.112, 0.036), darkSteel);
    const pMagPad = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.015, 0.044), rubberMat);
    pMagPad.position.set(0, -0.06, -0.002);
    pMag.add(pMagBody, pMagPad);
    pMag.position.set(0, -0.066, 0.064); pMag.rotation.x = 0.24;
    pMag.userData.basePos = pMag.position.clone();

    const pLeftHand = makeArm(0, -0.062, 0.044, true, 'pistol_left');
    pistol.add(
      pSlideGrp, pFrame, pGrip, pGripPanel, pHammer, pGuard, pTrigger,
      pBarrel, pMuzzleBore, pTacLight, pMag, makeArm(0, -0.056, 0.048, false, 'pistol_right'), pLeftHand
    );
    pistol.userData.hipPos = new THREE.Vector3(0.19, -0.175, -0.37);
    pistol.userData.adsPos = new THREE.Vector3(0, -0.078, -0.34);
    pistol.userData.muzzleZ = -0.24;
    pistol.userData.slideMesh = pSlideGrp;
    pistol.userData.magMesh = pMag;
    pistol.userData.leftHand = pLeftHand;
    this.models.pistol = pistol;

    // =========================================================================
    // 3. REMINGTON M870 TACTICAL PUMP SHOTGUN (Ribbed Forend + 4-Shell Side Saddle + Vent Rib!)
    // =========================================================================
    const shotgun = new THREE.Group();
    const sRec = makeProfile([
      [-0.125, -0.028], [0.115, -0.028], [0.125, 0.042], [-0.095, 0.048], [-0.128, 0.028]
    ], 0.048, darkSteel, 0.0045);
    const sBoltPort = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.024, 0.078), chromeSteel);
    sBoltPort.position.set(0.024, 0.018, -0.028);
    addPicatinnyRail(shotgun, 0.048, 0.08, -0.09, 0.026, darkSteel);

    // Side-saddle carrier holding 4 realistic red 12-gauge shells with brass rims!
    const saddlePlate = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.046, 0.132), rubberMat);
    saddlePlate.position.set(-0.026, 0.01, -0.01);
    shotgun.add(saddlePlate);
    for (let sh = 0; sh < 4; sh++) {
      const sz = -0.056 + sh * 0.032;
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.048, 10), shellRed);
      hull.position.set(-0.032, 0.014, sz);
      const brass = new THREE.Mesh(new THREE.CylinderGeometry(0.0102, 0.0102, 0.014, 10), brassMat);
      brass.position.set(-0.032, 0.039, sz);
      shotgun.add(hull, brass);
    }

    const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0195, 0.64, 18), gunMetal);
    sBarrel.rotation.x = Math.PI / 2; sBarrel.position.set(0, 0.032, -0.44);
    const sHeatShield = new THREE.Mesh(new THREE.CylinderGeometry(0.0205, 0.0215, 0.42, 14, 1, false, -Math.PI * 0.65, Math.PI * 1.3), darkSteel);
    sHeatShield.rotation.x = Math.PI / 2; sHeatShield.position.set(0, 0.033, -0.35);
    const sTube = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.56, 14), darkSteel);
    sTube.rotation.x = Math.PI / 2; sTube.position.set(0, -0.004, -0.40);
    const sClamp = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.054, 0.022), darkSteel);
    sClamp.position.set(0, 0.014, -0.62);

    // Sculpted ribbed walnut pump forend (Group so pump rack moves all ribs together!)
    const sPump = new THREE.Group();
    const sPumpCore = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.026, 0.19, 14), walnut);
    sPumpCore.rotation.x = Math.PI / 2; sPumpCore.scale.set(0.95, 1, 1.08);
    sPump.add(sPumpCore);
    for (let r = -3; r <= 3; r++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0032, 6, 14), walnut);
      ring.position.set(0, 0, r * 0.022);
      sPump.add(ring);
    }
    sPump.position.set(0, -0.006, -0.38);

    // Contoured walnut shotgun stock + rubber buttpad + trigger guard
    const sStock = makeProfile([
      [-0.41, -0.088], [-0.21, -0.052], [-0.145, -0.048], [-0.118, -0.024],
      [-0.122, 0.024], [-0.165, 0.012], [-0.41, -0.008]
    ], 0.042, walnut, 0.005);
    const sButt = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.086, 0.022), rubberMat);
    sButt.position.set(0, -0.048, 0.418);
    const sGuard = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.004, 6, 12), darkSteel);
    sGuard.rotation.y = Math.PI / 2; sGuard.position.set(0, -0.044, 0.052);
    const sBeadPost = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.014, 0.018), darkSteel);
    sBeadPost.position.set(0, 0.052, -0.735);
    const sBead = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 8, 8), sightGlow);
    sBead.position.set(0, 0.060, -0.735);

    const sLeftHand = makeArm(0, -0.024, -0.37, true, 'forend_left');
    shotgun.add(
      sRec, sBoltPort, sBarrel, sHeatShield, sTube, sClamp, sPump, sStock, sButt, sGuard,
      sBeadPost, sBead, makeArm(0, -0.052, 0.114, false, 'rifle_right'), sLeftHand
    );
    shotgun.userData.hipPos = new THREE.Vector3(0.24, -0.22, -0.38);
    shotgun.userData.adsPos = new THREE.Vector3(0, -0.086, -0.28);
    shotgun.userData.muzzleZ = -0.78;
    shotgun.userData.pumpMesh = sPump;
    shotgun.userData.leftHand = sLeftHand;
    this.models.shotgun = shotgun;

    // =========================================================================
    // 4. H&K MP5A3 TACTICAL SMG (Curved Banana Mag + Cocking Tube + Hooded Reflex Optic!)
    // =========================================================================
    const smg = new THREE.Group();
    const mUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.023, 0.36, 16), darkSteel);
    mUpper.rotation.x = Math.PI / 2; mUpper.position.set(0, 0.026, -0.08);
    const mCockTube = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.24, 14), gunMetal);
    mCockTube.rotation.x = Math.PI / 2; mCockTube.position.set(0, 0.042, -0.32);
    const mLower = makeProfile([
      [-0.095, -0.032], [0.195, -0.032], [0.215, 0.018], [-0.095, 0.022]
    ], 0.040, polymer, 0.003);
    const mPort = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.016, 0.056), chromeSteel);
    mPort.position.set(0.021, 0.024, -0.08);
    addPicatinnyRail(smg, 0.049, 0.04, -0.19, 0.024, darkSteel);

    // Sculpted H&K tropical handguard + vertical foregrip stub
    const mHand = makeProfile([
      [0.21, -0.026], [0.41, -0.016], [0.415, 0.024], [0.21, 0.028]
    ], 0.042, polymer, 0.004);
    const mFrontSightHood = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0032, 8, 16), darkSteel);
    mFrontSightHood.position.set(0, 0.056, -0.425);
    // Suppressor with knurled collar
    const mSupp = new THREE.Mesh(new THREE.CylinderGeometry(0.0195, 0.0195, 0.23, 18), gunMetal);
    mSupp.rotation.x = Math.PI / 2; mSupp.position.set(0, 0.022, -0.54);
    const mSuppCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.028, 16), darkSteel);
    mSuppCollar.rotation.x = Math.PI / 2; mSuppCollar.position.set(0, 0.022, -0.43);

    // REAL CURVED 9MM MP5 BANANA MAGAZINE (ExtrudeGeometry arc!)
    const mMag = makeProfile([
      [-0.018, 0.01], [0.020, 0.01], [0.036, -0.095], [0.068, -0.198],
      [0.032, -0.208], [0.004, -0.105]
    ], 0.024, darkSteel, 0.0022);
    mMag.position.set(0, -0.025, -0.195);
    mMag.userData.basePos = mMag.position.clone();

    const mBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.006, 0.048, 10), chromeSteel);
    mBolt.rotation.z = Math.PI / 2 + 0.25; mBolt.position.set(-0.028, 0.046, -0.34);
    mBolt.userData.baseZ = -0.34;

    const mGrip = makeProfile([
      [-0.072, -0.024], [-0.022, -0.024], [-0.046, -0.126], [-0.092, -0.118]
    ], 0.030, polymer, 0.003);
    const mStockBarsL = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.24, 8), darkSteel);
    mStockBarsL.rotation.x = Math.PI / 2; mStockBarsL.position.set(-0.02, 0.006, 0.18);
    const mStockBarsR = mStockBarsL.clone(); mStockBarsR.position.x = 0.02;

    // Detailed Tactical Hooded Reflex Optic (EOTech / Aimpoint housing + dial + lens + red dot)
    const mOptBase = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.016, 0.072), darkSteel);
    mOptBase.position.set(0, 0.058, -0.07);
    const mOptHood = makeProfile([
      [-0.032, 0.064], [0.032, 0.064], [0.028, 0.104], [-0.028, 0.104]
    ], 0.044, darkSteel, 0.002);
    mOptHood.position.set(0, 0, -0.07);
    const mOptRing = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0042, 8, 18), darkSteel);
    mOptRing.position.set(0, 0.084, -0.07);
    const mOptLens = new THREE.Mesh(new THREE.CircleGeometry(0.018, 18), opticGlass);
    mOptLens.position.set(0, 0.084, -0.07);
    const mDot = new THREE.Mesh(new THREE.SphereGeometry(0.0026, 8, 8), redDotMat);
    mDot.position.set(0, 0.084, -0.07);
    const mOptDial = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 10), rubberMat);
    mOptDial.rotation.z = Math.PI / 2; mOptDial.position.set(0.025, 0.084, -0.07);

    const mLeftHand = makeArm(0, -0.016, -0.32, true, 'forend_left');
    smg.add(
      mUpper, mCockTube, mLower, mPort, mHand, mFrontSightHood, mSupp, mSuppCollar,
      mMag, mBolt, mGrip, mStockBarsL, mStockBarsR, mOptBase, mOptRing, mOptLens, mDot, mOptDial,
      makeArm(0, -0.064, 0.068, false, 'rifle_right'), mLeftHand
    );
    smg.userData.hipPos = new THREE.Vector3(0.23, -0.21, -0.36);
    smg.userData.adsPos = new THREE.Vector3(0, -0.084, -0.24);
    smg.userData.muzzleZ = -0.66;
    smg.userData.magMesh = mMag;
    smg.userData.slideMesh = mBolt;
    smg.userData.leftHand = mLeftHand;
    this.models.smg = smg;

    // =========================================================================
    // 5. AK-74M CARBINE (Stamped Receiver, Ribbed Dust Cover, Curved Bakelite Banana Mag, Laminate Handguard!)
    // =========================================================================
    const rifle = new THREE.Group();
    const rRec = makeProfile([
      [-0.125, -0.032], [0.215, -0.032], [0.215, 0.024], [-0.125, 0.028]
    ], 0.044, darkSteel, 0.0025);
    // Rounded ribbed stamped-steel dust cover
    const rDust = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.022, 0.29, 14, 1, false, -Math.PI * 0.55, Math.PI * 1.1), gunMetal);
    rDust.rotation.x = Math.PI / 2; rDust.position.set(0, 0.026, 0.018);
    for (let rib = 0; rib < 4; rib++) {
      const rr = new THREE.Mesh(new THREE.TorusGeometry(0.0215, 0.0018, 6, 12, Math.PI * 0.9), darkSteel);
      rr.rotation.z = -Math.PI * 0.45;
      rr.position.set(0, 0.026, -0.06 + rib * 0.045);
      rifle.add(rr);
    }
    // Reciprocating bolt carrier + curved charging handle
    const rBolt = new THREE.Group();
    const rBoltCarrier = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.018, 0.088), chromeSteel);
    const rBoltKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0065, 0.032, 10), chromeSteel);
    rBoltKnob.rotation.z = Math.PI / 2 - 0.18; rBoltKnob.position.set(0.016, 0.004, -0.024);
    rBolt.add(rBoltCarrier, rBoltKnob);
    rBolt.position.set(0.022, 0.020, -0.075);
    rBolt.userData.baseZ = -0.075;

    // Oiled Russian laminate upper + lower handguards with cooling slots
    const rHandLow = makeProfile([
      [0.215, -0.028], [0.42, -0.020], [0.425, 0.014], [0.215, 0.016]
    ], 0.044, walnut, 0.004);
    const rHandUp = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.018, 0.17, 14), walnut);
    rHandUp.rotation.x = Math.PI / 2; rHandUp.position.set(0, 0.036, -0.31);
    const rGasBlock = makeProfile([
      [0.42, 0.008], [0.485, 0.008], [0.462, 0.052], [0.42, 0.052]
    ], 0.024, darkSteel, 0.002);
    const rGasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.24, 12), darkSteel);
    rGasTube.rotation.x = Math.PI / 2; rGasTube.position.set(0, 0.041, -0.33);
    const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0125, 0.42, 16), gunMetal);
    rBarrel.rotation.x = Math.PI / 2; rBarrel.position.set(0, 0.016, -0.56);
    const rCleanRod = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.36, 8), darkSteel);
    rCleanRod.rotation.x = Math.PI / 2; rCleanRod.position.set(0, -0.004, -0.52);
    // Iconic AK-74M slotted muzzle brake & hooded front sight tower!
    const rBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.014, 0.082, 14), darkSteel);
    rBrake.rotation.x = Math.PI / 2; rBrake.position.set(0, 0.016, -0.77);
    const rSightTower = makeProfile([
      [0.645, 0.014], [0.695, 0.014], [0.682, 0.068], [0.660, 0.068]
    ], 0.016, darkSteel, 0.0015);
    const rRearSight = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.014, 0.048), darkSteel);
    rRearSight.position.set(0, 0.050, -0.175);
    const rPost = new THREE.Mesh(new THREE.SphereGeometry(0.003, 8, 8), sightGlow);
    rPost.position.set(0, 0.062, -0.67);

    // REAL CURVED 5.45MM BAKELITE BANANA MAGAZINE!
    const rMag = makeProfile([
      [-0.028, 0.015], [0.028, 0.015], [0.048, -0.095], [0.092, -0.215],
      [0.036, -0.228], [-0.004, -0.112]
    ], 0.028, bakelite, 0.0025);
    rMag.position.set(0, -0.026, -0.155);
    rMag.userData.basePos = rMag.position.clone();

    // Ergonomic AK grip + contoured laminate buttstock + steel buttplate
    const rGrip = makeProfile([
      [-0.092, -0.028], [-0.048, -0.028], [-0.076, -0.122], [-0.118, -0.112]
    ], 0.028, polymer, 0.003);
    const rStock = makeProfile([
      [-0.38, -0.095], [-0.122, -0.032], [-0.122, 0.024], [-0.38, -0.006]
    ], 0.038, walnut, 0.0045);
    const rButt = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.094, 0.016), darkSteel);
    rButt.position.set(0, -0.05, 0.386);

    const rLeftHand = makeArm(0, -0.020, -0.31, true, 'forend_left');
    rifle.add(
      rRec, rDust, rBolt, rHandLow, rHandUp, rGasBlock, rGasTube, rBarrel, rCleanRod,
      rBrake, rSightTower, rRearSight, rPost, rMag, rGrip, rStock, rButt,
      makeArm(0, -0.066, 0.084, false, 'rifle_right'), rLeftHand
    );
    rifle.userData.hipPos = new THREE.Vector3(0.24, -0.22, -0.36);
    rifle.userData.adsPos = new THREE.Vector3(0, -0.072, -0.26);
    rifle.userData.muzzleZ = -0.82;
    rifle.userData.magMesh = rMag;
    rifle.userData.slideMesh = rBolt;
    rifle.userData.leftHand = rLeftHand;
    this.models.rifle = rifle;

    // =========================================================================
    // 6. M24 SWS BOLT-ACTION SNIPER RIFLE (Contoured Stock, Scope Turrets, Rings & Folded Bipod!)
    // =========================================================================
    const sniper = new THREE.Group();
    // Contoured Monte Carlo rifle stock (cheekpiece, curved grip, tapered forend!)
    const nStock = makeProfile([
      [-0.42, -0.092], [-0.22, -0.056], [-0.155, -0.072], [-0.115, -0.066],
      [-0.085, -0.026], [0.40, -0.012], [0.42, 0.016], [-0.135, 0.018],
      [-0.22, 0.008], [-0.28, 0.026], [-0.42, 0.018]
    ], 0.044, walnut, 0.005);
    const nButt = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.114, 0.022), rubberMat);
    nButt.position.set(0, -0.037, 0.428);
    // Cylindrical steel receiver + free-floating heavy fluted barrel + target crown
    const nRec = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 16), darkSteel);
    nRec.rotation.x = Math.PI / 2; nRec.position.set(0, 0.026, -0.06);
    const nBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.0175, 0.66, 18), gunMetal);
    nBarrel.rotation.x = Math.PI / 2; nBarrel.position.set(0, 0.026, -0.50);
    const nCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0125, 0.022, 16), darkSteel);
    nCrown.rotation.x = Math.PI / 2; nCrown.position.set(0, 0.026, -0.835);
    addPicatinnyRail(sniper, 0.048, 0.03, -0.15, 0.024, darkSteel);

    // Animated cycling bolt with spherical bolt knob
    const nBolt = new THREE.Group();
    const nBoltStem = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.006, 0.052, 10), chromeSteel);
    nBoltStem.rotation.z = Math.PI / 2;
    const nBoltKnob = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 10, 10), darkSteel);
    nBoltKnob.position.set(0.030, -0.008, 0);
    nBolt.add(nBoltStem, nBoltKnob);
    nBolt.position.set(0.026, 0.024, -0.025);
    nBolt.userData.baseZ = -0.025;

    // High-detail Leupold-style Tactical Telescopic Scope (rings, turrets, ocular & objective bells!)
    const nScopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.28, 16), darkSteel);
    nScopeTube.rotation.x = Math.PI / 2; nScopeTube.position.set(0, 0.084, -0.11);
    const nScopeObj = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.018, 0.11, 18), gunMetal);
    nScopeObj.rotation.x = Math.PI / 2; nScopeObj.position.set(0, 0.084, -0.295);
    const nScopeOc = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.023, 0.075, 16), darkSteel);
    nScopeOc.rotation.x = Math.PI / 2; nScopeOc.position.set(0, 0.084, 0.058);
    const nElevTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.011, 0.022, 12), rubberMat);
    nElevTurret.position.set(0, 0.106, -0.11);
    const nWindTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.011, 0.022, 12), rubberMat);
    nWindTurret.rotation.z = Math.PI / 2; nWindTurret.position.set(0.022, 0.084, -0.11);
    for (const rz of [-0.03, -0.15]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.018, 14), darkSteel);
      ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.084, rz);
      const mount = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.034, 0.018), darkSteel);
      mount.position.set(0, 0.062, rz);
      sniper.add(ring, mount);
    }
    // Folded front tactical bipod legs
    for (const bx of [-0.022, 0.022]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.006, 0.22, 8), darkSteel);
      leg.rotation.x = Math.PI / 2; leg.position.set(bx, -0.026, -0.49);
      sniper.add(leg);
    }

    const nLeftHand = makeArm(0, -0.018, -0.30, true, 'forend_left');
    sniper.add(
      nStock, nButt, nRec, nBarrel, nCrown, nBolt, nScopeTube, nScopeObj, nScopeOc,
      nElevTurret, nWindTurret, makeArm(0, -0.056, 0.128, false, 'rifle_right'), nLeftHand
    );
    sniper.userData.hipPos = new THREE.Vector3(0.24, -0.23, -0.36);
    sniper.userData.adsPos = new THREE.Vector3(0, -0.115, -0.22);
    sniper.userData.muzzleZ = -0.88;
    sniper.userData.slideMesh = nBolt;
    sniper.userData.leftHand = nLeftHand;
    this.models.sniper = sniper;

    // =========================================================================
    // 7. COLT PYTHON .357 MAGNUM REVOLVER (Brushed Stainless, Vent Rib, Fluted 6-Shot Cylinder, Walnut Grips!)
    // =========================================================================
    const revolver = new THREE.Group();
    const revSteel = new THREE.MeshStandardMaterial({
      map: gs.map, normalMap: gs.normalMap, roughnessMap: gs.roughnessMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      color: 0xa6b2be, roughness: 0.24, metalness: 0.94, envMapIntensity: 1.75
    });
    // Sculpted revolver steel frame & top strap + rear frame curve
    const revFrame = makeProfile([
      [-0.088, -0.024], [-0.020, -0.024], [0.068, -0.020], [0.072, 0.048],
      [-0.068, 0.048], [-0.095, 0.026]
    ], 0.032, revSteel, 0.003);
    // Heavy full-underlug 6-inch barrel with ventilated top cooling rib!
    const revBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0135, 0.215, 16), revSteel);
    revBarrel.rotation.x = Math.PI / 2; revBarrel.position.set(0, 0.034, -0.172);
    const revLug = makeProfile([
      [0.068, -0.008], [0.275, -0.006], [0.280, 0.026], [0.068, 0.026]
    ], 0.022, revSteel, 0.0024);
    // Top ventilated rib rail + 3 open vent cutouts
    const revRib = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.007, 0.212), revSteel);
    revRib.position.set(0, 0.052, -0.172);
    for (let v = 0; v < 3; v++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.0155, 0.0065, 0.034), rubberMat);
      slot.position.set(0, 0.046, -0.105 - v * 0.056);
      revolver.add(slot);
    }
    const revMuzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.0082, 0.0082, 0.012, 12), rubberMat);
    revMuzzle.rotation.x = Math.PI / 2; revMuzzle.position.set(0, 0.034, -0.279);
    // Red-insert ramp front sight & adjustable rear notch sight
    const revFrontRamp = makeProfile([
      [0.242, 0.054], [0.272, 0.054], [0.268, 0.068], [0.254, 0.064]
    ], 0.006, darkSteel, 0.001);
    const revFrontRed = new THREE.Mesh(new THREE.BoxGeometry(0.0045, 0.009, 0.006), redDotMat);
    revFrontRed.position.set(0, 0.062, -0.252);
    const revRearSight = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.009, 0.020), darkSteel);
    revRearSight.position.set(0, 0.054, 0.056);
    const revRearGlowL = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 8, 8), sightGlow);
    revRearGlowL.position.set(-0.0075, 0.055, 0.066);
    const revRearGlowR = revRearGlowL.clone(); revRearGlowR.position.x = 0.0075;

    // Fluted 6-chamber revolving cylinder (rotates 60° on every shot!)
    const revCylGrp = new THREE.Group();
    revCylGrp.position.set(0, 0.014, -0.016);
    const revCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.0265, 0.0265, 0.064, 18), revSteel);
    revCyl.rotation.x = Math.PI / 2;
    revCylGrp.add(revCyl);
    for (let ch = 0; ch < 6; ch++) {
      const ca = (ch / 6) * Math.PI * 2;
      const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.044, 8), darkSteel);
      flute.rotation.x = Math.PI / 2;
      flute.position.set(Math.cos(ca) * 0.025, Math.sin(ca) * 0.025, -0.004);
      const primer = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0048, 0.006, 8), brassMat);
      primer.rotation.x = Math.PI / 2;
      primer.position.set(Math.cos(ca + Math.PI / 6) * 0.0155, Math.sin(ca + Math.PI / 6) * 0.0155, 0.031);
      revCylGrp.add(flute, primer);
    }
    revCylGrp.userData.basePos = revCylGrp.position.clone();

    // Exposed cocked spur hammer, trigger guard & sculpted ergonomic walnut grips
    const revHammer = makeProfile([
      [-0.088, 0.032], [-0.072, 0.032], [-0.092, 0.062], [-0.106, 0.054]
    ], 0.009, darkSteel, 0.0014);
    const revGuard = makeProfile([
      [-0.032, -0.020], [0.042, -0.020], [0.034, -0.058], [-0.036, -0.056],
      [-0.036, -0.048], [0.028, -0.050], [0.033, -0.026], [-0.032, -0.026]
    ], 0.012, revSteel, 0.0015);
    const revTrigger = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.024, 0.007), darkSteel);
    revTrigger.position.set(0, -0.034, -0.002); revTrigger.rotation.x = -0.32;
    const revGrip = makeProfile([
      [-0.088, -0.014], [-0.036, -0.014], [-0.058, -0.122], [-0.122, -0.114], [-0.114, -0.048]
    ], 0.036, walnut, 0.005);
    const revMedallionL = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.044, 10), brassMat);
    revMedallionL.rotation.z = Math.PI / 2; revMedallionL.position.set(0, -0.045, 0.068);

    const revLeftHand = makeArm(0, -0.062, 0.052, true, 'pistol_left');
    revolver.add(
      revFrame, revBarrel, revLug, revRib, revMuzzle, revFrontRamp, revFrontRed,
      revRearSight, revRearGlowL, revRearGlowR, revCylGrp, revHammer, revGuard,
      revTrigger, revGrip, revMedallionL,
      makeArm(0, -0.056, 0.056, false, 'pistol_right'), revLeftHand
    );
    revolver.userData.hipPos = new THREE.Vector3(0.20, -0.175, -0.37);
    revolver.userData.adsPos = new THREE.Vector3(0, -0.082, -0.33);
    revolver.userData.muzzleZ = -0.31;
    revolver.userData.cylinderMesh = revCylGrp;
    revolver.userData.magMesh = revCylGrp;
    revolver.userData.leftHand = revLeftHand;
    this.models.revolver = revolver;

    // =========================================================================
    // 8. FRANCHI SPAS-12 COMBAT SHOTGUN (Perforated Steel Heatshield + Top-Folding Hook Stock!)
    // =========================================================================
    const spas12 = new THREE.Group();
    const spRec = makeProfile([
      [-0.145, -0.030], [0.115, -0.030], [0.128, 0.044], [-0.125, 0.048], [-0.148, 0.025]
    ], 0.052, darkSteel, 0.004);
    const spBolt = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.022, 0.075), chromeSteel);
    spBolt.position.set(0.026, 0.018, -0.02);
    const spCharge = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.028, 8), darkSteel);
    spCharge.rotation.z = Math.PI / 2; spCharge.position.set(0.038, 0.018, -0.038);
    spBolt.add(spCharge);
    spBolt.userData.baseZ = -0.02;

    // Iconic perforated steel barrel heatshield shroud over the 12-gauge barrel!
    const spShroud = makeProfile([
      [0.115, 0.012], [0.575, 0.012], [0.575, 0.046], [0.115, 0.046]
    ], 0.042, gunMetal, 0.003);
    for (let h = 0; h < 11; h++) {
      const hz = -0.145 - h * 0.038;
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0068, 0.049, 8), rubberMat);
      hole.rotation.z = Math.PI / 2; hole.position.set(0, 0.030, hz);
      spas12.add(hole);
    }
    const spBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0145, 0.62, 14), darkSteel);
    spBarrel.rotation.x = Math.PI / 2; spBarrel.position.set(0, 0.029, -0.39);
    const spTube = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.56, 14), gunMetal);
    spTube.rotation.x = Math.PI / 2; spTube.position.set(0, -0.003, -0.36);
    const spClamp = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.056, 0.026), darkSteel);
    spClamp.position.set(0, 0.012, -0.60);
    // Chunky ribbed SPAS-12 tactical forend
    const spForend = makeProfile([
      [0.165, -0.032], [0.435, -0.032], [0.445, 0.008], [0.160, 0.008]
    ], 0.046, polymer, 0.004);
    for (let r = 0; r < 8; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.051, 0.028, 0.010), rubberMat);
      rib.position.set(0, -0.014, -0.185 - r * 0.030);
      spas12.add(rib);
    }
    // Iconic top-folded steel skeletal stock with circular cutouts + curved forearm hook!
    const spFoldBar = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.014, 0.34), gunMetal);
    spFoldBar.position.set(0, 0.068, -0.06);
    const spFoldHinge = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.046, 10), darkSteel);
    spFoldHinge.rotation.z = Math.PI / 2; spFoldHinge.position.set(0, 0.052, 0.12);
    const spHook = makeProfile([
      [0.215, 0.062], [0.295, 0.062], [0.315, 0.098], [0.275, 0.104], [0.255, 0.076], [0.215, 0.076]
    ], 0.036, darkSteel, 0.002);
    for (let fh = 0; fh < 5; fh++) {
      const fhole = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.018, 8), rubberMat);
      fhole.position.set(0, 0.069, 0.06 - fh * 0.054);
      spas12.add(fhole);
    }
    // Pistol grip + trigger guard + ghost-ring sights
    const spGrip = makeProfile([
      [-0.145, -0.020], [-0.090, -0.020], [-0.118, -0.132], [-0.172, -0.125]
    ], 0.034, polymer, 0.0035);
    const spGuard = makeProfile([
      [-0.092, -0.026], [-0.018, -0.026], [-0.025, -0.064], [-0.098, -0.064],
      [-0.098, -0.056], [-0.032, -0.056], [-0.027, -0.032], [-0.092, -0.032]
    ], 0.014, darkSteel, 0.0014);
    const spFrontSight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.024, 0.018), darkSteel);
    spFrontSight.position.set(0, 0.058, -0.62);
    const spFrontDot = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 8, 8), sightGlow);
    spFrontDot.position.set(0, 0.068, -0.614);
    const spGhost = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.0024, 8, 14), darkSteel);
    spGhost.position.set(0, 0.062, 0.095);

    const spLeftHand = makeArm(0, -0.024, -0.29, true, 'forend_left');
    spas12.add(
      spRec, spBolt, spShroud, spBarrel, spTube, spClamp, spForend,
      spFoldBar, spFoldHinge, spHook, spGrip, spGuard, spFrontSight, spFrontDot, spGhost,
      makeArm(0, -0.072, 0.125, false, 'rifle_right'), spLeftHand
    );
    spas12.userData.hipPos = new THREE.Vector3(0.22, -0.21, -0.35);
    spas12.userData.adsPos = new THREE.Vector3(0, -0.102, -0.30);
    spas12.userData.muzzleZ = -0.72;
    spas12.userData.slideMesh = spBolt;
    spas12.userData.leftHand = spLeftHand;
    this.models.spas12 = spas12;

    // =========================================================================
    // 9. M4A1 SOPMOD CARBINE (Quad-Rail RIS, EOTech Holo Optic, PEQ-15 Laser, Angled Foregrip!)
    // =========================================================================
    const m4a1 = new THREE.Group();
    const m4Upper = makeProfile([
      [-0.115, 0.002], [0.118, 0.002], [0.122, 0.052], [-0.112, 0.052], [-0.122, 0.032]
    ], 0.044, gunMetal, 0.0032);
    const m4Lower = makeProfile([
      [-0.115, -0.028], [0.105, -0.034], [0.112, 0.004], [-0.115, 0.004]
    ], 0.040, darkSteel, 0.0025);
    // Brass deflector + forward assist plunger + dust cover port
    const m4Deflect = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.024), darkSteel);
    m4Deflect.position.set(0.026, 0.026, 0.032);
    const m4Bolt = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.019, 0.072), chromeSteel);
    m4Bolt.position.set(0.022, 0.026, -0.025);
    m4Bolt.userData.baseZ = -0.025;
    // Full-length top Picatinny rail across receiver + quad-rail RIS handguard!
    addPicatinnyRail(m4a1, 0.054, 0.095, -0.39, 0.026, darkSteel);
    const m4Handguard = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.255, 8), darkSteel);
    m4Handguard.rotation.x = Math.PI / 2; m4Handguard.position.set(0, 0.026, -0.26);
    // Ribbed tactical rail covers on left & right of quad-rail
    for (const sx of [-0.026, 0.026]) {
      const cover = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.026, 0.21), rubberMat);
      cover.position.set(sx, 0.026, -0.26);
      m4a1.add(cover);
    }
    // Free-float M4 barrel + low-profile gas block + A2 birdcage flash hider
    const m4Barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0105, 0.28, 14), darkSteel);
    m4Barrel.rotation.x = Math.PI / 2; m4Barrel.position.set(0, 0.028, -0.49);
    const m4FSP = makeProfile([
      [0.41, 0.032], [0.46, 0.032], [0.448, 0.088], [0.432, 0.088]
    ], 0.012, darkSteel, 0.0014);
    const m4Flash = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.012, 0.056, 12), gunMetal);
    m4Flash.rotation.x = Math.PI / 2; m4Flash.position.set(0, 0.028, -0.635);
    // PEQ-15 IR/Visible Tactical Laser Box mounted on front top rail!
    const m4Peq = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.022, 0.078), polymer);
    m4Peq.position.set(0.006, 0.064, -0.325);
    const m4PeqLed = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 8), sightGlow);
    m4PeqLed.position.set(0.018, 0.068, -0.288);
    // EOTech Holographic Sight with protective hood & glowing green reticle ring + center dot!
    const m4HoloBase = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.020, 0.088), darkSteel);
    m4HoloBase.position.set(0, 0.066, -0.02);
    const m4HoloL = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.038, 0.056), gunMetal);
    m4HoloL.position.set(-0.019, 0.091, -0.008);
    const m4HoloR = m4HoloL.clone(); m4HoloR.position.x = 0.019;
    const m4HoloTop = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.0055, 0.056), gunMetal);
    m4HoloTop.position.set(0, 0.110, -0.008);
    const m4HoloGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.032), opticGlass);
    m4HoloGlass.position.set(0, 0.091, -0.012);
    const m4HoloRing = new THREE.Mesh(new THREE.RingGeometry(0.0062, 0.0076, 16), sightGlow);
    m4HoloRing.position.set(0, 0.091, -0.008);
    const m4HoloDot = new THREE.Mesh(new THREE.SphereGeometry(0.0016, 8, 8), sightGlow);
    m4HoloDot.position.set(0, 0.091, -0.008);
    // Collapsible SOPMOD Crane stock + buffer tube + angled foregrip + pistol grip
    const m4Buffer = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 12), darkSteel);
    m4Buffer.rotation.x = Math.PI / 2; m4Buffer.position.set(0, 0.026, 0.19);
    const m4Stock = makeProfile([
      [-0.315, -0.055], [-0.145, 0.002], [-0.145, 0.048], [-0.315, 0.048]
    ], 0.044, polymer, 0.004);
    const m4Grip = makeProfile([
      [-0.105, -0.022], [-0.055, -0.022], [-0.082, -0.128], [-0.132, -0.122]
    ], 0.030, polymer, 0.003);
    const m4AFG = makeProfile([
      [0.215, -0.002], [0.335, -0.002], [0.315, -0.036], [0.245, -0.028]
    ], 0.030, polymer, 0.003);
    // Detachable curved 30-round STANAG steel magazine
    const m4Mag = new THREE.Group();
    const m4MagMesh = makeProfile([
      [0.025, 0.012], [0.092, 0.012], [0.105, -0.085], [0.122, -0.165],
      [0.056, -0.175], [0.038, -0.085]
    ], 0.026, gunMetal, 0.0022);
    m4Mag.add(m4MagMesh);
    m4Mag.userData.basePos = m4Mag.position.clone();

    const m4LeftHand = makeArm(0, -0.016, -0.275, true, 'forend_left');
    m4a1.add(
      m4Upper, m4Lower, m4Deflect, m4Bolt, m4Handguard, m4Barrel, m4FSP, m4Flash,
      m4Peq, m4PeqLed, m4HoloBase, m4HoloL, m4HoloR, m4HoloTop, m4HoloGlass, m4HoloRing, m4HoloDot,
      m4Buffer, m4Stock, m4Grip, m4AFG, m4Mag,
      makeArm(0, -0.068, 0.095, false, 'rifle_right'), m4LeftHand
    );
    m4a1.userData.hipPos = new THREE.Vector3(0.215, -0.21, -0.34);
    m4a1.userData.adsPos = new THREE.Vector3(0, -0.092, -0.27);
    m4a1.userData.muzzleZ = -0.68;
    m4a1.userData.slideMesh = m4Bolt;
    m4a1.userData.magMesh = m4Mag;
    m4a1.userData.leftHand = m4LeftHand;
    this.models.m4a1 = m4a1;

    // =========================================================================
    // 10. M249 SAW BELT-FED LMG (100-Rd Olive Drum, Visible Brass Linked Belt, Heat Shroud, Carry Handle!)
    // =========================================================================
    const m249 = new THREE.Group();
    const sawOlive = new THREE.MeshStandardMaterial({
      map: gp.map, normalMap: gp.normalMap, color: 0x323d28, roughness: 0.84, metalness: 0.08, envMapIntensity: 0.25
    });
    // Heavy stamped steel LMG receiver + hinged top feed tray cover
    const sawRec = makeProfile([
      [-0.175, -0.038], [0.185, -0.038], [0.195, 0.052], [-0.165, 0.056], [-0.182, 0.022]
    ], 0.066, darkSteel, 0.004);
    const sawTopCover = makeProfile([
      [-0.145, 0.052], [0.145, 0.052], [0.135, 0.072], [-0.135, 0.072]
    ], 0.058, gunMetal, 0.003);
    addPicatinnyRail(m249, 0.074, 0.11, -0.11, 0.028, darkSteel);
    // Compact Elcan M145 combat optic on top rail with glowing amber-green dot
    const sawOptic = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.022, 0.12, 14), polymer);
    sawOptic.rotation.x = Math.PI / 2; sawOptic.position.set(0, 0.098, 0.01);
    const sawOpticMount = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.022, 0.075), darkSteel);
    sawOpticMount.position.set(0, 0.082, 0.01);
    const sawOpticGlass = new THREE.Mesh(new THREE.CircleGeometry(0.017, 12), opticGlass);
    sawOpticGlass.position.set(0, 0.098, 0.071);
    const sawReticle = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 8, 8), sightGlow);
    sawReticle.position.set(0, 0.098, 0.068);
    // Perforated steel barrel heat shroud + quick-change heavy barrel + carry handle + flash hider!
    const sawShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.029, 0.26, 12), gunMetal);
    sawShroud.rotation.x = Math.PI / 2; sawShroud.position.set(0, 0.036, -0.31);
    for (let v = 0; v < 7; v++) {
      const vh = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0058, 0.060, 8), rubberMat);
      vh.rotation.z = Math.PI / 2; vh.position.set(0, 0.042, -0.205 - v * 0.034);
      m249.add(vh);
    }
    const sawHandguard = makeProfile([
      [0.185, -0.036], [0.435, -0.036], [0.445, 0.012], [0.185, 0.012]
    ], 0.056, polymer, 0.004);
    const sawBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.014, 0.48, 14), darkSteel);
    sawBarrel.rotation.x = Math.PI / 2; sawBarrel.position.set(0, 0.032, -0.44);
    const sawGasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.34, 10), gunMetal);
    sawGasTube.rotation.x = Math.PI / 2; sawGasTube.position.set(0, 0.004, -0.38);
    const sawFlash = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.068, 12), darkSteel);
    sawFlash.rotation.x = Math.PI / 2; sawFlash.position.set(0, 0.032, -0.70);
    // Angled barrel quick-change carry handle jutting to the right
    const sawHandleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.10, 8), darkSteel);
    sawHandleBar.rotation.z = -0.78; sawHandleBar.position.set(0.048, 0.062, -0.24);
    const sawHandleGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.095, 10), polymer);
    sawHandleGrip.rotation.x = Math.PI / 2; sawHandleGrip.position.set(0.082, 0.095, -0.25);
    // Folded heavy steel bipod legs under forend
    for (const bx of [-0.032, 0.032]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.007, 0.25, 8), darkSteel);
      leg.rotation.x = Math.PI / 2; leg.position.set(bx, -0.044, -0.34);
      m249.add(leg);
    }
    // Detachable 100-round olive-drab SAW ammo box drum + VISIBLE LINKED BRASS 5.56MM AMMO BELT!
    const sawDrumGrp = new THREE.Group();
    const sawDrum = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.135, 0.115), sawOlive);
    sawDrum.position.set(-0.018, -0.102, -0.045);
    const sawLatch = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.018, 0.032), darkSteel);
    sawLatch.position.set(-0.018, -0.045, -0.045);
    sawDrumGrp.add(sawDrum, sawLatch);
    // 7 individual linked 5.56mm brass cartridges curving up from the ammo drum into the left feed tray!
    for (let c = 0; c < 7; c++) {
      const tBelt = c / 6;
      const bx = -0.056 + Math.sin(tBelt * Math.PI * 0.5) * 0.022;
      const by = -0.042 + tBelt * 0.082;
      const bz = -0.042 - Math.sin(tBelt * Math.PI) * 0.008;
      const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0048, 0.032, 8), brassMat);
      casing.rotation.x = Math.PI / 2;
      casing.position.set(bx, by, bz);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0044, 0.014, 8), new THREE.MeshStandardMaterial({ color: 0xb87333, roughness: 0.3, metalness: 0.85 }));
      tip.rotation.x = -Math.PI / 2; tip.position.set(bx, by, bz - 0.022);
      const link = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.012), darkSteel);
      link.position.set(bx, by, bz + 0.002);
      sawDrumGrp.add(casing, tip, link);
    }
    sawDrumGrp.userData.basePos = sawDrumGrp.position.clone();

    const sawStock = makeProfile([
      [-0.36, -0.056], [-0.175, -0.018], [-0.175, 0.044], [-0.36, 0.044]
    ], 0.046, polymer, 0.004);
    const sawGrip = makeProfile([
      [-0.165, -0.028], [-0.115, -0.028], [-0.138, -0.134], [-0.188, -0.128]
    ], 0.032, polymer, 0.003);
    const sawBolt = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.036), darkSteel);
    sawBolt.position.set(0.038, 0.018, -0.06);
    sawBolt.userData.baseZ = -0.06;

    const sawLeftHand = makeArm(0, -0.026, -0.30, true, 'forend_left');
    m249.add(
      sawRec, sawTopCover, sawOptic, sawOpticMount, sawOpticGlass, sawReticle,
      sawShroud, sawHandguard, sawBarrel, sawGasTube, sawFlash, sawHandleBar, sawHandleGrip,
      sawDrumGrp, sawStock, sawGrip, sawBolt,
      makeArm(0, -0.072, 0.145, false, 'rifle_right'), sawLeftHand
    );
    m249.userData.hipPos = new THREE.Vector3(0.24, -0.23, -0.37);
    m249.userData.adsPos = new THREE.Vector3(0, -0.104, -0.28);
    m249.userData.muzzleZ = -0.75;
    m249.userData.slideMesh = sawBolt;
    m249.userData.magMesh = sawDrumGrp;
    m249.userData.leftHand = sawLeftHand;
    this.models.m249 = m249;

    // 11. HEAVY FIRE AXE (Classic NMRiH hickory shaft + crimson beveled rescue steel head & pick!)
    const fireaxe = new THREE.Group();
    const axeRedMat = new THREE.MeshStandardMaterial({
      map: gs.map, normalMap: gs.normalMap, color: 0x7c1614, roughness: 0.42, metalness: 0.55, envMapIntensity: 0.9
    });
    const axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.019, 0.68, 12), walnut);
    axeHandle.position.set(0, 0.04, -0.14);
    axeHandle.rotation.x = 0.24;
    const axeWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.0195, 0.0205, 0.16, 12), rubberMat);
    axeWrap.position.set(0, -0.20, -0.08);
    axeWrap.rotation.x = 0.24;
    const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.095, 0.16), axeRedMat);
    axeHead.position.set(0, 0.34, -0.22);
    axeHead.rotation.x = 0.24;
    const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.125, 0.095), bladeSteel);
    axeBlade.position.set(0, 0.34, -0.32);
    axeBlade.rotation.x = 0.24;
    const axePick = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.11, 6), darkSteel);
    axePick.rotation.x = Math.PI / 2 + 0.24;
    axePick.position.set(0, 0.35, -0.10);
    const axeLeftHand = makeArm(0, -0.02, -0.13, true, 'forend_left');
    fireaxe.add(axeHandle, axeWrap, axeHead, axeBlade, axePick, makeArm(0, -0.22, -0.05, false, 'knife_right'), axeLeftHand);
    fireaxe.userData.hipPos = new THREE.Vector3(0.24, -0.24, -0.32);
    fireaxe.userData.adsPos = new THREE.Vector3(0.14, -0.20, -0.30);
    fireaxe.userData.muzzleZ = -0.38;
    fireaxe.userData.leftHand = axeLeftHand;
    this.models.fireaxe = fireaxe;

    // 12. DESERT EAGLE .50 AE (Heavy brushed-chrome angular slide, wide ported barrel, rubber grip!)
    const deagle = new THREE.Group();
    const deFrame = makeProfile([
      [-0.08, -0.022], [0.22, -0.022], [0.23, 0.014], [-0.09, 0.014]
    ], 0.036, darkSteel, 0.003);
    const deSlide = makeProfile([
      [-0.09, 0.008], [0.16, 0.008], [0.15, 0.054], [-0.085, 0.054]
    ], 0.038, chromeSteel, 0.004);
    deSlide.userData.baseZ = deSlide.position.z;
    const deBarrel = makeProfile([
      [0.14, 0.010], [0.255, 0.012], [0.252, 0.052], [0.14, 0.052]
    ], 0.032, chromeSteel, 0.003);
    const deRib = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, 0.24), darkSteel);
    deRib.position.set(0, 0.056, -0.11);
    const deGrip = makeProfile([
      [-0.092, -0.015], [-0.024, -0.015], [-0.052, -0.145], [-0.118, -0.138]
    ], 0.036, rubberMat, 0.004);
    const deMag = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.125, 0.046), darkSteel);
    deMag.position.set(0, -0.075, 0.064);
    deMag.rotation.x = 0.22;
    deMag.userData.basePos = deMag.position.clone();
    const deFrontDot = new THREE.Mesh(new THREE.BoxGeometry(0.0045, 0.007, 0.006), redDotMat);
    deFrontDot.position.set(0, 0.061, -0.235);
    const deRearL = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.008, 0.008), sightGlow);
    deRearL.position.set(-0.008, 0.060, 0.072);
    const deRearR = deRearL.clone(); deRearR.position.x = 0.008;
    const deLeftHand = makeArm(-0.014, -0.088, 0.055, true, 'pistol_left');
    deagle.add(deFrame, deSlide, deBarrel, deRib, deGrip, deMag, deFrontDot, deRearL, deRearR, makeArm(0, -0.082, 0.065, false, 'pistol_right'), deLeftHand);
    deagle.userData.hipPos = new THREE.Vector3(0.18, -0.19, -0.34);
    deagle.userData.adsPos = new THREE.Vector3(0, -0.082, -0.26);
    deagle.userData.muzzleZ = -0.30;
    deagle.userData.slideMesh = deSlide;
    deagle.userData.magMesh = deMag;
    deagle.userData.leftHand = deLeftHand;
    this.models.deagle = deagle;

    // 13. UMP-45 TACTICAL (.45 ACP polymer SMG with straight stick mag, shrouded barrel & reflex dot!)
    const ump45 = new THREE.Group();
    const umpRec = makeProfile([
      [-0.14, -0.025], [0.24, -0.025], [0.25, 0.052], [-0.14, 0.052]
    ], 0.044, polymer, 0.004);
    const umpRail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 0.34), darkSteel);
    umpRail.position.set(0, 0.056, -0.06);
    const umpBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.24, 12), darkSteel);
    umpBarrel.rotation.x = Math.PI / 2; umpBarrel.position.set(0, 0.014, -0.34);
    const umpMuzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.075, 12), gunMetal);
    umpMuzzle.rotation.x = Math.PI / 2; umpMuzzle.position.set(0, 0.014, -0.45);
    const umpMag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.23, 0.042), polymer);
    umpMag.position.set(0, -0.135, -0.075);
    umpMag.userData.basePos = umpMag.position.clone();
    const umpGrip = makeProfile([
      [-0.125, -0.022], [-0.072, -0.022], [-0.095, -0.132], [-0.145, -0.126]
    ], 0.032, polymer, 0.003);
    const umpStock = makeProfile([
      [-0.34, -0.022], [-0.14, -0.006], [-0.14, 0.038], [-0.34, 0.036]
    ], 0.032, polymer, 0.003);
    const umpOptic = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.065), darkSteel);
    umpOptic.position.set(0, 0.078, -0.03);
    const umpGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.024), opticGlass);
    umpGlass.position.set(0, 0.079, -0.001);
    const umpDot = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 8), redDotMat);
    umpDot.position.set(0, 0.079, -0.03);
    const umpBolt = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.035), chromeSteel);
    umpBolt.position.set(-0.026, 0.032, -0.15);
    umpBolt.userData.baseZ = -0.15;
    const umpLeftHand = makeArm(0, -0.028, -0.19, true, 'forend_left');
    ump45.add(umpRec, umpRail, umpBarrel, umpMuzzle, umpMag, umpGrip, umpStock, umpOptic, umpGlass, umpDot, umpBolt, makeArm(0, -0.075, 0.11, false, 'rifle_right'), umpLeftHand);
    ump45.userData.hipPos = new THREE.Vector3(0.20, -0.20, -0.34);
    ump45.userData.adsPos = new THREE.Vector3(0, -0.082, -0.24);
    ump45.userData.muzzleZ = -0.50;
    ump45.userData.slideMesh = umpBolt;
    ump45.userData.magMesh = umpMag;
    ump45.userData.leftHand = umpLeftHand;
    this.models.ump45 = ump45;

    // 14. KRISS VECTOR .45 (Iconic deep low-bore-axis Super-V housing, angled 33-rd mag & shroud!)
    const vector = new THREE.Group();
    const vecBody = makeProfile([
      [-0.13, -0.015], [0.22, -0.015], [0.22, 0.056], [-0.13, 0.056]
    ], 0.042, polymer, 0.004);
    const vecV = makeProfile([
      [0.02, -0.115], [0.20, -0.105], [0.21, 0.010], [0.02, 0.010]
    ], 0.040, darkSteel, 0.004);
    const vecMag = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.26, 0.036), polymer);
    vecMag.position.set(0, -0.16, -0.145);
    vecMag.rotation.x = -0.24;
    vecMag.userData.basePos = vecMag.position.clone();
    const vecShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.018, 0.20, 12), darkSteel);
    vecShroud.rotation.x = Math.PI / 2; vecShroud.position.set(0, -0.004, -0.31);
    const vecGrip = makeProfile([
      [-0.115, -0.012], [-0.062, -0.012], [-0.088, -0.125], [-0.138, -0.120]
    ], 0.032, rubberMat, 0.003);
    const vecStock = makeProfile([
      [-0.31, -0.015], [-0.13, 0.005], [-0.13, 0.046], [-0.31, 0.042]
    ], 0.030, polymer, 0.003);
    const vecOptic = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.036, 0.068), darkSteel);
    vecOptic.position.set(0, 0.078, -0.04);
    const vecGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.028, 0.024), opticGlass);
    vecGlass.position.set(0, 0.079, -0.008);
    const vecDot = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 8), sightGlow);
    vecDot.position.set(0, 0.079, -0.04);
    const vecBolt = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.012, 0.034), gunMetal);
    vecBolt.position.set(-0.025, 0.028, -0.09);
    vecBolt.userData.baseZ = -0.09;
    const vecLeftHand = makeArm(0, -0.065, -0.16, true, 'forend_left');
    vector.add(vecBody, vecV, vecMag, vecShroud, vecGrip, vecStock, vecOptic, vecGlass, vecDot, vecBolt, makeArm(0, -0.070, 0.10, false, 'rifle_right'), vecLeftHand);
    vector.userData.hipPos = new THREE.Vector3(0.20, -0.20, -0.33);
    vector.userData.adsPos = new THREE.Vector3(0, -0.082, -0.24);
    vector.userData.muzzleZ = -0.44;
    vector.userData.slideMesh = vecBolt;
    vector.userData.magMesh = vecMag;
    vector.userData.leftHand = vecLeftHand;
    this.models.vector = vector;

    // 15. SCAR-H 7.62 BATTLE RIFLE (Signature FDE Tan monolithic upper, heavy 7.62 mag & ACOG optic!)
    const scar = new THREE.Group();
    const fdeMat = new THREE.MeshStandardMaterial({
      map: gp.map, normalMap: gp.normalMap, color: 0x9b835b, roughness: 0.62, metalness: 0.22, envMapIntensity: 0.65
    });
    const fdeDark = new THREE.MeshStandardMaterial({
      map: gp.map, normalMap: gp.normalMap, color: 0x7a6544, roughness: 0.75, metalness: 0.12, envMapIntensity: 0.45
    });
    const scarUpper = makeProfile([
      [-0.17, 0.002], [0.32, 0.002], [0.32, 0.056], [-0.17, 0.056]
    ], 0.044, fdeMat, 0.004);
    const scarLower = makeProfile([
      [-0.16, -0.032], [0.12, -0.032], [0.12, 0.006], [-0.16, 0.006]
    ], 0.040, fdeDark, 0.003);
    const scarRail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 0.46), darkSteel);
    scarRail.position.set(0, 0.060, -0.08);
    const scarBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.34, 12), darkSteel);
    scarBarrel.rotation.x = Math.PI / 2; scarBarrel.position.set(0, 0.024, -0.46);
    const scarBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.015, 0.068, 10), gunMetal);
    scarBrake.rotation.x = Math.PI / 2; scarBrake.position.set(0, 0.024, -0.63);
    const scarMag = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.18, 0.068), fdeDark);
    scarMag.position.set(0, -0.118, -0.065);
    scarMag.userData.basePos = scarMag.position.clone();
    const scarStock = makeProfile([
      [-0.38, -0.045], [-0.17, -0.010], [-0.17, 0.052], [-0.38, 0.048]
    ], 0.040, fdeMat, 0.004);
    const scarGrip = makeProfile([
      [-0.145, -0.026], [-0.092, -0.026], [-0.118, -0.135], [-0.168, -0.128]
    ], 0.032, polymer, 0.003);
    const scarOptic = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.022, 0.16, 14), darkSteel);
    scarOptic.rotation.x = Math.PI / 2; scarOptic.position.set(0, 0.088, -0.03);
    const scarGlass = new THREE.Mesh(new THREE.CircleGeometry(0.017, 12), opticGlass);
    scarGlass.position.set(0, 0.088, 0.051);
    const scarDot = new THREE.Mesh(new THREE.CircleGeometry(0.0020, 8), redDotMat);
    scarDot.position.set(0, 0.088, -0.02);
    const scarBolt = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.012, 0.028), darkSteel);
    scarBolt.position.set(-0.028, 0.032, -0.14);
    scarBolt.userData.baseZ = -0.14;
    const scarLeftHand = makeArm(0, -0.018, -0.24, true, 'forend_left');
    scar.add(scarUpper, scarLower, scarRail, scarBarrel, scarBrake, scarMag, scarStock, scarGrip, scarOptic, scarGlass, scarDot, scarBolt, makeArm(0, -0.072, 0.13, false, 'rifle_right'), scarLeftHand);
    scar.userData.hipPos = new THREE.Vector3(0.22, -0.21, -0.36);
    scar.userData.adsPos = new THREE.Vector3(0, -0.089, -0.24);
    scar.userData.muzzleZ = -0.68;
    scar.userData.slideMesh = scarBolt;
    scar.userData.magMesh = scarMag;
    scar.userData.leftHand = scarLeftHand;
    this.models.scar = scar;

    // 16. M82A1 .50 CAL ANTI-MATERIEL SNIPER (Long fluted barrel, iconic arrowhead brake, 10-rd .50 box mag!)
    const barrett = new THREE.Group();
    const bRec = makeProfile([
      [-0.32, -0.028], [0.28, -0.028], [0.28, 0.058], [-0.32, 0.058]
    ], 0.054, darkSteel, 0.004);
    const bRail = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.009, 0.56), gunMetal);
    bRail.position.set(0, 0.062, -0.02);
    const bBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.58, 14), darkSteel);
    bBarrel.rotation.x = Math.PI / 2; bBarrel.position.set(0, 0.022, -0.56);
    // Iconic wide double-baffle Barrett arrowhead muzzle brake!
    const bBrake = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.044, 0.115), gunMetal);
    bBrake.position.set(0, 0.022, -0.88);
    const bMag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.19, 0.115), gunMetal);
    bMag.position.set(0, -0.118, -0.075);
    bMag.userData.basePos = bMag.position.clone();
    const bGrip = makeProfile([
      [-0.14, -0.028], [-0.088, -0.028], [-0.115, -0.138], [-0.165, -0.130]
    ], 0.032, polymer, 0.003);
    const bPad = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.115, 0.038), rubberMat);
    bPad.position.set(0, 0.004, 0.33);
    const bScope = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.32, 16), darkSteel);
    bScope.rotation.x = Math.PI / 2; bScope.position.set(0, 0.104, -0.06);
    const bLens = new THREE.Mesh(new THREE.CircleGeometry(0.021, 14), opticGlass);
    bLens.position.set(0, 0.104, 0.102);
    for (const bx of [-0.034, 0.034]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.28, 8), darkSteel);
      leg.rotation.x = Math.PI / 2; leg.position.set(bx, -0.038, -0.36);
      barrett.add(leg);
    }
    const bBolt = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, 0.045), chromeSteel);
    bBolt.position.set(0.036, 0.024, -0.04);
    bBolt.userData.baseZ = -0.04;
    const bLeftHand = makeArm(0, -0.026, -0.25, true, 'forend_left');
    barrett.add(bRec, bRail, bBarrel, bBrake, bMag, bGrip, bPad, bScope, bLens, bBolt, makeArm(0, -0.072, 0.125, false, 'rifle_right'), bLeftHand);
    barrett.userData.hipPos = new THREE.Vector3(0.24, -0.23, -0.36);
    barrett.userData.adsPos = new THREE.Vector3(0, -0.104, -0.25);
    barrett.userData.muzzleZ = -0.94;
    barrett.userData.slideMesh = bBolt;
    barrett.userData.magMesh = bMag;
    barrett.userData.leftHand = bLeftHand;
    this.models.barrett = barrett;

    // Mount realistic SureFire tactical rail lights & machined selectors/takedown pins on all firearms!
    addSideControls(pistol, -0.017, -0.018, 0.045, 0.025, 0.018);
    addSideControls(deagle, -0.020, -0.012, 0.048, 0.025, 0.018);
    addWeaponLight(shotgun, -0.032, 0.016, -0.58);
    addSideControls(shotgun, -0.025, -0.015, 0.055, 0.038, 0.004);
    addWeaponLight(spas12, -0.032, 0.014, -0.50);
    addSideControls(spas12, -0.026, -0.015, 0.055, 0.035, 0.005);
    addWeaponLight(smg, -0.030, 0.012, -0.34);
    addSideControls(smg, -0.022, -0.012, 0.052, 0.025, 0.008);
    addWeaponLight(ump45, -0.030, 0.016, -0.24);
    addSideControls(ump45, -0.024, -0.012, 0.055, 0.030, 0.006);
    addWeaponLight(vector, -0.028, 0.014, -0.22);
    addSideControls(vector, -0.022, -0.012, 0.045, 0.025, 0.006);
    addWeaponLight(rifle, -0.030, 0.016, -0.44);
    addSideControls(rifle, -0.024, -0.045, 0.065, 0.012, 0.006);
    addWeaponLight(m4a1, -0.034, 0.026, -0.32);
    addSideControls(m4a1, -0.022, -0.025, 0.068, 0.045, 0.002);
    addWeaponLight(scar, -0.032, 0.024, -0.30);
    addSideControls(scar, -0.024, -0.025, 0.065, 0.042, 0.002);
    addWeaponLight(m249, 0.038, 0.010, -0.36);
    addSideControls(m249, -0.034, -0.04, 0.075, 0.09, 0.004);
    addWeaponLight(sniper, -0.030, 0.018, -0.42);
    addSideControls(sniper, -0.023, -0.03, 0.04, 0.055, 0.018);
    addWeaponLight(barrett, -0.036, 0.020, -0.42);
    addSideControls(barrett, -0.028, -0.03, 0.055, 0.065, 0.012);

    // =========================================================================
    // 16. KUKRI COMBAT MACHETE (Curved High-Carbon Kukri Blade + Wrapped Grip)
    // =========================================================================
    const machete = new THREE.Group();
    const machGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.16, 10), rubberMat);
    machGrip.position.set(0, -0.06, 0.02); machGrip.rotation.x = 0.25;
    const machGuard = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.022, 0.065), darkSteel);
    machGuard.position.set(0, 0.02, -0.02);
    const machBlade = makeProfile([
      [0.0, 0.02], [0.16, 0.035], [0.34, 0.075], [0.46, 0.025], [0.34, -0.028], [0.14, -0.022], [0.0, -0.015]
    ], 0.008, bladeSteel, 0.002);
    machBlade.position.set(0, 0.06, -0.04);
    machBlade.rotation.x = 0.35;
    const machSpine = makeProfile([
      [0.0, 0.016], [0.16, 0.030], [0.34, 0.068], [0.42, 0.035], [0.32, 0.046], [0.15, 0.016], [0.0, 0.005]
    ], 0.010, darkSteel, 0.001);
    machSpine.position.copy(machBlade.position);
    machSpine.rotation.copy(machBlade.rotation);
    machete.add(machGrip, machGuard, machBlade, machSpine, makeArm(0, -0.08, 0.04, false, 'pistol_right'));
    machete.userData.hipPos = new THREE.Vector3(0.24, -0.22, -0.34);
    machete.userData.adsPos = new THREE.Vector3(0.18, -0.18, -0.30);
    machete.userData.muzzleZ = -0.45;
    this.models.machete = machete;

    // =========================================================================
    // 17. GLOCK 19 TACTICAL (Squared Polymer Frame, Matte Slide, Tritium Sights)
    // =========================================================================
    const glock19 = new THREE.Group();
    const gFrame = makeProfile([
      [-0.08, -0.015], [0.115, -0.015], [0.115, 0.015], [-0.08, 0.015]
    ], 0.031, polymer, 0.002);
    const gGrip = makeProfile([
      [-0.085, -0.012], [-0.032, -0.012], [-0.056, -0.125], [-0.106, -0.118]
    ], 0.028, polymer, 0.003);
    const gSlide = makeProfile([
      [-0.088, 0.014], [0.122, 0.014], [0.122, 0.046], [-0.088, 0.046]
    ], 0.029, darkSteel, 0.002);
    gSlide.userData.baseZ = 0;
    const gBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.04, 10), gunMetal);
    gBarrel.rotation.x = Math.PI / 2; gBarrel.position.set(0, 0.030, -0.13);
    const gSightF = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.009, 0.008), sightGlow);
    gSightF.position.set(0, 0.050, -0.11);
    const gSightR = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.008, 0.007), darkSteel);
    gSightR.position.set(0, 0.050, 0.078);
    const gMag = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.115, 0.036), darkSteel);
    gMag.position.set(0, -0.074, 0.064); gMag.rotation.x = 0.22;
    gMag.userData.basePos = gMag.position.clone();
    const gLeftHand = makeArm(-0.012, -0.065, 0.048, true, 'pistol_left');
    glock19.add(gFrame, gGrip, gSlide, gBarrel, gSightF, gSightR, gMag, makeArm(0, -0.068, 0.075, false, 'pistol_right'), gLeftHand);
    addWeaponLight(glock19, 0, -0.026, -0.08);
    addSideControls(glock19, -0.016, -0.012, 0.04, 0.024, 0.018);
    glock19.userData.hipPos = new THREE.Vector3(0.18, -0.19, -0.34);
    glock19.userData.adsPos = new THREE.Vector3(0, -0.058, -0.27);
    glock19.userData.muzzleZ = -0.22;
    glock19.userData.slideMesh = gSlide;
    glock19.userData.magMesh = gMag;
    glock19.userData.leftHand = gLeftHand;
    this.models.glock19 = glock19;

    // =========================================================================
    // 18. HK MP7A1 PDW (Compact Polymer Chassis, Micro Red-Dot, Foregrip, 40-Rd Mag)
    // =========================================================================
    const mp7 = new THREE.Group();
    const mp7Body = makeProfile([
      [-0.145, -0.026], [0.165, -0.026], [0.175, 0.044], [-0.145, 0.048]
    ], 0.044, polymer, 0.004);
    addPicatinnyRail(mp7, 0.049, 0.14, -0.15, 0.024, darkSteel);
    const mp7Dot = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.048), darkSteel);
    mp7Dot.position.set(0, 0.066, -0.02);
    const mp7Glow = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 8, 8), sightGlow);
    mp7Glow.position.set(0, 0.066, -0.022);
    const mp7Barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.16, 12), darkSteel);
    mp7Barrel.rotation.x = Math.PI / 2; mp7Barrel.position.set(0, 0.016, -0.23);
    const mp7Supp = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.12, 12), gunMetal);
    mp7Supp.rotation.x = Math.PI / 2; mp7Supp.position.set(0, 0.016, -0.32);
    const mp7Grip = makeProfile([
      [-0.035, -0.024], [0.020, -0.024], [0.006, -0.135], [-0.045, -0.130]
    ], 0.030, polymer, 0.003);
    const mp7Fore = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.013, 0.095, 10), rubberMat);
    mp7Fore.position.set(0, -0.068, -0.135);
    const mp7Mag = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.175, 0.036), darkSteel);
    mp7Mag.position.set(0, -0.155, 0.014); mp7Mag.rotation.x = 0.08;
    mp7Mag.userData.basePos = mp7Mag.position.clone();
    const mp7Bolt = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.012, 0.034), gunMetal);
    mp7Bolt.position.set(0.024, 0.024, -0.04); mp7Bolt.userData.baseZ = -0.04;
    const mp7LeftHand = makeArm(0, -0.068, -0.135, true, 'forend_left');
    mp7.add(mp7Body, mp7Dot, mp7Glow, mp7Barrel, mp7Supp, mp7Grip, mp7Fore, mp7Mag, mp7Bolt, makeArm(0, -0.068, 0.02, false, 'rifle_right'), mp7LeftHand);
    addWeaponLight(mp7, -0.028, 0.014, -0.12);
    addSideControls(mp7, -0.022, -0.012, 0.045, 0.025, 0.006);
    mp7.userData.hipPos = new THREE.Vector3(0.20, -0.195, -0.35);
    mp7.userData.adsPos = new THREE.Vector3(0, -0.072, -0.27);
    mp7.userData.muzzleZ = -0.40;
    mp7.userData.slideMesh = mp7Bolt;
    mp7.userData.magMesh = mp7Mag;
    mp7.userData.leftHand = mp7LeftHand;
    this.models.mp7 = mp7;

    // =========================================================================
    // 19. FN P90 5.7MM PDW (Iconic Bullpup Frame + Top-Loaded 50-Rd Translucent Mag)
    // =========================================================================
    const p90 = new THREE.Group();
    const p90Shell = makeProfile([
      [-0.24, -0.072], [0.16, -0.052], [0.22, -0.005], [0.20, 0.048], [-0.24, 0.044]
    ], 0.052, polymer, 0.005);
    const p90TopMag = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.026, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x5c4a2e, roughness: 0.32, metalness: 0.25, transparent: true, opacity: 0.78 })
    );
    p90TopMag.position.set(0, 0.055, -0.02);
    p90TopMag.userData.basePos = p90TopMag.position.clone();
    const p90Bridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.038, 0.095), darkSteel);
    p90Bridge.position.set(0, 0.076, -0.14);
    const p90Sight = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 8, 8), sightGlow);
    p90Sight.position.set(0, 0.088, -0.145);
    const p90Barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.14, 12), darkSteel);
    p90Barrel.rotation.x = Math.PI / 2; p90Barrel.position.set(0, 0.012, -0.25);
    const p90Bolt = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.028), gunMetal);
    p90Bolt.position.set(-0.028, 0.018, -0.14); p90Bolt.userData.baseZ = -0.14;
    const p90LeftHand = makeArm(0, -0.035, -0.15, true, 'forend_left');
    p90.add(p90Shell, p90TopMag, p90Bridge, p90Sight, p90Barrel, p90Bolt, makeArm(0, -0.058, 0.04, false, 'rifle_right'), p90LeftHand);
    addWeaponLight(p90, 0.030, 0.020, -0.14);
    p90.userData.hipPos = new THREE.Vector3(0.20, -0.205, -0.34);
    p90.userData.adsPos = new THREE.Vector3(0, -0.092, -0.26);
    p90.userData.muzzleZ = -0.36;
    p90.userData.slideMesh = p90Bolt;
    p90.userData.magMesh = p90TopMag;
    p90.userData.leftHand = p90LeftHand;
    this.models.p90 = p90;

    // =========================================================================
    // 20. AA-12 FULL-AUTO SHOTGUN (Heavy Polymer Slab Body + 20-Rd 12G Drum!)
    // =========================================================================
    const aa12 = new THREE.Group();
    const aaBody = makeProfile([
      [-0.31, -0.064], [0.27, -0.038], [0.28, 0.056], [-0.31, 0.058]
    ], 0.062, polymer, 0.005);
    addPicatinnyRail(aa12, 0.060, 0.22, -0.22, 0.032, darkSteel);
    const aaBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.018, 0.34, 14), darkSteel);
    aaBarrel.rotation.x = Math.PI / 2; aaBarrel.position.set(0, 0.026, -0.38);
    const aaDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.062, 18), darkSteel);
    aaDrum.rotation.x = Math.PI / 2; aaDrum.position.set(0, -0.096, -0.065);
    aaDrum.userData.basePos = aaDrum.position.clone();
    const aaGrip = makeProfile([
      [-0.08, -0.038], [-0.03, -0.038], [-0.05, -0.145], [-0.10, -0.138]
    ], 0.034, rubberMat, 0.003);
    const aaSightF = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.018, 0.010), sightGlow);
    aaSightF.position.set(0, 0.072, -0.24);
    const aaBolt = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.038), gunMetal);
    aaBolt.position.set(0.034, 0.028, -0.05); aaBolt.userData.baseZ = -0.05;
    const aaLeftHand = makeArm(0, -0.025, -0.22, true, 'forend_left');
    aa12.add(aaBody, aaBarrel, aaDrum, aaGrip, aaSightF, aaBolt, makeArm(0, -0.072, 0.06, false, 'rifle_right'), aaLeftHand);
    addWeaponLight(aa12, -0.034, 0.018, -0.24);
    addSideControls(aa12, -0.032, -0.02, 0.055, 0.04, 0.005);
    aa12.userData.hipPos = new THREE.Vector3(0.225, -0.22, -0.35);
    aa12.userData.adsPos = new THREE.Vector3(0, -0.084, -0.27);
    aa12.userData.muzzleZ = -0.58;
    aa12.userData.slideMesh = aaBolt;
    aa12.userData.magMesh = aaDrum;
    aa12.userData.leftHand = aaLeftHand;
    this.models.aa12 = aa12;

    // =========================================================================
    // 21. RPK-74 SQUAD LMG (Long Heavy Fluted Barrel, Walnut Furniture, 75-Rd Drum!)
    // =========================================================================
    const rpk = new THREE.Group();
    const rpkRec = makeProfile([
      [-0.17, -0.036], [0.16, -0.036], [0.17, 0.048], [-0.17, 0.052]
    ], 0.052, darkSteel, 0.004);
    const rpkHand = makeProfile([
      [0.16, -0.032], [0.39, -0.028], [0.39, 0.034], [0.16, 0.036]
    ], 0.048, walnut, 0.004);
    const rpkStock = makeProfile([
      [-0.37, -0.068], [-0.17, -0.022], [-0.17, 0.040], [-0.37, 0.036]
    ], 0.044, walnut, 0.004);
    const rpkGrip = makeProfile([
      [-0.15, -0.030], [-0.105, -0.030], [-0.128, -0.136], [-0.174, -0.128]
    ], 0.032, walnut, 0.003);
    const rpkBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.56, 12), darkSteel);
    rpkBarrel.rotation.x = Math.PI / 2; rpkBarrel.position.set(0, 0.020, -0.50);
    const rpkGas = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.30, 10), gunMetal);
    rpkGas.rotation.x = Math.PI / 2; rpkGas.position.set(0, 0.040, -0.36);
    const rpkDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.052, 18), darkSteel);
    rpkDrum.rotation.x = Math.PI / 2; rpkDrum.position.set(0, -0.095, -0.06);
    rpkDrum.userData.basePos = rpkDrum.position.clone();
    const rpkSight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.024, 0.010), sightGlow);
    rpkSight.position.set(0, 0.048, -0.72);
    const rpkBolt = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.034), chromeSteel);
    rpkBolt.position.set(0.030, 0.026, -0.05); rpkBolt.userData.baseZ = -0.05;
    const rpkLeftHand = makeArm(0, -0.024, -0.28, true, 'forend_left');
    rpk.add(rpkRec, rpkHand, rpkStock, rpkGrip, rpkBarrel, rpkGas, rpkDrum, rpkSight, rpkBolt, makeArm(0, -0.072, 0.135, false, 'rifle_right'), rpkLeftHand);
    addWeaponLight(rpk, -0.030, 0.016, -0.36);
    addSideControls(rpk, -0.026, -0.022, 0.06, 0.035, 0.006);
    rpk.userData.hipPos = new THREE.Vector3(0.23, -0.22, -0.36);
    rpk.userData.adsPos = new THREE.Vector3(0, -0.072, -0.28);
    rpk.userData.muzzleZ = -0.80;
    rpk.userData.slideMesh = rpkBolt;
    rpk.userData.magMesh = rpkDrum;
    rpk.userData.leftHand = rpkLeftHand;
    this.models.rpk = rpk;

    // =========================================================================
    // 22. HK USP .45 TACTICAL (Suppressed Matte Slide, Threaded Suppressor, Tritium)
    // =========================================================================
    const usp45 = new THREE.Group();
    const uFrame = makeProfile([
      [-0.085, -0.016], [0.125, -0.016], [0.125, 0.016], [-0.085, 0.016]
    ], 0.032, polymer, 0.002);
    const uGrip = makeProfile([
      [-0.088, -0.012], [-0.034, -0.012], [-0.058, -0.128], [-0.110, -0.120]
    ], 0.030, polymer, 0.003);
    const uSlide = makeProfile([
      [-0.090, 0.015], [0.132, 0.015], [0.132, 0.050], [-0.090, 0.050]
    ], 0.030, darkSteel, 0.002);
    uSlide.userData.baseZ = 0;
    const uSupp = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.165, 14), gunMetal);
    uSupp.rotation.x = Math.PI / 2; uSupp.position.set(0, 0.031, -0.215);
    const uSightF = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.013, 0.008), sightGlow);
    uSightF.position.set(0, 0.056, -0.120);
    const uSightR = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.012, 0.008), darkSteel);
    uSightR.position.set(0, 0.056, 0.080);
    const uMag = new THREE.Mesh(new THREE.BoxGeometry(0.023, 0.118, 0.037), darkSteel);
    uMag.position.set(0, -0.076, 0.066); uMag.rotation.x = 0.22;
    uMag.userData.basePos = uMag.position.clone();
    const uLeftHand = makeArm(-0.012, -0.066, 0.048, true, 'pistol_left');
    usp45.add(uFrame, uGrip, uSlide, uSupp, uSightF, uSightR, uMag, makeArm(0, -0.070, 0.078, false, 'pistol_right'), uLeftHand);
    addWeaponLight(usp45, 0, -0.026, -0.085);
    addSideControls(usp45, -0.016, -0.012, 0.045, 0.024, 0.018);
    usp45.userData.hipPos = new THREE.Vector3(0.18, -0.19, -0.34);
    usp45.userData.adsPos = new THREE.Vector3(0, -0.062, -0.27);
    usp45.userData.muzzleZ = -0.31;
    usp45.userData.slideMesh = uSlide;
    usp45.userData.magMesh = uMag;
    usp45.userData.leftHand = uLeftHand;
    this.models.usp45 = usp45;

    // =========================================================================
    // 23. COACH 12G DOUBLE-BARREL (Side-by-Side Twin Steel Barrels + Walnut Stock)
    // =========================================================================
    const doublebarrel = new THREE.Group();
    const dbRec = makeProfile([
      [-0.10, -0.026], [0.06, -0.026], [0.06, 0.034], [-0.10, 0.034]
    ], 0.056, chromeSteel, 0.004);
    const dbStock = makeProfile([
      [-0.36, -0.082], [-0.09, -0.022], [-0.09, 0.028], [-0.36, 0.018]
    ], 0.046, walnut, 0.005);
    const dbFore = makeProfile([
      [0.05, -0.026], [0.27, -0.018], [0.27, 0.014], [0.05, 0.018]
    ], 0.058, walnut, 0.005);
    const dbBrlL = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0145, 0.48, 12), darkSteel);
    dbBrlL.rotation.x = Math.PI / 2; dbBrlL.position.set(-0.015, 0.022, -0.30);
    const dbBrlR = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0145, 0.48, 12), darkSteel);
    dbBrlR.rotation.x = Math.PI / 2; dbBrlR.position.set(0.015, 0.022, -0.30);
    const dbRib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.007, 0.46), gunMetal);
    dbRib.position.set(0, 0.036, -0.29);
    const dbBead = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 8), sightGlow);
    dbBead.position.set(0, 0.042, -0.52);
    const dbLeftHand = makeArm(0, -0.020, -0.20, true, 'forend_left');
    doublebarrel.add(dbRec, dbStock, dbFore, dbBrlL, dbBrlR, dbRib, dbBead, makeArm(0, -0.068, 0.14, false, 'rifle_right'), dbLeftHand);
    addWeaponLight(doublebarrel, -0.034, 0.006, -0.22);
    doublebarrel.userData.hipPos = new THREE.Vector3(0.22, -0.21, -0.36);
    doublebarrel.userData.adsPos = new THREE.Vector3(0, -0.060, -0.29);
    doublebarrel.userData.muzzleZ = -0.56;
    doublebarrel.userData.leftHand = dbLeftHand;
    this.models.doublebarrel = doublebarrel;

    // =========================================================================
    // 24. AKS-74U KRINKOV (Compact Stamped Steel Carbine, Wood Forend, Bakelite Mag)
    // =========================================================================
    const aks74u = new THREE.Group();
    const akRec = makeProfile([
      [-0.14, -0.032], [0.14, -0.032], [0.15, 0.046], [-0.14, 0.050]
    ], 0.048, darkSteel, 0.004);
    const akHand = makeProfile([
      [0.14, -0.028], [0.29, -0.024], [0.29, 0.036], [0.14, 0.038]
    ], 0.046, walnut, 0.004);
    const akGrip = makeProfile([
      [-0.125, -0.028], [-0.082, -0.028], [-0.105, -0.132], [-0.150, -0.124]
    ], 0.030, polymer, 0.003);
    const akStockTop = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.21), darkSteel);
    akStockTop.position.set(0, 0.026, 0.24);
    const akStockBot = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.21), darkSteel);
    akStockBot.position.set(0, -0.030, 0.24); akStockBot.rotation.x = 0.14;
    const akBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.011, 0.24, 12), darkSteel);
    akBarrel.rotation.x = Math.PI / 2; akBarrel.position.set(0, 0.018, -0.34);
    const akCone = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.011, 0.055, 12), gunMetal);
    akCone.rotation.x = Math.PI / 2; akCone.position.set(0, 0.018, -0.47);
    const akMag = makeProfile([
      [0.01, -0.032], [0.068, -0.032], [0.095, -0.185], [0.035, -0.195]
    ], 0.028, walnut, 0.003);
    akMag.userData.basePos = akMag.position.clone();
    const akBolt = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.032), chromeSteel);
    akBolt.position.set(0.027, 0.024, -0.03); akBolt.userData.baseZ = -0.03;
    const akSight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.022, 0.010), sightGlow);
    akSight.position.set(0, 0.048, -0.36);
    const akLeftHand = makeArm(0, -0.022, -0.21, true, 'forend_left');
    aks74u.add(akRec, akHand, akGrip, akStockTop, akStockBot, akBarrel, akCone, akMag, akBolt, akSight, makeArm(0, -0.068, 0.115, false, 'rifle_right'), akLeftHand);
    addWeaponLight(aks74u, -0.028, 0.012, -0.24);
    aks74u.userData.hipPos = new THREE.Vector3(0.21, -0.20, -0.35);
    aks74u.userData.adsPos = new THREE.Vector3(0, -0.066, -0.27);
    aks74u.userData.muzzleZ = -0.52;
    aks74u.userData.slideMesh = akBolt;
    aks74u.userData.magMesh = akMag;
    aks74u.userData.leftHand = akLeftHand;
    this.models.aks74u = aks74u;

    // =========================================================================
    // 25. STEYR AUG A3 BULLPUP (OD Green Bullpup Shell, Integrated Optic, Foregrip)
    // =========================================================================
    const aug = new THREE.Group();
    const augMat = new THREE.MeshStandardMaterial({ color: 0x3b4a36, roughness: 0.56, metalness: 0.18 });
    const augBody = makeProfile([
      [-0.31, -0.055], [0.16, -0.024], [0.17, 0.046], [-0.31, 0.042]
    ], 0.050, augMat, 0.005);
    const augRec = makeProfile([
      [-0.08, 0.042], [0.17, 0.042], [0.17, 0.066], [-0.08, 0.066]
    ], 0.036, darkSteel, 0.003);
    const augOptic = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.17, 14), darkSteel);
    augOptic.rotation.x = Math.PI / 2; augOptic.position.set(0, 0.088, -0.04);
    const augDot = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 8, 8), sightGlow);
    augDot.position.set(0, 0.088, -0.04);
    const augBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.011, 0.34, 12), darkSteel);
    augBarrel.rotation.x = Math.PI / 2; augBarrel.position.set(0, 0.028, -0.34);
    const augGrip = makeProfile([
      [-0.04, -0.024], [0.018, -0.024], [0.002, -0.132], [-0.052, -0.125]
    ], 0.032, augMat, 0.003);
    const augFore = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.10, 10), polymer);
    augFore.position.set(0, -0.068, -0.165);
    const augMag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.155, 0.056), gunMetal);
    augMag.position.set(0, -0.115, 0.18); augMag.rotation.x = -0.10;
    augMag.userData.basePos = augMag.position.clone();
    const augBolt = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.012, 0.030), gunMetal);
    augBolt.position.set(-0.028, 0.036, -0.11); augBolt.userData.baseZ = -0.11;
    const augLeftHand = makeArm(0, -0.068, -0.165, true, 'forend_left');
    aug.add(augBody, augRec, augOptic, augDot, augBarrel, augGrip, augFore, augMag, augBolt, makeArm(0, -0.068, 0.02, false, 'rifle_right'), augLeftHand);
    addWeaponLight(aug, -0.028, 0.020, -0.18);
    aug.userData.hipPos = new THREE.Vector3(0.22, -0.21, -0.35);
    aug.userData.adsPos = new THREE.Vector3(0, -0.092, -0.27);
    aug.userData.muzzleZ = -0.53;
    aug.userData.slideMesh = augBolt;
    aug.userData.magMesh = augMag;
    aug.userData.leftHand = augLeftHand;
    this.models.aug = aug;

    // =========================================================================
    // 26. MK 14 EBR 7.62 DMR (Tactical Aluminum Chassis, Rail Shroud, Scope, 20rd Mag)
    // =========================================================================
    const mk14 = new THREE.Group();
    const ebrRec = makeProfile([
      [-0.18, -0.034], [0.22, -0.030], [0.22, 0.044], [-0.18, 0.046]
    ], 0.050, gunMetal, 0.004);
    const ebrRail = makeProfile([
      [0.20, -0.026], [0.44, -0.024], [0.44, 0.036], [0.20, 0.038]
    ], 0.044, darkSteel, 0.003);
    addPicatinnyRail(mk14, 0.047, 0.16, -0.42, 0.026, darkSteel);
    const ebrStock = makeProfile([
      [-0.40, -0.046], [-0.18, -0.022], [-0.18, 0.036], [-0.40, 0.030]
    ], 0.038, polymer, 0.004);
    const ebrGrip = makeProfile([
      [-0.15, -0.028], [-0.105, -0.028], [-0.128, -0.135], [-0.174, -0.126]
    ], 0.032, rubberMat, 0.003);
    const ebrScope = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.022, 0.24, 14), darkSteel);
    ebrScope.rotation.x = Math.PI / 2; ebrScope.position.set(0, 0.080, -0.06);
    const ebrLens = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.021, 0.05, 14), gunMetal);
    ebrLens.rotation.x = Math.PI / 2; ebrLens.position.set(0, 0.080, -0.19);
    const ebrBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.48, 12), darkSteel);
    ebrBarrel.rotation.x = Math.PI / 2; ebrBarrel.position.set(0, 0.018, -0.52);
    const ebrMag = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.145, 0.066), darkSteel);
    ebrMag.position.set(0, -0.102, -0.07);
    ebrMag.userData.basePos = ebrMag.position.clone();
    const ebrBolt = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.036), chromeSteel);
    ebrBolt.position.set(0.028, 0.024, -0.06); ebrBolt.userData.baseZ = -0.06;
    const ebrLeftHand = makeArm(0, -0.022, -0.30, true, 'forend_left');
    mk14.add(ebrRec, ebrRail, ebrStock, ebrGrip, ebrScope, ebrLens, ebrBarrel, ebrMag, ebrBolt, makeArm(0, -0.070, 0.14, false, 'rifle_right'), ebrLeftHand);
    addWeaponLight(mk14, -0.028, 0.014, -0.38);
    mk14.userData.hipPos = new THREE.Vector3(0.23, -0.215, -0.36);
    mk14.userData.adsPos = new THREE.Vector3(0, -0.084, -0.25);
    mk14.userData.muzzleZ = -0.78;
    mk14.userData.slideMesh = ebrBolt;
    mk14.userData.magMesh = ebrMag;
    mk14.userData.leftHand = ebrLeftHand;
    this.models.mk14 = mk14;

    // =========================================================================
    // 27. M60E4 HEAVY MACHINE GUN (Boxed Receiver, Ammo Box + Brass Belt, Heavy Barrel)
    // =========================================================================
    const m60 = new THREE.Group();
    const m60Rec = makeProfile([
      [-0.22, -0.044], [0.20, -0.044], [0.21, 0.056], [-0.22, 0.060]
    ], 0.068, darkSteel, 0.005);
    const m60Shroud = makeProfile([
      [0.20, -0.036], [0.46, -0.032], [0.46, 0.042], [0.20, 0.046]
    ], 0.058, polymer, 0.005);
    const m60Stock = makeProfile([
      [-0.40, -0.056], [-0.21, -0.038], [-0.21, 0.052], [-0.40, 0.046]
    ], 0.054, polymer, 0.005);
    const m60Grip = makeProfile([
      [-0.14, -0.038], [-0.095, -0.038], [-0.118, -0.142], [-0.162, -0.135]
    ], 0.034, polymer, 0.003);
    const m60Barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.56, 12), darkSteel);
    m60Barrel.rotation.x = Math.PI / 2; m60Barrel.position.set(0, 0.022, -0.54);
    const m60Gas = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 10), gunMetal);
    m60Gas.rotation.x = Math.PI / 2; m60Gas.position.set(0, -0.010, -0.44);
    const m60Box = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.135, 0.115), augMat);
    m60Box.position.set(-0.072, -0.095, -0.05);
    m60Box.userData.basePos = m60Box.position.clone();
    const m60BrassMat = new THREE.MeshStandardMaterial({ color: 0xd4a442, roughness: 0.32, metalness: 0.85 });
    for (let bi = 0; bi < 4; bi++) {
      const rnd = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.048, 8), m60BrassMat);
      rnd.rotation.z = Math.PI / 2;
      rnd.position.set(-0.048, -0.015 + bi * 0.014, -0.045 - bi * 0.012);
      m60.add(rnd);
    }
    const m60Sight = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.030, 0.012), sightGlow);
    m60Sight.position.set(0, 0.056, -0.74);
    const m60Bolt = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.038), chromeSteel);
    m60Bolt.position.set(0.038, 0.028, -0.04); m60Bolt.userData.baseZ = -0.04;
    const m60LeftHand = makeArm(0, -0.034, -0.32, true, 'forend_left');
    m60.add(m60Rec, m60Shroud, m60Stock, m60Grip, m60Barrel, m60Gas, m60Box, m60Sight, m60Bolt, makeArm(0, -0.076, 0.13, false, 'rifle_right'), m60LeftHand);
    addWeaponLight(m60, -0.036, 0.016, -0.40);
    m60.userData.hipPos = new THREE.Vector3(0.24, -0.23, -0.37);
    m60.userData.adsPos = new THREE.Vector3(0, -0.080, -0.29);
    m60.userData.muzzleZ = -0.84;
    m60.userData.slideMesh = m60Bolt;
    m60.userData.magMesh = m60Box;
    m60.userData.leftHand = m60LeftHand;
    this.models.m60 = m60;

    this._makeTorchHand = () => makeArm(0, -0.004, 0.032, true, 'torch_left');

    for (const m of Object.values(this.models)) {
      m.visible = false;
      this.rig.add(m);
    }
  }

  _buildDualBeamFlashlight() {
    // 1. Primary High-Lumen Long-Throw Tactical LED Hotspot (with Reflector Cookie & Crisp Wall Shadows!)
    this.flashlight = new THREE.SpotLight(0xfff6e4, 74, 90, Math.PI / 5.5, 0.44, 1.02);
    this.flashlight.map = this.textures.flashlightCookie || null;
    this.flashlight.position.set(-0.20, -0.04, -0.05); // Offset to left torch hand, still strictly inside 0.42m player radius!
    this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.set(512, 512);
    this.flashlight.shadow.camera.near = 0.22;
    this.flashlight.shadow.camera.far = 68;
    this.flashlight.shadow.bias = -0.0005;
    this.flashlight.shadow.normalBias = 0.03;

    // 2. Secondary Wide Peripheral Flood Spill SpotLight (ray-clamped to walls — no expensive 2nd shadow pass!)
    this.flashOuter = new THREE.SpotLight(0xdce8fa, 18, 38, Math.PI / 2.5, 0.92, 1.35);
    this.flashOuter.position.set(-0.20, -0.04, -0.05);
    this.flashOuter.castShadow = false;

    this.flashTarget = new THREE.Object3D();
    this.flashTarget.position.set(0, -0.03, -14);
    this.camera.add(this.flashlight, this.flashOuter, this.flashTarget);
    this.flashlight.target = this.flashTarget;
    this.flashOuter.target = this.flashTarget;

    // 3. Subtle close indirect bounce (safely inside player body & distance-clamped to nearby walls!)
    this.flashSpill = new THREE.PointLight(0xd8e6fa, 0.78, 5.2, 1.9);
    this.flashSpill.position.set(0, -0.04, -0.02);
    this.camera.add(this.flashSpill);

    // Scratch vectors for zero-GC per-frame wall occlusion ray clamping
    this._flOrigin = new THREE.Vector3();
    this._flTarget = new THREE.Vector3();
    this._flDir = new THREE.Vector3();
    this._flRight = new THREE.Vector3();
    this._flUp = new THREE.Vector3();
    this._flRay = new THREE.Vector3();

    // 4. Detailed Knurled Tactical Flashlight Model held in left hand
    const torchGroup = new THREE.Group();
    const torchMat = new THREE.MeshStandardMaterial({
      map: this.textures.gunmetal.map, normalMap: this.textures.gunmetal.normalMap,
      color: 0x3b4248, roughness: 0.42, metalness: 0.85
    });
    const torchBody = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.019, 0.19, 14), torchMat);
    torchBody.rotation.x = Math.PI / 2;
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.022, 0.045, 14), torchMat);
    bezel.rotation.x = Math.PI / 2; bezel.position.z = -0.095;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.023, 12), new THREE.MeshBasicMaterial({ color: 0xfff8e6 }));
    lens.position.z = -0.118; lens.rotation.y = Math.PI;
    torchGroup.add(torchBody, bezel, lens);
    if (this._makeTorchHand) torchGroup.add(this._makeTorchHand());
    torchGroup.position.set(-0.27, -0.22, -0.34);
    torchGroup.visible = false; // Shown only when holding 1-handed M9 Bayonet knife!
    this.torchGroup = torchGroup;
    this.torchLens = lens;
    this.camera.add(torchGroup);
  }

  _buildMuzzleAndGorePools() {}

  _buildMuzzleShellsAndGore() {
    // Muzzle flash light & sprite
    this.muzzleLight = new THREE.PointLight(0xffaa44, 0, 22, 1.65);
    this.muzzleLight.position.set(0.14, -0.08, -0.9);
    this.camera.add(this.muzzleLight);

    this.muzzleSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.textures.glow, color: 0xffb84d, blending: THREE.AdditiveBlending,
        transparent: true, opacity: 0, depthWrite: false
      })
    );
    this.muzzleSprite.scale.set(0.36, 0.36, 1);
    this.muzzleSprite.position.set(0.18, -0.1, -0.85);
    this.camera.add(this.muzzleSprite);

    // Pooled Bullet Tracers
    this.tracers = [];
    const tracerMat = new THREE.LineBasicMaterial({ color: 0xffe4a8, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 14; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo, tracerMat.clone());
      line.visible = false;
      this.scene.add(line);
      this.tracers.push({ line, life: 0 });
    }

    // Pooled 3D Ejected Brass Shell Casings (spin & bounce on floor!)
    this.shells = [];
    const shellGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.032, 6);
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a840, roughness: 0.28, metalness: 0.92 });
    const redShellMat = new THREE.MeshStandardMaterial({ color: 0xb8241e, roughness: 0.55, metalness: 0.25 });
    this.brassMat = brassMat;
    this.redShellMat = redShellMat;
    for (let i = 0; i < 18; i++) {
      const mesh = new THREE.Mesh(shellGeo, brassMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shells.push({ mesh, vel: new THREE.Vector3(), rotVel: new THREE.Vector3(), life: 0 });
    }

    // Pooled Gore Arterial Blood Spray & Wall Spark Droplets
    this.impacts = [];
    const impGeo = new THREE.SphereGeometry(0.048, 5, 5);
    for (let i = 0; i < 64; i++) {
      const m = new THREE.Mesh(impGeo, new THREE.MeshBasicMaterial({ color: 0x9c0e0e, transparent: true, opacity: 1 }));
      m.visible = false;
      this.scene.add(m);
      this.impacts.push({ mesh: m, vel: new THREE.Vector3(), life: 0, maxLife: 0.4, isBlood: false });
    }

    // Persistent Ground Blood Pool Decals (expand under wounded & dead ragdoll zombies!)
    this.bloodPools = [];
    this.bloodPoolIdx = 0;
    const poolC = document.createElement('canvas');
    poolC.width = 128; poolC.height = 128;
    const pctx = poolC.getContext('2d');
    const g = pctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(62, 4, 4, 0.96)');
    g.addColorStop(0.55, 'rgba(84, 7, 7, 0.85)');
    g.addColorStop(0.82, 'rgba(54, 4, 4, 0.45)');
    g.addColorStop(1.0, 'rgba(30, 2, 2, 0.0)');
    pctx.fillStyle = g;
    pctx.beginPath(); pctx.arc(64, 64, 60, 0, Math.PI * 2); pctx.fill();
    // Irregular arterial splatter drops around puddle rim
    for (let d = 0; d < 14; d++) {
      const ang = (d / 14) * Math.PI * 2 + (d % 3) * 0.2;
      const rad = 36 + (d % 4) * 7;
      pctx.fillStyle = 'rgba(76, 6, 6, 0.78)';
      pctx.beginPath();
      pctx.arc(64 + Math.cos(ang) * rad, 64 + Math.sin(ang) * rad, 3 + (d % 3) * 2.5, 0, Math.PI * 2);
      pctx.fill();
    }
    const poolTex = new THREE.CanvasTexture(poolC);
    poolTex.colorSpace = THREE.SRGBColorSpace;
    const poolGeo = new THREE.PlaneGeometry(1.0, 1.0);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = new THREE.MeshStandardMaterial({
      map: poolTex, transparent: true, roughness: 0.14, metalness: 0.12, depthWrite: false, envMapIntensity: 1.5
    });

    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(poolGeo, poolMat);
      m.visible = false;
      this.scene.add(m);
      this.bloodPools.push({ mesh: m, scale: 0.1, targetScale: 1.0, growing: false });
    }
  }

  spawnBloodPool(x, z, size = 1.45, floorY = 0.18) {
    const slot = this.bloodPools[this.bloodPoolIdx];
    this.bloodPoolIdx = (this.bloodPoolIdx + 1) % this.bloodPools.length;
    slot.mesh.position.set(x, floorY, z);
    slot.mesh.rotation.y = Math.random() * Math.PI * 2;
    slot.scale = 0.22;
    slot.targetScale = size * (0.85 + Math.random() * 0.45);
    slot.growing = true;
    slot.mesh.scale.set(slot.scale, 1, slot.scale);
    slot.mesh.visible = true;
  }

  clearBloodPools() {
    for (const bp of this.bloodPools) { bp.mesh.visible = false; bp.growing = false; }
  }

  ejectShell(isShotgun = false) {
    const slot = this.shells.find((s) => s.life <= 0) || this.shells[0];
    const origin = new THREE.Vector3(0.18, -0.1, -0.32).applyMatrix4(this.camera.matrixWorld);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(this.camera.quaternion);

    slot.mesh.material = isShotgun ? this.redShellMat : this.brassMat;
    slot.mesh.scale.setScalar(isShotgun ? 1.55 : 1.0);
    slot.mesh.position.copy(origin);
    slot.mesh.visible = true;
    slot.vel.copy(right).multiplyScalar(1.6 + Math.random() * 0.8)
      .addScaledVector(up, 1.3 + Math.random() * 0.6)
      .addScaledVector(back, 0.35 + Math.random() * 0.3);
    slot.rotVel.set(Math.random() * 18, Math.random() * 18, Math.random() * 18);
    slot.life = 1.35;
  }

  applyGraphicsSettings(settings) {
    this.haptics = settings.haptics !== false;
    const sh = settings.shadows;
    this.flashOuter.castShadow = false;
    const highTier = settings.preset === 'high' || settings.preset === 'ultra';
    if (highTier && !this.flashOuter.parent) {
      this.camera.add(this.flashOuter);
    } else if (!highTier && this.flashOuter.parent) {
      this.camera.remove(this.flashOuter);
    }
    // Single-SpotLight fast mode on mobile presets keeps wide bright beam with 50% less GPU shader cost!
    this.flashlight.angle = highTier ? Math.PI / 5.5 : Math.PI / 4.7;
    this.flashlight.penumbra = highTier ? 0.44 : 0.56;

    if (sh === 'off') {
      this.flashlight.castShadow = false;
    } else {
      this.flashlight.castShadow = true;
      const sz = sh === 'high' ? 1024 : sh === 'medium' ? 512 : 256;
      if (this.flashlight.shadow.mapSize.width !== sz) {
        this.flashlight.shadow.mapSize.set(sz, sz);
        if (this.flashlight.shadow.map) { this.flashlight.shadow.map.dispose(); this.flashlight.shadow.map = null; }
      }
    }
  }

  get currentWeapon() { return WEAPONS[this.currentId]; }
  get currentAmmo() { return this.ammo[this.currentId]; }

  unlockWeapon(weaponId) {
    const w = WEAPONS[weaponId];
    if (!w) return false;
    const alreadyOwned = this.unlocked[weaponId];
    this.unlocked[weaponId] = true;
    if (alreadyOwned) {
      this.ammo[weaponId].reserve = Math.min(w.reserveMax, this.ammo[weaponId].reserve + w.magSize * 2);
    } else {
      this.ammo[weaponId].mag = w.magSize;
      this.ammo[weaponId].reserve = w.startReserve;
    }
    this.equip(weaponId);
    return !alreadyOwned;
  }

  refillAllAmmo() {
    for (const [id, w] of Object.entries(WEAPONS)) {
      if (w.type === 'gun' && this.unlocked[id]) {
        this.ammo[id].reserve = Math.min(w.reserveMax, this.ammo[id].reserve + w.magSize * 2);
      }
    }
  }

  dropWeapon(weaponId) {
    if (!weaponId || weaponId === 'knife' || !this.unlocked[weaponId]) return false;
    this.unlocked[weaponId] = false;
    if (this.currentId === weaponId) {
      this.reloading = false;
      this.reloadTimer = 0;
      this.ads = false;
      const fallback = Object.keys(WEAPONS).find((id) => this.unlocked[id]) || 'knife';
      this.equip(fallback);
    }
    return true;
  }

  _getSwitchClass(id) {
    if (id === 'knife' || id === 'machete' || id === 'fireaxe') return 'melee';
    if (id === 'pistol' || id === 'glock19' || id === 'deagle' || id === 'revolver' || id === 'usp45') return 'pistol';
    if (id === 'shotgun' || id === 'spas12' || id === 'aa12' || id === 'doublebarrel') return 'shotgun';
    if (id === 'm249' || id === 'rpk' || id === 'm60' || id === 'barrett') return 'heavy';
    return 'rifle';
  }

  _applyVisualWeapon(id) {
    this.visualId = id;
    for (const [k, m] of Object.entries(this.models)) m.visible = k === id;
    if (this.torchGroup) this.torchGroup.visible = (id === 'knife' || id === 'machete');
  }

  equip(id, instant = false) {
    if (!this.unlocked[id]) return false;
    const prevVis = this.visualId;
    this.currentId = id;
    this.reloading = false;
    this.reloadTimer = 0;
    this.ads = false;

    if (instant || !prevVis || !this.models[prevVis] || prevVis === id) {
      this._applyVisualWeapon(id);
      this.switchPhase = 'idle';
      this.switchProgress = 0;
      return true;
    }

    // Weight-scaled holster & draw timings for responsive tactile feel
    const prevCls = this._getSwitchClass(prevVis);
    const nextCls = this._getSwitchClass(id);
    this.switchLowerDur = prevCls === 'heavy' ? 0.15 : (prevCls === 'melee' || prevCls === 'pistol') ? 0.10 : 0.125;
    this.switchRaiseDur = nextCls === 'heavy' ? 0.34 : nextCls === 'shotgun' ? 0.28 : (nextCls === 'melee' || nextCls === 'pistol') ? 0.21 : 0.26;

    if (this.switchPhase === 'lower') {
      // Already lowering old weapon — seamlessly keep lowering and swap to the newly chosen target!
    } else if (this.switchPhase === 'raise') {
      // Interrupted mid-raise — smoothly dip back down from current elevation
      this.switchPhase = 'lower';
      this.switchProgress = Math.max(0, Math.min(0.95, 1 - this.switchProgress));
      if (this.audio && typeof this.audio.playWeaponSwitch === 'function') this.audio.playWeaponSwitch('holster');
    } else {
      this.switchPhase = 'lower';
      this.switchProgress = 0;
      if (this.audio && typeof this.audio.playWeaponSwitch === 'function') this.audio.playWeaponSwitch('holster');
    }
    return true;
  }

  toggleFlashlight(audio) {
    this.flashlightOn = !this.flashlightOn;
    if (audio) audio.playFlashlightClick(this.flashlightOn);
    return this.flashlightOn;
  }

  startReload(audio) {
    const w = this.currentWeapon;
    if (w.type !== 'gun' || this.reloading || this.switchPhase === 'lower') return false;
    const st = this.currentAmmo;
    if (st.mag >= w.magSize || st.reserve <= 0) return false;
    this.reloading = true;
    this.reloadTimer = w.reloadTime;
    this.ads = false;
    if (audio) audio.playReload(w.id);
    return true;
  }

  triggerFire(audio) {
    const w = this.currentWeapon;
    if (this.fireCooldown > 0 || this.reloading) return null;
    // Wait until weapon is drawn (melee can quick-slash as soon as drawn; guns ready past 72% raise!)
    if (this.switchPhase === 'lower' || (this.switchPhase === 'raise' && w.type === 'gun' && this.switchProgress < 0.72)) {
      return null;
    }

    if (w.type === 'gun') {
      if (this.currentAmmo.mag <= 0) {
        this.fireCooldown = 0.25;
        if (audio) audio.playEmptyClick();
        this.startReload(audio);
        return null;
      }
      this.currentAmmo.mag--;
      this.muzzleTimer = 0.068;
      this.slideKick = 1.0;
      const adsMul = this.ads ? 0.55 : 1.0;
      this.recoilOffset = Math.min(0.16, this.recoilOffset + w.recoil * 1.25);
      this.recoilPitch += w.recoil * adsMul * 1.15;
      this.recoilYaw += (Math.random() - 0.5) * w.recoil * 0.45 * adsMul;
      this.recoilRoll += (Math.random() > 0.5 ? 1 : -1) * w.recoil * 0.35;
      this.cameraKick = Math.min(0.08, w.recoil * 0.55);
      this.fovKick = Math.min(4.2, w.recoil * 26);

      // Rotate .357 revolver cylinder 60° per shot; eject spinning casings on semi/auto/pump firearms!
      const activeModel = this.models[w.id];
      if (w.id === 'revolver' && activeModel?.userData?.cylinderMesh) {
        activeModel.userData.cylinderMesh.rotation.z += Math.PI / 3;
      } else {
        this.ejectShell(w.id === 'shotgun' || w.id === 'spas12');
      }
    } else {
      this.knifeSwing = 1.0;
    }

    this.fireCooldown = w.fireRate;
    if (audio) audio.playGunshot(w.sound, 0);

    if (this.haptics && window.AndroidBridge && window.AndroidBridge.vibrate) {
      try {
        const heavy = w.id === 'shotgun' || w.id === 'spas12' || w.id === 'sniper' || w.id === 'barrett' || w.id === 'revolver' || w.id === 'deagle' || w.id === 'scar' || w.id === 'm249' || w.id === 'fireaxe';
        window.AndroidBridge.vibrate(heavy ? 36 : 16);
      } catch {}
    }
    return { weapon: w, spread: this.ads ? w.adsSpread : w.spread };
  }

  spawnTracer(start, end) {
    const slot = this.tracers.find((t) => t.life <= 0) || this.tracers[0];
    const pos = slot.line.geometry.attributes.position;
    pos.setXYZ(0, start.x, start.y, start.z);
    pos.setXYZ(1, end.x, end.y, end.z);
    pos.needsUpdate = true;
    slot.line.visible = true;
    slot.line.material.opacity = 0.78;
    slot.life = 0.085;
  }

  spawnImpact(point, isBlood = false, dir = null, heavyGore = false) {
    const count = isBlood ? (heavyGore ? 16 : 9) : 4;
    for (let n = 0; n < count; n++) {
      const slot = this.impacts.find((p) => p.life <= 0);
      if (!slot) break;
      slot.mesh.position.copy(point);
      const scale = isBlood ? (heavyGore ? 0.9 + Math.random() * 1.4 : 0.65 + Math.random() * 0.9) : 0.6;
      slot.mesh.scale.setScalar(scale);
      slot.mesh.material.color.setHex(
        isBlood ? (n % 3 === 0 ? 0x5c0505 : 0xa80d0d) : 0xffcc66
      );
      slot.mesh.material.opacity = 1;
      slot.mesh.visible = true;
      slot.isBlood = isBlood;
      const spread = isBlood ? (heavyGore ? 5.8 : 4.2) : 3.8;
      slot.vel.set((Math.random() - 0.5) * spread, 1.1 + Math.random() * (heavyGore ? 3.8 : 2.5), (Math.random() - 0.5) * spread);
      if (dir && isBlood) {
        // Arterial exit spray along bullet impact vector!
        slot.vel.addScaledVector(dir, 2.2 + Math.random() * 2.5);
      }
      slot.maxLife = isBlood ? (0.38 + Math.random() * 0.34) : 0.24;
      slot.life = slot.maxLife;
    }
  }

  applyLookSway(dx, dy) {
    this.swayX = Math.max(-0.048, Math.min(0.048, this.swayX - dx * 0.00018));
    this.swayY = Math.max(-0.036, Math.min(0.036, this.swayY + dy * 0.00015));
    this.flLagX = Math.max(-1.6, Math.min(1.6, this.flLagX - dx * 0.0065));
    this.flLagY = Math.max(-1.1, Math.min(1.1, this.flLagY + dy * 0.005));
  }

  triggerShove() {
    this.shoveAnim = 1.0;
    this.cameraKick = Math.max(this.cameraKick, 0.06);
  }

  update(dt, time, moveSpeed, sprinting, baseFov, horrorInterference = 0, stepPhase = 0, world = null) {
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);

    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const w = this.currentWeapon;
        const st = this.currentAmmo;
        const take = Math.min(w.magSize - st.mag, st.reserve);
        st.mag += take;
        st.reserve -= take;
        this.reloading = false;
      }
    }

    // Frame-rate-independent exponential smoothing for silky transitions (zero jitter!)
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.smoothSpeed += (moveSpeed - this.smoothSpeed) * (1 - Math.exp(-10 * safeDt));

    // Advance two-phase first-person weapon-switch animation (lower old -> swap -> raise new!)
    if (this.switchPhase === 'lower') {
      this.switchProgress += safeDt / Math.max(0.05, this.switchLowerDur);
      if (this.switchProgress >= 1) {
        this._applyVisualWeapon(this.currentId);
        this.switchPhase = 'raise';
        this.switchProgress = 0;
        if (this.audio && typeof this.audio.playWeaponSwitch === 'function') {
          this.audio.playWeaponSwitch(this._getSwitchClass(this.currentId));
        }
      }
    } else if (this.switchPhase === 'raise') {
      this.switchProgress += safeDt / Math.max(0.08, this.switchRaiseDur);
      if (this.switchProgress >= 1) {
        this.switchPhase = 'idle';
        this.switchProgress = 0;
      }
    }

    const switchingDown = this.switchPhase === 'lower' || (this.switchPhase === 'raise' && this.switchProgress < 0.72);
    const targetAds = this.ads && !this.reloading && !switchingDown && !sprinting && this.currentId !== 'knife' && this.currentId !== 'fireaxe' && this.currentId !== 'machete' && this.shoveAnim <= 0.05 ? 1 : 0;
    this.adsLerp += (targetAds - this.adsLerp) * (1 - Math.exp(-14 * safeDt));

    // Sprint hysteresis prevents rapid pose chattering when brushing walls or fluctuating speed!
    if (sprinting && this.smoothSpeed > 3.0 && !this.reloading && this.shoveAnim <= 0.05) {
      this._sprintLatched = true;
    } else if (!sprinting || this.smoothSpeed < 1.9 || this.reloading || this.shoveAnim > 0.05) {
      this._sprintLatched = false;
    }
    const targetSprint = this._sprintLatched ? 1 : 0;
    this.sprintLerp += (targetSprint - this.sprintLerp) * (1 - Math.exp(-7.5 * safeDt));

    this.fovKick *= Math.pow(0.0008, safeDt);
    const targetFov = THREE.MathUtils.lerp(baseFov + this.sprintLerp * 2.6 + this.fovKick, this.currentWeapon.adsFov, this.adsLerp);
    if (Math.abs(this.camera.fov - targetFov) > 0.03) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-14 * safeDt));
      this.camera.updateProjectionMatrix();
    }

    // Spring-damped decay for weapon sway, recoil, shove & slide blowback
    this.swayX *= Math.pow(0.001, safeDt);
    this.swayY *= Math.pow(0.001, safeDt);
    this.flLagX *= Math.pow(0.002, safeDt);
    this.flLagY *= Math.pow(0.002, safeDt);
    this.recoilOffset = Math.max(0, this.recoilOffset - safeDt * 0.72);
    this.recoilPitch *= Math.pow(0.0025, safeDt);
    this.recoilYaw *= Math.pow(0.002, safeDt);
    this.recoilRoll *= Math.pow(0.0015, safeDt);
    this.slideKick = Math.max(0, this.slideKick - safeDt * 14);
    this.cameraKick *= Math.pow(0.0005, safeDt);
    if (this.knifeSwing > 0) this.knifeSwing = Math.max(0, this.knifeSwing - safeDt * 3.8);
    if (this.shoveAnim > 0) this.shoveAnim = Math.max(0, this.shoveAnim - safeDt * 2.85);

    // Smooth C-infinity cosine stride wave (eliminates sharp |sin| footstep cusp snaps!)
    const moveFactor = Math.min(1, this.smoothSpeed / 4.4);
    const walkBobAmp = (0.0028 + Math.min(1, this.smoothSpeed / 6.5) * 0.0038) * (1 - this.adsLerp * 0.85) * moveFactor;
    const idleFactor = 1 - moveFactor;
    const smoothVertWave = (1 - Math.cos(stepPhase * 2)) * 0.5;
    const targetBobX = Math.cos(stepPhase) * walkBobAmp * 1.05 + Math.sin(time * 1.35) * 0.0014 * idleFactor;
    const targetBobY = smoothVertWave * walkBobAmp * 1.1 + Math.sin(time * 1.9) * 0.0016 * idleFactor;
    const targetBobRoll = Math.cos(stepPhase) * 0.0085 * moveFactor * (1 - this.adsLerp);
    const bobK = 1 - Math.exp(-10 * safeDt);
    this.smoothBobX += (targetBobX - this.smoothBobX) * bobK;
    this.smoothBobY += (targetBobY - this.smoothBobY) * bobK;
    this.smoothBobRoll += (targetBobRoll - this.smoothBobRoll) * bobK;
    const bobX = this.smoothBobX;
    const bobY = this.smoothBobY;

    const visId = this.visualId || this.currentId;
    const model = this.models[visId];
    if (model) {
      // Classic grounded survival-horror forward hold (NO Call of Duty sideways/vertical tac-sprint tilt!)
      model.position.lerpVectors(model.userData.hipPos, model.userData.adsPos, this.adsLerp);
      model.position.x += bobX + this.swayX;
      model.position.y -= bobY - this.swayY + this.sprintLerp * 0.015;
      model.position.z += this.recoilOffset + this.sprintLerp * 0.008;

      let rotX = this.recoilOffset * 2.5 - this.sprintLerp * 0.025;
      let rotY = this.swayX * 1.35 + this.recoilYaw;
      let rotZ = -this.swayX * 1.55 + this.recoilRoll + this.smoothBobRoll;

      // Reset moving gun parts to rest positions before applying reload / blowback
      const mag = model.userData.magMesh;
      const slide = model.userData.slideMesh;
      const lHand = model.userData.leftHand;
      if (mag) mag.position.copy(model.userData.magMesh.userData.basePos);
      if (slide) slide.position.z = slide.userData.baseZ + this.slideKick * 0.055;
      if (lHand) lHand.position.copy(lHand.userData.basePos);

      // =====================================================================
      // TWO-PHASE TACTICAL WEAPON-SWITCH ANIMATION (HOLSTER DIP -> DRAW)
      // =====================================================================
      if (this.switchPhase === 'lower') {
        const t = Math.min(1, this.switchProgress);
        const k = t * t; // snappy ease-in downward dip
        model.position.y -= k * 0.30;
        model.position.z += k * 0.08;
        model.position.x += k * 0.04;
        rotX -= k * 0.62;
        rotY -= k * 0.18;
        rotZ += k * 0.32;
      } else if (this.switchPhase === 'raise') {
        const t = Math.min(1, this.switchProgress);
        const cls = this._getSwitchClass(visId);
        // Smooth ease-out rise with a subtle spring-damped settle overshoot
        const rem = Math.pow(1 - t, 3);
        const bounce = Math.sin(t * Math.PI) * Math.pow(1 - t, 1.4);
        const dropAmp = cls === 'heavy' ? 0.36 : cls === 'pistol' ? 0.25 : cls === 'melee' ? 0.28 : 0.31;

        model.position.y -= rem * dropAmp - bounce * (cls === 'heavy' ? 0.022 : 0.014);
        model.position.z += rem * (cls === 'heavy' ? 0.12 : 0.085);

        if (cls === 'melee') {
          // Crisp blade-flick / fire-axe heft draw
          model.position.x += rem * 0.09;
          rotX -= rem * (visId === 'fireaxe' ? 0.95 : 0.72) - bounce * 0.18;
          rotY += rem * 0.55;
          rotZ -= rem * 0.42;
        } else if (cls === 'pistol') {
          // Quick wrist-snap sidearm draw from holster
          model.position.x += rem * 0.06;
          rotX -= rem * 0.58 - bounce * 0.12;
          rotZ += rem * 0.44;
          if (slide && t > 0.48 && t < 0.86) {
            const rk = Math.sin(((t - 0.48) / 0.38) * Math.PI);
            slide.position.z = slide.userData.baseZ + rk * 0.042;
          }
        } else if (cls === 'shotgun') {
          // Heavy shoulder swing + brief pump-forend check
          model.position.x -= rem * 0.06;
          rotX -= rem * 0.62 - bounce * 0.14;
          rotY -= rem * 0.24;
          rotZ -= rem * 0.36;
          if (visId === 'shotgun' && model.userData.pumpMesh && t > 0.48 && t < 0.88) {
            const pk = Math.sin(((t - 0.48) / 0.40) * Math.PI);
            model.userData.pumpMesh.position.z = -0.38 + pk * 0.09;
            if (lHand) lHand.position.z = lHand.userData.basePos.z + pk * 0.09;
          }
        } else if (cls === 'heavy') {
          // Weighty LMG / .50 cal heave-up with tactile bolt click
          model.position.x -= rem * 0.08;
          rotX -= rem * 0.74 - bounce * 0.16;
          rotY -= rem * 0.26;
          rotZ -= rem * 0.38;
          if (slide && t > 0.52 && t < 0.88) {
            const rk = Math.sin(((t - 0.52) / 0.36) * Math.PI);
            slide.position.z = slide.userData.baseZ + rk * 0.055;
          }
        } else {
          // Tactical rifle / SMG shoulder bring-up + subtle bolt flick
          model.position.x -= rem * 0.05;
          rotX -= rem * 0.58 - bounce * 0.12;
          rotY -= rem * 0.20;
          rotZ -= rem * 0.32;
          if (slide && t > 0.50 && t < 0.84) {
            const rk = Math.sin(((t - 0.50) / 0.34) * Math.PI);
            slide.position.z = slide.userData.baseZ + rk * 0.048;
          }
        }
      }

      // =====================================================================
      // ULTRA-REALISTIC MULTI-STAGE FIRST-PERSON RELOAD ANIMATION!
      // =====================================================================
      if (this.reloading) {
        const prog = 1 - Math.max(0, this.reloadTimer / this.currentWeapon.reloadTime);
        if (visId === 'shotgun') {
          const tilt = prog < 0.75 ? Math.sin(Math.min(1, prog / 0.18) * Math.PI * 0.5) : 1 - (prog - 0.75) / 0.25;
          rotX += tilt * 0.42;
          rotZ += tilt * 0.58;
          model.position.y -= tilt * 0.04;
          if (prog < 0.72 && lHand) {
            const shellCycle = Math.sin(((prog / 0.72) * 3) * Math.PI * 2);
            lHand.position.y = lHand.userData.basePos.y - 0.06 + Math.max(0, shellCycle) * 0.09;
            lHand.position.z = -0.05;
            model.position.y += Math.max(0, shellCycle) * 0.012;
          } else if (prog >= 0.72 && model.userData.pumpMesh) {
            const pumpP = Math.sin(((prog - 0.72) / 0.28) * Math.PI);
            model.userData.pumpMesh.position.z = -0.38 + pumpP * 0.13;
            if (lHand) lHand.position.z = lHand.userData.basePos.z + pumpP * 0.13;
          }
        } else if (visId === 'sniper') {
          const env = Math.sin(prog * Math.PI);
          rotZ -= env * 0.36;
          rotX += env * 0.22;
          if (slide) {
            const boltPull = prog < 0.35 ? prog / 0.35 : prog < 0.7 ? 1 : (1 - prog) / 0.3;
            slide.position.z = slide.userData.baseZ + boltPull * 0.09;
            slide.rotation.z = Math.PI / 2 - boltPull * 0.9;
          }
        } else {
          const env = Math.sin(Math.min(1, prog * 1.15) * Math.PI);
          rotZ -= env * 0.48;
          rotX += env * 0.26;
          model.position.y -= env * 0.045;
          model.position.x -= env * 0.04;

          if (prog < 0.3) {
            const k = prog / 0.3;
            if (mag) mag.position.y = mag.userData.basePos.y - k * 0.22;
            if (lHand && mag) {
              lHand.position.set(mag.position.x - 0.02, mag.position.y - 0.02, mag.position.z);
            }
          } else if (prog < 0.68) {
            const k = (prog - 0.3) / 0.38;
            const insertY = (1 - Math.min(1, k * 1.15)) * 0.24;
            if (mag) mag.position.y = mag.userData.basePos.y - insertY;
            if (lHand && mag) {
              lHand.position.set(mag.position.x - 0.02, mag.position.y - 0.02, mag.position.z);
            }
            if (k > 0.82) model.position.y += Math.sin(((k - 0.82) / 0.18) * Math.PI) * 0.018;
          } else {
            const k = (prog - 0.68) / 0.32;
            const rack = Math.sin(k * Math.PI);
            if (slide) slide.position.z = slide.userData.baseZ + rack * 0.085;
            if (lHand && slide) {
              lHand.position.set(slide.position.x - 0.04, slide.position.y + 0.02, slide.position.z + 0.04);
            }
            model.position.z += rack * 0.028;
          }
        }
      } else {
        if (visId === 'shotgun' && model.userData.pumpMesh && this.switchPhase === 'idle') {
          const pumpPhase = this.fireCooldown > 0.25 && this.fireCooldown < 0.65
            ? Math.sin(((this.fireCooldown - 0.25) / 0.4) * Math.PI) : 0;
          model.userData.pumpMesh.position.z = -0.38 + pumpPhase * 0.12;
          if (lHand) lHand.position.z = lHand.userData.basePos.z + pumpPhase * 0.12;
        }
        if (visId === 'sniper' && slide && this.switchPhase === 'idle') {
          const boltPhase = this.fireCooldown > 0.3 && this.fireCooldown < 0.9
            ? Math.sin(((this.fireCooldown - 0.3) / 0.6) * Math.PI) : 0;
          slide.position.z = slide.userData.baseZ + boltPhase * 0.085;
          slide.rotation.z = Math.PI / 2 - boltPhase * 0.95;
        }
      }

      if ((visId === 'knife' || visId === 'machete') && this.knifeSwing > 0) {
        const s = Math.sin(this.knifeSwing * Math.PI);
        const wide = visId === 'machete' ? 1.25 : 1.0;
        model.position.x -= s * 0.26 * wide;
        model.position.z -= s * 0.24 * wide;
        rotY += s * 1.25 * wide;
        rotZ += s * 0.72 * wide;
      } else if (visId === 'fireaxe' && this.knifeSwing > 0) {
        const s = Math.sin(this.knifeSwing * Math.PI);
        model.position.x -= s * 0.18;
        model.position.y += s * 0.12 - Math.pow(s, 2) * 0.18;
        model.position.z -= s * 0.28;
        rotX -= s * 1.35;
        rotY += s * 0.55;
        rotZ += s * 0.45;
      }

      // NMRiH First-Person Shove Thrust (pushes weapon/forearm sharply forward & across!)
      if (this.shoveAnim > 0) {
        const sp = Math.sin(Math.pow(this.shoveAnim, 0.72) * Math.PI);
        model.position.z -= sp * 0.24;
        model.position.x -= sp * 0.11;
        model.position.y += sp * 0.035;
        rotY += sp * 0.78;
        rotZ += sp * 0.45;
        rotX -= sp * 0.14;
      }

      model.rotation.set(rotX, rotY, rotZ);
      model.visible = !((visId === 'sniper' || visId === 'barrett') && this.adsLerp > 0.72);
    }

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= safeDt;
      this.muzzleLight.intensity = 22;
      this.muzzleSprite.material.opacity = 0.94;
      const mz = model?.userData?.muzzleZ || -0.5;
      this.muzzleSprite.position.set(
        THREE.MathUtils.lerp(0.19, 0, this.adsLerp),
        THREE.MathUtils.lerp(-0.1, -0.04, this.adsLerp),
        mz - 0.18
      );
      this.muzzleSprite.material.rotation = Math.random() * Math.PI;
    } else {
      this.muzzleLight.intensity = 0;
      this.muzzleSprite.material.opacity = 0;
    }

    // SMOOTH DUAL-BEAM FLASHLIGHT WITH GENTLE HAND INERTIA (ZERO SPRINT BEAM SHAKING!)
    const targetFlX = Math.cos(stepPhase) * (0.11 + this.sprintLerp * 0.13) * moveFactor + Math.sin(time * 1.15) * 0.035 * idleFactor;
    const targetFlY = smoothVertWave * (0.09 + this.sprintLerp * 0.12) * moveFactor;
    const flK = 1 - Math.exp(-9 * safeDt);
    this.smoothFlX += (targetFlX - this.smoothFlX) * flK;
    this.smoothFlY += (targetFlY - this.smoothFlY) * flK;
    this.flashTarget.position.set(this.smoothFlX + this.flLagX * 0.75, -0.04 - this.smoothFlY + this.flLagY * 0.75, -14);

    if (this.flashlightOn) {
      // Rock-steady tactical LED beam (no random strobing or blackouts!)
      this.flashlightFlicker = 1.0;
      this.flashlight.intensity = 74;
      this.flashOuter.intensity = 18;
      this.flashSpill.intensity = 0.78;
      this.torchLens.visible = true;

      // Wall occlusion without starving Three.js distance falloff:
      // - When real shadow maps are ON, shadows already block 100% of wall penetration -> keep FULL 90m/38m throw!
      // - When shadows are OFF (Ultra Low), ray-clamp distance smoothly to stop bleed past solid walls.
      if (world && world.raycastWallDistance) {
        this.camera.updateMatrixWorld(false);
        this.flashlight.getWorldPosition(this._flOrigin);
        this.flashTarget.getWorldPosition(this._flTarget);
        this._flDir.subVectors(this._flTarget, this._flOrigin).normalize();

        const ox = this._flOrigin.x, oy = this._flOrigin.y, oz = this._flOrigin.z;
        const dCenter = world.raycastWallDistance(ox, oy, oz, this._flDir.x, this._flDir.y, this._flDir.z, 90);

        // Keep close ambient bounce (no shadow map) from bleeding through thin walls right in front of you
        this.flashSpill.distance = Math.min(5.2, Math.max(0.85, dCenter * 1.08));

        if (this.flashlight.castShadow) {
          this.flashlight.distance = 90;
          this.flashOuter.distance = Math.min(38, Math.max(1.2, dCenter + Math.min(0.45, dCenter * 0.14 + 0.18)));
        } else {
          this._flRight.set(0, 1, 0).cross(this._flDir);
          if (this._flRight.lengthSq() < 1e-4) this._flRight.set(1, 0, 0);
          else this._flRight.normalize();
          this._flUp.crossVectors(this._flDir, this._flRight).normalize();

          let dMax = dCenter;
          const offsets = [
            [0.20, 0], [-0.20, 0], [0, 0.14], [0, -0.14]
          ];
          for (let k = 0; k < offsets.length; k++) {
            this._flRay.copy(this._flDir)
              .addScaledVector(this._flRight, offsets[k][0])
              .addScaledVector(this._flUp, offsets[k][1])
              .normalize();
            const dEdge = world.raycastWallDistance(ox, oy, oz, this._flRay.x, this._flRay.y, this._flRay.z, 90);
            if (dEdge > dMax) dMax = dEdge;
          }
          // Add headroom so wall front stays bright under quadratic falloff while blocking distant rooms
          this.flashlight.distance = Math.min(90, Math.max(1.4, dMax + Math.min(0.45, dMax * 0.12 + 0.16)));
          this.flashOuter.distance = Math.min(38, Math.max(1.2, dMax + Math.min(0.35, dMax * 0.10 + 0.14)));
        }
      }
    } else {
      this.flashlightFlicker = 0;
      this.flashlight.intensity = 0;
      this.flashOuter.intensity = 0;
      this.flashSpill.intensity = 0;
      this.torchLens.visible = false;
    }

    this.torchGroup.position.x = -0.27 - bobX * 0.95 + this.swayX * 0.8;
    this.torchGroup.position.y = -0.22 - bobY * 1.2 - this.sprintLerp * 0.045;

    // Update Tracers
    for (let i = 0; i < this.tracers.length; i++) {
      const t = this.tracers[i];
      if (t.life > 0) {
        t.life -= dt;
        t.line.material.opacity = Math.max(0, t.life / 0.085);
        if (t.life <= 0) t.line.visible = false;
      }
    }

    // Update 3D Spinning Brass Shell Casings
    for (let i = 0; i < this.shells.length; i++) {
      const s = this.shells[i];
      if (s.life > 0) {
        s.life -= dt;
        s.vel.y -= 13.5 * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        s.mesh.rotation.x += s.rotVel.x * dt;
        s.mesh.rotation.y += s.rotVel.y * dt;
        if (s.mesh.position.y < 0.15) {
          s.mesh.position.y = 0.15;
          s.vel.y = Math.abs(s.vel.y) * 0.35;
          s.vel.x *= 0.65; s.vel.z *= 0.65;
          s.rotVel.multiplyScalar(0.6);
        }
        if (s.life <= 0) s.mesh.visible = false;
      }
    }

    // Update Gore Blood Spray & Sparks
    for (let i = 0; i < this.impacts.length; i++) {
      const p = this.impacts[i];
      if (p.life > 0) {
        p.life -= dt;
        p.vel.y -= (p.isBlood ? 13.5 : 10.5) * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        if (p.mesh.position.y < 0.14) {
          p.mesh.position.y = 0.14;
          p.vel.set(0, 0, 0);
        }
        p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
        if (p.life <= 0) p.mesh.visible = false;
      }
    }

    // Expand Persistent Ground Blood Pools smoothly!
    for (let i = 0; i < this.bloodPools.length; i++) {
      const bp = this.bloodPools[i];
      if (bp.growing) {
        bp.scale += (bp.targetScale - bp.scale) * Math.min(1, dt * 1.9);
        bp.mesh.scale.set(bp.scale, 1, bp.scale);
        if (bp.targetScale - bp.scale < 0.02) bp.growing = false;
      }
    }
  }
}
