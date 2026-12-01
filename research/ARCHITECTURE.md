# Architecture: research-grounded agents

```
                         OFFLINE PIPELINE  (research/pipeline, run by the developer)
 ┌───────────────┐   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐   ┌───────────────┐   ┌──────────────┐
 │ discover      │──▶│ fetch        │──▶│ triage       │──▶│ extract      │──▶│ verify        │──▶│ build        │
 │ GOV.UK blogs  │   │ text + URL + │   │ Claude 0-3:  │   │ Claude → JSON│   │ span & quote  │   │ cases.json   │
 │ arXiv API     │   │ licence check│   │ observations?│   │ cases/source │   │ must match    │   │ stats, docs  │
 └───────────────┘   └──────────────┘   └──────────────┘   └──────────────┘   │ source text   │   └──────┬───────┘
                       research/cache/text/*.txt (kept for re-verification)    └───────────────┘          │
                                                                                                          ▼
                         RUNTIME  (Flask: perspective.py + research_kb.py)                    knowledge/cases.json
                                                                                              knowledge/ux_knowledge.json
 Browser (village)                                                                            pension-*.md (opt-in)
 ─────────────────                                                                                     │
 Show design ─▶ /understand ─▶ screen map (type, domain, regions)                                       │
            └─▶ /react ──┐                                                                              │
                         ▼                                                                              │
              ┌──────────────────────────── research_kb.retrieve ──────────────────────────────┐        │
              │ facets: UI types, domain, condition axes/values, knowledge levels, familiarity │◀───────┘
              │ candidates = BM25 top-N ∪ metadata top-N                    (≈28)              │
              │ Claude rerank: relevance 2-3 only, applies_because, for, caution, not_covered │
              │ cache key = (screen, conditions, people, purpose) → condition change = re-query│
              └───────────────┬──────────────────────────────────────────────────────────────┘
                              ▼
                 for_person(): entries for everyone / their level / returning / their active conditions
                              ▼
         resident prompt = image + regions + profile + memory + global/group/individual conditions
                           + constraints + RESEARCH EVIDENCE (mechanisms) + designer's imported evidence
                              ▼
         reaction: first_impression (bubble), interpretation, focus, next step,
                   evidence_used[{id, how}] (validated), grounding
                              ▼
 Interview ─▶ /interview  (same evidence ids) → reply + grounding{ids, note}   → folded "Why might…?"
 Compare   ─▶ /compare    (re-retrieve per run: only-A / only-B / both) → evidence_shift, unexplained
 Wren      ─▶ /mentor     (own retrieval, senior-designer purpose)      → analysis{observation … next_experiment}
 Notebook  ─▶ /kb/entries (full records: verified passage, licence, used-by)
```

## Files

| file | role |
|---|---|
| `research/pipeline/collect.py` | discover + fetch, licence filter, cleaned text cache |
| `research/pipeline/structure.py` | triage, select, extract (Claude), verify (verbatim checks), build `knowledge/cases.json` + `research/dataset_stats.json` |
| `research/pipeline/report.py` | writes `DATA_SOURCES.md` |
| `research_kb.py` | runtime corpus (behaviour / principle / internal), BM25 + metadata candidates, Claude rerank, per-person subset, prompt blocks |
| `perspective.py` | endpoints; `react`, `interview`, `compare`, `mentor`, `residents` call `research_kb`; `/kb/entries` |
| `pw/research.js` | sends `groupKind`, `rag`, `evidenceIds`, condition objects; stores `exp.retrieval` |
| `pw/interview.js` | folded grounding under answers; Wren's structured analysis |
| `pw/panels.js` | Notebook → "Research behind it"; Settings toggle |
| `research/eval/compare_rag.py` | baseline vs RAG, controlled comparison + blind judge |

## Entry kinds and how they're labelled

| kind | label in app | trust level |
|---|---|---|
| `behavior` | Observed / Observed behaviour | verified source passage; quote verified if shown |
| `principle` | Principle / Research principle | citation only; v1 summary not re-verified |
| `internal` | Project UT | owner's notes; opt-in |

## Cost and latency

One extra Claude call per show (rerank, low effort, cached), one per comparison run, one per Wren turn. Interviews
add none because they reuse the show's evidence ids. If the rerank fails, retrieval falls back to the hybrid score,
keeping only clearly matching entries (score ≥ 2.4), and the trace records that it wasn't semantically checked.

## Rebuilding the dataset

```bash
.venv/bin/pip install requests beautifulsoup4        # pipeline-only deps (not needed to run the app)
.venv/bin/python research/pipeline/collect.py all     # discover + fetch
.venv/bin/python research/pipeline/collect.py discover2   # domain-gap round
.venv/bin/python research/pipeline/structure.py all   # triage, select, extract, verify, build
.venv/bin/python research/pipeline/report.py
.venv/bin/python research/eval/compare_rag.py         # baseline vs RAG
```
