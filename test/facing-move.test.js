/* =========================================================================
 * test/facing-move.test.js — 시선 = 이동 방향, _aimAngle은 마우스를 쓰지 않는다
 * -------------------------------------------------------------------------
 *  · 브라우저 없이 Node에서 실행한다:  node --test test/facing-move.test.js
 *  · 마우스(input.aim)가 있어도 이동 방향으로 facing이 정해진다.
 *  · _aimAngle()은 마우스 위치·가장 가까운 적과 무관하게 시선을 돌려준다.
 *  · combatMethods._aimAngle 본문만 Game 흉내 객체에 붙여 쓴다(판정·피해는 건드리지 않는다).
 * ========================================================================= */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { combatMethods } from '../src/sim/combat.js';

/* _aimAngle이 읽는 것만 갖춘 흉내 게임 객체 */
function fakeGame({ facing = 0, vec = { x: 0, y: 0, len: 0 }, aim = null, aimEnabled = false, enemies = [] } = {}) {
  const game = Object.create(combatMethods);
  game.player = { x: 0, y: 0, facing };
  game.enemies = enemies;
  game.viewW = 800;
  game.viewH = 600;
  game.input = {
    aim,
    aimEnabled,
    vector() { return vec; },
  };
  return game;
}

const UP = -Math.PI / 2;
const DOWN = Math.PI / 2;

test('마우스 조준이 있어도 이동 방향이 시선이 된다 (위로 걸으면 위를 본다)', () => {
  /* 마우스가 화면 아래(사용자 쪽)에 있어도 위로 걷는 중이면 시선은 위 */
  const game = fakeGame({
    facing: DOWN,
    vec: { x: 0, y: -1, len: 1 },
    aim: { x: 400, y: 590 },
  });
  assert.equal(game._aimAngle(), UP);
  assert.equal(game.player.facing, UP);
});

test('마우스 조준이 오른쪽에 있어도 왼쪽으로 걸으면 왼쪽을 본다', () => {
  const game = fakeGame({
    facing: 0,
    vec: { x: -1, y: 0, len: 1 },
    aim: { x: 790, y: 300 },
  });
  assert.equal(game._aimAngle(), Math.PI);
  assert.equal(game.player.facing, Math.PI);
});

test('이동하지 않으면 마지막 시선 방향을 그대로 유지한다', () => {
  const game = fakeGame({
    facing: UP,
    vec: { x: 0, y: 0, len: 0 },
    aim: { x: 400, y: 590 },
  });
  assert.equal(game._aimAngle(), UP);
  assert.equal(game.player.facing, UP);
});

test('가장 가까운 적이 옆에 있어도 시선은 이동 방향이다', () => {
  /* 적이 아래에 있어도 위로 걷는 중이면 화살은 위로 간다 */
  const game = fakeGame({
    facing: 0,
    vec: { x: 0, y: -1, len: 1 },
    enemies: [{ x: 0, y: 300, r: 12, dead: false }],
  });
  assert.equal(game._aimAngle(), UP);
});

test('마우스 조준 옵션을 켠 경우에만 마우스 위치를 쓴다 (기본값은 꺼짐)', () => {
  /* 기본 꺼짐: 위 테스트들과 같은 모양 — 마우스가 아래여도 위를 본다 */
  const off = fakeGame({ facing: 0, vec: { x: 0, y: -1, len: 1 }, aim: { x: 400, y: 590 } });
  assert.equal(off.input.aimEnabled, false);
  assert.equal(off._aimAngle(), UP);
  /* 켜면 예전처럼 마우스 각도를 쓴다 (되살리기용 스위치 동작 확인) */
  const on = fakeGame({ facing: 0, vec: { x: 0, y: -1, len: 1 }, aim: { x: 400, y: 590 }, aimEnabled: true });
  assert.equal(on._aimAngle(), DOWN);
});
