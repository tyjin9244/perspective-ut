// PERSPECTIVE — boot.
import { store } from './store.js';
import * as R from './research.js';
import { Game } from './engine.js';
import { UI, h, portraitEl, WREN_LOOK } from './ui.js';
import { Panels } from './panels.js';
import { Interview } from './interview.js';
import { LOCATIONS } from './world.js';

async function boot() {
  try { await store.init(); store.state.mentor.history = []; store.save('mentor'); }
  catch (e) { document.body.append(h('div', { class: 'fatal' }, 'Your browser blocked local storage (IndexedDB), so Perspective can’t save your work. Try a normal (non-private) window.')); throw e; }
  R.rememberBaselines();
  if (store.state.settings.rag === undefined) { store.state.settings.rag = true; store.save('settings'); }

  const ui = new UI();
  ui.panels = new Panels(ui);
  ui.interview = new Interview(ui);
  const game = new Game(document.getElementById('world'), document.getElementById('overlay'), ui);
  ui.game = game;
  ui.loadSamples = () => loadSamples(ui);
  window.__p = { store, ui, game, R }; // handy for debugging and automated tests

  { let n = 0; const strip = o => { const before = (o.conditions || []).length; o.conditions = (o.conditions || []).filter(c => c.axis !== 'trust'); n += before - o.conditions.length; };
    (store.state.residents || []).forEach(strip); (store.state.groups || []).forEach(strip);
    if (n) { store.save('residents'); store.save('conditions'); } } // trust is one village-wide switch, not a group or personal condition
  if (/pension app home/i.test(store.state.project.name || '')) { store.state.project.name = 'Enjoyable user testing tool'; store.save('project'); } // old sample name
  const p = store.state.player; const valid = p && (p.scene === 'village' || LOCATIONS[p.scene] || store.groupAt(p.scene));
  game.load(valid ? p.scene : 'village', valid ? { x: p.x, y: p.y } : null);
  ui.renderInventory(); ui.onState('init');
  game.start();
  document.body.classList.add('ready');
  // No start-up modal: you begin standing in the village. The idle nudge shows where to go.
  if (!store.state.settings.introDone) { store.state.settings.introDone = true; store.save('settings'); }
  ui.checkServer();
}

function intro(ui) {
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); ui.modalOpen--; ui.game.paused = false; };
  const el = h('div', { class: 'intro' }, h('div', { class: 'intro-card sheet-paper' },
    h('div', { class: 'kicker' }, 'A little world for designers'),
    h('h1', { class: 'serif' }, 'Perspective'),
    h('p', { class: 'lede' }, 'Same design, different realities. Carry your screens through a village of people who see them differently, change their circumstances, and watch the reading shift.'),
    h('div', { class: 'intro-wren' }, portraitEl(WREN_LOOK, 'confident', 64), h('p', {}, h('b', {}, 'Wren: '), 'Bring a screenshot or two. Show them to the people in the café first, then ask them what they think they’re looking at.')),
    h('div', { class: 'intro-acts' },
      h('button', { class: 'btn primary', onclick: () => { close(); ui.file.click(); } }, 'Add my designs'),
      h('button', { class: 'btn ghost', onclick: () => { close(); loadSamples(ui); } }, 'Try sample designs'),
      h('button', { class: 'btn ghost', onclick: () => { close(); ui.introDone(); } }, 'Just look around')),
    h('p', { class: 'fine' }, 'Residents are AI participants. Their reactions are hypotheses to test with real people, never measurements.')));
  el._close = close; ui.modalOpen++; ui.game.paused = true; document.body.append(el);
}

async function loadSamples(ui) {
  try {
    const list = await (await fetch('/pw/samples/manifest.json')).json();
    const R2 = await import('./research.js');
    const ids = [];
    for (const s of list) {
      if (store.state.designs.some(d => d.sample === s.file)) continue;
      const blob = await (await fetch('/pw/samples/' + s.file)).blob();
      const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
      const d = await R2.importDesign(url, s.name, { sample: s.file });
      ids.push(d.id);
      if (s.live) { store.state.baselineDesignId = d.id; }
    }
    if (list[0]?.goal && !store.state.project.goal) { store.state.project.goal = list[0].goal; store.state.project.name = list[0].project || store.state.project.name; }
    const first = store.state.designs.find(d => d.sample === list.find(s => !s.live)?.file);
    if (first) store.state.selected = [first.id];
    store.save('designs'); store.save('baseline'); store.save('selected');
    ui.introDone(); ui.toast(ids.length ? `${ids.length} sample designs added. You’re carrying one.` : 'Samples are already in your inventory.');
    R.tipOnce('samples', 'You’re holding “' + (store.design(store.state.selected[0])?.name || 'a design') + '” above your head. Walk into the Novice Café (press 2), stand next to someone and press H to show everyone.');
  } catch (e) { ui.toast('Couldn’t load the samples: ' + e.message, 'error'); }
}

boot();
