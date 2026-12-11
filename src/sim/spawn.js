/* =========================================================================
 * src/sim/spawn.js — 스포너 (A4: game.js에서 분리)
 * -------------------------------------------------------------------------
 *  · 초기 10마리 · 시간 구간별 종류 추첨(ENEMY_SCHEDULE) · 일반/엘리트/보스 타이머
 *  · game.js가 `Object.assign(Game.prototype, spawnMethods)`로 붙여 쓴다.
 *    본문은 분리 전과 같은 코드이고 `this`는 Game 인스턴스를 가리킨다.
 *  · 수치·확률·주기는 하나도 바꾸지 않았다. CONFIG.spawn 값을 그대로 읽는다.
 *  · rand/TAU는 game.js와 같은 값이다. A6(코어 분리)에서 한 곳으로 합친다.
 * ========================================================================= */

import { CONFIG } from '../data/config.js';
import { ENEMY_TYPES, ENEMY_SCHEDULE } from '../data/enemies.js';
import { STREET } from '../core/street.js';
import { BLOCK, VIEW_BACK_BLOCKS, VIEW_FRONT_BLOCKS } from '../render/camera.js';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);

export const spawnMethods = {
  _spawnInitialWave() {
    for (let i = 0; i < 10; i++) {
      this._spawnEnemy(i % 3 === 0 ? 'noise_drone' : 'glitch_slime');
    }
  },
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
  },
  _spawnEnemy(typeId, opts = {}) {
    const def = ENEMY_TYPES[typeId];
    if (!def) return null;
    /* 쓰러지는 중인 몹은 세지 않는다 — 사망 그림이 스폰 상한을 잡아먹으면
       살아 있는 몹 수가 줄어 밸런스가 바뀐다. */
    let alive = 0;
    for (const e of this.enemies) if (!e.dead) alive++;
    if (alive >= CONFIG.spawn.maxEnemies) return null;
    const p = this.player;
    const t = this.state.t;
    const hpMul = 1 + t / 40;
    const dmgMul = 1 + (t / 180) * 0.5;
    const ring = opts.ring || rand(CONFIG.spawn.ringMin, CONFIG.spawn.ringMax);
    const angle = opts.angle != null ? opts.angle : rand(0, TAU);
    /* 스폰 지점이 벽 밖이면 y축으로 반사한다 — 링 거리를 유지해
       플레이어 코앞에 튀어나오지 않게 한다. */
    const lim = STREET.wallX - (def.radius || 0);
    let sx = p.x + Math.cos(angle) * ring;
    let sy = p.y + Math.sin(angle) * ring;
    if (sx > lim || sx < -lim) {
      const a2 = Math.PI - angle;
      sx = p.x + Math.cos(a2) * ring;
      sy = p.y + Math.sin(a2) * ring;
      if (sx > lim) sx = lim;
      else if (sx < -lim) sx = -lim;
    }
    /* 깊이 창(앞 1블록·뒤 2블록) 밖에서 태어나면 화면에 안 보인다.
       같은 링 거리를 유지한 채 플레이어 뒤쪽으로 접어 창 안에 넣는다. */
    const r0 = def.radius || 0;
    const frontY = p.y + VIEW_FRONT_BLOCKS * BLOCK - r0;
    const backY = p.y - VIEW_BACK_BLOCKS * BLOCK + r0;
    if (sy > frontY) sy = p.y - (sy - p.y);
    if (sy < backY) sy = backY;
    const e = {
      id: ++this._enemyId,
      typeId,
      x: sx,
      y: sy,
      hp: def.hp * hpMul * (def.boss ? 1.4 : def.elite ? 2.2 : 1),
      maxHp: def.hp * hpMul * (def.boss ? 1.4 : def.elite ? 2.2 : 1),
      speed: def.speed,
      damage: def.damage * dmgMul,
      r: def.radius,
      xp: def.xp,
      sprite: def.sprite,
      elite: !!def.elite,
      boss: !!def.boss,
      touchCd: rand(0, 0.5),
      hitFlash: 0,
      /* 그림 타이머 — 판정과 무관 */
      hurtT: 0, dyingT: 0, deathDur: 0,
      slowPct: 0,
      slowTimer: 0,
      kvx: 0,
      kvy: 0,
      pulseTimer: 5,
      dead: false,
      bob: rand(0, TAU),
    };
    this.enemies.push(e);
    return e;
  },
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
        /* 흔들림 대신 카메라가 5% 멀어진다(src/render/cameraRig.js) */
      }
    }
  },
};
