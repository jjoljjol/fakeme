#!/usr/bin/env python3
"""몹 4종 스프라이트 시트 생성기 — 신호등 / 건물 / 가로수 / 간판.

뮤즈 mob-* 그림(CHARACTER-ROSTER.md §1 역할 몹)을 24x24 도트로 옮긴다.
  · 1종 = 1파일 (assets/sprites/mobs/mob-<name>.png, 120x24)
  · 9프레임: idle 0-1, walk 2-4, 피격 5, 사망 6-8 (플레이어·보스와 같은 앵커 규칙)
  · 앵커 (12,23) = 두 발(뿌리)이 닿는 점 — 그림자·체력바 위치가 그대로 맞는다.

  python3 _src/make-mob-sheets.py
필요: pip install pillow
"""
from PIL import Image
import json
import os

W = H = 24
COLS = 9

PALETTE = {
    '.': None,
    'k': '#0b1022',     # 외곽선
    # 가로수
    'g': '#51cf66', 'G': '#2f9e44', 'd': '#1b6b2e',
    'b': '#8a5a30', 'B': '#6b4226',
    # 신호등
    'c': '#adb5bd', 'C': '#868e96', 'D': '#495057',
    'r': '#e03131', 'y': '#f59f00', 'n': '#37b24d',
    # 건물
    's': '#b9c6d6', 'S': '#8d9db3', 'T': '#5c6b80',
    'w': '#ffd43b',
    # 간판
    'p': '#f06595', 'P': '#c2255c', 'Y': '#fab005', 'L': '#fff3bf',
    # 공통
    'e': '#ffffff',
}


def blank():
    return [['.'] * W for _ in range(H)]


def rect(r, x0, y0, x1, y1, ch):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if 0 <= y < H and 0 <= x < W:
                r[y][x] = ch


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


# ---------------------------------------------------------------- 가로수 (길)
def street_tree(phase, walk):
    """초록 수관 + 화난 줄기 얼굴 + 퍼진 뿌리. 뿌리가 걷기를 만든다."""
    r = blank()
    sway = (0, 1, 0, -1, 0)[phase]          # 수관이 좌우로 흔들린다
    lift = (0, 0, 1, 0, 1)[phase]
    # 수관 — 배경 가로수보다 넓고 지저분하게 (몹으로 보이게)
    rect(r, 4 + sway, 2, 19 + sway, 3, 'G')
    rect(r, 2 + sway, 4, 21 + sway, 8, 'G')
    rect(r, 3 + sway, 9, 20 + sway, 10, 'd')
    rect(r, 6 + sway, 3, 17 + sway, 6, 'g')
    put(r, 5 + sway, 5, 'g')
    put(r, 9 + sway, 4, 'd')
    put(r, 16 + sway, 6, 'd')
    put(r, 19 + sway, 5, 'g')
    # 줄기
    rect(r, 9, 11, 14, 20, 'b')
    rect(r, 10, 11, 11, 19, 'B')
    # 화난 얼굴 — 노랗게 빛나는 눈이 몹이라는 신호
    rect(r, 8, 13, 9, 14, 'w')
    rect(r, 14, 13, 15, 14, 'w')
    put(r, 9, 13, 'r')
    put(r, 14, 13, 'r')
    put(r, 10, 16, 'B')
    rect(r, 11, 17, 13, 17, 'k')
    put(r, 10, 17, 'e')
    put(r, 14, 17, 'e')
    # 뿌리 — 프레임마다 좌우로 벌어진다
    spread = (0, 0, 1, 2, 1)[phase] if walk else (0, 0, 1, 1, 0)[phase]
    rect(r, 9 - spread, 21 + lift, 9, 22, 'B')
    rect(r, 14, 21 + lift, 14 + spread, 22, 'B')
    rect(r, 10, 21, 13, 22, 'b')
    put(r, 11, 23, 'B')
    put(r, 12, 23, 'B')
    return outline(r)


# -------------------------------------------------------------- 신호등 (공격)
def traffic_light(phase, walk):
    """키 크고 좁은 신호등. 빨간 불이 켜져 있다."""
    r = blank()
    lean = (0, 0, 1, 0, -1)[phase] if walk else (0, 1, 0, -1, 0)[phase]
    # 머리(등판)
    rect(r, 8 + lean, 2, 15 + lean, 10, 'D')
    rect(r, 9 + lean, 3, 14 + lean, 9, 'C')
    # 세 불
    rect(r, 10 + lean, 3, 13 + lean, 4, 'r')
    rect(r, 10 + lean, 5, 13 + lean, 6, 'y')
    rect(r, 10 + lean, 7, 13 + lean, 8, 'n')
    put(r, 11 + lean, 3, 'e')
    put(r, 12 + lean, 3, 'e')
    # 빨간 불 빛 — 주변으로 퍼진다
    put(r, 9 + lean, 2, 'r')
    put(r, 14 + lean, 2, 'r')
    # 목
    rect(r, 10, 10, 13, 11, 'D')
    # 기둥 — 48px에서도 보이도록 굵게
    rect(r, 9, 11, 14, 21, 'c')
    rect(r, 11, 11, 12, 20, 'C')
    # 받침
    rect(r, 7, 22, 16, 23, 'C')
    rect(r, 8, 22, 15, 22, 'c')
    return outline(r)


# --------------------------------------------------------------- 건물 (벽)
def building(phase, walk):
    """넓고 무거운 건물. 창문이 눈, 갈라진 입."""
    r = blank()
    tilt = (0, 0, 1, 0, 1)[phase] if walk else (0, 1, 0, 1, 0)[phase]
    # 몸통
    rect(r, 3, 4 + tilt, 20, 21, 'S')
    rect(r, 4, 5 + tilt, 19, 20, 's')
    rect(r, 3, 4 + tilt, 20, 6 + tilt, 'T')
    # 창문 눈
    rect(r, 7, 9 + tilt, 9, 11 + tilt, 'w')
    rect(r, 14, 9 + tilt, 16, 11 + tilt, 'w')
    put(r, 8, 9 + tilt, 'k')
    put(r, 15, 9 + tilt, 'k')
    # 갈라진 입
    rect(r, 9, 15 + tilt, 14, 16 + tilt, 'T')
    put(r, 10, 16 + tilt, 'k')
    put(r, 12, 16 + tilt, 'k')
    put(r, 13, 15 + tilt, 'k')
    # 옆 창문
    rect(r, 4, 9 + tilt, 5, 10 + tilt, 'S')
    rect(r, 18, 9 + tilt, 19, 10 + tilt, 'S')
    # 금 간 벽
    put(r, 6, 13 + tilt, 'T')
    put(r, 6, 14 + tilt, 'T')
    put(r, 17, 13 + tilt, 'T')
    # 발
    rect(r, 4, 22, 8, 22, 'T')
    rect(r, 15, 22, 19, 22, 'T')
    return outline(r)


# --------------------------------------------------------------- 간판 (유도)
def signboard(phase, walk):
    """노랑+분홍 간판. 다리가 걷기를 만든다."""
    r = blank()
    bob = (0, 0, 1, 0, 1)[phase] if walk else (0, 1, 0, 1, 0)[phase]
    step = (0, 0, 1, 0, -1)[phase] if walk else 0
    # 판
    rect(r, 4, 3 + bob, 19, 13 + bob, 'P')
    rect(r, 5, 4 + bob, 18, 12 + bob, 'Y')
    rect(r, 6, 6 + bob, 17, 7 + bob, 'p')
    rect(r, 6, 9 + bob, 17, 10 + bob, 'p')
    # 눈 — 노란 판 위의 어두운 점
    put(r, 8, 5 + bob, 'k')
    put(r, 15, 5 + bob, 'k')
    # 다리
    rect(r, 7 + step, 14 + bob, 8 + step, 21, 'D')
    rect(r, 15 - step, 14 + bob, 16 - step, 21, 'D')
    rect(r, 6 + step, 22, 9 + step, 23, 'C')
    rect(r, 14 - step, 22, 17 - step, 23, 'C')
    return outline(r)


MOBS = [
    ('street-tree', street_tree),
    ('traffic-light', traffic_light),
    ('building', building),
    ('signboard', signboard),
]

# 프레임별 (phase, walk) — 0-4 기존 대기·걷기
FRAME_PLAN = [(0, False), (1, False), (2, True), (3, True), (4, True)]


# ------------------------------------------------- 피격·사망 (기존 그림을 변형)
def shear(rows, amount, dy=0):
    """위쪽 줄을 옆으로 밀어 기우는 자세를 만든다. amount = 맨 윗줄이 밀리는 픽셀."""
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
    """세로로 눌러 담는다 — 바닥에 쓰러진 그림. h = 남길 줄 수."""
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


def hurt_frame(base):
    """5 — 위쪽이 4px 밀리고 1px 내려앉는다. 맞은 자세가 눈에 보이게."""
    return shear(base, -4, 1)


def death_frames(base):
    """6-8 — 기울다가 주저앉고 바닥에 눕는다."""
    return [shear(base, 5), squeeze(shear(base, 9), 15), squeeze(base, 6)]


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, 'assets', 'sprites', 'mobs')
    os.makedirs(out_dir, exist_ok=True)

    for name, fn in MOBS:
        base = fn(0, False)
        plan = [fn(p, w) for p, w in FRAME_PLAN] + [hurt_frame(base)] + death_frames(base)
        sheet = Image.new('RGBA', (W * COLS, H), (0, 0, 0, 0))
        px = sheet.load()
        for col, rows in enumerate(plan):
            assert len(rows) == H, (name, col)
            for y, line in enumerate(rows):
                assert len(line) == W, (name, col, y, len(line))
                for x, ch in enumerate(line):
                    col_hex = PALETTE[ch]
                    if col_hex is None:
                        continue
                    px[col * W + x, y] = (
                        int(col_hex[1:3], 16), int(col_hex[3:5], 16), int(col_hex[5:7], 16), 255,
                    )
        sheet.save(os.path.join(out_dir, 'mob-%s.png' % name))

        meta = {
            'name': 'mob-%s' % name,
            'source': 'docs/character-designs/ (muse mob-* — CHARACTER-ROSTER §1)',
            'frameWidth': W,
            'frameHeight': H,
            'columns': COLS,
            'rows': 1,
            'anchor': {'x': 12, 'y': 23},
            'anchorNote': '발밑(뿌리) 중심. 그림자와 체력바가 이 점을 기준으로 놓인다.',
            'layoutNote': '0-1 대기, 2-4 걷기, 5 피격, 6-8 사망.',
            'frames': [
                {'name': ('idle_%d' % c) if c < 2 else ('walk_%d' % (c - 2)) if c < 5 else ('hurt_0' if c == 5 else 'death_%d' % (c - 6)), 'index': c}
                for c in range(COLS)
            ],
            'animations': {
                'idle': {'frames': [0, 1], 'fps': 2, 'loop': True},
                'walk': {'frames': [2, 3, 4], 'fps': 7, 'loop': True},
                'hurt': {'frames': [5], 'fps': 8, 'loop': False, 'hold': 0.1,
                         'note': '맞은 순간 0.1초만 1프레임.'},
                'death': {'frames': [6, 7, 8], 'fps': 8.6, 'loop': False, 'seconds': 0.35,
                          'note': '사망 시 한 번. 끝나면 목록에서 빠진다. 드롭은 죽는 순간 그대로.'},
            },
        }
        with open(os.path.join(out_dir, 'mob-%s.json' % name), 'w', encoding='utf-8') as f:
            json.dump(meta, f, ensure_ascii=False, indent=2)
            f.write('\n')

    # 확인용 한 장
    prev = Image.new('RGBA', (W * COLS, H * len(MOBS)), (26, 30, 48, 255))
    for i, (name, _) in enumerate(MOBS):
        im = Image.open(os.path.join(out_dir, 'mob-%s.png' % name))
        prev.alpha_composite(im, (0, i * H))
    prev.resize((prev.width * 6, prev.height * 6), Image.NEAREST).save('/tmp/mobs-preview.png')
    print('saved 4 mob sheets to', out_dir)


if __name__ == '__main__':
    main()
