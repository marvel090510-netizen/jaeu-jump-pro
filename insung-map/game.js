/* ============================================================
   인성맵 😈 v19 — Day6 타격감·진행도·사운드 대개편 (30 스테이지 · 5월드 · 다층 패럴랙스 배경)
   v18의 절차형 벡터 고양이·30스테이지·5월드·황금 별·체크포인트를 그대로 보존하고
   + 스쿼시&스트레치 강화 · 벽 슬라이드/벽차기 · 착지/대시(출발) 먼지 퍼프 · 사망/함정 마이크로 히트스톱·셰이크·파편
   + 함정 발동 전 예고 강화(가시 바닥 점멸·프레스 착탄 지점·레이저 점화 예고·경고 틱음)
   + 스테이지 선택 카드: 클리어·황금 별·최소 데스·최단 시간 · 결과 오버레이(시간/데스/별/다음·재시도)
   + 절차형 SFX + 월드별 가벼운 루프 BGM(음소거 연동, 첫 탭 후 재생)
   + HUD/버튼 44px·겹침 0 · 세로 회전 안내 · 60fps
   ============================================================ */
(() => {
'use strict';

// ---------- DOM / canvas ----------
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d', { alpha: false });
let W = 844, H = 390, DPR = 2;          // CSS px / devicePixelRatio(cap 2)
let scale = 0.78;                        // CSS px per world unit
let S = 1.56;                            // device px per world unit (scale*DPR)
let viewW = 1082;                        // world units visible horizontally

// ---------- world constants ----------
const VH = 500;                 // visible world height (world y: 0 .. 500)
const CY = 70;                  // ceiling bottom surface
const FY = 420;                 // floor top surface
const PW = 26, PH = 34;         // player hitbox
const GRAV = 2300;
const MAXV = 268;
const ACC = 2900, DEC = 3400, AIR_ACC = 2300;
const JUMP_V = 775;
const JUMP_CUT = 0.42;
const COYOTE_T = 0.11, BUFFER_T = 0.12;
const MAX_FALL = 1150;
const SPRING_V = 1180;
const DOOR_W = 74, DOOR_H = 104;
const RESPAWN_T = 0.18;               // ultra-fast zero-friction respawn (hitstop + 0.145)
const HITSTOP_T = 0.042;              // death micro hitstop (crush is a bit longer)
const WALL_SLIDE_V = 195;             // wall slide fall speed cap
const WALL_KICK_VX = 300, WALL_KICK_VY = 738; // wall kick push / launch
const TAU = Math.PI * 2;

// ---------- helpers ----------
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const approach = (v, t, d) => (v < t ? Math.min(v + d, t) : Math.max(v - d, t));
const easeOutCubic = k => 1 - Math.pow(1 - k, 3);
const easeInQuad = k => k * k;
const easeOutQuad = k => 1 - (1 - k) * (1 - k);
const easeInOutQuad = k => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const easeOutBack = k => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const ov = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const ov2 = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

function rr(c, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function archPath(c, x, y, w, h) {
  const r = w / 2;
  c.beginPath();
  c.moveTo(x, y + h);
  c.lineTo(x, y + r);
  c.arc(x + r, y + r, r, Math.PI, 0, false);
  c.lineTo(x + w, y + h);
  c.closePath();
}

const F_TITLE = '"InsungTitle","Black Han Sans",sans-serif';
const F_UI = '"InsungUI","Jua","Pretendard",sans-serif';

// ---------- palettes (스테이지 그룹별 색면 팔레트) ----------
const PAL = {
  cream: {
    bg: '#F4E8D4', sun: '#EAD3AE', ridge: '#E5D0B1', arch: '#E0C8A4', archLine: '#CDB18A', pat: 'hatch',
    terr: '#C9613A', terrHi: '#EA8E68', terrLo: '#8A3C21', terrInk: '#3B1E14',
    ink: '#2E1B12', shadow: 'rgba(58,30,20,0.20)',
    spike: '#F4F6F8', spikeHi: '#FFFFFF', spikeLo: '#B6C0C8', spikeInk: '#2E1B12',
    accent: '#F6B93B', accentHi: '#FFD66B', accentLo: '#C98A1A',
    danger: '#E5484D', dangerHi: '#FF8A8F',
    signBg: '#FFF8EA', signInk: '#2E1B12', post: '#8A3C21',
    hud: '#2E1B12', hudDim: 'rgba(46,27,18,0.55)', pill: '#FFF8EA', pillInk: '#2E1B12',
    doorFrame: '#8A3C21', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#3B1E14',
    metal: '#DDE3E8', metalLo: '#9AA5AE',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#8A3C21', beltArrow: '#F4E8D4',
  },
  mint: {
    bg: '#DCEFE8', sun: '#C7E6DB', ridge: '#BFE0D3', arch: '#B2D8C9', archLine: '#93C3B1', pat: 'dots',
    terr: '#3E5C66', terrHi: '#658B98', terrLo: '#263B42', terrInk: '#12252B',
    ink: '#12252B', shadow: 'rgba(18,37,43,0.20)',
    spike: '#F4F6F8', spikeHi: '#FFFFFF', spikeLo: '#B6C0C8', spikeInk: '#12252B',
    accent: '#F6B93B', accentHi: '#FFD66B', accentLo: '#C98A1A',
    danger: '#F0563B', dangerHi: '#FF8A73',
    signBg: '#FBFFFD', signInk: '#12252B', post: '#263B42',
    hud: '#12252B', hudDim: 'rgba(18,37,43,0.55)', pill: '#F4FFFB', pillInk: '#12252B',
    doorFrame: '#263B42', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#12252B',
    metal: '#DDE3E8', metalLo: '#9AA5AE',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#263B42', beltArrow: '#DCEFE8',
  },
  mustard: {
    bg: '#F6E7BF', sun: '#EED88E', ridge: '#E9D48F', arch: '#E3C97E', archLine: '#CDB062', pat: 'seams',
    terr: '#1F2D4E', terrHi: '#3B5185', terrLo: '#101A30', terrInk: '#0B1222',
    ink: '#0B1222', shadow: 'rgba(11,18,34,0.22)',
    spike: '#E9604F', spikeHi: '#FF9C8C', spikeLo: '#A93A2D', spikeInk: '#0B1222',
    accent: '#E8A81C', accentHi: '#FFD05A', accentLo: '#A9760E',
    danger: '#E4453A', dangerHi: '#FF8078',
    signBg: '#FFF9E6', signInk: '#0B1222', post: '#101A30',
    hud: '#0B1222', hudDim: 'rgba(11,18,34,0.55)', pill: '#FFF9E6', pillInk: '#0B1222',
    doorFrame: '#101A30', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#0B1222',
    metal: '#E6E9ED', metalLo: '#9AA5AE',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#101A30', beltArrow: '#F6E7BF',
  },
  coral: {
    bg: '#F5E3DC', sun: '#EFCFC4', ridge: '#ECC9BD', arch: '#E6BEB1', archLine: '#D19F8F', pat: 'stripes',
    terr: '#3A3A40', terrHi: '#62626E', terrLo: '#1F1F24', terrInk: '#15151A',
    ink: '#15151A', shadow: 'rgba(21,21,26,0.24)',
    spike: '#F4F6F8', spikeHi: '#FFFFFF', spikeLo: '#B6C0C8', spikeInk: '#15151A',
    accent: '#FFC93C', accentHi: '#FFE08A', accentLo: '#C79418',
    danger: '#FF5A46', dangerHi: '#FF9387',
    signBg: '#FFF8F5', signInk: '#15151A', post: '#1F1F24',
    hud: '#15151A', hudDim: 'rgba(21,21,26,0.55)', pill: '#FFF5F0', pillInk: '#15151A',
    doorFrame: '#1F1F24', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#15151A',
    metal: '#DDE3E8', metalLo: '#9AA5AE',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#1F1F24', beltArrow: '#F5E3DC',
  },
  signal: {
    bg: '#F4EFE4', sun: '#EBDCC6', ridge: '#E8D5B8', arch: '#E0C8A8', archLine: '#C9A984', pat: 'seams',
    terr: '#E23D32', terrHi: '#FF6E61', terrLo: '#9A221B', terrInk: '#3A0F0C',
    ink: '#2A1210', shadow: 'rgba(58,15,12,0.22)',
    spike: '#F4F6F8', spikeHi: '#FFFFFF', spikeLo: '#B6C0C8', spikeInk: '#2A1210',
    accent: '#FFC93C', accentHi: '#FFE08A', accentLo: '#C79418',
    danger: '#2A1210', dangerHi: '#5A2B26',
    signBg: '#FFFBF2', signInk: '#2A1210', post: '#9A221B',
    hud: '#2A1210', hudDim: 'rgba(42,18,16,0.55)', pill: '#FFFBF2', pillInk: '#2A1210',
    doorFrame: '#9A221B', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#2A1210',
    metal: '#E6E9ED', metalLo: '#9AA5AE',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#9A221B', beltArrow: '#F4EFE4',
  },
  plum: {
    bg: '#EDE6F5', sun: '#DCD0EC', ridge: '#D7C8EA', arch: '#CEBCE4', archLine: '#B29ACF', pat: 'dots',
    terr: '#57346E', terrHi: '#7F54A0', terrLo: '#331B45', terrInk: '#1D0E2B',
    ink: '#1D0E2B', shadow: 'rgba(29,14,43,0.22)',
    spike: '#F4F6F8', spikeHi: '#FFFFFF', spikeLo: '#B6C0C8', spikeInk: '#1D0E2B',
    accent: '#FFC93C', accentHi: '#FFE08A', accentLo: '#C79418',
    danger: '#FF4D6D', dangerHi: '#FF8FA4',
    signBg: '#FDF8FF', signInk: '#1D0E2B', post: '#331B45',
    hud: '#1D0E2B', hudDim: 'rgba(29,14,43,0.55)', pill: '#FBF3FF', pillInk: '#1D0E2B',
    doorFrame: '#331B45', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#1D0E2B',
    metal: '#E6E9ED', metalLo: '#9AA5AE',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#331B45', beltArrow: '#EDE6F5',
  },
  lavender: {
    bg: '#E6DEF4', sun: '#D0C2EA', ridge: '#D9CCEE', arch: '#C9B8E5', archLine: '#A98DD2', pat: 'hatch',
    terr: '#5A3576', terrHi: '#8458A8', terrLo: '#361D4A', terrInk: '#1D0E2B',
    ink: '#1D0E2B', shadow: 'rgba(29,14,43,0.22)',
    spike: '#E9604F', spikeHi: '#FF9C8C', spikeLo: '#A93A2D', spikeInk: '#1D0E2B',
    accent: '#FFD166', accentHi: '#FFE69B', accentLo: '#C79A2C',
    danger: '#FF4D6D', dangerHi: '#FF8FA4',
    signBg: '#FBF6FF', signInk: '#1D0E2B', post: '#361D4A',
    hud: '#1D0E2B', hudDim: 'rgba(29,14,43,0.55)', pill: '#FBF3FF', pillInk: '#1D0E2B',
    doorFrame: '#361D4A', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#1D0E2B',
    metal: '#E6E9ED', metalLo: '#9AA5AE',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#361D4A', beltArrow: '#E6DEF4',
  },
  moon: {
    bg: '#101A3A', sun: '#E9E3D0', ridge: '#182750', arch: '#1D2E5C', archLine: '#2B3F78', pat: 'dots',
    terr: '#E8E1CF', terrHi: '#FFFFFF', terrLo: '#A59D88', terrInk: '#0A1024',
    ink: '#0A1024', shadow: 'rgba(4,8,20,0.35)',
    spike: '#FF5C5C', spikeHi: '#FF9C9C', spikeLo: '#A62F2F', spikeInk: '#0A1024',
    accent: '#FFD447', accentHi: '#FFE894', accentLo: '#C79E1E',
    danger: '#FF5C5C', dangerHi: '#FF9C9C',
    signBg: '#121C40', signInk: '#FFE9A8', post: '#A59D88',
    hud: '#F5EFDF', hudDim: 'rgba(245,239,223,0.6)', pill: '#121C40', pillInk: '#FFE9A8',
    doorFrame: '#A59D88', doorIn: '#FFE9A8', doorGlow: '#FFD447', doorHole: '#0A1024',
    metal: '#DDE3E8', metalLo: '#8C97A3',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#A59D88', beltArrow: '#101A3A',
  },
  moss: {
    bg: '#EBE6D2', sun: '#DDD6B6', ridge: '#D9D0AE', arch: '#D2C8A0', archLine: '#B8AC7E', pat: 'stripes',
    terr: '#2F5D50', terrHi: '#4F8776', terrLo: '#1B3A31', terrInk: '#0F211C',
    ink: '#0F211C', shadow: 'rgba(15,33,28,0.22)',
    spike: '#F4F6F8', spikeHi: '#FFFFFF', spikeLo: '#B6C0C8', spikeInk: '#0F211C',
    accent: '#F2B63C', accentHi: '#FFD873', accentLo: '#C28A1C',
    danger: '#E4573D', dangerHi: '#FF917E',
    signBg: '#FBF6E8', signInk: '#0F211C', post: '#1B3A31',
    hud: '#0F211C', hudDim: 'rgba(15,33,28,0.55)', pill: '#FBF6E8', pillInk: '#0F211C',
    doorFrame: '#1B3A31', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#0F211C',
    metal: '#E6E9ED', metalLo: '#9AA5AE',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#1B3A31', beltArrow: '#EBE6D2',
  },
  obsidian: {
    bg: '#1B1819', sun: '#2A2425', ridge: '#231E1F', arch: '#282223', archLine: '#3B3233', pat: 'hatch',
    terr: '#D8382F', terrHi: '#FF5F55', terrLo: '#7E1C16', terrInk: '#090808',
    ink: '#090808', shadow: 'rgba(0,0,0,0.4)',
    spike: '#F4F6F8', spikeHi: '#FFFFFF', spikeLo: '#B6C0C8', spikeInk: '#090808',
    accent: '#FFC83D', accentHi: '#FFE08A', accentLo: '#C79418',
    danger: '#FF3B30', dangerHi: '#FF877F',
    signBg: '#FFF3D9', signInk: '#1B1819', post: '#7E1C16',
    hud: '#F5EDE5', hudDim: 'rgba(245,237,229,0.6)', pill: '#FFF3D9', pillInk: '#1B1819',
    doorFrame: '#7E1C16', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#090808',
    metal: '#DDE3E8', metalLo: '#8C97A3',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#7E1C16', beltArrow: '#F5EDE5',
  },
  rush: {
    bg: '#F6EBD3', sun: '#EFD9B0', ridge: '#ECD4A6', arch: '#E6C794', archLine: '#CFAE79', pat: 'stripes',
    terr: '#B3261E', terrHi: '#E24A40', terrLo: '#6E120E', terrInk: '#1B0C0B',
    ink: '#1B0C0B', shadow: 'rgba(27,12,11,0.22)',
    spike: '#F4F6F8', spikeHi: '#FFFFFF', spikeLo: '#B6C0C8', spikeInk: '#1B0C0B',
    accent: '#FFC83D', accentHi: '#FFE08A', accentLo: '#C79418',
    danger: '#FF3B30', dangerHi: '#FF877F',
    signBg: '#FFF7E8', signInk: '#1B0C0B', post: '#6E120E',
    hud: '#1B0C0B', hudDim: 'rgba(27,12,11,0.55)', pill: '#FFF7E8', pillInk: '#1B0C0B',
    doorFrame: '#6E120E', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#1B0C0B',
    metal: '#E6E9ED', metalLo: '#9AA5AE',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#6E120E', beltArrow: '#F6EBD3',
  },
  finale: {
    bg: '#2A1220', sun: '#3D1B2F', ridge: '#34172A', arch: '#3A1A2C', archLine: '#5A2A42', pat: 'seams',
    terr: '#F2C14E', terrHi: '#FFE08A', terrLo: '#A87D1E', terrInk: '#170A11',
    ink: '#170A11', shadow: 'rgba(0,0,0,0.38)',
    spike: '#FF6B4A', spikeHi: '#FFA78F', spikeLo: '#A63E27', spikeInk: '#170A11',
    accent: '#FF6B4A', accentHi: '#FF9C82', accentLo: '#B8452C',
    danger: '#FF3B30', dangerHi: '#FF877F',
    signBg: '#FFF3D6', signInk: '#2A1220', post: '#A87D1E',
    hud: '#FFF1DC', hudDim: 'rgba(255,241,220,0.6)', pill: '#FFF3D6', pillInk: '#2A1220',
    doorFrame: '#A87D1E', doorIn: '#FFF3C4', doorGlow: '#FFD447', doorHole: '#170A11',
    metal: '#E6E9ED', metalLo: '#9AA5AE',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#A87D1E', beltArrow: '#FFF3D6',
  },
  // ---- World 3: 설산 & 얼음 동굴 ----
  glacier: {
    bg: '#DCEEF7', sun: '#F2FAFF', ridge: '#C4E1EF', arch: '#B2D5E7', archLine: '#88B7CF', pat: 'seams',
    terr: '#2E6382', terrHi: '#6199B8', terrLo: '#173D55', terrInk: '#0A2233',
    ink: '#0A2233', shadow: 'rgba(10,34,51,0.22)',
    spike: '#F4F8FB', spikeHi: '#FFFFFF', spikeLo: '#B8C8D4', spikeInk: '#0A2233',
    accent: '#F6B93B', accentHi: '#FFD66B', accentLo: '#C98A1A',
    danger: '#E5484D', dangerHi: '#FF8A8F',
    signBg: '#F8FCFF', signInk: '#0A2233', post: '#173D55',
    hud: '#0A2233', hudDim: 'rgba(10,34,51,0.55)', pill: '#F8FCFF', pillInk: '#0A2233',
    doorFrame: '#173D55', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#0A2233',
    metal: '#E2ECF2', metalLo: '#9DB4C2',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#173D55', beltArrow: '#DCEEF7',
  },
  frost: {
    bg: '#DFF3F0', sun: '#F3FCFB', ridge: '#C7E8E4', arch: '#AEDCD7', archLine: '#7FBDB6', pat: 'dots',
    terr: '#2C6D67', terrHi: '#5FA79E', terrLo: '#16413D', terrInk: '#082420',
    ink: '#082420', shadow: 'rgba(8,36,32,0.22)',
    spike: '#F2FBF9', spikeHi: '#FFFFFF', spikeLo: '#B4D2CE', spikeInk: '#082420',
    accent: '#F6B93B', accentHi: '#FFD66B', accentLo: '#C98A1A',
    danger: '#E5484D', dangerHi: '#FF8A8F',
    signBg: '#F9FFFE', signInk: '#082420', post: '#16413D',
    hud: '#082420', hudDim: 'rgba(8,36,32,0.55)', pill: '#F9FFFE', pillInk: '#082420',
    doorFrame: '#16413D', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#082420',
    metal: '#E2F0EE', metalLo: '#9DBBB6',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#16413D', beltArrow: '#DFF3F0',
  },
  aurora: {
    bg: '#0E1B3D', sun: '#E4F7F2', ridge: '#16294F', arch: '#1D3563', archLine: '#2D4D85', pat: 'dots',
    terr: '#BDE7F0', terrHi: '#FFFFFF', terrLo: '#7BAFC4', terrInk: '#061020',
    ink: '#061020', shadow: 'rgba(2,6,16,0.38)',
    spike: '#FF6B7A', spikeHi: '#FFA3AC', spikeLo: '#A63A48', spikeInk: '#061020',
    accent: '#6FE3C1', accentHi: '#B4FFE9', accentLo: '#3AA58C',
    danger: '#FF5C7A', dangerHi: '#FF9CB0',
    signBg: '#12254D', signInk: '#E6F7FF', post: '#7BAFC4',
    hud: '#EAF6FF', hudDim: 'rgba(234,246,255,0.62)', pill: '#12254D', pillInk: '#E6F7FF',
    doorFrame: '#7BAFC4', doorIn: '#FFF3C4', doorGlow: '#FFD447', doorHole: '#061020',
    metal: '#DDE9F2', metalLo: '#8FA8BC',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#7BAFC4', beltArrow: '#0E1B3D',
  },
  // ---- World 4: 정전 연구소 & 스튜디오 ----
  slate: {
    bg: '#1E2633', sun: '#334155', ridge: '#263040', arch: '#2E3A4C', archLine: '#41516A', pat: 'seams',
    terr: '#4F6B8A', terrHi: '#7C9CBE', terrLo: '#2A3B51', terrInk: '#0C131C',
    ink: '#0C131C', shadow: 'rgba(0,0,0,0.4)',
    spike: '#E8F0F7', spikeHi: '#FFFFFF', spikeLo: '#9DB0C2', spikeInk: '#0C131C',
    accent: '#FFC857', accentHi: '#FFE08A', accentLo: '#C79418',
    danger: '#FF4D5A', dangerHi: '#FF8F97',
    signBg: '#F1F5F9', signInk: '#0C131C', post: '#2A3B51',
    hud: '#E9F0F7', hudDim: 'rgba(233,240,247,0.6)', pill: '#F1F5F9', pillInk: '#0C131C',
    doorFrame: '#2A3B51', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#0C131C',
    metal: '#D8E2EC', metalLo: '#8C9CAE',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#2A3B51', beltArrow: '#E9F0F7',
  },
  teal: {
    bg: '#D2EBED', sun: '#E9F8F8', ridge: '#B4DDE0', arch: '#9FD3D7', archLine: '#6FA9AF', pat: 'dots',
    terr: '#0F5E66', terrHi: '#2D97A1', terrLo: '#08343A', terrInk: '#04201F',
    ink: '#04201F', shadow: 'rgba(4,32,31,0.22)',
    spike: '#F4F6F8', spikeHi: '#FFFFFF', spikeLo: '#B6C0C8', spikeInk: '#04201F',
    accent: '#FFB020', accentHi: '#FFD166', accentLo: '#C27F0C',
    danger: '#FF4D5A', dangerHi: '#FF8F97',
    signBg: '#F7FDFD', signInk: '#04201F', post: '#08343A',
    hud: '#04201F', hudDim: 'rgba(4,32,31,0.55)', pill: '#F7FDFD', pillInk: '#04201F',
    doorFrame: '#08343A', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#04201F',
    metal: '#DDE9EA', metalLo: '#93B2B5',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#08343A', beltArrow: '#D2EBED',
  },
  amber: {
    bg: '#2A2118', sun: '#4A3826', ridge: '#33281D', arch: '#3E3122', archLine: '#5C4832', pat: 'hatch',
    terr: '#B07228', terrHi: '#E9A84C', terrLo: '#5C3712', terrInk: '#150D06',
    ink: '#150D06', shadow: 'rgba(0,0,0,0.4)',
    spike: '#F4EDE2', spikeHi: '#FFFFFF', spikeLo: '#B9A68D', spikeInk: '#150D06',
    accent: '#FFD166', accentHi: '#FFE69B', accentLo: '#C79A2C',
    danger: '#FF4D4D', dangerHi: '#FF8F8F',
    signBg: '#FFF3D6', signInk: '#2A2118', post: '#5C3712',
    hud: '#FFF2DC', hudDim: 'rgba(255,242,220,0.6)', pill: '#FFF3D6', pillInk: '#2A2118',
    doorFrame: '#5C3712', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#150D06',
    metal: '#E6DCCB', metalLo: '#A08F78',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#5C3712', beltArrow: '#FFF2DC',
  },
  // ---- World 5: 황금 천공 성채 ----
  sunset: {
    bg: '#FBDCCB', sun: '#FFC892', ridge: '#F7BD9F', arch: '#F0AE93', archLine: '#CF8B7A', pat: 'stripes',
    terr: '#6B4A8F', terrHi: '#9A76C1', terrLo: '#3E2959', terrInk: '#1E1230',
    ink: '#1E1230', shadow: 'rgba(30,18,48,0.24)',
    spike: '#F6F2FA', spikeHi: '#FFFFFF', spikeLo: '#BFB2D0', spikeInk: '#1E1230',
    accent: '#FFD45E', accentHi: '#FFE99B', accentLo: '#C79A2C',
    danger: '#FF5C5C', dangerHi: '#FF9A9A',
    signBg: '#FFF9F0', signInk: '#1E1230', post: '#3E2959',
    hud: '#1E1230', hudDim: 'rgba(30,18,48,0.55)', pill: '#FFF9F0', pillInk: '#1E1230',
    doorFrame: '#3E2959', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#1E1230',
    metal: '#EBDEEE', metalLo: '#A99BB8',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#3E2959', beltArrow: '#FBDCCB',
  },
  royal: {
    bg: '#E7DAF7', sun: '#F7E9BC', ridge: '#D9C6F0', arch: '#CBB3E9', archLine: '#9F82C9', pat: 'hatch',
    terr: '#4E2D74', terrHi: '#7B52A8', terrLo: '#2B1644', terrInk: '#150A24',
    ink: '#150A24', shadow: 'rgba(21,10,36,0.22)',
    spike: '#F5F1FA', spikeHi: '#FFFFFF', spikeLo: '#BDAFD0', spikeInk: '#150A24',
    accent: '#FFD25E', accentHi: '#FFE99B', accentLo: '#C79A2C',
    danger: '#FF5C6C', dangerHi: '#FF9AA4',
    signBg: '#FBF5FF', signInk: '#150A24', post: '#2B1644',
    hud: '#150A24', hudDim: 'rgba(21,10,36,0.55)', pill: '#FBF5FF', pillInk: '#150A24',
    doorFrame: '#2B1644', doorIn: '#FFF3C4', doorGlow: '#FFC93C', doorHole: '#150A24',
    metal: '#E8DEF2', metalLo: '#A497B8',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#2B1644', beltArrow: '#E7DAF7',
  },
  wine: {
    bg: '#260F1F', sun: '#441E38', ridge: '#38182D', arch: '#421D35', archLine: '#6B3550', pat: 'seams',
    terr: '#F2C14E', terrHi: '#FFE08A', terrLo: '#A87D1E', terrInk: '#170A11',
    ink: '#170A11', shadow: 'rgba(0,0,0,0.38)',
    spike: '#FF6B4A', spikeHi: '#FFA78F', spikeLo: '#A63E27', spikeInk: '#170A11',
    accent: '#FFD447', accentHi: '#FFE99B', accentLo: '#C79A2C',
    danger: '#FF5A4A', dangerHi: '#FF9786',
    signBg: '#FFF3D6', signInk: '#260F1F', post: '#A87D1E',
    hud: '#FFF1DC', hudDim: 'rgba(255,241,220,0.6)', pill: '#FFF3D6', pillInk: '#260F1F',
    doorFrame: '#A87D1E', doorIn: '#FFF3C4', doorGlow: '#FFD447', doorHole: '#170A11',
    metal: '#E6E1D2', metalLo: '#A0957A',
    cat: '#F6C13A', catLo: '#D8961C', catFace: '#FFF2D2', catEar: '#FFE3A6', catInk: '#35210F', catHi: '#FFDD7C',
    belt: '#A87D1E', beltArrow: '#FFF3D6',
  },
};
// HUD halo color (keeps tiny flat HUD legible on both light bg and dark ceiling slabs)
for (const k of ['cream', 'mint', 'mustard', 'coral', 'signal', 'plum', 'lavender', 'moss', 'rush', 'glacier', 'frost', 'teal', 'sunset', 'royal']) PAL[k].halo = 'rgba(255,247,234,0.94)';
for (const k of ['moon', 'obsidian', 'finale', 'aurora', 'slate', 'amber', 'wine']) PAL[k].halo = '#140C12';
function palOf(key) { return PAL[key] || PAL.cream; }
// ---------- 5 worlds × 6 stages ----------
const WORLD_NAMES = ['햇살 사원 & 들판', '네온 야간 공단', '설산 & 얼음 동굴', '정전 연구소 & 스튜디오', '황금 천공 성채'];
const WORLD_SHORT = ['사원·들판', '야간 공단', '설산·얼음', '연구소', '천공 성채'];
const WORLD_OF = [0,0,0,0,0,0, 1,1,1,1,1,1, 2,2,2,2,2,2, 3,3,3,3,3,3, 4,4,4,4,4,4];
function worldOf(i) { return WORLD_OF[i] == null ? 0 : WORLD_OF[i]; }
function worldOfStageId(id) { return WORLD_OF[id | 0] == null ? 0 : WORLD_OF[id | 0]; }

// ---------- persistence (localStorage) ----------
const LS_PREFIX = 'insungLD.';
function lsGet(k) { try { return localStorage.getItem(LS_PREFIX + k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(LS_PREFIX + k, String(v)); } catch (e) {} }
function savedCleared(i) { return lsGet('c.' + i) === '1'; }
function savedBest(i) { const v = parseInt(lsGet('b.' + i) || '0', 10); return isFinite(v) ? v : 0; }
function savedDeaths(i) { const v = parseInt(lsGet('d.' + i) || '0', 10); return isFinite(v) ? v : 0; }
function savedTime(i) { const v = parseFloat(lsGet('t.' + i) || '0'); return isFinite(v) && v > 0 ? v : 0; }
function savedStar(i) { return lsGet('s.' + i) === '1'; }
function stageUnlocked(i) { return i === 0 || savedCleared(i - 1); }

// ---------- audio: WebAudio synthesized SFX (no files) ----------
let AC = null, AMASTER = null, muted = false, audioUnlocked = false;
const SFX_LAST = {};
function initAudio() {
  if (AC) return;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    AC = new C();
    AMASTER = AC.createGain();
    AMASTER.gain.value = 0.55;
    AMASTER.connect(AC.destination);
  } catch (e) { AC = null; }
}
function unlockAudio() {
  initAudio();
  if (AC && AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
  audioUnlocked = true;
  bgmStart();
}
function tone(f0, f1, dur, type, vol, delay) {
  if (!AC || muted) return;
  try {
    const t0 = AC.currentTime + (delay || 0);
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol == null ? 0.2 : vol, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g); g.connect(AMASTER);
    o.start(t0); o.stop(t0 + dur + 0.03);
  } catch (e) {}
}
function noiseBurst(dur, vol, delay, freq, q, type) {
  if (!AC || muted) return;
  try {
    const t0 = AC.currentTime + (delay || 0);
    const n = Math.max(1, Math.floor(AC.sampleRate * dur));
    const buf = AC.createBuffer(1, n, AC.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 1.4);
    const src = AC.createBufferSource(); src.buffer = buf;
    const f = AC.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq || 1200; f.Q.value = q || 0.8;
    const g = AC.createGain(); g.gain.value = vol == null ? 0.2 : vol;
    src.connect(f); f.connect(g); g.connect(AMASTER);
    src.start(t0);
  } catch (e) {}
}
function sfx(name, volMul) {
  if (!AC || muted) return;
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const gap = SFX_GAP[name] || 40;
  if (SFX_LAST[name] && now - SFX_LAST[name] < gap) return;
  SFX_LAST[name] = now;
  const v = (volMul == null ? 1 : volMul) * (SFX_VOL[name] == null ? 1 : SFX_VOL[name]);
  switch (name) {
    case 'step': tone(170, 130, 0.035, 'square', 0.05 * v); noiseBurst(0.02, 0.05 * v, 0, 900); break;
    case 'skid': noiseBurst(0.07, 0.10 * v, 0, 2400, 2.0, 'bandpass'); tone(360, 190, 0.06, 'sawtooth', 0.05 * v); break;
    case 'jump': tone(330, 690, 0.13, 'sine', 0.22 * v); tone(660, 990, 0.06, 'triangle', 0.08 * v); break;
    case 'land': tone(150, 75, 0.08, 'sine', 0.2 * v); noiseBurst(0.05, 0.1 * v, 0, 420, 0.7, 'lowpass'); break;
    case 'spike': tone(1500, 900, 0.05, 'square', 0.09 * v); noiseBurst(0.04, 0.14 * v, 0, 3200, 1.2, 'highpass'); break;
    case 'rise': noiseBurst(0.16, 0.16 * v, 0, 700, 0.6); tone(190, 360, 0.12, 'sawtooth', 0.06 * v); break;
    case 'slide': tone(540, 900, 0.14, 'sine', 0.13 * v); tone(900, 430, 0.15, 'sine', 0.13 * v, 0.14); noiseBurst(0.1, 0.06 * v, 0, 2400, 1.5, 'highpass'); break;
    case 'pressWarn': tone(880, 880, 0.05, 'square', 0.07 * v); tone(660, 660, 0.05, 'square', 0.06 * v, 0.09); break;
    case 'slam': tone(150, 42, 0.22, 'sine', 0.5 * v); noiseBurst(0.18, 0.32 * v, 0, 500, 0.6, 'lowpass'); tone(90, 50, 0.12, 'square', 0.12 * v); break;
    case 'retract': noiseBurst(0.1, 0.07 * v, 0, 1800, 1.2); tone(160, 300, 0.08, 'sawtooth', 0.04 * v); break;
    case 'spring': tone(190, 780, 0.2, 'triangle', 0.28 * v); tone(780, 420, 0.12, 'triangle', 0.16 * v, 0.2); tone(420, 700, 0.1, 'triangle', 0.1 * v, 0.32); break;
    case 'doorClose': tone(260, 190, 0.08, 'square', 0.11 * v); tone(190, 120, 0.1, 'square', 0.11 * v, 0.08); break;
    case 'doorHop': tone(320, 620, 0.1, 'sine', 0.2 * v); tone(140, 80, 0.07, 'sine', 0.16 * v, 0.34); break;
    case 'flee': tone(720, 920, 0.05, 'square', 0.07 * v); tone(760, 980, 0.05, 'square', 0.07 * v, 0.07); tone(820, 1040, 0.05, 'square', 0.07 * v, 0.14); break;
    case 'fake': tone(520, 270, 0.18, 'square', 0.15 * v); tone(270, 200, 0.22, 'square', 0.13 * v, 0.18); noiseBurst(0.12, 0.08 * v, 0, 500, 0.7); break;
    case 'death': noiseBurst(0.18, 0.34 * v, 0, 400, 0.6); tone(540, 80, 0.22, 'triangle', 0.3 * v); tone(950, 280, 0.07, 'square', 0.1 * v); break;
    case 'respawn': tone(420, 740, 0.1, 'sine', 0.12 * v); break;
    case 'clear': [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.16, 'triangle', 0.22 * v, i * 0.085)); tone(1047, 1047, 0.4, 'triangle', 0.14 * v, 0.36); tone(784, 784, 0.4, 'triangle', 0.1 * v, 0.36); noiseBurst(0.5, 0.06 * v, 0.36, 5200, 1.2, 'highpass'); break;
    case 'ui': tone(560, 700, 0.05, 'sine', 0.12 * v); break;
    case 'flip': tone(300, 900, 0.22, 'sine', 0.17 * v); noiseBurst(0.2, 0.09 * v, 0, 1600, 1.0, 'highpass'); break;
    case 'crack': noiseBurst(0.07, 0.16 * v, 0, 1500, 1.5, 'highpass'); tone(420, 250, 0.05, 'square', 0.07 * v); break;
    case 'crumble': noiseBurst(0.13, 0.14 * v, 0, 520, 0.6, 'lowpass'); tone(130, 70, 0.1, 'sine', 0.12 * v); break;
    case 'flag': tone(760, 560, 0.05, 'square', 0.08 * v); tone(820, 600, 0.05, 'square', 0.08 * v, 0.07); break;
    case 'tick': tone(920, 920, 0.03, 'square', 0.07 * v); break;
    case 'thud': tone(130, 48, 0.16, 'sine', 0.4 * v); noiseBurst(0.1, 0.16 * v, 0, 420, 0.6, 'lowpass'); break;
    case 'boing': tone(180, 760, 0.2, 'triangle', 0.3 * v); tone(760, 360, 0.14, 'triangle', 0.18 * v, 0.2); break;
    case 'gotcha': tone(700, 700, 0.06, 'square', 0.09 * v); tone(500, 500, 0.07, 'square', 0.09 * v, 0.07); tone(760, 760, 0.1, 'square', 0.09 * v, 0.15); break;
    case 'cp': tone(660, 660, 0.09, 'triangle', 0.18 * v); tone(880, 880, 0.09, 'triangle', 0.18 * v, 0.08); tone(1175, 1175, 0.16, 'triangle', 0.2 * v, 0.16); noiseBurst(0.12, 0.04 * v, 0.16, 5200, 1.2, 'highpass'); break;
    case 'tilt': tone(240, 140, 0.22, 'sawtooth', 0.08 * v); noiseBurst(0.14, 0.08 * v, 0.04, 900, 1.4, 'bandpass'); break;
    case 'star': [988, 1319, 1568].forEach((f, i) => tone(f, f * 1.01, 0.09, 'triangle', 0.2 * v, i * 0.055)); tone(1976, 1976, 0.16, 'sine', 0.12 * v, 0.16); noiseBurst(0.18, 0.05 * v, 0.05, 6200, 1.4, 'highpass'); break;
    case 'laser': tone(1500, 340, 0.09, 'sawtooth', 0.08 * v); noiseBurst(0.05, 0.08 * v, 0, 4200, 1.5, 'highpass'); break;
    case 'unlock': [392, 523, 659].forEach((f, i) => tone(f, f * 1.02, 0.11, 'triangle', 0.18 * v, i * 0.07)); noiseBurst(0.12, 0.05 * v, 0.1, 4200, 1.3, 'highpass'); break;
    case 'size': tone(240, 640, 0.16, 'triangle', 0.22 * v); tone(640, 940, 0.1, 'sine', 0.12 * v, 0.14); break;
    case 'shrink': tone(700, 250, 0.16, 'triangle', 0.2 * v); tone(250, 420, 0.08, 'sine', 0.08 * v, 0.14); break;
    case 'mirror': noiseBurst(0.2, 0.16 * v, 0, 2600, 1.4, 'highpass'); tone(900, 300, 0.16, 'sine', 0.12 * v); break;
    case 'wall': tone(260, 640, 0.11, 'triangle', 0.2 * v); tone(640, 430, 0.07, 'sine', 0.1 * v, 0.09); noiseBurst(0.04, 0.09 * v, 0, 1500, 1.0); break;
    case 'dash': noiseBurst(0.07, 0.09 * v, 0, 1300, 0.9); tone(220, 520, 0.08, 'sine', 0.09 * v); break;
    case 'warn': tone(1120, 1120, 0.028, 'square', 0.055 * v); break;
    case 'newbest': [784, 988, 1319, 1568].forEach((f, i) => tone(f, f * 1.01, 0.11, 'triangle', 0.16 * v, i * 0.06)); break;
  }
}
const SFX_VOL = { step: 0.8, skid: 1, jump: 1, land: 1, spike: 1, rise: 1, slide: 1, pressWarn: 0.9, slam: 1, retract: 0.8, spring: 1, doorClose: 1, doorHop: 1, flee: 1, fake: 1, death: 1, respawn: 1, clear: 1, ui: 1, flip: 1, crack: 1, crumble: 1, flag: 0.9, tick: 0.9, thud: 1, boing: 1, gotcha: 1, cp: 1, tilt: 1, star: 1, laser: 0.9, unlock: 1, size: 1, shrink: 1, mirror: 0.9, wall: 1, dash: 0.8, warn: 0.8, newbest: 1 };
const SFX_GAP = { step: 110, skid: 140, jump: 50, land: 60, spike: 60, rise: 120, slide: 240, pressWarn: 200, slam: 120, retract: 120, spring: 120, doorClose: 120, doorHop: 120, flee: 300, fake: 300, death: 30, respawn: 100, clear: 400, ui: 40, flip: 200, crack: 90, crumble: 80, flag: 200, tick: 60, thud: 120, boing: 150, gotcha: 200, cp: 150, tilt: 150, star: 200, laser: 90, unlock: 140, size: 180, shrink: 180, mirror: 200, wall: 90, dash: 160, warn: 70, newbest: 300 };

// ---------- procedural BGM: 5 world themes, scheduled with WebAudio (no files) ----------
const BGM = { timer: null, gain: null, theme: '', step: 0, nextT: 0, on: false };
const BGM_THEMES = {
  title:  { bpm: 84,  root: 261.63, wave: 'triangle', scale: [0, 2, 4, 7, 9, 12, 14, 16], mel: [0, 2, 4, 5, 4, 2, 0, -1, 2, 4, 5, 7, 5, 4, 2, -1], bass: [0, 0, -5, -5, -3, -3, -7, -7], vol: 0.055 },
  w0:     { bpm: 100, root: 261.63, wave: 'triangle', scale: [0, 2, 4, 7, 9, 12, 14, 16], mel: [0, 2, 4, 5, 4, 2, 0, -1, 2, 4, 7, 6, 4, 2, 1, -1], bass: [0, 0, -5, -5, -3, -3, -7, -7], vol: 0.055 },
  w1:     { bpm: 112, root: 220.00, wave: 'sawtooth', scale: [0, 3, 5, 7, 10, 12, 15, 19], mel: [0, -1, 2, 1, 0, 3, 2, -1, 0, -1, 4, 3, 2, 1, 0, -1], bass: [0, 0, 0, 3, -2, -2, -2, 5], vol: 0.036 },
  w2:     { bpm: 88,  root: 293.66, wave: 'sine', scale: [0, 2, 4, 6, 7, 9, 11, 12], mel: [4, -1, 2, 3, 5, -1, 4, 3, 2, -1, 0, 2, 4, -1, 5, -1], bass: [0, 0, 7, 7, 5, 5, 2, 2], vol: 0.062 },
  w3:     { bpm: 118, root: 207.65, wave: 'square', scale: [0, 1, 3, 5, 6, 8, 10, 12], mel: [0, 1, 0, 3, 2, -1, 4, 3, 0, 1, 5, 4, 3, -1, 1, 0], bass: [0, 0, 1, 1, -2, -2, 3, 3], vol: 0.03 },
  w4:     { bpm: 104, root: 246.94, wave: 'triangle', scale: [0, 2, 4, 5, 7, 9, 11, 12], mel: [0, 2, 4, 5, 7, 5, 4, 2, 4, 5, 7, 6, 5, 4, 2, -1], bass: [0, 0, 5, 5, 7, 7, 5, 5], vol: 0.056 },
  ending: { bpm: 116, root: 293.66, wave: 'triangle', scale: [0, 2, 4, 5, 7, 9, 11, 12], mel: [0, 2, 4, 7, 5, 4, 2, 4, 5, 7, 6, 5, 4, 2, 0, -1], bass: [0, 0, 5, 5, 7, 7, 5, 5], vol: 0.06 },
};
function bgmInit() {
  if (!AC || BGM.gain) return;
  try {
    BGM.gain = AC.createGain(); BGM.gain.gain.value = 0;
    BGM.gain.connect(AMASTER);
  } catch (e) { BGM.gain = null; }
}
function bgmNote(freq, t0, dur, type, vol) {
  if (!AC || !BGM.gain) return;
  try {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(Math.max(24, freq), t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g); g.connect(BGM.gain);
    o.start(t0); o.stop(t0 + dur + 0.03);
  } catch (e) {}
}
function bgmThemeKey() {
  if (G.mode === 'ending') return 'ending';
  if (G.mode === 'title') return 'title';
  if (G.mode === 'select') return 'w' + clamp(G.selWorld | 0, 0, 4);
  if (G.stageIdx != null) return 'w' + worldOf(G.stageIdx | 0);
  return 'title';
}
function bgmSchedule(key, step, t0) {
  const th = BGM_THEMES[key]; if (!th) return;
  const sd = 60 / th.bpm / 2;              // 8th note length
  const mi = th.mel[step % th.mel.length];
  if (mi >= 0) {
    const f = th.root * Math.pow(2, th.scale[mi % th.scale.length] / 12);
    bgmNote(f, t0, sd * 1.7, th.wave, 0.5);
    if (step % 4 === 0) bgmNote(f * 2, t0, sd * 0.8, 'sine', 0.14);
  }
  if (step % 2 === 0) {
    const bf = th.root * 0.5 * Math.pow(2, th.bass[(step / 2) % th.bass.length] / 12);
    bgmNote(bf, t0, sd * 3.4, 'sine', 0.7);
    if (th.wave === 'sawtooth' || th.wave === 'square') bgmNote(bf, t0, sd * 1.2, 'triangle', 0.3);
  }
}
function bgmTick() {
  try {
    if (!AC || !BGM.gain || AC.state !== 'running') return;
    const key = bgmThemeKey();
    const th = BGM_THEMES[key] || BGM_THEMES.title;
    const sd = 60 / th.bpm / 2;
    const now = AC.currentTime;
    if (key !== BGM.theme) { BGM.theme = key; BGM.step = 0; BGM.nextT = now + 0.06; }
    if (BGM.nextT < now - 0.05) BGM.nextT = now + 0.04;
    const duck = (G.mode === 'pause' || (typeof document !== 'undefined' && document.hidden)) ? 0 : 1;
    const target = muted ? 0 : th.vol * duck;
    try { BGM.gain.gain.setTargetAtTime(target, now, 0.1); } catch (e) {}
    if (muted || duck === 0) { BGM.nextT = now + 0.05; return; }
    let guard = 0;
    while (BGM.nextT < now + 0.28 && guard < 12) {
      bgmSchedule(key, BGM.step, BGM.nextT);
      BGM.step++; BGM.nextT += sd; guard++;
    }
  } catch (e) {}
}
function bgmStart() {
  bgmInit();
  if (BGM.timer || !BGM.gain) return;
  BGM.timer = setInterval(bgmTick, 90);
  BGM.on = true;
  bgmTick();
}

// ---------- stage builder helpers ----------
function ns(id, name, pal, width) {
  return { id, name, pal, width, solids: [], signs: [], spikes: [], ents: [], lowG: false, spawnX: 60, revs: [], flips: [], fcs: [], holes: [], ice: [], zooms: [], dark: false, slowTime: false };
}
function GND(s, x0, x1, top, h) {
  if (top == null) top = FY;
  if (h == null) h = 200;
  s.solids.push({ x: x0, y: top, w: x1 - x0, h, style: 'ground' });
}
function CEIL(s, bot) {
  s.solids.push({ x: 0, y: 0, w: s.width, h: bot == null ? CY : bot, style: 'ceil' });
}
function WALLS(s) {
  s.solids.push({ x: -60, y: 0, w: 60, h: 600, style: 'wall' });
  s.solids.push({ x: s.width, y: 0, w: 60, h: 600, style: 'wall' });
}
function SIGN(s, x, text, surfaceY) {
  s.signs.push({ x, text, surfaceY: surfaceY == null ? FY : surfaceY });
}
function SPK(s, x, y, w, h, dir) {
  s.spikes.push({ x, y, w, h, dir: dir || 'up' });
}
function crumble(x, y, w, h, delay) {
  return { type: 'crumble', x, y, w, h, delay: delay || 0.42, state: 'idle', t: 0, vy: 0, rot: 0, shake: 0 };
}
function CRUMBLE_RUN(s, x0, x1, h, delay) {
  let x = x0;
  while (x < x1 - 1) { const w = Math.min(90, x1 - x); s.ents.push(crumble(x, FY, w, h || 24, delay || 0.42)); x += w; }
}
function CP(s, x) {
  s.ents.push({ type: 'checkpoint', x, baseY: FY, active: false, t: 0 });
}
function PSPIKE(s, x, w, trigX) {
  s.ents.push({ type: 'popSpike', x, w: w || 64, h: 36, trigX: trigX == null ? x - 80 : trigX, state: 'idle', t: 0, warn: 0.30, hold: 0.55, curH: 0 });
}
function TILTSIGN(s, x, text, trigX) {
  s.ents.push({ type: 'tiltSign', x, baseY: FY, text, trigX: trigX == null ? x - 150 : trigX, state: 'idle', t: 0, sy: 70, vy: 0, rot: 0, warn: 0.30, hold: 0.55 });
}
function BELT(s, x0, x1, dir, speed) {
  s.ents.push({ type: 'belt', x0, x1, dir: dir == null ? -1 : dir, speed: speed || 160, flash: 0, phase: 0 });
}
function PRESS(s, x, phase, period) {
  s.ents.push({ type: 'press', x, phase: phase || 0, period: period || 1.8, t: 0, headTop: 140, prevTop: 140, state: 'idle', lamp: 0 });
}
function DOOR(s, x, mode, extra) {
  const e = { type: 'door', x, baseY: FY, mode: mode || 'real', state: 'idle', t: 0 };
  if (extra) for (const k in extra) e[k] = extra[k];
  s.ents.push(e);
}
function STOPSPIKE(s, x, w, zoneX0, zoneX1) {
  s.ents.push({ type: 'stopSpike', x, w: w || 88, zoneX0, zoneX1, state: 'idle', t: 0, stopT: 0, y: CY, vy: 0 });
}
function FAKEFLAG(s, x, maxSlides) {
  s.ents.push({ type: 'fakeFlag', x, baseY: FY, slides: 0, tx: x, state: 'idle', t: 0, cool: 0, maxSlides: maxSlides == null ? 2 : maxSlides });
}
function TDOOR(s, x, w, delay, y, h) {
  s.ents.push({ type: 'trapdoor', x, y: y == null ? FY : y, w: w, h: h == null ? 30 : h, autoStep: true, state: 'idle', t: 0, delay: delay == null ? 0.2 : delay });
}
function PB(s, x, trig0, trig1) {
  s.ents.push({ type: 'popBlock', x, w: 80, h: 74, trigX0: trig0, trigX1: trig1, state: 'down', prog: 0, t: 0 });
}
function WALL_CRACK(s, x, w) {
  s.ents.push({ type: 'crackedWall', x, y: FY - 150, w: w || 90, h: 150, state: 'intact', t: 0 });
}
// ---------- v17 builders (new gimmicks + collectibles) ----------
function STAR(s, x, y) { s.ents.push({ type: 'star', x, y, taken: false, t: 0 }); }
function ICICLE(s, x, landY, w, kind, trigX, y0) {
  const yy = y0 == null ? 78 : y0;
  s.ents.push({ type: 'icicle', x, kind: kind || 'step', w: w || 60, landY, y0: yy, y: yy, vy: 0, trigX: trigX == null ? x - 160 : trigX, state: 'idle', t: 0, warn: 0.15 });
}
function GATE(s, x, tag, extra) {
  const e = { type: 'gate', x, y: CY, w: 26, h: FY - CY, open: 0, state: 'closed', tag: tag || '', kind: 'iron' };
  if (extra) for (const k in extra) e[k] = extra[k];
  s.ents.push(e);
}
function MIRROR(s, axis, rangeX0, rangeX1, switchX, gateTag) {
  s.ents.push({ type: 'mirrorZone', axis, rangeX0, rangeX1, x: rangeX0, w: rangeX1 - rangeX0, state: 'idle', t: 0, solveT: 0, catX: 0, catY: 0, gateTag: gateTag || '', toastShown: false });
  s.ents.push({ type: 'mirrorSwitch', x: switchX, y: FY, pressed: false, glow: 0 });
}
function GHOST(s, x, y, w, h) { s.ents.push({ type: 'ghostPlat', x, y, w: w || 100, h: h || 26, vis: 0, flash: 0, wasAir: false, t: 0 }); }
function SNOWBALL(s, triggerX, spawnAt, fromX, v0, acc, vmax) {
  s.ents.push({ type: 'snowball', active: false, triggerX, spawnAt, fromX: fromX == null ? triggerX : fromX, x: spawnAt, r: 78, v: 0, t: 0, v0: v0 || 170, acc: acc || 14, vmax: vmax || 215, rot: 0, once: false });
}
function SIZEPAD(s, x, scale, y) { s.ents.push({ type: 'sizePad', x, y: y == null ? FY : y, w: 84, h: 14, scale, t: 0, flash: 0 }); }
function CLOUD(s, x, y, w, mode, dir, amp) { s.ents.push({ type: 'cloudPlat', x, y, x0: x, y0: y, w: w || 112, h: 26, mode: mode || 'duck', dir: dir || 1, amp: amp == null ? 56 : amp, ox: 0, oy: 0, state: 'idle', t: 0 }); }
function WIND(s, x0, x1, period, phase, dir, amp) { s.ents.push({ type: 'windZone', x0, x1, period: period || 1.4, phase: phase || 0, dir: dir || 1, amp: amp || 240, t: 0, wdir: dir || 1 }); }
function BALLOON(s, x, y) { s.ents.push({ type: 'balloon', x, y, t: 0, x0: x, y0: y }); }
function LASER(s, x, y0, y1, mode, extra) {
  const e = { type: 'laserGate', x, y0: y0 == null ? CY : y0, y1: y1 == null ? FY : y1, mode: mode || 'pulse', period: 1.6, onDur: 0.75, phase: 0, parity: 0, match: 0, t: 0, on: true, k: 1, w: 10 };
  if (extra) for (const k in extra) e[k] = extra[k];
  e.on = e.mode === 'pulse' ? true : (e.parity === (e.match || 0));
  s.ents.push(e);
}
function KEY(s, x0, x1, homeX, gateTag) {
  s.ents.push({ type: 'fleeKey', x: homeX, homeX, y: FY - 44, x0, x1, state: 'idle', t: 0, gateTag: gateTag || '', caughtT: 0, dir: 1 });
}
function FAKEEND(s, x, idx) { s.ents.push({ type: 'fakeEnd', x, idx: idx || 0, state: 'idle', t: 0 }); }
function ICE(s, x0, x1) { s.ice.push([x0, x1]); }

// ---------- 12 stages (v16: 2~3x length, multi-beat, chained trolls, checkpoints) ----------
function S1() {
  const s = ns(0, '첫걸음', 'cream', 2600);
  CEIL(s); WALLS(s);
  GND(s, 0, 640); GND(s, 760, 1300); GND(s, 1570, 2140); GND(s, 2260, 2600);
  TDOOR(s, 640, 120);
  PSPIKE(s, 840, 64, 770);
  CRUMBLE_RUN(s, 1300, 1570);
  CP(s, 1680);
  PSPIKE(s, 1860, 64, 1780);
  DOOR(s, 2060, 'hop', { hopTo: 2440 });
  TDOOR(s, 2140, 120);
  PSPIKE(s, 2300, 64, 2250);
  SIGN(s, 300, '그냥 걸어');
  SIGN(s, 1950, '이번엔 진짜');
  return s;
}
function S2() {
  const s = ns(1, '안전 제일', 'mint', 5800);
  CEIL(s); WALLS(s);
  GND(s, 0, 440); GND(s, 800, 1560); GND(s, 2010, 3080); GND(s, 3440, 4380); GND(s, 4500, 5800);
  CRUMBLE_RUN(s, 440, 800);
  TILTSIGN(s, 960, '안전함', 810);
  STOPSPIKE(s, 1290, 90, 1040, 1440);
  CRUMBLE_RUN(s, 1560, 2010);
  CP(s, 2120);
  TILTSIGN(s, 2350, '안전함', 2200);
  STOPSPIKE(s, 2590, 90, 2400, 2760);
  PSPIKE(s, 2900, 64, 2820);
  CRUMBLE_RUN(s, 3080, 3440);
  CP(s, 3560);
  TILTSIGN(s, 3760, '계속 가', 3610);
  PSPIKE(s, 3970, 64, 3890);
  STOPSPIKE(s, 4160, 90, 3980, 4300);
  CP(s, 4600);
  STOPSPIKE(s, 4790, 90, 4640, 4920);
  PSPIKE(s, 5020, 64, 4940);
  TILTSIGN(s, 5240, '믿어봐', 5090);
  STOPSPIKE(s, 5460, 90, 5280, 5600);
  DOOR(s, 5690, 'real');
  SIGN(s, 300, '안전 제일');
  SIGN(s, 4680, '진짜 안전');
  return s;
}
function S3() {
  const s = ns(2, '반대로 뛴다', 'mustard', 5400);
  WALLS(s);
  GND(s, 0, 470); GND(s, 620, 2760); GND(s, 2910, 4920); GND(s, 5040, 5400);
  TDOOR(s, 470, 150);
  TDOOR(s, 2760, 150);
  // ceiling slabs (walk surface when gravity is inverted) — gaps are filled by ceiling trapdoors
  for (const seg of [[420, 680], [1220, 360], [1700, 200], [2700, 700], [3520, 360], [4000, 260]])
    s.solids.push({ x: seg[0], y: 0, w: seg[1], h: 70, style: 'ceil' });
  s.ents.push({ type: 'trapdoor', x: 1100, y: 0, w: 120, h: 70, autoStep: true, state: 'idle', t: 0, delay: 0.2 });
  s.ents.push({ type: 'trapdoor', x: 1580, y: 0, w: 120, h: 70, autoStep: true, state: 'idle', t: 0, delay: 0.2 });
  s.ents.push({ type: 'trapdoor', x: 3400, y: 0, w: 120, h: 70, autoStep: true, state: 'idle', t: 0, delay: 0.2 });
  s.ents.push({ type: 'trapdoor', x: 3880, y: 0, w: 120, h: 70, autoStep: true, state: 'idle', t: 0, delay: 0.2 });
  // floor spikes that make the flip mandatory
  SPK(s, 660, FY - 26, 1100, 26, 'up');
  SPK(s, 2960, FY - 26, 1200, 26, 'up');
  // hanging spikes under the ceiling slabs
  SPK(s, 860, 70, 110, 26, 'down');
  SPK(s, 1360, 70, 110, 26, 'down');
  SPK(s, 3200, 70, 110, 26, 'down');
  SPK(s, 3680, 70, 110, 26, 'down');
  s.flips = [{ kind: 'ceil', x0: 455, x1: 655 }, { kind: 'floor', x: 1820, x1: 2680 }, { kind: 'ceil', x0: 2745, x1: 2945 }, { kind: 'floor', x: 4160, x1: 900000 }];
  PSPIKE(s, 2010, 64, 1860);
  CP(s, 2160);
  PSPIKE(s, 2380, 64, 2300);
  PSPIKE(s, 4380, 64, 4220);
  CP(s, 4480);
  PSPIKE(s, 4700, 64, 4620);
  DOOR(s, 5240, 'real');
  SIGN(s, 280, '바닥을 믿어');
  SIGN(s, 2470, '또 반대로');
  SIGN(s, 4590, '진짜 끝');
  return s;
}
function S4() {
  const s = ns(3, '도망치는 문', 'coral', 4600);
  CEIL(s); WALLS(s);
  GND(s, 0, 900); GND(s, 1028, 2100); GND(s, 2230, 3500); GND(s, 3630, 4600);
  s.solids.push({ x: 380, y: FY - 56, w: 140, h: 56, style: 'block' });
  DOOR(s, 640, 'flee', { cornerX: 4400, face: 1, runT: 0, hop: null, pant: 0 });
  s.holes = [{ x0: 900, x1: 1028, land: 1140 }, { x0: 2100, x1: 2230, land: 2340 }, { x0: 3500, x1: 3630, land: 3740 }];
  PSPIKE(s, 1250, 64, 1170);
  CRUMBLE_RUN(s, 1500, 1860);
  CP(s, 2330);
  PSPIKE(s, 2500, 64, 2420);
  CRUMBLE_RUN(s, 2850, 3210);
  PSPIKE(s, 3280, 60, 3200);
  CP(s, 3700);
  PSPIKE(s, 3830, 64, 3750);
  PSPIKE(s, 4120, 64, 4040);
  SIGN(s, 340, '문은 안 도망쳐');
  SIGN(s, 2640, '계속 쫓아');
  return s;
}
function S5() {
  const s = ns(4, '박자의 압박', 'signal', 5100);
  CEIL(s); WALLS(s);
  GND(s, 0, 5100);
  SIGN(s, 300, '점프 금지');
  BELT(s, 420, 820, -1, 150); PRESS(s, 640, 0.0);
  BELT(s, 1040, 1480, -1, 170); PRESS(s, 1160, 0.62); PRESS(s, 1420, 0.62);
  CP(s, 1560);
  PSPIKE(s, 1700, 64, 1620); PSPIKE(s, 1900, 64, 1820);
  BELT(s, 2050, 2450, -1, 170); PRESS(s, 2240, 0.30); PRESS(s, 2480, 0.60);
  BELT(s, 2650, 3050, -1, 180); PRESS(s, 2840, 0.90); PRESS(s, 3080, 0.15);
  SIGN(s, 3170, '쉬지 마');
  CP(s, 3250);
  PSPIKE(s, 3370, 64, 3290); PSPIKE(s, 3580, 64, 3500);
  BELT(s, 3700, 4180, -1, 190); PRESS(s, 3900, 0.20); PRESS(s, 4140, 0.65);
  CP(s, 4250);
  SIGN(s, 4460, '마지막 박자');
  BELT(s, 4600, 4960, -1, 180); PRESS(s, 4780, 0.45);
  DOOR(s, 5030, 'real');
  return s;
}
function S6() {
  const s = ns(5, '삼지선다', 'plum', 4700);
  CEIL(s); WALLS(s);
  GND(s, 0, 760); GND(s, 880, 1050); GND(s, 1130, 2300); GND(s, 2480, 3860); GND(s, 3940, 4700);
  s.ents.push({ type: 'trapdoor', x: 1050, y: FY, w: 80, h: 30, autoStep: false, state: 'idle', t: 0, delay: 0.2 });
  DOOR(s, 1090, 'fakeFall');
  DOOR(s, 1310, 'fakeSpring', { flyTo: 140 });
  DOOR(s, 1530, 'fakeBrick');
  WALL_CRACK(s, 1755);
  CP(s, 1800);
  CRUMBLE_RUN(s, 2300, 2480);
  DOOR(s, 2800, 'poof', { hopTo: 2950 });
  DOOR(s, 3020, 'fakeSpring', { flyTo: 1800 });
  DOOR(s, 3220, 'fakeBrick');
  WALL_CRACK(s, 3360);
  CP(s, 3405);
  PSPIKE(s, 3530, 60, 3450);
  s.ents.push({ type: 'trapdoor', x: 3860, y: FY, w: 80, h: 30, autoStep: false, state: 'idle', t: 0, delay: 0.2 });
  DOOR(s, 3900, 'fakeFall');
  DOOR(s, 4120, 'fakeSpring', { flyTo: 3405 });
  DOOR(s, 4380, 'real');
  SIGN(s, 300, '셋 중 하나');
  SIGN(s, 2540, '또 셋');
  SIGN(s, 3690, '마지막 셋');
  return s;
}
function S7() {
  const s = ns(6, '거꾸로 월드', 'lavender', 5400);
  CEIL(s); WALLS(s);
  GND(s, 0, 560); GND(s, 680, 900); GND(s, 1020, 1360); GND(s, 1480, 1900); GND(s, 2020, 2300); GND(s, 2420, 2700); GND(s, 2820, 3260); GND(s, 3380, 3600); GND(s, 3720, 4600); GND(s, 4680, 5400);
  s.revs = [{ x0: 620, x1: 1320, on: false, t: 0 }, { x0: 2400, x1: 3500, on: false, t: 0 }, { x0: 4020, x1: 4520, on: false, t: 0 }];
  PB(s, 760, 660, 750); PB(s, 1200, 1120, 1190);
  CP(s, 1600);
  PB(s, 1780, 1700, 1770); PB(s, 2160, 2080, 2150);
  PB(s, 2580, 2480, 2570); PB(s, 2970, 2850, 2960);
  PSPIKE(s, 3100, 64, 3020);
  PB(s, 3480, 3390, 3470);
  CP(s, 3820);
  PB(s, 4200, 4060, 4190);
  PSPIKE(s, 4340, 64, 4240);
  CP(s, 4800);
  PSPIKE(s, 4940, 64, 4860); PSPIKE(s, 5160, 64, 5080);
  DOOR(s, 5350, 'real');
  SIGN(s, 260, '그대로 가');
  SIGN(s, 1680, '또 반대로');
  SIGN(s, 3910, '진짜 반대');
  return s;
}
function S8() {
  const s = ns(7, '달나라 트롤', 'moon', 5100);
  s.lowG = true;
  s.solids.push({ x: 0, y: 0, w: 5100, h: 120, style: 'ceil' });
  WALLS(s);
  GND(s, 0, 560); GND(s, 720, 1220); GND(s, 1380, 1900); GND(s, 2090, 2750); GND(s, 2930, 3450); GND(s, 3620, 4250); GND(s, 4440, 5100);
  // bait platforms with a spring trap
  s.solids.push({ x: 880, y: 230, w: 200, h: 18, style: 'platform' });
  s.ents.push({ type: 'spring', x: 960, y: 230 - 18, w: 80, h: 18, power: 1000, compress: 0 });
  s.solids.push({ x: 3140, y: 230, w: 200, h: 18, style: 'platform' });
  s.ents.push({ type: 'spring', x: 3220, y: 230 - 18, w: 80, h: 18, power: 1000, compress: 0 });
  // sliding spikes (chase you only when airborne high)
  for (const r of [[300, 980, 860], [1120, 1760, 1600], [1800, 2900, 2500], [2700, 3600, 3300], [3600, 4700, 4300]])
    s.ents.push({ type: 'slideSpike', railX0: r[0], railX1: r[1], x: r[2], homeX: r[2], w: 72, h: 46, y: 120, speed: 420 });
  PSPIKE(s, 1550, 64, 1470);
  PSPIKE(s, 2350, 64, 2270);
  PSPIKE(s, 3840, 64, 3760);
  PSPIKE(s, 4700, 64, 4620);
  CP(s, 1000); CP(s, 2250); CP(s, 3740); CP(s, 4550);
  DOOR(s, 4960, 'real');
  SIGN(s, 300, '세게 점프해');
  SIGN(s, 790, '살살 점프해');
  SIGN(s, 2160, '낮게 점프');
  return s;
}
function S9() {
  const s = ns(8, '배신의 깃발', 'moss', 5600);
  CEIL(s); WALLS(s);
  GND(s, 0, 440); GND(s, 992, 1500); GND(s, 1630, 2180); GND(s, 2732, 3380); GND(s, 3510, 3950); GND(s, 4502, 5600);
  s.ents.push({ type: 'seesaw', px: 590, py: 380, half: 150, th: 0, max: 0.244, landed: false });
  for (let i = 0; i < 3; i++) s.ents.push(crumble(740 + i * 84, FY, 84, 20, 0.42));
  s.ents.push({ type: 'seesaw', px: 2330, py: 380, half: 150, th: 0, max: 0.244, landed: false });
  for (let i = 0; i < 3; i++) s.ents.push(crumble(2480 + i * 84, FY, 84, 20, 0.42));
  s.ents.push({ type: 'seesaw', px: 4100, py: 380, half: 150, th: 0, max: 0.244, landed: false });
  for (let i = 0; i < 3; i++) s.ents.push(crumble(4250 + i * 84, FY, 84, 20, 0.42));
  FAKEFLAG(s, 1120, 2);
  CP(s, 1360);
  FAKEFLAG(s, 1720, 2);
  PSPIKE(s, 1900, 64, 1820);
  CP(s, 2870);
  FAKEFLAG(s, 2980, 1);
  PSPIKE(s, 3190, 60, 3110);
  CP(s, 3600);
  FAKEFLAG(s, 3800, 2);
  CP(s, 4740);
  PSPIKE(s, 4900, 60, 4820); PSPIKE(s, 5150, 60, 5070);
  DOOR(s, 5450, 'real');
  SIGN(s, 260, '믿어봐');
  SIGN(s, 3690, '끝까지');
  return s;
}
function S10() {
  const s = ns(9, 'UI의 배신', 'obsidian', 4700);
  CEIL(s); WALLS(s);
  GND(s, 0, 820); GND(s, 940, 1720); GND(s, 1850, 2600); GND(s, 2720, 3680); GND(s, 3810, 4200); GND(s, 4320, 4700);
  s.ents.push({ type: 'dropTile', x: 1720, y: FY, w: 130, h: 30, state: 'solid', t: 0 });
  s.ents.push({ type: 'dropTile', x: 3680, y: FY, w: 130, h: 30, state: 'solid', t: 0 });
  s.ents.push({ type: 'uiBlock', triggerX: 400, state: 'hud', t: 0, x: 0, y: 0, w: 112, h: 34, vx: 0, vy: 0, rot: 0, hideT: 0 });
  s.ents.push({ type: 'uiBlock', triggerX: 2880, state: 'hud', t: 0, x: 0, y: 0, w: 112, h: 34, vx: 0, vy: 0, rot: 0, hideT: 0 });
  s.ents.push({ type: 'uiBlock', triggerX: 3900, state: 'hud', t: 0, x: 0, y: 0, w: 112, h: 34, vx: 0, vy: 0, rot: 0, hideT: 0 });
  s.fcs = [
    { x: 1500, x0: 1720, x1: 1850, started: false, t: 0, cracked: false, flipped: false },
    { x: 3420, x0: 3680, x1: 3810, started: false, t: 0, cracked: false, flipped: false },
  ];
  CP(s, 1060);
  CP(s, 1990);
  CP(s, 3230);
  CP(s, 4420);
  PSPIKE(s, 2320, 60, 2240);
  DOOR(s, 4560, 'real');
  SIGN(s, 260, '이제 끝');
  SIGN(s, 1250, '뻥!');
  SIGN(s, 2160, '진짜 끝');
  SIGN(s, 3330, '또 뻥!');
  return s;
}
function S11() {
  const s = ns(10, '질주 본능', 'rush', 5100);
  CEIL(s); WALLS(s);
  GND(s, 0, 400); GND(s, 1610, 2600); GND(s, 3810, 4300); GND(s, 4750, 5100);
  CRUMBLE_RUN(s, 400, 940); CRUMBLE_RUN(s, 1050, 1500); CRUMBLE_RUN(s, 2600, 3140); CRUMBLE_RUN(s, 3250, 3700); CRUMBLE_RUN(s, 4300, 4750);
  s.ents.push({ type: 'chaser', active: false, x: -20, w: 56, v: 0, t: 0, triggerX: 330, v0: 185, acc: 15, vmax: 220, spawnAt: -20, fromX: 330 });
  s.ents.push({ type: 'chaser', active: false, x: -20, w: 56, v: 0, t: 0, triggerX: 2380, v0: 190, acc: 18, vmax: 230, spawnAt: 2000, fromX: 2380 });
  s.ents.push({ type: 'chaser', active: false, x: -20, w: 56, v: 0, t: 0, triggerX: 4100, v0: 200, acc: 25, vmax: 245, spawnAt: 3700, fromX: 4100 });
  CP(s, 1960);
  CP(s, 3960);
  PSPIKE(s, 1840, 60, 1760);
  PSPIKE(s, 2200, 60, 2120);
  PSPIKE(s, 4190, 60, 4110);
  DOOR(s, 4960, 'real');
  SIGN(s, 260, '천천히');
  SIGN(s, 2100, '더 빨리');
  return s;
}
function S12() {
  const s = ns(11, '최후의 인성', 'finale', 6400);
  CEIL(s); WALLS(s);
  GND(s, 0, 440); GND(s, 560, 1200); GND(s, 1770, 3300); GND(s, 3420, 3660); GND(s, 3780, 4300); GND(s, 4870, 5450); GND(s, 5570, 6400);
  TDOOR(s, 440, 120);
  CRUMBLE_RUN(s, 1200, 1650);
  TDOOR(s, 3660, 120);
  CRUMBLE_RUN(s, 4300, 4750);
  PSPIKE(s, 640, 60, 570);
  DOOR(s, 800, 'poof', { hopTo: 950 });
  CP(s, 1080);
  FAKEFLAG(s, 1960, 2);
  PSPIKE(s, 2100, 60, 2020);
  CP(s, 2300);
  DOOR(s, 2700, 'fakeClear', { tag: 'fc' });
  s.ents.push({ type: 'chaser', active: false, x: -20, w: 56, v: 0, t: 0, triggerX: 999999, v0: 170, acc: 25, vmax: 195, spawnAt: -20, afterFc: 'fc', fromX: 2700 });
  PSPIKE(s, 2950, 60, 2870);
  PSPIKE(s, 3540, 60, 3460);
  PSPIKE(s, 3920, 60, 3840);
  FAKEFLAG(s, 4960, 1);
  CP(s, 5080);
  PSPIKE(s, 5210, 60, 5130);
  PSPIKE(s, 5720, 60, 5640);
  DOOR(s, 6120, 'finalReal');
  SIGN(s, 260, '진짜 끝');
  SIGN(s, 1830, '믿어봐');
  SIGN(s, 5900, '이번엔 진짜');
  return s;
}
// ---------- v17: World 3 설산 & 얼음 동굴 (13~18) ----------
function S13() {
  const s = ns(12, '미끄럼 주의', 'glacier', 5200);
  CEIL(s); WALLS(s);
  GND(s, 0, 740); GND(s, 860, 1300); GND(s, 1420, 2300); GND(s, 2420, 3000); GND(s, 3000, 3300);
  GND(s, 3420, 3700); GND(s, 3820, 4380); GND(s, 4500, 5200);
  TDOOR(s, 740, 120); TDOOR(s, 1300, 120); TDOOR(s, 2300, 120); TDOOR(s, 3300, 120); TDOOR(s, 3700, 120); TDOOR(s, 4380, 120);
  ICE(s, 440, 1620); ICE(s, 1740, 2860); ICE(s, 3000, 3700); ICE(s, 3820, 4380);
  PSPIKE(s, 1880, 64, 1760); PSPIKE(s, 2080, 64, 1980);
  PSPIKE(s, 3160, 64, 3060); PSPIKE(s, 3560, 64, 3460);
  PSPIKE(s, 4020, 64, 3940); PSPIKE(s, 4240, 64, 4160);
  PSPIKE(s, 4720, 64, 4640);
  CP(s, 1660); CP(s, 2900); CP(s, 4540);
  DOOR(s, 5040, 'real');
  SIGN(s, 290, '미끄럼 주의');
  SIGN(s, 1490, '그냥 미끄러져');
  SIGN(s, 2550, '브레이크?');
  SIGN(s, 4620, '진짜 끝');
  STAR(s, 1880, FY - 112);
  return s;
}
function S14() {
  const s = ns(13, '고드름 협곡', 'frost', 4400);
  CEIL(s); WALLS(s);
  GND(s, 0, 420); GND(s, 640, 980); GND(s, 1200, 2160); GND(s, 2380, 2900); GND(s, 3120, 4400);
  ICICLE(s, 530, 330, 70, 'step', 360);
  ICICLE(s, 1090, 330, 70, 'step', 920);
  ICICLE(s, 2270, 330, 70, 'step', 2100);
  ICICLE(s, 3010, 330, 70, 'step', 2840);
  ICICLE(s, 1500, FY - 28, 52, 'spike', 1300);
  ICICLE(s, 1750, FY - 28, 52, 'spike', 1550);
  ICICLE(s, 1970, FY - 28, 52, 'spike', 1770);
  ICICLE(s, 3760, FY - 28, 52, 'spike', 3560);
  CP(s, 1280); CP(s, 2450); CP(s, 3180);
  PSPIKE(s, 3320, 64, 3240); PSPIKE(s, 3540, 64, 3460);
  DOOR(s, 4290, 'real');
  SIGN(s, 290, '고드름 조심');
  SIGN(s, 760, '발판이 된다');
  SIGN(s, 2420, '가시가 된다');
  SIGN(s, 4150, '진짜 끝');
  STAR(s, 1750, FY - 112);
  return s;
}
function S15() {
  const s = ns(14, '거울 분신', 'glacier', 4400);
  CEIL(s); WALLS(s);
  GND(s, 0, 1040); GND(s, 1160, 1900); GND(s, 2020, 3260); GND(s, 3380, 4400);
  // mirror A
  GATE(s, 720, 'mg1'); MIRROR(s, 800, 620, 716, 1060, 'mg1');
  // mirror B
  GATE(s, 1560, 'mg2'); MIRROR(s, 1640, 1460, 1556, 1880, 'mg2');
  // mirror C
  GATE(s, 2800, 'mg3'); MIRROR(s, 2880, 2600, 2796, 3220, 'mg3');
  CP(s, 1320); CP(s, 2080); CP(s, 3080); CP(s, 3440);
  PSPIKE(s, 1250, 64, 1180); PSPIKE(s, 2220, 64, 2140); PSPIKE(s, 2400, 64, 2320);
  PSPIKE(s, 3580, 64, 3500); PSPIKE(s, 3800, 64, 3720);
  DOOR(s, 4200, 'real');
  SIGN(s, 290, '거울 조심');
  SIGN(s, 4050, '진짜 끝');
  STAR(s, 1640, FY - 112);
  return s;
}
function S16() {
  const s = ns(15, '눈속임 투명', 'frost', 4800);
  CEIL(s); WALLS(s);
  GND(s, 0, 420); GND(s, 1220, 1900); GND(s, 2600, 3000); GND(s, 3120, 3600); GND(s, 4150, 4800);
  TDOOR(s, 3000, 120);
  GHOST(s, 540, FY, 110, 24); GHOST(s, 770, FY, 110, 24); GHOST(s, 1000, FY, 110, 24);
  GHOST(s, 2010, FY - 70, 100, 24); GHOST(s, 2230, FY - 70, 100, 24); GHOST(s, 2450, FY - 70, 100, 24);
  GHOST(s, 3720, FY - 40, 100, 26); GHOST(s, 3940, FY - 40, 100, 26);
  CP(s, 1300); CP(s, 2900); CP(s, 3240); CP(s, 4200);
  PSPIKE(s, 2840, 64, 2760); PSPIKE(s, 3440, 64, 3360);
  PSPIKE(s, 4380, 64, 4300); PSPIKE(s, 4600, 64, 4520);
  DOOR(s, 4720, 'real');
  SIGN(s, 290, '눈을 믿어');
  SIGN(s, 1560, '안 보인다');
  SIGN(s, 2680, '투명 발판');
  SIGN(s, 4500, '진짜 끝');
  STAR(s, 2280, 250);
  return s;
}
function S17() {
  const s = ns(16, '눈사태 질주', 'glacier', 4900);
  CEIL(s); WALLS(s);
  GND(s, 0, 460); GND(s, 1000, 1500); GND(s, 2000, 2600); GND(s, 3100, 3600); GND(s, 4100, 4900);
  CRUMBLE_RUN(s, 460, 1000); CRUMBLE_RUN(s, 1500, 2000); CRUMBLE_RUN(s, 2600, 3100); CRUMBLE_RUN(s, 3600, 4100);
  SNOWBALL(s, 380, 120, 380, 175, 14, 215);
  SNOWBALL(s, 2440, 2000, 2440, 185, 16, 226);
  SNOWBALL(s, 3540, 3100, 3540, 195, 18, 234);
  PSPIKE(s, 1180, 64, 1100); PSPIKE(s, 2200, 64, 2120); PSPIKE(s, 3280, 64, 3200); PSPIKE(s, 4260, 64, 4180);
  CP(s, 1040); CP(s, 2040); CP(s, 3140); CP(s, 4140);
  DOOR(s, 4720, 'real');
  SIGN(s, 300, '조용히 가');
  SIGN(s, 4400, '진짜 끝');
  STAR(s, 2200, FY - 112);
  return s;
}
function S18() {
  const s = ns(17, '빙하의 왕', 'aurora', 4500);
  CEIL(s); WALLS(s);
  GND(s, 0, 1120); GND(s, 1340, 2160); GND(s, 2380, 2640); GND(s, 2720, 2920); GND(s, 3140, 4500);
  ICE(s, 500, 4500);
  GATE(s, 760, 'bk1'); MIRROR(s, 830, 620, 756, 1140, 'bk1');
  ICICLE(s, 1230, 330, 70, 'step', 840);
  ICICLE(s, 1620, FY - 28, 52, 'spike', 1420);
  ICICLE(s, 1840, FY - 28, 52, 'spike', 1640);
  ICICLE(s, 2040, FY - 28, 52, 'spike', 1840);
  ICICLE(s, 2270, 330, 70, 'step', 1940);
  ICICLE(s, 3030, 330, 70, 'step', 2700);
  s.ents.push({ type: 'trapdoor', x: 2640, y: FY, w: 80, h: 30, autoStep: false, state: 'idle', t: 0, delay: 0.2 });
  DOOR(s, 2520, 'fakeBrick');
  DOOR(s, 2680, 'fakeFall');
  DOOR(s, 3300, 'fakeSpring', { flyTo: 3180 });
  DOOR(s, 3640, 'real');
  CP(s, 1390); CP(s, 2430); CP(s, 3200);
  PSPIKE(s, 3480, 64, 3400);
  SIGN(s, 300, '빙하의 왕');
  SIGN(s, 610, '거울을 봐');
  SIGN(s, 2470, '또 가짜');
  SIGN(s, 4240, '진짜 끝');
  STAR(s, 2680, FY - 112);
  return s;
}
// ---------- v17: World 4 정전 연구소 & 스튜디오 (19~24) ----------
function S19() {
  const s = ns(18, '정전 주의', 'slate', 5150);
  s.dark = true;
  CEIL(s); WALLS(s);
  GND(s, 0, 900); GND(s, 1020, 1700); GND(s, 1820, 2400); GND(s, 2520, 3200); GND(s, 3320, 4000); GND(s, 4120, 5150);
  TDOOR(s, 900, 120); TDOOR(s, 1700, 120); TDOOR(s, 2400, 120); TDOOR(s, 3200, 120); TDOOR(s, 4000, 120);
  CP(s, 1080); CP(s, 1900); CP(s, 2600); CP(s, 3400); CP(s, 4200);
  PSPIKE(s, 640, 64, 560);
  PSPIKE(s, 1300, 64, 1220); PSPIKE(s, 1500, 64, 1420);
  PSPIKE(s, 2060, 64, 1980); PSPIKE(s, 2260, 64, 2180);
  PSPIKE(s, 2660, 64, 2580);
  PSPIKE(s, 3560, 64, 3480); PSPIKE(s, 3760, 64, 3680);
  PSPIKE(s, 4320, 64, 4240); PSPIKE(s, 4520, 64, 4440); PSPIKE(s, 4820, 64, 4740);
  DOOR(s, 2950, 'poof', { hopTo: 3160 });
  DOOR(s, 5000, 'real');
  SIGN(s, 290, '정전 주의');
  SIGN(s, 4620, '진짜 끝');
  STAR(s, 2060, FY - 112);
  return s;
}
function S20() {
  const s = ns(19, '대형화/소형화', 'teal', 4520);
  CEIL(s); WALLS(s);
  GND(s, 0, 760); GND(s, 1210, 1800); GND(s, 1940, 2760); GND(s, 2760, 3340); GND(s, 3440, 3680); GND(s, 3850, 4520);
  s.solids.push({ x: 760, y: 286, w: 140, h: 134, style: 'block' });
  GND(s, 900, 1210, 286);
  s.solids.push({ x: 1090, y: 0, w: 120, h: 266, style: 'ceil' });
  s.solids.push({ x: 1500, y: 0, w: 160, h: 396, style: 'ceil' });
  GND(s, 2300, 2760, 286);
  s.solids.push({ x: 2160, y: 286, w: 140, h: 134, style: 'block' });
  SPK(s, 2400, 260, 70, 26, 'up');
  s.solids.push({ x: 3040, y: 0, w: 170, h: 396, style: 'ceil' });
  SIZEPAD(s, 560, 2); SIZEPAD(s, 990, 0.5, 286); SIZEPAD(s, 1700, 2);
  SIZEPAD(s, 2920, 0.5); SIZEPAD(s, 3560, 2);
  CP(s, 1270); CP(s, 2020); CP(s, 2820); CP(s, 3490); CP(s, 3920);
  DOOR(s, 4380, 'real');
  SIGN(s, 290, '커지고 작아져');
  SIGN(s, 700, '커져야 넘는다');
  SIGN(s, 1420, '낮아진다');
  SIGN(s, 3610, '다시 크게');
  SIGN(s, 4240, '진짜 끝');
  STAR(s, 2210, 292);
  return s;
}
function S21() {
  const s = ns(20, '리모컨 배신', 'amber', 5700);
  CEIL(s); WALLS(s);
  GND(s, 0, 760); GND(s, 880, 1560); GND(s, 1680, 2400); GND(s, 2520, 3200); GND(s, 3320, 4000); GND(s, 4120, 4900); GND(s, 5020, 5700);
  TDOOR(s, 760, 120); TDOOR(s, 1560, 120); TDOOR(s, 2400, 120); TDOOR(s, 3200, 120); TDOOR(s, 4000, 120); TDOOR(s, 4900, 120);
  s.ents.push({ type: 'uiBlock', triggerX: 400, kind: 'pause', state: 'hud', t: 0, x: 0, y: 0, w: 56, h: 56, vx: 0, vy: 0, rot: 0, hideT: 0 });
  s.ents.push({ type: 'uiBlock', triggerX: 1250, kind: 'restart', state: 'hud', t: 0, x: 0, y: 0, w: 56, h: 56, vx: 0, vy: 0, rot: 0, hideT: 0 });
  s.ents.push({ type: 'uiBlock', triggerX: 2000, kind: 'pause', state: 'hud', t: 0, x: 0, y: 0, w: 56, h: 56, vx: 0, vy: 0, rot: 0, hideT: 0 });
  s.ents.push({ type: 'uiBlock', triggerX: 2700, kind: 'restart', state: 'hud', t: 0, x: 0, y: 0, w: 56, h: 56, vx: 0, vy: 0, rot: 0, hideT: 0 });
  s.ents.push({ type: 'uiBlock', triggerX: 3500, kind: 'pause', state: 'hud', t: 0, x: 0, y: 0, w: 56, h: 56, vx: 0, vy: 0, rot: 0, hideT: 0 });
  s.ents.push({ type: 'uiBlock', triggerX: 4300, kind: 'restart', state: 'hud', t: 0, x: 0, y: 0, w: 56, h: 56, vx: 0, vy: 0, rot: 0, hideT: 0 });
  s.zooms = [{ x: 860, zoom: 1.5 }, { x: 1700, zoom: 1.0 }, { x: 2540, zoom: 1.65 }, { x: 3340, zoom: 1.0 }, { x: 4140, zoom: 1.8 }, { x: 5000, zoom: 1.0 }];
  PSPIKE(s, 1120, 64, 1040); PSPIKE(s, 3080, 64, 3000); PSPIKE(s, 3860, 64, 3780); PSPIKE(s, 4740, 64, 4660);
  CP(s, 960); CP(s, 1780); CP(s, 2620); CP(s, 3420); CP(s, 4220);
  DOOR(s, 5500, 'real');
  SIGN(s, 290, '리모컨 조심');
  SIGN(s, 5300, '진짜 끝');
  STAR(s, 820, FY - 108);
  return s;
}
function S22() {
  const s = ns(21, '리듬 레이저', 'teal', 4900);
  CEIL(s); WALLS(s);
  GND(s, 0, 3400); GND(s, 3520, 4000); GND(s, 4120, 4900);
  TDOOR(s, 3400, 120); TDOOR(s, 4000, 120);
  LASER(s, 780, CY, FY, 'flip', { match: 0 });
  LASER(s, 1060, CY, FY, 'flip', { match: 1 });
  LASER(s, 1340, CY, FY, 'flip', { match: 0 });
  LASER(s, 1660, CY, FY, 'flip', { match: 1 });
  LASER(s, 1900, CY, FY, 'flip', { match: 0 });
  LASER(s, 2140, CY, FY, 'flip', { match: 1 });
  LASER(s, 2420, CY, FY, 'pulse', { period: 2.2, onDur: 0.95, phase: 0 });
  LASER(s, 2780, CY, FY, 'pulse', { period: 1.8, onDur: 0.75, phase: 0.4 });
  LASER(s, 3660, CY, FY, 'flip', { match: 0 });
  LASER(s, 3900, CY, FY, 'flip', { match: 1 });
  LASER(s, 4300, CY, FY, 'flip', { match: 0 });
  LASER(s, 4540, CY, FY, 'flip', { match: 1 });
  LASER(s, 4740, CY, FY, 'pulse', { period: 1.6, onDur: 0.7, phase: 0.2 });
  PSPIKE(s, 1450, 64, 1370); PSPIKE(s, 3220, 64, 3140);
  CP(s, 1180); CP(s, 2020); CP(s, 2300); CP(s, 3300); CP(s, 3560); CP(s, 4160);
  DOOR(s, 4860, 'real');
  SIGN(s, 290, '비트에 맞춰');
  SIGN(s, 4640, '진짜 끝');
  STAR(s, 3220, FY - 112);
  return s;
}
function S23() {
  const s = ns(22, '시간 정지', 'slate', 5000);
  s.slowTime = true;
  CEIL(s); WALLS(s);
  GND(s, 0, 5000);
  PRESS(s, 700, 0.0, 1.8); PRESS(s, 1020, 0.5, 2.0);
  PRESS(s, 2860, 0.2, 1.6); PRESS(s, 3150, 0.7, 1.6);
  PRESS(s, 4260, 0.1, 1.8); PRESS(s, 4660, 0.6, 1.8);
  PSPIKE(s, 1420, 64, 1340); PSPIKE(s, 1640, 64, 1560); PSPIKE(s, 1860, 64, 1780);
  PSPIKE(s, 2360, 64, 2280);
  PSPIKE(s, 3420, 64, 3340); PSPIKE(s, 3620, 64, 3540); PSPIKE(s, 3820, 64, 3740); PSPIKE(s, 4020, 64, 3940);
  PSPIKE(s, 4460, 64, 4380);
  PSPIKE(s, 2150, 64, 2070); PSPIKE(s, 2560, 64, 2480);
  CP(s, 1200); CP(s, 1960); CP(s, 2650); CP(s, 3250); CP(s, 4100);
  DOOR(s, 4880, 'real');
  SIGN(s, 290, '움직여야 흐른다');
  SIGN(s, 4750, '진짜 끝');
  STAR(s, 1640, FY - 112);
  return s;
}
function S24() {
  const s = ns(23, '실험실 폭주', 'amber', 5280);
  s.dark = true; s.slowTime = true;
  CEIL(s); WALLS(s);
  GND(s, 0, 1000); GND(s, 1140, 1900); GND(s, 2040, 2820); GND(s, 2960, 4400); GND(s, 4540, 5280);
  s.solids.push({ x: 640, y: 0, w: 180, h: 396, style: 'ceil' });
  s.solids.push({ x: 2260, y: 0, w: 180, h: 396, style: 'ceil' });
  SIZEPAD(s, 520, 0.5); SIZEPAD(s, 880, 2);
  SIZEPAD(s, 2140, 0.5); SIZEPAD(s, 2500, 2);
  s.ents.push({ type: 'chaser', active: false, x: -20, w: 56, v: 0, t: 0, triggerX: 1500, v0: 70, acc: 9, vmax: 115, spawnAt: 1150, fromX: 1500, laser: true });
  PSPIKE(s, 1300, 64, 1220); PSPIKE(s, 2640, 64, 2560);
  PRESS(s, 3220, 0.1, 1.8); PRESS(s, 3480, 0.6, 1.8); PRESS(s, 3840, 0.35, 2.0); PRESS(s, 4700, 0.2, 1.8);
  PSPIKE(s, 4020, 64, 3940); PSPIKE(s, 4240, 64, 4160); PSPIKE(s, 4920, 64, 4840);
  CP(s, 1420); CP(s, 2100); CP(s, 3040); CP(s, 3380); CP(s, 3700); CP(s, 3980); CP(s, 4590);
  DOOR(s, 5100, 'real');
  SIGN(s, 290, '실험실 폭주');
  SIGN(s, 4980, '진짜 끝');
  STAR(s, 1300, FY - 112);
  return s;
}
// ---------- v17: World 5 황금 천공 성채 (25~30) ----------
function S25() {
  const s = ns(24, '하늘의 징검다리', 'sunset', 4300);
  CEIL(s); WALLS(s);
  GND(s, 0, 420); GND(s, 1150, 1560); GND(s, 2380, 2760); GND(s, 3540, 4300);
  CLOUD(s, 500, 400, 112, 'duck', 1, 56);
  CLOUD(s, 712, 385, 112, 'duck', 1, 56);
  CLOUD(s, 940, 385, 112, 'slide', 1, 50);
  CLOUD(s, 1640, 395, 110, 'duck', 1, 56);
  CLOUD(s, 1820, 375, 110, 'slide', -1, 50);
  CLOUD(s, 2000, 395, 110, 'duck', 1, 56);
  CLOUD(s, 2180, 375, 110, 'slide', 1, 50);
  CLOUD(s, 2850, 390, 108, 'duck', 1, 56);
  CLOUD(s, 3030, 372, 108, 'slide', 1, 56);
  CLOUD(s, 3210, 390, 108, 'duck', 1, 56);
  CLOUD(s, 3380, 372, 108, 'slide', 1, 56);
  PSPIKE(s, 1440, 64, 1360); PSPIKE(s, 2640, 64, 2560);
  PSPIKE(s, 3820, 64, 3740); PSPIKE(s, 4020, 64, 3940);
  CP(s, 1240); CP(s, 2460); CP(s, 3620);
  DOOR(s, 4180, 'real');
  SIGN(s, 290, '구름을 믿어');
  SIGN(s, 2480, '웃고 있지');
  SIGN(s, 4040, '진짜 끝');
  STAR(s, 990, 270);
  return s;
}
function S26() {
  const s = ns(25, '바람의 장난', 'sunset', 4700);
  CEIL(s); WALLS(s);
  GND(s, 0, 520); GND(s, 760, 1200); GND(s, 1450, 2280); GND(s, 2560, 3580); GND(s, 3820, 4700);
  WIND(s, 430, 1100, 1.5, 0.0, 1, 240);
  WIND(s, 1090, 1700, 1.35, 0.25, 1, 240);
  WIND(s, 2130, 3000, 1.2, 0.1, 1, 250);
  WIND(s, 3480, 4100, 1.5, 0.5, 1, 240);
  BALLOON(s, 800, 240); BALLOON(s, 1560, 230); BALLOON(s, 2720, 235); BALLOON(s, 3320, 225); BALLOON(s, 3950, 235);
  PSPIKE(s, 1800, 64, 1720); PSPIKE(s, 2020, 64, 1940);
  PSPIKE(s, 3160, 64, 3080); PSPIKE(s, 3360, 64, 3280);
  CP(s, 830); CP(s, 1520); CP(s, 2630); CP(s, 3880);
  DOOR(s, 4560, 'real');
  SIGN(s, 290, '바람의 장난');
  SIGN(s, 1100, '기다려');
  SIGN(s, 4460, '진짜 끝');
  STAR(s, 2320, FY - 100);
  return s;
}
function S27() {
  const s = ns(26, '열쇠가 도망쳤다', 'royal', 4300);
  CEIL(s); WALLS(s);
  GND(s, 0, 940); GND(s, 1060, 2000); GND(s, 2120, 3040); GND(s, 3160, 4300);
  TDOOR(s, 940, 120); TDOOR(s, 2000, 120); TDOOR(s, 3040, 120);
  KEY(s, 520, 846, 640, 'k1'); GATE(s, 880, 'k1');
  KEY(s, 1560, 1866, 1680, 'k2'); GATE(s, 1900, 'k2');
  KEY(s, 2280, 2720, 2440, 'k3'); GATE(s, 2760, 'k3');
  PSPIKE(s, 1280, 64, 1200); PSPIKE(s, 2900, 64, 2820);
  PSPIKE(s, 3380, 64, 3300); PSPIKE(s, 3620, 64, 3540); PSPIKE(s, 3840, 64, 3760);
  CP(s, 925); CP(s, 1120); CP(s, 2180); CP(s, 3220); CP(s, 3720);
  DOOR(s, 4120, 'real');
  SIGN(s, 290, '열쇠가 도망쳤다');
  SIGN(s, 1540, '이번 열쇠');
  SIGN(s, 3980, '진짜 끝');
  STAR(s, 2560, FY - 112);
  return s;
}
function S28() {
  const s = ns(27, '데자뷰', 'royal', 4000);
  CEIL(s); WALLS(s);
  // R0
  GND(s, 0, 620); GND(s, 740, 1300);
  TDOOR(s, 620, 120);
  s.solids.push({ x: 880, y: FY - 60, w: 120, h: 60, style: 'block' });
  PSPIKE(s, 380, 64, 300);
  DOOR(s, 1140, 'poof', { hopTo: 1400 });
  // R1
  GND(s, 1300, 1940); GND(s, 2060, 2600);
  TDOOR(s, 1940, 120);
  s.ents.push({ type: 'trapdoor', x: 2180, y: FY - 60, w: 120, h: 30, autoStep: true, state: 'idle', t: 0, delay: 0.18 });
  PSPIKE(s, 1680, 64, 1600); PSPIKE(s, 2440, 64, 2360);
  DOOR(s, 2560, 'poof', { hopTo: 2800 });
  // R2
  GND(s, 2600, 3240); GND(s, 3320, 4000);
  s.solids.push({ x: 2860, y: FY - 60, w: 120, h: 60, style: 'block' });
  s.ents.push({ type: 'trapdoor', x: 3240, y: FY, w: 80, h: 30, autoStep: false, state: 'idle', t: 0, delay: 0.2 });
  DOOR(s, 3280, 'fakeFall');
  DOOR(s, 3480, 'fakeSpring', { flyTo: 2800 });
  DOOR(s, 3640, 'real');
  CP(s, 560); CP(s, 1400); CP(s, 2700); CP(s, 3380);
  SIGN(s, 290, '다시 이 방');
  SIGN(s, 1540, '또 이 방');
  SIGN(s, 2840, '또또 이 방');
  SIGN(s, 3760, '진짜 끝');
  STAR(s, 3280, FY - 105);
  return s;
}
function S29() {
  const s = ns(28, '올스타 러시', 'wine', 5050);
  CEIL(s); WALLS(s);
  // Seg1: ice + pop spike + trapdoor gap (0..1080)
  GND(s, 0, 640); GND(s, 760, 1080);
  TDOOR(s, 640, 120);
  ICE(s, 360, 1080);
  PSPIKE(s, 920, 64, 840);
  CP(s, 800);
  // Seg2: gravity flip (1080..1800)
  GND(s, 1080, 1180); GND(s, 1320, 1800);
  TDOOR(s, 1180, 140);
  s.solids.push({ x: 1100, y: 0, w: 650, h: 70, style: 'ceil' });
  SPK(s, 1560, 70, 90, 26, 'down');
  SPK(s, 1330, FY - 26, 110, 26, 'up');
  s.flips = [{ kind: 'ceil', x0: 1175, x1: 1325 }, { kind: 'floor', x: 1750, x1: 900000 }];
  // Seg3: poof door + crumble (1800..2560)
  GND(s, 1800, 1880); GND(s, 2180, 2560);
  CRUMBLE_RUN(s, 1880, 2180);
  DOOR(s, 1960, 'poof', { hopTo: 2240 });
  CP(s, 2300);
  // Seg4: seesaw + crumbs (2560..3200)
  GND(s, 2560, 2650); GND(s, 3200, 5050);
  s.ents.push({ type: 'seesaw', px: 2800, py: 380, half: 150, th: 0, max: 0.244, landed: false });
  for (let i = 0; i < 3; i++) s.ents.push(crumble(2950 + i * 84, FY, 84, 20, 0.42));
  // Seg5: lasers + UI block (3200..4400)
  LASER(s, 3420, CY, FY, 'pulse', { period: 1.5, onDur: 0.7, phase: 0 });
  s.ents.push({ type: 'uiBlock', triggerX: 3600, kind: 'restart', state: 'hud', t: 0, x: 0, y: 0, w: 56, h: 56, vx: 0, vy: 0, rot: 0, hideT: 0 });
  LASER(s, 3980, CY, FY, 'pulse', { period: 1.5, onDur: 0.7, phase: 0.75 });
  CP(s, 3250); CP(s, 4060);
  // Seg6: finale (4400..5050)
  PSPIKE(s, 4540, 64, 4460); PSPIKE(s, 4740, 64, 4660);
  DOOR(s, 4940, 'real');
  SIGN(s, 290, '올스타 러시');
  SIGN(s, 4830, '진짜 끝');
  STAR(s, 2800, FY - 112);
  return s;
}
function S30() {
  const s = ns(29, '최종 인성 대왕', 'wine', 5300);
  CEIL(s); WALLS(s);
  GND(s, 0, 1400); GND(s, 1520, 2300); GND(s, 2420, 2700); GND(s, 3060, 3600); GND(s, 3720, 4200); GND(s, 4320, 5300);
  TDOOR(s, 1400, 120); TDOOR(s, 2300, 120);
  CRUMBLE_RUN(s, 2700, 3060);
  TDOOR(s, 3600, 120); TDOOR(s, 4200, 120);
  PSPIKE(s, 900, 64, 820);
  PSPIKE(s, 1700, 64, 1620); PSPIKE(s, 1960, 64, 1880);
  PSPIKE(s, 3160, 64, 3080);
  PSPIKE(s, 3840, 64, 3760);
  PSPIKE(s, 4460, 64, 4380);
  FAKEEND(s, 3300, 0); FAKEEND(s, 3980, 1); FAKEEND(s, 4600, 2);
  CP(s, 1120); CP(s, 2120); CP(s, 3400); CP(s, 3760); CP(s, 4340);
  DOOR(s, 5060, 'finalReal');
  SIGN(s, 290, '최종 인성 대왕');
  SIGN(s, 4880, '이번엔 진짜');
  STAR(s, 3690, FY - 110);
  return s;
}
const STAGES = [S1, S2, S3, S4, S5, S6, S7, S8, S9, S10, S11, S12, S13, S14, S15, S16, S17, S18, S19, S20, S21, S22, S23, S24, S25, S26, S27, S28, S29, S30];
const STAGE_NAMES = ['첫걸음', '안전 제일', '반대로 뛴다', '도망치는 문', '박자의 압박', '삼지선다', '거꾸로 월드', '달나라 트롤', '배신의 깃발', 'UI의 배신', '질주 본능', '최후의 인성', '미끄럼 주의', '고드름 협곡', '거울 분신', '눈속임 투명', '눈사태 질주', '빙하의 왕', '정전 주의', '대형화/소형화', '리모컨 배신', '리듬 레이저', '시간 정지', '실험실 폭주', '하늘의 징검다리', '바람의 장난', '열쇠가 도망쳤다', '데자뷰', '올스타 러시', '최종 인성 대왕'];
const STAGE_PAL = ['cream', 'mint', 'mustard', 'coral', 'signal', 'plum', 'lavender', 'moon', 'moss', 'obsidian', 'rush', 'finale', 'glacier', 'frost', 'glacier', 'frost', 'glacier', 'aurora', 'slate', 'teal', 'amber', 'teal', 'slate', 'amber', 'sunset', 'sunset', 'royal', 'royal', 'wine', 'wine'];

// ---------- game state ----------
const G = {
  mode: 'title',          // title | select | play | pause | clear | ending
  stageIdx: 0,
  st: null, p: null, pal: PAL.cream,
  time: 0, simT: 0, playT: 0,
  camX: 0, camShakeX: 0, camShakeY: 0,
  shake: 0, hitstop: 0, flash: 0, flashCol: '#ffffff',
  toast: null, banner: null, cp: null,
  deaths: 0, cleared: false, clearT: 0, clearFinal: false,
  clearStats: null,
  frozen: false,
  fx: [],
  selIdx: 0,
  ending: { t: 0, confT: 0, fwT: 0 },
  title: { t: 0 },
  zoom: 1, zoomT: 1,
  hazScale: 1,
  fake: null,
  selWorld: 0,
};
const IN = { left: false, right: false, jumpDown: false, prevJumpDown: false, jumpLatch: false };
const COLL = [];

function palOf_(st) { return palOf(st.pal); }

function makePlayer(st) {
  return {
    x: st.spawnX, y: FY - PH, w: PW, h: PH, vx: 0, vy: 0,
    onGround: false, onSeesaw: false, coyote: 0, buffer: 0, jumping: false,
    facing: 1, grav: 1, dead: false, deadT: 0,
    sq: 0, sqv: 0, landT: 0, runPhase: 0, popT: 0, skidCd: 0,
    blink: 0, blinkT: 1.6 + Math.random() * 2.4,
    exprT: 0, invuln: 0, sz: 1, szT: 1, onIce: false,
    fly: null, spin: 0, groundEnt: null, prevGround: false, airT: 0, idleT: 0,
    stepAcc: 0, deadCause: '', hopHop: 0,
    wallDir: 0, wallT: 0, wallSlide: false, kickDir: 0, wallKickT: 0, slideDustT: 0, dashCd: 0,
  };
}
function applyStarSave(st, i) {
  if (!st) return;
  const taken = lsGet('s.' + i) === '1';
  for (const e of st.ents) if (e.type === 'star') e.taken = taken;
}
function viewWNow() { return viewW / (G.zoom || 1); }

function camClampX(x) {
  const st = G.st; if (!st) return 0;
  const vw = viewWNow();
  const maxX = st.width - vw;
  if (maxX <= 0) return maxX / 2;
  return clamp(x, 0, maxX);
}
function camTarget(snap) {
  const p = G.p, st = G.st;
  const vw = viewWNow();
  const look = p.facing * 46 + clamp(p.vx * 0.12, -70, 70);
  return camClampX(p.x + p.w / 2 - vw * 0.40 + look);
}

// ---------- stage lifecycle ----------
function startStage(i) {
  G.stageIdx = i;
  G.st = STAGES[i]();
  G.pal = palOf_(G.st);
  applyStarSave(G.st, i);
  G.p = makePlayer(G.st);
  G.deaths = 0; lsSet('d.' + i, 0);
  G.cp = null;
  G.cleared = false; G.clearT = 0; G.clearFinal = false; G.clearStats = null;
  G.mode = 'play'; G.playT = 0;
  G.fx.length = 0; G.banner = null; G.toast = null;
  G.hitstop = 0; G.shake = 0; G.flash = 0;
  G.zoom = 1; G.zoomT = 1; G.hazScale = 1; G.fake = null;
  G.simT = 0;
  IN.prevJumpDown = IN.jumpDown;
  IN.jumpLatch = false;
  G.camX = camTarget(true);
  sceneDirty = true;
  bakeStage();
}
function respawn() {
  const i = G.stageIdx;
  G.st = STAGES[i]();
  G.pal = palOf_(G.st);
  applyStarSave(G.st, i);
  G.p = makePlayer(G.st);
  G.cleared = false;
  G.mode = 'play';
  G.hitstop = 0; G.shake = 0; G.flash = 0; G.banner = null; G.toast = null;
  G.fx.length = 0;
  G.zoom = 1; G.zoomT = 1; G.hazScale = 1; G.fake = null;
  const st = G.st, p = G.p;
  if (G.cp) {
    p.x = clamp(G.cp.x - p.w / 2, 2, st.width - 2 - p.w);
    p.y = G.cp.y - p.h;
    p.onGround = true; p.prevGround = true; p.coyote = COYOTE_T;
    for (const e of st.ents) {
      if (e.type === 'checkpoint' && Math.abs(e.x - G.cp.x) < 2) e.active = true;
      if (e.type === 'crackedWall' && (Math.abs(e.x + e.w / 2 - G.cp.x) < 100 || e.x + e.w <= G.cp.x)) e.state = 'broken';
      if (e.type === 'door' && e.hidden && e.x < G.cp.x) e.hidden = false;
      if (e.type === 'trapdoor' && e.x + e.w <= G.cp.x) { e.state = 'open'; e.t = 0; }
      if (e.type === 'dropTile' && e.x + e.w <= G.cp.x) { e.state = 'open'; e.t = 0; }
      if (e.type === 'door' && e.mode === 'flee' && e.x < G.cp.x + 100 && e.x < e.cornerX - 150) {
        let nx = G.cp.x + 260;
        if (st.holes) for (const h of st.holes) if (nx + 22 >= h.x0 - 8 && nx < h.x1 + 8) nx = h.x1 + 60;
        if (nx < e.cornerX - 120) { e.x = nx; e.state = 'idle'; e.yOff = 0; e.hop = null; e.runT = 0; e.face = 1; }
      }
      if (e.type === 'chaser' && G.cp.x > e.fromX + 120) { e.active = true; e.t = 1.0; e.v = e.v0; e.x = Math.max(0, G.cp.x - 430); }
      if (e.type === 'uiBlock') { if (e.triggerX < G.cp.x - 40) e.state = 'gone'; else { e.state = 'hud'; e.t = 0; } }
      if (e.type === 'gate' && G.cp.x > e.x + e.w + 4) { e.state = 'open'; e.open = 1; }
      if (e.type === 'mirrorZone' && G.cp.x > e.rangeX1 + 40) { e.state = 'done'; e.solveT = 9; }
      if (e.type === 'fleeKey' && G.cp.x > e.x1 + 40) { e.state = 'caught'; e.caughtT = 99; }
      if (e.type === 'fakeEnd' && G.cp.x > e.x + 40) e.state = 'done';
      if (e.type === 'snowball' && e.fromX != null && G.cp.x > e.fromX + 120) { e.once = true; e.active = true; e.t = 1.0; e.v = e.v0; e.x = Math.max(0, G.cp.x - 460); }
      if (e.type === 'icicle' && e.trigX < G.cp.x - 60) { e.state = 'landed'; e.y = e.landY; e.t = 0; }
      if (e.type === 'uiBlock') { /* handled above */ }
    }
    for (const fc of st.fcs) if (G.cp.x > fc.x + 20) { fc.started = true; fc.flipped = true; fc.cracked = true; fc.t = 99; }
  }
  G.camX = camTarget(true);
  IN.jumpLatch = false;
  sfx('respawn');
  addRing(p.x + p.w / 2, p.y + p.h, G.pal.accent, 10, 46, 0.3);
  p.popT = 0.17; p.sq = 0.16; p.sqv = 0;
}
function clearStage(e, isFinal) {
  if (G.mode !== 'play') return;
  G.mode = 'clear'; G.cleared = true; G.clearT = 0; G.clearFinal = !!isFinal;
  const i = G.stageIdx;
  lsSet('c.' + i, '1');
  // minimum deaths: individual key 'b.<i>' (never overwrite a better record)
  const hadBest = lsGet('b.' + i) != null && lsGet('b.' + i) !== '';
  const prevBest = savedBest(i);
  const newBest = !hadBest || G.deaths < prevBest;
  if (newBest) lsSet('b.' + i, G.deaths);
  // fastest clear time: individual key 't.<i>'
  const prevTime = savedTime(i);
  const newTime = prevTime === 0 || G.playT < prevTime;
  if (newTime) lsSet('t.' + i, G.playT.toFixed(2));
  const starEnt = G.st.ents.find(e2 => e2.type === 'star');
  const starGot = starEnt ? !!starEnt.taken : false;
  G.clearStats = { i, time: G.playT, deaths: G.deaths, star: starGot, newBest, newTime, best: savedBest(i), bestTime: savedTime(i) };
  sfx('clear');
  if (newBest || newTime) sfx('newbest', 0.9);
  banner('CLEAR!', 0.58, G.pal.accent, false, 'STAGE ' + String(i + 1).padStart(2, '0'));
  confettiBurst(e ? e.x : G.p.x, e ? e.baseY - 70 : G.p.y, 36);
  addRing(e ? e.x : G.p.x + G.p.w / 2, e ? e.baseY - 52 : G.p.y + 17, G.pal.doorGlow, 14, 120, 0.5);
  G.shake = Math.max(G.shake, 3.4);
  G.hitstop = Math.max(G.hitstop, 0.045);
  G.flash = Math.max(G.flash, 0.10); G.flashCol = '#FFF3C4';
  if (isFinal) lsSet('done', '1');
}
function advanceAfterClear() {
  if (!G.clearStats) return;
  if (G.clearFinal) {
    G.mode = 'ending'; G.ending.t = 0; G.ending.confT = 0;
    G.fx.length = 0;
    return;
  }
  startStage(G.stageIdx + 1);
}

// ---------- fx / particles ----------
function addDust(x, y, n, power) {
  const c = '#FFF7E8';   // bright cream puff: reads on both light floors and dark worlds
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI;
    const sp = (22 + Math.random() * 78) * (power || 1);
    G.fx.push({ k: 'dust', x: x + (Math.random() - 0.5) * 16, y: y - 3, vx: Math.cos(a) * sp, vy: -Math.abs(Math.sin(a)) * sp * 0.7 - 6, r: 6 + Math.random() * 7, life: 0.36 + Math.random() * 0.2, max: 0.56, color: c });
  }
  if (G.fx.length > 420) G.fx.splice(0, G.fx.length - 420);
}
function addRing(x, y, color, r0, r1, life) {
  G.fx.push({ k: 'ring', x, y, r0: r0 == null ? 8 : r0, r1: r1 == null ? 52 : r1, life: life || 0.32, max: life || 0.32, color: color || '#fff' });
}
function confettiBurst(x, y, n) {
  const p = G.pal || PAL.cream;
  const cols = [p.accent, p.accentHi, p.danger, p.spike, p.terrHi, p.doorGlow, '#ffffff'];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (0.12 + Math.random() * 0.76);
    const sp = 260 + Math.random() * 420;
    G.fx.push({ k: 'conf', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 100, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 14, w: 7 + Math.random() * 6, h: 4 + Math.random() * 4, life: 1.1 + Math.random() * 0.7, max: 1.8, color: cols[(Math.random() * cols.length) | 0] });
  }
}
function spawnDeathFx(p, cause) {
  const pal = G.pal, cx = p.x + p.w / 2, cy = p.y + p.h / 2;
  const cols = [pal.cat, pal.catLo, pal.catFace, pal.catInk, pal.cat, pal.catEar, pal.dangerHi, pal.accentHi];
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.8;
    const sp = 200 + Math.random() * 380;
    G.fx.push({ k: 'piece', x: cx + (Math.random() - 0.5) * 14, y: cy + (Math.random() - 0.5) * 22, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 20, w: 5 + Math.random() * 9, h: 5 + Math.random() * 9, life: 0.5 + Math.random() * 0.28, max: 0.78, color: cols[i % cols.length], round: i % 3 === 0 });
  }
  for (let i = 0; i < 7; i++) {
    G.fx.push({ k: 'smoke', x: cx + (Math.random() - 0.5) * 20, y: cy + (Math.random() - 0.5) * 16, vx: (Math.random() - 0.5) * 90, vy: -30 - Math.random() * 60, r: 8 + Math.random() * 9, life: 0.35 + Math.random() * 0.2, max: 0.55, color: pal.catFace });
  }
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * TAU, sp = 170 + Math.random() * 210;
    G.fx.push({ k: 'spark', x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0.16 + Math.random() * 0.14, max: 0.3, color: i % 2 ? '#FFE08A' : '#FFFFFF' });
  }
  G.fx.push({ k: 'ring', x: cx, y: cy, r0: 10, r1: 84, life: 0.3, max: 0.3, color: '#ffffff' });
  G.fx.push({ k: 'ring', x: cx, y: cy, r0: 4, r1: 52, life: 0.24, max: 0.24, color: pal.danger });
  // cartoon comic burst (two jagged stars popping around the dizzy cat)
  G.fx.push({ k: 'burst', x: cx, y: cy, r0: 14, r1: 62, life: 0.28, max: 0.28, rot: Math.random() * 1.2, color: '#FFF2C4', color2: '#35210F', n: 11 });
  G.fx.push({ k: 'burst', x: cx, y: cy, r0: 8, r1: 40, life: 0.21, max: 0.21, rot: Math.random() * 1.2, color: '#FFD447', color2: '#35210F', n: 8 });
}
function spawnShards(x, y, n, cols, power) {
  const arr = Array.isArray(cols) ? cols : [cols];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
    const sp = (100 + Math.random() * 220) * (power || 1);
    G.fx.push({ k: 'piece', x: x + (Math.random() - 0.5) * 18, y: y + (Math.random() - 0.5) * 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 18, w: 4 + Math.random() * 6, h: 4 + Math.random() * 6, life: 0.3 + Math.random() * 0.24, max: 0.54, color: arr[(Math.random() * arr.length) | 0], round: i % 3 === 0 });
  }
  if (G.fx.length > 460) G.fx.splice(0, G.fx.length - 460);
}
function spawnSkidSparks(x, y, dir) {
  for (let i = 0; i < 9; i++) {
    const sp = 150 + Math.random() * 240;
    G.fx.push({ k: 'spark', x: x + dir * 4 + (Math.random() - 0.5) * 8, y: y - 2 - Math.random() * 6,
      vx: dir * sp * (0.6 + Math.random() * 0.9), vy: -35 - Math.random() * 170,
      life: 0.16 + Math.random() * 0.16, max: 0.32, color: i % 3 === 0 ? '#FFFFFF' : '#FFC533' });
  }
  addRing(x + dir * 4, y - 2, '#FFE08A', 4, 24, 0.17);
  if (G.fx.length > 420) G.fx.splice(0, G.fx.length - 420);
}
function spawnTileHalves(x, y, w, h, e) {
  const pal = G.pal;
  const n = w > 100 ? 3 : 2;
  const pw = w / n;
  for (let i = 0; i < n; i++) {
    G.fx.push({ k: 'tile', x: x + pw * (i + 0.5), y: y + h / 2, vx: (i - (n - 1) / 2) * 60 + (Math.random() - 0.5) * 20, vy: 20 + Math.random() * 40, rot: 0, vr: (i - (n - 1) / 2) * 2.4 + (Math.random() - 0.5) * 2, w: pw - 3, h, life: 0.9, max: 0.9, color: pal.terr });
  }
}
function spawnWallChunks(e) {
  const pal = G.pal;
  for (let i = 0; i < 14; i++) {
    G.fx.push({ k: 'tile', x: e.x + Math.random() * e.w, y: e.y + Math.random() * e.h, vx: 40 + Math.random() * 220, vy: -120 - Math.random() * 260, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12, w: 8 + Math.random() * 14, h: 8 + Math.random() * 14, life: 0.8 + Math.random() * 0.4, max: 1.2, color: i % 3 === 0 ? pal.terrLo : pal.terr });
  }
}
function spawnPoof(x, y) {
  const pal = G.pal;
  for (let i = 0; i < 9; i++) {
    G.fx.push({ k: 'smoke', x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 40, vx: (Math.random() - 0.5) * 180, vy: (Math.random() - 0.5) * 140 - 30, r: 10 + Math.random() * 12, life: 0.4 + Math.random() * 0.25, max: 0.65, color: '#ffffff' });
  }
  addRing(x, y, pal.accent, 10, 78, 0.3);
}
function updateFx(dt) {
  const fx = G.fx;
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i];
    f.life -= dt;
    if (f.life <= 0) { fx.splice(i, 1); continue; }
    if (f.k === 'dust' || f.k === 'smoke') { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= Math.pow(0.12, dt); f.vy *= Math.pow(0.2, dt); f.r += dt * 9; }
    else if (f.k === 'conf') { f.vy += 620 * dt; f.vx *= Math.pow(0.5, dt); f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt; }
    else if (f.k === 'piece') { f.vy += 1500 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt; }
    else if (f.k === 'spark') { f.vy += 1050 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= Math.pow(0.08, dt); }
    else if (f.k === 'tile') { f.vy += 1700 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt; }
  }
}
function banner(text, dur, color, shake, sub) {
  G.banner = { text, dur: dur || 1.4, t: 0, color: color || G.pal.accent, shake: !!shake, sub: sub || '' };
}
function setToast(text) { G.toast = { text, t: 0, dur: 1.0 }; }

// ---------- collision helpers ----------
function entCollider(e) {
  switch (e.type) {
    case 'crumble': if (e.state === 'idle' || e.state === 'shake') return { x: e.x, y: e.y, w: e.w, h: e.h, ent: e };
      break;
    case 'trapdoor': if (e.state === 'idle' || e.state === 'crack') return { x: e.x, y: e.y, w: e.w, h: e.h, ent: e };
      break;
    case 'dropTile': if (e.state === 'solid' || e.state === 'crack') return { x: e.x, y: e.y, w: e.w, h: e.h, ent: e };
      break;
    case 'crackedWall': if (e.state === 'intact' || e.state === 'crack') return { x: e.x, y: e.y, w: e.w, h: e.h, ent: e };
      break;
    case 'popBlock': if (e.prog > 0.1) return { x: e.x, y: FY - e.h * e.prog, w: e.w, h: e.h * e.prog, ent: e };
      break;
    case 'uiBlock': if (e.state === 'rest') return { x: e.x - e.w / 2, y: e.y, w: e.w, h: e.h, ent: e };
      break;
    case 'icicle': if (e.state === 'landed' && e.kind === 'step') return { x: e.x - e.w / 2, y: e.y, w: e.w, h: FY - e.y, ent: e };
      break;
    case 'ghostPlat': return { x: e.x, y: e.y, w: e.w, h: e.h, ent: e };
    case 'cloudPlat': return { x: e.x, y: e.y, w: e.w, h: e.h, ent: e };
    case 'gate': if (e.open < 0.96) return { x: e.x, y: e.y, w: e.w, h: e.h * (1 - e.open), ent: e };
      break;
  }
  return null;
}
function doorRect(e) { return { x: e.x - 24, y: e.baseY - 90 + (e.yOff || 0), w: 48, h: 90 }; }
function doorTouch(e, p) {
  if (e.hidden || e.fallen) return false;
  const r = doorRect(e);
  return ov2(p.x, p.y, p.w, p.h, r.x, r.y, r.w, r.h);
}

// ---------- entity updates ----------
function updateEnt(e, st, p, dt) {
  const cx = p.x + p.w / 2;
  const pal = G.pal;
  const hdt = st.slowTime ? dt * (G.hazScale || 0) : dt;
  switch (e.type) {
    case 'crumble': {
      if (e.state === 'idle') {
        if (p.onGround && p.groundEnt === e) { e.state = 'shake'; e.t = 0; sfx('crack', 0.85); p.exprT = Math.max(p.exprT, 0.3); }
      } else if (e.state === 'shake') {
        e.t += dt;
        if (e.t >= e.delay) { e.state = 'fall'; e.vy = 30; e.vr = (hash(e.x * 0.37) - 0.5) * 2.2; addDust(e.x + e.w / 2, e.y + 8, 5, 0.7); sfx('crumble', 0.85); }
      } else if (e.state === 'fall') {
        e.vy += 1900 * dt; e.y += e.vy * dt; e.rot += (e.vr || 0) * dt;
      }
      break;
    }
    case 'trapdoor': {
      if (e.state === 'idle') {
        if (e.autoStep && !p.dead && cx > e.x + 10 && cx < e.x + e.w + 6) {
          if ((p.grav > 0 && p.y + p.h > e.y - 46 && p.y + p.h <= e.y + 4) ||
              (p.grav < 0 && p.y < e.y + e.h + 46 && p.y >= e.y + e.h - 4)) {
            e.state = 'crack'; e.t = 0; sfx('crack'); p.exprT = Math.max(p.exprT, 0.4);
          }
        }
      } else if (e.state === 'crack') {
        e.t += dt;
        if (e.t >= (e.delay || 0.2)) { e.state = 'open'; e.t = 0; sfx('crumble'); spawnTileHalves(e.x, e.y, e.w, e.h, e); addDust(e.x + e.w / 2, p.grav > 0 ? e.y : e.y + e.h, 8, 1); G.shake = Math.max(G.shake, 4.5); G.hitstop = Math.max(G.hitstop, 0.016); }
      }
      break;
    }
    case 'dropTile': {
      if (e.state === 'crack') {
        e.t += dt;
        if (e.t >= 0.14) { e.state = 'open'; e.t = 0; sfx('crumble'); spawnTileHalves(e.x, e.y, e.w, e.h, e); addDust(e.x + e.w / 2, e.y, 9, 1.1); G.shake = Math.max(G.shake, 5); }
      }
      break;
    }
    case 'crackedWall': {
      if (e.state === 'crack') {
        e.t += dt;
        if (e.t >= 0.16) {
          e.state = 'broken'; sfx('crumble'); G.shake = Math.max(G.shake, 7); spawnWallChunks(e); addDust(e.x + e.w / 2, FY, 12, 1.3);
          for (const d of st.ents) if (d.type === 'door' && d.hidden && d.x > e.x - 10 && d.x < e.x + e.w + 10) { d.hidden = false; addRing(d.x, d.baseY - 52, pal.doorGlow, 14, 96, 0.45); sfx('gotcha'); p.exprT = 0.5; }
        }
      }
      break;
    }
    case 'press': {
      e.t += hdt;
      const ph = ((e.t + e.phase) % e.period + e.period) % e.period;
      let top = 140, stt = 'idle';
      if (ph < 0.95) { top = 140; stt = 'idle'; }
      else if (ph < 1.30) { top = 140; stt = 'warn'; }
      else if (ph < 1.42) { const k = (ph - 1.30) / 0.12; top = lerp(140, FY - 84, k * k); stt = 'slam'; }
      else if (ph < 1.56) { top = FY - 84; stt = 'hold'; }
      else if (ph < 1.76) { const k = (ph - 1.56) / 0.20; top = lerp(FY - 84, 140, easeInOutQuad(k)); stt = 'retract'; }
      else { top = 140; stt = 'idle'; }
      if (stt === 'warn' && e.state !== 'warn') sfx('pressWarn');
      if (stt === 'warn') { e.tickT = (e.tickT || 0) + dt; if (e.tickT >= 0.085) { e.tickT = 0; sfx('warn', 0.75); } } else e.tickT = 0;
      if (stt === 'slam' && e.state !== 'slam') { sfx('slam'); G.shake = Math.max(G.shake, Math.abs(e.x - cx) < viewW * 0.5 ? 7 : 3); G.hitstop = Math.max(G.hitstop, Math.abs(e.x - cx) < viewW * 0.5 ? 0.02 : 0); }
      if (stt === 'hold' && e.state === 'slam') {
        addDust(e.x - 38, FY, 5, 1.15); addDust(e.x + 38, FY, 5, 1.15);
        addRing(e.x, FY, pal.dangerHi, 14, 112, 0.28);
        spawnShards(e.x - 34, FY - 2, 5, [pal.accentHi, pal.terrHi, pal.dangerHi], 0.95);
        spawnShards(e.x + 34, FY - 2, 5, [pal.accentHi, pal.terrHi, pal.dangerHi], 0.95);
        G.hitstop = Math.max(G.hitstop, 0.032); G.shake = Math.max(G.shake, 8.5); G.flash = Math.max(G.flash, 0.06); G.flashCol = '#FFF3C4';
      }
      if (stt === 'retract' && e.state === 'hold') sfx('retract');
      e.state = stt; e.prevTop = e.headTop; e.headTop = top;
      if (!p.dead && ov2(p.x, p.y, p.w, p.h, e.x - 42, e.headTop, 84, 84)) killPlayer('crush');
      break;
    }
    case 'belt': {
      e.flash = Math.max(0, e.flash - dt);
      break;
    }
    case 'stopSpike': {
      const bottomY = FY - 46;
      if (e.state === 'idle') {
        e.y = CY;
        if (p.onGround && Math.abs(p.vx) < 22 && cx > e.zoneX0 && cx < e.zoneX1) e.stopT += hdt; else e.stopT = Math.max(0, e.stopT - hdt * 3);
        if (e.stopT >= 0.30) { e.state = 'warn'; e.t = 0; sfx('pressWarn'); }
      } else if (e.state === 'warn') {
        e.t += hdt; e.tickT = (e.tickT || 0) + hdt; if (e.tickT >= 0.085) { e.tickT = 0; sfx('warn', 0.7); }
        if (e.t >= 0.14) { e.state = 'fall'; e.vy = 0; sfx('rise'); }
      } else if (e.state === 'fall') {
        e.vy += 3200 * hdt; e.y += e.vy * hdt;
        if (e.y >= bottomY) { e.y = bottomY; e.state = 'rest'; e.t = 0; sfx('thud'); G.shake = Math.max(G.shake, 6.5); G.hitstop = Math.max(G.hitstop, 0.022); addDust(e.x + e.w / 2, FY, 10, 1.2); addRing(e.x + e.w / 2, FY, pal.dangerHi, 12, 78, 0.24); spawnShards(e.x + e.w / 2, FY - 2, 5, [pal.spike, pal.spikeLo, pal.terrHi], 0.9); }
      } else if (e.state === 'rest') {
        e.t += hdt; if (e.t >= 0.65) { e.state = 'up'; e.t = 0; }
      } else if (e.state === 'up') {
        e.t += hdt; const k = clamp(e.t / 0.3, 0, 1); e.y = lerp(bottomY, CY, easeInOutQuad(k)); if (k >= 1) { e.state = 'idle'; e.stopT = 0; }
      }
      if ((e.state === 'fall' || e.state === 'rest') && !p.dead && ov2(p.x, p.y, p.w, p.h, e.x, e.y, e.w, 46)) killPlayer('spike');
      break;
    }
    case 'slideSpike': {
      if (!p.dead && !p.onGround) e.x = approach(e.x, clamp(cx, e.railX0 + e.w / 2, e.railX1 - e.w / 2), e.speed * hdt);
      else e.x = approach(e.x, e.homeX, 140 * hdt);
      if (!p.dead && ov2(p.x, p.y, p.w, p.h, e.x - e.w / 2, e.y, e.w, e.h)) killPlayer('spike');
      break;
    }
    case 'popBlock': {
      if (e.state === 'rising') {
        e.prog += dt / 0.11;
        if (e.prog >= 1) { e.prog = 1; e.state = 'up'; e.t = 0; addDust(e.x + e.w / 2, FY, 5, 0.9); sfx('rise', 0.8); G.shake = Math.max(G.shake, 2.5); }
      } else if (e.state === 'up') {
        e.t += dt; if (e.t >= 0.75) e.state = 'lowering';
      } else if (e.state === 'lowering') {
        e.prog -= dt / 0.2; if (e.prog <= 0) { e.prog = 0; e.state = 'down'; }
      }
      if (e.state === 'rising' && e.prog > 0.08 && p.grav > 0 && !p.dead) {
        const top = FY - e.h * e.prog;
        if (p.x < e.x + e.w && p.x + p.w > e.x && p.y + p.h > top && p.y + p.h < top + 26 && p.y < FY) { p.y = top - p.h; if (p.vy > 0) p.vy = 0; }
      }
      break;
    }
    case 'spring': {
      e.compress = Math.max(0, e.compress - dt * 4.5);
      if (!p.dead && p.grav > 0 && p.vy >= 0 && cx > e.x - 4 && cx < e.x + e.w + 4) {
        const f0 = (p.py0 != null ? p.py0 : p.y) + p.h, f1 = p.y + p.h;
        if (f0 <= e.y + 0.6 && f1 >= e.y - 0.6) {
          p.y = e.y - p.h; p.vy = -e.power; p.jumping = true; p.onGround = false; p.coyote = 0; p.sq = 0.4; p.sqv = 0;
          e.compress = 1; sfx('spring'); addDust(cx, e.y, 6, 0.95); addRing(cx, e.y, pal.accentHi, 5, 34, 0.2); p.exprT = 0.45; G.shake = Math.max(G.shake, 2.8);
        }
      }
      break;
    }
    case 'seesaw': {
      const on = p.onSeesaw && p.groundEnt === e && !p.dead;
      const target = on ? (cx > e.px ? e.max : -e.max) : 0;
      e.th = approach(e.th, target, (on ? 3.4 : 1.6) * dt);
      if (on && p.onGround) p.vx += Math.sin(e.th) * 620 * dt;
      break;
    }
    case 'fakeFlag': {
      e.cool = Math.max(0, e.cool - dt);
      if (e.state === 'idle') {
        if (e.cool <= 0 && e.slides < (e.maxSlides == null ? 2 : e.maxSlides) && Math.abs(cx - e.x) < 95 && !p.dead) {
          e.state = 'slide'; e.fromX = e.x; e.tx = e.x + 170; e.t = 0; e.slides++; sfx('flag'); p.exprT = Math.max(p.exprT, 0.3); addDust(e.x, FY, 5, 0.8);
        }
      } else if (e.state === 'slide') {
        e.t += dt; const k = clamp(e.t / 0.26, 0, 1); e.x = lerp(e.fromX, e.tx, easeOutCubic(k));
        if (k >= 1) { e.state = 'idle'; e.cool = 0.18; addDust(e.x, FY, 4, 0.7); }
      }
      break;
    }
    case 'uiBlock': {
      if (e.state === 'hud') {
        if (!p.dead && cx > e.triggerX) { e.state = 'shake'; e.t = 0; sfx('pressWarn'); }
      } else if (e.state === 'shake') {
        e.t += dt;
        if (e.t >= 0.36) {
          e.state = 'fall'; e.t = 0; e.y = 24; e.x = G.camX + 116 / scale;
          const T = 0.58, targetX = cx + 165;
          e.vx = (targetX - e.x) / T; e.vy = 0; e.rotV = 1.6;
          sfx('rise', 0.7);
        }
      } else if (e.state === 'fall') {
        e.t += dt; e.x += e.vx * dt; e.vy += 2400 * dt; e.y += e.vy * dt; e.rot += e.rotV * dt;
        if (!p.dead && ov2(p.x, p.y, p.w, p.h, e.x - e.w / 2, e.y, e.w, e.h)) killPlayer('crush');
        if (e.y + e.h >= FY) {
          e.y = FY - e.h; e.state = 'rest'; e.t = 0; e.rot = 0;
          sfx('thud'); G.shake = Math.max(G.shake, 8); addDust(e.x - 40, FY, 6, 1.1); addDust(e.x + 40, FY, 6, 1.1);
        }
      } else if (e.state === 'rest') {
        e.t += dt;
      }
      break;
    }
    case 'chaser': {
      if (e.triggerX < 90000 && !e.active && !p.dead && cx > e.triggerX) {
        e.active = true; e.t = 0; e.v = e.v0; e.x = e.spawnAt != null ? e.spawnAt : -20; e.fromX = e.triggerX;
        sfx('slam'); G.shake = Math.max(G.shake, 8); G.flash = 0.22; G.flashCol = '#ff3b30'; setToast('도망쳐!!');
        banner('!', 0.7, pal.danger, true);
      }
      if (e.active && G.mode === 'play' && !p.dead) {
        e.t += hdt; e.v = Math.min(e.vmax, e.v0 + e.acc * e.t); e.x += e.v * hdt;
        if (ov2(p.x, p.y, p.w, p.h, e.x, 0, e.w + 8, 520)) killPlayer('crush');
      }
      break;
    }
    case 'checkpoint': {
      if (!e.active && !p.dead) {
        if (Math.abs(cx - e.x) < 30 && p.y + p.h > e.baseY - 320 && p.y < e.baseY + 10) {
          e.active = true; e.t = 0; G.cp = { x: e.x, y: e.baseY };
          sfx('cp'); addRing(e.x, e.baseY - 60, pal.accent, 10, 92, 0.42);
          for (let i = 0; i < 6; i++) G.fx.push({ k: 'conf', x: e.x, y: e.baseY - 90, vx: (Math.random() - 0.5) * 160, vy: -180 - Math.random() * 180, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 10, w: 6, h: 4, life: 0.7 + Math.random() * 0.4, max: 1.1, color: i % 2 ? pal.accent : pal.accentHi });
          setToast('체크포인트!');
        }
      } else if (e.active) e.t += dt;
      break;
    }
    case 'popSpike': {
      if (e.state === 'idle') {
        if (!p.dead && cx > e.trigX && cx < e.x + e.w + 10) { e.state = 'warn'; e.t = 0; sfx('pressWarn', 0.75); p.exprT = Math.max(p.exprT, 0.25); }
      } else if (e.state === 'warn') {
        e.t += hdt; e.tickT = (e.tickT || 0) + hdt; if (e.tickT >= 0.075) { e.tickT = 0; sfx('warn', 0.85); }
        if (e.t >= e.warn) { e.state = 'up'; e.t = 0; sfx('rise', 0.95); addDust(e.x + e.w / 2, FY, 6, 0.9); addRing(e.x + e.w / 2, FY - 4, pal.dangerHi, 6, 46, 0.2); spawnShards(e.x + e.w / 2, FY - 2, 6, [pal.spike, pal.spikeLo, pal.accentHi], 1.0); G.hitstop = Math.max(G.hitstop, 0.02); G.shake = Math.max(G.shake, 2.8); }
      } else if (e.state === 'up') {
        e.t += hdt; if (e.t >= 0.07) { e.state = 'hold'; e.t = 0; }
      } else if (e.state === 'hold') {
        e.t += hdt; if (e.t >= e.hold) { e.state = 'down'; e.t = 0; }
      } else if (e.state === 'down') {
        e.t += hdt; if (e.t >= 0.14) { e.state = 'idle'; e.t = 0; }
      }
      const ch = e.state === 'up' ? e.h * clamp(e.t / 0.07, 0, 1) : (e.state === 'hold' ? e.h : (e.state === 'down' ? e.h * (1 - clamp(e.t / 0.14, 0, 1)) : 0));
      e.curH = ch;
      if (ch > 10 && !p.dead && ov2(p.x + 4, p.y + 4, p.w - 8, p.h - 8, e.x + 4, FY - ch, e.w - 8, ch)) killPlayer('spike');
      break;
    }
    case 'tiltSign': {
      if (e.state === 'idle') {
        if (!p.dead && cx > e.trigX && cx < e.x + 40) { e.state = 'tilt'; e.t = 0; sfx('tilt'); }
      } else if (e.state === 'tilt') {
        e.t += hdt; e.rot = easeOutQuad(clamp(e.t / 0.30, 0, 1)) * 0.42;
        if (e.t >= 0.30) { e.state = 'fall'; e.t = 0; e.sy = 80; e.vy = 0; sfx('rise', 0.9); p.exprT = Math.max(p.exprT, 0.3); }
      } else if (e.state === 'fall') {
        e.vy += 3400 * hdt; e.sy += e.vy * hdt;
        const landY = FY - 36;
        if (!p.dead && ov2(p.x + 4, p.y + 4, p.w - 8, p.h - 8, e.x - 26, e.sy, 52, 36)) killPlayer('spike');
        if (e.sy >= landY) { e.sy = landY; e.state = 'stuck'; e.t = 0; sfx('thud'); G.shake = Math.max(G.shake, 6.5); G.hitstop = Math.max(G.hitstop, 0.022); addDust(e.x, FY, 7, 1); addRing(e.x, FY, pal.dangerHi, 10, 68, 0.22); spawnShards(e.x, FY - 4, 5, [pal.dangerHi, pal.spikeLo, pal.terrHi], 0.9); }
      } else if (e.state === 'stuck') {
        e.t += hdt; if (e.t >= 0.55) { e.state = 'retract'; e.t = 0; sfx('retract'); }
      } else if (e.state === 'retract') {
        e.t += hdt; const k = clamp(e.t / 0.30, 0, 1); e.sy = lerp(FY - 36, 80, easeInOutQuad(k)); e.rot = lerp(0.42, 0, k);
        if (!p.dead && ov2(p.x + 4, p.y + 4, p.w - 8, p.h - 8, e.x - 26, e.sy, 52, 36)) killPlayer('spike');
        if (k >= 1) { e.state = 'done'; e.rot = 0; }
      }
      break;
    }
    // ============ v17 new gimmicks ============
    case 'star': {
      e.t += dt;
      if (!e.taken && !p.dead && ov2(p.x, p.y, p.w, p.h, e.x - 15, e.y - 15, 30, 30)) {
        e.taken = true;
        lsSet('s.' + G.stageIdx, '1');
        sfx('star');
        addRing(e.x, e.y, '#FFE066', 8, 58, 0.4);
        for (let i = 0; i < 10; i++) G.fx.push({ k: 'conf', x: e.x, y: e.y, vx: (Math.random() - 0.5) * 220, vy: -120 - Math.random() * 160, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12, w: 6, h: 5, life: 0.6 + Math.random() * 0.4, max: 1.0, color: i % 2 ? '#FFE066' : '#FFF7D6' });
        setToast('별 획득!');
      }
      break;
    }
    case 'icicle': {
      e.t += hdt;
      if (e.state === 'idle') {
        if (!p.dead && cx > e.trigX) { e.state = 'warn'; e.t = 0; sfx('pressWarn', 0.65); }
      } else if (e.state === 'warn') {
        if (e.t >= e.warn) { e.state = 'fall'; e.t = 0; e.vy = 0; sfx('crack', 0.9); }
      } else if (e.state === 'fall') {
        e.vy += 6200 * hdt; e.y += e.vy * hdt;
        if (!p.dead && ov2(p.x + 3, p.y + 3, p.w - 6, p.h - 6, e.x - e.w / 2 + 6, e.y - 28, e.w - 12, 28)) killPlayer('spike');
        if (e.y >= e.landY) { e.y = e.landY; e.state = 'landed'; e.t = 0; sfx('thud'); G.shake = Math.max(G.shake, 5.5); G.hitstop = Math.max(G.hitstop, 0.02); addDust(e.x, e.y + 6, 8, 1); addRing(e.x, e.y + 2, '#EAF8FF', 8, 62, 0.22); spawnShards(e.x, e.y - 4, 6, ['#FFFFFF', '#CFEFFF', pal.arch], 0.95); }
      } else if (e.state === 'landed') {
        e.t += dt;
        if (e.kind === 'spike' && !p.dead && ov2(p.x + 3, p.y + 3, p.w - 6, p.h - 6, e.x - e.w / 2 + 5, e.y, e.w - 10, 28)) killPlayer('spike');
      }
      break;
    }
    case 'fallSpike': {
      if (e.state === 'warn') {
        e.t += dt;
        if (e.t >= e.warn) { e.state = 'fall'; e.t = 0; e.vy = 0; sfx('rise', 0.9); }
      } else if (e.state === 'fall') {
        e.vy += 3400 * dt; e.y += e.vy * dt;
        if (!p.dead && ov2(p.x + 3, p.y + 3, p.w - 6, p.h - 6, e.x - e.w / 2 + 5, e.y, e.w - 10, e.h)) killPlayer('spike');
        if (e.y + e.h >= FY) { e.y = FY - e.h; e.state = 'stuck'; e.t = 0; sfx('thud'); G.shake = Math.max(G.shake, 8); G.hitstop = Math.max(G.hitstop, 0.026); addDust(e.x, FY, 8, 1.1); addRing(e.x, FY, pal.dangerHi, 12, 86, 0.25); spawnShards(e.x, FY - 4, 6, [pal.dangerHi, pal.danger, pal.terrHi], 1.0); }
      } else if (e.state === 'stuck') {
        e.t += dt;
        if (!p.dead && ov2(p.x + 3, p.y + 3, p.w - 6, p.h - 6, e.x - e.w / 2 + 6, e.y + 4, e.w - 12, e.h - 4)) killPlayer('spike');
        if (e.t >= (e.rest || 0.9)) e.state = 'gone';
      }
      break;
    }
    case 'mirrorSwitch': {
      e.glow = Math.max(0, e.glow - dt * 1.6);
      break;
    }
    case 'mirrorZone': {
      let sw = null;
      for (const s2 of st.ents) if (s2.type === 'mirrorSwitch') { if (!sw || Math.abs(s2.x - e.axis) < Math.abs(sw.x - e.axis)) sw = s2; }
      if (e.state === 'idle') {
        if (!p.dead && cx > e.rangeX0 && cx < e.rangeX1 - 2) {
          e.state = 'active'; e.t = 0;
          addRing(e.axis, 240, pal.accentHi, 10, 130, 0.42); sfx('mirror');
          if (!e.toastShown) { setToast('거울 분신!'); e.toastShown = true; }
        }
      } else if (e.state === 'active') {
        e.t += dt;
        e.catX = 2 * e.axis - cx;
        e.catY = p.y;
        if (!p.dead && ov2(p.x + 4, p.y + 4, p.w - 8, p.h - 8, e.catX - PW / 2 + 6, e.catY + 6, PW - 12, PH - 12)) killPlayer('mirror');
        if (sw && !sw.pressed && p.onGround && Math.abs((e.catY + PH) - sw.y) < 34 && Math.abs(e.catX - sw.x) < 36) {
          sw.pressed = true; sw.glow = 1; e.state = 'solved'; e.t = 0; e.solveT = 0;
          sfx('unlock'); addRing(sw.x, sw.y - 20, pal.accentHi, 10, 88, 0.45);
          setToast('문이 열렸다!');
          for (const g of st.ents) if (g.type === 'gate' && g.tag === e.gateTag) g.state = 'open';
        }
      } else if (e.state === 'solved') {
        e.t += dt; e.solveT += dt;
        e.catX = 2 * e.axis - cx; e.catY = p.y;
        if (e.solveT > 0.45) e.state = 'done';
      }
      break;
    }
    case 'gate': {
      if (e.state === 'open' && e.open < 1) e.open = Math.min(1, e.open + dt * 3.6);
      break;
    }
    case 'ghostPlat': {
      const want = (!p.onGround && !p.fly && !p.dead) ? 1 : 0;
      if (want && !e.wasAir) e.flash = 1;
      e.wasAir = want;
      e.vis = approach(e.vis, want ? 1 : (e.flash > 0 ? Math.max(0.35, e.vis) : 0), dt * (want ? 7 : 2.6));
      e.t += dt;
      break;
    }
    case 'snowball': {
      if (!e.once && !p.dead && cx > e.triggerX) {
        e.active = true; e.once = true; e.t = 0; e.v = e.v0; e.x = e.spawnAt;
        sfx('slam'); G.shake = Math.max(G.shake, 8); G.flash = 0.2; G.flashCol = '#ffffff'; setToast('눈사태!!'); banner('!', 0.7, pal.danger, true);
      }
      if (e.active && G.mode === 'play' && !p.dead) {
        e.t += hdt; e.v = Math.min(e.vmax, e.v0 + e.acc * e.t); e.x += e.v * hdt; e.rot += (e.v / e.r) * hdt;
        if (ov2(p.x, p.y, p.w, p.h, e.x - e.r + 14, FY - e.r * 2 + 6, e.r * 2 - 28, e.r * 2 - 6)) killPlayer('crush');
      }
      break;
    }
    case 'sizePad': {
      e.t += dt; e.flash = Math.max(0, e.flash - dt * 3);
      if (!p.dead && p.onGround && Math.abs((p.y + p.h) - e.y) < 6 && cx > e.x - 14 && cx < e.x + e.w + 14) {
        if (p.szT !== e.scale) {
          const feet = p.y + p.h;
          p.szT = e.scale; p.w = PW * e.scale; p.h = PH * e.scale; p.y = feet - p.h;
          if (p.y < 2) p.y = 2;
          e.flash = 1; sfx(e.scale > 1 ? 'size' : 'shrink');
          addRing(cx, e.y, pal.accentHi, 8, 72, 0.4); G.shake = Math.max(G.shake, 3);
          setToast(e.scale > 1 ? '거대화!' : '축소!');
          p.sq = 0.28; p.sqv = 0;
        }
      }
      break;
    }
    case 'cloudPlat': {
      const riding = p.onGround && p.groundEnt === e && !p.dead;
      const prevOx = e.ox, prevOy = e.oy;
      if (riding) {
        e.state = 'active';
        if (e.mode === 'duck') e.oy = Math.min(e.amp, e.oy + 142 * dt);
        else e.ox = clamp(e.ox + e.dir * 80 * dt, -e.amp, e.amp);
      } else {
        e.state = 'idle';
        if (e.mode === 'duck') e.oy = Math.max(0, e.oy - 150 * dt);
        else e.ox = approach(e.ox, 0, 52 * dt);
      }
      const dOx = e.ox - prevOx, dOy = e.oy - prevOy;
      if (riding) { p.x += dOx; p.y += dOy - 0.05; }
      e.x = e.x0 + e.ox; e.y = e.y0 + e.oy;
      break;
    }
    case 'windZone': {
      e.t += dt;
      const per = e.period * 2;
      const cyc = ((e.t + e.phase) % per + per) % per;
      e.wdir = cyc < e.period ? e.dir : -e.dir;
      break;
    }
    case 'balloon': {
      e.t += dt;
      let wd = 0;
      for (const z of st.ents) if (z.type === 'windZone' && e.x0 > z.x0 && e.x0 < z.x1) wd = z.wdir;
      e.x = e.x0 - wd * 30 + Math.sin(e.t * 0.9) * 10;
      e.y = e.y0 + Math.sin(e.t * 1.5) * 9;
      break;
    }
    case 'laserGate': {
      if (e.mode === 'pulse') {
        e.t += hdt;
        const per = e.period;
        const cyc = ((e.t + e.phase) % per + per) % per;
        const wasOn = e.on;
        e.on = cyc < e.onDur;
        // 점화 예고(pre-warn): 0.24초 전부터 빔이 얇게 점멸하며 다음 발사를 알린다
        e.pre = (!e.on && cyc > per - 0.24) ? clamp(1 - (per - cyc) / 0.24, 0, 1) : 0;
        if (wasOn !== e.on && !p.dead && Math.abs(cx - e.x) < viewW * 0.6) sfx('tick', 0.8);
      } else {
        e.on = (e.parity === (e.match || 0));
        e.pre = 0;
      }
      e.k = approach(e.k, e.on ? 1 : 0, dt * (e.on ? 15 : 5));
      if (e.on && !p.dead && ov2(p.x + 3, p.y + 3, p.w - 6, p.h - 6, e.x - 5, e.y0, 10, e.y1 - e.y0)) killPlayer('laser');
      break;
    }
    case 'fleeKey': {
      e.t += dt;
      if (e.state === 'idle' || e.state === 'flee' || e.state === 'corner') {
        const d = cx - e.x;
        if (e.state === 'idle' && !p.dead && Math.abs(d) < 270 && cx > e.x0 - 140) { e.state = 'flee'; sfx('flee'); }
        if (e.state === 'flee') {
          const dir = d >= 0 ? -1 : 1;
          e.x += dir * 210 * dt;
          if (e.x <= e.x0) { e.x = e.x0; e.state = 'corner'; e.t = 0; sfx('gotcha', 0.7); }
          else if (e.x >= e.x1) { e.x = e.x1; e.state = 'corner'; e.t = 0; sfx('gotcha', 0.7); }
        }
        e.y = FY - 44 + Math.sin(e.t * 3.2) * 4;
        if (!p.dead && ov2(p.x + 3, p.y + 3, p.w - 6, p.h - 6, e.x - 17, e.y - 17, 34, 34)) {
          e.state = 'caught'; e.caughtT = 0;
          sfx('star'); addRing(e.x, e.y, pal.accentHi, 8, 70, 0.4);
          setToast('열쇠 획득!');
          for (const g of st.ents) if (g.type === 'gate' && g.tag === e.gateTag) g.state = 'open';
        }
      } else if (e.state === 'caught') {
        e.caughtT += dt; e.y -= dt * 70;
      }
      break;
    }
    case 'fakeEnd': {
      if (e.state === 'idle') {
        if (!p.dead && cx > e.x - 40 && p.onGround) {
          e.state = 'running'; e.t = 0;
          G.fake = { t: 0, idx: e.idx, x: cx, spawned: false };
          sfx('clear'); G.flash = 0.25; G.flashCol = '#FFE9A8';
          confettiBurst(cx, 160, 30);
        }
      } else if (e.state === 'running') {
        if (!G.fake) e.state = 'done';
      }
      break;
    }
    case 'door': {
      switch (e.mode) {
        case 'real': case 'finalReal':
          if (e.state === 'idle' && doorTouch(e, p)) clearStage(e, e.mode === 'finalReal');
          break;
        case 'hop':
          if (e.state === 'idle') {
            if (!p.dead && cx > e.x - 165) { e.state = 'hop'; e.hop = { t: 0, dur: 0.42, x0: e.x, x1: e.hopTo, h: 96 }; sfx('flee'); e.expr = '!'; }
          } else if (e.state === 'hop') {
            const h = e.hop; h.t += dt; const k = clamp(h.t / h.dur, 0, 1);
            e.x = lerp(h.x0, h.x1, k); e.yOff = -Math.sin(k * Math.PI) * h.h; e.legs = 1;
            if (k >= 1) { e.state = 'tired'; e.t = 0; e.yOff = 0; sfx('land'); addDust(e.x, FY, 8, 0.9); G.shake = Math.max(G.shake, 3); e.legs = 0; }
          } else if (e.state === 'tired') { e.t += dt; }
          if (e.state !== 'poof' && doorTouch(e, p)) clearStage(e);
          break;
        case 'flee':
          if (e.state === 'idle') {
            if (!p.dead && cx > e.x - 230 && cx < e.x - 10) { e.state = 'run'; sfx('flee'); e.face = 1; e.legs = 1; }
          } else if (e.state === 'run') {
            e.runT += dt; e.x += 255 * dt; e.legs = 1;
            let hole = null;
            if (st.holes) for (const h of st.holes) if (e.x + 22 >= h.x0 - 2 && e.x < h.x1) { hole = h; break; }
            if (!hole && st.hole && e.x + 22 >= st.hole.x0 - 2 && e.x < st.hole.x1) hole = st.hole;
            if (hole) { e.state = 'leap'; e.hop = { t: 0, dur: 0.5, x0: e.x, x1: hole.land, h: 120 }; sfx('doorHop'); }
            else if (e.x >= e.cornerX) { e.x = e.cornerX; e.state = 'cornered'; e.t = 0; e.face = -1; sfx('gotcha'); addDust(e.x, FY, 6, 0.8); G.shake = Math.max(G.shake, 4); }
          } else if (e.state === 'leap') {
            const h = e.hop; h.t += dt; const k = clamp(h.t / h.dur, 0, 1);
            e.x = lerp(h.x0, h.x1, k); e.yOff = -Math.sin(k * Math.PI) * h.h; e.legs = 1;
            if (k >= 1) { e.state = 'run'; e.yOff = 0; sfx('land'); addDust(e.x, FY, 6, 0.8); }
          } else if (e.state === 'cornered') {
            e.t += dt; e.legs = 0; e.pant = Math.min(1, (e.pant || 0) + dt * 2);
          }
          if (doorTouch(e, p)) clearStage(e);
          break;
        case 'poof':
          if (e.state === 'idle') {
            if (!p.dead && cx > e.x - 195) { e.state = 'hop'; e.hop = { t: 0, dur: 0.4, x0: e.x, x1: e.hopTo, h: 86 }; sfx('flee'); e.expr = '!'; }
          } else if (e.state === 'hop') {
            const h = e.hop; h.t += dt; const k = clamp(h.t / h.dur, 0, 1);
            e.x = lerp(h.x0, h.x1, k); e.yOff = -Math.sin(k * Math.PI) * h.h; e.legs = 1;
            if (k >= 1) { e.state = 'wait'; e.t = 0; e.yOff = 0; sfx('land'); addDust(e.x, FY, 6, 0.8); e.legs = 0; }
          } else if (e.state === 'wait') {
            e.t += dt;
            if (!p.dead && cx > e.x - 112) { e.state = 'poof'; e.t = 0; sfx('fake'); spawnPoof(e.x, FY - 52); addDust(e.x, FY, 10, 1.2); G.shake = Math.max(G.shake, 5); }
          } else if (e.state === 'poof') { e.t += dt; }
          break;
        case 'fakeFall':
          if (e.state === 'idle') {
            if (doorTouch(e, p)) {
              e.state = 'open'; e.t = 0; sfx('doorClose');
              for (const td of st.ents) if (td.type === 'trapdoor' && td.state === 'idle' && Math.abs((td.x + td.w / 2) - e.x) < 60) { td.state = 'crack'; td.t = 0.04; sfx('crack'); }
              p.exprT = 0.5;
            }
          } else if (e.state === 'open') {
            e.t += dt; if (e.t >= 0.3) e.fallen = true;
          }
          break;
        case 'fakeSpring':
          if (e.state === 'idle') {
            if (doorTouch(e, p)) {
              e.state = 'boing'; e.t = 0; sfx('boing');
              const fx1 = e.flyTo != null ? e.flyTo - p.w / 2 : 140;
              p.fly = { t: 0, dur: 1.05, x0: p.x, y0: p.y, x1: fx1, y1: FY - p.h, apex: 295 };
              p.onSeesaw = false; p.onGround = false; p.vx = 0; p.vy = 0; p.exprT = 1; p.jumping = false;
              G.shake = Math.max(G.shake, 6); addRing(e.x, FY - 30, pal.accent, 10, 90, 0.35);
            }
          } else if (e.state === 'boing') { e.t += dt; if (e.t >= 0.55) e.state = 'idle'; }
          break;
        case 'fakeBrick':
          if (e.state === 'idle') {
            if (doorTouch(e, p)) { e.state = 'ajar'; e.t = 0; sfx('fake'); addDust(e.x, FY - 8, 6, 0.8); p.exprT = 0.4; }
          } else if (e.state === 'ajar') { e.t += dt; if (e.t >= 0.8) { e.state = 'idle'; sfx('doorClose'); } }
          break;
        case 'fakeClear':
          if (e.state === 'idle' && !e.started && doorTouch(e, p)) {
            e.state = 'open'; e.started = true; e.t = 0; e.flipped = false;
            banner('CLEAR!', 1.5, pal.accent);
            sfx('clear'); confettiBurst(e.x, e.baseY - 70, 30); addRing(e.x, e.baseY - 52, pal.doorGlow, 14, 120, 0.5);
            p.exprT = 0.6;
          } else if (e.started) {
            e.t += dt;
            if (e.t >= 0.7 && !e.flipped) {
              e.flipped = true; e.fallen = true;
              banner('뻥!', 0.95, pal.danger, true); sfx('fake'); G.shake = Math.max(G.shake, 9);
              for (const c of st.ents) if (c.type === 'chaser' && c.afterFc === e.tag) { c.active = true; c.t = 0; c.v = c.v0; c.x = e.x - 210; c.fromX = e.x - 210; }
              sfx('slam');
              for (const d of st.ents) if (d.type === 'door' && d.mode === 'finalReal') addRing(d.x, d.baseY - 52, pal.doorGlow, 14, 110, 0.5);
            }
          }
          break;
      }
      break;
    }
  }
}

// ---------- stage logic (scripted sequences / gravity flips) ----------
function stageLogic(st, p, dt) {
  const cx = p.x + p.w / 2;
  // gravity flips (반대로 뛴다)
  if (st.flips && st.flips.length) {
    for (const f of st.flips) {
      if (f.kind === 'ceil') {
        if (p.grav === 1 && cx > f.x0 && cx < f.x1 && p.y > FY + 14) {
          p.grav = -1; sfx('flip'); G.flash = 0.24; G.flashCol = '#ffd166'; G.shake = Math.max(G.shake, 4);
          addRing(cx, p.y + p.h, G.pal.accent, 10, 90, 0.36); p.jumping = false; p.coyote = 0; p.exprT = 0.6;
          for (let i = 0; i < 8; i++) G.fx.push({ k: 'dust', x: cx + (Math.random() - 0.5) * 30, y: p.y + 17 + (Math.random() - 0.5) * 30, vx: (Math.random() - 0.5) * 70, vy: -120 - Math.random() * 120, r: 4 + Math.random() * 5, life: 0.4, max: 0.4, color: G.pal.accentHi });
        }
      } else if (p.grav === -1 && cx > f.x && cx < (f.x1 == null ? 900000 : f.x1)) {
        p.grav = 1; sfx('flip'); G.flash = 0.24; G.flashCol = '#ffd166'; G.shake = Math.max(G.shake, 4);
        addRing(cx, p.y, G.pal.accent, 10, 90, 0.36); p.jumping = false; p.coyote = 0; p.exprT = 0.5;
      }
    }
  }
  // fake CLEAR → tile trap (UI의 배신)
  if (st.fcs && st.fcs.length) {
    for (const fc of st.fcs) {
      if (!fc.started && !p.dead && cx > fc.x) {
        fc.started = true; fc.t = 0;
        banner('CLEAR!', 1.6, G.pal.accent); sfx('clear'); confettiBurst(cx + 120, FY - 130, 30);
      }
      if (fc.started && G.mode === 'play') {
        fc.t += dt;
        if (fc.t >= 0.55 && !fc.cracked) {
          fc.cracked = true;
          for (const d of st.ents) if (d.type === 'dropTile' && d.state === 'solid' && d.x >= fc.x0 - 1 && d.x < fc.x1) { d.state = 'crack'; d.t = 0; }
          sfx('crack');
        }
        if (fc.t >= 0.72 && !fc.flipped) { fc.flipped = true; banner('배신!', 0.95, G.pal.danger, true); sfx('fake'); G.shake = Math.max(G.shake, 8); }
      }
    }
  }
  // camera zoom-in traps (리모컨 배신)
  if (st.zooms && st.zooms.length) {
    for (const z of st.zooms) if (cx > z.x) G.zoomT = z.zoom;
  }
}

// ---------- jump hook ----------
function onPlayerJump(st, p, cx) {
  let anyBelt = false;
  for (const e of st.ents) if (e.type === 'belt') { e.dir *= -1; e.flash = 0.32; anyBelt = true; }
  if (anyBelt) sfx('tick');
  for (const e of st.ents) {
    if (e.type === 'popBlock' && (e.state === 'down' || e.state === 'lowering') && cx >= e.trigX0 && cx <= e.trigX1) {
      e.state = 'rising'; sfx('rise', 0.75);
    }
    if (e.type === 'laserGate' && e.mode !== 'pulse') { e.parity = 1 - e.parity; e.linked = true; }
  }
}

function killPlayer(cause) {
  if (!G.p || G.p.dead || G.mode !== 'play') return;
  const p = G.p;
  p.dead = true; p.deadT = 0; p.deadCause = cause || 'hit';
  G.deaths++; lsSet('d.' + G.stageIdx, G.deaths);
  G.hitstop = Math.max(HITSTOP_T, cause === 'crush' ? 0.058 : 0.042);
  G.shake = Math.max(G.shake, cause === 'crush' ? 11 : 7.5);
  G.flash = Math.max(G.flash, 0.16); G.flashCol = '#ffffff';
  spawnDeathFx(p, cause);
  sfx('death');
  if (cause === 'spike') sfx('spike', 0.7);
  if (cause === 'laser') sfx('laser', 0.7);
}
function crackWall(e) {
  if (e.state === 'intact') { e.state = 'crack'; e.t = 0; sfx('crack'); G.p.exprT = Math.max(G.p.exprT, 0.4); G.shake = Math.max(G.shake, 2); }
}

// ---------- main fixed-step simulation ----------
function updatePlay(dt) {
  const st = G.st, p = G.p, pal = G.pal;

  if (G.mode === 'clear') {
    G.clearT += dt;
    for (const e of st.ents) if (e.type === 'press' || e.type === 'slideSpike' || e.type === 'door' || e.type === 'tiltSign' || e.type === 'popSpike' || e.type === 'snowball' || e.type === 'laserGate' || e.type === 'star') updateEnt(e, st, p, dt);
    return; // result overlay waits for 다음 스테이지 / 재시도 / 스테이지 선택
  }

  if (p.dead) {
    p.deadT += dt;
    if (p.deadT >= RESPAWN_T - HITSTOP_T) respawn();
    return;
  }

  // scripted flight (spring back to start)
  if (p.fly) {
    IN.jumpLatch = false;
    const f = p.fly; f.t += dt; const k = clamp(f.t / f.dur, 0, 1);
    p.x = lerp(f.x0, f.x1, k);
    p.y = lerp(f.y0, f.y1, k) - Math.sin(k * Math.PI) * f.apex;
    p.spin = k * TAU * 2; p.exprT = 1; p.vx = 0; p.vy = 0; p.onGround = false;
    for (const e of st.ents) updateEnt(e, st, p, dt);
    if (k >= 1) {
      p.fly = null; p.spin = 0; p.y = f.y1; p.onGround = true; p.prevGround = true;
      p.sq = -0.3; p.sqv = 0; p.landT = 0.14; p.exprT = 0.6; G.shake = Math.max(G.shake, 5);
      sfx('land'); addDust(p.x + p.w / 2, FY, 10, 1); addRing(p.x + p.w / 2, FY, G.pal.accentHi, 6, 46, 0.24);
    }
    return;
  }

  const cx = p.x + p.w / 2;

  // slow-time rooms (SUPERHOT): hazards only advance while the cat is moving
  if (st.slowTime) {
    const moving = Math.abs(p.vx) > 16 || !p.onGround || p.jumping || IN.left || IN.right || IN.jumpDown;
    G.hazScale = moving ? 1.45 : 0;
  } else G.hazScale = 1;

  // fake ending sequence (final stage): credits freeze input, then spikes drop
  const fz = G.fake;
  if (fz) {
    fz.t += dt;
    if (!fz.spawned && fz.t >= 1.9) {
      fz.spawned = true;
      st.ents.push({ type: 'fallSpike', x: fz.x, y: CY, vy: 0, w: 44, h: 60, state: 'warn', t: 0, warn: 0.5, rest: 0.9 });
      sfx('pressWarn'); banner('뻥!', 0.9, G.pal.danger, true); sfx('fake'); G.shake = Math.max(G.shake, 7);
    }
    if (fz.t >= 3.5) { G.fake = null; }
  }

  // timers
  p.exprT = Math.max(0, p.exprT - dt);
  p.sz = approach(p.sz, p.szT, dt * 6);
  p.blinkT -= dt; if (p.blinkT <= 0) { p.blink = 0.12; p.blinkT = 2 + Math.random() * 3; } p.blink = Math.max(0, p.blink - dt);
  p.landT = Math.max(0, p.landT - dt);
  p.popT = Math.max(0, (p.popT || 0) - dt);
  p.skidCd = Math.max(0, (p.skidCd || 0) - dt);
  p.dashCd = Math.max(0, (p.dashCd || 0) - dt);
  p.wallKickT = Math.max(0, (p.wallKickT || 0) - dt);
  p.wallT = Math.max(0, (p.wallT || 0) - dt);
  if (st.fc) { /* handled in stageLogic */ }

  // input (frozen while fake ending credits roll)
  const fzFrozen = !!(fz && fz.t < 1.9);
  const pressed = fzFrozen ? false : (IN.jumpDown || IN.jumpLatch);
  const jumpEdge = pressed && !IN.prevJumpDown;
  const jumpRelease = !pressed && IN.prevJumpDown;
  const jumpHeld = pressed;
  IN.prevJumpDown = pressed;
  IN.jumpLatch = false;
  if (jumpEdge) p.buffer = BUFFER_T; else p.buffer = Math.max(0, p.buffer - dt);

  let dir = fzFrozen ? 0 : (IN.right ? 1 : 0) - (IN.left ? 1 : 0);

  // reversal zones (거꾸로 월드) — hysteresis per zone
  if (st.revs && st.revs.length) {
    let revOn = false;
    for (const rv of st.revs) {
      if (!rv.on) {
        if (cx > rv.x0 && cx < rv.x1) {
          rv.on = true; rv.t = 0; sfx('flip'); G.flash = 0.24; G.flashCol = '#9d6ef5';
          setToast('좌우 반전!'); addRing(cx, p.y + p.h / 2, '#9d6ef5', 10, 84, 0.36);
        }
      } else {
        if (cx < rv.x0 - 40 || cx > rv.x1 + 40) { rv.t += dt; if (rv.t >= 0.16) { rv.on = false; rv.t = 0; sfx('ui'); } }
        else rv.t = 0;
      }
      if (rv.on) revOn = true;
    }
    if (revOn) dir = -dir;
  }
  if (dir !== 0) p.facing = dir > 0 ? 1 : -1;

  // horizontal velocity (ice + wind + size aware)
  const maxv = MAXV * (p.szT > 1.3 ? 1.06 : 1);
  let windPush = 0;
  for (const e of st.ents) if (e.type === 'windZone' && cx > e.x0 && cx < e.x1) windPush += e.wdir * e.amp;
  let onIce = false;
  if (p.onGround && st.ice && st.ice.length) { for (const iz of st.ice) if (cx >= iz[0] && cx <= iz[1]) { onIce = true; break; } }
  const target = dir * maxv + windPush;
  let acc;
  if (onIce) acc = dir !== 0 ? ACC * 0.22 : DEC * 0.05;
  else acc = p.onGround ? (dir !== 0 ? ACC : DEC) : (dir !== 0 ? AIR_ACC : AIR_ACC * 0.35);
  const preVx = p.vx;
  p.vx = approach(p.vx, target, acc * dt);
  p.onIce = onIce;

  // launch dust puff (explosive start reads like a tiny dash)
  if (p.onGround && dir !== 0 && !onIce && Math.abs(preVx) < 70 && p.dashCd <= 0) {
    p.dashCd = 0.32;
    addDust(cx - dir * 9, p.y + p.h, 4, 0.78);
    addRing(cx - dir * 6, p.y + p.h, G.pal.accentHi, 3, 20, 0.16);
    p.sq = Math.max(p.sq, 0.12);
    sfx('dash', 0.65);
  }

  // crisp skid sparks + micro shake on a sudden direction flip (first frame of reversal)
  if (p.onGround && dir !== 0 && !onIce && preVx * dir < -0.5 && Math.abs(preVx) > 130 && p.skidCd <= 0) {
    p.skidCd = 0.17;
    spawnSkidSparks(cx, p.y + p.h, Math.sign(preVx));
    addDust(cx + Math.sign(preVx) * 5, p.y + p.h, 2, 0.45);
    G.shake = Math.max(G.shake, 1.3);
    sfx('skid', 0.9);
  }

  // belt carry
  let carry = 0;
  if (p.onGround) {
    for (const e of st.ents) {
      if (e.type === 'belt' && cx > e.x0 && cx < e.x1 && Math.abs((p.y + p.h) - FY) < 3) carry += e.dir * e.speed;
    }
  }

  // jump
  if (p.buffer > 0 && p.coyote > 0 && !p.jumping) {
    const jmul = p.szT > 1.3 ? 1.06 : (p.szT < 0.75 ? 0.82 : 1);
    p.vy = -JUMP_V * jmul * p.grav;
    p.jumping = true; p.onGround = false; p.coyote = 0; p.buffer = 0;
    p.sq = 0.36; p.sqv = 0;
    sfx('jump');
    addDust(cx - p.facing * 5, p.grav > 0 ? p.y + p.h : p.y, 8, 1.0);
    addRing(cx, p.grav > 0 ? p.y + p.h : p.y, G.pal.accentHi, 4, 30, 0.22);
    onPlayerJump(st, p, cx);
  }
  // variable jump height (cut once, on release while rising)
  if (p.jumping) {
    if (jumpRelease && (p.vy * p.grav) < -60) p.vy *= JUMP_CUT;
    if ((p.vy * p.grav) >= 0) p.jumping = false;
  }

  // gravity
  const gs = st.lowG ? 0.42 : 1;
  let g = GRAV * p.grav * gs;
  if (Math.abs(p.vy) < 60) g *= 0.72;
  p.vy += g * dt;
  p.vy = clamp(p.vy, -MAX_FALL, MAX_FALL);

  // ---- colliders
  COLL.length = 0;
  for (const s of st.solids) COLL.push(s);
  for (const e of st.ents) { const c = entCollider(e); if (c) COLL.push(c); }

  // horizontal move
  const dx = (p.vx + carry) * dt;
  p.x += dx;
  let hitWall = 0;
  for (const c of COLL) {
    if (p.x < c.x + c.w && p.x + p.w > c.x && p.y < c.y + c.h && p.y + p.h > c.y) {
      if (dx > 0) { p.x = c.x - p.w; hitWall = 1; } else if (dx < 0) { p.x = c.x + c.w; hitWall = -1; }
      G.dbgHit = c.ent ? c.ent.type : ('solid:' + c.style + ':' + c.x + ',' + c.y + ',' + c.w + ',' + c.h);
      if (c.ent && c.ent.type === 'crackedWall' && c.ent.state === 'intact') crackWall(c.ent);
      if (c.ent && c.ent.type === 'door') { /* no */ }
      p.vx = 0;
    }
  }

  // vertical move
  const preVy = p.vy;
  p.py0 = p.y;
  const dy = p.vy * dt;
  p.y += dy;
  p.onGround = false; p.groundEnt = null;
  for (const c of COLL) {
    if (p.x < c.x + c.w && p.x + p.w > c.x && p.y < c.y + c.h && p.y + p.h > c.y) {
      if (p.grav > 0) {
        if (dy > 0) { p.y = c.y - p.h; p.vy = 0; p.onGround = true; p.groundEnt = c.ent || c; }
        else if (dy < 0) { p.y = c.y + c.h; p.vy = 0; }
      } else {
        if (dy < 0) { p.y = c.y + c.h; p.vy = 0; p.onGround = true; p.groundEnt = c.ent || c; }
        else if (dy > 0) { p.y = c.y - p.h; p.vy = 0; }
      }
    }
  }

  // seesaw landing / riding (multiple seesaws)
  let ridingSw = false;
  if (p.grav > 0) {
    const scx = p.x + p.w / 2;
    for (const sw of st.ents) {
      if (sw.type !== 'seesaw') continue;
      const onSpan = Math.abs(scx - sw.px) <= sw.half;
      const yTop = sw.py + (scx - sw.px) * Math.tan(sw.th);
      const riding = p.onSeesaw && p.groundEnt === sw;
      if (riding) {
        if (!onSpan || preVy < -10) continue;
        if (p.y + p.h >= yTop - 8 && p.y + p.h <= yTop + 22) { p.y = yTop - p.h; p.vy = 0; p.onGround = true; p.groundEnt = sw; ridingSw = true; }
        else if (p.y + p.h >= yTop - 8) ridingSw = true;
      } else if (onSpan && preVy >= 0 && !p.onGround && p.y + p.h >= yTop - 1 && p.y + p.h <= yTop + 22) {
        p.y = yTop - p.h; p.vy = 0; p.onGround = true; p.groundEnt = sw; ridingSw = true;
        addDust(scx, yTop, 3, 0.5);
      }
    }
  }
  p.onSeesaw = ridingSw;

  // landing feedback / coyote
  if (p.onGround) {
    if (!p.prevGround) {
      const impact = Math.abs(preVy);
      if (impact > 100) {
        p.sq = -clamp(impact / 1020, 0.10, 0.44); p.sqv = 0; p.landT = 0.15;
        const fy = p.grav > 0 ? p.y + p.h : p.y;
        addDust(cx - 8, fy, Math.min(7, 2 + (impact / 170) | 0), 0.85);
        addDust(cx + 8, fy, Math.min(7, 2 + (impact / 170) | 0), 0.85);
        if (impact > 360) addRing(cx, fy, G.pal.accentHi, 5, 30 + clamp(impact / 34, 0, 36), 0.24);
        sfx('land', clamp(impact / 900, 0.4, 1));
        if (impact > 440) G.shake = Math.max(G.shake, 1.3 + clamp((impact - 440) / 480, 0, 1) * 1.6);
        if (impact > 900) G.shake = Math.max(G.shake, 4.2);
      }
    }
    p.coyote = COYOTE_T; p.jumping = false; p.airT = 0;
  } else {
    p.coyote = Math.max(0, p.coyote - dt);
    p.airT += dt;
  }

  // wall slide + wall kick (벽차기)
  p.wallSlide = false;
  if (hitWall !== 0 && !p.onGround && p.grav > 0) { p.wallDir = hitWall; p.wallT = 0.10; }
  if (p.onGround) p.kickDir = 0;
  if (!p.onGround && p.wallT > 0 && p.grav > 0 && p.vy > 0 && ((hitWall !== 0 && hitWall === p.wallDir) || p.vx * p.wallDir > 10)) {
    p.wallSlide = true;
    p.vy = Math.min(p.vy, WALL_SLIDE_V);
    p.slideDustT = (p.slideDustT || 0) + dt;
    if (p.slideDustT > 0.07) { p.slideDustT = 0; addDust(cx + p.wallDir * (p.w * 0.5), p.y + p.h - 4, 1, 0.4); }
  }
  if (!p.onGround && p.wallT > 0 && p.buffer > 0 && p.grav > 0 && p.wallDir !== p.kickDir) {
    const wd = p.wallDir;
    p.kickDir = wd;
    p.vy = -WALL_KICK_VY * p.grav;
    p.vx = -wd * WALL_KICK_VX;
    p.facing = -wd;
    p.jumping = true; p.buffer = 0; p.wallT = 0; p.wallSlide = false;
    p.sq = 0.36; p.sqv = 0; p.wallKickT = 0.24; p.exprT = Math.max(p.exprT, 0.28);
    sfx('wall');
    const wx = cx + wd * (p.w * 0.5 + 2), wy = p.y + p.h * 0.55;
    addDust(wx, wy, 6, 0.95);
    addRing(wx, wy, G.pal.accentHi, 4, 32, 0.2);
    G.shake = Math.max(G.shake, 1.8);
  }
  p.prevGround = p.onGround;

  // squash & stretch: damped spring (jump stretch, landing squash, apex float in drawCat)
  p.sqv += (-p.sq * 330 - p.sqv * 26) * dt;
  p.sq = clamp(p.sq + p.sqv * dt, -0.5, 0.46);

  // wide-eyed panic when dropping toward spikes or taking a long fall
  if (p.exprT < 0.12 && !p.onGround) {
    if (p.vy > 860) p.exprT = 0.14;
    else if (p.vy > 120) {
      const pfy = p.y + p.h;
      for (const sp of st.spikes) {
        if (cx > sp.x - 34 && cx < sp.x + sp.w + 34 && sp.y - pfy > -6 && sp.y - pfy < 125) { p.exprT = 0.16; break; }
      }
    }
  }

  // running animation / step sfx
  if (p.onGround && Math.abs(p.vx) > 40) {
    p.runPhase += dt * (6 + Math.abs(p.vx) * 0.035);
    p.stepAcc += dt * Math.abs(p.vx);
    if (p.stepAcc > 118) { p.stepAcc = 0; sfx('step', 0.55); if (Math.random() < 0.5) addDust(cx - p.facing * 8, p.grav > 0 ? p.y + p.h : p.y, 1, 0.35); }
  } else { p.runPhase += dt * 1.2; p.stepAcc = 0; }
  // idle time (for stopSpike etc)
  if (p.onGround && Math.abs(p.vx) < 22) p.idleT += dt; else p.idleT = 0;

  // ---- stage logic + entities
  stageLogic(st, p, dt);
  for (const e of st.ents) updateEnt(e, st, p, dt);
  if (p.dead) return;

  // static spike hazards
  for (const s of st.spikes) {
    if (ov2(p.x + 4, p.y + 4, p.w - 8, p.h - 8, s.x + 3, s.y + 5, s.w - 6, s.h - 5)) { killPlayer('spike'); return; }
  }
  // out of bounds
  if (p.y > 520 || p.y < -40) { killPlayer('fall'); return; }
  if (p.x < 2) { p.x = 2; p.vx = Math.max(p.vx, 0); }
  if (p.x + p.w > st.width - 2) { p.x = st.width - 2 - p.w; p.vx = Math.min(p.vx, 0); }
}

function fixedStep(dt) {
  G.simT += dt;
  if (G.toast) { G.toast.t += dt; if (G.toast.t >= G.toast.dur) G.toast = null; }
  if (G.hitstop > 0) { G.hitstop -= dt; updateFx(dt); return; }
  if (G.mode === 'play' || G.mode === 'clear') {
    if (G.mode === 'play') G.playT += dt;
    updatePlay(dt);
    updateFx(dt);
  } else if (G.mode === 'ending') {
    G.ending.t += dt; G.ending.confT += dt;
    if (G.ending.confT > 0.1) { G.ending.confT = 0; confettiBurst(Math.random() * viewW + G.camX, 60, 3); if (G.fx.length > 320) G.fx.splice(0, G.fx.length - 320); }
    G.ending.fwT = (G.ending.fwT || 0) + dt;
    if (G.ending.fwT > 0.38) {
      G.ending.fwT = 0;
      const fwx = 120 + Math.random() * (viewW - 240), fwy = 70 + Math.random() * 180;
      const fcol = ['#FFD447', '#FF6B6B', '#5CE1FF', '#B79CFF', '#FFE99B', '#7CFFB2'][(Math.random() * 6) | 0];
      addRing(fwx, fwy, fcol, 8, 96, 0.55);
      addRing(fwx, fwy, '#FFFFFF', 4, 58, 0.4);
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * TAU + Math.random() * 0.3, sp = 90 + Math.random() * 170;
        G.fx.push({ k: 'conf', x: fwx, y: fwy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 30, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12, w: 5 + Math.random() * 4, h: 4 + Math.random() * 3, life: 0.55 + Math.random() * 0.35, max: 0.9, color: fcol });
      }
    }
    updateFx(dt);
  } else {
    updateFx(dt);
  }
  // camera + shake decay (also in non-play)
  if (G.mode === 'play' || G.mode === 'clear') {
    const zt = G.zoomT || 1;
    G.zoom += (zt - G.zoom) * Math.min(1, dt * 4.4);
    if (Math.abs(G.zoom - zt) < 0.002) G.zoom = zt;
    const tgt = camTarget();
    G.camX += (tgt - G.camX) * Math.min(1, dt * 11);
    G.camX = camClampX(G.camX);
  }
  if (G.shake > 0) {
    G.shake = Math.max(0, G.shake - dt * 34);
    G.camShakeX = (Math.random() - 0.5) * 2 * G.shake;
    G.camShakeY = (Math.random() - 0.5) * 2 * G.shake;
  } else { G.camShakeX = 0; G.camShakeY = 0; }
  if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 2.6);
  if (G.banner) { G.banner.t += dt; if (G.banner.t >= G.banner.dur) G.banner = null; }
}

// ============================================================
// RENDERING
// ============================================================
let grainTile = null, grainPat = null;
let bgC = null, terrC = null, terrW = 0, terrH = 560, bgExtraWorld = 0;
let titleBgC = null, titleSceneC = null, titleW = 0, titleExtra = 0;
let sceneDirty = true;
const UI = { hits: [], stick: null };

function makeGrainTile() {
  const n = 128;
  const tc = document.createElement('canvas'); tc.width = n; tc.height = n;
  const tc2 = tc.getContext('2d');
  const img = tc2.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const v = Math.random();
    const g = v < 0.5 ? 0 : 255;
    const a = Math.abs(v - 0.5) * 2 * 46;
    img.data[i * 4] = g; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = g; img.data[i * 4 + 3] = a;
  }
  tc2.putImageData(img, 0, 0);
  grainTile = tc;
  grainPat = ctx.createPattern(tc, 'repeat');
}

function drawTerrainPattern(c, x, y, w, h, pal) {
  c.save();
  c.strokeStyle = pal.terrLo; c.fillStyle = pal.terrLo;
  if (pal.pat === 'hatch') {
    c.globalAlpha = 0.24; c.lineWidth = 2.4; c.beginPath();
    for (let i = -h; i < w + h; i += 18) { c.moveTo(x + i, y + h); c.lineTo(x + i + h, y); }
    c.stroke();
  } else if (pal.pat === 'dots') {
    c.globalAlpha = 0.30;
    for (let yy = y + 14, r = 0; yy < y + h; yy += 22, r++) {
      for (let xx = x + 14 + (r % 2) * 11; xx < x + w; xx += 22) { c.beginPath(); c.moveTo(xx + 2, yy); c.arc(xx, yy, 2, 0, TAU); c.fill(); }
    }
  } else if (pal.pat === 'seams') {
    c.globalAlpha = 0.32; c.lineWidth = 2; c.beginPath();
    let row = 0;
    for (let yy = y + 42; yy < y + h; yy += 42, row++) {
      c.moveTo(x, yy); c.lineTo(x + w, yy);
      for (let xx = x + 30 + (row % 2) * 34; xx < x + w; xx += 68) { c.moveTo(xx, yy - 42); c.lineTo(xx, yy); }
    }
    c.stroke();
  } else { // stripes
    c.globalAlpha = 0.13;
    for (let xx = x + 12; xx < x + w; xx += 32) c.fillRect(xx, y, 10, h);
  }
  c.restore();
}

function drawSolid(c, s, pal, opt) {
  const x = s.x, y = s.y, w = s.w, h = s.h;
  const style = s.style || 'ground';
  c.save();
  // hard offset drop shadow
  c.fillStyle = pal.shadow;
  c.fillRect(x + 7, y + 9, w, h);
  // base
  c.fillStyle = pal.terr; c.fillRect(x, y, w, h);
  // clip & pattern
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  drawTerrainPattern(c, x, y, w, h, pal);
  if (style === 'ceil') {
    c.fillStyle = pal.terrLo; c.globalAlpha = 0.85; c.fillRect(x, y, w, 6); c.globalAlpha = 1;
    c.fillStyle = pal.terrHi; c.fillRect(x, y + h - 5, w, 5);
    c.fillStyle = '#ffffff'; c.globalAlpha = 0.22; c.fillRect(x, y + h - 2, w, 2); c.globalAlpha = 1;
    c.fillStyle = pal.terrLo; c.globalAlpha = 0.24; c.fillRect(x, y + h - 10, w, 5); c.globalAlpha = 1;
  } else {
    // top lip cap: bright lip + under-lip shade + bottom shade
    c.fillStyle = pal.terrHi; c.fillRect(x, y, w, 5);
    c.fillStyle = '#ffffff'; c.globalAlpha = 0.24; c.fillRect(x, y, w, 2); c.globalAlpha = 1;
    c.fillStyle = pal.terrLo; c.globalAlpha = 0.26; c.fillRect(x, y + 5, w, 4); c.globalAlpha = 1;
    c.fillStyle = pal.terrLo; c.globalAlpha = 0.85; c.fillRect(x, y + h - 5, w, 5); c.globalAlpha = 1;
    c.fillStyle = pal.terrLo; c.globalAlpha = 0.16; c.fillRect(x, y + h - 18, w, 13); c.globalAlpha = 1;
  }
  // stone seams / cracks for ground
  if (style === 'ground' && w > 60) {
    c.strokeStyle = pal.terrInk; c.globalAlpha = 0.15; c.lineWidth = 1.6;
    for (let gx = x + 50 + ((hash(x * 0.13) * 40) | 0); gx < x + w - 24; gx += 82 + ((hash(gx) * 30) | 0)) {
      c.beginPath(); c.moveTo(gx, y + 7); c.lineTo(gx + 4, y + 20 + hash(gx) * 18); c.stroke();
    }
    c.globalAlpha = 1;
  }
  c.restore();
  // ink outline
  c.strokeStyle = pal.terrInk; c.lineWidth = 2.8; c.lineJoin = 'round';
  c.strokeRect(x + 1.4, y + 1.4, w - 2.8, h - 2.8);
  // corner highlight tick
  c.strokeStyle = '#ffffff'; c.globalAlpha = 0.42; c.lineWidth = 2.2; c.lineCap = 'round';
  if (w > 26) {
    if (style === 'ceil') {
      c.beginPath(); c.moveTo(x + 5, y + h - 6.5); c.lineTo(x + 15, y + h - 6.5); c.stroke();
      c.beginPath(); c.moveTo(x + w - 15, y + h - 6.5); c.lineTo(x + w - 5, y + h - 6.5); c.stroke();
    } else {
      c.beginPath(); c.moveTo(x + 5, y + 6.5); c.lineTo(x + 15, y + 6.5); c.stroke();
      c.beginPath(); c.moveTo(x + w - 15, y + 6.5); c.lineTo(x + w - 5, y + 6.5); c.stroke();
    }
  }
  c.globalAlpha = 1;
  // rivets / bolts for platform/block
  if (opt && opt.rivets) {
    c.fillStyle = pal.terrInk; c.globalAlpha = 0.55;
    const rx = Math.min(16, w * 0.2);
    c.beginPath(); c.arc(x + rx, y + 14, 2.2, 0, TAU); c.arc(x + w - rx, y + 14, 2.2, 0, TAU); c.fill();
    c.beginPath(); c.arc(x + rx, y + h - 10, 2.0, 0, TAU); c.arc(x + w - rx, y + h - 10, 2.0, 0, TAU); c.fill();
    c.globalAlpha = 1;
    c.fillStyle = '#ffffff'; c.globalAlpha = 0.38;
    c.beginPath(); c.arc(x + rx - 0.8, y + 13.2, 0.8, 0, TAU); c.arc(x + w - rx - 0.8, y + 13.2, 0.8, 0, TAU); c.fill(); c.globalAlpha = 1;
  }
  c.restore();
}

function drawSpikeStrip(c, x, y, w, h, dir, pal, opt) {
  const n = Math.max(1, Math.round(w / 24));
  const uw = w / n;
  c.save();
  const ghost = opt && opt.ghost;
  if (!ghost) { c.fillStyle = pal.shadow; c.fillRect(x + 4, y + (dir === 'up' ? 5 : 6), w, h); }
  for (let i = 0; i < n; i++) {
    const bx = x + i * uw;
    c.beginPath();
    if (dir === 'up') { c.moveTo(bx + 1, y + h); c.lineTo(bx + uw / 2, y + 1); c.lineTo(bx + uw - 1, y + h); }
    else { c.moveTo(bx + 1, y); c.lineTo(bx + uw / 2, y + h - 1); c.lineTo(bx + uw - 1, y); }
    c.closePath();
    c.fillStyle = pal.spike; c.fill();
    // bevel: lighter left slope, darker right
    c.beginPath();
    if (dir === 'up') { c.moveTo(bx + uw / 2, y + 3); c.lineTo(bx + uw * 0.14, y + h - 1); c.lineTo(bx + uw * 0.44, y + h - 1); }
    else { c.moveTo(bx + uw / 2, y + h - 3); c.lineTo(bx + uw * 0.14, y + 1); c.lineTo(bx + uw * 0.44, y + 1); }
    c.closePath(); c.fillStyle = pal.spikeHi; c.fill();
    c.beginPath();
    if (dir === 'up') { c.moveTo(bx + uw / 2, y + 3); c.lineTo(bx + uw * 0.88, y + h - 1); c.lineTo(bx + uw * 0.58, y + h - 1); }
    else { c.moveTo(bx + uw / 2, y + h - 3); c.lineTo(bx + uw * 0.88, y + 1); c.lineTo(bx + uw * 0.58, y + 1); }
    c.closePath(); c.fillStyle = pal.spikeLo; c.globalAlpha = 0.75; c.fill(); c.globalAlpha = 1;
    // inner shade at the base of each tooth
    c.fillStyle = pal.spikeInk; c.globalAlpha = 0.16;
    if (dir === 'up') c.fillRect(bx + 2, y + h - 8, uw - 4, 7); else c.fillRect(bx + 2, y + 1, uw - 4, 7);
    c.globalAlpha = 1;
    // outline
    c.beginPath();
    if (dir === 'up') { c.moveTo(bx + 1, y + h); c.lineTo(bx + uw / 2, y + 1); c.lineTo(bx + uw - 1, y + h); }
    else { c.moveTo(bx + 1, y); c.lineTo(bx + uw / 2, y + h - 1); c.lineTo(bx + uw - 1, y); }
    c.strokeStyle = pal.spikeInk; c.lineWidth = 2.4; c.lineJoin = 'round'; c.stroke();
    // glint on tip
    c.fillStyle = '#ffffff'; c.globalAlpha = 0.75;
    if (dir === 'up') { c.beginPath(); c.arc(bx + uw * 0.44, y + 5, 1.2, 0, TAU); } else { c.beginPath(); c.arc(bx + uw * 0.44, y + h - 5, 1.2, 0, TAU); }
    c.fill(); c.globalAlpha = 1;
  }
  // base plate
  if (!ghost) {
    c.fillStyle = pal.spikeInk;
    c.fillRect(x, dir === 'up' ? y + h - 4 : y, w, 4);
    c.fillStyle = '#ffffff'; c.globalAlpha = 0.22;
    c.fillRect(x + 2, dir === 'up' ? y + h - 4 : y + 1, w - 4, 1.4); c.globalAlpha = 1;
  }
  c.restore();
}

function drawSignBaked(c, s, pal) {
  const fs = 21;
  c.save();
  c.font = '400 ' + fs + 'px ' + F_TITLE;
  const tw = c.measureText(s.text).width;
  const bw = Math.max(80, Math.ceil(tw + 40)), bh = 44;
  const postH = 66;
  const sx = s.x, sy = s.surfaceY;
  const bx = sx - bw / 2, by = sy - postH - bh;
  // shadow
  c.fillStyle = pal.shadow; c.fillRect(bx + 5, by + 6, bw, bh);
  // post (bottom exactly at surfaceY)
  c.fillStyle = pal.post; c.fillRect(sx - 4, by + bh - 6, 8, postH + 6);
  c.strokeStyle = pal.terrInk; c.lineWidth = 2.4; c.lineJoin = 'round'; c.strokeRect(sx - 4, by + bh - 6, 8, postH + 6);
  // board
  c.translate(sx, by + bh / 2);
  c.rotate(-0.022);
  rr(c, -bw / 2, -bh / 2, bw, bh, 7);
  c.fillStyle = pal.signBg; c.fill();
  c.strokeStyle = pal.terrInk; c.lineWidth = 3; c.stroke();
  rr(c, -bw / 2 + 5, -bh / 2 + 5, bw - 10, bh - 10, 4);
  c.strokeStyle = pal.signInk; c.globalAlpha = 0.2; c.lineWidth = 1.6; c.stroke(); c.globalAlpha = 1;
  c.fillStyle = pal.signInk; c.globalAlpha = 0.5;
  c.beginPath(); c.arc(-bw / 2 + 11, -bh / 2 + 11, 2, 0, TAU); c.arc(bw / 2 - 11, -bh / 2 + 11, 2, 0, TAU); c.fill(); c.globalAlpha = 1;
  c.fillStyle = pal.signInk; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '400 ' + fs + 'px ' + F_TITLE;
  c.fillText(s.text, 0, 1.5);
  c.restore();
  s._bw = bw; s._bh = bh; s._tw = tw;
}

// ---------- bake: background (12 unique stage themes) ----------
function bgPoly(c, pts, fill, stroke, lw) {
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 2; c.lineJoin = 'round'; c.stroke(); }
}
function bgStar4(c, x, y, r, col, a) {
  c.save(); c.globalAlpha = a == null ? 1 : a; c.fillStyle = col;
  c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x + r * 0.16, y - r * 0.16, x + r, y);
  c.quadraticCurveTo(x + r * 0.16, y + r * 0.16, x, y + r); c.quadraticCurveTo(x - r * 0.16, y + r * 0.16, x - r, y);
  c.quadraticCurveTo(x - r * 0.16, y - r * 0.16, x, y - r); c.closePath(); c.fill(); c.restore();
}
function bgGearShape(c, x, y, r, teeth, rot, col, colHi, colLo, colInk, hubCol) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.beginPath();
  const n = teeth * 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const rr2 = (i % 2 === 0) ? r : r * 0.82;
    const a2 = a + (TAU / n) * 0.5;
    if (i === 0) c.moveTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
    c.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
    c.lineTo(Math.cos(a2) * rr2, Math.sin(a2) * rr2);
  }
  c.closePath(); c.fillStyle = col; c.fill();
  c.strokeStyle = colInk; c.lineWidth = Math.max(2, r * 0.045); c.lineJoin = 'round'; c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.62, 0, TAU); c.fillStyle = colHi; c.fill(); c.strokeStyle = colInk; c.lineWidth = Math.max(1.6, r * 0.03); c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.30, 0, TAU); c.fillStyle = colLo; c.fill(); c.stroke();
  c.fillStyle = colInk; c.beginPath(); c.arc(0, 0, r * 0.11, 0, TAU); c.fill();
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    c.beginPath(); c.arc(Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46, r * 0.055, 0, TAU); c.fillStyle = colInk; c.fill();
  }
  c.restore();
}


// ============================================================
// v17 — 5 WORLD LAYERED PARALLAX BACKGROUND SYSTEM
//   layer 0 sky(0.05×) / far(0.12×) / mid(0.28×) / near(0.50×)
//   + world particle weather layer (drawBgAnim below)
// ============================================================
function _hex(h) { if (h.charAt(0) === '#') { h = h.slice(1); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; } const m = h.match(/[0-9.]+/g) || [0, 0, 0]; return [parseFloat(m[0]), parseFloat(m[1]), parseFloat(m[2])]; }
function _rgb(r, g, b) { return 'rgb(' + Math.round(clamp(r, 0, 255)) + ',' + Math.round(clamp(g, 0, 255)) + ',' + Math.round(clamp(b, 0, 255)) + ')'; }
function mixCol(a, b, t) { const A = _hex(a), B = _hex(b); return _rgb(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)); }
function rgbaCol(h, a) { const A = _hex(h); return 'rgba(' + A[0] + ',' + A[1] + ',' + A[2] + ',' + a + ')'; }
function lumOf(h) { const A = _hex(h); return (0.299 * A[0] + 0.587 * A[1] + 0.114 * A[2]) / 255; }
function wrapDraw(x, P, margin, fn) { fn(x); if (x < margin) fn(x + P); if (x > P - margin) fn(x - P); }
function vgrad(c, y0, y1, stops) { const g = c.createLinearGradient(0, y0, 0, y1); for (const [k, col] of stops) g.addColorStop(k, col); return g; }
function waveY(x, P, base, amps) { let y = base; for (const a of amps) y += a[1] * Math.sin(TAU * a[0] * x / P + a[2]); return y; }
function drawRidge(c, P, base, amps, col, hiCol, snowCol, step) {
  step = step || 6;
  const path = () => { c.beginPath(); c.moveTo(0, 504); for (let x = 0; x <= P; x += step) c.lineTo(x, waveY(x, P, base, amps)); c.lineTo(P, 504); c.closePath(); };
  path(); c.fillStyle = col; c.fill();
  if (snowCol) {
    c.save(); path(); c.clip();
    c.beginPath(); c.moveTo(0, 0); for (let x = 0; x <= P; x += step) c.lineTo(x, waveY(x, P, base + 16, amps)); c.lineTo(P, 0); c.closePath(); c.fillStyle = snowCol; c.fill();
    c.restore();
  }
  if (hiCol) { c.strokeStyle = hiCol; c.lineWidth = 2.2; c.lineJoin = 'round'; c.beginPath(); for (let x = 0; x <= P; x += step) { const y = waveY(x, P, base, amps); if (x === 0) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke(); }
}
function puffCloud(c, x, y, s, col, shade) {
  c.save();
  if (shade) {
    c.fillStyle = shade; c.beginPath();
    c.ellipse(x, y + 4 * s, 48 * s, 15 * s, 0, 0, TAU); c.ellipse(x - 27 * s, y + 1 * s, 23 * s, 14 * s, 0, 0, TAU);
    c.ellipse(x + 30 * s, y + 2 * s, 21 * s, 13 * s, 0, 0, TAU); c.fill();
  }
  c.fillStyle = col; c.beginPath();
  c.ellipse(x, y, 44 * s, 14 * s, 0, 0, TAU);
  c.ellipse(x - 26 * s, y - 4 * s, 21 * s, 14 * s, 0, 0, TAU);
  c.ellipse(x + 4 * s, y - 12 * s, 26 * s, 17 * s, 0, 0, TAU);
  c.ellipse(x + 28 * s, y - 2 * s, 20 * s, 13 * s, 0, 0, TAU);
  c.ellipse(x + 10 * s, y - 4 * s, 18 * s, 12 * s, 0, 0, TAU);
  c.fill();
  c.restore();
}
function bWindows(c, x, y, w, h, cols, rows, litCol, offCol, seed, density, gap) {
  const cw = w / cols, ch = h / rows;
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const hsh = hash(seed + r * 17.3 + q * 53.1);
    const wx = x + q * cw + cw * (gap || 0.22), wy = y + r * ch + ch * (gap || 0.22);
    const ww = cw * (1 - (gap || 0.22) * 2), wh = ch * (1 - (gap || 0.22) * 2);
    c.fillStyle = hsh < density ? litCol : offCol;
    c.fillRect(wx, wy, ww, wh);
  }
}
function drawLantern(c, x, y, r, col, glowCol) {
  c.save();
  const g = c.createRadialGradient(x, y, 0, x, y, r * 4.2);
  g.addColorStop(0, rgbaCol(glowCol, 0.42)); g.addColorStop(0.5, rgbaCol(glowCol, 0.16)); g.addColorStop(1, rgbaCol(glowCol, 0));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 4.2, 0, TAU); c.fill();
  c.fillStyle = col; c.beginPath(); c.ellipse(x, y, r, r * 1.28, 0, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(x - r * 0.25, y - r * 0.35, r * 0.3, r * 0.42, 0, 0, TAU); c.fill();
  c.restore();
}
function drawPine(c, x, base, h, col, snowCol) {
  c.fillStyle = mixCol(col, '#000000', 0.25); c.fillRect(x - h * 0.035, base - h * 0.22, h * 0.07, h * 0.22 + 4);
  for (let k = 0; k < 3; k++) {
    const yy = base - h * (0.20 + k * 0.24), hw = h * (0.32 - k * 0.075), hh = h * 0.36;
    c.fillStyle = col; c.beginPath(); c.moveTo(x - hw, yy); c.lineTo(x, yy - hh); c.lineTo(x + hw, yy); c.closePath(); c.fill();
    if (snowCol) { c.fillStyle = snowCol; c.beginPath(); c.moveTo(x - hw * 0.55, yy - hh * 0.34); c.lineTo(x, yy - hh); c.lineTo(x + hw * 0.34, yy - hh * 0.5); c.quadraticCurveTo(x, yy - hh * 0.42, x - hw * 0.55, yy - hh * 0.34); c.closePath(); c.fill(); }
  }
}
function drawLeafTree(c, x, base, h, leaf, leafHi, trunk, round) {
  c.fillStyle = trunk; c.fillRect(x - h * 0.045, base - h * 0.42, h * 0.09, h * 0.42 + 4);
  c.strokeStyle = trunk; c.lineWidth = h * 0.05; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, base - h * 0.36); c.lineTo(x - h * 0.16, base - h * 0.56); c.moveTo(x, base - h * 0.4); c.lineTo(x + h * 0.15, base - h * 0.6); c.stroke();
  const blobs = [[0, -0.72, 0.30], [-0.22, -0.60, 0.23], [0.22, -0.60, 0.24], [-0.10, -0.86, 0.22], [0.12, -0.88, 0.20]];
  c.fillStyle = leaf; c.beginPath();
  for (const b of blobs) c.ellipse(x + b[0] * h, base + b[1] * h, h * b[2], h * b[2] * 0.86, 0, 0, TAU);
  c.fill();
  c.fillStyle = leafHi; c.beginPath();
  c.ellipse(x - h * 0.10, base - h * 0.88, h * 0.16, h * 0.11, -0.3, 0, TAU);
  c.ellipse(x - h * 0.20, base - h * 0.66, h * 0.15, h * 0.10, -0.2, 0, TAU);
  c.fill();
}
function drawGear(c, x, y, r, teeth, rot, col, hi, lo, hub) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.beginPath();
  const n = teeth * 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, rr2 = (i % 2 === 0) ? r : r * 0.82, a2 = a + (TAU / n) * 0.5;
    if (i === 0) c.moveTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
    c.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); c.lineTo(Math.cos(a2) * rr2, Math.sin(a2) * rr2);
  }
  c.closePath(); c.fillStyle = col; c.fill();
  c.beginPath(); c.arc(0, 0, r * 0.62, 0, TAU); c.fillStyle = hi; c.fill();
  c.beginPath(); c.arc(0, 0, r * 0.30, 0, TAU); c.fillStyle = lo; c.fill();
  c.beginPath(); c.arc(0, 0, r * 0.11, 0, TAU); c.fillStyle = hub; c.fill();
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; c.beginPath(); c.arc(Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46, r * 0.055, 0, TAU); c.fillStyle = hub; c.fill(); }
  c.restore();
}
function drawSkyStars(c, P, n, colA, colB) {
  for (let i = 0; i < n; i++) {
    const x = hash(i * 3.7 + 1) * P, y = 4 + hash(i * 9.1 + 4) * 250, r = 0.7 + hash(i * 5.3) * 1.5;
    c.fillStyle = i % 6 === 0 ? colB : colA; c.globalAlpha = 0.35 + hash(i * 2.2) * 0.55;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  c.globalAlpha = 1;
}
function drawSunGlow(c, x, y, r, coreCol, glowCol, rays) {
  const g = c.createRadialGradient(x, y, r * 0.5, x, y, r * 3.2);
  g.addColorStop(0, rgbaCol(glowCol, 0.55)); g.addColorStop(0.45, rgbaCol(glowCol, 0.20)); g.addColorStop(1, rgbaCol(glowCol, 0));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 3.2, 0, TAU); c.fill();
  if (rays) {
    c.save(); c.globalAlpha = 0.12;
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * TAU + 0.2, len = r * (2.4 + (i % 2) * 1.1);
      c.fillStyle = glowCol; c.beginPath(); c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      c.lineTo(x + Math.cos(a + 0.09) * len, y + Math.sin(a + 0.09) * len); c.closePath(); c.fill();
    }
    c.restore();
  }
  c.fillStyle = coreCol; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(x - r * 0.26, y - r * 0.28, r * 0.42, 0, TAU); c.fill();
}

// ---------- WORLD 0: 햇살 사원 & 들판 ----------
function artWorld0(pal) {
  const skyTop = mixCol('#FBEFD9', pal.bg, 0.35), skyMid = pal.bg, skyHor = mixCol(pal.bg, pal.sun, 0.72);
  const glow = '#FFE7B0', sunCol = mixCol(pal.sun, '#FFE1A0', 0.5);
  const cloudCol = mixCol('#FFFBF0', pal.sun, 0.25), cloudSh = mixCol(pal.sun, pal.ridge, 0.5);
  return {
    sky(c, P) {
      c.fillStyle = vgrad(c, 0, 500, [[0, skyTop], [0.55, skyMid], [0.82, skyHor], [1, mixCol(skyHor, '#E9B57D', 0.35)]]);
      c.fillRect(0, 0, P, 500);
      drawSkyStars(c, P, 18, '#FFFFFF', '#FFF3D6');
      drawSunGlow(c, P * 0.68, 146, 62, sunCol, glow, true);
      // soft high clouds
      for (const [cx, cy, s] of [[P * 0.16, 104, 1.25], [P * 0.42, 76, 0.9], [P * 0.9, 118, 1.05]])
        wrapDraw(cx, P, 90, x => puffCloud(c, x, cy, s, cloudCol, cloudSh));
    },
    far(c, P) {
      for (const [cx, cy, s] of [[P * 0.06, 178, 1.5], [P * 0.32, 208, 1.1], [P * 0.55, 168, 1.35], [P * 0.8, 200, 1.2]])
        wrapDraw(cx, P, 100, x => puffCloud(c, x, cy, s, cloudCol, cloudSh));
      drawRidge(c, P, 322, [[1, 30, 0.4], [2, 20, 2.1], [3, 11, 0.9]], mixCol(pal.bg, pal.ridge, 0.85), 'rgba(255,255,255,0.20)');
      drawRidge(c, P, 362, [[1, 18, 1.7], [2, 12, 0.3], [3, 7, 2.4]], pal.ridge, 'rgba(255,255,255,0.16)');
      drawRidge(c, P, 398, [[1, 10, 0.5], [2, 7, 2.0]], mixCol(pal.ridge, pal.arch, 0.6), null);
      // little tree rows on the far ridge
      c.fillStyle = mixCol(pal.archLine, pal.ridge, 0.45);
      for (let i = 0; i < 46; i++) {
        const x = (i + 0.5) * P / 46 + (hash(i * 3.1) - 0.5) * 12;
        const y = waveY(x, P, 398, [[1, 10, 0.5], [2, 7, 2.0]]);
        c.beginPath(); c.arc(x, y - 4, 3 + hash(i) * 2.5, 0, TAU); c.fill();
      }
    },
    mid(c, P) {
      const base = 410;
      const drawTemple = (cx, sc) => {
        wrapDraw(cx, P, 130, x => {
          c.save(); c.translate(x, base); c.scale(sc, sc);
          // stepped tiers
          const tierCol = pal.arch, lineCol = pal.archLine;
          for (let i = 0; i < 4; i++) {
            const tw = 230 - i * 40;
            c.fillStyle = mixCol(tierCol, pal.bg, i * 0.05); c.fillRect(-tw / 2 + i * 8, -(i + 1) * 18, tw, 18);
            c.fillStyle = lineCol; c.fillRect(-tw / 2 + i * 8, -(i + 1) * 18, tw, 2.4);
          }
          // columns
          for (let i = 0; i < 6; i++) {
            const cxp = -108 + i * 43;
            c.fillStyle = mixCol(lineCol, tierCol, 0.25); c.fillRect(cxp - 5, -122, 10, 50);
            c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(cxp - 5, -122, 2.4, 50);
          }
          // roof tiers (pagoda-like)
          for (let k = 0; k < 2; k++) {
            const ry = -122 - k * 34, rw = 128 - k * 42, rh = 26;
            bgPoly(c, [[-rw, ry], [-rw * 0.55, ry - rh * 0.5], [0, ry - rh], [rw * 0.55, ry - rh * 0.5], [rw, ry]], mixCol(pal.arch, pal.archLine, 0.35 + k * 0.15), lineCol, 2.6);
            c.fillStyle = 'rgba(255,255,255,0.20)'; c.fillRect(-rw * 0.5, ry - rh * 0.42, rw, 3);
          }
          // spire & finial
          c.fillStyle = pal.accent; c.fillRect(-3, -206, 6, 30);
          c.beginPath(); c.arc(0, -210, 8, 0, TAU); c.fill();
          c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.arc(-2.5, -212.5, 2.6, 0, TAU); c.fill();
          // hanging lanterns on roof edge
          for (let i = -2; i <= 2; i++) drawLantern(c, i * 34, -103, 5.5, pal.accent, '#FFD98A');
          // banners
          for (const bx of [-150, 150]) {
            c.strokeStyle = lineCol; c.lineWidth = 3; c.beginPath(); c.moveTo(bx, 0); c.lineTo(bx, -172); c.stroke();
            const wv = Math.sin(bx * 0.1) * 3;
            bgPoly(c, [[bx, -170], [bx + 24, -164 + wv], [bx, -152]], pal.accent, null);
          }
          c.restore();
        });
      };
      drawTemple(P * 0.17, 1.06);
      drawTemple(P * 0.72, 0.78);
      // stone arch bridge
      wrapDraw(P * 0.45, P, 110, x => {
        c.save(); c.translate(x, base);
        c.fillStyle = mixCol(pal.arch, pal.archLine, 0.25); c.fillRect(-98, -36, 196, 10);
        c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(-98, -36, 196, 2.6);
        for (const ax of [-58, 58]) { c.beginPath(); c.ellipse(ax, -6, 40, 30, 0, Math.PI, 0); c.lineWidth = 9; c.strokeStyle = mixCol(pal.arch, pal.archLine, 0.25); c.stroke(); }
        c.fillStyle = mixCol(pal.arch, pal.archLine, 0.25); c.fillRect(-98, -8, 196, 8);
        c.restore();
      });
      // leafy trees
      const treeXs = [[0.30, 108, 0], [0.37, 84, 1], [0.58, 120, 0], [0.90, 96, 0], [0.96, 74, 1]];
      for (const [tx, th, kind] of treeXs) {
        wrapDraw(P * tx, P, 70, x => {
          if (kind === 0) drawLeafTree(c, x, base, th, mixCol(pal.arch, '#7FA97F', 0.38), mixCol(pal.arch, '#A8C88A', 0.45), mixCol(pal.archLine, '#6B5A44', 0.4));
          else drawPine(c, x, base, th, mixCol(pal.arch, '#6F9A7E', 0.4), null);
        });
      }
    },
    near(c, P) {
      const base = 420;
      // hanging lantern string across top
      c.strokeStyle = mixCol(pal.archLine, '#7A5A3C', 0.35); c.lineWidth = 2;
      c.beginPath(); c.moveTo(0, 84); c.quadraticCurveTo(P * 0.5, 118, P, 88); c.stroke();
      for (let i = 0; i < 10; i++) {
        const k = (i + 0.5) / 10, x = k * P, y = 84 + Math.sin(k * Math.PI) * 33 + 8;
        c.strokeStyle = mixCol(pal.archLine, '#7A5A3C', 0.35); c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y - 10); c.lineTo(x, y - 4); c.stroke();
        drawLantern(c, x, y + 2, 6.5, mixCol(pal.accent, pal.arch, 0.25), '#FFD98A');
      }
      // foreground stone pillars (wrap-aware)
      const pillar = (cx, sc) => wrapDraw(cx, P, 60, x => {
        c.save(); c.translate(x, base); c.scale(sc, sc);
        c.fillStyle = mixCol(pal.arch, pal.archLine, 0.42); c.fillRect(-16, -250, 32, 250);
        c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(-16, -250, 6, 250);
        c.fillStyle = mixCol(pal.arch, pal.archLine, 0.55); c.fillRect(-22, -258, 44, 12); c.fillRect(-21, -12, 42, 12);
        c.fillStyle = 'rgba(0,0,0,0.10)'; c.fillRect(6, -250, 10, 250);
        // carving bands
        c.fillStyle = 'rgba(255,255,255,0.20)'; c.fillRect(-14, -210, 28, 3); c.fillRect(-14, -150, 28, 3);
        // ivy
        c.fillStyle = mixCol(pal.arch, '#6F9A7E', 0.5); c.globalAlpha = 0.8;
        for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(-14 + (i % 2) * 6, -246 + i * 15, 8, 5, i, 0, TAU); c.fill(); }
        c.beginPath(); c.ellipse(10, -252, 10, 7, 0.4, 0, TAU); c.fill(); c.globalAlpha = 1;
        c.restore();
      });
      pillar(P * 0.06, 1.0); pillar(P * 0.52, 0.92); pillar(P * 0.94, 1.0);
      // bushes + flowers + grass along the bottom
      for (let i = 0; i < 16; i++) {
        const x = (i + 0.5) * P / 16 + (hash(i * 7.7) - 0.5) * 26, s = 0.8 + hash(i * 3.3) * 0.6;
        wrapDraw(x, P, 50, xx => {
          c.fillStyle = mixCol(pal.arch, '#78A07A', 0.45); c.beginPath();
          c.ellipse(xx, base - 6, 26 * s, 14 * s, 0, 0, TAU); c.ellipse(xx - 16 * s, base - 2, 16 * s, 10 * s, 0, 0, TAU); c.ellipse(xx + 16 * s, base - 2, 16 * s, 10 * s, 0, 0, TAU); c.fill();
          c.fillStyle = 'rgba(255,255,255,0.16)'; c.beginPath(); c.ellipse(xx - 6 * s, base - 12 * s, 14 * s, 5 * s, 0, 0, TAU); c.fill();
          for (let k = 0; k < 4; k++) {
            const fx = xx + (hash(i * 11 + k * 3.1) - 0.5) * 40 * s, fy = base - 6 - hash(i * 5 + k * 2.7) * 14 * s;
            c.fillStyle = k % 2 ? '#F7B8C4' : pal.accentHi; c.beginPath(); c.arc(fx, fy, 2.6, 0, TAU); c.fill();
          }
        });
      }
      // wooden fence segments
      for (const fx of [P * 0.20, P * 0.70]) wrapDraw(fx, P, 70, x => {
        c.strokeStyle = mixCol(pal.post, pal.archLine, 0.35); c.lineWidth = 5; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x - 60, base - 30); c.lineTo(x + 60, base - 30); c.moveTo(x - 54, base - 18); c.lineTo(x + 54, base - 18); c.stroke();
        for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(x + k * 40, base - 36); c.lineTo(x + k * 40, base); c.stroke(); }
      });
    },
  };
}

// ---------- WORLD 1: 네온 야간 공단 ----------
function artWorld1(pal) {
  const dark = lumOf(pal.bg) < 0.45;
  const skyTop = mixCol(pal.bg, '#070B1A', dark ? 0.35 : 0.16), skyMid = pal.bg, skyHor = mixCol(pal.bg, pal.sun, 0.6);
  const farCol = mixCol(pal.arch, pal.bg, 0.30), farCol2 = mixCol(pal.arch, pal.bg, 0.12);
  const midCol = mixCol(pal.arch, pal.bg, 0.06), midLo = mixCol(pal.archLine, pal.bg, 0.25);
  const neonA = pal.accent, neonB = pal.danger, neonC = pal.accentHi;
  const win = mixCol(pal.accent, pal.sun, 0.25);
  return {
    sky(c, P) {
      c.fillStyle = vgrad(c, 0, 500, [[0, skyTop], [0.5, skyMid], [0.84, skyHor], [1, mixCol(skyHor, pal.arch, 0.4)]]);
      c.fillRect(0, 0, P, 500);
      if (dark) drawSkyStars(c, P, 90, '#EAF0FF', pal.accentHi);
      // horizon neon haze bands
      c.fillStyle = rgbaCol(neonA, dark ? 0.10 : 0.08); c.beginPath(); c.ellipse(P * 0.28, 360, 240, 26, 0, 0, TAU); c.fill();
      c.fillStyle = rgbaCol(neonB, dark ? 0.09 : 0.06); c.beginPath(); c.ellipse(P * 0.78, 372, 220, 22, 0, 0, TAU); c.fill();
      // moon / pale sun with halo
      const mx = P * 0.74, my = 132;
      drawSunGlow(c, mx, my, 46, dark ? pal.sun : mixCol(pal.sun, '#FFFFFF', 0.3), dark ? '#DCE6FF' : '#FFF1C8', false);
      c.strokeStyle = rgbaCol(pal.archLine, 0.35); c.lineWidth = 2.4;
      c.beginPath(); c.arc(mx, my, 72, 0, TAU); c.stroke();
      c.beginPath(); c.arc(mx, my, 98, 0, TAU); c.globalAlpha = 0.55; c.stroke(); c.globalAlpha = 1;
      // long thin clouds
      for (const [cx, cy, s] of [[P * 0.2, 120, 1.2], [P * 0.5, 96, 0.9], [P * 0.92, 170, 1.0]])
        wrapDraw(cx, P, 90, x => puffCloud(c, x, cy, s, mixCol(pal.sun, pal.bg, 0.5), mixCol(pal.arch, pal.bg, 0.3)));
    },
    far(c, P) {
      // distant skyline — two rows of varied towers
      for (let row = 0; row < 2; row++) {
        const base = 402, col = row === 0 ? mixCol(farCol, pal.bg, 0.35) : farCol;
        for (let i = 0; i < 24; i++) {
          const bw = 34 + hash(i * 7.7 + row * 3.3) * 44;
          const x = (i + 0.25) * P / 24 + (hash(i * 3.1 + row) - 0.5) * 14;
          const bh = (row === 0 ? 92 : 70) + hash(i * 13.7 + row * 5.1) * (row === 0 ? 130 : 96);
          wrapDraw(x, P, 60, xx => {
            c.fillStyle = col; c.fillRect(xx, base - bh, bw, bh + 20);
            // roof accents
            if (i % 4 === 0) c.fillRect(xx + bw * 0.42, base - bh - 26, 5, 26);
            if (i % 5 === 1) bgPoly(c, [[xx + 4, base - bh], [xx + bw * 0.5, base - bh - 26], [xx + bw - 4, base - bh]], col, null);
            if (i % 6 === 2) c.fillRect(xx + bw * 0.18, base - bh - 14, bw * 0.2, 14);
            // sparse windows
            bWindows(c, xx + 3, base - bh + 8, bw - 6, bh - 14, 3, Math.max(2, Math.round(bh / 24)), rgbaCol(win, dark ? 0.55 : 0.5), rgbaCol(pal.archLine, 0.10), i * 31.7 + row * 7.7, 0.34);
            // rooftop beacon
            if (i % 3 === 0) { c.fillStyle = rgbaCol(neonB, 0.8); c.beginPath(); c.arc(xx + bw * 0.5, base - bh - 4, 2.6, 0, TAU); c.fill(); }
          });
        }
      }
      // far suspension bridge
      c.strokeStyle = mixCol(pal.archLine, pal.bg, 0.25); c.lineWidth = 3.4;
      c.beginPath(); c.moveTo(0, 332); c.quadraticCurveTo(P * 0.5, 300, P, 332); c.stroke();
      for (let i = 0; i < 16; i++) { const x = i * P / 16; const y = 332 - Math.sin(i / 16 * Math.PI) * 32; c.beginPath(); c.moveTo(x, y); c.lineTo(x, 405); c.stroke(); }
      c.fillStyle = mixCol(pal.archLine, pal.bg, 0.25); c.fillRect(0, 350, P, 5);
    },
    mid(c, P) {
      const base = 412;
      const factory = (cx, w, h, sc) => wrapDraw(cx, P, w, x => {
        c.save(); c.translate(x, base);
        // main block
        c.fillStyle = midCol; c.fillRect(0, -h, w, h + 14);
        c.fillStyle = midLo; c.fillRect(0, -h, w, 4);
        // sawtooth roof
        const n = Math.max(3, Math.round(w / 62));
        for (let i = 0; i < n; i++) {
          const sx = i * w / n, sw = w / n;
          bgPoly(c, [[sx, -h], [sx + sw * 0.68, -h - 30], [sx + sw, -h]], midCol, mixCol(pal.archLine, pal.bg, 0.1), 1.8);
          c.fillStyle = rgbaCol(win, dark ? 0.55 : 0.6); c.fillRect(sx + 4, -h - 16, sw * 0.42, 12);
        }
        // window rows
        bWindows(c, 10, -h + 20, w - 20, h - 40, Math.max(4, Math.round(w / 42)), Math.max(2, Math.round(h / 34)), rgbaCol(win, dark ? 0.72 : 0.62), rgbaCol(midLo, 0.55), x * 0.13, 0.4);
        // big door arch
        archPath(c, w * 0.42, -52, 46, 52); c.fillStyle = rgbaCol(midLo, 0.75); c.fill();
        c.restore();
      });
      factory(0.02 * P, 190, 132); factory(0.40 * P, 230, 168); factory(0.78 * P, 170, 120);
      // tall chimneys with bands & caps
      for (const [cx, ch, cw2] of [[0.26 * P, 292, 26], [0.62 * P, 256, 22], [0.93 * P, 232, 20]]) wrapDraw(cx, P, 40, x => {
        c.fillStyle = midCol; c.fillRect(x - cw2 / 2, base - ch, cw2, ch + 14);
        c.fillStyle = midLo; c.globalAlpha = 0.7;
        for (let k = 0; k < 5; k++) c.fillRect(x - cw2 / 2 - 2, base - ch + 14 + k * 44, cw2 + 4, 5);
        c.globalAlpha = 1;
        c.fillStyle = tintBand(pal, 0); c.fillRect(x - cw2 / 2 - 4, base - ch, cw2 + 8, 10);
        c.fillStyle = rgbaCol(neonB, 0.85); c.beginPath(); c.arc(x, base - ch + 6, 3.4, 0, TAU); c.fill();
      });
      // cooling towers
      for (const [cx, tw, th] of [[0.16 * P, 62, 120], [0.50 * P, 54, 104]]) wrapDraw(cx, P, 50, x => {
        bgPoly(c, [[x - tw * 0.5, base + 6], [x - tw * 0.32, base - th], [x + tw * 0.32, base - th], [x + tw * 0.5, base + 6]], midCol, mixCol(pal.archLine, pal.bg, 0.15), 2);
        c.fillStyle = rgbaCol(midLo, 0.65); c.fillRect(x - tw * 0.36, base - th + 4, tw * 0.72, 6);
        c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(x - tw * 0.26, base - th + 14, 6, th - 30);
      });
      // truss bridge across 0.30..0.72
      {
        const bx0 = 0.30 * P, bx1 = 0.72 * P, by = base - 132;
        c.strokeStyle = mixCol(pal.archLine, pal.bg, 0.12); c.lineWidth = 4.4; c.lineJoin = 'round';
        c.beginPath(); c.moveTo(bx0, by); c.lineTo(bx1, by); c.moveTo(bx0, by - 44); c.lineTo(bx1, by - 44); c.stroke();
        c.lineWidth = 2.6;
        const n = 10;
        for (let i = 0; i < n; i++) {
          const xa = lerp(bx0, bx1, i / n), xb = lerp(bx0, bx1, (i + 1) / n);
          c.beginPath(); c.moveTo(xa, by); c.lineTo((xa + xb) / 2, by - 44); c.lineTo(xb, by); c.stroke();
          c.beginPath(); c.moveTo((xa + xb) / 2, by - 44); c.lineTo((xa + xb) / 2, by); c.globalAlpha = 0.5; c.stroke(); c.globalAlpha = 1;
        }
        c.fillStyle = midCol; for (const px of [bx0 + 40, lerp(bx0, bx1, 0.5), bx1 - 40]) c.fillRect(px - 9, by, 18, 132);
      }
      // pipe rack
      c.strokeStyle = mixCol(pal.archLine, pal.bg, 0.08); c.lineWidth = 8; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(0, 282); c.lineTo(P * 0.20, 282); c.lineTo(P * 0.20, 412); c.stroke();
      c.beginPath(); c.moveTo(P * 0.56, 262); c.lineTo(P * 0.80, 262); c.lineTo(P * 0.80, 412); c.stroke();
      c.lineWidth = 5; c.beginPath(); c.moveTo(0, 298); c.lineTo(P * 0.34, 298); c.lineTo(P * 0.34, 340); c.stroke();
      c.fillStyle = rgbaCol(pal.accentHi, 0.75); c.fillRect(P * 0.330, 332, 10, 4);
      // huge gears behind
      drawGear(c, P * 0.86, 214, 58, 12, 0.3, mixCol(midCol, pal.archLine, 0.3), mixCol(pal.archLine, pal.bg, 0.2), midCol, pal.accent);
      drawGear(c, P * 0.955, 262, 38, 10, 0.8, mixCol(midCol, pal.archLine, 0.24), mixCol(pal.archLine, pal.bg, 0.2), midCol, pal.accent);
      // neon signboards
      const neonSign = (cx, cy, w, h, col, glyph) => wrapDraw(cx, P, 50, x => {
        c.save();
        c.fillStyle = mixCol(midLo, pal.bg, 0.2); rr(c, x - w / 2, cy, w, h, 6); c.fill();
        c.strokeStyle = rgbaCol(col, 0.85); c.lineWidth = 2.6; rr(c, x - w / 2, cy, w, h, 6); c.stroke();
        c.strokeStyle = rgbaCol(col, 0.30); c.lineWidth = 7; rr(c, x - w / 2, cy, w, h, 6); c.stroke();
        c.strokeStyle = rgbaCol(col, 0.95); c.fillStyle = rgbaCol(col, 0.95); c.lineWidth = 4; c.lineCap = 'round'; c.lineJoin = 'round';
        if (glyph === 'bolt') { c.beginPath(); c.moveTo(x + 8, cy + 8); c.lineTo(x - 8, cy + h * 0.52); c.lineTo(x + 4, cy + h * 0.52); c.lineTo(x - 8, cy + h - 8); c.stroke(); }
        else if (glyph === 'arrow') { c.beginPath(); c.moveTo(x - w * 0.22, cy + h * 0.5); c.lineTo(x + w * 0.22, cy + h * 0.5); c.moveTo(x + w * 0.08, cy + h * 0.3); c.lineTo(x + w * 0.24, cy + h * 0.5); c.lineTo(x + w * 0.08, cy + h * 0.7); c.stroke(); }
        else if (glyph === 'skull') { drawSkull(c, x, cy + h * 0.5, Math.min(w, h) * 0.26, rgbaCol(col, 0.9), mixCol(midLo, pal.bg, 0.2)); }
        else { c.beginPath(); c.arc(x, cy + h * 0.5, Math.min(w, h) * 0.26, 0, TAU); c.stroke(); c.beginPath(); c.arc(x, cy + h * 0.5, Math.min(w, h) * 0.1, 0, TAU); c.fill(); }
        c.restore();
      });
      neonSign(P * 0.085, 150, 74, 58, neonA, 'bolt');
      neonSign(P * 0.52, 176, 92, 56, neonB, 'arrow');
      neonSign(P * 0.70, 120, 66, 66, neonC, 'ring');
      // hanging cables + bulbs between poles
      c.strokeStyle = rgbaCol(pal.archLine, 0.75); c.lineWidth = 2;
      for (const [xa, xb, yb] of [[P * 0.26, P * 0.5, 196], [P * 0.62, P * 0.86, 170]]) {
        c.beginPath(); c.moveTo(xa, yb - 30); c.quadraticCurveTo((xa + xb) / 2, yb + 32, xb, yb - 34); c.stroke();
        for (let k = 1; k <= 5; k++) {
          const kk = k / 6, x = lerp(xa, xb, kk), y = lerp(yb - 32, yb + 32, kk) * 0.5 + lerp(yb - 32, yb - 34, kk) * 0.5 + Math.sin(kk * Math.PI) * 26;
          drawLantern(c, x, y + 6, 3.6, pal.accentHi, '#FFE08A');
        }
      }
    },
    near(c, P) {
      const base = 420;
      // street lamps
      for (let i = 0; i < 5; i++) {
        const x = (i + 0.5) * P / 5, ly = 252;
        wrapDraw(x, P, 60, xx => {
          c.strokeStyle = mixCol(pal.ink, pal.archLine, 0.35); c.lineWidth = 5.5; c.lineCap = 'round';
          c.beginPath(); c.moveTo(xx, base + 6); c.lineTo(xx, ly); c.quadraticCurveTo(xx, ly - 18, xx + 26, ly - 18); c.stroke();
          const g = c.createRadialGradient(xx + 28, ly - 12, 2, xx + 28, ly - 12, 46);
          g.addColorStop(0, rgbaCol('#FFE4A0', dark ? 0.50 : 0.34)); g.addColorStop(1, rgbaCol('#FFE4A0', 0));
          c.fillStyle = g; c.beginPath(); c.arc(xx + 28, ly - 12, 46, 0, TAU); c.fill();
          c.fillStyle = pal.accentHi; c.beginPath(); c.ellipse(xx + 28, ly - 12, 10, 6, 0, 0, TAU); c.fill();
          c.strokeStyle = mixCol(pal.ink, pal.archLine, 0.35); c.lineWidth = 2.2; c.stroke();
          // base
          c.fillStyle = mixCol(pal.ink, pal.archLine, 0.35); c.fillRect(xx - 8, base - 12, 16, 18);
        });
      }
      // power poles with sagging wires
      for (let i = 0; i < 3; i++) {
        const x = 120 + i * (P - 240) / 2;
        c.strokeStyle = mixCol(pal.ink, pal.archLine, 0.30); c.lineWidth = 6; c.lineCap = 'round';
        wrapDraw(x, P, 40, xx => {
          c.beginPath(); c.moveTo(xx, base + 4); c.lineTo(xx, 150); c.stroke();
          c.lineWidth = 4; c.beginPath(); c.moveTo(xx - 24, 176); c.lineTo(xx + 24, 176); c.moveTo(xx - 16, 192); c.lineTo(xx + 16, 192); c.stroke();
          for (const dx of [-20, 0, 20]) { c.fillStyle = mixCol(pal.archLine, pal.bg, 0.1); c.fillRect(xx + dx - 2.4, 168, 4.8, 8); }
        });
      }
      c.strokeStyle = rgbaCol(pal.archLine, 0.55); c.lineWidth = 1.8;
      for (let i = 0; i < 2; i++) {
        const x0 = 120 + i * (P - 240) / 2, x1 = x0 + (P - 240) / 2;
        for (const off of [-26, 0, 26]) { c.beginPath(); c.moveTo(x0 + off * 0.7, 150 + Math.abs(off) * 0.8); c.quadraticCurveTo((x0 + x1) / 2, 196 + Math.abs(off) * 0.8, x1 + off * 0.7, 150 + Math.abs(off) * 0.8); c.stroke(); }
      }
      // neon arch frame
      wrapDraw(P * 0.66, P, 90, x => {
        c.strokeStyle = rgbaCol(neonA, 0.55); c.lineWidth = 8; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x - 86, base + 4); c.lineTo(x - 86, 210); c.lineTo(x + 86, 210); c.lineTo(x + 86, base + 4); c.stroke();
        c.strokeStyle = rgbaCol(neonC, 0.9); c.lineWidth = 2.6;
        c.beginPath(); c.moveTo(x - 86, base + 4); c.lineTo(x - 86, 210); c.lineTo(x + 86, 210); c.lineTo(x + 86, base + 4); c.stroke();
        c.fillStyle = rgbaCol(neonB, 0.75); rr(c, x - 34, 192, 68, 20, 5); c.fill();
      });
      // foreground barriers & vents
      for (const [bx, bw] of [[P * 0.12, 92], [P * 0.44, 110]]) wrapDraw(bx, P, bw, x => {
        c.fillStyle = mixCol(pal.ink, pal.archLine, 0.32); c.fillRect(x, base - 22, bw, 10);
        c.fillStyle = rgbaCol(neonA, 0.5);
        for (let k = 0; k < bw; k += 22) c.fillRect(x + k, base - 22, 11, 10);
        c.fillStyle = mixCol(pal.ink, pal.archLine, 0.32); c.fillRect(x + 4, base - 12, 6, 16); c.fillRect(x + bw - 10, base - 12, 6, 16);
      });
      // puddle reflections
      for (const [px, pw] of [[P * 0.22, 80], [P * 0.52, 60], [P * 0.84, 90]]) wrapDraw(px, P, pw, x => {
        c.fillStyle = rgbaCol(pal.accentHi, 0.10); c.beginPath(); c.ellipse(x + pw / 2, base + 8, pw / 2, 7, 0, 0, TAU); c.fill();
      });
    },
  };
}
function tintBand(pal, k) { return mixCol(pal.archLine, pal.danger, 0.35 + k * 0.2); }

// ---------- WORLD 2: 설산 & 얼음 동굴 ----------
function artWorld2(pal) {
  const dark = lumOf(pal.bg) < 0.45;
  const skyTop = mixCol(pal.bg, '#081A36', dark ? 0.22 : 0.12), skyMid = pal.bg, skyHor = mixCol(pal.bg, pal.sun, 0.55);
  const snowHi = mixCol('#FFFFFF', pal.sun, 0.2);
  const farCol = mixCol(pal.ridge, pal.bg, 0.30), farCol2 = mixCol(pal.ridge, pal.bg, 0.05);
  const iceA = mixCol(pal.arch, pal.archLine, 0.35), iceB = mixCol(pal.arch, '#FFFFFF', 0.35), iceC = pal.archLine;
  const pineCol = mixCol(pal.arch, '#2F6B74', 0.42), pineLo = mixCol(pal.archLine, '#2F6B74', 0.42);
  const auroraCols = ['#6FE3C1', '#7CA8FF', '#B79CFF'];
  return {
    sky(c, P) {
      c.fillStyle = vgrad(c, 0, 500, [[0, skyTop], [0.55, skyMid], [0.85, skyHor], [1, mixCol(skyHor, pal.archLine, 0.4)]]);
      c.fillRect(0, 0, P, 500);
      if (dark) drawSkyStars(c, P, 100, '#EAF6FF', pal.accentHi);
      // aurora ribbons
      for (let b = 0; b < 3; b++) {
        const col = auroraCols[b];
        c.save(); c.globalAlpha = dark ? 0.20 - b * 0.04 : 0.13 - b * 0.03;
        const baseY = 96 + b * 26;
        c.fillStyle = col; c.beginPath();
        for (let x = 0; x <= P; x += 16) c.lineTo(x, baseY + Math.sin(TAU * (b + 1) * x / P + b * 1.7) * 26 + Math.sin(TAU * 3 * x / P + b) * 9);
        for (let x = P; x >= 0; x -= 16) c.lineTo(x, baseY + 44 + Math.sin(TAU * (b + 1) * x / P + b * 1.7 + 0.5) * 26);
        c.closePath(); c.fill(); c.restore();
      }
      // cold sun / moon
      drawSunGlow(c, P * 0.70, 140, 46, dark ? pal.sun : mixCol(pal.sun, '#FFFFFF', 0.55), dark ? '#BFEFFF' : '#FFFFFF', false);
      c.strokeStyle = rgbaCol(pal.archLine, 0.4); c.lineWidth = 2.4;
      c.beginPath(); c.arc(P * 0.70, 140, 70, 0, TAU); c.stroke();
      c.globalAlpha = 0.5; c.beginPath(); c.arc(P * 0.70, 140, 96, 0, TAU); c.stroke(); c.globalAlpha = 1;
      for (const [cx, cy, s] of [[P * 0.18, 112, 1.2], [P * 0.48, 88, 0.85], [P * 0.92, 150, 1.0]])
        wrapDraw(cx, P, 90, x => puffCloud(c, x, cy, s, mixCol('#FFFFFF', pal.sun, 0.3), mixCol(pal.ridge, pal.bg, 0.3)));
    },
    far(c, P) {
      drawRidge(c, P, 286, [[1, 62, 0.4], [2, 34, 2.1], [3, 20, 0.9], [5, 9, 1.3]], farCol, 'rgba(255,255,255,0.22)', rgbaCol(snowHi, 0.55));
      drawRidge(c, P, 336, [[1, 40, 1.7], [2, 26, 0.3], [3, 14, 2.4], [4, 8, 0.6]], farCol2, 'rgba(255,255,255,0.18)', rgbaCol(snowHi, 0.72));
      // frozen lake / glacier shelf
      drawRidge(c, P, 392, [[1, 12, 0.5], [2, 8, 2.0]], mixCol(pal.arch, pal.bg, 0.35), rgbaCol('#FFFFFF', 0.25), null);
      // crevasse lines
      c.strokeStyle = rgbaCol(iceC, dark ? 0.5 : 0.55); c.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const x = (i + 0.4) * P / 12;
        c.beginPath(); c.moveTo(x, 398); c.lineTo(x + 12, 414); c.lineTo(x + 4, 436); c.stroke();
      }
      // tiny far pines
      for (let i = 0; i < 14; i++) {
        const x = (i + 0.5) * P / 14 + (hash(i * 4.1) - 0.5) * 24;
        drawPine(c, x, 400, 26 + hash(i * 2.2) * 14, mixCol(pineCol, pal.bg, 0.35), rgbaCol(snowHi, 0.5));
      }
    },
    mid(c, P) {
      const base = 412;
      const iceCliff = (cx, w, h) => wrapDraw(cx, P, w, x => {
        const left = x - w / 2;
        bgPoly(c, [[left, base + 8], [left + w * 0.06, base - h * 0.82], [left + w * 0.28, base - h], [left + w * 0.72, base - h * 0.94], [left + w * 0.94, base - h * 0.78], [left + w, base + 8]], iceA, iceC, 2.4);
        bgPoly(c, [[left + w * 0.28, base - h], [left + w * 0.72, base - h * 0.94], [left + w * 0.94, base - h * 0.78], [left + w * 0.58, base - h * 0.86], [left + w * 0.34, base - h * 0.88]], iceB, null);
        bgPoly(c, [[left + w * 0.58, base - h * 0.86], [left + w * 0.94, base - h * 0.78], [left + w, base + 8], [left + w * 0.66, base + 8]], rgbaCol(iceC, 0.45), null);
        c.strokeStyle = rgbaCol('#FFFFFF', 0.35); c.lineWidth = 2;
        for (let k = 1; k <= 3; k++) { c.beginPath(); c.moveTo(left + w * (0.2 + k * 0.16), base - h * 0.7); c.lineTo(left + w * (0.26 + k * 0.15), base - h * 0.2); c.stroke(); }
      });
      iceCliff(P * 0.08, 150, 190); iceCliff(P * 0.62, 170, 220); iceCliff(P * 0.90, 120, 150);
      // frozen waterfall at 0.36P
      wrapDraw(P * 0.36, P, 60, x => {
        c.fillStyle = mixCol(iceB, pal.bg, 0.25); c.fillRect(x - 26, 170, 52, base - 162);
        c.strokeStyle = rgbaCol('#FFFFFF', 0.45); c.lineWidth = 3;
        for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(x + k * 14, 176); c.quadraticCurveTo(x + k * 10 + 4, 290, x + k * 16, base - 8); c.stroke(); }
        c.fillStyle = iceB;
        for (let k = 0; k < 5; k++) bgPoly(c, [[x - 26 + k * 11, 170], [x - 20 + k * 11, 170 + 18 + (k % 2) * 8], [x - 14 + k * 11, 170]], iceB, iceC, 1.4);
        c.fillStyle = rgbaCol(pal.accent, 0.5); c.beginPath(); c.ellipse(x, base + 2, 40, 10, 0, 0, TAU); c.fill();
      });
      // ice cave arch at 0.80P
      wrapDraw(P * 0.80, P, 100, x => {
        archPath(c, x - 84, 232, 168, base - 226); c.fillStyle = iceA; c.fill(); c.strokeStyle = iceC; c.lineWidth = 3; c.stroke();
        archPath(c, x - 54, 272, 108, base - 266); c.fillStyle = mixCol(pal.archLine, '#123A5C', 0.45); c.fill();
        c.fillStyle = iceB;
        for (let k = 0; k < 7; k++) { const ix = x - 66 + k * 22; bgPoly(c, [[ix - 7, 236], [ix, 236 + 24 + (k % 3) * 10], [ix + 7, 236]], iceB, iceC, 1.4); }
        c.fillStyle = rgbaCol(iceC, 0.5); c.fillRect(x - 84, base - 4, 168, 10);
      });
      // snow-laden pines
      for (const [px, ph] of [[0.24, 118], [0.30, 92], [0.50, 132], [0.56, 100], [0.70, 112], [0.97, 96]]) wrapDraw(P * px, P, 60, x => drawPine(c, x, base + 4, ph, pineCol, rgbaCol(snowHi, 0.92)));
      // ice crystal palace spires
      wrapDraw(P * 0.45, P, 80, x => {
        for (const [dx, h, w] of [[-34, 128, 22], [0, 178, 28], [34, 142, 22]]) {
          bgPoly(c, [[x + dx - w / 2, base + 4], [x + dx - w * 0.3, base - h * 0.7], [x + dx, base - h], [x + dx + w * 0.3, base - h * 0.7], [x + dx + w / 2, base + 4]], iceA, iceC, 2);
          bgPoly(c, [[x + dx, base - h], [x + dx + w * 0.3, base - h * 0.7], [x + dx + w / 2, base + 4], [x + dx + 4, base + 4]], iceB, null);
          bgStar4(c, x + dx, base - h - 6, 6, '#FFFFFF', 0.8);
        }
      });
    },
    near(c, P) {
      const base = 420;
      // hanging icicle curtain along top
      for (let i = 0; i < 26; i++) {
        const x = (i + 0.5) * P / 26 + (hash(i * 3.9) - 0.5) * 14, len = 22 + hash(i * 7.1) * 54;
        c.fillStyle = mixCol(iceA, '#FFFFFF', 0.25); c.beginPath(); c.moveTo(x - 8, 68); c.lineTo(x, 68 + len); c.lineTo(x + 8, 68); c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.moveTo(x - 5, 70); c.lineTo(x - 1, 70 + len * 0.72); c.lineTo(x - 1, 70); c.closePath(); c.fill();
        c.strokeStyle = rgbaCol(iceC, 0.75); c.lineWidth = 1.6; c.beginPath(); c.moveTo(x - 8, 68); c.lineTo(x, 68 + len); c.lineTo(x + 8, 68); c.stroke();
      }
      // big foreground pines
      for (const [px, ph] of [[0.10, 200], [0.58, 172], [0.86, 190]]) wrapDraw(P * px, P, 70, x => drawPine(c, x, base + 6, ph, mixCol(pineCol, pal.ink, 0.16), rgbaCol(snowHi, 0.95)));
      // lantern posts (warm)
      for (const px of [0.26, 0.72]) wrapDraw(P * px, P, 40, x => {
        c.strokeStyle = mixCol(pal.ink, pal.archLine, 0.3); c.lineWidth = 5; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x, base + 4); c.lineTo(x, 300); c.lineTo(x + 18, 292); c.stroke();
        drawLantern(c, x + 20, 296, 8, pal.accentHi, '#FFD98A');
      });
      // snow drift mounds
      c.fillStyle = rgbaCol(snowHi, 0.60);
      for (let i = 0; i < 9; i++) { const x = (i + 0.5) * P / 9; wrapDraw(x, P, 80, xx => { c.beginPath(); c.ellipse(xx, base + 12, 72, 20, 0, Math.PI, 0); c.fill(); }); }
      // snow-covered rocks
      for (const [px, rw] of [[0.40, 60], [0.66, 44], [0.94, 52]]) wrapDraw(P * px, P, rw, x => {
        c.fillStyle = mixCol(pal.archLine, pal.ink, 0.25); c.beginPath(); c.ellipse(x, base - 4, rw / 2, rw * 0.3, 0, Math.PI, 0); c.fill();
        c.fillStyle = rgbaCol(snowHi, 0.9); c.beginPath(); c.ellipse(x - 4, base - 8, rw * 0.42, rw * 0.2, 0, Math.PI, 0); c.fill();
      });
    },
  };
}

// ---------- WORLD 3: 정전 연구소 & 스튜디오 ----------
function artWorld3(pal) {
  const dark = lumOf(pal.bg) < 0.45;
  const wallTop = mixCol(pal.bg, '#050912', dark ? 0.35 : 0.2), wallMid = pal.bg, wallBot = mixCol(pal.bg, pal.arch, 0.65);
  const farCol = mixCol(pal.arch, pal.bg, 0.25), farCol2 = mixCol(pal.arch, pal.bg, 0.05);
  const midCol = mixCol(pal.arch, pal.bg, 0.05), midLo = mixCol(pal.archLine, pal.bg, 0.2);
  const body = mixCol(pal.arch, pal.bg, 0.12), bodyLo = mixCol(pal.arch, '#000000', 0.28);
  const ledG = dark ? '#7CFFB2' : mixCol(pal.accent, '#2BB673', 0.4);
  const ledA = pal.accent, ledR = pal.danger, ledC = dark ? '#5CE1FF' : mixCol('#2FA7C9', pal.archLine, 0.2);
  const glass = mixCol(pal.arch, '#7FD3E8', dark ? 0.22 : 0.35);
  return {
    sky(c, P) {
      c.fillStyle = vgrad(c, 0, 500, [[0, wallTop], [0.5, wallMid], [0.86, wallBot], [1, mixCol(wallBot, pal.archLine, 0.5)]]);
      c.fillRect(0, 0, P, 500);
      // wall panel grid + seams
      c.strokeStyle = rgbaCol(pal.archLine, dark ? 0.30 : 0.35); c.lineWidth = 2;
      for (let x = 0; x < P; x += 140) { c.beginPath(); c.moveTo(x, 60); c.lineTo(x, 430); c.stroke(); }
      for (let y = 110; y < 430; y += 80) { c.beginPath(); c.moveTo(0, y); c.lineTo(P, y); c.stroke(); }
      // ceiling trusses + hanging lamps
      c.fillStyle = mixCol(pal.arch, pal.bg, 0.3); c.fillRect(0, 62, P, 16);
      c.strokeStyle = rgbaCol(pal.archLine, 0.6); c.lineWidth = 3;
      for (let x = 0; x < P; x += 140) { c.beginPath(); c.moveTo(x, 78); c.lineTo(x + 70, 108); c.lineTo(x + 140, 78); c.stroke(); }
      for (let i = 0; i < 7; i++) {
        const x = (i + 0.5) * P / 7;
        c.fillStyle = mixCol(pal.archLine, pal.bg, 0.1); c.fillRect(x - 2, 78, 4, 26);
        c.fillStyle = mixCol(pal.arch, pal.archLine, 0.3); bgPoly(c, [[x - 26, 116], [x + 26, 116], [x + 14, 102], [x - 14, 102]], mixCol(pal.arch, pal.archLine, 0.3), null);
        const g = c.createRadialGradient(x, 118, 2, x, 118, 56);
        g.addColorStop(0, rgbaCol('#FFF3D0', dark ? 0.22 : 0.30)); g.addColorStop(1, rgbaCol('#FFF3D0', 0));
        c.fillStyle = g; c.beginPath(); c.ellipse(x, 122, 54, 38, 0, 0, TAU); c.fill();
      }
      // big rear glass window strip
      for (const [gx, gw] of [[P * 0.30, 170], [P * 0.60, 140]]) {
        wrapDraw(gx, P, gw / 2, x => {
          c.fillStyle = rgbaCol(glass, dark ? 0.30 : 0.45); c.fillRect(x - gw / 2, 140, gw, 176);
          c.strokeStyle = rgbaCol(pal.archLine, 0.75); c.lineWidth = 4; c.strokeRect(x - gw / 2, 140, gw, 176);
          c.strokeStyle = rgbaCol(pal.archLine, 0.55); c.lineWidth = 3; c.beginPath(); c.moveTo(x - gw / 6, 140); c.lineTo(x - gw / 6, 316); c.moveTo(x + gw / 6, 140); c.lineTo(x + gw / 6, 316); c.stroke();
          c.fillStyle = 'rgba(255,255,255,0.14)';
          c.beginPath(); c.moveTo(x - gw / 2 + 12, 140); c.lineTo(x - gw / 2 + 48, 140); c.lineTo(x - gw / 2 + 20, 316); c.lineTo(x - gw / 2 + 2, 316); c.closePath(); c.fill();
        });
      }
      // emergency light glows
      for (const [ex, col] of [[P * 0.14, ledR], [P * 0.88, ledA]]) wrapDraw(ex, P, 60, x => {
        const g = c.createRadialGradient(x, 120, 2, x, 120, 110);
        g.addColorStop(0, rgbaCol(col, dark ? 0.26 : 0.16)); g.addColorStop(1, rgbaCol(col, 0));
        c.fillStyle = g; c.beginPath(); c.arc(x, 120, 110, 0, TAU); c.fill();
        c.fillStyle = rgbaCol(col, 0.9); c.beginPath(); c.arc(x, 116, 6, 0, TAU); c.fill();
      });
    },
    far(c, P) {
      // far partition wall + racks silhouette
      for (let i = 0; i < 9; i++) {
        const x = (i + 0.3) * P / 9, w = 58 + hash(i * 5.3) * 26, h = 108 + hash(i * 9.7) * 66;
        wrapDraw(x, P, w, xx => {
          c.fillStyle = farCol; c.fillRect(xx, 412 - h, w, h + 10);
          c.fillStyle = rgbaCol(ledC, 0.5);
          for (let k = 0; k < Math.floor(h / 22); k++) if (hash(i * 13 + k * 7.1) < 0.45) c.fillRect(xx + 8, 412 - h + 10 + k * 22, w - 16, 3);
        });
      }
      // big fan outline
      wrapDraw(P * 0.46, P, 70, x => {
        c.strokeStyle = rgbaCol(pal.archLine, 0.55); c.lineWidth = 4;
        c.beginPath(); c.arc(x, 222, 56, 0, TAU); c.stroke();
        c.beginPath(); c.arc(x, 222, 46, 0, TAU); c.globalAlpha = 0.6; c.stroke(); c.globalAlpha = 1;
        for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + 0.3; c.save(); c.translate(x, 222); c.rotate(a); c.fillStyle = rgbaCol(pal.archLine, 0.28); c.beginPath(); c.ellipse(24, 0, 20, 9, 0, 0, TAU); c.fill(); c.restore(); }
        c.fillStyle = rgbaCol(midLo, 0.8); c.beginPath(); c.arc(x, 222, 9, 0, TAU); c.fill();
      });
      // exit sign glow
      wrapDraw(P * 0.12, P, 60, x => {
        c.fillStyle = rgbaCol(ledG, 0.18); c.fillRect(x - 30, 196, 60, 22);
        c.fillStyle = rgbaCol(ledG, 0.85); c.fillRect(x - 20, 202, 40, 8);
        c.fillStyle = rgbaCol(ledG, 0.25); c.beginPath(); c.moveTo(x - 30, 218); c.lineTo(x + 30, 218); c.lineTo(x + 90, 420); c.lineTo(x - 90, 420); c.closePath(); c.fill();
      });
      c.fillStyle = mixCol(pal.arch, pal.bg, 0.45); c.fillRect(0, 408, P, 6);
    },
    mid(c, P) {
      const base = 414;
      // server rack cluster
      const rack = (cx, w, h, seed) => wrapDraw(cx, P, w, x => {
        c.save(); c.translate(x - w / 2, base - h);
        c.fillStyle = midCol; c.fillRect(0, 0, w, h + 12);
        c.fillStyle = midLo; c.fillRect(0, 0, w, 5); c.globalAlpha = 0.7; c.fillRect(w - 6, 0, 6, h);
        c.globalAlpha = 1;
        const rows = Math.floor(h / 26);
        for (let r = 0; r < rows; r++) {
          c.fillStyle = rgbaCol(pal.archLine, 0.5); c.fillRect(8, 12 + r * 26, w - 16, 18);
          for (let k = 0; k < 4; k++) {
            const hsh = hash(seed + r * 7.1 + k * 13.3);
            c.fillStyle = rgbaCol(k === 0 ? ledG : (k === 1 ? ledC : (k === 2 ? ledA : ledR)), 0.35 + hsh * 0.6);
            c.beginPath(); c.arc(14 + k * 11, 21 + r * 26, 2.4, 0, TAU); c.fill();
          }
          c.fillStyle = rgbaCol('#000000', 0.25); c.fillRect(w - 26, 16 + r * 26, 14, 3);
        }
        c.restore();
      });
      rack(P * 0.09, 88, 196, 3.3); rack(P * 0.20, 70, 162, 8.1); rack(P * 0.80, 92, 214, 5.7); rack(P * 0.92, 64, 150, 12.2);
      // monitor wall
      wrapDraw(P * 0.50, P, 170, x => {
        c.save(); c.translate(x - 150, 118);
        for (let r = 0; r < 2; r++) for (let q = 0; q < 3; q++) {
          const mx = q * 102, my = r * 92, mw = 94, mh = 82;
          rr(c, mx + 4, my + 5, mw, mh, 6); c.fillStyle = rgbaCol('#000000', 0.25); c.fill();
          rr(c, mx, my, mw, mh, 6); c.fillStyle = mixCol(pal.arch, pal.bg, 0.1); c.fill(); c.strokeStyle = midLo; c.lineWidth = 4; c.stroke();
          rr(c, mx + 8, my + 8, mw - 16, mh - 16, 3); c.fillStyle = mixCol(pal.archLine, '#12304A', dark ? 0.5 : 0.28); c.fill();
          // screen content by index
          const idx = r * 3 + q;
          c.strokeStyle = idx % 3 === 0 ? rgbaCol(ledG, 0.9) : (idx % 3 === 1 ? rgbaCol(ledA, 0.9) : rgbaCol(ledC, 0.9));
          c.lineWidth = 2.6; c.lineJoin = 'round'; c.lineCap = 'round';
          if (idx === 0 || idx === 3) { c.beginPath(); for (let k = 0; k <= 16; k++) { const px = mx + 14 + k * 3.8, py = my + 42 + Math.sin(k * 0.9 + idx) * 14 * Math.sin(k * 0.3 + 1); if (k === 0) c.moveTo(px, py); else c.lineTo(px, py); } c.stroke(); }
          else if (idx === 1 || idx === 4) { c.fillStyle = rgbaCol(ledA, 0.8); for (let k = 0; k < 5; k++) c.fillRect(mx + 16 + k * 12, my + 62 - (10 + hash(idx * 7 + k) * 34), 8, 10 + hash(idx * 7 + k) * 34); }
          else if (idx === 2) { c.fillStyle = rgbaCol(ledC, 0.85); c.beginPath(); c.moveTo(mx + 36, my + 24); c.lineTo(mx + 62, my + 40); c.lineTo(mx + 36, my + 56); c.closePath(); c.fill(); }
          else { c.beginPath(); c.arc(mx + 47, my + 40, 16, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(mx + 47, my + 24); c.lineTo(mx + 47, my + 56); c.moveTo(mx + 31, my + 40); c.lineTo(mx + 63, my + 40); c.stroke(); }
          c.fillStyle = rgbaCol(ledA, 0.85); c.beginPath(); c.arc(mx + mw - 10, my + 10, 2.6, 0, TAU); c.fill();
        }
        c.fillStyle = midLo; c.fillRect(120, 186, 12, 110); c.fillRect(120, 290, 170, 10);
        c.restore();
      });
      // control desk with faders
      wrapDraw(P * 0.33, P, 100, x => {
        c.save(); c.translate(x - 80, base - 76);
        c.fillStyle = midCol; c.fillRect(0, 0, 160, 76); c.fillStyle = midLo; c.fillRect(0, 0, 160, 8);
        for (let k = 0; k < 7; k++) {
          const fx = 16 + k * 20, fy = 22 + hash(k * 4.7) * 30;
          c.fillStyle = rgbaCol(pal.archLine, 0.8); c.fillRect(fx, 20, 3, 44);
          c.fillStyle = k % 2 ? ledA : ledC; c.fillRect(fx - 6, fy, 15, 7);
        }
        for (let k = 0; k < 4; k++) { c.fillStyle = rgbaCol(ledG, 0.6); c.beginPath(); c.arc(24 + k * 38, 12, 3, 0, TAU); c.fill(); }
        c.restore();
      });
      // tripod spotlight + camera
      wrapDraw(P * 0.65, P, 60, x => {
        c.strokeStyle = midLo; c.lineWidth = 4; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x, base - 120); c.lineTo(x - 28, base + 4); c.moveTo(x, base - 120); c.lineTo(x + 28, base + 4); c.moveTo(x, base - 120); c.lineTo(x, base + 4); c.stroke();
        c.save(); c.translate(x, base - 130); c.rotate(-0.35);
        rr(c, -20, -14, 40, 28, 5); c.fillStyle = midCol; c.fill(); c.fillStyle = ledA; c.beginPath(); c.arc(22, 0, 9, 0, TAU); c.fill();
        c.fillStyle = rgbaCol(ledA, 0.18); c.beginPath(); c.moveTo(26, -8); c.lineTo(140, -44); c.lineTo(140, 44); c.lineTo(26, 8); c.closePath(); c.fill();
        c.restore();
      });
      wrapDraw(P * 0.56, P, 50, x => {
        c.strokeStyle = midLo; c.lineWidth = 4; c.beginPath(); c.moveTo(x, base - 88); c.lineTo(x - 22, base + 4); c.moveTo(x, base - 88); c.lineTo(x + 22, base + 4); c.moveTo(x, base - 88); c.lineTo(x, base + 4); c.stroke();
        rr(c, x - 26, base - 112, 44, 26, 4); c.fillStyle = midCol; c.fill();
        c.fillStyle = ledC; c.beginPath(); c.arc(x - 30, base - 99, 7, 0, TAU); c.fill();
        c.fillStyle = ledR; c.beginPath(); c.arc(x + 4, base - 112, 3, 0, TAU); c.fill();
      });
      // whiteboard
      wrapDraw(P * 0.72, P, 70, x => {
        rr(c, x - 60, 208, 120, 74, 4); c.fillStyle = mixCol('#FFFFFF', pal.arch, 0.45); c.fill(); c.strokeStyle = midLo; c.lineWidth = 4; c.stroke();
        c.strokeStyle = rgbaCol(ledC, 0.8); c.lineWidth = 2.4;
        c.beginPath(); c.moveTo(x - 44, 226); c.lineTo(x - 10, 226); c.moveTo(x - 44, 240); c.lineTo(x + 6, 240); c.moveTo(x - 44, 254); c.lineTo(x - 16, 254); c.stroke();
        c.strokeStyle = rgbaCol(ledR, 0.85); c.beginPath(); c.arc(x + 34, 250, 16, 0.3, 5.4); c.stroke(); c.beginPath(); c.moveTo(x + 30, 232); c.lineTo(x + 34, 234); c.lineTo(x + 38, 232); c.stroke();
        c.fillStyle = rgbaCol(pal.archLine, 0.5); c.fillRect(x - 58, 282, 6, 48); c.fillRect(x + 52, 282, 6, 48);
      });
      // cable bundles & warning stripes
      c.strokeStyle = mixCol(midLo, pal.bg, 0.15); c.lineWidth = 6; c.lineCap = 'round';
      for (const [cx0, cy0, cx1, cy1] of [[P * 0.26, 412, P * 0.26, 300], [P * 0.72, 412, P * 0.72, 330], [P * 0.36, 412, P * 0.36, 350]]) { c.beginPath(); c.moveTo(cx0, cy0); c.quadraticCurveTo(cx0 + 20, (cy0 + cy1) / 2, cx1 + 26, cy1); c.stroke(); }
      c.save(); c.globalAlpha = 0.75; c.fillStyle = ledA; c.fillRect(0, base - 3, P, 8); c.fillStyle = pal.ink;
      for (let x = -20; x < P + 20; x += 34) { c.beginPath(); c.moveTo(x, base + 5); c.lineTo(x + 12, base + 5); c.lineTo(x + 24, base - 3); c.lineTo(x + 12, base - 3); c.closePath(); c.fill(); }
      c.restore();
    },
    near(c, P) {
      const base = 420;
      // foreground rack column at left edge
      wrapDraw(P * 0.02, P, 80, x => {
        c.fillStyle = bodyLo; c.fillRect(x, 70, 96, base - 66 + 40);
        c.fillStyle = 'rgba(255,255,255,0.06)'; c.fillRect(x, 70, 10, base - 66 + 40);
        for (let r = 0; r < 10; r++) for (let k = 0; k < 3; k++) {
          const hsh = hash(r * 5.3 + k * 9.1);
          c.fillStyle = rgbaCol(k === 0 ? ledG : (k === 1 ? ledC : ledA), 0.3 + hsh * 0.55);
          c.beginPath(); c.arc(x + 18 + k * 24, 100 + r * 30, 3, 0, TAU); c.fill();
        }
      });
      // studio softbox on stand
      wrapDraw(P * 0.74, P, 60, x => {
        c.strokeStyle = bodyLo; c.lineWidth = 5; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x, base - 150); c.lineTo(x - 26, base + 4); c.moveTo(x, base - 150); c.lineTo(x + 26, base + 4); c.moveTo(x, base - 150); c.lineTo(x, base + 4); c.stroke();
        c.save(); c.translate(x, 232); c.rotate(0.35);
        rr(c, -44, -30, 88, 60, 8); c.fillStyle = mixCol(pal.arch, pal.bg, 0.2); c.fill(); c.strokeStyle = bodyLo; c.lineWidth = 4; c.stroke();
        rr(c, -34, -20, 68, 40, 5); c.fillStyle = rgbaCol('#FFF3D0', dark ? 0.85 : 0.75); c.fill();
        c.restore();
      });
      // caution barrier
      wrapDraw(P * 0.55, P, 70, x => {
        c.strokeStyle = bodyLo; c.lineWidth = 6; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x - 42, base + 4); c.lineTo(x - 42, 330); c.moveTo(x + 42, base + 4); c.lineTo(x + 42, 330); c.stroke();
        c.fillStyle = ledA; c.fillRect(x - 46, 332, 92, 14);
        c.fillStyle = pal.ink; for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(x - 46 + k * 22, 346); c.lineTo(x - 36 + k * 22, 346); c.lineTo(x - 22 + k * 22, 332); c.lineTo(x - 32 + k * 22, 332); c.closePath(); c.fill(); }
      });
      // cable coils + hanging cables from top
      c.strokeStyle = bodyLo; c.lineWidth = 5; c.lineCap = 'round';
      for (const [cx, r] of [[P * 0.30, 26], [P * 0.42, 20]]) wrapDraw(cx, P, r + 10, x => {
        c.beginPath(); c.ellipse(x, base - 6, r, r * 0.36, 0, 0, TAU); c.stroke();
        c.beginPath(); c.ellipse(x + 4, base - 14, r * 0.8, r * 0.3, 0, 0, TAU); c.stroke();
      });
      for (const [hx, ln] of [[P * 0.16, 120], [P * 0.64, 90]]) wrapDraw(hx, P, 30, x => {
        c.strokeStyle = bodyLo; c.lineWidth = 3; c.beginPath(); c.moveTo(x, 68); c.quadraticCurveTo(x + 14, 68 + ln * 0.7, x - 4, 68 + ln); c.stroke();
        c.fillStyle = bodyLo; rr(c, x - 10, 68 + ln, 14, 22, 4); c.fill();
      });
      // floor led strip
      c.fillStyle = rgbaCol(ledC, 0.35); c.fillRect(0, base + 6, P, 4);
    },
  };
}

// ---------- WORLD 4: 황금 천공 성채 ----------
function artWorld4(pal) {
  const dark = lumOf(pal.bg) < 0.45;
  const skyTop = mixCol(pal.bg, '#3C2368', dark ? 0.45 : 0.40), skyMid = pal.bg, skyHor = mixCol(pal.bg, pal.sun, 0.78);
  const cloudCol = mixCol('#FFFFFF', pal.sun, dark ? 0.35 : 0.28), cloudSh = mixCol(pal.sun, pal.bg, dark ? 0.45 : 0.55);
  const rockCol = mixCol(pal.terr, pal.bg, 0.30), rockLo = mixCol(pal.terrLo, pal.bg, 0.25), rockHi = mixCol(pal.terrHi, pal.bg, 0.35);
  const wallCol = mixCol(pal.arch, pal.bg, 0.10), wallLo = mixCol(pal.archLine, pal.bg, 0.15);
  const gold = pal.accent, goldHi = pal.accentHi, win = goldHi;
  const drawIsland = (c, cx, top, w, h, sc) => wrapDraw(cx, 1150, w, x => {
    c.save(); c.translate(x, top); c.scale(sc || 1, sc || 1);
    // inverted rocky cone
    bgPoly(c, [[-w / 2, 0], [w / 2, 0], [w * 0.30, h * 0.34], [w * 0.12, h * 0.72], [0, h], [-w * 0.14, h * 0.68], [-w * 0.32, h * 0.32]], rockCol, rockLo, 2.6);
    bgPoly(c, [[0, 0], [w / 2, 0], [w * 0.30, h * 0.34], [w * 0.12, h * 0.72], [0, h]], rockLo, null);
    bgPoly(c, [[-w / 2, 0], [-w * 0.28, 0], [-w * 0.12, h * 0.4], [-w * 0.14, h * 0.68], [-w * 0.32, h * 0.32]], rockHi, null);
    // grass top
    rr(c, -w / 2 - 6, -12, w + 12, 16, 8); c.fillStyle = mixCol(pal.arch, '#7FA97F', 0.35); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(-w / 2, -12, w, 3);
    c.restore();
  });
  const drawPalace = (c, cx, base, sc) => wrapDraw(cx, 1150, 120, x => {
    c.save(); c.translate(x, base); c.scale(sc, sc);
    // base wall
    c.fillStyle = wallCol; c.fillRect(-92, -40, 184, 40);
    c.fillStyle = wallLo; c.fillRect(-92, -40, 184, 4);
    for (let i = 0; i < 7; i++) { archPath(c, -78 + i * 24, -32, 14, 26); c.fillStyle = rgbaCol(goldHi, 0.55); c.fill(); }
    // central keep
    c.fillStyle = wallCol; c.fillRect(-44, -104, 88, 70);
    c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(-44, -104, 6, 70);
    // golden dome
    c.fillStyle = gold; c.beginPath(); c.ellipse(0, -104, 40, 34, 0, Math.PI, 0); c.fill();
    c.fillStyle = goldHi; c.beginPath(); c.ellipse(-12, -112, 16, 12, -0.4, Math.PI, 0); c.fill();
    c.fillStyle = gold; c.fillRect(-4, -146, 8, 22); c.beginPath(); c.arc(0, -150, 6, 0, TAU); c.fill();
    // side towers + spires
    for (const dx of [-74, 74]) {
      c.fillStyle = wallCol; c.fillRect(dx - 15, -120, 30, 84);
      c.fillStyle = wallLo; c.fillRect(dx - 15, -120, 5, 84);
      bgPoly(c, [[dx - 20, -120], [dx, -166], [dx + 20, -120]], gold, null);
      c.fillStyle = goldHi; bgPoly(c, [[dx - 20, -120], [dx, -166], [dx - 2, -120]], goldHi, null);
      c.strokeStyle = wallLo; c.lineWidth = 2.4; c.beginPath(); c.moveTo(dx, -166); c.lineTo(dx, -184); c.stroke();
      bgPoly(c, [[dx, -184], [dx + 20, -179], [dx, -172]], pal.danger, null);
      for (const wy of [-98, -72]) { archPath(c, dx - 6, wy, 12, 18); c.fillStyle = rgbaCol(win, 0.85); c.fill(); }
    }
    // glowing main window
    archPath(c, -12, -88, 24, 34); c.fillStyle = rgbaCol(win, 0.9); c.fill();
    c.restore();
  });
  const islandAt = (c, cx, top, w, h, sc, palaceSc) => wrapDraw(cx, 1150, w + 20, x => {
    drawIsland(c, x, top, w, h, sc || 1);
    if (palaceSc) drawPalace(c, x, top - 8, palaceSc);
  });
  return {
    sky(c, P) {
      c.fillStyle = vgrad(c, 0, 500, [[0, skyTop], [0.42, skyMid], [0.68, skyHor], [1, mixCol(skyHor, pal.arch, 0.45)]]);
      c.fillRect(0, 0, P, 500);
      if (dark) drawSkyStars(c, P, 80, '#FFF3D6', goldHi);
      // low golden sun
      drawSunGlow(c, P * 0.44, 300, 66, mixCol(pal.sun, '#FFE3A8', 0.45), dark ? '#FFB56B' : '#FFD98A', true);
      // sunset streak clouds
      for (const [cx, cy, w] of [[P * 0.14, 190, 180], [P * 0.66, 214, 220], [P * 0.92, 176, 140], [P * 0.34, 248, 150]]) {
        wrapDraw(cx, P, w / 2, x => {
          c.fillStyle = rgbaCol(cloudCol, dark ? 0.22 : 0.42); c.beginPath(); c.ellipse(x, cy, w / 2, 11, 0, 0, TAU); c.ellipse(x + w * 0.16, cy - 7, w * 0.26, 8, 0, 0, TAU); c.fill();
          c.fillStyle = rgbaCol(pal.archLine, dark ? 0.20 : 0.30); c.beginPath(); c.ellipse(x - w * 0.08, cy + 6, w * 0.4, 5, 0, 0, TAU); c.fill();
        });
      }
    },
    far(c, P) {
      // cloud sea banks
      for (let i = 0; i < 9; i++) {
        const x = (i + 0.5) * P / 9, s = 1.5 + hash(i * 3.7) * 0.9;
        wrapDraw(x, P, 110, xx => puffCloud(c, xx, 372 + (i % 3) * 16, s, cloudCol, cloudSh));
      }
      // distant floating islands
      for (const [cx, ty, w, h] of [[P * 0.16, 268, 86, 72], [P * 0.56, 246, 110, 96], [P * 0.86, 276, 74, 62]]) {
        wrapDraw(cx, P, w, x => {
          bgPoly(c, [[x - w / 2, ty], [x + w / 2, ty], [x + w * 0.26, ty + h * 0.45], [x, ty + h], [x - w * 0.3, ty + h * 0.42]], mixCol(rockCol, pal.bg, 0.3), null);
          c.fillStyle = mixCol(cloudCol, pal.arch, 0.3); c.fillRect(x - w / 2, ty - 6, w, 8);
          for (const dx of [-w * 0.2, 0, w * 0.18]) { c.fillStyle = mixCol(wallCol, pal.bg, 0.25); c.fillRect(x + dx - 5, ty - 26, 10, 22); bgPoly(c, [[x + dx - 8, ty - 26], [x + dx, ty - 44], [x + dx + 8, ty - 26]], gold, null); }
        });
      }
      // deep cloud layer
      c.fillStyle = rgbaCol(cloudCol, dark ? 0.35 : 0.75); c.beginPath(); c.moveTo(0, 500);
      for (let x = 0; x <= P; x += 30) c.lineTo(x, 402 + Math.sin(TAU * 3 * x / P + 0.5) * 12 + Math.sin(TAU * 7 * x / P) * 5);
      c.lineTo(P, 500); c.closePath(); c.fill();
      c.fillStyle = rgbaCol(cloudSh, 0.5); c.beginPath(); c.moveTo(0, 500);
      for (let x = 0; x <= P; x += 30) c.lineTo(x, 424 + Math.sin(TAU * 2 * x / P + 2) * 10);
      c.lineTo(P, 500); c.closePath(); c.fill();
    },
    mid(c, P) {
      const top = 392;
      // main citadel island with palace
      islandAt(c, P * 0.22, top, 260, 150, 1, 1.0);
      islandAt(c, P * 0.62, top - 16, 210, 120, 0.95, 0.82);
      islandAt(c, P * 0.90, top + 12, 150, 96, 0.85, 0.62);
      // arched bridge between islands
      wrapDraw(P * 0.43, P, 110, x => {
        c.strokeStyle = wallCol; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 72, top - 16); c.quadraticCurveTo(x, top - 56, x + 72, top - 34); c.stroke();
        c.strokeStyle = wallLo; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 72, top - 22); c.quadraticCurveTo(x, top - 62, x + 72, top - 40); c.stroke();
        c.strokeStyle = gold; c.lineWidth = 3;
        for (let k = 1; k <= 4; k++) { const kk = k / 5, bx = lerp(x - 72, x + 72, kk), by = top - 34 - Math.sin(kk * Math.PI) * 20; c.beginPath(); c.moveTo(bx, by); c.lineTo(bx, by + 16); c.stroke(); }
      });
      // waterfall pouring off island edges
      for (const [wx, wy, wl] of [[P * 0.10, top + 2, 160], [P * 0.72, top - 4, 150]]) wrapDraw(wx, P, 40, x => {
        c.fillStyle = rgbaCol(mixCol('#CFEFFF', pal.sun, 0.25), dark ? 0.4 : 0.65); c.fillRect(x - 8, wy, 16, wl);
        c.fillStyle = 'rgba(255,255,255,0.30)'; c.fillRect(x - 4, wy, 5, wl);
        c.fillStyle = rgbaCol(cloudCol, 0.6); c.beginPath(); c.ellipse(x, wy + wl, 24, 9, 0, 0, TAU); c.fill();
      });
      // garden trees on islands
      for (const [tx, ty, th] of [[P * 0.08, top - 4, 46], [P * 0.32, top - 4, 40], [P * 0.54, top - 18, 42], [P * 0.70, top - 18, 36], [P * 0.96, top + 8, 32]]) wrapDraw(tx, P, 40, x => drawLeafTree(c, x, ty, th, mixCol(pal.arch, '#79A97C', 0.42), mixCol(pal.archHi || '#FFE99B', '#A8D68A', 0.3), mixCol(pal.terrLo, '#4A3554', 0.4)));
      // pennant banners + golden halo ring behind citadel
      wrapDraw(P * 0.22, P, 140, x => {
        c.strokeStyle = rgbaCol(goldHi, 0.35); c.lineWidth = 6; c.beginPath(); c.arc(x, 300, 152, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
        c.strokeStyle = rgbaCol(goldHi, 0.20); c.lineWidth = 3; c.beginPath(); c.arc(x, 300, 168, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
      });
      // treasure / star sparkles baked
      for (let i = 0; i < 26; i++) { const x = hash(i * 3.3 + 1) * P, y = 120 + hash(i * 7.1) * 260; bgStar4(c, x, y, 3 + hash(i * 1.7) * 3.5, i % 3 === 0 ? '#FFFFFF' : goldHi, 0.35 + hash(i) * 0.35); }
    },
    near(c, P) {
      const base = 420;
      // foreground floating rock outcrops at corners
      for (const [px, dir] of [[0.02, 1], [0.98, -1]]) wrapDraw(P * px, P, 110, x => {
        c.save(); c.translate(x, base + 30); c.scale(dir, 1);
        bgPoly(c, [[-10, -60], [100, -72], [118, -30], [70, 30], [36, 60], [4, 28], [-18, -10]], rockCol, rockLo, 2.6);
        bgPoly(c, [[-10, -60], [100, -72], [104, -62], [0, -50]], mixCol(pal.arch, '#86B486', 0.4), null);
        // flowers & grass
        for (let k = 0; k < 5; k++) { const fx = 10 + k * 20, fy = -66 + (k % 2) * 8; c.strokeStyle = mixCol(pal.arch, '#6E9E72', 0.5); c.lineWidth = 2.4; c.beginPath(); c.moveTo(fx, fy + 10); c.quadraticCurveTo(fx + 3, fy, fx, fy - 8); c.stroke(); c.fillStyle = k % 2 ? '#FFD1DC' : goldHi; c.beginPath(); c.arc(fx, fy - 10, 3.4, 0, TAU); c.fill(); }
        c.restore();
      });
      // golden lamp posts
      for (const px of [0.16, 0.50, 0.84]) wrapDraw(P * px, P, 40, x => {
        c.strokeStyle = mixCol(pal.doorFrame, gold, 0.35); c.lineWidth = 5; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x, base + 4); c.lineTo(x, 286); c.stroke();
        c.fillStyle = gold; c.beginPath(); c.arc(x, 274, 11, 0, TAU); c.fill();
        c.fillStyle = goldHi; c.beginPath(); c.arc(x - 3, 271, 4.5, 0, TAU); c.fill();
        const g = c.createRadialGradient(x, 274, 2, x, 274, 52); g.addColorStop(0, rgbaCol(goldHi, 0.36)); g.addColorStop(1, rgbaCol(goldHi, 0)); c.fillStyle = g; c.beginPath(); c.arc(x, 274, 52, 0, TAU); c.fill();
      });
      // pennant strings across top
      for (const [y0, sag, n] of [[86, 30, 12], [104, 22, 10]]) {
        c.strokeStyle = rgbaCol(wallLo, 0.85); c.lineWidth = 2.4;
        c.beginPath(); c.moveTo(0, y0); c.quadraticCurveTo(P * 0.5, y0 + sag * 2, P, y0 + 4); c.stroke();
        for (let i = 0; i < n; i++) {
          const k = (i + 0.5) / n; const x = k * P, y = y0 + Math.sin(k * Math.PI) * sag * 2 - 2;
          bgPoly(c, [[x - 10, y], [x + 10, y], [x, y + 22]], [gold, goldHi, pal.danger, pal.doorGlow][i % 4], null);
        }
      }
      // floating golden crystals
      for (const [px, py, s] of [[0.30, 200, 12], [0.66, 160, 10], [0.76, 250, 9], [0.40, 130, 8]]) wrapDraw(P * px, P, 30, x => {
        bgPoly(c, [[x, py - s * 1.6], [x + s, py], [x, py + s * 1.6], [x - s, py]], gold, wallLo, 1.8);
        bgPoly(c, [[x, py - s * 1.6], [x, py + s * 1.6], [x - s, py]], goldHi, null);
        bgStar4(c, x + s * 1.6, py - s, 4, '#FFFFFF', 0.7);
      });
    },
  };
}
const WORLD_PAINTERS = [artWorld0, artWorld1, artWorld2, artWorld3, artWorld4];

// ---------- layer bake + cache ----------
const BG_LAYER_DEF = [
  { kind: 'sky', par: 0.05, period: 1400 },
  { kind: 'far', par: 0.12, period: 1400 },
  { kind: 'mid', par: 0.28, period: 1150 },
  { kind: 'near', par: 0.50, period: 950 },
];
const BG_CACHE = new Map();
const BG_CACHE_MAX = 2;
let bgSet = null, bgKey = '', bgBuf = null, bgBufW = 0, bgBufH = 0;
function bakeBgLayer(period, drawFn, S_) {
  const wpx = Math.max(4, Math.round(period * S_)), hpx = Math.max(4, Math.round(500 * S_));
  const cv = document.createElement('canvas'); cv.width = wpx; cv.height = hpx;
  const c = cv.getContext('2d');
  c.setTransform(S_, 0, 0, S_, 0, 0);
  drawFn(c, period, 500);
  return cv;
}
function getBgSet(world, palKey) {
  const key = world + '|' + palKey + '|' + W + 'x' + H;
  if (bgSet && bgKey === key) return bgSet;
  if (BG_CACHE.has(key)) { const v = BG_CACHE.get(key); BG_CACHE.delete(key); BG_CACHE.set(key, v); bgSet = v; bgKey = key; return v; }
  const pal = palOf(palKey);
  const art = WORLD_PAINTERS[world | 0](pal);
  const layers = BG_LAYER_DEF.map(L => ({ par: L.par, period: L.period, kind: L.kind, cv: bakeBgLayer(L.period, art[L.kind], scale) }));
  const set = { layers, world, palKey, key };
  BG_CACHE.set(key, set);
  while (BG_CACHE.size > BG_CACHE_MAX) { const first = BG_CACHE.keys().next().value; if (first === key) break; BG_CACHE.delete(first); }
  bgSet = set; bgKey = key;
  return set;
}
function drawBgLayers(c, set, camX, zoom) {
  if (!set) return;
  if (!bgBuf || bgBufW !== W || bgBufH !== H) { bgBuf = document.createElement('canvas'); bgBuf.width = W; bgBuf.height = H; bgBufW = W; bgBufH = H; }
  const bc = bgBuf.getContext('2d');
  const z = zoom || 1, bz = 1 + (z - 1) * 0.55;
  bc.setTransform(bz, 0, 0, bz, W * (1 - bz) / 2, H * (1 - bz) / 2);
  for (const L of set.layers) {
    const wCss = L.period * scale;
    const off = (((camX * L.par * scale) % wCss) + wCss) % wCss;
    for (let x = -off; x < W; x += wCss) bc.drawImage(L.cv, x, 0, wCss, H);
  }
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.drawImage(bgBuf, 0, 0, W, H);
}

// ---------- animated background layer (world particle weather / atmosphere) ----------
function drawBgAnim(c, st, pal, camX, t) {
  const world = worldOfStageId(st && st.id != null ? st.id : 0);
  const z = G.zoom || 1, bz = 1 + (z - 1) * 0.55;
  const off = camX * 0.45;
  const vw = viewW, P = 1400;
  c.save();
  c.setTransform(DPR * scale * bz, 0, 0, DPR * scale * bz, -off * scale * DPR * bz + W * DPR * (1 - bz) / 2, H * DPR * (1 - bz) / 2);
  const dark = lumOf(pal.bg) < 0.45;
  const vis = (lx) => lx > -90 && lx < vw + 90;
  const lpx = (base) => { const v = ((base - off) % P + P) % P; return v; };

  if (world === 0) {
    // drifting clouds
    for (let i = 0; i < 4; i++) {
      const lx = lpx(i * 370 + t * (10 + i * 3)); if (!vis(lx)) continue;
      puffCloud(c, off + lx, 92 + i * 26, 1.15 + (i % 2) * 0.4, 'rgba(255,250,238,0.72)', 'rgba(240,222,196,0.5)');
    }
    // sun rays pulse
    c.save(); c.globalAlpha = 0.08 + 0.04 * Math.sin(t * 0.9); c.fillStyle = '#FFF0C8';
    for (let i = 0; i < 5; i++) {
      const bx = ((P * 0.68 - off) % P + P) % P, a = 0.55 + i * 0.22 + Math.sin(t * 0.25 + i) * 0.04;
      c.beginPath(); c.moveTo(off + bx, 146); c.lineTo(off + bx + Math.cos(a) * 540, 146 + Math.sin(a) * 540); c.lineTo(off + bx + Math.cos(a + 0.07) * 540, 146 + Math.sin(a + 0.07) * 540); c.closePath(); c.fill();
    }
    c.restore();
    // golden dust motes
    for (let i = 0; i < 26; i++) {
      const lx = lpx(i * 137.5 + Math.sin(t * 0.4 + i) * 24 + t * 8); if (!vis(lx)) continue;
      const y = 110 + ((i * 53) % 270) + Math.sin(t * 0.8 + i * 1.7) * 14;
      c.globalAlpha = 0.20 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.6 + i * 2.1));
      c.fillStyle = i % 3 === 0 ? pal.accentHi : pal.accent; c.beginPath(); c.arc(off + lx, y, 1.8 + (i % 3) * 0.9, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // drifting petals
    for (let i = 0; i < 12; i++) {
      const ph = ((t * (0.08 + (i % 3) * 0.025) + i * 0.19) % 1);
      const lx = lpx(i * 230 + ph * 160 + Math.sin(ph * 12 + i) * 30); if (!vis(lx)) continue;
      const y = 80 + ph * 320 + Math.sin(t * 1.4 + i) * 12;
      c.save(); c.translate(off + lx, y); c.rotate(Math.sin(t * 2 + i) * 1.1 + i);
      c.globalAlpha = 0.66; c.fillStyle = i % 2 ? '#F6B7C4' : pal.accentHi; c.beginPath(); c.ellipse(0, 0, 6.5, 3, 0, 0, TAU); c.fill(); c.restore();
    }
    c.globalAlpha = 1;
    // birds
    c.strokeStyle = rgbaCol(pal.archLine, 0.7); c.lineWidth = 2.2; c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const lx = lpx(i * 300 + t * (22 + i * 6)); if (!vis(lx)) continue;
      const y = 118 + i * 24 + Math.sin(t * 2 + i) * 7;
      c.beginPath(); c.moveTo(off + lx - 9, y - 3); c.quadraticCurveTo(off + lx - 3, y - 6, off + lx, y); c.quadraticCurveTo(off + lx + 3, y - 6, off + lx + 9, y - 3); c.stroke();
    }
    c.globalAlpha = 1;
  } else if (world === 1) {
    // rain streaks
    c.lineCap = 'round';
    for (let i = 0; i < 64; i++) {
      const sp = 760 + (i % 5) * 130, lx = lpx(i * 173.7 + t * sp * 0.16); if (!vis(lx)) continue;
      const y = ((t * sp + i * 91) % 560) - 40, len = 16 + (i % 4) * 7;
      c.strokeStyle = rgbaCol('#BFD8FF', 0.16 + (i % 3) * 0.06); c.lineWidth = 1.6 + (i % 2) * 0.8;
      c.beginPath(); c.moveTo(off + lx, y); c.lineTo(off + lx - len * 0.22, y + len); c.stroke();
    }
    // neon sign flicker pulses
    for (const [bx, col] of [[P * 0.085, pal.accent], [P * 0.52, pal.danger], [P * 0.70, pal.accentHi], [P * 0.66, pal.accent]]) {
      const lx = lpx(bx); if (!vis(lx)) continue;
      const pul = Math.abs(Math.sin(t * 1.9 + bx));
      c.globalAlpha = 0.5 + 0.5 * pul;
      c.drawImage(glowSprite(col, 0.22), off + lx - 130, 70, 260, 260);
      c.globalAlpha = 1;
    }
    // rising embers
    for (let i = 0; i < 18; i++) {
      const ph = ((t * (0.16 + (i % 4) * 0.04) + i * 0.17) % 1);
      const lx = lpx(i * 163 + Math.sin(ph * 9 + i * 1.3) * 26); if (!vis(lx)) continue;
      const y = 424 - ph * 340;
      c.globalAlpha = Math.max(0, (1 - ph) * (0.5 + 0.35 * Math.sin(t * 8 + i * 2)));
      c.fillStyle = i % 3 === 0 ? pal.accentHi : (i % 3 === 1 ? pal.accent : pal.danger);
      c.beginPath(); c.arc(off + lx, y, 1.8 + (i % 3) * 0.7, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // drifting fog band
    for (let i = 0; i < 3; i++) {
      const lx = lpx(i * 480 + t * 16); if (!vis(lx) && !vis(lx - 200)) continue;
      c.fillStyle = rgbaCol(pal.bg, 0.10); c.beginPath(); c.ellipse(off + lx, 372 + i * 10, 200, 16, 0, 0, TAU); c.fill();
    }
  } else if (world === 2) {
    // aurora shimmer bands
    for (let b = 0; b < 2; b++) {
      c.save(); c.globalAlpha = (dark ? 0.10 : 0.06) + 0.03 * Math.sin(t * 0.7 + b);
      c.fillStyle = b ? '#7CA8FF' : '#6FE3C1';
      const baseY = 112 + b * 30 + Math.sin(t * 0.3 + b) * 8;
      c.beginPath();
      for (let x = -80; x <= vw + 80; x += 24) c.lineTo(off + x, baseY + Math.sin(x * 0.011 + t * 0.5 + b * 2) * 22);
      for (let x = vw + 80; x >= -80; x -= 24) c.lineTo(off + x, baseY + 36 + Math.sin(x * 0.011 + t * 0.5 + b * 2 + 0.6) * 22);
      c.closePath(); c.fill(); c.restore();
    }
    // snowflakes (3 layers)
    for (let i = 0; i < 78; i++) {
      const sp = 46 + (i % 6) * 11, ph = ((t * sp / 480 + i * 0.137) % 1);
      const lx = lpx(i * 173.1 + t * (i % 2 ? 14 : -10) + Math.sin(t * 1.2 + i * 1.7) * 19); if (!vis(lx)) continue;
      const y = 70 + ph * 440;
      const big = i % 11 === 0;
      c.globalAlpha = big ? 0.26 : (0.45 + (i % 4) * 0.12);
      c.fillStyle = big ? '#FFFFFF' : pal.sun;
      c.beginPath(); c.arc(off + lx, y, big ? 5.6 : 1.3 + (i % 3) * 0.8, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // ice crystal sparkles
    for (let i = 0; i < 18; i++) {
      const lx = lpx(i * 149 + 30); if (!vis(lx)) continue;
      const y = 110 + ((i * 83) % 270), a = Math.max(0, Math.sin(t * 2.2 + i * 1.7));
      if (a > 0.06) bgStar4(c, off + lx, y, 3.5 + (i % 3) * 2, i % 2 ? pal.accentHi : '#FFFFFF', a * 0.85);
    }
    // low mist wisps
    for (let i = 0; i < 4; i++) {
      const lx = lpx(i * 420 + t * 12); if (!vis(lx) && !vis(lx - 190)) continue;
      c.fillStyle = rgbaCol('#FFFFFF', dark ? 0.05 : 0.12); c.beginPath(); c.ellipse(off + lx, 372 + i * 8, 180, 13, 0, 0, TAU); c.fill();
    }
  } else if (world === 3) {
    // scanline sweep
    const sy = 70 + ((t * 80) % 360);
    c.fillStyle = '#FFFFFF'; c.globalAlpha = 0.045; c.fillRect(off - 60, sy, vw + 120, 14); c.globalAlpha = 1;
    // emergency beacon sweeps
    for (const [bx, col] of [[P * 0.14, pal.danger], [P * 0.88, pal.accent]]) {
      const lx = lpx(bx); if (!vis(lx)) continue;
      const pul = 0.5 + 0.5 * Math.sin(t * 3.1 + bx);
      c.globalAlpha = 0.35 + 0.65 * pul;
      c.drawImage(glowSprite(col, 0.16), off + lx - 150, -32, 300, 300);
      c.globalAlpha = 1;
    }
    // electric sparks near equipment
    for (let i = 0; i < 9; i++) {
      const seed = Math.floor(t * 6) + i * 17;
      if (hash(seed * 1.3) < 0.62) continue;
      const lx = lpx(i * 157 + Math.floor(t * 2) * 40); if (!vis(lx)) continue;
      const y = 150 + hash(i * 5.1) * 220;
      c.strokeStyle = i % 2 ? rgbaCol('#FFE08A', 0.85) : rgbaCol('#7FE7FF', 0.8); c.lineWidth = 1.8; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(off + lx - 8, y + 5); c.lineTo(off + lx - 2, y); c.lineTo(off + lx + 2, y + 6); c.lineTo(off + lx + 9, y - 4); c.stroke();
    }
    // floating dust motes
    for (let i = 0; i < 18; i++) {
      const lx = lpx(i * 163 + Math.sin(t * 0.5 + i) * 30 + t * 5); if (!vis(lx)) continue;
      const y = 120 + ((i * 61) % 250) + Math.sin(t * 0.9 + i * 1.3) * 12;
      c.globalAlpha = 0.14 + 0.18 * (0.5 + 0.5 * Math.sin(t * 1.4 + i * 2.2));
      c.fillStyle = i % 3 === 0 ? pal.accentHi : pal.archLine; c.beginPath(); c.arc(off + lx, y, 1.6 + (i % 3) * 0.6, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // glitch bars (subtle)
    for (let i = 0; i < 3; i++) {
      const seed = Math.floor(t * 5) + i * 13;
      if (hash(seed * 1.7) < 0.7) continue;
      const lx = lpx(hash(seed * 2.3) * P), y = 100 + hash(seed * 3.1) * 260;
      if (!vis(lx)) continue;
      c.fillStyle = rgbaCol(i % 2 ? pal.danger : pal.accentHi, 0.16); c.fillRect(off + lx, y, 40 + hash(seed * 4.4) * 90, 2 + hash(seed * 5.5) * 3);
    }
    // steam puffs from vent
    for (const vx of [P * 0.36, P * 0.74]) {
      const lx = lpx(vx); if (!vis(lx)) continue;
      for (let k = 0; k < 3; k++) {
        const ph = ((t * 0.35 + k * 0.33) % 1);
        c.globalAlpha = (1 - ph) * 0.22; c.fillStyle = '#FFFFFF';
        c.beginPath(); c.arc(off + lx + Math.sin(ph * 5 + k) * 12, 300 - ph * 90, 8 + ph * 16, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
  } else {
    // golden dust motes
    for (let i = 0; i < 34; i++) {
      const lx = lpx(i * 157 + Math.sin(t * 0.4 + i) * 34 + t * 6); if (!vis(lx)) continue;
      const y = 100 + ((i * 61) % 300) + Math.sin(t * 1.1 + i * 1.9) * 14;
      const a = 0.20 + 0.55 * Math.abs(Math.sin(t * 1.7 + i * 2.2));
      c.globalAlpha = a; c.fillStyle = i % 3 === 0 ? '#FFFFFF' : (i % 3 === 1 ? pal.accentHi : pal.accent);
      c.beginPath(); c.arc(off + lx, y, 1.4 + (i % 3) * 0.9, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // shooting stars
    for (let i = 0; i < 2; i++) {
      const cyc = (t * 0.2 + i * 0.5) % 1; if (cyc > 0.2) continue;
      const k = cyc / 0.2, lx = lpx(P * (0.2 + i * 0.4) + k * 260); if (!vis(lx)) continue;
      const y = 80 + i * 44 + k * 105;
      c.globalAlpha = (1 - k) * 0.9; c.strokeStyle = pal.accentHi; c.lineWidth = 2.8; c.lineCap = 'round';
      c.beginPath(); c.moveTo(off + lx, y); c.lineTo(off + lx - 48, y - 20); c.stroke();
      bgStar4(c, off + lx, y, 5, '#FFFFFF', (1 - k) * 0.9);
    }
    c.globalAlpha = 1;
    // drifting cloud wisps
    for (let i = 0; i < 3; i++) {
      const lx = lpx(i * 470 + t * 18); if (!vis(lx) && !vis(lx - 200)) continue;
      c.fillStyle = rgbaCol('#FFFFFF', dark ? 0.05 : 0.13); c.beginPath(); c.ellipse(off + lx, 340 + i * 16, 190, 15, 0, 0, TAU); c.fill();
    }
    // distant fireworks bursts
    const fw = t % 3.4;
    if (fw < 0.9) {
      const k = fw / 0.9, fseed = Math.floor(t / 3.4) * 7.3;
      const bx = ((hash(fseed) * P - off) % P + P) % P, by = 130 + hash(fseed * 2.1) * 120;
      const col = [pal.accentHi, '#FF8FA3', '#9BD8FF', pal.accent][Math.floor(t / 3.4) % 4];
      c.globalAlpha = (1 - k) * 0.8;
      c.strokeStyle = col; c.lineWidth = 2.4; c.beginPath(); c.arc(off + bx, by, 10 + k * 54, 0, TAU); c.stroke();
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU, r = 8 + k * 64;
        c.fillStyle = col; c.beginPath(); c.arc(off + bx + Math.cos(a) * r, by + Math.sin(a) * r + k * k * 26, 2.6 * (1 - k * 0.5), 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
    }
    // drifting petals
    for (let i = 0; i < 8; i++) {
      const ph = ((t * 0.07 + i * 0.13) % 1), lx = lpx(i * 220 + ph * 120 + Math.sin(ph * 10 + i) * 26); if (!vis(lx)) continue;
      c.save(); c.translate(off + lx, 90 + ph * 310); c.rotate(Math.sin(t * 1.8 + i) * 1 + i);
      c.globalAlpha = 0.55; c.fillStyle = i % 2 ? '#FFC9A8' : pal.accentHi; c.beginPath(); c.ellipse(0, 0, 6, 2.8, 0, 0, TAU); c.fill(); c.restore();
    }
    c.globalAlpha = 1;
  }
  c.restore();
}
let bgWW = 1400;


// ---------- bake: terrain ----------
function bakeStage() {
  const st = G.st; if (!st) return;
  const pal = G.pal;
  getBgSet(worldOfStageId(st.id), st.pal);

  terrW = st.width + 120; terrH = 560;
  terrC = document.createElement('canvas');
  terrC.width = Math.max(2, Math.ceil(terrW * S)); terrC.height = Math.max(2, Math.ceil(terrH * S));
  const c = terrC.getContext('2d');
  c.setTransform(S, 0, 0, S, 60 * S, 0); // world x=-60 → 0 ; world y=0 → 0
  // void shading behind floor gaps (pits)
  {
    const iv = [];
    for (const s of st.solids) if (s.style === 'ground') iv.push([s.x, s.x + s.w]);
    iv.sort((a, b) => a[0] - b[0]);
    let cur = 0; const pit = [];
    for (const seg of iv) { if (seg[0] > cur + 0.5) pit.push([cur, Math.min(seg[0], st.width)]); if (seg[1] > cur) cur = seg[1]; }
    if (cur < st.width - 0.5) pit.push([cur, st.width]);
    if (pit.length) {
      const grd = c.createLinearGradient(0, FY, 0, 560);
      grd.addColorStop(0, 'rgba(0,0,0,0.10)'); grd.addColorStop(0.35, 'rgba(0,0,0,0.30)'); grd.addColorStop(1, 'rgba(0,0,0,0.50)');
      c.fillStyle = grd;
      for (const seg of pit) if (seg[1] > seg[0]) c.fillRect(seg[0], FY, seg[1] - seg[0], 560 - FY);
    }
  }
  // solids
  for (const s of st.solids) {
    drawSolid(c, s, pal, { rivets: s.style === 'platform' || s.style === 'block' });
  }
  // static spikes
  for (const sp of st.spikes) drawSpikeStrip(c, sp.x, sp.y, sp.w, sp.h, sp.dir, pal, {});
  // signs
  for (const sgn of st.signs) drawSignBaked(c, sgn, pal);
  // stage 3 gravity markers (baked deco)
  if (st.id === 2) {
    c.save();
    c.fillStyle = pal.accent; c.strokeStyle = pal.terrInk; c.lineWidth = 2.2;
    // down arrow at shaft
    c.beginPath(); c.moveTo(535, 250); c.lineTo(553, 250); c.lineTo(553, 272); c.lineTo(565, 272); c.lineTo(544, 296); c.lineTo(523, 272); c.lineTo(535, 272); c.closePath(); c.fill(); c.stroke();
    // up arrow at end
    c.beginPath(); c.moveTo(1722, 330); c.lineTo(1740, 330); c.lineTo(1740, 308); c.lineTo(1752, 308); c.lineTo(1731, 284); c.lineTo(1710, 308); c.lineTo(1722, 308); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }
  // final stage: golden throne behind the true final door
  if (st.id === 29) {
    const tx = 5060, ty = FY;
    c.save();
    // dais steps
    for (let i = 0; i < 3; i++) {
      c.fillStyle = i % 2 ? '#FFE08A' : '#F2C14E'; c.fillRect(tx - 96 + i * 20, ty - (i + 1) * 12, 192 - i * 40, 12);
      c.strokeStyle = '#170A11'; c.lineWidth = 2; c.strokeRect(tx - 96 + i * 20, ty - (i + 1) * 12, 192 - i * 40, 12);
    }
    // back halo
    const gr = c.createRadialGradient(tx, ty - 150, 8, tx, ty - 150, 130);
    gr.addColorStop(0, 'rgba(255,212,71,0.45)'); gr.addColorStop(1, 'rgba(255,212,71,0)');
    c.fillStyle = gr; c.beginPath(); c.arc(tx, ty - 150, 130, 0, TAU); c.fill();
    // throne back + arms
    archPath(c, tx - 52, ty - 208, 104, 172); c.fillStyle = '#F2C14E'; c.fill(); c.strokeStyle = '#170A11'; c.lineWidth = 3.4; c.stroke();
    archPath(c, tx - 36, ty - 190, 72, 150); c.fillStyle = '#7A1F2E'; c.fill();
    c.fillStyle = '#FFE08A'; c.fillRect(tx - 66, ty - 96, 22, 60); c.fillRect(tx + 44, ty - 96, 22, 60);
    c.strokeStyle = '#170A11'; c.lineWidth = 2.6; c.strokeRect(tx - 66, ty - 96, 22, 60); c.strokeRect(tx + 44, ty - 96, 22, 60);
    c.fillStyle = '#FFD447'; c.beginPath(); c.arc(tx, ty - 214, 10, 0, TAU); c.fill(); c.strokeStyle = '#170A11'; c.lineWidth = 2.4; c.stroke();
    // side banners
    for (const bx of [tx - 140, tx + 140]) {
      c.strokeStyle = '#A87D1E'; c.lineWidth = 4; c.beginPath(); c.moveTo(bx, ty); c.lineTo(bx, ty - 180); c.stroke();
      bgPoly(c, [[bx, ty - 178], [bx + 34, ty - 168], [bx, ty - 132]], '#FF5A4A', '#170A11', 2.4);
    }
    c.restore();
  }
  sceneDirty = false;
}

// ---------- bake: title scene ----------
function bakeTitleScene() {
  const pal = PAL.cream;
  titleExtra = Math.min(300, viewW * 0.3);
  bgSet = null; bgKey = '';
  const tw = viewW + 120;
  titleSceneC = document.createElement('canvas');
  titleSceneC.width = Math.max(2, Math.ceil(tw * S)); titleSceneC.height = Math.max(2, Math.ceil(560 * S));
  const c = titleSceneC.getContext('2d');
  c.setTransform(S, 0, 0, S, 60 * S, 0);
  // ground band + ceiling band
  drawSolid(c, { x: -60, y: FY, w: tw, h: 200, style: 'ground' }, pal, {});
  drawSolid(c, { x: -60, y: 0, w: tw, h: CY, style: 'ceil' }, pal, {});
  // decorative blocks
  drawSolid(c, { x: viewW * 0.05, y: FY - 54, w: 96, h: 54, style: 'block' }, pal, { rivets: true });
  drawSolid(c, { x: viewW * 0.87, y: FY - 90, w: 90, h: 90, style: 'block' }, pal, { rivets: true });
  // sign
  drawSignBaked(c, { x: viewW * 0.185, text: '시작', surfaceY: FY }, pal);
  drawSignBaked(c, { x: viewW * 0.715, text: '진짜 끝', surfaceY: FY }, pal);
}

// ---------- dynamic entity drawing ----------
function drawCrumble(c, e, pal, t) {
  if (e.state === 'fall') {
    c.save();
    c.translate(e.x + e.w / 2, e.y + e.h / 2); c.rotate(e.rot || 0);
    const g = 0.35 + clamp(1 - (e.y - FY) / 260, 0, 1) * 0.65;
    c.globalAlpha = g;
    drawSlabAt(c, -e.w / 2, -e.h / 2, e.w, e.h, pal, false);
    c.restore();
    return;
  }
  let ox = 0, oy = 0;
  if (e.state === 'shake') { ox = Math.sin(t * 62 + e.x) * 1.8; oy = Math.cos(t * 54 + e.x) * 1.0; }
  c.save(); c.translate(ox, oy);
  drawSlabAt(c, e.x, e.y, e.w, e.h, pal, e.state === 'shake');
  c.restore();
}
function drawSlabAt(c, x, y, w, h, pal, cracked) {
  c.fillStyle = pal.shadow; c.fillRect(x + 5, y + 7, w, h);
  c.fillStyle = pal.terr; c.fillRect(x, y, w, h);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = pal.terrHi; c.fillRect(x, y, w, 4);
  c.fillStyle = '#ffffff'; c.globalAlpha = 0.22; c.fillRect(x, y, w, 1.6); c.globalAlpha = 1;
  c.fillStyle = pal.terrLo; c.globalAlpha = 0.26; c.fillRect(x, y + 4, w, 3); c.globalAlpha = 1;
  c.fillStyle = pal.terrLo; c.globalAlpha = 0.7; c.fillRect(x, y + h - 4, w, 4); c.globalAlpha = 1;
  drawTerrainPattern(c, x, y, w, h, pal);
  if (w > 34) {
    c.fillStyle = pal.terrInk; c.globalAlpha = 0.5;
    c.beginPath(); c.arc(x + 8, y + h / 2, 1.8, 0, TAU); c.arc(x + w - 8, y + h / 2, 1.8, 0, TAU); c.fill(); c.globalAlpha = 1;
    c.fillStyle = '#ffffff'; c.globalAlpha = 0.35;
    c.beginPath(); c.arc(x + 7.4, y + h / 2 - 0.6, 0.7, 0, TAU); c.arc(x + w - 8.6, y + h / 2 - 0.6, 0.7, 0, TAU); c.fill(); c.globalAlpha = 1;
  }
  c.restore();
  c.strokeStyle = pal.terrInk; c.lineWidth = 2.6; c.lineJoin = 'round'; c.strokeRect(x + 1.3, y + 1.3, w - 2.6, h - 2.6);
  c.strokeStyle = '#ffffff'; c.globalAlpha = 0.4; c.lineWidth = 2; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x + 5, y + 6.4); c.lineTo(x + Math.min(14, w - 5), y + 6.4); c.stroke(); c.globalAlpha = 1;
  if (cracked) {
    c.strokeStyle = pal.terrInk; c.lineWidth = 2.2; c.lineCap = 'round';
    let mx = x + w * 0.30, my = y + 2;
    c.beginPath(); c.moveTo(mx, my);
    let k = 0; while (my < y + h - 3) { k++; mx += (k % 2 ? 1 : -1) * 7; my += (h - 4) / 4; c.lineTo(mx, my); }
    c.stroke();
    mx = x + w * 0.68; my = y + 2; c.beginPath(); c.moveTo(mx, my);
    k = 0; while (my < y + h - 3) { k++; mx += (k % 2 ? -1 : 1) * 6; my += (h - 4) / 3; c.lineTo(mx, my); }
    c.stroke();
  }
}

function drawTrapdoor(c, e, pal, t) {
  if (e.state === 'open') return;
  const ox = e.state === 'crack' ? Math.sin(t * 70) * 2 : 0;
  c.save(); c.translate(ox, 0);
  drawSlabAt(c, e.x, e.y, e.w, e.h, pal, e.state === 'crack');
  // center seam hint
  c.strokeStyle = pal.terrInk; c.globalAlpha = 0.35; c.lineWidth = 2; c.setLineDash([4, 5]);
  c.beginPath(); c.moveTo(e.x + e.w / 2, e.y + 2); c.lineTo(e.x + e.w / 2, e.y + e.h - 2); c.stroke();
  c.setLineDash([]); c.globalAlpha = 1;
  c.restore();
}
function drawPress(c, e, pal, t) {
  const hx = e.x - 42, hy = e.headTop;
  const warn = e.state === 'warn';
  const ox = warn ? Math.sin(t * 75) * 2.2 : 0;
  // 착탄 지점 예고: 0.35초 전부터 바닥에 붉은 점멸 밴드 + 펄스 링
  if (warn) {
    const k = 0.5 + 0.5 * Math.sin(t * 32);
    c.save();
    c.globalAlpha = 0.30 + 0.45 * k; c.fillStyle = pal.danger;
    c.beginPath(); c.ellipse(e.x, FY + 4, 46, 8, 0, 0, TAU); c.fill();
    c.globalAlpha = 0.9; c.strokeStyle = pal.dangerHi; c.lineWidth = 2.6; c.setLineDash([7, 6]); c.lineDashOffset = -t * 44;
    c.beginPath(); c.moveTo(e.x - 42, FY - 4); c.lineTo(e.x + 42, FY - 4); c.stroke(); c.setLineDash([]);
    c.globalAlpha = 0.5; c.strokeStyle = pal.danger; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(e.x, hy + 96); c.lineTo(e.x, FY - 10); c.stroke();
    c.globalAlpha = 1; c.restore();
  }
  // housing at ceiling
  rr(c, e.x - 27, CY, 54, 26, 5); c.fillStyle = pal.metalLo; c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2.6; c.stroke();
  c.fillStyle = pal.ink; c.beginPath(); c.arc(e.x - 19, CY + 13, 2.4, 0, TAU); c.arc(e.x + 19, CY + 13, 2.4, 0, TAU); c.fill();
  // lamp
  const lampOn = warn && (Math.sin(t * 24) > 0);
  c.fillStyle = lampOn ? pal.danger : pal.terrLo; c.beginPath(); c.arc(e.x, CY + 13, 4.5, 0, TAU); c.fill();
  c.strokeStyle = pal.ink; c.lineWidth = 1.8; c.stroke();
  // rod
  c.fillStyle = pal.metal; c.fillRect(e.x - 9 + ox, CY + 26, 18, Math.max(0, hy - (CY + 26)));
  c.strokeStyle = pal.ink; c.lineWidth = 2.2; c.strokeRect(e.x - 9 + ox, CY + 26, 18, Math.max(0, hy - (CY + 26)));
  c.fillStyle = pal.metalLo; c.fillRect(e.x - 2 + ox, CY + 26, 4, Math.max(0, hy - (CY + 26)));
  // head
  c.save(); c.translate(ox, 0);
  rr(c, hx, hy, 84, 84, 7);
  c.fillStyle = pal.shadow; c.save(); c.translate(5, 6); c.fill(); c.restore();
  c.fillStyle = pal.metal; c.fill();
  c.save(); rr(c, hx, hy, 84, 84, 7); c.clip();
  // warning stripes bottom band
  c.fillStyle = pal.accent; c.fillRect(hx, hy + 58, 84, 26);
  c.fillStyle = pal.ink;
  for (let i = -2; i < 8; i++) { c.beginPath(); c.moveTo(hx + i * 20, hy + 84); c.lineTo(hx + i * 20 + 12, hy + 84); c.lineTo(hx + i * 20 + 12 + 26, hy + 58); c.lineTo(hx + i * 20 + 26, hy + 58); c.closePath(); c.fill(); }
  // top highlight
  c.fillStyle = '#ffffff'; c.globalAlpha = 0.55; c.fillRect(hx, hy, 84, 5); c.globalAlpha = 1;
  c.restore();
  c.strokeStyle = pal.ink; c.lineWidth = 3; c.lineJoin = 'round'; rr(c, hx, hy, 84, 84, 7); c.stroke();
  // soft inner shading (bevel / depth)
  c.save(); rr(c, hx, hy, 84, 84, 7); c.clip();
  c.fillStyle = '#000000'; c.globalAlpha = 0.12; c.fillRect(hx, hy, 84, 7); c.fillRect(hx, hy + 50, 84, 34);
  c.fillStyle = pal.terrInk; c.globalAlpha = 0.10; c.fillRect(hx, hy, 6, 84); c.fillRect(hx + 78, hy, 6, 84);
  c.fillStyle = '#ffffff'; c.globalAlpha = 0.20; c.fillRect(hx + 6, hy + 8, 72, 3);
  c.restore();
  // bolts
  for (const [bx, by] of [[hx + 11, hy + 11], [hx + 73, hy + 11], [hx + 11, hy + 73], [hx + 73, hy + 73]]) {
    c.fillStyle = pal.metalLo; c.beginPath(); c.arc(bx, by, 3.6, 0, TAU); c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 1.8; c.stroke();
  }
  c.restore();
}
function drawBelt(c, e, pal, t) {
  const w = e.x1 - e.x0;
  c.save();
  rr(c, e.x0, FY - 11, w, 11, 4); c.fillStyle = pal.belt; c.fill();
  c.strokeStyle = pal.ink; c.lineWidth = 2.4; c.stroke();
  c.save(); rr(c, e.x0, FY - 11, w, 11, 4); c.clip();
  c.strokeStyle = pal.beltArrow; c.lineWidth = 3; c.lineCap = 'round'; c.lineJoin = 'round';
  const off = ((t * e.dir * e.speed * 1.0) % 44 + 44) % 44;
  for (let x = e.x0 - 44 + (e.dir > 0 ? off : 44 - off); x < e.x1 + 22; x += 44) {
    if (e.dir > 0) { c.beginPath(); c.moveTo(x, FY - 8.5); c.lineTo(x + 8, FY - 5.5); c.lineTo(x, FY - 2.5); c.stroke(); }
    else { c.beginPath(); c.moveTo(x + 10, FY - 8.5); c.lineTo(x + 2, FY - 5.5); c.lineTo(x + 10, FY - 2.5); c.stroke(); }
  }
  c.restore();
  if (e.flash > 0) {
    rr(c, e.x0, FY - 11, w, 11, 4); c.strokeStyle = pal.accentHi; c.globalAlpha = clamp(e.flash * 3, 0, 1); c.lineWidth = 3.5; c.stroke(); c.globalAlpha = 1;
  }
  c.restore();
}
function drawStopSpike(c, e, pal, t) {
  const ox = e.state === 'warn' ? Math.sin(t * 70) * 2.2 : 0;
  c.save(); c.translate(ox, 0);
  // 경고 0.14초: 낙하 방향 화살표가 점멸
  if (e.state === 'warn') {
    const pu = 0.5 + 0.5 * Math.sin(t * 38);
    c.save(); c.globalAlpha = 0.4 + 0.5 * pu; c.fillStyle = pal.danger;
    for (let i = 0; i < 3; i++) {
      const ax = e.x + e.w * (0.25 + i * 0.25);
      c.beginPath(); c.moveTo(ax - 8, e.y + 2); c.lineTo(ax + 8, e.y + 2); c.lineTo(ax, e.y + 15); c.closePath(); c.fill();
    }
    c.restore();
  }
  // rail plate
  rr(c, e.x - 4, e.y, e.w + 8, 20, 4); c.fillStyle = pal.metalLo; c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2.6; c.stroke();
  c.fillStyle = pal.ink; c.beginPath(); c.arc(e.x + 8, e.y + 10, 2.4, 0, TAU); c.arc(e.x + e.w - 8, e.y + 10, 2.4, 0, TAU); c.fill();
  drawSpikeStrip(c, e.x, e.y + 18, e.w, 28, 'down', pal, { ghost: false });
  if (e.state === 'fall') {
    c.strokeStyle = pal.ink; c.globalAlpha = 0.35; c.lineWidth = 2.5; c.lineCap = 'round';
    for (let i = 0; i < 4; i++) { const lx = e.x + 12 + i * 22; c.beginPath(); c.moveTo(lx, e.y - 14); c.lineTo(lx, e.y - 2); c.stroke(); }
    c.globalAlpha = 1;
  }
  c.restore();
}
function drawSlideSpike(c, e, pal, t) {
  const x = e.x - e.w / 2, y = e.y;
  const chasing = !G.p.dead && !G.p.onGround;
  if (chasing) {
    c.strokeStyle = pal.ink; c.globalAlpha = 0.3; c.lineWidth = 2.5; c.lineCap = 'round';
    for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x + 16 + i * 20, y - 12 - (i % 2) * 5); c.lineTo(x + 16 + i * 20, y - 1); c.stroke(); }
    c.globalAlpha = 1;
  }
  rr(c, x, y, e.w, 20, 5); c.fillStyle = pal.terr; c.fill();
  c.save(); rr(c, x, y, e.w, 20, 5); c.clip(); c.fillStyle = pal.terrHi; c.fillRect(x, y, e.w, 4); c.restore();
  c.strokeStyle = pal.ink; c.lineWidth = 2.6; c.stroke();
  // eyes
  const ex1 = e.x - 11, ex2 = e.x + 11, ey = y + 11;
  c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex1, ey, 5.4, 5.4, 0, 0, TAU); c.ellipse(ex2, ey, 5.4, 5.4, 0, 0, TAU); c.fill();
  c.fillStyle = pal.ink; c.beginPath(); c.arc(ex1 + 1.4, ey + 1.2, 2.2, 0, TAU); c.arc(ex2 + 1.4, ey + 1.2, 2.2, 0, TAU); c.fill();
  drawSpikeStrip(c, x + 1, y + 19, e.w - 2, 27, 'down', pal, {});
}
function drawPopBlock(c, e, pal) {
  if (e.prog <= 0.01) return;
  const h = e.h * e.prog, y = FY - h;
  // slot
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(e.x - 4, FY, e.w + 8, 5);
  c.save(); c.beginPath(); c.rect(e.x, y, e.w, h + 2); c.clip();
  const s = { x: e.x, y: y, w: e.w, h: h, style: 'block' };
  drawSolid(c, s, pal, { rivets: e.prog >= 0.99 });
  c.restore();
}
function drawSpring(c, e, pal) {
  const comp = e.compress;
  const x = e.x, w = e.w, topY = e.y + comp * 7;
  // base plate
  rr(c, x + 2, e.y + 11, w - 4, 7, 3); c.fillStyle = pal.ink; c.fill();
  // coil
  c.strokeStyle = pal.metalLo; c.lineWidth = 3.4; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath();
  const zTop = topY + 9, zBot = e.y + 13;
  for (let i = 0; i <= 4; i++) { const yy = lerp(zBot, zTop, i / 4); const xx = x + w / 2 + (i % 2 ? -1 : 1) * (w * 0.30); if (i === 0) c.moveTo(x + w / 2, yy); else c.lineTo(xx, yy); }
  c.stroke();
  c.strokeStyle = pal.ink; c.lineWidth = 1.4; c.stroke();
  // pad
  rr(c, x, topY, w, 9, 4); c.fillStyle = pal.accent; c.fill();
  c.save(); rr(c, x, topY, w, 9, 4); c.clip(); c.fillStyle = pal.accentHi; c.fillRect(x, topY, w, 3);
  c.fillStyle = pal.accentLo; c.globalAlpha = 0.55; c.fillRect(x, topY + 6, w, 3); c.globalAlpha = 1; c.restore();
  c.strokeStyle = pal.ink; c.lineWidth = 2.6; c.stroke();
  // inner shade on the base plate
  c.fillStyle = '#ffffff'; c.globalAlpha = 0.22; c.fillRect(x + 5, e.y + 12, w - 10, 1.6); c.globalAlpha = 1;
}
function drawSeesaw(c, e, pal) {
  // pedestal
  c.fillStyle = pal.terrLo; c.strokeStyle = pal.ink; c.lineWidth = 2.6;
  c.fillRect(e.px - 9, e.py + 4, 18, 130); c.strokeRect(e.px - 9, e.py + 4, 18, 130);
  c.beginPath(); c.moveTo(e.px - 18, e.py + 10); c.lineTo(e.px + 18, e.py + 10); c.lineTo(e.px + 11, e.py - 6); c.lineTo(e.px - 11, e.py - 6); c.closePath(); c.fillStyle = pal.terr; c.fill(); c.stroke();
  // plank
  c.save(); c.translate(e.px, e.py); c.rotate(e.th);
  c.fillStyle = pal.shadow; c.fillRect(-e.half + 4, -9 + 7, e.half * 2, 18);
  rr(c, -e.half, -9, e.half * 2, 18, 5); c.fillStyle = pal.terr; c.fill();
  c.save(); rr(c, -e.half, -9, e.half * 2, 18, 5); c.clip();
  c.fillStyle = pal.terrHi; c.fillRect(-e.half, -9, e.half * 2, 4);
  drawTerrainPattern(c, -e.half, -9, e.half * 2, 18, pal);
  c.restore();
  c.strokeStyle = pal.ink; c.lineWidth = 2.8; c.stroke();
  c.fillStyle = pal.metal; c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2.2; c.stroke();
  for (const sx of [-e.half + 12, e.half - 12]) { c.fillStyle = pal.metalLo; c.beginPath(); c.arc(sx, 0, 3, 0, TAU); c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 1.7; c.stroke(); }
  c.restore();
}
function drawFakeFlag(c, e, pal, t) {
  const x = e.x, by = e.baseY;
  // shadow
  c.fillStyle = pal.shadow; c.beginPath(); c.ellipse(x, by + 2, 18, 4, 0, 0, TAU); c.fill();
  // pole
  c.fillStyle = pal.post; c.fillRect(x - 3, by - 92, 6, 92); c.strokeStyle = pal.terrInk; c.lineWidth = 2.2; c.strokeRect(x - 3, by - 92, 6, 92);
  c.fillStyle = pal.accent; c.beginPath(); c.arc(x, by - 94, 5, 0, TAU); c.fill(); c.strokeStyle = pal.ik || pal.ink; c.lineWidth = 2; c.stroke();
  // pennant waving
  const wave = Math.sin(t * 6 + e.x * 0.03) * 3;
  const fy = by - 88;
  c.beginPath();
  c.moveTo(x + 3, fy);
  c.quadraticCurveTo(x + 26, fy - 6 + wave, x + 48, fy + 2 + wave * 1.6);
  c.quadraticCurveTo(x + 30, fy + 12 + wave, x + 3, fy + 26);
  c.closePath();
  c.fillStyle = pal.accent; c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2.6; c.lineJoin = 'round'; c.stroke();
  // eyes on flag
  if (e.state === 'slide') {
    c.strokeStyle = pal.ink; c.lineWidth = 2.2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x + 12, fy + 9); c.lineTo(x + 17, fy + 11); c.lineTo(x + 12, fy + 14); c.stroke();
    c.beginPath(); c.moveTo(x + 26, fy + 9); c.lineTo(x + 21, fy + 11); c.lineTo(x + 26, fy + 14); c.stroke();
    // laugh lines
    c.beginPath(); c.moveTo(x + 19, fy + 19); c.quadraticCurveTo(x + 24, fy + 24, x + 30, fy + 19); c.stroke();
  } else if (e.slides >= (e.maxSlides == null ? 2 : e.maxSlides)) {
    // smug
    c.fillStyle = pal.ink; c.beginPath(); c.arc(x + 15, fy + 11, 2.2, 0, TAU); c.arc(x + 28, fy + 11, 2.2, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(x + 15, fy + 17); c.quadraticCurveTo(x + 21, fy + 23, x + 28, fy + 17); c.stroke();
    c.fillStyle = pal.danger; c.beginPath(); c.ellipse(x + 22, fy + 20, 3.4, 4.4, 0, 0, TAU); c.fill();
  } else {
    c.fillStyle = pal.ink; c.beginPath(); c.arc(x + 15, fy + 11, 2.2, 0, TAU); c.arc(x + 28, fy + 11, 2.2, 0, TAU); c.fill();
    c.strokeStyle = pal.ink; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 17, fy + 18); c.lineTo(x + 26, fy + 18); c.stroke();
  }
  if (e.state === 'slide') {
    c.strokeStyle = pal.ink; c.globalAlpha = 0.35; c.lineWidth = 2.4; c.lineCap = 'round';
    for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x - 12 - i * 4, by - 20 - i * 22); c.lineTo(x - 26 - i * 4, by - 20 - i * 22); c.stroke(); }
    c.globalAlpha = 1;
  }
}
function drawUiBlock(c, e, pal) {
  if (e.state === 'hud' || e.state === 'shake' || e.state === 'gone') return;
  c.save();
  c.translate(e.x, e.y + e.h / 2); c.rotate(e.rot || 0);
  const w = e.w, h = e.h;
  rr(c, -w / 2 + 4, -h / 2 + 5, w, h, 12); c.fillStyle = pal.shadow; c.fill();
  rr(c, -w / 2, -h / 2, w, h, 12); c.fillStyle = pal.pill; c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 3; c.stroke();
  c.strokeStyle = pal.pillInk; c.fillStyle = pal.pillInk; c.lineWidth = 3.6; c.lineCap = 'round'; c.lineJoin = 'round';
  if (e.kind === 'restart') {
    c.beginPath(); c.arc(0, 0, h * 0.22, -Math.PI * 0.35, Math.PI * 1.35); c.stroke();
    c.beginPath(); c.moveTo(h * 0.24, -h * 0.30); c.lineTo(h * 0.27, -h * 0.09); c.lineTo(h * 0.06, -h * 0.14); c.closePath(); c.fill();
  } else {
    c.beginPath(); c.rect(-h * 0.17, -h * 0.22, h * 0.12, h * 0.44); c.rect(h * 0.05, -h * 0.22, h * 0.12, h * 0.44); c.fill();
  }
  c.fillStyle = pal.danger; c.beginPath(); c.arc(w * 0.30, -h * 0.30, 3, 0, TAU); c.fill();
  c.restore();
}
function drawChaser(c, e, pal, t) {
  if (!e.active) return;
  const x = e.x, w = e.w;
  if (e.laser) {
    c.save();
    c.globalAlpha = 0.22; c.fillStyle = pal.danger; c.fillRect(x, 0, w + 26, 500); c.globalAlpha = 1;
    const lg = c.createLinearGradient(x, 0, x + w, 0);
    lg.addColorStop(0, rgbaCol(pal.danger, 0.92)); lg.addColorStop(0.5, pal.dangerHi); lg.addColorStop(1, rgbaCol(pal.danger, 0.92));
    c.fillStyle = lg; c.fillRect(x + 6, 0, w - 12, 500);
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2.4;
    for (let yy = ((t * 160) % 26); yy < 500; yy += 26) { c.beginPath(); c.moveTo(x + 8, yy); c.lineTo(x + w - 8, yy); c.stroke(); }
    c.fillStyle = '#FFFFFF'; c.globalAlpha = 0.7 + 0.25 * Math.sin(t * 22); c.fillRect(x + w - 5, 0, 5, 500); c.globalAlpha = 1;
    c.fillStyle = pal.ink;
    for (let yy = 40; yy < 480; yy += 120) { c.beginPath(); c.moveTo(x + w - 24, yy); c.lineTo(x + w - 8, yy + 14); c.lineTo(x + w - 24, yy + 28); c.closePath(); c.fill(); }
    c.fillStyle = '#FFFFFF'; c.beginPath(); c.ellipse(x + w * 0.45, 244, 9, 5, 0, 0, TAU); c.ellipse(x + w * 0.45, 268, 9, 5, 0, 0, TAU); c.fill();
    c.fillStyle = pal.ink; c.beginPath(); c.arc(x + w * 0.45 - 3, 244, 2.6, 0, TAU); c.arc(x + w * 0.45 - 3, 268, 2.6, 0, TAU); c.fill();
    c.restore();
    return;
  }
  // dust
  c.fillStyle = pal.shadow; c.fillRect(x + 6, 0, w, 500);
  c.fillStyle = pal.terrLo; c.fillRect(x, 0, w, 500);
  c.save(); c.fillStyle = pal.terr; c.fillRect(x, 0, w, 500);
  drawTerrainPattern(c, x, 0, w, 500, pal);
  c.restore();
  // pulsing edge
  const pul = 0.5 + 0.5 * Math.sin(t * 10);
  c.fillStyle = pal.danger; c.globalAlpha = 0.35 + 0.4 * pul; c.fillRect(x + w - 8, 0, 8, 500); c.globalAlpha = 1;
  c.strokeStyle = pal.ink; c.lineWidth = 3.4; c.strokeRect(x + 1.7, -20, w - 3.4, 540);
  // spikes on right face
  const sw = w + 22;
  c.fillStyle = pal.danger; c.strokeStyle = pal.ink; c.lineWidth = 2.6; c.lineJoin = 'round';
  for (let yy = 6; yy < 500; yy += 32) {
    c.beginPath(); c.moveTo(x + w - 2, yy); c.lineTo(x + sw, yy + 16); c.lineTo(x + w - 2, yy + 32); c.closePath();
    c.fillStyle = pal.danger; c.fill(); c.strokeStyle = pal.ink; c.stroke();
    c.beginPath(); c.moveTo(x + w + 2, yy + 8); c.lineTo(x + sw - 6, yy + 16); c.lineTo(x + w + 2, yy + 24); c.closePath();
    c.fillStyle = pal.dangerHi; c.globalAlpha = 0.7; c.fill(); c.globalAlpha = 1;
  }
  // angry eyes
  const ey = 250;
  c.fillStyle = '#ffffff'; c.strokeStyle = pal.ink; c.lineWidth = 2.4;
  for (let i = 0; i < 2; i++) {
    const ex = x + w * (i ? 0.68 : 0.32);
    c.beginPath(); c.moveTo(ex - 12, ey - 8); c.lineTo(ex + 12, ey - 2 + (i ? -4 : -4)); c.lineTo(ex + 10, ey + 9); c.lineTo(ex - 10, ey + 7); c.closePath();
    c.fill(); c.stroke();
    c.fillStyle = pal.ink; c.beginPath(); c.arc(ex + 4, ey + 2, 3.6, 0, TAU); c.fill(); c.fillStyle = '#ffffff';
  }
  c.restore();
}
function drawDoor(c, e, pal, t) {
  if (e.hidden) return;
  const onLegs = (e.legs || 0) > 0.4 && Math.abs(e.yOff || 0) < 2;
  const lift = onLegs ? 22 : 0;
  const x = e.x - 37, y = e.baseY - 104 - lift + (e.yOff || 0);
  if (e.fallen) {
    c.save(); c.translate(e.x, e.baseY - 8); c.rotate(Math.PI / 2 - 0.08); c.globalAlpha = 0.92;
    archPath(c, -37, -104, 74, 104); c.fillStyle = pal.doorFrame; c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 3; c.stroke();
    archPath(c, -28, -92, 56, 90); c.fillStyle = pal.doorIn; c.fill();
    c.restore(); return;
  }
  // ground shadow
  c.fillStyle = pal.shadow; c.beginPath(); c.ellipse(e.x, e.baseY + 4, 36, 5, 0, 0, TAU); c.fill();
  // legs
  if (onLegs) {
    const ph = (e.runT || 0) * 19 + e.x * 0.04;
    for (let i = 0; i < 2; i++) {
      const swing = Math.sin(ph + i * Math.PI) * (e.state === 'cornered' ? 2 : 9);
      const lx = e.x - 12 + i * 24;
      const liftF = Math.max(0, Math.cos(ph + i * Math.PI)) * 6;
      const footY = e.baseY - liftF;
      c.strokeStyle = pal.ink; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(lx, y + 100); c.lineTo(lx + swing, footY - 3); c.stroke();
      c.fillStyle = pal.danger; c.beginPath(); c.ellipse(lx + swing + 3, footY - 1, 8, 4.6, 0, 0, TAU); c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2; c.stroke();
    }
  }
  // frame arch
  archPath(c, x, y, 74, 104);
  c.fillStyle = pal.doorFrame; c.fill();
  c.strokeStyle = pal.ink; c.lineWidth = 3.2; c.lineJoin = 'round'; c.stroke();
  // inner arch shading
  c.save(); archPath(c, x, y, 74, 104); c.clip();
  c.fillStyle = '#000000'; c.globalAlpha = 0.18; c.fillRect(x, y, 78, 9); c.fillRect(x, y, 7, 104); c.fillRect(x + 67, y, 7, 104);
  c.fillStyle = '#ffffff'; c.globalAlpha = 0.16; c.fillRect(x + 8, y + 9, 58, 4);
  c.restore();
  // inner portal
  archPath(c, x + 9, y + 12, 56, 90);
  if (e.state === 'ajar') {
    c.fillStyle = '#B0563C'; c.fill();
    c.save(); archPath(c, x + 9, y + 12, 56, 90); c.clip();
    c.strokeStyle = 'rgba(30,15,10,0.55)'; c.lineWidth = 2; c.beginPath();
    for (let r = 0; r < 7; r++) { const yy = y + 20 + r * 13; c.moveTo(x + 8, yy); c.lineTo(x + 66, yy); for (let k = 0; k < 4; k++) { const xx = x + 12 + k * 15 + (r % 2 ? 7 : 0); c.moveTo(xx, yy); c.lineTo(xx, yy + 13); } }
    c.stroke(); c.restore();
  } else {
    c.fillStyle = e.state === 'open' ? pal.doorHole : pal.doorIn; c.fill();
    c.save(); archPath(c, x + 9, y + 12, 56, 90); c.clip();
    const pul = 0.5 + 0.5 * Math.sin(t * 3 + e.x * 0.03);
    c.strokeStyle = pal.doorGlow; c.globalAlpha = 0.3 + 0.35 * pul; c.lineWidth = 3;
    for (let k = 0; k < 3; k++) { const rr2 = ((t * 46 + k * 26 + e.x) % 74); c.beginPath(); c.ellipse(e.x, y + 68, 6 + rr2 * 0.42, 8 + rr2 * 0.55, 0, 0, TAU); c.stroke(); }
    c.restore();
    // keyhole
    c.fillStyle = pal.doorHole; c.beginPath(); c.arc(e.x, y + 60, 5.2, 0, TAU); c.fill(); c.fillRect(e.x - 2.5, y + 60, 5, 14);
  }
  archPath(c, x + 9, y + 12, 56, 90); c.strokeStyle = pal.ink; c.globalAlpha = 0.55; c.lineWidth = 2.2; c.stroke(); c.globalAlpha = 1;
  // keystone gem
  c.fillStyle = pal.doorGlow; c.beginPath(); c.arc(e.x, y + 14, 4.5, 0, TAU); c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2; c.stroke();
  // base step
  rr(c, x - 6, y + 98, 86, 10, 4); c.fillStyle = pal.terrLo; c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2.4; c.stroke();
  // face for runaway doors
  if (e.mode === 'hop' || e.mode === 'flee' || e.mode === 'poof') {
    const ey = y + 36;
    const blink = Math.sin(t * 2.4 + e.x * 0.1) > 0.965;
    const scared = e.state === 'hop' || e.state === 'leap' || e.state === 'run' || e.state === 'cornered';
    for (let i = 0; i < 2; i++) {
      const ex = e.x - 11 + i * 22;
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, ey, 6.2, blink ? 1.5 : 7, 0, 0, TAU); c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2; c.stroke();
      if (!blink) { c.fillStyle = pal.ink; c.beginPath(); c.arc(ex + (e.face || 1) * 1.6, ey + (scared ? 0 : 0.6), scared ? 2 : 2.8, 0, TAU); c.fill(); }
    }
    if (e.state === 'cornered' || e.state === 'tired' || e.state === 'wait') {
      c.fillStyle = '#7CC8FF'; c.beginPath(); c.moveTo(e.x + 21, ey - 9); c.quadraticCurveTo(e.x + 27, ey - 1, e.x + 21, ey + 2); c.quadraticCurveTo(e.x + 15, ey - 1, e.x + 21, ey - 9); c.fill();
    }
    if (e.expr === '!') { c.fillStyle = pal.ink; c.beginPath(); c.ellipse(e.x, y + 53, 3.6, 4.8, 0, 0, TAU); c.fill(); }
    if (e.state === 'cornered') {
      // trembling
      c.save(); c.globalAlpha = 0.5; c.strokeStyle = pal.ink; c.lineWidth = 2; c.lineCap = 'round';
      const sh = Math.sin(t * 40) * 1.5;
      c.beginPath(); c.moveTo(e.x - 26 + sh, y + 20); c.lineTo(e.x - 30 + sh, y + 12); c.stroke();
      c.beginPath(); c.moveTo(e.x + 26 + sh, y + 20); c.lineTo(e.x + 30 + sh, y + 12); c.stroke();
      c.restore();
    }
  }
  // glow rays for real doors
  if (e.mode === 'real' || e.mode === 'finalReal') {
    c.save(); c.strokeStyle = pal.doorGlow; c.lineCap = 'round'; c.lineWidth = 3;
    for (let i = -1; i <= 1; i++) {
      const a = -Math.PI / 2 + i * 0.55;
      const rd = 46 + Math.sin(t * 4 + i * 1.3) * 4;
      c.globalAlpha = 0.5 + 0.3 * Math.sin(t * 3 + i);
      c.beginPath(); c.moveTo(e.x + Math.cos(a) * rd, y + 30 + Math.sin(a) * rd); c.lineTo(e.x + Math.cos(a) * (rd + 12), y + 30 + Math.sin(a) * (rd + 12)); c.stroke();
    }
    c.restore();
  }
}

function drawCheckpoint(c, e, pal, t) {
  const x = e.x, by = e.baseY, act = e.active;
  c.fillStyle = pal.shadow; c.beginPath(); c.ellipse(x, by + 2, 20, 4.5, 0, 0, TAU); c.fill();
  rr(c, x - 12, by - 7, 24, 7, 3); c.fillStyle = pal.terrLo; c.fill(); c.strokeStyle = pal.terrInk; c.lineWidth = 2.2; c.stroke();
  c.fillStyle = pal.metal; c.fillRect(x - 3, by - 100, 6, 94); c.strokeStyle = pal.terrInk; c.lineWidth = 2.2; c.strokeRect(x - 3, by - 100, 6, 94);
  c.fillStyle = '#ffffff'; c.globalAlpha = 0.4; c.fillRect(x - 1.6, by - 98, 1.6, 90); c.globalAlpha = 1;
  const glow = act ? 0.55 + 0.35 * Math.sin(t * 5) : 0.25;
  c.fillStyle = pal.accentHi; c.globalAlpha = glow * 0.5; c.beginPath(); c.arc(x, by - 106, act ? 16 : 11, 0, TAU); c.fill(); c.globalAlpha = 1;
  bgStar4(c, x, by - 106, act ? 10 : 8, act ? pal.accentHi : pal.accent, 1);
  c.strokeStyle = pal.terrInk; c.lineWidth = 1.8; c.beginPath(); c.arc(x, by - 106, 4.4, 0, TAU); c.stroke();
  const wave = Math.sin(t * (act ? 7 : 4) + x * 0.03) * 3;
  const fy = by - 94;
  c.beginPath(); c.moveTo(x + 3, fy);
  c.quadraticCurveTo(x + 24, fy - 7 + wave, x + 46, fy + 3 + wave * 1.5);
  c.quadraticCurveTo(x + 28, fy + 13 + wave, x + 3, fy + 27); c.closePath();
  c.fillStyle = act ? pal.accent : pal.archLine; c.fill(); c.strokeStyle = pal.terrInk; c.lineWidth = 2.6; c.lineJoin = 'round'; c.stroke();
  // inner fold shading on the pennant
  c.save(); c.beginPath(); c.moveTo(x + 3, fy); c.quadraticCurveTo(x + 24, fy - 7 + wave, x + 46, fy + 3 + wave * 1.5); c.quadraticCurveTo(x + 28, fy + 13 + wave, x + 3, fy + 27); c.closePath(); c.clip();
  c.fillStyle = pal.terrInk; c.globalAlpha = 0.14; c.fillRect(x + 3, fy + 14, 40, 4);
  c.fillStyle = '#ffffff'; c.globalAlpha = 0.3; c.fillRect(x + 3, fy + 2, 40, 2.5);
  c.restore(); c.globalAlpha = 1;
  if (act) {
    c.strokeStyle = pal.terrInk; c.lineWidth = 2.4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x + 13, fy + 10); c.lineTo(x + 19, fy + 16); c.lineTo(x + 30, fy + 5); c.stroke();
    c.strokeStyle = pal.accentHi; c.globalAlpha = 0.6; c.lineWidth = 2; c.beginPath(); c.arc(x, by - 101, 12 + Math.sin(t * 3) * 2, 0, TAU); c.stroke(); c.globalAlpha = 1;
  } else {
    c.fillStyle = pal.terrInk; c.globalAlpha = 0.55; c.beginPath(); c.arc(x + 16, fy + 10, 2, 0, TAU); c.arc(x + 27, fy + 10, 2, 0, TAU); c.fill(); c.globalAlpha = 1;
  }
}
function drawPopSpike(c, e, pal, t) {
  const x = e.x, w = e.w;
  const ch = e.curH || 0;
  if (e.state === 'warn') {
    // telegraph: a jittering crack INSIDE the floor cap + a pulsing warning dot + red seam pulse (no spike shapes above the floor)
    const k = clamp(e.t / e.warn, 0, 1);
    const jit = Math.sin(t * 72) * 1.6;
    const pu = 0.5 + 0.5 * Math.sin(t * (34 + 26 * k));
    c.save();
    c.fillStyle = pal.danger; c.globalAlpha = 0.26 + 0.5 * pu;
    rr(c, x + 2, FY - 1, w - 4, 4, 2); c.fill();
    c.restore();
    c.save();
    c.globalAlpha = 0.55 * (1 - k * 0.45); c.strokeStyle = pal.danger; c.lineWidth = 2.2;
    c.beginPath(); c.ellipse(x + w / 2, FY + 9, 10 + k * 30, 3 + k * 8, 0, 0, TAU); c.stroke();
    c.restore();
    c.save();
    c.beginPath(); c.rect(x + 1, FY + 2, w - 2, 15); c.clip();
    c.strokeStyle = pal.terrInk; c.lineWidth = 2.2; c.lineCap = 'round'; c.lineJoin = 'round'; c.globalAlpha = 0.85;
    c.beginPath();
    const n = 5;
    for (let i = 0; i <= n; i++) {
      const px = x + w * (0.12 + 0.76 * i / n) + jit, py = FY + 4 + (i % 2 ? 7 : 0.5);
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.stroke();
    c.restore();
    c.fillStyle = pal.dangerHi; c.globalAlpha = 0.6 + 0.4 * pu;
    c.beginPath(); c.arc(x + w / 2, FY - 22 - 5 * k, 4 + k * 1.5, 0, TAU); c.fill(); c.globalAlpha = 1;
  }
  if (ch <= 0.5) return;
  // slot + spikes are drawn only while the trap is actually showing
  c.fillStyle = 'rgba(0,0,0,0.25)'; rr(c, x - 2, FY - 2, w + 4, 6, 3); c.fill();
  drawSpikeStrip(c, x, FY - ch, w, ch, 'up', pal, {});
  c.fillStyle = pal.spikeLo; c.globalAlpha = 0.25; c.fillRect(x, FY - 4, w, 4); c.globalAlpha = 1;
}
function drawTiltSign(c, e, pal, t) {
  const x = e.x, by = e.baseY;
  if (e.state === 'tilt' || e.state === 'fall') {
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(x, FY + 2, 26, 5, 0, 0, TAU); c.fill();
    c.strokeStyle = pal.danger; c.globalAlpha = 0.6; c.setLineDash([6, 5]); c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(x, 78); c.lineTo(x, FY - 4); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
  }
  c.save(); c.translate(x, by); c.rotate(e.rot || 0);
  c.fillStyle = pal.shadow; c.fillRect(-4 + 3, -66 + 4, 8, 66);
  c.fillStyle = pal.post; c.fillRect(-4, -66, 8, 66); c.strokeStyle = pal.terrInk; c.lineWidth = 2.4; c.strokeRect(-4, -66, 8, 66);
  c.save(); c.translate(0, -88);
  c.font = '400 21px ' + F_TITLE;
  const tw = c.measureText(e.text).width;
  const bw = Math.max(80, Math.ceil(tw + 40)), bh = 44;
  c.fillStyle = pal.shadow; rr(c, -bw / 2 + 4, -bh / 2 + 5, bw, bh, 7); c.fill();
  rr(c, -bw / 2, -bh / 2, bw, bh, 7); c.fillStyle = pal.signBg; c.fill(); c.strokeStyle = pal.terrInk; c.lineWidth = 3; c.stroke();
  rr(c, -bw / 2 + 5, -bh / 2 + 5, bw - 10, bh - 10, 4); c.strokeStyle = pal.signInk; c.globalAlpha = 0.2; c.lineWidth = 1.6; c.stroke(); c.globalAlpha = 1;
  c.fillStyle = pal.signInk; c.globalAlpha = 0.5; c.beginPath(); c.arc(-bw / 2 + 11, -bh / 2 + 11, 2, 0, TAU); c.arc(bw / 2 - 11, -bh / 2 + 11, 2, 0, TAU); c.fill(); c.globalAlpha = 1;
  c.fillStyle = pal.signInk; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(e.text, 0, 1.5);
  // worried eyes when it starts to tip
  if (e.state !== 'idle') {
    c.fillStyle = pal.signInk; c.beginPath(); c.arc(-6, 13, 1.6, 0, TAU); c.arc(6, 13, 1.6, 0, TAU); c.fill();
  }
  c.restore();
  c.restore();
  if (e.state === 'fall' || e.state === 'stuck' || e.state === 'retract') {
    rr(c, x - 28, 62, 56, 14, 4); c.fillStyle = pal.metalLo; c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2.4; c.stroke();
    drawSpikeStrip(c, x - 26, e.sy, 52, 36, 'down', pal, {});
    c.fillStyle = pal.spikeLo; c.globalAlpha = 0.22; c.fillRect(x - 24, e.sy + 4, 48, 5); c.globalAlpha = 1;
  }
}

// ---------- v17 entity drawing ----------
function drawStarEnt(c, e, pal, t) {
  if (e.taken) return;
  const bob = Math.sin(t * 2.4 + e.x * 0.02) * 5;
  const y = e.y + bob;
  const g = c.createRadialGradient(e.x, y, 2, e.x, y, 34);
  g.addColorStop(0, 'rgba(255,224,102,0.5)'); g.addColorStop(1, 'rgba(255,224,102,0)');
  c.fillStyle = g; c.beginPath(); c.arc(e.x, y, 34, 0, TAU); c.fill();
  c.save(); c.translate(e.x, y); c.rotate(Math.sin(t * 1.2 + e.x) * 0.18);
  c.fillStyle = '#FFD447'; c.strokeStyle = '#7A5210'; c.lineWidth = 2.4; c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 7.5 : 17; const px = Math.cos(a) * rr, py = Math.sin(a) * rr; if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); }
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.75)'; c.beginPath(); c.ellipse(-4, -5, 4.5, 2.6, -0.5, 0, TAU); c.fill();
  c.restore();
  bgStar4(c, e.x + 16, y - 14, 4, '#FFFFFF', 0.55 + 0.4 * Math.sin(t * 5 + e.x));
}
function drawIcicle(c, e, pal, t) {
  const top = CY + 4;
  const iceFill = mixCol(pal.arch, '#FFFFFF', 0.45);
  if (e.kind === 'step') {
    if (e.state === 'landed') {
      const x = e.x - e.w / 2, y = e.y, w = e.w, h = FY - e.y + 4;
      c.fillStyle = mixCol(pal.arch, '#FFFFFF', 0.35); c.fillRect(x, y, w, h);
      c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(x, y, w, 5); c.fillRect(x + 3, y + 5, 6, h - 5);
      c.fillStyle = mixCol(pal.archLine, pal.terrInk, 0.3); c.fillRect(x + w - 9, y + 5, 9, h - 5);
      c.strokeStyle = pal.terrInk; c.lineWidth = 2.6; c.strokeRect(x, y, w, h);
      bgPoly(c, [[e.x - 15, y + 3], [e.x, y - 13], [e.x + 15, y + 3]], iceFill, pal.spikeInk, 2.2);
    } else {
      const shake = e.state === 'warn' ? Math.sin(t * 70) * 1.8 : 0;
      const len = 38;
      const cy = e.state === 'idle' ? top + 10 : e.y;
      c.save(); c.translate(shake, 0);
      c.strokeStyle = 'rgba(255,255,255,0.28)'; c.setLineDash([5, 6]); c.lineWidth = 2;
      c.beginPath(); c.moveTo(e.x, top); c.lineTo(e.x, Math.max(top, cy - len)); c.stroke(); c.setLineDash([]);
      bgPoly(c, [[e.x - e.w * 0.34, cy - len], [e.x + e.w * 0.34, cy - len], [e.x, cy]], iceFill, pal.spikeInk, 2.4);
      c.fillStyle = 'rgba(255,255,255,0.6)'; bgPoly(c, [[e.x - e.w * 0.2, cy - len + 4], [e.x - 2, cy - len + 4], [e.x - 2, cy - len * 0.35]], null, null);
      c.restore();
      if (e.state === 'warn') { c.strokeStyle = pal.danger; c.lineWidth = 2.4; c.beginPath(); c.moveTo(e.x - 16, cy - len - 8); c.lineTo(e.x - 10, cy - len - 16); c.moveTo(e.x + 16, cy - len - 8); c.lineTo(e.x + 10, cy - len - 16); c.stroke(); }
    }
    return;
  }
  // spike icicle
  if (e.state === 'landed') {
    const y = e.y;
    c.fillStyle = rgbaCol(pal.accentHi, 0.20); c.beginPath(); c.ellipse(e.x, y + 4, 30, 6, 0, 0, TAU); c.fill();
    bgPoly(c, [[e.x - 24, y + 2], [e.x - 16, y - 10], [e.x, y - 28], [e.x + 16, y - 10], [e.x + 24, y + 2]], pal.spike, pal.spikeInk, 2.6);
    c.fillStyle = 'rgba(255,255,255,0.65)'; bgPoly(c, [[e.x - 12, y], [e.x - 1, y - 22], [e.x + 3, y]], null, null);
  } else {
    const shake = e.state === 'warn' ? Math.sin(t * 70) * 2 : 0;
    const len = 52;
    const ty = e.state === 'idle' ? top + len : e.y;
    c.save(); c.translate(shake, 0);
    c.strokeStyle = 'rgba(255,255,255,0.28)'; c.setLineDash([5, 6]); c.lineWidth = 2;
    c.beginPath(); c.moveTo(e.x, top); c.lineTo(e.x, Math.max(top, ty - len)); c.stroke(); c.setLineDash([]);
    bgPoly(c, [[e.x - e.w * 0.5, ty - len], [e.x + e.w * 0.5, ty - len], [e.x + e.w * 0.16, ty - len * 0.3], [e.x, ty], [e.x - e.w * 0.16, ty - len * 0.3]], iceFill, pal.spikeInk, 2.4);
    c.fillStyle = 'rgba(255,255,255,0.55)'; bgPoly(c, [[e.x - e.w * 0.2, ty - len + 4], [e.x - 2, ty - len + 4], [e.x - 2, ty - len * 0.35]], null, null);
    c.restore();
    if (e.state === 'warn') { c.strokeStyle = pal.danger; c.lineWidth = 2.6; c.beginPath(); c.moveTo(e.x - 20, ty - len - 8); c.lineTo(e.x - 12, ty - len - 18); c.moveTo(e.x + 20, ty - len - 8); c.lineTo(e.x + 12, ty - len - 18); c.stroke(); }
    if (e.state === 'idle') { c.strokeStyle = pal.danger; c.globalAlpha = 0.45 + 0.3 * Math.sin(t * 4 + e.x); c.lineWidth = 2; c.beginPath(); c.moveTo(e.x - 10, top + 6); c.lineTo(e.x - 4, top + 14); c.lineTo(e.x - 8, top + 22); c.moveTo(e.x + 8, top + 8); c.lineTo(e.x + 12, top + 18); c.stroke(); c.globalAlpha = 1; }
  }
}
function drawFallSpike(c, e, pal, t) {
  if (e.state === 'gone') return;
  const w = e.w, h = e.h, x = e.x, y = e.y;
  if (e.state === 'warn') {
    const a = 0.35 + 0.5 * Math.abs(Math.sin(t * 18));
    c.save(); c.globalAlpha = a; c.strokeStyle = pal.danger; c.lineWidth = 3; c.setLineDash([8, 6]);
    c.strokeRect(x - w / 2, CY + 12, w, 26); c.setLineDash([]);
    c.fillStyle = pal.dangerHi; c.beginPath(); c.moveTo(x, CY + 18); c.lineTo(x + 10, CY + 34); c.lineTo(x - 10, CY + 34); c.closePath(); c.fill();
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(x, FY - 4, w * 0.7, 7, 0, 0, TAU); c.fill();
    c.restore();
    return;
  }
  c.save();
  const grd = c.createLinearGradient(x - w / 2, y, x + w / 2, y + h);
  grd.addColorStop(0, pal.dangerHi); grd.addColorStop(1, pal.danger);
  bgPoly(c, [[x - w * 0.3, y], [x + w * 0.3, y], [x + w * 0.42, y + h * 0.55], [x, y + h], [x - w * 0.42, y + h * 0.55]], grd, pal.ink, 3);
  c.fillStyle = 'rgba(255,255,255,0.35)'; bgPoly(c, [[x - w * 0.22, y + 6], [x - 2, y + 6], [x - 2, y + h * 0.6]], null, null);
  c.strokeStyle = pal.ink; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y + 8); c.lineTo(x, y + h * 0.5); c.stroke();
  c.restore();
}
function drawMirrorZone(c, e, st, pal, t) {
  if (e.state === 'done') return;
  const p = G.p; if (!p) return;
  const active = e.state === 'active' || e.state === 'solved';
  c.save();
  c.globalAlpha = active ? 0.30 + 0.10 * Math.sin(t * 6) : 0.12;
  c.strokeStyle = pal.accentHi; c.lineWidth = 2.4; c.setLineDash([10, 10]); c.lineDashOffset = -t * 26;
  c.beginPath(); c.moveTo(e.axis, CY + 6); c.lineTo(e.axis, FY - 4); c.stroke();
  c.setLineDash([]);
  c.restore();
  if (active && e.catX != null) {
    const cx2 = e.catX, feet = (e.catY != null ? e.catY : p.y) + p.h;
    const sz = p.sz || 1;
    c.save(); c.translate(cx2, feet); c.scale(sz, sz);
    c.globalAlpha = 0.66;
    c.fillStyle = mixCol(pal.ink, '#000000', 0.35);
    c.beginPath(); c.ellipse(0, -16, 13, 15, 0, 0, TAU); c.fill();
    c.beginPath(); c.arc(0, -31, 11, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(-10, -38); c.lineTo(-7, -52); c.lineTo(-2, -40); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(10, -38); c.lineTo(7, -52); c.lineTo(2, -40); c.closePath(); c.fill();
    c.strokeStyle = c.fillStyle; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(11, -12); c.quadraticCurveTo(24, -16, 21, -30); c.stroke();
    c.globalAlpha = 0.95; c.fillStyle = e.state === 'solved' ? '#9DFFB8' : pal.accentHi;
    c.beginPath(); c.arc(-4, -32, 2, 0, TAU); c.arc(4, -32, 2, 0, TAU); c.fill();
    c.restore();
    c.globalAlpha = 1;
  }
}
function drawMirrorSwitch(c, e, pal, t) {
  const y = e.y;
  c.save();
  rr(c, e.x - 30, y - 7, 60, 9, 3); c.fillStyle = e.pressed ? pal.accentHi : mixCol(pal.arch, pal.archLine, 0.5); c.fill(); c.strokeStyle = pal.terrInk; c.lineWidth = 2.2; c.stroke();
  c.fillStyle = e.pressed ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.14)'; rr(c, e.x - 22, y - 5, 44, 4, 2); c.fill();
  const bob = Math.sin(t * 2.6) * 3;
  c.strokeStyle = e.pressed ? pal.accentHi : pal.archLine; c.lineWidth = 2.4; c.setLineDash([4, 4]);
  c.beginPath(); c.moveTo(e.x, y - 8); c.lineTo(e.x, y - 34 + bob); c.stroke(); c.setLineDash([]);
  c.fillStyle = e.pressed ? pal.accent : mixCol(pal.arch, pal.bg, 0.35); c.beginPath(); c.arc(e.x, y - 44 + bob, 13, 0, TAU); c.fill(); c.strokeStyle = pal.terrInk; c.lineWidth = 2.2; c.stroke();
  bgStar4(c, e.x, y - 44 + bob, 7, e.pressed ? '#FFFFFF' : pal.accentHi, 0.95);
  if (e.glow > 0) { c.globalAlpha = e.glow; c.strokeStyle = '#FFFFFF'; c.lineWidth = 3; c.beginPath(); c.arc(e.x, y - 44 + bob, 16 + (1 - e.glow) * 22, 0, TAU); c.stroke(); c.globalAlpha = 1; }
  c.restore();
}
function drawGate(c, e, pal, t) {
  const open = e.open || 0;
  if (open >= 0.985) return;
  const bot = e.y + e.h * (1 - open);
  c.save();
  c.fillStyle = mixCol(pal.metalLo, pal.ink, 0.25); c.fillRect(e.x - 8, e.y - 12, e.w + 16, 16);
  c.strokeStyle = pal.ink; c.lineWidth = 2.4; c.strokeRect(e.x - 8, e.y - 12, e.w + 16, 16);
  c.fillStyle = pal.accentHi; c.fillRect(e.x - 2, e.y - 6, e.w + 4, 4);
  c.beginPath(); c.rect(e.x - 2, e.y, e.w + 4, Math.max(0, bot - e.y)); c.clip();
  c.fillStyle = mixCol(pal.metal, pal.metalLo, 0.45); c.fillRect(e.x, e.y, e.w, e.h);
  c.fillStyle = 'rgba(255,255,255,0.30)'; c.fillRect(e.x + 3, e.y, 5, e.h);
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(e.x + e.w - 7, e.y, 7, e.h);
  c.strokeStyle = pal.ink; c.lineWidth = 2.4; c.strokeRect(e.x, e.y, e.w, e.h);
  c.fillStyle = rgbaCol(pal.ink, 0.6);
  for (let yy = e.y + 30; yy < e.y + e.h; yy += 54) c.fillRect(e.x, yy, e.w, 5);
  for (let k = 0; k < 2; k++) {
    const sx = e.x + e.w * (k ? 0.74 : 0.26);
    c.beginPath(); c.moveTo(sx - 7, bot); c.lineTo(sx, bot + 14); c.lineTo(sx + 7, bot); c.closePath();
    c.fillStyle = pal.metal; c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2; c.stroke();
  }
  c.fillStyle = rgbaCol(pal.accentHi, 0.55 + 0.3 * Math.sin(t * 5)); c.beginPath(); c.arc(e.x + e.w / 2, Math.min(bot - 30, e.y + 84), 5, 0, TAU); c.fill();
  c.restore();
  const lx = e.x + e.w / 2, ly = Math.min(bot - 30, e.y + 84);
  c.save();
  c.fillStyle = pal.accent; c.beginPath(); c.arc(lx, ly, 13, 0, TAU); c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2.4; c.stroke();
  c.strokeStyle = pal.ink; c.lineWidth = 2.6; c.beginPath(); c.arc(lx, ly - 2, 4.4, Math.PI, 0); c.stroke();
  c.fillStyle = pal.ink; c.fillRect(lx - 5.4, ly - 2, 10.8, 8.4);
  c.restore();
  if (e.state === 'open' && open > 0.05) {
    c.save(); c.globalAlpha = 0.25 * (1 - open); c.fillStyle = pal.accentHi; c.fillRect(e.x - 6, e.y, e.w + 12, 4); c.restore();
  }
}
function drawGhostPlat(c, e, pal, t) {
  const vis = e.vis || 0;
  const x = e.x, y = e.y, w = e.w, h = e.h;
  c.save();
  c.globalAlpha = 0.18 + 0.74 * vis;
  rr(c, x, y, w, h, 10); c.fillStyle = mixCol(pal.arch, '#FFFFFF', 0.55); c.fill();
  c.strokeStyle = pal.terrInk; c.lineWidth = 2.6; c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.55)'; rr(c, x + 5, y + 3, w - 10, 5, 3); c.fill();
  for (let k = 0; k < 4; k++) { const sx = x + 14 + k * (w - 28) / 3; c.beginPath(); c.arc(sx, y + h + 5 + ((t * 16 + k * 9) % 14), 2.2, 0, TAU); c.fillStyle = pal.spikeHi; c.fill(); }
  c.restore();
  c.save(); c.globalAlpha = 0.30 + 0.45 * vis; c.strokeStyle = pal.spikeHi; c.lineWidth = 2; c.setLineDash([7, 7]); rr(c, x + 1, y + 1, w - 2, h - 2, 9); c.stroke(); c.setLineDash([]); c.restore();
  if (vis > 0.6) for (let k = 0; k < 3; k++) bgStar4(c, x + 22 + k * (w - 44) / 2, y - 8, 4.5, '#FFFFFF', vis * (0.5 + 0.4 * Math.sin(t * 7 + k)));
  if (e.flash > 0) { c.save(); c.globalAlpha = Math.min(1, e.flash) * 0.5; c.fillStyle = '#FFFFFF'; rr(c, x - 4, y - 4, w + 8, h + 8, 12); c.fill(); c.restore(); }
}
function drawSnowball(c, e, pal, t) {
  if (!e.active) return;
  const r = e.r, x = e.x, y = FY - r;
  c.save();
  c.fillStyle = 'rgba(255,255,255,0.28)';
  for (let k = 0; k < 4; k++) { const px = x - r - 8 - k * 16, py = FY - 8 - (k % 2) * 14 - Math.sin(t * 14 + k * 2) * 6; c.beginPath(); c.arc(px, py, 7 - k, 0, TAU); c.fill(); }
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 3; c.lineCap = 'round';
  for (let k = 0; k < 3; k++) { const yy = y - 30 + k * 30; c.beginPath(); c.moveTo(x - r - 12, yy); c.lineTo(x - r - 30 - k * 8, yy); c.stroke(); }
  const g = c.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.15, x, y, r);
  g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.65, mixCol('#FFFFFF', pal.sun, 0.35)); g.addColorStop(1, mixCol(pal.arch, pal.archLine, 0.5));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.strokeStyle = pal.terrInk; c.lineWidth = 3.2; c.stroke();
  c.save(); c.beginPath(); c.arc(x, y, r - 4, 0, TAU); c.clip();
  c.strokeStyle = 'rgba(140,180,210,0.55)'; c.lineWidth = 3;
  for (let k = 0; k < 5; k++) { const a = e.rot * 1 + k * 1.26; c.beginPath(); c.arc(x, y, r * (0.35 + (k % 3) * 0.2), a, a + 0.9); c.stroke(); }
  for (let k = 0; k < 6; k++) { const a = e.rot * 0.8 + k * 1.05, rr2 = r * (0.5 + (k % 2) * 0.28); c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2, 6 + (k % 3) * 2, 0, TAU); c.fill(); }
  c.restore();
  c.fillStyle = pal.ink;
  c.beginPath(); c.ellipse(x + 20, y - 8, 5, 7, 0.2, 0, TAU); c.ellipse(x + 40, y - 8, 5, 7, -0.2, 0, TAU); c.fill();
  c.strokeStyle = pal.ink; c.lineWidth = 3.4; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x + 10, y - 22); c.lineTo(x + 24, y - 14); c.moveTo(x + 50, y - 22); c.lineTo(x + 36, y - 14); c.stroke();
  c.beginPath(); c.moveTo(x + 20, y + 8); c.quadraticCurveTo(x + 30, y + 16, x + 40, y + 8); c.stroke();
  c.restore();
}
function drawSizePad(c, e, pal, t) {
  const grow = e.scale > 1;
  const col = grow ? pal.accent : mixCol(pal.accentHi, '#7FD3E8', 0.6);
  const x = e.x, y = e.y, w = e.w || 84;
  c.save();
  rr(c, x, y - 12, w, 14, 6); c.fillStyle = col; c.fill(); c.strokeStyle = pal.terrInk; c.lineWidth = 2.6; c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.4)'; rr(c, x + 5, y - 10, w - 10, 4, 2); c.fill();
  const cxm = x + w / 2;
  const bob = Math.sin(t * 4) * 2;
  for (let k = 0; k < 3; k++) {
    c.globalAlpha = 0.22 + 0.55 * (((t * 2 + k * 0.33) % 1));
    c.fillStyle = col;
    if (grow) { const yy = y - 22 - k * 10 + bob; c.beginPath(); c.moveTo(cxm - 11, yy); c.lineTo(cxm, yy - 10); c.lineTo(cxm + 11, yy); c.lineTo(cxm + 11, yy - 5); c.lineTo(cxm, yy - 15); c.lineTo(cxm - 11, yy - 5); c.closePath(); c.fill(); }
    else { const yy = y - 42 + k * 10 - bob; c.beginPath(); c.moveTo(cxm - 11, yy); c.lineTo(cxm, yy + 10); c.lineTo(cxm + 11, yy); c.lineTo(cxm + 11, yy + 5); c.lineTo(cxm, yy + 15); c.lineTo(cxm - 11, yy + 5); c.closePath(); c.fill(); }
  }
  c.globalAlpha = 1;
  if (e.flash > 0) { c.globalAlpha = Math.min(1, e.flash) * 0.6; c.fillStyle = '#FFFFFF'; rr(c, x - 6, y - 16, w + 12, 22, 8); c.fill(); c.globalAlpha = 1; }
  c.restore();
}
function drawCloudPlat(c, e, pal, t) {
  const cx0 = e.x + e.w / 2, cy0 = e.y + 16, w = e.w;
  c.save();
  if (e.mode === 'slide' && Math.abs(e.ox || 0) > 2) {
    c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 2.6; c.lineCap = 'round';
    for (let k = 0; k < 3; k++) { const yy = e.y - 4 + k * 6; c.beginPath(); c.moveTo(cx0 + e.dir * (w * 0.4 + 12 + k * 6), yy); c.lineTo(cx0 + e.dir * (w * 0.4 + 30 + k * 10), yy); c.stroke(); }
  }
  const body = mixCol('#FFFFFF', pal.sun, 0.35), sh = mixCol(pal.sun, pal.arch, 0.55);
  c.fillStyle = sh; c.beginPath();
  c.ellipse(cx0, cy0 + 6, w * 0.5, 16, 0, 0, TAU); c.ellipse(cx0 - w * 0.28, cy0 + 2, 22, 15, 0, 0, TAU); c.ellipse(cx0 + w * 0.28, cy0 + 2, 22, 15, 0, 0, TAU); c.ellipse(cx0, cy0 - 4, 30, 18, 0, 0, TAU); c.fill();
  c.fillStyle = body; c.beginPath();
  c.ellipse(cx0, cy0 + 2, w * 0.44, 13, 0, 0, TAU); c.ellipse(cx0 - w * 0.24, cy0 - 2, 19, 13, 0, 0, TAU); c.ellipse(cx0 + w * 0.24, cy0 - 2, 19, 13, 0, 0, TAU); c.ellipse(cx0, cy0 - 8, 26, 15, 0, 0, TAU); c.fill();
  c.strokeStyle = pal.terrInk; c.lineWidth = 2.4; c.globalAlpha = 0.35;
  c.beginPath(); c.ellipse(cx0, cy0, w * 0.5, 22, 0, Math.PI * 0.05, Math.PI * 0.95); c.stroke(); c.globalAlpha = 1;
  const squint = e.state === 'active' && e.mode === 'duck' && (e.oy || 0) > 10;
  c.fillStyle = pal.ink; c.strokeStyle = pal.ink; c.lineWidth = 2.6; c.lineCap = 'round';
  const ey = cy0 - 2;
  if (squint) { c.beginPath(); c.moveTo(cx0 - 16, ey); c.lineTo(cx0 - 8, ey + 3); c.lineTo(cx0 - 16, ey + 6); c.moveTo(cx0 + 16, ey); c.lineTo(cx0 + 8, ey + 3); c.lineTo(cx0 + 16, ey + 6); c.stroke(); }
  else { c.beginPath(); c.arc(cx0 - 12, ey + 2, 3.2, 0, TAU); c.arc(cx0 + 12, ey + 2, 3.2, 0, TAU); c.fill(); }
  c.beginPath(); c.moveTo(cx0 - 7, ey + 10); c.quadraticCurveTo(cx0, ey + 16, cx0 + 7, ey + 10); c.stroke();
  c.fillStyle = 'rgba(255,150,150,0.45)'; c.beginPath(); c.arc(cx0 - 22, ey + 8, 4.5, 0, TAU); c.arc(cx0 + 22, ey + 8, 4.5, 0, TAU); c.fill();
  c.restore();
}
function drawWindZone(c, e, st, pal, t) {
  const camX = G.camX || 0, vw = viewWNow() + 80;
  const vx0 = Math.max(e.x0, camX - 40), vx1 = Math.min(e.x1, camX + vw);
  if (vx1 <= vx0) return;
  const dir = e.wdir || e.dir || 1;
  const per = e.period * 2, cyc = (((e.t + e.phase) % per) + per) % per;
  const tail = cyc < e.period;
  const col = tail ? pal.accentHi : pal.dangerHi;
  c.save();
  c.globalAlpha = 0.05 + 0.035 * Math.sin(t * 2 + e.x0);
  c.fillStyle = col; c.fillRect(e.x0, CY + 10, e.x1 - e.x0, FY - CY - 14);
  c.globalAlpha = 1;
  const n = Math.ceil((e.x1 - e.x0 + 260) / 130);
  for (let k = 0; k < n; k++) {
    const ph = ((t * 0.42 * dir + k / n) % 1 + 1) % 1;
    const x = e.x0 - 130 + ph * (e.x1 - e.x0 + 260);
    if (x < vx0 || x > vx1) continue;
    for (let row = 0; row < 3; row++) {
      const y = 156 + row * 96 + Math.sin(t * 2 + k + row) * 6;
      const a = 0.14 + 0.12 * Math.sin(ph * Math.PI);
      c.globalAlpha = a;
      c.strokeStyle = col; c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath();
      if (dir > 0) { c.moveTo(x - 14, y - 12); c.lineTo(x + 4, y); c.lineTo(x - 14, y + 12); }
      else { c.moveTo(x + 14, y - 12); c.lineTo(x - 4, y); c.lineTo(x + 14, y + 12); }
      c.stroke();
    }
  }
  c.restore();
}
function drawBalloon(c, e, pal, t) {
  const x = e.x, y = e.y;
  c.save();
  c.strokeStyle = rgbaCol(pal.ink, 0.55); c.lineWidth = 2;
  c.beginPath(); c.moveTo(x, y + 24); c.quadraticCurveTo(x + Math.sin(t * 2) * 8, y + 60, x + Math.sin(t * 2 + 1) * 4, y + 96); c.stroke();
  c.fillStyle = pal.danger; c.beginPath(); c.ellipse(x, y, 22, 26, 0, 0, TAU); c.fill();
  c.strokeStyle = pal.ink; c.lineWidth = 2.4; c.stroke();
  c.fillStyle = pal.accentHi; c.beginPath(); c.ellipse(x - 7, y - 9, 6, 10, 0.4, 0, TAU); c.fill();
  c.fillStyle = pal.danger; c.beginPath(); c.moveTo(x - 5, y + 25); c.lineTo(x + 5, y + 25); c.lineTo(x, y + 32); c.closePath(); c.fill();
  c.fillStyle = pal.ink; c.beginPath(); c.arc(x - 7, y - 2, 2.2, 0, TAU); c.arc(x + 7, y - 2, 2.2, 0, TAU); c.fill();
  c.strokeStyle = pal.ink; c.lineWidth = 2; c.beginPath(); c.arc(x, y + 3, 5, 0.15, Math.PI - 0.15); c.stroke();
  c.restore();
}
function drawLaserGate(c, e, pal, t) {
  const k = e.k == null ? (e.on ? 1 : 0) : e.k;
  const x = e.x, y0 = e.y0, y1 = e.y1;
  const col = e.mode === 'pulse' ? pal.danger : (e.match ? pal.accent : pal.danger);
  c.save();
  for (const yy of [y0, y1]) {
    rr(c, x - 15, yy - 10, 30, 20, 5); c.fillStyle = mixCol(pal.metalLo, pal.ink, 0.3); c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2.4; c.stroke();
    c.fillStyle = e.on ? col : rgbaCol(pal.ink, 0.5); c.beginPath(); c.arc(x, yy, 5.4, 0, TAU); c.fill();
  }
  if (k > 0.03) {
    c.globalAlpha = 0.22 * k; c.strokeStyle = col; c.lineWidth = 22; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke();
    c.globalAlpha = 0.45 * k; c.lineWidth = 10; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke();
    c.globalAlpha = 1; c.strokeStyle = '#FFFFFF'; c.lineWidth = 3 * k + 0.6; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke();
    for (let j = 0; j < 4; j++) { const yy = y0 + (((t * 1.6 + j * 0.25) % 1) * (y1 - y0)); c.fillStyle = '#FFFFFF'; c.globalAlpha = k; c.beginPath(); c.arc(x, yy, 3.6, 0, TAU); c.fill(); }
  } else if (e.pre > 0) {
    // 점화 예고: 곧 켜질 레이저가 얇은 점멸선으로 미리 보인다
    c.globalAlpha = 0.25 + 0.55 * e.pre * (0.5 + 0.5 * Math.sin(t * 42));
    c.strokeStyle = pal.dangerHi; c.lineWidth = 2.4; c.setLineDash([6, 8]); c.lineDashOffset = -t * 60;
    c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke(); c.setLineDash([]);
    c.fillStyle = pal.dangerHi; c.globalAlpha = 0.6 + 0.4 * e.pre;
    c.beginPath(); c.arc(x, y0, 6.5, 0, TAU); c.arc(x, y1, 6.5, 0, TAU); c.fill();
  } else {
    c.globalAlpha = 0.35; c.strokeStyle = col; c.lineWidth = 2; c.setLineDash([5, 9]); c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke(); c.setLineDash([]);
  }
  c.restore();
  if (e.mode === 'flip') {
    c.save(); c.globalAlpha = 0.85; c.fillStyle = e.on ? col : rgbaCol(pal.ink, 0.4);
    c.beginPath(); c.moveTo(x, y0 + 24); c.lineTo(x - 7, y0 + 36); c.lineTo(x + 7, y0 + 36); c.closePath(); c.fill();
    c.restore();
  }
}
function drawFleeKey(c, e, pal, t) {
  if (e.state === 'caught' && e.caughtT > 0.4) return;
  const x = e.x, y = e.y;
  const flee = e.state === 'flee';
  c.save();
  c.translate(x, y);
  if (flee) c.rotate(Math.sin(t * 30) * 0.25); else c.rotate(Math.sin(t * 2.2) * 0.14);
  const g = c.createRadialGradient(0, 0, 2, 0, 0, 30); g.addColorStop(0, 'rgba(255,214,102,0.55)'); g.addColorStop(1, 'rgba(255,214,102,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 30, 0, TAU); c.fill();
  c.strokeStyle = '#7A5210'; c.lineWidth = 3; c.fillStyle = '#FFD447';
  c.beginPath(); c.arc(-8, 0, 9, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = pal.bg; c.beginPath(); c.arc(-8, 0, 3.6, 0, TAU); c.fill();
  c.fillStyle = '#FFD447'; c.fillRect(-1, -3.5, 22, 7); c.strokeRect(-1, -3.5, 22, 7);
  c.fillRect(13, 3, 4.5, 8); c.strokeRect(13, 3, 4.5, 8); c.fillRect(19, 3, 4.5, 6); c.strokeRect(19, 3, 4.5, 6);
  c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(1, -2.5, 14, 2);
  c.restore();
  if (flee) { c.save(); c.strokeStyle = pal.accentHi; c.globalAlpha = 0.55; c.lineWidth = 2.6; c.lineCap = 'round'; for (let k = 0; k < 3; k++) { const yy = y - 8 + k * 8; c.beginPath(); c.moveTo(x - 26, yy); c.lineTo(x - 42 - k * 4, yy); c.stroke(); } c.restore(); }
  if (e.state === 'corner') bgStar4(c, x + 18, y - 18, 6 + Math.abs(Math.sin(t * 8)) * 3, '#FFFFFF', 0.9);
}
function drawFakeEnd(c, e, pal, t) {
  if (e.state === 'done') return;
  const x = e.x, baseY = FY;
  c.save();
  const g = c.createRadialGradient(x, baseY - 64, 6, x, baseY - 64, 120);
  g.addColorStop(0, 'rgba(255,214,102,0.45)'); g.addColorStop(1, 'rgba(255,214,102,0)');
  c.fillStyle = g; c.beginPath(); c.arc(x, baseY - 64, 120, 0, TAU); c.fill();
  archPath(c, x - 40, baseY - 112, 80, 114); c.fillStyle = '#F6C13A'; c.fill(); c.strokeStyle = '#7A5210'; c.lineWidth = 3.4; c.stroke();
  archPath(c, x - 28, baseY - 98, 56, 100); c.fillStyle = '#FFE99B'; c.fill(); c.strokeStyle = '#7A5210'; c.lineWidth = 2.6; c.stroke();
  archPath(c, x - 18, baseY - 86, 36, 88); c.fillStyle = '#FFF7D6'; c.fill();
  bgPoly(c, [[x - 22, baseY - 112], [x - 26, baseY - 130], [x - 10, baseY - 120], [x, baseY - 134], [x + 10, baseY - 120], [x + 26, baseY - 130], [x + 22, baseY - 112]], '#FFD447', '#7A5210', 2.4);
  for (let k = 0; k < 4; k++) bgStar4(c, x - 52 + k * 35 + Math.sin(t * 3 + k) * 5, baseY - 128 - (k % 2) * 14 + Math.cos(t * 4 + k * 2) * 4, 5 + (k % 2) * 2.5, '#FFF7D6', 0.6 + 0.35 * Math.sin(t * 6 + k));
  bgPoly(c, [[x - 9, baseY - 156], [x + 9, baseY - 156], [x, baseY - 140]], '#FFD447', '#7A5210', 2);
  c.restore();
}
function drawEnt(c, e, st, pal, t) {
  switch (e.type) {
    case 'checkpoint': drawCheckpoint(c, e, pal, t); break;
    case 'popSpike': drawPopSpike(c, e, pal, t); break;
    case 'tiltSign': drawTiltSign(c, e, pal, t); break;
    case 'crumble': drawCrumble(c, e, pal, t); break;
    case 'trapdoor': case 'dropTile': drawTrapdoor(c, e, pal, t); break;
    case 'crackedWall':
      if (e.state !== 'broken') {
        const ox = e.state === 'crack' ? Math.sin(t * 80) * 2.5 : 0;
        c.save(); c.translate(ox, 0);
        drawSolid(c, { x: e.x, y: e.y, w: e.w, h: e.h, style: 'block' }, pal, { rivets: true });
        // suspicious cracks + faint leaking glow
        c.strokeStyle = pal.terrInk; c.lineWidth = 2.6; c.lineCap = 'round';
        c.beginPath(); c.moveTo(e.x + 18, e.y + 4); c.lineTo(e.x + 34, e.y + 42); c.lineTo(e.x + 24, e.y + 70); c.lineTo(e.x + 44, e.y + 104); c.lineTo(e.x + 36, e.y + 138); c.stroke();
        c.beginPath(); c.moveTo(e.x + 34, e.y + 42); c.lineTo(e.x + 62, e.y + 56); c.lineTo(e.x + 70, e.y + 84); c.stroke();
        c.beginPath(); c.moveTo(e.x + 58, e.y + 12); c.lineTo(e.x + 70, e.y + 34); c.lineTo(e.x + 60, e.y + 50); c.stroke();
        c.fillStyle = pal.doorGlow; c.globalAlpha = 0.25 + 0.2 * Math.sin(t * 4);
        c.beginPath(); c.moveTo(e.x + 40, e.y + e.h); c.lineTo(e.x + 52, e.y + e.h - 20); c.lineTo(e.x + 64, e.y + e.h); c.closePath(); c.fill();
        c.globalAlpha = 1;
        c.restore();
      }
      break;
    case 'press': drawPress(c, e, pal, t); break;
    case 'belt': drawBelt(c, e, pal, t); break;
    case 'stopSpike': drawStopSpike(c, e, pal, t); break;
    case 'slideSpike': drawSlideSpike(c, e, pal, t); break;
    case 'popBlock': drawPopBlock(c, e, pal); break;
    case 'spring': drawSpring(c, e, pal); break;
    case 'seesaw': drawSeesaw(c, e, pal); break;
    case 'fakeFlag': drawFakeFlag(c, e, pal, t); break;
    case 'uiBlock': drawUiBlock(c, e, pal); break;
    case 'chaser': drawChaser(c, e, pal, t); break;
    case 'door': drawDoor(c, e, pal, t); break;
    case 'star': drawStarEnt(c, e, pal, t); break;
    case 'icicle': drawIcicle(c, e, pal, t); break;
    case 'fallSpike': drawFallSpike(c, e, pal, t); break;
    case 'mirrorSwitch': drawMirrorSwitch(c, e, pal, t); break;
    case 'mirrorZone': drawMirrorZone(c, e, st, pal, t); break;
    case 'gate': drawGate(c, e, pal, t); break;
    case 'ghostPlat': drawGhostPlat(c, e, pal, t); break;
    case 'snowball': drawSnowball(c, e, pal, t); break;
    case 'sizePad': drawSizePad(c, e, pal, t); break;
    case 'cloudPlat': drawCloudPlat(c, e, pal, t); break;
    case 'windZone': drawWindZone(c, e, st, pal, t); break;
    case 'balloon': drawBalloon(c, e, pal, t); break;
    case 'laserGate': drawLaserGate(c, e, pal, t); break;
    case 'fleeKey': drawFleeKey(c, e, pal, t); break;
    case 'fakeEnd': drawFakeEnd(c, e, pal, t); break;
  }
}

// ---------- cat (노란 후드 고양이 — 절차적 벡터 캐릭터: 표정·꼬리·후드끈·귀 반동·스쿼시&스트레치) ----------
// 프로토타입(cat_fig.js)에서 이식. 로컬 좌표: 원점=발밑 중앙, 오른쪽(+x)이 정면, 위(-y). 키 ~72유닛.
const CAT_INK = '#35210F', CAT_YEL = '#F6C13A', CAT_LO = '#D8961C', CAT_HI = '#FFDD7C', CAT_FACE = '#FFF2D2', CAT_EAR = '#FFE3A6';
const CAT_MOUTH = '#7A3226', CAT_TONGUE = '#FF8FA3', CAT_BLUSH = 'rgba(255,128,104,0.42)';

function catFS(c, fill, stroke, lw) {
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 2.6; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
}
function catSmoothPath(c, pts) {
  c.beginPath();
  c.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
    c.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const last = pts[pts.length - 1];
  c.lineTo(last.x, last.y);
}
function catStar4(c, x, y, r, col, rot) {
  c.save(); c.translate(x, y); c.rotate(rot || 0);
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr2 = i % 2 === 0 ? r : r * 0.36;
    const a = i / 8 * TAU - Math.PI / 2;
    if (i === 0) c.moveTo(Math.cos(a) * rr2, Math.sin(a) * rr2); else c.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
  }
  c.closePath(); c.fillStyle = col; c.fill();
  c.restore();
}

// s: { t, vxL, vy, onGround, air, runAmt, runPhase, expr, dead, clear, landK, blink (0..1), sq, apexK }
function drawCatFigure(c, s) {
  const t = s.t || 0;
  const dead = !!s.dead, clear = !!s.clear;
  const runAmt = s.runAmt || 0, rp = s.runPhase || 0;
  const air = !!s.air && !dead;
  const vy = s.vy || 0, vxL = s.vxL || 0;
  const landK = s.landK || 0;
  const expr = dead ? 'dead' : (clear ? 'clear' : (s.expr || 'normal'));
  const panic = expr === 'panic';
  const blinkK = s.blink || 0; // 1 => closed

  c.lineJoin = 'round'; c.lineCap = 'round';

  // ---------- dynamic secondary motion ----------
  const vxN = Math.max(-1, Math.min(1, vxL / 268));
  const vyN = Math.max(-1.3, Math.min(1.3, vy / 800));
  const rising = !s.onGround && vy < -60, falling = !s.onGround && vy > 60;
  const apexK = air && Math.abs(vy) < 140 ? 1 : 0;
  const earOut = Math.max(-0.16, Math.min(0.62,
    landK * 0.75 + Math.max(0, -vy) * 0.00032 + runAmt * Math.sin(rp * 2) * 0.055 + (s.sq != null && s.sq > 0 ? s.sq * 1.1 : 0)
  ));

  // ============================================================
  // 1) TAIL (behind everything)
  // ============================================================
  {
    const sw = vxN * 0.52 + Math.max(-0.5, Math.min(0.5, vy * 0.0005)) * 0.66 + Math.sin(t * 2.5) * 0.10 + runAmt * Math.sin(rp + 0.9) * 0.12;
    let a0 = 2.32 + sw * 0.62;
    let a1 = a0 + 0.72 + sw * 0.34;
    let a2 = a1 + 0.80 + sw * 0.26;
    const L = 9.6;
    const p0 = { x: -13.0, y: -15.5 };
    const p1 = { x: p0.x + Math.cos(a0) * L, y: p0.y + Math.sin(a0) * L };
    const p2 = { x: p1.x + Math.cos(a1) * L, y: p1.y + Math.sin(a1) * L };
    const p3 = { x: p2.x + Math.cos(a2) * L * 0.92, y: p2.y + Math.sin(a2) * L * 0.92 };
    const pts = [p0, p1, p2, p3];
    c.save();
    c.lineCap = 'round'; c.lineJoin = 'round';
    catSmoothPath(c, pts); c.strokeStyle = CAT_INK; c.lineWidth = 9.6; c.stroke();
    catSmoothPath(c, pts); c.strokeStyle = CAT_FACE; c.lineWidth = 5.4; c.stroke();
    // warm tail tip shade + highlight
    c.beginPath(); c.arc(p3.x, p3.y, 2.0, 0, TAU); c.fillStyle = '#FFFFFF'; c.globalAlpha = 0.55; c.fill(); c.globalAlpha = 1;
    c.restore();
  }

  // ============================================================
  // 2) LEGS (cream stubs)
  // ============================================================
  {
    const sw = runAmt ? Math.sin(rp) : 0;
    let flx = 6.6, blx = -7.6, flift = 0, blift = 0;
    if (dead) { flx = 8.5; blx = -9.5; flift = 0; blift = 0; }
    else if (air) {
      if (rising) { flift = 3.4; flx = 8.0; blx = -9.0; blift = 1.2; }
      else if (falling) { flift = 1.6; blift = 2.6; flx = 6.8; blx = -8.4; }
      else { flift = 2.2; blift = 1.4; }
    } else if (s.onGround) {
      flx = 6.6 + sw * 6.2; blx = -7.6 - sw * 6.2;
      flift = Math.max(0, sw) * 3.0; blift = Math.max(0, -sw) * 3.0;
    }
    // back leg
    rr(c, blx - 4.8, -13.4 - blift, 9.6, 13.4, 4.7); catFS(c, CAT_FACE, CAT_INK, 2.5);
    // front leg
    rr(c, flx - 4.8, -13.4 - flift, 9.6, 13.4, 4.7); catFS(c, CAT_FACE, CAT_INK, 2.5);
  }

  // ============================================================
  // 3) HIPS / lower white belly (under hoodie hem)
  // ============================================================
  c.beginPath(); c.ellipse(0, -13.5, 14.6, 9.4, 0, 0, TAU); catFS(c, CAT_FACE, CAT_INK, 2.5);

  // ============================================================
  // 4) ARMS (behind torso? -> drawn after torso so they sit on the sides)
  // ============================================================
  // computed here, drawn later after torso
  function armTargets() {
    const sw = runAmt ? Math.sin(rp) : 0;
    let hL = { x: -17.4, y: -21.5 }, hR = { x: 17.0, y: -21.5 };
    if (dead) { hL = { x: -23.5, y: -27 }; hR = { x: 24.5, y: -27 }; }
    else if (clear) { hL = { x: -21, y: -25 }; hR = { x: 22, y: -52 }; }
    else if (panic) {
      hL = { x: -23, y: -42 + Math.sin(t * 30) * 1.4 };
      hR = { x: 24.5, y: -44 + Math.cos(t * 27) * 1.4 };
    } else if (air) {
      if (rising) { hL = { x: -21, y: -44 }; hR = { x: 22.5, y: -46 }; }
      else if (falling) { hL = { x: -23, y: -41 + Math.sin(t * 24) * 1.5 }; hR = { x: 24, y: -43 + Math.cos(t * 22) * 1.5 }; }
      else { hL = { x: -22.5, y: -35 + Math.sin(t * 9) * 1.0 }; hR = { x: 24, y: -36 + Math.cos(t * 9) * 1.0 }; }
    } else if (runAmt > 0.2) {
      hL = { x: -15.5 - sw * 6.0, y: -23.5 - Math.abs(sw) * 1.5 };
      hR = { x: 15.5 + sw * 6.0, y: -25.0 - Math.abs(sw) * 1.5 };
    } else {
      const br = Math.sin(t * 2.2) * 0.6;
      hL = { x: -17.4, y: -21.5 + br }; hR = { x: 17.0, y: -21.5 + br };
    }
    return [hL, hR];
  }
  const [hL, hR] = armTargets();

  // ============================================================
  // 5) HOODIE TORSO
  // ============================================================
  {
    const lean = runAmt * 0.06 + (rising ? -0.03 : 0);
    c.save();
    c.translate(0, -25); c.rotate(lean); c.translate(0, 25);
    rr(c, -17.2, -38, 34.4, 27.5, 12.5);
    c.fillStyle = CAT_YEL; c.fill();
    // inner shading clipped
    c.save(); c.clip();
    c.fillStyle = CAT_LO; c.globalAlpha = 0.42;
    c.beginPath(); c.ellipse(-8, -12.5, 26, 9, 0, 0, TAU); c.fill();
    c.globalAlpha = 0.35; c.fillStyle = '#FFFFFF';
    c.beginPath(); c.ellipse(-9.5, -32.5, 7, 3.0, -0.35, 0, TAU); c.fill();
    c.globalAlpha = 1;
    // hem line
    c.strokeStyle = CAT_INK; c.globalAlpha = 0.24; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-17, -13.5); c.quadraticCurveTo(0, -10.6, 17, -13.5); c.stroke();
    c.globalAlpha = 1;
    c.restore();
    rr(c, -17.2, -38, 34.4, 27.5, 12.5); c.strokeStyle = CAT_INK; c.lineWidth = 3.0; c.stroke();
    // kangaroo pocket
    c.save(); c.globalAlpha = 0.9;
    c.beginPath(); c.moveTo(-3.5, -21.5); c.lineTo(10.0, -21.5); c.quadraticCurveTo(8.6, -14.8, 5.6, -14.8); c.lineTo(0.9, -14.8); c.quadraticCurveTo(-2.1, -14.8, -3.5, -21.5); c.closePath();
    c.fillStyle = CAT_HI; c.globalAlpha = 0.55; c.fill();
    c.globalAlpha = 0.85; c.strokeStyle = CAT_INK; c.lineWidth = 1.35; c.stroke();
    c.restore();
    c.restore();
  }

  // ============================================================
  // 6) ARMS (drawn over torso sides)
  // ============================================================
  function drawArm(sx, sy, h, side) {
    // sleeve capsule: shoulder -> hand
    c.save();
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(h.x, h.y);
    c.strokeStyle = CAT_INK; c.lineWidth = 11.2; c.stroke();
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(h.x, h.y);
    c.strokeStyle = CAT_YEL; c.lineWidth = 6.2; c.stroke();
    c.restore();
    // paw
    c.beginPath(); c.arc(h.x, h.y, 4.6, 0, TAU); catFS(c, CAT_FACE, CAT_INK, 2.5);
  }
  // ============================================================
  // 7) EARS (behind hood, with bounce)
  // ============================================================
  function drawEar(bx, by, rot, flip) {
    c.save(); c.translate(bx, by); c.rotate(rot); c.scale(flip, 1);
    // outer ear (rounded triangle)
    c.beginPath();
    c.moveTo(-6.2, 4.0); c.lineTo(-3.6, -9.6); c.quadraticCurveTo(-1.4, -13.6, 1.0, -10.2); c.lineTo(6.0, 3.4); c.closePath();
    catFS(c, CAT_YEL, CAT_INK, 3.1);
    // inner ear
    c.beginPath();
    c.moveTo(-2.9, 1.8); c.lineTo(-1.4, -6.6); c.quadraticCurveTo(-0.4, -8.8, 0.7, -6.6); c.lineTo(2.8, 1.4); c.closePath();
    c.fillStyle = CAT_EAR; c.fill();
    c.restore();
  }
  {
    const twitch = (Math.sin(t * 1.7) > 0.985 ? Math.sin(t * 70) * 0.09 : 0);
    drawEar(-10.4, -57.5, -earOut * 0.95 + twitch, 1);
    drawEar(13.2, -59.2, earOut * 0.95 - twitch * 0.6, -1);
  }

  // ============================================================
  // 8) HOOD / HEAD
  // ============================================================
  const HX = 2.6, HY = -43.8, HRX = 21.6, HRY = 19.6;
  {
    c.save();
    c.beginPath(); c.ellipse(HX, HY, HRX, HRY, 0, 0, TAU);
    c.fillStyle = CAT_YEL; c.fill();
    c.save(); c.clip();
    // bottom shading
    c.fillStyle = CAT_LO; c.globalAlpha = 0.45;
    c.beginPath(); c.ellipse(HX - 2, HY + 21.5, 30, 11, 0, 0, TAU); c.fill();
    // top-left gloss
    c.globalAlpha = 0.34; c.fillStyle = '#FFFFFF';
    c.beginPath(); c.ellipse(HX - 8.5, HY - 11.5, 8.2, 3.4, -0.55, 0, TAU); c.fill();
    // soft side shade on right edge
    c.globalAlpha = 0.18; c.fillStyle = CAT_LO;
    c.beginPath(); c.ellipse(HX + 19, HY + 2, 8, 17, 0.15, 0, TAU); c.fill();
    c.restore();
    c.beginPath(); c.ellipse(HX, HY, HRX, HRY, 0, 0, TAU);
    c.strokeStyle = CAT_INK; c.lineWidth = 3.2; c.stroke();
    // hood seam stitch arc on top-left
    c.globalAlpha = 0.55; c.strokeStyle = CAT_LO; c.lineWidth = 1.5;
    c.beginPath(); c.ellipse(HX, HY, HRX - 3.4, HRY - 3.4, 0, Math.PI * 1.05, Math.PI * 1.45); c.stroke();
    c.restore();
  }

  // ============================================================
  // 9) CAT_FACE
  // ============================================================
  const FX = 5.8, FY = -42.6, FRX = 14.5, FRY = 13.5;
  {
    c.save();
    c.beginPath(); c.ellipse(FX, FY, FRX, FRY, 0, 0, TAU);
    c.fillStyle = CAT_FACE; c.fill(); c.strokeStyle = CAT_INK; c.lineWidth = 2.6; c.stroke();
    c.save(); c.clip();
    // inner top shade for depth
    c.fillStyle = CAT_LO; c.globalAlpha = 0.16;
    c.beginPath(); c.ellipse(FX, FY - 17, 20, 8.5, 0, 0, TAU); c.fill();
    c.globalAlpha = 1;
    // cheeks blush
    c.fillStyle = CAT_BLUSH;
    c.beginPath(); c.ellipse(FX - 9.7, FY + 3.6, 2.8, 1.7, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(FX + 9.7, FY + 3.6, 2.8, 1.7, 0, 0, TAU); c.fill();
    c.restore();
    c.restore();
  }

  const eyeY = FY - 2.1, eyeLx = FX - 5.2, eyeRx = FX + 5.2, my = FY + 4.6, mx = FX;
  const ink = CAT_INK;
  // gaze for idle
  const gaze = (s.onGround && runAmt < 0.2 && !dead && !clear && !panic) ? Math.sin(t * 0.9) * 0.42 : 0;
  const jit = panic ? Math.sin(t * 46) * 0.32 : 0;

  // whiskers
  c.save(); c.strokeStyle = CAT_INK; c.lineWidth = 1.0; c.globalAlpha = 0.82; c.lineCap = 'round';
  c.beginPath();
  c.moveTo(FX - 10.6, eyeY - 1.6); c.lineTo(FX - 7.4, eyeY - 1.2);
  c.moveTo(FX - 11.0, eyeY + 2.6); c.lineTo(FX - 7.8, eyeY + 2.3);
  c.moveTo(FX + 10.6, eyeY - 1.6); c.lineTo(FX + 7.4, eyeY - 1.2);
  c.moveTo(FX + 11.0, eyeY + 2.6); c.lineTo(FX + 7.8, eyeY + 2.3);
  c.stroke(); c.restore();

  function eye(x, side) {
    if (dead) {
      c.save(); c.strokeStyle = ink; c.lineWidth = 1.75; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - 2.5, eyeY - 2.6); c.lineTo(x + 2.5, eyeY + 2.6); c.moveTo(x + 2.5, eyeY - 2.6); c.lineTo(x - 2.5, eyeY + 2.6); c.stroke(); c.restore();
      return;
    }
    if (clear) {
      c.save(); c.strokeStyle = ink; c.lineWidth = 1.85; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - 3.0, eyeY + 1.0); c.quadraticCurveTo(x, eyeY - 2.6, x + 3.0, eyeY + 1.0); c.stroke(); c.restore();
      return;
    }
    if (panic) {
      c.beginPath(); c.ellipse(x, eyeY, 3.1, 3.6, 0, 0, TAU); catFS(c, '#FFFFFF', ink, 1.35);
      c.beginPath(); c.arc(x + (side < 0 ? jit : -jit) * 0.8, eyeY + 0.35, 1.05, 0, TAU); c.fillStyle = ink; c.fill();
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(x + 0.35, eyeY - 0.55, 0.38, 0, TAU); c.fill();
      // raised brow
      c.save(); c.strokeStyle = ink; c.lineWidth = 1.25; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - 2.1, eyeY - 5.2); c.lineTo(x + 2.1, eyeY - 5.5); c.stroke(); c.restore();
      return;
    }
    if (blinkK > 0.5) {
      c.save(); c.strokeStyle = ink; c.lineWidth = 1.55; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - 2.35, eyeY + 0.1); c.quadraticCurveTo(x, eyeY + 1.45, x + 2.35, eyeY + 0.1); c.stroke(); c.restore();
      return;
    }
    // dot eyes (normal / run / jump / fall / apex)
    let rx = 2.15, ry = 2.5;
    if (expr === 'jump') { rx = 2.5; ry = 2.95; }
    else if (expr === 'fall') { rx = 2.35; ry = 2.75; }
    c.beginPath(); c.ellipse(x + gaze, eyeY, rx, ry, 0, 0, TAU); c.fillStyle = ink; c.fill();
    if (expr === 'apex') {
      catStar4(c, x + gaze + 0.8, eyeY - 0.9, 1.25, '#FFFFFF', t * 2.2);
    } else {
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(x + gaze + 0.75, eyeY - 0.95, expr === 'jump' ? 0.95 : 0.78, 0, TAU); c.fill();
    }
    if (expr === 'run') {
      // determined brows
      c.save(); c.strokeStyle = ink; c.lineWidth = 1.25; c.lineCap = 'round';
      c.beginPath();
      if (side < 0) { c.moveTo(x - 2.4, eyeY - 3.8); c.lineTo(x + 1.8, eyeY - 3.35); }
      else { c.moveTo(x + 2.4, eyeY - 3.8); c.lineTo(x - 1.8, eyeY - 3.35); }
      c.stroke(); c.restore();
    }
    if (expr === 'fall') {
      c.save(); c.strokeStyle = ink; c.lineWidth = 1.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - 2.1, eyeY - 4.7); c.lineTo(x + 2.1, eyeY - 4.9); c.stroke(); c.restore();
    }
  }
  eye(eyeLx, -1);
  eye(eyeRx, 1);

  // nose
  c.beginPath(); c.ellipse(mx, eyeY + 3.4, 1.95, 1.4, 0, 0, TAU); c.fillStyle = '#DA6E52'; c.fill();
  c.strokeStyle = CAT_INK; c.lineWidth = 0.8; c.stroke();

  // mouth
  c.save();
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (dead) {
    c.beginPath(); c.ellipse(mx, my - 0.2, 2.3, 2.0, 0, 0, TAU); catFS(c, CAT_MOUTH, CAT_INK, 1.15);
    // tongue out
    c.beginPath(); c.moveTo(mx - 1.5, my + 0.4); c.quadraticCurveTo(mx - 1.70, my + 4.3, mx, my + 4.5); c.quadraticCurveTo(mx + 1.7, my + 4.3, mx + 1.5, my + 0.4); c.closePath();
    catFS(c, CAT_TONGUE, CAT_INK, 1.0);
    c.strokeStyle = CAT_INK; c.globalAlpha = 0.5; c.lineWidth = 0.8;
    c.beginPath(); c.moveTo(mx, my + 1.1); c.lineTo(mx, my + 3.2); c.stroke(); c.globalAlpha = 1;
  } else if (clear) {
    c.beginPath();
    c.moveTo(mx - 4.6, my - 1.4); c.quadraticCurveTo(mx, my + 0.4, mx + 4.6, my - 1.4);
    c.quadraticCurveTo(mx + 4.0, my + 5.6, mx, my + 5.6); c.quadraticCurveTo(mx - 4.0, my + 5.6, mx - 4.6, my - 1.4); c.closePath();
    c.fillStyle = CAT_MOUTH; c.fill();
    c.save(); c.clip();
    c.beginPath(); c.ellipse(mx, my + 4.4, 2.7, 1.8, 0, 0, TAU); c.fillStyle = CAT_TONGUE; c.fill();
    c.restore();
    c.strokeStyle = CAT_INK; c.lineWidth = 1.25; c.stroke();
  } else if (panic) {
    c.beginPath(); c.ellipse(mx, my + 1.2, 3.7, 4.1, 0, 0, TAU); catFS(c, '#6E2A22', CAT_INK, 1.25);
    c.save(); c.clip(); c.beginPath(); c.ellipse(mx, my + 4.2, 2.2, 1.4, 0, 0, TAU); c.fillStyle = CAT_TONGUE; c.fill(); c.restore();
    c.beginPath(); c.ellipse(mx, my + 1.2, 3.7, 4.1, 0, 0, TAU); c.strokeStyle = CAT_INK; c.lineWidth = 1.25; c.stroke();
  } else if (expr === 'jump') {
    c.beginPath(); c.ellipse(mx, my + 0.6, 3.0, 3.3, 0, 0, TAU); catFS(c, CAT_MOUTH, CAT_INK, 1.15);
    c.save(); c.clip(); c.beginPath(); c.ellipse(mx, my + 2.9, 1.9, 1.2, 0, 0, TAU); c.fillStyle = CAT_TONGUE; c.fill(); c.restore();
    c.beginPath(); c.ellipse(mx, my + 0.6, 3.0, 3.3, 0, 0, TAU); c.strokeStyle = CAT_INK; c.lineWidth = 1.15; c.stroke();
  } else if (expr === 'apex') {
    c.fillStyle = '#8B3A2C'; c.beginPath(); c.ellipse(mx, my + 0.8, 1.85, 2.1, 0, 0, TAU); c.fill();
    c.strokeStyle = CAT_INK; c.lineWidth = 1.0; c.stroke();
  } else if (expr === 'fall') {
    c.beginPath(); c.ellipse(mx, my + 0.8, 2.05, 2.4, 0, 0, TAU); catFS(c, CAT_MOUTH, CAT_INK, 1.05);
  } else if (expr === 'run') {
    // open small smile
    c.beginPath(); c.moveTo(mx - 2.8, my - 0.2); c.quadraticCurveTo(mx, my + 0.5, mx + 2.8, my - 0.2);
    c.quadraticCurveTo(mx + 2.2, my + 3.0, mx, my + 3.0); c.quadraticCurveTo(mx - 2.2, my + 3.0, mx - 2.8, my - 0.2); c.closePath();
    c.fillStyle = CAT_MOUTH; c.fill(); c.strokeStyle = CAT_INK; c.lineWidth = 1.05; c.stroke();
  } else {
    // gentle w smile
    c.strokeStyle = CAT_INK; c.lineWidth = 1.15;
    c.beginPath(); c.moveTo(mx - 2.6, my - 0.1); c.quadraticCurveTo(mx - 1.3, my + 1.55, mx, my); c.quadraticCurveTo(mx + 1.3, my + 1.55, mx + 2.6, my - 0.1); c.stroke();
  }
  c.restore();

  // ============================================================
  // 9.5) ARMS (in front of hood so raised paws read clearly)
  // ============================================================
  drawArm(-15.2, -31.0, hL, -1);
  drawArm(15.6, -31.0, hR, 1);

  // ============================================================
  // 10) HOOD STRINGS (front, flutter with velocity)
  // ============================================================
  {
    const lift = Math.max(-5.5, Math.min(5.0, vy * 0.0075));
    const trail = Math.max(-6.8, Math.min(6.8, -vxL * 0.032));
    const bases = [{ x: 0.6, y: -27.6 }, { x: 8.0, y: -27.2 }];
    for (let i = 0; i < 2; i++) {
      const b = bases[i], len = 12.5 + i * 0.8;
      const sway = Math.sin(t * 6.5 + i * 1.7) * 0.9 + Math.sin(t * 2.3 + i) * 0.5;
      const tx = b.x + trail * (0.8 + i * 0.28) + sway + (panic ? Math.sin(t * 28 + i) * 1.6 : 0);
      const ty = b.y + len - Math.max(-3.5, lift) * (0.85 + i * 0.15);
      const cx1 = b.x + trail * 0.28, cy1 = b.y + len * 0.55;
      c.save();
      c.beginPath(); c.moveTo(b.x, b.y); c.quadraticCurveTo(cx1, cy1, tx, ty);
      c.strokeStyle = CAT_INK; c.lineWidth = 3.0; c.lineCap = 'round'; c.stroke();
      c.beginPath(); c.moveTo(b.x, b.y); c.quadraticCurveTo(cx1, cy1, tx, ty);
      c.strokeStyle = CAT_FACE; c.lineWidth = 1.45; c.lineCap = 'round'; c.stroke();
      // bead
      c.beginPath(); c.arc(tx, ty + 0.6, 2.05, 0, TAU); catFS(c, CAT_FACE, CAT_INK, 1.35);
      c.restore();
    }
  }

  // ============================================================
  // 11) EMOTE EXTRAS
  // ============================================================
  if (panic && !dead) {
    // sweat drops flying off the hood
    for (let i = 0; i < 2; i++) {
      const ph = (t * 2.6 + i * 0.5) % 1;
      const dx = HX + 22 + ph * 12 - i * 4, dy = HY - 12 - ph * 9 + i * 5 + Math.sin(t * 22 + i) * 1.2;
      const sc = 0.7 + (i ? 0.35 : 0);
      c.save(); c.translate(dx, dy); c.scale(sc, sc); c.rotate(0.5 + i * 0.5);
      c.beginPath(); c.moveTo(0, -4.6); c.quadraticCurveTo(2.9, 0.3, 0, 3.1); c.quadraticCurveTo(-2.9, 0.3, 0, -4.6); c.closePath();
      c.fillStyle = '#9BE7FF'; c.fill(); c.strokeStyle = '#2C7FA3'; c.lineWidth = 1.15; c.stroke();
      c.fillStyle = '#FFFFFF'; c.globalAlpha = 0.8; c.beginPath(); c.arc(-0.8, 0.2, 0.75, 0, TAU); c.fill();
      c.restore();
    }
  }
  if (clear) {
    const sp = [[-18, -63, 4.2, 0.2], [24.5, -65, 3.4, 1.1], [23, -30, 3.0, 2.0], [-14, -30, 2.6, 0.7]];
    for (const [sx, sy, sr, ph] of sp) {
      const k = 0.8 + 0.35 * Math.sin(t * 9 + ph);
      catStar4(c, sx, sy, sr * k, '#FFE066', Math.sin(t * 2 + ph) * 0.4);
      catStar4(c, sx, sy, sr * k * 0.45, '#FFFFFF', Math.sin(t * 2 + ph) * 0.4);
    }
  }
  if (dead) {
    // dizzy orbiting stars
    for (let i = 0; i < 3; i++) {
      const a = t * 6.5 + i * TAU / 3;
      const sx = HX + Math.cos(a) * 13, sy = HY - HRY - 5 + Math.sin(a) * 3.4;
      catStar4(c, sx, sy, 2.9, '#FFE066', a);
      c.strokeStyle = CAT_INK; c.lineWidth = 0.9; c.stroke();
    }
  }
}


// surface directly below the cat (platform-aware shadow; null if far above ground / pit)
function catSurfaceY(p) {
  const st = G.st;
  if (!st) return FY;
  const cx = p.x + p.w / 2, feet = p.y + p.h;
  let best = null;
  for (const so of st.solids) {
    if (cx < so.x - 2 || cx > so.x + so.w + 2) continue;
    if (so.y < feet - 2) continue;
    if (best == null || so.y < best) best = so.y;
  }
  for (const e of st.ents) {
    let ex, ey, ew;
    if (e.type === 'cloudPlat' || e.type === 'ghostPlat') { ex = e.x; ey = e.y; ew = e.w || 100; }
    else if (e.type === 'crumble' || e.type === 'trapdoor' || e.type === 'dropTile') {
      if (e.type === 'trapdoor' && e.state !== 'idle' && e.state !== 'crack') continue;
      if (e.type === 'dropTile' && e.state !== 'solid' && e.state !== 'crack') continue;
      if (e.type === 'crumble' && e.state !== 'idle' && e.state !== 'shake') continue;
      ex = e.x; ey = e.y; ew = e.w;
    } else if (e.type === 'seesaw') { ex = e.px - e.half; ey = e.py; ew = e.half * 2; }
    else continue;
    if (cx < ex - 2 || cx > ex + ew + 2) continue;
    if (ey < feet - 2) continue;
    if (best == null || ey < best) best = ey;
  }
  return best;
}
function drawCat(c, p, t, deadFlag) {
  const cx = p.x + p.w / 2;
  const vsz = p.sz || 1;
  // ground shadow: sits on the surface actually below the cat, thins with height
  if (p.grav > 0 && !p.spin && !deadFlag) {
    const surf = catSurfaceY(p);
    if (surf != null) {
      const gap = surf - (p.y + p.h);
      if (gap < 300) {
        const k = clamp(gap / 260, 0, 1);
        c.save();
        c.fillStyle = 'rgba(26,15,8,' + (0.26 * (1 - k * 0.72)).toFixed(3) + ')';
        c.beginPath(); c.ellipse(cx, surf + 3, 19 * (1 - k * 0.5) * vsz, 4.5 * (1 - k * 0.35) * vsz, 0, 0, TAU); c.fill();
        c.restore();
      }
    }
  }
  const runAmt = (!deadFlag && p.onGround && Math.abs(p.vx) > 40) ? clamp(Math.abs(p.vx) / 210, 0.3, 1) : 0;
  const air = !deadFlag && !p.onGround && !p.fly;
  const isClear = G.mode === 'clear' || G.mode === 'ending';
  let expr = 'normal';
  if (isClear) expr = 'clear';
  else if (p.exprT > 0.05) expr = 'panic';
  else if (air) expr = p.vy < -120 ? 'jump' : (p.vy > 120 ? 'fall' : 'apex');
  else if (runAmt > 0.2) expr = 'run';
  // squash & stretch: spring value + air stretch + apex float
  let sq = p.sq || 0;
  if (air) {
    if (p.vy < -80) sq += clamp(-p.vy / 775, 0, 1.15) * 0.14;
    else if (p.vy > 260) sq += clamp((p.vy - 260) / 800, 0, 1) * 0.095;
    else sq -= 0.06; // apex float: slightly wide & soft
  }
  sq = clamp(sq, -0.48, 0.44);
  let sxK = 1 - sq * 0.72, syK = 1 + sq;
  // ultra-fast respawn pop-in
  if (p.popT > 0) {
    const k = 1 - clamp(p.popT / 0.17, 0, 1);
    const sc = 0.72 + 0.28 * easeOutBack(k);
    sxK *= sc; syK *= sc;
  }
  if (deadFlag) { sxK *= 1.12; syK *= 0.9; }
  const landK = p.landT > 0 ? clamp(p.landT / 0.14, 0, 1) : 0;
  const blinkK = (!deadFlag && p.blink > 0.05) ? 1 : 0;
  const st = {
    t: t, vy: p.vy || 0, vxL: (p.vx || 0) * (p.facing || 1), onGround: !!p.onGround, air: air,
    runAmt: runAmt, runPhase: p.runPhase || 0, expr: expr, dead: !!deadFlag, clear: isClear,
    landK: landK, blink: blinkK, sq: sq,
  };
  c.save();
  if (p.spin) {
    c.translate(cx, p.y + p.h / 2); c.rotate(p.spin); c.translate(0, p.h * 0.5);
    c.scale((p.facing || 1) * sxK * 1.12 * vsz, syK * 1.12 * vsz);
  } else if (p.grav < 0) {
    c.translate(cx, p.y); c.scale((p.facing || 1) * sxK * 1.12 * vsz, -syK * 1.12 * vsz);
  } else {
    c.translate(cx, p.y + p.h); c.scale((p.facing || 1) * sxK * 1.12 * vsz, syK * 1.12 * vsz);
  }
  if (runAmt > 0.4 && !deadFlag) c.rotate(0.05 * runAmt);
  if (p.wallSlide && !deadFlag) c.rotate((p.wallDir || 1) * 0.16);
  if (p.wallKickT > 0 && !deadFlag) c.rotate((p.wallDir || 1) * 0.34 * (p.wallKickT / 0.24));
  if (deadFlag) c.rotate(Math.sin((p.deadT || 0) * 70) * 0.12);
  if (isClear && !deadFlag && G.mode === 'clear') {
    const ck = clamp((G.clearT || 0) / 0.72, 0, 1);
    c.translate(0, -Math.abs(Math.sin(ck * Math.PI * 2.0)) * 7);
    c.rotate(Math.sin(ck * Math.PI * 4.0) * 0.05);
  }
  if (expr === 'normal' || expr === 'blink') { const br = Math.sin(t * 3.1) * 0.012; c.scale(1 + br * 0.7, 1 - br); }
  drawCatFigure(c, st);
  c.restore();
}

// ---------- fx draw ----------
function drawFx(c, front) {
  const fx = G.fx;
  for (let i = 0; i < fx.length; i++) {
    const f = fx[i];
    const k = clamp(f.life / f.max, 0, 1);
    if (front) {
      if (f.k === 'spark') {
        const spd = Math.hypot(f.vx, f.vy) || 1;
        const len = clamp(spd * 0.075, 7, 24);
        const ex = f.x - f.vx / spd * len, ey = f.y - f.vy / spd * len;
        c.globalAlpha = clamp(k * 1.9, 0, 1); c.lineCap = 'round';
        c.strokeStyle = '#8A4A08'; c.lineWidth = 2.3 * k + 1.8;
        c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(ex, ey); c.stroke();
        c.strokeStyle = f.color; c.lineWidth = 1.5 * k + 0.7;
        c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(ex, ey); c.stroke();
        c.globalAlpha = 1;
        continue;
      }
      if (f.k !== 'conf') continue;
      c.save(); c.translate(f.x, f.y); c.rotate(f.rot);
      c.globalAlpha = clamp(f.life * 3, 0, 1);
      c.fillStyle = f.color; c.fillRect(-f.w / 2, -f.h / 2, f.w, f.h);
      c.restore();
    } else {
      if (f.k === 'conf' || f.k === 'spark') continue;
      if (f.k === 'burst') {
        const rr2 = lerp(f.r0, f.r1, easeOutCubic(1 - k));
        const n = f.n || 10;
        c.save(); c.translate(f.x, f.y); c.rotate(f.rot + (1 - k) * 0.5);
        c.globalAlpha = clamp(k * 1.5, 0, 1);
        c.beginPath();
        for (let j = 0; j < n * 2; j++) {
          const rad = j % 2 === 0 ? rr2 : rr2 * 0.56, a = j / (n * 2) * TAU;
          if (j === 0) c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); else c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        c.closePath(); c.fillStyle = f.color; c.fill();
        c.strokeStyle = f.color2 || '#35210F'; c.lineWidth = 2.6; c.lineJoin = 'round'; c.stroke();
        c.restore();
        continue;
      }
      if (f.k === 'dust' || f.k === 'smoke') {
        c.globalAlpha = k * (f.k === 'smoke' ? 0.75 : 0.88);
        c.fillStyle = f.color; c.beginPath(); c.arc(f.x, f.y, f.r, 0, TAU); c.fill();
      } else if (f.k === 'ring') {
        c.globalAlpha = k * 0.9; c.strokeStyle = f.color; c.lineWidth = 3.2 * k + 1;
        c.beginPath(); c.arc(f.x, f.y, lerp(f.r0, f.r1, 1 - k), 0, TAU); c.stroke();
      } else if (f.k === 'piece' || f.k === 'tile') {
        c.save(); c.translate(f.x, f.y); c.rotate(f.rot); c.globalAlpha = clamp(f.life * 2.4, 0, 1);
        c.fillStyle = f.color;
        if (f.round) { c.beginPath(); c.arc(0, 0, f.w / 2, 0, TAU); c.fill(); }
        else { c.fillRect(-f.w / 2, -f.h / 2, f.w, f.h); }
        if (f.k === 'tile') { c.strokeStyle = G.pal.terrInk; c.lineWidth = 1.8; c.strokeRect(-f.w / 2, -f.h / 2, f.w, f.h); }
        c.restore();
      }
      c.globalAlpha = 1;
    }
  }
}

// ---------- flashlight darkness overlay ----------
let darkBuf = null, darkBufW = 0, darkBufH = 0;
function drawDarkness(c) {
  const p = G.p; if (!p) return;
  const z = G.zoom || 1;
  const px = (p.x + p.w / 2 - G.camX) * scale * z;
  const py = (p.y + p.h / 2 - (250 - 250 / z)) * scale * z;
  const flick = 0.97 + 0.03 * Math.sin(G.time * 11) + 0.02 * Math.sin(G.time * 23.7);
  const rIn = 120 * scale * z * flick, rOut = 450 * scale * z * flick;
  if (!darkBuf || darkBufW !== W || darkBufH !== H) { darkBuf = document.createElement('canvas'); darkBuf.width = W; darkBuf.height = H; darkBufW = W; darkBufH = H; }
  const dc = darkBuf.getContext('2d');
  dc.clearRect(0, 0, W, H);
  const g = dc.createRadialGradient(px, py, rIn * 0.45, px, py, rOut);
  g.addColorStop(0, 'rgba(4,7,14,0)');
  g.addColorStop(0.50, 'rgba(4,7,14,0.26)');
  g.addColorStop(0.80, 'rgba(4,7,14,0.80)');
  g.addColorStop(1, 'rgba(4,7,14,0.94)');
  dc.fillStyle = g; dc.fillRect(0, 0, W, H);
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.drawImage(darkBuf, 0, 0, W, H);
  c.save(); c.globalAlpha = 0.09 + 0.03 * Math.sin(G.time * 2.2); c.strokeStyle = '#FFE9B0'; c.lineWidth = 2;
  c.beginPath(); c.arc(px, py, rIn * 1.02, 0, TAU); c.stroke(); c.restore();
}
// cached radial glow sprites (cheap blits for animated atmosphere glows)
const _glowSpr = {};
function glowSprite(col, a0) {
  const key = col + '|' + a0;
  if (_glowSpr[key]) return _glowSpr[key];
  const sz = 64, cv2 = document.createElement('canvas'); cv2.width = cv2.height = sz;
  const g2 = cv2.getContext('2d');
  const g = g2.createRadialGradient(sz / 2, sz / 2, 1, sz / 2, sz / 2, sz / 2);
  g.addColorStop(0, rgbaCol(col, a0)); g.addColorStop(1, rgbaCol(col, 0));
  g2.fillStyle = g; g2.fillRect(0, 0, sz, sz);
  _glowSpr[key] = cv2; return cv2;
}
// ---------- fake ending credits (3연속 가짜 클리어) ----------
function drawFakeEnding() {
  const f = G.fake; if (!f) return;
  const c = ctx, pal = G.pal, t = f.t;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  const a = clamp(t / 0.25, 0, 1) * (t > 1.62 ? clamp(1 - (t - 1.62) / 0.34, 0, 1) : 1);
  c.save();
  if (a > 0.01) {
    c.globalAlpha = a;
    c.fillStyle = 'rgba(8,5,12,0.88)'; c.fillRect(0, 0, W, H);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (f.idx === 0) {
      c.fillStyle = '#FFE9A8'; c.font = '400 ' + Math.round(clamp(H * 0.16, 30, 60)) + 'px ' + F_TITLE;
      c.fillText('CLEAR!', W / 2, H * 0.22);
      c.fillStyle = '#FFF7E6'; c.font = '400 ' + Math.round(clamp(H * 0.052, 13, 21)) + 'px ' + F_UI;
      c.fillText('30 / 30 완전 정복!', W / 2, H * 0.35);
      const rows = ['인 성 맵 : 최후의 방', '주인공 : 동글순둥 노란 후드 고양이', '함정 설계 : 인성 연구소', '배경 : 5월드 다층 패럴랙스 스튜디오', '특별 출연 : 모든 가시들', '제작 : 말동무 & 태겸', '— THE END —'];
      c.font = '400 ' + Math.round(clamp(H * 0.048, 12, 18)) + 'px ' + F_UI;
      const sc = H * 0.44 + t * H * 0.42;
      for (let i = 0; i < rows.length; i++) {
        const yy = sc + i * H * 0.16;
        if (yy > H * 0.44 && yy < H - 16) c.fillText(rows[i], W / 2, yy);
      }
    } else if (f.idx === 1) {
      const cw = Math.min(W * 0.58, 400), chh = Math.min(H * 0.72, 280);
      RR(c, W / 2 - cw / 2 + 5, H / 2 - chh / 2 + 6, cw, chh, 16); c.fillStyle = 'rgba(0,0,0,0.4)'; c.fill();
      RR(c, W / 2 - cw / 2, H / 2 - chh / 2, cw, chh, 16); c.fillStyle = pal.pill; c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 4; c.stroke();
      c.fillStyle = pal.pillInk; c.font = '400 ' + Math.round(clamp(H * 0.12, 24, 44)) + 'px ' + F_TITLE;
      c.fillText('인성 통과!', W / 2, H / 2 - chh * 0.2);
      c.font = '400 ' + Math.round(clamp(H * 0.05, 13, 19)) + 'px ' + F_UI;
      c.fillText('30개의 방을 모두 빠져나왔다', W / 2, H / 2 + chh * 0.05);
      c.fillText('총 사망 ' + G.deaths + '회 · 완벽하다?', W / 2, H / 2 + chh * 0.2);
    } else {
      c.fillStyle = '#FFE9A8'; c.font = '400 ' + Math.round(clamp(H * 0.14, 26, 52)) + 'px ' + F_TITLE;
      c.fillText('THE END', W / 2, H * 0.34);
      c.fillStyle = '#FFF7E6'; c.font = '400 ' + Math.round(clamp(H * 0.052, 13, 19)) + 'px ' + F_UI;
      c.fillText('정말.. 끝났습니다', W / 2, H * 0.52);
      c.fillText('여러분의 멘탈을 기리는 밤', W / 2, H * 0.64);
    }
  }
  if (t > 1.56 && t < 1.95) {
    c.globalAlpha = 0.55; c.fillStyle = '#FF3B30'; c.fillRect(0, H * 0.2 + Math.sin(t * 90) * 10, W, 6);
    c.fillStyle = '#5CE1FF'; c.fillRect(0, H * 0.62, W, 4);
  }
  if (t >= 1.9) {
    const aw = clamp((3.45 - t) / 0.35, 0, 1);
    c.globalAlpha = aw;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(8,5,12,0.45)'; c.fillRect(0, H * 0.80, W, H * 0.14);
    c.fillStyle = '#FFF7E6'; c.font = '400 ' + Math.round(clamp(H * 0.062, 14, 24)) + 'px ' + F_TITLE;
    c.fillText('가시를 피해!!', W / 2, H * 0.87);
  }
  c.restore();
}

// ---------- world render ----------
function drawWorld() {
  const c = ctx, st = G.st, pal = G.pal;
  const z = G.zoom || 1;
  // ---- 4-layer parallax background (5 world art sets) + weather particles
  drawBgLayers(c, bgSet, G.camX, z);
  drawBgAnim(c, st, pal, G.camX, G.time);
  // ---- world transform (zoom aware)
  c.setTransform(S * z, 0, 0, S * z, -G.camX * S * z + G.camShakeX * DPR, -(250 - 250 / z) * S * z + G.camShakeY * DPR);
  // baked terrain
  if (terrC) c.drawImage(terrC, -60, 0, terrW, terrH);

  // reversal zone tint (multiple zones)
  if (st.revs && st.revs.length) {
    for (const rv of st.revs) {
      const vis = G.camX + viewW > rv.x0 - 60 && G.camX < rv.x1 + 60;
      if (!vis) continue;
      c.save();
      c.fillStyle = rv.on ? 'rgba(139,92,246,0.20)' : 'rgba(139,92,246,0.07)';
      c.fillRect(rv.x0, 0, rv.x1 - rv.x0, 500);
      c.strokeStyle = '#8B5CF6'; c.lineWidth = 3; c.setLineDash([10, 8]); c.lineDashOffset = -G.time * 42; c.globalAlpha = rv.on ? 0.95 : 0.5;
      for (const bx of [rv.x0, rv.x1]) {
        c.beginPath();
        for (let yy = 70; yy <= 500; yy += 12) { const xx = bx + Math.sin(yy * 0.06 + G.time * 6) * 3; if (yy === 70) c.moveTo(xx, yy); else c.lineTo(xx, yy); }
        c.stroke();
      }
      c.setLineDash([]);
      const mx = (rv.x0 + rv.x1) / 2, my = 104 + Math.sin(G.time * 4) * 3;
      c.globalAlpha = rv.on ? 1 : 0.45;
      c.strokeStyle = '#8B5CF6'; c.lineWidth = 4; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(mx - 26, my - 7); c.lineTo(mx - 8, my - 7); c.lineTo(mx - 15, my - 14); c.moveTo(mx - 8, my - 7); c.lineTo(mx - 15, my);
      c.moveTo(mx + 26, my + 7); c.lineTo(mx + 8, my + 7); c.lineTo(mx + 15, my + 14); c.moveTo(mx + 8, my + 7); c.lineTo(mx + 15, my);
      c.stroke();
      c.restore();
    }
  }

  // entities behind player
  for (const e of st.ents) {
    if (e.type === 'chaser' || e.type === 'uiBlock') continue;
    drawEnt(c, e, st, pal, G.time);
  }
  drawFx(c, false);
  // player
  if (G.p && !G.p.dead) drawCat(c, G.p, G.time);
  else if (G.p && G.p.dead && G.p.deadT < 0.16) drawCat(c, G.p, G.time, true);
  // front (chaser & uiBlock & confetti)
  for (const e of st.ents) {
    if (e.type === 'chaser' || e.type === 'uiBlock') drawEnt(c, e, st, pal, G.time);
  }
  drawFx(c, true);

  // ---- flashlight darkness (정전 주의 / 실험실 폭주)
  if (st.dark && G.p && !G.p.dead) drawDarkness(c);

  // ---- flash
  if (G.flash > 0) {
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.globalAlpha = clamp(G.flash, 0, 1) * 0.55; c.fillStyle = G.flashCol; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
  }
  // ---- grain overlay (screen space)
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (grainPat) { c.globalAlpha = 0.055; c.fillStyle = grainPat; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
}

// ---------- HUD ----------
function drawSkull(c, cx, cy, r, col, hole, halo) {
  // halo outline
  if (halo) {
    c.save(); c.strokeStyle = halo; c.lineWidth = 4.5; c.lineJoin = 'round';
    c.beginPath(); c.arc(cx, cy - r * 0.12, r, 0, TAU); c.stroke();
    rr(c, cx - r * 0.62, cy + r * 0.42, r * 1.24, r * 0.62, r * 0.2); c.stroke();
    c.restore();
  }
  // cranium
  c.fillStyle = col;
  c.beginPath(); c.arc(cx, cy - r * 0.12, r, 0, TAU); c.fill();
  // jaw
  rr(c, cx - r * 0.62, cy + r * 0.42, r * 1.24, r * 0.62, r * 0.2); c.fill();
  // eyes
  c.fillStyle = hole;
  c.beginPath(); c.arc(cx - r * 0.40, cy - r * 0.10, r * 0.26, 0, TAU); c.arc(cx + r * 0.40, cy - r * 0.10, r * 0.26, 0, TAU); c.fill();
  // nose
  c.beginPath(); c.moveTo(cx, cy + r * 0.16); c.lineTo(cx - r * 0.16, cy + r * 0.42); c.lineTo(cx + r * 0.16, cy + r * 0.42); c.closePath(); c.fill();
  // teeth gaps
  c.fillRect(cx - r * 0.05, cy + r * 0.62, r * 0.1, r * 0.4);
  c.fillRect(cx - r * 0.34, cy + r * 0.62, r * 0.1, r * 0.4);
  c.fillRect(cx + r * 0.24, cy + r * 0.62, r * 0.1, r * 0.4);
}
function drawIconGlyph(c, mx, my, kind, extra) {
  if (kind === 'pause') {
    c.beginPath(); c.rect(mx - 6, my - 8, 4.8, 16); c.rect(mx + 1.2, my - 8, 4.8, 16); c.fill(); c.stroke();
  } else if (kind === 'restart') {
    c.beginPath(); c.arc(mx, my, 7.4, -Math.PI * 0.35, Math.PI * 1.35); c.stroke();
    c.beginPath(); c.moveTo(mx + 7.5, my - 10); c.lineTo(mx + 8.4, my - 2.6); c.lineTo(mx + 1.4, my - 4.4); c.closePath(); c.fill();
  } else if (kind === 'sound') {
    c.beginPath(); c.moveTo(mx - 9, my - 3.5); c.lineTo(mx - 4, my - 3.5); c.lineTo(mx + 1, my - 8); c.lineTo(mx + 1, my + 8); c.lineTo(mx - 4, my + 3.5); c.lineTo(mx - 9, my + 3.5); c.closePath(); c.fill(); c.stroke();
    if (extra) {
      c.beginPath(); c.moveTo(mx + 4, my - 5); c.lineTo(mx + 11, my + 5); c.moveTo(mx + 11, my - 5); c.lineTo(mx + 4, my + 5); c.stroke();
    } else {
      c.beginPath(); c.arc(mx + 1, my, 5.5, -0.85, 0.85); c.stroke();
      c.beginPath(); c.arc(mx + 1, my, 9.5, -0.85, 0.85); c.stroke();
    }
  }
}
function drawIconBtn(c, x, y, s, kind, col, extra, halo) {
  c.save();
  c.lineCap = 'round'; c.lineJoin = 'round';
  const mx = x + s / 2, my = y + s / 2;
  if (halo) { c.strokeStyle = halo; c.fillStyle = halo; c.lineWidth = 5.5; drawIconGlyph(c, mx, my, kind, extra); }
  c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2.4; drawIconGlyph(c, mx, my, kind, extra);
  c.restore();
  UI.hits.push({ id: 'hud_' + kind, x: x - 7, y: y - 7, w: s + 14, h: s + 14 });
}
function hudText(c, text, x, y, font, col, halo) {
  c.font = font;
  if (halo) { c.lineJoin = 'round'; c.lineWidth = 5; c.strokeStyle = halo; c.strokeText(text, x, y); }
  c.fillStyle = col; c.fillText(text, x, y);
}
function drawHUD() {
  const c = ctx, pal = G.pal, st = G.st;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  const pad = 14;
  const ink = pal.hud, halo = pal.halo || 'rgba(255,247,234,0.9)';
  // stage number
  c.textAlign = 'left'; c.textBaseline = 'top';
  const f19 = '400 20px ' + F_TITLE;
  c.lineJoin = 'round';
  hudText(c, String(G.stageIdx + 1).padStart(2, '0'), pad, 10, f19, ink, halo);
  // deaths
  const sx = pad + 42;
  const uiShake = st.ents.find(e => e.type === 'uiBlock' && e.state === 'shake');
  const uiHide = st.ents.find(e => e.type === 'uiBlock' && (e.state === 'fall' || (e.state === 'rest' && e.t < 0.67)));
  let mode = 'show', popK = 1;
  if (uiShake) mode = 'shake'; else if (uiHide) mode = 'hidden';
  if (mode === 'shake') {
    const jx = Math.sin(G.time * 72) * 2.6, jy = Math.cos(G.time * 57) * 1.8;
    c.save(); c.translate(jx, jy);
    drawSkull(c, sx + 8, 20, 7.5, pal.danger, pal.terr, halo);
    c.textBaseline = 'middle';
    hudText(c, String(G.deaths), sx + 21, 22, '400 16px ' + F_TITLE, pal.danger, halo);
    c.restore();
  } else if (mode === 'show') {
    const sc = 0.72 + 0.28 * easeOutBack(popK);
    c.save(); c.translate(sx + 8, 22); c.scale(sc, sc); c.translate(-(sx + 8), -22);
    drawSkull(c, sx + 8, 20, 7.5, ink, pal.terr, halo);
    c.textBaseline = 'middle'; c.textAlign = 'left';
    hudText(c, String(G.deaths), sx + 21, 22, '400 16px ' + F_TITLE, ink, halo);
    c.restore();
  }
  // right buttons: [sound] [restart] [pause]
  const bs = 30, by = 10;
  const bx = W - pad - bs;
  drawIconBtn(c, bx, by, bs, 'pause', ink, false, halo);
  drawIconBtn(c, bx - 46, by, bs, 'restart', ink, false, halo);
  drawIconBtn(c, bx - 92, by, bs, 'sound', ink, muted, halo);
  // ---- stage progress bar + golden star indicator
  const pbw = Math.min(W * 0.30, 250), pbh = 7, pbx = (W - pbw) / 2, pby = 14;
  c.save();
  rr(c, pbx - 1.5, pby - 1.5, pbw + 3, pbh + 3, (pbh + 3) / 2); c.fillStyle = halo; c.fill();
  rr(c, pbx, pby, pbw, pbh, pbh / 2); c.fillStyle = 'rgba(0,0,0,0.22)'; c.fill();
  const pr = G.p ? clamp((G.p.x + G.p.w / 2) / st.width, 0, 1) : 0;
  if (pr > 0.01) { rr(c, pbx, pby, Math.max(pbh, pbw * pr), pbh, pbh / 2); c.fillStyle = pal.accent; c.fill(); }
  const stEnt = st.ents.find(e => e.type === 'star');
  if (stEnt) {
    const got = stEnt.taken;
    bgStar4(c, pbx + pbw + 18, pby + pbh / 2, 7.5, got ? '#FFD447' : 'rgba(0,0,0,0.20)', 1);
    c.strokeStyle = got ? pal.hud : halo; c.lineWidth = 1.8; c.beginPath(); c.arc(pbx + pbw + 18, pby + pbh / 2, 9.2, 0, TAU); c.stroke();
  }
  c.restore();
  if (st.slowTime) {
    const frozen = (G.hazScale || 0) === 0;
    const txt = frozen ? '시간 정지' : '시간 진행';
    c.font = '400 ' + Math.round(clamp(H * 0.042, 11, 15)) + 'px ' + F_UI; c.textAlign = 'center'; c.textBaseline = 'top';
    hudText(c, txt, W / 2, pby + 12, c.font, frozen ? pal.accentHi : pal.hud, halo);
  }
}
function drawJoystick() {
  const st = UI.stick; if (!st) return;
  const c = ctx;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.save();
  c.globalAlpha = 0.20; c.strokeStyle = '#ffffff'; c.lineWidth = 3;
  c.beginPath(); c.arc(st.ox, st.oy, 40, 0, TAU); c.stroke();
  c.fillStyle = '#ffffff'; c.globalAlpha = 0.30;
  c.beginPath(); c.arc(st.ox + st.dx * 0.72, st.oy, 15, 0, TAU); c.fill();
  c.restore();
}
function drawBanner() {
  const b = G.banner; if (!b) return;
  const c = ctx, pal = G.pal;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  const tin = clamp(b.t / 0.22, 0, 1);
  const sc = 0.55 + 0.45 * easeOutBack(tin);
  const alpha = b.t > b.dur - 0.22 ? clamp((b.dur - b.t) / 0.22, 0, 1) : 1;
  const bw = Math.min(W * 0.52, 300), bh = clamp(H * 0.24, 62, 92);
  const cx = W / 2 + (b.shake ? Math.sin(G.time * 80) * 4 : 0), cy = H * 0.37;
  c.save();
  c.globalAlpha = alpha;
  c.translate(cx, cy); c.rotate(-0.05); c.scale(sc, sc);
  c.fillStyle = 'rgba(0,0,0,0.25)'; rr(c, -bw / 2 + 6, -bh / 2 + 8, bw, bh, 12); c.fill();
  rr(c, -bw / 2, -bh / 2, bw, bh, 12); c.fillStyle = b.color; c.fill();
  c.strokeStyle = pal.ink; c.lineWidth = 4.5; c.lineJoin = 'round'; c.stroke();
  const textCol = b.color === pal.danger ? '#ffffff' : pal.ink;
  c.fillStyle = textCol; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '400 ' + Math.round(bh * 0.5) + 'px ' + F_TITLE;
  c.fillText(b.text, 0, b.sub ? -bh * 0.08 : 2);
  if (b.sub) { c.font = '400 ' + Math.round(bh * 0.17) + 'px ' + F_UI; c.globalAlpha = alpha * 0.85; c.fillText(b.sub, 0, bh * 0.28); }
  c.restore();
}
function drawToast() {
  const t = G.toast; if (!t) return;
  const c = ctx, pal = G.pal;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  const k = clamp(t.t / 0.14, 0, 1);
  const a = t.t > t.dur - 0.2 ? clamp((t.dur - t.t) / 0.2, 0, 1) : 1;
  c.save(); c.globalAlpha = a;
  c.font = '400 ' + Math.round(H * 0.055) + 'px ' + F_TITLE; c.textAlign = 'center'; c.textBaseline = 'middle';
  const tw = c.measureText(t.text).width + 34, th = Math.round(H * 0.085);
  const tx = W / 2, ty = H * 0.15 - (1 - easeOutCubic(k)) * 8;
  rr(c, tx - tw / 2, ty - th / 2, tw, th, th / 2); c.fillStyle = pal.ink; c.fill();
  c.fillStyle = '#FFF7E6'; c.fillText(t.text, tx, ty + 1);
  c.restore();
}

// ---------- title / select / pause / ending ----------
function drawTitle() {
  const c = ctx, pal = PAL.cream;
  const t = G.time;
  const tset = getBgSet(0, 'cream');
  const tcam = 40 + t * 18;
  drawBgLayers(c, tset, tcam, 1);
  drawBgAnim(c, { id: 0 }, pal, tcam, t);
  c.setTransform(S, 0, 0, S, 0, 0);
  if (titleSceneC) c.drawImage(titleSceneC, -60, 0, viewW + 120, 560);
  // door at right
  drawDoor(c, { x: viewW * 0.80, baseY: FY, mode: 'real', state: 'idle', yOff: 0, legs: 0 }, pal, t);
  // real door must sit slightly lower than the decorative block? draw on floor
  // cat mascot
  const mx = viewW * 0.29;
  const fake = { x: mx - PW / 2, y: FY - PH, w: PW, h: PH, sz: 1, vx: 0, vy: 0, facing: 1, grav: 1, onGround: true, prevGround: true, sq: 0, sqv: 0, landT: 0, popT: 0, exprT: 0, dead: false, deadT: 0, blink: Math.sin(t * 1.7) > 0.97 ? 0.1 : 0, blinkT: 2, runPhase: 0, spin: 0, fly: null };
  // scale up the cat mascot by wrapping in transform
  c.save(); c.translate(mx, FY); c.scale(1.72, 1.72); c.translate(-mx, -FY);
  drawCat(c, fake, t);
  c.restore();
  // grain
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (grainPat) { c.globalAlpha = 0.055; c.fillStyle = grainPat; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
  // ---- UI (CSS px)
  const titleSize = Math.min(H * 0.27, W * 0.125);
  c.fillStyle = pal.ink; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '400 ' + Math.round(titleSize) + 'px ' + F_TITLE;
  c.fillText('인성맵', W / 2, H * 0.265);
  c.font = '400 ' + Math.round(Math.max(12, H * 0.046)) + 'px ' + F_UI;
  c.fillStyle = pal.ink; c.globalAlpha = 0.72;
  c.fillText('30개의 방, 0개의 자비', W / 2, H * 0.265 + titleSize * 0.68);
  c.globalAlpha = 1;
  // buttons
  const anyCleared = STAGE_NAMES.some((_, i) => savedCleared(i));
  let startIdx = 0; for (let i = 0; i < STAGES.length; i++) { if (savedCleared(i)) startIdx = i + 1; } startIdx = Math.min(startIdx, STAGES.length - 1);
  const bw = clamp(W * 0.30, 190, 300), bh = clamp(H * 0.165, 46, 62);
  const bx = W / 2 - bw / 2, by = H * 0.565;
  // primary pill
  rr(c, bx + 5, by + 6, bw, bh, bh / 2); c.fillStyle = 'rgba(46,27,18,0.25)'; c.fill();
  rr(c, bx, by, bw, bh, bh / 2); c.fillStyle = pal.ink; c.fill();
  c.fillStyle = pal.bg; c.font = '400 ' + Math.round(bh * 0.46) + 'px ' + F_TITLE; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(anyCleared ? '계속하기' : '시작', W / 2, by + bh / 2 + 1);
  UI.hits.push({ id: 'start', i: startIdx, x: bx, y: by, w: bw, h: bh });
  // secondary
  const bw2 = bw * 0.86, bh2 = bh * 0.78, bx2 = W / 2 - bw2 / 2, by2 = by + bh + clamp(H * 0.035, 8, 16);
  rr(c, bx2, by2, bw2, bh2, bh2 / 2); c.fillStyle = 'rgba(255,248,234,0.75)'; c.fill();
  c.strokeStyle = pal.ink; c.lineWidth = 2.8; c.stroke();
  c.fillStyle = pal.ink; c.font = '400 ' + Math.round(bh2 * 0.44) + 'px ' + F_UI;
  c.fillText('스테이지 선택', W / 2, by2 + bh2 / 2 + 1);
  UI.hits.push({ id: 'select', x: bx2, y: by2, w: bw2, h: bh2 });
  // hint
  c.font = '400 ' + Math.round(Math.max(10, H * 0.034)) + 'px ' + F_UI;
  c.fillStyle = pal.ink; c.globalAlpha = 0.6;
  c.fillText('← → 이동 · Space 점프 · 모바일: 왼쪽 드래그 / 오른쪽 점프', W / 2, H - Math.max(10, H * 0.045));
  c.globalAlpha = 1;
  // sound
  drawIconBtn(c, W - 14 - 30, 10, 30, 'sound', pal.ink, muted);
}

function fmtDeaths(n) { return String(n); }
function fmtTime(sec, precise) {
  if (!(sec > 0)) return '0.0초';
  if (sec >= 60) {
    const m = Math.floor(sec / 60), s = sec - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(precise ? 2 : 1);
  }
  return sec.toFixed(precise ? 2 : 1) + '초';
}
function drawSelect() {
  const c = ctx, pal = PAL.cream;
  const selW = clamp(G.selWorld | 0, 0, 4);
  const tset = getBgSet(selW, STAGE_PAL[selW * 6]);
  const t = G.time;
  drawBgLayers(c, tset, 30 + t * 8, 1);
  drawBgAnim(c, { id: selW * 6 }, palOf(STAGE_PAL[selW * 6]), 30 + t * 8, t);
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  // dim veil so UI reads cleanly over rich bg
  c.fillStyle = 'rgba(250,244,232,0.42)'; c.fillRect(0, 0, W, H);
  if (grainPat) { c.globalAlpha = 0.045; c.fillStyle = grainPat; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }

  const hdrY = clamp(H * 0.075, 22, 36);
  // back button
  c.save(); c.strokeStyle = pal.ink; c.lineWidth = 3; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(28, hdrY - 8); c.lineTo(18, hdrY); c.lineTo(28, hdrY + 8); c.stroke();
  c.beginPath(); c.moveTo(18, hdrY); c.lineTo(40, hdrY); c.stroke();
  c.restore();
  UI.hits.push({ id: 'back', x: 6, y: hdrY - 22, w: 48, h: 44 });
  c.fillStyle = pal.ink; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '400 ' + Math.round(clamp(H * 0.085, 20, 34)) + 'px ' + F_TITLE;
  c.fillText('스테이지', W / 2, hdrY);

  // stats: cleared / 30, stars, total deaths dark pill
  let total = 0, clearedN = 0, starN = 0;
  for (let i = 0; i < STAGES.length; i++) {
    if (savedCleared(i)) { clearedN++; total += savedBest(i); }
    if (lsGet('s.' + i) === '1') starN++;
  }
  const pillH = Math.max(26, clamp(H * 0.075, 24, 34));
  c.font = '400 ' + Math.round(clamp(H * 0.05, 13, 18)) + 'px ' + F_TITLE;
  const tTxt = String(total);
  const tw2 = c.measureText(tTxt).width;
  const pillW = 34 + tw2 + 14;
  const px0 = W - 14 - pillW, py0 = hdrY - pillH / 2;
  rr(c, px0 + 3, py0 + 4, pillW, pillH, pillH / 2); c.fillStyle = 'rgba(46,27,18,0.28)'; c.fill();
  rr(c, px0, py0, pillW, pillH, pillH / 2); c.fillStyle = pal.ink; c.fill();
  drawSkull(c, px0 + 16, hdrY, 7.5, pal.bg, pal.ink);
  c.fillStyle = pal.bg; c.textAlign = 'left'; c.textBaseline = 'middle';
  c.fillText(tTxt, px0 + 27, hdrY + 1);
  // completion + star text (right side before pill)
  const compTxt = clearedN + '/' + STAGES.length;
  const compFont = '400 ' + Math.round(clamp(H * 0.055, 14, 20)) + 'px ' + F_TITLE;
  c.font = compFont; const cwid = c.measureText(compTxt).width;
  c.fillStyle = pal.ink; c.textAlign = 'right'; c.fillText(compTxt, px0 - 14, hdrY + 1);
  bgStar4(c, px0 - 14 - cwid - 18, hdrY, 8, '#F6B93B', 1);
  c.fillStyle = pal.ink; c.font = '400 ' + Math.round(clamp(H * 0.05, 12, 17)) + 'px ' + F_TITLE; c.textAlign = 'right';
  c.fillText(String(starN), px0 - 14 - cwid - 32, hdrY + 1);

  // world tabs (5)
  const side = Math.max(12, W * 0.032);
  const tabY = hdrY + clamp(H * 0.055, 16, 26) + 4;
  const tabH = clamp(H * 0.10, 28, 40), tgap = Math.max(5, W * 0.008);
  const tabW = (W - side * 2 - tgap * 4) / 5;
  for (let w = 0; w < 5; w++) {
    const x = side + w * (tabW + tgap), active = w === selW;
    const wp = palOf(STAGE_PAL[w * 6]);
    rr(c, x + 2, tabY + 3, tabW, tabH, 10); c.fillStyle = 'rgba(46,27,18,0.20)'; c.fill();
    rr(c, x, tabY, tabW, tabH, 10); c.fillStyle = active ? pal.ink : 'rgba(255,250,240,0.86)'; c.fill();
    c.strokeStyle = pal.ink; c.lineWidth = 2.4; c.stroke();
    if (!active) { c.save(); rr(c, x, tabY, tabW, tabH, 10); c.clip(); c.fillStyle = wp.terr; c.fillRect(x, tabY + tabH - 4, tabW, 4); c.restore(); }
    c.fillStyle = active ? pal.bg : pal.ink; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.font = '400 ' + Math.round(clamp(tabH * 0.40, 11, 15)) + 'px ' + F_UI;
    c.fillText((w + 1) + ' ' + WORLD_SHORT[w], x + 9, tabY + tabH * 0.38);
    let wc = 0, ws = 0;
    for (let i = w * 6; i < w * 6 + 6; i++) { if (savedCleared(i)) wc++; if (lsGet('s.' + i) === '1') ws++; }
    c.font = '400 ' + Math.round(clamp(tabH * 0.30, 9, 12)) + 'px ' + F_UI;
    c.globalAlpha = 0.8;
    c.fillText(wc + '/6  ★' + ws, x + 9, tabY + tabH * 0.76);
    c.globalAlpha = 1;
    if (active) { c.fillStyle = wp.accent; c.beginPath(); c.arc(x + tabW - 13, tabY + tabH * 0.38, 4.6, 0, TAU); c.fill(); }
    UI.hits.push({ id: 'worldTab', wi: w, x, y: tabY - 2.5, w: tabW, h: Math.max(44, tabH) });
  }
  // overall progress bar
  const barY = tabY + tabH + 6, barH = 5;
  rr(c, side, barY, W - side * 2, barH, barH / 2); c.fillStyle = 'rgba(46,27,18,0.20)'; c.fill();
  const fillW = (W - side * 2) * clearedN / STAGES.length;
  if (fillW > 1) { rr(c, side, barY, Math.max(barH, fillW), barH, barH / 2); c.fillStyle = palOf(STAGE_PAL[selW * 6]).accent; c.fill(); }

  // 2×3 big tiles
  const top = barY + barH + clamp(H * 0.022, 6, 12), bottom = H - clamp(H * 0.02, 6, 12);
  const gap = Math.max(6, W * 0.012);
  const tw = (W - side * 2 - gap) / 2;
  const th = (bottom - top - gap * 2) / 3;
  for (let k = 0; k < 6; k++) {
    const i = selW * 6 + k;
    const col = k % 2, row = (k / 2) | 0;
    const x = side + col * (tw + gap), y = top + row * (th + gap);
    const p2 = PAL[STAGE_PAL[i]];
    const unlocked = stageUnlocked(i), cleared = savedCleared(i);
    rr(c, x + 3, y + 4, tw, th, 12); c.fillStyle = pal.shadow; c.fill();
    rr(c, x, y, tw, th, 12); c.fillStyle = p2.bg; c.fill();
    c.save(); rr(c, x, y, tw, th, 12); c.clip();
    // soft layered mini hills behind card
    c.fillStyle = p2.ridge; c.beginPath(); c.ellipse(x + tw * 0.3, y + th * 0.72, tw * 0.55, th * 0.28, 0, 0, TAU); c.fill();
    c.fillStyle = p2.arch; c.beginPath(); c.ellipse(x + tw * 0.82, y + th * 0.7, tw * 0.42, th * 0.24, 0, 0, TAU); c.fill();
    // ground strip
    const stripH = Math.max(12, th * 0.24);
    c.fillStyle = p2.terr; c.fillRect(x, y + th - stripH, tw, stripH);
    c.fillStyle = p2.terrHi; c.fillRect(x, y + th - stripH, tw, 3);
    drawTerrainPattern(c, x, y + th - stripH, tw, stripH, p2);
    // mini door
    const dw = Math.max(12, th * 0.16), dh = dw * 1.42;
    const dx = x + tw * 0.80, dy = y + th - stripH - dh + 2;
    archPath(c, dx, dy, dw, dh); c.fillStyle = p2.doorFrame; c.fill(); c.strokeStyle = p2.terrInk; c.lineWidth = 1.6; c.stroke();
    archPath(c, dx + dw * 0.16, dy + dw * 0.16, dw * 0.68, dh - dw * 0.16); c.fillStyle = p2.doorIn; c.fill();
    c.fillStyle = p2.doorHole; c.beginPath(); c.arc(dx + dw / 2, dy + dh * 0.56, dw * 0.1, 0, TAU); c.fill();
    // cat sprite on strip
    const cx2 = x + tw * 0.60, cy2 = y + th - stripH + 1;
    const cmin = Math.max(24, th * 0.30);
    c.save(); c.translate(cx2, cy2); c.scale(cmin / 74, cmin / 74);
    drawCatFigure(c, { t: G.time + k * 0.6, onGround: true, runAmt: 0, expr: 'normal', blink: Math.sin((G.time + k * 0.9) * 1.4) > 0.985 ? 1 : 0, landK: 0, sq: 0 });
    c.restore();
    c.restore();
    rr(c, x, y, tw, th, 12); c.strokeStyle = pal.ink; c.lineWidth = 2.6; c.stroke();
    // number + name
    const tink = p2.hud;
    c.fillStyle = tink; c.textAlign = 'left'; c.textBaseline = 'top';
    c.font = '400 ' + Math.round(Math.min(th * 0.34, tw * 0.11)) + 'px ' + F_TITLE;
    c.fillText(String(i + 1).padStart(2, '0'), x + 12, y + 8);
    c.font = '400 ' + Math.round(clamp(Math.min(th * 0.145, tw * 0.062), 10, 17)) + 'px ' + F_UI;
    c.textBaseline = 'bottom'; c.fillStyle = tink; c.globalAlpha = 0.85;
    c.fillText(STAGE_NAMES[i], x + 12, y + th - stripH - 6);
    c.globalAlpha = 1;
    // cleared badge + star badge (top-right)
    const br = Math.min(th * 0.12, 12), bx3 = x + tw - br - 8, by3 = y + br + 8;
    if (cleared) {
      c.fillStyle = p2.accent; c.beginPath(); c.arc(bx3, by3, br, 0, TAU); c.fill(); c.strokeStyle = p2.ink; c.lineWidth = 2; c.stroke();
      c.strokeStyle = p2.ink; c.lineWidth = 2.4; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(bx3 - br * 0.45, by3); c.lineTo(bx3 - br * 0.1, by3 + br * 0.36); c.lineTo(bx3 + br * 0.5, by3 - br * 0.34); c.stroke();
    }
    if (lsGet('s.' + i) === '1') {
      const sx3 = cleared ? bx3 - br * 2.1 : bx3;
      bgStar4(c, sx3, by3, br * 0.95, '#FFD447', 1);
      c.strokeStyle = p2.ink; c.lineWidth = 1.8; c.beginPath(); c.arc(sx3, by3, br * 1.15, 0, TAU); c.stroke();
    } else if (unlocked) {
      const sx3 = cleared ? bx3 - br * 2.1 : bx3;
      bgStar4(c, sx3, by3, br * 0.9, 'rgba(0,0,0,0.14)', 1);
      c.strokeStyle = p2.ink; c.globalAlpha = 0.55; c.lineWidth = 1.8; c.beginPath(); c.arc(sx3, by3, br * 1.15, 0, TAU); c.stroke(); c.globalAlpha = 1;
    }
    // cleared record on strip: ☠ 최소 데스 · 최단 시간
    if (cleared) {
      const fs = Math.round(clamp(th * 0.15, 9, 14));
      c.font = '400 ' + fs + 'px ' + F_TITLE; c.textAlign = 'left'; c.textBaseline = 'middle';
      const sk = Math.max(4, stripH * 0.26);
      const syMid = y + th - stripH / 2;
      drawSkull(c, x + 13 + sk, syMid + 1, sk, p2.bg, p2.terr);
      c.fillStyle = p2.bg;
      const dTxt = String(savedBest(i));
      c.fillText(dTxt, x + 17 + sk * 2, syMid + 2);
      const dw = c.measureText(dTxt).width;
      const bt = savedTime(i);
      if (bt > 0) {
        c.fillStyle = p2.bg; c.globalAlpha = 0.92;
        c.fillText('· ' + fmtTime(bt), x + 17 + sk * 2 + dw + fs * 0.3, syMid + 2);
        c.globalAlpha = 1;
      }
    }
    if (!unlocked) {
      rr(c, x, y, tw, th, 12); c.fillStyle = 'rgba(30,22,16,0.60)'; c.fill();
      const lx = x + tw / 2, ly = y + th / 2;
      rr(c, lx - 8, ly - 2, 16, 13, 3); c.fillStyle = '#F4E8D4'; c.fill(); c.strokeStyle = '#2E1B12'; c.lineWidth = 2.2; c.stroke();
      c.beginPath(); c.arc(lx, ly - 3, 5.5, Math.PI, 0); c.stroke();
      c.fillStyle = '#2E1B12'; c.beginPath(); c.arc(lx, ly + 4, 1.8, 0, TAU); c.fill();
    } else {
      UI.hits.push({ id: 'stage', i, x, y, w: tw, h: th });
    }
  }
  // sound button moved to the left cluster so it never overlaps the death-total pill
  drawIconBtn(c, 62, hdrY - 15, 30, 'sound', pal.ink, muted);
}
function drawClearCard() {
  const cs = G.clearStats; if (!cs) return;
  const c = ctx, pal = G.pal;
  const t = G.clearT || 0;
  if (t < 0.30) return;
  const k = clamp((t - 0.30) / 0.22, 0, 1);
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.save();
  c.globalAlpha = k;
  c.fillStyle = 'rgba(12,8,10,' + (0.36 * k).toFixed(3) + ')';
  c.fillRect(0, 0, W, H);
  const cw = Math.min(W * 0.66, 560), chh = Math.min(H * 0.80, 330);
  const cx = W / 2, cy = H / 2;
  const sc = 0.86 + 0.14 * easeOutBack(k);
  c.translate(cx, cy); c.scale(sc, sc); c.translate(-cx, -cy);
  const x0 = cx - cw / 2, y0 = cy - chh / 2;
  rr(c, x0 + 5, y0 + 7, cw, chh, 18); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fill();
  rr(c, x0, y0, cw, chh, 18); c.fillStyle = pal.pill; c.fill();
  c.strokeStyle = pal.ink; c.lineWidth = 3.6; c.stroke();
  // header band
  c.save(); rr(c, x0, y0, cw, chh, 18); c.clip();
  c.fillStyle = pal.accent; c.fillRect(x0, y0, cw, chh * 0.208);
  c.restore();
  c.strokeStyle = pal.ink; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x0, y0 + chh * 0.208); c.lineTo(x0 + cw, y0 + chh * 0.208); c.stroke();
  c.fillStyle = pal.ink; c.textAlign = 'left'; c.textBaseline = 'middle';
  c.font = '400 ' + Math.round(clamp(chh * 0.115, 18, 32)) + 'px ' + F_TITLE;
  c.fillText('STAGE CLEAR', x0 + cw * 0.055, y0 + chh * 0.105);
  c.font = '400 ' + Math.round(clamp(chh * 0.052, 11, 17)) + 'px ' + F_UI;
  c.globalAlpha = k * 0.82; c.textAlign = 'right';
  c.fillText('STAGE ' + String(cs.i + 1).padStart(2, '0') + ' · ' + STAGE_NAMES[cs.i], x0 + cw * 0.945, y0 + chh * 0.11);
  c.globalAlpha = k;
  // 3 stat cells: time / deaths / golden star
  const rowY = y0 + chh * 0.235, rowH = chh * 0.43;
  const padX = cw * 0.05, gap = cw * 0.02;
  const cellW = (cw - padX * 2 - gap * 2) / 3;
  const labFs = Math.round(clamp(chh * 0.048, 10, 15));
  const valFs = Math.round(clamp(chh * 0.10, 17, 28));
  const subFs = Math.round(labFs * 0.92);
  for (let i = 0; i < 3; i++) {
    const cxp = x0 + padX + i * (cellW + gap) + cellW / 2;
    rr(c, cxp - cellW / 2, rowY, cellW, rowH, 12); c.fillStyle = pal.bg; c.fill();
    c.strokeStyle = pal.ink; c.lineWidth = 2; c.globalAlpha = k * 0.85; c.stroke(); c.globalAlpha = k;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = pal.pillInk; c.globalAlpha = k * 0.7;
    c.font = '400 ' + labFs + 'px ' + F_UI;
    c.fillText(['소요 시간', '데스', '황금 별'][i], cxp, rowY + rowH * 0.22);
    c.globalAlpha = k;
    c.font = '400 ' + valFs + 'px ' + F_TITLE;
    if (i === 0) {
      c.fillStyle = pal.pillInk; c.fillText(fmtTime(cs.time, true), cxp, rowY + rowH * 0.58);
      c.font = '400 ' + subFs + 'px ' + F_UI;
      if (cs.newTime) { c.fillStyle = pal.danger; c.fillText('최단 기록!', cxp, rowY + rowH * 0.85); }
      else { c.fillStyle = pal.pillInk; c.globalAlpha = k * 0.62; c.fillText('최단 ' + fmtTime(cs.bestTime), cxp, rowY + rowH * 0.85); c.globalAlpha = k; }
    } else if (i === 1) {
      c.fillStyle = pal.pillInk; c.fillText(String(cs.deaths) + '회', cxp, rowY + rowH * 0.58);
      c.font = '400 ' + subFs + 'px ' + F_UI;
      if (cs.newBest) { c.fillStyle = pal.danger; c.fillText('최소 기록!', cxp, rowY + rowH * 0.85); }
      else { c.fillStyle = pal.pillInk; c.globalAlpha = k * 0.62; c.fillText('최소 ' + cs.best + '회', cxp, rowY + rowH * 0.85); c.globalAlpha = k; }
    } else {
      if (cs.star) {
        c.fillStyle = '#8A5A00'; c.fillText('★ 획득', cxp, rowY + rowH * 0.58);
        c.font = '400 ' + subFs + 'px ' + F_UI; c.fillStyle = pal.pillInk; c.globalAlpha = k * 0.62;
        c.fillText('완벽한 한 판', cxp, rowY + rowH * 0.85); c.globalAlpha = k;
      } else {
        c.fillStyle = pal.pillInk; c.globalAlpha = k * 0.6; c.fillText('☆ 미획득', cxp, rowY + rowH * 0.58);
        c.globalAlpha = k * 0.62; c.font = '400 ' + subFs + 'px ' + F_UI;
        c.fillText('다시 찾아보기', cxp, rowY + rowH * 0.85); c.globalAlpha = k;
      }
    }
  }
  // buttons: next (primary) / retry / stage select — all >= 44px tall
  const bh = Math.max(44, Math.round(clamp(chh * 0.145, 44, 52)));
  const by = y0 + chh * 0.70;
  const bPadX = cw * 0.045, bGap = cw * 0.022;
  const avail = cw - bPadX * 2 - bGap * 2;
  const bw1 = avail * 0.42, bw2 = avail * 0.28, bw3 = avail * 0.30;
  const bx1 = x0 + bPadX, bx2 = bx1 + bw1 + bGap, bx3 = bx2 + bw2 + bGap;
  const nextLabel = G.clearFinal ? '엔딩 보기' : '다음 스테이지';
  rr(c, bx1 + 3, by + 4, bw1, bh, bh / 2); c.fillStyle = 'rgba(46,27,18,0.28)'; c.fill();
  rr(c, bx1, by, bw1, bh, bh / 2); c.fillStyle = pal.ink; c.fill();
  c.fillStyle = pal.pill; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '400 ' + Math.round(bh * 0.42) + 'px ' + F_UI;
  c.fillText(nextLabel, bx1 + bw1 / 2, by + bh / 2 + 1);
  const drawGhost = (gx, gw, label, fs) => {
    rr(c, gx, by, gw, bh, bh / 2); c.fillStyle = 'rgba(255,248,234,0.72)'; c.fill();
    c.strokeStyle = pal.pillInk; c.lineWidth = 2.4; c.stroke();
    c.fillStyle = pal.pillInk; c.font = '400 ' + fs + 'px ' + F_UI; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(label, gx + gw / 2, by + bh / 2 + 1);
  };
  drawGhost(bx2, bw2, '다시 시도', Math.round(bh * 0.40));
  drawGhost(bx3, bw3, '스테이지 선택', Math.round(bh * 0.38));
  c.font = '400 ' + Math.round(clamp(chh * 0.042, 9, 13)) + 'px ' + F_UI; c.fillStyle = pal.pillInk; c.globalAlpha = k * 0.55;
  c.fillText('Enter / 화면 탭 = 다음 스테이지', cx, by + bh + chh * 0.085);
  c.globalAlpha = 1;
  c.restore();
  if (k > 0.55) {
    UI.hits.push({ id: 'clearNext', x: bx1, y: by, w: bw1, h: bh });
    UI.hits.push({ id: 'clearRetry', x: bx2, y: by, w: bw2, h: bh });
    UI.hits.push({ id: 'toSelect', x: bx3, y: by, w: bw3, h: bh });
  }
}
function drawPause() {
  const c = ctx, pal = G.pal;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.fillStyle = 'rgba(10,8,8,0.52)'; c.fillRect(0, 0, W, H);
  const cw = Math.min(W * 0.52, 320), chh = Math.min(H * 0.86, 360);
  const cx = W / 2, cy = H / 2;
  RR(c, cx - cw / 2 + 5, cy - chh / 2 + 6, cw, chh, 16); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fill();
  RR(c, cx - cw / 2, cy - chh / 2, cw, chh, 16); c.fillStyle = pal.pill; c.fill();
  c.strokeStyle = pal.ink; c.lineWidth = 3.4; c.stroke();
  c.fillStyle = pal.pillInk; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '400 ' + Math.round(clamp(H * 0.08, 18, 30)) + 'px ' + F_TITLE;
  c.fillText('일시정지', cx, cy - chh / 2 + chh * 0.15);
  const btnW = cw * 0.76, btnH = clamp(chh * 0.145, 30, 44), gap = clamp(chh * 0.035, 6, 10);
  let by = cy - chh / 2 + chh * 0.29;
  const items = [['resume', '계속하기', true], ['restart', '다시 시작', false], ['toSelect', '스테이지 선택', false], ['toTitle', '타이틀', false]];
  for (const [id, label, primary] of items) {
    const bx = cx - btnW / 2;
    if (primary) { RR(c, bx, by, btnW, btnH, btnH / 2); c.fillStyle = pal.pillInk; c.fill(); }
    else { RR(c, bx, by, btnW, btnH, btnH / 2); c.strokeStyle = pal.pillInk; c.lineWidth = 2.4; c.stroke(); }
    c.fillStyle = primary ? pal.pill : pal.pillInk;
    c.font = '400 ' + Math.round(btnH * 0.44) + 'px ' + F_UI;
    c.fillText(label, cx, by + btnH / 2 + 1);
    UI.hits.push({ id, x: bx, y: by, w: btnW, h: btnH });
    by += btnH + gap;
  }
  drawIconBtn(c, cx + cw / 2 - 44, cy - chh / 2 + 8, 30, 'sound', pal.pillInk, muted);
}
function RR(c, x, y, w, h, r) { rr(c, x, y, w, h, r); }
function drawEnding() {
  const c = ctx, pal = G.pal;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.fillStyle = 'rgba(10,6,10,0.52)'; c.fillRect(0, 0, W, H);
  const cw = Math.min(W * 0.70, 460), chh = Math.min(H * 0.88, 372);
  const cx = W / 2, cy = H / 2;
  RR(c, cx - cw / 2 + 5, cy - chh / 2 + 6, cw, chh, 18); c.fillStyle = 'rgba(0,0,0,0.4)'; c.fill();
  RR(c, cx - cw / 2, cy - chh / 2, cw, chh, 18); c.fillStyle = pal.pill; c.fill();
  c.strokeStyle = pal.ink; c.lineWidth = 4; c.stroke();
  c.fillStyle = pal.pillInk; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '400 ' + Math.round(clamp(H * 0.115, 24, 44)) + 'px ' + F_TITLE;
  c.fillText('30 / 30 완전 정복!', cx, cy - chh * 0.30);
  // golden stars row
  for (let i = 0; i < 5; i++) bgStar4(c, cx + (i - 2) * 30, cy - chh * 0.165, 9, '#F6B93B', 1);
  c.font = '400 ' + Math.round(clamp(H * 0.05, 13, 19)) + 'px ' + F_UI;
  let total = 0, minBest = 999, zeroN = 0;
  for (let i = 0; i < STAGES.length; i++) { const b = savedBest(i); total += b; if (b < minBest) minBest = b; if (b === 0) zeroN++; }
  c.fillText('30개의 방을 모두 빠져나왔다', cx, cy - chh * 0.05);
  drawSkull(c, cx - 62, cy + chh * 0.08, 8.5, pal.pillInk, pal.pill);
  c.fillStyle = pal.pillInk;
  c.font = '400 ' + Math.round(clamp(H * 0.062, 15, 23)) + 'px ' + F_TITLE;
  c.textAlign = 'left'; c.fillText('총 사망 ' + total + '회', cx - 46, cy + chh * 0.083);
  // min-death badge pill
  const badge = '최소 사망 ' + (minBest === 999 ? 0 : minBest) + '회 · 무사망 ' + zeroN + '개';
  c.font = '400 ' + Math.round(clamp(H * 0.046, 11, 17)) + 'px ' + F_UI;
  const bw2 = c.measureText(badge).width + 30, bhh = Math.max(24, clamp(chh * 0.11, 22, 32));
  const bx0 = cx - bw2 / 2, by0 = cy + chh * 0.17;
  RR(c, bx0, by0, bw2, bhh, bhh / 2); c.fillStyle = pal.accent; c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2.4; c.stroke();
  c.fillStyle = pal.ink; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(badge, cx, by0 + bhh / 2 + 1);
  const bw = cw * 0.38, bh = clamp(chh * 0.135, 30, 44), gap = 10;
  const by = cy + chh * 0.30;
  const b1x = cx - bw - gap / 2, b2x = cx + gap / 2;
  RR(c, b1x, by, bw, bh, bh / 2); c.fillStyle = pal.pillInk; c.fill();
  c.fillStyle = pal.pill; c.font = '400 ' + Math.round(bh * 0.40) + 'px ' + F_UI; c.fillText('스테이지 선택', b1x + bw / 2, by + bh / 2 + 1);
  RR(c, b2x, by, bw, bh, bh / 2); c.strokeStyle = pal.pillInk; c.lineWidth = 2.4; c.stroke();
  c.fillStyle = pal.pillInk; c.fillText('타이틀', b2x + bw / 2, by + bh / 2 + 1);
  UI.hits.push({ id: 'toSelect', x: b1x, y: by, w: bw, h: bh });
  UI.hits.push({ id: 'toTitle', x: b2x, y: by, w: bw, h: bh });
}

function render() {
  UI.hits = [];
  if (G.mode === 'title') { drawTitle(); return; }
  if (G.mode === 'select') { drawSelect(); return; }
  drawWorld();
  if (G.mode === 'play' || G.mode === 'clear') drawHUD();
  if (G.mode === 'play') { drawJoystick(); }
  if (G.fake) drawFakeEnding();
  drawBanner();
  drawToast();
  if (G.mode === 'clear') drawClearCard();
  if (G.mode === 'pause') drawPause();
  if (G.mode === 'ending') drawEnding();
}

// ============================================================
// INPUT / LOOP / UI ACTIONS / TEST API
// ============================================================
const keys = Object.create(null);
const pointers = new Map();
let stick = null;
let fontsReady = false;

function updateIN() {
  let left = false, right = false, jumpDown = false;
  if (keys['ArrowLeft'] || keys['KeyA']) left = true;
  if (keys['ArrowRight'] || keys['KeyD']) right = true;
  if (keys['Space'] || keys['ArrowUp'] || keys['KeyW']) jumpDown = true;
  if (stick && Math.abs(stick.dx) > 6) { if (stick.dx > 0) right = true; else left = true; }
  for (const pt of pointers.values()) if (pt.zone === 'jump') jumpDown = true;
  IN.left = left; IN.right = right; IN.jumpDown = jumpDown;
  UI.stick = stick ? { ox: stick.ox, oy: stick.oy, dx: stick.dx } : null;
}

function hitTest(x, y) {
  for (let i = UI.hits.length - 1; i >= 0; i--) {
    const h = UI.hits[i];
    if (x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h) return h;
  }
  return null;
}
function firstStageToPlay() {
  let idx = 0;
  for (let i = 0; i < STAGES.length; i++) if (savedCleared(i)) idx = i + 1;
  return Math.min(idx, STAGES.length - 1);
}
function restartStage() {
  IN.left = IN.right = IN.jumpDown = false; IN.prevJumpDown = false;
  startStage(G.stageIdx);
}
function togglePause() {
  if (G.mode === 'play') { G.mode = 'pause'; sfx('ui'); }
  else if (G.mode === 'pause') { G.mode = 'play'; sfx('ui'); }
}
function toggleMute() {
  muted = !muted; sfx('ui');
  if (!muted) unlockAudio();
  if (AC && BGM.gain) { try { BGM.gain.gain.setTargetAtTime(muted ? 0 : 0.05, AC.currentTime, 0.03); } catch (e) {} }
}
function skipClear() {
  if (G.mode === 'clear' && G.clearT > 0.22) advanceAfterClear();
}
function act(hit) {
  if (!hit) return;
  sfx('ui');
  switch (hit.id) {
    case 'start': startStage(clamp(hit.i || 0, 0, STAGES.length - 1)); break;
    case 'select': G.mode = 'select'; G.selWorld = worldOf(firstStageToPlay()); break;
    case 'back': G.mode = 'title'; break;
    case 'worldTab': G.selWorld = clamp(hit.wi | 0, 0, 4); break;
    case 'stage': startStage(hit.i); break;
    case 'resume': G.mode = 'play'; break;
    case 'restart': case 'hud_restart': restartStage(); break;
    case 'toSelect': G.mode = 'select'; G.st = null; G.p = null; G.selWorld = worldOf(firstStageToPlay()); break;
    case 'toTitle': G.mode = 'title'; G.st = null; G.p = null; break;
    case 'hud_pause': togglePause(); break;
    case 'hud_sound': case 'sound': toggleMute(); break;
    case 'clearNext': advanceAfterClear(); break;
    case 'clearRetry': startStage(G.stageIdx); break;
  }
}

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
  const wasDown = !!keys[e.code];
  keys[e.code] = true;
  unlockAudio();
  if (!wasDown) {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') IN.jumpLatch = true;
    if (e.code === 'KeyM') toggleMute();
    if (G.mode === 'play') {
      if (e.code === 'KeyR') restartStage();
      else if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
    } else if (G.mode === 'pause') {
      if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
    } else if (G.mode === 'clear') {
      if (e.code === 'Enter' || e.code === 'Space') skipClear();
      else if (e.code === 'KeyR') startStage(G.stageIdx);
    } else if (G.mode === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') act({ id: 'start', i: firstStageToPlay() });
    } else if (G.mode === 'select') {
      if (e.code === 'Escape' || e.code === 'Backspace') act({ id: 'back' });
    }
  }
  updateIN();
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
  updateIN();
});
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; pointers.clear(); stick = null; updateIN(); });

cv.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  unlockAudio();
  const x = e.clientX, y = e.clientY;
  if (G.mode === 'title' || G.mode === 'select' || G.mode === 'pause' || G.mode === 'ending') {
    const hit = hitTest(x, y);
    if (hit) act(hit);
    return;
  }
  if (G.mode === 'clear') {
    if (G.clearT > 0.36) { const hit = hitTest(x, y); if (hit && (hit.id === 'clearNext' || hit.id === 'clearRetry' || hit.id === 'toSelect')) { act(hit); return; } }
    skipClear(); return;
  }
  if (G.mode === 'play') {
    const hit = hitTest(x, y);
    if (hit) { act(hit); return; }
    const rightZone = x > W * 0.58;
    if (!rightZone && !stick) {
      stick = { id: e.pointerId, ox: x, oy: y, dx: 0 };
      pointers.set(e.pointerId, { zone: 'stick' });
    } else {
      pointers.set(e.pointerId, { zone: 'jump' });
      IN.jumpLatch = true;
    }
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    updateIN();
  }
});
cv.addEventListener('pointermove', (e) => {
  if (stick && e.pointerId === stick.id) {
    stick.dx = clamp(e.clientX - stick.ox, -44, 44);
    updateIN();
  }
});
function pointerEnd(e) {
  pointers.delete(e.pointerId);
  if (stick && e.pointerId === stick.id) stick = null;
  updateIN();
}
cv.addEventListener('pointerup', pointerEnd);
cv.addEventListener('pointercancel', pointerEnd);
cv.addEventListener('pointerleave', pointerEnd);
cv.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- resize ----------
function resize() {
  W = Math.max(1, window.innerWidth || 844);
  H = Math.max(1, window.innerHeight || 390);
  DPR = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  scale = H / VH;
  viewW = W / scale;
  S = scale * DPR;
  try { ctx.imageSmoothingEnabled = true; } catch (e) {}
  if (!grainPat) makeGrainTile();
  BG_CACHE.clear(); bgSet = null; bgKey = '';
  bakeTitleScene();
  if (G.st && (G.mode === 'play' || G.mode === 'pause' || G.mode === 'clear' || G.mode === 'ending')) {
    bakeStage();
    if (G.p) G.camX = camClampX(G.camX);
  }
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));

// ---------- main loop ----------
const STEP = 1 / 120;
let lastT = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!fontsReady) return;
  let dt = (now - lastT) / 1000; lastT = now;
  if (!isFinite(dt) || dt < 0) dt = 0;
  if (dt > 0.05) dt = 0.05;
  G.time += dt;
  if (G.mode === 'title') G.title.t += dt;
  if (!G.frozen) {
    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard < 10) { fixedStep(STEP); acc -= STEP; guard++; }
    if (acc > STEP) acc = 0;
  } else { acc = 0; }
  render();
}

// ---------- boot ----------
function initGame() {
  resize();
  try {
    const loads = [
      document.fonts.load('400 20px InsungTitle', '인성맵 안전함 테스트 0123456789'),
      document.fonts.load('400 20px InsungUI', '인성맵 시작 스테이지'),
    ];
    Promise.all(loads).then(() => { fontsReady = true; resize(); }).catch(() => { fontsReady = true; resize(); });
  } catch (e) { fontsReady = true; resize(); }
  lastT = performance.now();
  requestAnimationFrame(frame);
}

// ---------- audit helpers ----------
function auditStage(i) {
  const st = STAGES[i]();
  const out = { id: i, name: st.name, width: st.width, signs: [], spikes: st.spikes.length };
  ctx.save();
  ctx.font = '400 21px ' + F_TITLE;
  for (const s of st.signs) {
    const tw = ctx.measureText(s.text).width;
    const bw = Math.max(80, Math.ceil(tw + 40));
    const left = s.x - bw / 2, right = s.x + bw / 2;
    const grounded = st.solids.some(so => Math.abs(so.y - s.surfaceY) < 0.01 && s.x >= so.x && s.x <= so.x + so.w);
    out.signs.push({
      text: s.text, x: s.x, surfaceY: s.surfaceY, grounded,
      bw, tw, pad: Math.round(bw - tw),
      left: Math.round(left), right: Math.round(right),
      xGe180: s.x >= 180, leftGe180: left >= 180,
      fits: tw <= bw - 16,
      onScreenAtStart: left >= 0 && right <= viewW,
    });
  }
  ctx.restore();
  return out;
}

function doorXOf(st) {
  let best = null;
  for (const e of st.ents) if (e.type === 'door' && (e.mode === 'real' || e.mode === 'finalReal') && !e.hidden) { if (best == null) best = e.x; }
  return best;
}
// ---------- test / QA API ----------
window.__IM = {
  get fontsReady() { return fontsReady; },
  get mode() { return G.mode; },
  get stageIdx() { return G.stageIdx; },
  get viewW() { return viewW; },
  get scale() { return scale; },
  stages: STAGE_NAMES,
  palKeys: STAGE_PAL,
  freeze(b) { G.frozen = !!b; if (!b) updateIN(); },
  start(i) { IN.left = IN.right = IN.jumpDown = false; IN.prevJumpDown = false; startStage(i); G.frozen = true; },
  restart() { restartStage(); G.frozen = true; },
  title() { G.mode = 'title'; G.st = null; G.p = null; },
  select() { G.mode = 'select'; G.st = null; G.p = null; },
  pause() { G.mode = 'pause'; },
  resume() { G.mode = 'play'; },
  step(n, inp) {
    n = n || 1;
    for (let k = 0; k < n; k++) {
      if (inp) { IN.left = !!inp.left; IN.right = !!inp.right; IN.jumpDown = !!inp.jump; }
      fixedStep(STEP);
    }
  },
  sim(sec, inp) { this.step(Math.max(1, Math.round(sec * 120)), inp); },
  tapNext() { if (G.mode === 'clear') advanceAfterClear(); },
  state() {
    const p = G.p;
    if (!p) return { mode: G.mode };
    const st = G.st;
    return {
      mode: G.mode, stage: G.stageIdx, x: p.x, y: p.y, vx: p.vx, vy: p.vy,
      cx: p.x + p.w / 2, feet: p.y + p.h, onGround: p.onGround, dead: p.dead, grav: p.grav,
      fly: !!p.fly, onSeesaw: p.onSeesaw, deaths: G.deaths, cleared: G.cleared, clearT: G.clearT,
      camX: G.camX, t: G.simT, rev: !!(st.revs && st.revs.some(r => r.on)),
      banner: G.banner ? G.banner.text : null,
      fc: st.fcs && st.fcs.length ? !!st.fcs[0].started : null,
      cp: G.cp ? Math.round(G.cp.x) : null,
      fcs: st.fcs ? st.fcs.map(f => ({ started: !!f.started, cracked: !!f.cracked, flipped: !!f.flipped, x: f.x })) : [],
      sz: p.sz, szT: p.szT, w: p.w, h: p.h, zoom: G.zoom, icy: !!p.onIce,
      fake: G.fake ? { t: G.fake.t, idx: G.fake.idx, spawned: !!G.fake.spawned } : null,
      haz: G.hazScale || 1, level: G.stageIdx, doorReal: doorXOf(st),
      playT: G.playT, sq: p.sq, wallSlide: !!p.wallSlide, wallT: p.wallT, wallKickT: p.wallKickT || 0,
      clearStats: G.clearStats,
    };
  },
  tp(x, y) {
    const p = G.p; p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.onGround = false; p.prevGround = false; p.onSeesaw = false; p.fly = null; p.jumping = false; p.coyote = 0; p.buffer = 0;
    G.camX = camTarget(true);
  },
  setGrav(g) { G.p.grav = g; },
  ents() {
    const st = G.st; if (!st) return [];
    return st.ents.map(e => ({ type: e.type, x: e.x, y: e.y, x0: e.x0 != null ? e.x0 : e.x, x1: e.x1 != null ? e.x1 : e.x + (e.w || 0), w: e.w, h: e.h, state: e.state, mode: e.mode, hidden: !!e.hidden, active: !!e.active, prog: e.prog, th: e.th, dir: e.dir, headTop: e.headTop, slides: e.slides, fallen: !!e.fallen, bx: e.type === 'uiBlock' ? e.x : e.x + (e.w || 0) / 2, hopT: e.hop ? e.hop.t : null, ph: e.type === 'press' ? (((e.t + e.phase) % e.period) + e.period) % e.period : undefined, period: e.period, curH: e.curH, sy: e.sy, rot: e.rot, t: e.t,
      kind: e.kind, tag: e.tag, open: e.open, on: !!e.on, parity: e.parity, match: e.match, axis: e.axis, wt: e.t, wp: e.period, wph: e.phase, rangeX0: e.rangeX0, rangeX1: e.rangeX1, pressed: !!e.pressed, taken: !!e.taken, landY: e.landY, trigX: e.trigX, scale: e.scale, ox: e.ox, oy: e.oy, amp: e.amp, wdir: e.wdir, gateTag: e.gateTag, solveT: e.solveT, idx: e.idx, r: e.r, vis: e.vis, caught: e.state === 'caught' }));
  },
  audit(i) { return auditStage(i == null ? G.stageIdx : i); },
  auditAll() { const r = []; for (let i = 0; i < STAGES.length; i++) r.push(auditStage(i)); return r; },
  uiHits() { return UI.hits.map(h => ({ id: h.id, x: h.x, y: h.y, w: h.w, h: h.h })); },
  rawStage(i) {
    const st = STAGES[i]();
    return { id: st.id, name: st.name, width: st.width, spawnX: st.spawnX, lowG: st.lowG, dark: st.dark, slowTime: st.slowTime, ice: st.ice, zooms: st.zooms,
      solids: st.solids.map(s => ({ x: s.x, y: s.y, w: s.w, h: s.h, style: s.style })),
      signs: st.signs, spikes: st.spikes,
      revs: st.revs, flips: st.flips, fcs: st.fcs, holes: st.holes,
      ents: st.ents.map(e => ({ type: e.type, x: e.x, y: e.y, px: e.px, py: e.py, w: e.w, h: e.h, mode: e.mode, trigX0: e.trigX0, trigX1: e.trigX1, cornerX: e.cornerX, railX0: e.railX0, railX1: e.railX1, zoneX0: e.zoneX0, zoneX1: e.zoneX1, power: e.power, triggerX: e.triggerX, v0: e.v0, vmax: e.vmax, maxSlides: e.maxSlides, autoStep: e.autoStep, kind: e.kind, tag: e.tag, trigX: e.trigX, landY: e.landY, axis: e.axis, rangeX0: e.rangeX0, rangeX1: e.rangeX1, scale: e.scale, amp: e.amp, period: e.period, onDur: e.onDur, phase: e.phase, match: e.match, x0: e.x0, x1: e.x1 })) };
  },
  unlockAll() { for (let i = 0; i < STAGES.length; i++) { lsSet('c.' + i, '1'); lsSet('b.' + i, 3); } },
  resetSave() { try { for (let i = 0; i < STAGES.length; i++) { localStorage.removeItem(LS_PREFIX + 'c.' + i); localStorage.removeItem(LS_PREFIX + 'b.' + i); localStorage.removeItem(LS_PREFIX + 'd.' + i); localStorage.removeItem(LS_PREFIX + 's.' + i); localStorage.removeItem(LS_PREFIX + 't.' + i); } localStorage.removeItem(LS_PREFIX + 'done'); } catch (e) {} },
  best(i) { return { cleared: savedCleared(i), star: savedStar(i), best: savedBest(i), time: savedTime(i), deaths: savedDeaths(i), unlocked: stageUnlocked(i) }; },
  audio() { return { hasAC: !!AC, state: AC ? AC.state : 'none', unlocked: audioUnlocked, muted, bgmOn: !!(BGM.timer && BGM.gain), bgmTheme: BGM.theme, bgmSteps: BGM.step, bgmGain: BGM.gain ? +BGM.gain.gain.value.toFixed(4) : 0 }; },
  touchZones() {
    const split = W * 0.58;
    return [{ id: 'move', x: 0, y: 0, w: split, h: H }, { id: 'jump', x: split, y: 0, w: W - split, h: H }];
  },
  forceClear() { if (G.st) { const d = G.st.ents.find(e => e.type === 'door' && (e.mode === 'real' || e.mode === 'finalReal') && !e.hidden); clearStage(d || { x: G.p.x, baseY: FY }, G.stageIdx === STAGES.length - 1); } },
  G, IN,
  get colliders() { return COLL.map(c => ({ x: c.x, y: c.y, w: c.w, h: c.h, ent: c.ent ? c.ent.type : null })); },
};

initGame();
})();
