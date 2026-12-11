/* =========================================================================
 * src/sim/combat.js — 무기·투사체·피해 판정 (A4: game.js에서 분리)
 * -------------------------------------------------------------------------
 *  · 기본 공격 스탯 계산 · 조준 · 무기 4종 발사 · 투사체 이동/충돌
 *  · 피해 판정(_damageArc/_damageCircle/_damageEnemy/_killEnemy/_hurtPlayer)
 *  · game.js가 `Object.assign(Game.prototype, combatMethods)`로 붙여 쓴다.
 *    본문은 분리 전과 같은 코드이고 `this`는 Game 인스턴스를 가리킨다.
 *  · 수치·판정 순서·드롭 확률은 하나도 바꾸지 않았다.
 *  · RAD/lerp/rand/dist2/shortRad는 game.js와 같은 값이다.
 *    A6(코어 분리)에서 한 곳으로 합친다.
 * ========================================================================= */

import { CONFIG, PROGRESSION, DROPS } from '../data/config.js';
import { WEAPONS } from '../data/weapons.js';
import { SKILLS } from '../data/skills.js';
import { STREET } from '../core/street.js';

const RAD = Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
const shortRad = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const combatMethods = {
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
  },
  _nearestEnemy(maxDist = 1e9) {
    const p = this.player;
    let best = null;
    let bd = maxDist * maxDist;
    for (const e of this.enemies) {
      if (e.dead) continue;   // 쓰러지는 중인 몹은 조준하지 않는다
      const d = dist2(p.x, p.y, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  },
  _hasTargetInRange(range) {
    const p = this.player;
    const r = range * range;
    for (const e of this.enemies) {
      if (e.dead) continue;   // 쓰러지는 중인 몹은 표적으로 치지 않는다
      if (dist2(p.x, p.y, e.x, e.y) < r + e.r * e.r) return true;
    }
    return false;
  },
  _aimAngle() {
    const p = this.player;
    /* 마우스 조준은 기본 꺼짐(input.aimEnabled=false)이라 마우스 위치를 쓰지 않는다.
       나중에 옵션으로 되살릴 때만 아래 분기를 탄다. */
    if (this.input.aimEnabled && this.input.aim) {
      return Math.atan2(this.input.aim.y - this.viewH / 2, this.input.aim.x - this.viewW / 2);
    }
    /* 시선 = 이동 방향. 이동 중이면 그 방향을 시선으로 삼고(p.facing은 _step에서도
       같은 값으로 갱신된다), 이동하지 않으면 마지막 시선(p.facing)을 유지한다.
       명중 판정 자체는 바꾸지 않고, 각도만 시선 기준으로 돌려준다. */
    const v = this.input.vector();
    if (v.len > 0.1) p.facing = Math.atan2(v.y, v.x);
    return p.facing;
  },
  _performBasicAttack(stats) {
    const p = this.player;
    const w = WEAPONS[p.weaponId];
    /* 그림만 — 공격 한 번에 3프레임. 길이는 이 무기의 쿨다운과 같다.
       판정·쿨다운·피해는 손대지 않는다(stats는 읽기만 한다). */
    p.atkDur = Math.max(0.12, stats.cooldown);
    p.atkT = 0;
    const angle = this._aimAngle();
    p.facing = angle;
    let hits = 0;
    if (this.sound) this.sound.attack(p.weaponId);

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
      /* 넓은 호 궤적 — 배트 팔레트(보라) */
      this._effect({ kind: 'slash', style: 'bat', x: p.x, y: p.y, angle, arc: stats.arc * RAD, range: stats.range, t: 0, dur: 0.24, color: '#7c3aed', edge: '#c4b5fd' });
      /* 맞았으면 앞쪽에 작은 균열 */
      if (hits > 0) {
        this._effect({
          kind: 'crack',
          x: p.x + Math.cos(angle) * stats.range * 0.55,
          y: p.y + Math.sin(angle) * stats.range * 0.55,
          angle, t: 0, dur: 0.28, color: '#7c3aed', edge: '#c4b5fd',
        });
      }
      /* 화면 흔들림은 큰 피해(플레이어 피격)에만 쓴다 — 평타는 뺀다 */
      this._gainWeaponProf(1, hits);
      return;
    }

    if (w.id === 'pulse_knuckle') {
      for (let i = 0; i < stats.hits; i++) {
        const a = angle + rand(-0.12, 0.12);
        hits += this._damageArc(a, stats.arc, stats.range, stats.damage, 60, 0);
        /* 주먹 앞 짧은 충격파 링 — 너클 팔레트(분홍) */
        this._effect({ kind: 'pulse', x: p.x + Math.cos(a) * 30, y: p.y + Math.sin(a) * 30, angle: a, t: 0, dur: 0.14, color: '#db2777', edge: '#f9a8d4' });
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
    /* 부채꼴 참격 잔상 — 커터 팔레트(청록) */
    this._effect({ kind: 'slash', style: 'cutter', x: p.x, y: p.y, angle, arc: stats.arc * RAD, range: stats.range, t: 0, dur: 0.2, color: '#4fe3f2', edge: '#c6fbff' });
    if (stats.shockwave) {
      this._damageCircle(p.x, p.y, stats.range * 1.1, stats.damage * 0.45, 120);
      this._effect({ kind: 'ring', x: p.x, y: p.y, r0: 20, r1: stats.range * 1.1, t: 0, dur: 0.3, color: '#4fe3f2' });
    }
    if (stats.hits > 1) {
      this._pendingSlashes = this._pendingSlashes || [];
      this._pendingSlashes.push({ t: 0.1, angle, arc: stats.arc, range: stats.range, damage: stats.damage * 0.8 });
    }
    this._gainWeaponProf(1, hits);
  },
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
  },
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
  },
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
  },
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
    /* 그림만 — 피격 1프레임을 0.13초 보여 준다. 무적 시간(0.65초)과는 무관. */
    p.hurtT = 0.13;
    if (fromX != null) {
      const a = Math.atan2(p.y - fromY, p.x - fromX);
      p.kvx = (p.kvx || 0) + Math.cos(a) * STREET.hitKnockback;
      p.kvy = (p.kvy || 0) + Math.sin(a) * STREET.hitKnockback;
    }
    this.shake = Math.min(10, this.shake + 3);
    this.flash = 1;
    if (this.sound) this.sound.playerHit();
    this._effect({ kind: 'ring', x: p.x, y: p.y, r0: 18, r1: 46, t: 0, dur: 0.25, color: '#dc2626' });
    this._text(p.x, p.y - 30, `-${Math.round(dmg)}`, '#d61f3d');
    if (p.hp <= 0) this._onDeath();
  },
  _damageEnemy(e, amount, { knockback = 0, angle = 0, stun = 0 } = {}) {
    if (e.dead) return;
    e.hp -= amount;
    e.hitFlash = 0.1;
    /* 그림만 — 피격 1프레임을 0.1초 보여 준다 */
    e.hurtT = 0.1;
    this.stats.damageDealt += amount;
    if (knockback) {
      e.kvx += Math.cos(angle) * knockback;
      e.kvy += Math.sin(angle) * knockback;
    }
    if (stun) e.slowPct = Math.max(e.slowPct, 0.9), e.slowTimer = Math.max(e.slowTimer, stun);
    this._text(e.x + rand(-6, 6), e.y - e.r - 4, `${Math.round(amount)}`, e.elite ? '#92400e' : '#1b2330', e.elite ? 15 : 12);
    if (this.sound) this.sound.mobHit();
    if (e.hp <= 0) this._killEnemy(e);
  },
  _killEnemy(e) {
    if (this.sound) this.sound.mobDie();
    e.dead = true;
    /* 그림만 — 사망 3프레임을 재생한 뒤 목록에서 빠진다.
       드롭·보상은 지금처럼 죽는 순간 바로 나온다. */
    e.dyingT = 0;
    e.deathDur = e.boss ? 0.8 : 0.35;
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
  },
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
  },
};
