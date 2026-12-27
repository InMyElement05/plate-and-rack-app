import * as C from './core.js';
import * as Api from './foods-api.js';
import { loadAll, put, del, replaceAll } from './store.js';
import { EXERCISES, EQUIPMENT, FOCUS, ACTIVITIES } from './data.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('en-US');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const P = { back: 'M15 5l-7 7 7 7', fwd: 'M9 5l7 7-7 7', x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', check: 'M5 12l5 5 9-10', scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8v8M12 8v8M16 8v8', today: 'M5 4v6a3 3 0 006 0V4M8 4v16M17 20v-7h-2V7c0-2 1-3 2-3z', gym: 'M2 12h20M6 6v12M18 6v12M9 8v8M15 8v8', prog: 'M4 20V10M10 20V4M16 20v-7M22 20H2', am: 'M4 18h16M7 14a5 5 0 0110 0M12 4v2M4.5 8.5L6 10M19.5 8.5L18 10', sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19', moon: 'M20 14A8 8 0 0110 4a8 8 0 1010 10z', apple: 'M12 8c-2-2-7-1.500-7 4 0 4 3 8 5 8 1 0 1-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8 0-5.500-5-6-7-4zM12 8c0-2 1-4 3-5', cam: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.500 3.500 0 100 7 3.500 3.500 0 000-7z', scale: 'M5 4h14v16H5zM9 8a4 4 0 016 0l-3 3z', run: 'M3 12h4l3-8 4 16 3-8h4', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z', set: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M8 15v4' };
const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const icon = (n, a, label) => `<button class="ic" data-a="${a}" aria-label="${label}">${svg(n)}</button>`;

const LOOKS = [['sorbet', 'Sorbet', '#ffe6da', '#ff6f43', '#c9b6ff'], ['garden', 'Garden', '#e2efd5', '#0f5c43', '#d3f36b'], ['night', 'Late night', '#14122b', '#a996ff', '#ff8f6b']];
function setLook(l) {
  document.documentElement.dataset.look = l; try { localStorage.look = l; } catch { /* the look still applies for this visit */ }
  $('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}
try { if (localStorage.look) setLook(localStorage.look); } catch { /* storage blocked */ }
const MICON = ['am', 'sun', 'moon', 'apple'];

const K = {
  settings: { target: 2000, macros: C.macroTargets(2000, 160), profile: null, key: '', addBurn: false, equipment: EQUIPMENT.map(e => e[0]), gen: { goal: 'muscle', minutes: 45, level: 0 } },
  custom: [], recent: [], workouts: [], weights: {}, active: null,
};
let photos = [], days = {}, tab = 'today', day = C.iso(), plan = null;
const save = k => put(k, k.startsWith('day:') ? days[k.slice(4)] : K[k]).catch(() => toast('Could not save. Your phone may be out of space.'));
const T = () => K.settings;
const entries = d => days[d] || [];
const total = l => l.reduce((t, e) => ({ k: t.k + e.k, p: t.p + e.p, c: t.c + e.c, f: t.f + e.f }), { k: 0, p: 0, c: 0, f: 0 });
const burned = d => K.workouts.filter(w => w.date === d).reduce((s, w) => s + (w.kcal || 0), 0);
const weightNow = () => { const d = Object.keys(K.weights).sort(); return d.length ? K.weights[d.at(-1)] : T().profile?.lb || 160; };
const dayName = d => d === C.iso() ? 'Today' : d === C.addDays(C.iso(), -1) ? 'Yesterday' : C.parseISO(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

let tt;
function toast(msg, undo, label = 'Undo') {
  $('#toast').innerHTML = `<div><span>${esc(msg)}</span>${undo ? `<button>${label}</button>` : ''}</div>`;
  if (undo) $('#toast button').onclick = () => { undo(); $('#toast').innerHTML = ''; render(); };
  clearTimeout(tt); tt = setTimeout(() => $('#toast').innerHTML = '', 6000);
}
const sheet = $('#sheet');
function show(title, body, { back, tall } = {}) {
  stopScan();
  sheet.innerHTML = `<div class="sh ${tall ? 'tall' : ''}"><div class="shh">${back ? icon('back', back, 'Back') : ''}<h2>${esc(title)}</h2>${icon('x', 'close', 'Close')}</div>${body}</div>`;
  if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0;
}
const close = () => sheet.close();
sheet.addEventListener('close', () => { stopScan(); sheet.innerHTML = ''; });
sheet.addEventListener('click', e => { if (e.target === sheet) close(); });

// ---------- screens ----------
function render() {
  const b = ([id, l, i]) => `<button data-a="tab" data-v="${id}" ${tab === id ? 'aria-current="page"' : ''}>${svg(i)}${l}</button>`;
  $('#nav').innerHTML = `<div>${b(['today', 'Today', 'today'])}${b(['gym', 'Workout', 'gym'])}<button class="add" data-a="quick" aria-label="Add something">${svg('plus')}</button>${b(['progress', 'Progress', 'prog'])}${b(['settings', 'Settings', 'set'])}</div>`;
  ({ today: vToday, gym: vGym, progress: vProgress, settings: vSettings })[tab]();
}
const head = (t, sub = '') => $('#head').innerHTML = `<h1>${esc(t)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}`;
const hello = () => { const h = new Date().getHours(); return h < 4 ? 'Up late?' : h < 12 ? 'Good morning' : h < 17 ? 'Hey there' : 'Good evening'; };

function vToday() {
  const list = entries(day), t = total(list), b = burned(day), goal = T().target + (T().addBurn ? b : 0), left = goal - t.k, scale = Math.max(goal, t.k, 1), now = C.iso();
  const end = C.addDays(now, -7 * Math.floor(sinceDays(day, now) / 7)), wk = Array.from({ length: 7 }, (_, i) => C.addDays(end, i - 6)); // a week at a time, ending today
  $('#head').innerHTML = `<div class="hi"><h1>${day === now ? hello() : dayName(day)}</h1>${icon('back', 'prev', 'Previous day')}${icon('fwd', 'next', 'Next day')}</div>
    <div class="wk num">${wk.map(d => { const p = C.parseISO(d); return `<button data-a="goday" data-v="${d}" ${d === day ? 'aria-current="date"' : ''} aria-label="${dayName(d)}, ${fmt(total(entries(d)).k)} calories"><i style="--w:${Math.min(100, total(entries(d)).k / T().target * 100)}%"><span>${p.getDate()}</span></i>${d === now ? 'Today' : p.toLocaleDateString('en-US', { weekday: 'short' })}</button>`; }).join('')}</div>`;
  const per = MEALS.map((_, i) => total(list.filter(e => e.meal === i)).k), m = T().macros;
  $('#main').innerHTML = `
    <section class="hero"><div><div class="big num">${fmt(Math.abs(left))}</div><div class="top num"><p>${left >= 0 ? 'calories to go' : 'over today, no big deal'}</p><span>${fmt(t.k)} of ${fmt(goal)}</span></div>${b ? `<span class="num">${fmt(b)} burned${T().addBurn ? ', added to your budget' : ''}</span>` : ''}</div>
      <div class="bar" role="img" aria-label="${MEALS.map((x, i) => `${x} ${per[i]}`).join(', ')} of ${goal} calories"><div class="track">${per.map((k, i) => k ? `<div class="pl" style="width:${k / scale * 100}%;background:var(--m${i})"></div>` : '').join('')}${t.k > goal ? `<div class="goal" style="left:${goal / scale * 100}%"></div>` : ''}</div></div>
      ${t.k ? '' : '<p>Every meal you log loads a plate on the bar.</p>'}</section>
    ${T().profile || T().manual ? '' : `<div class="ban"><h2>Let’s find your number</h2><p>2,000 is just a starting point. Six quick questions will get you a target that fits.</p><button class="pri" data-a="setup">Set my target</button></div>`}
    <section class="mac num">${[['Protein', 'p'], ['Carbs', 'c'], ['Fat', 'f']].map(([l, k]) => `<div>${l}<b>${fmt(t[k])} g</b>of ${m[k]}<i style="--w:${Math.min(100, t[k] / (m[k] || 1) * 100)}%"></i></div>`).join('')}</section>
    ${MEALS.map((name, i) => { const l = list.filter(e => e.meal === i); return `<section class="ml"><div class="meal" style="--c:var(--m${i})"><span class="mi">${svg(MICON[i])}</span><h2>${name}<small class="num">${per[i] ? fmt(per[i]) + ' calories' : 'Nothing yet'}</small></h2><button class="ic" data-a="add" data-v="${i}" aria-label="Add food to ${name}">${svg('plus')}</button></div>
      ${l.length ? `<div class="list">${l.map(e => `<button class="it" data-a="edit" data-v="${e.id}"><span>${esc(e.food.name)}<small>${esc(amount(e))}${e.food.brand ? ', ' + esc(e.food.brand) : ''}</small></span><b class="num">${fmt(e.k)}</b></button>`).join('')}</div>` : entries(C.addDays(day, -1)).some(e => e.meal === i) ? `<button class="txt" style="justify-self:start" data-a="copy" data-v="${i}">Same as the day before</button>` : ''}</section>`; }).join('')}`;
}
function quick() {
  show('What are we adding?', `<div class="tiles">${[['qfood', 'today', 'Food'], ['qscan', 'scan', 'Scan a barcode'], ['qgym', 'gym', 'Workout'], ['pic', 'cam', 'Progress picture'], ['activity', 'run', 'Cardio or a class'], ['qweight', 'scale', 'Weight']].map(([a, i, l]) => `<button data-a="${a}">${svg(i)}${l}</button>`).join('')}</div>`);
}
const mealNow = () => { const h = new Date().getHours(); return h < 11 ? 0 : h < 15 ? 1 : h >= 17 && h < 21 ? 2 : 3; };

// ---------- progress pictures ----------
// Kept as separate records so a big picture is only written once. Never uploaded.
const POSES = ['Front', 'Side', 'Back'], urls = new Map();
const purl = p => { if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(p.blob)); return urls.get(p.id); };
const byDate = () => [...photos].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
const sinceDays = (a, b) => Math.round((C.parseISO(b) - C.parseISO(a)) / 864e5);
const picLabel = p => `${dayName(p.date)}${p.lb ? `, ${p.lb} lb` : ''}`;
function vPics() {
  const l = byDate().reverse();
  return `<section class="${T().hidePics ? 'hide' : ''}"><div class="row sp"><h2>Pictures</h2>${l.length ? `<button class="txt" data-a="hidepics" aria-pressed="${!!T().hidePics}">${T().hidePics ? 'Show' : 'Blur'}</button>` : ''}</div>
    <div class="pics"><button class="new" data-a="pic">${svg('cam')}Add one</button>${l.map(p => `<button data-a="viewpic" data-v="${p.id}"><img src="${purl(p)}" alt="${p.pose} picture" loading="lazy">${dayName(p.date)}<small>${p.pose}${p.lb ? `, ${p.lb} lb` : ''}</small></button>`).join('')}</div>
    ${l.length > 1 ? '<button class="sec wide" data-a="compare">Compare two</button>' : ''}<p class="note">${l.length ? 'Only on this phone, never uploaded.' : 'Snap one now and future you gets a before and after. Pictures stay on this phone and are never uploaded.'}</p></section>`;
}
// Re-drawing shrinks the file and drops hidden data such as the GPS location.
async function shrink(file) {
  const u = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = u; await im.decode();
    const k = Math.min(1, 1440 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85)); if (!b) throw new Error('encode'); return b;
  } finally { URL.revokeObjectURL(u); }
}
function picForm(p, isNew) {
  ctx.pic = p; const last = Object.keys(K.weights).sort().filter(d => d <= p.date).at(-1);
  show(isNew ? 'Looking good' : 'Picture', `<img class="full" src="${purl(p)}" alt="${p.pose} picture from ${dayName(p.date)}"><form id="picf" class="sh" style="padding:0"><div class="chips" role="group" aria-label="Pose">${POSES.map(x => `<button type="button" data-a="pose" data-v="${x}" aria-pressed="${x === p.pose}">${x}</button>`).join('')}</div>
    <div class="two"><label>Date<input id="pd" type="date" required max="${C.iso()}" value="${p.date}"></label><label>Weight, lb<input id="plb" type="number" inputmode="decimal" min="50" max="900" step="0.1" placeholder="Optional" value="${isNew ? (last ? K.weights[last] : '') : p.lb || ''}"></label></div><button class="pri">${isNew ? 'Save picture' : 'Save changes'}</button></form>${isNew ? '' : '<button class="del wide" data-a="delpic">Delete picture</button>'}`);
}
function compare(a, b) {
  const l = byDate(); b ||= l.at(-1); a ||= l.find(p => p.pose === b.pose && p !== b) || l.find(p => p !== b); ctx.cmp = [a, b];
  const sel = (p, i) => `<div><img src="${purl(p)}" alt="${p.pose}, ${picLabel(p)}"><select id="cmp${i}" aria-label="${i ? 'After' : 'Before'} picture">${l.map(x => `<option value="${x.id}" ${x === p ? 'selected' : ''}>${esc(picLabel(x))} (${x.pose.toLowerCase()})</option>`).join('')}</select></div>`;
  const n = Math.abs(sinceDays(a.date, b.date)), dl = a.lb && b.lb ? b.lb - a.lb : null;
  show('Then and now', `<div class="vs">${sel(a, 0)}${sel(b, 1)}</div><h2>${n === 0 ? 'Same day' : `${n} ${n === 1 ? 'day' : 'days'} apart`}${dl ? `, ${Math.abs(dl).toFixed(1)} lb ${dl < 0 ? 'down' : 'up'}` : ''}</h2>`);
}

const amount = e => /^(grams|ml|oz)$/.test(e.por.l) ? `${e.qty} ${e.por.l === 'grams' ? 'g' : e.por.l}` : e.qty === 1 ? e.por.l : `${e.qty} × ${e.por.l}`;

// ---------- foods ----------
let ctx = {};
function addFood(meal) {
  ctx = { meal, q: '', remote: null, busy: '', err: '' };
  show('Add to ' + MEALS[meal].toLowerCase(), `<form id="sf" class="row"><input id="q" class="g" type="search" enterkeyhint="search" placeholder="Search foods or brands" aria-label="Search foods" autocomplete="off"><button class="pri">Search</button></form>
    <div class="two"><button class="sec row" style="justify-content:center" data-a="scan"><span class="ic" style="width:24px">${svg('scan')}</span>Scan barcode</button><button class="sec" data-a="custom">Enter my own</button></div><div id="res"></div>`, { tall: true });
  results(); $('#q').focus();
}
const recents = () => K.recent.map(r => r.food);
function results() {
  const box = $('#res'); if (!box) return;
  const q = ctx.q.trim(), seen = new Set(), g = [];
  const grp = (t, l) => { l = l.filter(f => !seen.has(f.id) && seen.add(f.id)); if (l.length) g.push([t, l]); };
  if (!q) { grp('Recent', recents().slice(0, 25)); grp('My foods', K.custom); if (!g.length) grp('Common foods', C.staples().slice(0, 12)); }
  else { grp('Yours', C.matchFoods([...recents(), ...K.custom], q, 6)); if (ctx.remote) { grp('Foods, from USDA', ctx.remote.filter(f => f.type !== 'Branded')); grp('Brands, from USDA', ctx.remote.filter(f => f.type === 'Branded')); } grp('Common foods', C.matchFoods(C.staples(), q, 6)); }
  ctx.list = g.flatMap(x => x[1]); let i = 0;
  box.innerHTML = (ctx.busy ? `<p class="note">${esc(ctx.busy)}</p>` : '') + (ctx.err ? `<p class="note" role="alert">${esc(ctx.err)}</p>` : '') +
    g.map(([t, l]) => `<h3 style="margin-top:14px">${t}</h3><div class="list">${l.map(f => { const p = C.portions(f)[0]; return `<button class="it" data-a="food" data-v="${i++}"><span>${esc(f.name)}<small>${esc([f.brand, p.l].filter(Boolean).join(', '))}</small></span><b class="num">${fmt(C.nutrition(f, p.g).k)}</b></button>`; }).join('')}</div>`).join('') +
    (q && !ctx.busy && !ctx.remote && !ctx.err ? '<p class="note" style="margin-top:14px">Tap Search to look through the USDA database.</p>' : '');
}
async function remote() {
  const q = ctx.q.trim(), me = ctx, stale = () => me !== ctx || q !== ctx.q.trim(); if (q.length < 2) return;
  ctx.busy = 'Searching…'; ctx.err = ''; results();
  try { const r = await Api.searchUSDA(q, T().key); if (stale()) return; ctx.remote = r; if (!r.length) ctx.err = 'No match. Try fewer words, scan the barcode, or enter it yourself.'; }
  catch (e) { if (stale()) return; ctx.err = Api.explain(e); }
  ctx.busy = ''; results();
}
let deb;
document.addEventListener('input', e => {
  if (e.target.id === 'q') { ctx.q = e.target.value; ctx.remote = null; ctx.err = ctx.busy = ''; results(); clearTimeout(deb); if (T().key) deb = setTimeout(() => remote(), 600); }
  if (e.target.id === 'qty') { ctx.qty = Number(e.target.value); foodNums(); }
  if (e.target.id === 'exq') exList(e.target.value);
  const s = e.target.closest?.('[data-set]');
  if (s && K.active) { const [i, j] = s.dataset.set.split('.'); K.active.items[i].log[j][s.dataset.f] = s.value; save('active'); }
});
function foodSheet(food, o = {}) {
  ctx = { ...ctx, food, edit: null, ...o };
  ctx.pors = C.portions(food); ctx.pi = o.pi ?? 0; ctx.qty = o.qty ?? 1;
  drawFood();
  if (food.src === 'USDA' && food.type !== 'Branded' && food.por.length === 0 && !food.asked) {
    food.asked = true;
    Api.usdaPortions(food, T().key).then(p => { if (p.length && ctx.food === food && $('#qty')) { const cur = ctx.pors[ctx.pi]; food.por = p; ctx.pors = C.portions(food); ctx.pi = o.edit ? ctx.pors.findIndex(x => x.l === cur.l) : 0; if (ctx.pi < 0) ctx.pi = 0; drawFood(); } }).catch(() => {});
  }
}
function drawFood() {
  const f = ctx.food;
  show(f.name, `<p class="note">${esc([f.brand, f.src].filter(Boolean).join(', '))}</p><div class="kcal"><span class="big num" id="fk"></span><span>calories</span></div><p id="fm" class="num"></p>
    <div class="two"><label>How many<input id="qty" type="number" inputmode="decimal" min="0" step="any" value="${ctx.qty}"></label><label>Portion<select id="por">${ctx.pors.map((p, i) => `<option value="${i}" ${i === ctx.pi ? 'selected' : ''}>${esc(p.l)}${p.g !== 1 && !f.noG && !/^100 /.test(p.l) && p.l !== 'oz' ? ` (${p.g} ${f.u || 'g'})` : ''}</option>`).join('')}</select></label></div>
    <div class="chips" role="group" aria-label="Meal">${MEALS.map((m, i) => `<button data-a="meal" data-v="${i}" aria-pressed="${i === ctx.meal}">${m}</button>`).join('')}</div>
    <button class="pri wide" data-a="savefood">${ctx.edit ? 'Save changes' : 'Add to ' + MEALS[ctx.meal].toLowerCase()}</button>${ctx.edit ? '<button class="del wide" data-a="delfood">Remove from log</button>' : ''}${f.id[0] === 'c' && !ctx.edit && K.custom.some(x => x.id === f.id) ? '<button class="del wide" data-a="delcustom">Delete this food</button>' : ''}`, { back: ctx.edit ? '' : 'backsearch' });
  foodNums();
}
function foodNums() { const n = C.nutrition(ctx.food, ctx.pors[ctx.pi].g, ctx.qty > 0 ? ctx.qty : 0); $('#fk').textContent = fmt(n.k); $('#fm').textContent = `${n.p} g protein, ${n.c} g carbs, ${n.f} g fat`; }
function saveFood() {
  if (!(ctx.qty > 0) || ctx.qty > 10000) return toast('Enter an amount above zero.');
  const por = ctx.pors[ctx.pi], { asked, ...food } = ctx.food;
  const e = { id: ctx.edit || uid(), meal: ctx.meal, food, por, qty: ctx.qty, ...C.nutrition(food, por.g, ctx.qty) };
  const l = entries(day);
  days[day] = ctx.edit ? l.map(x => x.id === e.id ? e : x) : [...l, e];
  save('day:' + day);
  K.recent = [{ food, l: por.l, qty: ctx.qty }, ...K.recent.filter(r => r.food.id !== food.id)].slice(0, 60); save('recent');
  close(); render(); toast(ctx.edit ? 'Saved.' : `Added ${fmt(e.k)} calories.`);
}
function customForm(name = '') {
  show('Enter my own', `<p class="note">Copy the numbers from the label. Only the name and calories are needed.</p><form id="cf" class="sh" style="padding:0"><label>Name<input id="cn" required maxlength="80" value="${esc(name)}"></label><label>Serving<input id="cs" maxlength="40" value="1 serving"></label>
    <div class="two"><label>Calories<input id="ck" type="number" inputmode="decimal" min="0" max="10000" step="any" required></label><label>Protein, g<input id="cp" type="number" inputmode="decimal" min="0" max="1000" step="any"></label><label>Carbs, g<input id="cc" type="number" inputmode="decimal" min="0" max="1000" step="any"></label><label>Fat, g<input id="cfa" type="number" inputmode="decimal" min="0" max="1000" step="any"></label></div><button class="pri">Save food</button></form>`, { back: 'backsearch' });
}
let reader, scanRun = 0;
function stopScan() { scanRun++; try { reader?.reset(); } catch { /* already stopped */ } reader = null; }
async function scan() {
  show('Scan barcode', `<video id="vid" muted playsinline></video><p id="sm" class="note" role="status">Starting the camera…</p><form id="bf" class="row"><input id="bc" class="g" inputmode="numeric" pattern="[0-9]{8,14}" required placeholder="Or type the number" aria-label="Barcode number"><button class="pri">Look up</button></form>`, { back: 'backsearch' });
  const run = scanRun, msg = t => { if ($('#sm')) $('#sm').textContent = t; };
  try {
    if (!navigator.mediaDevices) throw new Error('no camera');
    if (!window.ZXing) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/zxing.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    if (run !== scanRun) return;
    const Z = window.ZXing, F = Z.BarcodeFormat;
    const rd = reader = new Z.BrowserMultiFormatReader(new Map([[Z.DecodeHintType.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E]], [Z.DecodeHintType.TRY_HARDER, true]]));
    await rd.decodeFromConstraints({ video: { facingMode: 'environment', width: { ideal: 1280 } } }, $('#vid'), r => { if (r && run === scanRun) { navigator.vibrate?.(60); lookup(r.getText()); } });
    if (run !== scanRun) return rd.reset();
    msg('Hold the barcode steady and fill the frame.');
  } catch { if (run === scanRun) { $('#vid')?.remove(); msg('The camera is not available. Allow camera access for this site, or type the number.'); } }
}
async function lookup(code) {
  stopScan(); const run = scanRun; if ($('#sm')) $('#sm').textContent = `Looking up ${code}…`;
  let f, bad; try { f = await Api.byBarcode(code, T().key); } catch (e) { bad = e; }
  if (run !== scanRun || !sheet.open) return;
  if (f) return foodSheet(f);
  if ($('#sm')) $('#sm').innerHTML = bad ? esc(Api.explain(bad)) : `No match for ${esc(code)}. <button class="txt" data-a="custom">Enter it from the label</button>`;
}

// ---------- workouts ----------
const setsOf = n => Array.from({ length: n }, () => ({ w: '', r: '', done: false }));
const exName = i => C.byId[i.ex]?.name || i.name || 'Exercise';
const rx = i => `${i.sets} × ${i.lo === i.hi ? i.lo : i.lo + '–' + i.hi}${i.unit === 'sec' ? ' sec' : ''}`;
const opts = () => ({ ...T().gen, equipment: T().equipment });
const chips = (a, list, cur) => `<div class="chips">${list.map(([v, l]) => `<button data-a="${a}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;
function vGym() {
  if (K.active) return vSession();
  const g = T().gen, sug = C.suggestFocus(K.workouts); g.focus ||= sug;
  head('Let’s move', K.workouts.length ? `${FOCUS[sug].label} is up next.` : 'Pick a few things and I’ll put a workout together.');
  $('#main').innerHTML = `<section><h3>What to train</h3>${chips('gfocus', Object.entries(FOCUS).map(([k, v]) => [k, v.label]), g.focus)}
    <h3>Goal</h3>${chips('ggoal', Object.entries(C.GOALS).map(([k, v]) => [k, v.label]), g.goal)}
    <h3>Time</h3>${chips('gmin', [20, 30, 45, 60, 75].map(m => [m, m + ' min']), g.minutes)}
    <h3>Experience</h3>${chips('glvl', C.LEVELS.map((l, i) => [i, l]), g.level)}
    <button class="txt self" data-a="equip">Equipment at my club: ${T().equipment.length} of ${EQUIPMENT.length}</button>
    <button class="pri wide" data-a="gen">${plan ? 'Generate a different one' : 'Generate workout'}</button></section>
    ${plan ? `<section id="plan"><div class="row sp"><h2>${esc(plan.name)}</h2><b class="num">about ${plan.minutes} min</b></div><p class="note">Warm up: ${esc(plan.warmup)}.</p>
      <div class="list">${plan.items.map((x, i) => `<div class="it"><span><b>${esc(exName(x))}</b><small>${rx(x)}, rest ${x.rest} sec. ${esc(C.byId[x.ex].m)}</small></span><button class="txt" data-a="swap" data-v="${i}" aria-label="Swap ${esc(exName(x))}">Swap</button></div>`).join('')}</div>
      ${plan.finisher ? `<p>Finish with ${esc(plan.finisher)}.</p>` : ''}<button class="pri wide" data-a="start">Start this workout</button></section>` : ''}
    <section><div class="two"><button class="sec" data-a="own">Build my own</button><button class="sec" data-a="activity">Log cardio or a class</button></div><p class="note">Following a workout from the Anytime Fitness app or a coach? Use Build my own to enter it and track your sets.</p></section>
    ${history(5)}`;
}
const history = n => K.workouts.length ? `<section><h2>History</h2><div class="list">${[...K.workouts].sort((a, b) => b.at - a.at).slice(0, n).map(w => `<button class="it" data-a="wo" data-v="${w.id}"><span><b>${esc(w.name)}</b><small>${dayName(w.date)}, ${w.min} min${w.items?.length ? `, ${(n => n + (n === 1 ? ' set' : ' sets'))(w.items.reduce((s, i) => s + i.log.filter(l => l.done).length, 0))}` : ''}</small></span><span class="num">${fmt(w.kcal)} cal</span></button>`).join('')}</div></section>` : '';
function begin(p) {
  K.active = { ...p, at: Date.now(), items: p.items.map(i => ({ ...i, log: seed(i) })) };
  plan = null; save('active'); navigator.wakeLock?.request('screen').catch(() => {}); render(); scrollTo(0, 0);
}
function seed(i) { const s = C.suggestLoad(K.workouts, i); return setsOf(i.sets).map(x => ({ ...x, w: s ? s.w : '' })); }
function vSession() {
  const a = K.active, all = a.items.flatMap(i => i.log), done = all.filter(s => s.done).length;
  head(a.name, `${done} of ${all.length} sets done`);
  $('#main').innerHTML = `${a.warmup ? `<div class="ban"><p><b>Warm up:</b> ${esc(a.warmup)}.</p></div>` : ''}${a.items.map((x, i) => {
    const s = C.suggestLoad(K.workouts, x), e = C.byId[x.ex], sec = x.unit === 'sec', bw = e && !e.eq.some(q => q !== 'bench' && q !== 'pull');
    return `<section class="ex"><div class="row sp"><div><h2>${esc(exName(x))}</h2><p class="note">${rx(x)}, rest ${x.rest} sec</p></div><button class="txt" data-a="exmenu" data-v="${i}" aria-label="Options for ${esc(exName(x))}">Options</button></div>
      ${s ? `<p>${s.up ? `You hit every rep last time. Go up to ${s.w} lb.` : `Last time: ${s.prev.map(p => `${p.w || 0}×${p.r}`).join(', ')}. Aim for one more rep.`}</p>` : ''}${e?.cue ? `<p class="note">${esc(e.cue)}</p>` : ''}
      <div><div class="set hd"><span>Set</span><span>${bw ? 'Added lb' : 'Weight, lb'}</span><span>${sec ? 'Seconds' : 'Reps'}</span><span>Done</span></div>
      ${x.log.map((l, j) => `<div class="set ${l.done ? 'on' : ''}"><b style="text-align:center">${j + 1}</b><input id="w${i}-${j}" type="number" inputmode="decimal" min="0" step="any" data-set="${i}.${j}" data-f="w" value="${esc(l.w)}" placeholder="${bw ? '0' : ''}" aria-label="Set ${j + 1} weight"><input id="r${i}-${j}" type="number" inputmode="numeric" min="0" data-set="${i}.${j}" data-f="r" value="${esc(l.r)}" placeholder="${x.hi}" aria-label="Set ${j + 1} ${sec ? 'seconds' : 'reps'}"><button class="chk" data-a="done" data-v="${i}.${j}" aria-pressed="${l.done}" aria-label="Set ${j + 1} done">${svg('check')}</button></div>`).join('')}</div>
      <button class="txt" style="justify-self:start;padding-left:4px" data-a="addset" data-v="${i}">Add a set</button></section>`; }).join('')}
    ${a.finisher ? `<div class="ban"><p><b>Finish with</b> ${esc(a.finisher)}.</p></div>` : ''}<section><button class="sec wide" data-a="addex">Add exercise</button><button class="pri wide" data-a="finish">Finish workout</button><button class="del wide" data-a="discard">Discard workout</button></section>`;
}
let restEnd = 0, restT;
function rest(sec) { restEnd = Date.now() + sec * 1000; clearInterval(restT); restT = setInterval(tick, 250); tick(); }
function tick() {
  const s = Math.ceil((restEnd - Date.now()) / 1000), el = $('#rest');
  if (s <= 0 || !K.active) { if (s <= 0 && s > -5 && restEnd) { navigator.vibrate?.([200, 100, 200]); toast('Rest is over. Next set.'); } clearInterval(restT); restEnd = 0; el.hidden = true; return; }
  if (el.hidden || !el.firstChild) { el.hidden = false; el.innerHTML = '<div><span>Rest</span><span class="big num"></span><button data-a="rest30">+30 sec</button><button data-a="restx">Skip</button></div>'; }
  el.querySelector('.big').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function exPicker() { show('Add exercise', '<input id="exq" type="search" placeholder="Search, or type a new name" aria-label="Search exercises" autocomplete="off"><div id="exl" class="list"></div>', { tall: true }); exList(''); }
function exList(q) {
  const l = EXERCISES.filter(e => `${e.name} ${e.m}`.toLowerCase().includes(q.trim().toLowerCase()));
  $('#exl').innerHTML = (q.trim() ? `<button class="it" data-a="newex"><span><b>Add “${esc(q.trim())}”</b><small>As a custom exercise</small></span></button>` : '') + l.map(e => `<button class="it" data-a="pickex" data-v="${e.id}"><span>${esc(e.name)}<small>${esc(e.m)}</small></span></button>`).join('');
}
function pushEx(x) {
  const i = { sets: 3, lo: 8, hi: 12, unit: 'reps', rest: 75, ...x }; if (C.byId[i.ex]?.t === 'hold') Object.assign(i, { lo: 30, hi: 45, unit: 'sec', rest: 45 });
  K.active.items.push({ ...i, log: seed(i) }); save('active'); close(); render(); scrollTo(0, document.body.scrollHeight);
}

// ---------- progress ----------
function vProgress() {
  head('How it’s going');
  const end = C.iso(), wk = Array.from({ length: 7 }, (_, i) => C.addDays(end, i - 6)), v = wk.map(d => total(entries(d)).k), logged = v.filter(Boolean), max = Math.max(T().target, ...v) * 1.12;
  const avg = logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : 0;
  const w7 = K.workouts.filter(w => w.date >= wk[0]), wd = Object.keys(K.weights).sort();
  const best = {}; K.workouts.forEach(w => (w.items || []).forEach(i => { if (i.unit === 'sec' || i.ex === 'assistpu') return; i.log.forEach(s => { const e = s.done ? C.e1rm(+s.w, +s.r) : 0, n = exName(i); if (e > (best[n]?.e || 0)) best[n] = { e, w: s.w, r: s.r, d: w.date }; }); }));
  $('#main').innerHTML = `<section><h2>Last 7 days</h2><div class="sumr num"><div><b>${avg ? fmt(avg) : '–'}</b><span>average calories on logged days</span></div><div><b>${w7.length}</b><span>workouts</span></div><div><b>${fmt(w7.reduce((s, w) => s + C.volume(w), 0))}</b><span>pounds lifted</span></div></div>
    <div class="cols num" style="margin-top:8px">${wk.map((d, i) => `<button data-a="goday" data-v="${d}" aria-label="${dayName(d)}: ${v[i]} calories"><span class="v">${v[i] ? fmt(v[i]) : ''}<i style="height:${v[i] / max * 85}%"></i></span>${C.parseISO(d).toLocaleDateString('en-US', { weekday: 'short' })}</button>`).join('')}</div><p class="note">Your target is ${fmt(T().target)}. Tap a day to open it.</p></section>
    ${vPics()}
    <section><h2>Weight</h2><form id="wf" class="row"><input id="wt" class="g" type="number" inputmode="decimal" min="50" max="900" step="0.1" required placeholder="Today, in lb" aria-label="Weight today in pounds"><button class="pri">Save</button></form>
      ${wd.length > 1 ? '<svg class="ch" id="wc" role="img" aria-label="Weight over time"></svg><p id="wtip" class="note num" role="status"></p>' : '<p class="note">Your trend line appears after two weigh-ins.</p>'}
      ${wd.length ? `<details><summary>All weigh-ins</summary><div class="list num">${[...wd].reverse().map(d => `<div class="it"><span>${dayName(d)}</span><b>${K.weights[d]} lb</b><button class="del" data-a="delw" data-v="${d}" aria-label="Delete ${dayName(d)}">Delete</button></div>`).join('')}</div></details>` : ''}</section>
    ${Object.keys(best).length ? `<section><h2>Best lifts</h2><div class="list num">${Object.entries(best).sort((a, b) => b[1].e - a[1].e).map(([n, b]) => `<div class="it"><span>${esc(n)}<small>${esc(b.w)} lb × ${esc(b.r)}, ${dayName(b.d)}</small></span><b>${b.e} lb</b></div>`).join('')}</div><p class="note">The figure on the right is an estimated one-rep max.</p></section>` : ''}${history(50)}`;
  chart(wd);
}
function chart(wd) {
  const el = $('#wc'); if (!el) return;
  const W = el.clientWidth, H = 200, t = wd.map(d => +C.parseISO(d)), y = wd.map(d => K.weights[d]), lo = Math.floor(Math.min(...y) - 1), hi = Math.ceil(Math.max(...y) + 1);
  const X = v => 40 + (v - t[0]) / (t.at(-1) - t[0]) * (W - 52), Y = v => 12 + (hi - v) / (hi - lo) * (H - 44), pt = y.map((v, i) => [X(t[i]), Y(v)]), D = d => C.parseISO(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  el.setAttribute('viewBox', `0 0 ${W} ${H}`);
  el.innerHTML = [hi, (hi + lo) / 2, lo].map(v => `<line x1="40" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="0" y="${Y(v) + 5}">${v}</text>`).join('') + `<text x="40" y="${H - 4}">${D(wd[0])}</text><text x="${W}" y="${H - 4}" text-anchor="end">${D(wd.at(-1))}</text><polyline points="${pt.map(p => p.join()).join(' ')}" fill="none" stroke="var(--m1)" stroke-width="2" stroke-linejoin="round"/><circle id="dot" r="5" fill="var(--m1)" stroke="var(--bg)" stroke-width="2"/>`;
  const at = i => { $('#dot').setAttribute('cx', pt[i][0]); $('#dot').setAttribute('cy', pt[i][1]); const ch = y[i] - y[0]; $('#wtip').textContent = `${D(wd[i])}: ${y[i]} lb${i ? `, ${ch > 0 ? 'up' : ch < 0 ? 'down' : 'no change'}${ch ? ' ' + Math.abs(ch).toFixed(1) + ' lb' : ''} since ${D(wd[0])}` : ''}`; };
  at(y.length - 1);
  el.onpointermove = el.onpointerdown = e => { const x = (e.clientX - el.getBoundingClientRect().left); at(pt.reduce((b, p, i) => Math.abs(p[0] - x) < Math.abs(pt[b][0] - x) ? i : b, 0)); };
}

// ---------- settings ----------
function vSettings() {
  head('Settings'); const s = T(), m = s.macros;
  $('#main').innerHTML = `<section><h2>Look</h2><div class="looks">${LOOKS.map(([k, l, a, b, c]) => `<button data-a="look" data-v="${k}" aria-pressed="${k === (document.documentElement.dataset.look || 'sorbet')}" style="--a:${a};--b:${b};--c:${c}"><i></i>${l}</button>`).join('')}</div></section>
    <section><h2>Daily target</h2><button class="pri wide" data-a="setup">Calculate my target</button><form id="tf" class="two"><label>Calories<input id="tk" type="number" inputmode="numeric" min="800" max="8000" required value="${s.target}"></label><label>Protein, g<input id="tp" type="number" inputmode="numeric" min="0" max="600" required value="${m.p}"></label><label>Carbs, g<input id="tc" type="number" inputmode="numeric" min="0" max="1200" required value="${m.c}"></label><label>Fat, g<input id="tfa" type="number" inputmode="numeric" min="0" max="500" required value="${m.f}"></label><button class="sec" style="grid-column:1/-1">Save these numbers</button></form>
    <label class="row" style="display:flex"><input id="ab" type="checkbox" style="width:24px;flex:none" ${s.addBurn ? 'checked' : ''}><span>Add workout calories to my daily budget</span></label><p class="note">Leave this off if your activity level already counts your workouts.</p></section>
    <section><h2>Food database key</h2><p class="note">Searches start on a shared USDA key with a low limit: about 10 an hour when last checked. Your own key is free and raises it to about 1,000. It is stored only on this phone and sent only to USDA.</p><a class="txt" href="https://fdc.nal.usda.gov/api-key-signup" target="_blank" rel="noopener">Get a free key</a><form id="kf" class="row"><input id="ky" class="g" value="${esc(s.key)}" placeholder="Paste your key" aria-label="USDA API key" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="sec">Save</button></form></section>
    <section><h2>Gym</h2><button class="sec wide" data-a="equip">Choose my club’s equipment</button></section>
    <section><h2>Backup</h2><p class="note">Your log lives only on this phone. Save a copy now and then, pictures included.</p><div class="two"><button class="sec" data-a="export">Save a backup</button><button class="sec" data-a="import">Restore a backup</button></div><input id="imp" type="file" accept="application/json,.json" hidden></section>
    <section><h2>About</h2><p class="note">Food data comes from USDA FoodData Central and Open Food Facts, whose data is under the Open Database License. Open Food Facts entries are written by volunteers, so check them against the label. Calorie targets and burn figures are estimates, not medical advice. This app is not affiliated with Anytime Fitness.</p></section>`;
}
function setup() {
  const p = T().profile || { sex: '', age: '', lb: '', inches: '', activity: 'light', rate: -1 }, sel = (id, l, o, v) => `<label>${l}<select id="${id}" required>${o.map(([a, b]) => `<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${b}</option>`).join('')}</select></label>`;
  show('Your target', `<form id="pf" class="sh" style="padding:0"><div class="two">${sel('ps', 'Sex, for the formula', [['', 'Choose'], ['f', 'Female'], ['m', 'Male']], p.sex)}<label>Age<input id="pa" type="number" inputmode="numeric" min="13" max="100" required value="${p.age}"></label><label>Height, ft<input id="ph" type="number" inputmode="numeric" min="3" max="8" required value="${p.inches ? Math.floor(p.inches / 12) : ''}"></label><label>Height, in<input id="pi" type="number" inputmode="decimal" min="0" max="11.9" step="any" required value="${p.inches ? p.inches % 12 : ''}"></label></div>
    <label>Weight, lb<input id="pw" type="number" inputmode="decimal" min="60" max="900" step="any" required value="${p.lb ? weightNow() : ''}"></label>${sel('pc', 'Activity', C.ACTIVITY.map(a => [a.id, a.label]), p.activity)}${sel('pr', 'Goal', [[-1.5, 'Lose 1.5 lb a week'], [-1, 'Lose 1 lb a week'], [-0.5, 'Lose 0.5 lb a week'], [0, 'Maintain'], [0.5, 'Gain 0.5 lb a week']], p.rate)}<button class="pri">Set my target</button></form>`);
}
function equip() { show('Equipment at my club', `<p class="note">Clubs differ, so turn off anything yours lacks. The generator only uses what is on.</p><div class="chips">${EQUIPMENT.map(([k, l]) => `<button data-a="eq" data-v="${k}" aria-pressed="${T().equipment.includes(k)}">${l}</button>`).join('')}</div><button class="pri wide" data-a="close">Done</button>`); }

// ---------- actions ----------
const gen = (k, v) => { T().gen[k] = v; plan = null; save('settings'); render(); };
const A = {
  tab: v => { tab = v; if (v === 'today') day = C.iso(); render(); scrollTo(0, 0); }, close, prev: () => { day = C.addDays(day, -1); render(); }, next: () => { day = C.addDays(day, 1); render(); }, gotoday: () => { day = C.iso(); render(); }, goday: v => { day = v; tab = 'today'; render(); scrollTo(0, 0); },
  add: v => addFood(+v), scan, quick,
  qfood: () => { if (tab !== 'today') { tab = 'today'; day = C.iso(); render(); } addFood(mealNow()); }, qscan: () => { if (tab !== 'today') { tab = 'today'; day = C.iso(); render(); } ctx = { meal: mealNow(), q: '', remote: null }; scan(); },
  qgym: () => { close(); A.tab('gym'); }, qweight: () => { close(); A.tab('progress'); $('#wt').focus(); }, look: v => { setLook(v); render(); },
  pic: () => $('#picin').click(), viewpic: v => picForm(photos.find(p => p.id === v)), hidepics: () => { T().hidePics = !T().hidePics; save('settings'); const y = scrollY; render(); scrollTo(0, y); }, compare: () => compare(),
  pose: v => { ctx.pic.pose = v; document.querySelectorAll('[data-a=pose]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); },
  delpic: () => { const p = ctx.pic, y = scrollY; photos = photos.filter(x => x.id !== p.id); del('photo:' + p.id).catch(() => {}); close(); render(); scrollTo(0, y); toast('Picture deleted.', () => { photos.push(p); put('photo:' + p.id, p); }); }, custom: () => customForm(ctx.q),
  backsearch: () => { const o = ctx; addFood(o.meal); Object.assign(ctx, { q: o.q, remote: o.remote }); $('#q').value = o.q; results(); },
  food: v => { const f = ctx.list[v], r = K.recent.find(r => r.food.id === f.id); const pi = r ? C.portions(f).findIndex(p => p.l === r.l) : 0; foodSheet(f, r && pi >= 0 ? { pi, qty: r.qty } : {}); },
  meal: v => { ctx.meal = +v; drawFood(); }, savefood: saveFood,
  edit: v => { const e = entries(day).find(x => x.id === v); ctx = { meal: e.meal }; foodSheet(e.food, { edit: e.id, qty: e.qty, pi: Math.max(0, C.portions(e.food).findIndex(p => p.l === e.por.l)) }); },
  delfood: () => { const d = day, old = entries(d); days[d] = old.filter(e => e.id !== ctx.edit); save('day:' + d); close(); render(); toast('Removed.', () => { days[d] = old; save('day:' + d); }); },
  delcustom: () => { const c = K.custom, r = K.recent, id = ctx.food.id; K.custom = c.filter(f => f.id !== id); K.recent = r.filter(x => x.food.id !== id); save('custom'); save('recent'); close(); toast('Food deleted.', () => { K.custom = c; K.recent = r; save('custom'); save('recent'); }); },
  copy: v => { const d = day, old = entries(d); days[d] = [...old, ...entries(C.addDays(d, -1)).filter(e => e.meal === +v).map(e => ({ ...e, id: uid() }))]; save('day:' + d); render(); toast('Copied.', () => { days[d] = old; save('day:' + d); }); },
  gfocus: v => gen('focus', v), ggoal: v => gen('goal', v), gmin: v => gen('minutes', +v), glvl: v => gen('level', +v), equip, setup,
  eq: v => { const e = T().equipment; T().equipment = e.includes(v) ? e.filter(x => x !== v) : [...e, v]; plan = null; save('settings'); const y = sheet.scrollTop; equip(); sheet.scrollTop = y; render(); },
  gen: () => { plan = C.generate(opts()); render(); $('#plan').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); },
  swap: v => { const n = C.swap(plan.items[v], opts(), plan.items.map(i => i.ex)); if (!n) return toast('Nothing else fits your equipment and level.'); plan.items[v] = { ...n, sets: plan.items[v].sets }; const y = scrollY; render(); scrollTo(0, y); },
  start: () => begin(plan), own: () => { begin({ name: 'My workout', items: [] }); exPicker(); }, addex: exPicker, pickex: v => pushEx({ ex: v }), newex: () => { const name = $('#exq').value.trim().slice(0, 60); pushEx({ ex: 'x:' + name.toLowerCase(), name }); },
  done: v => { const [i, j] = v.split('.').map(Number), it = K.active.items[i], s = it.log[j]; s.done = !s.done; if (s.done) { if (s.r === '') s.r = it.hi; const n = it.log[j + 1]; if (n && n.w === '') n.w = s.w; const more = K.active.items.some(x => x.log.some(l => !l.done)); if (more) rest(it.rest); } save('active'); const y = scrollY; render(); scrollTo(0, y); },
  addset: v => { const l = K.active.items[v].log; l.push({ w: l.at(-1)?.w ?? '', r: '', done: false }); save('active'); const y = scrollY; render(); scrollTo(0, y); },
  exmenu: v => { const x = K.active.items[v]; show(exName(x), `<form id="xf" data-i="${v}" class="sh" style="padding:0"><div class="two"><label>${x.unit === 'sec' ? 'Seconds' : 'Reps'}, from<input id="xl" type="number" inputmode="numeric" min="1" max="600" required value="${x.lo}"></label><label>To<input id="xh" type="number" inputmode="numeric" min="1" max="600" required value="${x.hi}"></label><label>Rest, sec<input id="xr" type="number" inputmode="numeric" min="0" max="900" required value="${x.rest}"></label></div><button class="pri">Save</button></form>${x.log.length > 1 ? `<button class="sec wide" data-a="dropset" data-v="${v}">Remove last set</button>` : ''}${C.byId[x.ex] ? `<button class="sec wide" data-a="swapact" data-v="${v}">Swap for a similar exercise</button>` : ''}<button class="del wide" data-a="dropex" data-v="${v}">Remove exercise</button>`); },
  dropset: v => { K.active.items[v].log.pop(); save('active'); close(); render(); },
  swapact: v => { const a = K.active, o = { ...opts(), goal: a.goal || T().gen.goal }, n = C.swap(a.items[v], o, a.items.map(i => i.ex)); if (!n) return toast('Nothing else fits your equipment and level.'); const old = a.items[v]; a.items[v] = { ...n, log: seed(n) }; save('active'); close(); render(); toast(`Swapped to ${exName(n)}.`, () => { a.items[v] = old; save('active'); }); },
  dropex: v => { const a = K.active, old = [...a.items]; a.items.splice(v, 1); save('active'); close(); render(); toast('Exercise removed.', () => { a.items = old; save('active'); }); },
  rest30: () => { restEnd += 30000; tick(); }, restx: () => { restEnd = 0; clearInterval(restT); $('#rest').hidden = true; },
  discard: () => { const a = K.active; K.active = null; save('active'); A.restx(); render(); toast('Workout discarded.', () => { K.active = a; save('active'); }); },
  finish: () => { const a = K.active; if (!a.items.some(i => i.log.some(s => s.done))) return toast('Tick off at least one set first.'); const el = Math.round((Date.now() - a.at) / 60000), m = el > 0 && el <= 180 ? el : a.minutes || 45; show('Finish workout', `<form id="ff" class="sh" style="padding:0"><label>Name<input id="fn" required maxlength="60" value="${esc(a.name)}"></label><label>Minutes<input id="fmi" type="number" inputmode="numeric" min="1" max="600" required value="${m}"></label><p class="note">Sets you did not tick are left out.</p><button class="pri">Save workout</button></form>`); },
  activity: () => show('Log cardio or a class', `<form id="af" class="sh" style="padding:0"><label>Activity<select id="aa">${ACTIVITIES.map(([n], i) => `<option value="${i}">${n}</option>`).join('')}</select></label><label>Minutes<input id="am" type="number" inputmode="numeric" min="1" max="600" required value="30"></label><label>Calories, if the machine told you<input id="ac" type="number" inputmode="numeric" min="0" max="5000" placeholder="Estimated for you"></label><button class="pri">Save</button></form>`),
  wo: v => { const w = K.workouts.find(x => x.id === v); show(w.name, `<p>${dayName(w.date)}, ${w.min} min, about ${fmt(w.kcal)} calories</p><div class="list num">${(w.items || []).map(i => `<div class="it"><span><b>${esc(exName(i))}</b><small>${i.log.map(s => i.unit === 'sec' ? `${esc(s.r)} sec` : `${+s.w ? esc(s.w) + ' lb × ' : ''}${esc(s.r)}`).join(', ')}</small></span></div>`).join('')}</div>${w.items?.length ? `<button class="pri wide" data-a="again" data-v="${w.id}">Do this again</button>` : ''}<button class="del wide" data-a="delwo" data-v="${w.id}">Delete workout</button>`); },
  again: v => { if (K.active) return toast('Finish your current workout first.'); const w = K.workouts.find(x => x.id === v); close(); tab = 'gym'; begin({ name: w.name, goal: w.goal, focus: w.focus, minutes: w.min, items: w.items.map(({ log, ...i }) => ({ ...i, sets: log.length })) }); },
  delwo: v => { const old = K.workouts; K.workouts = old.filter(w => w.id !== v); save('workouts'); close(); render(); toast('Workout deleted.', () => { K.workouts = old; save('workouts'); }); },
  delw: v => { const old = { ...K.weights }; delete K.weights[v]; save('weights'); render(); toast('Weigh-in deleted.', () => { K.weights = old; save('weights'); }); },
  export: async () => {
    const b64 = b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); });
    const o = { app: 'plate-and-rack', v: 2, ...K, days, photos: await Promise.all(photos.map(async p => ({ ...p, blob: await b64(p.blob) }))) }; o.settings = { ...K.settings, key: '' };
    const file = new File([JSON.stringify(o)], `plate-and-rack-${C.iso()}.json`, { type: 'application/json' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) { try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; if (e.name === 'NotAllowedError') return toast('Your backup is ready.', () => navigator.share({ files: [file] }).catch(() => {}), 'Save it'); } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, import: () => $('#imp').click(),
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a]?.(b.dataset.v); });
const val = id => $('#' + id).value, num = id => Number(val(id)) || 0;
const logWorkout = w => { K.workouts = [...K.workouts, { id: uid(), at: Date.now(), date: C.iso(), ...w }]; save('workouts'); };
const FORMS = {
  picf: async () => { const p = ctx.pic, isNew = !photos.includes(p); Object.assign(p, { date: val('pd'), lb: num('plb') || null }); try { await put('photo:' + p.id, p); } catch { return toast('Could not save the picture. Your phone may be out of space.'); } if (isNew) photos.push(p); close(); tab = 'progress'; render(); toast(isNew ? 'Picture saved.' : 'Saved.'); },
  sf: () => { ctx.q = val('q'); clearTimeout(deb); $('#q').blur(); remote(); }, bf: () => lookup(val('bc')),
  cf: () => { const f = { id: 'c' + uid(), src: 'My food', name: val('cn').trim(), brand: '', noG: true, n: { k: num('ck'), p: num('cp'), c: num('cc'), f: num('cfa') }, por: [{ l: val('cs').trim() || '1 serving', g: 100 }] }; K.custom = [f, ...K.custom]; save('custom'); foodSheet(f); },
  pf: () => { const p = { sex: val('ps'), age: num('pa'), inches: num('ph') * 12 + num('pi'), lb: num('pw'), activity: val('pc'), rate: num('pr') }, r = C.calorieTarget(p); Object.assign(T(), { profile: p, target: r.kcal, macros: C.macroTargets(r.kcal, p.lb) }); save('settings'); K.weights[C.iso()] = p.lb; save('weights'); render();
    show('Your target', `<div class="kcal"><span class="big num">${fmt(r.kcal)}</span><span>calories a day</span></div><p>You burn about ${fmt(r.maintain)} a day.</p>${r.minor ? '<p>Under 18, this app only sets a maintenance target. Talk to a doctor before cutting calories.</p>' : r.floored ? '<p>The pace you chose would go too low, so I stopped at a safer minimum. Expect slower loss, or ask a doctor or dietitian.</p>' : ''}<button class="pri wide" data-a="close">Done</button>`); },
  tf: () => { T().target = num('tk'); T().macros = { p: num('tp'), c: num('tc'), f: num('tfa') }; T().manual = true; save('settings'); toast('Target saved.'); },
  kf: () => { T().key = val('ky').trim(); save('settings'); toast(T().key ? 'Key saved.' : 'Using the shared key.'); },
  wf: () => { K.weights[C.iso()] = num('wt'); save('weights'); render(); toast('Weight saved.'); },
  xf: f => { const x = K.active.items[f.dataset.i], a = num('xl'), b = num('xh'); Object.assign(x, { lo: Math.min(a, b), hi: Math.max(a, b), rest: num('xr') }); save('active'); close(); render(); },
  af: () => { const [name, met] = ACTIVITIES[val('aa')], min = num('am'); logWorkout({ name, min, kcal: num('ac') || C.burn(met, weightNow(), min) }); close(); render(); toast('Activity logged.'); },
  ff: () => { const { at, warmup, finisher, minutes, items, ...a } = K.active, min = num('fmi'), it = items.map(i => ({ ...i, log: i.log.filter(s => s.done) })).filter(i => i.log.length); const w = { ...a, name: val('fn'), min, items: it, kcal: C.burn(5, weightNow(), min) }; logWorkout(w); K.active = null; save('active'); A.restx(); close(); render(); scrollTo(0, 0); toast(`Saved. You lifted ${fmt(C.volume(w))} lb.`); },
};
document.addEventListener('submit', e => { e.preventDefault(); FORMS[e.target.id]?.(e.target); });
document.addEventListener('change', async e => {
  if (/^cmp[01]$/.test(e.target.id)) { const c = [...ctx.cmp]; c[+e.target.id[3]] = photos.find(p => p.id === e.target.value); compare(...c); }
  if (e.target.id === 'picin' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; toast('Getting your picture ready…'); try { const blob = await shrink(f); $('#toast').innerHTML = ''; picForm({ id: uid(), at: Date.now(), date: C.iso(), pose: photos.length ? byDate().at(-1).pose : 'Front', lb: null, blob }, true); } catch { toast('That picture could not be opened. Try a JPEG or PNG.'); } }
  if (e.target.id === 'por') { ctx.pi = +e.target.value; ctx.qty = ctx.pors[ctx.pi].g === 1 ? 100 : 1; $('#qty').value = ctx.qty; foodNums(); }
  if (e.target.id === 'ab') { T().addBurn = e.target.checked; save('settings'); }
  if (e.target.id === 'imp') try {
    const o = JSON.parse(await e.target.files[0].text()); if (o.app !== 'plate-and-rack' || typeof o.days !== 'object') throw 0;
    ctx.imp = o; const n = Object.keys(o.days).length;
    show('Restore this backup?', `<p>It holds ${n} logged ${n === 1 ? 'day' : 'days'} and ${o.workouts?.length || 0} workouts. It replaces everything on this phone${o.photos ? `, including pictures (the backup has ${o.photos.length})` : '. Your pictures stay, because this older backup has none'}.</p><button class="pri wide" id="doimp">Replace my log</button><button class="sec wide" data-a="close">Cancel</button>`);
    $('#doimp').onclick = async () => { const s = {}; for (const k in K) if (k in o) s[k] = o[k]; s.settings = { ...K.settings, ...o.settings, key: K.settings.key }; for (const d in o.days) if (/^\d{4}-\d\d-\d\d$/.test(d)) s['day:' + d] = o.days[d]; for (const p of o.photos || photos) { if (typeof p.blob === 'string') { const [h, b] = p.blob.split(','); if (h !== 'data:image/jpeg;base64') continue; p.blob = new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: 'image/jpeg' }); } if (!/^\w+$/.test(p.id) || !/^\d{4}-\d\d-\d\d$/.test(p.date) || !POSES.includes(p.pose)) continue; p.lb = Number(p.lb) || null; s['photo:' + p.id] = p; } await replaceAll(s); location.reload(); };
  } catch { toast('That file is not a Plate and Rack backup.'); }
});
addEventListener('resize', () => { if (tab === 'progress') chart(Object.keys(K.weights).sort()); });
let seen = C.iso();
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (K.active) navigator.wakeLock?.request('screen').catch(() => {}); if (C.iso() !== seen) { if (day === seen) day = C.iso(); seen = C.iso(); if (!K.active) render(); } });

try {
  const all = await loadAll();
  for (const k in all) if (k.startsWith('day:')) days[k.slice(4)] = all[k]; else if (k.startsWith('photo:')) photos.push(all[k]); else if (k === 'settings') Object.assign(K.settings, all[k]); else if (k in K) K[k] = all[k];
} catch { toast('Private browsing may be blocking storage, so your log might not be kept.'); }
if (K.active) tab = 'gym';
render();
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => toast('A new version is ready.', () => location.reload(), 'Refresh'));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
