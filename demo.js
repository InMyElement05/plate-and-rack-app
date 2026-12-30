// Moving line figures that show each exercise. Poses are joint angles; the in-between frames are worked out here.
// Angles are in degrees: 0 points down, 90 to the right (or outward in front views), 180 up, -90 left. t is the torso's lean from upright.
// Pose: h hip, t lean, A arm [upper, fore], L leg [thigh, shin], or H hand / F foot as a point to reach. A2, L2, H2, F2 are the far side.
// R is an arm measured against the torso. ft is the foot's direction. v: 'f' from the front, 't' from above.
const UA = 15, FA = 15, TH = 21, SH = 21, TO = 30, rad = d => d * Math.PI / 180;
const go = ([x, y], d, l) => [x + Math.sin(rad(d)) * l, y + Math.cos(rad(d)) * l];
function reach(a, b, l1, l2, side) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.hypot(dx, dy) || 0.01, l1 + l2 - 0.01), base = Math.atan2(dx, dy), k = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const m = go(a, (base + side * k) * 180 / Math.PI, l1), s = d / (Math.hypot(dx, dy) || 0.01);
  return [a, m, [a[0] + dx * s, a[1] + dy * s]];
}
const chain = (p, [a, b], l1, l2) => { const m = go(p, a, l1); return [p, m, go(m, b, l2)]; };

const STAND = { h: [55, 53.5], t: 0, F: [55, 95], A: [4, 8] }, SQUAT = { h: [39, 75], t: 35, F: [55, 95], A: [4, 8] }, HINGE = { h: [43, 56], t: 72, F: [55, 95], A: [0, 0] };
const SIT = { h: [42, 74], t: 0, L: [90, 0], A: [10, 20] }, LIE = { h: [62, 66], t: -90, F: [82, 95] }, UP = { h: [49.6, 75.5], t: 71, F: [10, 88], H: [78, 94], ft: 0 }, DOWN = { ...UP, h: [51.8, 87], t: 86 };
const FRONT = { h: [60, 53], A: [6, 6], L: [5, 2] }, TOP = { h: [60, 66] }, QUAD = { h: [50, 73], t: 73, L: [0, -90], L2: [0, -90], A: [0, 0], A2: [0, 0], ft: -90 };
const p = (base, more) => ({ ...base, ...more });
// Fixed things: [kind, x1, y1, x2, y2]. 'l' thin line, 'b' thick pad.
const SEAT = [['b', 34, 80, 54, 80], ['b', 33, 78, 33, 42], ['l', 42, 82, 42, 95]], BENCH = [['b', 24, 74, 68, 74], ['l', 30, 76, 30, 95], ['l', 62, 76, 62, 95]];
const press = [p(LIE, { H: [40, 38] }), p(LIE, { H: [40, 58] })];
const lunge = (F, F2, h, more) => ({ h, t: 4, F, F2, A: [0, 0], ft2: 45, ...more });
const curl = more => [p(STAND, { A: [2, 10], ...more }), p(STAND, { A: [10, 145], ...more })];
const bridge = [{ h: [58, 90], t: -90, F: [80, 95], A: [88, 88], hd: -90 }, { h: [54, 74], t: -122, F: [80, 95], A: [84, 88], hd: -90 }];
const lat = [p(FRONT, { h: [60, 72], H: [26, 14], L: [14, 4], ls: 0.62 }), p(FRONT, { h: [60, 72], H: [26, 38], L: [14, 4], ls: 0.62 })];
const hang = [p(FRONT, { h: [60, 64], H: [17, 7], L: [6, 2], ls: 0.75 }), p(FRONT, { h: [60, 46], H: [17, 7], L: [6, 2], ls: 0.75 })];

// k: the poses in order. load: what moves, on: where it's held. cable: where it runs to. g: fixed things.
const D = {
  legpress: { k: [{ h: [35, 72], t: -45, F: [66, 46], A: [20, 60], ft: 200, bk: 1 }, { h: [35, 72], t: -45, F: [54, 56], A: [20, 60], ft: 200, bk: 1 }], load: 'sled', on: 'foot' },
  goblet: { k: [p(STAND, { A: [15, 135] }), p(SQUAT, { A: [15, 135] })], load: 'kb' },
  bsquat: { k: [p(STAND, { R: [-35, 165] }), p(SQUAT, { R: [-35, 165] })], load: 'bar', on: 'back' },
  fsquat: { k: [p(STAND, { R: [85, 235] }), p(SQUAT, { t: 22, R: [85, 235] })], load: 'bar', on: 'front' },
  smsquat: { k: [p(STAND, { R: [-35, 165] }), p(SQUAT, { h: [49, 75], t: 8, F: [66, 95], R: [-35, 165] })], load: 'bar', on: 'back', g: [['l', 52, 2, 52, 95]] },
  hack: { k: [{ h: [48, 57], t: -20, F: [65, 95], A: [20, 150], bk: 1 }, { h: [55, 76], t: -20, F: [65, 95], A: [20, 150], bk: 1 }], g: [['l', 24, 12, 58, 97]] },
  bwsquat: { k: [p(STAND, { A: [10, 15] }), p(SQUAT, { A: [85, 90] })] },
  rdldb: { k: [STAND, HINGE], load: 'db' }, rdl: { k: [STAND, HINGE], load: 'bar' },
  dead: { k: [p(SQUAT, { h: [39, 70], t: 58, A: [-3, -3] }), STAND], load: 'bar' }, kbdead: { k: [p(SQUAT, { h: [39, 70], t: 58, A: [-3, -3] }), STAND], load: 'kb' },
  swing: { k: [p(HINGE, { h: [42, 61], t: 62, A: [-35, -40] }), p(STAND, { A: [88, 92] })], load: 'kb' },
  pullthru: { k: [p(HINGE, { t: 65, A: [-38, -42] }), p(STAND, { A: [2, 4] })], cable: [4, 86] },
  bwgm: { k: [p(STAND, { R: [120, 265] }), p(HINGE, { R: [120, 265] })] },
  chestm: { k: [p(SIT, { A: [-25, 88] }), p(SIT, { A: [84, 92] })], load: 'grip', g: SEAT },
  dbbench: { k: press, load: 'db', g: BENCH }, bench: { k: press, load: 'bar', g: BENCH }, smbench: { k: press, load: 'bar', g: [...BENCH, ['l', 40, 20, 40, 95]] },
  incdb: { k: [{ h: [55, 74], t: -45, F: [80, 95], H: [41, 24], bk: 1 }, { h: [55, 74], t: -45, F: [80, 95], H: [47, 44], bk: 1 }], load: 'db', g: [['b', 46, 82, 64, 82], ['l', 54, 84, 54, 95]] },
  cablepress: { k: [p(STAND, { t: 6, F2: [42, 95], A: [-30, 88] }), p(STAND, { t: 6, F2: [42, 95], A: [84, 92] })], cable: [3, 28] },
  pushup: { k: [UP, DOWN] }, closepu: { k: [p(UP, { H: [74, 94] }), p(DOWN, { H: [74, 94] })] },
  shoulderm: { k: [p(SIT, { A: [25, 180] }), p(SIT, { A: [172, 180] })], load: 'flat', g: SEAT }, dbohp: { k: [p(SIT, { A: [25, 180] }), p(SIT, { A: [172, 180] })], load: 'db', g: SEAT },
  arnold: { k: [p(SIT, { A: [55, 195] }), p(SIT, { A: [172, 180] })], load: 'db', g: SEAT }, ohp: { k: [p(STAND, { A: [35, 172] }), p(STAND, { A: [172, 182] })], load: 'bar' }, kbpress: { k: [p(STAND, { A: [25, 175] }), p(STAND, { A: [172, 180] })], load: 'kb' },
  pike: { k: [{ h: [48, 56], t: 125, F: [26, 89], H: [84, 94], ft: 20 }, { h: [50, 60], t: 138, F: [26, 89], H: [84, 94], ft: 20 }] },
  rowm: { k: [p(SIT, { A: [80, 92], fr: 1 }), p(SIT, { A: [-40, 88], fr: 1 })], load: 'grip', g: [SEAT[0], SEAT[2]] },
  cablerow: { k: [{ h: [36, 80], t: 12, F: [76, 84], A: [70, 82], ft: 175 }, { h: [36, 80], t: -4, F: [76, 84], A: [-40, 82], ft: 175 }], cable: [117, 58], g: [['b', 24, 87, 48, 87], ['l', 80, 74, 80, 95]] },
  dbrow: { k: [{ h: [42, 57], t: 78, F: [38, 95], A: [0, 0], H2: [80, 77] }, { h: [42, 57], t: 78, F: [38, 95], A: [-75, 2], H2: [80, 77] }], load: 'db', g: [['b', 66, 80, 112, 80], ['l', 72, 82, 72, 95], ['l', 106, 82, 106, 95]] },
  csrow: { k: [{ h: [42, 70], t: 45, F: [28, 95], A: [0, 0], fr: 1 }, { h: [42, 70], t: 45, F: [28, 95], A: [-75, 5], fr: 1 }], load: 'db', g: [['l', 64, 66, 64, 95]] },
  bbrow: { k: [p(HINGE, { t: 58, A: [2, 2] }), p(HINGE, { t: 58, A: [-70, 8] })], load: 'bar' },
  superman: { k: [{ h: [52, 89], t: 90, L: [-90, -90], A: [90, 90], ft: -90 }, { h: [52, 89], t: 76, L: [-100, -104], A: [100, 100], ft: -90 }, { h: [52, 89], t: 76, L: [-100, -104], A: [-85, 95], ft: -90 }, { h: [52, 89], t: 76, L: [-100, -104], A: [100, 100], ft: -90 }] },
  ytraise: { k: [{ h: [52, 89], t: 88, L: [-90, -90], A: [84, 86], ft: -90 }, { h: [52, 89], t: 86, L: [-90, -90], A: [122, 122], ft: -90 }] },
  snowangel: { v: 'f', k: [p(FRONT, { A: [172, 172] }), p(FRONT, { A: [95, 95] }), p(FRONT, { A: [14, 14] }), p(FRONT, { A: [95, 95] })], note: 'From above, face down' },
  latpd: { v: 'f', k: lat, load: 'wide', cable: [60, 0], mid: 1 }, neutralpd: { k: [p(SIT, { A: [165, 172] }), p(SIT, { t: -8, A: [15, 160] })], cable: [54, 0], load: 'grip', g: [SEAT[0], SEAT[2]] },
  pullup: { v: 'f', k: hang, g: [['l', 30, 6, 90, 6]] }, assistpu: { v: 'f', k: hang, load: 'step', on: 'foot', g: [['l', 30, 6, 90, 6]] },
  stpd: { k: [p(STAND, { t: 14, A: [112, 112] }), p(STAND, { t: 10, A: [6, 6] })], cable: [112, 3] },
  splitsq: { k: [lunge([72, 95], [30, 91], [51, 58]), lunge([72, 95], [30, 91], [51, 76])], load: 'db' },
  bulg: { k: [lunge([70, 95], [22, 73], [54, 57], { ft2: -60 }), lunge([70, 95], [22, 73], [48, 74], { t: 12, ft2: -60 })], load: 'db', g: [['b', 6, 79, 30, 79], ['l', 12, 81, 12, 95], ['l', 26, 81, 26, 95]] },
  walklunge: { k: [lunge([50, 95], [50, 95], [50, 53.5], { ft2: 90 }), lunge([74, 95], [30, 91], [52, 75])] }, revlunge: { k: [lunge([62, 95], [62, 95], [62, 53.5], { ft2: 90 }), lunge([62, 95], [18, 91], [41, 75])] },
  legext: { k: [p(SIT, { L: [90, 0], A: [5, 20] }), p(SIT, { L: [90, 84], A: [5, 20] })], load: 'roll', on: 'foot', g: SEAT },
  legcurl: { k: [p(SIT, { L: [90, 82], A: [5, 20] }), p(SIT, { L: [90, -20], A: [5, 20] })], load: 'roll', on: 'foot', g: SEAT },
  wallsit: { k: [{ h: [35, 61], t: 0, F: [56, 95], A: [4, 8] }, { h: [35, 74], t: 0, F: [56, 95], A: [4, 8] }], hold: 1, g: [['b', 27, 14, 27, 95]] },
  bridge: { k: bridge }, slbridge: { k: [{ ...bridge[0], L2: [112, 112], ft2: 180 }, { ...bridge[1], L2: [122, 122], ft2: 180 }] },
  calfm: { k: [{ h: [40, 74], t: -45, F: [70, 46], A: [20, 60], ft: 230, bk: 1 }, { h: [40, 74], t: -45, F: [70, 46], A: [20, 60], ft: 155, bk: 1 }], load: 'sled', on: 'toe' },
  dbcalf: { k: [STAND, p(STAND, { h: [55, 47], F: [55, 88.5], ft: 35 })], load: 'db' }, bwcalf: { k: [p(STAND, { A: [70, 95], L2: [15, -70] }), p(STAND, { h: [55, 47], F: [55, 88.5], ft: 35, A: [65, 85], L2: [15, -70] })], g: [['l', 86, 10, 86, 95]] },
  hipthrust: { k: [{ h: [52, 83], t: -53, F: [84, 95], H: [55, 76], es: 1 }, { h: [58, 66], t: -88, F: [84, 95], H: [58, 59], es: 1 }], load: 'bar', on: 'hip', g: [['b', 16, 74, 34, 74], ['b', 16, 82, 34, 82], ['b', 16, 90, 34, 90]] },
  abductor: { v: 'f', k: [p(FRONT, { h: [60, 68], A: [15, 5], L: [8, 0], ls: 0.65 }), p(FRONT, { h: [60, 68], A: [15, 5], L: [58, 12], ls: 0.65 })], load: 'knee', on: 'knee', g: [['b', 46, 74, 74, 74]] },
  kickback: { k: [p(STAND, { t: 22, H: [92, 42], F2: [55, 95], L: [12, -8] }), p(STAND, { t: 28, H: [92, 42], F2: [55, 95], L: [-42, -46], ft: 45, ft2: 90 })], cable: [104, 90], on: 'foot', g: [['l', 94, 10, 94, 95]] },
  pecdeck: { v: 't', k: [p(TOP, { A: [100, 170] }), p(TOP, { A: [172, 200] })], load: 'grip' }, revdeck: { v: 't', k: [p(TOP, { A: [172, 190] }), p(TOP, { A: [92, 100] })], load: 'grip' },
  cablefly: { v: 't', k: [p(TOP, { A: [100, 125] }), p(TOP, { A: [165, 215] })], cable: [6, 92], both: 1 },
  dbfly: { v: 'f', k: [p(FRONT, { H: [7, 30] }), p(FRONT, { H: [38, 27] })], load: 'db', g: [['b', 60, 20, 60, 56]], note: 'From above, on a bench' },
  latraise: { v: 'f', k: [FRONT, p(FRONT, { A: [86, 90] })], load: 'db' }, cablelat: { v: 'f', k: [p(FRONT, { A: [-6, -12], A2: [25, -20] }), p(FRONT, { A: [86, 90], A2: [25, -20] })], cable: [8, 92], one: 1 },
  facepull: { v: 't', k: [p(TOP, { A: [172, 188] }), p(TOP, { A: [88, 165] })], cable: [60, 2], both: 2 },
  dbrear: { v: 'f', k: [p(FRONT, { h: [60, 54], tl: 0.45, A: [4, 4] }), p(FRONT, { h: [60, 54], tl: 0.45, A: [86, 80] })], load: 'db', note: 'Bent over, from the front' },
  dbcurl: { k: curl(), load: 'db' }, hammer: { k: curl(), load: 'db' }, cablecurl: { k: curl(), cable: [92, 92] },
  curlm: { k: [p(SIT, { A: [55, 60] }), p(SIT, { A: [55, 175] })], load: 'grip', g: [SEAT[0], SEAT[2], ['b', 50, 64, 64, 54]] },
  pushdown: { k: [p(STAND, { t: 6, A: [2, 115] }), p(STAND, { t: 6, A: [2, 6] })], cable: [76, 2] }, ohtri: { k: [p(STAND, { A: [178, 178] }), p(STAND, { A: [172, 312] })], load: 'db' },
  dipm: { k: [p(SIT, { A: [-55, 50] }), p(SIT, { A: [2, 6] })], load: 'flat', g: SEAT },
  plank: { k: [{ h: [50, 83.5], t: 79, F: [8, 88], A: [0, 90], ft: 0 }, { h: [50, 82.5], t: 80, F: [8, 88], A: [0, 90], ft: 0 }], hold: 1 },
  sideplank: { k: [{ h: [49.9, 90.5], t: 65, F: [8, 92], A: [0, 90], A2: [178, 178] }, { h: [50, 83.5], t: 79, F: [8, 92], A: [0, 90], A2: [178, 178] }], hold: 1 },
  deadbug: { k: (b => [b, { ...b, A: [250, 250], L2: [102, 100] }, b, { ...b, A2: [250, 250], L: [102, 100] }])({ h: [60, 88], t: -90, A: [180, 180], A2: [180, 180], L: [178, 92], L2: [178, 92], ft: 180 }) },
  birddog: { k: [QUAD, p(QUAD, { A: [104, 104], L2: [-96, -96] }), QUAD, p(QUAD, { A2: [104, 104], L: [-96, -96] })] },
  pallof: { v: 't', k: [p(TOP, { A: [150, 262] }), p(TOP, { A: [198, 198] })], cable: [2, 0], side: 1 },
  cablecrunch: { k: [{ h: [42, 72], t: 12, L: [0, -90], R: [120, 200], ft: -90 }, { h: [42, 72], t: 82, L: [0, -90], R: [120, 200], ft: -90 }], cable: [82, 0] },
  abm: { k: [p(SIT, { t: -6, R: [95, 215] }), p(SIT, { t: 42, R: [95, 215] })], load: 'grip', g: SEAT },
  hangknee: { k: [{ h: [55, 65], t: 0, A: [180, 180], L: [4, -80] }, { h: [55, 65], t: -8, H: [55, 6], L: [105, 20] }].map(x => p(x, { A: undefined, H: [55, 6] })), g: [['l', 38, 5, 72, 5]] },
};

const mix = (a, b, w) => typeof a === 'number' ? a + (b - a) * w : Array.isArray(a) ? a.map((x, i) => mix(x, b[i], w)) : a && typeof a === 'object' ? Object.fromEntries(Object.keys(a).filter(k => a[k] !== undefined).map(k => [k, mix(a[k], b[k] ?? a[k], w)])) : a;
const flip = l => l.map(([x, y]) => [120 - x, y]);
function joints(q, v) {
  if (v === 't') { const n = chain([q.h[0] + 11, q.h[1]], q.A, UA + 3, FA + 3); return { arm: n, arm2: flip(n), head: q.h, sh: q.h, hip: q.h, torso: [[q.h[0] - 11, q.h[1]], [q.h[0] + 11, q.h[1]]] }; }
  if (v === 'f') {
    const [x, y] = q.h, up = TO * (q.tl || 1), s = [x + 9, y - up], ls = q.ls || 1;
    const arm = q.H ? reach(s, [60 + q.H[0], q.H[1]], UA, FA, q.H[1] < s[1] ? -1 : 1) : chain(s, q.A, UA, FA), leg = chain([x + 5, y], q.L, TH * ls, SH);
    const foot = [leg[2], [leg[2][0] + 4, leg[2][1] + 1]];
    return { arm, arm2: q.A2 ? flip(chain(s, q.A2, UA, FA)) : flip(arm), leg, leg2: flip(leg), foot, foot2: flip(foot), head: [x, y - up - (q.tl ? 1 : 12)], sh: [x, y - up], hip: q.h, torso: [[x - 9, y - up], [x + 9, y - up], [x + 5, y], [x - 5, y], [x - 9, y - up]] };
  }
  const s = [q.h[0] + Math.sin(rad(q.t)) * TO, q.h[1] - Math.cos(rad(q.t)) * TO], ang = q.R && q.R.map(a => a - q.t);
  const arm = q.H ? reach(s, q.H, UA, FA, q.es || -1) : chain(s, ang || q.A, UA, FA), leg = q.L ? chain(q.h, q.L, TH, SH) : reach(q.h, q.F, TH, SH, 1);
  const arm2 = q.H2 ? reach(s, q.H2, UA, FA, 1) : q.A2 ? chain(s, q.A2, UA, FA) : arm, leg2 = q.L2 ? chain(q.h, q.L2, TH, SH) : q.F2 ? reach(q.h, q.F2, TH, SH, 1) : leg;
  const u = [Math.sin(rad(q.t)), -Math.cos(rad(q.t))], off = (n) => [s, q.h].map(([x, y]) => [x - u[1] * n, y + u[0] * n]);
  return { arm, arm2, leg, leg2, foot: [leg[2], go(leg[2], q.ft ?? 90, 7)], foot2: [leg2[2], go(leg2[2], q.ft2 ?? q.ft ?? 90, 7)], head: q.hd === undefined ? [s[0] + u[0] * 11, s[1] + u[1] * 11] : go(s, 180 - q.hd, 11), sh: s, hip: q.h, torso: [s, q.h], u, back: q.bk && off(-9), front: q.fr && off(9) };
}
const n1 = v => Math.round(v * 10) / 10, line = l => 'M' + l.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L');
const seg = (c, x, y) => line([[c[0] - x, c[1] - y], [c[0] + x, c[1] + y]]);
const ring = ([x, y], r) => `M${n1(x - r)} ${n1(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

// Every moving part of one frame, back to front, as [class, path].
function parts(d, q) {
  const j = joints(q, d.v), out = [], hand = j.arm[2], hand2 = j.arm2[2], mir = !!d.v, on = d.on;
  const ends = on === 'foot' ? (mir ? [j.leg[2], j.leg2[2]] : [j.leg[2]]) : on === 'toe' ? [j.foot[1]] : on === 'knee' ? [j.leg[1], j.leg2[1]] : on === 'hip' ? [[j.hip[0] + 1, j.hip[1] - 9]] : on === 'back' ? [[j.sh[0] - 5, j.sh[1] - 1]] : on === 'front' ? [[j.sh[0] + 7, j.sh[1] - 1]] : mir && !d.one ? [hand, hand2] : [hand];
  if (j.leg) { out.push(['far', line(j.leg2)], ['far ft', line(j.foot2)]); }
  out.push(['far', line(j.arm2)]);
  if (d.cable) {
    const c = d.cable;
    if (d.mid) out.push(['cab', line([c, [60, hand[1]]])]);
    else if (d.both === 1) out.push(['cab', line([c, hand2])], ['cab', line([[120 - c[0], c[1]], hand])]);
    else if (d.both === 2) out.push(['cab', line([c, hand])], ['cab', line([c, hand2])]);
    else if (d.side) out.push(['cab', line([[c[0], hand[1]], [60, hand[1]]])]);
    else out.push(['cab', line([c, ends[0]])]);
  }
  if (j.back) out.push(['pad', line(j.back)]); if (j.front) out.push(['pad', line(j.front)]);
  out.push([d.v === 'f' ? 'body tf' : 'body', line(j.torso)]);
  if (j.leg) out.push([mir ? 'far' : 'near', line(j.leg)], [mir ? 'far ft' : 'near ft', line(j.foot)]);
  const arm = ['near', line(j.arm)];
  if (mir) out.push(['near', line(j.arm2)]);
  out.push(['hd', ring(j.head, 6)]);
  const draw = { db: c => ['ld', seg(c, 4.5, 0)], kb: c => ['lk', ring([c[0], c[1] + 5], 4)], bar: c => ['pl', ring(c, 8.5)], grip: c => ['ld', seg(c, 0, 5)], flat: c => ['ld', seg(c, 5, 0)], roll: c => ['lk', ring([c[0] + 1, c[1] - 1], 4)], knee: c => ['ld', seg(c, 0, 5)], step: c => ['ld', seg([60, c[1] + 4], 14, 0)], wide: c => ['ld', line([hand2, hand])], sled: c => ['ld', seg([c[0] + 3, c[1] - 3], 9, 11)] }[d.load];
  const load = draw ? (['wide', 'step'].includes(d.load) ? [ends[0]] : ends).map(draw) : [];
  if (d.load === 'bar') out.push(...load, arm); else out.push(arm, ...load);
  return out;
}

const poses = id => D[id].k.map(q => ({ ft: 90, ft2: q.ft ?? 90, ...q }));
// The drawing at a point in time, easing in and out of each pose.
const STEP = 1.3;
function at(id, t) {
  const k = poses(id), x = (t / STEP) % k.length, i = Math.floor(x);
  return parts(D[id], mix(k[i], k[(i + 1) % k.length], (1 - Math.cos(Math.PI * (x - i))) / 2));
}
export function frames(id, steps = 8) {
  const n = D[id].k.length * steps;
  return Array.from({ length: n + 1 }, (_, i) => at(id, (i % n) / steps * STEP));
}
// Drawn frame by frame here because browsers don't reliably run SVG's own animation inside <details>.
// Time is kept per exercise, so redrawing the screen doesn't restart the movement.
const clock = new Map(), off = new Set(); let raf = 0, last = 0;
function tick(now) {
  const list = document.querySelectorAll('.demo[data-v]'); raf = list.length ? requestAnimationFrame(tick) : 0;
  const dt = now - last; if (dt < 30) return; last = now;
  for (const el of list) {
    const id = el.dataset.v; if (off.has(id) || el.closest('details:not([open])')) continue;
    const t = (clock.get(id) || 0) + Math.min(dt, 100) / 1000; clock.set(id, t);
    const p = el.querySelectorAll('.mv path'); at(id, t).forEach(([, d], i) => p[i].setAttribute('d', d));
  }
}
export const play = () => { if (!raf && document.querySelector('.demo[data-v]')) raf = requestAnimationFrame(tick); };
export const pause = id => { if (!off.delete(id)) off.add(id); };
// still: one picture, with the end position solid and the start position faint, for people who turn motion off.
export function demo(id, name, still = false) {
  const d = D[id]; if (!d) return '';
  const f = frames(id), fixed = (d.g || []).map(([k, a, b, c, e]) => `<path class="${k === 'b' ? 'pad' : 'cab'}" d="M${a} ${b}L${c} ${e}"/>`).join('') + (d.v ? '' : '<path class="cab" d="M0 97.500H120"/>');
  const body = still ? `<g opacity=".28">${f[0].map(([c, p]) => `<path class="${c}" d="${p}"/>`).join('')}</g>${f[8].map(([c, p]) => `<path class="${c}" d="${p}"/>`).join('')}`
    : at(id, clock.get(id) || 0).map(([c, p]) => `<path class="${c}" d="${p}"/>`).join('');
  // Crop to the movement, leaving room for thick strokes, so floor exercises aren't mostly empty space.
  const ys = [...f.flat().map(x => x[1]), ...(d.g || []).map(g => `M0 ${g[2]}L0 ${g[4]}`)].flatMap(s => [...s.matchAll(/[ML]-?[\d.]+ (-?[\d.]+)/g)].map(m => +m[1]));
  const top = Math.min(40, Math.min(...ys) - 9), end = d.v ? Math.max(...ys) + 5 : 100;
  const label = d.note || (d.v === 't' ? 'From above' : '');
  return `<button class="demo" data-a="pause" ${still ? 'disabled' : `data-v="${id}"`} aria-label="${name}, moving demonstration${label ? ', ' + label.toLowerCase() : ''}. Tap to pause or play"><svg viewBox="0 ${n1(top)} 120 ${n1(end - top)}" aria-hidden="true">${fixed}<g class="mv">${body}</g></svg>${label ? `<small class="g">${label}</small>` : ''}</button>`;
}
export const ids = Object.keys(D);
