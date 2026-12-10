/* =========================================================================
 * game.js — 「PARALLEL CITY : 차원 렌즈」 코어 게임 루프 + UI
 * -------------------------------------------------------------------------
 *  · 뱀파이어 서바이벌 스타일 솔로 전투 (모바일 세로 우선 / PC 키·마우스)
 *  · 무기 선택 → 레벨업은 '기본 공격'만 강화
 *  · 스킬은 몹 드롭 스킬북으로만 습득 (기본 3슬롯 / 각성 시 5슬롯)
 *  · 카메라 스카우터(차원 렌즈)는 v1 필수. 카메라 권한 없이는 시작 불가.
 *  · 녹화·캡처 UI 없음.
 * ========================================================================= */

import {
  CONFIG, AWAKENING, RELICS, DROPS, PROGRESSION, LORE, LENS_CARDS,
  MUNDANE_PERSONAS, AVATAR_PRESETS,
} from './src/data/config.js';
import { WEAPONS, WEAPON_ORDER } from './src/data/weapons.js';
import { SKILLS, SKILL_ORDER } from './src/data/skills.js';
import { ENEMY_TYPES, ENEMY_SCHEDULE } from './src/data/enemies.js';
import { SpriteBank } from './src/data/sprites.js';
import {
  SecretSpotAdapter, RealtimeScouterAdapter, MockAdapter, createPlayerId, DEMO_ORIGIN,
} from './adapters.js';
import {
  ScouterView, SimulatedSensorSource, SensorRegistry, HeadingProvider,
} from './scouter.js';

const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
const shortRad = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const norm360 = (d) => ((d % 360) + 360) % 360;
const fmtTime = (s) => {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};
const $ = (sel, root = document) => root.querySelector(sel);

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* =========================================================================
 * 입력 — 키보드(WASD/방향키) + 터치 조이스틱 + 마우스 조준
 * ========================================================================= */
class Input {
  constructor(el) {
    this.el = el;
    this.keys = new Set();
    this.joy = { x: 0, y: 0, active: false };
    this.aim = null;
    this.pointerId = null;
    this._bind();
  }

  _bind() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      this.keys.add(k === 'arrowup' ? 'w' : k === 'arrowdown' ? 's' : k === 'arrowleft' ? 'a' : k === 'arrowright' ? 'd' : k);
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      this.keys.delete(k === 'arrowup' ? 'w' : k === 'arrowdown' ? 's' : k === 'arrowleft' ? 'a' : k === 'arrowright' ? 'd' : k);
    });

    const pad = this.el;
    if (!pad) return;
    const knob = pad.querySelector('.joy-knob');
    const setFrom = (clientX, clientY) => {
      const r = pad.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const max = r.width * 0.42;
      const len = Math.hypot(dx, dy);
      if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
      this.joy.x = dx / max;
      this.joy.y = dy / max;
      this.joy.active = true;
      if (knob) knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    const end = () => {
      this.joy.x = 0; this.joy.y = 0; this.joy.active = false;
      if (knob) knob.style.transform = 'translate(0px, 0px)';
      this.pointerId = null;
    };
    pad.addEventListener('pointerdown', (e) => {
      this.pointerId = e.pointerId;
      pad.setPointerCapture(e.pointerId);
      setFrom(e.clientX, e.clientY);
    });
    pad.addEventListener('pointermove', (e) => {
      if (this.pointerId !== e.pointerId) return;
      setFrom(e.clientX, e.clientY);
    });
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', end);
    pad.addEventListener('lostpointercapture', end);
  }

  vector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('a')) x -= 1;
    if (this.keys.has('d')) x += 1;
    if (this.keys.has('w')) y -= 1;
    if (this.keys.has('s')) y += 1;
    if (this.joy.active) { x += this.joy.x; y += this.joy.y; }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y, len: Math.min(1, len) };
  }

  reset() {
    this.keys.clear();
    this.joy = { x: 0, y: 0, active: false };
  }
}

/* =========================================================================
 * Game
 * ========================================================================= */
class Game {
  constructor() {
    this.sprites = new SpriteBank();
    this.playerId = createPlayerId();
    this.dom = {};
    this.state = {
      screen: 'boot',
      mode: 'preview',
      phase: 'idle',
      pausedByScouter: false,
      t: 0,
      geo: { origin: { ...DEMO_ORIGIN }, lat: DEMO_ORIGIN.lat, lng: DEMO_ORIGIN.lng, accuracy: 25, heading: 0 },
      nearby: [],
      spots: [],
      markers: [],
      claimed: new Set(),
      hasUnclaimed: false,
      transport: 'mock',
      spotTransport: 'mock',
      killCount: 0,
      nearbyToastAt: -99,
      lastNearbyIds: new Set(),
      /* 주변 노출(프레즌스 공유)은 기본 OFF = 스텔스. 명시적 옵트인 필요. */
      sharePresence: false,
    };
    this.cameraPermission = false;
    this.player = null;
    this.enemies = [];
    this.projectiles = [];
    this.gems = [];
    this.pickups = [];
    this.effects = [];
    this.texts = [];
    this.clouds = [];
    this.strikes = [];
    this.secretMarkers = [];
    this.props = [];
    this.acc = 0;
    this.lastTs = 0;
    this.hudAcc = 0;
    this.spotTimer = 0;
    this.saveTimer = 0;
    this.running = false;
    this.camera = null;
    this.simSensor = null;
    this.sensor = null;
    this.heading = new HeadingProvider();
    this.scouter = null;
    this.paused = false;
    this.shake = 0;
    this.flash = 0;
    this.debugInvincible = false;
    this._spotPolling = false;
    this._started = false;
  }

  /* ---------------------------------------------------------------- init */
  async init() {
    this._cacheDom();
    this._buildProps();
    this.input = new Input($('#joystick'));
    this._bindUi();
    this._bindKeys();
    this._setupScouter();
    this._setupCanvas();

    const probe = await this._probeCamera();
    this._renderBootProbe(probe);

    this.lastTs = performance.now();
    requestAnimationFrame((ts) => this._frame(ts));

    this._exposeDebugApi();
    this._showScreen('boot');
  }

  _cacheDom() {
    const ids = [
      'screenBoot', 'screenWeapon', 'screenGame', 'screenScouter',
      'bootProbe', 'btnCameraStart', 'btnRetryCamera', 'btnPreviewStart',
      'permissionPanel', 'permissionTitle', 'permissionBody', 'permissionCode',
      'bootError', 'previewNote', 'weaponGrid', 'btnWeaponBack',
      'gameCanvas', 'hud', 'hpFill', 'hpText', 'mpFill', 'mpText', 'xpFill',
      'lvText', 'timeText', 'killText', 'profFill', 'profText', 'profLabel', 'modeBadge2',
      'skillSlots', 'btnScouter', 'btnPause', 'radarCanvas', 'toastLayer',
      'btnStealth', 'stealthLabel', 'btnLensShare', 'lensShareLabel',
      'bannerLayer', 'modeBadge', 'transportBadge', 'nearbyCount', 'riftHint',
      'scouterRoot', 'scouterVideo', 'scouterSim', 'scouterOverlay', 'scouterRadar',
      'lensMode', 'lensTransport', 'lensHeading', 'lensCount', 'lensMasked',
      'lensStatus', 'lensPlayers', 'lensSpots', 'lensEmpty', 'lensSpotsEmpty',
      'btnLensScan', 'btnLensClose', 'lensTransportLine',
      'modalLayer', 'pauseModal', 'btnResume', 'btnPauseScouter', 'btnHelp', 'btnQuit',
      'replaceModal', 'replaceList', 'replaceNew', 'btnReplaceDiscard',
      'resultModal', 'resultTitle', 'resultStats', 'btnRestart', 'btnChangeWeapon',
      'helpModal', 'btnHelpClose', 'loadingScreen',
    ];
    for (const id of ids) this.dom[id] = document.getElementById(id);
  }

  _bindUi() {
    const d = this.dom;
    d.btnCameraStart.addEventListener('click', () => this._requestCamera());
    d.btnRetryCamera.addEventListener('click', () => this._requestCamera());
    d.btnPreviewStart.addEventListener('click', () => this._enterPreview());
    d.btnWeaponBack.addEventListener('click', () => this._showScreen('boot'));
    d.btnScouter.addEventListener('click', () => this.openScouter());
    d.btnPause.addEventListener('click', () => this._togglePause());
    d.btnStealth.addEventListener('click', () => this._togglePresence(!this.state.sharePresence));
    d.btnResume.addEventListener('click', () => this._togglePause(false));
    d.btnPauseScouter.addEventListener('click', () => { this._hideModals(); this.openScouter(); });
    d.btnHelp.addEventListener('click', () => {
      this.dom.helpModal.classList.add('open');
      this.dom.modalLayer.classList.add('open');
    });
    d.btnHelpClose.addEventListener('click', () => {
      this.dom.helpModal.classList.remove('open');
      this.dom.modalLayer.classList.remove('open');
    });
    d.btnQuit.addEventListener('click', () => {
      this._hideModals();
      this._stopRun();
      this._showScreen('boot');
    });
    d.btnReplaceDiscard.addEventListener('click', () => this._resolveReplace(null));
    d.btnRestart.addEventListener('click', () => {
      this._hideModals();
      this.startRun(this.player ? this.player.weaponId : 'neon_cutter');
    });
    d.btnChangeWeapon.addEventListener('click', () => {
      this._hideModals();
      this._stopRun();
      this._showScreen('weapon');
    });

    d.screenGame.addEventListener('pointerdown', (e) => {
      const slot = e.target.closest('[data-skill-slot]');
      if (slot) this._toggleSkill(Number(slot.dataset.skillSlot));
    });

    window.addEventListener('resize', () => {
      this._setupCanvas();
      if (this.scouter) this.scouter.resize(true);
    });

    /* 배터리·과열 방지: 탭이 가려지면 카메라 스트림을 즉시 끊는다. */
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.camera && this.camera.running) {
        this.camera.stop();
        if (this.scouter.open) this.closeScouter();
      }
    });
  }

  _bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (this.state.screen !== 'game') return;
      const k = e.key.toLowerCase();
      if (k >= '1' && k <= '5') this._toggleSkill(Number(k) - 1);
      if (k === 'q') { if (this.scouter.open) this.closeScouter(); else this.openScouter(); }
      if (k === 'escape') {
        if (this.scouter.open) this.closeScouter();
        else if (this.dom.replaceModal.classList.contains('open')) { /* 교체는 강제 선택 */ }
        else this._togglePause();
      }
    });
  }

  _setupScouter() {
    this.scouter = new ScouterView({
      sprites: this.sprites,
      els: {
        root: this.dom.scouterRoot,
        video: this.dom.scouterVideo,
        overlay: this.dom.scouterOverlay,
        radar: this.dom.scouterRadar,
        headingEl: this.dom.lensHeading,
        countEl: this.dom.lensCount,
        modeEl: this.dom.lensMode,
        transportEl: this.dom.lensTransport,
        maskedEl: this.dom.lensMasked,
        statusEl: this.dom.lensStatus,
        playersEl: this.dom.lensPlayers,
        spotsEl: this.dom.lensSpots,
        emptyEl: this.dom.lensEmpty,
        spotsEmptyEl: this.dom.lensSpotsEmpty,
        btnScan: this.dom.btnLensScan,
        btnClose: this.dom.btnLensClose,
        btnShare: this.dom.btnLensShare,
        shareLabel: this.dom.lensShareLabel,
      },
      onClose: () => this.closeScouter(),
      onScan: () => this._sfxScan(),
      onToggleShare: (on) => this._togglePresence(on),
    });
    this.scouter.setShareState(false);
  }

  _setupCanvas() {
    const c = this.dom.gameCanvas;
    if (!c) return;
    const rect = c.parentElement.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(rect.width * this.dpr);
    c.height = Math.round(rect.height * this.dpr);
    c.style.width = rect.width + 'px';
    c.style.height = rect.height + 'px';
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    this.viewW = rect.width;
    this.viewH = rect.height;
    if (this.scouter) this.scouter.resize();
  }

  _showScreen(name) {
    this.state.screen = name;
    for (const s of ['screenBoot', 'screenWeapon', 'screenGame']) {
      const el = this.dom[s];
      if (el) el.classList.toggle('active', s === 'screen' + name[0].toUpperCase() + name.slice(1));
    }
    if (name === 'game') this._setupCanvas();
  }

  /* --------------------------------------------------------------- boot */
  async _probeCamera() {
    try {
      const { CameraSensorSource } = await import('./scouter.js');
      const probe = await CameraSensorSource.probe();
      this.cameraSupported = probe.supported;
      return probe;
    } catch (e) {
      return { supported: false, cameras: 0 };
    }
  }

  _renderBootProbe(probe) {
    const el = this.dom.bootProbe;
    if (!el) return;
    if (!probe.supported) {
      el.textContent = '이 브라우저에서는 카메라 API를 쓸 수 없습니다 (HTTPS 또는 localhost 필요).';
      el.dataset.state = 'warn';
    } else {
      el.textContent = probe.cameras > 0
        ? `카메라 ${probe.cameras}대 감지 · 후면 카메라 사용`
        : '카메라 API 사용 가능 · 권한 허용 후 시작';
      el.dataset.state = 'ok';
    }
  }

  async _requestCamera() {
    const d = this.dom;
    d.bootError.hidden = true;
    d.permissionPanel.classList.remove('open');
    d.btnCameraStart.disabled = true;
    d.btnCameraStart.textContent = '권한 확인 중…';

    if (!this.camera) {
      const { CameraSensorSource } = await import('./scouter.js');
      this.camera = new CameraSensorSource({ video: this.dom.scouterVideo });
    }
    try {
      await this.camera.start();
      /* ★ 배터리·과열 방지 : 권한 확인 직후 스트림을 즉시 종료한다.
       *   실제 영상은 [차원 렌즈] 모드에서만 켜진다. */
      await this.camera.stop();
      this.cameraPermission = true;
      this.sensor = this.camera;
      this.state.mode = 'camera';
      this._setModeBadges();
      d.btnCameraStart.textContent = '차원 렌즈 연결됨';
      this._toast('카메라 권한 확인 완료 — 전투 중에는 카메라가 꺼져 있습니다', 'lens', 3200);
      this._showScreen('weapon');
      this._renderWeaponCards();
    } catch (err) {
      const code = err && err.code || 'CAMERA_FAILED';
      this._showPermissionHelp(code);
    } finally {
      d.btnCameraStart.disabled = false;
      if (this.state.screen === 'boot') d.btnCameraStart.textContent = '카메라 권한 허용하고 시작';
    }
  }

  _showPermissionHelp(code) {
    const d = this.dom;
    const map = {
      PERMISSION_DENIED: {
        title: '카메라 권한이 거부되었습니다',
        body: '이 게임은 차원 렌즈(카메라 스카우터)가 v1 필수입니다. 주소창의 자물쇠 아이콘 → 카메라 → "허용"으로 바꾼 뒤 다시 시도해 주세요. 권한 없이는 게임을 시작할 수 없습니다.',
      },
      NO_DEVICE: {
        title: '카메라를 찾을 수 없습니다',
        body: '이 기기에 사용할 수 있는 카메라가 없습니다. 스마트폰에서 열거나, 확인용으로 아래 프리뷰 시뮬레이션 모드를 사용해 주세요.',
      },
      CAMERA_UNSUPPORTED: {
        title: '이 환경에서는 카메라를 쓸 수 없습니다',
        body: 'HTTPS 또는 localhost에서 열어야 카메라 권한을 요청할 수 있습니다. GitHub Pages(HTTPS) 배포에서는 정상 동작합니다.',
      },
      CAMERA_FAILED: {
        title: '카메라를 열지 못했습니다',
        body: '다른 앱이 카메라를 쓰고 있거나 브라우저가 차단했을 수 있습니다. 잠시 후 다시 시도해 주세요.',
      },
    };
    const info = map[code] || map.CAMERA_FAILED;
    d.permissionTitle.textContent = info.title;
    d.permissionBody.textContent = info.body;
    d.permissionCode.textContent = `code: ${code}`;
    d.permissionPanel.classList.add('open');
    d.bootError.hidden = false;
    d.bootError.textContent = `${info.title} — 프리뷰 모드로는 UI 확인이 가능합니다.`;
  }

  _enterPreview() {
    /* 명시적으로 구분된 개발/프리뷰 보조 옵션 (실제 카메라 아님) */
    this.state.mode = 'preview';
    this._setModeBadges();
    this._showScreen('weapon');
    this._renderWeaponCards();
  }

  _setModeBadges() {
    const preview = this.state.mode === 'preview';
    for (const el of [this.dom.modeBadge, this.dom.modeBadge2, this.dom.lensMode]) {
      if (!el) continue;
      el.textContent = preview ? 'PREVIEW' : 'CAMERA';
      el.dataset.mode = this.state.mode;
    }
    if (this.dom.previewNote) this.dom.previewNote.hidden = !preview;
  }

  /* ------------------------------------------------------- weapon select */
  _renderWeaponCards() {
    const grid = this.dom.weaponGrid;
    grid.innerHTML = '';
    for (const id of WEAPON_ORDER) {
      const w = WEAPONS[id];
      const card = document.createElement('button');
      card.className = 'weapon-card';
      card.type = 'button';
      card.style.setProperty('--accent', w.accent);
      card.innerHTML = `
        <div class="weapon-card__art"><canvas class="pixel-canvas"></canvas></div>
        <div class="weapon-card__name">${w.name.ko}<span>${w.name.en}</span></div>
        <div class="weapon-card__tag">${w.tagline.ko}</div>
        <div class="weapon-card__gag">
          <span class="gag-real">현실 · ${w.reality.ko}</span>
          <span class="gag-hero">차원 · ${w.epithet.ko}</span>
        </div>
        <div class="weapon-card__stats">
          <span>DMG <b>${w.stats.damage}</b></span>
          <span>RATE <b>${(1 / w.stats.cooldown).toFixed(1)}/s</b></span>
          <span>RNG <b>${Math.round(w.stats.range)}</b></span>
        </div>
        <div class="weapon-card__desc">${w.desc.ko}</div>
        <div class="weapon-card__cta">이 무기로 차원에 진입</div>`;
      const canvas = card.querySelector('canvas');
      this._paintSpriteTo(canvas, w.sprite, 4);
      card.addEventListener('click', () => this.startRun(id));
      grid.appendChild(card);
    }
  }

  _paintSpriteTo(canvas, name, scale = 4) {
    const src = this.sprites.get(name);
    if (!src) return;
    canvas.width = src.width * scale;
    canvas.height = src.height * scale;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  }

  /* ----------------------------------------------------------- run setup */
  async startRun(weaponId) {
    const previous = this.player ? this.player.weaponId : null;
    this.player = this._createPlayer(weaponId || previous || 'neon_cutter');
    this._resetWorld();
    this.state.phase = 'running';
    this.state.t = 0;
    this.state.killCount = 0;
    this.state.claimed.clear();
    this.state.spots = [];
    this.state.markers = [];
    this.state.nearby = [];
    this.state.lastNearbyIds.clear();
    this.state.pausedByScouter = false;
    this.state.sharePresence = !!this.state.sharePresence;
    this.state.geo = {
      origin: { ...DEMO_ORIGIN },
      lat: DEMO_ORIGIN.lat,
      lng: DEMO_ORIGIN.lng,
      accuracy: 25,
      heading: 0,
    };

    if (this.state.mode === 'camera' && !this.cameraPermission) {
      this.dom.bootError.hidden = false;
      this.dom.bootError.textContent = '카메라 권한 확인이 필요합니다 — 먼저 카메라 권한을 허용해 주세요.';
      this._showScreen('boot');
      return;
    }

    this._showScreen('game');
    this._hideModals();
    this.scouter.reset();
    this.scouter.setVisible(false);
    this._buildSkillSlots();
    this._setModeBadges();

    /* 센서 준비 — 전투 중에는 카메라 스트림을 켜지 않는다(스트림 OFF). */
    if (this.state.mode === 'camera' && this.camera) {
      this.sensor = this.camera;
      if (this.camera.running) this.camera.stop();
      this.dom.scouterVideo.classList.remove('hidden');
      this.dom.scouterSim.classList.add('hidden');
      this.heading.enable().catch(() => {});
    } else {
      if (!this.simSensor) {
        this.simSensor = new SimulatedSensorSource({ canvas: this.dom.scouterSim });
      }
      this.sensor = this.simSensor;
      await this.simSensor.start();
      this.dom.scouterVideo.classList.add('hidden');
      this.dom.scouterSim.classList.remove('hidden');
    }

    /* 위치: 실제 GPS가 있으면 기준점으로 사용(없으면 데모 좌표) */
    await this._resolveOrigin();

    /* 백엔드 어댑터 */
    const cfg = window.RPG_CONFIG || {};
    this.mock = new MockAdapter({ origin: this.state.geo.origin });
    this.secretApi = new SecretSpotAdapter({
      playerId: this.playerId, mock: this.mock,
      baseUrl: cfg.apiBase || '', apiKey: cfg.apiKey || '',
    });
    this.scouterApi = new RealtimeScouterAdapter({
      playerId: this.playerId, mock: this.mock, intervalMs: 3000,
      baseUrl: cfg.apiBase || '', apiKey: cfg.apiKey || '',
    });
    this.scouterApi.onNearbyPlayers((players) => this._onNearbyPlayers(players));
    this.scouterApi.setPresenceSharing(this.state.sharePresence);
    this.scouterApi.start(() => this._presence());
    this._updateShareUi();

    this.spotTimer = 0;
    this._pollSecretSpots();
    this.input.reset();
    this.shake = 0;

    this._spawnInitialWave();
    this._toast(`${LORE.lens.ko} ON — ${LORE.lensOn.ko}`, 'lens', 4200);
    this._banner('차원 진입', LORE.hook.ko, 3600);
    this._updateHud(true);
  }

  _createPlayer(weaponId) {
    const hp = CONFIG.player.maxHp;
    return {
      x: 0, y: 0,
      hp, maxHp: hp,
      mp: CONFIG.player.maxMp, maxMp: CONFIG.player.maxMp,
      level: 1, xp: 0, xpNext: PROGRESSION.xpToNext(1),
      weaponId,
      weaponProf: { points: 0, level: 0 },
      skills: [],
      slotCap: CONFIG.skillSlots.base,
      awakened: false,
      relics: [],
      stats: { damageMul: 1, speedMul: 1, maxHpMul: 1, hpRegen: 0, mpRegen: 0, pickupMul: 0, attackSpeedMul: 1 },
      shield: 0, shieldTimer: 0,
      overclock: 0,
      facing: -Math.PI / 2,
      attackCd: 0.2,
      invuln: 0.6,
      bob: 0,
    };
  }

  async _resolveOrigin() {
    if (this.state.mode !== 'camera' || !navigator.geolocation) return;
    await new Promise((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      const timer = setTimeout(finish, 2500);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          clearTimeout(timer);
          this.state.geo.origin = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          this.state.geo.accuracy = Math.round(pos.coords.accuracy || 25);
          if (!done) { done = true; resolve(); }
        },
        () => { clearTimeout(timer); finish(); },
        { enableHighAccuracy: true, timeout: 2400, maximumAge: 60000 },
      );
    });
    this.state.geo.lat = this.state.geo.origin.lat;
    this.state.geo.lng = this.state.geo.origin.lng;
  }

  _resetWorld() {
    this.enemies = [];
    this.projectiles = [];
    this.gems = [];
    this.pickups = [];
    this.effects = [];
    this.texts = [];
    this.clouds = [];
    this.strikes = [];
    this.secretMarkers = [];
    this.state.spots = [];
    this.state.killCount = 0;
    this._enemyId = 0;
    this._headingSim = 15;
    this.spawnTimer = 0.8;
    this.eliteTimer = 25;
    this.bossSpawned = false;
    this.stats = { damageDealt: 0, kills: 0, items: 0 };
    this.acc = 0;
  }

  _stopRun() {
    this.state.phase = 'idle';
    this.state.pausedByScouter = false;
    this.scouter.setVisible(false);
    if (this.camera && this.camera.running) this.camera.stop();
    if (this.scouterApi) this.scouterApi.stop();
    this.heading.disable();
    this.enemies = [];
    this.projectiles = [];
    this.gems = [];
    this.pickups = [];
  }

  _buildProps() {
    const rng = mulberry32(20261210);
    const kinds = ['puddle', 'crack', 'manhole', 'lamp', 'sign', 'crate', 'roadline', 'roadline', 'tree', 'tree'];
    this.props = [];
    for (let i = 0; i < 640; i++) {
      this.props.push({
        kind: kinds[(rng() * kinds.length) | 0],
        x: (rng() - 0.5) * 2600,
        y: (rng() - 0.5) * 2600,
        r: 8 + rng() * 40,
        hue: rng(),
      });
    }
  }

  /* --------------------------------------------------------------- loop */
  _frame(ts) {
    const dt = clamp((ts - this.lastTs) / 1000, 0, 0.05);
    this.lastTs = ts;

    if (this.state.screen === 'game') {
      if (this.scouter.open) {
        this._updateScouter(dt);
      } else if (this.state.phase === 'running') {
        this.acc += dt;
        let guard = 0;
        const STEP = 1 / 60;
        while (this.acc >= STEP && guard < 5) {
          this._step(STEP);
          this.acc -= STEP;
          guard++;
        }
        this._render(dt);
        this.hudAcc += dt;
        if (this.hudAcc > 0.1) { this.hudAcc = 0; this._updateHud(); }
      } else {
        this._render(dt);
      }
    }
    requestAnimationFrame((t) => this._frame(t));
  }

  _updateScouter(dt) {
    const heading = this.state.mode === 'camera'
      ? (this.heading.read() != null ? this.heading.read() : this._driftHeading(dt))
      : this._driftHeading(dt);
    this.state.geo.heading = heading;
    this.scouter.update(dt, {
      heading,
      sensorTick: this.sensor ? (d, h) => {
        if (this.sensor.tick) this.sensor.tick(d, h);
      } : null,
    });
  }

  _driftHeading(dt) {
    this._headingSim = (this._headingSim == null ? 15 : this._headingSim) + dt * 3;
    return norm360(this._headingSim);
  }

  /* --------------------------------------------------------------- step */
  _step(dt) {
    const p = this.player;
    if (!p || this.state.phase !== 'running') return;
    const s = this.state;
    s.t += dt;

    /* 이동 */
    const v = this.input.vector();
    const speed = CONFIG.player.speed * (1 + p.stats.speedMul);
    if (v.len > 0.01) {
      p.x += v.x * speed * dt;
      p.y += v.y * speed * dt;
      p.bob += dt * 10;
      /* 마우스 조준이 없으면 이동 방향을 바라봄 */
      if (!this.input.aim) p.facing = Math.atan2(v.y, v.x);
    } else {
      p.bob += dt * 2;
    }
    const B = CONFIG.world.bounds / 2;
    p.x = clamp(p.x, -B, B);
    p.y = clamp(p.y, -B, B);

    /* 현실 좌표 매핑 */
    this._syncGeo();

    /* 상태 이상 타이머 */
    p.invuln = Math.max(0, p.invuln - dt);
    p.shieldTimer = Math.max(0, p.shieldTimer - dt);
    if (p.shieldTimer <= 0) p.shield = 0;
    p.overclock = Math.max(0, p.overclock - dt);
    p.hp = Math.min(p.maxHp, p.hp + (CONFIG.player.hpRegen + p.stats.hpRegen) * dt);
    p.mp = Math.min(p.maxMp, p.mp + (CONFIG.player.mpRegen + p.stats.mpRegen) * dt);

    /* 기본 공격 */
    p.attackCd -= dt;
    if (p.attackCd <= 0) {
      const stats = this._basicStats();
      if (this._hasTargetInRange(stats.range * 1.1)) {
        this._performBasicAttack(stats);
        p.attackCd = stats.cooldown;
      } else {
        p.attackCd = 0.08;
      }
    }

    /* 스킬 자동 시전 */
    this._updateSkills(dt);

    this._updateEnemies(dt);
    this._updateProjectiles(dt);
    this._updateClouds(dt);
    this._updateStrikes(dt);
    this._updatePickups(dt);
    this._updateEffects(dt);
    this._updateSpawner(dt);

    /* 스팟 폴링 */
    this.spotTimer -= dt;
    if (this.spotTimer <= 0) {
      this.spotTimer = CONFIG.scouter.pollSeconds;
      this._pollSecretSpots();
    }

    /* 저장 */
    this.saveTimer += dt;
    if (this.saveTimer > 30) {
      this.saveTimer = 0;
      this._saveProgress();
    }

    this.shake = Math.max(0, this.shake - dt * 6);
    this.flash = Math.max(0, this.flash - dt * 4);
  }

  /* ------------------------------------------------------------ geo sync */
  _syncGeo() {
    const p = this.player;
    const g = this.state.geo;
    const mpu = CONFIG.world.metersPerUnit;
    const north = -p.y * mpu;
    const east = p.x * mpu;
    g.lat = g.origin.lat + north / 111320;
    g.lng = g.origin.lng + east / (111320 * Math.cos(g.origin.lat * RAD));
  }

  _presence() {
    const p = this.player;
    const g = this.state.geo;
    return {
      playerId: this.playerId,
      lat: g.lat,
      lng: g.lng,
      headingDeg: Math.round(norm360(g.heading)),
      level: p ? p.level : 1,
      weaponId: p ? p.weaponId : 'neon_cutter',
      skillCount: p ? p.skills.length : 0,
      isAwakened: p ? p.awakened : false,
    };
  }

  /* ---------------------------------------------------------- 기본 공격 */
  _basicStats() {
    const p = this.player;
    const w = WEAPONS[p.weaponId];
    const lv = p.level;
    let dmg = w.stats.damage * (1 + w.perLevel.damage * (lv - 1));
    let cd = w.stats.cooldown * Math.max(0.45, 1 + w.perLevel.cooldown * (lv - 1));
    let range = w.stats.range * (1 + w.perLevel.range * (lv - 1));
    let arc = w.stats.arcDeg;
    let projectiles = w.stats.projectiles || 1;
    let pierce = w.stats.pierce || 0;
    let splash = w.stats.splash || 0;
    let hits = w.stats.hits || 1;
    let ringDamage = 0.4;
    let stun = 0;
    let shockwave = false;
    let lunge = 0;

    for (const m of w.milestones) {
      if (lv < m.lv) continue;
      if (m.kind === 'arc') arc += m.value;
      if (m.kind === 'projectiles') projectiles = Math.max(projectiles, m.value);
      if (m.kind === 'pierce') pierce += m.value;
      if (m.kind === 'splash') splash *= m.value;
      if (m.kind === 'hits') hits = Math.max(hits, m.value);
      if (m.kind === 'ringDamage') ringDamage += m.value;
      if (m.kind === 'stun') stun = m.value;
      if (m.kind === 'shockwave') shockwave = true;
      if (m.kind === 'lunge') lunge = m.value;
    }

    dmg *= 1 + p.weaponProf.level * PROGRESSION.weaponProf.damagePerLevel;
    cd *= 1 - p.weaponProf.level * PROGRESSION.weaponProf.speedPerLevel;
    dmg *= p.stats.damageMul;
    if (p.overclock > 0) cd /= 1 + SKILLS.overclock.attackSpeed;
    cd /= Math.max(0.2, p.stats.attackSpeedMul);

    return { damage: dmg, cooldown: Math.max(0.07, cd), range, arc, projectiles, pierce, splash, hits, shockwave, ringDamage, stun, lunge };
  }

  _nearestEnemy(maxDist = 1e9) {
    const p = this.player;
    let best = null;
    let bd = maxDist * maxDist;
    for (const e of this.enemies) {
      const d = dist2(p.x, p.y, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  _hasTargetInRange(range) {
    const p = this.player;
    const r = range * range;
    for (const e of this.enemies) {
      if (dist2(p.x, p.y, e.x, e.y) < r + e.r * e.r) return true;
    }
    return false;
  }

  _aimAngle() {
    const p = this.player;
    if (this.input.aim) {
      const a = Math.atan2(this.input.aim.y - this.viewH / 2, this.input.aim.x - this.viewW / 2);
      return a;
    }
    const target = this._nearestEnemy(700);
    if (target) return Math.atan2(target.y - p.y, target.x - p.x);
    const v = this.input.vector();
    if (v.len > 0.1) return Math.atan2(v.y, v.x);
    return p.facing;
  }

  _performBasicAttack(stats) {
    const p = this.player;
    const w = WEAPONS[p.weaponId];
    const angle = this._aimAngle();
    p.facing = angle;
    let hits = 0;

    if (w.id === 'signal_bow') {
      const n = stats.projectiles;
      const spread = 7 * RAD;
      for (let i = 0; i < n; i++) {
        const a = angle + (i - (n - 1) / 2) * spread;
        this.projectiles.push({
          x: p.x + Math.cos(a) * 18,
          y: p.y + Math.sin(a) * 18,
          vx: Math.cos(a) * 660,
          vy: Math.sin(a) * 660,
          r: 5,
          damage: stats.damage,
          pierce: stats.pierce,
          hitsLeft: 1 + stats.pierce,
          hitIds: new Set(),
          color: '#f59e0b',
          kind: 'arrow',
          life: 1.2,
          angle: a,
        });
      }
      this._effect({ kind: 'muzzle', x: p.x + Math.cos(angle) * 20, y: p.y + Math.sin(angle) * 20, angle, t: 0, dur: 0.12, color: '#f59e0b' });
      this._gainWeaponProf(1, 0);
      return;
    }

    if (w.id === 'arc_bat') {
      hits = this._damageArc(angle, stats.arc, stats.range, stats.damage, 320, stats.stun);
      const ringR = stats.splash * (1 + p.weaponProf.level * 0.01);
      this._damageCircle(p.x, p.y, ringR, stats.damage * stats.ringDamage, 260);
      this._effect({ kind: 'ring', x: p.x, y: p.y, r0: 24, r1: ringR, t: 0, dur: 0.35, color: '#7c3aed' });
      this._effect({ kind: 'slash', x: p.x, y: p.y, angle, arc: stats.arc * RAD, range: stats.range, t: 0, dur: 0.2, color: '#7c3aed' });
      this.shake = Math.min(6, this.shake + 1.6);
      this._gainWeaponProf(1, hits);
      return;
    }

    if (w.id === 'pulse_knuckle') {
      for (let i = 0; i < stats.hits; i++) {
        const a = angle + rand(-0.12, 0.12);
        hits += this._damageArc(a, stats.arc, stats.range, stats.damage, 60, 0);
        this._effect({ kind: 'jab', x: p.x + Math.cos(a) * 34, y: p.y + Math.sin(a) * 34, angle: a, t: 0, dur: 0.1, color: '#db2777' });
      }
      if (stats.lunge > 0) {
        p.x += Math.cos(angle) * stats.lunge;
        p.y += Math.sin(angle) * stats.lunge;
      }
      this._gainWeaponProf(1, hits);
      return;
    }

    /* 네온 커터 기본 */
    hits = this._damageArc(angle, stats.arc, stats.range, stats.damage, 160, 0);
    this._effect({ kind: 'slash', x: p.x, y: p.y, angle, arc: stats.arc * RAD, range: stats.range, t: 0, dur: 0.18, color: '#0e7490' });
    if (stats.shockwave) {
      this._damageCircle(p.x, p.y, stats.range * 1.1, stats.damage * 0.45, 120);
      this._effect({ kind: 'ring', x: p.x, y: p.y, r0: 20, r1: stats.range * 1.1, t: 0, dur: 0.3, color: '#0e7490' });
    }
    if (stats.hits > 1) {
      this._pendingSlashes = this._pendingSlashes || [];
      this._pendingSlashes.push({ t: 0.1, angle, arc: stats.arc, range: stats.range, damage: stats.damage * 0.8 });
    }
    this._gainWeaponProf(1, hits);
  }

  _damageArc(angle, arcDeg, range, damage, knockback, stun) {
    const p = this.player;
    const half = (arcDeg * RAD) / 2;
    let hits = 0;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > range + e.r) continue;
      const a = Math.atan2(dy, dx);
      if (Math.abs(shortRad(a - angle)) > half && d > e.r + 26) continue;
      this._damageEnemy(e, damage, { knockback, angle, stun });
      hits++;
    }
    return hits;
  }

  _damageCircle(x, y, radius, damage, knockback = 0) {
    let hits = 0;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d > radius + e.r) continue;
      const a = Math.atan2(e.y - y, e.x - x);
      this._damageEnemy(e, damage, { knockback, angle: a });
      hits++;
    }
    return hits;
  }

  _gainWeaponProf(swings, hits) {
    const p = this.player;
    const cfg = PROGRESSION.weaponProf;
    p.weaponProf.points += swings * cfg.pointsPerSwing + hits * cfg.pointsPerHit;
    while (p.weaponProf.points >= cfg.pointsPerLevel && p.weaponProf.level < CONFIG.maxWeaponProficiency) {
      p.weaponProf.points -= cfg.pointsPerLevel;
      p.weaponProf.level++;
      this._toast(`무기 숙련도 LV.${p.weaponProf.level} — 피해·공격속도 상승`, 'prof');
      this._effect({ kind: 'ring', x: p.x, y: p.y, r0: 10, r1: 70, t: 0, dur: 0.4, color: '#0284c7' });
    }
  }

  /* -------------------------------------------------------------- 스킬 */
  _updateSkills(dt) {
    const p = this.player;
    for (let i = 0; i < p.skills.length; i++) {
      const slot = p.skills[i];
      slot.cd = Math.max(0, slot.cd - dt);
      if (!slot.enabled || slot.cd > 0) continue;
      const def = SKILLS[slot.id];
      const cost = def.mpCost * Math.max(0.5, 1 - slot.profLevel * PROGRESSION.skillProf.costPerLevel);
      if (p.mp < cost) continue;

      let cast = false;
      if (def.kind === 'buff') cast = this._hasTargetInRange(320);
      else if (def.kind === 'shield') cast = p.hp < p.maxHp * 0.7 || this._hasTargetInRange(200);
      else if (def.kind === 'dash') cast = this._hasTargetInRange(150) && this.input.vector().len > 0.1;
      else if (def.kind === 'chain' || def.kind === 'bolt' || def.kind === 'strike') cast = !!this._nearestEnemy(def.range || 400);
      else if (def.kind === 'nova') cast = this._hasTargetInRange(def.radius + 20);
      else if (def.kind === 'cloud') cast = this._hasTargetInRange(def.radius + 40);
      if (!cast) continue;

      p.mp -= cost;
      slot.cd = def.cooldown;
      slot.profPoints += PROGRESSION.skillProf.pointsPerCast;
      while (slot.profPoints >= PROGRESSION.skillProf.pointsPerLevel &&
             slot.profLevel < CONFIG.maxSkillProficiency) {
        slot.profPoints -= PROGRESSION.skillProf.pointsPerLevel;
        slot.profLevel++;
        this._toast(`${def.name.ko} 숙련도 LV.${slot.profLevel}`, 'prof');
      }
      this._castSkill(def, slot);
    }
  }

  _castSkill(def, slot) {
    const p = this.player;
    const power = 1 + slot.profLevel * PROGRESSION.skillProf.powerPerLevel;
    const angle = this._aimAngle();

    switch (def.kind) {
      case 'buff':
        p.overclock = def.duration;
        this._effect({ kind: 'ring', x: p.x, y: p.y, r0: 16, r1: 90, t: 0, dur: 0.4, color: '#d97706' });
        this._toast('오버클럭 — 공격 속도 +45%', 'skill');
        break;
      case 'nova':
        this._damageCircle(p.x, p.y, def.radius, def.damage * power, 220);
        for (const e of this.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) <= def.radius + e.r) {
            e.slowPct = def.slow;
            e.slowTimer = def.duration;
          }
        }
        this._effect({ kind: 'ring', x: p.x, y: p.y, r0: 20, r1: def.radius, t: 0, dur: 0.45, color: '#2563eb' });
        this.shake = Math.min(6, this.shake + 2);
        break;
      case 'shield':
        p.shield = Math.max(p.shield, def.shield * power);
        p.shieldTimer = def.duration;
        this._effect({ kind: 'ring', x: p.x, y: p.y, r0: 28, r1: 52, t: 0, dur: 0.5, color: '#0e7490' });
        this._toast(`네온 배리어 ${Math.round(def.shield * power)}`, 'skill');
        break;
      case 'chain': {
        let src = this._nearestEnemy(def.range);
        if (!src) break;
        let dmg = def.damage * power;
        const hitSet = new Set();
        let prev = { x: p.x, y: p.y };
        for (let i = 0; i < def.chains && src; i++) {
          hitSet.add(src.id);
          this._effect({ kind: 'bolt', x1: prev.x, y1: prev.y, x2: src.x, y2: src.y, t: 0, dur: 0.18, color: '#7c3aed' });
          this._damageEnemy(src, dmg, {});
          prev = { x: src.x, y: src.y };
          dmg *= def.falloff;
          let next = null;
          let bd = 240 * 240;
          for (const e of this.enemies) {
            if (e.dead || hitSet.has(e.id)) continue;
            const d = dist2(prev.x, prev.y, e.x, e.y);
            if (d < bd) { bd = d; next = e; }
          }
          src = next;
        }
        break;
      }
      case 'dash': {
        const v = this.input.vector();
        const dir = v.len > 0.1 ? Math.atan2(v.y, v.x) : angle;
        const from = { x: p.x, y: p.y };
        p.x += Math.cos(dir) * def.distance;
        p.y += Math.sin(dir) * def.distance;
        p.invuln = Math.max(p.invuln, 0.3);
        this._effect({ kind: 'dash', x1: from.x, y1: from.y, x2: p.x, y2: p.y, t: 0, dur: 0.25, color: '#db2777' });
        this._damageCircle(p.x, p.y, def.radius, def.damage * power, 180);
        break;
      }
      case 'cloud':
        this.clouds.push({ x: p.x, y: p.y, r: def.radius, dps: def.dps * power, t: 0, dur: def.duration, tick: 0 });
        break;
      case 'strike': {
        const target = this._nearestEnemy(def.radius * 3) || { x: p.x + Math.cos(angle) * 160, y: p.y + Math.sin(angle) * 160 };
        this.strikes.push({ x: target.x, y: target.y, r: def.radius, damage: def.damage * power, delay: def.delay, t: 0 });
        break;
      }
      case 'bolt': {
        this.projectiles.push({
          x: p.x, y: p.y,
          vx: Math.cos(angle) * def.speed,
          vy: Math.sin(angle) * def.speed,
          r: 7, damage: def.damage * power, pierce: 0, hitsLeft: 1,
          hitIds: new Set(), color: '#0891b2', kind: 'plasma', life: 1.4, angle,
          homing: true, targetId: this._nearestEnemy(def.range) ? this._nearestEnemy(def.range).id : null,
          splash: def.splash,
        });
        break;
      }
      default:
        break;
    }
  }

  _toggleSkill(index) {
    const p = this.player;
    if (!p || !p.skills[index]) return;
    const slot = p.skills[index];
    slot.enabled = !slot.enabled;
    this._buildSkillSlots();
    this._toast(`${SKILLS[slot.id].name.ko} ${slot.enabled ? 'ON' : 'OFF'}`, 'skill');
  }

  /* -------------------------------------------------------------- 몹 */
  _spawnInitialWave() {
    for (let i = 0; i < 10; i++) {
      this._spawnEnemy(i % 3 === 0 ? 'noise_drone' : 'glitch_slime');
    }
  }

  _pickEnemyType() {
    const t = this.state.t;
    let table = ENEMY_SCHEDULE[0];
    for (const row of ENEMY_SCHEDULE) if (t >= row.at) table = row;
    let total = 0;
    for (const k in table.pool) total += table.pool[k];
    let roll = Math.random() * total;
    for (const k in table.pool) {
      roll -= table.pool[k];
      if (roll <= 0) return k;
    }
    return 'glitch_slime';
  }

  _spawnEnemy(typeId, opts = {}) {
    const def = ENEMY_TYPES[typeId];
    if (!def) return null;
    if (this.enemies.length >= CONFIG.spawn.maxEnemies) return null;
    const p = this.player;
    const t = this.state.t;
    const hpMul = 1 + (t / 60) * 0.5;
    const dmgMul = 1 + (t / 180) * 0.5;
    const ring = opts.ring || rand(CONFIG.spawn.ringMin, CONFIG.spawn.ringMax);
    const angle = opts.angle != null ? opts.angle : rand(0, TAU);
    const e = {
      id: ++this._enemyId,
      typeId,
      x: p.x + Math.cos(angle) * ring,
      y: p.y + Math.sin(angle) * ring,
      hp: def.hp * hpMul * (def.elite || def.boss ? 1 : 1),
      maxHp: def.hp * hpMul,
      speed: def.speed,
      damage: def.damage * dmgMul,
      r: def.radius,
      xp: def.xp,
      sprite: def.sprite,
      elite: !!def.elite,
      boss: !!def.boss,
      touchCd: rand(0, 0.5),
      hitFlash: 0,
      slowPct: 0,
      slowTimer: 0,
      kvx: 0,
      kvy: 0,
      pulseTimer: 5,
      dead: false,
      bob: rand(0, TAU),
    };
    if (def.boss) { e.hp *= 1; }
    this.enemies.push(e);
    return e;
  }

  _updateEnemies(dt) {
    const p = this.player;
    const hitR = CONFIG.world.playerRadius;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const slow = e.slowTimer > 0 ? 1 - e.slowPct : 1;
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      const sp = e.speed * slow;
      e.x += (dx / d) * sp * dt + e.kvx * dt;
      e.y += (dy / d) * sp * dt + e.kvy * dt;
      e.kvx *= Math.exp(-7 * dt);
      e.kvy *= Math.exp(-7 * dt);
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.touchCd = Math.max(0, e.touchCd - dt);
      e.bob += dt * 3;

      if (e.boss) {
        e.pulseTimer -= dt;
        if (e.pulseTimer <= 0) {
          e.pulseTimer = 5.5;
          this._effect({ kind: 'ring', x: e.x, y: e.y, r0: 30, r1: 250, t: 0, dur: 0.7, color: '#be123c' });
          if (Math.hypot(p.x - e.x, p.y - e.y) < 250) this._hurtPlayer(e.damage * 0.55);
        }
      }

      if (d < hitR + e.r && e.touchCd <= 0) {
        e.touchCd = CONFIG.player.touchCooldownSec;
        this._hurtPlayer(e.damage);
        e.kvx -= (dx / d) * 90;
        e.kvy -= (dy / d) * 90;
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
  }

  _hurtPlayer(amount) {
    const p = this.player;
    if (!p || p.invuln > 0 || this.debugInvincible) return;
    let dmg = amount;
    if (p.shield > 0) {
      const absorbed = Math.min(p.shield, dmg);
      p.shield -= absorbed;
      dmg -= absorbed;
      if (p.shield <= 0) p.shieldTimer = 0;
    }
    p.hp -= dmg;
    p.invuln = CONFIG.player.invulnerabilitySec;
    this.shake = Math.min(10, this.shake + 3);
    this.flash = 1;
    this._effect({ kind: 'ring', x: p.x, y: p.y, r0: 18, r1: 46, t: 0, dur: 0.25, color: '#dc2626' });
    this._text(p.x, p.y - 30, `-${Math.round(dmg)}`, '#d61f3d');
    if (p.hp <= 0) this._onDeath();
  }

  _damageEnemy(e, amount, { knockback = 0, angle = 0, stun = 0 } = {}) {
    if (e.dead) return;
    e.hp -= amount;
    e.hitFlash = 0.1;
    this.stats.damageDealt += amount;
    if (knockback) {
      e.kvx += Math.cos(angle) * knockback;
      e.kvy += Math.sin(angle) * knockback;
    }
    if (stun) e.slowPct = Math.max(e.slowPct, 0.9), e.slowTimer = Math.max(e.slowTimer, stun);
    this._text(e.x + rand(-6, 6), e.y - e.r - 4, `${Math.round(amount)}`, e.elite ? '#92400e' : '#1b2330', e.elite ? 15 : 12);
    if (e.hp <= 0) this._killEnemy(e);
  }

  _killEnemy(e) {
    e.dead = true;
    this.stats.kills++;
    this.state.killCount++;
    this._effect({ kind: 'burst', x: e.x, y: e.y, r0: 4, r1: e.r * 2.2, t: 0, dur: 0.3, color: e.boss ? '#be123c' : '#0284c7' });
    if (Math.random() < DROPS.xpChance) this._spawnGem(e.x, e.y, e.xp);
    if (Math.random() < DROPS.hpChance) this._spawnPickup(e.x, e.y, 'hp');
    if (Math.random() < DROPS.mpChance) this._spawnPickup(e.x, e.y, 'mp');

    const sbChance = e.boss ? 1 : e.elite ? DROPS.skillbook.elite : DROPS.skillbook.normal;
    if (Math.random() < sbChance) this._spawnDrop(e.x + rand(-10, 10), e.y + rand(-10, 10), 'skillbook');
    const awChance = e.boss ? DROPS.awakening.boss : e.elite ? DROPS.awakening.elite : 0.0015;
    if (Math.random() < awChance) this._spawnDrop(e.x + rand(-16, 16), e.y + rand(-16, 16), 'awakening');
    if (e.elite && Math.random() < 0.4) this._spawnDrop(e.x, e.y, 'relic');

    if (e.boss) this._onVictory();
  }

  _updateSpawner(dt) {
    this.spawnTimer -= dt;
    const t = this.state.t;
    const interval = Math.max(CONFIG.spawn.minInterval, CONFIG.spawn.baseInterval - (t / 60) * CONFIG.spawn.rampPerMinute);
    if (this.spawnTimer <= 0) {
      this.spawnTimer = interval * rand(0.75, 1.25);
      const batch = 1 + Math.floor(t / 90);
      for (let i = 0; i < batch; i++) this._spawnEnemy(this._pickEnemyType());
    }

    this.eliteTimer -= dt;
    if (this.eliteTimer <= 0) {
      this.eliteTimer = CONFIG.spawn.eliteEverySec;
      const count = t > 180 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const e = this._spawnEnemy('scrap_ogre');
        if (e) this._toast('차원 균열에서 정예 개체 접근 — 스크랩 오우거', 'warn', 2600);
      }
    }

    if (!this.bossSpawned && t >= CONFIG.spawn.bossAtSec) {
      this.bossSpawned = true;
      const e = this._spawnEnemy('abyss_warden', { ring: 420 });
      if (e) {
        this._banner('심연의 파수꾼 강림', '평행세계의 문이 열렸다. 5분을 버텨낸 자에게 시험을 준다.', 3600);
        this.shake = 8;
      }
    }
  }

  /* ---------------------------------------------------------- 투사체 */
  _updateProjectiles(dt) {
    for (const pr of this.projectiles) {
      if (pr.life != null) pr.life -= dt;
      if (pr.homing && pr.targetId != null) {
        const tgt = this.enemies.find((e) => e.id === pr.targetId && !e.dead);
        if (tgt) {
          const a = Math.atan2(tgt.y - pr.y, tgt.x - pr.x);
          const sp = Math.hypot(pr.vx, pr.vy);
          pr.vx = lerp(pr.vx, Math.cos(a) * sp, 6 * dt);
          pr.vy = lerp(pr.vy, Math.sin(a) * sp, 6 * dt);
        }
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.angle = Math.atan2(pr.vy, pr.vx);

      for (const e of this.enemies) {
        if (e.dead || pr.hitIds.has(e.id)) continue;
        if (dist2(pr.x, pr.y, e.x, e.y) > (pr.r + e.r) ** 2) continue;
        pr.hitIds.add(e.id);
        this._damageEnemy(e, pr.damage, { knockback: 40, angle: pr.angle });
        if (pr.splash) {
          this._damageCircle(pr.x, pr.y, pr.splash, pr.damage * 0.5, 120);
          this._effect({ kind: 'burst', x: pr.x, y: pr.y, r0: 4, r1: pr.splash, t: 0, dur: 0.25, color: pr.color });
        }
        pr.hitsLeft--;
        if (pr.hitsLeft <= 0) { pr.dead = true; break; }
      }
      if (pr.life != null && pr.life <= 0) pr.dead = true;
      if (Math.abs(pr.x - this.player.x) > 1400 || Math.abs(pr.y - this.player.y) > 1400) pr.dead = true;
    }
    this.projectiles = this.projectiles.filter((pr) => !pr.dead);
  }

  _updateClouds(dt) {
    for (const c of this.clouds) {
      c.t += dt;
      c.tick -= dt;
      if (c.tick <= 0) {
        c.tick = 0.5;
        this._damageCircle(c.x, c.y, c.r, c.dps * 0.5, 0);
      }
      if (c.t >= c.dur) c.dead = true;
    }
    this.clouds = this.clouds.filter((c) => !c.dead);
  }

  _updateStrikes(dt) {
    for (const s of this.strikes) {
      s.t += dt;
      if (!s.fired && s.t >= s.delay) {
        s.fired = true;
        this._damageCircle(s.x, s.y, s.r, s.damage, 260);
        this._effect({ kind: 'strike', x: s.x, y: s.y, r0: 10, r1: s.r, t: 0, dur: 0.45, color: '#ea580c' });
        this.shake = Math.min(9, this.shake + 4);
      }
      if (s.t > s.delay + 0.6) s.dead = true;
    }
    this.strikes = this.strikes.filter((s) => !s.dead);
  }

  /* ------------------------------------------------------------- 픽업 */
  _spawnGem(x, y, value) {
    this.gems.push({ x, y, value, vx: rand(-30, 30), vy: rand(-30, 30), t: rand(0, TAU) });
  }

  _spawnPickup(x, y, kind) {
    this.pickups.push({ x, y, kind, t: 0, bob: rand(0, TAU) });
  }

  _spawnDrop(x, y, kind) {
    this.pickups.push({ x, y, kind, t: 0, bob: rand(0, TAU), big: true, life: 999 });
    if (kind === 'awakening') this._banner('각성의 파편 감지', '스킬 슬롯이 3 → 5로 확장됩니다.', 2600);
  }

  _updatePickups(dt) {
    const p = this.player;
    const magnet = CONFIG.player.magnetRadius * (1 + p.stats.pickupMul);
    const grab = CONFIG.player.pickupRadius * (1 + p.stats.pickupMul);

    for (const g of this.gems) {
      g.t += dt;
      const d = Math.hypot(p.x - g.x, p.y - g.y);
      if (d < magnet) {
        const a = Math.atan2(p.y - g.y, p.x - g.x);
        const pull = lerp(120, 900, 1 - d / magnet);
        g.x += Math.cos(a) * pull * dt;
        g.y += Math.sin(a) * pull * dt;
      }
      if (d < grab * 0.55) {
        g.dead = true;
        this._gainXp(g.value);
        this._effect({ kind: 'spark', x: g.x, y: g.y, t: 0, dur: 0.2, color: '#0284c7' });
      }
    }
    this.gems = this.gems.filter((g) => !g.dead);

    for (const it of this.pickups) {
      it.t += dt;
      const d = Math.hypot(p.x - it.x, p.y - it.y);
      if (it.big) {
        if (d < 46) {
          it.dead = true;
          this._collectPickup(it);
        }
      } else if (d < grab * 0.6) {
        it.dead = true;
        this._collectPickup(it);
      }
    }
    this.pickups = this.pickups.filter((it) => !it.dead);
  }

  _collectPickup(item) {
    if (item.kind === 'hp') {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
      this._toast('회복 캔 +25 HP', 'heal');
    } else if (item.kind === 'mp') {
      this.player.mp = Math.min(this.player.maxMp, this.player.mp + 12);
      this._toast('배터리 팩 +12 MP', 'heal');
    } else if (item.kind === 'skillbook') {
      this._grantSkillbook();
    } else if (item.kind === 'awakening') {
      this._grantAwakening();
    } else if (item.kind === 'relic') {
      this._grantRelic(pick(RELICS));
    }
  }

  _gainXp(value) {
    const p = this.player;
    p.xp += value;
    while (p.xp >= p.xpNext) {
      p.xp -= p.xpNext;
      this._levelUp();
    }
  }

  _levelUp() {
    const p = this.player;
    p.level++;
    p.xpNext = PROGRESSION.xpToNext(p.level);
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.12);
    const w = WEAPONS[p.weaponId];
    const milestone = w.milestones.find((m) => m.lv === p.level);
    const bonus = `피해 +${Math.round(w.perLevel.damage * 100)}% · 쿨타임 ${Math.round(w.perLevel.cooldown * 100)}%`;
    this._banner(`LV.${p.level} — 기본 공격 강화`, milestone ? `${bonus} · ${milestone.label.ko}` : bonus, 1800);
    this._effect({ kind: 'ring', x: p.x, y: p.y, r0: 12, r1: 110, t: 0, dur: 0.45, color: '#d97706' });
    this._buildSkillSlots();
  }

  _grantSkillbook(forcedId = null) {
    const p = this.player;
    const owned = new Set(p.skills.map((s) => s.id));
    const pool = SKILL_ORDER.filter((id) => !owned.has(id));
    if (!pool.length) {
      p.weaponProf.points += 40;
      this._toast('모든 스킬 습득 — 무기 숙련도 +40', 'prof');
      return;
    }
    const id = forcedId && !owned.has(forcedId) ? forcedId : pick(pool);
    if (p.skills.length < p.slotCap) {
      p.skills.push({ id, enabled: true, cd: 0, profPoints: 0, profLevel: 0 });
      const s = SKILLS[id];
      this._banner(`스킬 습득 — ${s.name.ko}`, `${s.epithet.ko} · ${s.desc.ko}`, 2800);
      this._buildSkillSlots();
      this._effect({ kind: 'ring', x: p.x, y: p.y, r0: 10, r1: 90, t: 0, dur: 0.45, color: s.accent });
    } else {
      this._openReplaceModal(id);
    }
  }

  _grantAwakening() {
    const p = this.player;
    if (!p.awakened) {
      p.awakened = true;
      p.slotCap = AWAKENING.slotCap;
      p.stats.damageMul += AWAKENING.stats.damageMul;
      p.maxHp = Math.round(p.maxHp * (1 + AWAKENING.stats.maxHpMul));
      p.hp = Math.min(p.maxHp, p.hp + 30);
      this._banner('각 성', `스킬 슬롯 ${CONFIG.skillSlots.base} → ${p.slotCap} 확장 · 기본 공격 피해 +10%`, 3600);
      this._effect({ kind: 'ring', x: p.x, y: p.y, r0: 16, r1: 180, t: 0, dur: 0.7, color: '#d97706' });
      this.shake = 5;
      this._buildSkillSlots();
      this._toast('평행세계의 힘이 깨어났습니다', 'lens', 3200);
    } else {
      p.stats.damageMul += 0.05;
      this._toast('중복 각성 — 기본 공격 피해 +5%', 'prof');
    }
  }

  _grantRelic(relic) {
    const p = this.player;
    p.relics.push(relic.id);
    for (const [k, v] of Object.entries(relic.stats)) {
      if (k === 'maxHpMul') {
        p.maxHp = Math.round(p.maxHp * (1 + v));
        p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.1);
      } else if (k in p.stats) {
        p.stats[k] += v;
      }
    }
    this._toast(`유물 획득 — ${relic.name.ko} (${relic.desc.ko})`, 'prof', 3200);
    this._effect({ kind: 'ring', x: p.x, y: p.y, r0: 10, r1: 100, t: 0, dur: 0.5, color: '#7c3aed' });
  }

  /* -------------------------------------------------------- 비밀 스팟 */
  async _pollSecretSpots() {
    if (!this.secretApi || this._spotPolling) return;
    this._spotPolling = true;
    try {
      const g = this.state.geo;
      const res = await this.secretApi.checkSecretSpots({ lat: g.lat, lng: g.lng, accuracy: g.accuracy });
      this.state.spotTransport = this.secretApi.lastTransport;
      if (res && res.nearbySpots) {
        this.state.hasUnclaimed = !!(res.radarHint && res.radarHint.hasUnclaimedWithin500m);
        for (const spot of res.nearbySpots) {
          if (this.state.claimed.has(spot.spotToken)) continue;
          const existing = this.secretMarkers.find((m) => m.spotToken === spot.spotToken);
          if (existing) {
            existing.distanceM = spot.distanceM;
            existing.bearingDeg = spot.bearingDeg;
            continue;
          }
          this._addSecretMarker(spot);
        }
      }
    } catch (err) {
      this.state.spotError = String(err && err.message || err);
    } finally {
      this._spotPolling = false;
    }
  }

  _addSecretMarker(spot) {
    const mpu = CONFIG.world.metersPerUnit;
    const a = spot.bearingDeg * RAD;
    const east = Math.sin(a) * spot.distanceM;
    const north = Math.cos(a) * spot.distanceM;
    const marker = {
      spotToken: spot.spotToken,
      x: this.player.x + east / mpu,
      y: this.player.y - north / mpu,
      source: spot.source,
      itemDrop: spot.itemDrop,
      distanceM: spot.distanceM,
      bearingDeg: spot.bearingDeg,
      t: 0,
      claiming: false,
    };
    this.secretMarkers.push(marker);
    this.state.markers = this.secretMarkers;
    this.state.spots = this.secretMarkers;
    this._toast(`차원 균열 감지 — ${spot.itemDrop ? spot.itemDrop.name : '미확인 유물'} (${spot.distanceM}m)`, 'lens', 3600);
    this._effect({ kind: 'ring', x: marker.x, y: marker.y, r0: 6, r1: 90, t: 0, dur: 0.8, color: '#d97706' });
  }

  async _claimSpot(marker) {
    if (marker.claiming || (marker.retryAt && this.state.t < marker.retryAt)) return;
    marker.claiming = true;
    try {
      const g = this.state.geo;
      const res = await this.secretApi.claimSecretSpot({ spotToken: marker.spotToken, lat: g.lat, lng: g.lng });
      if (res && res.ok) {
        this.state.claimed.add(marker.spotToken);
        this.secretMarkers = this.secretMarkers.filter((m) => m !== marker);
        this.state.spots = this.secretMarkers;
        this.stats.items++;
        this._grantServerItem(res.itemDrop || marker.itemDrop);
        this._effect({ kind: 'ring', x: marker.x, y: marker.y, r0: 10, r1: 160, t: 0, dur: 0.7, color: '#d97706' });
      } else {
        marker.retryAt = this.state.t + 3;
        this._toast(`균열 획득 실패 — ${res && res.code || 'UNKNOWN'}`, 'warn');
      }
    } catch (err) {
      this._toast('서버 응답 없음 — 잠시 후 다시 시도', 'warn');
    } finally {
      marker.claiming = false;
    }
  }

  _grantServerItem(itemDrop) {
    if (!itemDrop) return;
    if (itemDrop.kind === 'skillbook') this._grantSkillbook();
    else if (itemDrop.kind === 'awakening') this._grantAwakening();
    else if (itemDrop.kind === 'relic') {
      const relic = RELICS.find((r) => r.id === itemDrop.itemId) || pick(RELICS);
      this._grantRelic(relic);
    }
    this._toast(`차원 균열 획득 — ${itemDrop.name}`, 'lens', 3200);
  }

  _updateSecretMarkers(dt) {
    for (const m of this.secretMarkers) {
      m.t += dt;
      if (!m.claiming && Math.hypot(this.player.x - m.x, this.player.y - m.y) < 46) {
        this._claimSpot(m);
      }
    }
  }

  /* ------------------------------------------------------- 주변 플레이어 */
  _onNearbyPlayers(players) {
    const s = this.state;
    s.nearby = players;
    s.transport = this.scouterApi ? this.scouterApi.lastTransport : 'mock';
    this.scouter.setData({
      players,
      spots: this.secretMarkers,
      maskedCount: 0,
      hasUnclaimed: s.hasUnclaimed,
      transport: s.transport,
      mode: s.mode,
      kind: this.sensor ? this.sensor.kind : 'simulated',
    });
    for (const p of players) {
      if (s.lastNearbyIds.has(p.playerId)) continue;
      s.lastNearbyIds.add(p.playerId);
      if (p.distanceM <= CONFIG.scouter.radarRadiusM) {
        const persona = MUNDANE_PERSONAS[Math.abs(p.playerId.split('').reduce((a, c) => a + c.charCodeAt(0), 0)) % MUNDANE_PERSONAS.length];
        this._toast(`근처에 플레이어 감지 — LV.${p.level} · ${p.distanceM}m · 현실: ${persona.ko}`, 'nearby', 3600);
        this._effect({ kind: 'ring', x: this.player.x, y: this.player.y, r0: 30, r1: 120, t: 0, dur: 0.6, color: '#0e7490' });
      }
    }
  }

  /* ------------------------------------------------------------- 사망/결과 */
  _onDeath() {
    this.state.phase = 'dead';
    this.state.pausedByScouter = false;
    if (this.scouterApi) this.scouterApi.stop();
    this._showResult(false);
  }

  _onVictory() {
    this.state.phase = 'victory';
    if (this.scouterApi) this.scouterApi.stop();
    this._banner('차원의 문이 닫혔다', '심연의 파수꾼 처치 — 프로토타입 클리어', 4000);
    setTimeout(() => this._showResult(true), 900);
  }

  _showResult(victory) {
    const p = this.player;
    const d = this.dom;
    d.resultTitle.textContent = victory ? '차원 정복 완료' : '전투 불능';
    d.resultTitle.dataset.win = victory ? '1' : '0';
    const skillNames = p.skills.map((s) => `${SKILLS[s.id].name.ko} (숙련 ${s.profLevel})`).join(' · ') || '없음';
    d.resultStats.innerHTML = `
      <div><span>생존 시간</span><b>${fmtTime(this.state.t)}</b></div>
      <div><span>레벨</span><b>LV.${p.level}</b></div>
      <div><span>처치</span><b>${this.stats.kills}</b></div>
      <div><span>무기</span><b>${WEAPONS[p.weaponId].name.ko} · 숙련 ${p.weaponProf.level}</b></div>
      <div><span>스킬 슬롯</span><b>${p.skills.length}/${p.slotCap}${p.awakened ? ' (각성)' : ''}</b></div>
      <div><span>습득 스킬</span><b>${skillNames}</b></div>
      <div><span>유물</span><b>${p.relics.length}개</b></div>
      <div class="result-gag">현실에선 쭈구리, 평행세계에선 용사. 오늘의 기록은 남았다.</div>`;
    d.resultModal.classList.add('open');
    d.modalLayer.classList.add('open');
    this._saveProgress();
  }

  _saveProgress() {
    if (!this.player) return;
    const p = this.player;
    const snapshot = {
      level: p.level, weaponId: p.weaponId, awakened: p.awakened,
      skills: p.skills.map((s) => ({ id: s.id, profLevel: s.profLevel })),
      weaponProf: p.weaponProf, relics: p.relics,
      playTime: Math.round(this.state.t), kills: this.stats.kills,
    };
    if (this.secretApi) this.secretApi.syncProgress(snapshot).catch(() => {});
  }

  /* --------------------------------------------------------------- UI */
  _buildSkillSlots() {
    const wrap = this.dom.skillSlots;
    const p = this.player;
    if (!wrap || !p) return;
    wrap.innerHTML = '';
    for (let i = 0; i < p.slotCap; i++) {
      const slot = p.skills[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skill-slot';
      btn.dataset.skillSlot = String(i);
      if (!slot) {
        btn.classList.add('empty');
        btn.innerHTML = '<span class="slot-key">' + (i + 1) + '</span><span class="slot-code">＋</span>';
      } else {
        const def = SKILLS[slot.id];
        btn.style.setProperty('--accent', def.accent);
        if (!slot.enabled) btn.classList.add('off');
        btn.innerHTML = `
          <span class="slot-key">${i + 1}</span>
          <span class="slot-code">${def.code}</span>
          <span class="slot-name">${def.name.ko}</span>
          <span class="slot-cd"></span>
          <span class="slot-prof">${slot.profLevel}</span>`;
      }
      wrap.appendChild(btn);
    }
  }

  _updateHud(force = false) {
    const p = this.player;
    if (!p) return;
    const d = this.dom;
    const hpPct = clamp(p.hp / p.maxHp, 0, 1) * 100;
    d.hpFill.style.width = hpPct + '%';
    d.hpText.textContent = `${Math.max(0, Math.round(p.hp))}/${Math.round(p.maxHp)}`;
    d.mpFill.style.width = clamp(p.mp / p.maxMp, 0, 1) * 100 + '%';
    d.mpText.textContent = `${Math.round(p.mp)}/${Math.round(p.maxMp)}`;
    d.xpFill.style.width = clamp(p.xp / p.xpNext, 0, 1) * 100 + '%';
    d.lvText.textContent = `LV.${p.level}`;
    d.timeText.textContent = fmtTime(this.state.t);
    d.killText.textContent = String(this.stats.kills);

    const profCfg = PROGRESSION.weaponProf;
    d.profFill.style.width = clamp(p.weaponProf.points / profCfg.pointsPerLevel, 0, 1) * 100 + '%';
    d.profText.textContent = `LV.${p.weaponProf.level}`;
    d.profLabel.textContent = `${WEAPONS[p.weaponId].name.ko} 숙련`;

    d.nearbyCount.textContent = String(this.state.nearby.length);
    d.riftHint.textContent = this.state.hasUnclaimed ? '균열 신호 ●' : '균열 없음';
    d.transportBadge.textContent = (this.state.transport === 'http' ? 'SUPABASE' : this.state.transport === 'fallback' ? 'FALLBACK' : 'MOCK');

    /* 스킬 쿨다운 오버레이 */
    const slots = d.skillSlots.querySelectorAll('.skill-slot');
    slots.forEach((el, i) => {
      const slot = p.skills[i];
      if (!slot) return;
      const def = SKILLS[slot.id];
      const cdEl = el.querySelector('.slot-cd');
      const remain = slot.cd / def.cooldown;
      cdEl.style.height = clamp(remain, 0, 1) * 100 + '%';
      el.classList.toggle('off', !slot.enabled);
      el.classList.toggle('nomp', p.mp < def.mpCost);
    });

    this._drawRadar();
  }

  _drawRadar() {
    const c = this.dom.radarCanvas;
    if (!c) return;
    const size = 96;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (c.width !== size * dpr) { c.width = size * dpr; c.height = size * dpr; }
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const cx = size / 2;
    const cy = size / 2;
    ctx.strokeStyle = 'rgba(14,116,144,0.4)';
    ctx.lineWidth = 1;
    for (let r = 14; r <= 44; r += 15) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.stroke();
    }
    const maxD = CONFIG.scouter.radarRadiusM;
    const heading = this.state.geo.heading;
    const plot = (bearing, distance, color, s) => {
      const rel = (bearing - heading) * RAD;
      const rr = clamp(distance / maxD, 0, 1) * 44;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(cx + Math.sin(rel) * rr - s / 2), Math.round(cy - Math.cos(rel) * rr - s / 2), s, s);
    };
    for (const m of this.secretMarkers) {
      const d = Math.hypot(m.x - this.player.x, m.y - this.player.y) * CONFIG.world.metersPerUnit;
      const bearing = norm360(Math.atan2(m.x - this.player.x, -(m.y - this.player.y)) / RAD);
      plot(bearing, d, '#92400e', 3);
    }
    for (const np of this.state.nearby) plot(np.bearingDeg, np.distanceM, '#0e7490', 2);
    /* 플레이어 */
    ctx.fillStyle = '#1b2330';
    ctx.fillRect(cx - 1, cy - 1, 3, 3);
  }

  /* -------------------------------------------------------------- 연출 */
  _effect(e) {
    this.effects.push(e);
    if (this.effects.length > 160) this.effects.splice(0, this.effects.length - 160);
  }

  _text(x, y, text, color, size = 12) {
    this.texts.push({ x, y, text, color, size, t: 0, dur: 0.7 });
    if (this.texts.length > 90) this.texts.shift();
  }

  _updateEffects(dt) {
    for (const e of this.effects) e.t += dt;
    this.effects = this.effects.filter((e) => e.t < e.dur);
    for (const t of this.texts) { t.t += dt; t.y -= dt * 34; }
    this.texts = this.texts.filter((t) => t.t < t.dur);
    this._updateSecretMarkers(dt);

    if (this._pendingSlashes && this._pendingSlashes.length) {
      for (const s of this._pendingSlashes) {
        s.t -= dt;
        if (s.t <= 0 && !s.done) {
          s.done = true;
          this._damageArc(s.angle, s.arc, s.range, s.damage, 140, 0);
          this._effect({ kind: 'slash', x: this.player.x, y: this.player.y, angle: s.angle, arc: s.arc * RAD, range: s.range, t: 0, dur: 0.16, color: '#0e7490' });
        }
      }
      this._pendingSlashes = this._pendingSlashes.filter((s) => !s.done);
    }
  }

  _toast(text, kind = 'info', ms = 2600) {
    const layer = this.dom.toastLayer;
    if (!layer) return;
    const el = document.createElement('div');
    el.className = `toast toast--${kind}`;
    el.textContent = text;
    layer.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => {
      el.classList.remove('in');
      setTimeout(() => el.remove(), 300);
    }, ms);
    while (layer.children.length > 4) layer.removeChild(layer.firstChild);
  }

  _banner(title, sub, ms = 2400) {
    const layer = this.dom.bannerLayer;
    if (!layer) return;
    layer.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'banner';
    el.innerHTML = `<strong>${title}</strong>${sub ? `<span>${sub}</span>` : ''}`;
    layer.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => {
      el.classList.remove('in');
      setTimeout(() => { if (el.parentNode) el.remove(); }, 400);
    }, ms);
  }

  _sfxScan() {
    this._effect({ kind: 'ring', x: this.player ? this.player.x : 0, y: this.player ? this.player.y : 0, r0: 10, r1: 120, t: 0, dur: 0.5, color: '#0e7490' });
  }

  /* ------------------------------------------------------------ 스카우터 */
  async openScouter() {
    if (this.state.screen !== 'game' || !this.player) return;
    if (this.state.phase === 'dead' || this.state.phase === 'victory') return;
    this.state.pausedByScouter = this.state.phase === 'running';
    this._returnToPause = this.state.phase === 'paused' && !this.state.pausedByScouter;
    if (this.state.pausedByScouter) this.state.phase = 'paused';
    this._hideModals();
    this.scouter.setVisible(true);
    this.scouter.resize(true);

    /* ★ 온디맨드 카메라 : 스카우터 모드에 진입한 순간에만 스트림을 켠다. */
    if (this.state.mode === 'camera' && this.camera) {
      if (this.dom.lensStatus) this.dom.lensStatus.textContent = '차원 렌즈 연결 중…';
      try {
        await this.camera.start();
        this.dom.scouterVideo.classList.remove('hidden');
        this.dom.scouterSim.classList.add('hidden');
      } catch (err) {
        this._toast('카메라를 열 수 없습니다 — 권한·다른 앱 사용 여부를 확인해 주세요', 'warn', 3600);
        this.closeScouter();
        return;
      }
    } else if (this.simSensor) {
      await this.simSensor.start();
    }

    this.scouter.setData({
      players: this.state.nearby,
      spots: this.secretMarkers,
      maskedCount: 0,
      hasUnclaimed: this.state.hasUnclaimed,
      transport: this.state.transport,
      mode: this.state.mode,
      kind: this.sensor ? this.sensor.kind : 'simulated',
    });
    this.scouter.setShareState(this.state.sharePresence);
    this.scouter.scan();
    if (this.state.mode === 'preview') {
      this._toast('프리뷰 모드 — 실제 카메라가 아닌 시뮬레이션 화면입니다', 'warn', 3200);
    }
  }

  closeScouter() {
    this.scouter.setVisible(false);
    /* 전투로 복귀하는 즉시 카메라 스트림을 종료한다. */
    if (this.camera && this.camera.running) this.camera.stop();
    if (this._returnToPause && this.state.phase === 'paused') {
      /* 일시정지 메뉴에서 열었다면 닫을 때 메뉴로 돌아간다. */
      this._returnToPause = false;
      this.dom.pauseModal.classList.add('open');
      this.dom.modalLayer.classList.add('open');
      return;
    }
    if (this.state.pausedByScouter && this.state.phase === 'paused') {
      this.state.phase = 'running';
      this.state.pausedByScouter = false;
    }
  }

  /* ------------------------------------------------------ 프레즌스 옵트인 */
  _togglePresence(on) {
    this.state.sharePresence = !!on;
    if (this.scouterApi) this.scouterApi.setPresenceSharing(!!on);
    this.scouter.setShareState(!!on);
    this._updateShareUi();
    this._toast(on
      ? '노출 ON — 차원 렌즈에 내 존재가 비칩니다 (언제든 끌 수 있습니다)'
      : '스텔스 ON — 내 위치·존재를 보내지 않습니다', on ? 'nearby' : 'lens', 3200);
  }

  _updateShareUi() {
    const on = !!this.state.sharePresence;
    if (this.dom.stealthLabel) this.dom.stealthLabel.textContent = on ? '노출 ON' : '스텔스';
    if (this.dom.btnStealth) this.dom.btnStealth.dataset.on = on ? 'true' : 'false';
    if (this.scouter) this.scouter.setShareState(on);
  }

  /* --------------------------------------------------------------- 기타 */
  _togglePause(force) {
    if (!this.player || this.state.screen !== 'game') return;
    if (this.state.phase === 'dead' || this.state.phase === 'victory') return;
    const wantPause = force != null ? force : this.state.phase === 'running';
    if (wantPause) {
      this.state.phase = 'paused';
      this.dom.pauseModal.classList.add('open');
      this.dom.modalLayer.classList.add('open');
      const p = this.player;
      $('#pauseStats', this.dom.pauseModal).innerHTML = `
        <div><span>레벨</span><b>LV.${p.level}</b></div>
        <div><span>무기</span><b>${WEAPONS[p.weaponId].name.ko}</b></div>
        <div><span>스킬</span><b>${p.skills.map((s) => SKILLS[s.id].name.ko).join(', ') || '없음'}</b></div>
        <div><span>각성</span><b>${p.awakened ? '완료 (5슬롯)' : '미각성 (3슬롯)'}</b></div>`;
    } else {
      this.state.phase = 'running';
      this._hideModals();
    }
  }

  _hideModals() {
    this.dom.modalLayer.classList.remove('open');
    for (const m of ['pauseModal', 'replaceModal', 'resultModal', 'helpModal']) {
      this.dom[m].classList.remove('open');
    }
  }

  _openReplaceModal(newSkillId) {
    const p = this.player;
    this.state.phase = 'paused';
    this.dom.modalLayer.classList.add('open');
    this.dom.replaceModal.classList.add('open');
    const s = SKILLS[newSkillId];
    this.dom.replaceNew.innerHTML = `
      <span class="replace-code" style="--accent:${s.accent}">${s.code}</span>
      <div><b>${s.name.ko}</b><span>${s.desc.ko}</span></div>`;
    const list = this.dom.replaceList;
    list.innerHTML = '';
    p.skills.forEach((slot, i) => {
      const def = SKILLS[slot.id];
      const btn = document.createElement('button');
      btn.className = 'replace-item';
      btn.type = 'button';
      btn.innerHTML = `<span class="replace-code" style="--accent:${def.accent}">${def.code}</span>
        <span>${def.name.ko}</span><em>숙련 ${slot.profLevel}</em>`;
      btn.addEventListener('click', () => this._resolveReplace(i, newSkillId));
      list.appendChild(btn);
    });
    this._pendingNewSkill = newSkillId;
  }

  _resolveReplace(index, newSkillId) {
    const p = this.player;
    if (index != null && newSkillId) {
      const replacedName = SKILLS[p.skills[index].id].name.ko;
      p.skills[index] = { id: newSkillId, enabled: true, cd: 0, profPoints: 0, profLevel: 0 };
      this._toast(`${SKILLS[newSkillId].name.ko} 습득 — ${replacedName} 교체`, 'skill');
    } else {
      this._toast('스킬북을 버렸습니다 — 슬롯이 가득합니다', 'warn');
    }
    this._hideModals();
    this.state.phase = 'running';
    this._buildSkillSlots();
  }

  /* -------------------------------------------------------------- render */
  _render(dt) {
    const c = this.dom.gameCanvas;
    if (!c || !this.player) return;
    const ctx = c.getContext('2d');
    const W = this.viewW;
    const H = this.viewH;
    const dpr = this.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const shakeX = (Math.random() - 0.5) * this.shake * 2;
    const shakeY = (Math.random() - 0.5) * this.shake * 2;
    const camX = this.player.x + shakeX;
    const camY = this.player.y + shakeY;
    const ox = W / 2 - camX;
    const oy = H / 2 - camY;

    this._drawGround(ctx, W, H, ox, oy);
    this._drawProps(ctx, W, H, ox, oy);
    this._drawSecretMarkers(ctx, W, H, ox, oy);
    this._drawDrops(ctx, W, H, ox, oy);
    this._drawGems(ctx, W, H, ox, oy);
    this._drawClouds(ctx, W, H, ox, oy);
    this._drawStrikes(ctx, W, H, ox, oy);
    this._drawEnemies(ctx, W, H, ox, oy);
    this._drawProjectiles(ctx, W, H, ox, oy);
    this._drawPlayer(ctx, W, H, ox, oy);
    this._drawEffects(ctx, W, H, ox, oy);
    this._drawTexts(ctx, W, H, ox, oy);
    this._drawAmbient(ctx, W, H);
    this._drawVignette(ctx, W, H);
  }

  _drawAmbient(ctx, W, H) {
    const t = this.state.t;
    for (let i = 0; i < 30; i++) {
      const x = ((i * 137 + t * 16) % (W + 40)) - 20;
      const y = ((i * 211 + t * 28 + Math.sin(t + i) * 20) % (H + 40)) - 20;
      ctx.fillStyle = i % 4 === 0 ? 'rgba(255,255,255,0.55)' : 'rgba(180,83,9,0.18)';
      ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
  }

  _drawGround(ctx, W, H, ox, oy) {
    ctx.fillStyle = '#c2bba9';
    ctx.fillRect(0, 0, W, H);

    /* 아스팔트 그리드 */
    const grid = 96;
    const startX = ((-ox % grid) + grid) % grid;
    const startY = ((-oy % grid) + grid) % grid;
    ctx.strokeStyle = 'rgba(27,35,48,0.12)';
    ctx.lineWidth = 1;
    for (let x = startX; x < W; x += grid) {
      ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, H); ctx.stroke();
    }
    for (let y = startY; y < H; y += grid) {
      ctx.beginPath(); ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(W, Math.round(y) + 0.5); ctx.stroke();
    }
    /* 큰 격자 */
    ctx.strokeStyle = 'rgba(27,35,48,0.07)';
    for (let x = (( -ox % 480) + 480) % 480; x < W; x += 480) {
      ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, H); ctx.stroke();
    }
    for (let y = (( -oy % 480) + 480) % 480; y < H; y += 480) {
      ctx.beginPath(); ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(W, Math.round(y) + 0.5); ctx.stroke();
    }

    /* 도시 블록 — 위에서 내려다본 거리/광장 패턴 (걸을 수 있는 지면) */
    const CELL = 640;
    const BLOCK = 400;
    const gx0 = Math.floor((-ox - BLOCK) / CELL);
    const gy0 = Math.floor((-oy - BLOCK) / CELL);
    for (let gx = gx0; gx < gx0 + Math.ceil(W / CELL) + 2; gx++) {
      for (let gy = gy0; gy < gy0 + Math.ceil(H / CELL) + 2; gy++) {
        const bx = gx * CELL + (CELL - BLOCK) / 2 + ox;
        const by = gy * CELL + (CELL - BLOCK) / 2 + oy;
        if (bx > W || by > H || bx + BLOCK < 0 || by + BLOCK < 0) continue;
        ctx.fillStyle = '#d6cfbd';
        ctx.fillRect(Math.round(bx), Math.round(by), BLOCK, BLOCK);
        ctx.strokeStyle = 'rgba(27,35,48,0.28)';
        ctx.lineWidth = 2;
        ctx.strokeRect(Math.round(bx) + 1, Math.round(by) + 1, BLOCK - 2, BLOCK - 2);
        ctx.fillStyle = 'rgba(219,39,119,0.28)';
        ctx.fillRect(Math.round(bx), Math.round(by), 18, 2);
        ctx.fillRect(Math.round(bx), Math.round(by), 2, 18);
        ctx.fillStyle = 'rgba(27,35,48,0.20)';
        ctx.fillRect(Math.round(bx + BLOCK / 2 - 30), Math.round(by + BLOCK / 2 - 1), 60, 2);
        /* 횡단보도 — 보도블록 남쪽 가장자리 흰 줄무늬 */
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        for (let i = 0; i < 5; i++) {
          ctx.fillRect(Math.round(bx + 16 + i * 76), Math.round(by + BLOCK - 30), 40, 14);
        }
      }
    }
  }

  _drawProps(ctx, W, H, ox, oy) {
    for (const pr of this.props) {
      const x = pr.x + ox;
      const y = pr.y + oy;
      if (x < -120 || x > W + 120 || y < -120 || y > H + 120) continue;
      if (pr.kind === 'puddle') {
        ctx.fillStyle = pr.hue > 0.5 ? 'rgba(125,180,220,0.45)' : 'rgba(125,180,220,0.35)';
        ctx.beginPath();
        ctx.ellipse(x, y, pr.r, pr.r * 0.45, 0, 0, TAU);
        ctx.fill();
      } else if (pr.kind === 'crack') {
        ctx.strokeStyle = 'rgba(60,70,85,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + pr.r * 0.6, y + pr.r * 0.3);
        ctx.lineTo(x + pr.r * 0.2, y + pr.r * 0.8);
        ctx.stroke();
      } else if (pr.kind === 'manhole') {
        ctx.strokeStyle = 'rgba(60,70,85,0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(Math.round(x - 12), Math.round(y - 8), 24, 16);
      } else if (pr.kind === 'lamp') {
        ctx.fillStyle = 'rgba(90,100,115,0.5)';
        ctx.fillRect(Math.round(x - 3), Math.round(y - 46), 6, 46);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(Math.round(x - 4), Math.round(y - 52), 8, 6);
        const g = ctx.createRadialGradient(x, y - 50, 2, x, y - 50, 70);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(1, 'rgba(255,204,85,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y - 50, 70, 0, TAU); ctx.fill();
      } else if (pr.kind === 'sign') {
        ctx.fillStyle = pr.hue > 0.66 ? 'rgba(244,114,182,0.9)' : pr.hue > 0.33 ? 'rgba(45,212,191,0.9)' : 'rgba(253,224,71,0.9)';
        ctx.fillRect(Math.round(x - 14), Math.round(y - 22), 28, 8);
      } else if (pr.kind === 'roadline') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(Math.round(x - 34), Math.round(y), 68, 2);
      } else if (pr.kind === 'tree') {
        /* 가로수 + 잎 그늘 (낮 도시, 도트 블록 캐노피) */
        ctx.fillStyle = 'rgba(27,35,48,0.18)';
        ctx.fillRect(Math.round(x - 2), Math.round(y + 2), Math.round(pr.r * 1.6), Math.round(pr.r * 0.6));
        ctx.fillStyle = '#6b4a2a';
        ctx.fillRect(Math.round(x - 3), Math.round(y - 26), 6, 26);
        ctx.fillStyle = '#2f9e44';
        ctx.fillRect(Math.round(x - 12), Math.round(y - 46), 24, 12);
        ctx.fillStyle = '#40c057';
        ctx.fillRect(Math.round(x - 8), Math.round(y - 50), 16, 6);
        ctx.fillRect(Math.round(x + 2), Math.round(y - 44), 10, 6);
      } else {
        ctx.fillStyle = 'rgba(90,100,115,0.30)';
        ctx.fillRect(Math.round(x - 8), Math.round(y - 8), 16, 16);
      }
    }
  }

  _drawSecretMarkers(ctx, W, H, ox, oy) {
    for (const m of this.secretMarkers) {
      const x = m.x + ox;
      const y = m.y + oy;
      const pulse = 1 + Math.sin(m.t * 3) * 0.12;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(m.t * 0.7);
      ctx.strokeStyle = 'rgba(180,83,9,0.9)';
      ctx.lineWidth = 2;
      const r = 22 * pulse;
      ctx.strokeRect(-r / 2, -r / 2, r, r);
      ctx.restore();
      ctx.fillStyle = 'rgba(180,83,9,0.12)';
      ctx.beginPath(); ctx.arc(x, y, 46 * pulse, 0, TAU); ctx.fill();
      ctx.fillStyle = '#92400e';
      ctx.font = 'bold 11px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('차원 균열', x, y - 34);
      ctx.fillStyle = 'rgba(124,69,3,0.9)';
      ctx.font = '10px ui-monospace, Menlo, monospace';
      ctx.fillText(m.itemDrop ? m.itemDrop.name : '미확인 유물', x, y + 40);
    }
  }

  _drawGems(ctx, W, H, ox, oy) {
    for (const g of this.gems) {
      const x = g.x + ox;
      const y = g.y + oy + Math.sin(g.t * 4) * 3;
      if (x < -30 || x > W + 30 || y < -30 || y > H + 30) continue;
      this.sprites.draw(ctx, 'item_shard', x, y, 2);
    }
  }

  _drawDrops(ctx, W, H, ox, oy) {
    for (const it of this.pickups) {
      const x = it.x + ox;
      const y = it.y + oy + Math.sin(it.t * 3 + it.bob) * 3;
      if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;
      if (it.big) {
        ctx.fillStyle = it.kind === 'awakening' ? 'rgba(255,204,85,0.16)' : 'rgba(8,145,178,0.18)';
        ctx.beginPath(); ctx.arc(x, y, 26 + Math.sin(it.t * 3) * 3, 0, TAU); ctx.fill();
      }
      const sprite = it.kind === 'hp' ? 'item_hp' : it.kind === 'mp' ? 'item_mp'
        : it.kind === 'skillbook' ? 'item_book' : it.kind === 'awakening' ? 'item_awaken' : 'item_relic';
      this.sprites.draw(ctx, sprite, x, y, it.big ? 2 : 1.5);
    }
  }

  _drawClouds(ctx, W, H, ox, oy) {
    for (const c of this.clouds) {
      const x = c.x + ox;
      const y = c.y + oy;
      const a = clamp(1 - c.t / c.dur, 0, 1) * 0.22;
      ctx.fillStyle = `rgba(62,242,160,${a})`;
      for (let i = 0; i < 5; i++) {
        const ang = c.t + (i / 5) * TAU;
        const px = x + Math.cos(ang) * c.r * 0.35;
        const py = y + Math.sin(ang) * c.r * 0.25;
        ctx.beginPath(); ctx.arc(px, py, c.r * 0.4, 0, TAU); ctx.fill();
      }
    }
  }

  _drawStrikes(ctx, W, H, ox, oy) {
    for (const s of this.strikes) {
      const x = s.x + ox;
      const y = s.y + oy;
      const p = clamp(s.t / s.delay, 0, 1);
      if (!s.fired) {
        ctx.strokeStyle = 'rgba(255,159,67,0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, s.r, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, s.r * p, 0, TAU); ctx.stroke();
      }
    }
  }

  _drawEnemies(ctx, W, H, ox, oy) {
    const scaleMap = { mob_glitch: 2, mob_drone: 2, mob_shadow: 2, mob_ghoul: 2, mob_wraith: 3, mob_ogre: 3, boss_warden: 4 };
    for (const e of this.enemies) {
      const x = e.x + ox;
      const y = e.y + oy + Math.sin(e.bob) * 2;
      if (x < -80 || x > W + 80 || y < -100 || y > H + 80) continue;
      const scale = scaleMap[e.sprite] || 2;
      /* 그림자 */
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(x, y + (e.sprite === 'boss_warden' ? 46 : 22), 14 * scale * 0.5, 4 * scale * 0.5, 0, 0, TAU);
      ctx.fill();
      const flip = this.player.x < e.x;
      if (e.hitFlash > 0) {
        this.sprites.draw(ctx, e.sprite, x, y, scale, { flip });
        ctx.save();
        ctx.globalAlpha = 0.55;
        this.sprites.draw(ctx, e.sprite, x, y, scale, { silhouette: true, flip });
        ctx.restore();
      } else {
        this.sprites.draw(ctx, e.sprite, x, y, scale, { flip });
      }
      if (e.elite || e.boss) {
        const bw = e.r * 2;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x - bw / 2, y - e.r - 18, bw, 4);
        ctx.fillStyle = e.boss ? '#be123c' : '#ffb35c';
        ctx.fillRect(x - bw / 2, y - e.r - 18, bw * clamp(e.hp / e.maxHp, 0, 1), 4);
      }
    }
  }

  _drawProjectiles(ctx, W, H, ox, oy) {
    for (const pr of this.projectiles) {
      const x = pr.x + ox;
      const y = pr.y + oy;
      if (x < -30 || x > W + 30 || y < -30 || y > H + 30) continue;
      if (pr.kind === 'arrow') {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(pr.angle);
        ctx.fillStyle = pr.color;
        ctx.fillRect(-8, -1, 14, 2);
        ctx.fillStyle = '#fff6d6';
        ctx.fillRect(4, -2, 4, 4);
        ctx.restore();
      } else {
        ctx.fillStyle = pr.color;
        ctx.beginPath(); ctx.arc(x, y, pr.r + 2, 0, TAU); ctx.fill();
        ctx.fillStyle = '#eafcff';
        ctx.fillRect(x - 2, y - 2, 4, 4);
      }
    }
  }

  _drawPlayer(ctx, W, H, ox, oy) {
    const p = this.player;
    const x = p.x + ox;
    const y = p.y + oy + Math.sin(p.bob) * 1.5;
    const w = WEAPONS[p.weaponId];

    /* 그림자 */
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(x, y + 26, 16, 5, 0, 0, TAU); ctx.fill();

    /* 차원 오라 */
    const aura = p.awakened ? 'rgba(255,204,85,0.16)' : 'rgba(8,145,178,0.12)';
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(x, y, 34 + Math.sin(this.state.t * 3) * 2, 0, TAU); ctx.fill();

    if (p.shield > 0) {
      ctx.strokeStyle = 'rgba(8,145,178,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 32, 0, TAU); ctx.stroke();
    }

    const flip = Math.cos(p.facing) < -0.15;
    this.sprites.draw(ctx, w.sprite, x, y, 3, { flip });

    if (p.overclock > 0) {
      ctx.fillStyle = 'rgba(255,204,85,0.8)';
      for (let i = 0; i < 3; i++) {
        const a = this.state.t * 6 + (i / 3) * TAU;
        ctx.fillRect(x + Math.cos(a) * 26, y - 6 + Math.sin(a) * 12, 3, 3);
      }
    }
    if (this.debugInvincible) {
      ctx.strokeStyle = 'rgba(255,77,109,0.6)';
      ctx.strokeRect(x - 18, y - 26, 36, 52);
    }
  }

  _drawEffects(ctx, W, H, ox, oy) {
    for (const e of this.effects) {
      const k = clamp(e.t / e.dur, 0, 1);
      const x = (e.x != null ? e.x : 0) + ox;
      const y = (e.y != null ? e.y : 0) + oy;
      if (e.kind === 'ring') {
        const r = lerp(e.r0, e.r1, k);
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = 1 - k;
        ctx.lineWidth = 3 * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (e.kind === 'slash') {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(e.angle);
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = 1 - k;
        ctx.lineWidth = 6 * (1 - k) + 1;
        ctx.beginPath();
        ctx.arc(0, 0, e.range * 0.72, -e.arc / 2, e.arc / 2);
        ctx.stroke();
        ctx.restore();
        ctx.globalAlpha = 1;
      } else if (e.kind === 'jab') {
        ctx.fillStyle = e.color;
        ctx.globalAlpha = 1 - k;
        const s = 6 * (1 - k) + 2;
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
        ctx.globalAlpha = 1;
      } else if (e.kind === 'muzzle') {
        ctx.fillStyle = e.color;
        ctx.globalAlpha = 1 - k;
        ctx.fillRect(x - 3, y - 3, 6, 6);
        ctx.globalAlpha = 1;
      } else if (e.kind === 'burst') {
        const r = lerp(e.r0, e.r1, k);
        ctx.fillStyle = e.color;
        ctx.globalAlpha = (1 - k) * 0.35;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      } else if (e.kind === 'spark') {
        ctx.fillStyle = e.color;
        ctx.globalAlpha = 1 - k;
        ctx.fillRect(x - 2, y - 2, 4, 4);
        ctx.globalAlpha = 1;
      } else if (e.kind === 'bolt') {
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = 1 - k;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const x1 = e.x1 + ox;
        const y1 = e.y1 + oy;
        const x2 = e.x2 + ox;
        const y2 = e.y2 + oy;
        ctx.moveTo(x1, y1);
        const segs = 4;
        for (let i = 1; i < segs; i++) {
          const px = lerp(x1, x2, i / segs) + rand(-8, 8);
          const py = lerp(y1, y2, i / segs) + rand(-8, 8);
          ctx.lineTo(px, py);
        }
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (e.kind === 'dash') {
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = 1 - k;
        ctx.lineWidth = 10 * (1 - k) + 2;
        ctx.beginPath();
        ctx.moveTo(e.x1 + ox, e.y1 + oy);
        ctx.lineTo(e.x2 + ox, e.y2 + oy);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (e.kind === 'strike') {
        const r = lerp(e.r0, e.r1, k);
        ctx.fillStyle = e.color;
        ctx.globalAlpha = (1 - k) * 0.5;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  _drawTexts(ctx, W, H, ox, oy) {
    for (const t of this.texts) {
      const p = t.t / t.dur;
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = t.color;
      ctx.font = `bold ${t.size}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(t.text, t.x + ox, t.y + oy);
      ctx.globalAlpha = 1;
    }
  }

  _drawVignette(ctx, W, H) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(27,35,48,0.14)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,77,109,${this.flash * 0.18})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  /* ------------------------------------------------------------ debug API */
  _exposeDebugApi() {
    const self = this;
    window.__RPG__ = {
      version: CONFIG.version,
      screen: () => self.state.screen,
      phase: () => self.state.phase,
      errors: () => (window.__ERRORS__ || []).slice(),
      state: () => ({
        screen: self.state.screen,
        mode: self.state.mode,
        phase: self.state.phase,
        scouterOpen: self.scouter.open,
        t: self.state.t,
        level: self.player ? self.player.level : null,
        hp: self.player ? Math.round(self.player.hp) : null,
        mp: self.player ? Math.round(self.player.mp) : null,
        weapon: self.player ? self.player.weaponId : null,
        skills: self.player ? self.player.skills.map((s) => s.id) : [],
        slotCap: self.player ? self.player.slotCap : null,
        enemies: self.enemies.length,
        kills: self.stats ? self.stats.kills : 0,
        nearby: self.state.nearby.length,
        spots: self.secretMarkers.length,
        transport: self.state.transport,
        hasUnclaimed: self.state.hasUnclaimed,
        sharePresence: !!self.state.sharePresence,
        presenceSentAt: self.mock && self.mock.lastPresence ? self.mock.lastPresence.updatedAt : null,
        cameraRunning: !!(self.camera && self.camera.running),
        cameraPermission: !!self.cameraPermission,
      }),
      togglePresence: (on) => self._togglePresence(on == null ? !self.state.sharePresence : on),
      start: (weaponId = 'neon_cutter', mode = 'preview') => {
        self.state.mode = mode;
        self._setModeBadges();
        if (mode === 'preview' && !self.simSensor) {
          self.simSensor = new SimulatedSensorSource({ canvas: self.dom.scouterSim });
        }
        return self.startRun(weaponId);
      },
      openScouter: () => self.openScouter(),
      closeScouter: () => self.closeScouter(),
      scan: () => self.scouter.scan(),
      setHeading: (deg) => { self.scouter.manualHeading = deg; self.state.geo.heading = deg; },
      setTime: (t) => { self.state.t = t; },
      grantItem: (kind) => {
        if (kind === 'skillbook') self._grantSkillbook();
        else if (kind === 'awakening') self._grantAwakening();
        else if (kind === 'relic') self._grantRelic(RELICS[0]);
        else if (kind === 'hp') self.player.hp = Math.min(self.player.maxHp, self.player.hp + 50);
      },
      grantSkill: (id) => {
        if (!SKILLS[id] || !self.player) return false;
        self.player.skills.push({ id, enabled: true, cd: 0, profPoints: 0, profLevel: 0 });
        self._buildSkillSlots();
        return true;
      },
      levelUp: () => self._levelUp(),
      addXp: (n) => self._gainXp(n),
      hurt: (n) => self._hurtPlayer(n),
      invincible: (v) => { self.debugInvincible = !!v; },
      spawnBoss: () => self._spawnEnemy('abyss_warden', { ring: 300 }),
      spawnElite: () => self._spawnEnemy('scrap_ogre', { ring: 260 }),
      killAll: () => { for (const e of [...self.enemies]) self._killEnemy(e); },
      pollSpots: () => self._pollSecretSpots(),
      dispose: () => { if (self.camera) self.camera.stop(); if (self.scouterApi) self.scouterApi.stop(); },
      forceSpot: (i = 0) => {
        const tpl = self.mock._spots[i];
        if (!tpl) return null;
        self._addSecretMarker({
          spotToken: tpl.token, source: tpl.source, distanceM: 12,
          bearingDeg: 0, itemDrop: { itemId: tpl.itemId, kind: 'skillbook', rarity: 'secret', name: '테스트 스킬 칩', isFirstDiscovery: true },
        });
        return tpl.token;
      },
      ui: () => ({
        toast: self.dom.toastLayer ? self.dom.toastLayer.children.length : 0,
        slots: self.dom.skillSlots ? self.dom.skillSlots.children.length : 0,
      }),
    };
  }
}

/* =========================================================================
 * 부트스트랩
 * ========================================================================= */
const game = new Game();
window.__GAME__ = game;
game.init().catch((err) => {
  console.error('[parallel-city] init failed', err);
  if (window.__ERRORS__) window.__ERRORS__.push('init: ' + (err && err.message || err));
});

/* 마우스 조준 (PC) */
window.addEventListener('mousemove', (e) => {
  if (!game || game.state.screen !== 'game') return;
  const rect = game.dom.gameCanvas.getBoundingClientRect();
  game.input.aim = { x: e.clientX - rect.left, y: e.clientY - rect.top };
});
