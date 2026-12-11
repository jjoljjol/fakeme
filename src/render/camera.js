/* =========================================================================
 * src/render/camera.js — 가짜 3D(2.5D) 시점 변환 (Phase 3)
 * -------------------------------------------------------------------------
 *  · 월드 좌표(위에서 본 평면)를 "비스듬히 누운 지면"처럼 화면에 투영한다.
 *  · 2단계: 소실점 원근. 지면 격자·건물 옆면이 한 점으로 모인다.
 *  · 전투 판정·스폰·충돌은 월드 좌표를 그대로 쓴다. 이 파일은 화면 변환만 한다.
 *  · 화면 모양 수치는 전부 PERSPECTIVE 하나에 모았다. 여기만 고치면 강도가 바뀐다.
 *  · 판정에 쓰는 값(벽 x, 벽 튕김, 겹침, 넉백)은 src/core/street.js에 있다.
 * ========================================================================= */

export const PERSPECTIVE = {
  /* 지평선(지면이 시작하는 화면 높이 비율). 0.26 = 화면 위 26%만 하늘.
     디아블로처럼 위에서 내려다보는 각도라 지면이 화면 대부분을 차지한다. */
  horizon: 0.26,
  /* 카메라 중심(플레이어)이 놓이는 화면 높이 비율 — 화면 아래 1/3.
     0.68이면 발밑이 하단 스킬 슬롯 위에 걸린다. */
  anchor: 0.68,
  /* 평행 투영일 때 월드 y 1유닛이 차지하는 세로 픽셀 (원근 보정의 기준값) */
  tilt: 0.6,
  /* 카메라에서 플레이어 평면까지의 거리(월드 유닛).
     높은 카메라 = 먼 평면 = 원근이 약해진다. 1600 → 2400 */
  depthNear: 2400,
  /* 원근 강도. 1 = 완전 원근, 작을수록 평행에 가깝다.
     위에서 내려다보면 앞뒤가 눌려 원근이 약해진다. 0.8 → 0.62 */
  persp: 0.62,
  /* 소실점 x 위치(화면 비율). 0.5 = 화면 중앙 */
  vanishX: 0.5,
  /* 깊이 배율 범위 */
  spriteScale: 1,
  scaleMin: 0.5,
  scaleMax: 1.2,
  /* 원경 안개 세기(0~1) */
  fog: 0.4,
  /* 빛이 오는 방향(좌상단). 그림자는 반대(우하단)로 떨어진다 */
  light: { x: -0.55, y: -0.83 },
  /* 접지 그림자 길이(픽셀)와 납작함(세로/가로).
     카메라가 높아지면 그림자가 짧고 동그랗게 보인다. */
  shadow: { len: 7, squash: 0.3 },
  /* 캐릭터·나무·가로등 세로 배율.
     위에서 내려다보는 각도라 세로로 살짝 눌러 준다(1.12 → 0.86).
     스프라이트는 그대로 두고 그리는 비율만 바꾼다. */
  stretch: 0.86,
  /* 건물 옆면 깊이(건물 높이 대비) */
  sideDepth: 0.22,
  /* 스프라이트 입체감 — 오른쪽 그늘 / 왼쪽 밝은 면 / 접지 음영 */
  shade: 0.42,
  rim: 0.1,
  contact: 0.55,
  /* 거리 양옆 건물 벽의 모양: 높이, 폭, 깊이, 구간 길이, 구간 사이.
     벽 안쪽 면의 월드 x(판정 기준)는 src/core/street.js의 STREET.wallX다. */
  wallLowHeight: 70,
  wallWidth: 220,
  wallDepth: 170,
  wallHeight: 240,
  wallSeg: 300,
  wallGap: 70,
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * 카메라 중심(camX, camY)과 화면 크기로 투영 함수를 만든다.
 * 반환값:
 *   px(wx, wy)  월드 x → 화면 x (소실점으로 수렴)
 *   py(wy)      월드 y → 화면 y (지평선으로 수렴)
 *   scale(wy)   깊이 배율(먼 곳 < 1 < 가까운 곳)
 *   depth(wy)   0(먼 곳) ~ 1(가까운 곳)
 *   vpx/horizonY 소실점 화면 좌표
 *   groundTop   지면이 시작하는 화면 y (= horizonY)
 *   worldTop/Bottom/Left/Right  화면에 보이는 월드 범위
 */
export function createView(camX, camY, W, H, zoom = 1) {
  const P = PERSPECTIVE;
  const horizonY = H * P.horizon;
  const anchorY = H * P.anchor;
  const vpx = W * P.vanishX;
  const D0 = P.depthNear;
  const p = P.persp;
  /* 줌은 소실점(horizonY)을 중심으로 줄인다 — 지평선은 제자리, 지면만 멀어진다 */
  const z = zoom > 0 ? zoom : 1;

  /* 카메라 평면에서의 거리 비. 플레이어 평면에서 1, 멀수록 0에 가깝다 */
  const kOf = (wy) => {
    const d = Math.max(80, D0 + (camY - wy));
    return Math.pow(D0 / d, p);
  };
  const py = (wy) => horizonY + (anchorY - horizonY) * kOf(wy) * z;
  const px = (wx, wy) => vpx + (wx - camX) * kOf(wy) * z;
  const scale = (wy) => clamp(kOf(wy), P.scaleMin, P.scaleMax) * P.spriteScale * z;
  const depth = (wy) => clamp01((py(wy) - horizonY) / (H - horizonY));

  /* 화면 아래 끝에 해당하는 월드 y (k = (H-horizon)/(anchor-horizon)) */
  const kBottom = (H - horizonY) / (anchorY - horizonY);
  const zBottom = D0 * Math.pow(kBottom, -1 / p);
  const worldBottom = camY + (D0 - zBottom);

  return {
    W, H, P, camX, camY, zoom: z, groundTop: horizonY, horizonY, anchorY, vpx,
    depth, scale, px, py,
    worldTop: camY - 4000,
    worldBottom,
    worldLeft: camX - W * 1.3,
    worldRight: camX + W * 1.3,
  };
}
