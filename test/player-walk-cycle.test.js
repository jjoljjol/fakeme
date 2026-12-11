/* =========================================================================
 * test/player-walk-cycle.test.js — 플레이어 걷기 4프레임 픽셀 검사
 * -------------------------------------------------------------------------
 *  · 브라우저 없이 Node에서 실행한다:  node --test test/
 *  · PNG를 직접 읽어(압축 해제·필터 역연산) 프레임을 비교한다. 해석 라이브러리 없음.
 *  · 규칙: 다리 영역 = 행 13~23, 나누는 열 CROTCH=11.
 *      A(0 idle) = 정본, B(1) = 왼쪽 다리 +1px·오른쪽 다리 -1px,
 *      C(2) = 다리 영역 좌우 반전, D(3) = 반전 + 모음. 위쪽(행 0~12)은 모두 정본과 같다.
 * ========================================================================= */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { playerMotion, MOTION } from '../src/render/motion.js';

const W = 24;
const H = 24;
const LEG_TOP = 13;
const CROTCH = 11;
const CLASSES = ['player-neon-cutter', 'player-signal-bow', 'player-arc-bat', 'player-pulse-knuckle'];

/* --- 최소 PNG 리더 (8비트 RGBA, 비인터레이스만) --- */
function readPng(path) {
  const buf = readFileSync(path);
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${path} not a PNG`);
  let off = 8;
  let width = 0;
  let height = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      assert.equal(data[8], 8, 'bit depth 8 only');
      assert.equal(data[9], 6, 'color type RGBA only');
      assert.equal(data[12], 0, 'non-interlaced only');
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const bpp = 4;
  const stride = width * bpp;
  const pixels = Buffer.alloc(width * height * bpp);
  let p = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[p]; p += 1;
    for (let x = 0; x < stride; x += 1) {
      const rawByte = raw[p]; p += 1;
      const a = x >= bpp ? pixels[y * stride + x - bpp] : 0;
      const b = y > 0 ? pixels[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? pixels[(y - 1) * stride + x - bpp] : 0;
      let v = rawByte;
      if (filter === 1) v = (rawByte + a) & 0xff;
      else if (filter === 2) v = (rawByte + b) & 0xff;
      else if (filter === 3) v = (rawByte + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        v = (rawByte + pr) & 0xff;
      } else {
        assert.equal(filter, 0, `unsupported PNG filter ${filter}`);
      }
      pixels[y * stride + x] = v;
    }
  }
  return { width, height, pixels };
}

const px = (img, frameX, x, y) => {
  const o = ((frameX + x) + y * img.width) * 4;
  return [img.pixels[o], img.pixels[o + 1], img.pixels[o + 2], img.pixels[o + 3]];
};
const same = (a, b) => (a[3] === 0 && b[3] === 0) || (a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3]);
const framePx = (img, fi, x, y) => px(img, fi * W, x, y);
const TRANSPARENT = [0, 0, 0, 0];

/* B(모음): 왼쪽 다리(x<11) +1px, 오른쪽 다리(x>=11) -1px.
   프로토타입·생성기 move_region처럼, 원본 픽셀만 옮긴 자리가 새 위치다.
   들어온 픽셀이 없는 칸은 투명이다 (프레임 밖으로 나간 픽셀은 버린다). */
/* 모음(narrow) — 프로토타입 move_region을 그대로 옮긴다.
   영역의 불투명 픽셀만 골라 지우고, 골라낸 픽셀을 dx만큼 찍는다.
   투명 픽셀의 RGB는 무시하고, 알파만 비교한다. */
function moveRegionGrid(grid, x0, x1, y0, y1, dx) {
  const out = grid.map((row) => [...row]);
  const picked = [];
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const c = grid[y][x];
      if (c[3] === 0) continue;
      picked.push([x, y, c]);
      out[y][x] = TRANSPARENT;
    }
  }
  for (const [x, y, c] of picked) {
    const nx = x + dx;
    if (nx >= 0 && nx < W) out[y][nx] = c;
  }
  return out;
}

function narrowGrid(grid) {
  const step1 = moveRegionGrid(grid, 0, CROTCH, LEG_TOP, H, 1);
  return moveRegionGrid(step1, CROTCH, W, LEG_TOP, H, -1);
}

function mirrorGrid(grid) {
  return grid.map((row, y) => (y < LEG_TOP ? [...row] : [...row].reverse()));
}

function frameGrid(img, fi) {
  const grid = [];
  for (let y = 0; y < H; y += 1) {
    const row = [];
    for (let x = 0; x < W; x += 1) row.push(framePx(img, fi, x, y));
    grid.push(row);
  }
  return grid;
}

for (const name of CLASSES) {
  test(`${name}: 걷기 프레임이 다리 규칙과 픽셀 단위로 맞는다`, () => {
    const img = readPng(`assets/sprites/characters/${name}.png`);
    assert.equal(img.width, W * 8, '플레이어 시트는 8프레임 192x24');
    assert.equal(img.height, H);
    const sheet = JSON.parse(readFileSync(`assets/sprites/characters/${name}.json`, 'utf8'));
    assert.deepEqual(sheet.animations.walk.frames, [3, 1, 2, 1]);
    assert.equal(sheet.animations.walk.fps, 8);

    const gridA = frameGrid(img, 0);
    const expB = narrowGrid(gridA);
    const expC = mirrorGrid(gridA);
    const expD = narrowGrid(expC);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const a = framePx(img, 0, x, y);
        // 위쪽 행 0~12는 네 프레임 모두 정본(A)과 같다 (무기·몸통 불변)
        if (y < LEG_TOP) {
          for (const fi of [1, 2, 3]) {
            assert.ok(same(framePx(img, fi, x, y), a), `${name} frame ${fi} upper (${x},${y})`);
          }
          continue;
        }
        // B = A에 모음, C = A 반전, D = C에 모음
        assert.ok(same(framePx(img, 1, x, y), expB[y][x]), `${name} B (${x},${y})`);
        assert.ok(same(framePx(img, 2, x, y), expC[y][x]), `${name} C (${x},${y})`);
        assert.ok(same(framePx(img, 3, x, y), expD[y][x]), `${name} D (${x},${y})`);
      }
    }
    // 프레임 0은 정본 그대로 — 투명 픽셀 수만 세어 비어 있지 않은지 확인
    let opaque = 0;
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (framePx(img, 0, x, y)[3] > 0) opaque += 1;
    assert.ok(opaque > 50, `${name} 정본이 비어 있지 않다`);
  });
}

test('걷기 중 좌우 흔들기(dx)는 없고 위아래 1px만 있다', () => {
  assert.equal(MOTION.walkPeriod, 0.5);
  for (let i = 0; i <= 40; i += 1) {
    const t = (i / 40) * 2; // 두 바퀴
    const m = playerMotion({ t, moving: true });
    assert.equal(m.dx, 0, `t=${t} dx`);
    assert.ok(m.dy === 0 || m.dy === -1, `t=${t} dy=${m.dy}`);
  }
  // 모음 구간(주기의 1/4 지점 근처)에서는 살짝 뜬다
  const lifted = playerMotion({ t: MOTION.walkPeriod * 0.25, moving: true });
  assert.equal(lifted.dy, -1);
  const grounded = playerMotion({ t: 0, moving: true });
  assert.equal(grounded.dy, 0);
});
