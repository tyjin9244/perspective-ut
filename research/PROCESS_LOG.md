# Process log: how PERSPECTIVE's residents became research-grounded

This log records what was decided, why, and what changed between the first version (v1) and the
research-grounded version (v2). It is written to be read aloud or cut into a video, so each step
says what we tried, what we saw, and what we chose.

---

## 0. Starting point (v1)

What the residents knew in v1:

- **Persona text only.** Each resident was a profile Claude generated from the group description ("novice café",
  "expert hall"…). Their reaction to a design came from that profile + the experiment's conditions + the image.
- **A 40-entry "principles" shelf** (`knowledge/ux_knowledge.json`) for Wren, the senior designer: NN/g heuristics,
  choice overload, status-quo bias, etc. These were **summaries written from model knowledge**, with a citation and
  link, but never checked against the source text.
- **The project's own UT notes** (`pension-*.md`) could be added via a settings toggle, matched by keyword (BM25).
- **The `react` endpoint received evidence from the client but ignored it.** In v1, first impressions were
  ungrounded even when the designer had imported research. (Found while reading the code for this task.)

Problem the brief names: residents reacted from "general LLM knowledge or a made-up persona". Conditions like
"Low trust" tended to make every reaction negative, instead of changing the specific things trust actually
affects.

---

## 1. Choosing data: what counts as real, and what we're allowed to use

**Decision: only collect sources whose licence explicitly allows reuse, and only text we actually fetched.**

| Considered | Decision | Why |
|---|---|---|
| GOV.UK department blogs (GDS, DWP, HMRC-adjacent, MoJ, DfE, DVLA, Defra, Companies House, ONS) | **Use** | Open Government Licence v3.0 allows copying/adapting with attribution. Service teams publish what they observed in usability testing, often with participant quotes. Covers finance-adjacent services (pensions, benefits, tax, vehicle tax), work software (caseworker tools), dashboards/statistics (ONS). |
| arXiv HCI papers | **Use, only CC BY / CC BY-SA / CC0** | Licence read from each abstract page. Papers under arXiv's default licence or CC BY-NC were skipped (134 skipped vs 112 fetched). Covers social media, commerce, dashboards, AI tools, older adults, finance. |
| Nielsen Norman Group, Baymard articles | **Not collected** | Copyrighted; no reuse grant. The existing v1 principle entries citing them remain as *citations* only, clearly labelled as unverified summaries. |
| App-store reviews, Reddit, social posts | **Not collected** | Terms of service and personal data; also not observed task behaviour. |
| The project's own pension UT notes | **Used only with the designer's opt-in** | It's the owner's internal research. We can't verify sharing permission, so it's gated behind the existing Settings toggle and labelled "Project UT". |

**Decision: never generate studies, quotes or participants.** Every observed case must point to a passage that
exists in a stored source file (see step 4).

---

## 2. Collecting: discover → fetch → screen

1. **Discover** (`research/pipeline/collect.py discover`). Searched 11 GOV.UK-family blogs with 10 queries each
   ("usability testing", "users told us", "participants struggled", "dashboard users"…) and arXiv with 18 queries
   aimed at the brief's domains. Result: 1,213 blog posts and 155 papers as candidates (plus 120 more papers in the gap round; 1,488 in total).
2. **Fetch.** Stored each page's article text (HTML stripped) with URL, publisher, date and licence. For arXiv,
   kept findings/results sections and dropped related work, method boilerplate and references.
3. **First selection attempt: keyword score. Rejected.** We ranked by how often "participants", "users told us",
   quotes etc. appeared. The top of the list was posts *about doing research* (recruiting panels, remote
   research tips), not posts reporting what users did. Keyword counts measure talk about research, not
   observations.
4. **Replaced with a Claude triage pass** (`structure.py triage`): each source's title + opening text scored 0-3 for
   "reports specific observations of how real users read, misunderstood, used or decided about an interface".
   Out of 1,143 blog posts only 62 scored 3 and 239 scored 2, a useful reminder that most published "user
   research" writing is about process.
5. **Gap check.** The first selection had almost no finance, commerce or dashboard sources, so we ran a second
   targeted arXiv round (banking apps, investing, retirement, BNPL, checkout, reviews, analytics dashboards,
   visualisation misreading, interface updates) and triaged those too.
6. **Selection:** triage ≥ 2, at most 14 posts per department so no single team dominates, plus the arXiv papers.

---

## 3. Structuring: from documents to cases an agent can apply

The brief asked for meaning units, not stored documents. Each case has:

`domain · product · user (description, knowledge, familiarity, goal) · context · conditions (axis/value/note) ·
ui_element + ui_type · observed_behavior · user_quote · interpretation (+ who made it: source or extractor) ·
mechanism · design_implication · design_change (before/after/result) · evidence_type · sample · confidence ·
source_span · source (title, url, publisher, date, licence) · provenance`

Choices worth explaining:

- **The `conditions` axes match the app's condition presets** (trust, time, knowledge, familiarity, complexity,
  information, revenue, device, emotion), plus stakes and accessibility. This lets metadata filtering connect a
  resident's experimental condition directly to cases observed under that condition.
- **`mechanism` is separate from `observed_behavior`.** The behaviour is what happened in someone else's study.
  The mechanism ("unfamiliar terms are skipped, not looked up, when the task feels routine") is what transfers
  to a new screen. Agents are told to use the mechanism, never the words.
- **`interpretation_by`** marks whether the *source* gave the reason or Claude inferred it, so the notebook can
  show which is which.

---

## 4. Verifying: making fabrication mechanically impossible to keep

Extraction is done by Claude, so we assume it can be wrong. Two rules are enforced in code (`structure.py verify`):

1. **`source_span` must appear word-for-word in the stored source text** (after normalising quotes, dashes and
   whitespace). If it doesn't, the whole case is dropped.
2. **`user_quote` must appear word-for-word too.** If it doesn't, the quote is removed and the case keeps only its
   verified span.

The counts of proposed vs kept cases and quotes are in `research/dataset_stats.json` and `DATA_SOURCES.md`.

---

## 5. Retrieval: why hybrid + rerank, and why no embedding model (yet)

- **Lexical (BM25)** finds cases that share words with the screen and conditions.
- **Metadata scoring** finds cases that match on condition axis/value, UI type, domain, knowledge level and
  familiarity even with **no shared words**, e.g. a "Low trust" pension screen and a GOV.UK case where
  claimants distrusted a payment page.
- **Semantic rerank with Claude.** The ~28 candidates are judged against *this* screen, *these* conditions and
  *these* people. Each kept entry gets `applies_because`, `for` (everyone / novice / returning /
  condition:trust …) and a `caution` about how it differs. Weak matches are dropped. Returning nothing is an
  accepted answer, and the agents are then told to treat their reading as an assumption.
- **Why not embeddings:** Anthropic doesn't provide an embedding model, and adding a third-party key or a large
  local model would break the one-command local run and the Vercel deploy. The rerank step gives semantic
  judgement where it matters (relevance to a specific screen), at the cost of one extra call per show. Dense
  retrieval is listed as a next step (`research/README.md`).
- **Caching:** results are cached per (screen, conditions, people) so re-running the same setup doesn't re-pay. A
  **condition change creates a new key, so research is re-retrieved automatically.**

---

## 6. Agents: how evidence enters each role

- **Residents (react):** one retrieval per show for the group, then a per-person subset (`for_person`): entries
  for everyone, for their knowledge level, for returning users, or for a condition actually active for them.
  Prompt rule: use the mechanism; a condition only changes what its mechanism touches ("low trust makes people
  look for catches… it does not make every element look bad"). Output adds `evidence_used` and `grounding`.
  Citations of entries the person wasn't given are stripped server-side.
- **Interviews:** reuse the person's evidence set; each answer returns `grounding {ids, note}`.
- **Profiles (residents):** group-level retrieval of observed behaviour feeds profile generation, so attributes can
  be marked `basis: research` with a case id.
- **Comparison:** each run's conditions are **re-retrieved separately**; the prompt sees "only in A / only in B /
  both" and must say which shifts the evidence explains and which it doesn't (`unexplained`, possibly model
  artefacts).
- **Wren (senior designer):** a separate retrieval with a different purpose ("mechanisms, design-change outcomes,
  and where synthetic reactions may be wrong"), across all groups' conditions. New structured `analysis`:
  observation, evidence, interpretation, assumption, trade-off, implication, alternative explanation, next
  experiment. Generic advice ("simplify", "add a tooltip") is banned unless tied to a mechanism, an element and
  evidence.

---

## 7. UX: keep the village simple

- First reactions stay one short speech bubble.
- In an interview, "Why might Mina react like this? · 2 research sources" is folded under the answer and opens
  only on click.
- Full records (verified source passage, licence, which resident used it, what wasn't covered) live in the
  **Research Notebook → "Research behind it"** tab.
- Settings has one new toggle, "Ground residents in real research", so the designer can switch it off and
  compare. No new panels or dashboards on the main screen.

---

## 8. Evaluation

See `research/eval/` and the latest `results/<date>/report.md`. Same image, same three hand-written profiles,
same conditions. Only `rag` changes. A blind Claude judge scores shuffled, unlabeled sets. Objective measures:
negative-mood share with and without conditions (does "Low trust" just turn everything negative?), evidence
cited per person, and retrieval counts.

### What the evaluation changed

- **Iteration 1 showed RAG making reactions worse.** All three residents leaned on the same time-pressure case, and
  evidence displaced looking at the screen (nobody caught a visible arithmetic error).
- **Three fixes:**
  1. Thinking order: screen first, evidence second.
  2. "The same condition lands differently on different people."
  3. Person-specific evidence first, at most one shared entry.
- **Iteration 2:** the RAG set without conditions was rated the most profile-driven of the four. With conditions, it
  used them slightly better than the baseline.
- **Still open:** condition use is weak (2–3/5) in every arm. Details and caveats: `research/eval/EVAL.md`.

### Final dataset

759 verified cases from 134 sources. 302 have verified participant quotes. Full funnel and licences:
`DATA_SOURCES.md`.
