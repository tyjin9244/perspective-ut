# Evaluation: baseline vs research-grounded (RAG)

Setup (`compare_rag.py`):
- Design: the sample pension home screen (`pw/samples/v2.png`).
- Participants: three fixed, hand-written profiles (Mina, a novice in her first job; Theo, a figure-checking
  carpenter; Ana, 58 and anxious).
- Conditions: none vs "Low trust + Time pressure".
- Only `rag` changes between arms.
- Judge: Claude, shown the screen and four **shuffled, unlabeled** reaction sets.

## Iteration 1: research made things worse

| arm | specificity | realism | mechanism | diversity | condition use | non-generic |
|---|---|---|---|---|---|---|
| baseline / none | 5 | 5 | 5 | 5 | – | 5 |
| RAG / none | 4 | 4 | 4 | 4 | – | 4 |
| baseline / low trust + time | 5 | 3 | 4 | 2 | 3 | 4 |
| RAG / low trust + time | 4 | 3 | 3 | 3 | 3 | 3 |

What went wrong (from the judge notes and the evidence each resident cited):
- **All three residents cited the same time-pressure case**, so they converged.
- **Evidence displaced looking.** No RAG resident caught the visible arithmetic error (38% shown for $1,840 of
  $2,400 ≈ 77%), which the baseline Theo did catch.
- **Low trust was a stock line** ("trying to sell me something") for everyone, in both arms.

## Changes made

1. **Thinking order in the resident prompt:** read the screen as yourself first (your profile decides what you
   check), then let evidence adjust the reading.
2. **"The same condition lands differently on different people":** say how it affects *you*.
3. **`for_person`:** person-specific evidence first, at most one shared entry, max 3 per person.

Changes 1 and 2 apply to both arms, so iteration 2 re-runs the baseline too.

## Iteration 2

| arm | specificity | realism | mechanism | diversity | condition use | non-generic |
|---|---|---|---|---|---|---|
| baseline / none | 5 | 4 | 5 | 3 | – | 4 |
| **RAG / none** | **5** | **5** | **5** | **5** | – | **5** |
| baseline / low trust + time | 5 | 4 | 4 | 3 | 2 | 4 |
| **RAG / low trust + time** | 5 | 4 | 4 | 3 | **3** | 4 |

- **No conditions:** the judge rated the RAG set the most profile-driven. Theo questions the "employer" segment
  of a self-employed person's pension; Ana accepts 38% at face value out of anxiety. That set still missed the
  arithmetic error.
- **With conditions:** RAG used them slightly better (Ana: "nobody promises 5%"; Mina: "no time to decode").
- **Condition use remains the weakest dimension in every arm (2–3/5).** This is the main open problem.

## How much to trust this

- One design, one run per arm, one AI judge. Model outputs vary between runs. These numbers show **direction,
  not effect size**.
- The judge is the same model family as the residents and may share their blind spots.
- A proper test would run several designs × several seeds, and use human raters blind to the arm, or better,
  compare against a real usability session on the same screen.

Raw outputs: `results/2026-11-30/` (iteration 1) and `results/2026-11-30-iter2/` (iteration 2). Each folder has
`report.md` and `raw.json`.
