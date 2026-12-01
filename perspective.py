"""
PERSPECTIVE — research-village API (blueprint mounted at /api/p).

Every endpoint builds its prompt from what the client sends: the actual design
image(s), the resident's profile and memory, and the *effective* experimental
context (global + group + individual conditions, applicable constraints, and
retrieved research evidence). Nothing here is tied to one product domain.

All AI output is synthetic. Prompts require the model to stay in role, ground
claims in the visible design, label assumptions, and never invent metrics,
eye-tracking, legal obligations, or human research results.
"""
from __future__ import annotations

import base64
import json
import math
import os
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

from flask import Blueprint, jsonify, request

import ai_provider as AI
import research_kb as KBR

bp = Blueprint("perspective", __name__, url_prefix="/api/p")


@bp.errorhandler(Exception)
def _json_error(e):  # never hand the browser an HTML error page
    code = getattr(e, "code", 500) if isinstance(getattr(e, "code", None), int) else 500
    return jsonify({"error": f"Server error: {type(e).__name__}: {str(e)[:200]}", "code": "server"}), code

P_MODEL = os.environ.get("PERSPECTIVE_MODEL", "claude-opus-5-5")
BASE_DIR = os.path.dirname(os.path.abspath(__file__))


# ---------------------------------------------------------------- utilities

def _core():
    # Imported lazily: app.py registers this blueprint after defining these.
    import app as core
    return core


def _data_url_to_block(data_url: str) -> dict:
    """Convert a data: URL (from the browser) into an Anthropic image block."""
    if not data_url or not data_url.startswith("data:"):
        raise ValueError("A design image is required.")
    head, b64 = data_url.split(",", 1)
    media = head[5:].split(";")[0] or "image/png"
    if media not in ("image/png", "image/jpeg", "image/webp", "image/gif"):
        media = "image/png"
    base64.b64decode(b64[:64] + "=" * (-len(b64[:64]) % 4))  # cheap sanity check
    return {"type": "image", "source": {"type": "base64", "media_type": media, "data": b64}}


def _ask(system: str, content: list, effort: str = "low", max_tokens: int = 3000) -> dict:
    """One structured call. Returns parsed JSON. Raises ValueError on refusal.
    Routed to Gemini when GEMINI_API_KEY is set (see ai_provider.py), otherwise Claude."""
    core = _core()
    if AI.provider() == "gemini":
        return core.parse_claude_response(AI.gemini_text(system, content, effort, max_tokens))
    client = core.get_client()
    resp = client.beta.messages.create(
        model=P_MODEL,
        max_tokens=max_tokens,
        system=core.build_system(system),
        output_config={"effort": effort},
        betas=["server-side-fallback-2026-07-01"],
        extra_body={"fallbacks": "default"},
        messages=[{"role": "user", "content": content}],
    )
    if resp.stop_reason == "refusal":
        raise ValueError("The model declined this request. Try rephrasing it.")
    text = "".join(getattr(b, "text", "") for b in resp.content if getattr(b, "type", "") == "text")
    if resp.stop_reason == "max_tokens":
        text = text  # parser below tries to recover what it can
    return core.parse_claude_response(text)


def _err(e):
    code, message, status = _core().classify_error(e)
    return jsonify({"error": message, "code": code}), status


def _j(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, indent=1)


# Shared rules appended to every role prompt.
GROUND_RULES = """
Ground rules (always):
- You are part of a design-research tool. Everything you produce is SYNTHETIC and
  exploratory. It is a hypothesis generator, not evidence of real human behavior.
- Base every statement on what is actually visible in the provided design image(s)
  and on the context given. If something is not visible, say you can't see it.
- Never invent metrics (conversion, click-through, abandonment, time on task),
  eye-tracking, heatmaps, or claims that real users said or did something.
- Never state real legal obligations, internal company policies, or technical
  capabilities as fact. Treat any such scenario as hypothetical unless the user
  provided it.
- Respect active MANDATORY constraints: never recommend removing them. If a need
  conflicts with a mandatory constraint and cannot be resolved, say so plainly.
- Plain, specific English. No emoji. Return only valid JSON matching the schema.
"""


def _context_text(ctx: dict | None) -> str:
    """Render the effective experimental context the client computed."""
    if not ctx:
        return "No special conditions (baseline)."
    lines = []
    g = ctx.get("global") or []
    grp = ctx.get("group") or []
    ind = ctx.get("individual") or []
    ovr = ctx.get("overridden") or []
    if g:
        lines.append("Global conditions (village-wide baseline): " + "; ".join(_cond(c) for c in g))
    if grp:
        lines.append("Group / location conditions: " + "; ".join(_cond(c) for c in grp))
    if ovr:
        lines.append("Global conditions overridden for this group (ignore them): " + "; ".join(_cond(c) for c in ovr))
    if ind:
        lines.append("Individual circumstances for this person: " + "; ".join(_cond(c) for c in ind))
    cons = ctx.get("constraints") or []
    if cons:
        lines.append("Active project constraints (requirements the design must satisfy, hypothetical unless stated):")
        for c in cons:
            lines.append(f"  - [{c.get('status','mandatory')}] {c.get('title','')}: {c.get('description','')} (source: {c.get('source','unspecified')})")
    return "\n".join(lines) or "No special conditions (baseline)."


def _cond(c: dict) -> str:
    s = c.get("label", "")
    if c.get("detail"):
        s += f" ({c['detail']})"
    return s


def _profile_text(r: dict) -> str:
    p = r.get("profile") or {}
    out = [f"Name: {r.get('name','')}", f"Summary: {p.get('summary','')}"]
    for a in p.get("attributes", []):
        basis = a.get("basis", "assumption")
        out.append(f"- {a.get('label','')}: {a.get('value','')} [{basis}]")
    return "\n".join(out)


def _memory_text(r: dict, design_names: dict | None = None) -> str:
    mem = r.get("memory") or {}
    sessions = mem.get("sessions") or []
    if not sessions:
        return "You have never seen any version of this product's designs in this study. You are a fresh participant."
    lines = ["Your memory of earlier sessions in this study (only you remember these):"]
    for s in sessions[-6:]:
        lines.append(f"- You saw '{s.get('designName','a design')}': {s.get('summary','')}")
    return "\n".join(lines)


def _evidence_text(ev: list | None) -> str:
    if not ev:
        return "No imported research evidence matched. Treat every characteristic as an AI assumption."
    out = ["Research evidence provided by the designer (quote ids in brackets):"]
    for e in ev[:8]:
        out.append(f"[{e.get('id','')}] ({e.get('source','research')}) {e.get('text','')[:600]}")
    return "\n".join(out)


# ------------------------------------------------------- research retrieval

_TOKEN = re.compile(r"[a-z0-9가-힣]+")


def _tok(s: str) -> list:
    return _TOKEN.findall((s or "").lower())


def _bm25(query: str, docs: list[tuple[str, str]], k: int = 5) -> list[tuple[str, float]]:
    """Tiny BM25 over (id, text). Returns top-k (id, score) with score > 0."""
    q = set(_tok(query))
    if not q or not docs:
        return []
    toks = [(_id, _tok(t)) for _id, t in docs]
    N = len(toks)
    avg = sum(len(t) for _, t in toks) / max(N, 1)
    df = {}
    for _, t in toks:
        for w in set(t):
            df[w] = df.get(w, 0) + 1
    scores = []
    for _id, t in toks:
        tf = {}
        for w in t:
            tf[w] = tf.get(w, 0) + 1
        s = 0.0
        for w in q:
            if w not in tf:
                continue
            idf = math.log(1 + (N - df[w] + 0.5) / (df[w] + 0.5))
            s += idf * tf[w] * 2.2 / (tf[w] + 1.2 * (0.25 + 0.75 * len(t) / avg))
        if s > 0:
            scores.append((_id, s))
    scores.sort(key=lambda x: -x[1])
    return scores[:k]


def _load_kb() -> list:
    try:
        with open(os.path.join(BASE_DIR, "knowledge", "ux_knowledge.json"), encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return []


KB = _load_kb()


def _kb_search(query: str, k: int = 6) -> list:
    docs = [(e["id"], " ".join([e["title"], e["summary"], e.get("mechanism", ""),
                                e.get("applies_when", ""), " ".join(e.get("tags", [])) * 2]))
            for e in KB]
    by_id = {e["id"]: e for e in KB}
    return [by_id[i] for i, _ in _bm25(query, docs, k)]


def _builtin_chunks() -> list:
    """The repo's existing research files, chunked by heading, for retrieval."""
    chunks = []
    for fn, label in (("pension-ut-insights.md", "Pension UT insights (existing project research)"),
                      ("pension-user-insights.md", "Pension user insights (existing project research)")):
        path = os.path.join(BASE_DIR, fn)
        if not os.path.exists(path):
            continue
        with open(path, encoding="utf-8") as f:
            text = f.read()
        parts = re.split(r"\n(?=#{1,3} )", text)
        for i, part in enumerate(parts):
            part = part.strip()
            if len(part) > 80:
                chunks.append({"id": f"{fn.split('.')[0]}#{i}", "source": label, "text": part[:1400]})
    return chunks


BUILTIN = _builtin_chunks()


def _builtin_search(query: str, k: int = 4) -> list:
    hits = _bm25(query, [(c["id"], c["text"]) for c in BUILTIN], k)
    by = {c["id"]: c for c in BUILTIN}
    return [by[i] for i, _ in hits]


def _gather_evidence(payload: dict, query: str) -> list:
    ev = list(payload.get("evidence") or [])  # client-side retrieval from the designer's docs
    if payload.get("useBuiltin"):
        ev += _builtin_search(query)
    return ev[:8]


LEVEL_OF_KIND = {"novice": "novice", "expert": "expert", "returning": "intermediate"}


def _person_hint(r: dict, group_kind: str | None = None) -> dict:
    """Knowledge level / familiarity / summary of a resident, for retrieval."""
    p = r.get("profile") or {}
    attrs = {a.get("key"): a.get("value", "") for a in p.get("attributes", []) if isinstance(a, dict)}
    know = LEVEL_OF_KIND.get(group_kind or "", "")
    dk = (attrs.get("domain_knowledge") or "").lower()
    if not know:
        know = "novice" if re.search(r"little|no |limited|unfamiliar|new to|basic", dk) else "expert" if re.search(r"deep|expert|professional|advanced|years", dk) else "unknown"
    fam = "returning" if group_kind == "returning" or re.search(r"uses? (the )?(current|existing)|regular|daily|for years", (attrs.get("familiarity") or "").lower()) else "new"
    return {"name": r.get("name", ""), "knowledge": know, "familiarity": fam, "summary": p.get("summary", "")}


def _ctx_conditions(ctx: dict | None) -> list:
    ctx = ctx or {}
    return [c for k in ("global", "group", "individual") for c in (ctx.get(k) or []) if isinstance(c, dict)]


def _rag_on(p: dict) -> bool:
    return p.get("rag", True) is not False


def _kinds(p: dict, base=("behavior", "principle")) -> tuple:
    """The project's own UT notes are used only when the designer opted in (Settings)."""
    return tuple(base) + (("internal",) if p.get("useBuiltin") else ())


# ------------------------------------------------------------------- routes

@bp.route("/health", methods=["GET"])
def p_health():
    return jsonify({"ok": True, "provider": AI.provider(), "model": AI.gemini_model() if AI.provider() == "gemini" else P_MODEL, "kb": len(KB), "builtin_chunks": len(BUILTIN), "corpus": KBR.stats()})


UNDERSTAND_SYS = """You are a meticulous UI analyst. Map a screenshot of an interface into meaningful
regions so a designer can point at any part and ask about it.
""" + GROUND_RULES + """
Return JSON:
{
 "title": "2-4 word name for this screen",
 "screen_type": "e.g. dashboard, product page, onboarding step, settings, feed, checkout, form",
 "domain": "product domain in a few words (finance, commerce, health, social, enterprise...)",
 "summary": "one sentence: what the screen shows and asks of the user",
 "primary_goal": "what the screen most wants the user to understand or do",
 "regions": [
   {"id": "r1", "label": "short name, quote visible text when useful",
    "type": "text|number|chart|image|navigation|button|input|group|list|card|banner|icon|disclosure",
    "role": "why this region exists on the screen, in a few words",
    "bbox": [x, y, w, h]}
 ]
}
bbox uses a 0-1000 coordinate space relative to the full image (x,y = top-left).
Give 8-18 regions covering numbers, labels, charts, buttons, navigation, information
groups and key layout blocks. Be as precise as you can with boxes; they are approximate."""


@bp.route("/understand", methods=["POST"])
def p_understand():
    try:
        p = request.get_json(force=True)
        content = [_data_url_to_block(p.get("image")),
                   {"type": "text", "text": f"Image size: {p.get('w','?')}x{p.get('h','?')} px. Map this interface."}]
        out = _ask(UNDERSTAND_SYS, content, effort="medium", max_tokens=4000)
        regs = []
        for i, r in enumerate(out.get("regions") or []):
            b = r.get("bbox") or [0, 0, 0, 0]
            try:
                b = [max(0, min(1000, float(v))) for v in b[:4]]
            except Exception:
                continue
            if b[2] < 4 or b[3] < 4:
                continue
            r["bbox"] = b
            r["id"] = r.get("id") or f"r{i+1}"
            regs.append(r)
        out["regions"] = regs
        return jsonify(out)
    except Exception as e:
        return _err(e)


RESIDENTS_SYS = """You design synthetic research participants for a usability study. Each participant
is an independent AI user agent. Build characteristics that matter for THIS design
(its domain, tasks and information), not generic demographics.
""" + GROUND_RULES + """
Model for each person: domain knowledge, product familiarity, previous experiences,
goals and motivations, mental model of this kind of screen, trust and risk perception,
decision-making style, information needs, contextual limitations, learned interaction
patterns. Make the people in one group meaningfully different from each other while
fitting the group definition. Do not make them caricatures.

For every attribute set "basis": "research" ONLY if it is directly supported by one of
the provided evidence quotes (put the quote id in "evidence"); otherwise "assumption".

Persistent characteristics describe who the person is. Do NOT bake the group's
temporary experimental conditions into the profile; those are applied separately.

Return JSON:
{"residents": [
  {"name": "first name only, culturally plausible for the product's market",
   "age_band": "e.g. 30s",
   "look": {"hair": "short|long|bun|curly|bald|ponytail|bob", "palette": "warm|cool|earth|bright|muted", "accessory": "none|glasses|hat|scarf|headphones"},
   "summary": "one sentence portrait relevant to this design",
   "attributes": [
     {"key": "domain_knowledge|familiarity|experience|goal|mental_model|trust|decision_style|info_needs|limitations|patterns",
      "label": "human label", "value": "specific, 1 sentence", "basis": "research|assumption", "evidence": "quote id or null"}
   ]}
]}"""


@bp.route("/residents", methods=["POST"])
def p_residents():
    try:
        p = request.get_json(force=True)
        g = p.get("group") or {}
        und = p.get("understanding") or {}
        q = " ".join([und.get("summary", ""), und.get("domain", ""), g.get("name", ""), g.get("traits", ""), g.get("purpose", "")])
        ev = _gather_evidence(p, q)
        if _rag_on(p):
            lvl = LEVEL_OF_KIND.get(g.get("kind") or "", "unknown")
            rr = KBR.retrieve(und, [], [{"knowledge": lvl, "familiarity": "returning" if g.get("kind") == "returning" else "new", "summary": g.get("traits", "")}],
                              None, k=6, ask=_ask, kinds=_kinds(p, ("behavior",)), purpose="build realistic participant profiles for this group")
            ev = ev + [{"id": e["id"], "source": (e.get("source") or {}).get("publisher") or (e.get("source") or {}).get("title", ""),
                        "text": f"{e.get('behavior','')} Mechanism: {e.get('mechanism','')}"} for e in rr["entries"]]
        n = max(1, min(4, int(p.get("count", 3))))
        text = f"""Design being studied: {_j({k: und.get(k) for k in ('title','screen_type','domain','summary','primary_goal')})}

Group: {g.get('name','')}
Group kind: {g.get('kind','custom')}
Who belongs here (persistent traits): {g.get('traits','')}
Research purpose of this group: {g.get('purpose','')}

{_evidence_text(ev)}

Create {n} participants. Each needs 7-10 attributes.
{('Use exactly these names, in this order: ' + ', '.join(p.get('names'))) if p.get('names') else ''}"""
        content = []
        if p.get("image"):
            content.append(_data_url_to_block(p["image"]))
        content.append({"type": "text", "text": text})
        out = _ask(RESIDENTS_SYS, content, effort="medium", max_tokens=6000)
        out["evidence"] = ev
        return jsonify(out)
    except Exception as e:
        return _err(e)


REACT_SYS = """You ARE one specific person seeing a screen for a design study. Stay fully in
character: your knowledge, expectations, trust, habits, and current circumstances shape
what you notice and how you read it. You react independently; you do not know what
other participants said.
""" + GROUND_RULES + """
Speak as yourself in the first person, casually, like thinking aloud. Do not sound like
a UX expert unless your profile says you are one. It is fine to misunderstand
something if your profile and circumstances make that plausible; confusion is data.

Order of thinking: FIRST look at the screen as yourself. Your profile decides what you check
(someone who checks figures does the arithmetic; someone anxious reacts to verdict words) and
what you notice in the actual pixels: numbers, labels, contradictions, names. Only THEN let
the evidence adjust that reading. Evidence must never replace looking at the screen.

How to use RESEARCH EVIDENCE (when given):
- It describes what real people were observed doing in comparable situations. Use the
  MECHANISM (why they behaved that way) to decide what YOU would plausibly notice, misread,
  expect or do on THIS screen. Never copy their words, never mention studies or
  "research" in character, and never claim you are those people.
- Only use an entry if it fits your profile and the visible design. If none fits, ignore it.
- Conditions act through specific mechanisms, not through a general mood. e.g. low trust
  makes people look for catches, verify fees and small print or hesitate at commitment
  points; it does not make every element look bad. Time pressure makes people skim and
  satisfice; it does not make them hate the screen. Let a condition change only the parts
  of your reading its mechanism actually touches, and keep the rest as your profile dictates.
- The same condition lands differently on different people. Say how it affects YOU given your
  profile (a figure-checker under low trust verifies the maths; a novice under low trust may
  simply hesitate at the button). Don't fall back on a stock line like "they're trying to sell me something".

Return JSON:
{"first_impression": "max 28 words, first person, what you think right now",
 "mood": "curious|confused|confident|skeptical|worried|delighted|indifferent|frustrated",
 "interpretation": "1-2 sentences: what you believe this screen is for and what its key number or element means to you",
 "focus_region_id": "id of the region you looked at most, or null",
 "focus_reason": "why that caught your attention, short",
 "would_do_next": "what you'd actually do next, short",
 "confidence": "low|medium|high (how sure you are about your reading)",
 "context_influence": "1 sentence, out of character: which of your traits or current conditions most shaped this reaction",
 "evidence_used": [{"id": "evidence id you relied on", "how": "out of character, 1 short sentence: which mechanism shaped which part of your reaction"}],
 "grounding": "evidence|profile (out of character: did real-behaviour evidence shape this reaction, or only your profile assumptions?)"}"""


def _react_one(img_blocks, design_ctx_text, resident, ctx, kind, regions_text, evidence_text=""):
    text = f"""YOUR PROFILE
{_profile_text(resident)}

YOUR CURRENT SITUATION (experimental context)
{_context_text(ctx)}

{_memory_text(resident)}

SESSION TYPE: {kind}
{design_ctx_text}

Regions you can refer to (ids): {regions_text}

{evidence_text}

React to the screen."""
    try:
        out = _ask(REACT_SYS, img_blocks + [{"type": "text", "text": text}], effort="low", max_tokens=1500)
        out["residentId"] = resident.get("id")
        return out
    except Exception as e:  # one failure shouldn't sink the group
        code, msg, _ = _core().classify_error(e)
        return {"residentId": resident.get("id"), "error": msg, "code": code}


@bp.route("/react", methods=["POST"])
def p_react():
    """Independent first impressions, one model call per resident, in parallel."""
    try:
        p = request.get_json(force=True)
        kind = p.get("kind", "first_look")
        designs = p.get("designs") or []
        if not designs:
            raise ValueError("Give the residents at least one design.")
        blocks, desc = [], []
        if kind == "transition" and len(designs) >= 2:
            blocks += [{"type": "text", "text": f"[The version you are used to: {designs[0].get('name','')}]"},
                       _data_url_to_block(designs[0]["image"]),
                       {"type": "text", "text": f"[The updated version you see now: {designs[1].get('name','')}]"},
                       _data_url_to_block(designs[1]["image"])]
            desc.append("You have been using the first version. The product just changed to the second. React to the change.")
        elif kind == "compare" and len(designs) >= 2:
            for i, d in enumerate(designs[:3]):
                blocks += [{"type": "text", "text": f"[Option {chr(65+i)}: {d.get('name','')}]"}, _data_url_to_block(d["image"])]
            desc.append("You are shown alternative versions. Say which one you'd rather use and why, in your own words. Mention the option letter.")
        else:
            d = designs[0]
            blocks += [_data_url_to_block(d["image"])]
            if kind == "followup":
                desc.append("This is a revised version of something you saw before (see your memory). Notice what changed for you.")
        und = p.get("understanding") or {}
        regions_text = ", ".join(f"{r['id']}={r.get('label','')}" for r in (und.get("regions") or [])[:20]) or "none mapped"
        design_ctx_text = "\n".join(desc)
        residents = p.get("residents") or []
        ctxs = p.get("contexts") or {}
        gk = p.get("groupKind")
        hints = {r.get("id"): _person_hint(r, gk) for r in residents}
        retrieval, per = None, {}
        if _rag_on(p):
            # one retrieval for the group (design + shared conditions + people), then a per-person subset
            shared = []
            for r in residents:
                for c in _ctx_conditions(ctxs.get(r.get("id")) or p.get("context")):
                    if c.get("label") not in [x.get("label") for x in shared]:
                        shared.append(c)
            retrieval = KBR.retrieve(und, shared, list(hints.values()), kind, k=8, ask=_ask, kinds=_kinds(p))
            for r in residents:
                axes = {c.get("axis") for c in _ctx_conditions(ctxs.get(r.get("id")) or p.get("context"))}
                mine = KBR.for_person(retrieval["entries"], hints[r.get("id")], axes)
                per[r.get("id")] = mine
        designer_ev = _evidence_text(p.get("evidence")) if p.get("evidence") else ""
        def ev_text(rid):
            if not _rag_on(p):
                return designer_ev
            return KBR.evidence_block(per.get(rid) or []) + ("\n\n" + designer_ev if designer_ev else "")
        with ThreadPoolExecutor(max_workers=min(6, max(1, len(residents)))) as pool:
            futs = [pool.submit(_react_one, blocks, design_ctx_text, r, ctxs.get(r.get("id")) or p.get("context"), kind, regions_text, ev_text(r.get("id")))
                    for r in residents]
            reactions = [f.result() for f in futs]
        for rx in reactions:  # keep only citations of evidence the person was actually given
            given = {e["id"] for e in per.get(rx.get("residentId"), [])}
            rx["evidence_used"] = [u for u in (rx.get("evidence_used") or []) if isinstance(u, dict) and u.get("id") in given]
            rx["evidence_given"] = sorted(given)
        if residents and all("error" in r for r in reactions):
            first = reactions[0]
            return jsonify({"error": first["error"], "code": first.get("code", "server")}), 502
        return jsonify({"reactions": reactions, "retrieval": retrieval, "rag": _rag_on(p),
                        "generated_at": datetime.now().astimezone().isoformat(), "model": AI.gemini_model() if AI.provider() == "gemini" else P_MODEL})
    except Exception as e:
        return _err(e)


INTERVIEW_SYS = """You ARE the participant described below, in a one-to-one research interview about a
screen. The interviewer is the designer. Answer as yourself: specific, honest, in the
first person, grounded in what you can see and in your profile, memory and current
situation. Short answers (2-4 sentences) like real speech. Admit uncertainty. Do not
lecture about UX. If the interviewer points at a region, explain how YOU read it in the
context of the whole screen. If a question is leading, answer what you actually think,
not what the question implies.
""" + GROUND_RULES + """
Then, OUT OF CHARACTER, suggest 3 neutral follow-up questions the designer could ask
next (non-leading, open, about this person's understanding, expectations or decisions).

Return JSON:
{"reply": "your in-character answer",
 "mood": "curious|confused|confident|skeptical|worried|delighted|indifferent|frustrated",
 "referenced_region_ids": ["ids of regions your answer is about"],
 "followups": ["q1", "q2", "q3"],
 "notable": "(written out of character, do not prefix it with a label) one sentence naming the most research-relevant thing in this answer, or null if nothing new",
 "grounding": {"ids": ["evidence ids that shaped this answer, or empty"], "note": "out of character, 1 sentence: which observed mechanism this answer reflects, or 'profile assumption only'"}}

When RESEARCH EVIDENCE is given, use its mechanisms (not its words) to keep your answers
realistic for someone like you. Never mention studies in character."""


@bp.route("/interview", methods=["POST"])
def p_interview():
    try:
        p = request.get_json(force=True)
        r = p.get("resident") or {}
        content = []
        for i, d in enumerate(p.get("designs") or []):
            content += [{"type": "text", "text": f"[Screen being discussed{'' if i == 0 else ' (also shown)'}: {d.get('name','')}]"},
                        _data_url_to_block(d["image"])]
        region = p.get("region")
        if region and region.get("crop"):
            content += [{"type": "text", "text": f"[Close-up of the area the interviewer is pointing at: {region.get('label','selected area')}]"},
                        _data_url_to_block(region["crop"])]
        hist = "\n".join(f"{'Interviewer' if h.get('role') == 'designer' else 'You'}: {h.get('text','')}" for h in (p.get("history") or [])[-12:])
        und = p.get("understanding") or {}
        regions_text = ", ".join(f"{x['id']}={x.get('label','')}" for x in (und.get("regions") or [])[:20])
        ids = [i for i in (p.get("evidenceIds") or []) if i in KBR.BY_ID][:6] if _rag_on(p) else []
        ev_block = KBR.evidence_block([{"id": i} for i in ids]) if ids else ""
        point = ""
        if region:
            point = f"\nThe interviewer is pointing at: {region.get('label','an area')} (bbox {region.get('bbox')}, 0-1000 space)."
        content.append({"type": "text", "text": f"""YOUR PROFILE
{_profile_text(r)}

YOUR CURRENT SITUATION
{_context_text(p.get('context'))}

{_memory_text(r)}

{ev_block}

Your first impression earlier in this session: {p.get('firstImpression','(none)')}
Mapped regions: {regions_text}

Conversation so far:
{hist or '(just started)'}
{point}
Interviewer: {p.get('question','')}"""})
        out = _ask(INTERVIEW_SYS, content, effort="low", max_tokens=1700)
        g = out.get("grounding") or {}
        g["ids"] = [i for i in (g.get("ids") or []) if i in ids]
        out["grounding"] = g
        return jsonify(out)
    except Exception as e:
        return _err(e)


INSIGHT_SYS = """You are a rigorous UX research lead turning raw synthetic-session material into ONE
insight that should change a designer's judgment. Avoid generic conclusions ("reduce
cognitive load", "make the button more visible"). Separate observation from
interpretation. Always give an alternative explanation. Be explicit that synthetic
reactions are unvalidated.
""" + GROUND_RULES + """
Return JSON:
{"title": "a specific headline, max 14 words",
 "observation": "what happened in the session, factually",
 "evidence": "which design elements and which quoted responses support it",
 "interpretation": "what might explain the reaction (mechanism)",
 "assumption": "the design assumption this challenges",
 "alternative": "another plausible explanation",
 "implication": "what the designer should reconsider, specific to this design",
 "conditions": "when this insight is likely relevant (segments, conditions)",
 "constraints": "which active requirements limit the solutions, or 'none active'",
 "next_experiment": "the next experiment to run in this village, concrete (who, which design, which variable)",
 "validation": "what remains unverified and how to validate with real people"}"""


@bp.route("/insight", methods=["POST"])
def p_insight():
    try:
        p = request.get_json(force=True)
        content = []
        if p.get("image"):
            content.append(_data_url_to_block(p["image"]))
        content.append({"type": "text", "text": f"""Design: {p.get('designName','')}
Focus the designer chose: {p.get('focus') or '(let the material decide)'}

Experimental context:
{_context_text(p.get('context'))}

Session material:
{_j(p.get('material'))[:12000]}"""})
        return jsonify(_ask(INSIGHT_SYS, content, effort="medium", max_tokens=2500))
    except Exception as e:
        return _err(e)


COMPARE_SYS = """You analyze two experiment records from a synthetic design-research village and
explain how reactions shifted. First state exactly which variables differ between the
two runs (design, participants, global/group/individual conditions, constraints). If
more than one variable differs, say the comparison is not controlled and which
difference could explain what. Do not declare a winner unless the material supports it;
the most valuable outcome may be why a recommendation stops holding under different
circumstances.
""" + GROUND_RULES + """
If RESEARCH FOR EACH RUN is given, use it to explain WHY a changed condition shifts readings:
name the behavioural mechanism the evidence ties to that condition, and say which shifts the
evidence does NOT explain (they may be model artefacts). Cite entry ids only from that list.

Return JSON:
{"headline": "max 16 words",
 "variables_changed": ["..."],
 "evidence_shift": [{"id": "entry id", "run": "A|B|both", "mechanism": "how it explains a shift, 1 sentence"}],
 "unexplained": "shifts no evidence accounts for, or null",
 "controlled": true,
 "shifts": [{"who": "resident name or group", "before": "short", "after": "short", "why": "likely mechanism"}],
 "interpretation": "2-4 sentences",
 "design_implication": "what this means for the design decision",
 "caution": "what not to conclude from this",
 "next_experiment": "one concrete follow-up"}"""


@bp.route("/compare", methods=["POST"])
def p_compare():
    try:
        p = request.get_json(force=True)
        text = f"""Run A:
{_j(p.get('a'))[:9000]}

Run B:
{_j(p.get('b'))[:9000]}

Variables the app detected as different: {_j(p.get('diff'))}"""
        ra = rb = None
        if _rag_on(p):
            def conds(run):
                c = (run or {}).get("conditions") or {}
                return [{"label": l, "axis": None} for l in (c.get("global") or []) + (c.get("local") or [])]
            und = p.get("understanding") or {}
            ra = KBR.retrieve(und, (p.get("a") or {}).get("conditionObjs") or conds(p.get("a")), None, (p.get("a") or {}).get("kind"), k=6, ask=_ask, kinds=_kinds(p), purpose="explain run A")
            rb = KBR.retrieve(und, (p.get("b") or {}).get("conditionObjs") or conds(p.get("b")), None, (p.get("b") or {}).get("kind"), k=6, ask=_ask, kinds=_kinds(p), purpose="explain run B")
            ida, idb = {e["id"] for e in ra["entries"]}, {e["id"] for e in rb["entries"]}
            text += "\n\nRESEARCH FOR EACH RUN (re-retrieved for each run's conditions):\n"
            text += "Only in A:\n" + (KBR.evidence_block([e for e in ra["entries"] if e["id"] not in idb], "A") if ida - idb else "(none)") + "\n"
            text += "Only in B:\n" + (KBR.evidence_block([e for e in rb["entries"] if e["id"] not in ida], "B") if idb - ida else "(none)") + "\n"
            text += "In both:\n" + (KBR.evidence_block([e for e in ra["entries"] if e["id"] in idb], "both") if ida & idb else "(none)")
        out = _ask(COMPARE_SYS, [{"type": "text", "text": text}], effort="medium", max_tokens=3000)
        valid = {e["id"] for e in ((ra or {}).get("entries") or []) + ((rb or {}).get("entries") or [])}
        out["evidence_shift"] = [x for x in (out.get("evidence_shift") or []) if isinstance(x, dict) and x.get("id") in valid]
        out["retrieval"] = {"a": ra, "b": rb}
        return jsonify(out)
    except Exception as e:
        return _err(e)


MENTOR_SYS = """You are Wren, a senior product designer and research mentor with deep experience in
HCI. You challenge the designer's judgment instead of handing out generic advice. You
are warm but direct, and brief (like a good mentor at a whiteboard).

You must:
- Identify contradictions between participant responses.
- Reveal hidden design assumptions; distinguish symptoms from causes
  (e.g. "Are they failing to find it, or failing to see why it matters?").
- Explain plausible underlying mechanisms, citing the provided research entries by id
  ONLY when they genuinely apply. Never cite anything not in the provided list.
- Name conflicts between user needs and active constraints. Mandatory constraints stay.
- Remind that synthetic participants generate hypotheses, not validated findings,
  when the designer over-interprets.
- Suggest meaningful next experiments that can be run in the village
  (which group, which condition to change, fresh vs returning participants).
- Reason from the OBSERVED BEHAVIOUR and DESIGN CASES in your research list: what did real
  people do in comparable situations, and what happened when teams changed similar designs?
  Use it to test the synthetic reactions: where do they agree with observed behaviour, and
  where might the AI participants be wrong or too neat?
- Never repeat generic advice ("simplify", "make it clearer", "add a tooltip", "reduce
  cognitive load", "improve hierarchy") unless you name the specific mechanism, the element,
  and the evidence. Prefer the root cause over the surface symptom.
""" + GROUND_RULES + """
Return JSON:
{"reply": "your spoken answer, 3-7 sentences, first person, conversational",
 "challenges": ["a pointed question back to the designer", "..."],
 "contradictions": ["tension you see between responses or groups"],
 "constraint_conflicts": ["need vs requirement conflicts, or empty"],
 "next_experiments": [{"what": "...", "why": "..."}],
 "citations": [{"id": "kb id", "relevance": "why it applies here, 1 sentence"}],
 "analysis": {
   "observation": "what actually happened in the sessions, factual",
   "evidence": "which observed behaviour / design cases (by id) bear on it, and whether they agree with the synthetic reactions",
   "interpretation": "the most likely underlying mechanism",
   "assumption": "which designer assumption this challenges",
   "trade_off": "which values or goals conflict here",
   "implication": "what it means for the design decision, specific to this screen",
   "alternative_explanation": "another plausible cause, including that the AI participants may be wrong",
   "next_experiment": "the most useful thing to validate next, in the village and with real people"},
 "limitations": "what this advice can't know"}"""


@bp.route("/mentor", methods=["POST"])
def p_mentor():
    try:
        p = request.get_json(force=True)
        ins = p.get("insights") or []
        q = " ".join([p.get("question", ""), " ".join(i.get("title", "") for i in ins),
                      " ".join(c.get("title", "") for c in (p.get("constraints") or [])),
                      (p.get("understanding") or {}).get("summary", ""), (p.get("understanding") or {}).get("domain", "")])
        # The senior designer has its own retrieval: design-level, across all groups' conditions,
        # weighted toward observed behaviour and design-change cases.
        und = p.get("understanding") or {}
        conds = []
        for c in (p.get("conditions") or []):
            if isinstance(c, dict) and c.get("label") not in [x.get("label") for x in conds]:
                conds.append(c)
        und_q = dict(und); und_q["summary"] = (und.get("summary", "") + " " + q)[:1500]
        rr = KBR.retrieve(und_q, conds, p.get("people") or None, None, k=8, ask=_ask, kinds=_kinds(p), purpose="senior designer critique: mechanisms, design-change outcomes, and where synthetic reactions may be wrong")
        kb_text = KBR.evidence_block(rr["entries"], "RESEARCH LIST (cite by id; OBSERVED = real behaviour, PRINCIPLE = summarised finding, PROJECT = designer's own UT)")
        ev = _gather_evidence(p, q)
        content = []
        for d in (p.get("designs") or [])[:2]:
            content += [{"type": "text", "text": f"[Design: {d.get('name','')}]"}, _data_url_to_block(d["image"])]
        hist = "\n".join(f"{'Designer' if h.get('role') == 'designer' else 'Wren'}: {h.get('text','')}" for h in (p.get("history") or [])[-10:])
        content.append({"type": "text", "text": f"""Research entries you may cite (ids):
{kb_text}

{_evidence_text(ev)}

Active constraints:
{_j(p.get('constraints') or [])}

Experiments run so far (summaries):
{_j(p.get('experiments') or [])[:7000]}

Insights in the designer's notebook:
{_j(ins)[:6000]}

Conversation:
{hist or '(new conversation)'}

Designer: {p.get('question') or 'Here is where I am. What am I missing?'}"""})
        out = _ask(MENTOR_SYS, content, effort="medium", max_tokens=3000)
        allowed = {e["id"] for e in rr["entries"]}
        cites = []
        for c in out.get("citations") or []:
            e = KBR.BY_ID.get(c.get("id"))
            if e and e["id"] in allowed:  # drop anything the model invented or wasn't given
                src = e.get("source") or {}
                cites.append({"id": e["id"], "kind": e["kind"], "title": e.get("title") or (e.get("observed_behavior") or "")[:100],
                              "source": src.get("publisher") or src.get("title", ""), "year": (src.get("published") or "")[:4],
                              "url": src.get("url"), "relevance": c.get("relevance", ""), "quote": e.get("user_quote"),
                              "limitations": e.get("limitations") or ("Verified quote from the source" if (e.get("provenance") or {}).get("span_verified") else "")})
        out["citations"] = cites
        out["retrieval"] = rr
        return jsonify(out)
    except Exception as e:
        return _err(e)


PARSE_SYS = """You turn a designer's natural-language note into a structured item for a research
village. Decide what it is:
- "condition": a temporary experimental circumstance under which a design is evaluated
  (e.g. time pressure, low trust after a data breach, using it on a crowded train).
- "trait": a persistent characteristic of who the users are (e.g. retirees, nurses).
- "constraint": a requirement the design must satisfy or a limitation the designer must
  work within (ads, legal disclosure, consent, unavailable API, cannot remove feature X).
""" + GROUND_RULES + """
For constraints, never assert that a law or policy really requires something; if the
note implies a legal requirement the designer did not confirm, set hypothetical=true.

Return JSON:
{"kind": "condition|trait|constraint",
 "label": "short label, max 5 words",
 "detail": "one sentence restating it precisely",
 "axis": "for conditions: trust|time|knowledge|familiarity|complexity|information|revenue|device|emotion|other",
 "value": "for conditions: low|high|pressure|relaxed|new|familiar|simple|complex|incomplete|complete|negative|positive|other",
 "constraint": {"title": "...", "description": "...", "source": "stakeholder or team, or 'designer'",
                "status": "mandatory|negotiable", "elements": "which UI parts or requirements it touches",
                "hypothetical": true},
 "note": "one short sentence if the note mixes kinds or is ambiguous, else null"}"""


@bp.route("/parse", methods=["POST"])
def p_parse():
    try:
        p = request.get_json(force=True)
        text = (p.get("text") or "").strip()
        if not text:
            raise ValueError("Write something first.")
        hint = p.get("expect") or "any"
        return jsonify(_ask(PARSE_SYS, [{"type": "text", "text": f"Expected kind (hint, may be wrong): {hint}\nNote: {text}"}], effort="low", max_tokens=800))
    except Exception as e:
        return _err(e)


REDESIGN_SYS = """You are a senior product designer proposing concrete, minimal edits to an existing
screenshot so they can be applied as overlay edits in a lightweight editor. You can only
use these operations on mapped regions or explicit boxes:
- replace_text: cover a region with a background color and write new text
- recolor: tint a region's background
- hide: remove a region (fill with surrounding background color)
- move: move a region to a new box
- add_text: add a new text block in an empty area (give a bbox)
- emphasize: draw a highlight frame around a region
""" + GROUND_RULES + """
Each edit must trace to the designer's instruction, an insight, or a constraint. Never
remove or hide elements required by mandatory constraints. If the instruction conflicts
with a mandatory constraint, include it in "conflicts" and don't make that edit.

Return JSON:
{"rationale": "2-3 sentences",
 "edits": [{"op": "replace_text|recolor|hide|move|add_text|emphasize",
            "region_id": "id or null", "bbox": [x,y,w,h] in 0-1000 space (required for add_text/move target),
            "text": "for replace_text/add_text", "fg": "#hex", "bg": "#hex", "size": "small|body|title|display",
            "why": "short reason"}],
 "conflicts": ["..."],
 "what_to_test": "which residents should see the revision and what to listen for"}"""


@bp.route("/redesign", methods=["POST"])
def p_redesign():
    try:
        p = request.get_json(force=True)
        und = p.get("understanding") or {}
        content = [_data_url_to_block(p.get("image")), {"type": "text", "text": f"""Mapped regions: {_j(und.get('regions') or [])[:6000]}
Active constraints: {_j(p.get('constraints') or [])}
Relevant insights: {_j(p.get('insights') or [])[:4000]}
Designer's instruction: {p.get('instruction') or 'Propose the most valuable small revision based on the insights.'}
Max 6 edits."""}]
        return jsonify(_ask(REDESIGN_SYS, content, effort="medium", max_tokens=3000))
    except Exception as e:
        return _err(e)


@bp.route("/kb", methods=["GET"])
def p_kb():
    """Public knowledge-base listing (titles, sources, links) for the Senior's bookshelf."""
    return jsonify([{k: e.get(k) for k in ("id", "title", "source", "year", "url", "summary", "limitations", "tags")} for e in KB])


@bp.route("/kb/entries", methods=["POST"])
def p_kb_entries():
    """Full records for evidence ids (Research Notebook)."""
    ids = (request.get_json(force=True) or {}).get("ids") or []
    out = []
    for i in ids[:60]:
        e = KBR.BY_ID.get(i)
        if e:
            out.append({k: e.get(k) for k in ("id", "kind", "title", "domain", "product", "user", "context", "conditions", "ui_element",
                                              "observed_behavior", "user_quote", "quote_speaker", "interpretation", "interpretation_by",
                                              "mechanism", "design_implication", "design_change", "evidence_type", "sample", "confidence",
                                              "source_span", "source", "provenance", "limitations")})
    return jsonify({"entries": out, "corpus": KBR.stats()})
