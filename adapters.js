/* =========================================================================
 * adapters.js — 백엔드 연동 어댑터 (박종봉 님 측 Supabase 계약 1:1)
 * -------------------------------------------------------------------------
 *  · 클라이언트는 비밀 스팟의 '좌표'를 절대 받지 않습니다.
 *    서버가 거리(m)/방위(deg)만 판정해 내려주고, 클라이언트는 그 값으로만
 *    마커를 배치합니다. (spotToken은 불투명 토큰)
 *  · RealtimeScouterAdapter 는 내 프레즌스를 송신(syncMyPresence)하고
 *    주변 플레이어 배열을 수신(onNearbyPlayers)합니다.
 *  · 프로토타입에서는 MockAdapter 가 동일 스키마로 응답합니다.
 * ========================================================================= */

/* 프로토타입 기준 좌표(서울시청 앞). 실제 서비스에서는 서버가 세션 기준점을 관리. */
export const DEMO_ORIGIN = { lat: 37.56632, lng: 126.97795 };

const EARTH_R = 6371000;
const RAD = Math.PI / 180;

export function haversineMeters(a, b) {
  const dLat = (b.lat - a.lat) * RAD;
  const dLng = (b.lng - a.lng) * RAD;
  const s = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function bearingDegrees(from, to) {
  const y = Math.sin((to.lng - from.lng) * RAD) * Math.cos(to.lat * RAD);
  const x = Math.cos(from.lat * RAD) * Math.sin(to.lat * RAD) -
    Math.sin(from.lat * RAD) * Math.cos(to.lat * RAD) * Math.cos((to.lng - from.lng) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

export function offsetLatLng(origin, northM, eastM) {
  const dLat = northM / 111320;
  const dLng = eastM / (111320 * Math.cos(origin.lat * RAD));
  return { lat: origin.lat + dLat, lng: origin.lng + dLng };
}

export function createPlayerId() {
  const KEY = 'parallelCity.playerId';
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved;
  } catch (e) { /* private mode */ }
  const id = 'anon_' + Array.from({ length: 10 }, () =>
    '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
  try { localStorage.setItem(KEY, id); } catch (e) { /* ignore */ }
  return id;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);
const round1 = (v) => Math.round(v * 10) / 10;

/* =========================================================================
 * MockAdapter — 실제 서버와 '완전히 같은' 응답 스키마의 시뮬레이터
 * ========================================================================= */
export class MockAdapter {
  constructor({ origin = DEMO_ORIGIN, latency = [70, 160] } = {}) {
    this.origin = { ...origin };
    this.latency = latency;
    this.startedAt = Date.now();
    this.lastCheckAt = 0;

    /* 서버 내부에만 존재하는 좌표. 클라이언트 응답에는 절대 포함되지 않는다. */
    this._spots = [
      { token: 'st_7b21a9c4', source: 'opendesign', east: 26, north: 18, revealM: 45, itemId: 'skill_chip_01' },
      { token: 'st_c40e18fd', source: 'festival', east: -58, north: 64, revealM: 50, itemId: 'relic_edge' },
      { token: 'st_1ae93b70', source: 'opendesign', east: 122, north: -88, revealM: 45, itemId: 'skill_chip_02' },
      { token: 'st_88f2d6b1', source: 'festival', east: -148, north: -126, revealM: 60, itemId: 'awakening_scroll' },
      { token: 'st_3d5c0e92', source: 'opendesign', east: 216, north: 62, revealM: 45, itemId: 'relic_heart' },
      { token: 'st_b91d47ae', source: 'festival', east: 64, north: -196, revealM: 55, itemId: 'relic_lens' },
    ].map((s) => ({
      ...s,
      claimed: false,
      coords: offsetLatLng(this.origin, s.north, s.east),
    }));

    /* 주변 플레이어 프레즌스(서버가 아는 위치). 일부는 시간이 지나야 등장. */
    this._players = [
      { playerId: 'anon_2f81c0d3a4', label: 'urban_wanderer', level: 12, weaponId: 'pulse_knuckle', skillCount: 3, isAwakened: true, avatarPreset: 'brawler_04', east: 34, north: -30, spawnAfter: 0 },
      { playerId: 'anon_95b7e1c208', label: 'maple_walker', level: 7, weaponId: 'signal_bow', skillCount: 1, isAwakened: false, avatarPreset: 'ranger_02', east: -52, north: 44, spawnAfter: 0 },
      { playerId: 'anon_6c03aa74b9', label: 'hanul_arc', level: 21, weaponId: 'arc_bat', skillCount: 5, isAwakened: true, avatarPreset: 'arcanist_03', east: 98, north: 92, spawnAfter: 18 },
      { playerId: 'anon_e14d9207c5', label: 'seoulite.exe', level: 4, weaponId: 'neon_cutter', skillCount: 0, isAwakened: false, avatarPreset: 'wanderer_01', east: -112, north: -74, spawnAfter: 40 },
    ];
  }

  _nowSec() { return (Date.now() - this.startedAt) / 1000; }

  _itemDrop(itemId, isFirstDiscovery) {
    const table = {
      awakening_scroll: { kind: 'awakening', name: '숨겨진 각성 두루마리' },
      skill_chip_01: { kind: 'skillbook', name: '봉인된 스킬 칩' },
      skill_chip_02: { kind: 'skillbook', name: '균열의 스킬 칩' },
      relic_edge: { kind: 'relic', name: '균열의 검날' },
      relic_boots: { kind: 'relic', name: '질풍의 부스터' },
      relic_heart: { kind: 'relic', name: '심장석 코어' },
      relic_lens: { kind: 'relic', name: '탐색 렌즈' },
    }[itemId] || { kind: 'relic', name: '정체불명의 유물' };
    return {
      itemId,
      kind: table.kind,
      rarity: 'secret',
      name: table.name,
      isFirstDiscovery,
    };
  }

  /* ---- 1) 비밀 장소 스팟 판정 ------------------------------------------
   * input : { playerId, lat, lng, accuracy }
   * output: { nearbySpots: [...], radarHint: { hasUnclaimedWithin500m } }
   * ------------------------------------------------------------------- */
  async checkSecretSpots({ lat, lng } = {}) {
    const now = Date.now();
    if (now - this.lastCheckAt < 1200) {
      /* 서버 레이트리밋(권장 1.5s). 클라이언트는 다음 폴링에서 재시도. */
      return { nearbySpots: [], radarHint: { hasUnclaimedWithin500m: false }, _rateLimited: true };
    }
    this.lastCheckAt = now;
    await sleep(rnd(this.latency[0], this.latency[1]));

    const me = { lat, lng };
    const nearbySpots = [];
    let hasUnclaimedWithin500m = false;

    for (const s of this._spots) {
      const d = haversineMeters(me, s.coords);
      if (!s.claimed && d <= 500) hasUnclaimedWithin500m = true;
      if (s.claimed || d > s.revealM) continue;
      nearbySpots.push({
        spotToken: s.token,
        source: s.source,                       // 'opendesign' | 'festival'
        distanceM: Math.round(d),
        bearingDeg: Math.round(bearingDegrees(me, s.coords)),
        itemDrop: this._itemDrop(s.itemId, !s.claimed),
      });
    }

    return { nearbySpots, radarHint: { hasUnclaimedWithin500m } };
  }

  /* ---- 2) 스팟 획득(제안 확장) ----------------------------------------
   * check 응답에는 좌표가 없으므로, 획득 시점에 서버가 한 번 더 거리 검증.
   * ------------------------------------------------------------------- */
  async claimSecretSpot({ spotToken, lat, lng } = {}) {
    await sleep(rnd(this.latency[0], this.latency[1]));
    const spot = this._spots.find((s) => s.token === spotToken);
    if (!spot) return { ok: false, code: 'SPOT_NOT_FOUND' };
    if (spot.claimed) return { ok: false, code: 'ALREADY_CLAIMED' };
    const d = haversineMeters({ lat, lng }, spot.coords);
    if (d > spot.revealM + 25) return { ok: false, code: 'TOO_FAR', distanceM: Math.round(d) };
    spot.claimed = true;
    return {
      ok: true,
      spotToken,
      itemDrop: this._itemDrop(spot.itemId, true),
      claimedAt: new Date().toISOString(),
    };
  }

  /* ---- 3) 주변 플레이어 프레즌스 --------------------------------------
   * syncMyPresence: 내 상태 송신 (응답은 확인용)
   * getNearbyPlayers: 주변 플레이어 '배열' 수신
   * ------------------------------------------------------------------- */
  async syncMyPresence(presence = {}) {
    this.lastPresence = { ...presence, updatedAt: new Date().toISOString() };
    await sleep(rnd(20, 50));
    return { ok: true, serverTime: new Date().toISOString() };
  }

  async getNearbyPlayers({ lat, lng } = {}) {
    await sleep(rnd(this.latency[0], this.latency[1]));
    const t = this._nowSec();
    const me = { lat, lng };
    const out = [];
    for (const p of this._players) {
      if (t < p.spawnAfter) continue;
      /* 서버가 아는 위치: 기준점 주변을 천천히 배회 */
      const wob = t * 0.05 + p.east * 0.01;
      const east = p.east + Math.cos(wob) * 6;
      const north = p.north + Math.sin(wob * 1.3) * 6;
      const coords = offsetLatLng(this.origin, north, east);
      const distanceM = haversineMeters(me, coords);
      if (distanceM > 500) continue;
      out.push({
        playerId: p.playerId,
        lat: Number(coords.lat.toFixed(6)),
        lng: Number(coords.lng.toFixed(6)),
        distanceM: Math.round(distanceM),
        bearingDeg: Math.round(bearingDegrees(me, coords)),
        level: p.level,
        weaponId: p.weaponId,
        skillCount: p.skillCount,
        isAwakened: p.isAwakened,
        avatarPreset: p.avatarPreset,
      });
    }
    out.sort((a, b) => a.distanceM - b.distanceM);
    return out;
  }

  /* ---- 4) 진행도 저장(프로토타입: 로컬) ------------------------------- */
  async syncProgress(payload = {}) {
    await sleep(30);
    try {
      localStorage.setItem('parallelCity.progress', JSON.stringify({ payload, savedAt: Date.now() }));
    } catch (e) { /* ignore quota */ }
    return { ok: true, savedAt: new Date().toISOString() };
  }
}

/* =========================================================================
 * 공통 HTTP 전송부 — Supabase RPC 기준. 실패 시 MockAdapter로 폴백.
 * ========================================================================= */
class HttpTransport {
  constructor({ baseUrl, apiKey = '', timeoutMs = 4500, endpoints = {} }) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.apiKey = apiKey;
    this.timeoutMs = timeoutMs;
    this.endpoints = endpoints;
    this.lastTransport = 'http';
    this.lastError = null;
  }

  async post(path, body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.apiKey ? { apikey: this.apiKey, Authorization: `Bearer ${this.apiKey}` } : {}),
        },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.lastTransport = 'http';
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }
}

/* =========================================================================
 * SecretSpotAdapter — 비밀 장소 판정 (좌표 비노출)
 * ========================================================================= */
export class SecretSpotAdapter {
  constructor({ baseUrl = '', apiKey = '', playerId, mock = null, allowMockFallback = true, timeoutMs = 4500 } = {}) {
    this.playerId = playerId || createPlayerId();
    this.mock = mock || new MockAdapter();
    this.allowMockFallback = allowMockFallback;
    this.lastTransport = 'mock';
    this.lastError = null;
    this.http = baseUrl ? new HttpTransport({
      baseUrl, apiKey, timeoutMs,
      endpoints: {},
    }) : null;
  }

  async _call(fnName, path, payload) {
    if (this.http) {
      try {
        return await this.http.post(path, payload);
      } catch (err) {
        this.lastError = String(err && err.message || err);
        if (!this.allowMockFallback) throw err;
        this.lastTransport = 'fallback';
        return await this.mock[fnName](payload);
      }
    }
    this.lastTransport = 'mock';
    return await this.mock[fnName](payload);
  }

  /* 박종봉 님 측 계약: input { playerId, lat, lng, accuracy } */
  async checkSecretSpots({ lat, lng, accuracy = 20 } = {}) {
    const payload = { playerId: this.playerId, lat, lng, accuracy };
    return this._call('checkSecretSpots', '/rpc/check_secret_spots', payload);
  }

  /* 제안 확장(서버 확인 필요): 획득 확정 */
  async claimSecretSpot({ spotToken, lat, lng }) {
    const payload = { playerId: this.playerId, spotToken, lat, lng };
    return this._call('claimSecretSpot', '/rpc/claim_secret_spot', payload);
  }

  async syncProgress(state) {
    const payload = { playerId: this.playerId, state, clientTs: new Date().toISOString() };
    return this._call('syncProgress', '/rpc/sync_progress', payload);
  }
}

/* =========================================================================
 * RealtimeScouterAdapter — 내 프레즌스 송신 / 주변 플레이어 수신
 * -------------------------------------------------------------------------
 *  syncMyPresence({ playerId, lat, lng, headingDeg, level, weaponId,
 *                   skillCount, isAwakened })
 *  onNearbyPlayers(cb) → cb([ { playerId, lat, lng, distanceM, bearingDeg,
 *                   level, weaponId, skillCount, isAwakened, avatarPreset } ])
 * ========================================================================= */
export class RealtimeScouterAdapter {
  constructor({ baseUrl = '', apiKey = '', playerId, mock = null, allowMockFallback = true, intervalMs = 3000, timeoutMs = 4500 } = {}) {
    this.playerId = playerId || createPlayerId();
    this.mock = mock || new MockAdapter();
    this.allowMockFallback = allowMockFallback;
    this.intervalMs = intervalMs;
    this.listeners = [];
    this.running = false;
    this.timer = null;
    this.lastTransport = 'mock';
    this.lastError = null;
    this.lastPlayers = [];
    this.http = baseUrl ? new HttpTransport({ baseUrl, apiKey, timeoutMs }) : null;
    this.getPresence = null;
    /* 옵트인(opt-in) — 기본은 스텔스(비공개). true일 때만 프레즌스를 송신한다. */
    this.presenceSharing = false;
    this.lastSharedAt = null;
  }

  /* 주변 노출 동의 토글. 끄면 다음 폴링부터 syncMyPresence를 보내지 않는다. */
  setPresenceSharing(on) {
    this.presenceSharing = !!on;
    if (!on) this.lastSharedAt = null;
    return this.presenceSharing;
  }

  /* 스텔스일 때는 존재·정밀 위치를 보내지 않는다. 스캔 질의용 좌표만 거칠게 만든다. */
  _coarse(v) {
    if (typeof v !== 'number' || Number.isNaN(v)) return null;
    return Number(v.toFixed(3));
  }

  onNearbyPlayers(cb) {
    this.listeners.push(cb);
    return () => { this.listeners = this.listeners.filter((f) => f !== cb); };
  }

  _emit(players) {
    this.lastPlayers = players;
    for (const cb of this.listeners) {
      try { cb(players); } catch (e) { console.warn('[scouter] listener error', e); }
    }
  }

  async syncMyPresence(presence) {
    const payload = { ...presence, playerId: presence.playerId || this.playerId };
    if (this.http) {
      try {
        return await this.http.post('/rpc/sync_presence', payload);
      } catch (err) {
        this.lastError = String(err && err.message || err);
        return this.mock.syncMyPresence(payload);
      }
    }
    return this.mock.syncMyPresence(payload);
  }

  async pollOnce() {
    const p = this.getPresence ? this.getPresence() : null;
    /* 옵트인 ON일 때만 내 위치·존재(프레즌스)를 서버로 보낸다. */
    if (p && this.presenceSharing) {
      this.lastSharedAt = new Date().toISOString();
      this.syncMyPresence(p).catch(() => {});
    }
    let players = [];
    /* 스캔 질의 좌표: 공유 ON이면 정밀도 그대로, 스텔스면 약 100m 격자로 거칠게. */
    const queryLat = p ? (this.presenceSharing ? p.lat : this._coarse(p.lat)) : null;
    const queryLng = p ? (this.presenceSharing ? p.lng : this._coarse(p.lng)) : null;
    if (this.http) {
      try {
        players = await this.http.post('/rpc/nearby_players', {
          playerId: this.playerId,
          lat: queryLat,
          lng: queryLng,
          radiusM: 500,
          presenceShared: this.presenceSharing,
        });
        this.lastTransport = 'http';
      } catch (err) {
        this.lastError = String(err && err.message || err);
        this.lastTransport = 'fallback';
        players = await this.mock.getNearbyPlayers({ lat: queryLat, lng: queryLng });
      }
    } else {
      this.lastTransport = 'mock';
      players = await this.mock.getNearbyPlayers({ lat: queryLat, lng: queryLng });
    }
    if (!Array.isArray(players)) players = [];
    this._emit(players);
    return players;
  }

  start(getPresence) {
    this.getPresence = getPresence;
    if (this.running) return;
    this.running = true;
    this.pollOnce().catch(() => {});
    this.timer = setInterval(() => {
      this.pollOnce().catch(() => {});
    }, this.intervalMs);
  }

  stop() {
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
