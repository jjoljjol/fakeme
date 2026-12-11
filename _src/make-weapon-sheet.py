#!/usr/bin/env python3
"""weapons 스프라이트 시트 생성기 — 손에 든 무기만 따로 그린 레이어.

몸 시트(player-class)는 그대로 두고, 무기만 갈아 끼운다.
  · 무기 1종 = 1행, 6프레임(몸 시트와 같은 순서: idle 0-1, walk 2-5)
  · 프레임은 24x24. 몸 셀과 같은 좌표계를 쓴다 — 손바닥 픽셀(16, 손높이)에
    무기 손잡이를 맞춰 두었으므로, 몸과 같은 앵커(12,23)로 같이 그리면 정확히 붙는다.
  · 칸 순서: assets/sprites/characters/weapons.png (144x96)

  python3 _src/make-weapon-sheet.py
필요: pip install pillow
"""
from PIL import Image
import json
import os

W = H = 24
COLS = 6

# 몸 시트와 같은 계열의 색 + 무기별 강조색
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

# 몸 시트에서 손바닥이 있는 칸 — 프레임마다 1px씩 다르다 (idle_1과 bob 프레임)
HAND_ROW = [15, 14, 15, 15, 15, 15]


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
def neon_cutter(hy):
    """청록 검 — 손에서 오른쪽 위로 뻗어 실루엣이 튄다."""
    r = blank()
    put(r, 15, hy, 'C')
    put(r, 16, hy, 'C')
    for i in range(1, 7):
        put(r, 16 + i // 2, hy - i, 'C' if i < 6 else 'c')
        put(r, 16 + i // 2, hy - i + 1, 'c')
    return outline(r)


def signal_bow(hy):
    """주황 활 — 세로로 세우고 화살을 오른쪽으로 겨눈다."""
    r = blank()
    # 활 몸통 (오른쪽으로 볼록한 D자)
    for dy in range(-7, 8):
        x = 20 - abs(dy) // 3
        put(r, x, hy + dy, 'o')
        put(r, x - 1, hy + dy, 'O' if abs(dy) < 5 else 'o')
    # 손잡이
    put(r, 16, hy, 'O')
    put(r, 17, hy, 'o')
    # 시위
    for dy in (-7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7):
        put(r, 18 - abs(dy) // 4, hy + dy, 'y')
    # 화살
    for x in range(14, 23):
        put(r, x, hy, 'y')
    put(r, 23, hy, 'O')
    return outline(r)


def arc_bat(hy):
    """보라 방망이 — 손에서 위로 굵게 뻗는다."""
    r = blank()
    body = [(16, hy), (17, hy - 1), (18, hy - 2), (19, hy - 3), (20, hy - 4), (21, hy - 4), (21, hy - 5), (22, hy - 6), (22, hy - 5)]
    for i, (x, y) in enumerate(body):
        put(r, x, y, 'b')
        if i < 6:
            put(r, x, y + 1, 'b')
    for x, y in ((8, -8), (21, -2), (19, -1)):
        pass
    # 전류 — 배트 끝에 보라 스파크
    for x, y in ((21, hy - 6), (22, hy - 3), (20, hy - 6), (22, hy - 1)):
        put(r, x, y, 'P')
    put(r, 20, hy - 4, 'p')
    return outline(r)


def pulse_knuckle(hy):
    """분홍 건틀릿 — 주먹을 감싸고 손등에서 빛이 퍼진다."""
    r = blank()
    for x in range(14, 18):
        for y in range(hy - 1, hy + 2):
            put(r, x, y, 'M')
    for x, y in ((15, hy - 1), (16, hy - 1), (17, hy - 1)):
        put(r, x, y, 'm')
    for x, y in ((19, hy - 1), (20, hy), (19, hy + 1)):
        put(r, x, y, 'M')
    return outline(r)


WEAPONS = [
    ('neon_cutter', neon_cutter),
    ('signal_bow', signal_bow),
    ('arc_bat', arc_bat),
    ('pulse_knuckle', pulse_knuckle),
]


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, 'assets', 'sprites', 'characters')
    os.makedirs(out_dir, exist_ok=True)

    sheet = Image.new('RGBA', (W * COLS, H * len(WEAPONS)), (0, 0, 0, 0))
    px = sheet.load()
    for row, (wid, fn) in enumerate(WEAPONS):
        for col, hy in enumerate(HAND_ROW):
            rows = fn(hy)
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
                'hand': {'x': 16, 'y': HAND_ROW[col]},
            })

    meta = {
        'name': 'weapons',
        'source': 'docs/character-designs/ (muse player-* 4종)',
        'frameWidth': W,
        'frameHeight': H,
        'columns': COLS,
        'rows': len(WEAPONS),
        'anchor': {'x': 12, 'y': 23},
        'anchorNote': '몸 시트와 같은 앵커. 무기 손잡이는 손바닥 픽셀 (16, hand.y)에 맞춰 그렸다.',
        'rowOrder': [wid for wid, _ in WEAPONS],
        'frames': frames,
        'animations': {
            'idle': {'frames': [0, 1], 'fps': 3},
            'walk': {'frames': [2, 3, 4, 5], 'fps': 8},
        },
    }
    with open(os.path.join(out_dir, 'weapons.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
        f.write('\n')

    bg = Image.new('RGBA', sheet.size, (26, 30, 48, 255))
    bg.alpha_composite(sheet)
    bg.resize((sheet.width * 6, sheet.height * 6), Image.NEAREST).save('/tmp/weapons-preview.png')
    print('saved', png)


if __name__ == '__main__':
    main()
