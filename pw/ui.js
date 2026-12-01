// PERSPECTIVE — HUD, inventory, proximity prompts, session strip, toasts, tips.
import { store } from './store.js';
import * as R from './research.js';
import * as A from './art.js';
import { LOCATIONS, LOTS, doorOf } from './world.js';
import { loadImg, get } from './api.js';
import { wait } from './engine.js';

export const $ = (s, el = document) => el.querySelector(s);
export const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') el.className = v; else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v; else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
};
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const LOOK_OF = r => A.lookFromSeed(r.seed, { palette: r.palette });
export const WREN_LOOK = { skin: '#e7b891', hair: '#c9c4bd', style: 'bun', shirt: '#5c7a52', pants: '#3a3f52', acc: 'glasses', accent: '#f2c14e' };
export function portraitEl(look, mood, size = 96) { const c = A.portrait(look, mood); c.className = 'portrait-cv'; c.style.width = size + 'px'; c.style.height = size + 'px'; return c; }

const KIND_LABEL = { first_look: 'First look', compare: 'Comparison', followup: 'Follow-up', transition: 'Update (transition)', chat: 'Conversation' };
export { KIND_LABEL };

export class UI {
  constructor() {
    this.promptTarget = null; this.prompt = null; this.thumbs = new Map(); this.session = null; this.modalOpen = 0;
    this.hud = $('#hud'); this.build();
    R.hooks.toast = (m, kind) => this.toast(m, kind);
    R.hooks.ask = (o) => this.ask(o);
    R.hooks.tip = (t) => this.tip(t);
    R.hooks.progress = (gid, what) => this.progress(gid, what);
    store.on(reason => this.onState(reason));
  }
  get S() { return store.state; }

  // ---------------------------------------------------------------- shell
  build() {
    this.hud.innerHTML = '';
    this.place = h('div', { class: 'place' }); this.hud.append(this.place);
    const btn = (id, label, key, icon, fn) => h('button', { class: 'hbtn', id, title: `${label} (${key})`, 'aria-label': label, onclick: fn }, h('span', { class: 'ico', html: icon }), h('span', { class: 'hl' }, label), h('kbd', {}, key));
    this.trustBtn = h('button', { class: 'hbtn trust-sw', id: 'b-trust', role: 'switch', title: 'Low trust: the whole market is wary (it rains). Applies to every place.', onclick: () => { R.setLowTrust(!R.lowTrustOn()); this.renderTrust(); } },
      h('span', { class: 'ico', html: ICONS.rain }), h('span', { class: 'hl' }, 'Low trust'), h('span', { class: 'sw' }, h('i')));
    this.right = h('div', { class: 'hud-right' }, this.trustBtn,
      btn('b-map', 'Map', 'M', ICONS.map, () => this.panels.map()),
      btn('b-notebook', 'Notebook', 'N', ICONS.book, () => this.panels.notebook()),
      btn('b-help', 'Guide', '?', ICONS.help, () => this.panels.help()),
      btn('b-settings', 'Settings', ',', ICONS.gear, () => this.panels.settings()));
    this.hud.append(this.right);
    this.nbCount = h('span', { class: 'count' }); $('#b-notebook', this.right).append(this.nbCount);
    this.inv = h('div', { class: 'inventory', role: 'toolbar', 'aria-label': 'Design inventory' }); this.hud.append(this.inv);
    this.carry = h('div', { class: 'carry-label' }); this.hud.append(this.carry);
    this.promptEl = h('div', { class: 'prompt', role: 'group' }); document.body.append(this.promptEl);
    this.strip = h('div', { class: 'session-strip' }); this.hud.append(this.strip);
    this.toasts = h('div', { class: 'toasts', 'aria-live': 'polite' }); document.body.append(this.toasts);
    this.tipEl = h('div', { class: 'tip' }); document.body.append(this.tipEl);
    this.file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', multiple: true, style: 'display:none', onchange: e => this.importFiles([...e.target.files]) }); document.body.append(this.file);
    // global keys
    // Every key shown on screen works, also while a panel (map, notebook, guide, settings) is
    // open: the same key closes it, another panel key switches, a number closes it and travels.
    // Text fields, confirmation dialogs and interviews keep their keys.
    const PANEL = { m: 'map', n: 'notebook', '?': 'help', ',': 'settings' };
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const k = e.key === '/' && e.shiftKey ? '?' : e.key.toLowerCase();
      const blocking = document.querySelector('.modal-wrap, .scene-wrap, .intro');
      const sheet = [...document.querySelectorAll('.sheet-wrap')].pop();
      if (blocking || (this.modalOpen > 0 && !sheet)) return;
      if (PANEL[k]) {
        e.preventDefault();
        if (sheet && sheet._hot === k) { sheet._close(); return; }
        this.panels[PANEL[k]]();
        const w = [...document.querySelectorAll('.sheet-wrap')].pop(); if (w) w._hot = k;
        return;
      }
      if (/^[1-9]$/.test(k)) { const loc = this.locByKey(k); if (loc) { e.preventDefault(); if (sheet) sheet._close(); this.game.travel(loc); } return; }
      if (sheet) return;
      if (k === 'h') this.promptAction('group');
    });
    addEventListener('keydown', e => { if (e.key === 'Escape') this.closeTop(); });
    // drag & drop files anywhere
    const dz = h('div', { class: 'dropzone' }, h('div', {}, h('b', {}, 'Drop to add to your inventory'), h('span', {}, 'PNG, JPG or WebP screenshots')));
    document.body.append(dz);
    addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); dz.classList.add('on'); } });
    addEventListener('dragleave', e => { if (!e.relatedTarget) dz.classList.remove('on'); });
    addEventListener('drop', e => { dz.classList.remove('on'); const f = [...(e.dataTransfer.files || [])].filter(f => f.type.startsWith('image/')); if (f.length) { e.preventDefault(); this.importFiles(f); } });
    addEventListener('paste', e => { if (this.capturing(e, true)) return; const f = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/')); if (f.length) this.importFiles(f); });
  }
  locByKey(k) { const e = Object.entries(LOCATIONS).find(([, L]) => L.key === k); if (e) return e[0]; const i = +k - 8; const g = this.S.groups.find(g => g.location === 'lot' + i); return g ? g.location : null; }
  capturing(e, paste) { const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable || t.tagName === 'SELECT')) return true; if (this.modalOpen > 0 && !paste) return true; return false; }

  renderTrust() { const on = R.lowTrustOn(); this.trustBtn.classList.toggle('on', on); this.trustBtn.setAttribute('aria-checked', String(on)); this.trustBtn.hidden = this.game?.sceneId !== 'village'; }
  onScene(id, scene) {
    this.session = null; this.renderStrip(); this.renderPlace(); this.renderTrust?.();
    if (id === 'village') this.place.classList.add('village'); else this.place.classList.remove('village');
  }
  onState(reason) {
    if (['designs', 'selected'].includes(reason)) this.renderInventory();
    if (['conditions', 'groups', 'designs'].includes(reason)) { this.renderPlace(); this.renderTrust(); }
    this.nbCount.textContent = this.S.insights.length || '';
    if (['conditions', 'constraints', 'mail', 'groups', 'baseline'].includes(reason) && this.game) this.game.rebuild();
  }

  renderPlace() {
    if (!this.game?.scene) return; const id = this.game.sceneId; const sc = this.game.scene;
    const L = LOCATIONS[id]; const g = sc.group;
    const name = id === 'village' ? (this.nearLocName || 'Perspective') : (g ? g.name : L?.name);
    const hint = id === 'village' ? (this.nearLocName ? LOCATIONS[Object.keys(LOCATIONS).find(k => LOCATIONS[k].name === this.nearLocName)]?.hint || '' : 'Enjoyable user testing tool') : (g ? g.purpose || g.traits : L?.hint);
    this.place.innerHTML = '';
    this.place.append(h('div', { class: 'pl-name' }, name), h('div', { class: 'pl-hint' }, hint));
    const chips = h('div', { class: 'pl-chips' });
    // Low trust shows as the HUD switch and the rain, not a chip
    const glob = this.S.global.filter(c => c.axis !== 'trust'); if (glob.length) chips.append(h('button', { class: 'chip world', onclick: () => this.panels.world() }, 'World · ' + glob.map(c => c.label).join(', ')));
    if (g) { const e = R.effective(g.id); e.group.forEach(c => chips.append(h('button', { class: 'chip', onclick: () => this.panels.conditions(g.id) }, c.label))); if (!e.group.length) chips.append(h('button', { class: 'chip ghost', onclick: () => this.panels.conditions(g.id) }, 'Baseline conditions · edit'));
      const k = e.constraints.length; if (k) chips.append(h('button', { class: 'chip req', onclick: () => this.panels.notice() }, `${k} requirement${k > 1 ? 's' : ''}`)); }
    if (chips.children.length) this.place.append(chips);
  }

  // ---------------------------------------------------------------- inventory
  async renderInventory() {
    const st = this.S; this.inv.innerHTML = '';
    const sorted = [...st.designs].sort((a, b) => (a.rootId === b.rootId ? a.version - b.version : a.createdAt - b.createdAt));
    for (const d of sorted) {
      const sel = st.selected.includes(d.id);
      const slot = h('button', { class: 'slot' + (sel ? ' sel' : '') + (d.kind === 'revision' ? ' rev' : ''), draggable: 'true', title: `${d.name}${d.version > 1 ? ' · v' + d.version : ''}\nClick to carry · Shift-click to carry several · Right-click for more`,
        onclick: e => this.toggleSelect(d.id, e.shiftKey || e.metaKey), oncontextmenu: e => { e.preventDefault(); this.slotMenu(d, e); },
        ondragstart: e => { e.dataTransfer.setData('text/design', d.id); e.dataTransfer.effectAllowed = 'copy'; } },
        h('img', { src: d.thumb, alt: '' }), h('span', { class: 'sname' }, d.name),
        d.version > 1 ? h('span', { class: 'ver' }, 'v' + d.version) : null,
        st.baselineDesignId === d.id ? h('span', { class: 'live', title: 'Current live version' }, 'LIVE') : null,
        d.status === 'reading' ? h('span', { class: 'reading', title: 'Mapping regions…' }) : null);
      this.inv.append(slot);
      if (!this.thumbs.has(d.id)) loadImg(d.thumb).then(i => this.thumbs.set(d.id, i));
    }
    this.inv.append(h('button', { class: 'slot add', title: 'Add designs (or drop / paste screenshots anywhere)', onclick: () => this.file.click() }, h('span', { html: ICONS.plus }), h('span', { class: 'sname' }, 'Add')));
    if (!st.designs.length) this.inv.append(h('button', { class: 'slot add samples', title: 'Load four sample designs to try things out', onclick: () => this.loadSamples() }, h('span', { class: 'big' }, '✦'), h('span', { class: 'sname' }, 'Samples')));
    const sel = st.selected.map(id => store.design(id)).filter(Boolean);
    this.carry.innerHTML = sel.length ? `<span>Carrying</span> ${sel.map(d => esc(d.name)).join(' <i>+</i> ')}` : (st.designs.length ? '<span>Click a design to carry it</span>' : '');
    this.carry.classList.toggle('empty', !sel.length);
  }
  selectedThumbs() { return this.S.selected.map(id => this.thumbs.get(id)).filter(Boolean); }
  toggleSelect(id, multi) {
    const s = this.S.selected; const i = s.indexOf(id);
    if (multi) { if (i >= 0) s.splice(i, 1); else s.push(id); if (s.length > 3) s.shift(); }
    else this.S.selected = [id]; // a plain click always picks it up (it used to toggle off, which looked broken)
    store.save('selected');
  }
  async importFiles(files) {
    for (const f of files) {
      if (f.size > 15e6) { this.toast(`${f.name} is larger than 15 MB. Try a smaller screenshot.`); continue; }
      const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
      const d = await R.importDesign(url, f.name.replace(/\.[a-z]+$/i, ''));
      this.toast(`${d.name} added to your inventory`);
    }
    this.introDone();
  }
  slotMenu(d, e) {
    const items = [
      ['Rename', async () => { const v = await this.promptText('Rename design', d.name); if (v) { d.name = v; store.save('designs'); } }],
      ['Open in studio', () => this.panels.studio(d.id)],
      ['Duplicate', () => { R.duplicateDesign(d.id); this.toast('Duplicated'); }],
      [this.S.baselineDesignId === d.id ? 'Unmark current live version' : 'Mark as current live version', () => { this.S.baselineDesignId = this.S.baselineDesignId === d.id ? null : d.id; store.save('baseline'); this.renderInventory(); }],
      ['Prototype URL…', async () => { const v = await this.promptText('Interactive prototype URL (optional, for reference)', d.prototypeUrl || 'https://'); if (v != null) { d.prototypeUrl = v === 'https://' ? '' : v; store.save('designs'); } }],
      ['Full UT report', () => this.panels.archive('reports', { designs: [d.id], autorun: true })],
      ['Delete', async () => { const ok = await this.ask({ title: `Delete “${d.name}”?`, body: 'Experiments that used it keep their records.', options: [{ id: 'y', label: 'Delete', danger: true }, { id: 'n', label: 'Cancel' }] }); if (ok === 'y') R.deleteDesign(d.id); }],
    ];
    this.menu(items, e.clientX, e.clientY);
  }
  menu(items, x, y) {
    const m = h('div', { class: 'ctx', role: 'menu' }, items.map(([l, f]) => h('button', { role: 'menuitem', onclick: () => { m.remove(); f(); } }, l)));
    document.body.append(m); const r = m.getBoundingClientRect(); m.style.left = Math.min(x, innerWidth - r.width - 8) + 'px'; m.style.top = Math.min(y - r.height, innerHeight - r.height - 8) + 'px';
    setTimeout(() => addEventListener('pointerdown', function off(ev) { if (!m.contains(ev.target)) { m.remove(); removeEventListener('pointerdown', off); } }), 0);
  }

  // ---------------------------------------------------------------- proximity prompt
  tick(dt) {
    const g = this.game; if (!g?.scene) return;
    const p = g.player; let best = null, bd = 1e9;
    for (const e of g.ents) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < 26 && d < bd) { bd = d; best = { kind: 'ent', ent: e, x: e.x, y: e.y }; } }
    if (!best) for (const z of g.scene.interact || []) { const d = Math.hypot(z.x - p.x, z.y - p.y); if (d < z.r && d < bd) { bd = d; best = { kind: 'zone', zone: z, x: z.x, y: z.y }; } }
    // auto-enter: walking up into a doorway
    if (best?.kind === 'zone' && best.zone.type === 'door' && p.moving && p.dir === 3 && Math.abs(p.x - best.zone.x) < 9 && p.y < best.zone.y - 3 && !g._entering) {
      g._entering = true; g.enter(best.zone.loc).then(() => g._entering = false); return;
    }
    const key = best ? (best.kind === 'ent' ? best.ent.id : best.zone.id) + ':' + this.S.selected.join() : null;
    if (key !== this.promptKey) { this.promptKey = key; this.prompt = best; this.promptTarget = best ? { x: best.x, y: best.y } : null; this.renderPrompt(); }
    if (g.sceneId === 'village') { const near = Object.entries(LOCATIONS).find(([id, L]) => p.x > (L.x - 1) * 16 && p.x < (L.x + L.w + 1) * 16 && p.y > (L.y - 1) * 16 && p.y < (L.y + L.h + 2.5) * 16); const nm = near ? near[1].name : null; if (nm !== this.nearLocName) { this.nearLocName = nm; this.renderPlace(); } }
  }
  actionsFor(pr) {
    const sel = this.S.selected; const acts = [];
    if (pr.kind === 'ent') {
      const e = pr.ent;
      if (e.kind === 'mentor') { acts.push({ id: 'primary', key: 'Enter', label: 'Talk to Wren', run: () => this.interview.mentor() }); return acts; }
      // One action per person: show what you carry, or talk about what they've already seen.
      const seen = this.session?.exp?.residentIds.includes(e.id) && sel.every(id => this.session.exp.designIds.includes(id));
      if (sel.length && !seen) acts.push({ id: 'primary', key: 'Enter', label: `Show ${e.name}`, run: () => this.show(e.gid, [e.id], sel.slice(0, 1)) });
      else acts.push({ id: 'primary', key: 'Enter', label: seen ? `Ask ${e.name} about it` : `Talk to ${e.name}`, run: () => this.talk(e) });
      if (sel.length >= 1) acts.push({ id: 'group', key: 'H', label: 'Show everyone here', run: () => this.show(e.gid, null, sel.slice(0, 1)) });
      if (sel.length >= 2) acts.push({ id: 'compare', key: 'C', label: `Compare ${sel.length}`, run: () => this.show(e.gid, null, sel, 'compare') });
      const base = this.S.baselineDesignId; if (base && sel.length === 1 && sel[0] !== base) acts.push({ id: 'update', key: 'U', label: 'Show as an update', run: () => this.show(e.gid, null, [base, sel[0]], 'transition') });
      if (!sel.length && this.S.designs.length) acts.push({ id: 'hint', key: '', label: 'Pick a design below to show it', run: () => this.inv.querySelector('.slot')?.focus() });
      return acts;
    }
    const z = pr.zone;
    const map = { door: ['Go into ' + z.label, () => this.game.enter(z.loc)], lot: ['Build a research house', () => this.panels.lot(z.lot)], mailbox: [this.S.mail.some(m => !m.read) ? 'Read new mail' : 'Open mailbox', () => this.panels.mailbox()],
      notice: ['Read requirements', () => this.panels.notice()], conditions: ['Inspect conditions', () => this.panels.conditions(z.groupId)], studio: ['Open the studio', () => this.panels.studio()],
      kb: ['Browse Wren’s shelf', () => this.panels.kb()], notebook: ['Open notebook', () => this.panels.notebook()], world: ['Open the console', () => this.panels.world()], archive: ['Open the archive', () => this.panels.archive()], classic: ['Full UT report', () => this.panels.archive('reports')] };
    const [label, run] = map[z.type] || ['Interact', () => {}];
    acts.push({ id: 'primary', key: 'Enter', label, run });
    if (z.type === 'conditions' && sel.length) acts.push({ id: 'group', key: 'H', label: 'Show everyone', run: () => this.show(z.groupId, null, sel.slice(0, 1)) });
    return acts;
  }
  renderPrompt() {
    const el = this.promptEl; el.innerHTML = '';
    if (!this.prompt || this.modalOpen) { el.classList.remove('on'); return; }
    const acts = this.actionsFor(this.prompt); this.promptActs = acts;
    const row = h('div', { class: 'p-row' });
    acts.forEach(a => row.append(h('button', { class: 'p-act' + (a.id === 'hint' ? ' hint' : ''), onclick: () => a.run() }, a.key ? h('kbd', {}, a.key) : null, a.label)));
    el.append(row); el.classList.add('on');
  }
  syncPrompt() {
    if (!this.prompt || !this.promptEl.classList.contains('on')) return;
    const s = this.game.toScreen(this.prompt.x, this.prompt.y + 6); this.promptEl.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(s.y)}px) translate(-50%, 0)`;
  }
  promptAction(id) {
    if (!this.prompt || this.modalOpen) return false;
    const a = (this.promptActs || []).find(a => a.id === id); if (a) { a.run(); return true; } return false;
  }
  clickEntity(ent, fromBubble) {
    if (ent.kind === 'mentor') return this.interview.mentor();
    const exp = this.session?.exp && this.session.exp.residentIds.includes(ent.id) ? this.session.exp : null;
    if (exp && (fromBubble || exp.reactions.length)) return this.interview.open(exp.id, ent.id);
    this.talk(ent);
  }
  interact(z) { const a = this.actionsFor({ kind: 'zone', zone: z })[0]; a && a.run(); }
  dropDesign(id, ent, w) {
    if (!this.S.selected.includes(id)) { this.S.selected = [id]; store.save('selected'); }
    if (ent && ent.kind === 'resident') return this.show(ent.gid, [ent.id], [id]);
    const g = this.game.scene.group || (this.game.sceneId === 'village' && Math.hypot(w.x - 26 * 16, w.y - 18.5 * 16) < 110 ? store.group('g_plaza') : null);
    if (g) return this.show(g.id, null, [id]);
    this.toast('Drop a design on a resident, or inside a research house.');
  }

  // ---------------------------------------------------------------- research actions
  async talk(ent) {
    const exps = this.S.experiments.filter(x => x.residentIds.includes(ent.id) && x.status === 'done');
    const last = this.session?.exp?.residentIds.includes(ent.id) ? this.session.exp : exps[exps.length - 1];
    if (last) return this.interview.open(last.id, ent.id);
    if (this.S.selected.length) return this.show(ent.gid, [ent.id], this.S.selected.slice(0, 1));
    // plain conversation: a 'chat' record without a design
    const r = store.resident(ent.id);
    if (!r.profile) R.ensureProfiles(ent.gid, null).catch(() => {}); // fills in the background; the chat opens now
    const g = store.group(ent.gid); const eff = R.effective(g.id);
    const exp = { id: 'x_' + Date.now().toString(36), ts: Date.now(), groupId: g.id, groupName: g.name, location: g.location, kind: 'chat', designIds: [], designNames: [], residentIds: [ent.id], residentNames: { [ent.id]: r.name }, participants: { [ent.id]: { fresh: !r.memory.sessions.length } }, snapshot: { traits: g.traits, global: eff.global, group: eff.group, overridden: eff.overridden, individual: { [ent.id]: r.conditions }, constraints: eff.constraints }, reactions: [], conversations: {}, insightIds: [], status: 'done' };
    this.S.experiments.push(exp); store.save('experiments');
    this.interview.open(exp.id, ent.id);
  }

  async show(gid, residentIds, designIds, forceKind) {
    if (this.busy) return this.toast('Residents are still responding…');
    if (!designIds?.length) return this.toast('Pick a design from your inventory first.');
    const g = store.group(gid); const kind = forceKind || R.kindFor(gid, designIds, false);
    const ents = this.game.residentEnts(gid).filter(e => !residentIds || residentIds.includes(e.id));
    this.busy = true; this.game.clearBubbles(); this.renderPrompt();
    const main = store.design(designIds[designIds.length - 1]);
    try {
      if (!residentIds) await this.game.gather(gid, main?.thumb); else { const e = ents[0]; if (e) { e.mode = 'still'; e.dir = 0; } }
      ents.forEach(e => { e.thinking = true; this.game.say(e.id, 'Looking at your design…', { thinking: true }); });
      this.session = { gid, exp: null, pending: true, kind, designIds, ents: ents.map(e => e.id) }; this.renderStrip();
      const exp = await R.runExperiment({ groupId: gid, designIds, kind, residentIds });
      ents.forEach(e => e.thinking = false);
      this.session = { gid, exp, pending: false }; this.renderStrip();
      for (const rx of exp.reactions) {
        if (rx.error) { this.game.say(rx.residentId, 'I couldn’t respond just now.', { small: true, ttl: 6 }); continue; }
        this.game.say(rx.residentId, rx.first_impression, { mood: rx.mood }); await wait(this.S.settings.reducedMotion ? 0 : 700);
      }
      const ex = store.design(designIds[0]); if (residentIds) ents.forEach(e => { e.mode = 'idle'; e.wait = 8; });
      this.flash(`${KIND_LABEL[kind]} recorded · ${g.name}`);
    } catch (e) {
      ents.forEach(x => { x.thinking = false; this.game.unsay(x.id); }); this.session = null; this.renderStrip(); this.game.release(gid);
      this.toast(e.message || 'Something went wrong.', 'error');
    } finally { this.busy = false; this.renderPrompt(); }
  }
  progress(gid, what) { // the waiting text changes inside each resident's bubble
    if (!this.session || this.session.gid !== gid) return; this.session.stage = what;
    const text = what === 'profiles' ? 'Thinking about who I am here…' : 'Looking at your design…';
    (this.session.ents || []).forEach(id => this.game.say(id, text, { thinking: true }));
  }

  renderStrip() {
    const s = this.session, el = this.strip; el.innerHTML = '';
    if (!s) { el.classList.remove('on'); return; }
    el.classList.add('on');
    const g = store.group(s.gid);
    if (s.pending) { el.classList.remove('on'); return; }
    if (false) {
      el.append(h('div', { class: 'st-head' }, h('span', { class: 'spin' }), h('b', {}, s.stage === 'profiles' ? 'Residents are forming their backgrounds for this design…' : 'Residents are looking at your design…'), h('span', { class: 'muted' }, 'Each one reacts independently, from their own knowledge and situation.')));
      return;
    }
    const exp = s.exp;
    const head = h('div', { class: 'st-head' }, h('b', {}, `${KIND_LABEL[exp.kind]} · ${exp.designNames.join(' vs ')}`), h('span', { class: 'grow' }),
      // one way into the results: side by side once the design has been shown in 2+ places, otherwise this run's record
      h('button', { class: 'lnk', onclick: () => { const dId = exp.designIds[exp.designIds.length - 1]; const places = new Set(this.S.experiments.filter(e => e.status === 'done' && e.designIds.includes(dId)).map(e => e.groupId));
        if (places.size >= 2) this.panels.archive('perspectives', { design: dId }); else this.panels.archive('timeline', { exp: exp.id }); } }, 'See results'),
      h('button', { class: 'x', 'aria-label': 'Close', onclick: () => { this.session = null; this.renderStrip(); this.game.clearBubbles(); this.game.release(s.gid); } }, '×'));
    el.append(head);
    const row = h('div', { class: 'st-row' });
    for (const rx of exp.reactions) {
      const r = store.resident(rx.residentId); if (!r) continue;
      row.append(h('button', { class: 'st-card', onclick: () => this.interview.open(exp.id, r.id) },
        portraitEl(LOOK_OF(r), rx.mood || 'neutral', 52),
        h('div', { class: 'st-body' }, h('div', { class: 'st-name' }, r.name, rx.mood ? h('span', { class: 'mood m-' + rx.mood }, rx.mood) : null, rx.confidence ? h('span', { class: 'conf' }, rx.confidence + ' confidence') : null),
          h('div', { class: 'st-int' }, rx.error ? rx.error : (rx.interpretation || rx.first_impression)))));
    }
    el.append(row);
  }
  flash(text) { const f = h('div', { class: 'flash' }, text); document.body.append(f); setTimeout(() => f.classList.add('in'), 10); setTimeout(() => { f.classList.remove('in'); setTimeout(() => f.remove(), 400); }, 2200); }

  // ---------------------------------------------------------------- generic UI bits
  toast(msg, kind = '') {
    if (kind === 'error' && (/reach the server|Request failed( \((404|405|501|502|503|504)\))?\.?$/i.test(msg) || (this.serverIsDown && /server|request failed/i.test(msg)))) { this.serverDown(); return; }
    const same = [...this.toasts.children].find(t => t._msg === msg);
    if (same) { same._n = (same._n || 1) + 1; same.dataset.n = '×' + same._n; clearTimeout(same._t); same._t = setTimeout(() => { same.classList.remove('in'); setTimeout(() => same.remove(), 300); }, 5000); return; }
    while (this.toasts.children.length >= 3) this.toasts.firstChild.remove();
    const t = h('div', { class: 'toast ' + kind, onclick: () => t.remove() }, msg); t._msg = msg; this.toasts.append(t);
    setTimeout(() => t.classList.add('in'), 10); t._t = setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, kind === 'error' ? 7000 : 3600);
  }
  async checkServer(quiet) {
    for (let i = 0; i < 3; i++) {
      try { const r = await get('health'); const was = this.serverIsDown; this.serverIsDown = false; clearInterval(this._poll); this._poll = null; $('.server-banner')?.remove(); if (was && !quiet) this.toast('Reconnected to the AI server'); return r; }
      catch (e) { await wait(1200); }
    }
    this.serverDown(true); return null;
  }
  serverDown(confirmed) {
    if (!confirmed) { if (!this._checking) { this._checking = true; this.checkServer().finally(() => this._checking = false); } return; }
    this.serverIsDown = true;
    if (!this._poll) this._poll = setInterval(() => this.checkServer(), 4000); // clears itself when the server is back
    if ($('.server-banner')) return;
    const b = h('div', { class: 'server-banner', role: 'alert' },
      h('b', {}, 'Reconnecting to the AI server…'),
      h('span', {}, ' Residents will answer again as soon as it’s back. If this stays, run ', h('code', {}, './start.sh'), ' in “ut agent v3” and open ', h('code', {}, 'localhost:5001'), '.'),
      h('button', { class: 'lnk', onclick: () => this.checkServer().then(r => r && this.toast('Connected to the AI server')) }, 'Try again'),
      h('button', { class: 'x', 'aria-label': 'Dismiss', onclick: () => b.remove() }, '×'));
    document.body.append(b);
  }
  nudgeTarget() {
    const g = this.game, st = this.S, id = g.sceneId; const done = st.experiments.filter(e => e.status === 'done' && e.kind !== 'chat');
    const near = (list) => { let best = null, bd = 1e9; for (const e of list) { const d = Math.hypot(e.x - g.player.x, e.y - g.player.y); if (d < bd) { bd = d; best = e; } } return best; };
    if (id === 'village') {
      const loc = !done.length ? 'cafe' : !done.some(e => e.location === 'library') ? 'library' : !(st.mentor.met || st.mentor.history.length) ? 'office' : 'plaza';
      const d = doorOf(loc);
      return d ? { x: d.x, y: d.y - 6, label: 'Walk to where you want to go' } : null;
    }
    const zone = t => (g.scene.interact || []).find(z => z.type === t);
    if (id === 'office') { const w = g.ents.find(e => e.kind === 'mentor'); return w ? { x: w.x, y: w.y + 12, label: 'Talk to Wren · Enter' } : null; }
    if (id === 'studio') { const z = zone('studio'); return z ? { x: z.x, y: z.y, label: 'Open the workbench · Enter' } : null; }
    if (id === 'station') { const z = zone('world'); return z ? { x: z.x, y: z.y, label: 'Use the console · Enter' } : null; }
    if (id === 'archive') { const z = zone('archive'); return z ? { x: z.x, y: z.y, label: 'Read the records · Enter' } : null; }
    const res = near(g.residentEnts()); if (!res) return null;
    const ran = done.some(e => e.groupId === res.gid);
    if (ran) return null;
    const label = !st.designs.length ? 'Add a design with +' : !st.selected.length ? 'Pick a design below' : `Stand by ${res.name} · H to show everyone`;
    return { x: res.x, y: res.y + 12, label };
  }
  tip(text) {
    const el = this.tipEl; el.innerHTML = ''; el.append(portraitEl(WREN_LOOK, 'confident', 44), h('div', { class: 'tip-body' }, h('b', {}, 'Wren'), h('p', {}, text), h('div', { class: 'tip-act' }, h('button', { class: 'lnk', onclick: () => { el.classList.remove('on'); this.game.travel('office'); } }, 'Visit the office'), h('button', { class: 'lnk', onclick: () => el.classList.remove('on') }, 'Got it'))));
    el.classList.add('on'); clearTimeout(this._tipT); this._tipT = setTimeout(() => el.classList.remove('on'), 14000);
  }
  ask({ title, body, options }) {
    return new Promise(res => {
      const close = v => { m.remove(); this.modalOpen--; this.renderPrompt(); res(v); };
      const m = h('div', { class: 'modal-wrap', onclick: e => { if (e.target === m) close(null); } }, h('div', { class: 'modal sheet-paper', role: 'dialog', 'aria-modal': 'true' },
        h('h3', {}, title), body ? h('p', {}, body) : null, h('div', { class: 'modal-acts' }, options.map((o, i) => h('button', { class: 'btn ' + (i === 0 ? 'primary' : 'ghost') + (o.danger ? ' danger' : ''), onclick: () => close(o.id) }, o.label)))));
      m._close = () => close(null); this.modalOpen++; document.body.append(m); m.querySelector('button')?.focus();
    });
  }
  promptText(title, value = '', multiline) {
    return new Promise(res => {
      const inp = multiline ? h('textarea', { rows: 4 }) : h('input', { type: 'text' }); inp.value = value;
      const close = v => { m.remove(); this.modalOpen--; res(v); };
      const m = h('div', { class: 'modal-wrap' }, h('form', { class: 'modal sheet-paper', onsubmit: e => { e.preventDefault(); close(inp.value.trim()); } }, h('h3', {}, title), inp,
        h('div', { class: 'modal-acts' }, h('button', { class: 'btn primary', type: 'submit' }, 'Save'), h('button', { class: 'btn ghost', type: 'button', onclick: () => close(null) }, 'Cancel'))));
      m._close = () => close(null); this.modalOpen++; document.body.append(m); inp.focus(); inp.select?.();
    });
  }
  closeTop() {
    const tops = [...document.querySelectorAll('.modal-wrap, .sheet-wrap, .scene-wrap')]; const top = tops[tops.length - 1];
    if (top && top._close) top._close();
  }
  flyToNotebook(fromRect, title) {
    const to = $('#b-notebook').getBoundingClientRect();
    const c = h('div', { class: 'fly-card' }, h('b', {}, 'Insight'), h('span', {}, title)); document.body.append(c);
    const sx = fromRect ? fromRect.left + fromRect.width / 2 : innerWidth / 2, sy = fromRect ? fromRect.top : innerHeight / 2;
    c.style.left = sx + 'px'; c.style.top = sy + 'px';
    if (this.S.settings.reducedMotion) { setTimeout(() => c.remove(), 600); return; }
    requestAnimationFrame(() => { c.style.transform = `translate(${to.left + to.width / 2 - sx}px, ${to.top + to.height / 2 - sy}px) scale(.2)`; c.style.opacity = '0.2'; });
    setTimeout(() => { c.remove(); const b = $('#b-notebook'); b.classList.add('bump'); setTimeout(() => b.classList.remove('bump'), 500); }, 900);
  }
  introDone() { if (!this.S.settings.introDone) { this.S.settings.introDone = true; store.save('settings'); $('.intro')?.remove(); } }
}

export const ICONS = {
  map: '<svg viewBox="0 0 16 16"><path d="M1 3l4-1.5 6 2L15 2v11l-4 1.5-6-2L1 14z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M5 1.5v11M11 3.5v11" stroke="currentColor" stroke-width="1.5"/></svg>',
  book: '<svg viewBox="0 0 16 16"><path d="M3 1.5h9.5v13H3a1.5 1.5 0 0 1 0-3h9.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M6 5h4" stroke="currentColor" stroke-width="1.5"/></svg>',
  help: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6.2 6.2a1.9 1.9 0 1 1 2.6 1.8c-.6.3-.8.6-.8 1.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="8" cy="11.6" r=".9" fill="currentColor"/></svg>',
  rain: '<svg viewBox="0 0 16 16"><path d="M4.5 9.5a3 3 0 0 1 .4-6 3.6 3.6 0 0 1 6.7 1.1A2.5 2.5 0 0 1 11.5 9.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M5 11.5l-1 2.5M8.5 11.5l-1 2.5M12 11.5l-1 2.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  gear: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="2.3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6L13 13M3 13l1.4-1.4M11.6 4.4L13 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  plus: '<svg viewBox="0 0 16 16" width="18" height="18"><path d="M8 2.5v11M2.5 8h11" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
};
