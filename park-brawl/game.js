/* 파크 브롤 ⚡ — game.js
 * 로비 · 인게임 루프 · 10종 스킬 · 스마트 봇 AI · 3v3 젬 그랩 · 10인 솔로 쇼다운
 */
(function () {
  'use strict';

  var T = window.PB.Map, A = window.PB.Audio, HEROES = window.PB.HEROES, HERO_BY_ID = window.PB.HERO_BY_ID, Art = window.PB.Art, SPR = window.PB.Sprites;
  var INK = '#1E2430';
  var TILE = T.TILE, COLS = T.COLS, ROWS = T.ROWS, MW = T.W, MH = T.H;
  var FLOOR = T.FLOOR, WALL = T.WALL, CRATE = T.CRATE, BUSH = T.BUSH, MINE = T.MINE;

  // ---------- 유틸 ----------
  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { if (b === undefined) { b = a === undefined ? 1 : a; a = 0; } return a + Math.random() * (b - a); }
  function dist2(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
  function dist(ax, ay, bx, by) { return Math.sqrt(dist2(ax, ay, bx, by)); }
  function angTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }
  function angDiff(a, b) { var d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function fmtTime(s) { s = Math.max(0, Math.ceil(s)); var m = Math.floor(s / 60), r = s % 60; return m + ':' + (r < 10 ? '0' + r : r); }
  function shuffle(arr) { for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; }
  function storeGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function storeSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { } }
  function segDist(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1;
    var t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
    var cx = x1 + dx * t, cy = y1 + dy * t;
    return { d: dist(px, py, cx, cy), t: t, x: cx, y: cy };
  }

  // ---------- Day 8: 히어로별 전적 (localStorage 개별 키 · 매치 종료 시에만 저장) ----------
  function recNum(key) { var n = parseInt(storeGet(key), 10); return isFinite(n) && n > 0 ? n : 0; }
  function heroRec(id) {
    return { wins: recNum('pb_wins_' + id), kills: recNum('pb_kills_' + id), bestGems: recNum('pb_best_gems_' + id) };
  }
  function saveMatchRecords(o) {
    if (S.recordSaved) return null;
    S.recordSaved = true;
    var id = (S.player && S.player.hero && S.player.hero.id) || S.heroId;
    if (!HERO_BY_ID[id]) return null;
    var st = S.stats || {};
    var wins = recNum('pb_wins_' + id) + ((o && o.win && !o.draw) ? 1 : 0);
    var kills = recNum('pb_kills_' + id) + Math.max(0, st.kills | 0);
    var bestGems = Math.max(recNum('pb_best_gems_' + id), S.mode === 'gemgrab' ? Math.max(0, st.gems | 0) : 0);
    storeSet('pb_wins_' + id, String(wins));
    storeSet('pb_kills_' + id, String(kills));
    storeSet('pb_best_gems_' + id, String(bestGems));
    return { heroId: id, wins: wins, kills: kills, bestGems: bestGems };
  }
  function refreshHeroRecords() {
    if (heroGrid) {
      Array.prototype.forEach.call(heroGrid.children, function (c) {
        var id = c.dataset.id; if (!id) return;
        var r = heroRec(id), el = c.querySelector('.hrec'); if (!el) return;
        el.innerHTML = '<span class="hr-w" aria-label="승리 ' + r.wins + '">승<b>' + r.wins + '</b></span>' +
          '<span class="hr-k" aria-label="처치 ' + r.kills + '">킬<b>' + r.kills + '</b></span>';
        el.classList.toggle('zero', r.wins === 0 && r.kills === 0);
        c.title = HERO_BY_ID[id].name + ' · 승리 ' + r.wins + ' · 처치 ' + r.kills + (r.bestGems ? ' · 최고 젬 ' + r.bestGems : '');
      });
    }
    var hiRec = $('hiRec');
    if (hiRec) {
      var r2 = heroRec(S.heroId);
      hiRec.innerHTML = '<span class="hr-w">승리 <b>' + r2.wins + '</b></span>' +
        '<span class="hr-k">처치 <b>' + r2.kills + '</b></span>' +
        '<span class="hr-g">최고 젬 <b>' + r2.bestGems + '</b></span>';
      hiRec.classList.toggle('zero', r2.wins === 0 && r2.kills === 0 && r2.bestGems === 0);
    }
  }

  // ---------- 캐릭터별 평타 규격 ----------
  var KIT = {
    brick: { burst: 3, tick: 0.10, melee: true, range: 155 },
    nox: { burst: 2, tick: 0.12, range: 300 },
    morta: { burst: 1, tick: 0.10, range: 430, lob: true },
    jet: { burst: 4, tick: 0.07, range: 380 },
    veil: { burst: 1, tick: 0.10, range: 760 },
    miso: { burst: 1, tick: 0.10, range: 280 },
    volt: { burst: 1, tick: 0.10, range: 540 },
    tusk: { burst: 2, tick: 0.17, melee: true, range: 130 },
    imp: { burst: 1, tick: 0.10, range: 310 },
    bass: { burst: 1, tick: 0.10, range: 360 }
  };

  // ---------- 히어로별 인게임 스프라이트 · 타격 연출 규격 ----------
  // h: 인게임 스프라이트 높이(월드 px) · face: 아트가 향한 기본 방향 · kick: 반동/돌진 크기
  // my/mdx/mlen/mr/mcol: 총구 화염 위치·길이·크기·색
  var HV = {
    brick: { h: 134, face: 1, kick: 13, melee: true, my: -66, mdx: 40, mlen: 30, mr: 20, mcol: '#ffd27a', shake: 2.2, hsw: 'heavy' },
    nox:   { h: 121, face: 1, kick: 6, my: -54, mdx: 36, mlen: 24, mr: 15, mcol: '#6ff6ff', shake: 0.9, hsw: 'light' },
    morta: { h: 122, face: -1, kick: 8, my: -46, mdx: 46, mlen: 30, mr: 24, mcol: '#ffb056', shake: 3.2, big: true, hsw: 'heavy' },
    jet:   { h: 119, face: 1, kick: 4, my: -58, mdx: 40, mlen: 26, mr: 14, mcol: '#8fe9ff', shake: 0.6, hsw: 'light' },
    veil:  { h: 128, face: 1, kick: 7, my: -68, mdx: 44, mlen: 46, mr: 18, mcol: '#ffe07a', shake: 2.4, hsw: 'medium' },
    miso:  { h: 113, face: 1, kick: 5, my: -46, mdx: 36, mlen: 20, mr: 16, mcol: '#ffe9a0', shake: 0.7, hsw: 'light' },
    volt:  { h: 118, face: -1, kick: 5, my: -56, mdx: 40, mlen: 24, mr: 16, mcol: '#ffe14a', shake: 1.3, hsw: 'medium' },
    tusk:  { h: 132, face: 1, kick: 14, melee: true, my: -60, mdx: 40, mlen: 30, mr: 22, mcol: '#ffb199', shake: 2.4, hsw: 'heavy' },
    imp:   { h: 113, face: 1, kick: 4, my: -46, mdx: 36, mlen: 22, mr: 15, mcol: '#ff9a2e', shake: 0.7, hsw: 'light' },
    bass:  { h: 121, face: 1, kick: 6, my: -52, mdx: 40, mlen: 24, mr: 17, mcol: '#5cffc0', shake: 1.7, hsw: 'light' }
  };
  var hexCache = {};
  function hexA(hex, a) {
    var key = hex + '|' + a;
    if (hexCache[key]) return hexCache[key];
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return (hexCache[key] = 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')');
  }
  function hOf(u) { return HV[u.hero.id] || {}; }
  function topOf(u) { return u.y - (hOf(u).h || 120); }

  var IS_TOUCH = false;
  try {
    IS_TOUCH = (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  } catch (e) { IS_TOUCH = false; }

  // ---------- 상태 ----------
  var S = {
    screen: 'lobby', mode: 'gemgrab', heroId: 'brick', paused: false, manual: false, timeScale: 1,
    t: 0, matchT: 0,
    units: [], projs: [], fx: [], parts: [], texts: [], gems: [], cubes: [], crates: [], crateMap: {},
    pets: [], zones: [], vortices: [], beams: [], warnings: [],
    player: null, cam: { x: MW / 2, y: MH / 2 }, zoom: 1, shake: 0, hitstop: 0, flash: 0,
    gg: null, sd: null,
    stats: null,
    result: null,
    finish: null, combo: { n: 0, t: -99 },
    recordSaved: false, lastCallout: null,
    seq: 1,
    view: { w: 0, h: 0, dpr: 1, scale: 1 },
    lv: { w: 0, h: 0, scale: 1 }
  };

  // ---------- 입력 ----------
  var input = {
    keys: {}, mx: 0, my: 0, mouseDown: false, mouseMoved: false, worldMx: 0, worldMy: 0,
    touchMove: { x: 0, y: 0, active: false },
    aimDrag: { active: false, angle: 0, power: 0 },
    touchAim: 0, // 모바일 마지막 조준 각도
    stickRid: null, stickLid: null
  };

  // ---------- DOM ----------
  var cv = $('cv'), ctx = cv.getContext('2d');
  var lobbyCv = $('lobbyCv'), lobbyCtx = lobbyCv.getContext('2d');
  var lobbyEl = $('lobby'), hudEl = $('hud'), heroSlot = $('heroSlot'), heroGrid = $('heroGrid');
  var heroInfoEl = $('heroInfo'), playBtn = $('playBtn'), ctrlHint = $('ctrlHint');
  var pauseOverlay = $('pauseOverlay'), resultOverlay = $('resultOverlay');
  var cdBanner = $('cdBanner'), cdNum = $('cdNum'), cdLabel = $('cdLabel'), cdBarFill = $('cdBarFill');
  var killfeedEl = $('killfeed'), hudTop = $('hudTop');
  var stickL = $('stickL'), stickR = $('stickR'), knobL = $('knobL'), knobR = $('knobR'), ultBtn = $('ultBtn'), ultProg = $('ultProg');
  var btnMute = $('btnMute'), btnMuteLobby = $('btnMuteLobby'), ultTxtEl = $('ultTxt');
  var toastEl = $('toast'), toastMainEl = $('toastMain'), toastSubEl = $('toastSub');
  var toastTimer = null;
  function showToast(main, kind, dur, sub) {
    if (!toastEl) return;
    toastMainEl.textContent = main; toastSubEl.textContent = sub || '';
    toastEl.className = 'toast ' + (kind || 'combo');
    void toastEl.offsetWidth;
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, (dur || 1.6) * 1000);
  }
  function clearToast() { if (toastEl) toastEl.classList.remove('show'); if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; } }

  // ---------- Day 8: 킬스트릭 · 팀 전멸 콜아웃 배너 ----------
  var calloutEl = $('callout'), coMainEl = $('coMain'), coSubEl = $('coSub');
  var calloutTimer = null, wipeTimer = null;
  function hideCallout() {
    if (calloutTimer) { clearTimeout(calloutTimer); calloutTimer = null; }
    if (wipeTimer) { clearTimeout(wipeTimer); wipeTimer = null; }
    if (calloutEl) calloutEl.classList.remove('show');
  }
  function showCallout(main, sub, tier, dur) {
    if (!calloutEl) return;
    if (calloutTimer) { clearTimeout(calloutTimer); calloutTimer = null; }
    coMainEl.textContent = main; coSubEl.textContent = sub || '';
    calloutEl.className = 'callout';
    void calloutEl.offsetWidth;
    calloutEl.classList.add('show');
    if (tier) calloutEl.classList.add('t-' + tier);
    S.lastCallout = { main: main, sub: sub || '', tier: tier || '', t: S.t, at: performance.now() };
    calloutTimer = setTimeout(function () { calloutEl.classList.remove('show'); calloutTimer = null; }, (dur || 1.7) * 1000);
  }
  function showComboToast(n) {
    var map = {
      2: ['더블 킬!', '2연속 처치'],
      3: ['트리플 킬!', '3연속 처치'],
      4: ['쿼드라 킬!', '4연속 처치'],
      5: ['펜타 킬!', '5연속 처치']
    };
    var d = map[Math.min(5, n)] || ['언스토퍼블!', n + '연속 처치'];
    var tier = n >= 4 ? 'hot' : (n === 3 ? 'triple' : 'double');
    showCallout(d[0], d[1], tier, 1.55);
    S.flash = Math.max(S.flash, 0.05 + Math.min(0.1, (n - 2) * 0.03));
    S.shake = Math.max(S.shake, 2.5 + Math.min(6, (n - 2) * 1.6));
    A.killstreak(n);
  }
  function showTeamWipe(streakN, delay) {
    if (wipeTimer) { clearTimeout(wipeTimer); wipeTimer = null; }
    var run = function () {
      wipeTimer = null;
      if (S.screen !== 'game' || S.finish) return;
      var sub = streakN >= 3 ? '트리플 킬 · 적 팀 올킬!' : (streakN === 2 ? '더블 킬 · 적 팀 올킬!' : '5초 만에 적 팀 올킬!');
      showCallout('팀 전멸!', sub, 'wipe', 2.1);
      S.flash = Math.max(S.flash, 0.16);
      S.shake = Math.max(S.shake, 7);
      A.teamwipe();
    };
    if (delay > 0) wipeTimer = setTimeout(run, delay); else run();
  }
  function onUltReady(u) {
    A.ultReady();
    if (u === S.player) {
      showToast('궁극기 충전 완료!', 'ult', 1.5, '시안 링이 완충됐다');
      addText(u.x, topOf(u) - 30, '궁극기 READY!', '#ffe14a', 23, true);
      addRing(u.x, u.y - 20, 10, 100, 'rgba(255,225,74,.95)', 0.42, 6);
    }
  }

  // ---------- 아이콘 (음소거) ----------
  var ICO_SND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.6L13 19V5L7.6 9.5H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.4 8.4 0 0 1 0 12"/></svg>';
  var ICO_SND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.6L13 19V5L7.6 9.5H4z" fill="currentColor"/><path d="M16.5 9l5 6M21.5 9l-5 6"/></svg>';
  function syncMuteIcon() {
    var html = A.muted ? ICO_SND_OFF : ICO_SND_ON;
    if (btnMute) { btnMute.innerHTML = html; btnMute.setAttribute('aria-pressed', A.muted ? 'true' : 'false'); btnMute.classList.toggle('muted', !!A.muted); }
    if (btnMuteLobby) { btnMuteLobby.innerHTML = html; btnMuteLobby.setAttribute('aria-pressed', A.muted ? 'true' : 'false'); btnMuteLobby.classList.toggle('muted', !!A.muted); }
  }
  function toggleMute() {
    A.unlock(); A.toggleMute();
    storeSet('pb_muted', A.muted ? '1' : '0');
    syncMuteIcon(); A.click();
  }
  function loadMutedPref() { if (storeGet('pb_muted') === '1') A.setMuted(true); }

  // =====================================================================
  //  로비
  // =====================================================================
  function buildLobby() {
    // 히어로 그리드 (새 아이콘 WebP 초상화 10종)
    heroGrid.innerHTML = '';
    HEROES.forEach(function (h) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'hcard'; b.dataset.id = h.id;
      b.style.setProperty('--c1', h.ui[0]); b.style.setProperty('--c2', h.ui[1]);
      b.setAttribute('aria-label', h.name + ' · ' + h.role);
      b.innerHTML = '<span class="hface-wrap"><img class="hface" alt="" draggable="false" src="' + h.imgIcon + '"></span>' +
        '<span class="hname">' + h.name + '</span><span class="hrole">' + h.role + '</span>' +
        '<span class="hrec zero"></span>';
      b.addEventListener('click', function () { A.unlock(); A.click(); selectHero(h.id, true); });
      heroGrid.appendChild(b);
    });

    // 중앙 전시 슬롯 (새 전신 WebP)
    heroSlot.innerHTML = '<div class="hero-stage"><div class="hero-spot"></div><div class="hero-rays"></div>' +
      '<div class="hero-shadow"></div><div class="hero-ring"></div>' +
      '<img id="heroFull" class="hero-full" alt="" draggable="false"></div>';

    // 모드 토글
    Array.prototype.forEach.call(document.querySelectorAll('#modeToggle button'), function (b) {
      b.addEventListener('click', function () { A.unlock(); A.click(); setMode(b.dataset.mode); });
    });

    // PLAY
    playBtn.addEventListener('click', function () {
      A.unlock(); A.click(); startMatch(S.mode, S.heroId);
    });

    // 소리 · 전체화면 · 일시정지
    if (btnMuteLobby) btnMuteLobby.addEventListener('click', toggleMute);
    if (btnMute) btnMute.addEventListener('click', toggleMute);
    $('btnPause').addEventListener('click', function () { if (S.screen === 'game') setPaused(true); });
    $('btnResume').addEventListener('click', function () { A.click(); setPaused(false); });
    $('btnRestart').addEventListener('click', function () { A.click(); startMatch(S.mode, S.heroId); });
    $('btnLeave').addEventListener('click', function () { A.back(); toLobby(); });
    $('btnAgain').addEventListener('click', function () { A.click(); startMatch(S.mode, S.heroId); });
    $('btnChange').addEventListener('click', function () { A.back(); toLobby(); });
    $('btnFs').addEventListener('click', toggleFullscreen);

    // 첫 터치/클릭에 오디오 언락
    var unlockOnce = function () { A.unlock(); };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce);

    // 마지막 선택 복원
    var saved = storeGet('pb_hero_v2');
    selectHero(saved && HERO_BY_ID[saved] ? saved : 'brick', false);
    setMode('gemgrab');
    loadMutedPref();
    ctrlHint.textContent = IS_TOUCH ? '' : 'WASD 이동 · 마우스 조준 · 좌클릭 발사(홀드) · Q / E / Space / 우클릭 궁극기 · P 일시정지';
    syncMuteIcon();
    refreshHeroRecords();
    document.body.classList.toggle('touch', IS_TOUCH);
  }

  function setMode(mode) {
    S.mode = mode === 'showdown' ? 'showdown' : 'gemgrab';
    Array.prototype.forEach.call(document.querySelectorAll('#modeToggle button'), function (b) {
      b.classList.toggle('on', b.dataset.mode === S.mode);
      b.setAttribute('aria-selected', b.dataset.mode === S.mode ? 'true' : 'false');
    });
  }

  function selectHero(id, save) {
    var h = HERO_BY_ID[id] || HEROES[0];
    S.heroId = h.id;
    if (save) storeSet('pb_hero_v2', h.id);
    Array.prototype.forEach.call(heroGrid.children, function (c) { c.classList.toggle('sel', c.dataset.id === h.id); });
    $('hiName').textContent = h.name;
    $('hiEn').textContent = h.en;
    $('hiRole').textContent = h.role;
    $('hiTag').textContent = h.tag;
    $('hiHp').textContent = '체력 ' + h.hp;
    $('hiSpd').textContent = '속도 ' + h.speed;
    $('hiRel').textContent = '장전 ' + h.reload + '초';
    $('hiAtk').textContent = h.atkName + ' — ' + h.atk;
    $('hiUlt').textContent = h.ultName + ' — ' + h.ult;
    heroInfoEl.style.setProperty('--hc', h.roleColor);
    var stage = heroSlot.querySelector('.hero-stage');
    if (stage) stage.style.setProperty('--hc', h.roleColor);
    var img = $('heroFull');
    if (img) {
      img.src = h.imgFull; img.alt = h.name;
      img.classList.remove('pop'); void img.offsetWidth; img.classList.add('pop');
    }
    refreshHeroRecords();
  }

  function toggleFullscreen() {
    try {
      var d = document, el = d.documentElement;
      if (!d.fullscreenElement && !d.webkitFullscreenElement) {
        if (el.requestFullscreen) el.requestFullscreen(); else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      } else {
        if (d.exitFullscreen) d.exitFullscreen(); else if (d.webkitExitFullscreen) d.webkitExitFullscreen();
      }
    } catch (e) { }
  }

  function toLobby() {
    S.screen = 'lobby'; S.paused = false;
    document.body.dataset.screen = 'lobby';
    lobbyEl.classList.remove('hidden');
    hudEl.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    cdBanner.classList.add('hidden');
    killfeedEl.innerHTML = '';
    S.finish = null;
    clearToast();
    hideCallout();
    A.pauseMusic(false);
    resetInputState();
    selectHero(S.heroId, false);
  }

  function setPaused(p) {
    if (S.screen !== 'game' || S.finish) return;
    S.paused = !!p;
    pauseOverlay.classList.toggle('hidden', !S.paused);
    A.pauseMusic(S.paused);
    if (S.paused) resetInputState();
  }

  function resetInputState() {
    input.mouseDown = false; input.keys = {}; input.touchMove.x = 0; input.touchMove.y = 0; input.touchMove.active = false;
    input.aimDrag.active = false; input.stickLid = null; input.stickRid = null;
    if (knobL) knobL.style.transform = '';
    if (knobR) knobR.style.transform = '';
    stickL.classList.remove('act'); stickR.classList.remove('act');
  }

  // =====================================================================
  //  크기 · 레이아웃
  // =====================================================================
  function resize() {
    var w = window.innerWidth || 1280, h = window.innerHeight || 720;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    S.view.w = w; S.view.h = h; S.view.dpr = dpr;
    cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr));
    S.lv.w = w; S.lv.h = h;
    var ls = Math.min(1.5, dpr);
    S.lv.scale = ls;
    lobbyCv.width = Math.max(1, Math.round(w * ls)); lobbyCv.height = Math.max(1, Math.round(h * ls));
    S.zoom = calcZoom(w, h);
  }
  function calcZoom(w, h) {
    // 세로형 폰(390×844 등): 가로 시야가 너무 좁아지지 않게 별도 기준
    if (h > w * 1.15 && w < 760) return Math.min(1.12, Math.max(0.68, w / 520));
    var compact = h < 480;
    var baseW = compact ? 1020 : 1320;
    var baseH = compact ? 470 : 760;
    return Math.min(1.3, Math.max(w / baseW, h / baseH));
  }

  // =====================================================================
  //  로비 배경 (애니메이션 공원)
  // =====================================================================
  var LV = { trees: null, leaves: null, clouds: null };
  function initLobbyDecor() {
    var r = (function () { var s = 987654321; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    LV.clouds = [];
    for (var i = 0; i < 7; i++) LV.clouds.push({ u: r(), v: 0.04 + r() * 0.30, s: 0.55 + r() * 0.8, sp: 0.004 + r() * 0.006, a: 0.55 + r() * 0.35 });
    LV.leaves = [];
    for (var j = 0; j < 18; j++) LV.leaves.push({ u: r(), v: r(), s: 0.5 + r(), ph: r() * 6.28, sp: 0.012 + r() * 0.03, col: j % 3 });
    LV.trees = [[0.06, 0.70, 1.05], [0.17, 0.66, 0.72], [0.83, 0.67, 0.8], [0.945, 0.71, 1.12], [0.5, 0.70, 0.62]];
  }

  function lvCloud(g, x, y, s, a) {
    g.save(); g.globalAlpha = a; g.fillStyle = '#ffffff';
    var blobs = [[-46, 4, 26], [-18, -8, 30], [12, -14, 34], [42, -2, 28], [66, 8, 20], [8, 10, 30]];
    for (var i = 0; i < blobs.length; i++) {
      g.beginPath(); g.ellipse(x + blobs[i][0] * s, y + blobs[i][1] * s, blobs[i][2] * s, blobs[i][2] * s * 0.82, 0, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
  function lvTree(g, x, y, s, t) {
    g.save(); g.translate(x, y); g.scale(s, s);
    // 그림자
    g.fillStyle = 'rgba(20,70,30,.22)'; g.beginPath(); g.ellipse(10, 6, 60, 16, 0, 0, Math.PI * 2); g.fill();
    // 줄기
    g.fillStyle = '#8a5a36'; g.strokeStyle = INK; g.lineWidth = 4; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(-10, 4); g.lineTo(-7, -60); g.lineTo(8, -60); g.lineTo(11, 4); g.closePath(); g.fill(); g.stroke();
    // 잎 덩어리
    var sw = Math.sin(t * 1.3 + x * 0.01) * 3;
    var blobs = [[-34 + sw, -78, 30], [30 + sw, -82, 32], [0 + sw, -112, 38], [-6 + sw, -68, 28], [26 + sw, -58, 22], [-28 + sw, -56, 21]];
    for (var i = 0; i < blobs.length; i++) {
      g.beginPath(); g.arc(blobs[i][0], blobs[i][1], blobs[i][2], 0, Math.PI * 2); g.fillStyle = '#3f8f3e'; g.fill(); g.strokeStyle = INK; g.lineWidth = 5; g.stroke();
    }
    for (var j = 0; j < blobs.length; j++) {
      g.beginPath(); g.arc(blobs[j][0] - 4, blobs[j][1] - 5, blobs[j][2] * 0.74, 0, Math.PI * 2); g.fillStyle = '#57aa48'; g.fill();
      g.beginPath(); g.arc(blobs[j][0] - 9, blobs[j][1] - 11, blobs[j][2] * 0.4, 0, Math.PI * 2); g.fillStyle = '#7fd063'; g.fill();
    }
    g.restore();
  }

  function drawLobby(now) {
    var g = lobbyCtx, w = S.lv.w, h = S.lv.h, t = now / 1000;
    g.setTransform(S.lv.scale, 0, 0, S.lv.scale, 0, 0);
    var hor = h * 0.63;
    // 하늘
    var sky = g.createLinearGradient(0, 0, 0, hor);
    sky.addColorStop(0, '#2f9fe6'); sky.addColorStop(0.5, '#7fd5ff'); sky.addColorStop(1, '#d8f7ff');
    g.fillStyle = sky; g.fillRect(0, 0, w, hor + 2);
    // 해
    var sx = w * 0.79, sy = h * 0.17, sr = h * 0.07;
    var sg = g.createRadialGradient(sx, sy, 2, sx, sy, sr * 4.2);
    sg.addColorStop(0, 'rgba(255,250,200,.95)'); sg.addColorStop(0.25, 'rgba(255,238,150,.55)'); sg.addColorStop(1, 'rgba(255,238,150,0)');
    g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, sr * 4.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff4b0'; g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
    // 구름
    for (var i = 0; i < LV.clouds.length; i++) {
      var c = LV.clouds[i];
      var cx = ((c.u + t * c.sp) % 1.2 - 0.1) * w;
      lvCloud(g, cx, c.v * h + Math.sin(t * 0.4 + i) * 4, c.s * (h / 720) * 1.25, c.a);
    }
    // 햇살 빔
    g.save(); g.globalCompositeOperation = 'lighter';
    for (var b = 0; b < 3; b++) {
      var ang = 0.55 + b * 0.12 + Math.sin(t * 0.25 + b) * 0.02;
      g.save(); g.translate(sx, sy); g.rotate(ang);
      var bg = g.createLinearGradient(0, 0, -h * 0.9, 0);
      bg.addColorStop(0, 'rgba(255,250,200,.16)'); bg.addColorStop(1, 'rgba(255,250,200,0)');
      g.fillStyle = bg; g.beginPath(); g.moveTo(0, 0); g.lineTo(-h * 0.95, -h * 0.08); g.lineTo(-h * 0.95, h * 0.08); g.closePath(); g.fill();
      g.restore();
    }
    g.restore();
    // 먼 언덕
    g.fillStyle = '#a6e38e';
    g.beginPath(); g.ellipse(w * 0.22, hor + 26, w * 0.42, h * 0.16, 0, Math.PI, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(w * 0.78, hor + 30, w * 0.46, h * 0.18, 0, Math.PI, Math.PI * 2); g.fill();
    g.fillStyle = '#79cf69';
    g.beginPath(); g.ellipse(w * 0.5, hor + 48, w * 0.62, h * 0.15, 0, Math.PI, Math.PI * 2); g.fill();
    // 잔디
    var mg = g.createLinearGradient(0, hor, 0, h);
    mg.addColorStop(0, '#8ad062'); mg.addColorStop(1, '#5fae4d');
    g.fillStyle = mg; g.fillRect(0, hor, w, h - hor);
    // 잔디 줄무늬
    g.fillStyle = 'rgba(255,255,255,.06)';
    for (var k = 0; k < 6; k++) {
      var y0 = hor + (h - hor) * (k / 6);
      g.beginPath(); g.moveTo(0, y0); g.lineTo(w, y0); g.lineTo(w, y0 + (h - hor) / 12); g.lineTo(0, y0 + (h - hor) / 12 + 20); g.closePath(); g.fill();
    }
    // 원경 나무 (아래쪽)
    var ts = (h / 720);
    for (var q = 0; q < LV.trees.length; q++) {
      var tr = LV.trees[q];
      lvTree(g, tr[0] * w, hor + (h - hor) * (tr[1] - 0.63) * 2.4 + 30 * ts, tr[2] * ts * 1.15, t);
    }
    // 중앙 스포트라이트
    var cx = w * 0.5, cy = hor - h * 0.06;
    var sp = g.createRadialGradient(cx, cy, 10, cx, cy, Math.min(w, h) * 0.46);
    sp.addColorStop(0, 'rgba(255,255,255,.42)'); sp.addColorStop(0.5, 'rgba(255,250,210,.14)'); sp.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sp; g.fillRect(0, 0, w, h);
    // 축제 페스쿠스(가랜드)
    g.save();
    g.strokeStyle = '#5a3a22'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(0, h * 0.035); g.quadraticCurveTo(w * 0.5, h * 0.085, w, h * 0.035); g.stroke();
    var cols = ['#ffe14a', '#25e6ff', '#ff3db8', '#5cffc0', '#ff9a2e'];
    var n = Math.max(18, Math.floor(w / 46));
    for (var f = 1; f < n; f++) {
      var u = f / n, pu = (1 - u) * (1 - u) * 0 + u;
      var px = w * u, py = h * (0.035 + 0.05 * 4 * u * (1 - u) * 0.72) + 2 + Math.sin(t * 2 + f) * 2;
      var sway = Math.sin(t * 1.8 + f * 0.7) * 0.12;
      g.save(); g.translate(px, py); g.rotate(sway);
      g.fillStyle = cols[f % cols.length]; g.strokeStyle = INK; g.lineWidth = 1.6; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.lineTo(0, 17); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    g.restore();
    // 떠다니는 잎 · 꽃가루
    for (var l = 0; l < LV.leaves.length; l++) {
      var lf = LV.leaves[l];
      var lx = ((lf.u + t * lf.sp) % 1.1 - 0.05) * w;
      var ly = (lf.v * 0.9 + 0.06) * h + Math.sin(t * 1.1 + lf.ph) * 18;
      var lc = ['rgba(255,255,255,.75)', 'rgba(255,240,150,.8)', 'rgba(160,255,190,.75)'][lf.col];
      g.save(); g.translate(lx, ly); g.rotate(t * 0.8 + lf.ph); g.globalAlpha = 0.55;
      g.fillStyle = lc; g.beginPath(); g.ellipse(0, 0, 7 * lf.s, 3.2 * lf.s, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    // 하단 비네트
    var vg = g.createLinearGradient(0, h * 0.78, 0, h);
    vg.addColorStop(0, 'rgba(10,40,20,0)'); vg.addColorStop(1, 'rgba(8,30,18,.42)');
    g.fillStyle = vg; g.fillRect(0, h * 0.78, w, h * 0.22);
    // 좌우 비네트(패널 가독성)
    var lg = g.createLinearGradient(0, 0, w * 0.3, 0);
    lg.addColorStop(0, 'rgba(8,18,32,.42)'); lg.addColorStop(1, 'rgba(8,18,32,0)');
    g.fillStyle = lg; g.fillRect(0, 0, w * 0.3, h);
    var rg = g.createLinearGradient(w, 0, w * 0.7, 0);
    rg.addColorStop(0, 'rgba(8,18,32,.42)'); rg.addColorStop(1, 'rgba(8,18,32,0)');
    g.fillStyle = rg; g.fillRect(w * 0.7, 0, w * 0.3, h);
  }

  // =====================================================================
  //  입력 바인딩
  // =====================================================================
  function bindInput() {
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

    window.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (S.screen === 'lobby') {
        if (e.code === 'Enter' && !e.repeat) { var pb = playBtn; if (pb) pb.click(); }
        return;
      }
      if (S.screen === 'result') {
        if (!e.repeat && (e.code === 'Enter' || e.code === 'KeyR')) { e.preventDefault(); var ba = $('btnAgain'); if (ba) ba.click(); }
        return;
      }
      if (S.screen === 'game') {
        if ((e.code === 'Escape' || e.code === 'KeyP') && !S.finish) { e.preventDefault(); setPaused(!S.paused); return; }
      }
      if (S.screen !== 'game' || S.paused || S.finish) return;
      input.keys[e.code] = true;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') e.preventDefault();
      if (!e.repeat && (e.code === 'KeyQ' || e.code === 'KeyE' || e.code === 'Space')) {
        if (S.player) castUlt(S.player, playerAimAngle());
      }
    });
    window.addEventListener('keyup', function (e) { input.keys[e.code] = false; });
    window.addEventListener('blur', function () { input.keys = {}; input.mouseDown = false; });

    window.addEventListener('mousemove', function (e) { input.mx = e.clientX; input.my = e.clientY; input.mouseMoved = true; });
    window.addEventListener('mousedown', function (e) {
      if (S.screen !== 'game' || S.paused) return;
      if (e.target && e.target.closest && e.target.closest('button')) return;
      if (e.button === 0) input.mouseDown = true;
      else if (e.button === 2) { if (S.player) castUlt(S.player, playerAimAngle()); }
      if (IS_TOUCH === false) e.preventDefault();
    });
    window.addEventListener('mouseup', function (e) { if (e.button === 0) input.mouseDown = false; });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('contextmenu', function (e) { if (S.screen === 'game') e.preventDefault(); });

    // 모바일 쌍스틱 (포인터 이벤트)
    bindStick(stickL, knobL, function (v) { // v: {x,y,active}
      input.touchMove.x = v.x; input.touchMove.y = v.y; input.touchMove.active = v.active;
    }, null);
    bindStick(stickR, knobR, function (v) {
      if (v.active && v.mag > 0.2) {
        input.aimDrag.active = true; input.aimDrag.angle = Math.atan2(v.y, v.x); input.aimDrag.power = v.mag;
        input.touchAim = input.aimDrag.angle;
      } else if (v.active) {
        input.aimDrag.active = false;
      }
    }, function (v) {
      // 뗄 때 발사 : 드래그했으면 그 방향, 짧은 탭이면 오토에임
      input.aimDrag.active = false;
      if (S.screen !== 'game' || S.paused || !S.player) return;
      if (v.mag > 0.2) { var ang = Math.atan2(v.y, v.x); input.touchAim = ang; castUltOrFire(S.player, ang); }
      else autoAimFire(S.player);
    });

    if (ultBtn) {
      ultBtn.addEventListener('pointerdown', function (e) {
        e.preventDefault(); e.stopPropagation();
        if (S.screen !== 'game' || S.paused || !S.player) return;
        A.unlock();
        var ok = castUlt(S.player, playerAimAngle());
        if (!ok) { ultBtn.classList.remove('deny'); void ultBtn.offsetWidth; ultBtn.classList.add('deny'); A.back(); }
      });
    }
  }

  function bindStick(el, knob, onMove, onEnd) {
    if (!el) return;
    var pid = null, cx = 0, cy = 0, R = 38;
    function center() {
      var r = el.querySelector('.sbase').getBoundingClientRect();
      cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    }
    function setKnob(ox, oy) { if (knob) knob.style.transform = 'translate(' + ox.toFixed(1) + 'px,' + oy.toFixed(1) + 'px)'; }
    el.addEventListener('pointerdown', function (e) {
      if (pid !== null) return;
      pid = e.pointerId; center();
      try { el.setPointerCapture(pid); } catch (err) { }
      el.classList.add('act');
      handle(e.clientX, e.clientY);
      e.preventDefault();
    });
    el.addEventListener('pointermove', function (e) {
      if (e.pointerId !== pid) return;
      handle(e.clientX, e.clientY);
      e.preventDefault();
    });
    function finish(e) {
      if (e.pointerId !== pid) return;
      var v = lastV;
      pid = null; el.classList.remove('act'); setKnob(0, 0);
      try { el.releasePointerCapture(e.pointerId); } catch (err) { }
      if (onEnd) onEnd(v); else if (onMove) onMove({ x: 0, y: 0, mag: 0, active: false });
    }
    el.addEventListener('pointerup', finish);
    el.addEventListener('pointercancel', function (e) {
      if (e.pointerId !== pid) return;
      pid = null; el.classList.remove('act'); setKnob(0, 0);
      if (onMove) onMove({ x: 0, y: 0, mag: 0, active: false });
    });
    var lastV = { x: 0, y: 0, mag: 0, active: false };
    function handle(px, py) {
      var dx = px - cx, dy = py - cy, d = hyp(dx, dy);
      if (d > R) { dx = dx / d * R; dy = dy / d * R; d = R; }
      setKnob(dx, dy);
      var mag = d / R;
      lastV = { x: d > 0.001 ? dx / d : 0, y: d > 0.001 ? dy / d : 0, mag: mag, active: true };
      if (onMove) onMove(lastV);
    }
  }

  // ---------- 플레이어 조준 각도 ----------
  function playerAimAngle() {
    var p = S.player; if (!p) return 0;
    if (IS_TOUCH) {
      if (input.aimDrag.active) return input.aimDrag.angle;
      var tgt = findAutoTarget(p, 1e9, true);
      if (tgt) return angTo(p.x, p.y, tgt.x, tgt.y);
      return input.touchAim;
    }
    if (input.mouseMoved) return angTo(p.x, p.y, input.worldMx, input.worldMy);
    return p.aim;
  }

  function screenToWorld(sx, sy) {
    var v = S.view, z = S.zoom;
    return [S.cam.x + (sx - v.w / 2) / z, S.cam.y + (sy - v.h / 2) / z];
  }

  // =====================================================================
  //  이펙트 · 파티클 헬퍼
  // =====================================================================
  function addP(o) { if (S.parts.length > 620) S.parts.splice(0, 40); S.parts.push(o); return o; }
  function spawnDebris(x, y, n, color) {
    for (var i = 0; i < n; i++) {
      addP({ x: x + rnd(-14, 14), y: y + rnd(-14, 14), vx: rnd(-190, 190), vy: rnd(-260, -30), life: rnd(0.45, 0.8), max: 0.8, size: rnd(3, 7.5), color: color, shape: 'rect', rot: rnd(6.28), vr: rnd(-14, 14), grav: 760, drag: 0.4 });
    }
  }
  function addBurst(x, y, n, color, speed, life) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, s = rnd(0.25, 1) * speed;
      addP({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.3, 1) * life, max: life, size: rnd(2.4, 5.5), color: color, shape: 'spark', rot: a, vr: 0, grav: 60, drag: 2.6 });
    }
  }
  function addHitSpark(x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, s = rnd(120, 300);
      addP({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: rnd(0.12, 0.24), max: 0.24, size: rnd(2, 4.4), color: color, shape: 'spark', rot: a, vr: 0, grav: 0, drag: 4 });
    }
    S.fx.push({ type: 'flash', x: x, y: y, r: n > 7 ? 26 : 18, color: color, dur: 0.1, t: 0 });
  }
  function addHealBurst(x, y) {
    for (var i = 0; i < 5; i++) addP({ x: x + rnd(-16, 16), y: y + rnd(-6, 12), vx: rnd(-14, 14), vy: rnd(-90, -50), life: rnd(0.4, 0.7), max: 0.7, size: rnd(3, 5), color: '#5cffc0', shape: 'plus', rot: 0, vr: 0, grav: -30, drag: 0.6 });
  }
  function addExplosion(x, y, radius, big) {
    addRing(x, y, 12, radius * 1.02, big ? 'rgba(255,225,120,.95)' : 'rgba(255,190,110,.9)', big ? 0.34 : 0.26, big ? 9 : 6);
    addRing(x, y, 4, radius * 0.66, 'rgba(255,255,255,.9)', 0.16, 5);
    addBurst(x, y - 6, big ? 26 : 14, big ? '#ffd25a' : '#ffb347', big ? 460 : 320, big ? 0.55 : 0.4);
    for (var i = 0; i < (big ? 10 : 5); i++) addP({ x: x + rnd(-radius * 0.4, radius * 0.4), y: y + rnd(-radius * 0.3, radius * 0.3), vx: rnd(-36, 36), vy: rnd(-70, -20), life: rnd(0.4, 0.75), max: 0.75, size: rnd(14, 30), color: 'rgba(70,64,80,.5)', shape: 'smoke', rot: rnd(6.28), vr: rnd(-1.4, 1.4), grav: -20, drag: 1.4 });
  }
  function addRing(x, y, r0, r1, color, dur, width) { S.fx.push({ type: 'ring', x: x, y: y, r0: r0, r1: r1, color: color, dur: dur, t: 0, width: width || 4 }); }
  function addSlash(x, y, aim, range, halfArc, color, dur) { S.fx.push({ type: 'slash', x: x, y: y, aim: aim, range: range, halfArc: halfArc, color: color, dur: dur || 0.2, t: 0 }); }
  // 총구 화염 + 연기
  function spawnMuzzle(u, aim, hv) {
    hv = hv || hOf(u);
    var mx = u.x + Math.cos(aim) * (hv.mdx || 40);
    var my = u.y + (hv.my !== undefined ? hv.my : -(hv.h || 120) * 0.5) + Math.sin(aim) * 17;
    S.fx.push({ type: 'muzzle', x: mx, y: my, aim: aim, color: hv.mcol || '#ffffff', len: hv.mlen || 22, r: hv.mr || 16, dur: 0.085, t: 0 });
    var sn = hv.big ? 3 : 1;
    for (var i = 0; i < sn; i++) {
      addP({ x: mx + rnd(-4, 4), y: my + rnd(-4, 4), vx: Math.cos(aim) * rnd(40, 110) + rnd(-18, 18), vy: Math.sin(aim) * rnd(20, 50) - rnd(18, 46), life: rnd(0.22, 0.42), max: 0.42, size: rnd(5, 9) * (hv.big ? 1.5 : 1), color: 'rgba(232,236,240,.5)', shape: 'smoke', rot: 0, vr: 1, grav: -30, drag: 2.4 });
    }
  }
  // 적중 임팩트: 방향성 스파크 + 별 모양 타격선 + 플래시 + 링
  function addImpact(x, y, dir, color, crit, heavy, heroCol) {
    var n = crit ? 15 : (heavy ? 11 : 7);
    for (var i = 0; i < n; i++) {
      var a = dir + (Math.random() - 0.5) * 1.9;
      var sp = rnd(180, crit ? 580 : 440);
      addP({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: rnd(0.1, 0.26), max: 0.26, size: rnd(2.4, 4.8), color: i % 3 === 0 ? (heroCol || color) : color, shape: 'spark', rot: a, vr: 0, grav: 120, drag: 3.2 });
    }
    S.fx.push({ type: 'hitstar', x: x, y: y, dir: dir, r: crit ? 34 : (heavy ? 26 : 19), color: color, dur: 0.16, t: 0 });
    S.fx.push({ type: 'flash', x: x, y: y, r: crit ? 30 : (heavy ? 22 : 15), color: color, dur: 0.1, t: 0 });
    S.fx.push({ type: 'ring', x: x, y: y, r0: 4, r1: crit ? 46 : (heavy ? 34 : 24), color: 'rgba(255,255,255,.9)', dur: 0.18, t: 0, width: crit ? 5 : 3.5 });
  }
  function addText(x, y, text, color, size, crit) {
    if (S.texts.length > 90) S.texts.shift();
    S.texts.push({ x: x, y: y, text: String(text), color: color, size: size || 18, crit: !!crit, t: 0, dur: crit ? 1.0 : 0.8, vx: rnd(-12, 12), vy: crit ? -76 : -58 });
  }
  function nearPlayer(u, r) { var p = S.player; return !!(p && u && dist2(u.x, u.y, p.x, p.y) < r * r); }
  function nearPlayerXY(x, y, r) { var p = S.player; return !!(p && dist2(x, y, p.x, p.y) < r * r); }
  function nearPlayerWorld(x, y, r) { return nearPlayerXY(x, y, r); }

  // =====================================================================
  //  유닛 · 크레이트 · 매치 초기화
  // =====================================================================
  function areEnemies(a, b) { if (!a || !b || a === b) return false; if (S.mode === 'gemgrab') return a.team !== b.team; return true; }
  function isAlly(a, b) { return a && b && a !== b && S.mode === 'gemgrab' && a.team === b.team; }
  function speedOf(u) {
    var s = u.hero.speed;
    if (u.overdriveT > 0) s *= 1.35;
    if (u.zoneBuff) s *= 1.15;
    return s;
  }
  function isVisibleTo(obs, tgt) {
    if (!tgt.alive) return false;
    if (obs === tgt) return true;
    var d2 = dist2(obs.x, obs.y, tgt.x, tgt.y);
    if (tgt.stealthT > 0 && d2 > 110 * 110) return false;
    if (tgt.inBush && tgt.exposeT <= 0 && d2 > 134 * 134) return false;
    return true;
  }

  function buildCrates() {
    S.crates = []; S.crateMap = {};
    for (var i = 0; i < T.crateTiles.length; i++) {
      var tx = T.crateTiles[i][0], ty = T.crateTiles[i][1];
      T.setTile(tx, ty, CRATE);
      var c = { tx: tx, ty: ty, x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, hp: 560, maxHp: 560, alive: true, hitT: 0, idx: i };
      S.crates.push(c); S.crateMap[ty * COLS + tx] = c;
    }
  }

  function makeUnit(hero, team, isPlayer, x, y, slot, kind) {
    return {
      sid: S.seq++, hero: hero, team: team, isPlayer: !!isPlayer, x: x, y: y, r: 19, vx: 0, vy: 0,
      aim: team === 'red' ? Math.PI : 0, hp: hero.hp, maxHp: hero.hp, ghostHp: hero.hp, shield: 0, shieldT: 0,
      ammo: 3, reloadT: 0, burst: null, ultCharge: isPlayer ? 0.25 : 0.15 + Math.random() * 0.22,
      atk: 0, phase: Math.random() * 6.28, walk: 0, alive: true, respawnT: 0, invulnT: 0.9,
      stunT: 0, overdriveT: 0, stealthT: 0, critNext: 0, critNextT: 0, exposeT: 0, hitFlash: 0,
      cubes: 0, dmgMult: 1, gems: 0, kills: 0, dmgDealt: 0, healDone: 0,
      dash: null, rail: null, inBush: false, inGas: false, zoneBuff: false, spawnSlot: slot, spawnKind: kind, deadT: -99,
      avEl: null, lastHitBy: null, lastHitT: -99, combatT: -99, kvx: 0, kvy: 0, aimPt: null, gasTextT: 0, healTextT: 0, trailT: 0, regenAcc: 0,
      ai: {
        thinkT: 0, goalT: 0, fireDelay: rnd(0.45, 1.15), strafeDir: Math.random() < 0.5 ? -1 : 1, strafeT: rnd(0.6, 1.4),
        trackSid: -1, trackT: 0, fieldKey: '', field: null, fieldT: 0, stuckT: 0, stuckDirT: 0, stuckSide: 1,
        wanderT: 0, wanderX: x, wanderY: y, mode: 'idle', goalKind: '', goalX: x, goalY: y, jitter: Math.random() * 6.28,
        lastSeenSid: -1, lastSeenX: x, lastSeenY: y, lastSeenT: -99
      }
    };
  }

  function buildHudAvatars() {
    var ba = $('blueAvs'), ra = $('redAvs');
    ba.innerHTML = ''; ra.innerHTML = '';
    S.units.forEach(function (u) {
      var d = document.createElement('div'); d.className = 'tav';
      var im = document.createElement('img'); im.src = u.hero.imgIcon; im.alt = u.hero.name; im.draggable = false; d.appendChild(im);
      u.avEl = d;
      if (S.mode === 'gemgrab') { (u.team === 'blue' ? ba : ra).appendChild(d); }
      else ba.appendChild(d);
    });
  }

  function startMatch(mode, heroId) {
    S.mode = mode === 'showdown' ? 'showdown' : 'gemgrab';
    if (HERO_BY_ID[heroId]) S.heroId = heroId;
    S.screen = 'game'; S.paused = false; S.manual = false; S.timeScale = 1;
    S.t = 0; S.matchT = 0; S.hitstop = 0; S.shake = 0; S.flash = 0; S.result = null; S.seq = 1;
    S.finish = null; S.combo = { n: 0, t: -99 }; clearToast(); hideCallout();
    S.recordSaved = false; S.lastCallout = null;
    S.units = []; S.projs = []; S.fx = []; S.parts = []; S.texts = []; S.gems = []; S.cubes = [];
    S.pets = []; S.zones = []; S.vortices = []; S.beams = [];
    S.stats = { shots: 0, hits: 0, ults: 0, kills: 0, dmg: 0, gems: 0, heals: 0, crates: 0, cubes: 0 };
    S.cratesDestroyed = 0; S.player = null;
    input.mouseDown = false; input.keys = {}; input.aimDrag.active = false; input.touchMove = { x: 0, y: 0, active: false };
    if (knobL) knobL.style.transform = ''; if (knobR) knobR.style.transform = '';
    stickL.classList.remove('act'); stickR.classList.remove('act');

    buildCrates();

    var playerHero = HERO_BY_ID[S.heroId];
    var others = HEROES.filter(function (h) { return h.id !== S.heroId; });

    if (S.mode === 'gemgrab') {
      S.gg = { timer: 150, blue: 0, red: 0, cdBlue: -1, cdRed: -1, cdSide: null, spawnT: 0.35, spawned: 0, tickSec: -1, tickSecR: -1, hbT: 0, lastWipeT: -99 };
      S.sd = null;
      var picks = shuffle(others.slice());
      var bs = T.blueSpawns, rs = T.redSpawns;
      var p = makeUnit(playerHero, 'blue', true, bs[1][0], bs[1][1], 1, 'blue'); S.units.push(p); S.player = p;
      S.units.push(makeUnit(HERO_BY_ID[picks[0].id], 'blue', false, bs[0][0], bs[0][1], 0, 'blue'));
      S.units.push(makeUnit(HERO_BY_ID[picks[1].id], 'blue', false, bs[2][0], bs[2][1], 2, 'blue'));
      for (var i = 0; i < 3; i++) S.units.push(makeUnit(HERO_BY_ID[picks[2 + i].id], 'red', false, rs[i][0], rs[i][1], i, 'red'));
      // 초기 젬 3개 즉시 팝
      for (var g0 = 0; g0 < 3; g0++) spawnMineGem();
    } else {
      S.sd = { alive: 10, total: 10, gasT: 0, gasR: 900, delay: 8, shrinkDur: 66, maxR: 900, minR: 92, progress: 0, cubesDropped: 0 };
      S.gg = null;
      var sp = T.showdownSpawns, slotOrder = [0, 2, 3, 4, 5, 6, 7, 8, 9], si = 0;
      for (var k = 0; k < HEROES.length; k++) {
        var h = HEROES[k], isP = h.id === S.heroId;
        var idx = isP ? 1 : slotOrder[si++];
        var u = makeUnit(h, isP ? 'blue' : 'red', isP, sp[idx][0], sp[idx][1], idx, 'solo');
        u.aim = angTo(u.x, u.y, T.mineCx, T.mineCy);
        S.units.push(u); if (isP) S.player = u;
      }
    }

    S.cam.x = S.player.x; S.cam.y = S.player.y;
    S.zoom = calcZoom(S.view.w, S.view.h);
    buildHudAvatars();
    hudCache = {};

    document.body.dataset.screen = 'game';
    lobbyEl.classList.add('hidden'); hudEl.classList.remove('hidden');
    pauseOverlay.classList.add('hidden'); resultOverlay.classList.add('hidden');
    resultOverlay.querySelector('.result-panel').className = 'panel result-panel';
    cdBanner.classList.add('hidden');
    killfeedEl.innerHTML = '';
    hudTop.classList.toggle('showdown', S.mode === 'showdown');
    if (btnMute) btnMute.innerHTML = A.muted ? ICO_SND_OFF : ICO_SND_ON;

    A.unlock(); A.startMusic(); A.pauseMusic(false);
    if (A.muted) syncMuteIcon();
  }

  // =====================================================================
  //  젬 · 파워큐브
  // =====================================================================
  function randomMinePoint() {
    for (var tryN = 0; tryN < 24; tryN++) {
      var a = Math.random() * Math.PI * 2, r = rnd(70, 250);
      var x = T.mineCx + Math.cos(a) * r, y = T.mineCy + Math.sin(a) * r;
      if (x < 60 || y < 60 || x > MW - 60 || y > MH - 60) continue;
      if (T.blocksMoveAt(x, y)) continue;
      return [x, y];
    }
    return [T.mineCx - 190, T.mineCy];
  }
  function spawnMineGem() {
    var pt = randomMinePoint();
    var a = Math.atan2(pt[1] - T.mineCy, pt[0] - T.mineCx);
    S.gems.push({ x: T.mineCx + Math.cos(a) * 34, y: T.mineCy + Math.sin(a) * 34, vx: Math.cos(a) * rnd(130, 210), vy: Math.sin(a) * rnd(130, 210), z: 30, vz: rnd(190, 250), rot: rnd(6.28), pickupDelay: 0.3, age: 0, fresh: true });
    S.gg.spawned++;
    if (nearPlayerXY(T.mineCx, T.mineCy, 1000)) A.spawnGem();
  }
  function dropGem(x, y, vx, vy, delay) {
    S.gems.push({ x: x, y: y, vx: vx, vy: vy, z: 22, vz: rnd(140, 240), rot: rnd(6.28), pickupDelay: delay === undefined ? 0.3 : delay, age: 0 });
  }
  function dropCube(x, y) {
    S.cubes.push({ x: x, y: y, vx: rnd(-110, 110), vy: rnd(-110, 110), z: 16, vz: rnd(130, 210), rot: rnd(6.28), pickupDelay: 0.3, age: 0 });
  }
  function recomputeTeamGems() {
    if (!S.gg) return;
    var b = 0, r = 0;
    for (var i = 0; i < S.units.length; i++) {
      var u = S.units[i]; if (!u.alive) continue;
      if (u.team === 'blue') b += u.gems; else r += u.gems;
    }
    S.gg.blue = b; S.gg.red = r; S.gg.ground = S.gems.length;
  }

  function updatePickups(dt) {
    // --- 젬 물리 ---
    for (var i = S.gems.length - 1; i >= 0; i--) {
      var g = S.gems[i];
      g.age += dt; g.rot += dt * 2.2;
      if (g.pickupDelay > 0) g.pickupDelay -= dt;
      g.x += g.vx * dt; g.y += g.vy * dt;
      var f = Math.exp(-4.2 * dt); g.vx *= f; g.vy *= f;
      if (g.z > 0 || g.vz > 0) {
        g.vz -= 680 * dt; g.z += g.vz * dt;
        if (g.z <= 0) { g.z = 0; if (g.vz < -110) { g.vz = -g.vz * 0.42; } else g.vz = 0; }
      }
      var res = T.collideCircle(g.x, g.y, 10);
      g.x = clamp(res[0], 20, MW - 20); g.y = clamp(res[1], 20, MH - 20);
      // 자석 흡입: 가까이 온 유닛에게 젬이 빨려 들어가는 손맛
      if (g.pickupDelay <= 0 && g.z <= 8) {
        var mag = null, md2 = 88 * 88;
        for (var mi = 0; mi < S.units.length; mi++) {
          var mu = S.units[mi]; if (!mu.alive) continue;
          var du2 = dist2(mu.x, mu.y, g.x, g.y);
          if (du2 < md2) { md2 = du2; mag = mu; }
        }
        if (mag) {
          var mdx = mag.x - g.x, mdy = mag.y - g.y, ml = hyp(mdx, mdy) || 1;
          var pull = 1500 + (1 - Math.min(1, ml / 88)) * 1500;
          g.vx += (mdx / ml) * pull * dt; g.vy += (mdy / ml) * pull * dt;
          var msp = hyp(g.vx, g.vy); if (msp > 760) { g.vx = g.vx / msp * 760; g.vy = g.vy / msp * 760; }
          if (Math.random() < 0.45) addP({ x: g.x + rnd(-6, 6), y: g.y - 14 - g.z + rnd(-6, 6), vx: rnd(-30, 30), vy: rnd(-70, -20), life: 0.22, max: 0.22, size: rnd(2, 3.6), color: '#e2b6ff', shape: 'spark', rot: 0, vr: 0, grav: 0, drag: 2 });
        }
      }
      // 줍기
      if (g.pickupDelay <= 0 && g.z <= 6) {
        var taker = null;
        for (var u = 0; u < S.units.length; u++) {
          var un = S.units[u]; if (!un.alive) continue;
          if (dist2(un.x, un.y, g.x, g.y) < 30 * 30) { if (!taker || (un.isPlayer && dist2(un.x, un.y, g.x, g.y) <= dist2(taker.x, taker.y, g.x, g.y))) taker = un; }
        }
        if (taker) {
          taker.gems++;
          S.gems.splice(i, 1);
          recomputeTeamGems();
          addRing(g.x, g.y, 8, 42, 'rgba(200,150,255,.95)', 0.28, 4);
          addRing(g.x, g.y, 4, 22, 'rgba(255,255,255,.95)', 0.18, 3);
          addBurst(g.x, g.y - 8, 9, '#dfb3ff', 220, 0.34);
          S.fx.push({ type: 'pick', x: taker.x, y: taker.y - 34, color: '#d9a6ff', dur: 0.28, t: 0 });
          if (taker === S.player && S.hitstop < 0.012) S.hitstop = Math.max(S.hitstop, 0.012);
          if (taker.isPlayer) { S.stats.gems++; addText(taker.x, topOf(taker) - 24, '+1 젬', '#e6c8ff', 19, false); }
          if (S.mode === 'gemgrab') A.gem(taker.team === 'blue' ? S.gg.blue : S.gg.red);
          continue;
        }
      }
      if (g.age > 40) S.gems.splice(i, 1);
    }
    // --- 파워큐브 물리 ---
    for (var j = S.cubes.length - 1; j >= 0; j--) {
      var c = S.cubes[j];
      c.age += dt; c.rot += dt * 1.6;
      if (c.pickupDelay > 0) c.pickupDelay -= dt;
      c.x += c.vx * dt; c.y += c.vy * dt;
      var f2 = Math.exp(-4.2 * dt); c.vx *= f2; c.vy *= f2;
      if (c.z > 0 || c.vz > 0) {
        c.vz -= 680 * dt; c.z += c.vz * dt;
        if (c.z <= 0) { c.z = 0; if (c.vz < -100) c.vz = -c.vz * 0.4; else c.vz = 0; }
      }
      var rc = T.collideCircle(c.x, c.y, 12);
      c.x = clamp(rc[0], 20, MW - 20); c.y = clamp(rc[1], 20, MH - 20);
      if (c.pickupDelay <= 0 && c.z <= 4) {
        var eater = null;
        for (var v = 0; v < S.units.length; v++) {
          var uv = S.units[v]; if (!uv.alive) continue;
          if (dist2(uv.x, uv.y, c.x, c.y) < 34 * 34) { if (!eater || dist2(uv.x, uv.y, c.x, c.y) < dist2(eater.x, eater.y, c.x, c.y)) eater = uv; }
        }
        if (eater) {
          eater.cubes++; eater.dmgMult = 1 + 0.12 * eater.cubes;
          eater.maxHp += 380; eater.hp = Math.min(eater.maxHp, eater.hp + 380);
          S.cubes.splice(j, 1);
          addRing(eater.x, eater.y - 24, 10, 62, 'rgba(255,225,74,.95)', 0.32, 4);
          addRing(eater.x, eater.y - 24, 4, 30, 'rgba(255,255,255,.95)', 0.18, 3);
          addBurst(eater.x, eater.y - 26, 14, '#ffe14a', 240, 0.42);
          S.fx.push({ type: 'pick', x: eater.x, y: eater.y - 36, color: '#ffe14a', dur: 0.32, t: 0 });
          if (eater === S.player) { S.hitstop = Math.max(S.hitstop, 0.022); S.shake = Math.max(S.shake, 2.6); }
          if (eater.isPlayer) { S.stats.cubes++; addText(eater.x, topOf(eater) - 30, 'POWER UP!', '#ffe14a', 22, true); }
          if (nearPlayer(eater, 1000)) A.cube();
          continue;
        }
      }
      if (c.age > 60) S.cubes.splice(j, 1);
    }
  }

  // =====================================================================
  //  데미지 · 힐 · 크레이트 · 킬
  // =====================================================================
  function kbPush(t, vx, vy) { t.kvx += vx * 4; t.kvy += vy * 4; }

  function applyDamage(t, amount, src, o) {
    o = o || {};
    if (!t.alive) return 0;
    if (t.invulnT > 0) return 0;
    if (src && src !== t && S.mode === 'gemgrab' && src.team === t.team) return 0;
    var amt = amount;
    if (t.shield > 0) {
      var ab = Math.min(t.shield, amt); t.shield -= ab; amt -= ab;
      if (t.shield <= 0) addRing(t.x, t.y - 22, 40, 62, 'rgba(130,200,255,.9)', 0.25, 4);
    }
    if (amt <= 0) { addText(t.x, topOf(t) - 14, '차단', '#9fd8ff', 17, false); return 0; }
    amt = Math.round(amt);
    t.hp -= amt;
    t.hitFlash = 0.14;
    t.exposeT = Math.max(t.exposeT, 0.9);
    t.combatT = S.t;
    if (src && src !== t) {
      t.lastHitBy = src; t.lastHitT = S.t;
      src.dmgDealt += amt;
      if (src === S.player) { S.stats.dmg += amt; S.stats.hits++; }
      if (src.ultCharge < 1) {
        src.ultCharge = Math.min(1, src.ultCharge + Math.min(0.13, 0.04 + amt / 9000));
        if (src === S.player && src.ultCharge >= 1) onUltReady(src);
      }
    }
    if (o.kb && o.kb > 0) {
      var ka = (o.kbA !== undefined) ? o.kbA : angTo(src ? src.x : t.x, src ? src.y : t.y, t.x, t.y);
      kbPush(t, Math.cos(ka) * o.kb, Math.sin(ka) * o.kb);
    }
    // ---- 타격감: 방향성 임팩트 + 무게별 히트스톱/셰이크 + 데미지 숫자 ----
    var hvT = hOf(t), hvS = src && src.hero ? hOf(src) : null;
    var topY = topOf(t);
    var dir = (src && src !== t) ? angTo(src.x, src.y, t.x, t.y) : rnd(0, Math.PI * 2);
    var heavy = !!(o.crit || o.heavy || hvS && hvS.hsw === 'heavy' || amt >= 560);
    var near = nearPlayer(t, 780);
    addText(t.x + rnd(-18, 18), topY - 14 - rnd(0, 16), amt + (o.crit ? '!' : ''), o.crit ? '#ffe14a' : (t === S.player ? '#ff8f96' : '#ffffff'), o.crit ? 31 : 21, !!o.crit);
    if (near) {
      var hs = (hvS && hvS.hsw === 'heavy' ? 0.05 : hvS && hvS.hsw === 'medium' ? 0.035 : 0.024)
        + Math.min(0.028, amt / 32000) + (o.crit ? 0.03 : 0) + (o.heavy ? 0.012 : 0);
      S.hitstop = Math.max(S.hitstop, hs);
      var plr = S.player, dcam = plr ? dist(plr.x, plr.y, t.x, t.y) : 0;
      var shv = (heavy ? 7.2 : 3.4) + Math.min(4, amt / 240) + (o.crit ? 2.2 : 0);
      shv *= clamp(1 - dcam / 1400, 0.35, 1);
      S.shake = Math.max(S.shake, shv);
      if (o.crit || amt >= 700) S.flash = Math.max(S.flash, o.crit ? 0.2 : 0.12);
    }
    if (nearPlayer(t, 1100)) A.hit(!!o.crit);
    addImpact(t.x + Math.cos(dir) * 8, topY + (hvT.h || 120) * 0.46 + rnd(-8, 8), dir, o.crit ? '#ffe14a' : '#ffffff', !!o.crit, heavy, src && src.hero ? (src.hero.projColor || '#fff') : '#fff');
    if (t.hp <= 0) { t.hp = 0; killUnit(t, src); }
    return amt;
  }

  function healUnit(t, amount, src) {
    if (!t.alive) return 0;
    var amt = Math.round(amount);
    if (amt <= 0) return 0;
    var before = t.hp;
    t.hp = Math.min(t.maxHp, t.hp + amt);
    var real = Math.round(t.hp - before);
    if (real > 0) {
      if (src && src === S.player) S.stats.heals += real;
      if (src) src.healDone += real;
      addText(t.x + rnd(-8, 8), topOf(t) - 14, '+' + real, '#5cffc0', 19, false);
      addHealBurst(t.x, t.y - 30);
      if (nearPlayer(t, 900)) A.heal();
    }
    return real;
  }

  function hitCrate(c, dmg, src) {
    if (!c.alive) return;
    c.hp -= dmg; c.hitT = 0.22;
    addText(c.x + rnd(-8, 8), c.y - 30, Math.round(dmg), '#ffd27a', 13, false);
    spawnDebris(c.x + rnd(-10, 10), c.y + rnd(-10, 10), 3, '#c98b4a');
    if (src && src === S.player) { S.stats.dmg += Math.round(dmg); if (src.ultCharge < 1) src.ultCharge = Math.min(1, src.ultCharge + 0.012); }
    if (c.hp <= 0) destroyCrate(c, src);
  }

  function destroyCrate(c, src) {
    if (!c.alive) return;
    c.alive = false; c.hp = 0;
    T.setTile(c.tx, c.ty, FLOOR);
    spawnDebris(c.x, c.y, 16, '#c98b4a'); spawnDebris(c.x, c.y, 6, '#8f5c2c');
    addRing(c.x, c.y, 12, 66, 'rgba(255,225,170,.9)', 0.3, 5);
    if (nearPlayer(c, 1100)) A.crate();
    S.cratesDestroyed++;
    if (src === S.player) S.stats.crates++;
    if (S.mode === 'showdown') { S.sd.cubesDropped++; dropCube(c.x, c.y); }
    else if (Math.random() < 0.55) dropGem(c.x, c.y, rnd(-70, 70), rnd(-70, 70), 0.3);
  }

  function killUnit(v, killer) {
    if (!v.alive) return;
    v.alive = false; v.hp = 0; v.burst = null; v.dash = null; v.rail = null; v.stealthT = 0; v.stunT = 0; v.shield = 0;
    v.kvx = 0; v.kvy = 0;
    if (killer && killer !== v) killer.kills++;
    var streakN = 0;
    if (killer === S.player && v !== S.player) {
      S.stats.kills++;
      var cc = S.combo;
      cc.n = (S.t - cc.t <= 5.0) ? cc.n + 1 : 1;
      cc.t = S.t;
      streakN = cc.n;
      if (cc.n >= 2) showComboToast(cc.n);
    }
    if (v === S.player) S.combo.n = 0;
    if (S.mode === 'gemgrab') {
      v.deadT = S.t;
      var g = v.gems; v.gems = 0;
      for (var i = 0; i < g; i++) { var a = Math.random() * Math.PI * 2, sp = rnd(70, 190); dropGem(v.x, v.y, Math.cos(a) * sp, Math.sin(a) * sp, 0.35); }
      if (g > 0) addText(v.x, topOf(v) - 16, '젬 ' + g + '개 드롭!', '#dfb3ff', 19, false);
      v.respawnT = 3.0;
      recomputeTeamGems();
      // Day 8: 5초 안에 적 팀 3명 전원 다운 → 팀 전멸! 콜아웃 (스트릭 배너 뒤에 이어서)
      if (S.gg && v.team === 'red' && S.screen === 'game') {
        var allDown = true, redCnt = 0;
        for (var wi = 0; wi < S.units.length; wi++) {
          var wu = S.units[wi];
          if (wu.team !== 'red') continue;
          redCnt++;
          if (wu.alive || S.t - (wu.deadT === undefined ? -99 : wu.deadT) > 5.0) { allDown = false; break; }
        }
        if (allDown && redCnt >= 3 && S.gg.lastWipeT !== S.t) {
          S.gg.lastWipeT = S.t;
          var pwn = (killer === S.player) ? streakN : 0;
          showTeamWipe(pwn, pwn >= 2 ? 780 : 0);
        }
      }
    } else if (S.mode === 'showdown') {
      var cn = v.cubes; v.cubes = 0; v.dmgMult = 1;
      for (var j = 0; j < cn; j++) dropCube(v.x + rnd(-12, 12), v.y + rnd(-12, 12));
      if (cn > 0) addText(v.x, topOf(v) - 16, '큐브 ' + cn + '개 드롭!', '#ffe14a', 19, false);
    }
    addBurst(v.x, v.y - 30, 26, v.hero.roleColor, 430, 0.6);
    addBurst(v.x, v.y - 30, 12, '#ffe14a', 300, 0.4);
    addRing(v.x, v.y - 20, 10, 88, 'rgba(255,255,255,.95)', 0.34, 6);
    addRing(v.x, v.y - 20, 6, 58, v.hero.roleColor, 0.28, 5);
    S.fx.push({ type: 'shock', x: v.x, y: v.y - 24, color: v.hero.roleColor, dur: 0.3, t: 0 });
    if (nearPlayer(v, 900)) {
      S.hitstop = Math.max(S.hitstop, 0.085); S.shake = Math.max(S.shake, 11); S.flash = Math.max(S.flash, 0.15);
    } else { S.hitstop = Math.max(S.hitstop, 0.04); S.shake = Math.max(S.shake, 5); }
    if (nearPlayer(v, 1200)) A.explode(true);
    addKillFeed(killer, v);
    if (S.mode === 'showdown') {
      var place = S.sd.alive;
      S.sd.alive--;
      updateAvatarsDead();
      if (v === S.player) { endShowdown(false, place); return; }
      if (S.sd.alive <= 1 && S.player && S.player.alive) { endShowdown(true, 1); return; }
    } else {
      updateAvatarsDead();
      if (killer === S.player && v !== S.player) A.ultReady();
    }
  }

  function updateAvatarsDead() {
    for (var i = 0; i < S.units.length; i++) {
      var u = S.units[i];
      if (u.avEl) u.avEl.classList.toggle('dead', !u.alive);
    }
  }

  function respawnUnit(u) {
    if (S.mode !== 'gemgrab') return;
    var sp = u.team === 'blue' ? T.blueSpawns[u.spawnSlot % 3] : T.redSpawns[u.spawnSlot % 3];
    u.x = sp[0] + rnd(-14, 14); u.y = sp[1] + rnd(-14, 14);
    var r = T.collideCircle(u.x, u.y, u.r); u.x = r[0]; u.y = r[1];
    u.alive = true; u.hp = u.maxHp; u.ghostHp = u.maxHp; u.ammo = 3; u.reloadT = 0; u.stunT = 0; u.shield = 0;
    u.invulnT = 1.4; u.burst = null; u.dash = null; u.rail = null; u.kvx = 0; u.kvy = 0; u.gems = 0; u.exposeT = 0;
    u.stealthT = 0; u.overdriveT = 0; u.critNext = 0; u.deadT = -99;
    u.aim = u.team === 'blue' ? 0 : Math.PI;
    addRing(u.x, u.y - 20, 10, 64, u.team === 'blue' ? 'rgba(90,180,255,.95)' : 'rgba(255,110,110,.95)', 0.4, 5);
    updateAvatarsDead();
    if (u === S.player) { A.respawn(); input.mouseDown = false; }
  }

  // =====================================================================
  //  평타
  // =====================================================================
  function addProj(o) { o.dead = false; o.t = 0; o.hitSet = o.hitSet || {}; o.crit = o.crit || 0; S.projs.push(o); return o; }

  function aimPointFor(u, aim, maxR) {
    if (u.aimPt) { var pt = u.aimPt; u.aimPt = null; return pt; }
    if (u.isPlayer && !IS_TOUCH && input.mouseMoved) return [input.worldMx, input.worldMy];
    if (u.isPlayer && IS_TOUCH && input.aimDrag.active) {
      var d = lerp(130, maxR, clamp(input.aimDrag.power, 0.15, 1));
      return [u.x + Math.cos(aim) * d, u.y + Math.sin(aim) * d];
    }
    return [u.x + Math.cos(aim) * maxR * 0.78, u.y + Math.sin(aim) * maxR * 0.78];
  }

  function lobBomb(u, aim, big) {
    var maxR = big ? 520 : 430, minR = big ? 110 : 130;
    var pt = aimPointFor(u, aim, maxR);
    var dx = pt[0] - u.x, dy = pt[1] - u.y, d = hyp(dx, dy);
    if (d < 1) { dx = Math.cos(aim); dy = Math.sin(aim); d = 1; }
    if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; d = maxR; }
    if (d < minR) { dx = Math.cos(aim) * minR; dy = Math.sin(aim) * minR; d = minR; }
    var tx = clamp(u.x + dx, 26, MW - 26), ty = clamp(u.y + dy, 26, MH - 26);
    var dur = 0.42 + d / 1500;
    addProj({
      kind: big ? 'bigbomb' : 'bomb', sx: u.x, sy: u.y - 30, x: u.x, y: u.y, tx: tx, ty: ty, t: 0, dur: dur,
      z: 0, zMax: big ? 130 : 86, r: big ? 26 : 15, dmg: (big ? 1050 : 880), team: u.team, owner: u, crit: 0, big: !!big,
      fuse: 0, fuseMax: 2.5, landed: false, color: '#ff9d3c', rot: 0
    });
  }

  function spawnFrags(x, y, owner, mult) {
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4 + 0.15;
      addProj({ kind: 'frag', x: x, y: y, sx: x, sy: y, ang: a, dist: 215 + (i % 2) * 34, t: 0, dur: 0.48, z: 0, zMax: 66, r: 10, dmg: 380 * mult, team: owner ? owner.team : 'none', owner: owner, color: '#ff9d3c' });
    }
  }

  function meleeHit(u, aim, range, halfArc, dmg, o) {
    o = o || {};
    var any = false, mult = 1 + 0.12 * u.cubes;
    for (var i = 0; i < S.units.length; i++) {
      var t = S.units[i];
      if (!t.alive || !areEnemies(u, t)) continue;
      var d = dist(u.x, u.y, t.x, t.y);
      if (d > range + t.r) continue;
      var a = angTo(u.x, u.y, t.x, t.y);
      if (Math.abs(angDiff(a, aim)) > halfArc) continue;
      applyDamage(t, dmg * mult * (o.crit ? 2 : 1), u, { crit: !!o.crit, kbA: a, kb: o.kb || 0, heavy: !!o.crit });
      any = true;
    }
    for (var j = 0; j < S.crates.length; j++) {
      var c = S.crates[j]; if (!c.alive) continue;
      var dc = dist(u.x, u.y, c.x, c.y);
      if (dc > range + 30) continue;
      if (Math.abs(angDiff(angTo(u.x, u.y, c.x, c.y), aim)) > halfArc + 0.14) continue;
      hitCrate(c, dmg * 0.9 * (o.crit ? 2 : 1), u);
      any = true;
    }
    return any;
  }

  function doAttackTick(u, aim, idx, crit) {
    if (idx !== 0) crit = 0;
    var id = u.hero.id, mult = 1 + 0.12 * u.cubes, ca = Math.cos(aim), sa = Math.sin(aim);
    var ox = u.x + ca * 18, oy = u.y + sa * 18;
    var hvA = HV[id] || {};
    if (nearPlayer(u, 900)) spawnMuzzle(u, aim, hvA);
    if (u === S.player && hvA.shake) S.shake = Math.max(S.shake, hvA.shake);
    switch (id) {
      case 'brick':
        meleeHit(u, aim, 128, 1.05, 330, { kb: 190, crit: crit });
        addSlash(u.x, u.y - 22, aim, 128, 1.05, '#ffd27a', 0.22);
        break;
      case 'nox':
        addProj({ kind: 'shuriken', x: ox, y: oy, ang: aim, vx: ca * 640, vy: sa * 640, r: 16, dmg: 470, team: u.team, owner: u, life: 1.5, outDist: 290, traveled: 0, state: 'out', crit: crit, color: '#6ff6ff', spin: 0 });
        break;
      case 'morta':
        lobBomb(u, aim, false);
        break;
      case 'jet':
        addProj({ kind: 'drop', x: ox, y: oy, vx: ca * 980, vy: sa * 980, r: 9, dmg: 270, team: u.team, owner: u, life: 0.42, crit: crit, color: '#7fe4ff', kb: 50 });
        break;
      case 'veil':
        addProj({ kind: 'veil', x: ox, y: oy, vx: ca * 1150, vy: sa * 1150, r: 8, dmg: 360, dmgMax: 1400, team: u.team, owner: u, life: 0.72, distT: 0, crit: crit, color: '#ffe07a', pierceCrate: true });
        break;
      case 'miso':
        addProj({ kind: 'wave', x: ox, y: oy, vx: ca * 620, vy: sa * 620, r: 26, dmg: 480, heal: 430, team: u.team, owner: u, life: 0.47, crit: crit, color: '#ffe9a0', pierceCrate: true });
        break;
      case 'volt':
        addProj({ kind: 'volt', x: ox, y: oy, vx: ca * 760, vy: sa * 760, r: 11, dmg: 600, team: u.team, owner: u, life: 0.78, voltb: 1, crit: crit, color: '#ffe14a' });
        break;
      case 'tusk':
        meleeHit(u, aim, 122, 1.02, 560, { kb: 270, crit: crit });
        addSlash(u.x, u.y - 22, aim, 122, 1.02, '#ffb199', 0.22);
        break;
      case 'imp':
        for (var k = -1; k <= 1; k++) {
          var a2 = aim + k * 0.17;
          addProj({ kind: 'fire', x: ox, y: oy, vx: Math.cos(a2) * 700, vy: Math.sin(a2) * 700, r: 8, dmg: 310, team: u.team, owner: u, life: 0.43, crit: crit, color: '#ff9a2e' });
        }
        break;
      case 'bass':
        addProj({ kind: 'bass', x: ox, y: oy, vx: ca * 620, vy: sa * 620, r: 16, dmg: 520, team: u.team, owner: u, life: 0.6, bounce: 0, crit: crit, color: '#5cffc0' });
        break;
    }
  }

  function tryFire(u, aim) {
    if (!u.alive || S.paused || u.stunT > 0 || u.rail || u.dash) return false;
    if (u.ammo <= 0 || u.burst) return false;
    var hero = u.hero, kit = KIT[hero.id];
    u.ammo--; u.atk = 1; u.exposeT = Math.max(u.exposeT, 1.5);
    var crit = u.critNext > 0 ? 1 : 0;
    if (crit) { u.critNext = 0; u.critNextT = 0; if (u.stealthT > 0) u.stealthT = 0; }
    u.burst = { id: hero.id, left: kit.burst - 1, t: kit.tick, gap: kit.tick, aim: aim, crit: crit, n: kit.burst };
    if (nearPlayer(u, 1300)) A.shot(hero.id);
    if (u === S.player) S.stats.shots++;
    doAttackTick(u, aim, 0, crit);
    return true;
  }

  function updateBurst(u, dt) {
    if (!u.burst) return;
    u.burst.t -= dt;
    if (u.burst.t > 0) return;
    var b = u.burst;
    var idx = b.n - b.left;
    b.left--;
    doAttackTick(u, b.aim, idx, b.crit);
    u.atk = Math.max(u.atk, 0.9);
    if (b.left <= 0) u.burst = null; else b.t = b.gap;
  }

  function autoAimFire(u) {
    var hero = u.hero, tgt = findAutoTarget(u, hero.range * 1.08, false);
    if (tgt) {
      var a = angTo(u.x, u.y, tgt.x, tgt.y);
      if (hero.id === 'morta') u.aimPt = [tgt.x + tgt.vx * 0.35, tgt.y + tgt.vy * 0.35];
      input.touchAim = a; u.aim = a;
      return tryFire(u, a);
    }
    return tryFire(u, input.touchAim);
  }
  function castUltOrFire(u, ang) { return tryFire(u, ang); }

  function findAutoTarget(u, maxDist, enemiesOnly) {
    var best = null, bd = maxDist * maxDist;
    for (var i = 0; i < S.units.length; i++) {
      var o = S.units[i];
      if (!o.alive || !areEnemies(u, o)) continue;
      if (u === S.player && !isVisibleTo(u, o)) continue;
      var d2 = dist2(u.x, u.y, o.x, o.y);
      if (d2 < bd) { bd = d2; best = o; }
    }
    if (best || enemiesOnly) return best;
    var bc = null, bcd = Math.min(maxDist, 500); bcd *= bcd;
    for (var j = 0; j < S.crates.length; j++) {
      var c = S.crates[j]; if (!c.alive) continue;
      var cd = dist2(u.x, u.y, c.x, c.y);
      if (cd < bcd && T.losClear(u.x, u.y, c.x, c.y)) { bcd = cd; bc = c; }
    }
    return bc;
  }

  function refillAmmo(u, dt) {
    var iv = u.hero.reload;
    if (u.overdriveT > 0) iv = Math.max(0.1, iv * 0.2);
    if (u.ammo < 3) {
      u.reloadT += dt;
      if (u.reloadT >= iv) { u.reloadT -= iv; u.ammo++; if (u.ammo >= 3) { u.ammo = 3; u.reloadT = 0; } }
    } else u.reloadT = 0;
  }

  // =====================================================================
  //  궁극기
  // =====================================================================
  function castUlt(u, aim) {
    if (!u.alive || S.paused || u.ultCharge < 1 || u.stunT > 0 || u.rail || u.dash) return false;
    var hero = u.hero, mult = 1 + 0.12 * u.cubes;
    u.ultCharge = 0; u.atk = 1; u.exposeT = Math.max(u.exposeT, 2.0);
    if (u.stealthT > 0 && hero.id !== 'nox') u.stealthT = 0;
    if (nearPlayer(u, 1400)) A.ultCast(hero.id);
    if (u === S.player) S.stats.ults++;
    var ca = Math.cos(aim), sa = Math.sin(aim);
    switch (hero.id) {
      case 'brick':
        u.dash = { kind: 'brickSlam', vx: ca * 920, vy: sa * 920, t: 0, dur: 0.34 };
        break;
      case 'nox':
        u.stealthT = 2.4; u.critNext = 1; u.critNextT = 4.2;
        u.dash = { kind: 'noxDash', vx: ca * 1180, vy: sa * 1180, t: 0, dur: 0.26, ghostT: 0 };
        addRing(u.x, u.y - 20, 60, 8, 'rgba(60,220,255,.85)', 0.3, 5);
        addBurst(u.x, u.y - 26, 12, '#1d2c5c', 220, 0.4);
        break;
      case 'morta':
        lobBomb(u, aim, true);
        break;
      case 'jet':
        u.overdriveT = 5.0; u.ammo = 3; u.reloadT = 0;
        addRing(u.x, u.y - 22, 10, 86, 'rgba(255,225,74,.95)', 0.4, 6);
        addBurst(u.x, u.y - 26, 14, '#ffe14a', 260, 0.5);
        addText(u.x, topOf(u) - 22, 'OVERDRIVE!', '#ffe14a', 22, true);
        break;
      case 'veil':
        u.rail = { aim: aim, t: 0.7, dur: 0.7 };
        break;
      case 'miso': {
        var pt = aimPointFor(u, aim, 260);
        var dx = pt[0] - u.x, dy = pt[1] - u.y, d = hyp(dx, dy);
        if (d < 1) { dx = ca; dy = sa; d = 1; }
        var dd = clamp(d, 70, 260);
        var zx = clamp(u.x + dx / d * dd, 40, MW - 40), zy = clamp(u.y + dy / d * dd, 40, MH - 40);
        S.zones.push({ x: zx, y: zy, r: 140, t: 4.0, dur: 4.0, team: u.team, owner: u, acc: {}, kind: 'soup' });
        addRing(zx, zy, 20, 140, 'rgba(120,255,190,.9)', 0.35, 6);
        break;
      }
      case 'volt': {
        var pt2 = aimPointFor(u, aim, 460);
        var dx2 = pt2[0] - u.x, dy2 = pt2[1] - u.y, d2 = hyp(dx2, dy2);
        if (d2 < 1) { dx2 = ca; dy2 = sa; d2 = 1; }
        var dd2 = clamp(d2, 100, 460);
        var vx0 = clamp(u.x + dx2 / d2 * dd2, 30, MW - 30), vy0 = clamp(u.y + dy2 / d2 * dd2, 30, MH - 30);
        S.vortices.push({ x: vx0, y: vy0, t: 0, dur: 1.7, r: 180, dmg: 260, team: u.team, owner: u, hitSet: {} });
        addRing(vx0, vy0, 20, 180, 'rgba(60,215,255,.9)', 0.35, 6);
        break;
      }
      case 'tusk':
        u.shield = 1500; u.shieldT = 4.5;
        u.dash = { kind: 'tuskDash', vx: ca * 880, vy: sa * 880, t: 0, dur: 0.42, hitSet: {} };
        addRing(u.x, u.y - 22, 10, 74, 'rgba(130,200,255,.9)', 0.35, 5);
        break;
      case 'imp': {
        var used = false;
        for (var i = 0; i < 2; i++) {
          var pa = Math.random() * Math.PI * 2;
          S.pets.push({ x: u.x + Math.cos(pa) * 30, y: u.y + Math.sin(pa) * 30, vx: 0, vy: 0, r: 13, team: u.team, owner: u, t: 0, life: 6.0, bob: rnd(6.28), target: null, retargetT: 0 });
          addRing(u.x + Math.cos(pa) * 30, u.y + Math.sin(pa) * 30 - 10, 6, 40, 'rgba(255,150,60,.95)', 0.3, 4);
        }
        break;
      }
      case 'bass': {
        for (var b = 0; b < S.units.length; b++) {
          var t = S.units[b];
          if (!t.alive || !areEnemies(u, t)) continue;
          var dt2 = dist(u.x, u.y, t.x, t.y);
          if (dt2 > 320 + t.r) continue;
          if (Math.abs(angDiff(angTo(u.x, u.y, t.x, t.y), aim)) > 0.95) continue;
          applyDamage(t, 800 * mult, u, { kb: 520, kbA: angTo(u.x, u.y, t.x, t.y), heavy: true });
        }
        for (var c2 = 0; c2 < S.crates.length; c2++) {
          var cr = S.crates[c2]; if (!cr.alive) continue;
          var dc2 = dist(u.x, u.y, cr.x, cr.y);
          if (dc2 > 330) continue;
          if (Math.abs(angDiff(angTo(u.x, u.y, cr.x, cr.y), aim)) > 1.05) continue;
          hitCrate(cr, 700, u);
        }
        addSlash(u.x, u.y - 22, aim, 320, 0.95, '#5cffc0', 0.36);
        addSlash(u.x, u.y - 22, aim, 250, 0.9, '#ff5ad8', 0.3);
        addRing(u.x, u.y - 20, 20, 300, 'rgba(92,255,192,.75)', 0.36, 8);
        S.shake = Math.max(S.shake, 11); S.hitstop = Math.max(S.hitstop, 0.04);
        break;
      }
    }
    return true;
  }

  function finishDash(u, d) {
    var mult = 1 + 0.12 * u.cubes;
    if (d.kind === 'brickSlam') {
      for (var i = 0; i < S.units.length; i++) {
        var t = S.units[i];
        if (!t.alive || !areEnemies(u, t)) continue;
        if (dist(u.x, u.y, t.x, t.y) > 160 + t.r) continue;
        t.stunT = Math.max(t.stunT, 1.5);
        applyDamage(t, 900 * mult, u, { kb: 420, kbA: angTo(u.x, u.y, t.x, t.y), heavy: true });
        addText(t.x, topOf(t) - 16, '기절!', '#ffe14a', 19, false);
      }
      for (var c = 0; c < S.crates.length; c++) {
        var cr = S.crates[c]; if (!cr.alive) continue;
        if (dist(u.x, u.y, cr.x, cr.y) <= 165) hitCrate(cr, 700, u);
      }
      addExplosion(u.x, u.y, 150, true);
      addRing(u.x, u.y - 4, 20, 170, 'rgba(255,225,120,.95)', 0.36, 10);
      S.shake = Math.max(S.shake, 14); S.hitstop = Math.max(S.hitstop, 0.055);
      if (nearPlayer(u, 1400)) A.explode(true);
    } else if (d.kind === 'tuskDash') {
      for (var k = 0; k < S.units.length; k++) {
        var t2 = S.units[k];
        if (!t2.alive || !areEnemies(u, t2)) continue;
        if (dist(u.x, u.y, t2.x, t2.y) > 96) continue;
        applyDamage(t2, 620 * mult, u, { kb: 420, kbA: angTo(u.x, u.y, t2.x, t2.y), heavy: true });
      }
      for (var c3 = 0; c3 < S.crates.length; c3++) {
        var cr3 = S.crates[c3]; if (!cr3.alive) continue;
        if (dist(u.x, u.y, cr3.x, cr3.y) <= 92) hitCrate(cr3, 1200, u);
      }
      addRing(u.x, u.y - 6, 16, 104, 'rgba(255,190,150,.9)', 0.3, 7);
      S.shake = Math.max(S.shake, 9);
    } else if (d.kind === 'noxDash') {
      addBurst(u.x, u.y - 26, 10, '#25e6ff', 180, 0.3);
    }
  }

  function fireRail(u, aim) {
    var mult = 1 + 0.12 * u.cubes;
    var ca = Math.cos(aim), sa = Math.sin(aim), x1 = u.x, y1 = u.y, len = 1900;
    var x2 = u.x + ca * len, y2 = u.y + sa * len;
    S.beams.push({ x1: x1, y1: y1, x2: x2, y2: y2, t: 0, dur: 0.45, color: '#ffe07a' });
    for (var i = 0; i < S.units.length; i++) {
      var t = S.units[i];
      if (!t.alive || !areEnemies(u, t)) continue;
      var sd = segDist(t.x, t.y, x1, y1, x2, y2);
      if (sd.d < 26 + t.r) applyDamage(t, 1600 * mult, u, { kb: 160, kbA: aim, heavy: true, crit: false });
    }
    for (var c = 0; c < S.crates.length; c++) {
      var cr = S.crates[c]; if (!cr.alive) continue;
      var sd2 = segDist(cr.x, cr.y, x1, y1, x2, y2);
      if (sd2.d < 38) hitCrate(cr, 1500, u);
    }
    addBurst(x1 + ca * 30, y1 + sa * 30 - 8, 16, '#ffe07a', 420, 0.4);
    S.shake = Math.max(S.shake, 15); S.hitstop = Math.max(S.hitstop, 0.05);
    if (nearPlayer(u, 1500)) A.railFire();
  }

  // =====================================================================
  //  투사체 업데이트
  // =====================================================================
  function explode(x, y, radius, dmg, owner, o) {
    o = o || {};
    var mult = owner ? (1 + 0.12 * owner.cubes) : 1;
    var total = dmg * mult;
    for (var i = 0; i < S.units.length; i++) {
      var t = S.units[i];
      if (!t.alive) continue;
      if (owner && !areEnemies(owner, t)) continue;
      if (!owner && S.mode === 'gemgrab') continue;
      if (dist(x, y, t.x, t.y) > radius + t.r) continue;
      applyDamage(t, total, owner, { crit: !!o.crit, kb: o.kb || 120, kbA: angTo(x, y, t.x, t.y), heavy: true });
    }
    for (var c = 0; c < S.crates.length; c++) {
      var cr = S.crates[c]; if (!cr.alive) continue;
      if (dist(x, y, cr.x, cr.y) <= radius + 22) hitCrate(cr, total * 0.85, owner);
    }
    addExplosion(x, y, radius, !!o.big);
    if (nearPlayerWorld(x, y, 1200)) A.explode(!!o.big);
    S.shake = Math.max(S.shake, o.big ? 13 : 5.5);
    S.hitstop = Math.max(S.hitstop, o.big ? 0.05 : 0.018);
  }

  function damageCrateAtTile(tx, ty, dmg, src) {
    var c = S.crateMap[ty * COLS + tx];
    if (c && c.alive) { hitCrate(c, dmg, src); return true; }
    return false;
  }

  function updateProjectiles(dt) {
    for (var i = S.projs.length - 1; i >= 0; i--) {
      var p = S.projs[i];
      if (p.dead) { S.projs.splice(i, 1); continue; }
      var mult = p.owner ? (1 + 0.12 * p.owner.cubes) : 1;
      p.t += dt;

      if (p.kind === 'bomb' || p.kind === 'bigbomb') {
        if (!p.landed) {
          var k = Math.min(1, p.t / p.dur);
          p.x = lerp(p.sx, p.tx, k); p.y = lerp(p.sy, p.ty, k); p.z = 4 * p.zMax * k * (1 - k);
          if (k >= 1) {
            if (p.kind === 'bomb') {
              p.dead = true;
              explode(p.tx, p.ty, 80, 880 * mult, p.owner, { kb: 140, crit: p.crit });
            } else {
              p.landed = true; p.x = p.tx; p.y = p.ty; p.z = 0; p.fuse = p.fuseMax; p.t = 0;
            }
          }
        } else {
          p.fuse -= dt;
          if (p.fuse <= 0) {
            p.dead = true;
            explode(p.tx, p.ty, 170, 1050 * mult, p.owner, { kb: 360, big: true });
            spawnFrags(p.tx, p.ty, p.owner, mult);
          }
        }
        continue;
      }

      if (p.kind === 'frag') {
        var kf = Math.min(1, p.t / p.dur);
        p.x = p.sx + Math.cos(p.ang) * p.dist * kf; p.y = p.sy + Math.sin(p.ang) * p.dist * kf;
        p.z = 4 * p.zMax * kf * (1 - kf);
        if (kf >= 1) { p.dead = true; explode(p.x, p.y, 62, 380 * mult, p.owner, { kb: 160 }); }
        continue;
      }

      if (p.kind === 'shuriken') {
        p.spin += dt * 22;
        if (p.state === 'out') {
          var step = 640 * dt;
          p.x += Math.cos(p.ang) * step; p.y += Math.sin(p.ang) * step;
          p.traveled += step;
          if (T.blocksShotAt(p.x, p.y)) {
            var tt = T.tileTypeAt(p.x, p.y);
            if (tt === CRATE) damageCrateAtTile(Math.floor(p.x / TILE), Math.floor(p.y / TILE), p.dmg * 0.8 * mult, p.owner);
            p.x -= Math.cos(p.ang) * step; p.y -= Math.sin(p.ang) * step;
            p.state = 'back'; p.hitSet = {};
          } else if (p.traveled >= p.outDist) { p.state = 'back'; p.hitSet = {}; }
        } else {
          var ow = p.owner;
          if (!ow || !ow.alive) { p.dead = true; continue; }
          var dx = ow.x - p.x, dy = ow.y - p.y, d = hyp(dx, dy);
          if (d < 30) { p.dead = true; continue; }
          var sp2 = 760 * dt;
          p.x += dx / d * sp2; p.y += dy / d * sp2;
          p.ang = Math.atan2(dy, dx);
          if (T.blocksShotAt(p.x, p.y)) { p.x -= dx / d * sp2; p.y -= dy / d * sp2; }
        }
        // 적 · 상자 타격
        hitProjectileUnits(p, p.dmg * mult, { kb: 90, pierce: false, onCrateDmg: p.dmg * 0.8 * mult });
        continue;
      }

      // 직선형
      var nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;

      if (p.kind === 'volt') {
        var hx = T.blocksShotAt(nx, p.y), hy = T.blocksShotAt(p.x, ny);
        if (hx || hy) {
          if (hx) { damageCrateAtTile(Math.floor(nx / TILE), Math.floor(p.y / TILE), 220 * mult, p.owner); }
          if (hy) { damageCrateAtTile(Math.floor(p.x / TILE), Math.floor(ny / TILE), 220 * mult, p.owner); }
          if (p.voltb > 0) {
            p.voltb--;
            if (hx) p.vx = -p.vx;
            if (hy) p.vy = -p.vy;
            if (!hx && !hy) { p.vx = -p.vx; p.vy = -p.vy; }
            nx = p.x + p.vx * dt; ny = p.y + p.vy * dt;
            addBurst(p.x, p.y - 10, 7, '#ffe14a', 200, 0.25);
          } else { p.dead = true; addBurst(p.x, p.y - 10, 6, '#ffe14a', 160, 0.22); continue; }
        }
        p.x = nx; p.y = ny;
      } else {
        p.x = nx; p.y = ny;
      }

      // 사거리
      if (p.kind === 'veil') { p.distT = p.t * 1150; if (p.t >= p.life) { p.dead = true; continue; } }
      else if (p.t >= p.life) { p.dead = true; continue; }

      // 벽 / 상자
      if (T.blocksShotAt(p.x, p.y)) {
        var ttype = T.tileTypeAt(p.x, p.y);
        if (ttype === CRATE) {
          var tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
          var cd = p.crateDmg || (p.dmg * 0.8 * mult);
          damageCrateAtTile(tx, ty, cd, p.owner);
          if (!p.pierceCrate) {
            // 벽 뒤로 밀어내고 제거
            if (p.kind === 'bass' || p.kind === 'drop' || p.kind === 'fire') { p.dead = true; addBurst(p.x, p.y - 12, 5, p.color, 140, 0.2); continue; }
            if (p.kind !== 'veil') { p.dead = true; continue; }
          }
        } else {
          if (p.pierceCrate || p.kind === 'veil') { /* veil: 벽도 관통? 아니오 — 벽에서 멈춤 */ }
          p.dead = true;
          addBurst(p.x, p.y - 12, 5, p.color, 150, 0.2);
          continue;
        }
      }

      // 유닛 타격
      if (p.kind === 'wave') { waveHit(p, mult); continue; }
      if (p.kind === 'bass') {
        var hitB = hitProjectileUnits(p, p.dmg * mult, { kb: 110, pierce: false }, true);
        if (hitB) {
          p.dead = true;
          if (p.bounce < 2) chainBass(p, hitB, mult);
        }
        continue;
      }
      if (p.kind === 'veil') {
        hitProjectileUnits(p, p, { veil: true, mult: mult });
        continue;
      }
      hitProjectileUnits(p, p.dmg * mult, { kb: p.kb || 70, pierce: false, crit: p.crit });
    }
  }

  // 직선형 투사체 → 유닛 타격. 명중 시 true(첫 대상 반환용은 별도)
  function hitProjectileUnits(p, dmg, o, returnFirst) {
    o = o || {};
    var first = null;
    for (var i = 0; i < S.units.length; i++) {
      var t = S.units[i];
      if (!t.alive) continue;
      if (p.owner && !areEnemies(p.owner, t)) continue;
      if (!p.owner && S.mode === 'gemgrab') continue;
      if (p.hitSet && p.hitSet[t.sid]) continue;
      var rr = p.r + t.r;
      if (dist2(p.x, p.y, t.x, t.y) > rr * rr) continue;
      p.hitSet[t.sid] = true;
      if (o.veil) {
        var frac = clamp(p.distT / 760, 0, 1);
        var vd = lerp(p.dmg, p.dmgMax, frac) * o.mult * (p.crit ? 2 : 1);
        applyDamage(t, vd, p.owner, { crit: !!p.crit && frac > 0.55, kb: 80, kbA: p.ang !== undefined ? p.ang : angTo(p.x - p.vx, p.y - p.vy, p.x, p.y), heavy: frac > 0.5 });
        addBurst(t.x, t.y - 30, 6, '#ffe07a', 180, 0.25);
        first = t;
        continue; // pierce
      }
      applyDamage(t, dmg, p.owner, { crit: !!o.crit, kb: o.kb || 0, kbA: Math.atan2(p.vy, p.vx), heavy: (o.crit || dmg >= 600) });
      if (!first) first = t;
      if (!o.pierce) { p.dead = true; return t; }
    }
    // 상자 타격 (관통 아닌 경우만)
    if (!p.pierceCrate) {
      // 타일 검사에서 처리하므로 생략
    }
    return first;
  }

  function chainBass(p, from, mult) {
    var best = null, bd = 260 * 260;
    for (var i = 0; i < S.units.length; i++) {
      var t = S.units[i];
      if (!t.alive || t === from) continue;
      if (!areEnemies(p.owner, t)) continue;
      if (p.hitSet[t.sid]) continue;
      if (dist2(from.x, from.y, t.x, t.y) < bd) { bd = dist2(from.x, from.y, t.x, t.y); best = t; }
    }
    if (!best) return;
    addProj({
      kind: 'basschain', x: from.x, y: from.y, sx: from.x, sy: from.y, target: best, t: 0, dur: 0.16,
      r: 16, dmg: p.dmg * 0.75, bounce: p.bounce + 1, hitSet: p.hitSet, team: p.team, owner: p.owner, color: '#5cffc0', crit: 0
    });
  }

  function waveHit(p, mult) {
    for (var i = 0; i < S.units.length; i++) {
      var t = S.units[i];
      if (!t.alive || t === p.owner) continue;
      if (p.hitSet[t.sid]) continue;
      var rr = p.r + t.r;
      if (dist2(p.x, p.y, t.x, t.y) > rr * rr) continue;
      if (p.owner && areEnemies(p.owner, t)) {
        p.hitSet[t.sid] = true;
        applyDamage(t, p.dmg * mult, p.owner, { kb: 90, kbA: Math.atan2(p.vy, p.vx), crit: !!p.crit && p.t < 0.1 });
      } else if (p.owner && (isAlly(p.owner, t) || t === p.owner)) {
        p.hitSet[t.sid] = true;
        healUnit(t, p.heal * mult, p.owner);
      } else if (!p.owner && S.mode === 'showdown') {
        p.hitSet[t.sid] = true;
        applyDamage(t, p.dmg * mult, p.owner, { kb: 90, kbA: Math.atan2(p.vy, p.vx) });
      }
    }
    // 상자에도 소량
    if (T.blocksShotAt(p.x, p.y)) {
      var tt = T.tileTypeAt(p.x, p.y);
      if (tt === CRATE) damageCrateAtTile(Math.floor(p.x / TILE), Math.floor(p.y / TILE), p.dmg * 0.5 * mult, p.owner);
    }
  }

  function updateBassChains(dt) {
    for (var i = S.projs.length - 1; i >= 0; i--) {
      var p = S.projs[i];
      if (p.kind !== 'basschain') continue;
      p.t += dt;
      var k = Math.min(1, p.t / p.dur);
      var tg = p.target;
      var txp = tg ? tg.x : p.sx, typ = tg ? tg.y : p.sy;
      p.x = lerp(p.sx, txp, k); p.y = lerp(p.sy, typ, k);
      if (k >= 1) {
        p.dead = true;
        if (tg && tg.alive && !p.hitSet[tg.sid] && p.owner) {
          p.hitSet[tg.sid] = true;
          applyDamage(tg, p.dmg, p.owner, { kb: 90, kbA: angTo(p.sx, p.sy, txp, typ) });
          addRing(tg.x, tg.y - 24, 30, 12, 'rgba(92,255,192,.9)', 0.22, 4);
          if (p.bounce < 2) chainBass(p, tg, 1);
        }
      }
    }
  }

  // =====================================================================
  //  유닛 업데이트
  // =====================================================================
  function updateUnitTimers(u, dt) {
    if (u.invulnT > 0) u.invulnT -= dt;
    if (u.exposeT > 0) u.exposeT -= dt;
    if (u.hitFlash > 0) u.hitFlash -= dt;
    if (u.atk > 0) u.atk = Math.max(0, u.atk - dt * 5.5);
    if (u.shieldT > 0) { u.shieldT -= dt; if (u.shieldT <= 0) u.shield = 0; }
    if (u.overdriveT > 0) u.overdriveT = Math.max(0, u.overdriveT - dt);
    if (u.stealthT > 0) u.stealthT = Math.max(0, u.stealthT - dt);
    if (u.critNextT > 0) { u.critNextT -= dt; if (u.critNextT <= 0) u.critNext = 0; }
    if (u.stunT > 0) { u.stunT -= dt; if (u.stunT < 0) u.stunT = 0; }
    u.ghostHp += (u.hp - u.ghostHp) * Math.min(1, dt * 4);
    if (u.alive && u.ultCharge < 1) {
      u.ultCharge = Math.min(1, u.ultCharge + 0.012 * dt);
      if (u === S.player && u.ultCharge >= 1) onUltReady(u);
    }
    // 전투 이탈 회복: 3초간 피해를 받지 않으면 초당 최대 체력의 5%를 회복
    if (u.alive && u.hp < u.maxHp && S.t - u.combatT > 3.0) {
      var rg = Math.min(u.maxHp - u.hp, u.maxHp * 0.05 * dt);
      u.hp += rg; u.regenAcc += rg;
      if (u.regenAcc >= u.maxHp * 0.03) {
        u.regenAcc = 0;
        addP({ x: u.x + rnd(-14, 14), y: u.y - rnd(18, 46), vx: rnd(-8, 8), vy: rnd(-70, -42), life: 0.55, max: 0.55, size: rnd(3, 4.6), color: '#5cffc0', shape: 'plus', rot: 0, vr: 0, grav: -18, drag: 0.6 });
      }
    }
    u.inBush = u.alive && T.isBushAt(u.x, u.y);
    // Day 8: 궁극기 완충 오라 불티 (플레이어 발밑에서 골드·시안으로 피어오름)
    if (u === S.player && u.alive && u.ultCharge >= 1) {
      u.auraT = (u.auraT || 0) - dt;
      if (u.auraT <= 0) {
        u.auraT = 0.11;
        addP({ x: u.x + rnd(-24, 24), y: u.y - rnd(0, 10), vx: rnd(-9, 9), vy: rnd(-52, -26), life: 0.52, max: 0.52, size: rnd(2.2, 3.8), color: Math.random() < 0.5 ? '#ffe14a' : '#25e6ff', shape: 'spark', rot: rnd(6.28), vr: 0, grav: -24, drag: 1.3 });
      }
    }
  }

  function updateUnit(u, dt) {
    if (!u.alive) {
      if (S.mode === 'gemgrab') { u.respawnT -= dt; if (u.respawnT <= 0) respawnUnit(u); }
      return;
    }
    updateUnitTimers(u, dt);
    refillAmmo(u, dt);
    updateBurst(u, dt);

    // ---- 스턴 ----
    if (u.stunT > 0) {
      u.walk = lerp(u.walk, 0, Math.min(1, dt * 10));
      u.vx = 0; u.vy = 0;
      u.phase += dt * 2;
    } else if (u.dash) {
      // ---- 돌진 ----
      var d = u.dash; d.t += dt;
      var res = T.collideCircle(u.x + d.vx * dt, u.y + d.vy * dt, u.r);
      var moved = dist(u.x, u.y, res[0], res[1]);
      u.x = res[0]; u.y = res[1];
      u.aim = Math.atan2(d.vy, d.vx);
      u.walk = 1; u.phase += dt * 17;
      u.trailT -= dt;
      if (u.trailT <= 0) {
        u.trailT = 0.028;
        if (d.kind === 'noxDash') S.fx.push({ type: 'ghost', x: u.x, y: u.y, hero: u.hero, aim: u.aim, t: 0, dur: 0.3, phase: u.phase, atk: 0, tint: '#25e6ff', color: 'rgba(37,230,255,.55)' });
        addP({ x: u.x + rnd(-10, 10), y: u.y + rnd(-2, 8), vx: rnd(-40, 40), vy: rnd(-70, -10), life: 0.36, max: 0.36, size: rnd(6, 13), color: d.kind === 'noxDash' ? 'rgba(40,210,255,.5)' : 'rgba(232,220,196,.55)', shape: 'smoke', rot: rnd(6.28), vr: rnd(-2, 2), grav: -20, drag: 2.2 });
      }
      if (d.kind === 'tuskDash') {
        for (var c = 0; c < S.crates.length; c++) { var cr = S.crates[c]; if (cr.alive && dist(u.x, u.y, cr.x, cr.y) < 60) hitCrate(cr, 9999, u); }
        for (var k = 0; k < S.units.length; k++) {
          var tt = S.units[k];
          if (!tt.alive || !areEnemies(u, tt) || d.hitSet[tt.sid]) continue;
          if (dist(u.x, u.y, tt.x, tt.y) < u.r + tt.r + 12) {
            d.hitSet[tt.sid] = true;
            applyDamage(tt, 620 * (1 + 0.12 * u.cubes), u, { kb: 420, kbA: angTo(u.x, u.y, tt.x, tt.y), heavy: true });
          }
        }
        if (S.screen !== 'game' || S.finish) return;
      }
      if (d.t >= d.dur || moved < Math.abs(d.vx) * dt * 0.2) { finishDash(u, d); u.dash = null; }
      return;
    } else {
      // ---- 이동 ----
      var dx = 0, dy = 0;
      if (u.isPlayer) {
        var kk = input.keys;
        if (kk.KeyA || kk.ArrowLeft) dx -= 1;
        if (kk.KeyD || kk.ArrowRight) dx += 1;
        if (kk.KeyW || kk.ArrowUp) dy -= 1;
        if (kk.KeyS || kk.ArrowDown) dy += 1;
        dx += input.touchMove.x; dy += input.touchMove.y;
        var l = hyp(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      } else {
        var mv = updateBot(u, dt);
        dx = mv[0]; dy = mv[1];
      }
      var sp = speedOf(u);
      u.vx = dx * sp; u.vy = dy * sp;
      var r2 = T.collideCircle(u.x + (u.vx + u.kvx) * dt, u.y + (u.vy + u.kvy) * dt, u.r);
      u.x = r2[0]; u.y = r2[1];
      if (u.kvx || u.kvy) {
        var kf = Math.exp(-7 * dt); u.kvx *= kf; u.kvy *= kf;
        if (Math.abs(u.kvx) < 5) u.kvx = 0; if (Math.abs(u.kvy) < 5) u.kvy = 0;
      }
      var moving = hyp(dx, dy) > 0.08;
      u.walk = lerp(u.walk, moving ? 1 : 0, Math.min(1, dt * 10));
      if (moving) u.phase += dt * 11 * (sp / 220);
    }

    // ---- 조준 · 발사 ----
    if (u.isPlayer) {
      if (!u.rail) u.aim = playerAimAngle();
      if (!IS_TOUCH && input.mouseDown && !u.rail) tryFire(u, u.aim);
    }
    // ---- 베일 레일샷 조준 ----
    if (u.rail) {
      u.rail.t -= dt;
      if (u.rail.t <= 0) { var a = u.rail.aim; u.rail = null; fireRail(u, a); }
    }
    // ---- 제트 오버드라이브 잔상 ----
    if (u.overdriveT > 0) {
      u.trailT -= dt;
      if (u.trailT <= 0) {
        u.trailT = 0.055;
        addP({ x: u.x + rnd(-8, 8), y: u.y - rnd(4, 40), vx: rnd(-20, 20), vy: rnd(-90, -40), life: 0.3, max: 0.3, size: rnd(3, 6), color: '#ffe14a', shape: 'spark', rot: rnd(6.28), vr: 0, grav: -40, drag: 1.5 });
      }
    }
  }

  function separateUnits(dt) {
    var n = S.units.length;
    for (var i = 0; i < n; i++) {
      var a = S.units[i]; if (!a.alive || a.dash) continue;
      for (var j = i + 1; j < n; j++) {
        var b = S.units[j]; if (!b.alive || b.dash) continue;
        if (a.stealthT > 0 || b.stealthT > 0) continue;
        var dx = b.x - a.x, dy = b.y - a.y, minD = a.r + b.r - 4;
        var d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD || d2 < 0.001) continue;
        var d = Math.sqrt(d2), push = (minD - d) * 0.5;
        var ux = dx / d, uy = dy / d;
        var ra = T.collideCircle(a.x - ux * push, a.y - uy * push, a.r);
        var rb = T.collideCircle(b.x + ux * push, b.y + uy * push, b.r);
        a.x = ra[0]; a.y = ra[1]; b.x = rb[0]; b.y = rb[1];
      }
    }
  }

  // =====================================================================
  //  스마트 봇 AI
  // =====================================================================
  function nearestCrate(u, maxD) {
    var best = null, bd = maxD * maxD;
    for (var i = 0; i < S.crates.length; i++) {
      var c = S.crates[i]; if (!c.alive) continue;
      var d2 = dist2(u.x, u.y, c.x, c.y);
      if (d2 < bd) { bd = d2; best = c; }
    }
    return best;
  }
  function nearestGemTo(u, maxD) {
    var best = null, bd = maxD * maxD;
    for (var i = 0; i < S.gems.length; i++) {
      var g = S.gems[i]; if (g.pickupDelay > 0.4) continue;
      var d2 = dist2(u.x, u.y, g.x, g.y);
      if (d2 < bd) { bd = d2; best = g; }
    }
    return best;
  }
  function nearestCubeTo(u, maxD) {
    var best = null, bd = maxD * maxD;
    for (var i = 0; i < S.cubes.length; i++) {
      var c = S.cubes[i]; if (c.pickupDelay > 0.5) continue;
      var d2 = dist2(u.x, u.y, c.x, c.y);
      if (d2 < bd) { bd = d2; best = c; }
    }
    return best;
  }
  function norm(x, y) { var l = hyp(x, y); return l > 1 ? [x / l, y / l] : [x, y]; }

  function dirToGoal(u, tx, ty) {
    var dd = dist(u.x, u.y, tx, ty);
    if (dd < 24) return [0, 0];
    if (dd < 170 && T.losClear(u.x, u.y, tx, ty)) return [(tx - u.x) / dd, (ty - u.y) / dd];
    var ai = u.ai, ttx = Math.floor(tx / TILE), tty = Math.floor(ty / TILE);
    var key = ttx + ',' + tty;
    if (ai.fieldKey !== key || ai.fieldT <= 0) { ai.field = T.bfsField(ttx, tty); ai.fieldKey = key; ai.fieldT = 0.75; }
    var d = T.pathDir(ai.field, u.x, u.y);
    if (d) return d;
    return [(tx - u.x) / dd, (ty - u.y) / dd];
  }

  // ---------- AI 보조: 아군 위치 · 기지 · 힐러 ----------
  function findHealerAlly(u) {
    if (S.mode !== 'gemgrab') return null;
    for (var i = 0; i < S.units.length; i++) {
      var a = S.units[i];
      if (a !== u && a.alive && a.team === u.team && a.hero.id === 'miso') return a;
    }
    return null;
  }
  function teamBase(u) {
    return u.team === 'blue' ? [T.blueSpawns[1][0] + 36, T.blueSpawns[1][1]] : [T.redSpawns[1][0] - 36, T.redSpawns[1][1]];
  }
  // 안전 거점: 아군 측(기지 방향) + 젬 없는/탱커 아군 근처
  function safeAnchor(u) {
    var base = teamBase(u), best = null, bs = 1e9;
    for (var i = 0; i < S.units.length; i++) {
      var a = S.units[i];
      if (a === u || !a.alive || a.team !== u.team) continue;
      var sc = dist(a.x, a.y, base[0], base[1]) + a.gems * 130 - ((a.hero.id === 'brick' || a.hero.id === 'tusk') ? 90 : 0) + (a.hp < a.maxHp * 0.4 ? 280 : 0);
      if (sc < bs) { bs = sc; best = a; }
    }
    if (best) return [lerp(best.x, base[0], 0.42), lerp(best.y, base[1], 0.42)];
    return base;
  }
  // 광산 주변 부쉬를 유닛별로 나눠 배정 (한 곳에 뭉치지 않게)
  function mineBushFor(u) {
    if (MINE_BUSHES.length > 1) return MINE_BUSHES[(u.sid + (u.team === 'red' ? 1 : 0)) % MINE_BUSHES.length];
    return [MINE_BUSH[0], MINE_BUSH[1]];
  }

  // ---------- 사거리 카이팅 방향 ----------
  // 근접: 사거리 안에서 선회 + 재장전 땐 때리고 빠지기 / 원거리: 유지 밴드 + 벽 몰림 회피 + 재장전 이탈
  function kiteDir(u, enemy, ed, kit) {
    var ai = u.ai;
    var ax = (enemy.x - u.x) / (ed || 1), ay = (enemy.y - u.y) / (ed || 1);
    var melee = !!kit.melee;
    var eKit = KIT[enemy.hero.id] || {};
    var desired = melee ? 86 : clamp(kit.range * 0.8, 150, 520);
    if (!melee && eKit.melee) desired = Math.max(desired, 250);   // 근접 적 상대로는 넉넉히 띄우기
    var reloading = u.ammo === 0 && u.reloadT < u.hero.reload * 0.8;
    if (!melee && reloading) desired += 80;                        // 장전 중엔 더 멀리
    var side = ai.strafeDir;
    var px = -ay * side, py = ax * side;
    var probe = T.collideCircle(u.x + px * 54, u.y + py * 54, u.r);
    if (dist(probe[0], probe[1], u.x, u.y) < 26) { side = -side; px = -px; py = -py; ai.strafeDir = side; }
    if (melee) {
      if (ed > desired + 26) {
        if (T.losClear(u.x, u.y, enemy.x, enemy.y)) return norm(ax + px * 0.3, ay + py * 0.3);
        return dirToGoal(u, enemy.x, enemy.y);
      }
      if (reloading && ed < 124) return norm(-ax * 0.85 + px * 0.55, -ay * 0.85 + py * 0.55);
      return norm(ax * 0.16 + px * 0.95, ay * 0.16 + py * 0.95);
    }
    if (ed > desired + 44) {
      if (T.losClear(u.x, u.y, enemy.x, enemy.y)) return norm(ax * 0.86 + px * 0.34, ay * 0.86 + py * 0.34);
      return dirToGoal(u, enemy.x, enemy.y);
    }
    if (ed < desired - 58) {
      var bk = norm(-ax * 0.92 + px * 0.5, -ay * 0.92 + py * 0.5);
      var rb = T.collideCircle(u.x + bk[0] * 46, u.y + bk[1] * 46, u.r);
      if (dist(rb[0], rb[1], u.x, u.y) < 22) bk = norm(px, py);
      return bk;
    }
    var drift = (ed - desired) / 90;
    return norm(px * 0.9 + ax * drift * 0.55, py * 0.9 + ay * drift * 0.55);
  }

  function updateBot(u, dt) {
    var ai = u.ai, hero = u.hero, kit = KIT[hero.id];
    ai.goalT -= dt; ai.fireDelay -= dt; ai.strafeT -= dt; ai.fieldT -= dt; ai.wanderT -= dt; ai.stuckDirT -= dt;
    if (ai.strafeT <= 0) { ai.strafeT = rnd(0.7, 1.6); ai.strafeDir = Math.random() < 0.5 ? -1 : 1; }

    // ---- 인식: 시야가 트인 적만 (부쉬에 숨은 적은 못 본다) ----
    var enemy = null, ed = 1e9;
    for (var i = 0; i < S.units.length; i++) {
      var o = S.units[i];
      if (!o.alive || !areEnemies(u, o)) continue;
      if (!isVisibleTo(u, o)) continue;
      var d = dist(u.x, u.y, o.x, o.y);
      if (d > 640) continue;
      if (d < ed) { ed = d; enemy = o; }
    }
    if (enemy) {
      if (ai.trackSid !== enemy.sid) { ai.trackSid = enemy.sid; ai.trackT = 0; }
      ai.trackT += dt;
      ai.lastSeenSid = enemy.sid; ai.lastSeenX = enemy.x; ai.lastSeenY = enemy.y; ai.lastSeenT = S.t;
    } else { ai.trackSid = -1; ai.trackT = 0; }

    // 부쉬 매복 피격: 보이지 않는 곳에서 맞으면 공격자 방향을 추적
    var unseen = null;
    if (u.lastHitBy && u.lastHitBy.alive && u.lastHitBy !== u && (S.t - u.lastHitT) < 1.0) {
      if (!isVisibleTo(u, u.lastHitBy)) unseen = u.lastHitBy;
    }
    // 부쉬로 사라진 적: 최근 목격 지점을 향해 견제 사격
    var ghost = null;
    if (!enemy && !unseen && ai.lastSeenSid >= 0 && (S.t - ai.lastSeenT) < 1.5) {
      for (var gi = 0; gi < S.units.length; gi++) {
        var gs = S.units[gi];
        if (gs.sid === ai.lastSeenSid && gs.alive && areEnemies(u, gs) && !isVisibleTo(u, gs)) { ghost = gs; break; }
      }
    }

    var crate = nearestCrate(u, 620); var crateD = crate ? dist(u.x, u.y, crate.x, crate.y) : 1e9;
    var pickup = null, pd = 1e9;
    if (S.mode === 'gemgrab') { var g = nearestGemTo(u, 820); if (g) { pickup = g; pd = dist(u.x, u.y, g.x, g.y); } }
    else { var cb = nearestCubeTo(u, 460); if (cb) { pickup = cb; pd = dist(u.x, u.y, cb.x, cb.y); } }

    var mx = 0, my = 0, mode = 'idle';
    var center = { x: T.mineCx, y: T.mineCy };
    var hpFrac = u.hp / u.maxHp;
    var lowHp = hpFrac < 0.34;
    var underFire = (S.t - u.lastHitT) < 1.1;
    var healer = findHealerAlly(u);

    if (S.mode === 'gemgrab') {
      var teamTotal = u.team === 'blue' ? S.gg.blue : S.gg.red;
      var engageR = Math.max(kit.range * 1.05, 190);
      var enemyThreat = !!enemy && ed < engageR + 70;
      // 젬 보유: 3개 이상 또는 팀 유지 임박(9개)·피격 시 아군 측(기지·아군 뒤)으로 안전 이동
      var carry = u.gems > 0 && (u.gems >= 3 || teamTotal >= 9 || (underFire && u.gems >= 2));
      var wantRetreat = lowHp && (underFire || (!!enemy && ed < kit.range * 1.1 + 70) || u.inGas);

      if (unseen && !enemy) {
        // 부쉬 매복 반격: 공격자 반대 옆으로 빠지며 반격
        var ua2 = angTo(u.x, u.y, unseen.x, unseen.y);
        var ux2 = Math.cos(ua2), uy2 = Math.sin(ua2);
        mx = -ux2 * 0.5 - uy2 * ai.strafeDir * 0.8; my = -uy2 * 0.5 + ux2 * ai.strafeDir * 0.8;
        mode = 'ambushReact';
      } else if (wantRetreat) {
        if (healer) {
          // 힐러(미소)에게 합류해 회복
          var hdx = healer.x - u.x, hdy = healer.y - u.y, hdd = hyp(hdx, hdy);
          if (hdd < 56 && enemy) {
            var ea0 = angTo(u.x, u.y, enemy.x, enemy.y);
            mx = -Math.cos(ea0) * 0.6; my = -Math.sin(ea0) * 0.6;
          } else { var hd = dirToGoal(u, healer.x, healer.y); mx = hd[0]; my = hd[1]; }
          mode = 'heal';
        } else {
          var an = safeAnchor(u);
          var rd = dirToGoal(u, an[0], an[1]);
          mx = rd[0]; my = rd[1];
          if (dist(u.x, u.y, an[0], an[1]) < 70 && enemy) {
            var ea1 = angTo(u.x, u.y, enemy.x, enemy.y);
            mx = -Math.sin(ea1) * ai.strafeDir * 0.8 - Math.cos(ea1) * 0.25;
            my = Math.cos(ea1) * ai.strafeDir * 0.8 - Math.sin(ea1) * 0.25;
          }
          mode = 'retreat';
        }
      } else if (carry) {
        var anc = safeAnchor(u);
        if (dist(u.x, u.y, anc[0], anc[1]) > 64) { var cdg = dirToGoal(u, anc[0], anc[1]); mx = cdg[0]; my = cdg[1]; }
        else {
          var ce = enemy ? angTo(u.x, u.y, enemy.x, enemy.y) : Math.PI;
          mx = -Math.sin(ce) * ai.strafeDir * 0.8; my = Math.cos(ce) * ai.strafeDir * 0.8;
        }
        mode = 'carry';
      } else if (enemy && ed < engageR) {
        var cd2 = kiteDir(u, enemy, ed, kit);
        if (u.gems > 0) {
          // 젬을 들고 싸울 땐 카이팅에 아군 쪽(기지 방향) 복귀 성분을 섞는다
          var cAnc = safeAnchor(u);
          var bg = dirToGoal(u, cAnc[0], cAnc[1]);
          var bm = norm(cd2[0] * 0.72 + bg[0] * 0.5, cd2[1] * 0.72 + bg[1] * 0.5);
          mx = bm[0]; my = bm[1];
        } else { mx = cd2[0]; my = cd2[1]; }
        mode = 'fight';
      } else if (pickup) {
        var dd2 = dirToGoal(u, pickup.x, pickup.y);
        mx = dd2[0]; my = dd2[1]; mode = 'gem';
      } else {
        // 광산 주변 부쉬 매복 대기 (유닛별 분산)
        var waitPt = mineBushFor(u);
        var dw = dist(u.x, u.y, waitPt[0], waitPt[1]);
        if (dw > 36) { var dwd = dirToGoal(u, waitPt[0], waitPt[1]); mx = dwd[0]; my = dwd[1]; }
        else { mx = Math.cos(S.t * 0.7 + ai.jitter) * 0.18; my = Math.sin(S.t * 0.7 + ai.jitter) * 0.18; }
        mode = 'mine';
      }
      // 부쉬 매복: 숨어 있는 동안 거의 움직이지 않고 사거리 안으로 들어오길 기다림
      if (u.inBush && u.exposeT <= 0 && enemy && !carry && !wantRetreat && mode !== 'ambushReact') { mx *= 0.15; my *= 0.15; mode = 'ambush'; }
    } else {
      // ---------- 솔로 쇼다운 ----------
      var sd = S.sd;
      var dc = dist(u.x, u.y, center.x, center.y);
      var safeR = Math.max(60, sd.gasR - 40);
      if (dc > safeR) {
        // 독가스 탈출
        var aC = angTo(center.x, center.y, u.x, u.y);
        var gx = center.x + Math.cos(aC) * (safeR * 0.7), gy = center.y + Math.sin(aC) * (safeR * 0.7);
        var gd = dirToGoal(u, gx, gy); mx = gd[0]; my = gd[1]; mode = 'gas';
      } else if (unseen && !enemy) {
        var ua3 = angTo(u.x, u.y, unseen.x, unseen.y);
        var ux3 = Math.cos(ua3), uy3 = Math.sin(ua3);
        mx = -ux3 * 0.5 - uy3 * ai.strafeDir * 0.8; my = -uy3 * 0.5 + ux3 * ai.strafeDir * 0.8;
        mode = 'ambushReact';
      } else if (lowHp && enemy && ed < 520) {
        // 저체력: 적 반대 + 안전지대 중심 쪽으로 이탈해 회복
        var fa = angTo(u.x, u.y, enemy.x, enemy.y);
        var toC = angTo(u.x, u.y, center.x, center.y);
        var fn = norm(-Math.cos(fa) * 0.8 + Math.cos(toC + ai.strafeDir * 0.7) * 0.6, -Math.sin(fa) * 0.8 + Math.sin(toC + ai.strafeDir * 0.7) * 0.6);
        var fr = T.collideCircle(u.x + fn[0] * 44, u.y + fn[1] * 44, u.r);
        if (dist(fr[0], fr[1], u.x, u.y) < 22) fn = norm(-Math.sin(fa) * ai.strafeDir, Math.cos(fa) * ai.strafeDir);
        mx = fn[0]; my = fn[1]; mode = 'retreat';
      } else if (lowHp && hpFrac < 0.25 && !enemy) {
        // 적이 안 보이면 조용히 숨으며 회복 대기
        mx = Math.cos(S.t * 0.5 + ai.jitter) * 0.12; my = Math.sin(S.t * 0.5 + ai.jitter) * 0.12; mode = 'recover';
      } else if (pickup && !(enemy && ed < 210)) {
        var dcu = dirToGoal(u, pickup.x, pickup.y); mx = dcu[0]; my = dcu[1]; mode = 'cube';
      } else if (enemy && ed < 460) {
        var cdx = kiteDir(u, enemy, ed, kit); mx = cdx[0]; my = cdx[1]; mode = 'fight';
      } else if (crate && crateD < 560) {
        var dcr = dirToGoal(u, crate.x, crate.y); mx = dcr[0]; my = dcr[1]; mode = 'crate';
        if (crateD < 92) { mx = 0; my = 0; }
      } else {
        if (ai.wanderT <= 0) {
          ai.wanderT = rnd(1.8, 3.2);
          for (var tr = 0; tr < 8; tr++) {
            var wa = Math.random() * Math.PI * 2, wr = Math.sqrt(Math.random()) * safeR * 0.78;
            var wx = clamp(center.x + Math.cos(wa) * wr, 60, MW - 60), wy = clamp(center.y + Math.sin(wa) * wr, 60, MH - 60);
            if (T.blocksMoveAt(wx, wy)) continue;
            ai.wanderX = wx; ai.wanderY = wy; break;
          }
        }
        var dwd2 = dirToGoal(u, ai.wanderX, ai.wanderY); mx = dwd2[0]; my = dwd2[1]; mode = 'wander';
      }
      if (u.inBush && u.exposeT <= 0 && enemy && !lowHp && mode !== 'ambushReact' && mode !== 'gas') { mx *= 0.15; my *= 0.15; mode = 'ambush'; }
    }

    // ---- 사격 판단 ----
    var hiddenAmbush = u.inBush && u.exposeT <= 0;
    var ambushArm = kit.melee ? 132 : Math.min(kit.range * 0.82, 320);
    var wantFire = false, fireAim = u.aim;

    // 미소: 다친 아군(또는 자신)을 향해 국물 파동을 쏴 회복
    if (hero.id === 'miso' && ai.fireDelay <= 0 && !u.rail && !hiddenAmbush) {
      var hurt = null, hd2 = 1e9;
      for (var hi = 0; hi < S.units.length; hi++) {
        var ha = S.units[hi];
        if (!ha.alive) continue;
        if (!(ha === u || isAlly(u, ha))) continue;
        if (ha.hp >= ha.maxHp * 0.72) continue;
        var hdist = dist(u.x, u.y, ha.x, ha.y);
        if (hdist > 250) continue;
        if (ha !== u && !T.losClear(u.x, u.y, ha.x, ha.y)) continue;
        if (hdist < hd2) { hd2 = hdist; hurt = ha; }
      }
      if (hurt && (!enemy || hurt.hp < hurt.maxHp * 0.45 || ed > 300)) {
        fireAim = (hurt === u) ? u.aim : angTo(u.x, u.y, hurt.x, hurt.y) + rnd(-0.02, 0.02);
        wantFire = true;
      }
    }
    if (!wantFire && enemy) {
      var rng = hero.id === 'morta' ? 420 : kit.range;
      var los = hero.id === 'morta' ? true : T.losClear(u.x, u.y, enemy.x, enemy.y);
      if (ed <= rng * 1.03 && (!hiddenAmbush || ed <= ambushArm) && los && ai.trackT > 0.26 && ai.fireDelay <= 0 && !u.rail) {
        var lead = hero.id === 'morta' ? 0.36 : (hero.id === 'veil' ? ed / 1150 : ed / 900);
        var tx = enemy.x + enemy.vx * lead, ty = enemy.y + enemy.vy * lead;
        var err = (Math.random() - 0.5) * (0.08 + Math.min(0.15, ed / 2400));
        fireAim = angTo(u.x, u.y, tx, ty) + err;
        wantFire = true;
        if (hero.id === 'morta') u.aimPt = [clamp(tx, 26, MW - 26), clamp(ty, 26, MH - 26)];
      }
    } else if (!wantFire && !enemy && unseen && !u.rail) {
      // 매복 반격: 보이지 않는 공격자 방향으로 반격 사격
      if (ai.fireDelay > 0.15) ai.fireDelay = 0.15;
      var ud = dist(u.x, u.y, unseen.x, unseen.y);
      var uRng = hero.id === 'morta' ? 460 : kit.range;
      if (ud <= uRng * 1.05 && ai.fireDelay <= 0) {
        fireAim = angTo(u.x, u.y, unseen.x, unseen.y) + rnd(-0.05, 0.05);
        wantFire = true;
        if (hero.id === 'morta') u.aimPt = [unseen.x, unseen.y];
      }
    } else if (!wantFire && !enemy && ghost && !u.rail && ai.fireDelay <= 0) {
      // 부쉬로 사라진 적: 마지막 목격 지점에 견제 사격
      var gd2 = dist(u.x, u.y, ai.lastSeenX, ai.lastSeenY);
      var gRng = hero.id === 'morta' ? 460 : kit.range;
      if (gd2 <= gRng * 0.95) {
        fireAim = angTo(u.x, u.y, ai.lastSeenX, ai.lastSeenY) + rnd(-0.06, 0.06);
        wantFire = true;
        if (hero.id === 'morta') u.aimPt = [ai.lastSeenX, ai.lastSeenY];
      }
    }
    if (!wantFire && crate && crate.alive && !enemy && !unseen && !hiddenAmbush && !lowHp && crateD <= (kit.range || 400) * 0.95 && ai.fireDelay <= 0 && !u.rail) {
      var losC = hero.id === 'morta' ? true : T.losClear(u.x, u.y, crate.x, crate.y);
      if (losC) {
        fireAim = angTo(u.x, u.y, crate.x, crate.y);
        wantFire = true;
        if (hero.id === 'morta') u.aimPt = [crate.x, crate.y];
      }
    }

    // ---- 궁극기 판단 ----
    var ultTarget = enemy || (unseen && dist(u.x, u.y, unseen.x, unseen.y) < 420 ? unseen : null);
    if (u.ultCharge >= 1 && !u.rail && !u.dash && ultTarget && (ai.trackT > 0.55 || !enemy)) {
      var ua = angTo(u.x, u.y, ultTarget.x, ultTarget.y);
      var udist = dist(u.x, u.y, ultTarget.x, ultTarget.y);
      var ok = false, id = hero.id;
      if (id === 'brick' || id === 'tusk') ok = udist < 320;
      else if (id === 'nox') ok = udist < 420;
      else if (id === 'bass') ok = udist < 290;
      else if (id === 'jet') ok = udist < 420;
      else if (id === 'veil') ok = udist > 130 && udist < 780 && T.losClear(u.x, u.y, ultTarget.x, ultTarget.y);
      else if (id === 'miso') {
        var hurtAlly = null;
        if (u.hp < u.maxHp * 0.5) hurtAlly = u;
        for (var q2 = 0; q2 < S.units.length && !hurtAlly; q2++) {
          var a2 = S.units[q2];
          if (a2.alive && a2 !== u && S.mode === 'gemgrab' && a2.team === u.team && a2.hp < a2.maxHp * 0.55 && dist(u.x, u.y, a2.x, a2.y) < 260) hurtAlly = a2;
        }
        if (hurtAlly) { ok = true; u.aimPt = [hurtAlly.x + 20, hurtAlly.y]; ua = angTo(u.x, u.y, hurtAlly.x, hurtAlly.y); }
        else if (udist < 250) { ok = true; u.aimPt = [ultTarget.x, ultTarget.y]; }
      }
      else if (id === 'volt') ok = udist < 440;
      else if (id === 'morta') ok = udist < 500;
      else if (id === 'imp') ok = udist < 400;
      if (ok) {
        u.aim = ua;
        if (castUlt(u, ua)) ai.fireDelay = 0.25;
      }
    }

    // ---- 발사 ----
    if (wantFire) {
      u.aim = fireAim;
      if (tryFire(u, fireAim)) ai.fireDelay = rnd(0.22, 0.52);
    } else if (!u.rail) {
      if (enemy) u.aim = angTo(u.x, u.y, enemy.x, enemy.y) + (Math.random() - 0.5) * 0.05;
      else if (unseen) u.aim = angTo(u.x, u.y, unseen.x, unseen.y);
      else if (ghost) u.aim = angTo(u.x, u.y, ai.lastSeenX, ai.lastSeenY);
      else if (mx || my) u.aim = Math.atan2(my, mx) + (Math.random() - 0.5) * 0.04;
    }

    // ---- 끼임 탈출 ----
    var sp = speedOf(u);
    if (ai.wantsMove && ai.lx !== undefined) {
      var mvD = dist(u.x, u.y, ai.lx, ai.ly);
      if (mvD < sp * dt * 0.28) ai.stuckT += dt; else ai.stuckT = 0;
      if (ai.stuckT > 0.45) { ai.stuckT = 0; ai.stuckDirT = 0.4; ai.stuckSide = -ai.stuckSide; }
    }
    ai.lx = u.x; ai.ly = u.y;
    ai.wantsMove = hyp(mx, my) > 0.15;
    if (ai.stuckDirT > 0 && (mx || my)) {
      var angj = (ai.stuckSide > 0 ? 1 : -1) * 1.15;
      var cs = Math.cos(angj), sn = Math.sin(angj);
      var rx = mx * cs - my * sn, ry = mx * sn + my * cs;
      mx = rx; my = ry;
    }
    ai.mode = mode;
    return [mx, my];
  }

  // =====================================================================
  //  펫 · 장판 · 블랙홀 · 빔
  // =====================================================================
  function updatePets(dt) {
    for (var i = S.pets.length - 1; i >= 0; i--) {
      var pt = S.pets[i];
      pt.t += dt; pt.life -= dt;
      if (pt.life <= 0) { addBurst(pt.x, pt.y - 8, 8, '#ff9a2e', 160, 0.3); S.pets.splice(i, 1); continue; }
      pt.retargetT -= dt;
      if (pt.retargetT <= 0 || !pt.target || !pt.target.alive) {
        pt.retargetT = 0.35;
        var best = null, bd = 620 * 620;
        for (var k = 0; k < S.units.length; k++) {
          var t = S.units[k]; if (!t.alive || !areEnemies(pt.owner, t)) continue;
          if (t.stealthT > 0 && dist(pt.x, pt.y, t.x, t.y) > 110) continue;
          var dd = dist2(pt.x, pt.y, t.x, t.y);
          if (dd < bd) { bd = dd; best = t; }
        }
        if (best) pt.target = best; else if (pt.target && !pt.target.alive) pt.target = null;
      }
      var tx = pt.x + Math.cos(pt.t * 2 + pt.bob) * 10, ty = pt.y;
      if (pt.target && pt.target.alive) { tx = pt.target.x; ty = pt.target.y; }
      var dx = tx - pt.x, dy = ty - pt.y, d = hyp(dx, dy) || 1;
      var sp = 272;
      pt.vx = dx / d * sp; pt.vy = dy / d * sp;
      var res = T.collideCircle(pt.x + pt.vx * dt, pt.y + pt.vy * dt, pt.r);
      pt.x = res[0]; pt.y = res[1];
      if (pt.target && pt.target.alive && dist(pt.x, pt.y, pt.target.x, pt.target.y) < pt.r + pt.target.r + 8) {
        explode(pt.x, pt.y - 6, 76, 620, pt.owner, { kb: 240 });
        S.pets.splice(i, 1);
        if (S.screen !== 'game' || S.finish) return;
      }
    }
  }

  function updateZones(dt) {
    for (var i = S.zones.length - 1; i >= 0; i--) {
      var z = S.zones[i]; z.t -= dt;
      if (z.t <= 0) { S.zones.splice(i, 1); continue; }
      for (var k = 0; k < S.units.length; k++) {
        var u = S.units[k]; if (!u.alive) continue;
        var ally = u === z.owner || (S.mode === 'gemgrab' && u.team === z.team);
        if (!ally) continue;
        if (dist(u.x, u.y, z.x, z.y) <= z.r + 6) {
          u.zoneBuff = true;
          z.acc[u.sid] = (z.acc[u.sid] || 0) + 300 * dt;
          if (z.acc[u.sid] >= 120) { var amt = z.acc[u.sid]; z.acc[u.sid] = 0; healUnit(u, amt, z.owner); }
        }
      }
      // 거품 파티클
      if (Math.random() < dt * 14) addP({ x: z.x + rnd(-z.r * 0.8, z.r * 0.8), y: z.y + rnd(-z.r * 0.7, z.r * 0.7), vx: rnd(-8, 8), vy: rnd(-46, -20), life: rnd(0.5, 0.9), max: 0.9, size: rnd(4, 8), color: 'rgba(150,255,200,.65)', shape: 'circle', rot: 0, vr: 0, grav: -24, drag: 0.5 });
    }
  }

  function updateVortices(dt) {
    for (var i = S.vortices.length - 1; i >= 0; i--) {
      var v = S.vortices[i]; v.t += dt;
      for (var k = 0; k < S.units.length; k++) {
        var u = S.units[k]; if (!u.alive || !areEnemies(v.owner, u)) continue;
        var dx = v.x - u.x, dy = v.y - u.y, d = hyp(dx, dy);
        if (d < 290) {
          if (!v.hitSet[u.sid]) {
            v.hitSet[u.sid] = true;
            u.stunT = Math.max(u.stunT, 1.0);
            applyDamage(u, v.dmg * (1 + 0.12 * v.owner.cubes), v.owner, { kb: 0 });
            if (S.screen !== 'game' || S.finish) return;
            addText(u.x, topOf(u) - 16, '속박!', '#8ce8ff', 18, false);
          }
          if (v.t < v.dur * 0.72 && d > 16 && !u.dash && u.stunT > 0) {
            var pull = 340 * dt;
            var res = T.collideCircle(u.x + dx / d * pull, u.y + dy / d * pull, u.r);
            u.x = res[0]; u.y = res[1];
          }
        }
      }
      if (v.t >= v.dur) S.vortices.splice(i, 1);
    }
  }

  function updateBeams(dt) {
    for (var i = S.beams.length - 1; i >= 0; i--) { var b = S.beams[i]; b.t += dt; if (b.t >= b.dur) S.beams.splice(i, 1); }
  }

  function updateFx(dt) {
    for (var i = S.fx.length - 1; i >= 0; i--) { var f = S.fx[i]; f.t += dt; if (f.t >= f.dur) S.fx.splice(i, 1); }
  }
  function updateParts(dt) {
    for (var i = S.parts.length - 1; i >= 0; i--) {
      var p = S.parts[i]; p.life -= dt;
      if (p.life <= 0) { S.parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += (p.grav || 0) * dt;
      var df = Math.exp(-(p.drag || 0) * dt); p.vx *= df; p.vy *= df;
      if (p.vr) p.rot += p.vr * dt;
    }
  }
  function updateTexts(dt) {
    for (var i = S.texts.length - 1; i >= 0; i--) {
      var t = S.texts[i]; t.t += dt;
      if (t.t >= t.dur) { S.texts.splice(i, 1); continue; }
      t.x += t.vx * dt; t.y += t.vy * dt; t.vy *= Math.exp(-2.4 * dt);
    }
  }

  // =====================================================================
  //  모드 로직
  // =====================================================================
  function updateGemgrab(dt) {
    var gg = S.gg;
    gg.timer -= dt;
    gg.spawnT -= dt;
    if (gg.spawnT <= 0) {
      gg.spawnT = Math.max(1.4, 2.3 - S.matchT * 0.004);
      if (S.gems.length < 14) spawnMineGem();
    }
    recomputeTeamGems();
    // 블루 카운트다운
    if (gg.cdBlue >= 0) {
      if (gg.blue < 10) gg.cdBlue = -1;
      else {
        gg.cdBlue -= dt;
        var sec = Math.ceil(gg.cdBlue);
        if (sec !== gg.tickSec) { gg.tickSec = sec; A.countTick(sec <= 1); }
        if (gg.cdBlue <= 0) { endGemgrab('blue'); return; }
      }
    } else if (gg.blue >= 10) { gg.cdBlue = 15; gg.tickSec = -1; gg.hbT = 0; A.countTick(false); }
    // 레드 카운트다운
    if (gg.cdRed >= 0) {
      if (gg.red < 10) gg.cdRed = -1;
      else {
        gg.cdRed -= dt;
        if (gg.cdBlue < 0) {
          var secR = Math.ceil(gg.cdRed);
          if (secR !== gg.tickSecR) { gg.tickSecR = secR; A.countTick(secR <= 1); }
        }
        if (gg.cdRed <= 0) { endGemgrab('red'); return; }
      }
    } else if (gg.red >= 10) { gg.cdRed = 15; gg.tickSecR = -1; gg.hbT = 0; }
    // Day 8: 카운트다운 긴박감 — 남은 시간이 짧을수록 빨라지는 하트비트 SFX
    var cdMin = -1;
    if (gg.cdBlue >= 0 && gg.cdRed >= 0) cdMin = Math.min(gg.cdBlue, gg.cdRed);
    else if (gg.cdBlue >= 0) cdMin = gg.cdBlue;
    else if (gg.cdRed >= 0) cdMin = gg.cdRed;
    if (cdMin >= 0) {
      var urg = 1 - clamp(cdMin / 15, 0, 1);
      gg.hbT = (gg.hbT || 0) - dt;
      if (gg.hbT <= 0) { gg.hbT = lerp(1.05, 0.40, urg); A.heartbeat(urg); }
    } else gg.hbT = 0;
    // 시간 종료
    if (gg.timer <= 0) {
      gg.timer = 0;
      if (gg.blue > gg.red) endGemgrab('blue');
      else if (gg.red > gg.blue) endGemgrab('red');
      else endGemgrab('draw');
      return;
    }
  }

  function updateShowdown(dt) {
    var sd = S.sd;
    sd.gasT += dt;
    if (sd.gasT > sd.delay) {
      var p = clamp((sd.gasT - sd.delay) / sd.shrinkDur, 0, 1);
      sd.progress = p;
      sd.gasR = lerp(sd.maxR, sd.minR, Math.pow(p, 1.15));
    }
    var dps = 170 + 330 * sd.progress;
    for (var i = 0; i < S.units.length; i++) {
      var u = S.units[i]; if (!u.alive) continue;
      var d = dist(u.x, u.y, T.mineCx, T.mineCy);
      u.inGas = d > sd.gasR;
      if (u.inGas) {
        u.gasTextT -= dt;
        if (u.hp > 0 && u.invulnT <= 0) {
          u.hp -= dps * dt;
          u.exposeT = Math.max(u.exposeT, 0.5);
          u.combatT = S.t;
          if (u.gasTextT <= 0) {
            u.gasTextT = 0.5;
            addText(u.x + rnd(-8, 8), topOf(u) - 12, '-' + Math.round(dps * 0.5), '#d9a0ff', 17, false);
            if (nearPlayer(u, 1000)) A.gas();
          }
          if (u.hp <= 0) {
            u.hp = 0;
            var k = (S.t - u.lastHitT < 6) ? u.lastHitBy : null;
            killUnit(u, k);
            if (S.screen !== 'game' || S.finish) return;
          }
        }
      }
    }
  }

  // =====================================================================
  //  킬피드 · 결과
  // =====================================================================
  function addKillFeed(killer, victim) {
    var el = document.createElement('div'); el.className = 'kf';
    if (killer === S.player || victim === S.player) el.classList.add('me');
    function cls(u) { if (u.isPlayer) return 'p'; if (S.mode === 'gemgrab') return u.team === 'blue' ? 'b' : 'r'; return 'r'; }
    var html = '';
    if (killer && killer !== victim) html += '<b class="' + cls(killer) + '">' + killer.hero.name + '</b><span class="x">⚔</span>';
    else html += '<span class="x">☠</span>';
    html += '<b class="' + cls(victim) + '">' + victim.hero.name + '</b>';
    el.innerHTML = html;
    killfeedEl.appendChild(el);
    while (killfeedEl.children.length > 4) killfeedEl.removeChild(killfeedEl.firstChild);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 420); }, 3000);
  }

  function requestFinish(o) {
    if (S.screen !== 'game' || S.finish) return;
    S.finish = { t: 0, dur: 0.62, scale: 0.22, result: o };
    clearToast();
  }

  function unitScore(u) {
    return u.kills * 2.2 + (u.dmgDealt || 0) / 480 + (u.gems || 0) * 1.6 + (u.cubes || 0) * 1.1 + (u.healDone || 0) / 380 + (u === S.player ? 0.3 : 0);
  }
  function pickMvp() {
    var best = null, bs = -1;
    for (var i = 0; i < S.units.length; i++) {
      var u = S.units[i]; if (!u || !u.hero) continue;
      var sc = unitScore(u);
      if (sc > bs) { bs = sc; best = u; }
    }
    if (!best) return null;
    var line;
    if (S.mode === 'gemgrab') {
      line = '처치 ' + best.kills + ' · 데미지 ' + Math.round(best.dmgDealt) + ' · 젬 ' + best.gems;
      if (best.healDone > 400) line += ' · 회복 ' + Math.round(best.healDone);
    } else {
      line = '처치 ' + best.kills + ' · 데미지 ' + Math.round(best.dmgDealt) + ' · 큐브 ' + (best.cubes || 0);
    }
    return { unit: best, line: line };
  }

  function showResult(o) {
    S.screen = 'result'; S.result = o; S.paused = false;
    saveMatchRecords(o);
    hideCallout();
    document.body.dataset.screen = 'result';
    pauseOverlay.classList.add('hidden');
    var panel = resultOverlay.querySelector('.result-panel');
    panel.className = 'panel result-panel' + (o.draw ? ' draw' : (o.win ? '' : ' lose'));
    $('resBadge').textContent = o.badge;
    $('resTitle').textContent = o.title;
    $('resSub').textContent = o.sub;
    var scEl = $('resScore');
    if (o.scoreHtml) { scEl.innerHTML = o.scoreHtml; scEl.style.display = ''; } else { scEl.innerHTML = ''; scEl.style.display = 'none'; }
    var mvEl = $('resMvp');
    if (o.mvp && o.mvp.unit) {
      var mu = o.mvp.unit, mh = mu.hero;
      mvEl.innerHTML = '<span class="mvp-tag">' + (o.mvpLabel || 'MVP') + '</span>' +
        '<span class="mvp-face" style="background:linear-gradient(160deg,' + mh.ui[1] + ',' + mh.ui[0] + ')"><img src="' + mh.imgIcon + '" alt=""></span>' +
        '<span class="mvp-info"><b>' + mh.name + (mu === S.player ? ' <em>나!</em>' : '') + '</b><span>' + o.mvp.line + '</span></span>' +
        '<span class="mvp-star" aria-hidden="true">★</span>';
      mvEl.style.display = '';
    } else { mvEl.innerHTML = ''; mvEl.style.display = 'none'; }
    var html = '';
    for (var i = 0; i < o.stats.length; i++) html += '<div class="rs"><b>' + o.stats[i][1] + '</b><span>' + o.stats[i][0] + '</span></div>';
    $('resStats').innerHTML = html;
    resultOverlay.classList.remove('hidden');
    cdBanner.classList.add('hidden');
    clearToast();
    resetInputState();
    A.pauseMusic(true);
    if (o.playWin) A.win(); else if (o.playLose) A.lose();
  }

  function endGemgrab(winner) {
    if (S.screen !== 'game' || S.finish) return;
    var st = S.stats, gg = S.gg;
    var win = winner === 'blue', draw = winner === 'draw';
    var mvp = pickMvp();
    requestFinish({
      win: win, draw: draw,
      badge: draw ? 'DRAW' : win ? 'VICTORY' : 'DEFEAT',
      title: draw ? '무승부' : win ? '승리!' : '패배…',
      sub: '젬 그랩 · 3 vs 3',
      scoreHtml: '<b class="b">' + gg.blue + '</b><span class="vs">:</span><b class="r">' + gg.red + '</b>' + (draw ? '' : '<i>' + (win ? '블루팀 승리' : '레드팀 승리') + '</i>'),
      mvp: mvp, mvpLabel: 'MVP',
      stats: [['처치', st.kills], ['데미지', Math.round(st.dmg)], ['젬', st.gems], ['회복', Math.round(st.heals)]],
      playWin: win, playLose: !win && !draw
    });
  }

  function endShowdown(win, place) {
    if (S.screen !== 'game' || S.finish) return;
    var st = S.stats;
    var mvp = pickMvp();
    requestFinish({
      win: win, draw: false,
      badge: win ? 'CHAMPION' : place + '위',
      title: win ? '승리!' : '패배…',
      sub: '솔로 쇼다운 · ' + (win ? '최후의 1인!' : place + '위 / 10명'),
      scoreHtml: '',
      mvp: mvp, mvpLabel: 'MVP',
      stats: [['처치', st.kills], ['데미지', Math.round(st.dmg)], ['큐브', st.cubes || 0], ['생존 시간', fmtTime(S.matchT)]],
      playWin: win, playLose: !win
    });
  }

  // =====================================================================
  //  메인 업데이트
  // =====================================================================
  function update(dt) {
    if (S.screen !== 'game' || S.finish) return;
    if (S.hitstop > 0) { S.hitstop -= dt; return; }
    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 1.5);
    updateWorld(dt);
    if (S.screen !== 'game' || S.finish) return;
    if (S.mode === 'gemgrab') updateGemgrab(dt); else updateShowdown(dt);
  }

  function updateWorld(dt) {
    S.t += dt; S.matchT += dt;
    if (S.combo.n && S.t - S.combo.t > 5.0) S.combo.n = 0;
    if (S.player) { var wm = screenToWorld(input.mx, input.my); input.worldMx = wm[0]; input.worldMy = wm[1]; }
    for (var i = 0; i < S.units.length; i++) S.units[i].zoneBuff = false;
    for (var j = 0; j < S.units.length; j++) { updateUnit(S.units[j], dt); if (S.screen !== 'game' || S.finish) return; }
    separateUnits(dt);
    updatePets(dt); if (S.screen !== 'game' || S.finish) return;
    updateZones(dt);
    updateVortices(dt); if (S.screen !== 'game' || S.finish) return;
    updateProjectiles(dt); if (S.screen !== 'game' || S.finish) return;
    updateBassChains(dt);
    for (var c = 0; c < S.crates.length; c++) if (S.crates[c].hitT > 0) S.crates[c].hitT -= dt;
    updatePickups(dt);
    updateBeams(dt); updateFx(dt); updateParts(dt); updateTexts(dt);
    // 카메라
    var tg = S.player, tx, ty;
    if (tg && tg.alive) { tx = tg.x + Math.cos(tg.aim) * 38; ty = tg.y + Math.sin(tg.aim) * 38; }
    else if (tg) { tx = tg.x; ty = tg.y; }
    else { tx = S.cam.x; ty = S.cam.y; }
    var ck = Math.min(1, dt * 7.5);
    S.cam.x += (tx - S.cam.x) * ck; S.cam.y += (ty - S.cam.y) * ck;
    // 화면이 배경 밖(빈 초록)을 비추지 않도록 배경 범위 안으로 카메라를 제한 (세로 화면 대응)
    var hw = S.view.w / 2 / S.zoom, hh = S.view.h / 2 / S.zoom;
    var minX = -T.SURROUND + hw, maxX = MW + T.SURROUND - hw;
    var minY = -T.SURROUND + hh, maxY = MH + T.SURROUND - hh;
    S.cam.x = minX > maxX ? MW / 2 : clamp(S.cam.x, minX, maxX);
    S.cam.y = minY > maxY ? MH / 2 : clamp(S.cam.y, minY, maxY);
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * (26 + S.shake * 3.4));
  }

  // =====================================================================
  //  렌더링
  // =====================================================================
  var hudCache = {};
  var scratchCv = null, scratchCtx = null;

  function rrPath(g, x, y, w, h, r) {
    var rad = Math.min(r || 0, Math.abs(w) / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rad, y); g.lineTo(x + w - rad, y); g.quadraticCurveTo(x + w, y, x + w, y + rad);
    g.lineTo(x + w, y + h - rad); g.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    g.lineTo(x + rad, y + h); g.quadraticCurveTo(x, y + h, x, y + h - rad);
    g.lineTo(x, y + rad); g.quadraticCurveTo(x, y, x + rad, y); g.closePath();
  }

  // ---------- 히어로 스프라이트 그리기 ----------
  // 로비 WebP 아트를 미리 캔버스로 구워 둔 스프라이트를 drawImage 한 번으로 블릿.
  // 이동 바운스 · 기울기 · 반동/돌진 · 발사 펀치 · 피격 흔들림을 절차적으로 얹는다.
  function heroPose(u) {
    var spr = u.hero._spr;
    if (!spr || !spr.ready) return null;
    var hv = hOf(u), H = hv.h || 120, k = H / spr.bboxH;
    var flip = (Math.cos(u.aim) * (hv.face || 1) < 0) ? -1 : 1;
    var bob = Math.abs(Math.sin(u.phase)) * 3.6 * u.walk;
    var tilt = Math.sin(u.phase) * 0.055 * u.walk;
    var atk = clamp(u.atk, 0, 1);
    var rec = (hv.kick || 5) * atk * (hv.melee ? 1 : -1);
    var ox = Math.cos(u.aim) * rec, oy = Math.sin(u.aim) * rec * 0.55;
    var since = 1 - atk;
    var punch = atk > 0 ? Math.sin(Math.min(1, since * 3.6) * Math.PI) * 0.07 : 0;
    var breath = Math.sin(S.t * 2.4 + u.sid * 1.7) * 0.01;
    var hf = u.hitFlash > 0 ? Math.sin(u.hitFlash * 95) * 2.4 * (u.hitFlash / 0.14) : 0;
    return { spr: spr, k: k, flip: flip, ox: ox + hf, oy: oy, bob: bob, tilt: tilt, sx: 1 + punch, sy: 1 - punch * 0.45 + breath };
  }
  function blitHero(g, u, cv, alpha) {
    if (!cv) return false;
    var p = heroPose(u); if (!p) return false;
    g.save();
    g.globalAlpha *= alpha;
    g.translate(u.x + p.ox, u.y + p.oy);
    g.rotate(p.tilt);
    g.scale(p.flip, 1);
    g.scale(p.k * p.sx, p.k * p.sy);
    g.translate(-p.spr.anchorX, -p.spr.anchorY - p.bob / p.k);
    g.drawImage(cv, 0, 0);
    g.restore();
    return true;
  }
  function drawHeroVector(g, u, t, alpha) {
    g.save(); g.globalAlpha *= alpha;
    g.translate(u.x, u.y); g.scale(1.18, 1.18);
    var atkK = Math.max(0, Math.sin(u.atk * Math.PI) * 0.4 + (u.atk > 0 ? u.atk * 0.65 : 0));
    u.hero.draw(g, { t: t, phase: u.phase, walk: u.walk, aim: u.aim, atk: atkK, ultK: 0, hurt: 0 });
    g.restore();
  }

  function drawFootRing(g, u, t) {
    var isPlayer = u === S.player;
    var isAllyTeam = S.mode === 'gemgrab' && u.team === 'blue';
    var col = isPlayer ? '#55dcff' : (isAllyTeam ? '#3a9bff' : '#ff4d5c');
    var dark = 'rgba(10,16,28,.92)';
    g.save();
    g.translate(u.x, u.y + 1);
    // 팀 컬러 접지 글로우
    var gr = g.createRadialGradient(0, 0, 4, 0, 0, 42);
    gr.addColorStop(0, hexA(col, 0.24)); gr.addColorStop(0.6, hexA(col, 0.08)); gr.addColorStop(1, hexA(col, 0));
    g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 42, 19, 0, 0, Math.PI * 2); g.fill();
    // 굵은 팀 컬러 링 (잉크 테두리 포함)
    g.lineJoin = 'round';
    g.beginPath(); g.ellipse(0, 0, 27, 12, 0, 0, Math.PI * 2);
    g.lineWidth = 8.8; g.strokeStyle = dark; g.stroke();
    g.lineWidth = 4.6; g.strokeStyle = col; g.stroke();
    g.beginPath(); g.ellipse(0, 0, 20.5, 8.4, 0, 0, Math.PI * 2);
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke();
    if (isPlayer) {
      // 내 캐릭터: 회전 대시 링 + 4방향 눈금
      g.save(); g.rotate(t * 0.85);
      g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 3.4; g.lineCap = 'round'; g.setLineDash([10, 9]);
      g.beginPath(); g.ellipse(0, 0, 34, 15, 0, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]); g.restore();
      g.fillStyle = '#ffffff';
      for (var q = 0; q < 4; q++) {
        var qa = q * Math.PI / 2;
        g.beginPath(); g.ellipse(Math.cos(qa) * 27, Math.sin(qa) * 12, 3.2, 2.2, 0, 0, Math.PI * 2); g.fill();
      }
    } else if (!isAllyTeam) {
      // 적: 밖으로 뻗은 스파이크 6개
      g.lineCap = 'round';
      g.beginPath();
      for (var s = 0; s < 6; s++) { var a = s * Math.PI / 3 + 0.35; g.moveTo(Math.cos(a) * 29, Math.sin(a) * 13); g.lineTo(Math.cos(a) * 35.5, Math.sin(a) * 15.8); }
      g.strokeStyle = dark; g.lineWidth = 5.8; g.stroke();
      g.beginPath();
      for (var s2 = 0; s2 < 6; s2++) { var a2 = s2 * Math.PI / 3 + 0.35; g.moveTo(Math.cos(a2) * 29.5, Math.sin(a2) * 13.2); g.lineTo(Math.cos(a2) * 35, Math.sin(a2) * 15.4); }
      g.strokeStyle = col; g.lineWidth = 2.8; g.stroke();
    } else {
      // 아군: 조준 방향 양옆에 밝은 점 2개
      g.fillStyle = '#bfe2ff'; g.strokeStyle = dark; g.lineWidth = 2.4; g.lineJoin = 'round';
      for (var k2 = -1; k2 <= 1; k2 += 2) {
        var aa = u.aim + k2 * 0.55;
        g.beginPath(); g.arc(Math.cos(aa) * 31, Math.sin(aa) * 13.4, 3.4, 0, Math.PI * 2); g.fill(); g.stroke();
      }
    }
    if (u.ultCharge >= 1) {
      var ph8 = t * 7;
      var pa = 0.55 + Math.sin(ph8) * 0.4;
      if (isPlayer) {
        // Day 8: 완충 오라 — 골드+시안 이중 펄스 링 + 퍼지는 시안 파동
        var ug = g.createRadialGradient(0, 1, 6, 0, 1, 58);
        ug.addColorStop(0, 'rgba(255,225,74,' + (0.30 + 0.14 * Math.sin(ph8)).toFixed(3) + ')');
        ug.addColorStop(0.55, 'rgba(37,230,255,' + (0.16 + 0.10 * Math.sin(ph8 + 1.2)).toFixed(3) + ')');
        ug.addColorStop(1, 'rgba(37,230,255,0)');
        g.fillStyle = ug; g.beginPath(); g.ellipse(0, 1, 58, 25, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(255,225,74,' + (0.62 + 0.38 * Math.sin(ph8)).toFixed(2) + ')'; g.lineWidth = 4.6;
        g.beginPath(); g.ellipse(0, 1, 34 + Math.sin(ph8) * 2.6, 15 + Math.sin(ph8) * 1.2, 0, 0, Math.PI * 2); g.stroke();
        var cp8 = (t * 1.85) % 1;
        g.strokeStyle = 'rgba(37,230,255,' + ((1 - cp8) * 0.85).toFixed(2) + ')'; g.lineWidth = 3.2;
        var cr8 = 30 + cp8 * 24;
        g.beginPath(); g.ellipse(0, 1, cr8, cr8 * 0.44, 0, 0, Math.PI * 2); g.stroke();
        g.save(); g.rotate(t * 1.6);
        g.strokeStyle = 'rgba(255,246,200,.9)'; g.lineWidth = 2.4; g.setLineDash([7, 9]);
        g.beginPath(); g.ellipse(0, 0, 40, 17.5, 0, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); g.restore();
      } else {
        g.strokeStyle = 'rgba(255,225,74,' + pa.toFixed(2) + ')'; g.lineWidth = 3.6;
        g.beginPath(); g.ellipse(0, 1, 33 + Math.sin(ph8) * 1.8, 14.5, 0, 0, Math.PI * 2); g.stroke();
      }
    }
    if (u.overdriveT > 0) {
      g.strokeStyle = 'rgba(255,154,46,.92)'; g.lineWidth = 4; g.setLineDash([9, 7]); g.lineDashOffset = -t * 60;
      g.beginPath(); g.ellipse(0, 2, 30, 13, 0, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
    }
    g.restore();
  }

  // 내 캐릭터 궁극기 충전 링 (스프라이트 위에 그려 몸에 가려지지 않게)
  function drawUltRing(g, u, t) {
    if (!u.alive) return;
    var x = u.x, y = u.y + 1, uc = clamp(u.ultCharge, 0, 1);
    g.save(); g.translate(x, y); g.lineCap = 'round';
    if (uc < 1) {
      g.beginPath(); g.ellipse(0, 0, 47, 20.5, 0, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(8,12,22,.62)'; g.lineWidth = 7.2; g.stroke();
      if (uc > 0.004) {
        var a1 = -Math.PI / 2 + Math.PI * 2 * uc;
        g.beginPath(); g.ellipse(0, 0, 47, 20.5, 0, -Math.PI / 2, a1);
        g.strokeStyle = '#ffe14a'; g.lineWidth = 5.2; g.stroke();
        g.fillStyle = '#fff7c2';
        g.beginPath(); g.arc(Math.cos(a1) * 47, Math.sin(a1) * 20.5, 3.9, 0, Math.PI * 2); g.fill();
      }
    } else {
      var pu1 = 0.5 + Math.sin(t * 7) * 0.35;
      g.strokeStyle = 'rgba(255,225,74,' + (0.38 + pu1 * 0.3).toFixed(2) + ')'; g.lineWidth = 10 + Math.sin(t * 7) * 1.8;
      g.beginPath(); g.ellipse(0, 0, 49, 21.5, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(255,236,140,' + (0.78 + pu1 * 0.22).toFixed(2) + ')'; g.lineWidth = 4.2;
      g.beginPath(); g.ellipse(0, 0, 47 + Math.sin(t * 7) * 1.8, 20.5, 0, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#fff7c2';
      for (var us = 0; us < 4; us++) {
        var ua = t * 2.2 + us * Math.PI / 2;
        g.beginPath(); g.arc(Math.cos(ua) * 49, Math.sin(ua) * 21.5, 3, 0, Math.PI * 2); g.fill();
      }
      // Day 8: 골드 링 바깥에 시안 펄스 링 추가
      g.strokeStyle = 'rgba(37,230,255,' + (0.45 + pu1 * 0.35).toFixed(2) + ')';
      g.lineWidth = 3.2;
      g.beginPath(); g.ellipse(0, 0, 54 + Math.sin(t * 7 + 1) * 2.4, 23.6 + Math.sin(t * 7 + 1) * 1.1, 0, 0, Math.PI * 2); g.stroke();
    }
    g.restore();
  }

  // ---------- Day 8: 부쉬 위협 텔레그래프 ----------
  // 부쉬에 숨어 보이지 않는 적이 플레이어 근처(148~230px)에 들어오면 발밑에 은은한 그림자와 펄스 링을 띄운다.
  var BUSH_THREAT_R = 230;
  function bushThreats() {
    var pl = S.player, out = [];
    if (!pl || !pl.alive) return out;
    for (var i = 0; i < S.units.length; i++) {
      var u = S.units[i];
      if (!u.alive || u === pl || !areEnemies(pl, u)) continue;
      if (!u.inBush || u.exposeT > 0) continue;
      if (isVisibleTo(pl, u)) continue;
      var d = dist(pl.x, pl.y, u.x, u.y);
      if (d <= BUSH_THREAT_R) out.push({ u: u, d: d });
    }
    return out;
  }
  function drawBushThreats(g, t) {
    var th = bushThreats(); if (!th.length) return;
    for (var i = 0; i < th.length; i++) {
      var u = th[i].u, d = th[i].d;
      var near = 1 - clamp((d - 144) / (BUSH_THREAT_R - 144), 0, 1);
      var ph = (t * 1.5 + u.sid * 0.31) % 1;
      g.save(); g.translate(u.x, u.y + 2);
      var sg = g.createRadialGradient(0, 0, 3, 0, 0, 34);
      sg.addColorStop(0, 'rgba(10,14,24,' + (0.30 + near * 0.22).toFixed(2) + ')');
      sg.addColorStop(1, 'rgba(10,14,24,0)');
      g.fillStyle = sg; g.beginPath(); g.ellipse(0, 0, 34, 15, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,77,92,' + (0.26 + near * 0.30 + 0.12 * Math.sin(t * 6 + u.sid)).toFixed(2) + ')';
      g.lineWidth = 3.2; g.setLineDash([7, 6]); g.lineDashOffset = -t * 16;
      g.beginPath(); g.ellipse(0, 0, 27, 12, 0, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
      g.strokeStyle = 'rgba(255,130,110,' + ((1 - ph) * (0.16 + near * 0.26)).toFixed(2) + ')';
      g.lineWidth = 2.4;
      var rr = 22 + ph * 24;
      g.beginPath(); g.ellipse(0, 0, rr, rr * 0.44, 0, 0, Math.PI * 2); g.stroke();
      g.restore();
    }
  }

  function drawUnitBars(g, u, t) {
    var isPlayer = u === S.player;
    var isAllyTeam = S.mode === 'gemgrab' && u.team === 'blue';
    var col = isPlayer ? '#55dcff' : (isAllyTeam ? '#3a9bff' : '#ff4d5c');
    var hv = hOf(u);
    var bw = isPlayer ? 62 : 54, bh = isPlayer ? 9 : 8;
    var bx = Math.round(u.x - bw / 2), by = Math.round(u.y - (hv.h || 120) - 15);
    var hpFrac = clamp(u.hp / u.maxHp, 0, 1), ghFrac = clamp(u.ghostHp / u.maxHp, 0, 1);
    // 받침판
    g.fillStyle = 'rgba(8,12,22,.88)';
    rrPath(g, bx - 4, by - 4, bw + 8, bh + 8, 5.5); g.fill();
    g.fillStyle = 'rgba(255,255,255,.18)';
    rrPath(g, bx - 4, by - 4, bw + 8, 2.2, 1.1); g.fill();
    // 잃은 체력 잔상(드레인)
    if (ghFrac > hpFrac + 0.001) {
      g.fillStyle = 'rgba(255,236,226,.94)';
      rrPath(g, bx, by, bw * ghFrac, bh, 3.2); g.fill();
    }
    // 체력
    g.fillStyle = col;
    rrPath(g, bx, by, Math.max(bh, bw * hpFrac), bh, 3.2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.34)';
    rrPath(g, bx + 1.5, by + 1.1, Math.max(0, bw * hpFrac - 3), bh * 0.36, 1.8); g.fill();
    // 25% 눈금
    g.strokeStyle = 'rgba(8,12,22,.45)'; g.lineWidth = 1.6;
    g.beginPath();
    for (var q = 1; q <= 3; q++) { var tx = bx + bw * q / 4; if (tx < bx + bw * hpFrac - 1) { g.moveTo(tx, by + 0.5); g.lineTo(tx, by + bh - 0.5); } }
    g.stroke();
    // 테두리
    g.strokeStyle = isPlayer ? 'rgba(255,255,255,.88)' : 'rgba(8,12,22,.92)'; g.lineWidth = isPlayer ? 2 : 2.4;
    rrPath(g, bx - 2.2, by - 2.2, bw + 4.4, bh + 4.4, 4.4); g.stroke();
    // 내 캐릭터 표식 (체력바 위 화살표)
    if (isPlayer) {
      g.save(); g.translate(u.x, by - 11 + Math.sin(t * 5) * 1.8);
      g.fillStyle = '#55dcff'; g.strokeStyle = '#0b1220'; g.lineWidth = 2.6; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-8, -5); g.lineTo(8, -5); g.lineTo(0, 6); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    // 보호막
    if (u.shield > 0) {
      g.fillStyle = '#9fd8ff'; rrPath(g, bx, by - 7, bw * clamp(u.shield / 1500, 0, 1), 3.4, 1.6); g.fill();
    }
    // 탄창 (발밑)
    var pw = isPlayer ? 15 : 10, ph = isPlayer ? 6 : 4.4, gap = isPlayer ? 4 : 3;
    var totW = pw * 3 + gap * 2, ax = u.x - totW / 2, ay = u.y + (isPlayer ? 20 : 17);
    g.fillStyle = 'rgba(8,12,22,.84)'; rrPath(g, ax - 3, ay - 2.4, totW + 6, ph + 4.8, 4); g.fill();
    for (var i = 0; i < 3; i++) {
      var x0 = ax + i * (pw + gap);
      if (i < u.ammo) {
        g.fillStyle = u.overdriveT > 0 ? '#ff9a2e' : '#ffe14a';
        rrPath(g, x0, ay, pw, ph, 2.2); g.fill();
        g.fillStyle = 'rgba(255,255,255,.55)'; rrPath(g, x0 + 1, ay + 0.8, pw - 2, ph * 0.34, 1.4); g.fill();
      } else if (i === u.ammo && u.reloadT > 0 && u.ammo < 3) {
        var iv = Math.max(0.1, u.hero.reload * (u.overdriveT > 0 ? 0.2 : 1));
        var pf = clamp(u.reloadT / iv, 0, 1);
        g.fillStyle = 'rgba(255,255,255,.16)'; rrPath(g, x0, ay, pw, ph, 2.2); g.fill();
        g.fillStyle = 'rgba(255,225,74,.88)'; rrPath(g, x0, ay, pw * pf, ph, 2.2); g.fill();
      } else { g.fillStyle = 'rgba(255,255,255,.14)'; rrPath(g, x0, ay, pw, ph, 2.2); g.fill(); }
    }
    // 젬 / 큐브
    if (u.gems > 0) {
      var gx = bx + bw + 12, gy = by + bh / 2;
      T.drawGemShape(g, gx, gy, 0.92, 0, false);
      g.font = '700 15px PBNum, monospace'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 4; g.strokeStyle = '#10151f'; g.strokeText('×' + u.gems, gx + 10, gy + 0.5);
      g.fillStyle = '#f4e2ff'; g.fillText('×' + u.gems, gx + 10, gy + 0.5);
    }
    if (u.cubes > 0) {
      g.font = '700 14px PBNum, monospace'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 4; g.strokeStyle = '#10151f'; g.strokeText('+' + u.cubes, bx - 9, by + bh / 2 + 0.5);
      g.fillStyle = '#ffe14a'; g.fillText('+' + u.cubes, bx - 9, by + bh / 2 + 0.5);
    }
    g.textBaseline = 'alphabetic';
  }

  function drawUnit(g, u, t) {
    var pl = S.player;
    var isViewer = u === pl;
    if (!isViewer && !isVisibleTo(pl, u)) return;
    var hidden = u.inBush && u.exposeT <= 0;
    var alpha = 1;
    if (isViewer && u.stealthT > 0) alpha = 0.46;
    else if (u.stealthT > 0) alpha = 0.58;
    else if (hidden) alpha = isViewer ? 0.66 : 0.6;
    if (u.invulnT > 0 && Math.floor(t * 14) % 2 === 0) alpha *= 0.72;

    // 부드러운 접지 그림자
    g.save(); g.globalAlpha = 0.36 * alpha;
    var shg = g.createRadialGradient(u.x, u.y + 3, 2, u.x, u.y + 3, 33);
    shg.addColorStop(0, 'rgba(10,20,10,.95)'); shg.addColorStop(1, 'rgba(10,20,10,0)');
    g.fillStyle = shg; g.beginPath(); g.ellipse(u.x, u.y + 3, 32, 13, 0, 0, Math.PI * 2); g.fill();
    g.restore();

    drawFootRing(g, u, t);

    // 본체: 캐시 스프라이트 (없으면 벡터 폴백)
    var spr = u.hero._spr;
    if (!(spr && spr.ready && blitHero(g, u, spr.cv, alpha))) drawHeroVector(g, u, t, alpha);
    // 피격 화이트 플래시 (같은 포즈로 흰 실루엣 덧입힘)
    if (u.hitFlash > 0 && spr && spr.ready) {
      blitHero(g, u, spr.white, Math.pow(clamp(u.hitFlash / 0.14, 0, 1), 1.3) * 0.74 * alpha);
    }
    // 내 캐릭터 궁극기 충전 링은 스프라이트 위에 (몸에 가려지지 않도록)
    if (isViewer) drawUltRing(g, u, t);

    var hv = hOf(u), H = hv.h || 120, cy = u.y - H * 0.5;
    // 보호막
    if (u.shield > 0) {
      g.save();
      var sa = 0.5 + Math.sin(t * 6) * 0.1;
      g.fillStyle = 'rgba(120,200,255,.14)'; g.strokeStyle = 'rgba(160,225,255,' + sa.toFixed(2) + ')'; g.lineWidth = 3.4;
      g.beginPath(); g.ellipse(u.x, cy, 39, H * 0.6, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.restore();
    }
    // 기절 별
    if (u.stunT > 0) {
      g.save(); g.translate(u.x, u.y - H - 26);
      for (var s = 0; s < 3; s++) {
        var a = t * 5 + s * 2.094;
        var sx = Math.cos(a) * 24, sy = Math.sin(a) * 6 - 4;
        g.save(); g.translate(sx, sy); g.rotate(t * 4 + s);
        g.beginPath();
        for (var k = 0; k < 8; k++) { var ra = k * Math.PI / 4, rr = k % 2 ? 3 : 7.5; g[k ? 'lineTo' : 'moveTo'](Math.cos(ra) * rr, Math.sin(ra) * rr); }
        g.closePath(); g.fillStyle = '#ffe14a'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.8; g.stroke();
        g.restore();
      }
      g.restore();
    }
    // 은신 중 표시
    if (u.stealthT > 0) {
      g.save(); g.globalAlpha = 0.55;
      g.strokeStyle = '#25e6ff'; g.lineWidth = 2.4; g.setLineDash([5, 5]);
      g.beginPath(); g.ellipse(u.x, u.y - 4, 32, 14, t * 0.6, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
      g.restore();
    }
    // 치명타 대기 표시
    if (u.critNext > 0) {
      g.save(); g.translate(u.x + 30, cy - 6 + Math.sin(t * 8) * 2.5);
      g.fillStyle = '#ffe14a'; g.strokeStyle = INK; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(0, -9); g.lineTo(3.5, -2); g.lineTo(0, 6); g.lineTo(-3.5, -2); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
  }

  function drawPet(g, pt, t) {
    var bob = Math.sin(t * 10 + pt.bob) * 4;
    g.fillStyle = 'rgba(16,20,12,.28)';
    g.beginPath(); g.ellipse(pt.x, pt.y + 2, 15, 6, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.translate(pt.x, pt.y - 16 - bob * 0.4);
    var grd = g.createRadialGradient(0, 2, 2, 0, 0, 25);
    grd.addColorStop(0, 'rgba(255,232,130,.95)'); grd.addColorStop(0.55, 'rgba(255,140,40,.85)'); grd.addColorStop(1, 'rgba(255,90,40,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(0, 0, 25, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ff6a45'; g.strokeStyle = INK; g.lineWidth = 2.6; g.lineJoin = 'round';
    g.beginPath(); g.arc(0, 0, 12, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-9, -7); g.lineTo(-14, -19); g.lineTo(-3, -11); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(9, -7); g.lineTo(14, -19); g.lineTo(3, -11); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#ffe14a';
    g.beginPath(); g.ellipse(-4.5, -1, 2.4, 3, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(4.5, -1, 2.4, 3, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(10, 6); g.quadraticCurveTo(22, 10 + bob, 27, -2 + bob); g.quadraticCurveTo(18, 6, 12, 10); g.closePath();
    g.fillStyle = '#ff9a2e'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
    g.restore();
  }

  function drawOrb(g, x, y, r, color, vx, vy, t) {
    g.save();
    if (vx !== undefined) {
      var l = hyp(vx, vy) || 1;
      g.strokeStyle = color; g.globalAlpha = 0.45; g.lineWidth = r * 1.2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x - vx / l * r * 3.4, y - vy / l * r * 3.4); g.lineTo(x, y); g.stroke();
      g.globalAlpha = 1;
    }
    var gg = g.createRadialGradient(x, y, 1, x, y, r * 2.2);
    gg.addColorStop(0, 'rgba(255,255,255,.95)'); gg.addColorStop(0.35, color); gg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gg; g.beginPath(); g.arc(x, y, r * 2.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x - r * 0.15, y - r * 0.15, r * 0.42, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  function drawBombMarks(g, t) {
    for (var i = 0; i < S.projs.length; i++) {
      var p = S.projs[i];
      if (p.kind === 'bomb' || p.kind === 'bigbomb') {
        var R = p.big ? 170 : 80;
        var k = p.landed ? p.fuse / p.fuseMax : Math.min(1, p.t / p.dur);
        g.save();
        g.translate(p.tx, p.ty);
        g.fillStyle = p.landed ? 'rgba(255,80,60,' + (0.1 + 0.1 * Math.sin(t * 18) + 0.1) + ')' : 'rgba(255,140,60,.1)';
        g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
        g.strokeStyle = p.big ? 'rgba(255,90,70,.95)' : 'rgba(255,170,90,.95)'; g.lineWidth = p.big ? 5 : 3.5;
        g.setLineDash(p.big ? [12, 8] : [8, 6]); g.lineDashOffset = -t * 40;
        g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
        g.setLineDash([]);
        if (!p.landed) {
          g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = p.big ? 5 : 3;
          g.beginPath(); g.arc(0, 0, R * k, 0, Math.PI * 2); g.stroke();
        } else {
          g.strokeStyle = '#ffe14a'; g.lineWidth = 6;
          g.beginPath(); g.arc(0, 0, R + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(p.fuse / p.fuseMax, 0, 1)); g.stroke();
        }
        g.restore();
      } else if (p.kind === 'frag') {
        var kf = Math.min(1, p.t / p.dur);
        g.save(); g.translate(p.x, p.y);
        g.strokeStyle = 'rgba(255,170,90,.85)'; g.lineWidth = 3; g.setLineDash([6, 5]);
        g.beginPath(); g.arc(0, 0, 62, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
        g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 3;
        g.beginPath(); g.arc(0, 0, 62 * kf, 0, Math.PI * 2); g.stroke();
        g.restore();
      }
    }
  }

  function drawProjectiles(g, t) {
    for (var i = 0; i < S.projs.length; i++) {
      var p = S.projs[i];
      switch (p.kind) {
        case 'bomb': case 'bigbomb': {
          // 그림자
          g.save(); g.globalAlpha = 0.28; g.fillStyle = '#16200f';
          g.beginPath(); g.ellipse(p.x, p.y + 2, p.big ? 26 : 15, p.big ? 10 : 6, 0, 0, Math.PI * 2); g.fill(); g.restore();
          var bx = p.x, by = p.y - 24 - p.z, br = p.big ? 23 : 14;
          g.save(); g.translate(bx, by); g.rotate(p.landed ? Math.sin(t * 22) * 0.06 : p.t * 6);
          // 폭탄 몸통
          g.fillStyle = '#2c3340'; g.strokeStyle = INK; g.lineWidth = 3.2;
          g.beginPath(); g.arc(0, 0, br, 0, Math.PI * 2); g.fill(); g.stroke();
          g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(-br * 0.32, -br * 0.36, br * 0.34, br * 0.22, -0.6, 0, Math.PI * 2); g.fill();
          // 도화선 + 불꽃
          g.beginPath(); g.moveTo(br * 0.35, -br * 0.75); g.quadraticCurveTo(br * 0.8, -br * 1.3, br * 0.45, -br * 1.7);
          g.strokeStyle = '#8a6238'; g.lineWidth = 3.2; g.lineCap = 'round'; g.stroke();
          var sp = 1 + Math.sin(t * 22) * 0.3;
          g.fillStyle = '#ffb02e'; g.beginPath(); g.arc(br * 0.45, -br * 1.8, 5.5 * sp, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#fff7c2'; g.beginPath(); g.arc(br * 0.45, -br * 1.8, 2.6 * sp, 0, Math.PI * 2); g.fill();
          if (p.big) { g.fillStyle = '#ff8a2f'; g.beginPath(); g.arc(0, 2, br * 0.32, 0, Math.PI * 2); g.fill(); }
          g.restore();
          if (p.landed) {
            g.save(); g.font = '900 26px PBTitle, Jua, sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round';
            g.lineWidth = 6; g.strokeStyle = '#10151f'; g.strokeText(Math.ceil(p.fuse), bx, by - 34);
            g.fillStyle = '#ffe14a'; g.fillText(Math.ceil(p.fuse), bx, by - 34);
            g.restore();
          }
          break;
        }
        case 'frag': {
          g.save(); g.globalAlpha = 0.25; g.fillStyle = '#16200f';
          g.beginPath(); g.ellipse(p.x, p.y + 2, 11, 5, 0, 0, Math.PI * 2); g.fill(); g.restore();
          drawOrb(g, p.x, p.y - 22 - p.z, 8, '#ff9a3c', undefined, undefined, t);
          g.save(); g.translate(p.x, p.y - 22 - p.z); g.rotate(p.t * 14);
          g.fillStyle = '#2c3340'; g.strokeStyle = INK; g.lineWidth = 2.4;
          g.beginPath(); g.arc(0, 0, 8.5, 0, Math.PI * 2); g.fill(); g.stroke();
          g.restore();
          break;
        }
        case 'shuriken': {
          var sy = p.y - 26;
          g.save(); g.translate(p.x, sy); g.rotate(p.spin);
          g.fillStyle = 'rgba(37,230,255,.22)'; g.beginPath(); g.arc(0, 0, 24, 0, Math.PI * 2); g.fill();
          g.beginPath();
          for (var k = 0; k < 8; k++) { var a = k * Math.PI / 4, r = k % 2 ? 6 : 18; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
          g.closePath(); g.fillStyle = p.crit ? '#ffe14a' : '#7df6ff'; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
          g.beginPath(); g.arc(0, 0, 4, 0, Math.PI * 2); g.fillStyle = '#1b2c4f'; g.fill();
          g.restore();
          break;
        }
        case 'drop': {
          drawOrb(g, p.x, p.y - 24, 8.5, p.color, p.vx, p.vy, t);
          break;
        }
        case 'veil': {
          var lv = hyp(p.vx, p.vy) || 1;
          var ux = p.vx / lv, uy = p.vy / lv;
          var vx0 = p.x, vy0 = p.y - 24;
          g.save();
          var grd = g.createLinearGradient(vx0 - ux * 120, vy0 - uy * 120, vx0, vy0);
          grd.addColorStop(0, 'rgba(255,224,122,0)'); grd.addColorStop(1, 'rgba(255,224,122,.9)');
          g.strokeStyle = grd; g.lineWidth = 7; g.lineCap = 'round';
          g.beginPath(); g.moveTo(vx0 - ux * 120, vy0 - uy * 120); g.lineTo(vx0, vy0); g.stroke();
          g.strokeStyle = '#fffbe6'; g.lineWidth = 2.6;
          g.beginPath(); g.moveTo(vx0 - ux * 46, vy0 - uy * 46); g.lineTo(vx0, vy0); g.stroke();
          g.fillStyle = p.crit ? '#ffe14a' : '#fff3b0'; g.strokeStyle = INK; g.lineWidth = 2.4;
          g.save(); g.translate(vx0, vy0); g.rotate(Math.atan2(uy, ux));
          g.beginPath(); g.moveTo(13, 0); g.lineTo(0, -6); g.lineTo(-10, 0); g.lineTo(0, 6); g.closePath(); g.fill(); g.stroke();
          g.restore();
          g.restore();
          break;
        }
        case 'wave': {
          var wxp = p.x, wyp = p.y - 22;
          g.save(); g.translate(wxp, wyp); g.rotate(Math.atan2(p.vy, p.vx));
          var wg = g.createRadialGradient(0, 0, 2, 0, 0, p.r + 6);
          wg.addColorStop(0, 'rgba(255,240,180,.55)'); wg.addColorStop(1, 'rgba(140,255,190,.12)');
          g.fillStyle = wg; g.beginPath(); g.ellipse(0, 0, p.r * 1.1, p.r * 0.86, 0, 0, Math.PI * 2); g.fill();
          g.strokeStyle = 'rgba(170,255,210,.95)'; g.lineWidth = 4;
          g.beginPath(); g.arc(-6, 0, p.r, -0.95, 0.95); g.stroke();
          g.strokeStyle = 'rgba(255,246,200,.9)'; g.lineWidth = 3;
          g.beginPath(); g.arc(-16, 0, p.r * 0.78, -0.9, 0.9); g.stroke();
          g.restore();
          break;
        }
        case 'volt': {
          var vyy = p.y - 24;
          drawOrb(g, p.x, vyy, 10, p.color, p.vx, p.vy, t);
          g.save(); g.translate(p.x, vyy); g.rotate(t * 9);
          g.strokeStyle = '#25e6ff'; g.lineWidth = 2.6; g.lineJoin = 'round';
          g.beginPath(); g.moveTo(-17, -4); g.lineTo(-9, 3); g.lineTo(-14, 9); g.moveTo(16, -6); g.lineTo(10, 1); g.lineTo(15, 8);
          g.stroke(); g.restore();
          break;
        }
        case 'fire': {
          drawOrb(g, p.x, p.y - 24, 7.5, p.color, p.vx, p.vy, t);
          g.save(); g.globalAlpha = 0.6; g.fillStyle = '#ffe14a';
          g.beginPath(); g.arc(p.x, p.y - 24, 3.2 + Math.sin(t * 30 + i) * 0.8, 0, Math.PI * 2); g.fill(); g.restore();
          break;
        }
        case 'bass': {
          var byy = p.y - 22;
          g.save(); g.translate(p.x, byy); g.rotate(t * 5);
          g.strokeStyle = 'rgba(92,255,192,.95)'; g.lineWidth = 4.5;
          g.beginPath(); g.arc(0, 0, 18, 0, Math.PI * 2); g.stroke();
          g.strokeStyle = 'rgba(255,90,216,.85)'; g.lineWidth = 3;
          g.beginPath(); g.arc(0, 0, 11, 0.4, 0.4 + Math.PI * 1.5); g.stroke();
          g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2;
          g.beginPath(); g.arc(0, 0, 23, 0, Math.PI * 1.2); g.stroke();
          g.restore();
          break;
        }
        case 'basschain': {
          g.save();
          g.strokeStyle = 'rgba(92,255,192,.8)'; g.lineWidth = 5; g.lineCap = 'round';
          g.beginPath(); g.moveTo(p.sx, p.sy - 22); g.lineTo(p.x, p.y - 22); g.stroke();
          g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2;
          g.beginPath(); g.moveTo(p.sx, p.sy - 22); g.lineTo(p.x, p.y - 22); g.stroke();
          g.strokeStyle = '#5cffc0'; g.lineWidth = 3.5;
          g.beginPath(); g.arc(p.x, p.y - 22, 16, 0, Math.PI * 2); g.stroke();
          g.restore();
          break;
        }
      }
    }
  }

  function drawBeams(g, t) {
    for (var i = 0; i < S.beams.length; i++) {
      var b = S.beams[i], k = b.t / b.dur, a = 1 - k;
      var y1 = b.y1 - 24, y2 = b.y2 - 24;
      g.save(); g.lineCap = 'round';
      g.globalAlpha = a * 0.4; g.strokeStyle = '#ffe07a'; g.lineWidth = 26 + k * 26;
      g.beginPath(); g.moveTo(b.x1, y1); g.lineTo(b.x2, y2); g.stroke();
      g.globalAlpha = a * 0.95; g.strokeStyle = '#ffe07a'; g.lineWidth = 10 + k * 8;
      g.beginPath(); g.moveTo(b.x1, y1); g.lineTo(b.x2, y2); g.stroke();
      g.globalAlpha = a; g.strokeStyle = '#ffffff'; g.lineWidth = 3.5 + k * 3;
      g.beginPath(); g.moveTo(b.x1, y1); g.lineTo(b.x2, y2); g.stroke();
      g.restore();
    }
  }

  function drawVortices(g, t) {
    for (var i = 0; i < S.vortices.length; i++) {
      var v = S.vortices[i], k = clamp(v.t / v.dur, 0, 1), fade = Math.min(1, (1 - k) * 3) * Math.min(1, k * 6);
      g.save(); g.translate(v.x, v.y - 14);
      var gr = g.createRadialGradient(0, 0, 4, 0, 0, v.r);
      gr.addColorStop(0, 'rgba(20,30,60,' + (0.55 * fade).toFixed(2) + ')'); gr.addColorStop(0.6, 'rgba(37,120,255,' + (0.18 * fade).toFixed(2) + ')'); gr.addColorStop(1, 'rgba(37,200,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, v.r, 0, Math.PI * 2); g.fill();
      for (var s = 0; s < 4; s++) {
        var rr = 34 + s * 42, a0 = t * (3.4 + s * 0.5) * (s % 2 ? -1 : 1) + s;
        g.strokeStyle = s % 2 ? 'rgba(255,225,74,' + (0.85 * fade).toFixed(2) + ')' : 'rgba(60,215,255,' + (0.85 * fade).toFixed(2) + ')';
        g.lineWidth = 5 - s * 0.6; g.lineCap = 'round';
        g.beginPath(); g.arc(0, 0, rr, a0, a0 + 2.1); g.stroke();
      }
      g.fillStyle = 'rgba(255,255,255,' + (0.7 * fade).toFixed(2) + ')';
      g.beginPath(); g.arc(0, 0, 8 + Math.sin(t * 12) * 2, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  }

  function drawZones(g, t) {
    for (var i = 0; i < S.zones.length; i++) {
      var z = S.zones[i], k = clamp(z.t / z.dur, 0, 1);
      g.save();
      var gr = g.createRadialGradient(z.x, z.y, 8, z.x, z.y, z.r);
      gr.addColorStop(0, 'rgba(150,255,205,.34)'); gr.addColorStop(0.7, 'rgba(110,230,170,.22)'); gr.addColorStop(1, 'rgba(110,230,170,.08)');
      g.fillStyle = gr; g.beginPath(); g.arc(z.x, z.y, z.r, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(140,255,200,.95)'; g.lineWidth = 5; g.setLineDash([14, 10]); g.lineDashOffset = -t * 30;
      g.beginPath(); g.arc(z.x, z.y, z.r, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
      g.strokeStyle = 'rgba(255,225,74,.9)'; g.lineWidth = 6;
      g.beginPath(); g.arc(z.x, z.y, z.r + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2.5;
      g.beginPath(); g.arc(z.x, z.y, z.r * 0.55 + Math.sin(t * 3 + i) * 6, 0, Math.PI * 2); g.stroke();
      g.restore();
    }
  }

  function drawGroundItems(g, t) {
    for (var i = 0; i < S.gems.length; i++) {
      var gm = S.gems[i];
      var bob = gm.z <= 0 ? 4 + Math.sin(t * 3.2 + gm.rot) * 3 : 0;
      g.save(); g.globalAlpha = 0.28; g.fillStyle = '#16200f';
      g.beginPath(); g.ellipse(gm.x, gm.y + 2, 14, 5.5, 0, 0, Math.PI * 2); g.fill(); g.restore();
      T.drawGemShape(g, gm.x, gm.y - 15 - gm.z - bob, 1.35, gm.rot, true);
      // 반짝
      var sp = Math.abs(Math.sin(t * 4 + gm.rot * 3));
      if (sp > 0.86) { g.save(); g.globalAlpha = (sp - 0.86) / 0.14; T.star(g, gm.x + 8, gm.y - 34 - gm.z - bob, 6, 1); g.restore(); }
    }
    for (var j = 0; j < S.cubes.length; j++) {
      var c = S.cubes[j];
      var bobc = c.z <= 0 ? 3 + Math.sin(t * 3 + c.rot) * 2.5 : 0;
      g.save(); g.globalAlpha = 0.28; g.fillStyle = '#16200f';
      g.beginPath(); g.ellipse(c.x, c.y + 2, 15, 6, 0, 0, Math.PI * 2); g.fill(); g.restore();
      T.drawCubeShape(g, c.x, c.y - 16 - c.z - bobc, 1.16, t);
    }
  }

  function drawAimGuides(g, t) {
    // 베일 레일샷 조준선 (충전 중인 모든 유닛)
    for (var i = 0; i < S.units.length; i++) {
      var u = S.units[i];
      if (!u.alive || !u.rail) continue;
      var prog = 1 - clamp(u.rail.t / u.rail.dur, 0, 1);
      var ca = Math.cos(u.rail.aim), sa = Math.sin(u.rail.aim);
      var x1 = u.x, y1 = u.y - 24, x2 = u.x + ca * 1900, y2 = u.y - 24 + sa * 1900;
      g.save();
      g.strokeStyle = 'rgba(255,224,122,' + (0.35 + prog * 0.55 + Math.sin(t * 30) * 0.08).toFixed(2) + ')';
      g.lineWidth = 2 + prog * 5; g.setLineDash([16, 10]); g.lineDashOffset = -t * 120;
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      g.setLineDash([]);
      g.strokeStyle = 'rgba(255,255,255,' + (0.5 + prog * 0.5).toFixed(2) + ')'; g.lineWidth = 1.6 + prog * 2.4;
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      g.restore();
    }
    var p = S.player; if (!p || !p.alive) return;
    // 모바일 드래그 수동 조준
    if (IS_TOUCH && input.aimDrag.active) {
      var ang = input.aimDrag.angle, rng = KIT[p.hero.id].range;
      var len = clamp(rng * (0.45 + input.aimDrag.power * 0.55), 120, rng);
      var ax = p.x + Math.cos(ang) * len, ay = p.y - 24 + Math.sin(ang) * len;
      g.save(); g.strokeStyle = 'rgba(255,225,74,.85)'; g.lineWidth = 4; g.lineCap = 'round'; g.setLineDash([10, 8]);
      g.beginPath(); g.moveTo(p.x + Math.cos(ang) * 44, p.y - 24 + Math.sin(ang) * 44); g.lineTo(ax, ay); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(255,225,74,.9)'; g.beginPath(); g.arc(ax, ay, 9, 0, Math.PI * 2); g.fill();
      g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke();
      g.restore();
    }
    // 모르타 착지 예고 (플레이어)
    if (p.hero.id === 'morta' && !p.burst && p.ammo > 0) {
      var pt = null;
      if (!IS_TOUCH && input.mouseMoved) pt = [input.worldMx, input.worldMy];
      else if (IS_TOUCH && input.aimDrag.active) {
        var d0 = lerp(130, 430, clamp(input.aimDrag.power, 0.15, 1));
        pt = [p.x + Math.cos(input.aimDrag.angle) * d0, p.y + Math.sin(input.aimDrag.angle) * d0];
      } else {
        var tgt = findAutoTarget(p, 430, false);
        if (tgt) pt = [tgt.x, tgt.y];
      }
      if (pt) {
        var dx = pt[0] - p.x, dy = pt[1] - p.y, dd = hyp(dx, dy) || 1, m = clamp(dd, 130, 430);
        var lx = p.x + dx / dd * m, ly = p.y + dy / dd * m;
        g.save(); g.globalAlpha = 0.85;
        g.strokeStyle = 'rgba(255,170,90,.95)'; g.lineWidth = 3.5; g.setLineDash([8, 6]); g.lineDashOffset = -t * 50;
        g.beginPath(); g.arc(lx, ly, 80, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
        g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2.5;
        g.beginPath(); g.arc(lx, ly, 14, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.moveTo(lx - 20, ly); g.lineTo(lx + 20, ly); g.moveTo(lx, ly - 20); g.lineTo(lx, ly + 20); g.stroke();
        g.restore();
      }
    }
  }

  function drawParts(g, t) {
    for (var i = 0; i < S.parts.length; i++) {
      var p = S.parts[i], k = clamp(p.life / p.max, 0, 1);
      g.save();
      if (p.shape === 'spark') {
        g.globalAlpha = Math.min(1, k * 1.6); g.strokeStyle = p.color; g.lineWidth = p.size * 0.8; g.lineCap = 'round';
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); g.stroke();
      } else if (p.shape === 'rect') {
        g.globalAlpha = Math.min(1, k * 1.5); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.color;
        g.fillRect(-p.size, -p.size * 0.6, p.size * 2, p.size * 1.2);
      } else if (p.shape === 'smoke') {
        g.globalAlpha = k * 0.45; g.fillStyle = p.color;
        g.beginPath(); g.arc(p.x, p.y, p.size * (1.7 - k * 0.8), 0, Math.PI * 2); g.fill();
      } else if (p.shape === 'plus') {
        g.globalAlpha = k; g.translate(p.x, p.y); g.fillStyle = p.color;
        g.fillRect(-p.size * 0.42, -p.size, p.size * 0.84, p.size * 2); g.fillRect(-p.size, -p.size * 0.42, p.size * 2, p.size * 0.84);
      } else {
        g.globalAlpha = k; g.fillStyle = p.color;
        g.beginPath(); g.arc(p.x, p.y, p.size, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }
  }

  function drawFx(g, t) {
    for (var i = 0; i < S.fx.length; i++) {
      var f = S.fx[i], k = clamp(f.t / f.dur, 0, 1);
      if (f.type === 'ring') {
        var e = 1 - Math.pow(1 - k, 3);
        g.save(); g.globalAlpha = 1 - k * k; g.strokeStyle = f.color; g.lineWidth = f.width * (1 - k * 0.6);
        g.beginPath(); g.arc(f.x, f.y, lerp(f.r0, f.r1, e), 0, Math.PI * 2); g.stroke();
        g.restore();
      } else if (f.type === 'flash') {
        g.save(); g.globalAlpha = (1 - k) * 0.92;
        var gg = g.createRadialGradient(f.x, f.y, 1, f.x, f.y, f.r * (1 + k));
        gg.addColorStop(0, '#ffffff'); gg.addColorStop(0.55, f.color); gg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gg; g.beginPath(); g.arc(f.x, f.y, f.r * (1 + k), 0, Math.PI * 2); g.fill();
        g.restore();
      } else if (f.type === 'slash') {
        // 초승달 베기 궤적
        g.save(); g.translate(f.x, f.y);
        var sweepK = clamp(k / 0.55, 0, 1);
        var sweepE = 1 - Math.pow(1 - sweepK, 2.4);
        var a0 = f.aim - f.halfArc, aSpan = f.halfArc * 2 * sweepE;
        var R = f.range * 1.04, rin = R * 0.48;
        var fade = Math.pow(1 - k, 1.3);
        g.globalAlpha = fade * 0.95;
        g.beginPath();
        g.arc(0, 0, R, a0, a0 + aSpan);
        g.arc(0, 0, rin, a0 + aSpan, a0, true);
        g.closePath();
        var sg = g.createRadialGradient(0, 0, rin, 0, 0, R);
        sg.addColorStop(0, 'rgba(255,255,255,.06)'); sg.addColorStop(0.42, f.color); sg.addColorStop(0.86, f.color); sg.addColorStop(1, '#ffffff');
        g.fillStyle = sg; g.fill();
        g.globalAlpha = fade;
        g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 5; g.lineCap = 'round';
        g.beginPath(); g.arc(0, 0, R, a0 + aSpan - 0.26, a0 + aSpan); g.stroke();
        g.restore();
      } else if (f.type === 'ghost') {
        var spr = f.hero._spr, hvG = HV[f.hero.id] || {};
        if (spr && spr.ready) {
          var tint = SPR.tint(f.hero, f.tint || '#25e6ff');
          g.save(); g.globalAlpha = (1 - k) * 0.55;
          g.translate(f.x, f.y);
          var fl = (Math.cos(f.aim) * (hvG.face || 1) < 0) ? -1 : 1;
          var ksc = (hvG.h || 120) / spr.bboxH;
          g.scale(fl, 1); g.scale(ksc, ksc);
          g.translate(-spr.anchorX, -spr.anchorY);
          g.drawImage(tint, 0, 0);
          g.restore();
        } else {
          g.save(); g.globalAlpha = (1 - k) * 0.45; g.translate(f.x, f.y); g.scale(1.02, 1.02);
          f.hero.draw(g, { t: t, phase: f.phase, walk: 1, aim: f.aim, atk: 0, ultK: 0, hurt: 0 });
          g.restore();
        }
      } else if (f.type === 'muzzle') {
        // 총구 화염: 부채꼴 불꽃 + 십자 스파크
        var mk = 1 - k;
        g.save(); g.translate(f.x, f.y); g.rotate(f.aim);
        var ml = f.len * (0.55 + mk * 0.8), mr = f.r * (0.7 + mk * 0.5);
        g.globalAlpha = Math.min(1, mk * 1.6);
        var mg = g.createLinearGradient(0, 0, ml, 0);
        mg.addColorStop(0, '#ffffff'); mg.addColorStop(0.35, f.color); mg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = mg;
        g.beginPath();
        g.moveTo(-4, 0); g.lineTo(ml * 0.35, -mr * 0.52); g.lineTo(ml, 0); g.lineTo(ml * 0.35, mr * 0.52);
        g.closePath(); g.fill();
        g.strokeStyle = '#ffffff'; g.lineWidth = 3.2; g.lineCap = 'round';
        g.beginPath(); g.moveTo(0, 0); g.lineTo(ml * 1.15, 0); g.moveTo(ml * 0.25, -mr * 0.92); g.lineTo(ml * 0.25, mr * 0.92); g.stroke();
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(2, 0, mr * 0.44, 0, Math.PI * 2); g.fill();
        g.restore();
      } else if (f.type === 'hitstar') {
        // 적중 순간 별 모양 타격선
        var hk = 1 - k;
        g.save(); g.translate(f.x, f.y); g.rotate(f.dir + 0.2);
        g.globalAlpha = hk * 0.55;
        g.strokeStyle = f.color; g.lineWidth = 6.5; g.lineCap = 'round';
        g.beginPath();
        for (var hq = 0; hq < 6; hq++) {
          var ha = hq * Math.PI / 3 + 0.3, hr0 = f.r * (0.2 + k * 0.4), hr1 = f.r * (0.6 + k * 0.6);
          g.moveTo(Math.cos(ha) * hr0, Math.sin(ha) * hr0); g.lineTo(Math.cos(ha) * hr1, Math.sin(ha) * hr1);
        }
        g.stroke();
        g.globalAlpha = hk;
        g.strokeStyle = '#ffffff'; g.lineWidth = 3.4;
        g.beginPath();
        for (var hq2 = 0; hq2 < 6; hq2++) {
          var ha2 = hq2 * Math.PI / 3 + 0.3, hr02 = f.r * (0.25 + k * 0.4), hr12 = f.r * (0.75 + k * 0.85);
          g.moveTo(Math.cos(ha2) * hr02, Math.sin(ha2) * hr02); g.lineTo(Math.cos(ha2) * hr12, Math.sin(ha2) * hr12);
        }
        g.stroke();
        g.restore();
      } else if (f.type === 'pick') {
        // 획득 순간 반짝 별가루
        var pk = k;
        g.save(); g.translate(f.x, f.y - pk * 18);
        g.globalAlpha = 1 - pk;
        for (var ps = 0; ps < 6; ps++) {
          var pa = ps * 1.047 + f.t * 2;
          var pd = 16 + pk * 36;
          T.star(g, Math.cos(pa) * pd, Math.sin(pa) * pd * 0.7, 5.8 * (1 - pk * 0.5), 1);
        }
        g.restore();
      } else if (f.type === 'shock') {
        // 킬 순간 충격파
        g.save(); g.translate(f.x, f.y);
        var sk = 1 - Math.pow(1 - k, 2.4);
        g.globalAlpha = (1 - k) * 0.85;
        g.strokeStyle = '#ffffff'; g.lineWidth = 10 * (1 - k) + 1.5;
        g.beginPath(); g.arc(0, 0, 18 + sk * 76, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = f.color; g.lineWidth = 6 * (1 - k) + 1;
        g.beginPath(); g.arc(0, 0, 8 + sk * 54, 0, Math.PI * 2); g.stroke();
        g.restore();
      }
    }
  }

  function drawTexts(g, t) {
    for (var i = 0; i < S.texts.length; i++) {
      var tx = S.texts[i], k = clamp(tx.t / tx.dur, 0, 1);
      var sc = 1;
      if (tx.t < 0.16) { var q = tx.t / 0.16; sc = lerp(tx.crit ? 2.3 : 1.85, 1, 1 - (1 - q) * (1 - q)); }
      var alpha = k > 0.68 ? 1 - (k - 0.68) / 0.32 : 1;
      g.save(); g.globalAlpha = alpha;
      g.translate(tx.x, tx.y); g.scale(sc, sc);
      if (tx.crit) g.rotate(-0.06);
      g.font = '900 ' + tx.size + 'px PBTitle, Jua, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.fillStyle = 'rgba(8,12,22,.55)'; g.fillText(tx.text, 0, tx.size * 0.16);
      g.lineWidth = Math.max(4, tx.size * 0.34); g.strokeStyle = '#0b101c';
      g.strokeText(tx.text, 0, 0);
      g.fillStyle = tx.color; g.fillText(tx.text, 0, 0);
      g.restore();
    }
  }

  function drawGas(g, t) {
    if (S.mode !== 'showdown' || !S.sd) return;
    var sd = S.sd, R = sd.gasR, cx = T.mineCx, cy = T.mineCy;
    var active = sd.gasT > sd.delay;
    var a = clamp((active ? 0.2 : 0.1) + sd.progress * 0.28, 0, 0.48);
    var v = S.view, z = S.zoom;
    var rx0 = S.cam.x - v.w / 2 / z - 90, ry0 = S.cam.y - v.h / 2 / z - 90, rx1 = S.cam.x + v.w / 2 / z + 90, ry1 = S.cam.y + v.h / 2 / z + 90;
    g.save();
    g.beginPath();
    g.rect(rx0, ry0, rx1 - rx0, ry1 - ry0);
    g.moveTo(cx + R, cy);
    g.arc(cx, cy, R, 0, Math.PI * 2, true);
    g.fillStyle = 'rgba(118,44,190,' + a.toFixed(3) + ')';
    g.fill('evenodd');
    // 경계
    g.strokeStyle = 'rgba(220,160,255,.95)'; g.lineWidth = 6;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2.2;
    g.beginPath(); g.arc(cx, cy, R - 5, 0, Math.PI * 2); g.stroke();
    // 안쪽 번짐
    var gg = g.createRadialGradient(cx, cy, Math.max(0, R - 130), cx, cy, R);
    gg.addColorStop(0, 'rgba(160,90,255,0)'); gg.addColorStop(1, 'rgba(176,110,255,' + (a + 0.16).toFixed(3) + ')');
    g.fillStyle = gg; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    // 소용돌이 안개
    for (var i = 0; i < 26; i++) {
      var ang = i * 0.92 + t * (0.22 + (i % 3) * 0.07);
      var rr = R + 34 + ((i * 53) % 150) + Math.sin(t * 1.6 + i) * 14;
      var px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr * 0.7;
      var pg = g.createRadialGradient(px, py, 4, px, py, 64);
      pg.addColorStop(0, 'rgba(186,120,255,.3)'); pg.addColorStop(1, 'rgba(186,120,255,0)');
      g.fillStyle = pg; g.beginPath(); g.arc(px, py, 64, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  function drawReticle(g, t) {
    if (IS_TOUCH || !input.mouseMoved) return;
    var x = input.worldMx, y = input.worldMy;
    g.save(); g.translate(x, y);
    g.strokeStyle = 'rgba(255,225,74,.95)'; g.lineWidth = 2.6; g.lineCap = 'round';
    g.beginPath(); g.arc(0, 0, 11, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(-18, 0); g.lineTo(-6, 0); g.moveTo(6, 0); g.lineTo(18, 0); g.moveTo(0, -18); g.lineTo(0, -6); g.moveTo(0, 6); g.lineTo(0, 18); g.stroke();
    g.fillStyle = 'rgba(255,225,74,.95)'; g.beginPath(); g.arc(0, 0, 2.4, 0, Math.PI * 2); g.fill();
    g.restore();
    // 플레이어 조준점 표시선
    var p = S.player;
    if (p && p.alive) {
      var d = dist(p.x, p.y, x, y);
      if (d > 30) {
        g.save(); g.globalAlpha = 0.35; g.strokeStyle = '#ffffff'; g.lineWidth = 2.4; g.setLineDash([6, 8]);
        g.beginPath(); g.moveTo(p.x + (x - p.x) / d * 42, p.y - 24 + (y - p.y) / d * 42); g.lineTo(x, y); g.stroke(); g.setLineDash([]); g.restore();
      }
    }
  }

  function renderGame(t) {
    var v = S.view, w = v.w, h = v.h, dpr = v.dpr, z = S.zoom;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#5fae4d'; ctx.fillRect(0, 0, w, h);
    var fin = S.finish ? clamp(S.finish.t / S.finish.dur, 0, 1) : 0;
    if (fin > 0) z *= 1 + 0.085 * Math.sin(Math.PI * Math.min(1, fin * 1.08));
    var sh = S.shake;
    var shx = sh > 0 ? (Math.random() * 2 - 1) * sh : 0, shy = sh > 0 ? (Math.random() * 2 - 1) * sh : 0;
    ctx.save();
    ctx.translate(w / 2 + shx, h / 2 + shy);
    ctx.scale(z, z);
    ctx.translate(-S.cam.x, -S.cam.y);
    var vx0 = S.cam.x - w / 2 / z - 40, vy0 = S.cam.y - h / 2 / z - 40;
    var vx1 = S.cam.x + w / 2 / z + 40, vy1 = S.cam.y + h / 2 / z + 40;

    var bg = T.getBackground();
    if (bg) ctx.drawImage(bg, -T.SURROUND, -T.SURROUND, MW + T.SURROUND * 2, MH + T.SURROUND * 2);
    if (T.mineCx > vx0 - 220 && T.mineCx < vx1 + 220 && T.mineCy > vy0 - 220 && T.mineCy < vy1 + 220) T.drawMine(ctx, t);

    drawZones(ctx, t);
    drawGroundItems(ctx, t);
    drawBombMarks(ctx, t);
    drawAimGuides(ctx, t);

    // 플레이어가 숨어 있는 부쉬는 유닛 아래에 반투명으로 깔림
    T.drawBushesUnder(ctx, t, [vx0, vy0, vx1, vy1], S.player);

    // Y 정렬 드로어블
    var list = [];
    for (var i = 0; i < S.crates.length; i++) {
      var c = S.crates[i]; if (!c.alive) continue;
      if (c.x < vx0 - 70 || c.x > vx1 + 70 || c.y < vy0 - 70 || c.y > vy1 + 70) continue;
      list.push({ y: c.y + 14, k: 0, o: c });
    }
    for (var j = 0; j < S.units.length; j++) {
      var u = S.units[j]; if (!u.alive) continue;
      if (u.x < vx0 - 90 || u.x > vx1 + 90 || u.y < vy0 - 180 || u.y > vy1 + 90) continue;
      list.push({ y: u.y, k: 1, o: u });
    }
    for (var p = 0; p < S.pets.length; p++) list.push({ y: S.pets[p].y, k: 2, o: S.pets[p] });
    list.sort(function (a, b) { return a.y - b.y; });
    for (var q = 0; q < list.length; q++) {
      var it = list[q];
      if (it.k === 0) T.drawCrate(ctx, it.o, t);
      else if (it.k === 1) drawUnit(ctx, it.o, t);
      else drawPet(ctx, it.o, t);
    }
    // 부쉬 (이어 붙은 패치 단위 캐노피 + 플레이어 은신 시 반투명 페이드)
    T.drawBushes(ctx, t, [vx0, vy0, vx1, vy1], S.player, S.units);
    drawBushThreats(ctx, t);
    // 체력바 · 탄창 · 내 캐릭터 표식 (부쉬 위에 또렷하게)
    for (var ub = 0; ub < S.units.length; ub++) {
      var uu = S.units[ub];
      if (!uu.alive) continue;
      if (uu !== S.player && !isVisibleTo(S.player, uu)) continue;
      if (uu.x < vx0 - 90 || uu.x > vx1 + 90 || uu.y < vy0 - 190 || uu.y > vy1 + 90) continue;
      drawUnitBars(ctx, uu, t);
    }

    drawProjectiles(ctx, t);
    drawVortices(ctx, t);
    drawBeams(ctx, t);
    drawParts(ctx, t);
    drawFx(ctx, t);
    drawGas(ctx, t);
    drawTexts(ctx, t);
    drawReticle(ctx, t);
    ctx.restore();

    // 매치 종료 슬로우모션 피니시: 시네마 바 + 비네트
    if (fin > 0) {
      var bh = Math.min(h * 0.12, 46) * Math.sin(Math.PI * Math.min(1, fin * 1.05));
      ctx.fillStyle = 'rgba(6,8,14,.92)';
      ctx.fillRect(0, 0, w, bh); ctx.fillRect(0, h - bh, w, bh);
      var fvg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
      fvg.addColorStop(0, 'rgba(10,12,20,0)'); fvg.addColorStop(1, 'rgba(10,12,20,' + (0.42 * Math.sin(Math.PI * fin)).toFixed(3) + ')');
      ctx.fillStyle = fvg; ctx.fillRect(0, 0, w, h);
    }

    // 피격 임팩트 화이트 플래시
    if (S.flash > 0.004) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.32, S.flash).toFixed(3) + ')'; ctx.fillRect(0, 0, w, h); }
    // 저체력 경고 비네트
    if (S.screen === 'game' && S.player && S.player.alive) {
      var hpF = S.player.hp / S.player.maxHp;
      if (hpF < 0.32) {
        var lvA = (0.32 - hpF) / 0.32 * (0.3 + 0.14 * Math.sin(t * 7));
        var lvG = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
        lvG.addColorStop(0, 'rgba(255,40,60,0)'); lvG.addColorStop(1, 'rgba(255,40,60,' + lvA.toFixed(3) + ')');
        ctx.fillStyle = lvG; ctx.fillRect(0, 0, w, h);
      }
    }
    // Day 8: 젬 카운트다운 긴박감 — 남은 시간이 짧을수록 강해지는 가장자리 비네트
    if (S.screen === 'game' && S.mode === 'gemgrab' && S.gg && !S.finish) {
      var ggv = S.gg, sidev = null, tvv = 0;
      if (ggv.cdBlue >= 0 && ggv.cdRed >= 0) { if (ggv.cdBlue <= ggv.cdRed) { sidev = 'blue'; tvv = ggv.cdBlue; } else { sidev = 'red'; tvv = ggv.cdRed; } }
      else if (ggv.cdBlue >= 0) { sidev = 'blue'; tvv = ggv.cdBlue; }
      else if (ggv.cdRed >= 0) { sidev = 'red'; tvv = ggv.cdRed; }
      if (sidev) {
        var urgv = 1 - clamp(tvv / 15, 0, 1);
        var beatv = 0.5 + 0.5 * Math.sin(t * (6 + urgv * 10));
        var vav = (0.10 + 0.30 * urgv) * (0.62 + 0.38 * beatv);
        var vc0 = sidev === 'blue' ? '37,230,255' : '255,70,90';
        var vc1 = sidev === 'blue' ? '255,225,74' : '255,120,60';
        var vrv = Math.max(w, h) * 0.74, vri = Math.min(w, h) * (0.40 - urgv * 0.08);
        var vg2 = ctx.createRadialGradient(w / 2, h / 2, vri, w / 2, h / 2, vrv);
        vg2.addColorStop(0, 'rgba(' + vc0 + ',0)');
        vg2.addColorStop(0.55, 'rgba(' + vc0 + ',' + (vav * 0.32).toFixed(3) + ')');
        vg2.addColorStop(1, 'rgba(' + (urgv > 0.66 ? vc1 : vc0) + ',' + vav.toFixed(3) + ')');
        ctx.fillStyle = vg2; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(' + vc1 + ',' + ((0.22 + 0.55 * urgv) * (0.55 + 0.45 * beatv)).toFixed(3) + ')';
        ctx.lineWidth = 3 + urgv * 5;
        ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
      }
    }
    // 쇼다운 가스 안에 있을 때 화면 보라 비네트
    if (S.mode === 'showdown' && S.player && S.player.alive && S.player.inGas) {
      var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
      vg.addColorStop(0, 'rgba(140,60,220,0)'); vg.addColorStop(1, 'rgba(140,60,220,.4)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
    }
    // 결과 화면일 때 살짝 어둡게
    if (S.screen === 'result') { ctx.fillStyle = 'rgba(8,10,18,.35)'; ctx.fillRect(0, 0, w, h); }
  }

  // =====================================================================
  //  HUD
  // =====================================================================
  function setTxt(el, v) { if (!el) return; if (hudCache['t_' + el.id] === v) return; hudCache['t_' + el.id] = v; el.textContent = v; }

  function syncHud() {
    if (S.screen === 'lobby') return;
    var p = S.player;
    if (p) {
      var c = clamp(p.ultCharge, 0, 1);
      var off = (276.46 * (1 - c)).toFixed(1);
      if (hudCache.ultOff !== off) { hudCache.ultOff = off; ultProg.style.strokeDashoffset = off; }
      var ready = c >= 1 && p.alive && !p.rail && !p.dash;
      if (hudCache.ultReady !== ready) { hudCache.ultReady = ready; ultBtn.classList.toggle('ready', ready); }
      var uLabel = ready ? '궁극기 준비!' : '궁극기 ' + Math.round(c * 100) + '%';
      if (hudCache.ultLabel !== uLabel) { hudCache.ultLabel = uLabel; if (ultTxtEl) ultTxtEl.textContent = uLabel; }
    }
    if (S.mode === 'gemgrab' && S.gg) {
      var gg = S.gg;
      setTxt($('blueCount'), String(gg.blue));
      setTxt($('redCount'), String(gg.red));
      setTxt($('midMain'), fmtTime(gg.timer));
      var sub;
      if (p && !p.alive) sub = '리스폰까지 ' + Math.max(0, p.respawnT).toFixed(1) + '초';
      else if (gg.cdBlue >= 0) sub = '젬 유지 중! 10개를 지켜라!';
      else if (gg.cdRed >= 0) sub = '적팀이 젬을 유지하는 중!';
      else sub = '젬 10개를 모아 유지!';
      setTxt($('midSub'), sub);
      var side = null, tv = 0;
      if (gg.cdBlue >= 0 && gg.cdRed >= 0) { if (gg.cdBlue <= gg.cdRed) { side = 'blue'; tv = gg.cdBlue; } else { side = 'red'; tv = gg.cdRed; } }
      else if (gg.cdBlue >= 0) { side = 'blue'; tv = gg.cdBlue; }
      else if (gg.cdRed >= 0) { side = 'red'; tv = gg.cdRed; }
      if (side) {
        if (hudCache.cdHidden !== false) { hudCache.cdHidden = false; cdBanner.classList.remove('hidden'); }
        if (hudCache.cdSide !== side) { hudCache.cdSide = side; cdBanner.classList.toggle('red', side === 'red'); cdLabel.textContent = side === 'blue' ? '젬 유지!' : '적팀 젬 유지!'; }
        setTxt(cdNum, String(Math.max(0, Math.ceil(tv))));
        var wd = (clamp(tv / 15, 0, 1) * 100).toFixed(1) + '%';
        if (hudCache.cdW !== wd) { hudCache.cdW = wd; cdBarFill.style.width = wd; }
      } else if (hudCache.cdHidden !== true) { hudCache.cdHidden = true; cdBanner.classList.add('hidden'); }
    } else if (S.mode === 'showdown' && S.sd) {
      var sd = S.sd;
      setTxt($('blueCount'), String(sd.alive));
      setTxt($('redCount'), '0');
      var main = sd.gasT <= sd.delay ? '독가스 ' + Math.max(0, Math.ceil(sd.delay - sd.gasT)) + '초' : (sd.gasR <= sd.minR + 1 ? '최종 결전!' : '독가스 ' + Math.max(0, Math.ceil((1 - sd.progress) * sd.shrinkDur)) + '초');
      setTxt($('midMain'), main);
      setTxt($('midSub'), '생존자 ' + sd.alive + '명 · 최후의 1인!');
      if (hudCache.cdHidden !== true) { hudCache.cdHidden = true; cdBanner.classList.add('hidden'); }
    }
  }

  // =====================================================================
  //  메인 루프 · 부트
  // =====================================================================
  var lastNow = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = lastNow ? Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000)) : 0.016;
    lastNow = now;
    if (S.screen === 'lobby') { drawLobby(now); return; }
    if (!S.manual) {
      if (S.screen === 'game' && !S.paused) {
        if (S.finish) {
          // 매치 종료 슬로우모션 피니시 (0.62초) 뒤 결과 카드
          S.finish.t += dt; S.hitstop = 0;
          updateWorld(dt * S.finish.scale);
          if (S.finish && S.finish.t >= S.finish.dur) { var fr = S.finish.result; S.finish = null; showResult(fr); }
        } else {
          update(dt * S.timeScale);
        }
      } else if (S.screen === 'result') { updateFx(dt); updateParts(dt); updateTexts(dt); }
    }
    renderGame(now / 1000);
    syncHud();
  }

  var MINE_BUSH = [T.mineCx - 48, T.mineCy - 288];
  var MINE_BUSHES = [];
  function findMineBush() {
    var list = [];
    for (var i = 0; i < T.bushList.length; i++) {
      var b = T.bushList[i];
      list.push({ x: b.x, y: b.y, d: dist2(b.x, b.y, T.mineCx, T.mineCy) });
    }
    list.sort(function (a, b) { return a.d - b.d; });
    MINE_BUSHES = list.slice(0, 6).map(function (o) { return [o.x, o.y]; });
    if (MINE_BUSHES.length) MINE_BUSH = MINE_BUSHES[0];
  }

  // ---------- 디버그 · 검증 API ----------
  window.PB.Game = {
    get state() { return S; },
    get input() { return input; },
    startMatch: startMatch, toLobby: toLobby, selectHero: selectHero, setMode: setMode,
    debug: {
      setUlt: function (v) { if (S.player) S.player.ultCharge = v === undefined ? 1 : v; },
      teamGems: function (side, n) {
        var arr = S.units.filter(function (u) { return u.team === side && u.alive; });
        arr.forEach(function (u) { u.gems = 0; });
        var left = n, i = 0;
        while (left > 0 && arr.length) { arr[i % arr.length].gems++; left--; i++; }
        recomputeTeamGems();
      },
      setTimer: function (t) { if (S.gg) S.gg.timer = t; },
      setCd: function (side, t) { if (S.gg) { if (side === 'blue') S.gg.cdBlue = t; else S.gg.cdRed = t; } },
      setGas: function (t) { if (S.sd) S.sd.gasT = t; },
      killBots: function () { S.units.slice().forEach(function (u) { if (u.alive && u !== S.player) killUnit(u, S.player); }); },
      killPlayer: function () { if (S.player && S.player.alive) killUnit(S.player, null); },
      spawnGem: function (x, y) { if (S.gg) { S.gems.push({ x: x, y: y, vx: 0, vy: 0, z: 0, vz: 0, rot: 0, pickupDelay: 0, age: 0 }); } },
      place: function (x, y) { if (S.player) { S.player.x = x; S.player.y = y; S.cam.x = x; S.cam.y = y; } },
      step: function (sec) {
        var was = S.manual; S.manual = true;
        var n = Math.round(sec * 60);
        for (var i = 0; i < n; i++) {
          if (S.screen === 'game' && S.finish) {
            S.finish.t += 1 / 60; S.hitstop = 0;
            updateWorld((1 / 60) * S.finish.scale);
            if (S.finish && S.finish.t >= S.finish.dur) { var fr = S.finish.result; S.finish = null; showResult(fr); }
          } else if (S.screen === 'game') update(1 / 60);
          else break;
        }
        S.manual = was;
      },
      timeScale: function (x) { S.timeScale = x; },
      endMatch: function (winner) { if (S.mode === 'gemgrab') endGemgrab(winner || 'blue'); else endShowdown(true, 1); },
      slay: function (n) {
        var k = 0;
        for (var i = 0; i < S.units.length && k < (n || 1); i++) {
          var u = S.units[i];
          if (u.alive && u !== S.player && S.player && areEnemies(S.player, u)) { killUnit(u, S.player); k++; }
        }
        return k;
      },
      hurt: function (sid, amt, bySid) {
        for (var i = 0; i < S.units.length; i++) {
          var u = S.units[i]; if (u.sid !== sid) continue;
          var src = null; for (var j = 0; j < S.units.length; j++) if (S.units[j].sid === bySid) src = S.units[j];
          u.invulnT = 0; return applyDamage(u, amt, src || null, {});
        }
        return 0;
      },
      records: function (id) { return heroRec(id || S.heroId); },
      threats: function () { return bushThreats().map(function (o) { return { sid: o.u.sid, d: Math.round(o.d) }; }); },
      callout: function () { return { shown: !!(calloutEl && calloutEl.classList.contains('show')), main: coMainEl ? coMainEl.textContent : '', sub: coSubEl ? coSubEl.textContent : '', cls: calloutEl ? calloutEl.className : '' }; }
    }
  };

  function init() {
    initLobbyDecor();
    resize();
    findMineBush();
    try { if (!T.getBackground()) T.buildBackground(); } catch (e) { }
    buildLobby();
    bindInput();
    document.body.dataset.screen = 'lobby';
    requestAnimationFrame(frame);
  }
  init();
})();
