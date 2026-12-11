#!/usr/bin/env python3
"""weapons 스프라이트 시트 생성기 — 손에 든 무기만 따로 그린 레이어.

몸 시트(player-class)는 그대로 두고, 무기만 갈아 끼운다.
  · 무기 1종 = 1행, 16칸(몸 시트와 같은 프레임 번호)
      0-5  대기·걷기 (기존)
      6-7  대기 예비 (몸 시트 6-7과 같은 자세)
      8-10 공격 3프레임
      11   피격
      12-15 사망 — 무기는 바닥에 떨어진 것으로 보고 그리지 않는다
  · 프레임은 24x24. 몸 셀과 같은 좌표계를 쓴다 — 손바닥 픽셀에 무기 손잡이를
    맞춰 두었으므로, 몸과 같은 앵커(12,23)로 같이 그리면 정확히 붙는다.
  · 칸 순서: assets/sprites/characters/weapons.png (384x96)

  python3 _src/make-weapon-sheet.py
필요: pip install pillow
"""
from PIL import Image
import json
import os

W = H = 24
COLS = 16

PALETTE = {
    '.': None,
    'k': '#0b1022',     # 외곽선
    'c': '#4fe3f2',     # 네온 커터 칼날
    'C': '#c6fbff',     # 커터 칼날 심
    'o': '#ea580c',     # 시그널 보우 주황
    'O': '#fdba74',     # 보우 밝은 결
    'y': '#ffedd5',     # 화살 빛
    'b': '#3b2a33',     # 아크 배트 나무
    'P': '#7c3aed',     # 배트 보라 전류
    'p': '#c4b5fd',     # 배트 하이라이트
    'M': '#db2777',     # 펄스 너클 분홍
    'm': '#f9a8d4',     # 너클 하이라이트
}

# 프레임 번호 → (손바닥 x, 손바닥 y, 무기 자세)
#  손바닥 좌표는 몸 시트의 그 프레임 손 픽셀과 같다.
FRAME_HAND = [
    (16, 15, 'up'),      # 0 idle_0
    (16, 14, 'up'),      # 1 idle_1
    (16, 15, 'up'),      # 2 walk_0
    (16, 15, 'up'),      # 3 walk_1
    (16, 15, 'up'),      # 4 walk_2
    (16, 15, 'up'),      # 5 walk_3
    (16, 15, 'up'),      # 6 idle_0b
    (16, 14, 'up'),      # 7 idle_1b
    (14, 10, 'high'),    # 8 attack_0 — 머리 옆으로 높이 든 자세
    (17, 13, 'thrust'),  # 9 attack_1 — 앞으로 찌름
    (17, 14, 'mid'),     # 10 attack_2 — 되돌림
    (16, 7, 'raised'),   # 11 hurt_0 — 팔이 위로 튄 자세
    (0, 0, None),        # 12 death_0 (무기 없음)
    (0, 0, None),        # 13 death_1
    (0, 0, None),        # 14 death_2
    (0, 0, None),        # 15 death_3
]


def blank():
    return [['.'] * W for _ in range(H)]


def put(r, x, y, ch):
    if 0 <= y < H and 0 <= x < W:
        r[y][x] = ch


def outline(r):
    out = [row[:] for row in r]
    for y in range(H):
        for x in range(W):
            if r[y][x] != '.':
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and r[ny][nx] not in ('.', 'k'):
                    out[y][x] = 'k'
                    break
    return out


# ---------------------------------------------------------------- 무기 4종
def neon_cutter(hx, hy, phase):
    """청록 검. 자세마다 뻗는 방향이 다르다."""
    r = blank()
    put(r, hx - 1, hy, 'C')
    put(r, hx, hy, 'C')
    if phase == 'high':
        # 머리 옆으로 곧게 세운 칼 — 휘두르기 직전
        for i in range(1, 7):
            put(r, hx, hy - i, 'C')
            put(r, hx + 1, hy - i + 1, 'c')
    elif phase in ('up', 'mid'):
        n = 6 if phase == 'up' else 3
        for i in range(1, n + 1):
            put(r, hx + i // 2, hy - i, 'C')
            put(r, hx + i // 2, hy - i + 1, 'c')
    elif phase == 'back':
        for i in range(1, 7):
            put(r, hx - i // 2, hy - i, 'C')
            put(r, hx - i // 2 + 1, hy - i + 1, 'c')
    elif phase == 'thrust':
        # 칸(24px)을 넘지 않게 오른쪽 끝까지 6px만 뻗는다
        for i in range(1, 7):
            put(r, hx + i, hy, 'C')
            put(r, hx + i, hy + 1, 'c')
        put(r, hx + 6, hy - 1, 'C')
    else:  # raised — 위로 길게
        for i in range(1, 7):
            put(r, hx - 1 - i // 3, hy - i, 'C')
    return outline(r)


def signal_bow(hx, hy, phase):
    """주황 활 — 세로로 세우고 화살을 겨눈다."""
    r = blank()
    for dy in range(-7, 8):
        x = hx + 4 - abs(dy) // 3
        put(r, x, hy + dy, 'o')
        put(r, x - 1, hy + dy, 'O' if abs(dy) < 5 else 'o')
    put(r, hx, hy, 'O')
    put(r, hx + 1, hy, 'o')
    for dy in (-7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7):
        put(r, hx + 2 - abs(dy) // 4, hy + dy, 'y')
    if phase == 'high':
        # 활을 위로 치켜든 자세 — 시위만 보인다
        for dy in range(-6, 7):
            put(r, hx + 3 - abs(dy) // 3, hy + dy, 'o')
        put(r, hx, hy, 'O')
    elif phase == 'back':
        # 시위를 뒤로 당긴 자세 — 화살이 왼쪽으로 빠져나온다
        for x in range(hx - 5, hx + 3):
            put(r, x, hy, 'y')
        put(r, hx - 5, hy, 'O')
    elif phase == 'thrust':
        # 놓은 화살이 앞으로 뻗는다
        for x in range(hx + 2, hx + 7):
            put(r, x, hy, 'y')
        put(r, hx + 7, hy, 'O')
    else:
        for x in range(hx - 2, hx + 7):
            put(r, x, hy, 'y')
        put(r, hx + 7, hy, 'O')
    return outline(r)


def arc_bat(hx, hy, phase):
    """보라 방망이 — 자세에 따라 세우거나 휘두른다."""
    r = blank()
    if phase in ('back', 'high'):
        body = [(hx, hy), (hx, hy - 1), (hx, hy - 2), (hx, hy - 3), (hx + 1, hy - 4), (hx + 1, hy - 5), (hx + 2, hy - 6), (hx + 2, hy - 7)]
    elif phase == 'thrust':
        body = [(hx, hy), (hx + 1, hy), (hx + 2, hy), (hx + 3, hy), (hx + 4, hy - 1), (hx + 5, hy - 1), (hx + 6, hy - 1), (hx + 7, hy - 1)]
    elif phase == 'raised':
        body = [(hx, hy), (hx, hy - 1), (hx, hy - 2), (hx - 1, hy - 3), (hx - 1, hy - 4), (hx - 1, hy - 5), (hx - 2, hy - 6), (hx - 2, hy - 7)]
    else:
        body = [(hx, hy), (hx + 1, hy - 1), (hx + 2, hy - 2), (hx + 3, hy - 3), (hx + 4, hy - 4), (hx + 5, hy - 4), (hx + 6, hy - 5), (hx + 6, hy - 6)]
    for i, (x, y) in enumerate(body):
        put(r, x, y, 'b')
        if i < 6:
            put(r, x, y + 1, 'b')
    ex, ey = body[-1]
    for x, y in ((ex, ey - 1), (ex + 1, ey), (ex - 1, ey)):
        put(r, x, y, 'P')
    put(r, body[4][0], body[4][1], 'p')
    return outline(r)


def pulse_knuckle(hx, hy, phase):
    """분홍 건틀릿 — 주먹을 감싸고 손등에서 빛이 퍼진다."""
    r = blank()
    if phase == 'thrust':
        # 앞으로 뻗은 주먹 — 손보다 앞에 크게
        x0, y0 = hx - 1, hy - 1
        for x in range(x0, x0 + 4):
            for y in range(y0, y0 + 3):
                put(r, x, y, 'M')
        for x in range(x0, x0 + 4):
            put(r, x, y0, 'm')
        for x, y in ((x0 + 5, hy), (x0 + 6, hy - 1), (x0 + 5, hy + 1)):
            put(r, x, y, 'M')
    else:
        for x in range(hx - 2, hx + 2):
            for y in range(hy - 1, hy + 2):
                put(r, x, y, 'M')
        for x in range(hx - 2, hx + 2):
            put(r, x, hy - 1, 'm')
        for x, y in ((hx + 2, hy - 1), (hx + 3, hy), (hx + 2, hy + 1)):
            put(r, x, y, 'M')
    return outline(r)


WEAPONS = [
    ('neon_cutter', neon_cutter),
    ('signal_bow', signal_bow),
    ('arc_bat', arc_bat),
    ('pulse_knuckle', pulse_knuckle),
]

ANIMATIONS = {
    'idle': {'frames': [0, 1], 'fps': 3, 'loop': True},
    'walk': {'frames': [2, 3, 4, 5], 'fps': 8, 'loop': True},
    'attack': {'frames': [8, 9, 10], 'fps': 12, 'loop': False},
    'hurt': {'frames': [11], 'fps': 8, 'loop': False, 'hold': 0.13},
    'death': {'frames': [12, 13, 14, 15], 'fps': 6.7, 'loop': False, 'seconds': 0.6, 'note': '무기는 손에서 떨어져 그리지 않는다.'},
}


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, 'assets', 'sprites', 'characters')
    os.makedirs(out_dir, exist_ok=True)

    sheet = Image.new('RGBA', (W * COLS, H * len(WEAPONS)), (0, 0, 0, 0))
    px = sheet.load()
    for row, (wid, fn) in enumerate(WEAPONS):
        for col, (hx, hy, phase) in enumerate(FRAME_HAND):
            rows = blank() if phase is None else fn(hx, hy, phase)
            assert len(rows) == H
            for y, line in enumerate(rows):
                assert len(line) == W, (wid, col, y, len(line))
                for x, ch in enumerate(line):
                    col_hex = PALETTE[ch]
                    if col_hex is None:
                        continue
                    px[col * W + x, row * H + y] = (
                        int(col_hex[1:3], 16), int(col_hex[3:5], 16), int(col_hex[5:7], 16), 255,
                    )

    png = os.path.join(out_dir, 'weapons.png')
    sheet.save(png)

    frames = []
    for row, (wid, _) in enumerate(WEAPONS):
        for col in range(COLS):
            frames.append({
                'name': '%s_%d' % (wid, col),
                'index': row * COLS + col,
                'weapon': wid,
                'row': row,
                'col': col,
                'hand': {'x': FRAME_HAND[col][0], 'y': FRAME_HAND[col][1]},
                'drawn': FRAME_HAND[col][2] is not None,
            })

    meta = {
        'name': 'weapons',
        'source': 'docs/character-designs/ (muse player-* 4종)',
        'frameWidth': W,
        'frameHeight': H,
        'columns': COLS,
        'rows': len(WEAPONS),
        'anchor': {'x': 12, 'y': 23},
        'anchorNote': '몸 시트와 같은 앵커. 무기 손잡이는 그 프레임의 손바닥 픽셀에 맞춰 그렸다.',
        'rowOrder': [wid for wid, _ in WEAPONS],
        'layoutNote': '0-7 대기·걷기, 8-10 공격, 11 피격, 12-15 사망(무기 없음).',
        'frames': frames,
        'animations': ANIMATIONS,
    }
    with open(os.path.join(out_dir, 'weapons.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
        f.write('\n')

    bg = Image.new('RGBA', sheet.size, (26, 30, 48, 255))
    bg.alpha_composite(sheet)
    bg.resize((sheet.width * 6, sheet.height * 6), Image.NEAREST).save('/tmp/weapons-preview.png')
    print('saved', png, sheet.size)


if __name__ == '__main__':
    main()
