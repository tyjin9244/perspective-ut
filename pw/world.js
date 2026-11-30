// PERSPECTIVE — spatial information architecture.
// The village is the interface: every building is a research function, and the
// experimental conditions of each group are expressed in its environment.
import * as A from './art.js';
const { T, PAL } = A;

export const VW = 52, VH = 36; // village size in tiles

export const LOCATIONS = {
  studio:  { name: 'Design Studio', short: 'Studio', hint: 'Import, edit and compare designs', x: 6, y: 6, w: 7, h: 5, key: '1' },
  cafe:    { name: 'Novice Café', short: 'Café', hint: 'Users new to the domain', x: 5, y: 17, w: 8, h: 5, key: '2' },
  library: { name: 'Expert Library', short: 'Library', hint: 'Users with deep domain knowledge', x: 35, y: 5, w: 9, h: 6, key: '3' },
  plaza:   { name: 'Returning Users’ Plaza', short: 'Plaza', hint: 'People who know the current version', x: 19, y: 15, w: 14, h: 7, key: '4', outdoor: true },
  office:  { name: 'Senior’s Office', short: 'Office', hint: 'Talk decisions through with Wren', x: 21, y: 5, w: 7, h: 5, key: '5' },
  station: { name: 'World Station', short: 'Station', hint: 'Global conditions and project setup', x: 40, y: 16, w: 6, h: 6, key: '6' },
  archive: { name: 'Research Archive', short: 'Archive', hint: 'History, comparisons and full UT reports', x: 6, y: 27, w: 8, h: 5, key: '7' },
};
export const LOTS = [{ x: 19, y: 27 }, { x: 27, y: 27 }, { x: 35, y: 27 }];
const HOUSE_ROOFS = ['plum', 'moss', 'rose', 'copper', 'teal', 'mustard'];

// Which conditions show up how (axis:value -> visual tags)
export function decorTags(conds) {
  const t = new Set();
  for (const c of conds || []) {
    const k = `${c.axis}:${c.value}`;
    if (k === 'trust:low' || k === 'trust:skeptical') t.add('blinds').add('finePrint');
    if (k === 'trust:high') t.add('flowers');
    if (k === 'time:pressure') t.add('clock').add('pace');
    if (k === 'knowledge:low') t.add('guide');
    if (k === 'knowledge:high') t.add('reports');
    if (k === 'familiarity:familiar') t.add('oldVersion');
    if (k === 'familiarity:new') t.add('welcome');
    if (k === 'complexity:complex') t.add('clutter');
    if (k === 'complexity:simple') t.add('tidy');
    if (k === 'information:incomplete') t.add('questions');
    if (k === 'revenue:pressure') t.add('sale');
    if (c.axis === 'device') t.add('phones');
    if (c.axis === 'emotion' && (c.value === 'negative' || c.value === 'low')) t.add('gloom');
  }
  return t;
}

// ------------------------------------------------------------------ village
export function buildVillage(S, effectiveFor) {
  const W = VW, H = VH; const solid = new Uint8Array(W * H); const kind = new Array(W * H).fill('grass');
  const set = (x, y, k) => { if (x >= 0 && y >= 0 && x < W && y < H) kind[y * W + x] = k; };
  const rect = (x, y, w, h, k) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, k); };
  const block = (x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (x + i < W && y + j < H) solid[(y + j) * W + x + i] = 1; };
  // roads
  rect(3, 12, 46, 2, 'path'); rect(3, 23, 46, 2, 'path'); rect(3, 32, 44, 2, 'path');
  rect(3, 12, 2, 22, 'path'); rect(46, 12, 2, 13, 'path'); rect(25, 9, 2, 25, 'path');
  rect(9, 11, 1, 1, 'path'); rect(24, 10, 1, 2, 'path'); rect(39, 11, 1, 1, 'path');
  rect(8, 22, 1, 1, 'path'); rect(42, 22, 1, 1, 'path');
  rect(19, 15, 14, 7, 'stone'); rect(25, 14, 2, 1, 'stone'); rect(25, 22, 2, 1, 'stone');
  // pond
  rect(44, 26, 5, 5, 'water'); rect(43, 27, 1, 3, 'water'); rect(49, 27, 1, 3, 'water');
  // lots ground
  LOTS.forEach((l, i) => { const g = S.groups.find(g => g.location === 'lot' + i); rect(l.x + 3, l.y + 5, 1, 0, 'path'); if (!g) rect(l.x + 1, l.y + 1, 5, 3, 'dirt'); });

  const r = A.rng(42);
  const ground = A.canvas(W * T, H * T); const gx = ground.getContext('2d');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = kind[y * W + x], X = x * T, Y = y * T;
    if (k === 'path') A.pathTile(gx, X, Y, r); else if (k === 'stone') A.stoneTile(gx, X, Y, r);
    else if (k === 'water') { A.waterTile(gx, X, Y, r); solid[y * W + x] = 1; } else if (k === 'dirt') A.dirtTile(gx, X, Y, r);
    else A.grassTile(gx, X, Y, r);
  }
  // soft edges where path meets grass
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = kind[y * W + x]; if (k !== 'grass') continue; const X = x * T, Y = y * T;
    const nb = (dx, dy) => { const kk = kind[(y + dy) * W + x + dx]; return kk === 'path' || kk === 'stone'; };
    if (y > 0 && nb(0, -1)) { A.px(gx, X, Y, T, 1, PAL.p0); for (let i = 0; i < T; i += 3) A.px(gx, X + i, Y + 1, 1, 1, PAL.g0); }
    if (y < H - 1 && nb(0, 1)) { A.px(gx, X, Y + T - 1, T, 1, PAL.g0); for (let i = 1; i < T; i += 4) A.px(gx, X + i, Y + T - 2, 2, 1, PAL.g3); }
    if (x > 0 && nb(-1, 0)) A.px(gx, X, Y, 1, T, PAL.p0);
    if (x < W - 1 && nb(1, 0)) A.px(gx, X + T - 1, Y, 1, T, PAL.g0);
    const kw = (dx, dy) => kind[(y + dy) * W + x + dx] === 'water';
    if (y < H - 1 && kw(0, 1)) A.px(gx, X, Y + T - 3, T, 3, PAL.s2);
    if (y > 0 && kw(0, -1)) A.px(gx, X, Y, T, 2, PAL.s2);
    if (x < W - 1 && kw(1, 0)) A.px(gx, X + T - 2, Y, 2, T, PAL.s2);
    if (x > 0 && kw(-1, 0)) A.px(gx, X, Y, 2, T, PAL.s2);
  }
  const props = []; const interact = [];
  const prop = (img, x, y, baseY, extra = {}) => props.push({ img, x, y, baseY: baseY ?? y + img.height, ...extra });

  // buildings
  const bspec = buildingSpecs(S, effectiveFor);
  for (const [id, L] of Object.entries(LOCATIONS)) {
    if (L.outdoor) continue;
    const spec = bspec[id]; const tags = spec.tags;
    const img = A.building(spec, { blinds: tags.has('blinds') });
    const px = L.x * T - 4, py = (L.y - spec.roofH) * T - 2;
    prop(img, px, py, (L.y + L.h) * T, { building: id, chimney: spec.chimney ? { x: L.x * T + spec.chimney, y: (L.y - spec.roofH) * T - 6 } : null, beacon: id === 'station' ? { x: L.x * T + L.w * T / 2, y: (L.y - spec.roofH) * T - 2 * T + 2 } : null });
    block(L.x, L.y, L.w, L.h); solid[(L.y + L.h - 1) * W + L.x + spec.door] = 0;
    interact.push({ id: 'door_' + id, type: 'door', loc: id, label: L.name, x: (L.x + spec.door + 0.5) * T, y: (L.y + L.h) * T + 2, r: 22, tags });
  }
  // custom houses / lots
  LOTS.forEach((l, i) => {
    const g = S.groups.find(g => g.location === 'lot' + i);
    if (g) {
      const tags = decorTags(effectiveFor(g.id).all);
      const spec = { w: 7, h: 5, roofH: 3, wall: i % 2 ? 'plank' : 'stucco', wallCol: i % 2 ? [PAL.k1, PAL.k2, PAL.k3] : [PAL.c0, PAL.c1, PAL.c2], roof: g.color || HOUSE_ROOFS[i], roofStyle: 'hip', door: 3, sign: 'house', windows: [{ x: 14, w: 14, kind: 'box' }, { x: 84, w: 14, kind: 'box' }] };
      const img = A.building(spec, { blinds: tags.has('blinds') });
      prop(img, l.x * T - 4, (l.y - 3) * T - 2, (l.y + 5) * T, { building: 'lot' + i });
      block(l.x, l.y, 7, 5); solid[(l.y + 4) * W + l.x + 3] = 0;
      interact.push({ id: 'door_lot' + i, type: 'door', loc: 'lot' + i, groupId: g.id, label: g.name, x: (l.x + 3.5) * T, y: (l.y + 5) * T + 2, r: 22, tags });
    } else {
      prop(A.fenceH(5 * T + 4), (l.x + 1) * T - 2, (l.y + 0.6) * T, (l.y + 1.4) * T);
      prop(A.signpost(), (l.x + 2.7) * T, (l.y + 2.2) * T, (l.y + 3.8) * T);
      block(l.x + 3, l.y + 2, 1, 2);
      interact.push({ id: 'lot' + i, type: 'lot', lot: i, label: 'Empty lot', x: (l.x + 3.5) * T, y: (l.y + 4.5) * T, r: 26 });
    }
  });
  // plaza
  const f = A.fountain(); prop(f, 24 * T - 0, 16.2 * T, 19.6 * T, { fountain: true }); block(24, 17, 4, 3);
  const unreadMail = S.mail.some(m => !m.read);
  prop(A.mailbox(unreadMail), 31 * T + 1, 14.6 * T, 16.2 * T, { mailbox: true }); block(31, 15, 1, 1);
  interact.push({ id: 'mailbox', type: 'mailbox', label: 'Mailbox', x: 31.5 * T, y: 16.6 * T, r: 22 });
  prop(A.noticeBoard(S.constraints.filter(c => c.active).length), 19.3 * T, 14.4 * T, 16.3 * T); block(19, 15, 2, 1);
  interact.push({ id: 'notice', type: 'notice', label: 'Notice board · requirements', x: 20.4 * T, y: 16.8 * T, r: 24 });
  prop(A.signpost(), 32.2 * T, 19 * T, 20.6 * T); block(32, 19, 1, 2);
  interact.push({ id: 'plazaBoard', type: 'conditions', groupId: 'g_plaza', label: 'Plaza conditions', x: 32.8 * T, y: 21.2 * T, r: 22 });
  [[23, 14], [28, 14], [23, 22], [28, 22], [8, 14], [40, 14], [16, 25], [36, 25]].forEach(([x, y]) => { const l = A.lamp(); prop(l, x * T + 3, y * T - 18, y * T + 15); block(x, y, 1, 1); });
  [[20, 20.4], [29.2, 20.4]].forEach(([x, y]) => prop(A.bench(), x * T, y * T, (y + 1) * T));
  // café terrace, studio easel, archive crates
  prop(A.furniture('roundTable', { col: PAL.k3 }), 10.6 * T, 21.4 * T, 22.7 * T); block(11, 21, 1, 1);
  prop(A.furniture('chair', { col: PAL.red }), 10 * T, 21.6 * T, 22.6 * T); prop(A.furniture('chair', { col: PAL.red }), 12.5 * T, 21.6 * T, 22.6 * T);
  prop(A.furniture('easel', { col: '#f3d9c2' }), 12.8 * T, 8.6 * T, 11 * T); block(13, 10, 1, 1);
  prop(A.crate(), 14.3 * T, 30 * T, 31 * T); prop(A.crate(), 14.3 * T, 30.9 * T, 31.9 * T); prop(A.crate(), 15.2 * T, 30.9 * T, 31.9 * T); block(14, 30, 2, 2);
  // trees
  const trees = [];
  for (let x = 0; x < W; x += 2) { trees.push([x, -0.6, 'pine']); trees.push([x + 1, 0.7]); trees.push([x, 34.6]); }
  for (let y = 2; y < H - 1; y += 2) { trees.push([-0.4, y, 'pine']); trees.push([W - 1.4, y, 'pine']); trees.push([0.8, y + 1]); trees.push([W - 2.4, y + 1]); }
  [[15, 3], [16.5, 8], [14, 10.2], [30, 3.4], [31.6, 7.8], [46, 4], [48, 9], [15, 16], [16, 20], [36.5, 17.2], [35.6, 20.6], [17, 28.6], [16.4, 34], [43, 34.4], [49.3, 22], [31.5, 10.4], [19, 8], [44.8, 13.8], [2.4, 6], [2.6, 27.5], [40.5, 31.4], [33.6, 15.5]].forEach(p => trees.push(p));
  trees.forEach(([x, y, k], i) => {
    const tk = k || ['oak', 'oak', 'blossom', 'fruit', 'oak', 'autumn'][i % 6];
    const tx = Math.round(x), ty = Math.round(y + 2);
    if (tx >= 0 && ty >= 0 && tx < W && ty < H && kind[ty * W + tx] !== 'grass' && y > 1 && y < H - 2 && x > 1 && x < W - 3) return;
    const img = A.tree(tk, i * 7 + 3); prop(img, x * T - 1, y * T, y * T + 42);
    if (tx >= 0 && ty >= 0 && tx < W && ty < H) solid[ty * W + tx] = 1;
  });
  // flowers & bushes
  const fr = A.rng(7);
  for (let i = 0; i < 70; i++) { const x = 2 + (fr() * (W - 4)) | 0, y = 2 + (fr() * (H - 4)) | 0; if (kind[y * W + x] === 'grass' && !solid[y * W + x]) A.flowerPatch(gx, x * T, y * T, fr); }
  [[5.2, 10.4], [12, 10.6], [20, 9.6], [27.6, 9.6], [34, 10.2], [44.2, 10.6], [4.6, 21.4], [13.4, 21.2], [5.6, 31.4], [13.2, 31.4], [39, 21.4], [46.4, 21.2], [33.6, 13.9], [18, 13.9]].forEach(([x, y], i) => prop(A.bush(i * 11, true), x * T, y * T, (y + 0.9) * T));
  [[45, 25.2], [49.6, 30], [43, 31]].forEach(([x, y], i) => prop(A.rock(i), x * T, y * T, (y + 0.7) * T));

  return { id: 'village', name: 'Village', w: W, h: H, ground, solid, props, interact, outdoor: true, specs: bspec,
    residentSpots: { g_plaza: [[21.5, 17.6], [29.8, 17.2], [22.4, 20.4]] },
    gather: { g_plaza: { x: 25.9 * T, y: 21.3 * T } } };
}

export function buildingSpecs(S, effectiveFor) {
  const tags = id => { const g = S.groups.find(g => g.location === id); return decorTags(g ? effectiveFor(g.id).all : []); };
  const none = new Set();
  return {
    studio: { w: 7, h: 5, roofH: 3, wall: 'plank', wallCol: [PAL.k1, PAL.k2, PAL.k3], roof: 'teal', door: 3, sign: 'pencil', tags: none,
      windows: [{ x: 8, w: 28, h: 16, y: 8 }, { x: 82, w: 18, kind: 'box' }],
      extras: (x, ox, oy, W, H, wt, b) => { A.px(x, ox + 4, oy + b - 6, 32, 2, PAL.k0); } },
    office: { w: 7, h: 5, roofH: 3, wall: 'brick', wallCol: [PAL.brickD, PAL.brick, PAL.brickL], roof: 'slate', door: 3, sign: 'star', trim: PAL.c3, tags: none,
      windows: [{ x: 10, w: 16, kind: 'arch', y: 12 }, { x: 86, w: 16, kind: 'arch', y: 12 }],
      extras: (x, ox, oy, W, H, wt, b) => { for (let i = 0; i < 18; i++) A.px(x, ox + 2 + (i % 3), oy + wt + i * 2, 2, 2, i % 2 ? '#4f8452' : '#6aa25f'); } },
    library: { w: 9, h: 6, roofH: 3, wall: 'stone', wallCol: [PAL.s1, PAL.s2, PAL.s3], roof: 'slate', door: 4, sign: 'book', signCol: PAL.slateL, tags: tags('library'),
      windows: [{ x: 10, w: 14, h: 20, kind: 'arch', y: 14 }, { x: 34, w: 14, h: 20, kind: 'arch', y: 14 }, { x: 96, w: 14, h: 20, kind: 'arch', y: 14 }, { x: 120, w: 14, h: 20, kind: 'arch', y: 14 }],
      extras: (x, ox, oy, W, H, wt, b) => { const cx = ox + 4 * T; [cx - 10, cx + 24].forEach(c => { A.px(x, c, oy + wt + 4, 6, b - wt - 6, PAL.s4); A.px(x, c + 4, oy + wt + 4, 2, b - wt - 6, PAL.s2); A.px(x, c - 1, oy + wt + 2, 8, 3, PAL.s3); }); } },
    cafe: { w: 8, h: 5, roofH: 3, wall: 'timber', wallCol: [PAL.c0, PAL.c1, PAL.c2], roof: 'red', door: 3, sign: 'cup', chimney: 98, tags: tags('cafe'),
      windows: [{ x: 10, w: 22, h: 14, y: 22 }, { x: 92, w: 22, h: 14, y: 22 }],
      extras: (x, ox, oy, W, H, wt, b, c) => { [[6, 30], [88, 30]].forEach(([ax, aw]) => { for (let i = 0; i < aw; i += 4) A.px(x, ox + ax + i, oy + wt + 14, 4, 6, (i / 4) % 2 ? PAL.cream : PAL.red); A.px(x, ox + ax, oy + wt + 20, aw, 1, PAL.redD); }); } },
    station: { w: 6, h: 6, roofH: 4, wall: 'stone', wallCol: [PAL.s0, PAL.s1, PAL.s2], roof: 'copper', roofStyle: 'dome', door: 2, sign: 'globe', tags: none,
      windows: [{ x: 12, w: 12, y: 10 }, { x: 70, w: 12, y: 10 }],
      extras: (x, ox, oy, W, H, wt, b) => { const cx = ox + W / 2; A.px(x, cx - 10, oy + wt + 4, 20, 20, PAL.cream); A.px(x, cx - 8, oy + wt + 6, 16, 16, '#33515a'); A.px(x, cx - 1, oy + wt + 8, 2, 7, '#7fd6a8'); A.px(x, cx, oy + wt + 14, 5, 2, '#7fd6a8'); } },
    archive: { w: 8, h: 5, roofH: 3, wall: 'stone', wallCol: [PAL.s0, PAL.s1, PAL.s2], roof: 'mustard', roofStyle: 'hip', door: 4, doorW: 20, doorCol: PAL.k1, sign: 'box', tags: none,
      windows: [{ x: 12, w: 12, h: 8, y: 8 }, { x: 40, w: 12, h: 8, y: 8 }, { x: 88, w: 12, h: 8, y: 8 }, { x: 104, w: 12, h: 8, y: 8 }] },
  };
}

// ------------------------------------------------------------------ interiors
export const ROOM_W = 20, ROOM_H = 13;

export function buildInterior(loc, S, eff, extra = {}) {
  const W = ROOM_W, H = ROOM_H; const solid = new Uint8Array(W * H);
  for (let x = 0; x < W; x++) { for (let y = 0; y < 3; y++) solid[y * W + x] = 1; solid[(H - 1) * W + x] = 1; }
  for (let y = 0; y < H; y++) { solid[y * W] = 1; solid[y * W + W - 1] = 1; }
  solid[(H - 1) * W + 10] = 0; solid[(H - 1) * W + 9] = 0;
  const isLot = loc.startsWith('lot');
  const group = S.groups.find(g => g.location === loc);
  const tags = decorTags(group ? eff(group.id).all : []);
  const lotIdx = isLot ? +loc.slice(3) : -1;
  const style = {
    cafe: { floor: 'wood', wall: 'cream' }, library: { floor: 'darkwood', wall: 'blue' }, studio: { floor: 'wood', wall: 'wood' },
    office: { floor: 'carpet', wall: 'green' }, station: { floor: 'stone', wall: 'stone' }, archive: { floor: 'tile', wall: 'stone' },
  }[loc] || { floor: 'wood', wall: ({ plum: 'plum', moss: 'green', rose: 'rose', copper: 'blue', teal: 'green', mustard: 'mustard' })[group?.color] || 'cream' };
  const r = A.rng(loc.length * 13 + 5);
  const ground = A.canvas(W * T, H * T); const gx = ground.getContext('2d');
  gx.fillStyle = '#1f1a24'; gx.fillRect(0, 0, W * T, H * T);
  for (let y = 3; y < H - 1; y++) for (let x = 1; x < W - 1; x++) A.floorTile(gx, x * T, y * T, style.floor, r);
  A.wallStrip(gx, T, 0, (W - 2) * T, 3 * T, style.wall);
  A.px(gx, T, 3 * T, (W - 2) * T, 3, 'rgba(0,0,0,0.18)');
  A.px(gx, 9 * T, (H - 1) * T, 2 * T, T, '#2a2230'); A.px(gx, 9 * T + 2, (H - 1) * T, 2 * T - 4, 4, PAL.k2);
  gx.drawImage(A.furniture('rug', { w: 40, h: 18, col: '#9c5a48' }), 8 * T + 12, (H - 2) * T - 2);

  const props = [], interact = [];
  const add = (kind, opt, x, y, solidRect, extraProps = {}) => {
    const img = kind instanceof HTMLCanvasElement ? kind : A.furniture(kind, opt || {});
    const p = { img, x, y, baseY: y + img.height, ...extraProps }; props.push(p);
    if (solidRect) { const [sx, sy, sw, sh] = solidRect; for (let j = sy; j < sy + sh; j++) for (let i = sx; i < sx + sw; i++) if (i >= 0 && j >= 0 && i < W && j < H) solid[j * W + i] = 1; }
    return p;
  };
  const wall = (kind, opt, x, y) => { const img = A.furniture(kind, opt || {}); gx.drawImage(img, x, y); return img; };
  const boardAt = (x, y, chalk = true, notes) => { wall('board', { chalk, w: 40, notes }, x, y); interact.push({ id: 'board', type: 'conditions', groupId: group?.id, label: 'Conditions board', x: x + 20, y: 3 * T + 10, r: 26 }); };
  let spots = [], gather = null, npcs = [];

  if (loc === 'cafe') {
    wall('window', { w: 30, blinds: tags.has('blinds') }, 2 * T, 10); wall('window', { w: 30, blinds: tags.has('blinds') }, 14 * T, 10);
    boardAt(8 * T + 4, 8, true);
    add('counter', { w: 90 }, 1.2 * T, 3.1 * T, [1, 3, 6, 2]); add('espresso', {}, 2 * T, 2.6 * T);
    add('roundTable', {}, 6 * T, 6.3 * T, [6, 7, 2, 1]); add('roundTable', {}, 11.4 * T, 5.6 * T, [12, 6, 2, 1]); add('roundTable', {}, 14.5 * T, 8.6 * T, [15, 9, 2, 1]);
    add('chair', { col: PAL.red }, 5.2 * T, 6.6 * T); add('chair', { col: PAL.red }, 8.1 * T, 6.6 * T); add('chair', { col: PAL.red }, 13.4 * T, 5.9 * T); add('chair', { col: PAL.red }, 17.2 * T, 8.9 * T);
    add('plant', {}, 17.6 * T, 3.1 * T, [18, 3, 1, 1]); add('plant', {}, 1.2 * T, 10 * T, [1, 10, 1, 1]);
    spots = [[5.4, 8.1], [12.6, 7.5], [16.1, 10.4]]; gather = { x: 11.6 * T, y: 7.6 * T, table: { x: 11.4 * T, y: 5.6 * T } };
  } else if (loc === 'library') {
    for (let i = 0; i < 4; i++) add('shelf', { w: 34, seed: i + 2 }, (1.2 + i * 2.3) * T, 0.6 * T, null);
    for (let i = 0; i < 3; i++) add('shelf', { w: 34, seed: i + 9 }, (12.4 + i * 2.3) * T, 0.6 * T, null);
    boardAt(9.6 * T, 12, false, 3);
    add('longTable', {}, 6.5 * T, 6 * T, [7, 6, 4, 2]); add('chair', { col: PAL.k1 }, 7 * T, 4.8 * T); add('chair', { col: PAL.k1 }, 9.6 * T, 4.8 * T);
    add('desk', { w: 48, lamp: true, papers: true }, 14 * T, 6.6 * T, [14, 7, 3, 1]); add('globe', {}, 2 * T, 7 * T, [2, 7, 1, 1]); add('plant', {}, 17.5 * T, 10 * T, [17, 10, 1, 1]);
    spots = [[7.4, 8.4], [11.6, 7.2], [15.4, 9.4]]; gather = { x: 9 * T, y: 9 * T, table: { x: 8.6 * T, y: 6 * T } };
  } else if (loc === 'studio') {
    wall('window', { w: 46 }, 2 * T, 8);
    const pin = wall('board', { w: 56, notes: 0 }, 11 * T, 6);
    extra.pinboard = { x: 11 * T, y: 6, w: 56, h: 30 };
    add('workbench', {}, 7.5 * T, 5.4 * T, [8, 6, 4, 1]); interact.push({ id: 'workbench', type: 'studio', label: 'Workbench · open the studio', x: 9.5 * T, y: 7.8 * T, r: 30 });
    add('drafting', {}, 2 * T, 7 * T, [2, 8, 2, 1]); add('drafting', {}, 15 * T, 7 * T, [15, 8, 2, 1]); add('easel', { col: '#f3d9c2' }, 16.8 * T, 3.4 * T, [17, 4, 1, 2]);
    add('plant', {}, 1.2 * T, 3.1 * T, [1, 3, 1, 1]); add('stack', {}, 5.2 * T, 3.3 * T, null);
  } else if (loc === 'office') {
    add('shelf', { w: 34, seed: 21 }, 1.4 * T, 0.6 * T); add('shelf', { w: 34, seed: 22 }, 3.6 * T, 0.6 * T);
    interact.push({ id: 'shelf', type: 'kb', label: 'Bookshelf · research Wren draws on', x: 3.4 * T, y: 3.6 * T, r: 28 });
    wall('board', { w: 48, notes: Math.min(12, S.insights.length) }, 12 * T, 8);
    interact.push({ id: 'whiteboard', type: 'notebook', label: 'Whiteboard · your insights', x: 13.5 * T, y: 3.6 * T, r: 28 });
    wall('window', { w: 30 }, 8 * T, 10);
    add('desk', { w: 64, lamp: true, papers: true }, 7.5 * T, 4.6 * T, [8, 5, 4, 1]);
    add('sofa', { col: PAL.plum }, 13.6 * T, 8.4 * T, [14, 9, 3, 1]); add('plant', {}, 17.6 * T, 3.2 * T, [17, 3, 1, 1]); add('plant', {}, 1.3 * T, 10 * T, [1, 10, 1, 1]);
    gx.drawImage(A.furniture('rug', { w: 80, h: 36, col: '#5c7a52' }), 6 * T, 7 * T);
    npcs.push({ id: 'wren', at: [9.6, 4.6] });
  } else if (loc === 'station') {
    wall('mapScreen', {}, 7.6 * T, 2); wall('window', { w: 24 }, 2 * T, 10); wall('window', { w: 24 }, 16 * T, 10);
    add('console', {}, 7.4 * T, 4.4 * T, [7, 5, 4, 1]); interact.push({ id: 'console', type: 'world', label: 'Console · global conditions & project', x: 9.2 * T, y: 7 * T, r: 30 });
    add('globe', {}, 3 * T, 6 * T, [3, 6, 1, 1]); add('plant', {}, 16.6 * T, 7 * T, [16, 7, 1, 1]); add('desk', { w: 40, papers: true }, 13 * T, 9 * T, [13, 9, 3, 1]);
  } else if (loc === 'archive') {
    for (let i = 0; i < 5; i++) add('cabinet', {}, (1.3 + i * 1.4) * T, 1.2 * T);
    add('shelf', { w: 40, seed: 31 }, 12 * T, 0.6 * T); add('shelf', { w: 40, seed: 32 }, 15 * T, 0.6 * T);
    add('desk', { w: 56, papers: true, lamp: true }, 7.6 * T, 6 * T, [8, 6, 3, 1]); interact.push({ id: 'desk', type: 'archive', label: 'Reading desk · research history', x: 9.4 * T, y: 8.6 * T, r: 30 });
    add('oldpc', {}, 15.4 * T, 5.4 * T, [15, 6, 2, 1]); interact.push({ id: 'pc', type: 'classic', label: 'Report terminal · full UT report', x: 16.2 * T, y: 7.8 * T, r: 28 });
    add('boxes', {}, 2 * T, 8.6 * T, [2, 9, 2, 1]); add('plant', {}, 17.6 * T, 10 * T, [17, 10, 1, 1]);
  } else if (isLot) {
    wall('window', { w: 28, blinds: tags.has('blinds') }, 3 * T, 10); wall('window', { w: 28, blinds: tags.has('blinds') }, 14 * T, 10);
    boardAt(8.6 * T, 8, false, 2);
    add('sofa', { col: A.ROOF_STYLES[group?.color]?.[1] || PAL.teal }, 2 * T, 4 * T, [2, 4, 3, 1]);
    add('roundTable', {}, 9.2 * T, 6.6 * T, [9, 7, 2, 1]); add('plant', {}, 17.6 * T, 3.2 * T, [17, 3, 1, 1]); add('plant', {}, 1.2 * T, 10 * T, [1, 10, 1, 1]);
    gx.drawImage(A.furniture('rug', { w: 96, h: 48, col: '#8a6a7a' }), 6 * T, 6 * T);
    spots = [[4.6, 6.8], [13.4, 7.6], [7.2, 9.8]]; gather = { x: 9.6 * T, y: 8.8 * T, table: { x: 9.2 * T, y: 6.6 * T } };
  }

  // Condition-driven environment (metaphors that mirror the real AI context)
  if (group) {
    if (tags.has('clock')) wall('clock', {}, 5.6 * T, 14);
    if (tags.has('finePrint')) wall('poster', { col: '#c9c1b2', w: 20, h: 26 }, 15.4 * T, 8);
    if (tags.has('guide')) wall('board', { chalk: true, w: 30 }, 4 * T, 10);
    if (tags.has('reports')) { add('stack', {}, 4.2 * T, 4.4 * T); add('stack', {}, 16.4 * T, 5.2 * T); }
    if (tags.has('clutter')) { add('boxes', {}, 15.6 * T, 10 * T, [16, 10, 2, 1]); add('stack', {}, 3.4 * T, 10.3 * T); add('crate', {}, 12.2 * T, 10.5 * T); }
    if (tags.has('questions')) wall('questions', {}, 12.4 * T, 14);
    if (tags.has('sale')) { wall('banner', { w: 96 }, 5 * T, 2); add('coinjar', {}, 3 * T, 3.3 * T); }
    if (tags.has('welcome')) gx.drawImage(A.furniture('banner', { w: 64 }), 8 * T, 3 * T + 4);
    if (tags.has('phones')) { add('phone', {}, 6.4 * T, 6.5 * T); add('phone', {}, 11.8 * T, 5.7 * T); }
    if (tags.has('oldVersion')) extra.oldFrame = { x: 16 * T + 4, y: 6 };
  }
  return { id: loc, name: group ? group.name : LOCATIONS[loc]?.name, w: W, h: H, ground, solid, props, interact, tags, group,
    spawn: { x: 10 * T, y: (H - 2) * T + 6 }, exit: { x: 10 * T, y: (H - 1) * T + 6 },
    residentSpots: group ? { [group.id]: spots } : {}, gather: group && gather ? { [group.id]: gather } : {}, npcs, extra };
}

export function doorOf(loc) {
  if (loc.startsWith('lot')) { const l = LOTS[+loc.slice(3)]; return { x: (l.x + 3.5) * T, y: (l.y + 5.6) * T }; }
  const L = LOCATIONS[loc]; if (L.outdoor) return { x: 25.9 * T, y: 22.6 * T };
  const doorCol = { studio: 3, office: 3, library: 4, cafe: 3, station: 2, archive: 4 }[loc];
  return { x: (L.x + doorCol + 0.5) * T, y: (L.y + L.h + 0.6) * T };
}
