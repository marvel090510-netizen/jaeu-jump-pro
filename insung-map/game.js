/* ============================================================
   인성맵 😈 v16 — LEVEL DEVIL-style minimalist vector reboot
   하나의 응집된 플랫 벡터 아트(외부 이미지 0장) · 12개 수작업 스테이지 · 테마 배경 12종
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
const RESPAWN_T = 0.25;
const HITSTOP_T = 0.045;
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
};
// HUD halo color (keeps tiny flat HUD legible on both light bg and dark ceiling slabs)
for (const k of ['cream', 'mint', 'mustard', 'coral', 'signal', 'plum', 'lavender', 'moss', 'rush']) PAL[k].halo = 'rgba(255,247,234,0.94)';
for (const k of ['moon', 'obsidian', 'finale']) PAL[k].halo = '#140C12';
function palOf(key) { return PAL[key] || PAL.cream; }

// ---------- persistence (localStorage) ----------
const LS_PREFIX = 'insungLD.';
function lsGet(k) { try { return localStorage.getItem(LS_PREFIX + k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(LS_PREFIX + k, String(v)); } catch (e) {} }
function savedCleared(i) { return lsGet('c.' + i) === '1'; }
function savedBest(i) { const v = parseInt(lsGet('b.' + i) || '0', 10); return isFinite(v) ? v : 0; }
function savedDeaths(i) { const v = parseInt(lsGet('d.' + i) || '0', 10); return isFinite(v) ? v : 0; }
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
  }
}
const SFX_VOL = { step: 0.8, jump: 1, land: 1, spike: 1, rise: 1, slide: 1, pressWarn: 0.9, slam: 1, retract: 0.8, spring: 1, doorClose: 1, doorHop: 1, flee: 1, fake: 1, death: 1, respawn: 1, clear: 1, ui: 1, flip: 1, crack: 1, crumble: 1, flag: 0.9, tick: 0.9, thud: 1, boing: 1, gotcha: 1, cp: 1, tilt: 1 };
const SFX_GAP = { step: 110, jump: 50, land: 60, spike: 60, rise: 120, slide: 240, pressWarn: 200, slam: 120, retract: 120, spring: 120, doorClose: 120, doorHop: 120, flee: 300, fake: 300, death: 30, respawn: 100, clear: 400, ui: 40, flip: 200, crack: 90, crumble: 80, flag: 200, tick: 60, thud: 120, boing: 150, gotcha: 200, cp: 150, tilt: 150 };

// ---------- stage builder helpers ----------
function ns(id, name, pal, width) {
  return { id, name, pal, width, solids: [], signs: [], spikes: [], ents: [], lowG: false, spawnX: 60, revs: [], flips: [], fcs: [], holes: [] };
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
const STAGES = [S1, S2, S3, S4, S5, S6, S7, S8, S9, S10, S11, S12];
const STAGE_NAMES = ['첫걸음', '안전 제일', '반대로 뛴다', '도망치는 문', '박자의 압박', '삼지선다', '거꾸로 월드', '달나라 트롤', '배신의 깃발', 'UI의 배신', '질주 본능', '최후의 인성'];
const STAGE_PAL = ['cream', 'mint', 'mustard', 'coral', 'signal', 'plum', 'lavender', 'moon', 'moss', 'obsidian', 'rush', 'finale'];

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
  frozen: false,
  fx: [],
  selIdx: 0,
  ending: { t: 0, confT: 0 },
  title: { t: 0 },
};
const IN = { left: false, right: false, jumpDown: false, prevJumpDown: false, jumpLatch: false };
const COLL = [];

function palOf_(st) { return palOf(st.pal); }

function makePlayer(st) {
  return {
    x: st.spawnX, y: FY - PH, w: PW, h: PH, vx: 0, vy: 0,
    onGround: false, onSeesaw: false, coyote: 0, buffer: 0, jumping: false,
    facing: 1, grav: 1, dead: false, deadT: 0,
    sx: 1, sy: 1, landT: 0, runPhase: 0,
    blink: 0, blinkT: 1.6 + Math.random() * 2.4,
    exprT: 0, invuln: 0,
    fly: null, spin: 0, groundEnt: null, prevGround: false, airT: 0, idleT: 0,
    stepAcc: 0, deadCause: '', hopHop: 0,
  };
}

function camClampX(x) {
  const st = G.st; if (!st) return 0;
  const maxX = st.width - viewW;
  if (maxX <= 0) return maxX / 2;
  return clamp(x, 0, maxX);
}
function camTarget(snap) {
  const p = G.p, st = G.st;
  const look = p.facing * 46 + clamp(p.vx * 0.12, -70, 70);
  return camClampX(p.x + PW / 2 - viewW * 0.40 + look);
}

// ---------- stage lifecycle ----------
function startStage(i) {
  G.stageIdx = i;
  G.st = STAGES[i]();
  G.pal = palOf_(G.st);
  G.p = makePlayer(G.st);
  G.deaths = 0; lsSet('d.' + i, 0);
  G.cp = null;
  G.cleared = false; G.clearT = 0; G.clearFinal = false;
  G.mode = 'play'; G.playT = 0;
  G.fx.length = 0; G.banner = null; G.toast = null;
  G.hitstop = 0; G.shake = 0; G.flash = 0;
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
  G.p = makePlayer(G.st);
  G.cleared = false;
  G.mode = 'play';
  G.hitstop = 0; G.shake = 0; G.banner = null;
  G.fx.length = 0;
  const st = G.st, p = G.p;
  if (G.cp) {
    p.x = clamp(G.cp.x - PW / 2, 2, st.width - 2 - PW);
    p.y = G.cp.y - PH;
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
    }
    for (const fc of st.fcs) if (G.cp.x > fc.x + 20) { fc.started = true; fc.flipped = true; fc.cracked = true; fc.t = 99; }
  }
  G.camX = camTarget(true);
  IN.jumpLatch = false;
  sfx('respawn');
  addRing(p.x + PW / 2, p.y + PH, G.pal.accent, 10, 46, 0.3);
}
function clearStage(e, isFinal) {
  if (G.mode !== 'play') return;
  G.mode = 'clear'; G.cleared = true; G.clearT = 0; G.clearFinal = !!isFinal;
  const i = G.stageIdx;
  lsSet('c.' + i, '1');
  const prevBest = savedBest(i);
  if (prevBest === 0 || G.deaths < prevBest || !lsGet('b.' + i)) lsSet('b.' + i, G.deaths);
  sfx('clear');
  banner('CLEAR!', 1.7, G.pal.accent, false, 'STAGE ' + String(i + 1).padStart(2, '0'));
  confettiBurst(e ? e.x : G.p.x, e ? e.baseY - 70 : G.p.y, 34);
  addRing(e ? e.x : G.p.x + PW / 2, e ? e.baseY - 52 : G.p.y + 17, G.pal.doorGlow, 14, 120, 0.5);
  G.shake = Math.max(G.shake, 3);
  if (isFinal) lsSet('done', '1');
}
function advanceAfterClear() {
  if (G.clearFinal) {
    G.mode = 'ending'; G.ending.t = 0; G.ending.confT = 0;
    G.fx.length = 0;
    return;
  }
  startStage(G.stageIdx + 1);
}

// ---------- fx / particles ----------
function addDust(x, y, n, power) {
  const c = G.pal ? G.pal.terrHi : '#fff';
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI;
    const sp = (20 + Math.random() * 70) * (power || 1);
    G.fx.push({ k: 'dust', x: x + (Math.random() - 0.5) * 16, y: y - 2, vx: Math.cos(a) * sp, vy: -Math.abs(Math.sin(a)) * sp * 0.7 - 6, r: 4 + Math.random() * 6, life: 0.32 + Math.random() * 0.2, max: 0.5, color: c });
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
  const pal = G.pal, cx = p.x + PW / 2, cy = p.y + PH / 2;
  const cols = [pal.cat, pal.catLo, pal.catFace, pal.catInk, pal.cat, pal.catEar];
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
    const sp = 180 + Math.random() * 330;
    G.fx.push({ k: 'piece', x: cx + (Math.random() - 0.5) * 14, y: cy + (Math.random() - 0.5) * 22, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 18, w: 6 + Math.random() * 8, h: 6 + Math.random() * 8, life: 0.5 + Math.random() * 0.25, max: 0.75, color: cols[i % cols.length], round: i % 3 === 0 });
  }
  for (let i = 0; i < 6; i++) {
    G.fx.push({ k: 'smoke', x: cx + (Math.random() - 0.5) * 20, y: cy + (Math.random() - 0.5) * 16, vx: (Math.random() - 0.5) * 90, vy: -30 - Math.random() * 60, r: 8 + Math.random() * 9, life: 0.35 + Math.random() * 0.2, max: 0.55, color: pal.catFace });
  }
  G.fx.push({ k: 'ring', x: cx, y: cy, r0: 10, r1: 74, life: 0.28, max: 0.28, color: '#ffffff' });
  G.fx.push({ k: 'ring', x: cx, y: cy, r0: 4, r1: 44, life: 0.22, max: 0.22, color: pal.danger });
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
  }
  return null;
}
function doorRect(e) { return { x: e.x - 24, y: e.baseY - 90 + (e.yOff || 0), w: 48, h: 90 }; }
function doorTouch(e, p) {
  if (e.hidden || e.fallen) return false;
  const r = doorRect(e);
  return ov2(p.x, p.y, PW, PH, r.x, r.y, r.w, r.h);
}

// ---------- entity updates ----------
function updateEnt(e, st, p, dt) {
  const cx = p.x + PW / 2;
  const pal = G.pal;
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
          if ((p.grav > 0 && p.y + PH > e.y - 46 && p.y + PH <= e.y + 4) ||
              (p.grav < 0 && p.y < e.y + e.h + 46 && p.y >= e.y + e.h - 4)) {
            e.state = 'crack'; e.t = 0; sfx('crack'); p.exprT = Math.max(p.exprT, 0.4);
          }
        }
      } else if (e.state === 'crack') {
        e.t += dt;
        if (e.t >= (e.delay || 0.2)) { e.state = 'open'; e.t = 0; sfx('crumble'); spawnTileHalves(e.x, e.y, e.w, e.h, e); addDust(e.x + e.w / 2, p.grav > 0 ? e.y : e.y + e.h, 8, 1); G.shake = Math.max(G.shake, 4); }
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
      e.t += dt;
      const ph = ((e.t + e.phase) % e.period + e.period) % e.period;
      let top = 140, stt = 'idle';
      if (ph < 0.95) { top = 140; stt = 'idle'; }
      else if (ph < 1.30) { top = 140; stt = 'warn'; }
      else if (ph < 1.42) { const k = (ph - 1.30) / 0.12; top = lerp(140, FY - 84, k * k); stt = 'slam'; }
      else if (ph < 1.56) { top = FY - 84; stt = 'hold'; }
      else if (ph < 1.76) { const k = (ph - 1.56) / 0.20; top = lerp(FY - 84, 140, easeInOutQuad(k)); stt = 'retract'; }
      else { top = 140; stt = 'idle'; }
      if (stt === 'warn' && e.state !== 'warn') sfx('pressWarn');
      if (stt === 'slam' && e.state !== 'slam') { sfx('slam'); G.shake = Math.max(G.shake, Math.abs(e.x - cx) < viewW * 0.5 ? 7 : 3); }
      if (stt === 'hold' && e.state === 'slam') { addDust(e.x - 38, FY, 4, 1.1); addDust(e.x + 38, FY, 4, 1.1); }
      if (stt === 'retract' && e.state === 'hold') sfx('retract');
      e.state = stt; e.prevTop = e.headTop; e.headTop = top;
      if (!p.dead && ov2(p.x, p.y, PW, PH, e.x - 42, e.headTop, 84, 84)) killPlayer('crush');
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
        if (p.onGround && Math.abs(p.vx) < 22 && cx > e.zoneX0 && cx < e.zoneX1) e.stopT += dt; else e.stopT = Math.max(0, e.stopT - dt * 3);
        if (e.stopT >= 0.30) { e.state = 'warn'; e.t = 0; sfx('pressWarn'); }
      } else if (e.state === 'warn') {
        e.t += dt; if (e.t >= 0.14) { e.state = 'fall'; e.vy = 0; sfx('rise'); }
      } else if (e.state === 'fall') {
        e.vy += 3200 * dt; e.y += e.vy * dt;
        if (e.y >= bottomY) { e.y = bottomY; e.state = 'rest'; e.t = 0; sfx('thud'); G.shake = Math.max(G.shake, 6); addDust(e.x + e.w / 2, FY, 10, 1.2); }
      } else if (e.state === 'rest') {
        e.t += dt; if (e.t >= 0.65) { e.state = 'up'; e.t = 0; }
      } else if (e.state === 'up') {
        e.t += dt; const k = clamp(e.t / 0.3, 0, 1); e.y = lerp(bottomY, CY, easeInOutQuad(k)); if (k >= 1) { e.state = 'idle'; e.stopT = 0; }
      }
      if ((e.state === 'fall' || e.state === 'rest') && !p.dead && ov2(p.x, p.y, PW, PH, e.x, e.y, e.w, 46)) killPlayer('spike');
      break;
    }
    case 'slideSpike': {
      if (!p.dead && !p.onGround) e.x = approach(e.x, clamp(cx, e.railX0 + e.w / 2, e.railX1 - e.w / 2), e.speed * dt);
      else e.x = approach(e.x, e.homeX, 140 * dt);
      if (!p.dead && ov2(p.x, p.y, PW, PH, e.x - e.w / 2, e.y, e.w, e.h)) killPlayer('spike');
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
        if (p.x < e.x + e.w && p.x + PW > e.x && p.y + PH > top && p.y + PH < top + 26 && p.y < FY) { p.y = top - PH; if (p.vy > 0) p.vy = 0; }
      }
      break;
    }
    case 'spring': {
      e.compress = Math.max(0, e.compress - dt * 4.5);
      if (!p.dead && p.grav > 0 && p.vy >= 0 && cx > e.x - 4 && cx < e.x + e.w + 4) {
        const f0 = (p.py0 != null ? p.py0 : p.y) + PH, f1 = p.y + PH;
        if (f0 <= e.y + 0.6 && f1 >= e.y - 0.6) {
          p.y = e.y - PH; p.vy = -e.power; p.jumping = true; p.onGround = false; p.coyote = 0; p.sx = 0.8; p.sy = 1.25;
          e.compress = 1; sfx('spring'); addDust(cx, e.y, 4, 0.8); p.exprT = 0.45; G.shake = Math.max(G.shake, 2.5);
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
        if (!p.dead && ov2(p.x, p.y, PW, PH, e.x - e.w / 2, e.y, e.w, e.h)) killPlayer('crush');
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
        e.t += dt; e.v = Math.min(e.vmax, e.v0 + e.acc * e.t); e.x += e.v * dt;
        if (ov2(p.x, p.y, PW, PH, e.x, 0, e.w + 8, 520)) killPlayer('crush');
      }
      break;
    }
    case 'checkpoint': {
      if (!e.active && !p.dead) {
        if (Math.abs(cx - e.x) < 30 && p.y + PH > e.baseY - 320 && p.y < e.baseY + 10) {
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
        e.t += dt; if (e.t >= e.warn) { e.state = 'up'; e.t = 0; sfx('rise', 0.85); addDust(e.x + e.w / 2, FY, 4, 0.7); }
      } else if (e.state === 'up') {
        e.t += dt; if (e.t >= 0.07) { e.state = 'hold'; e.t = 0; }
      } else if (e.state === 'hold') {
        e.t += dt; if (e.t >= e.hold) { e.state = 'down'; e.t = 0; }
      } else if (e.state === 'down') {
        e.t += dt; if (e.t >= 0.14) { e.state = 'idle'; e.t = 0; }
      }
      const ch = e.state === 'up' ? e.h * clamp(e.t / 0.07, 0, 1) : (e.state === 'hold' ? e.h : (e.state === 'down' ? e.h * (1 - clamp(e.t / 0.14, 0, 1)) : 0));
      e.curH = ch;
      if (ch > 10 && !p.dead && ov2(p.x + 4, p.y + 4, PW - 8, PH - 8, e.x + 4, FY - ch, e.w - 8, ch)) killPlayer('spike');
      break;
    }
    case 'tiltSign': {
      if (e.state === 'idle') {
        if (!p.dead && cx > e.trigX && cx < e.x + 40) { e.state = 'tilt'; e.t = 0; sfx('tilt'); }
      } else if (e.state === 'tilt') {
        e.t += dt; e.rot = easeOutQuad(clamp(e.t / 0.30, 0, 1)) * 0.42;
        if (e.t >= 0.30) { e.state = 'fall'; e.t = 0; e.sy = 80; e.vy = 0; sfx('rise', 0.9); p.exprT = Math.max(p.exprT, 0.3); }
      } else if (e.state === 'fall') {
        e.vy += 3400 * dt; e.sy += e.vy * dt;
        const landY = FY - 36;
        if (!p.dead && ov2(p.x + 4, p.y + 4, PW - 8, PH - 8, e.x - 26, e.sy, 52, 36)) killPlayer('spike');
        if (e.sy >= landY) { e.sy = landY; e.state = 'stuck'; e.t = 0; sfx('thud'); G.shake = Math.max(G.shake, 6); addDust(e.x, FY, 6, 1); }
      } else if (e.state === 'stuck') {
        e.t += dt; if (e.t >= 0.55) { e.state = 'retract'; e.t = 0; sfx('retract'); }
      } else if (e.state === 'retract') {
        e.t += dt; const k = clamp(e.t / 0.30, 0, 1); e.sy = lerp(FY - 36, 80, easeInOutQuad(k));
        if (!p.dead && ov2(p.x + 4, p.y + 4, PW - 8, PH - 8, e.x - 26, e.sy, 52, 36)) killPlayer('spike');
        if (k >= 1) e.state = 'done';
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
              const fx1 = e.flyTo != null ? e.flyTo - PW / 2 : 140;
              p.fly = { t: 0, dur: 1.05, x0: p.x, y0: p.y, x1: fx1, y1: FY - PH, apex: 295 };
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
  const cx = p.x + PW / 2;
  // gravity flips (반대로 뛴다)
  if (st.flips && st.flips.length) {
    for (const f of st.flips) {
      if (f.kind === 'ceil') {
        if (p.grav === 1 && cx > f.x0 && cx < f.x1 && p.y > FY + 14) {
          p.grav = -1; sfx('flip'); G.flash = 0.24; G.flashCol = '#ffd166'; G.shake = Math.max(G.shake, 4);
          addRing(cx, p.y + PH, G.pal.accent, 10, 90, 0.36); p.jumping = false; p.coyote = 0; p.exprT = 0.6;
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
  }
}

function killPlayer(cause) {
  if (!G.p || G.p.dead || G.mode !== 'play') return;
  const p = G.p;
  p.dead = true; p.deadT = 0; p.deadCause = cause || 'hit';
  G.deaths++; lsSet('d.' + G.stageIdx, G.deaths);
  G.hitstop = HITSTOP_T;
  G.shake = Math.max(G.shake, cause === 'crush' ? 10 : 6.5);
  G.flash = Math.max(G.flash, 0.14); G.flashCol = '#ffffff';
  spawnDeathFx(p, cause);
  sfx('death');
  if (cause === 'spike') sfx('spike', 0.7);
}
function crackWall(e) {
  if (e.state === 'intact') { e.state = 'crack'; e.t = 0; sfx('crack'); G.p.exprT = Math.max(G.p.exprT, 0.4); G.shake = Math.max(G.shake, 2); }
}

// ---------- main fixed-step simulation ----------
function updatePlay(dt) {
  const st = G.st, p = G.p, pal = G.pal;

  if (G.mode === 'clear') {
    G.clearT += dt;
    for (const e of st.ents) if (e.type === 'press' || e.type === 'slideSpike' || e.type === 'door' || e.type === 'tiltSign' || e.type === 'popSpike') updateEnt(e, st, p, dt);
    if (G.clearT >= 1.75) advanceAfterClear();
    return;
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
      p.sx = 1.22; p.sy = 0.78; p.landT = 0.14; p.exprT = 0.6; G.shake = Math.max(G.shake, 5);
      sfx('land'); addDust(p.x + PW / 2, FY, 10, 1);
    }
    return;
  }

  const cx = p.x + PW / 2;

  // timers
  p.exprT = Math.max(0, p.exprT - dt);
  p.blinkT -= dt; if (p.blinkT <= 0) { p.blink = 0.12; p.blinkT = 2 + Math.random() * 3; } p.blink = Math.max(0, p.blink - dt);
  p.landT = Math.max(0, p.landT - dt);
  if (st.fc) { /* handled in stageLogic */ }

  // input
  const pressed = IN.jumpDown || IN.jumpLatch;
  const jumpEdge = pressed && !IN.prevJumpDown;
  const jumpRelease = !pressed && IN.prevJumpDown;
  const jumpHeld = pressed;
  IN.prevJumpDown = pressed;
  IN.jumpLatch = false;
  if (jumpEdge) p.buffer = BUFFER_T; else p.buffer = Math.max(0, p.buffer - dt);

  let dir = (IN.right ? 1 : 0) - (IN.left ? 1 : 0);

  // reversal zones (거꾸로 월드) — hysteresis per zone
  if (st.revs && st.revs.length) {
    let revOn = false;
    for (const rv of st.revs) {
      if (!rv.on) {
        if (cx > rv.x0 && cx < rv.x1) {
          rv.on = true; rv.t = 0; sfx('flip'); G.flash = 0.24; G.flashCol = '#9d6ef5';
          setToast('좌우 반전!'); addRing(cx, p.y + PH / 2, '#9d6ef5', 10, 84, 0.36);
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

  // horizontal velocity
  const target = dir * MAXV;
  const acc = p.onGround ? (dir !== 0 ? ACC : DEC) : (dir !== 0 ? AIR_ACC : AIR_ACC * 0.35);
  p.vx = approach(p.vx, target, acc * dt);

  // belt carry
  let carry = 0;
  if (p.onGround) {
    for (const e of st.ents) {
      if (e.type === 'belt' && cx > e.x0 && cx < e.x1 && Math.abs((p.y + PH) - FY) < 3) carry += e.dir * e.speed;
    }
  }

  // jump
  if (p.buffer > 0 && p.coyote > 0 && !p.jumping) {
    p.vy = -JUMP_V * p.grav;
    p.jumping = true; p.onGround = false; p.coyote = 0; p.buffer = 0;
    p.sx = 0.86; p.sy = 1.2;
    sfx('jump');
    addDust(cx, p.grav > 0 ? p.y + PH : p.y, 4, 0.6);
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
  for (const c of COLL) {
    if (p.x < c.x + c.w && p.x + PW > c.x && p.y < c.y + c.h && p.y + PH > c.y) {
      if (dx > 0) p.x = c.x - PW; else if (dx < 0) p.x = c.x + c.w;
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
    if (p.x < c.x + c.w && p.x + PW > c.x && p.y < c.y + c.h && p.y + PH > c.y) {
      if (p.grav > 0) {
        if (dy > 0) { p.y = c.y - PH; p.vy = 0; p.onGround = true; p.groundEnt = c.ent || c; }
        else if (dy < 0) { p.y = c.y + c.h; p.vy = 0; }
      } else {
        if (dy < 0) { p.y = c.y + c.h; p.vy = 0; p.onGround = true; p.groundEnt = c.ent || c; }
        else if (dy > 0) { p.y = c.y - PH; p.vy = 0; }
      }
    }
  }

  // seesaw landing / riding (multiple seesaws)
  let ridingSw = false;
  if (p.grav > 0) {
    const scx = p.x + PW / 2;
    for (const sw of st.ents) {
      if (sw.type !== 'seesaw') continue;
      const onSpan = Math.abs(scx - sw.px) <= sw.half;
      const yTop = sw.py + (scx - sw.px) * Math.tan(sw.th);
      const riding = p.onSeesaw && p.groundEnt === sw;
      if (riding) {
        if (!onSpan || preVy < -10) continue;
        if (p.y + PH >= yTop - 8 && p.y + PH <= yTop + 22) { p.y = yTop - PH; p.vy = 0; p.onGround = true; p.groundEnt = sw; ridingSw = true; }
        else if (p.y + PH >= yTop - 8) ridingSw = true;
      } else if (onSpan && preVy >= 0 && !p.onGround && p.y + PH >= yTop - 1 && p.y + PH <= yTop + 22) {
        p.y = yTop - PH; p.vy = 0; p.onGround = true; p.groundEnt = sw; ridingSw = true;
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
        p.sy = clamp(1 - impact / 3600, 0.74, 0.94); p.sx = 2 - p.sy; p.landT = 0.12;
        addDust(cx, p.grav > 0 ? p.y + PH : p.y, Math.min(8, 2 + (impact / 180) | 0), 0.8);
        sfx('land', clamp(impact / 900, 0.4, 1));
        if (impact > 900) G.shake = Math.max(G.shake, 3.5);
      }
    }
    p.coyote = COYOTE_T; p.jumping = false; p.airT = 0;
  } else {
    p.coyote = Math.max(0, p.coyote - dt);
    p.airT += dt;
  }
  p.prevGround = p.onGround;

  // squash & stretch relax
  p.sx = approach(p.sx, 1, dt * 3.4); p.sy = approach(p.sy, 1, dt * 3.4);

  // running animation / step sfx
  if (p.onGround && Math.abs(p.vx) > 40) {
    p.runPhase += dt * (6 + Math.abs(p.vx) * 0.035);
    p.stepAcc += dt * Math.abs(p.vx);
    if (p.stepAcc > 118) { p.stepAcc = 0; sfx('step', 0.55); if (Math.random() < 0.5) addDust(cx - p.facing * 8, p.grav > 0 ? p.y + PH : p.y, 1, 0.35); }
  } else { p.runPhase += dt * 1.2; p.stepAcc = 0; }
  // idle time (for stopSpike etc)
  if (p.onGround && Math.abs(p.vx) < 22) p.idleT += dt; else p.idleT = 0;

  // ---- stage logic + entities
  stageLogic(st, p, dt);
  for (const e of st.ents) updateEnt(e, st, p, dt);
  if (p.dead) return;

  // static spike hazards
  for (const s of st.spikes) {
    if (ov2(p.x + 4, p.y + 4, PW - 8, PH - 8, s.x + 3, s.y + 5, s.w - 6, s.h - 5)) { killPlayer('spike'); return; }
  }
  // out of bounds
  if (p.y > 520 || p.y < -40) { killPlayer('fall'); return; }
  if (p.x < 2) { p.x = 2; p.vx = Math.max(p.vx, 0); }
  if (p.x + PW > st.width - 2) { p.x = st.width - 2 - PW; p.vx = Math.min(p.vx, 0); }
}

function fixedStep(dt) {
  G.simT += dt;
  if (G.toast) { G.toast.t += dt; if (G.toast.t >= G.toast.dur) G.toast = null; }
  if (G.hitstop > 0) { G.hitstop -= dt; updateFx(dt); return; }
  if (G.mode === 'play' || G.mode === 'clear') {
    updatePlay(dt);
    updateFx(dt);
  } else if (G.mode === 'ending') {
    G.ending.t += dt; G.ending.confT += dt;
    if (G.ending.confT > 0.1) { G.ending.confT = 0; confettiBurst(Math.random() * viewW + G.camX, 60, 3); if (G.fx.length > 300) G.fx.splice(0, G.fx.length - 300); }
    updateFx(dt);
  } else {
    updateFx(dt);
  }
  // camera + shake decay (also in non-play)
  if (G.mode === 'play' || G.mode === 'clear') {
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

function bakeBGFor(st, pal, widthWorld, extraWorld, outWpx, outHpx) {
  const theme = st.id | 0;
  const b = document.createElement('canvas');
  b.width = Math.max(2, Math.round(outWpx)); b.height = Math.max(2, Math.round(outHpx));
  const c = b.getContext('2d');
  const k = b.height / 500;
  c.setTransform(k, 0, 0, k, 0, 0);
  const WW = b.width / k;            // bg-space width (world-ish units, y 0..500)
  bgWW = WW;
  const h = 500, w = WW;
  c.fillStyle = pal.bg; c.fillRect(0, 0, w, h);
  const A = (col, a) => { c.save(); c.globalAlpha = a; c.fillStyle = col; c.restore(); };

  // ===== 01 첫걸음 — 따뜻한 햇살 사원 =====
  if (theme === 0) {
    // sun & halo
    const sx = w * 0.72, sy = 168, sr = 104;
    c.fillStyle = pal.sun; c.beginPath(); c.arc(sx, sy, sr, 0, TAU); c.fill();
    c.strokeStyle = pal.archLine; c.lineWidth = 3;
    for (let i = 0; i < 3; i++) { c.globalAlpha = 0.5 - i * 0.12; c.beginPath(); c.arc(sx, sy, sr + 22 + i * 26, 0, TAU); c.stroke(); }
    c.globalAlpha = 0.35; c.strokeStyle = pal.archLine; c.lineWidth = 4;
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.2; c.beginPath(); c.moveTo(sx + Math.cos(a) * (sr + 30), sy + Math.sin(a) * (sr + 30)); c.lineTo(sx + Math.cos(a) * (sr + 70), sy + Math.sin(a) * (sr + 70)); c.stroke(); }
    c.globalAlpha = 1;
    // far mountains
    c.fillStyle = pal.ridge;
    c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w; x += 24) { const y = 330 + 42 * Math.sin(x * 0.006 + 0.8) + 18 * Math.sin(x * 0.017 + 2.1); c.lineTo(x, y); }
    c.lineTo(w, h); c.closePath(); c.fill();
    // temple complex (stepped tiers + colonnade)
    const tx = w * 0.60, ty = 382;
    c.fillStyle = pal.arch;
    for (let i = 0; i < 4; i++) {
      const tw = 330 - i * 58, th = 20;
      c.fillRect(tx - tw / 2 + i * 6, ty - (i + 1) * th, tw, th);
      c.strokeStyle = pal.archLine; c.lineWidth = 2.4; c.strokeRect(tx - tw / 2 + i * 6, ty - (i + 1) * th, tw, th);
    }
    // columns
    c.fillStyle = pal.archLine; c.globalAlpha = 0.85;
    for (let i = 0; i < 6; i++) { const cxp = tx - 110 + i * 44; c.fillRect(cxp - 5, ty - 158, 10, 78); }
    c.globalAlpha = 1;
    // pediment roof
    bgPoly(c, [[tx - 132, ty - 158], [tx, ty - 212], [tx + 132, ty - 158]], pal.arch, pal.archLine, 3);
    bgPoly(c, [[tx - 86, ty - 160], [tx, ty - 194], [tx + 86, ty - 160]], pal.sun, null);
    // top spire
    c.fillStyle = pal.accent; c.beginPath(); c.arc(tx, ty - 226, 8, 0, TAU); c.fill(); c.strokeStyle = pal.archLine; c.lineWidth = 2.4; c.stroke();
    // side pagodas
    for (const [px2, s2] of [[w * 0.20, 0.8], [w * 0.90, 0.66]]) {
      c.fillStyle = pal.arch; c.strokeStyle = pal.archLine; c.lineWidth = 2.4;
      for (let i = 0; i < 3; i++) { const bw2 = (96 - i * 22) * s2; const by2 = 386 - i * 34 * s2; c.fillRect(px2 - bw2 / 2, by2 - 22 * s2, bw2, 22 * s2); c.strokeRect(px2 - bw2 / 2, by2 - 22 * s2, bw2, 22 * s2); }
      c.beginPath(); c.moveTo(px2 - 40 * s2, 386 - 102 * s2); c.lineTo(px2, 386 - 142 * s2); c.lineTo(px2 + 40 * s2, 386 - 102 * s2); c.closePath(); c.fill(); c.stroke();
    }
    // lantern strings
    c.strokeStyle = pal.archLine; c.lineWidth = 1.6; c.globalAlpha = 0.7;
    for (let i = 0; i < 2; i++) { const x0 = i ? w * 0.42 : 0, x1 = i ? w * 0.58 : w * 0.3; c.beginPath(); c.moveTo(x0, 116); c.quadraticCurveTo((x0 + x1) / 2, 150, x1, 122); c.stroke(); }
    c.globalAlpha = 1;
    for (let i = 0; i < 8; i++) { const lx = 40 + i * (w - 80) / 7, ly = 128 + Math.abs(Math.sin(i * 1.3)) * 16; c.fillStyle = pal.accent; c.beginPath(); c.ellipse(lx, ly, 6, 8, 0, 0, TAU); c.fill(); c.strokeStyle = pal.archLine; c.lineWidth = 1.6; c.stroke(); }
    // stylized clouds
    c.fillStyle = '#FAF1E2';
    for (const [cx2, cy2, cw2] of [[w * 0.16, 92, 130], [w * 0.48, 70, 96], [w * 0.86, 104, 118]]) {
      c.beginPath(); c.ellipse(cx2, cy2, cw2 * 0.5, 15, 0, 0, TAU); c.ellipse(cx2 - cw2 * 0.22, cy2 - 9, cw2 * 0.24, 14, 0, 0, TAU); c.ellipse(cx2 + cw2 * 0.2, cy2 - 11, cw2 * 0.28, 16, 0, 0, TAU); c.fill();
    }
    // warm haze near horizon
    c.fillStyle = pal.sun; c.globalAlpha = 0.35; c.fillRect(0, 368, w, 40); c.globalAlpha = 1;
  }
  // ===== 02 안전 제일 — 민트 공장/다리 =====
  else if (theme === 1) {
    // far sawtooth factory row
    c.fillStyle = pal.ridge;
    for (let i = 0; i < 9; i++) {
      const bx = i * 150 - 30, bw2 = 150, bh2 = 120 + (i % 3) * 34;
      c.fillRect(bx, 396 - bh2, bw2, bh2);
      c.beginPath(); c.moveTo(bx, 396 - bh2); c.lineTo(bx + 60, 396 - bh2 - 44); c.lineTo(bx + 60, 396 - bh2); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(bx + 60, 396 - bh2); c.lineTo(bx + 120, 396 - bh2 - 44); c.lineTo(bx + 120, 396 - bh2); c.closePath(); c.fill();
    }
    // chimneys
    for (const cxm of [w * 0.10, w * 0.63, w * 0.95]) {
      c.fillStyle = pal.arch; c.fillRect(cxm - 13, 118, 26, 280);
      c.fillStyle = pal.archLine; c.globalAlpha = 0.75; c.fillRect(cxm - 16, 118, 32, 12); c.fillRect(cxm - 16, 150, 32, 8); c.globalAlpha = 1;
    }
    // truss bridge
    const by = 340;
    c.strokeStyle = pal.archLine; c.lineWidth = 5; c.globalAlpha = 0.9;
    c.beginPath(); c.moveTo(0, by); c.lineTo(w, by); c.moveTo(0, by - 62); c.lineTo(w, by - 62); c.stroke();
    c.lineWidth = 3;
    for (let x = -40; x < w + 60; x += 76) {
      c.beginPath(); c.moveTo(x, by); c.lineTo(x + 38, by - 62); c.lineTo(x + 76, by); c.stroke();
      c.beginPath(); c.moveTo(x + 38, by - 62); c.lineTo(x + 38, by); c.globalAlpha = 0.5; c.stroke(); c.globalAlpha = 0.9;
    }
    c.globalAlpha = 1;
    // bridge piers
    c.fillStyle = pal.arch;
    for (let x = 120; x < w; x += 300) { c.fillRect(x - 16, by, 32, 60); c.strokeStyle = pal.archLine; c.lineWidth = 2.4; c.strokeRect(x - 16, by, 32, 60); }
    // windmill tower (blades animated later at hub)
    const wx = w * 0.80, hubY = 214;
    bgPoly(c, [[wx - 34, 392], [wx - 16, hubY], [wx + 16, hubY], [wx + 34, 392]], pal.arch, pal.archLine, 3);
    c.fillStyle = pal.archLine; c.fillRect(wx - 28, 352, 56, 12);
    c.beginPath(); c.arc(wx, hubY, 15, 0, TAU); c.fillStyle = pal.sun; c.fill(); c.strokeStyle = pal.archLine; c.lineWidth = 3; c.stroke();
    // storage tanks & pipes
    for (const [tx2, r2] of [[w * 0.34, 44], [w * 0.40, 34]]) {
      c.fillStyle = pal.arch; c.beginPath(); c.arc(tx2, 372 - r2, r2, Math.PI, 0); c.lineTo(tx2 + r2, 392); c.lineTo(tx2 - r2, 392); c.closePath(); c.fill();
      c.strokeStyle = pal.archLine; c.lineWidth = 2.6; c.stroke();
      c.beginPath(); c.moveTo(tx2 - r2, 386); c.lineTo(tx2 + r2, 386); c.stroke();
    }
    c.strokeStyle = pal.archLine; c.lineWidth = 7; c.globalAlpha = 0.8;
    c.beginPath(); c.moveTo(0, 300); c.lineTo(w * 0.26, 300); c.lineTo(w * 0.26, 396); c.stroke();
    c.beginPath(); c.moveTo(w * 0.46, 306); c.lineTo(w * 0.68, 306); c.lineTo(w * 0.68, 396); c.stroke();
    c.globalAlpha = 1;
    // small windows
    c.fillStyle = pal.accent; c.globalAlpha = 0.7;
    for (let i = 0; i < 14; i++) c.fillRect(60 + i * 92, 268 + (i % 3) * 14, 12, 12);
    c.globalAlpha = 1;
    c.fillStyle = pal.sun; c.globalAlpha = 0.4; c.fillRect(0, 370, w, 42); c.globalAlpha = 1;
  }
  // ===== 03 반대로 뛴다 — 사막 피라미드·오벨리스크 =====
  else if (theme === 2) {
    const sx = w * 0.24, sy = 200, sr = 92;
    c.fillStyle = pal.sun; c.beginPath(); c.arc(sx, sy, sr, 0, TAU); c.fill();
    c.strokeStyle = pal.archLine; c.lineWidth = 3; c.globalAlpha = 0.5;
    c.beginPath(); c.arc(sx, sy, sr + 26, 0, TAU); c.stroke(); c.beginPath(); c.arc(sx, sy, sr + 54, 0, TAU); c.stroke(); c.globalAlpha = 1;
    // dunes
    c.fillStyle = pal.sun;
    c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 24) c.lineTo(x, 318 + 24 * Math.sin(x * 0.008 + 0.5)); c.lineTo(w, h); c.closePath(); c.fill();
    c.fillStyle = pal.ridge;
    c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 24) c.lineTo(x, 356 + 22 * Math.sin(x * 0.006 + 2.4)); c.lineTo(w, h); c.closePath(); c.fill();
    c.fillStyle = pal.arch;
    c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 24) c.lineTo(x, 392 + 12 * Math.sin(x * 0.01 + 1.2)); c.lineTo(w, h); c.closePath(); c.fill();
    // pyramids
    const pyr = [[w * 0.46, 138, 0.94], [w * 0.62, 104, 0.9], [w * 0.77, 168, 0.84]];
    for (const [px2, ph2, shade] of pyr) {
      const half = ph2 * 1.03, baseY = 392;
      bgPoly(c, [[px2 - half, baseY], [px2, baseY - ph2], [px2 + half, baseY]], pal.archLine, pal.archLine, 2);
      bgPoly(c, [[px2 - half, baseY], [px2, baseY - ph2], [px2 + half * 0.12, baseY]], pal.arch, pal.archLine, 2.4);
      bgPoly(c, [[px2 - half * 0.16, baseY - ph2 * 0.86], [px2, baseY - ph2], [px2 + half * 0.16, baseY - ph2 * 0.86]], pal.accent, pal.archLine, 1.8);
      c.strokeStyle = pal.archLine; c.globalAlpha = 0.4; c.lineWidth = 1.6;
      for (let r2 = 1; r2 < 5; r2++) { const yy = baseY - ph2 * (1 - r2 / 5); const hw = half * (r2 / 5); c.beginPath(); c.moveTo(px2 - hw, yy); c.lineTo(px2 + hw * 0.1, yy); c.stroke(); }
      c.globalAlpha = 1;
    }
    // obelisks
    for (const [ox, oh] of [[w * 0.12, 178], [w * 0.90, 148], [w * 0.05, 128]]) {
      const bw = oh * 0.13, baseY = 392;
      bgPoly(c, [[ox - bw, baseY], [ox - bw * 0.72, baseY - oh], [ox, baseY - oh - bw * 0.8], [ox + bw * 0.72, baseY - oh], [ox + bw, baseY]], pal.arch, pal.archLine, 2.6);
      bgPoly(c, [[ox, baseY], [ox + bw, baseY], [ox + bw * 0.72, baseY - oh], [ox, baseY - oh - bw * 0.8]], pal.archLine, null);
      c.fillStyle = pal.archLine; c.globalAlpha = 0.55;
      for (let i = 0; i < 4; i++) c.fillRect(ox - bw * 0.28, baseY - oh * (0.2 + i * 0.18), bw * 0.56, 4);
      c.globalAlpha = 1;
    }
    // palms
    for (const [px2, s2] of [[w * 0.34, 0.9], [w * 0.68, 0.72]]) {
      const baseY = 394;
      c.strokeStyle = pal.archLine; c.lineWidth = 6 * s2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(px2, baseY); c.quadraticCurveTo(px2 + 10 * s2, baseY - 50 * s2, px2 + 4 * s2, baseY - 92 * s2); c.stroke();
      c.lineWidth = 4 * s2;
      for (let i = 0; i < 5; i++) { const a = -Math.PI * 0.9 + i * 0.45; c.beginPath(); c.moveTo(px2 + 4 * s2, baseY - 92 * s2); c.quadraticCurveTo(px2 + 4 * s2 + Math.cos(a) * 36 * s2, baseY - 96 * s2 + Math.sin(a) * 20 * s2, px2 + 4 * s2 + Math.cos(a) * 54 * s2, baseY - 76 * s2 + Math.sin(a) * 30 * s2); c.stroke(); }
    }
  }
  // ===== 04 도망치는 문 — 코랄 도시 스카이라인·가로등 =====
  else if (theme === 3) {
    const sx = w * 0.30, sy = 220, sr = 96;
    c.fillStyle = pal.sun; c.beginPath(); c.arc(sx, sy, sr, 0, TAU); c.fill();
    // far skyline
    c.fillStyle = pal.ridge;
    for (let i = 0; i < 22; i++) {
      const bx = i * 74 - 20, bw2 = 74, bh2 = 90 + ((i * 53) % 130);
      c.fillRect(bx, 400 - bh2, bw2, bh2);
      if (i % 4 === 0) c.fillRect(bx + 28, 400 - bh2 - 26, 6, 26);
      if (i % 5 === 2) { c.beginPath(); c.moveTo(bx + 10, 400 - bh2); c.lineTo(bx + 37, 400 - bh2 - 30); c.lineTo(bx + 64, 400 - bh2); c.closePath(); c.fill(); }
    }
    // near buildings
    c.fillStyle = pal.arch;
    for (let i = 0; i < 15; i++) {
      const bx = i * 112 - 30, bw2 = 100, bh2 = 60 + ((i * 97 + 40) % 120);
      c.fillRect(bx, 400 - bh2, bw2, bh2);
      c.strokeStyle = pal.archLine; c.lineWidth = 2.2; c.strokeRect(bx, 400 - bh2, bw2, bh2);
      c.fillStyle = pal.sun; c.globalAlpha = 0.85;
      for (let r2 = 0; r2 < 4; r2++) for (let q = 0; q < 3; q++) { const wx2 = bx + 14 + q * 30, wy2 = 400 - bh2 + 16 + r2 * 26; if (wy2 < 386) c.fillRect(wx2, wy2, 14, 14); }
      c.globalAlpha = 1; c.fillStyle = pal.arch;
    }
    // street lamps
    for (let i = 0; i < 6; i++) {
      const lx = 90 + i * (w - 140) / 5, ly = 356;
      c.strokeStyle = pal.ink; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(lx, 400); c.lineTo(lx, ly); c.quadraticCurveTo(lx, ly - 16, lx + 20, ly - 16); c.stroke();
      c.fillStyle = pal.accentHi; c.beginPath(); c.arc(lx + 22, ly - 12, 8, 0, TAU); c.fill();
      c.strokeStyle = pal.ink; c.lineWidth = 2.4; c.stroke();
      c.fillStyle = pal.accent; c.globalAlpha = 0.25; c.beginPath(); c.arc(lx + 22, ly - 12, 22, 0, TAU); c.fill(); c.globalAlpha = 1;
    }
    c.fillStyle = pal.sun; c.globalAlpha = 0.4; c.fillRect(0, 384, w, 32); c.globalAlpha = 1;
  }
  // ===== 05 박자의 압박 — 시그널레드 톱니/기계실 =====
  else if (theme === 4) {
    // wall panels & seams
    c.strokeStyle = pal.archLine; c.lineWidth = 2.4; c.globalAlpha = 0.6;
    for (let x = 0; x < w; x += 146) { c.beginPath(); c.moveTo(x, 70); c.lineTo(x, 400); c.stroke(); }
    for (let y = 130; y < 400; y += 92) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.globalAlpha = 1;
    // rivet rows
    c.fillStyle = pal.archLine; c.globalAlpha = 0.55;
    for (let x = 20; x < w; x += 42) { c.beginPath(); c.arc(x, 82, 3, 0, TAU); c.arc(x, 392, 3, 0, TAU); c.fill(); }
    c.globalAlpha = 1;
    // hazard stripe bands
    for (const yy of [86, 372]) {
      c.save(); c.beginPath(); c.rect(0, yy, w, 14); c.clip();
      c.fillStyle = pal.accent; c.fillRect(0, yy, w, 14);
      c.fillStyle = pal.ink; for (let x = -20; x < w + 20; x += 34) { c.beginPath(); c.moveTo(x, yy + 14); c.lineTo(x + 14, yy + 14); c.lineTo(x + 26, yy); c.lineTo(x + 12, yy); c.closePath(); c.fill(); }
      c.restore();
    }
    // big pipes
    c.strokeStyle = pal.archLine; c.lineWidth = 14; c.globalAlpha = 0.75; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(0, 150); c.lineTo(w * 0.22, 150); c.lineTo(w * 0.22, 232); c.stroke();
    c.beginPath(); c.moveTo(w * 0.72, 150); c.lineTo(w, 150); c.stroke();
    c.beginPath(); c.moveTo(w * 0.50, 340); c.lineTo(w * 0.50, 290); c.lineTo(w * 0.62, 290); c.stroke();
    c.globalAlpha = 1;
    // gauge dial
    for (const [gx, gy, gr] of [[w * 0.36, 190, 34], [w * 0.86, 250, 27]]) {
      c.fillStyle = pal.metal; c.beginPath(); c.arc(gx, gy, gr, 0, TAU); c.fill();
      c.strokeStyle = pal.ink; c.lineWidth = 4; c.stroke();
      c.fillStyle = pal.ink; for (let i = 0; i < 9; i++) { const a = Math.PI * 0.8 + i * Math.PI * 0.15; c.fillRect(gx + Math.cos(a) * gr * 0.72 - 1.5, gy + Math.sin(a) * gr * 0.72 - 1.5, 3, 3); }
      c.fillStyle = pal.danger; c.beginPath(); c.arc(gx, gy, 4, 0, TAU); c.fill();
    }
    // gear mounts
    c.fillStyle = pal.arch; c.globalAlpha = 0.5;
    for (const [gx, gy, gr] of [[w * 0.30, 268, 78], [w * 0.58, 210, 96], [w * 0.88, 300, 60], [w * 0.44, 300, 44]]) { c.beginPath(); c.arc(gx, gy, gr * 0.5, 0, TAU); c.fill(); }
    c.globalAlpha = 1;
    c.fillStyle = pal.sun; c.globalAlpha = 0.3; c.fillRect(0, 396, w, 26); c.globalAlpha = 1;
  }
  // ===== 06 삼지선다 — 플럼 극장 커튼/스포트라이트 =====
  else if (theme === 5) {
    // proscenium arch
    c.fillStyle = pal.arch; c.fillRect(0, 0, w, 62);
    c.strokeStyle = pal.archLine; c.lineWidth = 4; c.strokeRect(0, 58, w, 6);
    // valance scallops
    for (let x = -20; x < w + 40; x += 96) {
      c.beginPath(); c.moveTo(x, 62); c.lineTo(x + 96, 62); c.lineTo(x + 96, 84); c.quadraticCurveTo(x + 48, 120, x, 84); c.closePath();
      c.fillStyle = pal.archLine; c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2.2; c.globalAlpha = 0.5; c.stroke(); c.globalAlpha = 1;
    }
    // side curtains with folds
    for (const side of [0, 1]) {
      const cx0 = side ? w : 0, dir = side ? -1 : 1;
      c.beginPath(); c.moveTo(cx0, 60); c.lineTo(cx0 + dir * (w * 0.17), 60);
      c.quadraticCurveTo(cx0 + dir * (w * 0.13), 230, cx0 + dir * (w * 0.11), 400); c.lineTo(cx0, 400); c.closePath();
      c.fillStyle = pal.arch; c.fill();
      c.strokeStyle = pal.archLine; c.lineWidth = 3; c.stroke();
      for (let i = 1; i <= 4; i++) {
        const fx = cx0 + dir * (w * 0.17) * (i / 5.2);
        c.beginPath(); c.moveTo(fx, 62); c.quadraticCurveTo(fx + dir * 14, 220, fx - dir * 6, 398); c.strokeStyle = pal.archLine; c.lineWidth = 3; c.globalAlpha = 0.6; c.stroke(); c.globalAlpha = 1;
      }
      // gold trim
      c.beginPath(); c.moveTo(cx0 + dir * (w * 0.17), 60); c.quadraticCurveTo(cx0 + dir * (w * 0.13), 230, cx0 + dir * (w * 0.11), 400);
      c.strokeStyle = pal.accent; c.lineWidth = 5; c.globalAlpha = 0.85; c.stroke(); c.globalAlpha = 1;
      // tassel
      c.fillStyle = pal.accent; c.beginPath(); c.arc(cx0 + dir * (w * 0.105), 384, 9, 0, TAU); c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2; c.stroke();
    }
    // stage floor edge
    c.fillStyle = pal.archLine; c.fillRect(0, 398, w, 10);
    c.fillStyle = pal.arch; c.fillRect(0, 408, w, 92);
    // spotlight fixtures
    for (const fx of [w * 0.34, w * 0.5, w * 0.66]) {
      c.fillStyle = pal.metalLo; c.beginPath(); c.arc(fx, 86, 14, 0, TAU); c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 3; c.stroke();
      c.fillStyle = pal.accent; c.beginPath(); c.arc(fx, 86, 6, 0, TAU); c.fill();
    }
    // little stars on backdrop
    for (let i = 0; i < 16; i++) bgStar4(c, w * 0.2 + ((i * 197) % 60) / 100 * w * 0.6, 130 + ((i * 71) % 40) / 100 * 200, 5, pal.archLine, 0.4);
  }
  // ===== 07 거꾸로 월드 — 라벤더 크리스탈 동굴 =====
  else if (theme === 6) {
    // mirrored cave silhouettes (top + bottom)
    for (const flip of [1, -1]) {
      const base = flip > 0 ? 0 : 500;
      c.save(); if (flip < 0) { c.translate(0, 500); c.scale(1, -1); }
      c.fillStyle = pal.arch;
      c.beginPath(); c.moveTo(0, 0);
      for (let x = 0; x <= w; x += 60) { const hh = 44 + 46 * Math.abs(Math.sin(x * 0.007 + 0.6)) + 26 * Math.sin(x * 0.021); c.lineTo(x, hh); }
      c.lineTo(w, 0); c.closePath(); c.fill();
      // stalactites
      c.fillStyle = pal.archLine;
      for (let i = 0; i < 18; i++) { const x = 30 + i * (w - 60) / 17; const d = 26 + ((i * 53) % 44); c.beginPath(); c.moveTo(x - 16, 0); c.lineTo(x, d); c.lineTo(x + 16, 0); c.closePath(); c.fill(); }
      c.restore();
    }
    // crystal clusters (mirrored about y=250)
    const crys = [[w * 0.10, 96, 52], [w * 0.28, 70, 40], [w * 0.46, 104, 64], [w * 0.64, 76, 46], [w * 0.82, 100, 58], [w * 0.95, 66, 36]];
    for (const [cx2, cy2, ch] of crys) {
      for (const flip of [1, -1]) {
        const y0 = flip > 0 ? cy2 - 20 : 500 - cy2 + 20, dir = flip > 0 ? 1 : -1;
        bgPoly(c, [[cx2 - 20, y0], [cx2 - 12, y0 + dir * ch * 0.6], [cx2 - 2, y0 + dir * ch * 0.3], [cx2 + 4, y0 + dir * ch], [cx2 + 14, y0 + dir * ch * 0.5], [cx2 + 22, y0 + dir * ch * 0.2], [cx2 + 20, y0]], pal.accent, pal.archLine, 2.4);
        bgPoly(c, [[cx2 - 20, y0], [cx2 - 12, y0 + dir * ch * 0.6], [cx2 - 2, y0 + dir * ch * 0.3], [cx2, y0]], pal.accentHi, null);
        bgPoly(c, [[cx2, y0 + dir * ch * 0.3], [cx2 + 4, y0 + dir * ch], [cx2 + 14, y0 + dir * ch * 0.5], [cx2 + 8, y0 + dir * ch * 0.3]], pal.archLine, null);
      }
    }
    // floating large crystal shards
    for (const [fx, fy, fr] of [[w * 0.2, 250, 22], [w * 0.72, 250, 16], [w * 0.9, 248, 12]]) {
      bgPoly(c, [[fx, fy - fr], [fx + fr * 0.7, fy], [fx, fy + fr], [fx - fr * 0.7, fy]], pal.arch, pal.archLine, 2.2);
      bgPoly(c, [[fx, fy - fr], [fx, fy + fr], [fx - fr * 0.7, fy]], pal.archLine, null);
    }
    // soft glow dots
    c.fillStyle = pal.accentHi; c.globalAlpha = 0.3;
    for (let i = 0; i < 12; i++) { c.beginPath(); c.arc(w * 0.06 + ((i * 173) % 88) / 100 * w * 0.9, 120 + ((i * 97) % 60) / 100 * 260, 10, 0, TAU); c.fill(); }
    c.globalAlpha = 1;
  }
  // ===== 08 달나라 트롤 — 미드나잇 우주/행성 =====
  else if (theme === 7) {
    // nebula bands
    c.fillStyle = pal.arch; c.globalAlpha = 0.5;
    c.beginPath(); c.moveTo(0, 300); for (let x = 0; x <= w; x += 40) c.lineTo(x, 300 + 34 * Math.sin(x * 0.006 + 1)); c.lineTo(w, 420); c.lineTo(0, 420); c.closePath(); c.fill();
    c.globalAlpha = 0.35; c.fillStyle = pal.archLine;
    c.beginPath(); c.moveTo(0, 370); for (let x = 0; x <= w; x += 40) c.lineTo(x, 372 + 26 * Math.sin(x * 0.008 + 3)); c.lineTo(w, 460); c.lineTo(0, 460); c.closePath(); c.fill();
    c.globalAlpha = 1;
    // stars (baked, anim twinkles a subset)
    for (let i = 0; i < 110; i++) {
      const sx = hash(i * 3.7 + 1) * w, sy = 60 + hash(i * 9.1 + 4) * 330, r = 0.8 + hash(i * 5.3) * 1.8;
      c.fillStyle = i % 7 === 0 ? pal.accentHi : (i % 5 === 0 ? '#BFD4FF' : pal.sun); c.globalAlpha = 0.55 + hash(i * 2.2) * 0.4;
      c.beginPath(); c.arc(sx, sy, r, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // big cratered moon
    const mx = w * 0.78, my = 168, mr = 86;
    c.fillStyle = pal.archLine; c.globalAlpha = 0.35; c.beginPath(); c.arc(mx, my, mr + 22, 0, TAU); c.fill(); c.globalAlpha = 1;
    c.fillStyle = pal.sun; c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill();
    c.strokeStyle = pal.archLine; c.lineWidth = 3; c.stroke();
    const craters = [[-28, -22, 16], [24, -34, 11], [30, 22, 19], [-14, 34, 12], [-44, 12, 9], [8, 4, 7]];
    for (const [dx, dy, cr] of craters) {
      c.fillStyle = pal.arch; c.beginPath(); c.arc(mx + dx, my + dy, cr, 0, TAU); c.fill();
      c.strokeStyle = pal.archLine; c.lineWidth = 2; c.globalAlpha = 0.7; c.beginPath(); c.arc(mx + dx, my + dy, cr, 0, TAU); c.stroke(); c.globalAlpha = 1;
    }
    // ringed planet
    const px2 = w * 0.18, py2 = 140, pr = 40;
    c.save(); c.translate(px2, py2); c.rotate(-0.32);
    c.strokeStyle = pal.accent; c.lineWidth = 7; c.globalAlpha = 0.75; c.beginPath(); c.ellipse(0, 0, pr * 1.9, pr * 0.5, 0, 0, TAU); c.stroke();
    c.globalAlpha = 1; c.restore();
    c.fillStyle = pal.arch; c.beginPath(); c.arc(px2, py2, pr, 0, TAU); c.fill(); c.strokeStyle = pal.archLine; c.lineWidth = 3; c.stroke();
    c.save(); c.beginPath(); c.arc(px2, py2, pr, 0, TAU); c.clip();
    c.fillStyle = pal.archLine; c.globalAlpha = 0.55; c.fillRect(px2 - pr, py2 - 16, pr * 2, 9); c.fillRect(px2 - pr, py2 + 8, pr * 2, 7); c.globalAlpha = 0.4; c.fillRect(px2 - pr, py2 - 32, pr * 2, 6); c.globalAlpha = 1; c.restore();
    c.save(); c.translate(px2, py2); c.rotate(-0.32);
    c.strokeStyle = pal.accent; c.lineWidth = 5; c.globalAlpha = 0.9; c.beginPath(); c.ellipse(0, 0, pr * 1.9, pr * 0.5, 0, 0.15, Math.PI - 0.15); c.stroke(); c.globalAlpha = 1; c.restore();
    // tiny rocket
    c.save(); c.translate(w * 0.5, 120); c.rotate(-0.35);
    c.fillStyle = pal.sun; c.beginPath(); c.moveTo(18, 0); c.lineTo(-8, -7); c.lineTo(-8, 7); c.closePath(); c.fill();
    c.fillStyle = pal.danger; c.beginPath(); c.moveTo(-8, -3); c.lineTo(-18, 0); c.lineTo(-8, 3); c.closePath(); c.fill();
    c.restore();
  }
  // ===== 09 배신의 깃발 — 모스 숲/절벽 =====
  else if (theme === 8) {
    // far cliffs & hills
    c.fillStyle = pal.ridge;
    c.beginPath(); c.moveTo(0, 400); c.lineTo(0, 240); c.lineTo(w * 0.10, 220); c.lineTo(w * 0.16, 270); c.lineTo(w * 0.24, 300); c.lineTo(w * 0.36, 330); c.lineTo(w * 0.52, 316); c.lineTo(w * 0.66, 260); c.lineTo(w * 0.74, 210); c.lineTo(w * 0.86, 250); c.lineTo(w, 236); c.lineTo(w, 400); c.closePath(); c.fill();
    c.strokeStyle = pal.archLine; c.lineWidth = 2.4; c.globalAlpha = 0.45;
    for (let i = 0; i < 9; i++) { const yy = 250 + i * 17; c.beginPath(); c.moveTo(0, yy + 8 * Math.sin(i)); c.lineTo(w, yy + 8 * Math.sin(i + 2)); c.stroke(); }
    c.globalAlpha = 1;
    // 3 layers of trees (far -> near)
    const layers = [[pal.archLine, 0.5, 74, 300], [pal.arch, 0.85, 96, 346], [pal.terrLo, 0.92, 128, 396]];
    for (let li = 0; li < 3; li++) {
      const [col, al, th, base] = layers[li];
      c.globalAlpha = al; c.fillStyle = col;
      for (let i = 0; i < 16; i++) {
        const tx = ((i * 137 + li * 61) % 100) / 100 * w, sc2 = 0.7 + ((i * 31 + li * 17) % 50) / 100;
        const hh = th * sc2;
        if ((i + li) % 3 === 0) { // round tree
          c.fillRect(tx - 4 * sc2, base - hh * 0.5, 8 * sc2, hh * 0.5 + 10);
          c.beginPath(); c.arc(tx, base - hh * 0.62, hh * 0.36, 0, TAU); c.fill();
          c.beginPath(); c.arc(tx - hh * 0.22, base - hh * 0.48, hh * 0.26, 0, TAU); c.fill();
          c.beginPath(); c.arc(tx + hh * 0.22, base - hh * 0.5, hh * 0.26, 0, TAU); c.fill();
        } else { // pine
          c.fillRect(tx - 4 * sc2, base - hh * 0.22, 8 * sc2, hh * 0.22 + 10);
          for (let k = 0; k < 3; k++) { const yy = base - hh * (0.25 + k * 0.24); const hw = hh * (0.30 - k * 0.07); c.beginPath(); c.moveTo(tx - hw, yy); c.lineTo(tx, yy - hh * 0.36); c.lineTo(tx + hw, yy); c.closePath(); c.fill(); }
        }
      }
    }
    c.globalAlpha = 1;
    // mist band
    c.fillStyle = pal.bg; c.globalAlpha = 0.35; c.fillRect(0, 322, w, 34); c.globalAlpha = 0.2; c.fillRect(0, 366, w, 24); c.globalAlpha = 1;
  }
  // ===== 10 UI의 배신 — 옵시디언 글리치 스튜디오 =====
  else if (theme === 9) {
    // grid floor/wall
    c.strokeStyle = pal.archLine; c.lineWidth = 1.6; c.globalAlpha = 0.55;
    for (let x = 0; x < w; x += 56) { c.beginPath(); c.moveTo(x, 70); c.lineTo(x, 420); c.stroke(); }
    for (let y = 110; y < 420; y += 56) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.globalAlpha = 1;
    // monitor panels
    const panels = [[w * 0.06, 110, 190, 120], [w * 0.26, 96, 140, 86], [w * 0.70, 104, 210, 132], [w * 0.52, 250, 150, 96], [w * 0.86, 270, 130, 84]];
    for (const [px2, py2, pw2, ph2] of panels) {
      c.fillStyle = pal.arch; c.fillRect(px2, py2, pw2, ph2);
      c.strokeStyle = pal.archLine; c.lineWidth = 3; c.strokeRect(px2, py2, pw2, ph2);
      c.fillStyle = pal.archLine; c.globalAlpha = 0.5; c.fillRect(px2 + 10, py2 + 12, pw2 * 0.5, 8); c.fillRect(px2 + 10, py2 + 26, pw2 * 0.72, 6); c.fillRect(px2 + 10, py2 + 38, pw2 * 0.36, 6);
      c.globalAlpha = 1;
      c.fillStyle = pal.danger; c.beginPath(); c.arc(px2 + pw2 - 16, py2 + 16, 5, 0, TAU); c.fill();
    }
    // big warning triangle center
    bgPoly(c, [[w * 0.44, 148], [w * 0.50, 250], [w * 0.38, 250]], pal.arch, pal.archLine, 3);
    c.fillStyle = pal.accent; c.font = '400 48px ' + F_TITLE; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('!', w * 0.44, 214);
    // corner brackets
    c.strokeStyle = pal.archLine; c.lineWidth = 4; c.globalAlpha = 0.8;
    for (const [bx, by, dx, dy] of [[24, 86, 1, 1], [w - 24, 86, -1, 1], [24, 400, 1, -1], [w - 24, 400, -1, -1]]) {
      c.beginPath(); c.moveTo(bx + dx * 30, by); c.lineTo(bx, by); c.lineTo(bx, by + dy * 30); c.stroke();
    }
    c.globalAlpha = 1;
    // foreground dark base band
    c.fillStyle = pal.archLine; c.globalAlpha = 0.5; c.fillRect(0, 404, w, 96); c.globalAlpha = 1;
  }
  // ===== 11 질주 본능 — 크림슨 용광로/협곡 =====
  else if (theme === 10) {
    // canyon buttes left/right (layered)
    const butte = (x0, w0, h0, col) => { bgPoly(c, [[x0, 400], [x0 + w0 * 0.08, 400 - h0 * 0.82], [x0 + w0 * 0.26, 400 - h0], [x0 + w0 * 0.74, 400 - h0], [x0 + w0 * 0.92, 400 - h0 * 0.8], [x0 + w0, 400]], col, pal.archLine, 2.6); };
    butte(w * 0.02, w * 0.16, 160, pal.ridge);
    butte(w * 0.78, w * 0.20, 190, pal.ridge);
    butte(w * 0.14, w * 0.12, 120, pal.arch);
    butte(w * 0.66, w * 0.16, 140, pal.arch);
    // distant canyon arch
    c.fillStyle = pal.ridge; c.globalAlpha = 0.8;
    c.beginPath(); c.moveTo(w * 0.34, 400); c.lineTo(w * 0.34, 318); c.quadraticCurveTo(w * 0.46, 270, w * 0.58, 318); c.lineTo(w * 0.58, 400); c.lineTo(w * 0.52, 400); c.lineTo(w * 0.52, 328); c.quadraticCurveTo(w * 0.46, 302, w * 0.40, 328); c.lineTo(w * 0.40, 400); c.closePath(); c.fill();
    c.globalAlpha = 1;
    // furnace towers + chimneys
    for (const [fx, fh, fw] of [[w * 0.30, 150, 62], [w * 0.40, 116, 46], [w * 0.90, 170, 58]]) {
      c.fillStyle = pal.arch; c.fillRect(fx - fw / 2, 400 - fh, fw, fh);
      c.strokeStyle = pal.archLine; c.lineWidth = 3; c.strokeRect(fx - fw / 2, 400 - fh, fw, fh);
      c.fillStyle = pal.archLine; c.fillRect(fx - fw * 0.22, 400 - fh - 42, fw * 0.44, 42);
      c.fillStyle = pal.danger; c.globalAlpha = 0.85; c.fillRect(fx - fw * 0.16, 400 - fh * 0.62, fw * 0.32, fh * 0.24); c.globalAlpha = 1;
      c.strokeStyle = pal.accent; c.lineWidth = 3; c.strokeRect(fx - fw * 0.16, 400 - fh * 0.62, fw * 0.32, fh * 0.24);
    }
    // glowing lava cracks near horizon
    c.fillStyle = pal.danger; c.globalAlpha = 0.6;
    c.beginPath(); c.moveTo(0, 400); for (let x = 0; x <= w; x += 34) c.lineTo(x, 392 + 8 * Math.sin(x * 0.03)); c.lineTo(w, 404); c.lineTo(0, 404); c.closePath(); c.fill();
    c.globalAlpha = 1;
    // chains
    c.strokeStyle = pal.archLine; c.lineWidth = 3; c.setLineDash([8, 6]);
    for (const cx2 of [w * 0.2, w * 0.56, w * 0.74]) { c.beginPath(); c.moveTo(cx2, 60); c.lineTo(cx2 + 10, 200 + (cx2 % 40)); c.stroke(); }
    c.setLineDash([]);
  }
  // ===== 12 최후의 인성 — 딥와인&골드 대성당/왕좌 홀 =====
  else if (theme === 11) {
    // far wall arches
    c.fillStyle = pal.arch;
    for (let i = 0; i < 7; i++) {
      const ax = 40 + i * (w - 80) / 6 - 66;
      archPath(c, ax, 170, 132, 250);
      c.fillStyle = pal.arch; c.fill();
      c.strokeStyle = pal.archLine; c.lineWidth = 4; c.stroke();
    }
    // giant stained-glass rose window
    const rx = w * 0.50, ry = 168, rr2 = 96;
    c.fillStyle = pal.archLine; c.beginPath(); c.arc(rx, ry, rr2, 0, TAU); c.fill();
    c.strokeStyle = pal.terr; c.lineWidth = 6; c.stroke();
    const gcols = [pal.danger, pal.accent, pal.accentHi, pal.doorGlow, '#7B5CE0', '#3FA7C9', pal.danger, pal.accentHi];
    for (let i = 0; i < 8; i++) {
      const a0 = i / 8 * TAU, a1 = (i + 1) / 8 * TAU;
      c.beginPath(); c.moveTo(rx, ry); c.arc(rx, ry, rr2 - 12, a0 + 0.03, a1 - 0.03); c.closePath();
      c.fillStyle = gcols[i]; c.globalAlpha = 0.92; c.fill(); c.globalAlpha = 1;
      c.strokeStyle = pal.ink; c.lineWidth = 4; c.stroke();
    }
    c.beginPath(); c.arc(rx, ry, rr2 * 0.34, 0, TAU); c.fillStyle = pal.accentHi; c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 4; c.stroke();
    c.beginPath(); c.arc(rx, ry, rr2 * 0.14, 0, TAU); c.fillStyle = pal.danger; c.fill(); c.stroke();
    for (let i = 0; i < 3; i++) { c.strokeStyle = pal.terr; c.lineWidth = 5; c.beginPath(); c.arc(rx, ry, rr2 + 8 + i * 9, 0, TAU); c.globalAlpha = 0.45 - i * 0.12; c.stroke(); }
    c.globalAlpha = 1;
    // tall gothic pillars
    for (let i = 0; i < 5; i++) {
      const px2 = (i < 3 ? w * (0.06 + i * 0.07) : w * (0.74 + (i - 3) * 0.10));
      c.fillStyle = pal.archLine; c.fillRect(px2 - 20, 40, 40, 370);
      c.fillStyle = pal.arch; c.fillRect(px2 - 13, 40, 26, 370);
      c.strokeStyle = pal.terr; c.lineWidth = 3; c.globalAlpha = 0.8; c.beginPath(); c.moveTo(px2, 60); c.lineTo(px2, 380); c.stroke(); c.globalAlpha = 1;
      c.fillStyle = pal.terr; c.fillRect(px2 - 26, 44, 52, 12); c.fillRect(px2 - 26, 380, 52, 14);
      // pointed capital
      bgPoly(c, [[px2 - 30, 44], [px2, 16], [px2 + 30, 44]], pal.archLine, pal.terr, 2.4);
    }
    // throne dais (right of center)
    const tx = w * 0.88, ty = 404;
    c.fillStyle = pal.archLine;
    for (let i = 0; i < 3; i++) c.fillRect(tx - 70 + i * 14, ty - (i + 1) * 14, 140 - i * 28, 14);
    bgPoly(c, [[tx - 32, ty - 42], [tx - 32, ty - 140], [tx, ty - 176], [tx + 32, ty - 140], [tx + 32, ty - 42]], pal.arch, pal.terr, 4);
    c.fillStyle = pal.terr; c.fillRect(tx - 22, ty - 122, 44, 78);
    c.fillStyle = pal.danger; c.beginPath(); c.arc(tx, ty - 140, 9, 0, TAU); c.fill();
    // chandeliers
    for (const cx2 of [w * 0.26, w * 0.64]) {
      c.strokeStyle = pal.terr; c.lineWidth = 3; c.beginPath(); c.moveTo(cx2, 0); c.lineTo(cx2, 78); c.stroke();
      c.strokeStyle = pal.accent; c.lineWidth = 5; c.beginPath(); c.ellipse(cx2, 92, 44, 14, 0, 0, TAU); c.stroke();
      for (let i = -3; i <= 3; i++) { c.fillStyle = pal.accentHi; c.beginPath(); c.arc(cx2 + i * 13, 79 - (3 - Math.abs(i)) * 2, 4, 0, TAU); c.fill(); }
      c.fillStyle = pal.terr; c.beginPath(); c.arc(cx2, 112, 6, 0, TAU); c.fill();
    }
    // floor glow band
    c.fillStyle = pal.terr; c.globalAlpha = 0.18; c.fillRect(0, 392, w, 34); c.globalAlpha = 1;
  }

  // soft abyss shade below floor line (keeps terrain contrast)
  const g = c.createLinearGradient(0, 380, 0, 500);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.22)');
  c.fillStyle = g; c.fillRect(0, 380, w, 120);
  return b;
}

// ---------- animated background layer (per-theme moving particles / light) ----------
function drawBgAnim(c, st, pal, camX, t) {
  const id = st.id | 0;
  const off = camX * 0.22;
  const vx0 = off - 60, vx1 = off + viewW + 60;
  const WW = bgWW || (viewW + 600);
  c.save();
  c.setTransform(DPR * scale, 0, 0, DPR * scale, -off * scale * DPR, 0);

  if (id === 0) {
    // drifting clouds
    c.fillStyle = '#FBF3E4';
    for (let i = 0; i < 4; i++) {
      const cx2 = ((i * 430 + t * (6 + i * 2)) % (WW + 300)) - 150, cy2 = 84 + i * 26, cw2 = 130 + (i % 2) * 50;
      if (cx2 + cw2 < vx0 || cx2 - cw2 > vx1) continue;
      c.globalAlpha = 0.85; c.beginPath(); c.ellipse(cx2, cy2, cw2 * 0.5, 14, 0, 0, TAU); c.ellipse(cx2 - cw2 * 0.2, cy2 - 8, cw2 * 0.24, 13, 0, 0, TAU); c.ellipse(cx2 + cw2 * 0.2, cy2 - 10, cw2 * 0.28, 15, 0, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // golden dust motes drifting
    for (let i = 0; i < 22; i++) {
      const bx = (i * 137.5) % WW, px2 = bx + Math.sin(t * 0.4 + i) * 22;
      if (px2 < vx0 || px2 > vx1) continue;
      const py2 = 110 + ((i * 53) % 270) + Math.sin(t * 0.8 + i * 1.7) * 14;
      c.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.6 + i * 2.1));
      c.fillStyle = i % 3 === 0 ? pal.accentHi : pal.accent;
      c.beginPath(); c.arc(px2, py2, 2 + (i % 3), 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // soft sun rays
    const sx = WW * 0.72, sy = 168;
    c.fillStyle = pal.accentHi; c.globalAlpha = 0.10 + 0.05 * Math.sin(t * 0.9);
    for (let i = 0; i < 5; i++) {
      const a = 0.5 + i * 0.22 + Math.sin(t * 0.25 + i) * 0.03;
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + Math.cos(a) * 520, sy + Math.sin(a) * 520); c.lineTo(sx + Math.cos(a + 0.07) * 520, sy + Math.sin(a + 0.07) * 520); c.closePath(); c.fill();
    }
    c.globalAlpha = 1;
    // birds
    c.strokeStyle = pal.archLine; c.lineWidth = 2.4; c.lineCap = 'round'; c.globalAlpha = 0.7;
    for (let i = 0; i < 3; i++) {
      const bx = ((i * 300 + t * (20 + i * 5)) % (WW + 100)) - 50, by = 120 + i * 26 + Math.sin(t * 2 + i) * 6;
      if (bx < vx0 || bx > vx1) continue;
      c.beginPath(); c.moveTo(bx - 9, by - 3); c.quadraticCurveTo(bx - 3, by - 6, bx, by); c.quadraticCurveTo(bx + 3, by - 6, bx + 9, by - 3); c.stroke();
    }
    c.globalAlpha = 1;
  }
  else if (id === 1) {
    // windmill blades
    const wx = WW * 0.80, hy = 214;
    if (wx > vx0 - 120 && wx < vx1 + 120) {
      const rot = t * 0.55;
      for (let i = 0; i < 4; i++) {
        const a = rot + i * Math.PI / 2;
        c.save(); c.translate(wx, hy); c.rotate(a);
        c.fillStyle = pal.sun; c.strokeStyle = pal.archLine; c.lineWidth = 3;
        rr(c, 6, -9, 92, 18, 5); c.fill(); c.stroke();
        for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(6 + k * 22, -9); c.lineTo(6 + k * 22, 9); c.strokeStyle = pal.archLine; c.lineWidth = 2; c.stroke(); }
        c.restore();
      }
      c.fillStyle = pal.accent; c.beginPath(); c.arc(wx, hy, 6, 0, TAU); c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 2; c.stroke();
    }
    // floating mint leaves / spores
    for (let i = 0; i < 20; i++) {
      const px2 = ((i * 167 + t * (14 + (i % 4) * 5)) % (WW + 80)) - 40;
      if (px2 < vx0 || px2 > vx1) continue;
      const py2 = 110 + ((i * 61) % 260) + Math.sin(t * 1.1 + i * 1.3) * 18;
      c.save(); c.translate(px2, py2); c.rotate(Math.sin(t * 0.9 + i) * 0.9 + i);
      c.globalAlpha = 0.55; c.fillStyle = i % 3 === 0 ? pal.accentHi : pal.archLine;
      c.beginPath(); c.ellipse(0, 0, 7, 3, 0, 0, TAU); c.fill(); c.restore();
    }
    c.globalAlpha = 1;
    // steam puffs from chimneys
    for (const cxm of [WW * 0.10, WW * 0.63, WW * 0.95]) {
      if (cxm < vx0 - 80 || cxm > vx1 + 80) continue;
      for (let k = 0; k < 4; k++) {
        const ph = ((t * 0.35 + k * 0.25) % 1);
        const py2 = 112 - ph * 86, pr2 = 10 + ph * 22;
        c.globalAlpha = (1 - ph) * 0.5; c.fillStyle = '#FBFFFD';
        c.beginPath(); c.arc(cxm + Math.sin(ph * 5 + k) * 12, py2, pr2, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
  }
  else if (id === 2) {
    // diagonal god rays from the sun
    const sx = WW * 0.24, sy = 200;
    c.fillStyle = pal.accentHi;
    for (let i = 0; i < 4; i++) {
      const a = 0.18 + i * 0.20 + Math.sin(t * 0.22 + i * 1.4) * 0.035;
      c.globalAlpha = 0.10 + 0.05 * Math.sin(t * 0.7 + i);
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + Math.cos(a) * 620, sy + Math.sin(a) * 620); c.lineTo(sx + Math.cos(a + 0.05) * 620, sy + Math.sin(a + 0.05) * 620); c.closePath(); c.fill();
    }
    c.globalAlpha = 1;
    // drifting sand
    for (let i = 0; i < 26; i++) {
      const px2 = ((i * 151 + t * (24 + (i % 5) * 8)) % (WW + 120)) - 60;
      if (px2 < vx0 || px2 > vx1) continue;
      const py2 = 250 + ((i * 37) % 150) + Math.sin(t * 2 + i) * 5;
      c.globalAlpha = 0.35; c.fillStyle = i % 3 ? pal.archLine : pal.accent;
      c.beginPath(); c.arc(px2, py2, 1.6 + (i % 3) * 0.7, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // heat shimmer lines
    c.strokeStyle = pal.archLine; c.lineWidth = 2.4; c.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const lx = ((i * 360 + 40) % WW); if (lx < vx0 || lx > vx1) continue;
      const ly = 150 + i * 26;
      c.globalAlpha = 0.18;
      c.beginPath(); c.moveTo(lx, ly); c.quadraticCurveTo(lx + 40, ly + Math.sin(t * 2.2 + i) * 7, lx + 84, ly); c.stroke();
    }
    c.globalAlpha = 1;
  }
  else if (id === 3) {
    // wind swoosh lines
    c.strokeStyle = pal.archLine; c.lineWidth = 2.2; c.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const px2 = ((i * 280 + t * 90) % (WW + 160)) - 80; if (px2 < vx0 - 40 || px2 > vx1 + 40) continue;
      const py2 = 130 + i * 32;
      c.globalAlpha = 0.28;
      c.beginPath(); c.moveTo(px2, py2); c.quadraticCurveTo(px2 + 26, py2 - 6, px2 + 54, py2); c.stroke();
    }
    c.globalAlpha = 1;
    // fluttering paper sheets
    for (let i = 0; i < 8; i++) {
      const px2 = ((i * 210 + t * 34) % (WW + 100)) - 50; if (px2 < vx0 || px2 > vx1) continue;
      const py2 = 140 + ((i * 59) % 190) + Math.sin(t * 1.6 + i * 1.9) * 20;
      c.save(); c.translate(px2, py2); c.rotate(Math.sin(t * 2.1 + i) * 0.8 + i * 0.7);
      c.globalAlpha = 0.8; c.fillStyle = i % 2 ? '#FFF8F5' : pal.sun; c.fillRect(-6, -4, 12, 8);
      c.strokeStyle = pal.archLine; c.lineWidth = 1; c.strokeRect(-6, -4, 12, 8); c.restore();
    }
    c.globalAlpha = 1;
    // lamp glow pulse
    c.fillStyle = pal.accentHi;
    for (let i = 0; i < 6; i++) {
      const lx = 90 + i * (WW - 140) / 5 + 22; if (lx < vx0 || lx > vx1) continue;
      c.globalAlpha = 0.14 + 0.06 * Math.sin(t * 2.4 + i);
      c.beginPath(); c.arc(lx, 344, 20 + 3 * Math.sin(t * 2 + i), 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }
  else if (id === 4) {
    // rotating interlocking gears
    bgGearShape(c, WW * 0.30, 268, 78, 14, t * 0.35, pal.arch, pal.sun, pal.archLine, pal.ink, pal.metal);
    bgGearShape(c, WW * 0.58, 210, 96, 16, -t * 0.28 + 0.2, pal.arch, pal.sun, pal.archLine, pal.ink, pal.metal);
    bgGearShape(c, WW * 0.88, 300, 60, 12, t * 0.45 + 0.5, pal.arch, pal.sun, pal.archLine, pal.ink, pal.metal);
    bgGearShape(c, WW * 0.44, 300, 44, 10, -t * 0.5 + 0.9, pal.arch, pal.sun, pal.archLine, pal.ink, pal.metal);
    // steam puffs from vents
    for (const [sx, sy] of [[WW * 0.50, 290], [WW * 0.72, 300], [WW * 0.10, 200]]) {
      if (sx < vx0 - 50 || sx > vx1 + 50) continue;
      for (let k = 0; k < 4; k++) {
        const ph = ((t * 0.45 + k * 0.25) % 1);
        c.globalAlpha = (1 - ph) * 0.5; c.fillStyle = '#FFFFFF';
        c.beginPath(); c.arc(sx + Math.sin(ph * 6 + k) * 14, sy - ph * 110, 8 + ph * 18, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
    // gauge needles wobble
    for (const [gx, gy, gr] of [[WW * 0.36, 190, 34], [WW * 0.86, 250, 27]]) {
      if (gx < vx0 - 40 || gx > vx1 + 40) continue;
      const a = -Math.PI * 0.75 + (0.5 + 0.5 * Math.sin(t * 3 + gx)) * Math.PI * 1.1;
      c.strokeStyle = pal.ink; c.lineWidth = 3.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + Math.cos(a) * gr * 0.66, gy + Math.sin(a) * gr * 0.66); c.stroke();
    }
    // warning beacons blink
    for (let i = 0; i < 5; i++) {
      const bx = (i + 0.5) * WW / 5; if (bx < vx0 || bx > vx1) continue;
      const on = Math.sin(t * 4 + i * 1.7) > 0.55;
      c.fillStyle = on ? pal.danger : pal.archLine; c.beginPath(); c.arc(bx, 104, 5, 0, TAU); c.fill();
      if (on) { c.globalAlpha = 0.25; c.beginPath(); c.arc(bx, 104, 15, 0, TAU); c.fill(); c.globalAlpha = 1; }
    }
  }
  else if (id === 5) {
    // swaying spotlight cones
    for (let i = 0; i < 3; i++) {
      const fx = WW * (0.34 + i * 0.16), fy = 86;
      if (fx < vx0 - 200 || fx > vx1 + 200) continue;
      const a = Math.PI / 2 + Math.sin(t * 0.8 + i * 1.3) * 0.22;
      const len = 360, spread = 0.22 + 0.03 * Math.sin(t * 1.4 + i);
      c.fillStyle = i === 1 ? pal.accentHi : '#FFFFFF';
      c.globalAlpha = 0.13 + 0.05 * Math.sin(t * 1.2 + i * 2);
      c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx + Math.cos(a - spread) * len, fy + Math.sin(a - spread) * len); c.lineTo(fx + Math.cos(a + spread) * len, fy + Math.sin(a + spread) * len); c.closePath(); c.fill();
    }
    c.globalAlpha = 1;
    // glitter dust in beams
    for (let i = 0; i < 22; i++) {
      const px2 = ((i * 173) % WW); if (px2 < vx0 || px2 > vx1) continue;
      const py2 = 130 + ((i * 67) % 240) + Math.sin(t * 0.9 + i * 1.1) * 16;
      const al = 0.15 + 0.3 * Math.max(0, Math.sin(t * 1.8 + i * 2.3));
      bgStar4(c, px2 + Math.sin(t * 0.5 + i) * 12, py2, 3 + (i % 3), i % 3 === 0 ? pal.accent : '#FFFFFF', al);
    }
    // tassels sway
    for (const side of [0, 1]) {
      const tx = side ? WW - WW * 0.105 : WW * 0.105;
      if (tx < vx0 - 30 || tx > vx1 + 30) continue;
      c.strokeStyle = pal.accent; c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath(); c.moveTo(tx, 392); c.lineTo(tx + Math.sin(t * 2 + side) * 6, 416); c.stroke();
    }
  }
  else if (id === 6) {
    // floating crystal shards bobbing and rotating
    for (let i = 0; i < 9; i++) {
      const px2 = ((i * 197 + 60) % WW); if (px2 < vx0 || px2 > vx1) continue;
      const py2 = 150 + ((i * 71) % 200) + Math.sin(t * 0.9 + i) * 10;
      const r = 8 + (i % 3) * 4, rot = t * (0.5 + (i % 3) * 0.2) + i;
      c.save(); c.translate(px2, py2); c.rotate(rot);
      c.globalAlpha = 0.85; c.fillStyle = i % 2 ? pal.accent : pal.archLine;
      c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.62, 0); c.lineTo(0, r); c.lineTo(-r * 0.62, 0); c.closePath(); c.fill();
      c.fillStyle = pal.accentHi; c.beginPath(); c.moveTo(0, -r); c.lineTo(0, r); c.lineTo(-r * 0.62, 0); c.closePath(); c.fill();
      c.restore();
    }
    c.globalAlpha = 1;
    // sparkle glints
    for (let i = 0; i < 16; i++) {
      const px2 = ((i * 149 + 30) % WW); if (px2 < vx0 || px2 > vx1) continue;
      const py2 = 110 + ((i * 83) % 270);
      const a = Math.max(0, Math.sin(t * 2.2 + i * 1.7));
      if (a > 0.05) bgStar4(c, px2, py2, 4 + (i % 3) * 2, pal.accentHi, a * 0.85);
    }
    // soft glow pulses behind crystals
    for (const [gx, gy, gr] of [[WW * 0.46, 160, 40], [WW * 0.28, 150, 30], [WW * 0.82, 150, 34]]) {
      if (gx < vx0 || gx > vx1) continue;
      c.fillStyle = pal.accentHi; c.globalAlpha = 0.10 + 0.06 * Math.sin(t * 1.3 + gx);
      c.beginPath(); c.arc(gx, gy, gr + 8 * Math.sin(t + gx), 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }
  else if (id === 7) {
    // twinkling stars
    for (let i = 0; i < 34; i++) {
      const px2 = hash(i * 4.3 + 2) * WW; if (px2 < vx0 || px2 > vx1) continue;
      const py2 = 60 + hash(i * 7.9 + 5) * 320;
      const a = 0.25 + 0.75 * Math.abs(Math.sin(t * (1.2 + hash(i) * 1.6) + i));
      c.globalAlpha = a; c.fillStyle = i % 4 === 0 ? pal.accentHi : pal.sun;
      c.beginPath(); c.arc(px2, py2, 1.2 + hash(i * 2.1) * 1.6, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // shooting stars (periodic)
    for (let i = 0; i < 2; i++) {
      const cyc = (t * 0.22 + i * 0.5) % 1;
      if (cyc > 0.22) continue;
      const k = cyc / 0.22;
      const sx = WW * (0.2 + i * 0.35) + k * 260, sy = 90 + i * 40 + k * 110;
      if (sx < vx0 - 80 || sx > vx1 + 40) continue;
      c.globalAlpha = (1 - k) * 0.9; c.strokeStyle = pal.accentHi; c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx - 46, sy - 20); c.stroke();
      bgStar4(c, sx, sy, 5, '#FFFFFF', (1 - k) * 0.9);
    }
    c.globalAlpha = 1;
    // moon halo breathing
    const mx = WW * 0.78, my = 168;
    if (mx > vx0 - 120 && mx < vx1 + 120) {
      c.fillStyle = pal.sun; c.globalAlpha = 0.07 + 0.04 * Math.sin(t * 1.1);
      c.beginPath(); c.arc(mx, my, 112 + 5 * Math.sin(t * 0.8), 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }
  else if (id === 8) {
    // fireflies drifting
    for (let i = 0; i < 16; i++) {
      const px2 = ((i * 183 + Math.sin(t * 0.35 + i * 2.1) * 70 + t * 6) % (WW + 60)) - 30;
      if (px2 < vx0 || px2 > vx1) continue;
      const py2 = 200 + ((i * 47) % 190) + Math.sin(t * 1.3 + i * 1.7) * 24;
      const a = 0.35 + 0.55 * Math.abs(Math.sin(t * 1.7 + i * 2.4));
      c.globalAlpha = a * 0.28; c.fillStyle = pal.accentHi; c.beginPath(); c.arc(px2, py2, 9, 0, TAU); c.fill();
      c.globalAlpha = a; c.fillStyle = i % 3 === 0 ? '#FFF6B0' : pal.accentHi; c.beginPath(); c.arc(px2, py2, 2.6, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // falling leaves
    for (let i = 0; i < 8; i++) {
      const ph = ((t * (0.10 + (i % 3) * 0.03) + i * 0.17) % 1);
      const px2 = ((i * 230 + 120) % WW) + Math.sin(ph * 12 + i) * 34; if (px2 < vx0 || px2 > vx1) continue;
      const py2 = 90 + ph * 330;
      c.save(); c.translate(px2, py2); c.rotate(Math.sin(ph * 16 + i) * 1.2 + i);
      c.globalAlpha = 0.7; c.fillStyle = i % 2 ? pal.accent : pal.terrHi;
      c.beginPath(); c.ellipse(0, 0, 8, 3.6, 0, 0, TAU); c.fill(); c.restore();
    }
    c.globalAlpha = 1;
    // drifting mist wisps
    c.fillStyle = pal.bg;
    for (let i = 0; i < 4; i++) {
      const px2 = ((i * 420 + t * 12) % (WW + 400)) - 200; if (px2 + 200 < vx0 || px2 - 200 > vx1) continue;
      c.globalAlpha = 0.16; c.beginPath(); c.ellipse(px2, 336 + i * 8, 190, 14, 0, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }
  else if (id === 9) {
    // scanline sweeping down
    const sy = 70 + ((t * 90) % 360);
    c.fillStyle = '#FFFFFF'; c.globalAlpha = 0.055; c.fillRect(vx0, sy, vx1 - vx0, 16);
    c.globalAlpha = 0.12; c.fillRect(vx0, sy + 16, vx1 - vx0, 2); c.globalAlpha = 1;
    // grid pulse (moving vertical glow band)
    const gx = ((t * 130) % (WW + 300)) - 150;
    if (gx > vx0 - 120 && gx < vx1 + 120) {
      c.fillStyle = pal.danger; c.globalAlpha = 0.07; c.fillRect(gx, 70, 110, 350); c.globalAlpha = 1;
    }
    // glitch bars
    for (let i = 0; i < 4; i++) {
      const seed = Math.floor(t * 7) + i * 13;
      const on = hash(seed) > 0.45;
      if (!on) continue;
      const gx2 = hash(seed * 1.7) * WW, gw = 40 + hash(seed * 2.3) * 130, gy2 = 80 + hash(seed * 3.1) * 310;
      if (gx2 + gw < vx0 || gx2 > vx1) continue;
      c.fillStyle = i % 2 ? pal.danger : pal.accent; c.globalAlpha = 0.35;
      c.fillRect(gx2, gy2, gw, 3 + hash(seed * 4.4) * 5); c.globalAlpha = 1;
    }
    // blinking warning lights
    for (let i = 0; i < 3; i++) {
      const bx = WW * (0.16 + i * 0.34); if (bx < vx0 || bx > vx1) continue;
      const on = Math.sin(t * 5 + i * 2.1) > 0.4;
      c.fillStyle = on ? pal.danger : pal.archLine; c.beginPath(); c.arc(bx, 84, 6, 0, TAU); c.fill();
      if (on) { c.globalAlpha = 0.3; c.beginPath(); c.arc(bx, 84, 18, 0, TAU); c.fill(); c.globalAlpha = 1; }
    }
    // faint horizontal scanlines texture flicker
    c.fillStyle = pal.archLine; c.globalAlpha = 0.05 + 0.02 * Math.sin(t * 20);
    for (let y = 80; y < 420; y += 8) c.fillRect(vx0, y, vx1 - vx0, 1);
    c.globalAlpha = 1;
  }
  else if (id === 10) {
    // rising embers / sparks
    for (let i = 0; i < 26; i++) {
      const ph = ((t * (0.22 + (i % 5) * 0.05) + i * 0.13) % 1);
      const px2 = ((i * 163) % WW) + Math.sin(ph * 9 + i * 1.3) * 26; if (px2 < vx0 || px2 > vx1) continue;
      const py2 = 420 - ph * 330;
      const a = (1 - ph) * (0.55 + 0.4 * Math.sin(t * 9 + i * 2));
      c.globalAlpha = Math.max(0, a); c.fillStyle = i % 4 === 0 ? pal.accentHi : (i % 3 === 0 ? pal.accent : pal.danger);
      c.beginPath(); c.arc(px2, py2, 2 + (i % 4) * 0.8, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // sliding ash flecks
    for (let i = 0; i < 16; i++) {
      const px2 = ((i * 141 + t * (30 + (i % 4) * 12)) % (WW + 80)) - 40; if (px2 < vx0 || px2 > vx1) continue;
      const py2 = 180 + ((i * 53) % 220) + Math.sin(t * 1.5 + i) * 10;
      c.globalAlpha = 0.3; c.fillStyle = pal.ink; c.fillRect(px2, py2, 3, 2); 
    }
    c.globalAlpha = 1;
    // furnace glow pulse
    for (const [gx, gw] of [[WW * 0.30, 120], [WW * 0.90, 110], [WW * 0.40, 80]]) {
      if (gx < vx0 - 80 || gx > vx1 + 80) continue;
      c.fillStyle = pal.danger; c.globalAlpha = 0.10 + 0.06 * Math.sin(t * 2.6 + gx);
      c.beginPath(); c.ellipse(gx, 396, gw * 0.5, 30, 0, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // steam from furnace chimneys
    for (const cxm of [WW * 0.30, WW * 0.90]) {
      if (cxm < vx0 - 60 || cxm > vx1 + 60) continue;
      for (let k = 0; k < 3; k++) {
        const ph = ((t * 0.4 + k * 0.33) % 1);
        c.globalAlpha = (1 - ph) * 0.35; c.fillStyle = '#FFFFFF';
        c.beginPath(); c.arc(cxm + Math.sin(ph * 5 + k) * 10, 208 - ph * 80, 8 + ph * 16, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
  }
  else if (id === 11) {
    // colored light shafts from rose window
    const rx = WW * 0.50, ry = 168;
    if (rx > vx0 - 300 && rx < vx1 + 300) {
      const cols = [pal.accentHi, pal.danger, '#B79CFF', pal.accent];
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * 0.25 + i * 0.16 + Math.sin(t * 0.3 + i) * 0.02;
        c.fillStyle = cols[i]; c.globalAlpha = 0.07 + 0.035 * Math.sin(t * 0.8 + i * 1.5);
        c.beginPath(); c.moveTo(rx, ry); c.lineTo(rx + Math.cos(a) * 470, ry + Math.sin(a) * 470); c.lineTo(rx + Math.cos(a + 0.09) * 470, ry + Math.sin(a + 0.09) * 470); c.closePath(); c.fill();
      }
    }
    c.globalAlpha = 1;
    // floating gold dust
    for (let i = 0; i < 24; i++) {
      const px2 = ((i * 157 + Math.sin(t * 0.4 + i) * 30) % WW); if (px2 < vx0 || px2 > vx1) continue;
      const py2 = 110 + ((i * 61) % 290) + Math.sin(t * 1.1 + i * 1.9) * 14;
      const a = 0.25 + 0.55 * Math.abs(Math.sin(t * 1.8 + i * 2.2));
      c.globalAlpha = a; c.fillStyle = i % 3 === 0 ? pal.accentHi : pal.terrHi;
      c.beginPath(); c.arc(px2, py2, 1.6 + (i % 3) * 0.9, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // candle flames flicker on chandeliers
    for (const cx2 of [WW * 0.26, WW * 0.64]) {
      if (cx2 < vx0 - 80 || cx2 > vx1 + 80) continue;
      for (let i = -3; i <= 3; i++) {
        const fx = cx2 + i * 13, fy = 79 - (3 - Math.abs(i)) * 2;
        const fl = 1 + 0.35 * Math.sin(t * 12 + i * 2.3 + cx2);
        c.fillStyle = pal.accentHi; c.globalAlpha = 0.9; c.beginPath(); c.ellipse(fx, fy - 3, 2.4, 4.2 * fl, 0, 0, TAU); c.fill();
        c.fillStyle = '#FFF6D0'; c.beginPath(); c.ellipse(fx, fy - 2, 1.2, 2.2 * fl, 0, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
    // glass sparkles
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU + t * 0.2, rr3 = 60 + Math.sin(t * 1.3 + i) * 6;
      const px2 = rx + Math.cos(a) * rr3, py2 = ry + Math.sin(a) * rr3;
      if (px2 < vx0 || px2 > vx1) continue;
      bgStar4(c, px2, py2, 5, '#FFFFFF', 0.4 + 0.5 * Math.abs(Math.sin(t * 2.4 + i)));
    }
  }
  c.restore();
}
let bgWW = 1400;


// ---------- bake: terrain ----------
function bakeStage() {
  const st = G.st; if (!st) return;
  const pal = G.pal;
  const Wpx = Math.round(W * DPR), Hpx = Math.round(H * DPR);
  bgExtraWorld = Math.max(0, st.width - viewW) * 0.22;
  bgC = bakeBGFor(st, pal, st.width, bgExtraWorld, Wpx + Math.ceil(bgExtraWorld * scale * DPR), Hpx);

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
  sceneDirty = false;
}

// ---------- bake: title scene ----------
function bakeTitleScene() {
  const pal = PAL.cream;
  const Wpx = Math.round(W * DPR), Hpx = Math.round(H * DPR);
  titleExtra = Math.min(300, viewW * 0.3);
  titleBgC = bakeBGFor({ id: 0 }, pal, viewW, titleExtra, Wpx + Math.ceil(titleExtra * scale * DPR), Hpx);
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
  rr(c, -e.w / 2 + 4, -e.h / 2 + 5, e.w, e.h, 8); c.fillStyle = pal.shadow; c.fill();
  rr(c, -e.w / 2, -e.h / 2, e.w, e.h, 8); c.fillStyle = pal.pill; c.fill(); c.strokeStyle = pal.ink; c.lineWidth = 3; c.stroke();
  drawSkull(c, -e.w / 2 + 18, -2, 8, pal.pillInk, pal.pill);
  c.fillStyle = pal.pillInk; c.font = '400 13px ' + F_TITLE; c.textAlign = 'left'; c.textBaseline = 'middle';
  c.fillText('DEATH', -e.w / 2 + 31, -1);
  c.restore();
}
function drawChaser(c, e, pal, t) {
  if (!e.active) return;
  const x = e.x, w = e.w;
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
  c.fillStyle = 'rgba(0,0,0,0.25)'; rr(c, x - 2, FY - 2, w + 4, 6, 3); c.fill();
  if (e.state === 'warn' || e.state === 'up') {
    const k = e.state === 'warn' ? clamp(e.t / e.warn, 0, 1) : 1;
    c.strokeStyle = pal.terrInk; c.lineWidth = 2; c.lineCap = 'round'; c.globalAlpha = 0.75;
    for (let i = 0; i < 3; i++) {
      const bx = x + w * (0.2 + i * 0.3), bh = (6 + 6 * k) * (i % 2 ? 1 : 0.7);
      c.beginPath(); c.moveTo(bx, FY - 2); c.lineTo(bx + (i - 1) * 2, FY - 2 - bh); c.stroke();
    }
    c.globalAlpha = 1;
    if (e.state === 'warn') { c.fillStyle = pal.accentHi; c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 30); c.beginPath(); c.arc(x + w / 2, FY - 26 - 4 * k, 3.2, 0, TAU); c.fill(); c.globalAlpha = 1; }
  }
  const ch = e.curH || 0;
  if (ch <= 0.5) return;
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
  }
}

// ---------- cat (노란 후드 고양이 — 「능글맞은 장난꾸러기」 레퍼런스) ----------
function drawCat(c, p, t, deadFlag) {
  const pal = G.pal;
  const cx = p.x + PW / 2, cy = p.y + PH / 2;
  // ground shadow ellipse (thins when airborne)
  if (p.grav > 0 && !p.spin) {
    const hAbove = clamp((FY - (p.y + PH)) / 240, 0, 1);
    const sw = 1 - hAbove * 0.55;
    c.fillStyle = 'rgba(40,22,10,0.20)';
    c.beginPath(); c.ellipse(cx, FY + 3, 17 * sw, 3.8 * sw, 0, 0, TAU); c.fill();
  }
  const runPhase = p.runPhase || 0;
  const running = !deadFlag && p.onGround && Math.abs(p.vx) > 40;
  const air = !deadFlag && !p.onGround && !p.fly;
  const rising = p.vy < -30;
  const scared = !deadFlag && p.exprT > 0.05;
  const ink = pal.catInk;
  const HOOD = pal.cat, HSH = pal.catLo, HHI = pal.catHi, FACE = pal.catFace, EAR = pal.catEar;
  const LEG = '#F6D992', LEGSH = '#E0BC6C';
  c.save();
  if (p.spin) {
    c.translate(cx, cy); c.rotate(p.spin); c.translate(0, PH * 0.5); c.scale(p.facing * p.sx * 1.12, p.sy * 1.12);
  } else if (p.grav < 0) {
    c.translate(cx, p.y); c.scale(p.facing * p.sx * 1.12, -p.sy * 1.12);
  } else {
    c.translate(cx, p.y + PH); c.scale(p.facing * p.sx * 1.12, p.sy * 1.12);
  }
  if (deadFlag) { c.globalAlpha = 0.95; c.scale(1.18, 0.82); }
  if (running) c.rotate(0.09);
  const bob = running ? Math.abs(Math.sin(runPhase)) * 1.8 : Math.sin(t * 3.1) * 0.8;
  const wag = Math.sin(t * (running ? 13 : 4.6) + p.x * 0.05) * (running ? 5 : 4.2);
  const legSwing = running ? Math.sin(runPhase) : 0;
  c.lineJoin = 'round'; c.lineCap = 'round';

  // ===== S-curved tail (behind everything) =====
  const tailA = running ? 0.45 : 0; // streams back when running
  const tw1 = wag, tw2 = wag * 0.6 + Math.sin(t * 2.2 + p.x * 0.03) * 2;
  const tailPath = () => {
    c.beginPath();
    c.moveTo(-12, -11 + bob);
    c.bezierCurveTo(-26 - tailA * 8, -10 + tw1 * 0.5 + bob, -35 - tailA * 12, -24 + tw1, -28 - tailA * 12, -37 + tw2);
    c.quadraticCurveTo(-22 - tailA * 8, -48 + tw2 * 0.4, -31 - tailA * 10, -52 + tw2 * 0.5);
  };
  tailPath(); c.strokeStyle = ink; c.lineWidth = 11.5; c.stroke();
  tailPath(); c.strokeStyle = HOOD; c.lineWidth = 6.4; c.stroke();
  // tail highlight
  tailPath(); c.strokeStyle = HHI; c.lineWidth = 1.8; c.globalAlpha = 0.55; c.stroke(); c.globalAlpha = 1;

  // ===== LEGS =====
  if (deadFlag) {
    // sprawled legs
    for (const sx of [-9, 9]) { c.save(); c.translate(sx, -8); c.rotate(sx > 0 ? 0.5 : -0.5); rr(c, -4, 0, 8, 10, 3.5); c.fillStyle = LEG; c.fill(); c.strokeStyle = ink; c.lineWidth = 2.4; c.stroke(); c.restore(); }
  } else if (air) {
    // jump/fall tuck: front leg lifted, back leg trailing
    const tuck = rising ? -4 : 1.5;
    for (const [lx, ang] of [[-7, rising ? 0.55 : 0.25], [6, rising ? -0.5 : -0.3]]) {
      c.save(); c.translate(lx, -10); c.rotate(ang);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 9 + tuck * 0.3);
      c.strokeStyle = ink; c.lineWidth = 9; c.stroke(); c.strokeStyle = LEG; c.lineWidth = 5; c.stroke();
      c.beginPath(); c.ellipse(0.6, 10 + tuck * 0.3, 4.2, 2.8, 0, 0, TAU); c.fillStyle = LEG; c.fill(); c.strokeStyle = ink; c.lineWidth = 2.2; c.stroke();
      c.restore();
    }
  } else if (running) {
    // dynamic run cycle: legs swing forward/back
    for (const sgn of [1, -1]) {
      const a = legSwing * 0.85 * sgn;
      const hx = -1 + sgn * 6, hy = -10;
      c.save(); c.translate(hx, hy); c.rotate(a);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 9.5);
      c.strokeStyle = ink; c.lineWidth = 9.4; c.stroke(); c.strokeStyle = LEG; c.lineWidth = 5.4; c.stroke();
      // foot
      c.beginPath(); c.ellipse(1.6, 11, 4.6, 3.0, 0.1, 0, TAU); c.fillStyle = LEG; c.fill(); c.strokeStyle = ink; c.lineWidth = 2.3; c.stroke();
      c.restore();
    }
  } else {
    // standing: two short sturdy legs with rounded paws
    for (const lx of [-7.5, 7.5]) {
      rr(c, lx - 4.2, -11, 8.4, 11, 3.8);
      c.fillStyle = LEG; c.fill(); c.strokeStyle = ink; c.lineWidth = 2.5; c.stroke();
      c.fillStyle = LEGSH; c.globalAlpha = 0.8; c.fillRect(lx - 2.8, -3.5, 5.6, 2.2); c.globalAlpha = 1;
      // paw toe line
      c.strokeStyle = ink; c.lineWidth = 1.3; c.beginPath(); c.moveTo(lx - 1.6, -1.6); c.lineTo(lx - 1.6, 0); c.moveTo(lx + 1.6, -1.6); c.lineTo(lx + 1.6, 0); c.stroke();
    }
  }

  // ===== BODY (hoodie) =====
  const by = -bob * 0.4;
  // arms (only visible when running / air; when idle hands tucked in pocket)
  if (running && !deadFlag) {
    // back arm swings behind the body
    c.save(); c.translate(-10, -28 + by); c.rotate(legSwing * 0.95 + 0.1);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 10);
    c.strokeStyle = ink; c.lineWidth = 9.4; c.stroke(); c.strokeStyle = HSH; c.lineWidth = 5.4; c.stroke();
    c.beginPath(); c.arc(0, 12, 3.5, 0, TAU); c.fillStyle = LEG; c.fill(); c.strokeStyle = ink; c.lineWidth = 2.3; c.stroke();
    c.restore();
  } else if (air && !deadFlag) {
    for (const sgn of [1, -1]) {
      const a = sgn * (rising ? -1.15 : -0.7);
      c.save(); c.translate(sgn * 10, -28 + by); c.rotate(a);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(sgn * 0.5, 9);
      c.strokeStyle = ink; c.lineWidth = 9.2; c.stroke(); c.strokeStyle = HOOD; c.lineWidth = 5.2; c.stroke();
      c.beginPath(); c.arc(sgn * 0.6, 11, 3.4, 0, TAU); c.fillStyle = LEG; c.fill(); c.strokeStyle = ink; c.lineWidth = 2.2; c.stroke();
      c.restore();
    }
  }
  // torso
  rr(c, -15, -36 + by, 30, 28, 12); c.fillStyle = HOOD; c.fill();
  c.save(); rr(c, -15, -36 + by, 30, 28, 12); c.clip();
  // cel shading: right/bottom shade crescent + top-left highlight
  c.fillStyle = HSH; c.globalAlpha = 0.9;
  c.beginPath(); c.moveTo(4, -36 + by); c.quadraticCurveTo(16, -30 + by, 14, -8 + by); c.lineTo(20, -8 + by); c.lineTo(20, -36 + by); c.closePath(); c.fill();
  c.globalAlpha = 0.55; c.fillRect(-15, -11 + by, 30, 5.5); c.globalAlpha = 1;
  c.fillStyle = HHI; c.globalAlpha = 0.8; rr(c, -12.5, -34.5 + by, 8, 12, 4); c.fill(); c.globalAlpha = 1;
  c.restore();
  rr(c, -15, -36 + by, 30, 28, 12); c.strokeStyle = ink; c.lineWidth = 3.1; c.stroke();
  // bottom hem line
  c.strokeStyle = HSH; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-12, -11.5 + by); c.lineTo(12, -11.5 + by); c.stroke();

  // kangaroo pocket (rounded trapezoid)
  c.beginPath();
  c.moveTo(-8.5, -17 + by); c.lineTo(8.5, -17 + by); c.lineTo(10.5, -9.5 + by); c.quadraticCurveTo(0, -8.2 + by, -10.5, -9.5 + by); c.closePath();
  c.fillStyle = HSH; c.globalAlpha = 0.85; c.fill(); c.globalAlpha = 1;
  c.strokeStyle = ink; c.lineWidth = 1.5; c.stroke();
  // pocket opening lines (hands tucked in when idle)
  c.strokeStyle = ink; c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(-8.5, -17 + by); c.quadraticCurveTo(-11.5, -15 + by, -10.6, -11.5 + by); c.stroke();
  c.beginPath(); c.moveTo(8.5, -17 + by); c.quadraticCurveTo(11.5, -15 + by, 10.6, -11.5 + by); c.stroke();
  if (!running && !air && !deadFlag) {
    // hands-in-pocket bumps at hoodie sides
    c.fillStyle = HOOD; c.strokeStyle = ink; c.lineWidth = 1.6;
    for (const sgn of [-1, 1]) { c.beginPath(); c.ellipse(sgn * 12.2, -14.5 + by, 2.6, 3.4, sgn * 0.3, 0, TAU); c.fill(); c.stroke(); }
  }
  // front arm pumping (running) — drawn over the hoodie
  if (running && !deadFlag) {
    c.save(); c.translate(10, -28 + by); c.rotate(-legSwing * 0.95 - 0.2);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 10);
    c.strokeStyle = ink; c.lineWidth = 9.6; c.stroke(); c.strokeStyle = HOOD; c.lineWidth = 5.6; c.stroke();
    c.beginPath(); c.moveTo(0.8, 1.5); c.lineTo(0.8, 9); c.strokeStyle = HHI; c.lineWidth = 1.6; c.globalAlpha = 0.6; c.stroke(); c.globalAlpha = 1;
    c.beginPath(); c.arc(0.4, 11.6, 3.8, 0, TAU); c.fillStyle = LEG; c.fill(); c.strokeStyle = ink; c.lineWidth = 2.4; c.stroke();
    c.restore();
  }
  // hood drawstrings
  c.strokeStyle = ink; c.lineWidth = 1.8;
  c.beginPath(); c.moveTo(-2.6, -30 + by); c.quadraticCurveTo(-3.4, -25 + by, -2.8, -20.5 + by); c.moveTo(2.6, -30 + by); c.quadraticCurveTo(3.4, -25 + by, 2.8, -20.5 + by); c.stroke();
  c.fillStyle = FACE; c.strokeStyle = ink; c.lineWidth = 1.3;
  for (const ax of [-2.8, 2.8]) { rr(c, ax - 1.2, -20.2 + by, 2.4, 3.2, 1.1); c.fill(); c.stroke(); }

  // ===== HEAD (big hood + face window + ears) =====
  const hy = -47 + by;
  // hood dome
  rr(c, -17.5, hy, 35, 25, 12.5); c.fillStyle = HOOD; c.fill();
  c.save(); rr(c, -17.5, hy, 35, 25, 12.5); c.clip();
  c.fillStyle = HSH; c.globalAlpha = 0.85;
  c.beginPath(); c.moveTo(0, hy + 24); c.quadraticCurveTo(13, hy + 21, 17.5, hy + 10); c.lineTo(19, hy + 25); c.lineTo(2, hy + 25); c.closePath(); c.fill();
  c.fillStyle = HHI; c.globalAlpha = 0.8; c.beginPath(); c.ellipse(-7, hy + 6.5, 8, 4.4, -0.25, 0, TAU); c.fill();
  c.globalAlpha = 1; c.restore();
  rr(c, -17.5, hy, 35, 25, 12.5); c.strokeStyle = ink; c.lineWidth = 3.2; c.stroke();
  // hood center seam
  c.strokeStyle = ink; c.lineWidth = 1.5; c.globalAlpha = 0.7; c.beginPath(); c.moveTo(0, hy + 1); c.lineTo(0, hy + 4.5); c.stroke(); c.globalAlpha = 1;

  // EARS (poking out of the hood top) — left upright, right slightly bent tip
  // left ear (viewer's left)
  bgPoly(c, [[-15.5, hy + 3], [-20.5, hy - 14], [-4.2, hy + 0.5]], HOOD, ink, 3.0);
  bgPoly(c, [[-15.2, hy - 0.6], [-18.2, hy - 9.2], [-7.8, hy - 0.8]], EAR, null);
  bgPoly(c, [[-10.6, hy - 1.4], [-12.2, hy - 4.6], [-9.2, hy - 2.4]], FACE, null);
  // right ear with folded tip
  bgPoly(c, [[15.5, hy + 3], [20.2, hy - 13], [4.2, hy + 0.5]], HOOD, ink, 3.0);
  bgPoly(c, [[15.2, hy - 0.6], [18.0, hy - 8.8], [7.8, hy - 0.8]], EAR, null);
  bgPoly(c, [[10.6, hy - 1.4], [12.2, hy - 4.6], [9.2, hy - 2.4]], FACE, null);
  bgPoly(c, [[20.2, hy - 13], [22.2, hy - 8.8], [17.2, hy - 6.0]], HOOD, ink, 2.4);

  // FACE window (cream cat face)
  c.beginPath(); c.ellipse(0, hy + 14.4, 12.3, 10.0, 0, 0, TAU); c.fillStyle = FACE; c.fill();
  c.save(); c.beginPath(); c.ellipse(0, hy + 14.4, 12.3, 10.0, 0, 0, TAU); c.clip();
  c.fillStyle = '#F3DCA8'; c.globalAlpha = 0.7; c.beginPath(); c.ellipse(7, hy + 20, 10, 5.4, -0.3, 0, TAU); c.fill(); c.globalAlpha = 1;
  c.restore();
  c.beginPath(); c.ellipse(0, hy + 14.4, 12.3, 10.0, 0, 0, TAU); c.strokeStyle = ink; c.lineWidth = 2.6; c.stroke();

  // whiskers (2 per side, thin)
  c.strokeStyle = ink; c.lineWidth = 1.15; c.globalAlpha = 0.9;
  for (const sgn of [-1, 1]) {
    c.beginPath(); c.moveTo(sgn * 10.2, hy + 13.4); c.lineTo(sgn * 19.5, hy + 11.2); c.stroke();
    c.beginPath(); c.moveTo(sgn * 10.2, hy + 16.2); c.lineTo(sgn * 19, hy + 18); c.stroke();
  }
  c.globalAlpha = 1;

  // EYES / expression
  const ey = hy + 13.4;
  if (deadFlag) {
    // X X eyes
    c.strokeStyle = ink; c.lineWidth = 2.3;
    for (const ex of [-4.7, 4.7]) {
      c.beginPath(); c.moveTo(ex - 2.6, ey - 2.6); c.lineTo(ex + 2.6, ey + 2.6); c.moveTo(ex + 2.6, ey - 2.6); c.lineTo(ex - 2.6, ey + 2.6); c.stroke();
    }
    c.fillStyle = ink; c.beginPath(); c.ellipse(0, ey + 7.4, 2.2, 2.8, 0, 0, TAU); c.fill();
    c.fillStyle = '#F28B82'; c.beginPath(); c.ellipse(0.8, ey + 9.4, 1.5, 1.9, 0.2, 0, TAU); c.fill();
  } else if (scared) {
    // wide round eyes + shrunk pupils + open mouth + sweat drop
    for (const ex of [-4.6, 4.6]) {
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(ex, ey - 0.4, 4.1, 0, TAU); c.fill();
      c.strokeStyle = ink; c.lineWidth = 1.7; c.stroke();
      c.fillStyle = ink; c.beginPath(); c.arc(ex + p.facing * 0.5, ey - 0.2, 1.25, 0, TAU); c.fill();
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(ex - 1.1, ey - 1.5, 0.45, 0, TAU); c.fill();
    }
    // raised brows
    c.strokeStyle = ink; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(-7, ey - 6.2); c.lineTo(-2.4, ey - 6.9); c.moveTo(2.4, ey - 6.9); c.lineTo(7, ey - 6.2); c.stroke();
    // open mouth
    c.fillStyle = '#7A2A22'; c.beginPath(); c.ellipse(0, ey + 7.8, 2.9, 3.3, 0, 0, TAU); c.fill(); c.strokeStyle = ink; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = '#F28B82'; c.beginPath(); c.ellipse(0, ey + 9.4, 1.7, 1.3, 0, 0, TAU); c.fill();
    // sweat drop at temple
    c.fillStyle = '#7CC8FF'; c.strokeStyle = ink; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(13.2, hy + 4.2); c.quadraticCurveTo(16.6, hy + 9.6, 13.2, hy + 11.4); c.quadraticCurveTo(9.8, hy + 9.6, 13.2, hy + 4.2); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(12.2, hy + 9.2, 0.9, 0, TAU); c.fill();
  } else if (p.blink > 0) {
    c.strokeStyle = ink; c.lineWidth = 2.0;
    c.beginPath(); c.moveTo(-7.4, ey + 0.3); c.lineTo(-2.2, ey + 0.6); c.moveTo(2.2, ey + 0.6); c.lineTo(7.4, ey + 0.3); c.stroke();
  } else {
    // smug half-lidded eyes: white lower half + heavy lids + small pupils
    for (const sgn of [-1, 1]) {
      const ex = sgn * 5.1;
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.ellipse(ex, ey + 0.5, 3.9, 2.8, 0, 0, TAU); c.fill();
      c.strokeStyle = ink; c.lineWidth = 1.5; c.stroke();
      // pupil
      c.fillStyle = ink; c.beginPath(); c.ellipse(ex + (sgn > 0 ? 0.45 : 0.3), ey + 0.65, 1.35, 1.7, 0, 0, TAU); c.fill();
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(ex + 0.1, ey - 0.2, 0.45, 0, TAU); c.fill();
      // heavy eyelid (face color) covering the top ~45%, tilted for smug look
      c.save(); c.beginPath(); c.ellipse(ex, ey + 0.5, 3.8, 2.85, 0, 0, TAU); c.clip();
      c.fillStyle = FACE; c.beginPath();
      const tilt = sgn * 0.95; // outer corner slightly higher
      c.moveTo(ex - 4.4, ey - 3.4); c.lineTo(ex + 4.4, ey - 3.4); c.lineTo(ex + 4.4, ey - 0.2 + tilt * 0.5); c.lineTo(ex - 4.4, ey + 0.35 - tilt * 0.5); c.closePath(); c.fill();
      c.restore();
      // upper lid stroke
      c.strokeStyle = ink; c.lineWidth = 1.9;
      c.beginPath(); c.moveTo(ex - 3.9, ey + 0.35 - sgn * 0.35); c.lineTo(ex + 3.9, ey - 0.35 + sgn * 0.35); c.stroke();
    }
    // cocked eyebrow on the right
    c.strokeStyle = ink; c.lineWidth = 1.7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(2.0, ey - 4.7); c.quadraticCurveTo(5.4, ey - 5.9, 8.1, ey - 4.0); c.stroke();
    // left brow (lower, flat)
    c.beginPath(); c.moveTo(-7.4, ey - 3.9); c.lineTo(-2.4, ey - 4.2); c.stroke();
  }

  // nose + smug ω smirk
  if (!scared && !deadFlag) {
    c.fillStyle = EAR; c.beginPath(); c.moveTo(-1.6, hy + 17.2); c.lineTo(1.6, hy + 17.2); c.lineTo(0, hy + 18.7); c.closePath(); c.fill();
    c.strokeStyle = ink; c.lineWidth = 1.45;
    c.beginPath(); c.moveTo(0, hy + 18.7); c.lineTo(0, hy + 19.7); c.stroke();
    c.beginPath(); c.moveTo(-3.5, hy + 19.6); c.quadraticCurveTo(-1.9, hy + 21.5, 0, hy + 19.7); c.quadraticCurveTo(1.9, hy + 21.5, 3.5, hy + 19.6); c.stroke();
    // smirk corner
    c.lineWidth = 1.3; c.beginPath(); c.moveTo(3.5, hy + 19.6); c.quadraticCurveTo(4.5, hy + 19.0, 4.9, hy + 18.1); c.stroke();
  } else if (!scared && deadFlag) {
    c.fillStyle = EAR; c.beginPath(); c.moveTo(-1.4, hy + 17.4); c.lineTo(1.4, hy + 17.4); c.lineTo(0, hy + 18.6); c.closePath(); c.fill();
  }

  c.restore();
}


// ---------- fx draw ----------
function drawFx(c, front) {
  const fx = G.fx;
  for (let i = 0; i < fx.length; i++) {
    const f = fx[i];
    const k = clamp(f.life / f.max, 0, 1);
    if (front) {
      if (f.k !== 'conf') continue;
      c.save(); c.translate(f.x, f.y); c.rotate(f.rot);
      c.globalAlpha = clamp(f.life * 3, 0, 1);
      c.fillStyle = f.color; c.fillRect(-f.w / 2, -f.h / 2, f.w, f.h);
      c.restore();
    } else {
      if (f.k === 'conf') continue;
      if (f.k === 'dust' || f.k === 'smoke') {
        c.globalAlpha = k * (f.k === 'smoke' ? 0.75 : 0.7);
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

// ---------- world render ----------
function drawWorld() {
  const c = ctx, st = G.st, pal = G.pal;
  // ---- screen-space background with parallax
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (bgC) {
    const shift = G.camX * 0.22 * scale;
    const bw = bgC.width / DPR, bh = bgC.height / DPR;
    c.drawImage(bgC, -shift, 0, bw, bh);
  }
  drawBgAnim(c, st, pal, G.camX, G.time);
  // ---- world transform
  c.setTransform(S, 0, 0, S, -G.camX * S + G.camShakeX * DPR, G.camShakeY * DPR);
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
  else if (G.p && G.p.dead && G.p.deadT < 0.15) drawCat(c, G.p, G.time, true);
  // front (chaser & uiBlock & confetti)
  for (const e of st.ents) {
    if (e.type === 'chaser' || e.type === 'uiBlock') drawEnt(c, e, st, pal, G.time);
  }
  drawFx(c, true);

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
  drawIconBtn(c, bx - 38, by, bs, 'restart', ink, false, halo);
  drawIconBtn(c, bx - 76, by, bs, 'sound', ink, muted, halo);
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
  c.fillStyle = pal.bg; c.fillText(t.text, tx, ty + 1);
  c.restore();
}

// ---------- title / select / pause / ending ----------
function drawTitle() {
  const c = ctx, pal = PAL.cream;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  const t = G.time;
  if (titleBgC) {
    const off = (Math.sin(t * 0.25) * 0.5 + 0.5) * titleExtra * scale;
    c.drawImage(titleBgC, -off, 0, titleBgC.width / DPR, titleBgC.height / DPR);
  }
  c.setTransform(S, 0, 0, S, 0, 0);
  if (titleSceneC) c.drawImage(titleSceneC, -60, 0, viewW + 120, 560);
  // door at right
  drawDoor(c, { x: viewW * 0.80, baseY: FY, mode: 'real', state: 'idle', yOff: 0, legs: 0 }, pal, t);
  // real door must sit slightly lower than the decorative block? draw on floor
  // cat mascot
  const mx = viewW * 0.29;
  const fake = { x: mx - PW / 2, y: FY - PH, w: PW, h: PH, vx: 0, vy: 0, facing: 1, grav: 1, onGround: true, prevGround: true, sx: 1, sy: 1, exprT: 0, blink: Math.sin(t * 1.7) > 0.97 ? 0.1 : 0, blinkT: 2, runPhase: 0, spin: 0, fly: null };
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
  c.fillText('12개의 방, 0개의 자비', W / 2, H * 0.265 + titleSize * 0.68);
  c.globalAlpha = 1;
  // buttons
  const anyCleared = STAGE_NAMES.some((_, i) => savedCleared(i));
  let startIdx = 0; for (let i = 0; i < 12; i++) { if (savedCleared(i)) startIdx = i + 1; } startIdx = Math.min(startIdx, 11);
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
function drawSelect() {
  const c = ctx, pal = PAL.cream;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  // bg
  if (titleBgC) c.drawImage(titleBgC, 0, 0, titleBgC.width / DPR, titleBgC.height / DPR);
  if (grainPat) { c.globalAlpha = 0.055; c.fillStyle = grainPat; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
  // header
  const hdrY = H * 0.10;
  // back button
  c.save(); c.strokeStyle = pal.ink; c.lineWidth = 3; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(28, hdrY - 8); c.lineTo(18, hdrY); c.lineTo(28, hdrY + 8); c.stroke();
  c.beginPath(); c.moveTo(18, hdrY); c.lineTo(40, hdrY); c.stroke();
  c.restore();
  UI.hits.push({ id: 'back', x: 6, y: hdrY - 22, w: 48, h: 44 });
  c.fillStyle = pal.ink; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '400 ' + Math.round(clamp(H * 0.085, 20, 34)) + 'px ' + F_TITLE;
  c.fillText('스테이지', W / 2, hdrY);
  // total skull (best deaths sum of cleared)
  let total = 0, clearedN = 0;
  for (let i = 0; i < 12; i++) if (savedCleared(i)) { clearedN++; total += savedBest(i); }
  // total deaths pill badge (dark ink pill + cream text for clear contrast)
  c.font = '400 ' + Math.round(clamp(H * 0.05, 13, 18)) + 'px ' + F_TITLE;
  const tTxt = String(total);
  const tw2 = c.measureText(tTxt).width;
  const pillH = Math.max(26, clamp(H * 0.075, 24, 34));
  const pillW = 34 + tw2 + 14;
  const px0 = W - 60 - pillW, py0 = hdrY - pillH / 2;
  rr(c, px0 + 3, py0 + 4, pillW, pillH, pillH / 2); c.fillStyle = 'rgba(46,27,18,0.28)'; c.fill();
  rr(c, px0, py0, pillW, pillH, pillH / 2); c.fillStyle = pal.ink; c.fill();
  drawSkull(c, px0 + 16, hdrY, 7.5, pal.bg, pal.ink);
  c.fillStyle = pal.bg; c.textAlign = 'left'; c.textBaseline = 'middle';
  c.fillText(tTxt, px0 + 27, hdrY + 1);
  // grid 4x3
  const side = Math.max(18, W * 0.055), top = hdrY + clamp(H * 0.075, 20, 32), bottom = H - clamp(H * 0.035, 8, 16);
  const gap = Math.max(6, W * 0.014);
  const tw = (W - side * 2 - gap * 3) / 4;
  const th = (bottom - top - gap * 2) / 3;
  for (let i = 0; i < 12; i++) {
    const col = i % 4, row = (i / 4) | 0;
    const x = side + col * (tw + gap), y = top + row * (th + gap);
    const p2 = PAL[STAGE_PAL[i]];
    const unlocked = stageUnlocked(i), cleared = savedCleared(i);
    // card
    rr(c, x + 3, y + 4, tw, th, 10); c.fillStyle = pal.shadow; c.fill();
    rr(c, x, y, tw, th, 10); c.fillStyle = p2.bg; c.fill();
    c.save(); rr(c, x, y, tw, th, 10); c.clip();
    // bottom ground strip
    const stripH = Math.max(12, th * 0.24);
    c.fillStyle = p2.terr; c.fillRect(x, y + th - stripH, tw, stripH);
    c.fillStyle = p2.terrHi; c.fillRect(x, y + th - stripH, tw, 3);
    drawTerrainPattern(c, x, y + th - stripH, tw, stripH, p2);
    // mini door
    const dw = Math.max(12, th * 0.19), dh = dw * 1.42;
    const dx = x + tw * 0.79, dy = y + th - stripH - dh + 2;
    archPath(c, dx, dy, dw, dh); c.fillStyle = p2.doorFrame; c.fill(); c.strokeStyle = p2.terrInk; c.lineWidth = 1.6; c.stroke();
    archPath(c, dx + dw * 0.16, dy + dw * 0.16, dw * 0.68, dh - dw * 0.16); c.fillStyle = p2.doorIn; c.fill();
    c.fillStyle = p2.doorHole; c.beginPath(); c.arc(dx + dw / 2, dy + dh * 0.56, dw * 0.1, 0, TAU); c.fill();
    // little smug hood-cat mascot on strip (cat style 2 tone)
    const cx2 = x + tw * 0.60, cy2 = y + th - stripH + 1;
    rr(c, cx2 - 6, cy2 - 11, 12, 11, 4); c.fillStyle = p2.cat; c.fill(); c.strokeStyle = p2.catInk; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = p2.catLo; c.fillRect(cx2 - 5.4, cy2 - 3.4, 10.8, 2.2);
    c.beginPath(); c.moveTo(cx2 - 5, cy2 - 17.5); c.lineTo(cx2 - 6.8, cy2 - 23.8); c.lineTo(cx2 - 1.2, cy2 - 19.2); c.closePath(); c.fillStyle = p2.cat; c.fill(); c.strokeStyle = p2.catInk; c.lineWidth = 1.4; c.lineJoin = 'round'; c.stroke();
    c.beginPath(); c.moveTo(cx2 + 5, cy2 - 17.5); c.lineTo(cx2 + 6.8, cy2 - 23.8); c.lineTo(cx2 + 1.2, cy2 - 19.2); c.closePath(); c.fill(); c.stroke();
    rr(c, cx2 - 6.6, cy2 - 19.4, 13.2, 10, 4.6); c.fillStyle = p2.cat; c.fill(); c.strokeStyle = p2.catInk; c.lineWidth = 1.5; c.stroke();
    c.beginPath(); c.ellipse(cx2, cy2 - 14.6, 4.4, 3.7, 0, 0, TAU); c.fillStyle = p2.catFace; c.fill(); c.strokeStyle = p2.catInk; c.lineWidth = 1.1; c.stroke();
    // smug half-lidded eyes + ω smirk
    c.strokeStyle = p2.catInk; c.lineWidth = 1.05; c.lineCap = 'round';
    c.beginPath(); c.moveTo(cx2 - 3.2, cy2 - 15.0); c.lineTo(cx2 - 1.0, cy2 - 15.3); c.moveTo(cx2 + 1.0, cy2 - 15.3); c.lineTo(cx2 + 3.2, cy2 - 15.0); c.stroke();
    c.fillStyle = p2.catInk; c.fillRect(cx2 - 2.2, cy2 - 14.9, 1.25, 1.7); c.fillRect(cx2 + 0.95, cy2 - 14.9, 1.25, 1.7);
    c.lineWidth = 0.9; c.beginPath(); c.moveTo(cx2 - 1.4, cy2 - 12.5); c.quadraticCurveTo(cx2 - 0.6, cy2 - 11.6, cx2, cy2 - 12.4); c.quadraticCurveTo(cx2 + 0.6, cy2 - 11.6, cx2 + 1.5, cy2 - 12.7); c.stroke();
    c.restore();
    rr(c, x, y, tw, th, 10); c.strokeStyle = pal.ink; c.lineWidth = 2.6; c.stroke();
    // number
    const tink = p2.hud;
    c.fillStyle = tink; c.textAlign = 'left'; c.textBaseline = 'top';
    c.font = '400 ' + Math.round(Math.min(th * 0.34, tw * 0.24)) + 'px ' + F_TITLE;
    c.fillText(String(i + 1).padStart(2, '0'), x + 9, y + 6);
    // name
    c.font = '400 ' + Math.round(clamp(Math.min(th * 0.135, tw * 0.115), 8, 13)) + 'px ' + F_UI;
    c.textBaseline = 'bottom'; c.fillStyle = tink; c.globalAlpha = 0.82;
    c.fillText(STAGE_NAMES[i], x + 9, y + th - stripH - 5);
    c.globalAlpha = 1;
    // cleared badge
    if (cleared) {
      const br = Math.min(th * 0.13, 11), bx3 = x + tw - br - 6, by3 = y + br + 6;
      c.fillStyle = p2.accent; c.beginPath(); c.arc(bx3, by3, br, 0, TAU); c.fill(); c.strokeStyle = p2.ink; c.lineWidth = 2; c.stroke();
      c.strokeStyle = p2.ink; c.lineWidth = 2.2; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(bx3 - br * 0.45, by3); c.lineTo(bx3 - br * 0.1, by3 + br * 0.36); c.lineTo(bx3 + br * 0.5, by3 - br * 0.34); c.stroke();
      // best deaths (on strip, left)
      c.font = '400 ' + Math.round(clamp(th * 0.145, 8, 12)) + 'px ' + F_TITLE; c.textAlign = 'left'; c.textBaseline = 'middle';
      const sk = Math.max(3.6, stripH * 0.26);
      drawSkull(c, x + 11 + sk, y + th - stripH / 2 + 1, sk, p2.bg, p2.terr);
      c.fillStyle = p2.bg;
      c.fillText(String(savedBest(i)), x + 14 + sk * 2, y + th - stripH / 2 + 2);
    }
    if (!unlocked) {
      rr(c, x, y, tw, th, 10); c.fillStyle = 'rgba(30,22,16,0.58)'; c.fill();
      // padlock
      const lx = x + tw / 2, ly = y + th / 2;
      rr(c, lx - 8, ly - 2, 16, 13, 3); c.fillStyle = '#F4E8D4'; c.fill();
      c.strokeStyle = '#2E1B12'; c.lineWidth = 2.2; c.stroke();
      c.beginPath(); c.arc(lx, ly - 3, 5.5, Math.PI, 0); c.stroke();
      c.fillStyle = '#2E1B12'; c.beginPath(); c.arc(lx, ly + 4, 1.8, 0, TAU); c.fill();
    } else {
      UI.hits.push({ id: 'stage', i, x, y, w: tw, h: th });
    }
  }
  // sound button
  drawIconBtn(c, W - 14 - 30, 10, 30, 'sound', pal.ink, muted);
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
  c.fillStyle = 'rgba(10,6,10,0.55)'; c.fillRect(0, 0, W, H);
  const cw = Math.min(W * 0.66, 420), chh = Math.min(H * 0.82, 340);
  const cx = W / 2, cy = H / 2;
  RR(c, cx - cw / 2 + 5, cy - chh / 2 + 6, cw, chh, 18); c.fillStyle = 'rgba(0,0,0,0.4)'; c.fill();
  RR(c, cx - cw / 2, cy - chh / 2, cw, chh, 18); c.fillStyle = pal.pill; c.fill();
  c.strokeStyle = pal.ink; c.lineWidth = 4; c.stroke();
  c.fillStyle = pal.pillInk; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '400 ' + Math.round(clamp(H * 0.12, 26, 44)) + 'px ' + F_TITLE;
  c.fillText('인성 통과!', cx, cy - chh * 0.27);
  c.font = '400 ' + Math.round(clamp(H * 0.05, 13, 19)) + 'px ' + F_UI;
  let total = 0; for (let i = 0; i < 12; i++) total += savedBest(i);
  c.fillText('12개의 방을 모두 빠져나왔다', cx, cy - chh * 0.07);
  drawSkull(c, cx - 36, cy + chh * 0.07, 8, pal.pillInk, pal.pill);
  c.fillStyle = pal.pillInk;
  c.font = '400 ' + Math.round(clamp(H * 0.06, 15, 22)) + 'px ' + F_TITLE;
  c.textAlign = 'left'; c.fillText('총 사망 ' + total + '회', cx - 22, cy + chh * 0.075);
  c.textAlign = 'center';
  const bw = cw * 0.38, bh = clamp(chh * 0.15, 32, 46), gap = 10;
  const by = cy + chh * 0.2;
  const b1x = cx - bw - gap / 2, b2x = cx + gap / 2;
  RR(c, b1x, by, bw, bh, bh / 2); c.fillStyle = pal.pillInk; c.fill();
  c.fillStyle = pal.pill; c.font = '400 ' + Math.round(bh * 0.42) + 'px ' + F_UI; c.fillText('스테이지 선택', b1x + bw / 2, by + bh / 2 + 1);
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
  drawBanner();
  drawToast();
  if (G.mode === 'clear' && G.clearT > 0.45) {
    const c = ctx; c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.font = '400 ' + Math.round(Math.max(12, H * 0.042)) + 'px ' + F_UI; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#ffffff'; c.globalAlpha = 0.75 + 0.25 * Math.sin(G.time * 5);
    c.fillText('탭하면 계속', W / 2, H * 0.72);
    c.globalAlpha = 1;
  }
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
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
  }
  return null;
}
function firstStageToPlay() {
  let idx = 0;
  for (let i = 0; i < 12; i++) if (savedCleared(i)) idx = i + 1;
  return Math.min(idx, 11);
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
}
function skipClear() {
  if (G.mode === 'clear' && G.clearT > 0.3) advanceAfterClear();
}
function act(hit) {
  if (!hit) return;
  sfx('ui');
  switch (hit.id) {
    case 'start': startStage(clamp(hit.i || 0, 0, 11)); break;
    case 'select': G.mode = 'select'; break;
    case 'back': G.mode = 'title'; break;
    case 'stage': startStage(hit.i); break;
    case 'resume': G.mode = 'play'; break;
    case 'restart': case 'hud_restart': restartStage(); break;
    case 'toSelect': G.mode = 'select'; G.st = null; G.p = null; break;
    case 'toTitle': G.mode = 'title'; G.st = null; G.p = null; break;
    case 'hud_pause': togglePause(); break;
    case 'hud_sound': case 'sound': toggleMute(); break;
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
  if (G.mode === 'clear') { skipClear(); return; }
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

// ---------- test / QA API ----------
window.__IM = {
  get fontsReady() { return fontsReady; },
  get mode() { return G.mode; },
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
      cx: p.x + PW / 2, feet: p.y + PH, onGround: p.onGround, dead: p.dead, grav: p.grav,
      fly: !!p.fly, onSeesaw: p.onSeesaw, deaths: G.deaths, cleared: G.cleared, clearT: G.clearT,
      camX: G.camX, t: G.simT, rev: !!(st.revs && st.revs.some(r => r.on)),
      banner: G.banner ? G.banner.text : null,
      fc: st.fcs && st.fcs.length ? !!st.fcs[0].started : null,
      cp: G.cp ? Math.round(G.cp.x) : null,
      fcs: st.fcs ? st.fcs.map(f => ({ started: !!f.started, cracked: !!f.cracked, flipped: !!f.flipped, x: f.x })) : [],
    };
  },
  tp(x, y) {
    const p = G.p; p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.onGround = false; p.prevGround = false; p.onSeesaw = false; p.fly = null; p.jumping = false; p.coyote = 0; p.buffer = 0;
    G.camX = camTarget(true);
  },
  setGrav(g) { G.p.grav = g; },
  ents() {
    const st = G.st; if (!st) return [];
    return st.ents.map(e => ({ type: e.type, x: e.x, y: e.y, x0: e.x, x1: e.x1 != null ? e.x1 : e.x + (e.w || 0), w: e.w, h: e.h, state: e.state, mode: e.mode, hidden: !!e.hidden, active: !!e.active, prog: e.prog, th: e.th, dir: e.dir, headTop: e.headTop, slides: e.slides, fallen: !!e.fallen, bx: e.type === 'uiBlock' ? e.x : e.x + (e.w || 0) / 2, hopT: e.hop ? e.hop.t : null, ph: e.type === 'press' ? ((e.t + e.phase) % e.period + e.period) % e.period : undefined, period: e.period, curH: e.curH, sy: e.sy, rot: e.rot, t: e.t }));
  },
  audit(i) { return auditStage(i == null ? G.stageIdx : i); },
  auditAll() { const r = []; for (let i = 0; i < STAGES.length; i++) r.push(auditStage(i)); return r; },
  rawStage(i) {
    const st = STAGES[i]();
    return { id: st.id, name: st.name, width: st.width, spawnX: st.spawnX, lowG: st.lowG,
      solids: st.solids.map(s => ({ x: s.x, y: s.y, w: s.w, h: s.h, style: s.style })),
      signs: st.signs, spikes: st.spikes,
      revs: st.revs, flips: st.flips, fcs: st.fcs, holes: st.holes,
      ents: st.ents.map(e => ({ type: e.type, x: e.x, y: e.y, px: e.px, py: e.py, w: e.w, h: e.h, mode: e.mode, trigX0: e.trigX0, trigX1: e.trigX1, cornerX: e.cornerX, railX0: e.railX0, railX1: e.railX1, zoneX0: e.zoneX0, zoneX1: e.zoneX1, power: e.power, triggerX: e.triggerX, v0: e.v0, vmax: e.vmax, maxSlides: e.maxSlides, autoStep: e.autoStep })) };
  },
  unlockAll() { for (let i = 0; i < 12; i++) { lsSet('c.' + i, '1'); lsSet('b.' + i, 3); } },
  resetSave() { try { for (let i = 0; i < 12; i++) { localStorage.removeItem(LS_PREFIX + 'c.' + i); localStorage.removeItem(LS_PREFIX + 'b.' + i); localStorage.removeItem(LS_PREFIX + 'd.' + i); } localStorage.removeItem(LS_PREFIX + 'done'); } catch (e) {} },
  forceClear() { if (G.st) { const d = G.st.ents.find(e => e.type === 'door' && (e.mode === 'real' || e.mode === 'finalReal') && !e.hidden); clearStage(d || { x: G.p.x, baseY: FY }, G.stageIdx === 11); } },
  G, IN,
  get colliders() { return COLL.map(c => ({ x: c.x, y: c.y, w: c.w, h: c.h, ent: c.ent ? c.ent.type : null })); },
};

initGame();
})();
