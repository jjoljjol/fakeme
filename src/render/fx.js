/* =========================================================================
 * src/render/fx.js — 화면 연출 (A3: game.js에서 분리)
 * -------------------------------------------------------------------------
 *  · 이펙트 풀(effects cap 160) · 플로팅 텍스트(cap 90) · 그리기 순서 그대로
 *  · game.js가 `Object.assign(Game.prototype, fxMethods)`로 붙여 쓴다.
 *    본문은 분리 전과 같은 코드이고, `this`는 Game 인스턴스를 가리킨다.
 *  · clamp/lerp/rand/TAU는 game.js와 같은 값이다. A6(코어 분리)에서 한 곳으로 합친다.
 * ========================================================================= */

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);

/* 짧게 사라지는 연출의 동시 표시 상한 — 넘으면 가장 오래된 것부터 뺀다.
   fps가 떨어지지 않게 하는 안전장치다. */
const EFFECT_CAP = { slash: 20, crack: 12, pulse: 16, jab: 16, muzzle: 12 };

export const fxMethods = {
  _effect(e) {
    this.effects.push(e);
    const cap = EFFECT_CAP[e.kind];
    if (cap) {
      let n = 0;
      for (const x of this.effects) if (x.kind === e.kind) n++;
      if (n > cap) {
        const i = this.effects.findIndex((x) => x.kind === e.kind);
        if (i >= 0) this.effects.splice(i, 1);
      }
    }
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
          this._effect({ kind: 'slash', style: 'cutter', x: this.player.x, y: this.player.y, angle: s.angle, arc: s.arc * RAD, range: s.range, t: 0, dur: 0.18, color: '#4fe3f2', edge: '#c6fbff' });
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
    /* 지면에 눕힌 원호 — 월드 좌표로 점을 찍고 createView()로 투영한다.
       그래서 위아래로는 짧고 좌우로는 긴 타원이 된다(벽에 붙은 정원이 아니다). */
    const proj = (wx, wy) => [view.px(wx, wy), view.py(wy)];
    const arcPath = (cx, cy, r, a0, a1, n) => {
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const a = a0 + (a1 - a0) * (i / n);
        const p = proj(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        if (i === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      }
    };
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
        /* 무기별 참격 궤적 — 월드 원호를 투영해 지면에 눕힌다.
           반지름은 range의 0.72~1.0이라 캐릭터를 가리지 않는다. */
        const rW = e.range * 0.72;
        const half = e.arc / 2;
        const fade = 1 - k;
        const N = 14;
        if (e.style === 'bat') {
          ctx.strokeStyle = e.color;
          ctx.globalAlpha = 0.42 * fade;
          ctx.lineWidth = (16 * fade + 3) * s;
          arcPath(wx, wy, rW * 0.88, e.angle - half, e.angle + half, N); ctx.stroke();
          ctx.globalAlpha = 0.9 * fade;
          ctx.strokeStyle = e.edge;
          ctx.lineWidth = Math.max(1.5, 3 * fade * s);
          arcPath(wx, wy, rW * 1.02, e.angle - half * 0.94, e.angle + half * 0.94, N); ctx.stroke();
        } else {
          ctx.strokeStyle = e.color;
          ctx.globalAlpha = 0.55 * fade;
          ctx.lineWidth = (16 * fade + 3) * s;
          arcPath(wx, wy, rW * 0.78, e.angle - half, e.angle + half, N); ctx.stroke();
          ctx.globalAlpha = 1 * fade;
          ctx.strokeStyle = e.edge;
          ctx.lineWidth = Math.max(1.5, 3 * fade * s);
          arcPath(wx, wy, rW, e.angle - half, e.angle + half, N); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (e.kind === 'crack') {
        /* 배트 충격 — 바닥에 갈라진 금 (월드 좌표 → 투영) */
        const fade = 1 - k;
        const len = 10 + 12 * k;
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = 0.8 * fade;
        ctx.lineWidth = Math.max(1, 2 * fade * s);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + 0.4;
          const p1 = proj(wx + Math.cos(a) * len * 0.55, wy + Math.sin(a) * len * 0.55);
          const p2 = proj(wx + Math.cos(a + 0.35) * len, wy + Math.sin(a + 0.35) * len);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(p1[0], p1[1]);
          ctx.lineTo(p2[0], p2[1]);
          ctx.stroke();
        }
        ctx.strokeStyle = e.edge;
        ctx.globalAlpha = 0.9 * fade;
        ctx.lineWidth = Math.max(1, 1.6 * s);
        arcPath(wx, wy, 5 * (1 - k * 0.5), 0, TAU, 12); ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (e.kind === 'pulse') {
        /* 너클 — 주먹 앞 짧은 충격파 링 (지면에 눕힌 원) */
        const fade = 1 - k;
        const rW = lerp(6, 26, k);
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = 0.9 * fade;
        ctx.lineWidth = Math.max(1.5, 3 * fade * s);
        arcPath(wx, wy, rW, 0, TAU, 16); ctx.stroke();
        ctx.strokeStyle = e.edge;
        ctx.globalAlpha = 0.7 * fade;
        ctx.lineWidth = Math.max(1, 1.6 * s);
        arcPath(wx, wy, rW * 0.6, 0, TAU, 12); ctx.stroke();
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
      const px = Math.max(9, Math.round((Math.max(9, Math.round(t.size * s)) / 9)) * 9);
      const x = Math.round(view.px(t.x, t.y));
      const y = Math.round(view.py(t.y));
      ctx.globalAlpha = 1 - p;
      ctx.font = `${px}px 'Galmuri9', 'Galmuri11', monospace`;
      ctx.textAlign = 'center';
      /* 1px 어두운 외곽선 + 1px 아래 그림자 (#1b2330 계열) */
      ctx.fillStyle = '#1b2330';
      ctx.fillText(t.text, x, y + 1);
      ctx.fillText(t.text, x + 1, y);
      ctx.fillText(t.text, x, y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, x, y);
      ctx.globalAlpha = 1;
    }
  },
};
