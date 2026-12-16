/* Dialogue portrait overlay (v12) for story cutscenes (VN screen) and in-fight talks (Mission 2 canvas talks, Chapter 1 talks).
 * Scene darkened ~55%; speaker bright and large on their side, listener dimmed on the other side; existing text box style. */
(() => {
'use strict';
const P = 'assets/img/portraits/';
const SIDE = { Hibiki: 'left', Tsubasa: 'left', Chris: 'right', Maria: 'right', Genjuro: 'right', Shinji: 'right' };
const NAMEONLY = new Set(['Nastassja']);
const cache = {};
function image(src) { if (!src) return null; if (!cache[src]) { const im = new Image(); im.src = src; cache[src] = im; } return cache[src]; }

function who(L, G) {
  let s = (L && L.speaker) || '';
  if (s === '$char' || s === 'player') s = (G && G.char && G.char.name) || '';
  s = s.replace(/\s*\(comms\)\s*/i, '').trim();
  const D = window.SOTS_DATA;
  const c = D && Object.values(D.characters).find(x => x.name === s || x.id === s.toLowerCase());
  return c ? c.name : s;
}
// ctxInfo: { fight: bool, transformed: bool, concert: bool }
function portraitFor(L, G, info) {
  const w = who(L, G);
  if (!SIDE[w] || NAMEONLY.has(w)) return null;
  const lp = L.portrait;
  if (typeof lp === 'string' && /tsubasa_concert/.test(lp)) return 'assets/img/m2/tsubasa_concert_portrait.webp';
  if (w === 'Genjuro') return P + 'genjuro.webp';
  if (w === 'Shinji') return P + 'shinji.webp';
  const id = w.toLowerCase();
  let gear = !!(info.fight || info.transformed);
  if (lp === 'transformed') gear = true;
  if (info.concert && !info.transformed && w === 'Tsubasa') return 'assets/img/m2/tsubasa_concert_portrait.webp';
  return P + id + (gear ? '_gear' : '_casual') + '.webp';
}

// state per dialogue sequence: remembers the last other speaker so the listener can be shown
function Tracker() { this.last = {}; this.prevSpeaker = null; }
Tracker.prototype.pair = function (L, G, info) {
  const w = who(L, G), src = portraitFor(L, G, info);
  if (src) this.last[w] = src;
  let listener = null, lname = null;
  // listener = most recent other character with a portrait
  const others = Object.keys(this.last).filter(n => n !== w);
  if (!others.length && info.fight && info.foe && info.foe !== w && SIDE[info.foe] && info.foePortrait) { this.last[info.foe] = info.foePortrait; others.push(info.foe); }
  if (this.prevOther && this.prevOther !== w && this.last[this.prevOther]) lname = this.prevOther;
  else if (others.length) lname = others[others.length - 1];
  if (src) this.prevOther = w;
  if (lname) listener = this.last[lname];
  if (!src) return { speaker: null, listener: null, side: 'left', name: w };
  const side = SIDE[w] || 'left';
  return { speaker: src, listener, side, name: w, listenerName: lname };
};

// ---------- canvas drawing (in-fight talks) ----------
const DIM = 0.55;
function drawPortrait(ctx, src, side, bright) {
  const im = image(src); if (!im || !im.naturalWidth) return;
  // portraits are 720x720 busts with transparent margins; draw large, bottom anchored, slightly off the edge
  const h = bright ? 760 : 700, w = h * im.width / im.height;
  const cx = side === 'left' ? 330 : 950;
  ctx.save();
  ctx.globalAlpha = bright ? 1 : 0.55;
  if (!bright) ctx.filter = 'brightness(0.55)';
  ctx.drawImage(im, cx - w / 2, 720 - h + (bright ? 20 : 50), w, h);
  ctx.restore();
}
function wrap(ctx, text, maxW) {
  const words = (text || '').split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW) { if (cur) lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}
function drawHint(ctx, x, y) {   // key hint with a drawn triangle (the glyph was missing from the font)
  ctx.save(); ctx.font = '16px Pixelify'; ctx.fillStyle = '#ffffff99'; ctx.textAlign = 'right';
  const label = 'Enter / Space / J';
  ctx.fillText(label, x - 18, y);
  ctx.fillStyle = '#ffffffaa'; ctx.beginPath(); ctx.moveTo(x - 12, y - 12); ctx.lineTo(x, y - 12); ctx.lineTo(x - 6, y - 4); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawCanvasOverlay(ctx, T, pair, opt) {
  opt = opt || {};
  const line = T.lines[T.i];
  ctx.save();
  ctx.fillStyle = `rgba(0,0,0,${DIM})`; ctx.fillRect(0, 0, 1280, 720);
  if (pair.speaker) {
    if (pair.listener) drawPortrait(ctx, pair.listener, pair.side === 'left' ? 'right' : 'left', false);
    drawPortrait(ctx, pair.speaker, pair.side, true);
  }
  // text box: same style as before (dark box, orange border)
  const bx = 60, by = 500, bw = 1160, bh = 190;
  const g = ctx.createLinearGradient(0, by, 0, by + bh);
  g.addColorStop(0, 'rgba(26,16,32,0.93)'); g.addColorStop(1, 'rgba(13,8,18,0.95)');
  ctx.fillStyle = g; ctx.strokeStyle = '#ffb04a'; ctx.lineWidth = 3;
  rr(ctx, bx, by, bw, bh, 14); ctx.fill(); ctx.stroke();
  const nm = (line.speaker || '') + (line.comms ? ' (comms)' : '');
  if (nm) {
    ctx.font = '28px Pixelify, sans-serif';
    const nw = ctx.measureText(nm).width + 44;
    const ng = ctx.createLinearGradient(0, by - 24, 0, by + 18); ng.addColorStop(0, '#ff9a3c'); ng.addColorStop(1, '#e0561a');
    ctx.fillStyle = ng; rr(ctx, bx + 28, by - 24, nw, 42, 8); ctx.fill(); ctx.strokeStyle = '#ffffff66'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(nm, bx + 50, by + 6);
  }
  ctx.font = "600 30px system-ui, 'Segoe UI', sans-serif"; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left';
  const shown = T.n != null ? (line.text || '').slice(0, Math.floor(T.n)) : (line.text || '');
  wrap(ctx, shown, bw - 70).slice(0, 3).forEach((ln, i) => ctx.fillText(ln, bx + 34, by + 82 + i * 40));
  if (T.n == null || T.n >= (line.text || '').length) drawHint(ctx, bx + bw - 24, by + bh - 18);
  ctx.restore();
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// ---------- hook Mission 2 talks ----------
const M2 = window.SOTS_M2;
if (M2 && M2.drawTalk) {
  let tr = new Tracker(), lastTalk = null;
  M2.drawTalk = function (F, ctx) {
    const M = F.m2, T = M && M.talk; if (!T || !T.lines[T.i]) return;
    if (lastTalk !== T) { tr = new Tracker(); lastTalk = T; }
    const transformed = ['transform', 'fightintro', 'fight', 'outro', 'win'].includes(M.phase) || M.transformed;
    const pair = tr.pair(T.lines[T.i], window.SOTS.G, { fight: M.phase === 'fight' || M.phase === 'fightintro', transformed, concert: true, foe: 'Maria', foePortrait: P + 'maria_gear.webp' });
    drawCanvasOverlay(ctx, T, pair);
  };
}
// ---------- hook Chapter 1 talks ----------
const C1 = window.SOTS_CH1;
if (C1 && C1.drawTalk) {
  let tr = new Tracker(), lastTalk = null;
  C1.drawTalk = function (F, ctx) {
    const T = F.ch1Talk; if (!T || T.done || !T.lines[T.i]) return;
    if (lastTalk !== T) { tr = new Tracker(); lastTalk = T; }
    const pair = tr.pair(T.lines[T.i], window.SOTS.G, { fight: true, transformed: true, foe: 'Chris', foePortrait: P + 'chris_gear.webp' });
    drawCanvasOverlay(ctx, T, pair);
  };
}

// ---------- VN screen (story cutscenes) ----------
function setupVN() {
  const scr = document.getElementById('scr-vn'); if (!scr || document.getElementById('vn-dim')) return;
  const st = document.createElement('style');
  st.textContent = `
#vn-dim { position:absolute; inset:0; background:rgba(0,0,0,0.55); pointer-events:none; z-index:1; }
.vn-ov { position:absolute; bottom:-20px; height:760px; pointer-events:none; z-index:2; transition:opacity .2s; }
.vn-ov.dim { filter:brightness(0.55); opacity:0.6; bottom:-50px; height:700px; }
.vn-ov.hide { opacity:0; }
#scr-vn .vn-box, #scr-vn .btn { z-index:3; }
#scr-vn .vn-portrait { display:none; }`;
  document.head.appendChild(st);
  const dim = document.createElement('div'); dim.id = 'vn-dim';
  const a = document.createElement('img'); a.id = 'vn-left'; a.className = 'vn-ov hide'; a.alt = '';
  const b = document.createElement('img'); b.id = 'vn-right'; b.className = 'vn-ov hide'; b.alt = '';
  const bg = document.getElementById('vn-bg');
  bg.after(dim, a, b);
  const nx = document.getElementById('vn-next');
  if (nx) { nx.innerHTML = ''; nx.style.width = '0'; nx.style.height = '0'; nx.style.borderLeft = '11px solid transparent'; nx.style.borderRight = '11px solid transparent'; nx.style.borderTop = '14px solid #ffd36a'; }
  let tr = new Tracker(), wasActive = false;
  const place = (el, side) => { el.style.left = side === 'left' ? '330px' : '950px'; el.style.transform = 'translateX(-50%)'; };
  function refresh() {
    const active = scr.classList.contains('on');
    if (active && !wasActive) tr = new Tracker();
    wasActive = active;
    if (!active) return;
    const VN = window.SOTS.SCENES.VN, L = VN.lines && VN.lines[VN.i]; if (!L) return;
    const G = window.SOTS.G;
    const pair = tr.pair(L, G, { fight: false, transformed: false, concert: !!(G.chapter && G.chapter.id === 'm2') });
    const L_el = a, R_el = b;
    const set = (el, src, dimmed) => { if (src) { if (el.getAttribute('src') !== src) el.src = src; el.classList.remove('hide'); el.classList.toggle('dim', dimmed); } else el.classList.add('hide'); };
    const sp = pair.speaker, li = pair.listener;
    if (pair.side === 'left') { place(L_el, 'left'); place(R_el, 'right'); set(L_el, sp, false); set(R_el, li, true); }
    else { place(R_el, 'right'); place(L_el, 'left'); set(R_el, sp, false); set(L_el, li, true); }
  }
  new MutationObserver(refresh).observe(scr, { attributes: true, attributeFilter: ['class'] });
  const txt = document.getElementById('vn-text');
  if (txt) new MutationObserver(refresh).observe(txt, { childList: true, characterData: true, subtree: true });
  scr.addEventListener('click', () => setTimeout(refresh, 0));
  document.addEventListener('keydown', () => setTimeout(refresh, 0));
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupVN); else setupVN();
window.SOTS_DIALOGUE = { portraitFor, who };
})();
