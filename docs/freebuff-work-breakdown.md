# fakeme Phase 2 — Freebuff 작업 분해표

> **용도:** 종봉님이 귀가 후 Freebuff(Buffy)에 그대로 지시할 수 있는 작업표.
> 설계안 본문은 `advancement-design.md`를 참조한다. **코드 PR은 이 표의 단위별로,
> 한 번에 하나씩** 연다. 설계안과 이 표에는 코드가 없다.
>
> **진행 규칙 (허브 오케스트레이션 기준)**
> - 브랜치: `freebuff/fakeme-phase2-<slug>` (예: `freebuff/fakeme-phase2-esbuild`).
>   `main` 직접 푸시 금지, 셀프 머지 금지(파티글 또는 리뷰어가 머지).
> - 작업 단위는 순서대로 진행한다. 의존성이 있는 단위는 앞 단위의 수용 기준 통과 후 시작한다.
> - 매 단위 완료 시: 회귀 체크리스트(설계안 §6.2) 통과 + 콘솔 에러 0 + 스크린샷(해당 시) 첨부.
> - 비밀값(apiKey, Supabase anon key 등)은 읽지도 쓰지도 않는다. 실 비밀 스팟 좌표는 다루지 않는다.
> - `data.js` 밸런스 수치·`styles.css` 비주얼 값은 James(뚱쓰) 소유 — 변경이 필요하면
>   설계안의 "제안"을 그대로 넣지 말고, James 확인을 먼저 받는다.
> - A 리뷰 3대 원칙(좌표 비노출·카메라 생명주기·프레즌스 기본 OFF)을 깨는 변경은 금지.
> - `window.__GAME__` 제거(E6)는 상용 런칭 전 필수(P0)이나, 개발 중 디버깅이 필요하면
>   빌드 플래그로만 활성화한다.
> - 난이도: 하 = 반나절 이내, 중 = 1–2일, 상 = 3일 이상 (예상이며, 실측이 아님).

## Phase A — 기반: 모듈 분리 + 빌드 (먼저 한다. 이후 모든 작업의 토대)

| ID | 작업 단위 | 순서·의존성 | 브랜치 제안 | 수용 기준 | 난이도 |
|---|---|---|---|---|---|
| A1 | esbuild 도입: `npm init` + `esbuild` 설치, `src/main.js` 진입점, `npx esbuild src/main.js --bundle --minify --sourcemap --outfile=dist/bundle.js` 빌드 명령, `index.html`이 `dist/bundle.js`를 로드하게 변경. Pages legacy 유지(`dist/` 커밋) | 맨 처음. 의존성 없음 | `freebuff/fakeme-phase2-esbuild` | 빌드 성공, 라이브와 동일하게 동작, minified JS ≤ 120KB [목표] | 하 |
| A2 | `src/core/input.js` 분리: `Input` 클래스(조이스틱·키보드·마우스·터치)를 `game.js`에서 분리. 인터페이스(이동 벡터 반환) 동일 유지 | A1 이후 | `freebuff/fakeme-phase2-input` | 기존 입력 동작 동일, 회귀 통과 | 하 |
| A3 | `src/render/fx.js` + `src/render/hud.js` 분리: 이펙트·파티클·플로팅 텍스트·쉐이크와 HUD·스킬 카드·모달을 렌더 모듈로 분리. render는 sim 상태 읽기만 | A1 이후 (A2와 병렬 가능) | `freebuff/fakeme-phase2-render` | 렌더 결과 동일, 60fps 유지 [목표], 대비 기준 유지 | 중 |
| A4 | 시뮬레이션 분리: `src/sim/spawn.js`(스포너), `src/sim/combat.js`(무기·투사체·피해), `src/sim/skills.js`(`_updateSkills`), `src/sim/enemies.js`(적 AI), `src/sim/pickups.js`(드롭·XP·유물) | A2·A3 이후 | `freebuff/fakeme-phase2-sim` | 동작 동일, 회귀 통과, 순환 import 없음 | 상 |
| A5 | `src/data/` 분리: `data.js`를 `weapons.js`·`skills.js`·`enemies.js`·`sprites.js`·`config.js`로 파일 이동만. **값 변경 금지** | A4 이후 | `freebuff/fakeme-phase2-data` | 모든 수치 동일( diff로 값 변경 0건 확인), 회귀 통과 | 중 |
| A6 | `src/core/loop.js` + `src/core/state.js` 분리 마무리: 고정 스텝 1/60·어큐뮬레이터와 Game 상태 분리. 의존 방향 정리(`data` → `sim` → `render`) | A5 이후 | `freebuff/fakeme-phase2-core` | 동작 동일, 의존 방향 문서와 일치 | 중 |

## Phase B — 비주얼: 타일맵 + 스프라이트 + 타격감

| ID | 작업 단위 | 순서·의존성 | 브랜치 제안 | 수용 기준 | 난이도 |
|---|---|---|---|---|---|
| B1 | Tiled 타일맵 로더: Tiled JSON(`.tmj`) 로드 + 6레이어 렌더(`ground`/`road-mark`/`props`/`buildings-far`/`buildings-near`/`sky`) + 패럴랙스(원경 0.3×, 근경 0.6×) | A6 이후 | `freebuff/fakeme-phase2-tilemap` | 타일맵 로드 후 60fps 유지 [목표], 레이어별 패럴랙스 동작 | 상 |
| B2 | 도시 타일·스프라이트 시트 제작: 건물·차량·표지판·가로수·도로 소품 시트 1장(1024×1024 이하) + JSON 프레임 정의. 팔레트는 v0.1.1 낮 테마 패밀리 유지(James 확인) | B1 이후 (제작은 B1과 병렬 가능) | `freebuff/fakeme-phase2-citysheet` | 시트 총 ≤ 512KB [목표], 낮 테마와 어울림 | 상 |
| B3 | SpriteBank 시트 어댑터: 코드 매트릭스와 시트 JSON을 둘 다 읽는 로더. 기존 매트릭스는 폴백으로 유지 | A6 이후 (B1과 병렬 가능) | `freebuff/fakeme-phase2-spritebank` | 매트릭스·시트 모두 렌더됨, 회귀 통과 | 중 |
| B4 | 플레이어 스프라이트 교체: 4종(커터·보우·배트·너클) 걷기 4 + 공격 2 + 피격 1 + 대기 2프레임, 24×24px. LibreSprite 제작 | B3 이후 | `freebuff/fakeme-phase2-hero-sprite` | 걷기·공격·피격 육안 구분, 60fps 유지 | 상 |
| B5 | 몬스터·보스 스프라이트 교체: 일반 5종 4–6프레임, 엘리트 6–8프레임 + 오라, 보스 11프레임(48×48px). 매트릭스 제거는 전부 교체된 뒤에만 | B4 이후 | `freebuff/fakeme-phase2-mob-sprite` | 종별 애니메이션 구분, 회귀 통과 | 상 |
| B6 | 타격감: 히트스톱(처치 40ms/엘리트 70ms/보스 120ms, 합산 상한 200ms) + 파티클 전용 풀 120개 + 트라우마 쉐이크(진폭 = 트라우마²×10px, 감쇠 1.5/s) + 크리티컬 연출(1.4배 + 노란색) | A6 이후 (B4·B5와 병렬 가능) | `freebuff/fakeme-phase2-hitfeel` | 체감상 타격감 있음, 60fps 유지, 쉐이크 OFF 설정 포함 | 중 |

## Phase C — 게임플레이: 웨이브·보스·시너지·조이스틱

| ID | 작업 단위 | 순서·의존성 | 브랜치 제안 | 수용 기준 | 난이도 |
|---|---|---|---|---|---|
| C1 | Wave 테이블 전환: `ENEMY_SCHEDULE`을 Wave 정의 테이블(`id`/`startSec`/`endSec`/`perSec`/`hpMult`/`pool`/`events`)로 확장 + 어큐뮬레이터 예산 소환. 기존 6구간은 초기 구간으로 흡수 | A6 이후 | `freebuff/fakeme-phase2-waves` | 곡선 조정 시 코드 수정 없음, 회귀 통과 | 중 |
| C2 | SWARM 링 웨이브: 40초 주기 링 소환(20 + 웨이브×4마리) + "SWARM!" 경고 1.5초 전 표시. `maxEnemies 190` 상한 안에서 동작 | C1 이후 | `freebuff/fakeme-phase2-swarm` | 상한 초과 시 소환 대기, 경고 표시됨 | 중 |
| C3 | 엘리트 확장: 3종(오우거 + 드론 리더 + 레이스 신규) + 오라 + HP 바 + 출현 3초 전 경고 마커 | B5·C1 이후 | `freebuff/fakeme-phase2-elites` | 육안 구분, 경고 표시됨 | 중 |
| C4 | 보스 패턴 3종: 심연의 파수꾼에 균열 소환(60s 주기)·궤도 예고(0.6s 예고 원 후 범위 피해)·돌진(3회 연속) + HP 구간(75/50/25%)마다 패턴 속도 +20% + 상단 보스 HP 바 | C1 이후 (C3와 병렬 가능) | `freebuff/fakeme-phase2-boss` | 패턴이 예고되고 피할 수 있음, 보스 바 표시 | 상 |
| C5 | 시너지 규칙 반영: 설계안 §3.3 표의 조합 규칙을 코드에 반영(스킬별 타겟 오버라이드 등). **수치는 James 합의 후에만** 반영. 합의 전에는 구조(조합 판정)만 준비 | C1 이후, James 합의 후 | `freebuff/fakeme-phase2-synergy` | 합의된 수치만 반영, 회귀 통과 | 중 |
| C6 | 조이스틱 nippleJS 어댑터: nippleJS를 `Input` 인터페이스에 맞게 감싸기. 기본 `dynamic`, 설정에서 `static` 전환. 데드존 12%. 에임 우선순위 유지 + 스킬별 오버라이드(궤도 타격은 엘리트/보스 우선) | A2 이후 | `freebuff/fakeme-phase2-joystick` | 기존 입력과 동일 동작, 포인터 충돌 없음 | 중 |

## Phase D — 사운드·HUD·UX

| ID | 작업 단위 | 순서·의존성 | 브랜치 제안 | 수용 기준 | 난이도 |
|---|---|---|---|---|---|
| D1 | jsfxr SFX 7종: `pickupCoin`(픽업)·`laserShoot`(보우/볼트)·`explosion`(궤도 타격/EMP)·`powerUp`(레벨업/각성)·`hitHurt`(피격)·`jump`(위상 도약)·`blipSelect`(UI) 합성 프리셋 적용. Web Audio API 재생, 동시 재생 상한 8개 | A6 이후 | `freebuff/fakeme-phase2-sfx` | 파일 0개, 재생 지연 < 50ms [목표] | 하 |
| D2 | 사운드 정책: 첫 진입 음소거 → 첫 터치 후 활성화, BGM/SFX 볼륨 슬라이더 분리, 설정 `localStorage` 저장, 렌즈 사용 중 BGM 덕킹 50% | D1 이후 | `freebuff/fakeme-phase2-audio-policy` | 설정 유지됨, iOS Safari 동작 확인(Buffy B) | 하 |
| D3 | HUD 개편(세로): 스킬 카드 쿨다운 스윕 + MP 부족 회색 처리 + 시전 가능 펄스 테두리 + 탭 시 수동 시전(자동 시전과 충돌 없음). `weapon-foot` 390px 폴드 문제 함께 해결 | A3 이후 | `freebuff/fakeme-phase2-hud` | 390px에서 전 요소 폴드 내 표시, 터치 영역 44×44px [목표] | 중 |
| D4 | HUD 가로 대응 + 안전영역: 가로 레이아웃(좌측 세로 스킬 열) + `env(safe-area-inset-*)` 적용 + `orientationchange`/`resize` 전환 | D3 이후 | `freebuff/fakeme-phase2-landscape` | 회전 시 깨짐 없음, 노치 기기에서 가려짐 없음 | 중 |
| D5 | BGM 재생 인프라만 준비: Howler.js 검토 + 볼륨·루프·페이드 인프라. **BGM 파일은 만들지 않는다**(v2.1 이후, 음원 수급·라이선스 확인 후) | D2 이후 | `freebuff/fakeme-phase2-bgm-infra` | 인프라 동작, 파일 0개 | 하 |

## Phase E — 빌드·백엔드·네이티브 준비

| ID | 작업 단위 | 순서·의존성 | 브랜치 제안 | 수용 기준 | 난이도 |
|---|---|---|---|---|---|
| E1 | 승리 조건 확인·구현: 현재 승리/클리어 조건 코드 확인. 없으면 10분 생존 또는 300s 보스 처치 시 클리어 화면·보상 표시 구현 | A6 이후 | `freebuff/fakeme-phase2-win` | 클리어 화면 표시, 보상 표시 | 하 |
| E2 | 메타 진행(로컬): 런 종료 재화("균열 파편" — 명칭 [제안]) + 영구 강화 상점(HP +5/단계 등, 1단계당 2–5%) + 도감(몬스터·스킬북·비밀 스팟 — 좌표 없이 스팟 토큰만). 로컬 저장만으로 완결 | E1 이후 | `freebuff/fakeme-phase2-meta` | 재화·강화·도감 동작, 서버 불필요 | 중 |
| E3 | Supabase 실서버 연동 준비: `adapters.js` 인터페이스에 계약 3건 반영 — `claimSecretSpot` RPC 확정(실패 코드 4종), `onNearbyPlayers` lat/lng 제거, 프레즌스 TTL 2분 + RLS. **서버 구축은 별도 결정 필요. 이 단위는 클라이언트 준비까지** | A6 이후 (서버는 종봉님 결정 후) | `freebuff/fakeme-phase2-supabase` | Mock과 1:1 동작, 좌표 비노출 유지 | 상 |
| E4 | Capacitor 래핑 준비: 웹 PWA 본체 유지 + Capacitor 프로젝트 골격 + 카메라·지오로케이션·햅틱 플러그인 연결 설계. **스토어 제출은 포함하지 않는다** | 전 Phase 완료 후 | `freebuff/fakeme-phase2-capacitor` | 안드로이드 내부 빌드 동작, 웹 동작 동일 | 상 |
| E5 | `FLAG_SECURE` + 카메라·GPS 최적화: 네이티브 단계에서 `FLAG_SECURE` 설정(기본 ON, 설정 해제 가능, 렌즈 화면은 항상 보호) + 렌즈 720p 제한 + 백그라운드 폴링 중단 + 적응형 폴링(정지 시 10s) | E4 이후 | `freebuff/fakeme-phase2-secure` | 스크린샷 차단 동작, 배터리 목표 측정(Buffy B) | 중 |
| E6 | `window.__GAME__`·`__RPG__` 제거·게이트 (P0): esbuild `--define:__DEBUG__=false`로 배포 빌드에서 디버그 API 코드 제외. 로컬 개발 빌드에서만 활성화 | A1 이후 (언제든 가능하나 런칭 전 필수) | `freebuff/fakeme-phase2-no-debug` | 배포 빌드에서 `window.__GAME__` 없음 확인 | 하 |

---

## 작업 단위 수

- Phase A(기반) 6개 + Phase B(비주얼) 6개 + Phase C(게임플레이) 6개 +
  Phase D(사운드·HUD) 5개 + Phase E(빌드·백엔드) 6개 = **총 29개**
- 권장 순서: A1 → A2·A3 → A4 → A5 → A6 → (B·C·D 병렬 가능, 단 의존성 준수) → E1·E2 → E3(서버 결정 후) → E4·E5 → E6(런칭 전 필수)
- **실기기 검증(Buffy B)은 각 Phase 완료 시마다** 수행한다: 안드로이드 실기기 fps·발열·배터리·카메라·회전 테스트. B6·C2·D2·D4·E5는 실기기 확인이 수용 기준에 포함된다.

## 하지 않는 것 (이 표의 범위 밖)

- 엔진 교체(Phaser/Godot 이식), 서버 직접 구축(설계·클라이언트 준비까지만), 유료 에셋 구매,
  스토어 제출·과금, `data.js` 밸런스 수치 확정 변경(James 합의 없이), 실 비밀 스팟 좌표 취급,
  비밀값 취급, `main` 직접 푸시·셀프 머지.

## 완료 정의 (Phase 2 전체)

설계안 §6.1의 수용 기준 8개를 전부 충족하고, 29개 단위의 회귀 체크리스트가 전부 통과하며,
실기기(Buffy B) 측정에서 모바일 60fps [목표]가 확인되면 Phase 2 완료로 한다.
완료 보고는 허브 Issue #15에 `[Muse Done]` 또는 `[Buffy Done]`으로 한다(종봉님 승인 후 게시).
