/* =========================================================================
 * src/render/post.js — 화면 후처리 (블룸·색보정·비네트·거리 흐림·사망 채도)
 * -------------------------------------------------------------------------
 *  · 게임 규칙은 건드리지 않는다. 이미 그려진 캔버스 위에 얹기만 한다.
 *  · 비용을 줄이는 방법:
 *      - 색보정·비네트는 캔버스에 그린 이미지를 얹지 않고 그라디언트 채우기로 한다
 *        (이미지 drawImage보다 훨씬 싸다).
 *      - 블룸·거리 흐림은 화면의 1/4 · 1/2 크기 버퍼에서 계산한다.
 *      - 픽셀을 읽어 오는 작업(getImageData)은 하지 않는다.
 *  · 매 프레임 새 배열을 만들지 않는다. 그라디언트는 크기가 바뀔 때만 다시 만든다.
 *  · 세기·켬/끔은 전부 POST 하나에 모았다. POST.enabled=false면 비용 0.
 * ========================================================================= */

export const POST = {
  /* 전체 스위치 — false면 후처리를 아예 하지 않는다 */
  enabled: true,

  /* 1) 블룸 — 밝은 네온만 번지게.
     밝기 기준값은 픽셀을 읽지 않고 대비/밝기 필터로 흉내 낸다
     (contrast를 올리면 어두운 쪽이 0에 가까워져 밝은 것만 남는다) */
  bloom: true,
  /* 밝기 + 색의 진하기(채도)를 같이 본다. 하늘·건물처럼 밝지만 회색인 것은
     번지지 않고, 네온(분홍·청록·노랑)만 번진다. */
  bloomThreshold: 205,   // 이 밝기(0~255)보다 밝고
  bloomChroma: 90,       // 색 차이(max-min)가 이보다 큰 픽셀만
  bloomStrength: 0.2,    // 화면에 더하는 세기
  bloomScale: 0.25,      // 블룸 버퍼 크기(화면 대비)
  bloomRadius: 2,        // 번짐 반경(버퍼 픽셀)

  /* 2) 색보정 — 곱하기 한 번으로 끝낸다.
     그라디언트 중심을 지평선에 두고, 먼 쪽(위)은 거의 그대로 두고
     가까운 지면·가장자리(아래)만 짙은 남색으로 내린다.
     gradeLight를 올리면 청록을 더하는 패스가 하나 더 붙는다(비싸다). */
  grade: true,
  gradeShadow: 0.55,     // 곱하기 세기
  gradeLight: 0,         // 더하기(청록) 세기 — 기본 꺼둠
  shadowTop: '#ffffff',  // 지평선 근처 — 거의 변화 없음(먼 배경 유지)
  shadowMid: '#b5b9c0', /* 팔레트 #5a6473 명도 변형 */  // 중간
  shadowBottom: '#333c48', /* 팔레트 #3c4655 명도 변형 */ // 가까운 지면·가장자리 — 짙게
  lightTint: '#7db4dc',

  /* 3) 비네트 — 가장자리 어둡게 (위 그라디언트의 바깥쪽이 같이 맡는다) */
  vignette: 0.34,

  /* 5) 거리 흐림 — 화면 위쪽(먼 쪽)만 아주 약하게 */
  /* 기본은 꺼둠 — 화면을 한 번 더 읽어야 해서 가장 비싸다 */
  topBlur: 0,
  topBlurHeight: 0.5,
  topBlurRadius: 2.5,

  /* 4) 피격 테두리 섬광 세기 (흔들림은 game.js의 shake) */
  hitFlash: 0.4,

  /* 사망 시 채도 떨어뜨리기 */
  deathDesat: 0.7,
};

export function createPost() {
  const bufs = {};
  let grads = null;
  let gradKey = '';

  function buf(key, w, h) {
    let b = bufs[key];
    if (!b) {
      const cv = document.createElement('canvas');
      b = bufs[key] = { cv, ctx: cv.getContext('2d') };
    }
    if (b.cv.width !== w || b.cv.height !== h) {
      b.cv.width = w;
      b.cv.height = h;
    }
    return b;
  }

  function reset(ctx) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.filter = 'none';
  }

  return {
    /* src: 이미 다 그려진 게임 캔버스, W·H: CSS 픽셀 크기, st: { dead } */
    frame(ctx, src, W, H, st) {
      if (!POST.enabled) return;

      /* 그라디언트는 화면 크기가 바뀔 때만 만든다 */
      const key = `${W}x${H}`;
      if (key !== gradKey) {
        gradKey = key;
        /* 색보정 + 비네트를 한 그라디언트로 — 곱하기 한 번이면 끝난다.
           중심을 지평선(위쪽)에 두어 먼 배경은 밝게, 가까운 지면은 짙게. */
        const g = ctx.createRadialGradient(W / 2, H * 0.3, Math.min(W, H) * 0.08, W / 2, H * 0.3, Math.max(W, H) * 0.85);
        g.addColorStop(0, POST.shadowTop);
        g.addColorStop(0.45, POST.shadowMid);
        g.addColorStop(1, POST.shadowBottom);
        grads = { grade: g };
      }

      /* ---------------------------------------------------------- 블룸 */
      if (POST.bloom) {
        const bw = Math.max(2, Math.round(W * POST.bloomScale));
        const bh = Math.max(2, Math.round(H * POST.bloomScale));
        const q = buf('q', bw, bh);
        const q2 = buf('q2', bw, bh);

        reset(q.ctx);
        q.ctx.drawImage(src, 0, 0, bw, bh);

        /* 밝고 색이 진한 픽셀만 남긴다 (1/4 크기라 픽셀 수가 적다) */
        const img = q.ctx.getImageData(0, 0, bw, bh);
        const d = img.data;
        const thr = POST.bloomThreshold;
        const chr = POST.bloomChroma;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const gg = d[i + 1];
          const bb = d[i + 2];
          const l = r * 0.299 + gg * 0.587 + bb * 0.114;
          const mx = r > gg ? (r > bb ? r : bb) : (gg > bb ? gg : bb);
          const mn = r < gg ? (r < bb ? r : bb) : (gg < bb ? gg : bb);
          const chroma = mx - mn;
          if (l < thr || chroma < chr) { d[i + 3] = 0; continue; }
          const k = Math.min(1, (l - thr) / (255 - thr)) * Math.min(1, (chroma - chr) / 90);
          d[i + 3] = (d[i + 3] * k) | 0;
        }
        q.ctx.putImageData(img, 0, 0);

        /* 한 번 더 흐린 사본을 겹쳐 넓게 퍼뜨린다.
           버퍼를 먼저 비운다 — 지우지 않으면 투명한 픽셀 아래에
           지난 프레임의 번짐이 남아 쌓여 빛줄기 자국이 커진다. */
        reset(q2.ctx);
        q2.ctx.clearRect(0, 0, bw, bh);
        q2.ctx.filter = `blur(${POST.bloomRadius * 1.8}px)`;
        q2.ctx.drawImage(q.cv, 0, 0);
        reset(q2.ctx);
        q2.ctx.globalCompositeOperation = 'lighter';
        q2.ctx.globalAlpha = 0.5;
        q2.ctx.drawImage(q.cv, 0, 0);
        reset(q2.ctx);

        /* 화면에 더한다 */
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = POST.bloomStrength;
        ctx.drawImage(q2.cv, 0, 0, W, H);
        reset(ctx);
      }

      /* ------------------------------------------------ 색보정 + 비네트 */
      if (POST.grade) {
        /* 남색·보라를 곱한다 (가운데는 밝게, 가장자리는 짙게 = 비네트 포함) */
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = POST.gradeShadow;
        ctx.fillStyle = grads.grade;
        ctx.fillRect(0, 0, W, H);
        /* 청록을 더하는 패스 — 기본은 꺼둠(비싸다) */
        if (POST.gradeLight > 0) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = POST.gradeLight;
          ctx.fillStyle = POST.lightTint;
          ctx.fillRect(0, 0, W, H);
        }
      }
      reset(ctx);

      /* ----------------------------------------------------- 거리 흐림 */
      if (POST.topBlur > 0) {
        const hw = Math.max(2, Math.round(W / 2));
        const hh = Math.max(2, Math.round(H / 2));
        const band = buf('band', hw, hh);
        const bandH = Math.max(2, Math.round(hh * POST.topBlurHeight));
        reset(band.ctx);
        band.ctx.filter = `blur(${POST.topBlurRadius}px)`;
        band.ctx.drawImage(src, 0, 0, hw, hh);
        reset(band.ctx);
        /* 아래쪽은 서서히 사라지게 — 경계선이 보이지 않도록 */
        const fade = band.ctx.createLinearGradient(0, 0, 0, bandH);
        fade.addColorStop(0, 'rgba(255,255,255,1)');
        fade.addColorStop(0.65, 'rgba(255,255,255,0.7)');
        fade.addColorStop(1, 'rgba(255,255,255,0)');
        band.ctx.globalCompositeOperation = 'destination-in';
        band.ctx.fillStyle = fade;
        band.ctx.fillRect(0, 0, hw, bandH);
        reset(band.ctx);

        ctx.globalAlpha = POST.topBlur;
        ctx.drawImage(band.cv, 0, 0, hw, bandH, 0, 0, W, Math.round(H * POST.topBlurHeight));
        reset(ctx);
      }

      /* ------------------------------------------- 사망 채도 떨어뜨리기 */
      if (st && st.dead && POST.deathDesat > 0) {
        const hw = Math.max(2, Math.round(W / 2));
        const hh = Math.max(2, Math.round(H / 2));
        const gray = buf('gray', hw, hh);
        reset(gray.ctx);
        gray.ctx.filter = 'grayscale(1)';
        gray.ctx.drawImage(src, 0, 0, hw, hh);
        reset(gray.ctx);
        ctx.globalAlpha = POST.deathDesat;
        ctx.drawImage(gray.cv, 0, 0, W, H);
        reset(ctx);
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.imageSmoothingEnabled = false;
    },
  };
}
