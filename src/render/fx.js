/* =========================================================================
 * src/render/fx.js — 화면 연출 (A3: game.js에서 분리)
 * -------------------------------------------------------------------------
 *  · 이펙트 풀(effects cap 160) · 플로팅 텍스트(cap 90) · 그리기 순서 그대로
 *  · game.js가 `Object.assign(Game.prototype, fxMethods)`로 붙여 쓴다.
 *    본문은 분리 전과 같은 코드이고, `this`는 Game 인스턴스를 가리킨다.
 *  · clamp/lerp/rand/TAU는 game.js와 같은 값이다. A6(코어 분리)에서 한 곳으로 합친다.
 * ========================================================================= */

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);

export const fxMethods = {
  _effect(e) {
    this.effects.push(e);
    if (this.effects.length > 160) this.effects.splice(0, this.effects.length - 160);
  },
  _text(x, y, text, color, size = 12) {
    this.texts.push({ x, y, text, color, size, t: 0, dur: 0.7 });
    if (this.texts.length > 90) this.texts.shift();
  },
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
  },
  _sfxScan() {
    this._effect({ kind: 'ring', x: this.player ? this.player.x : 0, y: this.player ? this.player.y : 0, r0: 10, r1: 120, t: 0, dur: 0.5, color: '#0e7490' });
  },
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
  },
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
  },
};
