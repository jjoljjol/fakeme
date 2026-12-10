# PARALLEL CITY : 차원 렌즈 — 코어 프레임 설계서 & 백엔드 연동 계약

> 현실 도시 위에 겹친 **평행세계**를 카메라 **차원 렌즈(Dimension Lens)** 로 읽어내는 현실 연동 RPG.
> 빌드 없는 정적 웹 프로토타입 (HTML/CSS/ES Modules) · GitHub Pages 배포 기준 · v0.1.0

| 항목 | 내용 |
|---|---|
| 프로젝트 | 현실 연동 RPG 웹앱 (박종봉 님 × James 님 협업) |
| 담당 | James 측: 코어 RPG 프레임·프로토타입 / 박종봉 측: OpenDesign Map·축제레이더 좌표, Supabase 거리 판정, 프레즌스 백엔드, GitHub Pages 배포 |
| 산출물 | `index.html`, `styles.css`, `data.js`, `adapters.js`, `game.js`, `scouter.js`, `SPEC.md` |
| 실행 | 정적 서버(HTTPS 또는 localhost)에서 `index.html` — 빌드 단계 없음 |

---

## 1. 세계관 · 톤

### 1.1 한 줄 컨셉
> **편의점 봉투를 든 평범한 쭈구리가, 차원 렌즈를 켜자 도시를 가르는 성광의 차원검이 되었다.**

현실에서는 회사에서도, 편의점에서도, 아무도 눈여겨보지 않는 사람.
그러나 이 도시 위에 겹친 **평행세계**에서는 — 전설의 용사다.
이 반전 갭(현실의 쭈구리 ↔ 평행세계의 용사)이 게임의 핵심 재미이자 카피 톤이다.

### 1.2 무대
중세 판타지가 아니라 **현대 도시 · 어반 판타지 / 스트리트 오컬트**.
OpenDesign Map의 도심 공방·독립서점·스튜디오, 축제레이더의 현대 축제 현장, 그리고 스마트폰 카메라가 그대로 게임의 무대가 된다.

| 현실의 장소 | 평행세계에서의 의미 |
|---|---|
| 공방·독립서점·스튜디오 (OpenDesign Map) | 차원 균열이 짙게 고인 `opendesign` 스팟 |
| 축제·페스티벌 현장 (축제레이더) | 사람들의 기운이 모여 문이 열리는 `festival` 스팟 |
| 골목·아스팔트·네온 간판 | 글리치 슬라임·스트리트 섀도우가 새어 나오는 전장 |

### 1.3 카메라 스카우터 = 「차원 렌즈」
단순 AR 필터가 아니다.
현실에 겹쳐진 평행세계의 **기운(몬스터)**, **다른 플레이어의 진짜 정체**, **비밀 유물(스킬북/각성)** 을 읽어내는 장치다.
그래서 HUD 라벨은 `SCOUTER`가 아니라 **`차원 렌즈 / DIMENSION LENS`**, 주변인 카드는 "현실의 평범한 사람 → 차원의 진짜 정체"로 반전 연출된다.

### 1.4 무기·스킬 네이밍 (현실 ↔ 평행세계 대비)
| 무기 ID | 현실 | 평행세계(인게임) | 무기명 |
|---|---|---|---|
| `neon_cutter` | 편의점 커터칼 | 성광의 차원검 | 네온 커터 |
| `signal_bow` | 다이소 고무줄총 | 성좌의 시그널 보우 | 시그널 보우 |
| `arc_bat` | 중고 야구방망이 | 뇌광의 아크 배트 | 아크 배트 |
| `pulse_knuckle` | 그냥 맨주먹 | 성권의 펄스 너클 | 펄스 너클 |

스킬북 예: `오버클럭`(현실에선 키보드 매크로 / 평행계에선 **오버클럭 마검**), `EMP 펄스`, `네온 배리어`, `궤도 타격`(성좌 강림) 등. 각 스킬 정의에 `epithet`(평행계 별칭)과 `mundane`(현실 개그) 필드를 함께 보관한다.

---

## 2. 산출물 · 실행 · 배포

```
downloads/real-world-rpg-frame/
├── index.html      부트(카메라 게이트) · 무기 선택 · 전투 HUD · 차원 렌즈 · 모달
├── styles.css      도트 UI (픽셀 프레임, 세그먼트 바, 스캔라인)
├── data.js         밸런스/무기/스킬/몬스터/아이템 + 코드 픽셀 스프라이트 + SpriteBank
├── adapters.js     MockAdapter · SecretSpotAdapter · RealtimeScouterAdapter (계약 1:1)
├── game.js         전투 루프(60fps, 고정 스텝) · 렌더러 · HUD · 입력 · 상태 머신
├── scouter.js      센서 추상화(카메라/시뮬/안경) · 차원 렌즈 HUD · AR 오버레이
└── SPEC.md         이 문서
```

### 2.1 실행
- **HTTPS 또는 localhost** 에서만 카메라 권한을 요청할 수 있다. (`file://` 불가)
- 로컬 확인: `python3 -m http.server 8000` → `http://localhost:8000/`
- GitHub Pages: `jjoljjol` 저장소 하위 폴더에 6개 파일을 그대로 복사하면 끝. 빌드·번들러·npm 불필요.

### 2.2 백엔드 연결
`index.html`의 설정만 채우면 어댑터가 Supabase를 바라본다.

```html
<script>
  window.RPG_CONFIG = {
    apiBase: 'https://<project>.supabase.co',   // 또는 Edge Function 주소
    apiKey: '<supabase anon key>'
  };
</script>
```

`apiBase`가 비어 있으면 **MockAdapter** 가 동일 스키마로 응답한다(프로토타입/오프라인 데모).
HTTP 호출이 실패하면 `allowMockFallback`에 따라 mock으로 폴백하며, HUD 배지가 `SUPABASE` / `MOCK` / `FALLBACK` 으로 표시된다.

---

## 3. 아키텍처

```
┌───────────────────────────── Browser (정적, 빌드 없음) ─────────────────────────────┐
│                                                                                     │
│  index.html                                                                         │
│     │                                                                               │
│  game.js ── 상태 머신(boot → weapon → game ↔ scouter → result)                       │
│     │   ├─ Input (WASD/방향키 · 터치 조이스틱 · 마우스 조준)                          │
│     │   ├─ Simulation (fixed-step 1/60) : player/enemy/projectile/pickup/spawner    │
│     │   ├─ Renderer (Canvas2D, imageSmoothing=false, SpriteBank)                    │
│     │   └─ HUD (DOM: HP/MP/XP/숙련도/스킬 슬롯, Canvas: 미니 레이더)                 │
│     │                                                                               │
│  scouter.js ── SensorSource 추상화                                                   │
│     │        ├─ CameraSensorSource  (getUserMedia rear, 온디맨드)                    │
│     │        ├─ SimulatedSensorSource (프리뷰 전용 픽셀 도시 피드)                    │
│     │        └─ GlassesSensorSource (스마트 안경 연동 스텁)                           │
│     │        └─ ScouterView (AR 오버레이 + 레이더 + 반전 정체 카드)                    │
│     │                                                                               │
│  adapters.js ── SecretSpotAdapter / RealtimeScouterAdapter / MockAdapter             │
└───────────────┬───────────────────────────────────────┬─────────────────────────────┘
                │ checkSecretSpots / claim              │ syncMyPresence / nearby
                ▼                                       ▼
        ┌─────────────────── Supabase (박종봉 님 측) ───────────────────┐
        │ Postgres + PostGIS   ·  RLS(auth.uid())  ·  SECURITY DEFINER  │
        │ secret_spots (좌표 보관, 클라이언트 비노출)                    │
        │ presence(옵트인) · nearby_players 조회 · rate limit            │
        │ OpenDesign Map / 축제레이더 좌표 동기화 잡                      │
        └──────────────────────────────────────────────────────────────┘
```

### 3.1 프레임 루프
- `requestAnimationFrame` 1개. 누적기(accumulator)로 **1/60 고정 스텝** 시뮬레이션, 렌더는 매 프레임.
- 스카우터가 열려 있으면 전투 시뮬레이션은 **일시정지**되고, 같은 루프가 렌즈 오버레이만 갱신한다(별도 rAF 없음).
- Canvas는 `devicePixelRatio`(최대 2)로 스케일, `imageSmoothingEnabled=false` 로 도트 보존.

### 3.2 파일 간 의존
```
data.js  ← game.js, scouter.js
adapters.js ← game.js
scouter.js ← game.js
```
`data.js`는 순수 정의 + 스프라이트 뱅크만 가지며 DOM/네트워크를 모른다. 어댑터는 게임 규칙을 모르고, 게임은 전송 계층을 모른다.

---

## 4. 게임 시스템

### 4.1 스탯 · 상태바
| 스탯 | 설명 |
|---|---|
| `HP` / `maxHp` | 기본 100. 0이 되면 런 종료. 초당 0.7 재생 + 유물 보정 |
| `MP` / `maxMp` | 기본 30. 초당 2.6 재생. 액티브 스킬의 유일한 자원 |
| `level` / `xp` / `xpNext` | `xpToNext(lv) = round(9 + lv*6 + lv^1.55*1.9)` |
| `weaponProf` | 무기 숙련도 (0~10). 사용할수록 상승, 피해 +2.5%/LV · 쿨 -1.5%/LV |
| `skills[].profLevel` | 스킬 숙련도 (0~10). 시전할수록 상승, 효과 +3%/LV · MP -2%/LV |
| `relics` | 유물 누적 (피해/이속/최대HP/획득반경 등) |
| `awakened` | 각성 여부. 스킬 슬롯 3 → 5 |

### 4.2 클래스 없는(Classless) 무기 · 레벨업
- 시작 시 **무기 1개 선택** (4종). 클래스·직업 없음.
- **레벨업은 기본 공격만 강화**한다. 액티브 스킬 선택창은 존재하지 않는다.
  - 매 레벨: 피해 +13~15%, 쿨타임 -2~3%, 사거리 +1.5~2%
  - 마일스톤(무기별 Lv.3/5/6/9/13 등): 참격 범위, 추가 화살, 관통, 이중 참격, EMP 파문, 연타 수, 돌진 등
- 강화 결과는 레벨업 배너에 수치로 명시된다(`피해 +13% · 쿨타임 -3% · 참격 범위 +24°`).

| 무기 | 역할 | 기본 피해/쿨 | 특징 |
|---|---|---|---|
| 네온 커터 | 균형 근접 광역 | 16 / 0.62s | 전방 120° 참격, Lv.5 충격파 |
| 시그널 보우 | 원거리 관통 | 11 / 0.38s | 다중 화살, 관통, 620 사거리 |
| 아크 배트 | 중량 회전 | 30 / 1.12s | 210° + 매 타격 EMP 파문, 강한 넉백 |
| 펄스 너클 | 초근접 연타 | 8 / 0.19s | 다중 히트, Lv.9 돌진 |

### 4.3 스킬북 · 각성 (핵심 성장축)
- 액티브 스킬은 **몹 드롭 스킬북으로만** 습득한다.
- 기본 슬롯 **3개**. 슬롯이 가득 차면 **교체 모달**(교체 또는 버리기)이 뜨고 전투가 잠시 멈춘다.
- 숨겨진 아이템 **각성(AWAKENING)** 획득 시 슬롯 **5개**로 확장 + 기본 공격 피해 +10% + 최대 HP +10%.
- 스킬은 자동 시전(MP·쿨·대상 조건 충족 시). 슬롯 탭/숫자키로 ON/OFF.

| 스킬 | 코드 | MP | 쿨 | 효과 |
|---|---|---|---|---|
| 오버클럭 | OC | 10 | 12s | 6초 공격속도 +45% |
| EMP 펄스 | EP | 12 | 4.5s | 반경 170 피해 + 감속 |
| 네온 배리어 | NB | 16 | 11s | 70 피해 흡수 5초 |
| 체인 아크 | CA | 10 | 3.2s | 3명 연쇄 감전 |
| 위상 도약 | PD | 8 | 3.8s | 210 순간이동 + 경로 피해 |
| 나나이트 스웜 | NS | 14 | 6.5s | 5초 장판 DoT |
| 궤도 타격 | OS | 18 | 9s | 0.6초 후 반경 172 폭격 |
| 플라즈마 볼트 | PB | 8 | 2.4s | 유도 투사체 + 폭발 |

### 4.4 몬스터 · 웨이브
| ID | 이름 | HP | 속도 | 피해 | XP |
|---|---|---|---|---|---|
| `glitch_slime` | 글리치 슬라임 | 26 | 38 | 7 | 2 |
| `noise_drone` | 노이즈 드론 | 17 | 94 | 6 | 2 |
| `street_shadow` | 스트리트 섀도우 | 48 | 52 | 10 | 3 |
| `signal_ghoul` | 시그널 구울 | 82 | 64 | 13 | 5 |
| `null_wraith` | 널 레이스 | 128 | 46 | 15 | 8 |
| `scrap_ogre` | 스크랩 오우거(정예) | 640 | 36 | 22 | 30 |
| `abyss_warden` | 심연의 파수꾼(보스) | 5400 | 32 | 28 | 260 |

- 체력 스케일 `1 + t/60*0.5`, 피해 `1 + t/180*0.5`, 스폰 간격 `max(0.26, 1.05 - 0.17*t/60)`
- 정예 42초마다, 보스 300초(5분) 등장. 보스 처치 시 프로토타입 클리어.

### 4.5 드롭
| 드롭 | 일반 | 정예 | 보스 |
|---|---|---|---|
| XP 조각 | 92% | 92% | 92% |
| 회복/배터리 | 4.5% / 5% | 동일 | 동일 |
| 스킬북 | 0.6% | 60% | 100% |
| 각성 | 0.15% | 8% | 100% |
| 유물 | - | 40% | - |

---

## 5. 현실 연동 : 차원 렌즈 (v1 필수)

### 5.1 진입 게이트 — 카메라 권한 필수
- 부트 화면에서 `getUserMedia` 로 **후면 카메라 권한을 확인**한다.
- 거부/장치 없음/비HTTPS → **게임 시작 불가**. 사유별 안내 문구 + 재시도 버튼을 노출한다.
  - `PERMISSION_DENIED` : 자물쇠 아이콘 → 카메라 → 허용
  - `NO_DEVICE` : 카메라 없음
  - `CAMERA_UNSUPPORTED` : HTTPS/localhost 필요
- 테스트/데스크톱을 위해 **명시적으로 구분된 보조 옵션**(`DEV / PREVIEW`)만 존재한다.
  - 실제 카메라가 아닌 `SimulatedSensorSource` 를 사용하고, 무기 선택·전투·렌즈 내내 `PREVIEW` 배지가 상시 표시된다.
  - 프리뷰 진입은 실제 시작 버튼과 시각적으로 분리된 박스 안에서만 가능하다.

### 5.2 온디맨드 카메라 생명주기 (배터리·과열 방지)
카메라는 **권한만 받고 상시 켜두지 않는다.**

```
[앱 시작]
  getUserMedia()  →  권한 확인  →  stream.getTracks().forEach(t => t.stop())   ← 즉시 해제
        │
        ▼
[솔로 전투]  카메라 OFF · 도트 아트 평행세계 배경에서 전투
        │
        │  주변 유저 알림 / 비밀 스팟 신호  →  유저가 [차원 렌즈] 진입
        ▼
[스카우터 뷰]  getUserMedia() 재활성화 → 현실 화면 위 AR 오버레이
        │
        │  닫기 · 탭 전환(visibilitychange) · 런 종료
        ▼
              stop() 즉시 종료  →  전투 복귀
```

구현 지점:
- `game._requestCamera()` : 권한 확인 후 `await this.camera.stop()` — `cameraPermission=true` 만 유지
- `game.openScouter()` : 렌즈 진입 시 `await this.camera.start()`
- `game.closeScouter()` / `_stopRun()` / `document.visibilitychange` : `camera.stop()`
- 검증 결과(헤드리스, 가짜 카메라): 권한 확인 직후 `cameraRunning=false` → 렌즈 진입 시 `true` → 닫으면 `false`.

### 5.3 센서 추상화 (스마트 안경 대비)
`SensorSource` 계약만 지키면 HUD/렌즈는 그대로 재사용된다.

```js
class SensorSource {
  get capabilities() { return { video, heading, location, wearable }; }
  async start() {}     // 스트림/센서 시작
  async stop() {}      // 즉시 종료
  tick(dt, heading) {} // (선택) 저해상도 피드 갱신
}
```
- `CameraSensorSource` — 후면 카메라, `getUserMedia`
- `SimulatedSensorSource` — 프리뷰 전용 픽셀 도시 피드(256×144 → 픽셀 확대)
- `GlassesSensorSource` — 스마트 안경 연동 스텁(`GLASSES_SENSOR_NOT_IMPLEMENTED`). 안경 SDK가 붙으면 `SensorRegistry.glasses` 팩토리만 교체.

또한 HUD는 `ScouterView` 하나로 AR 오버레이·레이더·카드 렌더를 담당하므로, 화면비가 다른 안경 뷰포트에서도 동일 코드로 그린다.

### 5.4 차원 렌즈 HUD
- 카메라 피드 위 Canvas 오버레이: 코너 브래킷, 스캔라인, 방위 눈금, 중앙 레티클, 스캔 스윕
- **주간 실외 시인성 (v0.1.1)**: 밝은 피드 위에서도 브래킷·레티클·거리/방위 텍스트가 읽히도록 흰 헤일로 + 딥 시안 이중 외곽, 텍스트는 흰 스크림(`rgba(255,255,255,0.72)`) + 다크 스트로크(`rgba(27,35,48,0.9)`) + 딥 컬러 채움. `SimulatedSensorSource` 프리뷰 피드는 낮 도시(파란 하늘·연한 원경 빌딩·따뜻한 아스팔트·파스텔 간판)로 다시 그림.
- **주변 플레이어**: FOV(68°) 안이면 브래킷 + 도트 아바타 + `LV · ANON-XXXX · 거리`, 밖이면 화면 가장자리 화살표 + 거리
- **비밀 스팟**: 금색 다이아 마커 + 거리/방위
- **레이더**: 반원 스윕, 플레이어(시안)·균열(금색) 블립
- 스캔 시 카드가 **실루엣(현실의 평범한 사람) → 도트 용사(진짜 정체)** 로 반전 연출된다.

---

## 6. 프라이버시 · 노출 동의 (Opt-in)

### 6.1 기본값은 스텔스
- **`presenceSharing` 기본 OFF**. 유저가 명시적으로 켜야만 `syncMyPresence` 로 위치·존재가 전송된다.
- HUD의 `스텔스/노출 ON` 버튼, 렌즈 패널의 `노출 OFF/ON` 토글로 **원터치 전환**.
- 끄면 다음 폴링부터 전송이 즉시 중단되고, 서버에는 "존재하지 않는" 상태가 된다(서버 측 TTL로 잔여 프레즌스 만료).
- 스텔스 중에도 스캔은 가능하지만, 질의 좌표는 약 100m 격자(`toFixed(3)`)로 **거칠게** 전송하고 `presenceShared:false` 를 함께 보낸다. 서버는 질의자를 저장하지 않아야 한다.

### 6.2 비식별 표시
렌즈 화면에는 **실명·실사 사진·정확한 위경도**를 절대 표시하지 않는다.
| 표시 O | 표시 X |
|---|---|
| 익명 닉네임 `ANON-XXXX` (anon-id 해시) | 실명/핸들 |
| 도트 용사 아바타(`avatarPreset`) | 실사 사진 |
| 무기·레벨·각성 여부 | 정확한 좌표(lat/lng) |
| 대략 거리(m)·방위(°) | 상세 주소/장소명 |

> ⚠️ 계약서의 `onNearbyPlayers` 배열에는 `lat`/`lng`가 포함되어 있으나(박종봉 님 측 스키마), **클라이언트는 이를 화면에 쓰지 않고 저장하지 않는다.** 가능하면 서버에서 `distanceM/bearingDeg`만 내려주는 쪽을 권장한다.

### 6.3 녹화·캡처 없음
- UI 어디에도 녹화/스크린샷/저장 버튼이 없다.
- 카메라 프레임은 `<video>` → Canvas 오버레이로만 쓰이며 **어떤 네트워크 요청에도 포함되지 않는다.** 서버로 가는 것은 `lat/lng/거리/방위/레벨/무기` 등 메타데이터뿐이다.
- 렌즈 하단에 `카메라 영상은 기기 안에서만 처리됩니다 · 녹화·캡처·저장 없음` 상시 고지.

---

## 7. 비밀 장소 아이템 · 서버 거리 판정

### 7.1 원칙
1. **좌표는 서버에만 존재한다.** 클라이언트로 절대 내려보내지 않는다.
2. 클라이언트는 `checkSecretSpots({ playerId, lat, lng, accuracy })` 만 호출한다.
3. 서버가 반경 내 스팟을 판정해 `spotToken`(불투명), `distanceM`, `bearingDeg`, `itemDrop` 만 반환한다.
4. 클라이언트는 `distanceM/bearingDeg` 로 마커를 배치한다 → 좌표 없이도 위치 표현 가능.
5. 획득 시 `claimSecretSpot` 으로 서버가 **한 번 더 거리 검증** 후 아이템을 확정한다.

### 7.2 흐름
```
전투 중 3초마다 checkSecretSpots(lat,lng)
        │
        ├─ nearbySpots[] 없음 → HUD에 "균열 없음" / radarHint만 갱신
        └─ nearbySpots[] 있음
              → 마커 생성(거리·방위 기반) + 토스트 "차원 균열 감지"
              → 플레이어가 46유닛 이내 접근
              → claimSecretSpot(spotToken, lat, lng)
                    ├─ ok → itemDrop 지급(스킬북/각성/유물) + 이펙트
                    └─ TOO_FAR / ALREADY_CLAIMED → 3초 후 재시도
```

### 7.3 프로토타입의 mock 스팟
`MockAdapter` 내부에만 6개 스팟 좌표가 있고(기준점 + 동/북 오프셋), 응답에는 좌표가 포함되지 않는다.
첫 스팟은 시작점에서 약 31m — 걸어가면 바로 균열이 열려 흐름을 시연할 수 있다.
**실서비스 전환 시 mock 좌표 테이블은 삭제하고 Supabase RPC만 사용한다.**

---

## 8. 백엔드 API 계약 (박종봉 님 측 스키마 1:1)

모든 요청은 `POST` + `Content-Type: application/json`.
Supabase라면 `apikey` / `Authorization: Bearer <anon key>` 헤더를 함께 보낸다(`adapters.js` HttpTransport).

### 8.1 비밀 장소 스팟 판정 — `checkSecretSpots`

**Request**
```json
{
  "playerId": "anon_2f81c0d3a4",
  "lat": 37.56632,
  "lng": 126.97795,
  "accuracy": 20
}
```

**Response 200**
```json
{
  "nearbySpots": [
    {
      "spotToken": "st_7b21a9c4",
      "source": "opendesign",
      "distanceM": 38,
      "bearingDeg": 142,
      "itemDrop": {
        "itemId": "awakening_scroll",
        "kind": "awakening",
        "rarity": "secret",
        "name": "숨겨진 각성 두루마리",
        "isFirstDiscovery": true
      }
    }
  ],
  "radarHint": { "hasUnclaimedWithin500m": true }
}
```

| 필드 | 타입 | 설명 |
|---|---|---|
| `source` | `"opendesign" \| "festival"` | OpenDesign Map / 축제레이더 |
| `spotToken` | string | 불투명 토큰. 좌표를 추론할 수 없어야 함 |
| `distanceM` | number | 서버 계산 거리(반올림 m) |
| `bearingDeg` | number | 0=북, 90=동 (시계방향) |
| `itemDrop.kind` | `awakening \| skillbook \| relic` | 지급 아이템 종류 |
| `itemDrop.rarity` | string | `secret` 고정(확장 여지) |
| `itemDrop.isFirstDiscovery` | boolean | 최초 발견 여부(연출/기록용) |
| `radarHint.hasUnclaimedWithin500m` | boolean | 500m 내 미획득 균열 존재 여부(방향·위치 비노출) |

**규칙**
- 반경 밖 스팟은 **어떤 정보도 반환하지 않는다**(개수·방향 포함).
- 권장 레이트리밋: 플레이어당 1.5초. 초과 시 빈 배열 + `radarHint:false`(프로토타입 mock과 동일).
- `accuracy`가 큰 경우(>50m) 판정 반경을 보수적으로 축소할 것을 권장.

### 8.2 스팟 획득 — `claimSecretSpot` *(제안 확장 · 박종봉 님 측 확인 필요)*

**Request**
```json
{ "playerId": "anon_2f81c0d3a4", "spotToken": "st_7b21a9c4", "lat": 37.56635, "lng": 126.97799 }
```

**Response 200**
```json
{
  "ok": true,
  "spotToken": "st_7b21a9c4",
  "itemDrop": {
    "itemId": "awakening_scroll",
    "kind": "awakening",
    "rarity": "secret",
    "name": "숨겨진 각성 두루마리",
    "isFirstDiscovery": true
  },
  "claimedAt": "2026-12-10T07:12:44.000Z"
}
```

**실패**
```json
{ "ok": false, "code": "TOO_FAR", "distanceM": 92 }
```
`SPOT_NOT_FOUND` · `ALREADY_CLAIMED` · `TOO_FAR` · `RATE_LIMITED`

> ⚠️ 이 엔드포인트는 원본 스키마에 없어 **본 프로토타입에서 제안한 확장**이다. 서버 측 구현 확정 전까지는 `MockAdapter.claimSecretSpot` 이 동일 형태로 응답한다.

### 8.3 실시간 주변 유저 스카우터 — `RealtimeScouterAdapter`

**송신 `syncMyPresence`** *(옵트인 ON일 때만 전송)*
```json
{
  "playerId": "anon_2f81c0d3a4",
  "lat": 37.56632,
  "lng": 126.97795,
  "headingDeg": 142,
  "level": 7,
  "weaponId": "neon_cutter",
  "skillCount": 3,
  "isAwakened": false
}
```

**수신 `onNearbyPlayers`** — 객체 배열
```json
[
  {
    "playerId": "anon_95b7e1c208",
    "lat": 37.5665,
    "lng": 126.9780,
    "distanceM": 24,
    "bearingDeg": 85,
    "level": 7,
    "weaponId": "signal_bow",
    "skillCount": 3,
    "isAwakened": false,
    "avatarPreset": "ranger_02"
  }
]
```

| 필드 | 설명 |
|---|---|
| `playerId` | 익명 ID. 화면에는 `ANON-XXXX` 로만 표기 |
| `avatarPreset` | `wanderer_01` · `ranger_02` · `arcanist_03` · `brawler_04` → 도트 아바타 매핑 |
| `distanceM` / `bearingDeg` | 서버 계산. 클라이언트는 좌표를 표시하지 않음 |
| `lat` / `lng` | 스키마 호환용. **클라이언트 미표시·미저장** |

**질의(프로토타입 구현)** — `POST /rpc/nearby_players`
```json
{ "playerId": "anon_...", "lat": 37.566, "lng": 126.978, "radiusM": 500, "presenceShared": false }
```
- `presenceShared:false`(스텔스)면 서버는 이 질의를 **프레즌스로 기록하지 않아야 한다**.

### 8.4 진행도 저장 — `syncProgress` *(제안)*
```json
{
  "playerId": "anon_2f81c0d3a4",
  "state": {
    "level": 9,
    "weaponId": "arc_bat",
    "awakened": true,
    "skills": [{ "id": "emp_pulse", "profLevel": 3 }],
    "weaponProf": { "points": 42, "level": 4 },
    "relics": ["relic_edge"],
    "playTime": 320,
    "kills": 184
  },
  "clientTs": "2026-12-10T07:20:00.000Z"
}
```
응답 `{ "ok": true, "savedAt": "..." }`. 프로토타입은 localStorage 백업만 수행한다.

### 8.5 Supabase 구현 가이드 (권장)

```sql
create table secret_spots (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('opendesign','festival')),
  title text not null,
  item_id text not null,
  kind text not null check (kind in ('awakening','skillbook','relic')),
  rarity text not null default 'secret',
  geo geography(Point, 4326) not null,
  reveal_radius_m int not null default 45,
  is_claimed boolean not null default false,
  claimed_by uuid,
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on secret_spots using gist (geo);

create table presence (
  player_id text primary key,
  user_id uuid references auth.users(id),
  geo geography(Point, 4326) not null,
  heading_deg numeric,
  level int, weapon_id text, skill_count int, is_awakened boolean,
  avatar_preset text,
  shared boolean not null default false,
  updated_at timestamptz not null default now()
);
```

- `check_secret_spots(p_lat, p_lng, p_accuracy)` — `SECURITY DEFINER` 함수에서만 `geo` 를 읽고,
  반환 JSON에는 **거리·방위·토큰만** 담는다. `ST_DWithin` 사용.
- `claim_secret_spot(p_token, p_lat, p_lng)` — `FOR UPDATE` 로 동시 획득 방지, 거리 재검증 후 `is_claimed` 세팅.
- `nearby_players` — `shared = true` 이고 `updated_at > now() - interval '2 minutes'` 인 행만, 500m 이내.
- RLS: `presence` 는 본인 행만 insert/update, `secret_spots` 는 select 정책을 두지 않고 RPC로만 접근.
- OpenDesign Map / 축제레이더 좌표는 서버 잡에서 `secret_spots` 로 적재(클라이언트 배포물에 절대 포함하지 않음).

---

## 9. 데이터 구조 (클라이언트 상태)

### 9.1 런타임 플레이어
```js
{
  x, y, hp, maxHp, mp, maxMp,
  level, xp, xpNext,
  weaponId: 'neon_cutter',
  weaponProf: { points: 128, level: 4 },
  skills: [{ id: 'emp_pulse', enabled: true, cd: 0, profPoints: 12, profLevel: 2 }],
  slotCap: 3,          // 각성 시 5
  awakened: false,
  relics: ['relic_edge'],
  stats: { damageMul: 1.1, speedMul: 1, maxHpMul: 1, hpRegen: 0, mpRegen: 0, pickupMul: 0, attackSpeedMul: 1 },
  shield: 0, shieldTimer: 0, overclock: 0,
  facing: -1.57, attackCd: 0.31, invuln: 0.4
}
```

### 9.2 무기 정의 (`data.js`)
```js
neon_cutter: {
  id, name: { ko, en }, reality: { ko, en }, epithet: { ko, en },
  sprite: 'hero_cutter', accent: '#2de2ff',
  stats: { damage: 16, cooldown: 0.62, range: 100, arcDeg: 120, projectiles: 1, pierce: 0, splash: 0, hits: 1, knockback: 160 },
  perLevel: { damage: 0.13, cooldown: -0.026, range: 0.02 },
  milestones: [{ lv: 5, kind: 'shockwave', value: 0.45, label: { ko: '충격파 해금' } }]
}
```

### 9.3 스킬북 · 각성 · 유물
```js
SKILLS.plasma_bolt = { id, code: 'PB', name, epithet, mundane, desc, mpCost, cooldown, damage, splash, kind: 'bolt' }
AWAKENING = { id: 'awakening_scroll', slotCap: 5, stats: { damageMul: 0.10, maxHpMul: 0.10 } }
RELICS = [{ id: 'relic_edge', name, desc, stats: { damageMul: 0.10 } }, ...]
```

### 9.4 스프라이트
```js
SPRITES.hero_cutter = {
  w: 16, h: 16,
  palette: { '.': null, 'k': '#0a0c14', 'c': '#2de2ff', ... },
  rows: ['................', '............kc..', ...]   // 16자 × 16행
}
```
`SpriteBank` 가 1도트=1px 오프스크린 캔버스로 굽고, 정수배 확대 + `imageSmoothingEnabled=false` 로 그린다. 실루엣(회색) 버전도 캐시해 "렌즈 켜기 전 평범한 사람" 연출에 쓴다.

---

## 10. 디자인 시스템 (레트로 픽셀 · 어반)

### 10.1 팔레트 (v0.1.1 — 밝은 낮 현대 도시, 단일 라이트 테마)
| 역할 | 값 |
|---|---|
| 배경/아스팔트 | `#e9f1f8` · `#c2bba9` (따뜻한 아스팔트) · `#d6cfbd` (보도블록) |
| 패널/프레임 | `rgba(255,255,255,0.88)` · `#b7cfe2` (파스텔 보더) |
| 본문 텍스트 | `#1b2330` · `#4b5b70` (보조) |
| 시안(차원 렌즈) | `#0891b2` · `#0e7490` |
| 금색(균열/각성) | `#92400e` (텍스트) · `#d97706` (스프라이트/이펙트) |
| 마젠타(위험) | `#db2777` · `#dc2626` |
| 그린/바이올렛 | `#15803d` · `#7c3aed` |
| 상태바 | HP 코랄 `#f43f5e→#be123c` · MP 스카이 `#0ea5e9→#0369a1` · XP 레몬 `#eab308` (1px 다크 아웃라인) |

### 10.2 규칙
- 모든 캔버스 `imageSmoothingEnabled = false`, `image-rendering: pixelated`
- 스프라이트는 16×16(캐릭터·몹·아이템), 24×24(정예·보스), 8×8(파편)
- UI 프레임은 2~4px 계단형 box-shadow, 모서리 노치(`clip-path`), 라운드 없음
- 바는 세그먼트 스트라이프(`repeating-linear-gradient`) + 픽셀 텍스트
- 전체 화면 스캔라인 오버레이 (`.scanlines`, `pointer-events:none`) — 밝은 배경에서 거슬리지 않게 불투명도 **0.03**
- 폰트: `ui-monospace / Menlo / Consolas` (숫자·영문) + 시스템 고딕 (한글), 외부 폰트 로드 없음
- **단일 라이트 테마** — 다크 테마 병행 없음. 「평행세계」 연출(스캔 카드 실루엣 반전 등)에서만 어두운 대비를 부분적으로 허용
- **시인성 기준**: 본문 텍스트 대비 ≥ 4.5:1, 대형 숫자(HUD) ≥ 3:1. 카메라 피드 위 오버레이 텍스트는 흰 스크림 + 다크 스트로크 이중 외곽으로 보장

### 10.3 화면
1. **부트** — 로고, 훅 카피, 카메라 게이트, DEV/PREVIEW 분리 박스
2. **무기 선택** — 4종 카드(픽셀 아트, 현실↔평행계 대비 문구, 수치, 설명)
3. **전투 HUD** — HP/MP/XP, LV·시간·킬, 미니 레이더, 주변·균열 힌트, 무기 숙련도, 스킬 슬롯, 조이스틱/차원 렌즈/일시정지/스텔스
4. **차원 렌즈** — 카메라 + AR 오버레이 + 레이더 + 반전 정체 카드 + 노출 토글 + 균열 목록
5. **모달** — 일시정지, 스킬 교체, 결과, 조작법

---

## 11. 검증 결과 (헤드리스 Chromium 161 · 390×844 / 1280×820)

| 항목 | 결과 |
|---|---|
| `index.html` 로드 · 모듈 6개 200 | ✅ |
| JS 콘솔 에러 / `window.__ERRORS__` | ✅ **0건** |
| 카메라 권한 → 무기 선택 진입, 직후 스트림 OFF | ✅ `cameraRunning=false` |
| 카메라 거부/없음 → 게임 시작 차단(게이트) | ✅ boot 유지 + `NO_DEVICE` 안내 |
| 프레임 레이트 (헤드리스 rAF 측정) | ✅ ~60fps |
| 무기 선택 → 전투 루프 (12초, Lv.2, 13킬, 피격) | ✅ |
| 스킬북 습득 → 슬롯 3 유지 | ✅ |
| 각성 → 슬롯 5 확장 | ✅ |
| 5슬롯 가득 후 스킬북 → 교체 모달 | ✅ (교체/버리기 동작) |
| 차원 렌즈 진입 → 카메라 ON, 전투 일시정지 | ✅ `cameraRunning=true`, `phase=paused` |
| 렌즈 닫기 → 카메라 OFF, 전투 재개 | ✅ `cameraRunning=false`, `phase=running` |
| 비밀 스팟 감지 → 마커 32m · 획득 흐름 | ✅ |
| 스텔스 기본 OFF / 원터치 ON·OFF | ✅ |
| 스텔스 시 `syncMyPresence` 중단 | ✅ 전송 타임스탬프 불변 |
| 액티브 스킬 8종 시전 경로 | ✅ 에러 0건 |
| 일시정지 · 사망 결과 화면 | ✅ |
| 데스크톱 1280×820 레이아웃 | ✅ |

재현 스크립트: `work4j/rpg-frame-build/check2.py`, `check3.py` (Playwright + 로컬 정적 서버 + Chromium)
검증 환경: Chromium 161 headless · 가짜 카메라(`--use-fake-device-for-media-stream`) 및 카메라 없음 두 경로 모두 확인.

### 11.1 v0.1.1 라이트 테마 개편 검증 (헤드리스 Chromium 158 · 390×844 / 1280×820)

| 항목 | 결과 |
|---|---|
| 5화면 전/후 스크린샷 (부트·무기·전투·렌즈·일시정지) | ✅ `shots/before/` · `shots/after/` (390×844, 데스크톱 전투 추가) |
| 전투 맵 낮 도시 판독 | ✅ 따뜻한 아스팔트·보도블록·횡단보도·가로수(잎 그늘)·파스텔 간판(코랄/민트/레몬)·맨홀·차선 식별됨 |
| JS 콘솔 에러 / `window.__ERRORS__` | ✅ **0건** (전/후 동일) |
| 프레임 레이트 (헤드리스 rAF 측정) | 모바일 390×844: 전/후 동일 **60.3fps** (vsync 상한). 데스크톱 1280×820: 변경 전 53.0/53.7/54.7 → 변경 후 47.0/50.3/51.0 (3회 평균 49.4; 플로팅 텍스트 strokeText 제거 후 51.8). 헤드리스 소프트웨어 렌더링 기준, 실기기에서는 다를 수 있음 |
| 대비 실측 (스크린샷 픽셀 샘플링, WCAG) | ✅ 본문 ≥ 4.5:1 — 부트 6.02~13.29, 무기 6.55~7.09, 렌즈 4.76~7.58, 모달 5.96~13.6. HUD ≥ 3:1 — LV 3.27, 시간 7.53, 주변 4.96, 숙련도 6.03, HP 바 숫자 3.24 (중앙 밴드 실측) |
| 차원 렌즈 주간 시인성 | ✅ 밝은 피드 위 브래킷·레티클(흰 헤일로 + 딥 시안 이중 외곽)·거리/방위 텍스트(흰 스크림 + 다크 스트로크) 판독됨. 렌즈 상태바 4.92 |
| 기능 회귀 (전/후 동일) | ✅ 전투 루프(킬 1→5), 렌즈 진입 시 일시정지·닫으면 재개, 스텔스 기본 OFF + 토글, 스킬 슬롯 3, 카메라 `cameraRunning=false`, 스킬 자동 시전(데스크톱 run에서 `nanite_swarm` 습득·시전 확인) |
| 스캔라인 | ✅ 불투명도 0.55 → **0.03** |
| `theme-color` | ✅ `#05070d` → `#dbeafe` |

미검증: 실제 카메라 스트리밍·실기기 fps/발열(Buffy B 영역), `weapon-foot` 문구(화면 아래 접힘 — 동일 `#4b5b70` 색상이라 구조상 동일 대비, 스크린샷 미포함), 실외 직사광선 하 렌즈 시인성(실기기 확인 필요).

---

## 12. 남은 일 · 확인 필요

1. **`claimSecretSpot` 계약 확정** — 원본 스키마에 없어 제안 형태로 구현했다. Supabase RPC 이름/응답 확정 필요.
2. **`onNearbyPlayers`의 lat/lng** — 스키마에는 있으나 화면·저장에 쓰지 않는다. 서버에서 제거하거나 거칠게 내려주는 것을 권장.
3. **프레즌스 TTL** — 스텔스 전환 후 서버에 남은 행의 만료(권장 2분) 정책 확정.
4. **실제 GPS 이동 ↔ 게임 유닛 보정** — 현재 `CONFIG.world.metersPerUnit = 0.2` 는 데모용. 실서비스는 실제 이동만으로 스팟 판정하도록 서버 기준으로 재보정.
5. **OpenDesign Map / 축제레이더 좌표 적재 잡** — 박종봉 님 측 담당. 클라이언트 번들에 절대 포함 금지.
6. **스마트 안경** — `GlassesSensorSource` 스텁만 존재. 안경 SDK 연동 시 `SensorRegistry` 팩토리 교체.
7. **사운드/BGM** — 프로토타입 미포함(v2).
8. **다국어** — 현재 한국어 우선 + 영문 병기. `data.js`의 `{ko,en}` 구조로 확장 가능.

---

## 13. 변경 이력

- 2026-12-10 v0.1.1 — 다크 → 밝은 낮 현대 도시 / 라이트 도트 비주얼 개편 (단일 라이트 테마)
  - 전투 맵: 따뜻한 아스팔트(`#c2bba9`)·보도블록·횡단보도·맨홀·가로수(잎 그늘)·파스텔 간판(코랄/민트/레몬)·낮 하늘·연한 원경 빌딩. 밤·네온 글로우 연출 제거
  - HUD/모달: 반투명 화이트 패널(약 88%) + 파스텔 보더 + 다크 텍스트(`#1b2330` 계열). 상태바 HP 코랄·MP 스카이·XP 레몬 + 1px 다크 아웃라인
  - 차원 렌즈: `SimulatedSensorSource` 프리뷰 피드를 낮 도시로 다시 그림. 오버레이 브래킷·레티클·거리/방위 텍스트는 흰 스크림 + 다크 스트로크 이중 외곽으로 주간 실외 시인성 확보
  - 부트 화면: 낮 도시 픽셀 일러스트 배경 + 딥네이비 로고 텍스트. `theme-color` 라이트 값(`#dbeafe`)으로 교체
  - 스캔라인 오버레이 불투명도 0.55 → 0.03
  - 팔레트·스프라이트 색만 변경 (`data.js` 밸런스 수치·`game.js` 로직 변경 없음. `game.js`는 색 상수·시각 프롭 추가만)
  - 검증: §11 v0.1.1 표 참조 (전/후 스크린샷 5화면, 대비·콘솔·fps 실측)

- 2026-12-10 v0.1.0
  - 코어 프레임 + 플레이 가능 프로토타입 최초 작성
  - 백엔드 어댑터 스키마를 박종봉 님 측 제공 JSON과 1:1로 반영
  - 전체 비주얼을 코드 픽셀 아트(16×16/24×24)로 통일
  - 세계관을 현대 어반 판타지·평행세계로 전환, 무기/스킬/몬스터 네이밍 반영
  - 오프닝 훅·렌즈 HUD·반전 정체 카드 톤 반영
  - 카메라 온디맨드 생명주기(권한 후 즉시 해제, 렌즈에서만 활성)
  - 프레즌스 옵트인/스텔스 토글, 비식별 표시 정책 반영
