#!/usr/bin/env python3
"""boss-street-lord 스프라이트 시트 생성기 (보스 '거리의 군주').

Muse의 참고 그림(docs/character-designs/...class-neon-cutter-tree...)에서 뽑은
색으로 24x24 도트를 직접 찍는다. 8열 격자 한 줄(192x24)로 저장한다.

  idle 2프레임 + walk 4프레임 = 6프레임 (7,8번 칸은 비움)
  프레임 이름(idle_*/walk_*)은 그대로 둔다 — 읽는 쪽이 이름을 쓰지 않고 인덱스만 쓴다.

다시 뽑기:  python3 _src/make-boss-street-lord.py
필요:        pip install pillow
"""
from PIL import Image
import json
import os

W = H = 24
COLS = 8

# 참고 그림에서 뽑은 색 (배경 베이지 제외)
PALETTE = {
    '.': None,          # 투명
    'k': '#12232e',     # 외곽선
    'g': '#9dff5a',     # 잎 밝은 (적보다 밝게)
    'G': '#3ef06a',     # 잎 중간
    'd': '#0aa63c',     # 잎 그늘
    'b': '#e0a868',     # 껍질 밝은 (적보다 밝게)
    'B': '#b87a44',     # 껍질 중간
    'D': '#8a5a30',     # 껍질 그늘
    'e': '#a8fff0',     # 눈 (네온)
    'n': '#d8fff8',     # 칼날 심
    'N': '#2fd8c8',     # 칼날
    'm': '#0e8f86',     # 칼날 그늘
}

# ---------------------------------------------------------------- 기본 몸통
# 머리(나무 수관) + 몸통 + 팔. 다리는 프레임마다 따로 붙인다.
BODY = [
    '........................',
    '........kkkkkkkk........',
    '......kkggggggGGkk......',
    '.....kggggggggggGGk.....',
    '....kggggggggggggGGk....',
    '....kggggggggggggGGk....',
    '....kgggggggggggGGGk....',
    '....kgggggggggGGGGGk....',
    '.....kggggggGGGGGGk.....',
    '......kkgggGGGGGkk......',
    '........kbbbbbk.........',
    '........kbebebk.........',
    '........kbbbbbk.........',
    '.......kkbbbbbkk........',
    '......kbbbbbbbbbk.......',
    '....kkbBbbbbbbbbBkk.....',
    '....kkbBbbbbbbbbBkk.....',
    '.....kbbbbbbbbbbbbk.....',
    '......kDDDDDDDDDDk......',
]

# 다리 모양 4종 (y19~y23)
LEGS = {
    'stand': [
        '......kbbk...kbbk.......',
        '......kbbk...kbbk.......',
        '......kbbk...kbbk.......',
        '......kBBk...kBBk.......',
        '......kkkk...kkkk.......',
    ],
    'pass': [
        '......kbbk...kbbk.......',
        '......kbbk...kbbk.......',
        '.......kbbk.kbbk........',
        '.......kBBk.kBBk........',
        '.......kkkk.kkkk........',
    ],
    'left': [
        '.....kbbk.....kbbk......',
        '.....kbbk.....kbbk......',
        '....kbbk.......kbbk.....',
        '....kBBk.......kBBk.....',
        '....kkkk.......kkkk.....',
    ],
    'right': [
        '.......kbbk..kbbk.......',
        '.......kbbk..kbbk.......',
        '......kbbk....kbbk......',
        '......kBBk....kBBk......',
        '......kkkk....kkkk......',
    ],
}

# 왼손 네온 칼날 (x1~x6, y9~y17). 몸통 위에 덧그린다.
BLADE = {
    (22, 6): 'N', (23, 6): 'm',
    (22, 7): 'n', (23, 7): 'N',
    (21, 8): 'n', (22, 8): 'N',
    (20, 9): 'n', (21, 9): 'N', (22, 9): 'N',
    (20, 10): 'N', (21, 10): 'N', (22, 10): 'm',
    (19, 11): 'N', (20, 11): 'N',
    (19, 12): 'N', (20, 12): 'm',
    (18, 13): 'N', (19, 13): 'm',
    (18, 14): 'm',
}


def build(body, legs, blade=True, drop=0):
    """body(19줄) + legs(5줄) = 24줄. drop은 상체를 아래로 미는 픽셀 수."""
    rows = [['.'] * W for _ in range(H)]
    top = body
    if drop:
        top = ['.' * W] * drop + body[:-drop]
    for y, line in enumerate(top):
        for x, ch in enumerate(line):
            rows[y][x] = ch
    for i, line in enumerate(legs):
        y = 19 + i
        for x, ch in enumerate(line):
            if ch != '.':
                rows[y][x] = ch
    if blade:
        for (x, y), ch in BLADE.items():
            rows[y + drop][x] = ch
    return add_outline([''.join(r) for r in rows])


def add_outline(rows):
    """바깥에 어두운 테두리를 한 겹 더 둘러 2px 외곽선으로 만든다."""
    out = [list(r) for r in rows]
    for y in range(H):
        for x in range(W):
            if rows[y][x] != '.':
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and rows[ny][nx] not in ('.', 'k'):
                    out[y][x] = 'k'
                    break
    return [''.join(r) for r in out]


BASE = build(BODY, LEGS['stand'], True, 0)


def shear(rows, amount, dy=0):
    """위쪽 줄을 옆으로 밀어 기우는 자세를 만든다."""
    out = [['.'] * W for _ in range(H)]
    for y in range(H):
        dx = int(round(amount * (H - 1 - y) / (H - 1)))
        for x in range(W):
            ch = rows[y][x]
            if ch == '.':
                continue
            nx, ny = x + dx, y + dy
            if 0 <= nx < W and 0 <= ny < H:
                out[ny][nx] = ch
    return [''.join(r) for r in out]


def squeeze(rows, h, dy=0):
    """세로로 눌러 담는다 — 바닥에 쓰러진 그림."""
    out = [['.'] * W for _ in range(H)]
    for y in range(h):
        sy = int(y * H / h)
        for x in range(W):
            ch = rows[sy][x]
            if ch == '.':
                continue
            ny = H - h + y + dy
            if 0 <= ny < H:
                out[ny][x] = ch
    return [''.join(r) for r in out]


# 행 0: 대기·걷기 (0-5) + 예비 (6-7)
# 행 1: 피격 (8) + 사망 (9-11)
FRAMES = [
    ('idle_0', build(BODY, LEGS['stand'], True, 0)),
    ('idle_1', build(BODY, LEGS['stand'], True, 1)),
    ('walk_0', build(BODY, LEGS['left'], True, 0)),
    ('walk_1', build(BODY, LEGS['pass'], True, 1)),
    ('walk_2', build(BODY, LEGS['right'], True, 0)),
    ('walk_3', build(BODY, LEGS['pass'], True, 1)),
    ('idle_0b', build(BODY, LEGS['stand'], True, 0)),
    ('idle_1b', build(BODY, LEGS['stand'], True, 1)),
    ('hurt_0', shear(BASE, -2, -1)),
    ('death_0', shear(BASE, 5)),
    ('death_1', squeeze(shear(BASE, 9), 15)),
    ('death_2', squeeze(BASE, 6)),
]


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, 'assets', 'sprites', 'bosses')
    os.makedirs(out_dir, exist_ok=True)

    sheet = Image.new('RGBA', (W * COLS, H * 2), (0, 0, 0, 0))
    px = sheet.load()
    for i, (name, rows) in enumerate(FRAMES):
        assert len(rows) == H, (name, len(rows))
        cx, cy = i % COLS, i // COLS
        for y, line in enumerate(rows):
            assert len(line) == W, (name, y, len(line))
            for x, ch in enumerate(line):
                col = PALETTE[ch]
                if col is None:
                    continue
                r = int(col[1:3], 16)
                g = int(col[3:5], 16)
                b = int(col[5:7], 16)
                px[cx * W + x, cy * H + y] = (r, g, b, 255)

    png = os.path.join(out_dir, 'boss-street-lord.png')
    sheet.save(png)

    meta = {
        'name': 'boss-street-lord',
        'source': 'docs/character-designs/ (class-neon-cutter 나무 그림 — 보스로 승급)',
        'frameWidth': W,
        'frameHeight': H,
        'columns': COLS,
        'rows': 2,
        'anchor': {'x': 12, 'y': 23},
        'anchorNote': '발밑 중심. 프레임 왼쪽 위가 (0,0)이고 x=12, y=23이 두 발이 닿는 점.',
        'layoutNote': '행 0 = 대기·걷기(0-5) + 예비(6-7), 행 1 = 피격(8)·사망(9-11).',
        'frames': [{'name': n, 'index': i, 'row': i // COLS, 'col': i % COLS} for i, (n, _) in enumerate(FRAMES)],
        'animations': {
            'idle': {'frames': [0, 1], 'fps': 3, 'loop': True},
            'walk': {'frames': [2, 3, 4, 5], 'fps': 8, 'loop': True},
            'hurt': {'frames': [8], 'fps': 8, 'loop': False, 'hold': 0.1},
            'death': {'frames': [9, 10, 11], 'fps': 3.75, 'loop': False, 'seconds': 0.8,
                      'note': '보스는 조금 길게 0.8초. 끝나면 목록에서 빠진다.'},
        },
    }
    with open(os.path.join(out_dir, 'boss-street-lord.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
        f.write('\n')

    # 확인용 4배 확대본 (레포에는 넣지 않는다)
    sheet.resize((W * COLS * 4, H * 2 * 4), Image.NEAREST).save('/tmp/boss-sheet-preview.png')
    print('saved', png)


if __name__ == '__main__':
    main()
