// Which reminders are due. Shared by the app and the sender in .github/notify.mjs. No DOM, no network.
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const REMINDERS = [
  { id: 'meal0', name: 'Breakfast', hint: 'If breakfast isn’t logged', time: '09:30' },
  { id: 'meal1', name: 'Lunch', hint: 'If lunch isn’t logged', time: '13:30' },
  { id: 'meal2', name: 'Dinner', hint: 'If dinner isn’t logged', time: '19:30' },
  { id: 'day', name: 'Keep my streak', hint: 'If nothing’s logged that day', time: '20:30', on: true },
  { id: 'lift', name: 'Workout', hint: 'If you haven’t worked out that day', time: '17:00', days: [1, 3, 5] },
  { id: 'weigh', name: 'Weigh-in', hint: 'If you haven’t weighed in that day', time: '08:00', days: [1] },
  { id: 'pic', name: 'Progress picture', hint: 'When your last one is 4 weeks old', time: '09:00' },
  { id: 'week', name: 'Weekly recap', hint: 'Days logged and workouts done', time: '18:00', days: [0] },
];
// Saved choices laid over the defaults, ignoring anything malformed.
export function prefs(saved = {}) {
  return Object.fromEntries(REMINDERS.map(r => {
    const s = saved?.[r.id] || {};
    return [r.id, { on: typeof s.on === 'boolean' ? s.on : !!r.on, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(s.time) ? s.time : r.time, ...(r.days && { days: Array.isArray(s.days) ? s.days.filter(d => d >= 0 && d <= 6) : r.days }) }];
  }));
}
export const mins = t => +t.slice(0, 2) * 60 + +t.slice(3);
export const localNow = (tz, at = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(at).map(x => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, min: +p.hour * 60 + +p.minute, dow: new Date(date + 'T12:00:00Z').getUTCDay() };
};
const back = (date, n) => new Date(Date.parse(date + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
export const LATE = 120; // minutes after which a missed reminder is dropped, not sent at an odd hour

// Reminders whose time falls between LATE minutes ago and `ahead` minutes from now, that haven't gone out today.
export const timely = (saved, now, sent = {}, ahead = 0) => {
  const p = prefs(saved);
  return REMINDERS.filter(r => { const x = p[r.id], d = now.min - mins(x.time); return x.on && (!x.days || x.days.includes(now.dow)) && d <= LATE && d >= -ahead && sent[r.id] !== now.date; }).map(r => ({ id: r.id, wait: Math.max(0, mins(p[r.id].time) - now.min) }));
};
// The message, or null when there's nothing to remind about. data: { day(date) -> entries, weights, workouts, pics: [dates] }
export function message(id, { date }, data) {
  const today = data.day(date), meal = ['breakfast', 'lunch', 'dinner'];
  if (id.startsWith('meal')) { const i = +id[4]; return today.some(e => e.meal === i) ? null : { title: `Log ${meal[i]}?`, body: 'It takes a few seconds while you still remember it.', tab: 'today' }; }
  if (id === 'day') {
    if (today.length) return null;
    let n = 0; while (n < 400 && data.day(back(date, n + 1)).length) n++;
    return { title: n > 1 ? `Keep your ${n}-day streak` : 'Nothing logged yet today', body: 'Log anything you ate today and it counts.', tab: 'today' };
  }
  if (id === 'lift') return data.workouts.some(w => w.date === date) ? null : { title: 'Workout day', body: 'Open the app and it’ll put one together for you.', tab: 'gym' };
  if (id === 'weigh') return data.weights[date] ? null : { title: 'Time to weigh in', body: 'First thing in the morning gives the steadiest number.', tab: 'progress' };
  if (id === 'pic') { const last = [...data.pics].sort().at(-1); return last && last <= back(date, 28) ? { title: 'Time for a new progress picture', body: 'Same spot and light as last time makes it easier to compare.', tab: 'progress' } : null; }
  if (id === 'week') {
    const ds = Array.from({ length: 7 }, (_, i) => back(date, i)), n = ds.filter(d => data.day(d).length).length, w = data.workouts.filter(x => ds.includes(x.date)).length;
    return n || w ? { title: 'Your week', body: `Food logged ${n} of 7 days, ${w} ${w === 1 ? 'workout' : 'workouts'}.`, tab: 'progress' } : null;
  }
  return null;
}
