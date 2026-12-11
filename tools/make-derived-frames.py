#!/usr/bin/env python3
"""파생 프레임 생성기 — 정본 24x24 1장에서 걷기·공격·피격 프레임을 만든다.

  입력 : docs/character-designs/masters-24/<name>.png (24x24 RGBA 정본 13종)
  출력 : assets/sprites/{characters,mobs,bosses}/<name>.png (플레이어 8프레임·192x24,
         몹·보스 7프레임·168x24)
         assets/sprites/{characters,mobs,bosses}/<name>.json (같은 폴더의 기존 JSON을
         프레임 메타로 갱신한 것 — 앵커는 기존 파일에서 읽어 그대로 둔다)

  프레임 순서 (플레이어 8프레임):
    0 idle      — 정본 그대로 (A: 다리 벌림)
    1 walk_a    — B: 다리 모음. 왼쪽 다리(x<11)를 +1px, 오른쪽 다리(x>=11)를 -1px
    2 walk_b    — C: 다리 좌우 반전. 다리 영역(행 13~23)만 좌우로 뒤집어 붙인다
    3 walk_mid  — D: 반전 + 모음 (C에 모음을 적용)
                  재생은 [3,1,2,1] — 벌림 → 모음 → 반대 발 → 모음, 0.5초 한 바퀴 (fps 8).
                  다리 영역 = 행 13~23, 나누는 열 CROTCH=11. 무기 영역은 건드리지 않는다.
    4 atk_1     — 공격 준비. 클래스마다 무기·팔 블록을 뒤·위 1px만 당긴다
    5 atk_2     — 공격 타격. 무기·팔 블록을 앞으로 1px만 내민다
    6 atk_3     — 공격 복귀. 정본(idle)과 같음
    7 hurt      — 몸 전체를 1px 눌러 찌그러진 형태

  몹·보스 걷기는 지금 그대로다 (아래 5행을 좌우로 미는 2프레임).

  몹·보스는 7프레임 그대로다 (0 idle, 1·2 walk, 3·4·5 atk, 6 hurt).
  walk_mid는 플레이어만 있고 재생 순서도 플레이어 JSON에만 들어 있다.

  클래스별 공격 파생 (플레이어 4종 — 무기·팔 블록 = 정본 오른쪽의 닿지 않은 무기 뭉치):
    네온 커터(검)  : rows 5..12, x>=14. 준비 (-1,-1), 타격 (+1,+1) — 앞 대각선으로 벤다
    시그널 보우(활) : rows 0..20, x>=14. 준비 (-1, 0), 타격 (+1, 0) — 활을 당겼다 놓는다
    아크 배트(방망이): rows 6..17, x>=15. 준비 (-1,-1), 타격 (+1,+1) — 앞 아래로 휘두른다
    펄스 너클(주먹) : rows 5..10, x>=15. 준비 (-1, 0), 타격 (+1, 0) — 앞으로 뻗는다
    준비→타격 이동은 어떤 클래스도 축 방향 2px를 넘지 않는다. 몸통 기울임은 없다.
    프레임 밖으로 나가는 픽셀은 버린다(클램프로 뭉개지 않음).

  규칙:
    · 정수 픽셀만 옮긴다. 크기 변화 없음. 새 색 없음 — 원본 픽셀만 재배열한다.
    · 투명 픽셀은 옮기지 않는다.
    · 결정적이다 — 같은 입력이면 같은 출력이 나온다.

  사용:
    python3 tools/make-derived-frames.py
  필요: pip install pillow
"""
import json
import os

from PIL import Image

W = H = 24
COLS_PLAYER = 8
COLS_OTHER = 7

MASTERS = "docs/character-designs/masters-24"
OUT_DIRS = {
    "player": "assets/sprites/characters",
    "mob": "assets/sprites/mobs",
    "boss": "assets/sprites/bosses",
}

# boss-tree 정본은 자산에서 boss-street-tree로 쓰인다 (game.js BOSS_SHEETS).
NAME_MAP = {"boss-tree": "boss-street-tree"}


def kind_of(stem):
    if stem.startswith("player-"):
        return "player"
    if stem.startswith("mob-"):
        return "mob"
    return "boss"


def opaque_rows(im):
    rows = []
    for y in range(H):
        if any(im.getpixel((x, y))[3] > 0 for x in range(W)):
            rows.append(y)
    return rows


def walk_frame(im, dx):
    """아래 5행(행 19~23)만 dx만큼 민다. 위쪽은 정본 그대로."""
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    out.paste(im, (0, 0))
    for y in range(19, H):
        shifted = Image.new("RGBA", (W, 1), (0, 0, 0, 0))
        row = im.crop((0, y, W, y + 1))
        shifted.paste(row, (dx, 0))
        out.paste(shifted, (0, y))
    return out


def attack_frame(im):
    """무기 쪽 컬럼을 앞(+x) 2px 민다.

    무기 쪽 = 불투명 픽셀이 닿는 가장 오른쪽 2열.
    그 2열의 픽셀을 통째로 +2px 옮긴다 (맨 오른쪽 열은 23에 고정).
    옮기기 전에 2열을 비우므로, 끝이 그림 가장자리에 닿아 있어도
    안쪽 열의 픽셀이 빈 끝 열로 나가 보이는 차이가 생긴다.
    몸통(그 왼쪽)은 그대로 둔다.
    """
    out = im.copy()
    col_counts = [sum(1 for y in range(H) if im.getpixel((x, y))[3] > 0) for x in range(W)]
    opaque_cols = [x for x in range(W) if col_counts[x] > 0]
    if not opaque_cols:
        return out
    tip_cols = opaque_cols[-2:] if len(opaque_cols) >= 2 else opaque_cols
    tip_set = set(tip_cols)
    moved = []
    for tx in tip_cols:
        for y in range(H):
            px = im.getpixel((tx, y))
            if px[3] == 0:
                continue
            moved.append((tx, y, min(W - 1, tx + 2), px))
    for tx in tip_cols:
        for y in range(H):
            if tx in tip_set:
                out.putpixel((tx, y), (0, 0, 0, 0))
    for tx, y, nx, px in moved:
        out.putpixel((nx, y), px)
    return out


def _region(im, rows, xmin):
    """rows 범위에서 x>=xmin 인 불투명 픽셀 목록 — 무기+팔 블록."""
    return [(x, y, im.getpixel((x, y)))
            for y in rows for x in range(xmin, W)
            if im.getpixel((x, y))[3] > 0]


def _shifted_frame(im, blocks):
    """무기 블록을 각각 (dx,dy) 만큼 민다. 몸통 기울임(행 이동)은 없다.

    블록 좌표는 정본 기준 절대 오프셋이다. 다리를 포함해 나머지 픽셀은 그대로 둔다.
    프레임 밖으로 나가는 픽셀은 버린다 — 클램프로 뭉개면 픽셀이 겹쳐 모양이 깨진다.
    """
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    moved_src = set()
    for pts, _dx, _dy in blocks:
        for (x, y, _px) in pts:
            moved_src.add((x, y))
    for y in range(H):
        for x in range(W):
            if (x, y) in moved_src:
                continue
            px = im.getpixel((x, y))
            if px[3] == 0:
                continue
            out.putpixel((x, y), px)
    for pts, dx, dy in blocks:
        for (x, y, px) in pts:
            nx, ny = x + dx, y + dy
            if 0 <= nx < W and 0 <= ny < H:
                out.putpixel((nx, ny), px)
    return out


# 플레이어 클래스별 무기 블록: (행 범위, 최소 x열, 준비 오프셋, 타격 오프셋)
# 오프셋은 정본 기준 절대 이동량이다. 어떤 축도 준비↔타격 간격이 2px를 넘지 않는다.
PLAYER_ATTACK = {
    "player-neon-cutter": (range(5, 13), 14, (-1, -1), (1, 1)),
    "player-signal-bow": (range(0, 21), 14, (-1, 0), (1, 0)),
    "player-arc-bat": (range(6, 18), 15, (-1, -1), (1, 1)),
    "player-pulse-knuckle": (range(5, 11), 15, (-1, 0), (1, 0)),
}


def player_attack_frames(im, stem):
    """클래스별 공격 3프레임 (준비, 타격, 복귀=정본)."""
    rows, xmin, windup, strike = PLAYER_ATTACK[stem]
    block = _region(im, rows, xmin)
    f1 = _shifted_frame(im, [(block, windup[0], windup[1])])
    f2 = _shifted_frame(im, [(block, strike[0], strike[1])])
    return f1, f2, im.copy()


def frames_for(stem, im):
    """종류별 프레임 목록 (이름, 이미지). 플레이어만 걷기 중간 프레임 1장을 더한다."""
    idle = im.copy()
    walk_a = walk_frame(im, +1)
    walk_b = walk_frame(im, -1)
    hurt = hurt_frame(im)
    if stem in PLAYER_ATTACK:
        atk1, atk2, atk3 = player_attack_frames(im, stem)
        # 플레이어 걷기 4프레임: 0=A 벌림(정본), 1=B 모음, 2=C 반전, 3=D 반전+모음.
        # 다리 영역(행 13~23)만 건드린다. 재생 순서는 ANIMS_PLAYER.walk 참조.
        mirror = walk_mirror(im)
        return [
            ("idle", idle),
            ("walk_a", walk_narrow(im)),
            ("walk_b", mirror),
            ("walk_mid", walk_narrow(mirror)),
            ("atk_1", atk1),
            ("atk_2", atk2),
            ("atk_3", atk3),
            ("hurt", hurt),
        ]
    atk = attack_frame(im)
    return [
        ("idle", idle),
        ("walk_a", walk_a),
        ("walk_b", walk_b),
        ("atk_1", atk),
        ("atk_2", atk),
        ("atk_3", atk),
        ("hurt", hurt),
    ]


def hurt_frame(im):
    """몸 전체를 1px 눌러 찌그러뜨린다 — 정수 픽셀만.

    맨 아래 불투명 행을 지우고, 그 위 행부터 아래로 한 행씩 복사해 내려
    전체 높이를 1줄 줄인다. 색은 원본 픽셀만 쓴다.
    """
    rows = opaque_rows(im)
    if not rows:
        return im.copy()
    last = rows[-1]
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # last 행 빼고 아래로 1행씩 내려 복사 (찌그러짐)
    for y in range(H):
        if y == last:
            continue
        ny = y + 1 if y < last else y
        if ny >= H:
            continue
        row = im.crop((0, y, W, y + 1))
        out.paste(row, (0, ny))
    return out


# 플레이어 걷기 다리 영역 — 행 13~23, 나누는 열 CROTCH=11 (왼쪽 x<11, 오른쪽 x>=11)
LEG_TOP = 13
CROTCH = 11


def _move_region(im, x0, x1, y0, y1, dx, dy):
    """영역의 불투명 픽셀만 (dx,dy)만큼 옮긴다. 나머지는 정본 그대로."""
    out = im.copy()
    moved = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            c = im.getpixel((x, y))
            if c[3] == 0:
                continue
            moved.append((x, y, c))
            out.putpixel((x, y), (0, 0, 0, 0))
    for x, y, c in moved:
        nx, ny = x + dx, y + dy
        if 0 <= nx < W and 0 <= ny < H:
            out.putpixel((nx, ny), c)
    return out


def walk_narrow(im):
    """B/D — 왼쪽 다리 +1px, 오른쪽 다리 -1px (다리 영역 행 13~23만)."""
    out = _move_region(im, 0, CROTCH, LEG_TOP, H, 1, 0)
    return _move_region(out, CROTCH, W, LEG_TOP, H, -1, 0)


def walk_mirror(im):
    """C — 다리 영역만 좌우 반전해 붙인다. 위쪽 몸통은 그대로 둔다."""
    out = im.copy()
    out.paste(im.crop((0, LEG_TOP, W, H)).transpose(Image.FLIP_LEFT_RIGHT), (0, LEG_TOP))
    return out


# 애니메이션 메타 — game.js _playerFrame / _sheetFrame 이 읽는다.
# 플레이어: idle fps 1. walk는 [3,1,2,1] (벌림 → 모음 → 반대 발 → 모음) 0.5초 한 바퀴 (fps 8).
#   공격은 3프레임 합쳐 0.12초 (각 약 0.04초 → fps 25). hurt는 1프레임.
# 몹·보스: 지금 메타 그대로 — walk 2프레임 0.32초 (fps 6.25), 공격은 같은 프레임을 셋이 쓴다.
ANIMS_PLAYER = {
    "idle": {"frames": [0], "fps": 1, "loop": True},
    "walk": {"frames": [3, 1, 2, 1], "fps": 8, "loop": True},
    "attack": {"frames": [4, 5, 6], "fps": 25, "loop": False},
    "hurt": {"frames": [7], "fps": 8, "loop": False},
    "death": {"frames": [0], "fps": 8, "loop": False, "seconds": 0.35},
}
ANIMS_OTHER = {
    "idle": {"frames": [0], "fps": 1, "loop": True},
    "walk": {"frames": [1, 2], "fps": 6.25, "loop": True},
    "attack": {"frames": [3, 4, 5], "fps": 25, "loop": False},
    "hurt": {"frames": [6], "fps": 8, "loop": False},
    "death": {"frames": [0], "fps": 8, "loop": False, "seconds": 0.35},
}


def main():
    names = sorted(f[:-4] for f in os.listdir(MASTERS) if f.endswith(".png"))
    for stem in names:
        out_name = NAME_MAP.get(stem, stem)
        src = os.path.join(MASTERS, stem + ".png")
        im = Image.open(src).convert("RGBA")
        assert im.size == (W, H), f"{src} size {im.size}"
        frames = frames_for(stem, im)
        is_player = kind_of(stem) == "player"
        cols = COLS_PLAYER if is_player else COLS_OTHER
        sheet = Image.new("RGBA", (W * cols, H), (0, 0, 0, 0))
        for i, (_fname, fr) in enumerate(frames):
            sheet.paste(fr, (i * W, 0))
        out_dir = OUT_DIRS[kind_of(stem)]
        os.makedirs(out_dir, exist_ok=True)
        png_path = os.path.join(out_dir, out_name + ".png")
        json_path = os.path.join(out_dir, out_name + ".json")
        sheet.save(png_path)

        # 기존 JSON의 앵커를 그대로 읽어 메타를 갱신한다. 없으면 기본 앵커.
        meta = {}
        if os.path.exists(json_path):
            with open(json_path) as f:
                old = json.load(f)
            meta = {k: old[k] for k in ("anchor",) if k in old}
            if "anchor" not in meta and "anchorNote" in old:
                meta["anchorNote"] = old["anchorNote"]
        if "anchor" not in meta:
            rows = opaque_rows(im)
            meta["anchor"] = {"x": 11, "y": rows[-1] if rows else 23}
        new_meta = {
            "name": out_name,
            "frameWidth": W,
            "frameHeight": H,
            "columns": cols,
            "rows": 1,
            "anchor": meta["anchor"],
            "frames": [
                {"name": fname, "index": i} for i, (fname, _fr) in enumerate(frames)
            ],
            "animations": ANIMS_PLAYER if is_player else ANIMS_OTHER,
        }
        with open(json_path, "w") as f:
            json.dump(new_meta, f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"{out_name}: {png_path} + {json_path} anchor={meta['anchor']}")


if __name__ == "__main__":
    main()
