#!/usr/bin/env python3
"""파생 프레임 생성기 — 정본 24x24 1장에서 걷기·공격·피격 프레임을 만든다.

  입력 : docs/character-designs/masters-24/<name>.png (24x24 RGBA 정본 13종)
  출력 : assets/sprites/{characters,mobs,bosses}/<name>.png (120x24, 5프레임 가로)
         assets/sprites/{characters,mobs,bosses}/<name>.json (같은 폴더의 기존 JSON을
         프레임 메타로 갱신한 것 — 앵커는 기존 파일에서 읽어 그대로 둔다)

  프레임 순서 (5프레임):
    0 idle   — 정본 그대로
    1 walk_a — 아래 5행(행 19~23)만 오른쪽 1px
    2 walk_b — 아래 5행만 왼쪽 1px
    3 attack — 무기 쪽(가장 오른쪽에 닿은 열)을 앞(+x) 2px 민 형태. 몸통은 그대로
    4 hurt   — 몸 전체를 위아래로 1px 눌러 찌그러진 형태 (맨 아래 행을 빈 채로 두고
               한 행 아래로 복사해 1px 낮게 찌그러뜨리는 것이 아니라,
               아래에서 이동한 픽셀이 위쪽 행과 겹쳐 한 줄이 줄어든 형태)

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
COLS = 5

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


FRAMES = [
    ("idle", lambda im: im.copy()),
    ("walk_a", lambda im: walk_frame(im, +1)),
    ("walk_b", lambda im: walk_frame(im, -1)),
    ("attack", attack_frame),
    ("hurt", hurt_frame),
]

# 애니메이션 메타 — game.js _playerFrame / _sheetFrame 이 읽는다.
# idle fps 1, walk 는 0.32초 주기로 2프레임 번갈이 (fps = 2/0.32), attack/hurt 는 1프레임.
ANIMS = {
    "idle": {"frames": [0], "fps": 1, "loop": True},
    "walk": {"frames": [1, 2], "fps": 6.25, "loop": True},
    "attack": {"frames": [3], "fps": 8, "loop": False},
    "hurt": {"frames": [4], "fps": 8, "loop": False},
    "death": {"frames": [0], "fps": 8, "loop": False, "seconds": 0.35},
}


def main():
    names = sorted(f[:-4] for f in os.listdir(MASTERS) if f.endswith(".png"))
    for stem in names:
        out_name = NAME_MAP.get(stem, stem)
        src = os.path.join(MASTERS, stem + ".png")
        im = Image.open(src).convert("RGBA")
        assert im.size == (W, H), f"{src} size {im.size}"
        sheet = Image.new("RGBA", (W * COLS, H), (0, 0, 0, 0))
        for i, (_fname, fn) in enumerate(FRAMES):
            sheet.paste(fn(im), (i * W, 0))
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
            "columns": COLS,
            "rows": 1,
            "anchor": meta["anchor"],
            "frames": [
                {"name": fname, "index": i} for i, (fname, _fn) in enumerate(FRAMES)
            ],
            "animations": ANIMS,
        }
        with open(json_path, "w") as f:
            json.dump(new_meta, f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"{out_name}: {png_path} + {json_path} anchor={meta['anchor']}")


if __name__ == "__main__":
    main()
