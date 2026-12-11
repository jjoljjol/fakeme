/* =========================================================================
 * src/data/enemies.js — 몬스터 7종 + 시간 구간 (A5: data.js에서 이동)
 *  · 값은 하나도 바꾸지 않았다. 이동만 했다(James 소유 영역).
 * ========================================================================= */

export const ENEMY_TYPES = {
  glitch_slime: {
    id: 'glitch_slime', name: { ko: '글리치 슬라임', en: 'GLITCH SLIME' }, sprite: 'mob_glitch',
    hp: 26, speed: 38, damage: 8.4, radius: 15, xp: 2, color: '#3ef2a0', shape: 'blob',
  },
  noise_drone: {
    id: 'noise_drone', name: { ko: '노이즈 드론', en: 'NOISE DRONE' }, sprite: 'mob_drone',
    hp: 17, speed: 94, damage: 7.2, radius: 12, xp: 2, color: '#7a8bff', shape: 'flyer',
  },
  street_shadow: {
    id: 'street_shadow', name: { ko: '스트리트 섀도우', en: 'STREET SHADOW' }, sprite: 'mob_shadow',
    hp: 48, speed: 52, damage: 12, radius: 17, xp: 3, color: '#2c3a58', shape: 'humanoid',
  },
  signal_ghoul: {
    id: 'signal_ghoul', name: { ko: '시그널 구울', en: 'SIGNAL GHOUL' }, sprite: 'mob_ghoul',
    hp: 82, speed: 64, damage: 15.6, radius: 19, xp: 5, color: '#64748b', shape: 'humanoid',
  },
  null_wraith: {
    id: 'null_wraith', name: { ko: '널 레이스', en: 'NULL WRAITH' }, sprite: 'mob_wraith',
    hp: 128, speed: 46, damage: 18, radius: 21, xp: 8, color: '#38bdf8', shape: 'ghost',
  },
  scrap_ogre: {
    id: 'scrap_ogre', name: { ko: '스크랩 오우거', en: 'SCRAP OGRE' }, sprite: 'mob_ogre',
    hp: 640, speed: 36, damage: 26.4, radius: 30, xp: 30, color: '#d9a05b', shape: 'brute', elite: true,
  },
  abyss_warden: {
    id: 'abyss_warden', name: { ko: '심연의 파수꾼', en: 'THE ABYSS WARDEN' }, sprite: 'boss_warden',
    hp: 5400, speed: 32, damage: 33.6, radius: 46, xp: 260, color: '#4b3a8f', shape: 'boss', boss: true,
  },
};

export const ENEMY_SCHEDULE = [
  { at: 0, pool: { glitch_slime: 8, noise_drone: 2 } },
  { at: 35, pool: { glitch_slime: 5, noise_drone: 5, street_shadow: 3 } },
  { at: 80, pool: { noise_drone: 4, street_shadow: 5, signal_ghoul: 2 } },
  { at: 140, pool: { street_shadow: 4, signal_ghoul: 4, null_wraith: 2 } },
  { at: 210, pool: { signal_ghoul: 4, null_wraith: 4, street_shadow: 2 } },
  { at: 280, pool: { signal_ghoul: 3, null_wraith: 5, noise_drone: 3 } },
];
