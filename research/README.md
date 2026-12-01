# Research-grounded residents: overview

PERSPECTIVE's AI residents and Wren, the senior designer, now reason from **observed behaviour of real people**
collected from licensed public sources, instead of from persona text alone.

| deliverable | where |
|---|---|
| Structured behaviour dataset (759 cases, 134 sources) | `knowledge/cases.json` |
| Knowledge base (behaviour + principles + opt-in project UT) | `research_kb.py` (loads all three) |
| Collection / structuring / verification pipeline | `research/pipeline/` |
| Retrieval (BM25 + metadata → Claude rerank) | `research_kb.retrieve` |
| Resident reaction pipeline | `perspective.py` → `/react`, `/interview`, `/residents` |
| Senior designer agent | `perspective.py` → `/mentor` (own retrieval, structured analysis) |
| Integration with the village UI | `pw/research.js`, `pw/interview.js`, `pw/panels.js` |
| Baseline vs RAG comparison | `research/eval/EVAL.md`, `research/eval/compare_rag.py` |
| Sources, licences, counts | `research/DATA_SOURCES.md`, `research/dataset_stats.json` |
| Architecture | `research/ARCHITECTURE.md` |
| Process log (decisions, v1 → v2, for the video) | `research/PROCESS_LOG.md` |

## Numbers

- 1,488 candidate sources found
- 1,255 fetched with a reuse licence (134 arXiv papers skipped for licence)
- 360 triaged as reporting real user observations (score ≥ 2)
- 138 sent to extraction
- 765 cases proposed by the extractor
- **759 kept**: one dropped because its source passage wasn't found verbatim
- 302 of the kept cases carry a participant quote verified word-for-word; 6 quotes were removed as unverifiable

## Limitations

- **Domain skew.** Public services dominate (268 cases); finance has only 29. GOV.UK blogs are the richest
  licensed source of usability observations, and most commercial UX research isn't openly licensed.
  Finance-like services (pensions, benefits, vehicle tax) are tagged "public service".
- **Extraction is AI.** Verification proves each passage exists in the source. It does not prove Claude's
  `mechanism`, `conditions` or `interpretation` fields are right. `interpretation_by` marks inferences.
- **Some extracted cases are weak fits** (e.g. merchant fraud, sentiment classification papers). The rerank step
  filters them per screen rather than deleting them.
- **The 40 v1 principle entries are not verified.** They are labelled in the app and kept as citations.
- **No dense embeddings.** Semantic matching comes from the Claude rerank. Recall depends on BM25 + metadata
  finding the right ~28 candidates.
- **Small evaluation.** One design, one seed, AI judge (see `research/eval/EVAL.md`). Condition sensitivity is
  still weak.
- **Project UT notes:** sharing permission can't be verified from here. They are opt-in and labelled; remove the
  `pension-*.md` entries from `vercel.json` if they must not be deployed.
- **Residents remain synthetic.** Grounding makes their reasoning more plausible. It does not make their output
  data.

## Next steps

1. Add an embedding retriever (e.g. Voyage) behind the same interface and measure recall against the rerank's picks.
2. Run the eval over 5+ designs × 3 seeds with human raters, and against at least one real usability session.
3. Grow the finance and commerce coverage, e.g. CC BY papers from CHI/CSCW proceedings, or partner datasets with
   explicit permission.
4. A per-condition mechanism table (curated from the cases) so conditions shift specific behaviours more reliably.
5. Let designers import their own transcripts through the same extract → verify pipeline.
