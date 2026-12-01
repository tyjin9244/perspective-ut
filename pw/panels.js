// PERSPECTIVE — contextual panels opened from places and objects in the world.
import { store, uid } from './store.js';
import * as R from './research.js';
import * as A from './art.js';
import { h, esc, portraitEl, LOOK_OF, KIND_LABEL } from './ui.js';
import { LOCATIONS, LOTS, buildVillage } from './world.js';
import { get, post, loadImg } from './api.js';

const S = () => store.state;
const fmt = ts => new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

// Condition tiles share one icon set (World Station and conditions boards).
const ICON = { trust: 'lock', time: 'clock', knowledge: 'book', familiarity: 'house', complexity: 'box', information: 'star', revenue: 'cup', device: 'pencil', emotion: 'globe', other: 'star' };
const pix = name => { const c = A.icon(name); c.className = 'pix'; return c; };

export class Panels {
  constructor(ui) { this.ui = ui; }

  sheet({ title, kicker, cls = '', body, wide, onClose, actions }) {
    document.querySelectorAll('.sheet-wrap').forEach(w => w._close && w._close());
    const close = () => { wrap.classList.remove('in'); setTimeout(() => wrap.remove(), S().settings.reducedMotion ? 0 : 200); this.ui.modalOpen--; this.ui.game.paused = false; this.ui.renderPrompt(); onClose && onClose(); };
    const wrap = h('div', { class: 'sheet-wrap', onclick: e => { if (e.target === wrap) close(); } },
      h('div', { class: 'sheet sheet-paper ' + cls + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('header', { class: 'sh-head' }, h('div', {}, kicker ? h('div', { class: 'kicker' }, kicker) : null, h('h2', {}, title)), h('span', { class: 'grow' }), actions || null, h('button', { class: 'x lg', 'aria-label': 'Close', onclick: close }, '×')),
        h('div', { class: 'sh-body' }, body)));
    wrap._close = close; this.ui.modalOpen++; this.ui.game.paused = true; this.ui.renderPrompt();
    document.body.append(wrap); requestAnimationFrame(() => wrap.classList.add('in'));
    return wrap;
  }

  // ------------------------------------------------------------------ map / fast travel
  map() {
    const st = S(); const v = buildVillage(st, gid => R.effective(gid)); const sc = 0.5;
    const c = A.canvas(v.w * 16 * sc, v.h * 16 * sc); const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.scale(sc, sc); x.drawImage(v.ground, 0, 0); [...v.props].sort((a, b) => a.baseY - b.baseY).forEach(p => x.drawImage(p.img, p.x, p.y));
    const g = this.ui.game; if (g.sceneId === 'village') { x.fillStyle = '#d9552f'; x.fillRect(g.player.x - 5, g.player.y - 14, 10, 14); }
    const wrapMap = h('div', { class: 'map-wrap' }, c);
    const go = loc => { this._w._close(); g.travel(loc); };
    const places = [...Object.entries(LOCATIONS).map(([id, L]) => ({ id, name: L.name, hint: L.hint, key: L.key, x: L.x + L.w / 2, y: L.y + L.h / 2 })),
      ...LOTS.map((l, i) => { const gg = st.groups.find(q => q.location === 'lot' + i); return gg ? { id: 'lot' + i, name: gg.name, hint: gg.purpose || 'Custom research house', key: String(8 + i), x: l.x + 3.5, y: l.y + 2.5 } : null; }).filter(Boolean)];
    places.forEach(p => wrapMap.append(h('button', { class: 'map-pin' + (g.sceneId === p.id ? ' here' : ''), style: { left: (p.x / v.w * 100) + '%', top: (p.y / v.h * 100) + '%' }, onclick: () => go(p.id) }, h('kbd', {}, p.key), p.name)));
    const list = h('div', { class: 'map-list' }, places.map(p => h('button', { class: 'map-item', onclick: () => go(p.id) }, h('kbd', {}, p.key), h('div', {}, h('b', {}, p.name), h('span', {}, p.hint)))));
    this._w = this.sheet({ title: 'Perspective map', kicker: 'Fast travel · press a number anywhere', cls: 'map', wide: true, body: h('div', { class: 'map-grid' }, wrapMap, list) });
  }

  // ------------------------------------------------------------------ guide / settings
  help() {
    const steps = [['Bring designs', 'Drop or paste screenshots. They appear in your inventory at the bottom.'], ['Carry one', 'Click a design to carry it. Shift-click to carry two for a comparison.'], ['Walk to a place', 'Each house is a research environment with its own people and conditions.'], ['Show it', 'Near a resident: G shows them, H shows everyone in the room. Or drag the design onto someone.'], ['Interview', 'Click a resident. Point at any part of the design and ask. Save what matters.'], ['Change the world', 'Inspect a house’s conditions board and change one thing. Run it again and compare.'], ['Revise & revisit', 'Edit in the Studio, carry the revision back, and see whether it holds.']];
    this.sheet({ title: 'How Perspective works', kicker: 'Same design · different realities', body: h('div', { class: 'help' },
      h('ol', { class: 'steps' }, steps.map(([t, d], i) => h('li', {}, h('span', { class: 'n' }, i + 1), h('div', {}, h('b', {}, t), h('p', {}, d))))),
      h('div', { class: 'help-cols' },
        h('div', {}, h('div', { class: 'sec-h' }, 'Controls'), h('p', {}, h('kbd', {}, 'WASD'), ' / arrows or click to walk · ', h('kbd', {}, 'Enter'), ' show / talk / interact · ', h('kbd', {}, 'H'), ' show everyone · ', h('kbd', {}, 'C'), ' compare · ', h('kbd', {}, 'U'), ' show as update · ', h('kbd', {}, '1–9'), ' travel · ', h('kbd', {}, 'M'), ' map · ', h('kbd', {}, 'N'), ' notebook · ', h('kbd', {}, 'Esc'), ' close')),
        h('div', {}, h('div', { class: 'sec-h' }, 'What the residents are'), h('p', {}, 'Each resident is an independent AI agent with its own profile, memory and circumstances. Their reactions are synthetic: good for finding hypotheses and blind spots, not a substitute for testing with real people. Nothing here measures clicks, conversions or eye movements.'))),
      h('div', { class: 'help-acts' }, h('button', { class: 'btn primary', onclick: () => { this.ui.file.click(); } }, 'Add designs'), h('button', { class: 'btn ghost', onclick: () => this.ui.loadSamples() }, 'Try sample designs'), h('button', { class: 'btn ghost', onclick: () => this.archive('reports') }, 'Skip to a full UT report'))) });
  }
  settings() {
    const st = S();
    const tog = (label, desc, key, after) => { const i = h('input', { type: 'checkbox' }); i.checked = !!st.settings[key]; i.onchange = () => { st.settings[key] = i.checked; store.save('settings'); after && after(); }; return h('label', { class: 'toggle' }, i, h('div', {}, h('b', {}, label), h('span', {}, desc))); };
    this.sheet({ title: 'Settings', body: h('div', { class: 'form' },
      tog('Reduce motion', 'Skip walking-to-gather, typing and transitions.', 'reducedMotion'),
      tog('Ground residents in real research', 'Residents and Wren draw on observed user behaviour from public studies (GOV.UK research blogs, open-access HCI papers). Turn off to compare with ungrounded reactions.', 'rag'),
      tog('Use the existing project research', 'Ground residents and Wren in the pension UT and user-insight files that came with this project.', 'useBuiltin'),
      h('p', { class: 'fine' }, 'Your designs, research and results stay in this browser (IndexedDB). Images and relevant research snippets are sent to the server only to generate responses.')) });
  }

  // ------------------------------------------------------------------ conditions board (group / individual)
  conditions(gid) {
    const g = store.group(gid); if (!g) return;
    const body = h('div', { class: 'ws cond2' });
    let tab = this._condTab || 1;
    const rerender = () => { body.innerHTML = ''; build(); };
    const build = () => {
      const eff = R.effective(gid); const people = store.residentsOf(gid);
      const indCount = people.reduce((n, r) => n + r.conditions.length, 0);
      const tabs = [[1, 'Conditions', g.conditions.length], [2, 'Individuals', indCount], [3, 'Who lives here', 0]];
      body.append(h('div', { class: 'ws-steps' }, tabs.map(([n, l, c]) =>
        h('button', { class: 'ws-step' + (tab === n ? ' on' : ''), onclick: () => { tab = this._condTab = n; rerender(); } }, h('span', { class: 'n' }, n), l, c ? h('span', { class: 'ws-count' }, c) : null))));

      if (tab === 1) {
        body.append(h('p', { class: 'ws-hint lead' }, 'What’s true for these people during this run. Change one, run again, compare.'));
        const fromWorld = S().global.filter(c => c.axis !== 'trust'); // Low trust is the village-wide switch, not a board item
        if (fromWorld.length) {
          const row = h('div', { class: 'ws-inline' }, h('span', { class: 'ws-l sm' }, 'From the World Station'));
          fromWorld.forEach(c => { const off = eff.overridden.includes(c); const auto = off && !(g.overrides || []).includes(c.id);
            row.append(h('button', { class: 'chip world' + (off ? ' off' : ''), title: auto ? 'Overridden by a condition here on the same dimension' : (off ? 'Switched off here. Click to apply again' : 'Applies here. Click to switch off for this group only'), onclick: () => { if (!auto) { R.toggleOverride(gid, c.id); rerender(); } } }, c.label, off ? h('em', {}, auto ? ' · overridden' : ' · off') : null)); });
          body.append(row);
        }
        const on = new Set(g.conditions.map(c => c.label));
        body.append(h('div', { class: 'ws-grid' }, R.PRESETS.map(pr => { const active = on.has(pr.label);
          return h('button', { class: 'ws-tile' + (active ? ' on' : ''), title: pr.detail, 'aria-pressed': String(active), onclick: async () => {
            if (active) R.removeCondition('group', gid, g.conditions.find(c => c.label === pr.label).id); else await R.addCondition('group', gid, { ...pr }); rerender(); } },
            h('span', { class: 'ic' }, pix(ICON[pr.axis] || 'star')), h('b', {}, pr.label), h('span', { class: 'd' }, pr.detail), h('span', { class: 'ck' }, active ? '✓' : '')); })));
        g.conditions.filter(c => !R.PRESETS.some(p => p.label === c.label)).forEach(c => body.append(h('div', { class: 'ws-custom' }, h('b', {}, c.label), h('span', {}, c.detail || ''), h('button', { class: 'x', 'aria-label': 'Remove ' + c.label, onclick: () => { R.removeCondition('group', gid, c.id); rerender(); } }, '×'))));
        body.append(h('div', { class: 'ws-inline' },
          h('details', { class: 'ws-more grow' }, h('summary', {}, 'Describe your own'), this.customAdder('e.g. “just read news about a data leak”', async (parsed, text) => {
            if (parsed.kind === 'trait') { const ok = await this.ui.ask({ title: 'That sounds like who they are', body: `“${parsed.label}” reads like a lasting characteristic, not a condition for this run. Add it to who lives here?`, options: [{ id: 'trait', label: 'Add to who lives here' }, { id: 'cond', label: 'Keep it as a condition' }] });
              if (ok === 'trait') { g.traits = (g.traits + ' ' + parsed.detail).trim(); store.save('groups'); return rerender(); } if (ok !== 'cond') return; }
            if (parsed.kind === 'constraint') { const ok = await this.ui.ask({ title: 'That sounds like a requirement', body: 'It describes something the design must satisfy, not the people’s circumstances. Add it as a requirement for this group instead?', options: [{ id: 'req', label: 'Add as requirement' }, { id: 'cond', label: 'Keep it as a condition' }] });
              if (ok === 'req') { const { warning } = R.addConstraint({ ...parsed.constraint, scope: 'group', groupIds: [gid] }); if (warning) this.ui.toast(warning); return rerender(); } if (ok !== 'cond') return; }
            await R.addCondition('group', gid, { label: parsed.label, detail: parsed.detail, axis: parsed.axis || 'other', value: parsed.value || 'other', source: 'custom', original: text }); rerender();
          }, 'condition')),
          h('button', { class: 'btn ghost sm', onclick: () => { R.restoreBaseline(gid); rerender(); this.ui.toast('Restored this group’s original conditions'); } }, 'Restore original')));
      }

      if (tab === 2) {
        body.append(h('p', { class: 'ws-hint lead' }, 'Change the situation for one person without changing the group.'));
        people.forEach(r => {
          const sel = h('select', { class: 'mini', 'aria-label': 'Add a condition for ' + r.name }, h('option', { value: '' }, '+ Add condition'), R.PRESETS.filter(p => p.axis !== 'trust' && !r.conditions.some(c => c.label === p.label)).map(p => h('option', { value: p.label }, p.label)), h('option', { value: '__custom' }, 'Describe your own…'));
          sel.onchange = async () => { if (sel.value === '__custom') { const t = await this.ui.promptText(`A circumstance for ${r.name}`, ''); if (t) { const p = await R.parseNote(t, 'condition').catch(() => null); await R.addCondition('individual', r.id, { label: p?.label || t.slice(0, 40), detail: p?.detail || t, axis: p?.axis || 'other', value: p?.value || 'other', source: 'custom' }); } }
            else if (sel.value) await R.addCondition('individual', r.id, { ...R.PRESETS.find(p => p.label === sel.value) }); rerender(); };
          body.append(h('div', { class: 'ws-card ws-person' }, portraitEl(LOOK_OF(r), 'neutral', 44),
            h('div', { class: 'ind-main' }, h('span', { class: 'ws-l' }, r.name), h('span', { class: 'ws-hint clamp2' }, r.profile ? r.profile.summary : 'Their profile forms when they first see a design.'),
              h('div', { class: 'ind-chips' }, r.conditions.map(c => h('span', { class: 'chip ind', title: c.detail }, c.label, h('button', { class: 'cx', 'aria-label': 'Remove ' + c.label, onclick: () => { R.removeCondition('individual', r.id, c.id); rerender(); } }, '×'))), sel))));
        });
      }

      if (tab === 3) {
        const traits = h('textarea', { rows: 3 }); traits.value = g.traits; traits.onchange = () => { g.traits = traits.value; store.save('groups'); };
        const purpose = h('input', { type: 'text' }); purpose.value = g.purpose || ''; purpose.onchange = () => { g.purpose = purpose.value; store.save('groups'); };
        body.append(h('div', { class: 'ws-card' },
          h('label', { class: 'ws-l' }, 'Who lives here'), h('p', { class: 'ws-hint' }, 'Lasting characteristics. They stay the same from run to run.'), traits,
          h('label', { class: 'ws-l' }, 'Research purpose'), purpose));
        body.append(h('div', { class: 'ws-inline' },
          h('button', { class: 'btn ghost sm', onclick: () => { this._w._close(); this.lot(null, gid); } }, 'Duplicate with other conditions'),
          h('button', { class: 'btn ghost sm', onclick: async () => { const m = await this.ui.ask({ title: 'Bring in fresh participants?', body: 'Current residents keep their records in the archive.', options: [{ id: 'clone', label: 'Same profiles, no memory' }, { id: 'new', label: 'New people' }, { id: 'x', label: 'Cancel' }] }); if (m === 'clone' || m === 'new') { R.freshParticipants(gid, m); this.ui.game.rebuild(); rerender(); this.ui.toast(m === 'clone' ? 'Fresh participants with the same profiles moved in' : 'New residents moved in'); } } }, 'Fresh participants')));
      }

      const carried = S().selected.slice(0, 1);
      const summary = eff.all.length ? [...eff.global, ...eff.group].map(c => c.label).join(' · ') : 'No special conditions';
      body.append(h('div', { class: 'ws-nav ws-foot' },
        h('div', { class: 'grow ws-sum' }, h('span', { class: 'ws-l sm' }, 'This run'), h('span', {}, summary + (indCount ? ` · ${indCount} personal` : '') + (eff.constraints.length ? ` · ${eff.constraints.length} requirement${eff.constraints.length > 1 ? 's' : ''}` : ''))),
        h('button', { class: 'btn primary', disabled: !carried.length, title: carried.length ? '' : 'Pick a design in your inventory first', onclick: () => { this._w._close(); this.ui.game.travel(g.location === 'plaza' ? 'plaza' : g.location); setTimeout(() => this.ui.show(gid, null, carried), 500); } }, carried.length ? `Run with ${store.design(carried[0])?.name}` : 'Pick a design to run')));
    };
    build();
    this._w = this.sheet({ title: g.name, kicker: 'Conditions board', cls: 'worldsheet', body, onClose: () => this.ui.game.rebuild() });
  }

  customAdder(placeholder, onParsed, expect) {
    const input = h('input', { type: 'text', placeholder }); const btn = h('button', { class: 'btn ghost sm', type: 'submit' }, 'Add');
    return h('form', { class: 'custom-add', onsubmit: async e => { e.preventDefault(); const t = input.value.trim(); if (!t) return; btn.disabled = true; btn.textContent = 'Reading…';
      try { const p = await R.parseNote(t, expect); if (p.note) this.ui.toast(p.note); await onParsed(p, t); input.value = ''; } catch (err) { this.ui.toast(err.message, 'error'); } btn.disabled = false; btn.textContent = 'Add'; } }, input, btn);
  }

  // ------------------------------------------------------------------ constraints: mailbox & notice board
  constraintForm(draft = {}, onApply) {
    const st = S(); const f = { title: draft.title || '', description: draft.description || '', source: draft.source || 'Designer', elements: draft.elements || '', status: draft.status || 'mandatory', scope: draft.scope || 'project', groupIds: draft.groupIds || [], hypothetical: draft.hypothetical ?? true };
    const inp = (k, ph, area) => { const el = area ? h('textarea', { rows: 2, placeholder: ph }) : h('input', { type: 'text', placeholder: ph }); el.value = f[k]; el.oninput = () => f[k] = el.value; return el; };
    const status = h('div', { class: 'seg' }, ['mandatory', 'negotiable'].map(s => h('button', { type: 'button', class: f.status === s ? 'on' : '', onclick: e => { f.status = s; [...status.children].forEach(b => b.classList.toggle('on', b === e.target)); } }, s)));
    const groupsBox = h('div', { class: 'grp-pick' }, st.groups.map(g => { const i = h('input', { type: 'checkbox' }); i.checked = f.groupIds.includes(g.id); i.onchange = () => { f.groupIds = i.checked ? [...f.groupIds, g.id] : f.groupIds.filter(x => x !== g.id); }; return h('label', {}, i, g.name); }));
    groupsBox.hidden = f.scope !== 'group';
    const scope = h('div', { class: 'seg' }, [['project', 'Whole project'], ['group', 'Specific groups / markets']].map(([s, l]) => h('button', { type: 'button', class: f.scope === s ? 'on' : '', onclick: e => { f.scope = s; [...scope.children].forEach(b => b.classList.toggle('on', b === e.currentTarget)); groupsBox.hidden = s !== 'group'; } }, l)));
    const hyp = h('input', { type: 'checkbox' }); hyp.checked = f.hypothetical; hyp.onchange = () => f.hypothetical = hyp.checked;
    return h('form', { class: 'form req-form', onsubmit: e => { e.preventDefault(); if (!f.title.trim()) return this.ui.toast('Give the requirement a title.'); onApply({ ...f }); } },
      h('label', { class: 'lbl' }, 'Requirement'), inp('title', 'e.g. One ad placement on this screen'),
      h('label', { class: 'lbl' }, 'Description'), inp('description', 'What must be true, precisely', true),
      h('div', { class: 'two' }, h('div', {}, h('label', { class: 'lbl' }, 'Source / stakeholder'), inp('source', 'Product, Legal, Engineering…')), h('div', {}, h('label', { class: 'lbl' }, 'Affects'), inp('elements', 'Which UI parts or requirements'))),
      h('div', { class: 'two' }, h('div', {}, h('label', { class: 'lbl' }, 'Status'), status), h('div', {}, h('label', { class: 'lbl' }, 'Scope'), scope)), groupsBox,
      h('label', { class: 'toggle sm' }, hyp, h('div', {}, h('b', {}, 'Hypothetical scenario'), h('span', {}, 'Not a confirmed legal, policy or technical fact. Keeps AI from treating it as one.'))),
      h('div', { class: 'acts' }, h('button', { class: 'btn primary', type: 'submit' }, 'Apply requirement')));
  }
  mailbox() {
    const st = S(); const body = h('div', { class: 'mail-grid' });
    const list = h('div', { class: 'mail-list' }); const view = h('div', { class: 'mail-view' });
    const open = m => { m.read = true; store.save('mail'); renderList();
      view.innerHTML = ''; view.append(h('div', { class: 'letter' }, h('div', { class: 'l-from' }, 'From ', h('b', {}, m.from)), h('h3', {}, m.subject), h('p', {}, m.body), m.draft?.hypothetical ? h('span', { class: 'chip hyp' }, 'Hypothetical scenario') : null));
      if (m.applied) view.append(h('p', { class: 'muted' }, 'Applied. Find it on the notice board.'));
      else view.append(h('div', { class: 'sec-h' }, 'Configure & apply'), this.constraintForm(m.draft, f => { const { warning } = R.addConstraint(f); m.applied = true; store.save('mail'); if (warning) this.ui.toast(warning); this.ui.toast('Requirement posted on the notice board'); open(m); })); };
    const write = () => { view.innerHTML = ''; view.append(h('h3', {}, 'Write your own requirement'), h('p', { class: 'muted' }, 'Describe it in plain words. It’s structured for you; check it before applying.'),
      this.customAdder('e.g. “Marketing needs a referral banner, but it can move”', (p) => { const c = p.constraint || {}; view.querySelector('.req-form')?.remove(); view.append(this.constraintForm({ title: c.title || p.label, description: c.description || p.detail, source: c.source, status: c.status, elements: c.elements, hypothetical: c.hypothetical ?? true }, f => { const { warning } = R.addConstraint(f); if (warning) this.ui.toast(warning); this.ui.toast('Requirement posted on the notice board'); write(); })); }, 'constraint')); };
    const renderList = () => { list.innerHTML = ''; list.append(h('button', { class: 'mail-item write', onclick: write }, '+ Write a requirement'));
      if (!st.mail.length) list.append(h('p', { class: 'muted pad' }, 'No letters yet. Stakeholders write as your research progresses.'));
      [...st.mail].reverse().forEach(m => list.append(h('button', { class: 'mail-item' + (m.read ? '' : ' unread'), onclick: () => open(m) }, h('b', {}, m.from), h('span', {}, m.subject)))); };
    renderList(); body.append(list, view);
    const first = [...st.mail].reverse().find(m => !m.read); if (first) open(first); else write();
    this._w = this.sheet({ title: 'Mailbox', kicker: 'Requirements from the product team', cls: 'mailbox', wide: true, body });
  }
  notice() {
    const st = S(); const body = h('div', { class: 'notice' });
    const render = () => { body.innerHTML = '';
      body.append(h('p', { class: 'muted' }, 'Requirements the design must satisfy. Project-wide mandatory ones apply to every experiment; group-specific ones add to them and never silently override them.'));
      if (!st.constraints.length) body.append(h('p', { class: 'empty' }, 'Nothing posted yet.'));
      st.constraints.forEach(c => { const tog = h('input', { type: 'checkbox' }); tog.checked = c.active; tog.onchange = () => { c.active = tog.checked; store.save('constraints'); };
        body.append(h('div', { class: 'req' + (c.active ? '' : ' off') }, h('label', { class: 'switch', title: 'Active' }, tog, h('span')), h('div', { class: 'req-main' }, h('b', {}, c.title), h('p', {}, c.description),
          h('div', { class: 'req-meta' }, h('span', { class: 'chip ' + (c.status === 'mandatory' ? 'req' : '') }, c.status), h('span', { class: 'chip' }, c.scope === 'project' ? 'Whole project' : (c.groupIds || []).map(id => store.group(id)?.name).join(', ')), h('span', { class: 'muted' }, 'from ' + c.source), c.elements ? h('span', { class: 'muted' }, '· affects ' + c.elements) : null, c.hypothetical ? h('span', { class: 'chip hyp' }, 'hypothetical') : null)),
          h('button', { class: 'x', title: 'Remove', onclick: () => { st.constraints = st.constraints.filter(x => x !== c); store.save('constraints'); render(); } }, '×'))); });
      body.append(h('details', { class: 'add-req' }, h('summary', {}, '+ Add a requirement'), this.constraintForm({}, f => { const { warning } = R.addConstraint(f); if (warning) this.ui.toast(warning); render(); })));
    };
    render(); this.sheet({ title: 'Notice board', kicker: 'Real-world requirements', body });
  }

  // ------------------------------------------------------------------ world station
  world(step = 1) {
    const st = S(); const body = h('div', { class: 'ws' });
    const render = () => {
      body.innerHTML = '';
      // stepper
      body.append(h('div', { class: 'ws-steps' }, [[1, 'Your project'], [2, 'Conditions for everyone']].map(([n, l]) =>
        h('button', { class: 'ws-step' + (step === n ? ' on' : '') + (step > n ? ' done' : ''), onclick: () => { step = n; render(); } }, h('span', { class: 'n' }, step > n ? '✓' : n), l))));
      if (step === 1) {
        const name = h('input', { type: 'text', placeholder: 'e.g. Checkout redesign' }); name.value = st.project.name === 'Untitled project' ? '' : st.project.name;
        const goal = h('textarea', { rows: 3, placeholder: 'e.g. Do people understand that this money can’t be spent yet?' }); goal.value = st.project.goal || '';
        const ctx = h('textarea', { rows: 2, placeholder: 'Who it’s for, where it lives…' }); ctx.value = st.project.context || '';
        const save = () => { st.project.name = name.value.trim() || 'Untitled project'; st.project.goal = goal.value.trim(); st.project.context = ctx.value.trim(); store.save('project'); this.ui.renderPlace(); };
        [name, goal, ctx].forEach(el => el.onchange = save);
        const live = h('div', { class: 'ws-live' }, h('button', { class: 'ws-thumb none' + (!st.baselineDesignId ? ' on' : ''), onclick: () => { st.baselineDesignId = null; store.save('baseline'); render(); } }, h('span', {}, 'None')),
          st.designs.map(d => h('button', { class: 'ws-thumb' + (st.baselineDesignId === d.id ? ' on' : ''), title: d.name, onclick: () => { st.baselineDesignId = d.id; store.save('baseline'); this.ui.renderInventory(); render(); } }, h('img', { src: d.thumb, alt: '' }), h('span', {}, d.name))));
        body.append(h('div', { class: 'ws-card' },
          h('label', { class: 'ws-l' }, 'Project name'), name,
          h('label', { class: 'ws-l' }, 'What do you want to learn?'), goal,
          h('details', { class: 'ws-more' }, h('summary', {}, 'More context (optional)'), ctx)),
          h('div', { class: 'ws-card' }, h('label', { class: 'ws-l' }, 'Which version is live today?'), h('p', { class: 'ws-hint' }, 'Returning users at the plaza are used to this one.'), st.designs.length ? live : h('p', { class: 'ws-hint' }, 'Add a design first.')),
          h('div', { class: 'ws-nav' }, h('span', { class: 'grow' }), h('button', { class: 'btn primary', onclick: () => { save(); step = 2; render(); } }, 'Next →')));
      } else {
        const on = new Set(st.global.map(c => c.label));
        body.append(h('p', { class: 'ws-hint lead' }, 'Pick what’s true for everyone in the village. Each house can still change it for its own people.'));
        body.append(h('div', { class: 'ws-grid' }, R.PRESETS.map(pr => {
          const active = on.has(pr.label);
          return h('button', { class: 'ws-tile' + (active ? ' on' : ''), title: pr.detail, onclick: async () => {
            if (active) { const c = st.global.find(c => c.label === pr.label); R.removeCondition('global', null, c.id); } else await R.addCondition('global', null, { ...pr });
            this.ui.renderPlace(); render(); } },
            h('span', { class: 'ic' }, pix(ICON[pr.axis] || 'star')), h('b', {}, pr.label), h('span', { class: 'd' }, pr.detail), h('span', { class: 'ck' }, active ? '✓' : '')); })));
        st.global.filter(c => c.axis !== 'trust' && !R.PRESETS.some(p => p.label === c.label)).forEach(c => body.append(h('div', { class: 'ws-custom' }, h('b', {}, c.label), h('span', {}, c.detail || ''), h('button', { class: 'x', onclick: () => { R.removeCondition('global', null, c.id); this.ui.renderPlace(); render(); } }, '×'))));
        body.append(h('details', { class: 'ws-more' }, h('summary', {}, 'Describe your own'), this.customAdder('e.g. “It’s the end of the tax year”', async p => { if (p.kind === 'constraint') { this.ui.toast('That sounds like a requirement. Post it at the mailbox instead.'); return; } await R.addCondition('global', null, { label: p.label, detail: p.detail, axis: p.axis || 'other', value: p.value || 'other', source: 'custom' }); this.ui.renderPlace(); render(); }, 'condition')));
        const overrides = st.groups.map(g => { const e = R.effective(g.id); return e.overridden.length ? `${g.name} keeps its own ${e.overridden.map(c => c.label).join(', ')}` : null; }).filter(Boolean);
        if (overrides.length) body.append(h('p', { class: 'ws-hint' }, overrides.join(' · ')));
        body.append(h('div', { class: 'ws-nav' }, h('button', { class: 'btn ghost', onclick: () => { step = 1; render(); } }, '← Back'), h('span', { class: 'grow' }), h('button', { class: 'btn primary', onclick: () => this._w._close() }, 'Done')));
      }
    };
    render(); this._w = this.sheet({ title: 'World Station', kicker: 'Set up Perspective', cls: 'worldsheet', body });
  }

  // ------------------------------------------------------------------ studio
  studio(openId) {
    const st = S(); const body = h('div', { class: 'studio' });
    let current = openId || st.selected[0] || st.designs[st.designs.length - 1]?.id; let ops = []; let selReg = null; let mode = 'select'; let compareWith = null;
    const tree = h('div', { class: 'st-tree' }); const main = h('div', { class: 'st-main' });
    const roots = () => { const m = new Map(); st.designs.forEach(d => { const k = d.rootId || d.id; if (!m.has(k)) m.set(k, []); m.get(k).push(d); }); return [...m.values()].map(v => v.sort((a, b) => a.version - b.version)); };
    const renderTree = () => { tree.innerHTML = '';
      tree.append(h('div', { class: 'tree-acts' }, h('button', { class: 'btn ghost sm', onclick: () => this.ui.file.click() }, '+ Import')));
      if (!st.designs.length) tree.append(h('p', { class: 'muted pad' }, 'No designs yet.'));
      roots().forEach(fam => { tree.append(h('div', { class: 'fam' }, fam.map(d => h('button', { class: 'ver-item' + (d.id === current ? ' on' : ''), onclick: () => { current = d.id; ops = []; selReg = null; compareWith = null; renderTree(); renderMain(); } },
        h('img', { src: d.thumb, alt: '' }), h('div', {}, h('b', {}, d.name), h('span', {}, `v${d.version}${d.kind === 'revision' ? ' · edited mockup' : d.kind === 'upload' && d.parentId ? ' · imported revision' : ''}${st.baselineDesignId === d.id ? ' · live' : ''}`)))))); });
    };
    const renderMain = async () => {
      main.innerHTML = ''; const d = store.design(current); if (!d) { main.append(h('div', { class: 'empty big' }, h('p', {}, 'Import a design to start.'), h('button', { class: 'btn primary', onclick: () => this.ui.file.click() }, 'Import'))); return; }
      const nameIn = h('input', { type: 'text', class: 'title-in' }); nameIn.value = d.name; nameIn.size = Math.max(12, d.name.length + 2); nameIn.onchange = () => { d.name = nameIn.value; store.save('designs'); renderTree(); };
      const exps = st.experiments.filter(e => e.designIds.includes(d.id));
      main.append(h('div', { class: 'st-top' }, nameIn, h('span', { class: 'grow' }),
        h('button', { class: 'btn ghost sm', onclick: () => { st.selected = [d.id]; store.save('selected'); this.ui.toast('Carrying ' + d.name); } }, 'Carry'),
        h('button', { class: 'btn ghost sm', onclick: () => { const c = R.duplicateDesign(d.id); current = c.id; renderTree(); renderMain(); } }, 'Duplicate'),
        (() => { const sel = h('select', { class: 'mini' }, h('option', { value: '' }, 'Compare with…'), st.designs.filter(x => x.id !== d.id).map(x => h('option', { value: x.id, selected: compareWith === x.id }, x.name))); sel.onchange = () => { compareWith = sel.value || null; renderMain(); }; return sel; })(),
        (() => { const f = h('input', { type: 'file', accept: 'image/*', style: 'display:none', onchange: async e => { const file = e.target.files[0]; if (!file) return; const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(file); }); const nd = await R.importDesign(url, d.name.replace(/ v\d+$/, '') + ' (revised)', { parentId: d.id }); current = nd.id; renderTree(); renderMain(); } }); return h('button', { class: 'btn ghost sm', onclick: () => f.click() }, f, 'Import revision'); })(),
        h('button', { class: 'btn ghost sm danger', onclick: async () => { const ok = await this.ui.ask({ title: `Delete “${d.name}”?`, body: 'Experiments that used it keep their records.', options: [{ id: 'y', label: 'Delete', danger: true }, { id: 'n', label: 'Cancel' }] }); if (ok === 'y') { R.deleteDesign(d.id); current = st.designs[0]?.id; renderTree(); renderMain(); } } }, 'Delete')));
      main.append(h('div', { class: 'st-meta' }, `${d.w}×${d.h}px · added ${fmt(d.createdAt)} · ${exps.length} experiment${exps.length === 1 ? '' : 's'}`, d.understanding ? ' · ' + d.understanding.summary : d.status === 'reading' ? ' · mapping regions…' : '', d.kind === 'revision' ? h('span', { class: 'chip hyp' }, 'Edited mockup: overlay edits on an original screenshot') : null,
        d.prototypeUrl ? h('a', { href: d.prototypeUrl, target: '_blank', rel: 'noopener' }, ' · prototype ↗') : null));
      if (compareWith) { const o = store.design(compareWith); main.append(h('div', { class: 'compare-two' }, [d, o].map(x => h('figure', {}, h('img', { src: store.image(x.id), alt: '' }), h('figcaption', {}, x.name))))); return; }
      // editor
      const src = store.image(d.id); const img = await loadImg(src);
      const cv = h('canvas', { class: 'ed-canvas' }); cv.width = img.width; cv.height = img.height;
      const regLayer = h('div', { class: 'regions' }); const frame = h('div', { class: 'ed-frame' }, cv, regLayer);
      const regs = d.understanding?.regions || [];
      const draw = () => { renderOps(cv, img, ops); regLayer.innerHTML = '';
        regs.forEach(rg => { const [x, y, w, hh] = rg.bbox; regLayer.append(h('button', { class: 'reg' + (selReg && selReg.id === rg.id ? ' sel' : ''), title: rg.label, style: { left: x / 10 + '%', top: y / 10 + '%', width: w / 10 + '%', height: hh / 10 + '%' }, onclick: e => { e.stopPropagation(); selReg = { ...rg }; draw(); renderTools(); } }, h('span', {}, rg.label))); });
        if (selReg && !selReg.id) { const [x, y, w, hh] = selReg.bbox; regLayer.append(h('div', { class: 'reg sel custom', style: { left: x / 10 + '%', top: y / 10 + '%', width: w / 10 + '%', height: hh / 10 + '%' } })); } };
      // drag to select custom area / or move target
      let start = null, ghost = null;
      frame.addEventListener('pointerdown', ev => { if (ev.target.closest('.reg') && mode !== 'move') return; const rc = frame.getBoundingClientRect(); start = { x: (ev.clientX - rc.left) / rc.width, y: (ev.clientY - rc.top) / rc.height, rc }; ghost = h('div', { class: 'reg sel ghost' }); regLayer.append(ghost); frame.setPointerCapture(ev.pointerId); });
      frame.addEventListener('pointermove', ev => { if (!start) return; const { rc } = start; const x = (ev.clientX - rc.left) / rc.width, y = (ev.clientY - rc.top) / rc.height;
        if (mode === 'move' && selReg) { const [bx, by, bw, bh] = selReg.bbox; Object.assign(ghost.style, { left: (x * 1000 - bw / 2) / 10 + '%', top: (y * 1000 - bh / 2) / 10 + '%', width: bw / 10 + '%', height: bh / 10 + '%' }); }
        else Object.assign(ghost.style, { left: Math.min(x, start.x) * 100 + '%', top: Math.min(y, start.y) * 100 + '%', width: Math.abs(x - start.x) * 100 + '%', height: Math.abs(y - start.y) * 100 + '%' }); });
      frame.addEventListener('pointerup', ev => { if (!start) return; const { rc } = start; const x = (ev.clientX - rc.left) / rc.width, y = (ev.clientY - rc.top) / rc.height; ghost.remove();
        if (mode === 'move' && selReg) { const [, , bw, bh] = selReg.bbox; ops.push({ op: 'move', bbox: selReg.bbox, to: [Math.round(x * 1000 - bw / 2), Math.round(y * 1000 - bh / 2), bw, bh], label: selReg.label }); mode = 'select'; selReg = null; draw(); renderTools(); start = null; return; }
        const bb = [Math.min(x, start.x), Math.min(y, start.y), Math.abs(x - start.x), Math.abs(y - start.y)].map(v => Math.round(Math.max(0, Math.min(1, v)) * 1000)); start = null;
        if (bb[2] > 10 && bb[3] > 10) { selReg = { id: null, label: 'Selected area', bbox: bb }; draw(); renderTools(); } });
      const tools = h('div', { class: 'ed-tools' }); const opsList = h('div', { class: 'ed-ops' });
      const renderTools = () => { tools.innerHTML = '';
        if (mode === 'move') { tools.append(h('p', {}, h('b', {}, 'Move: '), 'drag on the design to where it should go.'), h('button', { class: 'btn ghost sm', onclick: () => { mode = 'select'; renderTools(); } }, 'Cancel')); return; }
        if (!selReg) { tools.append(h('p', { class: 'muted' }, regs.length ? 'Select a region on the design, or drag a box.' : 'Drag a box on the design to edit an area.'),
          h('button', { class: 'btn ghost sm', onclick: () => { selReg = { id: null, label: 'New text', bbox: [80, 80, 500, 70] }; addTextUI(true); } }, '+ Add a text block')); }
        else addTextUI(false);
        renderOpsList(); };
      const addTextUI = (isNew) => { tools.innerHTML = '';
        const txt = h('textarea', { rows: 2, placeholder: isNew ? 'New text' : 'Replacement text' }); const size = h('select', { class: 'mini' }, ['small', 'body', 'title', 'display'].map(s => h('option', { value: s, selected: s === 'body' }, s)));
        const fg = h('input', { type: 'color', value: '#1f2733', title: 'Text colour' }); const bg = h('input', { type: 'color', value: '#ffffff', title: 'Background colour' }); const autoBg = h('input', { type: 'checkbox', checked: true });
        tools.append(h('div', { class: 'sel-name' }, h('span', { class: 'muted' }, isNew ? 'Placing new text' : 'Selected'), h('b', {}, selReg.label), h('button', { class: 'x', onclick: () => { selReg = null; draw(); renderTools(); } }, '×')),
          txt, h('div', { class: 'row' }, size, h('label', { class: 'mini-l' }, 'Text ', fg), h('label', { class: 'mini-l' }, 'Fill ', bg), h('label', { class: 'mini-l' }, autoBg, ' match surroundings')),
          h('div', { class: 'tool-btns' },
            h('button', { class: 'btn primary sm', onclick: () => { if (!txt.value.trim()) return this.ui.toast('Write the text first.'); ops.push({ op: isNew ? 'add_text' : 'replace_text', bbox: selReg.bbox, text: txt.value, size: size.value, fg: fg.value, bg: autoBg.checked ? null : bg.value, label: selReg.label }); selReg = null; draw(); renderTools(); } }, isNew ? 'Add text' : 'Replace text'),
            !isNew ? h('button', { class: 'btn ghost sm', onclick: () => { ops.push({ op: 'hide', bbox: selReg.bbox, label: selReg.label }); selReg = null; draw(); renderTools(); } }, 'Remove') : null,
            !isNew ? h('button', { class: 'btn ghost sm', onclick: () => { mode = 'move'; renderTools(); } }, 'Move') : null,
            !isNew ? h('button', { class: 'btn ghost sm', onclick: () => { ops.push({ op: 'recolor', bbox: selReg.bbox, bg: bg.value, label: selReg.label }); selReg = null; draw(); renderTools(); } }, 'Recolour') : null,
            !isNew ? h('button', { class: 'btn ghost sm', onclick: () => { ops.push({ op: 'scale', bbox: selReg.bbox, factor: 1.25, label: selReg.label }); selReg = null; draw(); renderTools(); } }, 'Bigger') : null,
            !isNew ? h('button', { class: 'btn ghost sm', onclick: () => { ops.push({ op: 'scale', bbox: selReg.bbox, factor: 0.8, label: selReg.label }); selReg = null; draw(); renderTools(); } }, 'Smaller') : null,
            !isNew ? h('button', { class: 'btn ghost sm', onclick: () => { ops.push({ op: 'emphasize', bbox: selReg.bbox, fg: fg.value === '#1f2733' ? '#d9552f' : fg.value, label: selReg.label }); selReg = null; draw(); renderTools(); } }, 'Highlight') : null));
        renderOpsList(); };
      const renderOpsList = () => { opsList.innerHTML = ''; if (!ops.length) return;
        opsList.append(h('div', { class: 'sec-h' }, `Edits (${ops.length})`), ...ops.map((o, i) => h('div', { class: 'op' }, h('span', {}, `${o.op.replace('_', ' ')} · ${o.label || ''}${o.text ? ': “' + o.text.slice(0, 30) + '”' : ''}`), h('button', { class: 'x', onclick: () => { ops.splice(i, 1); draw(); renderOpsList(); } }, '×'))),
          h('div', { class: 'tool-btns' }, h('button', { class: 'btn primary', onclick: saveVersion }, 'Save as new version'), h('button', { class: 'btn ghost sm', onclick: () => { ops.pop(); draw(); renderOpsList(); } }, 'Undo'))); };
      const saveVersion = async () => { const url = cv.toDataURL('image/png'); const base = d.name.replace(/\s*\(live\)/i, '').replace(/ v\d+$/, ''); const nd = await R.importDesign(url, `${base} v${(st.designs.filter(x => x.rootId === d.rootId).reduce((m, x) => Math.max(m, x.version), 1)) + 1}`, { parentId: d.id, kind: 'revision', editOps: ops, note: 'Edited mockup: overlay edits on the original screenshot.' });
        this.ui.toast(`Saved ${nd.name}. You’re carrying it, take it back to the residents.`); current = nd.id; ops = []; renderTree(); renderMain(); };
      // AI assist
      const ai = h('details', { class: 'ai-assist' }, h('summary', {}, 'AI-assisted revision'));
      const instr = h('textarea', { rows: 2, placeholder: 'e.g. “Make it clear the number is not withdrawable”, or leave empty to use your insights' });
      const aiOut = h('div', { class: 'ai-out' });
      const aiBtn = h('button', { class: 'btn ghost sm', onclick: async () => { aiBtn.disabled = true; aiBtn.textContent = 'Thinking…';
        try { const r = await R.aiRedesign(d.id, instr.value.trim()); aiOut.innerHTML = '';
          aiOut.append(h('p', {}, r.rationale));
          (r.conflicts || []).forEach(c => aiOut.append(h('p', { class: 'warn' }, 'Conflict: ' + c)));
          const checks = (r.edits || []).map(e => { const reg = regs.find(x => x.id === e.region_id); const bbox = e.bbox && e.bbox.length === 4 ? e.bbox : reg?.bbox; if (!bbox) return null; const c = h('input', { type: 'checkbox', checked: true }); aiOut.append(h('label', { class: 'ai-edit' }, c, h('span', {}, h('b', {}, e.op.replace('_', ' ')), ` ${reg?.label || ''}${e.text ? ': “' + e.text + '”' : ''}`, h('em', {}, ' ' + (e.why || ''))))); return { c, e: { op: e.op === 'move' ? 'move' : e.op, bbox: e.op === 'move' ? reg?.bbox || bbox : bbox, to: e.op === 'move' ? bbox : undefined, text: e.text, fg: e.fg, bg: e.bg, size: e.size, label: reg?.label || '' } }; }).filter(Boolean);
          if (checks.length) aiOut.append(h('button', { class: 'btn primary sm', onclick: () => { checks.filter(x => x.c.checked).forEach(x => ops.push(x.e)); draw(); renderOpsList(); this.ui.toast('Applied as editable overlay edits'); } }, 'Apply selected edits'));
          if (r.what_to_test) aiOut.append(h('p', { class: 'muted' }, 'What to test: ' + r.what_to_test));
        } catch (e) { this.ui.toast(e.message, 'error'); } aiBtn.disabled = false; aiBtn.textContent = 'Propose edits'; } }, 'Propose edits');
      ai.append(instr, aiBtn, aiOut);
      main.append(h('div', { class: 'ed' }, frame, h('div', { class: 'ed-side' }, tools, opsList, ai, h('p', { class: 'fine' }, 'Edits are overlays on the original screenshot, saved as a new version. The original is never changed.'))));
      draw(); renderTools();
    };
    renderTree(); renderMain();
    const unsub = store.on(r => { if (r === 'designs') { renderTree(); } });
    this._w = this.sheet({ title: 'Design Studio', kicker: 'Revise & revisit', cls: 'studio-sheet', wide: true, body: h('div', { class: 'studio' }, tree, main), onClose: unsub });
  }

  pickDesign(title, exclude = []) {
    return new Promise(res => {
      const ds = S().designs.filter(d => !exclude.includes(d.id));
      const close = v => { m.remove(); this.ui.modalOpen--; res(v); };
      const m = h('div', { class: 'modal-wrap', onclick: e => { if (e.target === m) close(null); } }, h('div', { class: 'modal sheet-paper wide' }, h('h3', {}, title),
        ds.length ? h('div', { class: 'pick-grid' }, ds.map(d => h('button', { onclick: () => close(d.id) }, h('img', { src: d.thumb, alt: '' }), h('span', {}, d.name)))) : h('p', { class: 'muted' }, 'No other designs in your inventory.'),
        h('div', { class: 'modal-acts' }, h('button', { class: 'btn ghost', onclick: () => close(null) }, 'Cancel'))));
      m._close = () => close(null); this.ui.modalOpen++; document.body.append(m);
    });
  }

  // ------------------------------------------------------------------ notebook
  // Research behind the residents' reactions: which real observations each run drew on.
  async nbEvidence(body) {
    const st = S(); const runs = st.experiments.filter(e => e.status === 'done' && e.retrieval && e.retrieval.entries).slice().reverse();
    const wrap = h('div', { class: 'nb-ev' }); body.append(wrap);
    if (!runs.length) { wrap.append(h('div', { class: 'empty big' }, h('p', {}, 'No grounded runs yet. Show a design to someone; the research their reactions drew on will appear here.'))); return; }
    const ids = [...new Set(runs.flatMap(e => e.retrieval.entries.map(x => x.id)))];
    let full = {}; try { const r = await post('kb/entries', { ids }); full = Object.fromEntries(r.entries.map(e => [e.id, e])); } catch (e) { /* fall back to what the run stored */ }
    runs.forEach((exp, n) => {
      const used = new Set(exp.reactions.flatMap(x => (x.evidence_used || []).map(u => u.id)));
      const t = exp.retrieval.trace || {};
      wrap.append(h('details', { class: 'ins', open: n === 0 }, h('summary', {}, h('div', { class: 'ins-h' }, h('b', {}, `${exp.designNames.join(' + ')} · ${exp.groupName}`),
          h('span', { class: 'muted' }, `${exp.retrieval.entries.length} relevant of ${t.candidates || '?'} candidates (${t.corpus_size || '?'} in the knowledge base) · ${fmt(exp.ts)}`))),
        h('div', { class: 'ins-body' },
          t.not_covered ? h('p', { class: 'muted' }, 'Not covered by the evidence: ' + t.not_covered) : null,
          ...exp.retrieval.entries.map(e => { const f = full[e.id] || {}; const src = f.source || e.source || {};
            const who = exp.reactions.filter(x => (x.evidence_used || []).some(u => u.id === e.id)).map(x => exp.residentNames[x.residentId]);
            return h('div', { class: 'ev-card' + (used.has(e.id) ? ' used' : '') },
              h('div', { class: 'ev-top' }, h('span', { class: 'chip ' + (e.kind === 'behavior' ? 'obs' : 'hyp') }, e.kind === 'behavior' ? 'Observed behaviour' : e.kind === 'principle' ? 'Research principle' : 'Project UT'),
                f.evidence_type ? h('span', { class: 'muted small' }, f.evidence_type + (f.sample ? ' · ' + f.sample : '')) : null, h('span', { class: 'grow' }),
                who.length ? h('span', { class: 'small' }, 'Used by ' + who.join(', ')) : h('span', { class: 'muted small' }, 'Retrieved, not used')),
              h('p', {}, h('b', {}, 'Observed: '), f.observed_behavior || e.behavior || e.title),
              f.user_quote ? h('p', { class: 'why-q' }, '“' + f.user_quote + '”' + (f.quote_speaker ? ' — ' + f.quote_speaker : '')) : null,
              f.mechanism ? h('p', {}, h('b', {}, 'Mechanism: '), f.mechanism) : null,
              h('p', {}, h('b', {}, 'Why it applies here: '), e.applies_because || ''), e.caution ? h('p', { class: 'muted' }, 'Difference: ' + e.caution) : null,
              f.source_span ? h('details', { class: 'ev-span' }, h('summary', {}, 'Source passage (checked word-for-word)'), h('blockquote', {}, f.source_span)) : null,
              h('p', { class: 'muted small' }, src.url ? h('a', { href: src.url, target: '_blank', rel: 'noopener' }, src.title || src.url) : (src.title || ''), [src.publisher, src.published, src.license].filter(Boolean).map(x => ' · ' + x).join(''))); }))));
    });
  }

  notebook() {
    const st = S(); const body = h('div', { class: 'nb' }); let filter = 'all';
    const FIELDS = [['observation', 'Observation'], ['evidence', 'Evidence'], ['interpretation', 'Interpretation'], ['assumption', 'Assumption challenged'], ['alternative', 'Alternative explanation'], ['implication', 'Design implication'], ['conditions', 'Applies when'], ['constraints', 'Constraints'], ['next_experiment', 'Next experiment'], ['validation', 'Still unverified']];
    const render = () => { body.innerHTML = '';
      const list = st.insights.filter(i => filter === 'all' || (filter === 'starred' ? i.starred : i.designId === filter));
      body.append(h('div', { class: 'nb-bar' },
        h('div', { class: 'nb-tabs' }, [['all', 'All'], ['starred', 'Starred'], ['evidence', 'Research behind it']].map(([k, l]) => h('button', { class: 'nb-tab' + (filter === k ? ' on' : ''), onclick: () => { filter = k; render(); } }, l))),
        (() => { const s = h('select', { class: 'mini' }, h('option', { value: '' }, 'All designs'), [...new Set(st.insights.map(i => i.designId))].map(id => h('option', { value: id, selected: filter === id }, st.insights.find(i => i.designId === id)?.designName))); s.onchange = () => { filter = s.value || 'all'; render(); }; return s; })(),
        h('span', { class: 'grow' }),
        h('div', { class: 'nb-export' }, h('button', { class: 'lnk', onclick: () => copyMd() }, 'Copy Markdown'), h('button', { class: 'lnk', onclick: () => downloadMd() }, 'Download .md'), h('button', { class: 'lnk', onclick: () => this.archive('reports') }, 'Full UT report'))));
      if (filter === 'evidence') return this.nbEvidence(body);
      if (!list.length) { body.append(h('div', { class: 'empty big' }, h('p', { class: 't-body' }, st.insights.length ? 'Nothing matches this filter.' : 'No insights yet. Interview a resident and save what changes your judgment.'))); return; }
      // one insight = headline, where it came from, the implication; open it for the reasoning
      const GROUPS = [['What we saw', ['observation', 'evidence']], ['Why', ['interpretation', 'assumption', 'alternative']], ['Scope', ['conditions', 'constraints']], ['Next', ['next_experiment', 'validation']]];
      const LABEL = Object.fromEntries(FIELDS);
      const field = (i, k) => { const p = h('p', { class: 't-body', contenteditable: 'true', spellcheck: 'false' }, i[k] || ''); p.onblur = () => { i[k] = p.textContent; store.save('insights'); }; return h('div', { class: 'nb-fld' }, h('span', { class: 't-label' }, LABEL[k]), p); };
      list.forEach(i => {
        const groups = GROUPS.map(([g, keys]) => { const ks = keys.filter(k => (i[k] || '').trim()); return ks.length ? h('section', { class: 'nb-group' }, h('h4', { class: 't-title' }, g), ...ks.map(k => field(i, k))) : null; }).filter(Boolean);
        const card = h('details', { class: 'ins' }, h('summary', {},
            h('button', { class: 'star' + (i.starred ? ' on' : ''), title: i.starred ? 'Unstar' : 'Star', 'aria-label': 'Star', onclick: e => { e.preventDefault(); i.starred = !i.starred; store.save('insights'); render(); } }, i.starred ? '★' : '☆'),
            h('div', { class: 'ins-h' }, h('span', { class: 'ins-title' }, i.title),
              h('span', { class: 't-meta' }, [i.designName, i.groupName, i.residentName, fmt(i.ts)].filter(Boolean).join(' · ')),
              i.implication ? h('span', { class: 'ins-impl' }, i.implication) : null),
            h('span', { class: 'ins-tag' }, 'Unvalidated')),
          h('div', { class: 'ins-body' },
            i.region ? h('p', { class: 't-meta' }, '↗ About: ' + i.region.label) : null,
            i.implication ? h('div', { class: 'nb-key' }, h('span', { class: 't-label' }, 'Design implication'), (() => { const p = h('p', { class: 'ins-key', contenteditable: 'true', spellcheck: 'false' }, i.implication); p.onblur = () => { i.implication = p.textContent; store.save('insights'); }; return p; })()) : null,
            h('div', { class: 'nb-groups' }, ...groups),
            h('div', { class: 'ins-acts' }, h('button', { class: 'lnk', onclick: () => this.archive('timeline', { exp: i.experimentIds[0] }) }, 'Open the experiment'), h('button', { class: 'lnk danger', onclick: () => { st.insights = st.insights.filter(x => x !== i); store.save('insights'); render(); } }, 'Delete'))));
        body.append(card);
      });
    };
    const md = () => '# Research notebook — ' + st.project.name + '\n\n_All insights come from synthetic AI participants and are unvalidated hypotheses._\n\n' + st.insights.map(i => `## ${i.title}\n_${[i.designName, i.groupName, i.residentName].filter(Boolean).join(' · ')} · ${fmt(i.ts)}_\n\n` + FIELDS.map(([k, l]) => `- **${l}:** ${i[k] || ''}`).join('\n')).join('\n\n');
    const copyMd = async () => { await navigator.clipboard.writeText(md()); this.ui.toast('Copied as Markdown'); };
    const downloadMd = () => { const a = h('a', { href: URL.createObjectURL(new Blob([md()], { type: 'text/markdown' })), download: 'perspective-notebook.md' }); a.click(); };
    render(); this.sheet({ title: 'Research notebook', kicker: `${st.insights.length} insight${st.insights.length === 1 ? '' : 's'}`, cls: 'notebook', wide: true, body });
  }

  // ------------------------------------------------------------------ archive
  archive(tab = 'timeline', opts = {}) {
    const st = S(); const body = h('div', { class: 'arch' }); const tabs = h('div', { class: 'nb-tabs arch-tabs', role: 'tablist' }); const pane = h('div', { class: 'arch-pane' });
    const TABS = [['timeline', 'Timeline'], ['perspectives', 'Perspectives'], ['compare', 'Compare runs'], ['reports', 'Full UT reports'], ['research', 'Research shelf'], ['backup', 'Backup']];
    const go = t => { tab = t; [...tabs.children].forEach(b => b.classList.toggle('on', b.dataset.t === t)); pane.innerHTML = ''; pane.scrollTop = 0; this['arch_' + t](pane, opts, go); opts = {}; };
    TABS.forEach(([k, l]) => tabs.append(h('button', { class: 'nb-tab', role: 'tab', 'data-t': k, onclick: () => go(k) }, l)));
    body.append(h('div', { class: 'arch-bar' }, tabs), pane); this._w = this.sheet({ title: 'Research Archive', kicker: 'Every experiment, kept as its own record', cls: 'archive', wide: true, body });
    go(tab);
  }
  expCard(e, open) {
    const st = S();
    const condChips = (label, l, cls = '') => l && l.length ? h('div', { class: 'cond-line' }, h('span', { class: 'cl-l' }, label), l.map(c => h('span', { class: 'chip ' + cls, title: c.detail || '' }, c.label))) : null;
    const ind = Object.entries(e.snapshot.individual || {}).filter(([, v]) => v.length);
    return h('details', { class: 'exp', open: !!open }, h('summary', {},
      h('div', { class: 'exp-thumbs' }, e.designIds.map(id => { const d = store.design(id); return d ? h('img', { src: d.thumb, alt: '' }) : h('span', { class: 'gone' }, '×'); })),
      h('div', { class: 'exp-h' }, h('span', { class: 'ins-title' }, `${KIND_LABEL[e.kind] || e.kind} · ${e.groupName}`), h('span', { class: 't-meta' }, (e.designNames.join(' vs ') || 'No design') + ' · ' + fmt(e.ts))),
      h('span', { class: 'arch-tag' }, Object.values(e.participants || {}).every(p => p.fresh) ? 'Fresh participants' : 'Returning participants'), e.status === 'error' ? h('span', { class: 'arch-tag bad' }, 'Failed') : null),
      h('div', { class: 'exp-body' },
        h('div', { class: 'exp-ctx' }, h('div', { class: 'sec-h' }, 'Effective context'), condChips('World', e.snapshot.global, 'world'), condChips('Here', e.snapshot.group), ...ind.map(([rid, l]) => condChips(e.residentNames[rid], l, 'ind')), condChips('Requirements', (e.snapshot.constraints || []).map(c => ({ label: c.title, detail: c.description })), 'req'),
          !(e.snapshot.global?.length || e.snapshot.group?.length || ind.length) ? h('p', { class: 'muted' }, 'Baseline conditions') : null, h('p', { class: 'muted small' }, 'Who: ' + (e.snapshot.traits || '')), e.snapshot.evidence?.length ? h('p', { class: 'muted small' }, `Grounded in ${e.snapshot.evidence.length} research snippet(s)`) : h('p', { class: 'muted small' }, 'No imported research matched: profiles are AI assumptions')),
        h('div', { class: 'exp-rx' }, e.reactions.map(rx => { const r = store.resident(rx.residentId); const conv = e.conversations[rx.residentId] || [];
          return h('div', { class: 'rx' }, r ? portraitEl(LOOK_OF(r), rx.mood || 'neutral', 40) : null, h('div', {}, h('b', {}, e.residentNames[rx.residentId] || '?'), rx.mood ? h('span', { class: 'mood m-' + rx.mood }, rx.mood) : null, h('p', { class: 'q' }, '“' + (rx.first_impression || rx.error || '') + '”'), rx.interpretation ? h('p', { class: 't-body' }, rx.interpretation) : null, rx.context_influence ? h('p', { class: 'shaped' }, h('span', { class: 't-label' }, 'Shaped by'), ' ', rx.context_influence) : null,
            conv.length ? h('details', { class: 'conv' }, h('summary', {}, `Interview (${conv.length} lines)`), conv.map(m => h('p', { class: m.role }, h('b', {}, m.role === 'designer' ? 'You: ' : (e.residentNames[rx.residentId] + ': ')), m.region ? h('span', { class: 'chip sm' }, '↗ ' + m.region.label) : null, m.text))) : null,
            r && !r.retired ? h('button', { class: 'lnk', onclick: () => { this._w._close(); this.ui.interview.open(e.id, r.id); } }, 'Interview again') : null)); }),
          Object.entries(e.conversations).filter(([rid]) => !e.reactions.some(x => x.residentId === rid)).map(([rid, conv]) => h('div', { class: 'rx' }, h('div', {}, h('b', {}, e.residentNames[rid]), conv.map(m => h('p', { class: m.role }, h('b', {}, m.role === 'designer' ? 'You: ' : ''), m.text)))))),
        e.insightIds.length ? h('div', { class: 'exp-ins' }, h('div', { class: 'sec-h' }, 'Insights'), e.insightIds.map(id => st.insights.find(i => i.id === id)).filter(Boolean).map(i => h('p', {}, '● ' + i.title))) : null));
  }
  arch_timeline(pane, opts) {
    const st = S(); const exps = [...st.experiments].filter(e => e.status !== 'running').reverse();
    if (!exps.length) return pane.append(h('div', { class: 'empty big' }, h('p', {}, 'No experiments yet. Carry a design to a house and show it.')));
    exps.forEach(e => pane.append(this.expCard(e, opts.exp === e.id)));
    if (opts.exp) setTimeout(() => pane.querySelector('details[open]')?.scrollIntoView({ block: 'start' }), 50);
  }
  arch_perspectives(pane, opts) {
    const st = S(); const designIds = [...new Set(st.experiments.filter(e => e.status === 'done' && e.kind !== 'chat').flatMap(e => e.designIds))];
    if (!designIds.length) return pane.append(h('div', { class: 'empty big' }, h('p', {}, 'Show a design in two places to see its realities side by side.')));
    let cur = opts.design && designIds.includes(opts.design) ? opts.design : designIds[designIds.length - 1];
    const sel = h('select', {}, designIds.map(id => h('option', { value: id, selected: id === cur }, store.design(id)?.name || st.experiments.find(e => e.designIds.includes(id))?.designNames[0])));
    const out = h('div', {}); sel.onchange = () => { cur = sel.value; render(); };
    const render = () => { out.innerHTML = '';
      const exps = st.experiments.filter(e => e.status === 'done' && e.designIds[e.designIds.length - 1] === cur && e.kind !== 'chat');
      const d = store.design(cur);
      out.append(h('div', { class: 'persp-head' }, d ? h('img', { src: d.thumb, alt: '' }) : null, h('div', {}, h('div', { class: 'kicker' }, 'Same design'), h('h3', { class: 't-display' }, 'Different realities'), h('p', { class: 'muted' }, `${exps.length} run${exps.length === 1 ? '' : 's'} across ${new Set(exps.map(e => e.groupId)).size} environment${new Set(exps.map(e => e.groupId)).size === 1 ? '' : 's'}. Each column is one experiment with its own effective conditions.`))));
      const cols = h('div', { class: 'persp-cols' });
      exps.slice(-6).forEach(e => cols.append(h('div', { class: 'persp-col' }, h('div', { class: 'pc-h' }, h('b', {}, e.groupName), h('span', { class: 'muted' }, fmt(e.ts) + ' · ' + (KIND_LABEL[e.kind] || e.kind))),
        h('div', { class: 'pc-cond' }, [...(e.snapshot.global || []), ...(e.snapshot.group || [])].map(c => h('span', { class: 'chip sm' }, c.label)), !(e.snapshot.global?.length || e.snapshot.group?.length) ? h('span', { class: 'chip sm ghost' }, 'baseline') : null, (e.snapshot.constraints || []).map(c => h('span', { class: 'chip sm req' }, c.title))),
        e.reactions.filter(x => !x.error).map(rx => { const r = store.resident(rx.residentId); const reg = d?.understanding?.regions?.find(q => q.id === rx.focus_region_id);
          return h('div', { class: 'pc-rx' }, h('div', { class: 'pc-who' }, r ? portraitEl(LOOK_OF(r), rx.mood || 'neutral', 32) : null, h('b', {}, e.residentNames[rx.residentId]), h('span', { class: 'mood m-' + rx.mood }, rx.mood)), h('p', {}, rx.interpretation || rx.first_impression), reg ? h('p', { class: 'muted small' }, 'Looked at: ' + reg.label) : null); }))));
      out.append(cols);
      if (exps.length < 2) out.append(h('p', { class: 'muted' }, 'Carry this design to a second place (or change a house’s conditions and run again) to see another reality.'));
      else out.append(h('div', { class: 'c-acts' }, h('button', { class: 'btn ghost', onclick: () => { this._w._close(); this.ui.interview.mentor(); } }, 'Discuss these realities with Wren')));
    };
    pane.append(h('div', { class: 'row' }, h('label', { class: 'lbl' }, 'Design'), sel), out); render();
  }
  arch_compare(pane) {
    const st = S(); const exps = st.experiments.filter(e => e.status === 'done' && e.kind !== 'chat');
    if (exps.length < 2) return pane.append(h('div', { class: 'empty big' }, h('p', {}, 'Run at least two experiments to compare them.')));
    const opt = e => h('option', { value: e.id }, `${fmt(e.ts)} · ${e.groupName} · ${e.designNames.join(' vs ')}`);
    const a = h('select', {}, [...exps].reverse().map(opt)), b = h('select', {}, [...exps].reverse().map(opt)); if (exps.length > 1) b.selectedIndex = 1;
    const diffEl = h('div', { class: 'diff' }), res = h('div', { class: 'cmp-res' });
    const update = () => { const A_ = exps.find(e => e.id === a.value), B = exps.find(e => e.id === b.value); diffEl.innerHTML = ''; res.innerHTML = '';
      if (A_ === B) return diffEl.append(h('p', { class: 'muted' }, 'Pick two different runs.'));
      const d = R.diffExperiments(B, A_);
      diffEl.append(h('div', { class: 'diff-h' }, h('b', {}, 'What differs'), h('span', { class: 'chip ' + (d.length === 1 ? 'ok' : 'req') }, d.length === 1 ? 'Controlled: one variable' : d.length === 0 ? 'Nothing differs' : `Not controlled: ${d.length} variables`)), h('ul', {}, d.map(x => h('li', {}, x))));
      diffEl.append(h('button', { class: 'btn primary', onclick: async ev => { ev.target.disabled = true; ev.target.textContent = 'Analyzing…'; try { const r = await R.compareExperiments(B.id, A_.id); showRes(r); } catch (e) { this.ui.toast(e.message, 'error'); } ev.target.disabled = false; ev.target.textContent = 'Analyze the shift'; } }, 'Analyze the shift'));
    };
    const showRes = r => { res.innerHTML = ''; res.append(h('h3', { class: 't-display' }, r.headline), r.controlled === false ? h('p', { class: 'warn' }, 'Not a controlled comparison: interpret with care.') : null,
      h('div', { class: 'shifts' }, (r.shifts || []).map(s => h('div', { class: 'shift' }, h('b', {}, s.who), h('div', { class: 'ba' }, h('span', {}, s.before), h('i', {}, '→'), h('span', {}, s.after)), h('p', { class: 'muted' }, s.why)))),
      h('div', { class: 'fld key' }, h('span', {}, 'Interpretation'), h('p', {}, r.interpretation)), h('div', { class: 'fld key' }, h('span', {}, 'Design implication'), h('p', {}, r.design_implication)), h('div', { class: 'fld' }, h('span', {}, 'Don’t conclude'), h('p', {}, r.caution)), h('div', { class: 'fld' }, h('span', {}, 'Next'), h('p', {}, r.next_experiment))); };
    a.onchange = update; b.onchange = update;
    pane.append(h('div', { class: 'two' }, h('div', {}, h('label', { class: 'lbl' }, 'Run A (later)'), a), h('div', {}, h('label', { class: 'lbl' }, 'Run B (earlier)'), b)), diffEl, res);
    (st.comparisons || []).slice(0, 5).forEach(c => pane.append(h('details', { class: 'past' }, h('summary', {}, fmt(c.ts) + ' · ' + c.headline), h('ul', {}, c.diff.map(x => h('li', {}, x))), h('p', {}, c.interpretation))));
    update();
  }
  arch_reports(pane, opts) {
    const st = S(); const ids = opts.designs || st.selected.slice(0, 2);
    const frame = h('iframe', { class: 'classic', src: '/classic', title: 'UT Agent full report' });
    const send = (autorun) => { const ds = ids.map(id => store.design(id)).filter(Boolean); if (!ds.length) return this.ui.toast('Carry one design (or two for A/B) first.'); frame.contentWindow.postMessage({ type: 'perspective:analyze', designs: ds.map(d => ({ name: d.name, image: store.image(d.id) })), goal: st.project.goal || d0goal(ds[0]), autorun }, location.origin); };
    const d0goal = d => d.understanding?.primary_goal || '';
    let hist = []; try { hist = JSON.parse(localStorage.getItem('ut_analysis_history') || '[]'); } catch (e) {}
    const sel = ids.map(id => store.design(id)).filter(Boolean);
    pane.append(h('div', { class: 'rep-bar' }, h('div', {}, h('b', {}, 'The original UT Agent'), h('p', { class: 'muted' }, 'Executive summary, A/B comparison by dimension, first impression to decision, element-level friction, what to improve with priority, suggested redesign with impact and effort, visual redesign examples, a real UT facilitation plan, PDF and Markdown export, editing and favorites.')),
      h('div', { class: 'rep-acts' }, h('span', { class: 'muted' }, sel.length ? 'For: ' + sel.map(d => d.name).join(' vs ') : 'Carry 1 design (or 2 for A/B)'), h('button', { class: 'btn primary', disabled: !sel.length, onclick: () => send(true) }, sel.length > 1 ? 'Run A/B report' : 'Run full report'), h('button', { class: 'btn ghost', disabled: !sel.length, onclick: () => send(false) }, 'Load without running'))),
      hist.length ? h('div', { class: 'rep-hist' }, h('span', { class: 'muted' }, `${hist.length} saved report${hist.length > 1 ? 's' : ''}:`), hist.slice(0, 8).map(it => h('button', { class: 'chip', onclick: () => frame.contentWindow.postMessage({ type: 'perspective:history', id: it.id }, location.origin) }, (it.starred ? '★ ' : '') + (it.data?.screen_title || it.data?.screen_summary?.slice?.(0, 28) || it.type) + ' · ' + fmt(it.timestamp)))) : '', frame);
    if (opts.autorun) { const onReady = e => { if (e.data?.type === 'perspective:classic-ready') { removeEventListener('message', onReady); send(true); } }; addEventListener('message', onReady); }
  }
  arch_research(pane) {
    const st = S();
    const render = () => { pane.innerHTML = '';
      pane.append(h('p', { class: 'muted' }, 'Import interview transcripts, usability findings, customer feedback, personas or product docs. Residents’ profiles mark a trait “research” only when a passage supports it. Retrieval runs in your browser; only the most relevant snippets are sent with a request.'));
      const tog = h('input', { type: 'checkbox' }); tog.checked = st.settings.useBuiltin; tog.onchange = () => { st.settings.useBuiltin = tog.checked; store.save('settings'); };
      pane.append(h('label', { class: 'doc' }, h('span', { class: 'switch' }, tog, h('span')), h('div', {}, h('span', { class: 'ins-title' }, 'Existing project research'), h('span', { class: 't-meta' }, 'Pension UT insights and pension user insights that came with UT Agent (retrieved on the server).'))));
      st.research.forEach(doc => { const t = h('input', { type: 'checkbox' }); t.checked = !doc.off; t.onchange = () => { doc.off = !t.checked; store.save('research'); };
        pane.append(h('div', { class: 'doc' }, h('label', { class: 'switch' }, t, h('span')), h('div', {}, h('span', { class: 'ins-title' }, doc.title), h('span', { class: 't-meta' }, `${doc.kind} · ${Math.round(doc.text.length / 1000)}k characters · added ${fmt(doc.addedAt)}`)), h('button', { class: 'x', onclick: () => { st.research = st.research.filter(d => d !== doc); store.save('research'); render(); } }, '×'))); });
      const kind = h('select', { class: 'mini' }, ['Interview transcript', 'Usability findings', 'Customer feedback', 'Personas', 'Product documentation', 'Other'].map(k => h('option', {}, k)));
      const file = h('input', { type: 'file', multiple: true, hidden: true, accept: '.txt,.md,.csv,.json,.tsv,.html,text/*', onchange: async e => { for (const f of e.target.files) { const text = await f.text(); st.research.push({ id: uid('doc'), title: f.name, kind: kind.value, text: text.slice(0, 400000), addedAt: Date.now() }); } store.save('research'); render(); } });
      const ta = h('textarea', { rows: 4, placeholder: 'Or paste research text here…' }); const title = h('input', { type: 'text', placeholder: 'Title' });
      pane.append(h('section', { class: 'add-doc' }, h('h4', { class: 't-title' }, 'Add research'),
        h('div', { class: 'add-row' }, h('label', { class: 't-label' }, 'Type'), kind, h('span', { class: 'grow' }), h('button', { class: 'btn ghost sm', onclick: () => file.click() }, 'Choose files…'), file),
        h('p', { class: 't-fine' }, '.txt, .md, .csv, .json, .tsv or .html. Or paste text below.'), title, ta, h('div', { class: 'add-row' }, h('span', { class: 'grow' }), h('button', { class: 'btn ghost sm', onclick: () => { if (!ta.value.trim()) return; st.research.push({ id: uid('doc'), title: title.value || 'Pasted research', kind: kind.value, text: ta.value, addedAt: Date.now() }); store.save('research'); render(); } }, 'Add pasted text'))));
    };
    render();
  }
  arch_backup(pane) {
    const row = (title, desc, btn) => h('div', { class: 'doc' }, h('div', {}, h('span', { class: 'ins-title' }, title), h('span', { class: 't-meta' }, desc)), btn);
    const f = h('input', { type: 'file', accept: '.json', hidden: true, onchange: async e => { try { await store.importAll(JSON.parse(await e.target.files[0].text())); location.reload(); } catch (err) { this.ui.toast(err.message, 'error'); } } });
    pane.append(h('p', { class: 't-body arch-lede' }, 'Everything lives in this browser. Export a backup to move it to another device or keep it safe.'),
      row('Export backup', 'Download designs, experiments, insights and settings as one JSON file.', h('button', { class: 'btn primary sm', onclick: async () => { const data = await store.exportAll(); const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })), download: `perspective-${new Date().toISOString().slice(0, 10)}.json` }); a.click(); } }, 'Export')),
      row('Import backup', 'Replace what’s in this browser with a backup file.', h('button', { class: 'btn ghost sm', onclick: () => f.click() }, f, 'Import…')),
      row('Reset village', 'Delete everything in this browser. Saved full UT reports are kept.', h('button', { class: 'btn ghost sm danger', onclick: async () => { const ok = await this.ui.ask({ title: 'Reset Perspective?', body: 'Deletes all designs, experiments, insights and settings in this browser. Saved full UT reports are kept. Export a backup first if unsure.', options: [{ id: 'y', label: 'Reset everything', danger: true }, { id: 'n', label: 'Cancel' }] }); if (ok === 'y') { await store.reset(); location.reload(); } } }, 'Reset…')));
  }

  // ------------------------------------------------------------------ Wren's shelf
  async kb() {
    const body = h('div', { class: 'kb' }, h('p', { class: 'muted' }, 'Wren cites only these public sources, and only when they apply. Summaries are paraphrased; follow the links for the originals.'));
    const q = h('input', { type: 'search', placeholder: 'Filter…' }); body.append(q); const list = h('div', {}); body.append(list);
    let items = []; try { items = await get('kb'); } catch (e) { list.append(h('p', {}, 'Couldn’t load the shelf.')); }
    const render = () => { list.innerHTML = ''; const t = q.value.toLowerCase(); items.filter(e => !t || (e.title + e.summary + e.tags.join(' ')).toLowerCase().includes(t)).forEach(e => list.append(h('div', { class: 'cite' }, h('div', { class: 'c-t' }, e.url ? h('a', { href: e.url, target: '_blank', rel: 'noopener' }, e.title) : e.title), h('div', { class: 'c-s' }, `${e.source}, ${e.year}`), h('p', {}, e.summary), h('p', { class: 'c-lim' }, 'Limits: ' + e.limitations)))); };
    q.oninput = render; render(); this.sheet({ title: 'Wren’s bookshelf', kicker: 'Research knowledge base', body });
  }

  // ------------------------------------------------------------------ build a custom research house
  lot(lotIndex, fromGroupId) {
    const st = S(); const used = st.groups.map(g => g.location);
    if (lotIndex == null) lotIndex = LOTS.findIndex((_, i) => !used.includes('lot' + i));
    if (lotIndex < 0) return this.ui.toast('All lots are taken. Edit an existing house’s conditions instead.');
    const src = fromGroupId ? store.group(fromGroupId) : null;
    const f = { name: src ? src.name.replace(/’s Plaza|Café|Library/, '').trim() + ' — variant' : '', traits: src?.traits || '', purpose: src ? `Same people as ${src.name}, different conditions.` : '', color: ['plum', 'moss', 'rose', 'copper'][lotIndex % 4], conditions: src ? JSON.parse(JSON.stringify(src.conditions)) : [] };
    const name = h('input', { type: 'text', placeholder: 'e.g. Small-business owners, Seniors in Busan, Market B' }); name.value = f.name;
    const traits = h('textarea', { rows: 3, placeholder: 'Who lives here? Persistent characteristics relevant to your design.' }); traits.value = f.traits;
    const purpose = h('input', { type: 'text', placeholder: 'What do you want to learn from them?' }); purpose.value = f.purpose;
    const colors = h('div', { class: 'swatches' }, ['plum', 'moss', 'rose', 'copper', 'teal', 'mustard'].map(c => h('button', { type: 'button', class: 'sw' + (f.color === c ? ' on' : ''), style: { background: A.ROOF_STYLES[c][1] }, title: c, onclick: e => { f.color = c; [...colors.children].forEach(b => b.classList.toggle('on', b === e.target)); } })));
    const condBox = h('div', { class: 'presets' }); const renderConds = () => { condBox.innerHTML = ''; R.PRESETS.forEach(p => { const on = f.conditions.some(c => c.label === p.label); condBox.append(h('button', { type: 'button', class: 'chip ' + (on ? 'on' : 'add'), onclick: () => { if (on) f.conditions = f.conditions.filter(c => c.label !== p.label); else { f.conditions = f.conditions.filter(c => !(c.axis === p.axis && p.axis !== 'device' && p.axis !== 'other')); f.conditions.push({ ...p, id: uid('c'), source: 'preset' }); } renderConds(); } }, (on ? '✓ ' : '+ ') + p.label)); }); };
    renderConds();
    const body = h('form', { class: 'form', onsubmit: e => { e.preventDefault(); if (!name.value.trim()) return this.ui.toast('Name the house.');
      const gid = uid('g'); const names = ['Noa', 'Iris', 'Kai', 'Elif', 'Tomas', 'Yuna', 'Omar', 'Bea', 'Luca', 'Hana', 'Ravi', 'Zoe']; const usedN = new Set(st.residents.map(r => r.name));
      const srcRes = src ? store.residentsOf(src.id) : [null, null, null];
      const res = srcRes.map((sr, i) => ({ id: uid('r'), name: names.find(n => !usedN.has(n) && (usedN.add(n), true)) || 'Guest', groupId: gid, seed: uid('s'), palette: sr?.palette || ['warm', 'cool', 'earth'][i % 3], profile: sr?.profile ? JSON.parse(JSON.stringify(sr.profile)) : null, conditions: [], memory: { sessions: [] }, clonedFrom: sr?.id || null, createdAt: Date.now() }));
      st.residents.push(...res);
      st.groups.push({ id: gid, location: 'lot' + lotIndex, kind: 'custom', name: name.value.trim(), color: f.color, traits: traits.value, purpose: purpose.value, conditions: f.conditions, overrides: [], residents: res.map(r => r.id), duplicatedFrom: src?.id || null });
      R.rememberBaselines(); store.save('groups'); this._w._close(); this.ui.toast(`${name.value.trim()} is built. Its residents are moving in.`);
      setTimeout(() => this.ui.game.travel('lot' + lotIndex), 300); } },
      src ? h('p', { class: 'muted' }, `Duplicating ${src.name}: the residents get the same profiles but no memory, so the conditions are the variable you change.`) : null,
      h('label', { class: 'lbl' }, 'House name'), name, h('label', { class: 'lbl' }, 'Who lives here (persistent)'), traits, h('label', { class: 'lbl' }, 'Research purpose'), purpose,
      h('label', { class: 'lbl' }, 'Experimental conditions (temporary)'), condBox, h('label', { class: 'lbl' }, 'Roof'), colors,
      h('div', { class: 'acts' }, h('button', { class: 'btn primary', type: 'submit' }, 'Build house')));
    this._w = this.sheet({ title: src ? 'Duplicate with different conditions' : 'Build a research house', kicker: 'Custom research environment', body });
  }
}

// ------------------------------------------------------------------ overlay compositor for studio edits
// Ops use bbox in 0–1000 of the image. Everything is drawn over the original pixels.
function sampleBg(x, img, bx, by, bw, bh) {
  const c = A.canvas(img.width, img.height).getContext('2d'); c.drawImage(img, 0, 0);
  const pts = [[bx - 3, by - 3], [bx + bw + 3, by - 3], [bx - 3, by + bh + 3], [bx + bw + 3, by + bh + 3], [bx + bw / 2, by - 3], [bx + bw / 2, by + bh + 3]];
  const cols = pts.map(([px, py]) => c.getImageData(Math.max(0, Math.min(img.width - 1, px | 0)), Math.max(0, Math.min(img.height - 1, py | 0)), 1, 1).data);
  const avg = [0, 1, 2].map(i => Math.round(cols.reduce((s, q) => s + q[i], 0) / cols.length));
  return `rgb(${avg.join(',')})`;
}
function wrapText(x, text, maxW) {
  const words = String(text).split(/\s+/); const lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}
export function renderOps(cv, img, ops) {
  const x = cv.getContext('2d'); x.drawImage(img, 0, 0);
  const W = img.width, H = img.height; const px = b => [b[0] / 1000 * W, b[1] / 1000 * H, b[2] / 1000 * W, b[3] / 1000 * H];
  const SIZES = { small: 0.022, body: 0.03, title: 0.045, display: 0.065 };
  for (const o of ops) {
    if (!o.bbox) continue; const [bx, by, bw, bh] = px(o.bbox);
    if (o.op === 'hide' || o.op === 'replace_text' || o.op === 'move') { x.fillStyle = o.bg || sampleBg(x, img, bx, by, bw, bh); x.fillRect(bx, by, bw, bh); }
    if (o.op === 'move' && o.to) { const [tx, ty, tw, th] = px(o.to); x.drawImage(img, bx, by, bw, bh, tx, ty, tw, th); }
    if (o.op === 'recolor') { x.save(); x.globalCompositeOperation = 'multiply'; x.fillStyle = o.bg || '#ffe9a8'; x.fillRect(bx, by, bw, bh); x.restore(); }
    if (o.op === 'scale') { const f = o.factor || 1.2; const nw = bw * f, nh = bh * f; if (f < 1) { x.fillStyle = sampleBg(x, img, bx, by, bw, bh); x.fillRect(bx, by, bw, bh); } x.drawImage(img, bx, by, bw, bh, bx + (bw - nw) / 2, by + (bh - nh) / 2, nw, nh); }
    if (o.op === 'emphasize') { x.save(); x.strokeStyle = o.fg || '#d9552f'; x.lineWidth = Math.max(2, W * 0.004); x.strokeRect(bx - 2, by - 2, bw + 4, bh + 4); x.restore(); }
    if ((o.op === 'replace_text' || o.op === 'add_text') && o.text) {
      if (o.op === 'add_text' && o.bg) { x.fillStyle = o.bg; x.fillRect(bx, by, bw, bh); }
      const fs = Math.max(10, Math.round(Math.min(W * (SIZES[o.size] || SIZES.body), o.op === 'replace_text' ? bh * 0.8 : 1e9)));
      x.font = `${o.size === 'title' || o.size === 'display' ? 700 : 500} ${fs}px Inter, system-ui, sans-serif`; x.fillStyle = o.fg || '#1f2733'; x.textBaseline = 'top';
      const lines = wrapText(x, o.text, bw - 8); const lh = fs * 1.25; const total = lines.length * lh;
      let y = by + Math.max(2, (bh - total) / 2); lines.forEach(l => { x.fillText(l, bx + 4, y); y += lh; });
    }
  }
}
