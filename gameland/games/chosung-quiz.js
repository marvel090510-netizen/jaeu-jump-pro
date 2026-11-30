/* ============================================================
   🔤 네온 초성 퀴즈: 두뇌 퀴즈 — GameLand 모듈 (v1.0 → v3.6 QUALITY UP)
   ------------------------------------------------------------
   • 초성만 보고 단어를 맞히는 퀴즈. 한 게임 10문제, 문제당 12초
   • 정답 +100점 + 시간 보너스(최대 +50), 연속 정답 콤보 배수 최대 ×3.0
   • v3.6: 문제 은행 160+ (사자성어·상식·음식·동물·브랜드/IT·영화/드라마·스포츠 등)
           · 3연속 정답 → 🔥 FEVER TIME (점수 2배 + 네온 보더)
           · 타임 바 60fps 부드러운 감속 + 3초 이하 긴박 펄스
           · 정답/오답 카드 플립 + 파티클 + 콤보 팝업
   • 힌트 3개: 첫 글자를 보여줌. 키보드 1~4번으로 답, H 힌트
   • 초성은 한글 자소 분해로 직접 계산 → 단어와 초성이 어긋날 수 없음
   • CSS는 파일 안에서 <style>로 직접 주입 → 포털 style.css 수정 불필요
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var VW = 480, VH = 854;
  var Q_PER_GAME = 10;
  var Q_TIME = 12;                  // 문제당 제한 시간(초)
  var MAX_COMBO_BONUS = 20;         // 콤보 배수 상한 카운트
  var FEVER_STREAK = 3;             // 3연속 정답 → FEVER

  var CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

  // [단어, 카테고리, 힌트 문장] — 168개
  var BANK = [
    /* ---------- 사자성어 ---------- */
    ['일석이조', '사자성어', '한 번에 두 가지 이득을 보는 것'],
    ['오매불망', '사자성어', '자나 깨나 잊지 못하고 생각하는 마음'],
    ['금상첨화', '사자성어', '좋은 일에 좋은 일이 더해지는 것'],
    ['새옹지마', '사자성어', '인생의 좋고 나쁨은 예측할 수 없다는 말'],
    ['이심전심', '사자성어', '말하지 않아도 마음이 통하는 것'],
    ['속수무책', '사자성어', '손을 쓸 방법이 전혀 없는 상태'],
    ['청출어람', '사자성어', '제자나 후배가 스승보다 나은 것'],
    ['유비무환', '사자성어', '평소에 준비하면 걱정이 없다는 말'],
    ['고진감래', '사자성어', '고생 끝에 즐거움이 온다는 말'],
    ['자수성가', '사자성어', '남의 도움 없이 스스로 성공하는 것'],
    ['십시일반', '사자성어', '여럿이 조금씩 힘을 모아 나누는 것'],
    ['맹모삼천', '사자성어', '아이 교육을 위해 세 번 이사한 어머니'],
    ['어부지리', '사자성어', '둘이 싸우는 사이 엉뚱한 쪽이 이득을 봄'],
    ['사면초가', '사자성어', '사방이 적에 둘러싸여 고립된 상태'],
    ['와신상담', '사자성어', '원수를 갚기 위해 고생을 참는 것'],
    ['조삼모사', '사자성어', '눈앞의 이익에 머리가 어두운 행동'],
    ['화룡점정', '사자성어', '가장 중요한 마지막 한 가지를 더하는 것'],
    ['견물생심', '사자성어', '물건을 보면 갖고 싶은 마음이 생김'],
    ['문전성시', '사자성어', '찾아오는 사람이 문 앞에 가득한 것'],
    ['작심삼일', '사자성어', '결심하고 사흘을 못 넘기는 일'],

    /* ---------- 상식 ---------- */
    ['광합성', '상식', '식물이 빛으로 양분을 만드는 과정'],
    ['중력', '상식', '사과를 땅으로 떨어뜨리는 힘'],
    ['산소', '상식', '사람이 숨 쉬는 데 꼭 필요한 기체'],
    ['태양계', '상식', '태양과 그 주위를 도는 행성들의 무리'],
    ['세종대왕', '상식', '한글을 만든 조선의 임금'],
    ['한글날', '상식', '매년 10월 9일, 한글을 기리는 날'],
    ['이순신', '상식', '한산도 대첩과 거북선의 명장'],
    ['적도', '상식', '지구를 남북으로 정확히 가르는 선'],
    ['사막', '상식', '비가 거의 오지 않고 모래가 펼쳐진 곳'],
    ['화산', '상식', '땅속 마그마가 뿜어 나오는 산'],
    ['빙하', '상식', '아주 오래된 얼음이 두껍게 쌓인 덩어리'],
    ['온실가스', '상식', '지구 온도를 높이는 이산화탄소 같은 기체'],
    ['오존층', '상식', '해로운 자외선을 막아주는 하늘의 방패'],
    ['태풍', '상식', '여름 바다에서 생기는 거대한 저기압 소용돌이'],
    ['지진', '상식', '땅속 판이 부딪쳐 흔들리는 현상'],
    ['화폐', '상식', '물건을 사고팔 때 쓰는 돈의 총칭'],
    ['민주주의', '상식', '국민이 주인이 되어 정치하는 제도'],
    ['헌법', '상식', '나라의 기본 원칙을 정한 최고 법률'],
    ['명왕성', '상식', '2006년에 퇴출된 아홉 번째 행성'],
    ['백두산', '상식', '한국에서 가장 높은 산'],

    /* ---------- 음식 ---------- */
    ['김치찌개', '음식', '잘 익은 김치로 끓인 얼큰한 찌개'],
    ['된장찌개', '음식', '구수한 장으로 끓인 밥친구 대표 메뉴'],
    ['비빔밥', '음식', '밥에 나물과 고추장을 비벼 먹는 음식'],
    ['불고기', '음식', '간장 양념에 재운 소고기를 구운 요리'],
    ['삼겹살', '음식', '불판에 구워 상추에 싸 먹는 고기'],
    ['떡볶이', '음식', '매콤달콤한 소스에 떡을 볶은 간식'],
    ['순대', '음식', '당면과 채소를 넣어 만든 창자 요리'],
    ['튀김', '음식', '밀가루를 입혀 기름에 바삭하게 튀긴 음식'],
    ['만두', '음식', '피에 고기 소를 넣어 찌거나 구운 음식'],
    ['냉면', '음식', '차갑게 식힌 육수에 말아 먹는 여름 면'],
    ['칼국수', '음식', '칼로 썬 넓은 면을 끓인 국수'],
    ['김밥', '음식', '김에 밥과 속재료를 돌돌 만 소풍 단골'],
    ['라면', '음식', '끓는 물에 3분, 면을 말아 먹는 음식'],
    ['치킨', '음식', '바삭하게 튀긴 닭고기, 맥주와 단짝'],
    ['피자', '음식', '도우 위에 치즈와 토핑을 올린 이탈리아 음식'],
    ['햄버거', '음식', '빵 사이에 패티를 넣은 패스트푸드'],
    ['초콜릿', '음식', '카카오로 만든 달콤한 간식, 발렌타인데이 선물'],
    ['마카롱', '음식', '두 개의 꼬끄 사이에 필링을 넣은 프랑스 과자'],
    ['아이스크림', '음식', '차가워서 여름에 찾는 달콤한 디저트'],
    ['팥빙수', '음식', '얼음에 팥고물을 얹은 여름 간식'],

    /* ---------- 동물 ---------- */
    ['강아지', '동물', '사람을 가장 잘 따르는 네 발 친구'],
    ['고양이', '동물', '츄르를 좋아하고 낮잠을 즐기는 친구'],
    ['코끼리', '동물', '긴 코와 커다란 귀를 가진 육지 최대 동물'],
    ['기린', '동물', '목이 가장 긴 동물, 나뭇잎을 뜯어 먹어요'],
    ['펭귄', '동물', '날지 못하지만 수영을 잘하는 남극 새'],
    ['다람쥐', '동물', '도토리를 모아 볼주머니에 넣어두는 동물'],
    ['고래', '동물', '바다에서 가장 큰 포유류, 분수처럼 물을 뿜어요'],
    ['토끼', '동물', '귀가 길고 당근을 좋아하는 동물'],
    ['사자', '동물', '갈기가 멋진 동물의 왕'],
    ['호랑이', '동물', '줄무늬가 있는 숲 속의 왕'],
    ['원숭이', '동물', '나무를 타고 바나나를 좋아하는 동물'],
    ['부엉이', '동물', '밤에 눈을 크게 뜨고 나는 새'],
    ['판다', '동물', '대나무를 먹는 흑백 얼굴의 중국 곰'],
    ['캥거루', '동물', '배주머니에 새끼를 넣고 깡충 뛰는 호주 동물'],
    ['타조', '동물', '날지는 못해도 가장 빨리 달리는 새'],
    ['악어', '동물', '강가에 숨어 기다리는 단단한 비늘의 파충류'],
    ['거북이', '동물', '등딱지가 단단하고 아주 느린 동물'],
    ['수달', '동물', '배 위에 누워 조개를 깨 먹는 귀여운 수생 포유류'],
    ['하마', '동물', '아프리카 강가에 사는 거대한 입의 동물'],
    ['치타', '동물', '지상에서 가장 빠른 육상 동물'],

    /* ---------- 브랜드/IT ---------- */
    ['삼성전자', '브랜드/IT', '갤럭시와 반도체로 유명한 한국 기업'],
    ['아이폰', '브랜드/IT', '애플이 만드는 대표 스마트폰'],
    ['갤럭시', '브랜드/IT', '삼성전자의 스마트폰 이름'],
    ['카카오톡', '브랜드/IT', '한국인이 가장 많이 쓰는 메신저'],
    ['유튜브', '브랜드/IT', '전 세계인이 영상을 보는 플랫폼'],
    ['넷플릭스', '브랜드/IT', '오징어게임을 만든 스트리밍 서비스'],
    ['인스타그램', '브랜드/IT', '사진과 릴스를 올리는 SNS'],
    ['페이스북', '브랜드/IT', '친구와 소식을 나누는 메타의 SNS'],
    ['구글', '브랜드/IT', '검색창 하나로 시작된 세계 최대 검색 기업'],
    ['애플', '브랜드/IT', '아이폰과 맥북을 만드는 미국 기업'],
    ['엑스박스', '브랜드/IT', '마이크로소프트의 게임 콘솔'],
    ['엔비디아', '브랜드/IT', 'AI 반도체 그래픽카드의 강자'],
    ['챗지피티', '브랜드/IT', '대화형 AI 챗봇의 대표 이름'],
    ['스타벅스', '브랜드/IT', '초록 인어 로고의 커피 브랜드'],
    ['맥도날드', '브랜드/IT', '노란 M 로고의 햄버거 브랜드'],
    ['나이키', '브랜드/IT', '스우시 로고의 스포츠 브랜드'],
    ['아디다스', '브랜드/IT', '삼선 로고의 독일 스포츠 브랜드'],
    ['현대차', '브랜드/IT', '한국의 대표 자동차 회사'],
    ['테슬라', '브랜드/IT', '전기차로 유명한 일론 머스크의 회사'],
    ['포켓몬', '브랜드/IT', '피카츄가 나오는 게임·애니메이션'],

    /* ---------- 영화/드라마 ---------- */
    ['기생충', '영화/드라마', '봉준호 감독의 아카데미 작품상 수상작'],
    ['오징어게임', '영화/드라마', '무궁화 꽃이 피었습니다로 시작한 넷플릭스 열풍'],
    ['아바타', '영화/드라마', '판도라 행성과 파란 나비족의 영화'],
    ['타이타닉', '영화/드라마', '빙산에 부딪힌 배 위의 사랑 이야기'],
    ['해리포터', '영화/드라마', '마법 학교 호그와트에 다니는 소년'],
    ['어벤져스', '영화/드라마', '아이언맨과 토르가 모인 히어로 팀'],
    ['겨울왕국', '영화/드라마', '렛잇고로 유명한 엘사와 안나의 이야기'],
    ['인터스텔라', '영화/드라마', '블랙홀을 지나 인류의 새 집을 찾는 영화'],
    ['매트릭스', '영화/드라마', '빨간 약과 파란 약의 선택'],
    ['반지의제왕', '영화/드라마', '절대반지를 파괴하러 떠나는 원정대'],
    ['신과함께', '영화/드라마', '죽은 뒤 저승에서 재판을 받는 이야기'],
    ['극한직업', '영화/드라마', '치킨집으로 위장한 형사들의 코미디'],
    ['명량', '영화/드라마', '울돌목에서 12척으로 이긴 이순신의 해전'],
    ['무빙', '영화/드라마', '초능력 아이를 지키는 부모의 이야기'],
    ['미나리', '영화/드라마', '한국계 가족이 미국 농장에서 사는 이야기'],

    /* ---------- 스포츠 ---------- */
    ['축구', '스포츠', '발로 공을 차 골대에 넣는 운동'],
    ['야구', '스포츠', '방망이로 공을 치고 베이스를 도는 운동'],
    ['농구', '스포츠', '링에 공을 던져 넣는 코트 운동'],
    ['배구', '스포츠', '네트 너머로 공을 넘기는 운동'],
    ['골프', '스포츠', '골프채로 공을 쳐 홀에 넣는 운동'],
    ['테니스', '스포츠', '라켓으로 공을 주고받는 코트 운동'],
    ['배드민턴', '스포츠', '셔틀콕을 라켓으로 넘기는 운동'],
    ['탁구', '스포츠', '작은 공과 라켓, 탁자 위에서 하는 운동'],
    ['수영', '스포츠', '물속에서 팔과 다리로 나아가는 운동'],
    ['마라톤', '스포츠', '42.195km를 달리는 장거리 경기'],
    ['양궁', '스포츠', '활로 과녁을 맞히는 경기'],
    ['펜싱', '스포츠', '칼로 찌르고 베며 겨루는 경기'],

    /* ---------- 학교 ---------- */
    ['교과서', '학교', '수업 시간에 펴는 가장 두꺼운 책'],
    ['연필', '학교', '깎아서 쓰는 필기구, 틀리면 지우개가 필요해요'],
    ['지우개', '학교', '연필 자국을 지우는 말랑한 도구'],
    ['책상', '학교', '교실에서 앉아 공부하는 가구'],
    ['칠판', '학교', '선생님이 분필로 글씨를 쓰는 커다란 판'],
    ['시험', '학교', '공부한 걸 평가하는 시간, 점수가 나와요'],
    ['숙제', '학교', '집에 가서 해 오는 공부 과제'],
    ['방학', '학교', '수업을 쉬는 가장 기다려지는 기간'],
    ['졸업', '학교', '학교를 마치고 떠나는 날'],
    ['도서관', '학교', '조용히 책을 읽고 빌리는 곳'],

    /* ---------- 자연 ---------- */
    ['무지개', '자연', '비 온 뒤 하늘에 뜨는 일곱 빛깔 다리'],
    ['번개', '자연', '구름에서 번쩍이는 빛, 뒤이어 천둥이 쳐요'],
    ['눈사람', '자연', '눈을 굴려 만들고 당근 코를 붙이는 겨울 친구'],
    ['벚꽃', '자연', '봄에 만개하는 연분홍 꽃'],
    ['단풍', '자연', '가을에 빨갛고 노랗게 물드는 나뭇잎'],
    ['바다', '자연', '파도가 치는 넓은 물, 여름 휴가지'],
    ['별자리', '자연', '밤하늘 별들을 이어 만든 그림'],
    ['달빛', '자연', '달이 비추는 은은한 밤의 빛'],
    ['폭포', '자연', '절벽에서 떨어지는 커다란 물줄기'],
    ['오로라', '자연', '극지방 밤하늘을 물들이는 빛의 장막'],

    /* ---------- 일상 ---------- */
    ['우산', '일상', '비 오는 날 머리를 가려주는 도구'],
    ['안경', '일상', '눈앞에 쓰고 시력을 도와주는 도구'],
    ['시계', '일상', '시간을 알려주는 손목 위의 도구'],
    ['열쇠', '일상', '문을 열고 잠그는 작은 금속 도구'],
    ['가방', '일상', '책과 물건을 넣어 메고 다니는 주머니'],
    ['전화', '일상', '멀리 있는 사람과 이야기하는 기기'],
    ['컴퓨터', '일상', '키보드와 화면으로 일하는 전자 기기'],
    ['냉장고', '일상', '음식을 차갑게 보관하는 주방 가전'],
    ['세탁기', '일상', '빨래를 물로 돌려 빨아주는 가전'],
    ['칫솔', '일상', '이를 닦는 작은 솔'],

    /* ---------- 악기 ---------- */
    ['피아노', '악기', '흰 건반과 검은 건반을 누르는 악기'],
    ['기타', '악기', '줄을 뜯어 연주하는 어깨에 메는 악기'],
    ['바이올린', '악기', '활로 줄을 그어 연주하는 현악기'],
    ['드럼', '악기', '채로 두드려 박자를 만드는 악기'],
    ['첼로', '악기', '의자에 앉아 무릎 사이에 세우고 켜는 큰 현악기'],

    /* ---------- 탈것 ---------- */
    ['자전거', '탈것', '페달을 밟아 두 바퀴로 달리는 탈것'],
    ['자동차', '탈것', '엔진으로 네 바퀴를 굴려 달리는 탈것'],
    ['기차', '탈것', '철로 위를 달리는 긴 탈것'],
    ['비행기', '탈것', '하늘을 나는 탈것'],
    ['오토바이', '탈것', '두 바퀴와 엔진으로 달리는 탈것'],
    ['잠수함', '탈것', '물속을 다니는 배']
  ];

  function chosungOf(word) {
    var out = '';
    for (var i = 0; i < word.length; i++) {
      var code = word.charCodeAt(i) - 0xAC00;
      if (code >= 0 && code < 11172) out += CHO[Math.floor(code / 588)];
      else out += word.charAt(i);
    }
    return out;
  }

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  var CSS =
    '.cq-wrap{position:relative;flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:8px clamp(6px,1.6vw,14px) 8px}' +
    '.cq-stage{position:relative;flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center}' +
    '.cq-frame{position:relative;display:block;width:100%;max-width:460px;height:100%;max-height:780px;border-radius:18px;overflow:hidden;background:linear-gradient(180deg,#0a0e24,#05070f 55%,#12051f);box-shadow:0 0 0 1px rgba(201,167,255,.22),0 26px 64px -34px #000;transition:box-shadow .25s}' +
    '.cq-frame.is-fever{box-shadow:0 0 0 2px rgba(255,120,60,.85),0 0 26px rgba(255,120,60,.55),0 0 70px rgba(255,60,160,.4) inset,0 26px 64px -34px #000;animation:cqFeverGlow 1.1s ease-in-out infinite}' +
    '@keyframes cqFeverGlow{0%,100%{box-shadow:0 0 0 2px rgba(255,120,60,.75),0 0 20px rgba(255,120,60,.45),0 0 60px rgba(255,60,160,.28) inset,0 26px 64px -34px #000}50%{box-shadow:0 0 0 3px rgba(255,214,90,.95),0 0 34px rgba(255,120,60,.8),0 0 90px rgba(255,60,160,.5) inset,0 26px 64px -34px #000}}' +
    '.cq-hud{position:absolute;top:8px;left:8px;right:8px;display:flex;justify-content:space-between;gap:6px;z-index:3}' +
    '.cq-hud-col{display:flex;gap:5px;align-items:center;flex-wrap:wrap;min-width:0}' +
    '.cq-hud .gm-pill{background:rgba(6,10,20,.62);backdrop-filter:blur(6px);border-color:rgba(201,167,255,.3);font-size:10px;padding:3px 8px;font-variant-numeric:tabular-nums}' +
    '.cq-score{font-weight:900;color:#dffaff}' +
    '.cq-combo{color:#ffd166;border-color:rgba(255,209,102,.42)}' +
    '.cq-combo.is-hot{color:#ff9de2;border-color:rgba(255,157,226,.55);box-shadow:0 0 10px rgba(255,157,226,.35)}' +
    '.cq-fever{display:none;color:#fff;font-weight:900;letter-spacing:1px;background:linear-gradient(90deg,#ff7a3d,#ff2f8e);border-color:transparent;text-shadow:0 0 8px rgba(255,255,255,.8);animation:cqFeverBadge .7s ease-in-out infinite}' +
    '.cq-frame.is-fever .cq-fever{display:inline-block}' +
    '@keyframes cqFeverBadge{0%,100%{transform:scale(1)}50%{transform:scale(1.09)}}' +
    '.cq-pause{pointer-events:auto;cursor:pointer;min-width:30px;text-align:center}' +
    '.cq-body{position:absolute;inset:44px 0 0 0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px 14px 74px;gap:7px;overflow:hidden}' +
    '.cq-cat{font-size:11px;letter-spacing:2px;color:#c9a7ff;border:1px solid rgba(201,167,255,.4);border-radius:999px;padding:4px 12px;background:rgba(201,167,255,.08)}' +
    '.cq-cardwrap{position:relative;width:100%;display:flex;flex-direction:column;align-items:center;perspective:700px;padding:12px 8px 10px;border-radius:16px;background:linear-gradient(180deg,rgba(38,26,76,.5),rgba(10,14,34,.12));box-shadow:inset 0 0 0 1px rgba(201,167,255,.14)}' +
    '.cq-chosung{font-size:56px;font-weight:900;letter-spacing:9px;color:#fff;text-shadow:0 0 24px rgba(201,167,255,.9),0 0 60px rgba(34,230,255,.5);margin:0;padding-left:9px;line-height:1.18;transform-origin:50% 50%}' +
    '.cq-chosung.is-flip{animation:cqFlip .62s cubic-bezier(.3,.9,.3,1)}' +
    '@keyframes cqFlip{0%{transform:rotateY(0) scale(1);filter:brightness(1)}45%{transform:rotateY(96deg) scale(.92);filter:brightness(2.1)}55%{transform:rotateY(96deg) scale(.92);filter:brightness(2.1)}100%{transform:rotateY(0) scale(1);filter:brightness(1)}}' +
    '.cq-chosung.long{font-size:41px;letter-spacing:6px}' +
    '.cq-answerword{position:absolute;top:50%;left:0;right:0;transform:translateY(-50%);text-align:center;font-size:26px;font-weight:900;opacity:0;pointer-events:none;letter-spacing:2px}' +
    '.cq-answerword.ok{color:#5affc8;text-shadow:0 0 18px rgba(90,255,200,.9)}' +
    '.cq-answerword.bad{color:#ff7a9c;text-shadow:0 0 18px rgba(255,95,138,.9)}' +
    '.cq-answerword.show{animation:cqAnswerPop .95s ease-out}' +
    '@keyframes cqAnswerPop{0%{opacity:0;transform:translateY(-50%) scale(.6)}25%{opacity:1;transform:translateY(-50%) scale(1.1)}70%{opacity:1}100%{opacity:0;transform:translateY(-90%) scale(1)}}' +
    '.cq-clue{font-size:13.5px;line-height:1.55;color:#c6d4ee;text-align:center;min-height:44px;margin:4px 0 0}' +
    '.cq-hintline{font-size:12.5px;font-weight:700;color:#ffd166;min-height:18px;text-align:center}' +
    '.cq-timerbar{position:relative;width:100%;height:9px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden;transition:box-shadow .2s}' +
    '.cq-timerfill{height:100%;width:100%;border-radius:99px;background:linear-gradient(90deg,#22e6ff,#c9a7ff);will-change:width}' +
    '.cq-timerfill.is-low{background:linear-gradient(90deg,#ff5f8a,#ffd23f)}' +
    '.cq-timerbar.is-urgent{box-shadow:0 0 16px rgba(255,95,138,.75);animation:cqUrgent .46s ease-in-out infinite}' +
    '@keyframes cqUrgent{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.55)}}' +
    '.cq-time{font-size:11px;color:#9df3ff;font-variant-numeric:tabular-nums;transition:color .2s}' +
    '.cq-time.is-low{color:#ff8fb0;font-weight:900}' +
    '.cq-opts{width:100%;display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:1px}' +
    '.cq-opt{appearance:none;border:1px solid rgba(201,167,255,.35);background:rgba(10,16,34,.85);color:#fff;font-size:18px;font-weight:800;font-family:inherit;border-radius:14px;padding:18px 6px;min-height:70px;cursor:pointer;touch-action:manipulation;transition:transform .1s,box-shadow .15s,border-color .15s}' +
    '.cq-opt:active{transform:scale(.97)}' +
    '.cq-opt.is-correct{border-color:#5affc8;background:rgba(90,255,200,.18);box-shadow:0 0 16px rgba(90,255,200,.4)}' +
    '.cq-opt.is-wrong{border-color:#ff5f8a;background:rgba(255,95,138,.18);opacity:.55}' +
    '.cq-opt:disabled{cursor:default}' +
    '.cq-opt .cq-key{display:block;font-size:10px;color:#9df3ff;opacity:.8;margin-bottom:3px}' +
    '.cq-foot{position:absolute;left:14px;right:14px;bottom:12px;display:flex;gap:8px}' +
    '.cq-hintbtn{flex:1;appearance:none;border:1px solid rgba(255,209,102,.45);background:rgba(255,209,102,.1);color:#ffd166;font-size:13px;font-weight:800;font-family:inherit;border-radius:12px;padding:10px 8px;cursor:pointer}' +
    '.cq-hintbtn:disabled{opacity:.35;cursor:default}' +
    '.cq-skipbtn{flex:1;appearance:none;border:1px solid rgba(157,243,255,.35);background:rgba(34,230,255,.08);color:#9df3ff;font-size:13px;font-weight:800;font-family:inherit;border-radius:12px;padding:10px 8px;cursor:pointer}' +
    '.cq-banner{position:absolute;top:31%;left:0;right:0;text-align:center;font-size:24px;font-weight:900;color:#fff;text-shadow:0 0 18px rgba(201,167,255,.9),0 2px 0 rgba(0,0,0,.4);opacity:0;pointer-events:none;z-index:4}' +
    '.cq-banner.show{animation:cqBanner .9s ease-out}' +
    '@keyframes cqBanner{0%{opacity:0;transform:scale(.7)}18%{opacity:1;transform:scale(1.06)}32%{transform:scale(1)}75%{opacity:1}100%{opacity:0;transform:scale(1)}}' +
    '.cq-comboline{position:absolute;top:44%;left:0;right:0;text-align:center;font-size:18px;font-weight:900;opacity:0;pointer-events:none;z-index:4;letter-spacing:1px}' +
    '.cq-comboline.show{animation:cqComboPop .85s ease-out}' +
    '@keyframes cqComboPop{0%{opacity:0;transform:translateY(10px) scale(.7)}22%{opacity:1;transform:translateY(-4px) scale(1.12)}55%{opacity:1;transform:translateY(-12px) scale(1)}100%{opacity:0;transform:translateY(-34px) scale(.95)}}' +
    '.cq-fx{position:absolute;inset:0;pointer-events:none;z-index:5;overflow:hidden}' +
    '.cq-spark{position:absolute;width:7px;height:7px;border-radius:50%;opacity:0;animation:cqSpark .72s ease-out forwards}' +
    '@keyframes cqSpark{0%{opacity:1;transform:translate(0,0) scale(1)}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(.2)}}' +
    '.cq-ring{position:absolute;border-radius:50%;border:2px solid #fff;opacity:0;transform:translate(-50%,-50%);animation:cqRing .55s ease-out forwards}' +
    '@keyframes cqRing{0%{opacity:.85;width:20px;height:20px}100%{opacity:0;width:190px;height:190px}}' +
    '.cq-ready{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,5,12,.6);backdrop-filter:blur(2px);z-index:6;padding:14px}' + '.cq-ready[hidden]{display:none}' +
    '.cq-ready-card{width:min(92%,344px);text-align:center;background:linear-gradient(180deg,rgba(10,16,34,.96),rgba(6,8,20,.96));border:1px solid rgba(201,167,255,.35);border-radius:18px;padding:16px 16px 14px;box-shadow:0 18px 44px -18px #000}' +
    '.cq-ready-ico{font-size:32px;display:block;margin-bottom:4px}' +
    '.cq-ready-card h4{margin:0 0 7px;font-size:19px;color:#fff}' +
    '.cq-ready-card h4 em{display:block;font-size:10px;font-style:normal;letter-spacing:3px;color:#c9a7ff;margin-top:3px}' +
    '.cq-ready-card p{margin:0 0 9px;font-size:12px;line-height:1.62;color:#c6d4ee}' +
    '.cq-ready-card p b{color:#fff}' +
    '.cq-ready-keys{display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin-bottom:11px}' +
    '.cq-ready-keys span{font-size:10.5px;color:#c9a7ff;background:rgba(201,167,255,.1);border:1px solid rgba(201,167,255,.25);border-radius:999px;padding:3px 8px}' +
    '.cq-start{width:100%}' +
    '.cq-tips{font-size:10.5px;color:rgba(223,234,255,.6);text-align:center;margin:0}';

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    var styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    root.innerHTML =
      '<div class="cq-wrap">' +
        '<div class="cq-stage" id="cqStage">' +
          '<div class="cq-frame" id="cqFrame">' +
            '<div class="cq-hud">' +
              '<div class="cq-hud-col">' +
                '<span class="gm-pill cq-score" id="cqScore">0점</span>' +
                '<span class="gm-pill cq-combo" id="cqCombo">COMBO ×1.0</span>' +
                '<span class="gm-pill cq-fever" id="cqFever">🔥 FEVER ×2</span>' +
              '</div>' +
              '<div class="cq-hud-col">' +
                '<span class="gm-pill" id="cqQ">1/10</span>' +
                '<span class="gm-pill cq-pause" id="cqPause" role="button" aria-label="일시정지">⏸</span>' +
              '</div>' +
            '</div>' +
            '<div class="cq-body">' +
              '<span class="cq-cat" id="cqCat">카테고리</span>' +
              '<div class="cq-cardwrap">' +
                '<div class="cq-chosung" id="cqChosung">ㄱㄴ</div>' +
                '<div class="cq-answerword" id="cqAnswerWord"></div>' +
              '</div>' +
              '<p class="cq-clue" id="cqClue">문제를 준비하는 중…</p>' +
              '<div class="cq-hintline" id="cqHintLine"></div>' +
              '<div class="cq-timerbar" id="cqTimerBar"><div class="cq-timerfill" id="cqTimerFill"></div></div>' +
              '<span class="cq-time" id="cqTime">12.0초</span>' +
              '<div class="cq-opts" id="cqOpts"></div>' +
              '<div class="cq-foot">' +
                '<button class="cq-hintbtn" id="cqHintBtn" type="button">💡 힌트 보기 (3)</button>' +
                '<button class="cq-skipbtn" id="cqSkipBtn" type="button">⏭ 다음 문제</button>' +
              '</div>' +
            '</div>' +
            '<div class="cq-banner" id="cqBanner"></div>' +
            '<div class="cq-comboline" id="cqComboLine"></div>' +
            '<div class="cq-fx" id="cqFx"></div>' +
            '<div class="cq-ready" id="cqReady">' +
              '<div class="cq-ready-card">' +
                '<span class="cq-ready-ico">🔤</span>' +
                '<h4>네온 초성 퀴즈<em>CHOSUNG QUIZ · v3.6</em></h4>' +
                '<p>초성만 보고 <b>단어</b>를 맞혀요.<br>' +
                '한 게임 <b>10문제</b>, 문제당 <b>12초</b>!<br>' +
                '빨리 맞힐수록 시간 보너스, 연속 정답은 <b>콤보 배수 최대 ×3.0</b>.<br>' +
                '<b>3연속 정답 → 🔥 FEVER TIME</b>, 점수가 <b>2배</b>!</p>' +
                '<div class="cq-ready-keys"><span>문제 은행 160+</span><span>1~4번 키로 답</span><span>🔥 FEVER ×2</span></div>' +
                '<button class="gm-btn gm-btn-primary cq-start" id="cqStart" type="button">▶ 퀴즈 시작</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<p class="cq-tips">정답 +100 · 시간 보너스 최대 +50 · 힌트 3개 · 최고 기록은 포털에 저장돼요</p>' +
      '</div>';

    var frameEl = root.querySelector('#cqFrame');
    var elScore = root.querySelector('#cqScore');
    var elCombo = root.querySelector('#cqCombo');
    var elQ = root.querySelector('#cqQ');
    var elPause = root.querySelector('#cqPause');
    var elCat = root.querySelector('#cqCat');
    var elChosung = root.querySelector('#cqChosung');
    var elAnswerWord = root.querySelector('#cqAnswerWord');
    var elClue = root.querySelector('#cqClue');
    var elHintLine = root.querySelector('#cqHintLine');
    var elTimerBar = root.querySelector('#cqTimerBar');
    var elTimerFill = root.querySelector('#cqTimerFill');
    var elTime = root.querySelector('#cqTime');
    var elOpts = root.querySelector('#cqOpts');
    var elHintBtn = root.querySelector('#cqHintBtn');
    var elSkipBtn = root.querySelector('#cqSkipBtn');
    var elBanner = root.querySelector('#cqBanner');
    var elComboLine = root.querySelector('#cqComboLine');
    var elFx = root.querySelector('#cqFx');
    var elReady = root.querySelector('#cqReady');

    var G = {
      phase: 'ready',        // ready | run | over
      paused: false,
      score: 0, combo: 0, maxCombo: 0, mult: 1,
      correct: 0, qIndex: 0, hintsLeft: 3, hintUsedQ: false,
      timeLeft: Q_TIME, answered: false, fever: false, feverHits: 0
    };
    var deck = [], current = null, options = [], correctIdx = -1;
    var alive = true, raf = 0, lastTs = 0, bannerTimer = 0, nextTimer = 0, overEl = null;
    var barShown = 1;            // 타임 바 표시값(부드러운 감속용)

    function coinReward(score) {
      return Math.min(40, G.correct * 5 + Math.floor(G.maxCombo / 5) * 5);
    }

    function updateHud() {
      elScore.textContent = U.num(G.score) + '점';
      elCombo.textContent = 'COMBO ×' + G.mult.toFixed(1);
      elCombo.classList.toggle('is-hot', G.combo >= 5);
      elQ.textContent = Math.min(G.qIndex + 1, Q_PER_GAME) + '/' + Q_PER_GAME;
      elHintBtn.textContent = '💡 힌트 보기 (' + G.hintsLeft + ')';
      elHintBtn.disabled = G.phase !== 'run' || G.answered || G.hintUsedQ || G.hintsLeft <= 0;
      elSkipBtn.disabled = G.phase !== 'run';
      frameEl.classList.toggle('is-fever', G.fever && G.phase === 'run');
    }

    function showBanner(text) {
      elBanner.textContent = text;
      elBanner.classList.remove('show');
      void elBanner.offsetWidth;
      elBanner.classList.add('show');
    }

    function showCombo(text, col) {
      elComboLine.textContent = text;
      elComboLine.style.color = col || '#ffd166';
      elComboLine.classList.remove('show');
      void elComboLine.offsetWidth;
      elComboLine.classList.add('show');
    }

    function sparks(col, n) {
      var r = frameEl.getBoundingClientRect();
      var cx = r.width / 2, cy = r.height * 0.33;
      for (var i = 0; i < n; i++) {
        var s = document.createElement('span');
        s.className = 'cq-spark';
        var a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 120;
        s.style.left = (cx - 4 + (Math.random() - 0.5) * 90) + 'px';
        s.style.top = (cy - 4 + (Math.random() - 0.5) * 40) + 'px';
        s.style.background = col;
        s.style.boxShadow = '0 0 10px ' + col;
        s.style.setProperty('--dx', (Math.cos(a) * d).toFixed(1) + 'px');
        s.style.setProperty('--dy', (Math.sin(a) * d - 20).toFixed(1) + 'px');
        elFx.appendChild(s);
        (function (node) { window.setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 760); })(s);
      }
      var ring = document.createElement('span');
      ring.className = 'cq-ring';
      ring.style.left = cx + 'px'; ring.style.top = cy + 'px';
      ring.style.borderColor = col;
      ring.style.boxShadow = '0 0 18px ' + col;
      elFx.appendChild(ring);
      window.setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 620);
    }

    function flipCard() {
      elChosung.classList.remove('is-flip');
      void elChosung.offsetWidth;
      elChosung.classList.add('is-flip');
    }

    function showAnswerWord(text, ok) {
      elAnswerWord.textContent = text;
      elAnswerWord.className = 'cq-answerword ' + (ok ? 'ok' : 'bad');
      void elAnswerWord.offsetWidth;
      elAnswerWord.classList.add('show');
    }

    function pickQuestion() {
      var entry = deck[G.qIndex];
      current = { word: entry[0], cat: entry[1], clue: entry[2], chosung: chosungOf(entry[0]) };
      // 보기: 같은 카테고리 우선, 초성이 정답과 겹치지 않는 단어만
      var pool = shuffle(BANK.filter(function (b) {
        return b[0] !== current.word && chosungOf(b[0]) !== current.chosung;
      }));
      var sameCat = pool.filter(function (b) { return b[1] === current.cat; });
      var others = pool.filter(function (b) { return b[1] !== current.cat; });
      var picks = sameCat.slice(0, 3);
      var i = 0;
      while (picks.length < 3 && i < others.length) { picks.push(others[i]); i++; }
      options = shuffle([current.word].concat(picks.map(function (b) { return b[0]; })));
      correctIdx = options.indexOf(current.word);
    }

    function renderQuestion() {
      G.answered = false;
      G.hintUsedQ = false;
      G.timeLeft = Q_TIME;
      barShown = 1;
      pickQuestion();
      elCat.textContent = current.cat;
      elChosung.textContent = current.chosung;
      elChosung.className = 'cq-chosung' + (current.chosung.length >= 5 ? ' long' : '');
      elAnswerWord.className = 'cq-answerword';
      elClue.textContent = current.clue;
      elHintLine.textContent = '';
      elOpts.innerHTML = '';
      options.forEach(function (word, idx) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'cq-opt';
        b.dataset.idx = idx;
        b.innerHTML = '<span class="cq-key">' + (idx + 1) + '번</span>' + word;
        elOpts.appendChild(b);
      });
      updateHud();
      updateTimerUi(1);
    }

    // v3.6: 매 프레임 호출 — CSS transition 없이 부드러운 60fps 감속
    function updateTimerUi(dt) {
      var frac = Math.max(0, G.timeLeft / Q_TIME);
      var k = dt ? Math.min(1, dt * 16) : 1;
      barShown += (frac - barShown) * k;
      if (Math.abs(barShown - frac) < 0.002) barShown = frac;
      elTimerFill.style.width = (Math.max(0, barShown) * 100).toFixed(2) + '%';
      var low = G.timeLeft <= 3;
      elTimerFill.classList.toggle('is-low', low);
      elTimerBar.classList.toggle('is-urgent', low && G.phase === 'run' && !G.paused && !G.answered);
      elTime.classList.toggle('is-low', low);
      elTime.textContent = Math.max(0, G.timeLeft).toFixed(1) + '초';
    }

    function lockOptions() {
      var btns = elOpts.querySelectorAll('.cq-opt');
      for (var i = 0; i < btns.length; i++) btns[i].disabled = true;
    }

    function markOptions() {
      var btns = elOpts.querySelectorAll('.cq-opt');
      for (var i = 0; i < btns.length; i++) {
        if (i === correctIdx) btns[i].classList.add('is-correct');
      }
    }

    function onOptsClick(e) {
      var b = e.target && e.target.closest ? e.target.closest('.cq-opt') : null;
      if (!b || b.disabled) return;
      answer(+b.dataset.idx);
    }

    function answer(idx) {
      if (G.phase !== 'run' || G.answered || G.paused) return;
      G.answered = true;
      lockOptions();
      elTimerBar.classList.remove('is-urgent');
      if (idx === correctIdx) {
        G.combo += 1;
        if (G.combo > G.maxCombo) G.maxCombo = G.combo;
        G.mult = 1 + Math.min(G.combo, MAX_COMBO_BONUS) * 0.1;
        var wasFever = G.fever;
        G.fever = G.combo >= FEVER_STREAK;
        var timeBonus = Math.round((G.timeLeft / Q_TIME) * 50);
        var gain = Math.round((100 + timeBonus) * G.mult * (G.fever ? 2 : 1));
        G.score += gain;
        G.correct += 1;
        if (G.fever) G.feverHits += 1;
        markOptions();
        flipCard();
        showAnswerWord(current.word, true);
        sparks('#5affc8', G.fever ? 20 : 12);
        showBanner('정답! +' + gain + (G.fever ? ' ×2' : ''));
        if (G.fever && !wasFever) {
          showCombo('🔥 FEVER TIME! 점수 2배', '#ff9a5f');
          api.sfx.fever();
        } else if (G.combo > 0 && G.combo % 5 === 0) {
          api.sfx.combo(Math.min(8, G.combo));
          showCombo('🔥 ' + G.combo + ' COMBO ×' + G.mult.toFixed(1), '#ffd166');
        } else {
          api.sfx.coin();
        }
      } else {
        var brokeFever = G.fever;
        G.combo = 0;
        G.mult = 1;
        G.fever = false;
        markOptions();
        flipCard();
        showAnswerWord(current.word, false);
        sparks('#ff5f8a', 10);
        if (idx >= 0) {
          var btns = elOpts.querySelectorAll('.cq-opt');
          if (btns[idx]) btns[idx].classList.add('is-wrong');
        }
        showBanner(idx < 0 ? '시간 초과!' : '아쉬워요!');
        if (brokeFever) showCombo('FEVER 종료', '#ff8fb0');
        api.sfx.lose();
      }
      updateHud();
      if (nextTimer) window.clearTimeout(nextTimer);
      nextTimer = window.setTimeout(nextQuestion, 1350);
    }

    function useHint() {
      if (G.phase !== 'run' || G.answered || G.paused) return false;
      if (G.hintsLeft <= 0 || G.hintUsedQ) return false;
      G.hintsLeft -= 1;
      G.hintUsedQ = true;
      elHintLine.textContent = '첫 글자: ' + current.word.charAt(0) + ' · ' + current.word.length + '글자 단어';
      api.sfx.tap();
      updateHud();
      return true;
    }

    function nextQuestion() {
      // v3.5: 일시정지 중에는 다음 문제·결과창으로 넘어가지 않는다 (200ms 뒤 재확인)
      if (G.paused) { nextTimer = window.setTimeout(nextQuestion, 200); return; }
      if (G.phase !== 'run') return;
      G.qIndex += 1;
      if (G.qIndex >= Q_PER_GAME) { gameOver(); return; }
      renderQuestion();
    }

    function gameOver() {
      if (G.phase !== 'run') return;
      G.phase = 'over';
      G.fever = false;
      frameEl.classList.remove('is-fever');
      var reward = coinReward(G.score);
      var isBest = api.setBest(G.score);
      if (reward) api.addCoins(reward, '네온 초성 퀴즈 점수');
      api.sfx.lose();
      updateHud();
      var ov = document.createElement('div');
      overEl = ov;
      ov.className = 'gm-overlay';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + (isBest ? '👑' : '🔤') + '</span>' +
          '<h3 class="gm-result-title">' + (isBest ? '최고 기록!' : '퀴즈 종료!') + '</h3>' +
          '<p class="gm-result-sub">' + (isBest ? '🎉 최고 점수를 새로 썼어요!' : '10문제 다 풀었어요. 초성 감각이 늘고 있어요') + '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>점수</small><b>' + U.num(G.score) + '</b></div>' +
            '<div class="gm-result-cell"><small>정답</small><b>' + G.correct + '/10</b></div>' +
            '<div class="gm-result-cell"><small>최대 콤보</small><b>' + U.num(G.maxCombo) + '</b></div>' +
          '</div>' +
          '<p class="gm-result-sub" style="margin:-4px 0 12px;font-size:11px">' +
            '🔥 FEVER ' + G.feverHits + '문제 · 최고 기록 ' + U.num(api.getBest()) + '점' + (reward ? ' · 코인 +' + reward : '') +
          '</p>' +
          '<div style="display:flex;gap:8px">' +
            '<button class="gm-btn gm-btn-primary" id="cqAgain" type="button" style="flex:1">↻ 다시 하기</button>' +
            '<button class="gm-btn" id="cqBack" type="button" style="flex:1">← 포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(ov);
      function onAgain() {
        if (overEl && overEl.parentNode) overEl.parentNode.removeChild(overEl);
        overEl = null;
        startGame();
      }
      function onBack() { api.back(); }
      ov.querySelector('#cqAgain').addEventListener('click', onAgain);
      ov.querySelector('#cqBack').addEventListener('click', onBack);
    }

    function startGame() {
      if (nextTimer) { window.clearTimeout(nextTimer); nextTimer = 0; }
      deck = shuffle(BANK.slice()).slice(0, Q_PER_GAME);
      G.phase = 'run';
      G.paused = false;
      G.score = 0; G.combo = 0; G.maxCombo = 0; G.mult = 1;
      G.correct = 0; G.qIndex = 0; G.hintsLeft = 3;
      G.fever = false; G.feverHits = 0;
      elReady.hidden = true;
      elPause.textContent = '⏸';
      elFx.innerHTML = '';
      renderQuestion();
      api.addPlay();
      api.sfx.unlock();
      api.sfx.power();
      lastTs = 0;
    }

    function togglePause() {
      if (G.phase !== 'run') return;
      G.paused = !G.paused;
      elPause.textContent = G.paused ? '▶' : '⏸';
      elTimerBar.classList.remove('is-urgent');
      api.sfx.click();
      lastTs = 0;
    }

    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (!lastTs) lastTs = ts;
      var dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;
      if (G.phase === 'run' && !G.paused && !G.answered) {
        G.timeLeft -= dt;
        if (G.timeLeft <= 0) {
          G.timeLeft = 0;
          updateTimerUi(dt);
          answer(-1);
        } else {
          updateTimerUi(dt);
        }
      } else if (G.paused && G.phase === 'run') {
        updateTimerUi(dt);
      }
    }

    function isTyping() {
      var a = document.activeElement;
      return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable);
    }
    function onKeyDown(e) {
      if (isTyping()) return;
      if (G.phase === 'ready' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault(); startGame(); return;
      }
      if (G.phase !== 'run') return;
      if (e.code === 'KeyH') { useHint(); return; }
      if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
      var n = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3,
                Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 }[e.code];
      if (n !== undefined) { e.preventDefault(); answer(n); }
    }

    function onVis() {
      if (document.hidden && G.phase === 'run') { G.paused = true; elPause.textContent = '▶'; }
    }

    function onStartClick() { startGame(); }
    function onHintClick() { useHint(); }
    function onSkipClick() {
      if (G.phase !== 'run' || G.answered || G.paused) return;
      G.answered = true;
      lockOptions();
      markOptions();
      G.combo = 0; G.mult = 1;
      if (G.fever) { G.fever = false; frameEl.classList.remove('is-fever'); }
      flipCard();
      showAnswerWord(current.word, false);
      showBanner('정답은 ' + current.word);
      api.sfx.click();
      updateHud();
      if (nextTimer) window.clearTimeout(nextTimer);
      nextTimer = window.setTimeout(nextQuestion, 1350);
    }
    function onPauseClick() { togglePause(); }
    root.querySelector('#cqStart').addEventListener('click', onStartClick);
    elHintBtn.addEventListener('click', onHintClick);
    elSkipBtn.addEventListener('click', onSkipClick);
    elPause.addEventListener('click', onPauseClick);
    elOpts.addEventListener('click', onOptsClick);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVis);

    // 초기 화면: 보기만 미리 채워 둠 (시작 전에는 답 불가)
    deck = shuffle(BANK.slice()).slice(0, Q_PER_GAME);
    renderQuestion();
    G.phase = 'ready';
    elReady.hidden = false;
    updateHud();
    raf = requestAnimationFrame(loop);

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        if (nextTimer) window.clearTimeout(nextTimer);
        if (bannerTimer) window.clearTimeout(bannerTimer);
        if (overEl) { overEl.remove(); overEl = null; }
        root.querySelector('#cqStart').removeEventListener('click', onStartClick);
        elHintBtn.removeEventListener('click', onHintClick);
        elSkipBtn.removeEventListener('click', onSkipClick);
        elPause.removeEventListener('click', onPauseClick);
        elOpts.removeEventListener('click', onOptsClick);
        window.removeEventListener('keydown', onKeyDown);
        document.removeEventListener('visibilitychange', onVis);
        if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
      },
      pause: function () { if (G.phase === 'run') { G.paused = true; elPause.textContent = '▶'; } },
      resize: function () {},
      __qa: {
        state: function () {
          return {
            phase: G.phase, paused: G.paused, score: G.score,
            combo: G.combo, maxCombo: G.maxCombo, mult: G.mult,
            correct: G.correct, qIndex: G.qIndex, hintsLeft: G.hintsLeft,
            timeLeft: +G.timeLeft.toFixed(2), answered: G.answered,
            fever: G.fever, feverHits: G.feverHits,
            chosung: current ? current.chosung : null,
            word: current ? current.word : null,
            cat: current ? current.cat : null,
            options: options.slice(), correctIdx: correctIdx,
            bankSize: BANK.length,
            coins: GL.state.coins, best: api.getBest(),
            readyVisible: !elReady.hidden,
            readyShown: getComputedStyle(elReady).display !== 'none',
            overlay: !!frameEl.querySelector('.gm-overlay'),
            barWidth: elTimerFill.style.width,
            urgent: elTimerBar.classList.contains('is-urgent'),
            feverClass: frameEl.classList.contains('is-fever'),
            overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
          };
        },
        start: startGame,
        answer: answer,
        useHint: useHint,
        setTime: function (t) { G.timeLeft = t; updateTimerUi(1); },
        forceOver: function () { G.qIndex = Q_PER_GAME - 1; G.answered = false; nextQuestion(); },
        isOver: function () { return G.phase === 'over'; },
        bankStats: function () {
          var cats = {}, dup = [], bad = [];
          var seen = {};
          for (var i = 0; i < BANK.length; i++) {
            var w = BANK[i][0], c = BANK[i][1];
            cats[c] = (cats[c] || 0) + 1;
            if (seen[w]) dup.push(w);
            seen[w] = true;
            if (w.length < 2) bad.push(w + ':too-short');
            if (w.length > 5) bad.push(w + ':too-long');
            if (chosungOf(w).length !== w.length) bad.push(w + ':chosung-len');
          }
          return { size: BANK.length, cats: cats, dup: dup, bad: bad };
        },
        checkBank: function () {
          var bad = [];
          for (var i = 0; i < BANK.length; i++) {
            if (BANK[i][0].length < 2) bad.push(BANK[i][0] + ':too-short');
            if (chosungOf(BANK[i][0]).length !== BANK[i][0].length) bad.push(BANK[i][0] + ':chosung-len');
          }
          var seen = {};
          for (var j = 0; j < BANK.length; j++) {
            if (seen[BANK[j][0]]) bad.push(BANK[j][0] + ':dup');
            seen[BANK[j][0]] = true;
          }
          return { size: BANK.length, bad: bad };
        }
      }
    };
  }

  /* ============================================================
     카드 프리뷰
     ============================================================ */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a0e24');
    g.addColorStop(0.6, '#05070f');
    g.addColorStop(1, '#12051f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#dfeaff';
    for (var i = 0; i < 18; i++) {
      var bx = ((i * 47.3) % 100) / 100 * w;
      var by = ((i * 83.7) % 100) / 100 * h;
      ctx.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin(t / 700 + i));
      ctx.fillRect(bx, by, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;

    // 큰 초성 글자들
    var letters = ['ㄱ', 'ㅇ', 'ㅈ', 'ㅊ'];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var k = 0; k < letters.length; k++) {
      var px = w * (0.22 + k * 0.19);
      var py = h * 0.38 + Math.sin(t / 500 + k * 1.7) * 6;
      ctx.font = '900 ' + Math.round(w * 0.16) + 'px sans-serif';
      ctx.fillStyle = ['#c9a7ff', '#22e6ff', '#ffd166', '#ff9de2'][k];
      ctx.globalAlpha = 0.9;
      ctx.fillText(letters[k], px, py);
    }
    ctx.globalAlpha = 1;

    // 보기 버튼 4개 스케치
    for (var b = 0; b < 4; b++) {
      var bx2 = w * (0.12 + (b % 2) * 0.42);
      var by2 = h * (0.56 + Math.floor(b / 2) * 0.13);
      ctx.fillStyle = b === 0 ? 'rgba(90,255,200,.25)' : 'rgba(201,167,255,.12)';
      ctx.strokeStyle = b === 0 ? '#5affc8' : 'rgba(201,167,255,.5)';
      ctx.lineWidth = 1.4;
      var bw = w * 0.34, bh = h * 0.09;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx2, by2, bw, bh, 8);
      else ctx.rect(bx2, by2, bw, bh);
      ctx.fill(); ctx.stroke();
    }

    // FEVER 네온 보더
    var fv = 0.35 + 0.35 * Math.abs(Math.sin(t / 420));
    ctx.globalAlpha = fv;
    ctx.strokeStyle = '#ff7a3d';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  GL.register({
    id: 'chosung-quiz',
    title: '네온 초성 퀴즈',
    icon: '🔤',
    genre: 'puzzle',
    accent: '#c9a7ff',
    desc: '두뇌 퀴즈. 초성만 보고 단어를 맞히는 10문제 — 문제 은행 160+ (사자성어·상식·영화·브랜드), 3연속 정답 🔥 FEVER 2배.',
    keywords: '초성 퀴즈 단어 맞히기 두뇌 퍼즐 힌트 타이머 피버 사자성어 상식 chosung quiz word brain puzzle fever',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
