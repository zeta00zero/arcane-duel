/* Hibiki XD sprites + per-press punch chain (v12). Hibiki only; Tsubasa / Maria / Chris keep their pixel sprites.
 * Sheets: assets/img/xd/hibiki_xd_{idle,run,punch,kick2}.webp (lossless). All share the idle scale; drawn at 0.82 like the old sprites.
 * Rules (hibiki_xd_punch.json notes): one press = one punch (guard > wind-up > impact > guard); hitbox only in the impact window;
 * a press during recovery queues the next punch of the chain jab > cross > uppercut > kick2; after a punch ends she holds the guard
 * and, with no press for ~0.5 s, goes back to idle and the chain resets to the jab. A press cancels the recovery (snappy). */
(() => {
'use strict';
const S = window.SOTS; if (!S || !S.SCENES) return;
const Fight = S.SCENES.Fight, ctx = S.ctx, D = window.SOTS_DATA;
const hb = D.characters.hibiki;
const SCALE = 0.82;
const SHEETS = {
  idle:   { src: 'assets/img/xd/hibiki_xd_idle.webp',  cell: [251, 252], anchor: [62, 248],  cols: 10 },
  run:    { src: 'assets/img/xd/hibiki_xd_run.webp',   cell: [272, 261], anchor: [70, 260],  cols: 4 },
  punch:  { src: 'assets/img/xd/hibiki_xd_punch.webp', cell: [356, 254], anchor: [152, 250], cols: 10 },
  kick2:  { src: 'assets/img/xd/hibiki_xd_kick2.webp', cell: [430, 276], anchor: [152, 270], cols: 6 }
};
const IMG = {};
for (const [k, s] of Object.entries(SHEETS)) { const im = new Image(); im.src = s.src; IMG[k] = im; }
const TINTS = {};
function tint(k, color) {
  const id = k + color; if (TINTS[id]) return TINTS[id];
  const im = IMG[k]; if (!im.naturalWidth) return null;
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return (TINTS[id] = c);
}
function draw(k, i, x, y, flip, src) {
  const s = SHEETS[k], im = src || IMG[k]; if (!im || !im.naturalWidth) return false;
  const [cw, ch] = s.cell, [ax, ay] = s.anchor;
  ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -SCALE : SCALE, SCALE);
  ctx.drawImage(im, (i % s.cols) * cw, Math.floor(i / s.cols) * ch, cw, ch, -ax, -ay, cw, ch); ctx.restore();
  return true;
}
const ready = () => Object.values(IMG).every(im => im.naturalWidth > 0);

// ---------- moves: XD punch chain replaces Hibiki's light chain ----------
const rep = (a, b, n) => Array.from({ length: n }, (_, i) => a + i * b);
const KICK_DURS = Array.from({ length: 30 }, (_, i) => (i % 2 ? 2 : 3));   // 24 fps on 60 Hz ticks (75 ticks = 1.25 s)
const M = hb.moves;
M.light1 = { frames: rep(0, 1, 10),  durs: Array(10).fill(5), hit: [3, 4],   dmg: 6,  reach: [0, 100], depth: 34, knock: 2.5, hitstun: 18, meter: 5, step: 2, chain: { light: 'light2' }, sfx: 'light', xd: 'jab' };
M.light2 = { frames: rep(10, 1, 9),  durs: Array(9).fill(5),  hit: [3, 4],   dmg: 7,  reach: [0, 110], depth: 34, knock: 3,   hitstun: 18, meter: 5, step: 3, chain: { light: 'xdupper' }, sfx: 'light', xd: 'cross' };
M.xdupper = { frames: rep(19, 1, 12), durs: Array(12).fill(5), hit: [3, 4],   dmg: 14, reach: [0, 120], depth: 40, knock: 14, hitstun: 30, meter: 8, step: 6, launch: 4, chain: { light: 'xdkick' }, sfx: 'heavy', shake: 7, xd: 'uppercut' };
// kick2: wide damage. impact window frames 10-22 of the kick sheet. multi: every 6 ticks the hit list resets so it can hit again.
M.xdkick = { frames: rep(0, 1, 30), durs: KICK_DURS, hit: [10, 22], dmg: 9, reach: [-90, 270], depth: 60, knock: 16, hitstun: 32, meter: 6, step: 0, multi: true, wide: true, launch: 6, chain: {}, sfx: 'heavy', shake: 10, xd: 'kick' };
for (const m of Object.values(M)) {   // same derivation as prepMoves in game.js
  if (!m.frames || !m.durs) continue;
  const hits = m.hit || [1], first = Math.min(...hits), last = Math.max(...hits);
  m.startup = m.durs.slice(0, first).reduce((a, b) => a + b, 0);
  m.active = m.durs.slice(first, last + 1).reduce((a, b) => a + b, 0);
  m.recovery = m.durs.slice(last + 1).reduce((a, b) => a + b, 0);
}
const CHAIN = ['light1', 'light2', 'xdupper', 'xdkick'];
const NEXT = { light1: 'light2', light2: 'xdupper', xdupper: 'xdkick', xdkick: null };
const RESET_TICKS = 30;   // ~0.5 s
const isXD = (F, c) => (c || F.c) && (c || F.c).id === 'hibiki';

function frameOf(m, mt) { let acc = 0; for (let i = 0; i < m.durs.length; i++) { acc += m.durs[i]; if (mt < acc) return i; } return m.durs.length - 1; }

// ---------- chain memory ----------
const origStart = Fight.startMove;
Fight.startMove = function (id, k = 0) {
  const p = this.p;
  if (isXD(this) && p === this.player) {
    if (id === 'light1' && p.xdNext && p.xdWin > 0 && NEXT[p.xdLast]) id = NEXT[p.xdLast];   // continue the chain within 0.5 s
    if (CHAIN.includes(id)) { p.xdLast = id; p.xdQ = false; p.xdWin = 0; }
    else { p.xdNext = null; p.xdWin = 0; }
  }
  return origStart.call(this, id, k);
};

const origUpdate = Fight.updatePlayer;
Fight.updatePlayer = function () {
  const p = this.p, c = this.c;
  if (!isXD(this) || p !== this.player) return origUpdate.call(this);
  const wasAttack = p.state === 'attack' && CHAIN.includes(p.move);
  const prevMove = p.move;
  // keep a light press made during wind-up / impact until the recovery starts (the engine's buffer is only 14 ticks)
  if (wasAttack) {
    const m = c.moves[p.move];
    if (m && p.mt < m.startup + m.active && p.buf.some(b => b.b === 'light')) { p.xdQ = true; p.buf = p.buf.filter(b => b.b !== 'light'); }
    if (m && p.xdQ && p.mt >= m.startup + m.active) { p.buf.push({ b: 'light', t: 3 }); p.xdQ = false; }
  }
  const st0 = p.state;
  origUpdate.call(this);
  // chain bookkeeping after the engine step
  if (wasAttack && !(p.state === 'attack' && p.move === prevMove)) {
    // this punch ended (or chained into the next one)
    if (p.state === 'attack' && CHAIN.includes(p.move)) { /* chained */ }
    else {
      p.xdLast = prevMove;
      if (NEXT[prevMove]) { p.xdNext = NEXT[prevMove]; p.xdWin = RESET_TICKS; p.xdGuard = true; }
      else { p.xdNext = null; p.xdWin = 0; p.xdGuard = true; p.xdGuardT = RESET_TICKS; }   // after the kick: guard briefly, then idle, chain reset
    }
  }
  if (p.state !== 'attack') {
    if (p.xdWin > 0) { p.xdWin--; if (p.xdWin === 0) { p.xdNext = null; p.xdGuard = false; } }
    if (p.xdGuardT > 0) { p.xdGuardT--; if (p.xdGuardT === 0) p.xdGuard = false; }
    if (p.state !== 'idle' && p.state !== 'walk' && st0 !== p.state && !p.xdWin) { p.xdGuard = false; }
    if (['hit', 'down', 'ko', 'jump', 'dash'].includes(p.state)) { p.xdNext = null; p.xdWin = 0; p.xdGuard = false; p.xdQ = false; }
  }
};

// wide kick: reset hit list periodically so each enemy can be hit more than once across the window
const origCheck = Fight.checkHits;
Fight.checkHits = function (m) {
  if (m && m.wide && isXD(this) && this.p === this.player) {
    const p = this.p; p.xdHitT = (p.xdHitT || 0) + 1;
    if (p.xdHitT % 7 === 0) p.hitIds = new Set();
  }
  return origCheck.call(this, m);
};

// ---------- drawing ----------
const FALLBACK = {};   // action -> fallback used (for reporting)
const origDraw = Fight.drawPlayer;
Fight.drawPlayer = function (cam, fp, fc) {
  const p = fp || this.p, c = fc || this.c;
  if (!isXD(this, c) || !ready()) return origDraw.call(this, cam, fp, fc);
  let k = 'idle', i = 0, tintC = null, flash = 0, trail = 0;
  const guardHold = p.xdGuard && (p.state === 'idle' || p.state === 'walk');
  if (p.state === 'attack') {
    const m = c.moves[p.move];
    const fi = m && m.durs ? frameOf(m, Math.max(0, p.mt - 1)) : 0;
    if (p.move === 'light1') { k = 'punch'; i = fi; }
    else if (p.move === 'light2') { k = 'punch'; i = 10 + fi; }
    else if (p.move === 'xdupper') { k = 'punch'; i = 19 + fi; }
    else if (p.move === 'xdkick') {
      k = 'kick2'; i = fi;
      if (fi >= 10 && fi <= 24) trail = fi;
    } else if (m && m.xd == null) {
      // heavy / charged / air moves: nearest XD frame
      if (p.move === 'jumpKick') { k = 'kick2'; i = 16; FALLBACK.jumpKick = 'kick spin (kick2 frame 16)'; }
      else if (p.move === 'dive') { k = 'kick2'; i = 4; FALLBACK.dive = 'crouch (kick2 frame 4)'; }
      else if (p.move === 'charge_l2') { k = 'punch'; i = 22; FALLBACK.charge_l2 = 'uppercut impact (punch frame 22)'; }
      else if (p.move === 'charge_l3') { k = 'punch'; i = 13; flash = 0.25; FALLBACK.charge_l3 = 'cross impact (punch frame 13) + flash'; }
      else { k = 'punch'; i = fi >= 2 ? 13 : 11; FALLBACK[p.move] = 'cross wind-up / impact (punch frames 11 / 13)'; }
    }
    if (p.trans) { k = 'punch'; i = 0; }
  } else if (p.trans) { k = 'punch'; i = 0; }
  else if (p.state === 'walk') { k = 'run'; i = Math.floor(this.t / 5.4) % 8;   }   // slowed run: 90 ms per frame, 0.72 s per cycle
  else if (p.state === 'idle' || p.state === 'pose') {
    if (guardHold) { k = 'punch'; i = 0; }
    else { k = 'idle'; i = Math.floor(p.t * 30 / 60) % 30; }
  }
  else if (p.state === 'jump') { k = 'kick2'; i = p.vz > 1 ? 7 : 9; FALLBACK.jump = 'takeoff frames (kick2 frames 7 / 9)'; }
  else if (p.state === 'land') { k = 'kick2'; i = 26; FALLBACK.land = 'landing crouch (kick2 frame 26)'; }
  else if (p.state === 'dash') { k = 'run'; i = 2; FALLBACK.dash = 'run frame 2 + speed lines'; }
  else if (p.state === 'charge') { k = 'punch'; i = 0; flash = 0.15 + 0.15 * Math.abs(Math.sin(p.t * 0.2)); FALLBACK.charge = 'guard (punch frame 0) + pulsing flash'; }
  else if (p.state === 'hit') { k = 'punch'; i = 0; tintC = '#ff3a3a'; FALLBACK.hit = 'guard + red knockback tint'; }
  else if (p.state === 'down' || p.state === 'ko') { k = 'kick2'; i = 27; tintC = p.state === 'ko' ? '#555555' : '#ff6a6a'; FALLBACK[p.state] = 'landing crouch (kick2 frame 27) + tint'; }
  else if (p.state === 'ultpose') { k = 'punch'; i = 0; flash = 0.3 + 0.3 * Math.abs(Math.sin(p.t * 0.4)); FALLBACK.ultpose = 'guard + flash'; }
  else if (p.state === 'victory') { k = 'idle'; i = Math.floor(p.t * 30 / 60) % 30; FALLBACK.victory = 'idle loop'; }
  else { k = 'idle'; i = Math.floor(p.t * 30 / 60) % 30; }

  let x = p.x - cam; const y = p.y - p.z;
  if (p.state === 'charge') x += (p.chgK || 0) * 3 * (p.t % 4 < 2 ? -1 : 1);
  if (p.state === 'dash') {
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineCap = 'round';
    for (let s = 0; s < 6; s++) { const ly = y - 30 - s * 30 - (s * 13 % 11), l = 60 + (s * 47 % 70), off = (this.t * 9 + s * 37) % 50;
      ctx.lineWidth = s % 2 ? 2 : 3.5; ctx.beginPath(); ctx.moveTo(x - p.face * (50 + off), ly); ctx.lineTo(x - p.face * (50 + off + l), ly); ctx.stroke(); }
    ctx.restore();
  }
  const blink = p.inv > 0 && p.state !== 'ko' && p.state !== 'down' && Math.floor(p.t / 3) % 2;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  const rim = this.st.background && this.st.background.rim; if (rim) ctx.filter = `drop-shadow(0 0 1.5px ${rim})`;
  // white kick-trail arc, drawn in code, behind the character
  if (trail) drawTrail(x, y, p.face, trail);
  draw(k, i, x, y, p.face < 0);
  ctx.filter = 'none';
  if (tintC) { const t = tint(k, tintC); if (t) { ctx.globalAlpha = (blink ? 0.45 : 1) * 0.55; draw(k, i, x, y, p.face < 0, t); } }
  if (flash) { const t = tint(k, '#ffffff'); if (t) { ctx.globalAlpha = flash; draw(k, i, x, y, p.face < 0, t); } }
  ctx.restore();
  ctx.globalAlpha = 1;
  p.visFrame = null;
  if (this.debugHitbox && p.state === 'attack' && c.moves[p.move] && c.moves[p.move].xd) {
    const m = c.moves[p.move], fi = frameOf(m, Math.max(0, p.mt - 1));
    const on = fi >= Math.min(...m.hit) && fi <= Math.max(...m.hit);
    ctx.save(); ctx.strokeStyle = on ? '#ff3030' : '#ffffff66'; ctx.lineWidth = 2;
    const top = m.wide ? -250 : -200, bot = m.wide ? -40 : -30;
    const x0 = x + p.face * m.reach[0] * (m.wide ? SCALE : 1), x1 = x + p.face * m.reach[1] * (m.wide ? SCALE : 1);
    ctx.strokeRect(Math.min(x0, x1), y + top * (m.wide ? SCALE : 1), Math.abs(x1 - x0), (bot - top) * (m.wide ? SCALE : 1));
    ctx.restore();
  }
};

// crescent arc that sweeps around her during the spin and kick, fading after the peak
function drawTrail(x, y, face, fi) {
  const a = fi <= 22 ? 0.85 : Math.max(0, 0.85 - (fi - 22) * 0.4);
  if (a <= 0) return;
  const prog = Math.min(1, (fi - 9) / 12);          // sweep grows through the spin to the peak
  const cy = y - 135 * SCALE, R = 150 * SCALE;
  const start = -2.4 + (1 - prog) * 0.0, end = start + 1.2 + prog * 1.9;
  ctx.save(); ctx.translate(x, cy); ctx.scale(face, 1);
  ctx.globalCompositeOperation = 'lighter';
  for (let band = 0; band < 3; band++) {
    const r0 = R - band * 9 * SCALE, w = (16 - band * 4) * SCALE;
    ctx.beginPath();
    ctx.arc(0, 0, r0, start, end);
    ctx.arc(0, 0, r0 - w, end, start, true);
    ctx.closePath();
    const g = ctx.createLinearGradient(Math.cos(start) * r0, Math.sin(start) * r0, Math.cos(end) * r0, Math.sin(end) * r0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.6, `rgba(255,255,255,${0.35 * a})`); g.addColorStop(1, `rgba(255,255,255,${0.9 * a})`);
    ctx.fillStyle = g; ctx.fill();
  }
  ctx.restore();
}
window.SOTS.hibikiXD = { FALLBACK, SHEETS, IMG, CHAIN };
})();
