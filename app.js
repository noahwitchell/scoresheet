'use strict';
const KEY = 'scoresheet.v1';
const COLORS = ['#ff8f7a', '#7cc8ff', '#a5e07a', '#d9a6ff', '#ffd166', '#6fe0cf', '#ffa3cf', '#c9c3ae'];
const $ = id => document.getElementById(id);
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const show = n => String(Math.round(n * 100) / 100).replace('-', '−');

// A cell holds what was typed ("12+8"), so extra points can be added later. Its value is the sum, or null if blank.
const val = s => { const m = (s || '').match(/[+-]?\d+/g); return m ? m.reduce((a, n) => a + Number(n), 0) : null; };

const newGame = players => ({ id: uid(), name: '', date: Date.now(), low: false, players, rounds: [{}] });

// Starter presets. They're copied into the saved data once, so each can be edited or deleted.
// rounds: '' = as many as needed, '18' = that many, 'a, b, c' = named rows. target: the game ends once someone reaches it.
// parts: several things to track per player each round, each worth `each` points apiece. No parts = one score per round.
const STARTERS = [
  { id: 'flip7', name: 'Flip 7', low: false, target: 200, rounds: '' },
  { id: 'items4', name: 'Track 4 Things', low: false, target: 0, rounds: '', parts: [1, 2, 3, 4].map(n => ({ name: 'Item ' + n, each: 1 })) },
  { id: 'yahtzee', name: 'Yahtzee', low: false, target: 0, rounds: 'Ones, Twos, Threes, Fours, Fives, Sixes, Upper bonus, 3 of a kind, 4 of a kind, Full house, Small straight, Large straight, Yahtzee, Chance, Yahtzee bonus' },
  { id: 'farkle', name: 'Farkle', low: false, target: 10000, rounds: '' },
  { id: 'scrabble', name: 'Scrabble', low: false, target: 0, rounds: '' },
  { id: 'minigolf', name: 'Mini Golf', low: true, target: 0, rounds: '18' },
];
function labelsOf(text) { // the fixed rows a preset asks for, or null for an open-ended game
  const t = (text || '').trim();
  if (/^\d+$/.test(t)) return +t ? Array.from({ length: Math.min(+t, 100) }, (_, i) => String(i + 1)) : null;
  const l = t.split(/[,\n]/).map(x => x.trim().slice(0, 24)).filter(Boolean).slice(0, 100);
  return l.length ? l : null;
}
const roundsText = labels => !labels ? '' : labels.every((l, i) => l === String(i + 1)) ? String(labels.length) : labels.join(', ');
let S;
try { S = JSON.parse(localStorage.getItem(KEY)); } catch { }
if (!S || !S.games || !S.games.length) { const g = newGame([]); S = { games: [g], cur: g.id, known: [] }; }
if (!S.presets) S.presets = STARTERS.map(p => ({ ...p }));

let G, sel, fresh = true, editing = -1, editRound = -1;
const undo = [];
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const mark = () => { undo.push(JSON.stringify(S)); if (undo.length > 100) undo.shift(); };
const slots = g => g.parts || [null]; // one slot per tracked thing, or a single plain score
const key = (p, part) => part ? p.id + '|' + part.id : p.id;
const score = (g, r, p) => slots(g).reduce((a, t) => { // one player's points for one round, null if nothing entered
  const v = val(r[key(p, t)]); return v === null ? a : (a || 0) + v * (t ? t.each : 1);
}, null);
const filled = (g, r, p) => slots(g).every(t => val(r[key(p, t)]) !== null);
const total = (g, p) => g.rounds.reduce((a, r) => a + (score(g, r, p) || 0), 0);
const played = (g, p) => g.rounds.some(r => score(g, r, p) !== null);
const blankRound = r => G.players.every(p => score(G, r, p) === null);
function leaders(g) {
  const ps = g.players.filter(p => played(g, p));
  if (!ps.length) return [];
  const t = ps.map(p => total(g, p)), best = g.low ? Math.min(...t) : Math.max(...t);
  return ps.filter((p, i) => t[i] === best);
}

// Over when every fixed row is filled (bonus rows may stay blank), or when a full round leaves someone at the target.
function finished(g) {
  if (!g.players.length) return false;
  const full = r => g.players.every(p => filled(g, r, p));
  if (g.labels) return g.rounds.every((r, i) => full(r) || /bonus/i.test(g.labels[i]));
  const used = g.rounds.filter(r => g.players.some(p => score(g, r, p) !== null));
  return !!g.target && used.length > 0 && full(used[used.length - 1]) && g.players.some(p => total(g, p) >= g.target);
}
const roundLabel = i => G.labels ? G.labels[i] : String(i + 1);
const roundName = i => /^\d+$/.test(roundLabel(i)) ? 'Round ' + roundLabel(i) : roundLabel(i);
const scoredOnce = () => !!G.parts && !!G.labels && G.labels.length === 1 && G.labels[0] === '1'; // no need for a round heading

function load() { // pick up the current game and select its first blank score
  G = S.games.find(g => g.id === S.cur) || S.games[0];
  S.cur = G.id; sel = null; fresh = true;
  if (!G.players.length) return;
  for (let r = 0; r < G.rounds.length && !sel; r++)
    for (let k = 0; k < slots(G).length && !sel; k++)
      for (let p = 0; p < G.players.length && !sel; p++)
        if (val(G.rounds[r][key(G.players[p], slots(G)[k])]) === null) sel = { r, k, p };
  sel = sel || { r: G.rounds.length - 1, k: slots(G).length - 1, p: G.players.length - 1 };
}
function clamp() {
  if (!G.players.length) { sel = null; return; }
  sel = sel || { r: 0, k: 0, p: 0 };
  sel.k = Math.min(sel.k, slots(G).length - 1);
  sel.r = Math.min(sel.r, G.rounds.length - 1); sel.p = Math.min(sel.p, G.players.length - 1);
  fresh = true;
}

function draw(follow) {
  const lead = leaders(G), over = finished(G);
  $('bTitle').innerHTML = `<b>${esc(G.name || 'Score Sheet')}</b><small${over ? ' class="over"' : ''}>${over ? (lead.length > 1 ? 'Tied: ' : 'Winner: ') + esc(lead.map(p => p.name).join(', ')) : (G.low ? 'Low' : 'High') + ' score wins' + (G.target ? ', ends at ' + G.target.toLocaleString() : '')}</small>`;
  $('bUndo').disabled = !undo.length;
  $('bRound').disabled = !G.players.length || !!G.labels;
  if (!G.players.length) {
    $('scroll').innerHTML = '<div class="empty"><b>Who’s playing?</b>Tap + Player to add a column for each person.</div>';
  } else {
    $('scroll').innerHTML = `<table><thead><tr><th class="r"></th>` +
      G.players.map((p, i) => `<th class="p${lead.includes(p) ? ' lead' : ''}" style="--c:${p.color}"><button data-p="${i}"><span>${esc(p.name)}</span><strong>${show(total(G, p))}</strong></button></th>`).join('') +
      '</tr></thead><tbody>' + G.rounds.map((r, ri) => {
        const head = `<th class="r"><button data-round="${ri}" aria-label="${esc(roundName(ri))}">${esc(G.parts ? roundName(ri) : roundLabel(ri))}</button></th>`;
        const sum = !G.parts || scoredOnce() ? '' : `<tr class="sum">${head}${G.players.map(p => { const v = score(G, r, p); return `<td>${v === null ? '' : show(v)}</td>`; }).join('')}</tr>`;
        return sum + slots(G).map((t, k) => `<tr>${t ? `<th class="r"><button data-part="${k}">${esc(t.name)}${t.each === 1 ? '' : ` <b>×${show(t.each)}</b>`}</button></th>` : head}` +
          G.players.map((p, pi) => {
            const v = val(r[key(p, t)]), on = sel && sel.r === ri && sel.k === k && sel.p === pi;
            return `<td class="${on ? 'sel' : ''}${v < 0 ? ' minus' : ''}"><button data-c="${ri},${k},${pi}" aria-label="${esc(p.name)}, ${esc(roundName(ri))}${t ? ', ' + esc(t.name) : ''}${v === null ? ', blank' : ', ' + v}">${v === null ? '' : show(v)}</button></td>`;
          }).join('') + '</tr>').join('');
      }).join('') + '</tbody></table>';
    fit();
  }
  document.querySelectorAll('#keys button').forEach(b => b.disabled = !sel);
  if (sel) {
    const t = slots(G)[sel.k], s = G.rounds[sel.r][key(G.players[sel.p], t)] || '', v = val(s);
    $('rWho').textContent = [...(t ? [t.name] : []), ...(scoredOnce() ? [] : [roundName(sel.r)]), G.players[sel.p].name].join(', ');
    $('rVal').textContent = /\d[+-]/.test(s) ? `${s.replace(/([+-])/g, ' $1 ').replace(/-/g, '−').trim().slice(-22)} = ${show(v)}` : s.replace('-', '−');
    if (t && t.each !== 1 && v !== null) $('rVal').textContent = `${show(v)} × ${show(t.each)} = ${show(v * t.each)}`;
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
  const rounds = Math.max(n > 5 ? 28 : 44, G.labels || G.parts ? Math.min(62, widest([...(G.labels || []), ...(G.parts || []).map(t => t.name), ...(G.parts && !scoredOnce() ? ['Round 00'] : [])], 500) * 13 + 8) : 0), w = (box.clientWidth - rounds) / n;
  const totals = widest(['000', ...G.players.map(p => show(total(G, p)))], 700);
  const scores = widest(['000', ...G.rounds.flatMap(r => G.players.flatMap(p => [score(G, r, p), ...slots(G).map(t => val(r[key(p, t)]))]).filter(v => v !== null).map(show))], 500);
  const big = Math.min(26, (w - 5) / (totals * .95)), long = widest(G.players.map(p => p.name), 600), name = Math.min(15, (w - 6) / long);
  t.classList.toggle('tall', name < 11); // names that would get too small turn on their side instead
  const set = (k, v) => t.style.setProperty(k, v + 'px');
  set('--rounds', rounds); set('--big', big); set('--score', Math.min(21, (w - 6) / scores));
  set('--name', name < 11 ? Math.max(10, Math.min(15, w - 6, 88 / long)) : name); set('--pad', Math.max(0, Math.min(8, (w - big * totals * .95) / 2 - 1)));
}
function reveal() { // keep the selected score clear of the pinned header
  const box = $('scroll'), b = box.getBoundingClientRect(), cell = box.querySelector('td.sel'), td = cell.getBoundingClientRect();
  const above = cell.parentElement.previousElementSibling, first = above && above.className === 'sum' ? above.getBoundingClientRect().top : td.top;
  const top = b.top + box.querySelector('thead').offsetHeight;
  if (first < top) box.scrollTop -= top - first; else if (td.bottom > b.bottom) box.scrollTop += td.bottom - b.bottom;
}

function addRound() { mark(); G.rounds.push({}); sel = { r: G.rounds.length - 1, k: 0, p: 0 }; fresh = true; draw(true); }
function move(dr, dp) {
  if (!sel) return;
  const K = slots(G).length, row = sel.r * K + sel.k + dr, p = sel.p + dp;
  if (row < 0 || row >= G.rounds.length * K || p < 0 || p >= G.players.length) return;
  sel = { r: Math.floor(row / K), k: row % K, p }; fresh = true; draw(true);
}
function press(k) {
  if (!sel) return;
  if (k === 'next') {
    if (sel.p < G.players.length - 1) sel.p++;
    else if (sel.k < slots(G).length - 1) { sel.k++; sel.p = 0; }
    else if (sel.r < G.rounds.length - 1) { sel.r++; sel.k = 0; sel.p = 0; }
    else {
      if (G.labels) { const was = sel; load(); if (finished(G)) sel = was; return draw(true); } // back to the first blank
      if (!blankRound(G.rounds[sel.r]) && !finished(G)) addRound();
      return;
    }
    fresh = true; return draw(true);
  }
  if (k === 'prev') {
    if (sel.p > 0) sel.p--;
    else if (sel.k > 0) { sel.k--; sel.p = G.players.length - 1; }
    else if (sel.r > 0) { sel.r--; sel.k = slots(G).length - 1; sel.p = G.players.length - 1; }
    fresh = true; return draw(true);
  }
  const row = G.rounds[sel.r], id = key(G.players[sel.p], slots(G)[sel.k]), old = row[id] || '';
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
    const n = g.rounds.filter(r => g.players.some(p => score(g, r, p) !== null)).length;
    return `<div class="g${g === G ? ' cur' : ''}"><button class="open" data-open="${g.id}">${esc(g.name || d)}<small>${g.name ? d + ', ' : ''}${n} round${n === 1 ? '' : 's'}</small><small>${g.players.map(p => esc(p.name) + ' ' + show(total(g, p))).join(', ') || 'No players yet'}</small></button><button class="danger" data-del="${g.id}">Delete</button></div>`;
  }).join('');
}
function startGame(players, from) { // from: a preset or an earlier game to copy the setup of
  mark();
  const g = newGame(players.map(p => ({ ...p })));
  if (from) {
    g.name = from.name; g.low = from.low; g.target = from.target || 0;
    g.labels = Array.isArray(from.labels) ? [...from.labels] : labelsOf(from.rounds);
    if (from.parts && from.parts.length) g.parts = from.parts.map(t => ({ id: uid(), name: t.name, each: t.each }));
    if (g.labels) g.rounds = g.labels.map(() => ({}));
    g.preset = from.preset || from.id;
  }
  if (!G.players.some(p => played(G, p))) S.games = S.games.filter(x => x !== G); // don't keep an unplayed sheet
  S.games.push(g); S.cur = g.id; load(); draw(true); $('dGames').close();
  if (!g.players.length) $('bPlayer').click();
}
function lineup(id) { // whoever is at the table tonight, otherwise whoever last played this game
  if (G.players.length && Date.now() - G.date < 12 * 3600e3) return G.players;
  const last = S.games.filter(g => g.preset === id && g.players.length).sort((a, b) => b.date - a.date)[0];
  return last ? last.players : G.players;
}
let editPresets = false, preset = null, linkGame = false;
function drawPresets() {
  $('presets').className = editPresets ? 'editing' : '';
  $('presets').innerHTML = S.presets.map(p => `<button data-preset="${p.id}">${esc(p.name)}</button>`).join('') || '<p>No presets yet.</p>';
  $('pEdit').textContent = editPresets ? 'Done' : 'Edit';
  $('pHint').textContent = editPresets ? 'Tap a game to change its setup.' : 'Tap a game to start playing.';
}
function openPreset(p, link) {
  preset = p; linkGame = !!link;
  $('pTitle').textContent = p.id ? 'Edit preset' : 'New preset';
  $('pName').value = p.name; $('pTarget').value = p.target || ''; $('pRounds').value = p.rounds;
  $('pParts').innerHTML = ''; (p.parts || []).forEach(t => partRow(t));
  $('pDel').disabled = !p.id; presetLow(p.low); open('dPreset');
}
function partRow(t) {
  const d = document.createElement('div'); d.className = 'row part';
  d.innerHTML = '<input maxlength="24" placeholder="What to track" autocomplete="off" autocapitalize="words" aria-label="What to track"><input class="each" maxlength="6" placeholder="1" autocomplete="off" aria-label="Points each"><button type="button" class="danger" aria-label="Remove">✕</button>';
  const [n, e] = d.querySelectorAll('input'); n.value = t.name; e.value = t.each === 1 ? '' : t.each;
  d.querySelector('button').onclick = () => d.remove();
  $('pParts').append(d); return n;
}
const points = s => { const n = parseFloat(s.replace('−', '-')); return isFinite(n) ? Math.max(-99999, Math.min(99999, n)) : 1; };
function presetLow(v) { $('pLow').className = v ? 'on' : ''; $('pHigh').className = v ? '' : 'on'; }

// --- wiring ---
$('keys').onclick = e => { const b = e.target.closest('button'); if (b) press(b.dataset.k); };
$('scroll').onclick = e => {
  if (dragged) { dragged = false; return; }
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.c) { const [r, k, p] = b.dataset.c.split(',').map(Number); sel = { r, k, p }; fresh = true; draw(true); }
  else if (b.dataset.p) {
    editing = +b.dataset.p; $('iEdit').value = G.players[editing].name;
    $('eLeft').disabled = editing === 0; $('eRight').disabled = editing === G.players.length - 1;
    open('dEdit');
  } else if (b.dataset.part) openPart(+b.dataset.part);
  else { editRound = +b.dataset.round; $('rTitle').textContent = roundName(editRound); open('dRound'); }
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
$('eDel').onclick = () => { mark(); const [p] = G.players.splice(editing, 1); G.rounds.forEach(r => slots(G).forEach(t => delete r[key(p, t)])); clamp(); draw(); $('dEdit').close(); };
$('rDel').onclick = () => { mark(); G.rounds.splice(editRound, 1); if (G.labels) { G.labels.splice(editRound, 1); if (!G.labels.length) G.labels = null; } if (!G.rounds.length) G.rounds.push({}); clamp(); draw(); $('dRound').close(); };

const drawSeg = () => { $('hiWins').className = G.low ? '' : 'on'; $('loWins').className = G.low ? 'on' : ''; };
$('bTitle').onclick = () => { $('iGame').value = G.name; $('iTarget').value = G.target || ''; drawSeg(); open('dGame'); };
const num = s => Math.min(+s.replace(/\D/g, '') || 0, 9999999);
function saveGame() { // name and end score are kept however the panel is closed
  const n = $('iGame').value.trim(), t = num($('iTarget').value);
  if (n === G.name && t === (G.target || 0)) return;
  mark(); G.name = n; G.target = t; draw();
}
$('dGame').addEventListener('close', saveGame);
$('fGame').onsubmit = e => { e.preventDefault(); $('dGame').close(); };
$('gSave').onclick = () => { saveGame(); $('dGame').close(); openPreset({ name: G.name, low: G.low, target: G.target || 0, rounds: roundsText(G.labels), parts: G.parts }, true); };
const setLow = v => { if (G.low !== v) { mark(); G.low = v; } drawSeg(); draw(); };
$('hiWins').onclick = () => setLow(false);
$('loWins').onclick = () => setLow(true);

$('bGames').onclick = () => { editPresets = false; drawPresets(); drawGames(); open('dGames'); $('dGames').scrollTop = 0; };
$('nSame').onclick = () => startGame(G.players, { ...G, id: undefined, rounds: '' });
$('pEdit').onclick = () => { editPresets = !editPresets; drawPresets(); };
$('pNew').onclick = () => openPreset({ name: '', low: false, target: 0, rounds: '' });
$('presets').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const p = S.presets.find(x => x.id === b.dataset.preset);
  editPresets ? openPreset(p) : startGame(lineup(p.id), p);
};
$('pHigh').onclick = () => presetLow(false);
$('pLow').onclick = () => presetLow(true);
$('fPreset').onsubmit = e => {
  e.preventDefault();
  const name = $('pName').value.trim(); if (!name) { $('pName').focus(); return; }
  mark();
  const v = { id: preset.id || uid(), name, low: $('pLow').className === 'on', target: num($('pTarget').value), rounds: $('pRounds').value.trim() };
  v.parts = [...$('pParts').children].map(d => { const [n, x] = d.querySelectorAll('input'); return { name: n.value.trim(), each: points(x.value) }; }).filter(t => t.name);
  const i = S.presets.findIndex(p => p.id === v.id);
  if (i < 0) S.presets.unshift(v); else S.presets[i] = v;
  if (linkGame) G.preset = v.id;
  draw(); drawPresets(); $('dPreset').close();
};
$('pAdd').onclick = () => partRow({ name: '', each: 1 }).focus();
let editPart = 0;
function openPart(k) {
  editPart = k; const t = G.parts[k];
  $('tName').value = t.name; $('tEach').value = t.each === 1 ? '' : t.each;
  $('tDel').disabled = G.parts.length < 2; open('dPart');
}
$('fPart').onsubmit = e => {
  e.preventDefault(); const t = G.parts[editPart], n = $('tName').value.trim() || t.name, x = points($('tEach').value);
  if (n !== t.name || x !== t.each) { mark(); t.name = n; t.each = x; draw(); }
  $('dPart').close();
};
$('tAdd').onclick = () => { $('fPart').requestSubmit(); mark(); G.parts.push({ id: uid(), name: 'Item ' + (G.parts.length + 1), each: 1 }); draw(); openPart(G.parts.length - 1); };
$('tDel').onclick = () => { mark(); const [t] = G.parts.splice(editPart, 1); G.rounds.forEach(r => G.players.forEach(p => delete r[key(p, t)])); clamp(); draw(); $('dPart').close(); };
$('pDel').onclick = () => { mark(); S.presets = S.presets.filter(p => p.id !== preset.id); draw(); drawPresets(); $('dPreset').close(); };
$('nBlank').onclick = () => startGame([]);
$('list').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.open) { S.cur = b.dataset.open; load(); draw(true); $('dGames').close(); return; }
  mark(); S.games = S.games.filter(g => g.id !== b.dataset.del);
  if (!S.games.length) S.games.push(newGame([]));
  if (G.id === b.dataset.del) { S.cur = [...S.games].sort((x, y) => y.date - x.date)[0].id; load(); }
  draw(); drawGames();
};

// Press a player's name and slide it sideways to reorder; a plain tap still opens the player panel.
let drag = null, dragged = false;
const column = i => [...$('scroll').querySelector('table').rows].map(r => r.cells[i + 1]);
$('scroll').addEventListener('pointerdown', e => {
  dragged = false;
  const b = e.target.closest('.p button');
  if (!b || e.button || drag || G.players.length < 2) return;
  drag = { b, i: +b.dataset.p, to: +b.dataset.p, x: e.clientX, id: e.pointerId, w: b.offsetWidth, on: false };
});
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const n = G.players.length, { i, w } = drag;
  let dx = e.clientX - drag.x;
  if (!drag.on) {
    if (Math.abs(dx) < 8) return;
    drag.on = true; drag.cols = G.players.map((_, k) => column(k));
    try { drag.b.setPointerCapture(e.pointerId); } catch { }
    drag.b.closest('table').classList.add('dragging');
    drag.cols[i].forEach(c => c.classList.add('lift'));
  }
  dx = Math.max(-i * w, Math.min((n - 1 - i) * w, dx));
  drag.to = i + Math.round(dx / w);
  drag.cols.forEach((col, k) => {
    const s = k === i ? dx : k > i && k <= drag.to ? -w : k < i && k >= drag.to ? w : 0;
    col.forEach(c => c.style.transform = s ? `translateX(${s}px)` : '');
  });
});
function drop(e, keep) {
  if (!drag || e.pointerId !== drag.id) return;
  const { i, to, on } = drag; drag = null;
  if (!on) return;
  dragged = keep;
  if (keep && to !== i) {
    const who = sel && G.players[sel.p];
    mark(); const [p] = G.players.splice(i, 1); G.players.splice(to, 0, p);
    if (who) sel.p = G.players.indexOf(who); // stay on the same person's score
  }
  draw();
}
addEventListener('pointerup', e => drop(e, true));
addEventListener('pointercancel', e => drop(e, false));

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
