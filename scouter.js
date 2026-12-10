/* =========================================================================
 * scouter.js — 카메라 스카우터 = 「차원 렌즈(DIMENSION LENS)」
 * -------------------------------------------------------------------------
 *  · 센서 추상화(SensorSource) : 스마트폰 카메라 / 시뮬레이션 / (예정) 스마트 안경
 *  · 카메라 권한 없이는 실제 게임을 시작할 수 없다. (game.js 게이트에서 강제)
 *  · 이 파일에는 녹화·캡처·저장 기능이 없다. 카메라 프레임은 기기 밖으로 나가지 않는다.
 *  · HUD는 Canvas 픽셀 오버레이 + 도트 카드로 그린다.
 * ========================================================================= */

import { CONFIG, LORE, AVATAR_PRESETS, MUNDANE_PERSONAS } from './src/data/config.js';
import { WEAPONS } from './src/data/weapons.js';
import { SpriteBank } from './src/data/sprites.js';

const RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const shortAngle = (deg) => {
  let d = ((deg % 360) + 540) % 360 - 180;
  return d;
};
const hashString = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
};
const personaFor = (id) => MUNDANE_PERSONAS[hashString(id) % MUNDANE_PERSONAS.length];
/* 비식별 닉네임 — anon-id 기반. 실명·실사·좌표는 어디에도 표시하지 않는다. */
export const anonName = (playerId) => {
  const h = hashString(String(playerId || '')).toString(36).toUpperCase();
  return 'ANON-' + (h.slice(-4) || '0000').padStart(4, '0');
};

/* =========================================================================
 * 1. 센서 추상화
 * ========================================================================= */
export class SensorSource {
  constructor() {
    this.running = false;
    this.kind = 'base';
  }
  get capabilities() {
    return { video: false, heading: false, location: false, wearable: false };
  }
  async start() { throw new Error('NOT_IMPLEMENTED'); }
  async stop() { this.running = false; }
  dispose() { this.stop(); }
}

export class CameraSensorSource extends SensorSource {
  constructor({ video }) {
    super();
    this.kind = 'camera';
    this.video = video;
    this.stream = null;
  }
  get capabilities() {
    return { video: true, heading: 'device', location: 'device', wearable: false };
  }

  static async probe() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return { supported: false, cameras: 0 };
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return { supported: true, cameras: devices.filter((d) => d.kind === 'videoinput').length };
    } catch (e) {
      return { supported: true, cameras: 0 };
    }
  }

  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const err = new Error('CAMERA_UNSUPPORTED');
      err.code = 'CAMERA_UNSUPPORTED';
      throw err;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
    } catch (e) {
      const err = new Error(e && e.name || 'CAMERA_FAILED');
      if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) err.code = 'PERMISSION_DENIED';
      else if (e && e.name === 'NotFoundError' || e && e.name === 'OverconstrainedError') err.code = 'NO_DEVICE';
      else err.code = 'CAMERA_FAILED';
      throw err;
    }
    this.video.srcObject = this.stream;
    this.video.setAttribute('playsinline', '');
    try { await this.video.play(); } catch (e) { /* autoplay 정책 */ }
    this.running = true;
    return { width: this.video.videoWidth, height: this.video.videoHeight };
  }

  getTrack() {
    return this.stream ? this.stream.getVideoTracks()[0] || null : null;
  }

  async stop() {
    if (this.stream) {
      for (const t of this.stream.getTracks()) t.stop();
      this.stream = null;
    }
    if (this.video) this.video.srcObject = null;
    this.running = false;
  }
}

/* 시뮬레이션 센서 — 카메라가 없는 데스크톱/프리뷰용. 항상 'PREVIEW' 배지와 함께 쓴다. */
export class SimulatedSensorSource extends SensorSource {
  constructor({ canvas }) {
    super();
    this.kind = 'simulated';
    this.canvas = canvas;
    this.canvas.width = 256;
    this.canvas.height = 144;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.t = 0;
    this.people = Array.from({ length: 7 }, (_, i) => ({
      x: (i * 47 + 20) % 240,
      z: 0.25 + ((i * 37) % 60) / 100,
      speed: 6 + (i % 3) * 3,
      dir: i % 2 ? 1 : -1,
    }));
  }
  get capabilities() {
    return { video: 'simulated', heading: 'simulated', location: 'simulated', wearable: false };
  }
  async start() {
    this.running = true;
    this._draw(0);
    return { width: this.canvas.width, height: this.canvas.height };
  }
  tick(dt, heading = 0) {
    if (!this.running) return;
    this.t += dt;
    for (const p of this.people) {
      p.x += p.speed * p.dir * dt;
      if (p.x < -10) p.x = 250;
      if (p.x > 255) p.x = -5;
    }
    this._draw(heading);
  }

  _draw(heading) {
    const c = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const shift = ((heading / 360) * W * 6) % W;

    /* 낮 하늘 + 도시 실루엣 */
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#4f9fdd');
    sky.addColorStop(0.55, '#8ec6ee');
    sky.addColorStop(1, '#dceefb');
    c.fillStyle = sky;
    c.fillRect(0, 0, W, H);

    /* 원경 빌딩 (2겹 패럴랙스) */
    for (let layer = 0; layer < 2; layer++) {
      const off = (shift * (0.35 + layer * 0.5)) % W;
      c.fillStyle = layer === 0 ? '#a9c4da' : '#7ea6c4';
      for (let i = -1; i < 8; i++) {
        const bw = 26 + ((i * 13 + layer * 7) % 18);
        const bh = 40 + ((i * 29 + layer * 11) % 34);
        const bx = ((i * 37 + off) % (W + 40)) - 20;
        c.fillRect(Math.floor(bx), H * 0.52 - bh, bw, bh);
        /* 창문 불빛 */
        c.fillStyle = layer === 0 ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.35)';
        for (let wy = 0; wy < bh - 6; wy += 6) {
          for (let wx = 2; wx < bw - 4; wx += 5) {
            if ((wx + wy + i) % 3 === 0) c.fillRect(Math.floor(bx + wx), Math.floor(H * 0.52 - bh + wy + 2), 2, 2);
          }
        }
        c.fillStyle = layer === 0 ? '#a9c4da' : '#7ea6c4';
      }
    }

    /* 아스팔트 */
    c.fillStyle = '#c9c2b2';
    c.fillRect(0, H * 0.52, W, H * 0.48);
    c.fillStyle = '#a49d8a';
    c.fillRect(0, H * 0.52, W, 2);

    /* 차선 */
    c.fillStyle = 'rgba(255,255,255,0.9)';
    for (let x = 0; x < W; x += 16) {
      c.fillRect(Math.floor((x + shift * 0.6) % W), H * 0.78, 10, 1);
    }

    /* 파스텔 간판 */
    const neon = [['#ff8fa3', 0.16], ['#5eead4', 0.38], ['#fde047', 0.62]];
    for (const [col, px] of neon) {
      const x = ((px * W + shift * 0.4) % W);
      c.fillStyle = col;
      c.globalAlpha = 0.55;
      c.fillRect(Math.floor(x), H * 0.40, 3, 14);
      c.fillRect(Math.floor(x) - 1, H * 0.40, 5, 2);
      c.globalAlpha = 1;
    }

    /* 행인 실루엣 (현실에선 그냥 평범한 사람) */
    for (const p of this.people) {
      const y = H * 0.52 + (1 - p.z) * H * 0.36;
      const h = 6 + (1 - p.z) * 14;
      const x = Math.floor((p.x + shift * 0.9) % W);
      c.fillStyle = 'rgba(27,35,48,0.85)';
      c.fillRect(x, Math.floor(y - h), Math.max(2, Math.round(h * 0.34)), Math.round(h));
      c.fillRect(x - 1, Math.floor(y - h * 0.62), Math.max(2, Math.round(h * 0.34)) + 2, Math.max(2, Math.round(h * 0.3)));
    }

    /* 비네트 + 노이즈 */
    const vg = c.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.85);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(27,35,48,0.14)');
    c.fillStyle = vg;
    c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,0.02)';
    for (let i = 0; i < 26; i++) {
      c.fillRect((Math.random() * W) | 0, (Math.random() * H) | 0, 1, 1);
    }
  }
}

/* 스마트 안경 연동 지점(예정). SensorSource 계약만 지키면 HUD는 그대로 재사용된다. */
export class GlassesSensorSource extends SensorSource {
  constructor() {
    super();
    this.kind = 'glasses';
  }
  get capabilities() {
    return { video: true, heading: true, location: true, wearable: true };
  }
  async start() {
    const err = new Error('GLASSES_SENSOR_NOT_IMPLEMENTED');
    err.code = 'GLASSES_SENSOR_NOT_IMPLEMENTED';
    throw err;
  }
}

export const SensorRegistry = {
  camera: (opts) => new CameraSensorSource(opts),
  simulated: (opts) => new SimulatedSensorSource(opts),
  glasses: () => new GlassesSensorSource(),
};

/* =========================================================================
 * 2. 방위(Heading) 공급자 — 기기 자이로/나침반, 없으면 수동 패닝
 * ========================================================================= */
export class HeadingProvider {
  constructor() {
    this.value = null;
    this.active = false;
    this._onOrient = this._onOrient.bind(this);
  }
  async enable() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' &&
          typeof DeviceOrientationEvent.requestPermission === 'function') {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') return false;
      }
    } catch (e) {
      return false;
    }
    window.addEventListener('deviceorientationabsolute', this._onOrient, true);
    window.addEventListener('deviceorientation', this._onOrient, true);
    this.active = true;
    return true;
  }
  _onOrient(e) {
    let h = null;
    if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;
    else if (typeof e.alpha === 'number') h = (360 - e.alpha) % 360;
    if (h != null) this.value = h;
  }
  read() {
    return this.active ? this.value : null;
  }
  disable() {
    window.removeEventListener('deviceorientationabsolute', this._onOrient, true);
    window.removeEventListener('deviceorientation', this._onOrient, true);
    this.active = false;
  }
}

/* =========================================================================
 * 3. ScouterView — 차원 렌즈 HUD
 * ========================================================================= */
export class ScouterView {
  constructor({ els, onClose, onScan, onToggleShare, sprites = new SpriteBank() }) {
    this.els = els;
    this.onClose = onClose;
    this.onScan = onScan;
    this.onToggleShare = onToggleShare;
    this.shareOn = false;
    this.sprites = sprites;
    this.open = false;
    this.kind = 'simulated';
    this.data = { players: [], spots: [], maskedCount: 0, hasUnclaimed: false };
    this.heading = 0;
    this.transport = 'mock';
    this.mode = 'preview';
    this.t = 0;
    this.revealed = new Map();
    this.scanPulse = 0;
    this.manualHeading = null;
    this.pointer = null;
    this.dpr = 1;
    this._bind();
  }

  _bind() {
    const { btnScan, btnClose, btnShare, root } = this.els;
    if (btnScan) btnScan.addEventListener('click', () => this.scan());
    if (btnClose) btnClose.addEventListener('click', () => this.onClose && this.onClose());
    if (btnShare) btnShare.addEventListener('click', () => {
      if (this.onToggleShare) this.onToggleShare(!this.shareOn);
    });
    if (root) {
      root.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button, .lens-panel')) return;
        this.pointer = { x: e.clientX, span: 0 };
      });
      root.addEventListener('pointermove', (e) => {
        if (!this.pointer) return;
        const dx = e.clientX - this.pointer.x;
        this.pointer.x = e.clientX;
        this.pointer.span += dx;
        this.manualHeading = (this.heading - dx * 0.35 + 360) % 360;
      });
      const end = () => { this.pointer = null; };
      root.addEventListener('pointerup', end);
      root.addEventListener('pointercancel', end);
      root.addEventListener('pointerleave', end);
    }
  }

  setVisible(v) {
    this.open = v;
    this.els.root.classList.toggle('open', v);
  }

  reset() {
    this.revealed.clear();
    this.scanPulse = 0;
    this.heading = 0;
    this.manualHeading = null;
  }

  setShareState(on) {
    this.shareOn = !!on;
    const { btnShare, shareLabel } = this.els;
    if (btnShare) {
      btnShare.dataset.on = on ? 'true' : 'false';
      btnShare.textContent = on ? '노출 ON' : '노출 OFF';
    }
    if (shareLabel) {
      shareLabel.textContent = on
        ? '주변에 내 존재·위치가 공유됩니다'
        : '스텔스 — 나는 아무에게도 감지되지 않습니다';
    }
  }

  setData({ players = [], spots = [], maskedCount = 0, hasUnclaimed = false, transport = 'mock', mode = 'preview', kind = null }) {
    const prev = new Set(this.data.players.map((p) => p.playerId));
    this.data = { players, spots, maskedCount, hasUnclaimed };
    this.transport = transport;
    this.mode = mode;
    if (kind) this.kind = kind;
    /* 새로 감지된 플레이어는 자동 스캔 연출 */
    players.forEach((p, i) => {
      if (!prev.has(p.playerId) || !this.revealed.has(p.playerId)) {
        this.revealed.set(p.playerId, this.t + 0.35 + i * 0.12);
      }
    });
    this._renderPanels();
  }

  scan() {
    this.scanPulse = 1;
    const now = this.t;
    this.data.players.forEach((p, i) => {
      this.revealed.set(p.playerId, now + 0.1 + i * 0.09);
    });
    this._renderPanels();
    if (this.onScan) this.onScan();
  }

  isRevealed(playerId) {
    const at = this.revealed.get(playerId);
    return at != null && this.t >= at;
  }

  resize(force = false) {
    const { overlay } = this.els;
    if (!overlay) return;
    const rect = overlay.parentElement.getBoundingClientRect();
    if (!force && this._w === Math.round(rect.width) && this._h === Math.round(rect.height) && overlay.width > 1) return;
    this._w = Math.round(rect.width);
    this._h = Math.round(rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    overlay.width = Math.max(1, Math.round(rect.width * this.dpr));
    overlay.height = Math.max(1, Math.round(rect.height * this.dpr));
    overlay.style.width = rect.width + 'px';
    overlay.style.height = rect.height + 'px';
  }

  update(dt, { heading = 0, sensorTick = null } = {}) {
    if (!this.open) return;
    this.t += dt;
    this.scanPulse = Math.max(0, this.scanPulse - dt * 1.6);
    this.heading = this.manualHeading != null ? this.manualHeading : heading;
    if (senserTickSafe(sensorTick)) sensorTick(dt, this.heading);
    this.resize();
    this._draw();
    this._updateHeader();
    this._updateRevealCards();
  }

  _updateHeader() {
    const { headingEl, countEl, modeEl, transportEl, maskedEl, statusEl } = this.els;
    if (headingEl) {
      const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      const dir = dirs[Math.round(this.heading / 45) % 8];
      headingEl.textContent = `${dir} ${Math.round(this.heading)}°`;
    }
    if (countEl) countEl.textContent = String(this.data.players.length);
    if (modeEl) {
      modeEl.textContent = this.mode === 'camera' ? 'CAMERA' : 'PREVIEW';
      modeEl.dataset.mode = this.mode;
    }
    if (transportEl) {
      transportEl.textContent = this.transport === 'http' ? 'SUPABASE'
        : this.transport === 'fallback' ? 'FALLBACK' : 'MOCK';
    }
    if (maskedEl) {
      maskedEl.textContent = this.data.hasUnclaimed
        ? '500m 내 미확인 균열 신호 있음'
        : '500m 내 미확인 균열 신호 없음';
    }
    if (statusEl) statusEl.textContent = this.scanPulse > 0 ? '차원 스캔 중…' : LORE.lensOn.ko;
  }

  /* ---- DOM 패널 : 반전 정체 카드 ---- */
  _renderPanels() {
    const { playersEl, spotsEl, emptyEl, spotsEmptyEl } = this.els;
    if (playersEl) {
      playersEl.innerHTML = '';
      if (!this.data.players.length) {
        if (emptyEl) emptyEl.hidden = false;
      } else if (emptyEl) {
        emptyEl.hidden = true;
      }
      for (const p of this.data.players) {
        const preset = AVATAR_PRESETS[p.avatarPreset] || AVATAR_PRESETS.wanderer_01;
        const w = WEAPONS[p.weaponId];
        const persona = personaFor(p.playerId);
        const card = document.createElement('div');
        card.className = 'lens-card';
        card.dataset.playerId = p.playerId;
        card.innerHTML = `
          <div class="lens-card__portrait" data-sprite="${preset.sprite}"></div>
          <div class="lens-card__body">
            <div class="lens-card__row">
              <span class="lens-card__lv">LV.${p.level}</span>
              <span class="lens-card__anon">${anonName(p.playerId)}</span>
              <span class="lens-card__awake">${p.isAwakened ? '★ 각성' : '· 미각성'}</span>
            </div>
            <div class="lens-card__mundane">현실: ${persona.ko}</div>
            <div class="lens-card__true">차원: ${preset.label.ko} · ${w ? w.name.ko : p.weaponId}</div>
            <div class="lens-card__meta">${p.distanceM}m · 스킬 ${p.skillCount} · ${Math.round(p.bearingDeg)}°</div>
          </div>`;
        playersEl.appendChild(card);
      }
    }

    if (spotsEl) {
      spotsEl.innerHTML = '';
      if (!this.data.spots.length) {
        if (spotsEmptyEl) spotsEmptyEl.hidden = false;
      } else if (spotsEmptyEl) {
        spotsEmptyEl.hidden = true;
      }
      for (const s of this.data.spots) {
        const el = document.createElement('div');
        el.className = 'lens-spot';
        el.innerHTML = `
          <span class="lens-spot__icon">◆</span>
          <span class="lens-spot__name">${s.itemDrop ? s.itemDrop.name : '미확인 유물'}</span>
          <span class="lens-spot__meta">${s.distanceM}m · ${Math.round(s.bearingDeg)}°</span>`;
        spotsEl.appendChild(el);
      }
    }
    this._paintPortraits();
  }

  _paintPortraits() {
    const { playersEl } = this.els;
    if (!playersEl) return;
    playersEl.querySelectorAll('[data-sprite]').forEach((el) => {
      const name = el.dataset.sprite;
      const c = document.createElement('canvas');
      const scale = 3;
      const src = this.sprites.get(name);
      if (!src) return;
      c.width = src.width * scale;
      c.height = src.height * scale;
      c.className = 'pixel-canvas';
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(src, 0, 0, c.width, c.height);
      el.innerHTML = '';
      el.appendChild(c);
    });
  }

  _updateRevealCards() {
    const { playersEl } = this.els;
    if (!playersEl) return;
    playersEl.querySelectorAll('.lens-card').forEach((card) => {
      const id = card.dataset.playerId;
      card.classList.toggle('is-revealed', this.isRevealed(id));
    });
  }

  /* ---- Canvas : AR 오버레이 + 레이더 ---- */
  _draw() {
    const { overlay, radar } = this.els;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    const W = overlay.width / this.dpr;
    const H = overlay.height / this.dpr;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = false;

    this._drawFrame(ctx, W, H);
    this._drawReticle(ctx, W, H);
    this._drawPlayers(ctx, W, H);
    this._drawSpots(ctx, W, H);
    this._drawScanSweep(ctx, W, H);
    if (radar) this._drawRadar(radar);
  }

  /* 주간 실외 시인성: 흰 스크림 + 다크 스트로크 이중 외곽 (v0.1.1) */
  _doubleStroke(ctx, color) {
    ctx.save();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.restore();
  }

  _scrimText(ctx, text, x, y, fill) {
    const w = ctx.measureText(text).width;
    const fs = parseInt(ctx.font.match(/(\d+)px/)?.[1] || '10', 10);
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.fillRect(Math.round(x - w / 2 - 4), Math.round(y - fs - 1), Math.round(w + 8), Math.round(fs + 5));
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(27,35,48,0.9)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  _drawFrame(ctx, W, H) {
    /* 픽셀 코너 브래킷 — 흰 헤일로 + 딥 시안 이중 외곽 */
    const m = 10, L = 18;
    ctx.beginPath();
    ctx.moveTo(m, m + L); ctx.lineTo(m, m); ctx.lineTo(m + L, m);
    ctx.moveTo(W - m - L, m); ctx.lineTo(W - m, m); ctx.lineTo(W - m, m + L);
    ctx.moveTo(m, H - m - L); ctx.lineTo(m, H - m); ctx.lineTo(m + L, H - m);
    ctx.moveTo(W - m - L, H - m); ctx.lineTo(W - m, H - m); ctx.lineTo(W - m, H - m - L);
    this._doubleStroke(ctx, 'rgba(14,116,144,0.9)');

    /* 스캔라인 */
    ctx.fillStyle = 'rgba(27,35,48,0.05)';
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);

    /* 방위 눈금 */
    ctx.fillStyle = 'rgba(27,35,48,0.55)';
    ctx.font = '10px ui-monospace, "SFMono-Regular", Menlo, monospace';
    ctx.textAlign = 'center';
    for (let d = -60; d <= 60; d += 15) {
      const rel = d;
      const x = W / 2 + Math.tan(rel * RAD) / Math.tan(CONFIG.scouter.fovDeg / 2 * RAD) * (W * 0.46);
      if (x < 20 || x > W - 20) continue;
      ctx.fillRect(Math.round(x), H * 0.12, 1, 6);
    }
  }

  _drawReticle(ctx, W, H) {
    const cx = W / 2;
    const cy = H * 0.40;
    const r = 26 + Math.sin(this.t * 2) * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.moveTo(cx - r - 6, cy); ctx.lineTo(cx - r + 6, cy);
    ctx.moveTo(cx + r - 6, cy); ctx.lineTo(cx + r + 6, cy);
    ctx.moveTo(cx, cy - r - 6); ctx.lineTo(cx, cy - r + 6);
    ctx.moveTo(cx, cy + r - 6); ctx.lineTo(cx, cy + r + 6);
    this._doubleStroke(ctx, 'rgba(14,116,144,0.9)');
    ctx.fillStyle = '#0e7490';
    ctx.fillRect(cx - 1, cy - 1, 2, 2);
  }

  _project(bearingDeg, W) {
    const rel = shortAngle(bearingDeg - this.heading);
    const half = CONFIG.scouter.fovDeg / 2;
    if (Math.abs(rel) > half) return null;
    const x = W / 2 + Math.tan(rel * RAD) / Math.tan(half * RAD) * (W * 0.46);
    return { x, rel };
  }

  _drawPlayers(ctx, W, H) {
    const maxD = CONFIG.scouter.radarRadiusM;
    for (const p of this.data.players) {
      const proj = this._project(p.bearingDeg, W);
      if (!proj) {
        this._drawEdgeArrow(ctx, p, W, H);
        continue;
      }
      const closeness = clamp(1 - p.distanceM / maxD, 0, 1);
      const y = H * 0.30 + (1 - closeness) * H * 0.16;
      const revealed = this.isRevealed(p.playerId);
      const preset = AVATAR_PRESETS[p.avatarPreset] || AVATAR_PRESETS.wanderer_01;
      const spriteName = revealed ? preset.sprite : preset.sprite;

      /* 마커 브래킷 — 흰 헤일로 + 딥 시안/슬레이트 이중 외곽 */
      const bw = 34, bh = 24;
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const bx = proj.x + sx * bw / 2;
        const by = y - 18 + sy * bh / 2;
        ctx.moveTo(bx, by - sy * 5);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx - sx * 5, by);
      }
      this._doubleStroke(ctx, revealed ? 'rgba(14,116,144,0.95)' : 'rgba(71,85,105,0.85)');

      /* 스프라이트(미각성 = 회색 실루엣) */
      this.sprites.draw(ctx, spriteName, proj.x, y - 18, 2, {
        silhouette: !revealed,
        alpha: revealed ? 1 : 0.75,
      });

      /* 라벨 — 흰 스크림 + 다크 스트로크 이중 외곽 (주간 실외 시인성) */
      const labelY = y + 4;
      ctx.textAlign = 'center';
      ctx.font = 'bold 11px ui-monospace, Menlo, monospace';
      this._scrimText(ctx, revealed ? `LV.${p.level} ${anonName(p.playerId)}` : '???', proj.x, labelY, revealed ? '#0c4a6e' : '#475569');
      ctx.font = '9px ui-monospace, Menlo, monospace';
      this._scrimText(ctx, revealed ? `${preset.label.ko}` : '정체 분석 중', proj.x, labelY + 11, revealed ? '#0369a1' : '#475569');
      this._scrimText(ctx, `${p.distanceM}m`, proj.x, labelY + 21, '#1b2330');
      if (p.isAwakened && revealed) {
        this._scrimText(ctx, '★', proj.x + 22, labelY, '#92400e');
      }
    }
  }

  _drawEdgeArrow(ctx, p, W, H) {
    const rel = shortAngle(p.bearingDeg - this.heading);
    const side = rel > 0 ? 1 : -1;
    const x = side > 0 ? W - 40 : 40;
    const y = H * 0.42;
    ctx.beginPath();
    if (side > 0) {
      ctx.moveTo(x + 8, y); ctx.lineTo(x - 4, y - 6); ctx.lineTo(x - 4, y + 6);
    } else {
      ctx.moveTo(x - 8, y); ctx.lineTo(x + 4, y - 6); ctx.lineTo(x + 4, y + 6);
    }
    ctx.closePath();
    ctx.fillStyle = '#0e7490';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '9px ui-monospace, Menlo, monospace';
    this._scrimText(ctx, `${p.distanceM}m`, Math.min(W - 22, Math.max(24, x)), y + 18, '#0c4a6e');
  }

  _drawSpots(ctx, W, H) {
    for (const s of this.data.spots) {
      const proj = this._project(s.bearingDeg, W);
      if (!proj) continue;
      const y = H * 0.56;
      const pulse = 0.6 + Math.sin(this.t * 3 + s.distanceM) * 0.25;
      ctx.save();
      ctx.translate(Math.round(proj.x), Math.round(y));
      ctx.rotate(Math.PI / 4);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(180,83,9,${pulse})`;
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.font = 'bold 10px ui-monospace, Menlo, monospace';
      this._scrimText(ctx, '차원 균열', proj.x, y + 24, '#92400e');
      ctx.font = '9px ui-monospace, Menlo, monospace';
      this._scrimText(ctx, `${s.distanceM}m · ${Math.round(s.bearingDeg)}°`, proj.x, y + 35, '#7c4a03');
    }
  }

  _drawScanSweep(ctx, W, H) {
    if (this.scanPulse <= 0) return;
    const p = 1 - this.scanPulse;
    const x = W * 0.06 + p * W * 0.88;
    const grad = ctx.createLinearGradient(x - 60, 0, x, 0);
    grad.addColorStop(0, 'rgba(8,145,178,0)');
    grad.addColorStop(1, `rgba(8,145,178,${0.28 * this.scanPulse})`);
    ctx.fillStyle = grad;
    ctx.fillRect(x - 60, 0, 60, H);
    ctx.fillStyle = `rgba(8,145,178,${0.5 * this.scanPulse})`;
    ctx.fillRect(x, 0, 2, H);
  }

  _drawRadar(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 140;
    const h = canvas.clientHeight || 80;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h - 6;
    const R = Math.min(w / 2, h) - 6;

    ctx.strokeStyle = 'rgba(14,116,144,0.4)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, (R * i) / 3, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
    ctx.stroke();

    /* 스윕 */
    const ang = -Math.PI + (this.t * 1.2) % Math.PI;
    const g = ctx.createLinearGradient(cx, cy, cx + Math.cos(ang) * R, cy + Math.sin(ang) * R);
    g.addColorStop(0, 'rgba(14,116,144,0.4)');
    g.addColorStop(1, 'rgba(14,116,144,0)');
    ctx.strokeStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R);
    ctx.stroke();

    const maxD = CONFIG.scouter.radarRadiusM;
    const plot = (bearingDeg, distanceM, color, size = 2) => {
      const rel = shortAngle(bearingDeg - this.heading) * RAD;
      const r = clamp(distanceM / maxD, 0, 1) * R;
      const x = cx + Math.sin(rel) * r;
      const y = cy - Math.cos(rel) * r;
      if (y > cy + 1) return;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
    };
    for (const s of this.data.spots) plot(s.bearingDeg, s.distanceM, 'rgba(180,83,9,0.95)', 3);
    for (const p of this.data.players) plot(p.bearingDeg, p.distanceM, 'rgba(8,145,178,0.95)', 2);
  }
}

function senserTickSafe(fn) {
  return typeof fn === 'function';
}
