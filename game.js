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
import { Input, normalizeKey } from './src/core/input.js';
import { fxMethods } from './src/render/fx.js';
import { hudMethods } from './src/render/hud.js';
import { spawnMethods } from './src/sim/spawn.js';
import { combatMethods } from './src/sim/combat.js';
import { skillMethods } from './src/sim/skills.js';
import { enemyMethods } from './src/sim/enemies.js';
import { pickupMethods } from './src/sim/pickups.js';
import { createView, PERSPECTIVE } from './src/render/camera.js';
import { CAMERA, createCam, stepCam } from './src/render/cameraRig.js';
import { STREET } from './src/core/street.js';
import { createPost, POST } from './src/render/post.js';
import { playerMotion, enemyMotion, motionEnabled } from './src/render/motion.js';
import { SoundBank } from './src/audio/sound.js';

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

/* 시작 화면 저장 키 — 클래스(시작 무기)와 게임 안 표시 이름만 담는다 */
const START_KEY = 'fakeme.start.v1';

/* 클래스 카드의 한 줄 설명 — 무엇을 베는지 */
const CLASS_TARGET = {
  neon_cutter: '가로수를 벱니다',
  signal_bow: '신호등을 쏩니다',
  arc_bat: '건물을 후려칩니다',
  pulse_knuckle: '간판을 부숩니다',
};

/* 배경 가로수 수종 — 뮤즈 로스터의 나무 3종(tree-ginkgo / tree-maple / tree-plane).
   좌표 해시로 고르므로 같은 자리는 언제나 같은 종이다. */
const TREE_SPECIES = ['ginkgo', 'maple', 'plane'];
const coordHash = (x, y) => {
  let h = (Math.round(x) * 374761393 + Math.round(y) * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/* 마름모 잎 덩어리 — 단풍 수관용 */
const leafDiamond = (ctx, cx, cy, r) => {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fill();
};

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 플레이어 그림 — 무기마다 그림이 다르다 (뮤즈 masters-24, 24×24 정본).
   같은 사람이고 무기만 다르다. 크기는 지금 캐릭터와 비슷하게 유지한다:
   지금 캐릭터는 24px × 2배이며, 새 그림도 그렇게 그린다. */
const PLAYER_SHEETS = {
  neon_cutter: { name: 'player-neon-cutter', png: 'assets/sprites/characters/player-neon-cutter.png', json: 'assets/sprites/characters/player-neon-cutter.json' },
  signal_bow: { name: 'player-signal-bow', png: 'assets/sprites/characters/player-signal-bow.png', json: 'assets/sprites/characters/player-signal-bow.json' },
  arc_bat: { name: 'player-arc-bat', png: 'assets/sprites/characters/player-arc-bat.png', json: 'assets/sprites/characters/player-arc-bat.json' },
  pulse_knuckle: { name: 'player-pulse-knuckle', png: 'assets/sprites/characters/player-pulse-knuckle.png', json: 'assets/sprites/characters/player-pulse-knuckle.json' },
};
const PLAYER_SHEET = { ...PLAYER_SHEETS.neon_cutter, enabled: true };
/* 무기 레이어는 새 그림에 무기가 이미 들어가 있어 쓰지 않는다. */
const WEAPON_SHEET = { name: 'weapons', perRow: 16 };
const WEAPON_ROWS = { neon_cutter: 0, signal_bow: 1, arc_bat: 2, pulse_knuckle: 3 };

/* 외형(코스메틱) 레이어 — 1행 = 부위별 아이템 1종, 몸 시트와 같은 6프레임.
   능력치와 무관한 그림만 바뀌다. 없으면 그리지 않는다. */
const COSMETIC_SHEET = { name: 'cosmetic-head', perRow: 16 };
const COSMETIC_ROWS = { red_beanie: 0 };
/* 장착 외형 — 정본 픽셀 색 교체 (새 그림 없음, 팔레트 12색만).
   순서 고정: hp 픽업 1번째=head·빨간 비니, 2번째=body·초록 재킷, 3번째=feet·노랑 신발.
   4번째부터는 head로 돌아가 같은 아이템이라 중복 작업 없이 그대로 둔다. */
const COSMETIC_SEQUENCE = [
  { slot: 'head', id: 'red_beanie', label: '빨간 비니', color: '#f472b6' },
  { slot: 'body', id: 'green_jacket', label: '초록 재킷', color: '#2f9e44' },
  { slot: 'feet', id: 'yellow_shoes', label: '노랑 신발', color: '#fde047' },
];
const COSMETIC_BANDS = {
  head: { rows: 2, fromTop: true },   // 머리 위 2행
  body: { rows: 4, fromTop: false, anchorFromBottom: 6 }, // 몸통 — 발밑에서 6행 위 4행
  feet: { rows: 2, fromTop: false, anchorFromBottom: 0 }, // 아래 2행
};

/* 플레이어 동작 그림 — 파생 프레임(tools/make-derived-frames.py): 플레이어 8프레임
   0=idle 1·2·3=walk(A·B·중간, 재생 순서 [1,3,2,3]) 4·5·6=attack(준비·타격·복귀) 7=hurt.
   attack: 기본 공격 시작 뒤 3프레임을 0.12초에 재생한다(각 약 0.04초, 판정은 그대로).
            0.12초가 지나면 복귀 프레임으로 쉬지 않고 바로 기본 자세(idle·walk)로 돌아간다.
   hurt  : 맞은 순간 0.1초만 1프레임 — 무적 시간과는 무관한 그림일 뿐.
   death : 사망 시 0.6초 — 기존 정본 1프레임으로 폴백한다. */
const PLAYER_ACTION = { hurtSec: 0.13, deathSec: 0.6 };

/* 장착 색 교체 캔버스 1장을 앵커에 맞춰 그린다 (drawSheetFrame과 같은 배치). 기울임은 없다. */
function drawTintedFrame(ctx, img, anchor, cx, cy, scale, flip, stretch = 1) {
  if (!img) return false;
  const w = img.width * scale;
  const h = img.height * scale;
  const left = cx - anchor.x * scale;
  const top = cy - (anchor.y + 1) * scale;
  const cxR = Math.round(cx);
  const topR = Math.round(top);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (stretch !== 1) {
    ctx.translate(Math.round(cx), cy);
    ctx.scale(1, stretch);
    ctx.translate(-Math.round(cx), -cy);
  }
  if (flip) {
    ctx.translate(Math.round(cx), 0);
    ctx.scale(-1, 1);
    ctx.drawImage(img, -Math.round(cx - left), Math.round(top), w, h);
  } else {
    ctx.drawImage(img, Math.round(left), Math.round(top), w, h);
  }
  ctx.restore();
  return true;
}

/* 몹 시트 — 뮤즈 mob-* 4종. e.sprite(정적 매트릭스 이름)로 고른다.
   수치·판정·스폰은 그대로고 그림만 바뀌다. 배율은 정수(엘리트는 키운다). */
const MOB_SHEETS = {
  mob_glitch: { name: 'mob-street-tree', scale: 3 },    // 길(기본 잠몸) — 배경 나무와 크기로 갈린다
  mob_drone: { name: 'mob-traffic-light', scale: 2 },   // 공격(빠른 몹)
  mob_shadow: { name: 'mob-traffic-light', scale: 2 },  // 공격
  mob_ghoul: { name: 'mob-building', scale: 2 },        // 벽(단단한 몹)
  mob_wraith: { name: 'mob-signboard', scale: 2 },      // 유도(특수)
  mob_ogre: { name: 'mob-building', scale: 3 },         // 벽(엘리트 — 같은 시트를 키워서)
};

/* 보스 시트 — 지금 보스(심연의 파수꾼)만 새 그림으로 그린다.
   다른 보스 그림 5종도 폴더에 넣어 두었다. 나중에 보스가 늘면 여기서 고른다. */
const BOSS_SHEET = {
  name: 'boss-apartment',
  scale: 4,
};
const BOSS_SHEETS = ['boss-traffic-light', 'boss-building', 'boss-street-tree', 'boss-signboard', 'boss-apartment'];

/* =========================================================================
 * Game
 * ========================================================================= */
class Game {
  constructor() {
    this.sprites = new SpriteBank();
    /* 화면 후처리 (블룸·색보정·비네트·거리 흐림) — 게임 판정에는 관여하지 않는다 */
    this.post = createPost();
    this.postCfg = POST;
    /* 걷기 스프라이트 시트 — 실패하면 정적 매트릭스(hero_cutter)로 폴백한다 */
    this._animT = 0;
    /* 플레이어 시트 — 뮤즈의 사람형 클래스 그림이 오면 PLAYER_SHEET.enabled를 켠다.
       꺼져 있으면 예전 정적 매트릭스(hero_cutter)로 그린다. 켜져 있을 때만 읽는다
       (꺼진 파일을 읽으면 404가 콘솔에 남는다). */
    if (PLAYER_SHEET.enabled) {
      for (const cfg of Object.values(PLAYER_SHEETS)) {
        this.sprites.loadSheet(cfg.name, cfg.png, cfg.json);
      }
    }
    /* 몹 레이어 — 실패하면 정적 매트릭스(지금 도형)로 폴백 */
    for (const cfg of new Set(Object.values(MOB_SHEETS).map((m) => m.name))) {
      this.sprites.loadSheet(
        cfg,
        `assets/sprites/mobs/${cfg}.png`,
        `assets/sprites/mobs/${cfg}.json`,
      );
    }
    /* 외형 레이어 — 없거나 실패하면 그리지 않는다 */
    this.sprites.loadSheet(
      COSMETIC_SHEET.name,
      'assets/sprites/characters/cosmetic-head.png',
      'assets/sprites/characters/cosmetic-head.json',
    );
    /* 무기 레이어 — 무기가 없거나 실패하면 몸만 그린다 */
    this.sprites.loadSheet(
      WEAPON_SHEET.name,
      'assets/sprites/characters/weapons.png',
      'assets/sprites/characters/weapons.json',
    );
    /* 보스 시트 — boss_warden을 그릴 때 쓴다. 수치·판정은 건드리지 않는다 */
    for (const bossName of BOSS_SHEETS) {
      this.sprites.loadSheet(
        bossName,
        `assets/sprites/bosses/${bossName}.png`,
        `assets/sprites/bosses/${bossName}.json`,
      );
    }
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
    this.sound = new SoundBank();
    this.paused = false;
    this.shake = 0;
    this.flash = 0;
    /* 화면 카메라 연출 상태(추적·앞당김·줌). 수치는 src/render/cameraRig.js */
    this.camRig = null;
    /* 시작 화면 선택값 — 클래스(시작 무기)와 게임 안 표시 이름만 담는다.
       실명·연락처·기기 정보는 받지도 저장하지도 않는다. */
    this.startChoice = { weaponId: null };
    this.playerName = '';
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
      'skillSlots', 'btnScouter', 'btnPause', 'radarCanvas', 'hudRadar', 'toastLayer', 'inputHint',
      'btnStealth', 'stealthLabel', 'btnLensShare', 'lensShareLabel', 'btnSound',
      'bannerLayer', 'modeBadge', 'transportBadge', 'nearbyCount', 'riftHint',
      'scouterRoot', 'scouterVideo', 'scouterSim', 'scouterOverlay', 'scouterRadar',
      'lensMode', 'lensTransport', 'lensHeading', 'lensCount', 'lensMasked',
      'lensStatus', 'lensPlayers', 'lensSpots', 'lensEmpty', 'lensSpotsEmpty',
      'btnLensScan', 'btnLensClose', 'lensTransportLine',
      'modalLayer', 'pauseModal', 'btnResume', 'btnPauseScouter', 'btnHelp', 'btnQuit',
      'replaceModal', 'replaceList', 'replaceNew', 'btnReplaceDiscard',
      'resultModal', 'resultTitle', 'resultStats', 'btnRestart', 'btnToStart',
      'helpModal', 'btnHelpClose', 'loadingScreen',
      'playerName', 'btnStartRun', 'startHint', 'hudName',
    ];
    for (const id of ids) this.dom[id] = document.getElementById(id);
  }

  _bindUi() {
    const d = this.dom;
    d.btnCameraStart.addEventListener('click', () => this._requestCamera());
    d.btnRetryCamera.addEventListener('click', () => this._requestCamera());
    d.btnPreviewStart.addEventListener('click', () => this._enterPreview());
    d.btnWeaponBack.addEventListener('click', () => this._showScreen('boot'));
    /* 시작 화면 — 이름 입력과 시작 버튼 (터치·키보드 둘 다) */
    d.btnStartRun.addEventListener('click', () => this._startFromStartScreen());
    d.playerName.addEventListener('input', () => this._refreshStartState());
    d.playerName.addEventListener('keydown', (e) => {
      if (normalizeKey(e) === 'enter') { e.preventDefault(); this._startFromStartScreen(); }
    });
    d.playerName.addEventListener('blur', () => {
      /* 비워 두고 나가면 무작위 이름을 채워 준다 */
      if (!d.playerName.value.trim()) d.playerName.value = this._randomName();
      this._saveStartChoice();
      this._refreshStartState();
    });
    d.btnScouter.addEventListener('click', () => this.openScouter());
    if (d.btnSound) d.btnSound.addEventListener('click', () => this._toggleSound());
    this._syncSoundBtn();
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
    /* 판을 끝내고 시작 화면으로 — 클래스를 바꾸는 유일한 길 */
    d.btnToStart.addEventListener('click', () => {
      this._hideModals();
      this._stopRun();
      this._showScreen('weapon');
      this._initStartScreen();
    });

    d.screenGame.addEventListener('pointerdown', (e) => {
      this._grabFocus();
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
    const seen = new WeakSet();
    const onKey = (e) => {
      if (seen.has(e)) return; seen.add(e);
      this._hideInputHint();
      if (this.state.screen !== 'game') return;
      const k = normalizeKey(e);
      if (k >= '1' && k <= '5') this._toggleSkill(Number(k) - 1);
      if (k === 'q') { if (this.scouter.open) this.closeScouter(); else this.openScouter(); }
      if (k === 'escape') {
        if (this.scouter.open) this.closeScouter();
        else if (this.dom.replaceModal.classList.contains('open')) { /* 교체는 강제 선택 */ }
        else this._togglePause();
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('keydown', onKey);
  }

  /* 화면(특히 iframe)을 누르면 게임에 키 포커스를 준다 */
  _grabFocus() {
    try { if (this.dom.gameCanvas) this.dom.gameCanvas.focus(); } catch { /* 무시 */ }
    try { window.focus(); } catch { /* 무시 */ }
  }

  /* 시작 후 3초 안에 키 입력이 없으면 안내 문구를 띄운다. 첫 입력이 오면 사라진다. */
  _armInputHint() {
    const el = this.dom.inputHint;
    if (!el) return;
    el.hidden = true;
    if (this._hintTimer) clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => {
      if (this.input && this.input.keySeen) return;
      if (this.state.screen !== 'game') return;
      el.hidden = false;
    }, 3000);
  }
  _hideInputHint() {
    if (this.dom.inputHint) this.dom.inputHint.hidden = true;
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
      this._initStartScreen();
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
    this._initStartScreen();
  }

  /* ------------------------------------------------------- start screen */
  /* 시작 화면을 열 때마다 마지막 선택을 되살린다 — 바로 시작할 수 있게. */
  _initStartScreen() {
    this._renderWeaponCards();
    /* 새 플레이어 그림은 비동기로 도착한다. 도착하면 카드 그림도 그때 다시 그린다.
       로드가 안 끝난 동안에는 옛 정적 그림을 보여 주고, 실패하면 그대로 둔다. */
    for (const cfg of Object.values(PLAYER_SHEETS)) {
      const entry = this.sprites.sheet(cfg.name);
      if (entry && !entry.ready && !entry.failed) {
        const poll = setInterval(() => {
          if (entry.ready || entry.failed) {
            clearInterval(poll);
            if (entry.ready) this._renderWeaponCards();
          }
        }, 100);
      }
    }
    const saved = this._loadStartChoice();
    if (saved) {
      if (saved.weaponId) this.startChoice.weaponId = saved.weaponId;
      if (saved.name) this.dom.playerName.value = saved.name;
    }
    this._paintClassSelection();
    this._refreshStartState();
  }

  _loadStartChoice() {
    try {
      const raw = localStorage.getItem(START_KEY);
      if (!raw) return null;
      const v = JSON.parse(raw);
      if (!v || typeof v !== 'object') return null;
      return {
        weaponId: WEAPONS[v.weaponId] ? v.weaponId : null,
        name: typeof v.name === 'string' ? v.name.slice(0, 12) : '',
      };
    } catch (err) {
      return null;
    }
  }

  _saveStartChoice() {
    try {
      localStorage.setItem(START_KEY, JSON.stringify({
        weaponId: this.startChoice.weaponId || null,
        name: this.dom.playerName ? this.dom.playerName.value.trim() : '',
      }));
    } catch (err) {
      /* 저장이 막힌 브라우저(사생활 모드 등)에서도 게임은 그대로 진행한다 */
    }
  }

  _randomName() {
    const n = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
    return `플레이어-${n}`;
  }

  _selectClass(id) {
    if (!WEAPONS[id]) return;
    this.startChoice.weaponId = id;
    this._saveStartChoice();
    this._paintClassSelection();
    this._refreshStartState();
  }

  _paintClassSelection() {
    const cards = this.dom.weaponGrid.querySelectorAll('.weapon-card');
    for (const card of cards) {
      const on = card.dataset.weaponId === this.startChoice.weaponId;
      card.classList.toggle('is-selected', on);
      card.setAttribute('aria-checked', on ? 'true' : 'false');
      const cta = card.querySelector('.weapon-card__cta');
      if (cta) cta.textContent = on ? '선택됨' : '이 클래스 선택';
    }
  }

  _refreshStartState() {
    const input = this.dom.playerName;
    const btn = this.dom.btnStartRun;
    const hint = this.dom.startHint;
    if (!input || !btn) return;
    const name = input.value.trim();
    const len = [...name].length;
    const classOk = !!this.startChoice.weaponId;
    const nameOk = len >= 2 && len <= 12;
    btn.disabled = !(classOk && nameOk);
    if (!classOk) {
      hint.textContent = '클래스를 하나 고르세요.';
      hint.dataset.ok = '0';
    } else if (len === 0) {
      hint.textContent = '이름을 입력하세요. 비우면 무작위 이름이 들어갑니다.';
      hint.dataset.ok = '0';
    } else if (len < 2) {
      hint.textContent = '이름은 2자 이상이어야 합니다.';
      hint.dataset.ok = '0';
    } else {
      hint.textContent = `${name} · ${WEAPONS[this.startChoice.weaponId].name.ko}`;
      hint.dataset.ok = '1';
    }
  }

  _startFromStartScreen() {
    const input = this.dom.playerName;
    if (!input.value.trim()) input.value = this._randomName();
    this._refreshStartState();
    if (this.dom.btnStartRun.disabled) return;
    this.playerName = input.value.trim();
    this._saveStartChoice();
    this._grabFocus();
    this.startRun(this.startChoice.weaponId);
  }

  /* 게임 화면 좌상단에 이름만 작게 — 그 밖의 신원 정보는 띄우지 않는다 */
  _applyPlayerName() {
    const el = this.dom.hudName;
    if (!el) return;
    el.textContent = this.playerName || '';
    el.hidden = !this.playerName;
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
      card.dataset.weaponId = id;
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', 'false');
      card.style.setProperty('--accent', w.accent);
      card.innerHTML = `
        <div class="weapon-card__art"><canvas class="pixel-canvas"></canvas></div>
        <div class="weapon-card__name">${w.name.ko}<span>${w.name.en}</span></div>
        <div class="weapon-card__tag">${CLASS_TARGET[id] || ''} · ${w.tagline.ko}</div>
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
        <div class="weapon-card__cta">이 클래스 선택</div>`;
      const canvas = card.querySelector('canvas');
      const playerCfg = PLAYER_SHEETS[id];
      const sheetEntry = playerCfg ? this.sprites.sheet(playerCfg.name) : null;
      if (sheetEntry && sheetEntry.ready && sheetEntry.frames[0]) {
        const src = sheetEntry.frames[0];
        canvas.width = src.width * 4;
        canvas.height = src.height * 4;
        const cctx = canvas.getContext('2d');
        cctx.imageSmoothingEnabled = false;
        cctx.drawImage(src, 0, 0, canvas.width, canvas.height);
      } else {
        this._paintSpriteTo(canvas, w.sprite, 4);
      }
      card.addEventListener('click', () => this._selectClass(id));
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
    this._applyPlayerName();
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
    this._armInputHint();
    this.shake = 0;
    this.camRig = null;   // 새 판은 플레이어에 딱 붙여 시작한다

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
      /* 외형 슬롯 — 머리/몸/발 (신발). legs은 task 표기 feet로 읽는 별칭 */
      cosmetics: { head: null, body: null, feet: null, legs: null },
      cosmeticCount: 0,
      _cosmeticCache: { key: '', frames: null },
      stats: { damageMul: 1, speedMul: 1, maxHpMul: 1, hpRegen: 0, mpRegen: 0, pickupMul: 0, attackSpeedMul: 1 },
      shield: 0, shieldTimer: 0,
      overclock: 0,
      facing: -Math.PI / 2,
      attackCd: 0.2,
      /* 그림 타이머 — 판정과 무관 */
      atkT: 0, atkDur: 0, hurtT: 0, deathT: -1,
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
    const kinds = ['puddle', 'manhole', 'lamp', 'crate', 'roadline', 'roadline', 'tree', 'tree'];
    this.props = [];
    /* 흩뿌리기 대신 격자 — 무작위로 놓으면 칸이 비어 깊이 창 안에
       휑한 지면이 생긴다. 96유닛 칸을 거의 다 채우고 칸 안에서만 흔든다. */
    const STEP = 96;
    const SPAN = 1344;
    for (let gx = -SPAN; gx < SPAN; gx += STEP) {
      for (let gy = -SPAN; gy < SPAN; gy += STEP) {
        const kind = kinds[(rng() * kinds.length) | 0];
        const r = 8 + rng() * 40;
        if (rng() < 0.08) continue;
        const x = gx + STEP * (0.18 + rng() * 0.64);
        const y = gy + STEP * (0.18 + rng() * 0.64);
        /* 화면 밖으로 나가는 반폭 — 가장자리에 반잘린 소품을 남기지 않는다 */
        const pad = kind === 'puddle' ? r : kind === 'roadline' ? 34
          : kind === 'tree' ? 22 : kind === 'crate' ? 18
            : kind === 'manhole' ? 12 : 10;
        this.props.push({
          kind, x, y, r, pad,
          hue: rng(),
          /* 수종은 좌표에서 바로 뽑는다 — 같은 자리는 언제나 같은 나무다.
             화면이 지나가도 종이 바뀌지 않고, 매 프레임 다시 계산하지도 않는다. */
          species: TREE_SPECIES[Math.floor(coordHash(x, y) * TREE_SPECIES.length)],
        });
      }
    }
    /* 벽 밖(건물 안)은 그리지 않는다 — 벽을 뚫고 보이던 나무·기둥 제거 */
    this.props = this.props.filter((pr) => Math.abs(pr.x) < STREET.wallX - pr.pad - 6);
    /* 깊이 정렬용 — 먼 것(y 작은 것)부터 */
    this.props.sort((a, b) => a.y - b.y);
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
        /* 사망 그림 4프레임은 phase가 'dead'가 된 뒤에 재생한다 */
        if (this.state.phase === 'dead') this._updateDeathAnim(dt);
        /* 보스 처치 뒤에도 몹 사망 그림은 끝까지 재생한다 */
        else if (this.state.phase === 'victory') this._advanceDying(dt);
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
    const lim = STREET.wallX - r;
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
    const lim = STREET.wallX - r;
    const side = e.x > lim ? 1 : e.x < -lim ? -1 : 0;
    if (!side) return;
    e.x = side * lim;
    if ((e.wallCd || 0) > 0) return;
    e.wallCd = STREET.wallBounceCd;
    e.kvx = -side * STREET.wallBounce;
  }

  /* 몹끼리 겹침 풀기 — 격자로 이웃만 보고 아주 약하게 민다 */
  _separateEnemies() {
    /* 두 번 돌려 깊게 겹친 덩어리도 풀리게 한다 (비용은 격자라 작다) */
    for (let pass = 0; pass < 2; pass++) this._separatePass();
  }

  _separatePass() {
    const cell = STREET.sepCell;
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
            const push = (min - d) * STREET.sepStrength * 0.5;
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
    p.moving = v.len > 0.01;
    if (v.len > 0.01) {
      p.x += v.x * speed * dt;
      p.y += v.y * speed * dt;
      p.bob += dt * 10;
      /* 시선 = 이동 방향. 마우스 위치와 무관하게 항상 이동 방향을 바라본다.
         이동하지 않으면 아래 else에서 p.facing을 그대로 둬 마지막 시선을 유지한다. */
      p.facing = Math.atan2(v.y, v.x);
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

    /* 그림 타이머 — 판정과는 무관하다 */
    if (p.atkT < p.atkDur) p.atkT = Math.min(p.atkDur, p.atkT + dt);
    p.hurtT = Math.max(0, p.hurtT - dt);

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

    this.shake = Math.max(0, this.shake - dt * CAMERA.shakeDecay);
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












  /* -------------------------------------------------------------- 몹 */








  /* ---------------------------------------------------------- 투사체 */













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
    if (this.sound) this.sound.gameOver();
    this.state.phase = 'dead';
    this.state.pausedByScouter = false;
    if (this.scouterApi) this.scouterApi.stop();
    /* 사망 그림을 먼저 보여 주고, 다 재생되면 결과 화면을 띄운다 */
    this.player.deathT = 0;
    this._resultShown = false;
  }

  /* 쓰러지는 중인 몹 — 그림 시간만 흘려보낸다. 공격·이동·피해는 없다.
     시간이 다 되면 목록에서 뺀다(드롭은 이미 죽는 순간 나왔다). */
  _advanceDying(dt) {
    for (const e of this.enemies) {
      if (!e.dead) continue;
      e.dyingT = (e.dyingT || 0) + dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
    }
    this.enemies = this.enemies.filter((e) => !e.dead || (e.dyingT || 0) < (e.deathDur || 0.35));
  }

  _updateDeathAnim(dt) {
    const p = this.player;
    if (!p || this._resultShown) return;
    p.deathT = Math.min(PLAYER_ACTION.deathSec, p.deathT + dt);
    if (p.deathT >= PLAYER_ACTION.deathSec) {
      this._resultShown = true;
      this._showResult(false);
    }
  }

  _onVictory() {
    if (this.sound) this.sound.victory();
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
    if (this.sound) this.sound.lensOn();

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
    if (this.sound) this.sound.lensOff();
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

  /* ------------------------------------------------------------ 소리 */
  _toggleSound() {
    if (!this.sound) return;
    this.sound.toggleMuted();
    this._syncSoundBtn();
  }
  _syncSoundBtn() {
    const btn = this.dom.btnSound;
    if (!btn || !this.sound) return;
    btn.dataset.on = this.sound.isMuted ? 'false' : 'true';
    btn.textContent = this.sound.isMuted ? '♪̸' : '♪';
    btn.setAttribute('aria-label', this.sound.isMuted ? '소리 켜기' : '소리 끄기');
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
  _render(dt) {
    const c = this.dom.gameCanvas;
    if (!c || !this.player) return;
    this._animT += dt || 0;
    const ctx = c.getContext('2d');
    const W = this.viewW;
    const H = this.viewH;
    const dpr = this.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    /* 카메라 연출 — 플레이어를 조금 늦게 따라가고 진행 방향으로 살짝 앞당긴다.
       보스가 살아 있으면 5% 멀어진다. 판정은 월드 좌표 그대로다. */
    const bossOn = this.enemies.some((e) => e.boss && !e.dead);
    if (!this.camRig) this.camRig = createCam(this.player, bossOn);
    stepCam(this.camRig, this.player, dt || 0, W, bossOn);
    /* 흔들림 — 큰 피해에만. 그리기 변환만 흔들고 월드 좌표는 건드리지 않는다 */
    const sh = Math.min(CAMERA.shakeMax, this.shake);
    const shakeX = (Math.random() - 0.5) * sh * 2;
    const shakeY = (Math.random() - 0.5) * sh * 2;
    /* 가짜 3D: 월드 좌표를 눕힌 지면에 투영한다 (src/render/camera.js) */
    const view = createView(this.camRig.x + shakeX, this.camRig.y + shakeY, W, H, this.camRig.zoom);

    this._drawSky(ctx, W, H, view);
    this._drawGround(ctx, W, H, view);
    /* 벽과 소품은 깊이(y) 순서를 섞어 그린다 — 벽 뒤의 나무가 벽 위로
       올라오지 않게. 방법은 _drawSceneDepth 참고. */
    this._drawSceneDepth(ctx, W, H, view);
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
    /* 후처리는 마지막에 한 번 — 이미 그려진 화면 위에만 얹는다 */
    this.post.frame(ctx, c, W, H, { dead: this.state.phase === 'dead' });
  }

  /* 하늘 + 원경 스카이라인 (층마다 다른 시차, 옆면에 조명) */
  _drawSky(ctx, W, H, view) {
    const top = view.groundTop;
    const g = ctx.createLinearGradient(0, 0, 0, top + 2);
    g.addColorStop(0, '#aacee8'); /* 팔레트 #7db4dc 명도 변형 */
    g.addColorStop(0.6, '#d2e5f3'); /* 팔레트 #7db4dc 명도 변형 */
    g.addColorStop(1, '#d6cfbd');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, top + 2);

    /* 스카이라인은 정적이라 한 번만 그려 두고 시차만큼 밀어서 붙인다 */
    if (!this._skyCache || this._skyCache.W !== W || this._skyCache.top !== top || this._skyCache.dpr !== this.dpr) {
      this._buildSkyCache(W, top);
    }
    const vpx = view.vpx;
    /* 스카이라인 옆면은 거리 끝선(groundTop)으로 모은다 — 소실점은 화면 밖이다 */
    const vpy = view.groundTop;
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
      { par: 0.12, alpha: 0.5, color: '#d6d8dc', lit: '#ffffff', dark: '#949aa4', minH: 40, maxH: 110, win: 0.55 },
      { par: 0.3, alpha: 0.78, color: '#838b96', lit: '#a4aab2', dark: '#5a6473', minH: 66, maxH: 190, win: 0.85 },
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
        cx.fillStyle = '#ffffff';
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

  /* 지면 — 단색 + 눕힌 도시 블록 (격자·코너 표식은 낙서로 보여 그리지 않는다) */
  _drawGround(ctx, W, H, view) {
    const top = view.groundTop;
    ctx.fillStyle = '#c2bba9';
    ctx.fillRect(0, top, W, H - top);

    /* 먼 건물 띠 — 지평선 바로 아래 민무늬 띠를 채운다 (캐시) */
    if (!this._farBand || this._farBand.W !== W || this._farBand.dpr !== this.dpr) this._buildFarBand(W);
    const fb = this._farBand;
    const foff = (((view.camX * 0.5) % 46) + 46) % 46;
    ctx.drawImage(fb.cv, -foff, top - fb.hgt + 2, fb.w, fb.hgt);

    /* 도시 블록 — 원근이 걸린 사각형(사다리꼴) */
    const nearY = view.worldBottom;
    const farY = view.worldTop;
    const span = W * 1.3;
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
        /* 보도 턱 — 앞면에 높이를 준다 (빛은 좌상단, 앞면은 그늘) */
        const curbH = Math.max(2, 12 * view.scale(wy + BLOCK));
        ctx.fillStyle = '#aba595'; /* 팔레트 #c2bba9 명도 변형 */
        ctx.beginPath();
        ctx.moveTo(x4, y2); ctx.lineTo(x3, y2);
        ctx.lineTo(x3, y2 + curbH); ctx.lineTo(x4, y2 + curbH);
        ctx.closePath();
        ctx.fill();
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
      c.fillStyle = 'rgba(90,100,115,0.85)';
      c.fillRect(Math.round(x), Math.round(hgt - bh), Math.round(bw), Math.round(bh));
      c.fillStyle = 'rgba(255,255,255,0.3)';
      c.fillRect(Math.round(x), Math.round(hgt - bh), Math.round(bw), 2);
    }
    this._farBand = { cv, w, hgt, W, dpr: this.dpr };
  }

  /* 거리 양옆 건물 — 광장이 아니라 거리처럼 보이게.
     앞면은 카메라를, 옆면은 소실점 쪽을 향한다. x는 카메라 기준 고정 거리,
     y는 월드 고정이라 지나간다. 창문 배치는 한 번만 계산한다. */
  /* 벽 구간 목록 — 화면에 보이는 것만, 먼 것(y 작은 것)부터.
     소품과 섞어 그릴 때(_drawSceneDepth) 쓴다. */
  _collectWallSegs(view, W, H) {
    const P = view.P;
    const top = view.groundTop;
    const seg = P.wallSeg;
    const gap = P.wallGap;
    const h = P.wallHeight;
    const halfW = P.wallWidth / 2;
    /* 깊이 창 안의 구간만 — 앞뒤 2블록 */
    const yStart = Math.floor((view.worldTop - seg) / (seg + gap)) * (seg + gap);
    const yEnd = view.worldBottom;
    const out = [];
    for (const side of [-1, 1]) {
      const wx = side * (STREET.wallX + halfW);
      for (let wy = yStart; wy < yEnd; wy += seg + gap) {
        const yb = wy + seg;
        const sF = view.scale(yb);
        const yF = view.py(yb);
        const hF = h * sF;
        if (yF - hF > H + 40 || yF < top - 40) continue;
        const xL = view.px(wx - halfW, yb);
        const xR = view.px(wx + halfW, yb);
        if (xR < -80 || xL > W + 80) continue;
        out.push({ side, wx, yb });
      }
    }
    out.sort((a, b) => a.yb - b.yb);
    return out;
  }

  /* 벽 한 구간 — 옆면(소실점 쪽)을 먼저, 앞면을 나중에 그린다 */
  _drawWallSeg(ctx, W, H, view, side, wx, yb) {
    const P = view.P;
    const top = view.groundTop;
    const gap = P.wallGap;
    /* 구간마다 높이·색을 조금씩 달리한다. 좌표 해시라 같은 구간은 언제나
       같은 모습이고, 매 프레임 새로 계산하지 않는다. */
    const hv = coordHash(wx * 0.013, Math.round(yb * 0.031));
    const h2 = coordHash(Math.round(yb * 0.031), wx * 0.013);
    const h = P.wallHeight * (0.74 + hv * 0.64);
    const halfW = P.wallWidth / 2;
    const depth = P.wallDepth;
    if (!this._wallWin) {
      const r = mulberry32(4242);
      this._wallWin = [];
      for (let i = 0; i < 6; i++) this._wallWin.push([0.18 + (i % 3) * 0.28, 0.2 + Math.floor(i / 3) * 0.32, r()]);
    }
    {
      const innerX = side > 0 ? wx - halfW : wx + halfW;
      {
        const sF = view.scale(yb);
        const yF = view.py(yb);
        const hF = h * sF;
        const xL = view.px(wx - halfW, yb);
        const xR = view.px(wx + halfW, yb);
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
        ctx.fillStyle = side > 0 ? '#8c929d' : '#717a87'; /* 팔레트 #5a6473 명도 변형 */
        ctx.fill();
        /* 앞면 — 세로 띠 3개로 나눠 색을 달리한다(회색 판처럼 보이지 않게) */
        const bw = Math.max(1, xR - xL);
        const tones = side > 0 ? ['#7e8692', '#78808c', '#858c97'] : ['#717a87', '#6e7784', '#7e8692']; /* 팔레트 #5a6473 명도 변형 */
        const off = (h2 * 3) | 0;
        for (let b = 0; b < 3; b++) {
          ctx.fillStyle = tones[(b + off) % 3];
          ctx.fillRect(Math.round(xL + (bw * b) / 3), Math.round(yF - hF), Math.ceil(bw / 3) + 1, Math.max(1, Math.round(hF)));
        }
        /* 2단 — 옥상 위 좀 더 좁은 덩어리. 건물이 두 층으로 보인다 */
        const uw = bw * (0.40 + h2 * 0.28);
        const uh = hF * (0.18 + hv * 0.26);
        const ux = Math.round(xL + (bw - uw) / 2);
        const uy = Math.round(yF - hF - uh);
        ctx.fillStyle = side > 0 ? '#858c97' : '#717a87'; /* 팔레트 #5a6473 명도 변형 */
        ctx.fillRect(ux, uy, Math.max(1, Math.round(uw)), Math.max(1, Math.round(uh)));
        ctx.fillStyle = 'rgba(255,255,255,0.40)';
        ctx.fillRect(ux, uy, Math.max(1, Math.round(uw)), 2);
        /* 옥상 띠 */
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(Math.round(xL), Math.round(yF - hF), Math.max(1, Math.round(bw)), 3);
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
          ctx.fillStyle = side > 0 ? '#858c97' : '#717a87'; /* 팔레트 #5a6473 명도 변형 */
          ctx.fillRect(Math.round(xLg), Math.round(yG - lowH), Math.max(1, Math.round(xRg - xLg)), Math.max(1, Math.round(lowH)));
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fillRect(Math.round(xLg), Math.round(yG - lowH), Math.max(1, Math.round(xRg - xLg)), 2);
        }
      }
    }
  }

  /* 소품 — 빛은 좌상단, 그림자는 우하단. 세로로 살짝 늘린다 */
  /* 벽과 소품을 y 하나로 섞어 먼 것부터 그린다.
     이렇게 해야 벽 뒤(먼 쪽)의 나무는 벽보다 먼저 그려져 가리고,
     벽 앞의 소품은 벽 위에 올라간다. */
  _drawSceneDepth(ctx, W, H, view) {
    const segs = this._collectWallSegs(view, W, H);
    const props = this.props;
    let pi = 0;
    for (const sg of segs) {
      while (pi < props.length && props[pi].y <= sg.yb) this._drawProp(ctx, W, H, view, props[pi++]);
      this._drawWallSeg(ctx, W, H, view, sg.side, sg.wx, sg.yb);
    }
    while (pi < props.length) this._drawProp(ctx, W, H, view, props[pi++]);
  }

  _drawProp(ctx, W, H, view, pr) {
    const top = view.groundTop;
    const ST = view.P.stretch;
    const SH = view.P.shadow;
    {
      /* 깊이 창 밖은 그리지 않는다 */
      if (pr.y < view.worldTop || pr.y > view.worldBottom) return;
      const s = view.scale(pr.y) * view.P.propScale;
      const x = view.px(pr.x, pr.y);
      const y = view.py(pr.y);
      if (y < top - 80 || y > H) return;
      /* 화면 가장자리에 걸치는 소품은 그리지 않는다 — 반쯤 잘린 물건을 남기지 않는다 */
      const hw = pr.pad * s;
      if (x - hw < 1 || x + hw > W - 1) return;
      const shx = x + view.P.light.x * -SH.len * s;
      const shy = y + view.P.light.y * -SH.len * s * 0.45;
      if (pr.kind === 'puddle') {
        ctx.fillStyle = pr.hue > 0.5 ? 'rgba(125,180,220,0.45)' : 'rgba(125,180,220,0.35)';
        ctx.beginPath();
        ctx.ellipse(x, y, pr.r * s, pr.r * 0.45 * s, 0, 0, TAU);
        ctx.fill();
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
      } else if (pr.kind === 'roadline') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(Math.round(x - 34 * s), Math.round(y), Math.round(68 * s), Math.max(1, Math.round(2 * s)));
      } else if (pr.kind === 'tree') {
        /* 배경 가로수 3종 — 은행나무 / 단풍나무 / 플라타너스.
           크기·충돌·그리기 순서는 예전 그대로고 모양·색만 다르다.
           색은 어둡고 채도를 낮춰 뒤로 물러나 보이게 했다(몹 가로수와 구분). */
        ctx.fillStyle = 'rgba(27,35,48,0.22)';
        ctx.beginPath(); ctx.ellipse(shx + 4 * s, shy + 1 * s, 15 * s, 5 * s, 0, 0, TAU); ctx.fill();
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, ST);
        if (pr.species === 'maple') {
          /* 단풍 — 뾰족한 잎이 모인 별 모양 수관, 붉은 갈색 */
          ctx.fillStyle = '#6b4a2a';
          ctx.fillRect(Math.round(-3 * s), Math.round(-26 * s), Math.max(2, Math.round(6 * s)), Math.round(26 * s));
          ctx.fillStyle = '#865246'; /* 팔레트 #6b4a2a→#f472b6 변형 */
          leafDiamond(ctx, 0, -40 * s, 9 * s);
          leafDiamond(ctx, -9 * s, -35 * s, 6 * s);
          leafDiamond(ctx, 9 * s, -35 * s, 6 * s);
          leafDiamond(ctx, 0, -48 * s, 5 * s);
          ctx.fillStyle = '#9b585b'; /* 팔레트 #6b4a2a→#f472b6 변형 */
          leafDiamond(ctx, -2 * s, -42 * s, 4 * s);
          ctx.fillStyle = 'rgba(27,35,48,0.16)';
          leafDiamond(ctx, 7 * s, -36 * s, 5 * s);
        } else if (pr.species === 'plane') {
          /* 플라타너스 — 넓고 평평한 수관, 차분한 초록, 늘어진 씨앗 공 */
          ctx.fillStyle = '#6b4a2a';
          ctx.fillRect(Math.round(-3 * s), Math.round(-26 * s), Math.max(2, Math.round(6 * s)), Math.round(26 * s));
          ctx.fillStyle = '#237633'; /* 팔레트 #2f9e44 명도 변형 */
          ctx.fillRect(Math.round(-14 * s), Math.round(-46 * s), Math.round(28 * s), Math.round(11 * s));
          ctx.fillStyle = '#28863a'; /* 팔레트 #2f9e44 명도 변형 */
          ctx.fillRect(Math.round(-10 * s), Math.round(-50 * s), Math.round(20 * s), Math.round(5 * s));
          ctx.fillStyle = '#6b4a2a';
          ctx.beginPath(); ctx.arc(Math.round(-11 * s), Math.round(-33 * s), Math.max(1, 2.2 * s), 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.arc(Math.round(10 * s), Math.round(-34 * s), Math.max(1, 2.2 * s), 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(27,35,48,0.18)';
          ctx.fillRect(Math.round(2 * s), Math.round(-46 * s), Math.round(10 * s), Math.round(11 * s));
        } else {
          /* 은행나무 — 둥근 수관, 노란 금빛 */
          ctx.fillStyle = '#6b4a2a';
          ctx.fillRect(Math.round(-3 * s), Math.round(-26 * s), Math.max(2, Math.round(6 * s)), Math.round(26 * s));
          ctx.fillStyle = '#907031'; /* 팔레트 #6b4a2a→#fde047 변형 */
          ctx.beginPath(); ctx.ellipse(0, -40 * s, 13 * s, 11 * s, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#ad8e37'; /* 팔레트 #6b4a2a→#fde047 변형 */
          ctx.beginPath(); ctx.ellipse(-2 * s, -43 * s, 8 * s, 6 * s, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(27,35,48,0.16)';
          ctx.beginPath(); ctx.ellipse(6 * s, -39 * s, 6 * s, 8 * s, 0, 0, TAU); ctx.fill();
        }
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
      ctx.fillStyle = '#1b2330';
      ctx.font = `${Math.max(9, Math.round(11 * s / 11) * 11)}px 'Galmuri11', 'Galmuri9', monospace`;
      ctx.textAlign = 'center';
      ctx.fillText('차원 균열', Math.round(x), Math.round(y - 34 * s) + 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('차원 균열', Math.round(x), Math.round(y - 34 * s));
      ctx.fillStyle = '#1b2330';
      ctx.font = `${Math.max(9, Math.round(9 * s / 9) * 9)}px 'Galmuri9', 'Galmuri11', monospace`;
      ctx.fillText(m.itemDrop ? m.itemDrop.name : '미확인 유물', Math.round(x), Math.round(y + 40 * s) + 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(m.itemDrop ? m.itemDrop.name : '미확인 유물', Math.round(x), Math.round(y + 40 * s));
    }
  }

  _drawGems(ctx, W, H, view) {
    for (const g of this.gems) {
      const s = view.scale(g.y);
      const x = view.px(g.x, g.y);
      const y = view.py(g.y) + Math.sin(g.t * 4) * 3 * s;
      if (g.y < view.worldTop || g.y > view.worldBottom) continue;
      if (x < -30 || x > W + 30 || y < view.groundTop - 30 || y > H + 30) continue;
      this.sprites.draw(ctx, 'item_shard', x, y, 2 * s);
    }
  }

  _drawDrops(ctx, W, H, view) {
    for (const it of this.pickups) {
      const s = view.scale(it.y);
      const x = view.px(it.x, it.y);
      const y = view.py(it.y) + Math.sin(it.t * 3 + it.bob) * 3 * s;
      if (it.y < view.worldTop || it.y > view.worldBottom) continue;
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
      ctx.fillStyle = `rgba(47,158,68,${a})`;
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

  /* 외형 아이템 지급 — 그림만 바뀌고 수치는 건드리지 않는다.
     슬롯에 이미 같은 아이템이 있으면 아무 일도 하지 않는다(중복 작업 없음).
     새 아이템이면 장착 상태를 저장하고, 그림 파생은 장착이 바뀔 때만
     _cosmeticFrames() 안에서 한 번 만들어 캐시한다(매 프레임 재생성 금지). */
  _grantCosmetic(slot, id) {
    const p = this.player;
    if (!p || !p.cosmetics) return;
    if (slot === 'legs') slot = 'feet';
    if (p.cosmetics[slot] === id) return;
    p.cosmetics[slot] = id;
    if (slot === 'feet') p.cosmetics.legs = id;
    const item = COSMETIC_SEQUENCE.find((c) => c.slot === slot && c.id === id);
    const name = item ? item.label : id;
    this._toast(`장착: ${name}`, 'prof', 1800);
    this._effect({ kind: 'ring', x: p.x, y: p.y, r0: 10, r1: 84, t: 0, dur: 0.4, color: '#d9483b' });
  }

  /* 장착 색 교체 프레임 — 장착 조합이 바뀔 때만 새로 만들고 캐시한다.
     조합 키가 같으면 캐시된 캔버스를 그대로 돌려준다. */
  _cosmeticFrames(sheetName, anchorY) {
    const p = this.player;
    if (!p || !p.cosmetics) return null;
    const c = p.cosmetics;
    const key = `${sheetName}|${c.head || ''}|${c.body || ''}|${c.feet || c.legs || ''}|${anchorY}`;
    if (p._cosmeticCache && p._cosmeticCache.key === key && p._cosmeticCache.frames) return p._cosmeticCache.frames;
    const bands = [];
    const addBand = (slotId, band) => {
      if (!slotId) return;
      const item = COSMETIC_SEQUENCE.find((x) => x.slot === slotId.slot || x.id === slotId.id);
      if (!item) return;
      let row0, row1;
      if (band.fromTop) { row0 = 0; row1 = band.rows - 1; }
      else { row1 = anchorY - band.anchorFromBottom; row0 = row1 - band.rows + 1; }
      bands.push({ row0, row1, color: item.color });
    };
    if (c.head) addBand({ id: c.head }, COSMETIC_BANDS.head);
    if (c.body) addBand({ id: c.body }, COSMETIC_BANDS.body);
    const feetId = c.feet || c.legs;
    if (feetId) addBand({ id: feetId }, COSMETIC_BANDS.feet);
    if (!bands.length) {
      if (p._cosmeticCache) p._cosmeticCache = { key, frames: null };
      return null;
    }
    const frames = this.sprites.tintSheetFrames(sheetName, bands);
    if (!frames) return null;
    p._cosmeticCache = { key, frames };
    return frames;
  }

  _drawEnemies(ctx, W, H, view, layer = 'all') {
    const scaleMap = { mob_glitch: 2, mob_drone: 2, mob_shadow: 2, mob_ghoul: 2, mob_wraith: 3, mob_ogre: 3, boss_warden: 4 };
    const py0 = this.player.y;
    const ST = view.P.stretch;
    const SH = view.P.shadow;
    for (const e of this.enemies) {
      if (layer === 'behind' && e.y > py0) continue;
      if (layer === 'front' && e.y <= py0) continue;
      /* 깊이 창 밖은 그리지 않는다 — 창 밖 몹은 화면에 안 나온다 */
      if (e.y < view.worldTop || e.y > view.worldBottom) continue;
      const s = view.scale(e.y);
      const x = view.px(e.x, e.y);
      const y = view.py(e.y);
      if (x < -80 || x > W + 80 || y < view.groundTop - 120 || y > H + 80) continue;
      const scale = (scaleMap[e.sprite] || 2) * s;
      const foot = y + (e.sprite === 'boss_warden' ? 46 : 22) * s;
      /* 몹 정수 움직임: 그림자는 foot에 고정하고 몸만 민다. 보스는 더 느리게. */
      const ePhase = ((e.bob || 0) / (Math.PI * 2)) % 1;
      const em = enemyMotion({
        t: this._animT, phase: ePhase, moving: true,
        boss: !!e.boss || e.sprite === 'boss_warden', dead: !!e.dead,
      });
      /* 접지 그림자 — 빛 반대(우하단)로 길게, 발밑에 진하게.
         뜬 만큼(lift) 작게·연하게. 그림자는 foot에 고정해 둔다. */
      const shShrink = em.lift ? 1 : 0;
      ctx.fillStyle = em.lift ? 'rgba(0,0,0,0.11)' : 'rgba(0,0,0,0.16)';
      ctx.beginPath();
      ctx.ellipse(x + -view.P.light.x * SH.len * s, foot + -view.P.light.y * SH.len * s * 0.4, Math.max(2, 20 * scale * 0.5 - shShrink), Math.max(1, 6 * scale * 0.5 - shShrink), 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = em.lift ? 'rgba(0,0,0,0.23)' : 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(x + 2 * s, foot, Math.max(2, 13 * scale * 0.5 - shShrink), Math.max(1, 4 * scale * 0.5 - shShrink), 0, 0, TAU);
      ctx.fill();
      /* 접지 음영 — 발이 바닥에 닿는 얇은 선 */
      ctx.fillStyle = `rgba(0,0,0,${em.lift ? view.P.contact * 0.65 : view.P.contact})`;
      ctx.fillRect(x - 7 * scale * 0.5, foot - 1, 14 * scale * 0.5, 2);
      /* 몹 가로수는 배경 나무와 헷갈리지 않게 뒤에 어두운 후광을 깐다.
         그림만 — 판정·크기·그리기 순서는 그대로다. */
      if (e.sprite === 'mob_glitch' && !e.dead) {
        ctx.fillStyle = 'rgba(10,16,24,0.12)';
        ctx.beginPath(); ctx.ellipse(x, foot - 30 * s, 30 * s, 34 * s, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(10,16,24,0.16)';
        ctx.beginPath(); ctx.ellipse(x, foot - 28 * s, 22 * s, 26 * s, 0, 0, TAU); ctx.fill();
      }
      const flip = this.player.x < e.x;
      const footDy = foot - y;
      const mx = Math.round(x + em.dx);
      const mfoot = Math.round(foot + em.dy);
      const my = y + em.dy;
      const mfootDy = mfoot - my;
      /* 보스·몹은 시트로 그린다. 수치·판정·스폰은 그대로고 그림만 바뀐다.
         시트가 아직 없거나 실패하면 아래 정적 매트릭스로 자동 폴백. */
      const sheetCfg = MOB_SHEETS[e.sprite]
        || (e.sprite === 'boss_warden' ? { name: BOSS_SHEET.name, scale: BOSS_SHEET.scale } : null);
      const frame = sheetCfg ? this._sheetFrame(e, sheetCfg.name) : -1;
      const sheetScale = sheetCfg ? sheetCfg.scale * s : 0;
      const sheetDrawn = frame >= 0
        && this.sprites.drawSheetFrame(ctx, sheetCfg.name, frame, mx, mfoot, sheetScale, { flip });
      if (sheetDrawn) {
        if (e.hitFlash > 0) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          /* 피격 프레임 위에 얹히므로 조금 낮춰 자세가 보이게 한다 */
          ctx.globalAlpha = Math.min(0.45, e.hitFlash * 4);
          this.sprites.drawSheetFrame(ctx, sheetCfg.name, frame, mx, mfoot, sheetScale, { flip });
          ctx.restore();
        }
      } else if (e.hitFlash > 0) {
        this._drawSprite(ctx, e.sprite, mx, my, scale, { flip }, ST, mfootDy);
        ctx.save();
        ctx.globalAlpha = 0.55;
        this._drawSprite(ctx, e.sprite, mx, my, scale, { silhouette: true, flip }, ST, mfootDy);
        ctx.restore();
      } else {
        this._drawSprite(ctx, e.sprite, mx, my, scale, { flip }, ST, mfootDy);
      }
      if ((e.elite || e.boss) && !e.dead) {
        const bw = e.r * 2 * s;
        /* 체력바는 머리 위 — 시트로 그렸으면 그림 높이에서 계산한다 */
        const barY = sheetDrawn ? mfoot - 24 * sheetScale - 20 * s : my - (e.r + 18) * s;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x - bw / 2, barY, bw, 4);
        ctx.fillStyle = e.boss ? '#be123c' : '#ffb35c';
        ctx.fillRect(x - bw / 2, barY, bw * clamp(e.hp / e.maxHp, 0, 1), 4);
      }
    }
  }

  /* 시트 프레임 — 움직이면 walk, 멈추면 idle.
     판정·이동은 src/sim이 하고 여기서는 그림만 고른다(위치를 읽기만 한다). */
  _sheetFrame(e, sheetName) {
    const sh = this.sprites.sheet(sheetName);
    if (!sh || !sh.ready || !sh.meta) return -1;
    const A = sh.meta.animations;
    /* 죽는 중 — 파생 시트는 사망 프레임이 1장뿐이라 그걸로 폴백한다. */
    if (e.dead && A.death) {
      const a = A.death;
      const k = Math.min(0.999, (e.dyingT || 0) / (a.seconds || 0.35));
      return a.frames[Math.floor(k * a.frames.length)];
    }
    /* 맞은 순간 — 피격 파생 프레임(4) 0.1초 */
    if (e.hurtT > 0 && A.hurt) return A.hurt.frames[0];
    const moved = Math.hypot(e.x - (e._drawX ?? e.x), e.y - (e._drawY ?? e.y)) > 0.05;
    e._drawX = e.x;
    e._drawY = e.y;
    const anim = moved ? A.walk : A.idle;
    const n = anim.frames.length;
    /* 보스는 걷기 주기를 느리게 — JSON fps를 절반으로 쓴다 */
    const isBoss = !!e.boss || e.sprite === 'boss_warden';
    const fps = isBoss && anim === A.walk ? anim.fps * 0.5 : anim.fps;
    return anim.frames[Math.floor(this._animT * fps) % n];
  }

  _drawProjectiles(ctx, W, H, view) {
    for (const pr of this.projectiles) {
      const s = view.scale(pr.y);
      const x = view.px(pr.x, pr.y);
      const y = view.py(pr.y);
      if (x < -30 || x > W + 30 || y < view.groundTop - 30 || y > H + 30) continue;
      if (pr.kind === 'arrow') {
        /* 시그널 보우 화살 — 화면 방향·길이를 투영에서 뽑는다.
           위아래로 날면 투영이 눌려 짧고 세로로 서고, 좌우로 날면 길다.
           지면 그림자 점을 따로 찍어 이동이 읽히게 한다. */
        const AHEAD = 26;                       // 월드 단위
        const ax = pr.x + Math.cos(pr.angle) * AHEAD;
        const ay = pr.y + Math.sin(pr.angle) * AHEAD;
        const dx = view.px(ax, ay) - x;
        const dy = view.py(ay) - y;
        const span = Math.hypot(dx, dy);
        const ang = span > 0.01 ? Math.atan2(dy, dx) : pr.angle;
        const L = clamp(span * 0.85, 5, 24);    // 화면 길이
        /* 지면 그림자 — 화살은 그 위로 살짝 뜬다 */
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(x, y, Math.max(2, 4 * s), Math.max(1, 1.6 * s), 0, 0, TAU);
        ctx.fill();
        ctx.save();
        ctx.translate(x, y - 11 * s);
        ctx.rotate(ang);
        ctx.globalAlpha = 0.3;
        ctx.strokeStyle = pr.color;
        ctx.lineWidth = Math.max(1, 1.5 * s);
        ctx.beginPath(); ctx.moveTo(-L * 2.2, 0); ctx.lineTo(-L * 1.05, 0); ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#fdba74';
        ctx.fillRect(-L, -1 * s, L * 1.5, Math.max(1, 2 * s));
        ctx.fillStyle = '#ffedd5';
        ctx.beginPath();
        ctx.moveTo(L * 0.95, 0);
        ctx.lineTo(L * 0.3, -3 * s);
        ctx.lineTo(L * 0.3, 3 * s);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = pr.color;
        ctx.fillRect(-L, -3 * s, 3 * s, 2 * s);
        ctx.fillRect(-L, 1 * s, 3 * s, 2 * s);
        ctx.restore();
      } else {
        ctx.fillStyle = pr.color;
        ctx.beginPath(); ctx.arc(x, y, (pr.r + 2) * s, 0, TAU); ctx.fill();
        ctx.fillStyle = '#eafcff';
        ctx.fillRect(x - 2 * s, y - 2 * s, 4 * s, 4 * s);
      }
    }
  }

  /* 플레이어 발밑 기준점 — 몸·링·그림자가 모두 이 값만 쓴다.
     예전에는 링만 bob(걸음 출렁임)과 앵커 보정을 빼먹어서
     걸을 때 링이 발에서 떨어져 보였다. */
  _playerFoot(view) {
    const p = this.player;
    const s = view.scale(p.y);
    const x = view.px(p.x, p.y);
    /* 발밑 기준점은 흔들지 않는다. 그림자는 이 점에 고정하고,
       몸을 움직일 때는 그림자 위에서 몸만 정수 픽셀만큼 민다. */
    const y = view.py(p.y);
    const footY = y + 26 * s;        // 그림자가 놓이는 바닥 점
    const anchorY = footY - 2 * s;   // 시트 앵커(두 발)가 놓이는 점
    return { p, s, x, y, footY, anchorY };
  }

  _drawPlayer(ctx, W, H, view) {
    const { p, s, x, y, footY, anchorY } = this._playerFoot(view);
    const w = WEAPONS[p.weaponId];
    const ST = view.P.stretch;
    const SH = view.P.shadow;

    const flip = Math.cos(p.facing) < -0.15;
    /* 정수 픽셀 움직임. 그림자·발밑 점(anchorY)은 그대로 두고 몸만 민다.
       dx·dy는 화면 픽셀 단위 정수다. 크기는 바꾸지 않는다. */
    const mo = playerMotion({
      t: this._animT, moving: !!p.moving, facing: p.facing,
      atkT: p.atkT, atkDur: p.atkDur, hurtT: p.hurtT || 0, flip,
    });
    const mdx = mo.dx;
    const mdy = mo.dy;
    const mflip = flip;
    void mflip;

    /* 접지 그림자 — 빛은 좌상단, 그림자는 우하단. 본은 항상 발밑(앵커)에 붙인다.
       몸이 뜬 만큼(lift) 그림자를 1~2px 작게·연하게 해서 붕 뜬 느낌을 살린다.
       그림자는 전에 있던 타원을 그대로 쓰고 반지름과 알파만 줄인다. */
    const shShrink = mo.lift ? 1 : 0;
    ctx.fillStyle = mo.lift ? 'rgba(0,0,0,0.11)' : 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.ellipse(x + -view.P.light.x * SH.len * s, anchorY + -view.P.light.y * SH.len * s * 0.4, Math.max(2, 22 * s - shShrink), Math.max(1, 6 * s - shShrink), 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = mo.lift ? 'rgba(0,0,0,0.26)' : 'rgba(0,0,0,0.38)';
    ctx.beginPath(); ctx.ellipse(x + 2 * s, anchorY, Math.max(2, 14 * s - shShrink), Math.max(1, 4 * s - shShrink), 0, 0, TAU); ctx.fill();
    /* 접지 음영 — 발이 바닥에 닿는 얇은 선. 뜬만큼 연하게. */
    ctx.fillStyle = `rgba(0,0,0,${mo.lift ? view.P.contact * 0.65 : view.P.contact})`;
    ctx.fillRect(x - 8 * s, anchorY - 1, 16 * s, 2);

    /* 보호막 표식 — 원은 그리지 않는다. 머리 위에 작은 사각 표식만 둔다. */
    if (p.shield > 0) {
      ctx.fillStyle = 'rgba(8,145,178,0.9)';
      ctx.fillRect(Math.round(x - 2 * s), Math.round(y - 30 * s), Math.round(4 * s), Math.round(4 * s));
    }

    /* 머리 외형도 몸과 같이 움직이게 같은 오프셋을 쓴다. */
    const mx = Math.round(x + mdx);
    const manchorY = Math.round(anchorY + mdy);
    this._motion = { dx: mdx, dy: mdy, flip: mflip };
    /* 시트 스위치가 켜졌고 시트가 준비됐으면 그걸 쓴다. 앵커(발밑)를 그림자 바로 위에 맞춘다.
       스위치가 꺼졌거나·준비 전·로딩 실패면 예전 정적 1프레임으로 폴백. */
    const playerCfg = PLAYER_SHEETS[p.weaponId] || PLAYER_SHEET;
    const sheet = this.sprites.sheet(playerCfg.name);
    let drew = false;
    let frameIdx = 0;
    if (sheet && sheet.ready) {
      frameIdx = this._playerFrame(p, sheet.meta.animations);
      /* 장착 색 교체 — 조합이 바뀐 경우에만 파생하고 캐시한다(매 프레임 재생성 금지). */
      const tinted = this._cosmeticFrames(playerCfg.name, sheet.meta.anchor.y);
      if (tinted && tinted[frameIdx]) {
        drew = drawTintedFrame(ctx, tinted[frameIdx], sheet.meta.anchor, mx, manchorY, 2 * s, flip, ST);
      } else {
        drew = this.sprites.drawSheetFrame(ctx, playerCfg.name, frameIdx, mx, manchorY, 2 * s, { flip, stretch: ST });
      }
    }
    if (!drew) {
      this._drawSprite(ctx, w.sprite, mx, y + mdy, 3 * s, { flip }, ST, footY - y);
    }
    /* 장착했다면 몸 위에 색 교체본이 이미 그려졌다 — 별도 외형 시트는 그리지 않는다. */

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

  /* 지금 보여 줄 몸 프레임 번호 — 몸·무기·머리 외형이 모두 이 번호를 쓴다.
     순서: 사망 > 피격 > 공격 > 걷기 > 대기.
     공격은 시작하면 끝날 때까지 유지한다(이동해도 걷기로 덮지 않는다). */
  _playerFrame(p, anims) {
    if (!anims) return 0;
    if (p.deathT >= 0 && anims.death) {
      const a = anims.death;
      const k = Math.min(0.999, p.deathT / (a.seconds || PLAYER_ACTION.deathSec));
      return a.frames[Math.floor(k * a.frames.length)];
    }
    /* 피격 프레임 0.1초 — 기존 hurt 타이머(0.13초) 앞부분만 */
    if (p.hurtT > 0 && p.hurtT < 0.1 + 0.03 && anims.hurt) return anims.hurt.frames[0];
    /* 공격 3프레임(준비→타격→복귀)을 0.12초에 재생한다. atkT가 0.04초씩 구간이 바뀐다.
       0.12초가 지난 뒤에는 복귀 프레임에서 쉬지 않고 기본 자세(idle·walk)로 바로 돌아간다. */
    if (p.atkDur > 0 && p.atkT >= 0 && p.atkT < 0.12 && anims.attack) {
      const atk = anims.attack;
      const k = Math.min(0.999, p.atkT / 0.12);
      return atk.frames[Math.floor(k * atk.frames.length)];
    }
    const a = p.moving ? anims.walk : anims.idle;
    if (!a) return 0;
    return a.frames[Math.floor(this._animT * a.fps) % a.frames.length];
  }

  /* 원경 안개 — 지평선 근처를 흐리게 */
  _drawFog(ctx, W, H, view) {
    const top = view.groundTop;
    const h = H * 0.18;
    const g = ctx.createLinearGradient(0, top, 0, top + h);
    g.addColorStop(0, `rgba(214,207,189,${0.85 * view.P.fog})`);
    g.addColorStop(1, 'rgba(214,207,189,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, top, W, h);
  }

  _drawAmbient(ctx, W, H) {
    const t = this.state.t;
    for (let i = 0; i < 30; i++) {
      const x = ((i * 137 + t * 16) % (W + 40)) - 20;
      const y = ((i * 211 + t * 28 + Math.sin(t + i) * 20) % (H + 40)) - 20;
      ctx.fillStyle = 'rgba(180,83,9,0.06)';
      ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
  }

  /* 피격 순간의 붉은 테두리 섬광 (비네트 자체는 후처리 POST가 한다) */
  _drawVignette(ctx, W, H) {
    if (this.flash <= 0) return;
    const a = this.flash * (POST.hitFlash || 0);
    if (a <= 0) return;
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.66);
    g.addColorStop(0, 'rgba(255,77,109,0)');
    g.addColorStop(0.6, `rgba(255,40,80,${a * 0.35})`);
    g.addColorStop(1, `rgba(255,20,60,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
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

/* 분리된 모듈의 메서드를 Game.prototype에 붙인다 (본문 동일) */
Object.assign(Game.prototype, fxMethods, hudMethods, spawnMethods, combatMethods, skillMethods, enemyMethods, pickupMethods);

/* =========================================================================
 * 부트스트랩
 * ========================================================================= */
const game = new Game();
window.__GAME__ = game;
game.init().catch((err) => {
  console.error('[parallel-city] init failed', err);
  if (window.__ERRORS__) window.__ERRORS__.push('init: ' + (err && err.message || err));
});

/* 마우스 위치 기록 (PC) — aimEnabled가 false라 게임 로직은 이 값을 쓰지 않는다.
   나중에 마우스 조준 옵션을 되살리면 input.aimEnabled만 켜면 된다. */
window.addEventListener('mousemove', (e) => {
  if (!game || game.state.screen !== 'game') return;
  const rect = game.dom.gameCanvas.getBoundingClientRect();
  game.input.aim = { x: e.clientX - rect.left, y: e.clientY - rect.top };
});
