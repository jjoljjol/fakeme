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
  CONFIG, WEAPONS, WEAPON_ORDER, SKILLS, SKILL_ORDER, ENEMY_TYPES,
  ENEMY_SCHEDULE, AWAKENING, RELICS, DROPS, PROGRESSION, LORE, LENS_CARDS,
  MUNDANE_PERSONAS, AVATAR_PRESETS, SpriteBank,
} from './data.js';
import {
  SecretSpotAdapter, RealtimeScouterAdapter, MockAdapter, createPlayerId, DEMO_ORIGIN,
} from './adapters.js';
import {
  ScouterView, SimulatedSensorSource, SensorRegistry, HeadingProvider,
} from './scouter.js';
import { fxMethods } from './src/render/fx.js';
import { hudMethods } from './src/render/hud.js';
import { createView, PERSPECTIVE } from './src/render/camera.js';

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

  /* 거리 경계 — 벽 안쪽 면(world x = ±wallX)을 넘지 못하게 민다.
     x만 자르므로 y 이동은 그대로라 경계에 붙어도 멈추지 않는다. */
  _clampStreet(o, r) {
    const lim = PERSPECTIVE.wallX - r;
    if (o.x > lim) {
      o.x = lim;
      if (o.kvx > 0) o.kvx = 0;
    } else if (o.x < -lim) {
      o.x = -lim;
      if (o.kvx < 0) o.kvx = 0;
    }
  }

  /* 몹용 — 벽에 닿으면 안쪽으로 살짝 튕긴다 (붙어서 미끄러지지 않게) */
  _clampStreetBounce(e, r) {
    const lim = PERSPECTIVE.wallX - r;
    const side = e.x > lim ? 1 : e.x < -lim ? -1 : 0;
    if (!side) return;
    e.x = side * lim;
    if ((e.wallCd || 0) > 0) return;
    e.wallCd = PERSPECTIVE.wallBounceCd;
    e.kvx = -side * PERSPECTIVE.wallBounce;
  }

  /* 몹끼리 겹침 풀기 — 격자로 이웃만 보고 아주 약하게 민다 */
  _separateEnemies() {
    /* 두 번 돌려 깊게 겹친 덩어리도 풀리게 한다 (비용은 격자라 작다) */
    for (let pass = 0; pass < 2; pass++) this._separatePass();
  }

  _separatePass() {
    const cell = PERSPECTIVE.sepCell;
    const grid = new Map();
    for (const e of this.enemies) {
      if (e.dead) continue;
      const key = (Math.floor(e.x / cell) + 64) * 256 + (Math.floor(e.y / cell) + 64);
      let b = grid.get(key);
      if (!b) { b = []; grid.set(key, b); }
      b.push(e);
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      const gx = Math.floor(e.x / cell) + 64;
      const gy = Math.floor(e.y / cell) + 64;
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const b = grid.get((gx + ox) * 256 + (gy + oy));
          if (!b) continue;
          for (const o of b) {
            if (o.id <= e.id) continue;
            const dx = o.x - e.x;
            const dy = o.y - e.y;
            const min = e.r + o.r;
            const d2 = dx * dx + dy * dy;
            if (d2 >= min * min) continue;
            let nx;
            let ny;
            let d;
            if (d2 < 1e-6) {
              /* 완전히 같은 좌표면 방향이 없다 — id로 결정적인 방향을 준다 */
              const a = (e.id * 2.399963) % TAU;
              nx = Math.cos(a);
              ny = Math.sin(a);
              d = 0;
            } else {
              d = Math.sqrt(d2);
              nx = dx / d;
              ny = dy / d;
            }
            const push = (min - d) * PERSPECTIVE.sepStrength * 0.5;
            e.x -= nx * push;
            e.y -= ny * push;
            o.x += nx * push;
            o.y += ny * push;
          }
        }
      }
    }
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
    /* 피격 넉백 — 벽에 닿으면 _clampStreet가 x 성분을 0으로 만든다 */
    if (p.kvx || p.kvy) {
      p.x += p.kvx * dt;
      p.y += p.kvy * dt;
      const kd = Math.exp(-9 * dt);
      p.kvx *= kd;
      p.kvy *= kd;
      if (Math.abs(p.kvx) < 1) p.kvx = 0;
      if (Math.abs(p.kvy) < 1) p.kvy = 0;
    }
    const B = CONFIG.world.bounds / 2;
    p.x = clamp(p.x, -B, B);
    p.y = clamp(p.y, -B, B);
    /* 거리 양옆 건물 벽 — 월드 좌표 기준으로 막는다 */
    this._clampStreet(p, CONFIG.world.playerRadius);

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
    /* 스폰 지점이 벽 밖이면 y축으로 반사한다 — 링 거리를 유지해
       플레이어 코앞에 튀어나오지 않게 한다. */
    const lim = PERSPECTIVE.wallX - (def.radius || 0);
    let sx = p.x + Math.cos(angle) * ring;
    let sy = p.y + Math.sin(angle) * ring;
    if (sx > lim || sx < -lim) {
      const a2 = Math.PI - angle;
      sx = p.x + Math.cos(a2) * ring;
      sy = p.y + Math.sin(a2) * ring;
      if (sx > lim) sx = lim;
      else if (sx < -lim) sx = -lim;
    }
    const e = {
      id: ++this._enemyId,
      typeId,
      x: sx,
      y: sy,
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
      e.wallCd = Math.max(0, (e.wallCd || 0) - dt);
      this._clampStreetBounce(e, e.r);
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
          if (Math.hypot(p.x - e.x, p.y - e.y) < 250) this._hurtPlayer(e.damage * 0.55, e.x, e.y);
        }
      }

      if (d < hitR + e.r && e.touchCd <= 0) {
        e.touchCd = CONFIG.player.touchCooldownSec;
        this._hurtPlayer(e.damage, e.x, e.y);
        e.kvx -= (dx / d) * 90;
        e.kvy -= (dy / d) * 90;
      }
    }
    this._separateEnemies();
    for (const e of this.enemies) if (!e.dead) this._clampStreet(e, e.r);
    this.enemies = this.enemies.filter((e) => !e.dead);
  }

  _hurtPlayer(amount, fromX, fromY) {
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
    if (fromX != null) {
      const a = Math.atan2(p.y - fromY, p.x - fromX);
      p.kvx = (p.kvx || 0) + Math.cos(a) * PERSPECTIVE.hitKnockback;
      p.kvy = (p.kvy || 0) + Math.sin(a) * PERSPECTIVE.hitKnockback;
    }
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
    /* 가짜 3D: 월드 좌표를 눕힌 지면에 투영한다 (src/render/camera.js) */
    const view = createView(this.player.x + shakeX, this.player.y + shakeY, W, H);

    this._drawSky(ctx, W, H, view);
    this._drawGround(ctx, W, H, view);
    this._drawStreetWalls(ctx, W, H, view);
    this._drawProps(ctx, W, H, view);
    this._drawSecretMarkers(ctx, W, H, view);
    this._drawDrops(ctx, W, H, view);
    this._drawGems(ctx, W, H, view);
    this._drawClouds(ctx, W, H, view);
    this._drawStrikes(ctx, W, H, view);
    /* 깊이 정렬: 플레이어보다 먼 적 → 플레이어 → 가까운 적 */
    this._drawEnemies(ctx, W, H, view, 'behind');
    this._drawPlayer(ctx, W, H, view);
    this._drawEnemies(ctx, W, H, view, 'front');
    this._drawProjectiles(ctx, W, H, view);
    this._drawEffects(ctx, W, H, view);
    this._drawTexts(ctx, W, H, view);
    this._drawFog(ctx, W, H, view);
    this._drawAmbient(ctx, W, H);
    this._drawVignette(ctx, W, H);
  }

  /* 하늘 + 원경 스카이라인 (층마다 다른 시차, 옆면에 조명) */
  _drawSky(ctx, W, H, view) {
    const top = view.groundTop;
    const g = ctx.createLinearGradient(0, 0, 0, top + 2);
    g.addColorStop(0, '#cfe0f7');
    g.addColorStop(0.6, '#e6eef8');
    g.addColorStop(1, '#f3ecdf');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, top + 2);

    /* 스카이라인은 정적이라 한 번만 그려 두고 시차만큼 밀어서 붙인다 */
    if (!this._skyCache || this._skyCache.W !== W || this._skyCache.top !== top || this._skyCache.dpr !== this.dpr) {
      this._buildSkyCache(W, top);
    }
    const vpx = view.vpx;
    const vpy = view.horizonY;
    for (const L of this._skyCache.layers) {
      const off = (((view.camX * L.par) % 78) + 78) % 78;
      ctx.drawImage(L.cv, -off, 0, L.w, top);
      /* 옆면 — 소실점 기준으로 보이는 쪽 면만. 빛은 좌상단이라 왼면이 밝다 */
      for (const b of L.buildings) {
        const x = b.x - off;
        if (x > W + 60 || x + b.w < -60) continue;
        const cx = x + b.w / 2;
        const rightOfVp = cx > vpx;
        const edge = rightOfVp ? x : x + b.w;
        const dir = rightOfVp ? -1 : 1;
        const sw = Math.max(4, b.h * view.P.sideDepth * Math.min(1, Math.abs(cx - vpx) / (W * 0.5) + 0.2));
        const t = Math.min(0.55, sw / Math.max(60, Math.abs(edge - vpx)));
        const topY = top - b.h;
        const farTop = topY + (vpy - topY) * t;
        ctx.fillStyle = rightOfVp ? L.sideLit : L.sideDark;
        ctx.beginPath();
        ctx.moveTo(edge, topY);
        ctx.lineTo(edge + dir * sw, farTop);
        ctx.lineTo(edge + dir * sw, top);
        ctx.lineTo(edge, top);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  /* 스카이라인 2층을 캔버스에 한 번만 그려 캐시한다 (건물 목록도 같이 저장) */
  _buildSkyCache(W, top) {
    const unit = 78;
    const w = Math.ceil(W / unit) * unit + unit * 2;
    const specs = [
      { par: 0.12, alpha: 0.5, color: '#b7c6da', lit: '#cfdae8', dark: '#91a1b6', minH: 40, maxH: 110, win: 0.55 },
      { par: 0.3, alpha: 0.78, color: '#93a6bf', lit: '#b0c1d6', dark: '#6d7f96', minH: 66, maxH: 190, win: 0.85 },
    ];
    const layers = [];
    for (const sp of specs) {
      const cv = document.createElement('canvas');
      cv.width = Math.round(w * this.dpr);
      cv.height = Math.round(top * this.dpr);
      const cx = cv.getContext('2d');
      cx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const buildings = [];
      const count = Math.ceil(w / unit) + 1;
      for (let i = 0; i < count; i++) {
        const r = mulberry32((i - 1) * 7919 + 13);
        const h = sp.minH + r() * (sp.maxH - sp.minH);
        const bw = unit * (0.62 + r() * 0.5);
        const x = i * unit;
        const y = top - h;
        cx.globalAlpha = sp.alpha;
        cx.fillStyle = sp.color;
        cx.fillRect(Math.round(x), Math.round(y), Math.round(bw), Math.round(h));
        cx.globalAlpha = sp.alpha * sp.win;
        cx.fillStyle = '#f8fafc';
        const cols = Math.max(1, Math.floor(bw / 16));
        const rows = Math.max(1, Math.floor(h / 20));
        for (let c2 = 0; c2 < cols; c2++) {
          for (let ry = 0; ry < rows; ry++) {
            if (r() < 0.45) continue;
            cx.fillRect(Math.round(x + 6 + c2 * 16), Math.round(y + 8 + ry * 20), 5, 8);
          }
        }
        buildings.push({ x, w: bw, h });
      }
      cx.globalAlpha = 1;
      layers.push({ cv, par: sp.par, w, buildings, sideLit: sp.lit, sideDark: sp.dark });
    }
    this._skyCache = { W, top, dpr: this.dpr, layers };
  }

  /* 지면 — 소실점으로 모이는 원근 격자 + 눕힌 도시 블록 */
  _drawGround(ctx, W, H, view) {
    const top = view.groundTop;
    const vpx = view.vpx;
    const vpy = view.horizonY;
    ctx.fillStyle = '#c2bba9';
    ctx.fillRect(0, top, W, H - top);

    /* 먼 건물 띠 — 지평선 바로 아래 민무늬 띠를 채운다 (캐시) */
    if (!this._farBand || this._farBand.W !== W || this._farBand.dpr !== this.dpr) this._buildFarBand(W);
    const fb = this._farBand;
    const foff = (((view.camX * 0.5) % 46) + 46) % 46;
    ctx.drawImage(fb.cv, -foff, top - fb.hgt + 2, fb.w, fb.hgt);

    const nearY = view.worldBottom;
    const nearPy = view.py(nearY);
    const farY = view.camY - 1600;
    const span = W * 1.3;

    /* 세로 격자 — 아래 끝에서 소실점으로 모이는 직선 */
    const grid = 96;
    ctx.strokeStyle = 'rgba(27,35,48,0.12)';
    ctx.lineWidth = 1;
    const gx0 = Math.floor((view.camX - span) / grid) * grid;
    for (let wx = gx0; wx <= view.camX + span; wx += grid) {
      ctx.beginPath();
      ctx.moveTo(view.px(wx, nearY), nearPy);
      ctx.lineTo(vpx, vpy);
      ctx.stroke();
    }
    /* 가로 격자 — 원근 간격으로 좁아진다 */
    const gy0 = Math.floor(farY / grid) * grid;
    for (let wy = gy0; wy <= nearY; wy += grid) {
      const y = view.py(wy);
      if (y < top || y > H) continue;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    /* 큰 격자 */
    ctx.strokeStyle = 'rgba(27,35,48,0.07)';
    const bx0 = Math.floor((view.camX - span) / 480) * 480;
    for (let wx = bx0; wx <= view.camX + span; wx += 480) {
      ctx.beginPath();
      ctx.moveTo(view.px(wx, nearY), nearPy);
      ctx.lineTo(vpx, vpy);
      ctx.stroke();
    }
    const by0 = Math.floor(farY / 480) * 480;
    for (let wy = by0; wy <= nearY; wy += 480) {
      const y = view.py(wy);
      if (y < top || y > H) continue;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    /* 도시 블록 — 원근이 걸린 사각형(사다리꼴) */
    const CELL = 640;
    const BLOCK = 400;
    const cx0 = Math.floor((view.camX - span) / CELL) - 1;
    const cx1 = Math.ceil((view.camX + span) / CELL) + 1;
    const cy0 = Math.floor(farY / CELL) - 1;
    const cy1 = Math.ceil(nearY / CELL) + 1;
    for (let gx = cx0; gx <= cx1; gx++) {
      for (let gy = cy0; gy <= cy1; gy++) {
        const wx = gx * CELL + (CELL - BLOCK) / 2;
        const wy = gy * CELL + (CELL - BLOCK) / 2;
        const y1 = view.py(wy);
        const y2 = view.py(wy + BLOCK);
        if (y2 < top || y1 > H) continue;
        const x1 = view.px(wx, wy);
        const x2 = view.px(wx + BLOCK, wy);
        const x3 = view.px(wx + BLOCK, wy + BLOCK);
        const x4 = view.px(wx, wy + BLOCK);
        ctx.beginPath();
        ctx.moveTo(x1, y1); ctx.lineTo(x2, y1); ctx.lineTo(x3, y2); ctx.lineTo(x4, y2);
        ctx.closePath();
        ctx.fillStyle = '#d6cfbd';
        ctx.fill();
        ctx.strokeStyle = 'rgba(27,35,48,0.28)';
        ctx.lineWidth = 2;
        ctx.stroke();
        /* 보도 턱 — 앞면에 높이를 준다 (빛은 좌상단, 앞면은 그늘) */
        const curbH = Math.max(2, 12 * view.scale(wy + BLOCK));
        ctx.fillStyle = '#b0a894';
        ctx.beginPath();
        ctx.moveTo(x4, y2); ctx.lineTo(x3, y2);
        ctx.lineTo(x3, y2 + curbH); ctx.lineTo(x4, y2 + curbH);
        ctx.closePath();
        ctx.fill();
        /* 코너 표식 */
        ctx.fillStyle = 'rgba(219,39,119,0.28)';
        ctx.fillRect(Math.round(x1), Math.round(y1), 16, 2);
        ctx.fillRect(Math.round(x1), Math.round(y1), 2, 12);
        /* 횡단보도 — 남쪽 가장자리 흰 줄무늬 */
        const sy1 = view.py(wy + BLOCK - 30);
        const sy2 = view.py(wy + BLOCK - 16);
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        for (let i = 0; i < 5; i++) {
          const sx1 = view.px(wx + 16 + i * 76, wy + BLOCK - 30);
          const sx2 = view.px(wx + 16 + i * 76 + 40, wy + BLOCK - 30);
          ctx.fillRect(Math.round(sx1), Math.round(sy1), Math.max(2, Math.round(sx2 - sx1)), Math.max(2, Math.round(sy2 - sy1)));
        }
      }
    }
  }

  /* 먼 건물 띠 — 지평선에 붙는 낮은 스카이라인 (한 번만 그려 캐시) */
  _buildFarBand(W) {
    const unit = 46;
    const w = Math.ceil(W / unit) * unit + unit * 2;
    const hgt = 64;
    const cv = document.createElement('canvas');
    cv.width = Math.round(w * this.dpr);
    cv.height = Math.round(hgt * this.dpr);
    const c = cv.getContext('2d');
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const count = Math.ceil(w / unit) + 1;
    for (let i = 0; i < count; i++) {
      const r = mulberry32((i - 1) * 3571 + 7);
      const bh = 14 + r() * 34;
      const bw = unit * (0.7 + r() * 0.5);
      const x = i * unit;
      c.fillStyle = 'rgba(150,163,182,0.85)';
      c.fillRect(Math.round(x), Math.round(hgt - bh), Math.round(bw), Math.round(bh));
      c.fillStyle = 'rgba(255,255,255,0.3)';
      c.fillRect(Math.round(x), Math.round(hgt - bh), Math.round(bw), 2);
    }
    this._farBand = { cv, w, hgt, W, dpr: this.dpr };
  }

  /* 거리 양옆 건물 — 광장이 아니라 거리처럼 보이게.
     앞면은 카메라를, 옆면은 소실점 쪽을 향한다. x는 카메라 기준 고정 거리,
     y는 월드 고정이라 지나간다. 창문 배치는 한 번만 계산한다. */
  _drawStreetWalls(ctx, W, H, view) {
    const P = view.P;
    const top = view.groundTop;
    const seg = P.wallSeg;
    const gap = P.wallGap;
    const h = P.wallHeight;
    const halfW = P.wallWidth / 2;
    const depth = P.wallDepth;
    if (!this._wallWin) {
      const r = mulberry32(4242);
      this._wallWin = [];
      for (let i = 0; i < 6; i++) this._wallWin.push([0.18 + (i % 3) * 0.28, 0.2 + Math.floor(i / 3) * 0.32, r()]);
    }
    const yStart = Math.floor((view.camY - 1900) / (seg + gap)) * (seg + gap);
    const yEnd = view.camY + 900;
    for (const side of [-1, 1]) {
      const wx = side * (P.wallX + P.wallWidth / 2);
      const innerX = side > 0 ? wx - halfW : wx + halfW;
      for (let wy = yStart; wy < yEnd; wy += seg + gap) {
        const yb = wy + seg;
        const sF = view.scale(yb);
        const yF = view.py(yb);
        const hF = h * sF;
        if (yF - hF > H + 40 || yF < top - 40) continue;
        const xL = view.px(wx - halfW, yb);
        const xR = view.px(wx + halfW, yb);
        if (xR < -80 || xL > W + 80) continue;
        /* 옆면 — 소실점 쪽 면. 빛은 좌상단이라 오른쪽 건물의 왼면이 밝다 */
        const yBack = yb - depth;
        const sB = view.scale(yBack);
        const yB = view.py(yBack);
        const xIn = view.px(innerX, yb);
        const xInB = view.px(innerX, yBack);
        ctx.beginPath();
        ctx.moveTo(xIn, yF); ctx.lineTo(xInB, yB);
        ctx.lineTo(xInB, yB - h * sB); ctx.lineTo(xIn, yF - hF);
        ctx.closePath();
        ctx.fillStyle = side > 0 ? '#a9b6c9' : '#76839a';
        ctx.fill();
        /* 앞면 */
        ctx.fillStyle = side > 0 ? '#93a1b6' : '#8896ab';
        ctx.fillRect(Math.round(xL), Math.round(yF - hF), Math.max(1, Math.round(xR - xL)), Math.max(1, Math.round(hF)));
        /* 옥상 띠 */
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(Math.round(xL), Math.round(yF - hF), Math.max(1, Math.round(xR - xL)), 3);
        /* 창문 */
        ctx.fillStyle = side > 0 ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.38)';
        const ww = Math.max(2, (xR - xL) * 0.16);
        const wh = Math.max(2, hF * 0.1);
        for (const [u, v, rnd] of this._wallWin) {
          if (rnd < 0.2) continue;
          ctx.fillRect(Math.round(xL + (xR - xL) * u), Math.round(yF - hF + hF * v), Math.round(ww), Math.round(wh));
        }
        /* 바닥 접지 — 건물이 땅에 닿는 어두운 띠 */
        ctx.fillStyle = 'rgba(27,35,48,0.22)';
        ctx.fillRect(Math.round(xL), Math.round(yF - 4), Math.max(1, Math.round(xR - xL)), 4);
        /* 구간 사이 낮은 담 — 길이 끊기지 않게 막는다 */
        const yG = view.py(yb + gap);
        const sG = view.scale(yb + gap);
        const lowH = P.wallLowHeight * sG;
        if (yG - lowH < H + 40 && yG > top - 40) {
          const xLg = view.px(wx - halfW, yb + gap);
          const xRg = view.px(wx + halfW, yb + gap);
          ctx.fillStyle = side > 0 ? '#8e9bb0' : '#7b889d';
          ctx.fillRect(Math.round(xLg), Math.round(yG - lowH), Math.max(1, Math.round(xRg - xLg)), Math.max(1, Math.round(lowH)));
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fillRect(Math.round(xLg), Math.round(yG - lowH), Math.max(1, Math.round(xRg - xLg)), 2);
        }
      }
    }
  }

  /* 소품 — 빛은 좌상단, 그림자는 우하단. 세로로 살짝 늘린다 */
  _drawProps(ctx, W, H, view) {
    const top = view.groundTop;
    const ST = view.P.stretch;
    const SH = view.P.shadow;
    for (const pr of this.props) {
      const s = view.scale(pr.y);
      const x = view.px(pr.x, pr.y);
      const y = view.py(pr.y);
      if (x < -140 || x > W + 140 || y < top - 80 || y > H + 140) continue;
      const shx = x + view.P.light.x * -SH.len * s;
      const shy = y + view.P.light.y * -SH.len * s * 0.45;
      if (pr.kind === 'puddle') {
        ctx.fillStyle = pr.hue > 0.5 ? 'rgba(125,180,220,0.45)' : 'rgba(125,180,220,0.35)';
        ctx.beginPath();
        ctx.ellipse(x, y, pr.r * s, pr.r * 0.45 * s, 0, 0, TAU);
        ctx.fill();
      } else if (pr.kind === 'crack') {
        ctx.strokeStyle = 'rgba(60,70,85,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + pr.r * 0.6 * s, y + pr.r * 0.3 * s);
        ctx.lineTo(x + pr.r * 0.2 * s, y + pr.r * 0.8 * s);
        ctx.stroke();
      } else if (pr.kind === 'manhole') {
        ctx.strokeStyle = 'rgba(60,70,85,0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(Math.round(x - 12 * s), Math.round(y - 8 * s), Math.round(24 * s), Math.round(16 * s));
      } else if (pr.kind === 'lamp') {
        ctx.fillStyle = 'rgba(27,35,48,0.18)';
        ctx.beginPath(); ctx.ellipse(shx, shy, 9 * s, 4 * s, 0, 0, TAU); ctx.fill();
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, ST);
        ctx.fillStyle = 'rgba(90,100,115,0.5)';
        ctx.fillRect(Math.round(-3 * s), Math.round(-46 * s), Math.max(2, Math.round(6 * s)), Math.round(46 * s));
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(Math.round(-4 * s), Math.round(-52 * s), Math.max(2, Math.round(8 * s)), Math.max(2, Math.round(6 * s)));
        /* 빛은 좌상단 — 전등 오른쪽 면을 살짝 어둡게 */
        ctx.fillStyle = 'rgba(27,35,48,0.22)';
        ctx.fillRect(Math.round(1 * s), Math.round(-46 * s), Math.max(1, Math.round(2 * s)), Math.round(46 * s));
        ctx.restore();
      } else if (pr.kind === 'sign') {
        ctx.fillStyle = 'rgba(27,35,48,0.16)';
        ctx.beginPath(); ctx.ellipse(shx, shy, 12 * s, 3 * s, 0, 0, TAU); ctx.fill();
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, ST);
        ctx.fillStyle = pr.hue > 0.66 ? 'rgba(244,114,182,0.9)' : pr.hue > 0.33 ? 'rgba(45,212,191,0.9)' : 'rgba(253,224,71,0.9)';
        ctx.fillRect(Math.round(-14 * s), Math.round(-22 * s), Math.round(28 * s), Math.max(2, Math.round(8 * s)));
        ctx.fillStyle = 'rgba(27,35,48,0.25)';
        ctx.fillRect(Math.round(4 * s), Math.round(-22 * s), Math.round(10 * s), Math.max(2, Math.round(8 * s)));
        ctx.restore();
      } else if (pr.kind === 'roadline') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(Math.round(x - 34 * s), Math.round(y), Math.round(68 * s), Math.max(1, Math.round(2 * s)));
      } else if (pr.kind === 'tree') {
        /* 접지 그림자 */
        ctx.fillStyle = 'rgba(27,35,48,0.22)';
        ctx.beginPath(); ctx.ellipse(shx + 4 * s, shy + 1 * s, 15 * s, 5 * s, 0, 0, TAU); ctx.fill();
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, ST);
        ctx.fillStyle = '#6b4a2a';
        ctx.fillRect(Math.round(-3 * s), Math.round(-26 * s), Math.max(2, Math.round(6 * s)), Math.round(26 * s));
        ctx.fillStyle = '#2f9e44';
        ctx.fillRect(Math.round(-12 * s), Math.round(-46 * s), Math.round(24 * s), Math.round(12 * s));
        ctx.fillStyle = '#40c057';
        ctx.fillRect(Math.round(-8 * s), Math.round(-50 * s), Math.round(16 * s), Math.round(6 * s));
        ctx.fillRect(Math.round(2 * s), Math.round(-44 * s), Math.round(10 * s), Math.round(6 * s));
        /* 잎 오른쪽 면은 그늘 */
        ctx.fillStyle = 'rgba(27,35,48,0.18)';
        ctx.fillRect(Math.round(2 * s), Math.round(-46 * s), Math.round(10 * s), Math.round(12 * s));
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(27,35,48,0.18)';
        ctx.beginPath(); ctx.ellipse(shx, shy, 10 * s, 4 * s, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(90,100,115,0.35)';
        ctx.fillRect(Math.round(x - 8 * s), Math.round(y - 16 * s), Math.round(16 * s), Math.round(16 * s));
        ctx.fillStyle = 'rgba(27,35,48,0.22)';
        ctx.fillRect(Math.round(x + 2 * s), Math.round(y - 16 * s), Math.round(6 * s), Math.round(16 * s));
      }
    }
  }

  _drawSecretMarkers(ctx, W, H, view) {
    for (const m of this.secretMarkers) {
      const s = view.scale(m.y);
      const x = view.px(m.x, m.y);
      const y = view.py(m.y);
      const pulse = 1 + Math.sin(m.t * 3) * 0.12;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(m.t * 0.7);
      ctx.strokeStyle = 'rgba(180,83,9,0.9)';
      ctx.lineWidth = 2;
      const r = 22 * pulse * s;
      ctx.strokeRect(-r / 2, -r / 2, r, r);
      ctx.restore();
      ctx.fillStyle = 'rgba(180,83,9,0.12)';
      ctx.beginPath(); ctx.arc(x, y, 46 * pulse * s, 0, TAU); ctx.fill();
      ctx.fillStyle = '#92400e';
      ctx.font = `bold ${Math.round(11 * s)}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText('차원 균열', x, y - 34 * s);
      ctx.fillStyle = 'rgba(124,69,3,0.9)';
      ctx.font = `${Math.round(10 * s)}px ui-monospace, Menlo, monospace`;
      ctx.fillText(m.itemDrop ? m.itemDrop.name : '미확인 유물', x, y + 40 * s);
    }
  }

  _drawGems(ctx, W, H, view) {
    for (const g of this.gems) {
      const s = view.scale(g.y);
      const x = view.px(g.x, g.y);
      const y = view.py(g.y) + Math.sin(g.t * 4) * 3 * s;
      if (x < -30 || x > W + 30 || y < view.groundTop - 30 || y > H + 30) continue;
      this.sprites.draw(ctx, 'item_shard', x, y, 2 * s);
    }
  }

  _drawDrops(ctx, W, H, view) {
    for (const it of this.pickups) {
      const s = view.scale(it.y);
      const x = view.px(it.x, it.y);
      const y = view.py(it.y) + Math.sin(it.t * 3 + it.bob) * 3 * s;
      if (x < -40 || x > W + 40 || y < view.groundTop - 40 || y > H + 40) continue;
      if (it.big) {
        ctx.fillStyle = it.kind === 'awakening' ? 'rgba(255,204,85,0.16)' : 'rgba(8,145,178,0.18)';
        ctx.beginPath(); ctx.arc(x, y, (26 + Math.sin(it.t * 3) * 3) * s, 0, TAU); ctx.fill();
      }
      const sprite = it.kind === 'hp' ? 'item_hp' : it.kind === 'mp' ? 'item_mp'
        : it.kind === 'skillbook' ? 'item_book' : it.kind === 'awakening' ? 'item_awaken' : 'item_relic';
      this.sprites.draw(ctx, sprite, x, y, (it.big ? 2 : 1.5) * s);
    }
  }

  _drawClouds(ctx, W, H, view) {
    for (const c of this.clouds) {
      const s = view.scale(c.y);
      const x = view.px(c.x, c.y);
      const y = view.py(c.y);
      const a = clamp(1 - c.t / c.dur, 0, 1) * 0.22;
      ctx.fillStyle = `rgba(62,242,160,${a})`;
      for (let i = 0; i < 5; i++) {
        const ang = c.t + (i / 5) * TAU;
        const px = x + Math.cos(ang) * c.r * 0.35 * s;
        const py = y + Math.sin(ang) * c.r * 0.25 * s;
        ctx.beginPath(); ctx.arc(px, py, c.r * 0.4 * s, 0, TAU); ctx.fill();
      }
    }
  }

  _drawStrikes(ctx, W, H, view) {
    for (const s of this.strikes) {
      const sc = view.scale(s.y);
      const x = view.px(s.x, s.y);
      const y = view.py(s.y);
      const p = clamp(s.t / s.delay, 0, 1);
      if (!s.fired) {
        ctx.strokeStyle = 'rgba(255,159,67,0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x, y, s.r * sc, s.r * sc * 0.55, 0, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(x, y, s.r * p * sc, s.r * p * sc * 0.55, 0, 0, TAU); ctx.stroke();
      }
    }
  }

  /* 스프라이트 그늘·외곽선을 한 번만 구워 캐시한다 (빛은 좌상단) */
  _shadeSprite(name) {
    if (!this._shadeCache) this._shadeCache = new Map();
    const hit = this._shadeCache.get(name);
    if (hit) return hit;
    const img = this.sprites.get(name);
    if (!img) return null;
    const mk = (flipShade) => {
      const cv = document.createElement('canvas');
      cv.width = img.width + 2;
      cv.height = img.height + 2;
      const c = cv.getContext('2d');
      c.imageSmoothingEnabled = false;
      /* 외곽선 — 검게 4방향으로 깔고 본체를 위에 */
      c.filter = 'brightness(0)';
      c.drawImage(img, 0, 1); c.drawImage(img, 2, 1);
      c.drawImage(img, 1, 0); c.drawImage(img, 1, 2);
      c.filter = 'none';
      c.drawImage(img, 1, 1);
      /* 몸의 오른쪽은 그늘, 왼쪽은 살짝 밝게 */
      c.globalCompositeOperation = 'source-atop';
      const g = c.createLinearGradient(1, 0, 1 + img.width, 0);
      if (flipShade) {
        g.addColorStop(0, `rgba(12,18,30,${PERSPECTIVE.shade})`);
        g.addColorStop(0.5, 'rgba(12,18,30,0)');
        g.addColorStop(1, `rgba(255,255,255,${PERSPECTIVE.rim})`);
      } else {
        g.addColorStop(0, `rgba(255,255,255,${PERSPECTIVE.rim})`);
        g.addColorStop(0.5, 'rgba(12,18,30,0)');
        g.addColorStop(1, `rgba(12,18,30,${PERSPECTIVE.shade})`);
      }
      c.fillStyle = g;
      c.fillRect(0, 0, cv.width, cv.height);
      c.globalCompositeOperation = 'source-over';
      return cv;
    };
    const out = { right: mk(false), left: mk(true) };
    this._shadeCache.set(name, out);
    return out;
  }

  /* 스프라이트를 발밑 기준으로 세로 늘려 그린다 */
  _drawSprite(ctx, name, x, y, scale, opts = {}, stretch, footDy) {
    const sh = opts.silhouette ? null : this._shadeSprite(name);
    const img = sh ? (opts.flip ? sh.left : sh.right) : null;
    const draw = (cx, cy) => {
      if (!img) { this.sprites.draw(ctx, name, cx, cy, scale, opts); return; }
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (opts.flip) {
        ctx.translate(Math.round(cx), Math.round(cy));
        ctx.scale(-1, 1);
        ctx.drawImage(img, Math.round(-w / 2), Math.round(-h / 2), w, h);
      } else {
        ctx.drawImage(img, Math.round(cx - w / 2), Math.round(cy - h / 2), w, h);
      }
      ctx.restore();
    };
    if (!stretch || stretch === 1) { draw(x, y); return; }
    ctx.save();
    ctx.translate(x, y + footDy);
    ctx.scale(1, stretch);
    draw(0, -footDy);
    ctx.restore();
  }

  _drawEnemies(ctx, W, H, view, layer = 'all') {
    const scaleMap = { mob_glitch: 2, mob_drone: 2, mob_shadow: 2, mob_ghoul: 2, mob_wraith: 3, mob_ogre: 3, boss_warden: 4 };
    const py0 = this.player.y;
    const ST = view.P.stretch;
    const SH = view.P.shadow;
    for (const e of this.enemies) {
      if (layer === 'behind' && e.y > py0) continue;
      if (layer === 'front' && e.y <= py0) continue;
      const s = view.scale(e.y);
      const x = view.px(e.x, e.y);
      const y = view.py(e.y) + Math.sin(e.bob) * 2 * s;
      if (x < -80 || x > W + 80 || y < view.groundTop - 120 || y > H + 80) continue;
      const scale = (scaleMap[e.sprite] || 2) * s;
      const foot = y + (e.sprite === 'boss_warden' ? 46 : 22) * s;
      /* 접지 그림자 — 빛 반대(우하단)로 길게, 발밑에 진하게 */
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath();
      ctx.ellipse(x + -view.P.light.x * SH.len * s, foot + -view.P.light.y * SH.len * s * 0.4, 20 * scale * 0.5, 6 * scale * 0.5, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(x + 2 * s, foot, 13 * scale * 0.5, 4 * scale * 0.5, 0, 0, TAU);
      ctx.fill();
      /* 접지 음영 — 발이 바닥에 닿는 얇은 선 */
      ctx.fillStyle = `rgba(0,0,0,${view.P.contact})`;
      ctx.fillRect(x - 7 * scale * 0.5, foot - 1, 14 * scale * 0.5, 2);
      const flip = this.player.x < e.x;
      const footDy = foot - y;
      if (e.hitFlash > 0) {
        this._drawSprite(ctx, e.sprite, x, y, scale, { flip }, ST, footDy);
        ctx.save();
        ctx.globalAlpha = 0.55;
        this._drawSprite(ctx, e.sprite, x, y, scale, { silhouette: true, flip }, ST, footDy);
        ctx.restore();
      } else {
        this._drawSprite(ctx, e.sprite, x, y, scale, { flip }, ST, footDy);
      }
      if (e.elite || e.boss) {
        const bw = e.r * 2 * s;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x - bw / 2, y - (e.r + 18) * s, bw, 4);
        ctx.fillStyle = e.boss ? '#be123c' : '#ffb35c';
        ctx.fillRect(x - bw / 2, y - (e.r + 18) * s, bw * clamp(e.hp / e.maxHp, 0, 1), 4);
      }
    }
  }

  _drawProjectiles(ctx, W, H, view) {
    for (const pr of this.projectiles) {
      const s = view.scale(pr.y);
      const x = view.px(pr.x, pr.y);
      const y = view.py(pr.y);
      if (x < -30 || x > W + 30 || y < view.groundTop - 30 || y > H + 30) continue;
      if (pr.kind === 'arrow') {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(pr.angle);
        ctx.fillStyle = pr.color;
        ctx.fillRect(-8 * s, -1 * s, 14 * s, Math.max(1, 2 * s));
        ctx.fillStyle = '#fff6d6';
        ctx.fillRect(4 * s, -2 * s, 4 * s, 4 * s);
        ctx.restore();
      } else {
        ctx.fillStyle = pr.color;
        ctx.beginPath(); ctx.arc(x, y, (pr.r + 2) * s, 0, TAU); ctx.fill();
        ctx.fillStyle = '#eafcff';
        ctx.fillRect(x - 2 * s, y - 2 * s, 4 * s, 4 * s);
      }
    }
  }

  _drawPlayer(ctx, W, H, view) {
    const p = this.player;
    const s = view.scale(p.y);
    const x = view.px(p.x, p.y);
    const y = view.py(p.y) + Math.sin(p.bob) * 1.5 * s;
    const w = WEAPONS[p.weaponId];
    const ST = view.P.stretch;
    const SH = view.P.shadow;
    const footY = y + 26 * s;

    /* 접지 그림자 — 빛은 좌상단, 그림자는 우하단 */
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.ellipse(x + -view.P.light.x * SH.len * s, footY + -view.P.light.y * SH.len * s * 0.4, 22 * s, 6 * s, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath(); ctx.ellipse(x + 2 * s, footY, 14 * s, 4 * s, 0, 0, TAU); ctx.fill();
    /* 접지 음영 — 발이 바닥에 닿는 얇은 선 */
    ctx.fillStyle = `rgba(0,0,0,${view.P.contact})`;
    ctx.fillRect(x - 8 * s, footY - 1, 16 * s, 2);

    /* 차원 오라 */
    const aura = p.awakened ? 'rgba(255,204,85,0.16)' : 'rgba(8,145,178,0.12)';
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(x, y, (34 + Math.sin(this.state.t * 3) * 2) * s, 0, TAU); ctx.fill();

    if (p.shield > 0) {
      ctx.strokeStyle = 'rgba(8,145,178,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 32 * s, 0, TAU); ctx.stroke();
    }

    const flip = Math.cos(p.facing) < -0.15;
    this._drawSprite(ctx, w.sprite, x, y, 3 * s, { flip }, ST, footY - y);

    if (p.overclock > 0) {
      ctx.fillStyle = 'rgba(255,204,85,0.8)';
      for (let i = 0; i < 3; i++) {
        const a = this.state.t * 6 + (i / 3) * TAU;
        ctx.fillRect(x + Math.cos(a) * 26 * s, y - 6 * s + Math.sin(a) * 12 * s, 3, 3);
      }
    }
    if (this.debugInvincible) {
      ctx.strokeStyle = 'rgba(255,77,109,0.6)';
      ctx.strokeRect(x - 18 * s, y - 26 * s, 36 * s, 52 * s);
    }
  }

  /* 원경 안개 — 지평선 근처를 흐리게 */
  _drawFog(ctx, W, H, view) {
    const top = view.groundTop;
    const h = H * 0.18;
    const g = ctx.createLinearGradient(0, top, 0, top + h);
    g.addColorStop(0, `rgba(226,232,240,${0.85 * view.P.fog})`);
    g.addColorStop(1, 'rgba(226,232,240,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, top, W, h);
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

/* fx.js·hud.js의 메서드를 Game.prototype에 붙인다 (A3 분리 — 본문 동일) */
Object.assign(Game.prototype, fxMethods, hudMethods);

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
