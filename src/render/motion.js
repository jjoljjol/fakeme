/* =========================================================================
 * src/render/motion.js — 그림 1장을 정수 픽셀로만 흔드는 움직임
 * -------------------------------------------------------------------------
 *  새 그림은 없다. 같은 그림을 눈에 보일 만큼 움직여 숨쉬기·걷기 느낌을 낸다.
 *  - 모든 오프셋(t)은 정수 픽셀이다. 소수 좌표로 그리면 도트가 뭉갠다.
 *  - 크기는 바꾸지 않는다. 위치만 바꾼다.
 *  - 시간은 _animT(프레임 시간 합계)로 잰다. fps가 달라도 속도가 같다.
 *  - prefers-reduced-motion이 켜져 있으면 모든 움직임을 끈다.
 * ========================================================================= */

const TAU = Math.PI * 2;

export const MOTION = {
  /* 플레이어 */
  idlePeriod: 1.6,      // 숨쉬기 주기(초) — 위로 2px만 (0..-2)
  walkPeriod: 0.32,     // 걷기 흔들림 주기(초) — 좌우 2px + 위로 2px 튀기
  attackSec: 0.12,      // 공격 시간(초) — 앞으로 5px 내밀었다 복귀
  hurtSec: 0.1,         // 피격 떨림 시간(초) — 좌우 3px
  /* 몹 */
  mobWalkPeriod: 0.3,   // 몹 걷기 주기(초)
  bossWalkPeriod: 0.6,  // 보스 걷기 주기(초) — 주기는 유지, 진폭만 2px
};

let reducedMotion = false;
try {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  reducedMotion = !!mq.matches;
  if (mq.addEventListener) mq.addEventListener('change', (e) => { reducedMotion = !!e.matches; });
} catch (e) { /* SSR·옛 브라우저: 움직임 켜진 채로 둔다 */ }

export function motionEnabled() {
  return !reducedMotion;
}

/* 테스트·확인용: 지금 설정이 움직임 끔인지 알려 준다 */
export function motionState() {
  return { reducedMotion };
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
/* -1..1 사인 → -amp..amp 정수. 중간값으로 뭉개지 않도록 정수 단계만 둔다. */
const steps = (v, amp) => Math.round(v * amp);

/*
 * 플레이어 그림 오프셋(정수 픽셀, 화면 픽셀 단위).
 * t      : 누적 시간(초) — this._animT를 그대로 넘긴다.
 * moving : 지금 이동 중인가.
 * facing : 보는 방향(라디안). 공격 내민 방향·기울임 방향을 구한다.
 * atkT/atkDur, hurtT : 기존 그림 타이머(판정과 무관).
 * flip   : 좌우 반전 여부. 반전돼도 같은 오프셋이 그대로 붙는다.
 * 반환 {dx, dy, tilt, lift} — tilt는 기울임 단계(-3..3). 그리기는 tilt만큼 위를 옆으로 민다.
 lift는 몸이 지면에서 뜬 만큼(양수 px) — 그림자를 그만큼 작게·연하게 그리는 데 쓴다.
 */
export function playerMotion({ t = 0, moving = false, facing = -Math.PI / 2, atkT = -1, atkDur = 0, hurtT = 0, flip = false } = {}) {
  if (!motionEnabled()) return { dx: 0, dy: 0, tilt: 0, lift: 0 };
  let dx = 0;
  let dy = 0;
  let tilt = 0;
  const fx = Math.cos(facing); // 앞으로 가는 방향의 x 성분(-1..1)
  const fy = Math.sin(facing); // 앞으로 가는 방향의 y 성분(-1..1)

  if (moving) {
    /* 걷기: 주기 0.32초. 좌우 2px 흔들기 + 위로 2px 튀기(0..-2). */
    const ph = (t / MOTION.walkPeriod) * TAU;
    dx += steps(Math.sin(ph), 2);
    dy += -Math.round(Math.abs(Math.sin(ph)) * 2); // 튀는 쪽은 위(-)만: 0..-2
    /* 기울임: 이동 방향으로 최대 3px. x 방향 이동이 셀 때만 옆으로 민다. */
    tilt = Math.round(fx * 3);
  } else {
    /* 숨쉬기: 서 있을 때만. 주기 1.6초, 위(dy -2..0)로만 2px. */
    dy += -Math.round((1 - Math.cos((t / MOTION.idlePeriod) * TAU)) * 1); // cos -1..1 → (1-cos) 0..2, 그대로 0..-2
  }

  /* 공격: 3프레임 재생 뒤에는 복귀 프레임으로 대기한다. 판정은 손대지 않는다.
     무기 블록이 프레임 안에서 이미 움직이므로, 몸째 미는 양은 준비·타격 구간만 살리고
     복귀 구간에서는 0으로 돌려 무기 복귀와 몸 복귀가 어긋나지 않게 한다. */
  const atkActive = atkDur > 0 && atkT >= 0 && atkT < MOTION.attackSec;
  if (atkActive) {
    const k = clamp01(atkT / MOTION.attackSec);  // 0..1, 구간 셋으로 나눈다
    const push = Math.sin(k * Math.PI);          // 0→1→0
    dx += Math.round(fx * 2 * push);             // 앞으로 2px (무기 블록 이동과 합쳐 읽힌다)
    dy += Math.round(fy * 2 * push);
    tilt += Math.round(fx * 1 * push);           // 몸통 1px 기울임 (무기 방향)
  }

  /* 피격: 0.1초 동안 좌우로 3px 떨기. hurtT는 기존 타이머(0.13초)라
     앞 0.1초만 흔들고, 방향은 시간으로 번갈아 떤다. */
  if (hurtT > 0 && hurtT < MOTION.hurtSec + 0.03) {
    const ph2 = Math.floor((MOTION.hurtSec - hurtT + 0.03) / (MOTION.hurtSec / 4));
    dx += (ph2 % 2 === 0 ? 3 : -3);
  }

  /* 반전: dx 부호는 facing에서 이미 나왔다. flip은 그리기 쪽에서 처리한다.
     여기서는 flip이어도 같은 크기를 그대로 돌려 준다(방향만 facing이 정한다). */
  void flip;
  /* lift: 몸이 위로 뜬 만큼만(음수 dy). 아래로 내려간 경우(공격 아래방향)는 0으로 둔다. */
  const lift = dy < 0 ? Math.min(2, -dy) : 0;
  return { dx, dy, tilt, lift };
}

/*
 * 몹 그림 오프셋(정수 픽셀).
 * phase  : 개체마다 다른 시작 시각(0..1 위상). bob 값으로 만든다.
 * period : 걷기 주기. 보스는 더 길다. 진폭은 둘 다 2px.
 * moving : 움직일 때만 흔든다. 멈춘 몹은 가만히 둔다.
 * 반환 {dx, dy, lift} — lift는 위로 뜬 만큼(0..2).
 */
export function enemyMotion({ t = 0, phase = 0, moving = true, boss = false, dead = false } = {}) {
  if (!motionEnabled() || dead || !moving) return { dx: 0, dy: 0, lift: 0 };
  const period = boss ? MOTION.bossWalkPeriod : MOTION.mobWalkPeriod;
  const ph = ((t / period + phase) % 1) * TAU;
  const dy = -Math.round(Math.abs(Math.sin(ph)) * 2);
  return {
    dx: steps(Math.sin(ph), 2),
    dy,
    lift: dy < 0 ? -dy : 0,
  };
}
