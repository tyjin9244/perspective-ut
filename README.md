# PERSPECTIVE — A Little World for Designers

**Live demo:** https://perspective-ut.vercel.app (no login or API key needed)

> Same design, different realities. Carry your screens through a village of AI participants who see them differently, change their circumstances, and watch the reading shift.
> The original UT Agent is still included (see "Classic UT Agent" below).

## Running it

```bash
./start.sh                       # http://localhost:5001  (uses .venv automatically; change the port with PORT=5002 ./start.sh)
```

- `/` — PERSPECTIVE (the village). You start standing in the village with no intro modal. If you stand still, a one-line hint shows where to walk.
- `/classic` — the original UT Agent screen, unchanged.
- Run the server with `.venv/bin/python app.py` (the system Python doesn't have `google-genai`).

### AI setup

- **Google Gemini only** (`ai_provider.py`). The key is the server environment variable `GEMINI_API_KEY` (`.env.local` locally, Environment Variables on Vercel). It is never sent to the browser.
- Model: `gemini-3.5-flash` (stable, reads images). Override with `GEMINI_MODEL`.
- Fallback: when the main model answers 503 "high demand" or its quota is used up (Google's quotas are per model), the call goes to the cheaper `gemini-3.5-flash-lite` instead, and the main model is skipped for 90 s (busy) or 10 min (quota). Override with `GEMINI_FALLBACK_MODEL`; set it empty to turn fallback off. A 503 is rejected before generation, so it isn't billed.
- Retries: only for 503 / quota, as described above (main → fallback, then one more round after a short pause). The browser never retries. At most 4 Gemini calls run at once per server instance (`GEMINI_CONCURRENCY`).
- Token budget: thinking is 0 for live reactions and interviews and 512 for analysis (insight, compare, Wren); images are read at medium detail except when mapping regions (high; `GEMINI_MEDIA_RES` overrides); context JSON is sent compact; Wren gets at most 6 research entries and trimmed experiment and insight summaries.
- Call limits: 60 calls per visitor per hour; 30 per minute and 1,000 per day service-wide (per instance). Set with `AI_LIMIT_VISITOR_HOUR`, `AI_LIMIT_SERVICE_MINUTE`, `AI_LIMIT_SERVICE_DAY`.
- Usage: every AI response carries `X-AI-Calls`, `X-AI-Input-Tokens`, `X-AI-Output-Tokens` headers. Running totals are at `/api/p/usage`.
- The sample designs replay answers recorded in `pw/samples/scenario.json`, so they make **zero API calls**. Only designs you upload call Gemini.
- AI re-ranking of research search results (one extra Gemini call per search) is off by default. Turn it on with `PERSPECTIVE_RERANK=1`.

### Expected Gemini calls per action

| Action | Calls |
|---|---|
| Upload a design (map its regions) | 1 |
| Residents form their backgrounds (first time per group) | 1 |
| Show a design to a room | 1 per resident (3 by default) |
| One interview question | 1 |
| Save insight / compare runs / ask Wren / parse a condition / suggest a redesign | 1 each |
| Anything with the sample designs | 0 |

## The village (each place is a feature)

| Place | Key | What it does |
|---|---|---|
| Design Studio | 1 | Design version tree; rename, duplicate, delete, prototype URL; overlay edits (replace, delete, move, recolor, resize or highlight text); AI edit suggestions; save as a new version; side-by-side view |
| Novice Café (sign: NOVICE) | 2 | Domain novices (default: first-time experience) |
| Expert Library (sign: EXPERT) | 3 | Domain experts |
| Returning Users' Plaza (sign: INTERMEDIATE) | 4 | People used to the current version. "Show as an update" tests the friction of a change |
| Senior's Office (sign: SENIOR DESIGNER) | 5 | Mentor Wren challenges you using your experiments, insights and requirements, and cites public research (real knowledge-base entries only) |
| World Station | 6 | Project goal and context, global conditions, which version is live |
| Research Archive | 7 | Timeline, Perspectives (same design × different settings), Compare runs (variable diff, whether it was controlled, AI reading), Full UT reports (Classic, embedded), Research shelf, Backup |
| Empty lots | 8–9 | Build your own research house, or duplicate a group |

Controls: WASD, arrow keys or click to move. `E` interact, `G` show to one person, `H` show to the whole room, `C` compare (select two designs), `U` show as an update, `1–9` travel, `M` map, `N` notebook, `Esc` close. You can also drag a design from the inventory onto a resident.

## Core flow

1. Drop, paste or add a screenshot. It goes to the inventory, and its screen regions are mapped on upload.
2. Pick up a design (click; Shift for several), walk to a place and show it. Residents gather and react one by one in speech bubbles (each one is an independent call).
3. Click a resident to interview them. Click a region of the design or drag a box to point at "this part", then ask (Ask the Canvas sends the box and a crop of the image).
4. "Save insight" sends a 10-field insight to the notebook: observation, evidence, interpretation, assumption challenged, alternative explanation, design implication, applies when, constraints, next experiment, still unverified.
5. Change one condition on the conditions board. The room changes (a clock, blinds, fine-print posters, question notes) → run again → compare in the Archive. Residents who remember an earlier session vs. fresh ones are tracked as a variable too.
6. Requirements arrive by mail (marked as fictional scenarios) → pin them to the board. Each has a scope (project or group), mandatory or negotiable, a source and what it affects.
7. Edit in the Studio → new version → take it back and check. Review with Wren.

## Condition model

- Low trust is the outermost environment: one switch in the village HUD (it rains while it is on). It applies to every place and is not a board condition.
- Global (World Station) → group → individual. A lower-level condition on the same axis overrides the higher one automatically, and a group can switch off a global condition.
- If two conditions on the same axis clash at the same level, a dialog asks which to apply.
- Type a condition in plain language → the AI classifies it as a condition, a trait (lasting characteristic) or a constraint (requirement) and suggests it.
- Every run saves an "effective context" snapshot with the experiment. Restore baseline, Duplicate with different conditions, Fresh participants (same profile without memory / new person).

## Research grounding

- Each attribute in a resident's profile is tagged `research` (backed by an imported research passage) or `assumption` (an AI assumption).
- Import research documents in Archive → Research shelf (txt, md, csv, json and more). The browser runs a BM25 search and sends only the relevant passages.
- The project's pension UT and user-insight notes (`pension-*.md`) can be switched on in Settings; the server searches them.
- Wren's citations are filtered to entries in `knowledge/ux_knowledge.json` (about 40 public sources, summaries paraphrased).

## Classic UT Agent (kept)

`classic.html` (formerly `index.html`) works unchanged at `/classic` and in the Archive's "Full UT reports" tab (iframe): single analysis, A/B, history and favorites, Markdown/PDF export, and section regeneration. History lives in same-origin localStorage (`ut_analysis_history`), so earlier records still show. Right-click a design in the inventory → "Full UT report" to send it there.

## Data and security

- Village state is stored in the browser's IndexedDB (`perspective`). Export, import or reset JSON in Archive → Backup.
- Images and related research snippets are sent to the server only while a response is generated. The server doesn't store them.
- Flask's static folder is limited to `pw/` (previously the repo root was exposed, which could reveal `.env*` files).
- All pixel art is original and drawn in code (`pw/art.js`). No external sprites.

## Verification (Playwright)

Checked with the four sample designs (pension home live and redesign, product page, onboarding; `pw/samples/`):
- Café first look → interview (pointing at a region) → save insight → change a condition (a clock appears) → run again → compare (the "not controlled: conditions + memory" warning shows) → Perspectives
- Plaza: live → redesign transition (change-aversion reactions such as "where did the Contribute button go?")
- Apply a requirement from the mailbox → board → Studio overlay edit → save new version → Wren review (points out contradictions between requirements and versions, cites the knowledge base)
- Library with the product page (an expert catches an instalment calculation error), drag-and-drop to a single person, box-drag questions, the clash dialog, global condition override, at 1100×720 and 1440×900, with no console errors.

## Limitations (important)

- Residents are synthetic AI participants. Their reactions don't replace testing with real users, and the tool doesn't produce numbers like click-through, conversion or eye tracking. Every insight is labeled "synthetic · unvalidated".
- Answers vary a little each time (non-deterministic). Use comparisons to explore tendencies.
- Studio edits are overlays (mock-ups) on the original screenshot. Layout is not recalculated.
- Region boxes are model estimates and can be slightly off (drag a box to correct).
- Showing a design to a room makes one call per resident, so reactions can take 10–30 seconds. The Vercel function timeout is 120 seconds.
- Data is stored locally per browser, with no sync between devices (move it with a backup file).
- Prototype URLs are stored as reference links only. Residents don't operate interactive prototypes.

---

# UT Agent — predicting usability test results

Give it a screen (screenshot) and the vision model **predicts usability test (UT) results** and produces a **UT plan** you can run as-is.

## Features

- **Single-screen analysis** — sign-up likelihood score, friction points (sorted by severity), strengths, key insights, predicted user reactions
- **A/B comparison** — compares two screens: winner, confidence, item-by-item comparison, details of each option
- **Before → After** — weaknesses of the current screen, a proposed improvement and its expected effect
- **Usability test plan** — target participants, hypotheses, tasks, neutral questions, moderator script (intro/debrief), collapsible
- **Edit & re-analyze** — go back from the results to the input, change the image or goal, and analyze again
- **Regenerate a section** — regenerate only the redesign or the UT plan
- **Export** — copy as Markdown / download PDF (print)
- **History** — saved analyses, favorites, image lightbox
- **Dark mode** — header toggle, follows the system setting
- **Easy input** — drag-and-drop and clipboard paste; adding an image fills in the screen goal and title automatically

## Authentication

- Every AI call, including the Classic screen, uses Google Gemini (`GEMINI_API_KEY`). No Claude key or login is needed.

## Install and run

```bash
pip install -r requirements.txt
```

```bash
# In the background (uses gunicorn if available, otherwise the Flask dev server)
./server_bg.sh        # stop: ./stop_server.sh

# Or in the foreground
./start.sh
```

## How to use

1. Choose the **Single** or **A/B** tab
2. **Upload an image** (click, drag or paste) or **enter a URL**
3. (Optional) Enter the screen's goal — it fills in automatically when you add an image
4. Click **Analyze** / **Compare**
5. Read the results → if needed, *Edit & re-analyze*, *Regenerate* a section, *Copy as Markdown* / *Download PDF*

## Files

| File | Role |
|------|------|
| `app.py` | Flask backend — Classic API endpoints, AI call gate and usage headers |
| `perspective.py` | PERSPECTIVE API (`/api/p`) |
| `ai_provider.py` | The only place that calls Gemini: limits, retries, error messages, usage |
| `prompts.py` | Classic system/user prompts, writing guide, UT design guide, research injection |
| `research_kb.py` | Research knowledge base and retrieval |
| `pw/` | PERSPECTIVE front end (vanilla ES modules) |
| `classic.html` | Classic single-file front end (vanilla HTML/CSS/JS) |
| `server_bg.sh` / `start.sh` / `stop_server.sh` | Start/stop scripts |
| `pension-*.md` | Pension UT and user research injected into analyses |
| `requirements.txt` | Python dependencies |

## Classic API endpoints

| Method · path | Description |
|---|---|
| `POST /api/analyze-single` | Single-screen analysis (form: `image` or `deus_url`, `screen_context`) |
| `POST /api/analyze-ab` | A/B comparison (form: `image_a/b` or `deus_url_a/b`, `label_a/b`, `screen_context`) |
| `POST /api/regenerate-section` | Regenerate a section (form: `section`=`redesign`\|`ut_plan`, `type`, images) |
| `POST /api/suggest-goal` | Suggest a one-line screen goal from an image |
| `POST /api/suggest-title` | Suggest a short title from an image (for A/B) |
| `POST /api/translate` | Translate a saved analysis into English |
| `GET /api/health` | Health check |

An analysis response contains `screen_summary`, `conversion_score`, `friction_points[]`, `delight_zones[]`,
`key_insights[]`, `predicted_user_reactions`, `redesign`, `ut_plan` and `_meta` (model, generated time).

## Good to know

- Results are **AI predictions**, not real user data. Validate them with the UT plan that comes with them.
- History is stored in the browser's `localStorage` (the oldest entries are cleared automatically when it fills up).
- Deploying: Vercel needs `GEMINI_API_KEY`. Mind the serverless request body limit (about 4.5 MB) and the function timeout. The research `.md` files are deployed with the app.
