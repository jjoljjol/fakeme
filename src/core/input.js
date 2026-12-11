/* =========================================================================
 * src/core/input.js — 입력 (A2: game.js에서 분리)
 * -------------------------------------------------------------------------
 *  · 키보드(WASD/방향키) + 터치 조이스틱(포인터 캡처) + 마우스 조준
 *  · 인터페이스는 분리 전과 동일: vector() → {x, y, len}, reset(), joy, aim
 *  · 이동 벡터만 만든다. 게임 규칙은 알지 못한다(의존성 없음).
 * ========================================================================= */

/* 물리 키(e.code) → 게임 키 이름. 한글 자판(IME)에서는 e.key가 'ㅁ'·'ㅂ'처럼 오지만
   e.code는 'KeyA'·'KeyQ'로 그대로 온다. 그래서 판정은 code를 먼저 본다. */
const CODE_KEYS = {
  KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd',
  ArrowUp: 'w', ArrowDown: 's', ArrowLeft: 'a', ArrowRight: 'd',
  Space: ' ',
  Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4', Digit5: '5',
  Numpad1: '1', Numpad2: '2', Numpad3: '3', Numpad4: '4', Numpad5: '5',
  KeyQ: 'q', Escape: 'escape', Enter: 'enter', NumpadEnter: 'enter',
};

/* 이벤트 → 게임 키 이름. e.code가 매핑에 있으면 그것을 쓰고,
   code가 없거나 매핑에 없는 경우(구형 브라우저·가상 키보드)만 e.key로 폴백한다. */
export function normalizeKey(e) {
  if (!e) return '';
  const byCode = e.code ? CODE_KEYS[e.code] : undefined;
  if (byCode !== undefined) return byCode;
  const k = (e.key || '').toLowerCase();
  return k === 'arrowup' ? 'w' : k === 'arrowdown' ? 's'
    : k === 'arrowleft' ? 'a' : k === 'arrowright' ? 'd' : k;
}

export class Input {
  constructor(el) {
    this.el = el;
    this.keys = new Set();
    this.joy = { x: 0, y: 0, active: false };
    /* 마우스 조준은 기본 꺼짐 — 나중에 옵션으로 되살릴 때 켠다.
       aim 값은 계속 기록하지만 게임 로직은 aimEnabled가 켜진 때만 쓴다. */
    this.aimEnabled = false;
    this.aim = null;
    this.pointerId = null;
    this.keySeen = false; // 이동 키를 한 번이라도 눌렀는지 (안내 문구용)
    this._bind();
  }

  _bind() {
    /* 키는 window와 document 둘 다에서 듣는다(iframe 등 포커스 차이 흡수).
       같은 이벤트가 두 번 오면 두 번째는 무시한다. */
    const seen = new WeakSet();
    const onKeyDown = (e) => {
      if (seen.has(e)) return; seen.add(e);
      /* 스크롤·페이지 이동을 막아야 하는 키만 기본 동작을 막는다 (방향키·Space).
         한글 자판의 문자 키(A 등)는 이름 입력칸 입력을 막지 않게 그대로 둔다. */
      const code = e.code || '';
      const nav = code
        ? (code.startsWith('Arrow') || code === 'Space')
        : ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes((e.key || '').toLowerCase());
      if (nav) e.preventDefault();
      this.keys.add(normalizeKey(e));
      this.keySeen = true;
    };
    const onKeyUp = (e) => {
      if (seen.has(e)) return; seen.add(e);
      this.keys.delete(normalizeKey(e));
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
