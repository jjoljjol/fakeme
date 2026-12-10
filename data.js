/* =========================================================================
 * data.js — 현실 연동 RPG 「PARALLEL CITY : 차원 렌즈」 코어 정의 데이터
 * -------------------------------------------------------------------------
 *  · 세계관 : 현대 도시 위에 겹쳐진 평행세계(urban fantasy / street occult)
 *  · 모든 밸런스 수치·컨텐츠 정의는 이 파일 하나에서 관리합니다.
 *  · 빌드 도구 없음. ES Module 그대로 GitHub Pages에 올릴 수 있습니다.
 * ========================================================================= */

export const CONFIG = {
  version: '0.1.0',
  build: 'parallel-city-prototype',
  title: { ko: '패러렐 시티', en: 'PARALLEL CITY' },
  subtitle: { ko: '차원 렌즈', en: 'DIMENSION LENS' },

  world: {
    /* 게임 1유닛 = 0.2m. 프로토타입 좌표 보정값.
     * 실제 배포에서는 서버가 GPS 이동을 기준으로 판정하므로 이 상수는
     * '현실 이동 시뮬레이션'용으로만 쓰입니다. */
    metersPerUnit: 0.2,
    bounds: 2600,
    playerRadius: 15,
  },

  player: {
    speed: 142,
    maxHp: 100,
    maxMp: 30,
    hpRegen: 0.7,
    mpRegen: 2.6,
    pickupRadius: 92,
    magnetRadius: 210,
    invulnerabilitySec: 0.65,
    touchCooldownSec: 0.9,
  },

  spawn: {
    baseInterval: 1.05,
    minInterval: 0.26,
    rampPerMinute: 0.17,
    maxEnemies: 190,
    ringMin: 330,
    ringMax: 470,
    eliteEverySec: 42,
    bossAtSec: 300,
  },

  scouter: {
    pollSeconds: 3.0,          // 서버 거리 판정 폴링
    nearbyPollSeconds: 3.0,    // 주변 플레이어 프레즌스 폴링
    radarRadiusM: 160,
    fovDeg: 68,
    scanDurationSec: 1.15,
    /* 스텔스(비공개) 모드에서도 스캔 질의는 가능하지만,
     * 좌표는 약 100m 격자로 거칠게만 전송하고 프레즌스는 보내지 않는다. */
    coarseDecimals: 3,
  },

  skillSlots: { base: 3, awakened: 5 },

  maxWeaponProficiency: 10,
  maxSkillProficiency: 10,
};

/* =========================================================================
 * 무기 — 클래스 없이 시작 시 1개 선택. 레벨업은 '기본 공격'만 강화한다.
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
    stats: { damage: 16, cooldown: 0.62, range: 100, arcDeg: 120, projectiles: 1, pierce: 0, splash: 0, hits: 1, projectileSpeed: 0, knockback: 160 },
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
    stats: { damage: 11, cooldown: 0.38, range: 620, arcDeg: 10, projectiles: 1, pierce: 0, splash: 0, hits: 1, projectileSpeed: 660, knockback: 40 },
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
    stats: { damage: 30, cooldown: 1.12, range: 118, arcDeg: 210, projectiles: 1, pierce: 0, splash: 96, hits: 1, projectileSpeed: 0, knockback: 340 },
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
    stats: { damage: 8, cooldown: 0.19, range: 96, arcDeg: 70, projectiles: 1, pierce: 0, splash: 0, hits: 1, projectileSpeed: 0, knockback: 60 },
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

/* =========================================================================
 * 액티브 스킬 — 몹 드롭 '스킬북(SKILLBOOK)'으로만 습득.
 * 기본 슬롯 3개, '각성(AWAKENING)' 획득 시 5개로 확장.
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

/* =========================================================================
 * 몬스터 — 현대/어반 몬스터
 * ========================================================================= */
export const ENEMY_TYPES = {
  glitch_slime: {
    id: 'glitch_slime', name: { ko: '글리치 슬라임', en: 'GLITCH SLIME' }, sprite: 'mob_glitch',
    hp: 26, speed: 38, damage: 7, radius: 15, xp: 2, color: '#3ef2a0', shape: 'blob',
  },
  noise_drone: {
    id: 'noise_drone', name: { ko: '노이즈 드론', en: 'NOISE DRONE' }, sprite: 'mob_drone',
    hp: 17, speed: 94, damage: 6, radius: 12, xp: 2, color: '#7a8bff', shape: 'flyer',
  },
  street_shadow: {
    id: 'street_shadow', name: { ko: '스트리트 섀도우', en: 'STREET SHADOW' }, sprite: 'mob_shadow',
    hp: 48, speed: 52, damage: 10, radius: 17, xp: 3, color: '#2c3a58', shape: 'humanoid',
  },
  signal_ghoul: {
    id: 'signal_ghoul', name: { ko: '시그널 구울', en: 'SIGNAL GHOUL' }, sprite: 'mob_ghoul',
    hp: 82, speed: 64, damage: 13, radius: 19, xp: 5, color: '#64748b', shape: 'humanoid',
  },
  null_wraith: {
    id: 'null_wraith', name: { ko: '널 레이스', en: 'NULL WRAITH' }, sprite: 'mob_wraith',
    hp: 128, speed: 46, damage: 15, radius: 21, xp: 8, color: '#38bdf8', shape: 'ghost',
  },
  scrap_ogre: {
    id: 'scrap_ogre', name: { ko: '스크랩 오우거', en: 'SCRAP OGRE' }, sprite: 'mob_ogre',
    hp: 640, speed: 36, damage: 22, radius: 30, xp: 30, color: '#d9a05b', shape: 'brute', elite: true,
  },
  abyss_warden: {
    id: 'abyss_warden', name: { ko: '심연의 파수꾼', en: 'THE ABYSS WARDEN' }, sprite: 'boss_warden',
    hp: 5400, speed: 32, damage: 28, radius: 46, xp: 260, color: '#4b3a8f', shape: 'boss', boss: true,
  },
};

/* 시간에 따라 등장하는 몹 풀 (초 단위) */
export const ENEMY_SCHEDULE = [
  { at: 0, pool: { glitch_slime: 8, noise_drone: 2 } },
  { at: 35, pool: { glitch_slime: 5, noise_drone: 5, street_shadow: 3 } },
  { at: 80, pool: { noise_drone: 4, street_shadow: 5, signal_ghoul: 2 } },
  { at: 140, pool: { street_shadow: 4, signal_ghoul: 4, null_wraith: 2 } },
  { at: 210, pool: { signal_ghoul: 4, null_wraith: 4, street_shadow: 2 } },
  { at: 280, pool: { signal_ghoul: 3, null_wraith: 5, noise_drone: 3 } },
];

/* =========================================================================
 * 각성 / 유물 / 드롭
 * ========================================================================= */
export const AWAKENING = {
  id: 'awakening_scroll',
  kind: 'awakening',
  name: { ko: '각성의 파편', en: 'AWAKENING SHARD' },
  desc: { ko: '스킬 슬롯이 3 → 5로 확장되고 기본 공격 피해 +10%.', en: 'Skill slots 3 → 5, +10% basic damage.' },
  slotCap: 5,
  stats: { damageMul: 0.10, maxHpMul: 0.10 },
};

export const RELICS = [
  { id: 'relic_edge', name: { ko: '균열의 검날', en: 'RIFT EDGE' }, desc: { ko: '기본 공격 피해 +10%', en: '+10% basic damage' }, stats: { damageMul: 0.10 } },
  { id: 'relic_boots', name: { ko: '질풍의 부스터', en: 'GALE BOOSTER' }, desc: { ko: '이동 속도 +8%', en: '+8% move speed' }, stats: { speedMul: 0.08 } },
  { id: 'relic_heart', name: { ko: '심장석 코어', en: 'HEART CORE' }, desc: { ko: '최대 HP +15%, HP 재생 +0.4', en: '+15% max HP, +0.4 regen' }, stats: { maxHpMul: 0.15, hpRegen: 0.4 } },
  { id: 'relic_lens', name: { ko: '탐색 렌즈', en: 'SEEKER LENS' }, desc: { ko: '획득 반경 +35%, MP 재생 +0.6', en: '+35% pickup, +0.6 MP regen' }, stats: { pickupMul: 0.35, mpRegen: 0.6 } },
];

export const DROPS = {
  xpChance: 0.92,
  hpChance: 0.045,
  mpChance: 0.05,
  skillbook: { normal: 0.006, elite: 0.60 },
  awakening: { elite: 0.08, boss: 1.0 },
};

export const PROGRESSION = {
  xpToNext(level) {
    return Math.round(9 + level * 6 + Math.pow(level, 1.55) * 1.9);
  },
  weaponProf: {
    pointsPerSwing: 1.0,
    pointsPerHit: 0.35,
    pointsPerLevel: 70,
    damagePerLevel: 0.025,
    speedPerLevel: 0.015,
  },
  skillProf: {
    pointsPerCast: 8,
    pointsPerLevel: 65,
    powerPerLevel: 0.03,
    costPerLevel: 0.02,
  },
};

/* 비밀 스팟 아이템 카탈로그 — 서버가 itemDrop으로 내려주는 형태와 동일 */
export const SECRET_ITEM_CATALOG = {
  awakening_scroll: { itemId: 'awakening_scroll', kind: 'awakening', rarity: 'secret', name: '숨겨진 각성 두루마리' },
  skill_chip_01: { itemId: 'skill_chip_01', kind: 'skillbook', rarity: 'secret', name: '봉인된 스킬 칩' },
  skill_chip_02: { itemId: 'skill_chip_02', kind: 'skillbook', rarity: 'secret', name: '균열의 스킬 칩' },
  relic_edge: { itemId: 'relic_edge', kind: 'relic', rarity: 'secret', name: '균열의 검날' },
  relic_boots: { itemId: 'relic_boots', kind: 'relic', rarity: 'secret', name: '질풍의 부스터' },
  relic_heart: { itemId: 'relic_heart', kind: 'relic', rarity: 'secret', name: '심장석 코어' },
  relic_lens: { itemId: 'relic_lens', kind: 'relic', rarity: 'secret', name: '탐색 렌즈' },
};

/* 스카우터 아바타 프리셋 ↔ 픽셀 스프라이트 */
export const AVATAR_PRESETS = {
  wanderer_01: { sprite: 'hero_cutter', label: { ko: '어반 원더러', en: 'URBAN WANDERER' } },
  ranger_02: { sprite: 'hero_bow', label: { ko: '시그널 레인저', en: 'SIGNAL RANGER' } },
  arcanist_03: { sprite: 'hero_bat', label: { ko: '아크 브루저', en: 'ARC BRUISER' } },
  brawler_04: { sprite: 'hero_knuckle', label: { ko: '펄스 브롤러', en: 'PULSE BRAWLER' } },
};

/* =========================================================================
 * 세계관 / UI 문구
 * ========================================================================= */
export const LORE = {
  world: {
    ko: '현실의 도시 위에 또 하나의 도시가 겹쳐 있다. 공방, 독립서점, 축제의 무대 — 익숙한 장소일수록 평행세계의 균열이 짙다. 카메라 스카우터는 단순한 AR이 아니라, 겹쳐진 세계의 기운과 몬스터, 다른 플레이어의 진짜 정체, 비밀 유물을 읽어내는 "차원 렌즈"다.',
    en: 'Another city lies over this one. Workshops, indie bookshops, festival stages — the more familiar the place, the deeper the rift. The camera scouter is no AR filter: it is a DIMENSION LENS that reads the other world.',
  },
  hook: {
    ko: '편의점 봉투를 든 평범한 쭈구리가, 차원 렌즈를 켜자 도시를 가르는 성광의 차원검이 되었다.',
    en: 'An ordinary nobody with a convenience-store bag just became a blade of starlight.',
  },
  hookSub: {
    ko: '현실에선 회사에서도, 편의점에서도, 아무도 널 눈여겨보지 않는다. 하지만 이 도시 위에 겹친 평행세계에선 — 네가 전설의 용사다.',
    en: 'Nobody notices you here. But in the city layered over this one, you are the legend.',
  },
  lens: { ko: '차원 렌즈', en: 'DIMENSION LENS' },
  lensOn: { ko: '차원 렌즈 ON — 평행세계가 겹쳐 보입니다', en: 'LENS ON — THE OTHER CITY BLEEDS THROUGH' },
  lensHint: { ko: '카메라를 비추면 평범한 사람들이 진짜 모습으로 드러납니다', en: 'Point the lens: ordinary people show their true forms' },
  radar: { ko: '차원 레이더', en: 'DIMENSION RADAR' },
  rift: { ko: '차원 균열', en: 'RIFT SIGNAL' },
  unclaimed: { ko: '미확인 균열 신호', en: 'UNCLAIMED RIFTS' },
  revealed: { ko: '정체 각성', en: 'TRUE FORM REVEALED' },
  you: { ko: '나', en: 'YOU' },
};

/* 차원 렌즈가 읽어내는 '현실의 평범한 정체' — 스카우터 카드의 반전 연출용 */
export const MUNDANE_PERSONAS = [
  { ko: '텀블러 든 평범한 회사원', en: 'office worker with a tumbler' },
  { ko: '이어폰 끼고 걷던 동네 주민', en: 'neighbor with earbuds in' },
  { ko: '편의점 봉투 든 학생', en: 'student with a store bag' },
  { ko: '카페 알바생', en: 'cafe part-timer' },
  { ko: '퇴근길에 멍하니 선 직장인', en: 'commuter staring into space' },
  { ko: '산책 나온 어르신', en: 'elder out for a walk' },
  { ko: '우산 챙긴 행인', en: 'pedestrian with an umbrella' },
  { ko: '폰만 보며 걷는 사람', en: 'someone glued to their phone' },
];

/* 스카우터 카드 연출 문구 */
export const LENS_CARDS = {
  scanning: { ko: '정체 분석 중…', en: 'ANALYZING…' },
  awakened: { ko: '평행세계에서 각성한 자', en: 'AWAKENED IN THE OTHER WORLD' },
  dormant: { ko: '아직 각성하지 못한 자', en: 'NOT YET AWAKENED' },
  titleFarm: {
    ko: '현실에선 그냥 평범한 시민. 렌즈 너머에선 전설의 용사.',
    en: 'An ordinary citizen here. A legend over there.',
  },
  self: {
    ko: '현실에선 쭈구리, 평행세계에선 용사. 오늘도 살아남으면 레벨업.',
    en: 'A loser here, a hero there. Survive today, level up.',
  },
};

/* =========================================================
 * SPRITES — 16x16 / 24x24 코드 픽셀 매트릭스
 * 각 문자 = 팔레트 색 1픽셀, '.' = 투명.
 * Canvas는 1픽셀=1도트로 오프스크린에 구운 뒤 imageSmoothingEnabled=false로 확대합니다.
 * ========================================================= */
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

/* =========================================================
 * SpriteBank — 코드 픽셀 매트릭스를 캔버스로 굽는 렌더러
 *  · 1도트 = 1px 오프스크린 캔버스에 그린 뒤 정수배 확대
 *  · imageSmoothingEnabled = false 로 선명한 도트 유지
 * ========================================================= */
export class SpriteBank {
  constructor() {
    this._cache = new Map();
    this._silhouette = new Map();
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
