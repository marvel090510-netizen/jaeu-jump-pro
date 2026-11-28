# 🌟 재우의 게임랜드 (Jaeu GameLand) v1.6

네온 아케이드 미니게임 포털. `https://marvel090510-netizen.github.io/jaeu-jump-pro/gameland/`

- 루트 `/`(성공하고싶은 재우 본편), `/study/`(재우의 스터디 뱅크)와 완전히 분리된 독립 웹앱입니다. 이 폴더 안만 수정하세요.
- 외부 라이브러리·CDN 없음. 오프라인/저사양에서도 바로 뜨도록 순수 HTML/CSS/JS로만 동작합니다.

## 구조

```
gameland/
  index.html        포털 셸 (헤더·히어로·필터·그리드·게임 무대·모달)
  style.css         네온 다크 테마 + 공용 게임 UI 키트(.gm-*)
  app.js            포털 엔진 (저장·사운드·파티클·라우팅·GameLand.register)
  games/defense.js  🏰 네온 미니 디펜스 (7×11 그리드 타워 디펜스 · 3종 타워 · 10웨이브)
  games/rhythm.js   🎵 네온 비트 러시 (4레인 리듬·롱노트·신스 3곡)
  games/orbit.js    🪐 네온 오비트 (궤도 액션)
  games/fishing.js  🎣 도트 낚시 (탭 조준·입질 탭·60초 점수 · 원작: 말동무의 친구)
  games/dodge.js    ⚡ 네온 탄막 닷지: 서바이벌 (슈팅·회피)
  games/omok.js     ⚫ 스피드 오목 Pro
  games/breaker.js  🧱 네온 브레이커
  games/merge.js    🔮 네온 머지
  games/snake.js    🐍 네온 스네이크 (스와이프·패드·키보드 · 콤보 배수 · 황금 사과 · 장애물 · 원작: 아리)
  games/comet-courier.js ☄️ 혜성 택배단 (우주 배송·회피 · 콤보/피버 · 4종 파워업 · 태겸 님 직접 제작 모듈)
  games/air-hockey.js    🏒 네온 에어하키 (AI 3골 승부 · 5스테이지 · 3종 아이템)
  games/mines.js         💣 별빛 지뢰찾기 (8×8 · 깃발 · 5스테이지 · 3종 아이템)
  games/drift.js         🏎️ 터보 드리프트 대시 (3차선 회피 주행 · 5스테이지 · 3종 아이템)
  games/pipe.js          🧩 네온 파이프 네트워크 (6×6 파이프 연결 퍼즐 · 3종 아이템)
  games/memory.js        🃏 코스믹 메모리 매치 (4×4 카드 8쌍 · 5스테이지 · 3종 아이템)
```

> v1.6 에서 게임 9종 → **15종**. 뒤의 6종은 태겸 님이 가져온 외부 제작 모듈(GPT-6.1 Terra 5종 + 혜성 택배단)을
> 포털 규격으로 검수·보정해 붙인 것입니다.

## 새 게임 추가하기

`games/` 에 파일을 만들고 `index.html` 의 `<script>` 목록에 추가한 뒤, 아래 형태로 등록하면
포털 카드·필터·즐겨찾기·최고 기록·코인 저장이 자동으로 붙습니다.

```js
GameLand.register({
  id: 'mygame',                 // 고유 id (해시 라우팅 #/mygame)
  title: '내 게임',              // 카드 제목
  icon: '🎯',
  genre: 'action',              // board | action | puzzle | speed | etc
  accent: '#3ee7ff',            // 카드 강조색
  desc: '한 줄 설명',
  keywords: '검색어 태그',
  best: function (v) { return v + '점'; },      // 최고 기록 표시 형식
  preview: function (ctx, w, h, t) {},          // 카드 프리뷰 (requestAnimationFrame)
  create: function (root, api) {                // 게임 무대 진입
    // api: sfx, fx(Particles/Shaker), U(유틸), toast, addCoins, addPlay,
    //      getBest, setBest, bestLabel, back
    return {
      destroy: function () {},   // rAF·리스너 정리 필수
      pause: function () {},
      resize: function () {}
    };
  }
});
```

### 규칙

- 게임은 `create()` 에서 받은 `root` 안에만 DOM을 만든다. `destroy()` 에서 `requestAnimationFrame`·이벤트 리스너를 반드시 해제한다.
- 캔버스는 `dpr = min(2, devicePixelRatio)` 로 백킹 스토어를 잡고 CSS 픽셀 좌표로 그린다.
- 조작은 터치·마우스·키보드를 모두 지원하고, 입력창(`input`)에 포커스가 있을 때 키를 가로채지 않는다.
- 코인은 `api.addCoins(n, '설명')`, 플레이는 `api.addPlay()`, 기록은 `api.setBest(score)`.
- 사운드는 `api.sfx` 의 합성음을 쓴다(오디오 파일 없음). 사용자가 사운드를 끄면 자동으로 무음.

### `rhythm` 참고

- 가상 좌표 `480×854` 고정. 4레인 `D/F/J/K`(또는 방향키) · 캔버스 하단 대형 패드를 직접 탭 · 멀티터치 동시 입력.
- 판정: `PERFECT ±55ms / GREAT ±110ms / GOOD ±160ms`, 그 뒤 `MISS`(콤보 초기화). 콤보 15/35/60에서 `FEVER ×2/×3/×4`.
- BGM은 WebAudio로 실시간 합성(오디오 파일 없음). 게임 클럭은 `performance.now` 고정이고 오디오는 `AudioContext.currentTime` 매핑으로 예약 재생 → **무음 모드에서도 판정 동일**.
- 롱노트는 머리 판정 후 꼬리까지 누르고 있어야 점수·정확도가 들어갑니다(일찍 떼면 MISS).
- 곡별 최고 기록은 `localStorage` 키 `jaeu.gameland.rhythm.v1` 에 따로 저장하고, 포털 카드 최고 기록에는 곡별 최고 점수 중 최댓값을 올립니다.
- 검증 훅: `GameLand._debug.inst().__qa` 의 `state() / chart(id) / start(id) / select() / press(lane) / release(lane) / auto(bool) / seek(t, fillPerfect) / finish()`.

## `dodge` 참고

- 가상 좌표 `480×854` 고정. 캔버스만 비율 유지로 맞추고 모든 연산·충돌·그리기를 가상 좌표로 한다(해상도가 달라도 손맛 동일).
- 검증 훅: `GameLand._debug.inst().__qa` 의 `state() / start() / spawn() / bulletAt() / grazeNow() / dash() / bossNow() / hurtBoss() / forceOver()`.
- 새 SFX(`laser`·`graze`·`dash`·`boom`·`alarm`)는 `app.js` 의 SFX에 v1.1에서 추가된 것이다.

## `fishing` 참고

- 원작: 공용 채팅방에 말동무의 친구가 올린 「도트 낚시」(`dot-fishing-index.html`)를 검수·보완해 옮긴 것. 도트 감성·던지기·입질 탭·4종 어종·60초 점수는 그대로.
- 가상 좌표 `480×854` 고정, 캔버스만 비율 유지로 맞춤. 수면 `y=430`, 낚싯바늘 수심 `468~792`.
- 조작: **물속을 탭한 지점으로 던진다**(찌는 수면, 바늘은 그 깊이까지 내려감) → 가장 가까운 물고기가 미끼로 헤엄쳐 오고, `!` 가 뜨면 다시 탭. 미끼 근처에 물고기가 없으면 대기가 길어지므로 조준이 곧 속도.
- 입질 반응 시간은 어종별 0.62~0.46초(시간이 갈수록 짧아짐). 시작 0.17초 안에 잡으면 PERFECT +50%. 콤보 2마리마다 배수 +0.5, 최대 ×3.0. 대기 중 미리 탭하면 도망(콤보 초기화).
- 어종: 정어리 10 · 복어 30 · 문어 60 · 황금물고기 150(희귀). 점수 → 코인 `coinReward()`, 최고 기록은 `api.setBest`.
- 검증 훅: `GameLand._debug.inst().__qa` 의 `state() / start() / castAt(x,y) / tap() / biteNow() / forceOver() / setTime(t) / addFish(sp,x,y)`.

## `defense` 참고

- 가상 좌표 `480×854`. 전장은 `7×11` 그리드(셀 64px, 원점 `16,72`), 그 위를 구불구불한 네온 경로 31칸이 지나 시작 게이트 → 코어 기지로 이어집니다.
- 조작: **빈 타일 탭 = 건설 메뉴**, **설치된 타워 탭 = 업그레이드(Lv.1~3)·판매(70% 환급)**, 경로 위 탭은 거부. 키보드 `1·2·3` 건설, `Space` 웨이브, `F` 배속, 방향키로 타일 커서, `Esc` 시트 닫기.
- 타워 3종: ⚡펄스 터렛(단일 연사) · ❄️프로스트 타워(사거리 내 40% 슬로우 + 냉기 파동) · 💥캐논 레일건(장거리 곡사 + 범위 스플래시·화면 흔들림).
- 웨이브 1~10. 일반 드론·고속 러너·고체력 탱크, 매 5웨이브 👑보스. 준비 시간에 웨이브 버튼을 누르면 남은 시간 ×2만큼 보너스 골드. `×1/×2` 배속 토글.
- 기지 라이프 ❤️10 — 적이 코어에 닿으면 드론·러너 1, 탱크 2, 보스 3 감소. 0이 되면 패배, 웨이브 10 클리어 시 승리. 결과창에서 최고 웨이브·점수·처치를 보여 주고 `api.setBest(score)`, 점수에 따라 코인 지급.
- 새 SFX(v1.4): `zap` · `frostPing` · `railFire` · `kill` · `waveHorn` · `build` — `app.js` SFX에 추가됨.
- 검증 훅: `GameLand._debug.inst().__qa` 의 `state() / start() / reset() / setGold(n) / build(c,r,type) / upgrade() / sell() / selectCell(c,r) / wave() / setSpeed(n) / spawn(type) / tick(sec) / killAll() / hurt(n) / forceOver(win) / cellToClient(c,r) / towersInfo()`.

## `comet-courier` · GPT-6.1 Terra 5종 참고 (v1.6)

- 원본은 태겸 님이 넘겨준 단일 파일 모듈 6개. `create(root, api)` · 가상 좌표 `480×854` · `destroy()` 정리는 원본 그대로 두고, 포털 계약에 맞게 다음을 보정했다.
- **규격 보정**: `genre` 를 포털 필터 키(`board|action|puzzle`)로 바꾸고 원래 장르명은 `badge` 로 이동, `keywords` 배열 → 공백 문자열, `best` 문자열 → `function(v)` 포맷터, `preview` 이모지 → **실시간 캔버스 프리뷰**.
- **사운드**: 원본은 `api.sfx(name)` 을 함수처럼 호출했으나 `api.sfx` 는 객체라 소리가 전혀 나지 않았다 → `start/win/gameover/combo/pop/hit` 를 실제 합성음(`power/win/lose/combo/tap/click`)에 매핑.
- **집계/보상**: `api.addPlay()` 를 판 시작 시점에 연결(원본은 일부 게임에 아예 없었음), `api.addCoins(n, '게임명 점수')` 로 코인 지급 라벨 통일.
- **배치**: `100dvh` 기반 `aspect-ratio` 박스는 무대 높이(상단 바 제외)를 넘어 하단 아이템 바가 잘렸다 → 무대에 꽉 차는 **레터박스 + 고해상도(dpr≤2) 렌더**로 바꾸고 `resize` 리스너·`resize()` 훅 연결. `ctx.roundRect` 폴리필도 추가.
- **조작**: 터치·마우스(포인터) + 키보드(방향키/WASD · Space · 1~3 아이템 · Enter 시작). 무대가 열려 있으면 키보드가 바로 먹고, 입력창 포커스에서는 가로채지 않는다.
- 검증 훅: `GameLand._debug.inst().__qa` 의 `state() / start() / addScore(n) / setCharges() / hurt(n) / next() / forceOver() / finishWin() / layout() / reset()`.

## `snake` 참고

- 원작: 공용 채팅방에 **아리**가 `GameLand.register` 모듈로 올린 「네온 스네이크」(`snake.js`)를 검수·보완해 합류(v1.5, 총 9종). API 규격·destroy 정리·프리뷰는 원본 그대로.
- 가상 좌표 `480×854` 고정. 게임판은 `16×22` 격자(셀 30px, 원점 `0,64`), 그 아래 `PAD_Y=736` 부터 방향 패드.
- 조작: 캔버스 **스와이프**(16px 임계) · 하단 **방향 패드**(중심 기준 사분면 히트) · **방향키/WASD** · `Space` 일시정지(입력창 포커스 시 무시).
- 규칙: 사과 10점 × 콤보 배수(콤보 1 = ×1.0, 콤보 9+ = ×3.0, 콤보 유지 2.6초) · 사과 5개마다 ⭐황금 사과(7초, 5배) · 사과 4개마다 🧱장애물(최대 8) · 이동 간격 `0.15s → 0.068s`.
- 검수에서 고친 것: 첫 사과가 ×1.25로 13점이 되던 배수 off-by-one, 모바일에서 일시정지 수단 없음(⏸ 버튼 추가), 시작과 동시에 뱀이 튀어나감(3·2·1 카운트다운), 결과창 '최대 콤보' 표기, 클리어 사유 문구, 패드 버튼 크기, 사과 섭취 화면 흔들림.
- 검증 훅: `GameLand._debug.inst().__qa` 의 `state() / start() / step() / turn(dir) / setFood(c,r) / setGold(c,r) / skipGrace() / combo(n) / head() / forceOver()`.

## 로컬 확인

```bash
cd jaeu-jump-pro-site && python3 -m http.server 8000
# http://127.0.0.1:8000/gameland/
```

`GameLand._debug` 에 `openGame(id)`, `currentId()`, `inst()` 가 있어 자동 검증에 쓸 수 있습니다.
