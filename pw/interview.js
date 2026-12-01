// PERSPECTIVE — Interview mode ("Meet the user") and the Senior's Office mentor scene.
import { store } from './store.js';
import * as R from './research.js';
import { h, esc, portraitEl, LOOK_OF, WREN_LOOK, KIND_LABEL } from './ui.js';
import { typeText } from './engine.js';
import * as SC from './scenario.js';

// Right-hand conversation column shared by every interview console (residents and Wren).
// It has two depths: the conversation, and a detail page (e.g. the research behind an answer).
function splitLead(text) {
  const t = (text || '').trim(); const m = t.match(/^(.{12,220}?[.!?])\s+(.+)$/s);
  return m ? [m[1], m[2]] : [t, ''];
}
function chatPanel(name, role) {
  const thread = h('div', { class: 'chat-thread', 'aria-live': 'polite' });
  const tail = h('div', { class: 'chat-tail' });
  const convo = h('div', { class: 'chat-view' }, thread, tail);
  const detailBody = h('div', { class: 'chat-detail-body' });
  const detailTitle = h('span', { class: 't-title' });
  const detail = h('div', { class: 'chat-view chat-detail', hidden: true }, h('div', { class: 'chat-detail-head' }, h('button', { class: 'lnk back', onclick: () => api.back() }, '← Back to the conversation'), detailTitle), detailBody);
  const el = h('section', { class: 'iv-chat' }, h('header', { class: 'chat-head' }, h('span', { class: 't-title' }, name), role ? h('span', { class: 't-meta' }, role) : null), convo, detail);
  // An answer reads as a lead sentence, then the rest.
  const msg = (who, text, cls = '', extra = null) => {
    const them = /\bthem\b/.test(cls) && !/error/.test(cls);
    const [lead, rest] = them ? splitLead(text) : [text, ''];
    return h('div', { class: 'msg ' + cls }, h('div', { class: 'msg-who' }, who, extra),
      h('div', { class: 'msg-text' }, them ? h('p', { class: 'msg-lead' }, lead) : h('p', {}, lead), rest ? h('p', { class: 'msg-rest' }, rest) : null));
  };
  const typeInto = (node, text, cps) => { const [lead, rest] = splitLead(text); const l = node.querySelector('.msg-lead'), r = node.querySelector('.msg-rest');
    if (!l) return; l.textContent = ''; if (r) r.textContent = ''; typeText(l, lead, cps); if (r) setTimeout(() => typeText(r, rest, cps), Math.min(2500, lead.length / cps * 1000)); };
  const pending = () => h('div', { class: 'msg them pending' }, h('div', { class: 'msg-who' }, name), h('div', { class: 'msg-text' }, h('span', { class: 'dots' }, h('i'), h('i'), h('i'))));
  const toEnd = () => requestAnimationFrame(() => { thread.scrollTop = thread.scrollHeight; });
  const api = { el, thread, tail, msg, pending, toEnd, typeInto,
    open(title, nodes) { detailTitle.textContent = title; detailBody.innerHTML = ''; detailBody.append(...nodes); convo.hidden = true; detail.hidden = false; detailBody.scrollTop = 0; },
    back() { detail.hidden = true; convo.hidden = false; },
    get inDetail() { return !detail.hidden; } };
  return api;
}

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
    const setMood = m => { mood = m || 'neutral'; portraitBox.innerHTML = ''; portraitBox.append(portraitEl(LOOK_OF(r), mood, 132), h('span', { class: 'iv-mood m-' + mood }, mood)); };
    setMood(mood);
    const eff = R.effective(exp.groupId, residentId);
    const profile = r.profile;
    const condList = (label, list, cls) => list.length ? h('div', { class: 'cond-line' }, h('span', { class: 't-label' }, label), list.map(c => h('span', { class: 'chip ' + cls, title: c.detail || '' }, c.label))) : null;
    const person = h('aside', { class: 'iv-person' },
      portraitBox,
      h('div', { class: 'iv-id' }, h('span', { class: 't-display' }, r.name), profile?.age ? h('span', { class: 't-meta' }, profile.age) : null),
      profile ? h('p', { class: 't-body iv-sum' }, profile.summary) : null,
      h('div', { class: 'iv-sec' }, h('span', { class: 't-title' }, 'Situation'),
        condList('World', eff.global, 'world'), condList('Here', eff.group, ''), condList('Personal', eff.individual, 'ind'),
        !eff.all.length ? h('span', { class: 't-small' }, 'No special conditions') : null,
        eff.constraints.length ? h('div', { class: 'cond-line' }, h('span', { class: 't-label' }, 'Requirements'), eff.constraints.map(c => h('span', { class: 'chip req', title: c.description }, c.title))) : null),
      null);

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

    // conversation column
    const chat = chatPanel(r.name, 'Interview');
    const follow = h('div', { class: 'dl-follow' });
    const notable = h('div', { class: 'dl-notable' });
    const why = h('div', { class: 'dl-why' });
    const evById = Object.fromEntries(((exp.retrieval && exp.retrieval.entries) || []).map(e => [e.id, e]));
    // The research behind an answer is its own page in the conversation column.
    const renderWhy = g => {
      why.innerHTML = ''; if (!g) return;
      const ids = (g.ids || []).filter(id => evById[id]);
      if (!ids.length && !g.note) return;
      const title = `Why might ${r.name} say this?`;
      why.append(h('button', { class: 'why-link', onclick: () => chat.open(title, [
        g.note ? h('p', { class: 't-body why-note' }, g.note) : null,
        ...ids.map(id => { const e = evById[id]; const src = e.source || {};
          return h('article', { class: 'why-ev' }, h('span', { class: 't-label' }, e.kind === 'behavior' ? 'Observed behaviour' : e.kind === 'principle' ? 'Research principle' : 'Project UT'),
            h('p', { class: 't-body' }, e.behavior || e.title), e.quote ? h('blockquote', { class: 'why-q' }, '“' + e.quote + '”') : null,
            h('p', { class: 't-meta' }, src.url ? h('a', { href: src.url, target: '_blank', rel: 'noopener' }, src.title || src.publisher) : (src.title || ''), src.publisher && src.url ? ' · ' + src.publisher : '')); }),
        h('p', { class: 't-fine' }, 'Research shapes how residents reason. It does not make their answers real data.')].filter(Boolean)) }, title, h('span', { class: 'arr' }, '→')));
    };
    const input = h('input', { type: 'text', class: 'dl-input', placeholder: `Ask ${r.name} a question`, 'aria-label': 'Your question' });
    const askBtn = h('button', { class: 'btn primary', type: 'submit' }, 'Ask');
    const form = h('form', { class: 'dl-form', onsubmit: e => { e.preventDefault(); ask(input.value.trim()); } }, input, askBtn);
    const saveBtn = h('button', { class: 'lnk', onclick: () => saveInsight() }, 'Save insight');
    const anotherBtn = h('button', { class: 'lnk', onclick: () => showAnother() }, 'Show another design');
    chat.tail.append(notable, why, follow, form, h('div', { class: 'dl-acts' }, saveBtn, anotherBtn));
    const top = h('header', { class: 'iv-top' }, h('span', { class: 'iv-badge' }, 'Interview'), h('span', { class: 'grow' }), h('button', { class: 'btn ghost sm', onclick: () => w._close() }, 'Leave ', h('kbd', {}, 'Esc')));
    w.append(h('div', { class: 'iv-shell' }, top, h('div', { class: 'iv-main' }, person, canvasCol, chat.el)));
    renderStage(); renderRegion();

    // Suggested questions never repeat one already asked; sample designs suggest only questions with a recorded answer.
    const asked = () => conv().filter(m => m.role === 'designer').map(m => m.text.trim().toLowerCase().replace(/[?.!\s]+$/, ''));
    const fresh = list => { const done = new Set(asked()); const seen = new Set(); return (list || []).filter(q => { const k = q.trim().toLowerCase().replace(/[?.!\s]+$/, ''); if (done.has(k) || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3); };
    const sampleFile = exp.scripted && store.design(exp.designIds[exp.designIds.length - 1])?.sample;
    const suggest = (list, context) => sampleFile ? SC.questionsFor(sampleFile, r, conv().filter(m => m.role === 'designer').map(m => m.text), context) : fresh(list);

    // The thread is the whole conversation: first impression, then every question and answer.
    const firstLook = rx && !rx.error ? rx.first_impression + (rx.would_do_next ? ` I’d probably ${rx.would_do_next.replace(/^(I('d| would)\s*)?(probably\s*)?/i, '').replace(/^\w/, c => c.toLowerCase())}` : '') : '';
    const renderThread = () => {
      chat.thread.innerHTML = '';
      if (firstLook) chat.thread.append(chat.msg(r.name, firstLook, 'them', h('span', { class: 't-meta' }, 'First look')));
      conv().forEach(m => chat.thread.append(m.role === 'designer'
        ? chat.msg('You', m.text, 'you', m.region ? h('span', { class: 'chip sm' }, '↗ ' + m.region.label) : null)
        : chat.msg(r.name, m.text, 'them')));
      if (!chat.thread.children.length) chat.thread.append(chat.msg(r.name, `Hi, I’m ${r.name}. What would you like to know?`, 'them'));
      chat.toEnd();
    };
    const setTail = (sugg, note, grounding) => {
      renderWhy(grounding);
      follow.innerHTML = ''; if (sugg && sugg.length) follow.append(h('span', { class: 't-label' }, 'Ask next'), h('div', { class: 'fq-row' }, sugg.map(q => h('button', { class: 'fq', onclick: () => ask(q) }, q))));
      notable.innerHTML = ''; note = (note || '').replace(/^\s*\(?out of character\)?\s*[:\-–]\s*/i, ''); if (note) notable.append(h('span', { class: 't-label' }, 'Worth noting'), h('p', { class: 't-small', title: 'Click to expand', onclick: e => e.currentTarget.classList.toggle('open') }, note), h('button', { class: 'lnk', onclick: () => saveInsight(note) }, 'Save as insight'));
    };
    const last = conv().filter(m => m.role === 'resident').slice(-1)[0];
    const firstGrounding = rx && rx.evidence_used && rx.evidence_used.length ? { ids: rx.evidence_used.map(u => u.id), note: rx.evidence_used.map(u => u.how).filter(Boolean).join(' ') } : null;
    renderThread();
    if (last) setTail(suggest(OPENERS, last.text), last.notable, last.grounding);
    else setTail(suggest(rx && !rx.error ? OPENERS : ['Tell me about the last time you did something like this.', 'What matters most to you in a product like this?'], firstLook), null, firstGrounding);

    const ask = async q => {
      if (!q || busy) return; busy = true; askBtn.disabled = true; input.value = ''; chat.back();
      chat.thread.append(chat.msg('You', q, 'you', region ? h('span', { class: 'chip sm' }, '↗ ' + region.label) : null), chat.pending()); chat.toEnd();
      follow.innerHTML = ''; notable.innerHTML = ''; why.innerHTML = '';
      try {
        const out = await R.interview(exp.id, residentId, q, region);
        setMood(out.mood); renderThread();
        const lastNode = chat.thread.lastElementChild;
        if (lastNode && !this.S.settings.reducedMotion) chat.typeInto(lastNode, out.reply, 70);
        setTail(sampleFile ? out.followups : suggest(out.followups, out.reply), out.notable, out.grounding); flashRegions(out.referenced_region_ids);
      } catch (e) { chat.thread.querySelector('.pending')?.remove(); chat.thread.append(chat.msg(r.name, e.message, 'them error')); setTail([q]); }
      chat.toEnd(); busy = false; askBtn.disabled = false; if (!multi) input.focus();
    };
    const saveInsight = async (focus) => {
      saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
      try { const ins = await R.makeInsight({ expId: exp.id, residentId, focus, region }); this.ui.flyToNotebook(saveBtn.getBoundingClientRect(), ins.title); this.ui.toast('Saved to notebook: ' + ins.title); }
      catch (e) { this.ui.toast(e.message, 'error'); }
      saveBtn.disabled = false; saveBtn.textContent = 'Save insight';
    };
    const showAnother = async () => {
      const pick = await this.ui.panels.pickDesign('Show another design to ' + r.name, exp.designIds);
      if (!pick) return;
      w._close();
      this.ui.show(exp.groupId, [residentId], [pick]).then(() => { const ne = this.ui.session?.exp; if (ne) this.open(ne.id, residentId); });
    };
    if (!multi) setTimeout(() => input.focus(), 50);
    { const close0 = w._close; w._close = () => { if (chat.inDetail) return chat.back(); offKeys(); close0(); }; }
  }

  // ------------------------------------------------------------------ mentor
  mentor() {
    store.state.mentor.history = []; // every visit to Wren starts a fresh conversation (never kept between visits or reloads)
    const st = this.S; let busy = false;
    const w = this.wrap('interview mentor');
    const portraitBox = h('div', { class: 'iv-portrait' }); const setMood = m => { portraitBox.innerHTML = ''; portraitBox.append(portraitEl(WREN_LOOK, m, 132)); }; setMood('confident');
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
    const person = h('aside', { class: 'iv-person' }, portraitBox,
      h('div', { class: 'iv-id' }, h('span', { class: 't-display' }, 'Wren'), h('span', { class: 't-meta' }, 'Senior designer')),
      h('p', { class: 't-body iv-sum' }, 'Challenges your reading of the evidence and suggests what to test next.'),
      h('p', { class: 't-fine' }, 'AI advice based on your runs. Check the citations.'));
    const chat = chatPanel('Wren', 'Design review');
    const follow = h('div', { class: 'dl-follow' });
    const input = h('input', { type: 'text', class: 'dl-input', placeholder: 'Ask Wren a question', 'aria-label': 'Your question' });
    const askBtn = h('button', { class: 'btn primary', type: 'submit' }, 'Ask');
    chat.tail.append(follow, h('form', { class: 'dl-form', onsubmit: e => { e.preventDefault(); ask(input.value.trim()); } }, input, askBtn));
    const top = h('header', { class: 'iv-top' }, h('span', { class: 'iv-badge green' }, 'Design review'), h('span', { class: 'grow' }), h('button', { class: 'btn ghost sm', onclick: () => w._close() }, 'Leave ', h('kbd', {}, 'Esc')));
    w.append(h('div', { class: 'iv-shell' }, top, h('div', { class: 'iv-main' }, person, h('section', { class: 'iv-canvas mentor-col' }, desk, out), chat.el)));
    const QUICK = ['What am I missing?', 'Do my findings contradict each other?', 'How do the requirements change my options?', 'What should I test next?'];
    const setFollow = () => {
      const done = new Set(st.mentor.history.filter(m => m.role === 'designer').map(m => m.text.trim().toLowerCase()));
      const left = QUICK.filter(q => !done.has(q.toLowerCase())); follow.innerHTML = '';
      if (left.length) follow.append(h('span', { class: 't-label' }, 'Ask next'), h('div', { class: 'fq-row' }, left.map(q => h('button', { class: 'fq', onclick: () => ask(q) }, q))));
    };
    const opening = st.experiments.some(e => e.status === 'done') ? 'Sit down. Tell me what you think you learned, and I’ll tell you what I’d doubt.' : 'Before we talk, go and watch some people use your design. Come back with what surprised you.';
    const renderThread = () => {
      chat.thread.innerHTML = '';
      const hist = st.mentor.history;
      if (!hist.length) chat.thread.append(chat.msg('Wren', opening, 'them'));
      hist.forEach(m => chat.thread.append(m.role === 'designer' ? chat.msg('You', m.text, 'you') : chat.msg('Wren', m.text, 'them')));
      chat.toEnd();
    };
    const renderOut = (d) => {
      out.innerHTML = '';
      const SHOW = 2;
      const card = (title, items, fn, cls = '') => {
        if (!items || !items.length) return '';
        const list = h('div', { class: 'm-list' }, items.slice(0, SHOW).map(fn));
        const more = items.length > SHOW ? h('button', { class: 'lnk m-more', onclick: () => { items.slice(SHOW).forEach(x => list.append(fn(x))); more.remove(); } }, `${items.length - SHOW} more`) : '';
        return h('section', { class: 'm-sec ' + cls }, h('h4', { class: 'm-h' }, h('span', { class: 't-title' }, title), h('span', { class: 'm-count' }, items.length)), list, more);
      };
      out.append(
        card('Questions back to you', d.challenges, t => h('p', { class: 'm-item' }, t)),
        card('Experiments worth running', d.next_experiments, t => h('div', { class: 'm-item m-x' }, h('p', { class: 'm-what' }, t.what), h('p', { class: 'm-why' }, t.why))),
        card('Tensions in your evidence', d.contradictions, t => h('p', { class: 'm-item' }, t)),
        card('Needs vs requirements', d.constraint_conflicts, t => h('p', { class: 'm-item' }, t), 'req'),
        d.analysis ? h('details', { class: 'ws-more m-fold' }, h('summary', {}, 'Full analysis'),
          ...[['observation', 'Observation'], ['evidence', 'Evidence'], ['interpretation', 'Interpretation'], ['assumption', 'Assumption it challenges'], ['trade_off', 'Trade-off'], ['implication', 'Implication'], ['alternative_explanation', 'Alternative explanation'], ['next_experiment', 'Next experiment']]
            .filter(([k]) => d.analysis[k]).map(([k, l]) => h('div', { class: 'fld' }, h('span', {}, l), h('p', {}, d.analysis[k])))) : '',
        d.citations?.length ? h('details', { class: 'ws-more m-fold' }, h('summary', {}, `Research cited (${d.citations.length})`), ...d.citations.map(c => h('div', { class: 'cite' }, h('div', { class: 'c-t' }, c.kind ? h('span', { class: 'chip ' + (c.kind === 'behavior' ? 'obs' : 'hyp') }, c.kind === 'behavior' ? 'Observed' : c.kind === 'principle' ? 'Principle' : 'Project UT') : null, ' ', c.url ? h('a', { href: c.url, target: '_blank', rel: 'noopener' }, c.title) : c.title), h('div', { class: 'c-s' }, [c.source, c.year].filter(Boolean).join(', ')), h('p', {}, c.relevance)))) : '',
        d.limitations ? h('p', { class: 'fine' }, 'What this can’t know: ' + d.limitations) : '');
      out.scrollTop = 0;
    };
    const ask = async q => {
      if (busy) return; busy = true; askBtn.disabled = true; input.value = ''; q = q || 'What am I missing?';
      chat.thread.append(chat.msg('You', q, 'you'), chat.pending()); chat.toEnd(); follow.innerHTML = '';
      setMood('curious');
      try {
        const d = await R.askMentor(q, sel); setMood(d.contradictions?.length ? 'skeptical' : 'confident');
        renderThread(); const lastNode = chat.thread.lastElementChild;
        if (lastNode && !st.settings.reducedMotion) chat.typeInto(lastNode, d.reply, 90);
        renderOut(d);
      } catch (e) { setMood('worried'); chat.thread.querySelector('.pending')?.remove(); chat.thread.append(chat.msg('Wren', e.message, 'them error')); }
      setFollow(); chat.toEnd(); busy = false; askBtn.disabled = false;
    };
    renderThread(); setFollow();
    const lastM = st.mentor.history.filter(m => m.role === 'mentor').slice(-1)[0];
    if (lastM) renderOut(lastM.data || {}); else out.append(h('p', { class: 't-small mentor-empty' }, 'Ask Wren a question. Questions back to you, tensions in your evidence and experiments worth running appear here.'));
  }
}
