// BLACKOUT: OAKHAVEN — Bigger, Narrow No More Room in Hell Quarantine Town (136m x 136m)
// Pitch-black blackout atmosphere, ZERO floating white particles, tight quarantine alleys, 17 dark enterable buildings & 8 mission objectives

import * as THREE from './vendor/three.module.min.js';

export class BlackoutVillage {
  constructor(scene, textures, mapId = 'oakhaven') {
    this.scene = scene;
    this.textures = textures;
    this.mapId = mapId || 'oakhaven';
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.colliders = [];
    this.lightBlockers = [];
    this.shootables = [];
    this.houses = [];
    this.houseLights = [];
    this.virtualLights = [];
    this.dynamicLightPool = [];
    this.pickups = [];
    this.interactables = [];
    this.emergencyLights = [];
    this.sparkLight = null;
    this.sparkTimer = 0;
    this.lightningLight = null;
    this.lightningTimer = 18 + Math.random() * 18;
    this.lightningFlash = 0;
    this.beaconLight = null;
    this.beaconBulb = null;
    this.rainLines = null;
    this.rainGeo = null;
    this._customTextures = [];
    this.nmoGates = {};
    this.elevationZones = [];
    this.isNmoMap = this.mapId === 'nmo_broadway' || this.mapId === 'nmo_shelter' || this.mapId === 'nmo_canals' || this.mapId === 'nmo_subway' || this.mapId === 'nmo_asylum' || this.mapId === 'nmo_hospital' || this.mapId === 'nmo_prison' || this.mapId === 'nmo_docks';
    this.nmoSpawn = this.isNmoMap ? { x: 0, z: 112 } : null;
    this.worldRadius = this.isNmoMap ? 126 : 174; // 348m x 348m massive sandbox maps (51 buildings + woods, canals & undergrounds!), 152m x 244m multi-wing NMRiH marathons!

    this._initMaterials();
    this._buildSkyAndLighting();
    if (this.mapId === 'nmo_broadway') {
      this._buildNmoBroadwayMap();
    } else if (this.mapId === 'nmo_shelter') {
      this._buildNmoShelterMap();
    } else if (this.mapId === 'nmo_canals') {
      this._buildNmoCanalsMap();
    } else if (this.mapId === 'nmo_subway') {
      this._buildNmoSubwayMap();
    } else if (this.mapId === 'nmo_asylum') {
      this._buildNmoAsylumMap();
    } else if (this.mapId === 'nmo_hospital') {
      this._buildNmoHospitalMap();
    } else if (this.mapId === 'nmo_prison') {
      this._buildNmoPrisonMap();
    } else if (this.mapId === 'nmo_docks') {
      this._buildNmoDocksMap();
    } else if (this.mapId === 'hospital') {
      this._buildHospitalMap();
    } else if (this.mapId === 'industrial') {
      this._buildIndustrialMap();
    } else if (this.mapId === 'suburbs') {
      this._buildSuburbsMap();
    } else if (this.mapId === 'bunker') {
      this._buildBunkerMap();
    } else if (this.mapId === 'asylum') {
      this._buildAsylumMap();
    } else if (this.mapId === 'catacombs') {
      this._buildCatacombsMap();
    } else {
      this._buildTerrainAndAlleys();
      this._buildNarrowHouses();
      this._buildSubstationAndTower();
      this._buildClaustrophobicProps();
    }
    if (!this.isNmoMap) {
      this._buildSandboxFarOuterDistrict();
      this._buildSandboxCanalAndUndergroundRing();
      this._buildSandboxOuterWoodsAndOutposts();
    }
    this._mergeStaticMeshes();
    if (this.isNmoMap) {
      this._buildNmoPickups();
    } else {
      this._buildPickups();
    }
    this._buildDarkRain();
    this._buildSpatialGrid();
    this._buildNavGrid();
  }

  dispose() {
    if (this.root) {
      this.scene.remove(this.root);
      this.root.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && m.dispose) m.dispose();
          }
        }
      });
    }
    if (this._customTextures) {
      for (const tx of this._customTextures) {
        if (tx && tx.dispose) tx.dispose();
      }
      this._customTextures.length = 0;
    }
  }

  _pbrMat(set, opts = {}) {
    return new THREE.MeshStandardMaterial({
      map: set.map,
      normalMap: set.normalMap || null,
      normalScale: new THREE.Vector2(opts.ns ?? 1.25, opts.ns ?? 1.25),
      roughnessMap: set.roughnessMap || null,
      roughness: opts.roughness ?? 1.0,
      metalness: opts.metalness ?? 0.05,
      envMapIntensity: opts.env ?? 0.55
    });
  }

  _makeGraffitiTexture(line1, line2 = '') {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 128);
    // Blood smear backdrop
    ctx.fillStyle = 'rgba(72, 8, 8, 0.35)';
    ctx.fillRect(18, 22, 220, 82);
    ctx.fillStyle = '#8e1412';
    ctx.font = 'bold 26px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(line1, 128, 58);
    if (line2) {
      ctx.font = 'bold 20px monospace';
      ctx.fillStyle = '#a41d1a';
      ctx.fillText(line2, 128, 92);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._customTextures.push(tex);
    return tex;
  }

  _initMaterials() {
    const t = this.textures;
    this.mats = {
      ground: this._pbrMat(t.ground, { roughness: 0.98, metalness: 0.0, ns: 1.45, env: 0.03 }),
      road: this._pbrMat(t.road, { roughness: 0.96, metalness: 0.0, ns: 1.55, env: 0.05 }),
      woodExt: this._pbrMat(t.woodExt, { roughness: 0.95, metalness: 0.0, ns: 1.45, env: 0.08 }),
      plaster: this._pbrMat(t.plaster, { roughness: 0.97, metalness: 0.0, ns: 1.4, env: 0.06 }),
      floor: this._pbrMat(t.floor, { roughness: 0.95, metalness: 0.0, ns: 1.3, env: 0.04 }),
      roof: this._pbrMat(t.roof, { roughness: 0.88, metalness: 0.35, ns: 1.5, env: 0.14 }),
      stone: this._pbrMat(t.stone, { roughness: 0.96, metalness: 0.0, ns: 1.55, env: 0.07 }),
      concrete: this._pbrMat(t.concrete || t.stone, { roughness: 0.95, metalness: 0.0, ns: 1.5, env: 0.07 }),
      // Realistic matte Hospital & Industrial Dockyard materials (strictly ZERO floor shine!)
      hospWall: new THREE.MeshStandardMaterial({
        map: t.plaster.map, normalMap: t.plaster.normalMap, color: 0x7e8a86, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.05
      }),
      hospFloor: new THREE.MeshStandardMaterial({
        map: (t.concrete || t.stone).map, normalMap: (t.concrete || t.stone).normalMap, color: 0x454e4c, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.04
      }),
      hospGround: new THREE.MeshStandardMaterial({
        map: t.road.map, normalMap: t.road.normalMap, color: 0x353b3c, roughness: 0.98, metalness: 0.0, envMapIntensity: 0.03
      }),
      canalWater: new THREE.MeshStandardMaterial({
        color: 0x091618, roughness: 0.24, metalness: 0.32, transparent: true, opacity: 0.86, envMapIntensity: 0.22
      }),
      subVault: new THREE.MeshStandardMaterial({
        map: (t.concrete || t.stone).map, normalMap: (t.concrete || t.stone).normalMap, color: 0x262c30, roughness: 0.96, metalness: 0.04, envMapIntensity: 0.04
      }),
      dockAsphalt: new THREE.MeshStandardMaterial({
        map: t.road.map, normalMap: t.road.normalMap, color: 0x2f3438, roughness: 0.97, metalness: 0.0, envMapIntensity: 0.04
      }),
      containerRed: new THREE.MeshStandardMaterial({
        map: t.roof.map, normalMap: t.roof.normalMap, color: 0x5c2620, roughness: 0.88, metalness: 0.34, envMapIntensity: 0.12
      }),
      containerBlue: new THREE.MeshStandardMaterial({
        map: t.roof.map, normalMap: t.roof.normalMap, color: 0x203546, roughness: 0.88, metalness: 0.34, envMapIntensity: 0.12
      }),
      containerOlive: new THREE.MeshStandardMaterial({
        map: t.roof.map, normalMap: t.roof.normalMap, color: 0x2f3b28, roughness: 0.89, metalness: 0.32, envMapIntensity: 0.11
      }),
      containerOchre: new THREE.MeshStandardMaterial({
        map: t.roof.map, normalMap: t.roof.normalMap, color: 0x624d25, roughness: 0.89, metalness: 0.30, envMapIntensity: 0.11
      }),
      chainlink: new THREE.MeshStandardMaterial({
        map: t.chainlink, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.65, metalness: 0.55, envMapIntensity: 0.18
      }),
      bark: this._pbrMat(t.bark, { roughness: 0.98, metalness: 0.0, ns: 1.55, env: 0.04 }),
      gunmetal: this._pbrMat(t.gunmetal, { roughness: 0.55, metalness: 0.72, ns: 0.95, envMapIntensity: 0.25 }),
      darkWood: new THREE.MeshStandardMaterial({
        map: t.woodExt.map, normalMap: t.woodExt.normalMap, color: 0x5c4a3c, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.06
      }),
      metalDark: new THREE.MeshStandardMaterial({
        map: t.gunmetal.map, normalMap: t.gunmetal.normalMap, color: 0x5a636b, roughness: 0.58, metalness: 0.65, envMapIntensity: 0.22
      }),
      rust: new THREE.MeshStandardMaterial({
        map: t.roof.map, normalMap: t.roof.normalMap, color: 0x7e503a, roughness: 0.90, metalness: 0.32, envMapIntensity: 0.10
      }),
      dumpster: new THREE.MeshStandardMaterial({
        map: t.roof.map, normalMap: t.roof.normalMap, color: 0x26382b, roughness: 0.85, metalness: 0.35, envMapIntensity: 0.12
      }),
      sandbag: new THREE.MeshStandardMaterial({
        map: t.fabric.map, normalMap: t.fabric.normalMap, color: 0x6e624c, roughness: 0.98, metalness: 0.0, envMapIntensity: 0.04
      }),
      glassTint: new THREE.MeshStandardMaterial({
        color: 0x070b0f, roughness: 0.22, metalness: 0.25, envMapIntensity: 0.32
      }),
      tireRubber: new THREE.MeshStandardMaterial({
        map: t.fabric.map, color: 0x16181a, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.04
      }),
      foliage: new THREE.MeshStandardMaterial({
        map: t.foliageCard, alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.98, metalness: 0.0, envMapIntensity: 0.03
      }),
      windowDark: new THREE.MeshStandardMaterial({
        map: t.windowDark, roughness: 0.24, metalness: 0.22, envMapIntensity: 0.20
      }),
      windowWarm: new THREE.MeshStandardMaterial({
        map: t.windowWarm, emissive: new THREE.Color(0xc47624), emissiveIntensity: 0.82, roughness: 0.25
      }),
      windowClinic: new THREE.MeshStandardMaterial({
        map: t.windowClinic, emissive: new THREE.Color(0x42a878), emissiveIntensity: 0.75, roughness: 0.25
      }),
      windowRed: new THREE.MeshStandardMaterial({
        map: t.windowRed, emissive: new THREE.Color(0xb01c14), emissiveIntensity: 0.85, roughness: 0.25
      }),
      sign: new THREE.MeshStandardMaterial({ map: t.sign, normalMap: t.woodExt.normalMap, roughness: 0.94, envMapIntensity: 0.06 }),
      // Shared vehicle materials (allows static batcher to merge all 7 vehicles into single draw calls!)
      vehPolice: new THREE.MeshStandardMaterial({ map: t.gunmetal.map, normalMap: t.gunmetal.normalMap, color: 0x161f2b, roughness: 0.44, metalness: 0.55, envMapIntensity: 0.45 }),
      vehAmb: new THREE.MeshStandardMaterial({ map: t.plaster.map, normalMap: t.plaster.normalMap, color: 0x9ca4a8, roughness: 0.56, metalness: 0.18, envMapIntensity: 0.35 }),
      vehVan: new THREE.MeshStandardMaterial({ map: t.roof.map, normalMap: t.roof.normalMap, color: 0x3b444a, roughness: 0.72, metalness: 0.52, envMapIntensity: 0.35 }),
      vehHl: new THREE.MeshStandardMaterial({ color: 0xbac4ce, roughness: 0.2, metalness: 0.4 }),
      vehTl: new THREE.MeshStandardMaterial({ color: 0x6e1210, emissive: 0x3b0806, emissiveIntensity: 0.45, roughness: 0.25 }),
      vehBarR: new THREE.MeshBasicMaterial({ color: 0xd02222 }),
      vehBarB: new THREE.MeshBasicMaterial({ color: 0x2266dd }),
      vehStripe: new THREE.MeshStandardMaterial({ color: 0x8a1816, roughness: 0.55 }),
      // Shared pickup materials
      pkAmmo: new THREE.MeshStandardMaterial({ color: 0x3b492d, roughness: 0.78 }),
      pkAmmoStripe: new THREE.MeshBasicMaterial({ color: 0xc99632 }),
      pkMed: new THREE.MeshStandardMaterial({ color: 0xbcc4c6, roughness: 0.62 }),
      pkCross: new THREE.MeshBasicMaterial({ color: 0xb81e18 }),
      pkFuse: new THREE.MeshStandardMaterial({ color: 0x1a5675, emissive: 0x1680b8, emissiveIntensity: 0.85, metalness: 0.7 }),
      pkDogtag: new THREE.MeshStandardMaterial({ color: 0xc8d2dc, emissive: 0x5c7c98, emissiveIntensity: 0.55, metalness: 0.9, roughness: 0.25 }),
      pkRelic: new THREE.MeshStandardMaterial({ color: 0x451212, emissive: 0xb81812, emissiveIntensity: 0.95, roughness: 0.85 }),
      pkBlackbox: new THREE.MeshStandardMaterial({ color: 0xc84a14, emissive: 0x802a08, emissiveIntensity: 0.7, roughness: 0.55, metalness: 0.4 }),
      // Gruesome matte dried blood & drag smears for horror atmosphere (zero plastic shine!)
      bloodDecal: new THREE.MeshStandardMaterial({ color: 0x3a0707, roughness: 0.78, metalness: 0.06, envMapIntensity: 0.08 }),
      // Shared horror interior furniture materials (merged cleanly by static batcher -> near-0 draw call cost!)
      mattress: new THREE.MeshStandardMaterial({ map: t.fabric.map, normalMap: t.fabric.normalMap, color: 0x7b7361, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.04 }),
      bodyBag: new THREE.MeshStandardMaterial({ map: t.fabric.map, color: 0x161c1a, roughness: 0.42, metalness: 0.14, envMapIntensity: 0.24 }),
      cardboard: new THREE.MeshStandardMaterial({ map: t.woodExt.map, color: 0x6b533b, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.04 }),
      candleWax: new THREE.MeshStandardMaterial({ color: 0xc2b698, roughness: 0.85, metalness: 0.0 }),
      candleFlame: new THREE.MeshBasicMaterial({ color: 0xff9a2e }),
      paperDebris: new THREE.MeshStandardMaterial({ color: 0x9b9282, roughness: 0.95, metalness: 0.0 })
    };
    this._haloMats = {};
    this._haloGeo = new THREE.RingGeometry(0.22, 0.3, 12);
  }

  _buildSkyAndLighting() {
    // TRUE PITCH-BLACK BLACKOUT HORROR (Oppressive fog swallows alleys just beyond your flashlight!)
    const isAsylum = this.mapId === 'asylum' || this.mapId === 'nmo_asylum';
    const isCatacombs = this.mapId === 'catacombs';
    const fogHex = isAsylum ? 0x050102 : isCatacombs ? 0x020408 : 0x000000;
    const fogDensity = (isAsylum || isCatacombs) ? 0.052 : (this.mapId === 'hospital' || this.mapId === 'bunker' ? 0.047 : 0.043);
    this.scene.background = new THREE.Color(fogHex);
    this.scene.fog = new THREE.FogExp2(fogHex, fogDensity);
    if (this.textures.envMap) {
      this.scene.environment = this.textures.envMap;
    }

    // Suffocating pitch-black ambient so dark rooms are terrifying without a flashlight!
    this.hemiLight = new THREE.HemisphereLight(isAsylum ? 0x0c0406 : isCatacombs ? 0x060b14 : 0x05080d, 0x010102, 0.016);
    this.root.add(this.hemiLight);

    // Cold dead moonlight rim — never washes out the darkness
    this.moonLight = new THREE.DirectionalLight(isCatacombs ? 0x1b2b42 : 0x131d2b, isCatacombs ? 0.022 : 0.014);
    this.moonLight.position.set(-40, 62, -30);
    this.root.add(this.moonLight);

    // Dramatic storm lightning (briefly silhouettes looming horrors in the fog!)
    this.lightningLight = new THREE.DirectionalLight(isAsylum ? 0xff7070 : 0x98bdf8, 0);
    this.lightningLight.position.set(30, 85, 18);
    this.root.add(this.lightningLight);
    this.lightningTimer = (isAsylum || isCatacombs) ? (7 + Math.random() * 9) : (11 + Math.random() * 13);

    // Fixed 3-slot pooled PointLights: ALWAYS visible=true (intensity=0 when idle) so Three.js NEVER recompiles shaders!
    this.dynamicLightPool = [];
    for (let i = 0; i < 3; i++) {
      const pl = new THREE.PointLight(0xffa042, 0, 14, 1.8);
      pl.position.set(0, -50, 0);
      this.root.add(pl);
      this.dynamicLightPool.push(pl);
    }
    this.wardenVirtualLight = this._addVirtualLight(0xff2814, 0, 12, 1.8, 0, -50, 0);
  }

  _addVirtualLight(hexColor, intensity, distance, decay = 1.8, x = 0, y = 0, z = 0) {
    const vl = {
      position: new THREE.Vector3(x, y, z),
      color: new THREE.Color(hexColor),
      intensity,
      distance,
      decay
    };
    this.virtualLights.push(vl);
    return vl;
  }

  _buildTerrainAndAlleys() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(250, 250), this.mats.ground);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);
    this.shootables.push(ground);

    const addLane = (w, d, x, z, y = 0.02) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mats.road);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };

    // Standardized non-overlapping road layers (ALL N-S at y=0.016, ALL E-W at y=0.024 -> ZERO z-fighting!)
    addLane(4.6, 184, 0, 0, 0.016);
    addLane(184, 4.6, 0, 0, 0.024);

    // Inner tight back-alleys wrapping behind core houses
    addLane(3.2, 130, -19.5, 0, 0.016);
    addLane(3.2, 130, 19.5, 0, 0.016);

    // Mid Quarantine Ring Streets
    addLane(4.0, 174, -40, 0, 0.016);
    addLane(4.0, 174, 40, 0, 0.016);
    addLane(174, 4.0, 0, -39, 0.024);
    addLane(174, 4.0, 0, 39, 0.024);

    // Expanded Outer District Ring Boulevard (±67m & ±86m patrol lanes!)
    addLane(3.8, 174, -67, 0, 0.016);
    addLane(3.8, 174, 67, 0, 0.016);
    addLane(174, 3.8, 0, -67, 0.024);
    addLane(174, 3.8, 0, 67, 0.024);
    addLane(3.2, 176, -86, 0, 0.016);
    addLane(3.2, 176, 86, 0, 0.016);
    addLane(176, 3.2, 0, -86, 0.024);
    addLane(176, 3.2, 0, 86, 0.024);
  }

  _addBox(w, h, d, x, y, z, mat, collide = true, shootable = true, castShadow = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.castShadow = castShadow;
    this.root.add(mesh);
    if (collide) {
      this.colliders.push({
        minX: x - w / 2, maxX: x + w / 2,
        minY: y - h / 2, maxY: y + h / 2,
        minZ: z - d / 2, maxZ: z + d / 2
      });
    }
    if (collide || shootable) {
      this.lightBlockers.push({
        minX: x - w / 2, maxX: x + w / 2,
        minY: y - h / 2, maxY: y + h / 2,
        minZ: z - d / 2, maxZ: z + d / 2
      });
    }
    if (shootable) this.shootables.push(mesh);
    return mesh;
  }

  _addWallGraffiti(text1, text2, x, y, z, ry) {
    const mat = new THREE.MeshBasicMaterial({
      map: this._makeGraffitiTexture(text1, text2),
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.05), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    this.root.add(m);
  }

  _buildHouse(cfg) {
    const {
      id, name, x, z, w, d, h = 3.55, doorSide = 'S', lightType = 'none',
      stone = false, graffiti = null, extMat: customExtMat = null, floorMat: customFloorMat = null, flatRoof = false
    } = cfg;
    const extMat = customExtMat || (stone ? this.mats.stone : this.mats.woodExt);
    const floorMat = customFloorMat || (stone ? this.mats.stone : this.mats.floor);
    const wallT = 0.34;
    const doorW = 1.85; // Tense yet clean doorway width so players & zombies never snag on jambs!
    const doorH = 2.45;

    // Foundation & creaky floorboards / concrete slab
    const found = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.2, d + 0.22), this.mats.stone);
    found.position.set(x, 0.05, z);
    this.root.add(found);

    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.12, d - 0.14), floorMat);
    floorMesh.position.set(x, 0.11, z);
    floorMesh.receiveShadow = true;
    this.root.add(floorMesh);
    this.shootables.push(floorMesh);

    // Oppressive low ceiling + exposed rafters (casts shadows & blocks upward flashlight bleed!)
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), this.mats.plaster);
    ceil.position.set(x, h, z);
    ceil.castShadow = true;
    ceil.receiveShadow = true;
    this.root.add(ceil);
    this.lightBlockers.push({
      minX: x - w / 2, maxX: x + w / 2,
      minY: h - 0.08, maxY: h + 0.08,
      minZ: z - d / 2, maxZ: z + d / 2
    });
    for (let b = -1; b <= 1; b++) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(w - 0.25, 0.16, 0.18), flatRoof ? this.mats.metalDark : this.mats.darkWood);
      beam.position.set(x, h - 0.14, z + b * (d * 0.28));
      this.root.add(beam);
    }

    if (flatRoof) {
      // Realistic concrete parapet roof + HVAC unit & exhaust stack (Hospital / Industrial wings!)
      const parapetH = 0.55;
      const pN = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, parapetH, 0.24), this.mats.concrete);
      pN.position.set(x, h + parapetH / 2, z - d / 2);
      const pS = pN.clone(); pS.position.z = z + d / 2;
      const pW = new THREE.Mesh(new THREE.BoxGeometry(0.24, parapetH, d + 0.2), this.mats.concrete);
      pW.position.set(x - w / 2, h + parapetH / 2, z);
      const pE = pW.clone(); pE.position.x = x + w / 2;
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.85, 1.3), this.mats.metalDark);
      hvac.position.set(x - w * 0.18, h + 0.5, z + d * 0.14);
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.72, 10), this.mats.rust);
      vent.position.set(x + w * 0.24, h + 0.44, z - d * 0.18);
      this.root.add(pN, pS, pW, pE, hvac, vent);
    } else {
      // Pitched corrugated roof + closed gables + chimney
      const roofPeak = 1.75;
      const halfSpan = w / 2 + 0.52;
      const slopeLen = Math.hypot(halfSpan, roofPeak);
      const angle = Math.atan2(roofPeak, halfSpan);

      const roofL = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.14, d + 0.9), this.mats.roof);
      roofL.position.set(x - halfSpan / 2, h + roofPeak / 2 + 0.04, z);
      roofL.rotation.z = angle;
      const roofR = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.14, d + 0.9), this.mats.roof);
      roofR.position.set(x + halfSpan / 2, h + roofPeak / 2 + 0.04, z);
      roofR.rotation.z = -angle;
      this.root.add(roofL, roofR);

      const gableShape = new THREE.Shape();
      gableShape.moveTo(-w / 2, 0); gableShape.lineTo(w / 2, 0); gableShape.lineTo(0, roofPeak); gableShape.closePath();
      const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.24, bevelEnabled: false });
      const gF = new THREE.Mesh(gableGeo, extMat); gF.position.set(x, h, z + d / 2 - 0.24);
      const gB = new THREE.Mesh(gableGeo, extMat); gB.position.set(x, h, z - d / 2);
      this.root.add(gF, gB);

      const chim = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.0, 0.85), this.mats.stone);
      chim.position.set(x + w * 0.24, h + roofPeak * 0.72, z - d * 0.22);
      const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.14, 1.02), this.mats.concrete);
      chimCap.position.set(x + w * 0.24, h + roofPeak * 0.72 + 1.04, z - d * 0.22);
      const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.45, 10), this.mats.rust);
      flue.position.set(x + w * 0.24, h + roofPeak * 0.72 + 1.3, z - d * 0.22);
      this.root.add(chim, chimCap, flue);
    }

    // Exterior corner timber/concrete pilasters + rain gutters & downspout!
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.24, h + 0.12, 0.24), stone ? this.mats.concrete : this.mats.darkWood);
        trim.position.set(x + sx * (w / 2 + 0.04), h / 2, z + sz * (d / 2 + 0.04));
        this.root.add(trim);
      }
      // Metal roof eave gutter running full length
      const gutter = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, d + 0.85, 8), this.mats.metalDark);
      gutter.rotation.x = Math.PI / 2;
      gutter.position.set(x + sx * (w / 2 + 0.46), h - 0.08, z);
      this.root.add(gutter);
    }
    const downspout = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, h - 0.1, 8), this.mats.metalDark);
    downspout.position.set(x + w / 2 + 0.22, h / 2 - 0.05, z + d / 2 - 0.18);
    this.root.add(downspout);

    // Walls with tight doorways, concrete entry step, porch support posts & paneled ajar doors
    const buildWallNS = (wz, hasDoor) => {
      if (!hasDoor) {
        this._addBox(w, h, wallT, x, h / 2, wz, extMat, true, true, true);
      } else {
        const segW = (w - doorW) / 2;
        this._addBox(segW, h, wallT, x - w / 2 + segW / 2, h / 2, wz, extMat, true, true, true);
        this._addBox(segW, h, wallT, x + w / 2 - segW / 2, h / 2, wz, extMat, true, true, true);
        const topH = h - doorH;
        this._addBox(doorW, topH, wallT, x, doorH + topH / 2, wz, extMat, false, true, true);
        this._addBox(0.14, doorH, wallT + 0.12, x - doorW / 2, doorH / 2, wz, this.mats.darkWood, false, false, true);
        this._addBox(0.14, doorH, wallT + 0.12, x + doorW / 2, doorH / 2, wz, this.mats.darkWood, false, false, true);
        this._addBox(doorW + 0.24, 0.14, wallT + 0.14, x, doorH + 0.06, wz, this.mats.darkWood, false, false, true);

        const dirSign = wz > z ? -1 : 1;
        const doorGrp = new THREE.Group();
        doorGrp.position.set(x - doorW / 2 + 0.08, 0.11, wz);
        doorGrp.rotation.y = dirSign * 1.12;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.92, doorH - 0.12, 0.07), this.mats.darkWood);
        slab.position.set(0.46, (doorH - 0.12) / 2, 0);
        slab.castShadow = true; slab.receiveShadow = true;
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.095), this.mats.darkWood);
        brace.position.set(0.46, 0.92, 0);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), this.mats.metalDark);
        knob.position.set(0.80, 1.02, 0.055);
        doorGrp.add(slab, brace, knob);
        this.root.add(doorGrp);

        // Porch awning + timber support posts + concrete entry step
        const outDir = wz > z ? 1 : -1;
        const outZ = wz + outDir * 0.85;
        const awning = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 1.55), this.mats.roof);
        awning.position.set(x, doorH + 0.44, outZ);
        awning.rotation.x = outDir * 0.18;
        const step = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.85), this.mats.concrete);
        step.position.set(x, 0.07, wz + outDir * 0.48);
        step.receiveShadow = true;
        this.root.add(awning, step);
        for (const px of [-1.22, 1.22]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, doorH + 0.28, 0.11), this.mats.darkWood);
          post.position.set(x + px, (doorH + 0.28) / 2, wz + outDir * 1.42);
          this.root.add(post);
        }
      }
    };

    const buildWallEW = (wx, hasDoor) => {
      if (!hasDoor) {
        this._addBox(wallT, h, d, wx, h / 2, z, extMat, true, true, true);
      } else {
        const segD = (d - doorW) / 2;
        this._addBox(wallT, h, segD, wx, h / 2, z - d / 2 + segD / 2, extMat, true, true, true);
        this._addBox(wallT, h, segD, wx, h / 2, z + d / 2 - segD / 2, extMat, true, true, true);
        const topH = h - doorH;
        this._addBox(wallT, topH, doorW, wx, doorH + topH / 2, z, extMat, false, true);
        this._addBox(wallT + 0.12, doorH, 0.14, wx, doorH / 2, z - doorW / 2, this.mats.darkWood, false, false);
        this._addBox(wallT + 0.12, doorH, 0.14, wx, doorH / 2, z + doorW / 2, this.mats.darkWood, false, false);
        this._addBox(wallT + 0.14, 0.14, doorW + 0.24, wx, doorH + 0.06, z, this.mats.darkWood, false, false);

        const dirSign = wx > x ? -1 : 1;
        const doorGrp = new THREE.Group();
        doorGrp.position.set(wx, 0.11, z - doorW / 2 + 0.08);
        doorGrp.rotation.y = dirSign * 1.12;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.07, doorH - 0.12, 0.92), this.mats.darkWood);
        slab.position.set(0, (doorH - 0.12) / 2, 0.46);
        slab.castShadow = true; slab.receiveShadow = true;
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.12, 0.84), this.mats.darkWood);
        brace.position.set(0, 0.92, 0.46);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), this.mats.metalDark);
        knob.position.set(0.055, 1.02, 0.80);
        doorGrp.add(slab, brace, knob);
        this.root.add(doorGrp);

        const outDir = wx > x ? 1 : -1;
        const outX = wx + outDir * 0.85;
        const awning = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 2.8), this.mats.roof);
        awning.position.set(outX, doorH + 0.44, z);
        awning.rotation.z = -outDir * 0.18;
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.14, 2.1), this.mats.concrete);
        step.position.set(wx + outDir * 0.48, 0.07, z);
        step.receiveShadow = true;
        this.root.add(awning, step);
        for (const pz of [-1.22, 1.22]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, doorH + 0.28, 0.11), this.mats.darkWood);
          post.position.set(wx + outDir * 1.42, (doorH + 0.28) / 2, z + pz);
          this.root.add(post);
        }
      }
    };

    buildWallNS(z - d / 2, doorSide === 'N');
    buildWallNS(z + d / 2, doorSide === 'S');
    buildWallEW(x - w / 2, doorSide === 'W');
    buildWallEW(x + w / 2, doorSide === 'E');

    // CLAUSTROPHOBIC INTERIOR ROOM DIVIDER — ALWAYS leaves a clear >= 2.6m corridor straight to the doorway!
    if (w >= 8 && d >= 7) {
      if (doorSide === 'E' || doorSide === 'W') {
        const partW = w * 0.46;
        const sideX = doorSide === 'E' ? (x - w / 2 + partW / 2 + 0.18) : (x + w / 2 - partW / 2 - 0.18);
        this._addBox(partW, h - 0.12, 0.22, sideX, h / 2, z - 0.15, this.mats.plaster, true, true);
      } else {
        const partW = w * 0.44;
        const partZ = doorSide === 'N' ? (z + d * 0.08) : (z - d * 0.08);
        this._addBox(partW, h - 0.12, 0.22, x - w / 2 + partW / 2 + 0.18, h / 2, partZ, this.mats.plaster, true, true);
      }
    }

    if (graffiti) {
      this._addWallGraffiti(graffiti[0], graffiti[1] || '', x, 1.85, z - d / 2 + 0.2, 0);
    }

    // Deep recessed framed windows + lintels + crooked boarded-up planks on dark houses!
    const winMat =
      lightType === 'warm' || lightType === 'candle' ? this.mats.windowWarm :
      lightType === 'clinic' ? this.mats.windowClinic :
      lightType === 'red' ? this.mats.windowRed :
      this.mats.windowDark;

    const addWindow = (wx, wy, wz, ry) => {
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      wg.rotation.y = ry;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.3), winMat);
      pane.position.z = 0.02;
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.11, 0.24), stone ? this.mats.concrete : this.mats.darkWood);
      sill.position.set(0, -0.68, 0.06);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.12, 0.20), stone ? this.mats.concrete : this.mats.darkWood);
      lintel.position.set(0, 0.70, 0.05);
      const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.36, 0.14), this.mats.darkWood);
      jambL.position.set(-0.74, 0, 0.04);
      const jambR = jambL.clone(); jambR.position.x = 0.74;
      wg.add(pane, sill, lintel, jambL, jambR);

      // Crooked nailed quarantine planks over unlit dark windows (signature NMRiH horror realism!)
      if (lightType === 'none') {
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.17, 0.045), this.mats.woodExt);
        b1.position.set(0, 0.24, 0.11); b1.rotation.z = 0.09;
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.17, 0.045), this.mats.woodExt);
        b2.position.set(0, -0.18, 0.12); b2.rotation.z = -0.11;
        wg.add(b1, b2);
      }
      this.root.add(wg);
    };
    if (doorSide !== 'S') addWindow(x, 1.95, z + d / 2 + 0.19, 0);
    if (doorSide !== 'N') addWindow(x, 1.95, z - d / 2 - 0.19, Math.PI);
    if (doorSide !== 'E') addWindow(x + w / 2 + 0.19, 1.95, z, Math.PI / 2);
    if (doorSide !== 'W') addWindow(x - w / 2 - 0.19, 1.95, z, -Math.PI / 2);

    // Interior furniture (placed neatly in back corners — never blocking the doorway!)
    const tableX = x + (doorSide === 'E' ? -w * 0.28 : w * 0.28);
    const tableZ = z + (doorSide === 'N' ? d * 0.28 : -d * 0.28);
    this._addBox(1.75, 0.1, 0.95, tableX, 0.94, tableZ, this.mats.darkWood, true, true);
    for (const [lx, lz] of [[-0.78, -0.38], [0.78, -0.38], [-0.78, 0.38], [0.78, 0.38]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.84, 8), this.mats.darkWood);
      leg.position.set(tableX + lx, 0.5, tableZ + lz);
      this.root.add(leg);
    }

    const drumX = x + (doorSide === 'W' ? w * 0.30 : -w * 0.30);
    const drumZ = z + (doorSide === 'S' ? -d * 0.30 : d * 0.30);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.0, 12), this.mats.rust);
    drum.position.set(drumX, 0.65, drumZ);
    this.root.add(drum);
    this.colliders.push({ minX: drumX - 0.38, maxX: drumX + 0.38, minZ: drumZ - 0.38, maxZ: drumZ + 0.38, maxY: 1.15 });

    // Exact doorway navigation waypoints so zombies & props NEVER block any entrance!
    let doorPos, doorInPos, doorOutPos;
    if (doorSide === 'N') {
      doorPos = new THREE.Vector3(x, 0, z - d / 2);
      doorInPos = new THREE.Vector3(x, 0, z - d / 2 + 1.65);
      doorOutPos = new THREE.Vector3(x, 0, z - d / 2 - 2.2);
    } else if (doorSide === 'S') {
      doorPos = new THREE.Vector3(x, 0, z + d / 2);
      doorInPos = new THREE.Vector3(x, 0, z + d / 2 - 1.65);
      doorOutPos = new THREE.Vector3(x, 0, z + d / 2 + 2.2);
    } else if (doorSide === 'E') {
      doorPos = new THREE.Vector3(x + w / 2, 0, z);
      doorInPos = new THREE.Vector3(x + w / 2 - 1.65, 0, z);
      doorOutPos = new THREE.Vector3(x + w / 2 + 2.2, 0, z);
    } else {
      doorPos = new THREE.Vector3(x - w / 2, 0, z);
      doorInPos = new THREE.Vector3(x - w / 2 + 1.65, 0, z);
      doorOutPos = new THREE.Vector3(x - w / 2 - 2.2, 0, z);
    }

    // Rich, creepy survival-horror interior props, furniture, clutter, blood trails & hanging chains!
    this._furnishHouseHorrorInterior({
      id, name, x, z, w, d, h, doorSide, lightType, graffiti,
      tableX, tableZ, drumX, drumZ, doorPos, doorInPos
    });

    // Eerie flickering lights ONLY in key houses (most houses are 100% PITCH-BLACK!)
    if (lightType !== 'none') {
      const colorMap = { warm: 0xffa042, clinic: 0x6ee8b5, red: 0xff2418, candle: 0xff8830 };
      const intensityMap = { warm: 5.8, clinic: 6.8, red: 5.0, candle: 4.5 };
      const distMap = { warm: 11, clinic: 12.5, red: 10.5, candle: 11 };
      const pLight = this._addVirtualLight(colorMap[lightType], intensityMap[lightType], distMap[lightType], 1.8, x, lightType === 'candle' ? 1.45 : h - 0.6, z);

      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.52, 6), this.mats.metalDark);
      cord.position.set(x, h - 0.28, z);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshBasicMaterial({ color: colorMap[lightType] }));
      bulb.position.copy(pLight.position);
      bulb.userData.dynamic = true;
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: this.textures.glow, color: colorMap[lightType], blending: THREE.AdditiveBlending, transparent: true, opacity: 0.65, depthWrite: false })
      );
      glow.position.copy(pLight.position);
      glow.scale.set(0.75, 0.75, 1);
      this.root.add(cord, bulb, glow);

      this.houseLights.push({
        light: pLight, bulbMesh: bulb, glowSprite: glow,
        baseIntensity: intensityMap[lightType], type: lightType, phase: Math.random() * 100
      });
    }

    this.houses.push({
      id, name, doorSide, hasLight: lightType !== 'none', lightType, x, z, w, d,
      minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      tablePos: new THREE.Vector3(tableX, 1.05, tableZ),
      centerPos: new THREE.Vector3(x, 0.22, z),
      doorPos, doorInPos, doorOutPos
    });
  }

  // =========================================================================
  // SCARY, OBJECT-FILLED HOUSE INTERIORS (Theme-Matched Props + Gore + Clutter)
  // Every solid prop strictly avoids doorPos/doorInPos so ZERO doorways block!
  // =========================================================================
  _furnishHouseHorrorInterior({ id, name, x, z, w, d, h, doorSide, lightType, graffiti, tableX, tableZ, drumX, drumZ, doorPos, doorInPos }) {
    const hash = Math.abs(Math.round(x * 13 + z * 29 + (id ? id.charCodeAt(0) * 17 : 7)));
    const nm = String(name || '').toUpperCase();
    const isMedical = this.mapId === 'hospital' || this.mapId === 'asylum' || this.mapId === 'nmo_asylum' || this.mapId === 'nmo_hospital' ||
      /WARD|MORGUE|CLINIC|PHARM|AUTOPSY|SHOCK|CELL|TRIAGE|LAB|MEDICAL|LOBOTOMY|HYDRO|ISOLATION|DISPENSARY|SEDATIVE|SURG|ICU|BLOOD/.test(nm);
    const isCrypt = this.mapId === 'catacombs' ||
      /CRYPT|TOMB|CHAPEL|ABBEY|CATHEDRAL|FUNERAL|OSSUARY|SEPULCHER|SHRINE|COFFIN|MORTUARY|RELIQUARY/.test(nm);
    const isIndustrial = this.mapId === 'industrial' || this.mapId === 'bunker' || this.mapId === 'nmo_subway' || this.mapId === 'nmo_canals' || this.mapId === 'nmo_shelter' || this.mapId === 'nmo_prison' || this.mapId === 'nmo_docks' ||
      /GARAGE|WAREHOUSE|VAULT|PUMP|BOILER|TURBINE|TUNNEL|BUNKER|DEPOT|SHED|CONTROL|LOCK|MILL|STATION|SILO|SUBWAY|SEWER|SLUICE|BARGE|GENERATOR|PRISON|CELLBLOCK|CARGO|HARBOR|DRYDOCK|FREIGHT/.test(nm);

    const floorY = 0.17;
    const isSafe = (px, pz, rad = 0.65) => {
      if (px - rad < x - w / 2 + 0.42 || px + rad > x + w / 2 - 0.42) return false;
      if (pz - rad < z - d / 2 + 0.42 || pz + rad > z + d / 2 - 0.42) return false;
      if (Math.hypot(px - doorPos.x, pz - doorPos.z) < 2.35 + rad) return false;
      if (Math.hypot(px - doorInPos.x, pz - doorInPos.z) < 1.85 + rad) return false;
      if (Math.hypot(px - tableX, pz - tableZ) < 1.25 + rad) return false;
      if (Math.hypot(px - drumX, pz - drumZ) < 0.85 + rad) return false;
      return true;
    };

    // 1. Knocked-Over / Tilted Wooden Chair beside the table (violent struggle storytelling!)
    const chX = tableX + (tableX > x ? -0.95 : 0.95);
    const chZ = tableZ + (tableZ > z ? -0.78 : 0.78);
    if (Math.hypot(chX - doorInPos.x, chZ - doorInPos.z) > 1.55) {
      const chair = new THREE.Group();
      chair.position.set(chX, floorY + 0.24, chZ);
      chair.rotation.set(0.0, (hash % 7) * 0.85, (hash % 2 === 0 ? 1.28 : -1.22)); // knocked sideways on floor!
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.46), this.mats.darkWood);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.055), this.mats.darkWood);
      back.position.set(0, 0.26, -0.21);
      chair.add(seat, back);
      for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.44, 0.045), this.mats.darkWood);
        leg.position.set(lx, -0.22, lz);
        chair.add(leg);
      }
      this.root.add(chair);
    }

    // 2. Tall Multi-Tier Steel / Wooden Shelving Rack flush against a side wall + crooked supply tins & boxes!
    const shelfAlongZ = (doorSide === 'N' || doorSide === 'S');
    const shelfX = shelfAlongZ
      ? (x + (tableX > x ? -w / 2 + 0.58 : w / 2 - 0.58))
      : (x + (doorSide === 'E' ? -w * 0.16 : w * 0.16));
    const shelfZ = shelfAlongZ
      ? (z + (doorSide === 'N' ? d * 0.18 : -d * 0.18))
      : (z + (tableZ > z ? -d / 2 + 0.58 : d / 2 - 0.58));
    if (isSafe(shelfX, shelfZ, 0.55)) {
      const shGrp = new THREE.Group();
      shGrp.position.set(shelfX, floorY, shelfZ);
      if (shelfAlongZ) shGrp.rotation.y = Math.PI / 2;
      const frameMat = isIndustrial || isMedical ? this.mats.metalDark : this.mats.darkWood;
      for (const [px, pz] of [[-0.86, -0.22], [0.86, -0.22], [-0.86, 0.22], [0.86, 0.22]]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.88, 0.055), frameMat);
        post.position.set(px, 0.94, pz);
        shGrp.add(post);
      }
      for (const sy of [0.22, 0.72, 1.24, 1.76]) {
        const board = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.045, 0.48), frameMat);
        board.position.y = sy;
        shGrp.add(board);
      }
      // Cluttered crooked cardboard boxes, rusted tins & medical jars on the shelves!
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, 0.34), this.mats.cardboard);
      b1.position.set(-0.48, 0.90, 0); b1.rotation.y = 0.18;
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.32), this.mats.cardboard);
      b2.position.set(0.42, 1.40, 0.02); b2.rotation.y = -0.25;
      const tin1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 7), this.mats.rust);
      tin1.position.set(0.08, 0.85, -0.04);
      const tin2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.20, 7), isMedical ? this.mats.pkMed : this.mats.containerOlive);
      tin2.position.set(-0.18, 1.36, 0.05);
      shGrp.add(b1, b2, tin1, tin2);
      this.root.add(shGrp);
      const sxHalf = shelfAlongZ ? 0.30 : 0.94;
      const szHalf = shelfAlongZ ? 0.94 : 0.30;
      this.colliders.push({ minX: shelfX - sxHalf, maxX: shelfX + sxHalf, minZ: shelfZ - szHalf, maxZ: shelfZ + szHalf, minY: floorY, maxY: floorY + 1.88 });
    }

    // 3. Theme-Matched Creepy Horror Centerpiece in the Back Room (Gurney + Body Bag / Open Coffin / Iron Bed / Steel Workbench!)
    const backSignX = doorSide === 'E' ? -1 : doorSide === 'W' ? 1 : (tableX > x ? -1 : 1);
    const backSignZ = doorSide === 'S' ? -1 : doorSide === 'N' ? 1 : (tableZ > z ? -1 : 1);
    const centerCands = [
      [x + backSignX * (w * 0.24), z + backSignZ * (d * 0.16)],
      [x + backSignX * (w * 0.22), z - backSignZ * (d * 0.22)],
      [x + backSignX * (w * 0.14), z + backSignZ * (d * 0.26)],
      [x - backSignX * (w * 0.22), z + backSignZ * (d * 0.24)]
    ];
    let propX = null, propZ = null;
    for (const [cx, cz] of centerCands) {
      if (isSafe(cx, cz, 0.58)) { propX = cx; propZ = cz; break; }
    }
    if (propX !== null) {
      if (isMedical) {
        // Bloody Hospital Gurney + Dark Vinyl Forensic Body Bag + Tall Steel IV Drip Stand!
        const gGrp = new THREE.Group();
        gGrp.position.set(propX, floorY, propZ);
        gGrp.rotation.y = (doorSide === 'E' || doorSide === 'W') ? Math.PI / 2 : 0;
        const deck = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.10, 0.78), this.mats.metalDark);
        deck.position.y = 0.74;
        const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.12, 0.72), this.mats.mattress);
        sheet.position.y = 0.84;
        // Dark eerie forensic body bag resting on the gurney!
        const torso = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.26, 0.50), this.mats.bodyBag);
        torso.position.set(-0.08, 1.00, 0);
        const headBump = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 7), this.mats.bodyBag);
        headBump.scale.set(1.15, 0.85, 0.95);
        headBump.position.set(0.68, 1.00, 0);
        const bloodStain = new THREE.Mesh(new THREE.CircleGeometry(0.32, 8), this.mats.bloodDecal);
        bloodStain.rotation.x = -Math.PI / 2;
        bloodStain.position.set(0.12, 0.91, 0.08);
        gGrp.add(deck, sheet, torso, headBump, bloodStain);
        for (const [lx, lz] of [[-0.84, -0.32], [0.84, -0.32], [-0.84, 0.32], [0.84, 0.32]]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.74, 6), this.mats.metalDark);
          leg.position.set(lx, 0.37, lz);
          gGrp.add(leg);
        }
        // IV Drip Pole right next to gurney
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.85, 6), this.mats.metalDark);
        pole.position.set(0.95, 0.92, -0.45);
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.06), this.mats.pkMed);
        bag.position.set(0.95, 1.66, -0.45);
        gGrp.add(pole, bag);
        this.root.add(gGrp);
        const rot90 = (doorSide === 'E' || doorSide === 'W');
        const hx = rot90 ? 0.44 : 1.02;
        const hz = rot90 ? 1.02 : 0.44;
        this.colliders.push({ minX: propX - hx, maxX: propX + hx, minZ: propZ - hz, maxZ: propZ + hz, minY: floorY, maxY: floorY + 1.02 });
      } else if (isCrypt) {
        // Open Wooden Coffin with Crooked Half-Slid Lid + Glowing Flickering Wax Altar Candles!
        const cGrp = new THREE.Group();
        cGrp.position.set(propX, floorY, propZ);
        cGrp.rotation.y = (doorSide === 'E' || doorSide === 'W') ? Math.PI / 2 : 0;
        const base = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.46, 0.76), this.mats.darkWood);
        base.position.y = 0.23;
        const hollow = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.06, 0.58), this.mats.bodyBag);
        hollow.position.y = 0.465;
        // Crooked wooden coffin lid pushed half-open as if something crawled out!
        const lid = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.08, 0.74), this.mats.woodExt);
        lid.position.set(0.24, 0.52, 0.26);
        lid.rotation.y = 0.28;
        cGrp.add(base, hollow, lid);
        // Cluster of melted wax candles with eerie orange flames
        for (const [cx, cz, ch] of [[-0.85, -0.52, 0.28], [-0.72, -0.58, 0.20], [-0.62, -0.48, 0.24]]) {
          const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, ch, 6), this.mats.candleWax);
          wax.position.set(cx, ch * 0.5, cz);
          const fl = new THREE.Mesh(new THREE.SphereGeometry(0.024, 5, 5), this.mats.candleFlame);
          fl.position.set(cx, ch + 0.025, cz);
          cGrp.add(wax, fl);
        }
        this.root.add(cGrp);
        const rot90 = (doorSide === 'E' || doorSide === 'W');
        const hx = rot90 ? 0.46 : 1.06;
        const hz = rot90 ? 1.06 : 0.46;
        this.colliders.push({ minX: propX - hx, maxX: propX + hx, minZ: propZ - hz, maxZ: propZ + hz, minY: floorY, maxY: floorY + 0.58 });
      } else if (isIndustrial) {
        // Heavy Steel Industrial Breaker Cabinet + Toolbench + Glowing Fault LED!
        const iGrp = new THREE.Group();
        iGrp.position.set(propX, floorY, propZ);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.85, 0.58), this.mats.metalDark);
        cab.position.set(-0.35, 0.925, 0);
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.04), this.mats.vehBarR);
        led.position.set(-0.35, 1.56, 0.30);
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.78, 0.78), this.mats.darkWood);
        crate.position.set(0.68, 0.39, 0.04);
        iGrp.add(cab, led, crate);
        this.root.add(iGrp);
        this.colliders.push({ minX: propX - 0.96, maxX: propX + 1.12, minZ: propZ - 0.45, maxZ: propZ + 0.45, minY: floorY, maxY: floorY + 1.85 });
      } else {
        // Creepy Rusted Iron Bed Frame with Dirty Stained Mattress, Crooked Pillow & Blood Smear!
        const bGrp = new THREE.Group();
        bGrp.position.set(propX, floorY, propZ);
        bGrp.rotation.y = (doorSide === 'E' || doorSide === 'W') ? Math.PI / 2 : 0;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.14, 1.02), this.mats.rust);
        frame.position.y = 0.36;
        const mattr = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.22, 0.94), this.mats.mattress);
        mattr.position.y = 0.54;
        const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.62), this.mats.paperDebris);
        pillow.position.set(-0.68, 0.70, 0.05); pillow.rotation.y = 0.22;
        const headB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 1.04), this.mats.rust);
        headB.position.set(-0.96, 0.525, 0);
        const footB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 1.04), this.mats.rust);
        footB.position.set(0.96, 0.36, 0);
        const stain = new THREE.Mesh(new THREE.CircleGeometry(0.30, 8), this.mats.bloodDecal);
        stain.rotation.x = -Math.PI / 2; stain.position.set(0.08, 0.655, -0.05);
        bGrp.add(frame, mattr, pillow, headB, footB, stain);
        this.root.add(bGrp);
        const rot90 = (doorSide === 'E' || doorSide === 'W');
        const hx = rot90 ? 0.56 : 1.02;
        const hz = rot90 ? 1.02 : 0.56;
        this.colliders.push({ minX: propX - hx, maxX: propX + hx, minZ: propZ - hz, maxZ: propZ + hz, minY: floorY, maxY: floorY + 0.68 });
      }
    }

    // 4. Stacked Weathered Cardboard Boxes & Jumpable Wooden Supply Crates in an Opposite Corner
    const boxX = x - backSignX * (w * 0.30);
    const boxZ = z + backSignZ * (d * 0.28);
    if (isSafe(boxX, boxZ, 0.55)) {
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.76), this.mats.darkWood);
      c1.position.set(boxX, floorY + 0.34, boxZ);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.54), this.mats.cardboard);
      c2.position.set(boxX + 0.05, floorY + 0.90, boxZ - 0.04);
      c2.rotation.y = 0.38;
      this.root.add(c1, c2);
      this.colliders.push({ minX: boxX - 0.40, maxX: boxX + 0.40, minZ: boxZ - 0.40, maxZ: boxZ + 0.40, minY: floorY, maxY: floorY + 0.72 });
    }

    // 5. Gruesome Blood Puddles, Doorway-to-Backroom Body Drag Trails & Scattered Torn Papers/Broken Planks!
    const bOffX = (doorSide === 'E' ? 1 : doorSide === 'W' ? -1 : ((hash % 2) ? 1 : -1)) * (w * 0.14);
    const bOffZ = (doorSide === 'S' ? 1 : doorSide === 'N' ? -1 : ((hash % 2) ? -1 : 1)) * (d * 0.16);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.58 + (hash % 3) * 0.18, 10), this.mats.bloodDecal);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x + bOffX, floorY + 0.004, z + bOffZ);
    this.root.add(pool);
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 2.2), this.mats.bloodDecal);
    streak.rotation.x = -Math.PI / 2;
    streak.rotation.z = (hash % 5) * 0.58;
    streak.position.set(x + bOffX * 0.55, floorY + 0.005, z + bOffZ * 0.55);
    this.root.add(streak);

    // Scattered broken floorboard planks & torn pages (non-colliding atmosphere!)
    for (let k = 0; k < 4; k++) {
      const a = (hash + k * 2.17);
      const px = x + Math.sin(a) * (w * 0.28);
      const pz = z + Math.cos(a * 1.3) * (d * 0.26);
      const isPlank = k < 2;
      const deb = new THREE.Mesh(
        isPlank ? new THREE.BoxGeometry(0.95, 0.028, 0.15) : new THREE.PlaneGeometry(0.24, 0.32),
        isPlank ? this.mats.woodExt : this.mats.paperDebris
      );
      if (!isPlank) deb.rotation.x = -Math.PI / 2;
      deb.rotation.z = isPlank ? 0 : a;
      if (isPlank) deb.rotation.y = a;
      deb.position.set(px, floorY + (isPlank ? 0.014 : 0.006), pz);
      this.root.add(deb);
    }

    // 6. Hanging Rusted Chains, Ceiling Pipes & Eerie Overhead Hooks (y >= 2.48m — always clear above head!)
    const chainCount = lightType === 'none' ? 3 : 2;
    for (let c = 0; c < chainCount; c++) {
      const cx = x + (c - 1) * (w * 0.22);
      const cz = z + ((c % 2 === 0) ? d * 0.18 : -d * 0.18);
      const chainLen = Math.max(0.65, Math.min(1.45, h - 2.55));
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, chainLen, 5), this.mats.rust);
      chain.position.set(cx, h - chainLen * 0.5 - 0.12, cz);
      const hook = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.035), this.mats.metalDark);
      hook.position.set(cx + 0.03, h - chainLen - 0.14, cz);
      this.root.add(chain, hook);
    }

    // 7. Creepy Bloody Scrawls on Interior Back Walls (for houses without custom mission graffiti!)
    if (!graffiti && (hash % 2 === 0 || isMedical || isCrypt)) {
      const scares = [
        ['DON\'T LOOK', 'BEHIND YOU'],
        ['IT LIVES', 'IN THE DARK'],
        ['THEY HEAR', 'YOUR STEPS'],
        ['LOCK THE', 'DOOR NOW'],
        ['NO ONE', 'ESCAPED'],
        ['HELP US', 'PLEASE'],
        ['TURN OFF', 'THE LIGHT'],
        ['NOT DEAD', 'STILL MOVES']
      ];
      const sc = scares[hash % scares.length];
      if (doorSide === 'S') {
        this._addWallGraffiti(sc[0], sc[1], x, 1.85, z - d / 2 + 0.20, 0);
      } else if (doorSide === 'N') {
        this._addWallGraffiti(sc[0], sc[1], x, 1.85, z + d / 2 - 0.20, Math.PI);
      } else if (doorSide === 'E') {
        this._addWallGraffiti(sc[0], sc[1], x - w / 2 + 0.20, 1.85, z, Math.PI / 2);
      } else {
        this._addWallGraffiti(sc[0], sc[1], x + w / 2 - 0.20, 1.85, z, -Math.PI / 2);
      }
    }
  }

  _buildNarrowHouses() {
    // Tightly packed narrow village streets (only ~4.5m lane between opposing facades!)
    // 6 PITCH-BLACK houses (NO LIGHTS) + 3 eerie flickering dim houses!
    this._buildHouse({
      id: 'cottage', name: 'ABANDONED COTTAGE',
      x: -10.5, z: -13, w: 9.2, d: 8.2, doorSide: 'E', lightType: 'none',
      graffiti: ['DON\'T LOOK', 'BEHIND YOU']
    });
    this._buildHouse({
      id: 'millers', name: "MILLER'S HOUSE",
      x: -28.5, z: -4, w: 9.6, d: 8.8, doorSide: 'E', lightType: 'none',
      graffiti: ['NO LIGHT', 'NO HOPE']
    });
    this._buildHouse({
      id: 'store', name: 'OLD GENERAL STORE',
      x: -10.8, z: 9.5, w: 9.8, d: 8.6, doorSide: 'E', lightType: 'none',
      graffiti: ['THEY HEAR', 'FOOTSTEPS']
    });
    this._buildHouse({
      id: 'cabin', name: "CARETAKER'S CABIN",
      x: -14.5, z: 26, w: 8.8, d: 7.8, doorSide: 'N', lightType: 'none'
    });
    this._buildHouse({
      id: 'clinic', name: 'VILLAGE CLINIC',
      x: 11.2, z: -12.5, w: 10.2, d: 8.6, doorSide: 'W', lightType: 'clinic', stone: true,
      graffiti: ['QUARANTINE', 'FAILED']
    });
    this._buildHouse({
      id: 'redshack', name: 'RED-LAMP SHACK',
      x: 10.6, z: 9.2, w: 8.4, d: 7.8, doorSide: 'W', lightType: 'red'
    });
    this._buildHouse({
      id: 'se_house', name: 'DARK FARMHOUSE',
      x: 15.5, z: 26, w: 9.6, d: 8.4, doorSide: 'N', lightType: 'none'
    });
    this._buildHouse({
      id: 'barn', name: 'RUINED BARN',
      x: 0, z: -30, w: 11.8, d: 9.2, h: 4.5, doorSide: 'S', lightType: 'none'
    });
    this._buildHouse({
      id: 'chapel', name: 'HOLLOW CHAPEL',
      x: 27.5, z: -27, w: 11, d: 12.2, h: 4.8, doorSide: 'W', lightType: 'candle', stone: true,
      graffiti: ['THE WARDEN', 'AWAITS']
    });

    // --- OUTER NMRiH QUARANTINE DISTRICTS (Tight 4m city-block lanes, mostly pitch-black!) ---
    this._buildHouse({
      id: 'motel', name: 'BLACKPINE MOTEL',
      x: -31, z: 13.5, w: 11.4, d: 9.2, h: 3.7, doorSide: 'E', lightType: 'none', stone: true,
      graffiti: ['NO ROOM', 'IN HELL']
    });
    this._buildHouse({
      id: 'safehouse', name: 'BOARDED SAFEHOUSE',
      x: -31, z: 48.5, w: 10.6, d: 9.0, h: 3.6, doorSide: 'N', lightType: 'warm', stone: false,
      graffiti: ['HOLD THE', 'DOOR']
    });
    this._buildHouse({
      id: 'precinct', name: 'OAKHAVEN PRECINCT',
      x: -49.5, z: -26.5, w: 12.0, d: 10.2, h: 4.1, doorSide: 'E', lightType: 'clinic', stone: true,
      graffiti: ['HEADSHOTS', 'ONLY']
    });
    this._buildHouse({
      id: 'garage', name: 'AUTO REPAIR GARAGE',
      x: -51, z: 15, w: 11.2, d: 10.0, h: 4.3, doorSide: 'E', lightType: 'none', stone: true,
      graffiti: ['NO GAS', 'NO ESCAPE']
    });
    this._buildHouse({
      id: 'pharmacy', name: 'CORNER PHARMACY',
      x: 31, z: -9.5, w: 9.8, d: 8.6, h: 3.6, doorSide: 'W', lightType: 'none', stone: true,
      graffiti: ['NO PILLS', 'LEFT']
    });
    this._buildHouse({
      id: 'warehouse', name: 'QUARANTINE DEPOT',
      x: 49.5, z: 16.5, w: 12.8, d: 11.0, h: 4.7, doorSide: 'W', lightType: 'red', stone: true,
      graffiti: ['SECTOR 4', 'OVERRUN']
    });
    this._buildHouse({
      id: 'school', name: 'OLD SCHOOLHOUSE',
      x: -14, z: -51, w: 13.0, d: 9.8, h: 4.2, doorSide: 'S', lightType: 'none', stone: true,
      graffiti: ['EVAC', 'CANCELLED']
    });
    this._buildHouse({
      id: 'apartments', name: 'DARK TENEMENT',
      x: 32, z: 49, w: 11.4, d: 9.6, h: 4.3, doorSide: 'N', lightType: 'none', stone: true,
      graffiti: ["DON'T OPEN", 'DEAD INSIDE']
    });

    // --- EXPANDED FAR-OUTER TOWN DISTRICTS (188m x 188m — 8 New Enterable Blackout Buildings!) ---
    this._buildHouse({
      id: 'firestation', name: 'FIRE STATION #4',
      x: -76, z: -26, w: 12.2, d: 10.6, h: 4.5, doorSide: 'E', lightType: 'red', stone: true,
      graffiti: ['ENGINE 4', 'ABANDONED']
    });
    this._buildHouse({
      id: 'lumbermill', name: 'BLACKWOOD LUMBER MILL',
      x: 24, z: -77, w: 13.4, d: 10.4, h: 4.7, doorSide: 'S', lightType: 'none', stone: false,
      graffiti: ['NO EXIT', 'NORTH']
    });
    this._buildHouse({
      id: 'postoffice', name: 'OAKHAVEN POST OFFICE',
      x: -76, z: 24, w: 11.4, d: 9.8, h: 3.9, doorSide: 'E', lightType: 'none', stone: true
    });
    this._buildHouse({
      id: 'diner', name: 'ROUTE-9 DINER',
      x: 76, z: -24, w: 11.8, d: 9.8, h: 3.8, doorSide: 'W', lightType: 'warm', stone: true,
      graffiti: ['LAST STOP', 'BEFORE HELL']
    });
    this._buildHouse({
      id: 'waterworks', name: 'WATER PUMP STATION',
      x: 76, z: 26, w: 12.4, d: 10.4, h: 4.4, doorSide: 'W', lightType: 'none', stone: true,
      graffiti: ['DO NOT', 'DRINK']
    });
    this._buildHouse({
      id: 'funeralhome', name: 'HOLLOW FUNERAL HOME',
      x: -24, z: -77, w: 12.0, d: 10.2, h: 4.2, doorSide: 'S', lightType: 'candle', stone: true,
      graffiti: ['THEY WOKE', 'UP']
    });
    this._buildHouse({
      id: 'hardware', name: 'TIMBER & HARDWARE',
      x: -24, z: 77, w: 12.2, d: 10.0, h: 4.1, doorSide: 'N', lightType: 'none', stone: false,
      graffiti: ['GRAB AN', 'AXE']
    });
    this._buildHouse({
      id: 'busdepot', name: 'BUS MAINTENANCE SHED',
      x: 24, z: 77, w: 13.0, d: 10.2, h: 4.6, doorSide: 'N', lightType: 'none', stone: true,
      graffiti: ['EVAC BUS', 'NEVER CAME']
    });
  }

  _buildSubstationAndTower() {
    // 1. Power Substation (South Alley End: x: 0, z: 20)
    const gx = 0, gz = 20;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.18, 6.2), this.mats.stone);
    pad.position.set(gx, 0.09, gz);
    this.root.add(pad);

    this._addBox(3.0, 1.85, 1.65, gx, 1.02, gz, this.mats.rust, true, true, true);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.35, 10), this.mats.metalDark);
    exhaust.position.set(gx + 1.15, 2.5, gz - 0.35);
    this.root.add(exhaust);

    this.genLed = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), new THREE.MeshBasicMaterial({ color: 0xff2211 }));
    this.genLed.position.set(gx, 2.08, gz + 0.7);
    this.genLed.userData.dynamic = true;
    this.root.add(this.genLed);
    this.genLedLight = this._addVirtualLight(0xff2211, 2.2, 7, 1.8, gx, 2.08, gz + 0.7);

    this.interactables.push({
      id: 'generator', label: 'SUBSTATION GENERATOR',
      pos: new THREE.Vector3(gx, 1.15, gz + 1.25), radius: 3.1
    });

    for (const [fx, fy, fz] of [[0, 5.6, 17], [-3.2, 5.6, -2.5], [3.5, 5.6, 2.5]]) {
      const fl = this._addVirtualLight(0xffdca6, 0, 22, 1.6, fx, fy, fz);
      this.emergencyLights.push(fl);
    }

    // 2. Radio Watchtower (NW Alley Corner: x: -27, z: -27)
    const tx = -27, tz = -27;
    const base = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.22, 6.4), this.mats.stone);
    base.position.set(tx, 0.11, tz);
    this.root.add(base);

    for (const [ox, oz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 13.5, 8), this.mats.metalDark);
      leg.position.set(tx + ox * 0.78, 6.75, tz + oz * 0.78);
      this.root.add(leg);
    }
    this._addBox(1.4, 1.35, 0.85, tx, 0.82, tz + 1.85, this.mats.metalDark, true, true);

    this.beaconBulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), new THREE.MeshBasicMaterial({ color: 0xff2211, fog: false }));
    this.beaconBulb.position.set(tx, 13.7, tz);
    this.beaconBulb.userData.dynamic = true;
    this.root.add(this.beaconBulb);
    this.beaconLight = this._addVirtualLight(0xff2211, 7.5, 18, 1.8, tx, 13.7, tz);

    this.interactables.push({
      id: 'radio', label: 'DISTRESS RADIO TOWER',
      pos: new THREE.Vector3(tx, 1.1, tz + 2.4), radius: 3.3
    });

    // 3. Village Clinic Upload Terminal (for CH.4 CLINIC UPLOAD)
    const clinic = this.houses.find((h) => h.id === 'clinic');
    if (clinic) {
      const cx = clinic.x + 2.6, cz = clinic.z + 2.6;
      this._addBox(0.95, 1.25, 0.65, cx, 0.75, cz, this.mats.metalDark, true, true);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.36), new THREE.MeshBasicMaterial({ color: 0x32c87a }));
      scr.position.set(cx, 1.15, cz - 0.34);
      scr.rotation.y = Math.PI;
      this.root.add(scr);
      this.interactables.push({
        id: 'clinic_term', label: 'CLINIC RADIO TERMINAL',
        pos: new THREE.Vector3(cx, 1.0, cz - 0.8), radius: 2.8, missionOnly: 'black_box'
      });
    }
  }

  _buildOrganicTree(tx, tz, sc) {
    const grp = new THREE.Group();
    grp.position.set(tx, 0, tz);
    // Flared root buttress + slightly leaning gnarled trunk + 3 forked upper limbs (zero straight-cylinder poly look!)
    const leanX = Math.sin(tx * 1.7 + tz) * 0.08;
    const leanZ = Math.cos(tz * 1.3 - tx) * 0.08;
    const rootBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * sc, 0.44 * sc, 1.3 * sc, 10), this.mats.bark);
    rootBase.position.y = 0.65 * sc;
    const trunkLow = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * sc, 0.26 * sc, 3.0 * sc, 10), this.mats.bark);
    trunkLow.position.set(leanX * 0.5, 2.6 * sc, leanZ * 0.5);
    trunkLow.rotation.set(leanZ, 0, -leanX);
    const trunkUp = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * sc, 0.18 * sc, 2.8 * sc, 9), this.mats.bark);
    trunkUp.position.set(leanX * 1.4, 5.1 * sc, leanZ * 1.4);
    trunkUp.rotation.set(-leanZ * 0.7, 0, leanX * 0.8);
    grp.add(rootBase, trunkLow, trunkUp);

    // 3 gnarled angled branches breaking up the silhouette
    for (let b = 0; b < 3; b++) {
      const ba = b * 2.1 + (tx + tz) * 0.3;
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * sc, 0.095 * sc, 2.2 * sc, 7), this.mats.bark);
      limb.position.set(Math.cos(ba) * 0.65 * sc, (3.9 + b * 0.6) * sc, Math.sin(ba) * 0.65 * sc);
      limb.rotation.set(Math.sin(ba) * 0.75, 0, -Math.cos(ba) * 0.75);
      grp.add(limb);
    }

    const cardGeo = new THREE.PlaneGeometry(4.4 * sc, 4.7 * sc);
    for (let layer = 0; layer < 2; layer++) {
      const y = (4.7 + layer * 1.9) * sc;
      const ls = layer === 0 ? 1.05 : 0.76;
      for (let r = 0; r < 3; r++) {
        const card = new THREE.Mesh(cardGeo, this.mats.foliage);
        card.position.set(leanX * 1.2, y, leanZ * 1.2);
        card.rotation.y = (r / 3) * Math.PI + layer * 0.55 + tx * 0.2;
        card.scale.set(ls, ls, 1);
        grp.add(card);
      }
    }
    this.root.add(grp);
    this.colliders.push({ minX: tx - 0.48 * sc, maxX: tx + 0.48 * sc, minZ: tz - 0.48 * sc, maxZ: tz + 0.48 * sc, maxY: 6 * sc });
  }

  _addPowerCable(p1, p2) {
    const mid = p1.clone().lerp(p2, 0.5);
    mid.y -= 0.95;
    const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(10));
    this.root.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x07090b })));
  }

  // Sculpted sloped-hood & sloped-windshield wrecked vehicles (NON-BOXY ExtrudeGeometry!) + exact AABB lightBlockers!
  _addWreckedVehicle(vx, vz, alongZ, style = 'pickup') {
    const bodyMat =
      style === 'police'
        ? this.mats.vehPolice
        : style === 'ambulance'
          ? this.mats.vehAmb
          : style === 'van'
            ? this.mats.vehVan
            : this.mats.rust;

    const L = style === 'ambulance' || style === 'van' ? 4.85 : 4.35;
    const W = style === 'ambulance' ? 2.04 : 1.84;
    const grp = new THREE.Group();
    grp.position.set(vx, 0, vz);
    if (alongZ) grp.rotation.y = Math.PI / 2;

    // 2D side silhouette (x = length -L/2..+L/2, y = height above ground), extruded across vehicle width W with rounded bevels!
    const sh = new THREE.Shape();
    if (style === 'police') {
      // Classic sloped-hood & sloped-windshield Crown Vic police cruiser!
      sh.moveTo(-2.15, 0.40); sh.lineTo(2.15, 0.40);
      sh.lineTo(2.18, 0.84); sh.lineTo(1.96, 1.04); // front bumper & grille
      sh.lineTo(1.02, 1.12); // long sloped hood
      sh.lineTo(0.48, 1.62); // sloped front windshield!
      sh.lineTo(-0.78, 1.64); // cabin roof
      sh.lineTo(-1.32, 1.16); // sloped rear window!
      sh.lineTo(-2.08, 1.06); // trunk deck
      sh.lineTo(-2.16, 0.78);
    } else if (style === 'pickup') {
      // Weathered farm pickup truck with recessed open truck bed + sloped cab windshield!
      sh.moveTo(-2.12, 0.44); sh.lineTo(2.14, 0.44);
      sh.lineTo(2.16, 0.96); sh.lineTo(1.98, 1.16);
      sh.lineTo(1.06, 1.22); // hood
      sh.lineTo(0.68, 1.84); // sloped windshield
      sh.lineTo(-0.22, 1.84); // cab roof
      sh.lineTo(-0.28, 1.16); // rear cab wall into truck bed
      sh.lineTo(-2.08, 1.14); // bed rail
      sh.lineTo(-2.14, 0.76);
    } else if (style === 'ambulance') {
      // Quarantine ambulance: sloped van nose + high boxy medical module with chamfered roof
      sh.moveTo(-2.38, 0.42); sh.lineTo(2.38, 0.42);
      sh.lineTo(2.40, 0.96); sh.lineTo(2.22, 1.24);
      sh.lineTo(1.52, 1.32); // sloped nose hood
      sh.lineTo(1.12, 2.02); // sloped windshield
      sh.lineTo(0.68, 2.04); // cab roof
      sh.lineTo(0.62, 2.52); // step up to ambulance medical module
      sh.lineTo(-2.30, 2.52);
      sh.lineTo(-2.38, 2.38);
    } else {
      // Sloped-nose cargo van!
      sh.moveTo(-2.35, 0.42); sh.lineTo(2.35, 0.42);
      sh.lineTo(2.38, 0.94); sh.lineTo(2.16, 1.24);
      sh.lineTo(1.48, 1.34);
      sh.lineTo(0.95, 2.12); // sloped van windshield
      sh.lineTo(-2.24, 2.14);
      sh.lineTo(-2.36, 1.98);
    }
    sh.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(sh, {
      depth: W - 0.14, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 2
    });
    bodyGeo.translate(0, 0, -(W - 0.14) / 2);
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    grp.add(bodyMesh);
    this.shootables.push(bodyMesh);

    // Front & rear steel bumpers + grille + dark reflective windshield & headlights/taillights!
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, W + 0.04), this.mats.metalDark);
    fBumper.position.set(L * 0.49, 0.50, 0);
    const rBumper = fBumper.clone(); rBumper.position.x = -L * 0.49;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, W * 0.58), this.mats.tireRubber);
    grille.position.set(L * 0.48, 0.86, 0);
    grp.add(fBumper, rBumper, grille);

    // Sloped dark reflective windshield glass + side cabin windows
    const wsX = style === 'police' ? 0.76 : style === 'pickup' ? 0.88 : style === 'ambulance' ? 1.32 : 1.22;
    const wsY = style === 'police' ? 1.38 : style === 'pickup' ? 1.54 : style === 'ambulance' ? 1.68 : 1.72;
    const ws = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, W - 0.22), this.mats.glassTint);
    ws.position.set(wsX, wsY, 0);
    ws.rotation.z = 0.72;
    grp.add(ws);

    const sideWinX = style === 'police' ? -0.16 : style === 'pickup' ? 0.22 : 1.05;
    const sideWinL = style === 'police' ? 1.42 : style === 'pickup' ? 0.74 : 0.72;
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(sideWinL, 0.42, W + 0.015), this.mats.glassTint);
    sideWin.position.set(sideWinX, wsY + 0.02, 0);
    grp.add(sideWin);

    // Cracked headlights & subtle dim red brake-lights (shared materials!)
    for (const sz of [-W * 0.36, W * 0.36]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.28), this.mats.vehHl);
      hl.position.set(L * 0.485, 0.88, sz);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.15, 0.26), this.mats.vehTl);
      tl.position.set(-L * 0.485, 0.88, sz);
      grp.add(hl, tl);
    }

    if (style === 'police') {
      // White cruiser doors + emergency lightbar frame with red/blue lenses
      const doors = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.68, W + 0.012), this.mats.plaster);
      doors.position.set(-0.14, 0.86, 0);
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 1.18), this.mats.metalDark);
      barBase.position.set(-0.08, 1.72, 0);
      const barR = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.44), this.mats.vehBarR);
      barR.position.set(-0.08, 1.80, -0.32);
      const barB = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.44), this.mats.vehBarB);
      barB.position.set(-0.08, 1.80, 0.32);
      grp.add(doors, barBase, barR, barB);
    } else if (style === 'ambulance') {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.18, W + 0.02), this.mats.vehStripe);
      stripe.position.set(-0.85, 1.56, 0);
      // Red medical cross on sides
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, W + 0.03), this.mats.vehStripe);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.54, W + 0.03), this.mats.vehStripe);
      crossH.position.set(-0.92, 2.02, 0); crossV.position.set(-0.92, 2.02, 0);
      grp.add(stripe, crossH, crossV);
    }

    // 4 realistic thick rubber tires + recessed metallic wheel hubs!
    const tireGeo = new THREE.CylinderGeometry(0.41, 0.41, 0.28, 16);
    tireGeo.rotateX(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.30, 12);
    rimGeo.rotateX(Math.PI / 2);
    const axle = L * 0.31;
    const track = W * 0.48;
    for (const [wx, wz] of [[-axle, track], [axle, track], [-axle, -track], [axle, -track]]) {
      const tire = new THREE.Mesh(tireGeo, this.mats.tireRubber);
      tire.position.set(wx, 0.41, wz);
      const rim = new THREE.Mesh(rimGeo, this.mats.metalDark);
      rim.position.set(wx, 0.41, wz);
      grp.add(tire, rim);
    }

    this.root.add(grp);

    // Exact axis-aligned solid collider + lightBlocker so flashlights & players NEVER clip through vehicles!
    const hx = (alongZ ? W : L) * 0.5;
    const hz = (alongZ ? L : W) * 0.5;
    const topH = style === 'ambulance' ? 2.45 : style === 'van' ? 2.08 : 1.72;
    this.colliders.push({ minX: vx - hx, maxX: vx + hx, minZ: vz - hz, maxZ: vz + hz, maxY: topH });
    this.lightBlockers.push({ minX: vx - hx, maxX: vx + hx, minY: 0.2, maxY: topH, minZ: vz - hz, maxZ: vz + hz });
  }

  // Real flared-base trapezoidal concrete Jersey Barrier (NON-BOXY!)
  _addJerseyBarrier(x, z, len, alongZ = false) {
    const sh = new THREE.Shape();
    sh.moveTo(-0.34, 0); sh.lineTo(0.34, 0);
    sh.lineTo(0.32, 0.24); sh.lineTo(0.16, 0.44);
    sh.lineTo(0.11, 1.08); sh.lineTo(-0.11, 1.08);
    sh.lineTo(-0.16, 0.44); sh.lineTo(-0.32, 0.24);
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 1 });
    geo.translate(0, 0, -len / 2);
    if (!alongZ) geo.rotateY(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, this.mats.concrete);
    mesh.position.set(x, 0, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    this.shootables.push(mesh);

    const wX = alongZ ? 0.68 : len;
    const wZ = alongZ ? len : 0.68;
    this.colliders.push({ minX: x - wX / 2, maxX: x + wX / 2, minZ: z - wZ / 2, maxZ: z + wZ / 2, maxY: 1.12 });
    this.lightBlockers.push({ minX: x - wX / 2, maxX: x + wX / 2, minY: 0, maxY: 1.10, minZ: z - wZ / 2, maxZ: z + wZ / 2 });
  }

  // Stacked sculpted burlap sandbag bunker wall (breaks up flat roadblocks!)
  _addSandbagWall(x, z, cols = 4, alongZ = false) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    if (alongZ) grp.rotation.y = Math.PI / 2;
    const bagGeo = new THREE.CapsuleGeometry(0.14, 0.34, 5, 8);
    bagGeo.rotateZ(Math.PI / 2);
    for (let row = 0; row < 3; row++) {
      const count = cols - (row === 2 ? 1 : 0);
      for (let c = 0; c < count; c++) {
        const bag = new THREE.Mesh(bagGeo, this.mats.sandbag);
        bag.scale.set(1.0, 0.72, 1.15);
        bag.position.set((c - (count - 1) * 0.5) * 0.54 + (row % 2) * 0.08, 0.11 + row * 0.19, (row % 2 - 0.5) * 0.04);
        bag.rotation.y = Math.sin(c * 2.1 + row) * 0.08;
        bag.castShadow = true;
        bag.receiveShadow = true;
        grp.add(bag);
      }
    }
    this.root.add(grp);
    const wX = alongZ ? 0.55 : cols * 0.56;
    const wZ = alongZ ? cols * 0.56 : 0.55;
    this.colliders.push({ minX: x - wX / 2, maxX: x + wX / 2, minZ: z - wZ / 2, maxZ: z + wZ / 2, maxY: 0.75 });
  }

  // Sloped-top rusted steel alley dumpster with open/tilted lid
  _addDumpster(x, z, rotY = 0) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = rotY;
    const sh = new THREE.Shape();
    sh.moveTo(-0.56, 0.10); sh.lineTo(0.56, 0.10);
    sh.lineTo(0.64, 1.05); sh.lineTo(-0.62, 1.24);
    sh.closePath();
    const bodyGeo = new THREE.ExtrudeGeometry(sh, { depth: 1.75, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 1 });
    bodyGeo.translate(0, 0, -0.875);
    const body = new THREE.Mesh(bodyGeo, this.mats.dumpster);
    body.castShadow = true; body.receiveShadow = true;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.07, 1.82), this.mats.tireRubber);
    lid.position.set(0.0, 1.18, 0);
    lid.rotation.z = -0.15;
    grp.add(body, lid);
    this.root.add(grp);
    this.shootables.push(body);
    this.colliders.push({ minX: x - 0.85, maxX: x + 0.85, minZ: z - 0.95, maxZ: z + 0.95, maxY: 1.25 });
    this.lightBlockers.push({ minX: x - 0.75, maxX: x + 0.75, minY: 0.1, maxY: 1.22, minZ: z - 0.85, maxZ: z + 0.85 });
  }

  _buildClaustrophobicProps() {
    // 1. Tall Oppressive NMRiH Quarantine Concrete & Corrugated Alley Walls + Chain-Link Fence Toppers!
    const alleyWalls = [
      // Inner core tight corridors & sightline blockers
      [-4.6, -22, 0.28, 2.4, 8.5, this.mats.concrete, true],
      [4.6, -22, 0.28, 2.4, 8.5, this.mats.concrete, true],
      [-4.6, 17, 0.28, 2.5, 6.5, this.mats.rust, true],
      [4.6, 17, 0.28, 2.5, 6.5, this.mats.rust, true],
      [-19.5, -20, 5.4, 2.3, 0.28, this.mats.concrete, true],
      [19.5, 19, 5.4, 2.3, 0.28, this.mats.concrete, true],

      // Outer NMRiH Quarantine Alley Corridor Walls
      [-43.2, -7.5, 0.32, 2.7, 12.0, this.mats.concrete, true],
      [-36.8, -7.5, 0.30, 2.6, 10.0, this.mats.rust, false],
      [43.2, -5.5, 0.32, 2.7, 12.0, this.mats.concrete, true],
      [36.8, 5.5, 0.30, 2.6, 11.0, this.mats.darkWood, false],
      [-37.5, 31.5, 0.30, 2.6, 10.0, this.mats.rust, true],
      [37.5, 31.5, 0.30, 2.6, 10.0, this.mats.concrete, true],
      [-23.5, -42.5, 11.0, 2.7, 0.32, this.mats.concrete, true],
      [18.5, -42.5, 13.0, 2.7, 0.32, this.mats.rust, true],
      [-14.5, 42.5, 11.5, 2.6, 0.32, this.mats.concrete, true],
      [14.5, 42.5, 11.5, 2.6, 0.32, this.mats.darkWood, false],
      [-55.0, -4.5, 9.5, 2.7, 0.32, this.mats.concrete, true],
      [55.0, -14.0, 10.0, 2.7, 0.32, this.mats.rust, true]
    ];
    for (const [ax, az, aw, ah, ad, mat, hasChainTop] of alleyWalls) {
      this._addBox(aw, ah, ad, ax, ah / 2, az, mat, true, true, true);
      if (hasChainTop) {
        // Galvanized chain-link quarantine fence extension + steel top rail above concrete wall!
        const alongZ = ad > aw;
        const span = alongZ ? ad : aw;
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(span, 1.05), this.mats.chainlink);
        mesh.position.set(ax, ah + 0.52, az);
        if (alongZ) mesh.rotation.y = Math.PI / 2;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(alongZ ? 0.06 : span, 0.06, alongZ ? span : 0.06), this.mats.metalDark);
        rail.position.set(ax, ah + 1.04, az);
        this.root.add(mesh, rail);
      }
    }

    // Sculpted Trapezoidal Concrete Jersey Barriers & Burlap Sandbag Checkpoints!
    const barriers = [
      [-1.35, -7.5, 2.15, false], [1.35, 13.5, 2.15, false],
      [-14.5, -1.75, 2.2, true], [14.5, 1.75, 2.2, true],
      [-38.8, 2.8, 2.2, false], [38.8, -2.8, 2.2, false],
      [-1.35, 37.5, 2.3, false], [1.35, -37.5, 2.3, false],
      [-41.2, -37.5, 2.3, false], [41.2, 37.5, 2.3, false],
      [-51.5, 1.5, 2.25, true], [51.5, -1.5, 2.25, true]
    ];
    for (const [bx, bz, blen, alongZ] of barriers) {
      this._addJerseyBarrier(bx, bz, blen, alongZ);
    }

    // Sandbag stacks & rusted alley dumpsters adding rich realistic street clutter!
    this._addSandbagWall(1.4, -7.8, 3, false);
    this._addSandbagWall(-1.4, 13.8, 3, false);
    this._addSandbagWall(-38.8, -3.2, 3, false);
    this._addSandbagWall(38.8, 3.2, 3, false);

    this._addDumpster(-5.3, -4.8, 0.06);
    this._addDumpster(5.3, 4.6, Math.PI - 0.08);
    this._addDumpster(-22.8, 22.8, 0.04);
    this._addDumpster(22.8, -18.8, Math.PI + 0.05);
    this._addDumpster(-42.5, -22.0, 0.12);
    this._addDumpster(42.5, 12.2, Math.PI - 0.05);

    // Creepy NMRiH quarantine graffiti on alley walls & checkpoints
    this._addWallGraffiti('STAY IN', 'THE LIGHT', -4.43, 1.55, -21, Math.PI / 2);
    this._addWallGraffiti('IT IS', 'WATCHING', 4.43, 1.55, 17, -Math.PI / 2);
    this._addWallGraffiti('QUARANTINE', 'SECTOR 4', -43.0, 1.65, -7.5, Math.PI / 2);
    this._addWallGraffiti('AIM FOR', 'THE HEAD', 43.0, 1.65, -5.5, -Math.PI / 2);
    this._addWallGraffiti('NO WAY OUT', 'STAY TOGETHER', -14.5, 1.6, 42.3, Math.PI);
    this._addWallGraffiti('DEAD ZONE', 'TURN BACK', 18.5, 1.6, -42.3, 0);

    // 2. Detailed Central Stone Well (with timber roof, winch roller & bucket!) + Quarantine Warning Sign
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.12, 1.05, 18), this.mats.stone);
    well.position.set(3.4, 0.52, -3.4);
    well.castShadow = true; well.receiveShadow = true;
    const wellRim = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.10, 8, 18), this.mats.concrete);
    wellRim.rotation.x = Math.PI / 2; wellRim.position.set(3.4, 1.06, -3.4);
    const wellPostL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.55, 0.11), this.mats.darkWood);
    wellPostL.position.set(2.58, 1.75, -3.4);
    const wellPostR = wellPostL.clone(); wellPostR.position.x = 4.22;
    const wellAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.7, 10), this.mats.darkWood);
    wellAxle.rotation.z = Math.PI / 2; wellAxle.position.set(3.4, 1.68, -3.4);
    const wellRoofL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 1.45), this.mats.roof);
    wellRoofL.position.set(2.94, 2.58, -3.4); wellRoofL.rotation.z = 0.55;
    const wellRoofR = wellRoofL.clone(); wellRoofR.position.x = 3.86; wellRoofR.rotation.z = -0.55;
    this.root.add(well, wellRim, wellPostL, wellPostR, wellAxle, wellRoofL, wellRoofR);
    this.colliders.push({ minX: 2.3, maxX: 4.5, minZ: -4.5, maxZ: -2.3, maxY: 2.7 });

    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.4, 10), this.mats.darkWood);
    sp.position.set(-3.4, 1.2, -3.4);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.15, 0.09), this.mats.sign);
    signBoard.position.set(-3.4, 1.95, -3.4);
    signBoard.rotation.y = Math.PI * 0.25;
    this.root.add(sp, signBoard);
    this.colliders.push({ minX: -3.7, maxX: -3.1, minZ: -3.7, maxZ: -3.1, maxY: 2.4 });

    // 3. Utility Poles + Crossarms + Dead Streetlamp Hoods + Overhead Power Lines
    const nsPoles = [[-3.1, -56], [-3.1, -38], [-3.1, -24], [-3.1, -9], [-3.1, 7], [-3.1, 22], [-3.1, 38], [-3.1, 56]];
    for (const [px, pz] of nsPoles) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 6.6, 12), this.mats.bark);
      pole.position.set(px, 3.3, pz);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), this.mats.darkWood);
      arm.position.set(px, 6.1, pz);
      // Curved dead blackout streetlight arm & metal hood overhanging the street
      const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.35, 8), this.mats.metalDark);
      lampArm.rotation.z = -1.22; lampArm.position.set(px + 0.62, 5.75, pz);
      const lampHood = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 10), this.mats.rust);
      lampHood.position.set(px + 1.24, 5.52, pz);
      this.root.add(pole, arm, lampArm, lampHood);
      this.colliders.push({ minX: px - 0.22, maxX: px + 0.22, minZ: pz - 0.22, maxZ: pz + 0.22, maxY: 6.6 });
    }
    for (let i = 0; i < nsPoles.length - 1; i++) {
      const a = nsPoles[i], b = nsPoles[i + 1];
      this._addPowerCable(new THREE.Vector3(a[0] - 0.55, 6.15, a[1]), new THREE.Vector3(b[0] - 0.55, 6.15, b[1]));
      this._addPowerCable(new THREE.Vector3(a[0] + 0.55, 6.15, a[1]), new THREE.Vector3(b[0] + 0.55, 6.15, b[1]));
    }

    const ewPoles = [[-54, -3.1], [-36, -3.1], [-18, -3.1], [18, -3.1], [36, -3.1], [54, -3.1]];
    for (const [px, pz] of ewPoles) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 6.6, 12), this.mats.bark);
      pole.position.set(px, 3.3, pz);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.6), this.mats.darkWood);
      arm.position.set(px, 6.1, pz);
      this.root.add(pole, arm);
      this.colliders.push({ minX: px - 0.22, maxX: px + 0.22, minZ: pz - 0.22, maxZ: pz + 0.22, maxY: 6.6 });
    }
    for (let i = 0; i < ewPoles.length - 1; i++) {
      if (i === 2) continue;
      const a = ewPoles[i], b = ewPoles[i + 1];
      this._addPowerCable(new THREE.Vector3(a[0], 6.15, a[1] - 0.5), new THREE.Vector3(b[0], 6.15, b[1] - 0.5));
    }

    this.sparkLight = this._addVirtualLight(0x7cc4ff, 0, 12, 1.8, -3.1, 5.2, -9);

    // 4. Sculpted Non-Boxy Wrecked Vehicles Blocking Narrow Quarantine Streets!
    this._addWreckedVehicle(7.4, 1.4, false, 'pickup');       // Inner East lane pickup
    this._addWreckedVehicle(21.4, -4.5, true, 'ambulance');   // Abandoned ambulance near Clinic & Pharmacy!
    this._addWreckedVehicle(-40.8, -16.5, true, 'police');    // Police cruiser outside Oakhaven Precinct!
    this._addWreckedVehicle(0.8, 49.5, true, 'police');       // Police barricade in South Quarantine Ave!
    this._addWreckedVehicle(-26.5, 38.2, false, 'van');       // Cargo van choking South-West ring lane!
    this._addWreckedVehicle(39.4, 24.0, true, 'van');         // Delivery van near Quarantine Depot!
    this._addWreckedVehicle(14.0, -38.4, false, 'pickup');    // Wrecked truck in North ring alley!
    // Outer district roadblocks (188m expanded sectors!)
    this._addWreckedVehicle(-66.5, -6.5, true, 'police');
    this._addWreckedVehicle(66.5, 6.5, true, 'ambulance');
    this._addWreckedVehicle(-6.5, -66.5, false, 'van');
    this._addWreckedVehicle(6.5, 66.5, false, 'pickup');
    this._addDumpster(-68.8, -21.5, 0.05);
    this._addDumpster(68.8, 21.5, Math.PI);
    this._addSandbagWall(-67.0, 4.0, 4, false);
    this._addSandbagWall(67.0, -4.0, 4, false);

    // 5. Tall Oppressive Poured Concrete Quarantine Perimeter Wall + Dense Gnarled Forest Wall!
    const B = this.worldRadius;
    for (let i = -B; i <= B; i += 10) {
      const segW = Math.min(10, B - i + 5);
      this._addBox(segW, 3.8, 0.36, i, 1.9, -B, this.mats.concrete, true, true);
      this._addBox(segW, 3.8, 0.36, i, 1.9, B, this.mats.concrete, true, true);
      this._addBox(0.36, 3.8, segW, -B, 1.9, i, this.mats.concrete, true, true);
      this._addBox(0.36, 3.8, segW, B, 1.9, i, this.mats.concrete, true, true);
    }

    for (let a = 0; a < 56; a++) {
      const ang = (a / 56) * Math.PI * 2;
      const rad = B - 1.5 + (a % 2) * 3.5;
      this._buildOrganicTree(Math.cos(ang) * rad, Math.sin(ang) * rad, 1.1 + (a % 3) * 0.22);
    }
    const alleyTrees = [
      [-19.5, -12, 0.95], [19.5, -14, 1.0], [-20.5, 22, 1.0], [22.5, 16, 0.95],
      [-9, -24, 0.9], [10, -24, 1.0], [-48, -46, 1.1], [48, -46, 1.1],
      [-52, 46, 1.05], [52, 46, 1.05], [27, 29, 0.95], [-28, -46, 1.0],
      [-58, -58, 1.15], [58, -58, 1.1], [-58, 58, 1.1], [58, 58, 1.15]
    ];
    for (const [tx, tz, sc] of alleyTrees) this._buildOrganicTree(tx, tz, sc);
  }

  // =========================================================================
  // MAP 2: ST. JUDE BLACKOUT HOSPITAL — Expanded 188m Medical Complex
  // =========================================================================
  _addHospitalGurney(x, z, rotY = 0) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 0.78), this.mats.metalDark);
    frame.position.y = 0.76;
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.14, 0.74), this.mats.hospWall);
    mattress.position.y = 0.87;
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, 0.56), this.mats.plaster);
    pillow.position.set(0.68, 0.97, 0);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.04), this.mats.metalDark);
    railL.position.set(0, 1.04, 0.39);
    const railR = railL.clone(); railR.position.z = -0.39;
    grp.add(frame, mattress, pillow, railL, railR);
    for (const [lx, lz] of [[-0.82, -0.32], [0.82, -0.32], [-0.82, 0.32], [0.82, 0.32]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.74, 8), this.mats.metalDark);
      leg.position.set(lx, 0.37, lz);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.035, 8), this.mats.tireRubber);
      wheel.rotation.x = Math.PI / 2; wheel.position.set(lx, 0.055, lz);
      grp.add(leg, wheel);
    }
    // Tall stainless IV drip pole at headboard
    const ivPole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 1.85, 8), this.mats.metalDark);
    ivPole.position.set(0.96, 0.92, 0.42);
    const ivArm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.02), this.mats.metalDark);
    ivArm.position.set(0.96, 1.84, 0.42);
    grp.add(ivPole, ivArm);
    this.root.add(grp);
    const alongZ = Math.abs(Math.sin(rotY)) > 0.5;
    const hx = alongZ ? 0.48 : 1.02;
    const hz = alongZ ? 1.02 : 0.48;
    this.colliders.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, maxY: 1.05 });
    this.lightBlockers.push({ minX: x - hx, maxX: x + hx, minY: 0.4, maxY: 1.0, minZ: z - hz, maxZ: z + hz });
  }

  _buildHospitalMap() {
    // Matte dark hospital tarmac & poured concrete courtyard (ZERO floor shine!)
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(250, 250), this.mats.hospGround);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);
    this.shootables.push(ground);

    const addWalk = (w, d, x, z, y = 0.02) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mats.hospFloor);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };
    // Claustrophobic hospital concrete corridors & outer ambulance ring drives (188m x 188m, ZERO z-fighting!)
    addWalk(4.6, 184, 0, 0, 0.016);
    addWalk(184, 4.6, 0, 0, 0.024);
    addWalk(3.4, 130, -19.5, 0, 0.016);
    addWalk(3.4, 130, 19.5, 0, 0.016);
    addWalk(4.0, 174, -40, 0, 0.016);
    addWalk(4.0, 174, 40, 0, 0.016);
    addWalk(174, 4.0, 0, -39, 0.024);
    addWalk(174, 4.0, 0, 39, 0.024);
    addWalk(3.8, 174, -67, 0, 0.016);
    addWalk(3.8, 174, 67, 0, 0.016);
    addWalk(174, 3.8, 0, -67, 0.024);
    addWalk(174, 3.8, 0, 67, 0.024);
    addWalk(3.2, 176, -86, 0, 0.016);
    addWalk(3.2, 176, 86, 0, 0.016);
    addWalk(176, 3.2, 0, -86, 0.024);
    addWalk(176, 3.2, 0, 86, 0.024);

    // Overhead concrete skybridge awnings connecting wings (adds claustrophobic hospital ceiling feel!)
    const addSkybridge = (w, d, x, z, y = 3.95) => {
      this._addBox(w, 0.34, d, x, y, z, this.mats.concrete, false, true, true);
      for (const sx of [-w / 2 + 0.25, w / 2 - 0.25]) {
        for (const sz of [-d / 2 + 0.25, d / 2 - 0.25]) {
          const pil = new THREE.Mesh(new THREE.BoxGeometry(0.32, y, 0.32), this.mats.concrete);
          pil.position.set(x + sx, y / 2, z + sz);
          this.root.add(pil);
        }
      }
    };
    addSkybridge(5.2, 6.4, 0, -12.5, 4.05);
    addSkybridge(5.2, 6.4, 0, 10.5, 4.05);
    addSkybridge(6.2, 4.8, -19.5, 0, 4.05);
    addSkybridge(6.2, 4.8, 19.5, 0, 4.05);
    addSkybridge(5.4, 6.2, -67, 0, 4.05);
    addSkybridge(5.4, 6.2, 67, 0, 4.05);

    const hw = { extMat: this.mats.hospWall, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };
    const cw = { extMat: this.mats.concrete, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };

    // 25 Pitch-Black Medical Wings (same logical mission IDs so ALL 8 missions work seamlessly!)
    this._buildHouse({ ...hw, id: 'cottage', name: 'ER TRIAGE WARD', x: -10.5, z: -13, w: 9.6, d: 8.6, h: 3.7, doorSide: 'E', lightType: 'none', graffiti: ['CODE BLACK', 'EVACUATE'] });
    this._buildHouse({ ...cw, id: 'millers', name: 'RADIOLOGY WING', x: -28.5, z: -4, w: 9.8, d: 8.8, h: 3.8, doorSide: 'E', lightType: 'none', graffiti: ['RADIATION', 'KEEP OUT'] });
    this._buildHouse({ ...hw, id: 'store', name: 'HOSPITAL PHARMACY', x: -10.8, z: 9.5, w: 9.8, d: 8.6, h: 3.65, doorSide: 'E', lightType: 'none', graffiti: ['NO MEDS', 'LOOTED'] });
    this._buildHouse({ ...hw, id: 'cabin', name: 'PEDIATRICS WARD', x: -14.5, z: 26, w: 9.2, d: 8.0, h: 3.65, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...hw, id: 'clinic', name: 'ICU COMMAND UNIT', x: 11.2, z: -12.5, w: 10.4, d: 8.8, h: 3.8, doorSide: 'W', lightType: 'clinic', graffiti: ['BIOHAZARD', 'LEVEL 4'] });
    this._buildHouse({ ...cw, id: 'redshack', name: 'PATHOLOGY MORGUE', x: 10.6, z: 9.2, w: 8.8, d: 8.0, h: 3.6, doorSide: 'W', lightType: 'red', graffiti: ['BODIES', 'MOVING'] });
    this._buildHouse({ ...hw, id: 'se_house', name: 'QUARANTINE WARD B', x: 15.5, z: 26, w: 9.8, d: 8.4, h: 3.75, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...cw, id: 'barn', name: 'SURGICAL THEATER', x: 0, z: -30, w: 12.2, d: 9.4, h: 4.3, doorSide: 'S', lightType: 'none', graffiti: ['OR-3', 'LOCKED'] });
    this._buildHouse({ ...cw, id: 'chapel', name: 'HOSPITAL CHAPEL', x: 27.5, z: -27, w: 11.2, d: 12.0, h: 4.5, doorSide: 'W', lightType: 'candle', graffiti: ['PRAY FOR', 'MERCY'] });

    // Mid St. Jude Complex Annexes
    this._buildHouse({ ...hw, id: 'motel', name: 'NURSES DORM', x: -31, z: 13.5, w: 11.4, d: 9.2, h: 3.8, doorSide: 'E', lightType: 'none', graffiti: ['DO NOT', 'BREATHE'] });
    this._buildHouse({ ...cw, id: 'safehouse', name: 'SECURITY DISPATCH', x: -31, z: 48.5, w: 10.6, d: 9.0, h: 3.7, doorSide: 'N', lightType: 'warm', graffiti: ['HOLD THE', 'LOBBY'] });
    this._buildHouse({ ...cw, id: 'precinct', name: 'AMBULANCE GARAGE', x: -49.5, z: -26.5, w: 12.0, d: 10.2, h: 4.2, doorSide: 'E', lightType: 'clinic', graffiti: ['TRIAGE', 'FAILED'] });
    this._buildHouse({ ...cw, id: 'garage', name: 'BOILER & LAUNDRY', x: -51, z: 15, w: 11.2, d: 10.0, h: 4.3, doorSide: 'E', lightType: 'none', graffiti: ['POWER', 'DEAD'] });
    this._buildHouse({ ...hw, id: 'pharmacy', name: 'BLOOD BANK', x: 31, z: -9.5, w: 9.8, d: 8.6, h: 3.65, doorSide: 'W', lightType: 'none', graffiti: ['CONTAMINATED', 'SAMPLES'] });
    this._buildHouse({ ...cw, id: 'warehouse', name: 'BIO-STORAGE ANNEX', x: 49.5, z: 16.5, w: 12.8, d: 11.0, h: 4.5, doorSide: 'W', lightType: 'red', graffiti: ['SECTOR 4', 'SEALED'] });
    this._buildHouse({ ...hw, id: 'school', name: 'ADMINISTRATION WING', x: -14, z: -51, w: 13.0, d: 9.8, h: 4.1, doorSide: 'S', lightType: 'none', graffiti: ['NO HELP', 'COMING'] });
    this._buildHouse({ ...hw, id: 'apartments', name: 'OUTPATIENT CLINIC', x: 32, z: 49, w: 11.4, d: 9.6, h: 4.1, doorSide: 'N', lightType: 'none', graffiti: ['INFECTED', 'INSIDE'] });

    // Expanded Far-Outer Hospital Wings (8 Brand-New Medical Facilities!)
    this._buildHouse({ ...cw, id: 'firestation', name: 'HELIPAD CONTROL', x: -76, z: -26, w: 12.2, d: 10.6, h: 4.3, doorSide: 'E', lightType: 'red', graffiti: ['CHOPPER', 'DOWN'] });
    this._buildHouse({ ...hw, id: 'lumbermill', name: 'TRAUMA WING C', x: 24, z: -77, w: 13.4, d: 10.4, h: 4.2, doorSide: 'S', lightType: 'none', graffiti: ['LOCKDOWN', 'SECTOR C'] });
    this._buildHouse({ ...cw, id: 'postoffice', name: 'MEDICAL RECORDS', x: -76, z: 24, w: 11.4, d: 9.8, h: 3.9, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...hw, id: 'diner', name: 'HOSPITAL CAFETERIA', x: 76, z: -24, w: 11.8, d: 9.8, h: 3.9, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...cw, id: 'waterworks', name: 'OXYGEN TANK PLANT', x: 76, z: 26, w: 12.4, d: 10.4, h: 4.4, doorSide: 'W', lightType: 'none', graffiti: ['FLAMMABLE', 'GAS'] });
    this._buildHouse({ ...cw, id: 'funeralhome', name: 'QUARANTINE CREMATORIUM', x: -24, z: -77, w: 12.0, d: 10.2, h: 4.4, doorSide: 'S', lightType: 'candle', graffiti: ['INCINERATOR', 'FULL'] });
    this._buildHouse({ ...hw, id: 'hardware', name: 'PSYCHIATRIC WING', x: -24, z: 77, w: 12.2, d: 10.0, h: 4.1, doorSide: 'N', lightType: 'none', graffiti: ['DO NOT', 'UNLOCK'] });
    this._buildHouse({ ...cw, id: 'busdepot', name: 'EMERGENCY MOTOR POOL', x: 24, z: 77, w: 13.0, d: 10.2, h: 4.5, doorSide: 'N', lightType: 'none' });

    // Backup Hospital Generator, Distress Radio Mast & ICU Upload Terminal
    this._buildSubstationAndTower();

    // Hospital Quarantine Walls + Chain-Link Biohazard Perimeter + Gurneys + Ambulances!
    const walls = [
      [-4.8, -22, 0.30, 2.5, 8.2, this.mats.concrete, true],
      [4.8, -22, 0.30, 2.5, 8.2, this.mats.concrete, true],
      [-4.8, 17, 0.30, 2.5, 6.2, this.mats.concrete, true],
      [4.8, 17, 0.30, 2.5, 6.2, this.mats.concrete, true],
      [-43.2, -7.5, 0.32, 2.8, 12.0, this.mats.concrete, true],
      [43.2, -5.5, 0.32, 2.8, 12.0, this.mats.concrete, true],
      [-23.5, -42.5, 11.0, 2.7, 0.32, this.mats.concrete, true],
      [18.5, -42.5, 13.0, 2.7, 0.32, this.mats.concrete, true],
      [-14.5, 42.5, 11.5, 2.7, 0.32, this.mats.concrete, true],
      [14.5, 42.5, 11.5, 2.7, 0.32, this.mats.concrete, true]
    ];
    for (const [ax, az, aw, ah, ad, mat, hasChainTop] of walls) {
      this._addBox(aw, ah, ad, ax, ah / 2, az, mat, true, true, true);
      if (hasChainTop) {
        const alongZ = ad > aw;
        const span = alongZ ? ad : aw;
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(span, 1.1), this.mats.chainlink);
        mesh.position.set(ax, ah + 0.55, az);
        if (alongZ) mesh.rotation.y = Math.PI / 2;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(alongZ ? 0.06 : span, 0.06, alongZ ? span : 0.06), this.mats.metalDark);
        rail.position.set(ax, ah + 1.1, az);
        this.root.add(mesh, rail);
      }
    }

    // Abandoned hospital gurneys scattered through blackout hallways & triage courtyard!
    this._addHospitalGurney(-2.8, -5.8, 0.14);
    this._addHospitalGurney(3.1, 4.4, Math.PI / 2 - 0.12);
    this._addHospitalGurney(-16.2, -2.5, 0.22);
    this._addHospitalGurney(16.8, -2.2, -0.18);
    this._addHospitalGurney(2.6, -18.5, Math.PI / 2 + 0.08);
    this._addHospitalGurney(-19.8, 14.5, 0.08);
    this._addHospitalGurney(19.6, 15.8, -0.25);
    this._addHospitalGurney(-38.5, 6.2, Math.PI / 2);
    this._addHospitalGurney(38.5, -14.0, Math.PI / 2);

    // Wrecked Quarantine Ambulances & Police Cruisers blocking hospital drive!
    this._addWreckedVehicle(8.2, 1.5, false, 'ambulance');
    this._addWreckedVehicle(-14.5, 1.5, false, 'ambulance');
    this._addWreckedVehicle(21.4, -5.2, true, 'ambulance');
    this._addWreckedVehicle(-40.8, -16.5, true, 'ambulance');
    this._addWreckedVehicle(0.8, 49.5, true, 'police');
    this._addWreckedVehicle(-26.5, 38.2, false, 'police');
    this._addWreckedVehicle(39.4, 24.0, true, 'ambulance');
    this._addWreckedVehicle(14.0, -38.4, false, 'van');

    // Biohazard checkpoints: Jersey barriers, sandbags & medical waste dumpsters
    for (const [bx, bz, blen, alongZ] of [
      [-1.4, -7.8, 2.2, false], [1.4, 13.8, 2.2, false],
      [-38.8, 2.8, 2.2, false], [38.8, -2.8, 2.2, false],
      [-1.4, 37.5, 2.3, false], [1.4, -37.5, 2.3, false]
    ]) this._addJerseyBarrier(bx, bz, blen, alongZ);
    this._addSandbagWall(1.4, -8.2, 3, false);
    this._addSandbagWall(-1.4, 14.2, 3, false);
    this._addDumpster(-5.3, -4.8, 0.04);
    this._addDumpster(5.3, 4.6, Math.PI);
    this._addDumpster(-22.8, 22.8, 0.06);
    this._addDumpster(22.8, -18.8, Math.PI);

    this._addWallGraffiti('ST. JUDE', 'QUARANTINE', -4.62, 1.65, -21, Math.PI / 2);
    this._addWallGraffiti('MORGUE', 'BREACHED', 4.62, 1.65, 17, -Math.PI / 2);
    this._addWallGraffiti('DO NOT', 'TURN OFF LIGHT', -43.0, 1.65, -7.5, Math.PI / 2);

    // Sparking broken hospital conduit light
    this.sparkLight = this._addVirtualLight(0x64e2b8, 0, 13, 1.8, 0, 3.6, -12.5);

    // Tall Concrete Hospital Compound Perimeter Wall
    const B = this.worldRadius;
    for (let i = -B; i <= B; i += 10) {
      const segW = Math.min(10, B - i + 5);
      this._addBox(segW, 4.2, 0.38, i, 2.1, -B, this.mats.concrete, true, true);
      this._addBox(segW, 4.2, 0.38, i, 2.1, B, this.mats.concrete, true, true);
      this._addBox(0.38, 4.2, segW, -B, 2.1, i, this.mats.concrete, true, true);
      this._addBox(0.38, 4.2, segW, B, 2.1, i, this.mats.concrete, true, true);
    }
    for (let a = 0; a < 28; a++) {
      const ang = (a / 28) * Math.PI * 2;
      const rad = B - 1.8;
      this._buildOrganicTree(Math.cos(ang) * rad, Math.sin(ang) * rad, 1.0 + (a % 2) * 0.25);
    }
  }

  // =========================================================================
  // MAP 3: IRONWORKS HARBOR DOCKS — Corrugated Container Yard & Silos
  // =========================================================================
  _addShippingContainer(x, z, alongZ = false, matKey = 'containerRed', doubleStack = false) {
    const mat = this.mats[matKey] || this.mats.containerRed;
    const L = 6.2;
    const W = 2.48;
    const H = 2.62;
    const wX = alongZ ? W : L;
    const wZ = alongZ ? L : W;
    const levels = doubleStack ? 2 : 1;

    for (let lv = 0; lv < levels; lv++) {
      const cy = H / 2 + lv * H;
      const box = this._addBox(wX, H, wZ, x, cy, z, mat, lv === 0, true, true);
      // Heavy steel corner castings + vertical door lock bars for non-poly realism!
      const frameGrp = new THREE.Group();
      frameGrp.position.set(x, cy, z);
      if (alongZ) frameGrp.rotation.y = Math.PI / 2;
      for (const sx of [-L / 2 + 0.08, L / 2 - 0.08]) {
        for (const sz of [-W / 2 + 0.08, W / 2 - 0.08]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, H + 0.02, 0.18), this.mats.metalDark);
          post.position.set(sx, 0, sz);
          frameGrp.add(post);
        }
      }
      // Cargo door locking bars at front end
      for (const bz of [-0.42, -0.14, 0.14, 0.42]) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, H - 0.28, 6), this.mats.metalDark);
        bar.position.set(L / 2 + 0.03, 0, bz);
        frameGrp.add(bar);
      }
      this.root.add(frameGrp);
      if (lv > 0) {
        // Upper container still blocks upward flashlight beams!
        this.lightBlockers.push({
          minX: x - wX / 2, maxX: x + wX / 2,
          minY: lv * H, maxY: (lv + 1) * H,
          minZ: z - wZ / 2, maxZ: z + wZ / 2
        });
      }
    }
  }

  _addFuelSilo(x, z, r = 2.6, h = 7.4) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), this.mats.rust);
    tank.position.y = h / 2 + 0.45;
    tank.castShadow = true; tank.receiveShadow = true;
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r * 1.02, 0.65, 20), this.mats.metalDark);
    dome.position.y = h + 0.75;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.28, r + 0.35, 0.45, 20), this.mats.concrete);
    base.position.y = 0.225;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.42, 20), this.mats.containerOchre);
    stripe.position.y = h * 0.68;
    // Steel access ladder along silo side
    const lad = new THREE.Mesh(new THREE.BoxGeometry(0.38, h, 0.08), this.mats.metalDark);
    lad.position.set(0, h / 2 + 0.45, r + 0.06);
    grp.add(tank, dome, base, stripe, lad);
    this.root.add(grp);
    this.shootables.push(tank);
    this.colliders.push({ minX: x - r - 0.15, maxX: x + r + 0.15, minZ: z - r - 0.15, maxZ: z + r + 0.15, maxY: h + 1 });
    this.lightBlockers.push({ minX: x - r, maxX: x + r, minY: 0, maxY: h + 1, minZ: z - r, maxZ: z + r });
  }

  _buildIndustrialMap() {
    // Matte dark dockyard asphalt & concrete piers (ZERO floor shine!)
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(250, 250), this.mats.dockAsphalt);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);
    this.shootables.push(ground);

    const addApron = (w, d, x, z, y = 0.02) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mats.concrete);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };
    addApron(4.8, 184, 0, 0, 0.016);
    addApron(184, 4.8, 0, 0, 0.024);
    addApron(3.6, 130, -20, 0, 0.016);
    addApron(3.6, 130, 20, 0, 0.016);
    addApron(4.0, 174, -40, 0, 0.016);
    addApron(4.0, 174, 40, 0, 0.016);
    addApron(174, 4.0, 0, -39, 0.024);
    addApron(174, 4.0, 0, 39, 0.024);
    addApron(3.8, 174, -67, 0, 0.016);
    addApron(3.8, 174, 67, 0, 0.016);
    addApron(174, 3.8, 0, -67, 0.024);
    addApron(174, 3.8, 0, 67, 0.024);
    addApron(3.2, 176, -86, 0, 0.016);
    addApron(3.2, 176, 86, 0, 0.016);
    addApron(176, 3.2, 0, -86, 0.024);
    addApron(176, 3.2, 0, 86, 0.024);

    const steelB = { extMat: this.mats.containerBlue, floorMat: this.mats.concrete, flatRoof: true, stone: true };
    const steelR = { extMat: this.mats.containerRed, floorMat: this.mats.concrete, flatRoof: true, stone: true };
    const steelO = { extMat: this.mats.containerOlive, floorMat: this.mats.concrete, flatRoof: true, stone: true };
    const concB = { extMat: this.mats.concrete, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };

    // 25 Pitch-Black Enterable Dockyard Buildings & Open Container Offices (all 8 missions compatible!)
    this._buildHouse({ ...steelB, id: 'cottage', name: 'CONTAINER BAY A', x: -10.5, z: -13, w: 9.4, d: 8.2, h: 3.6, doorSide: 'E', lightType: 'none', graffiti: ['SHIPPING', 'BLOCKED'] });
    this._buildHouse({ ...steelO, id: 'millers', name: 'DOCKYARD TOOLSHED', x: -28.5, z: -4, w: 9.6, d: 8.6, h: 3.7, doorSide: 'E', lightType: 'none', graffiti: ['NO POWER', 'DOCK 4'] });
    this._buildHouse({ ...concB, id: 'store', name: 'CUSTOMS CHECKPOINT', x: -10.8, z: 9.5, w: 9.8, d: 8.6, h: 3.7, doorSide: 'E', lightType: 'none', graffiti: ['CARGO', 'INFECTED'] });
    this._buildHouse({ ...steelR, id: 'cabin', name: 'HARBOR SECURITY', x: -14.5, z: 26, w: 8.8, d: 7.8, h: 3.55, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...concB, id: 'clinic', name: 'PORT CONTROL OFFICE', x: 11.2, z: -12.5, w: 10.2, d: 8.6, h: 3.8, doorSide: 'W', lightType: 'clinic', graffiti: ['MAYDAY', 'CHANNEL 9'] });
    this._buildHouse({ ...steelR, id: 'redshack', name: 'PUMP HOUSE #4', x: 10.6, z: 9.2, w: 8.6, d: 7.8, h: 3.6, doorSide: 'W', lightType: 'red', graffiti: ['HIGH', 'PRESSURE'] });
    this._buildHouse({ ...steelO, id: 'se_house', name: 'MANIFEST OFFICE', x: 15.5, z: 26, w: 9.6, d: 8.4, h: 3.7, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...concB, id: 'barn', name: 'DRY DOCK WAREHOUSE', x: 0, z: -30, w: 12.2, d: 9.4, h: 4.6, doorSide: 'S', lightType: 'none', graffiti: ['PIER 7', 'ABANDONED'] });
    this._buildHouse({ ...concB, id: 'chapel', name: 'IRONWORKS FOUNDRY', x: 27.5, z: -27, w: 11.2, d: 12.2, h: 4.8, doorSide: 'W', lightType: 'candle', graffiti: ['THE WARDEN', 'HUNTS HERE'] });

    this._buildHouse({ ...steelB, id: 'motel', name: 'CREW QUARTERS', x: -31, z: 13.5, w: 11.4, d: 9.2, h: 3.8, doorSide: 'E', lightType: 'none', graffiti: ['LOCK THE', 'HATCH'] });
    this._buildHouse({ ...concB, id: 'safehouse', name: 'COAST GUARD POST', x: -31, z: 48.5, w: 10.6, d: 9.0, h: 3.7, doorSide: 'N', lightType: 'warm', graffiti: ['BOATS', 'GONE'] });
    this._buildHouse({ ...steelO, id: 'precinct', name: 'FREIGHT TERMINAL', x: -49.5, z: -26.5, w: 12.0, d: 10.2, h: 4.2, doorSide: 'E', lightType: 'clinic', graffiti: ['BERTH 3', 'OVERRUN'] });
    this._buildHouse({ ...steelR, id: 'garage', name: 'CRANE MAINTENANCE', x: -51, z: 15, w: 11.2, d: 10.0, h: 4.4, doorSide: 'E', lightType: 'none', graffiti: ['NO FUEL', 'NO ESCAPE'] });
    this._buildHouse({ ...steelB, id: 'pharmacy', name: 'HAZMAT LOCKER', x: 31, z: -9.5, w: 9.8, d: 8.6, h: 3.65, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...concB, id: 'warehouse', name: 'COLD STORAGE DEPOT', x: 49.5, z: 16.5, w: 12.8, d: 11.0, h: 4.7, doorSide: 'W', lightType: 'red', graffiti: ['FREEZER', 'BREACH'] });
    this._buildHouse({ ...steelO, id: 'school', name: 'DISPATCH BUILDING', x: -14, z: -51, w: 13.0, d: 9.8, h: 4.2, doorSide: 'S', lightType: 'none' });
    this._buildHouse({ ...steelR, id: 'apartments', name: 'DOCKWORKER BARRACKS', x: 32, z: 49, w: 11.4, d: 9.6, h: 4.2, doorSide: 'N', lightType: 'none' });

    // Expanded Far-Outer Harbor Pier Facilities (8 New Enterable Buildings!)
    this._buildHouse({ ...steelR, id: 'firestation', name: 'HARBOR FIREHOUSE', x: -76, z: -26, w: 12.2, d: 10.6, h: 4.4, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...concB, id: 'lumbermill', name: 'SHIPYARD TIMBER YARD', x: 24, z: -77, w: 13.4, d: 10.4, h: 4.6, doorSide: 'S', lightType: 'none' });
    this._buildHouse({ ...steelB, id: 'postoffice', name: 'CUSTOMS BROKERAGE', x: -76, z: 24, w: 11.4, d: 9.8, h: 3.9, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...steelO, id: 'diner', name: 'DOCKWORKERS CANTEEN', x: 76, z: -24, w: 11.8, d: 9.8, h: 3.9, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...concB, id: 'waterworks', name: 'BALLAST PUMP HOUSE', x: 76, z: 26, w: 12.4, d: 10.4, h: 4.5, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...concB, id: 'funeralhome', name: 'SCRAP FOUNDRY ANNEX', x: -24, z: -77, w: 12.0, d: 10.2, h: 4.6, doorSide: 'S', lightType: 'candle' });
    this._buildHouse({ ...steelR, id: 'hardware', name: 'HEAVY CRANE SHED', x: -24, z: 77, w: 12.2, d: 10.0, h: 4.5, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...steelB, id: 'busdepot', name: 'RAIL FREIGHT SHED', x: 24, z: 77, w: 13.0, d: 10.2, h: 4.6, doorSide: 'N', lightType: 'none' });

    // Dockside Generator, Maritime Distress Radio Tower & Port Control Upload Terminal
    this._buildSubstationAndTower();

    // Stacked Corrugated Steel Shipping Containers forming claustrophobic 3.5m dockyard corridors!
    this._addShippingContainer(-4.8, -20.5, true, 'containerRed', true);
    this._addShippingContainer(4.8, -20.5, true, 'containerBlue', true);
    this._addShippingContainer(-4.8, 16.5, true, 'containerOlive', false);
    this._addShippingContainer(4.8, 16.5, true, 'containerOchre', true);
    this._addShippingContainer(-19.5, -19.5, false, 'containerBlue', true);
    this._addShippingContainer(26.5, 16.5, false, 'containerRed', true);
    this._addShippingContainer(-42.5, -7.0, true, 'containerOchre', true);
    this._addShippingContainer(-36.5, -7.0, true, 'containerBlue', false);
    this._addShippingContainer(42.5, -5.0, true, 'containerRed', true);
    this._addShippingContainer(36.5, 5.0, true, 'containerOlive', true);
    this._addShippingContainer(-23.0, -42.5, false, 'containerOlive', true);
    this._addShippingContainer(18.0, -42.5, false, 'containerBlue', true);
    this._addShippingContainer(-14.0, 42.5, false, 'containerRed', true);
    this._addShippingContainer(14.0, 42.5, false, 'containerOchre', true);
    this._addShippingContainer(-55.0, -4.5, false, 'containerBlue', true);
    this._addShippingContainer(55.0, -14.0, false, 'containerRed', true);
    this._addShippingContainer(26.5, 31.0, false, 'containerOlive', false);
    this._addShippingContainer(-26.5, -31.0, false, 'containerOchre', false);
    // Outer Pier Container Stacks
    this._addShippingContainer(-63.0, -50.0, true, 'containerRed', true);
    this._addShippingContainer(63.0, -50.0, true, 'containerBlue', true);
    this._addShippingContainer(-63.0, 50.0, true, 'containerOlive', true);
    this._addShippingContainer(63.0, 50.0, true, 'containerOchre', true);

    // Towering Rusted Industrial Fuel Silos & Overhead Steel Gantry Beams!
    this._addFuelSilo(-48, -46, 2.8, 8.0);
    this._addFuelSilo(-55, -46, 2.8, 8.0);
    this._addFuelSilo(48, -46, 3.0, 8.4);
    this._addFuelSilo(55, -46, 3.0, 8.4);
    this._addFuelSilo(52, 46, 2.8, 7.8);
    this._addFuelSilo(-52, 46, 2.8, 7.8);
    this._addFuelSilo(-80, -78, 3.2, 8.8);
    this._addFuelSilo(80, -78, 3.2, 8.8);
    this._addFuelSilo(-80, 78, 3.0, 8.4);
    this._addFuelSilo(80, 78, 3.0, 8.4);

    // Steel Harbor Gantry Crane Arch spanning North Avenue
    for (const gx of [-6.2, 6.2]) {
      this._addBox(0.55, 9.2, 0.55, gx, 4.6, -6.5, this.mats.containerOchre, true, true, true);
    }
    this._addBox(14.5, 0.85, 1.2, 0, 9.2, -6.5, this.mats.containerOchre, false, true, true);

    // Freight vans, pickup trucks, barriers & dumpsters
    this._addWreckedVehicle(8.0, 1.4, false, 'van');
    this._addWreckedVehicle(-15.0, 1.4, false, 'pickup');
    this._addWreckedVehicle(21.4, -4.5, true, 'van');
    this._addWreckedVehicle(-40.8, -16.5, true, 'police');
    this._addWreckedVehicle(0.8, 49.5, true, 'van');
    this._addWreckedVehicle(-26.5, 38.2, false, 'pickup');
    this._addWreckedVehicle(39.4, 24.0, true, 'van');
    this._addWreckedVehicle(-66.5, -5.0, true, 'van');
    this._addWreckedVehicle(66.5, 5.0, true, 'pickup');

    for (const [bx, bz, blen, alongZ] of [
      [-1.4, -7.5, 2.2, false], [1.4, 13.5, 2.2, false],
      [-38.8, 2.8, 2.2, false], [38.8, -2.8, 2.2, false],
      [-1.4, 37.5, 2.3, false], [1.4, -37.5, 2.3, false],
      [-67.0, 4.5, 2.4, false], [67.0, -4.5, 2.4, false]
    ]) this._addJerseyBarrier(bx, bz, blen, alongZ);
    this._addDumpster(-5.3, -4.8, 0.05);
    this._addDumpster(5.3, 4.6, Math.PI);
    this._addDumpster(-22.8, 22.8, 0.08);
    this._addDumpster(22.8, -18.8, Math.PI);

    this.sparkLight = this._addVirtualLight(0xffb454, 0, 13, 1.8, -5.8, 6.2, -6.5);

    // Industrial Dockyard Concrete Sea-Wall Perimeter
    const B = this.worldRadius;
    for (let i = -B; i <= B; i += 10) {
      const segW = Math.min(10, B - i + 5);
      this._addBox(segW, 3.6, 0.36, i, 1.8, -B, this.mats.concrete, true, true);
      this._addBox(segW, 3.6, 0.36, i, 1.8, B, this.mats.concrete, true, true);
      this._addBox(0.36, 3.6, segW, -B, 1.8, i, this.mats.concrete, true, true);
      this._addBox(0.36, 3.6, segW, B, 1.8, i, this.mats.concrete, true, true);
    }
  }

  // =========================================================================
  // MAP 4: BLACKWOOD SUBURBS — Huge 188m Foggy Suburban Neighborhood & Strip Mall
  // =========================================================================
  _addGasCanopy(x, z) {
    // Realistic blackout gas station awning with 4 steel columns + 2 fuel pump islands
    this._addBox(10.5, 0.52, 7.6, x, 4.15, z, this.mats.containerRed, false, true, true);
    for (const sx of [-4.2, 4.2]) {
      for (const sz of [-2.8, 2.8]) {
        this._addBox(0.42, 4.1, 0.42, x + sx, 2.05, z + sz, this.mats.concrete, true, true, true);
      }
    }
    for (const px of [-2.2, 2.2]) {
      this._addBox(1.1, 1.55, 0.72, x + px, 0.78, z, this.mats.metalDark, true, true, true);
      const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.30), new THREE.MeshBasicMaterial({ color: 0x3b6048 }));
      disp.position.set(x + px, 1.18, z + 0.37);
      this.root.add(disp);
    }
  }

  _buildSuburbsMap() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(250, 250), this.mats.ground);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);
    this.shootables.push(ground);

    const addRoad = (w, d, x, z, y = 0.02) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mats.road);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };
    // Wide Suburban Boulevard + Residential Cross-Streets + Outer Cul-de-Sac Ring
    addRoad(5.2, 184, 0, 0, 0.016);
    addRoad(184, 5.2, 0, 0, 0.024);
    addRoad(3.8, 174, -40, 0, 0.016);
    addRoad(3.8, 174, 40, 0, 0.016);
    addRoad(174, 3.8, 0, -39, 0.024);
    addRoad(174, 3.8, 0, 39, 0.024);
    addRoad(3.8, 174, -67, 0, 0.016);
    addRoad(3.8, 174, 67, 0, 0.016);
    addRoad(174, 3.8, 0, -67, 0.024);
    addRoad(174, 3.8, 0, 67, 0.024);
    addRoad(3.2, 176, -86, 0, 0.016);
    addRoad(3.2, 176, 86, 0, 0.016);
    addRoad(176, 3.2, 0, -86, 0.024);
    addRoad(176, 3.2, 0, 86, 0.024);

    const subWood = { extMat: this.mats.woodExt, floorMat: this.mats.floor, flatRoof: false, stone: false };
    const subPlaster = { extMat: this.mats.plaster, floorMat: this.mats.floor, flatRoof: false, stone: false };
    const stripMall = { extMat: this.mats.concrete, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };

    // 25 Suburban Homes, Strip Mall Stores, Gas Mart, Laundromat, Clinic & Church!
    this._buildHouse({ ...subWood, id: 'cottage', name: '104 MAPLE LANE', x: -10.5, z: -13, w: 9.8, d: 8.6, doorSide: 'E', lightType: 'none', graffiti: ['FAMILY', 'GONE'] });
    this._buildHouse({ ...subPlaster, id: 'millers', name: '212 ELM DRIVE', x: -28.5, z: -4, w: 10.2, d: 8.8, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...stripMall, id: 'store', name: 'QUICK-STOP GAS MART', x: -10.8, z: 9.5, w: 10.2, d: 8.8, doorSide: 'E', lightType: 'warm', graffiti: ['LOOTED', 'EMPTY'] });
    this._buildHouse({ ...subWood, id: 'cabin', name: '308 BIRCH HOUSE', x: -14.5, z: 26, w: 9.2, d: 8.0, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...stripMall, id: 'clinic', name: 'SUBURBAN URGENT CARE', x: 11.2, z: -12.5, w: 10.6, d: 8.8, doorSide: 'W', lightType: 'clinic', graffiti: ['TRIAGE', 'CLOSED'] });
    this._buildHouse({ ...stripMall, id: 'redshack', name: '24H LAUNDROMAT', x: 10.6, z: 9.2, w: 9.2, d: 8.0, doorSide: 'W', lightType: 'red' });
    this._buildHouse({ ...subPlaster, id: 'se_house', name: '415 CEDAR HOME', x: 15.5, z: 26, w: 9.8, d: 8.4, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...stripMall, id: 'barn', name: 'STRIP MALL GROCER', x: 0, z: -30, w: 13.0, d: 9.6, h: 4.3, doorSide: 'S', lightType: 'none', graffiti: ['NO FOOD', 'INSIDE'] });
    this._buildHouse({ ...subPlaster, id: 'chapel', name: 'BLACKWOOD PARISH', x: 27.5, z: -27, w: 11.2, d: 12.2, h: 4.8, doorSide: 'W', lightType: 'candle', stone: true, graffiti: ['SANCTUARY', 'FALLEN'] });

    this._buildHouse({ ...stripMall, id: 'motel', name: 'PINES MOTOR LODGE', x: -31, z: 13.5, w: 11.6, d: 9.2, h: 3.8, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...subWood, id: 'safehouse', name: 'CUL-DE-SAC SAFEHOUSE', x: -31, z: 48.5, w: 10.8, d: 9.0, doorSide: 'N', lightType: 'warm', graffiti: ['SAFE?', 'NO'] });
    this._buildHouse({ ...stripMall, id: 'precinct', name: 'SUBURBAN SHERIFF', x: -49.5, z: -26.5, w: 12.0, d: 10.2, h: 4.1, doorSide: 'E', lightType: 'clinic', graffiti: ['911', 'DEAD'] });
    this._buildHouse({ ...stripMall, id: 'garage', name: 'TIRE & LUBE SHOP', x: -51, z: 15, w: 11.4, d: 10.0, h: 4.3, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...stripMall, id: 'pharmacy', name: 'BLACKWOOD PHARMACY', x: 31, z: -9.5, w: 10.0, d: 8.6, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...stripMall, id: 'warehouse', name: 'SELF-STORAGE UNITS', x: 49.5, z: 16.5, w: 12.8, d: 11.0, h: 4.4, doorSide: 'W', lightType: 'red' });
    this._buildHouse({ ...stripMall, id: 'school', name: 'BLACKWOOD ELEMENTARY', x: -14, z: -51, w: 13.4, d: 9.8, h: 4.3, doorSide: 'S', lightType: 'none', graffiti: ['EVAC', 'ZONE B'] });
    this._buildHouse({ ...subPlaster, id: 'apartments', name: 'OAKRIDGE DUPLEX', x: 32, z: 49, w: 11.4, d: 9.6, h: 4.1, doorSide: 'N', lightType: 'none' });

    // Outer Cul-de-Sac & Strip Mall Expansion (8 New Suburban Buildings!)
    this._buildHouse({ ...stripMall, id: 'firestation', name: 'SUBURBAN FIREHOUSE', x: -76, z: -26, w: 12.2, d: 10.6, h: 4.5, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...subWood, id: 'lumbermill', name: 'ESTATE MANOR', x: 24, z: -77, w: 13.4, d: 10.4, h: 4.5, doorSide: 'S', lightType: 'none', graffiti: ['BASEMENT', 'SEALED'] });
    this._buildHouse({ ...subPlaster, id: 'postoffice', name: 'NEIGHBORHOOD LIBRARY', x: -76, z: 24, w: 11.4, d: 9.8, h: 4.0, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...stripMall, id: 'diner', name: 'BLACKWOOD DINER', x: 76, z: -24, w: 11.8, d: 9.8, h: 3.9, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...subWood, id: 'waterworks', name: 'CLUBHOUSE PAVILION', x: 76, z: 26, w: 12.4, d: 10.4, h: 4.2, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...subPlaster, id: 'funeralhome', name: 'MEMORIAL MORTUARY', x: -24, z: -77, w: 12.0, d: 10.2, h: 4.2, doorSide: 'S', lightType: 'candle' });
    this._buildHouse({ ...stripMall, id: 'hardware', name: 'GARDEN & HARDWARE', x: -24, z: 77, w: 12.2, d: 10.0, h: 4.1, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...stripMall, id: 'busdepot', name: 'SCHOOL BUS LOT SHED', x: 24, z: 77, w: 13.0, d: 10.2, h: 4.5, doorSide: 'N', lightType: 'none' });

    this._buildSubstationAndTower();

    // Iconic Gas Station Forecourt Canopy + Suburban Backyard Privacy Fences!
    this._addGasCanopy(-21.5, 2.5);
    const fences = [
      [-19.5, -18.5, 0.24, 2.1, 9.0, this.mats.woodExt],
      [19.5, -18.5, 0.24, 2.1, 9.0, this.mats.woodExt],
      [-19.5, 19.5, 0.24, 2.1, 9.0, this.mats.woodExt],
      [19.5, 19.5, 0.24, 2.1, 9.0, this.mats.woodExt],
      [-44.0, -5.0, 0.28, 2.3, 12.0, this.mats.woodExt],
      [44.0, -5.0, 0.28, 2.3, 12.0, this.mats.woodExt],
      [-55.0, -42.0, 12.0, 2.2, 0.26, this.mats.woodExt],
      [55.0, 42.0, 12.0, 2.2, 0.26, this.mats.woodExt],
      [-52.0, 56.0, 12.0, 2.2, 0.26, this.mats.woodExt],
      [52.0, -56.0, 12.0, 2.2, 0.26, this.mats.woodExt]
    ];
    for (const [fx, fz, fw, fh, fd, mat] of fences) {
      this._addBox(fw, fh, fd, fx, fh / 2, fz, mat, true, true, true);
    }

    // Suburban Wrecked Cruisers, Family Pickups, Vans & Emergency Roadblocks!
    this._addWreckedVehicle(8.2, 1.5, false, 'police');
    this._addWreckedVehicle(-14.0, -1.6, false, 'pickup');
    this._addWreckedVehicle(22.0, -4.5, true, 'ambulance');
    this._addWreckedVehicle(-40.6, -15.0, true, 'police');
    this._addWreckedVehicle(0.8, 48.0, true, 'van');
    this._addWreckedVehicle(-27.0, 38.4, false, 'pickup');
    this._addWreckedVehicle(39.2, 24.0, true, 'police');
    this._addWreckedVehicle(-66.5, -6.5, true, 'van');
    this._addWreckedVehicle(66.5, 6.5, true, 'police');
    this._addWreckedVehicle(0.0, -66.5, false, 'ambulance');
    this._addWreckedVehicle(0.0, 66.5, false, 'van');

    for (const [bx, bz, blen, alongZ] of [
      [-1.5, -7.8, 2.3, false], [1.5, 13.8, 2.3, false],
      [-39.0, 3.0, 2.2, false], [39.0, -3.0, 2.2, false],
      [-67.0, 4.0, 2.3, false], [67.0, -4.0, 2.3, false]
    ]) this._addJerseyBarrier(bx, bz, blen, alongZ);
    this._addSandbagWall(1.6, -8.2, 3, false);
    this._addSandbagWall(-1.6, 14.2, 3, false);
    this._addDumpster(-5.4, -4.8, 0.04);
    this._addDumpster(5.4, 4.8, Math.PI);
    this._addDumpster(68.8, -18.5, Math.PI);
    this._addDumpster(-68.8, 18.5, 0.05);

    this.sparkLight = this._addVirtualLight(0x90c8ff, 0, 13, 1.8, -21.5, 3.6, 2.5);

    // Suburban Quarantine Perimeter Concrete Wall + Dense Backyard Forest
    const B = this.worldRadius;
    for (let i = -B; i <= B; i += 10) {
      const segW = Math.min(10, B - i + 5);
      this._addBox(segW, 3.8, 0.36, i, 1.9, -B, this.mats.concrete, true, true);
      this._addBox(segW, 3.8, 0.36, i, 1.9, B, this.mats.concrete, true, true);
      this._addBox(0.36, 3.8, segW, -B, 1.9, i, this.mats.concrete, true, true);
      this._addBox(0.36, 3.8, segW, B, 1.9, i, this.mats.concrete, true, true);
    }
    for (let a = 0; a < 52; a++) {
      const ang = (a / 52) * Math.PI * 2;
      const rad = B - 2.0 + (a % 2) * 2.5;
      this._buildOrganicTree(Math.cos(ang) * rad, Math.sin(ang) * rad, 1.05 + (a % 3) * 0.2);
    }
    for (const [tx, tz, sc] of [
      [-21, -24, 1.0], [21, 24, 1.0], [-56, -54, 1.15], [56, -54, 1.15],
      [-56, 54, 1.1], [56, 54, 1.1], [-82, -55, 1.0], [82, 55, 1.0]
    ]) this._buildOrganicTree(tx, tz, sc);
  }

  // =========================================================================
  // MAP 5: SITE-09 RAILYARD & BUNKER — Massive 188m Military Freight & Bunker Complex
  // =========================================================================
  _addRailCar(x, z, alongZ = true, matKey = 'containerRed') {
    const mat = this.mats[matKey] || this.mats.containerRed;
    const L = 11.4, W = 2.85, H = 3.1;
    const wX = alongZ ? W : L;
    const wZ = alongZ ? L : W;
    // Raised freight boxcar body + steel undercarriage & wheel bogies
    this._addBox(wX, H, wZ, x, 0.78 + H / 2, z, mat, true, true, true);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(wX + 0.08, 0.34, wZ + 0.08), this.mats.metalDark);
    frame.position.set(x, 0.65, z);
    this.root.add(frame);
    const bogieOff = L * 0.34;
    for (const s of [-bogieOff, bogieOff]) {
      const bx = alongZ ? x : x + s;
      const bz = alongZ ? z + s : z;
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(alongZ ? W * 0.85 : 2.1, 0.56, alongZ ? 2.1 : W * 0.85), this.mats.tireRubber);
      bogie.position.set(bx, 0.28, bz);
      this.root.add(bogie);
    }
    this.lightBlockers.push({
      minX: x - wX / 2, maxX: x + wX / 2,
      minY: 0.2, maxY: 0.78 + H,
      minZ: z - wZ / 2, maxZ: z + wZ / 2
    });
  }

  _buildBunkerMap() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(250, 250), this.mats.dockAsphalt);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);
    this.shootables.push(ground);

    const addDeck = (w, d, x, z, y = 0.02) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mats.hospFloor);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };
    addDeck(5.0, 184, 0, 0, 0.016);
    addDeck(184, 5.0, 0, 0, 0.024);
    addDeck(3.8, 174, -40, 0, 0.016);
    addDeck(3.8, 174, 40, 0, 0.016);
    addDeck(174, 3.8, 0, -39, 0.024);
    addDeck(174, 3.8, 0, 39, 0.024);
    addDeck(3.8, 174, -67, 0, 0.016);
    addDeck(3.8, 174, 67, 0, 0.016);
    addDeck(174, 3.8, 0, -67, 0.024);
    addDeck(174, 3.8, 0, 67, 0.024);
    addDeck(3.2, 176, -86, 0, 0.016);
    addDeck(3.2, 176, 86, 0, 0.016);
    addDeck(176, 3.2, 0, -86, 0.024);
    addDeck(176, 3.2, 0, 86, 0.024);

    // Parallel Steel Rail Yard Tracks running cleanly along open N-S rail avenues x=-40 and x=+40 (ZERO building clips!)
    for (const rx of [-40.7, -39.3, 39.3, 40.7]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 178), this.mats.rust);
      rail.position.set(rx, 0.04, 0);
      this.root.add(rail);
    }

    const bkConc = { extMat: this.mats.concrete, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };
    const bkOlive = { extMat: this.mats.containerOlive, floorMat: this.mats.concrete, flatRoof: true, stone: true };
    const bkBlue = { extMat: this.mats.containerBlue, floorMat: this.mats.concrete, flatRoof: true, stone: true };
    const bkRed = { extMat: this.mats.containerRed, floorMat: this.mats.concrete, flatRoof: true, stone: true };

    // 25 Military-Industrial Bunkers, Rail Sheds & Containment Vaults!
    this._buildHouse({ ...bkConc, id: 'cottage', name: 'CHECKPOINT ALPHA', x: -10.5, z: -13, w: 9.6, d: 8.6, h: 3.9, doorSide: 'E', lightType: 'none', graffiti: ['SITE-09', 'LOCKDOWN'] });
    this._buildHouse({ ...bkOlive, id: 'millers', name: 'ARMORY ANNEX', x: -28.5, z: -4, w: 9.8, d: 8.8, h: 4.0, doorSide: 'E', lightType: 'none', graffiti: ['AMMO', 'DEPLETED'] });
    this._buildHouse({ ...bkConc, id: 'store', name: 'DECONTAMINATION BAY', x: -10.8, z: 9.5, w: 9.8, d: 8.6, h: 3.8, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...bkOlive, id: 'cabin', name: 'GUARDHOUSE SOUTH', x: -14.5, z: 26, w: 9.0, d: 8.0, h: 3.7, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...bkConc, id: 'clinic', name: 'BIO-LAB COMMAND', x: 11.2, z: -12.5, w: 10.4, d: 8.8, h: 4.0, doorSide: 'W', lightType: 'clinic', graffiti: ['CONTAINMENT', 'BREACH'] });
    this._buildHouse({ ...bkRed, id: 'redshack', name: 'REACTOR RELAY ROOM', x: 10.6, z: 9.2, w: 8.8, d: 8.0, h: 3.8, doorSide: 'W', lightType: 'red', graffiti: ['DANGER', 'HIGH VOLT'] });
    this._buildHouse({ ...bkBlue, id: 'se_house', name: 'RAIL SWITCH TOWER', x: 15.5, z: 26, w: 9.8, d: 8.4, h: 4.0, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...bkConc, id: 'barn', name: 'LOCOMOTIVE HANGAR', x: 0, z: -30, w: 12.6, d: 9.6, h: 5.0, doorSide: 'S', lightType: 'none', graffiti: ['TRAIN 09', 'DERAILED'] });
    this._buildHouse({ ...bkConc, id: 'chapel', name: 'CENTRAL BLAST BUNKER', x: 27.5, z: -27, w: 11.4, d: 12.2, h: 4.8, doorSide: 'W', lightType: 'candle', graffiti: ['APEX', 'SPECIMEN'] });

    this._buildHouse({ ...bkOlive, id: 'motel', name: 'TROOP BARRACKS W', x: -31, z: 13.5, w: 11.4, d: 9.2, h: 4.0, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...bkConc, id: 'safehouse', name: 'COMMAND BUNKER S', x: -31, z: 48.5, w: 10.8, d: 9.0, h: 4.0, doorSide: 'N', lightType: 'warm', graffiti: ['HOLD THE', 'PERIMETER'] });
    this._buildHouse({ ...bkConc, id: 'precinct', name: 'SECURITY HQ', x: -49.5, z: -26.5, w: 12.0, d: 10.2, h: 4.4, doorSide: 'E', lightType: 'clinic' });
    this._buildHouse({ ...bkOlive, id: 'garage', name: 'ARMORED MOTOR POOL', x: -51, z: 15, w: 11.4, d: 10.0, h: 4.6, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...bkBlue, id: 'pharmacy', name: 'FIELD MED BUNKER', x: 31, z: -9.5, w: 9.8, d: 8.6, h: 3.8, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...bkConc, id: 'warehouse', name: 'ORDNANCE VAULT', x: 49.5, z: 16.5, w: 12.8, d: 11.0, h: 4.8, doorSide: 'W', lightType: 'red', graffiti: ['HEAVY', 'WEAPONS'] });
    this._buildHouse({ ...bkConc, id: 'school', name: 'RADAR OPERATIONS', x: -14, z: -51, w: 13.0, d: 9.8, h: 4.4, doorSide: 'S', lightType: 'none' });
    this._buildHouse({ ...bkOlive, id: 'apartments', name: 'TROOP BARRACKS E', x: 32, z: 49, w: 11.4, d: 9.6, h: 4.2, doorSide: 'N', lightType: 'none' });

    // Outer Bunker Perimeter Facilities (8 New Enterable Bunkers & Hangars!)
    this._buildHouse({ ...bkRed, id: 'firestation', name: 'HAZMAT RESPONSE BAY', x: -76, z: -26, w: 12.2, d: 10.6, h: 4.5, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...bkConc, id: 'lumbermill', name: 'NORTH BLAST HANGAR', x: 24, z: -77, w: 13.4, d: 10.4, h: 5.0, doorSide: 'S', lightType: 'none', graffiti: ['BLACK-BOX', 'VAULT'] });
    this._buildHouse({ ...bkBlue, id: 'postoffice', name: 'COMMS RELAY BUNKER', x: -76, z: 24, w: 11.4, d: 9.8, h: 4.0, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...bkOlive, id: 'diner', name: 'MESS HALL BUNKER', x: 76, z: -24, w: 11.8, d: 9.8, h: 4.0, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...bkConc, id: 'waterworks', name: 'COOLANT TURBINE HALL', x: 76, z: 26, w: 12.4, d: 10.4, h: 4.7, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...bkConc, id: 'funeralhome', name: 'CONTAINMENT MORGUE', x: -24, z: -77, w: 12.0, d: 10.2, h: 4.4, doorSide: 'S', lightType: 'candle' });
    this._buildHouse({ ...bkOlive, id: 'hardware', name: 'ENGINEERING SHED', x: -24, z: 77, w: 12.2, d: 10.0, h: 4.4, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...bkBlue, id: 'busdepot', name: 'RAIL CARGO TERMINAL', x: 24, z: 77, w: 13.0, d: 10.2, h: 4.8, doorSide: 'N', lightType: 'none' });

    this._buildSubstationAndTower();

    // Heavy Steel Freight Boxcars parked cleanly along open x=±40 rail avenues (ZERO building overlaps!)
    this._addRailCar(-40.0, -56.0, true, 'containerBlue');
    this._addRailCar(-40.0, 31.5, true, 'containerRed');
    this._addRailCar(-40.0, 56.5, true, 'containerOlive');
    this._addRailCar(40.0, -56.0, true, 'containerRed');
    this._addRailCar(40.0, -22.5, true, 'containerOchre');
    this._addRailCar(40.0, 56.5, true, 'containerBlue');

    // Blast Concrete Corridor Walls + Stacked Military Containers + Silos (clear of rail tracks & doorways!)
    this._addShippingContainer(-55.0, -14.0, false, 'containerOlive', true);
    this._addShippingContainer(55.0, -4.5, false, 'containerOchre', true);
    this._addShippingContainer(-55.0, -4.5, false, 'containerBlue', true);
    this._addShippingContainer(55.0, -14.0, false, 'containerRed', true);
    this._addShippingContainer(-63.0, -50.0, true, 'containerOlive', true);
    this._addShippingContainer(63.0, 50.0, true, 'containerRed', true);
    this._addFuelSilo(-48, -46, 3.0, 8.5);
    this._addFuelSilo(48, -46, 3.0, 8.5);
    this._addFuelSilo(-52, 46, 2.8, 8.0);
    this._addFuelSilo(52, 46, 2.8, 8.0);
    this._addFuelSilo(-80, -78, 3.2, 9.0);
    this._addFuelSilo(80, 78, 3.2, 9.0);

    // Overhead Military Steel Blast Gantry Arches
    for (const gz of [-6.5, 42.5]) {
      for (const gx of [-6.2, 6.2]) {
        this._addBox(0.65, 8.6, 0.65, gx, 4.3, gz, this.mats.concrete, true, true, true);
      }
      this._addBox(14.5, 0.9, 1.3, 0, 8.6, gz, this.mats.metalDark, false, true, true);
    }

    // Military Vans, Police Escorts, Sandbag Bunkers & Jersey Barriers (clear of rail tracks!)
    this._addWreckedVehicle(8.0, 1.4, false, 'van');
    this._addWreckedVehicle(-14.5, 1.4, false, 'police');
    this._addWreckedVehicle(-20.0, -16.5, true, 'van');
    this._addWreckedVehicle(0.8, 49.5, true, 'police');
    this._addWreckedVehicle(20.0, -3.5, true, 'van');
    this._addWreckedVehicle(-66.5, -5.0, true, 'police');
    this._addWreckedVehicle(66.5, 5.0, true, 'van');

    for (const [bx, bz, blen, alongZ] of [
      [-1.5, -7.8, 2.3, false], [1.5, 13.8, 2.3, false],
      [-38.8, 2.8, 2.3, false], [38.8, -2.8, 2.3, false],
      [-67.0, 4.0, 2.4, false], [67.0, -4.0, 2.4, false]
    ]) this._addJerseyBarrier(bx, bz, blen, alongZ);
    this._addSandbagWall(1.6, -8.2, 4, false);
    this._addSandbagWall(-1.6, 14.2, 4, false);
    this._addSandbagWall(-38.8, -3.5, 4, false);
    this._addSandbagWall(38.8, 3.5, 4, false);
    this._addDumpster(-5.4, -4.8, 0.05);
    this._addDumpster(5.4, 4.8, Math.PI);

    this.sparkLight = this._addVirtualLight(0xff4c24, 0, 14, 1.8, -5.8, 6.2, -6.5);

    // Tall Reinforced Concrete Bunker Compound Perimeter Wall
    const B = this.worldRadius;
    for (let i = -B; i <= B; i += 10) {
      const segW = Math.min(10, B - i + 5);
      this._addBox(segW, 4.4, 0.42, i, 2.2, -B, this.mats.concrete, true, true);
      this._addBox(segW, 4.4, 0.42, i, 2.2, B, this.mats.concrete, true, true);
      this._addBox(0.42, 4.4, segW, -B, 2.2, i, this.mats.concrete, true, true);
      this._addBox(0.42, 4.4, segW, B, 2.2, i, this.mats.concrete, true, true);
    }
  }

  // =========================================================================
  // v3.3.0 FAR-OUTER DISTRICT RING (+8 Enterable Buildings = 33 per Sandbox Map!)
  // Expands all 5 sandbox maps from 188m -> 248m x 248m with non-overlapping avenues!
  // =========================================================================
  _buildSandboxFarOuterDistrict() {
    const roadMat = this.mapId === 'hospital'
      ? this.mats.hospFloor
      : (this.mapId === 'industrial' || this.mapId === 'bunker')
        ? this.mats.concrete
        : this.mats.road;
    const addLane = (w, d, x, z, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };

    // Extend central avenues smoothly from ±92m -> ±122m (zero overlap with existing ±92m strips!)
    addLane(4.8, 30, 0, -107, 0.016);
    addLane(4.8, 30, 0,  107, 0.016);
    addLane(30, 4.8, -107, 0, 0.024);
    addLane(30, 4.8,  107, 0, 0.024);

    // Far-Outer Ring Boulevard (±94m) & Perimeter Patrol Ring (±116m), staggered Y -> 0 z-fighting!
    addLane(3.8, 236, -94, 0, 0.016);
    addLane(3.8, 236,  94, 0, 0.016);
    addLane(236, 3.8, 0, -94, 0.024);
    addLane(236, 3.8, 0,  94, 0.024);
    addLane(3.2, 236, -116, 0, 0.016);
    addLane(3.2, 236,  116, 0, 0.016);
    addLane(236, 3.2, 0, -116, 0.024);
    addLane(236, 3.2, 0,  116, 0.024);

    const themes = {
      oakhaven: {
        a: { extMat: this.mats.woodExt, floorMat: this.mats.floor, flatRoof: false, stone: false },
        b: { extMat: this.mats.stone, floorMat: this.mats.floor, flatRoof: true, stone: true },
        c: { extMat: this.mats.plaster, floorMat: this.mats.floor, flatRoof: false, stone: false },
        names: [
          'OLD MILL WAREHOUSE', 'NORTH QUARANTINE GATEHOUSE', 'ABANDONED SAWMILL', 'EAST COUNTY CLINIC',
          'SOUTH FREIGHT BARN', 'ROUTE-9 MOTEL SOUTH', 'WEST WATER TOWER SHED', 'OUTSKIRT FARMHOUSE'
        ]
      },
      hospital: {
        a: { extMat: this.mats.hospWall, floorMat: this.mats.hospFloor, flatRoof: true, stone: true },
        b: { extMat: this.mats.concrete, floorMat: this.mats.hospFloor, flatRoof: true, stone: true },
        c: { extMat: this.mats.hospWall, floorMat: this.mats.hospFloor, flatRoof: true, stone: true },
        names: [
          'BIOLAB QUARANTINE ANNEX', 'NORTH RESEARCH PAVILION', 'AUTOPSY WING D', 'EAST AMBULANCE BAY',
          'SOUTH GENERATOR ANNEX', 'BLOOD BANK VAULT', 'WEST PATIENT BARRACKS', 'ISOLATION WARD E'
        ]
      },
      industrial: {
        a: { extMat: this.mats.containerRed, floorMat: this.mats.concrete, flatRoof: true, stone: true },
        b: { extMat: this.mats.concrete, floorMat: this.mats.concrete, flatRoof: true, stone: true },
        c: { extMat: this.mats.containerBlue, floorMat: this.mats.concrete, flatRoof: true, stone: true },
        names: [
          'NORTH DRYDOCK WORKSHOP', 'SHIPYARD FOUNDRY', 'EAST CONTAINER CONTROL', 'BULK OIL TERMINAL',
          'SOUTH PIER CUSTOMS', 'TUGBOAT ENGINE HOUSE', 'WEST SCRAP YARD SHED', 'HARBOR RADAR POST'
        ]
      },
      suburbs: {
        a: { extMat: this.mats.woodExt, floorMat: this.mats.floor, flatRoof: false, stone: false },
        b: { extMat: this.mats.plaster, floorMat: this.mats.floor, flatRoof: false, stone: false },
        c: { extMat: this.mats.stone, floorMat: this.mats.floor, flatRoof: true, stone: true },
        names: [
          'CEDAR RIDGE MANOR', 'NORTH ELEMENTARY ANNEX', 'OAKWOOD CUL-DE-SAC HOME', 'EAST STRIP PLAZA',
          'SOUTH CHURCH RECTORY', 'PINECREST GARAGE', 'WEST PARK RANGER CABIN', 'SUBURBAN HARDWARE DEPOT'
        ]
      },
      bunker: {
        a: { extMat: this.mats.concrete, floorMat: this.mats.concrete, flatRoof: true, stone: true },
        b: { extMat: this.mats.containerOlive, floorMat: this.mats.concrete, flatRoof: true, stone: true },
        c: { extMat: this.mats.containerBlue, floorMat: this.mats.concrete, flatRoof: true, stone: true },
        names: [
          'NORTH MISSILE SILO BAY', 'COMMAND BUNKER ALPHA', 'EAST SWITCHYARD TOWER', 'ARMORED CONVOY GARAGE',
          'SOUTH RAIL DEPOT', 'DEEP STORAGE VAULT B', 'WEST PERIMETER BARRACKS', 'DECON TUNNEL STATION'
        ]
      },
      asylum: {
        a: { extMat: this.mats.hospWall, floorMat: this.mats.hospFloor, flatRoof: true, stone: true },
        b: { extMat: this.mats.stone, floorMat: this.mats.hospFloor, flatRoof: true, stone: true },
        c: { extMat: this.mats.concrete, floorMat: this.mats.hospFloor, flatRoof: true, stone: true },
        names: [
          'VIOLENT PATIENT WARD G', 'NORTH HYDROTHERAPY ANNEX', 'BLOOD AUTOPSY PAVILION', 'EAST PADDED CELLBLOCK',
          'SOUTH CREMATORIUM WING', 'ELECTROSHOCK RESEARCH LAB', 'WEST ORDERLY BARRACKS', 'QUARANTINE ISOLATION WING'
        ]
      },
      catacombs: {
        a: { extMat: this.mats.stone, floorMat: this.mats.concrete, flatRoof: false, stone: true },
        b: { extMat: this.mats.concrete, floorMat: this.mats.concrete, flatRoof: true, stone: true },
        c: { extMat: this.mats.woodExt, floorMat: this.mats.floor, flatRoof: false, stone: false },
        names: [
          'NORTH OSSUARY MAUSOLEUM', 'HIGH PRIEST CRYPT', 'EAST BELLTOWER CHAPEL', 'GRAVEDIGGER LODGE',
          'SOUTH BONE VAULT', 'ABANDONED MORTUARY HALL', 'WEST FAMILY TOMB', 'CURSED RELIQUARY SHRINE'
        ]
      }
    };
    const th = themes[this.mapId] || themes.oakhaven;

    const specs = [
      { id: 'far_nw', x: -105, z:  -60, w: 12.6, d: 10.6, h: 4.3, doorSide: 'E', mat: th.b, lightType: 'red',    graffiti: ['BLACK-BOX', 'OUTER NW'] },
      { id: 'far_n',  x:  -24, z: -106, w: 13.4, d: 10.6, h: 4.4, doorSide: 'S', mat: th.a, lightType: 'none',   graffiti: ['NO ESCAPE', 'NORTH'] },
      { id: 'far_ne', x:  105, z:  -60, w: 12.6, d: 10.6, h: 4.4, doorSide: 'W', mat: th.c, lightType: 'clinic', graffiti: ['SECTOR NE', 'SIGNAL'] },
      { id: 'far_e',  x:  106, z:   24, w: 12.6, d: 10.6, h: 4.2, doorSide: 'W', mat: th.a, lightType: 'none' },
      { id: 'far_se', x:   62, z:  106, w: 13.0, d: 10.6, h: 4.4, doorSide: 'N', mat: th.b, lightType: 'warm',   graffiti: ['DRIVE #3', 'HOLD'] },
      { id: 'far_s',  x:  -24, z:  106, w: 13.0, d: 10.6, h: 4.3, doorSide: 'N', mat: th.c, lightType: 'none' },
      { id: 'far_sw', x: -105, z:   60, w: 12.6, d: 10.6, h: 4.2, doorSide: 'E', mat: th.a, lightType: 'red' },
      { id: 'far_w',  x: -106, z:  -18, w: 12.6, d: 10.6, h: 4.2, doorSide: 'E', mat: th.b, lightType: 'none' },
      // +4 Canal Lockhouses & Underground Subway/Sewer Headhouses (37 total enterable buildings per sandbox map!)
      { id: 'head_n', x:   52, z: -106, w: 12.6, d: 10.6, h: 4.3, doorSide: 'S', mat: th.c, lightType: 'warm',   graffiti: ['NORTH CANAL', 'ACCESS'] },
      { id: 'head_w', x: -105, z:   18, w: 12.6, d: 10.6, h: 4.3, doorSide: 'E', mat: th.b, lightType: 'red',    graffiti: ['SUBWAY B2', 'WEST'] },
      { id: 'head_e', x:  105, z:  -18, w: 12.6, d: 10.6, h: 4.3, doorSide: 'W', mat: th.a, lightType: 'clinic', graffiti: ['SEWER B2', 'EAST'] },
      { id: 'head_s', x:   18, z:  106, w: 12.6, d: 10.6, h: 4.3, doorSide: 'N', mat: th.b, lightType: 'warm',   graffiti: ['SOUTH CANAL', 'LOCK'] }
    ];
    const extraNames = ['NORTH CANAL LOCKHOUSE', 'WEST SUBWAY HEADHOUSE', 'EAST SEWER STATION', 'SOUTH CANAL PUMP HOUSE'];
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      this._buildHouse({
        ...s.mat,
        id: s.id, name: th.names[i] || extraNames[i - 8],
        x: s.x, z: s.z, w: s.w, d: s.d, h: s.h,
        doorSide: s.doorSide, lightType: s.lightType,
        graffiti: s.graffiti
      });
    }

    // Atmospheric far-outer roadblocks strictly clear of all doorways!
    this._addWreckedVehicle(-93.5, -93.5, false, 'police');
    this._addWreckedVehicle( 93.5, -93.5, false, 'ambulance');
    this._addWreckedVehicle(-93.5,  93.5, false, 'van');
    this._addWreckedVehicle( 93.5,  93.5, false, 'pickup');
    this._addSandbagWall(-92.0,  2.0, 4, true);
    this._addSandbagWall( 92.0, -2.0, 4, true);
    this._addSandbagWall( 14.0, -92.0, 4, false);
    this._addSandbagWall(-14.0,  92.0, 4, false);
    if (this.mapId === 'industrial' || this.mapId === 'bunker') {
      this._addFuelSilo(-116, -98, 2.8, 6.8);
      this._addFuelSilo( 116, -98, 2.8, 6.8);
      this._addFuelSilo(-116,  98, 2.8, 6.8);
      this._addFuelSilo( 116,  98, 2.8, 6.8);
    } else if (this.mapId === 'hospital') {
      this._addHospitalGurney(-91.0, -34.0, 0.2);
      this._addHospitalGurney( 91.0,  46.0, -0.3);
    } else {
      for (const [tx, tz] of [[-116, -98], [116, -98], [-116, 98], [116, 98], [-64, 112]]) {
        this._buildOrganicTree(tx, tz, 1.15);
      }
    }
  }

  // =========================================================================
  // v3.4.0 MULTI-LEVEL ELEVATION ZONES, MASSIVE CANALS & UNDERGROUND NETWORKS
  // =========================================================================
  _addElevationZone(minX, maxX, minZ, maxZ, y0, y1, axis = 'flat', label = null) {
    this.elevationZones.push({ minX, maxX, minZ, maxZ, y0, y1, axis, label });
  }

  _addWalkRamp(minX, maxX, minZ, maxZ, y0, y1, axis = 'z', label = null) {
    // Register ramp height zone BEFORE flat lower bed so ramps take priority on overlap!
    this.elevationZones.unshift({ minX, maxX, minZ, maxZ, y0, y1, axis, label });
    const w = maxX - minX;
    const d = maxZ - minZ;
    const baseY = Math.min(y0, y1) - 0.18;
    const run = axis === 'z' ? d : w;
    const span = axis === 'z' ? w : d;

    // Solid monolithic 3D poured-concrete wedge (NO floating plank / NO black void underneath!)
    const shape = new THREE.Shape();
    shape.moveTo(0, baseY);
    shape.lineTo(run, baseY);
    shape.lineTo(run, y1);
    shape.lineTo(0, y0);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: span, bevelEnabled: false, steps: 1 });
    // Scale UVs cleanly so concrete texture tiles naturally across the ramp slope & sides
    const uvAttr = geo.attributes.uv;
    if (uvAttr) {
      for (let i = 0; i < uvAttr.count; i++) {
        uvAttr.setXY(i, uvAttr.getX(i) * 0.35, uvAttr.getY(i) * 0.35);
      }
      uvAttr.needsUpdate = true;
    }

    const mesh = new THREE.Mesh(geo, this.mats.concrete);
    if (axis === 'x') {
      // Local +X -> world +X (minX..maxX), local +Z -> world +Z (minZ..maxZ)
      mesh.position.set(minX, 0, minZ);
    } else {
      // rotateY(-PI/2): local (x, y, z) -> world (-z, y, +x)
      // So placing at (maxX, 0, minZ) maps x_local [0..d] -> world Z [minZ..maxZ] and z_local [0..w] -> world X [maxX..minX]!
      mesh.rotation.y = -Math.PI / 2;
      mesh.position.set(maxX, 0, minZ);
    }
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    this.root.add(mesh);
    this.shootables.push(mesh);
  }

  getGroundY(x, z) {
    const zones = this.elevationZones;
    if (!zones || zones.length === 0) return 0;
    for (let i = 0; i < zones.length; i++) {
      const zn = zones[i];
      if (x >= zn.minX && x <= zn.maxX && z >= zn.minZ && z <= zn.maxZ) {
        if (zn.axis === 'flat' || zn.y0 === zn.y1) return zn.y0;
        const t = zn.axis === 'z'
          ? (z - zn.minZ) / Math.max(0.001, zn.maxZ - zn.minZ)
          : (x - zn.minX) / Math.max(0.001, zn.maxX - zn.minX);
        return zn.y0 + (zn.y1 - zn.y0) * Math.max(0, Math.min(1, t));
      }
    }
    return 0;
  }

  getZoneLabelAt(x, z) {
    const zones = this.elevationZones;
    if (!zones || zones.length === 0) return null;
    for (let i = 0; i < zones.length; i++) {
      const zn = zones[i];
      if (zn.label && x >= zn.minX && x <= zn.maxX && z >= zn.minZ && z <= zn.maxZ) {
        return zn.label;
      }
    }
    return null;
  }

  _buildSandboxCanalAndUndergroundRing() {
    // Continuous 1,000m+ perimeter ring around [±125..±144]:
    //  • NORTH & SOUTH: Massive Open-Top Sunken Flooded Drainage Canals (depth -3.2m, water, bridges, 6 ramps)
    //  • WEST: Massive Enclosed Underground Subway Tunnel (depth -3.4m, vaulted roof with open stairwell shafts, tracks, 3 ramps)
    //  • EAST: Massive Enclosed Underground Sewer & Catacombs (depth -3.4m, vaulted roof with open stairwell shafts, stream, 3 ramps)
    const addPlane = (w, d, x, y, z, mat, flipCeil = false) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      m.rotation.x = flipCeil ? Math.PI / 2 : -Math.PI / 2;
      m.position.set(x, y, z);
      if (!flipCeil) { m.receiveShadow = true; this.shootables.push(m); }
      this.root.add(m);
    };

    // 1. NORTH & SOUTH MASSIVE FLOODED CANALS (z in [-144, -125] and [+125, +144], full width 288m!)
    addPlane(288, 20, 0, -3.2, -134.5, this.mats.subVault);
    addPlane(288, 20, 0, -3.2,  134.5, this.mats.subVault);
    addPlane(286, 18.6, 0, -3.02, -134.5, this.mats.canalWater);
    addPlane(286, 18.6, 0, -3.02,  134.5, this.mats.canalWater);
    this._addElevationZone(-144, 144, -144, -125, -3.2, -3.2, 'flat', 'NORTH FLOODED CANAL — DEPTH -3.2m');
    this._addElevationZone(-144, 144,  125,  144, -3.2, -3.2, 'flat', 'SOUTH FLOODED CANAL — DEPTH -3.2m');

    // 2. WEST MASSIVE UNDERGROUND SUBWAY TUNNEL & EAST MASSIVE UNDERGROUND SEWER CATACOMBS (x in [±125..±144])
    addPlane(20, 250, -134.5, -3.4, 0, this.mats.subVault);
    addPlane(20, 250,  134.5, -3.4, 0, this.mats.subVault);
    // Outer tunnel roof slabs [±136..±144.4] split cleanly around the 2 staggered outer stairwell shafts (z = -44, +44)!
    const outerRampCoords = [-44, 44];
    // Continuous center ceiling strip [±133.2..±136.0] (2.8m wide between inner & outer shafts)
    this._addBox(2.9, 0.55, 250, -134.6, 0.45, 0, this.mats.concrete, false, true, false);
    this._addBox(2.9, 0.55, 250,  134.6, 0.45, 0, this.mats.concrete, false, true, false);
    let outRoofZ = -125;
    for (const rc of outerRampCoords) {
      if (rc - 4.2 > outRoofZ) {
        const segLen = (rc - 4.2) - outRoofZ;
        const segMid = (outRoofZ + (rc - 4.2)) * 0.5;
        this._addBox(8.4, 0.55, segLen, -140.2, 0.45, segMid, this.mats.concrete, false, true, false);
        this._addBox(8.4, 0.55, segLen,  140.2, 0.45, segMid, this.mats.concrete, false, true, false);
      }
      this._addBox(8.4, 4.22, 0.45, -140.2, -1.39, rc - 4.15, this.mats.concrete, true, true, false);
      this._addBox(8.4, 4.22, 0.45, -140.2, -1.39, rc + 4.15, this.mats.concrete, true, true, false);
      this._addBox(8.4, 4.22, 0.45,  140.2, -1.39, rc - 4.15, this.mats.concrete, true, true, false);
      this._addBox(8.4, 4.22, 0.45,  140.2, -1.39, rc + 4.15, this.mats.concrete, true, true, false);
      outRoofZ = rc + 4.2;
    }
    if (125 > outRoofZ) {
      const segLen = 125 - outRoofZ;
      const segMid = (outRoofZ + 125) * 0.5;
      this._addBox(8.4, 0.55, segLen, -140.2, 0.45, segMid, this.mats.concrete, false, true, false);
      this._addBox(8.4, 0.55, segLen,  140.2, 0.45, segMid, this.mats.concrete, false, true, false);
    }

    // Inner tunnel roof slabs [±125..±133.2] ONLY in segments between the 3 stairwell shafts (rc = -76, 0, +76)!
    const rampCoords = [-76, 0, 76];
    let roofCurZ = -125;
    for (const rc of rampCoords) {
      if (rc - 4.2 > roofCurZ) {
        const segLen = (rc - 4.2) - roofCurZ;
        const segMid = (roofCurZ + (rc - 4.2)) * 0.5;
        this._addBox(8.4, 0.55, segLen, -129.1, 0.45, segMid, this.mats.concrete, false, true, false);
        this._addBox(8.4, 0.55, segLen,  129.1, 0.45, segMid, this.mats.concrete, false, true, false);
      }
      // Solid concrete stairwell shaft walls from tunnel floor (-3.5m) up to roof parapet (+0.72m) framing each subway/sewer entrance!
      this._addBox(8.4, 4.22, 0.45, -129.1, -1.39, rc - 4.15, this.mats.concrete, true, true, false);
      this._addBox(8.4, 4.22, 0.45, -129.1, -1.39, rc + 4.15, this.mats.concrete, true, true, false);
      this._addBox(8.4, 4.22, 0.45,  129.1, -1.39, rc - 4.15, this.mats.concrete, true, true, false);
      this._addBox(8.4, 4.22, 0.45,  129.1, -1.39, rc + 4.15, this.mats.concrete, true, true, false);
      roofCurZ = rc + 4.2;
    }
    if (125 > roofCurZ) {
      const segLen = 125 - roofCurZ;
      const segMid = (roofCurZ + 125) * 0.5;
      this._addBox(8.4, 0.55, segLen, -129.1, 0.45, segMid, this.mats.concrete, false, true, false);
      this._addBox(8.4, 0.55, segLen,  129.1, 0.45, segMid, this.mats.concrete, false, true, false);
    }

    // East Sewer central murky drainage stream
    addPlane(4.6, 248, 136.5, -3.26, 0, this.mats.canalWater);
    this._addElevationZone(-144, -125, -125, 125, -3.4, -3.4, 'flat', 'WEST UNDERGROUND SUBWAY — LEVEL B2');
    this._addElevationZone( 125,  144, -125, 125, -3.4, -3.4, 'flat', 'EAST UNDERGROUND SEWER CATACOMBS — B2');

    // West Subway twin steel rail tracks + vaulted concrete tunnel arches & crimson bulbs every 18m!
    for (const rx of [-138.2, -136.6]) {
      this._addBox(0.11, 0.12, 244, rx, -3.32, 0, this.mats.rust, false, false, false);
    }
    for (let z = -114; z <= 114; z += 18) {
      // Skip overhead ribs directly inside inner (-76, 0, 76) or outer (-44, 44) open stairwell cutouts
      if (Math.abs(z + 76) < 6 || Math.abs(z) < 6 || Math.abs(z - 76) < 6 || Math.abs(z + 44) < 6 || Math.abs(z - 44) < 6) continue;
      this._addBox(18.5, 0.55, 0.8, -134.5, -0.05, z, this.mats.concrete, false, true, false);
      this._addBox(18.5, 0.55, 0.8,  134.5, -0.05, z, this.mats.concrete, false, true, false);
      if (Math.abs(z) % 36 === 6) {
        this._addVirtualLight(0xff3322, 2.6, 15, 1.8, -134.5, -0.5, z);
        this._addVirtualLight(0xffaa33, 2.4, 15, 1.8,  134.5, -0.5, z);
      }
    }
    // Grounded Overhead Steel Pipe Bridges & Sodium Lights over North & South Flooded Canals
    for (let x = -108; x <= 108; x += 36) {
      for (const sz of [-1, 1]) {
        this._addBox(0.65, 0.45, 19.2, x, 1.25, sz * 134.5, this.mats.rust, false, true, false);
        this._addBox(0.55, 4.65, 0.55, x, -1.05, sz * 143.6, this.mats.rust, false, true, false);
        this._addBox(0.55, 4.65, 0.55, x, -1.05, sz * 125.4, this.mats.rust, false, true, false);
        this._addVirtualLight(0x88ccff, 2.2, 16, 1.8, x, 0.8, sz * 134.5);
      }
    }

    // 3. 12 INNER RAMPS (±125) + 8 OUTER RAMPS (±144) connecting Town <-> Canals/Subway <-> Outer Dark Woods!
    const buildRetainingWithRamps = (isHoriz, sideSign, edgeDist, coords, isOuter) => {
      let cur = isOuter ? -144 : -125;
      const limit = isOuter ? 144 : 125;
      for (const rc of coords) {
        if (rc - 4.0 > cur) {
          const len = (rc - 4.0) - cur;
          const mid = (cur + (rc - 4.0)) * 0.5;
          if (isHoriz) {
            this._addBox(len, 4.1, 0.65, mid, -1.25, sideSign * (edgeDist + (isOuter ? -0.1 : 0.1)), this.mats.concrete, true, true);
          } else {
            this._addBox(0.65, 4.3, len, sideSign * (edgeDist + (isOuter ? -0.1 : 0.1)), -1.35, mid, this.mats.concrete, true, true);
          }
        }
        // Build solid 8m-wide monolithic concrete ramp connecting surface (y=0) <-> canal/tunnel bed (-3.2/-3.4)
        if (!isOuter) {
          if (isHoriz) {
            if (sideSign < 0) this._addWalkRamp(rc - 4.0, rc + 4.0, -133, -125, -3.2, 0, 'z', 'NORTH CANAL ACCESS RAMP');
            else              this._addWalkRamp(rc - 4.0, rc + 4.0,  125,  133, 0, -3.2, 'z', 'SOUTH CANAL ACCESS RAMP');
          } else {
            if (sideSign < 0) this._addWalkRamp(-133, -125, rc - 4.0, rc + 4.0, -3.4, 0, 'x', 'WEST SUBWAY STAIRS');
            else              this._addWalkRamp( 125,  133, rc - 4.0, rc + 4.0, 0, -3.4, 'x', 'EAST SEWER STAIRS');
          }
        } else {
          if (isHoriz) {
            if (sideSign < 0) this._addWalkRamp(rc - 4.0, rc + 4.0, -144, -136, 0, -3.2, 'z', 'NORTH FOREST RAMP');
            else              this._addWalkRamp(rc - 4.0, rc + 4.0,  136,  144, -3.2, 0, 'z', 'SOUTH FOREST RAMP');
          } else {
            if (sideSign < 0) this._addWalkRamp(-144, -136, rc - 4.0, rc + 4.0, 0, -3.4, 'x', 'WEST WOODS STAIRS');
            else              this._addWalkRamp( 136,  144, rc - 4.0, rc + 4.0, -3.4, 0, 'x', 'EAST WOODS STAIRS');
          }
        }
        cur = rc + 4.0;
      }
      if (limit > cur) {
        const len = limit - cur;
        const mid = (cur + limit) * 0.5;
        if (isHoriz) {
          this._addBox(len, 4.1, 0.65, mid, -1.25, sideSign * (edgeDist + (isOuter ? -0.1 : 0.1)), this.mats.concrete, true, true);
        } else {
          this._addBox(0.65, 4.3, len, sideSign * (edgeDist + (isOuter ? -0.1 : 0.1)), -1.35, mid, this.mats.concrete, true, true);
        }
      }
    };
    buildRetainingWithRamps(true, -1, 125, rampCoords, false);
    buildRetainingWithRamps(true,  1, 125, rampCoords, false);
    buildRetainingWithRamps(false, -1, 125, rampCoords, false);
    buildRetainingWithRamps(false,  1, 125, rampCoords, false);

    buildRetainingWithRamps(true, -1, 144, outerRampCoords, true);
    buildRetainingWithRamps(true,  1, 144, outerRampCoords, true);
    buildRetainingWithRamps(false, -1, 144, outerRampCoords, true);
    buildRetainingWithRamps(false,  1, 144, outerRampCoords, true);
  }

  // =========================================================================
  // v3.8.0 MASSIVE 348m OUTER DARK WOODS, 14 NEW BUILDINGS, CARS & HORROR FORESTS
  // =========================================================================
  _buildSandboxOuterWoodsAndOutposts() {
    const groundMat = this.mapId === 'industrial' || this.mapId === 'bunker'
      ? this.mats.concrete
      : (this.mats.ground || this.mats.mud || this.mats.road);
    const roadMat = this.mapId === 'hospital'
      ? this.mats.hospFloor
      : (this.mapId === 'industrial' || this.mapId === 'bunker')
        ? this.mats.concrete
        : this.mats.road;

    const addGroundStrip = (w, d, x, z, y, mat) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
      this.shootables.push(m);
    };

    // 4 Seamless Outer Terrain Strips framing [±144..±175] (ZERO overlap over sunken canals/subways!)
    addGroundStrip(350, 31, 0, -159.5, 0.0, groundMat);
    addGroundStrip(350, 31, 0,  159.5, 0.0, groundMat);
    addGroundStrip(31, 288, -159.5, 0, 0.0, groundMat);
    addGroundStrip(31, 288,  159.5, 0, 0.0, groundMat);

    // Outer Quarantine Highway Loop at ±150m (staggered Y for 0 z-fighting!)
    addGroundStrip(308, 4.4, 0, -150, 0.018, roadMat);
    addGroundStrip(308, 4.4, 0,  150, 0.018, roadMat);
    addGroundStrip(4.4, 308, -150, 0, 0.025, roadMat);
    addGroundStrip(4.4, 308,  150, 0, 0.025, roadMat);

    // Solid 348m Outer Perimeter Containment Walls at ±174.4 (NO black void edges!)
    this._addBox(350, 7.6, 1.0, 0, 3.6, -174.4, this.mats.concrete, true, true, false);
    this._addBox(350, 7.6, 1.0, 0, 3.6,  174.4, this.mats.concrete, true, true, false);
    this._addBox(1.0, 7.6, 350, -174.4, 3.6, 0, this.mats.concrete, true, true, false);
    this._addBox(1.0, 7.6, 350,  174.4, 3.6, 0, this.mats.concrete, true, true, false);

    // Theme-matched materials for 14 brand-new Enterable Outer Buildings (51 total buildings per sandbox map!)
    const isDarkStone = this.mapId === 'catacombs' || this.mapId === 'asylum';
    const isIndustrial = this.mapId === 'industrial' || this.mapId === 'bunker';
    const matA = {
      extMat: this.mapId === 'hospital' ? this.mats.hospWall : isIndustrial ? this.mats.containerRed : isDarkStone ? this.mats.stone : this.mats.woodExt,
      floorMat: this.mapId === 'hospital' ? this.mats.hospFloor : isIndustrial ? this.mats.concrete : this.mats.floor,
      flatRoof: this.mapId === 'hospital' || isIndustrial,
      stone: isDarkStone || isIndustrial
    };
    const matB = {
      extMat: isIndustrial ? this.mats.concrete : this.mats.stone,
      floorMat: this.mapId === 'hospital' ? this.mats.hospFloor : this.mats.floor,
      flatRoof: true,
      stone: true
    };
    const matC = {
      extMat: this.mapId === 'hospital' ? this.mats.hospWall : isIndustrial ? this.mats.containerBlue : this.mats.plaster,
      floorMat: this.mapId === 'hospital' ? this.mats.hospFloor : this.mats.floor,
      flatRoof: this.mapId === 'hospital' || isIndustrial,
      stone: isIndustrial
    };

    const outerSpecs = [
      { id: 'out_nw',  name: 'NORTHWEST RANGER LODGE',     x: -116, z: -162, w: 12.8, d: 10.4, h: 4.3, doorSide: 'S', mat: matA, lightType: 'red',    graffiti: ['KEEP OUT', 'FOREST'] },
      { id: 'out_n1',  name: 'HIGHWAY 9 GAS STATION',      x:  -44, z: -162, w: 13.4, d: 10.4, h: 4.4, doorSide: 'S', mat: matB, lightType: 'warm',   graffiti: ['NO FUEL', 'DEAD'] },
      { id: 'out_n2',  name: 'NORTH QUARANTINE BARRACKS',  x:   44, z: -162, w: 13.4, d: 10.4, h: 4.4, doorSide: 'S', mat: matC, lightType: 'clinic', graffiti: ['SECTOR 9', 'BIOHAZARD'] },
      { id: 'out_ne',  name: 'NORTHEAST RADIO OUTPOST',    x:  116, z: -162, w: 12.8, d: 10.4, h: 4.3, doorSide: 'S', mat: matA, lightType: 'red',    graffiti: ['SIGNAL LOST', 'RUN'] },
      { id: 'out_e1',  name: 'EAST WOODS SAWHOUSE',        x:  162, z:  -92, w: 10.4, d: 12.8, h: 4.3, doorSide: 'W', mat: matB, lightType: 'none',   graffiti: ['DONT ENTER', 'BLOOD'] },
      { id: 'out_e2',  name: 'EAST CHECKPOINT ARMORY',     x:  162, z:    0, w: 10.4, d: 13.2, h: 4.4, doorSide: 'W', mat: matC, lightType: 'red',    graffiti: ['ARMORY', 'OVERRUN'] },
      { id: 'out_e3',  name: 'SOUTHEAST FOREST CABIN',     x:  162, z:   92, w: 10.4, d: 12.8, h: 4.2, doorSide: 'W', mat: matA, lightType: 'none' },
      { id: 'out_se',  name: 'SOUTHEAST FREIGHT DEPOT',    x:  116, z:  162, w: 12.8, d: 10.4, h: 4.4, doorSide: 'N', mat: matB, lightType: 'warm',   graffiti: ['CONVOY', 'FALLEN'] },
      { id: 'out_s1',  name: 'SOUTH BORDER MORGUE ANNEX',  x:   44, z:  162, w: 13.4, d: 10.4, h: 4.4, doorSide: 'N', mat: matC, lightType: 'red',    graffiti: ['BODY PIT', 'HELP'] },
      { id: 'out_s2',  name: 'SOUTH FOREST GUARDHOUSE',    x:  -44, z:  162, w: 13.4, d: 10.4, h: 4.3, doorSide: 'N', mat: matA, lightType: 'none' },
      { id: 'out_sw',  name: 'SOUTHWEST SIGNAL BUNKER',    x: -116, z:  162, w: 12.8, d: 10.4, h: 4.4, doorSide: 'N', mat: matB, lightType: 'clinic', graffiti: ['DRIVE #4', 'BLACK-BOX'] },
      { id: 'out_w1',  name: 'WEST PINE WOODS SHACK',      x: -162, z:   92, w: 10.4, d: 12.8, h: 4.2, doorSide: 'E', mat: matA, lightType: 'none' },
      { id: 'out_w2',  name: 'WEST SUBWAY CONTROL HOUSE',  x: -162, z:    0, w: 10.4, d: 13.2, h: 4.4, doorSide: 'E', mat: matC, lightType: 'red',    graffiti: ['TUNNEL B2', 'LOCKDOWN'] },
      { id: 'out_w3',  name: 'NORTHWEST HUNTING CABIN',    x: -162, z:  -92, w: 10.4, d: 12.8, h: 4.3, doorSide: 'E', mat: matB, lightType: 'warm' }
    ];
    for (const s of outerSpecs) {
      this._buildHouse({
        ...s.mat,
        id: s.id, name: s.name,
        x: s.x, z: s.z, w: s.w, d: s.d, h: s.h,
        doorSide: s.doorSide, lightType: s.lightType,
        graffiti: s.graffiti
      });
    }

    // 18+ Wrecked Cars, Ambulances, Police Cruisers & Abandoned Vans lining outer highway & avenues!
    const outerCars = [
      [-82, -150, false, 'police'],   [  0, -150, false, 'ambulance'], [ 82, -150, false, 'van'],
      [-82,  150, false, 'pickup'],   [  0,  150, false, 'police'],    [ 82,  150, false, 'ambulance'],
      [-150, -124, true, 'van'],      [-150,  -44, true, 'police'],    [-150,   44, true, 'pickup'],
      [-150,  124, true, 'ambulance'],[ 150, -124, true, 'pickup'],    [ 150,  -44, true, 'ambulance'],
      [ 150,   44, true, 'police'],   [ 150,  124, true, 'van'],
      // Extra inner-ring abandoned cars strictly along road shoulders (clear of all house doors!)
      [-64, -94, false, 'police'],    [ 64, -94, false, 'van'],
      [-64,  94, false, 'ambulance'], [ 64,  94, false, 'pickup']
    ];
    for (const [cx, cz, rot, kind] of outerCars) {
      this._addWreckedVehicle(cx, cz, rot, kind);
    }

    // 52+ Dense Gnarled Horror Trees forming terrifying pitch-dark perimeter woods & fog groves!
    const forestTrees = [
      // North Woods
      [-164, -164], [-142, -165], [-94, -164], [-72, -161], [-20, -165], [  0, -164], [ 20, -165],
      [  72, -161], [  94, -164], [142, -165], [164, -164], [-134, -148], [-10, -147], [ 14, -147], [134, -148],
      // South Woods
      [-164,  164], [-142,  165], [-94,  164], [-72,  161], [-20,  165], [  0,  164], [ 20,  165],
      [  72,  161], [  94,  164], [142,  165], [164,  164], [-134,  148], [-14,  147], [ 12,  147], [134,  148],
      // West Woods
      [-165, -134], [-162, -114], [-165,  -64], [-162,  -30], [-162,   30], [-165,   64], [-162,  114], [-165,  134],
      [-147,  -72], [-147,  -16], [-147,   16], [-147,   72],
      // East Woods
      [ 165, -134], [ 162, -114], [ 165,  -64], [ 162,  -30], [ 162,   30], [ 165,   64], [ 162,  114], [ 165,  134],
      [ 147,  -72], [ 147,  -16], [ 147,   16], [ 147,   72]
    ];
    for (let i = 0; i < forestTrees.length; i++) {
      const [tx, tz] = forestTrees[i];
      const sc = 0.95 + ((i * 37) % 10) * 0.055;
      this._buildOrganicTree(tx, tz, sc);
    }

    // Eerie crimson emergency beacon lights at outer road corners so players glimpse distant red glows through the fog!
    for (const [lx, lz] of [[-150, -150], [150, -150], [-150, 150], [150, 150]]) {
      this._addVirtualLight(0xff2a1c, 3.0, 20, 2.2, lx, 3.2, lz);
    }
  }

  // =========================================================================
  // NO MORE ROOM IN HELL (NMRiH) OBJECTIVE ESCAPE MAPS (4 Massive 5-Sector Maps!)
  // =========================================================================
  _addNmoSectorDivider(z, gateId, label, openStyle = 'swing', visualKind = 'chain', interactable = true, floorY = 0) {
    // Solid concrete/steel perimeter divider wings spanning [-76, -4.2] and [+4.2, +76] (sealed tight down to floorY!)
    const wallH = 5.2 - floorY;
    const wallCy = floorY + wallH * 0.5;
    this._addBox(71.8, wallH, 0.72, -40.1, wallCy, z, this.mats.concrete, true, true);
    this._addBox(71.8, wallH, 0.72,  40.1, wallCy, z, this.mats.concrete, true, true);
    // Steel gateway frame pillars & overhead header beam
    this._addBox(0.55, wallH, 0.95, -4.3, wallCy, z, this.mats.metalDark, true, true);
    this._addBox(0.55, wallH, 0.95, 4.3, wallCy, z, this.mats.metalDark, true, true);
    this._addBox(9.2, 0.75, 1.05, 0, 4.85, z, this.mats.containerOchre, false, true);

    // Dynamic status LED indicator (Red when locked -> Bright Green when opened!)
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2418 });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.22, 0.24), ledMat);
    led.position.set(3.55, 3.85, z + 0.56);
    led.userData.dynamic = true;
    this.root.add(led);
    const ledLight = this._addVirtualLight(0xff2418, 4.5, 9, 1.8, 3.55, 3.85, z + 1.1);

    // Dynamic moving gate leaf (marked userData.dynamic=true so static batcher preserves its animation!)
    const leafPivot = new THREE.Group();
    if (openStyle === 'swing') {
      leafPivot.position.set(-4.0, floorY, z);
    } else {
      leafPivot.position.set(0, floorY, z);
    }
    const leafX = openStyle === 'swing' ? 4.0 : 0;

    if (visualKind === 'chain') {
      // Heavy iron bar fence + rusted padlock & hazard cross-bar
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.22, 0.22), this.mats.metalDark);
      topBar.position.set(leafX, 3.9, 0);
      const midBar = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.22, 0.24), this.mats.containerOchre);
      midBar.position.set(leafX, 1.8, 0);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.22, 0.22), this.mats.metalDark);
      botBar.position.set(leafX, 0.35, 0);
      leafPivot.add(topBar, midBar, botBar);
      for (let bx = -3.6; bx <= 3.61; bx += 0.72) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.8, 6), this.mats.rust);
        bar.position.set(leafX + bx, 2.0, 0);
        leafPivot.add(bar);
      }
      // Glowing brass padlock right at center so player spots where to cut!
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.36), this.mats.pkAmmoStripe);
      lock.position.set(leafX, 1.78, 0.16);
      leafPivot.add(lock);
    } else if (visualKind === 'shutter') {
      // Corrugated steel roll-up security shutter with amber hazard band
      const panel = new THREE.Mesh(new THREE.BoxGeometry(8.15, 4.35, 0.30), this.mats.metalDark);
      panel.position.set(leafX, 2.2, 0);
      const band = new THREE.Mesh(new THREE.BoxGeometry(8.18, 0.32, 0.34), this.mats.containerOchre);
      band.position.set(leafX, 1.45, 0);
      leafPivot.add(panel, band);
    } else if (visualKind === 'airlock') {
      // Heavy nuclear-shelter steel bulkhead blast door
      const slab = new THREE.Mesh(new THREE.BoxGeometry(8.15, 4.4, 0.46), this.mats.containerBlue);
      slab.position.set(leafX, 2.2, 0);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(8.18, 0.38, 0.50), this.mats.containerOchre);
      stripe.position.set(leafX, 1.5, 0);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 14), this.mats.rust);
      wheel.position.set(leafX, 1.9, 0.28);
      leafPivot.add(slab, stripe, wheel);
    } else if (visualKind === 'barricade') {
      // Collapsed concrete & timber rubble barricade (C4 breach target!)
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(8.1, 2.8, 1.15), this.mats.concrete);
      b1.position.set(leafX, 1.4, 0);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.5, 0.85), this.mats.stone);
      b2.position.set(leafX - 0.6, 3.1, 0.05); b2.rotation.z = 0.09;
      const b3 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 0.24), this.mats.darkWood);
      b3.position.set(leafX + 1.6, 2.6, 0.55); b3.rotation.z = -0.35;
      const targetMark = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.14), this.mats.pkBlackbox);
      targetMark.position.set(leafX, 1.45, 0.62);
      leafPivot.add(b1, b2, b3, targetMark);
    } else {
      // Welded steel escape grate (Acetylene Welding Torch target!)
      const frame = new THREE.Mesh(new THREE.BoxGeometry(8.1, 4.2, 0.24), this.mats.rust);
      frame.position.set(leafX, 2.1, 0);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.45, 0.30), this.mats.containerRed);
      plate.position.set(leafX, 1.75, 0);
      leafPivot.add(frame, plate);
    }

    leafPivot.traverse((m) => { if (m.isMesh) m.userData.dynamic = true; });
    this.root.add(leafPivot);

    const collider = { minX: -4.2, maxX: 4.2, minZ: z - 0.65, maxZ: z + 0.65, maxY: 4.8, disabled: false };
    const lightBlocker = { minX: -4.2, maxX: 4.2, minY: floorY, maxY: 4.8, minZ: z - 0.55, maxZ: z + 0.55, disabled: false };
    this.colliders.push(collider);
    this.lightBlockers.push(lightBlocker);

    this.nmoGates[gateId] = {
      id: gateId, label, z, openStyle, floorY,
      leafPivot, ledMat, ledLight, collider, lightBlocker,
      opened: false, openAnim: 0,
      pos: new THREE.Vector3(0, 1.5 + floorY, z)
    };

    if (interactable) {
      this.interactables.push({
        id: gateId,
        label,
        pos: new THREE.Vector3(0, 1.2 + floorY, z + 2.1),
        radius: 4.2,
        isNmoGate: true
      });
    }
  }

  openNmoGate(gateId) {
    const g = this.nmoGates && this.nmoGates[gateId];
    if (!g || g.opened) return false;
    g.opened = true;
    g.collider.disabled = true;
    g.lightBlocker.disabled = true;
    g.ledMat.color.setHex(0x22ff66);
    g.ledLight.color.setHex(0x22ff66);
    this._buildSpatialGrid();
    this._buildNavGrid();
    return true;
  }

  resetNmoGates() {
    if (!this.nmoGates) return;
    let anyChanged = false;
    for (const g of Object.values(this.nmoGates)) {
      if (g.opened || g.openAnim > 0) anyChanged = true;
      g.opened = false;
      g.openAnim = 0;
      g.collider.disabled = false;
      g.lightBlocker.disabled = false;
      g.ledMat.color.setHex(0xff2418);
      g.ledLight.color.setHex(0xff2418);
      g.leafPivot.visible = true;
      g.leafPivot.rotation.set(0, 0, 0);
      g.leafPivot.position.set(g.openStyle === 'swing' ? -4.0 : 0, g.floorY || 0, g.z);
    }
    if (anyChanged) {
      this._buildSpatialGrid();
      this._buildNavGrid();
    }
  }

  _buildNmoSharedGenAndExtract(genLabel, extractLabel, isShelter = false) {
    // Sector 2 Power Generator / Reactor Console at (6.8, 50.5) — clear of all doors!
    const gx = 6.8, gz = 50.5;
    this._addBox(2.4, 1.65, 1.45, gx, 0.85, gz, isShelter ? this.mats.containerBlue : this.mats.containerOchre, true, true);
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2211 });
    this.genLed = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), ledMat);
    this.genLed.position.set(gx - 1.25, 1.42, gz);
    this.genLed.userData.dynamic = true;
    this.root.add(this.genLed);
    this.genLedLight = this._addVirtualLight(0xff2211, 5.0, 10, 1.8, gx - 1.4, 1.5, gz);

    this.interactables.push({
      id: 'nmo_gen',
      label: genLabel,
      pos: new THREE.Vector3(gx, 1.2, gz),
      radius: 3.6
    });

    // Sector 5 Extraction Plaza Beacon / Surface Lift at (0, -108)
    const ex = 0, ez = -108;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.0, 0.14, 20), this.mats.concrete);
    pad.position.set(ex, 0.08, ez);
    pad.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.85, 24), new THREE.MeshBasicMaterial({ color: 0x22cc66, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(ex, 0.16, ez);
    this.root.add(pad, ring);

    // Extraction Beacon Pole & Blinking Flare Light
    this._addBox(0.32, 7.6, 0.32, ex, 3.8, ez - 4.4, this.mats.metalDark, true, true);
    this.beaconBulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshBasicMaterial({ color: 0x33ff77 }));
    this.beaconBulb.position.set(ex, 7.8, ez - 4.4);
    this.beaconBulb.userData.dynamic = true;
    this.root.add(this.beaconBulb);
    this.beaconLight = this._addVirtualLight(0x33ff77, 8.0, 18, 1.8, ex, 7.2, ez - 4.4);

    // Emergency floodlights triggered when Sector 2 generator is restored
    for (const [fx, fz] of [[-4.5, 50], [4.5, 2], [-4.5, -48], [0, -96]]) {
      this.emergencyLights.push(this._addVirtualLight(isShelter ? 0xff4428 : 0xffcc77, 0, 18, 1.8, fx, 4.2, fz));
    }

    this.interactables.push({
      id: 'nmo_extract',
      label: extractLabel,
      pos: new THREE.Vector3(ex, 1.2, ez),
      radius: 4.5
    });

    this.sparkLight = this._addVirtualLight(0xffb454, 0, 13, 1.8, -4.5, 4.2, 88);
  }

  _buildNmoBroadwayMap() {
    // 1. Dark wet Broadway asphalt ground & standardized non-overlapping avenues (244m marathon!)
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 290), this.mats.dockAsphalt);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);
    this.shootables.push(ground);

    const addRoad = (w, d, x, z, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mats.road);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };
    addRoad(9.0, 242, 0, 0, 0.016); // Main 242m Broadway Avenue
    for (const cz of [96, 51, 2, -41, -95]) addRoad(78, 4.6, 0, cz, 0.024);

    const brick = { extMat: this.mats.stone, floorMat: this.mats.floor, flatRoof: true, stone: true };
    const plaster = { extMat: this.mats.plaster, floorMat: this.mats.floor, flatRoof: true, stone: false };
    const darkB = { extMat: this.mats.woodExt, floorMat: this.mats.floor, flatRoof: true, stone: false };

    // SECTOR 1 (Start z=+112 -> Chained Broadway Gate z=+74)
    this._buildHouse({ ...darkB,   id: 's1_w1', name: 'BACK-ALLEY PAWNSHOP',   x: -14.5, z: 105, w: 10.0, d: 9.0, h: 4.0, doorSide: 'E', lightType: 'warm', graffiti: ['CUTTERS', 'INSIDE'] });
    this._buildHouse({ ...plaster, id: 's1_e1', name: 'BROADWAY DINER',        x:  14.5, z: 105, w: 10.0, d: 9.0, h: 4.0, doorSide: 'W', lightType: 'none', graffiti: ['NO HELP', 'COMING'] });
    this._buildHouse({ ...brick,   id: 's1_w2', name: 'SUBWAY TICKET OFFICE',  x: -14.5, z:  86, w: 10.0, d: 9.0, h: 4.1, doorSide: 'E', lightType: 'none', graffiti: ['GATE', 'CHAINED'] });
    this._buildHouse({ ...plaster, id: 's1_e2', name: 'CORNER LAUNDROMAT',     x:  14.5, z:  86, w: 10.0, d: 9.0, h: 4.0, doorSide: 'W', lightType: 'none' });

    // SECTOR 2 (z=+74 -> Steel Roll-Up Shutter z=+26)
    this._buildHouse({ ...brick,   id: 's2_w1', name: 'BROADWAY CINEMA',       x: -15.0, z:  62, w: 11.0, d: 9.0, h: 4.6, doorSide: 'E', lightType: 'red', graffiti: ['3 GAS CANS', 'FOR GEN'] });
    this._buildHouse({ ...plaster, id: 's2_e1', name: '24H BROADWAY PHARMACY', x:  15.0, z:  62, w: 10.4, d: 9.0, h: 4.0, doorSide: 'W', lightType: 'clinic' });
    this._buildHouse({ ...darkB,   id: 's2_w2', name: 'NEON ARCADE LOUNGE',    x: -15.0, z:  40, w: 10.6, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...brick,   id: 's2_e2', name: 'POWER UTILITY ROOM',    x:  15.0, z:  40, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'none', graffiti: ['NO POWER', 'SHUTTER'] });

    // SECTOR 3 (z=+26 -> Quarantine Checkpoint Gate z=-22)
    this._buildHouse({ ...brick,   id: 's3_w1', name: 'FIRE RESCUE GARAGE',    x: -15.0, z:  14, w: 11.2, d: 9.0, h: 4.4, doorSide: 'E', lightType: 'clinic', graffiti: ['HYDRAULIC', 'JAWS'] });
    this._buildHouse({ ...plaster, id: 's3_e1', name: 'BROADWAY MOTEL ANNEX',  x:  15.0, z:  14, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...darkB,   id: 's3_w2', name: 'BOOKSTORE RUINS',       x: -15.0, z:  -9, w: 10.6, d: 9.0, h: 4.0, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...brick,   id: 's3_e2', name: 'LIQUOR & PAWN',         x:  15.0, z:  -9, w: 10.6, d: 9.0, h: 4.1, doorSide: 'W', lightType: 'warm' });

    // SECTOR 4 (Deep Blackout Mid-Town z=-22 -> Collapsed Alley Barricade z=-74, 6 buildings!)
    this._buildHouse({ ...brick,   id: 's4_w1', name: 'OLD BANK VAULT',        x: -15.0, z: -33, w: 11.0, d: 9.0, h: 4.5, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...plaster, id: 's4_e1', name: 'NORTH SUBWAY ENTRANCE', x:  15.0, z: -33, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'red' });
    this._buildHouse({ ...brick,   id: 's4_w2', name: 'SWAT STAGING GARAGE',   x: -15.0, z: -49, w: 11.2, d: 9.0, h: 4.4, doorSide: 'E', lightType: 'clinic', graffiti: ['C4 CORE #1', 'ARMORY'] });
    this._buildHouse({ ...darkB,   id: 's4_e2', name: 'ABANDONED RECORD SHOP', x:  15.0, z: -49, w: 10.6, d: 9.0, h: 4.0, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...plaster, id: 's4_w3', name: 'BURNT TENEMENT HALL',   x: -15.0, z: -64, w: 10.8, d: 9.0, h: 4.3, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...brick,   id: 's4_e3', name: 'DEMOLITION STORAGE',    x:  15.0, z: -64, w: 10.8, d: 9.0, h: 4.3, doorSide: 'W', lightType: 'warm', graffiti: ['C4 CORE #2', 'BREACH'] });

    // SECTOR 5 (Extraction Plaza z=-74 -> -122)
    this._buildHouse({ ...brick,   id: 's5_w1', name: 'EVAC COMMAND POST',     x: -16.0, z: -86, w: 10.8, d: 9.4, h: 4.2, doorSide: 'E', lightType: 'clinic', graffiti: ['HOLD', 'EVAC ZONE'] });
    this._buildHouse({ ...plaster, id: 's5_e1', name: 'FIELD TRIAGE SHELTER',  x:  16.0, z: -86, w: 10.8, d: 9.4, h: 4.2, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...darkB,   id: 's5_w2', name: 'HELIPAD GUARDHOUSE',    x: -16.0, z: -104, w: 10.6, d: 9.2, h: 4.2, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...brick,   id: 's5_e2', name: 'NORTH MUNITIONS SHED',  x:  16.0, z: -104, w: 10.6, d: 9.2, h: 4.2, doorSide: 'W', lightType: 'none' });

    // 4 Physical Sector Chokepoint Dividers & Lockable NMRiH Gates!
    this._addNmoSectorDivider( 74, 'nmo_gate_1', 'CHAINED BROADWAY GATE', 'swing', 'chain', true);
    this._addNmoSectorDivider( 26, 'nmo_gate_2', 'STEEL ROLL-UP SHUTTER', 'slide_up', 'shutter', false);
    this._addNmoSectorDivider(-22, 'nmo_gate_3', 'QUARANTINE CHECKPOINT GATE', 'swing', 'chain', true);
    this._addNmoSectorDivider(-74, 'nmo_gate_4', 'COLLAPSED ALLEY BARRICADE', 'breach', 'barricade', true);

    this._buildNmoSharedGenAndExtract('FUEL & START STREET GENERATOR', 'FIRE EVACUATION FLARE (60s)', false);

    // Broadway Quarantine Cars, Ambulances, Police Barricades & Sandbags (strictly clear of all 22 doorways!)
    this._addWreckedVehicle(-3.0,  96.0, true, 'police');
    this._addWreckedVehicle( 3.2,  80.5, true, 'ambulance');
    this._addWreckedVehicle(-3.2,  51.0, true, 'van');
    this._addWreckedVehicle( 3.0,  33.0, true, 'police');
    this._addWreckedVehicle(-3.0,   2.5, true, 'ambulance');
    this._addWreckedVehicle( 3.0, -16.0, true, 'van');
    this._addWreckedVehicle(-3.0, -41.0, true, 'police');
    this._addWreckedVehicle( 3.0, -56.5, true, 'ambulance');
    this._addWreckedVehicle(-9.5, -115.0, false, 'police');
    this._addWreckedVehicle( 9.5, -115.0, false, 'ambulance');

    this._addSandbagWall(-4.2, -95.0, 4, false);
    this._addSandbagWall( 4.2, -95.0, 4, false);
    this._addJerseyBarrier(2.4, 109.5, 2.4, false);
    this._addJerseyBarrier(-2.4, 68.5, 2.4, false);
    this._addJerseyBarrier(2.4, 20.5, 2.4, false);
    this._addJerseyBarrier(-2.4, -27.5, 2.4, false);

    // Expand laterally into a 152m x 244m multi-wing city district (branching side-streets + 10 extra buildings!)
    this._buildNmoSideWings('broadway');
  }

  _buildNmoShelterMap() {
    // 1. Cold concrete underground bunker deck & standardized non-overlapping corridors (244m marathon!)
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 290), this.mats.hospGround);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);
    this.shootables.push(ground);

    const addCorridor = (w, d, x, z, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mats.hospFloor);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };
    addCorridor(9.0, 242, 0, 0, 0.016);
    for (const cz of [96, 51, 2, -41, -95]) addCorridor(78, 4.6, 0, cz, 0.024);

    // Overhead Heavy Bunker Tunnel Ribs anchored solidly onto West & East bunker walls!
    for (let rz = -114; rz <= 114; rz += 12) {
      this._addBox(21.0, 0.55, 0.75, 0, 5.15, rz, this.mats.concrete, false, true, false);
    }

    const bkC = { extMat: this.mats.concrete, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };
    const bkB = { extMat: this.mats.containerBlue, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };
    const bkO = { extMat: this.mats.containerOlive, floorMat: this.mats.concrete, flatRoof: true, stone: true };
    const bkR = { extMat: this.mats.containerRed, floorMat: this.mats.concrete, flatRoof: true, stone: true };

    // SECTOR 1 (Intake z=+112 -> Bulkhead Airlock A z=+74)
    this._buildHouse({ ...bkC, id: 's1_w1', name: 'INTAKE DORMITORY',       x: -14.5, z: 105, w: 10.0, d: 9.0, h: 4.0, doorSide: 'E', lightType: 'red', graffiti: ['KEYCARD', 'DORM'] });
    this._buildHouse({ ...bkB, id: 's1_e1', name: 'CRYO QUARANTINE WARD',   x:  14.5, z: 105, w: 10.0, d: 9.0, h: 4.0, doorSide: 'W', lightType: 'none', graffiti: ['BREACH', 'LEVEL 4'] });
    this._buildHouse({ ...bkO, id: 's1_w2', name: 'AIRLOCK GUARD STATION',  x: -14.5, z:  86, w: 10.0, d: 9.0, h: 4.0, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...bkC, id: 's1_e2', name: 'DECONTAMINATION LOCKER', x:  14.5, z:  86, w: 10.0, d: 9.0, h: 4.0, doorSide: 'W', lightType: 'none' });

    // SECTOR 2 (z=+74 -> Reactor Blast Door B z=+26)
    this._buildHouse({ ...bkC, id: 's2_w1', name: 'MEDICAL TRIAGE LAB',     x: -15.0, z:  62, w: 11.0, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'clinic', graffiti: ['3 FUSES', 'NEEDED'] });
    this._buildHouse({ ...bkO, id: 's2_e1', name: 'HYDROPONICS BAY',        x:  15.0, z:  62, w: 10.4, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...bkB, id: 's2_w2', name: 'CONTROL SUB-STATION',    x: -15.0, z:  40, w: 10.6, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...bkR, id: 's2_e2', name: 'REACTOR GALLERY',        x:  15.0, z:  40, w: 10.6, d: 9.0, h: 4.4, doorSide: 'W', lightType: 'red', graffiti: ['REACTOR', 'OFFLINE'] });

    // SECTOR 3 (z=+26 -> Blast Bulkhead C z=-22)
    this._buildHouse({ ...bkO, id: 's3_w1', name: 'SECURITY COMMAND DESK',  x: -15.0, z:  14, w: 11.2, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'warm', graffiti: ['OVERRIDE', 'MODULE'] });
    this._buildHouse({ ...bkB, id: 's3_e1', name: 'SHELTER ARMORY VAULT',   x:  15.0, z:  14, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...bkC, id: 's3_w2', name: 'FLOODED PUMPING ROOM',   x: -15.0, z:  -9, w: 10.6, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...bkR, id: 's3_e2', name: 'BIO-WASTE STORAGE',      x:  15.0, z:  -9, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'red' });

    // SECTOR 4 (Deep Sub-Level z=-22 -> Welded Escape Grate z=-74, 6 buildings!)
    this._buildHouse({ ...bkC, id: 's4_w1', name: 'SUB-LEVEL CRYO CELLS',   x: -15.0, z: -33, w: 11.0, d: 9.0, h: 4.3, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...bkB, id: 's4_e1', name: 'SERVER COOLING BAY',     x:  15.0, z: -33, w: 10.6, d: 9.0, h: 4.3, doorSide: 'W', lightType: 'clinic' });
    this._buildHouse({ ...bkO, id: 's4_w2', name: 'MAINTENANCE TUNNEL BAY', x: -15.0, z: -49, w: 11.2, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'warm', graffiti: ['WELDER #1', 'INSIDE'] });
    this._buildHouse({ ...bkR, id: 's4_e2', name: 'CONTAINMENT LAB 07',     x:  15.0, z: -49, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'red' });
    this._buildHouse({ ...bkC, id: 's4_w3', name: 'VENTILATION SHAFT ROOM', x: -15.0, z: -64, w: 10.8, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...bkO, id: 's4_e3', name: 'ACETYLENE GAS LOCKER',   x:  15.0, z: -64, w: 10.8, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'warm', graffiti: ['WELDER #2', 'CUT GRATE'] });

    // SECTOR 5 (Surface Extraction Lift z=-74 -> -122)
    this._buildHouse({ ...bkB, id: 's5_w1', name: 'LIFT CONTROL ROOM',      x: -16.0, z: -86, w: 10.8, d: 9.4, h: 4.4, doorSide: 'E', lightType: 'clinic', graffiti: ['SURFACE', 'ESCAPE'] });
    this._buildHouse({ ...bkC, id: 's5_e1', name: 'EMERGENCY MED BAY',      x:  16.0, z: -86, w: 10.8, d: 9.4, h: 4.4, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...bkR, id: 's5_w2', name: 'AUXILIARY LIFT SHAFT',   x: -16.0, z: -104, w: 10.6, d: 9.2, h: 4.4, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...bkO, id: 's5_e2', name: 'SURFACE GEAR LOCKER',    x:  16.0, z: -104, w: 10.6, d: 9.2, h: 4.4, doorSide: 'W', lightType: 'none' });

    // 4 Physical Heavy Blast Doors & Welded Escape Grate!
    this._addNmoSectorDivider( 74, 'nmo_gate_1', 'BULKHEAD AIRLOCK A', 'slide_side', 'airlock', true);
    this._addNmoSectorDivider( 26, 'nmo_gate_2', 'REACTOR BLAST DOOR B', 'slide_side', 'airlock', false);
    this._addNmoSectorDivider(-22, 'nmo_gate_3', 'BLAST BULKHEAD C', 'slide_side', 'airlock', true);
    this._addNmoSectorDivider(-74, 'nmo_gate_4', 'WELDED ESCAPE GRATE', 'breach', 'grate', true);

    this._buildNmoSharedGenAndExtract('RESTORE REACTOR POWER', 'ACTIVATE SURFACE EXTRACTION LIFT (65s)', true);

    // Bunker Crates, Gurneys, Silos, Sandbags & Barriers (strictly clear of all 22 doorways!)
    this._addHospitalGurney(-3.0,  96.0, 0.25);
    this._addHospitalGurney( 3.2,  80.5, -0.35);
    this._addHospitalGurney(-3.0, -41.0, 0.2);
    this._addShippingContainer(-28.0,  51.0, true, 'containerBlue', false);
    this._addShippingContainer( 28.0,   2.0, true, 'containerOlive', false);
    this._addShippingContainer(-28.0, -49.0, true, 'containerRed', false);
    this._addFuelSilo(-32, -104, 2.8, 6.5);
    this._addFuelSilo( 32, -104, 2.8, 6.5);
    this._addSandbagWall(-4.2, -95.0, 4, false);
    this._addSandbagWall( 4.2, -95.0, 4, false);
    this._addJerseyBarrier(2.4, 109.5, 2.4, false);
    this._addJerseyBarrier(-2.4, 68.5, 2.4, false);
    this._addJerseyBarrier(2.4, 20.5, 2.4, false);
    this._addJerseyBarrier(-2.4, -27.5, 2.4, false);

    this._buildNmoSideWings('shelter');
  }

  // Shared architectural builder for sunken multi-level NMO corridors (Canals, Subway, Asylum):
  // Cuts clean rectangular stairwell openings out of the y=0 upper deck + seals every stair side with
  // solid concrete retaining cheek walls so NO floor plane ever floats over stairs or clips the camera!
  _buildSunkenCorridorWithStairs({
    pitHalfW = 5.0,
    stairInnerX = 2.8,
    stairOuterX = 7.8,
    floorY = -2.0,
    rampZs = [96, 51, 2, -49, -86],
    deckMat,
    floorMat,
    plazaMat,
    hasWater = false,
    waterY = -2.24,
    wallTopY = 0.18,
    labelPit = 'SUNKEN CORRIDOR',
    labelSouth = 'SOUTH ACCESS RAMP',
    labelNorth = 'NORTH EXIT RAMP',
    labelWest = 'WEST STAIRS',
    labelEast = 'EAST STAIRS'
  }) {
    const addDeck = (w, d, x, z, y, mat) => {
      if (w <= 0.05 || d <= 0.05) return;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
      this.shootables.push(m);
    };

    const sortedRamps = rampZs.slice().sort((a, b) => a - b);
    const rampHalfD = 3.6;
    const northPlazaZ = -102;
    const northRampEnd = -96;
    const southRampStart = 100;
    const southPlazaZ = 106;

    // 1. Main Outer Upper Decks at y = 0 (strictly outside stairOuterX out to +/-52 — ZERO overlap with stairwells!)
    const outerW = 52 - stairOuterX;
    const outerCx = (52 + stairOuterX) * 0.5;
    addDeck(outerW, 260, -outerCx, 0, 0, deckMat);
    addDeck(outerW, 260,  outerCx, 0, 0, deckMat);

    // 2. Inner Upper Deck Strips [+/-pitHalfW .. +/-stairOuterX] ONLY in Z segments between stairwells!
    const stripW = stairOuterX - pitHalfW;
    const stripCx = (pitHalfW + stairOuterX) * 0.5;
    let deckCurZ = -130;
    for (const rz of sortedRamps) {
      const segEnd = rz - rampHalfD;
      if (segEnd > deckCurZ) {
        const len = segEnd - deckCurZ;
        const mid = (deckCurZ + segEnd) * 0.5;
        addDeck(stripW, len, -stripCx, mid, 0, deckMat);
        addDeck(stripW, len,  stripCx, mid, 0, deckMat);
      }
      deckCurZ = rz + rampHalfD;
    }
    if (130 > deckCurZ) {
      const len = 130 - deckCurZ;
      const mid = (deckCurZ + 130) * 0.5;
      addDeck(stripW, len, -stripCx, mid, 0, deckMat);
      addDeck(stripW, len,  stripCx, mid, 0, deckMat);
    }

    // 3. Flush South Spawn & North Extraction Plazas at y = 0 (exact contact at z=+106 and z=-102!)
    const pitW = pitHalfW * 2;
    addDeck(pitW + 0.04, 130 - southPlazaZ, 0, (southPlazaZ + 130) * 0.5, 0, plazaMat);
    addDeck(pitW + 0.04, northPlazaZ - (-130), 0, (-130 + northPlazaZ) * 0.5, 0, plazaMat);

    // 4. Sunken Corridor Floor at y = floorY (+ optional flooded water surface inside flat canal bed!)
    addDeck(pitW + 0.2, southPlazaZ - northPlazaZ, 0, (northPlazaZ + southPlazaZ) * 0.5, floorY, floorMat);
    if (hasWater) {
      const water = new THREE.Mesh(new THREE.PlaneGeometry(pitW - 0.1, southRampStart - northRampEnd), this.mats.canalWater);
      water.rotation.x = -Math.PI / 2;
      water.position.set(0, waterY, (northRampEnd + southRampStart) * 0.5);
      this.root.add(water);
    }

    // 5. Flat Sunken Elevation Zone + Full-Width Flush Solid 3D South & North End Ramps!
    this._addElevationZone(-pitHalfW, pitHalfW, northRampEnd, southRampStart, floorY, floorY, 'flat', labelPit);
    this._addWalkRamp(-pitHalfW, pitHalfW, southRampStart, southPlazaZ, floorY, 0, 'z', labelSouth);
    this._addWalkRamp(-pitHalfW, pitHalfW, northPlazaZ, northRampEnd, 0, floorY, 'z', labelNorth);

    // 6. Solid Concrete Retaining Embankment Walls + Recessed Stairwell Cheek Walls + 10 Solid Side Stairs!
    const wallBot = floorY - 0.14;
    const wallH = wallTopY - wallBot;
    const wallCy = wallBot + wallH * 0.5;
    const cheekTop = 0.02;
    const cheekH = cheekTop - wallBot;
    const cheekCy = wallBot + cheekH * 0.5;
    const wallX = pitHalfW + 0.22;

    let curZ = northPlazaZ;
    for (const rz of sortedRamps) {
      const segEnd = rz - rampHalfD;
      if (segEnd > curZ) {
        const len = segEnd - curZ;
        const mid = (curZ + segEnd) * 0.5;
        this._addBox(0.48, wallH, len, -wallX, wallCy, mid, this.mats.concrete, true, true);
        this._addBox(0.48, wallH, len,  wallX, wallCy, mid, this.mats.concrete, true, true);
      }
      // Solid monolithic 3D concrete side stairs (clear open sky/ceiling overhead — ZERO floating floor!)
      this._addWalkRamp(-stairOuterX, -stairInnerX, rz - rampHalfD, rz + rampHalfD, 0, floorY, 'x', labelWest);
      this._addWalkRamp( stairInnerX,  stairOuterX, rz - rampHalfD, rz + rampHalfD, floorY, 0, 'x', labelEast);

      // 4 Solid Concrete Cheek Walls sealing the left & right vertical cutaway faces of each recessed stairwell!
      for (const side of [-1, 1]) {
        this._addBox(stripW + 0.2, cheekH, 0.36, side * stripCx, cheekCy, rz - rampHalfD - 0.18, this.mats.concrete, true, true);
        this._addBox(stripW + 0.2, cheekH, 0.36, side * stripCx, cheekCy, rz + rampHalfD + 0.18, this.mats.concrete, true, true);
      }
      curZ = rz + rampHalfD;
    }
    if (southPlazaZ > curZ) {
      const len = southPlazaZ - curZ;
      const mid = (curZ + southPlazaZ) * 0.5;
      this._addBox(0.48, wallH, len, -wallX, wallCy, mid, this.mats.concrete, true, true);
      this._addBox(0.48, wallH, len,  wallX, wallCy, mid, this.mats.concrete, true, true);
    }
  }

  _buildNmoCanalsMap() {
    // MASSIVE FLOODED DRAINAGE CANALS (244m, 5 sectors, 4 locked floodgates, 32 buildings!)
    const rampZs = [96, 51, 2, -49, -86];
    this._buildSunkenCorridorWithStairs({
      pitHalfW: 5.6,
      stairInnerX: 3.2,
      stairOuterX: 8.2,
      floorY: -2.4,
      rampZs,
      deckMat: this.mats.dockAsphalt,
      floorMat: this.mats.subVault,
      plazaMat: this.mats.concrete,
      hasWater: true,
      waterY: -2.24,
      wallTopY: 0.22,
      labelPit: 'FLOODED DRAINAGE CANAL — DEPTH -2.4m',
      labelSouth: 'CANAL ACCESS RAMP',
      labelNorth: 'EVAC DOCK RAMP',
      labelWest: 'WEST CANAL STAIRS',
      labelEast: 'EAST CANAL STAIRS'
    });

    // Grounded Overhead Steel Drainage Pipe Bridges anchored cleanly onto the embankment walls (clear of stairwells!)
    for (const rz of rampZs) {
      const bz = rz - 4.5;
      this._addBox(12.4, 0.42, 0.55, 0, 4.35, bz, this.mats.rust, false, true, false);
      this._addBox(0.45, 4.45, 0.45, -5.95, 2.22, bz, this.mats.rust, true, true, false);
      this._addBox(0.45, 4.45, 0.45,  5.95, 2.22, bz, this.mats.rust, true, true, false);
    }

    const cConc = { extMat: this.mats.concrete, floorMat: this.mats.concrete, flatRoof: true, stone: true };
    const cRed  = { extMat: this.mats.containerRed, floorMat: this.mats.concrete, flatRoof: true, stone: true };
    const cBlue = { extMat: this.mats.containerBlue, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };
    const cWood = { extMat: this.mats.woodExt, floorMat: this.mats.floor, flatRoof: true, stone: false };

    // 22 Canal-Side Enterable Structures across all 5 Sectors!
    this._buildHouse({ ...cConc, id: 's1_w1', name: 'SOUTH SLUICE CONTROL',    x: -16.0, z: 105, w: 10.2, d: 9.0, h: 4.1, doorSide: 'E', lightType: 'warm', graffiti: ['WRENCH', 'SLUICE'] });
    this._buildHouse({ ...cBlue, id: 's1_e1', name: 'CANAL LOCKKEEPER HUT',    x:  16.0, z: 105, w: 10.2, d: 9.0, h: 4.0, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...cWood, id: 's1_w2', name: 'FLOODGATE BOATHOUSE',     x: -16.0, z:  86, w: 10.2, d: 9.0, h: 4.0, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...cConc, id: 's1_e2', name: 'DRAINAGE GEAR SHED',      x:  16.0, z:  86, w: 10.2, d: 9.0, h: 4.0, doorSide: 'W', lightType: 'none' });

    this._buildHouse({ ...cRed,  id: 's2_w1', name: 'WEST PUMP STATION A',     x: -16.2, z:  62, w: 10.8, d: 9.0, h: 4.4, doorSide: 'E', lightType: 'red', graffiti: ['3 BATTERIES', 'PUMP'] });
    this._buildHouse({ ...cConc, id: 's2_e1', name: 'SEWER FILTRATION HALL',   x:  16.2, z:  62, w: 10.6, d: 9.0, h: 4.3, doorSide: 'W', lightType: 'clinic' });
    this._buildHouse({ ...cBlue, id: 's2_w2', name: 'TURBINE VALVE HOUSE',     x: -16.2, z:  40, w: 10.6, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...cConc, id: 's2_e2', name: 'CANAL SUBSTATION ROOM',   x:  16.2, z:  40, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'none' });

    this._buildHouse({ ...cConc, id: 's3_w1', name: 'HARBOR MAINTENANCE BAY',  x: -16.2, z:  14, w: 11.0, d: 9.0, h: 4.4, doorSide: 'E', lightType: 'clinic', graffiti: ['BREAKERS', 'LOCK 3'] });
    this._buildHouse({ ...cWood, id: 's3_e1', name: 'CANAL WAREHOUSE 04',      x:  16.2, z:  14, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...cBlue, id: 's3_w2', name: 'BARGE REPAIR DOCKHOUSE',  x: -16.2, z:  -9, w: 10.6, d: 9.0, h: 4.1, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...cRed,  id: 's3_e2', name: 'STORM DRAIN WATCHPOST',   x:  16.2, z:  -9, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'warm' });

    this._buildHouse({ ...cConc, id: 's4_w1', name: 'LOWER OVERFLOW VAULT',    x: -16.2, z: -33, w: 10.8, d: 9.0, h: 4.4, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...cBlue, id: 's4_e1', name: 'LOCKMASTER QUARTERS',     x:  16.2, z: -33, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'red' });
    this._buildHouse({ ...cRed,  id: 's4_w2', name: 'DEMOLITION BARGES SHED',  x: -16.2, z: -49, w: 11.0, d: 9.0, h: 4.4, doorSide: 'E', lightType: 'clinic', graffiti: ['C4 DAM #1', 'BLAST'] });
    this._buildHouse({ ...cConc, id: 's4_e2', name: 'FLOODED PIPE GALLERY',    x:  16.2, z: -49, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...cWood, id: 's4_w3', name: 'CANAL PUMP ANNEX B',      x: -16.2, z: -64, w: 10.6, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...cConc, id: 's4_e3', name: 'SPILLWAY EXPLOSIVES HUT', x:  16.2, z: -64, w: 10.6, d: 9.0, h: 4.3, doorSide: 'W', lightType: 'warm', graffiti: ['C4 DAM #2', 'DAM'] });

    this._buildHouse({ ...cBlue, id: 's5_w1', name: 'EVAC DOCK HARBORMASTER',  x: -16.5, z: -86, w: 10.8, d: 9.4, h: 4.3, doorSide: 'E', lightType: 'clinic' });
    this._buildHouse({ ...cConc, id: 's5_e1', name: 'COAST GUARD TRIAGE',      x:  16.5, z: -86, w: 10.8, d: 9.4, h: 4.3, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...cRed,  id: 's5_w2', name: 'NORTH CANAL LIGHTHOUSE',  x: -16.5, z: -104, w: 10.6, d: 9.2, h: 4.4, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...cConc, id: 's5_e2', name: 'EVAC BOAT MUNITIONS',     x:  16.5, z: -104, w: 10.6, d: 9.2, h: 4.2, doorSide: 'W', lightType: 'none' });

    // 4 Physical Canal Floodgates & Collapsed Dam Barriers!
    this._addNmoSectorDivider( 74, 'nmo_gate_1', 'CANAL FLOODGATE #1', 'slide_up', 'shutter', true, -2.5);
    this._addNmoSectorDivider( 26, 'nmo_gate_2', 'MAIN SLUICE BARRIER #2', 'slide_up', 'airlock', false, -2.5);
    this._addNmoSectorDivider(-22, 'nmo_gate_3', 'CANAL LOCK GATE #3', 'swing', 'chain', true, -2.5);
    this._addNmoSectorDivider(-74, 'nmo_gate_4', 'COLLAPSED CANAL DAM', 'breach', 'barricade', true, -2.5);

    this._buildNmoSharedGenAndExtract('POWER DRAINAGE PUMP CONSOLE', 'SIGNAL EVACUATION BOAT (65s)', false);

    // Canal Containers, Silos & Sandbags (strictly clear of all 22 doorways & canal ramps!)
    this._addShippingContainer(-30.0,  62.0, true, 'containerBlue', false);
    this._addShippingContainer( 30.0,  14.0, true, 'containerRed', false);
    this._addShippingContainer(-30.0, -49.0, true, 'containerOlive', false);
    this._addFuelSilo(-32, -104, 2.8, 6.5);
    this._addFuelSilo( 32, -104, 2.8, 6.5);
    this._addSandbagWall(-4.2, -106.5, 4, false);
    this._addSandbagWall( 4.2, -106.5, 4, false);

    this._buildNmoSideWings('canals');
  }

  _buildNmoSubwayMap() {
    // MASSIVE UNDERGROUND SUBWAY & SEWER COMPLEX (244m enclosed subterranean marathon, 5 sectors, 4 gates, 32 rooms!)
    const rampZs = [96, 51, 2, -49, -86];
    this._buildSunkenCorridorWithStairs({
      pitHalfW: 5.0,
      stairInnerX: 2.8,
      stairOuterX: 7.6,
      floorY: -1.6,
      rampZs,
      deckMat: this.mats.hospFloor,
      floorMat: this.mats.subVault,
      plazaMat: this.mats.concrete,
      hasWater: false,
      wallTopY: 0.16,
      labelPit: 'UNDERGROUND SUBWAY TRACK PIT — LEVEL B2',
      labelSouth: 'SUBWAY TRACK RAMP',
      labelNorth: 'SURFACE EXIT RAMP',
      labelWest: 'WEST PLATFORM STAIRS',
      labelEast: 'EAST PLATFORM STAIRS'
    });

    // Twin Steel Subway Rails inside the flat track pit (z in [-96..+100])
    for (const rx of [-2.8, -1.4, 1.4, 2.8]) {
      this._addBox(0.11, 0.12, 196, rx, -1.54, 2, this.mats.rust, false, false, false);
    }

    // Solid Enclosed Vaulted Underground Subway Ceiling spanning full 156m width (y = 5.45m) + Heavy Structural Ribs!
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(156, 250), this.mats.subVault);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, 5.45, 0);
    this.root.add(ceil);
    for (let rz = -114; rz <= 114; rz += 10) {
      this._addBox(24.0, 0.65, 0.8, 0, 5.15, rz, this.mats.concrete, false, true, false);
      if (Math.abs(rz) % 20 === 10) {
        this._addVirtualLight(0xff3322, 2.4, 14, 1.8, 0, 4.6, rz);
      }
    }

    const sC = { extMat: this.mats.subVault, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };
    const sB = { extMat: this.mats.containerBlue, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };
    const sR = { extMat: this.mats.containerRed, floorMat: this.mats.concrete, flatRoof: true, stone: true };
    const sO = { extMat: this.mats.concrete, floorMat: this.mats.concrete, flatRoof: true, stone: true };

    // 22 Subterranean Subway Station Rooms & Maintenance Vaults!
    this._buildHouse({ ...sC, id: 's1_w1', name: 'SOUTH TICKET CONCOURSE',   x: -15.5, z: 105, w: 10.2, d: 9.0, h: 4.1, doorSide: 'E', lightType: 'red', graffiti: ['KEYCARD', 'BOOTH'] });
    this._buildHouse({ ...sB, id: 's1_e1', name: 'TRANSIT POLICE KIOSK',     x:  15.5, z: 105, w: 10.2, d: 9.0, h: 4.0, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...sO, id: 's1_w2', name: 'TURNSTILE TOKEN OFFICE',   x: -15.5, z:  86, w: 10.2, d: 9.0, h: 4.0, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...sC, id: 's1_e2', name: 'COMMUTER LOCKER HALL',     x:  15.5, z:  86, w: 10.2, d: 9.0, h: 4.0, doorSide: 'W', lightType: 'none' });

    this._buildHouse({ ...sR, id: 's2_w1', name: 'THIRD-RAIL BATTERY ROOM',  x: -15.8, z:  62, w: 10.8, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'clinic', graffiti: ['3 CELLS', 'POWER'] });
    this._buildHouse({ ...sC, id: 's2_e1', name: 'SIGNAL RELAY GALLERY',     x:  15.8, z:  62, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...sB, id: 's2_w2', name: 'TRANSFORMER VAULT B2',     x: -15.8, z:  40, w: 10.6, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...sO, id: 's2_e2', name: 'SUBWAY POWER SUBSTATION',  x:  15.8, z:  40, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'red' });

    this._buildHouse({ ...sO, id: 's3_w1', name: 'TRACK MAINTENANCE DEPOT',  x: -15.8, z:  14, w: 11.0, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'warm', graffiti: ['CUTTER', 'BULKHEAD'] });
    this._buildHouse({ ...sB, id: 's3_e1', name: 'DERAILED CAR STORAGE',     x:  15.8, z:  14, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...sC, id: 's3_w2', name: 'UNDERGROUND SEWER SUMP',   x: -15.8, z:  -9, w: 10.6, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...sR, id: 's3_e2', name: 'METRO SECURITY ARMORY',    x:  15.8, z:  -9, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'red' });

    this._buildHouse({ ...sC, id: 's4_w1', name: 'DEEP CATACOMB ANNEX',      x: -15.8, z: -33, w: 10.8, d: 9.0, h: 4.3, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...sB, id: 's4_e1', name: 'EMERGENCY VENT CHAMBER',   x:  15.8, z: -33, w: 10.6, d: 9.0, h: 4.3, doorSide: 'W', lightType: 'clinic' });
    this._buildHouse({ ...sO, id: 's4_w2', name: 'WELDING SHOP TUNNEL',      x: -15.8, z: -49, w: 11.0, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'warm', graffiti: ['TANK #1', 'TORCH'] });
    this._buildHouse({ ...sR, id: 's4_e2', name: 'QUARANTINE BIO-LOCKER',    x:  15.8, z: -49, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'red' });
    this._buildHouse({ ...sC, id: 's4_w3', name: 'ABANDONED LINE C VAULT',   x: -15.8, z: -64, w: 10.6, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...sO, id: 's4_e3', name: 'PRESSURIZED GAS VAULT',    x:  15.8, z: -64, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'warm', graffiti: ['TANK #2', 'HATCH'] });

    this._buildHouse({ ...sB, id: 's5_w1', name: 'SURFACE SHAFT CONTROL',    x: -16.2, z: -86, w: 10.8, d: 9.4, h: 4.4, doorSide: 'E', lightType: 'clinic' });
    this._buildHouse({ ...sC, id: 's5_e1', name: 'EVACUATION MEDICAL BAY',   x:  16.2, z: -86, w: 10.8, d: 9.4, h: 4.4, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...sR, id: 's5_w2', name: 'ESCALATOR MACHINE ROOM',   x: -16.2, z: -104, w: 10.6, d: 9.2, h: 4.4, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...sO, id: 's5_e2', name: 'SURFACE EXIT MUNITIONS',   x:  16.2, z: -104, w: 10.6, d: 9.2, h: 4.4, doorSide: 'W', lightType: 'none' });

    // 4 Physical Subway Security & Blast Barriers!
    this._addNmoSectorDivider( 74, 'nmo_gate_1', 'TURNSTILE SECURITY GATE', 'slide_side', 'airlock', true, -1.7);
    this._addNmoSectorDivider( 26, 'nmo_gate_2', 'SUBWAY BLAST SHUTTER B', 'slide_up', 'shutter', false, -1.7);
    this._addNmoSectorDivider(-22, 'nmo_gate_3', 'TUNNEL BULKHEAD DOOR C', 'slide_side', 'airlock', true, -1.7);
    this._addNmoSectorDivider(-74, 'nmo_gate_4', 'WELDED SURFACE HATCH', 'breach', 'grate', true, -1.7);

    this._buildNmoSharedGenAndExtract('RESTORE THIRD-RAIL SUBSTATION', 'ACTIVATE SURFACE ESCAPE SHAFT (70s)', true);

    // Subway Cover & Atmospheric Props (strictly clear of all doorways & ramps!)
    this._addSandbagWall(-4.2, -106.5, 4, false);
    this._addSandbagWall( 4.2, -106.5, 4, false);
    this._addShippingContainer(-30.0,  62.0, true, 'containerBlue', false);
    this._addShippingContainer( 30.0,  14.0, true, 'containerRed', false);
    this._addShippingContainer(-30.0, -49.0, true, 'containerOlive', false);

    this._buildNmoSideWings('subway');
  }

  // =========================================================================
  // v3.5.0 MULTI-WING NMRiH LATERAL EXPANSION (152m x 244m — NOT JUST STRAIGHT!)
  // Adds branching East/West side avenues, cross-alleys, 10 extra buildings (32 total!),
  // jumpable props & sealed outer perimeter walls at x=+/-76, z=+/-122!
  // =========================================================================
  _buildNmoSideWings(kind = 'broadway') {
    const isSubway = kind === 'subway';
    const isCanals = kind === 'canals';
    const isAsylum = kind === 'asylum';
    const isShelter = kind === 'shelter';
    const isHospital = kind === 'hospital';
    const isPrison = kind === 'prison';
    const isDocks = kind === 'docks';

    // 1. Flush non-overlapping outer side-wing ground decks out to +/-78 (ZERO overlap / ZERO z-fighting!)
    const deckMat = (isAsylum || isHospital) ? this.mats.hospGround : (isShelter || isSubway) ? this.mats.hospFloor : isPrison ? this.mats.concrete : this.mats.dockAsphalt;
    const roadMat = (isShelter || isSubway || isHospital) ? this.mats.hospFloor : isPrison ? this.mats.dockAsphalt : this.mats.road;
    const wallMat = isSubway ? this.mats.subVault : (isCanals || isShelter || isAsylum || isHospital || isPrison) ? this.mats.concrete : this.mats.stone;

    const innerEdge = (isCanals || isSubway || isAsylum || isDocks) ? 52.0 : 70.0;
    const wingW = 78.0 - innerEdge;
    const wingCx = (innerEdge + 78.0) * 0.5;
    for (const sign of [-1, 1]) {
      const deck = new THREE.Mesh(new THREE.PlaneGeometry(wingW, 260), deckMat);
      deck.rotation.x = -Math.PI / 2;
      deck.position.set(sign * wingCx, 0, 0);
      deck.receiveShadow = true;
      this.root.add(deck);
      this.shootables.push(deck);
    }

    // Branching West & East Side Avenues (x = -44 and x = +44) + Cross-Streets stopping cleanly at building doors!
    const addPath = (w, d, x, z, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };
    addPath(4.8, 240, -44, 0, 0.016);
    addPath(4.8, 240,  44, 0, 0.016);
    // Cross-streets span x in [+/-21.4 .. +/-52.2], meeting side-wing building front doors cleanly without piercing inside!
    for (const cz of [96, 51, 2, -49, -95]) {
      addPath(30.8, 4.4, -36.8, cz, 0.024);
      addPath(30.8, 4.4,  36.8, cz, 0.024);
    }

    // 2. 10 Sprawling Off-Corridor Side-Wing Buildings (x = +/-58 across Sectors 1..5 -> 32 total enterable buildings!)
    const wingStyle = (isAsylum || isHospital)
      ? { extMat: this.mats.hospWall, floorMat: this.mats.hospFloor, flatRoof: true, stone: true }
      : isSubway
      ? { extMat: this.mats.subVault, floorMat: this.mats.hospFloor, flatRoof: true, stone: true }
      : (isShelter || isPrison)
      ? { extMat: this.mats.concrete, floorMat: isPrison ? this.mats.concrete : this.mats.hospFloor, flatRoof: true, stone: true }
      : (isCanals || isDocks)
      ? { extMat: this.mats.containerBlue, floorMat: this.mats.concrete, flatRoof: true, stone: true }
      : { extMat: this.mats.stone, floorMat: this.mats.floor, flatRoof: true, stone: true };
    const altStyle = (isAsylum || isHospital)
      ? { extMat: this.mats.concrete, floorMat: this.mats.hospFloor, flatRoof: true, stone: true }
      : isPrison
      ? { extMat: this.mats.stone, floorMat: this.mats.concrete, flatRoof: true, stone: true }
      : isDocks
      ? { extMat: this.mats.containerOlive, floorMat: this.mats.concrete, flatRoof: true, stone: true }
      : { extMat: this.mats.plaster, floorMat: this.mats.floor, flatRoof: true, stone: false };

    const names = isAsylum
      ? [
          'WEST PADDED CELLS', 'EAST SHOCK THERAPY', 'WEST HYDROTHERAPY', 'EAST STAFF QUARTERS',
          'WEST AUTOPSY BAY', 'EAST SEDATIVE STORE', 'WEST ISOLATION CELL', 'EAST CREMATORIUM',
          'WEST GUARDHOUSE', 'EAST HELIPAD SHED'
        ]
      : isHospital
      ? [
          'WEST ER ANNEX', 'EAST AMBULANCE SHED', 'WEST MATERNITY WARD', 'EAST LAB ARCHIVES',
          'WEST SURGICAL STORE', 'EAST ONCOLOGY WING', 'WEST BIO-CONTAINMENT', 'EAST MORGUE FREEZER',
          'WEST HELIPAD FUEL', 'EAST MEDEVAC HANGAR'
        ]
      : isPrison
      ? [
          'WEST CELLBLOCK ANNEX', 'EAST GUARD BARRACKS', 'WEST KITCHEN STORE', 'EAST PRISON GYM',
          'WEST SWAT LOCKUP', 'EAST WARDEN OFFICE', 'WEST SOLITARY YARD', 'EAST DEATH ROW ANNEX',
          'WEST SNIPER TOWER', 'EAST CONVOY GARAGE'
        ]
      : isDocks
      ? [
          'WEST FREIGHT SHED', 'EAST CUSTOMS VAULT', 'WEST REEFER DEPOT', 'EAST CRANE WORKSHOP',
          'WEST SHIPYARD BAY', 'EAST CARGO TERMINAL', 'WEST SMUGGLER DOCK', 'EAST HARBOR ARMORY',
          'WEST FERRY HANGAR', 'EAST COAST GUARD PIER'
        ]
      : isSubway
      ? [
          'WEST SERVICE TUNNEL', 'EAST TICKET VAULT', 'WEST GENERATOR GALLERY', 'EAST RELAY ANNEX',
          'WEST REPAIR BAY B', 'EAST TRANSIT LOCKER', 'WEST CATACOMB CRYPT', 'EAST VENTILATION LAB',
          'WEST EXIT SHAFT', 'EAST RESCUE CACHE'
        ]
      : isCanals
      ? [
          'WEST BARGE DOCK', 'EAST SLUICE WORKSHOP', 'WEST PUMP ANNEX', 'EAST FLOOD CONTROL',
          'WEST CANAL WAREHOUSE', 'EAST HARBOR GARAGE', 'WEST DAM STORAGE', 'EAST LEVEE STATION',
          'WEST PIER BOATHOUSE', 'EAST COAST GUARD SHED'
        ]
      : [
          'WEST ALLEY APARTMENT', 'EAST SIDE GARAGE', 'WEST COURTYARD BAR', 'EAST MEDICAL ANNEX',
          'WEST BACKSTREET SHOP', 'EAST POLICE ANNEX', 'WEST MILL WAREHOUSE', 'EAST ARMORY DEPOT',
          'WEST EVAC BARRACKS', 'EAST RESCUE HANGAR'
        ];

    const wingSpecs = [
      { id: 's1_ow', x: -58, z:  96, doorSide: 'E', lightType: 'red' },
      { id: 's1_oe', x:  58, z:  96, doorSide: 'W', lightType: 'none' },
      { id: 's2_ow', x: -58, z:  51, doorSide: 'E', lightType: 'warm' },
      { id: 's2_oe', x:  58, z:  51, doorSide: 'W', lightType: 'clinic' },
      { id: 's3_ow', x: -58, z:   2, doorSide: 'E', lightType: 'none' },
      { id: 's3_oe', x:  58, z:   2, doorSide: 'W', lightType: 'red' },
      { id: 's4_ow', x: -58, z: -49, doorSide: 'E', lightType: 'clinic' },
      { id: 's4_oe', x:  58, z: -49, doorSide: 'W', lightType: 'warm' },
      { id: 's5_ow', x: -58, z: -95, doorSide: 'E', lightType: 'none' },
      { id: 's5_oe', x:  58, z: -95, doorSide: 'W', lightType: 'red' }
    ];
    for (let i = 0; i < wingSpecs.length; i++) {
      const s = wingSpecs[i];
      const st = (i % 2 === 0) ? wingStyle : altStyle;
      this._buildHouse({
        ...st, id: s.id, name: names[i],
        x: s.x, z: s.z, w: 11.2, d: 9.4, h: 4.2,
        doorSide: s.doorSide, lightType: s.lightType
      });
    }

    // Jumpable Tactical Cover Crates & Barricades along the West/East Side Avenues (strictly clear of doors!)
    for (const cz of [84, 38, -10, -62, -108]) {
      this._addBox(1.5, 0.95, 1.5, -40.5, 0.475, cz, this.mats.darkWood, true, true, true);
      this._addBox(1.5, 0.95, 1.5,  40.5, 0.475, cz, this.mats.darkWood, true, true, true);
    }

    // 3. Sealed Wide Outer Perimeter Walls enclosing [-76, +76] x [-122, +122]
    const wH = isSubway || isShelter ? 5.8 : 6.2;
    for (let z = -122; z <= 122; z += 12) {
      const seg = Math.min(12, 122 - z + 6);
      this._addBox(0.7, wH, seg, -76, wH / 2, z, wallMat, true, true);
      this._addBox(0.7, wH, seg,  76, wH / 2, z, wallMat, true, true);
    }
    for (let x = -76; x <= 76; x += 12) {
      const seg = Math.min(12, 76 - x + 6);
      this._addBox(seg, wH, 0.7, x, wH / 2, -122, wallMat, true, true);
      this._addBox(seg, wH, 0.7, x, wH / 2,  122, wallMat, true, true);
    }
  }

  // =========================================================================
  // NEW SCARY MAP #3: NMO: ABANDONED ASYLUM (152m x 244m, 32 Wards, Sunken Morgue!)
  // =========================================================================
  _buildNmoAsylumMap() {
    const rampZs = [96, 51, 2, -49, -86];
    this._buildSunkenCorridorWithStairs({
      pitHalfW: 5.0,
      stairInnerX: 2.8,
      stairOuterX: 7.8,
      floorY: -2.0,
      rampZs,
      deckMat: this.mats.hospGround,
      floorMat: this.mats.hospFloor,
      plazaMat: this.mats.hospFloor,
      hasWater: false,
      wallTopY: 0.18,
      labelPit: 'BASEMENT MORGUE CORRIDOR — LEVEL B1',
      labelSouth: 'MORGUE ENTRY RAMP',
      labelNorth: 'COURTYARD EXIT RAMP',
      labelWest: 'WEST WARD STAIRS',
      labelEast: 'EAST WARD STAIRS'
    });

    // Overhead Asylum Concrete Corridor Arches anchored solidly onto West & East ward walls + Crimson Ward Lights
    for (let rz = -110; rz <= 110; rz += 14) {
      this._addBox(21.0, 0.55, 0.8, 0, 4.95, rz, this.mats.concrete, false, true, false);
      if (Math.abs(rz) % 28 === 14) {
        this._addVirtualLight(0xff1e18, 3.2, 16, 1.8, 0, 4.35, rz);
      }
    }

    const aW = { extMat: this.mats.hospWall, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };
    const aC = { extMat: this.mats.concrete, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };
    const aS = { extMat: this.mats.stone,    floorMat: this.mats.hospFloor, flatRoof: true, stone: true };

    this._buildHouse({ ...aW, id: 's1_w1', name: 'INTAKE RECEPTION WARD',   x: -15.5, z: 105, w: 10.2, d: 9.0, h: 4.1, doorSide: 'E', lightType: 'red', graffiti: ['KEYRING', 'LOCKDOWN'] });
    this._buildHouse({ ...aC, id: 's1_e1', name: 'PATIENT ADMISSIONS',      x:  15.5, z: 105, w: 10.2, d: 9.0, h: 4.0, doorSide: 'W', lightType: 'none', graffiti: ['THEY SCREAM', 'AT NIGHT'] });
    this._buildHouse({ ...aS, id: 's1_w2', name: 'SEDATIVE DISPENSARY',     x: -15.5, z:  86, w: 10.2, d: 9.0, h: 4.0, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...aW, id: 's1_e2', name: 'ORDERLY LOCKER ROOM',     x:  15.5, z:  86, w: 10.2, d: 9.0, h: 4.0, doorSide: 'W', lightType: 'none' });

    this._buildHouse({ ...aW, id: 's2_w1', name: 'WARD B — PADDED CELLS',   x: -15.8, z:  62, w: 10.8, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'red', graffiti: ['3 FUSES', 'BASEMENT'] });
    this._buildHouse({ ...aC, id: 's2_e1', name: 'OBSERVATION GALLERY',     x:  15.8, z:  62, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'clinic' });
    this._buildHouse({ ...aS, id: 's2_w2', name: 'HYDROTHERAPY TANKS',      x: -15.8, z:  40, w: 10.6, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...aW, id: 's2_e2', name: 'BASEMENT BREAKER VAULT',  x:  15.8, z:  40, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'red' });

    this._buildHouse({ ...aC, id: 's3_w1', name: 'ELECTROSHOCK THEATER',    x: -15.8, z:  14, w: 11.0, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'red', graffiti: ['SHEARS', 'INSIDE'] });
    this._buildHouse({ ...aW, id: 's3_e1', name: 'LOBOTOMY PREP SUITE',     x:  15.8, z:  14, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...aS, id: 's3_w2', name: 'PATHOLOGY AUTOPSY BAY',   x: -15.8, z:  -9, w: 10.6, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...aC, id: 's3_e2', name: 'COLD STORAGE MORGUE',     x:  15.8, z:  -9, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'red' });

    this._buildHouse({ ...aW, id: 's4_w1', name: 'MAXIMUM ISOLATION A',     x: -15.8, z: -33, w: 10.8, d: 9.0, h: 4.3, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...aC, id: 's4_e1', name: 'WARDEN ARCHIVE OFFICE',   x:  15.8, z: -33, w: 10.6, d: 9.0, h: 4.3, doorSide: 'W', lightType: 'clinic' });
    this._buildHouse({ ...aS, id: 's4_w2', name: 'BOILER & FURNACE ROOM',   x: -15.8, z: -49, w: 11.0, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'warm', graffiti: ['CHARGE #1', 'BOILER'] });
    this._buildHouse({ ...aW, id: 's4_e2', name: 'CREMATORIUM ANNEX',       x:  15.8, z: -49, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'red' });
    this._buildHouse({ ...aC, id: 's4_w3', name: 'SOLITARY CELLBLOCK D',    x: -15.8, z: -64, w: 10.6, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...aS, id: 's4_e3', name: 'SECURITY DEMOLITION BAY', x:  15.8, z: -64, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'warm', graffiti: ['CHARGE #2', 'GATE'] });

    this._buildHouse({ ...aW, id: 's5_w1', name: 'COURTYARD WATCHROOM',     x: -16.2, z: -86, w: 10.8, d: 9.4, h: 4.4, doorSide: 'E', lightType: 'clinic' });
    this._buildHouse({ ...aC, id: 's5_e1', name: 'EVACUATION TRIAGE TENT',  x:  16.2, z: -86, w: 10.8, d: 9.4, h: 4.4, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...aS, id: 's5_w2', name: 'NORTH ASYLUM GATEHOUSE',  x: -16.2, z: -104, w: 10.6, d: 9.2, h: 4.4, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...aW, id: 's5_e2', name: 'HELIPAD SUPPLY BUNKER',   x:  16.2, z: -104, w: 10.6, d: 9.2, h: 4.4, doorSide: 'W', lightType: 'none' });

    this._addNmoSectorDivider( 74, 'nmo_gate_1', 'CELLBLOCK IRON GATE A', 'swing', 'chain', true, -2.1);
    this._addNmoSectorDivider( 26, 'nmo_gate_2', 'MORGUE SECURITY SHUTTER B', 'slide_up', 'shutter', false, -2.1);
    this._addNmoSectorDivider(-22, 'nmo_gate_3', 'ISOLATION LOCKDOWN GATE C', 'swing', 'chain', true, -2.1);
    this._addNmoSectorDivider(-74, 'nmo_gate_4', 'BARRICADED COURTYARD GATE', 'breach', 'barricade', true, -2.1);

    this._buildNmoSharedGenAndExtract('POWER BASEMENT BREAKER', 'FIRE HELIPAD FLARE (70s)', true);

    this._addHospitalGurney(-3.0, 108.5, 0.25);
    this._addHospitalGurney( 3.0, -108.0, -0.3);
    this._addSandbagWall(-4.2, -106.5, 4, false);
    this._addSandbagWall( 4.2, -106.5, 4, false);
    this._buildNmoSideWings('asylum');
  }

  // =========================================================================
  // NEW BIG NMRiH MAP #6: NMO: ST. JUDE QUARANTINE (Hospital Outbreak Escape!)
  // =========================================================================
  _buildNmoHospitalMap() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 290), this.mats.hospGround);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);
    this.shootables.push(ground);

    const addLane = (w, d, x, z, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mats.hospFloor);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };
    addLane(9.2, 242, 0, 0, 0.016);
    for (const cz of [96, 51, 2, -49, -95]) addLane(78, 4.6, 0, cz, 0.024);

    // Overhead hospital skybridge arches + sterile cyan/crimson emergency lights
    for (let rz = -108; rz <= 108; rz += 18) {
      this._addBox(20.6, 0.55, 1.1, 0, 5.0, rz, this.mats.hospWall, false, true, false);
      const col = (Math.abs(rz) % 36 === 0) ? 0x38d8ff : 0xff2218;
      this._addVirtualLight(col, 2.8, 16, 1.8, 0, 4.4, rz);
    }

    const hW = { extMat: this.mats.hospWall, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };
    const hC = { extMat: this.mats.concrete, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };
    const hP = { extMat: this.mats.plaster,  floorMat: this.mats.hospFloor, flatRoof: true, stone: false };

    this._buildHouse({ ...hW, id: 's1_w1', name: 'ER TRIAGE DESK',          x: -15.2, z: 105, w: 10.6, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'clinic', graffiti: ['KEYCARD', 'ER BAY'] });
    this._buildHouse({ ...hC, id: 's1_e1', name: 'AMBULANCE BAY GARAGE',    x:  15.2, z: 105, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'red' });
    this._buildHouse({ ...hP, id: 's1_w2', name: 'WAITING ROOM & ADMIT',    x: -15.2, z:  86, w: 10.6, d: 9.0, h: 4.1, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...hW, id: 's1_e2', name: 'TRAUMA PREP ROOM',        x:  15.2, z:  86, w: 10.6, d: 9.0, h: 4.1, doorSide: 'W', lightType: 'none' });

    this._buildHouse({ ...hW, id: 's2_w1', name: 'INTENSIVE CARE UNIT A',   x: -15.4, z:  62, w: 10.8, d: 9.0, h: 4.3, doorSide: 'E', lightType: 'clinic', graffiti: ['3 BATTERIES', 'ICU'] });
    this._buildHouse({ ...hC, id: 's2_e1', name: 'MAIN PHARMACY VAULT',     x:  15.4, z:  62, w: 10.6, d: 9.0, h: 4.3, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...hP, id: 's2_w2', name: 'BLOOD BANK STORAGE',      x: -15.4, z:  40, w: 10.6, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...hW, id: 's2_e2', name: 'BACKUP GENERATOR ROOM',   x:  15.4, z:  40, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'none' });

    this._buildHouse({ ...hC, id: 's3_w1', name: 'OPERATING THEATER 1',     x: -15.4, z:  14, w: 11.0, d: 9.0, h: 4.4, doorSide: 'E', lightType: 'clinic', graffiti: ['JAWS', 'SURGERY'] });
    this._buildHouse({ ...hW, id: 's3_e1', name: 'STERILE SCRUB SUITE',     x:  15.4, z:  14, w: 10.6, d: 9.0, h: 4.3, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...hP, id: 's3_w2', name: 'RADIOLOGY & MRI BAY',     x: -15.4, z:  -9, w: 10.6, d: 9.0, h: 4.3, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...hW, id: 's3_e2', name: 'QUARANTINE LAB ANNEX',    x:  15.4, z:  -9, w: 10.6, d: 9.0, h: 4.3, doorSide: 'W', lightType: 'red' });

    this._buildHouse({ ...hW, id: 's4_w1', name: 'BIOHAZARD WING B4',       x: -15.4, z: -33, w: 10.8, d: 9.0, h: 4.4, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...hC, id: 's4_e1', name: 'VIROLOGY RESEARCH LAB',   x:  15.4, z: -33, w: 10.6, d: 9.0, h: 4.4, doorSide: 'W', lightType: 'clinic' });
    this._buildHouse({ ...hP, id: 's4_w2', name: 'PATHOLOGY MORGUE BAY',    x: -15.4, z: -49, w: 11.0, d: 9.0, h: 4.3, doorSide: 'E', lightType: 'warm', graffiti: ['THERMITE #1', 'MORGUE'] });
    this._buildHouse({ ...hW, id: 's4_e2', name: 'DECONTAMINATION HALL',    x:  15.4, z: -49, w: 10.6, d: 9.0, h: 4.3, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...hC, id: 's4_w3', name: 'HAZMAT SUPPLY LOCKER',    x: -15.4, z: -64, w: 10.6, d: 9.0, h: 4.3, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...hW, id: 's4_e3', name: 'ROOFTOP ACCESS ROOM',     x:  15.4, z: -64, w: 10.8, d: 9.0, h: 4.3, doorSide: 'W', lightType: 'warm', graffiti: ['THERMITE #2', 'ROOF'] });

    this._buildHouse({ ...hW, id: 's5_w1', name: 'MEDEVAC FLIGHT OFFICE',   x: -16.0, z: -86, w: 10.8, d: 9.4, h: 4.3, doorSide: 'E', lightType: 'clinic' });
    this._buildHouse({ ...hC, id: 's5_e1', name: 'EVACUATION TRIAGE WARD',  x:  16.0, z: -86, w: 10.8, d: 9.4, h: 4.3, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...hP, id: 's5_w2', name: 'HELIPAD CONTROL BOOTH',   x: -16.0, z: -104, w: 10.6, d: 9.2, h: 4.3, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...hW, id: 's5_e2', name: 'EMERGENCY SUPPLY DEPOT',  x:  16.0, z: -104, w: 10.6, d: 9.2, h: 4.3, doorSide: 'W', lightType: 'none' });

    this._addNmoSectorDivider( 74, 'nmo_gate_1', 'EMERGENCY LOCKDOWN DOOR A', 'slide_side', 'blast', true);
    this._addNmoSectorDivider( 26, 'nmo_gate_2', 'SURGICAL BLAST SHUTTER B', 'slide_up', 'shutter', false);
    this._addNmoSectorDivider(-22, 'nmo_gate_3', 'BIOHAZARD CONTAINMENT GATE C', 'swing', 'chain', true);
    this._addNmoSectorDivider(-74, 'nmo_gate_4', 'COLLAPSED HELIPAD BARRICADE', 'breach', 'barricade', true);

    this._buildNmoSharedGenAndExtract('POWER HOSPITAL BACKUP GEN', 'FIRE MEDEVAC FLARE (70s)', true);

    this._addWreckedVehicle(-3.1, 96.0, true, 'ambulance');
    this._addWreckedVehicle( 3.1, 52.0, true, 'ambulance');
    this._addWreckedVehicle(-3.1, -14.0, true, 'police');
    this._addWreckedVehicle( 3.1, -56.0, true, 'ambulance');
    this._addHospitalGurney(2.8, 108.0, 0.35);
    this._addHospitalGurney(-2.8, 34.0, -0.4);
    this._addHospitalGurney(2.6, -40.0, 0.25);
    this._addSandbagWall(-4.2, -96.0, 4, false);
    this._addSandbagWall( 4.2, -96.0, 4, false);
    this._buildNmoSideWings('hospital');
  }

  // =========================================================================
  // NEW BIG NMRiH MAP #7: NMO: BLACKGATE PRISON (Maximum-Security Riot Escape!)
  // =========================================================================
  _buildNmoPrisonMap() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 290), this.mats.concrete);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);
    this.shootables.push(ground);

    const addYard = (w, d, x, z, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mats.dockAsphalt);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };
    addYard(9.6, 242, 0, 0, 0.016);
    for (const cz of [96, 51, 2, -49, -95]) addYard(78, 4.8, 0, cz, 0.024);

    // Prison concrete guard catwalk beams + harsh amber/crimson riot lights
    for (let rz = -104; rz <= 104; rz += 26) {
      this._addBox(21.4, 0.75, 1.3, 0, 5.4, rz, this.mats.concrete, false, true, false);
      this._addVirtualLight((rz % 52 === 0) ? 0xff7b28 : 0xff2218, 3.0, 18, 1.8, 0, 4.7, rz);
    }

    const pC = { extMat: this.mats.concrete, floorMat: this.mats.concrete, flatRoof: true, stone: true };
    const pS = { extMat: this.mats.stone,    floorMat: this.mats.concrete, flatRoof: true, stone: true };
    const pM = { extMat: this.mats.subVault, floorMat: this.mats.concrete, flatRoof: true, stone: true };

    this._buildHouse({ ...pC, id: 's1_w1', name: 'PRISON INTAKE & BOOKING', x: -15.4, z: 105, w: 10.6, d: 9.0, h: 4.4, doorSide: 'E', lightType: 'warm', graffiti: ['KEYS', 'GUARD DESK'] });
    this._buildHouse({ ...pS, id: 's1_e1', name: 'VISITOR CHECKPOINT',      x:  15.4, z: 105, w: 10.6, d: 9.0, h: 4.4, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...pM, id: 's1_w2', name: 'GUARD LOCKER ROOM',       x: -15.4, z:  86, w: 10.6, d: 9.0, h: 4.3, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...pC, id: 's1_e2', name: 'HOLDING CELLS SOUTH',     x:  15.4, z:  86, w: 10.6, d: 9.0, h: 4.3, doorSide: 'W', lightType: 'none' });

    this._buildHouse({ ...pS, id: 's2_w1', name: 'CELLBLOCK A — TIER 1',    x: -15.6, z:  62, w: 11.0, d: 9.0, h: 4.6, doorSide: 'E', lightType: 'red', graffiti: ['3 CORES', 'POWER'] });
    this._buildHouse({ ...pC, id: 's2_e1', name: 'MAIN PRISON CAFETERIA',   x:  15.6, z:  62, w: 10.8, d: 9.0, h: 4.6, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...pM, id: 's2_w2', name: 'PRISON LAUNDRY HALL',     x: -15.6, z:  40, w: 10.8, d: 9.0, h: 4.4, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...pS, id: 's2_e2', name: 'SECURITY SUBSTATION',     x:  15.6, z:  40, w: 10.8, d: 9.0, h: 4.4, doorSide: 'W', lightType: 'clinic' });

    this._buildHouse({ ...pM, id: 's3_w1', name: 'RIOT ARMORY & VAULT',     x: -15.6, z:  14, w: 11.0, d: 9.0, h: 4.5, doorSide: 'E', lightType: 'clinic', graffiti: ['CUTTERS', 'ARMORY'] });
    this._buildHouse({ ...pC, id: 's3_e1', name: 'PRISON INFIRMARY WING',   x:  15.6, z:  14, w: 10.8, d: 9.0, h: 4.4, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...pS, id: 's3_w2', name: 'CELLBLOCK B — WEST',      x: -15.6, z:  -9, w: 10.8, d: 9.0, h: 4.5, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...pC, id: 's3_e2', name: 'PRISON CHAPEL',           x:  15.6, z:  -9, w: 10.8, d: 9.0, h: 4.5, doorSide: 'W', lightType: 'warm' });

    this._buildHouse({ ...pS, id: 's4_w1', name: 'DEATH ROW CELLBLOCK C',   x: -15.6, z: -33, w: 11.0, d: 9.0, h: 4.6, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...pM, id: 's4_e1', name: 'EXECUTION WITNESS HALL',  x:  15.6, z: -33, w: 10.8, d: 9.0, h: 4.5, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...pC, id: 's4_w2', name: 'MAINTENANCE WORKSHOP',    x: -15.6, z: -49, w: 11.0, d: 9.0, h: 4.4, doorSide: 'E', lightType: 'warm', graffiti: ['TANK #1', 'WELD'] });
    this._buildHouse({ ...pS, id: 's4_e2', name: 'SOLITARY CONFINEMENT',    x:  15.6, z: -49, w: 10.8, d: 9.0, h: 4.4, doorSide: 'W', lightType: 'red' });
    this._buildHouse({ ...pM, id: 's4_w3', name: 'BOILER & PIPE GALLERY',   x: -15.6, z: -64, w: 10.8, d: 9.0, h: 4.4, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...pC, id: 's4_e3', name: 'YARD GATE CONTROL',       x:  15.6, z: -64, w: 10.8, d: 9.0, h: 4.4, doorSide: 'W', lightType: 'warm', graffiti: ['TANK #2', 'GATE'] });

    this._buildHouse({ ...pC, id: 's5_w1', name: 'NORTH WATCHTOWER BASE',   x: -16.2, z: -86, w: 10.8, d: 9.4, h: 4.6, doorSide: 'E', lightType: 'clinic' });
    this._buildHouse({ ...pS, id: 's5_e1', name: 'CONVOY GARAGE BAY',       x:  16.2, z: -86, w: 10.8, d: 9.4, h: 4.6, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...pM, id: 's5_w2', name: 'SWAT BARRICADE POST',     x: -16.2, z: -104, w: 10.6, d: 9.2, h: 4.5, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...pC, id: 's5_e2', name: 'MAIN SALLY PORT OFFICE',  x:  16.2, z: -104, w: 10.6, d: 9.2, h: 4.5, doorSide: 'W', lightType: 'none' });

    this._addNmoSectorDivider( 74, 'nmo_gate_1', 'CELLBLOCK A IRON GATE', 'swing', 'chain', true);
    this._addNmoSectorDivider( 26, 'nmo_gate_2', 'YARD SECURITY SHUTTER B', 'slide_up', 'shutter', false);
    this._addNmoSectorDivider(-22, 'nmo_gate_3', 'DEATH ROW LOCKDOWN GATE C', 'swing', 'chain', true);
    this._addNmoSectorDivider(-74, 'nmo_gate_4', 'PERIMETER RAZOR-WIRE GATE', 'slide_side', 'blast', true);

    this._buildNmoSharedGenAndExtract('POWER PRISON SECURITY GRID', 'SOUND CONVOY SIREN (75s)', true);

    this._addWreckedVehicle(-3.2, 95.0, true, 'police');
    this._addWreckedVehicle( 3.2, 50.0, true, 'van');
    this._addWreckedVehicle(-3.2, -16.0, true, 'police');
    this._addWreckedVehicle( 3.2, -55.0, true, 'van');
    this._addWreckedVehicle(-9.5, -114.0, false, 'police');
    this._addJerseyBarrier(2.6, 109.0, 2.4, false);
    this._addJerseyBarrier(-2.6, 33.0, 2.4, false);
    this._addJerseyBarrier(2.6, -40.0, 2.4, false);
    this._addSandbagWall(-4.2, -96.0, 4, false);
    this._addSandbagWall( 4.2, -96.0, 4, false);
    this._buildNmoSideWings('prison');
  }

  // =========================================================================
  // NEW BIG NMRiH MAP #8: NMO: DEADWATER HARBOR (Foggy Shipping Port Escape!)
  // =========================================================================
  _buildNmoDocksMap() {
    const rampZs = [96, 51, 2, -49, -86];
    this._buildSunkenCorridorWithStairs({
      pitHalfW: 5.2,
      stairInnerX: 2.8,
      stairOuterX: 7.8,
      floorY: -2.2,
      rampZs,
      deckMat: this.mats.dockAsphalt,
      floorMat: this.mats.concrete,
      plazaMat: this.mats.dockAsphalt,
      hasWater: true,
      wallTopY: 0.22,
      labelPit: 'DEADWATER SHIPPING SLIPWAY — LOW TIDE',
      labelSouth: 'SOUTH PIER RAMP',
      labelNorth: 'FERRY TERMINAL RAMP',
      labelWest: 'WEST DOCK STAIRS',
      labelEast: 'EAST DOCK STAIRS'
    });

    // Towering Harbor Gantry Crane Pylons + Amber Fog Beacons
    for (let rz = -96; rz <= 96; rz += 32) {
      this._addBox(1.1, 7.2, 1.1, -9.2, 3.6, rz, this.mats.containerRed, true, true, false);
      this._addBox(1.1, 7.2, 1.1,  9.2, 3.6, rz, this.mats.containerRed, true, true, false);
      this._addBox(19.6, 0.75, 1.1, 0, 7.0, rz, this.mats.containerOchre, false, true, false);
      this._addVirtualLight(0xffa438, 3.2, 20, 1.8, 0, 6.2, rz);
    }

    const dR = { extMat: this.mats.containerRed,   floorMat: this.mats.concrete, flatRoof: true, stone: true };
    const dB = { extMat: this.mats.containerBlue,  floorMat: this.mats.concrete, flatRoof: true, stone: true };
    const dO = { extMat: this.mats.containerOlive, floorMat: this.mats.concrete, flatRoof: true, stone: true };
    const dC = { extMat: this.mats.concrete,       floorMat: this.mats.concrete, flatRoof: true, stone: true };

    this._buildHouse({ ...dC, id: 's1_w1', name: 'PORT CUSTOMS GATEHOUSE',  x: -15.8, z: 105, w: 10.6, d: 9.0, h: 4.3, doorSide: 'E', lightType: 'warm', graffiti: ['WRENCH', 'CUSTOMS'] });
    this._buildHouse({ ...dB, id: 's1_e1', name: 'SHIPPING MANIFEST SHED',  x:  15.8, z: 105, w: 10.6, d: 9.0, h: 4.3, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...dR, id: 's1_w2', name: 'HARBOR PATROL BOOTH',     x: -15.8, z:  86, w: 10.6, d: 9.0, h: 4.2, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...dO, id: 's1_e2', name: 'CONTAINER OFFICE SOUTH',  x:  15.8, z:  86, w: 10.6, d: 9.0, h: 4.2, doorSide: 'W', lightType: 'none' });

    this._buildHouse({ ...dR, id: 's2_w1', name: 'FREIGHT WAREHOUSE 4A',    x: -16.0, z:  62, w: 11.0, d: 9.0, h: 4.6, doorSide: 'E', lightType: 'warm', graffiti: ['3 DIESEL', 'CRANE'] });
    this._buildHouse({ ...dB, id: 's2_e1', name: 'COLD FISH PACKING BAY',   x:  16.0, z:  62, w: 10.8, d: 9.0, h: 4.6, doorSide: 'W', lightType: 'clinic' });
    this._buildHouse({ ...dO, id: 's2_w2', name: 'MARINE FUEL DEPOT',       x: -16.0, z:  40, w: 10.8, d: 9.0, h: 4.4, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...dC, id: 's2_e2', name: 'CRANE POWER SUBSTATION',  x:  16.0, z:  40, w: 10.8, d: 9.0, h: 4.4, doorSide: 'W', lightType: 'none' });

    this._buildHouse({ ...dC, id: 's3_w1', name: 'DRYDOCK REPAIR WORKSHOP', x: -16.0, z:  14, w: 11.0, d: 9.0, h: 4.6, doorSide: 'E', lightType: 'clinic', graffiti: ['CUTTER', 'DRYDOCK'] });
    this._buildHouse({ ...dR, id: 's3_e1', name: 'CARGO CRANE CONTROL',     x:  16.0, z:  14, w: 10.8, d: 9.0, h: 4.5, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...dB, id: 's3_w2', name: 'SHIPYARD WELDING HALL',   x: -16.0, z:  -9, w: 10.8, d: 9.0, h: 4.5, doorSide: 'E', lightType: 'warm' });
    this._buildHouse({ ...dO, id: 's3_e2', name: 'TUGBOAT CREW BARRACKS',   x:  16.0, z:  -9, w: 10.8, d: 9.0, h: 4.4, doorSide: 'W', lightType: 'none' });

    this._buildHouse({ ...dR, id: 's4_w1', name: 'SMUGGLER STORAGE BAY',    x: -16.0, z: -33, w: 11.0, d: 9.0, h: 4.6, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...dC, id: 's4_e1', name: 'HARBORMASTER TOWER',      x:  16.0, z: -33, w: 10.8, d: 9.0, h: 4.6, doorSide: 'W', lightType: 'clinic' });
    this._buildHouse({ ...dB, id: 's4_w2', name: 'ORDNANCE CARGO VAULT',    x: -16.0, z: -49, w: 11.0, d: 9.0, h: 4.5, doorSide: 'E', lightType: 'warm', graffiti: ['C4 #1', 'VAULT'] });
    this._buildHouse({ ...dO, id: 's4_e2', name: 'FOGHORN ENGINE HOUSE',    x:  16.0, z: -49, w: 10.8, d: 9.0, h: 4.5, doorSide: 'W', lightType: 'red' });
    this._buildHouse({ ...dC, id: 's4_w3', name: 'QUARANTINE PORT SHED',    x: -16.0, z: -64, w: 10.8, d: 9.0, h: 4.4, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...dR, id: 's4_e3', name: 'COAST GUARD ARMORY',      x:  16.0, z: -64, w: 10.8, d: 9.0, h: 4.4, doorSide: 'W', lightType: 'warm', graffiti: ['C4 #2', 'PIER'] });

    this._buildHouse({ ...dC, id: 's5_w1', name: 'FERRY TICKET TERMINAL',   x: -16.2, z: -86, w: 10.8, d: 9.4, h: 4.5, doorSide: 'E', lightType: 'clinic' });
    this._buildHouse({ ...dB, id: 's5_e1', name: 'EVAC PIER BOARDING BAY',  x:  16.2, z: -86, w: 10.8, d: 9.4, h: 4.5, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...dO, id: 's5_w2', name: 'LIGHTHOUSE PUMP SHED',    x: -16.2, z: -104, w: 10.6, d: 9.2, h: 4.4, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...dR, id: 's5_e2', name: 'HARBOR RESCUE CACHE',     x:  16.2, z: -104, w: 10.6, d: 9.2, h: 4.4, doorSide: 'W', lightType: 'none' });

    this._addNmoSectorDivider( 74, 'nmo_gate_1', 'CONTAINER YARD GATE #1', 'swing', 'chain', true, -2.3);
    this._addNmoSectorDivider( 26, 'nmo_gate_2', 'DRYDOCK BLAST DOOR #2', 'slide_up', 'shutter', false, -2.3);
    this._addNmoSectorDivider(-22, 'nmo_gate_3', 'PIER SECURITY GATE #3', 'swing', 'chain', true, -2.3);
    this._addNmoSectorDivider(-74, 'nmo_gate_4', 'JACKKNIFED CONTAINER BARRICADE', 'breach', 'barricade', true, -2.3);

    this._buildNmoSharedGenAndExtract('FUEL CRANE POWER GENERATOR', 'SOUND RESCUE FERRY HORN (75s)', false);

    // Stacked shipping containers & dockside wrecks cleanly clear of ramps and doorways
    this._addShippingContainer(-28.0,  82.0, true, 'containerRed', false);
    this._addShippingContainer( 28.0,  38.0, true, 'containerBlue', true);
    this._addShippingContainer(-28.0, -14.0, true, 'containerOlive', false);
    this._addShippingContainer( 28.0, -58.0, true, 'containerOchre', true);
    this._addWreckedVehicle(-9.0, -114.0, false, 'van');
    this._addWreckedVehicle( 9.0, -114.0, false, 'police');
    this._addSandbagWall(-4.2, -106.0, 4, false);
    this._addSandbagWall( 4.2, -106.0, 4, false);
    this._buildNmoSideWings('docks');
  }

  // =========================================================================
  // NEW SCARY MAP #1: BLACKWOOD ASYLUM (288m x 288m, 37 Dark Psychiatric Wards!)
  // =========================================================================
  _buildAsylumMap() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(250, 250), this.mats.hospGround);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);
    this.shootables.push(ground);

    const addLane = (w, d, x, z, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mats.hospFloor);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };
    addLane(4.8, 184, 0, 0, 0.016);
    addLane(184, 4.8, 0, 0, 0.024);
    for (const o of [-40, 40, -84, 84]) {
      addLane(4.0, 180, o, 0, 0.016);
      addLane(180, 4.0, 0, o, 0.024);
    }

    const aw = { extMat: this.mats.hospWall, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };
    const sw = { extMat: this.mats.stone,    floorMat: this.mats.hospFloor, flatRoof: true, stone: true };
    const cw = { extMat: this.mats.concrete, floorMat: this.mats.hospFloor, flatRoof: true, stone: true };

    this._buildHouse({ ...aw, id: 'cottage',     name: 'ADMISSIONS WARD',      x: -10.5, z: -13,   w: 9.6,  d: 8.6,  h: 3.9, doorSide: 'E', lightType: 'red', graffiti: ['DO NOT', 'UNLOCK'] });
    this._buildHouse({ ...sw, id: 'millers',     name: 'PADDED CELLBLOCK A',   x: -28.5, z:  -4,   w: 9.8,  d: 8.8,  h: 4.0, doorSide: 'E', lightType: 'none', graffiti: ['HELP US', 'PLEASE'] });
    this._buildHouse({ ...aw, id: 'store',       name: 'SEDATIVE PHARMACY',    x: -10.8, z:   9.5, w: 9.8,  d: 8.6,  h: 3.8, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...cw, id: 'cabin',       name: 'SHOCK THERAPY ROOM',   x: -14.5, z:  26,   w: 9.2,  d: 8.0,  h: 3.8, doorSide: 'N', lightType: 'red' });
    this._buildHouse({ ...aw, id: 'clinic',      name: 'WARDEN OFFICE',        x:  11.2, z: -12.5, w: 10.4, d: 8.8,  h: 4.0, doorSide: 'W', lightType: 'clinic', graffiti: ['LOCKDOWN', 'FAILED'] });
    this._buildHouse({ ...cw, id: 'redshack',    name: 'BLOOD MORGUE ANNEX',   x:  10.6, z:   9.2, w: 8.8,  d: 8.0,  h: 3.8, doorSide: 'W', lightType: 'red', graffiti: ['NO PULSE', 'STILL WALK'] });
    this._buildHouse({ ...sw, id: 'se_house',    name: 'PATIENT DORMITORY B',  x:  15.5, z:  26,   w: 9.8,  d: 8.4,  h: 3.9, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...sw, id: 'barn',        name: 'LOBOTOMY THEATER',     x:   0,   z: -30,   w: 12.2, d: 9.4,  h: 4.4, doorSide: 'S', lightType: 'red' });
    this._buildHouse({ ...sw, id: 'chapel',      name: 'ASYLUM CHAPEL',        x:  27.5, z: -27,   w: 11.2, d: 12.0, h: 4.6, doorSide: 'W', lightType: 'candle', graffiti: ['FORSAKEN', 'SOULS'] });

    this._buildHouse({ ...aw, id: 'motel',       name: 'ORDERLY BARRACKS',     x: -31,   z:  13.5, w: 11.4, d: 9.2,  h: 3.9, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...cw, id: 'safehouse',   name: 'SECURITY WATCHPOST',   x: -31,   z:  48.5, w: 10.6, d: 9.0,  h: 3.8, doorSide: 'N', lightType: 'warm' });
    this._buildHouse({ ...cw, id: 'precinct',    name: 'RIOT CONTROL GARAGE',  x: -49.5, z: -26.5, w: 12.0, d: 10.2, h: 4.2, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...sw, id: 'garage',      name: 'COAL BOILER HOUSE',    x: -51,   z:  15,   w: 11.2, d: 10.0, h: 4.3, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...aw, id: 'pharmacy',    name: 'SPECIMEN ARCHIVE',     x:  31,   z:  -9.5, w: 9.8,  d: 8.6,  h: 3.8, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...cw, id: 'warehouse',   name: 'BODY STORAGE VAULT',   x:  49.5, z:  16.5, w: 12.8, d: 11.0, h: 4.5, doorSide: 'W', lightType: 'red' });
    this._buildHouse({ ...sw, id: 'school',      name: 'DIRECTOR MANOR',       x: -14,   z: -51,   w: 13.0, d: 9.8,  h: 4.3, doorSide: 'S', lightType: 'none' });
    this._buildHouse({ ...aw, id: 'apartments',  name: 'SOLITARY WING C',      x:  32,   z:  49,   w: 11.4, d: 9.6,  h: 4.2, doorSide: 'N', lightType: 'red' });

    this._buildHouse({ ...cw, id: 'firestation', name: 'SOUTH GUARD TOWER',    x: -76,   z: -26,   w: 12.2, d: 10.6, h: 4.3, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...sw, id: 'lumbermill',  name: 'MAXIMUM SECURITY D',   x:  24,   z: -77,   w: 13.4, d: 10.4, h: 4.3, doorSide: 'S', lightType: 'none' });
    this._buildHouse({ ...aw, id: 'postoffice',  name: 'PATIENT RECORDS HALL', x: -76,   z:  24,   w: 11.4, d: 9.8,  h: 4.0, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...aw, id: 'diner',       name: 'MESS HALL & KITCHEN',  x:  76,   z: -24,   w: 11.8, d: 9.8,  h: 4.0, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...cw, id: 'waterworks',  name: 'HYDROTHERAPY PUMP',    x:  76,   z:  26,   w: 12.4, d: 10.4, h: 4.4, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...sw, id: 'funeralhome', name: 'ASYLUM CREMATORIUM',   x: -24,   z: -77,   w: 12.0, d: 10.2, h: 4.4, doorSide: 'S', lightType: 'candle' });
    this._buildHouse({ ...aw, id: 'hardware',    name: 'LAUNDRY & LINENS',     x: -24,   z:  77,   w: 12.2, d: 10.0, h: 4.1, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...cw, id: 'busdepot',    name: 'PATIENT TRANSPORT BAY',x:  24,   z:  77,   w: 13.0, d: 10.2, h: 4.5, doorSide: 'N', lightType: 'red' });

    this._buildSubstationAndTower();

    // Jumpable Medical Gurneys, Crates, Ambulances & Bloody Red Emergency Lights across Asylum Grounds!
    this._addHospitalGurney(-3.5, -2.5, 0.4);
    this._addHospitalGurney( 4.2, 16.5, -0.35);
    this._addHospitalGurney(-22, -22, 0.2);
    this._addHospitalGurney( 22,  22, -0.2);
    this._addWreckedVehicle(-18, -38, false, 'ambulance');
    this._addWreckedVehicle( 18,  38, false, 'ambulance');
    this._addWreckedVehicle(-62,   0, true,  'police');
    this._addWreckedVehicle( 62,   0, true,  'ambulance');
    for (const [cx, cz] of [[-4.5, 6], [4.5, -6], [-40, 22], [40, -22], [0, 58], [0, -58]]) {
      this._addBox(1.45, 0.95, 1.45, cx, 0.475, cz, this.mats.darkWood, true, true, true);
    }
    for (const [lx, lz] of [[0, -14], [0, 14], [-40, -40], [40, 40]]) {
      this._addVirtualLight(0xff1e16, 2.8, 14, 1.8, lx, 3.8, lz);
    }
    this.sparkLight = this._addVirtualLight(0x88ccff, 0, 14, 1.8, -14.5, 4.2, 26);
  }

  // =========================================================================
  // NEW SCARY MAP #2: CURSED CEMETERY & CRYPT (288m x 288m, 37 Gothic Crypts!)
  // =========================================================================
  _buildCatacombsMap() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(250, 250), this.mats.ground);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);
    this.shootables.push(ground);

    // Winding Stone Cemetery Footpaths & Cobblestone Rings (non-linear exploration!)
    const addPath = (w, d, x, z, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mats.road);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };
    addPath(4.2, 184, 0, 0, 0.016);
    addPath(184, 4.2, 0, 0, 0.024);
    for (const o of [-38, 38, -82, 82]) {
      addPath(3.6, 176, o, 0, 0.016);
      addPath(176, 3.6, 0, o, 0.024);
    }

    const st = { extMat: this.mats.stone,   floorMat: this.mats.concrete, flatRoof: false, stone: true };
    const ct = { extMat: this.mats.concrete,floorMat: this.mats.concrete, flatRoof: true,  stone: true };
    const wd = { extMat: this.mats.woodExt, floorMat: this.mats.floor,    flatRoof: false, stone: false };

    this._buildHouse({ ...st, id: 'cottage',     name: 'BLACKWOOD FAMILY CRYPT', x: -10.5, z: -13,   w: 9.6,  d: 8.6,  h: 4.1, doorSide: 'E', lightType: 'candle', graffiti: ['DO NOT', 'DISTURB'] });
    this._buildHouse({ ...st, id: 'millers',     name: 'SUNKEN OSSUARY TOMB',    x: -28.5, z:  -4,   w: 9.8,  d: 8.8,  h: 4.0, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...wd, id: 'store',       name: 'CARETAKER SHED',         x: -10.8, z:   9.5, w: 9.8,  d: 8.6,  h: 3.7, doorSide: 'E', lightType: 'warm' });
    this._buildHouse({ ...st, id: 'cabin',       name: 'GRAVEDIGGER HUT',        x: -14.5, z:  26,   w: 9.2,  d: 8.0,  h: 3.8, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...st, id: 'clinic',      name: 'MORTUARY PREP HOUSE',    x:  11.2, z: -12.5, w: 10.4, d: 8.8,  h: 4.0, doorSide: 'W', lightType: 'candle' });
    this._buildHouse({ ...ct, id: 'redshack',    name: 'PLAGUE PIT VAULT',       x:  10.6, z:   9.2, w: 8.8,  d: 8.0,  h: 3.8, doorSide: 'W', lightType: 'red', graffiti: ['THE DEAD', 'AWAKEN'] });
    this._buildHouse({ ...st, id: 'se_house',    name: 'ASHFORD MAUSOLEUM',      x:  15.5, z:  26,   w: 9.8,  d: 8.4,  h: 4.1, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...st, id: 'barn',        name: 'RUINED ABBEY NAVE',      x:   0,   z: -30,   w: 12.2, d: 9.4,  h: 4.8, doorSide: 'S', lightType: 'candle' });
    this._buildHouse({ ...st, id: 'chapel',      name: 'CURSED BELL CATHEDRAL',  x:  27.5, z: -27,   w: 11.2, d: 12.0, h: 5.2, doorSide: 'W', lightType: 'candle' });

    this._buildHouse({ ...st, id: 'motel',       name: 'EAST CATACOMB CRYPT',    x: -31,   z:  13.5, w: 11.4, d: 9.2,  h: 4.0, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...wd, id: 'safehouse',   name: 'RECTORY SAFEHOUSE',      x: -31,   z:  48.5, w: 10.6, d: 9.0,  h: 3.9, doorSide: 'N', lightType: 'warm' });
    this._buildHouse({ ...st, id: 'precinct',    name: 'KNIGHTS TOMB HALL',      x: -49.5, z: -26.5, w: 12.0, d: 10.2, h: 4.4, doorSide: 'E', lightType: 'candle' });
    this._buildHouse({ ...ct, id: 'garage',      name: 'OLD CREMATORIUM KILN',   x: -51,   z:  15,   w: 11.2, d: 10.0, h: 4.3, doorSide: 'E', lightType: 'red' });
    this._buildHouse({ ...st, id: 'pharmacy',    name: 'EMBALMING CHAMBER',      x:  31,   z:  -9.5, w: 9.8,  d: 8.6,  h: 3.9, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...st, id: 'warehouse',   name: 'BONE RELIQUARY HALL',    x:  49.5, z:  16.5, w: 12.8, d: 11.0, h: 4.5, doorSide: 'W', lightType: 'candle' });
    this._buildHouse({ ...st, id: 'school',      name: 'MONASTERY LIBRARY',      x: -14,   z: -51,   w: 13.0, d: 9.8,  h: 4.4, doorSide: 'S', lightType: 'none' });
    this._buildHouse({ ...st, id: 'apartments',  name: 'HOLLOWBONE CRYPT II',    x:  32,   z:  49,   w: 11.4, d: 9.6,  h: 4.2, doorSide: 'N', lightType: 'none' });

    this._buildHouse({ ...st, id: 'firestation', name: 'WEST WATCHMAUSOLEUM',    x: -76,   z: -26,   w: 12.2, d: 10.6, h: 4.4, doorSide: 'E', lightType: 'candle' });
    this._buildHouse({ ...st, id: 'lumbermill',  name: 'NORTH SEPULCHER',        x:  24,   z: -77,   w: 13.4, d: 10.4, h: 4.4, doorSide: 'S', lightType: 'none' });
    this._buildHouse({ ...wd, id: 'postoffice',  name: 'GRAVEYARD ARCHIVES',     x: -76,   z:  24,   w: 11.4, d: 9.8,  h: 3.9, doorSide: 'E', lightType: 'none' });
    this._buildHouse({ ...st, id: 'diner',       name: 'OLD PARISH HALL',        x:  76,   z: -24,   w: 11.8, d: 9.8,  h: 4.1, doorSide: 'W', lightType: 'warm' });
    this._buildHouse({ ...ct, id: 'waterworks',  name: 'WELLHOUSE & CISTERN',    x:  76,   z:  26,   w: 12.4, d: 10.4, h: 4.4, doorSide: 'W', lightType: 'none' });
    this._buildHouse({ ...st, id: 'funeralhome', name: 'GOTHIC FUNERAL PARLOR',  x: -24,   z: -77,   w: 12.0, d: 10.2, h: 4.5, doorSide: 'S', lightType: 'candle' });
    this._buildHouse({ ...wd, id: 'hardware',    name: 'COFFIN MAKER WORKSHOP',  x: -24,   z:  77,   w: 12.2, d: 10.0, h: 4.0, doorSide: 'N', lightType: 'none' });
    this._buildHouse({ ...st, id: 'busdepot',    name: 'HEARSE CARRIAGE BARN',   x:  24,   z:  77,   w: 13.0, d: 10.2, h: 4.4, doorSide: 'N', lightType: 'candle' });

    this._buildSubstationAndTower();

    // Jumpable Stone Sarcophagi, Tombstones, Twisted Dead Trees & Ghostly Cyan/Amber Grave Lanterns!
    const tombSpots = [
      [-4.2, -5.0], [4.2, -5.0], [-4.2, 16.0], [4.2, 16.0],
      [-21, -22], [21, 16], [-21, 36], [21, -40],
      [-60, -10], [60, 10], [-60, 42], [60, -42],
      [0, 56], [0, -56], [-42, -58], [42, 58]
    ];
    for (const [gx, gz] of tombSpots) {
      // Jumpable stone sarcophagus base (height 0.92m!) + headstone slab
      this._addBox(1.5, 0.92, 2.2, gx, 0.46, gz, this.mats.stone, true, true, true);
      this._addBox(1.1, 1.35, 0.24, gx, 0.68, gz - 1.0, this.mats.stone, false, true, true);
    }
    for (const [tx, tz] of [[-19, 0], [19, 0], [-60, -48], [60, 48], [-64, 62], [64, -62], [-96, -12], [96, 12]]) {
      this._buildOrganicTree(tx, tz, 1.25);
    }
    for (const [lx, lz] of [[0, -18], [0, 22], [-38, -38], [38, 38]]) {
      this._addVirtualLight(0x44d8ff, 2.1, 13, 1.8, lx, 2.8, lz);
    }
    this.sparkLight = this._addVirtualLight(0x55e0ff, 0, 14, 1.8, 0, 3.8, -18);
  }

  _buildNmoPickups() {
    const byId = {};
    for (const h of this.houses) byId[h.id] = h;
    const isShelter = this.mapId === 'nmo_shelter';
    const isCanals = this.mapId === 'nmo_canals';
    const isSubway = this.mapId === 'nmo_subway';
    const isAsylum = this.mapId === 'nmo_asylum';
    const isHospital = this.mapId === 'nmo_hospital';
    const isPrison = this.mapId === 'nmo_prison';
    const isDocks = this.mapId === 'nmo_docks';

    const addPk = (id, kind, houseId, offset, extra = {}) => {
      const h = byId[houseId];
      if (!h) return;
      const base = offset === 'table' ? h.tablePos.clone() : new THREE.Vector3(h.x + offset[0], offset[1], h.z + offset[2]);
      const mesh = this._createPickupVisual(extra.visual || kind, extra.weaponId, extra.backpackLevel || 2);
      mesh.position.copy(base);
      this.root.add(mesh);
      this.pickups.push({
        id, kind, weaponId: extra.weaponId || null,
        backpackLevel: extra.backpackLevel || 0,
        missionOnly: null,
        label: extra.label || kind.toUpperCase(),
        houseName: h.name, pos: base, mesh, collected: false, active: true
      });
    };

    // === CHAINED 7-STAGE NMRiH OBJECTIVE TOOLS & PARTS (Sectors 1 -> 2 -> 3 -> 4 -> 5) ===
    const t1Label = isShelter ? 'SECURITY OVERRIDE KEYCARD' : isCanals ? 'SLUICE VALVE WRENCH' : isSubway ? 'METRO MASTER KEYCARD' : isAsylum ? 'WARDEN MASTER KEYRING' : isHospital ? 'ER MASTER KEYCARD' : isPrison ? 'CELLBLOCK MASTER KEYS' : isDocks ? 'HARBOR GATE WRENCH' : 'HEAVY BOLT CUTTERS';
    const pLabel  = isShelter ? 'REACTOR FUSE PACK' : isCanals ? 'PUMP BATTERY PACK' : isSubway ? 'THIRD-RAIL POWER CELL' : isAsylum ? 'ASYLUM FUSE CARTRIDGE' : isHospital ? 'BACKUP BATTERY MODULE' : isPrison ? 'SUBSTATION BREAKER CORE' : isDocks ? 'MARINE DIESEL CAN' : 'GASOLINE CAN';
    const t2Label = isShelter ? 'SUB-LEVEL OVERRIDE MODULE' : isCanals ? 'HEAVY BOLT BREAKERS' : isSubway ? 'HYDRAULIC TUNNEL CUTTER' : isAsylum ? 'SURGICAL BOLT SHEARS' : isHospital ? 'HYDRAULIC JAWS OF LIFE' : isPrison ? 'HEAVY PRISON BOLT CUTTERS' : isDocks ? 'HYDRAULIC CARGO CUTTER' : 'HYDRAULIC BREACH JAWS';
    const bLabel  = (isShelter || isSubway || isPrison) ? 'ACETYLENE CUTTING TANK' : isCanals ? 'C4 DAM CHARGE' : isAsylum ? 'BREACHING CHARGE PACK' : isHospital ? 'THERMITE BREACH CHARGE' : isDocks ? 'C4 DEMOLITION PACK' : 'C4 DETONATOR CORE';

    addPk('nmo_tool_1', 'nmo_tool_1', 's1_w1', [1.8, 0.36, 1.8], {
      visual: (isShelter || isSubway || isAsylum || isHospital || isPrison) ? 'dogtag' : 'nmo_cutters',
      label: t1Label
    });
    addPk('nmo_part_1', 'nmo_part', 's2_w1', [1.8, 0.36, -1.8], {
      visual: (isShelter || isSubway || isCanals || isAsylum || isHospital || isPrison) ? 'fuse' : 'nmo_fuel',
      label: `${pLabel} #1`
    });
    addPk('nmo_part_2', 'nmo_part', 's2_e1', [-1.8, 0.36, 1.8], {
      visual: (isShelter || isSubway || isCanals || isAsylum || isHospital || isPrison) ? 'fuse' : 'nmo_fuel',
      label: `${pLabel} #2`
    });
    addPk('nmo_part_3', 'nmo_part', 's2_w2', [1.8, 0.36, 1.8], {
      visual: (isShelter || isSubway || isCanals || isAsylum || isHospital || isPrison) ? 'fuse' : 'nmo_fuel',
      label: `${pLabel} #3`
    });
    addPk('nmo_tool_2', 'nmo_tool_2', 's3_w1', [1.8, 0.36, 1.8], {
      visual: isShelter ? 'blackbox' : 'nmo_cutters',
      label: t2Label
    });
    addPk('nmo_breach_1', 'nmo_breach', 's4_w2', [1.8, 0.36, 1.8], {
      visual: (isShelter || isSubway || isPrison) ? 'nmo_welder' : 'blackbox',
      label: `${bLabel} #1`
    });
    addPk('nmo_breach_2', 'nmo_breach', 's4_e3', [-1.8, 0.36, -1.8], {
      visual: (isShelter || isSubway || isPrison) ? 'nmo_welder' : 'blackbox',
      label: `${bLabel} #2`
    });

    // === PROGRESSIVE SCAVENGEABLE ARSENAL ACROSS ALL 5 SECTORS + WIDE SIDE-WINGS ===
    addPk('nmo_wpn_axe',     'weapon', 's1_w1', 'table', { weaponId: 'fireaxe', label: 'HEAVY FIRE AXE' });
    addPk('nmo_wpn_shotgun', 'weapon', 's1_e1', 'table', { weaponId: 'shotgun', label: 'M870 PUMP SHOTGUN' });
    addPk('nmo_wpn_smg',     'weapon', 's1_w2', 'table', { weaponId: 'smg',     label: 'MP5A3 SMG' });
    addPk('nmo_wpn_rev',     'weapon', 's1_e2', 'table', { weaponId: 'revolver', label: '.357 PYTHON MAGNUM' });
    addPk('nmo_wpn_mach',    'weapon', 's1_ow', 'table', { weaponId: 'machete', label: 'KUKRI COMBAT MACHETE' });
    addPk('nmo_wpn_g19',     'weapon', 's1_oe', 'table', { weaponId: 'glock19', label: 'GLOCK 19 TACTICAL' });

    addPk('nmo_wpn_ump',     'weapon', 's2_w1', 'table', { weaponId: 'ump45',   label: 'UMP-45 TACTICAL SMG' });
    addPk('nmo_wpn_m4a1',    'weapon', 's2_w2', 'table', { weaponId: 'm4a1',    label: 'M4A1 SOPMOD CARBINE' });
    addPk('nmo_wpn_spas',    'weapon', 's2_e2', 'table', { weaponId: 'spas12',  label: 'SPAS-12 COMBAT SHOTGUN' });
    addPk('nmo_wpn_mp7',     'weapon', 's2_ow', 'table', { weaponId: 'mp7',     label: 'HK MP7A1 PDW' });
    addPk('nmo_wpn_usp45',   'weapon', 's1_e2', [-1.8, 0.36, -1.6], { weaponId: 'usp45',        label: 'HK USP .45 TACTICAL' });
    addPk('nmo_wpn_coach',   'weapon', 's2_e1', [ 1.8, 0.36, -1.6], { weaponId: 'doublebarrel', label: 'COACH 12G DOUBLE-BARREL' });
    addPk('nmo_wpn_aks74u',  'weapon', 's2_oe', 'table',            { weaponId: 'aks74u',       label: 'AKS-74U KRINKOV' });

    addPk('nmo_wpn_rifle',   'weapon', 's3_w1', 'table', { weaponId: 'rifle',   label: 'AK-74M CARBINE' });
    addPk('nmo_wpn_vector',  'weapon', 's3_e1', 'table', { weaponId: 'vector',  label: 'KRISS VECTOR .45' });
    addPk('nmo_wpn_deagle',  'weapon', 's3_w2', 'table', { weaponId: 'deagle',  label: 'DESERT EAGLE .50 AE' });
    addPk('nmo_wpn_p90',     'weapon', 's3_ow', 'table', { weaponId: 'p90',     label: 'FN P90 5.7MM PDW' });
    addPk('nmo_wpn_aa12',    'weapon', 's3_oe', 'table', { weaponId: 'aa12',    label: 'AA-12 AUTO SHOTGUN' });
    addPk('nmo_wpn_aug',     'weapon', 's3_e2', 'table', { weaponId: 'aug',     label: 'STEYR AUG A3 BULLPUP' });

    addPk('nmo_wpn_scar',    'weapon', 's4_w1', 'table', { weaponId: 'scar',    label: 'SCAR-H 7.62 BATTLE RIFLE' });
    addPk('nmo_wpn_m249',    'weapon', 's4_w2', 'table', { weaponId: 'm249',    label: 'M249 SAW LMG' });
    addPk('nmo_wpn_sniper',  'weapon', 's4_e2', 'table', { weaponId: 'sniper',  label: 'M24 HUNTING RIFLE' });
    addPk('nmo_wpn_rpk',     'weapon', 's4_ow', 'table', { weaponId: 'rpk',     label: 'RPK-74 SQUAD LMG' });
    addPk('nmo_wpn_mk14',    'weapon', 's4_e1', 'table', { weaponId: 'mk14',    label: 'MK 14 EBR 7.62 DMR' });

    addPk('nmo_wpn_barrett', 'weapon', 's5_w1', 'table', { weaponId: 'barrett', label: 'M82A1 .50 CAL SNIPER' });
    addPk('nmo_wpn_m249_5',  'weapon', 's5_e2', 'table', { weaponId: 'm249',    label: 'M249 SAW LMG' });
    addPk('nmo_wpn_aa12_5',  'weapon', 's5_ow', 'table', { weaponId: 'aa12',    label: 'AA-12 AUTO SHOTGUN' });
    addPk('nmo_wpn_m60_5',   'weapon', 's5_e1', 'table', { weaponId: 'm60',     label: 'M60E4 HEAVY MG' });

    // === LEVELED BACKPACK UPGRADES (Lv.2 -> Lv.3 -> Lv.4) ===
    addPk('nmo_bag_lv2', 'backpack', 's1_ow', [1.8, 0.34, -1.6], { backpackLevel: 2, label: 'LV.2 TACTICAL DAYPACK (18 SLOTS)' });
    addPk('nmo_bag_lv3', 'backpack', 's2_oe', [-1.8, 0.34, 1.6], { backpackLevel: 3, label: 'LV.3 MILITARY RUCKSACK (26 SLOTS)' });
    addPk('nmo_bag_lv4', 'backpack', 's4_oe', [-1.8, 0.34, 1.6], { backpackLevel: 4, label: 'LV.4 SPEC-OPS HEAVY PACK (36 SLOTS)' });

    // === AMMO CRATES & MEDKITS IN EVERY SECTOR ===
    addPk('nmo_ammo_1', 'ammo',   's1_w2', [1.8, 0.30, 1.6],  { label: 'AMMO CRATE' });
    addPk('nmo_med_1',  'medkit', 's1_e1', [-1.8, 0.28, 1.6], { label: 'FIELD MEDKIT (+55 HP)' });
    addPk('nmo_ammo_2', 'ammo',   's2_w2', [1.8, 0.30, 1.6],  { label: 'AMMO CRATE' });
    addPk('nmo_med_2',  'medkit', 's2_e1', 'table',           { label: 'PHARMACY MEDKIT + PILLS' });
    addPk('nmo_ammo_3', 'ammo',   's3_w2', [1.8, 0.30, 1.6],  { label: 'SECTOR 3 AMMO CRATE' });
    addPk('nmo_med_3',  'medkit', 's3_e1', [-1.8, 0.28, 1.6], { label: 'FIELD MEDKIT (+55 HP)' });
    addPk('nmo_ammo_4', 'ammo',   's4_w3', [1.8, 0.30, 1.6],  { label: 'SWAT AMMO CRATE' });
    addPk('nmo_med_4',  'medkit', 's4_e1', [-1.8, 0.28, 1.6], { label: 'FIELD MEDKIT (+55 HP)' });
    addPk('nmo_ammo_5', 'ammo',   's5_w1', [1.8, 0.30, 1.8],  { label: 'EVAC AMMO CRATE' });
    addPk('nmo_med_5',  'medkit', 's5_e1', [-1.8, 0.28, 1.8], { label: 'EVAC FIELD MEDKIT' });
  }

  _createPickupVisual(kind, weaponId) {
    const group = new THREE.Group();
    const gunMetal = this.mats.gunmetal;
    const woodStock = this.mats.darkWood;

    if (kind === 'weapon') {
      if (weaponId === 'revolver') {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.085, 0.046), this.mats.metalDark);
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.085, 10), this.mats.metalDark);
        cyl.rotation.z = Math.PI / 2; cyl.position.set(0.02, 0.01, 0);
        const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.052, 0.034), this.mats.metalDark);
        barrel.position.set(0.19, 0.022, 0);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.14, 0.044), woodStock);
        grip.position.set(-0.08, -0.09, 0); grip.rotation.z = -0.32;
        group.add(frame, cyl, barrel, grip);
      } else if (weaponId === 'shotgun') {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.92, 10), gunMetal);
        barrel.rotation.z = Math.PI / 2;
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.11, 0.07), woodStock);
        stock.position.set(-0.42, -0.05, 0);
        const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 10), woodStock);
        pump.rotation.z = Math.PI / 2; pump.position.set(0.14, -0.04, 0);
        group.add(barrel, stock, pump);
      } else if (weaponId === 'spas12') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.072), gunMetal);
        const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.068, 0.058), this.mats.metalDark);
        shroud.position.set(0.34, 0.02, 0);
        const foldStock = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.032, 0.052), this.mats.metalDark);
        foldStock.position.set(-0.04, 0.095, 0);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.14, 0.05), gunMetal);
        grip.position.set(-0.20, -0.09, 0); grip.rotation.z = -0.25;
        group.add(body, shroud, foldStock, grip);
      } else if (weaponId === 'smg') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.075), gunMetal);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 10), gunMetal);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.3, 0.02, 0);
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.22, 0.048), gunMetal);
        mag.position.set(0.08, -0.14, 0); mag.rotation.z = 0.22;
        group.add(body, barrel, mag);
      } else if (weaponId === 'rifle') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.11, 0.075), gunMetal);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.44, 10), gunMetal);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.44, 0.02, 0);
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.068), woodStock);
        stock.position.set(-0.38, -0.04, 0);
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.24, 0.048), woodStock);
        mag.position.set(0.08, -0.14, 0); mag.rotation.z = 0.25;
        group.add(body, barrel, stock, mag);
      } else if (weaponId === 'm4a1') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.115, 0.072), gunMetal);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.072, 0.068), this.mats.metalDark);
        rail.position.set(0.32, 0.015, 0);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 10), gunMetal);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.56, 0.018, 0);
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.065), gunMetal);
        stock.position.set(-0.34, -0.01, 0);
        const holo = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.056), gunMetal);
        holo.position.set(0.02, 0.095, 0);
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.21, 0.044), this.mats.metalDark);
        mag.position.set(0.08, -0.14, 0); mag.rotation.z = 0.18;
        group.add(body, rail, barrel, stock, holo, mag);
      } else if (weaponId === 'm249') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.105), gunMetal);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.48, 10), this.mats.metalDark);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.50, 0.03, 0);
        const drum = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.19, 0.14), this.mats.containerOlive);
        drum.position.set(0.06, -0.14, 0.02);
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.12, 0.075), gunMetal);
        stock.position.set(-0.42, -0.02, 0);
        group.add(body, barrel, drum, stock);
      } else if (weaponId === 'sniper') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.095, 0.075), woodStock);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.66, 10), gunMetal);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.54, 0.04, 0);
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.34, 10), gunMetal);
        scope.rotation.z = Math.PI / 2; scope.position.set(0.04, 0.12, 0);
        group.add(body, barrel, scope);
      } else if (weaponId === 'fireaxe') {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.92, 8), woodStock);
        handle.rotation.z = Math.PI / 2;
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.036), this.mats.containerRed);
        head.position.set(0.36, -0.05, 0);
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.02), this.mats.metalDark);
        edge.position.set(0.36, -0.17, 0);
        group.add(handle, head, edge);
      } else if (weaponId === 'deagle') {
        const slide = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.072, 0.046), this.mats.metalDark);
        slide.position.set(0.04, 0.025, 0);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.14, 0.044), gunMetal);
        grip.position.set(-0.07, -0.075, 0); grip.rotation.z = -0.24;
        group.add(slide, grip);
      } else if (weaponId === 'ump45') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.072), gunMetal);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.24, 10), this.mats.metalDark);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.32, 0.02, 0);
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.25, 0.042), this.mats.metalDark);
        mag.position.set(0.08, -0.16, 0);
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.05), gunMetal);
        stock.position.set(-0.34, 0.0, 0);
        group.add(body, barrel, mag, stock);
      } else if (weaponId === 'vector') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.068), gunMetal);
        const snout = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.064), this.mats.metalDark);
        snout.position.set(0.18, -0.03, 0);
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.28, 0.036), this.mats.metalDark);
        mag.position.set(0.14, -0.18, 0); mag.rotation.z = 0.25;
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8), this.mats.metalDark);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.34, 0.02, 0);
        group.add(body, snout, mag, barrel);
      } else if (weaponId === 'scar') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.125, 0.078), this.mats.containerOchre);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.42, 10), gunMetal);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.46, 0.02, 0);
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.068), this.mats.containerOchre);
        stock.position.set(-0.40, -0.01, 0);
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.20, 0.046), gunMetal);
        mag.position.set(0.08, -0.14, 0);
        const optic = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.22, 8), gunMetal);
        optic.rotation.z = Math.PI / 2; optic.position.set(0.02, 0.105, 0);
        group.add(body, barrel, stock, mag, optic);
      } else if (weaponId === 'barrett') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.095), gunMetal);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.78, 10), this.mats.metalDark);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.70, 0.02, 0);
        const brake = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.085, 0.12), this.mats.metalDark);
        brake.position.set(1.10, 0.02, 0);
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.062), this.mats.metalDark);
        mag.position.set(0.10, -0.15, 0);
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.42, 10), gunMetal);
        scope.rotation.z = Math.PI / 2; scope.position.set(0.04, 0.14, 0);
        group.add(body, barrel, brake, mag, scope);
      } else if (weaponId === 'machete') {
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.18, 8), this.mats.metalDark);
        grip.rotation.z = Math.PI / 2; grip.position.set(-0.20, 0, 0);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.012), this.mats.pkDogtag);
        blade.position.set(0.12, 0.015, 0);
        group.add(grip, blade);
      } else if (weaponId === 'glock19' || weaponId === 'pistol') {
        const slide = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.04), gunMetal);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.036), this.mats.metalDark);
        grip.position.set(-0.08, -0.07, 0); grip.rotation.z = 0.2;
        group.add(slide, grip);
      } else if (weaponId === 'mp7' || weaponId === 'p90') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.065), this.mats.metalDark);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 8), gunMetal);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.30, 0.01, 0);
        const topMag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.05), weaponId === 'p90' ? this.mats.pkAmmoStripe : gunMetal);
        topMag.position.set(0, weaponId === 'p90' ? 0.07 : -0.10, 0);
        group.add(body, barrel, topMag);
      } else if (weaponId === 'aa12' || weaponId === 'rpk') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.08), weaponId === 'rpk' ? woodStock : this.mats.metalDark);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.44, 8), gunMetal);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.50, 0.02, 0);
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.075, 12), this.mats.metalDark);
        drum.rotation.x = Math.PI / 2; drum.position.set(0.06, -0.12, 0);
        group.add(body, barrel, drum);
      } else if (weaponId === 'usp45') {
        const slide = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.044), gunMetal);
        const supp = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8), this.mats.metalDark);
        supp.rotation.z = Math.PI / 2; supp.position.set(0.24, 0.012, 0);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.13, 0.040), this.mats.metalDark);
        grip.position.set(-0.08, -0.075, 0); grip.rotation.z = 0.2;
        group.add(slide, supp, grip);
      } else if (weaponId === 'doublebarrel') {
        const bL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.86, 8), gunMetal);
        bL.rotation.z = Math.PI / 2; bL.position.set(0.20, 0.02, -0.026);
        const bR = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.86, 8), gunMetal);
        bR.rotation.z = Math.PI / 2; bR.position.set(0.20, 0.02, 0.026);
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.075), woodStock);
        stock.position.set(-0.34, -0.04, 0);
        group.add(bL, bR, stock);
      } else if (weaponId === 'aks74u') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.11, 0.068), gunMetal);
        const hand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.068), woodStock);
        hand.position.set(0.24, 0.0, 0);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8), this.mats.metalDark);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.38, 0.02, 0);
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.24, 0.045), this.mats.containerOchre);
        mag.position.set(0.08, -0.14, 0); mag.rotation.z = 0.26;
        group.add(body, hand, barrel, mag);
      } else if (weaponId === 'aug') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.135, 0.072), this.mats.containerOlive);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 8), gunMetal);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.48, 0.025, 0);
        const optic = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 8), this.mats.metalDark);
        optic.rotation.z = Math.PI / 2; optic.position.set(0.04, 0.115, 0);
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.20, 0.044), this.mats.metalDark);
        mag.position.set(-0.20, -0.13, 0);
        group.add(body, barrel, optic, mag);
      } else if (weaponId === 'mk14') {
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.11, 0.072), this.mats.metalDark);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.52, 8), gunMetal);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.54, 0.025, 0);
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.034, 0.32, 8), gunMetal);
        scope.rotation.z = Math.PI / 2; scope.position.set(0.02, 0.11, 0);
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.19, 0.046), gunMetal);
        mag.position.set(0.10, -0.13, 0);
        group.add(chassis, barrel, scope, mag);
      } else if (weaponId === 'm60') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.155, 0.11), this.mats.metalDark);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.56, 8), gunMetal);
        barrel.rotation.z = Math.PI / 2; barrel.position.set(0.58, 0.03, 0);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.15), this.mats.containerOlive);
        box.position.set(0.06, -0.14, 0.04);
        group.add(body, barrel, box);
      }
    } else if (kind === 'backpack') {
      const lv = arguments[2] || 2;
      const bodyMat = lv >= 4 ? this.mats.containerOchre : lv === 3 ? this.mats.containerOlive : this.mats.containerBlue;
      const stripeMat = lv >= 4 ? this.mats.pkAmmoStripe : lv === 3 ? this.mats.pkCross : this.mats.pkFuse;
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.46, 0.22), bodyMat);
      pack.position.y = 0.18;
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.08), this.mats.metalDark);
      pocket.position.set(0, 0.10, 0.14);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.055, 0.23), stripeMat);
      stripe.position.y = 0.28;
      group.add(pack, pocket, stripe);
    } else if (kind === 'ammo') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.22), this.mats.pkAmmo);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.045, 0.23), this.mats.pkAmmoStripe);
      group.add(box, stripe);
    } else if (kind === 'medkit' || kind === 'bandage' || kind === 'pills') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.26), this.mats.pkMed);
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.045), this.mats.pkCross);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.15), this.mats.pkCross);
      c1.position.y = 0.09; c2.position.y = 0.09;
      group.add(box, c1, c2);
    } else if (kind === 'fuse') {
      const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.38, 10), this.mats.pkFuse);
      group.add(cell);
    } else if (kind === 'dogtag') {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.28), this.mats.pkDogtag);
      group.add(plate);
    } else if (kind === 'relic') {
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), this.mats.pkRelic);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.16, 8), this.mats.stone);
      base.position.y = -0.14;
      group.add(skull, base);
    } else if (kind === 'blackbox') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.26), this.mats.pkBlackbox);
      group.add(box);
    } else if (kind === 'nmo_cutters') {
      // Heavy Bolt Cutters (red insulated handles + steel cutting jaws!)
      const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.42, 6), this.mats.containerRed);
      h1.rotation.z = 0.22; h1.position.set(-0.06, 0.05, 0);
      const h2 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.42, 6), this.mats.containerRed);
      h2.rotation.z = -0.22; h2.position.set(0.06, 0.05, 0);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.04), this.mats.metalDark);
      jaw.position.set(0, 0.26, 0);
      group.add(h1, h2, jaw);
    } else if (kind === 'nmo_fuel') {
      // Bright Red Jerrycan / Gasoline Can
      const can = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.16), this.mats.containerRed);
      can.position.y = 0.10;
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.14, 6), this.mats.pkAmmoStripe);
      spout.rotation.z = -0.45; spout.position.set(0.12, 0.30, 0);
      group.add(can, spout);
    } else if (kind === 'nmo_welder') {
      // Acetylene Welding Tank + Brass Torch Nozzle
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.44, 10), this.mats.pkFuse);
      tank.position.y = 0.14;
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.22, 6), this.mats.pkAmmoStripe);
      nozzle.rotation.z = -0.65; nozzle.position.set(0.11, 0.34, 0);
      group.add(tank, nozzle);
    }

    const haloColor =
      kind === 'backpack' ? 0xffd166 :
      kind === 'fuse' || kind === 'nmo_welder' ? 0x38d9ff :
      kind === 'dogtag' ? 0x90d8ff :
      kind === 'relic' || kind === 'nmo_fuel' ? 0xff4028 :
      kind === 'blackbox' || kind === 'nmo_cutters' ? 0xffa828 :
      kind === 'medkit' || kind === 'bandage' || kind === 'pills' ? 0x44ff77 :
      kind === 'ammo' ? 0xffb844 : 0xffe49c;
    if (!this._haloMats[haloColor]) {
      this._haloMats[haloColor] = new THREE.MeshBasicMaterial({ color: haloColor, transparent: true, opacity: 0.32 });
    }
    const halo = new THREE.Mesh(this._haloGeo, this._haloMats[haloColor]);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.05;
    group.add(halo);
    return group;
  }

  spawnDroppedPickup(kind, x, y, z, extra = {}) {
    const id = 'drop_' + Date.now() + '_' + Math.floor(Math.random() * 9999);
    const floorY = typeof this.getSupportY === 'function' ? this.getSupportY(x, z, y, 0.25) : this.getGroundY(x, z);
    const base = new THREE.Vector3(x, floorY + 0.28, z);
    const mesh = this._createPickupVisual(kind, extra.weaponId, extra.backpackLevel || 2);
    mesh.position.copy(base);
    this.root.add(mesh);
    const pk = {
      id, kind,
      weaponId: extra.weaponId || null,
      backpackLevel: extra.backpackLevel || 0,
      missionOnly: null,
      label: extra.label || kind.toUpperCase(),
      houseName: 'Dropped Gear',
      pos: base, mesh, collected: false, active: true
    };
    this.pickups.push(pk);
    return pk;
  }

  _buildPickups() {
    const byId = {};
    for (const h of this.houses) byId[h.id] = h;

    const addPickup = (id, kind, houseId, offset, extra = {}) => {
      const h = byId[houseId];
      if (!h) return;
      const base = offset === 'table' ? h.tablePos.clone() : new THREE.Vector3(h.x + offset[0], offset[1], h.z + offset[2]);
      const mesh = this._createPickupVisual(kind, extra.weaponId, extra.backpackLevel || 2);
      mesh.position.copy(base);
      this.root.add(mesh);
      this.pickups.push({
        id, kind, weaponId: extra.weaponId || null,
        backpackLevel: extra.backpackLevel || 0,
        missionOnly: extra.missionOnly || null,
        label: extra.label || kind.toUpperCase(),
        houseName: h.name, pos: base, mesh, collected: false, active: true
      });
    };

    // ALL 20 SCAVENGEABLE WEAPONS DISTRIBUTED ACROSS ALL 37 BUILDINGS (All 7 Huge Maps!)
    addPickup('wpn_smg_cottage', 'weapon', 'cottage', 'table', { weaponId: 'smg', label: 'MP5A3 SMG' });
    addPickup('wpn_shotgun_millers', 'weapon', 'millers', 'table', { weaponId: 'shotgun', label: 'M870 PUMP SHOTGUN' });
    addPickup('wpn_m4a1_store', 'weapon', 'store', 'table', { weaponId: 'm4a1', label: 'M4A1 SOPMOD CARBINE' });
    addPickup('wpn_fireaxe_cabin', 'weapon', 'cabin', 'table', { weaponId: 'fireaxe', label: 'HEAVY FIRE AXE' });
    addPickup('wpn_revolver_red', 'weapon', 'redshack', 'table', { weaponId: 'revolver', label: '.357 PYTHON MAGNUM' });
    addPickup('wpn_spas12_se', 'weapon', 'se_house', 'table', { weaponId: 'spas12', label: 'SPAS-12 COMBAT SHOTGUN' });
    addPickup('wpn_rifle_barn', 'weapon', 'barn', 'table', { weaponId: 'rifle', label: 'AK-74M CARBINE' });
    addPickup('wpn_m249_chapel', 'weapon', 'chapel', 'table', { weaponId: 'm249', label: 'M249 SAW LMG' });
    addPickup('wpn_vector_motel', 'weapon', 'motel', 'table', { weaponId: 'vector', label: 'KRISS VECTOR .45' });
    addPickup('wpn_scar_precinct', 'weapon', 'precinct', 'table', { weaponId: 'scar', label: 'SCAR-H 7.62 BATTLE RIFLE' });
    addPickup('wpn_m249_warehouse', 'weapon', 'warehouse', 'table', { weaponId: 'm249', label: 'M249 SAW LMG' });
    addPickup('wpn_sniper_school', 'weapon', 'school', 'table', { weaponId: 'sniper', label: 'M24 HUNTING RIFLE' });
    addPickup('wpn_deagle_garage', 'weapon', 'garage', 'table', { weaponId: 'deagle', label: 'DESERT EAGLE .50 AE' });
    addPickup('wpn_ump45_apartments', 'weapon', 'apartments', 'table', { weaponId: 'ump45', label: 'UMP-45 TACTICAL SMG' });
    // 6 BRAND-NEW v3.5.0 WEAPONS distributed across Core, Outer & Canal Headhouses!
    addPickup('wpn_machete_clinic', 'weapon', 'clinic', 'table', { weaponId: 'machete', label: 'KUKRI COMBAT MACHETE' });
    addPickup('wpn_glock19_safe',   'weapon', 'safehouse', 'table', { weaponId: 'glock19', label: 'GLOCK 19 TACTICAL' });
    addPickup('wpn_mp7_pharm',      'weapon', 'pharmacy', 'table', { weaponId: 'mp7', label: 'HK MP7A1 PDW' });
    addPickup('wpn_p90_headn',      'weapon', 'head_n', 'table', { weaponId: 'p90', label: 'FN P90 5.7MM PDW' });
    addPickup('wpn_aa12_headw',     'weapon', 'head_w', 'table', { weaponId: 'aa12', label: 'AA-12 AUTO SHOTGUN' });
    addPickup('wpn_rpk_heade',      'weapon', 'head_e', 'table', { weaponId: 'rpk', label: 'RPK-74 SQUAD LMG' });
    addPickup('wpn_aa12_heads',     'weapon', 'head_s', 'table', { weaponId: 'aa12', label: 'AA-12 AUTO SHOTGUN' });

    // High-tier weapons rewarding exploration of the 8 Expanded Outer District Buildings!
    addPickup('wpn_fireaxe_fire', 'weapon', 'firestation', 'table', { weaponId: 'fireaxe', label: 'HEAVY FIRE AXE' });
    addPickup('wpn_scar_lumber', 'weapon', 'lumbermill', 'table', { weaponId: 'scar', label: 'SCAR-H 7.62 BATTLE RIFLE' });
    addPickup('wpn_deagle_post', 'weapon', 'postoffice', 'table', { weaponId: 'deagle', label: 'DESERT EAGLE .50 AE' });
    addPickup('wpn_ump45_diner', 'weapon', 'diner', 'table', { weaponId: 'ump45', label: 'UMP-45 TACTICAL SMG' });
    addPickup('wpn_barrett_water', 'weapon', 'waterworks', 'table', { weaponId: 'barrett', label: 'M82A1 .50 CAL SNIPER' });
    addPickup('wpn_barrett_funeral', 'weapon', 'funeralhome', 'table', { weaponId: 'barrett', label: 'M82A1 .50 CAL SNIPER' });
    addPickup('wpn_spas12_hardware', 'weapon', 'hardware', 'table', { weaponId: 'spas12', label: 'SPAS-12 COMBAT SHOTGUN' });
    addPickup('wpn_vector_bus', 'weapon', 'busdepot', 'table', { weaponId: 'vector', label: 'KRISS VECTOR .45' });

    // Extra high-tier weapons across the 8 Far-Outer District Buildings
    addPickup('wpn_m249_farnw',    'weapon', 'far_nw', 'table', { weaponId: 'm249',    label: 'M249 SAW LMG' });
    addPickup('wpn_barrett_farne', 'weapon', 'far_ne', 'table', { weaponId: 'barrett', label: 'M82A1 .50 CAL SNIPER' });
    addPickup('wpn_rpk_farse',     'weapon', 'far_se', 'table', { weaponId: 'rpk',     label: 'RPK-74 SQUAD LMG' });
    addPickup('wpn_p90_farsw',     'weapon', 'far_sw', 'table', { weaponId: 'p90',     label: 'FN P90 5.7MM PDW' });
    addPickup('wpn_aa12_farn',     'weapon', 'far_n',  'table', { weaponId: 'aa12',    label: 'AA-12 AUTO SHOTGUN' });
    addPickup('wpn_mp7_fare',      'weapon', 'far_e',  'table', { weaponId: 'mp7',     label: 'HK MP7A1 PDW' });
    addPickup('wpn_m4a1_fars',     'weapon', 'far_s',  'table', { weaponId: 'm4a1',    label: 'M4A1 SOPMOD CARBINE' });
    addPickup('wpn_sniper_farw',   'weapon', 'far_w',  'table', { weaponId: 'sniper',  label: 'M24 HUNTING RIFLE' });

    // 6 BRAND-NEW v3.8.0 FIREARMS + OUTER-PERIMETER ARSENAL (348m x 348m Expanded Maps!)
    addPickup('wpn_usp45_outn1',   'weapon', 'out_n1', 'table', { weaponId: 'usp45',        label: 'HK USP .45 TACTICAL' });
    addPickup('wpn_coach_outw1',   'weapon', 'out_w1', 'table', { weaponId: 'doublebarrel', label: 'COACH 12G DOUBLE-BARREL' });
    addPickup('wpn_aks_outn2',     'weapon', 'out_n2', 'table', { weaponId: 'aks74u',       label: 'AKS-74U KRINKOV' });
    addPickup('wpn_aug_oute1',     'weapon', 'out_e1', 'table', { weaponId: 'aug',          label: 'STEYR AUG A3 BULLPUP' });
    addPickup('wpn_mk14_outne',    'weapon', 'out_ne', 'table', { weaponId: 'mk14',         label: 'MK 14 EBR 7.62 DMR' });
    addPickup('wpn_m60_outnw',     'weapon', 'out_nw', 'table', { weaponId: 'm60',          label: 'M60E4 HEAVY MG' });
    addPickup('wpn_usp45_outs1',   'weapon', 'out_s1', 'table', { weaponId: 'usp45',        label: 'HK USP .45 TACTICAL' });
    addPickup('wpn_coach_oute2',   'weapon', 'out_e2', 'table', { weaponId: 'doublebarrel', label: 'COACH 12G DOUBLE-BARREL' });
    addPickup('wpn_aks_outs2',     'weapon', 'out_s2', 'table', { weaponId: 'aks74u',       label: 'AKS-74U KRINKOV' });
    addPickup('wpn_aug_outw2',     'weapon', 'out_w2', 'table', { weaponId: 'aug',          label: 'STEYR AUG A3 BULLPUP' });
    addPickup('wpn_mk14_outsw',    'weapon', 'out_sw', 'table', { weaponId: 'mk14',         label: 'MK 14 EBR 7.62 DMR' });
    addPickup('wpn_m60_outse',     'weapon', 'out_se', 'table', { weaponId: 'm60',          label: 'M60E4 HEAVY MG' });
    addPickup('wpn_aug_oute3',     'weapon', 'out_e3', 'table', { weaponId: 'aug',          label: 'STEYR AUG A3 BULLPUP' });
    addPickup('wpn_mk14_outw3',    'weapon', 'out_w3', 'table', { weaponId: 'mk14',         label: 'MK 14 EBR 7.62 DMR' });
    // Also place 2 of the new firearms near inner town so players can test them early
    addPickup('wpn_usp45_inn',     'weapon', 'cottage', [2.0, 0.36, -1.6], { weaponId: 'usp45', label: 'HK USP .45 TACTICAL' });
    addPickup('wpn_coach_inn',     'weapon', 'barn',    [-2.4, 0.36, 1.8], { weaponId: 'doublebarrel', label: 'COACH 12G DOUBLE-BARREL' });

    // === LEVELED BACKPACK UPGRADES ACROSS INNER, MID, OUTER & UNDERGROUND ZONES ===
    addPickup('bag_lv2_cottage',   'backpack', 'cottage',    [-2.0, 0.34, 1.8], { backpackLevel: 2, label: 'LV.2 TACTICAL DAYPACK (18 SLOTS)' });
    addPickup('bag_lv2_store',     'backpack', 'store',      [ 2.0, 0.34, 1.8], { backpackLevel: 2, label: 'LV.2 TACTICAL DAYPACK (18 SLOTS)' });
    addPickup('bag_lv3_precinct',  'backpack', 'precinct',   [-2.2, 0.34, 1.8], { backpackLevel: 3, label: 'LV.3 MILITARY RUCKSACK (26 SLOTS)' });
    addPickup('bag_lv3_warehouse', 'backpack', 'warehouse',  [ 2.2, 0.34, 1.8], { backpackLevel: 3, label: 'LV.3 MILITARY RUCKSACK (26 SLOTS)' });
    addPickup('bag_lv4_farne',     'backpack', 'far_ne',     [-2.2, 0.34, 1.8], { backpackLevel: 4, label: 'LV.4 SPEC-OPS HEAVY PACK (36 SLOTS)' });
    addPickup('bag_lv4_outnw',     'backpack', 'out_nw',     [-2.2, 0.34, 1.8], { backpackLevel: 4, label: 'LV.4 SPEC-OPS HEAVY PACK (36 SLOTS)' });

    // Bonus Underground Subway, Sewer Catacombs & Flooded Canal supply caches (rewards exploring below ground!)
    const addWorldPickup = (id, kind, x, y, z, label, extra = {}) => {
      const base = new THREE.Vector3(x, y, z);
      const mesh = this._createPickupVisual(kind, extra.weaponId, extra.backpackLevel || 2);
      mesh.position.copy(base);
      this.root.add(mesh);
      this.pickups.push({
        id, kind, weaponId: extra.weaponId || null,
        backpackLevel: extra.backpackLevel || 0,
        missionOnly: extra.missionOnly || null,
        label, houseName: extra.zoneName || 'Underground',
        pos: base, mesh, collected: false, active: true
      });
    };
    addWorldPickup('bag_lv4_sub_w', 'backpack', -135, -3.1, 12, 'LV.4 SPEC-OPS HEAVY PACK (36 SLOTS)', { backpackLevel: 4, zoneName: 'West Subway Tunnel' });
    addWorldPickup('wpn_canal_n_m60', 'weapon', 0, -2.9, -135, 'M60E4 HEAVY MG', { weaponId: 'm60', zoneName: 'North Flooded Canal' });
    addWorldPickup('ammo_canal_n', 'ammo', -26, -2.9, -136, 'AMMO CRATE', { zoneName: 'North Flooded Canal' });
    addWorldPickup('med_canal_s', 'medkit', 0, -2.9, 136, 'TRAUMA MEDKIT', { zoneName: 'South Flooded Canal' });
    addWorldPickup('wpn_sub_w_barrett', 'weapon', -135, -3.1, 0, 'M82A1 .50 CAL SNIPER', { weaponId: 'barrett', zoneName: 'West Subway Tunnel' });
    addWorldPickup('ammo_sub_w', 'ammo', -136, -3.1, -30, 'AMMO CRATE', { zoneName: 'West Subway Tunnel' });
    addWorldPickup('wpn_sewer_e_spas', 'weapon', 135, -3.1, 0, 'SPAS-12 COMBAT SHOTGUN', { weaponId: 'spas12', zoneName: 'East Sewer Catacombs' });
    addWorldPickup('med_sewer_e', 'medkit', 136, -3.1, 30, 'TRAUMA MEDKIT', { zoneName: 'East Sewer Catacombs' });

    // AMMO & MEDKITS across Inner, Mid, Outer, Far-Outer & Forest Outpost Sectors
    addPickup('ammo_store', 'ammo', 'store', [-2.2, 0.3, -1.8], { label: 'AMMO CRATE' });
    addPickup('ammo_barn', 'ammo', 'barn', [2.6, 0.3, 1.8], { label: 'AMMO CRATE' });
    addPickup('ammo_se', 'ammo', 'se_house', [-2.0, 0.3, 1.6], { label: 'AMMO CRATE' });
    addPickup('ammo_clinic', 'ammo', 'clinic', [-2.2, 0.3, 1.8], { label: 'AMMO CRATE' });
    addPickup('ammo_precinct', 'ammo', 'precinct', [-2.6, 0.3, -2.0], { label: 'POLICE AMMO CRATE' });
    addPickup('ammo_warehouse', 'ammo', 'warehouse', [2.8, 0.3, -2.2], { label: 'QUARANTINE AMMO CRATE' });
    addPickup('ammo_safehouse', 'ammo', 'safehouse', [-2.2, 0.3, 1.8], { label: 'SAFEHOUSE AMMO' });
    addPickup('ammo_fire', 'ammo', 'firestation', [-2.4, 0.3, 2.0], { label: 'OUTER AMMO CRATE' });
    addPickup('ammo_lumber', 'ammo', 'lumbermill', [2.8, 0.3, -1.8], { label: 'OUTER AMMO CRATE' });
    addPickup('ammo_water', 'ammo', 'waterworks', [-2.4, 0.3, -2.0], { label: 'OUTER AMMO CRATE' });
    addPickup('ammo_bus', 'ammo', 'busdepot', [-2.6, 0.3, 1.8], { label: 'OUTER AMMO CRATE' });
    addPickup('ammo_farnw', 'ammo', 'far_nw', [-2.4, 0.3, -1.8], { label: 'FAR-OUTER AMMO CRATE' });
    addPickup('ammo_farne', 'ammo', 'far_ne', [2.4, 0.3, -1.8], { label: 'FAR-OUTER AMMO CRATE' });
    addPickup('ammo_farse', 'ammo', 'far_se', [2.4, 0.3, 1.8], { label: 'FAR-OUTER AMMO CRATE' });
    addPickup('ammo_farsw', 'ammo', 'far_sw', [-2.4, 0.3, 1.8], { label: 'FAR-OUTER AMMO CRATE' });
    addPickup('ammo_outn1', 'ammo', 'out_n1', [-2.2, 0.3, -1.6], { label: 'OUTPOST AMMO CRATE' });
    addPickup('ammo_oute1', 'ammo', 'out_e1', [2.2, 0.3, -1.6], { label: 'OUTPOST AMMO CRATE' });
    addPickup('ammo_outs1', 'ammo', 'out_s1', [-2.2, 0.3, 1.6], { label: 'OUTPOST AMMO CRATE' });
    addPickup('ammo_outw1', 'ammo', 'out_w1', [2.2, 0.3, 1.6], { label: 'OUTPOST AMMO CRATE' });
    addPickup('ammo_outse', 'ammo', 'out_se', [-2.2, 0.3, -1.6], { label: 'OUTPOST AMMO CRATE' });

    addPickup('med_millers', 'medkit', 'millers', [-2.0, 0.28, 1.8], { label: 'FIELD MEDKIT (+55 HP)' });
    addPickup('med_clinic', 'medkit', 'clinic', 'table', { label: 'FIELD MEDKIT (+55 HP)' });
    addPickup('med_chapel', 'medkit', 'chapel', [-2.4, 0.28, -2.8], { label: 'FIELD MEDKIT (+55 HP)' });
    addPickup('med_cabin', 'medkit', 'cabin', [1.8, 0.28, -1.5], { label: 'FIELD MEDKIT (+55 HP)' });
    addPickup('med_pharmacy', 'medkit', 'pharmacy', 'table', { label: 'PHARMACY MEDKIT + PILLS' });
    addPickup('med_safehouse', 'medkit', 'safehouse', 'table', { label: 'SAFEHOUSE MEDKIT + BANDAGES' });
    addPickup('med_motel', 'medkit', 'motel', [2.2, 0.28, -1.8], { label: 'FIELD MEDKIT (+55 HP)' });
    addPickup('med_diner', 'medkit', 'diner', [-2.2, 0.28, 1.8], { label: 'FIELD MEDKIT (+55 HP)' });
    addPickup('med_post', 'medkit', 'postoffice', [2.0, 0.28, -1.8], { label: 'FIELD MEDKIT (+55 HP)' });
    addPickup('med_hardware', 'medkit', 'hardware', [2.2, 0.28, 1.6], { label: 'FIELD MEDKIT (+55 HP)' });
    addPickup('med_farn', 'medkit', 'far_n', [-2.4, 0.28, -1.8], { label: 'FIELD MEDKIT (+55 HP)' });
    addPickup('med_fare', 'medkit', 'far_e', [2.4, 0.28, 1.8], { label: 'FIELD MEDKIT (+55 HP)' });
    addPickup('med_fars', 'medkit', 'far_s', [2.4, 0.28, -1.8], { label: 'FIELD MEDKIT (+55 HP)' });
    addPickup('med_farw', 'medkit', 'far_w', [-2.4, 0.28, 1.8], { label: 'FIELD MEDKIT (+55 HP)' });
    addPickup('med_outn2', 'medkit', 'out_n2', [-2.2, 0.28, 1.6], { label: 'OUTPOST MEDKIT (+55 HP)' });
    addPickup('med_oute2', 'medkit', 'out_e2', [2.2, 0.28, -1.6], { label: 'OUTPOST MEDKIT (+55 HP)' });
    addPickup('med_outs2', 'medkit', 'out_s2', [2.2, 0.28, 1.6], { label: 'OUTPOST MEDKIT (+55 HP)' });
    addPickup('med_outw2', 'medkit', 'out_w2', [-2.2, 0.28, -1.6], { label: 'OUTPOST MEDKIT (+55 HP)' });

    // CH.1 — BLACKOUT PROTOCOL: 10 FUSE CELLS (Inner + Mid + Far-Outer + Outer Forest Outposts!)
    addPickup('fuse_1', 'fuse', 'cottage', [-2.0, 0.42, 1.8], { label: 'HIGH-VOLTAGE FUSE CELL', missionOnly: 'blackout_protocol' });
    addPickup('fuse_2', 'fuse', 'clinic', [2.2, 0.42, -1.6], { label: 'HIGH-VOLTAGE FUSE CELL', missionOnly: 'blackout_protocol' });
    addPickup('fuse_3', 'fuse', 'redshack', [1.6, 0.42, 1.5], { label: 'HIGH-VOLTAGE FUSE CELL', missionOnly: 'blackout_protocol' });
    addPickup('fuse_4', 'fuse', 'firestation', [2.2, 0.42, -1.8], { label: 'HIGH-VOLTAGE FUSE CELL', missionOnly: 'blackout_protocol' });
    addPickup('fuse_5', 'fuse', 'waterworks', [-2.0, 0.42, 2.0], { label: 'HIGH-VOLTAGE FUSE CELL', missionOnly: 'blackout_protocol' });
    addPickup('fuse_6', 'fuse', 'far_nw', [2.2, 0.42, 1.8], { label: 'HIGH-VOLTAGE FUSE CELL', missionOnly: 'blackout_protocol' });
    addPickup('fuse_7', 'fuse', 'far_ne', [-2.2, 0.42, 1.8], { label: 'HIGH-VOLTAGE FUSE CELL', missionOnly: 'blackout_protocol' });
    addPickup('fuse_8', 'fuse', 'far_s', [-2.2, 0.42, 1.8], { label: 'HIGH-VOLTAGE FUSE CELL', missionOnly: 'blackout_protocol' });
    addPickup('fuse_9', 'fuse', 'out_e1', [-2.0, 0.42, 1.6], { label: 'HIGH-VOLTAGE FUSE CELL', missionOnly: 'blackout_protocol' });
    addPickup('fuse_10', 'fuse', 'out_w2', [2.0, 0.42, 1.6], { label: 'HIGH-VOLTAGE FUSE CELL', missionOnly: 'blackout_protocol' });

    // CH.2 — MISSING IN THE DARK: 16 FALLEN SQUAD DOG TAGS
    addPickup('tag_1', 'dogtag', 'cottage', [-2.0, 0.35, 1.8], { label: 'ALPHA-1 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_2', 'dogtag', 'millers', [-2.2, 0.35, -1.6], { label: 'ALPHA-2 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_3', 'dogtag', 'store', [-2.2, 0.35, 1.8], { label: 'ALPHA-3 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_4', 'dogtag', 'se_house', [2.0, 0.35, -1.8], { label: 'ALPHA-4 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_5', 'dogtag', 'chapel', [2.4, 0.35, -2.5], { label: 'ALPHA-5 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_6', 'dogtag', 'diner', [2.0, 0.35, 1.8], { label: 'ALPHA-6 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_7', 'dogtag', 'funeralhome', [-2.2, 0.35, 1.8], { label: 'ALPHA-7 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_8', 'dogtag', 'far_nw', [2.2, 0.35, 1.8], { label: 'BRAVO-1 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_9', 'dogtag', 'far_n', [2.2, 0.35, 1.8], { label: 'BRAVO-2 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_10', 'dogtag', 'far_ne', [-2.2, 0.35, 1.8], { label: 'BRAVO-3 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_11', 'dogtag', 'far_se', [-2.2, 0.35, -1.8], { label: 'BRAVO-4 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_12', 'dogtag', 'far_sw', [2.2, 0.35, -1.8], { label: 'BRAVO-5 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_13', 'dogtag', 'out_nw', [2.0, 0.35, 1.6], { label: 'CHARLIE-1 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_14', 'dogtag', 'out_ne', [-2.0, 0.35, 1.6], { label: 'CHARLIE-2 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_15', 'dogtag', 'out_se', [-2.0, 0.35, -1.6], { label: 'CHARLIE-3 DOG TAG', missionOnly: 'lost_squad' });
    addPickup('tag_16', 'dogtag', 'out_sw', [2.0, 0.35, -1.6], { label: 'CHARLIE-4 DOG TAG', missionOnly: 'lost_squad' });

    // CH.3 — BLOOD RITUAL: 16 CURSED RELICS
    addPickup('relic_1', 'relic', 'cottage', [-1.8, 0.42, 1.6], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_2', 'relic', 'redshack', [1.8, 0.42, -1.6], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_3', 'relic', 'cabin', [-1.8, 0.42, 1.4], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_4', 'relic', 'barn', [-2.8, 0.42, -2.0], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_5', 'relic', 'chapel', [2.4, 0.42, 2.2], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_6', 'relic', 'hardware', [-2.2, 0.42, -1.8], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_7', 'relic', 'lumbermill', [-2.4, 0.42, 2.0], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_8', 'relic', 'far_n', [2.2, 0.42, 1.8], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_9', 'relic', 'far_e', [-2.2, 0.42, -1.8], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_10', 'relic', 'far_se', [-2.2, 0.42, -1.8], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_11', 'relic', 'far_s', [-2.2, 0.42, 1.8], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_12', 'relic', 'far_w', [2.2, 0.42, -1.8], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_13', 'relic', 'out_n1', [2.0, 0.42, 1.6], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_14', 'relic', 'out_e3', [-2.0, 0.42, 1.6], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_15', 'relic', 'out_s2', [-2.0, 0.42, -1.6], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });
    addPickup('relic_16', 'relic', 'out_w3', [2.0, 0.42, -1.6], { label: 'DESTROY CURSED RELIC', missionOnly: 'cursed_totems' });

    // CH.4 — SIGNAL UPLOAD: 4 ENCRYPTED BLACK-BOX DRIVES (Deep across Outer Perimeter!)
    addPickup('blackbox_1', 'blackbox', 'far_nw', [2.2, 0.36, 1.8], { label: 'BLACK-BOX DRIVE #1', missionOnly: 'black_box' });
    addPickup('blackbox_2', 'blackbox', 'far_ne', [-2.2, 0.36, 1.8], { label: 'BLACK-BOX DRIVE #2', missionOnly: 'black_box' });
    addPickup('blackbox_3', 'blackbox', 'far_se', [-2.2, 0.36, -1.8], { label: 'BLACK-BOX DRIVE #3', missionOnly: 'black_box' });
    addPickup('blackbox_4', 'blackbox', 'out_sw', [2.0, 0.36, -1.6], { label: 'BLACK-BOX DRIVE #4', missionOnly: 'black_box' });
  }

  _buildDarkRain() {
    // Subtle dark falling rain ONLY — ZERO floating white dust particles!
    const rainCount = 240;
    const pos = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 26;
      const ry = Math.random() * 12;
      const rz = (Math.random() - 0.5) * 26;
      pos[i * 6] = rx; pos[i * 6 + 1] = ry; pos[i * 6 + 2] = rz;
      pos[i * 6 + 3] = rx - 0.06; pos[i * 6 + 4] = ry - 0.45; pos[i * 6 + 5] = rz - 0.03;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainLines = new THREE.LineSegments(
      this.rainGeo,
      new THREE.LineBasicMaterial({ color: 0x3b4858, transparent: true, opacity: 0.16, depthWrite: false })
    );
    this.root.add(this.rainLines);
  }

  setParticleQuality(mode) {
    if (this.rainLines) {
      this.rainLines.visible = mode !== 'off';
      this.rainLines.material.opacity = mode === 'minimal' ? 0.1 : mode === 'rich' ? 0.22 : 0.15;
    }
  }

  setPowerRestored(restored) {
    const col = restored ? 0x22ff66 : 0xff2211;
    this.genLed.material.color.setHex(col);
    this.genLedLight.color.setHex(col);
    for (const fl of this.emergencyLights) fl.intensity = restored ? 9.5 : 0;
  }

  markPickupCollected(id) {
    const p = this.pickups.find((x) => x.id === id);
    if (!p || !p.active || p.collected) return null;
    p.collected = true;
    p.mesh.visible = false;
    return p;
  }

  _createSeededRng(seed) {
    let a = (seed >>> 0) || 0x9e3779b9;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  _pickSafeHousePickupPos(house, rng, yOffset = 0.38) {
    const hw = Math.max(1.2, house.w * 0.26);
    const hd = Math.max(1.2, house.d * 0.24);
    const cands = [
      [house.x + hw, house.z + hd],
      [house.x - hw, house.z + hd],
      [house.x + hw, house.z - hd],
      [house.x - hw, house.z - hd],
      [house.x + hw * 0.7, house.z],
      [house.x - hw * 0.7, house.z],
      [house.x, house.z + hd * 0.7],
      [house.x, house.z - hd * 0.7]
    ];
    for (let i = cands.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = cands[i]; cands[i] = cands[j]; cands[j] = tmp;
    }
    for (const [px, pz] of cands) {
      if (px < house.minX + 0.72 || px > house.maxX - 0.72 || pz < house.minZ + 0.72 || pz > house.maxZ - 0.72) continue;
      if (!this.isBlocked(px, pz, 0.34, 0.17)) {
        return new THREE.Vector3(px, yOffset, pz);
      }
    }
    // Guaranteed unobstructed fallback just inside doorway
    return new THREE.Vector3(house.doorInPos.x, yOffset, house.doorInPos.z);
  }

  configureForMission(missionId, seed = null) {
    for (const p of this.pickups) {
      p.collected = false;
      p.active = !p.missionOnly || p.missionOnly === missionId;
      p.mesh.visible = p.active;
    }

    const useSeed = (seed != null && Number.isFinite(seed)) ? (seed >>> 0) : ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
    this.objectiveSeed = useSeed;
    const rng = this._createSeededRng(useSeed);
    const shuffle = (arr) => {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
      }
      return copy;
    };

    const byId = {};
    for (const h of this.houses) byId[h.id] = h;
    const movePickupToHouse = (pk, house, yOffset = 0.38) => {
      if (!pk || !house) return;
      const pos = this._pickSafeHousePickupPos(house, rng, yOffset);
      pk.pos.copy(pos);
      pk.mesh.position.copy(pos);
      pk.houseName = house.name;
      pk.wingLabel = house.x < -30 ? 'West Side Wing' : house.x > 30 ? 'East Side Wing' : (house.x < 0 ? 'West Side' : 'East Side');
    };
    const movePickupToSpot = (pk, spot) => {
      if (!pk || !spot) return;
      pk.pos.set(spot.x, spot.y, spot.z);
      pk.mesh.position.copy(pk.pos);
      pk.houseName = spot.name;
      pk.wingLabel = spot.wing || 'Underground';
    };

    if (this.isNmoMap) {
      // RANDOMIZE ALL 7 NMRiH OBJECTIVES + BACKPACKS ACROSS CENTER & BRANCHING EAST/WEST SIDE WINGS!
      const s1 = shuffle(['s1_w1', 's1_e1', 's1_w2', 's1_e2', 's1_ow', 's1_oe'].map((id) => byId[id]).filter(Boolean));
      const s2 = shuffle(['s2_w1', 's2_e1', 's2_w2', 's2_e2', 's2_ow', 's2_oe'].map((id) => byId[id]).filter(Boolean));
      const s3 = shuffle(['s3_w1', 's3_e1', 's3_w2', 's3_e2', 's3_ow', 's3_oe'].map((id) => byId[id]).filter(Boolean));
      const s4 = shuffle(['s4_w1', 's4_e1', 's4_w2', 's4_e2', 's4_w3', 's4_e3', 's4_ow', 's4_oe'].map((id) => byId[id]).filter(Boolean));
      const s5 = shuffle(['s5_w1', 's5_e1', 's5_w2', 's5_e2', 's5_ow', 's5_oe'].map((id) => byId[id]).filter(Boolean));

      const pkById = (id) => this.pickups.find((p) => p.id === id);
      if (s1[0]) movePickupToHouse(pkById('nmo_tool_1'), s1[0], 0.36);
      if (s1[1]) movePickupToHouse(pkById('nmo_bag_lv2'), s1[1], 0.34);

      if (s2[0]) movePickupToHouse(pkById('nmo_part_1'), s2[0], 0.36);
      if (s2[1]) movePickupToHouse(pkById('nmo_part_2'), s2[1], 0.36);
      if (s2[2]) movePickupToHouse(pkById('nmo_part_3'), s2[2], 0.36);
      if (s2[3]) movePickupToHouse(pkById('nmo_bag_lv3'), s2[3], 0.34);

      if (s3[0]) movePickupToHouse(pkById('nmo_tool_2'), s3[0], 0.36);

      if (s4[0]) movePickupToHouse(pkById('nmo_breach_1'), s4[0], 0.36);
      if (s4[1]) movePickupToHouse(pkById('nmo_breach_2'), s4[1], 0.36);
      const lv4Pool = shuffle([...s4.slice(2), ...s5]);
      if (lv4Pool[0]) movePickupToHouse(pkById('nmo_bag_lv4'), lv4Pool[0], 0.34);
    } else if (this.houses.length >= 12) {
      // RANDOMIZE ALL SANDBOX MISSION OBJECTIVES + BACKPACKS ACROSS ALL 37 BUILDINGS & 4 UNDERGROUND ZONES!
      const undergroundSpots = [
        { x: -38, y: -2.82, z: -135, name: 'North Flooded Canal', wing: 'North Canal (-3.2m)' },
        { x:  42, y: -2.82, z:  135, name: 'South Flooded Canal', wing: 'South Canal (-3.2m)' },
        { x: -135, y: -3.02, z: -48, name: 'West Underground Subway', wing: 'Subway Level B2' },
        { x:  135, y: -3.02, z:  48, name: 'East Sewer Catacombs', wing: 'Sewer Level B2' }
      ];
      const allEntries = [
        ...this.houses.map((h) => ({ type: 'house', house: h })),
        ...undergroundSpots.map((s) => ({ type: 'spot', spot: s }))
      ];
      const outerEntries = [
        ...this.houses.filter((h) => Math.hypot(h.x, h.z) >= 58).map((h) => ({ type: 'house', house: h })),
        ...undergroundSpots.map((s) => ({ type: 'spot', spot: s }))
      ];

      const relocateKind = (kind, pool, yOff) => {
        const items = this.pickups.filter((p) => p.kind === kind);
        const picks = shuffle(pool);
        for (let i = 0; i < items.length && i < picks.length; i++) {
          const dest = picks[i];
          if (dest.type === 'house') movePickupToHouse(items[i], dest.house, yOff);
          else movePickupToSpot(items[i], dest.spot);
        }
      };

      relocateKind('fuse', allEntries, 0.42);
      relocateKind('dogtag', allEntries, 0.35);
      relocateKind('relic', allEntries, 0.42);
      relocateKind('blackbox', outerEntries.length >= 4 ? outerEntries : allEntries, 0.36);

      // Shuffle house backpacks too (keeping underground lv4 cache in West Subway)
      const houseBags = this.pickups.filter((p) => p.kind === 'backpack' && p.id !== 'bag_lv4_sub_w');
      const bagHouses = shuffle(this.houses);
      for (let i = 0; i < houseBags.length && i < bagHouses.length; i++) {
        movePickupToHouse(houseBags[i], bagHouses[i], 0.34);
      }
    }
  }

  getHouseAt(x, z) {
    for (const h of this.houses) {
      if (x >= h.minX && x <= h.maxX && z >= h.minZ && z <= h.maxZ) return h;
    }
    return null;
  }

  // =========================================================================
  // STATIC GEOMETRY BATCHER — Collapses 3,000+ static world meshes into ~30
  // batched draw calls (1 per unique material + shadow flags) with 0 visual loss!
  // =========================================================================
  _mergeStaticMeshes() {
    this.root.updateMatrixWorld(true);
    const buckets = new Map();
    const toRemove = [];

    this.root.traverse((obj) => {
      if (!obj.isMesh || obj.userData?.dynamic || Array.isArray(obj.material)) return;
      const geo = obj.geometry;
      if (!geo || !geo.attributes || !geo.attributes.position) return;
      const mat = obj.material;
      if (!mat) return;
      const hasUv = Boolean(geo.attributes.uv);
      const key = `${mat.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}|${hasUv ? 1 : 0}`;
      let b = buckets.get(key);
      if (!b) {
        b = { mat, castShadow: obj.castShadow, receiveShadow: obj.receiveShadow, hasUv, items: [], totalVerts: 0 };
        buckets.set(key, b);
      }
      const idx = geo.index;
      const vCount = idx ? idx.count : geo.attributes.position.count;
      if (vCount <= 0) return;
      b.items.push({ mesh: obj, geo, vCount });
      b.totalVerts += vCount;
      toRemove.push(obj);
    });

    const vPos = new THREE.Vector3();
    const vNorm = new THREE.Vector3();
    const normMat = new THREE.Matrix3();
    const mergedMeshes = [];

    for (const b of buckets.values()) {
      if (b.items.length === 0) continue;
      const positions = new Float32Array(b.totalVerts * 3);
      const normals = new Float32Array(b.totalVerts * 3);
      const uvs = b.hasUv ? new Float32Array(b.totalVerts * 2) : null;
      let cursor = 0;

      for (let m = 0; m < b.items.length; m++) {
        const { mesh, geo } = b.items[m];
        if (!geo.attributes.normal) geo.computeVertexNormals();
        const posAttr = geo.attributes.position;
        const normAttr = geo.attributes.normal;
        const uvAttr = b.hasUv ? geo.attributes.uv : null;
        const idx = geo.index;
        const matW = mesh.matrixWorld;
        normMat.getNormalMatrix(matW);
        const flipWinding = matW.determinant() < 0;

        const count = idx ? idx.count : posAttr.count;
        for (let i = 0; i < count; i += 3) {
          const i0 = idx ? idx.getX(i) : i;
          const i1 = idx ? idx.getX(i + (flipWinding ? 2 : 1)) : (i + (flipWinding ? 2 : 1));
          const i2 = idx ? idx.getX(i + (flipWinding ? 1 : 2)) : (i + (flipWinding ? 1 : 2));
          const tri = [i0, i1, i2];
          for (let t = 0; t < 3; t++) {
            const vi = tri[t];
            vPos.fromBufferAttribute(posAttr, vi).applyMatrix4(matW);
            const p3 = cursor * 3;
            positions[p3] = vPos.x;
            positions[p3 + 1] = vPos.y;
            positions[p3 + 2] = vPos.z;

            vNorm.fromBufferAttribute(normAttr, vi).applyMatrix3(normMat).normalize();
            normals[p3] = vNorm.x;
            normals[p3 + 1] = vNorm.y;
            normals[p3 + 2] = vNorm.z;

            if (uvs && uvAttr) {
              const p2 = cursor * 2;
              uvs[p2] = uvAttr.getX(vi);
              uvs[p2 + 1] = uvAttr.getY(vi);
            }
            cursor++;
          }
        }
      }

      const mergedGeo = new THREE.BufferGeometry();
      mergedGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      mergedGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      if (uvs) mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      mergedGeo.computeBoundingSphere();

      const mergedMesh = new THREE.Mesh(mergedGeo, b.mat);
      mergedMesh.castShadow = b.castShadow;
      mergedMesh.receiveShadow = b.receiveShadow;
      mergedMesh.matrixAutoUpdate = false;
      mergedMesh.updateMatrix();
      this.root.add(mergedMesh);
      mergedMeshes.push(mergedMesh);
    }

    // Remove and dispose original unbatched static meshes + prune empty Groups
    const disposedGeos = new Set();
    for (let i = 0; i < toRemove.length; i++) {
      const m = toRemove[i];
      if (m.parent) m.parent.remove(m);
      if (m.geometry && !disposedGeos.has(m.geometry)) {
        disposedGeos.add(m.geometry);
        m.geometry.dispose();
      }
    }
    const emptyGroups = [];
    this.root.traverse((obj) => {
      if (obj !== this.root && obj.isGroup && obj.children.length === 0) emptyGroups.push(obj);
    });
    for (const g of emptyGroups) {
      if (g.parent) g.parent.remove(g);
    }

    // Replace unbatched shootables with the compact merged world meshes
    this.shootables = mergedMeshes;
  }

  // =========================================================================
  // 2D SPATIAL HASH GRID FOR FAST O(1) COLLISION & FLAT TYPED RAYCAST BUFFER
  // =========================================================================
  _buildSpatialGrid() {
    const cell = 8.0;
    const minCoord = -this.worldRadius - 4;
    const dim = Math.ceil(((this.worldRadius + 4) * 2) / cell);
    const buckets = new Array(dim * dim);
    for (let i = 0; i < buckets.length; i++) buckets[i] = [];

    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.disabled) continue;
      const cx0 = Math.max(0, Math.floor((c.minX - minCoord) / cell));
      const cx1 = Math.min(dim - 1, Math.floor((c.maxX - minCoord) / cell));
      const cz0 = Math.max(0, Math.floor((c.minZ - minCoord) / cell));
      const cz1 = Math.min(dim - 1, Math.floor((c.maxZ - minCoord) / cell));
      for (let cz = cz0; cz <= cz1; cz++) {
        const row = cz * dim;
        for (let cx = cx0; cx <= cx1; cx++) {
          buckets[row + cx].push(c);
        }
      }
    }
    this._colGrid = { cell, invCell: 1 / cell, minCoord, dim, buckets };

    // Pack active lightBlockers into a tightly-packed Float32Array (6 floats per AABB) for cache-friendly raycasting
    const lb = this.lightBlockers;
    const activeLb = [];
    for (let i = 0; i < lb.length; i++) {
      if (!lb[i].disabled) activeLb.push(lb[i]);
    }
    const flat = new Float32Array(activeLb.length * 6);
    for (let i = 0; i < activeLb.length; i++) {
      const b = activeLb[i];
      const k = i * 6;
      flat[k] = b.minX; flat[k + 1] = b.maxX;
      flat[k + 2] = b.minY; flat[k + 3] = b.maxY;
      flat[k + 4] = b.minZ; flat[k + 5] = b.maxZ;
    }
    this._lbFlat = flat;
  }

  isBlocked(x, z, radius = 0.42, footY = null) {
    const maxAbsX = this.isNmoMap ? 75.0 : (this.worldRadius - 1);
    const maxAbsZ = this.isNmoMap ? 121.0 : (this.worldRadius - 1);
    if (Math.abs(x) > maxAbsX || Math.abs(z) > maxAbsZ) return true;
    // Block walking straight through steep vertical elevation cliffs / upper-floor ledges without jumping or using a ramp!
    if (footY !== null) {
      const nextGroundY = this.getGroundY(x, z);
      if (nextGroundY > footY + 0.32) return true;
    }
    const g = this._colGrid;
    if (g) {
      const cx0 = Math.max(0, Math.floor((x - radius - g.minCoord) * g.invCell));
      const cx1 = Math.min(g.dim - 1, Math.floor((x + radius - g.minCoord) * g.invCell));
      const cz0 = Math.max(0, Math.floor((z - radius - g.minCoord) * g.invCell));
      const cz1 = Math.min(g.dim - 1, Math.floor((z + radius - g.minCoord) * g.invCell));
      for (let cz = cz0; cz <= cz1; cz++) {
        const row = cz * g.dim;
        for (let cx = cx0; cx <= cx1; cx++) {
          const list = g.buckets[row + cx];
          for (let i = 0; i < list.length; i++) {
            const c = list[i];
            if (c.disabled) continue;
            if (footY !== null) {
              const topY = c.maxY ?? 2.0;
              const botY = c.minY ?? -10.0;
              // Must actually JUMP so feet clear the object's top (only <= 0.08m curb lip passes while walking!)
              if (footY >= topY - 0.08) continue;
              // If collider starts well above player's head, pass underneath!
              if (botY > footY + 1.65) continue;
            }
            if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
              return true;
            }
          }
        }
      }
      return false;
    }
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.disabled) continue;
      if (footY !== null) {
        const topY = c.maxY ?? 2.0;
        const botY = c.minY ?? -10.0;
        if (footY >= topY - 0.08 || botY > footY + 1.65) continue;
      }
      if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  // Returns highest walkable surface under player (terrain elevation zones + jumpable crates, cars, tables, barriers, ledges!)
  getSupportY(x, z, currentY = 0, radius = 0.34) {
    const terrainY = this.getGroundY(x, z);
    // Never pull/teleport the player upward onto a high floor/cliff above their current feet!
    let bestY = terrainY <= currentY + 0.36 ? terrainY : currentY;
    const maxStep = currentY + 0.10;
    const g = this._colGrid;
    if (g) {
      const cx0 = Math.max(0, Math.floor((x - radius - g.minCoord) * g.invCell));
      const cx1 = Math.min(g.dim - 1, Math.floor((x + radius - g.minCoord) * g.invCell));
      const cz0 = Math.max(0, Math.floor((z - radius - g.minCoord) * g.invCell));
      const cz1 = Math.min(g.dim - 1, Math.floor((z + radius - g.minCoord) * g.invCell));
      for (let cz = cz0; cz <= cz1; cz++) {
        const row = cz * g.dim;
        for (let cx = cx0; cx <= cx1; cx++) {
          const list = g.buckets[row + cx];
          for (let i = 0; i < list.length; i++) {
            const c = list[i];
            if (c.disabled) continue;
            const topY = c.maxY ?? 2.0;
            if (topY > maxStep || topY <= bestY) continue;
            if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
              bestY = topY;
            }
          }
        }
      }
      return bestY;
    }
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.disabled) continue;
      const topY = c.maxY ?? 2.0;
      if (topY > maxStep || topY <= bestY) continue;
      if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
        bestY = topY;
      }
    }
    return bestY;
  }

  // =========================================================================
  // BAKED 2D NAVIGATION GRID & ZERO-GC A* PATHFINDING (Zero Stuck Zombies!)
  // Uses 0.85m cells + exact collider-rasterized cardinal/diagonal edge masks
  // so paths NEVER leak through thin walls and ALWAYS thread 1.85m doorways.
  // =========================================================================
  _buildNavGrid() {
    const cell = 1.0;
    const minCoord = -this.worldRadius;
    const dim = Math.ceil((this.worldRadius * 2) / cell);
    const total = dim * dim;
    const grid = new Uint8Array(total);
    const edges = new Uint8Array(total); // bits: 0=E, 1=W, 2=S, 3=N, 4=SE, 5=NE, 6=SW, 7=NW

    const rCell = 0.44; // Matches ENEMY_RADIUS (0.44); 1.85m doors guarantee >= 0.50m clearance!
    const rEdge = 0.41; // Exact swept corridor half-width along every cardinal cell-to-cell edge

    // 1. Initialize world bounds & default cardinal connectivity
    const bound = this.worldRadius - 1.15;
    for (let cz = 0; cz < dim; cz++) {
      const wz = minCoord + (cz + 0.5) * cell;
      const outZ = Math.abs(wz) > bound;
      for (let cx = 0; cx < dim; cx++) {
        const idx = cz * dim + cx;
        const wx = minCoord + (cx + 0.5) * cell;
        if (outZ || Math.abs(wx) > bound) {
          grid[idx] = 1;
          continue;
        }
        let mask = 0;
        if (cx + 1 < dim) mask |= 1; // E
        if (cx > 0) mask |= 2;       // W
        if (cz + 1 < dim) mask |= 4; // S
        if (cz > 0) mask |= 8;       // N
        edges[idx] = mask;
      }
    }

    // 2. Rasterize EVERY solid collider directly onto cells & cardinal edges (O(colliders), <1ms, 100% exact!)
    const cols = this.colliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (c.disabled) continue;
      const pad = Math.max(rCell, rEdge) + cell;
      const cx0 = Math.max(0, Math.floor((c.minX - pad - minCoord) / cell));
      const cx1 = Math.min(dim - 1, Math.ceil((c.maxX + pad - minCoord) / cell));
      const cz0 = Math.max(0, Math.floor((c.minZ - pad - minCoord) / cell));
      const cz1 = Math.min(dim - 1, Math.ceil((c.maxZ + pad - minCoord) / cell));

      for (let cz = cz0; cz <= cz1; cz++) {
        const wz = minCoord + (cz + 0.5) * cell;
        const hitZCell = wz + rCell > c.minZ && wz - rCell < c.maxZ;
        const hitZEdge = wz + rEdge > c.minZ && wz - rEdge < c.maxZ;
        const hitZSouth = wz + cell + rEdge > c.minZ && wz - rEdge < c.maxZ;
        const row = cz * dim;

        for (let cx = cx0; cx <= cx1; cx++) {
          const wx = minCoord + (cx + 0.5) * cell;
          const idx = row + cx;

          // Cell center clearance check
          if (hitZCell && wx + rCell > c.minX && wx - rCell < c.maxX) {
            grid[idx] = 1;
          }
          // East edge (cx,cz) <-> (cx+1,cz): exact swept AABB [wx-rEdge, wx+cell+rEdge] x [wz-rEdge, wz+rEdge]
          if (cx + 1 < dim && hitZEdge && wx + cell + rEdge > c.minX && wx - rEdge < c.maxX) {
            edges[idx] &= ~1;
            edges[idx + 1] &= ~2;
          }
          // South edge (cx,cz) <-> (cx,cz+1): exact swept AABB [wx-rEdge, wx+rEdge] x [wz-rEdge, wz+cell+rEdge]
          if (cz + 1 < dim && hitZSouth && wx + rEdge > c.minX && wx - rEdge < c.maxX) {
            edges[idx] &= ~4;
            edges[idx + dim] &= ~8;
          }
        }
      }
    }

    // 3. Strip edges touching blocked cells, then compute exact corner-safe diagonal edges!
    for (let cz = 0; cz < dim; cz++) {
      const row = cz * dim;
      for (let cx = 0; cx < dim; cx++) {
        const idx = row + cx;
        if (grid[idx] !== 0) {
          edges[idx] = 0;
          if (cx + 1 < dim) edges[idx + 1] &= ~2;
          if (cx > 0) edges[idx - 1] &= ~1;
          if (cz + 1 < dim) edges[idx + dim] &= ~8;
          if (cz > 0) edges[idx - dim] &= ~4;
        }
      }
    }

    for (let cz = 0; cz < dim; cz++) {
      const row = cz * dim;
      for (let cx = 0; cx < dim; cx++) {
        const idx = row + cx;
        const m = edges[idx];
        if (m === 0) continue;
        let diag = 0;
        // A diagonal move across a 1x1 cell square is 100% obstacle-free iff all 4 sides of that square are open!
        if ((m & 1) && (m & 4) && (edges[idx + 1] & 4) && (edges[idx + dim] & 1) && grid[idx + dim + 1] === 0) {
          diag |= 16; // SE
        }
        if ((m & 1) && (m & 8) && (edges[idx + 1] & 8) && (edges[idx - dim] & 1) && grid[idx - dim + 1] === 0) {
          diag |= 32; // NE
        }
        if ((m & 2) && (m & 4) && (edges[idx - 1] & 4) && (edges[idx + dim] & 2) && grid[idx + dim - 1] === 0) {
          diag |= 64; // SW
        }
        if ((m & 2) && (m & 8) && (edges[idx - 1] & 8) && (edges[idx - dim] & 2) && grid[idx - dim - 1] === 0) {
          diag |= 128; // NW
        }
        edges[idx] = m | diag;
      }
    }

    this._nav = {
      cell,
      minCoord,
      dim,
      total,
      grid,
      edges,
      gen: 0,
      seenGen: new Uint32Array(total),
      closedGen: new Uint32Array(total),
      gScore: new Float32Array(total),
      fScore: new Float32Array(total),
      parent: new Int32Array(total),
      heap: new Int32Array(total + 8)
    };
  }

  _worldToCell(wx, wz) {
    const n = this._nav;
    const cx = Math.max(0, Math.min(n.dim - 1, Math.floor((wx - n.minCoord) / n.cell)));
    const cz = Math.max(0, Math.min(n.dim - 1, Math.floor((wz - n.minCoord) / n.cell)));
    return [cx, cz];
  }

  _cellToWorld(cx, cz) {
    const n = this._nav;
    return {
      x: n.minCoord + (cx + 0.5) * n.cell,
      z: n.minCoord + (cz + 0.5) * n.cell
    };
  }

  _findNearestWalkableCell(cx, cz, maxR = 6, refWx = null, refWz = null) {
    const n = this._nav;
    const dim = n.dim;
    const hasRef = refWx !== null && refWz !== null;
    if (n.grid[cz * dim + cx] === 0) {
      if (!hasRef) return [cx, cz];
      const pt = this._cellToWorld(cx, cz);
      if (this.hasLineOfSight(refWx, refWz, pt.x, pt.z, 0.45)) return [cx, cz];
    }

    // Pass 1: strictly stay on the SAME side of any wall as (refWx, refWz)!
    let bestLos = null, bestLosD2 = 1e9;
    let bestAny = null, bestAnyD2 = 1e9;
    for (let r = 0; r <= maxR; r++) {
      for (let dz = -r; dz <= r; dz++) {
        const nz = cz + dz;
        if (nz < 0 || nz >= dim) continue;
        for (let dx = -r; dx <= r; dx++) {
          if (r > 0 && Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const nx = cx + dx;
          if (nx < 0 || nx >= dim) continue;
          if (n.grid[nz * dim + nx] !== 0) continue;
          const pt = this._cellToWorld(nx, nz);
          const d2 = hasRef ? (pt.x - refWx) ** 2 + (pt.z - refWz) ** 2 : (dx * dx + dz * dz);
          if (d2 < bestAnyD2) { bestAnyD2 = d2; bestAny = [nx, nz]; }
          if (hasRef && d2 < bestLosD2 && this.hasLineOfSight(refWx, refWz, pt.x, pt.z, 0.45)) {
            bestLosD2 = d2;
            bestLos = [nx, nz];
          }
        }
      }
      if (bestLos) return bestLos;
      if (!hasRef && bestAny) return bestAny;
    }
    return bestLos || bestAny;
  }

  findClearSpotNear(wx, wz, radius = 0.45) {
    if (!this.isBlocked(wx, wz, radius)) return { x: wx, z: wz };
    if (this._nav) {
      const [cx, cz] = this._worldToCell(wx, wz);
      const cell = this._findNearestWalkableCell(cx, cz, 6, wx, wz);
      if (cell) {
        const pt = this._cellToWorld(cell[0], cell[1]);
        if (!this.isBlocked(pt.x, pt.z, radius)) return pt;
      }
    }
    for (let r = 0.8; r <= 3.6; r += 0.7) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const tx = wx + Math.cos(ang) * r;
        const tz = wz + Math.sin(ang) * r;
        if (!this.isBlocked(tx, tz, radius)) return { x: tx, z: tz };
      }
    }
    return null;
  }

  findPath(sx, sz, gx, gz, maxExpanded = 3600) {
    const n = this._nav;
    if (!n) return null;

    // Fast path: if direct unobstructed walk line exists (with body clearance), skip A*!
    if (this.hasWalkClearance(sx, sz, gx, gz, 0.44)) {
      return [{ x: gx, z: gz }];
    }

    const sRaw = this._worldToCell(sx, sz);
    const gRaw = this._worldToCell(gx, gz);
    const startCell = this._findNearestWalkableCell(sRaw[0], sRaw[1], 6, sx, sz);
    const goalCell = this._findNearestWalkableCell(gRaw[0], gRaw[1], 6, gx, gz);
    if (!startCell || !goalCell) return null;

    const dim = n.dim;
    const startIdx = startCell[1] * dim + startCell[0];
    const goalIdx = goalCell[1] * dim + goalCell[0];
    if (startIdx === goalIdx) return [{ x: gx, z: gz }];

    n.gen = (n.gen + 1) >>> 0;
    if (n.gen === 0) {
      n.seenGen.fill(0);
      n.closedGen.fill(0);
      n.gen = 1;
    }
    const gen = n.gen;
    const { edges, seenGen, closedGen, gScore, fScore, parent, heap } = n;

    let heapSize = 0;
    const heapPush = (idx) => {
      let i = heapSize++;
      heap[i] = idx;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (fScore[heap[i]] < fScore[heap[p]]) {
          const tmp = heap[i]; heap[i] = heap[p]; heap[p] = tmp;
          i = p;
        } else break;
      }
    };
    const heapPop = () => {
      const top = heap[0];
      heapSize--;
      if (heapSize > 0) {
        heap[0] = heap[heapSize];
        let i = 0;
        while (true) {
          const l = (i << 1) + 1;
          const r = l + 1;
          let smallest = i;
          if (l < heapSize && fScore[heap[l]] < fScore[heap[smallest]]) smallest = l;
          if (r < heapSize && fScore[heap[r]] < fScore[heap[smallest]]) smallest = r;
          if (smallest !== i) {
            const tmp = heap[i]; heap[i] = heap[smallest]; heap[smallest] = tmp;
            i = smallest;
          } else break;
        }
      }
      return top;
    };

    const gCx = goalCell[0], gCz = goalCell[1];
    const octile = (cx, cz) => {
      const dx = Math.abs(cx - gCx);
      const dz = Math.abs(cz - gCz);
      return (dx + dz) + (1.4142 - 2) * (dx < dz ? dx : dz);
    };

    seenGen[startIdx] = gen;
    gScore[startIdx] = 0;
    fScore[startIdx] = octile(startCell[0], startCell[1]);
    parent[startIdx] = -1;
    heapPush(startIdx);

    let bestIdx = startIdx;
    let bestH = fScore[startIdx];
    let expanded = 0;

    // 8-direction neighbor deltas matching edges bitmask (0=E, 1=W, 2=S, 3=N, 4=SE, 5=NE, 6=SW, 7=NW)
    const dIdx = [1, -1, dim, -dim, dim + 1, -dim + 1, dim - 1, -dim - 1];
    const dX = [1, -1, 0, 0, 1, 1, -1, -1];
    const dZ = [0, 0, 1, -1, 1, -1, 1, -1];
    const dCost = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];

    while (heapSize > 0 && expanded < maxExpanded) {
      const cur = heapPop();
      if (closedGen[cur] === gen) continue;
      closedGen[cur] = gen;
      expanded++;

      if (cur === goalIdx) { bestIdx = goalIdx; break; }

      const cx = cur % dim;
      const cz = (cur / dim) | 0;
      const hCur = octile(cx, cz);
      if (hCur < bestH) { bestH = hCur; bestIdx = cur; }

      const mask = edges[cur];
      const baseG = gScore[cur];
      for (let d = 0; d < 8; d++) {
        if ((mask & (1 << d)) === 0) continue;
        const nIdx = cur + dIdx[d];
        if (closedGen[nIdx] === gen) continue;
        const candG = baseG + dCost[d];
        if (seenGen[nIdx] !== gen || candG < gScore[nIdx]) {
          seenGen[nIdx] = gen;
          gScore[nIdx] = candG;
          fScore[nIdx] = candG + octile(cx + dX[d], cz + dZ[d]) * 1.04;
          parent[nIdx] = cur;
          heapPush(nIdx);
        }
      }
    }

    if (bestIdx === startIdx) return null;

    // Reconstruct raw cell path (including startCell center if zombie was offset near a corner)
    const raw = [];
    let cur = bestIdx;
    while (cur !== -1 && cur !== startIdx && raw.length < 220) {
      const cx = cur % dim;
      const cz = (cur / dim) | 0;
      raw.push(this._cellToWorld(cx, cz));
      cur = parent[cur];
    }
    const startCenter = this._cellToWorld(startCell[0], startCell[1]);
    if (Math.hypot(startCenter.x - sx, startCenter.z - sz) > 0.35) {
      raw.push(startCenter);
    }
    raw.reverse();
    if (bestIdx === goalIdx) raw.push({ x: gx, z: gz });
    if (raw.length <= 2) return raw;

    // Smooth string-pulling simplification so zombies take natural straight diagonals around corners!
    const smooth = [];
    let anchorX = sx, anchorZ = sz;
    let i = 0;
    while (i < raw.length) {
      let furthest = i;
      const limit = Math.min(raw.length - 1, i + 14);
      for (let j = limit; j > i; j--) {
        if (this.hasWalkClearance(anchorX, anchorZ, raw[j].x, raw[j].z, 0.45)) {
          furthest = j;
          break;
        }
      }
      smooth.push(raw[furthest]);
      anchorX = raw[furthest].x;
      anchorZ = raw[furthest].z;
      i = furthest + 1;
    }
    return smooth;
  }

  // Checks if a circle of `radius` can walk in a straight line from (ax,az) to (bx,bz) without hitting obstacles
  hasWalkClearance(ax, az, bx, bz, radius = 0.44) {
    const dx = bx - ax, dz = bz - az;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.2) return true;
    // Reject if any thin wall cuts the center line
    if (!this.hasLineOfSight(ax, az, bx, bz, 0.45)) return false;
    const steps = Math.max(2, Math.ceil(dist / 0.42));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      if (this.isBlocked(ax + dx * t, az + dz * t, radius)) return false;
    }
    return true;
  }

  resolveMovement(pos, nextX, nextZ, radius = 0.4, footY = null) {
    const maxAbsX = this.isNmoMap ? 75.0 : (this.worldRadius - 1);
    const maxAbsZ = this.isNmoMap ? 121.0 : (this.worldRadius - 1);
    let x = Math.max(-maxAbsX, Math.min(maxAbsX, nextX));
    let z = pos.z;
    if (this.isBlocked(x, z, radius, footY)) x = pos.x;
    z = Math.max(-maxAbsZ, Math.min(maxAbsZ, nextZ));
    if (this.isBlocked(x, z, radius, footY)) z = pos.z;
    pos.x = x;
    pos.z = z;
  }

  // Exact 2D slab ray-vs-AABB line-of-sight check against all solid walls, house partitions, fences & vehicles
  hasLineOfSight(ax, az, bx, bz, minBlockY = 1.2) {
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 0.0001) return true;

    const invDx = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
    const invDz = Math.abs(dz) > 1e-6 ? 1 / dz : 1e9;
    const segMinX = ax < bx ? ax : bx;
    const segMaxX = ax > bx ? ax : bx;
    const segMinZ = az < bz ? az : bz;
    const segMaxZ = az > bz ? az : bz;

    const cols = this.colliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if ((c.maxY || 2) < minBlockY) continue;
      if (c.maxX < segMinX || c.minX > segMaxX || c.maxZ < segMinZ || c.minZ > segMaxZ) continue;

      // Slab intersection on X (parametric t in [0, 1])
      const tx1 = (c.minX - ax) * invDx;
      const tx2 = (c.maxX - ax) * invDx;
      let tmin = tx1 < tx2 ? tx1 : tx2;
      let tmax = tx1 > tx2 ? tx1 : tx2;

      // Slab intersection on Z
      const tz1 = (c.minZ - az) * invDz;
      const tz2 = (c.maxZ - az) * invDz;
      const tzmin = tz1 < tz2 ? tz1 : tz2;
      const tzmax = tz1 > tz2 ? tz1 : tz2;
      if (tzmin > tmin) tmin = tzmin;
      if (tzmax < tmax) tmax = tzmax;

      if (tmax >= (tmin > 0.02 ? tmin : 0.02) && tmin < 0.98) {
        return false; // Blocked by a solid wall or fence!
      }
    }
    return true;
  }

  // Exact 3D slab ray-vs-AABB distance against all walls, partitions, door headers, ceilings & ground
  // Packed Float32Array inner loop for ultra-fast zero-GC flashlight clamping & bullet wall hits!
  raycastWallDistance(ox, oy, oz, dx, dy, dz, maxDist = 52) {
    let best = maxDist;

    // Ground plane intersection respecting sunken canals & underground tunnels!
    const gFloor = this.getGroundY(ox, oz) + 0.05;
    if (dy < -1e-4 && oy > gFloor) {
      const tGround = (gFloor - oy) / dy;
      if (tGround > 0.02 && tGround < best) best = tGround;
    }

    const invDx = Math.abs(dx) > 1e-6 ? 1 / dx : (dx >= 0 ? 1e9 : -1e9);
    const invDy = Math.abs(dy) > 1e-6 ? 1 / dy : (dy >= 0 ? 1e9 : -1e9);
    const invDz = Math.abs(dz) > 1e-6 ? 1 / dz : (dz >= 0 ? 1e9 : -1e9);

    const flat = this._lbFlat;
    const len = flat ? flat.length : 0;
    for (let k = 0; k < len; k += 6) {
      const tx1 = (flat[k] - ox) * invDx;
      const tx2 = (flat[k + 1] - ox) * invDx;
      let tmin = tx1 < tx2 ? tx1 : tx2;
      let tmax = tx1 > tx2 ? tx1 : tx2;
      if (tmax <= 0.02 || tmin >= best) continue;

      const ty1 = (flat[k + 2] - oy) * invDy;
      const ty2 = (flat[k + 3] - oy) * invDy;
      const tymin = ty1 < ty2 ? ty1 : ty2;
      const tymax = ty1 > ty2 ? ty1 : ty2;
      if (tmin > tymax || tymin > tmax) continue;
      if (tymin > tmin) tmin = tymin;
      if (tymax < tmax) tmax = tymax;
      if (tmax <= 0.02 || tmin >= best) continue;

      const tz1 = (flat[k + 4] - oz) * invDz;
      const tz2 = (flat[k + 5] - oz) * invDz;
      const tzmin = tz1 < tz2 ? tz1 : tz2;
      const tzmax = tz1 > tz2 ? tz1 : tz2;
      if (tmin > tzmax || tzmin > tmax) continue;
      if (tzmin > tmin) tmin = tzmin;
      if (tzmax < tmax) tmax = tzmax;

      if (tmax > 0.02 && tmin < best) {
        best = tmin > 0.02 ? tmin : 0.05;
      }
    }
    return best;
  }

  setWardenLight(pos, intensity = 0) {
    if (!this.wardenVirtualLight) return;
    if (pos && intensity > 0.05) {
      this.wardenVirtualLight.position.set(pos.x, pos.y + 1.85, pos.z);
      this.wardenVirtualLight.intensity = intensity;
    } else {
      this.wardenVirtualLight.intensity = 0;
    }
  }

  update(dt, time, audio, playerPos, drawDist = 62) {
    const maxHouseDistSq = drawDist * drawDist * 0.72;
    for (let i = 0; i < this.houseLights.length; i++) {
      const hl = this.houseLights[i];
      const dx = hl.light.position.x - playerPos.x;
      const dz = hl.light.position.z - playerPos.z;
      if (dx * dx + dz * dz > maxHouseDistSq) {
        hl.light.intensity = 0;
        if (hl.bulbMesh) hl.bulbMesh.visible = false;
        if (hl.glowSprite) hl.glowSprite.visible = false;
        continue;
      }
      let factor = 1.0;
      if (hl.type === 'clinic') {
        const n = Math.sin(time * 30 + hl.phase) * Math.sin(time * 7.8 + hl.phase);
        factor = n < -0.52 ? 0.08 : 0.82 + 0.18 * Math.sin(time * 48);
      } else if (hl.type === 'warm') {
        const s = Math.sin(time * 10 + hl.phase) + Math.sin(time * 24 + hl.phase) * 0.5;
        factor = s < -1.0 ? 0.2 : 0.85 + s * 0.1;
      } else if (hl.type === 'red') {
        factor = 0.5 + 0.5 * Math.sin(time * 3.4 + hl.phase);
      } else if (hl.type === 'candle') {
        factor = 0.75 + 0.25 * Math.sin(time * 12 + hl.phase) * Math.cos(time * 6.5);
      }
      hl.light.intensity = hl.baseIntensity * factor;
      if (hl.bulbMesh) hl.bulbMesh.visible = factor > 0.18;
      if (hl.glowSprite) hl.glowSprite.visible = factor > 0.18;
    }

    if (this.sparkLight) {
      this.sparkTimer -= dt;
      if (this.sparkTimer <= 0) {
        this.sparkTimer = 2.8 + Math.random() * 5.5;
        this.sparkLight.intensity = 8.5;
      } else if (this.sparkLight.intensity > 0) {
        this.sparkLight.intensity = Math.max(0, this.sparkLight.intensity - dt * 42);
      }
    }

    const blink = Math.sin(time * 2.6) > 0.45;
    if (this.beaconLight) this.beaconLight.intensity = blink ? 8.5 : 0.3;
    if (this.beaconBulb) this.beaconBulb.visible = blink;

    // Assign the 3 closest active virtual lights to our fixed 3-slot PointLight pool (ZERO shader recompiles!)
    const pool = this.dynamicLightPool;
    if (pool && pool.length > 0) {
      let b0 = null, d0 = 1e9, b1 = null, d1 = 1e9, b2 = null, d2 = 1e9;
      const px = playerPos.x, pz = playerPos.z;
      const vls = this.virtualLights;
      for (let i = 0; i < vls.length; i++) {
        const vl = vls[i];
        if (vl.intensity <= 0.05) continue;
        const dx = vl.position.x - px;
        const dz = vl.position.z - pz;
        const dSq = dx * dx + dz * dz;
        const range = (vl.distance || 12) + 18;
        if (dSq > range * range) continue;
        if (dSq < d0) {
          b2 = b1; d2 = d1; b1 = b0; d1 = d0; b0 = vl; d0 = dSq;
        } else if (dSq < d1) {
          b2 = b1; d2 = d1; b1 = vl; d1 = dSq;
        } else if (dSq < d2) {
          b2 = vl; d2 = dSq;
        }
      }
      const chosen = [b0, b1, b2];
      for (let i = 0; i < pool.length; i++) {
        const pl = pool[i];
        const vl = chosen[i];
        if (vl) {
          pl.position.copy(vl.position);
          pl.color.copy(vl.color);
          pl.intensity = vl.intensity;
          pl.distance = vl.distance;
          pl.decay = vl.decay;
        } else {
          pl.intensity = 0;
        }
      }
    }

    if (this.lightningLight) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 15 + Math.random() * 19;
        this.lightningFlash = 1.0;
        if (audio) setTimeout(() => audio.playThunder(), 520 + Math.random() * 680);
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
        const jitter = Math.random() > 0.30 ? this.lightningFlash : this.lightningFlash * 0.25;
        this.lightningLight.intensity = jitter * 2.35;
      } else {
        this.lightningLight.intensity = 0;
      }
    }

    // Animate opening NMRiH Objective Locked Gates (swing / roll-up shutter / blast door slide / C4 breach!)
    if (this.nmoGates) {
      for (const g of Object.values(this.nmoGates)) {
        if (!g.opened || g.openAnim >= 1) continue;
        g.openAnim = Math.min(1, g.openAnim + dt * (g.openStyle === 'breach' ? 3.2 : 1.15));
        const ease = 1 - Math.pow(1 - g.openAnim, 3);
        if (g.openStyle === 'swing') {
          g.leafPivot.rotation.y = -ease * 1.62;
        } else if (g.openStyle === 'slide_up') {
          g.leafPivot.position.y = (g.floorY || 0) + ease * (4.4 - (g.floorY || 0));
        } else if (g.openStyle === 'slide_side') {
          g.leafPivot.position.x = ease * 7.8;
        } else if (g.openStyle === 'breach') {
          g.leafPivot.position.y = (g.floorY || 0) - ease * 2.6;
          g.leafPivot.rotation.x = -ease * 1.2;
          if (g.openAnim >= 0.96) g.leafPivot.visible = false;
        }
      }
    }

    const maxPkDistSq = (drawDist + 4) * (drawDist + 4);
    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      if (!p.active || p.collected) continue;
      const dx = p.pos.x - playerPos.x;
      const dz = p.pos.z - playerPos.z;
      const vis = (dx * dx + dz * dz) <= maxPkDistSq;
      if (p.mesh.visible !== vis) p.mesh.visible = vis;
      if (vis && (p.kind === 'fuse' || p.kind === 'dogtag' || p.kind === 'relic' || p.kind === 'nmo_tool_1' || p.kind === 'nmo_part' || p.kind === 'nmo_tool_2')) {
        p.mesh.rotation.y = time * 1.4;
      }
    }

    if (this.rainLines && this.rainLines.visible) {
      const indoors = Boolean(this.getHouseAt(playerPos.x, playerPos.z));
      this.rainLines.position.set(playerPos.x, 0, playerPos.z);
      if (!indoors) {
        const arr = this.rainGeo.attributes.position.array;
        const drop = dt * 18;
        for (let i = 0; i < arr.length; i += 6) {
          arr[i + 1] -= drop;
          arr[i + 4] -= drop;
          if (arr[i + 4] < 0) {
            const ny = 10 + Math.random() * 3.5;
            arr[i + 1] = ny;
            arr[i + 4] = ny - 0.45;
          }
        }
        this.rainGeo.attributes.position.needsUpdate = true;
      }
      this.rainLines.material.opacity = indoors ? 0 : 0.15;
    }
  }
}
