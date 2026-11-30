/* ============================================================
   ♟️ 네온 스피드 체스: 블리츠 AI — GameLand 모듈 (v2.7)
   8×8 네온 글래스 보드 · 커스텀 네온 기물(백=시안 / 흑=마젠타)
   풀 룰: 캐슬링(킹/퀸사이드) · 앙파상 · 프로모션(선택 모달)
          체크/체크메이트/스테일메이트/3회 동형/50수/기물 부족
   AI 3단계(입문·중급·마스터: 알파-베타 + PST + 킬러/히스토리 + 퀵선스)
   2인 로컬 · 블리츠 3분(+2초) · 래피드 5분 · 무제한
   힌트(최선 수 화살표) · 무르기 · 기보 · 잡은 기물/점수 우위 · 60fps 연출
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U || {
    clamp: function (v, a, b) { return v < a ? a : (v > b ? b : v); },
    num: function (n) { return String(Math.round(n)); },
    now: function () { return Date.now(); }
  };

  /* ============================================================
     PART 1 · 규칙 엔진
     ============================================================ */
  var FILES = 'abcdefgh';
  var W = 'w', B = 'b';
  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  var KNIGHT_D = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  var KING_D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  var BISHOP_D = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  var ROOK_D = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function isWhitePc(pc) { return pc === pc.toUpperCase(); }
  function colorOf(pc) { return pc === pc.toUpperCase() ? W : B; }
  function sqName(i) { return FILES.charAt(i % 8) + (((i / 8) | 0) + 1); }
  function sqIdx(name) {
    if (typeof name !== 'string' || name.length < 2) return -1;
    var f = FILES.indexOf(name.charAt(0).toLowerCase());
    var r = parseInt(name.charAt(1), 10) - 1;
    if (f < 0 || !(r >= 0 && r < 8)) return -1;
    return r * 8 + f;
  }

  function blankBoard() {
    var b = new Array(64);
    for (var i = 0; i < 64; i++) b[i] = null;
    return b;
  }

  function posFromFen(fen) {
    var p = {
      b: blankBoard(), turn: W,
      cast: { wK: false, wQ: false, bK: false, bQ: false },
      ep: -1, half: 0, full: 1, keys: []
    };
    var parts = String(fen || START_FEN).trim().split(/\s+/);
    var rows = parts[0].split('/');
    for (var r = 0; r < 8 && r < rows.length; r++) {
      var rank = 7 - r, f = 0;
      for (var i = 0; i < rows[r].length; i++) {
        var ch = rows[r].charAt(i);
        if (ch >= '1' && ch <= '8') f += (ch.charCodeAt(0) - 48);
        else if (f < 8) { p.b[rank * 8 + f] = ch; f++; }
      }
    }
    if (parts[1] === 'b') p.turn = B;
    var cs = parts[2] || '-';
    p.cast.wK = cs.indexOf('K') >= 0;
    p.cast.wQ = cs.indexOf('Q') >= 0;
    p.cast.bK = cs.indexOf('k') >= 0;
    p.cast.bQ = cs.indexOf('q') >= 0;
    p.ep = (parts[3] && parts[3] !== '-') ? sqIdx(parts[3]) : -1;
    p.half = parts[4] ? (parseInt(parts[4], 10) || 0) : 0;
    p.full = parts[5] ? (parseInt(parts[5], 10) || 1) : 1;
    p.keys = [posKey(p)];
    return p;
  }

  function pieceAt(p, i) { return (i >= 0 && i < 64) ? p.b[i] : null; }

  /* ---------- 공격 판정 ---------- */
  function isAttacked(b, sq, byW) {
    var f = sq % 8, r = (sq / 8) | 0;
    var i, d, nf, nr, pc;
    /* 폰 */
    var ar = byW ? r - 1 : r + 1;
    if (ar >= 0 && ar < 8) {
      pc = byW ? 'P' : 'p';
      if (f > 0 && b[ar * 8 + f - 1] === pc) return true;
      if (f < 7 && b[ar * 8 + f + 1] === pc) return true;
    }
    /* 나이트 */
    for (i = 0; i < 8; i++) {
      nf = f + KNIGHT_D[i][0]; nr = r + KNIGHT_D[i][1];
      if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
      pc = b[nr * 8 + nf];
      if (pc && (byW ? pc === 'N' : pc === 'n')) return true;
    }
    /* 킹 */
    for (i = 0; i < 8; i++) {
      nf = f + KING_D[i][0]; nr = r + KING_D[i][1];
      if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
      pc = b[nr * 8 + nf];
      if (pc && (byW ? pc === 'K' : pc === 'k')) return true;
    }
    /* 대각 슬라이더 */
    for (i = 0; i < 4; i++) {
      d = BISHOP_D[i]; nf = f + d[0]; nr = r + d[1];
      while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        pc = b[nr * 8 + nf];
        if (pc) {
          if (colorOf(pc) === (byW ? W : B)) {
            var t = pc.toUpperCase();
            if (t === 'B' || t === 'Q') return true;
          }
          break;
        }
        nf += d[0]; nr += d[1];
      }
    }
    /* 직선 슬라이더 */
    for (i = 0; i < 4; i++) {
      d = ROOK_D[i]; nf = f + d[0]; nr = r + d[1];
      while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        pc = b[nr * 8 + nf];
        if (pc) {
          if (colorOf(pc) === (byW ? W : B)) {
            var t2 = pc.toUpperCase();
            if (t2 === 'R' || t2 === 'Q') return true;
          }
          break;
        }
        nf += d[0]; nr += d[1];
      }
    }
    return false;
  }

  function kingSq(b, color) {
    var t = color === W ? 'K' : 'k';
    for (var i = 0; i < 64; i++) if (b[i] === t) return i;
    return -1;
  }

  function inCheck(pos, color) {
    var ks = kingSq(pos.b, color);
    if (ks < 0) return false;
    return isAttacked(pos.b, ks, color === W ? false : true);
  }

  /* ---------- 수 생성 ---------- */
  function mk(f, t, pc, cap, promo, fl) {
    return { f: f, t: t, p: pc, c: cap || null, pr: promo || null, fl: fl || (cap ? 'c' : 'n') };
  }

  function genPseudo(pos, color, capOnly) {
    var b = pos.b, out = [], i, pc, t, f, r, nf, nr, to, d, k, step;
    var isW = color === W;
    for (i = 0; i < 64; i++) {
      pc = b[i];
      if (!pc || colorOf(pc) !== color) continue;
      t = pc.toUpperCase();
      f = i % 8; r = (i / 8) | 0;

      if (t === 'P') {
        var dd = isW ? 1 : -1;
        var lastRank = isW ? 7 : 0;
        nr = r + dd;
        if (nr >= 0 && nr < 8) {
          /* 전진 */
          to = nr * 8 + f;
          if (!b[to]) {
            if (nr === lastRank) {
              if (!capOnly) pushPromos(out, i, to, pc, null);
            } else if (!capOnly) {
              out.push(mk(i, to, pc, null, null, 'n'));
              var nr2 = r + dd * 2;
              if (r === (isW ? 1 : 6) && !b[nr2 * 8 + f]) out.push(mk(i, nr2 * 8 + f, pc, null, null, 'n'));
            }
          }
          /* 대각 캡처 */
          for (k = -1; k <= 1; k += 2) {
            nf = f + k;
            if (nf < 0 || nf > 7) continue;
            to = nr * 8 + nf;
            if (b[to] && colorOf(b[to]) !== color) {
              if (nr === lastRank) pushPromos(out, i, to, pc, b[to]);
              else out.push(mk(i, to, pc, b[to], null, 'c'));
            } else if (!b[to] && to === pos.ep) {
              out.push(mk(i, to, pc, isW ? 'p' : 'P', null, 'ep'));
            }
          }
        }
        continue;
      }

      if (t === 'N' || t === 'K') {
        var tbl = t === 'N' ? KNIGHT_D : KING_D;
        for (k = 0; k < 8; k++) {
          nf = f + tbl[k][0]; nr = r + tbl[k][1];
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
          to = nr * 8 + nf;
          if (b[to]) {
            if (colorOf(b[to]) !== color) out.push(mk(i, to, pc, b[to], null, 'c'));
          } else if (!capOnly) out.push(mk(i, to, pc, null, null, 'n'));
        }
        continue;
      }

      /* 슬라이더 */
      var dirs = t === 'B' ? BISHOP_D : (t === 'R' ? ROOK_D : BISHOP_D.concat(ROOK_D));
      for (k = 0; k < dirs.length; k++) {
        d = dirs[k]; nf = f + d[0]; nr = r + d[1];
        while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
          to = nr * 8 + nf;
          if (b[to]) {
            if (colorOf(b[to]) !== color) out.push(mk(i, to, pc, b[to], null, 'c'));
            break;
          }
          if (!capOnly) out.push(mk(i, to, pc, null, null, 'n'));
          nf += d[0]; nr += d[1];
        }
      }
    }

    /* 캐슬링 */
    if (!capOnly) {
      var homeK = isW ? 4 : 60;
      var kingPc = isW ? 'K' : 'k';
      if (b[homeK] === kingPc && !isAttacked(b, homeK, !isW)) {
        var side = isW ? 'w' : 'b';
        /* 킹사이드 */
        if (pos.cast[side + 'K'] &&
            !b[homeK + 1] && !b[homeK + 2] &&
            b[homeK + 3] === (isW ? 'R' : 'r') &&
            !isAttacked(b, homeK + 1, !isW) && !isAttacked(b, homeK + 2, !isW)) {
          out.push(mk(homeK, homeK + 2, kingPc, null, null, 'ck'));
        }
        /* 퀸사이드 */
        if (pos.cast[side + 'Q'] &&
            !b[homeK - 1] && !b[homeK - 2] && !b[homeK - 3] &&
            b[homeK - 4] === (isW ? 'R' : 'r') &&
            !isAttacked(b, homeK - 1, !isW) && !isAttacked(b, homeK - 2, !isW)) {
          out.push(mk(homeK, homeK - 2, kingPc, null, null, 'cq'));
        }
      }
    }
    return out;
  }

  function pushPromos(out, f, t, pc, cap) {
    var isW = colorOf(pc) === W;
    var list = ['Q', 'R', 'B', 'N'];
    for (var i = 0; i < 4; i++) {
      out.push({
        f: f, t: t, p: pc, c: cap || null,
        pr: isW ? list[i] : list[i].toLowerCase(),
        fl: cap ? 'pc' : 'p'
      });
    }
  }

  function makeMove(pos, m) {
    var b = pos.b;
    var isW = colorOf(m.p) === W;
    var undo = {
      cast: { wK: pos.cast.wK, wQ: pos.cast.wQ, bK: pos.cast.bK, bQ: pos.cast.bQ },
      ep: pos.ep, half: pos.half, full: pos.full,
      cap: m.c, capSq: -1, rookFrom: -1, rookTo: -1
    };

    if (m.fl === 'ep') {
      var cs = m.t + (isW ? -8 : 8);
      undo.cap == null;
      undo.capSq = cs;
      b[cs] = null;
    } else if (m.c) {
      undo.capSq = m.t;
    }
    b[m.f] = null;
    b[m.t] = m.pr ? (isW ? m.pr.toUpperCase() : m.pr.toLowerCase()) : m.p;

    if (m.fl === 'ck' || m.fl === 'cq') {
      if (m.fl === 'ck') { undo.rookFrom = m.f + 3; undo.rookTo = m.f + 1; }
      else { undo.rookFrom = m.f - 4; undo.rookTo = m.f - 1; }
      b[undo.rookTo] = b[undo.rookFrom];
      b[undo.rookFrom] = null;
    }

    /* 캐슬링 권한 */
    var pt = m.p.toUpperCase();
    if (pt === 'K') {
      if (isW) { pos.cast.wK = false; pos.cast.wQ = false; }
      else { pos.cast.bK = false; pos.cast.bQ = false; }
    }
    if (m.f === 0 || m.t === 0) pos.cast.wQ = false;
    if (m.f === 7 || m.t === 7) pos.cast.wK = false;
    if (m.f === 56 || m.t === 56) pos.cast.bQ = false;
    if (m.f === 63 || m.t === 63) pos.cast.bK = false;

    /* 앙파상 타깃 */
    pos.ep = -1;
    if (pt === 'P' && Math.abs(m.t - m.f) === 16) pos.ep = (m.f + m.t) / 2;

    pos.half = (pt === 'P' || m.c || m.fl === 'ep') ? 0 : pos.half + 1;
    pos.turn = isW ? B : W;
    if (!isW) pos.full++;
    return undo;
  }

  function unmakeMove(pos, m, undo) {
    var b = pos.b;
    var isW = colorOf(m.p) === W;
    b[m.f] = m.p;
    b[m.t] = null;
    if (m.fl === 'ep') {
      b[undo.capSq] = isW ? 'p' : 'P';
    } else if (undo.cap) {
      b[m.t] = undo.cap;
    }
    if (undo.rookFrom >= 0) {
      b[undo.rookFrom] = b[undo.rookTo];
      b[undo.rookTo] = null;
    }
    pos.cast.wK = undo.cast.wK; pos.cast.wQ = undo.cast.wQ;
    pos.cast.bK = undo.cast.bK; pos.cast.bQ = undo.cast.bQ;
    pos.ep = undo.ep; pos.half = undo.half; pos.full = undo.full;
    pos.turn = isW ? W : B;
  }

  function genLegal(pos, color) {
    var ps = genPseudo(pos, color, false), out = [], i, m, undo;
    for (i = 0; i < ps.length; i++) {
      m = ps[i];
      undo = makeMove(pos, m);
      if (!inCheck(pos, color)) out.push(m);
      unmakeMove(pos, m, undo);
    }
    return out;
  }

  function legalFrom(pos, sq) {
    var all = genLegal(pos, pos.turn), out = [];
    for (var i = 0; i < all.length; i++) if (all[i].f === sq) out.push(all[i]);
    return out;
  }

  function posKey(pos, withCast) {
    var s = '', i;
    for (i = 0; i < 64; i++) s += pos.b[i] || '.';
    s += pos.turn;
    if (withCast !== false) {
      s += (pos.cast.wK ? 'K' : '') + (pos.cast.wQ ? 'Q' : '') + (pos.cast.bK ? 'k' : '') + (pos.cast.bQ ? 'q' : '');
    }
    if (pos.ep >= 0) s += 'e' + pos.ep;
    return s;
  }

  function toFen(pos) {
    var rows = [], r, f, i, empty = 0;
    for (r = 7; r >= 0; r--) {
      var row = ''; empty = 0;
      for (f = 0; f < 8; f++) {
        i = r * 8 + f;
        if (pos.b[i]) {
          if (empty) { row += empty; empty = 0; }
          row += pos.b[i];
        } else empty++;
      }
      if (empty) row += empty;
      rows.push(row);
    }
    var cs = (pos.cast.wK ? 'K' : '') + (pos.cast.wQ ? 'Q' : '') + (pos.cast.bK ? 'k' : '') + (pos.cast.bQ ? 'q' : '');
    return rows.join('/') + ' ' + pos.turn + ' ' + (cs || '-') + ' ' +
      (pos.ep >= 0 ? sqName(pos.ep) : '-') + ' ' + pos.half + ' ' + pos.full;
  }

  function insufficientMaterial(pos) {
    var b = pos.b, list = [], i;
    for (i = 0; i < 64; i++) if (b[i]) list.push({ p: b[i].toUpperCase(), sq: i });
    if (list.length > 4) return false;
    var counts = { P: 0, N: 0, B: 0, R: 0, Q: 0, K: 0 };
    for (i = 0; i < list.length; i++) counts[list[i].p]++;
    if (counts.P || counts.R || counts.Q) return false;
    if (counts.N + counts.B <= 1) return true;
    if (counts.B === 1 && counts.N === 1) return false;
    if (counts.N === 2) return false;
    /* 비숍만: 같은 색 칸이면 무승부 */
    if (counts.B >= 2) {
      var shade = -1, same = true;
      for (i = 0; i < list.length; i++) {
        if (list[i].p !== 'B') continue;
        var sh = ((list[i].sq % 8) + ((list[i].sq / 8) | 0)) % 2;
        if (shade < 0) shade = sh; else if (shade !== sh) same = false;
      }
      return same;
    }
    return false;
  }

  /* ---------- 평가 ---------- */
  var VAL = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

  var PST_PUB = {
    P: [
      0, 0, 0, 0, 0, 0, 0, 0,
      50, 50, 50, 50, 50, 50, 50, 50,
      10, 10, 20, 30, 30, 20, 10, 10,
      5, 5, 10, 25, 25, 10, 5, 5,
      0, 0, 0, 20, 20, 0, 0, 0,
      5, -5, -10, 0, 0, -10, -5, 5,
      5, 10, 10, -20, -20, 10, 10, 5,
      0, 0, 0, 0, 0, 0, 0, 0
    ],
    N: [
      -50, -40, -30, -30, -30, -30, -40, -50,
      -40, -20, 0, 0, 0, 0, -20, -40,
      -30, 0, 10, 15, 15, 10, 0, -30,
      -30, 5, 15, 20, 20, 15, 5, -30,
      -30, 0, 15, 20, 20, 15, 0, -30,
      -30, 5, 10, 15, 15, 10, 5, -30,
      -40, -20, 0, 5, 5, 0, -20, -40,
      -50, -40, -30, -30, -30, -30, -40, -50
    ],
    B: [
      -20, -10, -10, -10, -10, -10, -10, -20,
      -10, 0, 0, 0, 0, 0, 0, -10,
      -10, 0, 5, 10, 10, 5, 0, -10,
      -10, 5, 5, 10, 10, 5, 5, -10,
      -10, 0, 10, 10, 10, 10, 0, -10,
      -10, 10, 10, 10, 10, 10, 10, -10,
      -10, 5, 0, 0, 0, 0, 5, -10,
      -20, -10, -10, -10, -10, -10, -10, -20
    ],
    R: [
      0, 0, 0, 0, 0, 0, 0, 0,
      5, 10, 10, 10, 10, 10, 10, 5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      0, 0, 0, 5, 5, 0, 0, 0
    ],
    Q: [
      -20, -10, -10, -5, -5, -10, -10, -20,
      -10, 0, 0, 0, 0, 0, 0, -10,
      -10, 0, 5, 5, 5, 5, 0, -10,
      -5, 0, 5, 5, 5, 5, 0, -5,
      0, 0, 5, 5, 5, 5, 0, -5,
      -10, 5, 5, 5, 5, 5, 0, -10,
      -10, 0, 5, 0, 0, 0, 0, -10,
      -20, -10, -10, -5, -5, -10, -10, -20
    ],
    K: [
      -30, -40, -40, -50, -50, -40, -40, -30,
      -30, -40, -40, -50, -50, -40, -40, -30,
      -30, -40, -40, -50, -50, -40, -40, -30,
      -30, -40, -40, -50, -50, -40, -40, -30,
      -20, -30, -30, -40, -40, -30, -30, -20,
      -10, -20, -20, -20, -20, -20, -20, -10,
      20, 20, 0, 0, 0, 0, 20, 20,
      20, 30, 10, 0, 0, 10, 30, 20
    ]
  };
  var KING_END_PUB = [
    -50, -40, -30, -20, -20, -30, -40, -50,
    -30, -20, -10, 0, 0, -10, -20, -30,
    -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -30, 0, 0, 0, 0, -30, -30,
    -50, -30, -30, -30, -30, -30, -30, -50
  ];

  function mirrorIdx(i) { return (7 - ((i / 8) | 0)) * 8 + (i % 8); }
  var PSTW = {}, PSTB = {};
  (function buildPst() {
    var keys = ['P', 'N', 'B', 'R', 'Q', 'K'], k, i;
    for (var n = 0; n < keys.length; n++) {
      k = keys[n];
      PSTW[k] = new Array(64); PSTB[k] = new Array(64);
      for (i = 0; i < 64; i++) {
        /* 공개 표는 a8 기준 → a1 기준으로 뒤집어 백에게, 흑은 한 번 더 뒤집기 */
        PSTW[k][i] = PST_PUB[k][mirrorIdx(i)];
        PSTB[k][i] = PSTW[k][mirrorIdx(i)];
      }
    }
    PSTW.Ke = new Array(64); PSTB.Ke = new Array(64);
    for (i = 0; i < 64; i++) {
      PSTW.Ke[i] = KING_END_PUB[mirrorIdx(i)];
      PSTB.Ke[i] = PSTW.Ke[mirrorIdx(i)];
    }
  })();

  function evaluate(pos) {
    var b = pos.b, i, pc, t, isW, sc = 0, wKg = -1, bKg = -1;
    var wPawns = [0, 0, 0, 0, 0, 0, 0, 0], bPawns = [0, 0, 0, 0, 0, 0, 0, 0];
    var wB = 0, bB = 0, wMat = 0, bMat = 0;
    var wPc = [], bPc = [];

    for (i = 0; i < 64; i++) {
      pc = b[i];
      if (!pc) continue;
      t = pc.toUpperCase();
      isW = pc === t;
      if (t === 'P') { if (isW) wPawns[i % 8]++; else bPawns[i % 8]++; }
      if (t === 'B') { if (isW) wB++; else bB++; }
      if (t === 'K') { if (isW) wKg = i; else bKg = i; }
      var v = VAL[t];
      if (isW) { wMat += v; wPc.push({ t: t, i: i }); }
      else { bMat += v; bPc.push({ t: t, i: i }); }
    }

    /* 종반 판정: 퀸 소멸 또는 기물 총량이 적음 */
    var endgame = (wMat + bMat) < 2600;

    for (i = 0; i < wPc.length; i++) {
      t = wPc[i].t; var iw = wPc[i].i;
      sc += VAL[t];
      if (t === 'K') sc += (endgame ? PSTW.Ke[iw] : PSTW.K[iw]);
      else sc += PSTW[t][iw];
    }
    for (i = 0; i < bPc.length; i++) {
      t = bPc[i].t; var ib = bPc[i].i;
      sc -= VAL[t];
      if (t === 'K') sc -= (endgame ? PSTB.Ke[ib] : PSTB.K[ib]);
      else sc -= PSTB[t][ib];
    }

    if (wB >= 2) sc += 32;
    if (bB >= 2) sc -= 32;

    /* 폰 구조 */
    for (var f = 0; f < 8; f++) {
      if (wPawns[f] > 1) sc -= 12 * (wPawns[f] - 1);
      if (bPawns[f] > 1) sc += 12 * (bPawns[f] - 1);
      if (wPawns[f] && !(f > 0 && wPawns[f - 1]) && !(f < 7 && wPawns[f + 1])) sc -= 14;
      if (bPawns[f] && !(f > 0 && bPawns[f - 1]) && !(f < 7 && bPawns[f + 1])) sc += 14;
    }

    /* 킹 안전: 캐슬링 후 폰 방패 */
    if (!endgame) {
      if (wKg >= 0) {
        var wF = wKg % 8, wR = (wKg / 8) | 0;
        if (wR === 0 && (wF === 6 || wF === 2)) sc += 26;
        if (wR > 0) {
          var shield = 0;
          for (var df = -1; df <= 1; df++) {
            var pf = wF + df;
            if (pf >= 0 && pf < 8 && b[(wR - 1) * 8 + pf] === 'P') shield++;
          }
          sc += shield * 8 - (3 - shield) * 5;
        }
      }
      if (bKg >= 0) {
        var bF = bKg % 8, bR = (bKg / 8) | 0;
        if (bR === 7 && (bF === 6 || bF === 2)) sc -= 26;
        if (bR < 7) {
          var shield2 = 0;
          for (var df2 = -1; df2 <= 1; df2++) {
            var pf2 = bF + df2;
            if (pf2 >= 0 && pf2 < 8 && b[(bR + 1) * 8 + pf2] === 'p') shield2++;
          }
          sc -= shield2 * 8 - (3 - shield2) * 5;
        }
      }
    }

    sc += (pos.turn === W ? 8 : -8);
    return sc;
  }

  /* ---------- 탐색 ---------- */
  var MATE = 100000;
  var INF = 1000000;
  var STOP = { stop: true };

  function Searcher() {
    this.nodes = 0;
    this.t0 = 0;
    this.budget = 500;
    this.killers = [];
    this.history = {};
    this.stopped = false;
    this.maxPly = 40;
    for (var i = 0; i < this.maxPly; i++) this.killers.push([null, null]);
  }
  Searcher.prototype.timeUp = function () {
    if ((this.nodes & 255) === 0 && Date.now() - this.t0 > this.budget) { this.stopped = true; throw STOP; }
  };
  Searcher.prototype.order = function (moves, ply, pvMove) {
    var self = this;
    var scored = [];
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i], s = 0;
      if (pvMove && m.f === pvMove.f && m.t === pvMove.t && m.pr === pvMove.pr) s += 1000000;
      if (m.c) {
        s += 100000 + VAL[m.c.toUpperCase()] * 10 - VAL[m.p.toUpperCase()];
      }
      if (m.pr) s += 80000 + VAL[m.pr.toUpperCase()];
      if (m.fl === 'ep') s += 20000;
      var kl = self.killers[ply] || [];
      if (kl[0] && kl[0].f === m.f && kl[0].t === m.t) s += 8000;
      else if (kl[1] && kl[1].f === m.f && kl[1].t === m.t) s += 6000;
      var hk = m.p + m.f + '>' + m.t;
      s += self.history[hk] || 0;
      scored.push({ m: m, s: s });
    }
    scored.sort(function (a, b) { return b.s - a.s; });
    var out = [];
    for (var j = 0; j < scored.length; j++) out.push(scored[j].m);
    return out;
  };
  Searcher.prototype.quiesce = function (pos, alpha, beta, ply, qd) {
    this.timeUp();
    this.nodes++;
    var stand = (pos.turn === W ? 1 : -1) * evaluate(pos);
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    if (qd > 7) return alpha;
    var caps = genPseudo(pos, pos.turn, true);
    caps = this.order(caps, ply, null);
    for (var i = 0; i < caps.length; i++) {
      var m = caps[i];
      var undo = makeMove(pos, m);
      if (inCheck(pos, pos.turn === W ? B : W)) { unmakeMove(pos, m, undo); continue; }
      var v = -this.quiesce(pos, -beta, -alpha, ply + 1, qd + 1);
      unmakeMove(pos, m, undo);
      if (v >= beta) return beta;
      if (v > alpha) alpha = v;
    }
    return alpha;
  };
  Searcher.prototype.search = function (pos, depth, alpha, beta, ply) {
    this.timeUp();
    if (ply >= this.maxPly - 2) return (pos.turn === W ? 1 : -1) * evaluate(pos);
    this.nodes++;
    var moves = genLegal(pos, pos.turn);
    if (!moves.length) {
      if (inCheck(pos, pos.turn)) return -MATE + ply;
      return 0;
    }
    if (depth <= 0) return this.quiesce(pos, alpha, beta, ply, 0);
    moves = this.order(moves, ply, null);
    /* 널 무브 가지치기(가벼운 형태) */
    var best = -INF;
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      var undo = makeMove(pos, m);
      var v = -this.search(pos, depth - 1, -beta, -alpha, ply + 1);
      unmakeMove(pos, m, undo);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (!m.c) {
          var kl = this.killers[ply];
          if (!kl[0] || kl[0].f !== m.f || kl[0].t !== m.t) { kl[1] = kl[0]; kl[0] = m; }
          var hk = m.p + m.f + '>' + m.t;
          this.history[hk] = (this.history[hk] || 0) + depth * depth;
        }
        break;
      }
    }
    return best;
  };

  function ply0(v) { return v > MATE ? v - MATE : 0; }

  /* 루트 탐색: 후보 수 점수까지 반환 */
  function rootSearch(pos, maxDepth, budgetMs, noise) {
    var sr = new Searcher();
    sr.t0 = Date.now();
    sr.budget = budgetMs;
    var best = null, completed = 0, scoredRoot = null;
    var moves = genLegal(pos, pos.turn);
    if (!moves.length) return { best: null, score: 0, depth: 0, nodes: 0, moves: [] };
    for (var d = 1; d <= maxDepth; d++) {
      var rootScored = [];
      var alpha = -INF;
      var iterBest = null;
      try {
        var ordered = sr.order(moves, 0, best);
        for (var i = 0; i < ordered.length; i++) {
          var m = ordered[i];
          var undo = makeMove(pos, m);
          var v = -sr.search(pos, d - 1, -INF, -alpha, 1);
          unmakeMove(pos, m, undo);
          if (v > MATE - 200) v = MATE - 200 - ply0(v);
          if (v < -MATE + 200) v = -MATE + 200;
          if (noise) v += (Math.random() * 2 - 1) * noise;
          rootScored.push({ m: m, v: v });
          if (v > alpha || !iterBest) { alpha = v; iterBest = m; }
        }
        scoredRoot = rootScored;
        best = iterBest;
        completed = d;
      } catch (e) {
        if (e !== STOP) throw e;
        break;
      }
      if (Date.now() - sr.t0 > budgetMs * 0.62) break;
    }
    if (!best && scoredRoot && scoredRoot.length) best = scoredRoot[0].m;
    if (!best) best = moves[0];
    scoredRoot = scoredRoot || [{ m: best, v: 0 }];
    scoredRoot.sort(function (a, b) { return b.v - a.v; });
    return {
      best: best, depth: completed, nodes: sr.nodes,
      moves: scoredRoot.map(function (x) { return { m: x.m, v: x.v }; }),
      score: scoredRoot.length ? scoredRoot[0].v : 0
    };
  }

  var LEVELS = {
    easy: { label: '입문', depth: 2, budget: 160, noise: 55, blunder: 0.34, base: 320 },
    normal: { label: '중급', depth: 3, budget: 420, noise: 12, blunder: 0.07, base: 760 },
    master: { label: '마스터', depth: 4, budget: 900, noise: 0, blunder: 0, base: 1300 }
  };

  function bestMove(pos, levelKey) {
    var lv = LEVELS[levelKey] || LEVELS.normal;
    var res = rootSearch(pos, lv.depth, lv.budget, lv.noise);
    if (!res.moves.length) return null;
    var pickIdx = 0;
    if (lv.blunder > 0 && res.moves.length > 1 && Math.random() < lv.blunder) {
      pickIdx = 1 + Math.floor(Math.random() * Math.min(3, res.moves.length - 1));
    }
    var mv = res.moves[pickIdx] ? res.moves[pickIdx].m : res.best;
    return {
      move: mv,
      depth: res.depth, nodes: res.nodes, score: res.score,
      best: res.best
    };
  }

  /* ---------- perft (검증용) ---------- */
  function perft(pos, depth) {
    if (depth === 0) return 1;
    var moves = genLegal(pos, pos.turn);
    if (depth === 1) return moves.length;
    var n = 0;
    for (var i = 0; i < moves.length; i++) {
      var undo = makeMove(pos, moves[i]);
      n += perft(pos, depth - 1);
      unmakeMove(pos, moves[i], undo);
    }
    return n;
  }

  var ENGINE = {
    posFromFen: posFromFen, toFen: toFen, genLegal: genLegal, genPseudo: genPseudo,
    legalFrom: legalFrom, makeMove: makeMove, unmakeMove: unmakeMove,
    inCheck: inCheck, isAttacked: isAttacked, kingSq: kingSq,
    evaluate: evaluate, perft: perft, posKey: posKey, sqName: sqName, sqIdx: sqIdx,
    insufficientMaterial: insufficientMaterial, bestMove: bestMove, rootSearch: rootSearch,
    START_FEN: START_FEN, VAL: VAL, LEVELS: LEVELS
  };
  try { window.__glChessEngine = ENGINE; } catch (e) { }


  /* ============================================================
     PART 2 · 네온 기물 아트 & 보드 렌더
     ============================================================ */
  var TAU = Math.PI * 2;
  var FONT = '"Trebuchet MS","Apple SD Gothic Neo","Noto Sans KR",system-ui,-apple-system,sans-serif';

  function rr(c, x, y, w, h, r) {
    if (r > w / 2) r = w / 2;
    if (r > h / 2) r = h / 2;
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function palette(pc) {
    var white = pc === pc.toUpperCase();
    return white ? {
      rim: '#f2ffff', a: '#e6feff', b: '#42ddff', c: '#08708f',
      glow: 'rgba(62,231,255,.95)', mark: 'rgba(3,26,36,.55)'
    } : {
      rim: '#ffe9fb', a: '#ffe0f7', b: '#ff4dcd', c: '#780e52',
      glow: 'rgba(255,86,209,.95)', mark: 'rgba(32,2,24,.55)'
    };
  }

  function basePlate(c, y0) {
    c.moveTo(22, y0);
    c.lineTo(78, y0);
    c.lineTo(72, y0 - 10);
    c.lineTo(28, y0 - 10);
    c.closePath();
  }

  /* 100×100 좌표계에 기물 실루엣(여러 서브패스) */
  function pieceArt(c, t) {
    if (t === 'P') {
      c.arc(50, 30, 13, 0, TAU);
      c.moveTo(40, 42);
      c.bezierCurveTo(45, 52, 44, 58, 38, 68);
      c.lineTo(34, 86); c.lineTo(66, 86); c.lineTo(62, 68);
      c.bezierCurveTo(56, 58, 55, 52, 60, 42);
      c.closePath();
      basePlate(c, 96);
      return;
    }
    if (t === 'N') {
      c.moveTo(24, 47);
      c.bezierCurveTo(19, 39, 25, 30, 33, 28);
      c.lineTo(37, 15); c.lineTo(45, 27); c.lineTo(51, 14); c.lineTo(58, 31);
      c.bezierCurveTo(70, 39, 75, 54, 75, 70);
      c.lineTo(75, 86); c.lineTo(42, 86);
      c.bezierCurveTo(42, 72, 36, 58, 29, 51);
      c.closePath();
      basePlate(c, 96);
      return;
    }
    if (t === 'B') {
      c.arc(50, 12, 5.5, 0, TAU);
      c.moveTo(50, 20);
      c.bezierCurveTo(61, 27, 67, 38, 67, 48);
      c.bezierCurveTo(67, 60, 59, 67, 50, 67);
      c.bezierCurveTo(41, 67, 33, 60, 33, 48);
      c.bezierCurveTo(33, 38, 39, 27, 50, 20);
      c.closePath();
      c.moveTo(35, 66); c.lineTo(65, 66); c.lineTo(69, 86); c.lineTo(31, 86);
      c.closePath();
      basePlate(c, 96);
      return;
    }
    if (t === 'R') {
      c.moveTo(24, 18); c.lineTo(34, 18); c.lineTo(34, 28); c.lineTo(43, 28);
      c.lineTo(43, 18); c.lineTo(57, 18); c.lineTo(57, 28); c.lineTo(66, 28);
      c.lineTo(66, 18); c.lineTo(76, 18); c.lineTo(76, 40); c.lineTo(24, 40);
      c.closePath();
      c.moveTo(29, 40); c.lineTo(71, 40); c.lineTo(66, 86); c.lineTo(34, 86);
      c.closePath();
      basePlate(c, 96);
      return;
    }
    if (t === 'Q') {
      /* 왕관: 넓은 5개 뾰족점(깊은 골) — 작은 화면에서도 실루엣이 또렷하게 */
      c.moveTo(26, 50);
      c.lineTo(24, 18); c.lineTo(31, 37); c.lineTo(37, 12); c.lineTo(43.5, 35);
      c.lineTo(50, 6); c.lineTo(56.5, 35); c.lineTo(63, 12); c.lineTo(69, 37);
      c.lineTo(76, 18); c.lineTo(74, 50);
      c.closePath();
      c.moveTo(27, 50); c.lineTo(73, 50); c.lineTo(71, 64); c.lineTo(29, 64);
      c.closePath();
      c.moveTo(32, 62); c.lineTo(68, 62); c.lineTo(65, 86); c.lineTo(35, 86);
      c.closePath();
      basePlate(c, 96);
      return;
    }
    /* K — 왕관 위 십자, 뾰족점은 십자 아래로 보이게 */
    c.moveTo(45, 3); c.lineTo(55, 3); c.lineTo(55, 12); c.lineTo(63, 12);
    c.lineTo(63, 21); c.lineTo(55, 21); c.lineTo(55, 30); c.lineTo(45, 30);
    c.lineTo(45, 21); c.lineTo(37, 21); c.lineTo(37, 12); c.lineTo(45, 12);
    c.closePath();
    c.moveTo(25, 55); c.lineTo(28, 36); c.lineTo(39, 47); c.lineTo(50, 34);
    c.lineTo(61, 47); c.lineTo(72, 36); c.lineTo(75, 55);
    c.closePath();
    c.moveTo(26, 54); c.lineTo(74, 54); c.lineTo(72, 67); c.lineTo(28, 67);
    c.closePath();
    c.moveTo(32, 66); c.lineTo(68, 66); c.lineTo(65, 86); c.lineTo(35, 86);
    c.closePath();
    basePlate(c, 96);
  }

  function pieceMarks(c, t, mark) {
    c.strokeStyle = mark;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (t === 'B') {
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(50, 31); c.lineTo(50, 47);
      c.moveTo(43, 38); c.lineTo(57, 38);
      c.stroke();
    } else if (t === 'R') {
      c.lineWidth = 2.8;
      c.beginPath();
      c.moveTo(33, 52); c.lineTo(67, 52);
      c.moveTo(34, 60); c.lineTo(66, 60);
      c.stroke();
    } else if (t === 'Q') {
      c.lineWidth = 2.8;
      c.beginPath();
      c.moveTo(31, 58); c.lineTo(69, 58);
      c.stroke();
    } else if (t === 'K') {
      c.lineWidth = 2.8;
      c.beginPath();
      c.moveTo(31, 60); c.lineTo(69, 60);
      c.stroke();
    } else if (t === 'N') {
      c.fillStyle = mark;
      c.beginPath(); c.arc(42, 38, 3.6, 0, TAU); c.fill();
      c.beginPath(); c.arc(28, 44, 2.6, 0, TAU); c.fill();
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(58, 33); c.bezierCurveTo(54, 44, 56, 54, 62, 62);
      c.stroke();
    }
  }

  var spriteCache = {};
  var spriteCount = 0;

  /* size = 기물이 차지하는 한 변(px). 글로우 여백 포함 캔버스 반환 */
  function pieceSprite(pc, size) {
    var key = pc + '|' + Math.round(size);
    var hit = spriteCache[key];
    if (hit) return hit;
    var t = pc.toUpperCase();
    var p = palette(pc);
    var padx = Math.ceil(size * 0.3);
    var w = Math.ceil(size) + padx * 2;
    var cvv = document.createElement('canvas');
    cvv.width = w; cvv.height = w;
    var x = cvv.getContext('2d');
    x.translate(padx, padx);
    x.scale(size / 100, size / 100);
    x.lineJoin = 'round';
    /* 1) 바깥 네온 글로우 헤일로 */
    x.save();
    x.globalAlpha = 0.38;
    x.strokeStyle = p.b;
    x.lineWidth = 9;
    x.shadowColor = p.glow;
    x.shadowBlur = 15;
    x.beginPath();
    pieceArt(x, t);
    x.stroke();
    x.restore();
    /* 2) 그라데이션 채움 */
    x.beginPath();
    pieceArt(x, t);
    var g = x.createLinearGradient(0, 0, 12, 100);
    g.addColorStop(0, p.a);
    g.addColorStop(0.46, p.b);
    g.addColorStop(1, p.c);
    x.fillStyle = g;
    x.fill();
    /* 3) 크리스프 림 */
    x.beginPath();
    pieceArt(x, t);
    x.strokeStyle = p.rim;
    x.lineWidth = 2.6;
    x.stroke();
    x.globalAlpha = 0.5;
    x.strokeStyle = '#ffffff';
    x.lineWidth = 0.9;
    x.stroke();
    x.globalAlpha = 1;
    /* 4) 내부 디테일 */
    pieceMarks(x, t, p.mark);
    x.strokeStyle = 'rgba(255,255,255,.72)';
    x.lineWidth = 1.6;
    x.beginPath();
    if (t === 'P') { x.arc(50, 30, 9.5, Math.PI * 1.08, Math.PI * 1.72); }
    if (t === 'B') { x.arc(50, 47, 10, Math.PI * 1.1, Math.PI * 1.7); }
    if (t === 'Q') { x.moveTo(37, 46); x.lineTo(63, 46); }
    if (t === 'K') { x.moveTo(34, 50); x.lineTo(66, 50); }
    if (t === 'R') { x.moveTo(31, 35); x.lineTo(69, 35); }
    x.stroke();

    if (spriteCount > 90) { spriteCache = {}; spriteCount = 0; }
    spriteCache[key] = cvv;
    spriteCount++;
    return cvv;
  }

  /* ---------- 허브 카드 프리뷰 ---------- */
  var PV_FEN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 1';
  var pvPos = null, pvKey = '';
  function preview(c, w, h, now, def) {
    var t = (now || 0) / 1000;
    var m = Math.min(w, h);
    var size = Math.min(w * 0.92, h * 0.96);
    var ox = (w - size) / 2, oy = (h - size) / 2;

    var g0 = c.createLinearGradient(ox, oy, ox + size, oy + size);
    g0.addColorStop(0, '#0b1630');
    g0.addColorStop(0.5, '#06101f');
    g0.addColorStop(1, '#120a22');
    c.fillStyle = g0;
    c.fillRect(0, 0, w, h);

    var rg = c.createRadialGradient(w * 0.5, h * 0.45, m * 0.04, w * 0.5, h * 0.5, m * 0.72);
    rg.addColorStop(0, 'rgba(62,231,255,.20)');
    rg.addColorStop(0.55, 'rgba(155,107,255,.10)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg;
    c.fillRect(0, 0, w, h);

    var pad = size * 0.06;
    var cell = (size - pad * 2) / 8;
    var bx = ox + pad, by = oy + pad;

    /* 보드 */
    c.save();
    rr(c, bx - cell * 0.1, by - cell * 0.1, cell * 8 + cell * 0.2, cell * 8 + cell * 0.2, cell * 0.2);
    c.fillStyle = 'rgba(5,11,22,.7)';
    c.fill();
    c.strokeStyle = 'rgba(120,220,255,.34)';
    c.lineWidth = Math.max(1, size * 0.004);
    c.shadowColor = 'rgba(62,231,255,.6)';
    c.shadowBlur = size * 0.02;
    c.stroke();
    c.restore();

    for (var r = 0; r < 8; r++) {
      for (var f = 0; f < 8; f++) {
        var light = (r + f) % 2 === 0;
        c.fillStyle = light ? 'rgba(96,196,255,.17)' : 'rgba(9,20,40,.6)';
        c.fillRect(bx + f * cell, by + (7 - r) * cell, cell + 0.6, cell + 0.6);
      }
    }

    /* 이동 하이라이트 (기물이 미끄러져 가는 장면) */
    var seq = [
      { f: 2, r: 3, t: 1, r2: 4 },
      { f: 5, r: 2, t: 6, r2: 4 },
      { f: 3, r: 0, t: 4, r2: 1 },
      { f: 2, r: 0, t: 6, r2: 4 },
      { f: 7, r: 0, t: 5, r2: 0 }
    ];
    var per = 0.9;
    var cyc = Math.floor(t / per) % seq.length;
    var u = (t % per) / per;
    var s0 = seq[cyc];
    var fx = bx + (s0.f + 0.5) * cell, fy = by + (7 - s0.r + 0.5) * cell;
    var tx = bx + (s0.t + 0.5) * cell, ty = by + (7 - s0.r2 + 0.5) * cell;
    var ease = u < 0.7 ? (1 - Math.pow(1 - u / 0.7, 3)) : 1;
    c.fillStyle = 'rgba(62,231,255,.14)';
    c.fillRect(fx - cell / 2, fy - cell / 2, cell, cell);
    c.fillStyle = 'rgba(62,231,255,.22)';
    c.fillRect(tx - cell / 2, ty - cell / 2, cell, cell);
    c.strokeStyle = 'rgba(150,240,255,' + (0.75 - ease * 0.35) + ')';
    c.lineWidth = Math.max(1, cell * 0.07);
    c.beginPath(); c.moveTo(fx, fy); c.lineTo(tx, ty); c.stroke();

    /* 화살촉 */
    var ang = Math.atan2(ty - fy, tx - fx);
    var hw = Math.max(2, cell * 0.2);
    c.fillStyle = 'rgba(150,240,255,' + (0.8 - ease * 0.4) + ')';
    c.beginPath();
    c.moveTo(tx - Math.cos(ang) * cell * 0.2, ty - Math.sin(ang) * cell * 0.2);
    c.lineTo(tx - Math.cos(ang - 2.5) * hw - Math.cos(ang) * cell * 0.2, ty - Math.sin(ang - 2.5) * hw - Math.sin(ang) * cell * 0.2);
    c.lineTo(tx - Math.cos(ang + 2.5) * hw - Math.cos(ang) * cell * 0.2, ty - Math.sin(ang + 2.5) * hw - Math.sin(ang) * cell * 0.2);
    c.closePath();
    c.fill();

    /* 기물 */
    var fen = PV_FEN;
    if (pvKey !== fen) { pvPos = posFromFen(fen); pvKey = fen; }
    var fromSq = s0.r * 8 + s0.f;
    for (var i = 0; i < 64; i++) {
      var pc = pvPos.b[i];
      if (!pc) continue;
      if (i === fromSq) continue;
      var px = bx + (i % 8 + 0.5) * cell;
      var py = by + (7 - ((i / 8) | 0) + 0.5) * cell;
      var sp = pieceSprite(pc, cell * 0.84);
      c.drawImage(sp, px - sp.width / 2, py - sp.height / 2);
    }
    /* 움직이는 기물 */
    if (pvPos.b[fromSq]) {
      var msp = pieceSprite(pvPos.b[fromSq], cell * 0.84);
      var mx = fx + (tx - fx) * ease, my = fy + (ty - fy) * ease;
      c.save();
      c.shadowColor = 'rgba(62,231,255,.85)';
      c.shadowBlur = cell * 0.5;
      c.drawImage(msp, mx - msp.width / 2, my - msp.height / 2);
      c.restore();
    }

    var vg = c.createRadialGradient(w / 2, h / 2, m * 0.3, w / 2, h / 2, m * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    c.fillStyle = vg;
    c.fillRect(0, 0, w, h);
  }

  /* ============================================================
     PART 3 · 게임 모듈
     ============================================================ */
  var CSS = [
    '#csWrap{position:relative;display:flex;flex-direction:column;width:100%;height:100%;max-width:1180px;margin:0 auto;overflow:hidden;color:#e9f6ff;font-family:' + FONT + ';user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;background:radial-gradient(760px 520px at 50% -8%,rgba(62,231,255,.10),transparent 62%),radial-gradient(620px 480px at 96% 106%,rgba(255,86,209,.10),transparent 62%),linear-gradient(180deg,#070c18,#05070f 60%,#0a0716)}',
    '#csWrap *{box-sizing:border-box}',
    /* 상단 바 */
    '#csTop{flex:0 0 auto;display:flex;align-items:center;gap:5px;padding:6px 9px;border-bottom:1px solid rgba(120,180,255,.12);background:linear-gradient(180deg,rgba(14,22,42,.96),rgba(7,12,24,.72));z-index:5}',
    '.cs-pill{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:9px;background:rgba(8,14,28,.78);border:1px solid rgba(120,170,255,.18);font:800 10.5px/1.2 ' + FONT + ';white-space:nowrap;color:#c7defa;font-variant-numeric:tabular-nums}',
    '.cs-pill b{font-weight:900;color:#eaf8ff}',
    '.cs-turnpill i{width:7px;height:7px;border-radius:50%;background:#3ee7ff;box-shadow:0 0 9px #3ee7ff;flex:0 0 auto}',
    '.cs-turnpill.is-pink i{background:#ff56d1;box-shadow:0 0 9px #ff56d1}',
    '.cs-turnpill.is-think i{animation:csBlink .7s ease-in-out infinite}',
    '@keyframes csBlink{0%,100%{opacity:1}50%{opacity:.25}}',
    '#csCheckPill{color:#ffc2cf;border-color:rgba(255,95,126,.5);background:rgba(60,8,22,.8);animation:csAlert 1s ease-in-out infinite}',
    '#csCheckPill[hidden]{display:none}',
    '@keyframes csAlert{0%,100%{box-shadow:0 0 0 0 rgba(255,95,126,0)}50%{box-shadow:0 0 14px -2px rgba(255,95,126,.8)}}',
    '.cs-topright{margin-left:auto;display:flex;gap:5px}',
    '.cs-ibtn{width:29px;height:27px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;color:#cfe7ff;background:rgba(255,255,255,.05);border:1px solid rgba(120,180,255,.2);cursor:pointer;font-family:' + FONT + ';padding:0}',
    '.cs-ibtn:active{transform:scale(.94)}',
    '.cs-ibtn.is-off{opacity:.5}',
    /* 본문 */
    '#csMain{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:7px 7px 6px}',
    '.cs-boardcol{display:flex;flex-direction:column;min-height:0;min-width:0;gap:4px}',
    /* 플레이어 스트립 */
    '.cs-strip{flex:0 0 auto;display:flex;align-items:center;gap:6px;padding:3px 8px;border-radius:10px;background:linear-gradient(90deg,rgba(18,28,50,.92),rgba(9,15,28,.66));border:1px solid rgba(120,170,255,.13);min-height:29px;transition:border-color .15s,box-shadow .15s}',
    '.cs-strip.is-turn{border-color:rgba(62,231,255,.5);box-shadow:0 0 16px -7px rgba(62,231,255,.9)}',
    '.cs-strip.is-pink.is-turn{border-color:rgba(255,86,209,.5);box-shadow:0 0 16px -7px rgba(255,86,209,.9)}',
    '.cs-strip .cs-dot{width:8px;height:8px;border-radius:50%;background:#3ee7ff;box-shadow:0 0 8px #3ee7ff;flex:0 0 auto}',
    '.cs-strip.is-pink .cs-dot{background:#ff56d1;box-shadow:0 0 8px #ff56d1}',
    '.cs-strip .cs-name{font:900 10.5px/1 ' + FONT + ';letter-spacing:.01em;color:#d5e9ff;white-space:nowrap}',
    '.cs-strip .cs-caps{display:block;height:16px;width:auto;max-width:38%;opacity:.95}',
    '.cs-strip .cs-adv{font:900 10px/1 ' + FONT + ';color:#ffd166;white-space:nowrap}',
    '.cs-strip .cs-clock{margin-left:auto;font:900 15px/1 ' + FONT + ';font-variant-numeric:tabular-nums;color:#eaffff;letter-spacing:.01em;padding:1px 6px;border-radius:7px;background:rgba(6,12,24,.6);border:1px solid rgba(120,180,255,.14)}',
    '.cs-strip .cs-clock.is-low{color:#ff6b86;border-color:rgba(255,95,126,.55);animation:csAlert 1s ease-in-out infinite}',
    '.cs-strip .cs-clock[hidden]{display:none}',
    /* 보드 */
    '.cs-boardbox{position:relative;flex:0 0 auto;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden}',
    '#csCanvas{display:block;border-radius:16px;touch-action:none;cursor:pointer;box-shadow:0 24px 60px -34px #000}',
    '.cs-banner{position:absolute;top:8px;left:50%;transform:translateX(-50%);z-index:6;display:flex;flex-direction:column;align-items:center;gap:1px;padding:4px 14px;border-radius:11px;background:rgba(8,14,30,.9);border:1px solid rgba(62,231,255,.45);box-shadow:0 0 24px -8px rgba(62,231,255,.9);pointer-events:none;animation:csPop .2s ease both}',
    '.cs-banner[hidden]{display:none}',
    '.cs-banner b{font:900 13px/1.2 ' + FONT + ';color:#9ff2ff;letter-spacing:-.01em}',
    '.cs-banner span{font:800 9.5px/1.2 ' + FONT + ';color:#9fb6d6}',
    '@keyframes csPop{from{opacity:0;transform:translateX(-50%) scale(.9)}to{opacity:1;transform:translateX(-50%) scale(1)}}',
    /* 프로모션 */
    '.cs-promo{position:absolute;inset:0;z-index:12;display:flex;align-items:center;justify-content:center;background:rgba(4,7,16,.76);backdrop-filter:blur(3px);animation:csFade .16s ease both}',
    '.cs-promo[hidden]{display:none}',
    '@keyframes csFade{from{opacity:0}to{opacity:1}}',
    '.cs-promo-card{padding:15px 16px 14px;border-radius:18px;text-align:center;background:linear-gradient(180deg,rgba(28,38,64,.98),rgba(9,14,26,.99));border:1px solid rgba(255,209,102,.4);box-shadow:0 24px 60px -28px #000}',
    '.cs-promo-card>b{display:block;font:900 16px/1.3 ' + FONT + ';color:#ffd166}',
    '.cs-promo-card>span{display:block;margin:2px 0 10px;font:800 11px/1.3 ' + FONT + ';color:#93a8c8}',
    '.cs-promo-row{display:flex;gap:8px}',
    '.cs-promo-row button{width:64px;height:64px;padding:0;display:flex;align-items:center;justify-content:center;border-radius:12px;cursor:pointer;background:linear-gradient(180deg,rgba(24,40,66,.96),rgba(8,14,26,.98));border:1.5px solid rgba(120,180,255,.28);transition:transform .07s,border-color .12s}',
    '.cs-promo-row button:active{transform:scale(.93);border-color:rgba(62,231,255,.9)}',
    /* 액션 버튼 */
    '.cs-acts{flex:0 0 auto;display:grid;grid-template-columns:repeat(4,1fr);gap:5px}',
    '.cs-act{display:flex;align-items:center;justify-content:center;gap:4px;min-height:38px;padding:0 2px;border-radius:11px;cursor:pointer;color:#d6e9ff;font:900 10.5px/1 ' + FONT + ';background:linear-gradient(180deg,rgba(22,32,54,.96),rgba(9,14,26,.98));border:1px solid rgba(120,180,255,.2);transition:transform .07s,border-color .12s;touch-action:manipulation}',
    '.cs-act i{font-style:normal;font-size:12.5px;line-height:1}',
    '.cs-act span{font-size:9.5px}',
    '.cs-act:active{transform:scale(.96)}',
    '.cs-act.is-primary{background:linear-gradient(180deg,#8ff0ff,#3ee7ff 62%,#18b6d8);border-color:rgba(180,250,255,.8);color:#04202c}',
    '.cs-act[disabled]{opacity:.35;pointer-events:none}',
    /* 하단 티커(모바일 기보) */
    '.cs-ticker{flex:0 0 auto;display:flex;align-items:center;gap:5px;height:19px;overflow:hidden;padding:0 3px;font:800 9.5px/1 ' + FONT + ';color:#8fa6c8;white-space:nowrap}',
    '.cs-mobmoves{display:none;flex:1 1 auto;min-height:0;padding:5px 9px 6px;overflow:hidden}',
    '.cs-mobmoves .cs-moves-head{margin-bottom:4px}',
    '.cs-mobmoves #csMoveList2{overflow-y:auto;min-height:0;flex:1 1 auto;display:flex;flex-wrap:wrap;align-content:flex-start;gap:1px 12px;font-variant-numeric:tabular-nums}',
    '.cs-mobmoves .cs-mvp{white-space:nowrap;font:800 11px/1.7 ' + FONT + ';color:#dbeaff}',
    '.cs-mobmoves .cs-mvp i{font-style:normal;color:#69809f;font-size:9px;margin-right:3px}',
    '.cs-mobmoves .cs-mvp b{font-weight:800;color:#dbeaff;margin-right:4px}',
    '.cs-mobmoves .cs-mvp b.is-check{color:#ff8fa4}',
    '.cs-mobmoves .cs-mvp.is-last b:last-child{color:#ffd166}',
    '.cs-mobmoves .cs-empty{font:800 10px/1.6 ' + FONT + ';color:#5f7495}',
    '.cs-mobmoves .cs-status{margin-top:5px;flex:0 0 auto;color:#7f96b8;font-size:9.5px}',
    '.cs-ticker b{color:#cfe6ff;font-weight:900}',
    '.cs-ticker .cs-tk-last{color:#ffd166}',
    /* 사이드 */
    '.cs-side{display:none}',
    '.cs-card{border-radius:13px;border:1px solid rgba(120,170,255,.15);background:linear-gradient(180deg,rgba(18,28,50,.82),rgba(8,13,24,.9));padding:8px 9px}',
    '.cs-moves{display:flex;flex-direction:column;min-height:0;flex:1 1 auto}',
    '.cs-moves-head{display:flex;align-items:center;justify-content:space-between;font:900 10.5px/1 ' + FONT + ';color:#9fb6d6;margin-bottom:5px}',
    '.cs-moves-head b{color:#d9ecff;letter-spacing:.02em}',
    '#csMoveList{list-style:none;margin:0;padding:0;overflow-y:auto;min-height:0;flex:1 1 auto;scrollbar-width:thin}',
    '#csMoveList li{display:flex;align-items:baseline;gap:6px;padding:2px 4px;border-radius:6px;font:800 11px/1.45 ' + FONT + ';font-variant-numeric:tabular-nums}',
    '#csMoveList li:nth-child(odd){background:rgba(255,255,255,.028)}',
    '#csMoveList .cs-mv-n{flex:0 0 18px;color:#69809f;font-size:9.5px}',
    '#csMoveList b{flex:0 0 62px;font-weight:800;color:#dbeaff;white-space:nowrap}',
    '#csMoveList b.is-check{color:#ff8fa4}',
    '.cs-status{margin:0;flex:0 0 auto;padding:0 2px 2px;font:800 9.5px/1.45 ' + FONT + ';color:#7f96b8;word-break:keep-all}',
    '.cs-info{display:flex;flex-wrap:wrap;gap:4px}',
    /* 시작 카드 */
    '.cs-start{position:absolute;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;padding:10px;overflow-y:auto;background:radial-gradient(600px 460px at 50% 34%,rgba(26,14,48,.82),rgba(4,6,14,.96));backdrop-filter:blur(5px)}',
    '.cs-start[hidden]{display:none}',
    '.cs-startcard{width:min(410px,100%);padding:14px 14px 12px;border-radius:20px;text-align:center;background:linear-gradient(180deg,rgba(30,24,58,.97),rgba(8,9,20,.99));border:1px solid rgba(62,231,255,.3);box-shadow:0 30px 70px -32px #000,inset 0 1px 0 rgba(255,255,255,.08)}',
    '.cs-startcard .cs-emoji{display:block;font-size:30px;line-height:1;filter:drop-shadow(0 0 18px rgba(120,220,255,.75))}',
    '.cs-startcard h3{margin:5px 0 1px;font:900 19px/1.15 ' + FONT + ';letter-spacing:-.03em}',
    '.cs-startcard .cs-sub{margin:0 0 9px;font:800 9.5px/1.3 ' + FONT + ';color:#6fd8f0;letter-spacing:.08em}',
    '.cs-secrow{display:flex;align-items:center;gap:6px;margin-bottom:5px}',
    '.cs-secrow>span{flex:0 0 44px;text-align:left;font:900 9.5px/1 ' + FONT + ';color:#8098ba}',
    '.cs-secrow .cs-seg{flex:1 1 auto;display:flex;gap:2px;padding:2px;border-radius:10px;background:rgba(6,10,20,.66);border:1px solid rgba(120,170,255,.13)}',
    '.cs-seg button{flex:1 1 0;min-width:0;padding:6px 3px;border:0;border-radius:8px;background:transparent;color:#9db4d4;font:900 9.5px/1.15 ' + FONT + ';cursor:pointer;white-space:nowrap;transition:background .12s,color .12s}',
    '.cs-seg button.is-on{background:linear-gradient(180deg,rgba(62,231,255,.34),rgba(62,231,255,.14));color:#eafcff;box-shadow:0 0 12px -6px rgba(62,231,255,.9)}',
    '.cs-secrow[hidden]{display:none}',
    '.cs-start-best{margin:6px 0 2px;font:800 10.5px/1.4 ' + FONT + ';color:#ffd166}',
    '.cs-start-rec{display:block;font:800 9px/1.4 ' + FONT + ';color:#6d84a4}',
    '.cs-startbtn{display:block;width:100%;min-height:46px;margin-top:7px;border:0;border-radius:14px;cursor:pointer;color:#032027;background:linear-gradient(180deg,#b9f8ff,#4fe4ff 58%,#1fc0e0);font:900 14.5px/1 ' + FONT + ';letter-spacing:.01em;box-shadow:0 12px 26px -14px rgba(80,220,255,.95);transition:transform .08s}',
    '.cs-startbtn:active{transform:scale(.97)}',
    '.cs-keys{margin:6px 0 0;font:800 8.5px/1.5 ' + FONT + ';color:#5f7495;word-break:keep-all}',
    '.cs-tip{margin:0 0 6px;padding:5px 7px;border-radius:9px;text-align:left;font:800 8.6px/1.45 ' + FONT + ';color:#a9e9ff;background:rgba(62,231,255,.08);border:1px solid rgba(62,231,255,.2);word-break:keep-all}',
    /* 일시정지 */
    '.cs-pause{position:absolute;inset:0;z-index:34;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(4,6,14,.8);backdrop-filter:blur(4px)}',
    '.cs-pause[hidden]{display:none}',
    '.cs-pausecard{width:min(320px,100%);padding:16px 14px;border-radius:18px;text-align:center;background:linear-gradient(180deg,rgba(26,34,58,.98),rgba(8,12,22,.99));border:1px solid rgba(62,231,255,.28)}',
    '.cs-pausecard>b{display:block;font:900 18px/1.2 ' + FONT + ';color:#bff4ff;letter-spacing:-.02em}',
    '.cs-pausecard span{display:block;margin:3px 0 12px;font:800 9.5px/1.4 ' + FONT + ';color:#8ba1c1}',
    '.cs-pausebtns{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
    '.cs-pausebtns button{min-height:40px;border-radius:11px;cursor:pointer;font:900 11px/1 ' + FONT + ';color:#d6e9ff;background:linear-gradient(180deg,rgba(24,36,60,.96),rgba(9,14,26,.98));border:1px solid rgba(120,180,255,.22)}',
    '.cs-pausebtns button.is-primary{background:linear-gradient(180deg,#8ff0ff,#3ee7ff);border-color:transparent;color:#052029}',
    '.cs-pausebtns button:active{transform:scale(.97)}',
    /* 결과 */
    '.cs-over{position:absolute;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(3,5,12,.82);backdrop-filter:blur(5px)}',
    '.cs-over[hidden]{display:none}',
    '.cs-overcard{width:min(360px,100%);padding:16px 14px 13px;border-radius:20px;text-align:center;background:linear-gradient(180deg,rgba(30,26,56,.98),rgba(7,9,20,.99));border:1px solid rgba(62,231,255,.3);box-shadow:0 30px 70px -30px #000}',
    '.cs-overcard .cs-emoji{display:block;font-size:36px;line-height:1;margin-bottom:4px;filter:drop-shadow(0 0 18px rgba(255,209,102,.6))}',
    '.cs-overcard h3{margin:0 0 3px;font:900 21px/1.15 ' + FONT + ';letter-spacing:-.03em}',
    '.cs-overcard .cs-osub{margin:0 0 10px;font:800 10px/1.4 ' + FONT + ';color:#9db4d4}',
    '.cs-ogrid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:9px}',
    '.cs-ogrid div{padding:7px 4px;border-radius:11px;background:rgba(255,255,255,.045);border:1px solid rgba(120,170,255,.12)}',
    '.cs-ogrid small{display:block;font:800 8.5px/1.2 ' + FONT + ';color:#7f96b8;margin-bottom:2px}',
    '.cs-ogrid b{font:900 13.5px/1.1 ' + FONT + ';font-variant-numeric:tabular-nums;color:#eaf8ff}',
    '.cs-oreward{margin:0 0 10px;font:900 11px/1.4 ' + FONT + ';color:#ffd166}',
    '.cs-obtns{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
    '.cs-obtns button{min-height:42px;border-radius:11px;cursor:pointer;font:900 11.5px/1 ' + FONT + ';color:#d6e9ff;background:linear-gradient(180deg,rgba(24,36,60,.96),rgba(9,14,26,.98));border:1px solid rgba(120,180,255,.22)}',
    '.cs-obtns button.is-primary{background:linear-gradient(180deg,#8ff0ff,#3ee7ff);border-color:transparent;color:#052029}',
    '.cs-obtns button.cs-wide{grid-column:1 / -1;min-height:34px;font-size:10.5px;color:#9db4d4}',
    '.cs-obtns button:active{transform:scale(.97)}',
    /* 태블릿/데스크톱 */
    '@media(min-width:840px){',
    '#csMain{grid-template-columns:minmax(0,1fr) 286px;gap:12px;padding:9px 14px 10px}',
    '.cs-side{display:flex;flex-direction:column;gap:7px;min-height:0}',
    '.cs-strip{min-height:34px;padding:4px 10px}',
    '.cs-strip .cs-clock{font-size:17px;padding:2px 8px}',
    '.cs-act{min-height:44px;font-size:11.5px}',
    '.cs-ticker{display:none}',
    '.cs-startcard{width:min(430px,100%)}',
    '}',
    '@media(min-width:1100px){',
    '#csMain{grid-template-columns:minmax(0,1fr) 320px}',
    '}',
    '@media(max-width:839px){',
    '.cs-mobmoves{display:flex;flex-direction:column}',
    '.cs-ticker{display:none}',
    '}',
    '@media(max-height:640px){',
    '.cs-mobmoves{display:none}',
    '.cs-promo-row button{width:52px;height:52px}',
    '.cs-strip{min-height:26px;padding:2px 7px}',
    '.cs-strip .cs-clock{font-size:13px}',
    '.cs-act{min-height:33px;font-size:9.5px}',
    '.cs-act span{display:none}',
    '.cs-ticker{display:none}',
    '.cs-startcard{padding:10px 12px 9px}',
    '.cs-startcard .cs-emoji{font-size:24px}',
    '.cs-startcard h3{font-size:16px}',
    '.cs-secrow{margin-bottom:4px}',
    '.cs-seg button{padding:5px 2px}',
    '.cs-startbtn{min-height:40px;font-size:13px}',
    '}',
    '@media(max-width:400px){',
    '.cs-strip .cs-name{font-size:9.5px}',
    '.cs-strip .cs-clock{font-size:14px}',
    '.cs-pill{font-size:9.5px;padding:3px 6px}',
    '}'
  ].join('\n');

  function create(root, api) {
    api = api || {};
    var SND = createSynth();

    /* -------- 통산 저장 -------- */
    var LS = 'jaeu.gameland.chess.v1';
    var store = { best: 0, wins: 0, losses: 0, draws: 0, games: 0 };
    try {
      var raw = localStorage.getItem(LS);
      if (raw) {
        var so = JSON.parse(raw);
        if (so && typeof so === 'object') {
          store.best = Math.max(0, Number(so.best) || 0);
          store.wins = Math.max(0, Number(so.wins) || 0);
          store.losses = Math.max(0, Number(so.losses) || 0);
          store.draws = Math.max(0, Number(so.draws) || 0);
          store.games = Math.max(0, Number(so.games) || 0);
        }
      }
    } catch (e) { }
    function saveStore() { try { localStorage.setItem(LS, JSON.stringify(store)); } catch (e) { } }

    /* -------- 상태 -------- */
    var G = {
      pos: null, phase: 'start',
      mode: 'ai', level: 'normal', tc: 'blitz', myColor: 'w', aiColor: 'b',
      over: false, winnerColor: null, reason: '',
      sel: -1, legal: [], drag: null, cursor: -1, cursorOn: false,
      lastMove: null, hist: [], keys: [], moveList: [],
      clock: { w: 180000, b: 180000 }, inc: 2000, clockRun: false, lastTickSec: 0,
      thinking: false, hint: null, hintT: 0,
      captured: { w: [], b: [] },
      promo: null, paused: false, started: false,
      score: 0, coin: 0, awarded: false, newBest: false,
      flash: 0, flashCol: '#ffffff', bannerT: 0, mateT: 0,
      aiDepth: 0, aiNodes: 0, evalCp: 0
    };

    /* -------- DOM -------- */
    root.textContent = '';
    var wrap = document.createElement('div');
    wrap.id = 'csWrap';
    wrap.innerHTML =
      '<style>' + CSS + '</style>' +
      '<div id="csTop">' +
        '<div class="cs-pill" id="csModePill">🤖 AI · 중급</div>' +
        '<div class="cs-pill cs-turnpill" id="csTurnPill"><i></i><b id="csTurnTxt">내 차례</b></div>' +
        '<div class="cs-pill" id="csCheckPill" hidden>⚠ 체크</div>' +
        '<div class="cs-topright"></div>' +
      '</div>' +
      '<div id="csMain">' +
        '<div class="cs-boardcol">' +
          '<div class="cs-strip is-pink" id="csStripTop">' +
            '<span class="cs-dot"></span><span class="cs-name" id="csNameTop">흑 · 마젠타</span>' +
            '<canvas class="cs-caps" id="csCapsTop"></canvas>' +
            '<span class="cs-adv" id="csAdvTop"></span>' +
            '<span class="cs-clock" id="csClockTop">5:00</span>' +
          '</div>' +
          '<div class="cs-boardbox" id="csBoardBox">' +
            '<canvas id="csCanvas" aria-label="네온 체스 보드"></canvas>' +
            '<div class="cs-banner" id="csBanner" hidden><b id="csBannerT"></b><span id="csBannerS"></span></div>' +
            '<div class="cs-promo" id="csPromo" hidden>' +
              '<div class="cs-promo-card"><b>프로모션!</b><span>승격할 기물을 고르세요</span>' +
                '<div class="cs-promo-row" id="csPromoRow"></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="cs-strip" id="csStripBot">' +
            '<span class="cs-dot"></span><span class="cs-name" id="csNameBot">백 · 시안</span>' +
            '<canvas class="cs-caps" id="csCapsBot"></canvas>' +
            '<span class="cs-adv" id="csAdvBot"></span>' +
            '<span class="cs-clock" id="csClockBot">5:00</span>' +
          '</div>' +
          '<div class="cs-ticker" id="csTicker"></div>' +
          '<div class="cs-card cs-mobmoves" id="csMobMoves">' +
            '<div class="cs-moves-head"><b>기보</b><span id="csMoveCount2">0수</span></div>' +
            '<div id="csMoveList2"></div>' +
            '<p class="cs-status" id="csStatus2"></p>' +
          '</div>' +
          '<div class="cs-acts">' +
            '<button class="cs-act" id="csHintBtn" type="button">💡<span>힌트</span></button>' +
            '<button class="cs-act" id="csUndoBtn" type="button">↩<span>무르기</span></button>' +
            '<button class="cs-act" id="csNewBtn" type="button">🔄<span>새 판</span></button>' +
            '<button class="cs-act" id="csPauseBtn" type="button"><i>⏸</i><span>일시정지</span></button>' +
          '</div>' +
        '</div>' +
        '<aside class="cs-side">' +
          '<div class="cs-card">' +
            '<div class="cs-info" id="csInfoPills"></div>' +
          '</div>' +
          '<div class="cs-card cs-moves">' +
            '<div class="cs-moves-head"><b>기보</b><span id="csMoveCount">0수</span></div>' +
            '<ol id="csMoveList"></ol>' +
          '</div>' +
          '<p class="cs-status" id="csStatus"></p>' +
        '</aside>' +
      '</div>' +
      '<div class="cs-start" id="csStart">' +
        '<div class="cs-startcard">' +
          '<span class="cs-emoji">♟️</span>' +
          '<h3>네온 스피드 체스</h3>' +
          '<p class="cs-sub">BLITZ AI · 28번째 미니게임</p>' +
          '<div class="cs-secrow"><span>대전</span><div class="cs-seg" data-seg="mode">' +
            '<button type="button" data-val="ai">🤖 AI 대전</button>' +
            '<button type="button" data-val="duo">👥 2인 로컬</button>' +
          '</div></div>' +
          '<div class="cs-secrow" id="csLevelRow"><span>난이도</span><div class="cs-seg" data-seg="level">' +
            '<button type="button" data-val="easy">입문</button>' +
            '<button type="button" data-val="normal">중급</button>' +
            '<button type="button" data-val="master">마스터</button>' +
          '</div></div>' +
          '<div class="cs-secrow"><span>시간</span><div class="cs-seg" data-seg="tc">' +
            '<button type="button" data-val="blitz">⚡ 3분+2</button>' +
            '<button type="button" data-val="rapid">🔥 5분</button>' +
            '<button type="button" data-val="none">∞ 무제한</button>' +
          '</div></div>' +
          '<div class="cs-secrow" id="csColorRow"><span>내 진영</span><div class="cs-seg" data-seg="color">' +
            '<button type="button" data-val="w">백(선공)</button>' +
            '<button type="button" data-val="b">흑(후공)</button>' +
          '</div></div>' +
          '<p class="cs-tip">기물을 탭해 합법 수(네온 점)를 보고, 다시 탭해 이동. 잡을 칸은 <b>붉은 링</b>으로 표시돼요. 캐슬링·앙파상·승격까지 정식 규칙!</p>' +
          '<div class="cs-start-best">🏆 최고 <b id="csStartBest">0점</b></div>' +
          '<span class="cs-start-rec" id="csStartRec">0승 0패 0무</span>' +
          '<button class="cs-startbtn" id="csStartBtn" type="button">♟️ 대국 시작</button>' +
          '<p class="cs-keys">방향키 커서 · Space 선택 · H 힌트 · U 무르기 · P 일시정지</p>' +
        '</div>' +
      '</div>' +
      '<div class="cs-pause" id="csPause" hidden>' +
        '<div class="cs-pausecard"><b>일시정지</b><span id="csPauseSub">시계가 멈췄어요</span>' +
          '<div class="cs-pausebtns">' +
            '<button type="button" id="csResumeBtn" class="is-primary">▶ 계속 두기</button>' +
            '<button type="button" id="csPauseNewBtn">🔄 새 판</button>' +
            '<button type="button" id="csPauseSetBtn">⚙ 설정</button>' +
            '<button type="button" id="csPauseHomeBtn">🏠 포털</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="cs-over" id="csOver" hidden>' +
        '<div class="cs-overcard">' +
          '<span class="cs-emoji" id="csOverEmoji">🏆</span>' +
          '<h3 id="csOverTitle">승리!</h3>' +
          '<p class="cs-osub" id="csOverSub"></p>' +
          '<div class="cs-ogrid">' +
            '<div><small>점수</small><b id="csOverScore">0</b></div>' +
            '<div><small>수</small><b id="csOverMoves">0</b></div>' +
            '<div><small>잡은 기물</small><b id="csOverCaps">0</b></div>' +
          '</div>' +
          '<p class="cs-oreward" id="csOverReward"></p>' +
          '<div class="cs-obtns">' +
            '<button type="button" id="csAgainBtn" class="is-primary">🔄 다시 하기</button>' +
            '<button type="button" id="csOverSetBtn">⚙ 설정</button>' +
            '<button type="button" id="csOverHomeBtn" class="cs-wide">🏠 포털로</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    root.appendChild(wrap);

    var elTop = wrap.querySelector('#csTop');
    var elModePill = wrap.querySelector('#csModePill');
    var elTurnPill = wrap.querySelector('#csTurnPill');
    var elTurnTxt = wrap.querySelector('#csTurnTxt');
    var elCheckPill = wrap.querySelector('#csCheckPill');
    var elStripTop = wrap.querySelector('#csStripTop');
    var elStripBot = wrap.querySelector('#csStripBot');
    var elNameTop = wrap.querySelector('#csNameTop');
    var elNameBot = wrap.querySelector('#csNameBot');
    var elCapsTop = wrap.querySelector('#csCapsTop');
    var elCapsBot = wrap.querySelector('#csCapsBot');
    var elAdvTop = wrap.querySelector('#csAdvTop');
    var elAdvBot = wrap.querySelector('#csAdvBot');
    var elClockTop = wrap.querySelector('#csClockTop');
    var elClockBot = wrap.querySelector('#csClockBot');
    var elBox = wrap.querySelector('#csBoardBox');
    var cv = wrap.querySelector('#csCanvas');
    var ctx = cv.getContext('2d');
    var elBanner = wrap.querySelector('#csBanner');
    var elBannerT = wrap.querySelector('#csBannerT');
    var elBannerS = wrap.querySelector('#csBannerS');
    var elPromo = wrap.querySelector('#csPromo');
    var elPromoRow = wrap.querySelector('#csPromoRow');
    var elTicker = wrap.querySelector('#csTicker');
    var elHintBtn = wrap.querySelector('#csHintBtn');
    var elUndoBtn = wrap.querySelector('#csUndoBtn');
    var elNewBtn = wrap.querySelector('#csNewBtn');
    var elPauseBtn = wrap.querySelector('#csPauseBtn');
    var elInfoPills = wrap.querySelector('#csInfoPills');
    var elMoveList = wrap.querySelector('#csMoveList');
    var elMoveCount = wrap.querySelector('#csMoveCount');
    var elMoveList2 = wrap.querySelector('#csMoveList2');
    var elMoveCount2 = wrap.querySelector('#csMoveCount2');
    var elMobMoves = wrap.querySelector('#csMobMoves');
    var boardCol = wrap.querySelector('.cs-boardcol');
    var elStatus = wrap.querySelector('#csStatus');
    var elStatus2 = wrap.querySelector('#csStatus2');
    var elStart = wrap.querySelector('#csStart');
    var elStartBest = wrap.querySelector('#csStartBest');
    var elStartRec = wrap.querySelector('#csStartRec');
    var elStartBtn = wrap.querySelector('#csStartBtn');
    var elLevelRow = wrap.querySelector('#csLevelRow');
    var elColorRow = wrap.querySelector('#csColorRow');
    var elPause = wrap.querySelector('#csPause');
    var elPauseSub = wrap.querySelector('#csPauseSub');
    var elOver = wrap.querySelector('#csOver');
    var elOverEmoji = wrap.querySelector('#csOverEmoji');
    var elOverTitle = wrap.querySelector('#csOverTitle');
    var elOverSub = wrap.querySelector('#csOverSub');
    var elOverScore = wrap.querySelector('#csOverScore');
    var elOverMoves = wrap.querySelector('#csOverMoves');
    var elOverCaps = wrap.querySelector('#csOverCaps');
    var elOverReward = wrap.querySelector('#csOverReward');
    var segs = wrap.querySelectorAll('.cs-seg');

    /* -------- 캔버스/레이아웃 -------- */
    var S = 0, dpr = 1, pad = 0, cell = 0, bgCache = null;
    var parts = new GL.fx.Particles(210);
    var shaker = new GL.fx.Shaker();
    var alive = true;

    function layout() {
      var colRect = boardCol.getBoundingClientRect();
      var fixed = 0;
      var kids = [elStripTop, elStripBot, wrap.querySelector('.cs-acts'), elTicker];
      for (var ki = 0; ki < kids.length; ki++) {
        var kel = kids[ki];
        if (!kel) continue;
        var disp = '';
        try { disp = window.getComputedStyle(kel).display; } catch (e) { disp = ''; }
        if (disp === 'none') continue;
        fixed += kel.getBoundingClientRect().height;
      }
      var availH = (colRect.height || window.innerHeight * 0.7) - fixed - 20;
      var availW = colRect.width || wrap.clientWidth;
      var size = Math.floor(Math.min(availW, availH));
      if (!size || size < 120) size = Math.max(220, Math.floor(Math.min(window.innerWidth - 26, window.innerHeight * 0.5)));
      elBox.style.height = size + 'px';
      dpr = Math.min(2, window.devicePixelRatio || 1);
      S = size;
      cv.style.width = size + 'px';
      cv.style.height = size + 'px';
      cv.width = Math.round(size * dpr);
      cv.height = Math.round(size * dpr);
      pad = Math.round(size * 0.046);
      cell = (S - pad * 2) / 8;
      buildBg();
      draw();
      paintCaptured();
    }

    function cellXY(i) {
      return { x: pad + (i % 8 + 0.5) * cell, y: pad + (7 - ((i / 8) | 0) + 0.5) * cell };
    }
    function hitTest(px, py) {
      var f = Math.floor((px - pad) / cell);
      var rr2 = 7 - Math.floor((py - pad) / cell);
      if (f < 0 || f > 7 || rr2 < 0 || rr2 > 7) return -1;
      return rr2 * 8 + f;
    }

    function buildBg() {
      if (!S) return;
      var c = document.createElement('canvas');
      c.width = Math.round(S * dpr);
      c.height = Math.round(S * dpr);
      var x = c.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, 0, 0);

      var g = x.createLinearGradient(0, 0, S, S);
      g.addColorStop(0, '#081326');
      g.addColorStop(0.45, '#06101f');
      g.addColorStop(1, '#0d0a1e');
      x.fillStyle = g;
      rr(x, 0, 0, S, S, S * 0.035);
      x.fill();

      var rg = x.createRadialGradient(S * 0.5, S * 0.28, S * 0.03, S * 0.5, S * 0.5, S * 0.82);
      rg.addColorStop(0, 'rgba(62,231,255,.16)');
      rg.addColorStop(0.52, 'rgba(155,107,255,.10)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      x.save();
      rr(x, 0, 0, S, S, S * 0.035);
      x.clip();
      x.fillStyle = rg;
      x.fillRect(0, 0, S, S);
      var rg2 = x.createRadialGradient(S * 0.86, S * 0.92, S * 0.02, S * 0.86, S * 0.92, S * 0.6);
      rg2.addColorStop(0, 'rgba(255,86,209,.14)');
      rg2.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = rg2;
      x.fillRect(0, 0, S, S);
      x.restore();

      /* 판 */
      x.save();
      rr(x, pad - cell * 0.12, pad - cell * 0.12, cell * 8 + cell * 0.24, cell * 8 + cell * 0.24, cell * 0.18);
      x.fillStyle = 'rgba(5,11,22,.72)';
      x.fill();
      x.strokeStyle = 'rgba(120,220,255,.26)';
      x.lineWidth = Math.max(1, S * 0.0022);
      x.shadowColor = 'rgba(62,231,255,.6)';
      x.shadowBlur = S * 0.02;
      x.stroke();
      x.restore();

      for (var r = 0; r < 8; r++) {
        for (var f = 0; f < 8; f++) {
          var px = pad + f * cell, py = pad + (7 - r) * cell;
          var light = (r + f) % 2 === 0;
          if (light) {
            var lg = x.createLinearGradient(px, py, px + cell, py + cell);
            lg.addColorStop(0, 'rgba(112,206,255,.26)');
            lg.addColorStop(1, 'rgba(66,138,232,.15)');
            x.fillStyle = lg;
          } else {
            var dg = x.createLinearGradient(px, py, px + cell, py + cell);
            dg.addColorStop(0, 'rgba(9,18,36,.86)');
            dg.addColorStop(1, 'rgba(14,12,34,.86)');
            x.fillStyle = dg;
          }
          x.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
          x.strokeStyle = 'rgba(120,220,255,.06)';
          x.lineWidth = 1;
          x.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
        }
      }

      /* 코너 네온 브래킷 */
      x.save();
      x.strokeStyle = 'rgba(255,209,102,.5)';
      x.lineWidth = Math.max(1.2, S * 0.0032);
      x.lineCap = 'round';
      var L = cell * 0.42, x0 = pad - cell * 0.12, y0 = pad - cell * 0.12, x1 = x0 + cell * 8.24, y1 = y0 + cell * 8.24;
      var corners = [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]];
      for (var i = 0; i < 4; i++) {
        var cc = corners[i];
        x.beginPath();
        x.moveTo(cc[0] + L * cc[2], cc[1]);
        x.lineTo(cc[0], cc[1]);
        x.lineTo(cc[0], cc[1] + L * cc[3]);
        x.stroke();
      }
      x.restore();

      /* 좌표 */
      x.fillStyle = 'rgba(160,205,240,.5)';
      x.font = '800 ' + Math.max(7, Math.round(cell * 0.2)) + 'px ' + FONT;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      for (var f2 = 0; f2 < 8; f2++) {
        x.fillText(FILES.charAt(f2), pad + (f2 + 0.5) * cell, pad + cell * 8 + pad * 0.52);
      }
      x.textAlign = 'left';
      for (var r2 = 0; r2 < 8; r2++) {
        x.fillText(String(r2 + 1), pad * 0.42, pad + (7 - r2 + 0.5) * cell);
      }

      bgCache = c;
    }

    function drawPiece(c, pc, i, alpha, scale) {
      var xy = cellXY(i);
      var size = cell * 0.96 * (scale || 1);
      var sp = pieceSprite(pc, size);
      c.globalAlpha = alpha == null ? 1 : alpha;
      c.drawImage(sp, xy.x - sp.width / 2, xy.y - sp.height / 2);
      c.globalAlpha = 1;
    }

    function squareGlow(c, i, color, alpha, w) {
      var f = i % 8, r = (i / 8) | 0;
      var px = pad + f * cell, py = pad + (7 - r) * cell;
      c.fillStyle = color;
      c.globalAlpha = alpha;
      var grd = c.createLinearGradient(px, py, px + cell, py + cell);
      grd.addColorStop(0, color);
      grd.addColorStop(1, color);
      c.fillStyle = grd;
      c.fillRect(px, py, cell, cell);
      c.globalAlpha = 1;
      if (w) {
        c.strokeStyle = color;
        c.lineWidth = w;
        c.strokeRect(px + w / 2, py + w / 2, cell - w, cell - w);
      }
    }

    function draw() {
      if (!S) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, S, S);
      var sh = shaker.offset();
      ctx.save();
      ctx.translate(sh.x, sh.y);
      if (bgCache) ctx.drawImage(bgCache, 0, 0, S, S);

      /* 마지막 수 */
      if (G.lastMove) {
        squareGlow(ctx, G.lastMove.f, 'rgba(62,231,255,.16)');
        squareGlow(ctx, G.lastMove.t, 'rgba(62,231,255,.24)');
        ctx.strokeStyle = 'rgba(140,240,255,.7)';
        ctx.lineWidth = Math.max(1.4, cell * 0.045);
        var a = cellXY(G.lastMove.f), b = cellXY(G.lastMove.t);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      /* 체크 경고 */
      if (G.pos && !G.over && ENGINE.inCheck(G.pos, G.pos.turn)) {
        var ks = ENGINE.kingSq(G.pos.b, G.pos.turn);
        if (ks >= 0) {
          var kxy = cellXY(ks);
          var pulse = 0.5 + 0.5 * Math.sin(perfNow() / 190);
          var kg = ctx.createRadialGradient(kxy.x, kxy.y, cell * 0.1, kxy.x, kxy.y, cell * 0.75);
          kg.addColorStop(0, 'rgba(255,70,110,' + (0.32 + pulse * 0.3) + ')');
          kg.addColorStop(1, 'rgba(255,70,110,0)');
          ctx.fillStyle = kg;
          ctx.fillRect(kxy.x - cell, kxy.y - cell, cell * 2, cell * 2);
          ctx.strokeStyle = 'rgba(255,90,125,' + (0.55 + pulse * 0.4) + ')';
          ctx.lineWidth = Math.max(2, cell * 0.06);
          var kf = ks % 8, kr = (ks / 8) | 0;
          ctx.strokeRect(pad + kf * cell + 2, pad + (7 - kr) * cell + 2, cell - 4, cell - 4);
        }
      }

      /* 선택 + 합법 수 */
      if (G.sel >= 0) {
        squareGlow(ctx, G.sel, 'rgba(62,231,255,.3)', 1, Math.max(1.6, cell * 0.05));
        for (var i = 0; i < G.legal.length; i++) {
          var m = G.legal[i], txy = cellXY(m.t);
          var isCap = !!m.c || m.fl === 'ep';
          if (isCap) {
            ctx.strokeStyle = '#ff5f7e';
            ctx.shadowColor = 'rgba(255,95,126,.9)';
            ctx.shadowBlur = cell * 0.24;
            ctx.lineWidth = Math.max(2, cell * 0.075);
            ctx.beginPath();
            ctx.arc(txy.x, txy.y, cell * 0.38, 0, TAU);
            ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.strokeStyle = 'rgba(255,160,180,.35)';
            ctx.lineWidth = Math.max(1, cell * 0.03);
            ctx.beginPath();
            ctx.arc(txy.x, txy.y, cell * 0.44, 0, TAU);
            ctx.stroke();
          } else {
            ctx.fillStyle = 'rgba(90,235,255,.82)';
            ctx.shadowColor = 'rgba(62,231,255,.95)';
            ctx.shadowBlur = cell * 0.22;
            ctx.beginPath();
            ctx.arc(txy.x, txy.y, cell * (m.fl === 'ck' || m.fl === 'cq' ? 0.2 : 0.13), 0, TAU);
            ctx.fill();
            ctx.shadowBlur = 0;
          }
        }
      }

      /* 커서 */
      if (G.cursorOn && G.cursor >= 0) {
        var cxy = cellXY(G.cursor);
        ctx.strokeStyle = 'rgba(255,209,102,.95)';
        ctx.lineWidth = Math.max(2, cell * 0.055);
        ctx.setLineDash([cell * 0.14, cell * 0.1]);
        ctx.strokeRect(cxy.x - cell / 2 + 2, cxy.y - cell / 2 + 2, cell - 4, cell - 4);
        ctx.setLineDash([]);
      }

      /* 기물 */
      if (G.pos) {
        for (var q = 0; q < 64; q++) {
          if (!G.pos.b[q]) continue;
          if (G.drag && G.drag.moved && G.drag.from === q) continue;
          drawPiece(ctx, G.pos.b[q], q, 1);
        }
      }

      /* 드래그 중 기물 */
      if (G.drag && G.drag.moved && G.pos && G.pos.b[G.drag.from]) {
        var dsp = pieceSprite(G.pos.b[G.drag.from], cell * 1.1);
        ctx.globalAlpha = 0.92;
        ctx.drawImage(dsp, G.drag.x - dsp.width / 2, G.drag.y - dsp.height / 2);
        ctx.globalAlpha = 1;
      }

      /* 힌트 화살표 */
      if (G.hint && G.hintT > 0) {
        drawArrow(ctx, G.hint.f, G.hint.t);
      }

      parts.draw(ctx);
      ctx.restore();

      if (G.flash > 0) {
        ctx.globalAlpha = Math.min(0.5, G.flash * 0.5);
        ctx.fillStyle = G.flashCol;
        rr(ctx, 0, 0, S, S, S * 0.035);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    function drawArrow(c, f, t) {
      var a = cellXY(f), b = cellXY(t);
      var pulse = 0.65 + 0.35 * Math.sin(perfNow() / 210);
      var ang = Math.atan2(b.y - a.y, b.x - a.x);
      var len = Math.hypot(b.x - a.x, b.y - a.y);
      var sx = a.x + Math.cos(ang) * cell * 0.22;
      var sy = a.y + Math.sin(ang) * cell * 0.22;
      var ex = b.x - Math.cos(ang) * cell * 0.26;
      var ey = b.y - Math.sin(ang) * cell * 0.26;
      c.save();
      c.strokeStyle = 'rgba(255,209,102,' + pulse + ')';
      c.fillStyle = 'rgba(255,209,102,' + pulse + ')';
      c.lineWidth = Math.max(3, cell * 0.11);
      c.lineCap = 'round';
      c.shadowColor = 'rgba(255,200,90,.95)';
      c.shadowBlur = cell * 0.4;
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(ex, ey);
      c.stroke();
      var hw = Math.max(4, cell * 0.17);
      c.beginPath();
      c.moveTo(ex + Math.cos(ang) * hw * 1.5, ey + Math.sin(ang) * hw * 1.5);
      c.lineTo(ex + Math.cos(ang + 2.5) * hw, ey + Math.sin(ang + 2.5) * hw);
      c.lineTo(ex + Math.cos(ang - 2.5) * hw, ey + Math.sin(ang - 2.5) * hw);
      c.closePath();
      c.fill();
      c.restore();
    }


    /* -------- 유틸 -------- */
    function perfNow() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
    function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
    function valueOf(list) {
      var v = 0;
      for (var i = 0; i < list.length; i++) v += VAL[list[i].toUpperCase()] || 0;
      return v;
    }
    function fmtClock(ms) {
      if (ms == null) return '';
      var s = Math.max(0, Math.ceil(ms / 1000));
      var m2 = Math.floor(s / 60);
      var ss = s % 60;
      return m2 + ':' + (ss < 10 ? '0' : '') + ss;
    }
    function typingTarget(el) {
      if (!el) return false;
      var tag = (el.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
      return !!el.isContentEditable;
    }

    /* -------- 신스 (포털 🔇 연동) -------- */
    function createSynth() {
      var actx = null, master = null, closed = false, noiseBuf = null;
      function muted() {
        try { if (window.GameLand && GameLand.state && GameLand.state.sound === false) return true; } catch (e) { }
        return false;
      }
      function ac() {
        if (closed || muted()) return null;
        try {
          if (!actx) {
            var AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            actx = new AC();
            master = actx.createGain();
            master.gain.value = 0.32;
            master.connect(actx.destination);
          }
          if (actx.state === 'suspended') { var pr = actx.resume(); if (pr && pr.catch) pr.catch(function () { }); }
          return actx;
        } catch (e) { actx = null; return null; }
      }
      function tone(o) {
        var c = ac(); if (!c) return;
        try {
          var t0 = c.currentTime + (o.delay || 0);
          var dur = o.dur || 0.12;
          var osc = c.createOscillator(), g = c.createGain();
          osc.type = o.type || 'sine';
          osc.frequency.setValueAtTime(Math.max(20, o.freq || 440), t0);
          if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
          var peak = (o.gain == null ? 0.15 : o.gain);
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
          osc.connect(g); g.connect(master);
          osc.start(t0); osc.stop(t0 + dur + 0.04);
        } catch (e) { }
      }
      function noise(o) {
        var c = ac(); if (!c) return;
        try {
          if (!noiseBuf) {
            var len = Math.floor(c.sampleRate * 0.5);
            noiseBuf = c.createBuffer(1, len, c.sampleRate);
            var d = noiseBuf.getChannelData(0);
            for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
          }
          var t0 = c.currentTime + (o.delay || 0);
          var src = c.createBufferSource();
          src.buffer = noiseBuf;
          var f = c.createBiquadFilter();
          f.type = o.filter || 'bandpass';
          f.frequency.setValueAtTime(o.freq || 1200, t0);
          if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(60, o.to), t0 + (o.dur || 0.14));
          f.Q.value = o.q == null ? 1 : o.q;
          var g = c.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(o.gain == null ? 0.2 : o.gain, t0 + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.14));
          src.connect(f); f.connect(g); g.connect(master);
          src.start(t0); src.stop(t0 + (o.dur || 0.14) + 0.03);
        } catch (e) { }
      }
      return {
        move: function () {
          noise({ freq: 620, to: 240, dur: 0.075, gain: 0.13, q: 1.5 });
          tone({ freq: 300, to: 214, dur: 0.09, type: 'triangle', gain: 0.09 });
        },
        capture: function () {
          noise({ freq: 1500, to: 320, dur: 0.16, gain: 0.2, q: 0.9 });
          tone({ freq: 190, to: 92, dur: 0.16, type: 'sine', gain: 0.16 });
          tone({ freq: 760, to: 420, dur: 0.07, type: 'square', gain: 0.05 });
        },
        castle: function () {
          tone({ freq: 320, to: 260, dur: 0.07, type: 'triangle', gain: 0.12 });
          tone({ freq: 420, to: 340, dur: 0.08, type: 'triangle', gain: 0.1, delay: 0.09 });
        },
        promote: function () {
          [660, 880, 1100, 1320].forEach(function (f, i) {
            tone({ freq: f, dur: 0.16, type: 'triangle', gain: 0.12, delay: i * 0.055 });
          });
        },
        check: function () {
          tone({ freq: 880, to: 700, dur: 0.11, type: 'square', gain: 0.08 });
          tone({ freq: 1180, to: 940, dur: 0.13, type: 'square', gain: 0.07, delay: 0.12 });
        },
        win: function () {
          [523, 659, 784, 1046, 1318].forEach(function (f, i) {
            tone({ freq: f, dur: 0.26, type: 'triangle', gain: 0.15, delay: i * 0.085 });
          });
        },
        lose: function () {
          [440, 392, 330, 262].forEach(function (f, i) {
            tone({ freq: f, dur: 0.28, type: 'sine', gain: 0.15, delay: i * 0.11 });
          });
        },
        draw: function () {
          [520, 520].forEach(function (f, i) {
            tone({ freq: f, dur: 0.2, type: 'sine', gain: 0.11, delay: i * 0.24 });
          });
        },
        tick: function () { tone({ freq: 1240, dur: 0.03, type: 'square', gain: 0.045 }); },
        ui: function () { tone({ freq: 620, to: 780, dur: 0.05, type: 'triangle', gain: 0.09 }); },
        illegal: function () { tone({ freq: 170, to: 130, dur: 0.1, type: 'sawtooth', gain: 0.07 }); },
        close: function () { closed = true; try { if (actx && actx.close) actx.close(); } catch (e) { } actx = null; }
      };
    }

    /* -------- 배너 -------- */
    function banner(t, s, dur) {
      elBannerT.textContent = t;
      elBannerS.textContent = s || '';
      elBannerS.style.display = s ? '' : 'none';
      elBanner.hidden = false;
      G.bannerT = (dur || 1500) / 1000;
    }

    /* -------- HUD -------- */
    function updateHud() {
      var aiTurn = G.mode === 'ai' && G.pos && G.pos.turn === G.aiColor;
      var turn = G.pos ? G.pos.turn : 'w';
      elModePill.textContent = G.mode === 'ai'
        ? ('🤖 AI · ' + (ENGINE.LEVELS[G.level] || ENGINE.LEVELS.normal).label)
        : '👥 2인 로컬';
      var tcTxt = G.tc === 'blitz' ? '⚡3+2' : (G.tc === 'rapid' ? '🔥5분' : '∞');
      elModePill.textContent += ' · ' + tcTxt;

      if (!G.pos) {
        elTurnTxt.textContent = '대기';
      } else if (G.over) {
        elTurnTxt.textContent = '대국 종료';
      } else if (G.mode === 'duo') {
        elTurnTxt.textContent = turn === 'w' ? '백 차례' : '흑 차례';
      } else if (turn === G.myColor) {
        elTurnTxt.textContent = '내 차례';
      } else {
        elTurnTxt.textContent = G.thinking ? 'AI 생각 중…' : 'AI 차례';
      }
      elTurnPill.classList.toggle('is-pink', turn === 'b');
      elTurnPill.classList.toggle('is-think', !!(G.thinking || (G.mode === 'ai' && aiTurn && !G.over)));
      elCheckPill.hidden = !(G.pos && !G.over && ENGINE.inCheck(G.pos, G.pos.turn));

      /* 스트립 */
      var bottomIsMine = G.mode === 'ai' && G.myColor === 'w';
      elNameBot.textContent = (G.mode === 'ai' ? (bottomIsMine ? '나' : 'AI') : '백') + ' · 시안';
      elNameTop.textContent = (G.mode === 'ai' ? (bottomIsMine ? 'AI' : '나') : '흑') + ' · 마젠타';
      elStripTop.classList.toggle('is-turn', !G.over && turn === 'b');
      elStripBot.classList.toggle('is-turn', !G.over && turn === 'w');

      var showClock = G.tc !== 'none';
      elClockTop.hidden = !showClock;
      elClockBot.hidden = !showClock;
      updateClocks();

      var advW = valueOf(G.captured.w) - valueOf(G.captured.b);
      elAdvBot.textContent = advW > 0 ? '+' + Math.round(advW / 100) : '';
      elAdvTop.textContent = advW < 0 ? '+' + Math.round(-advW / 100) : '';

      paintCaptured();
      renderMoves();

      /* 사이드 정보 */
      if (elInfoPills) {
        elInfoPills.innerHTML =
          '<span class="cs-pill">' + (G.mode === 'ai' ? ('AI · ' + (ENGINE.LEVELS[G.level] || {}).label) : '2인 로컬') + '</span>' +
          '<span class="cs-pill">' + tcTxt + '</span>' +
          '<span class="cs-pill">' + G.moveList.length + '수</span>' +
          (G.pos ? '<span class="cs-pill">합법 ' + (G.over ? 0 : ENGINE.genLegal(G.pos, G.pos.turn).length) + '</span>' : '');
      }

      var st;
      if (!G.pos) st = '대국을 시작해 보세요.';
      else if (G.over) st = '대국 종료 · ' + (G.reason || '');
      else if (G.thinking) st = 'AI가 최선의 수를 계산하고 있어요…';
      else if (ENGINE.inCheck(G.pos, G.pos.turn)) st = '⚠ 체크! 킹을 지켜야 해요.';
      else if (G.mode === 'duo') st = (turn === 'w' ? '백' : '흑') + ' 차례 · 기물을 탭해 합법 수를 확인하세요.';
      else st = turn === G.myColor ? '내 차례 · 기물을 탭해 합법 수를 확인하세요.' : 'AI가 두는 중입니다.';
      elStatus.textContent = st;
      if (elStatus2) elStatus2.textContent = st;

      elHintBtn.disabled = !G.pos || G.over || G.paused || G.thinking || (G.mode === 'ai' && turn === G.aiColor);
      elUndoBtn.disabled = !G.pos || G.paused || G.thinking || !G.hist.length;
      var pi = elPauseBtn.querySelector('i');
      if (pi) pi.textContent = G.paused ? '▶' : '⏸';
      var ps = elPauseBtn.querySelector('span');
      if (ps) ps.textContent = G.paused ? '계속' : '일시정지';
    }

    function updateClocks() {
      var showClock = G.tc !== 'none' && !!G.pos;
      [['w', elClockBot], ['b', elClockTop]].forEach(function (pair) {
        var el = pair[1];
        if (!showClock) { el.textContent = ''; return; }
        var v = G.clock[pair[0]] || 0;
        el.textContent = fmtClock(v);
        el.classList.toggle('is-low', v <= 20000 && !G.over);
      });
    }

    function paintCaptured() {
      paintCapCanvas(elCapsTop, G.captured.b);
      paintCapCanvas(elCapsBot, G.captured.w);
    }

    function paintCapCanvas(el, list) {
      if (!el) return;
      var size = 16, d = Math.min(2, window.devicePixelRatio || 1);
      var stepw = size * 0.78;
      var w = Math.max(6, list.length * stepw + 3);
      var h = size + 6;
      el.width = Math.round(w * d);
      el.height = Math.round(h * d);
      el.style.width = w + 'px';
      el.style.height = h + 'px';
      var x = el.getContext('2d');
      x.setTransform(d, 0, 0, d, 0, 0);
      x.clearRect(0, 0, w, h);
      for (var i = 0; i < list.length; i++) {
        var sp = pieceSprite(list[i], size);
        x.drawImage(sp, 1.5 + i * stepw + stepw / 2 - sp.width / 2, (h - sp.height) / 2);
      }
    }

    function renderMoves() {
      if (!elMoveList) return;
      var html = '';
      for (var i = 0; i < G.moveList.length; i += 2) {
        var a = G.moveList[i] || '';
        var b = G.moveList[i + 1] || '';
        html += '<li><span class="cs-mv-n">' + (i / 2 + 1) + '.</span>' +
          '<b class="' + (/[+#]$/.test(a) ? 'is-check' : '') + '">' + a + '</b>' +
          '<b class="' + (/[+#]$/.test(b) ? 'is-check' : '') + '">' + b + '</b></li>';
      }
      elMoveList.innerHTML = html;
      elMoveList.scrollTop = elMoveList.scrollHeight;
      elMoveCount.textContent = G.moveList.length + '수';
      if (elMoveList2) {
        var mhtml = '';
        var totalPairs = Math.ceil(G.moveList.length / 2);
        for (var pi = 0; pi < totalPairs; pi++) {
          var ma = G.moveList[pi * 2] || '';
          var mb = G.moveList[pi * 2 + 1] || '';
          mhtml += '<span class="cs-mvp' + (pi === totalPairs - 1 ? ' is-last' : '') + '"><i>' + (pi + 1) + '.</i>' +
            '<b class="' + (/[+#]$/.test(ma) ? 'is-check' : '') + '">' + ma + '</b>' +
            (mb ? '<b class="' + (/[+#]$/.test(mb) ? 'is-check' : '') + '">' + mb + '</b>' : '') + '</span>';
        }
        elMoveList2.innerHTML = mhtml || '<span class="cs-empty">첫 수를 두면 기보가 쌓여요</span>';
        elMoveList2.scrollTop = elMoveList2.scrollHeight;
        if (elMoveCount2) elMoveCount2.textContent = G.moveList.length + '수';
      }

      var tail = G.moveList.slice(-8);
      var tk = '';
      var start = Math.max(0, G.moveList.length - tail.length);
      for (var j = 0; j < tail.length; j++) {
        var idx = start + j;
        if (idx % 2 === 0) tk += '<span>' + (idx / 2 + 1) + '.</span> ';
        tk += '<b class="' + (idx === G.moveList.length - 1 ? 'cs-tk-last' : '') + '">' + tail[j] + '</b> ';
      }
      if (!tk) tk = '<span>기보가 여기에 표시돼요</span>';
      elTicker.innerHTML = tk;
    }

    /* -------- 선택/이동 -------- */
    function select(sq) {
      var pc = G.pos.b[sq];
      if (!pc || colorOf(pc) !== G.pos.turn) { clearSel(); return; }
      G.sel = sq;
      G.legal = ENGINE.legalFrom(G.pos, sq);
      G.cursor = sq;
      draw();
      SND.ui();
    }
    function clearSel() {
      G.sel = -1; G.legal = [];
      draw();
    }

    function tryMove(f, t, promo) {
      if (!G.pos) return false;
      var legal = ENGINE.genLegal(G.pos, G.pos.turn);
      var cands = [];
      for (var i = 0; i < legal.length; i++) {
        if (legal[i].f === f && legal[i].t === t) cands.push(legal[i]);
      }
      if (!cands.length) return false;
      if (cands.length > 1 && !promo) {
        showPromo(cands, t);
        return true;
      }
      var pick = cands[0];
      if (promo) {
        for (var j = 0; j < cands.length; j++) {
          if (cands[j].pr && cands[j].pr.toUpperCase() === String(promo).toUpperCase()) pick = cands[j];
        }
      }
      applyMove(pick);
      return true;
    }

    function showPromo(cands, to) {
      G.promo = { cands: cands, to: to };
      var isW = colorOf(cands[0].p) === 'w';
      var list = ['Q', 'R', 'B', 'N'];
      elPromoRow.innerHTML = '';
      var d = Math.min(2, window.devicePixelRatio || 1);
      for (var i = 0; i < 4; i++) {
        var pc = isW ? list[i] : list[i].toLowerCase();
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-p', list[i]);
        btn.setAttribute('aria-label', list[i]);
        var c2 = document.createElement('canvas');
        c2.width = Math.round(52 * d); c2.height = Math.round(52 * d);
        c2.style.width = '52px'; c2.style.height = '52px';
        btn.appendChild(c2);
        elPromoRow.appendChild(btn);
        var x = c2.getContext('2d');
        x.setTransform(d, 0, 0, d, 0, 0);
        var sp = pieceSprite(pc, 40);
        x.drawImage(sp, 26 - sp.width / 2, 26 - sp.height / 2);
      }
      elPromo.hidden = false;
      SND.ui();
    }

    function closePromo() {
      elPromo.hidden = true;
      G.promo = null;
      draw();
    }

    elPromoRow.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!btn || !G.promo) return;
      var p = btn.getAttribute('data-p');
      var cands = G.promo.cands;
      var mv = null;
      for (var i = 0; i < cands.length; i++) if (cands[i].pr && cands[i].pr.toUpperCase() === p) mv = cands[i];
      closePromo();
      if (mv) applyMove(mv);
    });

    /* -------- 한 수 두기 -------- */
    function addCap(color, pc, sq) {
      G.captured[color].push(pc);
    }

    function snapshot() {
      return {
        moveList: G.moveList.slice(),
        captured: { w: G.captured.w.slice(), b: G.captured.b.slice() },
        lastMove: G.lastMove,
        clock: { w: G.clock.w, b: G.clock.b },
        clockRun: G.clockRun
      };
    }

    function sanOf(pos, m) {
      var t = m.p.toUpperCase();
      var cap = !!m.c || m.fl === 'ep';
      var out;
      if (m.fl === 'ck') out = 'O-O';
      else if (m.fl === 'cq') out = 'O-O-O';
      else if (t === 'P') {
        out = (cap ? FILES.charAt(m.f % 8) + 'x' : '') + ENGINE.sqName(m.t);
        if (m.pr) out += '=' + m.pr.toUpperCase();
      } else {
        out = t;
        var all = ENGINE.genLegal(pos, pos.turn), same = [], i;
        for (i = 0; i < all.length; i++) {
          var o = all[i];
          if (o.t === m.t && o.f !== m.f && o.p.toUpperCase() === t) same.push(o);
        }
        if (same.length) {
          var sameFile = false, sameRank = false;
          for (i = 0; i < same.length; i++) {
            if (same[i].f % 8 === m.f % 8) sameFile = true;
            if (((same[i].f / 8) | 0) === ((m.f / 8) | 0)) sameRank = true;
          }
          if (!sameFile) out += FILES.charAt(m.f % 8);
          else if (!sameRank) out += String(((m.f / 8) | 0) + 1);
          else out += ENGINE.sqName(m.f);
        }
        if (cap) out += 'x';
        out += ENGINE.sqName(m.t);
      }
      var undo = ENGINE.makeMove(pos, m);
      var opp = pos.turn;
      var checked = ENGINE.inCheck(pos, opp);
      var anyMove = ENGINE.genLegal(pos, opp).length > 0;
      ENGINE.unmakeMove(pos, m, undo);
      if (checked) out += anyMove ? '+' : '#';
      return out;
    }

    function applyMove(m, opts) {
      if (!G.pos || G.over) return false;
      opts = opts || {};
      var mover = G.pos.turn;
      var snap = snapshot();
      var san = sanOf(G.pos, m);
      var undo = ENGINE.makeMove(G.pos, m);
      G.hist.push({ m: m, undo: undo, snap: snap, san: san });
      G.lastMove = { f: m.f, t: m.t };
      G.keys.push(ENGINE.posKey(G.pos));
      G.moveList.push(san);

      if (m.fl === 'ep') addCap(mover, mover === 'w' ? 'p' : 'P', m.t + (mover === 'w' ? -8 : 8));
      else if (m.c) addCap(mover, m.c, m.t);

      if (G.tc !== 'none') {
        G.clock[mover] += G.inc;
        G.clockRun = true;
      }
      G.sel = -1; G.legal = []; G.hint = null; G.hintT = 0; G.cursor = m.t; G.cursorOn = false;

      var txy = cellXY(m.t);
      if (m.c || m.fl === 'ep') {
        SND.capture();
        shaker.add(Math.min(9, cell * 0.22), 0.2);
        spawnSparks(txy.x, txy.y, 16, ['#ff5f7e', '#ffd166', '#ffe9fb']);
      } else if (m.fl === 'ck' || m.fl === 'cq') {
        SND.castle();
        spawnSparks(txy.x, txy.y, 10, ['#3ee7ff', '#ffd166']);
      } else if (m.pr) {
        SND.promote();
        G.flash = 0.55; G.flashCol = '#ffd166';
        spawnSparks(txy.x, txy.y, 18, ['#ffd166', '#fff3c4', '#3ee7ff']);
      } else {
        SND.move();
        spawnSparks(txy.x, txy.y, 5, ['#9fe8ff']);
      }

      updateHud();
      draw();

      var st = gameStatus();
      if (st.over) {
        endGame(st);
        return true;
      }
      if (ENGINE.inCheck(G.pos, G.pos.turn)) {
        SND.check();
        banner('체크!', ENGINE.sqName(ENGINE.kingSq(G.pos.b, G.pos.turn)).toUpperCase() + ' 킹 위협', 1400);
        G.flash = 0.3; G.flashCol = '#ff5f7e';
      }
      if (G.mode === 'ai' && G.pos.turn === G.aiColor) scheduleAI();
      return true;
    }

    function spawnSparks(x, y, n, colors) {
      for (var i = 0; i < n; i++) {
        if (!parts.list || parts.list.length > 160) break;
        var a = Math.random() * TAU;
        var sp = perfNow() % 1;
        parts.list.push({
          x: x, y: y,
          vx: Math.cos(a) * (40 + Math.random() * 210),
          vy: Math.sin(a) * (40 + Math.random() * 210) - 40,
          grav: 420, drag: 0.94,
          life: 0, ttl: 0.32 + Math.random() * 0.5,
          size: Math.max(1, cell * (0.03 + Math.random() * 0.05)),
          color: colors[(Math.random() * colors.length) | 0],
          shape: Math.random() < 0.4 ? 'spark' : 'dot',
          rot: 0, spin: 0
        });
      }
    }

    /* -------- 상태 판정 -------- */
    function gameStatus() {
      var pos = G.pos, side = pos.turn;
      var moves = ENGINE.genLegal(pos, side);
      if (!moves.length) {
        if (ENGINE.inCheck(pos, side)) {
          return { over: true, winnerColor: side === 'w' ? 'b' : 'w', reason: '체크메이트' };
        }
        return { over: true, winnerColor: null, reason: '스테일메이트' };
      }
      if (pos.half >= 100) return { over: true, winnerColor: null, reason: '50수 규칙' };
      var key = ENGINE.posKey(pos);
      var cnt = 0;
      for (var i = 0; i < G.keys.length; i++) if (G.keys[i] === key) cnt++;
      if (cnt >= 3) return { over: true, winnerColor: null, reason: '3회 동형' };
      if (ENGINE.insufficientMaterial(pos)) return { over: true, winnerColor: null, reason: '기물 부족' };
      return { over: false };
    }

    function onTimeout(side) {
      if (G.over) return;
      var other = side === 'w' ? 'b' : 'w';
      if (ENGINE.insufficientMaterial(G.pos)) {
        endGame({ over: true, winnerColor: null, reason: '시간 종료(기물 부족)' });
      } else {
        endGame({ over: true, winnerColor: other, reason: '시간 종료' });
      }
    }

    function endGame(st) {
      if (G.over) return;
      G.over = true; G.phase = 'over';
      G.winnerColor = st.winnerColor == null ? null : st.winnerColor;
      G.reason = st.reason || '';
      G.clockRun = false;
      G.thinking = false;
      if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      G.sel = -1; G.legal = []; G.hint = null; G.promo = null;
      elPromo.hidden = true;

      var iWin = G.winnerColor && (G.mode === 'duo' || G.winnerColor === G.myColor);
      if (G.winnerColor === null) {
        SND.draw();
      } else if (iWin) {
        SND.win();
        shaker.add(10, 0.45);
        G.flash = 0.9; G.flashCol = '#ffd166';
      } else {
        SND.lose();
        shaker.add(7, 0.32);
        G.flash = 0.5; G.flashCol = '#ff5f7e';
      }
      if (st.reason === '체크메이트') {
        var ks = ENGINE.kingSq(G.pos.b, G.pos.turn);
        if (ks >= 0) {
          var xy = cellXY(ks);
          spawnSparks(xy.x, xy.y, 30, ['#ffd166', '#ff5f7e', '#fff3c4']);
        }
        banner('체크메이트!', '대국 종료', 2400);
      } else {
        banner(G.winnerColor === null ? '무승부' : '대국 종료', G.reason, 2200);
      }

      award();
      updateHud();
      draw();
      showResult();
    }

    function award() {
      if (G.awarded) return;
      G.awarded = true;
      var base = G.mode === 'ai' ? (ENGINE.LEVELS[G.level] || ENGINE.LEVELS.normal).base : 620;
      var win = G.winnerColor == null ? 0.45
        : (G.mode === 'ai' ? (G.winnerColor === G.myColor ? 1 : 0.16) : 1);
      var capW = valueOf(G.captured.w), capB = valueOf(G.captured.b);
      var mine = G.mode === 'ai' ? G.captured[G.myColor] : (G.winnerColor === 'b' ? G.captured.b : G.captured.w);
      var matGain = G.mode === 'ai' ? (G.myColor === 'w' ? capW - capB : capB - capW) : Math.abs(capW - capB);
      var moves = G.moveList.length;
      var timeLeft = 0;
      if (G.tc !== 'none' && G.pos) {
        var cl = G.mode === 'ai' ? G.clock[G.myColor] : Math.max(G.clock.w, G.clock.b);
        timeLeft = Math.max(0, Math.min(120, Math.round((cl || 0) / 1000)));
      }
      var score = Math.round(base * win)
        + Math.max(0, Math.min(260, Math.round(matGain * 0.25)))
        + Math.min(120, moves * 2)
        + (win === 1 ? timeLeft : 0);
      if (G.tc === 'blitz') score = Math.round(score * 1.15);
      else if (G.tc === 'rapid') score = Math.round(score * 1.08);
      if (score < 20) score = 20;
      G.score = score;
      G.newBest = api.setBest ? !!api.setBest(score) : false;

      var capsCount = mine ? mine.length : 0;
      G.capCount = capsCount;
      var coins = clamp(Math.round(score / 100) + capsCount, 1, 40);
      G.coin = coins;
      if (api.addCoins) api.addCoins(coins, '네온 스피드 체스 점수');

      if (G.winnerColor === null) store.draws++;
      else if (G.mode === 'ai') { if (G.winnerColor === G.myColor) store.wins++; else store.losses++; }
      else store.wins++;
      store.games++;
      if (score > store.best) store.best = score;
      saveStore();
    }

    function showResult() {
      var duo = G.mode === 'duo';
      var emoji, title;
      if (G.winnerColor === null) { emoji = '🤝'; title = '무승부'; }
      else if (duo) { emoji = '🏆'; title = (G.winnerColor === 'w' ? '백' : '흑') + ' 승리!'; }
      else if (G.winnerColor === G.myColor) { emoji = '🏆'; title = '승리!'; }
      else { emoji = '💥'; title = '패배'; }
      elOverEmoji.textContent = emoji;
      elOverTitle.textContent = title;
      elOverSub.textContent = (G.reason ? G.reason + ' · ' : '') + G.moveList.length + '수' + (G.newBest ? ' · 🎉 신기록!' : '');
      elOverScore.textContent = G.score;
      elOverMoves.textContent = G.moveList.length;
      elOverCaps.textContent = G.capCount || 0;
      elOverReward.textContent = '🪙 +' + G.coin + ' 코인 · 최고 ' + store.best + '점';
      elOver.hidden = false;
    }

    /* -------- AI -------- */
    var aiTimer = null;
    function scheduleAI() {
      if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      if (!G.pos || G.over || G.paused) return;
      if (G.mode !== 'ai' || G.pos.turn !== G.aiColor) return;
      G.thinking = true;
      updateHud();
      aiTimer = setTimeout(function () {
        aiTimer = null;
        if (!alive) return;
        if (G.over || G.paused) { G.thinking = false; updateHud(); return; }
        var res = null;
        try { res = ENGINE.bestMove(G.pos, G.level); } catch (e) { res = null; }
        G.thinking = false;
        if (!res || !res.move) { updateHud(); return; }
        G.aiDepth = res.depth; G.aiNodes = res.nodes;
        var legal = ENGINE.genLegal(G.pos, G.pos.turn);
        var pick = null;
        for (var i = 0; i < legal.length; i++) {
          if (legal[i].f === res.move.f && legal[i].t === res.move.t &&
              (legal[i].pr || null) === (res.move.pr || null)) pick = legal[i];
        }
        if (!pick && legal.length) pick = legal[0];
        if (pick) applyMove(pick, { ai: true });
        else updateHud();
      }, 200 + Math.random() * 160);
    }

    function aiNow() {
      if (!G.pos || G.over || G.mode !== 'ai' || G.pos.turn !== G.aiColor) return false;
      if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      var res = ENGINE.bestMove(G.pos, G.level);
      G.thinking = false;
      if (!res || !res.move) return false;
      var legal = ENGINE.genLegal(G.pos, G.pos.turn), pick = null;
      for (var i = 0; i < legal.length; i++) {
        if (legal[i].f === res.move.f && legal[i].t === res.move.t) pick = legal[i];
      }
      if (!pick && legal.length) pick = legal[0];
      if (!pick) return false;
      applyMove(pick, { ai: true });
      return true;
    }

    /* -------- 힌트 / 무르기 / 일시정지 -------- */
    function doHint() {
      if (!G.pos || G.over || G.paused || G.thinking) return null;
      if (G.mode === 'ai' && G.pos.turn === G.aiColor) return null;
      var res = ENGINE.rootSearch(G.pos, 3, 450, 0);
      if (!res.best) return null;
      G.hint = res.best;
      G.hintT = 5;
      banner('힌트', sanOf(G.pos, res.best) + ' · 화살표 방향', 1600);
      SND.ui();
      draw();
      return res.best;
    }

    function doUndo() {
      if (!G.pos || G.paused || G.thinking || !G.hist.length) return;
      if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      var n = 1;
      if (G.mode === 'ai') n = (G.pos.turn === G.myColor) ? Math.min(2, G.hist.length) : 1;
      else n = 1;
      for (var i = 0; i < n; i++) undoOne();
      G.over = false; G.phase = 'play'; G.winnerColor = null; G.reason = '';
      G.awarded = false; G.thinking = false;
      elOver.hidden = true;
      banner('무르기', n + '수 되돌림', 1100);
      SND.ui();
      updateHud();
      draw();
      if (G.mode === 'ai' && G.pos.turn === G.aiColor) scheduleAI();
    }

    function undoOne() {
      var rec = G.hist.pop();
      if (!rec) return;
      ENGINE.unmakeMove(G.pos, rec.m, rec.undo);
      G.keys.pop();
      G.moveList = rec.snap.moveList;
      G.captured = { w: rec.snap.captured.w.slice(), b: rec.snap.captured.b.slice() };
      G.lastMove = rec.snap.lastMove;
      G.clock = { w: rec.snap.clock.w, b: rec.snap.clock.b };
      G.clockRun = rec.snap.clockRun;
      G.sel = -1; G.legal = []; G.hint = null;
    }

    function setPaused(on) {
      if (!G.pos) return;
      on = !!on;
      if (on === G.paused) return;
      G.paused = on;
      if (on) {
        if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
        G.thinking = false;
        elPause.hidden = false;
        elPauseSub.textContent = G.tc === 'none' ? '시계는 무제한이에요' : '시계가 멈췄어요';
      } else {
        elPause.hidden = true;
        if (!G.over && G.mode === 'ai' && G.pos.turn === G.aiColor) scheduleAI();
      }
      lastT = 0;
      updateHud();
      draw();
    }

    /* -------- 대국 시작 -------- */
    function tcBase() {
      return G.tc === 'blitz' ? 180000 : (G.tc === 'rapid' ? 300000 : 0);
    }

    function startGame() {
      if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      G.pos = ENGINE.posFromFen(ENGINE.START_FEN);
      G.keys = [ENGINE.posKey(G.pos)];
      G.hist = []; G.moveList = [];
      G.captured = { w: [], b: [] };
      G.lastMove = null; G.sel = -1; G.legal = []; G.hint = null; G.hintT = 0;
      G.over = false; G.phase = 'play'; G.winnerColor = null; G.reason = '';
      G.paused = false; G.thinking = false; G.promo = null;
      G.aiColor = G.mode === 'ai' ? (G.myColor === 'w' ? 'b' : 'w') : 'b';
      G.inc = G.tc === 'blitz' ? 2000 : 0;
      G.clock = { w: tcBase(), b: tcBase() };
      G.clockRun = false; G.lastTickSec = 0;
      G.score = 0; G.coin = 0; G.capCount = 0; G.awarded = false; G.newBest = false;
      G.started = true; G.cursorOn = false; G.cursor = G.myColor === 'w' ? 12 : 52;
      G.flash = 0;
      elStart.hidden = true;
      elOver.hidden = true;
      elPause.hidden = true;
      elPromo.hidden = true;
      if (api.addPlay) api.addPlay();
      updateHud();
      layout();
      banner(G.mode === 'ai' ? ((ENGINE.LEVELS[G.level] || {}).label + ' AI 대전') : '2인 로컬 대전',
        G.tc === 'blitz' ? '블리츠 3분 +2초' : (G.tc === 'rapid' ? '래피드 5분' : '시간 무제한'), 1050);
      if (G.mode === 'ai' && G.pos.turn === G.aiColor) scheduleAI();
    }

    /* -------- 설정 UI -------- */
    function syncSettings() {
      for (var i = 0; i < segs.length; i++) {
        var seg = segs[i];
        var k = seg.getAttribute('data-seg');
        var v = k === 'mode' ? G.mode : (k === 'level' ? G.level : (k === 'tc' ? G.tc : G.myColor));
        var btns = seg.querySelectorAll('button');
        for (var j = 0; j < btns.length; j++) {
          btns[j].classList.toggle('is-on', btns[j].getAttribute('data-val') === v);
        }
      }
      elLevelRow.hidden = G.mode !== 'ai';
      elColorRow.hidden = G.mode !== 'ai';
      refreshStartInfo();
    }

    function refreshStartInfo() {
      elStartBest.textContent = store.best + '점';
      elStartRec.textContent = store.wins + '승 ' + store.losses + '패 ' + store.draws + '무 · ' + store.games + '국';
    }

    function showStart(inGame) {
      syncSettings();
      elStart.hidden = false;
      elOver.hidden = true;
      elPause.hidden = true;
      startBack.style.display = inGame ? 'block' : 'none';
      if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      G.thinking = false;
      G.paused = true;
      updateHud();
    }

    var startBack = document.createElement('button');
    startBack.type = 'button';
    startBack.id = 'csStartBack';
    startBack.textContent = '← 대국으로 돌아가기';
    startBack.style.cssText = 'display:block;width:100%;margin-top:6px;padding:7px;background:none;border:0;color:#7fa0c4;font:800 9.5px/1 ' + FONT + ';cursor:pointer';
    startBack.style.display = 'none';
    elStart.querySelector('.cs-startcard').appendChild(startBack);


    /* ============================================================
       조작 · 이벤트
       ============================================================ */
    function canvasXY(e) {
      var r = cv.getBoundingClientRect();
      var w = r.width || S, h = r.height || S;
      return { x: (e.clientX - r.left) * (S / w), y: (e.clientY - r.top) * (S / h) };
    }

    function playableTurn() {
      if (!G.pos || G.over || G.paused) return false;
      if (G.mode === 'ai' && G.pos.turn === G.aiColor) return false;
      if (G.thinking) return false;
      return true;
    }

    function onDown(e) {
      if (!playableTurn() || !elPromo.hidden) return;
      e.preventDefault();
      var p = canvasXY(e);
      var sq = hitTest(p.x, p.y);
      if (sq < 0) return;
      var pc = G.pos.b[sq];
      if (G.sel >= 0 && G.sel !== sq) {
        if (tryMove(G.sel, sq)) return;
      }
      if (pc && colorOf(pc) === G.pos.turn) {
        select(sq);
        G.drag = { from: sq, x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false, id: e.pointerId };
        try { cv.setPointerCapture(e.pointerId); } catch (err) { }
        return;
      }
      if (G.sel >= 0) clearSel();
    }

    function onMoveP(e) {
      if (!G.drag) return;
      var p = canvasXY(e);
      G.drag.x = p.x; G.drag.y = p.y;
      var d = Math.sqrt(Math.pow(p.x - G.drag.sx, 2) + Math.pow(p.y - G.drag.sy, 2));
      if (d > Math.max(5, cell * 0.12)) G.drag.moved = true;
      draw();
    }

    function onUp(e) {
      if (!G.drag) return;
      var drag = G.drag;
      G.drag = null;
      var p = canvasXY(e);
      var sq = hitTest(p.x, p.y);
      if (drag.moved && sq >= 0 && sq !== drag.from) {
        if (tryMove(drag.from, sq)) { G.cursorOn = false; return; }
        draw();
        return;
      }
      draw();
    }

    function onCancel() {
      if (G.drag) { G.drag = null; draw(); }
    }

    function moveCursor(k) {
      var f = G.cursor % 8, r = (G.cursor / 8) | 0;
      if (k === 'ArrowLeft') f = clamp(f - 1, 0, 7);
      else if (k === 'ArrowRight') f = clamp(f + 1, 0, 7);
      else if (k === 'ArrowUp') r = clamp(r + 1, 0, 7);
      else if (k === 'ArrowDown') r = clamp(r - 1, 0, 7);
      G.cursor = r * 8 + f;
      var pc = G.pos ? G.pos.b[G.cursor] : null;
      if (pc && G.pos && colorOf(pc) === G.pos.turn) {
        G.sel = G.cursor;
        G.legal = ENGINE.legalFrom(G.pos, G.cursor);
      } else {
        G.sel = -1; G.legal = [];
      }
    }

    function onKeyDown(e) {
      if (typingTarget(e.target)) return;
      var k = e.key;
      if (!elStart.hidden) return;
      if (k === 'Escape') {
        if (!elPromo.hidden) { closePromo(); e.preventDefault(); return; }
        if (!elOver.hidden) return;
        if (G.pos) { setPaused(!G.paused); e.preventDefault(); }
        return;
      }
      if (!elPromo.hidden || !elOver.hidden) return;
      if (!G.pos || G.over) return;
      if (k === 'p' || k === 'P') { setPaused(!G.paused); e.preventDefault(); return; }
      if (G.paused) return;
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
        e.preventDefault();
        if (!G.cursorOn) {
          G.cursorOn = true;
          G.cursor = G.pos.turn === 'w' ? 12 : 52;
        } else moveCursor(k);
        draw();
        return;
      }
      if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
        e.preventDefault();
        if (!playableTurn()) return;
        if (!G.cursorOn) { G.cursorOn = true; G.cursor = G.pos.b[G.cursor] ? G.cursor : (G.pos.turn === 'w' ? 12 : 52); draw(); return; }
        if (G.sel >= 0 && G.sel !== G.cursor) {
          if (tryMove(G.sel, G.cursor)) return;
        }
        var pc = G.pos.b[G.cursor];
        if (pc && colorOf(pc) === G.pos.turn) select(G.cursor);
        else clearSel();
        return;
      }
      if (k === 'h' || k === 'H') { e.preventDefault(); doHint(); return; }
      if (k === 'u' || k === 'U') { e.preventDefault(); doUndo(); return; }
    }

    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMoveP);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onCancel);
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('keydown', onKeyDown);

    /* -------- 버튼 -------- */
    function onHintBtn(e) { e.preventDefault(); doHint(); }
    function onUndoBtn(e) { e.preventDefault(); doUndo(); }
    function onNewBtn(e) { e.preventDefault(); SND.ui(); showStart(!elStart.hidden ? false : (G.started && !G.over)); }
    function onPauseBtn(e) {
      e.preventDefault(); SND.ui();
      if (!G.pos) { showStart(false); return; }
      if (G.over) { showStart(false); return; }
      setPaused(!G.paused);
    }
    function onSoundBtn(e) {
      e.preventDefault();
      try {
        var land = window.GameLand;
        if (land && land.state) {
          land.state.sound = !land.state.sound;
          if (land.save) land.save();
          var on = land.state.sound;
          var ico1 = document.getElementById('glStageSoundIco');
          if (ico1) ico1.textContent = on ? '🔊' : '🔇';
          var ico0 = document.getElementById('glSoundIco');
          if (ico0) ico0.textContent = on ? '🔊' : '🔇';
          var b1 = document.getElementById('glStageSoundBtn');
          if (b1) b1.classList.toggle('is-off', !on);
          var b0 = document.getElementById('glSoundBtn');
          if (b0) b0.classList.toggle('is-off', !on);
          if (on) SND.ui();
          updateHud();
        }
      } catch (err) { }
    }
    function onStartBtn(e) { e.preventDefault(); SND.ui(); startGame(); }
    function onStartBack(e) {
      e.preventDefault();
      elStart.hidden = true;
      G.paused = false;
      updateHud();
      draw();
      if (G.pos && !G.over && G.mode === 'ai' && G.pos.turn === G.aiColor && !G.thinking) scheduleAI();
    }
    function onResume(e) { e.preventDefault(); SND.ui(); setPaused(false); }
    function onPauseNew(e) { e.preventDefault(); SND.ui(); showStart(true); }
    function onPauseSet(e) { e.preventDefault(); SND.ui(); showStart(true); }
    function onPauseHome(e) { e.preventDefault(); backToPortal(); }
    function onAgain(e) { e.preventDefault(); SND.ui(); startGame(); }
    function onOverSet(e) { e.preventDefault(); SND.ui(); showStart(false); }
    function onOverHome(e) { e.preventDefault(); backToPortal(); }

    function backToPortal() {
      try { if (api.back) api.back(); else location.hash = '#/'; } catch (e) { }
    }

    elHintBtn.addEventListener('click', onHintBtn);
    elUndoBtn.addEventListener('click', onUndoBtn);
    elNewBtn.addEventListener('click', onNewBtn);
    elPauseBtn.addEventListener('click', onPauseBtn);
    elStartBtn.addEventListener('click', onStartBtn);
    startBack.addEventListener('click', onStartBack);
    wrap.querySelector('#csResumeBtn').addEventListener('click', onResume);
    wrap.querySelector('#csPauseNewBtn').addEventListener('click', onPauseNew);
    wrap.querySelector('#csPauseSetBtn').addEventListener('click', onPauseSet);
    wrap.querySelector('#csPauseHomeBtn').addEventListener('click', onPauseHome);
    wrap.querySelector('#csAgainBtn').addEventListener('click', onAgain);
    wrap.querySelector('#csOverSetBtn').addEventListener('click', onOverSet);
    wrap.querySelector('#csOverHomeBtn').addEventListener('click', onOverHome);

    function onSegClick(e) {
      var btn = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!btn) return;
      var seg = btn.parentNode;
      var k = seg.getAttribute('data-seg');
      var v = btn.getAttribute('data-val');
      if (!k || !v) return;
      if (k === 'mode') G.mode = v;
      else if (k === 'level') G.level = v;
      else if (k === 'tc') G.tc = v;
      else if (k === 'color') G.myColor = v;
      SND.ui();
      syncSettings();
    }
    for (var si = 0; si < segs.length; si++) segs[si].addEventListener('click', onSegClick);

    /* -------- 루프 -------- */
    var raf = 0, lastT = 0, clockAc = 0, destroyed = false;

    function step(dt) {
      shaker.update(dt);
      if (G.clockRun && !G.paused && !G.over && G.tc !== 'none' && G.pos) {
        var side = G.pos.turn;
        G.clock[side] -= dt * 1000;
        if (G.clock[side] <= 0) {
          G.clock[side] = 0;
          onTimeout(side);
        } else {
          var sec = Math.ceil(G.clock[side] / 1000);
          if (sec <= 10 && sec !== G.lastTickSec) { G.lastTickSec = sec; if (sec > 0) SND.tick(); }
          else if (sec > 10) G.lastTickSec = 0;
        }
      }
      if (G.hintT > 0) {
        G.hintT -= dt;
        if (G.hintT <= 0) G.hint = null;
      }
      if (G.bannerT > 0) {
        G.bannerT -= dt;
        if (G.bannerT <= 0) elBanner.hidden = true;
      }
      if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 2.4);
      parts.update(dt);
      clockAc += dt;
      if (clockAc > 0.12) { clockAc = 0; updateClocks(); }
    }

    function loop(ts) {
      if (destroyed) return;
      raf = requestAnimationFrame(loop);
      var now = typeof ts === 'number' ? ts : perfNow();
      var dt = lastT ? (now - lastT) / 1000 : 0.016;
      lastT = now;
      if (!isFinite(dt) || dt < 0) dt = 0;
      if (dt > 0.08) dt = 0.08;
      step(dt);
      draw();
    }

    /* -------- 리사이즈 -------- */
    var ro = null;
    try {
      if (window.ResizeObserver) {
        ro = new ResizeObserver(function () { layout(); });
        ro.observe(elBox);
      }
    } catch (e) { ro = null; }
    function onResize() { layout(); }
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);

    /* -------- 시작 -------- */
    syncSettings();
    updateHud();
    layout();
    raf = requestAnimationFrame(loop);

    /* -------- 정리 -------- */
    return {
      destroy: function () {
        destroyed = true;
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
        if (ro) { try { ro.disconnect(); } catch (e) { } }
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('orientationchange', onResize);
        cv.removeEventListener('pointerdown', onDown);
        cv.removeEventListener('pointermove', onMoveP);
        cv.removeEventListener('pointerup', onUp);
        cv.removeEventListener('pointercancel', onCancel);
        elHintBtn.removeEventListener('click', onHintBtn);
        elUndoBtn.removeEventListener('click', onUndoBtn);
        elNewBtn.removeEventListener('click', onNewBtn);
        elPauseBtn.removeEventListener('click', onPauseBtn);
        elStartBtn.removeEventListener('click', onStartBtn);
        for (var i = 0; i < segs.length; i++) segs[i].removeEventListener('click', onSegClick);
        parts.clear();
        G.hist.length = 0;
        SND.close();
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
      pause: function (on) { setPaused(!!on); },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          var box = cv.getBoundingClientRect();
          return {
            phase: G.phase, mode: G.mode, level: G.level, tc: G.tc, myColor: G.myColor,
            turn: G.pos ? G.pos.turn : null, over: G.over,
            winner: G.winnerColor, reason: G.reason,
            thinking: G.thinking, paused: G.paused, sel: G.sel,
            moves: G.moveList.slice(), histLen: G.hist.length,
            clock: { w: Math.round(G.clock.w), b: Math.round(G.clock.b) },
            clockRun: G.clockRun, inc: G.inc,
            captured: { w: G.captured.w.slice(), b: G.captured.b.slice() },
            legal: (G.pos && !G.over) ? ENGINE.genLegal(G.pos, G.pos.turn).length : 0,
            legalFrom: G.legal.map(function (m) { return { f: m.f, t: m.t, pr: m.pr, fl: m.fl }; }),
            hint: G.hint ? { f: G.hint.f, t: G.hint.t } : null,
            hintT: Math.round(G.hintT * 10) / 10,
            score: G.score, coin: G.coin, best: store.best,
            fen: G.pos ? ENGINE.toFen(G.pos) : '',
            check: G.pos ? ENGINE.inCheck(G.pos, G.pos.turn) : false,
            startOpen: !elStart.hidden, overOpen: !elOver.hidden,
            pauseOpen: !elPause.hidden, promoOpen: !elPromo.hidden,
            banner: elBanner.hidden ? '' : (elBannerT.textContent + ' ' + elBannerS.textContent),
            clockText: { w: elClockBot.textContent, b: elClockTop.textContent },
            hintDisabled: elHintBtn.disabled, undoDisabled: elUndoBtn.disabled,
            capsText: { top: elCapsTop.style.width, bot: elCapsBot.style.width },
            adv: { top: elAdvTop.textContent, bot: elAdvBot.textContent },
            turnText: elTurnTxt.textContent,
            geom: { S: S, cell: Math.round(cell * 100) / 100, pad: pad, dpr: dpr },
            canvasBox: { x: box.left, y: box.top, w: box.width, h: box.height },
            stats: { wins: store.wins, losses: store.losses, draws: store.draws, games: store.games }
          };
        },
        board: function () { return G.pos ? G.pos.b.slice() : []; },
        fen: function () { return G.pos ? ENGINE.toFen(G.pos) : ''; },
        legalMoves: function () {
          if (!G.pos) return [];
          return ENGINE.genLegal(G.pos, G.pos.turn).map(function (m) {
            return { f: m.f, t: m.t, pr: m.pr, fl: m.fl, c: m.c };
          });
        },
        legalFrom: function (sq) {
          if (!G.pos) return [];
          var s = typeof sq === 'number' ? sq : ENGINE.sqIdx(sq);
          return ENGINE.legalFrom(G.pos, s).map(function (m) {
            return { f: m.f, t: m.t, pr: m.pr, fl: m.fl };
          });
        },
        move: function (from, to, promo) {
          var f = typeof from === 'number' ? from : ENGINE.sqIdx(String(from));
          var t = typeof to === 'number' ? to : ENGINE.sqIdx(String(to));
          if (f < 0 || t < 0) return false;
          if (!playableTurn()) return false;
          return tryMove(f, t, promo || null);
        },
        click: function (sq) {
          var s = typeof sq === 'number' ? sq : ENGINE.sqIdx(sq);
          if (!G.pos || s < 0) return false;
          if (G.sel >= 0 && G.sel !== s) { if (tryMove(G.sel, s)) return true; }
          if (G.pos.b[s] && colorOf(G.pos.b[s]) === G.pos.turn) { select(s); return true; }
          clearSel();
          return false;
        },
        hint: function () { var h = doHint(); return h ? { f: h.f, t: h.t } : null; },
        undo: function () { doUndo(); return G.hist.length; },
        aiNow: function () { return aiNow(); },
        setSettings: function (o) {
          o = o || {};
          if (o.mode) G.mode = o.mode;
          if (o.level) G.level = o.level;
          if (o.tc) G.tc = o.tc;
          if (o.myColor) G.myColor = o.myColor;
          syncSettings();
          return { mode: G.mode, level: G.level, tc: G.tc, myColor: G.myColor };
        },
        start: function () { startGame(); return true; },
        loadFen: function (fen) {
          G.pos = ENGINE.posFromFen(fen);
          G.keys = [ENGINE.posKey(G.pos)];
          G.hist = []; G.moveList = []; G.captured = { w: [], b: [] };
          G.lastMove = null; G.over = false; G.phase = 'play'; G.winnerColor = null; G.reason = '';
          G.awarded = false; G.sel = -1; G.legal = []; G.hint = null;
          G.clockRun = false; G.started = true; G.paused = false; G.thinking = false;
          G.aiColor = G.mode === 'ai' ? (G.myColor === 'w' ? 'b' : 'w') : 'b';
          elStart.hidden = true; elOver.hidden = true;
          updateHud(); draw();
          var stq = gameStatus();
          if (stq.over) endGame(stq);
          return true;
        },
        setClock: function (w, b) { G.clock.w = Math.max(0, w | 0); G.clock.b = Math.max(0, (b == null ? w : b) | 0); updateClocks(); },
        flag: function (side) { onTimeout(side === 'b' ? 'b' : 'w'); },
        startClock: function () { G.clockRun = true; lastT = 0; },
        pause: function (on) { setPaused(!!on); },
        openStart: function () { showStart(G.started && !G.over); },
        promoPick: function (p) {
          if (!G.promo) return false;
          var cands = G.promo.cands, mv = null;
          for (var i = 0; i < cands.length; i++) if (cands[i].pr && cands[i].pr.toUpperCase() === String(p).toUpperCase()) mv = cands[i];
          closePromo();
          if (mv) { applyMove(mv); return true; }
          return false;
        },
        cellCenter: function (sq) {
          var s = typeof sq === 'number' ? sq : ENGINE.sqIdx(sq);
          var r = cv.getBoundingClientRect();
          var rp = cellXY(s);
          return { x: r.left + rp.x / S * r.width, y: r.top + rp.y / S * r.height };
        },
        toFen: function () { return G.pos ? ENGINE.toFen(G.pos) : ''; },
        enginePerft: function (d) { return G.pos ? ENGINE.perft(G.pos, d) : 0; },
        shaker: function () { return { t: Math.round(shaker.t * 100) / 100 }; }
      }
    };
  }

  /* ============================================================
     PART 4 · 등록
     ============================================================ */
  GL.register({
    id: 'chess',
    title: '네온 스피드 체스: 블리츠 AI',
    icon: '♟️',
    genre: 'board',
    badge: '보드·전략',
    accent: '#9ad8ff',
    desc: '8×8 네온 글래스 보드에서 AI 3단계(입문·중급·마스터)와 겨루는 풀 룰 체스. 캐슬링·앙파상·프로모션·체크메이트·3회 동형까지 정식 규칙, 블리츠 3분(+2초)·래피드 5분·무제한, 힌트·무르기·기보·잡은 기물.',
    keywords: '체스 chess 체스판 보드 전략 AI 대전 블리츠 스피드 캐슬링 앙파상 프로모션 체크메이트 무르기 힌트 기보',
    isNew: false,
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();

