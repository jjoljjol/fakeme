#!/usr/bin/env python3
"""cosmetic-head 스프라이트 시트 생성기 — 머리 슬롯 외형 아이템.

몸 시트(player-class) 위에 얹는 레이어다. 능력치에는 손대지 않는다.
  · 1행 = 외형 1종, 16칸(몸 시트와 같은 프레임 번호)
      0-7 대기·걷기, 8-10 공격, 11 피격, 12-15 사망
  · 몸 셀과 같은 좌표계 — 그 프레임의 머리 위에 얹도록 찍었다.
    몸과 같은 앵커(12,23)로 같이 그리면 어느 프레임에서도 머리에 붙는다.
  · 칸 순서: assets/sprites/characters/cosmetic-head.png (384x24)

  python3 _src/make-cosmetic-sheet.py
필요: pip install pillow
"""
from PIL import Image
import json
import os

W = H = 24
COLS = 16

PALETTE = {
    '.': None,
    'k': '#0b1022',     # 외곽선 (몸 시트와 같은 색)
    'r': '#b8322a',     # 비니 어두운 빨강
    'R': '#d9483b',     # 비니 밝은 빨강 (접은 단)
}

# 프레임 번호 → (머리 왼쪽 위 x, y, 눕는 프레임인가)
#  좌표는 몸 시트 그 프레임의 머리 픽셀과 같다.
FRAME_HEAD = [
    (7, 2, False),    # 0 idle_0
    (7, 2, False),    # 1 idle_1
    (7, 2, False),    # 2 walk_0
    (7, 3, False),    # 3 walk_1
    (7, 2, False),    # 4 walk_2
    (7, 3, False),    # 5 walk_3
    (7, 2, False),    # 6 idle_0b
    (7, 2, False),    # 7 idle_1b
    (6, 2, False),    # 8 attack_0
    (8, 2, False),    # 9 attack_1
    (7, 2, False),    # 10 attack_2
    (6, 2, False),    # 11 hurt_0
    (5, 3, False),    # 12 death_0
    (5, 8, False),    # 13 death_1
    (3, 16, True),    # 14 death_2 — 누운 머리
    (3, 19, True),    # 15 death_3 — 완전히 누움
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


def red_beanie(x0, y0):
    """빨간 비니 — 둥근 머리 위에 얹고 아래는 접은 단."""
    r = blank()
    for x in range(x0 + 1, x0 + 7):
        put(r, x, y0 - 1, 'r')
    for x in range(x0, x0 + 8):
        put(r, x, y0, 'r')
    for x in range(x0, x0 + 8):
        put(r, x, y0 + 1, 'R')
    for x in range(x0, x0 + 8):
        put(r, x, y0 + 2, 'r')
    for x in (x0 + 2, x0 + 5):
        put(r, x, y0, 'R')
    return outline(r)


def red_beanie_flat(x0, y0):
    """누운 자세의 비니 — 옆으로 눌린 모양."""
    r = blank()
    for x in range(x0, x0 + 8):
        put(r, x, y0, 'r')
    for x in range(x0 + 1, x0 + 7):
        put(r, x, y0 + 1, 'R')
    for x in range(x0 + 2, x0 + 6):
        put(r, x, y0 + 2, 'r')
    return outline(r)


COSMETICS = [
    ('red_beanie', True),
]

ANIMATIONS = {
    'idle': {'frames': [0, 1], 'fps': 3, 'loop': True},
    'walk': {'frames': [2, 3, 4, 5], 'fps': 8, 'loop': True},
    'attack': {'frames': [8, 9, 10], 'fps': 12, 'loop': False},
    'hurt': {'frames': [11], 'fps': 8, 'loop': False, 'hold': 0.13},
    'death': {'frames': [12, 13, 14, 15], 'fps': 6.7, 'loop': False, 'seconds': 0.6},
}


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, 'assets', 'sprites', 'characters')
    os.makedirs(out_dir, exist_ok=True)

    sheet = Image.new('RGBA', (W * COLS, H * len(COSMETICS)), (0, 0, 0, 0))
    px = sheet.load()
    for row, (cid, _) in enumerate(COSMETICS):
        for col, (x0, y0, lying) in enumerate(FRAME_HEAD):
            rows = red_beanie_flat(x0, y0) if lying else red_beanie(x0, y0)
            assert len(rows) == H
            for y, line in enumerate(rows):
                assert len(line) == W, (cid, col, y, len(line))
                for x, ch in enumerate(line):
                    col_hex = PALETTE[ch]
                    if col_hex is None:
                        continue
                    px[col * W + x, row * H + y] = (
                        int(col_hex[1:3], 16), int(col_hex[3:5], 16), int(col_hex[5:7], 16), 255,
                    )

    png = os.path.join(out_dir, 'cosmetic-head.png')
    sheet.save(png)

    meta = {
        'name': 'cosmetic-head',
        'source': 'docs/character-designs/ (muse player-cosmetics-proof)',
        'frameWidth': W,
        'frameHeight': H,
        'columns': COLS,
        'rows': len(COSMETICS),
        'anchor': {'x': 12, 'y': 23},
        'anchorNote': '몸 시트와 같은 앵커. 그 프레임의 머리 좌표 위에 얹었다.',
        'rowOrder': [cid for cid, _ in COSMETICS],
        'layoutNote': '0-7 대기·걷기, 8-10 공격, 11 피격, 12-15 사망.',
        'items': {
            'red_beanie': {
                'slot': 'head',
                'name': {'ko': '빨간 비니', 'en': 'RED BEANIE'},
                'desc': {'ko': '머리에 쓰는 빨간 니트 비니. 겉모습만 바뀝니다.', 'en': 'A red knit beanie. Looks only.'},
            },
        },
        'frames': [
            {'name': '%s_%d' % (cid, col), 'index': row * COLS + col, 'item': cid, 'row': row, 'col': col}
            for row, (cid, _) in enumerate(COSMETICS) for col in range(COLS)
        ],
        'animations': ANIMATIONS,
    }
    with open(os.path.join(out_dir, 'cosmetic-head.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
        f.write('\n')

    bg = Image.new('RGBA', sheet.size, (26, 30, 48, 255))
    bg.alpha_composite(sheet)
    bg.resize((sheet.width * 8, sheet.height * 8), Image.NEAREST).save('/tmp/cosmetic-preview.png')
    print('saved', png, sheet.size)


if __name__ == '__main__':
    main()
