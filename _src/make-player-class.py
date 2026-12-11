#!/usr/bin/env python3
"""player-class 스프라이트 시트 생성기 (뮤즈 'player-neon-cutter' 그림 기반).

뮤즈 그림(1600x1600, 배경 없음)에서 배경을 지우고 팔레트를 뽑은 뒤,
24x24 도트 6프레임(idle 2 + walk 4)으로 찍어 8열 격자(192x24)로 저장한다.

  python3 _src/make-player-class.py [참고그림.webp]

참고 그림이 없으면 팔레트(REF_PALETTE)만으로 그린다.
필요: pip install pillow numpy scipy
"""
from PIL import Image
import json
import os
import sys

W = H = 24
COLS = 8

# ---------------------------------------------------------------- 팔레트 (12색)
# 뮤즈 그림 'player-neon-cutter'에서 뽑은 색. 12색으로 줄였다.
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


# ------------------------------------------------------- 참고 그림: 배경 지우기
def load_reference(path):
    """가장자리에서 같은 색 번지기(flood fill)로 배경을 지운다.

    · 배경은 거의 흰색 크림색이다. 가장자리에서 시작해 '밝은' 픽셀만 번진다.
    · 캐릭터 안쪽의 흰 셔츠는 바깥과 이어지지 않아 지워지지 않는다.
    """
    from collections import deque
    import numpy as np
    from scipy import ndimage as ndi

    im = Image.open(path).convert('RGB')
    a = np.asarray(im)
    h, w, _ = a.shape
    bright = a.min(axis=2) > 200
    bg = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if bright[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if bright[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((x, y))
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and not bg[ny, nx] and bright[ny, nx]:
                bg[ny, nx] = True
                q.append((nx, ny))

    rgba = np.asarray(im).copy()
    rgba[bg] = 255
    out = np.dstack([rgba, np.where(bg, 0, 255).astype(np.uint8)])

    # 큰 청록 휘돌림(스킬 이펙트)은 24px에서 형태를 삼킨다 — 지운다.
    r, g, b = (out[..., i].astype(int) for i in range(3))
    fx = ((g > 190) & (b > 200) & (r < 185) & (g >= r + 40)) | ((b - r >= 25) & (b > 228))
    out[..., 3] = np.where(fx, 0, out[..., 3])

    # 남은 조각 중 어둡고 큰 것만 캐릭터로 남긴다
    op = out[..., 3] > 0
    lab, n = ndi.label(op, structure=np.ones((3, 3), int))
    lum = out[..., 0] * 0.299 + out[..., 1] * 0.587 + out[..., 2] * 0.114
    keep = np.zeros_like(op)
    for i in range(1, n + 1):
        m = lab == i
        if int(m.sum()) >= 400 and float(lum[m].mean()) < 150:
            keep |= m
    out[..., 3] = np.where(keep, out[..., 3], 0)
    return Image.fromarray(out, 'RGBA')


def extract_palette(img, colors=12):
    """참고 그림에서 색 12개를 뽑는다 (문서·검증용)."""
    q = img.convert('RGB').quantize(colors=colors, method=Image.MEDIANCUT)
    pal = q.getpalette()[: colors * 3]
    counts = sorted(q.getcolors(), reverse=True)
    out = []
    for cnt, idx in counts:
        out.append('#%02x%02x%02x' % tuple(pal[idx * 3: idx * 3 + 3]))
    return out


# ---------------------------------------------------------------- 그리기 도구

def blank():
    return [['.'] * W for _ in range(H)]


def rect(rows, x0, y0, x1, y1, ch):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if 0 <= y < H and 0 <= x < W:
                rows[y][x] = ch


def outline(rows):
    """실루엣 바깥에 1px 어두운 테파리를 두른다."""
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


# ---------------------------------------------------------------- 한 프레임
# 사람 하나: 검은 머리 · 남색 재킷 · 흰 셔츠 · 바지 · 흰 운동화 · 네온 칼
# 다리 자세 4종과 칼 든 손 높이로 걷기를 만든다. 원본을 늘리거나 찌그러뜨리지 않는다.
def build(legs, arm, bob=0):
    r = blank()
    y0 = 2 + bob

    # 머리 — 머리카락이 위를 덮고 얼굴이 아래. 위 모서리를 깎아 각진 느낌을 줄다.
    rect(r, 8, y0, 13, y0, 'h')
    rect(r, 7, y0 + 1, 14, y0 + 4, 'h')
    rect(r, 7, y0 + 3, 7, y0 + 5, 'h')
    rect(r, 14, y0 + 3, 14, y0 + 5, 'h')
    rect(r, 8, y0 + 4, 13, y0 + 8, 's')
    rect(r, 8, y0 + 8, 13, y0 + 8, 'S')

    # 목
    rect(r, 10, y0 + 9, 11, y0 + 9, 'S')

    # 몸통 — 재킷 + 흰 셔츠 (셔츠는 가슴 가운데만)
    rect(r, 6, 11 + bob, 15, 16 + bob, 'j')
    rect(r, 10, 11 + bob, 12, 16 + bob, 'w')
    rect(r, 6, 11 + bob, 8, 15 + bob, 'j')
    rect(r, 13, 11 + bob, 15, 15 + bob, 'j')
    rect(r, 6, 11 + bob, 6, 16 + bob, 'J')   # 광원 쪽 결

    # 왼팔은 몸 옆에 붙이고, 오른팔은 칼을 든 높이
    rect(r, 5, 12 + bob, 5, 15 + bob, 'j')
    hy = (14 if arm else 15) + bob
    rect(r, 16, hy - 2, 16, hy, 'j')
    rect(r, 15, hy, 16, hy, 's')

    # 다리 — 자세마다 위치가 달라진다
    if legs == 'stand':
        rect(r, 8, 17 + bob, 10, 21 + bob, 'p')
        rect(r, 12, 17 + bob, 14, 21 + bob, 'p')
        rect(r, 7, 22 + bob, 10, 22 + bob, 'w')
        rect(r, 12, 22 + bob, 15, 22 + bob, 'w')
    elif legs == 'left':
        rect(r, 7, 17 + bob, 9, 21 + bob, 'p')
        rect(r, 11, 17 + bob, 13, 20 + bob, 'p')
        rect(r, 6, 22 + bob, 9, 22 + bob, 'w')
        rect(r, 11, 21 + bob, 14, 21 + bob, 'w')
    elif legs == 'right':
        rect(r, 9, 17 + bob, 11, 20 + bob, 'p')
        rect(r, 12, 17 + bob, 14, 21 + bob, 'p')
        rect(r, 8, 21 + bob, 11, 21 + bob, 'w')
        rect(r, 12, 22 + bob, 15, 22 + bob, 'w')
    else:  # pass — 두 발 모임
        rect(r, 9, 17 + bob, 11, 21 + bob, 'p')
        rect(r, 12, 17 + bob, 14, 21 + bob, 'p')
        rect(r, 9, 22 + bob, 11, 22 + bob, 'w')
        rect(r, 12, 22 + bob, 14, 22 + bob, 'w')

    r = outline(r)

    # 디테일 — 외곽선 위에 다시 찍어 형태를 세밀하게 한다
    r[y0 + 5][8] = 'h'
    r[y0 + 5][14] = 'h'
    r[y0 + 6][9] = 'k'          # 눈
    r[y0 + 6][12] = 'k'
    r[y0 + 3][10] = 'H'         # 머리카락 하이라이트
    r[y0 + 3][11] = 'H'
    r[11 + bob][10] = 'w'       # 셔츠 긺
    r[11 + bob][9] = 'J'        # 재킷 라펠

    # 네온 칼 — 오른손에서 오른쪽 위로. 실루엣이 옆으로 튀게 한다.
    hx, hy2 = 16, hy
    blade = [(hx - 1, hy2), (hx, hy2 - 1), (hx + 1, hy2 - 2), (hx + 2, hy2 - 3), (hx + 3, hy2 - 4), (hx + 4, hy2 - 5)]
    for i, (x, y) in enumerate(blade):
        core = 'C' if 0 < i < len(blade) - 1 else 'c'
        for dx, dy, ch in ((0, 0, core), (0, 1, 'c')):   # 2px 두께
            if 0 <= y + dy < H and 0 <= x + dx < W:
                r[y + dy][x + dx] = ch
    return [''.join(row) for row in r]


FRAMES = [
    ('idle_0', build('stand', False)),
    ('idle_1', build('stand', True)),
    ('walk_0', build('left', False)),
    ('walk_1', build('pass', True, 1)),
    ('walk_2', build('right', False)),
    ('walk_3', build('pass', True, 1)),
]


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, 'assets', 'sprites', 'characters')
    os.makedirs(out_dir, exist_ok=True)

    ref = sys.argv[1] if len(sys.argv) > 1 else None
    if ref and os.path.exists(ref):
        img = load_reference(ref)
        print('참고 그림 팔레트:', extract_palette(img))

    sheet = Image.new('RGBA', (W * COLS, H), (0, 0, 0, 0))
    px = sheet.load()
    for i, (name, rows) in enumerate(FRAMES):
        assert len(rows) == H, (name, len(rows))
        for y, line in enumerate(rows):
            assert len(line) == W, (name, y, len(line))
            for x, ch in enumerate(line):
                col = PALETTE[ch]
                if col is None:
                    continue
                px[i * W + x, y] = (int(col[1:3], 16), int(col[3:5], 16), int(col[5:7], 16), 255)

    png = os.path.join(out_dir, 'player-class.png')
    sheet.save(png)

    meta = {
        'name': 'player-class',
        'source': 'docs/character-designs/ (muse player-neon-cutter)',
        'frameWidth': W,
        'frameHeight': H,
        'columns': COLS,
        'rows': 1,
        'anchor': {'x': 12, 'y': 23},
        'anchorNote': '발밑 중심. 프레임 왼쪽 위가 (0,0)이고 x=12, y=23이 두 발이 닿는 점.',
        'frames': [{'name': n, 'index': i} for i, (n, _) in enumerate(FRAMES)],
        'animations': {
            'idle': {'frames': [0, 1], 'fps': 3},
            'walk': {'frames': [2, 3, 4, 5], 'fps': 8},
        },
    }
    with open(os.path.join(out_dir, 'player-class.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
        f.write('\n')

    # 확인용 확대본 (레포에는 넣지 않는다)
    bg = Image.new('RGBA', (W * COLS, H), (26, 30, 48, 255))
    bg.alpha_composite(sheet)
    bg.resize((W * COLS * 8, H * 8), Image.NEAREST).save('/tmp/player-sheet-preview.png')
    print('saved', png)


if __name__ == '__main__':
    main()
