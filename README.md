# fakeme — Parallel City : 차원 렌즈

> 편의점 봉투를 든 평범한 쭈구리가, 차원 렌즈를 켜자 도시를 가르는 성광의 차원검이 되었다.

현실 도시 위에 겹친 **평행세계**를 스마트폰 카메라 **차원 렌즈(DIMENSION LENS)** 로 읽어내는 현실 연동 RPG.
정적 웹게임 (HTML / CSS / ES Modules + esbuild 번들) · v0.1.1

**라이브:** https://jjoljjol.github.io/fakeme/

## 실행

정적 서버에서만 동작합니다(`file://` 불가 · 카메라 권한은 HTTPS 또는 localhost 필요).

```bash
npm install          # esbuild (devDependency)
npm run build        # src/main.js → dist/bundle.js (minify + sourcemap)
python3 -m http.server 8000
# http://localhost:8000/
```

`dist/bundle.js`는 커밋 대상입니다 — GitHub Pages(`main` / root, legacy)가 그대로 서빙합니다.
번들을 고칠 때는 소스(`src/` · 루트 `*.js`)를 고치고 `npm run build`로 다시 만듭니다.
로컬 디버깅용 비압축 빌드는 `npm run build:dev`.

## 구성

| 파일 | 역할 |
|---|---|
| `src/main.js` | 번들 진입점 (esbuild) |
| `dist/bundle.js` | 빌드 산출물 — `index.html`이 로드하는 실제 스크립트 |
| `index.html` | 부트(카메라 게이트) · 무기 선택 · 전투 HUD · 차원 렌즈 · 모달 |
| `styles.css` | 도트 UI (픽셀 프레임, 세그먼트 바, 스캔라인) |
| `src/data/` | 밸런스 · 무기 · 스킬 · 몬스터 · 아이템 · 코드 픽셀 스프라이트 (`config`·`weapons`·`skills`·`enemies`·`sprites`) |
| `adapters.js` | MockAdapter · SecretSpotAdapter · RealtimeScouterAdapter |
| `game.js` | 전투 루프(고정 스텝 1/60) · 렌더러 · HUD · 입력 · 상태 머신 |
| `scouter.js` | 센서 추상화(카메라/시뮬/안경) · 차원 렌즈 HUD · AR 오버레이 |
| `SPEC.md` | 코어 프레임 설계서 & 백엔드 연동 계약 |

## 백엔드 연결

`index.html`의 설정만 채우면 어댑터가 Supabase를 바라봅니다. 비어 있으면 MockAdapter가 같은 스키마로 응답합니다.

```js
window.RPG_CONFIG = {
  apiBase: 'https://<project>.supabase.co',
  apiKey: '<supabase anon key>'
};
```

API 계약(`checkSecretSpots` · `claimSecretSpot` · `syncMyPresence` · `nearby_players`)과 Supabase 스키마 제안은 [SPEC.md](SPEC.md) 8장 참고.

## 프라이버시 원칙

- 프레즌스 공유는 **기본 OFF(스텔스)**, 유저가 켤 때만 전송
- 실명·실사 사진·정확한 좌표를 화면에 표시하지 않음 (`ANON-XXXX` + 거리/방위만)
- 비밀 스팟 좌표는 서버에만 존재, 클라이언트는 토큰·거리·방위만 수신
- 카메라 영상은 기기 안에서만 처리 — 녹화·캡처·저장·전송 없음

## 크레딧

- 코어 RPG 프레임 · 프로토타입: James 님
- OpenDesign Map · 축제레이더 좌표, Supabase 거리 판정·프레즌스 백엔드, GitHub Pages 배포: 박종봉
