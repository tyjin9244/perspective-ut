// PERSPECTIVE — Interview mode ("Meet the user") and the Senior's Office mentor scene.
import { store } from './store.js';
import * as R from './research.js';
import { h, esc, portraitEl, LOOK_OF, WREN_LOOK, KIND_LABEL } from './ui.js';
import { typeText } from './engine.js';

const OPENERS = ['What is this screen telling you?', 'What would you do first here?', 'Is anything here unclear to you?', 'What does this number mean to you?'];

export class Interview {
  constructor(ui) { this.ui = ui; }
  get S() { return store.state; }

  wrap(cls, onClose) {
    const w = h('div', { class: 'scene-wrap ' + cls, role: 'dialog', 'aria-modal': 'true' });
    w._close = () => { w.classList.remove('in'); setTimeout(() => w.remove(), this.S.settings.reducedMotion ? 0 : 220); this.ui.modalOpen--; this.ui.game.paused = false; this.ui.renderPrompt(); onClose && onClose(); };
    this.ui.modalOpen++; this.ui.game.paused = true; this.ui.renderPrompt(); document.body.append(w); requestAnimationFrame(() => w.classList.add('in'));
    return w;
  }

  // ------------------------------------------------------------------ interview
  open(expId, residentId) {
    const exp = this.S.experiments.find(e => e.id === expId); const r = store.resident(residentId); if (!exp || !r) return;
    const g = store.group(exp.groupId);
    const designs = exp.designIds.map(id => store.design(id) || { id, name: exp.designNames[exp.designIds.indexOf(id)], missing: true });
    let shown = designs.length - 1; let region = null; let busy = false;
    const rx = exp.reactions.find(x => x.residentId === residentId);
    const conv = () => exp.conversations[residentId] || [];
    let mood = (conv().filter(m => m.role === 'resident').slice(-1)[0]?.mood) || rx?.mood || 'neutral';

    const w = this.wrap('interview');
    const portraitBox = h('div', { class: 'iv-portrait' });
    const setMood = m => { mood = m || 'neutral'; portraitBox.innerHTML = ''; portraitBox.append(portraitEl(LOOK_OF(r), mood, 176), h('span', { class: 'iv-mood m-' + mood }, mood)); };
    setMood(mood);
    const eff = R.effective(exp.groupId, residentId);
    const memN = r.memory.sessions.filter(s => s.experimentId !== exp.id).length;
    const profile = r.profile;
    const attrs = h('div', { class: 'attrs' }, (profile?.attributes || []).map(a => h('div', { class: 'attr' }, h('span', { class: 'a-l' }, a.label), h('span', { class: 'a-v' }, a.value), h('span', { class: 'tag ' + (a.basis === 'research' ? 'research' : 'assume'), title: a.basis === 'research' ? `Backed by imported research ${a.evidence || ''}` : 'AI-generated assumption, not research' }, a.basis === 'research' ? 'research' : 'assumption'))));
    const condList = (label, list, cls) => list.length ? h('div', { class: 'cond-line' }, h('span', { class: 'cl-l' }, label), list.map(c => h('span', { class: 'chip ' + cls, title: c.detail || '' }, c.label))) : null;
    const person = h('aside', { class: 'iv-person' },
      portraitBox,
      h('div', { class: 'iv-name' }, r.name, profile?.age ? h('span', { class: 'muted' }, ' · ' + profile.age) : null),
      h('div', { class: 'iv-group' }, g?.name),
      profile ? h('p', { class: 'iv-sum' }, profile.summary) : null,
      h('div', { class: 'iv-sec' }, h('div', { class: 'sec-h' }, 'Their situation right now'), h('div', { class: 'cond-box' },
        condList('World', eff.global, 'world'), condList('Here', eff.group, ''), condList('Personal', eff.individual, 'ind'),
        !eff.all.length ? h('span', { class: 'muted' }, 'Baseline, no special conditions') : null,
        eff.constraints.length ? h('div', { class: 'cond-line' }, h('span', { class: 'cl-l' }, 'Requirements'), eff.constraints.map(c => h('span', { class: 'chip req', title: c.description }, c.title))) : null)),
      h('div', { class: 'iv-mem' }, memN ? `Remembers ${memN} earlier session${memN > 1 ? 's' : ''} with your designs` : 'Fresh participant · has no memory of earlier designs'),
      h('details', { class: 'iv-sec prof' }, h('summary', {}, 'Who they are ', h('span', { class: 'muted' }, `(${(profile?.attributes || []).filter(a => a.basis === 'research').length} research-backed)`)), attrs),
      h('p', { class: 'fine' }, 'Synthetic participant. Treat answers as hypotheses to test with real people.'));

    // design canvas — point at anything
    const stage = h('div', { class: 'iv-stage' });
    const tabs = h('div', { class: 'iv-tabs' });
    const regionChip = h('div', { class: 'region-chip' });
    const canvasCol = h('section', { class: 'iv-canvas' }, h('div', { class: 'iv-canvas-top' }, tabs, h('span', { class: 'grow' }), h('span', { class: 'muted hint' }, designs.length && !designs[0].missing ? 'Point at any part: click a region or drag a box' : '')), stage, regionChip);
    // Tabs answer to the letter on them (A, B, C) or, for an update, to 1 / 2.
    const tabKey = i => exp.kind === 'transition' ? String(i + 1) : String.fromCharCode(65 + i);
    const showTab = i => { if (i < 0 || i >= designs.length || i === shown) return; shown = i; region = null; renderStage(); renderRegion(); };
    const multi = designs.length > 1;
    const onKey = e => {
      if (!multi || !document.body.contains(w) || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const i = designs.findIndex((_, j) => tabKey(j).toLowerCase() === e.key.toLowerCase());
      if (i >= 0) { e.preventDefault(); showTab(i); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); showTab(shown + (e.key === 'ArrowRight' ? 1 : -1)); }
    };
    addEventListener('keydown', onKey);
    const offKeys = () => removeEventListener('keydown', onKey);
    const renderStage = () => {
      stage.innerHTML = ''; tabs.innerHTML = '';
      if (!designs.length) { stage.append(h('div', { class: 'iv-empty' }, h('p', {}, 'No design in this conversation.'), h('button', { class: 'btn ghost', onclick: () => showAnother() }, 'Show a design'))); return; }
      if (designs.length > 1) designs.forEach((d, i) => { const key = tabKey(i); tabs.append(h('button', { class: 'tab' + (i === shown ? ' on' : ''), title: `Press ${key}`, onclick: () => showTab(i) }, h('kbd', {}, key), (exp.kind === 'transition' ? (i === 0 ? 'Used to: ' : 'Now: ') : `Option ${String.fromCharCode(65 + i)}: `) + d.name)); });
      else tabs.append(h('span', { class: 'tab on' }, designs[0].name));
      const d = designs[shown]; const src = store.image(d.id);
      if (!src) { stage.append(h('div', { class: 'iv-empty' }, 'This design was deleted.')); return; }
      const frame = h('div', { class: 'iv-frame' }); const img = h('img', { src, alt: d.name, draggable: 'false' }); frame.append(img); stage.append(frame);
      const regs = (store.design(d.id)?.understanding?.regions) || [];
      const boxes = h('div', { class: 'regions' }); frame.append(boxes);
      regs.forEach(rg => { const [x, y, ww, hh] = rg.bbox; const b = h('button', { class: 'reg', title: rg.label, 'data-id': rg.id, style: { left: x / 10 + '%', top: y / 10 + '%', width: ww / 10 + '%', height: hh / 10 + '%' }, onclick: ev => { ev.stopPropagation(); pick({ id: rg.id, label: rg.label, bbox: rg.bbox, type: rg.type }); } }, h('span', {}, rg.label)); boxes.append(b); });
      if (!regs.length && store.design(d.id)?.status === 'reading') frame.append(h('div', { class: 'reg-note' }, 'Mapping regions… you can still drag a box.'));
      // drag a custom box
      let start = null, ghost = null;
      frame.addEventListener('pointerdown', ev => { if (ev.target.closest('.reg')) return; const rc = frame.getBoundingClientRect(); start = { x: (ev.clientX - rc.left) / rc.width, y: (ev.clientY - rc.top) / rc.height, rc }; ghost = h('div', { class: 'reg sel ghost' }); boxes.append(ghost); frame.setPointerCapture(ev.pointerId); });
      frame.addEventListener('pointermove', ev => { if (!start) return; const { rc } = start; const x = (ev.clientX - rc.left) / rc.width, y = (ev.clientY - rc.top) / rc.height; Object.assign(ghost.style, { left: Math.min(x, start.x) * 100 + '%', top: Math.min(y, start.y) * 100 + '%', width: Math.abs(x - start.x) * 100 + '%', height: Math.abs(y - start.y) * 100 + '%' }); });
      frame.addEventListener('pointerup', ev => { if (!start) return; const { rc } = start; const x = (ev.clientX - rc.left) / rc.width, y = (ev.clientY - rc.top) / rc.height; const bb = [Math.min(x, start.x), Math.min(y, start.y), Math.abs(x - start.x), Math.abs(y - start.y)].map(v => Math.round(Math.max(0, Math.min(1, v)) * 1000)); start = null; ghost.remove();
        if (bb[2] > 15 && bb[3] > 15) { const inside = regs.filter(rg => rg.bbox[0] >= bb[0] - 20 && rg.bbox[1] >= bb[1] - 20 && rg.bbox[0] + rg.bbox[2] <= bb[0] + bb[2] + 20 && rg.bbox[1] + rg.bbox[3] <= bb[1] + bb[3] + 20); pick({ id: null, label: inside.length === 1 ? inside[0].label : inside.length ? 'the area around ' + inside.slice(0, 2).map(r => r.label).join(' and ') : 'the selected area', bbox: bb, custom: true }); } });
      if (region) markRegion();
    };
    const markRegion = () => { stage.querySelectorAll('.reg.sel:not(.ghost), .reg.custom').forEach(b => b.classList.remove('sel')); stage.querySelectorAll('.reg.custom').forEach(b => b.remove()); if (!region) return;
      if (region.id) stage.querySelector(`.reg[data-id="${region.id}"]`)?.classList.add('sel');
      else { const [x, y, ww, hh] = region.bbox; stage.querySelector('.regions')?.append(h('div', { class: 'reg sel custom', style: { left: x / 10 + '%', top: y / 10 + '%', width: ww / 10 + '%', height: hh / 10 + '%' } })); } };
    const pick = rg => { if (shown !== designs.length - 1 && exp.kind !== 'compare') { shown = designs.length - 1; renderStage(); } region = rg; markRegion(); renderRegion(); input.value = input.value || `What does “${rg.label.length > 40 ? 'this part' : rg.label}” mean to you here?`; input.focus(); input.select(); };
    const renderRegion = () => { regionChip.innerHTML = ''; regionChip.classList.toggle('on', !!region); if (region) regionChip.append(h('span', { class: 'rc-l' }, 'Pointing at'), h('b', {}, region.label), h('button', { class: 'x', 'aria-label': 'Clear', onclick: () => { region = null; markRegion(); renderRegion(); } }, '×')); };
    const flashRegions = ids => { (ids || []).forEach(id => { const b = stage.querySelector(`.reg[data-id="${id}"]`); if (b) { b.classList.add('ref'); setTimeout(() => b.classList.remove('ref'), 4200); } }); };

    // dialogue box
    const line = h('p', { class: 'dl-text' });
    const nameTab = h('div', { class: 'dl-name' }, r.name);
    const follow = h('div', { class: 'dl-follow' });
    const notable = h('div', { class: 'dl-notable' });
    const why = h('div', { class: 'dl-why' });
    const evById = Object.fromEntries(((exp.retrieval && exp.retrieval.entries) || []).map(e => [e.id, e]));
    // Progressive disclosure: the research behind an answer stays folded until asked for.
    const renderWhy = g => {
      why.innerHTML = ''; if (!g) return;
      const ids = (g.ids || []).filter(id => evById[id]);
      if (!ids.length && !g.note) return;
      const d = h('details', {}, h('summary', {}, ids.length ? `Why might ${r.name} react like this? · ${ids.length} research source${ids.length > 1 ? 's' : ''}` : `Why might ${r.name} react like this?`),
        g.note ? h('p', { class: 'why-note' }, g.note) : null,
        ...ids.map(id => { const e = evById[id]; const src = e.source || {};
          return h('div', { class: 'why-ev' }, h('span', { class: 'chip ' + (e.kind === 'behavior' ? 'obs' : 'hyp') }, e.kind === 'behavior' ? 'Observed' : e.kind === 'principle' ? 'Principle' : 'Project UT'),
            h('div', {}, h('p', {}, e.behavior || e.title), e.quote ? h('p', { class: 'why-q' }, '“' + e.quote + '”') : null,
              h('p', { class: 'muted small' }, src.url ? h('a', { href: src.url, target: '_blank', rel: 'noopener' }, src.title || src.publisher) : (src.title || ''), src.publisher && src.url ? ' · ' + src.publisher : ''))); }),
        h('p', { class: 'fine' }, 'Residents are AI participants. Research shapes how they reason; it does not make their answers real data.'));
      why.append(d);
    };
    const input = h('input', { type: 'text', class: 'dl-input', placeholder: `Ask ${r.name} something… (they answer in character)`, 'aria-label': 'Your question' });
    const askBtn = h('button', { class: 'btn primary', type: 'submit' }, 'Ask');
    const form = h('form', { class: 'dl-form', onsubmit: e => { e.preventDefault(); ask(input.value.trim()); } }, input, askBtn);
    const saveBtn = h('button', { class: 'btn ghost', onclick: () => saveInsight() }, h('span', { class: 'dot' }), 'Save insight');
    const transcriptBtn = h('button', { class: 'btn ghost', onclick: () => toggleTranscript() }, 'Transcript');
    const anotherBtn = h('button', { class: 'btn ghost', onclick: () => showAnother() }, 'Show another design');
    const transcript = h('div', { class: 'transcript' });
    const dialog = h('footer', { class: 'iv-dialog' }, nameTab, h('div', { class: 'dl-inner' }, line, notable, why, follow, form, h('div', { class: 'dl-acts' }, saveBtn, anotherBtn, transcriptBtn, h('span', { class: 'grow' }), h('span', { class: 'muted small' }, KIND_LABEL[exp.kind] + ' · ' + new Date(exp.ts).toLocaleString()))), transcript);
    const top = h('header', { class: 'iv-top' }, h('span', { class: 'iv-badge' }, 'Interview'), h('b', {}, g?.name), h('span', { class: 'muted' }, designs.map(d => d.name).join(' vs ') || 'Conversation'), exp.scripted ? h('span', { class: 'iv-sample', title: 'Sample designs replay answers recorded once from the live AI. Upload your own design to talk to the AI live.' }, 'Sample scenario · recorded answers') : null, h('span', { class: 'grow' }), h('button', { class: 'btn ghost sm', onclick: () => w._close() }, 'Leave ', h('kbd', {}, 'Esc')));
    w.append(h('div', { class: 'iv-shell' }, top, h('div', { class: 'iv-main' }, person, canvasCol), dialog));
    renderStage(); renderRegion();

    const speak = (text, sugg, note, grounding) => {
      renderWhy(grounding);
      line.innerHTML = ''; const span = h('span'); line.append(span);
      if (this.S.settings.reducedMotion) span.textContent = text; else typeText(span, text, 55);
      line.onclick = () => span._skip && span._skip();
      follow.innerHTML = ''; (sugg || []).forEach(q => follow.append(h('button', { class: 'fq', onclick: () => ask(q) }, q)));
      notable.innerHTML = ''; note = (note || '').replace(/^\s*\(?out of character\)?\s*[:\-–]\s*/i, ''); if (note) notable.append(h('span', { class: 'nt-l' }, 'Worth noting'), h('span', {}, note), h('button', { class: 'lnk', onclick: () => saveInsight(note) }, 'Save as insight'));
    };
    const last = conv().filter(m => m.role === 'resident').slice(-1)[0];
    const firstGrounding = rx && rx.evidence_used && rx.evidence_used.length ? { ids: rx.evidence_used.map(u => u.id), note: rx.evidence_used.map(u => u.how).filter(Boolean).join(' ') } : null;
    if (last) speak(last.text, OPENERS.slice(0, 3), last.notable, last.grounding);
    else if (rx && !rx.error) speak(rx.first_impression + (rx.would_do_next ? ` I’d probably ${rx.would_do_next.replace(/^(I('d| would)\s*)?(probably\s*)?/i, '').replace(/^\w/, c => c.toLowerCase())}` : ''), OPENERS.slice(0, 3), null, firstGrounding);
    else speak(`Hi, I’m ${r.name}. What would you like to know?`, ['Tell me about the last time you did something like this.', 'What matters most to you in a product like this?']);

    const ask = async q => {
      if (!q || busy) return; busy = true; askBtn.disabled = true; input.value = '';
      line.innerHTML = ''; line.append(h('span', { class: 'you' }, 'You: '), h('span', {}, q), h('span', { class: 'dots' }, h('i'), h('i'), h('i')));
      follow.innerHTML = ''; notable.innerHTML = ''; why.innerHTML = '';
      try {
        const out = await R.interview(exp.id, residentId, q, region);
        setMood(out.mood); speak(out.reply, out.followups, out.notable, out.grounding); flashRegions(out.referenced_region_ids);
        if (!transcript.hidden) renderTranscript();
      } catch (e) { speak(`(${e.message})`, [q]); }
      busy = false; askBtn.disabled = false; if (!multi) input.focus();
    };
    const saveInsight = async (focus) => {
      saveBtn.disabled = true; saveBtn.lastChild.textContent = 'Synthesizing…';
      try { const ins = await R.makeInsight({ expId: exp.id, residentId, focus, region }); this.ui.flyToNotebook(saveBtn.getBoundingClientRect(), ins.title); this.ui.toast('Saved to notebook: ' + ins.title); }
      catch (e) { this.ui.toast(e.message, 'error'); }
      saveBtn.disabled = false; saveBtn.lastChild.textContent = 'Save insight';
    };
    const renderTranscript = () => { transcript.innerHTML = ''; transcript.append(h('div', { class: 'tr-h' }, 'Transcript'));
      if (rx && !rx.error) transcript.append(h('div', { class: 'tr-m res' }, h('b', {}, r.name), ' (first impression) ', rx.first_impression));
      conv().forEach(m => transcript.append(h('div', { class: 'tr-m ' + (m.role === 'designer' ? 'you' : 'res') }, h('b', {}, m.role === 'designer' ? 'You' : r.name), m.region ? h('span', { class: 'chip sm' }, '↗ ' + m.region.label) : null, ' ', m.text))); transcript.scrollTop = 1e9; };
    const toggleTranscript = () => { transcript.hidden = !transcript.hidden; if (!transcript.hidden) renderTranscript(); };
    transcript.hidden = true;
    const showAnother = async () => {
      const pick = await this.ui.panels.pickDesign('Show another design to ' + r.name, exp.designIds);
      if (!pick) return;
      w._close();
      this.ui.show(exp.groupId, [residentId], [pick]).then(() => { const ne = this.ui.session?.exp; if (ne) this.open(ne.id, residentId); });
    };
    if (!multi) setTimeout(() => input.focus(), 50);
    { const close0 = w._close; w._close = () => { offKeys(); close0(); }; }
  }

  // ------------------------------------------------------------------ mentor
  mentor() {
    const st = this.S; let busy = false;
    const w = this.wrap('interview mentor');
    const portraitBox = h('div', { class: 'iv-portrait' }); const setMood = m => { portraitBox.innerHTML = ''; portraitBox.append(portraitEl(WREN_LOOK, m, 176)); }; setMood('confident');
    const sel = st.selected.length ? st.selected : (st.designs.length ? [st.designs[st.designs.length - 1].id] : []);
    const desk = h('div', { class: 'desk' });
    const renderDesk = () => {
      desk.innerHTML = '';
      desk.append(h('div', { class: 'sec-h' }, 'On the desk'));
      const ds = h('div', { class: 'desk-designs' }, sel.map(id => { const d = store.design(id); return d ? h('figure', {}, h('img', { src: d.thumb, alt: '' }), h('figcaption', {}, d.name)) : null; }));
      if (!sel.length) ds.append(h('p', { class: 'muted' }, 'Carry a design here to discuss it.'));
      desk.append(ds);
      const exps = st.experiments.filter(e => e.status === 'done' && e.kind !== 'chat');
      desk.append(h('div', { class: 'desk-stats' }, h('div', {}, h('b', {}, exps.length), h('span', {}, 'experiments')), h('div', {}, h('b', {}, new Set(exps.map(e => e.groupId)).size), h('span', {}, 'environments')), h('div', {}, h('b', {}, st.insights.length), h('span', {}, 'insights')), h('div', {}, h('b', {}, st.constraints.filter(c => c.active).length), h('span', {}, 'requirements'))));
      const k = st.constraints.filter(c => c.active); if (k.length) desk.append(h('div', { class: 'desk-req' }, k.map(c => h('span', { class: 'chip req', title: c.description }, (c.status === 'mandatory' ? '● ' : '○ ') + c.title))));
    };
    renderDesk();
    const out = h('div', { class: 'mentor-out' });
    const person = h('aside', { class: 'iv-person' }, portraitBox, h('div', { class: 'iv-name' }, 'Wren'), h('div', { class: 'iv-group' }, 'Senior product designer'),
      h('p', { class: 'fine' }, 'AI advice based on your runs. Check the citations.'));
    const line = h('p', { class: 'dl-text' });
    const follow = h('div', { class: 'dl-follow' });
    const input = h('input', { type: 'text', class: 'dl-input', placeholder: 'Ask Wren…' });
    const askBtn = h('button', { class: 'btn primary', type: 'submit' }, 'Ask');
    const dialog = h('footer', { class: 'iv-dialog' }, h('div', { class: 'dl-name' }, 'Wren'), h('div', { class: 'dl-inner' }, line, follow, h('form', { class: 'dl-form', onsubmit: e => { e.preventDefault(); ask(input.value.trim()); } }, input, askBtn)));
    const top = h('header', { class: 'iv-top' }, h('span', { class: 'iv-badge green' }, 'Senior’s Office'), h('b', {}, 'Design review with Wren'), h('span', { class: 'grow' }), h('button', { class: 'btn ghost sm', onclick: () => w._close() }, 'Leave ', h('kbd', {}, 'Esc')));
    w.append(h('div', { class: 'iv-shell' }, top, h('div', { class: 'iv-main' }, person, h('section', { class: 'iv-canvas mentor-col' }, desk, out)), dialog));
    const QUICK = ['What am I missing?', 'Do my findings contradict each other?', 'How do the requirements change my options?', 'What should I test next?'];
    // The bar under Wren says the first two sentences; the full answer sits at the top of the desk.
    const brief = t => { const m = (t || '').match(/^(.+?[.!?])(\s+.+?[.!?])?(\s|$)/s); return m ? (m[1] + (m[2] || '')).trim() : t; };
    const speak = (t, qs) => { t = brief(t); line.innerHTML = ''; const s = h('span'); line.append(s); if (st.settings.reducedMotion) s.textContent = t; else typeText(s, t, 60); line.onclick = () => s._skip && s._skip(); follow.innerHTML = ''; (qs || QUICK).forEach(q => follow.append(h('button', { class: 'fq', onclick: () => ask(q) }, q))); };
    const renderOut = (d) => {
      out.innerHTML = '';
      const SHOW = 2;
      const card = (title, items, fn, cls = '') => {
        if (!items || !items.length) return '';
        const list = h('div', { class: 'm-list' }, items.slice(0, SHOW).map(fn));
        const more = items.length > SHOW ? h('button', { class: 'lnk m-more', onclick: () => { items.slice(SHOW).forEach(x => list.append(fn(x))); more.remove(); } }, `${items.length - SHOW} more`) : '';
        return h('div', { class: 'ws-card m-card ' + cls }, h('span', { class: 'ws-l' }, title), list, more);
      };
      out.append(
        d.reply ? (() => { const txt = h('p', { class: 'clamp4' }, d.reply); const tog = h('button', { class: 'lnk m-more', onclick: () => { const open = txt.classList.toggle('clamp4'); tog.textContent = open ? 'Read all' : 'Show less'; } }, 'Read all');
          const c = h('div', { class: 'ws-card m-card m-answer' }, h('span', { class: 'ws-l' }, 'Wren’s answer'), txt, tog); requestAnimationFrame(() => { if (txt.scrollHeight <= txt.clientHeight + 2) tog.remove(); }); return c; })() : '',
        card('Questions back to you', d.challenges, t => h('p', { class: 'm-q' }, t)),
        card('Experiments worth running', d.next_experiments, t => h('div', { class: 'm-x' }, h('b', {}, t.what), h('span', {}, t.why))),
        card('Tensions in your evidence', d.contradictions, t => h('p', { class: 'm-t' }, t)),
        card('Needs vs requirements', d.constraint_conflicts, t => h('p', { class: 'm-t req' }, t), 'req'),
        d.analysis ? h('details', { class: 'ws-more m-fold' }, h('summary', {}, 'Full analysis'),
          ...[['observation', 'Observation'], ['evidence', 'Evidence'], ['interpretation', 'Interpretation'], ['assumption', 'Assumption it challenges'], ['trade_off', 'Trade-off'], ['implication', 'Implication'], ['alternative_explanation', 'Alternative explanation'], ['next_experiment', 'Next experiment']]
            .filter(([k]) => d.analysis[k]).map(([k, l]) => h('div', { class: 'fld' }, h('span', {}, l), h('p', {}, d.analysis[k])))) : '',
        d.citations?.length ? h('details', { class: 'ws-more m-fold' }, h('summary', {}, `Research cited (${d.citations.length})`), ...d.citations.map(c => h('div', { class: 'cite' }, h('div', { class: 'c-t' }, c.kind ? h('span', { class: 'chip ' + (c.kind === 'behavior' ? 'obs' : 'hyp') }, c.kind === 'behavior' ? 'Observed' : c.kind === 'principle' ? 'Principle' : 'Project UT') : null, ' ', c.url ? h('a', { href: c.url, target: '_blank', rel: 'noopener' }, c.title) : c.title), h('div', { class: 'c-s' }, [c.source, c.year].filter(Boolean).join(', ')), h('p', {}, c.relevance)))) : '',
        d.limitations ? h('p', { class: 'fine' }, 'What this can’t know: ' + d.limitations) : '');
      out.scrollTop = 0;
    };
    const ask = async q => {
      if (busy) return; busy = true; askBtn.disabled = true; input.value = '';
      line.innerHTML = ''; line.append(h('span', { class: 'you' }, 'You: '), q || 'What am I missing?', h('span', { class: 'dots' }, h('i'), h('i'), h('i'))); follow.innerHTML = '';
      setMood('curious');
      try { const d = await R.askMentor(q, sel); setMood(d.contradictions?.length ? 'skeptical' : 'confident'); speak(d.reply, (d.challenges || []).slice(0, 0).concat(QUICK)); renderOut(d); }
      catch (e) { setMood('worried'); speak(`(${e.message})`); }
      busy = false; askBtn.disabled = false;
    };
    const lastM = st.mentor.history.filter(m => m.role === 'mentor').slice(-1)[0];
    if (lastM) { speak(lastM.text); renderOut(lastM.data || {}); }
    else speak(st.experiments.some(e => e.status === 'done') ? 'Sit down. Tell me what you think you learned, and I’ll tell you what I’d doubt.' : 'Before we talk, go and watch some people use your design. Come back with what surprised you.');
  }
}
