/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON PIPES — ENERGY LOOP  (id: neon-pipes)
 * ----------------------------------------------------------------------------
 *  v6.2 신작 2호 (104번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 발전기(START)에서 리액터(END)까지 네온 도관(직선/ㄱ자/T자/십자)을
 *      탭으로 90° 회전시켜 전력을 연결하는 24 스테이지 퍼즐.
 *    · 모든 스테이지의 정답 경로는 생성 단계에서 검증(정답 회전 BFS 연결 +
 *      초기 상태 미완성 + 조각 맞물림)을 통과한 것만 수록.
 *    · 플라즈마 게이지가 차기 전에 연결하면 FLOW NOW! — 남은 게이지 보너스.
 *    · 보너스 코어 노드를 통전시키면 ⚡ OVERCLOCK FEVER 8초(점수 ×2 + 전격 스파크).
 *    · 스테이지 제한시간 종료 시 결과 카드 · 무제한 연습 모드 지원.
 *
 *  조작
 *    · 모바일 : 도관 탭 = 90° 회전(드래그 연속 회전 지원)
 *    · 키보드 : 방향키 커서 이동 · Space/Enter 회전 · H 힌트 · Esc 일시정지
 *
 *  연출
 *    · 통전 도관 네온 글로우 + 흐르는 에너지 도트 · 회전 트윈 · 스파크
 *    · 코어 발광 · 스테이지 클리어 섬광/셰이크 · WebAudio 통전·차지·팡파르
 *
 *  포털 계약
 *    destroy() · pause()/resume() · resize() · api.setPauseHandler · api.setBest
 *    종료 시 .gm-overlay/.gm-result-card, '다시 도전'
 *    @media (max-height:620px) 4분할 압축 카드
 * ============================================================================
 */
(function () {
  'use strict';

  var GL = window.GameLand;
  if (!GL || typeof GL.register !== 'function') { return; }

  /* ==========================================================================
   * 0. 상수 · 팔레트 · 헬퍼
   * ========================================================================== */
  var VW = 480;
  var VH = 854;
  var TAU = Math.PI * 2;

  var HUD_H = 112;
  var BOARD_TOP = HUD_H + 14;
  var BOARD_BOTTOM = VH - 92;
  var PAD = 18;

  var FEVER_TIME = 8;
  var HINTS = 3;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    bg0: '#04060e', bg1: '#060b1a', bg2: '#0a0518',
    cyan: '#3ee7ff', pink: '#ff56d1', green: '#5affc8', gold: '#ffd166',
    violet: '#c9a7ff', red: '#ff5468', ember: '#ff9a3c', ink: '#eef7ff',
    dim: '#5d6d92', white: '#ffffff', steel: '#7f97b8'
  };

  /* 방향 비트 */
  var N = 1, E = 2, S = 4, W = 8;
  var BASE = { s: E, e: W, S: N | S, L: N | E, T: N | E | S, X: N | E | S | W };
  var DIRS = [[0, -1, N, S], [1, 0, E, W], [0, 1, S, N], [-1, 0, W, E]];

  function rotBits(b, r) {
    var v = b;
    for (var i = 0; i < ((r % 4) + 4) % 4; i++) {
      var nb = 0;
      if (v & N) { nb |= E; }
      if (v & E) { nb |= S; }
      if (v & S) { nb |= W; }
      if (v & W) { nb |= N; }
      v = nb;
    }
    return v;
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function fmt(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  function hexA(hex, a) {
    var h = String(hex || '#3ee7ff').replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var n = parseInt(h, 16) || 0;
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function rr(g, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rad, y);
    g.lineTo(x + w - rad, y);
    g.quadraticCurveTo(x + w, y, x + w, y + rad);
    g.lineTo(x + w, y + h - rad);
    g.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    g.lineTo(x + rad, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - rad);
    g.lineTo(x, y + rad);
    g.quadraticCurveTo(x, y, x + rad, y);
    g.closePath();
  }

  /* ==========================================================================
   * 1. 스테이지 데이터 (생성 + 정답 경로 검증 완료 · 24 스테이지)
   *    셀 인코딩 3글자 = [종류][회전0-3][코어 c/-]
   *    종류 : s 발전기 · e 리액터 · S 직선 · L ㄱ자 · T T자 · X 십자 · . 빈칸
   * ========================================================================== */
  var STAGES = [
    {w:5,h:7,sx:0,sy:3,ex:4,ey:3,t:44,cores:1,cells:'.0-.0-.0-S0-.0-/.0-L1-L2-.0-S0-/L0-T3-T2-.0-.0-/s3-S1-S1-.0-e3-/.0-L0-L1c.0-S2-/L0-T2-.0-L1-L1-/L0-T3-S3-L3-.0-',sol:'-----/-12--/132--/3-0-3/-13-0/12-13/0313-'},
    {w:6,h:7,sx:0,sy:3,ex:5,ey:4,t:46,cores:1,cells:'S3-T3-S0-.0-L3-.0-/S3-S2-L1-S1-L2c.0-/.0-.0-S0-.0-S0-.0-/s1-S3-S0-.0-L0-L3-/T2-T2-L3-.0-.0-e1-/T3-T1-S2-.0-S3-.0-/L1-L0-.0-.0-.0-.0-',sol:'------/--112-/--0-0-/1-0-02/013--1/02----/03----'},
    {w:6,h:8,sx:0,sy:2,ex:5,ey:5,t:48,cores:1,cells:'.0-S1-.0-.0-T0-.0-/.0-S1-.0-T1-L1-L2-/s1-.0-L1-S3-X0-T3-/L0-S3cL3-.0-T0-L2-/.0-.0-.0-L1-L3-L0-/L1-T2-.0-S0-.0-e3-/S2-L0-.0-L2-T1-T2-/.0-.0-.0-.0-L0-L2-',sol:'------/----12/1-1102/013-03/---13-/---0-3/---012/----03'},
    {w:6,h:8,sx:0,sy:4,ex:5,ey:3,t:50,cores:2,cells:'.0-.0-S0-.0-L3-L1-/.0-.0-.0-.0-L1-L3-/L1-L1-.0-L1-L2-.0-/T2-T3cT1-X0-X0-e0-/s3-T1-T1cX0-T3-.0-/S3-L0-L0-X1-T2-.0-/S1-.0-.0-L1-L3-S0-/.0-.0-.0-.0-.0-.0-',sol:'------/------/12-12-/031000/3-002-/--002-/---03-/------'},
    {w:7,h:9,sx:0,sy:4,ex:6,ey:4,t:55,cores:2,cells:'.0-.0-S1-L1-S1-.0-.0-/S1-.0-.0-S2-.0-.0-T3-/.0-T1-L2-L1-S1-T3-.0-/L2-S2-T3-X3cT1-L0-.0-/s1-S3-L3-T3-X2-T1-e0-/L2-L0c.0-.0-S0-S1-.0-/.0-S0-L0-L1-L2-.0-S1-/.0-L3-T1-T2-S0-T1-.0-/.0-.0-L0-L2-.0-S2-.0-',sol:'-------/-------/--12---/--0012-/1-03030/02--0--/-0-13--/-012---/--03---'},
    {w:7,h:9,sx:0,sy:2,ex:6,ey:6,t:56,cores:2,cells:'.0-L1-.0-T2-.0-.0-L2-/L0-.0-.0-.0-.0-L1-.0-/s1-S3-.0-.0-S3-.0-S1-/L3-L2-.0-.0-.0-.0-.0-/.0-T0-T0-T1-L1cL1-.0-/L3-T0-X0-X2-L3-.0-T2-/L0-X0-T3-L3-.0-.0-e3-/L2-T3-.0-.0-L3-L0-S2-/.0-L2-S0-S1cS1-S1-L3-',sol:'-------/-------/1------/02-----/-0112--/-0003--/1033--3/02----0/-011113'},
    {w:7,h:10,sx:0,sy:5,ex:6,ey:4,t:58,cores:2,cells:'.0-S0-.0-S0-L3-T1-.0-/L0-.0-.0-S2-S3-.0-.0-/T2-.0-.0-S1-T3-S1-L0-/.0-.0-S3-S1-.0-S1-.0-/L1-S1-L2-.0-.0-T3-e3-/s3-L0-T0cL2-.0-T3-S2-/.0-L0-X0-T2-.0-S3-S1c/.0-T0-X0-T2-.0-T1-S0-/.0-L3-T3-T2-S1-S1-L1-/.0-S1-.0-T1-.0-S1-.0-',sol:'-------/-------/-------/-------/112---3/3-02--0/-102--0/-002--0/-033113/-------'},
    {w:8,h:10,sx:0,sy:4,ex:7,ey:5,t:62,cores:2,cells:'L0-S2-.0-T1-S3-.0-T0-.0-/.0-.0-T1-S2-.0-.0-.0-L2-/.0-T3-.0-.0-.0-.0-.0-.0-/S0-S2-T2-.0-S2-.0-S1-.0-/s1-T1-T2-.0-L0cL0-L1-L3-/S1-.0-L2-L3-X1-T2-.0-e3-/L0-L1-.0-L0-X1-T0-S1-L2-/S1-L3-L2-S1-S0-.0-.0-L0-/.0-.0-T3cT1-L0-.0-S2-T3-/.0-.0-L0-L3-L1-.0-.0-.0-',sol:'--------/--------/--------/--------/1---12--/0--102-3/02-00313/-02-0---/--013---/--03----'},
    {w:8,h:10,sx:0,sy:6,ex:7,ey:3,t:64,cores:3,cells:'.0-L0-S1-S3-L0-.0-.0-.0-/L0-.0-.0-T3-L1-S2-L1-L2-/S1-S3-.0-.0-T0-S3-S3-.0-/L2-S0-S2-.0-.0-.0-.0-e3-/.0-.0-L1-T1-S0-L2c.0-S3-/S0-.0-L0cT1-.0-S0-L3-S0-/s0-L3-L0-S2-T2-L0-S1-L0-/.0-S0-S2-T0-L2-.0-.0-.0-/.0-L2cS0-T1-L3-S1-.0-S0-/S1-L1-L0-.0-T0-.0-L2-T3-',sol:'--------/--------/--------/-------3/--1112-0/--02-0-0/02-0-013/-0-02---/-0133---/--------'},
    {w:8,h:11,sx:0,sy:5,ex:7,ey:5,t:68,cores:2,cells:'S2-L3-L1-L2-.0-.0-S2-S2-/.0-.0-T0-T2-.0-L1-L2-.0-/.0-.0-T0-T2-T1-X0cT2-.0-/T1-L1-L1-.0-T2-X0cT0-L2-/.0-S0-T3-.0-L0-L3-.0-S0-/s0-L3-.0-.0-.0-T2-S3-e1-/.0-.0-.0-.0-L1-S3-S3-.0-/L3-.0-L3-.0-L1-L3-L0-L0-/S0-.0-.0-S0-.0-.0-S1-.0-/.0-.0-L2-.0-.0-.0-.0-.0-/.0-.0-S3-.0-.0-S0-.0-.0-',sol:'--12----/--02-12-/--03102-/-13-0032/-0--03-0/03-----1/--------/--------/--------/--------/--------'},
    {w:8,h:11,sx:0,sy:3,ex:7,ey:7,t:70,cores:3,cells:'.0-.0-T2-L1-.0-L2-L1-L0-/.0-.0-T2-.0-.0-L1-.0-.0-/.0-L0-L2-S2-.0-.0-T1-T0-/s0-X0-X0cL2-L2-.0-L3-.0-/.0-T0-X2cT3-.0-.0-.0-.0-/.0-T0-X1-T3-L3-L2-.0-.0-/L2-T0-T2-T3-S3-S2-.0-.0-/S2-T0-X0-T1-T2-L1-.0-e3-/.0-L1-T3-X0-X0-S1-S2-L0-/.0-L0-S0-L0-L0c.0-.0-L3-/.0-T1-.0-.0-L3-.0-.0-.0-',sol:'--------/--------/-12-----/0002----/-002----/-0032---/-02-0---/-0012--3/-0300113/---03---/--------'},
    {w:9,h:11,sx:0,sy:5,ex:8,ey:6,t:74,cores:3,cells:'.0-.0-.0-S0-.0-.0-T3-.0-.0-/.0-.0-S0-S2-S3-.0-L1-.0-S1-/.0-.0-S2-.0-.0-.0-T2-L0-S3-/.0-.0-S0-L1-.0-S3-.0-T1-.0-/T2-.0-.0-.0-S0-L3-T0-L2-.0-/s1-S3-S3-.0-.0-T0-X0-T2-S3-/T0-L2c.0-.0-L2-T0-T3cT2-e0-/T2cT3-S1-L1-.0-S2-.0-.0-L1-/L3-T2-L2-.0-S1-S1-.0-.0-.0-/L3-T0-L1-S0-S1-L0-T2-.0-L1-/.0-S3-L2-.0-.0-.0-T1-L2-L3-',sol:'---------/---------/---------/---------/-----112-/1----002-/02---0330/02---0---/032--0---/--0113---/---------'},
    {w:9,h:12,sx:0,sy:6,ex:8,ey:5,t:80,cores:3,cells:'T0-.0-.0-L1-S1cS1-L3-.0-.0-/.0-L3-T1cT1-.0-.0-L1-S3-L2-/.0-T2-X2-T1-L2-.0-L2-.0-S0-/L2-T0-T2-L3-S2-L1-S2-L2-L1-/L3-S1-S2-S3-S2-L3-T0-T2-L0-/S0-T3-L1-S0-.0-L0-T3-T0ce0-/s0-T1-L3-.0-.0-.0-.0-S3-.0-/L1-T0-L2-.0-L3-.0-L1-L3-.0-/T0-.0-T0-.0-S1-S1-.0-.0-S0-/.0-T1-L1-L3-.0-S1-.0-.0-L0-/L1-L1-L2-L0-T3-S1-.0-.0-L3-/.0-L3-L1-.0-S2-T2-.0-S2-L1-',sol:'---1112--/-112--012/-002----0/-033---13/-0---112-/-02--0330/033------/---------/---------/---------/---------/---------'},
    {w:9,h:12,sx:0,sy:4,ex:8,ey:8,t:82,cores:3,cells:'.0-.0-S1-.0-L1-.0-L2-S1-L3c/.0-S2-.0-.0-S1-L1-T1cS3-S0-/S3-L3-L1-S0-.0-L1-T0-L2-S0-/L1-T3-.0-L2-T3-S0-T0-T3cT2-/s0-L2-L0-.0-S0-L0-T0-X0-T2-/.0-T0-T2-T2-S1-L3-.0-T0-T2-/.0-T0-X0-T1-S3-.0-.0-L0-T2-/T3-L2-T3-L1-L3-.0-S3-.0-S1-/.0-L0-.0-.0-.0-T0-.0-L2-e1-/.0-.0-S3-.0-T0-.0-L2-S1-.0-/.0-.0-L3-S3-.0-L2-.0-S3-T0-/.0-.0-L3-.0-S0-L2-S2-L2-.0-',sol:'------112/-----12-0/-----02-0/------012/02---1302/-01113-02/-002---02/-033----0/--------1/---------/---------/---------'},
    {w:9,h:12,sx:0,sy:8,ex:8,ey:3,t:84,cores:3,cells:'.0-L1-T3-T2-T1-T1-T1-S3-L1c/.0-L0-T0-X0-X2-X0cT2-.0-S0-/S0-L3-L1-T2-X0-X0-T3-.0-S0-/L3-T3-T1-T3-X2-X1-T3-S3-e1-/L0-T0-T3-.0-T2-X0cT1-L2-.0-/.0-L2-L2-S1-X3-X0-T2-.0-L2-/.0-L1-S0-.0-T0-T3-L3-.0-.0-/.0-.0-L0-L3-S0-.0-L1-S2-.0-/s0-S1-S1-S1-L0-S0-L1-.0-S0-/S1-.0-L0-L1-L1-T3-T2-L2-.0-/.0-L3-L3-.0-S2-.0-.0-.0-.0-/L1-.0-.0-L1-L3-S0-S1-.0-.0-',sol:'-11111112/-030002-0/---0002-0/1113002-1/032-002--/--01002--/----033--/----0----/01113----/---------/---------/---------'},
    {w:9,h:12,sx:0,sy:6,ex:8,ey:6,t:86,cores:4,cells:'S0-L1-S2-S2-T0-S1-.0-S2-.0-/.0-L0-.0-.0-L2-.0-L1-T2-.0-/S3-S1-.0-.0-T0-.0-L2-.0-.0-/.0-.0-T0-.0-S0-.0-S2-.0-S2-/.0-.0-S2-L1-L0c.0-.0-L3-T0-/.0-L1-.0-T0-T3cL2-.0-.0-.0-/s0-T2-T3-T3-.0-S0-S0-.0-e3-/.0-T0-X1-X0-T0cL3-.0-S0-S0-/.0-L0-X1-X1-T3-S0-.0-L1-L3-/.0-.0-T0-X0-T2-T0-T0-S0-.0-/L3-.0-T3-X3-T3cS3-.0-T3-L3-/L2-S0-L2-T3-T3-S3-S1-T3-L1-',sol:'---------/---------/---------/---------/---12----/---032---/0112-0--3/-00013--0/-0002--13/--002--0-/--002--02/--0331133'},
    {w:9,h:12,sx:0,sy:3,ex:8,ey:8,t:88,cores:3,cells:'L1-T1-S3-L2-.0-T2-L3-.0-.0-/L2-T1-T2-L0-S3cS1-S1-T3-L2-/.0-S3-T1-.0-L2-S2-S0-T3-T2-/s0-L3-.0-.0-.0-L2-S0-L0-T0-/S0-.0-S3-.0-S3-.0-L3-S0-S3-/.0-.0-.0-L3-.0-.0-.0-L3cL2c/T1-L1-.0-.0-L0-.0-S2-S0-.0-/.0-L2-T0-L0-.0-.0-L3-S0-.0-/S0-.0-L0-S1-S1-.0-T0-L0-e0-/.0-L3-S0-.0-.0-S3-L1-L1-.0-/L3-.0-T1-L1-S1-.0-T2-.0-.0-/.0-L1-L0-S2-.0-S1-S0-.0-.0-',sol:'1112-----/02-011112/-0-----02/03-----02/--------0/-------13/-------0-/-------0-/-------00/---------/---------/---------'},
    {w:9,h:12,sx:0,sy:7,ex:8,ey:4,t:90,cores:4,cells:'.0-S2-.0-L0-S1cL2-.0-.0-L1-/.0-.0-L0-T0-.0-T1-L2-.0-S2-/.0-.0-T3-T2-S0cX0-T0-.0-.0-/.0-L1-T0-.0-L1-T0-T2-.0-.0-/S0-T0-T3-S2-S3-T3-X0-T1ce0-/L1-L3-.0-.0-L3-S2-L0-L2-T0-/S3cS0-.0-L2-S2-T0-S0-S1-S0-/s3-L1-.0-S0-.0-L3-.0-.0-.0-/.0-.0-.0-.0-T1-L2-S0-S1-L2-/T0-.0-S1-S2-S2-L2-L0-T3-S3-/S0-.0-.0-S3-S3-T3-.0-.0-.0-/L2-T0-S1-S1-.0-.0-L2-.0-L2-',sol:'---112---/--12-02--/--03102--/-12--02--/-03113010/13----03-/0--------/3--------/---------/---------/---------/---------'},
    {w:9,h:12,sx:0,sy:5,ex:8,ey:9,t:92,cores:4,cells:'L2-L2-L0-.0-T3-L3-T0-L1-S1-/T1-T2-S2-.0-.0-.0-L0-.0-T0-/T0-T2-S1-.0-.0-L2-.0-S0-.0-/T0-T2-.0-.0-L1-.0-L2-.0-.0-/T2-T3-L2-.0-T2-T2-.0-L1-T3-/s3-.0-S2c.0-S3-.0-.0-.0-.0-/S0-.0-S0-.0-S0-L2-.0-.0-.0-/S3-.0-L0-L2c.0-S1-.0-T3-T3-/.0-L2-L2-S1-.0-.0-.0-.0-.0-/L1-T1-T1cX3cT3-S3-S3-S1-e0-/L0-T2-T2-T3-L3-.0-T2-.0-L3-/.0-S0-.0-L1-L2-.0-S1-S1-.0-',sol:'12-------/02-------/02-------/02-------/032------/3-0------/--0------/--02-----/---0-----/111011110/03333----/---------'},
    {w:9,h:12,sx:0,sy:8,ex:8,ey:7,t:94,cores:4,cells:'T1-.0-L1-.0-L2-.0-L1-S2-L3-/S2-S0-.0-.0-.0-L1-L2-S0-T3-/S0-.0-.0-.0-.0-.0-.0-S1-T3-/.0-L1-.0-.0-T1-.0-T1-S1-S0-/T2-.0-S3-.0-.0-.0-T1-S1-T2-/.0-.0-L0-.0-T1-.0-L3-L2-.0-/.0-T0-L3-L2-.0-.0-T2-T3-L2-/.0-.0-.0-L3-S0-T0-T3-T1-e1-/s0-S0-S1cL1-T0-T2-X1-L3c.0-/.0-S1-.0-.0-.0-T0-X3-T2-.0-/.0-L3-.0-T0-L0-X1-X0cT3-T2-/S1-.0-S0-.0-L3-T0-T1-L2cS2-',sol:'---------/---------/---------/---------/---------/------12-/------032/---1112-1/0113-002-/-----002-/----1002-/----0333-'},
    {w:9,h:12,sx:0,sy:2,ex:8,ey:6,t:96,cores:4,cells:'.0-.0-.0-.0-L1-T2-.0-S3-S0-/.0-L3-.0-.0-.0-.0-.0-.0-T0-/s1-.0-.0-.0-L1-.0-L2-.0-T0-/S0cT1-L0-.0-.0-L1-S3-.0-L0-/S0-.0-.0-.0-L2-.0-.0-.0-T0-/T1-T1-L0-S1-S2-S0-.0-.0-.0-/T0-X3-T2cT1-.0-.0-S3-.0-e3-/T3-X2-T3-.0-S0-T1-.0-S3-S0-/L1cT1-T2-S2-S1-S0-L2c.0-S1-/.0-T0-.0-L3-.0-.0-L3-S2-L0-/L1-.0-.0-T0-L2-L0-L1-L0-S0-/T2-.0-L0-.0-.0-.0-S0-.0-.0-',sol:'---------/---------/1--------/0--------/0--------/012------/002-----3/002-----0/0331112-0/------013/---------/---------'},
    {w:9,h:12,sx:0,sy:6,ex:8,ey:2,t:98,cores:4,cells:'.0-S3-S1-L0-.0-.0-S0-S1-.0-/.0-T1-S3-T2-T0-S3-L1-.0-.0-/L2-.0-.0-L1-S1-L3-.0-L1-e3-/.0-T3-.0-T2-.0-.0-L1-T1-T3-/L3-S0-L2-.0-S2-S0-L2-T0-T2-/S0-S3-S0-L3-.0-.0-L2-L0-S1-/s3-.0-S0c.0-.0-.0-.0-L2-S0-/.0-S1-L3-T2-T2-T1-T1-T0-T2-/.0-L0-.0-T1cX3-X0-X2-X3-T3-/.0-.0-.0-L0-T3-X0-X2-X2-L3c/.0-S0-.0-.0-L2-T3-X1-T1c.0-/.0-.0-.0-.0-L2-L0-T1-L1-.0-',sol:'---------/---------/--------3/------112/112---032/0-0-----0/3-0-----0/--0111112/---000002/---030003/-----002-/-----033-'},
    {w:9,h:12,sx:0,sy:4,ex:8,ey:6,t:100,cores:5,cells:'.0-S2-T1-.0-.0-L2-.0-.0-S3-/.0-L3-L0-T0-L0-L0-L1-T3-.0-/T3-T1-S2-L3-.0-S3-.0-.0-S2-/.0-.0-L1-S2-.0-.0-S3-.0-.0-/s0-L2-.0-.0-S2-L2-.0-.0-L0-/.0-T3-L0-.0-.0-.0-S0-L2-S2-/.0-T2-T1-L0-.0-T2-L1cS2-e0-/L2-T1-T2-S2-L2-S2-L2-L0-S1-/L1-T0cT0-T1cL2-.0-L2-S2-.0-/S0-S2-S1-S0-.0-.0-T3-S0-.0-/L2-S3-S1cL0cL3-T3-.0-L1-.0-/S0-.0-S0-.0-L2-L3-S0-.0-.0-',sol:'---------/---------/---------/---------/02-------/-02------/-02---110/-02-113--/13313----/0--0-----/0113-----/---------'},
    {w:9,h:12,sx:0,sy:7,ex:8,ey:8,t:104,cores:5,cells:'S1-L3-S1-T2-L2-.0-.0-.0-S1-/L1-S3-L1-S2-L0-.0-.0-.0-S1-/L3-T2-.0-.0-.0-S1-S0-.0-T3-/L0-S0-S0-L1-.0-L1-.0-L1-.0-/L2-.0-L3-S1-T3-T1-T2-.0-.0-/.0-.0-.0-L3-L2-.0-L2-S2-S0-/L3-.0-.0-S0-L3-.0-.0-L0-S2-/s1-.0-.0-.0-L0-.0-L1-.0-S3-/S3-S1-L0-L3-L3-L2-S2-L1-e0-/T1-T0-T1cT2-T2-T0-.0-S0cT3-/T3-X3-T2cS2-S3-T2-T1-T0-L2-/L1-T1-L1cS2-L0-S1cS1-T3-L0-',sol:'---------/---------/---------/---------/---------/---------/---------/1--------/0--12--10/01132--0-/002-0--02/033-01133'}
  
   ];

  /* ==========================================================================
   * 2. WebAudio 신스
   * ========================================================================== */
  function makeAudio(api) {
    var ctx = null, master = null, noiseBuf = null;

    function allowed() {
      if (api && typeof api.soundOn === 'boolean') { return api.soundOn; }
      return true;
    }
    function ac() {
      if (!allowed()) { return null; }
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { return null; }
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.3;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') {
        try { var pr = ctx.resume(); if (pr && pr.catch) { pr.catch(function () { }); } } catch (e) { }
      }
      return ctx;
    }
    function tone(o) {
      if (!allowed()) { return; }
      var c = ac(); if (!c) { return; }
      var t0 = c.currentTime + (o.delay || 0);
      var dur = o.dur || 0.1;
      var osc = c.createOscillator();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(Math.max(24, o.freq || 440), t0);
      if (o.to) { osc.frequency.exponentialRampToValueAtTime(Math.max(24, o.to), t0 + dur); }
      var g = c.createGain();
      var peak = o.gain == null ? 0.06 : o.gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + dur + 0.03);
    }
    function noise(dur, gain, freq, delay, type, q) {
      if (!allowed()) { return; }
      var c = ac(); if (!c) { return; }
      if (!noiseBuf) {
        var len = Math.floor(c.sampleRate * 0.8);
        noiseBuf = c.createBuffer(1, len, c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = type || 'lowpass';
      f.frequency.setValueAtTime(freq || 900, t0);
      f.Q.value = q == null ? 1 : q;
      var g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, gain || 0.1), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    }

    return {
      unlock: function () { ac(); },
      dispose: function () {
        try { if (ctx && ctx.state !== 'closed') { ctx.close(); } } catch (e) { }
        ctx = null; master = null; noiseBuf = null;
      },
      rotate: function () {
        tone({ freq: 520, to: 700, dur: 0.05, type: 'square', gain: 0.035 });
        noise(0.05, 0.03, 2600, 0, 'highpass', 1.2);
      },
      spin: function () {
        tone({ freq: 760, to: 980, dur: 0.05, type: 'triangle', gain: 0.04 });
      },
      power: function (n) {
        var f = 420 + Math.min(6, n) * 42;
        tone({ freq: f, dur: 0.09, type: 'sine', gain: 0.05 });
        tone({ freq: f * 1.5, dur: 0.08, type: 'triangle', gain: 0.03, delay: 0.03 });
      },
      hum: function () {
        tone({ freq: 210, dur: 0.14, type: 'sine', gain: 0.03 });
      },
      zap: function () {
        noise(0.16, 0.08, 3400, 0, 'bandpass', 2.2);
        tone({ freq: 1180, to: 320, dur: 0.14, type: 'sawtooth', gain: 0.045 });
      },
      core: function () {
        [784, 988, 1175, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.14, type: 'triangle', gain: 0.05, delay: i * 0.05 });
        });
        noise(0.28, 0.06, 4200, 0, 'highpass', 1.1);
      },
      fever: function () {
        [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.18, type: 'square', gain: 0.045, delay: i * 0.045 });
        });
        noise(0.4, 0.08, 3000, 0, 'highpass', 1);
      },
      clear: function () {
        [659, 784, 988, 1319].forEach(function (f, i) {
          tone({ freq: f, dur: 0.22, type: 'triangle', gain: 0.06, delay: i * 0.075 });
        });
        tone({ freq: 1568, dur: 0.34, type: 'sine', gain: 0.05, delay: 0.32 });
      },
      flowNow: function () {
        [880, 1175, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.14, type: 'sine', gain: 0.055, delay: i * 0.06 });
        });
      },
      hint: function () {
        tone({ freq: 1046, dur: 0.08, type: 'sine', gain: 0.05 });
        tone({ freq: 1318, dur: 0.1, type: 'sine', gain: 0.04, delay: 0.06 });
      },
      nope: function () {
        tone({ freq: 200, to: 150, dur: 0.12, type: 'square', gain: 0.05 });
      },
      over: function () {
        [392, 330, 262, 196, 147].forEach(function (f, i) {
          tone({ freq: f, dur: 0.26, type: 'sawtooth', gain: 0.06, delay: i * 0.13 });
        });
      },
      ui: function () { tone({ freq: 700, dur: 0.05, type: 'triangle', gain: 0.05 }); }
    };
  }

  /* ==========================================================================
   * 3. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 3-1. 스타일 ---------------- */
    var CSS = [
      '.np-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060e;font-family:', FONT, ';}',
      '.np-host [hidden]{display:none !important;}',
      '.np-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.np-veil{position:absolute;inset:0;z-index:8;display:flex;align-items:center;justify-content:center;',
      'padding:13px;box-sizing:border-box;overflow:auto;',
      'background:radial-gradient(120% 90% at 50% 0%,rgba(201,167,255,0.15),rgba(4,6,14,0.93) 55%,rgba(4,6,14,0.985));}',
      '.np-card{width:min(436px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 15px;',
      'border-radius:22px;text-align:center;color:#eef7ff;',
      'background:linear-gradient(165deg,rgba(16,14,44,0.97),rgba(5,6,18,0.99));',
      'border:1.5px solid rgba(201,167,255,0.42);box-shadow:0 0 38px rgba(62,231,255,0.14),0 0 76px rgba(201,167,255,0.14);}',
      '.np-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(62,231,255,0.8));}',
      '.np-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#3ee7ff,#c9a7ff,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.np-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#b9c8ff;opacity:0.9;}',
      '.np-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d3e6f5;}',
      '.np-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#b0c4d8;}',
      '.np-rules li{display:flex;gap:7px;margin-bottom:3px;}',
      '.np-rules b{color:#ffd166;font-weight:700;flex:0 0 62px;}',
      '.np-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#0b0620;cursor:pointer;',
      'background:linear-gradient(90deg,#3ee7ff,#c9a7ff 55%,#ffd166);box-shadow:0 6px 24px rgba(201,167,255,0.3);}',
      '.np-btn:active{transform:scale(0.965);}',
      '.np-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(201,167,255,0.38);',
      'background:rgba(201,167,255,0.1);color:#ece6ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.np-btn2:active{transform:scale(0.97);}',
      '.np-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8398b0;}',
      '.np-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.np-stat{padding:9px 6px;border-radius:12px;background:rgba(201,167,255,0.09);border:1px solid rgba(201,167,255,0.24);}',
      '.np-stat span{display:block;font-size:9.5px;letter-spacing:1.2px;color:#b9bede;}',
      '.np-stat strong{display:block;margin-top:2px;font-size:17px;font-weight:800;color:#eef7ff;font-variant-numeric:tabular-nums;}',
      '.np-over-title{margin-top:2px;font-size:21px;font-weight:800;letter-spacing:1.2px;color:#e8e2ff;}',
      '.np-over-title.hot{background:linear-gradient(90deg,#3ee7ff,#c9a7ff,#ffd166);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.np-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#f4f0ff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(201,167,255,0.5);}',
      '.np-pause-ico{font-size:38px;}',
      '.np-modes{display:flex;gap:7px;margin-top:11px;}',
      '.np-mode{flex:1 1 0;padding:9px 4px;border-radius:12px;border:1px solid rgba(201,167,255,0.3);',
      'background:rgba(201,167,255,0.07);color:#c9c6e8;font-size:11.5px;font-weight:800;cursor:pointer;}',
      '.np-mode.on{border-color:rgba(62,231,255,0.75);background:rgba(62,231,255,0.16);color:#eaffff;}',
      '@media (max-height:620px){',
      '.np-veil{padding:6px;}',
      '.np-card{padding:10px 13px 8px;border-radius:16px;}',
      '.np-ico{font-size:25px;}',
      '.np-title{font-size:18px;}',
      '.np-sub{font-size:8px;letter-spacing:1.4px;}',
      '.np-desc{display:none;}',
      '.np-rules{margin-top:6px;font-size:10.5px;line-height:1.4;}',
      '.np-rules li{margin-bottom:0;}',
      '.np-rules b{flex:0 0 48px;}',
      '.np-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.np-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.np-note{display:none;}',
      '.np-modes{margin-top:7px;}',
      '.np-stats{gap:5px;margin-top:8px;}',
      '.np-stat{padding:5px 4px;}',
      '.np-stat span{font-size:8.5px;}',
      '.np-stat strong{font-size:14px;}',
      '.np-over-title{font-size:16px;}',
      '.np-scoreline{margin-top:4px;font-size:19px;}',
      '.np-pause-ico{font-size:25px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-np-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'np-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'np-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'np-veil');
    var startCard = el('div', 'np-card');
    startCard.appendChild(el('div', 'np-ico', '🔌'));
    startCard.appendChild(el('div', 'np-title', '네온 파이프 커넥트'));
    startCard.appendChild(el('div', 'np-sub', 'ENERGY LOOP · 24 STAGE PUZZLE'));
    startCard.appendChild(el('div', 'np-desc',
      '발전기에서 리액터까지 네온 도관을 탭으로 돌려 전력을 연결하세요. ' +
      '플라즈마가 차기 전에 이으면 FLOW NOW! 보너스, 코어를 통전시키면 OVERCLOCK FEVER!'));
    var rules = el('ul', 'np-rules');
    [
      ['회전', '도관 탭 = 90°'],
      ['목표', 'START → END 통전'],
      ['FLOW NOW', '빠를수록 보너스'],
      ['FEVER', '코어 → 8초 ×2'],
      ['힌트', '스테이지당 3회']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);

    var modes = el('div', 'np-modes');
    var modeStage = el('button', 'np-mode on', '⏱ 스테이지');
    var modeFree = el('button', 'np-mode', '♾ 무제한');
    modeStage.type = 'button';
    modeFree.type = 'button';
    modes.appendChild(modeStage);
    modes.appendChild(modeFree);
    startCard.appendChild(modes);

    var startBtn = el('button', 'np-btn', '🔌 전력 연결 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'np-note', '방향키 커서 · Space 회전 · H 힌트 · Esc 일시정지'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'np-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'np-card');
    pauseCard.appendChild(el('div', 'np-pause-ico', '⏸'));
    pauseCard.appendChild(el('div', 'np-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'np-desc', '전력망이 잠시 멈췄습니다.'));
    var resumeBtn = el('button', 'np-btn', '▶ 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'np-btn2', '↺ 이번 스테이지 다시');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'np-btn2', '← 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'np-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'np-card gm-result-card');
    overCard.appendChild(el('div', 'np-ico', '🔌'));
    var overTitle = el('div', 'np-over-title hot', 'PLASMA LEAK');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'np-sub', 'NEON PIPES · ENERGY LOOP'));
    var overScoreLine = el('div', 'np-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'np-stats');
    var overRefs = {};
    [['SCORE', 'score'], ['BEST', 'best'], ['STAGE', 'stage'], ['CORES', 'cores']].forEach(function (d) {
      var st = el('div', 'np-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      overStats.appendChild(st);
      overRefs[d[1]] = v;
    });
    overCard.appendChild(overStats);
    var overRetry = el('button', 'np-btn', '↻ 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'np-btn2', '← 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'np-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var lastTs = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';                 /* ready | play | clear | over */
    var time = 0;

    var mode = 'stage';                  /* stage | free */
    var stageIdx = 0;
    var board = null;                    /* {w,h,cells,start,end} */
    var stageTime = 60;
    var timeLeft = 60;
    var moves = 0;
    var score = 0;
    var bestScore = (typeof A.best === 'number' ? A.best : 0);
    var coresCharged = 0;
    var totalCores = 0;
    var hints = HINTS;
    var fever = 0;
    var powered = [];
    var poweredCount = 0;
    var clearT = 0;
    var clearInfo = null;
    var shake = 0;
    var flash = 0;
    var cursor = { x: 0, y: 0, on: false };
    var ptrDown = null;
    var lastCell = null;
    var toastT = 0;
    var toastMsg = '';
    var stageBest = 0;

    var parts = [];
    var dots = [];

    function pop(x, y, text, color, size) {
      dots.push({ x: x, y: y, text: text, color: color || C.ink, life: 0, ttl: 0.9, size: size || 13 });
      if (dots.length > 24) { dots.shift(); }
    }
    function burst(x, y, n, o) {
      o = o || {};
      for (var i = 0; i < n; i++) {
        var a = o.angle == null ? rand(0, TAU) : o.angle + rand(-0.7, 0.7);
        var sp = rand(o.spd0 == null ? 50 : o.spd0, o.spd1 == null ? 220 : o.spd1);
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 0, ttl: rand(0.26, o.ttl || 0.62),
          size: rand(1.3, o.size || 3.2),
          color: o.colors ? o.colors[Math.floor(Math.random() * o.colors.length)] : (o.color || C.cyan),
          grav: o.grav == null ? 260 : o.grav,
          shape: o.shape || 'circle'
        });
      }
      if (parts.length > 380) { parts.splice(0, parts.length - 380); }
    }
    function ring(x, y, r1, color, ttl) {
      parts.push({ x: x, y: y, vx: 0, vy: 0, life: 0, ttl: ttl || 0.45, size: 2.4, color: color || C.cyan, grav: 0, shape: 'ring', r0: 3, r1: r1 || 46 });
    }
    function toast(msg, t) { toastMsg = msg; toastT = t || 1.6; }

    /* ---------------- 3-6. 보드 */
    var layout = { x: 0, y: 0, size: 0, step: 0, w: 0, h: 0 };
    var tw = 0, th = 0;

    function parseStage(i) {
      var d = STAGES[clamp(i, 0, STAGES.length - 1)];
      var rows = d.cells.split('/');
      var srows = d.sol.split('/');
      var cells = [];
      var w = d.w, h = d.h;
      totalCores = 0;
      for (var y = 0; y < h; y++) {
        for (var x = 0; x < w; x++) {
          var ch = (rows[y] || '').substr(x * 3, 3);
          var t = ch.charAt(0) || '.';
          var r = parseInt(ch.charAt(1), 10) || 0;
          var core = ch.charAt(2) === 'c';
          if (!BASE[t]) { t = '.'; }
          if (t !== '.' && core) { totalCores++; }
          cells.push({
            t: t,
            r: r % 4,
            core: core && t !== '.' && t !== 's' && t !== 'e',
            sol: (t === 's' || t === 'e' || t === '.') ? (srows[y] && srows[y].charAt(x) !== '-' ? parseInt(srows[y].charAt(x), 10) : -1) : (parseInt((srows[y] || '').charAt(x), 10)),
            anim: 0,
            animFrom: r % 4,
            rot: r % 4,
            lit: false,
            flash: 0,
            hintT: 0
          });
        }
      }
      return {
        w: w, h: h,
        sx: d.sx, sy: d.sy, ex: d.ex, ey: d.ey,
        baseT: d.t,
        cells: cells,
        idx: function (x, y) { return y * w + x; },
        at: function (x, y) {
          if (x < 0 || y < 0 || x >= w || y >= h) { return null; }
          return cells[y * w + x];
        }
      };
    }

    function bitsOf(cell) {
      if (!cell || !BASE[cell.t]) { return 0; }
      return rotBits(BASE[cell.t], cell.r);
    }

    function computeFlow(scored) {
      var prev = powered.slice();
      var seen = {};
      var list = [];
      var queue = [];
      var s0 = board.sx, s1 = board.sy;
      seen[s0 + ',' + s1] = 1;
      queue.push([s0, s1]);
      var newly = 0;
      while (queue.length) {
        var cur = queue.shift();
        var cx = cur[0], cy = cur[1];
        list.push(cx + ',' + cy);
        var cell = board.at(cx, cy);
        var bits = bitsOf(cell);
        for (var d = 0; d < DIRS.length; d++) {
          var dx = DIRS[d][0], dy = DIRS[d][1], bit = DIRS[d][2], opp = DIRS[d][3];
          if (!(bits & bit)) { continue; }
          var nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= board.w || ny >= board.h) { continue; }
          if (seen[nx + ',' + ny]) { continue; }
          var nb = board.at(nx, ny);
          if (!nb || nb.t === '.') { continue; }
          if (!(bitsOf(nb) & opp)) { continue; }
          seen[nx + ',' + ny] = 1;
          queue.push([nx, ny]);
        }
      }
      /* 이전에 없던 통전 셀 카운트 */
      for (var i = 0; i < list.length; i++) {
        if (prev.indexOf(list[i]) < 0) { newly++; }
      }
      powered = list;
      for (var k = 0; k < board.cells.length; k++) { board.cells[k].lit = false; }
      for (var m = 0; m < list.length; m++) {
        var p = list[m].split(',');
        var cc = board.at(Number(p[0]), Number(p[1]));
        if (cc) { cc.lit = true; }
      }
      poweredCount = list.length;
      if (scored && newly > 0) {
        var gain = newly * 4 * (fever > 0 ? 2 : 1);
        score += gain;
        if (newly >= 4) {
          var lastP = list[list.length - 1].split(',');
          var lc = board.at(Number(lastP[0]), Number(lastP[1]));
          var g = cellPos(Number(lastP[0]), Number(lastP[1]));
          if (lc) { pop(g.x, g.y - 12, '+' + gain, C.cyan, 12); }
        }
        SFX.power(newly);
      }
      /* 코어 통전 */
      if (scored) {
        for (var n = 0; n < board.cells.length; n++) {
          var c2 = board.cells[n];
          if (!c2.core || !c2.lit || c2.charged) { continue; }
          c2.charged = true;
          coresCharged++;
          var gp = cellPos(n % board.w, Math.floor(n / board.w));
          burst(gp.x, gp.y, 20, { colors: [C.gold, C.cyan, C.white], spd0: 60, spd1: 240, size: 3.6 });
          ring(gp.x, gp.y, 54, C.gold, 0.5);
          score += 120 * (fever > 0 ? 2 : 1);
          pop(gp.x, gp.y - 18, '+CORE', C.gold, 12);
          SFX.core();
          triggerFever();
        }
      }
      return seen[board.ex + ',' + board.ey] === 1;
    }

    function cellPos(x, y) {
      return {
        x: layout.x + x * layout.step + layout.size / 2,
        y: layout.y + y * layout.step + layout.size / 2
      };
    }

    function triggerFever() {
      fever = FEVER_TIME;
      toast('⚡ OVERCLOCK FEVER! 8초 점수 ×2', 2);
      SFX.fever();
      shake = Math.min(10, shake + 6);
      flash = Math.min(1, flash + 0.35);
    }

    function startStage(i, keepScore) {
      stageIdx = clamp(i, 0, STAGES.length - 1);
      board = parseStage(stageIdx);
      stageTime = board.baseT;
      timeLeft = stageTime;
      if (!keepScore) { /* 점수 유지 */ }
      moves = 0;
      coresCharged = 0;
      hints = HINTS;
      fever = 0;
      clearT = 0;
      clearInfo = null;
      phase = 'play';
      stageBest = 0;
      powered = [];
      for (var k = 0; k < board.cells.length; k++) {
        board.cells[k].charged = false;
        board.cells[k].anim = 0;
        board.cells[k].flash = 0;
        board.cells[k].hintT = 0;
      }
      cursor.x = board.sx + 1;
      cursor.y = board.sy;
      layoutBoard();
      computeFlow(false);
      powered = [];
      computeFlow(false);
      burst(cellPos(board.sx, board.sy).x, cellPos(board.sx, board.sy).y, 10,
        { colors: [C.cyan, C.white], spd0: 30, spd1: 140, size: 3 });
    }

    function layoutBoard() {
      if (!board) { return; }
      var availW = VW - PAD * 2;
      var availH = BOARD_BOTTOM - BOARD_TOP;
      var step = Math.min(availW / board.w, availH / board.h);
      var size = step * 0.9;
      var bw = step * board.w;
      var bh = step * board.h;
      layout.x = (VW - bw) / 2;
      layout.y = BOARD_TOP + (availH - bh) / 2;
      layout.size = size;
      layout.step = step;
      layout.w = bw;
      layout.h = bh;
      tw = size; th = size;
    }

    function rotateCell(cx, cy, silent) {
      if (phase !== 'play' || over || paused) { return false; }
      var cell = board.at(cx, cy);
      if (!cell || cell.t === '.' || cell.t === 's' || cell.t === 'e') {
        if (cell && cell.t !== '.') { SFX.nope(); }
        return false;
      }
      var old = cell.r;
      cell.r = (cell.r + 1) % 4;
      cell.animFrom = old;
      cell.anim = 0.001;
      cell.flash = 1;
      moves++;
      score += 2 * (fever > 0 ? 2 : 1);
      if (!silent) { SFX.rotate(); }
      var pos = cellPos(cx, cy);
      burst(pos.x, pos.y, 4, { colors: [C.violet, C.cyan], spd0: 20, spd1: 90, size: 2.4, ttl: 0.4 });
      var done = computeFlow(true);
      if (done) { stageClear(); }
      return true;
    }

    function stageClear() {
      if (phase !== 'play') { return; }
      phase = 'clear';
      clearT = 1.5;
      var timeFrac = clamp(timeLeft / Math.max(1, stageTime), 0, 1);
      var base = 200 + stageIdx * 30;
      var flowNow = Math.round(timeFrac * 300);
      var eff = Math.max(0, 80 - moves * 3);
      var coreB = coresCharged * 90;
      var mult = fever > 0 ? 2 : 1;
      var total = (base + flowNow + eff + coreB) * mult;
      score += total;
      clearInfo = {
        base: base, flowNow: flowNow, eff: eff, core: coreB, mult: mult, total: total,
        timeFrac: timeFrac, cores: coresCharged
      };
      SFX.clear();
      if (flowNow > 0) { SFX.flowNow(); }
      shake = 12;
      flash = 0.8;
      var s = cellPos(board.sx, board.sy);
      var e = cellPos(board.ex, board.ey);
      burst(e.x, e.y, 34, { colors: [C.cyan, C.green, C.white, C.violet], spd0: 80, spd1: 320, size: 4.2, ttl: 0.9 });
      ring(e.x, e.y, 90, C.cyan, 0.7);
      burst(s.x, s.y, 18, { colors: [C.violet, C.cyan], spd0: 60, spd1: 220, size: 3.4 });
    }

    function nextStage() {
      if (stageIdx + 1 >= STAGES.length) {
        if (mode === 'free') {
          /* 무제한: 1스테이지로 순환 */
          startStage(0, true);
          return;
        }
        clearInfo = clearInfo || {};
        clearInfo.final = true;
        allClear();
        return;
      }
      startStage(stageIdx + 1, true);
    }

    function allClear() {
      over = true;
      phase = 'over';
      if (score > bestScore) { bestScore = score; }
      if (typeof A.setBest === 'function') { try { A.setBest(bestScore); } catch (e) { } }
      overTitle.textContent = 'ALL STAGES CLEAR';
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(bestScore);
      overRefs.stage.textContent = STAGES.length + '/' + STAGES.length;
      overRefs.cores.textContent = String(coresCharged);
      overNote.textContent = '24 스테이지 전 구간 통전 완료! 무제한 모드로 계속 도전할 수 있습니다.';
      overVeil.hidden = false;
    }

    function gameOver() {
      if (over) { return; }
      over = true;
      phase = 'over';
      if (score > bestScore) { bestScore = score; }
      if (typeof A.setBest === 'function') { try { A.setBest(bestScore); } catch (e) { } }
      overTitle.textContent = 'PLASMA LEAK';
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(bestScore);
      overRefs.stage.textContent = (stageIdx + 1) + '/' + STAGES.length;
      overRefs.cores.textContent = String(coresCharged);
      overNote.textContent = '시간이 다 되었습니다. 회전 수를 줄이면 남은 시간 보너스가 커집니다.';
      overVeil.hidden = false;
      SFX.over();
    }

    function retryStage() {
      if (over) { return; }
      startStage(stageIdx, true);
    }

    function useHint() {
      if (phase !== 'play' || hints <= 0) { SFX.nope(); if (hints <= 0) { toast('힌트를 모두 사용했습니다', 1.2); } return; }
      var best = null;
      for (var y = 0; y < board.h; y++) {
        for (var x = 0; x < board.w; x++) {
          var c = board.at(x, y);
          if (!c || c.t === '.' || c.t === 's' || c.t === 'e') { continue; }
          if (c.sol < 0 || c.r === c.sol) { continue; }
          if (!best) { best = { x: x, y: y, c: c }; }
        }
      }
      if (!best) { SFX.nope(); toast('이미 정답 배치입니다', 1.2); return; }
      hints--;
      var c2 = best.c;
      var steps = (c2.sol - c2.r + 4) % 4;
      c2.r = c2.sol;
      c2.animFrom = (c2.r - steps + 4) % 4;
      c2.anim = 0.001;
      c2.hintT = 1.6;
      moves++;
      SFX.hint();
      var p = cellPos(best.x, best.y);
      ring(p.x, p.y, 34, C.gold, 0.5);
      burst(p.x, p.y, 8, { colors: [C.gold, C.white], spd0: 30, spd1: 120, size: 2.8 });
      var done = computeFlow(true);
      if (done) { stageClear(); }
    }

    /* ---------------- 3-7. 입력 ---------------- */
    function toVirtual(e) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) / Math.max(1, rect.width) * VW,
        y: (e.clientY - rect.top) / Math.max(1, rect.height) * VH
      };
    }
    function hitCell(p) {
      if (!board) { return null; }
      var gx = Math.floor((p.x - layout.x) / layout.step);
      var gy = Math.floor((p.y - layout.y) / layout.step);
      if (gx < 0 || gy < 0 || gx >= board.w || gy >= board.h) { return null; }
      var cx = layout.x + gx * layout.step + layout.size / 2;
      var cy = layout.y + gy * layout.step + layout.size / 2;
      if (Math.abs(p.x - cx) > layout.size * 0.62 || Math.abs(p.y - cy) > layout.size * 0.62) { return null; }
      return { x: gx, y: gy };
    }

    var btnHint = { x: 24, y: VH - 74, w: 132, h: 54 };
    var btnRetry = { x: 166, y: VH - 74, w: 132, h: 54 };
    var btnInfo = { x: 308, y: VH - 74, w: 148, h: 54 };

    function onPointerDown(e) {
      if (destroyed || !started || over || paused) { return; }
      var p = toVirtual(e);
      if (pointIn(p, btnHint)) { useHint(); return; }
      if (pointIn(p, btnRetry)) { SFX.ui(); retryStage(); return; }
      if (pointIn(p, btnInfo)) { SFX.ui(); toast('START → END 로 전력이 이어지게 도관을 돌리세요', 2); return; }
      var h = hitCell(p);
      if (!h) { return; }
      cursor.x = h.x; cursor.y = h.y; cursor.on = true;
      lastCell = h.x + ',' + h.y;
      ptrDown = { id: e.pointerId };
      rotateCell(h.x, h.y, false);
      if (e.preventDefault) { e.preventDefault(); }
    }
    function onPointerMove(e) {
      if (destroyed || !ptrDown || ptrDown.id !== e.pointerId) { return; }
      var p = toVirtual(e);
      var h = hitCell(p);
      if (!h) { return; }
      var key = h.x + ',' + h.y;
      if (key === lastCell) { return; }
      lastCell = key;
      cursor.x = h.x; cursor.y = h.y; cursor.on = true;
      rotateCell(h.x, h.y, true);
    }
    function onPointerUp() { ptrDown = null; lastCell = null; }

    function pointIn(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

    function onKeyDown(e) {
      if (destroyed || !started || over) { return; }
      var k = e.key;
      if (k === 'Escape') { setPaused(!paused); return; }
      if (k === 'h' || k === 'H') { useHint(); return; }
      if (k === 'r' || k === 'R') { retryStage(); return; }
      var handled = true;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { cursor.x = clamp(cursor.x - 1, 0, board.w - 1); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { cursor.x = clamp(cursor.x + 1, 0, board.w - 1); }
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') { cursor.y = clamp(cursor.y - 1, 0, board.h - 1); }
      else if (k === 'ArrowDown' || k === 's' || k === 'S') { cursor.y = clamp(cursor.y + 1, 0, board.h - 1); }
      else if (k === ' ' || k === 'Enter' || k === 'Spacebar') { rotateCell(cursor.x, cursor.y, false); }
      else { handled = false; }
      if (handled) {
        cursor.on = true;
        if (e.preventDefault) { e.preventDefault(); }
      }
    }

    function onVisibility() {
      if (document.hidden && started && !over && phase === 'play') { setPaused(true); }
    }

    /* ---------------- 3-8. 업데이트 ---------------- */
    function update(dt) {
      time += dt;
      if (shake > 0) { shake = Math.max(0, shake - dt * 30); }
      if (flash > 0) { flash = Math.max(0, flash - dt * 2.4); }
      if (toastT > 0) { toastT -= dt; }
      if (fever > 0) { fever = Math.max(0, fever - dt); }

      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life += dt;
        if (p.life >= p.ttl) { parts.splice(i, 1); continue; }
        if (p.shape === 'ring') { continue; }
        p.vy += p.grav * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.93, dt * 60);
      }
      for (var j = dots.length - 1; j >= 0; j--) {
        var q = dots[j];
        q.life += dt;
        q.y -= dt * 26;
        if (q.life >= q.ttl) { dots.splice(j, 1); }
      }
      if (board) {
        for (var k = 0; k < board.cells.length; k++) {
          var c = board.cells[k];
          if (c.anim > 0) {
            c.anim += dt * 9;
            if (c.anim >= 1) { c.anim = 0; }
          }
          if (c.flash > 0) { c.flash = Math.max(0, c.flash - dt * 3.4); }
          if (c.hintT > 0) { c.hintT = Math.max(0, c.hintT - dt); }
        }
      }

      if (paused || over) { return; }

      if (phase === 'clear') {
        clearT -= dt;
        if (clearT <= 0) {
          if (clearInfo && clearInfo.final) { allClear(); }
          else { nextStage(); }
        }
        return;
      }

      if (phase === 'play' && mode === 'stage') {
        timeLeft -= dt;
        if (timeLeft <= 0) {
          timeLeft = 0;
          gameOver();
        }
      }

      /* 최고 기록 실시간 */
      if (score > bestScore) {
        bestScore = score;
        if (typeof A.setBest === 'function') { try { A.setBest(score); } catch (e) { } }
      }
    }

    /* ---------------- 3-9. 그리기 ---------------- */
    function drawBackdrop() {
      var g = ctx.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#050810');
      g.addColorStop(0.5, '#070a1c');
      g.addColorStop(1, '#0a0518');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);

      var r1 = ctx.createRadialGradient(VW * 0.15, VH * 0.2, 6, VW * 0.15, VH * 0.2, VW * 0.9);
      r1.addColorStop(0, 'rgba(201,167,255,0.12)');
      r1.addColorStop(1, 'rgba(201,167,255,0)');
      ctx.fillStyle = r1;
      ctx.fillRect(0, 0, VW, VH);
      var r2 = ctx.createRadialGradient(VW * 0.9, VH * 0.8, 6, VW * 0.9, VH * 0.8, VW * 0.7);
      r2.addColorStop(0, 'rgba(62,231,255,0.10)');
      r2.addColorStop(1, 'rgba(62,231,255,0)');
      ctx.fillStyle = r2;
      ctx.fillRect(0, 0, VW, VH);

      /* 원근 그리드 */
      ctx.strokeStyle = 'rgba(80,140,200,0.06)';
      ctx.lineWidth = 1;
      for (var y = 0; y < VH; y += 34) {
        ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(VW, y + 0.5); ctx.stroke();
      }
      for (var x = 0; x < VW; x += 34) {
        ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, VH); ctx.stroke();
      }
    }

    function drawBoardPanel() {
      if (!board) { return; }
      var pad = 8;
      var g = ctx.createLinearGradient(layout.x, layout.y, layout.x, layout.y + layout.h);
      g.addColorStop(0, 'rgba(12,16,38,0.86)');
      g.addColorStop(1, 'rgba(7,8,22,0.9)');
      ctx.fillStyle = g;
      rr(ctx, layout.x - pad, layout.y - pad, layout.w + pad * 2, layout.h + pad * 2, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(201,167,255,0.28)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    function drawTile(cell, cx, cy, size, x, y) {
      if (!cell || cell.t === '.') { return; }
      var isStart = cell.t === 's';
      var isEnd = cell.t === 'e';
      var lit = cell.lit;
      var ang = 0;
      if (cell.anim > 0) {
        var k = easeOutCubic(cell.anim);
        ang = ((cell.animFrom + (1 - k)) % 4) * (Math.PI / 2);
        if (cell.anim >= 1) { ang = 0; }
      }
      var baseAng = ang;

      /* 타일 바탕 */
      ctx.save();
      ctx.translate(cx, cy);
      var tw2 = size * 0.92;
      var tg = ctx.createLinearGradient(-tw2 / 2, -tw2 / 2, tw2 / 2, tw2 / 2);
      if (isEnd) {
        tg.addColorStop(0, lit ? 'rgba(62,231,255,0.22)' : 'rgba(24,30,58,0.9)');
        tg.addColorStop(1, lit ? 'rgba(58,90,160,0.3)' : 'rgba(12,16,36,0.95)');
      } else if (isStart) {
        tg.addColorStop(0, 'rgba(201,167,255,0.24)');
        tg.addColorStop(1, 'rgba(60,40,110,0.55)');
      } else {
        tg.addColorStop(0, 'rgba(18,24,50,0.95)');
        tg.addColorStop(1, 'rgba(10,14,32,0.98)');
      }
      ctx.fillStyle = tg;
      rr(ctx, -tw2 / 2, -tw2 / 2, tw2, tw2, size * 0.2);
      ctx.fill();
      ctx.strokeStyle = isEnd ? 'rgba(62,231,255,0.55)' : isStart ? 'rgba(201,167,255,0.55)' : 'rgba(96,120,180,0.22)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      if (cell.hintT > 0) {
        ctx.strokeStyle = 'rgba(255,209,102,' + (0.4 + 0.4 * Math.sin(time * 12)).toFixed(2) + ')';
        ctx.lineWidth = 2;
        rr(ctx, -tw2 / 2 - 1, -tw2 / 2 - 1, tw2 + 2, tw2 + 2, size * 0.2);
        ctx.stroke();
      }

      /* 도관 */
      ctx.save();
      ctx.rotate(baseAng);
      var bits = BASE[cell.t] || 0;
      if (isStart) { bits = BASE.s; }
      if (isEnd) { bits = BASE.e; }
      var half = tw2 / 2;
      var lw = size * (isStart || isEnd ? 0.24 : 0.2);
      var lineCol = lit ? C.cyan : 'rgba(142,176,228,0.78)';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      var dirs = [];
      if (bits & N) { dirs.push([0, -1]); }
      if (bits & E) { dirs.push([1, 0]); }
      if (bits & S) { dirs.push([0, 1]); }
      if (bits & W) { dirs.push([-1, 0]); }

      if (lit) {
        ctx.save();
        ctx.shadowColor = C.cyan;
        ctx.shadowBlur = size * 0.4;
        ctx.strokeStyle = 'rgba(62,231,255,0.95)';
        ctx.lineWidth = lw;
        for (var i = 0; i < dirs.length; i++) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(dirs[i][0] * half, dirs[i][1] * half);
          ctx.stroke();
        }
        ctx.restore();
        /* 흐르는 에너지 */
        ctx.fillStyle = 'rgba(230,255,255,0.95)';
        for (var j = 0; j < dirs.length; j++) {
          var ph = ((time * 1.5 + x * 0.12 + y * 0.09 + j * 0.35) % 1);
          var px = dirs[j][0] * half * ph;
          var py = dirs[j][1] * half * ph;
          ctx.beginPath();
          ctx.arc(px, py, size * 0.035, 0, TAU);
          ctx.fill();
        }
      }

      ctx.strokeStyle = lineCol;
      ctx.lineWidth = lw;
      for (var k = 0; k < dirs.length; k++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(dirs[k][0] * half, dirs[k][1] * half);
        ctx.stroke();
      }

      /* 중심 노드 */
      if (!isStart && !isEnd) {
        ctx.fillStyle = lit ? 'rgba(230,255,255,0.95)' : 'rgba(140,170,215,0.8)';
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.075, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      /* 발전기 */
      if (isStart) {
        ctx.save();
        ctx.rotate(time * 0.9);
        ctx.strokeStyle = 'rgba(201,167,255,0.9)';
        ctx.lineWidth = 2;
        for (var s = 0; s < 3; s++) {
          ctx.beginPath();
          ctx.arc(0, 0, size * (0.22 + s * 0.05), s * 2.1, s * 2.1 + 1.5);
          ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = '#f0e9ff';
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.13, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#7a4fff';
        ctx.font = '800 ' + Math.round(size * 0.2) + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⚡', 0, 0.5);
      }

      /* 리액터 */
      if (isEnd) {
        var pulse = 0.6 + 0.4 * Math.sin(time * (lit ? 7 : 2.4));
        ctx.save();
        if (lit) {
          ctx.shadowColor = C.cyan;
          ctx.shadowBlur = 22 * pulse;
        }
        ctx.fillStyle = lit ? 'rgba(120,245,255,0.95)' : 'rgba(70,110,160,0.7)';
        ctx.beginPath();
        ctx.moveTo(0, -size * 0.2);
        ctx.lineTo(size * 0.17, 0);
        ctx.lineTo(0, size * 0.2);
        ctx.lineTo(-size * 0.17, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = lit ? '#eaffff' : 'rgba(150,200,235,0.6)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
        if (lit) {
          ctx.strokeStyle = 'rgba(62,231,255,' + (0.4 * pulse).toFixed(2) + ')';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, size * (0.3 + 0.12 * pulse), 0, TAU);
          ctx.stroke();
        }
      }

      /* 코어 노드 */
      if (cell.core) {
        var charged = !!cell.charged;
        ctx.save();
        if (charged) { ctx.shadowColor = C.gold; ctx.shadowBlur = 14; }
        ctx.fillStyle = charged ? C.gold : 'rgba(255,209,102,0.35)';
        ctx.beginPath();
        for (var h = 0; h < 6; h++) {
          var a2 = (h / 6) * TAU - Math.PI / 2;
          var rx = Math.cos(a2) * size * 0.11;
          var ry = Math.sin(a2) * size * 0.11;
          if (h === 0) { ctx.moveTo(rx, ry); } else { ctx.lineTo(rx, ry); }
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        if (!charged && cell.lit) {
          ctx.strokeStyle = 'rgba(255,209,102,0.8)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }

      if (cell.flash > 0) {
        ctx.fillStyle = 'rgba(62,231,255,' + (cell.flash * 0.25).toFixed(3) + ')';
        rr(ctx, -tw2 / 2, -tw2 / 2, tw2, tw2, size * 0.2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawBoard() {
      if (!board) { return; }
      drawBoardPanel();
      for (var y = 0; y < board.h; y++) {
        for (var x = 0; x < board.w; x++) {
          var cell = board.at(x, y);
          var pos = cellPos(x, y);
          drawTile(cell, pos.x, pos.y, layout.size, x, y);
        }
      }
      /* 커서 */
      if (cursor.on && !over) {
        var cp = cellPos(cursor.x, cursor.y);
        ctx.strokeStyle = 'rgba(255,209,102,' + (0.5 + 0.3 * Math.sin(time * 8)).toFixed(2) + ')';
        ctx.lineWidth = 1.6;
        rr(ctx, cp.x - layout.size / 2 - 2, cp.y - layout.size / 2 - 2, layout.size + 4, layout.size + 4, layout.size * 0.24);
        ctx.stroke();
      }
      /* 클리어 오버레이 */
      if (phase === 'clear' && clearInfo) {
        var a = clamp(clearT * 1.6, 0, 1);
        ctx.globalAlpha = a * 0.92;
        var bw = 326, bh = 158;
        var bx = VW / 2 - bw / 2, by = VH * 0.42 - bh / 2;
        ctx.fillStyle = 'rgba(5,10,24,0.94)';
        rr(ctx, bx, by, bw, bh, 18); ctx.fill();
        ctx.strokeStyle = 'rgba(62,231,255,0.6)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.globalAlpha = a;
        ctx.fillStyle = '#dffcff';
        ctx.font = '800 20px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(clearInfo.final ? 'ALL STAGES CLEAR' : 'STAGE CLEAR', VW / 2, by + 30);
        ctx.fillStyle = C.gold;
        ctx.font = '800 26px ' + FONT;
        ctx.fillText('+' + fmt(clearInfo.total), VW / 2, by + 66);
        ctx.font = '700 9.5px ' + FONT;
        ctx.fillStyle = 'rgba(180,215,240,0.9)';
        ctx.fillText('FLOW NOW +' + fmt(clearInfo.flowNow) + '  ·  EFF +' + fmt(clearInfo.eff), VW / 2, by + 92);
        ctx.fillText('CORE +' + fmt(clearInfo.core) + (clearInfo.mult > 1 ? '  ·  FEVER ×2' : ''), VW / 2, by + 107);
        ctx.fillStyle = 'rgba(140,175,205,0.8)';
        ctx.font = '700 9px ' + FONT;
        ctx.fillText('다음 스테이지…', VW / 2, by + 128);
        ctx.globalAlpha = 1;
      }
    }

    function drawFx() {
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var k = 1 - p.life / p.ttl;
        if (p.shape === 'ring') {
          ctx.globalAlpha = Math.max(0, k * 0.9);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(0.6, p.size * k);
          ctx.beginPath();
          ctx.arc(p.x, p.y, lerp(p.r0 || 3, p.r1 || 40, 1 - k), 0, TAU);
          ctx.stroke();
        } else {
          ctx.globalAlpha = Math.max(0, k);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.4, p.size * (0.35 + k * 0.8)), 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      for (var j = 0; j < dots.length; j++) {
        var q = dots[j];
        var qk = 1 - q.life / q.ttl;
        ctx.globalAlpha = Math.max(0, Math.min(1, qk * 1.6));
        ctx.fillStyle = q.color;
        ctx.font = '800 ' + q.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(q.text, q.x, q.y);
      }
      ctx.globalAlpha = 1;
    }

    function drawHud() {
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H);
      g.addColorStop(0, 'rgba(8,8,26,0.97)');
      g.addColorStop(1, 'rgba(8,8,26,0.84)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H);
      ctx.fillStyle = 'rgba(201,167,255,0.5)';
      ctx.fillRect(0, HUD_H - 1.5, VW, 1.5);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(201,167,255,0.95)';
      ctx.font = '800 11px ' + FONT;
      ctx.fillText('STAGE ' + (stageIdx + 1) + '/' + STAGES.length + (mode === 'free' ? ' · ♾' : ''), 14, 18);

      ctx.fillStyle = 'rgba(225,240,255,0.96)';
      ctx.font = '800 18px ' + FONT;
      ctx.fillText(fmt(score), 14, 40);
      ctx.fillStyle = 'rgba(150,180,210,0.75)';
      ctx.font = '700 8px ' + FONT;
      ctx.fillText('SCORE · BEST ' + fmt(bestScore), 14, 55);

      /* 타이머 / 플라즈마 */
      var bx = 14, by = 68, bw = VW - 28, bh = 9;
      var frac = mode === 'free' ? 0 : clamp(timeLeft / Math.max(1, stageTime), 0, 1);
      ctx.fillStyle = 'rgba(62,231,255,0.12)';
      rr(ctx, bx, by, bw, bh, 5); ctx.fill();
      var fg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      fg.addColorStop(0, frac < 0.25 ? C.red : C.violet);
      fg.addColorStop(1, frac < 0.25 ? C.ember : C.cyan);
      ctx.fillStyle = fg;
      rr(ctx, bx, by, Math.max(0, bw * (mode === 'free' ? 1 : frac)), bh, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(160,190,235,0.3)';
      ctx.lineWidth = 1;
      rr(ctx, bx, by, bw, bh, 5); ctx.stroke();

      ctx.fillStyle = 'rgba(160,195,225,0.85)';
      ctx.font = '700 8.5px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText(mode === 'free' ? '♾ 무제한 연습' : '⏱ ' + Math.ceil(timeLeft) + 's', bx, by + 22);
      ctx.textAlign = 'center';
      ctx.fillText('MOVES ' + moves, VW / 2, by + 22);
      ctx.textAlign = 'right';
      ctx.fillStyle = coresCharged > 0 ? C.gold : 'rgba(160,195,225,0.85)';
      ctx.fillText('CORE ' + coresCharged + '/' + totalCores, VW - 14, by + 22);

      if (fever > 0) {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,209,102,0.95)';
        ctx.font = '800 12px ' + FONT;
        ctx.fillText('⚡ OVERCLOCK FEVER ' + fever.toFixed(1) + 's ×2', VW / 2, 28);
      }
    }

    function drawBottom() {
      var btns = [
        { r: btnHint, label: '💡 힌트', sub: hints + '회', on: hints > 0 && phase === 'play', col: C.gold },
        { r: btnRetry, label: '↺ 스테이지', sub: 'R', on: !over, col: C.violet },
        { r: btnInfo, label: 'ℹ 규칙', sub: 'START→END', on: true, col: C.cyan }
      ];
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i].r;
        ctx.fillStyle = 'rgba(10,14,34,0.85)';
        rr(ctx, b.x, b.y, b.w, b.h, 13); ctx.fill();
        ctx.strokeStyle = hexA(btns[i].col, btns[i].on ? 0.55 : 0.18);
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = btns[i].on ? '#eaf9ff' : 'rgba(150,170,195,0.5)';
        ctx.font = '800 12.5px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(btns[i].label, b.x + b.w / 2, b.y + 20);
        ctx.fillStyle = btns[i].on ? 'rgba(160,195,225,0.75)' : 'rgba(140,160,185,0.4)';
        ctx.font = '700 8.5px ' + FONT;
        ctx.fillText(btns[i].sub, b.x + b.w / 2, b.y + 38);
      }
    }

    function drawBanners() {
      if (toastT > 0 && toastMsg) {
        ctx.globalAlpha = Math.min(1, toastT * 2.2);
        ctx.font = '700 11px ' + FONT;
        var w = ctx.measureText(toastMsg).width + 26;
        ctx.fillStyle = 'rgba(8,10,30,0.94)';
        rr(ctx, VW / 2 - w / 2, HUD_H + 4, w, 26, 13); ctx.fill();
        ctx.strokeStyle = 'rgba(201,167,255,0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#eaf0ff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(toastMsg, VW / 2, HUD_H + 17);
        ctx.globalAlpha = 1;
      }
    }

    function draw() {
      var sx = 0, sy = 0;
      if (shake > 0.2) { sx = rand(-shake, shake); sy = rand(-shake, shake); }
      ctx.save();
      ctx.translate(sx, sy);
      drawBackdrop();
      drawBoard();
      drawFx();
      drawHud();
      if (!over) { drawBottom(); }
      drawBanners();
      if (flash > 0.01) {
        ctx.fillStyle = 'rgba(255,255,255,' + (flash * 0.2).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      ctx.restore();
    }

    /* ---------------- 3-10. 생명주기 ---------------- */
    function setPaused(v) {
      if (!started || over) { pauseVeil.hidden = true; return; }
      paused = !!v;
      pauseVeil.hidden = !paused;
    }

    function startRun() {
      score = 0;
      stageIdx = 0;
      fever = 0;
      over = false;
      phase = 'play';
      started = true;
      parts.length = 0; dots.length = 0;
      startVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      paused = false;
      startStage(0, false);
      if (typeof A.addPlay === 'function') { try { A.addPlay(); } catch (e) { } }
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      try { SFX.dispose(); } catch (e) { }
      try { if (styleEl && styleEl.parentNode) { styleEl.parentNode.removeChild(styleEl); } } catch (e) { }
      try { if (host && host.parentNode) { host.parentNode.removeChild(host); } } catch (e) { }
      if (typeof A.setPauseHandler === 'function') {
        try { A.setPauseHandler(null); } catch (e) { }
      }
      parts.length = 0; dots.length = 0; powered.length = 0;
      board = null;
    }

    function resize() {
      var box = host.getBoundingClientRect();
      var W = Math.max(120, Math.floor(box.width || VW));
      var H = Math.max(200, Math.floor(box.height || VH));
      var scale = Math.min(W / VW, H / VH);
      var cssW = Math.floor(VW * scale);
      var cssH = Math.floor(VH * scale);
      var dprCap = (Number(A.multiPlayers) || 1) >= 3 ? 1.15 : 1.5;
      var dpr = Math.min(dprCap, window.devicePixelRatio || 1);
      if (cssW < 300) { dpr = Math.min(dpr, 1.3); }
      if (cssW > 640) { dpr = Math.min(dpr, 1.25); }
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      ctx.imageSmoothingEnabled = true;
      layoutBoard();
    }

    var fpsFrames = 0, fpsAcc = 0, fpsAvg = 60;

    var loop = function (ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var rdt = Math.min(0.05, (ts - lastTs) / 1000);
      if (rdt < 0) { rdt = 0; }
      lastTs = ts;
      fpsFrames++;
      fpsAcc += rdt;
      if (fpsAcc >= 0.5) { fpsAvg = fpsFrames / fpsAcc; fpsFrames = 0; fpsAcc = 0; }
      if (paused) { draw(); return; }
      update(rdt);
      draw();
    };

    /* ---------------- 3-11. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () {
      SFX.unlock(); SFX.ui(); startRun();
    });
    modeStage.addEventListener('click', function () {
      mode = 'stage';
      modeStage.classList.add('on'); modeFree.classList.remove('on');
      SFX.ui();
    });
    modeFree.addEventListener('click', function () {
      mode = 'free';
      modeFree.classList.add('on'); modeStage.classList.remove('on');
      SFX.ui();
    });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); retryStage(); });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); startRun(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }
    if (typeof A.best === 'number') { bestScore = A.best; }

    board = parseStage(0);
    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-12. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        return {
          phase: phase, score: Math.round(score), best: Math.round(bestScore),
          stage: stageIdx + 1, stages: STAGES.length, mode: mode,
          timeLeft: Math.round(timeLeft * 10) / 10, stageTime: stageTime,
          moves: moves, hints: hints, cores: coresCharged, totalCores: totalCores,
          powered: poweredCount, fever: Math.round(fever * 10) / 10,
          solved: powered.indexOf((board.ex + ',' + board.ey)) >= 0,
          w: board.w, h: board.h, paused: paused, over: over, fps: Math.round(fpsAvg)
        };
      },
      __qaStart: function (i) {
        if (!started) { startRun(); } else { over = false; overVeil.hidden = true; phase = 'play'; }
        if (typeof i === 'number') { startStage(i, true); }
        return this.__qa();
      },
      __qaSet: function (i) { startStage(i, true); return this.__qa(); },
      __qaRot: function (x, y, n) {
        for (var k = 0; k < (n || 1); k++) { rotateCell(x, y, true); }
        return this.__qa();
      },
      __qaSolve: function () {
        /* 정답 회전으로 한 번에 맞춘 뒤 통전 확인 */
        for (var y = 0; y < board.h; y++) {
          for (var x = 0; x < board.w; x++) {
            var c = board.at(x, y);
            if (!c || c.t === '.' || c.t === 's' || c.t === 'e') { continue; }
            if (c.sol >= 0) { c.r = c.sol; }
          }
        }
        var done = computeFlow(true);
        if (done) { stageClear(); }
        return this.__qa();
      },
      __qaSolveN: function (n) {
        var count = 0;
        for (var y = 0; y < board.h && count < n; y++) {
          for (var x = 0; x < board.w && count < n; x++) {
            var c = board.at(x, y);
            if (!c || c.t === '.' || c.t === 's' || c.t === 'e') { continue; }
            if (c.sol >= 0 && c.r !== c.sol) { c.r = c.sol; count++; }
          }
        }
        var done = computeFlow(true);
        if (done) { stageClear(); }
        return this.__qa();
      },
      __qaHint: function () { useHint(); return this.__qa(); },
      __qaClear: function () { phase = 'play'; this.__qaSolve(); return this.__qa(); },
      __qaNext: function () { nextStage(); return this.__qa(); },
      __qaOver: function () { timeLeft = 0; gameOver(); return this.__qa(); },
      __qaFlow: function () {
        var out = [];
        for (var y = 0; y < board.h; y++) {
          var row = '';
          for (var x = 0; x < board.w; x++) {
            var c = board.at(x, y);
            row += (c.lit ? '#' : (c.t === '.' ? '.' : 'o'));
          }
          out.push(row);
        }
        return out;
      },
      __qaBoard: function () {
        return {
          w: board.w, h: board.h, sx: board.sx, sy: board.sy, ex: board.ex, ey: board.ey,
          cells: board.cells.map(function (c) { return { t: c.t, r: c.r, sol: c.sol, core: !!c.core, lit: !!c.lit, charged: !!c.charged }; })
        };
      },
      __qaCellXY: function (x, y) {
        var p = cellPos(x, y);
        return { x: p.x, y: p.y, size: layout.size };
      },
      __qaFree: function (v) { mode = v ? 'free' : 'stage'; return this.__qa(); }
    };
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록 · 카드 프리뷰
   * ========================================================================== */
  GL.register({
    id: 'neon-pipes',
    title: '네온 파이프 커넥트: 에너지 루프',
    name: '네온 파이프 커넥트: 에너지 루프',
    icon: '\uD83D\uDD0C',
    genre: '퍼즐',
    isNew: false,
    create: create,
    desc: '발전기(START)에서 리액터(END)까지 네온 도관(직선·ㄱ자·T자·십자)을 탭으로 90° 회전시켜 전력을 연결하는 24 스테이지 퍼즐! 모든 스테이지의 정답 경로는 생성 단계에서 통전 BFS로 검증했습니다. 플라즈마 게이지가 차기 전에 이으면 FLOW NOW! 남은 게이지 보너스, 보너스 코어 노드를 통전시키면 ⚡ OVERCLOCK FEVER 8초(점수 ×2 + 전격 스파크). 힌트 3회·스테이지 리셋·무제한 연습 모드, 제한시간 종료 시 결과 카드까지.',
    accents: ['#c9a7ff', '#3ee7ff'],
    keywords: '퍼즐 파이프 배관 연결 전력 전기 회전 도관 플라즈마 코어 피버 스테이지 두뇌 4인 동시대전 릴레이 pipes plumber rotate connect energy puzzle',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: function (c2, w, h, time) {
      var t = (time || 0) / 1000;
      var bg = c2.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#05060f');
      bg.addColorStop(0.55, '#0a0824');
      bg.addColorStop(1, '#0b0518');
      c2.fillStyle = bg;
      c2.fillRect(0, 0, w, h);

      var rg = c2.createRadialGradient(w * 0.5, h * 0.4, 4, w * 0.5, h * 0.4, w * 0.8);
      rg.addColorStop(0, 'rgba(201,167,255,0.2)');
      rg.addColorStop(1, 'rgba(201,167,255,0)');
      c2.fillStyle = rg;
      c2.fillRect(0, 0, w, h);

      var cols = 5, rows = 6;
      var step = Math.min(w / (cols + 1.2), h / (rows + 1.6));
      var ox = w / 2 - (cols * step) / 2;
      var oy = h * 0.16;

      var grid = [
        'L1..S0.',
        'S3L0.L1',
        '.S2S1S2',
        'L2..L3.',
        'S0L0S1S0',
        '.L1..S2'
      ];

      function bitsOf(ch) {
        var b = { S: 5, L: 3, T: 7, X: 15, s: 2, e: 8 }[ch] || 0;
        return b;
      }
      function rot(b, r) {
        for (var i = 0; i < r; i++) {
          var nb = 0;
          if (b & 1) { nb |= 2; }
          if (b & 2) { nb |= 4; }
          if (b & 4) { nb |= 8; }
          if (b & 8) { nb |= 1; }
          b = nb;
        }
        return b;
      }

      var lit = ['0,2', '1,2', '2,2', '2,1', '2,0', '3,2', '4,2', '4,3'];
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var ch = (grid[r] || '')[c];
          if (!ch || ch === '.') { continue; }
          var type = /\d/.test(ch) ? ch[0] : ch;
          var rr2 = /\d/.test(ch) ? parseInt(ch[1], 10) : 0;
          var cx = ox + c * step + step / 2;
          var cy = oy + r * step + step / 2;
          var on = lit.indexOf(c + ',' + r) >= 0;
          c2.fillStyle = 'rgba(16,20,44,0.9)';
          c2.beginPath();
          var rad = step * 0.16;
          c2.moveTo(cx - step * 0.46 + rad, cy - step * 0.46);
          c2.lineTo(cx + step * 0.46 - rad, cy - step * 0.46);
          c2.quadraticCurveTo(cx + step * 0.46, cy - step * 0.46, cx + step * 0.46, cy - step * 0.46 + rad);
          c2.lineTo(cx + step * 0.46, cy + step * 0.46 - rad);
          c2.quadraticCurveTo(cx + step * 0.46, cy + step * 0.46, cx + step * 0.46 - rad, cy + step * 0.46);
          c2.lineTo(cx - step * 0.46 + rad, cy + step * 0.46);
          c2.quadraticCurveTo(cx - step * 0.46, cy + step * 0.46, cx - step * 0.46, cy + step * 0.46 - rad);
          c2.lineTo(cx - step * 0.46, cy - step * 0.46 + rad);
          c2.quadraticCurveTo(cx - step * 0.46, cy - step * 0.46, cx - step * 0.46 + rad, cy - step * 0.46);
          c2.fill();
          c2.strokeStyle = on ? 'rgba(62,231,255,0.5)' : 'rgba(96,120,180,0.22)';
          c2.lineWidth = 1;
          c2.stroke();

          var b = rot(bitsOf(type), rr2);
          c2.save();
          c2.translate(cx, cy);
          if (on) { c2.shadowColor = '#3ee7ff'; c2.shadowBlur = 10; }
          c2.strokeStyle = on ? '#7df3ff' : 'rgba(140,165,215,0.7)';
          c2.lineWidth = step * 0.16;
          c2.lineCap = 'round';
          var half = step * 0.46;
          var dirs = [];
          if (b & 1) {
            dirs.push([0, -1]);
          }
          if (b & 2) {
            dirs.push([1, 0]);
          }
          if (b & 4) {
            dirs.push([0, 1]);
          }
          if (b & 8) {
            dirs.push([-1, 0]);
          }
          for (var d2 = 0; d2 < dirs.length; d2++) {
            c2.beginPath();
            c2.moveTo(0, 0);
            c2.lineTo(dirs[d2][0] * half, dirs[d2][1] * half);
            c2.stroke();
          }
          c2.restore();

          if (on) {
            var ph = (t * 1.4 + c * 0.2 + r * 0.13) % 1;
            c2.fillStyle = 'rgba(235,255,255,0.95)';
            c2.beginPath();
            c2.arc(cx + half * 0.6 * (ph * 2 - 1), cy, step * 0.05, 0, Math.PI * 2);
            c2.fill();
          }
        }
      }

      /* 발전기 링 */
      var gx = ox + step / 2, gy = oy + 2 * step + step / 2;
      c2.strokeStyle = 'rgba(201,167,255,0.85)';
      c2.lineWidth = 2;
      for (var k = 0; k < 2; k++) {
        c2.beginPath();
        c2.arc(gx, gy, step * (0.3 + k * 0.09), t * 1.2 + k * 2.2, t * 1.2 + k * 2.2 + 1.6);
        c2.stroke();
      }
      /* 리액터 */
      var ex = ox + 4 * step + step / 2, ey = oy + 3 * step + step / 2;
      c2.save();
      c2.shadowColor = '#3ee7ff';
      c2.shadowBlur = 14 + Math.sin(t * 4) * 6;
      c2.fillStyle = 'rgba(150,250,255,0.95)';
      c2.beginPath();
      c2.moveTo(ex, ey - step * 0.26);
      c2.lineTo(ex + step * 0.22, ey);
      c2.lineTo(ex, ey + step * 0.26);
      c2.lineTo(ex - step * 0.22, ey);
      c2.closePath();
      c2.fill();
      c2.restore();
    }
  });
})();
