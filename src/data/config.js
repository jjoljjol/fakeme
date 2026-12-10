/* =========================================================================
 * src/data/config.js — 설정·진행·드롭·문구 (A5: data.js에서 이동)
 * -------------------------------------------------------------------------
 *  · CONFIG(월드/플레이어/스폰/스카우터) · PROGRESSION · DROPS
 *  · AWAKENING · RELICS · SECRET_ITEM_CATALOG · AVATAR_PRESETS
 *  · LORE · MUNDANE_PERSONAS · LENS_CARDS
 *  · 값은 하나도 바꾸지 않았다. 이동만 했다(James 소유 영역).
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

export const SECRET_ITEM_CATALOG = {
  awakening_scroll: { itemId: 'awakening_scroll', kind: 'awakening', rarity: 'secret', name: '숨겨진 각성 두루마리' },
  skill_chip_01: { itemId: 'skill_chip_01', kind: 'skillbook', rarity: 'secret', name: '봉인된 스킬 칩' },
  skill_chip_02: { itemId: 'skill_chip_02', kind: 'skillbook', rarity: 'secret', name: '균열의 스킬 칩' },
  relic_edge: { itemId: 'relic_edge', kind: 'relic', rarity: 'secret', name: '균열의 검날' },
  relic_boots: { itemId: 'relic_boots', kind: 'relic', rarity: 'secret', name: '질풍의 부스터' },
  relic_heart: { itemId: 'relic_heart', kind: 'relic', rarity: 'secret', name: '심장석 코어' },
  relic_lens: { itemId: 'relic_lens', kind: 'relic', rarity: 'secret', name: '탐색 렌즈' },
};

export const AVATAR_PRESETS = {
  wanderer_01: { sprite: 'hero_cutter', label: { ko: '어반 원더러', en: 'URBAN WANDERER' } },
  ranger_02: { sprite: 'hero_bow', label: { ko: '시그널 레인저', en: 'SIGNAL RANGER' } },
  arcanist_03: { sprite: 'hero_bat', label: { ko: '아크 브루저', en: 'ARC BRUISER' } },
  brawler_04: { sprite: 'hero_knuckle', label: { ko: '펄스 브롤러', en: 'PULSE BRAWLER' } },
};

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
