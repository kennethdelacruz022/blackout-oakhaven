// BLACKOUT: OAKHAVEN — Realistic Movement Physics, Solid Player Collision, Cry of Fear Blackout & 8 Missions

import * as THREE from './vendor/three.module.min.js';
import {
  WEAPONS,
  WEAPON_ORDER,
  BACKPACK_LEVELS,
  getWeaponBagSlots,
  MAPS,
  NMO_OBJECTIVES,
  DIFFICULTIES,
  MISSIONS,
  QUICK_COMMS,
  MAX_PLAYERS,
  normalizeFriendId,
  loadSettings,
  saveSettings,
  applyPresetToSettings
} from './config.js';
import { createTextureLibrary } from './textures.js';
import { HorrorAudio } from './audio.js';
import { BlackoutVillage } from './world.js';
import { WeaponSystem } from './weapons.js';
import { RemotePlayerAvatar, HorrorEnemy } from './entities.js';
import { MultiplayerClient } from './network.js';
import { SquadVoiceChat } from './voice.js';

const PLAYER_RADIUS = 0.44;
const ENEMY_RADIUS = 0.44;

class BlackoutGame {
  constructor() {
    this.settings = loadSettings();
    this.audio = new HorrorAudio();
    this.pttTouchId = null;
    this.pttKeyDown = false;
    this._lastVoiceOfflineHintAt = 0;
    this.hudChatOpen = false;
    this._hudChatMsgs = [];
    this._hudChatUnread = 0;
    this.voice = new SquadVoiceChat({
      onFrame: (b64, sr) => {
        if (this.net && this.net.isOnline) {
          this.net.send({ t: 'voice', d: b64, sr, n: this.settings.playerName });
        }
      },
      onTalkEnd: () => {
        if (this.net && this.net.isOnline) {
          this.net.send({ t: 'voice_end' });
        }
      },
      onStateChange: () => this._renderVoiceHud(),
      onError: (msg) => this._addFeed(`🎙 ${msg}`, 'warn')
    });
    this.voice.setSettings(this.settings);
    this.state = this.settings.skipIntro ? 'menu' : 'intro';
    this.selectedMapId = MAPS.some((m) => m.id === this.settings.selectedMap) ? this.settings.selectedMap : MAPS[0].id;
    this.selectedDifficultyId = DIFFICULTIES.some((d) => d.id === this.settings.selectedDifficulty) ? this.settings.selectedDifficulty : 'normal';
    this.selectedMissionId = MISSIONS.some((m) => m.id === this.settings.selectedMission) ? this.settings.selectedMission : MISSIONS[0].id;
    this.returnAfterSettings = 'menu';
    this.returnAfterFriends = 'menu';
    this.pendingFriendRequests = [];
    this.pendingRoomInvites = [];
    this._activeToastItem = null;
    this._pendingAutoInviteIds = [];

    // FPS & Adaptive Performance Optimizer
    this.fpsFrames = 0;
    this.fpsAccum = 0;
    this.currentFps = 60;
    this.lowFpsStreak = 0;
    this.lastFrameTime = performance.now();
    this.elapsedTime = 0;

    // Realistic grounded player physics state
    this.player = {
      pos: new THREE.Vector3(0, 0, 5.5),
      velX: 0,
      velZ: 0,
      vy: 0,
      grounded: true,
      jumpCooldown: 0,
      landDip: 0,
      yaw: 0,
      pitch: 0,
      targetYaw: 0,
      targetPitch: 0,
      roll: 0,
      camBobX: 0,
      camBobY: 0,
      hp: 100,
      maxHp: 100,
      stamina: 100,
      exhausted: false,
      breathTimer: 0,
      crouching: false,
      sprinting: false,
      alive: true,
      respawnTimer: 0,
      kills: 0,
      headshots: 0,
      wardensKilled: 0,
      deaths: 0,
      score: 0,
      stepPhase: 0,
      lastStepCycle: 0,
      bloodAlpha: 0,
      shake: 0,
      bleeding: false,
      infected: false,
      infectionLevel: 0,
      bandages: 2,
      pills: 1,
      backpackLevel: 1,
      ammoPacks: 0,
      shoveCooldown: 0,
      deathTimer: 0,
      deathRollDir: 1,
      deathStartY: 1.65,
      deathStartPitch: 0,
      deathStartRoll: 0,
      deathThudPlayed: false,
      deathSlideX: 0,
      deathSlideZ: 0,
      pendingGameOver: false
    };

    // Input state
    this.keys = {};
    this.joy = { active: false, id: null, dx: 0, dy: 0 };
    this.lookTouch = { active: false, id: null, lastX: 0, lastY: 0 };
    this.fireHeld = false;
    this.fireTouchId = null;
    this.fireLastX = 0;
    this.fireLastY = 0;
    this.pointerLocked = false;

    // Entities & Mission State
    this.remotePlayers = new Map();
    this.aiBots = [];
    this.enemies = new Map();
    this.corpses = []; // Persistent ragdoll zombie corpses (never just vanish!)
    this.enemyIdSeq = 1;
    this.netSyncTimer = 0;
    this.enemySyncTimer = 0;
    this.nearestInteract = null;
    this.introTimer = 0;
    this.scoreboardOpen = false;
    this.bagOpen = false;
    this._chatOpen = false;
    this._chatActiveThread = 'global'; // 'global' or peerId / targetKey
    this._chatGlobalMsgs = [{
      sys: true,
      text: 'Welcome to Global Chat! Tap any player name or Online User to start a Private DM.'
    }];
    this._chatGlobalUnread = 0;
    this._chatDms = this._loadChatDms(); // { [key]: { id, name, unread, msgs: [...] } }

    this.mission = this._makeFreshMissionState(MISSIONS[0].id);

    this._initThree();
    this._initMultiplayer();
    this._bindUI();
    this._bindControls();
    this._applyAllSettings();
    this._refreshMenuUI();

    this._showScreen(this.state === 'intro' ? 'intro' : 'menu');

    window.addEventListener('android-back', () => {
      if (!document.getElementById('screen-settings').classList.contains('hidden')) {
        this._closeSettings();
      } else if (this.state === 'playing') {
        this._pauseGame();
      } else if (this.state === 'paused') {
        this._resumeGame();
      } else if (this.state === 'intro') {
        this._finishIntro();
      }
    });

    requestAnimationFrame((t) => this._loop(t));
  }

  get _diff() {
    return DIFFICULTIES.find((d) => d.id === this.selectedDifficultyId) || DIFFICULTIES[1];
  }

  _isGuestInOnlineRoom() {
    return Boolean(this.net && (this.net.isOnline || this.net._pendingRoomJoin) && !this.net.isHost);
  }

  _setDifficulty(diffId, persist = true, fromHost = false) {
    if (!fromHost && this._isGuestInOnlineRoom()) return;
    const valid = DIFFICULTIES.find((d) => d.id === diffId);
    const nextId = valid ? valid.id : 'normal';
    this.selectedDifficultyId = nextId;
    if (persist) {
      this.settings.selectedDifficulty = nextId;
      saveSettings(this.settings);
    }
    this._refreshMenuUI();
    if (this.net) {
      this._syncRoomMeta();
      if (this.net.isOnline && this.net.isHost && this.state === 'menu') {
        this._broadcastLobbySync();
      }
    }
  }

  _makeFreshMissionState(missionId) {
    return {
      id: missionId,
      mapId: this.selectedMapId || 'oakhaven',
      difficulty: this.selectedDifficultyId || 'normal',
      stage: 0,
      fuses: 0,
      tags: 0,
      relics: 0,
      blackboxes: 0,
      hasBlackBox: false,
      uploadActive: false,
      uploadTimer: 80,
      powerRestored: false,
      wardenSpawned: false,
      wardensKilled: 0,
      extractActive: false,
      extractTimer: missionId === 'cry_of_darkness' ? 50 : missionId === 'lost_squad' ? 65 : 70,
      kills: 0,
      wave: 1,
      spawnTimer: 2.0
    };
  }

  _initThree() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: this.settings.preset === 'high' || this.settings.preset === 'ultra',
      powerPreference: 'high-performance',
      stencil: false
    });
    this.renderer.shadowMap.enabled = this.settings.shadows !== 'off';
    this.renderer.shadowMap.type = this.settings.shadows === 'low' ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this._shadowFrame = 0;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    // Reusable per-frame scratch buffers (zero GC allocations during gameplay loop!)
    this._camFwd = new THREE.Vector3();
    this._tmpV1 = new THREE.Vector3();
    this._solidBodies = [];
    this.hudEditMode = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, window.innerWidth / window.innerHeight, 0.08, this.settings.drawDistance);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.textures = createTextureLibrary(this.renderer);
    this.world = new BlackoutVillage(this.scene, this.textures, this.selectedMapId);
    this.weapons = new WeaponSystem(this.scene, this.camera, this.textures);
    this.weapons.audio = this.audio;
    this.raycaster = new THREE.Raycaster();

    this._onResize();
    window.addEventListener('resize', () => this._onResize());
  }

  _setMap(mapId, persist = true, fromHost = false) {
    if (!fromHost && this._isGuestInOnlineRoom()) return;
    const valid = MAPS.find((m) => m.id === mapId);
    const nextId = valid ? valid.id : MAPS[0].id;
    if (this.selectedMapId === nextId && this.world && this.world.mapId === nextId) return;
    this.selectedMapId = nextId;
    if (persist) {
      this.settings.selectedMap = nextId;
      saveSettings(this.settings);
    }
    if (this.world) this.world.dispose();
    this.world = new BlackoutVillage(this.scene, this.textures, nextId);
    this.world.setParticleQuality(this.settings.particles);
    if (this.mission) {
      this.world.configureForMission(this.mission.id);
      if (this.mission.powerRestored) this.world.setPowerRestored(true);
    }
    this._refreshMenuUI();
    if (this.net) {
      this._syncRoomMeta();
      if (this.net.isOnline && this.net.isHost && this.state === 'menu') {
        this._broadcastLobbySync();
      }
    }
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(Math.max(0.45, dpr * this.settings.resolutionScale));
    this.renderer.setSize(w, h, false);
    if (typeof this._syncJoystickModeUI === 'function' && !this.joy?.active) {
      this._syncJoystickModeUI();
    }
  }

  _getCurrentRoomMeta(inGameOverride = undefined) {
    const mp = MAPS.find((m) => m.id === this.selectedMapId) || MAPS[0];
    const df = this._diff;
    const ms = MISSIONS.find((m) => m.id === this.selectedMissionId) || MISSIONS[0];
    return {
      mapId: mp.id,
      mapName: mp.name,
      difficulty: df.id,
      diffTag: df.tag,
      missionId: ms.id,
      missionTitle: ms.title,
      inGame: inGameOverride !== undefined ? Boolean(inGameOverride) : (this.state === 'playing' || this.state === 'paused')
    };
  }

  _syncRoomMeta(inGameOverride = undefined) {
    if (!this.net) return;
    this.net.setRoomMeta(this._getCurrentRoomMeta(inGameOverride));
  }

  _broadcastLobbySync() {
    if (!this.net || !this.net.isOnline || !this.net.isHost) return;
    const aiFill = Boolean(document.getElementById('chk-ai-fill')?.checked);
    this.net.send({
      t: 'lobby_sync',
      mapId: this.selectedMapId,
      difficulty: this.selectedDifficultyId,
      missionId: this.selectedMissionId,
      aiFill,
      inGame: this.state === 'playing' || this.state === 'paused'
    });
  }

  _initMultiplayer() {
    this._browserState = 'scanning';
    this.lobbyView = 'solo';
    this.net = new MultiplayerClient({
      onStatus: (text) => this._updateLobbyStatus(text),
      onPing: () => this._updatePingPills(),
      onHostChange: () => {
        this._syncHostPermissionsUI();
        this._updateLobbyRoster();
      },
      onBrowserState: (st) => {
        this._browserState = st;
        const countEl = document.getElementById('pub-room-count');
        if (countEl) {
          const rooms = this.net ? this.net.getPublicRoomList() : [];
          countEl.classList.toggle('offline', st === 'offline');
          if (st === 'scanning' && rooms.length === 0) countEl.textContent = 'SCANNING...';
          else if (st === 'offline' && rooms.length === 0) countEl.textContent = 'OFFLINE MODE';
          else countEl.textContent = `${rooms.length} ONLINE`;
        }
        this._updatePingPills();
        this._updateFriendsNetPill();
      },
      onConnected: (roomCode, isPublic) => {
        const codeInput = document.getElementById('input-room-code');
        if (codeInput) codeInput.value = roomCode;
        const titleEl = document.getElementById('room-code-title');
        if (titleEl) titleEl.textContent = `ROOM ${roomCode}`;
        const visEl = document.getElementById('room-vis-pill');
        if (visEl) {
          visEl.textContent = isPublic ? 'PUBLIC' : 'PRIVATE';
          visEl.className = 'pub-tag ' + (isPublic ? 'mine' : '');
        }
        if (this.state === 'menu') this._setLobbyView('room');
        this._syncRoomMeta();
        this._syncHostPermissionsUI();
        this._updateLobbyRoster();
        this._updatePingPills();
        this._renderPublicRooms(this.net.getPublicRoomList());
        // Flush any invites queued when user tapped INVITE before creating a server!
        if (this._pendingAutoInviteIds.length > 0) {
          const toInvite = [...this._pendingAutoInviteIds];
          this._pendingAutoInviteIds = [];
          for (const fid of toInvite) {
            this.net.sendRoomInvite(fid);
          }
          this._setFriendMsg(`Created Server ${roomCode} & sent invite!`, 'ok');
          this._addFeed(`Server ${roomCode} created & invite sent!`, 'ok');
        } else {
          const visLabel = isPublic ? 'Public Server' : 'Private Room';
          this._addFeed(`Connected to ${visLabel} ${roomCode} (Max 4 Players)`, 'ok');
        }
        this._renderFriendsModal();
      },
      onDisconnect: () => {
        for (const av of this.remotePlayers.values()) av.dispose();
        this.remotePlayers.clear();
        if (this.state === 'menu' && this.lobbyView === 'room') {
          this._setLobbyView('multiplayer');
        }
        this._syncHostPermissionsUI();
        this._updateLobbyRoster();
        this._updatePingPills();
        this._renderPublicRooms(this.net.getPublicRoomList());
        this._renderFriendsModal();
      },
      onError: (err) => {
        this._pendingAutoInviteIds = [];
        this._addFeed(err, 'warn');
        this._updateLobbyStatus(err, false);
        if (this.state === 'menu' && this.lobbyView === 'room' && !this.net.isOnline) {
          this._setLobbyView('multiplayer');
        }
      },
      onPeerJoin: (id, name) => {
        if (!this.remotePlayers.has(id)) {
          const av = new RemotePlayerAvatar(this.scene, this.textures, id, name, false);
          const slotIdx = this.remotePlayers.size + 1;
          const isNmo = Boolean(this.world && this.world.isNmoMap);
          const sx = slotIdx % 2 === 0 ? -1.4 : 1.4;
          const sz = isNmo ? (113.5 + (slotIdx > 2 ? 1.5 : 0)) : (5.5 + slotIdx * 1.1);
          const sy = (this.world && typeof this.world.getGroundY === 'function') ? this.world.getGroundY(sx, sz) : 0;
          av.pos.set(sx, sy, sz);
          av.targetPos.copy(av.pos);
          av.group.position.copy(av.pos);
          this.remotePlayers.set(id, av);
        }
        this._updateFriendCachedName(id, name);
        this._addFeed(`${name} joined the squad!`, 'ok');
        this._syncHostPermissionsUI();
        this._updateLobbyRoster();
        this._syncAiBotCount();
        this._renderPublicRooms(this.net.getPublicRoomList());
        this._renderFriendsModal();
        if (this.net.isHost) {
          if (this.state === 'playing' || this.state === 'paused') {
            this.net.send({
              t: 'start_match',
              mapId: this.selectedMapId,
              difficulty: this.selectedDifficultyId,
              missionId: this.mission.id,
              seed: this.matchSeed,
              m: this.mission
            });
            this._broadcastMissionState();
          } else {
            this._broadcastLobbySync();
          }
        }
      },
      onPeerLeave: (id, name) => {
        this.voice?.receiveTalkEnd(id);
        const av = this.remotePlayers.get(id);
        if (av) {
          av.dispose();
          this.remotePlayers.delete(id);
        }
        this._addFeed(`${name || 'Teammate'} disconnected.`, 'warn');
        this._syncHostPermissionsUI();
        this._updateLobbyRoster();
        this._syncAiBotCount();
        this._renderPublicRooms(this.net.getPublicRoomList());
        this._renderFriendsModal();
      },
      onMessage: (msg) => this._handleNetMessage(msg),
      onPublicRooms: (rooms) => {
        this._renderPublicRooms(rooms);
        this._updatePingPills();
        this._renderFriendsModal();
      },
      onFriendPresence: () => {
        // Refresh cached names from live presence if a friend renamed themselves
        let changed = false;
        for (const f of this.settings.friends) {
          const p = this.net.getFriendPresence(f.id);
          if (p.online && p.name && p.name !== f.name) {
            f.name = p.name;
            changed = true;
          }
        }
        if (changed) saveSettings(this.settings);
        this._renderFriendsModal();
      },
      onDirectoryReady: () => {
        this._flushPendingFriendRequests();
        if (this._chatOpen) this._renderChatModal();
      },
      onSocialTick: () => {
        this._flushPendingFriendRequests();
      },
      onFriendRequest: (req) => this._onIncomingFriendRequest(req),
      onFriendAccepted: (acc) => this._onFriendAccepted(acc),
      onRoomInvite: (inv) => this._onIncomingRoomInvite(inv),
      onGlobalChat: (msg) => this._onIncomingGlobalChat(msg),
      onPrivateChat: (msg) => this._onIncomingPrivateChat(msg),
      onOnlineUsers: () => { if (this._chatOpen) this._renderChatModal(); }
    }, {
      playerId: this.settings.playerId,
      playerName: this.settings.playerName
    });
    this.net.setFriendIds(this.settings.friends.map((f) => f.id));
    this._syncRoomMeta(false);
    this.net.startPublicBrowser();
  }

  // =========================================================================
  // PROFILE NAME, FRIENDS LIST & LIVE INVITES (OFFLINE + ONLINE)
  // =========================================================================
  _setPlayerName(rawName, showMsg = true) {
    const clean = String(rawName || '').trim().replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 14).toUpperCase();
    const msgEl = document.getElementById('profile-save-msg');
    if (!clean) {
      if (showMsg && msgEl) msgEl.textContent = 'Enter a valid name (letters or numbers).';
      return false;
    }
    this.settings.playerName = clean;
    saveSettings(this.settings);
    if (this.net) this.net.setIdentity(this.settings.playerId, clean);
    const inputEl = document.getElementById('set-player-name');
    if (inputEl) inputEl.value = clean;
    this._refreshMenuUI();
    this._renderFriendsModal();
    if (showMsg && msgEl) {
      msgEl.textContent = `Name saved permanently as "${clean}"!`;
      clearTimeout(this._profileMsgTimer);
      this._profileMsgTimer = setTimeout(() => { if (msgEl) msgEl.textContent = ''; }, 3000);
    }
    return true;
  }

  _copyFriendId(msgTargetId = 'friend-action-msg') {
    const id = this.settings.playerId || (this.net && this.net.playerId) || '';
    if (!id) return;
    const done = () => {
      const el = document.getElementById(msgTargetId);
      if (el) {
        el.textContent = `Copied your Friend ID: ${id}`;
        el.className = msgTargetId === 'profile-save-msg' ? 'profile-save-msg' : 'friend-action-msg ok';
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(id).then(done).catch(() => {
        this._copyFallback(id);
        done();
      });
    } else {
      this._copyFallback(id);
      done();
    }
  }

  _copyFallback(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {}
  }

  _setFriendMsg(text, kind = '') {
    const el = document.getElementById('friend-action-msg');
    if (!el) return;
    el.textContent = text;
    el.className = 'friend-action-msg' + (kind ? ' ' + kind : '');
  }

  _updateFriendsNetPill() {
    const pill = document.getElementById('friends-net-pill');
    if (!pill) return;
    const online = this.net && this.net.isDirectoryOnline;
    pill.classList.toggle('offline', !online);
    pill.textContent = online ? 'ONLINE' : (this._browserState === 'scanning' ? 'CONNECTING...' : 'OFFLINE MODE');
  }

  _updateFriendsBadge() {
    const total = this.pendingFriendRequests.length + this.pendingRoomInvites.length;
    const badge = document.getElementById('friends-badge');
    if (!badge) return;
    badge.textContent = String(total);
    badge.classList.toggle('hidden', total === 0);
  }

  _updateFriendCachedName(id, name) {
    if (!id || !name) return;
    const existing = this.settings.friends.find((f) => f.id === id);
    if (existing && existing.name !== name) {
      existing.name = String(name).slice(0, 14);
      saveSettings(this.settings);
    }
  }

  _addFriendRecord(id, name = '', pending = false) {
    const rawId = String(id || '').trim().toUpperCase();
    const norm = rawId.startsWith('BO-') || /^[A-Z0-9]{5}$/.test(rawId) ? normalizeFriendId(rawId) : rawId.replace(/[^A-Z0-9 _-]/g, '').slice(0, 14);
    if (!norm || norm === this.settings.playerId) return null;

    const cleanName = (name && String(name).trim().slice(0, 14)) || norm;
    let existing = this.settings.friends.find((f) => f.id === norm);
    // If accepting a real BO-XXXXX ID, upgrade any earlier name-only placeholder entry!
    if (!existing && norm.startsWith('BO-')) {
      const nameKey = cleanName.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      const placeholder = this.settings.friends.find((f) =>
        !f.id.startsWith('BO-') && (
          f.id.toUpperCase().replace(/[^A-Z0-9_-]/g, '') === nameKey ||
          f.name.toUpperCase().replace(/[^A-Z0-9_-]/g, '') === nameKey
        )
      );
      if (placeholder) {
        placeholder.id = norm;
        placeholder.name = cleanName;
        placeholder.pending = Boolean(pending);
        existing = placeholder;
      }
    }

    if (!existing) {
      existing = { id: norm, name: cleanName, addedAt: Date.now(), pending: Boolean(pending) };
      this.settings.friends.push(existing);
    } else {
      if (name && String(name).trim()) existing.name = cleanName;
      if (!pending) existing.pending = false;
    }
    saveSettings(this.settings);
    if (this.net) this.net.setFriendIds(this.settings.friends.map((f) => f.id));
    this._updateLobbyRoster();
    this._renderFriendsModal();
    return existing;
  }

  _removeFriend(id) {
    this.settings.friends = this.settings.friends.filter((f) => f.id !== id);
    saveSettings(this.settings);
    if (this.net) this.net.setFriendIds(this.settings.friends.map((f) => f.id));
    this._updateLobbyRoster();
    this._renderFriendsModal();
    this._setFriendMsg('Friend removed.', '');
  }

  _flushPendingFriendRequests() {
    if (!this.net || !this.net.isDirectoryOnline) return;
    const now = Date.now();
    for (const f of this.settings.friends) {
      if (f.pending && (now - (f.addedAt || 0)) < 86400000) {
        this.net.sendFriendRequest(f.id, f.name);
      }
    }
  }

  _addFriendByInput(rawInput) {
    const raw = String(rawInput || '').trim();
    if (!raw) {
      this._setFriendMsg('Enter a Friend ID (e.g. BO-7K4M9) or Player Name.', 'err');
      return false;
    }
    const upper = raw.toUpperCase();
    // 1. Check if input matches an online peer or live public server host by name or ID
    let resolvedId = '';
    let resolvedName = '';
    if (this.net) {
      for (const p of this.net.peers.values()) {
        if (p.id.toUpperCase() === upper || (p.name && p.name.toUpperCase() === upper)) {
          resolvedId = p.id;
          resolvedName = p.name;
          break;
        }
      }
      if (!resolvedId) {
        for (const r of this.net.publicRooms.values()) {
          if (r.hostId && (r.hostId.toUpperCase() === upper || (r.hostName && r.hostName.toUpperCase() === upper))) {
            resolvedId = r.hostId;
            resolvedName = r.hostName;
            break;
          }
        }
      }
    }
    if (!resolvedId) {
      // Distinguish permanent Friend ID (BO-XXXXX or 5-char code) vs Display Name (e.g. JUAN, SHADOW_PH, OP-123)
      const stripped = upper.replace(/[^A-Z0-9-]/g, '');
      if (stripped.startsWith('BO-')) {
        resolvedId = normalizeFriendId(stripped);
      } else if (/^[A-Z0-9]{5}$/.test(stripped) && /[0-9]/.test(stripped)) {
        // 5-char alphanumeric code containing a digit (e.g. 7K4M9) -> normalize to BO-7K4M9 AND also try name!
        resolvedId = normalizeFriendId(stripped);
        resolvedName = raw.toUpperCase().slice(0, 14);
      } else {
        // Player Display Name -> deliver via name-based inbox AND auto-upgrade to their real BO-ID when they accept!
        resolvedId = upper.replace(/[^A-Z0-9 _-]/g, '').slice(0, 14);
        resolvedName = resolvedId;
      }
    }
    if (!resolvedId || resolvedId.length < 2) {
      this._setFriendMsg('Invalid Friend ID or Name. Example: BO-7K4M9', 'err');
      return false;
    }
    if (resolvedId === this.settings.playerId || resolvedId === this.settings.playerName.toUpperCase()) {
      this._setFriendMsg('You cannot add yourself!', 'err');
      return false;
    }

    const rec = this._addFriendRecord(resolvedId, resolvedName || resolvedId, true);
    const inputEl = document.getElementById('input-add-friend');
    if (inputEl) inputEl.value = '';

    const sent = this.net && this.net.sendFriendRequest(rec.id, rec.name);
    if (sent) {
      this.net.pingFriends([rec.id]);
      this._setFriendMsg(`Friend request sent to ${rec.name}! Waiting for them to accept...`, 'ok');
    } else {
      this._setFriendMsg(`Saved ${rec.name} — request will auto-send as soon as online!`, 'ok');
    }
    return true;
  }

  _inviteFriend(friendId) {
    const friend = this.settings.friends.find((f) => f.id === friendId);
    const label = friend ? friend.name : friendId;
    if (!this.net || !this.net.isDirectoryOnline) {
      this._setFriendMsg('Offline Mode — connect to internet to send squad invites.', 'err');
      return false;
    }
    if (this.net.isOnline && this.net.roomCode) {
      const ok = this.net.sendRoomInvite(friendId, friend ? friend.name : '');
      if (ok) {
        this._setFriendMsg(`Invited ${label} to Room ${this.net.roomCode}!`, 'ok');
        this._addFeed(`Sent squad invite to ${label} (Room ${this.net.roomCode})`, 'ok');
      } else {
        this._setFriendMsg('Could not send invite — try Refresh.', 'err');
      }
      return ok;
    }
    // Not in a room yet? Auto-create a Public Server and invite them seamlessly!
    this._pendingAutoInviteIds.push(friendId);
    this._syncRoomMeta(this.state === 'playing' || this.state === 'paused');
    const code = this.net.generateRoomCode();
    document.getElementById('input-room-code').value = code;
    this._setFriendMsg(`Creating Server ${code} & inviting ${label}...`, '');
    this.net.connectOnline(code, this.settings.playerName, '', true, { asCreator: true });
    return true;
  }

  _notifyAlertHaptic() {
    try { this.audio.playRadioStatic(); } catch {}
    if (this.settings.haptics && window.AndroidBridge && typeof window.AndroidBridge.vibrate === 'function') {
      try { window.AndroidBridge.vibrate(55); } catch {}
    }
  }

  _onIncomingFriendRequest(req) {
    if (!req || !req.fromId || req.fromId === this.settings.playerId) return;
    // Already accepted friends? Silently reply accept & update their name so sender's pending state clears!
    const existing = this.settings.friends.find((f) => f.id === req.fromId && !f.pending);
    if (existing) {
      if (req.fromName && existing.name !== req.fromName) {
        existing.name = String(req.fromName).slice(0, 14);
        saveSettings(this.settings);
      }
      this.net.acceptFriendRequest(req.fromId, req.fromName || '');
      this._renderFriendsModal();
      return;
    }

    // Avoid re-popping an already-shown pending request from the same sender (6.5s retry ticks!)
    const alreadyQueued = this.pendingFriendRequests.find((r) => r.fromId === req.fromId);
    if (alreadyQueued) {
      alreadyQueued.fromName = req.fromName || alreadyQueued.fromName;
      alreadyQueued.ts = Date.now();
      return;
    }

    const item = {
      type: 'friend_req',
      fromId: req.fromId,
      fromName: req.fromName || req.fromId,
      ts: Date.now()
    };
    this.pendingFriendRequests.unshift(item);
    this._updateFriendsBadge();
    this._renderFriendsModal();
    this._showInviteToast(item);
    this._addFeed(`Friend request from ${item.fromName} (${item.fromId})!`, 'ok');
    this._notifyAlertHaptic();
  }

  _onFriendAccepted(acc) {
    if (!acc || !acc.fromId) return;
    const prev = this.settings.friends.find((f) => f.id === acc.fromId);
    const wasPending = !prev || prev.pending;
    this._addFriendRecord(acc.fromId, acc.fromName || acc.fromId, false);
    this._setFriendMsg(`${acc.fromName || acc.fromId} accepted your friend request!`, 'ok');
    if (wasPending) {
      this._addFeed(`${acc.fromName || acc.fromId} accepted your friend request!`, 'ok');
      this._showInviteToast({
        type: 'friend_ok',
        fromId: acc.fromId,
        fromName: acc.fromName || acc.fromId
      });
      this._notifyAlertHaptic();
    }
  }

  _onIncomingRoomInvite(inv) {
    if (!inv || !inv.room || !inv.fromId) return;
    this.pendingRoomInvites = this.pendingRoomInvites.filter((x) => x.fromId !== inv.fromId);
    const item = {
      type: 'room_invite',
      fromId: inv.fromId,
      fromName: inv.fromName || inv.fromId,
      room: inv.room,
      hostId: inv.hostId || inv.fromId,
      brokerUrl: inv.brokerUrl || '',
      mapId: inv.mapId || 'village',
      mapName: inv.mapName || 'OAKHAVEN TOWN',
      difficulty: inv.difficulty || 'normal',
      diffTag: inv.diffTag || 'NORMAL',
      missionId: inv.missionId || 'blackout_protocol',
      missionTitle: inv.missionTitle || 'CH.1 — BLACKOUT PROTOCOL',
      inGame: Boolean(inv.inGame),
      ts: Date.now()
    };
    this.pendingRoomInvites.unshift(item);
    this._updateFriendCachedName(inv.fromId, inv.fromName);
    this._updateFriendsBadge();
    this._renderFriendsModal();
    this._showInviteToast(item);
    this._addFeed(`Squad invite from ${item.fromName} (Room ${item.room})!`, 'ok');
    this._notifyAlertHaptic();
  }

  _acceptFriendRequest(fromId) {
    const req = this.pendingFriendRequests.find((r) => r.fromId === fromId);
    this.pendingFriendRequests = this.pendingFriendRequests.filter((r) => r.fromId !== fromId);
    if (req) {
      this._addFriendRecord(req.fromId, req.fromName, false);
      this.net.acceptFriendRequest(req.fromId, req.fromName);
      this._setFriendMsg(`Added ${req.fromName} to your Friend List!`, 'ok');
    }
    if (this._activeToastItem && this._activeToastItem.type === 'friend_req' && this._activeToastItem.fromId === fromId) {
      this._hideInviteToast();
    }
    this._updateFriendsBadge();
    this._renderFriendsModal();
  }

  _declineFriendRequest(fromId) {
    this.pendingFriendRequests = this.pendingFriendRequests.filter((r) => r.fromId !== fromId);
    if (this._activeToastItem && this._activeToastItem.type === 'friend_req' && this._activeToastItem.fromId === fromId) {
      this._hideInviteToast();
    }
    this._updateFriendsBadge();
    this._renderFriendsModal();
  }

  _acceptRoomInvite(inv) {
    if (!inv || !inv.room) return;
    this.pendingRoomInvites = this.pendingRoomInvites.filter((x) => !(x.fromId === inv.fromId && x.room === inv.room));
    this._hideInviteToast();
    this._updateFriendsBadge();
    this._closeFriends(true);

    if (this.state !== 'menu') {
      this.state = 'menu';
      this._showScreen('menu');
    }
    this.audio.init();
    if (inv.mapId) this._setMap(inv.mapId, false, true);
    if (inv.difficulty) this._setDifficulty(inv.difficulty, false, true);
    if (inv.missionId) this.selectedMissionId = inv.missionId;
    document.getElementById('input-room-code').value = inv.room;
    this.net.connectOnline(inv.room, this.settings.playerName, '', true, {
      asCreator: false,
      hostId: inv.hostId || null,
      brokerUrl: inv.brokerUrl || ''
    });
    this._setLobbyView('room');
    this._refreshMenuUI();
    this._addFeed(`Joining ${inv.fromName}'s server (${inv.room})...`, 'ok');
  }

  _declineRoomInvite(fromId, room) {
    this.pendingRoomInvites = this.pendingRoomInvites.filter((x) => !(x.fromId === fromId && x.room === room));
    if (this._activeToastItem && this._activeToastItem.type === 'room_invite' && this._activeToastItem.fromId === fromId) {
      this._hideInviteToast();
    }
    this._updateFriendsBadge();
    this._renderFriendsModal();
  }

  _showInviteToast(item) {
    const toast = document.getElementById('invite-toast');
    const titleEl = document.getElementById('invite-toast-title');
    const subEl = document.getElementById('invite-toast-sub');
    const accBtn = document.getElementById('btn-toast-accept');
    const decBtn = document.getElementById('btn-toast-decline');
    if (!toast || !titleEl || !subEl || !accBtn || !decBtn) return;

    this._activeToastItem = item;
    toast.classList.remove('req-alert', 'ok-alert');
    accBtn.classList.remove('hidden');
    decBtn.textContent = 'DECLINE';

    if (item.type === 'room_invite') {
      titleEl.textContent = `📩 INVITE FROM ${item.fromName}`;
      subEl.textContent = `Room ${item.room} • ${item.mapName} (${item.diffTag})${item.inGame ? ' • IN GAME' : ''}`;
      accBtn.textContent = 'ACCEPT & JOIN';
    } else if (item.type === 'dm') {
      titleEl.textContent = `💬 PRIVATE MSG FROM ${item.fromName}`;
      subEl.textContent = String(item.text || '').slice(0, 88);
      accBtn.textContent = 'REPLY';
      decBtn.textContent = 'DISMISS';
    } else if (item.type === 'friend_ok') {
      toast.classList.add('ok-alert');
      titleEl.textContent = `✅ FRIEND ADDED`;
      subEl.textContent = `${item.fromName} accepted your friend request!`;
      accBtn.classList.add('hidden');
      decBtn.textContent = 'OK';
    } else {
      toast.classList.add('req-alert');
      titleEl.textContent = `👤 FRIEND REQUEST FROM ${item.fromName}`;
      subEl.textContent = `${item.fromName} (${item.fromId}) wants to add you as a friend`;
      accBtn.textContent = 'ACCEPT';
    }
    toast.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this._hideInviteToast(), item.type === 'friend_ok' ? 6000 : item.type === 'dm' ? 9500 : 25000);
  }

  _hideInviteToast() {
    this._activeToastItem = null;
    clearTimeout(this._toastTimer);
    document.getElementById('invite-toast')?.classList.add('hidden');
  }

  _openFriends(fromScreen = 'menu') {
    this.returnAfterFriends = fromScreen;
    if (fromScreen === 'paused') {
      document.getElementById('screen-pause')?.classList.add('hidden');
    }
    const idEl = document.getElementById('friends-my-id');
    if (idEl) idEl.textContent = this.settings.playerId;
    this._setFriendMsg('');
    this._updateFriendsNetPill();
    if (this.net && this.net.isDirectoryOnline) {
      this.net.pingFriends(this.settings.friends.map((f) => f.id));
      this._flushPendingFriendRequests();
    }
    this._renderFriendsModal();
    document.getElementById('screen-friends')?.classList.remove('hidden');
  }

  _closeFriends(skipRestore = false) {
    document.getElementById('screen-friends')?.classList.add('hidden');
    if (!skipRestore && this.returnAfterFriends === 'paused' && this.state === 'paused') {
      document.getElementById('screen-pause')?.classList.remove('hidden');
    }
  }

  _renderFriendsModal() {
    const idEl = document.getElementById('friends-my-id');
    if (idEl) idEl.textContent = this.settings.playerId;
    this._updateFriendsNetPill();
    this._updateFriendsBadge();

    // 1. Render Pending Invites & Friend Requests
    const pendBox = document.getElementById('friends-pending-box');
    const pendList = document.getElementById('friends-pending-list');
    if (pendBox && pendList) {
      const hasPend = this.pendingRoomInvites.length > 0 || this.pendingFriendRequests.length > 0;
      pendBox.classList.toggle('hidden', !hasPend);
      pendList.innerHTML = '';
      for (const inv of this.pendingRoomInvites) {
        const row = document.createElement('div');
        row.className = 'friend-row pending';
        row.innerHTML = `
          <div class="friend-meta">
            <div class="friend-name-line">📩 ${inv.fromName} <span class="pub-tag live">INVITE</span></div>
            <div class="friend-sub online">Room ${inv.room} • ${inv.mapName} • ${inv.diffTag}${inv.inGame ? ' • IN GAME' : ''}</div>
          </div>
          <div class="friend-actions">
            <button type="button" class="btn btn-xs btn-primary js-acc-inv">JOIN</button>
            <button type="button" class="btn btn-xs btn-ghost js-dec-inv">✕</button>
          </div>
        `;
        row.querySelector('.js-acc-inv').addEventListener('click', () => this._acceptRoomInvite(inv));
        row.querySelector('.js-dec-inv').addEventListener('click', () => this._declineRoomInvite(inv.fromId, inv.room));
        pendList.appendChild(row);
      }
      for (const req of this.pendingFriendRequests) {
        const row = document.createElement('div');
        row.className = 'friend-row pending';
        row.innerHTML = `
          <div class="friend-meta">
            <div class="friend-name-line">👤 ${req.fromName} <span class="friend-id-dim">${req.fromId}</span></div>
            <div class="friend-sub">Sent you a friend request</div>
          </div>
          <div class="friend-actions">
            <button type="button" class="btn btn-xs btn-primary js-acc-req">ACCEPT</button>
            <button type="button" class="btn btn-xs btn-ghost js-dec-req">✕</button>
          </div>
        `;
        row.querySelector('.js-acc-req').addEventListener('click', () => this._acceptFriendRequest(req.fromId));
        row.querySelector('.js-dec-req').addEventListener('click', () => this._declineFriendRequest(req.fromId));
        pendList.appendChild(row);
      }
    }

    // 2. Render Saved Friend List (sorted: Online first, then Offline)
    const listEl = document.getElementById('friends-list');
    const countEl = document.getElementById('friends-count');
    if (!listEl) return;
    const friends = this.settings.friends || [];
    if (countEl) countEl.textContent = String(friends.length);
    if (!friends.length) {
      listEl.innerHTML = '<div class="pub-empty">No friends added yet — share your Friend ID above or add a friend!</div>';
      return;
    }

    const dirOnline = Boolean(this.net && this.net.isDirectoryOnline);
    const enriched = friends.map((f) => {
      const pres = this.net ? this.net.getFriendPresence(f.id) : { online: false };
      return { ...f, pres };
    }).sort((a, b) => (b.pres.online ? 1 : 0) - (a.pres.online ? 1 : 0));

    listEl.innerHTML = '';
    for (const f of enriched) {
      const p = f.pres;
      const inSameRoom = Boolean(this.net && this.net.isOnline && p.room && p.room === this.net.roomCode);
      const canJoin = Boolean(dirOnline && p.online && p.room && !inSameRoom && (!p.players || p.players < MAX_PLAYERS));
      const canInvite = Boolean(dirOnline && !inSameRoom);

      let subText = f.pending
        ? (dirOnline ? 'Friend request sent (waiting for accept)...' : 'Request queued (offline)')
        : (dirOnline ? 'Offline' : 'Offline Mode (saved locally)');
      if (p.online) {
        if (inSameRoom) subText = `In Your Squad • Room ${p.room}`;
        else if (p.room) subText = `${p.inGame ? 'In Game' : 'In Room'} ${p.room} • ${p.mapName || 'Oakhaven'} (${p.diffTag || 'NORMAL'})`;
        else subText = 'Online • In Lobby';
      }

      const row = document.createElement('div');
      row.className = 'friend-row' + (p.online ? ' online' : '');
      row.innerHTML = `
        <div class="friend-meta">
          <div class="friend-name-line">
            <span class="dot ${p.online ? 'online' : 'offline'}"></span>
            <span>${p.name || f.name}</span>
            <span class="friend-id-dim">${f.id}</span>
            ${f.pending ? '<span class="pub-tag">PENDING</span>' : ''}
          </div>
          <div class="friend-sub ${p.online ? 'online' : ''}">${subText}</div>
        </div>
        <div class="friend-actions">
          <button type="button" class="btn btn-xs btn-outline js-chat-f" title="Private Chat">💬 CHAT</button>
          ${f.pending && dirOnline ? '<button type="button" class="btn btn-xs btn-outline js-resend-f">RESEND</button>' : ''}
          ${canJoin ? '<button type="button" class="btn btn-xs btn-primary js-join-f">JOIN</button>' : ''}
          ${canInvite && !f.pending ? '<button type="button" class="btn btn-xs btn-outline js-inv-f">INVITE</button>' : ''}
          <button type="button" class="btn btn-xs btn-ghost js-del-f" title="Remove Friend">✕</button>
        </div>
      `;
      row.querySelector('.js-chat-f')?.addEventListener('click', () => {
        this._closeFriends(true);
        this._openPrivateDm(f.id, p.name || f.name);
      });
      row.querySelector('.js-resend-f')?.addEventListener('click', () => {
        if (this.net.sendFriendRequest(f.id, f.name)) {
          this._setFriendMsg(`Re-sent friend request to ${f.name}!`, 'ok');
        }
      });
      row.querySelector('.js-join-f')?.addEventListener('click', () => {
        this._acceptRoomInvite({
          fromId: f.id,
          fromName: p.name || f.name,
          room: p.room,
          hostId: p.hostId || f.id,
          brokerUrl: p.brokerUrl || '',
          mapId: p.mapId,
          difficulty: p.difficulty,
          missionId: p.missionId,
          inGame: p.inGame
        });
      });
      row.querySelector('.js-inv-f')?.addEventListener('click', () => this._inviteFriend(f.id));
      row.querySelector('.js-del-f')?.addEventListener('click', () => this._removeFriend(f.id));
      listEl.appendChild(row);
    }
  }

  // =========================================================================
  // MAIN MENU GLOBAL CHAT & PRIVATE DMs (FOR RANDOM USERS & FRIENDS)
  // =========================================================================
  _escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  _loadChatDms() {
    try {
      const raw = localStorage.getItem('bo_private_dms_v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch { return {}; }
  }

  _saveChatDms() {
    try {
      const trimmed = {};
      const keys = Object.keys(this._chatDms).slice(-24);
      for (const k of keys) {
        const th = this._chatDms[k];
        if (!th) continue;
        trimmed[k] = {
          id: th.id,
          name: th.name,
          unread: th.unread || 0,
          msgs: (th.msgs || []).slice(-40)
        };
      }
      localStorage.setItem('bo_private_dms_v1', JSON.stringify(trimmed));
    } catch {}
  }

  _ensureDmThread(peerId, peerName) {
    const cleanId = String(peerId || '').trim();
    const cleanName = String(peerName || cleanId || 'SURVIVOR').trim();
    const key = cleanId || ('NAME:' + cleanName.toUpperCase());
    if (!this._chatDms[key]) {
      this._chatDms[key] = { id: cleanId || cleanName, name: cleanName, unread: 0, msgs: [] };
    } else {
      if (cleanName && cleanName !== cleanId) this._chatDms[key].name = cleanName;
      if (cleanId && !String(this._chatDms[key].id).startsWith('BO-') && cleanId.startsWith('BO-')) {
        this._chatDms[key].id = cleanId;
      }
    }
    return { key, thread: this._chatDms[key] };
  }

  _openChatModal(threadKey = null) {
    if (threadKey) this._chatActiveThread = threadKey;
    this._chatOpen = true;
    if (this._chatActiveThread === 'global') {
      this._chatGlobalUnread = 0;
    } else if (this._chatDms[this._chatActiveThread]) {
      this._chatDms[this._chatActiveThread].unread = 0;
      this._saveChatDms();
    }
    if (this.net) {
      if (this.net.isDirectoryOnline) {
        this.net.requestOnlineUsers();
      } else {
        this.net.startPublicBrowser();
      }
    }
    this._updateChatBadge();
    this._renderChatModal();
    document.getElementById('screen-chat')?.classList.remove('hidden');
  }

  _closeChatModal() {
    this._chatOpen = false;
    document.getElementById('screen-chat')?.classList.add('hidden');
  }

  _openExitConfirm() {
    const sub = document.getElementById('exit-confirm-sub');
    if (sub) {
      sub.textContent = this.net?.isOnline
        ? 'You will leave your online room and close Blackout: Oakhaven. Continue?'
        : 'Your settings & friends are saved. Close Blackout: Oakhaven now?';
    }
    document.getElementById('screen-exit-confirm')?.classList.remove('hidden');
  }

  _closeExitConfirm() {
    document.getElementById('screen-exit-confirm')?.classList.add('hidden');
  }

  _confirmExitGame() {
    try { saveSettings(this.settings); } catch {}
    try { this.voice?.dispose(); } catch {}
    try {
      if (this.net) {
        this.net.announceLobbyPresence(true);
        if (this.net.isOnline) this.net.disconnect();
        this.net.closeAllDir();
      }
    } catch {}
    this._closeExitConfirm();

    // Native Android / iOS exit bridge
    if (window.AndroidBridge && typeof window.AndroidBridge.exitApp === 'function') {
      setTimeout(() => {
        try { window.AndroidBridge.exitApp(); } catch {}
      }, 60);
      return;
    }

    // Browser / desktop web fallback
    try { window.close(); } catch {}
    this.state = 'intro';
    document.getElementById('screen-menu')?.classList.add('hidden');
    document.getElementById('screen-intro')?.classList.remove('hidden');
    document.getElementById('screen-intro')?.classList.add('active');
    const cap = document.getElementById('intro-caption');
    if (cap) cap.textContent = 'Exited Blackout: Oakhaven. You can close this tab or tap below to re-enter.';
  }

  _openPrivateDm(peerId, peerName) {
    const cleanId = String(peerId || '').trim();
    const cleanName = String(peerName || cleanId || '').trim();
    if (!cleanId && !cleanName) return;
    if (cleanId === this.settings.playerId) return;
    const { key } = this._ensureDmThread(cleanId, cleanName);
    this._saveChatDms();
    this._openChatModal(key);
    setTimeout(() => document.getElementById('input-chat-msg')?.focus(), 40);
  }

  _startDmByInput(raw) {
    const val = String(raw || '').trim();
    if (!val) return;
    if (val === this.settings.playerId || val.toUpperCase() === this.settings.playerName.toUpperCase()) return;
    // Match known online user or saved friend first so we get their exact BO- ID + name!
    const up = val.toUpperCase();
    const online = this.net ? this.net.getOnlineUsers() : [];
    const hitOnline = online.find((u) => u.id.toUpperCase() === up || u.name.toUpperCase() === up);
    const hitFriend = (this.settings.friends || []).find((f) => f.id.toUpperCase() === up || (f.name && f.name.toUpperCase() === up));
    const targetId = hitOnline?.id || hitFriend?.id || val;
    const targetName = hitOnline?.name || hitFriend?.name || val;
    const inp = document.getElementById('input-chat-dm-target');
    if (inp) inp.value = '';
    this._openPrivateDm(targetId, targetName);
  }

  _onIncomingGlobalChat(msg) {
    this._chatGlobalMsgs.push({
      fromId: msg.fromId,
      fromName: msg.fromName || msg.fromId,
      text: msg.text,
      ts: msg.ts || Date.now(),
      mine: false
    });
    if (this._chatGlobalMsgs.length > 90) this._chatGlobalMsgs.shift();
    if (!(this._chatOpen && this._chatActiveThread === 'global')) {
      this._chatGlobalUnread = Math.min(99, this._chatGlobalUnread + 1);
    }
    this._updateChatBadge();
    if (this._chatOpen) this._renderChatModal();
  }

  _onIncomingPrivateChat(msg) {
    const { key, thread } = this._ensureDmThread(msg.fromId, msg.fromName);
    thread.msgs.push({
      fromId: msg.fromId,
      fromName: msg.fromName || msg.fromId,
      text: msg.text,
      ts: msg.ts || Date.now(),
      mine: false
    });
    if (thread.msgs.length > 60) thread.msgs.shift();
    const viewingThis = this._chatOpen && this._chatActiveThread === key;
    if (!viewingThis) {
      thread.unread = Math.min(99, (thread.unread || 0) + 1);
      this._showInviteToast({
        type: 'dm',
        fromId: msg.fromId,
        fromName: msg.fromName || msg.fromId,
        text: msg.text
      });
      this.audio?.playRadioStatic?.();
    }
    this._saveChatDms();
    this._updateChatBadge();
    if (this._chatOpen) this._renderChatModal();
  }

  _sendActiveChatMessage() {
    const input = document.getElementById('input-chat-msg');
    if (!input) return;
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    if (this._chatActiveThread === 'global') {
      const sent = this.net.sendGlobalChat(text);
      if (sent) {
        this._chatGlobalMsgs.push({
          fromId: this.settings.playerId,
          fromName: this.settings.playerName,
          text: sent.text,
          ts: sent.ts,
          mine: true
        });
        if (this._chatGlobalMsgs.length > 90) this._chatGlobalMsgs.shift();
      }
    } else {
      const th = this._chatDms[this._chatActiveThread];
      if (!th) return;
      const sent = this.net.sendPrivateChat(th.id, th.name, text);
      if (sent) {
        th.msgs.push({
          fromId: this.settings.playerId,
          fromName: this.settings.playerName,
          text: sent.text,
          ts: sent.ts,
          mine: true
        });
        if (th.msgs.length > 60) th.msgs.shift();
        this._saveChatDms();
      }
    }
    this._renderChatModal();
  }

  _updateChatBadge() {
    let totalDmUnread = 0;
    for (const th of Object.values(this._chatDms)) totalDmUnread += (th.unread || 0);
    const total = totalDmUnread + (this._chatGlobalUnread > 0 ? 1 : 0);
    const badge = document.getElementById('chat-badge');
    if (badge) {
      badge.textContent = totalDmUnread > 0 ? String(totalDmUnread) : '•';
      badge.classList.toggle('hidden', total <= 0);
    }
    const gBadge = document.getElementById('chat-global-unread');
    if (gBadge) {
      gBadge.textContent = String(this._chatGlobalUnread);
      gBadge.classList.toggle('hidden', this._chatGlobalUnread <= 0);
    }
  }

  _renderChatModal() {
    const idEl = document.getElementById('chat-my-id');
    if (idEl) idEl.textContent = this.settings.playerId;
    const pill = document.getElementById('chat-net-pill');
    const dirOnline = Boolean(this.net && this.net.isDirectoryOnline);
    if (pill) {
      pill.textContent = dirOnline ? 'ONLINE • GLOBAL RELAY' : 'CONNECTING / OFFLINE';
      pill.classList.toggle('online', dirOnline);
    }
    this._updateChatBadge();

    // Global button active state
    document.getElementById('btn-chat-global')?.classList.toggle('active', this._chatActiveThread === 'global');

    // Friends DM quick-list
    const friends = this.settings.friends || [];
    const friendIds = new Set(friends.map((f) => f.id));
    const fcEl = document.getElementById('chat-friends-count');
    if (fcEl) fcEl.textContent = String(friends.length);
    const flEl = document.getElementById('chat-friends-list');
    if (flEl) {
      flEl.innerHTML = '';
      if (!friends.length) {
        flEl.innerHTML = '<div class="chat-ch-sub" style="padding:3px 4px;">No friends yet</div>';
      } else {
        for (const f of friends) {
          const pres = this.net ? this.net.getFriendPresence(f.id) : { online: false };
          const dmTh = this._chatDms[f.id];
          const unread = dmTh?.unread || 0;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'chat-channel-btn' + (this._chatActiveThread === f.id ? ' active' : '');
          btn.innerHTML = `
            <span class="chat-ch-left"><span class="dot ${pres.online ? 'online' : 'offline'}"></span> ${this._escHtml(pres.name || f.name)}</span>
            ${unread > 0 ? `<span class="chat-unread-pill">${unread}</span>` : ''}
          `;
          btn.addEventListener('click', () => this._openPrivateDm(f.id, pres.name || f.name));
          flEl.appendChild(btn);
        }
      }
    }

    // All Live Online Users (shows yourself when connected + EVERY live online player worldwide!)
    const onlineAll = this.net ? this.net.getOnlineUsers() : [];
    const totalOnlineCount = onlineAll.length + (dirOnline ? 1 : 0);
    const ocEl = document.getElementById('chat-online-count');
    if (ocEl) ocEl.textContent = String(totalOnlineCount);
    const olEl = document.getElementById('chat-online-list');
    if (olEl) {
      olEl.innerHTML = '';
      if (dirOnline) {
        const selfRow = document.createElement('div');
        selfRow.className = 'chat-user-me';
        selfRow.innerHTML = `
          <span class="chat-ch-left"><span class="dot online"></span> ${this._escHtml(this.settings.playerName)}</span>
          <span class="chat-me-tag">YOU</span>
        `;
        olEl.appendChild(selfRow);
      }
      if (!onlineAll.length) {
        const hint = document.createElement('div');
        hint.className = 'chat-ch-sub';
        hint.style.padding = '4px 4px';
        hint.textContent = dirOnline
          ? 'No other players online yet — tap ↻ or enter ID above'
          : 'Connecting to Global Relay...';
        olEl.appendChild(hint);
      } else {
        for (const u of onlineAll) {
          const dmTh = this._chatDms[u.id];
          const unread = dmTh?.unread || 0;
          const isFriend = friendIds.has(u.id);
          const statusTxt = u.inGame ? 'MATCH' : (u.room ? `RM ${u.room}` : 'DM');
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'chat-channel-btn' + (this._chatActiveThread === u.id ? ' active' : '');
          btn.innerHTML = `
            <span class="chat-ch-left"><span class="dot online"></span> ${isFriend ? '★ ' : ''}${this._escHtml(u.name)}</span>
            ${unread > 0 ? `<span class="chat-unread-pill">${unread}</span>` : `<span class="chat-ch-sub">${this._escHtml(statusTxt)}</span>`}
          `;
          btn.addEventListener('click', () => this._openPrivateDm(u.id, u.name));
          olEl.appendChild(btn);
        }
      }
    }

    // Recent non-friend/offline DM threads
    const shownIds = new Set([...friends.map((f) => f.id), ...onlineAll.map((u) => u.id)]);
    const extraThreads = Object.entries(this._chatDms).filter(([k]) => !shownIds.has(k));
    const extraSec = document.getElementById('chat-dm-threads-sec');
    const extraList = document.getElementById('chat-dm-threads-list');
    if (extraSec && extraList) {
      extraSec.classList.toggle('hidden', extraThreads.length === 0);
      extraList.innerHTML = '';
      for (const [k, th] of extraThreads) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chat-channel-btn' + (this._chatActiveThread === k ? ' active' : '');
        btn.innerHTML = `
          <span class="chat-ch-left">📩 ${this._escHtml(th.name)}</span>
          ${th.unread > 0 ? `<span class="chat-unread-pill">${th.unread}</span>` : ''}
        `;
        btn.addEventListener('click', () => this._openPrivateDm(th.id, th.name));
        extraList.appendChild(btn);
      }
    }

    // Render active thread header + messages
    const titleEl = document.getElementById('chat-thread-title');
    const subEl = document.getElementById('chat-thread-sub');
    const actEl = document.getElementById('chat-thread-actions');
    const msgsEl = document.getElementById('chat-messages');
    const inpEl = document.getElementById('input-chat-msg');
    if (!msgsEl) return;

    let msgs = [];
    if (this._chatActiveThread === 'global') {
      if (titleEl) titleEl.textContent = '🌍 GLOBAL CHAT (WORLDWIDE)';
      if (subEl) subEl.textContent = 'Tap any player name in chat to open a Private DM';
      if (actEl) actEl.innerHTML = '';
      if (inpEl) inpEl.placeholder = 'Message everyone in Global Chat...';
      msgs = this._chatGlobalMsgs;
    } else {
      const th = this._chatDms[this._chatActiveThread];
      if (!th) { this._chatActiveThread = 'global'; return this._renderChatModal(); }
      const isFriend = friendIds.has(th.id);
      if (titleEl) titleEl.textContent = `🔒 PRIVATE DM — ${th.name}`;
      if (subEl) subEl.textContent = `${th.id}${isFriend ? ' • Friend' : ' • Random Player'}`;
      if (inpEl) inpEl.placeholder = `Private message to ${th.name}...`;
      if (actEl) {
        actEl.innerHTML = '';
        if (!isFriend) {
          const addBtn = document.createElement('button');
          addBtn.type = 'button';
          addBtn.className = 'btn btn-xs btn-outline';
          addBtn.textContent = '+ ADD FRIEND';
          addBtn.addEventListener('click', () => {
            this._addFriendByInput(th.id);
            this._renderChatModal();
          });
          actEl.appendChild(addBtn);
        }
        if (this.net && this.net.isOnline && this.net.roomCode) {
          const invBtn = document.createElement('button');
          invBtn.type = 'button';
          invBtn.className = 'btn btn-xs btn-primary';
          invBtn.textContent = 'INVITE';
          invBtn.addEventListener('click', () => {
            this.net.sendRoomInvite(th.id, th.name);
            this._addFeed(`Sent squad invite to ${th.name}!`, 'ok');
          });
          actEl.appendChild(invBtn);
        }
      }
      msgs = th.msgs.length
        ? th.msgs
        : [{ sys: true, text: `Private conversation started with ${th.name} (${th.id}). Only you two can see these messages.` }];
    }

    msgsEl.innerHTML = '';
    for (const m of msgs) {
      const div = document.createElement('div');
      if (m.sys) {
        div.className = 'chat-msg sys';
        div.textContent = m.text;
      } else {
        div.className = 'chat-msg' + (m.mine ? ' mine' : '');
        const tStr = new Date(m.ts || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const meta = document.createElement('div');
        meta.className = 'chat-msg-meta';
        const senderBtn = document.createElement('button');
        senderBtn.type = 'button';
        senderBtn.className = 'chat-sender-btn';
        senderBtn.textContent = m.mine ? `${m.fromName} (YOU)` : m.fromName;
        if (!m.mine && this._chatActiveThread === 'global') {
          senderBtn.title = `Private DM ${m.fromName}`;
          senderBtn.addEventListener('click', () => this._openPrivateDm(m.fromId, m.fromName));
        }
        const timeSpan = document.createElement('span');
        timeSpan.textContent = tStr;
        meta.appendChild(senderBtn);
        meta.appendChild(timeSpan);
        const body = document.createElement('div');
        body.className = 'chat-msg-text';
        body.textContent = m.text;
        div.appendChild(meta);
        div.appendChild(body);
      }
      msgsEl.appendChild(div);
    }
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  // =========================================================================
  // LIVE TACTICAL SCOREBOARD (IN-GAME HUD / TAB + END-OF-MATCH SUMMARY)
  // =========================================================================
  _toggleScoreboard(forceState = null) {
    const next = forceState !== null ? Boolean(forceState) : !this.scoreboardOpen;
    this.scoreboardOpen = next;
    const overlay = document.getElementById('scoreboard-overlay');
    if (overlay) overlay.classList.toggle('hidden', !next);
    if (next) this._renderScoreboard();
  }

  _broadcastLocalScore() {
    if (!this.net || !this.net.isOnline) return;
    this.net.send({
      t: 'score',
      kills: this.player.kills,
      headshots: this.player.headshots,
      wardens: this.player.wardensKilled,
      deaths: this.player.deaths,
      score: this.player.score,
      ping: this.net.pingMs || 0
    });
  }

  _buildScoreboardRows() {
    const rows = [];
    rows.push({
      id: this.settings.playerId,
      name: this.settings.playerName,
      role: this.net.isOnline ? (this.net.isHost ? 'HOST' : 'PLAYER') : 'YOU',
      isMe: true,
      kills: this.player.kills || 0,
      headshots: this.player.headshots || 0,
      wardens: this.player.wardensKilled || 0,
      deaths: this.player.deaths || 0,
      hp: Math.max(0, Math.ceil(this.player.hp)),
      alive: this.player.alive,
      ping: this.net.isOnline ? (this.net.pingMs > 0 ? `${this.net.pingMs}ms` : 'LIVE') : 'LOCAL',
      score: this.player.score || 0
    });
    for (const [pid, av] of this.remotePlayers.entries()) {
      const st = av.stats || {};
      rows.push({
        id: pid,
        name: av.name || pid,
        role: this.net.hostId === pid ? 'HOST' : 'CO-OP',
        isMe: false,
        kills: st.kills || 0,
        headshots: st.headshots || 0,
        wardens: st.wardens || 0,
        deaths: st.deaths || 0,
        hp: Math.max(0, Math.ceil(av.hp ?? 100)),
        alive: av.alive !== false,
        ping: st.ping > 0 ? `${st.ping}ms` : 'ONLINE',
        score: st.score || 0
      });
    }
    for (const bot of this.aiBots) {
      rows.push({
        id: bot.id,
        name: bot.name,
        role: 'AI BOT',
        isMe: false,
        kills: bot.kills || 0,
        headshots: bot.headshots || 0,
        wardens: bot.wardensKilled || 0,
        deaths: bot.deaths || 0,
        hp: Math.max(0, Math.ceil(bot.hp ?? 100)),
        alive: bot.alive !== false,
        ping: 'BOT',
        score: bot.score || 0
      });
    }
    return rows.sort((a, b) => (b.score - a.score) || (b.kills - a.kills));
  }

  _renderScoreboardTableHtml(compact = false) {
    const rows = this._buildScoreboardRows();
    const trs = rows.map((r) => {
      const cls = (r.isMe ? 'sb-me ' : '') + (!r.alive ? 'sb-dead' : '');
      const roleCls = r.role === 'HOST' ? 'host' : r.role === 'AI BOT' ? 'bot' : '';
      const hpText = r.alive ? `${r.hp}%` : 'DOWN';
      if (compact) {
        return `<tr class="${cls}">
          <td>${this._escHtml(r.name)}<span class="sb-role-tag ${roleCls}">${r.role}</span></td>
          <td>${r.kills}</td>
          <td>${r.headshots}</td>
          <td>${r.deaths}</td>
          <td class="sb-score-cell">${r.score}</td>
        </tr>`;
      }
      return `<tr class="${cls}">
        <td>${this._escHtml(r.name)}<span class="sb-role-tag ${roleCls}">${r.role}</span></td>
        <td>${r.kills}</td>
        <td>${r.headshots}</td>
        <td>${r.wardens}</td>
        <td>${r.deaths}</td>
        <td>${hpText}</td>
        <td>${this._escHtml(r.ping)}</td>
        <td class="sb-score-cell">${r.score}</td>
      </tr>`;
    }).join('');
    if (compact) {
      return `<div class="pause-sb-mini"><table class="sb-table"><thead><tr><th>OPERATOR</th><th>KILLS</th><th>HS</th><th>DEATHS</th><th>SCORE</th></tr></thead><tbody>${trs}</tbody></table></div>`;
    }
    return trs;
  }

  _renderScoreboard() {
    const tbody = document.getElementById('scoreboard-tbody');
    if (!tbody) return;
    tbody.innerHTML = this._renderScoreboardTableHtml(false);
    const mapCfg = MAPS.find((m) => m.id === this.selectedMapId) || MAPS[0];
    const diffCfg = this._diff || DIFFICULTIES.find((d) => d.id === this.selectedDifficultyId) || DIFFICULTIES[1] || { tag: 'NORMAL' };
    const sub = document.getElementById('sb-subtitle');
    if (sub) sub.textContent = `${mapCfg.name} • ${diffCfg.tag} • ${this.world.isNmoMap ? 'NMRiH OBJECTIVE ESCAPE' : (this.mission.title || 'CO-OP')}`;
    const left = document.getElementById('sb-footer-left');
    if (left) left.textContent = `Squad Total Kills: ${this.mission.kills || 0} • Wardens Slain: ${this.mission.wardensKilled || 0}`;
  }

  // =========================================================================
  // v3.5.0 LEVELED BACKPACK SYSTEM (LV.1 -> LV.4) & FULL-BAG MANAGEMENT
  // =========================================================================
  _getBackpackInfo() {
    const lv = Math.max(1, Math.min(4, this.player.backpackLevel || 1));
    return BACKPACK_LEVELS[lv] || BACKPACK_LEVELS[1];
  }

  _getBackpackCapacity() {
    return this._getBackpackInfo().capacity;
  }

  _getBackpackUsedSlots() {
    let used = 0;
    if (this.weapons && this.weapons.unlocked) {
      for (const id of WEAPON_ORDER) {
        if (this.weapons.unlocked[id]) used += getWeaponBagSlots(id);
      }
    }
    used += Math.max(0, this.player.bandages || 0);
    used += Math.max(0, this.player.pills || 0);
    used += Math.max(0, this.player.ammoPacks || 0);
    return used;
  }

  _canFitInBackpack(extraSlots = 1) {
    return (this._getBackpackUsedSlots() + extraSlots) <= this._getBackpackCapacity();
  }

  _updateBagHud() {
    const used = this._getBackpackUsedSlots();
    const cap = this._getBackpackCapacity();
    const full = used >= cap;
    const capEl = document.getElementById('hud-bag-cap');
    const btnEl = document.getElementById('btn-hud-bag');
    if (capEl) capEl.textContent = full ? `FULL ${used}/${cap}` : `L${this.player.backpackLevel || 1} ${used}/${cap}`;
    if (btnEl) btnEl.classList.toggle('bag-full', full);
  }

  _toggleBag(forceState = null) {
    const next = forceState !== null ? Boolean(forceState) : !this.bagOpen;
    this.bagOpen = next;
    if (next && this.scoreboardOpen) this._toggleScoreboard(false);
    const overlay = document.getElementById('backpack-overlay');
    if (overlay) overlay.classList.toggle('hidden', !next);
    if (next) this._renderBagModal();
  }

  _dropWeaponFromBag(weaponId) {
    if (!weaponId || weaponId === 'knife' || !this.weapons.unlocked[weaponId]) return;
    const w = WEAPONS[weaponId];
    if (!this.weapons.dropWeapon(weaponId)) return;
    if (this.world && typeof this.world.spawnDroppedPickup === 'function') {
      const dropX = this.player.pos.x - Math.sin(this.player.yaw) * 1.15;
      const dropZ = this.player.pos.z - Math.cos(this.player.yaw) * 1.15;
      this.world.spawnDroppedPickup('weapon', dropX, this.player.pos.y, dropZ, {
        weaponId,
        label: w ? w.name.toUpperCase() : weaponId.toUpperCase()
      });
    }
    this._refreshWeaponStrip();
    this._updateBagHud();
    if (this.bagOpen) this._renderBagModal();
    this._addFeed(`Dropped ${w ? w.name : weaponId} to free ${getWeaponBagSlots(weaponId)} bag slot(s).`, 'ok');
  }

  _dropSupplyFromBag(kind) {
    if (kind === 'bandage' && this.player.bandages > 0) {
      this.player.bandages--;
      if (this.world?.spawnDroppedPickup) {
        this.world.spawnDroppedPickup('bandage', this.player.pos.x - Math.sin(this.player.yaw) * 1.0, this.player.pos.y, this.player.pos.z - Math.cos(this.player.yaw) * 1.0, { label: 'FIELD BANDAGE' });
      }
      this._addFeed('Dropped 1 Bandage.', 'ok');
    } else if (kind === 'pills' && this.player.pills > 0) {
      this.player.pills--;
      if (this.world?.spawnDroppedPickup) {
        this.world.spawnDroppedPickup('pills', this.player.pos.x - Math.sin(this.player.yaw) * 1.0, this.player.pos.y, this.player.pos.z - Math.cos(this.player.yaw) * 1.0, { label: 'PHALANX PILLS' });
      }
      this._addFeed('Dropped 1 Phalanx Pills.', 'ok');
    } else if (kind === 'ammo' && this.player.ammoPacks > 0) {
      this.player.ammoPacks--;
      if (this.world?.spawnDroppedPickup) {
        this.world.spawnDroppedPickup('ammo', this.player.pos.x - Math.sin(this.player.yaw) * 1.0, this.player.pos.y, this.player.pos.z - Math.cos(this.player.yaw) * 1.0, { label: 'AMMO PACK' });
      }
      this._addFeed('Dropped 1 Ammo Pack.', 'ok');
    }
    this._updateBagHud();
    if (this.bagOpen) this._renderBagModal();
  }

  _renderBagModal() {
    const info = this._getBackpackInfo();
    const used = this._getBackpackUsedSlots();
    const cap = info.capacity;
    const pct = Math.min(100, Math.round((used / Math.max(1, cap)) * 100));
    const isFull = used >= cap;

    const nameEl = document.getElementById('bag-tier-name');
    const capEl = document.getElementById('bag-capacity-text');
    const fillEl = document.getElementById('bag-meter-fill');
    if (nameEl) { nameEl.textContent = info.name; nameEl.style.color = info.color; }
    if (capEl) capEl.textContent = isFull ? `${used} / ${cap} SLOTS — BAG FULL!` : `${used} / ${cap} SLOTS`;
    if (fillEl) {
      fillEl.style.width = pct + '%';
      fillEl.classList.toggle('full', isFull);
    }

    const wList = document.getElementById('bag-weapons-list');
    if (wList) {
      wList.innerHTML = '';
      for (const id of WEAPON_ORDER) {
        if (!this.weapons.unlocked[id]) continue;
        const w = WEAPONS[id];
        const slots = getWeaponBagSlots(id);
        const isEq = this.weapons.currentId === id;
        const ammoStr = w.type === 'gun' ? ` • ${this.weapons.ammo[id].mag}/${this.weapons.ammo[id].reserve}` : ' • MELEE';
        const row = document.createElement('div');
        row.className = 'bag-item-row' + (isEq ? ' equipped' : '');
        row.innerHTML = `
          <div class="bag-item-info">
            <div class="bag-item-name">${this._escHtml(w.name)}</div>
            <div class="bag-item-meta">${slots} SLOT${slots > 1 ? 'S' : ''}${ammoStr}</div>
          </div>
          <div class="bag-item-actions">
            ${!isEq ? '<button type="button" class="btn btn-xs btn-primary js-bag-eq">EQUIP</button>' : '<span class="sb-role-tag host">ACTIVE</span>'}
            ${id !== 'knife' ? '<button type="button" class="btn btn-xs btn-danger js-bag-drop">DROP</button>' : ''}
          </div>
        `;
        row.querySelector('.js-bag-eq')?.addEventListener('click', () => {
          this.weapons.equip(id);
          this._refreshWeaponStrip();
          this._renderBagModal();
        });
        row.querySelector('.js-bag-drop')?.addEventListener('click', () => this._dropWeaponFromBag(id));
        wList.appendChild(row);
      }
    }

    const sList = document.getElementById('bag-supplies-list');
    if (sList) {
      sList.innerHTML = '';
      const addSupRow = (title, meta, canUse, useLabel, onUse, canDrop, onDrop) => {
        const row = document.createElement('div');
        row.className = 'bag-item-row';
        row.innerHTML = `
          <div class="bag-item-info">
            <div class="bag-item-name">${title}</div>
            <div class="bag-item-meta">${meta}</div>
          </div>
          <div class="bag-item-actions">
            ${canUse ? `<button type="button" class="btn btn-xs btn-primary js-sup-use">${useLabel}</button>` : ''}
            ${canDrop ? '<button type="button" class="btn btn-xs btn-outline js-sup-drop">DROP</button>' : ''}
          </div>
        `;
        row.querySelector('.js-sup-use')?.addEventListener('click', () => { onUse(); this._updateBagHud(); this._renderBagModal(); });
        row.querySelector('.js-sup-drop')?.addEventListener('click', () => onDrop());
        sList.appendChild(row);
      };
      addSupRow(
        `🩹 Bandages (x${this.player.bandages})`,
        `${this.player.bandages} SLOT${this.player.bandages === 1 ? '' : 'S'} • Stops bleeding & +35 HP`,
        this.player.bandages > 0, 'USE', () => this._tryUseHeal(),
        this.player.bandages > 0, () => this._dropSupplyFromBag('bandage')
      );
      addSupRow(
        `💊 Phalanx Pills (x${this.player.pills})`,
        `${this.player.pills} SLOT${this.player.pills === 1 ? '' : 'S'} • Cures infection & +15 HP`,
        this.player.pills > 0, 'USE', () => this._tryUseHeal(),
        this.player.pills > 0, () => this._dropSupplyFromBag('pills')
      );
      addSupRow(
        `📦 Reserve Ammo Packs (x${this.player.ammoPacks || 0})`,
        `${this.player.ammoPacks || 0} SLOT${(this.player.ammoPacks || 0) === 1 ? '' : 'S'} • Use to refill all guns`,
        (this.player.ammoPacks || 0) > 0, 'REFILL', () => {
          this.player.ammoPacks--;
          this.weapons.refillAllAmmo();
          this.audio.playPickup();
          this._addFeed('Used Reserve Ammo Pack — refilled all carried weapons!', 'ok');
        },
        (this.player.ammoPacks || 0) > 0, () => this._dropSupplyFromBag('ammo')
      );
    }
    this._updateBagHud();
  }

  _renderPublicRooms(rooms) {
    const list = document.getElementById('public-rooms-list');
    const countEl = document.getElementById('pub-room-count');
    if (!list || !countEl) return;
    countEl.classList.toggle('offline', this._browserState === 'offline' && rooms.length === 0);
    if (rooms.length > 0) {
      countEl.textContent = `${rooms.length} ONLINE`;
    } else if (this._browserState === 'offline') {
      countEl.textContent = 'OFFLINE (TAP ↻)';
    } else if (this._browserState === 'scanning') {
      countEl.textContent = 'SCANNING...';
    } else {
      countEl.textContent = '0 ONLINE';
    }

    const sig = `${this._browserState}|` + rooms.map((r) => {
      const isMine = this.net.isOnline && this.net.roomCode === r.room;
      const isHosting = isMine && this.net.isHost;
      return `${r.room}:${r.hostName}:${r.players}/${r.maxPlayers}:${r.inGame ? 1 : 0}:${r.mapName}:${r.diffTag}:${r.missionTitle}:${isMine ? 1 : 0}:${isHosting ? 1 : 0}:${this.net.peers.size}`;
    }).join(';');
    if (sig === this._lastRoomsRenderSig) return;
    this._lastRoomsRenderSig = sig;

    if (!rooms.length) {
      list.innerHTML = '<div class="pub-empty">No open public servers yet — tap + Create Server or Quick Match to host!</div>';
      return;
    }
    list.innerHTML = '';
    for (const r of rooms) {
      const row = document.createElement('div');
      const isMine = this.net.isOnline && this.net.roomCode === r.room;
      const isHosting = isMine && this.net.isHost;
      const isFull = r.players >= r.maxPlayers;
      row.className = 'pub-row' + (isMine ? ' is-mine' : '');

      const statusTag = r.inGame
        ? '<span class="pub-tag live">IN GAME</span>'
        : '<span class="pub-tag">LOBBY</span>';
      const mineTag = isHosting ? '<span class="pub-tag mine">YOUR SERVER</span>' : '';
      const mapLabel = r.mapName || 'OAKHAVEN TOWN';
      const diffLabel = r.diffTag || 'NORMAL';
      const btnText = isHosting ? 'HOSTING' : isMine ? (this.net.peers.size > 0 ? 'IN ROOM' : 'JOINING...') : isFull ? 'FULL' : 'JOIN';

      row.innerHTML = `
        <div class="pub-info">
          <span class="pub-code">🌍 ${r.room} • ${r.hostName} (${r.players}/${r.maxPlayers}) ${statusTag} ${mineTag}</span>
          <span class="pub-meta">${mapLabel} • ${diffLabel} • ${r.missionTitle}</span>
        </div>
        <button class="btn btn-xs ${isMine ? 'btn-ghost' : 'btn-primary'}" ${isMine || isFull ? 'disabled' : ''}>
          ${btnText}
        </button>
      `;
      if (!isMine && !isFull) {
        row.querySelector('button').addEventListener('click', () => {
          this.audio.init();
          if (r.mapId) this._setMap(r.mapId, false, true);
          if (r.difficulty) this._setDifficulty(r.difficulty, false, true);
          if (r.missionId) this.selectedMissionId = r.missionId;
          document.getElementById('input-room-code').value = r.room;
          this.net.connectOnline(r.room, this.settings.playerName, '', true, {
            asCreator: false,
            hostId: r.hostId || null,
            brokerUrl: r.brokerUrl || ''
          });
          this._setLobbyView('room');
          this._refreshMenuUI();
        });
      }
      list.appendChild(row);
    }
  }

  _handleNetMessage(msg) {
    if (msg.t === 'voice') {
      const peer = this.net?.peers?.get(msg.id);
      const speakerName = msg.n || peer?.name || msg.id;
      this.voice?.receiveFrame(msg.id, speakerName, msg.d, msg.sr || 8000);
      return;
    }
    if (msg.t === 'voice_end') {
      this.voice?.receiveTalkEnd(msg.id);
      return;
    }
    if (msg.t === 'hello' && this.net.isHost) {
      if (this.state === 'playing' || this.state === 'paused') {
        this.net.send({
          t: 'start_match',
          mapId: this.selectedMapId,
          difficulty: this.selectedDifficultyId,
          missionId: this.mission.id,
          seed: this.matchSeed,
          m: this.mission
        });
        this._broadcastMissionState();
      } else {
        this._broadcastLobbySync();
      }
      return;
    }
    if (msg.t === 'lobby_sync' && !this.net.isHost) {
      if (msg.mapId && msg.mapId !== this.selectedMapId) this._setMap(msg.mapId, false, true);
      if (msg.difficulty && msg.difficulty !== this.selectedDifficultyId) this._setDifficulty(msg.difficulty, false, true);
      if (msg.missionId && msg.missionId !== this.selectedMissionId) {
        this.selectedMissionId = msg.missionId;
      }
      if (typeof msg.aiFill === 'boolean') {
        const cRoom = document.getElementById('chk-ai-fill');
        const cSolo = document.getElementById('chk-ai-fill-solo');
        if (cRoom) cRoom.checked = msg.aiFill;
        if (cSolo) cSolo.checked = msg.aiFill;
      }
      this._refreshMenuUI();
      if (msg.inGame && this.state === 'menu') {
        this._startMission(true, msg.seed);
      }
      return;
    }
    if (msg.t === 'start_match' && !this.net.isHost) {
      if (msg.mapId && msg.mapId !== this.selectedMapId) this._setMap(msg.mapId, false, true);
      if (msg.difficulty && msg.difficulty !== this.selectedDifficultyId) this._setDifficulty(msg.difficulty, false, true);
      if (msg.missionId) this.selectedMissionId = msg.missionId;
      if (this.state !== 'playing') {
        this._startMission(true, msg.seed);
      } else if (msg.seed != null && msg.seed !== this.matchSeed) {
        this.matchSeed = msg.seed >>> 0;
        this.world.configureForMission(this.selectedMissionId, this.matchSeed);
      }
      if (msg.m) {
        Object.assign(this.mission, msg.m);
        if (this.mission.powerRestored) this.world.setPowerRestored(true);
        this._updateMissionHud();
      }
      return;
    }

    if (msg.t === 'state' || msg.t === 's') {
      const st = msg.t === 's' ? {
        id: msg.id,
        name: msg.n || (this.net.peers.get(msg.id)?.name) || 'SURVIVOR',
        x: msg.x, y: msg.y || 0, z: msg.z,
        yaw: msg.w, pitch: msg.p,
        fl: Boolean(msg.f), wpn: msg.g,
        hp: msg.h, alive: msg.a !== 0, cr: Boolean(msg.c)
      } : msg;
      let av = this.remotePlayers.get(st.id);
      if (!av) {
        av = new RemotePlayerAvatar(this.scene, this.textures, st.id, st.name || 'SURVIVOR', false);
        this.remotePlayers.set(st.id, av);
        this._updateLobbyRoster();
      }
      av.applyNetState(st);
    } else if (msg.t === 'shot') {
      const av = this.remotePlayers.get(msg.id);
      if (av) av.triggerRemoteShot();
      const s = new THREE.Vector3(msg.x, msg.y, msg.z);
      const e = new THREE.Vector3(msg.tx, msg.ty, msg.tz);
      this.weapons.spawnTracer(s, e);
      this.audio.playGunshot(msg.sound || 'pistol', s.distanceTo(this.player.pos));
    } else if (msg.t === 'pickup') {
      const p = this.world.markPickupCollected(msg.pickupId);
      if (p && this.net.isHost) this._onMissionPickupHost(p);
    } else if (msg.t === 'enemies' && !this.net.isHost) {
      if (this.state === 'menu' && msg.list && msg.list.length > 0) {
        this._startMission(true);
      }
      const seen = new Set();
      for (const ed of msg.list || []) {
        seen.add(ed.id);
        let en = this.enemies.get(ed.id);
        const gy = (this.world && typeof this.world.getGroundY === 'function') ? this.world.getGroundY(ed.x, ed.z) : 0;
        const inHouse = (this.world && typeof this.world.getHouseAt === 'function') ? Boolean(this.world.getHouseAt(ed.x, ed.z)) : false;
        const floorY = inHouse ? Math.max(gy, 0.17) : gy;
        if (!en && ed.a) {
          en = new HorrorEnemy(this.scene, this.textures, ed.id, ed.ty, ed.x, ed.z, this._diff);
          en.pos.y = floorY;
          en.targetPos.y = floorY;
          en.group.position.copy(en.pos);
          this.enemies.set(ed.id, en);
        }
        if (en && en.alive) {
          en.targetPos.set(ed.x, floorY, ed.z);
          en.yaw = ed.y;
          en.hp = ed.h;
          if (ed.ak && en.attackAnim <= 0) en.triggerAttack(ed.as || 0);
        }
      }
      for (const [eid, en] of this.enemies.entries()) {
        if (!seen.has(eid) && en.alive) {
          // Turn into ragdoll corpse instead of vanishing!
          this._transitionToCorpse(en, null, 2.5, false);
        }
      }
    } else if (msg.t === 'enemy_die' && !this.net.isHost) {
      const en = this.enemies.get(msg.enemyId);
      if (en && en.alive) {
        const dir = new THREE.Vector3(msg.dx || 0, 0, msg.dz || 1);
        this._transitionToCorpse(en, dir, msg.force || 3.4, Boolean(msg.head));
      }
    } else if (msg.t === 'enemy_shove' && this.net.isHost) {
      const en = this.enemies.get(msg.enemyId);
      if (en && en.alive) {
        en.applyShove(new THREE.Vector3(msg.dx || 0, 0, msg.dz || 1), 5.6);
      }
    } else if (msg.t === 'enemy_hit' && this.net.isHost) {
      const en = this.enemies.get(msg.enemyId);
      if (en && en.alive) {
        const dir = new THREE.Vector3(msg.dx || 0, 0, msg.dz || 1);
        const isHead = Boolean(msg.head);
        if (en.takeDamage(msg.dmg || 25, dir, msg.force || 3.4, isHead)) {
          const isWarden = en.type === 'warden';
          const pts = isWarden ? 400 : (isHead ? 150 : 100);
          const shooter = this.remotePlayers.get(msg.id);
          if (shooter) {
            if (!shooter.stats) shooter.stats = { kills: 0, headshots: 0, wardens: 0, deaths: 0, score: 0, ping: 0 };
            shooter.stats.kills++;
            if (isHead) shooter.stats.headshots++;
            if (isWarden) shooter.stats.wardens++;
            shooter.stats.score += pts;
            if (this.scoreboardOpen) this._renderScoreboard();
          }
          this.net.send({ t: 'kill_credit', targetId: msg.id, head: isHead, warden: isWarden, pts });
          this._onEnemyKilled(en, dir, msg.force || 3.4, isHead);
        }
      }
    } else if (msg.t === 'kill_credit') {
      if (msg.targetId === this.net.playerId) {
        this.player.kills++;
        if (msg.head) this.player.headshots++;
        if (msg.warden) this.player.wardensKilled++;
        this.player.score += (msg.pts || 100);
        this._broadcastLocalScore();
        if (this.scoreboardOpen) this._renderScoreboard();
      }
    } else if (msg.t === 'score') {
      const av = this.remotePlayers.get(msg.id);
      if (av) {
        av.stats = {
          kills: msg.kills || 0,
          headshots: msg.headshots || 0,
          wardens: msg.wardens || 0,
          deaths: msg.deaths || 0,
          score: msg.score || 0,
          ping: msg.ping || 0
        };
        if (this.scoreboardOpen) this._renderScoreboard();
      }
    } else if (msg.t === 'zombie_hit_player') {
      if (msg.targetId === this.net.playerId && this.player.alive) {
        const now = performance.now();
        if (now - (this._lastZombieHitMs || 0) > 750) {
          this._lastZombieHitMs = now;
          this._damageLocalPlayer(msg.dmg || 10, Boolean(msg.bite));
        }
      } else {
        const av = this.remotePlayers.get(msg.targetId);
        if (av && av.alive) {
          this.weapons.spawnImpact(av.pos.clone().add(new THREE.Vector3(0, 1.25, 0)), true, null, false);
        }
      }
    } else if (msg.t === 'mission') {
      const prevPower = this.mission.powerRestored;
      if (msg.m && msg.m.mapId && msg.m.mapId !== this.selectedMapId) {
        this._setMap(msg.m.mapId, false);
      }
      if (msg.m && msg.m.difficulty && msg.m.difficulty !== this.selectedDifficultyId) {
        this._setDifficulty(msg.m.difficulty, false);
      }
      if (msg.m && msg.m.id) this.selectedMissionId = msg.m.id;
      // If we joined a host who is already mid-match, auto-deploy straight into the game!
      if (!this.net.isHost && this.state === 'menu' && msg.m && msg.m.stage !== 99) {
        this._startMission(true);
      }
      Object.assign(this.mission, msg.m);
      if (this.mission.nmo && this.mission.nmo.gates && this.world.isNmoMap) {
        const gIds = ['nmo_gate_1', 'nmo_gate_2', 'nmo_gate_3', 'nmo_gate_4'];
        for (let gi = 0; gi < gIds.length; gi++) {
          if (this.mission.nmo.gates[gi]) this.world.openNmoGate(gIds[gi]);
        }
      }
      if (this.mission.powerRestored && !prevPower) {
        this.world.setPowerRestored(true);
        this.audio.playGeneratorStart();
      }
      if (this.mission.stage === 99 && this.state === 'playing') this._endMatch(true);
      this._updateMissionHud();
    } else if (msg.t === 'nmo_gate') {
      if (this.world.openNmoGate(msg.gateId)) {
        this._playNmoGateSfx(msg.sfx || 'door');
      }
      this._updateMissionHud();
    } else if (msg.t === 'interact' && this.net.isHost) {
      this._handleWorldInteract(msg.targetId);
    } else if (msg.t === 'chat') {
      this.audio.playRadioStatic();
      this._onInGameChatMsg(msg.name || msg.id || 'SQUAD', msg.text, false, msg.ts || Date.now());
    }
  }

  // =========================================================================
  // UI BINDINGS & SETTINGS
  // =========================================================================
  _bindUI() {
    const finish = () => this._finishIntro();
    document.getElementById('btn-intro-continue').addEventListener('click', (e) => { e.stopPropagation(); finish(); });
    document.getElementById('screen-intro').addEventListener('click', finish);

    document.getElementById('btn-open-settings').addEventListener('click', () => {
      this.returnAfterSettings = 'menu';
      this._openSettings();
    });

    document.getElementById('menu-callsign-badge')?.addEventListener('click', () => {
      this.returnAfterSettings = 'menu';
      this._openSettings('tab-profile');
    });

    document.getElementById('btn-open-chat')?.addEventListener('click', () => {
      this._openChatModal();
    });
    document.getElementById('btn-close-chat')?.addEventListener('click', () => {
      this._closeChatModal();
    });
    document.getElementById('btn-chat-refresh-users')?.addEventListener('click', () => {
      if (this.net) {
        this.net.refreshPublicRooms();
        this.net.requestOnlineUsers();
      }
      this._renderChatModal();
    });
    document.getElementById('btn-exit-game')?.addEventListener('click', () => {
      this._openExitConfirm();
    });
    document.getElementById('btn-exit-cancel')?.addEventListener('click', () => {
      this._closeExitConfirm();
    });
    document.getElementById('btn-exit-confirm')?.addEventListener('click', () => {
      this._confirmExitGame();
    });
    document.getElementById('btn-chat-global')?.addEventListener('click', () => {
      this._openChatModal('global');
    });
    document.getElementById('btn-chat-dm-start')?.addEventListener('click', () => {
      this._startDmByInput(document.getElementById('input-chat-dm-target')?.value || '');
    });
    document.getElementById('input-chat-dm-target')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this._startDmByInput(e.target.value);
      }
    });
    document.getElementById('btn-chat-send')?.addEventListener('click', () => {
      this._sendActiveChatMessage();
    });
    document.getElementById('input-chat-msg')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this._sendActiveChatMessage();
      }
    });
    document.getElementById('btn-close-scoreboard')?.addEventListener('click', () => {
      this._toggleScoreboard(false);
    });
    document.getElementById('btn-close-bag')?.addEventListener('click', () => {
      this._toggleBag(false);
    });

    document.getElementById('btn-open-friends')?.addEventListener('click', () => {
      this._openFriends('menu');
    });
    document.getElementById('btn-close-friends')?.addEventListener('click', () => {
      this._closeFriends();
    });
    document.getElementById('btn-add-friend')?.addEventListener('click', () => {
      this._addFriendByInput(document.getElementById('input-add-friend')?.value || '');
    });
    document.getElementById('input-add-friend')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this._addFriendByInput(e.target.value);
      }
    });
    document.getElementById('btn-refresh-friends')?.addEventListener('click', () => {
      this.net.refreshPublicRooms();
      this._renderFriendsModal();
    });
    document.getElementById('btn-copy-friends-id')?.addEventListener('click', () => {
      this._copyFriendId('friend-action-msg');
    });
    document.getElementById('btn-copy-profile-id')?.addEventListener('click', () => {
      this._copyFriendId('profile-save-msg');
    });
    document.getElementById('btn-apply-name')?.addEventListener('click', () => {
      this._setPlayerName(document.getElementById('set-player-name')?.value || '', true);
    });
    document.getElementById('set-player-name')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this._setPlayerName(e.target.value, true);
      }
    });
    document.getElementById('btn-toast-accept')?.addEventListener('click', () => {
      const item = this._activeToastItem;
      if (!item) return;
      if (item.type === 'room_invite') this._acceptRoomInvite(item);
      else if (item.type === 'friend_req') this._acceptFriendRequest(item.fromId);
      else if (item.type === 'dm') {
        this._hideInviteToast();
        this._openPrivateDm(item.fromId, item.fromName);
      }
    });
    document.getElementById('btn-toast-decline')?.addEventListener('click', () => {
      const item = this._activeToastItem;
      if (!item) { this._hideInviteToast(); return; }
      if (item.type === 'room_invite') this._declineRoomInvite(item.fromId, item.room);
      else if (item.type === 'friend_req') this._declineFriendRequest(item.fromId);
      else this._hideInviteToast();
    });

    document.getElementById('btn-open-multiplayer')?.addEventListener('click', () => {
      this.audio.init();
      this._setLobbyView('multiplayer');
    });

    document.getElementById('btn-mp-back')?.addEventListener('click', () => {
      this._setLobbyView('solo');
    });

    document.getElementById('btn-quick-match').addEventListener('click', () => {
      this.audio.init();
      const meta = this._getCurrentRoomMeta(false);
      const res = this.net.quickMatchGlobal(this.settings.playerName, meta);
      document.getElementById('input-room-code').value = res.roomCode;
      if (res.joinedExisting) {
        if (res.mapId) this._setMap(res.mapId, false, true);
        if (res.difficulty) this._setDifficulty(res.difficulty, false, true);
        if (res.missionId) this.selectedMissionId = res.missionId;
      }
      this._setLobbyView('room');
      this._refreshMenuUI();
    });

    document.getElementById('btn-create-room').addEventListener('click', () => {
      this.audio.init();
      const custom = document.getElementById('input-custom-server').value;
      const isPub = document.getElementById('chk-public-room').checked;
      this._syncRoomMeta(false);
      const typed = document.getElementById('input-room-code').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      const useTyped = typed && !(this.net.isOnline && typed === this.net.roomCode);
      const code = useTyped ? typed : this.net.generateRoomCode();
      document.getElementById('input-room-code').value = code;
      this.net.connectOnline(code, this.settings.playerName, custom, isPub, { asCreator: true });
      this._setLobbyView('room');
      this._refreshMenuUI();
    });

    document.getElementById('btn-join-room').addEventListener('click', () => {
      this.audio.init();
      const code = document.getElementById('input-room-code').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      if (!code) { this._addFeed('Enter a Room Code or tap QUICK MATCH.', 'warn'); return; }
      const listed = this.net.publicRooms.get(code);
      if (listed) {
        if (listed.mapId) this._setMap(listed.mapId, false, true);
        if (listed.difficulty) this._setDifficulty(listed.difficulty, false, true);
        if (listed.missionId) this.selectedMissionId = listed.missionId;
      }
      this.net.connectOnline(code, this.settings.playerName, document.getElementById('input-custom-server').value, true, {
        asCreator: false,
        hostId: listed ? listed.hostId : null,
        brokerUrl: listed ? listed.brokerUrl : ''
      });
      this._setLobbyView('room');
      this._refreshMenuUI();
    });

    document.getElementById('btn-disconnect-room').addEventListener('click', () => {
      this.net.disconnect();
      this._setLobbyView('multiplayer');
      this._updateLobbyStatus('Offline — Create a Server or Join below', false);
    });

    document.getElementById('btn-copy-room-code')?.addEventListener('click', () => {
      const code = this.net.roomCode || document.getElementById('input-room-code').value;
      if (!code) return;
      try { navigator.clipboard?.writeText(code); } catch {}
      const btn = document.getElementById('btn-copy-room-code');
      if (btn) {
        btn.textContent = 'COPIED!';
        setTimeout(() => { btn.textContent = 'COPY CODE'; }, 1400);
      }
      this._addFeed(`Room Code ${code} copied!`, 'ok');
    });

    document.getElementById('btn-room-invite')?.addEventListener('click', () => {
      this._openFriends('menu');
    });

    document.getElementById('btn-refresh-rooms')?.addEventListener('click', () => {
      this.net.refreshPublicRooms();
    });

    document.getElementById('btn-toggle-lan').addEventListener('click', () => {
      document.getElementById('lan-box').classList.toggle('hidden');
    });

    const syncAiChecks = (checked, fromRoom) => {
      const cRoom = document.getElementById('chk-ai-fill');
      const cSolo = document.getElementById('chk-ai-fill-solo');
      if (fromRoom && this._isGuestInOnlineRoom()) {
        if (cRoom) cRoom.checked = !checked;
        return;
      }
      if (cRoom) cRoom.checked = checked;
      if (cSolo) cSolo.checked = checked;
      this._updateLobbyRoster();
      if (fromRoom && this.net.isOnline && this.net.isHost) {
        this._broadcastLobbySync();
      }
    };
    document.getElementById('chk-ai-fill').addEventListener('change', (e) => syncAiChecks(e.target.checked, true));
    document.getElementById('chk-ai-fill-solo')?.addEventListener('change', (e) => syncAiChecks(e.target.checked, false));

    // Solo / Offline Deploy
    document.getElementById('btn-deploy').addEventListener('click', () => {
      this.audio.init();
      this.audio.startAmbience();
      if (this.net.isOnline) this.net.disconnect();
      this._startMission(false);
    });

    // Online Room Deploy (HOST ONLY!)
    document.getElementById('btn-room-deploy')?.addEventListener('click', () => {
      if (this._isGuestInOnlineRoom()) return;
      this.audio.init();
      this.audio.startAmbience();
      this._startMission(false);
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(btn.dataset.tab).classList.add('active');
      });
    });

    document.querySelectorAll('#preset-btns button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.settings = applyPresetToSettings(this.settings, btn.dataset.preset);
        this._populateSettingsInputs();
        this._applyAllSettings();
      });
    });

    document.getElementById('btn-close-settings').addEventListener('click', () => this._closeSettings());

    const bindRange = (id, labelId, suffix, scale = 1) => {
      const el = document.getElementById(id);
      el.addEventListener('input', () => {
        document.getElementById(labelId).textContent = `${Math.round(el.value * scale * 100) / 100}${suffix}`;
      });
    };
    bindRange('set-res', 'val-res', '%');
    bindRange('set-draw', 'val-draw', 'm');
    bindRange('set-sens', 'val-sens', '');
    bindRange('set-ads-sens', 'val-ads-sens', '');
    bindRange('set-gyro-sens-x', 'val-gyro-sens-x', '');
    bindRange('set-gyro-sens-y', 'val-gyro-sens-y', '');
    bindRange('set-gyro-ads', 'val-gyro-ads', '');
    bindRange('set-gyro-smooth', 'val-gyro-smooth', '%');
    bindRange('set-fov', 'val-fov', '°');
    bindRange('set-ch-size', 'val-ch-size', 'px');
    bindRange('set-ch-thick', 'val-ch-thick', 'px');
    bindRange('set-ch-gap', 'val-ch-gap', 'px');
    bindRange('set-ch-opacity', 'val-ch-opacity', '%');
    bindRange('set-vol-master', 'val-vol-master', '%');
    bindRange('set-vol-sfx', 'val-vol-sfx', '%');
    bindRange('set-vol-amb', 'val-vol-amb', '%');
    bindRange('set-vol-voice', 'val-vol-voice', '%');

    // Live Crosshair Settings preview & color swatch bindings
    const refreshChPreview = () => {
      const cfg = this._readCrosshairInputs();
      this._renderCrosshairTo(document.getElementById('ch-preview'), cfg, 0);
      this._renderCrosshairTo(document.getElementById('crosshair'), cfg, 0);
    };
    ['set-ch-enabled', 'set-ch-style', 'set-ch-size', 'set-ch-thick', 'set-ch-gap', 'set-ch-opacity', 'set-ch-dot', 'set-ch-dynamic'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', refreshChPreview);
        el.addEventListener('change', refreshChPreview);
      }
    });
    document.querySelectorAll('#ch-color-swatches .ch-swatch').forEach((sw) => {
      sw.addEventListener('click', () => {
        document.querySelectorAll('#ch-color-swatches .ch-swatch').forEach((b) => b.classList.remove('active'));
        sw.classList.add('active');
        refreshChPreview();
      });
    });
    document.getElementById('btn-ch-reset')?.addEventListener('click', () => {
      Object.assign(this.settings, {
        crosshairEnabled: true, crosshairStyle: 'cross', crosshairColor: '#e8f1fa',
        crosshairSize: 8, crosshairThickness: 2, crosshairGap: 5,
        crosshairOpacity: 0.90, crosshairCenterDot: true, crosshairDynamic: true
      });
      this._populateCrosshairInputs();
      refreshChPreview();
    });

    // Request iOS/mobile browser motion permission when user enables Gyroscope in Settings
    document.getElementById('set-gyro-mode')?.addEventListener('change', (e) => {
      if (e.target.value !== 'off' && typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        DeviceMotionEvent.requestPermission().catch(() => {});
      }
    });

    document.getElementById('btn-gyro-recal')?.addEventListener('click', () => {
      this.webGyroYaw = 0;
      this.webGyroPitch = 0;
      this._gyroFiltYaw = 0;
      this._gyroFiltPitch = 0;
      if (window.AndroidBridge && typeof window.AndroidBridge.consumeGyro === 'function') {
        try { window.AndroidBridge.consumeGyro(); } catch {}
      }
      const st = document.getElementById('gyro-sensor-status');
      if (st) st.textContent = 'Gyroscope recalibrated & zeroed!';
    });

    this._initWebGyroFallback();

    this._bindMultiTouchTap(document.getElementById('btn-hud-bag'), () => this._toggleBag());
    this._bindMultiTouchTap(document.getElementById('btn-hud-scoreboard'), () => this._toggleScoreboard());
    this._bindMultiTouchTap(document.getElementById('btn-hud-chat'), () => this._toggleHudChat());
    this._bindMultiTouchTap(document.getElementById('btn-hud-pause'), () => this._pauseGame());
    this._bindMultiTouchTap(document.getElementById('btn-hud-comms'), () => {
      document.getElementById('comms-drawer').classList.toggle('hidden');
    });

    document.getElementById('btn-hud-chat-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._toggleHudChat(false);
    });
    const sendHudChatInput = () => {
      const inp = document.getElementById('input-hud-chat');
      if (!inp) return;
      const text = inp.value.trim();
      inp.value = '';
      if (text) this._sendInGameChat(text);
      this._toggleHudChat(false);
    };
    document.getElementById('btn-hud-chat-send')?.addEventListener('click', (e) => {
      e.stopPropagation();
      sendHudChatInput();
    });
    const hudChatInp = document.getElementById('input-hud-chat');
    if (hudChatInp) {
      hudChatInp.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          sendHudChatInput();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this._toggleHudChat(false);
        }
      });
    }

    const commsDrawer = document.getElementById('comms-drawer');
    QUICK_COMMS.forEach((line) => {
      const b = document.createElement('button');
      b.className = 'btn btn-ghost';
      b.textContent = line;
      this._bindMultiTouchTap(b, () => {
        commsDrawer.classList.add('hidden');
        this._sendInGameChat(line);
      });
      commsDrawer.appendChild(b);
    });

    document.getElementById('btn-resume').addEventListener('click', () => this._resumeGame());
    document.getElementById('btn-open-hud-editor')?.addEventListener('click', () => {
      this._openHudEditor('menu');
    });
    document.getElementById('btn-settings-hud-editor')?.addEventListener('click', () => {
      this._closeSettings(false);
      this._openHudEditor(this.returnAfterSettings || 'menu');
    });
    document.getElementById('btn-pause-hud-editor')?.addEventListener('click', () => {
      this._openHudEditor('paused');
    });
    document.getElementById('btn-pause-friends')?.addEventListener('click', () => {
      this._openFriends('paused');
    });
    document.getElementById('btn-pause-settings').addEventListener('click', () => {
      this.returnAfterSettings = 'paused';
      this._openSettings();
    });
    document.getElementById('btn-restart').addEventListener('click', () => {
      if (this._isGuestInOnlineRoom()) return;
      this._startMission(false);
    });
    document.getElementById('btn-exit-menu').addEventListener('click', () => {
      this.state = 'menu';
      this._showScreen('menu');
      this._setLobbyView(this.net.isOnline ? 'room' : 'solo');
      this._syncRoomMeta(false);
      this.net.refreshPublicRooms();
    });

    // Organized 3-tab Main Menu Match Setup switcher (MAP | MISSION | DIFFICULTY)
    this.menuMapFilter = 'all';
    document.querySelectorAll('.setup-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const target = tabBtn.dataset.setupTab;
        document.querySelectorAll('.setup-tab').forEach((b) => b.classList.toggle('active', b === tabBtn));
        document.getElementById('setup-pane-map')?.classList.toggle('active', target === 'map');
        document.getElementById('setup-pane-mission')?.classList.toggle('active', target === 'mission');
        document.getElementById('setup-pane-diff')?.classList.toggle('active', target === 'diff');
      });
    });
    document.querySelectorAll('.map-filter-btn').forEach((fBtn) => {
      fBtn.addEventListener('click', () => {
        this.menuMapFilter = fBtn.dataset.mapFilter || 'all';
        this._refreshMenuUI();
      });
    });

    this._initHudCustomizer();
  }

  _initHudCustomizer() {
    this._hudEditableList = [
      { id: 'btn-fire', label: 'FIRE' },
      { id: 'btn-ads', label: 'AIM' },
      { id: 'btn-jump', label: 'JUMP' },
      { id: 'btn-shove', label: 'SHOVE' },
      { id: 'btn-knife', label: 'KNIFE' },
      { id: 'btn-reload', label: 'RELOAD' },
      { id: 'btn-flashlight', label: 'FLASHLIGHT' },
      { id: 'btn-ptt', label: 'MIC / TALK' },
      { id: 'joystick-base', label: 'JOYSTICK' },
      { id: 'btn-sprint', label: 'SPRINT' },
      { id: 'btn-crouch', label: 'CROUCH' },
      { id: 'btn-heal', label: 'BANDAGE' },
      { id: 'weapon-strip', label: 'WEAPONS' },
      { id: 'btn-hud-bag', label: 'BACKPACK' },
      { id: 'btn-hud-scoreboard', label: 'SCOREBOARD' },
      { id: 'btn-hud-chat', label: 'CHAT' },
      { id: 'btn-hud-comms', label: 'RADIO COMMS' },
      { id: 'btn-hud-pause', label: 'PAUSE / GEAR' }
    ];
    this._hudOrigPlace = new Map();
    this._hudEdSelectedId = 'btn-fire';
    this._hudEdReturnTo = 'menu';
    this._hudDrag = null;

    for (const item of this._hudEditableList) {
      const el = document.getElementById(item.id);
      if (!el) continue;
      if (item.id === 'joystick-base') {
        const slot = document.getElementById('joy-slot');
        this._hudOrigPlace.set(item.id, { parent: slot || el.parentElement, next: slot ? null : el.nextSibling });
      } else {
        this._hudOrigPlace.set(item.id, { parent: el.parentElement, next: el.nextSibling });
      }
      el.classList.add('hud-custom-target');
      el.dataset.hudLabel = item.label;

      const startDrag = (clientX, clientY, e) => {
        if (!this.hudEditMode) return;
        e.preventDefault();
        e.stopPropagation();
        this._selectHudEditItem(item.id);
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        this._hudDrag = {
          id: item.id,
          offX: clientX - cx,
          offY: clientY - cy
        };
      };

      el.addEventListener('touchstart', (e) => {
        if (!this.hudEditMode) return;
        const t = e.changedTouches[0];
        if (t) startDrag(t.clientX, t.clientY, e);
      }, { passive: false, capture: true });

      el.addEventListener('mousedown', (e) => {
        if (!this.hudEditMode) return;
        startDrag(e.clientX, e.clientY, e);
      }, { capture: true });
    }

    const moveDrag = (clientX, clientY) => {
      if (!this.hudEditMode || !this._hudDrag) return;
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const xPct = Math.max(4, Math.min(96, ((clientX - this._hudDrag.offX) / vw) * 100));
      const yPct = Math.max(8, Math.min(94, ((clientY - this._hudDrag.offY) / vh) * 100));
      const layout = this._ensureHudLayoutMap();
      const cur = layout[this._hudDrag.id] || { scale: 1.0, opacity: 1.0, hidden: false };
      layout[this._hudDrag.id] = {
        x: Math.round(xPct * 10) / 10,
        y: Math.round(yPct * 10) / 10,
        scale: cur.scale ?? 1.0,
        opacity: cur.opacity ?? 1.0,
        hidden: Boolean(cur.hidden)
      };
      this._applySingleHudItem(this._hudDrag.id);
    };

    window.addEventListener('touchmove', (e) => {
      if (!this.hudEditMode || !this._hudDrag) return;
      const t = e.changedTouches[0];
      if (t) { e.preventDefault(); moveDrag(t.clientX, t.clientY); }
    }, { passive: false });
    window.addEventListener('touchend', () => { this._hudDrag = null; });
    window.addEventListener('touchcancel', () => { this._hudDrag = null; });
    window.addEventListener('mousemove', (e) => {
      if (!this.hudEditMode || !this._hudDrag) return;
      moveDrag(e.clientX, e.clientY);
    });
    window.addEventListener('mouseup', () => { this._hudDrag = null; });

    const sizeSlider = document.getElementById('hud-ed-size');
    const alphaSlider = document.getElementById('hud-ed-alpha');
    sizeSlider?.addEventListener('input', () => {
      if (!this._hudEdSelectedId) return;
      const sc = Math.max(0.6, Math.min(1.6, parseInt(sizeSlider.value, 10) / 100));
      document.getElementById('hud-ed-size-val').textContent = `${Math.round(sc * 100)}%`;
      const cfg = this._ensureItemLayout(this._hudEdSelectedId);
      cfg.scale = Math.round(sc * 100) / 100;
      this._applySingleHudItem(this._hudEdSelectedId);
    });
    alphaSlider?.addEventListener('input', () => {
      if (!this._hudEdSelectedId) return;
      const op = Math.max(0.35, Math.min(1.0, parseInt(alphaSlider.value, 10) / 100));
      document.getElementById('hud-ed-alpha-val').textContent = `${Math.round(op * 100)}%`;
      const cfg = this._ensureItemLayout(this._hudEdSelectedId);
      cfg.opacity = Math.round(op * 100) / 100;
      this._applySingleHudItem(this._hudEdSelectedId);
    });

    document.getElementById('btn-hud-ed-hide')?.addEventListener('click', () => {
      if (!this._hudEdSelectedId) return;
      const layout = this._ensureHudLayoutMap();
      const cur = layout[this._hudEdSelectedId] || {};
      cur.hidden = !Boolean(cur.hidden);
      layout[this._hudEdSelectedId] = cur;
      this._applySingleHudItem(this._hudEdSelectedId);
      this._selectHudEditItem(this._hudEdSelectedId);
    });
    document.getElementById('btn-hud-ed-show-all')?.addEventListener('click', () => {
      const layout = this._ensureHudLayoutMap();
      for (const k of Object.keys(layout)) {
        if (layout[k]) layout[k].hidden = false;
      }
      this._applyHudLayout();
      this._selectHudEditItem(this._hudEdSelectedId || 'btn-fire');
    });
    document.getElementById('btn-hud-ed-reset-one')?.addEventListener('click', () => {
      if (!this._hudEdSelectedId) return;
      const layout = this._ensureHudLayoutMap();
      delete layout[this._hudEdSelectedId];
      this._applySingleHudItem(this._hudEdSelectedId);
      this._selectHudEditItem(this._hudEdSelectedId);
    });
    document.getElementById('btn-hud-ed-reset-all')?.addEventListener('click', () => {
      this.settings.hudLayout = {};
      this._applyHudLayout();
      this._selectHudEditItem(this._hudEdSelectedId || 'btn-fire');
    });
    document.getElementById('btn-hud-ed-save')?.addEventListener('click', () => {
      this._closeHudEditor(true);
    });
  }

  _ensureHudLayoutMap() {
    if (!this.settings.hudLayout || typeof this.settings.hudLayout !== 'object') {
      this.settings.hudLayout = {};
    }
    return this.settings.hudLayout;
  }

  _ensureItemLayout(id) {
    const layout = this._ensureHudLayoutMap();
    const cur = layout[id] || {};
    if (typeof cur.x !== 'number' || typeof cur.y !== 'number') {
      const el = document.getElementById(id);
      const r = el ? el.getBoundingClientRect() : { left: 100, top: 100, width: 50, height: 50 };
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      layout[id] = {
        x: Math.round(((r.left + r.width / 2) / vw) * 1000) / 10,
        y: Math.round(((r.top + r.height / 2) / vh) * 1000) / 10,
        scale: cur.scale ?? 1.0,
        opacity: cur.opacity ?? 1.0,
        hidden: Boolean(cur.hidden)
      };
    }
    return layout[id];
  }

  _selectHudEditItem(id) {
    this._hudEdSelectedId = id;
    document.querySelectorAll('.hud-custom-target').forEach((el) => {
      el.classList.toggle('hud-ed-active', el.id === id);
    });
    const meta = this._hudEditableList.find((x) => x.id === id);
    const cfg = this._ensureHudLayoutMap()[id] || { scale: 1.0, opacity: 1.0, hidden: false };
    const isHidden = Boolean(cfg.hidden);
    const selEl = document.getElementById('hud-ed-selected');
    if (selEl) selEl.textContent = (meta ? meta.label : id) + (isHidden ? ' (HIDDEN)' : '');
    const hideBtn = document.getElementById('btn-hud-ed-hide');
    if (hideBtn) {
      hideBtn.textContent = isHidden ? '👁 SHOW' : '🚫 HIDE';
      hideBtn.classList.toggle('is-hidden-state', isHidden);
    }
    const sz = Math.round((cfg.scale ?? 1.0) * 100);
    const al = Math.round((cfg.opacity ?? 1.0) * 100);
    const sizeSl = document.getElementById('hud-ed-size');
    const alphaSl = document.getElementById('hud-ed-alpha');
    if (sizeSl) sizeSl.value = String(sz);
    if (alphaSl) alphaSl.value = String(al);
    const szVal = document.getElementById('hud-ed-size-val');
    const alVal = document.getElementById('hud-ed-alpha-val');
    if (szVal) szVal.textContent = `${sz}%`;
    if (alVal) alVal.textContent = `${al}%`;
  }

  _applySingleHudItem(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const hud = document.getElementById('hud');
    const cfg = this.settings.hudLayout && this.settings.hudLayout[id];
    const isHidden = Boolean(cfg && cfg.hidden);
    el.classList.toggle('hud-btn-hidden', isHidden);
    if (cfg && typeof cfg.x === 'number' && typeof cfg.y === 'number') {
      if (hud && el.parentElement !== hud) hud.appendChild(el);
      const sc = Math.max(0.6, Math.min(1.6, Number(cfg.scale) || 1.0));
      const op = Math.max(0.35, Math.min(1.0, Number(cfg.opacity) || 1.0));
      el.style.position = 'fixed';
      el.style.left = `${cfg.x}%`;
      el.style.top = `${cfg.y}%`;
      el.style.right = 'auto';
      el.style.bottom = 'auto';
      el.style.margin = '0';
      el.style.transformOrigin = 'center center';
      el.style.transform = `translate(-50%, -50%) scale(${sc})`;
      el.style.opacity = isHidden ? '' : String(op);
      el.style.zIndex = '22';
      el.style.pointerEvents = 'auto';
    } else {
      const orig = this._hudOrigPlace && this._hudOrigPlace.get(id);
      if (orig && orig.parent && el.parentElement !== orig.parent) {
        if (orig.next && orig.next.parentElement === orig.parent) orig.parent.insertBefore(el, orig.next);
        else orig.parent.appendChild(el);
      }
      el.style.position = '';
      el.style.left = '';
      el.style.top = '';
      el.style.right = '';
      el.style.bottom = '';
      el.style.margin = '';
      el.style.transformOrigin = '';
      el.style.transform = '';
      el.style.opacity = '';
      el.style.zIndex = '';
      el.style.pointerEvents = '';
    }
  }

  _applyHudLayout() {
    if (!this._hudEditableList) return;
    for (const item of this._hudEditableList) {
      this._applySingleHudItem(item.id);
    }
  }

  _openHudEditor(returnTo = 'menu') {
    this._hudEdReturnTo = returnTo;
    this.hudEditMode = true;
    this._resetFloatingJoystick();
    document.getElementById('screen-menu')?.classList.add('hidden');
    document.getElementById('screen-pause')?.classList.add('hidden');
    document.getElementById('screen-settings')?.classList.add('hidden');
    const hud = document.getElementById('hud');
    if (hud) {
      hud.classList.remove('hidden');
      hud.classList.add('hud-editing');
    }
    this._refreshWeaponStrip();
    this._applyHudLayout();
    this._syncJoystickModeUI();
    document.getElementById('hud-editor-bar')?.classList.remove('hidden');
    this._selectHudEditItem(this._hudEdSelectedId || 'btn-fire');
  }

  _closeHudEditor(save = true) {
    this.hudEditMode = false;
    this._hudDrag = null;
    if (save) saveSettings(this.settings);
    document.getElementById('hud-editor-bar')?.classList.add('hidden');
    const hud = document.getElementById('hud');
    if (hud) {
      hud.classList.remove('hud-editing');
      if (this.state !== 'playing') hud.classList.add('hidden');
    }
    this._syncJoystickModeUI();
    document.querySelectorAll('.hud-custom-target').forEach((el) => el.classList.remove('hud-ed-active'));
    if (this._hudEdReturnTo === 'paused') {
      document.getElementById('screen-pause')?.classList.remove('hidden');
    } else if (this.state === 'menu') {
      document.getElementById('screen-menu')?.classList.remove('hidden');
    }
    if (save) this._addFeed('Custom button layout saved!', 'ok');
  }

  _bindMultiTouchTap(el, handler) {
    if (!el) return;
    let lastTouchMs = 0;
    el.addEventListener('touchstart', (e) => {
      if (this.hudEditMode) return;
      e.preventDefault();
      e.stopPropagation();
      lastTouchMs = performance.now();
      handler(e);
    }, { passive: false });
    el.addEventListener('click', (e) => {
      if (this.hudEditMode) return;
      if (performance.now() - lastTouchMs < 420) return;
      handler(e);
    });
  }

  _getJoystickScale() {
    const cfg = this.settings.hudLayout && this.settings.hudLayout['joystick-base'];
    if (cfg && typeof cfg.scale === 'number') {
      return Math.max(0.6, Math.min(1.6, Number(cfg.scale) || 1.0));
    }
    return (window.innerHeight <= 440 || window.innerWidth <= 720) ? 0.84 : 1.0;
  }

  _positionFloatingJoyEl(cx, cy, scale) {
    const joyBase = document.getElementById('joystick-base');
    if (!joyBase) return;
    joyBase.style.left = `${Math.round(cx)}px`;
    joyBase.style.top = `${Math.round(cy)}px`;
    joyBase.style.right = 'auto';
    joyBase.style.bottom = 'auto';
    joyBase.style.transform = `translate(-50%, -50%) scale(${scale})`;
  }

  _syncJoystickModeUI() {
    const isFloating = (this.settings.joystickMode || 'floating') !== 'fixed';
    const moveZone = document.getElementById('touch-move-zone');
    const joyBase = document.getElementById('joystick-base');
    const hud = document.getElementById('hud');
    if (moveZone) moveZone.classList.toggle('fixed-disabled', !isFloating || Boolean(this.hudEditMode));
    if (!joyBase) return;

    if (isFloating && !this.hudEditMode) {
      // Mount directly on #hud (transform: none) so landscape @media scale(0.84) on .hud-left-controls
      // never shifts position:fixed off-screen on phones!
      if (hud && joyBase.parentElement !== hud) hud.appendChild(joyBase);
      joyBase.classList.add('floating-mode');
      if (!this.joy.active) {
        joyBase.classList.remove('floating-active');
        joyBase.classList.add('floating-idle');
        const sc = this._getJoystickScale();
        const cfg = this.settings.hudLayout && this.settings.hudLayout['joystick-base'];
        let homeX, homeY;
        if (cfg && typeof cfg.x === 'number' && typeof cfg.y === 'number') {
          homeX = (cfg.x / 100) * window.innerWidth;
          homeY = (cfg.y / 100) * window.innerHeight;
        } else {
          const slot = document.getElementById('joy-slot');
          const sr = slot ? slot.getBoundingClientRect() : null;
          if (sr && sr.width > 10 && sr.height > 10) {
            homeX = sr.left + sr.width * 0.5;
            homeY = sr.top + sr.height * 0.5;
          } else {
            homeX = Math.round(74 * sc);
            homeY = Math.max(96, window.innerHeight - Math.round(138 * sc));
          }
        }
        this._positionFloatingJoyEl(homeX, homeY, sc);
      }
    } else {
      joyBase.classList.remove('floating-mode', 'floating-idle', 'floating-active');
      if (typeof this._applySingleHudItem === 'function') {
        this._applySingleHudItem('joystick-base');
      }
    }
  }

  _resetFloatingJoystick() {
    const joyKnob = document.getElementById('joystick-knob');
    this.joy.active = false;
    this.joy.id = null;
    this.joy.dx = 0;
    this.joy.dy = 0;
    this.joy.floating = false;
    if (joyKnob) joyKnob.style.transform = 'translate(-50%, -50%)';
    this._syncJoystickModeUI();
  }

  _bindControls() {
    const joyBase = document.getElementById('joystick-base');
    const joyKnob = document.getElementById('joystick-knob');
    const moveZone = document.getElementById('touch-move-zone');

    const clampJoyBase = (cx, cy) => {
      const minX = 20;
      const maxX = Math.max(minX + 40, window.innerWidth * 0.47);
      const minY = 54;
      const maxY = Math.max(minY + 40, window.innerHeight - 28);
      return [
        Math.max(minX, Math.min(maxX, cx)),
        Math.max(minY, Math.min(maxY, cy))
      ];
    };

    const startJoy = (e, fromZone = false) => {
      if (this.state !== 'playing' || this.hudEditMode) return;
      const isFloating = (this.settings.joystickMode || 'floating') !== 'fixed';
      if (fromZone && !isFloating) return;
      e.preventDefault();
      e.stopPropagation();
      if (this.joy.active) return; // Never let a second finger hijack the movement stick!
      let t = null;
      for (const ct of e.changedTouches) {
        if (ct.identifier === this.fireTouchId || ct.identifier === this.lookTouch.id) continue;
        t = ct;
        break;
      }
      if (!t) return;
      const sc = this._getJoystickScale();
      const maxR = Math.round(44 * sc);
      this.joy.active = true;
      this.joy.id = t.identifier;
      this.joy.scale = sc;
      this.joy.maxR = maxR;

      if (isFloating) {
        this.joy.floating = true;
        const [bx, by] = clampJoyBase(t.clientX, t.clientY);
        this.joy.baseX = bx;
        this.joy.baseY = by;
        joyBase.classList.remove('floating-idle');
        joyBase.classList.add('floating-active');
        this._positionFloatingJoyEl(bx, by, sc);
      } else {
        this.joy.floating = false;
        const rect = joyBase.getBoundingClientRect();
        this.joy.baseX = rect.left + rect.width * 0.5;
        this.joy.baseY = rect.top + rect.height * 0.5;
      }
      updateJoy(t);
    };

    const updateJoy = (touch) => {
      const sc = this.joy.scale || this._getJoystickScale();
      const maxR = this.joy.maxR || Math.round(44 * sc);
      let bx = this.joy.baseX;
      let by = this.joy.baseY;
      if (!this.joy.floating) {
        const rect = joyBase.getBoundingClientRect();
        bx = rect.left + rect.width * 0.5;
        by = rect.top + rect.height * 0.5;
        this.joy.baseX = bx;
        this.joy.baseY = by;
      }
      let dx = touch.clientX - bx;
      let dy = touch.clientY - by;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        const nx = dx / dist;
        const ny = dy / dist;
        // 1:1 Follow Joystick: ring glides right behind your thumb so reversing direction is instant!
        if (this.joy.floating) {
          const [nbx, nby] = clampJoyBase(touch.clientX - nx * maxR, touch.clientY - ny * maxR);
          this.joy.baseX = nbx;
          this.joy.baseY = nby;
          this._positionFloatingJoyEl(nbx, nby, sc);
          dx = touch.clientX - nbx;
          dy = touch.clientY - nby;
          const d2 = Math.hypot(dx, dy);
          if (d2 > maxR) { dx = (dx / d2) * maxR; dy = (dy / d2) * maxR; }
        } else {
          dx = nx * maxR;
          dy = ny * maxR;
        }
      }
      this.joy.dx = dx / maxR;
      this.joy.dy = dy / maxR;
      const localDx = dx / sc;
      const localDy = dy / sc;
      joyKnob.style.transform = `translate(calc(-50% + ${localDx.toFixed(1)}px), calc(-50% + ${localDy.toFixed(1)}px))`;
    };

    const moveJoy = (e) => {
      if (this.hudEditMode || !this.joy.active) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this.joy.id) {
          e.preventDefault();
          e.stopPropagation();
          updateJoy(t);
          break;
        }
      }
    };

    const resetJoy = (e) => {
      if (!this.joy.active) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this.joy.id) {
          this._resetFloatingJoystick();
          break;
        }
      }
    };

    joyBase.addEventListener('touchstart', (e) => startJoy(e, false), { passive: false });
    joyBase.addEventListener('touchmove', moveJoy, { passive: false });
    joyBase.addEventListener('touchend', resetJoy);
    joyBase.addEventListener('touchcancel', resetJoy);

    if (moveZone) {
      moveZone.addEventListener('touchstart', (e) => startJoy(e, true), { passive: false });
      moveZone.addEventListener('touchmove', moveJoy, { passive: false });
      moveZone.addEventListener('touchend', resetJoy);
      moveZone.addEventListener('touchcancel', resetJoy);
    }
    // Global touchend/touchcancel/blur safety so floating joystick can never stick active
    window.addEventListener('touchend', resetJoy, { passive: true });
    window.addEventListener('touchcancel', resetJoy, { passive: true });
    window.addEventListener('blur', () => { if (this.joy.active) this._resetFloatingJoystick(); });
    this._syncJoystickModeUI();

    const lookZone = document.getElementById('touch-look-zone');
    lookZone.addEventListener('touchstart', (e) => {
      if (this.state !== 'playing' || this.hudEditMode || e.target !== lookZone) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this.joy.id || t.identifier === this.fireTouchId) continue;
        if (!this.lookTouch.active) {
          this.lookTouch.active = true; this.lookTouch.id = t.identifier;
          this.lookTouch.lastX = t.clientX; this.lookTouch.lastY = t.clientY;
          break;
        }
      }
    }, { passive: true });

    lookZone.addEventListener('touchmove', (e) => {
      if (this.state !== 'playing' || this.hudEditMode || !this.lookTouch.active) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this.lookTouch.id) {
          const dx = t.clientX - this.lookTouch.lastX;
          const dy = t.clientY - this.lookTouch.lastY;
          this.lookTouch.lastX = t.clientX; this.lookTouch.lastY = t.clientY;
          this._applyLookDelta(dx, dy);
        }
      }
    }, { passive: true });

    const endLook = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.lookTouch.id) { this.lookTouch.active = false; this.lookTouch.id = null; }
      }
    };
    lookZone.addEventListener('touchend', endLook);
    lookZone.addEventListener('touchcancel', endLook);

    const btnFire = document.getElementById('btn-fire');
    btnFire.addEventListener('touchstart', (e) => {
      if (this.hudEditMode) return;
      e.preventDefault();
      e.stopPropagation();
      this.audio.init();
      if (this.fireTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      this.fireHeld = true; this.fireTouchId = t.identifier;
      this.fireLastX = t.clientX; this.fireLastY = t.clientY;
      this._tryFire();
    }, { passive: false });

    btnFire.addEventListener('touchmove', (e) => {
      if (this.hudEditMode) return;
      e.preventDefault();
      e.stopPropagation();
      for (const t of e.changedTouches) {
        if (t.identifier === this.fireTouchId) {
          const dx = t.clientX - this.fireLastX; const dy = t.clientY - this.fireLastY;
          this.fireLastX = t.clientX; this.fireLastY = t.clientY;
          this._applyLookDelta(dx * 0.85, dy * 0.85);
        }
      }
    }, { passive: false });

    const endFire = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.fireTouchId) { this.fireHeld = false; this.fireTouchId = null; }
      }
    };
    btnFire.addEventListener('touchend', endFire);
    btnFire.addEventListener('touchcancel', endFire);
    btnFire.addEventListener('mousedown', () => { this.fireHeld = true; this._tryFire(); });
    window.addEventListener('mouseup', () => { this.fireHeld = false; });

    // True multi-touch instant tap bindings for EVERY HUD button (works simultaneously while moving & aiming!)
    const btnFl = document.getElementById('btn-flashlight');
    this._bindMultiTouchTap(btnFl, () => {
      const on = this.weapons.toggleFlashlight(this.audio);
      btnFl.classList.toggle('active', on);
      btnFl.querySelector('span').textContent = on ? 'ON' : 'OFF';
    });

    const btnAds = document.getElementById('btn-ads');
    this._bindMultiTouchTap(btnAds, () => {
      if (this.weapons.currentId === 'knife' || this.weapons.currentId === 'fireaxe') return;
      this.weapons.ads = !this.weapons.ads;
      btnAds.classList.toggle('active', this.weapons.ads);
    });

    this._bindMultiTouchTap(document.getElementById('btn-reload'), () => this.weapons.startReload(this.audio));

    this._bindMultiTouchTap(document.getElementById('btn-knife'), () => {
      const meleeId = (this.weapons.currentId === 'fireaxe' || this.weapons.unlocked.fireaxe) ? 'fireaxe' : 'knife';
      if (this.weapons.currentId !== meleeId) { this.weapons.equip(meleeId, true); this._refreshWeaponStrip(); }
      this._tryFire();
    });

    const btnCrouch = document.getElementById('btn-crouch');
    const btnSprint = document.getElementById('btn-sprint');
    this._bindMultiTouchTap(btnCrouch, () => {
      this.player.crouching = !this.player.crouching;
      if (this.player.crouching) this.player.sprinting = false;
      btnCrouch.classList.toggle('active', this.player.crouching);
      btnSprint.classList.toggle('active', this.player.sprinting);
    });

    this._bindMultiTouchTap(btnSprint, () => {
      this.player.sprinting = !this.player.sprinting;
      if (this.player.sprinting) this.player.crouching = false;
      btnSprint.classList.toggle('active', this.player.sprinting);
      btnCrouch.classList.toggle('active', this.player.crouching);
    });

    this._bindMultiTouchTap(document.getElementById('btn-interact'), () => this._triggerInteract());
    this._bindMultiTouchTap(document.getElementById('btn-shove'), () => this._tryShove());
    this._bindMultiTouchTap(document.getElementById('btn-jump'), () => this._tryJump());
    this._bindMultiTouchTap(document.getElementById('btn-heal'), () => this._tryUseHeal());

    // Multi-touch Push-To-Talk button (hold while moving/aiming/shooting, release to stop!)
    const btnPtt = document.getElementById('btn-ptt');
    if (btnPtt) {
      btnPtt.addEventListener('touchstart', (e) => {
        if (this.hudEditMode) return;
        e.preventDefault();
        e.stopPropagation();
        if (this.pttTouchId === null && e.changedTouches.length > 0) {
          this.pttTouchId = e.changedTouches[0].identifier;
          this._startPtt();
        }
      }, { passive: false });
      const endPttTouch = (e) => {
        if (this.pttTouchId === null) return;
        for (const t of e.changedTouches) {
          if (t.identifier === this.pttTouchId) {
            this.pttTouchId = null;
            this._stopPtt();
          }
        }
      };
      btnPtt.addEventListener('touchend', endPttTouch);
      btnPtt.addEventListener('touchcancel', endPttTouch);
      btnPtt.addEventListener('mousedown', (e) => {
        if (this.hudEditMode) return;
        e.preventDefault();
        e.stopPropagation();
        this._startPtt();
      });
      window.addEventListener('mouseup', () => {
        if (this.voice && (this.voice.isTalking || this.voice.wantTalk) && this.pttTouchId === null && !this.pttKeyDown) {
          this._stopPtt();
        }
      });
    }
    window.addEventListener('blur', () => this._stopPtt());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this._stopPtt(); });

    // iOS Safari & WKWebView audio unlock on first touch gesture
    const unlockIosAudio = () => {
      this.audio.init();
      this._requestIosGyroPermission();
    };
    window.addEventListener('touchstart', unlockIosAudio, { once: true, passive: true });

    window.addEventListener('keydown', (e) => {
      if (this.state !== 'playing') return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (this.hudChatOpen) {
        if (e.code === 'Escape') { e.preventDefault(); this._toggleHudChat(false); }
        return;
      }
      if (e.code === 'Enter' || e.code === 'KeyY') {
        e.preventDefault();
        this._toggleHudChat(true);
        return;
      }
      this.keys[e.code] = true;
      if (e.code === 'Space') { e.preventDefault(); this._tryJump(); }
      if (e.code === 'KeyF') btnFl.click();
      if (e.code === 'KeyR') this.weapons.startReload(this.audio);
      if (e.code === 'KeyE') this._triggerInteract();
      if (e.code === 'KeyC') btnCrouch.click();
      if (e.code === 'KeyQ') this._tryShove();
      if (e.code === 'KeyH') this._tryUseHeal();
      if (e.code === 'KeyV') document.getElementById('btn-knife').click();
      if (e.code === 'KeyT' && !e.repeat) {
        this.pttKeyDown = true;
        this._startPtt();
      }
      if (e.code === 'KeyB' || e.code === 'KeyI') { e.preventDefault(); this._toggleBag(); return; }
      if (e.code === 'Tab') { e.preventDefault(); this._toggleScoreboard(); return; }
      if (e.code === 'Escape') {
        if (this.bagOpen) { this._toggleBag(false); return; }
        if (this.scoreboardOpen) { this._toggleScoreboard(false); return; }
        this._pauseGame();
      }
      if (e.code >= 'Digit1' && e.code <= 'Digit9') {
        const wId = WEAPON_ORDER[parseInt(e.code.slice(5), 10) - 1];
        if (wId && this.weapons.equip(wId)) this._refreshWeaponStrip();
      } else if (e.code === 'Digit0') {
        const wId = WEAPON_ORDER[9];
        if (wId && this.weapons.equip(wId)) this._refreshWeaponStrip();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      if (e.code === 'KeyT') {
        this.pttKeyDown = false;
        this._stopPtt();
      }
    });

    lookZone.addEventListener('mousedown', (e) => {
      if (this.state !== 'playing') return;
      if (e.button === 0 && !this.pointerLocked) this.canvas.requestPointerLock?.();
      else if (e.button === 0 && this.pointerLocked) { this.fireHeld = true; this._tryFire(); }
      else if (e.button === 2) btnAds.click();
    });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });
    window.addEventListener('mousemove', (e) => {
      if (this.state === 'playing' && this.pointerLocked) {
        this._applyLookDelta(e.movementX * 0.65, e.movementY * 0.65);
      }
    });
  }

  _tryJump() {
    if (this.state !== 'playing' || !this.player.alive) return;
    if (!this.player.grounded || this.player.jumpCooldown > 0) return;
    if (this.player.exhausted && this.player.stamina < 6) return;

    if (this.player.crouching) {
      this.player.crouching = false;
      document.getElementById('btn-crouch')?.classList.remove('active');
    }
    this.player.vy = 7.8;
    this.player.grounded = false;
    this.player.jumpCooldown = 0.14;
    this.player.stamina = Math.max(0, this.player.stamina - 10);
    if (this.player.stamina <= 0.5) this.player.exhausted = true;
    this.audio.playJump();
    this.weapons.applyLookSway(0, -14);
  }

  _requestIosGyroPermission() {
    if (this._iosGyroRequested) return;
    if (window.AndroidBridge && typeof window.AndroidBridge.consumeGyro === 'function') return;
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      this._iosGyroRequested = true;
      DeviceMotionEvent.requestPermission().catch(() => { this._iosGyroRequested = false; });
    }
  }

  _applyLookDelta(dx, dy) {
    const sens = this.settings.touchSensitivity * (this.weapons.ads ? this.settings.adsSensitivity : 1.0) * 0.0046;
    const inv = this.settings.invertY ? -1 : 1;
    this.player.targetYaw -= dx * sens;
    this.player.targetPitch = Math.max(-1.32, Math.min(1.32, this.player.targetPitch - dy * sens * inv));
    this.weapons.applyLookSway(dx, dy);
  }

  _initWebGyroFallback() {
    this.webGyroYaw = 0;
    this.webGyroPitch = 0;
    if (window.AndroidBridge && typeof window.AndroidBridge.consumeGyro === 'function') return;
    window.addEventListener('devicemotion', (e) => {
      const rr = e.rotationRate;
      if (!rr) return;
      const dt = Math.min(0.08, Math.max(0.001, (e.interval || 16.6) / 1000));
      const deg2rad = Math.PI / 180;
      const angle = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : 90;
      // rotationRate: alpha (Z), beta (X), gamma (Y) in deg/s
      const wx = (rr.beta || 0) * deg2rad;
      const wy = (rr.gamma || 0) * deg2rad;
      let yawRate = wx, pitchRate = wy;
      if (angle === 270 || angle === -90) { yawRate = -wx; pitchRate = -wy; }
      else if (angle === 0) { yawRate = wy; pitchRate = -wx; }
      else if (angle === 180) { yawRate = -wy; pitchRate = wx; }
      if (Math.abs(yawRate) < 0.015) yawRate = 0;
      if (Math.abs(pitchRate) < 0.015) pitchRate = 0;
      this.webGyroYaw += yawRate * dt;
      this.webGyroPitch += pitchRate * dt;
    }, { passive: true });
  }

  _applyGyroAim() {
    const mode = this.settings.gyroMode || 'off';
    let dyaw = 0, dpitch = 0;

    if (window.AndroidBridge && typeof window.AndroidBridge.consumeGyro === 'function') {
      try {
        const raw = window.AndroidBridge.consumeGyro();
        if (raw && raw !== '0,0') {
          const comma = raw.indexOf(',');
          if (comma > 0) {
            dyaw = parseFloat(raw.slice(0, comma)) || 0;
            dpitch = parseFloat(raw.slice(comma + 1)) || 0;
          }
        }
      } catch {}
    } else {
      dyaw = this.webGyroYaw || 0;
      dpitch = this.webGyroPitch || 0;
      this.webGyroYaw = 0;
      this.webGyroPitch = 0;
    }

    const active = mode === 'always' || (mode === 'ads' && this.weapons.ads);
    if (!active) {
      this._gyroFiltYaw = 0;
      this._gyroFiltPitch = 0;
      return;
    }

    // Smooth tremor filtering controlled by Gyro Smoothness slider (0..1)
    const smooth = Math.max(0, Math.min(0.88, (this.settings.gyroSmooth ?? 0.30) * 0.72));
    this._gyroFiltYaw = (this._gyroFiltYaw || 0) * smooth + dyaw * (1 - smooth);
    this._gyroFiltPitch = (this._gyroFiltPitch || 0) * smooth + dpitch * (1 - smooth);
    if (Math.abs(this._gyroFiltYaw) < 1e-5 && Math.abs(this._gyroFiltPitch) < 1e-5) return;

    // Clamp single-frame spikes (e.g. setting phone down hard) for buttery stability
    const fy = Math.max(-0.35, Math.min(0.35, this._gyroFiltYaw));
    const fp = Math.max(-0.35, Math.min(0.35, this._gyroFiltPitch));

    const sensX = typeof this.settings.gyroSensX === 'number' ? this.settings.gyroSensX : (this.settings.gyroSensitivity ?? 1.2);
    const sensY = typeof this.settings.gyroSensY === 'number' ? this.settings.gyroSensY : (this.settings.gyroSensitivity ?? 1.0);
    const adsScale = this.weapons.ads ? (typeof this.settings.gyroAdsSens === 'number' ? this.settings.gyroAdsSens : 0.75) : 1.0;
    const invX = (this.settings.gyroInvertX || this.settings.gyroInvert) ? -1 : 1;
    const invY = ((this.settings.gyroInvertY || this.settings.gyroInvert) ? -1 : 1) * (this.settings.invertY ? -1 : 1);

    const appliedYaw = fy * sensX * adsScale * invX;
    const appliedPitch = fp * sensY * adsScale * invY;
    this.player.targetYaw += appliedYaw;
    this.player.targetPitch = Math.max(-1.32, Math.min(1.32, this.player.targetPitch + appliedPitch));
    this.weapons.applyLookSway(-appliedYaw * 95, -appliedPitch * 95);
  }

  // =========================================================================
  // SCREENS, INTRO & SETTINGS
  // =========================================================================
  _showScreen(which) {
    document.getElementById('screen-intro').classList.toggle('hidden', which !== 'intro');
    document.getElementById('screen-menu').classList.toggle('hidden', which !== 'menu');
    document.getElementById('hud').classList.toggle('hidden', which !== 'playing');
    document.getElementById('screen-pause').classList.toggle('hidden', which !== 'paused' && which !== 'ended');
  }

  _finishIntro() {
    this.audio.init();
    this.audio.startAmbience();
    this.state = 'menu';
    this._showScreen('menu');
    this._setLobbyView(this.net.isOnline ? 'room' : 'solo');
  }

  _setLobbyView(view = 'solo') {
    this.lobbyView = view;
    const vSolo = document.getElementById('view-solo');
    const vMp = document.getElementById('view-multiplayer');
    const vRoom = document.getElementById('view-room');
    const matchPanel = document.getElementById('panel-match-settings');
    const soloSlot = document.getElementById('solo-settings-slot');
    const roomSlot = document.getElementById('room-settings-slot');

    if (matchPanel) {
      if (view === 'room' && roomSlot && matchPanel.parentElement !== roomSlot) {
        roomSlot.appendChild(matchPanel);
      } else if (view === 'solo' && soloSlot && matchPanel.parentElement !== soloSlot) {
        soloSlot.appendChild(matchPanel);
      }
    }

    if (vSolo) vSolo.classList.toggle('hidden', view !== 'solo');
    if (vMp) vMp.classList.toggle('hidden', view !== 'multiplayer');
    if (vRoom) vRoom.classList.toggle('hidden', view !== 'room');

    if (view === 'multiplayer') {
      this.net.refreshPublicRooms();
    } else if (view === 'room') {
      const code = this.net.roomCode || document.getElementById('input-room-code')?.value || '----';
      const titleEl = document.getElementById('room-code-title');
      if (titleEl) titleEl.textContent = `ROOM ${code}`;
      const visEl = document.getElementById('room-vis-pill');
      if (visEl) {
        visEl.textContent = this.net.isPublicRoom ? 'PUBLIC' : 'PRIVATE';
        visEl.className = 'pub-tag ' + (this.net.isPublicRoom ? 'mine' : '');
      }
    }

    this._syncHostPermissionsUI();
    this._updatePingPills();
    this._updateLobbyRoster();
  }

  _updatePingPills() {
    const online = this.net && this.net.isDirectoryOnline;
    const ping = this.net ? this.net.pingMs : 0;
    const p2p = Boolean(this.net && this.net.isP2PActive);
    const cls = !online ? 'ping-pill' : ping > 0 && ping < 80 ? 'ping-pill good' : ping > 0 && ping < 150 ? 'ping-pill mid' : ping > 0 ? 'ping-pill bad' : 'ping-pill';
    const mpTxt = !online ? 'OFFLINE' : ping > 0 ? `PING ${ping}ms` : 'ONLINE';
    const rmTxt = !online ? 'OFFLINE' : p2p && ping > 0 ? `⚡ P2P ${ping}ms` : p2p ? '⚡ P2P DIRECT' : mpTxt;

    const mpPill = document.getElementById('mp-ping-pill');
    if (mpPill) { mpPill.className = cls; mpPill.textContent = mpTxt; }
    const rmPill = document.getElementById('room-ping-pill');
    if (rmPill) { rmPill.className = cls; rmPill.textContent = rmTxt; }

    const metaEl = document.getElementById('mp-btn-meta');
    if (metaEl) {
      const rooms = this.net ? this.net.getPublicRoomList() : [];
      if (!online && rooms.length === 0) {
        metaEl.textContent = this._browserState === 'scanning' ? 'SCANNING...' : 'OFFLINE';
        metaEl.classList.add('offline');
      } else {
        metaEl.classList.remove('offline');
        const pingPart = ping > 0 ? ` • ${ping}ms` : '';
        metaEl.textContent = rooms.length > 0
          ? `${rooms.length} ${rooms.length === 1 ? 'SERVER' : 'SERVERS'}${pingPart}`
          : `ONLINE${pingPart}`;
      }
    }
  }

  _syncHostPermissionsUI() {
    const inRoom = this.lobbyView === 'room' && Boolean(this.net && (this.net.isOnline || this.net._pendingRoomJoin));
    const locked = inRoom && !this.net.isHost;

    const matchPanel = document.getElementById('panel-match-settings');
    if (matchPanel) matchPanel.classList.toggle('host-locked', locked);

    const banner = document.getElementById('room-host-banner');
    if (banner) {
      banner.classList.toggle('hidden', !inRoom);
      banner.classList.toggle('locked', locked);
      if (inRoom) {
        if (!locked) {
          banner.textContent = '👑 YOU ARE HOST — YOU CONTROL MATCH SETTINGS';
        } else {
          const hostPeer = this.net.hostId ? this.net.peers.get(this.net.hostId) : null;
          const hName = hostPeer ? hostPeer.name : 'HOST';
          banner.textContent = `🔒 HOST ONLY — ONLY ${hName} CAN CHANGE MATCH SETTINGS`;
        }
      }
    }

    const aiChk = document.getElementById('chk-ai-fill');
    if (aiChk) aiChk.disabled = locked;
    const aiLbl = document.getElementById('room-ai-label');
    if (aiLbl) aiLbl.classList.toggle('host-locked', locked);

    const rolePill = document.getElementById('room-role-pill');
    if (rolePill) {
      rolePill.className = 'room-role-pill ' + (locked ? 'guest' : 'host');
      rolePill.textContent = locked ? '👤 SQUAD MEMBER' : '👑 HOST';
    }

    const selMap = MAPS.find((m) => m.id === this.selectedMapId) || MAPS[0];
    const curDiff = this._diff;
    const roomDeploy = document.getElementById('btn-room-deploy');
    if (roomDeploy) {
      roomDeploy.disabled = locked;
      roomDeploy.textContent = locked
        ? '⏳ WAITING FOR HOST TO START MATCH...'
        : `START MATCH — ${selMap.name} (${curDiff.tag})`;
    }

    const restartBtn = document.getElementById('btn-restart');
    if (restartBtn) restartBtn.disabled = this._isGuestInOnlineRoom();

    // Update disabled attributes on map & difficulty buttons
    document.querySelectorAll('#map-selector button, #diff-selector button').forEach((b) => {
      b.disabled = locked;
    });
  }

  _refreshMenuUI() {
    document.getElementById('menu-callsign-badge').textContent = this.settings.playerName;
    const locked = this._isGuestInOnlineRoom() && this.lobbyView === 'room';

    // Render 12-Map Selector with clean ALL / SANDBOX / NMO filter chips
    const mapBox = document.getElementById('map-selector');
    const filter = this.menuMapFilter || 'all';
    document.querySelectorAll('.map-filter-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mapFilter === filter);
    });
    if (mapBox) {
      mapBox.innerHTML = '';
      let addedSandboxHeader = false;
      let addedNmoHeader = false;
      for (const mp of MAPS) {
        const isNmo = mp.mode === 'nmo';
        if (filter === 'sandbox' && isNmo) continue;
        if (filter === 'nmo' && !isNmo) continue;
        if (filter === 'all' && !isNmo && !addedSandboxHeader) {
          addedSandboxHeader = true;
          const hdr = document.createElement('div');
          hdr.className = 'map-group-label';
          hdr.textContent = '🌲 EXPANDED SANDBOX MAPS (348m • 51 BUILDINGS)';
          mapBox.appendChild(hdr);
        }
        if (isNmo && !addedNmoHeader) {
          addedNmoHeader = true;
          const hdr = document.createElement('div');
          hdr.className = 'map-group-label';
          hdr.textContent = '★ NMRiH OBJECTIVE ESCAPE (7-STAGE MARATHON)';
          mapBox.appendChild(hdr);
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.disabled = locked;
        btn.className = 'map-pill' + (isNmo ? ' nmo-pill' : '') + (mp.id === this.selectedMapId ? ' selected' : '');
        btn.innerHTML = `<div class="mp-name">${mp.name}</div><div class="mp-sub">${mp.subtitle}</div>`;
        btn.addEventListener('click', () => {
          if (this._isGuestInOnlineRoom()) return;
          this._setMap(mp.id, true);
        });
        mapBox.appendChild(btn);
      }
    }
    const selMap = MAPS.find((m) => m.id === this.selectedMapId) || MAPS[0];
    const mapDescEl = document.getElementById('map-desc');
    if (mapDescEl) mapDescEl.textContent = selMap.description;

    // Render 4-Tier Difficulty Selector
    const diffBox = document.getElementById('diff-selector');
    const curDiff = this._diff;
    if (diffBox) {
      diffBox.innerHTML = '';
      for (const df of DIFFICULTIES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.disabled = locked;
        btn.className = 'diff-pill' + (df.id === this.selectedDifficultyId ? ' selected' : '');
        btn.style.setProperty('--diff-col', df.color);
        btn.innerHTML = `<div class="dp-tag">${df.tag}</div><div class="dp-name">${df.name}</div>`;
        btn.addEventListener('click', () => {
          if (this._isGuestInOnlineRoom()) return;
          this._setDifficulty(df.id, true);
        });
        diffBox.appendChild(btn);
      }
    }
    const diffDescEl = document.getElementById('diff-desc');
    if (diffDescEl) {
      diffDescEl.textContent = curDiff.desc;
      diffDescEl.style.setProperty('--diff-col', curDiff.color);
    }

    const list = document.getElementById('mission-list');
    list.innerHTML = '';
    const nmoCfg = NMO_OBJECTIVES[selMap.id];
    if (nmoCfg) {
      list.innerHTML = `
        <div class="nmo-brief-card">
          <div class="nmo-brief-title">★ NMRiH 7-STAGE MARATHON (5 SECTORS • 244m)</div>
          <ol>
            <li>Find <strong>${nmoCfg.tool1Name}</strong> &amp; breach <strong>${nmoCfg.gate1Name}</strong></li>
            <li>Scavenge <strong>${nmoCfg.partsNeeded}× ${nmoCfg.partName}</strong> across dark Sector 2</li>
            <li>Power <strong>${nmoCfg.genName}</strong> to open <strong>${nmoCfg.gate2Name}</strong></li>
            <li>Find <strong>${nmoCfg.tool2Name}</strong> &amp; breach <strong>${nmoCfg.gate3Name}</strong></li>
            <li>Recover <strong>${nmoCfg.breachPartsNeeded}× ${nmoCfg.breachPartName}</strong> in deep Sector 4</li>
            <li>Breach <strong>${nmoCfg.gate4Name}</strong> into Sector 5 Plaza</li>
            <li>Activate <strong>${nmoCfg.extractName}</strong> &amp; hold ${nmoCfg.extractTime}s against Double Wardens!</li>
          </ol>
        </div>`;
      document.getElementById('mission-desc').textContent = selMap.description;
      const sumTitle = document.getElementById('home-summary-title');
      if (sumTitle) sumTitle.textContent = `${selMap.name} • ${curDiff.tag}`;
      const sumSub = document.getElementById('home-summary-sub');
      if (sumSub) sumSub.textContent = '★ NMRiH 7-STAGE MARATHON (4 GATES)';
    } else {
      for (const m of MISSIONS) {
        const card = document.createElement('div');
        card.className = 'mission-card' + (m.id === this.selectedMissionId ? ' selected' : '');
        card.innerHTML = `
          <div class="m-top"><span>${m.title}</span><span class="m-tag">${m.difficulty}</span></div>
          <div class="m-sub">${m.subtitle}</div>
        `;
        card.addEventListener('click', () => {
          if (this._isGuestInOnlineRoom()) return;
          this.selectedMissionId = m.id;
          this.settings.selectedMission = m.id;
          saveSettings(this.settings);
          this._refreshMenuUI();
          if (this.net) {
            this._syncRoomMeta();
            if (this.net.isOnline && this.net.isHost && this.state === 'menu') {
              this._broadcastLobbySync();
            }
          }
        });
        list.appendChild(card);
      }
      const sel = MISSIONS.find((m) => m.id === this.selectedMissionId) || MISSIONS[0];
      document.getElementById('mission-desc').textContent = sel.description;
      const sumTitle = document.getElementById('home-summary-title');
      if (sumTitle) sumTitle.textContent = `${selMap.name} • ${curDiff.tag}`;
      const sumSub = document.getElementById('home-summary-sub');
      if (sumSub) sumSub.textContent = sel.title;
    }
    this._syncHostPermissionsUI();
    this._updateLobbyRoster();
  }

  _updateLobbyStatus(text, isOnline = this.net.isOnline) {
    const dot = document.getElementById('lobby-status-dot');
    const txt = document.getElementById('lobby-status-text');
    const isPending = /Connecting|Waiting|Joining|Creating/i.test(text || '');
    if (dot) dot.className = 'dot ' + (isPending ? 'connecting' : isOnline ? 'online' : 'offline');
    if (txt) txt.textContent = text;
  }

  _updateLobbyRoster() {
    const aiFill = document.getElementById('chk-ai-fill')?.checked ?? true;
    const aiNames = ['GHOST-2', 'VIPER-3', 'FROST-4'];

    // 1. Update Solo Squad Preview on Main Menu
    const soloEl = document.getElementById('solo-roster');
    if (soloEl) {
      soloEl.innerHTML = '';
      const soloSlots = [{ name: this.settings.playerName, tag: 'SOLO', filled: true, col: '#4fc3f7' }];
      let si = 0;
      while (soloSlots.length < MAX_PLAYERS) {
        if (aiFill) soloSlots.push({ name: aiNames[si++], tag: 'AI FLASHLIGHT', filled: true, col: '#4fc3f7' });
        else soloSlots.push({ name: 'EMPTY SLOT', tag: 'SOLO', filled: false, col: '#6c7c8d' });
      }
      for (const s of soloSlots) {
        const div = document.createElement('div');
        div.className = `roster-slot ${s.filled ? 'filled' : 'empty'}`;
        div.innerHTML = `<span>${s.name}</span><span style="color:${s.col}">${s.tag}</span>`;
        soloEl.appendChild(div);
      }
    }

    // 2. Update Online Room Squad Roster
    const el = document.getElementById('lobby-roster');
    if (!el) return;
    const friendSet = new Set((this.settings.friends || []).map((f) => f.id));
    const slots = [{
      name: this.settings.playerName,
      tag: this.net.isHost ? 'HOST' : 'YOU',
      filled: true,
      peerId: null,
      isHostPeer: this.net.isHost
    }];
    for (const p of this.net.peers.values()) {
      const isHostPeer = Boolean(this.net.hostId && p.id === this.net.hostId);
      const isFriend = friendSet.has(p.id);
      const tag = isHostPeer ? 'HOST' : (isFriend ? 'FRIEND' : 'ONLINE');
      slots.push({ name: p.name, tag, filled: true, peerId: p.id, isFriend, isHostPeer });
    }
    let aiIdx = 0;
    while (slots.length < MAX_PLAYERS) {
      if (aiFill) slots.push({ name: aiNames[aiIdx++], tag: 'AI FLASHLIGHT', filled: true, peerId: null });
      else slots.push({ name: 'OPEN SLOT', tag: 'WAIT', filled: false, peerId: null });
    }
    el.innerHTML = '';
    for (const s of slots) {
      const div = document.createElement('div');
      div.className = `roster-slot ${s.filled ? 'filled' : 'empty'}`;
      const tagColor = s.isHostPeer ? '#ffca63' : (s.isFriend ? '#6ce8a0' : '#4fc3f7');
      const rightHtml = s.peerId && !s.isFriend
        ? `<span style="color:${tagColor}">${s.tag} <button type="button" class="roster-add-btn">+ ADD</button></span>`
        : `<span style="color:${tagColor}">${s.tag}</span>`;
      div.innerHTML = `<span>${s.name}</span>${rightHtml}`;
      div.querySelector('.roster-add-btn')?.addEventListener('click', () => {
        this._addFriendRecord(s.peerId, s.name);
        this.net.sendFriendRequest(s.peerId);
        this._addFeed(`Added ${s.name} as a friend!`, 'ok');
      });
      el.appendChild(div);
    }
  }

  _openSettings(tabId = null) {
    this._populateSettingsInputs();
    if (tabId) {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId));
      document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === tabId));
    }
    const closeBtn = document.getElementById('btn-close-settings');
    if (closeBtn) {
      closeBtn.textContent = this.returnAfterSettings === 'paused' ? 'SAVE & RESUME' : 'SAVE & CLOSE';
    }
    if (this.returnAfterSettings === 'paused') {
      document.getElementById('screen-pause')?.classList.add('hidden');
    }
    document.getElementById('screen-settings').classList.remove('hidden');
  }

  _populateSettingsInputs() {
    const s = this.settings;
    document.querySelectorAll('#preset-btns button').forEach((b) => b.classList.toggle('active', b.dataset.preset === s.preset));
    document.getElementById('set-auto-fps').checked = s.autoOptimizeFps;
    document.getElementById('set-res').value = Math.round(s.resolutionScale * 100);
    document.getElementById('val-res').textContent = Math.round(s.resolutionScale * 100) + '%';
    document.getElementById('set-target-fps').value = String(s.targetFps);
    document.getElementById('set-shadows').value = s.shadows;
    document.getElementById('set-remote-lights').value = s.remoteLightsMode;
    document.getElementById('set-volumetric').checked = s.volumetricBeams;
    document.getElementById('set-particles').value = s.particles;
    document.getElementById('set-draw').value = s.drawDistance;
    document.getElementById('val-draw').textContent = s.drawDistance + 'm';
    document.getElementById('set-postfx').checked = s.postFX;
    document.getElementById('set-show-fps').checked = s.showFps;

    document.getElementById('set-sens').value = s.touchSensitivity;
    document.getElementById('val-sens').textContent = s.touchSensitivity;
    document.getElementById('set-ads-sens').value = s.adsSensitivity;
    document.getElementById('val-ads-sens').textContent = s.adsSensitivity;
    document.getElementById('set-fov').value = s.fov;
    document.getElementById('val-fov').textContent = s.fov + '°';
    document.getElementById('set-invert-y').checked = s.invertY;
    const jModeEl = document.getElementById('set-joystick-mode');
    if (jModeEl) jModeEl.value = s.joystickMode || 'floating';
    const gModeEl = document.getElementById('set-gyro-mode');
    if (gModeEl) gModeEl.value = s.gyroMode || 'always';
    const gX = s.gyroSensX ?? s.gyroSensitivity ?? 1.2;
    const gY = s.gyroSensY ?? s.gyroSensitivity ?? 1.0;
    const gAds = s.gyroAdsSens ?? 0.75;
    const gSm = Math.round((s.gyroSmooth ?? 0.30) * 100);
    if (document.getElementById('set-gyro-sens-x')) {
      document.getElementById('set-gyro-sens-x').value = gX;
      document.getElementById('val-gyro-sens-x').textContent = String(gX);
    }
    if (document.getElementById('set-gyro-sens-y')) {
      document.getElementById('set-gyro-sens-y').value = gY;
      document.getElementById('val-gyro-sens-y').textContent = String(gY);
    }
    if (document.getElementById('set-gyro-ads')) {
      document.getElementById('set-gyro-ads').value = gAds;
      document.getElementById('val-gyro-ads').textContent = String(gAds);
    }
    if (document.getElementById('set-gyro-smooth')) {
      document.getElementById('set-gyro-smooth').value = gSm;
      document.getElementById('val-gyro-smooth').textContent = gSm + '%';
    }
    if (document.getElementById('set-gyro-invert-x')) document.getElementById('set-gyro-invert-x').checked = Boolean(s.gyroInvertX);
    if (document.getElementById('set-gyro-invert-y')) document.getElementById('set-gyro-invert-y').checked = Boolean(s.gyroInvertY);
    const gStatus = document.getElementById('gyro-sensor-status');
    if (gStatus) {
      if (window.AndroidBridge && typeof window.AndroidBridge.hasGyroscope === 'function') {
        gStatus.textContent = window.AndroidBridge.hasGyroscope()
          ? 'Android Hardware Gyroscope Active — Tilt phone to aim'
          : 'No hardware gyroscope detected on this device';
      } else {
        gStatus.textContent = 'Browser Motion Sensor Mode — Tilt phone to aim';
      }
    }
    document.getElementById('set-haptics').checked = s.haptics;

    document.getElementById('set-player-name').value = s.playerName;
    const fidEl = document.getElementById('profile-friend-id');
    if (fidEl) fidEl.textContent = s.playerId || '';
    const pMsg = document.getElementById('profile-save-msg');
    if (pMsg) pMsg.textContent = '';
    document.getElementById('set-vol-master').value = Math.round(s.masterVolume * 100);
    document.getElementById('val-vol-master').textContent = Math.round(s.masterVolume * 100) + '%';
    document.getElementById('set-vol-sfx').value = Math.round(s.sfxVolume * 100);
    document.getElementById('val-vol-sfx').textContent = Math.round(s.sfxVolume * 100) + '%';
    document.getElementById('set-vol-amb').value = Math.round(s.ambientVolume * 100);
    document.getElementById('val-vol-amb').textContent = Math.round(s.ambientVolume * 100) + '%';
    const vEn = document.getElementById('set-voice-enabled');
    if (vEn) vEn.checked = s.voiceEnabled !== false;
    const vVol = document.getElementById('set-vol-voice');
    const vVolPct = Math.round((s.voiceVolume ?? 1.0) * 100);
    if (vVol) vVol.value = vVolPct;
    const vVolLbl = document.getElementById('val-vol-voice');
    if (vVolLbl) vVolLbl.textContent = vVolPct + '%';
    const vRad = document.getElementById('set-voice-radio');
    if (vRad) vRad.checked = s.voiceRadioFilter !== false;
    document.getElementById('set-skip-intro').checked = s.skipIntro;
    this._populateCrosshairInputs();
  }

  _populateCrosshairInputs() {
    const s = this.settings;
    const setVal = (id, v, lblId, suffix) => {
      const el = document.getElementById(id);
      if (el) el.value = v;
      if (lblId && document.getElementById(lblId)) document.getElementById(lblId).textContent = `${v}${suffix}`;
    };
    const en = document.getElementById('set-ch-enabled');
    if (en) en.checked = s.crosshairEnabled !== false;
    const st = document.getElementById('set-ch-style');
    if (st) st.value = s.crosshairStyle || 'cross';
    setVal('set-ch-size', s.crosshairSize ?? 8, 'val-ch-size', 'px');
    setVal('set-ch-thick', s.crosshairThickness ?? 2, 'val-ch-thick', 'px');
    setVal('set-ch-gap', s.crosshairGap ?? 5, 'val-ch-gap', 'px');
    setVal('set-ch-opacity', Math.round((s.crosshairOpacity ?? 0.9) * 100), 'val-ch-opacity', '%');
    const dot = document.getElementById('set-ch-dot');
    if (dot) dot.checked = s.crosshairCenterDot !== false;
    const dyn = document.getElementById('set-ch-dynamic');
    if (dyn) dyn.checked = s.crosshairDynamic !== false;
    const col = (s.crosshairColor || '#e8f1fa').toLowerCase();
    document.querySelectorAll('#ch-color-swatches .ch-swatch').forEach((b) => {
      b.classList.toggle('active', (b.dataset.color || '').toLowerCase() === col);
    });
    this._renderCrosshairTo(document.getElementById('ch-preview'), s, 0);
  }

  _readCrosshairInputs() {
    const activeSw = document.querySelector('#ch-color-swatches .ch-swatch.active');
    return {
      crosshairEnabled: document.getElementById('set-ch-enabled')?.checked ?? true,
      crosshairStyle: document.getElementById('set-ch-style')?.value || 'cross',
      crosshairColor: activeSw?.dataset.color || this.settings.crosshairColor || '#e8f1fa',
      crosshairSize: parseInt(document.getElementById('set-ch-size')?.value ?? '8', 10),
      crosshairThickness: parseInt(document.getElementById('set-ch-thick')?.value ?? '2', 10),
      crosshairGap: parseInt(document.getElementById('set-ch-gap')?.value ?? '5', 10),
      crosshairOpacity: parseInt(document.getElementById('set-ch-opacity')?.value ?? '90', 10) / 100,
      crosshairCenterDot: document.getElementById('set-ch-dot')?.checked ?? true,
      crosshairDynamic: document.getElementById('set-ch-dynamic')?.checked ?? true
    };
  }

  _renderCrosshairTo(rootEl, cfg, spreadPx = 0) {
    if (!rootEl) return;
    const enabled = cfg.crosshairEnabled !== false;
    rootEl.style.visibility = enabled ? 'visible' : 'hidden';
    if (!enabled) return;

    const style = cfg.crosshairStyle || 'cross';
    const color = cfg.crosshairColor || '#e8f1fa';
    const size = Math.max(4, Math.min(20, cfg.crosshairSize ?? 8));
    const thick = Math.max(1, Math.min(5, cfg.crosshairThickness ?? 2));
    const gap = Math.max(0, Math.min(26, (cfg.crosshairGap ?? 5) + spreadPx));
    const showDot = style === 'dot' ? true : (style === 'classic' ? false : cfg.crosshairCenterDot !== false);

    const top = rootEl.querySelector('.ch-top');
    const bot = rootEl.querySelector('.ch-bottom');
    const left = rootEl.querySelector('.ch-left');
    const right = rootEl.querySelector('.ch-right');
    const dot = rootEl.querySelector('.ch-dot');
    const ring = rootEl.querySelector('.ch-ring');

    const showLines = style === 'cross' || style === 'classic' || style === 'tshape';
    const showTop = showLines && style !== 'tshape';

    const styleLine = (el, vis, w, h, lx, ty) => {
      if (!el) return;
      el.style.display = vis ? 'block' : 'none';
      if (!vis) return;
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      el.style.left = `${lx}px`;
      el.style.top = `${ty}px`;
      el.style.background = color;
    };

    styleLine(top, showTop, thick, size, -thick / 2, -(gap + size));
    styleLine(bot, showLines, thick, size, -thick / 2, gap);
    styleLine(left, showLines, size, thick, -(gap + size), -thick / 2);
    styleLine(right, showLines, size, thick, gap, -thick / 2);

    if (dot) {
      dot.style.display = showDot ? 'block' : 'none';
      const dSize = Math.max(3, thick + 1.5);
      dot.style.width = `${dSize}px`;
      dot.style.height = `${dSize}px`;
      dot.style.background = color;
    }

    if (ring) {
      const showRing = style === 'circle';
      ring.style.display = showRing ? 'block' : 'none';
      if (showRing) {
        const dia = (size + gap) * 2;
        ring.style.width = `${dia}px`;
        ring.style.height = `${dia}px`;
        ring.style.borderWidth = `${thick}px`;
        ring.style.borderColor = color;
      }
    }

    rootEl.style.opacity = String(cfg.crosshairOpacity ?? 0.9);
  }

  _closeSettings() {
    const s = this.settings;
    s.autoOptimizeFps = document.getElementById('set-auto-fps').checked;
    s.resolutionScale = parseInt(document.getElementById('set-res').value, 10) / 100;
    s.targetFps = parseInt(document.getElementById('set-target-fps').value, 10);
    s.shadows = document.getElementById('set-shadows').value;
    s.remoteLightsMode = document.getElementById('set-remote-lights').value;
    s.volumetricBeams = document.getElementById('set-volumetric').checked;
    s.particles = document.getElementById('set-particles').value;
    s.drawDistance = parseInt(document.getElementById('set-draw').value, 10);
    s.postFX = document.getElementById('set-postfx').checked;
    s.showFps = document.getElementById('set-show-fps').checked;
    s.touchSensitivity = parseFloat(document.getElementById('set-sens').value);
    s.adsSensitivity = parseFloat(document.getElementById('set-ads-sens').value);
    s.fov = parseInt(document.getElementById('set-fov').value, 10);
    s.invertY = document.getElementById('set-invert-y').checked;
    const jModeEl = document.getElementById('set-joystick-mode');
    if (jModeEl) s.joystickMode = jModeEl.value || 'floating';
    const gModeEl = document.getElementById('set-gyro-mode');
    if (gModeEl) s.gyroMode = gModeEl.value;
    const gSensX = document.getElementById('set-gyro-sens-x');
    if (gSensX) { s.gyroSensX = parseFloat(gSensX.value); s.gyroSensitivity = s.gyroSensX; }
    const gSensY = document.getElementById('set-gyro-sens-y');
    if (gSensY) s.gyroSensY = parseFloat(gSensY.value);
    const gAdsEl = document.getElementById('set-gyro-ads');
    if (gAdsEl) s.gyroAdsSens = parseFloat(gAdsEl.value);
    const gSmEl = document.getElementById('set-gyro-smooth');
    if (gSmEl) s.gyroSmooth = parseInt(gSmEl.value, 10) / 100;
    const gInvX = document.getElementById('set-gyro-invert-x');
    if (gInvX) s.gyroInvertX = gInvX.checked;
    const gInvY = document.getElementById('set-gyro-invert-y');
    if (gInvY) s.gyroInvertY = gInvY.checked;
    s.gyroInvert = false;
    Object.assign(s, this._readCrosshairInputs());
    s.haptics = document.getElementById('set-haptics').checked;
    const cleanName = document.getElementById('set-player-name').value.trim().replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 14).toUpperCase();
    if (cleanName) s.playerName = cleanName;
    s.masterVolume = parseInt(document.getElementById('set-vol-master').value, 10) / 100;
    s.sfxVolume = parseInt(document.getElementById('set-vol-sfx').value, 10) / 100;
    s.ambientVolume = parseInt(document.getElementById('set-vol-amb').value, 10) / 100;
    const vEn = document.getElementById('set-voice-enabled');
    if (vEn) s.voiceEnabled = vEn.checked;
    const vVol = document.getElementById('set-vol-voice');
    if (vVol) s.voiceVolume = parseInt(vVol.value, 10) / 100;
    const vRad = document.getElementById('set-voice-radio');
    if (vRad) s.voiceRadioFilter = vRad.checked;
    s.skipIntro = document.getElementById('set-skip-intro').checked;

    saveSettings(s);
    if (this.net) this.net.setIdentity(s.playerId, s.playerName);
    this._applyAllSettings();
    this._refreshMenuUI();
    this._renderFriendsModal();
    document.getElementById('screen-settings').classList.add('hidden');
    if (this.returnAfterSettings === 'paused' || this.state === 'paused') {
      this.returnAfterSettings = null;
      this._resumeGame();
    } else if (this.state === 'menu') {
      this._showScreen('menu');
    }
  }

  _applyAllSettings() {
    const s = this.settings;
    this.camera.far = s.drawDistance;
    this.camera.fov = s.fov;
    this.camera.updateProjectionMatrix();
    // True blackout pitch-black horror fog density (oppressive darkness just beyond flashlight throw!)
    const extraDark = (this.mission.id === 'cry_of_darkness' ? 0.012 : 0) + ((this.selectedMapId === 'hospital' || this.selectedMapId === 'bunker') ? 0.004 : 0);
    this.scene.fog.density = Math.max(0.039, 0.047 - (s.drawDistance - 42) * 0.00022) + extraDark;

    this.renderer.shadowMap.enabled = s.shadows !== 'off';
    const wantShadowType = s.shadows === 'low' ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    if (this.renderer.shadowMap.type !== wantShadowType) {
      this.renderer.shadowMap.type = wantShadowType;
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.weapons.applyGraphicsSettings(s);
    this.world.setParticleQuality(s.particles);
    this.audio.applySettings(s);
    this.voice?.setSettings(s);
    this._renderVoiceHud();

    if (window.AndroidBridge && typeof window.AndroidBridge.setGyroActive === 'function') {
      try { window.AndroidBridge.setGyroActive((s.gyroMode || 'off') !== 'off'); } catch {}
    }

    document.getElementById('fx-vignette').style.display = s.postFX ? 'block' : 'none';
    document.getElementById('hud-perf').style.display = s.showFps ? 'block' : 'none';
    this._renderCrosshairTo(document.getElementById('crosshair'), s, 0);
    this._applyHudLayout();
    this._syncJoystickModeUI();
    this._onResize();
  }

  async _startPtt() {
    if (!this.voice || this.state !== 'playing') return;
    if (this.settings.voiceEnabled === false) {
      this._addFeed('🎙 Voice Chat is muted — enable it in Settings > Audio.', 'warn');
      return;
    }
    if (!this.net || !this.net.isOnline) {
      const now = Date.now();
      if (now - this._lastVoiceOfflineHintAt > 3500) {
        this._lastVoiceOfflineHintAt = now;
        this._addFeed('🎙 Push-To-Talk active (join Online Multiplayer to talk with teammates)', 'warn');
      }
    }
    if (this.settings.haptics) {
      try { window.AndroidBridge?.vibrate?.(16); } catch {}
    }
    await this.voice.startTalk();
    this._renderVoiceHud();
  }

  _stopPtt() {
    this.pttTouchId = null;
    this.pttKeyDown = false;
    if (this.voice && (this.voice.isTalking || this.voice.wantTalk)) {
      this.voice.stopTalk(true);
    }
    this._renderVoiceHud();
  }

  _renderVoiceHud() {
    const btn = document.getElementById('btn-ptt');
    const isMuted = this.settings.voiceEnabled === false;
    const isTalking = Boolean(this.voice && this.voice.isTalking);
    if (btn) {
      btn.classList.toggle('talking', isTalking);
      btn.classList.toggle('muted', isMuted);
      const lbl = btn.querySelector('span');
      if (lbl) lbl.textContent = isMuted ? 'MUTE' : (isTalking ? 'LIVE' : 'TALK');
    }
    const box = document.getElementById('hud-voice-speakers');
    if (!box) return;
    const speakers = this.voice ? this.voice.getActiveSpeakers() : [];
    const pills = [];
    if (isTalking) {
      pills.push(`
        <div class="voice-speaker-pill self">
          <span class="voice-bars"><i></i><i></i><i></i></span>
          <span>🎙 ${this._escHtml(this.settings.playerName)} (YOU)</span>
        </div>
      `);
    }
    for (const sp of speakers) {
      pills.push(`
        <div class="voice-speaker-pill">
          <span class="voice-bars"><i></i><i></i><i></i></span>
          <span>🎙 ${this._escHtml(sp.name)}</span>
        </div>
      `);
    }
    box.innerHTML = pills.join('');
  }

  _toggleHudChat(force = null) {
    const next = force !== null ? Boolean(force) : !this.hudChatOpen;
    if (next && this.state !== 'playing') return;
    this.hudChatOpen = next;
    const box = document.getElementById('hud-chat-box');
    if (box) box.classList.toggle('hidden', !next);
    if (next) {
      this._toggleScoreboard(false);
      this._toggleBag(false);
      document.getElementById('comms-drawer')?.classList.add('hidden');
      this.fireHeld = false;
      this.fireTouchId = null;
      this._resetFloatingJoystick();
      this.lookTouch.active = false;
      this.lookTouch.id = null;
      this._stopPtt();
      this.keys = {};
      document.exitPointerLock?.();
      this._hudChatUnread = 0;
      this._renderHudChat();
      const inp = document.getElementById('input-hud-chat');
      if (inp) setTimeout(() => inp.focus(), 30);
    } else {
      document.getElementById('input-hud-chat')?.blur();
      this._renderHudChat();
    }
  }

  _sendInGameChat(rawText) {
    const text = String(rawText || '').trim().slice(0, 160);
    if (!text) return;
    const now = Date.now();
    this.audio?.playRadioStatic?.();
    this._onInGameChatMsg(this.settings.playerName, text, true, now);
    if (this.net && this.net.isOnline) {
      this.net.send({ t: 'chat', name: this.settings.playerName, text, ts: now });
    }
  }

  _onInGameChatMsg(name, text, mine = false, ts = Date.now()) {
    const cleanText = String(text || '').trim().slice(0, 160);
    if (!cleanText) return;
    const entry = {
      name: String(name || 'SQUAD').slice(0, 16),
      text: cleanText,
      mine: Boolean(mine),
      ts: ts || Date.now()
    };
    this._hudChatMsgs.push(entry);
    if (this._hudChatMsgs.length > 60) this._hudChatMsgs.shift();
    if (!mine && !this.hudChatOpen) {
      this._hudChatUnread = Math.min(99, this._hudChatUnread + 1);
    }
    this._pushHudChatFeedLine(entry);
    this._renderHudChat();
  }

  _pushHudChatFeedLine(entry) {
    const feed = document.getElementById('hud-chat-feed');
    if (!feed) return;
    const row = document.createElement('div');
    row.className = 'hud-chat-feed-line' + (entry.mine ? ' mine' : '');
    row.innerHTML = `<span class="hcf-name">${this._escHtml(entry.name)}:</span>${this._escHtml(entry.text)}`;
    feed.appendChild(row);
    while (feed.children.length > 4) feed.firstChild.remove();
    setTimeout(() => { row.style.opacity = '0'; }, 8500);
    setTimeout(() => { row.remove(); }, 9000);
  }

  _renderHudChat() {
    const badge = document.getElementById('hud-chat-badge');
    if (badge) {
      badge.textContent = String(this._hudChatUnread);
      badge.classList.toggle('hidden', this._hudChatUnread <= 0 || this.hudChatOpen);
    }
    const modeTag = document.getElementById('hud-chat-mode-tag');
    if (modeTag) {
      modeTag.textContent = this.net?.isOnline
        ? `(ROOM ${this.net.roomCode || 'LIVE'} • ${this.net.playerCount}/4)`
        : '(SOLO / LOCAL)';
    }
    const log = document.getElementById('hud-chat-log');
    if (!log) return;
    if (!this._hudChatMsgs.length) {
      log.innerHTML = '<div class="hud-chat-empty">No squad messages yet. Type a message below.</div>';
      return;
    }
    log.innerHTML = this._hudChatMsgs.map((m) => {
      const d = new Date(m.ts || Date.now());
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `<div class="hud-chat-msg${m.mine ? ' mine' : ''}"><span class="hcm-time">${hh}:${mm}</span><span class="hcm-name">${this._escHtml(m.name)}:</span>${this._escHtml(m.text)}</div>`;
    }).join('');
    log.scrollTop = log.scrollHeight;
  }

  // =========================================================================
  // 8-MISSION ENGINE & SOLID PLAYER COLLISION
  // =========================================================================
  _startMission(fromHost = false, netSeed = null) {
    if (!fromHost && this._isGuestInOnlineRoom()) return;
    this.state = 'playing';
    this._hudChatMsgs = [];
    this._hudChatUnread = 0;
    this._toggleHudChat(false);
    const chatFeedEl = document.getElementById('hud-chat-feed');
    if (chatFeedEl) chatFeedEl.innerHTML = '';
    this._showScreen('playing');
    this._resetFloatingJoystick();

    // Generate fresh deterministic seed each match so objectives NEVER spawn on the same fixed path!
    this.matchSeed = (netSeed != null && Number.isFinite(netSeed))
      ? (netSeed >>> 0)
      : (((Date.now() ^ Math.floor(Math.random() * 0x7fffffff) ^ ((this.matchSeed || 0) * 1664525 + 1013904223)) >>> 0) || 1337);

    // Give each online player a unique non-overlapping spawn spot!
    const allIds = [this.net.playerId, ...this.net.peers.keys()].sort();
    const mySlot = Math.max(0, allIds.indexOf(this.net.playerId));
    const isNmo = Boolean(this.world && this.world.isNmoMap);
    const spawnOffsets = isNmo
      ? [[0, 112.0], [-1.5, 113.5], [1.5, 113.5], [0, 115.0]]
      : [[0, 4.2], [-1.3, 5.4], [1.3, 5.4], [0, 6.8]];
    const [sx, sz] = spawnOffsets[mySlot % 4];

    this.player.pos.set(sx, 0, sz);
    this.player.velX = 0;
    this.player.velZ = 0;
    this.player.vy = 0;
    this.player.grounded = true;
    this.player.jumpCooldown = 0;
    this.player.landDip = 0;
    this.player.yaw = 0;
    this.player.pitch = 0;
    this.player.targetYaw = 0;
    this.player.targetPitch = 0;
    this.player.roll = 0;
    this.player.camBobX = 0;
    this.player.camBobY = 0;
    this.player.hp = 100;
    this.player.stamina = 100;
    this.player.exhausted = false;
    this.player.alive = true;
    this.player.kills = 0;
    this.player.headshots = 0;
    this.player.wardensKilled = 0;
    this.player.deaths = 0;
    this.player.score = 0;
    this._toggleScoreboard(false);
    this._closeChatModal();
    let rSlot = 1;
    for (const av of this.remotePlayers.values()) {
      av.stats = { kills: 0, headshots: 0, wardens: 0, deaths: 0, score: 0, ping: 0 };
      const [rx, rz] = spawnOffsets[rSlot % 4];
      const ry = (this.world && typeof this.world.getGroundY === 'function') ? this.world.getGroundY(rx, rz) : 0;
      av.pos.set(rx, ry, rz);
      av.targetPos.set(rx, ry, rz);
      av.group.position.set(rx, ry, rz);
      if (av._netVel) av._netVel.set(0, 0, 0);
      av._netLastTs = 0;
      rSlot++;
    }
    this._lastNetStateSig = '';
    this.netSyncTimer = 99;
    this.player.bloodAlpha = 0;
    this.player.bleeding = false;
    this.player.infected = false;
    this.player.infectionLevel = 0;
    const diff = this._diff;
    this.player.bandages = diff.startBandages ?? 2;
    this.player.pills = diff.startPills ?? 1;
    this.player.backpackLevel = 1;
    this.player.ammoPacks = 0;
    this._toggleBag(false);
    this.player.shoveCooldown = 0;
    this.player.deathTimer = 0;
    this.player.deathThudPlayed = false;
    this.player.pendingGameOver = false;
    this._eyeY = 1.65;

    this.weapons.resetInventory();
    this._updateBagHud();
    this.world.configureForMission(this.selectedMissionId, this.matchSeed);
    this.world.setPowerRestored(false);
    if (isNmo && typeof this.world.resetNmoGates === 'function') {
      this.world.resetNmoGates();
    }

    for (const en of this.enemies.values()) en.dispose();
    this.enemies.clear();
    for (const c of this.corpses) c.dispose();
    this.corpses = [];
    this.weapons.clearBloodPools();

    this.mission = this._makeFreshMissionState(this.selectedMissionId);
    const nmoCfg = isNmo ? NMO_OBJECTIVES[this.selectedMapId] : null;
    if (nmoCfg) {
      this.mission.isNmo = true;
      this.mission.extractTimer = nmoCfg.extractTime;
      this.mission.nmo = {
        mapId: this.selectedMapId,
        stage: 0,
        hasTool1: false,
        parts: 0,
        powerOn: false,
        hasTool2: false,
        breachParts: 0,
        gates: [false, false, false, false]
      };
    }
    const mMeta = MISSIONS.find((x) => x.id === this.mission.id);
    this._syncRoomMeta(true);
    this._applyAllSettings();
    this._syncAiBotCount(true);
    this._refreshWeaponStrip();
    this._updateMissionHud();

    if (this.net.isHost) {
      if (isNmo) {
        // Crowded NMRiH 5-Sector Horde (~60 zombies: dense shambler mobs + sudden runners in every sector!)
        const nmoCrowds = [
          // Sector 1 (z: +78..+108) — immediate crowded street/hallway threat!
          [  0.0,  96.0, 6, 4.4, 0.28],
          [-15.0, 102.0, 4, 3.6, 0.22],
          [ 15.0,  86.0, 5, 3.8, 0.25],
          // Sector 2 (behind Gate 1, z: +30..+70)
          [  0.0,  60.0, 7, 4.8, 0.28],
          [-15.0,  46.0, 4, 3.6, 0.25],
          [ 15.0,  38.0, 4, 3.6, 0.25],
          // Sector 3 (behind Gate 2, z: -18..+22)
          [  0.0,  10.0, 7, 4.8, 0.30],
          [-15.0,  -6.0, 4, 3.8, 0.25],
          [ 15.0,  -8.0, 4, 3.8, 0.30],
          // Sector 4 Deep Blackout (behind Gate 3, z: -70..-26)
          [  0.0, -38.0, 6, 4.8, 0.30],
          [-15.0, -56.0, 4, 3.8, 0.28],
          [ 15.0, -60.0, 4, 3.8, 0.28],
          // Sector 5 Extraction Plaza (behind Gate 4, z: -116..-78)
          [  0.0, -92.0, 6, 5.2, 0.32]
        ];
        for (const [cx, cz, cnt, spr, rc] of nmoCrowds) {
          this._spawnZombieCrowd(cx, cz, cnt, spr, rc);
        }
        // Signature heavy anchors in deep sectors
        this._spawnEnemy('butcher', 0, -14, false);
        this._spawnEnemy('butcher', -12, -62, false);
        this._spawnEnemy('bloater', 12, -96, false);
      } else if (this.mission.id === 'twin_wardens') {
        // 6 Heavy Bosses + crowded shambler/runner mobs across 348m!
        this._spawnEnemy('warden', -26, -4, false);
        this._spawnEnemy('warden', 25, -24, false);
        this._spawnEnemy('butcher', 42, -52, false);
        this._spawnEnemy('warden', -92, -60, false);
        this._spawnEnemy('butcher', 92, 60, false);
        this._spawnEnemy('warden', 0, -152, false);
        const bossCrowds = [
          [  0, -16, 7, 5.2, 0.28],
          [-22,  10, 6, 4.8, 0.25],
          [ 24,  12, 6, 4.8, 0.25],
          [-56, -24, 6, 5.4, 0.28],
          [ 56,  24, 6, 5.4, 0.28],
          [  0, -66, 6, 5.6, 0.30],
          [-96,  42, 6, 5.8, 0.26],
          [ 96, -42, 6, 5.8, 0.26],
          [  0, 118, 5, 5.5, 0.28]
        ];
        for (const [cx, cz, cnt, spr, rc] of bossCrowds) {
          this._spawnZombieCrowd(cx, cz, cnt, spr, rc);
        }
      } else {
        // Crowded NMRiH Street Mobs (~60 zombies: mostly slow shamblers + terrifying sudden runners!)
        const sandboxCrowds = [
          // Inner Town Crossroads & Alleys
          [-11.0, -14.0, 6, 4.4, 0.26],
          [ 12.0, -13.0, 6, 4.4, 0.28],
          [  0.0, -26.0, 7, 4.8, 0.28],
          [-16.0,  18.0, 5, 4.2, 0.24],
          [ 16.0,  18.0, 5, 4.2, 0.26],
          // Mid-Ring Streets & Plazas
          [-34.0, -12.0, 6, 5.0, 0.26],
          [ 34.0,  12.0, 6, 5.0, 0.28],
          [  0.0, -56.0, 6, 5.2, 0.28],
          // Outer Avenues & Forest Outposts
          [-68.0, -26.0, 4, 5.0, 0.25],
          [ 68.0,  26.0, 4, 5.0, 0.25],
          [  0.0,  84.0, 4, 5.2, 0.28],
          [-126.0, -34.0, 3, 5.0, 0.25],
          [ 126.0,  34.0, 3, 5.0, 0.25]
        ];
        for (const [cx, cz, cnt, spr, rc] of sandboxCrowds) {
          this._spawnZombieCrowd(cx, cz, cnt, spr, rc);
        }
      }
      if (!fromHost && this.net.isOnline) {
        this.net.send({
          t: 'start_match',
          mapId: this.selectedMapId,
          difficulty: this.selectedDifficultyId,
          missionId: this.mission.id,
          seed: this.matchSeed,
          m: this.mission
        });
      }
      this._broadcastMissionState();
    }

    const startHeadline = nmoCfg ? `${nmoCfg.mapName} — 7-STAGE MARATHON` : (mMeta?.title || 'MISSION STARTED');
    this._addFeed(`${startHeadline} [${diff.name}] — Watch the shadows!`, 'warn');
  }

  _syncAiBotCount(repositionNearPlayer = false) {
    const wantAi = document.getElementById('chk-ai-fill').checked;
    // Full 4-player tactical squad: dynamically fills up to 4 total operators (1-4 humans + AI bots)!
    const targetBots = wantAi ? Math.max(0, Math.min(MAX_PLAYERS - 1, MAX_PLAYERS - this.net.playerCount)) : 0;

    while (this.aiBots.length > targetBots) this.aiBots.pop().dispose();
    const botNames = ['GHOST-2', 'VIPER-3', 'FROST-4'];
    const botWpns = ['rifle', 'shotgun', 'smg'];
    const spawnOffsets = [[-2.0, 2.6], [2.0, 2.6], [0.0, 4.0]];
    const baseX = this.player ? this.player.pos.x : 0;
    const baseZ = this.player ? this.player.pos.z : (this.world?.isNmoMap ? 112 : 4.2);

    while (this.aiBots.length < targetBots) {
      const idx = this.aiBots.length;
      const bot = new RemotePlayerAvatar(this.scene, this.textures, 'ai_' + idx, botNames[idx], true);
      const [ox, oz] = spawnOffsets[idx] || [0, 3.2];
      bot.pos.set(baseX + ox, 0, baseZ + oz);
      bot.weaponId = botWpns[idx];
      bot.flashlightOn = true;
      bot.botState.mag = bot.weaponId === 'shotgun' ? 6 : 24;
      bot.botState.reloadTimer = 0;
      bot.botState.shoveCd = 0;
      bot.botState.calloutCd = 3 + idx * 2;
      bot.botState.stuckTimer = 0;
      bot.botState.detourTimer = 0;
      bot.botState.detourSign = idx % 2 === 0 ? 1 : -1;
      bot.botState.lastPos = bot.pos.clone();
      this.aiBots.push(bot);
    }
    if (repositionNearPlayer) {
      for (let i = 0; i < this.aiBots.length; i++) {
        const bot = this.aiBots[i];
        const [ox, oz] = spawnOffsets[i] || [0, 3.2];
        bot.alive = true;
        bot.hp = 100;
        bot.botState.path = null;
        bot.pos.set(baseX + ox, 0, baseZ + oz);
        if (this.world) this.world.resolveMovement(bot.pos, bot.pos.x, bot.pos.z, PLAYER_RADIUS);
      }
    }
  }

  // Spawn an authentic NMRiH-style packed zombie crowd (mostly slow shamblers + sudden runners!)
  _spawnZombieCrowd(cx, cz, count = 6, spread = 4.6, runnerChance = null) {
    const diff = this._diff || {};
    const baseRc = runnerChance !== null ? runnerChance : Math.min(0.36, Math.max(0.18, diff.runnerBias ?? 0.25));
    const bound = Math.max(41, (this.world?.worldRadius || 174) - 5);
    const baseAng = Math.random() * Math.PI * 2;
    let runnersSpawned = 0;
    const minRunners = count >= 5 ? 1 : 0;

    for (let i = 0; i < count; i++) {
      const ang = baseAng + i * 2.399963 + (Math.random() - 0.5) * 0.45; // golden-angle organic cluster
      const rad = count <= 1 ? 0 : (0.75 + Math.sqrt((i + 0.5) / count) * spread);
      let ex = cx + Math.cos(ang) * rad;
      let ez = cz + Math.sin(ang) * rad;
      if (this.world?.isNmoMap) {
        ex = Math.max(-52, Math.min(52, ex));
        ez = Math.max(-116, Math.min(114, ez));
      } else {
        ex = Math.max(-bound, Math.min(bound, ex));
        ez = Math.max(-bound, Math.min(bound, ez));
      }

      // Guarantee realistic NMRiH shambler-majority + sudden-runner mix inside every crowd!
      const forceRunnerThis = (i === count - 1 && runnersSpawned < minRunners)
        ? true
        : (Math.random() < baseRc);
      let type = 'stalker';
      if (forceRunnerThis) {
        runnersSpawned++;
        const rr = Math.random();
        if (rr < 0.52) type = 'stalker';        // Classic sudden-sprint regular zombie!
        else if (rr < 0.78) type = 'twitcher';
        else if (rr < 0.90) type = 'screamer';
        else type = 'phantom';
      } else {
        const sr = Math.random();
        if (sr < 0.58) type = 'stalker';        // Core slow shambling walker crowd!
        else if (sr < 0.72) type = 'hazmat';
        else if (sr < 0.82) type = 'bloater';
        else if (sr < 0.91) type = 'crawler';
        else if (sr < 0.97) type = 'screamer';
        else type = 'butcher';
      }
      this._spawnEnemy(type, ex, ez, forceRunnerThis);
    }
  }

  _spawnEnemy(type, x, z, forceRunner = null) {
    let sx = x, sz = z;
    if (this.world && this.world.isBlocked(sx, sz, ENEMY_RADIUS + 0.1)) {
      const clear = this.world.findClearSpotNear ? this.world.findClearSpotNear(sx, sz, ENEMY_RADIUS + 0.08) : null;
      if (clear) {
        sx = clear.x;
        sz = clear.z;
      } else {
        const h = this.world.getHouseAt(sx, sz);
        if (h && h.doorInPos && !this.world.isBlocked(h.doorInPos.x, h.doorInPos.z, ENEMY_RADIUS + 0.08)) {
          sx = h.doorInPos.x; sz = h.doorInPos.z;
        } else if (h && h.doorOutPos) {
          sx = h.doorOutPos.x; sz = h.doorOutPos.z;
        }
      }
    }
    const id = 'e_' + this.enemyIdSeq++;
    const en = new HorrorEnemy(this.scene, this.textures, id, type, sx, sz, this._diff, forceRunner);
    const spawnGy = (this.world && typeof this.world.getGroundY === 'function') ? this.world.getGroundY(sx, sz) : 0;
    const spawnHouse = (this.world && typeof this.world.getHouseAt === 'function') ? Boolean(this.world.getHouseAt(sx, sz)) : false;
    const spawnFloorY = spawnHouse ? Math.max(spawnGy, 0.17) : spawnGy;
    en.pos.y = spawnFloorY;
    en.targetPos.y = spawnFloorY;
    en.group.position.copy(en.pos);
    en.stuckTimer = 0;
    en.stuckStrikes = 0;
    en.indoorStuckTimer = 0;
    en.detourTimer = 0;
    en.detourSide = Math.random() < 0.5 ? 1 : -1;
    this.enemies.set(id, en);
    return en;
  }

  // SMART ZOMBIE HEARING: Gunshots & Screamer shrieks alert nearby infected to investigate & flank!
  _alertEnemiesBySound(pos, radius, sourceId = null) {
    if (!this.net.isHost || !pos) return;
    const r2 = radius * radius;
    for (const en of this.enemies.values()) {
      if (!en.alive) continue;
      const dx = en.pos.x - pos.x;
      const dz = en.pos.z - pos.z;
      if (dx * dx + dz * dz <= r2) {
        en.alertTimer = Math.max(en.alertTimer || 0, 14.0);
        if (!en.investigatePos) en.investigatePos = new THREE.Vector3();
        en.investigatePos.set(pos.x, 0, pos.z);
        if (en.aiState === 'idle') en.aiState = 'investigate';
        if (sourceId && (!en.aggroTimer || en.aggroTimer <= 0)) {
          en.aggroTargetId = sourceId;
          en.aggroTimer = 4.5;
        }
        en.pathTimer = Math.min(en.pathTimer || 0, 0.12);
      }
    }
  }

  // SOLID BODY COLLISION RESOLUTION — Prevents players & squadmates from EVER overlapping!
  _separateFromBodies(pos, myRadius, bodies) {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (!b || !b.alive || b.pos === pos) continue;
      if (Math.abs((pos.y || 0) - (b.pos.y || 0)) > 1.55) continue;
      const dx = pos.x - b.pos.x;
      const dz = pos.z - b.pos.z;
      const minDist = myRadius + (b.radius || PLAYER_RADIUS);
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        const nx = dist > 0.0001 ? dx / dist : Math.cos(i * 2.1 + 0.5);
        const nz = dist > 0.0001 ? dz / dist : Math.sin(i * 2.1 + 0.5);
        const push = minDist - dist + 0.002;
        this.world.resolveMovement(pos, pos.x + nx * push, pos.z + nz * push, myRadius, pos.y);
      }
    }
  }

  _pauseGame() {
    if (this.state !== 'playing') return;
    this._stopPtt();
    this._toggleHudChat(false);
    this._toggleScoreboard(false);
    this._toggleBag(false);
    this.state = 'paused';
    this.fireHeld = false; this.fireTouchId = null;
    this._resetFloatingJoystick();
    this.lookTouch.active = false; this.lookTouch.id = null;
    document.exitPointerLock?.();
    document.getElementById('pause-title').textContent = 'MISSION PAUSED';
    document.getElementById('pause-subtitle').textContent = this.net.isOnline
      ? `Online Room ${this.net.roomCode} (${this.net.playerCount}/4 Players)`
      : 'Solo / AI Squad — Oakhaven Blackout';
    document.getElementById('pause-stats').innerHTML =
      `<div>Kills: <b>${this.player.kills}</b> | Headshots: <b>${this.player.headshots}</b> | Score: <b>${this.player.score}</b> | HP: <b>${Math.ceil(this.player.hp)}</b></div>`
      + this._renderScoreboardTableHtml(true);
    document.getElementById('btn-resume').classList.remove('hidden');
    this._showScreen('paused');
  }

  _resumeGame() {
    document.getElementById('screen-settings')?.classList.add('hidden');
    this.fireHeld = false;
    this.joy.active = false; this.joy.id = null; this.joy.dx = 0; this.joy.dy = 0;
    this.lookTouch.active = false; this.lookTouch.id = null;
    this.state = 'playing';
    this._showScreen('playing');
  }

  _endMatch(victory) {
    this._stopPtt();
    this._toggleHudChat(false);
    this.voice?.clearSpeakers();
    this._toggleScoreboard(false);
    this._toggleBag(false);
    this.state = 'ended';
    document.exitPointerLock?.();
    document.getElementById('pause-title').textContent = victory ? 'MISSION COMPLETE' : 'CONSUMED BY DARKNESS';
    document.getElementById('pause-subtitle').textContent = victory
      ? 'You survived the blackout in Oakhaven!'
      : 'Oakhaven claimed another squad...';
    document.getElementById('pause-stats').innerHTML =
      `<div>Your Kills: <b>${this.player.kills}</b> | Squad Kills: <b>${this.mission.kills}</b> | Score: <b>${this.player.score}</b></div>`
      + this._renderScoreboardTableHtml(true);
    document.getElementById('btn-resume').classList.add('hidden');
    this._showScreen('ended');
  }

  // =========================================================================
  // COMBAT, INTERACTIONS & 8-MISSION PROGRESSION
  // =========================================================================
  _tryFire() {
    if (this.state !== 'playing' || !this.player.alive) return;
    const shot = this.weapons.triggerFire(this.audio);
    if (!shot) return;

    const w = shot.weapon;
    const origin = new THREE.Vector3();
    this.camera.getWorldPosition(origin);
    const baseDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

    const enemyMeshes = [];
    const maxRangeSq = (w.range + 2.5) * (w.range + 2.5);
    for (const en of this.enemies.values()) {
      if (!en.alive) continue;
      const edx = en.pos.x - origin.x, edz = en.pos.z - origin.z;
      if (edx * edx + edz * edz <= maxRangeSq) enemyMeshes.push(...en.hitMeshes);
    }

    let anyHit = false, anyKill = false;
    let lastEnd = origin.clone().addScaledVector(baseDir, Math.min(w.range, 32));
    const wallHitPt = new THREE.Vector3();

    for (let p = 0; p < w.pellets; p++) {
      const dir = baseDir.clone();
      if (shot.spread > 0) {
        dir.x += (Math.random() - 0.5) * shot.spread;
        dir.y += (Math.random() - 0.5) * shot.spread;
        dir.z += (Math.random() - 0.5) * shot.spread;
        dir.normalize();
      }
      // Fast analytical 3D slab raycast against packed Float32Array walls (100x faster than triangle raycast!)
      const wallDist = this.world.raycastWallDistance(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, w.range);
      const hitWall = wallDist < w.range - 0.01;

      this.raycaster.set(origin, dir);
      this.raycaster.far = wallDist;
      const enHits = enemyMeshes.length > 0 ? this.raycaster.intersectObjects(enemyMeshes, false) : [];

      if (enHits.length > 0 && enHits[0].distance < wallDist) {
        const hit = enHits[0];
        lastEnd = hit.point;
        const eid = hit.object.userData.enemyId;
        const isHead = hit.object.userData.hitbox === 'head';
        // NMRiH-style headshot lethality: destroy the brain for instant takedowns, body shots chip & stagger!
        const dmg = Math.round(w.damage * (isHead ? 2.8 : 0.85));
        const heavyGore = isHead || w.id === 'shotgun' || w.id === 'spas12' || w.id === 'sniper' || w.id === 'barrett' || w.id === 'deagle' || w.id === 'revolver' || w.id === 'scar' || w.id === 'fireaxe' || w.id === 'knife';
        const knockForce = w.id === 'barrett' ? 7.6 : (w.id === 'shotgun' || w.id === 'spas12') ? 6.2 : w.id === 'sniper' ? 5.6 : (w.id === 'fireaxe' || w.id === 'deagle' || w.id === 'scar') ? 5.0 : (w.id === 'rifle' || w.id === 'ak47' || w.id === 'm249' || w.id === 'revolver') ? 4.2 : w.id === 'knife' ? 3.2 : 2.8;

        this.weapons.spawnImpact(hit.point, true, dir, heavyGore);
        anyHit = true;

        const en = this.enemies.get(eid);
        if (en && en.alive) {
          // Point-blank gore splatter onto player screen!
          if (hit.distance < 3.4) {
            this.player.bloodAlpha = Math.min(0.65, this.player.bloodAlpha + (heavyGore ? 0.34 : 0.16));
          }
          if (this.net.isHost) {
            // Smart aggro: shot zombie immediately locks onto shooter & alerts pack on Hard/Insane or if Screamer!
            en.aggroTargetId = this.net.clientId || 'local';
            en.aggroTimer = 7.5;
            en.aiState = 'chase';
            en.alertTimer = 18.0;
            if (!en.investigatePos) en.investigatePos = new THREE.Vector3();
            en.investigatePos.copy(this.player.pos);
            if (en.type === 'screamer' || en.type === 'warden' || this._diff.flankAggro >= 0.85) {
              this._alertEnemiesBySound(this.player.pos, this._diff.packAlertRadius, this.net.clientId || 'local');
            }
            if (en.takeDamage(dmg, dir, knockForce, isHead)) {
              anyKill = true;
              this.player.kills++;
              if (isHead) this.player.headshots++;
              if (en.type === 'warden') this.player.wardensKilled++;
              this.player.score += en.type === 'warden' ? 400 : (isHead ? 150 : 100);
              this._broadcastLocalScore();
              if (this.scoreboardOpen) this._renderScoreboard();
              this._onEnemyKilled(en, dir, knockForce, isHead);
            }
          } else {
            en.hitFlash = 0.12;
            this.net.send({ t: 'enemy_hit', enemyId: eid, dmg, dx: dir.x, dz: dir.z, force: knockForce, head: isHead });
          }
        }
      } else if (hitWall) {
        wallHitPt.copy(origin).addScaledVector(dir, wallDist);
        lastEnd = wallHitPt.clone();
        if (w.type === 'gun') this.weapons.spawnImpact(wallHitPt, false);
      }

      if (w.type === 'gun' && (p === 0 || p % 2 === 0)) {
        const muzzleDist = Math.min(0.52, wallDist * 0.45);
        const muzzleStart = origin.clone().addScaledVector(baseDir, muzzleDist);
        muzzleStart.y -= 0.08;
        this.weapons.spawnTracer(muzzleStart, lastEnd);
      }
    }

    // Gunshots echo through the blackout streets and draw zombies within difficulty hearing radius!
    if (w.type === 'gun' && this.net.isHost) {
      const loudMul = (w.id === 'shotgun' || w.id === 'spas12' || w.id === 'sniper' || w.id === 'm249' || w.id === 'revolver') ? 1.25 : 1.0;
      this._alertEnemiesBySound(this.player.pos, (this._diff.hearRadius || 30) * loudMul, this.net.clientId || 'local');
    }

    if (anyHit) {
      this._flashHitmarker(anyKill);
      this.audio.playHitMarker(anyKill);
      this.audio.playGoreSplat(anyKill || w.id === 'shotgun' || w.id === 'sniper');
    }
    if (w.type === 'gun' && this.net.isOnline) {
      this.net.send({
        t: 'shot', x: origin.x, y: origin.y - 0.1, z: origin.z,
        tx: lastEnd.x, ty: lastEnd.y, tz: lastEnd.z, sound: w.sound
      });
    }
  }

  // NMRiH SIGNATURE SHOVE: Staggers zombies in front of you backward & interrupts their arm attacks!
  _tryShove() {
    if (!this.player.alive || this.state !== 'playing') return;
    if (this.player.shoveCooldown > 0) return;
    if (this.player.stamina < 8) {
      this._addFeed('Too exhausted to shove!', 'warn');
      return;
    }

    this.player.shoveCooldown = 0.52;
    this.player.stamina = Math.max(0, this.player.stamina - 16);
    if (this.player.stamina <= 0.5) this.player.exhausted = true;
    this.weapons.triggerShove();

    const fwd = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw)).normalize();
    let hitAny = false;
    for (const en of this.enemies.values()) {
      if (!en.alive) continue;
      const toEn = en.pos.clone().sub(this.player.pos).setY(0);
      const dist = toEn.length();
      if (dist > 2.45 || dist < 0.05) continue;
      const dir = toEn.divideScalar(dist);
      if (dir.dot(fwd) > 0.35 && this.world.hasLineOfSight(this.player.pos.x, this.player.pos.z, en.pos.x, en.pos.z, 1.0)) {
        hitAny = true;
        en.applyShove(dir, 5.6);
        if (!this.net.isHost && this.net.isOnline) {
          this.net.send({ t: 'enemy_shove', enemyId: en.id, dx: dir.x, dz: dir.z });
        }
      }
    }

    this.audio.playShove(hitAny);
    if (hitAny) {
      this.player.shake = Math.max(this.player.shake, 0.24);
      if (this.settings.haptics && window.AndroidBridge && window.AndroidBridge.vibrate) {
        try { window.AndroidBridge.vibrate(40); } catch {}
      }
    }
  }

  // NMRiH SURVIVAL HEAL: Applies Bandage (stops bleeding + heals) or Phalanx Pills (cures infection!)
  _tryUseHeal() {
    if (!this.player.alive || this.state !== 'playing') return;
    if (this.player.bleeding && this.player.bandages > 0) {
      this.player.bandages--;
      this.player.bleeding = false;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 22);
      this.audio.playBandage();
      this._addFeed(`Applied Bandage — Bleeding stopped! (${this.player.bandages} left)`, 'ok');
      return;
    }
    if (this.player.infected && this.player.pills > 0) {
      this.player.pills--;
      this.player.infected = false;
      this.player.infectionLevel = 0;
      this.audio.playBandage();
      this._addFeed(`Took Phalanx Pills — Infection suppressed! (${this.player.pills} left)`, 'ok');
      return;
    }
    if (this.player.hp < this.player.maxHp - 5 && this.player.bandages > 0) {
      this.player.bandages--;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30);
      this.audio.playBandage();
      this._addFeed(`Wrapped Bandage (+30 HP • ${this.player.bandages} left)`, 'ok');
      return;
    }
    if (this.player.bleeding || this.player.infected) {
      this._addFeed('No medical supplies left! Search dark houses for Medkits!', 'warn');
    } else {
      this._addFeed(`Vitals stable (${this.player.bandages} Bandages • ${this.player.pills} Phalanx)`, 'ok');
    }
  }

  _flashHitmarker(kill) {
    const hm = document.getElementById('hitmarker');
    hm.classList.toggle('kill', kill);
    hm.style.opacity = '1';
    clearTimeout(this._hmTimer);
    this._hmTimer = setTimeout(() => { hm.style.opacity = '0'; }, 120);
  }

  // Moves a dead zombie into persistent ragdoll corpses (NEVER vanishes immediately!) + spawns expanding crimson blood pool!
  _transitionToCorpse(en, hitDir = null, knockForce = 3.4, isHeadshot = false) {
    if (!en) return;
    const house = this.world.getHouseAt(en.pos.x, en.pos.z);
    const groundY = typeof this.world.getGroundY === 'function' ? this.world.getGroundY(en.pos.x, en.pos.z) : 0;
    const floorY = house ? Math.max(groundY, 0.17) : groundY;
    if (!Number.isFinite(en.pos.y) || Math.abs(en.pos.y - floorY) > 0.55) {
      en.pos.y = floorY;
      en.group.position.y = floorY;
    }
    if (!en.isRagdoll) en.startRagdoll(hitDir, knockForce, isHeadshot);
    this.enemies.delete(en.id);
    this.corpses.push(en);
    // Keep up to 24 persistent ragdoll corpses on the ground for smooth mobile FPS!
    while (this.corpses.length > 24) {
      const oldest = this.corpses.shift();
      oldest.dispose();
    }
    const poolY = house ? Math.max(groundY, 0.17) + 0.015 : groundY + 0.03;
    this.weapons.spawnBloodPool(en.pos.x, en.pos.z, en.type === 'warden' ? 2.4 : isHeadshot ? 1.85 : 1.45, poolY);
    if (isHeadshot) {
      this.weapons.spawnImpact(new THREE.Vector3(en.pos.x, floorY + 1.55, en.pos.z), true, hitDir, true);
    }
  }

  _onEnemyKilled(en, hitDir = null, knockForce = 3.4, isHeadshot = false) {
    // Transition zombie into persistent ragdoll corpse & broadcast ragdoll death to online teammates!
    this._transitionToCorpse(en, hitDir, knockForce, isHeadshot);
    if (this.net.isOnline && this.net.isHost) {
      this.net.send({
        t: 'enemy_die',
        enemyId: en.id,
        dx: hitDir ? hitDir.x : 0,
        dz: hitDir ? hitDir.z : 1,
        force: knockForce,
        head: isHeadshot
      });
    }

    // BLOATER TOXIC BILE RUPTURE: bursts on death & splashes nearby survivors within 4.0m!
    if (en.type === 'bloater') {
      const distToMe = en.pos.distanceTo(this.player.pos);
      this.audio.playMonsterSound('bloater_pop', distToMe);
      if (this.player.alive && distToMe <= 4.0) {
        const splash = Math.round(16 * (1 - distToMe / 4.4));
        if (splash > 0) {
          this._damagePlayer(splash, false, false);
          this.player.shake = Math.max(this.player.shake || 0, 0.42);
          this._addFeed('☣ BLOATER RUPTURED — Toxic bile splash!', 'warn');
        }
      }
    }

    const m = this.mission;
    m.kills++;
    if (en.type === 'warden' || en.type === 'butcher') {
      m.wardensKilled++;
      if (m.id === 'blackout_protocol') {
        if (m.wardensKilled >= 3) {
          m.stage = 3;
          this._addFeed('ALL 3 HEAVY BOSSES SLAIN! Reach the Radio Watchtower (NW) for extraction!', 'ok');
        } else {
          this._addFeed(`Heavy Boss slain (${m.wardensKilled}/3) — ${3 - m.wardensKilled} still stalking the fog!`, 'warn');
        }
      } else if (m.id === 'twin_wardens') {
        this._addFeed(`Heavy Boss eliminated (${m.wardensKilled}/6)!`, 'ok');
        if (m.wardensKilled >= 6) { m.stage = 99; this._broadcastMissionState(); this._endMatch(true); return; }
      }
    }
    if (m.id === 'house_sweep' && m.kills >= 60) {
      m.stage = 99; this._broadcastMissionState(); this._endMatch(true); return;
    }
    if (m.id === 'cry_of_darkness' && m.kills >= 45 && m.stage === 0) {
      m.stage = 1;
      this._addFeed('45 horrors purged! Fight your way to the Radio Watchtower (NW) & hold extraction!', 'ok');
    }
    if (m.id === 'endless_night' && m.kills >= m.wave * 15) {
      m.wave++;
      this._addFeed(`WAVE ${m.wave} BEGINS — Fresh horrors pour out of the 348m outer woods!`, 'warn');
      if (m.wave % 2 === 0) this._spawnEnemy('warden', 0, -32);
      else this._spawnEnemy('butcher', 24, -22);
      this._spawnEnemy('bloater', -22, 18);
      this._spawnEnemy('phantom', 20, 20);
    }
    this._broadcastMissionState();
    this._updateMissionHud();
  }

  _playNmoGateSfx(kind = 'door') {
    if (kind === 'boltcut') {
      this.audio.playBoltCut();
    } else if (kind === 'c4') {
      this.audio.playC4Explosion();
      this.player.shake = Math.max(this.player.shake, 0.92);
    } else if (kind === 'weld') {
      this.audio.playWeldingSparks();
    } else {
      this.audio.playBlastDoorOpen();
    }
  }

  _getCurrentNmoObjectiveTarget() {
    const m = this.mission;
    if (!m || !m.isNmo || !m.nmo || !this.world || !this.world.isNmoMap) return null;
    const cfg = NMO_OBJECTIVES[m.nmo.mapId || this.selectedMapId];
    if (!cfg) return null;
    const st = m.nmo;
    const pickNearest = (pred) => {
      let best = null, bestD = Infinity;
      const px = this.player ? this.player.pos.x : 0;
      const pz = this.player ? this.player.pos.z : 0;
      for (const p of this.world.pickups) {
        if (!pred(p) || p.collected) continue;
        const d = Math.hypot(p.pos.x - px, p.pos.z - pz);
        if (d < bestD) { bestD = d; best = p; }
      }
      return best;
    };
    if (!st.hasTool1) {
      const pk = pickNearest((p) => p.id === cfg.tool1Id);
      if (pk) return { pos: pk.pos, label: cfg.tool1Name, houseName: pk.houseName, wingLabel: pk.wingLabel };
    }
    if (!st.gates[0]) {
      const inter = this.world.interactables.find((x) => x.id === cfg.gate1Id);
      if (inter) return { pos: inter.pos, label: cfg.gate1Name };
    }
    if (st.parts < cfg.partsNeeded) {
      const pk = pickNearest((p) => p.kind === 'nmo_part');
      if (pk) return { pos: pk.pos, label: `${cfg.partName} (${st.parts}/${cfg.partsNeeded})`, houseName: pk.houseName, wingLabel: pk.wingLabel };
    }
    if (!st.powerOn || !st.gates[1]) {
      const inter = this.world.interactables.find((x) => x.id === cfg.genId);
      if (inter) return { pos: inter.pos, label: cfg.genName };
    }
    if (!st.hasTool2) {
      const pk = pickNearest((p) => p.id === cfg.tool2Id);
      if (pk) return { pos: pk.pos, label: cfg.tool2Name, houseName: pk.houseName, wingLabel: pk.wingLabel };
    }
    if (!st.gates[2]) {
      const inter = this.world.interactables.find((x) => x.id === cfg.gate3Id);
      if (inter) return { pos: inter.pos, label: cfg.gate3Name };
    }
    if ((st.breachParts || 0) < (cfg.breachPartsNeeded || 2)) {
      const pk = pickNearest((p) => p.kind === 'nmo_breach');
      if (pk) return { pos: pk.pos, label: `${cfg.breachPartName} (${st.breachParts || 0}/${cfg.breachPartsNeeded || 2})`, houseName: pk.houseName, wingLabel: pk.wingLabel };
    }
    if (!st.gates[3]) {
      const inter = this.world.interactables.find((x) => x.id === cfg.gate4Id);
      if (inter) return { pos: inter.pos, label: cfg.gate4Name };
    }
    const ext = this.world.interactables.find((x) => x.id === cfg.extractId);
    return ext ? { pos: ext.pos, label: cfg.extractName } : null;
  }

  _onMissionPickupHost(p) {
    const m = this.mission;
    if (m.isNmo && m.nmo) {
      const cfg = NMO_OBJECTIVES[m.nmo.mapId || this.selectedMapId];
      if (p.kind === 'nmo_tool_1') {
        m.nmo.hasTool1 = true;
        m.nmo.stage = Math.max(m.nmo.stage, 1);
        this._addFeed(`Acquired ${cfg.tool1Name}! Push North to ${cfg.gate1Name}!`, 'ok');
      } else if (p.kind === 'nmo_part') {
        m.nmo.parts = Math.min(cfg.partsNeeded, (m.nmo.parts || 0) + 1);
        if (m.nmo.parts >= cfg.partsNeeded) {
          this._addFeed(`All ${cfg.partsNeeded} ${cfg.partName}s recovered! Power up ${cfg.genName}!`, 'ok');
        } else {
          this._addFeed(`${cfg.partName} recovered (${m.nmo.parts}/${cfg.partsNeeded})`, 'ok');
        }
      } else if (p.kind === 'nmo_tool_2') {
        m.nmo.hasTool2 = true;
        this._addFeed(`Acquired ${cfg.tool2Name}! Push North to ${cfg.gate3Name}!`, 'ok');
      } else if (p.kind === 'nmo_breach') {
        const need = cfg.breachPartsNeeded || 2;
        m.nmo.breachParts = Math.min(need, (m.nmo.breachParts || 0) + 1);
        if (m.nmo.breachParts >= need) {
          this._addFeed(`All ${need} ${cfg.breachPartName}s acquired! Breach ${cfg.gate4Name} to reach Extraction!`, 'ok');
        } else {
          this._addFeed(`${cfg.breachPartName} recovered (${m.nmo.breachParts}/${need})`, 'ok');
        }
      }
      this._broadcastMissionState();
      this._updateMissionHud();
      return;
    }

    if (p.kind === 'fuse') {
      m.fuses = Math.min(10, m.fuses + 1);
      if (m.fuses >= 10 && m.stage === 0) {
        m.stage = 1;
        this._addFeed('All 10 Fuse Cells found! Activate the Substation Generator (South)!', 'ok');
      } else {
        this._addFeed(`Fuse Cell recovered (${m.fuses}/10)`, 'ok');
      }
    } else if (p.kind === 'dogtag') {
      m.tags = Math.min(16, m.tags + 1);
      if (m.tags >= 16 && m.stage === 0) {
        m.stage = 1;
        this._addFeed('All 16 Dog Tags recovered! Trigger the Radio Watchtower (NW) & hold 65s!', 'ok');
      } else {
        this._addFeed(`Fallen Operator Dog Tag recovered (${m.tags}/16)`, 'ok');
      }
    } else if (p.kind === 'relic') {
      m.relics = Math.min(16, m.relics + 1);
      this.audio.playMonsterSound('screech', 6);
      this._spawnEnemy(m.relics % 2 === 0 ? 'phantom' : 'bloater', this.player.pos.x + 8, this.player.pos.z + 6);
      if (m.relics === 5 || m.relics === 10 || m.relics === 14) {
        const bossType = m.relics === 5 ? 'butcher' : 'warden';
        this.audio.playMonsterSound(bossType, 12);
        this._spawnEnemy(bossType, this.player.pos.x - 10, this.player.pos.z - 8);
        this._addFeed(`Relic #${m.relics} shattered — A ${bossType.toUpperCase()} emerged from the fog!`, 'warn');
      }
      if (m.relics >= 16) {
        m.stage = 99;
        this._broadcastMissionState();
        this._endMatch(true);
        return;
      }
      this._addFeed(`Cursed Relic shattered (${m.relics}/16) — Something heard that!`, 'warn');
    } else if (p.kind === 'blackbox') {
      m.blackboxes = Math.min(4, (m.blackboxes || 0) + 1);
      if (m.blackboxes >= 4) {
        m.hasBlackBox = true;
        m.stage = 1;
        this._addFeed('All 4 Black-Box Drives recovered! Carry them to the Clinic Terminal (NE)!', 'ok');
      } else {
        this._addFeed(`Black-Box Drive recovered (${m.blackboxes}/4) — Check outer woods & perimeter!`, 'ok');
      }
    }
    this._broadcastMissionState();
    this._updateMissionHud();
  }

  _handleWorldInteract(targetId) {
    const m = this.mission;
    if (m.isNmo && m.nmo) {
      const cfg = NMO_OBJECTIVES[m.nmo.mapId || this.selectedMapId];
      if (!cfg) return;
      if (targetId === 'nmo_gate_1') {
        if (!m.nmo.hasTool1) {
          this._addFeed(`LOCKED! Find ${cfg.tool1Name} first (${cfg.tool1Hint})`, 'warn');
          return;
        }
        if (!m.nmo.gates[0]) {
          m.nmo.gates[0] = true;
          m.nmo.stage = 2;
          this.world.openNmoGate('nmo_gate_1');
          this._playNmoGateSfx(cfg.gate1Sfx);
          if (this.net.isOnline) this.net.send({ t: 'nmo_gate', gateId: 'nmo_gate_1', sfx: cfg.gate1Sfx });
          this._addFeed(`${cfg.gate1Name} OPENED! Sector 2 breached — scavenge ${cfg.partsNeeded}× ${cfg.partName}!`, 'ok');
          this._spawnZombieCrowd(0, 62, 6, 4.4, 0.30);
          this._alertEnemiesBySound(new THREE.Vector3(0, 0, 74), 42, 'gate');
          this._broadcastMissionState();
          this._updateMissionHud();
        }
        return;
      }
      if (targetId === 'nmo_gen') {
        if (m.nmo.parts < cfg.partsNeeded) {
          this._addFeed(`Need ${cfg.partsNeeded}× ${cfg.partName} first (${m.nmo.parts}/${cfg.partsNeeded})`, 'warn');
          return;
        }
        if (!m.nmo.powerOn) {
          m.nmo.powerOn = true;
          m.nmo.gates[1] = true;
          m.nmo.stage = 3;
          m.powerRestored = true;
          this.world.setPowerRestored(true);
          this.world.openNmoGate('nmo_gate_2');
          this.audio.playGeneratorStart();
          this._playNmoGateSfx(cfg.gate2Sfx);
          if (this.net.isOnline) this.net.send({ t: 'nmo_gate', gateId: 'nmo_gate_2', sfx: cfg.gate2Sfx });
          this._addFeed(`POWER RESTORED! ${cfg.gate2Name} opened — find ${cfg.tool2Name} in Sector 3!`, 'ok');
          this._spawnZombieCrowd(0, 12, 7, 4.6, 0.32);
          this._alertEnemiesBySound(new THREE.Vector3(6.8, 0, 50.5), 48, 'gen');
          this._broadcastMissionState();
          this._updateMissionHud();
        }
        return;
      }
      if (targetId === 'nmo_gate_3') {
        if (!m.nmo.hasTool2) {
          this._addFeed(`SEALED! Find ${cfg.tool2Name} first (${cfg.tool2Hint})`, 'warn');
          return;
        }
        if (!m.nmo.gates[2]) {
          m.nmo.gates[2] = true;
          m.nmo.stage = 4;
          this.world.openNmoGate('nmo_gate_3');
          this._playNmoGateSfx(cfg.gate3Sfx);
          if (this.net.isOnline) this.net.send({ t: 'nmo_gate', gateId: 'nmo_gate_3', sfx: cfg.gate3Sfx });
          this.audio.playMonsterSound('butcher', 12);
          this._addFeed(`${cfg.gate3Name} BREACHED! Sector 4 ambush — scavenge ${cfg.breachPartsNeeded}× ${cfg.breachPartName}!`, 'warn');
          this._spawnEnemy('butcher', 0, -40, false);
          this._spawnZombieCrowd(0, -36, 7, 4.8, 0.32);
          this._alertEnemiesBySound(new THREE.Vector3(0, 0, -22), 54, 'breach');
          this._broadcastMissionState();
          this._updateMissionHud();
        }
        return;
      }
      if (targetId === 'nmo_gate_4') {
        const need = cfg.breachPartsNeeded || 2;
        if ((m.nmo.breachParts || 0) < need) {
          this._addFeed(`SEALED! Collect ${need}× ${cfg.breachPartName} in Sector 4 first (${m.nmo.breachParts || 0}/${need})`, 'warn');
          return;
        }
        if (!m.nmo.gates[3]) {
          m.nmo.gates[3] = true;
          m.nmo.stage = 5;
          this.world.openNmoGate('nmo_gate_4');
          this._playNmoGateSfx(cfg.gate4Sfx);
          if (this.net.isOnline) this.net.send({ t: 'nmo_gate', gateId: 'nmo_gate_4', sfx: cfg.gate4Sfx });
          this._addFeed(`${cfg.gate4Name} DESTROYED! Push into Sector 5 & trigger ${cfg.extractName}!`, 'ok');
          this._spawnZombieCrowd(0, -86, 8, 5.0, 0.34);
          this._alertEnemiesBySound(new THREE.Vector3(0, 0, -74), 56, 'breach');
          this._broadcastMissionState();
          this._updateMissionHud();
        }
        return;
      }
      if (targetId === 'nmo_extract') {
        if (!m.extractActive) {
          m.extractActive = true;
          m.extractTimer = cfg.extractTime;
          this.audio.playRadioStatic();
          this.audio.playMonsterSound('warden', 12);
          this._addFeed(`EXTRACTION SIGNALED! ${cfg.extractHoldText} (${Math.ceil(m.extractTimer)}s)`, 'warn');
          // Final NMRiH Extraction Marathon Holdout: Double Wardens + Butcher + crowded undead wave!
          this._spawnEnemy('warden', -5.0, -82, false);
          this._spawnEnemy('warden',  5.0, -84, false);
          this._spawnEnemy('butcher', 0, -88, false);
          this._spawnZombieCrowd(-9.0, -90, 6, 4.6, 0.34);
          this._spawnZombieCrowd( 9.0, -90, 6, 4.6, 0.34);
          this._alertEnemiesBySound(new THREE.Vector3(0, 0, -108), 80, 'extract');
          this._broadcastMissionState();
          this._updateMissionHud();
        }
        return;
      }
    }

    if (targetId === 'generator') {
      if (m.id === 'blackout_protocol' && m.fuses < 10) {
        this._addFeed(`Need 10 Fuse Cells first (${m.fuses}/10)`, 'warn');
        return;
      }
      if (!m.powerRestored) {
        m.powerRestored = true;
        this.world.setPowerRestored(true);
        this.audio.playGeneratorStart();
        if (m.id === 'blackout_protocol') {
          m.stage = 2;
          this._addFeed('Emergency lights sparked on! TWIN WARDENS & THE BUTCHER awakened in the fog!', 'warn');
          if (!m.wardenSpawned) {
            m.wardenSpawned = true;
            this._spawnEnemy('warden', 27, -26);
            this._spawnEnemy('warden', -26, -64);
            this._spawnEnemy('butcher', 0, -44);
            this._spawnEnemy('phantom', 18, -20);
          }
        }
        this._broadcastMissionState();
        this._updateMissionHud();
      }
    } else if (targetId === 'clinic_term' && m.id === 'black_box') {
      if (!m.hasBlackBox) {
        this._addFeed(`Retrieve all 4 Black-Box Drives from the outer districts first (${m.blackboxes || 0}/4)!`, 'warn');
        return;
      }
      if (!m.uploadActive) {
        m.uploadActive = true;
        m.stage = 2;
        m.uploadTimer = 80;
        this.audio.playRadioStatic();
        this.audio.playMonsterSound('warden', 12);
        this._spawnEnemy('warden', 0, -28);
        this._spawnEnemy('butcher', 16, -24);
        this._addFeed('UPLOADING 4 BLACK-BOX DRIVES! Defend the Clinic for 80 seconds!', 'warn');
        this._broadcastMissionState();
        this._updateMissionHud();
      }
    } else if (targetId === 'radio') {
      if (m.id === 'blackout_protocol' && m.stage < 3) {
        this._addFeed(`Slay Heavy Bosses (${m.wardensKilled}/3) before calling extraction!`, 'warn'); return;
      }
      if (m.id === 'lost_squad' && m.tags < 16) {
        this._addFeed(`Recover all 16 Dog Tags first (${m.tags}/16)!`, 'warn'); return;
      }
      if (m.id === 'cry_of_darkness' && m.kills < 45) {
        this._addFeed(`Eliminate 45 entities first (${m.kills}/45)!`, 'warn'); return;
      }
      if (!m.extractActive) {
        m.extractActive = true;
        this.audio.playRadioStatic();
        this._addFeed(`EXTRACTION FLARE FIRED! Hold the tower for ${Math.ceil(m.extractTimer)}s!`, 'warn');
        this._broadcastMissionState();
        this._updateMissionHud();
      }
    }
  }

  _triggerInteract() {
    if (!this.nearestInteract || !this.player.alive) return;
    const item = this.nearestInteract;
    if (item.isPickup) {
      const target = this.world.pickups.find((pk) => pk.id === item.id && pk.active && !pk.collected);
      if (!target) return;

      // 1. Leveled Backpack Upgrade (Lv.2 -> Lv.3 -> Lv.4)
      if (target.kind === 'backpack') {
        const newLv = target.backpackLevel || 2;
        if (newLv <= (this.player.backpackLevel || 1)) {
          this._addFeed(`Already wearing ${this._getBackpackInfo().name} (higher or equal level)!`, 'warn');
          return;
        }
        const p = this.world.markPickupCollected(item.id);
        if (!p) return;
        this.player.backpackLevel = newLv;
        const info = this._getBackpackInfo();
        this.audio.playPickup();
        this._updateBagHud();
        if (this.bagOpen) this._renderBagModal();
        this._addFeed(`🎒 UPGRADED TO ${info.name} (${info.capacity} SLOTS)!`, 'ok');
        this.net.send({ t: 'pickup', pickupId: p.id });
        return;
      }

      // 2. Enforce Backpack Capacity (Mission Key Items always fit in Key Pouch so missions never softlock!)
      if (target.kind === 'weapon' && !this.weapons.unlocked[target.weaponId]) {
        const need = getWeaponBagSlots(target.weaponId);
        if (!this._canFitInBackpack(need)) {
          this.audio.playEmptyClick();
          const used = this._getBackpackUsedSlots();
          const cap = this._getBackpackCapacity();
          this._addFeed(`🎒 BACKPACK FULL (${used}/${cap})! Need ${need} slots for ${target.label} — tap 🎒 BAG to drop gear or find a Lv.2-4 Backpack!`, 'warn');
          this._updateBagHud();
          return;
        }
      } else if (target.kind === 'bandage' || target.kind === 'pills') {
        if (!this._canFitInBackpack(1)) {
          this.audio.playEmptyClick();
          this._addFeed(`🎒 BACKPACK FULL (${this._getBackpackUsedSlots()}/${this._getBackpackCapacity()})! Tap 🎒 BAG to drop items or upgrade your Backpack!`, 'warn');
          this._updateBagHud();
          return;
        }
      } else if (target.kind === 'ammo') {
        // Check if any owned gun needs ammo; if all guns full, store as Reserve Ammo Pack (1 slot) if bag has space!
        let anyNeedsAmmo = false;
        for (const [wid, w] of Object.entries(WEAPONS)) {
          if (w.type === 'gun' && this.weapons.unlocked[wid] && this.weapons.ammo[wid].reserve < w.reserveMax) {
            anyNeedsAmmo = true; break;
          }
        }
        if (!anyNeedsAmmo && !this._canFitInBackpack(1)) {
          this.audio.playEmptyClick();
          this._addFeed(`🎒 BACKPACK FULL (${this._getBackpackUsedSlots()}/${this._getBackpackCapacity()})! Drop an item or upgrade your Backpack!`, 'warn');
          this._updateBagHud();
          return;
        }
      } else if (target.kind === 'medkit') {
        const hurt = this.player.hp < this.player.maxHp - 1 || this.player.bleeding;
        if (!hurt && !this._canFitInBackpack(1)) {
          this.audio.playEmptyClick();
          this._addFeed(`🎒 BACKPACK FULL (${this._getBackpackUsedSlots()}/${this._getBackpackCapacity()})! Drop an item or upgrade your Backpack!`, 'warn');
          this._updateBagHud();
          return;
        }
      }

      const p = this.world.markPickupCollected(item.id);
      if (!p) return;
      this.audio.playPickup();
      if (p.kind === 'weapon') {
        const isNew = this.weapons.unlockWeapon(p.weaponId);
        this._refreshWeaponStrip();
        this._addFeed(isNew ? `Picked up ${p.label} (${getWeaponBagSlots(p.weaponId)} slots)!` : `Refilled ${p.label} ammo!`, 'ok');
      } else if (p.kind === 'ammo') {
        let anyNeedsAmmo = false;
        for (const [wid, w] of Object.entries(WEAPONS)) {
          if (w.type === 'gun' && this.weapons.unlocked[wid] && this.weapons.ammo[wid].reserve < w.reserveMax) {
            anyNeedsAmmo = true; break;
          }
        }
        if (anyNeedsAmmo) {
          this.weapons.refillAllAmmo();
          this._addFeed('Refilled ammo for all carried weapons!', 'ok');
        } else {
          this.player.ammoPacks = (this.player.ammoPacks || 0) + 1;
          this._addFeed('Stored 1 Reserve Ammo Pack in Backpack!', 'ok');
        }
      } else if (p.kind === 'bandage') {
        this.player.bandages++;
        this._addFeed('Picked up 1 Field Bandage!', 'ok');
      } else if (p.kind === 'pills') {
        this.player.pills++;
        this._addFeed('Picked up 1 Phalanx Pills!', 'ok');
      } else if (p.kind === 'medkit') {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 55);
        this.player.bleeding = false;
        let added = [];
        if (this._canFitInBackpack(1)) { this.player.bandages++; added.push('+1 Bandage'); }
        if (this._canFitInBackpack(1)) { this.player.pills++; added.push('+1 Pill'); }
        this.audio.playBandage();
        this._addFeed(`Field Medkit: +55 HP${added.length ? ', ' + added.join(' & ') : ' (Bag full for extra supplies)'}!`, 'ok');
      } else if (this.net.isHost) {
        this._onMissionPickupHost(p);
      }
      this._updateBagHud();
      if (this.bagOpen) this._renderBagModal();
      this.net.send({ t: 'pickup', pickupId: p.id });
    } else {
      if (this.net.isHost) this._handleWorldInteract(item.id);
      else this.net.send({ t: 'interact', targetId: item.id });
    }
  }

  _broadcastMissionState() {
    if (this.net.isOnline && this.net.isHost) this.net.send({ t: 'mission', m: this.mission });
  }

  _getWeaponSvg(id, w) {
    if (id === 'fireaxe') {
      return '<svg class="ws-svg" viewBox="0 0 64 22" fill="currentColor"><rect x="6" y="10" width="44" height="3.2" rx="1.4"/><path d="M44 4h11c2 4 2 10 0 14H45c2-4 1-10-1-14z"/></svg>';
    }
    if (w.type === 'melee') {
      return '<svg class="ws-svg" viewBox="0 0 64 22" fill="currentColor"><rect x="8" y="9.5" width="14" height="4" rx="1.4"/><rect x="21" y="7" width="2.8" height="9" rx="1"/><path d="M24 8.5h26l8 3-10 3.5H24z"/></svg>';
    }
    if (id === 'pistol' || id === 'glock19' || id === 'deagle' || id === 'revolver' || id === 'usp45') {
      return '<svg class="ws-svg" viewBox="0 0 64 20" fill="currentColor"><path d="M16 4h28v5H27l-3 9h-7l3-9h-4z"/><rect x="44" y="5" width="6" height="2.6" rx="0.8"/></svg>';
    }
    if (id === 'shotgun' || id === 'spas12' || id === 'aa12' || id === 'doublebarrel') {
      return '<svg class="ws-svg" viewBox="0 0 64 20" fill="currentColor"><path d="M4 11l12-4h44v3H38v2.5H28V10H18l-4 5H4z"/><rect x="30" y="11" width="15" height="3" rx="1"/></svg>';
    }
    if (id === 'smg' || id === 'mp7' || id === 'ump45' || id === 'vector' || id === 'p90' || id === 'aks74u') {
      return '<svg class="ws-svg" viewBox="0 0 64 20" fill="currentColor"><path d="M8 7h38v5H38l2 7h-5l-2-7H22l-2 6h-5l2-6H8z"/><rect x="46" y="8" width="10" height="2.5" rx="0.8"/></svg>';
    }
    if (id === 'm249' || id === 'rpk' || id === 'm60') {
      return '<svg class="ws-svg" viewBox="0 0 64 20" fill="currentColor"><path d="M3 7h46v5H39v6H29v-6H17l-2 6h-5l2-6H3z"/><rect x="49" y="8" width="12" height="2.8" rx="0.8"/><rect x="20" y="4.5" width="10" height="2" rx="0.6"/></svg>';
    }
    if (id === 'sniper' || id === 'barrett' || id === 'mk14') {
      return '<svg class="ws-svg" viewBox="0 0 64 20" fill="currentColor"><path d="M2 10l12-2.5h48v2.6H34v4h-6v-4H18l-4 5H2z"/><rect x="20" y="3.5" width="18" height="3" rx="1.2"/></svg>';
    }
    // Assault rifles (M4A1, AK-74M, SCAR-H, AUG)
    return '<svg class="ws-svg" viewBox="0 0 64 20" fill="currentColor"><path d="M4 7.5h44v4.5H37l2.5 6.5h-5.2L32 12H20l-2 6h-5l2-6H4z"/><rect x="48" y="8.5" width="12" height="2.4" rx="0.7"/><rect x="22" y="4.5" width="9" height="2.4" rx="0.7"/></svg>';
  }

  _syncHotbarSlots() {
    if (!this._hotbarGuns) this._hotbarGuns = [];
    const ownedGuns = WEAPON_ORDER.filter((id) => this.weapons.unlocked[id] && WEAPONS[id]?.type === 'gun');
    // Prune dropped/unowned guns
    this._hotbarGuns = this._hotbarGuns.filter((id) => ownedGuns.includes(id));
    // Ensure currently equipped gun is always visible in Slot 1 or Slot 2
    const cur = this.weapons.currentId;
    if (cur && WEAPONS[cur]?.type === 'gun' && ownedGuns.includes(cur)) {
      if (!this._hotbarGuns.includes(cur)) {
        if (this._hotbarGuns.length < 2) this._hotbarGuns.push(cur);
        else this._hotbarGuns[0] = cur;
      }
    }
    // Fill up to 2 primary/secondary firearm slots from owned guns
    for (const gid of ownedGuns) {
      if (this._hotbarGuns.length >= 2) break;
      if (!this._hotbarGuns.includes(gid)) this._hotbarGuns.push(gid);
    }
    return { guns: this._hotbarGuns.slice(0, 2), extraCount: Math.max(0, ownedGuns.length - 2) };
  }

  _refreshWeaponStrip() {
    const strip = document.getElementById('weapon-strip');
    if (!strip) return;
    strip.innerHTML = '';

    const { guns, extraCount } = this._syncHotbarSlots();
    // Pick best melee (or currently equipped melee) for Slot 3
    const curW = WEAPONS[this.weapons.currentId];
    let meleeId = (curW && curW.type === 'melee' && this.weapons.unlocked[curW.id])
      ? curW.id
      : (this.weapons.unlocked.fireaxe ? 'fireaxe' : this.weapons.unlocked.machete ? 'machete' : 'knife');
    if (!this.weapons.unlocked[meleeId]) meleeId = null;

    const displayIds = [...guns];
    if (meleeId) displayIds.push(meleeId);

    displayIds.forEach((id, idx) => {
      const w = WEAPONS[id];
      if (!w) return;
      const isMelee = w.type === 'melee';
      const isActive = this.weapons.currentId === id;
      const am = this.weapons.ammo[id] || { mag: 0, reserve: 0 };
      const pct = isMelee ? 100 : Math.round((Math.max(0, am.mag) / Math.max(1, w.magSize || 1)) * 100);
      const lowAmmo = !isMelee && pct <= 25;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wpn-slot' + (isMelee ? ' melee-slot' : '') + (isActive ? ' active' : '') + (lowAmmo ? ' low-ammo' : '');
      btn.dataset.wpnId = id;
      btn.innerHTML = `
        <div class="wpn-slot-top">
          <span class="ws-idx">${idx + 1}</span>
          <span class="ws-name">${w.shortName}</span>
        </div>
        ${this._getWeaponSvg(id, w)}
        ${isMelee ? '' : `
          <div class="ws-ammo-row">
            <span class="ws-mag">${am.mag}</span><span class="ws-sep">/</span><span class="ws-res">${am.reserve}</span>
          </div>
          <div class="ws-mag-bar"><div class="ws-mag-fill" style="width:${pct}%"></div></div>
        `}
      `;

      this._bindMultiTouchTap(btn, () => {
        if (this.weapons.currentId === id) {
          if (!isMelee) this.weapons.startReload(this.audio);
        } else if (this.weapons.equip(id)) {
          this._refreshWeaponStrip();
        }
      });
      strip.appendChild(btn);
    });

    if (extraCount > 0) {
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'wpn-more-btn';
      moreBtn.title = 'Open Backpack to Swap Weapons';
      moreBtn.innerHTML = `+${extraCount}<span>BAG</span>`;
      this._bindMultiTouchTap(moreBtn, () => this._toggleBag());
      strip.appendChild(moreBtn);
    }
  }

  _updateMissionHud() {
    const titleEl = document.getElementById('hud-mission-title');
    const subEl = document.getElementById('hud-mission-sub');
    const m = this.mission;

    if (m.isNmo && m.nmo) {
      const cfg = NMO_OBJECTIVES[m.nmo.mapId || this.selectedMapId];
      if (cfg) {
        const st = m.nmo;
        const tgt = this._getCurrentNmoObjectiveTarget();
        let dirHint = '';
        if (tgt && this.player) {
          const dist = Math.round(Math.hypot(tgt.pos.x - this.player.pos.x, tgt.pos.z - this.player.pos.z));
          const dx = tgt.pos.x - this.player.pos.x;
          const dz = tgt.pos.z - this.player.pos.z;
          const cos = Math.cos(this.player.yaw), sin = Math.sin(this.player.yaw);
          const rx = dx * cos - dz * sin;
          const rz = dx * sin + dz * cos;
          const ang = Math.atan2(rx, -rz);
          const arrow = Math.abs(ang) < 0.45 ? '↑' : Math.abs(ang) > 2.65 ? '↓' : ang > 0 ? (ang < 1.2 ? '↗' : ang < 2.0 ? '→' : '↘') : (ang > -1.2 ? '↖' : ang > -2.0 ? '←' : '↙');
          dirHint = ` • ${arrow} ${dist}m`;
        }
        const needBreach = cfg.breachPartsNeeded || 2;
        const dynLoc = tgt && tgt.houseName ? `${tgt.houseName}${tgt.wingLabel ? ` (${tgt.wingLabel})` : ''}` : null;
        if (!st.hasTool1) {
          titleEl.textContent = `OBJ 1/7: FIND ${cfg.tool1Name}`;
          subEl.textContent = `${dynLoc ? `Search ${dynLoc}` : cfg.tool1Hint}${dirHint}`;
        } else if (!st.gates[0]) {
          titleEl.textContent = `OBJ 1/7: ${cfg.gate1Action}`;
          subEl.textContent = `Head North to ${cfg.gate1Name}${dirHint}`;
        } else if (st.parts < cfg.partsNeeded) {
          titleEl.textContent = `OBJ 2/7: FIND ${cfg.partName}S (${st.parts}/${cfg.partsNeeded})`;
          subEl.textContent = `${dynLoc ? `Search ${dynLoc}` : `Search Sector 2 wings to fuel ${cfg.genName}`}${dirHint}`;
        } else if (!st.powerOn) {
          titleEl.textContent = `OBJ 3/7: ACTIVATE ${cfg.genName}`;
          subEl.textContent = `Restore power to unlock ${cfg.gate2Name}${dirHint}`;
        } else if (!st.hasTool2) {
          titleEl.textContent = `OBJ 4/7: FIND ${cfg.tool2Name}`;
          subEl.textContent = `${dynLoc ? `Search ${dynLoc}` : cfg.tool2Hint}${dirHint}`;
        } else if (!st.gates[2]) {
          titleEl.textContent = `OBJ 4/7: ${cfg.gate3Action}`;
          subEl.textContent = `Breach ${cfg.gate3Name} into Sector 4${dirHint}`;
        } else if ((st.breachParts || 0) < needBreach) {
          titleEl.textContent = `OBJ 5/7: FIND ${cfg.breachPartName}S (${st.breachParts || 0}/${needBreach})`;
          subEl.textContent = `${dynLoc ? `Search ${dynLoc}` : `Scavenge Sector 4 wings to breach ${cfg.gate4Name}`}${dirHint}`;
        } else if (!st.gates[3]) {
          titleEl.textContent = `OBJ 6/7: ${cfg.gate4Action}`;
          subEl.textContent = `Breach ${cfg.gate4Name} to enter Extraction Plaza${dirHint}`;
        } else if (!m.extractActive) {
          titleEl.textContent = `OBJ 7/7: TRIGGER ${cfg.extractName}`;
          subEl.textContent = `Push to Sector 5 Plaza & call extraction!${dirHint}`;
        } else {
          titleEl.textContent = `HOLD EXTRACTION — ${Math.ceil(m.extractTimer)}s`;
          subEl.textContent = `${cfg.extractHoldText}${dirHint}`;
        }
        return;
      }
    }

    if (m.id === 'blackout_protocol') {
      if (m.stage === 0) {
        titleEl.textContent = `CH.1: FIND 10 FUSE CELLS (${m.fuses}/10)`;
        subEl.textContent = 'Search all 51 buildings across 348m & outer woods for fuses and heavy guns';
      } else if (m.stage === 1) {
        titleEl.textContent = 'CH.1: RESTART SUBSTATION GENERATOR (SOUTH)';
        subEl.textContent = 'Head down the narrow south lane to restore emergency lights';
      } else if (m.stage === 2) {
        titleEl.textContent = `CH.1: SLAY HEAVY BOSSES (${m.wardensKilled}/3)`;
        subEl.textContent = 'Eliminate Twin Wardens & The Butcher awakened across the fog!';
      } else if (m.stage === 3) {
        titleEl.textContent = m.extractActive ? `HOLD EXTRACTION — ${Math.ceil(m.extractTimer)}s` : 'CH.1: ACTIVATE RADIO TOWER (NW)';
        subEl.textContent = m.extractActive ? 'Survive the 70s marathon blackout horde at the tower!' : 'Trigger the distress beacon under the blinking red tower';
      }
    } else if (m.id === 'lost_squad') {
      if (m.stage === 0) {
        titleEl.textContent = `CH.2: RECOVER DOG TAGS (${m.tags}/16)`;
        subEl.textContent = 'Explore 51 dark buildings across 348m for Alpha, Bravo & Charlie Squad';
      } else {
        titleEl.textContent = m.extractActive ? `ESCAPE COUNTDOWN — ${Math.ceil(m.extractTimer)}s` : 'CH.2: TRIGGER RADIO TOWER (NW)';
        subEl.textContent = 'Hold the Radio Tower for 65s until extraction arrives!';
      }
    } else if (m.id === 'cursed_totems') {
      titleEl.textContent = `CH.3: DESTROY CURSED RELICS (${m.relics}/16)`;
      subEl.textContent = 'Shatter 16 crimson relics across 348m — expect Butcher & Warden ambushes!';
    } else if (m.id === 'black_box') {
      if (m.stage === 0) {
        titleEl.textContent = `CH.4: RECOVER BLACK-BOX DRIVES (${m.blackboxes || 0}/4)`;
        subEl.textContent = 'Push into outer woods & perimeter buildings to recover all 4 drives';
      } else if (m.stage === 1) {
        titleEl.textContent = 'CH.4: UPLOAD AT CLINIC TERMINAL (NE)';
        subEl.textContent = 'Bring all 4 drives to the glowing green terminal inside the Clinic';
      } else {
        titleEl.textContent = `UPLOADING DATA — ${Math.ceil(m.uploadTimer)}s`;
        subEl.textContent = 'Hold the narrow clinic hallways for 80s until upload finishes!';
      }
    } else if (m.id === 'house_sweep') {
      titleEl.textContent = `CH.5: DISTRICT PURGE (${m.kills}/60)`;
      subEl.textContent = 'Clear 60 horrors (Bloaters, Phantoms, Hazmats & Butchers) across 51 buildings';
    } else if (m.id === 'twin_wardens') {
      titleEl.textContent = `CH.6: HUNT 6 HEAVY BOSSES (${m.wardensKilled}/6)`;
      subEl.textContent = 'Scavenge M60E4, SCAR-H & M82A1 .50 Cal across 348m to slay 4 Wardens & 2 Butchers';
    } else if (m.id === 'cry_of_darkness') {
      titleEl.textContent = m.stage === 0
        ? `CH.7: SURVIVE & PURGE (${m.kills}/45)`
        : (m.extractActive ? `HOLD EXTRACTION — ${Math.ceil(m.extractTimer)}s` : 'CH.7: TRIGGER RADIO TOWER (NW)');
      subEl.textContent = 'Extreme nightmare blackout — listen closely for Phantoms & whispers!';
    } else {
      titleEl.textContent = `CH.8: ENDLESS NIGHT — WAVE ${m.wave}`;
      subEl.textContent = `Hostiles Eliminated: ${m.kills} • 9 Infected Archetypes`;
    }
  }

  _addFeed(text, kind = 'info') {
    const feed = document.getElementById('hud-feed');
    const el = document.createElement('div');
    el.className = 'feed-msg ' + kind;
    el.textContent = text;
    feed.appendChild(el);
    while (feed.children.length > 3) feed.removeChild(feed.firstChild);
    setTimeout(() => { el.remove(); }, 4600);
  }

  // =========================================================================
  // MAIN LOOP — REALISTIC WALKING/RUNNING PHYSICS & SOLID COLLISIONS
  // =========================================================================
  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const isPlaying = this.state === 'playing' && !this.hudEditMode;
    const menuCovered = !isPlaying && (
      this.hudEditMode ||
      this.state === 'paused' ||
      this.state === 'ended' ||
      this.lobbyView === 'multiplayer' ||
      this.lobbyView === 'room' ||
      !document.getElementById('screen-settings')?.classList.contains('hidden') ||
      !document.getElementById('screen-friends')?.classList.contains('hidden')
    );
    const minFrameMs = menuCovered
      ? 120
      : !isPlaying
        ? 66
        : (this.settings.targetFps >= 120 ? 0 : 1000 / this.settings.targetFps);
    const rawDtMs = now - this.lastFrameTime;
    if (minFrameMs > 0 && rawDtMs < minFrameMs * 0.92) return;

    this.lastFrameTime = now;
    const dt = Math.min(0.05, rawDtMs / 1000);
    this.elapsedTime += dt;

    if (isPlaying) {
      this.fpsFrames++;
      this.fpsAccum += rawDtMs;
      if (this.fpsAccum >= 650) {
        this.currentFps = Math.round((this.fpsFrames * 1000) / this.fpsAccum);
        this.fpsFrames = 0; this.fpsAccum = 0;
        this._checkAutoOptimizeFps();
      }
      this._updateGameplay(dt);
      // Update shadow map every 2nd frame on low/medium shadows -> cuts shadow-pass GPU time in half!
      if (this.renderer.shadowMap.enabled) {
        this._shadowFrame = (this._shadowFrame + 1) & 1;
        if (this.settings.shadows === 'high' || this._shadowFrame === 0) {
          this.renderer.shadowMap.needsUpdate = true;
        }
      }
      this.renderer.render(this.scene, this.camera);
    } else if (!menuCovered) {
      if (this.state === 'intro' || this.state === 'menu') this._updateMenuBackdrop(dt);
      this.renderer.render(this.scene, this.camera);
    }
  }

  _checkAutoOptimizeFps() {
    if (!this.settings.autoOptimizeFps || this.state !== 'playing') return;
    const threshold = Math.min(40, this.settings.targetFps * 0.68);
    if (this.currentFps < threshold) {
      this.lowFpsStreak++;
      if (this.lowFpsStreak >= 3) {
        this.lowFpsStreak = 0;
        if (this.settings.remoteLightsMode === 'full') {
          this.settings.remoteLightsMode = 'beams';
          this._addFeed('Auto-FPS Optimizer switched squad lights to Fast Beams', 'ok');
        } else if (this.settings.resolutionScale > 0.52) {
          this.settings.resolutionScale = Math.max(0.50, Math.round((this.settings.resolutionScale - 0.1) * 100) / 100);
          this._onResize();
          this._addFeed(`Auto-FPS Optimizer adjusted resolution to ${Math.round(this.settings.resolutionScale * 100)}%`, 'ok');
        } else if (this.settings.shadows !== 'off') {
          this.settings.shadows = 'off';
          this._applyAllSettings();
          this._addFeed('Auto-FPS Optimizer disabled shadows for max FPS', 'ok');
        } else if (this.settings.particles !== 'off') {
          this.settings.particles = 'off';
          this.world.setParticleQuality('off');
          this._addFeed('Auto-FPS Optimizer disabled rain particles for max FPS', 'ok');
        } else if ((this.settings.drawDistance || 60) > 40) {
          this.settings.drawDistance = Math.max(40, (this.settings.drawDistance || 60) - 10);
          this._applyAllSettings();
          this._addFeed(`Auto-FPS Optimizer tightened draw distance to ${this.settings.drawDistance}m`, 'ok');
        }
      }
    } else {
      this.lowFpsStreak = 0;
    }
  }

  _updateMenuBackdrop(dt) {
    const a = this.elapsedTime * 0.09;
    this.camera.position.set(Math.sin(a) * 16, 4.4 + Math.sin(a * 2) * 0.4, Math.cos(a) * 16);
    this.camera.lookAt(0, 1.5, -5);
    this.weapons.rig.visible = false;
    this.weapons.torchGroup.visible = false;
    this.weapons.flashlight.intensity = 0;
    this.weapons.flashSpill.intensity = 0;
    this.world.update(dt, this.elapsedTime, null, this.camera.position, this.settings.drawDistance);

    if (this.state === 'intro') {
      this.introTimer += dt;
      const lines = [
        'Total blackout in Oakhaven Village. The narrow alleys and houses are completely pitch-black.',
        'Something stalks the dark rooms. Watch your stamina, keep your flashlight steady, and stay with your squad.',
        'Scavenge guns inside the cramped houses and survive 8 terrifying blackout missions.'
      ];
      document.getElementById('intro-caption').textContent = lines[Math.min(lines.length - 1, Math.floor(this.introTimer / 3.4))];
    }
  }

  _updateGameplay(dt) {
    const showRig = this.player.alive || this.player.deathTimer < 0.28;
    this.weapons.rig.visible = showRig;
    this.weapons.torchGroup.visible = showRig && this.weapons.currentId === 'knife';

    // 1. ULTRA-SMOOTH MOVEMENT, GYROSCOPE & LOOK DAMPING, STRIDE HEADBOB & NMRiH SURVIVAL VITALS
    if (this.player.alive) {
      if (this.player.shoveCooldown > 0) this.player.shoveCooldown = Math.max(0, this.player.shoveCooldown - dt);

      // Hardware / Web Gyroscope Aiming (feeds smoothly into targetYaw & targetPitch!)
      this._applyGyroAim();

      // Silky-smooth look interpolation (eliminates touch-digitizer & gyro step jitter with zero noticeable lag!)
      const lookK = 1 - Math.exp(-36 * dt);
      this.player.yaw += (this.player.targetYaw - this.player.yaw) * lookK;
      this.player.pitch += (this.player.targetPitch - this.player.pitch) * lookK;

      // Smooth radial deadzone & gentle precision curve on touch thumbstick
      let jx = this.joy.dx;
      let jy = this.joy.dy;
      const jMag = Math.hypot(jx, jy);
      if (jMag > 0.06) {
        const remapped = Math.min(1, (jMag - 0.06) / 0.94);
        const curved = remapped * (0.45 + 0.55 * remapped); // ultra-smooth slow creeping + crisp full walk!
        jx = (jx / jMag) * curved;
        jy = (jy / jMag) * curved;
      } else {
        jx = 0; jy = 0;
      }

      let mx = jx;
      let my = jy;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) my -= 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) my += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) mx -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) mx += 1;

      const inputMag = Math.hypot(mx, my);
      if (inputMag > 1) { mx /= inputMag; my /= inputMag; }

      // Realistic NMRiH sprint & stamina rules: slower when bleeding/exhausted!
      const movingForward = my < -0.25;
      const wantSprint = (this.player.sprinting || this.keys['ShiftLeft'] || this.joy.dy < -0.88) && movingForward && !this.player.crouching && !this.weapons.ads;
      if (this.player.exhausted && this.player.stamina >= 24) this.player.exhausted = false;
      const canSprint = wantSprint && !this.player.exhausted && this.player.stamina > 1 && inputMag > 0.25;

      if (canSprint) {
        this.player.stamina = Math.max(0, this.player.stamina - dt * 21);
        if (this.player.stamina <= 0.5) this.player.exhausted = true;
      } else {
        this.player.stamina = Math.min(100, this.player.stamina + dt * (inputMag < 0.1 ? 18 : 11));
      }

      // NMRiH Bleeding & Infection survival ticks (balanced fair drain rates)
      if (this.player.bleeding) {
        this.player.hp = Math.max(1, this.player.hp - dt * 0.9);
        if (Math.random() < dt * 0.75) this.player.bloodAlpha = Math.max(this.player.bloodAlpha, 0.22);
      }
      if (this.player.infected) {
        this.player.infectionLevel = Math.min(1, this.player.infectionLevel + dt * 0.011);
        if (this.player.infectionLevel > 0.5) {
          this.player.hp = Math.max(1, this.player.hp - dt * (0.7 + this.player.infectionLevel * 1.1));
        }
      }

      // Heavy breathing sound when stamina is low
      if (this.player.stamina < 32) {
        this.player.breathTimer -= dt;
        if (this.player.breathTimer <= 0) {
          this.player.breathTimer = 0.85 + (this.player.stamina / 32) * 0.45;
          this.audio.playBreath(1 - this.player.stamina / 38);
        }
      }

      // Grounded walking/running speeds (slower strafing & backpedaling)
      const dirPenalty = my > 0.2 ? 0.74 : (Math.abs(mx) > 0.5 && my > -0.2 ? 0.84 : 1.0);
      const targetSpeed = (this.player.crouching ? 2.2 : canSprint ? 5.85 : 3.6) * dirPenalty * Math.min(1, inputMag);

      const sinY = Math.sin(this.player.yaw);
      const cosY = Math.cos(this.player.yaw);
      const targetVx = inputMag > 0.02 ? ((mx / Math.max(inputMag, 0.001)) * cosY + (my / Math.max(inputMag, 0.001)) * sinY) * targetSpeed : 0;
      const targetVz = inputMag > 0.02 ? (-(mx / Math.max(inputMag, 0.001)) * sinY + (my / Math.max(inputMag, 0.001)) * cosY) * targetSpeed : 0;

      // Silky-smooth critically damped velocity blending (responsive start, subtle air control while jumping!)
      const accel = this.player.grounded
        ? (inputMag > 0.02 ? (canSprint ? 10.5 : 14.5) : 12.0)
        : 4.5;
      const blend = 1 - Math.exp(-accel * dt);
      this.player.velX += (targetVx - this.player.velX) * blend;
      this.player.velZ += (targetVz - this.player.velZ) * blend;

      const prevX = this.player.pos.x;
      const prevZ = this.player.pos.z;
      // Pass current foot elevation (player.pos.y) so jumping clears crates, cars, tables, barriers & ledges!
      this.world.resolveMovement(this.player.pos, prevX + this.player.velX * dt, prevZ + this.player.velZ * dt, PLAYER_RADIUS, this.player.pos.y);

      // SOLID COLLISION SEPARATION (Player has full right-of-way over AI bots — bots yield smoothly instead of blocking!)
      const solidBodies = this._solidBodies;
      solidBodies.length = 0;
      for (const p of this.remotePlayers.values()) {
        if (p.alive) solidBodies.push({ pos: p.pos, alive: true, radius: PLAYER_RADIUS });
      }
      for (const e of this.enemies.values()) {
        if (e.alive) solidBodies.push({ pos: e.pos, alive: true, radius: ENEMY_RADIUS });
      }
      this._separateFromBodies(this.player.pos, PLAYER_RADIUS, solidBodies);

      // Gently nudge any AI bot aside if the player brushes past them in a narrow hallway or doorway!
      const minBotSep = PLAYER_RADIUS * 2.15;
      for (let i = 0; i < this.aiBots.length; i++) {
        const b = this.aiBots[i];
        if (!b.alive) continue;
        const bx = b.pos.x - this.player.pos.x;
        const bz = b.pos.z - this.player.pos.z;
        const dSq = bx * bx + bz * bz;
        if (dSq < minBotSep * minBotSep) {
          const d = Math.sqrt(dSq);
          // Prefer lateral sidestep relative to player's facing direction so bot clears the corridor cleanly!
          const rightX = Math.cos(this.player.yaw);
          const rightZ = -Math.sin(this.player.yaw);
          const sideSign = (bx * rightX + bz * rightZ) >= 0 ? 1 : -1;
          let nx = d > 0.02 ? bx / d : rightX * sideSign;
          let nz = d > 0.02 ? bz / d : rightZ * sideSign;
          nx = nx * 0.55 + rightX * sideSign * 0.45;
          nz = nz * 0.55 + rightZ * sideSign * 0.45;
          const nLen = Math.hypot(nx, nz) || 1;
          const push = (minBotSep - d) + 0.08;
          this.world.resolveMovement(b.pos, b.pos.x + (nx / nLen) * push, b.pos.z + (nz / nLen) * push, PLAYER_RADIUS);
        }
      }

      // Vertical Jump, Gravity, 3D Jump-On-Objects & Multi-Level Ground Elevation (Crates, Cars, Tables, Canals & Subways!)
      const house = this.world.getHouseAt(this.player.pos.x, this.player.pos.z);
      const supportY = typeof this.world.getSupportY === 'function'
        ? this.world.getSupportY(this.player.pos.x, this.player.pos.z, this.player.pos.y, PLAYER_RADIUS * 0.85)
        : (typeof this.world.getGroundY === 'function' ? this.world.getGroundY(this.player.pos.x, this.player.pos.z) : 0);
      const groundY = supportY;
      this.player.jumpCooldown = Math.max(0, (this.player.jumpCooldown || 0) - dt);
      if (this.player.grounded) {
        const dyG = supportY - this.player.pos.y;
        if (dyG >= -0.34 && dyG <= 0.34) {
          // Smoothly hug sloped ramps & tiny curbs (<= 0.34m) without snapping!
          this.player.pos.y += dyG * (1 - Math.exp(-22 * dt));
        } else if (dyG < -0.34) {
          // Stepped off the edge of a crate, car, table, or ledge -> fall naturally under gravity!
          this.player.grounded = false;
        } else {
          // Higher floor/ledge (> 0.34m above feet) -> NEVER teleport up! Must jump or take a ramp!
          this.player.pos.x = prevX;
          this.player.pos.z = prevZ;
          this.player.velX = 0;
          this.player.velZ = 0;
        }
      }
      if (!this.player.grounded || this.player.vy !== 0) {
        this.player.vy -= 21.0 * dt;
        this.player.pos.y += this.player.vy * dt;
        const landY = typeof this.world.getSupportY === 'function'
          ? this.world.getSupportY(this.player.pos.x, this.player.pos.z, this.player.pos.y, PLAYER_RADIUS * 0.85)
          : supportY;
        if (this.player.pos.y <= landY && this.player.vy <= 0) {
          const impact = Math.min(1, Math.abs(this.player.vy) / 8.0);
          this.player.pos.y = landY;
          this.player.vy = 0;
          this.player.grounded = true;
          this.player.landDip = -0.08 * impact;
          this.audio.playLand(Boolean(house) || landY !== 0, impact);
        }
      }
      this.player.landDip = (this.player.landDip || 0) * Math.exp(-14 * dt);

      const actualMove = Math.hypot(this.player.pos.x - prevX, this.player.pos.z - prevZ);
      const rawSpeed = actualMove / Math.max(dt, 0.001);
      this._smoothActualSpeed = (this._smoothActualSpeed || 0) + (rawSpeed - (this._smoothActualSpeed || 0)) * (1 - Math.exp(-12 * dt));
      const actualSpeed = this._smoothActualSpeed;

      // Sync realistic stride phase & footstep impact audio directly to actual walked distance (grounded only!)
      if (this.player.grounded && actualSpeed > 0.35) {
        const strideFreq = canSprint ? 1.95 : this.player.crouching ? 2.4 : 2.15;
        this.player.stepPhase += actualMove * strideFreq;
        const cycle = Math.floor(this.player.stepPhase / Math.PI);
        if (cycle !== this.player.lastStepCycle) {
          this.player.lastStepCycle = cycle;
          this.audio.playFootstep(Boolean(house) || groundY < -0.5, canSprint);
        }
      }

      // Location readout (cached — zero 60Hz DOM textContent mutations!)
      const zoneLabel = typeof this.world.getZoneLabelAt === 'function' ? this.world.getZoneLabelAt(this.player.pos.x, this.player.pos.z) : null;
      let nextLoc;
      if (house) {
        nextLoc = `${house.name} — ${house.hasLight ? 'FLICKERING POWER' : 'NO LIGHTS'}`;
      } else if (zoneLabel) {
        nextLoc = zoneLabel;
      } else {
        const curMap = MAPS.find((m) => m.id === this.selectedMapId) || MAPS[0];
        nextLoc = this.mission.powerRestored ? `${curMap.name} — EMERGENCY POWER` : curMap.banner;
      }
      if (nextLoc !== this._lastLocText) {
        this._lastLocText = nextLoc;
        const locEl = this._locEl || (this._locEl = document.getElementById('hud-location'));
        if (locEl) locEl.textContent = nextLoc;
      }

      if (this.fireHeld && this.weapons.currentWeapon.auto) this._tryFire();

      // Silky C-infinity Figure-8 Headbob + Gentle Athletic Roll (ZERO running camera/gun shake!)
      const bobIntensity = this.player.grounded ? Math.min(1, actualSpeed / 4.4) * (this.weapons.ads ? 0.18 : 1.0) : 0;
      const smoothVert = (1 - Math.cos(this.player.stepPhase * 2)) * 0.5;
      const targetBobY = -smoothVert * (canSprint ? 0.032 : 0.020) * bobIntensity;
      const targetBobX = Math.cos(this.player.stepPhase) * (canSprint ? 0.013 : 0.008) * bobIntensity;
      const bobSmooth = 1 - Math.exp(-11 * dt);
      this.player.camBobX += (targetBobX - this.player.camBobX) * bobSmooth;
      this.player.camBobY += (targetBobY - this.player.camBobY) * bobSmooth;

      const targetRoll = -mx * 0.012 + Math.cos(this.player.stepPhase) * (canSprint ? 0.007 : 0.003) * bobIntensity;
      this.player.roll += (targetRoll - this.player.roll) * (1 - Math.exp(-10 * dt));

      // Brief impact camera shake when hit
      this.player.shake = Math.max(0, this.player.shake - dt * 3.5);
      const shakeX = this.player.shake > 0 ? (Math.random() - 0.5) * this.player.shake * 0.07 : 0;
      const shakeY = this.player.shake > 0 ? (Math.random() - 0.5) * this.player.shake * 0.07 : 0;

      const baseEyeY = this.player.crouching ? 1.12 : 1.65;
      const smoothEyeY = (this._eyeY ?? baseEyeY) + (baseEyeY - (this._eyeY ?? baseEyeY)) * (1 - Math.exp(-12 * dt));
      this._eyeY = smoothEyeY;

      this.camera.position.set(
        this.player.pos.x + cosY * this.player.camBobX + shakeX,
        this.player.pos.y + smoothEyeY + this.player.camBobY + this.player.landDip + shakeY,
        this.player.pos.z - sinY * this.player.camBobX
      );
      this.camera.rotation.set(
        this.player.pitch + this.weapons.recoilPitch * 0.45 + this.weapons.cameraKick * 0.5,
        this.player.yaw + this.weapons.recoilYaw * 0.25,
        this.player.roll + this.weapons.recoilRoll * 0.2
      );

      // Horror tension, close-range ambush jump-scare & dread vignette (zero per-frame Vector3 GC!)
      this._jumpScareCd = Math.max(0, (this._jumpScareCd || 0) - dt);
      let nearestEnemy = 999, wardenNear = 0;
      const camFwd = this._camFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion).setY(0).normalize();
      for (const en of this.enemies.values()) {
        if (!en.alive) continue;
        const d = en.pos.distanceTo(this.player.pos);
        if (d < nearestEnemy) nearestEnemy = d;
        if (en.type === 'warden' && d < 22) wardenNear = Math.max(wardenNear, 1 - d / 22);
        if ((en.type === 'twitcher' || en.type === 'screamer') && d < 13) {
          wardenNear = Math.max(wardenNear, (1 - d / 13) * 0.75);
        }
        // Sudden spine-chilling scare / ambush stinger when a lurking zombie appears up close in your beam!
        if (!en.spottedByPlayer && d < 10.0 && d > 1.2) {
          const toEn = this._tmpV1.subVectors(en.pos, this.player.pos).setY(0).normalize();
          if (toEn.dot(camFwd) > 0.76 && this.world.hasLineOfSight(this.player.pos.x, this.player.pos.z, en.pos.x, en.pos.z, 1.2)) {
            en.spottedByPlayer = true;
            if (d < 5.5 && this._jumpScareCd <= 0) {
              this._jumpScareCd = 16.0;
              this.audio.playJumpScare();
              this.player.shake = Math.max(this.player.shake, 0.42);
            } else if (this.weapons.flashlightOn) {
              this.audio.playScareStinger();
              this.player.shake = Math.max(this.player.shake, 0.28);
            }
            this.audio.playMonsterSound(en.type === 'screamer' ? 'screech' : en.type === 'warden' ? 'warden' : 'growl', d);
          }
        }
      }
      const horrorInterf = Math.max(wardenNear, nearestEnemy < 12 ? (1 - nearestEnemy / 12) * 0.68 : 0);

      // Dynamic oppressive dread vignette tightening when stalked or inside a pitch-black room/underground!
      if (this.settings.postFX !== false) {
        const vig = this._vigEl || (this._vigEl = document.getElementById('fx-vignette'));
        if (vig) {
          const dread = Math.max(horrorInterf, (house && !house.hasLight) || groundY < -1.0 ? 0.34 : 0);
          const pulse = dread > 0.25 ? Math.sin(this.elapsedTime * (3.5 + dread * 5.0)) * 0.06 * dread : 0;
          const vOp = Math.min(1.0, 0.76 + dread * 0.24 + pulse).toFixed(2);
          if (vOp !== this._lastVigOp) { this._lastVigOp = vOp; vig.style.opacity = vOp; }
        }
      }

      this.weapons.update(dt, this.elapsedTime, actualSpeed, canSprint, this.settings.fov, horrorInterf, this.player.stepPhase, this.world);
      this.audio.updateHorrorTension(dt, nearestEnemy, this.player.hp, Boolean(house));
    } else {
      // Realistic first-person body collapse & fall down to the ground!
      this.player.deathTimer += dt;
      const dur = 0.92;
      const t = Math.min(1, this.player.deathTimer / dur);

      // Accelerating gravity drop (0 -> 0.72) followed by subtle floor impact bounce (0.72 -> 1.0)
      let dropEase;
      if (t < 0.72) {
        const u = t / 0.72;
        dropEase = u * u * 1.0;
      } else {
        const b = (t - 0.72) / 0.28;
        dropEase = 1.0 - Math.sin(b * Math.PI) * 0.075 * (1 - b * 0.45);
      }

      // Heavy floor impact thud + camera jolt + haptics at ground contact
      if (t >= 0.72 && !this.player.deathThudPlayed) {
        this.player.deathThudPlayed = true;
        const house = this.world.getHouseAt(this.player.pos.x, this.player.pos.z);
        this.audio.playLand(Boolean(house), 1.45);
        this.player.shake = Math.max(this.player.shake, 0.52);
        if (this.settings.haptics && window.AndroidBridge && window.AndroidBridge.vibrate) {
          try { window.AndroidBridge.vibrate(95); } catch {}
        }
      }

      // Subtle collapsing stumble slide resolved safely against walls (zero clipping!)
      if (t < 0.78) {
        const slideMul = (1 - t / 0.78) * dt;
        this.world.resolveMovement(
          this.player.pos,
          this.player.pos.x + (this.player.deathSlideX || 0) * slideMul,
          this.player.pos.z + (this.player.deathSlideZ || 0) * slideMul,
          PLAYER_RADIUS
        );
      }

      // Drop camera from standing/jumping eye height down to actual surface level (+0.22m) and roll sideways (~78°)
      const deathGroundY = typeof this.world.getSupportY === 'function'
        ? this.world.getSupportY(this.player.pos.x, this.player.pos.z, this.player.pos.y, PLAYER_RADIUS * 0.8)
        : (typeof this.world.getGroundY === 'function' ? this.world.getGroundY(this.player.pos.x, this.player.pos.z) : 0);
      const floorY = deathGroundY + 0.22;
      const curY = this.player.deathStartY + (floorY - this.player.deathStartY) * dropEase;
      const rollEase = Math.min(1, Math.pow(t, 1.45));
      const targetRoll = this.player.deathRollDir * 1.36;
      const curRoll = this.player.deathStartRoll + (targetRoll - this.player.deathStartRoll) * rollEase;
      const curPitch = this.player.deathStartPitch + (0.16 - this.player.deathStartPitch) * Math.min(1, t * 1.15);

      this.player.shake = Math.max(0, this.player.shake - dt * 2.8);
      const sx = this.player.shake > 0 ? (Math.random() - 0.5) * this.player.shake * 0.07 : 0;
      const sy = this.player.shake > 0 ? (Math.random() - 0.5) * this.player.shake * 0.07 : 0;

      this.player.pos.y = Math.max(deathGroundY, this.player.pos.y - dt * 6.0);
      this.player.roll = curRoll;
      this.player.pitch = curPitch;
      this.player.bloodAlpha = Math.max(this.player.bloodAlpha, 0.55 + 0.25 * Math.min(1, dropEase));

      this.camera.position.set(this.player.pos.x + sx, Math.max(deathGroundY + 0.18, curY + sy), this.player.pos.z);
      this.camera.rotation.set(curPitch, this.player.yaw, curRoll);

      // Keep flashlight softly shining sideways along the ground from the fallen character
      this.weapons.update(dt, this.elapsedTime, 0, false, this.settings.fov, 0.45, this.player.stepPhase, this.world);

      this.player.respawnTimer -= dt;
      if (this.player.respawnTimer <= 0) {
        if (this.player.pendingGameOver) {
          this.player.pendingGameOver = false;
          this._endMatch(false);
          return;
        }
        this.player.alive = true;
        this.player.hp = 100;
        this.player.stamina = 100;
        this.player.exhausted = false;
        if (this.world.isNmoMap) {
          const g = (this.mission.nmo && this.mission.nmo.gates) || [false, false, false, false];
          const cpZ = g[3] ? -78 : g[2] ? -26 : g[1] ? 22 : g[0] ? 70 : 112;
          const cpNum = g[3] ? 5 : g[2] ? 4 : g[1] ? 3 : g[0] ? 2 : 1;
          this.player.pos.set(0, 0, cpZ);
          this.player.yaw = 0;
          this._addFeed(`Respawned at Sector ${cpNum} Checkpoint!`, 'ok');
        } else {
          this.player.pos.set(0, 0, 5.5);
          this._addFeed('Respawned at Village Alley!', 'ok');
        }
        this.player.velX = 0;
        this.player.velZ = 0;
        this.player.vy = 0;
        this.player.grounded = true;
        this.player.landDip = 0;
        this.player.roll = 0;
        this.player.pitch = 0;
        this.player.targetPitch = 0;
        this.player.deathTimer = 0;
        this.player.deathThudPlayed = false;
        this._eyeY = 1.65;
        this.weapons.rig.visible = true;
      }
    }

    this.world.update(dt, this.elapsedTime, this.audio, this.player.pos, this.settings.drawDistance);

    for (const av of this.remotePlayers.values()) {
      av.update(dt, this.settings, av.pos.distanceTo(this.player.pos), this.world);
    }

    this._updateAiSquad(dt);
    this._updateEnemies(dt);
    // Update persistent dead zombie ragdoll physics (bodies stay on floor & cull beyond draw distance!)
    const corpseMaxVis = (this.settings.drawDistance || 60) + 6;
    for (let i = 0; i < this.corpses.length; i++) {
      const c = this.corpses[i];
      c.updateVisual(dt, this.elapsedTime, this.world, c.pos.distanceTo(this.player.pos), corpseMaxVis);
    }
    this._updateNearbyInteractable();
    this._updateNetworkSync(dt);
    this._updateHudUI(dt);
  }

  _updateAiSquad(dt) {
    // True Three.js forward/right basis vectors from player's camera yaw -> bots ALWAYS form behind/flanks, NEVER in front!
    const pFwdX = -Math.sin(this.player.yaw);
    const pFwdZ = -Math.cos(this.player.yaw);
    const pRightX = Math.cos(this.player.yaw);
    const pRightZ = -Math.sin(this.player.yaw);
    const pSpeed = Math.hypot(this.player.velX || 0, this.player.velZ || 0);
    const pMoveX = pSpeed > 0.35 ? this.player.velX / pSpeed : pFwdX;
    const pMoveZ = pSpeed > 0.35 ? this.player.velZ / pSpeed : pFwdZ;
    const playerHouse = this.world.getHouseAt(this.player.pos.x, this.player.pos.z);

    // Tactical Rear-Wedge & Overwatch offsets: [sideRight, behindBack]
    const formSlots = [
      [-2.8, 2.7],  // Bot 0: Rear-Left Flank
      [ 2.8, 2.7],  // Bot 1: Rear-Right Flank
      [ 0.0, 4.4]   // Bot 2: Rear Overwatch
    ];

    for (let i = 0; i < this.aiBots.length; i++) {
      const bot = this.aiBots[i];
      const bs = bot.botState;
      if (!bot.alive) {
        bs.respawnTimer = (bs.respawnTimer || 0) - dt;
        bot.update(dt, this.settings, bot.pos.distanceTo(this.player.pos), this.world);
        if (bs.respawnTimer <= 0) {
          bot.alive = true;
          bot.hp = 100;
          bs.mag = bot.weaponId === 'shotgun' ? 6 : 24;
          bs.reloadTimer = 0;
          bs.path = null;
          const [sOff, bOff] = formSlots[i % formSlots.length];
          const rx = this.player.pos.x + pRightX * sOff - pFwdX * bOff;
          const rz = this.player.pos.z + pRightZ * sOff - pFwdZ * bOff;
          const clearSpot = this.world.findClearSpotNear ? this.world.findClearSpotNear(rx, rz, PLAYER_RADIUS + 0.1) : null;
          bot.pos.set(clearSpot ? clearSpot.x : rx, 0, clearSpot ? clearSpot.z : rz);
          this.world.resolveMovement(bot.pos, bot.pos.x, bot.pos.z, PLAYER_RADIUS);
          this._addFeed(`${bot.name} regrouped with the squad!`, 'ok');
        }
        continue;
      }

      if (bs.shoveCd > 0) bs.shoveCd = Math.max(0, bs.shoveCd - dt);
      if (bs.calloutCd > 0) bs.calloutCd = Math.max(0, bs.calloutCd - dt);
      if (bs.reloadTimer > 0) {
        bs.reloadTimer = Math.max(0, bs.reloadTimer - dt);
        if (bs.reloadTimer === 0) bs.mag = bot.weaponId === 'shotgun' ? 6 : 24;
      }

      // Slowly bandage back up when out of immediate melee danger
      if (bot.hp < 100) {
        bs.healDelay = Math.max(0, (bs.healDelay || 0) - dt);
        if (bs.healDelay <= 0) bot.hp = Math.min(100, bot.hp + dt * 4.5);
      }

      // 1. SMART THREAT-PRIORITY TARGETING (Saves player FIRST, prioritizes runners & Wardens, strict LOS!)
      let targetEnemy = null, bestDist = 25, bestScore = 999;
      let nearestCloseEnemy = null, nearestCloseDist = 999;
      for (const en of this.enemies.values()) {
        if (!en.alive) continue;
        const dBot = en.pos.distanceTo(bot.pos);
        if (dBot < nearestCloseDist) { nearestCloseDist = dBot; nearestCloseEnemy = en; }
        if (dBot > 24) continue;
        if (!this.world.hasLineOfSight(bot.pos.x, bot.pos.z, en.pos.x, en.pos.z, 1.15)) continue;

        const dPlayer = en.pos.distanceTo(this.player.pos);
        let score = dBot;
        if (dPlayer < 6.0) score -= 8.5; // Immediately save player from close threats!
        else if (dPlayer < 10.5) score -= 3.2;
        if (dBot < 4.5) score -= 5.2;
        if (en.type === 'twitcher' || en.type === 'screamer') score -= 2.8;
        if (en.type === 'warden') score -= 3.8;
        if (score < bestScore) { bestScore = score; bestDist = dBot; targetEnemy = en; }
      }

      // 2. EMERGENCY NMRiH SHOVE (Knocks back lunging zombies within 2.35m of bot or player!)
      if (
        this.net.isHost &&
        bs.shoveCd <= 0 &&
        nearestCloseEnemy &&
        nearestCloseDist <= 2.35 &&
        nearestCloseEnemy.staggerTimer <= 0 &&
        this.world.hasLineOfSight(bot.pos.x, bot.pos.z, nearestCloseEnemy.pos.x, nearestCloseEnemy.pos.z, 1.0)
      ) {
        bs.shoveCd = 3.8;
        const pushDir = nearestCloseEnemy.pos.clone().sub(bot.pos).setY(0).normalize();
        nearestCloseEnemy.applyShove(pushDir, 5.6);
        if (bot.pos.distanceTo(this.player.pos) < 16) this.audio.playShove();
        if (bs.calloutCd <= 0) {
          bs.calloutCd = 9.0;
          this._addFeed(`[${bot.name}] Shoved one back!`, 'ok');
        }
      }

      // 3. ACTIVE ANTI-BLOCKING YIELD CHECK (Personal space, Player Move Path, Aim Cone & Narrow Doorways!)
      const toBotX = bot.pos.x - this.player.pos.x;
      const toBotZ = bot.pos.z - this.player.pos.z;
      const distToPlayer = Math.hypot(toBotX, toBotZ);
      const dirToBotX = distToPlayer > 0.01 ? toBotX / distToPlayer : pRightX;
      const dirToBotZ = distToPlayer > 0.01 ? toBotZ / distToPlayer : pRightZ;

      const inAimCone = this.player.alive && distToPlayer < 4.5 && (dirToBotX * pFwdX + dirToBotZ * pFwdZ) > 0.72;
      const inMovePath = this.player.alive && pSpeed > 0.35 && distToPlayer < 3.6 && (dirToBotX * pMoveX + dirToBotZ * pMoveZ) > 0.52;
      const tooClose = this.player.alive && distToPlayer < 2.15;

      // Detect if bot is clogging ANY building doorway while the player is nearby!
      let blockingDoor = null;
      if (this.player.alive && distToPlayer < 6.0 && this.world.houses) {
        for (let hIdx = 0; hIdx < this.world.houses.length; hIdx++) {
          const h = this.world.houses[hIdx];
          if (!h.doorPos) continue;
          const dBotDoor = Math.hypot(bot.pos.x - h.doorPos.x, bot.pos.z - h.doorPos.z);
          if (dBotDoor < 1.95) {
            const dPlrDoor = Math.hypot(this.player.pos.x - h.doorPos.x, this.player.pos.z - h.doorPos.z);
            if (dPlrDoor < 4.8) { blockingDoor = h; break; }
          }
        }
      }

      const mustYield = tooClose || inAimCone || inMovePath || Boolean(blockingDoor);

      // 4. TACTICAL FORMATION GOAL (Strictly behind & flanking player — never blocking doorways!)
      bs.goalTimer = (bs.goalTimer || 0) - dt;
      if (bs.goalTimer <= 0 || !bs.goal) {
        bs.goalTimer = 0.9 + Math.random() * 0.6;
        const [sideOff, backOff] = formSlots[i % formSlots.length];
        let gx = this.player.pos.x + pRightX * sideOff - pFwdX * backOff;
        let gz = this.player.pos.z + pRightZ * sideOff - pFwdZ * backOff;

        // If player is inside a building, third bot holds wide exterior overwatch instead of jamming the doorway!
        if (playerHouse && i === 2 && playerHouse.doorOutPos) {
          gx = playerHouse.doorOutPos.x + pRightX * 2.4;
          gz = playerHouse.doorOutPos.z + pRightZ * 2.4;
        }
        // Keep formation point on walkable ground
        if (this.world.isBlocked(gx, gz, PLAYER_RADIUS + 0.12) && this.world.findClearSpotNear) {
          const alt = this.world.findClearSpotNear(gx, gz, PLAYER_RADIUS + 0.12);
          if (alt) { gx = alt.x; gz = alt.z; }
        }
        bs.goal.set(gx, 0, gz);
      }

      let moveX = 0, moveZ = 0, moveSpeed = 3.4;

      if (mustYield) {
        // HIGHEST PRIORITY: Immediately step laterally & clear of player's path, aim cone, or doorway!
        const refX = inMovePath ? pMoveX : pFwdX;
        const refZ = inMovePath ? pMoveZ : pFwdZ;
        const perpLX = -refZ, perpLZ = refX;
        const perpRX = refZ, perpRZ = -refX;
        // Pick whichever side is further from player centerline AND unobstructed!
        const preferRight = (toBotX * perpRX + toBotZ * perpRZ) >= 0;
        const candA = preferRight ? [perpRX, perpRZ] : [perpLX, perpLZ];
        const candB = preferRight ? [perpLX, perpLZ] : [perpRX, perpRZ];
        const openA = !this.world.isBlocked(bot.pos.x + candA[0] * 1.45, bot.pos.z + candA[1] * 1.45, PLAYER_RADIUS);
        const openB = !this.world.isBlocked(bot.pos.x + candB[0] * 1.45, bot.pos.z + candB[1] * 1.45, PLAYER_RADIUS);
        let yx = 0, yz = 0;
        if (openA) { yx = candA[0]; yz = candA[1]; }
        else if (openB) { yx = candB[0]; yz = candB[1]; }
        else { yx = dirToBotX; yz = dirToBotZ; }

        // If blocking a doorway, also push cleanly outside (away from threshold)
        if (blockingDoor && blockingDoor.doorOutPos) {
          const odx = blockingDoor.doorOutPos.x - blockingDoor.doorPos.x;
          const odz = blockingDoor.doorOutPos.z - blockingDoor.doorPos.z;
          const olen = Math.hypot(odx, odz) || 1;
          yx = yx * 0.65 + (odx / olen) * 0.55;
          yz = yz * 0.65 + (odz / olen) * 0.55;
        } else {
          // Slight rearward component so bot settles naturally into rear flank
          yx = yx * 0.78 - pFwdX * 0.35 + dirToBotX * 0.25;
          yz = yz * 0.78 - pFwdZ * 0.35 + dirToBotZ * 0.25;
        }
        moveX = yx;
        moveZ = yz;
        moveSpeed = 5.1;
        bs.path = null;
      } else if (targetEnemy && bestDist < 5.0 && distToPlayer < 18) {
        // SMART KITING: Backpedal & laterally strafe away from close charging zombies while avoiding player!
        const awayX = (bot.pos.x - targetEnemy.pos.x) / Math.max(0.01, bestDist);
        const awayZ = (bot.pos.z - targetEnemy.pos.z) / Math.max(0.01, bestDist);
        const strafeSign = i % 2 === 0 ? 1 : -1;
        moveX = awayX * 0.80 - awayZ * 0.45 * strafeSign;
        moveZ = awayZ * 0.80 + awayX * 0.45 * strafeSign;
        moveSpeed = 3.85;
      } else {
        // SMART A* PATHFINDING AROUND BUILDINGS & OBSTACLES across 188m x 188m maps!
        const gDx = bs.goal.x - bot.pos.x;
        const gDz = bs.goal.z - bot.pos.z;
        const gDist = Math.hypot(gDx, gDz);
        bs.pathTimer = (bs.pathTimer || 0) - dt;

        if (gDist > 1.35) {
          const directClear = gDist < 14 && this.world.hasLineOfSight(bot.pos.x, bot.pos.z, bs.goal.x, bs.goal.z, 0.85);
          if (directClear) {
            bs.path = null;
            moveX = gDx / gDist;
            moveZ = gDz / gDist;
          } else {
            if (bs.pathTimer <= 0 || !bs.path || bs.pathIdx >= bs.path.length) {
              bs.pathTimer = 0.85 + Math.random() * 0.35;
              bs.path = this.world.findPath ? this.world.findPath(bot.pos.x, bot.pos.z, bs.goal.x, bs.goal.z, 1800) : null;
              bs.pathIdx = 0;
            }
            if (bs.path && bs.pathIdx < bs.path.length) {
              while (bs.pathIdx < bs.path.length) {
                const wp = bs.path[bs.pathIdx];
                if (Math.hypot(wp.x - bot.pos.x, wp.z - bot.pos.z) < 0.85) bs.pathIdx++;
                else break;
              }
              if (bs.pathIdx < bs.path.length) {
                const wp = bs.path[bs.pathIdx];
                const wdx = wp.x - bot.pos.x, wdz = wp.z - bot.pos.z;
                const wd = Math.hypot(wdx, wdz) || 1;
                moveX = wdx / wd;
                moveZ = wdz / wd;
              } else {
                moveX = gDx / gDist;
                moveZ = gDz / gDist;
              }
            } else {
              moveX = gDx / gDist;
              moveZ = gDz / gDist;
            }
          }
          moveSpeed = distToPlayer > 14 ? 5.6 : gDist > 5.5 ? 4.5 : 3.5;
        }
      }

      // Multi-ray whisker steering + stuck recovery
      const mLen = Math.hypot(moveX, moveZ);
      if (mLen > 0.01) {
        let dx = moveX / mLen, dz = moveZ / mLen;
        if (!mustYield && bs.detourTimer > 0) {
          bs.detourTimer -= dt;
          const angOff = bs.detourSign * 1.0;
          const ca = Math.cos(angOff), sa = Math.sin(angOff);
          const ndx = dx * ca - dz * sa, ndz = dx * sa + dz * ca;
          dx = ndx; dz = ndz;
        } else if (!mustYield) {
          const probes = [0, 0.55, -0.55, 1.15, -1.15];
          let chosenX = dx, chosenZ = dz;
          for (let p = 0; p < probes.length; p++) {
            const ca = Math.cos(probes[p]), sa = Math.sin(probes[p]);
            const px = dx * ca - dz * sa, pz = dx * sa + dz * ca;
            if (this.world.hasLineOfSight(bot.pos.x, bot.pos.z, bot.pos.x + px * 1.7, bot.pos.z + pz * 1.7, 0.85)) {
              chosenX = px; chosenZ = pz;
              break;
            }
          }
          dx = chosenX; dz = chosenZ;
        }

        const prevX = bot.pos.x, prevZ = bot.pos.z;
        this.world.resolveMovement(bot.pos, bot.pos.x + dx * moveSpeed * dt, bot.pos.z + dz * moveSpeed * dt, PLAYER_RADIUS);

        const moved = Math.hypot(bot.pos.x - prevX, bot.pos.z - prevZ);
        if (moved < moveSpeed * dt * 0.16) {
          bs.stuckTimer = (bs.stuckTimer || 0) + dt;
          if (bs.stuckTimer > 0.55) {
            bs.stuckTimer = 0;
            bs.path = null;
            bs.pathTimer = 0;
            bs.detourTimer = 0.9;
            bs.detourSign = -(bs.detourSign || 1);
            if (distToPlayer > 26 && !this.world.hasLineOfSight(bot.pos.x, bot.pos.z, this.player.pos.x, this.player.pos.z, 1.0)) {
              const [sOff, bOff] = formSlots[i % formSlots.length];
              const rx = this.player.pos.x + pRightX * sOff - pFwdX * bOff;
              const rz = this.player.pos.z + pRightZ * sOff - pFwdZ * bOff;
              const spot = this.world.findClearSpotNear ? this.world.findClearSpotNear(rx, rz, PLAYER_RADIUS + 0.1) : null;
              bot.pos.set(spot ? spot.x : rx, 0, spot ? spot.z : rz);
              this.world.resolveMovement(bot.pos, bot.pos.x, bot.pos.z, PLAYER_RADIUS);
            }
          }
        } else {
          bs.stuckTimer = Math.max(0, (bs.stuckTimer || 0) - dt * 2.5);
        }
      }

      // Separate bot cleanly from player, online teammates, and other bots (bot always gives way!)
      const others = [
        { pos: this.player.pos, alive: this.player.alive, radius: PLAYER_RADIUS + 0.18 },
        ...[...this.remotePlayers.values()].map((p) => ({ pos: p.pos, alive: p.alive, radius: PLAYER_RADIUS })),
        ...this.aiBots.filter((b) => b !== bot && b.alive).map((b) => ({ pos: b.pos, alive: b.alive, radius: PLAYER_RADIUS }))
      ];
      this._separateFromBodies(bot.pos, PLAYER_RADIUS, others);

      // 5. ACCURATE BURST FIRE, HEADSHOTS, LINE-OF-FIRE SAFETY & DARK-FLANK FLASHLIGHT OVERWATCH!
      if (targetEnemy) {
        const dx = targetEnemy.pos.x - bot.pos.x, dz = targetEnemy.pos.z - bot.pos.z;
        const desiredYaw = Math.atan2(-dx, -dz);
        let dy = desiredYaw - bot.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        bot.yaw += dy * Math.min(1, dt * 11.5);
        bot.pitch = targetEnemy.type === 'crawler' ? -0.32 : -0.02;

        bs.fireTimer -= dt;
        if (bs.reloadTimer <= 0 && bs.fireTimer <= 0 && bestDist < 22 && Math.abs(dy) < 0.22) {
          const isHeadshot = Math.random() < 0.34;
          const aimY = targetEnemy.type === 'crawler' ? 0.52 : (isHeadshot ? 1.56 : 1.22);
          const start = bot.pos.clone().add(new THREE.Vector3(0, 1.38, 0));
          const end = targetEnemy.pos.clone().add(new THREE.Vector3(0, aimY, 0));
          const hitDir = end.clone().sub(start).normalize();
          const targetDist = start.distanceTo(end);

          // Line-of-fire discipline: hold fire if player is directly in front of bot's barrel!
          let playerInLine = false;
          if (this.player.alive && distToPlayer < targetDist) {
            const pvx = this.player.pos.x - bot.pos.x;
            const pvz = this.player.pos.z - bot.pos.z;
            const proj = pvx * hitDir.x + pvz * hitDir.z;
            if (proj > 0.2 && proj < targetDist) {
              const perpSq = (pvx - hitDir.x * proj) ** 2 + (pvz - hitDir.z * proj) ** 2;
              if (perpSq < 0.42 * 0.42) playerInLine = true;
            }
          }

          const wallDist = playerInLine ? 0 : this.world.raycastWallDistance(start.x, start.y, start.z, hitDir.x, hitDir.y, hitDir.z, targetDist);

          if (!playerInLine && wallDist >= targetDist - 0.12) {
            const isShotgun = bot.weaponId === 'shotgun';
            const isSmg = bot.weaponId === 'smg';
            bs.fireTimer = isShotgun ? 0.88 : isSmg ? 0.22 : 0.35;
            bs.mag = (bs.mag ?? 20) - 1;
            if (bs.mag <= 0) {
              bs.reloadTimer = isShotgun ? 1.7 : 1.35;
              if (bs.calloutCd <= 0 && distToPlayer < 16) {
                bs.calloutCd = 10;
                this._addFeed(`[${bot.name}] Reloading — cover me!`, 'ok');
              }
            }
            bot.triggerRemoteShot();
            this.weapons.spawnTracer(start, end);
            this.weapons.spawnImpact(end, true, hitDir, isHeadshot);
            this.audio.playGunshot(isShotgun ? 'shotgun' : isSmg ? 'smg' : 'rifle', distToPlayer);
            if (this.net.isHost) {
              this._alertEnemiesBySound(bot.pos, (this._diff.hearRadius || 30) * 0.85, bot.id);
              targetEnemy.aggroTargetId = bot.id;
              targetEnemy.aggroTimer = 5.5;
              targetEnemy.aiState = 'chase';
            }
            const baseDmg = isShotgun ? 40 : isSmg ? 19 : 26;
            const dmg = isHeadshot ? Math.round(baseDmg * 1.85) : baseDmg;
            if (this.net.isHost && targetEnemy.takeDamage(dmg, hitDir, isShotgun ? 5.2 : 3.8, isHeadshot)) {
              bot.kills = (bot.kills || 0) + 1;
              if (isHeadshot) bot.headshots = (bot.headshots || 0) + 1;
              if (targetEnemy.type === 'warden') bot.wardensKilled = (bot.wardensKilled || 0) + 1;
              bot.score = (bot.score || 0) + (targetEnemy.type === 'warden' ? 400 : (isHeadshot ? 150 : 100));
              if (this.scoreboardOpen) this._renderScoreboard();
              this._onEnemyKilled(targetEnemy, hitDir, isShotgun ? 5.2 : 3.8, isHeadshot);
            }
          } else {
            bs.fireTimer = 0.18;
          }
        }
      } else {
        // Cover assigned dark flank / rear sector with flashlight when out of combat!
        const sectorYaw = this.player.yaw + (i === 0 ? 0.85 : i === 1 ? -0.85 : Math.PI);
        const sweep = Math.sin(this.elapsedTime * 0.85 + i * 2.1) * 0.45;
        const desiredYaw = (!mustYield && mLen > 0.1) ? Math.atan2(-moveX, -moveZ) + sweep * 0.35 : sectorYaw + sweep;
        let dy = desiredYaw - bot.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        bot.yaw += dy * Math.min(1, dt * 4.8);
        bot.pitch = Math.sin(this.elapsedTime * 0.55 + i) * 0.08;
      }

      bot.update(dt, this.settings, distToPlayer, this.world);
    }
  }

  _updateEnemies(dt) {
    const m = this.mission;
    const diff = this._diff;
    if (this.net.isHost) {
      let aliveCount = 0;
      const aliveEnemies = [];
      for (const en of this.enemies.values()) {
        if (en.alive) { aliveCount++; aliveEnemies.push(en); }
      }

      if (m.extractActive && (m.id === 'blackout_protocol' || m.id === 'lost_squad' || m.id === 'cry_of_darkness' || m.isNmo)) {
        m.extractTimer -= dt;
        this._updateMissionHud();
        if (m.extractTimer <= 0) {
          m.stage = 99; this._broadcastMissionState(); this._endMatch(true); return;
        }
      }
      if (m.uploadActive && m.id === 'black_box') {
        m.uploadTimer -= dt;
        this._updateMissionHud();
        if (m.uploadTimer <= 0) {
          m.stage = 99; this._broadcastMissionState(); this._endMatch(true); return;
        }
      }

      // Difficulty-scaled crowded NMRiH horde density & mini-pack spawning (v3.9.0: up to 54 mixed shamblers & runners!)
      const highPressure = m.extractActive || m.uploadActive || m.id === 'cry_of_darkness';
      const baseMax = highPressure ? 48 : m.id === 'endless_night' ? Math.min(48, 34 + m.wave * 2) : 38;
      const maxAlive = Math.max(24, Math.min(54, baseMax + (diff.maxAliveDelta || 0)));
      m.spawnTimer -= dt;
      if (m.spawnTimer <= 0 && aliveCount < maxAlive) {
        m.spawnTimer = (highPressure ? 1.85 : 3.10) * (diff.spawnDelayMult || 1.0);
        const bound = Math.max(41, (this.world.worldRadius || 174) - 5);
        const ang = Math.random() * Math.PI * 2;
        const dist = 18 + Math.random() * 18;
        let sx = Math.max(-bound, Math.min(bound, this.player.pos.x + Math.cos(ang) * dist));
        let sz = Math.max(-bound, Math.min(bound, this.player.pos.z + Math.sin(ang) * dist));
        if (this.world.isNmoMap) {
          const g = (m.nmo && m.nmo.gates) || [false, false, false, false];
          const minZ = g[3] ? -116 : g[2] ? -70 : g[1] ? -18 : g[0] ? 30 : 78;
          sx = Math.max(-38, Math.min(38, sx));
          sz = Math.max(minZ, Math.min(114, sz));
        }
        const packSize = Math.min(maxAlive - aliveCount, highPressure ? 3 : 2);
        const rc = Math.min(0.36, Math.max(0.20, diff.runnerBias ?? 0.26));
        this._spawnZombieCrowd(sx, sz, packSize, 2.8, rc);
      }

      // Collect ALL living survivors with stealth/noise metadata (flashlight, crouching, sprinting)!
      const targets = [];
      if (this.player.alive) {
        targets.push({
          kind: 'local', id: this.net.clientId || 'local', pos: this.player.pos, entity: this.player,
          flashlightOn: this.weapons.flashlightOn, crouching: this.player.crouching,
          sprinting: this.player.sprinting && Math.hypot(this.player.velX, this.player.velZ) > 3.5
        });
      }
      for (const [pid, av] of this.remotePlayers.entries()) {
        if (av.alive) {
          targets.push({
            kind: 'remote', id: pid, pos: av.pos, entity: av,
            flashlightOn: av.flashlightOn, crouching: av.crouching, sprinting: false
          });
        }
      }
      for (const bot of this.aiBots) {
        if (bot.alive) {
          targets.push({
            kind: 'bot', id: bot.id, pos: bot.pos, entity: bot,
            flashlightOn: bot.flashlightOn, crouching: false, sprinting: false
          });
        }
      }

      // Budget up to 4 A* path solves per frame + throttle distant idle zombies so 54+ crowds run silky smooth on mobile!
      let astarBudget = 4;
      this._enemyAiTick = ((this._enemyAiTick || 0) + 1) % 3;

      for (let ei = 0; ei < aliveEnemies.length; ei++) {
        const en = aliveEnemies[ei];
        if (en.aggroTimer > 0) en.aggroTimer = Math.max(0, en.aggroTimer - dt);
        if (en.alertTimer > 0) en.alertTimer = Math.max(0, en.alertTimer - dt);
        if (en.packAlertCd > 0) en.packAlertCd = Math.max(0, en.packAlertCd - dt);
        if (en.pathTimer > 0) en.pathTimer = Math.max(0, en.pathTimer - dt);

        // Mobile FPS optimization: distant idle zombies (>42m from player & unalerted) evaluate AI every 3rd frame
        if (!highPressure && en.alertTimer <= 0 && en.aiState === 'idle' && (ei + this._enemyAiTick) % 3 !== 0) {
          const pdx = en.pos.x - this.player.pos.x;
          const pdz = en.pos.z - this.player.pos.z;
          if (pdx * pdx + pdz * pdz > 1764) continue;
        }

        // 1. SMART TARGET EVALUATION (Aggro-on-hit + Direct LOS preference + Stealth/Flashlight detection!)
        let bestTarget = null, bestScore = 999, bestDist = 999, bestHasLOS = false;
        const zHouse = this.world.getHouseAt(en.pos.x, en.pos.z);

        for (const t of targets) {
          const d = en.pos.distanceTo(t.pos);
          if (d > 62) continue;
          const hasLOS = d < 32 && this.world.hasLineOfSight(en.pos.x, en.pos.z, t.pos.x, t.pos.z, 1.1);

          // Detection radius depends on flashlight, crouch stealth, sprinting footsteps, or active alert!
          const detectRange =
            (en.alertTimer > 0 || highPressure) ? 58 :
            t.sprinting ? 22 :
            t.flashlightOn ? 26 :
            t.crouching ? 8.5 : 13.5;

          const canSense = (hasLOS && d <= detectRange) || d <= (t.sprinting ? 14 : t.crouching ? 5.0 : 8.5) || en.alertTimer > 0 || highPressure;
          if (!canSense) continue;

          let score = d;
          if (hasLOS) score -= 3.2; // Prefer visible targets over ones behind buildings!
          if (en.chaseTargetId === t.id) score -= 1.5;
          if (en.aggroTimer > 0 && en.aggroTargetId === t.id) score -= 8.0; // Retaliate against shooter!
          const tHouse = this.world.getHouseAt(t.pos.x, t.pos.z);
          if (zHouse && tHouse && zHouse.id === tHouse.id) score -= 4.0;

          if (score < bestScore) {
            bestScore = score;
            bestDist = d;
            bestTarget = t;
            bestHasLOS = hasLOS;
          }
        }

        en.chaseTargetId = bestTarget ? bestTarget.id : null;
        en.chaseTarget = bestTarget;

        // Update AI state & last-known-position memory!
        let goalX = null, goalZ = null;
        let isChasingLive = false;
        if (bestTarget) {
          if (bestHasLOS || bestDist < 12) {
            en.aiState = 'chase';
            en.alertTimer = Math.max(en.alertTimer || 0, 12.0);
            if (!en.investigatePos) en.investigatePos = new THREE.Vector3();
            en.investigatePos.copy(bestTarget.pos);
            // Screamer & Warden pack call: shriek to rally nearby zombies when spotting a survivor!
            if ((en.type === 'screamer' || en.type === 'warden') && en.packAlertCd <= 0 && bestDist < 22) {
              en.packAlertCd = 11.0;
              this._alertEnemiesBySound(bestTarget.pos, diff.packAlertRadius || 18, bestTarget.id);
              if (en.pos.distanceTo(this.player.pos) < 26) {
                this.audio.playMonsterSound(en.type === 'warden' ? 'warden' : 'screech', en.pos.distanceTo(this.player.pos));
              }
            }
          }
          goalX = bestTarget.pos.x;
          goalZ = bestTarget.pos.z;
          isChasingLive = true;
        } else if (en.investigatePos && en.alertTimer > 0) {
          // Sprint to last heard gunshot / last seen player corner!
          const dInv = Math.hypot(en.investigatePos.x - en.pos.x, en.investigatePos.z - en.pos.z);
          if (dInv > 1.6) {
            en.aiState = 'investigate';
            goalX = en.investigatePos.x;
            goalZ = en.investigatePos.z;
          } else {
            en.investigatePos = null;
            en.aiState = 'idle';
          }
        } else {
          en.aiState = 'idle';
        }

        if (goalX !== null && goalZ !== null) {
          const tHouse = this.world.getHouseAt(goalX, goalZ);
          let navX = goalX;
          let navZ = goalZ;
          let usingPath = false;
          const directWalk = (isChasingLive && !bestHasLOS)
            ? false
            : (this.world.hasWalkClearance
              ? this.world.hasWalkClearance(en.pos.x, en.pos.z, goalX, goalZ, ENEMY_RADIUS)
              : bestHasLOS);

          // 2. ZERO-STUCK BAKED A* GRID PATHFINDING + DOORWAY SYNERGY!
          if (!directWalk) {
            // Recompute A* path cleanly when timer expires or path is finished
            const needPath = !en.path || en.pathIdx >= en.path.length || en.pathTimer <= 0;
            if (needPath && astarBudget > 0 && this.world.findPath) {
              astarBudget--;
              const p = this.world.findPath(en.pos.x, en.pos.z, goalX, goalZ, 1400);
              if (p && p.length > 0) {
                en.path = p;
                en.pathIdx = 0;
              }
              en.pathTimer = 0.72 + Math.random() * 0.35;
            }

            // Advance along cached A* waypoints (strict corner clearance so zombies never snag on door/container edges!)
            if (en.path && en.pathIdx < en.path.length) {
              while (en.pathIdx < en.path.length - 1) {
                const wp = en.path[en.pathIdx];
                const dWp = Math.hypot(wp.x - en.pos.x, wp.z - en.pos.z);
                if (dWp < 0.62) {
                  en.pathIdx++;
                } else if (dWp < 1.45 && this.world.hasWalkClearance(en.pos.x, en.pos.z, en.path[en.pathIdx + 1].x, en.path[en.pathIdx + 1].z, ENEMY_RADIUS + 0.04)) {
                  en.pathIdx++;
                } else {
                  break;
                }
              }
              const wp = en.path[en.pathIdx];
              if (wp) {
                navX = wp.x;
                navZ = wp.z;
                usingPath = true;
              }
            } else if (zHouse && (!tHouse || tHouse.id !== zHouse.id) && zHouse.doorPos && zHouse.doorOutPos) {
              // Doorway fallback if A* budget deferred this frame
              const dDoor = Math.hypot(zHouse.doorPos.x - en.pos.x, zHouse.doorPos.z - en.pos.z);
              navX = dDoor < 1.4 ? zHouse.doorOutPos.x : zHouse.doorPos.x;
              navZ = dDoor < 1.4 ? zHouse.doorOutPos.z : zHouse.doorPos.z;
              usingPath = true;
            } else if (!zHouse && tHouse && tHouse.doorPos && tHouse.doorOutPos) {
              const dOut = Math.hypot(tHouse.doorOutPos.x - en.pos.x, tHouse.doorOutPos.z - en.pos.z);
              navX = dOut > 1.8 ? tHouse.doorOutPos.x : tHouse.doorPos.x;
              navZ = dOut > 1.8 ? tHouse.doorOutPos.z : tHouse.doorPos.z;
              usingPath = true;
            }
          } else {
            // Direct open sightline — clear old path & apply Smart Flanking + Runner Weave!
            en.path = null;
            if (isChasingLive && bestDist > 3.6 && bestDist < 15.0 && (diff.flankAggro || 0) > 0.2) {
              const toAng = Math.atan2(goalZ - en.pos.z, goalX - en.pos.x);
              const perpX = -Math.sin(toAng);
              const perpZ = Math.cos(toAng);
              let latOffset = (en.flankSlot || 0) * 1.85 * (diff.flankAggro || 0.6);
              // Fast runners weave subtly side-to-side while rushing out of the crowd!
              if (en.isRunner) {
                latOffset += Math.sin(this.elapsedTime * 4.6 + (en.weavePhase || 0)) * 0.95 * (diff.flankAggro || 0.6);
              }
              const fx = goalX + perpX * latOffset;
              const fz = goalZ + perpZ * latOffset;
              if (!this.world.isBlocked(fx, fz, ENEMY_RADIUS + 0.1)) {
                navX = fx;
                navZ = fz;
              }
            }
          }

          const navDx = navX - en.pos.x;
          const navDz = navZ - en.pos.z;
          const navDist = Math.hypot(navDx, navDz);
          let desiredAngle = Math.atan2(navDz, navDx);

          // 3. LOCAL OBSTACLE WHISKERS + ACTIVE DETOUR STEERING
          if (en.detourTimer > 0) {
            en.detourTimer = Math.max(0, en.detourTimer - dt);
            desiredAngle += (en.detourSide || 1) * 0.85;
          } else if (navDist > 0.55) {
            const probeD = Math.min(navDist * 0.82, usingPath ? 0.68 : 1.24);
            if (probeD > 0.35 && this.world.isBlocked(
              en.pos.x + Math.cos(desiredAngle) * probeD,
              en.pos.z + Math.sin(desiredAngle) * probeD,
              ENEMY_RADIUS * 1.02
            )) {
              const sgn = en.detourSide || 1;
              const offsets = [0.45 * sgn, -0.45 * sgn, 0.92 * sgn, -0.92 * sgn, 1.42 * sgn, -1.42 * sgn];
              for (let oi = 0; oi < offsets.length; oi++) {
                const cand = desiredAngle + offsets[oi];
                if (!this.world.isBlocked(
                  en.pos.x + Math.cos(cand) * probeD,
                  en.pos.z + Math.sin(cand) * probeD,
                  ENEMY_RADIUS * 1.0
                )) {
                  desiredAngle = cand;
                  break;
                }
              }
            }
          }

          const lookDx = (isChasingLive && bestDist < 3.5) ? (goalX - en.pos.x) : Math.cos(desiredAngle);
          const lookDz = (isChasingLive && bestDist < 3.5) ? (goalZ - en.pos.z) : Math.sin(desiredAngle);
          en.yaw = Math.atan2(-lookDx, -lookDz);

          let targetVx = 0, targetVz = 0;
          const wantsToMove = en.staggerTimer <= 0 && (usingPath || !isChasingLive || bestDist > en.attackRange * 0.72);
          if (wantsToMove) {
            const speedMult = en.attackAnim > 0 ? 0.45 : en.aiState === 'investigate' ? 0.92 : 1.0;
            targetVx = Math.cos(desiredAngle) * en.speed * speedMult;
            targetVz = Math.sin(desiredAngle) * en.speed * speedMult;

            // Tight NMRiH shoulder-to-shoulder crowd separation so dense mobs look packed without clogging doorways!
            let sepX = 0, sepZ = 0;
            const nearDoor = zHouse && zHouse.doorPos && Math.hypot(en.pos.x - zHouse.doorPos.x, en.pos.z - zHouse.doorPos.z) < 1.5;
            const sepMin = nearDoor ? 0.54 : 0.76;
            const sepMin2 = sepMin * sepMin;
            for (let oi = 0; oi < aliveEnemies.length; oi++) {
              if (oi === ei) continue;
              const other = aliveEnemies[oi];
              const ox = en.pos.x - other.pos.x;
              const oz = en.pos.z - other.pos.z;
              const d2 = ox * ox + oz * oz;
              if (d2 > 0.0001 && d2 < sepMin2) {
                const d = Math.sqrt(d2);
                const w = (sepMin - d) / sepMin;
                sepX += (ox / d) * w;
                sepZ += (oz / d) * w;
              }
            }
            targetVx += sepX * en.speed * (nearDoor ? 0.25 : 0.48);
            targetVz += sepZ * en.speed * (nearDoor ? 0.25 : 0.48);
          }

          const zBlend = 1 - Math.exp(-9.0 * dt);
          en.velX += (targetVx - en.velX) * zBlend;
          en.velZ += (targetVz - en.velZ) * zBlend;

          if (Math.hypot(en.velX, en.velZ) > 0.02) {
            this.world.resolveMovement(en.pos, en.pos.x + en.velX * dt, en.pos.z + en.velZ * dt, ENEMY_RADIUS);
          }

          // 4. NET-PROGRESS ANTI-STUCK WATCHDOG (Catches oscillating/corner-wedged zombies & frees them!)
          if (wantsToMove) {
            en.progressTimer = (en.progressTimer || 0) + dt;
            if (en.progressTimer >= 1.15) {
              const netMoved = en.progressPos ? Math.hypot(en.pos.x - en.progressPos.x, en.pos.z - en.progressPos.z) : 99;
              if (!en.progressPos) en.progressPos = en.pos.clone();
              else en.progressPos.copy(en.pos);
              en.progressTimer = 0;

              if (netMoved < 0.55) {
                en.stuckStrikes = (en.stuckStrikes || 0) + 1;
                en.detourSide = -(en.detourSide || 1);
                // Force immediate A* replan around whatever obstacle blocked progress!
                if (this.world.findPath) {
                  en.path = this.world.findPath(en.pos.x, en.pos.z, goalX, goalZ, 2400);
                  en.pathIdx = 0;
                  en.pathTimer = 0.7;
                }
                if (en.stuckStrikes >= 2) {
                  // Gently slide zombie onto the next unobstructed A* waypoint or nearest walkable cell!
                  let escapePt = (en.path && en.path[0]) ? en.path[0] : null;
                  if (zHouse && zHouse.doorPos && (!tHouse || tHouse.id !== zHouse.id)) {
                    const dDoor = Math.hypot(zHouse.doorPos.x - en.pos.x, zHouse.doorPos.z - en.pos.z);
                    escapePt = dDoor < 1.3 ? zHouse.doorOutPos : zHouse.doorPos;
                  }
                  if (!escapePt && this.world.findClearSpotNear) {
                    escapePt = this.world.findClearSpotNear(en.pos.x, en.pos.z, ENEMY_RADIUS + 0.06);
                  }
                  if (escapePt) {
                    const ex = escapePt.x - en.pos.x;
                    const ez = escapePt.z - en.pos.z;
                    const ed = Math.hypot(ex, ez) || 1;
                    const step = Math.min(ed, 1.35);
                    const nx = en.pos.x + (ex / ed) * step;
                    const nz = en.pos.z + (ez / ed) * step;
                    if (!this.world.isBlocked(nx, nz, ENEMY_RADIUS * 0.92)) {
                      en.pos.x = nx;
                      en.pos.z = nz;
                    } else if (zHouse && zHouse.doorOutPos && (!tHouse || tHouse.id !== zHouse.id)) {
                      en.pos.x = zHouse.doorOutPos.x;
                      en.pos.z = zHouse.doorOutPos.z;
                    }
                  }
                  en.stuckStrikes = 0;
                }
              } else {
                en.stuckStrikes = 0;
              }
            }
          } else {
            en.progressTimer = 0;
            en.stuckStrikes = 0;
            if (en.progressPos) en.progressPos.copy(en.pos);
          }

          // Prevent enemies from overlapping players or bots!
          this._separateFromBodies(en.pos, ENEMY_RADIUS, targets.map((t) => ({ pos: t.pos, alive: true, radius: PLAYER_RADIUS })));

          en.growlTimer -= dt;
          if (en.growlTimer <= 0 && bestDist < 22) {
            en.growlTimer = 3.8 + Math.random() * 4.2;
            const sfxKind =
              en.type === 'warden' ? 'warden' :
              en.type === 'bloater' ? 'bloater' :
              en.type === 'butcher' ? 'butcher' :
              en.type === 'phantom' ? 'phantom' :
              en.type === 'hazmat' ? 'hazmat' :
              (en.type === 'crawler' || en.type === 'screamer') ? 'screech' : 'growl';
            this.audio.playMonsterSound(sfxKind, en.pos.distanceTo(this.player.pos));
          }
        }
      }
    } else {
      const netK = 1 - Math.exp(-12 * dt);
      for (const en of this.enemies.values()) {
        if (en.alive) {
          en.pos.x += (en.targetPos.x - en.pos.x) * netK;
          en.pos.z += (en.targetPos.z - en.pos.z) * netK;
        }
      }
    }

    // HORROR ATMOSPHERE DIRECTOR: distant whispers/iron slams, low-HP/close-boss heartbeat & ambush stingers!
    if (this.player.alive) {
      this._horrorWhisperTimer = (this._horrorWhisperTimer ?? 10) - dt;
      this._heartbeatTimer = (this._heartbeatTimer ?? 0.5) - dt;
      this._ambushStingerCd = Math.max(0, (this._ambushStingerCd || 0) - dt);
      if (this._horrorWhisperTimer <= 0) {
        this._horrorWhisperTimer = 13 + Math.random() * 14;
        const r = Math.random();
        this.audio.playHorrorStinger(r < 0.48 ? 'whisper' : r < 0.80 ? 'slam' : 'sting');
      }
      let nearestTerror = 999;
      let ambushNear = false;
      for (const en of this.enemies.values()) {
        if (!en.alive) continue;
        const d = en.pos.distanceTo(this.player.pos);
        if (en.type === 'warden' || en.type === 'butcher' || en.type === 'phantom') {
          if (d < nearestTerror) nearestTerror = d;
          if (d < 8.0 && (en.type === 'phantom' || en.type === 'butcher')) ambushNear = true;
        }
      }
      if (ambushNear && this._ambushStingerCd <= 0) {
        this._ambushStingerCd = 15;
        this.audio.playHorrorStinger('sting');
        this.player.shake = Math.max(this.player.shake || 0, 0.22);
      }
      const hpPanic = this.player.hp < 38 ? (38 - this.player.hp) / 38 : 0;
      const bossPanic = nearestTerror < 13 ? (13 - nearestTerror) / 13 : 0;
      const terror = Math.max(hpPanic, bossPanic * 0.85);
      if (terror > 0.15 && this._heartbeatTimer <= 0) {
        this._heartbeatTimer = Math.max(0.42, 1.05 - terror * 0.55);
        this.audio.playHeartbeat(0.45 + terror * 0.55);
      }
    }

    const enemyMaxVis = (this.settings.drawDistance || 60) + 6;
    for (const en of this.enemies.values()) {
      const distToPlayer = en.pos.distanceTo(this.player.pos);
      let nearestReachDist = this.player.alive ? distToPlayer : 999;
      for (const av of this.remotePlayers.values()) {
        if (av.alive) nearestReachDist = Math.min(nearestReachDist, en.pos.distanceTo(av.pos));
      }
      for (const bot of this.aiBots) {
        if (bot.alive) nearestReachDist = Math.min(nearestReachDist, en.pos.distanceTo(bot.pos));
      }
      const visDist = distToPlayer > enemyMaxVis ? distToPlayer : nearestReachDist;
      en.updateVisual(dt, this.elapsedTime, this.world, visDist, enemyMaxVis);
      if (!en.alive) continue;
      if (en.attackCooldown > 0) en.attackCooldown -= dt;

      if (this.net.isHost) {
        // Host evaluates melee attacks against WHICHEVER living survivor is closest in range (local, remote player, OR AI bot!)
        let victim = null, victimDist = 999;
        if (this.player.alive) {
          victim = { kind: 'local', id: this.net.clientId || 'local', pos: this.player.pos, entity: this.player };
          victimDist = distToPlayer;
        }
        for (const [pid, av] of this.remotePlayers.entries()) {
          if (!av.alive) continue;
          const d = en.pos.distanceTo(av.pos);
          if (d < victimDist) { victimDist = d; victim = { kind: 'remote', id: pid, pos: av.pos, entity: av }; }
        }
        for (const bot of this.aiBots) {
          if (!bot.alive) continue;
          const d = en.pos.distanceTo(bot.pos);
          if (d < victimDist) { victimDist = d; victim = { kind: 'bot', id: bot.id, pos: bot.pos, entity: bot }; }
        }

        if (
          victim &&
          victimDist <= en.attackRange + 0.15 &&
          en.attackCooldown <= 0 &&
          en.attackAnim <= 0 &&
          en.staggerTimer <= 0 &&
          this.world.hasLineOfSight(en.pos.x, en.pos.z, victim.pos.x, victim.pos.z, 1.0)
        ) {
          en.attackCooldown = 1.25;
          en.attackTarget = victim;
          en.triggerAttack();
          if (distToPlayer < 16) this.audio.playZombieSwipe();
        }

        if (en.attackHitPending && en.attackAnim >= 0.40) {
          en.attackHitPending = false;
          const tgt = en.attackTarget || victim;
          if (tgt && tgt.entity && tgt.entity.alive && en.staggerTimer <= 0) {
            const dHit = en.pos.distanceTo(tgt.pos);
            if (dHit <= en.attackRange + 0.45 && this.world.hasLineOfSight(en.pos.x, en.pos.z, tgt.pos.x, tgt.pos.z, 1.0)) {
              if (tgt.kind === 'local') {
                this._damageLocalPlayer(en.damage, en.attackStyle === 2);
              } else if (tgt.kind === 'bot') {
                this._damageAiBot(tgt.entity, en.damage, en.pos);
              } else if (tgt.kind === 'remote') {
                this.weapons.spawnImpact(tgt.pos.clone().add(new THREE.Vector3(0, 1.25, 0)), true, null, false);
                if (this.net.isOnline) {
                  this.net.send({ t: 'zombie_hit_player', targetId: tgt.id, dmg: en.damage, bite: en.attackStyle === 2 });
                }
              }
            }
          }
        }
      } else if (this.player.alive) {
        // Non-host online client: responsive local melee check in case host packet lags
        if (
          distToPlayer <= en.attackRange + 0.15 &&
          en.attackCooldown <= 0 &&
          en.attackAnim <= 0 &&
          en.staggerTimer <= 0 &&
          this.world.hasLineOfSight(en.pos.x, en.pos.z, this.player.pos.x, this.player.pos.z, 1.0)
        ) {
          en.attackCooldown = 1.25;
          en.triggerAttack();
          this.audio.playZombieSwipe();
        }
        if (en.attackHitPending && en.attackAnim >= 0.40) {
          en.attackHitPending = false;
          const now = performance.now();
          if (
            now - (this._lastZombieHitMs || 0) > 750 &&
            distToPlayer <= en.attackRange + 0.42 &&
            en.staggerTimer <= 0 &&
            this.world.hasLineOfSight(en.pos.x, en.pos.z, this.player.pos.x, this.player.pos.z, 1.0)
          ) {
            this._lastZombieHitMs = now;
            this._damageLocalPlayer(en.damage, en.attackStyle === 2);
          }
        }
      }
    }

    // Feed nearest living Warden's eerie red chest glow into the fixed 3-slot dynamic light pool (ZERO shader recompile!)
    if (this.world.setWardenLight) {
      let bestWarden = null;
      let bestWD = 1e9;
      for (const en of this.enemies.values()) {
        if (!en.alive || en.type !== 'warden') continue;
        const dx = en.pos.x - this.player.pos.x, dz = en.pos.z - this.player.pos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestWD) { bestWD = dSq; bestWarden = en; }
      }
      this.world.setWardenLight(bestWarden ? bestWarden.pos : null, bestWarden ? 6.8 : 0);
    }
  }

  _damageAiBot(bot, amount, attackerPos) {
    if (!bot || !bot.alive) return;
    bot.hp = Math.max(0, bot.hp - amount);
    bot.botState.healDelay = 6.5;
    const hitPos = bot.pos.clone().add(new THREE.Vector3(0, 1.25, 0));
    const pushDir = attackerPos ? bot.pos.clone().sub(attackerPos).setY(0).normalize() : new THREE.Vector3(0, 0, 1);
    this.weapons.spawnImpact(hitPos, true, pushDir, false);
    if (bot.pos.distanceTo(this.player.pos) < 18) {
      this.audio.playPlayerHurt();
    }
    if (bot.hp <= 0) {
      bot.alive = false;
      bot.botState.respawnTimer = 12.0;
      this._addFeed(`${bot.name} was overrun by zombies! Regrouping in 12s...`, 'warn');
    } else if (bot.hp <= 35 && !(bot.botState.lowHpWarned)) {
      bot.botState.lowHpWarned = true;
      this._addFeed(`${bot.name} is under attack (${Math.ceil(bot.hp)}% HP)!`, 'warn');
    }
    if (bot.hp > 60) bot.botState.lowHpWarned = false;
  }

  _damageLocalPlayer(amount, isBite = false) {
    if (!this.player.alive) return;
    this.player.hp = Math.max(0, this.player.hp - amount);
    this.player.bloodAlpha = Math.min(0.95, this.player.bloodAlpha + 0.68);
    this.player.shake = 0.85;
    this.audio.playPlayerHurt();

    // NMRiH survival threats scaled by selected Difficulty: heavy claws cause Bleeding; bites cause Infection!
    const diff = this._diff;
    const bleedChance = 0.20 * (diff.bleedMult ?? 1.0);
    const infectChance = (isBite ? 0.18 : 0.08) * (diff.infectMult ?? 1.0);
    if (!this.player.bleeding && Math.random() < bleedChance) {
      this.player.bleeding = true;
      this._addFeed('BLEEDING! Tap BANDAGE (H) to stop blood loss!', 'warn');
    } else if (!this.player.infected && Math.random() < infectChance) {
      this.player.infected = true;
      this.player.infectionLevel = 0.12;
      this._addFeed('INFECTED! Take PHALANX PILLS (H) before it spreads!', 'warn');
    }

    if (this.settings.haptics && window.AndroidBridge && window.AndroidBridge.vibrate) {
      try { window.AndroidBridge.vibrate(65); } catch {}
    }
    if (this.player.hp <= 0) {
      this._triggerLocalDeath();
    }
  }

  _triggerLocalDeath() {
    if (!this.player.alive) return;
    this.player.alive = false;
    this.player.hp = 0;
    this.player.deaths = (this.player.deaths || 0) + 1;
    this._broadcastLocalScore();
    if (this.scoreboardOpen) this._renderScoreboard();
    this.player.bleeding = false;
    this.player.infected = false;
    this.player.infectionLevel = 0;
    this.player.crouching = false;
    this.player.sprinting = false;
    this.fireHeld = false;
    this.fireTouchId = null;
    this._resetFloatingJoystick();
    this.weapons.ads = false;
    document.getElementById('btn-ads')?.classList.remove('active');
    document.getElementById('btn-crouch')?.classList.remove('active');
    document.getElementById('btn-sprint')?.classList.remove('active');

    // Capture exact posture at moment of death so fall-down animation starts seamlessly!
    this.player.deathTimer = 0;
    this.player.deathThudPlayed = false;
    this.player.deathStartY = Math.max(0.6, this.player.pos.y + (this._eyeY ?? 1.65));
    this.player.deathStartPitch = this.player.pitch;
    this.player.deathStartRoll = this.player.roll;
    this.player.deathRollDir = Math.random() < 0.5 ? -1 : 1;

    // Gentle backward + sideways stumble drift as body collapses
    const sinY = Math.sin(this.player.yaw);
    const cosY = Math.cos(this.player.yaw);
    const side = this.player.deathRollDir;
    this.player.deathSlideX = sinY * 0.75 + cosY * side * 0.55;
    this.player.deathSlideZ = cosY * 0.75 - sinY * side * 0.55;

    // Immediately broadcast downed state so online teammates see your 3D character fall down!
    if (this.net.isOnline && this.net.peers.size > 0) {
      this.net.send({
        t: 'state',
        name: this.settings.playerName,
        x: Math.round(this.player.pos.x * 100) / 100,
        y: Math.round(this.player.pos.y * 100) / 100,
        z: Math.round(this.player.pos.z * 100) / 100,
        yaw: Math.round(this.player.yaw * 100) / 100,
        pitch: Math.round(this.player.pitch * 100) / 100,
        fl: this.weapons.flashlightOn,
        wpn: this.weapons.currentId,
        hp: 0,
        alive: false,
        cr: false
      });
    }

    if (this.net.isOnline) {
      this.player.pendingGameOver = false;
      this.player.respawnTimer = 6.0;
      this._addFeed('You were downed! Respawning in 6 seconds...', 'warn');
    } else {
      // Let player fall down and hit the floor for 2.1s before showing the Mission Failed screen!
      this.player.pendingGameOver = true;
      this.player.respawnTimer = 2.1;
      this._addFeed('You collapsed! Overrun by the infected...', 'warn');
    }
  }

  _updateNearbyInteractable() {
    let best = null, bestDist = 2.65;
    for (const p of this.world.pickups) {
      if (!p.active || p.collected) continue;
      const d = Math.hypot(p.pos.x - this.player.pos.x, p.pos.z - this.player.pos.z);
      if (d < bestDist) {
        bestDist = d;
        const tag = p.kind === 'backpack' ? 'UPGRADE BAG'
          : p.kind === 'weapon' ? `PICK UP (${getWeaponBagSlots(p.weaponId)} SLOT)`
          : p.kind === 'relic' ? 'DESTROY' : 'PICK UP';
        best = { isPickup: true, id: p.id, tag, label: p.label };
      }
    }
    for (const inter of this.world.interactables) {
      if (inter.missionOnly && inter.missionOnly !== this.mission.id) continue;
      if (inter.isNmoGate && this.world.nmoGates?.[inter.id]?.opened) continue;
      if (inter.id === 'nmo_gen' && this.mission.nmo?.powerOn) continue;
      if (inter.id === 'nmo_extract' && this.mission.extractActive) continue;
      const d = Math.hypot(inter.pos.x - this.player.pos.x, inter.pos.z - this.player.pos.z);
      if (d < inter.radius && d < bestDist + 1.0) {
        bestDist = d;
        let tag = 'ACTIVATE';
        if (inter.id === 'nmo_gate_1') {
          tag = (this.selectedMapId === 'nmo_shelter' || this.selectedMapId === 'nmo_subway' || this.selectedMapId === 'nmo_hospital') ? 'SWIPE CARD'
            : (this.selectedMapId === 'nmo_canals' || this.selectedMapId === 'nmo_docks') ? 'CRANK GATE'
            : (this.selectedMapId === 'nmo_asylum' || this.selectedMapId === 'nmo_prison') ? 'UNLOCK GATE' : 'CUT CHAIN';
        } else if (inter.id === 'nmo_gate_3') {
          tag = this.selectedMapId === 'nmo_shelter' ? 'OVERRIDE'
            : this.selectedMapId === 'nmo_canals' ? 'BREAK LOCK'
            : (this.selectedMapId === 'nmo_asylum' || this.selectedMapId === 'nmo_docks') ? 'SHEAR LOCK'
            : (this.selectedMapId === 'nmo_subway' || this.selectedMapId === 'nmo_prison') ? 'CUT LOCK' : 'PRY GATE';
        } else if (inter.id === 'nmo_gate_4') {
          tag = (this.selectedMapId === 'nmo_shelter' || this.selectedMapId === 'nmo_subway' || this.selectedMapId === 'nmo_prison') ? 'WELD LOCK'
            : this.selectedMapId === 'nmo_hospital' ? 'MELT LOCK' : 'PLANT C4';
        } else if (inter.id === 'nmo_gen') tag = 'POWER UP';
        else if (inter.id === 'nmo_extract') tag = 'CALL EVAC';
        best = { isPickup: false, id: inter.id, tag, label: inter.label };
      }
    }
    this.nearestInteract = best;
    const btn = document.getElementById('btn-interact');
    if (best) {
      btn.classList.remove('hidden');
      btn.querySelector('.interact-tag').textContent = best.tag;
      document.getElementById('interact-label').textContent = best.label;
    } else {
      btn.classList.add('hidden');
    }
  }

  _updateNetworkSync(dt) {
    if (!this.net.isOnline || this.net.peers.size === 0) return;
    this.netSyncTimer += dt;
    this._netIdleTimer = (this._netIdleTimer || 0) + dt;
    const p2p = this.net.isP2PActive;
    const fastRelay = !p2p && this.net.pingMs > 0 && this.net.pingMs <= 80;
    // Ultra-responsive 18Hz on Direct P2P UDP, 12Hz on fast Asia/US relay, lean 9Hz on high-latency relay!
    const stateStep = p2p ? 0.055 : fastRelay ? 0.085 : 0.11;
    if (this.netSyncTimer >= stateStep) {
      this.netSyncTimer = 0;
      const sx = Math.round(this.player.pos.x * 100) / 100;
      const sy = Math.round(this.player.pos.y * 100) / 100;
      const sz = Math.round(this.player.pos.z * 100) / 100;
      const syaw = Math.round(this.player.yaw * 100) / 100;
      const spitch = Math.round(this.player.pitch * 100) / 100;
      const hp = Math.round(this.player.hp);
      const fl = this.weapons.flashlightOn ? 1 : 0;
      const al = this.player.alive ? 1 : 0;
      const cr = this.player.crouching ? 1 : 0;
      const sig = `${sx},${sy},${sz},${syaw},${spitch},${fl},${this.weapons.currentId},${hp},${al},${cr}`;
      if (sig !== this._lastNetStateSig || this._netIdleTimer >= 0.35) {
        this._lastNetStateSig = sig;
        this._netIdleTimer = 0;
        this.net.send({
          t: 's',
          x: sx, y: sy, z: sz, w: syaw, p: spitch,
          f: fl, g: this.weapons.currentId, h: hp, a: al, c: cr
        });
      }
    }
    if (this.net.isHost) {
      this.enemySyncTimer += dt;
      const enemyStep = p2p ? 0.085 : fastRelay ? 0.125 : 0.15;
      if (this.enemySyncTimer >= enemyStep) {
        this.enemySyncTimer = 0;
        const list = [];
        for (const en of this.enemies.values()) {
          if (!en.alive) continue;
          list.push({
            id: en.id, ty: en.type,
            x: Math.round(en.pos.x * 10) / 10, z: Math.round(en.pos.z * 10) / 10,
            y: Math.round(en.yaw * 10) / 10, h: en.hp, a: 1,
            ak: en.attackAnim > 0 ? 1 : 0, as: en.attackStyle
          });
        }
        if (list.length > 0 || this._lastEnemyListCount > 0) {
          this._lastEnemyListCount = list.length;
          this.net.send({ t: 'enemies', list });
        }
      }
    }
  }

  _updateHudUI(dt) {
    if (!this._hudCache) {
      this._hudCache = {
        perfEl: document.getElementById('hud-perf'),
        vitalsBox: document.getElementById('vitals-box'),
        barHp: document.getElementById('bar-hp'),
        valHp: document.getElementById('val-hp'),
        barStam: document.getElementById('bar-stamina'),
        bleedEl: document.getElementById('status-bleed'),
        infEl: document.getElementById('status-infect'),
        fxInf: document.getElementById('fx-infection'),
        healBtn: document.getElementById('btn-heal'),
        fxBlood: document.getElementById('fx-blood'),
        reloadPill: document.getElementById('reload-pill'),
        fxScope: document.getElementById('fx-scope'),
        chEl: document.getElementById('crosshair'),
        sqEl: document.getElementById('hud-squad-list'),
        slowTimer: 0,
        lastPerf: '', lastHp: -1, lastStam: -1, lastHeal: '', lastWpn: '', lastMag: '', lastRes: '',
        lastReload: null, lastScoped: null, lastBleed: null, lastInf: null, lastSquadHtml: '',
        lastChKey: '', lastChOp: '', lastAmmoPct: -1, lastLowAmmo: null
      };
    }
    const hc = this._hudCache;
    hc.slowTimer += dt;

    // Fast-path smooth visual bars (only mutate style/text when values visibly change)
    const hpRounded = Math.ceil(Math.max(0, this.player.hp));
    if (hpRounded !== hc.lastHp) {
      hc.lastHp = hpRounded;
      if (hc.barHp) hc.barHp.style.width = `${hpRounded}%`;
      if (hc.valHp) hc.valHp.textContent = hpRounded;
      if (hc.vitalsBox) hc.vitalsBox.classList.toggle('low-hp', hpRounded <= 30);
    }
    const stamRounded = Math.round(Math.max(0, this.player.stamina));
    if (stamRounded !== hc.lastStam) {
      hc.lastStam = stamRounded;
      if (hc.barStam) hc.barStam.style.width = `${stamRounded}%`;
    }

    this.player.bloodAlpha = Math.max(0, this.player.bloodAlpha - dt * 1.15);
    const lowHpPulse = this.player.hp < 35 ? (0.3 + 0.18 * Math.sin(this.elapsedTime * 5)) : 0;
    const bloodOp = Math.max(this.player.bloodAlpha, lowHpPulse);
    const bloodStr = bloodOp > 0.005 ? bloodOp.toFixed(2) : '0';
    if (hc.fxBlood && hc.fxBlood.style.opacity !== bloodStr) hc.fxBlood.style.opacity = bloodStr;

    const w = this.weapons.currentWeapon;
    const am = this.weapons.currentAmmo;
    const isMelee = w.type === 'melee';
    const magStr = isMelee ? '' : String(am.mag);
    const resStr = isMelee ? '' : String(am.reserve);
    const ammoPct = isMelee ? 100 : Math.round((Math.max(0, am.mag) / Math.max(1, w.magSize || 1)) * 100);
    const lowAmmo = !isMelee && ammoPct <= 25;
    if (magStr !== hc.lastMag || resStr !== hc.lastRes || ammoPct !== hc.lastAmmoPct || lowAmmo !== hc.lastLowAmmo || w.id !== hc.lastWpn) {
      hc.lastWpn = w.id;
      hc.lastMag = magStr;
      hc.lastRes = resStr;
      hc.lastAmmoPct = ammoPct;
      hc.lastLowAmmo = lowAmmo;
      const activeCard = document.querySelector(`#weapon-strip .wpn-slot[data-wpn-id="${w.id}"]`);
      if (activeCard && !isMelee) {
        const magEl = activeCard.querySelector('.ws-mag');
        const resEl = activeCard.querySelector('.ws-res');
        const fillEl = activeCard.querySelector('.ws-mag-fill');
        if (magEl) magEl.textContent = magStr;
        if (resEl) resEl.textContent = resStr;
        if (fillEl) fillEl.style.width = `${ammoPct}%`;
        activeCard.classList.toggle('low-ammo', lowAmmo);
      }
    }
    const reloading = Boolean(this.weapons.reloading);
    if (reloading !== hc.lastReload && hc.reloadPill) {
      hc.lastReload = reloading;
      hc.reloadPill.classList.toggle('hidden', !reloading);
    }

    const scoped = (this.weapons.currentId === 'sniper' || this.weapons.currentId === 'barrett') && this.weapons.adsLerp > 0.72;
    if (scoped !== hc.lastScoped && hc.fxScope) {
      hc.lastScoped = scoped;
      hc.fxScope.classList.toggle('hidden', !scoped);
    }
    if (hc.chEl) {
      if (scoped || this.settings.crosshairEnabled === false) {
        if (hc.lastChOp !== '0') { hc.lastChOp = '0'; hc.chEl.style.opacity = '0'; }
      } else {
        const moveSpd = Math.hypot(this.player.velX || 0, this.player.velZ || 0);
        const rawSpread = this.settings.crosshairDynamic !== false
          ? Math.min(11, (moveSpd * 0.75 + Math.abs(this.weapons.recoilOffset || 0) * 95) * (1 - this.weapons.adsLerp * 0.72))
          : 0;
        const dynSpread = Math.round(rawSpread * 2) * 0.5;
        const chKey = `${dynSpread}|${this.settings.crosshairStyle}|${this.settings.crosshairColor}|${this.settings.crosshairSize}|${this.settings.crosshairGap}`;
        if (chKey !== hc.lastChKey) {
          hc.lastChKey = chKey;
          this._renderCrosshairTo(hc.chEl, this.settings, dynSpread);
        }
        const baseOp = this.settings.crosshairOpacity ?? 0.9;
        const opStr = (this.weapons.ads ? baseOp * 0.40 : baseOp).toFixed(2);
        if (opStr !== hc.lastChOp) { hc.lastChOp = opStr; hc.chEl.style.opacity = opStr; }
      }
    }

    // Slow-path DOM updates (~8 Hz: perf text, status badges, squad list HTML — avoids 60Hz Blink layout thrash!)
    if (hc.slowTimer >= 0.12) {
      hc.slowTimer = 0;
      const pingStr = this.net.isP2PActive ? `⚡P2P ${this.net.pingMs || '--'}ms` : `${this.net.pingMs || '--'}ms`;
      const netText = this.net.isOnline
        ? `ROOM ${this.net.roomCode} • ${this.net.playerCount}/4 • ${pingStr}`
        : `SOLO • ${1 + this.aiBots.length} SQUAD`;
      const perfStr = `${this.currentFps} FPS • ${netText} • ${this._diff.tag}`;
      if (perfStr !== hc.lastPerf && hc.perfEl) { hc.lastPerf = perfStr; hc.perfEl.textContent = perfStr; }

      const bleeding = Boolean(this.player.bleeding);
      const infected = Boolean(this.player.infected);
      if (bleeding !== hc.lastBleed && hc.bleedEl) { hc.lastBleed = bleeding; hc.bleedEl.classList.toggle('hidden', !bleeding); }
      if (infected !== hc.lastInf && hc.infEl) { hc.lastInf = infected; hc.infEl.classList.toggle('hidden', !infected); }
      if (hc.fxInf) {
        const infOp = infected ? Math.min(0.88, 0.25 + this.player.infectionLevel * 0.65 + Math.sin(this.elapsedTime * 3.2) * 0.08) : 0;
        const infStr = infOp > 0.005 ? infOp.toFixed(2) : '0';
        if (hc.fxInf.style.opacity !== infStr) hc.fxInf.style.opacity = infStr;
      }
      if (hc.healBtn) {
        let healTxt, urgent;
        if (bleeding) { healTxt = `🩹 STOP BLEED (${this.player.bandages})`; urgent = true; }
        else if (infected) { healTxt = `💊 PHALANX (${this.player.pills})`; urgent = true; }
        else { healTxt = `🩹 BANDAGE (${this.player.bandages})`; urgent = false; }
        if (healTxt !== hc.lastHeal) {
          hc.lastHeal = healTxt;
          hc.healBtn.textContent = healTxt;
          hc.healBtn.classList.toggle('urgent', urgent);
        }
      }
      if (hc.sqEl) {
        let squadHtml = '';
        for (const m of this.remotePlayers.values()) {
          const hp = Math.ceil(m.hp);
          const col = !m.alive ? '#ff4242' : hp <= 35 ? '#ff5252' : hp <= 65 ? '#f5b841' : '#43c57b';
          const txt = m.alive ? `${hp}%` : 'DOWN';
          squadHtml += `<div class="sq-pip"><span>${m.alive && m.flashlightOn ? '🔦' : '⚫'}</span><span>${m.name}</span><span style="color:${col}">${txt}</span></div>`;
        }
        for (let i = 0; i < this.aiBots.length; i++) {
          const m = this.aiBots[i];
          const hp = Math.ceil(m.hp);
          const col = !m.alive ? '#ff4242' : hp <= 35 ? '#ff5252' : hp <= 65 ? '#f5b841' : '#43c57b';
          const txt = m.alive ? `${hp}%` : 'DOWN';
          squadHtml += `<div class="sq-pip"><span>${m.alive && m.flashlightOn ? '🔦' : '⚫'}</span><span>${m.name}</span><span style="color:${col}">${txt}</span></div>`;
        }
        if (squadHtml !== hc.lastSquadHtml) {
          hc.lastSquadHtml = squadHtml;
          hc.sqEl.innerHTML = squadHtml;
        }
      }
      if (this.mission && this.mission.isNmo) {
        this._updateMissionHud();
      }
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__blackoutGame = new BlackoutGame();
  if ('serviceWorker' in navigator && location.protocol === 'https:' && location.hostname !== 'blackout.local') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
});
