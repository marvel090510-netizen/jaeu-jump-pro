# 🎱 재우의 게임랜드 (Jaeu GameLand) v3.3

네온 아케이드 미니게임 포털. `https://marvel090510-netizen.github.io/jaeu-jump-pro/gameland/`

- 루트 `/`(성공하고싶은 재우 본편), `/study/`(재우의 스터디 뱅크)와 완전히 분리된 독립 웹앱입니다. 이 폴더 안만 수정하세요.
- 외부 라이브러리·CDN 없음. 오프라인/저사양에서도 바로 뜨도록 순수 HTML/CSS/JS로만 동작합니다.

## 구조

```
gameland/
  index.html        포털 셸 (헤더·히어로·필터·그리드·게임 무대·모달)
  style.css         네온 다크 테마 + 테마 변수(--bg/--cyan/--card) + 공용 게임 UI 키트(.gm-*)
                    + v1.9 메타 UI(업적·미션·상점 패널)
  app.js            포털 엔진 (저장·사운드·파티클·라우팅·GameLand.register)
                    + v1.9 메타 시스템(THEMES 5종 · ACHS 12종 · 일일 미션 · 진행 훅)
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
  games/neon-blade.js    ⚔ 네온 블레이드 (스와이프 슬래시 · 콤보/FEVER · 3웨이브 보스 · 4종 아이템)
  games/neon-stacker.js  ▤ 네온 스태커 (타이밍 쌓기 · 퍼펙트 · 3스테이지 골드 보너스)
  games/grapple-run.js   ↗ 그래플 런 (와이어 진자 스윙 러너 · 드론/레이저 · 보스 박치기)
  games/flappy.js        🐦 네온 플래피 (탭 날갯짓 · PERFECT 콤보 · 별 조각 · 원작: 아리)
  games/blackjack.js     🃏 네온 블랙잭: 하이롤러 21 (1,000칩 · 10라운드 · HIT/STAND/DOUBLE/SPLIT · 콤보 ×2.5 · 5장 찰리)
  games/vampire.js       🗡️ 네온 뱀서라이크: 웨이브 서바이벌 (조이스틱 · 자동 공격 무기 4종 · 패시브 2종 · 레벨업 카드 · 30초 보스 웨이브)
  games/othello.js       ♟️ 네온 오델로 Pro: AI 전략 보드 (8×8 · 3D 스케일X 플립 · AI 3단계 알파-베타 · 2인 로컬 · 무르기/힌트)
  games/dice-poker.js    🎲 네온 다이스 포커: 야추 콤보 (5다이스 · 리롤 3회 · 12족보 · VS 네온 딜러 6라운드 · 솔로 12라운드)
  games/reaction.js      ⚡ 네온 리액션 아레나: 반사신경 배틀 (5라운드 반응속도 · 시안 플래시/GO 트랩/타겟 러시/링 퍼펙트/하이퍼 연타 · VS AI 라이벌)
  games/orbital-shooter.js 🚀 네온 궤도 슈터: 360° 코어 디펜스 (궤도 회전 슈팅 · 오브→레벨업 3선 택 · 3웨이브 궤도 보스)
  games/boxing.js        🥊 네온 카운터 복싱: 펀치 & 위빙 (1인칭 링 아레나 · 공격 4종 텔레그래프 회피/가드 · JUST → 카운터 2.5배 · STUN → RUSH · 3라운드 챔피언)
  games/chef.js          🍔 네온 야식 셰프: 스피드 오더 (푸드트럭 3손님 주문 · 재료 6종 스택 · 패티 골든 굽기 · 5연속 퍼펙트 → NEON FEAST ×2.5 · 3웨이브마다 VIP 3단 풀코스)
  games/chess.js         ♟️ 네온 스피드 체스: 블리츠 AI (8×8 풀 룰 체스 · 캐슬링/앙파상/프로모션 · AI 3단계 알파-베타 · 2인 로컬 · 블리츠 3분+2초/래피드 5분/무제한 · 힌트/무르기/기보)
  games/archery.js       🏹 네온 양궁 마스터: 윈드 스나이프 (원근 네온 사격장 · 실시간 바람 벡터+풍속계 · 드래그 조준/파워 · FOCUS 2초 · 이동/회전방패/보너스/보스 코어 · 15→70m)
  games/relay.js         👑 네온 릴레이 챌린지: 마스터 투어 (6종 네온 아레나 · 데일리/프리 3스테이지 메들리 · 콤보 배수 ×3.0 · +3초 배턴 · GRAND CHAMPION)
  games/golf.js          ⛳ 네온 미니 골프: 9홀 네온 투어 (수제 9홀 PAR 27 · 슬링샷 드래그 · 반사 1회 궤적 예측 · 범퍼/벙커/부스트/포탈/레이저/S미로 · 자석 캡처·립아웃 · 9홀 스코어카드)
  games/badminton.js     🏸 네온 스매시 배드민턴: 셔틀콕 랠리 (사이드뷰 60fps · VS AI 3단계/2인 로컬 · 11점 3판 2선승·7점 단판 · 셔틀콕 공기저항 물리 · 하이클리어/드라이브/점프 스매시 · SMASH 게이지 네온 라이트닝 · 네트 걸림·IN/OUT 판정)
  games/bowling.js       🎳 네온 스트라이크 볼링: 커브 스핀 (10프레임 정식 룰 · 스트라이크/스페어 보너스 · 드래그 파워·커브 · 10핀 연쇄 물리 · 원작: 마누스)
  games/pinball.js       🎱 네온 핀볼 (좌우 플리퍼 · 네온 범퍼 3개 · 슬링샷 · 롤오버 3개 → 멀티볼 · 볼 3개 · 콤보 ×3.0 · 원작: 뮤즈)
  games/chosung-quiz.js  🔤 네온 초성 퀴즈 (초성 단어 맞히기 · 10문제 · 12초 제한 · +100 + 시간 보너스 · 콤보 ×3.0 · 힌트 3개 · 원작: 뮤즈)
  games/tower-climb.js   🏔️ 네온 타워 클라임 (자동 점프 무한 오르기 · PERFECT 콤보 · 무너지는/움직이는 발판 · 스프링 · 드론 밟기 · 원작: 말동무의 친구)
```

> v1.6 에서 9종 → **15종**, v1.7 에서 **19종**, v1.8 에서 **20종**, v2.0 에서 **21종**, v2.1 에서 **22종**, v2.2 에서 **23종**, v2.3 에서 **24종**, v2.4 에서 **25종**, v2.5 에서 **26종**, v2.6 에서 **27종**, v2.7 에서 **28종**, v2.8 에서 **29종**, v3.0 에서 **30종**, v3.1 에서 **31종**, v3.2 에서 **32종**, v3.3 에서 **36종**. v1.6·v1.7 의 10종은 외부 제작 모듈을
> 포털 규격으로 검수·보정해 붙인 것이고(v1.7 4종은 공용 채팅방의 **뮤즈** 오퍼스 3종 + **아리**의 플래피),
> v1.8 의 **네온 블랙잭** · v2.0 의 **네온 뱀서라이크** · v2.1 의 **네온 오델로 Pro** · v2.2 의 **네온 다이스 포커** · v2.3 의 **네온 리액션 아레나** · v2.4 의 **네온 궤도 슈터** · v2.5 의 **네온 카운터 복싱** · v2.6 의 **네온 야식 셰프** · v2.7 의 **네온 스피드 체스** · v2.8 의 **네온 양궁 마스터** · v3.0 의 **네온 릴레이 챌린지** · v3.1 의 **네온 미니 골프** · v3.2 의 **네온 스매시 배드민턴** 는 직접 제작한 신작이고, v3.3 의 4종은 공용 채팅방에서 검수·보정해 붙인 외부 제작 모듈입니다(**마누스**의 네온 스트라이크 볼링 · **뮤즈**의 네온 핀볼·네온 초성 퀴즈 · **말동무의 친구**의 네온 타워 클라임).

### 🏸 네온 스매시 배드민턴 메모 (v3.2)

- **구조**: `badminton.js` 하나에 물리(투사체 시뮬 `simShot` · 조준 해법 `planShot`) + 판정 + AI + 렌더 + HUD 가 들어 있습니다. 월드 좌표는 **760×560** 고정(코트 바닥 `GY = 472`, 네트 `NETX = 380` · 상단 `NETTOP = 344`, 베이스라인 `44 / 716`)이고 `s = min((cw-2pad)/760, (ch-2pad)/560)` 로 **레터박스 스케일**한 뒤, 남는 위쪽은 관중석·조명, 아래쪽은 **아프론(앞쪽 관중석)** 으로 채워 폰 세로 화면에서도 같은 코트가 나옵니다.
- **셔틀콕 물리**: `GRAV = 1080`, 2차 항력 `DRAG = 0.0028`(종단속도 ≈ 621), 고정 스텝 `1/120`. 빠른 초속으로 나가도 `dv/dt = -k|v|v` 때문에 급격히 감속해 포물선으로 떨어집니다 — 하이클리어(비행 1.5초·최고 130~160)와 스매시(0.4~0.6초)가 완전히 다른 궤적을 그립니다.
- **조준 해법**: 버튼 하나에 결과가 흔들리지 않도록, 타격 순간의 **실제 접촉 좌표에서 목표 지점으로 떨어지는 발사 벡터를 역산**합니다. `solveSpeed()` 가 한 각도에서 목표 x에 떨어지는 속도를 15회 이분 탐색하고, `planShot()` 이 각도 후보(스매시 -24°부터, 드라이브 26°, 클리어 63°)를 바꿔 가며 **네트 상단 통과·천장·상대 코트 착지**를 확인해 첫 성공을 씁니다. 낮은 타점의 스매시는 내려꽂기가 불가능하므로 자동으로 드라이브로 대체됩니다.
- **타격 3종**: 하이클리어(목표 = 상대 하프 90%, 각 63°) · 드라이브(58%, 26°) · 스매시(54%, -24°) · 서브(64%, 40°). 목표 x에는 ±13 월드 단위의 자연스러운 흔들림이 있습니다.
- **SMASH 게이지**: 성공 타격 +7(스매시 +12), 랠리 중 초당 +1.6. 100이 되면 `READY` — 그때 **공중(점프)에서** 스매시를 맞히면 `네온 라이트닝`이 터집니다(속도 ×1.18, 라인 보정, 슬로모 0.42초·셰이크·플래시·번개 잔상, 상대 리치 0.5로 0.55초 무력화).
- **판정**: 착지 x가 베이스라인 밖 → 아웃(타자 실점), 네트에 걸리면 `netHit` 로 타자 실점, 자기 코트에 떨어져도 실점, 상대 코트 안이면 득점. 바닥에 IN/OUT 마크가 1.6초 남습니다. 득점 시 서브권이 승자에게 넘어갑니다.
- **경기**: `11점 3판 2선승`(target 11, sets 3) / `7점 단판`(target 7, sets 1). 세트가 끝나면 점수만 0:0으로 리셋하고 세트 수는 누적, `Math.ceil(sets/2)` 세트를 먼저 따면 매치 종료. 서브는 1.55초 자동(스윙 버튼으로 즉시 서브 가능).
- **AI**: `LV = {rookie, pro, master}` — 이동 속도 0.70/0.90/1.08배, 판단 주기 0.34/0.17/0.07초, 타격 성공률 0.80/0.92/0.98, 스매시 확률 0.20/0.46/0.70, 조준 오차 ±118/60/24, 리치 0.88/0.95/1.00. 매 판단마다 `simShot()` 으로 **착지 지점을 예측**해 그 자리로 이동하고, 리치에 들어오면 샷을 고릅니다(높은 공 → 스매시, 네트 근처 → 드라이브/클리어). 조준은 상대 위치의 반대편(상대가 앞이면 뒤로, 뒤면 앞으로)을 노립니다.
- **조작**: 폰 = 하단 패드(◀ ▶ ⤒ + 하이클리어/드라이브/스매시, 좁은 화면은 2단) + 코트 드래그 이동. PC = `A/D`(또는 1P에서 `←/→`) 이동 · `W/↑` 점프 · `J/Space` 기본(드라이브) · `K` 하이클리어 · `L/Shift` 스매시 · `P/Esc` 일시정지, 2P는 `←→↑` + `1/2/3`(또는 `N/M/,`). 입력창(`input/textarea/contenteditable`) 포커스 시 키를 가로채지 않습니다.
- **점수/보상**: 매치 점수 = `총 포인트×100 + 최장 랠리×20 + 스매시×25 + 라이트닝×120 + 승리 600`. `api.setBest(점수)` · `api.addCoins(clamp(round(점수/85)+(승리?10:2), 1, 40), '네온 스매시 배드민턴 점수')`. 통산은 `localStorage` 키 `jaeu.gameland.badminton.v1`(`best / wins / losses / bestRally / smashes / lights / matches`).
- **검증 훅**: `__qa.state() / view() / toScreen(x,y) / world() / setMode(mode,lv,rule) / start() / serve() / swing(pi,type) / hold(pi,key,on) / jump(pi) / setPlayer(pi,x) / setShuttle(x,y,vx,vy) / probe(type,fx,fy,dir,tx) / gauge(v) / point(pi) / setScore(a,b) / forceEnd() / skip(sec) / next() / simShot(x,y,vx,vy)`.

### 🎳 네온 스트라이크 볼링 · 🎱 네온 핀볼 · 🔤 네온 초성 퀴즈 · 🏔️ 네온 타워 클라임 메모 (v3.3)

- **합류 경위**: 4종 모두 공용 채팅방 files.json으로 받은 외부 제작 모듈을 포털 규격으로 검수·보정해 붙인 것. 볼링(마누스) 1,433줄 · 핀볼(뮤즈) 1,049줄 · 초성 퀴즈(뮤즈) 593줄 · 타워 클라임(말동무의 친구) 453줄.
- **규격 보정(공통)**: `genre`를 포털 필터 키로 통일(핀볼 `arcade`→`action`+배지 `아케이드`, 볼링 `sports`→`action`+배지 `스포츠·아케이드`), `isNew: true` 4종 전부, `keywords` 배열→공백 문자열, `best` 문자열→`function(v)` 포맷터, 코인 상한 40 통일(핀볼 45→40, 퀴즈 60→40) 및 라벨 `'게임명 점수'` 통일, `destroy()` 누수 정리(익명 리스너→이름 있는 핸들러, 타이머 보관·해제, 결과 오버레이 제거), 키보드 입력창 가드(`input/textarea/contenteditable`).
- **볼링**: 10프레임 정식 룰(스트라이크/스페어 보너스, `calculateScore()` 8케이스 단위 검증 — 퍼펙트 300/거터 0/9-0 반복 90/올스페어 150/10프레임 보너스 포함). 검수에서 고친 치명적 버그 2건: ① `resolving` 플래그가 1구 이후 영구 유지돼 2구째부터 투구 거부 → `!resolving` 가드 + `setPhase('aim')` 해제. ② 10프레임 룰 붕괴(1구째 비스트라이크 시 즉시 종료, 스트라이크 시 보너스 1구만) → `finishTenth` 전면 재작성(2구째·3구째 보너스 투구 정상 진행). 드래그로 자리·파워·커브 스핀 결정, 10핀 연쇄 물리 충돌, 60fps. 사운드는 게임 자체 합성음 + 포털 SFX 매핑(`launch→fire`·`pin→stone`·`strike/spare→win`·`miss→lose`), 포털 🔇는 `GameLand.state.sound` 검사로 양쪽 차단. 코인 `clamp(round(점수/30), 1, 40)`. 통산 `localStorage` 키 `jaeu.gameland.bowling.v1`. 검증 훅: `__qa.state() / start() / launch(power, curve) / tick(dt) / forceOver() / canvasBox()`.
- **핀볼**: 좌우 터치=플리퍼, 범퍼 3개(100점), 슬링샷 2개(50점), 롤오버 3개 전부 점등=멀티볼, 볼 3개, 콤보 최대 ×3.0. 가상 좌표 480×854, `dpr ≤ 2` 레터박스, 폰용 ⏸ 버튼. `api.sfx`는 포털 합성음 객체 프로퍼티 호출만 사용. 코인 구간별 지급(400점→4 · 1200→8 · 3000→14 · 6000→22 · 12000→32 · 20000→40). 검증 훅: `__qa` 제공.
- **초성 퀴즈**: 초성 보고 단어 맞히기, 10문제/문제당 12초, 정답 +100 + 시간 보너스 최대 +50, 연속 정답 콤보 최대 ×3.0, 힌트 3개. 단어장 54개, 초성은 한글 자소 분해로 직접 계산. DOM 기반 게임(캔버스 없음, `.cq-frame` 최대 460px). 프리뷰는 초성 자모를 그리는 실시간 캔버스. 코인 `min(40, 정답수×5 + floor(최대콤보/5)×5)`. 검증 훅: `__qa` 제공.
- **타워 클라임**: 자동 점프로 끝없이 오르기, 손가락 좌우 이동, 발판 가운데 착지 시 PERFECT 콤보 보너스, 무너지는 주황 발판·움직이는 분홍 발판·노란 스프링, 별 +10, 분홍 드론은 위에서 밟으면 +25·옆에 닿으면 게임오버, 높이가 오를수록 발판 간격 확대. 가상 좌표 480×854, `dpr ≤ 2` 레터박스, 폰용 ⏸ 버튼. 코인 `clamp(round(점수/60), 1, 40)`. 통산 `localStorage` 키 `jaeu.gameland.towerclimb.v1`. 검증 훅: `__qa.state() / start() / tick(dt) / forceOver()`.

### ⛳ 네온 미니 골프 메모 (v3.1)

- **구조**: `golf.js` 하나에 `COURSES`(9홀 데이터) + 물리(`resolveWall` OBB · `resolveBumper` 원 · `bodyStep`) + 렌더 + HUD 가 들어 있습니다. 월드 좌표는 **620×900** 고정이고, 레이아웃이 캔버스에 맞춰 `s = min((W-2pad)/620, (H-2pad)/900)` 로 **레터박스 스케일**합니다. 그래서 폰·태블릿·데스크톱이 모두 같은 코스를 똑같이 좀니다.
- **코스 (PAR 27)**: 1 직선 워밍업 2 · 2 90° 뱅크 샷 3 · 3 움직이는 범퍼 3 · 4 감속 네온 늪 3 · 5 부스트 가속 패드 2 · 6 듀얼 워프 포탈 3 · 7 개폐 레이저 게이트 4 · 8 S자 미로 핀볼 반사 3 · 9 챔피언십 복합 4. 벽은 `{x,y,w,h,a}` OBB, 범퍼는 `{x,y,r,ax,ay,sp,ph}`(중심을 sin 으로 흔듬), 벙커는 AABB 감속지대(`BUNK_K = 4.4`), 부스트는 방향·가속 AABB, 포탈은 `{x,y,r,to}` 쌍, 레이저는 `{x,y,w,h,period,phase,duty}`(duty 구간이 꺼짐).
- **물리**: `R = 9`, `MAXV = 1760`, 마른 필드 마찰 `1.05/s`, 정지 `STOPV = 26`, 벽 반발 `0.78`, 범퍼 반발 `1.02 + 150kick`. 프레임당 6서브스텝으로 적분해 얇은 레이저(12)도 관통하지 않습니다. 컵은 반지름 `16.5`, 속도 `CUP_V = 430` 미만이면 **자석 끌림**(`CUP_R*2.7` 이내에서 1100 감속 가속)으로 빨려들고, 더 빠르면 **립아웃**으로 튕겨 나갑니다.
- **조준**: 슬링샷 — `pointerdown` 지점 대비 드래그 변위의 **반대 방향**으로 발사, 파워는 `|변위| / pullMax`(`pullMax = clamp(min(W,H)*0.30, 64, 150)` px). 반지름 10px 이내로 돌아오면 조준 취소. 키보드는 `←→` 각도·`↑↓` 파워·`Space` 샷·`R` 홈으로 리셋·`P/Esc` 일시정지.
- **궤적 예측**: `predict()` 가 실제 물리와 같은 `bodyStep` 을 복사본에 돌려 **벽·범퍼 반사 1회**까지 점선으로 보여주고, 반사점은 황금 링, 컵에 들어갈 각이면 민트 링으로 표시합니다. 예측 길이는 `520 + power*460` 월드 단위.
- **점수**: 홀 기본 100 + 언더파 `min(3,-diff)*70` + 홀인원 +130 + 젬 1개당 +50 − 오버 `min(4,diff)*18`(최소 20). 9홀 합산 뒤 `api.setBest(총점)`, 코인은 `clamp(round(총점/95) + 완주홀*2, 1, 40)`. 통산은 `localStorage` 키 `jaeu.gameland.golf.v1`(`best / bestStrokes / plays / aces / gems / cleared`).
- **검증 훅**: `__qa.state() / start() / ballScreen() / cupScreen() / pullFor(dx,dy,power) / aimAt(dx,dy,power) / solve() / puttKey() / place(x,y) / nearCup(d) / nudge(vx,vy) / forceHole(n) / forceCard() / courses() / parTotal`.

### 👑 네온 릴레이 챌린지 메모 (v3.0)

- **구조**: `relay.js` 하나에 릴레이 컨트롤러 + 6종 아레나 팩토리(`DodgeArena` · `SnipeArena` · `BounceArena` · `PulseArena` · `ChainArena` · `BossArena`)가 들어 있습니다. 각 아레나는 `enter / update(dt) / draw(g) / down·move·up / key / resize / progress() / isDone()` 만 노출하고, 공용 호스트(`H`)가 점수·콤보·시간 패널티·파티클·사운드를 담당합니다.
- **스테이지 선택**: `pickStages(rnd)` 가 `['dodge','snipe','bounce','pulse','chain','boss']` 중 3종을 중복 없이 뽑고, `boss` 는 뽑히면 항상 마지막(스테이지 3)으로 정렬합니다. 데일리는 `seed = hashStr('relay:' + YYYY-MM-DD)` 로 완전 고정, 프리는 매판 `Math.random()` 시드입니다. 아레나 내부 난수는 `mulberry32(seed + i*7919 + 13)` 로 스테이지마다 분리해 같은 날엔 같은 배치가 나옵니다.
- **규칙**: 스테이지 기본 시간은 `dodge 18 · snipe 16 · bounce 20 · pulse 17 · chain 19 · boss 22`초. 목표는 `dodge 12+i초 생존 · snipe 9+3i명중 · bounce 코어 10개 · pulse 12+3i콤보 · chain 8+2i오브 · boss 코어 HP 80`. 클리어하면 **+3초**를 다음 스테이지로 이월하고, 피격·실수는 `penalty(초)` 로 남은 시간을 깎습니다. 시간이 0이 되면 그 자리에서 종료.
- **콤보 배수**: `mult = 1 + min(2, streak*0.1)` → **×1.0~×3.0**, 초당 0.55씩 자연 감소. 모든 점수는 `base × mult` 로 들어갑니다.
- **아레나 요점**: DODGE 는 조준탄·링 버스트·예고 레이저 3패턴(그레이즈 +18), SNIPE 는 일반 80·황금 150·폭탄 패널티 1.5초, BOUNCE 는 공 속도 `min(900, max(320, S*1.45))` 와 패들 위치 기반 반사각, PULSE 는 132 BPM 3레인(판정 ±0.062/0.13초), CHAIN 은 격자 스네이크(셀 `round(S/13)`, 틱 0.152-0.03·diff초), BOSS 는 `gapA` 가 `sin` 2개로 흔들리는 실드 빈틈(반각 0.17~0.60rad)에 사격이 닿아야 코어 피해.
- **입력**: 캔버스 `pointerdown/move/up`(setPointerCapture) + 키보드. 입력창(`input/textarea/contenteditable`)에 포커스가 있으면 모든 키를 무시하고, `P`/`Esc` 는 일시정지, 게임 중 방향키·Space 는 스크롤 방지.
- **기록**: 포털 최고 기록은 `api.setBest(총점)`, 코인은 `clamp(round(점수/90) + 클리어×5, 1, 40)`. 통산은 `localStorage` 키 `jaeu.gameland.relay.v1` 에 `best / plays / champ / maxMult / daily{날짜:점수}` 를 저장(최근 21일 유지).
- **검증 훅**: `__qa.state() / arena() / startMode('daily'|'free') / forceStages([...]) / winStage() / setTime(s) / setScore(n) / setStreak(n) / nextStage() / store()`.

### 🏹 네온 양궁 마스터 메모 (v2.8)

- **원근 카메라**: 화면 좌표는 `proj(x, y, z)` 하나로만 만듭니다. 깊이는 `zvis = 1.6 + z*0.62` 로 압축하고 초점거리 `focal = min(H*2.15, W*2.9)`(폰에서 과녁이 화면을 넘지 않게 폭 제한). 카메라 높이 `CAM_H = 1.5m`, 지평선 `0.45H`, 활을 든 손 높이 `ARROW_Y0 = 0.62m` — 그래서 화살이 화면 아래에서 떠올라 지평선의 과녁으로 날아갑니다. 라운드 거리는 `15/30/50/70m`.
- **물리**: `simulate(power, pitch, yaw, maxZ)` 가 유일한 탄도 계산기입니다. `v = 28 + power*26`, 중력 `2.6 m/s²`(아케이드), 바람 가속 `ax = wind*0.24`, 수직 바람은 `*0.55`. 조준 가이드·발사·QA 자동조준이 모두 같은 함수를 쓰므로 "보이는 대로 맞습니다". 가이드는 `guideFrac()` 으로 라운드가 오르면 짧아지고(1~2R 전체 → 9R+ 42%), FOCUS 중에는 1.65배로 늘어납니다.
- **바람**: 라운드마다 `wind = min(7.2, 0.8+(n-1)*0.55) * rand(0.72~1.08)` 로 방향·세기가 새로 정해지고, 3라운드부터 55% 확률로 수직 성분이 붙습니다. `windNow()` 가 사인 2개로 순간 돌풍(±25%)을 만듭니다. HUD 는 `WIND ◀/▶ 3.4 m/s` + 좌우 막대, 4 m/s 이상이면 주황 경고색.
- **조작**: 캔버스 아무 곳이나 `pointerdown` → 그 점이 앵커, 끄는 방향으로 조준(`yaw ±0.12`, `pitch -0.05~0.58`), 끈 길이로 파워(`0.45~1.0`). 손을 떼면 발사. 키보드는 `Space` 홀드 차징/발사 · `←→↑↓` 각도 · `F` 포커스 · `P`/`Esc` 일시정지이고 입력창(`input/textarea/contenteditable`)에 포커스가 있으면 전부 무시합니다.
- **흔들림/포커스**: `swayAmp()` 는 기본 0.003rad, 당긴 채 오래 버티면 최대 0.0072rad 까지 커집니다. `FOCUS`(2초, 쿨 6초)는 흔들림을 0.0008rad 로 줄이고 `focal × 1.3` 줌 + 코너 브래킷.
- **과녁**: 반지름 `R = (0.72 + dist*0.0062) * (보스 1.55)`. 판정은 `r/R` 비율 → 0.05 X-링 / 0.14 10 / 0.32 9 / 0.53 8 / 0.76 7 / 1.0 5. 이동(`mover`·`mover2`·`drift`), 회전 방패(`shield`·`shield2`, `shieldGap` 만큼 빈틈), 3라운드마다 보스(코어 `0.22R` 3연속 명중 → BOSS DOWN, 아머는 3점). 보너스는 황금 사과(+60)·네온 드론(+90)에 화살 +1.
- **점수/보상**: 링 점수 × 콤보 배수(연속 3/5/7/9 → ×1.5/×2/×3/×4) + 거리 보너스(30m+2, 50m+4, 70m+6). 화살 9발로 시작, 불스아이 +1, 라운드 클리어 +3, 라운드 목표 `70+40n` 점. 종료 시 `api.setBest(점수)` · `api.addCoins(clamp(round(점수/80)+라운드*2, 1, 40), '네온 양궁 마스터 점수')`. 통산은 `localStorage` 키 `jaeu.gameland.archery.v1`.
- **연출**: 별·달·스카이라인·원근 레인·거리 눈금·바람 입자를 매 프레임 그리고, 과녁은 발광 헤일로 + 5중 링 + X-링, 꽂힌 화살은 `exp(-t*5.5)` 감쇠 잔진동. 불스아이/코어는 `slowmo` 0.34배속 + X-RING 팝업. WebAudio 신스(활 삐걱·슈웅·퍽·차임·방패 챙·바람 앰비언트)는 포털 🔇(`GameLand.state.sound`)를 따릅니다.
- **검증 훅**: `__qa.state() / start() / focus() / aim({pitch,yaw,power}) / solve(power) / shoot(power) / autoShot(power) / setWind(x,y) / freeze(on) / forceRound(n) / giveArrows(n) / forceOver()`.

### ♟️ 네온 스피드 체스 메모 (v2.7)

- 보드는 `#csCanvas` 한 장(정사각, `dpr ≤ 2`). 레이아웃은 `.cs-boardcol` 높이에서 스트립·액션바 높이를 뺀 값과 컬럼 폭 중 작은 쪽으로 `size` 를 정하고, 남는 세로 공간은 모바일 기보 카드(`.cs-mobmoves`, 839px 이하)가 먹습니다. 840px 이상은 우측 286~320px 사이드 패널(대국 정보 · 기보 · 상태).
- **좌표계**: `i = rank*8 + file`(a1 = 0). 백은 항상 화면 아래. 파일 라벨 a~h, 랭크 1~8.
- **규칙 엔진**(`ENGINE`): 의사 수 생성 → `makeMove/unmakeMove` 후 킹 안전 필터로 합법 수. 캐슬링은 킹이 체크가 아니고 통과 칸이 공격받지 않을 때만, 앙파상은 `ep` 타깃, 프로모션은 4종 전부 생성(UI에서 선택). 판정은 체크메이트·스테일메이트·50수(`half ≥ 100`)·3회 동형(`G.keys` 카운트)·기물 부족.
- **검증**: 표준 perft 5종(초기 20/400/8902/197281/4865609, Kiwipete 48/2039/97862/4085603, pos3~5) 전부 일치 + 무작위 150포지션을 python-chess와 대조(합법 수·perft2) 0불일치. `window.__glChessEngine`·`__qa.enginePerft(d)` 로 재현 가능.
- **AI**: 네가맥스 알파-베타 + 퀵선스(depth 0, 최대 7수 연장) + MVV-LVA/프로모션/킬러/히스토리 정렬 + PST. 입문 `depth 2·budget 160ms·blunder 34%`, 중급 `3·420ms·7%`, 마스터 `4·900ms·0%`. 루트는 반복 심화로 완료 깊이의 최선 수 유지.
- **시간**: 블리츠 `180000ms + 2000ms`(피셔, 매 수 착수 시 증가) · 래피드 `300000ms` · 무제한(시계 숨김). 첫 수 전에는 시계가 흐르지 않고, 10초 이하부터 초읽기 틱. 시간패는 상대 승(단 상대 기물 부족이면 무승부).
- **점수/보상**: `base(easy320·normal760·master1300·2인620) × 결과(승1·무0.45·패0.16)` + 잡은 기물 우위×0.25(≤260) + 수×2(≤120) + (승리 시) 남은 초 ≤120, 블리츠 ×1.15 · 래피드 ×1.08. `api.setBest(점수)` · `api.addCoins(clamp(round(점수/100)+잡은 기물 수, 1, 40), '네온 스피드 체스 점수')`. 통산은 `localStorage` 키 `jaeu.gameland.chess.v1`.
- **조작**: 탭-탭(선택 → 합법 수)과 드래그 드롭 동시 지원, 합법 칸은 시안 점·잡기는 붉은 링. 키보드 방향키 커서 · Space 선택/이동 · `H` 힌트 · `U` 무르기 · `P`/`Esc` 일시정지(입력창 포커스 시 전부 무시).
- **연출**: 기물 스프라이트는 `pieceSprite(pc, size)` 로 100×100 벡터패스를 오프스크린 캔버스에 1회 래스터라이즈(림 2.6 + 글로우 헤일로). 캡처 스파크, 승격/체크메이트 황금 플래시, 체크 킹 붉은 펄스, 힌트 황금 화살표.

### 🍔 네온 야식 셰프 메모 (v2.6)

- 가상 좌표 `480×760` 고정, 캔버스는 `scale = min(rw/480, rh/760)` 레터박스(`max-width:680px`, `dpr ≤ 2`). 손님 카드는 `y=48`부터 `146×190` 3장(간격 6), 주문 레일 `y=244`, 접시(스택 바닥) `y=618`.
- **재료 6종**: `0 번`(h22) · `1 패티`(h13) · `2 치즈`(h9) · `3 상추`(h11) · `4 소스`(h6) · `5 사이드`(h20). 스택은 최대 12층, 아래에서 위로 그립니다. 버튼은 `1~6` / 하단 패드 6개.
- **레시피 8종**: 치즈버거 `[0,1,2,0]` · 핫도그 `[0,1,4,0]`(tier0) · 타코 `[0,1,3,4,0]` · 야식 세트 `[0,1,2,0,5]`(tier1) · 더블버거 `[0,1,2,1,2,0]` · 치즈 라면 `[2,1,4,2]` · 치킨 박스 `[1,1,4,1]`(tier2) · 트리플 딜럭스 `[0,1,2,3,4,1,2,0]`(tier3). 웨이브 1=tier0, 2~3=tier1, 4~5=tier2, 6+=tier3. 5접시마다 웨이브 +1(손님 스폰 간격 `max(1.55, 3.0 - (웨이브-1)×0.13)`초).
- **패티 굽기**: `COOK_DUR 2.0s`, 골든 창 `cook 0.40~0.82`(약 0.8~1.64초). 골든 창 안에서 `🥩`를 다시 누르면(또는 캔버스 스택 탭) 뒤집기 → `GOLDEN`. `cook 1`이면 `BURNT`(콤보 리셋, 서빙 점수 ×0.3). 패드의 `🥩` 버튼은 뒤집기 가능할 때 금색으로 점멸하고 라벨 위에 `골든!`이 뜹니다.
- **서빙**: 순서가 정확히 일치하면 성공. 패티가 **전부 골든**이면 `PERFECT`, 아니면 `GOOD`(×0.62), 탄 패티가 있으면 `BURNT`(×0.3), 순서가 다르면 `WRONG`(0점 · 손님 인내심 −40% · 콤보 리셋). 점수식 `PERFECT = (60 + 22×길이 + 28×골든패티) × (1 + min(1.0, (콤보−1)×0.08)) × 피버(2.5)`.
- **피버**: 퍼펙트 5연속 → 8초 `NEON FEAST`. 점수 ×2.5 · 패티 `cook ≥ 0.58` 자동 골든 · 손님 인내심 감소 정지, 상단 게이지로 남은 시간 표시.
- **VIP**: 매 3웨이브에서 다음 스폰이 VIP(3단 코스). 제한 시간은 `12 + (3코스 총 길이)×1.1`초, 코스를 낼 때마다 남은 시간 +50%. 3코스 완료 시 `240×웨이브` 보너스.
- **실패/종료**: 손님 인내심이 0이 되면 ❤ 1개 차감(3개 시작) → 0이면 영업 종료. `🗑️ 비우기`(또는 스택에서 아래로 스와이프)는 페널티 없이 즉시 리셋.
- **보상**: 시작 시 `api.addPlay()` · 종료 시 `api.setBest(점수)` · `api.addCoins(clamp(round(점수/100) + 서빙수, 1, 40), '네온 야식 셰프 점수')`. 통산은 `localStorage` 키 `jaeu.gameland.chef.v1`.
- **검증 훅**: `GameLand._debug.inst().__qa` 의 `state() / start() / addIng(i) / flip() / serve(slot) / clear() / setPatience(slot,v) / spawn(slot,recipeId,vip) / clearCustomers() / setWave(n) / setServed(n) / fever() / setFever(v) / forceOver() / setScore(v) / freeze(bool) / tick(sec) / tapCustomer(slot) / padBoxes() / stageBox() / canvasBox() / customerBoxes() / v2c()`.

### 🥊 네온 카운터 복싱 메모 (v2.5)

- 가상 좌표 `480×854` 고정, 캔버스는 `scale = min(rw/480, rh/854)` 레터박스(`max-width:680px`, `dpr ≤ 2`). 상대 발밑 기준선 `y=566`, 머리 중심 `y≈208`, 플레이어 글러브는 화면 하단 1인칭.
- **공격 4종 / 대응**: `jab`(왼손 잽 · ◀▶ 아무 쪽 회피 · tel 0.52s · 6) · `hook`(오른손 훅 · 예고 화살표 방향 회피 · 0.72s · 13) · `upper`(어퍼컷 · 🛡 가드만 · 0.84s · 15) · `gbreak`(가드 브레이크 · 회피 필수, 가드하면 1.35배 + 휴청 0.75s · 0.98s · 20). 라운드가 오르면 예고가 `×0.58`까지 짧아지고 4라운드부터 16% 확률로 **페이크**가 섞입니다.
- **판정**: 예고 중 올바른 입력이 들어오면 `resolved`가 서고, 임팩트 때 회피=휘프 · 가드=블록으로 처리됩니다. 임팩트 **0.26초 전** 안에 들어온 입력은 **JUST** → 슬로우 모션(0.3배속) + **카운터 찬스 0.95초**(황금 링). 그 안에 펀치/어퍼를 넣으면 **2.5배 크리티컬**(16→40 / 26→65) + 스턴 0.30.
- **가드**: 일반 가드는 잽·훅을 32% 피해로 막고 어퍼컷은 완전 방어, 가드 브레이크에는 1.35배 피해. JUST 가드(0.26초 전)는 완전 방어 + 카운터 찬스.
- **스턴 → RUSH**: 게이지가 차면 3초 **⚡ RUSH** — 펀치 쿨 0.10초·피해 1.9배·상대 경직. 라운드 3·6·9…은 **챔피언 보스**(HP ×1.9, 예고 ×0.92, 6라운드부터 2연타 체인).
- **체력/스태미나**: 플레이어 HP 100(라운드 클리어마다 +22), 스태미나 100(펀치 −13 · 어퍼 −25 · 초당 +32, 가드 중 0.25배). 스태미나가 낮으면 펀치 피해가 최대 40%까지 감소.
- **보상**: `api.addPlay()` · `api.setBest(점수)` · `api.addCoins(clamp(round(score/100) + round*2, 1, 40), '네온 카운터 복싱 점수')`. 통산은 `localStorage` 키 `jaeu.gameland.boxing.v1`.
- **검증 훅**: `GameLand._debug.inst().__qa` 의 `state() / start() / dodge(dir) / guard(on) / punch() / upper() / force(type,dir,tel) / setOppHp / setPlayerHp / setStun / rush() / setRound(n) / ko() / down() / openCounter() / closeCounter() / tick(sec) / padButtons() / canvasBox() / v2c()`.

### 🚀 네온 궤도 슈터 메모 (v2.4)

- 가상 좌표 `480×854`, 코어 중심 `(240, 404)`, 전투기 궤도 반지름 **140**, 적 스폰 반지름 **372**. 캔버스는 `scale = min(rw/480, rh/854)` 레터박스(가운데 정렬, `max-width:680px`), `dpr ≤ 2`. 배경(그라데이션+네뷸라)은 **오프스크린 캐시**에 한 번만 굽고 매 프레임 `drawImage` — 별 124개는 궤도 회전 패럴랙스로 그립니다.
- **화면 구성**: 위에서부터 `#osStage`(캔버스 + 일시정지 + 시작/레벨업/결과 오버레이) → `.os-pad`(◀ 회전 / ▶ 회전 / ⚡ EMP / 🔄 대시). 패드와 일시정지 버튼은 `layout()` 에서 **게임 화면 폭에 정확히 맞춰** 배치합니다(데스크톱에서도 필드와 같은 폭).
- **조작**: 하단 버튼 홀드 회전 · 화면 **드래그**(가로 이동량 × 0.0125rad) · **탭한 방향으로 자동 회전**(누르고 있으면 도달 후 계속 회전). PC는 `A/D`·`←/→` 회전, `Space` EMP, `Shift` 대시, `P`/`Esc` 일시정지. 입력창 포커스에서는 키를 가로채지 않습니다.
- **전투기**: 궤도 위에서 **자동 연사**(기본 0.17초, 연사 카드마다 ×0.88). 발사각은 진행 방향(바깥쪽)이고, `P.dashT` 대시는 0.16초 동안 3.4rad/s로 궤도를 가속하며 0.42초 무적.
- **적**: `asteroid`(3HP·곧게 접근) · `cube`(5HP·죽으면 `cubeMini` 2개로 분열) · `speeder`(rad 244에서 0.55초 붉은 텔레그래프 후 430px/s 돌진) · `sniper`(rad 302에서 정지, 2.9→1.8초마다 조준 사격) · `boss`(매 3웨이브, rad 210 궤도, HP `60 + (wave-1)×10`).
- **보스 패턴**: 2.4초마다 원형 탄막(13발) ↔ 3점사(0.18rad 간격) 교대. HP 55% 이하에서 **OVERDRIVE** — 탄막 18발·간격 1.7초·4.4초마다 소행성/큐브 소환. 보스 격파 시 코어 +1, 골드 오브 8개.
- **코어**: HP 10. 적이 코어에 닿으면 1 피해, **적탄이 전투기에 맞아도 1 피해**(코어 실드가 흡수하는 적탄은 피해 없이 파문만). `coreGuard` 0.9초로 연속 피해를 막아 한 번에 몰사하지 않습니다. 코어 HP는 중앙 링 + 상단 10칸 게이지로 표시.
- **성장**: 적이 떨어뜨리는 오브(1~2 XP)를 먹으면 레벨업(`xpNeed = 10 + level×7`) → **3선 택 카드**. 🔱트윈 샷(최대 4연발) · 🚀호밍 미사일 · 🛰️위성 포탑(최대 3기) · 🔺피어싱 레이저(관통) · ⚡연사 · 💠EMP 코일(충전 13초×0.82^n) · 🌀추진기 · 💖코어 회복. 새 카드는 한 장은 반드시 등장.
- **EMP**: 게이지가 차면 발동 — 화면 전체 적탄 소거 + 전 적 0.9초 스턴 + `7+2n` 피해 + 충격파 링 2겹.
- **보상**: 종료 시 `api.setBest(점수)` · `api.addCoins(clamp(round(점수/100) + floor(웨이브/2), 1, 40), '네온 궤도 슈터 점수')` · 시작 시 `api.addPlay()`. 통산은 `localStorage` 키 `jaeu.gameland.orbital-shooter.v1`.
- **검증 훅**: `GameLand._debug.inst().__qa` 의 `state() / start() / setAngle(a) / player() / v2c(x,y) / canvasBox() / nearest() / angleTo(x,y) / fire() / emp() / setEmp(v) / flip() / spawn(kind,ang,rad) / bossNow() / hurtCore(n) / addXp(n) / levelUpNow() / pick(i) / setSpeed(bool) / setWave(n) / clearEnemies() / killAll() / forceOver() / tick(sec) / padButtons()`.

### ⚡ 네온 리액션 아레나 메모 (v2.3)

- 가상 좌표 `480×854` 고정, 캔버스만 `scale = min(rw/480, rh/854)` 레터박스(가운데 정렬, `max-width:680px`), `dpr ≤ 2`. 레터박스 여백에는 은은한 네온 프레임을 그립니다.
- **5라운드 구성**: ① 시안 플래시(3회·평균) ② 고/노고 트랩(6신호 중 GO 3개) ③ 3×3 타겟 러시(8연속) ④ 수축 링 퍼펙트(3회) ⑤ 피니시 하이퍼 연타(3초).
- **판정**: ① ms 그대로 · ② GO 반응 ms + 정확도 · ③ 타겟별 ms · ④ 링과 타겟의 시간 오차(px ÷ 속도)를 ms로 환산 · ⑤ 3초 ÷ 탭 수 = 탭당 ms. 모두 `ms` 로 통일해 라운드 카드·결과 카드에 표시합니다.
- **등급**: 라운드 점수 ÷ 그 라운드 최고점 → `S+ 0.90 / S 0.78 / A 0.62 / B 0.45 / 이하 C`. 실시간 등급은 **진행도(attempts/전체)로 나눠** 현재 페이스의 등급을 보여 줍니다(예: 링 1회차 PERFECT → S+).
- **콤보 배수**: 라운드 종료 시 `A` 이상이면 배수 `+0.2`(최대 ×2.0), 아니면 ×1.0으로 리셋. 라운드 점수에 **적용한 배수**를 곱해 합산합니다.
- **부정출발**: 시안 플래시 대기 중 탭 → 버저 + 화면 흔들림 + **+250ms 페널티** 후 대기를 다시 시작(라운드 평균에 가산).
- **VS AI**: 라운드마다 AI의 ms를 뽑아 같은 점수식을 적용, 라운드 승패와 최종 점수를 비교합니다(AI 라운드 배수 1.0→1.6).
- **보상**: 종료 시 `api.setBest(총점)` · `api.addCoins(clamp(round(총점/220) + VS 승리 4, 1, 40), '네온 리액션 아레나 점수')` · 시작 시 `api.addPlay()`. 통산은 `localStorage` 키 `jaeu.gameland.reaction.v1`(최고 점수·최고 반응·판 수·VS 전적·S+ 횟수).
- **조작**: 화면 아무 곳이나 탭 · `Space`/`Enter`(타겟 러시에서는 켜진 노드 타격) · `1~9` 노드 지정. 입력창 포커스에서는 키를 가로채지 않습니다.
- **검증 훅**: `GameLand._debug.inst().__qa` 의 `state() / start(mode) / setFast(bool) / fire() / skipWait() / holdWait(ms) / falseStart() / tapCenter() / tapNode(i) / nodeCenter(i) / ringTap(offMs) / hyperTap(n) / setRoundData(ms) / next() / quickFinish() / forceOver() / toModes() / v2c(x,y) / canvasBox() / hitTestNode(x,y)`.

### 🎲 네온 다이스 포커 메모 (v2.2)

- 주사위 5개 · **첫 굴림 + 리롤 3회(총 4번)** · 12족보 야추. 캔버스는 CSS 픽셀 = 좌표(가상 좌표 없음), `dpr = min(2, devicePixelRatio)`, 보드 크기는 `ResizeObserver` 로 추적.
- **물리 굴림**: 주사위마다 `x/y/vx/vy/rot/vrot` 를 굴려 트레이 벽·바닥과 충돌(반발 0.5·마찰 0.84)시키고, `0.62초 + 속도 임계`에서 슬롯으로 **이징 정렬**. 트레이 좌표는 회전 대각선(`0.7d`)까지 안쪽으로 잡아 회전 중에도 잘리지 않습니다. 굴리는 동안 눈은 `v`(확정 값)와 별개로 55ms마다 깜박입니다.
- **HOLD**: 탭/클릭 또는 `1~5` 키. 잠근 주사위는 **상단 금빛 자석 레일**로 끌려 올라가 금색 테두리 + 네온 링이 켜지고, 남은 주사위만 다시 굴러갑니다.
- **족보**: 상단 6종 합계 63점 이상 → **+35 보너스**. 하단은 초이스(합계) · 포카드(같은 눈 4개, 합계) · 풀하우스 25 · S.스트레이트 30 · L.스트레이트 40 · **네온 야추 50**(편의 규칙: 야추도 풀하우스 25로 인정).
- **미리보기**: 현재 주사위로 각 빈 칸에 들어갈 점수를 즉시 표시하고, **최고 점수 칸**은 금빛으로 은은하게 깜박입니다. 칸을 **한 번 누르면 확정 대기**(금색 테두리 + 하단 안내판 + 확정 버튼이 `족보 +N`으로 바뀜), **한 번 더 누르면 확정**.
- **모드**: `⚔ VS 네온 딜러` 6라운드 — 나와 딜러가 한 손씩 굴려 각자 빈 칸 하나에 기록하고 6라운드 합계로 승부(딜러 카드는 칸 오른쪽 분홍 숫자). `🎯 솔로 하이 스코어` 12라운드 — 12족보를 모두 채워 총점 기록.
- **딜러 AI**: 남은 족보마다 `potency()`(현재 눈으로 노릴 수 있는 기대치)를 계산해 목표를 정하고, 목표에 맞는 주사위만 잡아 3번 굴립니다(마지막 굴림은 실제 점수 최대 칸 선택, 10% 실수·랜덤 목표).
- **연출**: 높은 족보(풀하우스/스트레이트/포카드)에서 **파티클 폭발 + 화면 흔들림 + COMBO 배지**, 야추 50점은 **팡파르 + 트레이 전체 폭발**. 연속 고득점은 `COMBO ×N` 으로 쌓여 **보너스 칩**(하단 칩 스택)이 되고, 종료 시 코인에 합산됩니다.
- **보상**: 종료 시 `api.setBest(내 합계)` · `api.addCoins(clamp(round(합계/24) + 칩 + 승리 3, 1, 40), '네온 다이스 포커 점수')` · 시작할 때 `api.addPlay()`. 통산 전적은 `localStorage` 키 `jaeu.gameland.dice-poker.v1`.
- 조작: `Space` 굴리기 · `1~5` 홀드 토글 · `Enter` 확정 · 캔버스 주사위 탭 = 홀드 · 족보 칸 2탭 = 확정. 입력창 포커스에서는 키를 가로채지 않습니다.
- 검증 훅: `GameLand._debug.inst().__qa` 의 `state()`(tray 기하 포함) `start(mode) / roll() / hold(i) / pick(id) / confirm() / score(id) / preview() / setDice([...]) / dieCenter(i) / cellBox(id) / foeTurnNow() / quickSolo(n) / forceOver() / mode()`.

### ♟️ 네온 오델로 Pro 메모 (v2.1)

- 8×8 캔버스(정사각, `scale` 없이 CSS 픽셀 = 보드 좌표), `dpr = min(2, devicePixelRatio)`. 보드 판·격자·좌표는 오프스크린 캐시에 한 번만 그립니다.
- 돌 색: **시안 = 흑(선공)**, **핑크-퍼플 = 백(후공)**. 초기 배치는 표준 오델로(d4·e5 시안 / d5·e4 핑크).
- **3D 플립**: 뒤집히는 돌마다 `scaleX = |cos(πp)|` + 살짝 떠오르는 lift + 0.5 지점에서 색 교체, 놓은 칸에서 가까운 순서로 36ms 간격 **연쇄 플립**. 0.5 지점에서 네온 파티클이 터집니다.
- **유효 칸**: 유효한 칸에만 은은한 네온 링 + 뒤집힐 돌 개수(힌트 토글) / 호버 시 강조. `힌트`는 알파-베타로 최선 수를 찾아 금색 회전 링으로 표시합니다.
- **AI**: `evalBoard = 위치가중 + 가동성×가중 + 돌차×가중`(국면별 가중). 위치표는 코너 **100** · X스퀘어 **-25** · C스퀘어 **-12** · 에지 **8~10**.
  - `쉬움` = 가중 랜덤(코너 선호·X 회피), `보통` = 알파-베타 깊이 3(초반 2) + 14% 실수, `프로` = 깊이 4~5(종반 `남은 칸+1` 완전탐색) + **118ms 시간제한**(초과 시 직전 완료 깊이의 최선수).
  - 무르기 = AI 응수까지 되돌려 **내 차례**로 복귀(스냅샷 스택). 2인 모드는 한 수씩.
- **자동 패스**: 상대가 둘 곳이 없으면 패스 배너를 띄우고 같은 사람이 계속 둡니다. 양쪽 다 못 두거나 64칸이 차면 종료.
- **점수**: `내 돌 × 20 + 차이 × 10 + 난이도 보너스(쉬움 0 / 보통 60 / 프로 150)`(무승부 `×20+30`, 패배 `×8`). 2인은 `높은 쪽 × 20 + 차이 × 10 + 40`.
- **보상**: 승리 `min(40, 14 + 차이/2 + 난이도)` 코인(라벨 `네온 오델로 Pro 승리`), 패배 최대 9, 2인 14. 승리·무승부에만 `api.setBest(score)`(카드 표기 `n점`), 통산 전적은 `localStorage` 키 `jaeu.gameland.othello.v1`.
- 조작: 탭/클릭 착수 · 방향키+Enter · `U` 무르기 · `H` 힌트 · `N` 새 판. 입력창 포커스에서는 키를 가로채지 않습니다.
- 검증 훅: `GameLand._debug.inst().__qa` 의 `state() / board() / counts() / validMoves() / flips(x,y,c) / place(x,y) / cellCenter(x,y) / geom() / aiNow() / aiPick(level,c) / autoPlay(level) / undo() / hint() / newGame() / set(k,v) / restartWith({mode,level,color}) / setBoard(arr,turn) / passProbe(n) / sim(levelA,levelB,n)`.

### 🗡️ 네온 뱀서라이크 메모 (v2.0)

- 가상 좌표 `480×854` 고정 · `dpr = min(2, devicePixelRatio)` · 무대 크기에 맞춘 레터박스.
- 조작: **화면 아무 곳이나 터치/드래그 → 그 자리에 반투명 조이스틱**(`pointerdown/move/up`, `setPointerCapture`), PC 는 **WASD/방향키**, 폰은 **⏸ 일시정지**.
- 무기 4종(단검 Lv.1 시작 · 오브 · 체인 · 펄스)은 `levelup` 카드로 해금/강화(각 Lv.5), 패시브 2종(자석·신속 Lv.3)과 하트 회복 카드.
- 레벨업 카드는 `1/2/3` 키 또는 탭, 카드가 떠 있는 동안은 시뮬레이션이 멈춥니다(`G.pick`).
- 30초마다 엘리트(`⚠`)와 보스(`👑`)가 번갈아 등장하고, 보스 처치 시 골드 젬 16개 + **자석 피버 6초**.
- 포털 계약: `api.addPlay()` · `api.setBest(score)` · `api.addCoins(Math.min(40, ...))`(라벨 `네온 뱀서라이크 점수`) · `destroy()` 로 rAF/리스너/ResizeObserver 해제 · `__qa` 훅 제공.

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

## `neon-blade` · `neon-stacker` · `grapple-run` 참고 (v1.7)

- 원본은 공용 채팅방 **뮤즈**가 올린 오퍼스 제작 모듈 3개(각 1,754~2,422줄). 구조·연출·destroy 정리는 원본 그대로 두고 포털 계약만 맞췄다.
- **규격 보정**: `genre`(`슬래시 액션`/`타이밍 쌓기`/`그래플링 러너`) → 포털 필터 키(`action`/`puzzle`/`action`), 원래 장르명은 `badge`(`액션·슬래시`/`퍼즐·타이밍`/`액션·스윙`)로 이동. `keywords` 배열 → 공백 문자열, `bestBetter(v, cur)` 추가, `isNew: true`.
- **사운드**: 원본은 `sfxPortal(name)` 안에서 `typeof api.sfx === 'function'` 으로 검사해 **한 번도 소리가 나지 않았다**(`api.sfx` 는 SFX 객체). 게임 자체 합성음(`createSynth`)은 살리고, 포털 SFX 매핑(`start→count(true)` · `win` · `gameover→lose` · `fever` · `powerup→power` · `click`)을 얹었다. 잦은 `hit`/`pop`/`combo` 는 게임 합성음이 이미 담당하므로 매핑하지 않는다.
- **음소거 연동**: 게임 합성음은 `createSynth().ensure()` 에서 `GameLand.state.sound === false` 면 `null` 을 돌려주므로 포털 🔇 토글이 그대로 먹는다.
- **집계/보상**: 판 시작 시 `api.addPlay()`, 결과에서 `api.setBest(score)` + `api.addCoins(min(40, max(1, floor(score/100))), '게임명 점수')`.
- **배치**: 가상 좌표 `480×854`, 캔버스만 `scale = min(rw/W, rh/H)` 레터박스, dpr≤2. `ResizeObserver` + `resize()` 훅. 폰용 ⏸ 버튼은 캔버스 우상단 `PAUSE_BTN`(44×44)에 그려 히트 판정.
- **조작**: 네온 블레이드는 스와이프(+방향키/WASD, Shift 고속, P/Esc 일시정지), 스태커는 탭, 그래플 런은 꾹 누르기(Space/↑/W/Z). 셋 다 입력창 포커스에서는 키를 가로채지 않는다.
- 검증 훅: `GameLand._debug.inst().__qa` 의 `state() / start() / forceOver() / addScore(n)` (스태커는 `drop()` 추가).

## `flappy` 참고 (v1.7)

- 원작: 공용 채팅방 **아리**의 「네온 플래피」(`ari-gameland.lazzy.chat/gameland/games/flappy.js`). API 규격·프리뷰·⏸·destroy 는 원본이 이미 포털 규격이라 그대로 쓰고, 자잘한 정리만 했다.
- 가상 좌표 `480×854`, 지면 `y=768`, 새 `x=140` `r=15`, 중력 1550 · 날갯짓 -500, 기둥 폭 72 · 간격 262, 틈 `216 → 168`px, 속도 `186 → 270`.
- 점수: 기둥 통과 +1 · 틈 정중앙 PERFECT +3(연속 콤보 보너스) · 별 조각 +2. 코인은 `coinReward(score)` = 점수 5/12/22/35/55/80 구간 1/3/6/10/16/24.
- 검수에서 고친 것: 시작 버튼 리스너를 익명 함수에서 **이름 있는 함수**로 바꿔 `destroy()` 에서 해제, 결과창 지연 타이머(`setTimeout 650`)를 `overTimer` 로 보관해 destroy·재시작 시 정리.
- 검증 훅: `GameLand._debug.inst().__qa` 의 `state() / start() / flap() / tick(dt) / setY(y) / firstPipe() / forceOver()`.

## `blackjack` 참고 (v1.8)

- 가상 좌표 `480×854` 캔버스(카드·테이블·칩·연출) + 하단 **DOM 컨트롤 패널** 하이브리드. 캔버스는 `scale = min(rw/W, rh/H)` 레터박스, `dpr ≤ 2`.
- 버튼은 DOM이라 해상도와 무관하게 **최소 52px(≤360px 화면에서 48px)** 높이를 유지한다. 캔버스는 카드·칩·파티클 전용.
- 규칙: 시작 칩 **1,000** · **10라운드** 하이롤러(칩 0이면 즉시 종료) · 딜러 **17 스탠드(Soft 17 포함)** · 에이스 1/11 자동 · 블랙잭 3:2 · **5장 찰리 = 보너스 승리(×1.5 지급)**.
- 베팅: `+50 / +100 / +250 / ALL-IN / 초기화`. 칩을 누르면 칩이 테이블 베팅 서클로 날아가 쌓이고, 실수령 베팅은 `bet ≤ chips` 로 제한된다.
- **더블 다운**은 첫 두 장에서만, **스플릿**은 같은 숫자(10/J/Q/K 동일 취급) 두 장에서 한 번만. 스플릿 에이스는 한 장씩 받고 자동 스탠드.
- 연승 콤보: 이긴 라운드마다 `+0.25`, 패배 시 0으로 → 배수 `×1.0 ~ ×2.5`(승리 지급분에 적용). 라운드마다 **럭키 미션** 1개가 붙고 달성 시 90~150칩 보너스.
- 보상: 최고 기록은 **최종 칩**(`bestBetter`), 포털 코인은 `clamp(round(finalChips/100), 2, 40)` — 최대 40.
- 조작: 키보드 `H`(히트) `S`(스탠드) `D`(더블) `A`(스플릿) `Space`(시작·딜·다음 라운드), `↑/↓` 베팅/초기화. 입력창 포커스에서는 키를 가로채지 않는다.
- 검증 훅: `GameLand._debug.inst().__qa` 의 `state() / start() / bet(n|'all') / deal() / hit() / stand() / double() / split() / next() / setChips(n) / setBet(n) / shoe([...]) / tick(sec) / forceOver() / clear() / texts()`.

## `snake` 참고

- 원작: 공용 채팅방에 **아리**가 `GameLand.register` 모듈로 올린 「네온 스네이크」(`snake.js`)를 검수·보완해 합류(v1.5, 총 9종). API 규격·destroy 정리·프리뷰는 원본 그대로.
- 가상 좌표 `480×854` 고정. 게임판은 `16×22` 격자(셀 30px, 원점 `0,64`), 그 아래 `PAD_Y=736` 부터 방향 패드.
- 조작: 캔버스 **스와이프**(16px 임계) · 하단 **방향 패드**(중심 기준 사분면 히트) · **방향키/WASD** · `Space` 일시정지(입력창 포커스 시 무시).
- 규칙: 사과 10점 × 콤보 배수(콤보 1 = ×1.0, 콤보 9+ = ×3.0, 콤보 유지 2.6초) · 사과 5개마다 ⭐황금 사과(7초, 5배) · 사과 4개마다 🧱장애물(최대 8) · 이동 간격 `0.15s → 0.068s`.
- 검수에서 고친 것: 첫 사과가 ×1.25로 13점이 되던 배수 off-by-one, 모바일에서 일시정지 수단 없음(⏸ 버튼 추가), 시작과 동시에 뱀이 튀어나감(3·2·1 카운트다운), 결과창 '최대 콤보' 표기, 클리어 사유 문구, 패드 버튼 크기, 사과 섭취 화면 흔들림.
- 검증 훅: `GameLand._debug.inst().__qa` 의 `state() / start() / step() / turn(dir) / setFood(c,r) / setGold(c,r) / skipGrace() / combo(n) / head() / forceOver()`.

## 메타 시스템 참고 (v1.9)

기존 20종 게임 파일은 **한 줄도 수정하지 않았습니다.** 포털 엔진이 게임에 넘겨 주는 훅에서만 카운트합니다.

| 훅 | 포털에서 하는 일 |
|---|---|
| `api.addPlay()` | 총 플레이 +1 · `state.played` 에 게임 id 추가 · 오늘 미션 `plays[id]` +1 → 판 수/서로 다른 게임 수 미션 |
| `api.addCoins(n, label)` | 보유 코인 + 누적 `earned` · 오늘 모은 코인 → 코인 미션 · 업적(누적 50/200/500) |
| `api.setBest(v)` | 최고 기록 갱신 시 `state.records` · 오늘 기록 갱신 수 +1 (업적 탭 요약 지표) |
| `toggleFav(id)` | 즐겨찾기 3개 업적 판정 |

### 🎨 네온 테마 상점 (5종)

| id | 이름 | 가격 | 대표 변수 |
|---|---|---|---|
| `cyber` | 🌌 네온 사이버 | 무료 | 기본값(`#060913` / `#3ee7ff`) |
| `blossom` | 🌸 네온 블라썸 | 50 | `#130912` / `#ff9ed2` |
| `matrix` | 💚 매트릭스 그린 | 80 | `#03110a` / `#5aff9b` |
| `royal` | 👑 골드 로열 | 120 | `#120c03` / `#ffd166` |
| `aurora` | 🌈 오로라 프리즘 | 200 | `#040a16` / `#7ff3ff` |

- 테마는 `document.documentElement.style` 에 **CSS 커스텀 프로퍼티**를 바로 세팅합니다 — `--bg/--bg2/--bg3/--card/--panel/--cyan/--pink/--magenta/--violet/--mint/--gold/--line/--glow-a~c/--cta1~3/--deep`. `body`·헤더·히어로·카드·CTA·탭·패널이 모두 이 변수를 쓰므로 **즉시 전체 색이 바뀝니다.**
- 저장: `state.themes`(보유) / `state.theme`(장착) · `localStorage` 키 `jaeu.gameland.v1` · `<meta name="theme-color">` 도 같이 갱신.
- **미리보기**는 저장하지 않고 변수만 입혀 봅니다. 패널을 닫거나 다른 카드를 누르면 장착 테마로 되돌아갑니다.

### 📋 일일 미션 (매일 3종)

- 미션 풀은 3그룹 × 2종(판 수 3/5 · 서로 다른 게임 2/3종 · 오늘 코인 30/60)이고, **날짜(에포크 일수)로 결정**해 하루에 그룹마다 하나씩 3종이 열립니다. 8일 주기로 조합이 바뀝니다.
- 진행도는 `state.daily = {date, plays:{id:count}, coins, records, claimed[]}` 에 쌓이고, `date` 가 오늘과 다르면 로드/훅 시점에 자동으로 새로 열립니다.
- 보상 수령 시 코인 지급 + `sfx.win()`. 미션 코인도 '오늘 코인' 진행도에 포함됩니다.

### 🏆 포털 업적 (12종)

첫 판 / 3판 / 10판 / 30판 · 서로 다른 게임 3·7·15종 · 누적 코인 50·200·500 · 테마 1개 구매 · 즐겨찾기 3개 = 보상 10~60 코인.

- 달성 즉시 `checkAchievements()` 가 새 업적을 감지해 상단 네온 토스트(`.gl-toast.is-ach`)로 알립니다(한 번에 3개 이상이면 2개 + 요약 1개).
- 보상은 업적 탭에서 따로 수령(`state.achClaimed`), 달성 기록은 `state.achSeen`.

### 허브 연동 · 검증 훅

- 히어로의 `📋 일일 미션 · 🏆 업적 · 🎨 테마 상점` 버튼이 한 패널의 3탭을 엽니다. 미수령 보상/살 수 있는 테마가 있으면 **뱃지 점**이 깜박입니다.
- 검증 훅: `GameLand._debug.openPanel(tab) / closePanel() / panelOpen() / setPanelTab(tab)` · `GameLand._debug.meta.{today(), missions(), missionsFor(date), missionProgress(m), claimMission(id), achVal(kind), achList, claimAch(id), buyTheme(id), equipTheme(id), previewTheme(id), summary(), resetDaily(date, plays, coins), checkAchievements(), refresh()}`.

## 로컬 확인

```bash
cd jaeu-jump-pro-site && python3 -m http.server 8000
# http://127.0.0.1:8000/gameland/
```

`GameLand._debug` 에 `openGame(id)`, `currentId()`, `inst()`, `openPanel(tab)`, `meta.*` 가 있어 자동 검증에 쓸 수 있습니다.
게임별 `__qa` 훅은 `GameLand._debug.inst().__qa.*` 로 접근합니다. (예: `vampire` — `state()`, `start()`, `spawn(kind,x,y)`, `addXp(n)`, `levelUpNow()`, `choose(i)`, `bossNow()`, `forceOver()`)
