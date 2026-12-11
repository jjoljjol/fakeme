/* =========================================================================
 * src/render/motion.js — 그림 1장을 정수 픽셀로만 흔드는 움직임
 * -------------------------------------------------------------------------
 *  새 그림은 없다. 같은 그림을 아주 조금만 움직여 숨쉬기·걷기 느낌을 낸다.
 *  - 모든 오프셋(t)은 정수 픽셀이다. 소수 좌표로 그리면 도트가 뭉갠다.
 *  - 크기는 바꾸지 않는다. 위치만 바꾼다.
 *  - 시간은 _animT(프레임 시간 합계)로 잰다. fps가 달라도 속도가 같다.
 *  - prefers-reduced-motion이 켜져 있으면 모든 움직임을 끈다.
 * ========================================================================= */

const TAU = Math.PI * 2;

export const MOTION = {
  /* 플레이어 */
  idlePeriod: 1.6,      // 숨쉬기 주기(초) — 위아래 1px
  walkPeriod: 0.25,     // 걷기 흔들림 주기(초) — 좌우 1px + 위아래 1px
  attackSec: 0.12,      // 공격 내미는 시간(초) — 앞으로 2px
  hurtSec: 0.1,         // 피격 떨림 시간(초) — 좌우 1px
  /* 몹 */
  mobWalkPeriod: 0.3,   // 몹 걷기 주기(초)
  bossWalkPeriod: 0.6,  // 보스 걷기 주기(초) — 더 느리게, 진폭은 같다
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
/* -1..1 사인 → -1, 0, 1 중 하나로. 1px 스텝이라 중간값으로 뭉개지 않는다. */
const step1 = (v) => (v > 0.35 ? 1 : v < -0.35 ? -1 : 0);

/*
 * 플레이어 그림 오프셋(정수 픽셀, 화면 픽셀 단위).
 * t      : 누적 시간(초) — this._animT를 그대로 넘긴다.
 * moving : 지금 이동 중인가.
 * facing : 보는 방향(라디안). 공격 내민 방향·기울임 방향을 구한다.
 * atkT/atkDur, hurtT : 기존 그림 타이머(판정과 무관).
 * flip   : 좌우 반전 여부. 반전돼도 같은 오프셋이 그대로 붙는다.
 * 반환 {dx, dy, tilt} — tilt는 기울임 단계(-2..2). 그리기는 tilt만큼 위를 옆으로 민다.
 */
export function playerMotion({ t = 0, moving = false, facing = -Math.PI / 2, atkT = -1, atkDur = 0, hurtT = 0, flip = false } = {}) {
  if (!motionEnabled()) return { dx: 0, dy: 0, tilt: 0 };
  let dx = 0;
  let dy = 0;
  let tilt = 0;
  const fx = Math.cos(facing); // 앞으로 가는 방향의 x 성분(-1..1)
  const fy = Math.sin(facing); // 앞으로 가는 방향의 y 성분(-1..1)

  if (moving) {
    /* 걷기: 주기 0.25초. 좌우 1px 흔들기 + 위아래 1px 튀기.
       sx·sy에 facing의 부호를 곱해 이동 방향을 따라 기울인다. */
    const ph = (t / MOTION.walkPeriod) * TAU;
    dx += step1(Math.sin(ph));
    dy += step1(-Math.abs(Math.sin(ph))); // 튀는 쪽은 위(-)만: 0 또는 -1
    /* 기울임: 이동 방향으로 1~2px. x 방향 이동이 셀 때만 옆으로 민다. */
    tilt = Math.round(fx * 2);
  } else {
    /* 숨쉬기: 서 있을 때만. 주기 1.6초, 위아래 1px. */
    dy += step1(Math.sin((t / MOTION.idlePeriod) * TAU));
  }

  /* 공격: 0.12초 동안 앞으로 2px. atkDur가 무기 쿨다운이라 그보다 짧으면
     앞부분만 내밀고 돌아온다(삼각형 시간표로). 무기가 있는 그림이라 몸째 민다. */
  const atkActive = atkDur > 0 && atkT >= 0 && atkT < Math.min(atkDur, MOTION.attackSec * 2);
  if (atkActive) {
    const span = Math.min(MOTION.attackSec * 2, atkDur);
    const k = clamp01(atkT / span);              // 0..1
    const push = Math.sin(k * Math.PI);          // 0→1→0
    dx += Math.round(fx * 2 * push);
    dy += Math.round(fy * 2 * push);
  }

  /* 피격: 0.1초 동안 좌우로 1px 떨기. hurtT는 기존 타이머(0.13초)라
     앞 0.1초만 흔들고, 방향은 시간으로 번갈아 떤다. */
  if (hurtT > 0 && hurtT < MOTION.hurtSec + 0.03) {
    const ph2 = Math.floor((MOTION.hurtSec - hurtT + 0.03) / (MOTION.hurtSec / 4));
    dx += (ph2 % 2 === 0 ? 1 : -1);
  }

  /* 반전: dx 부호는 facing에서 이미 나왔다. flip은 그리기 쪽에서 처리한다.
     여기서는 flip이어도 같은 크기를 그대로 돌려 준다(방향만 facing이 정한다). */
  void flip;
  return { dx, dy, tilt };
}

/*
 * 몹 그림 오프셋(정수 픽셀).
 * phase  : 개체마다 다른 시작 시각(0..1 위상). bob 값으로 만든다.
 * period : 걷기 주기. 보스는 더 길다.
 * moving : 움직일 때만 흔든다. 멈춘 몹은 가만히 둔다.
 */
export function enemyMotion({ t = 0, phase = 0, moving = true, boss = false, dead = false } = {}) {
  if (!motionEnabled() || dead || !moving) return { dx: 0, dy: 0 };
  const period = boss ? MOTION.bossWalkPeriod : MOTION.mobWalkPeriod;
  const ph = ((t / period + phase) % 1) * TAU;
  return {
    dx: step1(Math.sin(ph)),
    dy: step1(-Math.abs(Math.sin(ph))),
  };
}
