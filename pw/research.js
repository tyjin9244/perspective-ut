// PERSPECTIVE — research logic: conditions, constraints, residents, experiments,
// interviews, insights, comparisons, mentor. UI-agnostic; talks to the UI via hooks.
import { store, uid } from './store.js';
import { post, prep, cropRegion, thumb, dropPrep } from './api.js';
import * as SC from './scenario.js';

export const hooks = { toast() {}, ask: async () => null, progress() {}, tip() {}, changed() {} };
const S = () => store.state;

// ------------------------------------------------------------------ conditions
// Trust is the outermost environment: one switch for the whole village, not a board condition.
export const LOW_TRUST = { label: 'Low trust', detail: 'Wary of being misled; looks for catches before committing', axis: 'trust', value: 'low' };
export const lowTrustOn = () => S().global.some(c => c.axis === 'trust' && c.value === 'low');
export function setLowTrust(on) {
  S().global = S().global.filter(c => c.axis !== 'trust');
  if (on) S().global.push({ id: uid('c'), source: 'world', ...LOW_TRUST });
  store.save('conditions'); afterConditionChange('global', null);
}
export const PRESETS = [
  { label: 'Time pressure', detail: 'Has about a minute and wants to get the task done', axis: 'time', value: 'pressure' },
  { label: 'Relaxed', detail: 'Browsing with plenty of time', axis: 'time', value: 'relaxed' },
  { label: 'Limited prior knowledge', detail: 'Doesn’t know the domain terms or how products like this usually work', axis: 'knowledge', value: 'low' },
  { label: 'Advanced knowledge', detail: 'Knows the domain deeply and expects precise information', axis: 'knowledge', value: 'high' },
  { label: 'First-time experience', detail: 'Has never used this product before', axis: 'familiarity', value: 'new' },
  { label: 'Familiar with previous version', detail: 'Uses the current live version regularly', axis: 'familiarity', value: 'familiar' },
  { label: 'More product options', detail: 'Is weighing several comparable products and plans', axis: 'complexity', value: 'complex' },
  { label: 'Simplified offering', detail: 'Only one or two options are available', axis: 'complexity', value: 'simple' },
  { label: 'Incomplete information', detail: 'Some details they would normally check are missing or unknown to them', axis: 'information', value: 'incomplete' },
  { label: 'Revenue pressure', detail: 'The product currently pushes promotions and upsells harder than usual', axis: 'revenue', value: 'pressure' },
  { label: 'Small phone, one hand', detail: 'Using it one-handed on a small screen while on the move', axis: 'device', value: 'other' },
  { label: 'Recent bad experience', detail: 'Had a frustrating problem with this service last week', axis: 'emotion', value: 'negative' },
];

export function effective(groupId, residentId) {
  const st = S(); const g = store.group(groupId);
  const groupConds = g ? g.conditions : [];
  const ind = residentId ? (store.resident(residentId)?.conditions || []) : [];
  const axesG = new Set(groupConds.filter(c => c.axis && c.axis !== 'other').map(c => c.axis));
  const globalAll = st.global;
  const overridden = globalAll.filter(c => (g?.overrides || []).includes(c.id) || (c.axis && c.axis !== 'other' && axesG.has(c.axis)));
  const global = globalAll.filter(c => !overridden.includes(c));
  const axesI = new Set(ind.filter(c => c.axis && c.axis !== 'other').map(c => c.axis));
  const groupEff = groupConds.filter(c => !(residentId && c.axis && c.axis !== 'other' && axesI.has(c.axis)));
  const globalEff = global.filter(c => !(residentId && c.axis && c.axis !== 'other' && axesI.has(c.axis)));
  const constraints = st.constraints.filter(c => c.active && (c.scope === 'project' || (c.groupIds || []).includes(groupId)));
  return { global: globalEff, group: groupEff, individual: ind, overridden, constraints, all: [...globalEff, ...groupEff, ...ind] };
}
export const ctxForApi = (e) => ({ global: e.global, group: e.group, individual: e.individual, overridden: e.overridden,
  constraints: e.constraints.map(c => ({ title: c.title, description: c.description, source: c.source, status: c.status })) });

function conflictIn(list, cond) {
  if (!cond.axis || cond.axis === 'other' || cond.axis === 'device') return null;
  return list.find(c => c.axis === cond.axis && c.value !== cond.value) || null;
}

// level: 'global' | 'group' | 'individual'; target: groupId or residentId
export async function addCondition(level, target, cond) {
  if (cond.axis === 'trust') { if (cond.value === 'low') setLowTrust(true); hooks.toast('Trust is set for the whole village with the Low trust switch.'); return cond.value === 'low'; }
  const c = { id: uid('c'), source: cond.source || 'preset', ...cond };
  const list = level === 'global' ? S().global : level === 'group' ? store.group(target).conditions : store.resident(target).conditions;
  if (list.some(x => x.label.toLowerCase() === c.label.toLowerCase())) { hooks.toast('That condition is already here.'); return false; }
  const clash = conflictIn(list, c);
  if (clash) {
    const where = level === 'global' ? 'the whole village' : level === 'group' ? store.group(target).name : store.resident(target).name;
    const choice = await hooks.ask({ title: 'These conditions contradict each other', body: `“${c.label}” and “${clash.label}” both describe ${c.axis} for ${where}. Which one should apply?`, options: [{ id: 'new', label: `Use “${c.label}”` }, { id: 'old', label: `Keep “${clash.label}”` }, { id: 'cancel', label: 'Cancel' }] });
    if (choice !== 'new') return false;
    list.splice(list.indexOf(clash), 1);
  }
  list.push(c); store.save('conditions'); afterConditionChange(level, target); return true;
}
export function removeCondition(level, target, id) {
  const list = level === 'global' ? S().global : level === 'group' ? store.group(target).conditions : store.resident(target).conditions;
  const i = list.findIndex(c => c.id === id); if (i >= 0) list.splice(i, 1); store.save('conditions'); afterConditionChange(level, target);
}
export function toggleOverride(groupId, condId) {
  const g = store.group(groupId); g.overrides = g.overrides || [];
  const i = g.overrides.indexOf(condId); if (i >= 0) g.overrides.splice(i, 1); else g.overrides.push(condId);
  store.save('conditions'); afterConditionChange('group', groupId);
}
export function restoreBaseline(groupId) {
  const g = store.group(groupId); const d = baselineConds[g.id]; g.conditions = d ? d.map(c => ({ ...c, id: uid('c') })) : []; g.overrides = [];
  store.residentsOf(groupId).forEach(r => r.conditions = []); store.save('conditions'); afterConditionChange('group', groupId);
}
const baselineConds = {};
export function rememberBaselines() { for (const g of S().groups) if (!baselineConds[g.id]) baselineConds[g.id] = JSON.parse(JSON.stringify(g.conditions)); }

function afterConditionChange(level, target) {
  const gid = level === 'group' ? target : level === 'individual' ? store.resident(target)?.groupId : null;
  const had = S().experiments.some(e => !gid || e.groupId === gid);
  if (had) tipOnce('rerun', 'Conditions changed. Run the same design here again, then compare the two runs in the Archive. Only one variable should differ.');
}

// ------------------------------------------------------------------ constraints & mail
export function addConstraint(c) {
  const item = { id: uid('k'), active: true, scope: 'project', groupIds: [], status: 'mandatory', hypothetical: true, createdAt: Date.now(), ...c };
  // Never let a group-level item silently override a project-wide mandatory one.
  let warning = null;
  if (item.scope === 'group') {
    const words = s => new Set((s || '').toLowerCase().match(/[a-z가-힣]{4,}/g) || []);
    const mine = words(item.title + ' ' + item.description);
    const hit = S().constraints.find(k => k.active && k.scope === 'project' && k.status === 'mandatory' && [...words(k.title + ' ' + k.description)].some(w => mine.has(w)));
    if (hit) warning = `Heads up: this may touch the project-wide mandatory requirement “${hit.title}”. That one still applies to every group.`;
  }
  S().constraints.push(item); store.save('constraints');
  tipOnce('constraint', 'A new requirement changes the solution space, not the users. Bring it to my office together with your insights.');
  return { item, warning };
}

const MAIL = {
  ads: { from: 'Product team', subject: 'Ads in the next release', body: 'We need to introduce advertising in the next release. Can you find room for one ad placement on this screen?',
    draft: { title: 'One ad placement on this screen', description: 'The next release must include one advertising placement on this screen.', source: 'Product team', status: 'mandatory', elements: 'Screen layout; one banner or native ad slot', hypothetical: true } },
  realtime: { from: 'Engineering', subject: 'Real-time data not available', body: 'The proposed real-time data integration is unavailable for this release. Anything that updates live will show data refreshed once a day.',
    draft: { title: 'No real-time data this release', description: 'Values that would update live are refreshed daily instead.', source: 'Engineering', status: 'mandatory', elements: 'Live numbers, timestamps, refresh behaviour', hypothetical: true } },
  disclosure: { from: 'Legal team (hypothetical)', subject: 'Disclosure near key numbers', body: 'Scenario for planning: assume a short disclosure must appear next to any projected or estimated figure. This is a hypothetical exercise, not a confirmed legal requirement.',
    draft: { title: 'Disclosure next to estimates', description: 'A short disclosure appears next to any projected or estimated figure. Hypothetical scenario.', source: 'Legal team (hypothetical)', status: 'mandatory', elements: 'Estimated or projected numbers', hypothetical: true } },
};
export function triggerMail(key) {
  const st = S(); if (st.mailTriggers[key]) return; st.mailTriggers[key] = true;
  const m = MAIL[key]; st.mail.push({ id: uid('m'), key, ...m, read: false, ts: Date.now() }); store.save('mail');
  hooks.toast(`New letter in the mailbox · ${m.from}`, 'mail');
}

// ------------------------------------------------------------------ designs
export async function importDesign(dataUrl, name, extra = {}) {
  const id = uid('d');
  await store.putImage(id, dataUrl);
  const t = await thumb(dataUrl, 240); const img = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = dataUrl; });
  const d = { id, name: name || 'Untitled design', createdAt: Date.now(), kind: 'upload', parentId: null, rootId: id, version: 1, thumb: t, w: img.width, h: img.height, understanding: null, prototypeUrl: '', note: '', ...extra };
  if (d.parentId) { const p = store.design(d.parentId); d.rootId = p?.rootId || d.parentId; d.version = (S().designs.filter(x => x.rootId === d.rootId).reduce((m, x) => Math.max(m, x.version), 1)) + 1; }
  S().designs.push(d); S().selected = [id]; store.save('designs');
  understand(d).catch(() => {});
  return d;
}
const understanding = new Map();
export function understand(d) {
  if (d.understanding) return Promise.resolve(d.understanding);
  if (understanding.has(d.id)) return understanding.get(d.id);
  const p = (async () => {
    d.status = 'reading'; store.save('designs');
    if (d.sample && await SC.load() && SC.understandingFor(d.sample)) { d.understanding = SC.understandingFor(d.sample); d.status = 'ready'; store.save('designs'); return d.understanding; }
    try {
      const im = await prep(d.id, store.image(d.id));
      const u = await post('understand', { image: im.image, w: im.w, h: im.h });
      d.understanding = u; d.status = 'ready';
      if (/^(untitled|design|screenshot|image|img|스크린샷)/i.test(d.name) && u.title) d.name = u.title;
      store.save('designs'); return u;
    } catch (e) { d.status = 'error'; store.save('designs'); understanding.delete(d.id); throw e; }
  })();
  understanding.set(d.id, p); return p;
}
export function duplicateDesign(id) {
  const d = store.design(id); const nid = uid('d');
  store.putImage(nid, store.image(id));
  const copy = { ...JSON.parse(JSON.stringify(d)), id: nid, name: d.name + ' copy', createdAt: Date.now(), parentId: d.id, rootId: d.rootId, version: S().designs.filter(x => x.rootId === d.rootId).reduce((m, x) => Math.max(m, x.version), 1) + 1, kind: d.kind };
  S().designs.push(copy); store.save('designs'); return copy;
}
export function deleteDesign(id) {
  const st = S(); const used = st.experiments.some(e => e.designIds.includes(id));
  st.designs = st.designs.filter(d => d.id !== id); st.selected = st.selected.filter(x => x !== id);
  if (st.baselineDesignId === id) st.baselineDesignId = null;
  if (!used) store.delImage(id); // keep the image if experiments reference it
  dropPrep(id); store.save('designs');
}

// ------------------------------------------------------------------ research shelf (client-side retrieval)
const tok = s => (s || '').toLowerCase().match(/[a-z0-9가-힣]+/g) || [];
export function chunksOf() {
  const out = [];
  for (const doc of S().research) { if (doc.off) continue; const parts = doc.text.split(/\n\s*\n/).map(s => s.trim()).filter(s => s.length > 40); let buf = '', i = 0;
    for (const p of parts) { buf += (buf ? '\n' : '') + p; if (buf.length > 500) { out.push({ id: `${doc.id}#${i++}`, source: doc.title, text: buf.slice(0, 1200) }); buf = ''; } }
    if (buf) out.push({ id: `${doc.id}#${i}`, source: doc.title, text: buf.slice(0, 1200) }); }
  return out;
}
export function retrieve(query, k = 5) {
  const docs = chunksOf(); if (!docs.length) return [];
  const q = new Set(tok(query)); const T = docs.map(d => tok(d.text)); const N = docs.length; const avg = T.reduce((a, t) => a + t.length, 0) / N;
  const df = {}; T.forEach(t => new Set(t).forEach(w => df[w] = (df[w] || 0) + 1));
  return docs.map((d, i) => { const tf = {}; T[i].forEach(w => tf[w] = (tf[w] || 0) + 1); let s = 0;
    q.forEach(w => { if (!tf[w]) return; const idf = Math.log(1 + (N - df[w] + .5) / (df[w] + .5)); s += idf * tf[w] * 2.2 / (tf[w] + 1.2 * (.25 + .75 * T[i].length / avg)); }); return { d, s }; })
    .filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, k).map(x => x.d);
}

// ------------------------------------------------------------------ residents
export async function ensureProfiles(groupId, design) {
  const g = store.group(groupId); let res = store.residentsOf(groupId).filter(r => !r.profile);
  if (!res.length) return;
  // the village's default residents (and their clones) have recorded profiles: no API call
  if (await SC.load()) { res.forEach(r => { const p = SC.profileFor(r); if (p) r.profile = JSON.parse(JSON.stringify(p)); }); store.save('residents'); res = res.filter(r => !r.profile); if (!res.length) return; }
  const u = design ? await understand(design) : { summary: S().project.goal || S().project.context || 'A digital product screen' };
  const q = [u.summary, u.domain, g.traits, g.purpose].join(' ');
  hooks.progress(groupId, 'profiles');
  const body = { group: { name: g.name, kind: g.kind, traits: g.traits, purpose: g.purpose }, understanding: u, count: res.length,
    evidence: retrieve(q), useBuiltin: S().settings.useBuiltin, names: res.map(r => r.name) };
  if (design) body.image = (await prep(design.id, store.image(design.id), 900)).image;
  const out = await post('residents', body);
  (out.residents || []).forEach((p, i) => { const r = res[i]; if (!r) return;
    r.profile = { summary: p.summary, age: p.age_band, attributes: p.attributes || [], basedOn: design?.id || null, evidence: out.evidence || [] }; });
  store.save('residents');
}
export function freshParticipants(groupId, mode) {
  // mode 'clone': same profiles, no memory (isolates the memory variable); 'new': new people
  const g = store.group(groupId); const names = ['Noa', 'Iris', 'Kai', 'Elif', 'Tomas', 'Yuna', 'Omar', 'Bea', 'Luca', 'Hana', 'Ravi', 'Zoe', 'Ines', 'Sora', 'Milo', 'Ada'];
  const used = new Set(S().residents.map(r => r.name));
  const pickName = () => names.find(n => !used.has(n) && (used.add(n), true)) || 'Guest ' + Math.floor(Math.random() * 90 + 10);
  const old = store.residentsOf(groupId);
  const fresh = old.map(r => ({ id: uid('r'), name: pickName(), groupId, seed: uid('s'), palette: r.palette, profile: mode === 'clone' && r.profile ? JSON.parse(JSON.stringify(r.profile)) : null,
    conditions: mode === 'clone' ? JSON.parse(JSON.stringify(r.conditions)) : [], memory: { sessions: [] }, clonedFrom: mode === 'clone' ? r.id : null, createdAt: Date.now() }));
  old.forEach(r => r.retired = true);
  S().residents.push(...fresh); g.residents = fresh.map(r => r.id); store.save('residents');
  return fresh;
}

// ------------------------------------------------------------------ experiments
export function kindFor(groupId, designIds, wantTransition) {
  if (designIds.length >= 2) return wantTransition ? 'transition' : 'compare';
  const d = store.design(designIds[0]);
  const seenFamily = store.residentsOf(groupId).some(r => r.memory.sessions.some(s => { const sd = store.design(s.designId); return sd && sd.rootId === d.rootId && sd.id !== d.id; }));
  return seenFamily ? 'followup' : 'first_look';
}

export async function runExperiment({ groupId, designIds, kind, residentIds }) {
  const st = S(); const g = store.group(groupId);
  const designs = designIds.map(id => store.design(id)).filter(Boolean);
  if (!designs.length) throw new Error('Pick a design from your inventory first.');
  await ensureProfiles(groupId, designs[designs.length - 1]);
  const people = (residentIds || g.residents).map(id => store.resident(id)).filter(r => r && r.profile);
  const effG = effective(groupId);
  const contexts = {}; people.forEach(r => contexts[r.id] = ctxForApi(effective(groupId, r.id)));
  const main = designs[designs.length - 1];
  const u = await understand(main).catch(() => null);
  const evidence = retrieve([u?.summary, g.traits].join(' '));
  const exp = {
    id: uid('x'), ts: Date.now(), groupId, groupName: g.name, location: g.location, kind, designIds: designs.map(d => d.id), designNames: designs.map(d => d.name),
    residentIds: people.map(r => r.id), residentNames: Object.fromEntries(people.map(r => [r.id, r.name])),
    participants: Object.fromEntries(people.map(r => [r.id, { fresh: r.memory.sessions.length === 0, sessionsBefore: r.memory.sessions.length, clonedFrom: r.clonedFrom || null }])),
    snapshot: { traits: g.traits, global: effG.global, group: effG.group, overridden: effG.overridden, individual: Object.fromEntries(people.map(r => [r.id, r.conditions])), constraints: effG.constraints.map(c => ({ ...c })), evidence: evidence.map(e => e.id), useBuiltin: st.settings.useBuiltin },
    reactions: [], conversations: {}, insightIds: [], status: 'running',
  };
  st.experiments.push(exp); store.save('experiments');
  const imgs = [];
  for (const d of designs) imgs.push({ name: d.name, image: (await prep(d.id, store.image(d.id))).image });
  hooks.progress(groupId, 'reacting');
  // Sample designs replay the recorded scenario (no API). Uploaded designs go live.
  const scripted = SC.allSamples(exp.designIds) && await SC.load() &&
    SC.reactions(kind, exp.designIds, people, groupId, people.some(r => effective(groupId, r.id).all.length));
  if (scripted) {
    await SC.pause(st.settings.reducedMotion ? 200 : 1400);
    exp.reactions = scripted.reactions; exp.retrieval = scripted.retrieval; exp.rag = true; exp.scripted = { key: scripted.key, variant: scripted.variant, recordedWith: SC.recordedWith() };
    exp.model = 'sample scenario (recorded)'; exp.status = 'done';
  } else try {
    const out = await post('react', { kind, designs: imgs, residents: people.map(r => ({ id: r.id, name: r.name, profile: r.profile, memory: r.memory })), contexts, understanding: u, evidence, useBuiltin: st.settings.useBuiltin, groupKind: g.kind, rag: st.settings.rag !== false });
    exp.reactions = out.reactions || []; exp.model = out.model; exp.status = 'done';
    exp.retrieval = out.retrieval || null; exp.rag = out.rag !== false; // which real-behaviour evidence this run used (Research Notebook)
  } catch (e) { exp.status = 'error'; exp.error = e.message; store.save('experiments'); throw e; }
  // memory: each resident remembers only their own session
  for (const rx of exp.reactions) { const r = store.resident(rx.residentId); if (!r || rx.error) continue;
    r.memory.sessions.push({ experimentId: exp.id, designId: main.id, designName: main.name, ts: exp.ts, summary: `${rx.first_impression} (${rx.interpretation || ''})`.slice(0, 400) }); }
  store.save('experiments');
  // follow-on beats
  triggerMail('ads');
  const groupsForDesign = new Set(st.experiments.filter(e => e.status === 'done' && e.designIds.includes(main.id)).map(e => e.groupId));
  if (groupsForDesign.size >= 2) { triggerMail('disclosure'); tipOnce('realities', `${main.name} now lives in ${groupsForDesign.size} realities. Open the Archive’s Perspectives view to see them side by side.`); }
  else tipOnce('firstExp', 'Notice who disagreed. Interview the person whose reading surprised you most, and point at the exact element.');
  return exp;
}

export async function interview(expId, residentId, question, region) {
  const exp = S().experiments.find(e => e.id === expId); const r = store.resident(residentId);
  const conv = exp.conversations[residentId] = exp.conversations[residentId] || [];
  conv.push({ role: 'designer', text: question, region: region ? { label: region.label, bbox: region.bbox, id: region.id || null } : null, ts: Date.now() });
  store.save('experiments');
  const main = store.design(exp.designIds[exp.designIds.length - 1]);
  const sampleFile = exp.scripted && main?.sample;
  if ((exp.scripted || exp.kind === 'chat') && await SC.load()) {
    const ans = SC.interviewAnswer(sampleFile || SC.fileOf(S().selected[0]) || 'v2.png', r, question, region, conv.filter(m => m.role === 'designer').map(m => m.text));
    if (ans) {
      await SC.pause(900);
      const out = { reply: ans.reply, mood: ans.mood, followups: ans.followups, notable: ans.notable, grounding: ans.grounding, referenced_region_ids: ans.referenced_region_ids || [], scripted: true, matched: ans.matched };
      conv.push({ role: 'resident', text: out.reply, mood: out.mood, regions: out.referenced_region_ids, notable: out.notable || null, grounding: out.grounding || null, scripted: true, ts: Date.now() });
      store.save('experiments'); return out;
    }
  }
  const designs = []; for (const id of exp.designIds) { const d = store.design(id) || { id, name: exp.designNames[exp.designIds.indexOf(id)] }; const src = store.image(id); if (src) designs.push({ name: d.name, image: (await prep(id, src)).image }); }
  let reg = null;
  if (region && main) reg = { label: region.label, bbox: region.bbox, crop: await cropRegion(store.image(main.id), region.bbox) };
  const rx = exp.reactions.find(x => x.residentId === residentId);
  const out = await post('interview', { resident: { name: r.name, profile: r.profile, memory: { sessions: r.memory.sessions.filter(s => s.experimentId !== exp.id) } }, designs, region: reg, question,
    history: conv.slice(-7, -1), context: ctxForApi(effective(exp.groupId, residentId)), understanding: main?.understanding, firstImpression: rx?.first_impression,
    evidenceIds: rx?.evidence_given || [], rag: exp.rag !== false });
  conv.push({ role: 'resident', text: out.reply, mood: out.mood, regions: out.referenced_region_ids || [], notable: out.notable || null, grounding: out.grounding || null, ts: Date.now() });
  const mem = r.memory.sessions.find(s => s.experimentId === exp.id);
  if (mem) mem.summary = (mem.summary + ` | Asked: ${question.slice(0, 80)} → ${out.reply.slice(0, 140)}`).slice(-900);
  store.save('experiments');
  return out;
}

export async function makeInsight({ expId, residentId, focus, region }) {
  const exp = S().experiments.find(e => e.id === expId); const main = store.design(exp.designIds[exp.designIds.length - 1]);
  const material = { kind: exp.kind, group: exp.groupName, reactions: exp.reactions.map(x => ({ who: exp.residentNames[x.residentId], first: x.first_impression, interpretation: x.interpretation, mood: x.mood, focus: x.focus_region_id, influence: x.context_influence })),
    conversation: residentId ? (exp.conversations[residentId] || []).map(m => ({ [m.role === 'designer' ? 'designer' : exp.residentNames[residentId]]: m.text, region: m.region?.label })) : null,
    otherGroups: S().experiments.filter(e => e.id !== exp.id && e.status === 'done' && e.designIds.some(id => exp.designIds.includes(id))).slice(-3).map(e => ({ group: e.groupName, reactions: e.reactions.map(x => x.interpretation) })) };
  const recorded = exp.scripted && main?.sample && await SC.load() && SC.insightFor(main.sample, exp.groupId);
  const out = recorded ? (await SC.pause(900), { ...recorded }) : await post('insight', { image: main ? (await prep(main.id, store.image(main.id), 1000)).image : null, designName: main?.name, focus: focus || (region ? `The element: ${region.label}` : ''), context: ctxForApi(effective(exp.groupId, residentId)), material });
  const ins = { id: uid('i'), ts: Date.now(), ...out, experimentIds: [exp.id], groupName: exp.groupName, designId: main?.id, designName: main?.name, residentId: residentId || null, residentName: residentId ? exp.residentNames[residentId] : null, region: region ? { label: region.label, bbox: region.bbox } : null, starred: false, validation_status: 'synthetic — unvalidated' };
  S().insights.unshift(ins); exp.insightIds.push(ins.id); store.save('insights');
  triggerMail('realtime');
  tipOnce('insight1', 'One environment is one reality. Carry the same design to another place before you change it.');
  return ins;
}

// ------------------------------------------------------------------ comparison
export function diffExperiments(a, b) {
  const out = [];
  const names = x => x.designNames.join(' + ');
  if (a.designIds.join() !== b.designIds.join()) out.push(`Design: ${names(a)} → ${names(b)}`);
  if (a.groupId !== b.groupId) out.push(`Group: ${a.groupName} → ${b.groupName}`);
  else if (a.residentIds.join() !== b.residentIds.join()) out.push('Participants: different people in the same group');
  if (a.kind !== b.kind) out.push(`Session type: ${a.kind} → ${b.kind}`);
  const lab = l => (l || []).map(c => c.label).sort().join(', ') || 'none';
  if (lab(a.snapshot.global) !== lab(b.snapshot.global)) out.push(`Global conditions: ${lab(a.snapshot.global)} → ${lab(b.snapshot.global)}`);
  if (lab(a.snapshot.group) !== lab(b.snapshot.group)) out.push(`Local conditions: ${lab(a.snapshot.group)} → ${lab(b.snapshot.group)}`);
  const ind = x => Object.entries(x.snapshot.individual || {}).map(([k, v]) => `${x.residentNames[k]}: ${lab(v)}`).filter(s => !s.endsWith('none')).sort().join('; ') || 'none';
  if (ind(a) !== ind(b)) out.push(`Individual conditions: ${ind(a)} → ${ind(b)}`);
  const kl = x => (x.snapshot.constraints || []).map(c => c.title).sort().join(', ') || 'none';
  if (kl(a) !== kl(b)) out.push(`Constraints: ${kl(a)} → ${kl(b)}`);
  const fr = x => Object.values(x.participants || {}).every(p => p.fresh) ? 'fresh' : 'returning';
  if (a.groupId === b.groupId && a.residentIds.join() === b.residentIds.join() && fr(a) !== fr(b)) out.push(`Participant memory: ${fr(a)} → ${fr(b)} (they remember the first run)`);
  return out;
}
const summarizeExp = e => ({ when: new Date(e.ts).toLocaleString(), group: e.groupName, design: e.designNames.join(' + '), kind: e.kind,
  conditions: { global: e.snapshot.global.map(c => c.label), local: e.snapshot.group.map(c => c.label) }, constraints: e.snapshot.constraints.map(c => c.title),
  conditionObjs: [...e.snapshot.global, ...e.snapshot.group].map(c => ({ label: c.label, detail: c.detail, axis: c.axis, value: c.value })),
  reactions: e.reactions.filter(x => !x.error).map(x => ({ who: e.residentNames[x.residentId], first: x.first_impression, interpretation: x.interpretation, mood: x.mood, influence: x.context_influence })) });
export async function compareExperiments(aId, bId) {
  const a = S().experiments.find(e => e.id === aId), b = S().experiments.find(e => e.id === bId);
  const diff = diffExperiments(a, b);
  if (a.scripted && b.scripted) { // both runs are recorded sample runs: compare locally, no API
    const shifts = b.residentIds.map(id => { const ra = a.reactions.find(x => x.residentId === id) || a.reactions[b.residentIds.indexOf(id)]; const rb = b.reactions.find(x => x.residentId === id);
      return rb && ra ? { who: b.residentNames[id], before: ra.first_impression, after: rb.first_impression, why: rb.context_influence || '' } : null; }).filter(Boolean);
    const rec = { id: uid('cmp'), ts: Date.now(), a: aId, b: bId, diff, scripted: true,
      headline: diff.length ? `What changed: ${diff[0]}` : 'Same setup, recorded twice',
      variables_changed: diff, controlled: diff.length <= 1, shifts,
      interpretation: 'Sample scenario: both runs replay recorded reactions, so this view lines them up side by side. Upload your own design to have the AI analyse why readings shift.',
      design_implication: '', caution: diff.length > 1 ? 'More than one variable differs, so this comparison is not controlled.' : 'Recorded sample answers: conditions beyond the group presets are not re-simulated.', next_experiment: '' };
    (S().comparisons = S().comparisons || []).unshift(rec); store.save('comparisons'); return rec;
  }
  const und = store.design(b.designIds[b.designIds.length - 1])?.understanding;
  const out = await post('compare', { a: summarizeExp(a), b: summarizeExp(b), diff, understanding: und, rag: S().settings.rag !== false });
  const rec = { id: uid('cmp'), ts: Date.now(), a: aId, b: bId, diff, ...out };
  (S().comparisons = S().comparisons || []).unshift(rec); store.save('comparisons'); return rec;
}

// ------------------------------------------------------------------ mentor
export async function askMentor(question, designIds) {
  const st = S(); const h = st.mentor.history; st.mentor.met = true;
  h.push({ role: 'designer', text: question || 'Here is where I am. What am I missing?', ts: Date.now() });
  const ds = []; for (const id of (designIds || []).slice(0, 2)) { const d = store.design(id); if (d) ds.push({ name: d.name, image: (await prep(id, store.image(id), 1000)).image }); }
  const main = store.design((designIds || [])[0]);
  const done = st.experiments.filter(e => e.status === 'done');
  const sampleOnly = (!designIds || !designIds.length || SC.allSamples(designIds)) && done.every(e => e.scripted || e.kind === 'chat');
  if (sampleOnly && await SC.load()) { const m = SC.mentorAnswer(question); if (m) { await SC.pause(1000); h.push({ role: 'mentor', text: m.reply, data: m, ts: Date.now() }); store.save('mentor'); return m; } }
  const q = [question, main?.understanding?.summary].join(' ');
  const out = await post('mentor', { question, designs: ds, understanding: main?.understanding, history: h.slice(-7, -1),
    insights: st.insights.slice(0, 12).map(i => ({ title: i.title, observation: i.observation, interpretation: i.interpretation, group: i.groupName, design: i.designName })),
    experiments: st.experiments.filter(e => e.status === 'done').slice(-8).map(summarizeExp),
    constraints: st.constraints.filter(c => c.active).map(c => ({ title: c.title, description: c.description, status: c.status, scope: c.scope, source: c.source, hypothetical: c.hypothetical })),
    evidence: retrieve(q), useBuiltin: st.settings.useBuiltin, rag: st.settings.rag !== false,
    conditions: [...st.global, ...st.groups.flatMap(g => g.conditions)].map(c => ({ label: c.label, detail: c.detail, axis: c.axis, value: c.value })) });
  h.push({ role: 'mentor', text: out.reply, data: out, ts: Date.now() }); store.save('mentor');
  return out;
}

export async function parseNote(text, expect) { return post('parse', { text, expect }); }

export async function aiRedesign(designId, instruction) {
  const d = store.design(designId); const u = await understand(d);
  return post('redesign', { image: (await prep(d.id, store.image(d.id))).image, understanding: u, instruction,
    constraints: S().constraints.filter(c => c.active).map(c => ({ title: c.title, description: c.description, status: c.status })),
    insights: S().insights.filter(i => i.designId === d.id || i.designId === d.parentId).slice(0, 6).map(i => ({ title: i.title, implication: i.implication })) });
}

// ------------------------------------------------------------------ tips
export function tipOnce(key, text) { const st = S(); if (st.tips[key]) return; st.tips[key] = Date.now(); store.save('tips'); hooks.tip(text); }

export function designsSeenBy(groupId) { return [...new Set(S().experiments.filter(e => e.groupId === groupId).flatMap(e => e.designIds))]; }
