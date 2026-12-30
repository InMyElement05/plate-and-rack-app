// Splits the log into cloud documents and merges two devices' changes. No DOM, no network.
// A merge compares both sides with the last version they agreed on, so an item added on either
// device is kept, and an item deleted on one and untouched on the other stays deleted.
const str = v => v === undefined ? undefined : JSON.stringify(sorted(v));
const sorted = v => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => [k, sorted(v[k])])) : v;
export const pack = str;
const keyOf = { recent: x => x.food.id };
const isList = id => !['settings', 'weights'].includes(id);
export const empty = id => isList(id) ? [] : {};

export function toDocs({ settings, custom, recent, weights, workouts, days }) {
  const { open, ...shared } = settings; // which sections are open is each device's own business
  const out = { settings: shared, custom, recent, weights };
  for (const d in days) out['day-' + d] = days[d];
  for (const w of workouts) (out['wk-' + w.date.slice(0, 7)] ||= []).push(w);
  return out;
}
export function fromDoc(state, id, value) {
  if (id === 'settings') Object.assign(state.settings, value);
  else if (id.startsWith('day-')) state.days[id.slice(4)] = value;
  else if (id.startsWith('wk-')) state.workouts = [...state.workouts.filter(w => !w.date.startsWith(id.slice(3))), ...value];
  else if (id in state) state[id] = value;
}
// Which local records a document is stored in.
export const localKey = id => id.startsWith('day-') ? 'day:' + id.slice(4) : id.startsWith('wk-') ? 'workouts' : id;
export const known = id => /^(settings|custom|recent|weights|day-\d{4}-\d\d-\d\d|wk-\d{4}-\d\d)$/.test(id);

// A picture's details as text, '' when there is no picture. Returns the text to end up with.
// The image itself never changes, so only the details are ever compared.
export const mergePic = (base = '', local, remote) => local === base ? remote : remote === base || remote === '' ? local : local === '' ? remote : local;

export function merge(id, base, local, remote, preferRemote = false) {
  const list = isList(id), key = keyOf[id] || (x => x.id), map = v => new Map(list ? (v || []).map(x => [key(x), x]) : Object.entries(v || {}));
  const B = map(base), L = map(local), R = map(remote), out = new Map();
  const order = id === 'recent' || id === 'custom' ? [...L.keys(), ...R.keys()] : [...R.keys(), ...L.keys()];
  for (const k of new Set(order)) {
    const b = str(B.get(k)), l = str(L.get(k)), r = str(R.get(k));
    const v = l === b ? R.get(k) : r === b || l === r ? L.get(k) : l === undefined ? R.get(k) : r === undefined ? L.get(k) : (preferRemote ? R : L).get(k);
    if (v !== undefined) out.set(k, v);
  }
  const res = list ? [...out.values()] : Object.fromEntries(out);
  return id === 'recent' ? res.slice(0, 60) : res;
}
