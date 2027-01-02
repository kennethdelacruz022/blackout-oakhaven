// BLACKOUT: OAKHAVEN — Procedural 3D Spatial Horror Audio Engine
// Zero external audio asset files needed; synthesizes realistic gunshots, creaks, wind, thunder, heartbeat & monster SFX

export class HorrorAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.ambientGain = null;
    this.noiseBuffer = null;
    this.initialized = false;
    this.ambientStarted = false;
    this.heartbeatTimer = 0;
    this.ambientEventTimer = 6;
    this.settings = { masterVolume: 0.8, sfxVolume: 0.9, ambientVolume: 0.75 };
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.ambientGain = this.ctx.createGain();

    this.sfxGain.connect(this.masterGain);
    this.ambientGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Pre-generate 2 seconds of white noise
    const sr = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.applySettings(this.settings);
    this.initialized = true;
  }

  applySettings(settings) {
    this.settings = { ...this.settings, ...settings };
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.masterVolume ?? 0.8, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume ?? 0.9, now, 0.04);
    this.ambientGain.gain.setTargetAtTime(this.settings.ambientVolume ?? 0.75, now, 0.04);
  }

  startAmbience() {
    this.init();
    if (!this.initialized || this.ambientStarted) return;
    this.ambientStarted = true;

    // 1. Eerie Night Wind (bandpass filtered noise with slow LFO)
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 320;
    windFilter.Q.value = 2.4;

    const windLfo = this.ctx.createOscillator();
    windLfo.frequency.value = 0.13;
    const windLfoGain = this.ctx.createGain();
    windLfoGain.gain.value = 180;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);

    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.18;

    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.ambientGain);
    wind.start();
    windLfo.start();

    // 2. Dark Horror Sub-Drone (two detuned low oscillators)
    const drone1 = this.ctx.createOscillator();
    const drone2 = this.ctx.createOscillator();
    drone1.type = 'sawtooth';
    drone2.type = 'triangle';
    drone1.frequency.value = 41.5;
    drone2.frequency.value = 43.2;

    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 105;

    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0.16;
    this.droneGain = droneGain;

    drone1.connect(droneFilter);
    drone2.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(this.ambientGain);
    drone1.start();
    drone2.start();
  }

  _distAtten(distance, maxDist = 65) {
    if (distance == null || distance <= 1.5) return 1.0;
    if (distance >= maxDist) return 0;
    const t = 1 - distance / maxDist;
    return t * t;
  }

  playGunshot(weaponSound, distance = 0) {
    if (!this.initialized) return;
    const atten = this._distAtten(distance, 95);
    if (atten <= 0.01) return;

    const now = this.ctx.currentTime;

    if (weaponSound === 'knife' || weaponSound === 'fireaxe') {
      // Metallic blade whoosh (deeper heavy air cleave for Fire Axe!)
      const isAxe = weaponSound === 'fireaxe';
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(isAxe ? 920 : 1600, now);
      flt.frequency.exponentialRampToValueAtTime(isAxe ? 190 : 420, now + (isAxe ? 0.24 : 0.14));
      flt.Q.value = isAxe ? 1.8 : 3.0;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime((isAxe ? 0.52 : 0.32) * atten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (isAxe ? 0.26 : 0.16));
      src.connect(flt);
      flt.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + (isAxe ? 0.28 : 0.17));
      return;
    }

    const profiles = {
      pistol:   { freq: 950,  low: 170, dur: 0.22, punch: 0.65 },
      deagle:   { freq: 690,  low: 96,  dur: 0.44, punch: 1.0  },
      revolver: { freq: 720,  low: 105, dur: 0.42, punch: 0.98 },
      smg:      { freq: 1150, low: 195, dur: 0.15, punch: 0.52 },
      ump45:    { freq: 880,  low: 148, dur: 0.20, punch: 0.72 },
      vector:   { freq: 1280, low: 210, dur: 0.11, punch: 0.48 },
      rifle:    { freq: 820,  low: 135, dur: 0.28, punch: 0.85 },
      m4a1:     { freq: 920,  low: 148, dur: 0.24, punch: 0.80 },
      scar:     { freq: 700,  low: 108, dur: 0.34, punch: 0.96 },
      m249:     { freq: 760,  low: 118, dur: 0.30, punch: 0.92 },
      shotgun:  { freq: 520,  low: 88,  dur: 0.45, punch: 1.0  },
      spas12:   { freq: 560,  low: 92,  dur: 0.40, punch: 0.98 },
      aa12:     { freq: 510,  low: 88,  dur: 0.34, punch: 0.96 },
      glock19:  { freq: 1120, low: 155, dur: 0.16, punch: 0.76 },
      mp7:      { freq: 1380, low: 182, dur: 0.11, punch: 0.68 },
      p90:      { freq: 1460, low: 192, dur: 0.10, punch: 0.70 },
      rpk:          { freq: 760,  low: 108, dur: 0.27, punch: 0.94 },
      usp45:        { freq: 1420, low: 142, dur: 0.13, punch: 0.56 },
      doublebarrel: { freq: 440,  low: 68,  dur: 0.54, punch: 1.0  },
      aks74u:       { freq: 880,  low: 138, dur: 0.22, punch: 0.84 },
      aug:          { freq: 940,  low: 145, dur: 0.22, punch: 0.82 },
      mk14:         { freq: 650,  low: 88,  dur: 0.44, punch: 0.98 },
      m60:          { freq: 660,  low: 96,  dur: 0.34, punch: 0.98 },
      sniper:       { freq: 680,  low: 72,  dur: 0.58, punch: 1.0  },
      barrett:      { freq: 540,  low: 54,  dur: 0.76, punch: 1.0  }
    };
    const p = profiles[weaponSound] || profiles.pistol;

    // Noise crack + outdoor village reverb tail
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    // Distant gunshots sound more muffled
    const distFreq = Math.max(280, p.freq * (1 - Math.min(0.7, (distance || 0) / 85)));
    filter.frequency.setValueAtTime(distFreq * 2.2, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + p.dur);

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.7 * p.punch * atten, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + p.dur);
    noise.connect(filter);
    filter.connect(ng);
    ng.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + p.dur + 0.02);

    // Sub punch thump
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(p.low, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + Math.min(0.24, p.dur));
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.8 * p.punch * atten, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + Math.min(0.26, p.dur));
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.28);

    // Distant village echo for heavy guns
    if (weaponSound === 'shotgun' || weaponSound === 'doublebarrel' || weaponSound === 'sniper' || weaponSound === 'barrett' || weaponSound === 'mk14' || weaponSound === 'm60' || weaponSound === 'rifle' || weaponSound === 'scar' || weaponSound === 'deagle') {
      const echo = this.ctx.createBufferSource();
      echo.buffer = this.noiseBuffer;
      const ef = this.ctx.createBiquadFilter();
      ef.type = 'bandpass';
      ef.frequency.value = (weaponSound === 'barrett' || weaponSound === 'doublebarrel') ? 310 : 420;
      const eg = this.ctx.createGain();
      eg.gain.setValueAtTime(0.001, now + 0.14);
      eg.gain.linearRampToValueAtTime(0.18 * p.punch * atten, now + 0.2);
      eg.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      echo.connect(ef);
      ef.connect(eg);
      eg.connect(this.sfxGain);
      echo.start(now + 0.14);
      echo.stop(now + 0.88);
    }
  }

  playFlashlightClick(on = true) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 2100 : 1450, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.032);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playReload(weaponId = 'rifle') {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const cues = weaponId === 'shotgun'
      ? [[0.2, 520], [0.65, 560], [1.1, 600], [1.75, 920], [1.95, 1180]] // shells + heavy pump rack
      : weaponId === 'sniper'
        ? [[0.15, 1100], [0.65, 780], [1.65, 1250], [1.95, 900]] // bolt open + feed + bolt lock
        : [[0.12, 720], [0.75, 540], [1.18, 1280], [1.32, 980]]; // mag out + mag slam + slide/bolt rack
    for (const [offset, freq] of cues) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(175, now + offset + 0.065);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.075);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.085);
    }
  }

  playWeaponSwitch(kind = 'rifle') {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;

    // Soft tactical cloth/sling rustle
    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;
    const nFlt = this.ctx.createBiquadFilter();
    nFlt.type = 'bandpass';
    nFlt.frequency.setValueAtTime(kind === 'melee' ? 2400 : kind === 'heavy' ? 620 : 1200, now);
    nFlt.Q.value = kind === 'melee' ? 2.4 : 1.3;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(kind === 'holster' ? 0.09 : 0.14, now + 0.025);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + (kind === 'holster' ? 0.095 : 0.14));
    nSrc.connect(nFlt); nFlt.connect(nGain); nGain.connect(this.sfxGain);
    nSrc.start(now); nSrc.stop(now + 0.16);

    if (kind === 'holster') return;

    // Weapon-class draw mechanical click / blade unsheathe
    const cues =
      kind === 'melee'   ? [[0.03, 2100, 1450, 0.08, 0.11]] :
      kind === 'pistol'  ? [[0.05, 1380, 620, 0.05, 0.16], [0.11, 1680, 880, 0.04, 0.14]] :
      kind === 'shotgun' ? [[0.06, 620, 260, 0.065, 0.20], [0.14, 960, 420, 0.055, 0.18]] :
      kind === 'heavy'   ? [[0.07, 460, 180, 0.08, 0.24], [0.18, 780, 310, 0.07, 0.22]] :
                           [[0.06, 980, 420, 0.055, 0.17], [0.14, 1320, 580, 0.05, 0.16]];
    for (const [off, f1, f2, dur, vol] of cues) {
      const osc = this.ctx.createOscillator();
      osc.type = kind === 'melee' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f1, now + off);
      osc.frequency.exponentialRampToValueAtTime(f2, now + off + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, now + off);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + dur + 0.01);
      osc.connect(g); g.connect(this.sfxGain);
      osc.start(now + off); osc.stop(now + off + dur + 0.02);
    }
  }

  playGoreSplat(heavy = false) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(heavy ? 680 : 920, now);
    flt.frequency.exponentialRampToValueAtTime(190, now + (heavy ? 0.24 : 0.14));
    flt.Q.value = 1.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.52 : 0.3, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.26 : 0.16));
    src.connect(flt); flt.connect(g); g.connect(this.sfxGain);
    src.start(now); src.stop(now + 0.28);

    // Wet fleshy sub-thud
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 125 : 155, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.14);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(heavy ? 0.45 : 0.24, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(og); og.connect(this.sfxGain);
    osc.start(now); osc.stop(now + 0.16);
  }

  playScareStinger() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    // Dissonant Cry of Fear metallic violin horror stinger!
    [740, 784, 1520].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx === 2 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.85);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass'; flt.frequency.value = 1250; flt.Q.value = 4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(flt); flt.connect(g); g.connect(this.sfxGain);
      osc.start(now); osc.stop(now + 0.92);
    });
  }

  playDistantBang() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.45);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(g); g.connect(this.ambientGain);
    osc.start(now); osc.stop(now + 0.52);
  }

  playEmptyClick() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1800, now);
    osc.frequency.exponentialRampToValueAtTime(550, now + 0.02);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  playFootstep(indoors = false, sprinting = false) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = indoors ? 'bandpass' : 'lowpass';
    flt.frequency.value = indoors ? 260 + Math.random() * 80 : 420 + Math.random() * 140;
    flt.Q.value = indoors ? 3.5 : 1.0;

    const g = this.ctx.createGain();
    const vol = (sprinting ? 0.24 : 0.14) * (indoors ? 1.25 : 1.0);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.1);

    // Occasional eerie wooden floorboard creak indoors
    if (indoors && Math.random() < 0.22) {
      const creak = this.ctx.createOscillator();
      creak.type = 'sawtooth';
      creak.frequency.setValueAtTime(180 + Math.random() * 60, now);
      creak.frequency.linearRampToValueAtTime(110 + Math.random() * 40, now + 0.28);
      const cf = this.ctx.createBiquadFilter();
      cf.type = 'bandpass';
      cf.frequency.value = 340;
      cf.Q.value = 8;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.08, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      creak.connect(cf);
      cf.connect(cg);
      cg.connect(this.sfxGain);
      creak.start(now);
      creak.stop(now + 0.31);
    }
  }

  playMonsterSound(type = 'growl', distance = 8) {
    if (!this.initialized) return;
    const atten = this._distAtten(distance, 48);
    if (atten <= 0.02) return;
    const now = this.ctx.currentTime;

    if (type === 'bloater_pop') {
      // Wet toxic bile rupture explosion!
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(1250, now);
      flt.frequency.exponentialRampToValueAtTime(160, now + 0.55);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.65 * atten, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      n.connect(flt); flt.connect(ng); ng.connect(this.sfxGain);
      n.start(now); n.stop(now + 0.6);

      const sub = this.ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(115, now);
      sub.frequency.exponentialRampToValueAtTime(32, now + 0.32);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.62 * atten, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      sub.connect(sg); sg.connect(this.sfxGain);
      sub.start(now); sub.stop(now + 0.36);
      return;
    }

    const osc = this.ctx.createOscillator();
    osc.type = type === 'phantom' ? 'triangle' : 'sawtooth';
    const base =
      type === 'screech' ? 620 :
      type === 'phantom' ? 890 :
      type === 'warden'  ? 52 :
      type === 'butcher' ? 64 :
      type === 'bloater' ? 76 :
      type === 'hazmat'  ? 112 : 95;
    const dur = (type === 'phantom' || type === 'warden' || type === 'butcher') ? 0.85 : 0.62;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(
      type === 'phantom' ? 310 : type === 'screech' ? 240 : base * 0.58,
      now + dur * 0.88
    );

    const mod = this.ctx.createOscillator();
    mod.frequency.value = type === 'phantom' ? 48 : type === 'screech' ? 34 : type === 'bloater' ? 11 : 18;
    const modG = this.ctx.createGain();
    modG.gain.value = type === 'phantom' ? 140 : type === 'screech' ? 85 : type === 'bloater' ? 32 : 24;
    mod.connect(modG);
    modG.connect(osc.frequency);

    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = type === 'phantom' ? 1550 : type === 'screech' ? 1100 : type === 'bloater' ? 220 : 290;
    flt.Q.value = type === 'phantom' ? 5.2 : 3.0;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.40 * atten, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    mod.start(now);
    osc.stop(now + dur + 0.04);
    mod.stop(now + dur + 0.04);
  }

  playHorrorStinger(kind = 'sting') {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    if (kind === 'whisper') {
      // Unsettling breathy phantom whisper panning across ears
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, now);
      bp.frequency.exponentialRampToValueAtTime(680, now + 1.15);
      bp.Q.value = 6.5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.25);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
      n.connect(bp); bp.connect(g); g.connect(this.sfxGain);
      n.start(now); n.stop(now + 1.3);
      return;
    }
    if (kind === 'slam') {
      // Distant rusted iron door slam in the darkness
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520, now);
      lp.frequency.exponentialRampToValueAtTime(90, now + 0.48);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      n.connect(lp); lp.connect(g); g.connect(this.sfxGain);
      n.start(now); n.stop(now + 0.58);
      return;
    }
    // Spine-chilling dissonant horror violin/bowed metal stinger!
    [138.6, 146.8, 293.7].forEach((freq, idx) => {
      const o = this.ctx.createOscillator();
      o.type = idx === 2 ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(freq, now);
      o.frequency.exponentialRampToValueAtTime(freq * 0.86, now + 0.95);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = idx === 2 ? 980 : 320;
      flt.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(idx === 2 ? 0.14 : 0.22, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
      o.connect(flt); flt.connect(g); g.connect(this.sfxGain);
      o.start(now); o.stop(now + 1.08);
    });
  }

  playHeartbeat(intensity = 0.6) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.45, Math.max(0.08, intensity * 0.36));
    [0, 0.19].forEach((offset, i) => {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(i === 0 ? 64 : 52, now + offset);
      o.frequency.exponentialRampToValueAtTime(28, now + offset + 0.12);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(i === 0 ? vol : vol * 0.72, now + offset + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.15);
      o.connect(g); g.connect(this.sfxGain);
      o.start(now + offset); o.stop(now + offset + 0.17);
    });
  }

  playHitMarker(kill = false) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(kill ? 1450 : 980, now);
    osc.frequency.exponentialRampToValueAtTime(kill ? 520 : 380, now + 0.065);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(kill ? 0.28 : 0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playPlayerHurt() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playPickup() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    [520, 780].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now + i * 0.065);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.12);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.13);
    });
  }

  playThunder() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(220, now);
    flt.frequency.exponentialRampToValueAtTime(55, now + 2.4);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.45, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.6);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.ambientGain);
    src.start(now);
    src.stop(now + 2.65);
  }

  playGeneratorStart() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(26, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 1.8);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 180;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 2.45);
  }

  playRadioStatic() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 1850;
    flt.Q.value = 2.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.15);
  }

  playHeartbeat(intensity = 0.5) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    [0, 0.19].forEach((offset, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 64 : 52, now + offset);
      osc.frequency.exponentialRampToValueAtTime(26, now + offset + 0.13);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime((i === 0 ? 0.34 : 0.24) * intensity, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.15);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.16);
    });
  }

  playBreath(intensity = 0.5) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(620, now);
    flt.frequency.linearRampToValueAtTime(340, now + 0.36);
    flt.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14 * intensity, now + 0.11);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.44);
  }

  playShove(hit = false) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    // Heavy forearm/weapon shove whoosh
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(520, now);
    flt.frequency.exponentialRampToValueAtTime(170, now + 0.16);
    flt.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(flt); flt.connect(g); g.connect(this.sfxGain);
    src.start(now); src.stop(now + 0.19);

    if (hit) {
      // Visceral body thud when shoving a zombie backward (NMRiH push!)
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(0.55, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(og); og.connect(this.sfxGain);
      osc.start(now); osc.stop(now + 0.17);
    }
  }

  playZombieSwipe() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(1150, now);
    flt.frequency.exponentialRampToValueAtTime(360, now + 0.2);
    flt.Q.value = 2.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(flt); flt.connect(g); g.connect(this.sfxGain);
    src.start(now); src.stop(now + 0.23);
  }

  playBandage() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    [0, 0.16].forEach((off) => {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'highpass';
      flt.frequency.value = 900;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, now + off);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.14);
      src.connect(flt); flt.connect(g); g.connect(this.sfxGain);
      src.start(now + off); src.stop(now + off + 0.15);
    });
  }

  playJump() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(260, now);
    flt.frequency.exponentialRampToValueAtTime(620, now + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(flt); flt.connect(g); g.connect(this.sfxGain);
    src.start(now); src.stop(now + 0.13);
  }

  playLand(indoor = false, intensity = 0.8) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const vol = Math.max(0.08, Math.min(0.42, 0.28 * intensity));
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(indoor ? 95 : 74, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.13);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(now); osc.stop(now + 0.15);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = indoor ? 520 : 380;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(vol * 0.65, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
    src.connect(flt); flt.connect(ng); ng.connect(this.sfxGain);
    src.start(now); src.stop(now + 0.11);
  }

  playBoltCut() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    // Sharp metallic padlock snap + heavy iron gate creak/clang
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1950, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(now); osc.stop(now + 0.16);

    const creak = this.ctx.createOscillator();
    creak.type = 'triangle';
    creak.frequency.setValueAtTime(290, now + 0.16);
    creak.frequency.linearRampToValueAtTime(145, now + 0.85);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.001, now + 0.15);
    cg.gain.linearRampToValueAtTime(0.24, now + 0.28);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
    creak.connect(cg); cg.connect(this.sfxGain);
    creak.start(now + 0.15); creak.stop(now + 0.95);
  }

  playBlastDoorOpen() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    // Hydraulic air hiss + heavy steel motor grinding open
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(1400, now);
    flt.frequency.exponentialRampToValueAtTime(420, now + 0.95);
    flt.Q.value = 2.4;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.01, now);
    ng.gain.linearRampToValueAtTime(0.28, now + 0.08);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    src.connect(flt); flt.connect(ng); ng.connect(this.sfxGain);
    src.start(now); src.stop(now + 1.15);

    const rum = this.ctx.createOscillator();
    rum.type = 'sawtooth';
    rum.frequency.setValueAtTime(58, now + 0.08);
    rum.frequency.linearRampToValueAtTime(42, now + 1.35);
    const rf = this.ctx.createBiquadFilter();
    rf.type = 'lowpass'; rf.frequency.value = 160;
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.32, now + 0.08);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
    rum.connect(rf); rf.connect(rg); rg.connect(this.sfxGain);
    rum.start(now + 0.08); rum.stop(now + 1.48);
  }

  playWeldingSparks() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    // High-frequency acetylene torch hiss & sizzling sparks + steel drop
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'highpass'; flt.frequency.value = 2200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.30, now + 0.08);
    g.gain.linearRampToValueAtTime(0.18, now + 0.55);
    g.gain.linearRampToValueAtTime(0.32, now + 0.85);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    src.connect(flt); flt.connect(g); g.connect(this.sfxGain);
    src.start(now); src.stop(now + 1.28);

    const drop = this.ctx.createOscillator();
    drop.type = 'triangle';
    drop.frequency.setValueAtTime(220, now + 1.05);
    drop.frequency.exponentialRampToValueAtTime(48, now + 1.35);
    const dg = this.ctx.createGain();
    dg.gain.setValueAtTime(0.42, now + 1.05);
    dg.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
    drop.connect(dg); dg.connect(this.sfxGain);
    drop.start(now + 1.05); drop.stop(now + 1.42);
  }

  playC4Explosion() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    // Massive breaching shockwave sub-boom + concrete debris roar
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118, now);
    sub.frequency.exponentialRampToValueAtTime(20, now + 0.85);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.95, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    sub.connect(sg); sg.connect(this.sfxGain);
    sub.start(now); sub.stop(now + 1.0);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(1400, now);
    flt.frequency.exponentialRampToValueAtTime(120, now + 1.5);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.85, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
    src.connect(flt); flt.connect(ng); ng.connect(this.sfxGain);
    src.start(now); src.stop(now + 1.65);
  }

  playCreepyWhisper() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    // Breathy eerie formant whisper sweeping across left/right ear in pitch darkness!
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(1150 + Math.random() * 550, now);
    f1.frequency.linearRampToValueAtTime(580 + Math.random() * 260, now + 1.15);
    f1.Q.value = 6.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.25);
    g.gain.linearRampToValueAtTime(0.07, now + 0.65);
    g.gain.linearRampToValueAtTime(0.13, now + 0.92);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.45);

    src.connect(f1);
    if (this.ctx.createStereoPanner) {
      const pan = this.ctx.createStereoPanner();
      const side = Math.random() < 0.5 ? -0.82 : 0.82;
      pan.pan.setValueAtTime(side, now);
      pan.pan.linearRampToValueAtTime(-side * 0.45, now + 1.35);
      f1.connect(g);
      g.connect(pan);
      pan.connect(this.ambientGain);
    } else {
      f1.connect(g);
      g.connect(this.ambientGain);
    }
    src.start(now);
    src.stop(now + 1.5);
  }

  playMetalScrape() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    // Unsettling claw/pipe dragging across rusted steel in the dark!
    [820, 1290, 2140].forEach((baseFreq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.linearRampToValueAtTime(baseFreq * (0.76 + i * 0.09), now + 1.1);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = baseFreq * 1.05;
      flt.Q.value = 14;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.055 / (i + 1), now + 0.2);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.18);
      osc.connect(flt); flt.connect(g); g.connect(this.ambientGain);
      osc.start(now); osc.stop(now + 1.22);
    });
  }

  playJumpScare() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    // Sudden sub-bass chest slam + dissonant shriek when a zombie lunges out of pitch blackness!
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + 0.42);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.62, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    sub.connect(sg); sg.connect(this.sfxGain);
    sub.start(now); sub.stop(now + 0.48);

    [610, 648, 1340, 1415].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.66, now + 0.65);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass'; flt.frequency.value = 1450; flt.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(flt); flt.connect(g); g.connect(this.sfxGain);
      osc.start(now); osc.stop(now + 0.75);
    });
  }

  updateHorrorTension(dt, nearestEnemyDist, playerHp, indoors = false) {
    if (!this.initialized) return;
    // Dynamic heartbeat + oppressive sub-bass dread swell when stalked or wounded!
    const danger = Math.max(
      nearestEnemyDist < 17 ? 1 - nearestEnemyDist / 17 : 0,
      playerHp < 45 ? 1 - playerHp / 45 : 0
    );
    if (this.droneGain && this.ctx) {
      const targetDrone = 0.14 + danger * 0.18 + (indoors ? 0.04 : 0);
      this.droneGain.gain.setTargetAtTime(targetDrone, this.ctx.currentTime, 0.25);
    }
    if (danger > 0.14) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.playHeartbeat(Math.min(1, danger + 0.24));
        if (danger > 0.52 && Math.random() < 0.35) this.playBreath(danger * 0.85);
        this.heartbeatTimer = Math.max(0.36, 1.02 - danger * 0.62);
      }
    }

    // Eerie psychological horror events: close whispers indoors, scraping pipes, slams & distant shrieks!
    this.ambientEventTimer -= dt;
    if (this.ambientEventTimer <= 0) {
      this.ambientEventTimer = (indoors ? 5.5 : 7.5) + Math.random() * 10.5;
      const r = Math.random();
      if (indoors && r < 0.38) {
        this.playCreepyWhisper();
      } else if (r < 0.58) {
        this.playMetalScrape();
      } else if (r < 0.76) {
        this.playDistantBang();
      } else {
        this.playMonsterSound(Math.random() < 0.5 ? 'screech' : 'growl', 15 + Math.random() * 14);
      }
    }
  }
}
