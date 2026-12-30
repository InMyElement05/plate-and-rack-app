// Small drawings. Flat fills plus one ink outline that follows light and dark mode.
const o = 'stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';
const pic = {
flame:`<path d="M21 4c1 6 9 9 10 18 .6 8-5 14-11 14S8.500 31 9 23c.3-4 2.500-6.500 4.500-9 .7 2.500 1.600 3.800 3 4.500C16 13 17.500 8 21 4z" fill="#f07a2b" ${o}/><path d="M20.500 20c.6 3.500 4.500 5 4.500 9.200 0 3.200-2.300 5.300-5 5.300s-5-2-5-5c0-4 4-5.500 5.500-9.500z" fill="#ffd15c"/>`,
egg:`<path d="M8 21c-3-6 1-12 8-12 4 0 5-3 10-2 6 1 8 7 6 12-1 4 1 7-3 10-4 4-8 1-12 2-5 0-7-5-9-10z" fill="#fff" ${o}/><circle cx="20" cy="19" r="6" fill="#f5b21c"/><path d="M17 17c.6-1.500 2-2 3-2" stroke="#fff" stroke-width="1.600" fill="none" stroke-linecap="round"/>`,
sand:`<path d="M5 25h30v4c0 2-1 3-3 3H8c-2 0-3-1-3-3z" fill="#dc9d55" ${o}/><path d="M4 22c3 0 3 3 6 3s3-3 6-3 3 3 6 3 3-3 6-3 3 3 8 1" fill="none" stroke="#5a9a3c" stroke-width="3.400" stroke-linecap="round"/><path d="M6 19h28" stroke="#d9442b" stroke-width="3.600" stroke-linecap="round"/><path d="M5 16C5 9 12 7 20 7s15 2 15 9z" fill="#dc9d55" ${o}/><path d="M14 11l2 .6M21 10.500l2 .4M27 12.500l1.500.5" stroke="#fff" stroke-width="1.600" stroke-linecap="round"/>`,
bowl:`<path d="M10 19c1-5 5-6 8-4 2-4 9-4 11 4z" fill="#f28a6b" ${o}/><path d="M22 18c0-4 3-6 7-6 0 4-2 6-4 6z" fill="#5a9a3c" ${o}/><path d="M5 19h30c0 8-5 13-11 13h-8C10 32 5 27 5 19z" fill="#3f6fb5" ${o}/>`,
apple:`<path d="M20 14c-4-3-11-1-11 7 0 6 4 12 8 12 1.500 0 2-.8 3-.8s1.500.8 3 .8c4 0 8-6 8-12 0-8-7-10-11-7z" fill="#d9442b" ${o}/><path d="M20 14c0-3 1-6 3-8" fill="none" ${o}/><path d="M23 10c1-3 4-4 7-3 0 3-4 5-7 3z" fill="#5a9a3c" ${o}/>`,
scan:`<path d="M5 13V7h6M29 7h6v6M35 27v6h-6M11 33H5v-6" fill="none" ${o}/><path d="M12 13v14M16 13v14M24 13v14M28 13v14" fill="none" stroke="var(--ink)" stroke-width="2"/><path d="M4 20h32" stroke="#d9442b" stroke-width="2"/>`,
db:`<path d="M12 18h16v4H12z" fill="#b9bec5" ${o}/><rect x="8" y="10" width="6" height="20" rx="1.500" fill="#3f6fb5" ${o}/><rect x="26" y="10" width="6" height="20" rx="1.500" fill="#3f6fb5" ${o}/><rect x="4" y="14" width="4" height="12" rx="1" fill="#3f6fb5" ${o}/><rect x="32" y="14" width="4" height="12" rx="1" fill="#3f6fb5" ${o}/>`,
shoe:`<path d="M5 14c3 2 6 1 8-2l9 8c3 2 9 2 12 5 1 1 1 3 1 4H5c-1-5-1-10 0-15z" fill="#f28a6b" ${o}/><path d="M4 29h32v3H6c-1 0-2-1-2-3z" fill="#fff" ${o}/><path d="M16 18l3-2M19 21l3-2" ${o}/>`,
scale:`<rect x="5" y="7" width="30" height="27" rx="4" fill="#9cc3b0" ${o}/><path d="M12 19a8 8 0 0116 0z" fill="#fff" ${o}/><path d="M20 19l3-5" stroke="#d9442b" stroke-width="1.800" stroke-linecap="round"/>`,
cam:`<path d="M5 13h7l3-5h10l3 5h7v19H5z" fill="#f5b21c" ${o}/><circle cx="20" cy="22" r="6.500" fill="#fff" ${o}/><circle cx="20" cy="22" r="2.600" fill="#141414"/>`
};
export const drawing = k => `<svg class="pic" viewBox="0 0 40 40" aria-hidden="true">${pic[k]}</svg>`;

// Body figure. Each movement pattern lights up its main muscles, on the side of the body where they are.
const FRONT = { chest: ['M39 26v18c-8 3-16 0-17-7-1-6 5-11 12-11z', 'M41 26v18c8 3 16 0 17-7 1-6-5-11-12-11z'], core: ['M25 48h30l-3 20 4 8H24l4-8z'], quad: ['M24 78h15l-1 23H27z', 'M56 78H41l1 23h11z'], shin: ['M28 103h10l-1 21h-6z', 'M52 103H42l1 21h6z'] };
const BACK = { back: ['M39 26v29l-11-5c-5-4-7-11-6-15 1-6 6-9 12-9z', 'M41 26v29l11-5c5-4 7-11 6-15-1-6-6-9-12-9z'], low: ['M28 53l11 5v10H27z', 'M52 53l-11 5v10h12z'], glute: ['M26 70h13v13H23z', 'M54 70H41v13h16z'], ham: ['M24 85h15l-1 17H27z', 'M56 85H41l1 17h11z'], calf: ['M27 104h11l-1 20h-6z', 'M53 104H42l1 20h6z'] };
const BOTH = { sh: ['M20 28c-7 1-9 6-9 13l8 1c1-5 2-9 4-12z', 'M60 28c7 1 9 6 9 13l-8 1c-1-5-2-9-4-12z'], arm: ['M11 43l8 1-3 17-7-1z', 'M69 43l-8 1 3 17 7-1z'], fore: ['M9 62l7 1-3 15-5-1z', 'M71 62l-7 1 3 15 5-1z'] };
const WORKS = { squat: ['f', 'quad'], lunge: ['f', 'quad'], quad: ['f', 'quad'], hpush: ['f', 'chest', 'sh'], fly: ['f', 'chest'], vpush: ['f', 'sh'], side: ['f', 'sh'], bi: ['f', 'arm'], core: ['f', 'core'],
  hinge: ['b', 'ham', 'glute'], ham: ['b', 'ham'], glute: ['b', 'glute'], calf: ['b', 'calf'], hpull: ['b', 'back'], vpull: ['b', 'back'], rear: ['b', 'sh'], tri: ['b', 'arm'] };
export function figure(pattern, muscles = '') {
  const w = WORKS[pattern]; if (!w) return '';
  const [side, ...hot] = w, parts = { ...(side === 'b' ? BACK : FRONT), ...BOTH };
  return `<svg class="fig" viewBox="0 0 80 126" role="img" aria-label="${side === 'b' ? 'Back' : 'Front'} view. Works: ${muscles}"><g fill="var(--fig)"><circle cx="40" cy="11" r="9"/><path d="M35 19h10v6H35z"/></g>${Object.entries(parts).map(([k, d]) => d.map(p => `<path d="${p}" fill="var(--${hot.includes(k) ? 'red' : 'fig'})"/>`).join('')).join('')}</svg>`;
}
