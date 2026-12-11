/* =========================================================================
 * src/render/hud.js — HUD·모달 (A3: game.js에서 분리)
 * -------------------------------------------------------------------------
 *  · 체력/MP/XP 바 · 스킬 슬롯 · 레이더 · 토스트/배너 · 결과 모달 · 노출 토글
 *  · game.js가 `Object.assign(Game.prototype, hudMethods)`로 붙여 쓴다.
 *  · 수치·문구·그리기 순서는 분리 전과 같다. 상태를 바꾸지 않고 읽어서 그린다.
 *  · clamp/fmtTime/norm360/RAD는 game.js와 같은 값이다. A6(코어 분리)에서 한 곳으로 합친다.
 * ========================================================================= */

import { PROGRESSION, CONFIG } from '../data/config.js';
import { WEAPONS } from '../data/weapons.js';
import { SKILLS } from '../data/skills.js';

const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const norm360 = (d) => ((d % 360) + 360) % 360;
const fmtTime = (s) => {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};

export const hudMethods = {
  _buildSkillSlots() {
    const wrap = this.dom.skillSlots;
    const p = this.player;
    if (!wrap || !p) return;
    wrap.innerHTML = '';
    for (let i = 0; i < p.slotCap; i++) {
      const slot = p.skills[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skill-slot';
      btn.dataset.skillSlot = String(i);
      if (!slot) {
        btn.classList.add('empty');
        btn.innerHTML = '<span class="slot-key">' + (i + 1) + '</span><span class="slot-code">＋</span>';
      } else {
        const def = SKILLS[slot.id];
        btn.style.setProperty('--accent', def.accent);
        if (!slot.enabled) btn.classList.add('off');
        btn.innerHTML = `
          <span class="slot-key">${i + 1}</span>
          <span class="slot-code">${def.code}</span>
          <span class="slot-name">${def.name.ko}</span>
          <span class="slot-cd"></span>
          <span class="slot-prof">${slot.profLevel}</span>`;
      }
      wrap.appendChild(btn);
    }
  },
  /* 원형 레이더는 차원 렌즈가 켜졌을 때만 보인다. 렌즈가 꺼지면 패널 전체를 숨긴다.
     켤 때는 0.15초에 살짝 나타내고, 끌 때는 0.1초 안에 사라진다(styles.css의 .hud-radar). */
  _syncRadarPanel() {
    const wrap = this.dom.hudRadar;
    if (!wrap) return;
    const on = !!(this.scouter && this.scouter.open);
    if (this._radarPanelOn === on) return;
    this._radarPanelOn = on;
    if (on) {
      clearTimeout(this._radarPanelTimer);
      wrap.hidden = false;
      // 다음 프레임에 붙여서 켜는 쪽 전환(페이드)이 걸리게 한다.
      requestAnimationFrame(() => wrap.classList.add('on'));
    } else {
      wrap.classList.remove('on');
      clearTimeout(this._radarPanelTimer);
      this._radarPanelTimer = setTimeout(() => { wrap.hidden = true; }, 100);
    }
  },
  _updateHud(force = false) {
    const p = this.player;
    if (!p) return;
    const d = this.dom;
    this._syncRadarPanel();
    const hpPct = clamp(p.hp / p.maxHp, 0, 1) * 100;
    d.hpFill.style.width = hpPct + '%';
    d.hpText.textContent = `${Math.max(0, Math.round(p.hp))}/${Math.round(p.maxHp)}`;
    d.mpFill.style.width = clamp(p.mp / p.maxMp, 0, 1) * 100 + '%';
    d.mpText.textContent = `${Math.round(p.mp)}/${Math.round(p.maxMp)}`;
    d.xpFill.style.width = clamp(p.xp / p.xpNext, 0, 1) * 100 + '%';
    d.lvText.textContent = `LV.${p.level}`;
    d.timeText.textContent = fmtTime(this.state.t);
    d.killText.textContent = String(this.stats.kills);

    const profCfg = PROGRESSION.weaponProf;
    d.profFill.style.width = clamp(p.weaponProf.points / profCfg.pointsPerLevel, 0, 1) * 100 + '%';
    d.profText.textContent = `LV.${p.weaponProf.level}`;
    d.profLabel.textContent = `${WEAPONS[p.weaponId].name.ko} 숙련`;

    d.nearbyCount.textContent = String(this.state.nearby.length);
    d.riftHint.textContent = this.state.hasUnclaimed ? '균열 신호 ●' : '균열 없음';
    d.transportBadge.textContent = (this.state.transport === 'http' ? 'SUPABASE' : this.state.transport === 'fallback' ? 'FALLBACK' : 'MOCK');

    /* 스킬 쿨다운 오버레이 */
    const slots = d.skillSlots.querySelectorAll('.skill-slot');
    slots.forEach((el, i) => {
      const slot = p.skills[i];
      if (!slot) return;
      const def = SKILLS[slot.id];
      const cdEl = el.querySelector('.slot-cd');
      const remain = slot.cd / def.cooldown;
      cdEl.style.height = clamp(remain, 0, 1) * 100 + '%';
      el.classList.toggle('off', !slot.enabled);
      el.classList.toggle('nomp', p.mp < def.mpCost);
    });

    if (this._radarPanelOn) this._drawRadar();
  },
  _drawRadar() {
    const c = this.dom.radarCanvas;
    if (!c) return;
    const size = 96;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (c.width !== size * dpr) { c.width = size * dpr; c.height = size * dpr; }
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const cx = size / 2;
    const cy = size / 2;
    ctx.strokeStyle = 'rgba(14,116,144,0.4)';
    ctx.lineWidth = 1;
    for (let r = 14; r <= 44; r += 15) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.stroke();
    }
    const maxD = CONFIG.scouter.radarRadiusM;
    const heading = this.state.geo.heading;
    const plot = (bearing, distance, color, s) => {
      const rel = (bearing - heading) * RAD;
      const rr = clamp(distance / maxD, 0, 1) * 44;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(cx + Math.sin(rel) * rr - s / 2), Math.round(cy - Math.cos(rel) * rr - s / 2), s, s);
    };
    for (const m of this.secretMarkers) {
      const d = Math.hypot(m.x - this.player.x, m.y - this.player.y) * CONFIG.world.metersPerUnit;
      const bearing = norm360(Math.atan2(m.x - this.player.x, -(m.y - this.player.y)) / RAD);
      plot(bearing, d, '#92400e', 3);
    }
    for (const np of this.state.nearby) plot(np.bearingDeg, np.distanceM, '#0e7490', 2);
    /* 플레이어 */
    ctx.fillStyle = '#1b2330';
    ctx.fillRect(cx - 1, cy - 1, 3, 3);
  },
  _toast(text, kind = 'info', ms = 2600) {
    const layer = this.dom.toastLayer;
    if (!layer) return;
    const el = document.createElement('div');
    el.className = `toast toast--${kind}`;
    el.textContent = text;
    layer.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => {
      el.classList.remove('in');
      setTimeout(() => el.remove(), 300);
    }, ms);
    while (layer.children.length > 4) layer.removeChild(layer.firstChild);
  },
  _banner(title, sub, ms = 2400) {
    const layer = this.dom.bannerLayer;
    if (!layer) return;
    layer.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'banner';
    el.innerHTML = `<strong>${title}</strong>${sub ? `<span>${sub}</span>` : ''}`;
    layer.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => {
      el.classList.remove('in');
      setTimeout(() => { if (el.parentNode) el.remove(); }, 400);
    }, ms);
  },
  _showResult(victory) {
    const p = this.player;
    const d = this.dom;
    d.resultTitle.textContent = victory ? '차원 정복 완료' : '전투 불능';
    d.resultTitle.dataset.win = victory ? '1' : '0';
    const skillNames = p.skills.map((s) => `${SKILLS[s.id].name.ko} (숙련 ${s.profLevel})`).join(' · ') || '없음';
    d.resultStats.innerHTML = `
      <div><span>생존 시간</span><b>${fmtTime(this.state.t)}</b></div>
      <div><span>레벨</span><b>LV.${p.level}</b></div>
      <div><span>처치</span><b>${this.stats.kills}</b></div>
      <div><span>무기</span><b>${WEAPONS[p.weaponId].name.ko} · 숙련 ${p.weaponProf.level}</b></div>
      <div><span>스킬 슬롯</span><b>${p.skills.length}/${p.slotCap}${p.awakened ? ' (각성)' : ''}</b></div>
      <div><span>습득 스킬</span><b>${skillNames}</b></div>
      <div><span>유물</span><b>${p.relics.length}개</b></div>
      <div class="result-gag">현실에선 쭈구리, 평행세계에선 용사. 오늘의 기록은 남았다.</div>`;
    d.resultModal.classList.add('open');
    d.modalLayer.classList.add('open');
    this._saveProgress();
  },
  _updateShareUi() {
    const on = !!this.state.sharePresence;
    if (this.dom.stealthLabel) this.dom.stealthLabel.textContent = on ? '노출 ON' : '스텔스';
    if (this.dom.btnStealth) this.dom.btnStealth.dataset.on = on ? 'true' : 'false';
    if (this.scouter) this.scouter.setShareState(on);
  },
};
