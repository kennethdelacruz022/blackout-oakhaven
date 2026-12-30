// BLACKOUT: OAKHAVEN — Global Public Online Multiplayer + Live Server Browser + LAN Server
// Up to 4 players worldwide: create public servers that instantly appear in the Server List,
// join any open server or mid-match room, tap Quick Match, or join via Room Code.

import { MAX_PLAYERS } from './config.js';

// Unified Worldwide Pool: pairs a real Asia-Pacific Taiwan GCP relay (port 443, ~20–35ms in PH/SEA)
// with the Global EMQX anchor on the SAME topics so everyone shares one server list while
// automatically routing realtime traffic over whichever relay has the lowest ping!
const PUBLIC_BROKERS = [
  'wss://mqtt1.webduino.io/mqtt',     // APAC Primary: Google Cloud Taiwan (asia-east1, port 443)
  'wss://broker.emqx.io:8084/mqtt',   // Global Anchor: AWS US-West / EU-West
  'wss://mqttgo.io:8084/mqtt',        // APAC Backup: Taiwan HiveMQ CE
  'wss://broker.hivemq.com:8884/mqtt' // Global Fallback: AWS Frankfurt
];

const PUBLIC_ROOMS_PREFIX = 'blackout_oakhaven/v2/rooms/';
const PUBLIC_ROOMS_WILDCARD = 'blackout_oakhaven/v2/rooms/+';
const PUBLIC_QUERY_TOPIC = 'blackout_oakhaven/v2/room_query';
const GAME_ROOM_PREFIX = 'blackout_oakhaven/v2/game/';
const INBOX_PREFIX = 'blackout_oakhaven/v2/inbox/';
const INBOX_NAME_PREFIX = 'blackout_oakhaven/v2/inbox_name/';
const GLOBAL_CHAT_TOPIC = 'blackout_oakhaven/v2/global_chat';
const LOBBY_PRESENCE_TOPIC = 'blackout_oakhaven/v2/lobby_presence';
const LOBBY_PRESENCE_PREFIX = 'blackout_oakhaven/v2/online/';
const LOBBY_PRESENCE_WILDCARD = 'blackout_oakhaven/v2/online/+';

const RTC_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.miwifi.com:3478' }
];

const UTF8_ENCODER = new TextEncoder();
const UTF8_DECODER = new TextDecoder();

function normalizeNameKey(name) {
  return String(name || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
}

function encodeUtf8(str) { return UTF8_ENCODER.encode(str); }

function encodeString(str) {
  const bytes = encodeUtf8(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function encodeRemainingLength(len) {
  const bytes = [];
  let x = len;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    bytes.push(digit);
  } while (x > 0);
  return new Uint8Array(bytes);
}

function concatBytes(...arrays) {
  let total = 0;
  for (const a of arrays) total += a.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of arrays) { out.set(a, off); off += a.length; }
  return out;
}

function buildMqttConnect(clientId, keepAliveSec = 60) {
  const vh = concatBytes(
    encodeString('MQTT'),
    new Uint8Array([0x04, 0x02, (keepAliveSec >> 8) & 0xff, keepAliveSec & 0xff])
  );
  const pl = encodeString(clientId);
  return concatBytes(new Uint8Array([0x10]), encodeRemainingLength(vh.length + pl.length), vh, pl);
}

function buildMqttSubscribe(packetId, topic) {
  const vh = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const pl = concatBytes(encodeString(topic), new Uint8Array([0x00]));
  return concatBytes(new Uint8Array([0x82]), encodeRemainingLength(vh.length + pl.length), vh, pl);
}

function buildMqttUnsubscribe(packetId, topic) {
  const vh = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const pl = encodeString(topic);
  return concatBytes(new Uint8Array([0xa2]), encodeRemainingLength(vh.length + pl.length), vh, pl);
}

function buildMqttPublish(topic, textPayload, retain = false) {
  const tBytes = encodeString(topic);
  const pBytes = encodeUtf8(textPayload);
  const flag = retain ? 0x31 : 0x30;
  return concatBytes(new Uint8Array([flag]), encodeRemainingLength(tBytes.length + pBytes.length), tBytes, pBytes);
}

export class MultiplayerClient {
  constructor(callbacks, identity = {}) {
    this.cb = callbacks || {};
    this.playerId = (identity.playerId && String(identity.playerId).trim()) || ('BO-' + Math.random().toString(36).slice(2, 7).toUpperCase());
    this.playerName = (identity.playerName && String(identity.playerName).trim().slice(0, 14)) || 'OP-101';
    this.roomCode = '';
    this.isPublicRoom = true;

    // Room metadata displayed in the Server List
    this.mapId = 'village';
    this.mapName = 'OAKHAVEN TOWN';
    this.difficulty = 'normal';
    this.diffTag = 'NORMAL';
    this.missionId = 'blackout_protocol';
    this.missionTitle = 'CH.1 — BLACKOUT PROTOCOL';
    this.inGame = false;

    // Host ownership tracking (prevents joining guests from stealing host or overwriting server list!)
    this.isRoomCreator = false;
    this.hostId = null;
    this.joinGraceUntil = 0;

    // Game room connection
    this.mode = 'offline';
    this.connected = false;
    this.ws = null;
    this.activeBrokerUrl = '';
    this.targetBrokerUrl = '';
    this.topic = '';
    this.rxBuffer = new Uint8Array(0);
    this.peers = new Map();
    this.rtcPeers = new Map(); // peerId -> WebRTC direct P2P UDP mesh link
    this.pingMs = 0;
    this.lastPingSent = 0;
    this.brokerIndex = 0;
    this.preferredBrokerIdx = 0;
    this.pktSeq = 1;

    // Worldwide server browser + social inbox dual-broker pool
    this.dirPool = new Map(); // brokerUrl -> { url, ws, rx, connected, pktSeq, reconnectTimer, pingSentAt, rttMs, rttSamples, lastPeerRx }
    this.dirWs = null;
    this.dirConnected = false;
    this.dirBrokerUrl = '';
    this.dirPingInterval = null;
    this.dirPruneInterval = null;
    this.dirPresenceInterval = null;
    this.publicRooms = new Map();

    // Friends live presence cache + inbox/chat message deduplication + global online user directory
    this.friendIds = [];
    this.friendPresence = new Map();
    this.onlineUsers = new Map(); // playerId -> { id, name, room, inGame, mapName, ts }
    this._seenInboxIds = new Map(); // msgId -> ts
    this._seenChatIds = new Map(); // msgId -> ts
    this._msgSeq = 1;
    this._lastPresenceReplyAt = 0;

    // Room timers
    this.pingInterval = null;
    this.heartbeatInterval = null;
    this._pingTick = 0;

    // Auto-recover connections on Android app resume / network return
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('online', () => this.refreshPublicRooms());
      window.addEventListener('android-resume', () => this.refreshPublicRooms());
      window.addEventListener('pagehide', () => {
        this.announceLobbyPresence(true);
        if (this.connected && this.isHost && this.isPublicRoom && this.peers.size === 0) {
          this._announcePublicRoom(true);
        }
      });
    }
  }

  get clientId() { return this.playerId; }
  get isOnline() { return this.connected && this.mode !== 'offline'; }
  get isP2PActive() {
    if (!this.connected || this.peers.size === 0) return false;
    for (const rp of this.rtcPeers.values()) {
      if (!rp.closed && (rp.fastOpen || rp.relOpen)) return true;
    }
    return false;
  }
  get isDirectoryOnline() {
    for (const s of this.dirPool.values()) {
      if (s.connected && s.ws && s.ws.readyState === WebSocket.OPEN) return true;
    }
    return false;
  }
  get playerCount() { return 1 + this.peers.size; }
  get isHost() {
    if (!this.isOnline) return true;
    if (this.hostId) return this.hostId === this.playerId;
    if (!this.isRoomCreator && Date.now() < this.joinGraceUntil) return false;
    const allIds = [this.playerId, ...this.peers.keys()].sort();
    return allIds[0] === this.playerId;
  }

  setIdentity(playerId, playerName) {
    const prevNameKey = normalizeNameKey(this.playerName);
    if (playerId && String(playerId).trim()) this.playerId = String(playerId).trim();
    if (playerName && String(playerName).trim()) this.playerName = String(playerName).trim().slice(0, 14);
    const nextNameKey = normalizeNameKey(this.playerName);

    // Subscribe to the new name-based inbox on every active directory broker!
    if (nextNameKey && nextNameKey !== prevNameKey) {
      for (const s of this.dirPool.values()) {
        if (s.connected && s.ws && s.ws.readyState === WebSocket.OPEN) {
          try { s.ws.send(buildMqttSubscribe(++s.pktSeq, INBOX_NAME_PREFIX + nextNameKey)); } catch {}
        }
      }
    }

    if (this.isOnline) {
      this.send({
        t: 'hb',
        name: this.playerName,
        hostId: this.isHost ? this.playerId : (this.hostId || '')
      });
      if (this.isHost && this.isPublicRoom) this._announcePublicRoom(false);
    }
    if (this.isDirectoryOnline) {
      this.announceLobbyPresence();
      if (this.friendIds.length > 0) this.broadcastPresenceToFriends(this.friendIds);
    }
  }

  setFriendIds(ids) {
    this.friendIds = Array.isArray(ids) ? [...new Set(ids.filter(Boolean))] : [];
    if (this.isDirectoryOnline && this.friendIds.length > 0) {
      this.pingFriends(this.friendIds);
    }
  }

  generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  setRoomMeta(meta = {}) {
    if (meta.mapId !== undefined) this.mapId = meta.mapId;
    if (meta.mapName !== undefined) this.mapName = meta.mapName;
    if (meta.difficulty !== undefined) this.difficulty = meta.difficulty;
    if (meta.diffTag !== undefined) this.diffTag = meta.diffTag;
    if (meta.missionId !== undefined) this.missionId = meta.missionId;
    if (meta.missionTitle !== undefined) this.missionTitle = meta.missionTitle;
    if (meta.inGame !== undefined) this.inGame = Boolean(meta.inGame);
    if (this.isOnline && this.isHost && this.isPublicRoom) {
      this._announcePublicRoom(false);
    }
    if (this.isDirectoryOnline) {
      this.announceLobbyPresence();
      if (this.friendIds.length > 0) this.broadcastPresenceToFriends(this.friendIds);
    }
  }

  setMissionMeta(missionId, missionTitle) {
    this.setRoomMeta({ missionId, missionTitle });
  }

  // =========================================================================
  // SOCIAL INBOX: MULTI-BROKER FRIEND REQUESTS, PRESENCE & ROOM INVITES
  // =========================================================================
  _publishAllDir(topic, textPayload, retain = false) {
    let sentCount = 0;
    const pkt = buildMqttPublish(topic, textPayload, retain);
    const usedUrls = new Set();
    for (const s of this.dirPool.values()) {
      if (s.connected && s.ws && s.ws.readyState === WebSocket.OPEN) {
        try {
          s.ws.send(pkt);
          sentCount++;
          usedUrls.add(s.url);
        } catch {}
      }
    }
    if (this.mode === 'mqtt' && this.ws && this.ws.readyState === WebSocket.OPEN && !usedUrls.has(this.activeBrokerUrl)) {
      try {
        this.ws.send(pkt);
        sentCount++;
      } catch {}
    }
    return sentCount > 0;
  }

  _recordRttSample(samples, rawMs) {
    const ms = Math.max(1, Math.min(3500, Math.round(rawMs)));
    samples.push(ms);
    if (samples.length > 5) samples.shift();
    const sorted = [...samples].sort((a, b) => a - b);
    // Use lowest of 1-2 samples or 2nd-lowest of 3+ (trimmed-min filters main-thread GC/frame spikes!)
    return sorted.length >= 3 ? sorted[1] : sorted[0];
  }

  _pingSlot(slot) {
    if (!slot || !slot.connected || !slot.ws || slot.ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    if (slot.pingSentAt > 0 && now - slot.pingSentAt < 2200) return;
    slot.pingSentAt = now;
    try { slot.ws.send(new Uint8Array([0xc0, 0x00])); } catch { slot.pingSentAt = 0; }
  }

  _recomputeBestPing() {
    // 1. Prefer live Direct WebRTC P2P UDP RTT whenever connected to peers via P2P!
    if (this.connected && this.peers.size > 0) {
      let bestP2p = 0;
      for (const rp of this.rtcPeers.values()) {
        if (!rp.closed && (rp.fastOpen || rp.relOpen) && rp.rttMs > 0) {
          if (bestP2p === 0 || rp.rttMs < bestP2p) bestP2p = rp.rttMs;
        }
      }
      if (bestP2p > 0) {
        this.pingMs = bestP2p;
        this.cb.onPing?.(this.pingMs);
        return;
      }
    }

    // 2. Otherwise use lowest-RTT live MQTT relay broker
    const now = Date.now();
    let bestPeerRtt = Infinity;
    let bestAnyRtt = Infinity;
    for (const s of this.dirPool.values()) {
      if (!s.connected || !s.rttMs) continue;
      if (s.rttMs < bestAnyRtt) bestAnyRtt = s.rttMs;
      if (s.lastPeerRx > 0 && (now - s.lastPeerRx) < 8000 && s.rttMs < bestPeerRtt) {
        bestPeerRtt = s.rttMs;
      }
    }
    const chosen = bestPeerRtt < Infinity ? bestPeerRtt : (bestAnyRtt < Infinity ? bestAnyRtt : 0);
    if (chosen > 0) {
      this.pingMs = chosen;
      this.cb.onPing?.(this.pingMs);
    }
  }

  // Routes high-frequency realtime packets (state / enemies) ONLY over the single lowest-RTT
  // broker carrying live peer traffic, with TCP bufferedAmount guard to eliminate cellular bufferbloat!
  _publishFastestDir(topic, textPayload, maxBuffered = 1536) {
    const now = Date.now();
    let bestPeerSlot = null;
    let bestPeerRtt = Infinity;
    let bestAnySlot = null;
    let bestAnyRtt = Infinity;
    for (const s of this.dirPool.values()) {
      if (!s.connected || !s.ws || s.ws.readyState !== WebSocket.OPEN) continue;
      const rtt = s.rttMs || 999;
      if (rtt < bestAnyRtt) { bestAnyRtt = rtt; bestAnySlot = s; }
      if (s.lastPeerRx > 0 && (now - s.lastPeerRx) < 6000 && rtt < bestPeerRtt) {
        bestPeerRtt = rtt;
        bestPeerSlot = s;
      }
    }
    const chosen = bestPeerSlot || bestAnySlot;
    if (chosen) {
      // Drop redundant realtime frame if socket TCP queue is backed up (prevents cellular bufferbloat ping spikes!)
      if (chosen.ws.bufferedAmount > maxBuffered) return false;
      try {
        chosen.ws.send(buildMqttPublish(topic, textPayload, false));
        return true;
      } catch {}
    }
    return this._publishAllDir(topic, textPayload, false);
  }

  _publishInbox(targetId, payloadObj, targetName = '') {
    if (!targetId && !targetName) return false;
    if (targetId && targetId === this.playerId) return false;
    const msgId = payloadObj.msgId || `${this.playerId}_${Date.now()}_${++this._msgSeq}`;
    const text = JSON.stringify({ ...payloadObj, msgId });
    let anySent = false;

    if (targetId) {
      if (this._publishAllDir(INBOX_PREFIX + targetId, text, false)) anySent = true;
    }
    // Also publish to name-based inbox when targeting by player name (or non-BO- ID)!
    const nameKey = normalizeNameKey(targetName || (targetId && !String(targetId).startsWith('BO-') ? targetId : ''));
    if (nameKey && nameKey !== normalizeNameKey(this.playerName)) {
      if (this._publishAllDir(INBOX_NAME_PREFIX + nameKey, text, false)) anySent = true;
    }
    return anySent;
  }

  _buildPresencePayload(type = 'presence_pong') {
    return {
      t: type,
      fromId: this.playerId,
      fromName: this.playerName,
      room: this.isOnline ? this.roomCode : '',
      brokerUrl: this.isOnline ? (this.activeBrokerUrl || this.dirBrokerUrl || PUBLIC_BROKERS[0]) : '',
      inGame: this.inGame,
      mapId: this.mapId,
      mapName: this.mapName,
      difficulty: this.difficulty,
      diffTag: this.diffTag,
      missionId: this.missionId,
      missionTitle: this.missionTitle,
      players: this.isOnline ? this.playerCount : 0,
      maxPlayers: MAX_PLAYERS,
      ts: Date.now()
    };
  }

  sendFriendRequest(targetId, targetName = '') {
    return this._publishInbox(targetId, {
      ...this._buildPresencePayload('friend_req'),
      t: 'friend_req'
    }, targetName);
  }

  acceptFriendRequest(targetId, targetName = '') {
    return this._publishInbox(targetId, {
      ...this._buildPresencePayload('friend_accept'),
      t: 'friend_accept'
    }, targetName);
  }

  sendRoomInvite(targetId, targetName = '') {
    if (!this.isOnline || !this.roomCode) return false;
    return this._publishInbox(targetId, {
      t: 'room_invite',
      fromId: this.playerId,
      fromName: this.playerName,
      room: this.roomCode,
      hostId: this.hostId || this.playerId,
      brokerUrl: this.activeBrokerUrl || this.dirBrokerUrl || PUBLIC_BROKERS[0],
      mapId: this.mapId,
      mapName: this.mapName,
      difficulty: this.difficulty,
      diffTag: this.diffTag,
      missionId: this.missionId,
      missionTitle: this.missionTitle,
      inGame: this.inGame,
      players: this.playerCount,
      maxPlayers: MAX_PLAYERS,
      ts: Date.now()
    }, targetName);
  }

  // =========================================================================
  // GLOBAL MAIN MENU CHAT & PRIVATE 1-ON-1 DIRECT MESSAGES (FRIENDS & RANDOM)
  // =========================================================================
  sendGlobalChat(rawText) {
    const text = String(rawText || '').trim().slice(0, 220);
    if (!text) return null;
    const msgId = `gc_${this.playerId}_${Date.now()}_${++this._msgSeq}`;
    const payload = {
      t: 'gchat',
      msgId,
      fromId: this.playerId,
      fromName: this.playerName,
      room: this.isOnline ? this.roomCode : '',
      inGame: Boolean(this.inGame),
      text,
      ts: Date.now()
    };
    this._seenChatIds.set(msgId, Date.now());
    this._publishAllDir(GLOBAL_CHAT_TOPIC, JSON.stringify(payload), false);
    return payload;
  }

  sendPrivateChat(targetId, targetName, rawText) {
    const text = String(rawText || '').trim().slice(0, 240);
    if (!text) return null;
    const cleanTargetId = String(targetId || '').trim();
    const cleanTargetName = String(targetName || '').trim();
    if (!cleanTargetId && !cleanTargetName) return null;
    const msgId = `dm_${this.playerId}_${Date.now()}_${++this._msgSeq}`;
    const payload = {
      t: 'dm',
      msgId,
      fromId: this.playerId,
      fromName: this.playerName,
      toId: cleanTargetId,
      toName: cleanTargetName,
      room: this.isOnline ? this.roomCode : '',
      inGame: Boolean(this.inGame),
      text,
      ts: Date.now()
    };
    this._seenInboxIds.set(msgId, Date.now());
    const sent = this._publishInbox(cleanTargetId, payload, cleanTargetName);
    return { ...payload, sent };
  }

  announceLobbyPresence(offline = false) {
    if (!this.isDirectoryOnline) return false;
    const perUserTopic = LOBBY_PRESENCE_PREFIX + this.playerId;
    if (offline) {
      this._publishAllDir(perUserTopic, '', true);
      return this._publishAllDir(LOBBY_PRESENCE_TOPIC, JSON.stringify({ t: 'lobby_leave', id: this.playerId, ts: Date.now() }), false);
    }
    const now = Date.now();
    const payload = {
      t: 'lobby_here',
      id: this.playerId,
      name: this.playerName,
      room: this.isOnline ? this.roomCode : '',
      inGame: Boolean(this.inGame),
      mapName: this.mapName,
      sentAt: now,
      ts: now
    };
    const raw = JSON.stringify(payload);
    // Retained per-player topic gives instant discovery (<100ms) for anyone joining or opening Chat;
    // legacy topic preserves compatibility with older clients!
    const okRet = this._publishAllDir(perUserTopic, raw, true);
    const okLeg = this._publishAllDir(LOBBY_PRESENCE_TOPIC, raw, false);
    return okRet || okLeg;
  }

  requestOnlineUsers() {
    if (!this.isDirectoryOnline) return false;
    const now = Date.now();
    const whois = JSON.stringify({
      t: 'lobby_whois',
      from: this.playerId,
      name: this.playerName,
      room: this.isOnline ? this.roomCode : '',
      inGame: Boolean(this.inGame),
      mapName: this.mapName,
      ts: now
    });
    this._publishAllDir(LOBBY_PRESENCE_TOPIC, whois, false);
    this.announceLobbyPresence(false);
    return true;
  }

  _recordOnlineUser(id, name, extra = {}) {
    if (!id || id === this.playerId) return;
    const prev = this.onlineUsers.get(id) || {};
    this.onlineUsers.set(id, {
      id,
      name: name || prev.name || id,
      room: extra.room !== undefined ? extra.room : (prev.room || ''),
      inGame: extra.inGame !== undefined ? Boolean(extra.inGame) : Boolean(prev.inGame),
      mapName: extra.mapName || prev.mapName || '',
      ts: extra.ts || Date.now()
    });
  }

  getOnlineUsers() {
    const now = Date.now();
    const merged = new Map();
    const addOrUpdate = (u) => {
      if (!u || !u.id || u.id === this.playerId) return;
      const prev = merged.get(u.id);
      if (!prev || (u.ts || 0) >= (prev.ts || 0)) {
        merged.set(u.id, {
          id: u.id,
          name: u.name || prev?.name || u.id,
          room: u.room || prev?.room || '',
          inGame: Boolean(u.inGame),
          mapName: u.mapName || prev?.mapName || '',
          ts: u.ts || now
        });
      }
    };

    // 1. Direct retained/heartbeat presence directory (fresh within 75s)
    for (const [, info] of this.onlineUsers.entries()) {
      if (now - info.ts <= 75000) addOrUpdate(info);
    }
    // 2. Active squad peers in our current online room
    for (const [pid, peer] of this.peers.entries()) {
      addOrUpdate({ id: pid, name: peer.name || pid, room: this.roomCode, inGame: this.inGame, mapName: this.mapName, ts: now });
    }
    // 3. Live public server hosts currently visible in the Server Browser
    for (const r of this.publicRooms.values()) {
      if (r.hostId && r.hostId !== this.playerId && (now - r.ts) < 25000) {
        addOrUpdate({ id: r.hostId, name: r.hostName || r.hostId, room: r.room, inGame: r.inGame, mapName: r.mapName, ts: r.ts });
      }
    }
    // 4. Fresh direct-inbox friend presence
    for (const p of this.friendPresence.values()) {
      if (p && p.id && p.id !== this.playerId && (now - p.ts) < 50000) {
        addOrUpdate({ id: p.id, name: p.name || p.id, room: p.room || '', inGame: p.inGame, mapName: p.mapName || '', ts: p.ts });
      }
    }

    return [...merged.values()].sort((a, b) => (b.ts - a.ts));
  }

  pingFriends(ids = this.friendIds) {
    if (!this.isDirectoryOnline || !Array.isArray(ids) || !ids.length) return;
    const payload = this._buildPresencePayload('presence_ping');
    for (const fid of ids) {
      if (fid && fid !== this.playerId) this._publishInbox(fid, payload);
    }
  }

  broadcastPresenceToFriends(ids = this.friendIds) {
    if (!this.isDirectoryOnline || !Array.isArray(ids) || !ids.length) return;
    const payload = this._buildPresencePayload('presence_pong');
    for (const fid of ids) {
      if (fid && fid !== this.playerId) this._publishInbox(fid, payload);
    }
  }

  _recordFriendPresence(data) {
    if (!data || !data.fromId || data.fromId === this.playerId) return;
    const rec = {
      id: data.fromId,
      name: data.fromName || data.fromId,
      room: data.room || '',
      brokerUrl: data.brokerUrl || this.dirBrokerUrl || PUBLIC_BROKERS[0],
      inGame: Boolean(data.inGame),
      mapId: data.mapId || 'village',
      mapName: data.mapName || 'OAKHAVEN TOWN',
      difficulty: data.difficulty || 'normal',
      diffTag: data.diffTag || 'NORMAL',
      missionId: data.missionId || 'blackout_protocol',
      missionTitle: data.missionTitle || 'CH.1 — BLACKOUT PROTOCOL',
      players: Number(data.players) || 0,
      maxPlayers: MAX_PLAYERS,
      ts: Date.now()
    };
    this.friendPresence.set(data.fromId, rec);
    if (data.fromName) {
      const nk = normalizeNameKey(data.fromName);
      if (nk) this.friendPresence.set(nk, rec);
    }
  }

  getFriendPresence(friendId) {
    const now = Date.now();
    // 1. If friend is currently in our active room as a peer, they are 100% online!
    const peer = this.peers.get(friendId);
    if (peer) {
      return {
        online: true,
        name: peer.name,
        room: this.roomCode,
        brokerUrl: this.activeBrokerUrl || this.dirBrokerUrl,
        inGame: this.inGame,
        mapId: this.mapId,
        mapName: this.mapName,
        difficulty: this.difficulty,
        diffTag: this.diffTag,
        missionId: this.missionId,
        players: this.playerCount,
        maxPlayers: MAX_PLAYERS
      };
    }
    // 2. If friend is currently hosting a live server in the Worldwide Server List!
    for (const r of this.publicRooms.values()) {
      if ((r.hostId === friendId || normalizeNameKey(r.hostName) === normalizeNameKey(friendId)) && (now - r.ts) < 18000) {
        return {
          online: true,
          name: r.hostName,
          room: r.room,
          brokerUrl: r.brokerUrl,
          inGame: r.inGame,
          mapId: r.mapId,
          mapName: r.mapName,
          difficulty: r.difficulty,
          diffTag: r.diffTag,
          missionId: r.missionId,
          players: r.players,
          maxPlayers: r.maxPlayers
        };
      }
    }
    // 3. Direct inbox presence cache (fresh within 36s)
    const p = this.friendPresence.get(friendId) || this.friendPresence.get(normalizeNameKey(friendId));
    if (p && (now - p.ts) < 36000) {
      return { ...p, online: true };
    }
    return { online: false, room: '', inGame: false };
  }

  // =========================================================================
  // GLOBAL PUBLIC SERVER BROWSER (Dual-Broker Pool + Lowest-RTT Promotion + Auto-Reconnect)
  // =========================================================================
  _syncPrimaryDirRef() {
    let primary = null;
    let bestRtt = Infinity;
    for (const url of PUBLIC_BROKERS) {
      const s = this.dirPool.get(url);
      if (s && s.connected && s.ws && s.ws.readyState === WebSocket.OPEN) {
        const score = s.rttMs > 0 ? s.rttMs : 9999;
        if (!primary || score < bestRtt) {
          primary = s;
          bestRtt = score;
        }
      }
    }
    if (primary) {
      this.dirWs = primary.ws;
      this.dirConnected = true;
      this.dirBrokerUrl = primary.url;
      const idx = PUBLIC_BROKERS.indexOf(primary.url);
      if (idx >= 0) this.preferredBrokerIdx = idx;
      this.cb.onBrowserState?.('live', primary.url);
    } else {
      this.dirWs = null;
      this.dirConnected = false;
      const anyConnecting = [...this.dirPool.values()].some((s) => s.ws && s.ws.readyState === WebSocket.CONNECTING);
      this.cb.onBrowserState?.(anyConnecting ? 'scanning' : 'offline', '');
    }
  }

  startPublicBrowser() {
    if (!this.dirPruneInterval) {
      this.dirPruneInterval = setInterval(() => {
        const now = Date.now();
        let changed = false;
        for (const [code, info] of this.publicRooms.entries()) {
          if (this.isOnline && this.isHost && this.isPublicRoom && code === this.roomCode) {
            info.ts = now;
            continue;
          }
          if (now - info.ts > 16000) {
            this.publicRooms.delete(code);
            changed = true;
          }
        }
        for (const [mid, ts] of this._seenInboxIds.entries()) {
          if (now - ts > 60000) this._seenInboxIds.delete(mid);
        }
        for (const [cid, ts] of this._seenChatIds.entries()) {
          if (now - ts > 60000) this._seenChatIds.delete(cid);
        }
        let usersChanged = false;
        for (const [uid, info] of this.onlineUsers.entries()) {
          if (now - info.ts > 75000) {
            this.onlineUsers.delete(uid);
            usersChanged = true;
          }
        }
        if (changed) this.cb.onPublicRooms?.(this.getPublicRoomList());
        if (usersChanged) this.cb.onOnlineUsers?.(this.getOnlineUsers());
      }, 2500);
    }

    if (!this.dirPingInterval) {
      this.dirPingInterval = setInterval(() => {
        for (const s of this.dirPool.values()) {
          if (s.connected) this._pingSlot(s);
        }
      }, 4000);
    }

    if (!this.dirPresenceInterval) {
      this.dirPresenceInterval = setInterval(() => {
        if (this.isDirectoryOnline) {
          if (this.friendIds.length > 0) this.pingFriends(this.friendIds);
          this.announceLobbyPresence();
          this.cb.onSocialTick?.();
        }
        this.cb.onFriendPresence?.();
      }, 6500);
    }

    // Connect simultaneously to primary & secondary global brokers so cross-broker splits never happen!
    const primaryTargets = PUBLIC_BROKERS.slice(0, 2);
    let anyStarted = false;
    for (const url of primaryTargets) {
      const s = this.dirPool.get(url);
      if (!s || !s.ws || (s.ws.readyState !== WebSocket.OPEN && s.ws.readyState !== WebSocket.CONNECTING)) {
        this._connectDirBroker(url);
        anyStarted = true;
      }
    }
    if (!anyStarted && this.isDirectoryOnline) {
      this._sendRoomQuery();
      this.requestOnlineUsers();
      this.pingFriends(this.friendIds);
    }
    this._syncPrimaryDirRef();
  }

  refreshPublicRooms() {
    this.startPublicBrowser();
    if (this.isDirectoryOnline) {
      for (const s of this.dirPool.values()) {
        if (s.connected) this._pingSlot(s);
      }
      this._sendRoomQuery();
      this.requestOnlineUsers();
      this.pingFriends(this.friendIds);
      this.cb.onSocialTick?.();
      if (this.isOnline && this.isHost && this.isPublicRoom) this._announcePublicRoom(false);
      this.cb.onPublicRooms?.(this.getPublicRoomList());
      this.cb.onOnlineUsers?.(this.getOnlineUsers());
    }
  }

  closeAllDir() {
    this.announceLobbyPresence(true);
    for (const s of this.dirPool.values()) {
      if (s.reconnectTimer) { clearTimeout(s.reconnectTimer); s.reconnectTimer = null; }
      if (s.ws) { try { s.ws.close(); } catch {} s.ws = null; }
      s.connected = false;
    }
    this.dirPool.clear();
    this.dirWs = null;
    this.dirConnected = false;
  }

  _sendRoomQuery() {
    const payload = JSON.stringify({ t: 'whois', from: this.playerId, ts: Date.now() });
    this._publishAllDir(PUBLIC_QUERY_TOPIC, payload, false);
  }

  getPublicRoomList() {
    const now = Date.now();
    return [...this.publicRooms.values()]
      .filter((r) => {
        if (this.isOnline && this.isHost && this.isPublicRoom && r.room === this.roomCode) return true;
        return r.players > 0 && r.players <= MAX_PLAYERS && (now - r.ts) < 18000;
      })
      .sort((a, b) => {
        const aMine = this.isOnline && a.room === this.roomCode ? 1 : 0;
        const bMine = this.isOnline && b.room === this.roomCode ? 1 : 0;
        if (aMine !== bMine) return bMine - aMine;
        return (b.players - a.players) || (b.ts - a.ts);
      });
  }

  _connectDirBroker(url) {
    let slot = this.dirPool.get(url);
    if (slot) {
      if (slot.reconnectTimer) { clearTimeout(slot.reconnectTimer); slot.reconnectTimer = null; }
      if (slot.ws) { try { slot.ws.close(); } catch {} }
    } else {
      slot = { url, ws: null, rx: new Uint8Array(0), connected: false, pktSeq: 1, reconnectTimer: null, pingSentAt: 0, rttMs: 0, rttSamples: [], lastPeerRx: 0 };
      this.dirPool.set(url, slot);
    }
    slot.rx = new Uint8Array(0);
    slot.connected = false;
    slot.pingSentAt = 0;
    slot.rttSamples = [];

    let opened = false;
    let ws;
    try {
      ws = new WebSocket(url, ['mqtt']);
      ws.binaryType = 'arraybuffer';
    } catch {
      this._onDirBrokerDown(slot);
      return;
    }
    slot.ws = ws;

    const failTimer = setTimeout(() => {
      if (!opened && slot.ws === ws) {
        try { ws.close(); } catch {}
        this._onDirBrokerDown(slot);
      }
    }, 5500);

    ws.onopen = () => {
      opened = true;
      clearTimeout(failTimer);
      if (slot.ws !== ws || this.dirPool.get(url) !== slot) { try { ws.close(); } catch {} return; }
      try {
        ws.send(buildMqttConnect('bo_dir_' + this.playerId + '_' + Math.floor(Math.random() * 99999), 60));
      } catch {}
    };

    ws.onmessage = (ev) => {
      if (slot.ws !== ws || this.dirPool.get(url) !== slot) return;
      slot.rx = concatBytes(slot.rx, new Uint8Array(ev.data));
      this._parseMqttStream(slot.rx, (nextBuf) => { slot.rx = nextBuf; }, (pktType, body, header) => {
        if (pktType === 2 && body.length >= 2 && body[1] === 0) {
          slot.connected = true;
          this._syncPrimaryDirRef();
          ws.send(buildMqttSubscribe(++slot.pktSeq, PUBLIC_ROOMS_WILDCARD));
          ws.send(buildMqttSubscribe(++slot.pktSeq, PUBLIC_QUERY_TOPIC));
          ws.send(buildMqttSubscribe(++slot.pktSeq, GLOBAL_CHAT_TOPIC));
          ws.send(buildMqttSubscribe(++slot.pktSeq, LOBBY_PRESENCE_WILDCARD));
          ws.send(buildMqttSubscribe(++slot.pktSeq, LOBBY_PRESENCE_TOPIC));
          ws.send(buildMqttSubscribe(++slot.pktSeq, INBOX_PREFIX + this.playerId));
          const nk = normalizeNameKey(this.playerName);
          if (nk) ws.send(buildMqttSubscribe(++slot.pktSeq, INBOX_NAME_PREFIX + nk));
          // Clean deferred RTT probes after initial subscribe/retained burst settles (fast startup lock!)
          setTimeout(() => { if (slot.ws === ws && slot.connected) this._pingSlot(slot); }, 320);
          setTimeout(() => { if (slot.ws === ws && slot.connected) this._pingSlot(slot); }, 1350);

          // Automatically subscribe (or re-subscribe after blip) to the active game room on EVERY live broker!
          if (this.mode === 'mqtt' && this.topic && (this.connected || this._pendingRoomJoin)) {
            ws.send(buildMqttSubscribe(++slot.pktSeq, this.topic));
            if (this._pendingRoomJoin) {
              this._finishSharedMqttJoin();
            } else {
              // Re-greet peers on this newly connected broker
              setTimeout(() => {
                if (this.connected && this.mode === 'mqtt') {
                  this.send({ t: 'hello', name: this.playerName, hostId: this.isHost ? this.playerId : (this.hostId || '') });
                }
              }, 140);
            }
          }

          setTimeout(() => {
            this._sendRoomQuery();
            if (this.friendIds.length > 0) this.pingFriends(this.friendIds);
            this.requestOnlineUsers();
            this.cb.onDirectoryReady?.();
          }, 150);
          if (this.isOnline && this.isHost && this.isPublicRoom) {
            setTimeout(() => this._announcePublicRoom(false), 180);
          }
          this.cb.onPublicRooms?.(this.getPublicRoomList());
          this.cb.onOnlineUsers?.(this.getOnlineUsers());
        } else if (pktType === 13) {
          if (slot.pingSentAt > 0) {
            const sample = Math.max(1, Math.round(performance.now() - slot.pingSentAt));
            slot.pingSentAt = 0;
            if (sample < 3500) {
              slot.rttMs = this._recordRttSample(slot.rttSamples, sample);
              this._syncPrimaryDirRef();
              this._recomputeBestPing();
            }
          }
        } else if (pktType === 3 && body.length >= 2) {
          const tLen = (body[0] << 8) | body[1];
          const topicStr = UTF8_DECODER.decode(body.subarray(2, 2 + tLen));
          let off = 2 + tLen;
          if (((header >> 1) & 0x03) > 0) off += 2;
          const rawStr = UTF8_DECODER.decode(body.subarray(off));

          // Active Game Room traffic routed directly over the shared dual-broker pool (ZERO broker mismatch!)
          if (this.mode === 'mqtt' && this.connected && this.topic && topicStr === this.topic) {
            try {
              const msg = JSON.parse(rawStr);
              if (!msg || !msg.id || msg.id === this.playerId) return;
              slot.lastPeerRx = Date.now();
              if (this._isDuplicateRoomSeq(msg)) return;
              this._handleIncomingJson(msg);
            } catch {}
            return;
          }

          // Worldwide Main Menu Global Chat
          if (topicStr === GLOBAL_CHAT_TOPIC) {
            try {
              const data = JSON.parse(rawStr);
              if (!data || data.t !== 'gchat' || !data.fromId || !data.text) return;
              if (data.fromId === this.playerId) return;
              if (data.msgId) {
                if (this._seenChatIds.has(data.msgId)) return;
                this._seenChatIds.set(data.msgId, Date.now());
              }
              this._recordOnlineUser(data.fromId, data.fromName, { room: data.room || '', inGame: data.inGame });
              this.cb.onOnlineUsers?.(this.getOnlineUsers());
              this.cb.onGlobalChat?.(data);
            } catch {}
            return;
          }

          // Per-Player Retained Worldwide Online Presence Directory (instant discovery on connect!)
          if (topicStr.startsWith(LOBBY_PRESENCE_PREFIX)) {
            const uidFromTopic = topicStr.slice(LOBBY_PRESENCE_PREFIX.length);
            if (!rawStr) {
              if (uidFromTopic && this.onlineUsers.delete(uidFromTopic)) {
                this.cb.onOnlineUsers?.(this.getOnlineUsers());
              }
              return;
            }
            try {
              const data = JSON.parse(rawStr);
              const uid = (data && data.id) || uidFromTopic;
              if (!uid || uid === this.playerId) return;
              const isRetained = (header & 0x01) !== 0;
              const now = Date.now();
              if (data.t === 'lobby_leave' || data.offline) {
                if (this.onlineUsers.delete(uid)) this.cb.onOnlineUsers?.(this.getOnlineUsers());
                return;
              }
              const sentAt = Number(data.sentAt || data.ts) || 0;
              if (isRetained && sentAt && Math.abs(now - sentAt) > 180000) {
                return; // Skip stale retained presence from a crashed/closed older session
              }
              this._recordOnlineUser(uid, data.name || uid, {
                room: data.room || '',
                inGame: data.inGame,
                mapName: data.mapName || '',
                ts: now
              });
              this.cb.onOnlineUsers?.(this.getOnlineUsers());
            } catch {}
            return;
          }

          // Legacy & Whois Lobby Presence Topic (instant bidirectional discovery + backwards compatibility!)
          if (topicStr === LOBBY_PRESENCE_TOPIC) {
            try {
              const data = JSON.parse(rawStr);
              if (!data) return;
              if (data.t === 'lobby_leave' && data.id) {
                if (this.onlineUsers.delete(data.id)) this.cb.onOnlineUsers?.(this.getOnlineUsers());
                return;
              }
              if (data.t === 'lobby_whois') {
                if (data.from && data.from !== this.playerId) {
                  this._recordOnlineUser(data.from, data.name || data.from, {
                    room: data.room || '',
                    inGame: data.inGame,
                    mapName: data.mapName || ''
                  });
                  this.cb.onOnlineUsers?.(this.getOnlineUsers());
                  const now = Date.now();
                  if (now - this._lastPresenceReplyAt > 1500) {
                    this._lastPresenceReplyAt = now;
                    this.announceLobbyPresence(false);
                  }
                }
                return;
              }
              if (data.t === 'lobby_here' && data.id && data.id !== this.playerId) {
                this._recordOnlineUser(data.id, data.name, { room: data.room || '', inGame: data.inGame, mapName: data.mapName || '' });
                this.cb.onOnlineUsers?.(this.getOnlineUsers());
              }
            } catch {}
            return;
          }

          // Personal Inbox (by permanent Friend ID OR Display Name!)
          if (topicStr.startsWith(INBOX_PREFIX) || topicStr.startsWith(INBOX_NAME_PREFIX)) {
            try {
              const data = JSON.parse(rawStr);
              if (!data || !data.fromId || data.fromId === this.playerId) return;
              // Deduplicate identical messages received across dual brokers!
              if (data.msgId) {
                if (this._seenInboxIds.has(data.msgId)) return;
                this._seenInboxIds.set(data.msgId, Date.now());
              }
              this._recordFriendPresence(data);
              this._recordOnlineUser(data.fromId, data.fromName, { room: data.room || '', inGame: data.inGame });
              if (data.t === 'presence_ping') {
                this._publishInbox(data.fromId, this._buildPresencePayload('presence_pong'));
                this.cb.onFriendPresence?.();
              } else if (data.t === 'presence_pong') {
                this.cb.onFriendPresence?.();
              } else if (data.t === 'friend_req') {
                this.cb.onFriendRequest?.(data);
                this.cb.onFriendPresence?.();
              } else if (data.t === 'friend_accept') {
                this.cb.onFriendAccepted?.(data);
                this.cb.onFriendPresence?.();
              } else if (data.t === 'room_invite') {
                this.cb.onRoomInvite?.(data);
                this.cb.onFriendPresence?.();
              } else if (data.t === 'dm' && data.text) {
                this.cb.onPrivateChat?.(data);
                this.cb.onOnlineUsers?.(this.getOnlineUsers());
              }
            } catch {}
            return;
          }

          if (topicStr === PUBLIC_QUERY_TOPIC) {
            if (this.isOnline && this.isHost && this.isPublicRoom) {
              this._announcePublicRoom(false);
            }
            const now = Date.now();
            if (now - this._lastPresenceReplyAt > 1800) {
              this._lastPresenceReplyAt = now;
              this.announceLobbyPresence(false);
            }
            return;
          }

          const roomKey = topicStr.startsWith(PUBLIC_ROOMS_PREFIX) ? topicStr.slice(PUBLIC_ROOMS_PREFIX.length) : '';
          if (!rawStr) {
            if (roomKey && !(this.isOnline && this.isHost && roomKey === this.roomCode)) {
              this.publicRooms.delete(roomKey);
              this.cb.onPublicRooms?.(this.getPublicRoomList());
            }
            return;
          }
          try {
            const data = JSON.parse(rawStr);
            if (data && data.t === 'pub_room' && data.room) {
              const now = Date.now();
              const isRetained = (header & 0x01) !== 0;
              if (data.closed || (isRetained && data.sentAt && Math.abs(now - data.sentAt) > 120000)) {
                if (!(this.isOnline && this.isHost && data.room === this.roomCode)) {
                  this.publicRooms.delete(data.room);
                }
              } else {
                this.publicRooms.set(data.room, {
                  room: data.room,
                  hostId: data.hostId || '',
                  hostName: data.hostName || 'HOST',
                  mapId: data.mapId || 'village',
                  mapName: data.mapName || 'OAKHAVEN TOWN',
                  difficulty: data.difficulty || 'normal',
                  diffTag: data.diffTag || 'NORMAL',
                  missionId: data.missionId || 'blackout_protocol',
                  missionTitle: data.missionTitle || 'CH.1 — BLACKOUT PROTOCOL',
                  players: Math.max(1, Math.min(MAX_PLAYERS, Number(data.players) || 1)),
                  maxPlayers: MAX_PLAYERS,
                  inGame: Boolean(data.inGame),
                  brokerUrl: data.brokerUrl || slot.url || PUBLIC_BROKERS[0],
                  ts: now
                });
                if (data.hostId && data.hostId !== this.playerId) {
                  this._recordOnlineUser(data.hostId, data.hostName || data.hostId, {
                    room: data.room,
                    inGame: Boolean(data.inGame),
                    mapName: data.mapName || '',
                    ts: now
                  });
                  this.cb.onOnlineUsers?.(this.getOnlineUsers());
                }
              }
              this.cb.onPublicRooms?.(this.getPublicRoomList());
            }
          } catch {}
        }
      });
    };

    ws.onerror = () => {
      clearTimeout(failTimer);
      if (slot.ws === ws && !slot.connected) this._onDirBrokerDown(slot);
    };

    ws.onclose = () => {
      clearTimeout(failTimer);
      if (slot.ws === ws) {
        slot.connected = false;
        slot.ws = null;
        this._onDirBrokerDown(slot);
      }
    };
  }

  _onDirBrokerDown(slot) {
    this._syncPrimaryDirRef();
    // Smart regional failover: if APAC Primary drops, immediately bring up APAC Backup (Taiwan MQTTGO);
    // if Global Anchor drops, immediately bring up Global Fallback (HiveMQ)!
    const pairBackup = slot.url === PUBLIC_BROKERS[0]
      ? PUBLIC_BROKERS[2]
      : slot.url === PUBLIC_BROKERS[1]
        ? PUBLIC_BROKERS[3]
        : (!this.isDirectoryOnline ? PUBLIC_BROKERS[2] : '');
    if (pairBackup) {
      const fb = this.dirPool.get(pairBackup);
      if (!fb || !fb.ws || (fb.ws.readyState !== WebSocket.OPEN && fb.ws.readyState !== WebSocket.CONNECTING)) {
        this._connectDirBroker(pairBackup);
      }
    }
    if (slot.reconnectTimer) clearTimeout(slot.reconnectTimer);
    slot.reconnectTimer = setTimeout(() => {
      slot.reconnectTimer = null;
      if (!this.dirPool.has(slot.url)) return;
      if (!slot.connected && (!slot.ws || slot.ws.readyState !== WebSocket.CONNECTING)) {
        this._connectDirBroker(slot.url);
      }
    }, 4500);
  }

  _makePublicRoomEntry() {
    return {
      t: 'pub_room',
      room: this.roomCode,
      hostId: this.playerId,
      hostName: this.playerName,
      mapId: this.mapId,
      mapName: this.mapName,
      difficulty: this.difficulty,
      diffTag: this.diffTag,
      missionId: this.missionId,
      missionTitle: this.missionTitle,
      players: this.playerCount,
      maxPlayers: MAX_PLAYERS,
      inGame: this.inGame,
      brokerUrl: this.activeBrokerUrl || PUBLIC_BROKERS[this.preferredBrokerIdx] || PUBLIC_BROKERS[0],
      sentAt: Date.now()
    };
  }

  _announcePublicRoom(closed = false) {
    if (!this.roomCode || !this.isPublicRoom) return;
    const pubTopic = PUBLIC_ROOMS_PREFIX + this.roomCode;
    const entry = this._makePublicRoomEntry();
    const payload = closed ? JSON.stringify({ t: 'pub_room', room: this.roomCode, closed: true, sentAt: Date.now() }) : JSON.stringify(entry);

    if (closed) {
      this.publicRooms.delete(this.roomCode);
    } else {
      this.publicRooms.set(this.roomCode, { ...entry, ts: Date.now() });
    }
    this.cb.onPublicRooms?.(this.getPublicRoomList());

    // Announce across ALL connected global brokers so players on any broker see the server!
    if (closed) {
      this._publishAllDir(pubTopic, '', true);
      this._publishAllDir(pubTopic, payload, false);
    } else {
      this._publishAllDir(pubTopic, payload, false);
      this._publishAllDir(pubTopic, payload, true);
    }
  }

  // One-tap Global Quick Match: joins an open public room OR creates a new public server!
  quickMatchGlobal(playerName, meta = {}) {
    this.setRoomMeta(meta);
    const open = this.getPublicRoomList().find((r) => r.players < MAX_PLAYERS && r.room !== this.roomCode);
    if (open) {
      this._emitStatus(`Joining Public Server ${open.room} (${open.hostName})...`);
      return {
        joinedExisting: true,
        room: open,
        roomCode: this.connectOnline(open.room, playerName, '', true, {
          asCreator: false,
          hostId: open.hostId || null,
          brokerUrl: open.brokerUrl || ''
        }),
        missionId: open.missionId,
        mapId: open.mapId,
        difficulty: open.difficulty
      };
    }
    const newCode = this.generateRoomCode();
    this._emitStatus(`Creating Public Server ${newCode}...`);
    return {
      joinedExisting: false,
      room: null,
      roomCode: this.connectOnline(newCode, playerName, '', true, { asCreator: true }),
      missionId: this.missionId,
      mapId: this.mapId,
      difficulty: this.difficulty
    };
  }

  // =========================================================================
  // DIRECT WEBRTC P2P UDP MESH (AUTOMATIC ULTRA-LOW PING WITH MQTT FALLBACK)
  // =========================================================================
  _isDuplicateRoomSeq(msg) {
    if (!msg || msg.seq === undefined) return false;
    if (!this._seenRoomSeq) this._seenRoomSeq = new Map();
    const sk = `${msg.id}:${msg.seq}`;
    if (this._seenRoomSeq.has(sk)) return true;
    this._seenRoomSeq.set(sk, Date.now());
    if (this._seenRoomSeq.size > 600) {
      const cutoff = Date.now() - 12000;
      for (const [k, ts] of this._seenRoomSeq.entries()) {
        if (ts < cutoff) this._seenRoomSeq.delete(k);
      }
    }
    return false;
  }

  _sendSignal(targetId, payload) {
    if (!this.connected || this.mode !== 'mqtt') return;
    const seq = ++this._roomSeq;
    const text = JSON.stringify({ ...payload, target: targetId, id: this.playerId, room: this.roomCode, seq });
    this._publishAllDir(this.topic, text, false);
  }

  _attachRtcChannel(peerId, rp, ch, kind) {
    if (!ch || rp.closed) return;
    if (kind === 'fast') rp.dcFast = ch;
    else rp.dcRel = ch;

    ch.onopen = () => {
      if (rp.closed) { try { ch.close(); } catch {} return; }
      if (kind === 'fast') {
        rp.fastOpen = true;
      } else {
        rp.relOpen = true;
      }
      // Immediate 3-probe clean P2P RTT burst so ultra-low P2P ping locks in within ~200ms!
      this._pingSingleRtcPeer(rp);
      setTimeout(() => this._pingSingleRtcPeer(rp), 280);
      setTimeout(() => this._pingSingleRtcPeer(rp), 850);
      this._recomputeBestPing();
    };

    ch.onclose = () => {
      if (kind === 'fast') rp.fastOpen = false;
      else rp.relOpen = false;
      this._recomputeBestPing();
    };

    ch.onerror = () => {
      if (kind === 'fast') rp.fastOpen = false;
      else rp.relOpen = false;
    };

    ch.onmessage = (ev) => {
      if (rp.closed || !this.connected) return;
      try {
        const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : '');
        if (!msg || !msg.id || msg.id === this.playerId) return;
        if (msg.t === 'p2p_ping') {
          if (ch.readyState === 'open') {
            try { ch.send(JSON.stringify({ t: 'p2p_pong', ts: msg.ts, id: this.playerId })); } catch {}
          }
          return;
        }
        if (msg.t === 'p2p_pong') {
          const sample = performance.now() - Number(msg.ts || 0);
          if (sample >= 0 && sample < 3500) {
            rp.rttMs = this._recordRttSample(rp.rttSamples, Math.max(1, sample));
            this._recomputeBestPing();
          }
          return;
        }
        if (this._isDuplicateRoomSeq(msg)) return;
        this._handleIncomingJson(msg);
      } catch {}
    };
  }

  _ensureRtcPeer(peerId, initiateOffer = false) {
    if (typeof RTCPeerConnection === 'undefined') return null;
    if (!this.connected || this.mode !== 'mqtt' || !peerId || peerId === this.playerId) return null;

    let rp = this.rtcPeers.get(peerId);
    if (rp && !rp.closed) {
      if (initiateOffer && !rp.offered && rp.pc.signalingState === 'stable') {
        this._startRtcOffer(peerId, rp);
      }
      return rp;
    }

    let pc;
    try {
      pc = new RTCPeerConnection({
        iceServers: RTC_ICE_SERVERS,
        iceCandidatePoolSize: 4,
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require'
      });
    } catch {
      return null;
    }

    rp = {
      peerId,
      pc,
      dcFast: null,
      dcRel: null,
      fastOpen: false,
      relOpen: false,
      rttMs: 0,
      rttSamples: [],
      pendingIce: [],
      offered: false,
      disconnectTimer: null,
      createdAt: Date.now(),
      closed: false
    };
    this.rtcPeers.set(peerId, rp);

    pc.onicecandidate = (ev) => {
      if (rp.closed || !ev.candidate || !ev.candidate.candidate) return;
      this._sendSignal(peerId, {
        t: 'rtc_ice',
        cand: {
          candidate: ev.candidate.candidate,
          sdpMid: ev.candidate.sdpMid,
          sdpMLineIndex: ev.candidate.sdpMLineIndex
        }
      });
    };

    pc.ondatachannel = (ev) => {
      const ch = ev.channel;
      if (!ch) return;
      this._attachRtcChannel(peerId, rp, ch, ch.label === 'fast' ? 'fast' : 'rel');
    };

    pc.oniceconnectionstatechange = () => {
      const st = pc.iceConnectionState;
      if (rp.disconnectTimer && (st === 'connected' || st === 'completed')) {
        clearTimeout(rp.disconnectTimer);
        rp.disconnectTimer = null;
      }
      if (st === 'failed' || st === 'closed') {
        this._closeRtcPeer(peerId);
      } else if (st === 'disconnected') {
        if (!rp.disconnectTimer) {
          rp.disconnectTimer = setTimeout(() => {
            rp.disconnectTimer = null;
            if (!rp.closed && pc.iceConnectionState === 'disconnected') {
              this._closeRtcPeer(peerId);
            }
          }, 3500);
        }
      } else if (st === 'connected' || st === 'completed') {
        this._recomputeBestPing();
      }
    };

    if (initiateOffer) {
      this._startRtcOffer(peerId, rp);
    }
    return rp;
  }

  async _startRtcOffer(peerId, rp) {
    if (!rp || rp.closed || rp.offered) return;
    rp.offered = true;
    try {
      const dcFast = rp.pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 });
      const dcRel = rp.pc.createDataChannel('rel', { ordered: true });
      this._attachRtcChannel(peerId, rp, dcFast, 'fast');
      this._attachRtcChannel(peerId, rp, dcRel, 'rel');
      const offer = await rp.pc.createOffer();
      if (rp.closed) return;
      await rp.pc.setLocalDescription(offer);
      this._sendSignal(peerId, { t: 'rtc_offer', sdp: offer.sdp });
    } catch {
      this._closeRtcPeer(peerId);
    }
  }

  async _handleRtcSignal(msg) {
    if (typeof RTCPeerConnection === 'undefined') return;
    if (!msg || msg.target !== this.playerId || !msg.id) return;
    const peerId = msg.id;

    if (msg.t === 'rtc_offer' && msg.sdp) {
      // Polite/impolite glare handling so colliding offers never break the handshake!
      const isPolite = this.playerId > peerId;
      const existing = this.rtcPeers.get(peerId);
      if (existing && !existing.closed && existing.pc.signalingState !== 'stable') {
        if (!isPolite) return; // Impolite peer keeps its own offer
        this._closeRtcPeer(peerId);
      } else if (existing && existing.closed) {
        this._closeRtcPeer(peerId);
      }
      const rp = this._ensureRtcPeer(peerId, false);
      if (!rp || rp.closed) return;
      try {
        await rp.pc.setRemoteDescription({ type: 'offer', sdp: msg.sdp });
        for (const c of rp.pendingIce) {
          try { await rp.pc.addIceCandidate(c); } catch {}
        }
        rp.pendingIce = [];
        const answer = await rp.pc.createAnswer();
        if (rp.closed) return;
        await rp.pc.setLocalDescription(answer);
        this._sendSignal(peerId, { t: 'rtc_answer', sdp: answer.sdp });
      } catch {
        this._closeRtcPeer(peerId);
      }
      return;
    }

    if (msg.t === 'rtc_answer' && msg.sdp) {
      const rp = this.rtcPeers.get(peerId);
      if (!rp || rp.closed || rp.pc.signalingState !== 'have-local-offer') return;
      try {
        await rp.pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp });
        for (const c of rp.pendingIce) {
          try { await rp.pc.addIceCandidate(c); } catch {}
        }
        rp.pendingIce = [];
      } catch {
        this._closeRtcPeer(peerId);
      }
      return;
    }

    if (msg.t === 'rtc_ice' && msg.cand) {
      const rp = this.rtcPeers.get(peerId) || this._ensureRtcPeer(peerId, false);
      if (!rp || rp.closed) return;
      if (rp.pc.remoteDescription && rp.pc.remoteDescription.type) {
        try { await rp.pc.addIceCandidate(msg.cand); } catch {}
      } else {
        rp.pendingIce.push(msg.cand);
      }
    }
  }

  _pingSingleRtcPeer(rp) {
    if (!rp || rp.closed) return;
    const ch = (rp.fastOpen && rp.dcFast && rp.dcFast.readyState === 'open')
      ? rp.dcFast
      : (rp.relOpen && rp.dcRel && rp.dcRel.readyState === 'open')
        ? rp.dcRel
        : null;
    if (!ch) return;
    try {
      ch.send(JSON.stringify({ t: 'p2p_ping', ts: performance.now(), id: this.playerId }));
    } catch {}
  }

  _pingRtcPeers() {
    for (const rp of this.rtcPeers.values()) {
      this._pingSingleRtcPeer(rp);
    }
  }

  _closeRtcPeer(peerId) {
    const rp = this.rtcPeers.get(peerId);
    if (!rp) return;
    if (rp.disconnectTimer) { clearTimeout(rp.disconnectTimer); rp.disconnectTimer = null; }
    rp.closed = true;
    rp.fastOpen = false;
    rp.relOpen = false;
    this.rtcPeers.delete(peerId);
    try { rp.dcFast?.close(); } catch {}
    try { rp.dcRel?.close(); } catch {}
    try { rp.pc?.close(); } catch {}
    this._recomputeBestPing();
  }

  _closeAllRtcPeers() {
    for (const pid of [...this.rtcPeers.keys()]) {
      this._closeRtcPeer(pid);
    }
  }

  // =========================================================================
  // GAME ROOM CONNECTION (DIRECT WEBRTC P2P + SHARED DUAL-BROKER MQTT OR LAN WS)
  // =========================================================================
  connectOnline(roomCode, playerName, customServerUrl = '', isPublic = true, opts = {}) {
    this.disconnect();
    this.roomCode = (roomCode || this.generateRoomCode()).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!this.roomCode) this.roomCode = this.generateRoomCode();
    this.playerName = (playerName || 'SURVIVOR').slice(0, 14);
    this.isPublicRoom = Boolean(isPublic);
    this.topic = `${GAME_ROOM_PREFIX}${this.roomCode}`;
    this.peers.clear();
    this._seenRoomSeq = new Map();
    this._roomSeq = 1;

    // Creator owns host authority; joiner respects existing host until host leaves
    this.isRoomCreator = Boolean(opts.asCreator);
    this.hostId = this.isRoomCreator ? this.playerId : (opts.hostId || null);
    this.joinGraceUntil = this.isRoomCreator ? 0 : (Date.now() + 4500);

    const listed = this.publicRooms.get(this.roomCode);
    this.targetBrokerUrl = opts.brokerUrl || (listed && listed.brokerUrl) || '';

    if (customServerUrl && customServerUrl.trim()) {
      this.isPublicRoom = false;
      this._connectCustomWs(customServerUrl.trim());
    } else {
      this._joinViaSharedDirPool();
    }
    return this.roomCode;
  }

  _joinViaSharedDirPool() {
    this.mode = 'mqtt';
    this._pendingRoomJoin = true;
    this._emitStatus(`Connecting to Room ${this.roomCode}...`);

    // Make sure global dual-broker pool is running + also connect pinned broker if it's the 3rd fallback
    this.startPublicBrowser();
    if (this.targetBrokerUrl && PUBLIC_BROKERS.includes(this.targetBrokerUrl)) {
      const s = this.dirPool.get(this.targetBrokerUrl);
      if (!s || !s.ws || (s.ws.readyState !== WebSocket.OPEN && s.ws.readyState !== WebSocket.CONNECTING)) {
        this._connectDirBroker(this.targetBrokerUrl);
      }
    }

    if (this._joinFailTimer) { clearTimeout(this._joinFailTimer); this._joinFailTimer = null; }

    if (this.isDirectoryOnline) {
      for (const s of this.dirPool.values()) {
        if (s.connected && s.ws && s.ws.readyState === WebSocket.OPEN) {
          try { s.ws.send(buildMqttSubscribe(++s.pktSeq, this.topic)); } catch {}
        }
      }
      this._finishSharedMqttJoin();
    } else {
      this._joinFailTimer = setTimeout(() => {
        if (this._pendingRoomJoin && !this.connected) {
          this._pendingRoomJoin = false;
          this.mode = 'offline';
          this._emitStatus('Could not reach Online Server. Check internet or try again.');
          this.cb.onError?.('Online servers unreachable. Check internet or try again.');
        }
      }, 7500);
    }
  }

  _finishSharedMqttJoin() {
    if (!this._pendingRoomJoin) return;
    this._pendingRoomJoin = false;
    if (this._joinFailTimer) { clearTimeout(this._joinFailTimer); this._joinFailTimer = null; }
    this.activeBrokerUrl = this.dirBrokerUrl || PUBLIC_BROKERS[0];
    this._onConnected();
  }

  _parseMqttStream(buf, setBuf, onPacket) {
    let cur = buf;
    while (cur.length >= 2) {
      const header = cur[0];
      const pktType = header >> 4;
      let mult = 1, remLen = 0, idx = 1, done = false;
      while (idx < cur.length) {
        const digit = cur[idx++];
        remLen += (digit & 0x7f) * mult;
        mult *= 128;
        if ((digit & 0x80) === 0) { done = true; break; }
        if (idx > 5) return;
      }
      if (!done || cur.length < idx + remLen) break;
      const body = cur.subarray(idx, idx + remLen);
      cur = cur.subarray(idx + remLen);
      setBuf(cur);
      onPacket(pktType, body, header);
    }
  }

  _connectCustomWs(url) {
    this.mode = 'ws';
    this.activeBrokerUrl = url;
    this._emitStatus(`Connecting to ${url}...`);
    let ws;
    try {
      ws = new WebSocket(url);
    } catch {
      this._emitStatus(`Invalid server URL: ${url}`);
      this.cb.onError?.(`Invalid server URL: ${url}`);
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'join_room', room: this.roomCode, id: this.playerId, name: this.playerName }));
      this._onConnected();
    };
    ws.onmessage = (ev) => { try { this._handleIncomingJson(JSON.parse(ev.data)); } catch {} };
    ws.onerror = () => {
      this._emitStatus(`Failed to connect to ${url}`);
      this.cb.onError?.(`Could not connect to ${url}`);
    };
    ws.onclose = () => {
      if (this.ws === ws) { this.connected = false; this._stopTimers(); this.cb.onDisconnect?.(); }
    };
  }

  _updateRoomStatusLabel() {
    if (!this.connected) return;
    if (this.isHost) {
      const vis = this.isPublicRoom ? 'HOSTING PUBLIC' : 'HOSTING PRIVATE';
      this._emitStatus(`${vis} — ROOM ${this.roomCode} (${this.playerCount}/${MAX_PLAYERS})`);
    } else if (this.peers.size > 0) {
      const hostPeer = this.hostId ? this.peers.get(this.hostId) : [...this.peers.values()][0];
      const hName = hostPeer ? ` • ${hostPeer.name}` : '';
      this._emitStatus(`JOINED ROOM ${this.roomCode} (${this.playerCount}/${MAX_PLAYERS})${hName}`);
    } else {
      this._emitStatus(`Connecting to Room ${this.roomCode} — Waiting for Host...`);
    }
  }

  _onConnected() {
    this.connected = true;
    this._updateRoomStatusLabel();

    const sendHello = () => {
      if (!this.connected) return;
      this.send({
        t: 'hello',
        name: this.playerName,
        hostId: this.isHost ? this.playerId : (this.hostId || '')
      });
    };
    // Brief stagger after SUBSCRIBE so every broker routes replies cleanly!
    setTimeout(sendHello, 110);
    setTimeout(() => { if (this.connected && this.peers.size === 0) sendHello(); }, 550);

    if (this.isHost && this.isPublicRoom) {
      this._announcePublicRoom(false);
    }
    this.cb.onConnected?.(this.roomCode, this.isPublicRoom);

    this._stopTimers();
    this._pingTick = 0;
    this.pingInterval = setInterval(() => {
      this._pingTick++;
      if (this.mode === 'mqtt') {
        this._pingRtcPeers();
        if (this._pingTick % 2 === 1) {
          for (const s of this.dirPool.values()) {
            if (s.connected) this._pingSlot(s);
          }
        }
      } else if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.lastPingSent = performance.now();
        this.send({ t: 'ping', ts: this.lastPingSent });
      }
    }, 2000);

    this.heartbeatInterval = setInterval(() => {
      const now = Date.now();
      let hostLeft = false;
      for (const [pid, info] of this.peers.entries()) {
        if (now - info.lastSeen > 10000) {
          this.peers.delete(pid);
          this._closeRtcPeer(pid);
          if (pid === this.hostId) hostLeft = true;
          this.cb.onPeerLeave?.(pid, info.name);
        }
      }
      if (hostLeft || (!this.hostId && Date.now() >= this.joinGraceUntil)) {
        const prevHost = this.hostId;
        const allIds = [this.playerId, ...this.peers.keys()].sort();
        this.hostId = allIds[0];
        this._updateRoomStatusLabel();
        if (prevHost !== this.hostId) this.cb.onHostChange?.(this.isHost, this.hostId);
      }
      // Automatic P2P upgrade watchdog: retry WebRTC quickly if initial offer was missed (up to 5 attempts)
      if (this.mode === 'mqtt' && typeof RTCPeerConnection !== 'undefined') {
        for (const [pid, info] of this.peers.entries()) {
          if (this.playerId < pid) {
            const rp = this.rtcPeers.get(pid);
            const isOpen = rp && !rp.closed && (rp.fastOpen || rp.relOpen);
            if (!isOpen) {
              info.rtcRetries = info.rtcRetries || 0;
              if ((!rp || (now - rp.createdAt > 3000)) && info.rtcRetries < 5) {
                info.rtcRetries++;
                if (rp) this._closeRtcPeer(pid);
                this._ensureRtcPeer(pid, true);
              }
            }
          }
        }
      }
      // If joiner hasn't heard from host yet, keep pulsing 'hello' so host immediately replies!
      const msgType = (!this.isRoomCreator && this.peers.size === 0) ? 'hello' : 'hb';
      this.send({
        t: msgType,
        name: this.playerName,
        hostId: this.isHost ? this.playerId : (this.hostId || '')
      });
      if (this.isHost && this.isPublicRoom) {
        this._announcePublicRoom(false);
      }
    }, 2000);
  }

  _stopTimers() {
    if (this.pingInterval) { clearInterval(this.pingInterval); this.pingInterval = null; }
    if (this.heartbeatInterval) { clearInterval(this.heartbeatInterval); this.heartbeatInterval = null; }
    if (this._joinFailTimer) { clearTimeout(this._joinFailTimer); this._joinFailTimer = null; }
  }

  disconnect() {
    this._stopTimers();
    this._pendingRoomJoin = false;
    const oldRoom = this.roomCode;
    const oldTopic = this.topic;
    const wasMqtt = this.mode === 'mqtt';
    if (this.connected) {
      if (this.isHost && this.isPublicRoom && this.peers.size === 0) {
        this._announcePublicRoom(true);
      } else if (oldRoom) {
        this.cb.onPublicRooms?.(this.getPublicRoomList());
      }
      try { this.send({ t: 'leave' }); } catch {}
    }
    this._closeAllRtcPeers();
    // Unsubscribe from old game room topic on every open directory broker!
    if (wasMqtt && oldTopic) {
      for (const s of this.dirPool.values()) {
        s.lastPeerRx = 0;
        if (s.connected && s.ws && s.ws.readyState === WebSocket.OPEN) {
          try { s.ws.send(buildMqttUnsubscribe(++s.pktSeq, oldTopic)); } catch {}
        }
      }
    }
    this.connected = false;
    this.mode = 'offline';
    this.topic = '';
    this.isRoomCreator = false;
    this.hostId = null;
    this.inGame = false;
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      try { old.close(); } catch {}
    }
    this.peers.clear();
    this._recomputeBestPing();
  }

  send(msg) {
    if (!this.connected) return;
    const seq = ++this._roomSeq;
    const isVoice = msg.t === 'voice';
    const isRealtime = msg.t === 'state' || msg.t === 's' || msg.t === 'enemies' || isVoice;
    const wireObj = (this.mode === 'mqtt' && isRealtime)
      ? { ...msg, id: this.playerId, seq }
      : { ...msg, id: this.playerId, room: this.roomCode, seq };
    const text = JSON.stringify(wireObj);
    try {
      if (this.mode === 'mqtt') {
        const isRoomControl = msg.t === 'hello' || msg.t === 'hb' || msg.t === 'leave' || msg.t === 'room_full';

        // 1. Direct WebRTC P2P UDP delivery for all gameplay, combat & voice packets (zero broker latency!)
        let missingP2P = this.peers.size === 0;
        if (!isRoomControl && this.peers.size > 0) {
          for (const pid of this.peers.keys()) {
            const rp = this.rtcPeers.get(pid);
            if (isRealtime) {
              if (rp && !rp.closed && rp.fastOpen && rp.dcFast && rp.dcFast.readyState === 'open') {
                const maxBuf = isVoice ? 24576 : 8192;
                if (rp.dcFast.bufferedAmount < maxBuf) {
                  try { rp.dcFast.send(text); } catch { missingP2P = true; }
                }
              } else {
                missingP2P = true;
              }
            } else {
              if (rp && !rp.closed && rp.relOpen && rp.dcRel && rp.dcRel.readyState === 'open') {
                try { rp.dcRel.send(text); } catch { missingP2P = true; }
              } else {
                missingP2P = true;
              }
            }
          }
          // Every peer in the room received this packet directly over P2P UDP — skip MQTT relay completely!
          if (!missingP2P) return;
        }

        // 2. Fallback / room-control over MQTT (single fastest broker for realtime, all brokers for critical)
        if (isRealtime) {
          this._publishFastestDir(this.topic, text, isVoice ? 6144 : 1536);
        } else {
          this._publishAllDir(this.topic, text, false);
        }
      } else if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(text);
      }
    } catch {}
  }

  _handleIncomingJson(msg) {
    if (!msg || !msg.id || msg.id === this.playerId) return;

    // WebRTC P2P signaling packets (direct point-to-point setup over MQTT)
    if (msg.t === 'rtc_offer' || msg.t === 'rtc_answer' || msg.t === 'rtc_ice') {
      if (msg.target === this.playerId) this._handleRtcSignal(msg);
      return;
    }

    const now = Date.now();
    const isNew = !this.peers.has(msg.id);

    if (msg.t === 'leave') {
      const old = this.peers.get(msg.id);
      if (old) {
        this.peers.delete(msg.id);
        this._closeRtcPeer(msg.id);
        let hostChanged = false;
        if (msg.id === this.hostId) {
          const allIds = [this.playerId, ...this.peers.keys()].sort();
          this.hostId = allIds[0];
          hostChanged = true;
        }
        this._updateRoomStatusLabel();
        if (hostChanged) this.cb.onHostChange?.(this.isHost, this.hostId);
        this.cb.onPeerLeave?.(msg.id, old.name);
        if (this.isHost && this.isPublicRoom) this._announcePublicRoom(false);
      }
      return;
    }

    // Respect authentic host ownership announced by the room creator!
    if (msg.hostId && msg.hostId === msg.id && !this.isRoomCreator) {
      if (this.hostId !== msg.hostId) {
        this.hostId = msg.hostId;
        this._updateRoomStatusLabel();
        this.cb.onHostChange?.(this.isHost, this.hostId);
      }
    }

    if (isNew) {
      if (this.peers.size >= MAX_PLAYERS - 1) {
        if (this.isHost && msg.t === 'hello') this.send({ t: 'room_full', target: msg.id });
        return;
      }
      const peerName = msg.name || 'SURVIVOR';
      this.peers.set(msg.id, { id: msg.id, name: peerName, lastSeen: now });
      this._updateRoomStatusLabel();
      this.cb.onPeerJoin?.(msg.id, peerName);
      this.send({
        t: 'hb',
        name: this.playerName,
        hostId: this.isHost ? this.playerId : (this.hostId || '')
      });
      // Automatically upgrade this peer link to Direct WebRTC P2P UDP!
      if (this.mode === 'mqtt' && this.playerId < msg.id) {
        this._ensureRtcPeer(msg.id, true);
      }
      if (this.isHost && this.isPublicRoom) this._announcePublicRoom(false);
    } else {
      const p = this.peers.get(msg.id);
      p.lastSeen = now;
      if (msg.name && p.name !== msg.name) {
        p.name = msg.name;
        this._updateRoomStatusLabel();
        this.cb.onHostChange?.(this.isHost, this.hostId);
      }
      // Always respond to a newly-arrived 'hello' so a reconnecting peer sees us immediately!
      if (msg.t === 'hello') {
        this.send({
          t: 'hb',
          name: this.playerName,
          hostId: this.isHost ? this.playerId : (this.hostId || '')
        });
        if (this.mode === 'mqtt' && this.playerId < msg.id && !this.rtcPeers.has(msg.id)) {
          this._ensureRtcPeer(msg.id, true);
        }
      }
    }

    if (msg.t === 'room_full' && msg.target === this.playerId) {
      this.disconnect();
      this.cb.onError?.('Server is full (Max 4 players). Try Quick Match or another server.');
      return;
    }
    if (msg.t === 'ping') { this.send({ t: 'pong', ts: msg.ts, target: msg.id }); return; }
    if (msg.t === 'pong' && msg.target === this.playerId) {
      this.pingMs = Math.round(performance.now() - msg.ts);
      this.cb.onPing?.(this.pingMs);
      return;
    }

    this.cb.onMessage?.(msg);
  }

  _emitStatus(text) { this.cb.onStatus?.(text); }
}
