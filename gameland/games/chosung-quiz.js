/* ============================================================
   🔤 네온 초성 퀴즈: 두뇌 퀴즈 — GameLand 모듈 (v1.0)
   ------------------------------------------------------------
   • 초성만 보고 단어를 맞히는 퀴즈. 한 게임 10문제, 문제당 12초
   • 정답 +100점 + 시간 보너스(최대 +50), 연속 정답 콤보 배수 최대 ×3.0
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
  var TAU = Math.PI * 2;
  var Q_PER_GAME = 10;
  var Q_TIME = 12;                  // 문제당 제한 시간(초)
  var MAX_COMBO_BONUS = 20;         // 콤보 배수 상한 카운트

  var CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

  // [단어, 카테고리, 힌트 문장] — 54개
  var BANK = [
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
    ['김치', '음식', '배추를 삭혀 만든 한국 대표 반찬'],
    ['떡볶이', '음식', '매콤달콤한 소스에 떡을 볶은 간식'],
    ['라면', '음식', '끓는 물에 3분, 면을 말아 먹는 음식'],
    ['치킨', '음식', '바삭하게 튀긴 닭고기, 맥주와 단짝'],
    ['피자', '음식', '도우 위에 치즈와 토핑을 올린 이탈리아 음식'],
    ['김밥', '음식', '김에 밥과 속재료를 돌돌 만 소풍 단골'],
    ['초콜릿', '음식', '카카오로 만든 달콤한 간식, 발렌타인데이 선물'],
    ['아이스크림', '음식', '차가워서 여름에 찾는 달콤한 디저트'],
    ['햄버거', '음식', '빵 사이에 패티를 넣은 패스트푸드'],
    ['삼겹살', '음식', '불판에 구워 상추에 싸 먹는 고기'],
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
    ['무지개', '자연', '비 온 뒤 하늘에 뜨는 일곱 빛깔 다리'],
    ['번개', '자연', '구름에서 번쩍이는 빛, 뒤이어 천둥이 쳐요'],
    ['눈사람', '자연', '눈을 굴려 만들고 당근 코를 붙이는 겨울 친구'],
    ['벚꽃', '자연', '봄에 만개하는 연분홍 꽃'],
    ['단풍', '자연', '가을에 빨갛고 노랗게 물드는 나뭇잎'],
    ['바다', '자연', '파도가 치는 넓은 물, 여름 휴가지'],
    ['별자리', '자연', '밤하늘 별들을 이어 만든 그림'],
    ['달빛', '자연', '달이 비추는 은은한 밤의 빛'],
    ['폭포', '자연', '절벽에서 떨어지는 커다란 물줄기'],
    ['축구', '스포츠', '발로 공을 차 골대에 넣는 운동'],
    ['야구', '스포츠', '방망이로 공을 치고 베이스를 도는 운동'],
    ['농구', '스포츠', '링에 공을 던져 넣는 코트 운동'],
    ['피아노', '악기', '흰 건반과 검은 건반을 누르는 악기'],
    ['기타', '악기', '줄을 뜯어 연주하는 어깨에 메는 악기'],
    ['자전거', '탈것', '페달을 밟아 두 바퀴로 달리는 탈것'],
    ['우산', '일상', '비 오는 날 머리를 가려주는 도구'],
    ['안경', '일상', '눈앞에 쓰고 시력을 도와주는 도구'],
    ['시계', '일상', '시간을 알려주는 손목 위의 도구'],
    ['열쇠', '일상', '문을 열고 잠그는 작은 금속 도구'],
    ['가방', '일상', '책과 물건을 넣어 메고 다니는 주머니'],
    ['전화', '일상', '멀리 있는 사람과 이야기하는 기기'],
    ['컴퓨터', '일상', '키보드와 화면으로 일하는 전자 기기']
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
    '.cq-frame{position:relative;display:block;width:100%;max-width:460px;height:100%;max-height:780px;border-radius:18px;overflow:hidden;background:linear-gradient(180deg,#0a0e24,#05070f 55%,#12051f);box-shadow:0 0 0 1px rgba(201,167,255,.22),0 26px 64px -34px #000}' +
    '.cq-hud{position:absolute;top:8px;left:8px;right:8px;display:flex;justify-content:space-between;gap:6px;z-index:3}' +
    '.cq-hud-col{display:flex;gap:5px;align-items:center;flex-wrap:wrap;min-width:0}' +
    '.cq-hud .gm-pill{background:rgba(6,10,20,.62);backdrop-filter:blur(6px);border-color:rgba(201,167,255,.3);font-size:10px;padding:3px 8px;font-variant-numeric:tabular-nums}' +
    '.cq-score{font-weight:900;color:#dffaff}' +
    '.cq-combo{color:#ffd166;border-color:rgba(255,209,102,.42)}' +
    '.cq-combo.is-hot{color:#ff9de2;border-color:rgba(255,157,226,.55);box-shadow:0 0 10px rgba(255,157,226,.35)}' +
    '.cq-pause{pointer-events:auto;cursor:pointer;min-width:30px;text-align:center}' +
    '.cq-body{position:absolute;inset:44px 0 0 0;display:flex;flex-direction:column;align-items:center;padding:10px 16px 16px;gap:10px;overflow:hidden}' +
    '.cq-cat{font-size:11px;letter-spacing:2px;color:#c9a7ff;border:1px solid rgba(201,167,255,.4);border-radius:999px;padding:4px 12px;background:rgba(201,167,255,.08)}' +
    '.cq-chosung{font-size:52px;font-weight:900;letter-spacing:10px;color:#fff;text-shadow:0 0 24px rgba(201,167,255,.9),0 0 60px rgba(34,230,255,.5);margin:6px 0 0;padding-left:10px}' +
    '.cq-clue{font-size:13px;line-height:1.6;color:#c6d4ee;text-align:center;min-height:42px}' +
    '.cq-hintline{font-size:13px;font-weight:700;color:#ffd166;min-height:20px;text-align:center}' +
    '.cq-timerbar{width:100%;height:8px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}' +
    '.cq-timerfill{height:100%;width:100%;border-radius:99px;background:linear-gradient(90deg,#22e6ff,#c9a7ff);transition:width .1s linear}' +
    '.cq-timerfill.is-low{background:linear-gradient(90deg,#ff5f8a,#ffd23f)}' +
    '.cq-time{font-size:11px;color:#9df3ff;font-variant-numeric:tabular-nums}' +
    '.cq-opts{width:100%;display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:2px}' +
    '.cq-opt{appearance:none;border:1px solid rgba(201,167,255,.35);background:rgba(10,16,34,.85);color:#fff;font-size:17px;font-weight:800;font-family:inherit;border-radius:14px;padding:16px 8px;min-height:64px;cursor:pointer;touch-action:manipulation}' +
    '.cq-opt:active{transform:scale(.97)}' +
    '.cq-opt.is-correct{border-color:#5affc8;background:rgba(90,255,200,.18);box-shadow:0 0 16px rgba(90,255,200,.4)}' +
    '.cq-opt.is-wrong{border-color:#ff5f8a;background:rgba(255,95,138,.18);opacity:.55}' +
    '.cq-opt:disabled{cursor:default}' +
    '.cq-opt .cq-key{display:block;font-size:10px;color:#9df3ff;opacity:.8;margin-bottom:3px}' +
    '.cq-foot{width:100%;display:flex;gap:8px;margin-top:auto}' +
    '.cq-hintbtn{flex:1;appearance:none;border:1px solid rgba(255,209,102,.45);background:rgba(255,209,102,.1);color:#ffd166;font-size:13px;font-weight:800;font-family:inherit;border-radius:12px;padding:11px 8px;cursor:pointer}' +
    '.cq-hintbtn:disabled{opacity:.35;cursor:default}' +
    '.cq-skipbtn{flex:1;appearance:none;border:1px solid rgba(157,243,255,.35);background:rgba(34,230,255,.08);color:#9df3ff;font-size:13px;font-weight:800;font-family:inherit;border-radius:12px;padding:11px 8px;cursor:pointer}' +
    '.cq-banner{position:absolute;top:34%;left:0;right:0;text-align:center;font-size:24px;font-weight:900;color:#fff;text-shadow:0 0 18px rgba(201,167,255,.9),0 2px 0 rgba(0,0,0,.4);opacity:0;pointer-events:none;z-index:4}' +
    '.cq-banner.show{animation:cqBanner .9s ease-out}' +
    '@keyframes cqBanner{0%{opacity:0;transform:scale(.7)}18%{opacity:1;transform:scale(1.06)}32%{transform:scale(1)}75%{opacity:1}100%{opacity:0;transform:scale(1)}}' +
    '.cq-ready{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,5,12,.6);backdrop-filter:blur(2px);z-index:5;padding:14px}' +
    '.cq-ready-card{width:min(92%,340px);text-align:center;background:linear-gradient(180deg,rgba(10,16,34,.96),rgba(6,8,20,.96));border:1px solid rgba(201,167,255,.35);border-radius:18px;padding:18px 16px 16px;box-shadow:0 18px 44px -18px #000}' +
    '.cq-ready-ico{font-size:34px;display:block;margin-bottom:6px}' +
    '.cq-ready-card h4{margin:0 0 8px;font-size:19px;color:#fff}' +
    '.cq-ready-card h4 em{display:block;font-size:10px;font-style:normal;letter-spacing:3px;color:#c9a7ff;margin-top:3px}' +
    '.cq-ready-card p{margin:0 0 10px;font-size:12px;line-height:1.65;color:#c6d4ee}' +
    '.cq-ready-card p b{color:#fff}' +
    '.cq-ready-keys{display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin-bottom:12px}' +
    '.cq-ready-keys span{font-size:10.5px;color:#c9a7ff;background:rgba(201,167,255,.1);border:1px solid rgba(201,167,255,.25);border-radius:999px;padding:3px 8px}' +
    '.cq-start{width:100%}' +
    '.cq-tips{font-size:11px;color:rgba(223,234,255,.6);text-align:center;margin:0}';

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
              '</div>' +
              '<div class="cq-hud-col">' +
                '<span class="gm-pill" id="cqQ">1/10</span>' +
                '<span class="gm-pill cq-pause" id="cqPause" role="button" aria-label="일시정지">⏸</span>' +
              '</div>' +
            '</div>' +
            '<div class="cq-body">' +
              '<span class="cq-cat" id="cqCat">카테고리</span>' +
              '<div class="cq-chosung" id="cqChosung">ㄱㄴ</div>' +
              '<p class="cq-clue" id="cqClue">문제를 준비하는 중…</p>' +
              '<div class="cq-hintline" id="cqHintLine"></div>' +
              '<div class="cq-timerbar"><div class="cq-timerfill" id="cqTimerFill"></div></div>' +
              '<span class="cq-time" id="cqTime">12.0초</span>' +
              '<div class="cq-opts" id="cqOpts"></div>' +
              '<div class="cq-foot">' +
                '<button class="cq-hintbtn" id="cqHintBtn" type="button">💡 힌트 보기 (3)</button>' +
                '<button class="cq-skipbtn" id="cqSkipBtn" type="button">⏭ 다음 문제</button>' +
              '</div>' +
            '</div>' +
            '<div class="cq-banner" id="cqBanner"></div>' +
            '<div class="cq-ready" id="cqReady">' +
              '<div class="cq-ready-card">' +
                '<span class="cq-ready-ico">🔤</span>' +
                '<h4>네온 초성 퀴즈<em>CHOSUNG QUIZ</em></h4>' +
                '<p>초성만 보고 <b>단어</b>를 맞혀요.<br>' +
                '한 게임 <b>10문제</b>, 문제당 <b>12초</b>!<br>' +
                '빨리 맞힐수록 시간 보너스, 연속 정답은 <b>콤보 배수 최대 ×3.0</b>.<br>' +
                '막히면 <b>💡 힌트</b>로 첫 글자를 확인하세요.</p>' +
                '<div class="cq-ready-keys"><span>1~4번 키로 답</span><span>H 힌트</span><span>콤보 최대 ×3.0</span></div>' +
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
    var elClue = root.querySelector('#cqClue');
    var elHintLine = root.querySelector('#cqHintLine');
    var elTimerFill = root.querySelector('#cqTimerFill');
    var elTime = root.querySelector('#cqTime');
    var elOpts = root.querySelector('#cqOpts');
    var elHintBtn = root.querySelector('#cqHintBtn');
    var elSkipBtn = root.querySelector('#cqSkipBtn');
    var elBanner = root.querySelector('#cqBanner');
    var elReady = root.querySelector('#cqReady');

    var G = {
      phase: 'ready',        // ready | run | over
      paused: false,
      score: 0, combo: 0, maxCombo: 0, mult: 1,
      correct: 0, qIndex: 0, hintsLeft: 3, hintUsedQ: false,
      timeLeft: Q_TIME, answered: false
    };
    var deck = [], current = null, options = [], correctIdx = -1;
    var alive = true, raf = 0, lastTs = 0, bannerTimer = 0, nextTimer = 0, overEl = null;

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
    }

    function showBanner(text) {
      elBanner.textContent = text;
      elBanner.classList.remove('show');
      void elBanner.offsetWidth;
      elBanner.classList.add('show');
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
      pickQuestion();
      elCat.textContent = current.cat;
      elChosung.textContent = current.chosung;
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
      updateTimerUi();
    }

    function updateTimerUi() {
      var frac = Math.max(0, G.timeLeft / Q_TIME);
      elTimerFill.style.width = (frac * 100).toFixed(1) + '%';
      elTimerFill.classList.toggle('is-low', G.timeLeft <= 3);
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
      if (idx === correctIdx) {
        G.combo += 1;
        if (G.combo > G.maxCombo) G.maxCombo = G.combo;
        G.mult = 1 + Math.min(G.combo, MAX_COMBO_BONUS) * 0.1;
        var timeBonus = Math.round((G.timeLeft / Q_TIME) * 50);
        var gain = Math.round((100 + timeBonus) * G.mult);
        G.score += gain;
        G.correct += 1;
        markOptions();
        showBanner('정답! +' + gain);
        if (G.combo > 0 && G.combo % 5 === 0) api.sfx.combo(Math.min(8, G.combo));
        else api.sfx.coin();
      } else {
        G.combo = 0;
        G.mult = 1;
        markOptions();
        if (idx >= 0) {
          var btns = elOpts.querySelectorAll('.cq-opt');
          if (btns[idx]) btns[idx].classList.add('is-wrong');
        }
        showBanner(idx < 0 ? '시간 초과!' : '아쉬워요!');
        api.sfx.lose();
      }
      updateHud();
      nextTimer = window.setTimeout(nextQuestion, 1300);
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
            '최고 기록 ' + U.num(api.getBest()) + '점' + (reward ? ' · 코인 +' + reward : '') +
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
      elReady.hidden = true;
      elPause.textContent = '⏸';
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
          updateTimerUi();
          answer(-1);
        } else {
          updateTimerUi();
        }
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
      showBanner('정답은 ' + current.word);
      api.sfx.click();
      updateHud();
      nextTimer = window.setTimeout(nextQuestion, 1300);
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
            chosung: current ? current.chosung : null,
            word: current ? current.word : null,
            options: options.slice(), correctIdx: correctIdx,
            bankSize: BANK.length,
            coins: GL.state.coins, best: api.getBest(),
            readyVisible: !elReady.hidden,
            overlay: !!frameEl.querySelector('.gm-overlay'),
            overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
          };
        },
        start: startGame,
        answer: answer,
        useHint: useHint,
        setTime: function (t) { G.timeLeft = t; updateTimerUi(); },
        forceOver: function () { G.qIndex = Q_PER_GAME - 1; G.answered = false; nextQuestion(); },
        isOver: function () { return G.phase === 'over'; },
        checkBank: function () {
          // 모든 단어: 2글자 이상, 초성 길이 = 단어 길이, 보기 초성 중복 없음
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
    desc: '두뇌 퀴즈. 초성만 보고 단어를 맞히는 10문제 스피드 퀴즈 — 12초 제한, 연속 정답 콤보 배수 최대 ×3.0, 힌트 3개.',
    keywords: '초성 퀴즈 단어 맞히기 두뇌 퍼즐 힌트 타이머 chosung quiz word brain puzzle',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
