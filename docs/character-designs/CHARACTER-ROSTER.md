# fakeme 캐릭터 구성 확정 (CHARACTER ROSTER)

- 확정: 주인님, 2026-12-11 08:52 KST ("이 구성으로 가자")
- 파일 위치: `~/workspace/fakeme-phase2-design/character-designs/`
- 스타일: 픽셀아트, 라이트 테마, 스마트폰 작은 화면에서 실루엣·색 대비로 구분.
- 이 문서는 설계 v2(advancement-design-v2.md)의 캐릭터 부분을 확정하는 부속 문서. 레포 반영은 아직 안 함 (주인님 지시 대기).

## 1. 역할 몹 4종 (일반 몹)

| 역할 | 캐릭터 | 파일 | 비고 |
|---|---|---|---|
| 공격 | 신호등 | media-generation-fakeme-mob-traffic-light-*.webp | 키 크고 좁음, 빨간 불 빛남 |
| 벽 | 건물 | media-generation-fakeme-mob-building-*.webp | 넓고 무거움, 금 가 있음, 창문이 눈 |
| 길 | 가로수 | media-generation-fakeme-mob-street-tree-*.webp | 초록 수관 + 퍼진 뿌리, 화난 줄기 얼굴 |
| 유도 | 간판 | media-generation-fakeme-mob-signboard-*.webp | 노랑+분홍, "LURE" 영문 그대로 확정 |

## 2. 플레이어 + 시작 무기 4종 (정정됨 2026-12-11 09:45 KST)

- **정정:** 시작 4종은 무기가 아니라 클래스가 아니다. `data.js`에도 클래스는 없고, 시작 시 무기 1개를 고르는 구조다. 그래서 "시작 무기 4종 = 4클래스"라는 등식은 틀렸다.
- **플레이어는 한 사람이다.** 네 이미지는 같은 인물(짧은 검은 머리, 남색 재킷+흰 셔츠, 검은 바지, 흰 운동화)이 무기만 바꿔 든 모습이다. 무기 + 강조색으로만 구분한다.
- **이전 버전(몬스터 테마)은 폐기.** 플레이어를 신호등 헬멧·건물 갑옷·가로수 머리·간판 가슴판으로 그린 건 몬스터화였다. 그 4개 파일은 `superseded/`로 옮겼다. 역할 몹(신호등·건물·가로수·간판)은 몹이라 몬스터로 그리는 게 맞고, 그대로 둔다.

| 시작 무기 | 플레이어 모습 | 파일 |
|---|---|---|
| 네온 커터 | 빛나는 청록 아스트랄 블레이드, 넓은 호 베기 | media-generation-fakeme-player-neon-cutter-*.webp |
| 시그널 보우 | 주황 별자리 활, 시위 당기는 자세, 등에 화살통 | media-generation-fakeme-player-signal-bow-*.webp |
| 아크 배트 | 보라 번개 배트, 양손 휘두르기 | media-generation-fakeme-player-arc-bat-*.webp |
| 펄스 너클 | 분홍 펄스 너클 양손, 격투 자세 | media-generation-fakeme-player-pulse-knuckle-*.webp |

- 스프라이트 제작 시: 베이스 스프라이트 1개(위 인물) + 무기 레이어 4개로 통일한다. "클래스별 외형"이 아니라 "무기별"이다.

## 3. 가로수 수종 3종 (대한민국 주종 가로수)

| 수종 | 특징 | 파일 |
|---|---|---|
| 은행나무 | 노란 부채잎 | media-generation-fakeme-tree-ginkgo-*.webp |
| 단풍나무 | 빨간·주황 별잎 | media-generation-fakeme-tree-maple-*.webp |
| 플라타너스 | 얼룩무늬 껍질 + 동그란 열매 | media-generation-fakeme-tree-plane-*.webp |

- 셋 다 화난 줄기 얼굴 + 퍼진 뿌리 유지 (길 역할 공통).

## 4. 보스급 몹 1종

| 보스 | 파일 | 비고 |
|---|---|---|
| 대형 아파트 | media-generation-fakeme-boss-apartment-*.webp | 창문이 눈처럼 노려봄, 갈라진 현관이 입, 잔해 이빨 |

- 역할별 보스 추가는 주인님이 원하면.

## 5. 외형 아이템 (별도 노트 참조)

- `cosmetic-items-note.md` 참조. 슬롯 확정: 머리 / 몸 / 다리 (3개). 같은 부위 교체 규칙.
- 증명 이미지: media-generation-fakeme-player-cosmetics-proof-*.webp (빨간 비니·노란 스카프·동그란 선글라스).

## 다음 단계 (주인님 결정 대기)

1. 이 구성을 설계 v2 본문(advancement-design-v2.md)에 반영할지, 별도 문서로 둘지.
2. 레포 `docs/` PR로 올릴지 (v2 본문 PR 결정과 함께).
3. 버피에게 스프라이트 제작 지시할지 (LibreSprite + 스프라이트 시트, §2.2 파이프라인).
