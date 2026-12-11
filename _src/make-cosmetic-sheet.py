#!/usr/bin/env python3
"""cosmetic-head 스프라이트 시트 생성기 — 머리 슬롯 외형 아이템.

몸 시트(player-class) 위에 얹는 레이어다. 능력치에는 손대지 않는다.
  · 1행 = 외형 1종, 6프레임(몸 시트와 같은 순서: idle 0-1, walk 2-5)
  · 몸 셀과 같은 좌표계 — 머리(머리카락 x 7..14, y 2..6) 위에 얹도록 찍었다.
    몸과 같은 앵커(12,23)로 같이 그리면 걷기·대기 어느 프레임에서도 머리에 붙는다.
  · 칸 순서: assets/sprites/characters/cosmetic-head.png (144x24)

  python3 _src/make-cosmetic-sheet.py
필요: pip install pillow
"""
from PIL import Image
import json
import os

W = H = 24
COLS = 6

PALETTE = {
    '.': None,
    'k': '#0b1022',     # 외곽선 (몸 시트와 같은 색)
    'r': '#b8322a',     # 비니 어두운 빨강
    'R': '#d9483b',     # 비니 밝은 빨강 (접은 단)
}

# 몸 시트에서 머리가 bob만큼 내려가는 프레임 — 모자도 같이 내려간다
HEAD_DY = [0, 0, 0, 1, 0, 1]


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


def red_beanie(dy):
    """빨간 비니 — 둥근 머리 위에 얹고 아래는 접은 단."""
    r = blank()
    y0 = 2 + dy
    # 윗부분 (둥글게)
    for x in range(8, 14):
        put(r, x, y0 - 1, 'r')
    for x in range(7, 15):
        put(r, x, y0, 'r')
    # 접은 단 (밝은 빨강)
    for x in range(7, 15):
        put(r, x, y0 + 1, 'R')
    for x in range(7, 15):
        put(r, x, y0 + 2, 'r')
    # 세로 결 — 니트 느낌
    for x in (9, 12):
        put(r, x, y0, 'R')
    return outline(r)


COSMETICS = [
    ('red_beanie', red_beanie),
]


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, 'assets', 'sprites', 'characters')
    os.makedirs(out_dir, exist_ok=True)

    sheet = Image.new('RGBA', (W * COLS, H * len(COSMETICS)), (0, 0, 0, 0))
    px = sheet.load()
    for row, (cid, fn) in enumerate(COSMETICS):
        for col, dy in enumerate(HEAD_DY):
            rows = fn(dy)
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
        'anchorNote': '몸 시트와 같은 앵커. 머리 좌표(머리카락 x 7..14, y 2..6) 위에 얹었다.',
        'rowOrder': [cid for cid, _ in COSMETICS],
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
        'animations': {
            'idle': {'frames': [0, 1], 'fps': 3},
            'walk': {'frames': [2, 3, 4, 5], 'fps': 8},
        },
    }
    with open(os.path.join(out_dir, 'cosmetic-head.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
        f.write('\n')

    bg = Image.new('RGBA', (W * COLS, H), (26, 30, 48, 255))
    bg.alpha_composite(sheet)
    bg.resize((W * COLS * 8, H * 8), Image.NEAREST).save('/tmp/cosmetic-preview.png')
    print('saved', png)


if __name__ == '__main__':
    main()
