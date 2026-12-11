/* =========================================================================
 * src/core/input.js — 입력 (A2: game.js에서 분리)
 * -------------------------------------------------------------------------
 *  · 키보드(WASD/방향키) + 터치 조이스틱(포인터 캡처) + 마우스 조준
 *  · 인터페이스는 분리 전과 동일: vector() → {x, y, len}, reset(), joy, aim
 *  · 이동 벡터만 만든다. 게임 규칙은 알지 못한다(의존성 없음).
 * ========================================================================= */

export class Input {
  constructor(el) {
    this.el = el;
    this.keys = new Set();
    this.joy = { x: 0, y: 0, active: false };
    this.aim = null;
    this.pointerId = null;
    this.keySeen = false; // 이동 키를 한 번이라도 눌렀는지 (안내 문구용)
    this._bind();
  }

  _bind() {
    /* 키는 window와 document 둘 다에서 듣는다(iframe 등 포커스 차이 흡수).
       같은 이벤트가 두 번 오면 두 번째는 무시한다. */
    const seen = new WeakSet();
    const norm = (key) => {
      const k = key.toLowerCase();
      return k === 'arrowup' ? 'w' : k === 'arrowdown' ? 's'
        : k === 'arrowleft' ? 'a' : k === 'arrowright' ? 'd' : k;
    };
    const onKeyDown = (e) => {
      if (seen.has(e)) return; seen.add(e);
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      this.keys.add(norm(e.key));
      this.keySeen = true;
    };
    const onKeyUp = (e) => {
      if (seen.has(e)) return; seen.add(e);
      this.keys.delete(norm(e.key));
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('keyup', onKeyUp);
    /* 포커스를 잃으면 눌린 키를 지운다 — 돌아왔을 때 캐릭터가 계속 가지 않게. */
    const onBlur = () => this.resetKeys();
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) onBlur();
    });

    const pad = this.el;
    if (!pad) return;
    const knob = pad.querySelector('.joy-knob');
    const setFrom = (clientX, clientY) => {
      const r = pad.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const max = r.width * 0.42;
      const len = Math.hypot(dx, dy);
      if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
      this.joy.x = dx / max;
      this.joy.y = dy / max;
      this.joy.active = true;
      if (knob) knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    const end = () => {
      this.joy.x = 0; this.joy.y = 0; this.joy.active = false;
      if (knob) knob.style.transform = 'translate(0px, 0px)';
      this.pointerId = null;
    };
    pad.addEventListener('pointerdown', (e) => {
      this.pointerId = e.pointerId;
      pad.setPointerCapture(e.pointerId);
      setFrom(e.clientX, e.clientY);
    });
    pad.addEventListener('pointermove', (e) => {
      if (this.pointerId !== e.pointerId) return;
      setFrom(e.clientX, e.clientY);
    });
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', end);
    pad.addEventListener('lostpointercapture', end);
  }

  vector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('a')) x -= 1;
    if (this.keys.has('d')) x += 1;
    if (this.keys.has('w')) y -= 1;
    if (this.keys.has('s')) y += 1;
    if (this.joy.active) { x += this.joy.x; y += this.joy.y; }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y, len: Math.min(1, len) };
  }

  resetKeys() {
    this.keys.clear();
    this.joy = { x: 0, y: 0, active: false };
  }

  reset() {
    this.keys.clear();
    this.joy = { x: 0, y: 0, active: false };
  }
}
