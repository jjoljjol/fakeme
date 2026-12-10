# 통합 브랜치 병합 기록 — `freebuff/fakeme-phase2-integration`

A1(`b934690`)에서 시작해 아래 순서로 병합했다. 어느 쪽 기능도 버리지 않았다.

| 순서 | 브랜치 | 커밋 | 결과 |
|---|---|---|---|
| 1 | A2 입력 | `bfdc3c7` | 충돌 없음 |
| 2 | A3 렌더 | `969e618` | `game.js` import 충돌 |
| 3 | A4 스포너 | `762118f` | `game.js` import·`Object.assign` 충돌 |
| 4 | A4 전투 | `04711a0` | 같음 |
| 5 | A4 스킬 | `309a081` | 같음 |
| 6 | A4 적 | `0eab501` | 같음 |
| 7 | A4 픽업 | `c3dcf90` | 같음 |
| 8 | A5 데이터 | `b6cdda7` | 빌드 실패 → import 수정 (아래) |
| 9 | P3 가짜 3D | `90786ef` | `game.js` import·메서드 충돌 |

## 결정한 것

1. **`game.js` import 블록 충돌** — 한쪽을 고르지 않고 양쪽 import를 모두 남겼다.
   (A2 `Input`, A3 `fxMethods`·`hudMethods`, A4 모듈들, P3 `camera.js`)
2. **`Object.assign(Game.prototype, ...)` 충돌** — 메서드 목록을 합쳐 한 줄로 만들었다.
   결과: `fxMethods, hudMethods, spawnMethods, combatMethods, skillMethods, enemyMethods, pickupMethods`
3. **A5가 `data.js`를 지운 뒤 A4 모듈이 깨짐** — A4 모듈(`src/sim/*.js`,
   `src/render/hud.js`)이 아직 `'../../data.js'`를 import하고 있어 빌드가 6건 실패했다.
   각 import를 `src/data/config.js`·`weapons.js`·`skills.js`·`enemies.js`로 나눠 바꿨다.
   **값은 하나도 바꾸지 않았다** (파일 이동만).
4. **P3가 고친 메서드가 A4에서 이미 옮겨진 경우** — `game.js` 쪽(삭제)을 따르고,
   P3의 변경은 옮겨진 모듈에 다시 얹었다.
   - `_spawnEnemy` → `src/sim/spawn.js` (벽 밖 스폰 y축 반사)
   - `_updateEnemies` → `src/sim/enemies.js` (wallCd·벽 튕김·겹침 풀기·마지막 벽 정리)
   - `_hurtPlayer(amount, fromX, fromY)` → `src/sim/combat.js` (넉백 훅, 좌표 인자)
5. **`dist/bundle.js` 충돌** — 병합 때마다 `--ours`로 두고 그 자리에서 `npm run build`로
   다시 만들었다. 마지막 커밋의 번들이 최신이다.
6. **A3 병합 때 생긴 주석 한 줄 중복** (`/* ====` 두 번) — 한 줄 지웠다.

## 건드리지 않은 것

- `styles.css`: A1과 바이트 단위로 같다 (`git diff b934690 -- styles.css` 비어 있음).
- `src/data/*`: A5 커밋과 같다 (`git diff b6cdda7 -- src/data/` 비어 있음).
