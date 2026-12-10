/* =========================================================================
 * src/render/camera.js — 가짜 3D(2.5D) 시점 변환 (Phase 3)
 * -------------------------------------------------------------------------
 *  · 월드 좌표(위에서 본 평면)를 "비스듬히 누운 지면"처럼 화면에 투영한다.
 *  · 멀수록(화면 위) 위로 압축되고 작게, 가까울수록(화면 아래) 크게 보인다.
 *  · 전투 판정·스폰·충돌은 월드 좌표를 그대로 쓴다. 이 파일은 화면 변환만 한다.
 *  · 수치는 전부 PERSPECTIVE 하나에 모았다. 여기만 고치면 강도가 바뀐다.
 * ========================================================================= */

export const PERSPECTIVE = {
  /* 지평선(지면이 시작하는 화면 높이 비율). 0.34 = 화면 위 34%는 하늘 */
  horizon: 0.34,
  /* 카메라 중심(플레이어)이 놓이는 화면 높이 비율 */
  anchor: 0.62,
  /* 월드 y 1유닛이 화면에서 차지하는 세로 픽셀. 1 = 위에서 본 평면, 작을수록 눕는다 */
  tilt: 0.6,
  /* 화면 위/아래로 보이는 월드 깊이(유닛). 크면 더 멀리까지 보인다 */
  depthRange: 520,
  /* 화면 맨 위(먼 곳)와 맨 아래(가까운 곳)의 스프라이트 배율 */
  scaleFar: 0.62,
  scaleNear: 1.12,
  /* 먼 물체가 화면 중앙으로 모이는 정도. 0 = 평행 투영(횡스크롤 느낌) */
  converge: 0.12,
  /* 원경 안개 세기(0~1) */
  fog: 0.55,
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * 카메라 중심(camX, camY)과 화면 크기로 투영 함수를 만든다.
 * 반환값:
 *   px(wx, wy)  월드 x → 화면 x
 *   py(wy)      월드 y → 화면 y
 *   scale(wy)   깊이 배율(먼 곳 < 1 < 가까운 곳)
 *   depth(wy)   0(먼 곳) ~ 1(가까운 곳)
 *   groundTop   지면이 시작하는 화면 y (지평선)
 *   worldTop/Bottom/Left/Right  화면에 보이는 월드 범위
 */
export function createView(camX, camY, W, H) {
  const P = PERSPECTIVE;
  const groundTop = H * P.horizon;
  const anchorY = H * P.anchor;

  const depth = (wy) => clamp01(0.5 + (wy - camY) / (2 * P.depthRange));
  const scale = (wy) => lerp(P.scaleFar, P.scaleNear, depth(wy));
  const py = (wy) => anchorY + (wy - camY) * P.tilt;
  const px = (wx, wy) => W / 2 + (wx - camX) * lerp(1 - P.converge, 1, depth(wy));

  return {
    W, H, P, camX, camY, groundTop, anchorY,
    depth, scale, px, py,
    worldTop: camY - (anchorY - groundTop) / P.tilt,
    worldBottom: camY + (H - anchorY) / P.tilt,
    worldLeft: camX - (W / 2) / (1 - P.converge),
    worldRight: camX + (W / 2) / (1 - P.converge),
  };
}
