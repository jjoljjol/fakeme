/* =========================================================================
 * src/data/sprites.js — 코드 픽셀 스프라이트 + SpriteBank (A5: data.js에서 이동)
 *  · 값은 하나도 바꾸지 않았다. 이동만 했다(James 소유 영역).
 * ========================================================================= */

export const SPRITES = {
  hero_cutter: {
    w: 16, h: 16,
    palette: { '.': null, 'k': '#0a0c14', 'c': '#0891b2', 'h': '#1f6f7a', 's': '#f2c49b', 'm': '#12303c', 'd': '#0a1a22' },
    rows: [
      '................',
      '............kc..',
      '......kkkk..kc..',
      '.....khhhhk.kc..',
      '.....khsshk.kc..',
      '.....ksksks.kc..',
      '.....kssssk.kc..',
      '......kssk..kc..',
      '...kkmmmmmkkck..',
      '..kmmmmmmmmmck..',
      '..kmmkmmmmmkck..',
      '..kskmmmmmksck..',
      '...kmmmmmmmk....',
      '...kddk.kddk....',
      '...kddk.kddk....',
      '...kkk...kkk....',
    ],
  },
  hero_bow: {
    w: 16, h: 16,
    palette: { '.': null, 'k': '#0a0c14', 'b': '#ea580c', 'h': '#7a3a10', 's': '#f2c49b', 'm': '#3a2416', 'd': '#1e120a' },
    rows: [
      '................',
      '...........kk...',
      '..........kbk...',
      '......kkkk.kbk..',
      '.....khhhhk kbk.',
      '.....khsshk.kbk.',
      '.....ksksks.kbk.',
      '.....kssssk.kbk.',
      '...kkmmmmmkkbk..',
      '..kmmmmmmmmkbk..',
      '..kmmkmmmmmkbk..',
      '..kskmmmmmksbk..',
      '...kmmmmmmmkbk..',
      '...kddk.kddkbk..',
      '...kddk.kddk.k..',
      '...kkk...kkk....',
    ],
  },
  hero_bat: {
    w: 16, h: 16,
    palette: { '.': null, 'k': '#0a0c14', 'b': '#7c3aed', 'h': '#3a1a66', 's': '#f2c49b', 'm': '#22122e', 'd': '#140a1c' },
    rows: [
      '................',
      '..........kk....',
      '......kkkkbb....',
      '.....khhhhkbk...',
      '.....khsshkbb...',
      '.....ksksksbb...',
      '.....ksssskbb...',
      '......ksskbbb...',
      '...kkmmmmmkkbk..',
      '..kmmmmmmmmmbk..',
      '..kmmkmmmmmkbk..',
      '..kskmmmmmksbk..',
      '...kmmmmmmmk....',
      '...kddk.kddk....',
      '...kddk.kddk....',
      '...kkk...kkk....',
    ],
  },
  hero_knuckle: {
    w: 16, h: 16,
    palette: { '.': null, 'k': '#0a0c14', 'w': '#db2777', 'h': '#ff88b8', 's': '#f2c49b', 'm': '#32122a', 'd': '#1c0a18' },
    rows: [
      '................',
      '................',
      '......kkkk......',
      '.....khhhhk.....',
      '.....khsshk.....',
      '.....ksksks.....',
      '.....kssssk.....',
      '......kssk......',
      '...kkmmmmmkk....',
      '..kmmmmmmmmmk...',
      '..kwwkmmmmkwk...',
      '..kwwkmmmmkwk...',
      '...kmmmmmmmk....',
      '...kddk.kddk....',
      '...kddk.kddk....',
      '...kkk...kkk....',
    ],
  },
  mob_glitch: {
    w: 16, h: 16,
    palette: { '.': null, 'k': '#08120f', 'c': '#3ef2a0', 'a': '#0d7a52', 'w': '#e9fff6' },
    rows: [
      '................',
      '................',
      '................',
      '......kkkk......',
      '....kkcccckk....',
      '...kccccaacck...',
      '..kcccwccwccck..',
      '..kcccccccccck..',
      '.kccccccccccck..',
      '.kccckccckcccck.',
      '.kccccccccccck..',
      '..kccccccccck...',
      '...kkccccckk....',
      '.....kkkkk......',
      '................',
      '................',
    ],
  },
  mob_drone: {
    w: 16, h: 16,
    palette: { '.': null, 'k': '#0a0c14', 'b': '#7a8bff', 'w': '#ff4d6d' },
    rows: [
      '................',
      '................',
      '..k..........k..',
      '..kk..kkkk..kk..',
      '..kbkkbbbbkkbk..',
      '...kbbbbbbbbk...',
      '...kbbwbbwbbk...',
      '....kbbbbbbk....',
      '.....kkbbkk.....',
      '......k..k......',
      '.......kk.......',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  mob_shadow: {
    w: 16, h: 16,
    palette: { '.': null, 'k': '#05070d', 'r': '#2c3a58', 'w': '#ff3355' },
    rows: [
      '................',
      '................',
      '......kkkk......',
      '.....krrrrk.....',
      '....krrrrrrk....',
      '....krwkrwkr....',
      '....krrrrrrk....',
      '.....krrrrk.....',
      '...kkkrrrrkkk...',
      '..krrkrrrrkrrk..',
      '..krrkrrrrkrrk..',
      '..krrkrrrrkrrk..',
      '...kkkrrrrkkk...',
      '....krr..rrk....',
      '....krr..rrk....',
      '....kkk..kkk....',
    ],
  },
  mob_ghoul: {
    w: 16, h: 16,
    palette: { '.': null, 'k': '#0c0a10', 'g': '#64748b', 'w': '#ffd166' },
    rows: [
      '................',
      '................',
      '.....kkkkk......',
      '....kgggggk.....',
      '....kgwgwgk.....',
      '....kgggggk.....',
      '.....kgggk......',
      '...kkgggggkk....',
      '..kgggggggggk...',
      '..kgggggggggk...',
      '..kgkgggggkgk...',
      '..kkkgggggkkk...',
      '....kgggggk.....',
      '....kgg.kggk....',
      '....kgg.kggk....',
      '....kkk.kkk.....',
    ],
  },
  mob_wraith: {
    w: 16, h: 16,
    palette: { '.': null, 'k': '#081018', 'w': '#38bdf8' },
    rows: [
      '................',
      '......kkkk......',
      '.....kwwwwk.....',
      '....kwwwwwwk....',
      '....kwwkkwwk....',
      '....kwwkkwwk....',
      '....kwwwwwwk....',
      '.....kwwwwk.....',
      '....kwwwwwwk....',
      '...kwwwwwwwwk...',
      '...kwwwwwwwwk...',
      '...kwwwwwwwwk...',
      '....kwwwwwwk....',
      '....kwkwwkwk....',
      '.....k.kk.k.....',
      '................',
    ],
  },
  mob_ogre: {
    w: 24, h: 24,
    palette: { '.': null, 'k': '#100c08', 'o': '#d9a05b', 'd': '#6b4a2a', 'w': '#ff4d6d' },
    rows: [
      '........................',
      '.......kkkkkkkk.........',
      '......koooooooook.......',
      '.....koooooooooook......',
      '.....koowkookwoook......',
      '.....koooooooooook......',
      '......koooooooook.......',
      '...kkkkoooooooookkkk....',
      '..kddkkoooooooookkddk...',
      '..kddkkooooooooookddk...',
      '..kddkkooooooooookddk...',
      '...kkkkoooooooookkkk....',
      '......koooooooook.......',
      '......kdddddddk.........',
      '......kdddddddk.........',
      '.....kddk..kddk.........',
      '.....kddk..kddk.........',
      '.....kddk..kddk.........',
      '.....kkk....kkk.........',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
    ],
  },
  boss_warden: {
    w: 24, h: 24,
    palette: { '.': null, 'k': '#08060f', 'b': '#4b3a8f', 'w': '#ff2d6f', 'p': '#0891b2' },
    rows: [
      '........................',
      '...kk..............kk...',
      '..kwwk....kkkk....kwwk..',
      '..kwwkk..kbbbbk..kkwwk..',
      '...kwwwkkbbbbbbkkwwwk...',
      '....kkwwkbbbbbbkwwkk....',
      '......kkbbbbbbbbkk......',
      '.....kbbbbbbbbbbbbk.....',
      '....kbbbwwbbbbwwbbbk....',
      '....kbbbwwbbbbwwbbbk....',
      '....kbbbbbbbbbbbbbbk....',
      '.....kbbbbbbbbbbbbk.....',
      '......kbbbbbbbbbbk......',
      '....kkkbbbbbbbbbbkkk....',
      '...kppkbbbbbbbbbbkppk...',
      '...kppkbbbbbbbbbbkppk...',
      '....kkkbbbbbbbbbbkkk....',
      '.......kbbbbbbbbk.......',
      '.......kbbbbbbbbk.......',
      '......kbbk....kbbk......',
      '......kbbk....kbbk......',
      '......kbbk....kbbk......',
      '......kkkk....kkkk......',
      '........................',
    ],
  },
  item_shard: {
    w: 8, h: 8,
    palette: { '.': null, 'k': '#062028', 'c': '#0891b2', 'w': '#eaffff' },
    rows: [
      '...kk...',
      '..kcck..',
      '.kcccwk.',
      'kccwwwck',
      '.kcwwck.',
      '..kcck..',
      '...kk...',
      '........',
    ],
  },
  item_hp: {
    w: 10, h: 10,
    palette: { '.': null, 'k': '#1a0508', 'r': '#ff4d6d', 'w': '#ffe3e3', 'd': '#a3203a' },
    rows: [
      '..kkkkkk..',
      '.krrrrrrk.',
      '.krrwwrrk.',
      '.krwwwwrk.',
      '.krrwwrrk.',
      '.krrwwrrk.',
      '.krrrrrrk.',
      '.kddddddk.',
      '.kddddddk.',
      '..kkkkkk..',
    ],
  },
  item_mp: {
    w: 10, h: 10,
    palette: { '.': null, 'k': '#040a1a', 'b': '#2563eb', 'w': '#dcecff', 'd': '#2a4fa0' },
    rows: [
      '..k....k..',
      '..kkkkkk..',
      '.kbbbbbbk.',
      '.kbbwwbbk.',
      '.kbwwwwbk.',
      '.kbbwwbbk.',
      '.kbbwwbbk.',
      '.kbbbbbbk.',
      '.kddddddk.',
      '..kkkkkk..',
    ],
  },
  item_book: {
    w: 16, h: 16,
    palette: { '.': null, 'k': '#061018', 'b': '#173a4d', 'c': '#0891b2', 'w': '#0d2233' },
    rows: [
      '................',
      '..kkkkkkkkkkkk..',
      '..kbbbbbbbbbbk..',
      '..kbccccccccbk..',
      '..kbcbbbbbbcbk..',
      '..kbcbkkkkbcbk..',
      '..kbcbkcckbcbk..',
      '..kbcbkcckbcbk..',
      '..kbcbkkkkbcbk..',
      '..kbcbbbbbbcbk..',
      '..kbccccccccbk..',
      '..kbbbbbbbbbbk..',
      '..kkkkkkkkkkkk..',
      '...kwk....kwk...',
      '....k......k....',
      '................',
    ],
  },
  item_awaken: {
    w: 16, h: 16,
    palette: { '.': null, 'k': '#1a1206', 'g': '#d97706', 'w': '#fff6d6' },
    rows: [
      '................',
      '.......kk.......',
      '......kggk......',
      '.....kggggk.....',
      '....kgwggwgk....',
      '...kggggggggk...',
      '..kgwggggggwgk..',
      '..kggggggggggk..',
      '..kggggggggggk..',
      '..kgwggggggwgk..',
      '...kggggggggk...',
      '....kgggggggk...',
      '.....kggggk.....',
      '......kggk......',
      '.......kk.......',
      '................',
    ],
  },
  item_relic: {
    w: 16, h: 16,
    palette: { '.': null, 'k': '#100a1c', 'v': '#7c3aed', 'w': '#f0e0ff' },
    rows: [
      '................',
      '......kkkk......',
      '.....kvvvvk.....',
      '....kvvwwvvk....',
      '...kvvwwwwvvk...',
      '..kvvwwvvwwvvk..',
      '..kvwwvvvvwwvk..',
      '..kvvwwvvwwvvk..',
      '...kvvwwwwvvk...',
      '....kvvwwvvk....',
      '.....kvvvvk.....',
      '......kkkk......',
      '.......kk.......',
      '................',
      '................',
      '................',
    ],
  },
};

export class SpriteBank {
  constructor() {
    this._cache = new Map();
    this._silhouette = new Map();
    /* 외부 PNG 시트 — 이름 → { ready, failed, frames, meta } */
    this._sheets = new Map();
  }

  /* PNG + JSON 시트를 읽어 프레임별 캔버스로 잘라 둔다.
     실패해도 게임은 멈추지 않는다 — 호출한 쪽이 정적 매트릭스로 폴백한다. */
  loadSheet(name, pngUrl, jsonUrl) {
    if (this._sheets.has(name)) return this._sheets.get(name);
    const entry = { ready: false, failed: false, frames: [], meta: null };
    this._sheets.set(name, entry);
    fetch(jsonUrl)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('json ' + r.status))))
      .then((meta) => {
        entry.meta = meta;
        return new Promise((res, rej) => {
          const img = new Image();
          img.onload = () => res(img);
          img.onerror = () => rej(new Error('png'));
          img.src = pngUrl;
        });
      })
      .then((img) => {
        const fw = entry.meta.frameWidth;
        const fh = entry.meta.frameHeight;
        const cols = entry.meta.columns;
        /* rows를 주면 여러 줄을 이어 붙인다 (무기 시트처럼 1행 = 1종) */
        const rowCount = entry.meta.rows || 1;
        for (let r = 0; r < rowCount; r++) {
          for (let i = 0; i < cols; i++) {
            const c = document.createElement('canvas');
            c.width = fw;
            c.height = fh;
            const cx = c.getContext('2d');
            cx.imageSmoothingEnabled = false;
            cx.drawImage(img, i * fw, r * fh, fw, fh, 0, 0, fw, fh);
            entry.frames.push(c);
          }
        }
        entry.ready = true;
      })
      .catch(() => { entry.failed = true; });
    return entry;
  }

  sheet(name) {
    return this._sheets.get(name) || null;
  }

  /* 장착 색 교체 — 정본 프레임 캔버스를 복사해 해당 행의 불투명 픽셀만
     팔레트 색으로 바꾼다. 장착이 바뀔 때만 부른다(호출 쪽이 캐시한다).
     bands: [{row0,row1,color}] — row0..row1 행(포함). 새 색 금지 규칙은 호출 쪽이 지킨다.
     원본 프레임은 건드리지 않는다. */
  tintSheetFrames(name, bands) {
    const sh = this._sheets.get(name);
    if (!sh || !sh.ready || !sh.frames || !sh.frames.length) return null;
    const out = [];
    for (const src of sh.frames) {
      const c = document.createElement('canvas');
      c.width = src.width; c.height = src.height;
      const cx = c.getContext('2d');
      cx.imageSmoothingEnabled = false;
      cx.drawImage(src, 0, 0);
      const img = cx.getImageData(0, 0, c.width, c.height);
      const d = img.data;
      const hexToRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
      for (const b of bands) {
        const [r, g, bl] = hexToRgb(b.color);
        for (let y = b.row0; y <= b.row1 && y < c.height; y++) {
          if (y < 0) continue;
          for (let x = 0; x < c.width; x++) {
            const i = (y * c.width + x) * 4;
            if (d[i + 3] === 0) continue;
            d[i] = r; d[i + 1] = g; d[i + 2] = bl;
          }
        }
      }
      cx.putImageData(img, 0, 0);
      out.push(c);
    }
    return out;
  }

  /* 시트 프레임을 발밑 앵커가 (cx, cy)에 오도록 그린다.
     stretch는 세로 늘림(가짜 3D에서 돌아설 때 납작해 보이지 않게).
     tilt는 정수 단계(-2..2). 줄마다 정수 픽셀만큼 옆으로 밀어 기울인다.
       소수 변환을 쓰지 않으므로 도트가 뭉개지지 않는다. */
  drawSheetFrame(ctx, name, index, cx, cy, scale, { flip = false, alpha = 1, stretch = 1, tilt = 0 } = {}) {
    const sh = this._sheets.get(name);
    if (!sh || !sh.ready) return false;
    const img = sh.frames[index];
    if (!img) return false;
    const a = sh.meta.anchor;
    const w = img.width * scale;
    const h = img.height * scale;
    /* 앵커 픽셀의 아래쪽 변이 (cx, cy)에 오도록 왼쪽 위를 잡는다 */
    const left = cx - a.x * scale;
    const top = cy - (a.y + 1) * scale;
    const cxR = Math.round(cx);
    const topR = Math.round(top);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = alpha;
    if (tilt) {
      /* 줄마다 정수 픽셀만큼 민다. tilt=2면 꼭대기가 발밑보다 2px*scale만큼 밀린다.
         소수 shear를 쓰지 않는다. */
      const step = img.height > 0 ? (tilt * scale) / img.height : 0;
      if (flip) {
        ctx.translate(cxR, 0);
        ctx.scale(-1, 1);
        for (let r = 0; r < img.height; r++) {
          const dy = topR + r * scale;
          const dx = Math.round(-(cx - left) + step * (img.height - 1 - r));
          ctx.drawImage(img, 0, r, img.width, 1, dx, dy, w, scale);
        }
      } else {
        for (let r = 0; r < img.height; r++) {
          const dy = topR + r * scale;
          const dx = Math.round(left + step * (img.height - 1 - r));
          ctx.drawImage(img, 0, r, img.width, 1, dx, dy, w, scale);
        }
      }
      ctx.restore();
      return true;
    }
    if (stretch !== 1) {
      ctx.translate(cxR, cy);
      ctx.scale(1, stretch);
      ctx.translate(-cxR, -cy);
    }
    if (flip) {
      ctx.translate(cxR, 0);
      ctx.scale(-1, 1);
      /* 좌우 반전: 앵커를 축으로 뒤집으므로 화면 폭은 그대로 [left, left+w]여야 한다.
         예전에는 -w가 더 붙어서 한 캐릭터 폭(48px)만큼 옆으로 밀렸다. */
      ctx.drawImage(img, -Math.round(cx - left), Math.round(top), w, h);
    } else {
      ctx.drawImage(img, Math.round(left), Math.round(top), w, h);
    }
    ctx.restore();
    return true;
  }

  _bake(def) {
    const c = document.createElement('canvas');
    c.width = def.w;
    c.height = def.h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < def.rows.length; y++) {
      const row = def.rows[y];
      for (let x = 0; x < row.length; x++) {
        const color = def.palette[row[x]];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return c;
  }

  get(name) {
    if (!SPRITES[name]) return null;
    if (!this._cache.has(name)) this._cache.set(name, this._bake(SPRITES[name]));
    return this._cache.get(name);
  }

  /* 회색 실루엣 — '차원 렌즈를 켜기 전 평범한 사람' 연출용 */
  getSilhouette(name) {
    if (this._silhouette.has(name)) return this._silhouette.get(name);
    const def = SPRITES[name];
    if (!def) return null;
    const c = document.createElement('canvas');
    c.width = def.w;
    c.height = def.h;
    const ctx = c.getContext('2d');
    for (let y = 0; y < def.rows.length; y++) {
      const row = def.rows[y];
      for (let x = 0; x < row.length; x++) {
        if (!def.palette[row[x]]) continue;
        ctx.fillStyle = 'rgba(196, 210, 232, 0.55)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
    this._silhouette.set(name, c);
    return c;
  }

  /* 중앙 정렬 드로우. scale은 정수 권장 */
  draw(ctx, name, cx, cy, scale = 2, { alpha = 1, silhouette = false, flip = false } = {}) {
    const img = silhouette ? this.getSilhouette(name) : this.get(name);
    if (!img) return;
    const w = img.width * scale;
    const h = img.height * scale;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = alpha;
    if (flip) {
      ctx.translate(Math.round(cx), Math.round(cy));
      ctx.scale(-1, 1);
      ctx.drawImage(img, Math.round(-w / 2), Math.round(-h / 2), w, h);
    } else {
      ctx.drawImage(img, Math.round(cx - w / 2), Math.round(cy - h / 2), w, h);
    }
    ctx.restore();
  }
}
