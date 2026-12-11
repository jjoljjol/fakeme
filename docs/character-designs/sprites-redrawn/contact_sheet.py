#!/usr/bin/env python3
"""Build contact sheet: 13 rows, each: label | 24x24 master (native) | 96x96 deliverable."""
import os
from PIL import Image, ImageDraw, ImageFont

OUT = os.path.expanduser("~/workspace/fakeme-daylight/sprites-redrawn")
MASTERS = os.path.join(OUT, "masters-24")
SPRITES = [
    "player-neon-cutter", "player-signal-bow", "player-arc-bat", "player-pulse-knuckle",
    "mob-traffic-light", "mob-building", "mob-street-tree", "mob-signboard",
    "boss-apartment", "boss-traffic-light", "boss-building", "boss-tree", "boss-signboard",
]
LABELS = {
    "player-neon-cutter": "P1 neon-cutter",
    "player-signal-bow": "P2 signal-bow",
    "player-arc-bat": "P3 arc-bat",
    "player-pulse-knuckle": "P4 pulse-knuckle",
    "mob-traffic-light": "M1 traffic-light",
    "mob-building": "M2 building",
    "mob-street-tree": "M3 street-tree",
    "mob-signboard": "M4 signboard LURE",
    "boss-apartment": "B1 apartment",
    "boss-traffic-light": "B2 traffic-light",
    "boss-building": "B3 building",
    "boss-tree": "B4 tree",
    "boss-signboard": "B5 signboard",
}
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 20)
    font_s = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 15)
except Exception:
    font = ImageFont.load_default()
    font_s = font

ROW_H, LABEL_W, COL24_W, COL96_W = 104, 250, 64, 112
W = LABEL_W + COL24_W + COL96_W + 32
H = 48 + ROW_H * len(SPRITES) + 8
sheet = Image.new("RGB", (W, H), (0xD6, 0xCF, 0xBD))
d = ImageDraw.Draw(sheet)
d.text((16, 12), "fakeme sprites redrawn — 24x24 master | 96x96 deliverable", fill=(0x1B, 0x23, 0x30), font=font_s)
for i, name in enumerate(SPRITES):
    y = 48 + i * ROW_H
    d.text((16, y + 38), LABELS[name], fill=(0x1B, 0x23, 0x30), font=font_s)
    m = Image.open(os.path.join(MASTERS, f"{name}.png")).convert("RGBA")
    big = Image.open(os.path.join(OUT, f"{name}.png")).convert("RGBA")
    # 24x24 at native size, centered in its column, on white chip for visibility
    x24 = LABEL_W + (COL24_W - 24) // 2
    chip24 = Image.new("RGBA", (48, 48), (255, 255, 255, 255))
    chip24.alpha_composite(m, ((48 - 24) // 2, (48 - 24) // 2))
    sheet.paste(chip24.convert("RGB"), (LABEL_W + 8, y + 28))
    # 96x96 deliverable, composited on game-ground beige so transparency reads true
    tile96 = Image.new("RGBA", (96, 96), (0xC2, 0xBB, 0xA9, 255))
    tile96.alpha_composite(big)
    sheet.paste(tile96.convert("RGB"), (LABEL_W + COL24_W + 8, y + 4))
    d.line([(0, y + ROW_H - 1), (W, y + ROW_H - 1)], fill=(0x5A, 0x64, 0x73), width=1)
sheet.save(os.path.join(OUT, "contact-sheet.png"))
print(f"contact-sheet {W}x{H} saved")
