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
  /* 가짜 3D: 이펙트도 월드 좌표를 눕힌 지면에 투영한다 (src/render/camera.js) */
  _drawEffects(ctx, W, H, view) {
    for (const e of this.effects) {
      const k = clamp(e.t / e.dur, 0, 1);
      const wx = e.x != null ? e.x : 0;
      const wy = e.y != null ? e.y : 0;
      const s = view.scale(wy);
      const x = view.px(wx, wy);
      const y = view.py(wy);
      if (e.kind === 'ring') {
        const r = lerp(e.r0, e.r1, k) * s;
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = 1 - k;
        ctx.lineWidth = 3 * (1 - k) + 1;
        ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, 0, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (e.kind === 'slash') {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(e.angle);
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = 1 - k;
        ctx.lineWidth = 6 * (1 - k) + 1;
        ctx.beginPath();
        ctx.arc(0, 0, e.range * 0.72 * s, -e.arc / 2, e.arc / 2);
        ctx.stroke();
        ctx.restore();
        ctx.globalAlpha = 1;
      } else if (e.kind === 'jab') {
        ctx.fillStyle = e.color;
        ctx.globalAlpha = 1 - k;
        const sz = (6 * (1 - k) + 2) * s;
        ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
        ctx.globalAlpha = 1;
      } else if (e.kind === 'muzzle') {
        ctx.fillStyle = e.color;
        ctx.globalAlpha = 1 - k;
        ctx.fillRect(x - 3 * s, y - 3 * s, 6 * s, 6 * s);
        ctx.globalAlpha = 1;
      } else if (e.kind === 'burst') {
        const r = lerp(e.r0, e.r1, k) * s;
        ctx.fillStyle = e.color;
        ctx.globalAlpha = (1 - k) * 0.35;
        ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      } else if (e.kind === 'spark') {
        ctx.fillStyle = e.color;
        ctx.globalAlpha = 1 - k;
        ctx.fillRect(x - 2 * s, y - 2 * s, 4 * s, 4 * s);
        ctx.globalAlpha = 1;
      } else if (e.kind === 'bolt') {
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = 1 - k;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const x1 = view.px(e.x1, e.y1);
        const y1 = view.py(e.y1);
        const x2 = view.px(e.x2, e.y2);
        const y2 = view.py(e.y2);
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
        ctx.moveTo(view.px(e.x1, e.y1), view.py(e.y1));
        ctx.lineTo(view.px(e.x2, e.y2), view.py(e.y2));
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (e.kind === 'strike') {
        const r = lerp(e.r0, e.r1, k) * s;
        ctx.fillStyle = e.color;
        ctx.globalAlpha = (1 - k) * 0.5;
        ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, 0, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  },
  _drawTexts(ctx, W, H, view) {
    for (const t of this.texts) {
      const p = t.t / t.dur;
      const s = view.scale(t.y);
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = t.color;
      ctx.font = `bold ${Math.max(8, Math.round(t.size * s))}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(t.text, view.px(t.x, t.y), view.py(t.y));
      ctx.globalAlpha = 1;
    }
  },
};
