/* =========================================================================
 * src/sim/skills.js — 스킬 (A4: game.js에서 분리)
 * -------------------------------------------------------------------------
 *  · 자동 시전 판정(_updateSkills) · 스킬 8종 효과(_castSkill) · ON/OFF(_toggleSkill)
 *  · 지속 장판(_updateClouds) · 예고 후 낙뢰(_updateStrikes)
 *  · game.js가 `Object.assign(Game.prototype, skillMethods)`로 붙여 쓴다.
 *    본문은 분리 전과 같은 코드이고 `this`는 Game 인스턴스를 가리킨다.
 *  · 피해는 combat.js의 _damageCircle/_damageArc/_damageEnemy를 그대로 호출한다.
 *  · 수치·쿨다운·MP 소모·판정 순서는 하나도 바꾸지 않았다.
 *  · dist2는 game.js와 같은 값이다. A6(코어 분리)에서 한 곳으로 합친다.
 * ========================================================================= */

import { PROGRESSION, CONFIG } from '../data/config.js';
import { SKILLS } from '../data/skills.js';

const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;

export const skillMethods = {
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
  },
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
  },
  _toggleSkill(index) {
    const p = this.player;
    if (!p || !p.skills[index]) return;
    const slot = p.skills[index];
    slot.enabled = !slot.enabled;
    this._buildSkillSlots();
    this._toast(`${SKILLS[slot.id].name.ko} ${slot.enabled ? 'ON' : 'OFF'}`, 'skill');
  },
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
  },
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
  },
};
