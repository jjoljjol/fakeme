/* =========================================================================
 * src/audio/sound.js — WebAudio로 만드는 8비트 효과음 (음원 파일 없음)
 * ------------------------------------------------------------------------
 *  · AudioContext는 첫 사용자 입력(pointer/key/click) 뒤에만 만든다.
 *    입력 전에는 아무 소리도 내지 않는다(자동재생 정책).
 *  · 같은 소리는 0.05초 안에 한 번만 낸다. 동시 발음 수도 막는다.
 *  · 소리 켜짐/꺼짐은 localStorage `fakeme.sound.v1`에 저장한다. 기본값은 켜짐.
 *  · 오디오는 별도 스레드다. 게임 판정·fps와 무관하다.
 * ========================================================================= */

const SOUND_KEY = 'fakeme.sound.v1';
const SFX_VOL = 0.25;
const BGM_VOL = 0.12;
const MIN_GAP = 0.05;      // 같은 효과음 최소 간격(초) — 중복 방지
const MAX_VOICES = 12;     // 동시 발음 수 상한

function readMuted() {
  try {
    return localStorage.getItem(SOUND_KEY) === 'off';
  } catch {
    return false;
  }
}
function writeMuted(muted) {
  try {
    localStorage.setItem(SOUND_KEY, muted ? 'off' : 'on');
  } catch {
    /* 저장 실패는 무시한다 — 기본값(켜짐)으로 계속 동작 */
  }
}

/* 클래스별 기본 공격음 이름 */
const ATTACK_BY_WEAPON = {
  neon_cutter: 'atk_cutter',
  signal_bow: 'atk_bow',
  arc_bat: 'atk_bat',
  pulse_knuckle: 'atk_knuckle',
};

export class SoundBank {
  constructor() {
    this.ctx = null;          // AudioContext (첫 입력 뒤에 만든다)
    this.master = null;       // 전체 볼륨
    this.unlocked = false;    // 사용자 입력으로 context가 열린 뒤 true
    this.muted = readMuted();
    this.lastPlay = new Map();// 효과음 이름 → 마지막으로 낸 시각(초)
    this.voices = 0;          // 지금 울리는 발음 수
    this.bgm = null;          // BGM 노드 묶음 {osc..., gain, timer}
    this._listeners = [];
    this._bindUnlock();
  }

  /* 첫 입력(클릭·터치·키)에서 AudioContext를 만들고 resume한다. */
  _bindUnlock() {
    const onInput = () => this._unlock();
    const opts = { passive: true };
    window.addEventListener('pointerdown', onInput, opts);
    window.addEventListener('keydown', onInput, opts);
    window.addEventListener('click', onInput, opts);
    document.addEventListener('pointerdown', onInput, opts);
    document.addEventListener('keydown', onInput, opts);
    document.addEventListener('click', onInput, opts);
    this._listeners = [
      ['pointerdown', onInput], ['keydown', onInput], ['click', onInput],
    ];
  }

  _unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return; // 소리를 낼 수 없는 환경 — 조용히 통과한다
    if (!this.ctx) {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(this.ctx.destination);
    }
    this.ctx.resume().catch(() => {});
    this.unlocked = true;
    this._maybeStartBgm();
  }

  get isMuted() { return this.muted; }

  /* 음소거 토글. 상태는 localStorage에 남는다. */
  setMuted(muted) {
    this.muted = !!muted;
    writeMuted(this.muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02);
    }
    if (this.muted) this._stopBgm();
    else this._maybeStartBgm();
  }
  toggleMuted() {
    this._unlock();
    this.setMuted(!this.muted);
    return this.muted;
  }

  /* ---------- 작은 헬퍼들 ---------- */

  _tone({ type = 'square', f0 = 440, f1 = null, dur = 0.12, at = 0, vol = 1 }) {
    if (!this.ctx || !this.unlocked || this.muted) return;
    const t0 = this.ctx.currentTime + at;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1 != null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
    osc.onended = () => { this.voices = Math.max(0, this.voices - 1); };
    this.voices++;
  }

  _noise({ dur = 0.08, at = 0, vol = 1, hp = 1200, lp = 8000 }) {
    if (!this.ctx || !this.unlocked || this.muted) return;
    const t0 = this.ctx.currentTime + at;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass'; filt.frequency.value = (hp + lp) / 2; filt.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(t0);
    src.onended = () => { this.voices = Math.max(0, this.voices - 1); };
    this.voices++;
  }

  /* 이름이 붙은 효과음을 한 번 낸다. 같은 소리는 0.05초 안에 다시 내지 않는다. */
  _play(name, fn) {
    if (!this.unlocked || this.muted || !this.ctx) return false;
    if (this.voices >= MAX_VOICES) return false;
    const now = this.ctx.currentTime;
    const last = this.lastPlay.get(name);
    if (last != null && now - last < MIN_GAP) return false;
    this.lastPlay.set(name, now);
    fn();
    return true;
  }

  /* ---------- 효과음 목록 ---------- */

  /* 기본 공격 — 무기에 따라 다르다 */
  attack(weaponId) {
    const name = ATTACK_BY_WEAPON[weaponId] || 'atk_cutter';
    this._play(name, () => {
      if (name === 'atk_cutter') {
        this._noise({ dur: 0.09, vol: 0.9 });                    // 짧은 샤악
      } else if (name === 'atk_bow') {
        this._tone({ type: 'sine', f0: 880, f1: 220, dur: 0.12, vol: 0.9 }); // 팡 — 짧은 사인 하강
      } else if (name === 'atk_bat') {
        this._tone({ type: 'square', f0: 140, f1: 70, dur: 0.14, vol: 0.9 }); // 둔탁한 퍽
        this._noise({ dur: 0.05, vol: 0.4 });
      } else {
        this._tone({ type: 'square', f0: 330, f1: 180, dur: 0.06, vol: 0.8 }); // 툭 — 짧은 펄스
      }
    });
  }

  mobHit() {
    this._play('mob_hit', () => this._tone({ type: 'square', f0: 620, f1: 520, dur: 0.05, vol: 0.5 }));
  }
  mobDie() {
    this._play('mob_die', () => this._tone({ type: 'square', f0: 420, f1: 110, dur: 0.16, vol: 0.6 }));
  }
  playerHit() {
    this._play('player_hit', () => this._tone({ type: 'sawtooth', f0: 140, f1: 90, dur: 0.18, vol: 0.8 }));
  }
  pickup() {
    this._play('pickup', () => {
      this._tone({ type: 'square', f0: 523, dur: 0.07, vol: 0.6 });          // 도
      this._tone({ type: 'square', f0: 659, dur: 0.09, at: 0.07, vol: 0.6 }); // 미
    });
  }
  levelUp() {
    this._play('levelup', () => {
      this._tone({ type: 'square', f0: 523, dur: 0.09, vol: 0.6 });
      this._tone({ type: 'square', f0: 659, dur: 0.09, at: 0.09, vol: 0.6 });
      this._tone({ type: 'square', f0: 784, dur: 0.16, at: 0.18, vol: 0.65 });
    });
  }
  skillCast() {
    this._play('skill', () => this._tone({ type: 'triangle', f0: 300, f1: 900, dur: 0.16, vol: 0.7 }));
  }
  lensOn() {
    this._play('lens_on', () => this._tone({ type: 'sine', f0: 400, f1: 1200, dur: 0.18, vol: 0.6 }));
  }
  lensOff() {
    this._play('lens_off', () => this._tone({ type: 'sine', f0: 1200, f1: 400, dur: 0.18, vol: 0.6 }));
  }
  gameOver() {
    this._play('gameover', () => {
      this._tone({ type: 'square', f0: 392, dur: 0.18, vol: 0.65 });
      this._tone({ type: 'square', f0: 330, dur: 0.18, at: 0.18, vol: 0.65 });
      this._tone({ type: 'square', f0: 262, dur: 0.3, at: 0.36, vol: 0.65 });
    });
  }
  victory() {
    this._play('victory', () => {
      this._tone({ type: 'square', f0: 523, dur: 0.14, vol: 0.65 });
      this._tone({ type: 'square', f0: 659, dur: 0.14, at: 0.14, vol: 0.65 });
      this._tone({ type: 'square', f0: 784, dur: 0.28, at: 0.28, vol: 0.7 });
    });
  }

  /* ---------- BGM (짧은 8비트 루프) ---------- */

  _maybeStartBgm() {
    if (!this.unlocked || this.muted || !this.ctx || this.bgm) return;
    this.startBgm();
  }

  startBgm() {
    if (!this.ctx || !this.unlocked || this.muted || this.bgm) return;
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = BGM_VOL;
    gain.connect(this.master);

    // 8마디 × 8분음표 = 64칸. 한 칸 0.1875초 → 한 바퀴 12초.
    const STEP = 0.1875;
    const BASS = [110, 0, 110, 0, 131, 0, 131, 0, 98, 0, 98, 0, 147, 0, 147, 0,
                  110, 0, 110, 0, 131, 0, 131, 0, 165, 0, 165, 0, 147, 0, 147, 0];
    const ARP = [440, 523, 659, 880, 659, 523, 440, 523, 392, 494, 587, 784, 587, 494, 392, 494,
                 440, 523, 659, 880, 659, 523, 440, 523, 659, 784, 988, 784, 659, 784, 587, 659];
    const total = 64;

    let step = 0;
    let timer = 0;
    const tick = () => {
      if (!this.bgm) return;
      const at = Math.max(0, ctx.currentTime + 0.03); // 살짝 미리 예약해 끊김 방지
      const bassF = BASS[step % BASS.length];
      const arpF = ARP[step % ARP.length];
      if (bassF) this._bgmTone({ type: 'triangle', f: bassF, at, dur: STEP * 0.9, vol: 0.9, dest: gain });
      if (arpF) this._bgmTone({ type: 'square', f: arpF, at, dur: STEP * 0.55, vol: 0.32, dest: gain });
      step = (step + 1) % total;
    };
    tick();
    timer = setInterval(tick, STEP * 1000);
    this.bgm = { gain, timer };
  }

  _bgmTone({ type, f, at, dur, vol, dest }) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f, at);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    osc.connect(g); g.connect(dest);
    osc.start(at); osc.stop(at + dur + 0.02);
  }

  _stopBgm() {
    if (!this.bgm) return;
    clearInterval(this.bgm.timer);
    try { this.bgm.gain.disconnect(); } catch { /* 이미 끊긴 노드 */ }
    this.bgm = null;
  }
}
