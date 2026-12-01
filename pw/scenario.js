// Sample scenario: the bundled sample designs replay answers recorded once from the real
// pipeline (scripts/build_scenario.py), so exploring the samples costs no API calls.
// Designs the user uploads always go to the live AI.
import { store } from './store.js';

let data = null, loading = null;
export function load() {
  if (data) return Promise.resolve(data);
  return loading || (loading = fetch('/pw/samples/scenario.json').then(r => r.ok ? r.json() : null).then(d => (data = d)).catch(() => null));
}
export const ready = () => !!data;
export const pause = ms => new Promise(r => setTimeout(r, ms));
export const fileOf = id => store.design(id)?.sample || null;
export const allSamples = ids => !!ids.length && ids.every(id => fileOf(id));

// clones ("fresh participants") answer as the resident they were cloned from
export function baseId(r) {
  let cur = r; const seen = new Set();
  while (cur && !data?.profiles?.[cur.id] && cur.clonedFrom && !seen.has(cur.id)) { seen.add(cur.id); cur = store.resident(cur.clonedFrom); }
  return cur && data?.profiles?.[cur.id] ? cur.id : null;
}
export const profileFor = r => { const id = baseId(r); return id ? data.profiles[id] : null; };
export const understandingFor = file => data?.understanding?.[file] || null;

function reactionKey(kind, files) {
  const r = data?.reactions || {};
  if (kind === 'transition' && files.length >= 2) { const k = `transition:${files[0]}>${files[1]}`; if (r[k]) return k; }
  if (kind === 'compare' && files.length >= 2) { for (const k of [`compare:${files[0]}+${files[1]}`, `compare:${files[1]}+${files[0]}`]) if (r[k]) return k; }
  return files[files.length - 1];
}

// Returns {reactions, retrieval, variant} or null if any participant has no recording.
export function reactions(kind, designIds, people, groupId, hasConditions) {
  if (!data) return null;
  const files = designIds.map(fileOf); const key = reactionKey(kind, files);
  const variant = hasConditions ? 'default' : 'none';
  const set = data.reactions?.[key]?.[variant] || data.reactions?.[key]?.default; if (!set) return null;
  const out = [];
  for (const r of people) { const b = baseId(r); const rx = b && set[b]; if (!rx) return null; out.push({ ...rx, residentId: r.id }); }
  const retrieval = data.retrieval?.[key]?.[variant]?.[groupId] || data.retrieval?.[key]?.default?.[groupId] || null;
  return { reactions: out, retrieval, variant, key };
}

const toks = s => new Set((s || '').toLowerCase().match(/[a-z0-9가-힣]+/g) || []);
const STOP = new Set('the a an is are you do does what this that to of in it here me my your about how would'.split(' '));
function score(a, b) {
  const A = [...toks(a)].filter(w => !STOP.has(w)), B = toks(b);
  if (!A.length) return 0; return A.filter(w => B.has(w)).length / A.length;
}
const norm = q => (q || '').trim().toLowerCase().replace(/[?.!\s]+$/, '');
// Recorded questions this person can still answer, minus the ones already asked, best fit to `context` first.
export function questionsFor(file, r, asked = [], context = '', n = 3) {
  const list = data?.interviews?.[file]?.[baseId(r)] || []; const done = new Set(asked.map(norm));
  return list.filter(x => !done.has(norm(x.q))).map(x => ({ q: x.q, s: score(context || x.q, x.q + ' ' + x.reply) })).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.q);
}
export function interviewAnswer(file, r, question, region, asked = []) {
  const list = data?.interviews?.[file]?.[baseId(r)]; if (!list || !list.length) return null;
  const q = question + ' ' + (region?.label || '');
  const exact = list.find(x => norm(x.q) === norm(question));
  const best = exact || list.map(x => ({ x, s: score(q, x.q + ' ' + x.reply) })).sort((a, b) => b.s - a.s)[0].x;
  // next questions follow from this answer and never repeat what was asked
  const followups = questionsFor(file, r, [...asked, question, best.q], best.reply);
  return { ...best, followups, scripted: true, matched: best.q };
}
export const insightFor = (file, gid) => data?.insights?.[file]?.[gid] || null;
export function mentorAnswer(question) {
  const list = data?.mentor || []; if (!list.length) return null;
  const exact = list.find(x => x.q === question);
  return { ...(exact || list.map(x => ({ x, s: score(question || 'missing', x.q + ' ' + (x.reply || '')) })).sort((a, b) => b.s - a.s)[0].x), scripted: true };
}
export const recordedWith = () => data?.provider || null;
