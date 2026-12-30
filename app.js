import * as C from './core.js';
import * as Api from './foods-api.js';
import { demo, play, pause } from './demo.js';
import * as Sync from './sync.js';
import { push, why, turnOn, turnOff, check, stalled } from './push.js';
import * as N from './nutrition.js';
import { REMINDERS, DAYS, prefs } from './reminders.js';
import { loadAll, put, del, replaceAll } from './store.js';
import { drawing, figure } from './art.js';
import { EXERCISES, EQUIPMENT, FOCUS, ACTIVITIES } from './data.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('en-US');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const P = { set: 'M3 8h9M18 8h3M12 8a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M3 16h3M12 16h9M6 16a3 3 0 1 0 6 0a3 3 0 1 0 -6 0', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', back: 'M15 5l-7 7 7 7', fwd: 'M9 5l7 7-7 7', x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', check: 'M5 12l5 5 9-10', scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8v8M12 8v8M16 8v8', today: 'M5 4v6a3 3 0 006 0V4M8 4v16M17 20v-7h-2V7c0-2 1-3 2-3z', gym: 'M2 12h20M6 6v12M18 6v12M9 8v8M15 8v8', prog: 'M4 20V10M10 20V4M16 20v-7M22 20H2' };
const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const icon = (n, a, label) => `<button class="ic" data-a="${a}" aria-label="${label}">${svg(n)}</button>`;

try { localStorage.removeItem('look'); } catch { /* storage blocked */ }

const K = {
  settings: { target: 2000, macros: C.macroTargets(2000, 160), profile: null, key: '', addBurn: false, nudges: true, nudged: '', notify: {}, restAlert: true, skip: [], equipment: EQUIPMENT.map(e => e[0]), open: {}, gen: { goal: 'muscle', minutes: 45, level: 0 } },
  custom: [], recent: [], workouts: [], weights: {}, active: null,
};
let photos = [], days = {}, tab = 'home', day = C.iso(), plan = null;
const DEFAULTS = JSON.parse(JSON.stringify(K));
const save = k => { if (k !== 'active') Sync.soon(); return store(k); };
const store = k => put(k, k.startsWith('day:') ? days[k.slice(4)] : K[k]).catch(() => toast('Could not save. Your phone may be out of space.'));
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
  const b = (id, l) => `<button data-a="tab" data-v="${id}" ${(tab === 'settings' ? 'home' : tab) === id ? 'aria-current="page"' : ''}>${l}</button>`;
  $('#nav').innerHTML = `<div>${b('home', 'Home')}${b('today', 'Food')}<button class="plus" data-a="quick" aria-label="Add something" aria-haspopup="menu" aria-expanded="false">${svg('plus')}</button>${b('gym', 'Workout')}${b('progress', 'Progress')}</div>`;
  ({ home: vHome, today: vToday, gym: vGym, progress: vProgress, settings: vSettings })[tab]();
  play();
}
const redraw = () => { const y = scrollY; render(); scrollTo(0, y); };
const head = (a, b, big, sub = '') => $('#head').innerHTML = `<div class="r"><b>${esc(a)}</b><span class="g">${b}</span></div><h1 class="num">${esc(big)}</h1>${sub ? `<p class="g num">${esc(sub)}</p>` : ''}`;

// Collapsible section. Open or closed is remembered, except keys starting with ~, which last for this visit.
const tmp = {}, isOpen = (k, d) => (k[0] === '~' ? tmp : T().open)[k] ?? d;
const setOpen = (k, v) => { if (k[0] === '~') tmp[k] = v; else { T().open[k] = v; save('settings'); } };
function sec(key, name, right, body, { sub = '', art = '', def = false } = {}) {
  const on = isOpen(key, def);
  return `<details data-k="${esc(key)}" data-o="${+on}" ${on ? 'open' : ''} class="${art ? 'art' : ''}"><summary>${art ? drawing(art) : ''}<span class="nm">${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="num">${right}</span><i class="v"></i></summary><div class="in">${body}</div></details>`;
}
document.addEventListener('toggle', e => {
  const d = e.target.dataset; if (!d?.k || d.o === String(+e.target.open)) return;
  d.o = String(+e.target.open); setOpen(d.k, e.target.open); foldLabel();
  if (d.k === 'weight' && e.target.open) chart(Object.keys(K.weights).sort());
}, true);

const ART = ['egg', 'sand', 'bowl', 'apple'];
const goalOf = d => T().target + (T().addBurn ? burned(d) : 0);
const streaks = () => { const now = C.iso(), past = l => l.filter(d => d <= now); return {
  food: C.streak(past(Object.keys(days).filter(d => days[d].length)), now), gym: C.streak(past(K.workouts.map(w => w.date)).map(C.weekOf), C.weekOf(now), 7) }; };
const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// The last seven days, or the seven leading up to an older day being viewed.
function strip() {
  const now = C.iso(), end = day > now || day <= C.addDays(now, -7) ? day : now, wd = new Set(K.workouts.map(w => w.date));
  return `<div class="wk num">${Array.from({ length: 7 }, (_, i) => C.addDays(end, i - 6)).map(d => { const k = total(entries(d)).k, g = goalOf(d), x = C.parseISO(d);
    return `<button data-a="goday" data-v="${d}" ${d === day ? 'aria-current="date"' : ''} aria-label="${x.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}, ${k ? `${fmt(k)} of ${fmt(g)} calories${k > g ? ', over target' : ''}` : 'nothing logged'}${wd.has(d) ? ', workout' : ''}"><span>${x.toLocaleDateString('en-US', { weekday: 'narrow' })}</span><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17.500"/>${k ? `<circle class="p ${k > g ? 'ov' : ''}" cx="20" cy="20" r="17.500" pathLength="100" stroke-dasharray="${Math.min(100, k / g * 100)} 100"/>` : ''}<circle class="c" cx="20" cy="20" r="12.500"/><text x="20" y="25" text-anchor="middle">${x.getDate()}</text></svg><u style="${wd.has(d) ? '' : 'visibility:hidden'}"></u></button>`; }).join('')}</div>`;
}
// Home: six numbers, each a way in to its own screen.
const spark = (pts, dash) => {
  if (pts.length < 2) return '';
  const x0 = pts[0][0], w = pts.at(-1)[0] - x0 || 1, ys = pts.map(p => p[1]), lo = Math.min(...ys), h = Math.max(...ys) - lo;
  return `<svg class="ln ${dash ? 'da' : ''}" viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true"><path d="M${pts.map(([x, y]) => `${(x - x0) / w * 98 + 1} ${h ? 33 - (y - lo) / h * 30 : 18}`).join('L')}"/></svg>`;
};
function vHome() {
  const now = C.iso(), t = total(entries(now)), goal = goalOf(now), left = Math.round(goal - t.k), m = T().macros, s = streaks().food, o = outlook(), far = o.rows[0]?.m6 ? o.rows[0] : null;
  const bar = (v, of) => `<i class="hb ${v > of * 1.0001 && of === goal ? 'ov' : ''}" style="--w:${Math.min(100, v / (of || 1) * 100)}%"></i>`;
  const cell = (act, l, n, sub, v) => `<button class="ce num" ${act}><span class="g">${l}</span><b>${n}</b><span class="vz">${v}</span><small class="g">${sub}</small></button>`;
  const go = (id, k = '') => `data-a="homego" data-v="${id}${k && '.' + k}"`;
  const wd = Object.keys(K.weights).filter(d => d <= now).sort(), mon = wd.filter(d => d >= C.addDays(now, -30)), lb = K.weights[wd.at(-1)], ch = mon.length > 1 ? lb - K.weights[mon[0]] : 0;
  const w0 = C.weekOf(now), wk = Array.from({ length: 7 }, (_, i) => C.addDays(w0, i)), done = K.workouts.filter(w => w.date >= w0 && w.date <= now), hit = new Set(done.map(w => w.date));
  const today = K.workouts.filter(w => w.date === now).sort((a, b) => b.at - a.at)[0], a = K.active, next = plan ? plan.name : FOCUS[C.suggestFocus(K.workouts)].label;
  const [act, title, sub, right] = a ? ['data-a="tab" data-v="gym"', a.name, 'In progress', 'Continue'] : today ? [`data-a="wo" data-v="${esc(today.id)}"`, 'Workout done', `${today.name}, ${today.min} min`, 'View'] : ['data-a="homeplan"', `Next workout: ${next}`, `About ${plan ? plan.minutes : T().gen.minutes} minutes`, 'View'];
  $('#head').innerHTML = `<div class="r"><h1 class="hm">Today</h1><span class="dt">${icon('set', 'tab', 'Settings').replace('data-a="tab"', 'data-a="tab" data-v="settings"')}</span></div>`;
  $('#main').innerHTML = `<div class="gd">
    ${cell(go('today'), left >= 0 ? 'Calories left' : 'Calories over', fmt(Math.abs(left)), `of ${fmt(goal)}`, bar(t.k, goal))}
    ${cell(go('today', 'p'), 'Protein', `${fmt(t.p)} g`, `of ${m.p} g`, bar(t.p, m.p))}
    ${lb ? cell(go('progress', 'weight'), 'Weight', `${lb} lb`, Math.abs(ch) >= 0.05 ? `${ch < 0 ? 'down' : 'up'} ${Math.abs(ch).toFixed(1)} this month` : mon.length > 1 ? 'steady this month' : `on ${C.parseISO(wd.at(-1)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`, spark(mon.map(d => [+C.parseISO(d), K.weights[d]]))) : cell('data-a="qweight"', 'Weight', 'Add', 'your first weigh-in', '')}
    ${cell(go('gym'), 'Workouts', done.length, 'this week', `<span class="wd">${wk.map(d => `<i class="${hit.has(d) ? 'on' : ''}"></i>`).join('')}</span>`)}
    ${cell('data-a="streaks"', 'Streak', count(s.n, 'day'), s.n && s.n >= s.best ? 'your best yet' : s.best ? `best is ${s.best}` : 'log food to start', s.n ? drawing('flame') : '')}
    ${far ? cell(go('progress', 'ahead'), 'In 6 months', `${far.m6} lb`, { pace: 'at this pace', eat: 'eating like this', target: 'on my target' }[far.id], spark([[0, o.lb], [1, far.m6]], true)) : T().profile ? cell(go('progress', 'ahead'), 'In 6 months', 'Not yet', 'see why', '') : cell('data-a="setup"', 'In 6 months', 'Set up', 'takes a minute', '')}
  </div><button class="nx" ${act}>${drawing('db')}<span class="gr"><b>${esc(title)}</b><small class="g">${esc(sub)}</small></span><b>${right}</b></button>`;
}
function vToday() {
  const list = entries(day), t = total(list), b = burned(day), goal = goalOf(day), s = streaks(), left = goal - t.k, scale = Math.max(goal, t.k, 1), p = C.parseISO(day), m = T().macros;
  const per = MEALS.map((_, i) => total(list.filter(e => e.meal === i)).k), past = entries(C.addDays(day, -1));
  $('#head').innerHTML = `<div class="r"><b>${day === C.iso() ? 'Today' : p.toLocaleDateString('en-US', { weekday: 'long' })}</b><span class="dt">${icon('back', 'prev', 'Previous day')}<button class="g cb" data-a="cal" aria-label="Open calendar, ${dayName(day)}">${svg('cal')}${p.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</button>${icon('fwd', 'next', 'Next day')}</span></div>
    ${strip()}<div class="r"><h1 class="num">${fmt(Math.abs(left))} ${left >= 0 ? 'left' : 'over'}</h1>${s.food.best || s.gym.best ? `<button class="fl num" data-a="streaks" aria-label="Streaks: ${count(s.food.n, 'day')} of food logged in a row">${drawing('flame')}${count(s.food.n, 'day')}</button>` : ''}</div>
    <div class="day" role="img" aria-label="${t.k} of ${goal} calories eaten">${per.map(k => k ? `<i style="width:${k / scale * 100}%"></i>` : '').join('')}${left < 0 ? `<u style="left:${goal / scale * 100}%"></u>` : ''}</div>`;
  $('#main').innerHTML = `${T().profile || T().manual ? '' : '<p class="tip">2,000 a day is a placeholder. <button class="txt" data-a="setup">Work out my target</button></p>'}<div class="all"><button class="g" data-a="foldall"></button></div>
    ${MEALS.map((name, i) => { const l = list.filter(e => e.meal === i); return sec(`~f${i}:${day}`, name, per[i] ? fmt(per[i]) : '',
      l.map(e => `<button class="it" data-a="edit" data-v="${e.id}"><span>${esc(e.food.name)} <span class="g">${esc(amount(e))}</span></span><span class="num">${fmt(e.k)}</span></button>`).join('') +
      `<button class="add" data-a="add" data-v="${i}">Add to ${name.toLowerCase()}</button>` + (!l.length && past.some(e => e.meal === i) ? `<button class="add" data-a="copy" data-v="${i}">Copy from the day before</button>` : ''),
      { sub: l.length ? l.map(e => e.food.name.split(',')[0]).join(', ') : 'Nothing yet', art: ART[i] }); }).join('')}
    ${sec('~f4:' + day, 'Nutrition', '', nutriRows(N.sum(list), N.goals(goal, m)))}
    ${b ? `<p class="g num">${fmt(b)} calories burned in workouts${T().addBurn ? ', added to your target' : ''}.</p>` : ''}`;
  foldLabel();
}
// The food log starts closed for each day and each visit, so its sections use ~ keys.
const folds = () => [...document.querySelectorAll('#main details[data-k^="~f"]')];
const foldLabel = () => { const b = $('[data-a=foldall]'); if (b) b.textContent = folds().some(d => d.open) ? 'Collapse all' : 'Open all'; };

// One line per nutrient. A plus sign means some of the food didn't list it, so the real number is higher.
function nutriRows(t, g) {
  let part = false;
  return N.NUTRIENTS.map(({ k, name, u, limit }) => {
    const v = t[k], p = t.known[k] < 0.98, over = limit && v > g[k], none = t.k > 0 && t.known[k] === 0; part ||= p;
    return `<div class="m nu num"><span>${name}</span>${g[k] ? `<i class="${over ? 'ov' : ''}" style="--w:${Math.min(100, v / g[k] * 100)}%"></i>` : '<b></b>'}<span class="g">${none ? 'Not listed' : `${fmt(v)}${p ? '+' : ''}${g[k] ? (limit ? ' / ' : ' of ') + fmt(g[k]) : ''} ${u}`}</span></div>`;
  }).join('') + `<p class="g">Saturated fat and sodium are limits, so lower is better.${part ? ' A plus means some foods didn’t list it.' : ''}</p>`;
}
function calendar(month) {
  const [y, m] = month.split('-').map(Number), n = new Date(y, m, 0).getDate(), pad = new Date(y, m - 1, 1).getDay(), now = C.iso();
  const ds = Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`), eat = ds.map(d => total(entries(d)).k), on = eat.filter(Boolean), wd = new Set(K.workouts.map(w => w.date)), nw = K.workouts.filter(w => w.date.startsWith(month)).length;
  ctx.month = month;
  show(new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), `<div class="cal num">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => `<span class="g" aria-hidden="true">${x}</span>`).join('')}${'<span></span>'.repeat(pad)}${ds.map((d, i) => `<button data-a="calday" data-v="${d}" class="${d === now ? 'now' : ''}" ${d === day ? 'aria-current="date"' : ''} aria-label="${C.parseISO(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}${eat[i] ? `, ${fmt(eat[i])} calories${eat[i] > goalOf(d) ? ', over target' : ''}` : ''}${wd.has(d) ? ', workout' : ''}"><b>${i + 1}</b><i class="${eat[i] > goalOf(d) ? 'ov' : ''}" style="${eat[i] ? `--w:${Math.min(100, eat[i] / goalOf(d) * 100)}%` : 'visibility:hidden'}"></i><u style="${wd.has(d) ? '' : 'visibility:hidden'}"></u></button>`).join('')}</div>
    <p class="key g"><span><i></i>Calories</span><span><i class="ov"></i>Over target</span><span><u></u>Workout</span></p>
    <p class="num">${on.length ? `${fmt(on.reduce((a, b) => a + b, 0) / on.length)} a day over ${on.length} logged ${on.length === 1 ? 'day' : 'days'}` : 'Nothing logged this month'}${nw ? `, ${nw} ${nw === 1 ? 'workout' : 'workouts'}` : ''}.</p>
    <div class="r"><button class="sec" data-a="calmove" data-v="-1" aria-label="Previous month">Previous</button><button class="sec" data-a="calmove" data-v="1" aria-label="Next month">Next</button></div>${day !== now || month !== now.slice(0, 7) ? '<button class="add" data-a="gotoday">Back to today</button>' : ''}`);
}
function quick() {
  show('Add', `<div class="menu">${[['qfood', 'apple', 'Food'], ['qscan', 'scan', 'Scan a barcode'], ['qgym', 'db', 'Workout'], ['activity', 'shoe', 'Cardio or a class'], ['qweight', 'scale', 'Weight'], ['pic', 'cam', 'Progress picture']].map(([a, i, l]) => `<button data-a="${a}">${drawing(i)}${l}</button>`).join('')}</div>`);
}
const mealNow = () => { const h = new Date().getHours(); return h < 11 ? 0 : h < 15 ? 1 : h >= 17 && h < 21 ? 2 : 3; };

// ---------- progress pictures ----------
// Kept as separate records so a big picture is only written once. Uploaded only when signed in to sync.
const POSES = ['Front', 'Side', 'Back'], urls = new Map();
const purl = p => { if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(p.blob)); return urls.get(p.id); };
const picMeta = p => JSON.stringify({ at: p.at || 0, date: p.date, lb: p.lb || null, pose: p.pose });
const byDate = () => [...photos].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
const sinceDays = (a, b) => Math.round((C.parseISO(b) - C.parseISO(a)) / 864e5);
const picLabel = p => `${dayName(p.date)}${p.lb ? `, ${p.lb} lb` : ''}`;
function vPics() {
  const l = byDate().reverse();
  return `${l.length ? `<div class="pics ${T().hidePics ? 'hide' : ''}">${l.map(p => `<button data-a="viewpic" data-v="${p.id}"><img src="${purl(p)}" alt="${p.pose} picture" loading="lazy">${dayName(p.date)}<span class="g">${p.pose}${p.lb ? `, ${p.lb} lb` : ''}</span></button>`).join('')}</div>` : '<p class="g">Take one now and you’ll have a before to compare with.</p>'}
    <button class="add" data-a="pic">Add a picture</button>${l.length > 1 ? '<button class="add" data-a="compare">Compare two</button>' : ''}${l.length ? `<button class="add" data-a="hidepics">${T().hidePics ? 'Show pictures' : 'Blur pictures'}</button>` : ''}<p class="g">${Sync.status.auth ? 'Pictures sync privately with your log.' : 'Pictures stay on this device unless you sign in to sync.'}</p>`;
}
// Re-drawing shrinks the file and drops hidden data such as the GPS location.
async function shrink(file, q = 0.85) {
  const u = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = u; await im.decode();
    const k = Math.min(1, 1440 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', q)); if (!b) throw new Error('encode'); return b;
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
  show('Add to ' + MEALS[meal].toLowerCase(), `<form id="sf" class="row"><input id="q" class="gr" type="search" enterkeyhint="search" placeholder="Search foods or brands" aria-label="Search foods" autocomplete="off"><button class="pri">Search</button></form>
    <div class="two"><button class="sec row" style="justify-content:center" data-a="scan"><span class="ic" style="width:24px">${svg('scan')}</span>Barcode</button><button class="sec" data-a="custom">Enter my own</button></div><div id="res"></div>`, { tall: true });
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
  box.innerHTML = (ctx.busy ? `<p class="g">${esc(ctx.busy)}</p>` : '') + (ctx.err ? `<p class="g" role="alert">${esc(ctx.err)}</p>` : '') +
    g.map(([t, l]) => `<h3 style="margin-top:14px">${t}</h3><div class="list">${l.map(f => { const p = C.portions(f)[0]; return `<button class="it" data-a="food" data-v="${i++}"><span>${esc(f.name)}<small>${esc([f.brand, p.l].filter(Boolean).join(', '))}</small></span><b class="num">${fmt(C.nutrition(f, p.g).k)}</b></button>`; }).join('')}</div>`).join('') +
    (q && !ctx.busy && !ctx.remote && !ctx.err ? '<p class="g" style="margin-top:14px">Tap Search to look through the USDA database.</p>' : '');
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
  food = N.full(food);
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
  show(f.name, `<p class="g">${esc([f.brand, f.src].filter(Boolean).join(', '))}</p><div class="kcal"><span class="big num" id="fk"></span><span>calories</span></div><p id="fm" class="num"></p><p id="fx" class="g num"></p>
    <div class="two"><label>How many<input id="qty" type="number" inputmode="decimal" min="0" step="any" value="${ctx.qty}"></label><label>Portion<select id="por">${ctx.pors.map((p, i) => `<option value="${i}" ${i === ctx.pi ? 'selected' : ''}>${esc(p.l)}${p.g !== 1 && !f.noG && !/^100 /.test(p.l) && p.l !== 'oz' ? ` (${p.g} ${f.u || 'g'})` : ''}</option>`).join('')}</select></label></div>
    <div class="chips" role="group" aria-label="Meal">${MEALS.map((m, i) => `<button data-a="meal" data-v="${i}" aria-pressed="${i === ctx.meal}">${m}</button>`).join('')}</div>
    <button class="pri wide" data-a="savefood">${ctx.edit ? 'Save changes' : 'Add to ' + MEALS[ctx.meal].toLowerCase()}</button>${ctx.edit ? '<button class="del wide" data-a="delfood">Remove from log</button>' : ''}${f.id[0] === 'c' && !ctx.edit && K.custom.some(x => x.id === f.id) ? '<button class="del wide" data-a="delcustom">Delete this food</button>' : ''}`, { back: ctx.edit ? '' : 'backsearch' });
  foodNums();
}
function foodNums() { const n = C.nutrition(ctx.food, ctx.pors[ctx.pi].g, ctx.qty > 0 ? ctx.qty : 0); $('#fk').textContent = fmt(n.k); $('#fm').textContent = `${n.p} g protein, ${n.c} g carbs, ${n.f} g fat`; const x = [[n.fi, 'g fiber'], [n.su, 'g sugar'], [n.sa, 'g saturated fat'], [n.na, 'mg sodium']].filter(y => y[0] != null); $('#fx').textContent = x.map(([v, l]) => `${fmt(v)} ${l}`).join(', '); }
function saveFood() {
  if (!(ctx.qty > 0) || ctx.qty > 10000) return toast('Enter an amount above zero.');
  const por = ctx.pors[ctx.pi], { asked, ...food } = ctx.food;
  const e = { id: ctx.edit || uid(), meal: ctx.meal, food, por, qty: ctx.qty, ...C.nutrition(food, por.g, ctx.qty) };
  const l = entries(day);
  days[day] = ctx.edit ? l.map(x => x.id === e.id ? e : x) : [...l, e];
  save('day:' + day);
  K.recent = [{ food, l: por.l, qty: ctx.qty }, ...K.recent.filter(r => r.food.id !== food.id)].slice(0, 60); save('recent');
  close(); render(); toast(ctx.edit ? 'Saved.' : `Added ${fmt(e.k)} calories.`);
  if (!ctx.edit) nudge();
}
function customForm(name = '') {
  show('Enter my own', `<p class="g">Copy the numbers from the label. Only the name and calories are needed.</p><form id="cf" class="sh" style="padding:0"><label>Name<input id="cn" required maxlength="80" value="${esc(name)}"></label><label>Serving<input id="cs" maxlength="40" value="1 serving"></label>
    <div class="two"><label>Calories<input id="ck" type="number" inputmode="decimal" min="0" max="10000" step="any" required></label><label>Protein, g<input id="cp" type="number" inputmode="decimal" min="0" max="1000" step="any"></label><label>Carbs, g<input id="cc" type="number" inputmode="decimal" min="0" max="1000" step="any"></label><label>Fat, g<input id="cfa" type="number" inputmode="decimal" min="0" max="1000" step="any"></label></div><details class="more"><summary>Fiber, sugar and sodium</summary><div class="two">${[['cfi', 'Fiber, g'], ['csu', 'Sugar, g'], ['csa', 'Saturated fat, g'], ['cna', 'Sodium, mg']].map(([i, l]) => `<label>${l}<input id="${i}" type="number" inputmode="decimal" min="0" max="${i === 'cna' ? 20000 : 1000}" step="any"></label>`).join('')}</div></details><button class="pri">Save food</button></form>`, { back: 'backsearch' });
}
let reader, scanRun = 0;
function stopScan() { scanRun++; try { reader?.reset(); } catch { /* already stopped */ } reader = null; }
async function scan() {
  show('Scan barcode', `<video id="vid" muted playsinline></video><p id="sm" class="g" role="status">Starting the camera…</p><form id="bf" class="row"><input id="bc" class="gr" inputmode="numeric" pattern="[0-9]{8,14}" required placeholder="Or type the number" aria-label="Barcode number"><button class="pri">Look up</button></form>`, { back: 'backsearch' });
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
// Videos open as a YouTube search, so there are no dead links to maintain.
const video = name => `<a class="add vid" href="https://www.youtube.com/results?search_query=${encodeURIComponent('how to ' + name + ' exercise')}" target="_blank" rel="noopener noreferrer">Watch a video</a>`;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const how = (ex, extra = '') => { const e = C.byId[ex]; return e ? `${demo(ex, esc(e.name), still())}<div class="how">${figure(e.p, esc(e.m))}<p class="g">${esc(e.cue)}${extra}</p></div>` : extra ? `<p class="g">${extra.replace('<br>', '')}</p>` : ''; };
const gear = () => `<div class="chips">${EQUIPMENT.map(([k, l]) => `<button data-a="eq" data-v="${k}" aria-pressed="${T().equipment.includes(k)}">${l}</button>`).join('')}</div>`;
function vGym() {
  if (K.active) return vSession();
  const g = T().gen, sug = C.suggestFocus(K.workouts); g.focus ||= sug;
  if (plan) {
    head('Workout', `about ${plan.minutes} min`, plan.name);
    $('#main').innerHTML = `<p class="tip"><b>Warm up</b> ${esc(plan.warmup)}.</p>${plan.items.map((x, i) => sec('~p' + i, exName(x), `<span class="g">${rx(x)}</span>`, how(x.ex, `<br>Rest ${x.rest} sec`) + `<button class="add" data-a="swap" data-v="${i}">Swap for something similar</button>${video(exName(x))}`)).join('')}
      ${plan.finisher ? `<p class="tip"><b>Finish with</b> ${esc(plan.finisher)}.</p>` : ''}<div class="acts"><button class="pri" data-a="start">Start</button><button class="sec" data-a="gen">Try another</button><button class="add" data-a="unplan">Change the settings</button></div>`;
    return;
  }
  head('Workout', K.workouts.length ? `${FOCUS[sug].label} is next` : '', `${FOCUS[g.focus].label}, ${g.minutes} min`);
  $('#main').innerHTML = `${sec('g1', 'What to train', FOCUS[g.focus].label, chips('gfocus', Object.entries(FOCUS).map(([k, v]) => [k, v.label]), g.focus))}
    ${sec('g2', 'Goal', C.GOALS[g.goal].label, chips('ggoal', Object.entries(C.GOALS).map(([k, v]) => [k, v.label]), g.goal))}
    ${sec('g3', 'Time', g.minutes + ' min', chips('gmin', [20, 30, 45, 60, 75].map(m => [m, m + ' min']), g.minutes))}
    ${sec('g4', 'Experience', C.LEVELS[g.level], chips('glvl', C.LEVELS.map((l, i) => [i, l]), g.level))}
    ${sec('g5', 'Equipment at my club', `${T().equipment.length} of ${EQUIPMENT.length}`, gear())}
    <div class="acts"><button class="pri" data-a="gen">Make my workout</button><button class="sec" data-a="own">Enter my own</button></div>
    ${K.workouts.length ? sec('ghist', 'Past workouts', String(K.workouts.length), history(8)) : '<p class="g">Following a workout from the Anytime Fitness app or a coach? Choose Enter my own.</p>'}`;
}
const history = n => [...K.workouts].sort((a, b) => b.at - a.at).slice(0, n).map(w => { const c = (w.items || []).reduce((s, i) => s + i.log.filter(l => l.done).length, 0); return `<button class="it" data-a="wo" data-v="${w.id}"><span>${esc(w.name)} <span class="g">${dayName(w.date)}${c ? `, ${c} ${c === 1 ? 'set' : 'sets'}` : ''}</span></span><span class="num">${w.min} min</span></button>`; }).join('');
const dropTmp = () => { for (const k in tmp) if (k[1] !== 'f') delete tmp[k]; };
function begin(p) {
  K.active = { ...p, at: Date.now(), items: p.items.map(i => ({ ...i, log: seed(i) })) };
  plan = null; dropTmp(); save('active'); navigator.wakeLock?.request('screen').catch(() => {}); render(); scrollTo(0, 0);
}
function seed(i) { const s = C.suggestLoad(K.workouts, i); return setsOf(i.sets).map(x => ({ ...x, w: s ? s.w : '' })); }
function vSession() {
  const a = K.active, all = a.items.flatMap(i => i.log), done = all.filter(s => s.done).length, min = Math.round((Date.now() - a.at) / 60000), now = a.items.findIndex(i => i.log.some(s => !s.done));
  head(a.name, min < 300 ? `${min}${a.minutes ? ` of ${a.minutes}` : ''} min` : '', all.length ? `${done} of ${all.length} sets` : 'Nothing added yet');
  $('#head').insertAdjacentHTML('beforeend', `<div class="day">${all.map((_, i) => `<i style="flex:1;${i < done ? '' : 'background:none'}"></i>`).join('')}</div>`);
  $('#main').innerHTML = `${a.warmup && !done ? `<p class="tip"><b>Warm up</b> ${esc(a.warmup)}.</p>` : ''}${a.items.map((x, i) => {
    const s = C.suggestLoad(K.workouts, x), e = C.byId[x.ex], secs = x.unit === 'sec', bw = e && !e.eq.some(q => q !== 'bench' && q !== 'pull'), n = x.log.filter(l => l.done).length;
    const last = s ? '<br>' + (s.up ? `You hit every rep last time, so go up to ${s.w} lb.` : `Last time: ${s.prev.map(p => `${esc(p.w || 0)} × ${esc(p.r)}`).join(', ')}`) : '';
    return sec('~s' + i, exName(x), n === x.log.length ? 'Done' : n ? `${n} of ${x.log.length}` : `<span class="g">${rx(x)}</span>`, `${how(x.ex, last)}${video(exName(x))}
      <div class="set hd"><span></span><span>${bw ? 'Added lb' : 'lb'}</span><span>${secs ? 'Seconds' : 'Reps'}</span><span></span></div>
      ${x.log.map((l, j) => `<div class="set"><span class="g">${j + 1}</span><input id="w${i}-${j}" type="number" inputmode="decimal" min="0" step="any" data-set="${i}.${j}" data-f="w" value="${esc(l.w)}" placeholder="${bw ? '0' : '–'}" aria-label="Set ${j + 1} weight"><input id="r${i}-${j}" type="number" inputmode="numeric" min="0" data-set="${i}.${j}" data-f="r" value="${esc(l.r)}" placeholder="${x.hi}" aria-label="Set ${j + 1} ${secs ? 'seconds' : 'reps'}"><button class="tick" data-a="done" data-v="${i}.${j}" aria-pressed="${l.done}" aria-label="Set ${j + 1} done"><i>${svg('check')}</i></button></div>`).join('')}
      <div class="r"><button class="add" data-a="addset" data-v="${i}">Add a set</button><button class="add" data-a="exmenu" data-v="${i}" aria-label="Options for ${esc(exName(x))}">Options</button></div>`, { def: i === now }); }).join('')}
    ${a.finisher ? `<p class="tip"><b>Finish with</b> ${esc(a.finisher)}.</p>` : ''}<div class="acts"><button class="pri" data-a="finish">Finish workout</button><button class="sec" data-a="addex">Add exercise</button><button class="add" data-a="discard">Discard this workout</button></div>`;
}
let restEnd = 0, restT;
function rest(sec) { restEnd = Date.now() + sec * 1000; clearInterval(restT); restT = setInterval(tick, 250); tick(); }
function tick() {
  const s = Math.ceil((restEnd - Date.now()) / 1000), el = $('#rest');
  if (s <= 0 || !K.active) { if (s <= 0 && s > -5 && restEnd) { if (T().restAlert) { navigator.vibrate?.([200, 100, 200]); if (document.hidden && push.on) navigator.serviceWorker.ready.then(g => g.showNotification('Rest is over', { body: 'Time for your next set.', tag: 'rest', icon: 'icons/icon-192.png', data: { tab: 'gym' } })).catch(() => {}); } toast('Rest is over. Next set.'); } clearInterval(restT); restEnd = 0; el.hidden = true; return; }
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
  K.active.items.push({ ...i, log: seed(i) }); tmp['~s' + (K.active.items.length - 1)] = true; save('active'); close(); render(); scrollTo(0, document.body.scrollHeight);
}

// ---------- progress ----------
// ---------- where I'm headed ----------
const ROW = { pace: ['At this pace', 'Keep up this pace'], eat: ['Eating like this', 'Keep eating like this'], target: ['Hitting my target', 'Hit your target most days'] };
const NOTE = {
  little: 'What you’ve logged lately is less than most bodies need. If some meals are missing, add them and a prediction will show up here. If that’s everything, eat a bit more.',
  fast: 'You’re on course to lose faster than is usually recommended, so there’s no prediction for that. Slower tends to last longer.',
  light: 'Six months of this would take you below the usual healthy range for your height. It may be time to set your goal to Maintain.',
};
const later = n => C.parseISO(C.addDays(C.iso(), n)).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
function outlook() {
  const now = C.iso(), intake = Array.from({ length: 7 }, (_, i) => C.addDays(now, -1 - i)).filter(d => entries(d).length).map(d => total(entries(d)).k - (T().addBurn ? burned(d) : 0));
  return C.outlook({ profile: T().profile, lb: weightNow(), weights: K.weights, intake, target: T().target, now });
}
const outTable = o => o.rows.length ? `<table class="ah num"><thead><tr><td></td><th scope="col">1 month</th><th scope="col">6 months</th></tr></thead><tbody>${o.rows.map(r => `<tr><th scope="row">${ROW[r.id][0]}</th><td>${r.m1} lb</td><td>${r.m6 ? r.m6 + ' lb' : '–'}</td></tr>`).join('')}</tbody></table>` : '';
const outNotes = o => o.notes.map(n => `<p class="g">${NOTE[n]}</p>`).join('');
function vAhead(o) {
  if (!T().profile) return '<p class="g">Tell the app your height, weight and goal to see where you’re headed.</p><button class="add" data-a="setup">Work out my target</button>';
  return `${outTable(o)}${outNotes(o)}${o.rows.length ? '<p class="g">Estimates. Real weight bounces around from day to day.</p>' : T().profile.age < 18 ? '<p class="g">Predictions are for adults only.</p>' : ''}`;
}
// At most once a day, after logging food or weight, and only when there's something real to go on.
function nudge() {
  if (!T().nudges || T().nudged === C.iso()) return;
  setTimeout(() => {
    const o = outlook(), r = o.rows.find(x => x.id !== 'target'), t = o.rows.find(x => x.id === 'target');
    if (!r || o.notes.length || sheet.open || K.active || document.hidden || T().nudged === C.iso()) return;
    const goal = Math.sign(T().profile.rate || 0), ch = r.m6 - o.lb, good = goal ? ch * goal >= 1 : Math.abs(ch) <= 5;
    T().nudged = C.iso(); save('settings');
    show(good ? (goal ? ['Keep this up', 'This is working', 'You’re on your way'][C.parseISO(C.iso()).getDate() % 3] : 'Holding steady') : 'Small changes add up',
      `<p>${good ? `${ROW[r.id][1]} and you could be around <b>${r.m1} lb</b> in a month and <b>${r.m6} lb</b> by ${later(182)}.${goal && Math.abs(ch) >= 1 ? ` That’s ${Math.round(Math.abs(ch))} lb ${ch < 0 ? 'down' : 'up'} from today.` : ''}`
        : `Right now you’re heading for around <b>${r.m6} lb</b> by ${later(182)}.${t ? ` Hit your ${fmt(T().target)} calorie target most days and it’s closer to <b>${t.m6} lb</b>.` : ''}`}</p>${outTable(o)}<p class="g">Estimates. Real weight bounces around from day to day.</p><button class="pri" data-a="close">${good ? 'Nice' : 'Got it'}</button>`);
  }, 700);
}
// Suggestions from the last two weeks of full days.
const eating = () => N.analyze(days, { target: T().target, macros: T().macros, today: C.iso(), skip: T().skip });
function vEating(a) {
  if (!a.ready) return `<p class="g">Log ${a.need} full days and you’ll see what you’re getting enough of, what’s low, and foods that would help. ${a.n ? `You have ${a.n} so far. ` : ''}Today counts once it’s over.</p>`;
  ctx.ideas = a.tips.flatMap(t => t.add || []); let i = 0;
  return `<p class="g">Your average over ${a.n} full days in the last two weeks.</p>${nutriRows({ ...a.avg, known: a.known }, a.goals)}
    ${a.known.fi < 0.7 ? '<p class="g">Too many of your foods don’t list fiber to judge it yet.</p>' : ''}${a.wins.length ? `<p>On track: ${a.wins.join(', ')}.</p>` : ''}
    ${a.tips.map(t => `<div class="tip"><h3>${t.title}</h3><p>${esc(t.body)}</p>${(t.add || []).map(x => { const n = i++; return `<div class="it num"><button class="gr" data-a="idea" data-v="${n}"><span>${esc(x.food.name)}<small>${esc(x.l)}${x.own ? ', you already eat this' : ''}</small></span></button><span>+${fmt(x.v)} g</span><button class="ic g" data-a="noidea" data-v="${n}" aria-label="Don’t suggest ${esc(x.food.name)}">${svg('x')}</button></div>`; }).join('')}</div>`).join('') || '<p>Nothing to fix right now. Keep eating like this.</p>'}
    <p class="g">General guidance for healthy adults. If your doctor has told you something different, go with that.</p>`;
}
// Foods saved before fiber was tracked get looked up once per visit.
let refilled = false;
async function refillFoods() {
  if (refilled || navigator.onLine === false) return; refilled = true;
  const old = f => f?.id && /^[uo]\d+$/.test(f.id) && f.n && !('fi' in f.n), from = C.addDays(C.iso(), -14);
  const ids = [...new Set([...Object.keys(days).filter(d => d >= from).sort().reverse().flatMap(d => days[d].map(e => e.food)), ...recents()].filter(old).map(f => f.id))];
  if (!ids.length) return;
  const got = await Api.refill(ids, T().key); if (!got.size) return;
  const add = f => { if (!old(f) || !got.has(f.id)) return f; const { fi, su, sa, na } = got.get(f.id); return { ...f, n: { ...f.n, fi, su, sa, na } }; };
  for (const d in days) if (days[d].some(e => old(e.food) && got.has(e.food.id))) { days[d] = days[d].map(e => ({ ...e, food: add(e.food) })); save('day:' + d); }
  if (recents().some(f => old(f) && got.has(f.id))) { K.recent = K.recent.map(x => ({ ...x, food: add(x.food) })); save('recent'); }
  if (!typing() && !sheet.open) redraw();
}
function vProgress() {
  const eat = eating(); refillFoods().catch(() => {});
  const o = outlook(), far = o.rows[0]?.m6;
  const end = C.iso(), wk = Array.from({ length: 7 }, (_, i) => C.addDays(end, i - 6)), v = wk.map(d => total(entries(d)).k), logged = v.filter(Boolean), max = Math.max(1, ...v);
  const avg = logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : 0, w7 = K.workouts.filter(w => w.date >= wk[0]), wd = Object.keys(K.weights).sort(), ch = wd.length > 1 ? K.weights[wd.at(-1)] - K.weights[wd[0]] : 0;
  const best = {}; K.workouts.forEach(w => (w.items || []).forEach(i => { if (i.unit === 'sec' || i.ex === 'assistpu') return; i.log.forEach(s => { const e = s.done ? C.e1rm(+s.w, +s.r) : 0, n = exName(i); if (e > (best[n]?.e || 0)) best[n] = { e, w: s.w, r: s.r }; }); }));
  head('Progress', '', wd.length ? `${K.weights[wd.at(-1)]} lb` : 'No weight yet', ch ? `${ch < 0 ? 'Down' : 'Up'} ${Math.abs(ch).toFixed(1)} since ${C.parseISO(wd[0]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : '');
  const lb = w7.reduce((s, w) => s + C.volume(w), 0);
  $('#main').innerHTML = `${sec('week', 'This week', avg ? `${fmt(avg)} a day` : '', `<div class="cols num">${wk.map((d, i) => `<button data-a="goday" data-v="${d}" aria-label="${dayName(d)}: ${v[i]} calories">${v[i] ? fmt(v[i]) : ''}<i style="height:${v[i] / max * 86}px"></i>${C.parseISO(d).toLocaleDateString('en-US', { weekday: 'short' })}</button>`).join('')}</div>${w7.length ? `<p class="g num">${w7.length} ${w7.length === 1 ? 'workout' : 'workouts'}${lb ? `, ${fmt(lb)} lb lifted` : ''}</p>` : ''}`, { def: true })}
    ${sec('eat', 'How I’m eating', eat.ready ? eat.tips[0]?.short || 'On track' : '', vEating(eat))}
    ${sec('weight', 'Weight', '', `${wd.length > 1 ? '<svg class="ch" id="wc" role="img" aria-label="Weight over time"></svg><p id="wtip" class="g num" role="status"></p>' : ''}<form id="wf" class="row"><input id="wt" class="gr" type="number" inputmode="decimal" min="50" max="900" step="0.1" required placeholder="Today’s weight, lb" aria-label="Weight today in pounds"><button class="pri">Save</button></form>
      ${[...wd].reverse().slice(0, 10).map(d => `<div class="it num"><span>${dayName(d)}</span><span>${K.weights[d]} lb</span><button class="ic g" data-a="delw" data-v="${d}" aria-label="Delete ${dayName(d)}">${svg('x')}</button></div>`).join('')}`, { def: true })}
    ${sec('ahead', 'Where I’m headed', far ? `${far} lb in 6 months` : '', vAhead(o))}
    ${sec('pics', 'Pictures', photos.length ? String(photos.length) : '', vPics())}
    ${Object.keys(best).length ? sec('best', 'Best lifts', '', Object.entries(best).sort((a, b) => b[1].e - a[1].e).map(([n, b]) => `<div class="it num"><span>${esc(n)} <span class="g">${esc(b.w)} lb × ${esc(b.r)}</span></span><span>${b.e} lb</span></div>`).join('') + '<p class="g">On the right: the most you could probably lift once.</p>') : ''}
    ${K.workouts.length ? sec('hist', 'Past workouts', String(K.workouts.length), history(50)) : ''}`;
  if (isOpen('weight', true)) chart(wd);
}
function chart(wd) {
  const el = $('#wc'); if (!el) return;
  const W = el.clientWidth, H = 150; if (!W) return; const t = wd.map(d => +C.parseISO(d)), y = wd.map(d => K.weights[d]), lo = Math.floor(Math.min(...y) - 1), hi = Math.ceil(Math.max(...y) + 1);
  const X = v => 40 + (v - t[0]) / (t.at(-1) - t[0]) * (W - 52), Y = v => 12 + (hi - v) / (hi - lo) * (H - 44), pt = y.map((v, i) => [X(t[i]), Y(v)]), D = d => C.parseISO(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  el.setAttribute('viewBox', `0 0 ${W} ${H}`);
  el.innerHTML = [hi, (hi + lo) / 2, lo].map(v => `<line x1="40" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--l)"/><text x="0" y="${Y(v) + 5}">${v}</text>`).join('') + `<text x="40" y="${H - 4}">${D(wd[0])}</text><text x="${W}" y="${H - 4}" text-anchor="end">${D(wd.at(-1))}</text><polyline points="${pt.map(p => p.join()).join(' ')}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/><circle id="dot" r="5.5" fill="var(--red)" stroke="var(--bg)" stroke-width="2"/>`;
  const at = i => { $('#dot').setAttribute('cx', pt[i][0]); $('#dot').setAttribute('cy', pt[i][1]); const ch = y[i] - y[0]; $('#wtip').textContent = `${D(wd[i])}: ${y[i]} lb${i ? `, ${ch > 0 ? 'up' : ch < 0 ? 'down' : 'no change'}${ch ? ' ' + Math.abs(ch).toFixed(1) + ' lb' : ''} since ${D(wd[0])}` : ''}`; };
  at(y.length - 1);
  el.onpointermove = el.onpointerdown = e => { const x = (e.clientX - el.getBoundingClientRect().left); at(pt.reduce((b, p, i) => Math.abs(p[0] - x) < Math.abs(pt[b][0] - x) ? i : b, 0)); };
}

// ---------- settings ----------
const syncWord = () => { const x = Sync.status; return !x.auth ? (x.error ? 'Sign in again' : 'Off') : x.error ? 'Waiting' : 'On'; };
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return !t ? 'Not synced yet' : m < 1 ? 'Synced just now' : m < 60 ? `Synced ${m} min ago` : `Last synced ${new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`; };
function syncBody() {
  const x = Sync.status, err = x.error ? `<p role="alert">${esc(x.error)}</p>` : '';
  if (x.auth) return `${err}<p class="g">${esc(x.auth.email)}<br>${x.left && !x.error ? `${x.left} ${x.left === 1 ? 'picture' : 'pictures'} to go` : ago(x.at)}</p><p class="g">Food, workouts, weight, pictures and settings sync. A workout in progress stays on this device.</p><button class="sec" data-a="syncnow">Sync now</button><button class="add" data-a="signout">Sign out</button>`;
  return `${err}<p class="g">Sign in to see your log and pictures on any phone or computer. What’s already here is added to it.</p><form id="lf" class="in" style="padding:0"><label>Email<input id="le" type="email" autocomplete="username" autocapitalize="off" required></label><label>Password<input id="lp" type="password" autocomplete="current-password" required></label><button class="pri">Sign in</button></form><button class="add" data-a="forgot">Forgot password</button>`;
}
// Swap in new data without wiping something being typed.
let stale = false;
const typing = () => sheet.open || (/^(INPUT|SELECT)$/.test(document.activeElement?.tagName) && document.activeElement.type !== 'checkbox');
const refresh = () => { if (typing()) stale = true; else { stale = false; redraw(); } };
document.addEventListener('focusout', () => setTimeout(() => { if (stale) refresh(); }, 200));
sheet.addEventListener('close', () => setTimeout(() => { if (stale) refresh(); }));
// Every notification choice lives here and nowhere else.
const sw = (id, on, name, hint) => `<label class="sw"><span>${name}<small class="g">${hint}</small></span><input type="checkbox" role="switch" data-n="${id}" ${on ? 'checked' : ''}></label>`;
function vNotify() {
  const w = why(), p = prefs(T().notify), blocked = {
    home: 'On iPhone, reminders only work once the app is on your Home Screen. Tap Share, then Add to Home Screen, and open it from there.',
    no: 'This browser can’t receive reminders.', denied: 'Notifications are blocked for this app. Allow them in your phone’s settings, then come back.', sync: 'Sign in under Sync first. Reminders check your synced log, so you only hear about what’s missing.',
  }[w];
  return `<h3>Reminders</h3>${blocked ? `<p class="g">${blocked}</p>` : `${sw('push', push.on, 'Reminders on this device', push.busy ? 'One moment…' : 'Turn on for each phone or computer you want')}${push.note ? `<p role="alert">${esc(push.note)}</p>` : stalled() ? '<p role="alert">Reminders have stopped going out. The sender hasn’t run in over a day.</p>' : ''}`}
    ${push.on ? REMINDERS.map(r => { const x = p[r.id]; return `${sw(r.id, x.on, r.name, r.hint)}${x.on ? `<div class="when"><input type="time" required data-t="${r.id}" value="${x.time}" aria-label="${r.name} time">${x.days ? `<div class="dys" role="group" aria-label="${r.name} days">${DAYS.map((d, i) => `<button data-a="nday" data-v="${r.id}.${i}" aria-label="${d}" aria-pressed="${x.days.includes(i)}">${d[0]}</button>`).join('')}</div>` : ''}</div>` : ''}`; }).join('') + '<p class="g">Same choices on every device you sign in on. A reminder can arrive a little late.</p>' : ''}
    <h3>In the app</h3>${sw('nudges', T().nudges, 'Weight prediction', 'Once a day, after you log')}${sw('restAlert', T().restAlert, 'Rest timer alert', 'Buzzes when your rest is up, on phones that allow it')}`;
}
const setNotify = (id, o) => { T().notify = { ...T().notify, [id]: { ...prefs(T().notify)[id], ...o } }; save('settings'); };
async function togglePush(on) {
  push.busy = true; push.note = ''; redraw();
  try { if (on) { await turnOn(); setNotify('day', {}); toast('Reminders are on. You’ll get a test one, usually within the hour.'); } else { await turnOff(); toast('Reminders are off on this device.'); } }
  catch (e) { push.note = e.http || e.name === 'TypeError' ? Sync.explain(e) : e.message; }
  push.busy = false; redraw();
}
function vSettings() {
  const s = T(), m = s.macros; head('Settings', '', `${fmt(s.target)} a day`);
  $('#main').innerHTML = `${sec('sync', 'Sync', syncWord(), syncBody())}
    ${sec('notify', 'Notifications', push.on ? 'On' : '', vNotify())}
    ${sec('s1', 'Daily target', '', `<button class="sec wide" data-a="setup">Work it out for me</button><form id="tf" class="two"><label>Calories<input id="tk" type="number" inputmode="numeric" min="800" max="8000" required value="${s.target}"></label><label>Protein, g<input id="tp" type="number" inputmode="numeric" min="0" max="600" required value="${m.p}"></label><label>Carbs, g<input id="tc" type="number" inputmode="numeric" min="0" max="1200" required value="${m.c}"></label><label>Fat, g<input id="tfa" type="number" inputmode="numeric" min="0" max="500" required value="${m.f}"></label><button class="pri" style="grid-column:1/-1">Save</button></form>
      <label class="ck"><input id="ab" type="checkbox" ${s.addBurn ? 'checked' : ''}><span>Add workout calories to my target<br><span class="g">Leave off if your activity level already counts them.</span></span></label>`)}
    ${sec('s2', 'My gym', `${s.equipment.length} of ${EQUIPMENT.length}`, '<p class="g">Clubs differ. Turn off anything yours doesn’t have.</p>' + gear())}
    ${sec('s3', 'Food database key', s.key ? 'Added' : '', `<p class="g">Searches use a shared USDA key, about 10 an hour. Your own free key raises that to about 1,000. It goes only to USDA, and to your own log if you sync.</p><a class="txt" href="https://fdc.nal.usda.gov/api-key-signup" target="_blank" rel="noopener">Get a free key</a><form id="kf" class="row"><input id="ky" class="gr" value="${esc(s.key)}" placeholder="Paste your key" aria-label="USDA API key" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="pri">Save</button></form>`)}
    ${sec('s4', 'Backup', '', '<p class="g">Save a copy now and then.' + (Sync.status.auth ? '' : ' It’s the only copy of your pictures.') + '</p><div class="two"><button class="sec" data-a="export">Save a copy</button><button class="sec" data-a="import">Restore</button></div><input id="imp" type="file" accept="application/json,.json" hidden>')}
    ${sec('s5', 'About', '', '<p class="g">Food data comes from USDA FoodData Central and Open Food Facts, whose data is under the Open Database License. Open Food Facts entries are written by volunteers, so check them against the label. Targets and calories burned are estimates, not medical advice. This app is not affiliated with Anytime Fitness.</p>')}`;
}
function setup() {
  const p = T().profile || { sex: '', age: '', lb: '', inches: '', activity: 'light', rate: -1 }, sel = (id, l, o, v) => `<label>${l}<select id="${id}" required>${o.map(([a, b]) => `<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${b}</option>`).join('')}</select></label>`;
  show('Your target', `<form id="pf" class="sh" style="padding:0"><div class="two">${sel('ps', 'Sex, for the formula', [['', 'Choose'], ['f', 'Female'], ['m', 'Male']], p.sex)}<label>Age<input id="pa" type="number" inputmode="numeric" min="13" max="100" required value="${p.age}"></label><label>Height, ft<input id="ph" type="number" inputmode="numeric" min="3" max="8" required value="${p.inches ? Math.floor(p.inches / 12) : ''}"></label><label>Height, in<input id="pi" type="number" inputmode="decimal" min="0" max="11.9" step="any" required value="${p.inches ? p.inches % 12 : ''}"></label></div>
    <label>Weight, lb<input id="pw" type="number" inputmode="decimal" min="60" max="900" step="any" required value="${p.lb ? weightNow() : ''}"></label>${sel('pc', 'Activity', C.ACTIVITY.map(a => [a.id, a.label]), p.activity)}${sel('pr', 'Goal', [[-1.5, 'Lose 1.5 lb a week'], [-1, 'Lose 1 lb a week'], [-0.5, 'Lose 0.5 lb a week'], [0, 'Maintain'], [0.5, 'Gain 0.5 lb a week']], p.rate)}<button class="pri">Set my target</button></form>`);
}

// ---------- actions ----------
const gen = (k, v) => { T().gen[k] = v; plan = null; save('settings'); redraw(); };
const A = {
  homego: v => { const [t, k] = v.split('.'); tab = t; day = C.iso(); if (k) setOpen(k === 'p' ? '~f4:' + day : k, true); render(); const d = k && document.querySelector(k === 'p' ? '[data-k^="~f4"]' : `[data-k="${k}"]`); if (d) d.scrollIntoView({ block: 'center' }); else scrollTo(0, 0); },
  homeplan: () => { plan ||= C.generate({ ...opts(), focus: C.suggestFocus(K.workouts) }); dropTmp(); tab = 'gym'; render(); scrollTo(0, 0); },
  idea: v => { const x = ctx.ideas[v]; tab = 'today'; day = C.iso(); render(); ctx = { meal: mealNow(), q: '', remote: null }; foodSheet(x.food, { pi: Math.max(0, C.portions(x.food).findIndex(p => p.l === x.por)), qty: x.qty }); },
  noidea: v => { const n = ctx.ideas[v].food.name, set = l => { T().skip = l; save('settings'); redraw(); }, was = T().skip; set([...was, n]); toast(`Won’t suggest ${n} again.`, () => set(was)); },
  nday: v => { const [id, d] = v.split('.'), l = prefs(T().notify)[id].days, n = +d; setNotify(id, { days: l.includes(n) ? l.filter(x => x !== n) : [...l, n].sort() }); redraw(); document.querySelector(`[data-v="${v}"]`)?.focus(); },
  pause,
  syncnow: async b => { toast('Syncing…'); toast(await Sync.run() ? 'All synced.' : Sync.status.error || 'Still working on it.'); },
  forgot: async () => { const e = $('#le').value.trim(); if (!e) { $('#le').focus(); return toast('Type your email first.'); } try { await Sync.resetPassword(e); toast('If that email has a login, a reset link is on its way.'); } catch (x) { toast(Sync.explain(x)); } },
  signout: () => show('Sign out', `<p>On your own phone, keep the log here. On a borrowed or shared computer, clear it.</p><button class="pri" data-a="outkeep">Sign out and keep my log here</button><button class="sec" data-a="outclear">Sign out and clear this device</button>`),
  outkeep: async () => { await turnOff().catch(() => {}); await Sync.signOut(); close(); redraw(); toast('Signed out.'); },
  outclear: async () => { toast('Syncing first…'); if (!await Sync.run() || Sync.unsynced()) return toast(Sync.status.error ? 'Couldn’t sync, so nothing was cleared. ' + Sync.status.error : 'Still syncing, so nothing was cleared. Try again in a moment.'); await turnOff().catch(() => {}); await Sync.signOut(); await replaceAll({}); location.reload(); },
  tab: v => { tab = v; if (v === 'today') day = C.iso(); render(); scrollTo(0, 0); }, close, prev: () => { day = C.addDays(day, -1); render(); }, next: () => { day = C.addDays(day, 1); render(); }, goday: v => { day = v; render(); document.querySelector(`.wk [data-v="${v}"]`)?.focus(); },
  streaks: () => { const s = streaks(), now = C.iso(), row = (i, name, x, w, hint) => `<div>${drawing(i)}<span>${name}<small class="g">${hint}</small></span><span class="num">${count(x.n, w)}<small class="g">Best ${x.best}</small></span></div>`;
    show('Streaks', `<div class="menu stk">${row('apple', 'Food logged', s.food, 'day', entries(now).length ? 'Today’s in' : s.food.n ? 'Log today to keep it' : 'Log today to start one')}${row('db', 'Worked out', s.gym, 'week', K.workouts.some(w => C.weekOf(w.date) === C.weekOf(now)) ? 'This week’s in' : s.gym.n ? 'Work out this week to keep it' : 'Work out this week to start one')}</div><p class="g">Log any food in a day, or do one workout in a week (Sunday to Saturday), and it counts.</p>`); },
  gotoday: () => { day = C.iso(); if (sheet.open) close(); render(); }, cal: () => calendar(day.slice(0, 7)), calday: v => { day = v; close(); render(); scrollTo(0, 0); },
  calmove: v => { const [y, m] = ctx.month.split('-').map(Number); calendar(C.iso(new Date(y, m - 1 + Number(v), 1)).slice(0, 7)); document.querySelector(`[data-a=calmove][data-v="${v}"]`).focus(); },
  foldall: () => { const l = folds(), v = !l.some(d => d.open); l.forEach(d => { d.open = v; }); }, goday: v => { day = v; tab = 'today'; render(); scrollTo(0, 0); },
  add: v => addFood(+v), scan, quick,
  qfood: () => { if (tab !== 'today') { tab = 'today'; day = C.iso(); render(); } addFood(mealNow()); }, qscan: () => { if (tab !== 'today') { tab = 'today'; day = C.iso(); render(); } ctx = { meal: mealNow(), q: '', remote: null }; scan(); },
  qgym: () => { close(); A.tab('gym'); }, qweight: () => { close(); A.tab('progress'); setOpen('weight', true); render(); $('#wt').focus(); },
  pic: () => $('#picin').click(), viewpic: v => picForm(photos.find(p => p.id === v)), hidepics: () => { T().hidePics = !T().hidePics; save('settings'); const y = scrollY; render(); scrollTo(0, y); }, compare: () => compare(),
  pose: v => { ctx.pic.pose = v; document.querySelectorAll('[data-a=pose]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); },
  delpic: () => { const p = ctx.pic, y = scrollY; photos = photos.filter(x => x.id !== p.id); del('photo:' + p.id).catch(() => {}); Sync.soon(); close(); render(); scrollTo(0, y); toast('Picture deleted.', () => { photos.push(p); put('photo:' + p.id, p); Sync.soon(); }); }, custom: () => customForm(ctx.q),
  backsearch: () => { const o = ctx; addFood(o.meal); Object.assign(ctx, { q: o.q, remote: o.remote }); $('#q').value = o.q; results(); },
  food: v => { const f = ctx.list[v], r = K.recent.find(r => r.food.id === f.id); const pi = r ? C.portions(f).findIndex(p => p.l === r.l) : 0; foodSheet(f, r && pi >= 0 ? { pi, qty: r.qty } : {}); },
  meal: v => { ctx.meal = +v; drawFood(); }, savefood: saveFood,
  edit: v => { const e = entries(day).find(x => x.id === v); ctx = { meal: e.meal }; foodSheet(e.food, { edit: e.id, qty: e.qty, pi: Math.max(0, C.portions(e.food).findIndex(p => p.l === e.por.l)) }); },
  delfood: () => { const d = day, old = entries(d); days[d] = old.filter(e => e.id !== ctx.edit); save('day:' + d); close(); render(); toast('Removed.', () => { days[d] = old; save('day:' + d); }); },
  delcustom: () => { const c = K.custom, r = K.recent, id = ctx.food.id; K.custom = c.filter(f => f.id !== id); K.recent = r.filter(x => x.food.id !== id); save('custom'); save('recent'); close(); toast('Food deleted.', () => { K.custom = c; K.recent = r; save('custom'); save('recent'); }); },
  copy: v => { const d = day, old = entries(d); days[d] = [...old, ...entries(C.addDays(d, -1)).filter(e => e.meal === +v).map(e => ({ ...e, id: uid() }))]; save('day:' + d); render(); toast('Copied.', () => { days[d] = old; save('day:' + d); }); },
  gfocus: v => gen('focus', v), ggoal: v => gen('goal', v), gmin: v => gen('minutes', +v), glvl: v => gen('level', +v), setup, unplan: () => { plan = null; render(); },
  eq: v => { const e = T().equipment; T().equipment = e.includes(v) ? e.filter(x => x !== v) : [...e, v]; plan = null; save('settings'); redraw(); },
  gen: () => { plan = C.generate(opts()); dropTmp(); render(); scrollTo(0, 0); },
  swap: v => { const n = C.swap(plan.items[v], opts(), plan.items.map(i => i.ex)); if (!n) return toast('Nothing else fits your equipment and level.'); plan.items[v] = { ...n, sets: plan.items[v].sets }; const y = scrollY; render(); scrollTo(0, y); },
  start: () => begin(plan), own: () => { begin({ name: 'My workout', items: [] }); exPicker(); }, addex: exPicker, pickex: v => pushEx({ ex: v }), newex: () => { const name = $('#exq').value.trim().slice(0, 60); pushEx({ ex: 'x:' + name.toLowerCase(), name }); },
  done: v => { const [i, j] = v.split('.').map(Number), it = K.active.items[i], s = it.log[j]; s.done = !s.done; if (s.done) { if (s.r === '') s.r = it.hi; const n = it.log[j + 1]; if (n && n.w === '') n.w = s.w; if (it.log.every(l => l.done)) dropTmp(); const more = K.active.items.some(x => x.log.some(l => !l.done)); if (more) rest(it.rest); } save('active'); const y = scrollY; render(); scrollTo(0, y); },
  addset: v => { const l = K.active.items[v].log; l.push({ w: l.at(-1)?.w ?? '', r: '', done: false }); save('active'); const y = scrollY; render(); scrollTo(0, y); },
  exmenu: v => { const x = K.active.items[v]; show(exName(x), `<form id="xf" data-i="${v}" class="sh" style="padding:0"><div class="two"><label>${x.unit === 'sec' ? 'Seconds' : 'Reps'}, from<input id="xl" type="number" inputmode="numeric" min="1" max="600" required value="${x.lo}"></label><label>To<input id="xh" type="number" inputmode="numeric" min="1" max="600" required value="${x.hi}"></label><label>Rest, sec<input id="xr" type="number" inputmode="numeric" min="0" max="900" required value="${x.rest}"></label></div><button class="pri">Save</button></form>${x.log.length > 1 ? `<button class="sec wide" data-a="dropset" data-v="${v}">Remove last set</button>` : ''}${C.byId[x.ex] ? `<button class="sec wide" data-a="swapact" data-v="${v}">Swap for a similar exercise</button>` : ''}<button class="del wide" data-a="dropex" data-v="${v}">Remove exercise</button>`); },
  dropset: v => { K.active.items[v].log.pop(); save('active'); close(); render(); },
  swapact: v => { const a = K.active, o = { ...opts(), goal: a.goal || T().gen.goal }, n = C.swap(a.items[v], o, a.items.map(i => i.ex)); if (!n) return toast('Nothing else fits your equipment and level.'); const old = a.items[v]; a.items[v] = { ...n, log: seed(n) }; save('active'); close(); render(); toast(`Swapped to ${exName(n)}.`, () => { a.items[v] = old; save('active'); }); },
  dropex: v => { const a = K.active, old = [...a.items]; a.items.splice(v, 1); dropTmp(); save('active'); close(); render(); toast('Exercise removed.', () => { a.items = old; save('active'); }); },
  rest30: () => { restEnd += 30000; tick(); }, restx: () => { restEnd = 0; clearInterval(restT); $('#rest').hidden = true; },
  discard: () => { const a = K.active; K.active = null; save('active'); A.restx(); render(); toast('Workout discarded.', () => { K.active = a; save('active'); }); },
  finish: () => { const a = K.active; if (!a.items.some(i => i.log.some(s => s.done))) return toast('Tick off at least one set first.'); const el = Math.round((Date.now() - a.at) / 60000), m = el > 0 && el <= 180 ? el : a.minutes || 45; show('Finish workout', `<form id="ff" class="sh" style="padding:0"><label>Name<input id="fn" required maxlength="60" value="${esc(a.name)}"></label><label>Minutes<input id="fmi" type="number" inputmode="numeric" min="1" max="600" required value="${m}"></label><p class="g">Sets you did not tick are left out.</p><button class="pri">Save workout</button></form>`); },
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
  lf: async f => { const b = f.querySelector('.pri'), e = val('le').trim(), p = val('lp'); b.disabled = true; b.textContent = 'Signing in…'; try { const ok = await Sync.signIn(e, p); document.activeElement?.blur(); redraw(); toast(ok ? 'Signed in and synced.' : Sync.status.error || 'Signed in.'); } catch (x) { b.disabled = false; b.textContent = 'Sign in'; toast(Sync.explain(x)); } },
  picf: async () => { const p = ctx.pic, isNew = !photos.includes(p); Object.assign(p, { date: val('pd'), lb: num('plb') || null }); try { await put('photo:' + p.id, p); } catch { return toast('Could not save the picture. Your phone may be out of space.'); } if (isNew) photos.push(p); Sync.soon(); close(); tab = 'progress'; setOpen('pics', true); render(); toast(isNew ? 'Picture saved.' : 'Saved.'); },
  sf: () => { ctx.q = val('q'); clearTimeout(deb); $('#q').blur(); remote(); }, bf: () => lookup(val('bc')),
  cf: () => { const f = { id: 'c' + uid(), src: 'My food', name: val('cn').trim(), brand: '', noG: true, n: { k: num('ck'), p: num('cp'), c: num('cc'), f: num('cfa'), ...Object.fromEntries([['fi', 'cfi'], ['su', 'csu'], ['sa', 'csa'], ['na', 'cna']].map(([k, i]) => [k, val(i) === '' ? null : num(i)])) }, por: [{ l: val('cs').trim() || '1 serving', g: 100 }] }; K.custom = [f, ...K.custom]; save('custom'); foodSheet(f); },
  pf: () => { const p = { sex: val('ps'), age: num('pa'), inches: num('ph') * 12 + num('pi'), lb: num('pw'), activity: val('pc'), rate: num('pr') }, r = C.calorieTarget(p); Object.assign(T(), { profile: p, target: r.kcal, macros: C.macroTargets(r.kcal, p.lb) }); save('settings'); K.weights[C.iso()] = p.lb; save('weights'); render();
    show('Your target', `<div class="kcal"><span class="big num">${fmt(r.kcal)}</span><span>calories a day</span></div><p>You burn about ${fmt(r.maintain)} a day.</p>${r.minor ? '<p>Under 18, this app only sets a maintenance target. Talk to a doctor before cutting calories.</p>' : r.floored ? '<p>The pace you chose would go too low, so I stopped at a safer minimum. Expect slower loss, or ask a doctor or dietitian.</p>' : ''}<button class="pri wide" data-a="close">Done</button>`); },
  tf: () => { T().target = num('tk'); T().macros = { p: num('tp'), c: num('tc'), f: num('tfa') }; T().manual = true; save('settings'); toast('Target saved.'); },
  kf: () => { T().key = val('ky').trim(); save('settings'); toast(T().key ? 'Key saved.' : 'Using the shared key.'); },
  wf: () => { K.weights[C.iso()] = num('wt'); save('weights'); render(); toast('Weight saved.'); nudge(); },
  xf: f => { const x = K.active.items[f.dataset.i], a = num('xl'), b = num('xh'); Object.assign(x, { lo: Math.min(a, b), hi: Math.max(a, b), rest: num('xr') }); save('active'); close(); render(); },
  af: () => { const [name, met] = ACTIVITIES[val('aa')], min = num('am'); logWorkout({ name, min, kcal: num('ac') || C.burn(met, weightNow(), min) }); close(); render(); toast('Activity logged.'); },
  ff: () => { const { at, warmup, finisher, minutes, items, ...a } = K.active, min = num('fmi'), it = items.map(i => ({ ...i, log: i.log.filter(s => s.done) })).filter(i => i.log.length); const w = { ...a, name: val('fn'), min, items: it, kcal: C.burn(5, weightNow(), min) }; logWorkout(w); K.active = null; save('active'); A.restx(); close(); render(); scrollTo(0, 0); toast(`Saved. You lifted ${fmt(C.volume(w))} lb.`); },
};
document.addEventListener('submit', e => { e.preventDefault(); FORMS[e.target.id]?.(e.target); });
document.addEventListener('change', async e => {
  const { n, t } = e.target.dataset;
  if (n === 'push') return togglePush(e.target.checked);
  if (n === 'nudges' || n === 'restAlert') { T()[n] = e.target.checked; return save('settings'); }
  if (n) { setNotify(n, { on: e.target.checked }); redraw(); return document.querySelector(`[data-n="${n}"]`)?.focus(); }
  if (t) return e.target.value ? setNotify(t, { time: e.target.value }) : (e.target.value = prefs(T().notify)[t].time);
  if (/^cmp[01]$/.test(e.target.id)) { const c = [...ctx.cmp]; c[+e.target.id[3]] = photos.find(p => p.id === e.target.value); compare(...c); }
  if (e.target.id === 'picin' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; toast('Getting your picture ready…'); try { const blob = await shrink(f); $('#toast').innerHTML = ''; picForm({ id: uid(), at: Date.now(), date: C.iso(), pose: photos.length ? byDate().at(-1).pose : 'Front', lb: null, blob }, true); } catch { toast('That picture could not be opened. Try a JPEG or PNG.'); } }
  if (e.target.id === 'por') { ctx.pi = +e.target.value; ctx.qty = ctx.pors[ctx.pi].g === 1 ? 100 : 1; $('#qty').value = ctx.qty; foodNums(); }
  if (e.target.id === 'ab') { T().addBurn = e.target.checked; save('settings'); }
  if (e.target.id === 'imp') try {
    const o = JSON.parse(await e.target.files[0].text()); if (o.app !== 'plate-and-rack' || typeof o.days !== 'object') throw 0;
    ctx.imp = o; const n = Object.keys(o.days).length;
    show('Restore this backup?', `<p>It holds ${n} logged ${n === 1 ? 'day' : 'days'} and ${o.workouts?.length || 0} workouts. It replaces everything on this phone${Sync.status.auth ? ', then combines with your synced log' : ''}${o.photos ? `, including pictures (the backup has ${o.photos.length})` : '. Your pictures stay, because this older backup has none'}.</p><button class="pri wide" id="doimp">Replace my log</button><button class="sec wide" data-a="close">Cancel</button>`);
    $('#doimp').onclick = async () => { const s = {}; for (const k in K) if (k in o) s[k] = o[k]; s.settings = { ...K.settings, ...o.settings, key: K.settings.key }; for (const d in o.days) if (/^\d{4}-\d\d-\d\d$/.test(d)) s['day:' + d] = o.days[d]; for (const p of o.photos || photos) { if (typeof p.blob === 'string') { const [h, b] = p.blob.split(','); if (h !== 'data:image/jpeg;base64') continue; p.blob = new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: 'image/jpeg' }); } if (!/^\w+$/.test(p.id) || !/^\d{4}-\d\d-\d\d$/.test(p.date) || !POSES.includes(p.pose)) continue; p.lb = Number(p.lb) || null; s['photo:' + p.id] = p; } Object.assign(s, Sync.forgetHistory()); await replaceAll(s); location.reload(); };
  } catch { toast('That file is not a Plate and Rack backup.'); }
});
addEventListener('resize', () => { if (tab === 'progress') chart(Object.keys(K.weights).sort()); });
let seen = C.iso();
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (K.active) navigator.wakeLock?.request('screen').catch(() => {}); if (C.iso() !== seen) { if (day === seen) day = C.iso(); seen = C.iso(); if (!K.active) render(); } });

try {
  var all = await loadAll();
  for (const k in all) if (k.startsWith('day:')) days[k.slice(4)] = all[k]; else if (k.startsWith('photo:')) photos.push(all[k]); else if (k === 'settings') Object.assign(K.settings, all[k]); else if (k in K) K[k] = all[k];
} catch { toast('Private browsing may be blocking storage, so your log might not be kept.'); }
const goTab = t => { if (['home', 'today', 'gym', 'progress', 'settings'].includes(t)) { tab = t; day = C.iso(); if (sheet.open) close(); } };
if (K.active) tab = 'gym';
if (location.hash) { goTab(location.hash.slice(1)); window.history.replaceState(null, '', location.pathname); }
render();
Sync.start({
  state: () => ({ settings: K.settings, custom: K.custom, recent: K.recent, weights: K.weights, workouts: K.workouts, days }), defaults: DEFAULTS,
  apply: (st, keys) => { for (const k of ['custom', 'recent', 'weights', 'workouts']) K[k] = st[k]; return Object.fromEntries(keys.map(k => [k, k.startsWith('day:') ? days[k.slice(4)] : K[k]])); },
  changed: refresh, status: () => { if (tab === 'settings' && !typing()) redraw(); },
  pics: () => photos, picMeta,
  okPic: (id, m) => { if (!/^\w+$/.test(id)) return false; if (!m) return true; try { const x = JSON.parse(m); return /^\d{4}-\d\d-\d\d$/.test(x.date) && POSES.includes(x.pose) && Number.isFinite(x.at) && (x.lb === null || Number.isFinite(x.lb)); } catch { return false; } },
  applyPic: (id, m, blob) => {
    let p = photos.find(x => x.id === id);
    if (!m) { photos = photos.filter(x => x !== p); return undefined; }
    if (!p) photos.push(p = { id, blob });
    return Object.assign(p, JSON.parse(m));
  },
  fit: async b => { for (const q of [0.75, 0.6, 0.4]) { if (b.size < 1e6) break; b = await shrink(b, q); } return b; },
  blocked: () => !!$('#toast button'), // an Undo on screen would put back the old version
}, all || {});
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => toast('A new version is ready.', () => location.reload(), 'Refresh'));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.tab) { goTab(e.data.tab); render(); } });
check().then(() => { if (tab === 'settings' && !typing()) redraw(); if (stalled()) toast('Reminders have stopped going out. See Settings, Notifications.'); }).catch(() => {});
