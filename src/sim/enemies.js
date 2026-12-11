/* =========================================================================
 * src/sim/enemies.js — 적 AI (A4: game.js에서 분리)
 * -------------------------------------------------------------------------
 *  · 추격 이동 · 넉백 감쇠 · 접촉 피해 · 보스 주기 파동
 *  · 비밀 스팟 마커의 접근 판정(_updateSecretMarkers)
 *  · game.js가 `Object.assign(Game.prototype, enemyMethods)`로 붙여 쓴다.
 *    본문은 분리 전과 같은 코드이고 `this`는 Game 인스턴스를 가리킨다.
 *  · 속도·피해·쿨다운·판정 순서는 하나도 바꾸지 않았다.
 * ========================================================================= */

import { CONFIG } from '../data/config.js';

export const enemyMethods = {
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
      e.hurtT = Math.max(0, (e.hurtT || 0) - dt);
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
    this._advanceDying(dt);
    this._separateEnemies();
    for (const e of this.enemies) if (!e.dead) this._clampStreet(e, e.r);
  },
  _updateSecretMarkers(dt) {
    for (const m of this.secretMarkers) {
      m.t += dt;
      if (!m.claiming && Math.hypot(this.player.x - m.x, this.player.y - m.y) < 46) {
        this._claimSpot(m);
      }
    }
  },
};
