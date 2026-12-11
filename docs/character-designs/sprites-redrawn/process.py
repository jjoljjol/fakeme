#!/usr/bin/env python3
"""Post-process generated fakeme sprites (numpy-vectorized):
1. key out background (magenta, else dominant border color) -> transparency
2. quantize every opaque pixel to nearest of the 12 palette colors
3. crop to bbox, fit into a 24x24 master (NEAREST), upscale 4x -> 96x96
"""
import os, json
from collections import Counter
import numpy as np
from PIL import Image

PALETTE = [
    ("#1b2330", (0x1B, 0x23, 0x30)),
    ("#3c4655", (0x3C, 0x46, 0x55)),
    ("#6b4a2a", (0x6B, 0x4A, 0x2A)),
    ("#2f9e44", (0x2F, 0x9E, 0x44)),
    ("#40c057", (0x40, 0xC0, 0x57)),
    ("#7db4dc", (0x7D, 0xB4, 0xDC)),
    ("#5a6473", (0x5A, 0x64, 0x73)),
    ("#c2bba9", (0xC2, 0xBB, 0xA9)),
    ("#d6cfbd", (0xD6, 0xCF, 0xBD)),
    ("#ffffff", (0xFF, 0xFF, 0xFF)),
    ("#f472b6", (0xF4, 0x72, 0xB6)),
    ("#fde047", (0xFD, 0xE0, 0x47)),
]
PAL = np.array([c for _, c in PALETTE], dtype=np.float32)
PAL_HEX = [h for h, _ in PALETTE]

RAW = os.path.expanduser("~/workspace/fakeme-daylight/sprites-redrawn/raw")
OUT = os.path.expanduser("~/workspace/fakeme-daylight/sprites-redrawn")
MASTERS = os.path.join(OUT, "masters-24")
os.makedirs(MASTERS, exist_ok=True)

SPRITES = [
    "player-neon-cutter", "player-signal-bow", "player-arc-bat", "player-pulse-knuckle",
    "mob-traffic-light", "mob-building", "mob-street-tree", "mob-signboard",
    "boss-apartment", "boss-traffic-light", "boss-building", "boss-tree", "boss-signboard",
]

def find_raw(name):
    for f in os.listdir(RAW):
        if f.startswith(f"media-generation-{name}-") and f.endswith(".png"):
            return os.path.join(RAW, f)
    raise FileNotFoundError(name)

report = {}
for name in SPRITES:
    path = find_raw(name)
    arr = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    h, w, _ = arr.shape
    # magenta share on a strided sample
    sample = arr[::8, ::8]
    dmag = np.sqrt(((sample - np.array([255, 0, 255], dtype=np.float32)) ** 2).sum(axis=2))
    mag_frac = float((dmag < 120).mean())
    if mag_frac > 0.4:
        bg = np.array([255, 0, 255], dtype=np.float32)
        bg_mode, bg_thresh = f"magenta {mag_frac:.0%}", 120.0
    else:
        border = np.concatenate([
            arr[0, :, :].reshape(-1, 3), arr[-1, :, :].reshape(-1, 3),
            arr[:, 0, :].reshape(-1, 3), arr[:, -1, :].reshape(-1, 3)])
        # dominant border color via rounding to 16-step bins
        bins = (border // 16).astype(np.int32)
        keys, counts = np.unique(bins, axis=0, return_counts=True)
        dom = keys[counts.argmax()] * 16 + 8
        bg = dom.astype(np.float32)
        bg_mode, bg_thresh = "dominant-border", 60.0

    d_bg = np.sqrt(((arr - bg) ** 2).sum(axis=2))
    keep = d_bg >= bg_thresh
    # quantize kept pixels to nearest palette color
    flat = arr.reshape(-1, 3)
    keep_flat = keep.reshape(-1)
    idx = np.zeros(flat.shape[0], dtype=np.int64)
    if keep_flat.any():
        px = flat[keep_flat]
        d = ((px[:, None, :] - PAL[None, :, :]) ** 2).sum(axis=2)
        idx[keep_flat] = d.argmin(axis=1)
    quant = PAL[idx].reshape(h, w, 3).astype(np.uint8)
    alpha = np.where(keep, 255, 0).astype(np.uint8)
    out = np.dstack([quant, alpha])
    im = Image.fromarray(out, "RGBA")
    bbox = im.getbbox()
    if bbox is None:
        print(f"{name}: EMPTY after keying (bg_mode={bg_mode})")
        report[name] = {"error": "empty", "bg_mode": bg_mode, "size": [w, h]}
        continue
    cropped = im.crop(bbox)
    cw, ch = cropped.size
    scale = min(24 / cw, 24 / ch)
    nw, nh = max(1, round(cw * scale)), max(1, round(ch * scale))
    small = cropped.resize((nw, nh), Image.NEAREST)
    master = Image.new("RGBA", (24, 24), (0, 0, 0, 0))
    master.paste(small, ((24 - nw) // 2, (24 - nh) // 2))
    big = master.resize((96, 96), Image.NEAREST)
    master.save(os.path.join(MASTERS, f"{name}.png"))
    big.save(os.path.join(OUT, f"{name}.png"))
    mcount = Counter()
    for p in master.getdata():
        if p[3] > 0:
            mcount["#%02x%02x%02x" % p[:3]] += 1
    raw_used = Counter()
    for i, c in enumerate(idx[keep_flat]):
        raw_used[PAL_HEX[c]] += 1
    report[name] = {
        "raw_size": [w, h], "bg_mode": bg_mode,
        "bg_color": "#%02x%02x%02x" % tuple(int(v) for v in bg),
        "bbox": list(bbox), "fit": [nw, nh],
        "opaque_px_raw": int(keep.sum()),
        "master_colors": dict(mcount),
        "raw_colors": dict(raw_used),
    }
    print(f"{name}: {w}x{h} bg={bg_mode} bbox={bbox} fit={nw}x{nh} "
          f"opaque={int(keep.sum())} master_colors={len(mcount)} {sorted(mcount)}", flush=True)

with open(os.path.join(OUT, "process-report.json"), "w") as f:
    json.dump(report, f, indent=2)
print("DONE")
