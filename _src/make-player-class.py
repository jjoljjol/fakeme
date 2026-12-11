#!/usr/bin/env python3
"""player-class 스프라이트 시트 생성기 (뮤즈 'player-neon-cutter' 그림 기반).

24x24 도트. 8칸 격자 2행 = 192x48.

  행 0 (0..7)  idle 0-1 · walk 2-5 · 예비 6-7
  행 1 (8..15) 공격 8-10 · 피격 11 · 사망 12-15

무기·외형 레이어도 같은 16칸 순서를 써서 한 프레임 번호로 셋을 같이 그린다.

  python3 _src/make-player-class.py

필요: pip install pillow
"""
from PIL import Image
import json
import os

W = H = 24
COLS = 8
ROWS = 2

# ---------------------------------------------------------------- 팔레트 (12색)
PALETTE = {
    '.': None,          # 투명
    'k': '#0b1022',     # 외곽선 (남색 검정)
    'h': '#1a2340',     # 머리카락
    'H': '#33436e',     # 머리카락 하이라이트
    'j': '#1e2b4d',     # 재킷 (남색)
    'J': '#33578f',     # 재킷 밝은 결
    'w': '#eef3fa',     # 흰 셔츠
    's': '#f2c9a0',     # 피부
    'S': '#d29468',     # 피부 그늘
    'p': '#131b2e',     # 바지
    'c': '#4fe3f2',     # 네온 칼날
    'C': '#c6fbff',     # 칼날 심
}


def blank():
    return [['.'] * W for _ in range(H)]


def rect(rows, x0, y0, x1, y1, ch):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if 0 <= y < H and 0 <= x < W:
                rows[y][x] = ch


def outline(rows):
    """실루엣 바깥에 1px 어두운 테두리를 두른다."""
    out = [r[:] for r in rows]
    for y in range(H):
        for x in range(W):
            if rows[y][x] != '.':
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and rows[ny][nx] not in ('.', 'k'):
                    out[y][x] = 'k'
                    break
    return out


def head(r, x0, y0):
    """머리 — 머리카락이 위를 덮고 얼굴이 아래."""
    rect(r, x0 + 1, y0, x0 + 6, y0, 'h')
    rect(r, x0, y0 + 1, x0 + 7, y0 + 4, 'h')
    rect(r, x0, y0 + 3, x0, y0 + 5, 'h')
    rect(r, x0 + 7, y0 + 3, x0 + 7, y0 + 5, 'h')
    rect(r, x0 + 1, y0 + 4, x0 + 6, y0 + 8, 's')
    rect(r, x0 + 1, y0 + 8, x0 + 6, y0 + 8, 'S')


def face(r, x0, y0):
    """외곽선 위에 다시 찍는 눈·머리 하이라이트."""
    r[y0 + 5][x0 + 1] = 'h'
    r[y0 + 5][x0 + 7] = 'h'
    r[y0 + 6][x0 + 2] = 'k'
    r[y0 + 6][x0 + 5] = 'k'
    r[y0 + 3][x0 + 3] = 'H'
    r[y0 + 3][x0 + 4] = 'H'


def torso(r, x0, y0):
    """몸통 — 재킷 + 가운데 흰 셔츠 (x0..x0+9, y0..y0+5)."""
    rect(r, x0, y0, x0 + 9, y0 + 5, 'j')
    rect(r, x0 + 4, y0, x0 + 6, y0 + 5, 'w')
    rect(r, x0, y0, x0, y0 + 5, 'J')


# ---------------------------------------------------------------- 다리 자세
def legs(r, kind, bob=0):
    if kind == 'stand':
        rect(r, 8, 17 + bob, 10, 21 + bob, 'p')
        rect(r, 12, 17 + bob, 14, 21 + bob, 'p')
        rect(r, 7, 22 + bob, 10, 22 + bob, 'w')
        rect(r, 12, 22 + bob, 15, 22 + bob, 'w')
    elif kind == 'left':
        rect(r, 7, 17 + bob, 9, 21 + bob, 'p')
        rect(r, 11, 17 + bob, 13, 20 + bob, 'p')
        rect(r, 6, 22 + bob, 9, 22 + bob, 'w')
        rect(r, 11, 21 + bob, 14, 21 + bob, 'w')
    elif kind == 'right':
        rect(r, 9, 17 + bob, 11, 20 + bob, 'p')
        rect(r, 12, 17 + bob, 14, 21 + bob, 'p')
        rect(r, 8, 21 + bob, 11, 21 + bob, 'w')
        rect(r, 12, 22 + bob, 15, 22 + bob, 'w')
    elif kind == 'wide':      # 공격 자세 — 앞발을 크게 내딛는다
        rect(r, 6, 17 + bob, 8, 20 + bob, 'p')
        rect(r, 12, 17 + bob, 14, 21 + bob, 'p')
        rect(r, 5, 21 + bob, 8, 21 + bob, 'w')
        rect(r, 12, 22 + bob, 15, 22 + bob, 'w')
    elif kind == 'fold':      # 무릎이 꺾여 주저앉음
        rect(r, 8, 17 + bob, 10, 19 + bob, 'p')
        rect(r, 12, 17 + bob, 14, 19 + bob, 'p')
        rect(r, 6, 20 + bob, 10, 21 + bob, 'w')
        rect(r, 11, 20 + bob, 15, 21 + bob, 'w')
    else:  # pass
        rect(r, 9, 17 + bob, 11, 21 + bob, 'p')
        rect(r, 12, 17 + bob, 14, 21 + bob, 'p')
        rect(r, 9, 22 + bob, 11, 22 + bob, 'w')
        rect(r, 12, 22 + bob, 14, 22 + bob, 'w')


# ---------------------------------------------------------------- 서 있는 자세
def build(legsKind, arm, bob=0):
    r = blank()
    y0 = 2 + bob
    head(r, 7, y0)
    rect(r, 10, y0 + 9, 11, y0 + 9, 'S')          # 목
    torso(r, 6, 11 + bob)
    rect(r, 5, 12 + bob, 5, 15 + bob, 'j')        # 왼팔
    hy = (14 if arm else 15) + bob
    rect(r, 16, hy - 2, 16, hy, 'j')              # 오른팔
    rect(r, 15, hy, 16, hy, 's')                  # 손바닥
    legs(r, legsKind, bob)
    r = outline(r)
    face(r, 7, y0)
    r[11 + bob][10] = 'w'
    r[11 + bob][9] = 'J'
    return [''.join(row) for row in r]


# ---------------------------------------------------------------- 공격 3프레임
def atk_wind():
    """8 — 어깨를 뒤로 빼고 칼을 머리 옆으로 높이 든다."""
    r = blank()
    head(r, 6, 2)
    rect(r, 9, 11, 10, 11, 'S')
    torso(r, 5, 11)
    rect(r, 4, 12, 4, 15, 'j')
    # 오른팔을 위로: 어깨(13..15,11) → 손(14,10). 머리(6..13)와 겹치지 않는다
    rect(r, 13, 11, 15, 11, 'j')
    rect(r, 14, 10, 14, 10, 's')
    legs(r, 'wide')
    r = outline(r)
    face(r, 6, 2)
    r[11][9] = 'w'
    return [''.join(row) for row in r]


def atk_strike():
    """9 — 몸을 앞으로 밀고 칼을 뻗는다."""
    r = blank()
    head(r, 8, 2)
    rect(r, 11, 11, 12, 11, 'S')
    torso(r, 7, 11)
    rect(r, 6, 12, 6, 14, 'j')
    # 오른팔: 어깨(15,11) → 주먹(17,13). 칸(24px) 안에 칼날이 들어가도록 짧게 뻗는다
    rect(r, 15, 11, 16, 12, 'j')
    rect(r, 17, 13, 17, 13, 's')
    legs(r, 'wide')
    r = outline(r)
    face(r, 8, 2)
    r[11][12] = 'w'
    return [''.join(row) for row in r]


def atk_recover():
    """10 — 손을 거의 되돌리고 어깨만 조금 앞."""
    r = blank()
    head(r, 7, 2)
    rect(r, 10, 11, 11, 11, 'S')
    torso(r, 6, 11)
    rect(r, 5, 12, 5, 15, 'j')
    rect(r, 15, 12, 16, 13, 'j')
    rect(r, 16, 14, 17, 14, 's')
    legs(r, 'stand')
    r = outline(r)
    face(r, 7, 2)
    r[11][10] = 'w'
    return [''.join(row) for row in r]


# ---------------------------------------------------------------- 피격 1프레임
def hurt():
    """11 — 뒤로 젖혀지고 팔이 들린다. 0.13초만 보여 준다."""
    r = blank()
    head(r, 6, 2)
    rect(r, 9, 11, 10, 11, 'S')
    torso(r, 5, 12)
    # 양팔이 위로 튄다
    rect(r, 3, 9, 3, 12, 'j')
    rect(r, 2, 8, 3, 8, 's')
    rect(r, 14, 8, 15, 10, 'j')
    rect(r, 15, 7, 16, 7, 's')
    legs(r, 'left')
    r = outline(r)
    face(r, 6, 2)
    return [''.join(row) for row in r]


# ---------------------------------------------------------------- 사망 4프레임
def death_stagger():
    """12 — 머리부터 뒤로 젖혀진다."""
    r = blank()
    head(r, 5, 3)
    rect(r, 8, 12, 9, 12, 'S')
    torso(r, 4, 12)
    rect(r, 2, 9, 2, 12, 'j')
    rect(r, 13, 8, 14, 11, 'j')
    rect(r, 14, 7, 15, 7, 's')
    legs(r, 'left', 1)
    r = outline(r)
    face(r, 5, 3)
    return [''.join(row) for row in r]


def death_kneel():
    """13 — 무릎이 꺾여 주저앉는다."""
    r = blank()
    head(r, 5, 8)
    rect(r, 8, 17, 9, 17, 'S')
    torso(r, 4, 17)
    rect(r, 2, 18, 2, 20, 'j')
    rect(r, 13, 18, 14, 19, 'j')
    legs(r, 'fold', 3)
    r = outline(r)
    face(r, 5, 8)
    return [''.join(row) for row in r]


def death_fall():
    """14 — 옆으로 쓰러지는 중. 머리는 왼쪽 아래."""
    r = blank()
    # 누운 머리
    rect(r, 4, 16, 9, 16, 'h')
    rect(r, 3, 17, 10, 19, 'h')
    rect(r, 4, 20, 9, 21, 's')
    # 몸통이 기울어진다
    rect(r, 10, 18, 17, 21, 'j')
    rect(r, 12, 19, 15, 21, 'w')
    # 다리
    rect(r, 17, 20, 20, 21, 'p')
    rect(r, 18, 22, 21, 22, 'w')
    r = outline(r)
    for x in (5, 8):
        r[19][x] = 'h'
    return [''.join(row) for row in r]


def death_flat():
    """15 — 완전히 누운 마지막 프레임."""
    r = blank()
    rect(r, 4, 19, 9, 19, 'h')
    rect(r, 3, 20, 10, 21, 'h')
    rect(r, 4, 22, 8, 22, 's')
    rect(r, 10, 21, 16, 22, 'j')
    rect(r, 12, 22, 15, 22, 'j')
    rect(r, 17, 22, 20, 22, 'p')
    rect(r, 19, 23, 22, 23, 'w')
    r = outline(r)
    r[21][5] = 'h'
    r[21][8] = 'h'
    return [''.join(row) for row in r]


# 행 0: idle 0-1, walk 2-5, 예비 6-7
ROW0 = [
    ('idle_0', build('stand', False)),
    ('idle_1', build('stand', True)),
    ('walk_0', build('left', False)),
    ('walk_1', build('pass', True, 1)),
    ('walk_2', build('right', False)),
    ('walk_3', build('pass', True, 1)),
    ('idle_0b', build('stand', False)),
    ('idle_1b', build('stand', True)),
]
# 행 1: 공격 3, 피격 1, 사망 4
ROW1 = [
    ('attack_0', atk_wind()),
    ('attack_1', atk_strike()),
    ('attack_2', atk_recover()),
    ('hurt_0', hurt()),
    ('death_0', death_stagger()),
    ('death_1', death_kneel()),
    ('death_2', death_fall()),
    ('death_3', death_flat()),
]
FRAMES = ROW0 + ROW1

ANIMATIONS = {
    'idle': {'frames': [0, 1], 'fps': 3, 'loop': True},
    'walk': {'frames': [2, 3, 4, 5], 'fps': 8, 'loop': True},
    'attack': {
        'frames': [8, 9, 10], 'fps': 12, 'loop': False,
        'note': '기본 공격 1회마다 한 번. 길이는 그 무기의 쿨다운과 같다.',
    },
    'hurt': {
        'frames': [11], 'fps': 8, 'loop': False, 'hold': 0.13,
        'note': '맞은 순간 0.13초만 1프레임. 무적 시간과는 무관.',
    },
    'death': {
        'frames': [12, 13, 14, 15], 'fps': 6.7, 'loop': False, 'seconds': 0.6,
        'note': '사망 시 한 번. 끝나면 결과 화면이 뜬다.',
    },
}


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, 'assets', 'sprites', 'characters')
    os.makedirs(out_dir, exist_ok=True)

    sheet = Image.new('RGBA', (W * COLS, H * ROWS), (0, 0, 0, 0))
    px = sheet.load()
    for i, (name, rows) in enumerate(FRAMES):
        assert len(rows) == H, (name, len(rows))
        for y, line in enumerate(rows):
            assert len(line) == W, (name, y, len(line))
            for x, ch in enumerate(line):
                col = PALETTE[ch]
                if col is None:
                    continue
                cx, cy = i % COLS, i // COLS
                px[cx * W + x, cy * H + y] = (
                    int(col[1:3], 16), int(col[3:5], 16), int(col[5:7], 16), 255,
                )

    png = os.path.join(out_dir, 'player-class.png')
    sheet.save(png)

    meta = {
        'name': 'player-class',
        'source': 'docs/character-designs/ (muse player-neon-cutter)',
        'frameWidth': W,
        'frameHeight': H,
        'columns': COLS,
        'rows': ROWS,
        'anchor': {'x': 12, 'y': 23},
        'anchorNote': '발밑 중심. 프레임 왼쪽 위가 (0,0)이고 x=12, y=23이 두 발이 닿는 점. 사망 프레임도 같은 앵커를 쓴다(몸이 앵커 왼쪽으로 눕는다).',
        'layoutNote': '행 0 = 대기·걷기(0-5) + 예비(6-7), 행 1 = 공격(8-10)·피격(11)·사망(12-15).',
        'frames': [{'name': n, 'index': i, 'row': i // COLS, 'col': i % COLS} for i, (n, _) in enumerate(FRAMES)],
        'animations': ANIMATIONS,
    }
    with open(os.path.join(out_dir, 'player-class.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
        f.write('\n')

    bg = Image.new('RGBA', sheet.size, (26, 30, 48, 255))
    bg.alpha_composite(sheet)
    bg.resize((sheet.width * 8, sheet.height * 8), Image.NEAREST).save('/tmp/player-sheet-preview.png')
    print('saved', png, sheet.size)


if __name__ == '__main__':
    main()
