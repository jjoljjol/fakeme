/* =========================================================================
 * src/sim/pickups.js — 드롭·XP·성장 (A4: game.js에서 분리)
 * -------------------------------------------------------------------------
 *  · XP 젬·회복/배터리 픽업·스킬북/각성/유물 드롭 생성과 획득
 *  · 자석 판정(_updatePickups) · XP 곡선(_gainXp) · 레벨업(_levelUp)
 *  · game.js가 `Object.assign(Game.prototype, pickupMethods)`로 붙여 쓴다.
 *    본문은 분리 전과 같은 코드이고 `this`는 Game 인스턴스를 가리킨다.
 *  · 드롭 확률·XP 곡선·레벨업 판정은 하나도 바꾸지 않았다.
 *  · TAU/rand/pick/lerp는 game.js와 같은 값이다. A6(코어 분리)에서 한 곳으로 합친다.
 * ========================================================================= */

import { CONFIG, PROGRESSION, AWAKENING, RELICS } from '../data/config.js';
import { WEAPONS } from '../data/weapons.js';
import { SKILLS, SKILL_ORDER } from '../data/skills.js';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const lerp = (a, b, t) => a + (b - a) * t;

export const pickupMethods = {
  _spawnGem(x, y, value) {
    this.gems.push({ x, y, value, vx: rand(-30, 30), vy: rand(-30, 30), t: rand(0, TAU) });
  },
  _spawnPickup(x, y, kind) {
    this.pickups.push({ x, y, kind, t: 0, bob: rand(0, TAU) });
  },
  _spawnDrop(x, y, kind) {
    this.pickups.push({ x, y, kind, t: 0, bob: rand(0, TAU), big: true, life: 999 });
    if (kind === 'awakening') this._banner('각성의 파편 감지', '스킬 슬롯이 3 → 5로 확장됩니다.', 2600);
  },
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
  },
  _collectPickup(item) {
    if (this.sound) this.sound.pickup();
    const p = this.player;
    if (item.kind === 'hp') {
      p.hp = Math.min(p.maxHp, p.hp + 25);
      this._toast('회복 캔 +25 HP', 'heal');
      /* 같은 획득 흐름에 외형 아이템을 얹는다 — 고정 순서로 다른 부위를 준다.
         1번째=head·빨간 비니, 2번째=body·초록 재킷, 3번째=feet·노랑 신발,
         4번째부터는 head로 돌아가 이미 같은 아이템이라 중복 작업 없이 그대로 둔다. */
      p.cosmeticCount = (p.cosmeticCount || 0) + 1;
      const seq = [
        ['head', 'red_beanie'],
        ['body', 'green_jacket'],
        ['feet', 'yellow_shoes'],
      ];
      const [slot, id] = seq[Math.min(p.cosmeticCount - 1, seq.length - 1) === 2 ? 2 : (p.cosmeticCount - 1) % 3];
      this._grantCosmetic(slot, id);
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
  },
  _gainXp(value) {
    const p = this.player;
    p.xp += value;
    while (p.xp >= p.xpNext) {
      p.xp -= p.xpNext;
      this._levelUp();
    }
  },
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
    if (this.sound) this.sound.levelUp();
    this._buildSkillSlots();
  },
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
  },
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
      this._buildSkillSlots();
      this._toast('평행세계의 힘이 깨어났습니다', 'lens', 3200);
    } else {
      p.stats.damageMul += 0.05;
      this._toast('중복 각성 — 기본 공격 피해 +5%', 'prof');
    }
  },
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
  },
};
