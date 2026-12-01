// PERSPECTIVE — original procedural pixel art.
// Everything is drawn in code at a 16px tile scale, then outlined with a shared ink
// colour so sprites, buildings and props read as one coherent set.

export const T = 16; // tile size in world pixels

export const PAL = {
  ink: '#2a2230', inkSoft: '#4a3d4f',
  g0: '#4a7339', g1: '#5a8641', g2: '#6a984b', g3: '#82ad59', g4: '#a3c86c',
  p0: '#a98a60', p1: '#cbb185', p2: '#dcc69c', p3: '#ecdcb8',
  w0: '#36627f', w1: '#4a85a3', w2: '#76b1c6', w3: '#c3e4e6',
  k0: '#4f3326', k1: '#74492f', k2: '#99663f', k3: '#bf8f5e', k4: '#dcb27d',
  s0: '#625d68', s1: '#86808a', s2: '#aaa4a6', s3: '#cfc8c0', s4: '#e6e0d6',
  c0: '#c4aa84', c1: '#dcc7a0', c2: '#ecdcba', c3: '#f8eedb',
  red: '#b5523b', redD: '#8a3a2b', redL: '#d4795a',
  slate: '#4b6383', slateD: '#384b66', slateL: '#6c86a6',
  teal: '#3e7c78', tealD: '#2d5d5a', tealL: '#5d9e95',
  moss: '#6e8240', mossD: '#526230', mossL: '#91a55a',
  plum: '#7b4a63', plumD: '#5c3549', plumL: '#9c6a83',
  mustard: '#c8923a', mustardD: '#9b6e27', mustardL: '#e0b45e',
  rose: '#c76f73', roseD: '#9d5056', roseL: '#e09394',
  brick: '#a85b44', brickD: '#844533', brickL: '#c07657',
  copper: '#5f9a83', copperD: '#477a66', copperL: '#86bba3',
  glow: '#ffd98a', glowD: '#f0b85a', cream: '#fbf3df', white: '#fffaf0',
  f1: '#e8706a', f2: '#f2c14e', f3: '#f4efe4', f4: '#6aa6d8', f5: '#e58fb0',
};

export const ROOF_STYLES = {
  red: [PAL.redD, PAL.red, PAL.redL], slate: [PAL.slateD, PAL.slate, PAL.slateL],
  teal: [PAL.tealD, PAL.teal, PAL.tealL], moss: [PAL.mossD, PAL.moss, PAL.mossL],
  plum: [PAL.plumD, PAL.plum, PAL.plumL], mustard: [PAL.mustardD, PAL.mustard, PAL.mustardL],
  rose: [PAL.roseD, PAL.rose, PAL.roseL], copper: [PAL.copperD, PAL.copper, PAL.copperL],
};

// ---------------------------------------------------------------- helpers
export function rng(seed) {
  let a = (typeof seed === 'string' ? hash(seed) : seed) >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return c; }
const P = (x, X, Y, W = 1, H = 1, col) => { x.fillStyle = col; x.fillRect(X | 0, Y | 0, W | 0, H | 0); };
export const px = P;

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (amt < 0) { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt * 0.85; } else { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt * 0.9; }
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
export { shade };

// Adds a 1px ink outline around every opaque region (outside only).
export function outline(c, col = PAL.ink) {
  const x = c.getContext('2d'); const { width: w, height: h } = c;
  const d = x.getImageData(0, 0, w, h); const a = d.data; const out = new Uint8ClampedArray(a);
  const n = parseInt(col.slice(1), 16); const R = n >> 16, G = (n >> 8) & 255, B = n & 255;
  for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) {
    const i = (y * w + X) * 4; if (a[i + 3] > 40) continue;
    const nb = (X > 0 && a[i - 1] > 40) || (X < w - 1 && a[i + 7] > 40) || (y > 0 && a[i - w * 4 + 3] > 40) || (y < h - 1 && a[i + w * 4 + 3] > 40);
    if (nb) { out[i] = R; out[i + 1] = G; out[i + 2] = B; out[i + 3] = 255; }
  }
  d.data.set(out); x.putImageData(d, 0, 0); return c;
}

function circle(x, cx, cy, r, col) { for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y + r * 0.6)); P(x, cx - w, cy + y, w * 2 + 1, 1, col); } }

// ------------------------------------------------------------- characters
const SKINS = ['#f2d0b1', '#e7b891', '#d29b70', '#b0774d', '#8a5638', '#efc6a2'];
const HAIRS = ['#2b2026', '#4a2f24', '#6b4226', '#9a5f2e', '#d4ab63', '#8f8a8c', '#b85a3c', '#26324a', '#e8e1d4'];
const SHIRT_SETS = {
  warm: ['#c86a4f', '#d99a4a', '#b8574a', '#e0b45e', '#9c6a83'],
  cool: ['#4b6383', '#3e7c78', '#5f86a8', '#6a7f9c', '#46617a'],
  earth: ['#6e8240', '#8a6a3c', '#7d5236', '#5c7a52', '#a0794e'],
  bright: ['#e8706a', '#4f9bd0', '#f2c14e', '#5fae8a', '#e58fb0'],
  muted: ['#8f8a8c', '#a69a8a', '#7a8590', '#9a8c94', '#7f8a74'],
};
const PANTS = ['#3a3f52', '#4f3a33', '#2f3a3a', '#5b5468', '#6b5a48', '#2f2d3a'];
const HAIR_STYLES = ['short', 'long', 'bun', 'curly', 'ponytail', 'bob', 'bald', 'spiky'];

export function lookFromSeed(seed, opts = {}) {
  const r = rng(seed);
  const pick = a => a[Math.floor(r() * a.length)];
  const set = SHIRT_SETS[opts.palette] || SHIRT_SETS[pick(Object.keys(SHIRT_SETS))];
  return {
    skin: opts.skin || pick(SKINS), hair: opts.hair || pick(HAIRS),
    style: opts.style || pick(HAIR_STYLES.filter(s => s !== 'bald' || r() < 0.3)),
    shirt: opts.shirt || pick(set), pants: opts.pants || pick(PANTS),
    acc: opts.acc || (r() < 0.25 ? 'glasses' : r() < 0.12 ? 'hat' : r() < 0.1 ? 'scarf' : r() < 0.08 ? 'headphones' : 'none'),
    accent: opts.accent || pick(['#f2c14e', '#e8706a', '#f4efe4', '#6aa6d8', '#5fae8a']),
  };
}

// 16x24 sprite. dir: 0 down, 1 left, 2 right, 3 up. f: 0..3 (0/2 stand, 1/3 step)
function drawChar(L, dir, f, pose) {
  const c = canvas(16, 24); const x = c.getContext('2d');
  const skin = L.skin, skinD = shade(L.skin, -0.16), hair = L.hair, hairD = shade(L.hair, -0.25), hairL = shade(L.hair, 0.18);
  const shirt = L.shirt, shirtD = shade(L.shirt, -0.22), shirtL = shade(L.shirt, 0.15), pants = L.pants, pantsD = shade(L.pants, -0.25);
  const shoe = '#2f2630';
  const step = f === 1 ? 1 : f === 3 ? -1 : 0; const bob = step !== 0 ? -1 : 0;
  const by = 1 + bob; // body offset
  const side = dir === 1 || dir === 2; const flip = dir === 2;

  // legs
  if (!side) {
    const lL = step > 0 ? 1 : 0, rL = step < 0 ? 1 : 0;
    P(x, 5, 17 + by, 3, 3 + lL - rL * 0 , pants); P(x, 8, 17 + by, 3, 3 + rL, pants);
    P(x, 7, 17 + by, 1, 3, pantsD);
    P(x, 5, 20 + by + lL, 3, 1, shoe); P(x, 8, 20 + by + rL, 3, 1, shoe);
  } else {
    const a = step, fx = flip ? -1 : 1;
    P(x, 6 + a * fx, 17 + by, 3, 3, pantsD); P(x, 7 - a * fx, 17 + by, 3, 3, pants);
    P(x, 6 + a * fx, 20 + by, 3, 1, shoe); P(x, 7 - a * fx, 20 + by, 3, 1, shoe);
  }
  // torso
  P(x, 4, 11 + by, 8, 7, shirt); P(x, 4, 16 + by, 8, 1, shirtD); P(x, 5, 11 + by, 6, 1, shirtL);
  if (pose === 'carry') { // arms up holding something
    P(x, 3, 9 + by, 2, 4, shirt); P(x, 11, 9 + by, 2, 4, shirt); P(x, 3, 8 + by, 2, 1, skin); P(x, 11, 8 + by, 2, 1, skin);
  } else if (pose === 'cross') { // arms crossed (cautious)
    P(x, 4, 13 + by, 8, 2, shirtD); P(x, 5, 13 + by, 2, 1, skin); P(x, 9, 14 + by, 2, 1, skin);
  } else if (!side) {
    const sw = step;
    P(x, 3, 12 + by + (sw > 0 ? 1 : 0), 1, 4, shirtD); P(x, 12, 12 + by + (sw < 0 ? 1 : 0), 1, 4, shirtD);
    P(x, 3, 16 + by + (sw > 0 ? 1 : 0), 1, 1, skin); P(x, 12, 16 + by + (sw < 0 ? 1 : 0), 1, 1, skin);
  } else {
    const ax = flip ? 6 : 8; const sw = step * (flip ? -1 : 1);
    P(x, ax + sw, 12 + by, 2, 4, shirtD); P(x, ax + sw, 16 + by, 2, 1, skin);
  }
  if (L.acc === 'scarf') { P(x, 4, 11 + by, 8, 2, L.accent); P(x, flip ? 5 : 9, 13 + by, 2, 2, L.accent); }

  // head
  const hy = 2 + by;
  P(x, 4, hy + 1, 8, 7, skin); P(x, 5, hy, 6, 1, skin); P(x, 5, hy + 8, 6, 1, skin);
  if (!side) P(x, 11, hy + 1, 1, 7, skinD); else P(x, flip ? 4 : 11, hy + 1, 1, 7, skinD);
  // hair
  const st = L.style;
  if (st !== 'bald') {
    P(x, 4, hy - 1, 8, 3, hair); P(x, 5, hy - 2, 6, 1, hair); P(x, 3, hy, 1, 4, hair); P(x, 12, hy, 1, 4, hair);
    P(x, 6, hy - 1, 3, 1, hairL);
    if (dir === 3) { P(x, 3, hy, 10, 8, hair); P(x, 4, hy + 6, 8, 2, hairD); }
    if (side) { const bx = flip ? 10 : 3; P(x, bx, hy, 3, 7, hair); }
    if (st === 'long') { P(x, 3, hy + 3, 2, 8, hair); P(x, 11, hy + 3, 2, 8, hair); if (dir === 3) P(x, 3, hy + 3, 10, 9, hair); }
    if (st === 'bob') { P(x, 3, hy + 3, 2, 4, hair); P(x, 11, hy + 3, 2, 4, hair); }
    if (st === 'bun') { P(x, 6, hy - 4, 4, 3, hair); P(x, 7, hy - 4, 2, 1, hairL); }
    if (st === 'ponytail') { const tx = side ? (flip ? 2 : 12) : 12; P(x, tx, hy + 2, 2, 6, hair); if (dir === 3) P(x, 7, hy + 7, 2, 4, hairD); }
    if (st === 'curly') { P(x, 3, hy - 1, 10, 3, hair); for (let i = 0; i < 5; i++) P(x, 3 + i * 2, hy - 2, 1, 1, hairL); P(x, 2, hy + 1, 2, 4, hair); P(x, 12, hy + 1, 2, 4, hair); }
    if (st === 'spiky') { for (let i = 0; i < 4; i++) P(x, 4 + i * 2, hy - 3, 1, 2, hair); }
    if (dir === 0 && st !== 'spiky') P(x, 4, hy + 2, 3, 1, hair); // fringe
  }
  // face
  if (dir === 0) {
    P(x, 6, hy + 4, 1, 2, PAL.ink); P(x, 9, hy + 4, 1, 2, PAL.ink);
    P(x, 5, hy + 6, 1, 1, '#e79a8a'); P(x, 10, hy + 6, 1, 1, '#e79a8a');
    if (L.acc === 'glasses') { P(x, 5, hy + 4, 3, 1, PAL.ink); P(x, 8, hy + 4, 3, 1, PAL.ink); }
  } else if (side) {
    const ex = flip ? 9 : 6; P(x, ex, hy + 4, 1, 2, PAL.ink);
    if (L.acc === 'glasses') P(x, flip ? 8 : 5, hy + 4, 3, 1, PAL.ink);
  }
  if (L.acc === 'hat') { P(x, 3, hy - 2, 10, 2, L.accent); P(x, 4, hy - 4, 8, 2, shade(L.accent, -0.15)); }
  if (L.acc === 'headphones') { P(x, 3, hy - 2, 10, 1, '#2f2d3a'); P(x, 2, hy + 3, 2, 3, '#2f2d3a'); P(x, 12, hy + 3, 2, 3, '#2f2d3a'); }
  return outline(c);
}

const charCache = new Map();
export function charFrames(L) {
  const key = JSON.stringify(L);
  if (charCache.has(key)) return charCache.get(key);
  const fr = { walk: [], carry: [], cross: [] };
  for (let d = 0; d < 4; d++) { fr.walk[d] = [0, 1, 2, 3].map(f => drawChar(L, d, f)); fr.carry[d] = [0, 1, 2, 3].map(f => drawChar(L, d, f, 'carry')); }
  fr.cross[0] = [drawChar(L, 0, 0, 'cross')];
  charCache.set(key, fr); return fr;
}

// --------------------------------------------------------------- portraits
// 48x48 bust with expressions. mood: neutral curious confused confident skeptical worried delighted indifferent frustrated
export function portrait(L, mood = 'neutral', blink = false) {
  const c = canvas(48, 48); const x = c.getContext('2d');
  const skin = L.skin, skinD = shade(skin, -0.14), skinDD = shade(skin, -0.28), hair = L.hair, hairD = shade(hair, -0.3), hairL = shade(hair, 0.2);
  const shirt = L.shirt, shirtD = shade(shirt, -0.22), shirtL = shade(shirt, 0.14);
  const st = L.style;
  // back hair
  if (st === 'long') { P(x, 9, 14, 30, 28, hairD); }
  if (st === 'bob') { P(x, 10, 14, 28, 18, hairD); }
  if (st === 'ponytail') { P(x, 34, 16, 6, 18, hairD); P(x, 35, 16, 3, 18, hair); }
  // shoulders
  P(x, 6, 40, 36, 8, shirt); P(x, 9, 37, 30, 4, shirt); P(x, 9, 37, 30, 1, shirtL); P(x, 6, 46, 36, 2, shirtD);
  P(x, 19, 37, 10, 3, skinD); // neck shadow
  P(x, 20, 33, 8, 5, skin); P(x, 20, 33, 8, 2, skinD);
  // collar
  P(x, 17, 37, 4, 4, shirtL); P(x, 27, 37, 4, 4, shirtL);
  if (L.acc === 'scarf') { P(x, 13, 35, 22, 6, L.accent); P(x, 13, 40, 22, 1, shade(L.accent, -0.2)); }
  // head
  P(x, 13, 10, 22, 22, skin); P(x, 14, 9, 20, 1, skin); P(x, 15, 32, 18, 2, skin); P(x, 12, 12, 1, 17, skin); P(x, 35, 12, 1, 17, skin);
  P(x, 33, 12, 3, 18, skinD); P(x, 16, 32, 16, 2, skinD); P(x, 18, 34, 12, 1, skinD);
  P(x, 10, 19, 3, 6, skin); P(x, 35, 19, 3, 6, skinD); P(x, 11, 21, 1, 2, skinDD); P(x, 36, 21, 1, 2, skinDD); // ears
  // hair front
  if (st !== 'bald') {
    P(x, 12, 6, 24, 7, hair); P(x, 14, 4, 20, 2, hair); P(x, 11, 9, 3, 10, hair); P(x, 34, 9, 3, 10, hair);
    P(x, 16, 5, 9, 2, hairL); P(x, 14, 12, 8, 3, hair); P(x, 22, 12, 6, 2, hair);
    if (st === 'bun') { P(x, 18, 0, 12, 6, hair); P(x, 20, 1, 5, 2, hairL); }
    if (st === 'curly') { for (let i = 0; i < 7; i++) circle(x, 12 + i * 4, 6 + (i % 2), 2, i % 2 ? hairL : hair); P(x, 9, 9, 4, 14, hair); P(x, 35, 9, 4, 14, hair); }
    if (st === 'spiky') { for (let i = 0; i < 6; i++) P(x, 13 + i * 4, 1 + (i % 2) * 2, 3, 5, hair); }
    if (st === 'long' || st === 'bob') { P(x, 11, 12, 3, 16, hair); P(x, 34, 12, 3, 16, hair); }
  } else { P(x, 14, 9, 20, 2, skinD); }
  // face
  const m = mood;
  const eyeY = 20;
  const brow = (lx, ly, rx, ry, l2 = ly, r2 = ry) => { P(x, 16, ly, 3, 1, hairD); P(x, 19, l2, 2, 1, hairD); P(x, 27, r2, 2, 1, hairD); P(x, 29, ry, 3, 1, hairD); };
  const eyes = (h = 3, w = 2) => {
    if (blink) { P(x, 17, eyeY + 1, 3, 1, PAL.ink); P(x, 28, eyeY + 1, 3, 1, PAL.ink); return; }
    P(x, 17, eyeY, w + 1, h, PAL.ink); P(x, 28, eyeY, w + 1, h, PAL.ink);
    P(x, 17, eyeY, 1, 1, '#fff'); P(x, 28, eyeY, 1, 1, '#fff');
  };
  switch (m) {
    case 'delighted':
      brow(0, 16, 0, 16); P(x, 17, eyeY + 1, 3, 1, PAL.ink); P(x, 16, eyeY + 2, 1, 1, PAL.ink); P(x, 20, eyeY + 2, 1, 1, PAL.ink);
      P(x, 28, eyeY + 1, 3, 1, PAL.ink); P(x, 27, eyeY + 2, 1, 1, PAL.ink); P(x, 31, eyeY + 2, 1, 1, PAL.ink);
      P(x, 20, 28, 8, 1, PAL.ink); P(x, 21, 29, 6, 2, '#9c3d3d'); P(x, 22, 30, 4, 1, '#e07a7a'); P(x, 19, 27, 1, 1, PAL.ink); P(x, 28, 27, 1, 1, PAL.ink);
      break;
    case 'curious': P(x, 16, 15, 4, 1, hairD); P(x, 28, 16, 4, 1, hairD); eyes(4, 2); P(x, 22, 28, 3, 2, PAL.ink); break;
    case 'confused': P(x, 16, 15, 4, 1, hairD); P(x, 28, 17, 4, 1, hairD); P(x, 31, 16, 1, 1, hairD); eyes(3, 2);
      P(x, 20, 29, 2, 1, PAL.ink); P(x, 22, 28, 2, 1, PAL.ink); P(x, 24, 29, 2, 1, PAL.ink); P(x, 26, 28, 1, 1, PAL.ink); break;
    case 'confident': P(x, 16, 17, 4, 1, hairD); P(x, 28, 17, 4, 1, hairD); P(x, 19, 16, 1, 1, hairD); P(x, 28, 16, 1, 1, hairD);
      if (!blink) { P(x, 17, eyeY + 1, 3, 2, PAL.ink); P(x, 28, eyeY + 1, 3, 2, PAL.ink); } else eyes();
      P(x, 20, 28, 7, 1, PAL.ink); P(x, 27, 27, 1, 1, PAL.ink); break;
    case 'skeptical': P(x, 16, 16, 4, 1, hairD); P(x, 28, 18, 4, 1, hairD); P(x, 31, 17, 1, 1, hairD);
      P(x, 17, eyeY + 1, 3, 2, PAL.ink); P(x, 28, eyeY + 1, 3, 1, PAL.ink); P(x, 21, 29, 6, 1, PAL.ink); P(x, 27, 28, 1, 1, PAL.ink); break;
    case 'worried': P(x, 16, 17, 2, 1, hairD); P(x, 18, 16, 2, 1, hairD); P(x, 28, 16, 2, 1, hairD); P(x, 30, 17, 2, 1, hairD); eyes(3, 2);
      P(x, 21, 29, 6, 1, PAL.ink); P(x, 20, 30, 1, 1, PAL.ink); P(x, 27, 30, 1, 1, PAL.ink);
      P(x, 36, 12, 2, 3, '#9fd3ea'); P(x, 36, 15, 2, 1, '#cdeaf5'); break;
    case 'frustrated': P(x, 16, 16, 2, 1, hairD); P(x, 18, 17, 2, 1, hairD); P(x, 28, 17, 2, 1, hairD); P(x, 30, 16, 2, 1, hairD);
      P(x, 17, eyeY + 1, 3, 2, PAL.ink); P(x, 28, eyeY + 1, 3, 2, PAL.ink); P(x, 21, 29, 6, 1, PAL.ink); P(x, 20, 30, 1, 1, PAL.ink); P(x, 27, 30, 1, 1, PAL.ink); break;
    case 'indifferent': P(x, 16, 17, 4, 1, hairD); P(x, 28, 17, 4, 1, hairD); P(x, 17, eyeY + 1, 3, 1, PAL.ink); P(x, 28, eyeY + 1, 3, 1, PAL.ink); P(x, 21, 29, 5, 1, PAL.ink); break;
    default: P(x, 16, 16, 4, 1, hairD); P(x, 28, 16, 4, 1, hairD); eyes(3, 2); P(x, 21, 28, 6, 1, PAL.ink); P(x, 20, 27, 1, 1, PAL.ink); P(x, 27, 27, 1, 1, PAL.ink);
  }
  if (m !== 'skeptical' && m !== 'frustrated') { P(x, 15, 25, 3, 1, '#e8a08e'); P(x, 30, 25, 3, 1, '#e8a08e'); }
  if (m === 'delighted') { P(x, 14, 24, 4, 2, '#eea08f'); P(x, 30, 24, 4, 2, '#eea08f'); }
  P(x, 23, 24, 2, 1, skinDD); // nose
  if (L.acc === 'glasses') { const g = PAL.ink; P(x, 15, 18, 7, 1, g); P(x, 15, 24, 7, 1, g); P(x, 15, 18, 1, 7, g); P(x, 21, 18, 1, 7, g); P(x, 26, 18, 7, 1, g); P(x, 26, 24, 7, 1, g); P(x, 26, 18, 1, 7, g); P(x, 32, 18, 1, 7, g); P(x, 22, 20, 4, 1, g); }
  if (L.acc === 'hat') { P(x, 9, 6, 30, 3, L.accent); P(x, 13, 0, 22, 7, shade(L.accent, -0.12)); P(x, 13, 5, 22, 1, shade(L.accent, -0.3)); }
  if (L.acc === 'headphones') { P(x, 11, 3, 26, 2, '#2f2d3a'); P(x, 8, 16, 4, 9, '#2f2d3a'); P(x, 36, 16, 4, 9, '#2f2d3a'); P(x, 9, 18, 2, 4, '#55526a'); }
  return outline(c);
}

// --------------------------------------------------------------- terrain
export function grassTile(x, X, Y, r) {
  P(x, X, Y, T, T, r() < 0.5 ? PAL.g1 : PAL.g2);
  for (let i = 0; i < 6; i++) { const a = (r() * 16) | 0, b = (r() * 16) | 0; P(x, X + a, Y + b, 1, 1, r() < 0.5 ? PAL.g3 : PAL.g0); }
  if (r() < 0.35) { const a = 2 + (r() * 11) | 0, b = 3 + (r() * 10) | 0; P(x, X + a, Y + b, 1, 2, PAL.g3); P(x, X + a + 2, Y + b + 1, 1, 2, PAL.g3); P(x, X + a + 1, Y + b - 1, 1, 2, PAL.g4); }
}
export function pathTile(x, X, Y, r) {
  P(x, X, Y, T, T, PAL.p2);
  for (let i = 0; i < 7; i++) { const a = (r() * 15) | 0, b = (r() * 15) | 0; P(x, X + a, Y + b, r() < 0.3 ? 2 : 1, 1, r() < 0.5 ? PAL.p1 : PAL.p3); }
}
export function stoneTile(x, X, Y, r) {
  P(x, X, Y, T, T, PAL.s3);
  P(x, X, Y + 7, T, 1, PAL.s2); P(x, X, Y + 15, T, 1, PAL.s2);
  const o = ((Y / T) | 0) % 2 ? 4 : 10; P(x, X + o, Y, 1, 7, PAL.s2); P(x, X + ((o + 8) % 16), Y + 8, 1, 7, PAL.s2);
  for (let i = 0; i < 3; i++) P(x, X + (r() * 15 | 0), Y + (r() * 15 | 0), 1, 1, PAL.s4);
}
export function waterTile(x, X, Y, r) {
  P(x, X, Y, T, T, PAL.w1);
  for (let i = 0; i < 3; i++) P(x, X + (r() * 12 | 0), Y + (r() * 14 | 0), 4, 1, PAL.w2);
}
export function dirtTile(x, X, Y, r) {
  P(x, X, Y, T, T, '#b89668');
  for (let i = 0; i < 6; i++) P(x, X + (r() * 15 | 0), Y + (r() * 15 | 0), 1, 1, r() < 0.5 ? '#a3825a' : '#cfb084');
}

// --------------------------------------------------------------- props
export function tree(kind = 'oak', seed = 1) {
  const r = rng(seed); const c = canvas(34, 44); const x = c.getContext('2d');
  // shadow
  x.fillStyle = 'rgba(30,40,20,0.28)'; x.beginPath(); x.ellipse(17, 40, 12, 3.5, 0, 0, Math.PI * 2); x.fill();
  P(x, 15, 28, 5, 12, PAL.k1); P(x, 15, 28, 2, 12, PAL.k2); P(x, 14, 38, 7, 2, PAL.k1);
  if (kind === 'pine') {
    const L = ['#2f5a3a', '#3d6e45', '#4f8452'];
    for (let i = 0; i < 4; i++) { const w = 6 + i * 3.5, y = 4 + i * 7; for (let j = 0; j < 9; j++) P(x, 17 - w * (j / 9) - 0.5, y + j, w * 2 * (j / 9) + 1, 1, j > 6 ? L[0] : L[1]); P(x, 15, y + 2, 2, 4, L[2]); }
  } else {
    const L = kind === 'blossom' ? ['#c46a83', '#e08fa6', '#f4bfcc'] : kind === 'autumn' ? ['#a4532f', '#c97a3a', '#e3a85a'] : ['#3f6b34', '#548a42', '#74a855'];
    circle(x, 17, 17, 13, L[0]); circle(x, 11, 14, 8, L[1]); circle(x, 22, 12, 8, L[1]); circle(x, 17, 9, 7, L[1]);
    circle(x, 13, 10, 3, L[2]); circle(x, 21, 7, 2, L[2]);
    for (let i = 0; i < 14; i++) P(x, 6 + r() * 22, 6 + r() * 20, 1, 1, L[2]);
    if (kind === 'fruit') for (let i = 0; i < 5; i++) { const a = 8 + r() * 18, b = 10 + r() * 14; P(x, a, b, 2, 2, PAL.f1); }
  }
  return outline(c);
}
export function bush(seed = 1, flowers = true) {
  const r = rng(seed); const c = canvas(18, 14); const x = c.getContext('2d');
  circle(x, 9, 8, 6, '#46753a'); circle(x, 6, 7, 4, '#5a8c45'); circle(x, 12, 6, 4, '#5a8c45'); P(x, 5, 4, 3, 1, '#78ad57');
  if (flowers) for (let i = 0; i < 5; i++) P(x, 3 + r() * 12, 3 + r() * 8, 1, 1, [PAL.f1, PAL.f2, PAL.f3, PAL.f5][i % 4]);
  return outline(c);
}
export function flowerPatch(x, X, Y, r) {
  for (let i = 0; i < 5; i++) { const a = X + 2 + r() * 12, b = Y + 3 + r() * 11; P(x, a, b + 1, 1, 2, PAL.g0); P(x, a - 1, b, 3, 1, [PAL.f1, PAL.f2, PAL.f3, PAL.f4, PAL.f5][(r() * 5) | 0]); P(x, a, b, 1, 1, '#fff6c2'); }
}
export function lamp() {
  const c = canvas(10, 34); const x = c.getContext('2d');
  P(x, 4, 8, 2, 24, '#3a3540'); P(x, 3, 30, 4, 3, '#3a3540'); P(x, 2, 2, 6, 7, '#3a3540'); P(x, 3, 3, 4, 5, PAL.glow); P(x, 3, 3, 2, 2, '#fff2c6'); P(x, 1, 1, 8, 2, '#3a3540');
  return outline(c);
}
export function bench() {
  const c = canvas(30, 16); const x = c.getContext('2d');
  P(x, 1, 3, 28, 3, PAL.k2); P(x, 1, 3, 28, 1, PAL.k3); P(x, 1, 8, 28, 3, PAL.k2); P(x, 1, 8, 28, 1, PAL.k3); P(x, 3, 11, 2, 4, PAL.k0); P(x, 25, 11, 2, 4, PAL.k0); P(x, 3, 5, 2, 4, PAL.k0); P(x, 25, 5, 2, 4, PAL.k0);
  return outline(c);
}
export function mailbox(hasMail) {
  const c = canvas(14, 26); const x = c.getContext('2d');
  P(x, 6, 12, 2, 13, PAL.k1); P(x, 1, 3, 12, 10, PAL.red); P(x, 2, 2, 10, 1, PAL.red); P(x, 1, 10, 12, 3, PAL.redD); P(x, 2, 4, 10, 2, PAL.redL); P(x, 3, 7, 8, 1, PAL.redD);
  if (hasMail) { P(x, 11, 0, 2, 7, '#e6e0d6'); P(x, 12, 0, 1, 2, PAL.f1); P(x, 4, 2, 6, 3, PAL.cream); }
  return outline(c);
}
export function noticeBoard(n = 0) {
  const c = canvas(34, 30); const x = c.getContext('2d');
  P(x, 4, 14, 3, 15, PAL.k1); P(x, 27, 14, 3, 15, PAL.k1); P(x, 1, 2, 32, 18, PAL.k2); P(x, 2, 3, 30, 16, PAL.k3); P(x, 0, 1, 34, 2, PAL.k1);
  const spots = [[4, 5], [13, 6], [22, 5], [7, 11], [17, 12], [25, 11]];
  for (let i = 0; i < Math.min(n, spots.length); i++) { const [a, b] = spots[i]; P(x, a, b, 7, 6, i % 2 ? PAL.cream : '#f3e2b6'); P(x, a + 1, b + 2, 5, 1, PAL.s1); P(x, a + 1, b + 4, 3, 1, PAL.s1); P(x, a + 3, b, 1, 1, PAL.f1); }
  return outline(c);
}
export function signpost(text) {
  const c = canvas(26, 26); const x = c.getContext('2d');
  P(x, 12, 10, 3, 15, PAL.k1); P(x, 2, 3, 22, 9, PAL.k3); P(x, 2, 10, 22, 2, PAL.k2); P(x, 5, 6, 16, 1, PAL.k1); P(x, 7, 8, 12, 1, PAL.k1);
  return outline(c);
}
export function crate() { const c = canvas(16, 16); const x = c.getContext('2d'); P(x, 1, 3, 14, 12, PAL.k2); P(x, 1, 3, 14, 2, PAL.k3); P(x, 1, 8, 14, 1, PAL.k1); P(x, 7, 3, 2, 12, PAL.k1); return outline(c); }
export function fenceH(w) { const c = canvas(w, 14); const x = c.getContext('2d'); P(x, 0, 4, w, 2, PAL.k3); P(x, 0, 8, w, 2, PAL.k2); for (let i = 1; i < w; i += 8) { P(x, i, 1, 3, 12, PAL.k3); P(x, i, 1, 1, 12, PAL.k4); } return outline(c); }
export function rock(seed) { const r = rng(seed); const c = canvas(14, 10); const x = c.getContext('2d'); circle(x, 7, 6, 4, PAL.s1); P(x, 4, 3, 4, 2, PAL.s2); P(x, 3, 8, 8, 1, PAL.s0); return outline(c); }

export function fountain() {
  const c = canvas(64, 52); const x = c.getContext('2d');
  // basin
  P(x, 4, 18, 56, 28, PAL.s2); P(x, 2, 22, 60, 20, PAL.s2); P(x, 4, 40, 56, 6, PAL.s1); P(x, 6, 20, 52, 2, PAL.s3);
  P(x, 8, 23, 48, 15, PAL.w1); P(x, 8, 23, 48, 3, PAL.w0);
  // pillar
  P(x, 28, 8, 8, 22, PAL.s2); P(x, 28, 8, 3, 22, PAL.s3); P(x, 24, 6, 16, 4, PAL.s2); P(x, 24, 6, 16, 1, PAL.s3); P(x, 30, 2, 4, 5, PAL.s1);
  return outline(c);
}

// Design card shown in the world (a framed thumbnail on an easel or table).
export function designCard(img, w = 20, h = 30) {
  const c = canvas(w + 4, h + 10); const x = c.getContext('2d');
  P(x, 1, 1, w + 2, h + 2, PAL.cream); x.imageSmoothingEnabled = true;
  if (img) { const ar = img.width / img.height; let dw = w, dh = w / ar; if (dh > h) { dh = h; dw = h * ar; } x.drawImage(img, 2 + (w - dw) / 2, 2 + (h - dh) / 2, dw, dh); }
  x.imageSmoothingEnabled = false; P(x, (w + 4) / 2 - 1, h + 3, 2, 6, PAL.k1);
  return outline(c);
}

// --------------------------------------------------------------- icons (8x8, for signs)
const ICONS = {
  pencil: ['......##', '.....#a#', '....#a#.', '...#a#..', '..#a#...', '.#b#....', '#bb.....', '##......'],
  cup: ['........', '.a.a.a..', '........', '#######.', '#aaaaa##', '#aaaaa#.', '.#####..', '#######.'],
  book: ['........', '.##..##.', '#aa##aa#', '#aa##aa#', '#aa##aa#', '#aa##aa#', '.##..##.', '........'],
  star: ['...##...', '...aa...', '########', '.#aaaa#.', '..#aa#..', '.#a##a#.', '##....##', '........'],
  globe: ['..####..', '.#aa#a#.', '#aa##aa#', '#a#aaa##', '##aa#aa#', '#aaa#aa#', '.#a#aa#.', '..####..'],
  box: ['........', '########', '#aaaaaa#', '########', '#aaaaaa#', '#aa##aa#', '#aaaaaa#', '########'],
  house: ['...##...', '..#aa#..', '.#aaaa#.', '########', '.#aaaa#.', '.#a##a#.', '.#a##a#.', '.######.'],
  clock: ['..####..', '.#aaaa#.', '#aaa#aa#', '#aaa#aa#', '#aaa##a#', '#aaaaaa#', '.#aaaa#.', '..####..'],
  lock: ['..####..', '.#....#.', '.#....#.', '########', '#aaaaaa#', '#aa##aa#', '#aaaaaa#', '########'],
};
export function icon(name, a = PAL.cream, b = PAL.mustard, ink = PAL.ink) {
  const g = ICONS[name] || ICONS.star; const c = canvas(8, 8); const x = c.getContext('2d');
  g.forEach((row, y) => [...row].forEach((ch, X) => { if (ch === '#') P(x, X, y, 1, 1, ink); else if (ch === 'a') P(x, X, y, 1, 1, a); else if (ch === 'b') P(x, X, y, 1, 1, b); }));
  return c;
}

// --------------------------------------------------------------- buildings
// spec: {w,h,roofH, wall:'plank'|'stone'|'brick'|'stucco'|'timber', wallCol:[d,m,l], roof:key, door, windows:[{x,w,kind}], sign, extras}
export function building(spec, cond = {}) {
  const W = spec.w * T, H = (spec.h + spec.roofH) * T; const c = canvas(W + 8, H + 6); const x = c.getContext('2d');
  const ox = 4, oy = 2; const roofBottom = spec.roofH * T + 6; const wallTop = roofBottom - 2; const bottom = H;
  const [wd, wm, wl] = spec.wallCol;
  // shadow
  x.fillStyle = 'rgba(30,30,20,0.22)'; x.fillRect(ox + 4, oy + bottom - 2, W, 6);
  // walls
  P(x, ox, oy + wallTop, W, bottom - wallTop, wm);
  const wallH = bottom - wallTop;
  if (spec.wall === 'plank') { for (let y = 0; y < wallH; y += 4) { P(x, ox, oy + wallTop + y, W, 1, wd); if ((y / 4) % 2) P(x, ox, oy + wallTop + y + 1, W, 1, wl); } }
  if (spec.wall === 'stone' || spec.wall === 'brick') {
    const bw = spec.wall === 'brick' ? 8 : 12, bh = spec.wall === 'brick' ? 4 : 6;
    for (let y = 0; y < wallH; y += bh) { P(x, ox, oy + wallTop + y, W, 1, wd); const off = ((y / bh) % 2) * (bw / 2); for (let X = off; X < W; X += bw) P(x, ox + X, oy + wallTop + y, 1, bh, wd); P(x, ox, oy + wallTop + y + 1, W, 1, wl); }
  }
  if (spec.wall === 'stucco' || spec.wall === 'timber') {
    const r = rng(spec.w * 31 + spec.h); for (let i = 0; i < W * wallH / 30; i++) P(x, ox + r() * W, oy + wallTop + r() * wallH, 1, 1, wl);
    if (spec.wall === 'timber') { P(x, ox, oy + wallTop, W, 3, PAL.k1); P(x, ox, oy + wallTop + 16, W, 2, PAL.k1); for (let X = 0; X < W; X += 24) P(x, ox + X, oy + wallTop, 3, wallH, PAL.k1); P(x, ox + W - 3, oy + wallTop, 3, wallH, PAL.k1); }
  }
  P(x, ox, oy + bottom - 4, W, 4, wd); P(x, ox, oy + bottom - 4, W, 1, shade(wd, -0.15)); // foundation
  // windows
  for (const w of spec.windows || []) drawWindow(x, ox + w.x, oy + wallTop + (w.y ?? 10), w.w || 14, w.h || 14, w.kind, cond, spec);
  // door
  const dx = ox + spec.door * T, dW = spec.doorW || 14, dH = spec.doorH || 22;
  const dX = dx + (T - dW) / 2 + (spec.doorOffset || 0);
  P(x, dX - 2, oy + bottom - dH - 3, dW + 4, dH + 3, spec.doorFrame || PAL.k0);
  P(x, dX, oy + bottom - dH - 1, dW, dH + 1, spec.doorCol || PAL.k2); P(x, dX, oy + bottom - dH - 1, dW, 2, shade(spec.doorCol || PAL.k2, 0.15));
  P(x, dX + dW / 2 - 0.5, oy + bottom - dH, 1, dH, shade(spec.doorCol || PAL.k2, -0.25));
  P(x, dX + 2, oy + bottom - dH + 3, dW - 4, 5, PAL.w2); P(x, dX + 2, oy + bottom - dH + 3, 2, 2, PAL.w3);
  P(x, dX + dW - 4, oy + bottom - 11, 2, 2, PAL.glowD);
  P(x, dX - 3, oy + bottom - 1, dW + 6, 2, PAL.s2); // step
  // roof
  drawRoof(x, ox, oy, W, roofBottom, spec);
  // sign
  if (spec.sign) {
    const sx = dX + dW / 2 - 11, sy = oy + bottom - dH - 15;
    P(x, sx, sy, 22, 11, PAL.k1); P(x, sx + 1, sy + 1, 20, 9, spec.signCol || PAL.k3);
    x.drawImage(icon(spec.sign, PAL.cream, PAL.mustard), sx + 7, sy + 2);
  }
  if (spec.extras) spec.extras(x, ox, oy, W, H, wallTop, bottom, cond);
  return outline(c);
}

function drawWindow(x, X, Y, w, h, kind, cond, spec) {
  P(x, X - 1, Y - 1, w + 2, h + 2, spec.trim || PAL.c3);
  P(x, X, Y, w, h, cond.lit ? PAL.glow : PAL.w2);
  if (!cond.lit) { P(x, X + 1, Y + 1, 2, 3, PAL.w3); P(x, X + 3, Y + 1, 1, 1, PAL.w3); P(x, X, Y + h - 3, w, 3, PAL.w1); }
  if (kind === 'arch') { P(x, X, Y - 3, w, 3, spec.trim || PAL.c3); P(x, X + 2, Y - 3, w - 4, 2, PAL.w2); }
  if (cond.blinds) { for (let i = 1; i < h; i += 2) P(x, X, Y + i, w, 1, PAL.c1); }
  else { P(x, X + (w >> 1), Y, 1, h, spec.trim || PAL.c3); P(x, X, Y + (h >> 1), w, 1, spec.trim || PAL.c3); }
  if (kind === 'box' && !cond.blinds) { P(x, X - 2, Y + h + 1, w + 4, 3, PAL.k1); for (let i = 0; i < w; i += 3) P(x, X + i, Y + h - 1, 2, 2, [PAL.f1, PAL.f2, PAL.f5][(i / 3) % 3]); }
}

function drawRoof(x, ox, oy, W, rb, spec) {
  const [d, m, l] = ROOF_STYLES[spec.roof] || ROOF_STYLES.red;
  if (spec.roofStyle === 'dome') {
    const cx = ox + W / 2, r = W / 2 - 2;
    for (let y = 0; y < r; y++) { const w = Math.sqrt(r * r - (r - y) ** 2); P(x, cx - w, oy + rb - r + y - 2, w * 2, 1, y % 4 === 0 ? d : y < r * 0.4 ? l : m); }
    P(x, ox - 2, oy + rb - 4, W + 4, 4, d);
    P(x, cx - 1, oy + rb - r - 14, 2, 14, '#3a3540'); P(x, cx - 2, oy + rb - r - 16, 4, 3, PAL.f1);
    return;
  }
  const top = 2, eave = 4;
  for (let y = top; y < rb; y++) {
    const inset = Math.max(0, (spec.roofStyle === 'hip' ? Math.floor((rb - y) / 3) : 0));
    const row = Math.floor((y - top) / 4);
    P(x, ox - eave + inset, oy + y, W + eave * 2 - inset * 2, 1, (y - top) % 4 === 3 ? d : row % 2 ? m : shade(m, 0.06));
    if ((y - top) % 4 === 1) for (let X = (row % 2) * 4; X < W + eave * 2 - inset * 2; X += 8) P(x, ox - eave + inset + X, oy + y, 1, 2, d);
  }
  P(x, ox - eave + (spec.roofStyle === 'hip' ? Math.floor((rb - top) / 3) : 0), oy + top, W + eave * 2 - (spec.roofStyle === 'hip' ? Math.floor((rb - top) / 3) * 2 : 0), 2, l);
  P(x, ox - eave, oy + rb - 2, W + eave * 2, 3, d);
  if (spec.chimney) { const cx = ox + spec.chimney; P(x, cx, oy - 6, 8, 14, PAL.brick); P(x, cx - 1, oy - 8, 10, 3, PAL.brickD); P(x, cx + 1, oy - 4, 2, 10, PAL.brickL); }
}

// --------------------------------------------------------------- interiors
export function floorTile(x, X, Y, kind, r) {
  if (kind === 'wood' || kind === 'darkwood') {
    const [a, b, d] = kind === 'wood' ? [PAL.k3, PAL.k4, PAL.k2] : [PAL.k1, PAL.k2, PAL.k0];
    P(x, X, Y, T, T, a); for (let i = 0; i < 4; i++) { P(x, X, Y + i * 4, T, 1, d); if (r() < 0.5) P(x, X + (r() * 12 | 0), Y + i * 4 + 2, 3, 1, b); }
    P(x, X + ((Y / T | 0) % 2 ? 5 : 11), Y, 1, T, d);
  } else if (kind === 'tile') {
    P(x, X, Y, T, T, PAL.c3); P(x, X, Y, 8, 8, PAL.c2); P(x, X + 8, Y + 8, 8, 8, PAL.c2);
  } else if (kind === 'stone') { stoneTile(x, X, Y, r); }
  else if (kind === 'carpet') { P(x, X, Y, T, T, '#7b5a63'); if (r() < 0.3) P(x, X + (r() * 14 | 0), Y + (r() * 14 | 0), 2, 1, '#8c6a73'); }
}
export function wallStrip(x, X, Y, w, h, kind) {
  const cols = { cream: [PAL.c2, PAL.c1, PAL.c3], green: ['#8fa682', '#7a9170', '#a3b996'], blue: ['#8aa0b8', '#7389a3', '#a4b8cc'], wood: [PAL.k2, PAL.k1, PAL.k3], plum: ['#a58397', '#8d6b80', '#bc9cad'], stone: [PAL.s2, PAL.s1, PAL.s3], rose: ['#d7a3a2', '#c38c8b', '#e6bcbb'], mustard: ['#dfc28a', '#c9a96f', '#ecd6a6'] };
  const [m, d, l] = cols[kind] || cols.cream;
  P(x, X, Y, w, h, m);
  if (kind === 'wood') for (let i = 0; i < w; i += 6) P(x, X + i, Y, 1, h, d);
  else if (kind === 'stone') { for (let y = 0; y < h; y += 8) { P(x, X, Y + y, w, 1, d); for (let i = (y / 8 % 2) * 8; i < w; i += 16) P(x, X + i, Y + y, 1, 8, d); } }
  else for (let i = 0; i < w; i += 8) P(x, X + i + 3, Y, 2, h - 10, l);
  P(x, X, Y + h - 8, w, 8, PAL.k2); P(x, X, Y + h - 8, w, 1, PAL.k3); P(x, X, Y + h - 1, w, 1, PAL.k0); // wainscot
}

export function furniture(kind, opt = {}) {
  if (kind === 'crate') return crate();
  let c, x;
  const mk = (w, h) => { c = canvas(w, h); x = c.getContext('2d'); };
  switch (kind) {
    case 'roundTable': mk(28, 22); x.fillStyle = 'rgba(30,20,10,.2)'; x.fillRect(4, 18, 20, 3); P(x, 12, 10, 4, 10, PAL.k0); P(x, 8, 18, 12, 2, PAL.k0);
      circle(x, 14, 7, 10, opt.col || PAL.k3); P(x, 5, 9, 18, 2, PAL.k2); P(x, 8, 3, 6, 1, PAL.k4); break;
    case 'longTable': mk(64, 26); P(x, 2, 2, 60, 14, PAL.k2); P(x, 2, 2, 60, 2, PAL.k3); P(x, 2, 14, 60, 3, PAL.k1); P(x, 4, 17, 3, 8, PAL.k0); P(x, 57, 17, 3, 8, PAL.k0); break;
    case 'chair': mk(12, 16); P(x, 2, 0, 8, 8, opt.col || PAL.k2); P(x, 1, 7, 10, 3, opt.col || PAL.k2); P(x, 2, 10, 2, 5, PAL.k0); P(x, 8, 10, 2, 5, PAL.k0); P(x, 3, 1, 6, 1, PAL.k3); break;
    case 'counter': mk(opt.w || 80, 28); P(x, 0, 6, c.width, 22, PAL.k1); P(x, 0, 4, c.width, 4, PAL.k3); P(x, 0, 10, c.width, 1, PAL.k0); for (let i = 6; i < c.width; i += 14) P(x, i, 12, 8, 12, PAL.k2);
      P(x, 8, -2 + 2, 14, 4, '#3a3540'); P(x, 10, 0, 10, 2, PAL.s2); P(x, c.width - 26, 0, 6, 4, PAL.cream); P(x, c.width - 18, 0, 6, 4, '#f3e2b6'); break;
    case 'espresso': mk(18, 18); P(x, 1, 2, 16, 14, PAL.s1); P(x, 2, 3, 14, 4, PAL.s3); P(x, 6, 9, 6, 2, '#2f2630'); P(x, 7, 12, 4, 3, PAL.cream); break;
    case 'shelf': mk(opt.w || 32, 40); P(x, 0, 0, c.width, 40, PAL.k1); P(x, 2, 2, c.width - 4, 36, PAL.k0);
      { const r = rng(opt.seed || 3); for (let s = 0; s < 3; s++) { const sy = 3 + s * 12; let X = 3; while (X < c.width - 4) { const bw = 2 + (r() * 3 | 0), bh = 7 + (r() * 3 | 0); P(x, X, sy + 10 - bh, bw, bh, [PAL.red, PAL.slate, PAL.moss, PAL.mustard, PAL.plum, PAL.teal, PAL.c1][(r() * 7) | 0]); X += bw + (r() < 0.15 ? 2 : 0); } P(x, 2, sy + 10, c.width - 4, 2, PAL.k2); } } break;
    case 'plant': mk(16, 22); P(x, 4, 14, 8, 7, PAL.red); P(x, 3, 13, 10, 2, PAL.redD); circle(x, 8, 8, 6, '#4f8452'); circle(x, 5, 6, 3, '#6aa25f'); circle(x, 11, 5, 3, '#6aa25f'); break;
    case 'rug': mk(opt.w || 64, opt.h || 32); P(x, 0, 0, c.width, c.height, opt.col || '#a85b44'); P(x, 3, 3, c.width - 6, c.height - 6, shade(opt.col || '#a85b44', 0.18)); P(x, 6, 6, c.width - 12, c.height - 12, opt.col || '#a85b44');
      for (let i = 8; i < c.width - 8; i += 6) P(x, i, c.height / 2 - 1, 3, 2, PAL.c2); return c; // rugs have no outline (flat)
    case 'window': mk(opt.w || 28, 22); P(x, 0, 0, c.width, 22, PAL.c3); P(x, 2, 2, c.width - 4, 18, opt.night ? '#33405e' : '#9fd0e0'); P(x, 3, 3, 4, 6, '#d6eef2');
      if (opt.blinds) for (let i = 3; i < 20; i += 2) P(x, 2, i, c.width - 4, 1, PAL.c1); else { P(x, c.width / 2 - 1, 2, 2, 18, PAL.c3); P(x, 2, 10, c.width - 4, 2, PAL.c3); }
      P(x, -0, 20, c.width, 2, PAL.k2); break;
    case 'board': mk(opt.w || 40, 30); P(x, 0, 0, c.width, 30, PAL.k1); P(x, 2, 2, c.width - 4, 26, opt.chalk ? '#34473c' : '#d9c39b');
      if (opt.chalk) { P(x, 5, 6, c.width - 14, 1, '#e6eadf'); P(x, 5, 10, c.width - 20, 1, '#e6eadf'); P(x, 5, 14, c.width - 12, 1, '#e6eadf'); P(x, 5, 20, 8, 4, '#e6eadf'); }
      else { for (let i = 0; i < (opt.notes ?? 4); i++) P(x, 5 + (i % 4) * 8, 5 + Math.floor(i / 4) * 9, 6, 6, [PAL.f2, PAL.f5, '#a8d5a2', PAL.cream][i % 4]); } break;
    case 'clock': mk(16, 16); circle(x, 8, 8, 7, PAL.k2); circle(x, 8, 8, 5, PAL.cream); P(x, 8, 4, 1, 4, PAL.ink); P(x, 8, 8, 3, 1, PAL.ink); break;
    case 'desk': mk(opt.w || 48, 28); P(x, 0, 4, c.width, 12, PAL.k2); P(x, 0, 4, c.width, 2, PAL.k3); P(x, 0, 16, c.width, 10, PAL.k1); P(x, 4, 18, 14, 6, PAL.k2); P(x, c.width - 18, 18, 14, 6, PAL.k2);
      if (opt.lamp) { P(x, c.width - 12, -2 + 4, 2, 6, '#3a3540'); P(x, c.width - 16, 0, 10, 4, PAL.mustard); }
      if (opt.papers) { P(x, 6, 4, 10, 6, PAL.cream); P(x, 8, 5, 10, 6, '#fff'); } break;
    case 'drafting': mk(36, 30); P(x, 2, 2, 32, 16, PAL.c3); P(x, 0, 0, 36, 3, PAL.k2); P(x, 4, 5, 12, 9, '#cfe0ea'); P(x, 19, 6, 12, 1, PAL.s1); P(x, 19, 9, 9, 1, PAL.s1); P(x, 6, 18, 3, 11, PAL.k0); P(x, 27, 18, 3, 11, PAL.k0); break;
    case 'cabinet': mk(20, 34); P(x, 0, 0, 20, 34, PAL.s1); P(x, 1, 1, 18, 32, PAL.s2); for (let i = 0; i < 3; i++) { P(x, 2, 2 + i * 10, 16, 9, PAL.s3); P(x, 7, 5 + i * 10, 6, 2, PAL.s0); } break;
    case 'console': mk(56, 30); P(x, 0, 8, 56, 22, '#3a4252'); P(x, 2, 4, 52, 8, '#4a5466'); P(x, 4, 5, 48, 5, '#5fbf9a'); for (let i = 0; i < 6; i++) P(x, 6 + i * 8, 15, 4, 3, [PAL.f1, PAL.f2, '#5fbf9a', PAL.f4][i % 4]); P(x, 6, 22, 44, 2, '#2a3040'); break;
    case 'mapScreen': mk(72, 40); P(x, 0, 0, 72, 40, '#2a3040'); P(x, 3, 3, 66, 34, '#33515a'); circle(x, 20, 18, 8, '#5f9a83'); circle(x, 46, 22, 10, '#5f9a83'); circle(x, 58, 12, 4, '#5f9a83'); P(x, 3, 20, 66, 1, '#4a6e78'); break;
    case 'globe': mk(18, 26); P(x, 8, 16, 2, 8, PAL.k0); P(x, 4, 23, 10, 2, PAL.k0); circle(x, 9, 9, 7, PAL.w1); P(x, 5, 6, 4, 3, PAL.moss); P(x, 10, 10, 4, 3, PAL.moss); break;
    case 'sofa': mk(48, 26); P(x, 0, 4, 48, 20, opt.col || PAL.teal); P(x, 4, 0, 40, 10, shade(opt.col || PAL.teal, 0.1)); P(x, 0, 18, 48, 6, shade(opt.col || PAL.teal, -0.2)); P(x, 6, 10, 16, 6, shade(opt.col || PAL.teal, 0.2)); P(x, 26, 10, 16, 6, shade(opt.col || PAL.teal, 0.2)); break;
    case 'oldpc': mk(26, 26); P(x, 2, 0, 22, 18, PAL.c1); P(x, 4, 2, 18, 12, '#2f4a3f'); P(x, 6, 4, 8, 1, '#7fd6a8'); P(x, 6, 7, 12, 1, '#7fd6a8'); P(x, 6, 10, 6, 1, '#7fd6a8'); P(x, 8, 18, 10, 3, PAL.c0); P(x, 0, 21, 26, 5, PAL.c1); break;
    case 'boxes': mk(30, 24); P(x, 0, 8, 14, 14, PAL.k3); P(x, 0, 8, 14, 2, PAL.k4); P(x, 14, 4, 16, 18, PAL.k2); P(x, 14, 4, 16, 2, PAL.k3); P(x, 4, 0, 12, 9, PAL.c1); P(x, 18, 12, 8, 3, PAL.cream); break;
    case 'poster': mk(opt.w || 22, opt.h || 28); P(x, 0, 0, c.width, c.height, PAL.cream); P(x, 2, 2, c.width - 4, c.height / 2, opt.col || PAL.f4); P(x, 3, c.height / 2 + 4, c.width - 8, 2, PAL.s1); P(x, 3, c.height / 2 + 8, c.width - 12, 2, PAL.s1); break;
    case 'coinjar': mk(14, 16); P(x, 2, 3, 10, 12, '#bfe0e4'); P(x, 3, 8, 8, 6, PAL.f2); P(x, 4, 1, 6, 3, PAL.k2); break;
    case 'stack': mk(18, 20); for (let i = 0; i < 5; i++) P(x, 1 + (i % 2), 15 - i * 3, 16, 3, [PAL.cream, '#f3e2b6', PAL.c1][i % 3]); break;
    case 'banner': mk(opt.w || 48, 16); for (let i = 0; i < c.width; i += 8) { P(x, i, 0, 8, 2, PAL.k1); for (let j = 0; j < 7; j++) P(x, i + j / 2 + 0.5, 2 + j, 7 - j, 1, [PAL.f1, PAL.f2, PAL.f4][(i / 8) % 3]); } break;
    case 'phone': mk(8, 12); P(x, 0, 0, 8, 12, '#2f2d3a'); P(x, 1, 1, 6, 9, '#8fc6d8'); break;
    case 'questions': mk(28, 22); for (let i = 0; i < 3; i++) { P(x, 1 + i * 9, 2 + (i % 2) * 6, 8, 10, PAL.cream); P(x, 3 + i * 9, 4 + (i % 2) * 6, 3, 1, PAL.ink); P(x, 5 + i * 9, 5 + (i % 2) * 6, 1, 2, PAL.ink); P(x, 4 + i * 9, 7 + (i % 2) * 6, 1, 1, PAL.ink); P(x, 4 + i * 9, 9 + (i % 2) * 6, 1, 1, PAL.ink); } break;
    case 'easel': mk(26, 36); P(x, 4, 8, 2, 28, PAL.k1); P(x, 20, 8, 2, 28, PAL.k1); P(x, 12, 2, 2, 34, PAL.k0); P(x, 2, 6, 22, 18, PAL.cream); P(x, 4, 8, 18, 14, opt.col || '#cfe0ea'); P(x, 1, 24, 24, 2, PAL.k2); break;
    case 'workbench': mk(64, 30); P(x, 0, 6, 64, 10, PAL.k3); P(x, 0, 6, 64, 2, PAL.k4); P(x, 0, 16, 64, 12, PAL.k1); P(x, 6, 0, 16, 9, '#cfe0ea'); P(x, 26, 2, 12, 6, PAL.cream); P(x, 44, 1, 3, 7, PAL.f1); P(x, 49, 3, 3, 5, PAL.f4); P(x, 4, 18, 4, 9, PAL.k0); P(x, 56, 18, 4, 9, PAL.k0); break;
    default: console.warn('unknown furniture', kind); mk(16, 16); P(x, 2, 4, 12, 10, PAL.k2);
  }
  return outline(c);
}

// ------------------------------------------------------- painted terrain
// The village ground is painted per pixel rather than tile by tile: value noise
// picks the shade, a 4x4 Bayer matrix dithers between shades (classic pixel-art
// texture), and the borders between grass and paths are jittered so they read
// as worn edges instead of grid lines.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
function makeNoise(seed) {
  const r = rng(seed); const N = 256; const perm = new Uint8Array(N * 2); const vals = new Float32Array(N);
  for (let i = 0; i < N; i++) { perm[i] = i; vals[i] = r(); }
  for (let i = N - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < N; i++) perm[N + i] = perm[i];
  const lat = (x, y) => vals[perm[(perm[x & 255] + y) & 511]];
  const sm = t => t * t * (3 - 2 * t);
  const n = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
    const a = lat(xi, yi), b = lat(xi + 1, yi), c = lat(xi, yi + 1), d = lat(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf; };
  return (x, y, s) => n(x / s, y / s);
}
const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const ramp = cols => cols.map(rgb);
// pick a colour from a ramp at position v (0..1) with ordered dithering
function dith(rmp, v, X, Y) { const f = Math.max(0, Math.min(0.999, v)) * (rmp.length - 1); const i = Math.floor(f); return rmp[Math.min(rmp.length - 1, i + (f - i > BAYER[(Y & 3) * 4 + (X & 3)] ? 1 : 0))]; }

export const TERRAIN = {
  grass: ramp(['#3f6a35', '#4d7c3b', '#5b8c42', '#6c9c4a', '#82b056']),
  path: ramp(['#b4946a', '#c6a87c', '#d5bb8f', '#e1cba3']),
  stone: ramp(['#9a949a', '#b0a9a8', '#c4bdb4', '#d6cfc4']),
  water: ramp(['#2f6688', '#3a7a9c', '#4b90ad', '#64a9c0']),
  dirt: ramp(['#8a6844', '#a07b52', '#b48d61', '#c49f72']),
};

// Painting is ~200 ms, so the base is cached per layout; callers get a fresh copy to draw on.
const _groundCache = new Map();
export function paintGround(kind, W, H, seed = 42, opts = {}) {
  const key = [W, H, seed, JSON.stringify(opts.ponds || []), kind.join('')].join('|');
  let base = _groundCache.get(key);
  if (!base) { base = _paintGround(kind, W, H, seed, opts); if (_groundCache.size > 6) _groundCache.clear(); _groundCache.set(key, base); }
  const c = canvas(base.width, base.height); c.getContext('2d').drawImage(base, 0, 0); return c;
}
function _paintGround(kind, W, H, seed, opts) {
  const c = canvas(W * T, H * T); const x = c.getContext('2d'); const PW = W * T, PH = H * T;
  const img = x.createImageData(PW, PH); const d = img.data; const noise = makeNoise(seed); const n2 = makeNoise(seed + 9);
  const CODES = ['grass', 'path', 'stone', 'water', 'dirt']; const CI = Object.fromEntries(CODES.map((k, i) => [k, i]));
  const tileAt = (px, py) => { const tx = Math.floor(px / T), ty = Math.floor(py / T); if (tx < 0 || ty < 0 || tx >= W || ty >= H) return 'grass'; return kind[ty * W + tx]; };
  const soft = k => k === 'grass' || k === 'path' || k === 'dirt';
  const ponds = opts.ponds || [];
  // 1) per-pixel kind: worn, jittered borders between soft ground; ponds as noisy ovals
  const km = new Uint8Array(PW * PH);
  for (let Y = 0; Y < PH; Y++) for (let X = 0; X < PW; X++) {
    let k = tileAt(X, Y);
    if (soft(k)) { const jx = (noise(X, Y, 3) - 0.5) * 5, jy = (n2(X, Y, 3) - 0.5) * 5; const kJ = tileAt(X + jx, Y + jy); if (soft(kJ)) k = kJ; }
    for (const p of ponds) { const dx = (X - p.cx) / p.rx, dy = (Y - p.cy) / p.ry; const r = Math.sqrt(dx * dx + dy * dy) + (noise(X, Y, 9) - 0.5) * 0.12;
      if (r < 1) k = 'water'; else if (k === 'water') k = 'grass'; }
    km[Y * PW + X] = CI[k];
  }
  const kAt = (px, py) => (px < 0 || py < 0 || px >= PW || py >= PH) ? 0 : km[py * PW + px];
  const near = (px, py, k, maxd) => { const ci = CI[k]; for (let r = 1; r <= maxd; r++) { if (kAt(px + r, py) === ci || kAt(px - r, py) === ci || kAt(px, py + r) === ci || kAt(px, py - r) === ci) return r; } return 99; };
  const stoneOf = (px, py) => { const row = Math.floor(py / 7); const off = (row * 5) % 11; const w = 9 + ((row * 3) % 4); const col = Math.floor((px + off) / w);
    const lx = (px + off) - col * w, ly = py - row * 7; return { id: row * 131 + col, edgeR: lx === w - 1, edgeB: ly === 6, top: ly === 0, left: lx === 0 }; };
  // 2) colour
  for (let Y = 0; Y < PH; Y++) for (let X = 0; X < PW; X++) {
    const k = CODES[km[Y * PW + X]];
    const big = noise(X, Y, 46), mid = n2(X, Y, 14), fine = noise(X + 999, Y, 3);
    let col;
    if (k === 'grass') {
      let v = 0.22 + big * 0.42 + mid * 0.2 + (fine - 0.5) * 0.05;
      const dp = Math.min(near(X, Y, 'path', 3), near(X, Y, 'stone', 3)), dw = near(X, Y, 'water', 3);
      if (dp < 4) v -= 0.18 / dp;
      if (dw < 4) { col = dw === 1 ? rgb('#5a6b3c') : dith(TERRAIN.grass, v - 0.25 / dw, X, Y); } // damp bank
      else col = dith(TERRAIN.grass, v, X, Y);
    } else if (k === 'path') {
      let v = 0.42 + big * 0.3 + (mid - 0.5) * 0.12 + (fine - 0.5) * 0.06; const dg = near(X, Y, 'grass', 4); if (dg < 5) v -= 0.26 / dg;
      col = dith(TERRAIN.path, v, X, Y);
    } else if (k === 'dirt') {
      const furrow = Y % 4; let v = furrow === 0 ? 0.15 : furrow === 1 ? 0.75 : 0.45; v += (fine - 0.5) * 0.25;
      col = dith(TERRAIN.dirt, v, X, Y);
    } else if (k === 'stone') {
      const s = stoneOf(X, Y); const sv = ((s.id * 2654435761) >>> 0) / 4294967296;
      let v = 0.35 + sv * 0.45 + (fine - 0.5) * 0.12;
      if (s.top || s.left) v += 0.22; if (s.edgeR || s.edgeB) v = -1;
      if (v < 0) col = (fine > 0.82 && big > 0.45) ? rgb('#6f8a4a') : rgb('#8a8288');
      else col = dith(TERRAIN.stone, v, X, Y);
      if (near(X, Y, 'grass', 2) < 3 || near(X, Y, 'path', 2) < 3) col = rgb('#7d757c');
    } else { // water: light at the edge, deep in the middle, with slow ripples
      const ds = Math.min(near(X, Y, 'grass', 10), near(X, Y, 'path', 10));
      if (ds === 1) col = rgb('#cfe9ea');
      else { const v = Math.min(1, 0.95 - Math.min(ds, 12) / 12 * 0.8) + (mid - 0.5) * 0.18 + (Math.sin((X + Y * 0.6) / 5 + big * 6) > 0.92 ? 0.25 : 0); col = dith(TERRAIN.water, v, X, Y); }
    }
    const i = (Y * PW + X) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  // 3) surface details
  const r = rng(seed + 3);
  for (let i = 0; i < W * H * 0.55; i++) { const X = (r() * PW) | 0, Y = (r() * PH) | 0; const k = CODES[kAt(X, Y)];
    if (k === 'grass' && near(X, Y, 'path', 3) > 3 && near(X, Y, 'water', 4) > 4) {
      const hi = r() < 0.5 ? '#7aa94f' : '#6e9c48'; P(x, X, Y, 1, 2, hi); P(x, X + 2, Y, 1, 2, hi); P(x, X + 1, Y - 1, 1, 3, '#8dba5b'); P(x, X, Y + 2, 3, 1, '#4b7a3c');
    } else if (k === 'path' && r() < 0.25) { P(x, X, Y, 2, 1, '#9c7e58'); P(x, X, Y - 1, 2, 1, '#eadbb9'); }
  }
  return c;
}
// Soft drop shadow for a sprite, baked into the ground (sun from the upper left).
export function castShadow(gx, img, X, Y, dx = 6, dy = 4, a = 0.24) {
  const c = canvas(img.width, img.height); const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = `rgba(24,32,20,${a})`; x.fillRect(0, 0, c.width, c.height);
  gx.drawImage(c, Math.round(X + dx), Math.round(Y + dy));
}
// lily pads and reeds for a pond, painted onto the ground
export function pondDetails(x, rect, seed = 5) {
  const r = rng(seed);
  for (let i = 0; i < 6; i++) { const X = rect.x + 10 + r() * (rect.w - 20), Y = rect.y + 10 + r() * (rect.h - 20);
    circle(x, X | 0, Y | 0, 3, '#4f8a4a'); P(x, X | 0, (Y | 0) - 3, 1, 3, '#3a7a9c'); P(x, (X | 0) - 2, (Y | 0) - 1, 2, 1, '#6aa85a'); if (i % 3 === 0) { P(x, (X | 0) + 1, (Y | 0) - 1, 2, 2, PAL.f5); P(x, (X | 0) + 1, (Y | 0) - 1, 1, 1, '#fff0f4'); } }
}
export function reeds(seed = 1) {
  const r = rng(seed); const c = canvas(14, 20); const x = c.getContext('2d');
  for (let i = 0; i < 6; i++) { const X = 1 + (r() * 11) | 0, h = 8 + (r() * 10) | 0; P(x, X, 20 - h, 1, h, i % 2 ? '#5d8a3f' : '#4a7334'); if (i % 3 === 0) P(x, X, 20 - h - 3, 1, 4, '#7a4f32'); }
  return c;
}
