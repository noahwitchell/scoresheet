'use strict';
const KEY = 'scoresheet.v1';
const COLORS = ['#ff8f7a', '#7cc8ff', '#a5e07a', '#d9a6ff', '#ffd166', '#6fe0cf', '#ffa3cf', '#c9c3ae'];
const $ = id => document.getElementById(id);
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const show = n => String(n).replace('-', '−');

// A cell holds what was typed ("12+8"), so extra points can be added later. Its value is the sum, or null if blank.
const val = s => { const m = (s || '').match(/[+-]?\d+/g); return m ? m.reduce((a, n) => a + Number(n), 0) : null; };

const newGame = players => ({ id: uid(), name: '', date: Date.now(), low: false, players, rounds: [{}] });
let S;
try { S = JSON.parse(localStorage.getItem(KEY)); } catch { }
if (!S || !S.games || !S.games.length) { const g = newGame([]); S = { games: [g], cur: g.id, known: [] }; }

let G, sel, fresh = true, editing = -1, editRound = -1;
const undo = [];
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const mark = () => { undo.push(JSON.stringify(S)); if (undo.length > 100) undo.shift(); };
const total = (g, p) => g.rounds.reduce((a, r) => a + (val(r[p.id]) || 0), 0);
const played = (g, p) => g.rounds.some(r => val(r[p.id]) !== null);
const blankRound = r => G.players.every(p => val(r[p.id]) === null);
function leaders(g) {
  const ps = g.players.filter(p => played(g, p));
  if (!ps.length) return [];
  const t = ps.map(p => total(g, p)), best = g.low ? Math.min(...t) : Math.max(...t);
  return ps.filter((p, i) => t[i] === best);
}

function load() { // pick up the current game and select its first blank score
  G = S.games.find(g => g.id === S.cur) || S.games[0];
  S.cur = G.id; sel = null; fresh = true;
  if (!G.players.length) return;
  for (let r = 0; r < G.rounds.length && !sel; r++)
    for (let p = 0; p < G.players.length && !sel; p++)
      if (val(G.rounds[r][G.players[p].id]) === null) sel = { r, p };
  sel = sel || { r: G.rounds.length - 1, p: G.players.length - 1 };
}
function clamp() {
  if (!G.players.length) { sel = null; return; }
  sel = sel || { r: 0, p: 0 };
  sel.r = Math.min(sel.r, G.rounds.length - 1); sel.p = Math.min(sel.p, G.players.length - 1);
  fresh = true;
}

function draw(follow) {
  const lead = leaders(G);
  $('bTitle').innerHTML = `<b>${esc(G.name || 'Score Sheet')}</b><small>${G.low ? 'Low' : 'High'} score wins</small>`;
  $('bUndo').disabled = !undo.length;
  $('bRound').disabled = !G.players.length;
  if (!G.players.length) {
    $('scroll').innerHTML = '<div class="empty"><b>Who’s playing?</b>Tap + Player to add a column for each person.</div>';
  } else {
    $('scroll').innerHTML = `<table><thead><tr><th class="r"></th>` +
      G.players.map((p, i) => `<th class="p${lead.includes(p) ? ' lead' : ''}" style="--c:${p.color}"><button data-p="${i}"><span>${esc(p.name)}</span><strong>${show(total(G, p))}</strong></button></th>`).join('') +
      '</tr></thead><tbody>' + G.rounds.map((r, ri) => `<tr><th class="r"><button data-round="${ri}" aria-label="Round ${ri + 1}">${ri + 1}</button></th>` +
        G.players.map((p, pi) => {
          const v = val(r[p.id]), on = sel && sel.r === ri && sel.p === pi;
          return `<td class="${on ? 'sel' : ''}${v < 0 ? ' minus' : ''}"><button data-c="${ri},${pi}" aria-label="${esc(p.name)}, round ${ri + 1}${v === null ? ', blank' : ', ' + v}">${v === null ? '' : show(v)}</button></td>`;
        }).join('') + '</tr>').join('') + '</tbody></table>';
    fit();
  }
  document.querySelectorAll('#keys button').forEach(b => b.disabled = !sel);
  if (sel) {
    const s = G.rounds[sel.r][G.players[sel.p].id] || '';
    $('rWho').textContent = `Round ${sel.r + 1}, ${G.players[sel.p].name}`;
    $('rVal').textContent = /\d[+-]/.test(s) ? `${s.replace(/([+-])/g, ' $1 ').replace(/-/g, '−').trim().slice(-22)} = ${show(val(s))}` : show(s);
    if (follow) reveal();
  } else $('rWho').textContent = $('rVal').textContent = '';
  save();
}
const pen = document.createElement('canvas').getContext('2d');
const widest = (list, weight) => { // width of the longest string, per pixel of font size
  pen.font = `${weight} 100px ${getComputedStyle(document.body).fontFamily}`;
  return Math.max(...list.map(t => pen.measureText(String(t).replace(/\d/g, '0')).width)) / 97;
};
function fit() { // every player always fits across the screen: size the text to the column, never scroll sideways
  const box = $('scroll'), t = box.querySelector('table'), n = G.players.length;
  const rounds = n > 5 ? 28 : 44, w = (box.clientWidth - rounds) / n;
  const totals = widest(['000', ...G.players.map(p => show(total(G, p)))], 700);
  const scores = widest(['000', ...G.rounds.flatMap(r => G.players.map(p => val(r[p.id])).filter(v => v !== null).map(show))], 500);
  const big = Math.min(26, (w - 5) / (totals * .95)), long = widest(G.players.map(p => p.name), 600), name = Math.min(15, (w - 6) / long);
  t.classList.toggle('tall', name < 11); // names that would get too small turn on their side instead
  const set = (k, v) => t.style.setProperty(k, v + 'px');
  set('--rounds', rounds); set('--big', big); set('--score', Math.min(21, (w - 6) / scores));
  set('--name', name < 11 ? Math.max(10, Math.min(15, w - 6, 88 / long)) : name); set('--pad', Math.max(0, Math.min(8, (w - big * totals * .95) / 2 - 1)));
}
function reveal() { // keep the selected score clear of the pinned header
  const box = $('scroll'), b = box.getBoundingClientRect(), td = box.querySelector('td.sel').getBoundingClientRect();
  const top = b.top + box.querySelector('thead').offsetHeight;
  if (td.top < top) box.scrollTop -= top - td.top; else if (td.bottom > b.bottom) box.scrollTop += td.bottom - b.bottom;
}

function addRound() { mark(); G.rounds.push({}); sel = { r: G.rounds.length - 1, p: 0 }; fresh = true; draw(true); }
function move(dr, dp) {
  if (!sel) return;
  const r = sel.r + dr, p = sel.p + dp;
  if (r < 0 || r >= G.rounds.length || p < 0 || p >= G.players.length) return;
  sel = { r, p }; fresh = true; draw(true);
}
function press(k) {
  if (!sel) return;
  if (k === 'next') {
    if (sel.p < G.players.length - 1) sel.p++;
    else if (sel.r < G.rounds.length - 1) { sel.r++; sel.p = 0; }
    else { if (!blankRound(G.rounds[sel.r])) addRound(); return; }
    fresh = true; return draw(true);
  }
  if (k === 'prev') {
    if (sel.p > 0) sel.p--; else if (sel.r > 0) { sel.r--; sel.p = G.players.length - 1; }
    fresh = true; return draw(true);
  }
  const row = G.rounds[sel.r], id = G.players[sel.p].id, old = row[id] || '';
  let s = old;
  if (k === 'del') s = s.slice(0, -1);
  else if (k === 'minus' && !fresh && /\d$/.test(s)) s += '-'; // on a keyboard, 12-5 means what it says
  else if (k === '+') { if (/\d$/.test(s)) s += '+'; }
  else if (k === 'neg' || k === 'minus') { // flips the last number typed
    const m = s.match(/^(.*?)([+-]?)(\d*)$/);
    s = m[1] + (m[2] === '-' ? (m[1] ? '+' : '') : '-') + m[3];
  } else {
    if (fresh && /\d$/.test(s)) s = ''; // typing over an old score replaces it
    if (/\d{6}$/.test(s) || s.length > 60) return;
    s = (s + k).replace(/(^|[+-])0+(?=\d)/, '$1');
  }
  if (s === old && !(fresh && /\d/.test(k))) return;
  if (fresh) mark();
  fresh = false;
  if (s) row[id] = s; else delete row[id];
  draw(true);
}

function addPlayer(name) {
  name = name.trim();
  if (!name) return;
  mark();
  const used = G.players.map(p => p.color);
  G.players.push({ id: uid(), name, color: COLORS.find(c => !used.includes(c)) || COLORS[G.players.length % COLORS.length] });
  S.known = [name, ...S.known.filter(n => n.toLowerCase() !== name.toLowerCase())].slice(0, 16);
  clamp(); draw(); drawKnown();
}
function drawKnown() {
  const here = G.players.map(p => p.name.toLowerCase());
  $('inGame').textContent = G.players.length ? 'Playing: ' + G.players.map(p => p.name).join(', ') : 'Nobody added yet.';
  $('known').innerHTML = S.known.filter(n => !here.includes(n.toLowerCase())).map(n => `<button data-n="${esc(n)}">+ ${esc(n)}</button>`).join('');
}
function drawGames() {
  $('nSame').disabled = !G.players.length;
  $('list').innerHTML = [...S.games].sort((a, b) => b.date - a.date).map(g => {
    const d = new Date(g.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const n = g.rounds.filter(r => g.players.some(p => val(r[p.id]) !== null)).length;
    return `<div class="g${g === G ? ' cur' : ''}"><button class="open" data-open="${g.id}">${esc(g.name || d)}<small>${g.name ? d + ', ' : ''}${n} round${n === 1 ? '' : 's'}</small><small>${g.players.map(p => esc(p.name) + ' ' + show(total(g, p))).join(', ') || 'No players yet'}</small></button><button class="danger" data-del="${g.id}">Delete</button></div>`;
  }).join('');
}
function startGame(players) {
  mark();
  const g = newGame(players);
  if (players.length) { g.name = G.name; g.low = G.low; }
  if (!G.players.some(p => played(G, p))) S.games = S.games.filter(x => x !== G); // don't keep an unplayed sheet
  S.games.push(g); S.cur = g.id; load(); draw(true); $('dGames').close();
}

// --- wiring ---
$('keys').onclick = e => { const b = e.target.closest('button'); if (b) press(b.dataset.k); };
$('scroll').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.c) { const [r, p] = b.dataset.c.split(',').map(Number); sel = { r, p }; fresh = true; draw(true); }
  else if (b.dataset.p) {
    editing = +b.dataset.p; $('iEdit').value = G.players[editing].name;
    $('eLeft').disabled = editing === 0; $('eRight').disabled = editing === G.players.length - 1;
    open('dEdit');
  } else { editRound = +b.dataset.round; $('rTitle').textContent = 'Round ' + (editRound + 1); open('dRound'); }
};
function open(id) { $(id).showModal(); if (id !== 'dPlayer') document.activeElement.blur(); }
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
document.querySelectorAll('dialog').forEach(d => d.onclick = e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });

$('bUndo').onclick = () => { if (!undo.length) return; const was = sel; S = JSON.parse(undo.pop()); const id = G.id; load(); if (G.id === id && was) { sel = was; clamp(); } draw(true); };
$('bRound').onclick = addRound;
$('bPlayer').onclick = () => { drawKnown(); $('iPlayer').value = ''; open('dPlayer'); $('iPlayer').focus(); };
$('fPlayer').onsubmit = e => { e.preventDefault(); addPlayer($('iPlayer').value); $('iPlayer').value = ''; $('iPlayer').focus(); };
$('known').onclick = e => { const b = e.target.closest('button'); if (b) addPlayer(b.dataset.n); };
$('dPlayer').querySelector('[data-close]').onclick = () => { addPlayer($('iPlayer').value); $('dPlayer').close(); }; // a typed name still counts

$('fEdit').onsubmit = e => { e.preventDefault(); const n = $('iEdit').value.trim(); if (n && n !== G.players[editing].name) { mark(); G.players[editing].name = n; draw(); } $('dEdit').close(); };
const shift = d => { mark(); const [p] = G.players.splice(editing, 1); G.players.splice(editing + d, 0, p); editing += d; $('eLeft').disabled = editing === 0; $('eRight').disabled = editing === G.players.length - 1; draw(); };
$('eLeft').onclick = () => shift(-1);
$('eRight').onclick = () => shift(1);
$('eDel').onclick = () => { mark(); const [p] = G.players.splice(editing, 1); G.rounds.forEach(r => delete r[p.id]); clamp(); draw(); $('dEdit').close(); };
$('rDel').onclick = () => { mark(); G.rounds.splice(editRound, 1); if (!G.rounds.length) G.rounds.push({}); clamp(); draw(); $('dRound').close(); };

const drawSeg = () => { $('hiWins').className = G.low ? '' : 'on'; $('loWins').className = G.low ? 'on' : ''; };
$('bTitle').onclick = () => { $('iGame').value = G.name; drawSeg(); open('dGame'); };
$('fGame').onsubmit = e => { e.preventDefault(); const n = $('iGame').value.trim(); if (n !== G.name) { mark(); G.name = n; draw(); } $('dGame').close(); };
const setLow = v => { if (G.low !== v) { mark(); G.low = v; } drawSeg(); draw(); };
$('hiWins').onclick = () => setLow(false);
$('loWins').onclick = () => setLow(true);

$('bGames').onclick = () => { drawGames(); open('dGames'); };
$('nSame').onclick = () => startGame(G.players.map(p => ({ ...p })));
$('nBlank').onclick = () => startGame([]);
$('list').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.open) { S.cur = b.dataset.open; load(); draw(true); $('dGames').close(); return; }
  mark(); S.games = S.games.filter(g => g.id !== b.dataset.del);
  if (!S.games.length) S.games.push(newGame([]));
  if (G.id === b.dataset.del) { S.cur = [...S.games].sort((x, y) => y.date - x.date)[0].id; load(); }
  draw(); drawGames();
};

addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); $('bUndo').click(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = { Enter: 'next', Tab: e.shiftKey ? 'prev' : 'next', Backspace: 'del', '-': 'minus', '+': '+', '=': '+' }[e.key] || (/^\d$/.test(e.key) ? e.key : null);
  const a = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
  if (!sel || (!k && !a)) return;
  e.preventDefault(); document.activeElement.blur();
  k ? press(k) : move(...a);
});

addEventListener('resize', () => { if (G.players.length) fit(); if (sel) reveal(); }); // turning the phone

load(); draw(true);
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js');
