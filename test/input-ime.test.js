/* =========================================================================
 * test/input-ime.test.js — 한글 입력기(IME) 상태 키 판정
 * -------------------------------------------------------------------------
 *  · 브라우저 없이 Node에서 실행한다:  node --test test/
 *  · 한글 자판에서는 event.key가 'ㅁ'·'ㅂ'으로 오고 event.code가 'KeyA'·'KeyQ'로 온다.
 *    판정은 code를 먼저 보고, code가 없을 때만 key로 폴백한다.
 * ========================================================================= */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Input, normalizeKey } from '../src/core/input.js';

/* Input._bind가 기대하는 브라우저 전역을 최소로 흉내 낸다 */
function installGlobals() {
  const listeners = {};
  globalThis.window = {
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
  };
  globalThis.document = {
    hidden: false,
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
  };
  return listeners;
}

function keyEvent(init) {
  return {
    key: '', code: '', prevented: false,
    preventDefault() { this.prevented = true; },
    ...init,
  };
}

function fire(listeners, type, e) {
  for (const fn of listeners[type] || []) fn(e);
}

test('한글 자판 KeyA(ㅁ)는 왼쪽 이동이다', () => {
  const listeners = installGlobals();
  const input = new Input(null);
  fire(listeners, 'keydown', keyEvent({ key: 'ㅁ', code: 'KeyA' }));
  assert.equal(input.vector().x, -1);
  fire(listeners, 'keyup', keyEvent({ key: 'ㅁ', code: 'KeyA' }));
  assert.equal(input.vector().x, 0);
});

test('한글 자판 WASD·방향키·Space를 code로 판정한다', () => {
  installGlobals();
  assert.equal(normalizeKey({ key: 'ㅁ', code: 'KeyA' }), 'a');
  assert.equal(normalizeKey({ key: 'ㅈ', code: 'KeyW' }), 'w');
  assert.equal(normalizeKey({ key: 'ㄴ', code: 'KeyS' }), 's');
  assert.equal(normalizeKey({ key: 'ㅇ', code: 'KeyD' }), 'd');
  assert.equal(normalizeKey({ key: '', code: 'ArrowUp' }), 'w');
  assert.equal(normalizeKey({ key: '', code: 'ArrowDown' }), 's');
  assert.equal(normalizeKey({ key: '', code: 'ArrowLeft' }), 'a');
  assert.equal(normalizeKey({ key: '', code: 'ArrowRight' }), 'd');
  assert.equal(normalizeKey({ key: '', code: 'Space' }), ' ');
});

test('한글 자판 KeyQ(ㅂ)·숫자·Escape·Enter를 code로 판정한다', () => {
  installGlobals();
  assert.equal(normalizeKey({ key: 'ㅂ', code: 'KeyQ' }), 'q');
  for (let n = 1; n <= 5; n += 1) {
    assert.equal(normalizeKey({ key: '', code: `Digit${n}` }), String(n));
    assert.equal(normalizeKey({ key: '', code: `Numpad${n}` }), String(n));
  }
  assert.equal(normalizeKey({ key: '', code: 'Escape' }), 'escape');
  assert.equal(normalizeKey({ key: '', code: 'Enter' }), 'enter');
  assert.equal(normalizeKey({ key: '', code: 'NumpadEnter' }), 'enter');
});

test('code가 없으면 기존 e.key 판정으로 폴백한다', () => {
  const listeners = installGlobals();
  const input = new Input(null);
  fire(listeners, 'keydown', keyEvent({ key: 'D', code: '' }));
  assert.equal(input.vector().x, 1);
  fire(listeners, 'keyup', keyEvent({ key: 'd', code: '' }));
  assert.equal(input.vector().x, 0);
  assert.equal(normalizeKey({ key: 'ArrowUp', code: '' }), 'w');
  assert.equal(normalizeKey({ key: ' ', code: '' }), ' ');
  assert.equal(normalizeKey({ key: 'Q', code: '' }), 'q');
});

test('방향키와 Space만 기본 동작을 막고, 문자 키는 막지 않는다', () => {
  const listeners = installGlobals();
  const input = new Input(null);
  const arrow = keyEvent({ key: '', code: 'ArrowRight' });
  fire(listeners, 'keydown', arrow);
  assert.equal(arrow.prevented, true);
  const space = keyEvent({ key: '', code: 'Space' });
  fire(listeners, 'keydown', space);
  assert.equal(space.prevented, true);
  const hangulA = keyEvent({ key: 'ㅁ', code: 'KeyA' });
  fire(listeners, 'keydown', hangulA);
  assert.equal(hangulA.prevented, false);
  assert.equal(input.keys.has('a'), true);
  assert.equal(input.vector().x, 0); // ArrowRight(d)와 KeyA(a)가 서로 상쇄된다
});
