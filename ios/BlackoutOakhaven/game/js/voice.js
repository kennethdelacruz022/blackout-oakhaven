// BLACKOUT: OAKHAVEN — Low-Latency Push-To-Talk Squad Voice Chat (G.711 u-Law 8kHz)
// Works seamlessly over Direct WebRTC P2P UDP, Global MQTT Relay, and Local LAN WebSocket.

const VOICE_SAMPLE_RATE = 8000;
const FRAME_SAMPLES = 800; // 100ms per voice frame (~800 bytes raw u-law -> ~10 packets/sec while talking)

// Precomputed 256-entry G.711 u-law decode LUT (-1.0 .. +1.0)
const MULAW_DECODE = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const u = (~i) & 0xff;
  const sign = (u & 0x80) ? -1 : 1;
  const exponent = (u >> 4) & 0x07;
  const mantissa = u & 0x0f;
  const mag = ((mantissa << 3) + 0x84) << exponent;
  MULAW_DECODE[i] = (sign * (mag - 0x84)) / 32768;
}

function encodeMuLawSample(sample) {
  let s = Math.max(-1, Math.min(1, sample)) * 32767;
  let sign = 0;
  if (s < 0) {
    sign = 0x80;
    s = -s;
  }
  if (s > 32635) s = 32635;
  s += 0x84;
  let exponent = 7;
  for (let expMask = 0x4000; (s & expMask) === 0 && exponent > 0; exponent--, expMask >>= 1) {}
  const mantissa = (s >> (exponent + 3)) & 0x0f;
  return (~(sign | (exponent << 4) | mantissa)) & 0xff;
}

function bytesToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export class SquadVoiceChat {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.enabled = true;
    this.volume = 1.0;
    this.masterVolume = 0.82;
    this.radioFilter = true;

    this.ctx = null;
    this.voiceOutGain = null;
    this.hpFilter = null;
    this.lpFilter = null;
    this.compressor = null;

    // Capture state (lazy-initialized on first PTT press!)
    this.stream = null;
    this.sourceNode = null;
    this.procNode = null;
    this.muteSink = null;
    this.micPending = false;
    this.micError = '';
    this.isTalking = false;
    this.wantTalk = false;
    this.selfLevel = 0;

    // Resampling & frame accumulation buffer
    this._accBuf = new Uint8Array(FRAME_SAMPLES);
    this._accLen = 0;
    this._resampleFrac = 0;
    this._prevSample = 0;
    this._peakAcc = 0;

    // Active remote speaker jitter buffers: peerId -> { name, nextTime, lastRx, level }
    this.speakers = new Map();
    this._pruneTimer = null;
  }

  _ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      this.hpFilter = this.ctx.createBiquadFilter();
      this.hpFilter.type = 'highpass';
      this.hpFilter.frequency.value = 280;

      this.lpFilter = this.ctx.createBiquadFilter();
      this.lpFilter.type = 'lowpass';
      this.lpFilter.frequency.value = 3400;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -18;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4.5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.12;

      this.voiceOutGain = this.ctx.createGain();
      this.hpFilter.connect(this.lpFilter);
      this.lpFilter.connect(this.compressor);
      this.compressor.connect(this.voiceOutGain);
      this.voiceOutGain.connect(this.ctx.destination);
      this._applyOutputParams();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setSettings(settings = {}) {
    if (settings.voiceEnabled !== undefined) this.enabled = Boolean(settings.voiceEnabled);
    if (settings.voiceVolume !== undefined) this.volume = Math.max(0, Math.min(1.5, Number(settings.voiceVolume) || 0));
    if (settings.masterVolume !== undefined) this.masterVolume = Math.max(0, Math.min(1, Number(settings.masterVolume) || 0));
    if (settings.voiceRadioFilter !== undefined) this.radioFilter = Boolean(settings.voiceRadioFilter);
    if (!this.enabled && this.isTalking) this.stopTalk(false);
    this._applyOutputParams();
  }

  _applyOutputParams() {
    if (!this.ctx || !this.voiceOutGain) return;
    const now = this.ctx.currentTime;
    const targetGain = this.enabled ? Math.min(1.8, this.masterVolume * this.volume * 1.25) : 0;
    this.voiceOutGain.gain.setTargetAtTime(targetGain, now, 0.02);
    if (this.hpFilter && this.lpFilter) {
      this.hpFilter.frequency.setTargetAtTime(this.radioFilter ? 280 : 65, now, 0.02);
      this.lpFilter.frequency.setTargetAtTime(this.radioFilter ? 3400 : 7800, now, 0.02);
    }
  }

  _playSquelch(keyDown = true) {
    if (!this.enabled) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(keyDown ? 860 : 740, now);
      osc.frequency.exponentialRampToValueAtTime(keyDown ? 1240 : 480, now + 0.036);
      const vol = Math.min(0.16, 0.09 * this.masterVolume * Math.max(0.4, this.volume));
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.044);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.048);
    } catch {}
  }

  async _ensureMic() {
    if (this.stream && this.procNode) return true;
    if (this.micPending) return false;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      this.micError = 'Microphone not supported on this device.';
      this.cb.onError?.(this.micError);
      return false;
    }
    this.micPending = true;
    this.micError = '';
    try {
      const ctx = this._ensureContext();
      if (!ctx) throw new Error('AudioContext unavailable');

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1
        },
        video: false
      });

      this.stream = stream;
      this.sourceNode = ctx.createMediaStreamSource(stream);
      // ScriptProcessorNode(2048) works reliably across Android WebView, iOS WKWebView (custom scheme), and all browsers!
      this.procNode = ctx.createScriptProcessor(2048, 1, 1);
      this.muteSink = ctx.createGain();
      this.muteSink.gain.value = 0;

      this.procNode.onaudioprocess = (ev) => {
        if (!this.isTalking || !this.enabled) return;
        const input = ev.inputBuffer.getChannelData(0);
        const inRate = ev.inputBuffer.sampleRate || ctx.sampleRate || 48000;
        const ratio = inRate / VOICE_SAMPLE_RATE;

        let pos = this._resampleFrac;
        let peak = this._peakAcc;
        while (pos < input.length) {
          const i0 = Math.floor(pos);
          const i1 = Math.min(input.length - 1, i0 + 1);
          const frac = pos - i0;
          const raw = input[i0] + (input[i1] - input[i0]) * frac;
          // Gentle 1-pole smoothing to reduce aliasing when decimating 48kHz -> 8kHz
          const filt = this._prevSample * 0.25 + raw * 0.75;
          this._prevSample = filt;

          const boosted = Math.max(-1, Math.min(1, filt * 1.45));
          const absV = Math.abs(boosted);
          if (absV > peak) peak = absV;

          this._accBuf[this._accLen++] = encodeMuLawSample(boosted);
          if (this._accLen >= FRAME_SAMPLES) {
            this._emitFrame(this._accBuf.subarray(0, this._accLen), peak);
            this._accLen = 0;
            peak = 0;
          }
          pos += ratio;
        }
        this._resampleFrac = pos - input.length;
        this._peakAcc = peak;
      };

      this.sourceNode.connect(this.procNode);
      this.procNode.connect(this.muteSink);
      this.muteSink.connect(ctx.destination);
      this.micPending = false;
      return true;
    } catch (err) {
      this.micPending = false;
      this.wantTalk = false;
      this.isTalking = false;
      const name = err?.name || '';
      this.micError = (name === 'NotAllowedError' || name === 'PermissionDeniedError')
        ? 'Microphone permission denied. Allow mic access to use Voice Chat.'
        : 'Could not access microphone on this device.';
      this.cb.onError?.(this.micError);
      this.cb.onStateChange?.();
      return false;
    }
  }

  _emitFrame(bytes, peak) {
    this.selfLevel = Math.min(1, peak * 1.4);
    const b64 = bytesToBase64(bytes);
    this.cb.onFrame?.(b64, VOICE_SAMPLE_RATE, this.selfLevel);
    this.cb.onStateChange?.();
  }

  async startTalk() {
    if (!this.enabled) {
      this.cb.onError?.('Voice Chat is muted in Settings > Audio.');
      return false;
    }
    this.wantTalk = true;
    this._ensureContext();

    if (!this.stream || !this.procNode) {
      const ok = await this._ensureMic();
      if (!ok || !this.wantTalk) {
        this._setMicTracksEnabled(false);
        return false;
      }
    }

    if (this.isTalking) return true;
    this._setMicTracksEnabled(true);
    this._accLen = 0;
    this._resampleFrac = 0;
    this._peakAcc = 0;
    this.selfLevel = 0.25;
    this.isTalking = true;
    this._playSquelch(true);
    this.cb.onStateChange?.();
    return true;
  }

  stopTalk(sendEnd = true) {
    this.wantTalk = false;
    if (!this.isTalking) {
      this._setMicTracksEnabled(false);
      return;
    }
    if (this._accLen >= 160) {
      this._emitFrame(this._accBuf.subarray(0, this._accLen), this._peakAcc);
    }
    this._accLen = 0;
    this._peakAcc = 0;
    this.selfLevel = 0;
    this.isTalking = false;
    this._setMicTracksEnabled(false);
    this._playSquelch(false);
    if (sendEnd) this.cb.onTalkEnd?.();
    this.cb.onStateChange?.();
  }

  _setMicTracksEnabled(enabled) {
    if (!this.stream) return;
    try {
      for (const tr of this.stream.getAudioTracks()) {
        tr.enabled = Boolean(enabled);
      }
    } catch {}
  }

  receiveFrame(peerId, peerName, b64Data, sampleRate = VOICE_SAMPLE_RATE) {
    if (!peerId || !b64Data || !this.enabled) return;
    const ctx = this._ensureContext();
    if (!ctx || !this.hpFilter) return;

    let bytes;
    try {
      bytes = base64ToBytes(b64Data);
    } catch {
      return;
    }
    if (!bytes.length || bytes.length > 4096) return;

    const sr = Math.max(6000, Math.min(24000, Number(sampleRate) || VOICE_SAMPLE_RATE));
    const buf = ctx.createBuffer(1, bytes.length, sr);
    const ch = buf.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < bytes.length; i++) {
      const v = MULAW_DECODE[bytes[i]];
      ch[i] = v;
      const av = Math.abs(v);
      if (av > peak) peak = av;
    }

    const nowAudio = ctx.currentTime;
    const nowWall = Date.now();
    let sp = this.speakers.get(peerId);
    const freshBurst = !sp || (nowWall - sp.lastRx) > 550;
    if (!sp) {
      sp = { id: peerId, name: peerName || peerId, nextTime: 0, lastRx: nowWall, level: peak };
      this.speakers.set(peerId, sp);
    } else {
      if (peerName) sp.name = peerName;
      sp.lastRx = nowWall;
      sp.level = Math.min(1, peak * 1.4);
    }

    if (freshBurst) this._playSquelch(true);

    // Smooth jitter buffer: small 45ms lead-in on fresh burst, resync if drifted > 350ms
    if (sp.nextTime < nowAudio + 0.015 || sp.nextTime > nowAudio + 0.35) {
      sp.nextTime = nowAudio + 0.045;
    }

    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.hpFilter);
      src.start(sp.nextTime);
      sp.nextTime += buf.duration;
    } catch {}

    this._ensurePruneLoop();
    this.cb.onStateChange?.();
  }

  receiveTalkEnd(peerId) {
    if (!peerId) return;
    if (this.speakers.delete(peerId)) {
      this._playSquelch(false);
      this.cb.onStateChange?.();
    }
  }

  _ensurePruneLoop() {
    if (this._pruneTimer) return;
    this._pruneTimer = setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [pid, sp] of this.speakers.entries()) {
        if (now - sp.lastRx > 750) {
          this.speakers.delete(pid);
          changed = true;
        }
      }
      if (this.speakers.size === 0) {
        clearInterval(this._pruneTimer);
        this._pruneTimer = null;
      }
      if (changed) this.cb.onStateChange?.();
    }, 220);
  }

  getActiveSpeakers() {
    const now = Date.now();
    const out = [];
    for (const sp of this.speakers.values()) {
      if (now - sp.lastRx <= 750) out.push({ id: sp.id, name: sp.name, level: sp.level });
    }
    return out;
  }

  clearSpeakers() {
    this.speakers.clear();
    this.cb.onStateChange?.();
  }

  dispose() {
    this.stopTalk(false);
    if (this._pruneTimer) { clearInterval(this._pruneTimer); this._pruneTimer = null; }
    if (this.stream) {
      try { for (const tr of this.stream.getTracks()) tr.stop(); } catch {}
      this.stream = null;
    }
    if (this.procNode) { try { this.procNode.disconnect(); } catch {} this.procNode = null; }
    if (this.sourceNode) { try { this.sourceNode.disconnect(); } catch {} this.sourceNode = null; }
    if (this.muteSink) { try { this.muteSink.disconnect(); } catch {} this.muteSink = null; }
  }
}
