/* =========================================================================
 * src/render/cameraRig.js — 카메라 연출 (지연 추적 · 앞당김 · 보스 줌아웃)
 * -------------------------------------------------------------------------
 *  · 화면에 보이는 카메라 중심만 움직인다. 판정·스폰·충돌은 월드 좌표 그대로.
 *  · 카메라 수치는 전부 CAMERA 하나에 모았다. 여기만 고치면 느낌이 바뀐다.
 *  · 지연(lagSec)은 "목표에 63% 따라붙는 데 걸리는 시간"이다. 0.12초면
 *    사람이 거의 못 느끼면서 화면만 부드러워진다. 0.3초를 넘기면 조작이
 *    늘어진 것처럼 보인다.
 *  · 앞당김은 화면 폭의 4.2%까지. 화면 폭 760px 기준 32px이다.
 *  · 줌은 소실점(horizonY)을 고정하고 그 주변으로 5% 줄인다. 그래서
 *    지평선·하늘이 움직이지 않고 지면만 살짝 멀어진다.
 * ========================================================================= */

export const CAMERA = {
  /* 카메라가 목표를 따라가는 시간(초) — 작을수록 즉시 붙는다 */
  lagSec: 0.12,
  /* 진행 방향으로 앞당기는 최대 거리(화면 폭 대비 비율) */
  lookAheadPct: 0.042,
  /* 이 속도(월드 유닛/초)에서 앞당김이 최대가 된다 */
  lookAheadRefSpeed: 240,
  /* 앞당김이 차고 빠지는 시간(초) */
  lookAheadSec: 0.25,
  /* 보스가 화면에 있을 때 배율 — 0.95면 5% 멀어진다 */
  bossZoom: 0.95,
  /* 줌이 바뀌는 시간(초) */
  zoomSec: 0.5,
  /* 화면 흔들림 감쇠(초당) — 값이 클수록 짧게 흔들린다 */
  shakeDecay: 6,
  /* 흔들림 최대치(px) */
  shakeMax: 10,
};

/** 카메라 상태 만들기 — 시작할 때 플레이어에 딱 붙여 둔다 */
export function createCam(p, bossOn) {
  return {
    x: p.x, y: p.y,
    zoom: bossOn ? CAMERA.bossZoom : 1,
    lx: 0, ly: 0,
    ldx: 1, ldy: 0,
    px0: p.x, py0: p.y,
    ready: true,
  };
}

/**
 * 한 프레임 카메라 진행.
 * cam   카메라 상태(createCam 결과)
 * p     플레이어
 * dt    프레임 시간(초)
 * W     화면 폭(CSS px)
 * bossOn 보스가 살아서 화면에 있는가
 */
export function stepCam(cam, p, dt, W, bossOn) {
  const d = Math.min(0.05, dt > 0 ? dt : 0);
  if (d <= 0) return;

  /* 실제 이동 속도는 위치 변화로 잰다 — 입력·넉백·대시를 모두 포함한다 */
  const vx = (p.x - cam.px0) / d;
  const vy = (p.y - cam.py0) / d;
  cam.px0 = p.x;
  cam.py0 = p.y;
  const sp = Math.hypot(vx, vy);

  /* 방향은 속도가 있을 때만 갱신 — 멈추면 마지막 방향을 기억한다 */
  if (sp > 8) {
    cam.ldx = vx / sp;
    cam.ldy = vy / sp;
  }

  /* 앞당김: 속도에 비례해 최대 화면 폭 4.2%까지, 부드럽게 차고 빠진다 */
  const amount = Math.min(1, sp / CAMERA.lookAheadRefSpeed) * W * CAMERA.lookAheadPct;
  const ka = 1 - Math.exp(-d / CAMERA.lookAheadSec);
  cam.lx += (cam.ldx * amount - cam.lx) * ka;
  cam.ly += (cam.ldy * amount - cam.ly) * ka;

  /* 지연 추적 */
  const kf = 1 - Math.exp(-d / CAMERA.lagSec);
  cam.x += (p.x + cam.lx - cam.x) * kf;
  cam.y += (p.y + cam.ly - cam.y) * kf;

  /* 보스 줌아웃 */
  const target = bossOn ? CAMERA.bossZoom : 1;
  cam.zoom += (target - cam.zoom) * (1 - Math.exp(-d / CAMERA.zoomSec));
  if (Math.abs(cam.zoom - target) < 0.0005) cam.zoom = target;
}
