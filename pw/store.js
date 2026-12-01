// PERSPECTIVE — persistent project state (IndexedDB).
// Images live in their own object store; everything else is one state record.

const DB = 'perspective', VER = 1;
let db = null;
const images = new Map(); // designId -> dataURL (original upload or rendered revision)
const listeners = new Set();
export const uid = (p = 'id') => p + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('kv'); d.createObjectStore('images'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const tx = (store, mode, fn) => new Promise((res, rej) => { const t = db.transaction(store, mode); const s = t.objectStore(store); const out = fn(s); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); });

const PREFERS_REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function defaultState() {
  const groups = [
    { id: 'g_cafe', location: 'cafe', kind: 'novice', name: 'Novice Café', color: 'red',
      traits: 'People with little familiarity with this product category or domain. They rely on everyday language and visible cues, and have no habits with this product yet.',
      purpose: 'Find what a first-time, low-knowledge user misreads or misses.',
      conditions: [
        { id: uid('c'), label: 'First-time experience', detail: 'Has never used this product before', axis: 'familiarity', value: 'new', source: 'preset' },
        { id: uid('c'), label: 'Low trust', detail: 'Wary of being misled; checks for catches before committing', axis: 'trust', value: 'low', source: 'preset' },
      ], overrides: [], residents: ['r_mina', 'r_theo', 'r_ana'] },
    { id: 'g_library', location: 'library', kind: 'expert', name: 'Expert Library', color: 'slate',
      traits: 'People with advanced domain knowledge and established expectations from comparable tools. They notice imprecise numbers and missing detail.',
      purpose: 'Find where the design falls short of an informed user’s expectations for accuracy and depth.',
      conditions: [
        { id: uid('c'), label: 'More product options', detail: 'Is weighing this against several comparable products and plans', axis: 'complexity', value: 'complex', source: 'preset' },
      ], overrides: [], residents: ['r_haruki', 'r_priya', 'r_lena'] },
    { id: 'g_plaza', location: 'plaza', kind: 'returning', name: 'Returning Users’ Plaza', color: 'mustard',
      traits: 'People who have used the current or an earlier version of this product regularly. They have learned habits and know where things used to be.',
      purpose: 'Find transition friction: what breaks for people who already know the product.',
      conditions: [
        { id: uid('c'), label: 'Familiar with previous version', detail: 'Uses the current live version several times a month', axis: 'familiarity', value: 'familiar', source: 'preset' },
        { id: uid('c'), label: 'Time pressure', detail: 'Has about a minute and wants to get the usual task done', axis: 'time', value: 'pressure', source: 'preset' },
      ], overrides: [], residents: ['r_jun', 'r_rosa', 'r_sam'] },
  ];
  const R = (id, name, groupId, seed, palette) => ({ id, name, groupId, seed, palette, profile: null, conditions: [], memory: { sessions: [] }, createdAt: Date.now() });
  const residents = [
    R('r_mina', 'Mina', 'g_cafe', 'mina-7', 'warm'), R('r_theo', 'Theo', 'g_cafe', 'theo-3', 'earth'), R('r_ana', 'Ana', 'g_cafe', 'ana-11', 'bright'),
    R('r_haruki', 'Haruki', 'g_library', 'haruki-2', 'cool'), R('r_priya', 'Priya', 'g_library', 'priya-5', 'muted'), R('r_lena', 'Lena', 'g_library', 'lena-9', 'cool'),
    R('r_jun', 'Jun', 'g_plaza', 'jun-4', 'bright'), R('r_rosa', 'Rosa', 'g_plaza', 'rosa-8', 'warm'), R('r_sam', 'Sam', 'g_plaza', 'sam-6', 'earth'),
  ];
  return {
    version: 1,
    project: { name: 'Untitled project', goal: '', context: '' },
    settings: { reducedMotion: PREFERS_REDUCED, useBuiltin: false, rag: true, introDone: false },
    designs: [], selected: [], baselineDesignId: null,
    global: [], groups, residents,
    constraints: [], mail: [], mailTriggers: {},
    experiments: [], insights: [], research: [],
    mentor: { history: [] },
    player: { scene: 'village', x: 25.5 * 16, y: 26 * 16, dir: 0 },
    tips: {}, lots: {},
  };
}

export const store = {
  state: null,
  async init() {
    db = await open();
    const saved = await tx('kv', 'readonly', s => s.get('state'));
    this.state = saved ? migrate(saved) : defaultState();
    const keys = await tx('images', 'readonly', s => s.getAllKeys());
    const vals = await tx('images', 'readonly', s => s.getAll());
    keys.forEach((k, i) => images.set(k, vals[i]));
    return this.state;
  },
  image(id) { return images.get(id); },
  async putImage(id, dataUrl) { images.set(id, dataUrl); await tx('images', 'readwrite', s => s.put(dataUrl, id)); },
  async delImage(id) { images.delete(id); await tx('images', 'readwrite', s => s.delete(id)); },
  _t: null,
  save(reason) {
    clearTimeout(this._t);
    this._t = setTimeout(() => tx('kv', 'readwrite', s => s.put(this.state, 'state')).catch(e => console.error('save failed', e)), 250);
    listeners.forEach(fn => { try { fn(reason); } catch (e) { console.error(e); } });
  },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  async exportAll() { return { state: this.state, images: Object.fromEntries(images) }; },
  async importAll(obj) {
    if (!obj || !obj.state) throw new Error('Not a PERSPECTIVE backup file.');
    this.state = migrate(obj.state);
    await tx('images', 'readwrite', s => s.clear()); images.clear();
    for (const [k, v] of Object.entries(obj.images || {})) await this.putImage(k, v);
    await tx('kv', 'readwrite', s => s.put(this.state, 'state'));
  },
  async reset() { await tx('images', 'readwrite', s => s.clear()); images.clear(); this.state = defaultState(); await tx('kv', 'readwrite', s => s.put(this.state, 'state')); },
  // helpers
  design(id) { return this.state.designs.find(d => d.id === id); },
  group(id) { return this.state.groups.find(g => g.id === id); },
  groupAt(loc) { return this.state.groups.find(g => g.location === loc); },
  resident(id) { return this.state.residents.find(r => r.id === id); },
  residentsOf(gid) { const g = this.group(gid); return g ? g.residents.map(id => this.resident(id)).filter(Boolean) : []; },
};

function migrate(s) {
  const d = defaultState();
  for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
  s.settings = { ...d.settings, ...s.settings };
  return s;
}
