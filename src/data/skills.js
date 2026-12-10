/* =========================================================================
 * src/data/skills.js — 액티브 스킬 8종 (A5: data.js에서 이동)
 *  · 값은 하나도 바꾸지 않았다. 이동만 했다(James 소유 영역).
 * ========================================================================= */

export const SKILLS = {
  overclock: {
    id: 'overclock', code: 'OC', accent: '#92400e',
    name: { ko: '오버클럭', en: 'OVERCLOCK' },
    epithet: { ko: '오버클럭 마검', en: 'OVERCLOCKED BLADE' },
    mundane: { ko: '현실에선 그냥 키보드 매크로', en: 'Just a keyboard macro back home' },
    desc: { ko: '6초간 기본 공격 속도 +45%.', en: '+45% attack speed for 6s.' },
    mpCost: 10, cooldown: 12, duration: 6, attackSpeed: 0.45, kind: 'buff',
  },
  emp_pulse: {
    id: 'emp_pulse', code: 'EP', accent: '#2563eb',
    name: { ko: 'EMP 펄스', en: 'EMP PULSE' },
    epithet: { ko: '뇌광의 EMP', en: 'THUNDER EMP' },
    mundane: { ko: '현실에선 지하철에서 핸드폰이 터질 뻔한 그 신호', en: 'The signal that killed your phone on the subway' },
    desc: { ko: '반경 170 피해 + 2.5초 감속.', en: '170 radius burst + slow.' },
    mpCost: 12, cooldown: 4.5, damage: 34, radius: 170, slow: 0.5, duration: 2.5, kind: 'nova',
  },
  neon_barrier: {
    id: 'neon_barrier', code: 'NB', accent: '#0891b2',
    name: { ko: '네온 배리어', en: 'NEON BARRIER' },
    epithet: { ko: '성벽의 네온', en: 'NEON BULWARK' },
    mundane: { ko: '현실에선 우산 대신 든 텀블러 뚜껑', en: 'A tumbler lid instead of an umbrella' },
    desc: { ko: '70 피해를 흡수하는 배리어 5초.', en: 'Absorbs 70 damage for 5s.' },
    mpCost: 16, cooldown: 11, shield: 70, duration: 5, kind: 'shield',
  },
  chain_arc: {
    id: 'chain_arc', code: 'CA', accent: '#7c3aed',
    name: { ko: '체인 아크', en: 'CHAIN ARC' },
    epithet: { ko: '연쇄 뇌광', en: 'CHAINED THUNDER' },
    mundane: { ko: '현실에선 사무실 멀티탭 과부하', en: 'An overloaded power strip at the office' },
    desc: { ko: '최대 3명에게 연쇄 감전.', en: 'Chains lightning through 3 foes.' },
    mpCost: 10, cooldown: 3.2, damage: 36, chains: 3, range: 520, falloff: 0.8, kind: 'chain',
  },
  phase_dash: {
    id: 'phase_dash', code: 'PD', accent: '#db2777',
    name: { ko: '위상 도약', en: 'PHASE DASH' },
    epithet: { ko: '그림자 도약', en: 'SHADOW STEP' },
    mundane: { ko: '현실에선 지각 직전 계단 3칸 뛰기', en: 'Skipping three stairs to avoid being late' },
    desc: { ko: '이동 방향으로 210 순간이동 + 경로 피해.', en: 'Blink 210 units, damaging the path.' },
    mpCost: 8, cooldown: 3.8, damage: 28, distance: 210, radius: 72, kind: 'dash',
  },
  nanite_swarm: {
    id: 'nanite_swarm', code: 'NS', accent: '#15803d',
    name: { ko: '나나이트 스웜', en: 'NANITE SWARM' },
    epithet: { ko: '나노 폭풍', en: 'NANO STORM' },
    mundane: { ko: '현실에선 책상 위 먼지떨이', en: 'A desk duster back home' },
    desc: { ko: '5초간 초당 26 피해 장판.', en: 'Damage-over-time cloud for 5s.' },
    mpCost: 14, cooldown: 6.5, dps: 26, radius: 140, duration: 5, kind: 'cloud',
  },
  orbital_strike: {
    id: 'orbital_strike', code: 'OS', accent: '#ea580c',
    name: { ko: '궤도 타격', en: 'ORBITAL STRIKE' },
    epithet: { ko: '성좌 강림', en: 'CONSTELLATION FALL' },
    mundane: { ko: '현실에선 윗집 물건 떨어지는 소리', en: 'The upstairs neighbor dropping something' },
    desc: { ko: '0.6초 후 반경 170 대형 폭격.', en: 'Delayed 170 radius bombardment.' },
    mpCost: 18, cooldown: 9, damage: 130, radius: 172, delay: 0.6, kind: 'strike',
  },
  plasma_bolt: {
    id: 'plasma_bolt', code: 'PB', accent: '#0891b2',
    name: { ko: '플라즈마 볼트', en: 'PLASMA BOLT' },
    epithet: { ko: '성광의 창', en: 'LANCE OF STARLIGHT' },
    mundane: { ko: '현실에선 형광등 깜빡임', en: 'A flickering fluorescent light' },
    desc: { ko: '유도 투사체 + 폭발 피해.', en: 'Homing bolt with a small blast.' },
    mpCost: 8, cooldown: 2.4, damage: 46, range: 560, speed: 430, splash: 58, kind: 'bolt',
  },
};

export const SKILL_ORDER = [
  'overclock', 'emp_pulse', 'neon_barrier', 'chain_arc',
  'phase_dash', 'nanite_swarm', 'orbital_strike', 'plasma_bolt',
];
