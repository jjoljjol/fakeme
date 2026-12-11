/* =========================================================================
 * src/data/weapons.js — 무기 4종 (A5: data.js에서 이동)
 *  · 값은 하나도 바꾸지 않았다. 이동만 했다(James 소유 영역).
 * ========================================================================= */

export const WEAPONS = {
  neon_cutter: {
    id: 'neon_cutter',
    name: { ko: '네온 커터', en: 'NEON CUTTER' },
    reality: { ko: '편의점 커터칼', en: 'BOX CUTTER' },
    epithet: { ko: '성광의 차원검', en: 'ASTRAL DIMENSION BLADE' },
    sprite: 'hero_cutter',
    accent: '#0891b2',
    tagline: { ko: '전방 광역 참격', en: 'WIDE ARC SLASH' },
    desc: {
      ko: '현실에선 택배 뜯던 커터칼. 차원에선 도시를 가르는 빛의 검. 전방을 크게 베어 여러 적을 함께 벱니다.',
      en: 'A box cutter in reality, a blade of light in the other world.',
    },
        stats: { damage: 13.6, cooldown: 0.62, range: 100, arcDeg: 120, projectiles: 1, pierce: 0, splash: 0, hits: 1, projectileSpeed: 0, knockback: 160 },
    perLevel: { damage: 0.13, cooldown: -0.026, range: 0.02 },
    milestones: [
      { lv: 3, kind: 'arc', value: 24, label: { ko: '참격 범위 +24°', en: 'ARC +24°' } },
      { lv: 5, kind: 'shockwave', value: 0.45, label: { ko: '충격파 해금', en: 'SHOCKWAVE UNLOCKED' } },
      { lv: 9, kind: 'arc', value: 24, label: { ko: '참격 범위 +24°', en: 'ARC +24°' } },
      { lv: 13, kind: 'hits', value: 2, label: { ko: '이중 참격', en: 'DOUBLE SLASH' } },
    ],
  },

  signal_bow: {
    id: 'signal_bow',
    name: { ko: '시그널 보우', en: 'SIGNAL BOW' },
    reality: { ko: '다이소 고무줄총', en: 'RUBBER-BAND TOY' },
    epithet: { ko: '성좌의 시그널 보우', en: 'CONSTELLATION BOW' },
    sprite: 'hero_bow',
    accent: '#ea580c',
    tagline: { ko: '원거리 관통 사격', en: 'LONG-RANGE PIERCE' },
    desc: {
      ko: '현실에선 500원짜리 장난감. 차원에선 별빛을 화살로 압축해 쏩니다. 사거리가 길고 다수 관통에 특화.',
      en: 'A 500-won toy in reality. In the rift, it fires compressed starlight.',
    },
    stats: { damage: 9.35, cooldown: 0.38, range: 620, arcDeg: 10, projectiles: 1, pierce: 0, splash: 0, hits: 1, projectileSpeed: 660, knockback: 40 },
    perLevel: { damage: 0.14, cooldown: -0.024, range: 0.015 },
    milestones: [
      { lv: 3, kind: 'projectiles', value: 2, label: { ko: '화살 +1', en: 'ARROW +1' } },
      { lv: 6, kind: 'pierce', value: 1, label: { ko: '관통 +1', en: 'PIERCE +1' } },
      { lv: 9, kind: 'projectiles', value: 3, label: { ko: '화살 +1', en: 'ARROW +1' } },
      { lv: 13, kind: 'projectiles', value: 4, label: { ko: '화살 +1', en: 'ARROW +1' } },
    ],
  },

  arc_bat: {
    id: 'arc_bat',
    name: { ko: '아크 배트', en: 'ARC BAT' },
    reality: { ko: '중고 야구방망이', en: 'SECONDHAND BAT' },
    epithet: { ko: '뇌광의 아크 배트', en: 'THUNDER ARC BAT' },
    sprite: 'hero_bat',
    accent: '#7c3aed',
    tagline: { ko: '중량 회전 강타', en: 'HEAVY SWEEP' },
    desc: {
      ko: '현실에선 이불 털던 방망이. 차원에선 뇌광이 감긴 강타 무기. 매 타격마다 EMP 파문이 터집니다.',
      en: 'A bat for dusting blankets in reality. In the rift, it swings thunder.',
    },
    stats: { damage: 25.5, cooldown: 1.12, range: 118, arcDeg: 210, projectiles: 1, pierce: 0, splash: 96, hits: 1, projectileSpeed: 0, knockback: 340 },
    perLevel: { damage: 0.15, cooldown: -0.03, range: 0.02 },
    milestones: [
      { lv: 3, kind: 'splash', value: 1.25, label: { ko: 'EMP 파문 범위 +25%', en: 'EMP RING +25%' } },
      { lv: 6, kind: 'ringDamage', value: 0.35, label: { ko: '파문 피해 +35%', en: 'RING DAMAGE +35%' } },
      { lv: 10, kind: 'stun', value: 0.6, label: { ko: '강타 기절 0.6초', en: 'STUN 0.6s' } },
      { lv: 14, kind: 'splash', value: 1.35, label: { ko: 'EMP 파문 범위 +35%', en: 'EMP RING +35%' } },
    ],
  },

  pulse_knuckle: {
    id: 'pulse_knuckle',
    name: { ko: '펄스 너클', en: 'PULSE KNUCKLE' },
    reality: { ko: '그냥 맨주먹', en: 'JUST BARE FISTS' },
    epithet: { ko: '성권의 펄스 너클', en: 'ASTRAL PULSE KNUCKLE' },
    sprite: 'hero_knuckle',
    accent: '#db2777',
    tagline: { ko: '초근접 연타', en: 'RAPID JABS' },
    desc: {
      ko: '현실에선 회식 자리에서도 아무도 안 무서워하는 주먹. 차원에선 성광이 감긴 연타. 사거리는 짧지만 처리량이 압도적.',
      en: 'Fists nobody fears at a company dinner. Here, they are starlight.',
    },
    stats: { damage: 6.8, cooldown: 0.19, range: 96, arcDeg: 70, projectiles: 1, pierce: 0, splash: 0, hits: 1, projectileSpeed: 0, knockback: 60 },
    perLevel: { damage: 0.12, cooldown: -0.02, range: 0.02 },
    milestones: [
      { lv: 3, kind: 'hits', value: 2, label: { ko: '연타 +1', en: 'JAB +1' } },
      { lv: 6, kind: 'hits', value: 3, label: { ko: '연타 +1', en: 'JAB +1' } },
      { lv: 9, kind: 'lunge', value: 90, label: { ko: '돌진 타격', en: 'LUNGE PUNCH' } },
      { lv: 13, kind: 'hits', value: 4, label: { ko: '연타 +1', en: 'JAB +1' } },
    ],
  },
};

export const WEAPON_ORDER = ['neon_cutter', 'signal_bow', 'arc_bat', 'pulse_knuckle'];
