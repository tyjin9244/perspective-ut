"""
Research knowledge base + retrieval for PERSPECTIVE.

Three kinds of entries, kept apart because they carry different weight:
  behavior   knowledge/cases.json      Observed behaviour extracted from licensed public
                                       sources; every source_span (and quote) verified
                                       verbatim against the stored source text.
  principle  knowledge/ux_knowledge.json  Well-known research findings summarised with a
                                       citation. Written from model knowledge in v1 and
                                       NOT re-verified by the pipeline; labelled as such.
  internal   pension-*.md               The project's own UT notes. Used only if the
                                       owner allows it (PERSPECTIVE_INTERNAL_RESEARCH != "0").

Retrieval is hybrid:
  1. Query built from the design (screen type, domain, regions), the experiment's
     conditions and the person's profile.
  2. Candidates = BM25 lexical top-N  ∪  metadata top-N (condition axes, UI type, domain,
     knowledge level, familiarity), so a case can be found even with no word overlap.
  3. Semantic rerank: one Claude call judges each candidate's relevance to THIS screen and
     THIS situation, gives the reason it applies, and drops weak matches. Nothing below
     "relevant" is passed to the agents — no forcing research onto a design.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import re
import threading

BASE = os.path.dirname(os.path.abspath(__file__))
_TOKEN = re.compile(r"[a-z0-9가-힣]+")
_STOP = set("the a an and or of to in on for with is are was were be been it its this that they them their "
            "we our you your as at by from but not no so if than then there these those he she his her i me my "
            "has have had do did does can could would should will just very more most also about into over".split())


def _tok(s):
    return [w for w in _TOKEN.findall((s or "").lower()) if w not in _STOP and len(w) > 1]


def _load_json(rel):
    try:
        with open(os.path.join(BASE, rel), encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return []


# ------------------------------------------------------------------ corpus

def _principles():
    out = []
    for e in _load_json("knowledge/ux_knowledge.json"):
        out.append({"id": e["id"], "kind": "principle", "title": e["title"], "domain": "general",
                    "mechanism": e.get("mechanism", ""), "observed_behavior": e.get("summary", ""),
                    "design_implication": e.get("applies_when", ""), "limitations": e.get("limitations", ""),
                    "conditions": [], "tags": e.get("tags", []), "confidence": "medium",
                    "source": {"title": e.get("source", ""), "url": e.get("url"), "published": str(e.get("year", "")),
                               "license": "citation only (summary written by the model; not re-verified)"},
                    "provenance": {"span_verified": False, "note": "v1 entry summarised from model knowledge"}})
    return out


def _internal():
    if os.environ.get("PERSPECTIVE_INTERNAL_RESEARCH", "1") == "0":
        return []
    out = []
    for fn, label in (("pension-ut-insights.md", "Pension UT insights (project's own research)"),
                      ("pension-user-insights.md", "Pension user insights (project's own research)")):
        path = os.path.join(BASE, fn)
        if not os.path.exists(path):
            continue
        text = open(path, encoding="utf-8").read()
        for i, part in enumerate(re.split(r"\n(?=#{2,3} )", text)):
            part = part.strip()
            if len(part) < 120:
                continue
            title = part.splitlines()[0].lstrip("# ").strip()
            out.append({"id": f"internal-{fn.split('.')[0]}-{i}", "kind": "internal", "title": title,
                        "domain": "finance", "observed_behavior": part[:1200], "mechanism": "", "design_implication": "",
                        "conditions": [{"axis": "knowledge", "value": "low"}] if re.search(r"novice|beginner|first[- ]time|knowledge|unfamiliar|초보|모르", part) else [],
                        "user": {"knowledge": "mixed"}, "confidence": "medium",
                        "source": {"title": label, "url": None, "license": "internal — owner-provided project research; confirm sharing permission before publishing"},
                        "provenance": {"span_verified": None, "note": "designer's own UT notes, used as-is"}})
    return out


def load_corpus():
    cases = _load_json("knowledge/cases.json")
    return cases + _principles() + _internal()


CORPUS = load_corpus()
BY_ID = {e["id"]: e for e in CORPUS}


def _doc_text(e):
    u = e.get("user") or {}
    parts = [e.get("title", ""), e.get("product", ""), e.get("domain", ""), e.get("context", ""),
             e.get("ui_element", ""), e.get("ui_type", ""), e.get("observed_behavior", ""), e.get("user_quote") or "",
             e.get("interpretation", ""), e.get("mechanism", "") * 2 if e.get("mechanism") else "",
             e.get("design_implication", ""), u.get("description", ""), u.get("goal", ""),
             " ".join(f"{c.get('axis')} {c.get('value')} {c.get('note','')}" for c in e.get("conditions") or []),
             " ".join(e.get("tags", []))]
    return " ".join(p for p in parts if p)


class _BM25:
    def __init__(self, docs):
        self.ids = [i for i, _ in docs]
        self.toks = [_tok(t) for _, t in docs]
        self.N = len(self.toks)
        self.avg = sum(len(t) for t in self.toks) / max(self.N, 1)
        self.df = {}
        for t in self.toks:
            for w in set(t):
                self.df[w] = self.df.get(w, 0) + 1
        self.tf = [{} for _ in self.toks]
        for tf, t in zip(self.tf, self.toks):
            for w in t:
                tf[w] = tf.get(w, 0) + 1

    def scores(self, query):
        q = set(_tok(query))
        out = {}
        for i, (tf, t) in enumerate(zip(self.tf, self.toks)):
            s = 0.0
            for w in q:
                if w in tf:
                    idf = math.log(1 + (self.N - self.df[w] + 0.5) / (self.df[w] + 0.5))
                    s += idf * tf[w] * 2.2 / (tf[w] + 1.2 * (0.25 + 0.75 * len(t) / self.avg))
            if s > 0:
                out[self.ids[i]] = s
        return out


_INDEX = _BM25([(e["id"], _doc_text(e)) for e in CORPUS])

# ----------------------------------------------------------- query facets

# Map the app's condition presets (axis/value) and screen words to KB vocabulary.
AXIS_WORDS = {"trust": "trust distrust suspicious scam credible believe", "time": "time pressure hurry quick rushed",
              "knowledge": "understand jargon terms unfamiliar knowledge expert novice", "familiarity": "familiar returning previous version change habit new",
              "complexity": "options choices compare complex many", "information": "missing information unclear incomplete",
              "revenue": "promotion upsell advert banner sales", "device": "mobile phone small screen one hand",
              "emotion": "anxious worried frustrated bad experience stress", "stakes": "money decision risk important",
              "accessibility": "accessibility screen reader impairment older"}
UI_WORDS = {"number": "number/figure", "figure": "number/figure", "balance": "number/figure", "amount": "number/figure",
            "chart": "table/chart", "graph": "table/chart", "table": "table/chart", "button": "call to action", "cta": "call to action",
            "banner": "banner/promotion", "promo": "banner/promotion", "form": "form", "input": "form", "field": "form",
            "navigation": "navigation", "menu": "navigation", "tab": "navigation", "onboarding": "onboarding", "price": "pricing/fees",
            "fee": "pricing/fees", "checkout": "payment/checkout", "payment": "payment/checkout", "dashboard": "dashboard",
            "feed": "feed/recommendation", "search": "search", "login": "identity/login", "error": "error/validation",
            "consent": "consent/permission", "cookie": "consent/permission", "notification": "notification", "progress": "status/progress",
            "settings": "settings", "label": "label/copy", "text": "label/copy"}
DOMAIN_WORDS = {"finance": "finance bank pension saving money tax invest loan payment", "commerce": "shop product cart checkout price buy",
                "social": "social feed post friend follow share", "work software": "staff tool caseworker enterprise workflow admin",
                "data dashboard": "dashboard data statistics chart report", "public service": "government service apply claim benefit form"}


def _norm_level(v):
    v = (v or "").lower()
    if v in ("novice", "low", "beginner", "first-time", "new"):
        return "novice"
    if v in ("expert", "high", "advanced"):
        return "expert"
    if v in ("intermediate", "returning", "familiar", "mixed"):
        return "intermediate"
    return "unknown"


def facets_from(design=None, conditions=None, people=None, kind=None):
    """design = understanding dict; conditions = list of {axis,value,label}; people = list of profile hints."""
    design = design or {}
    conds = [c for c in (conditions or []) if c]
    words = " ".join([design.get("title", ""), design.get("screen_type", ""), design.get("domain", ""),
                      design.get("summary", ""), design.get("primary_goal", ""),
                      " ".join(r.get("label", "") + " " + r.get("type", "") for r in (design.get("regions") or [])[:18])]).lower()
    ui = {t for w, t in UI_WORDS.items() if re.search(r"\b" + w, words)}
    dom = {d for d, ws in DOMAIN_WORDS.items() if any(re.search(r"\b" + w, words) for w in ws.split())}
    axes = {(c.get("axis") or "other"): (c.get("value") or "") for c in conds if c.get("axis")}
    levels = {_norm_level(p.get("knowledge")) for p in (people or []) if p} - {"unknown"}
    fam = {"returning" if kind == "transition" else (p.get("familiarity") or "") for p in (people or []) if p} - {""}
    if kind == "transition":
        fam.add("returning"); axes.setdefault("familiarity", "familiar")
    query = " ".join([words, " ".join(f"{c.get('label','')} {c.get('detail','')} {AXIS_WORDS.get(c.get('axis'),'')}" for c in conds),
                      " ".join(DOMAIN_WORDS[d] for d in dom), " ".join(p.get("summary", "") for p in (people or []) if p)])
    return {"query": query, "ui": ui, "domains": dom, "axes": axes, "levels": levels, "familiarity": fam}


def _meta_score(e, f):
    s = 0.0
    eaxes = {(c.get("axis"), (c.get("value") or "").lower()) for c in e.get("conditions") or []}
    for ax, val in f["axes"].items():
        if any(a == ax for a, _ in eaxes):
            s += 1.2
            if any(a == ax and (val or "").lower()[:4] in v for a, v in eaxes):
                s += 0.6
    if e.get("ui_type") in f["ui"]:
        s += 1.0
    if e.get("domain") in f["domains"]:
        s += 0.8
    u = e.get("user") or {}
    if _norm_level(u.get("knowledge")) in f["levels"]:
        s += 0.6
    if u.get("familiarity") in f["familiarity"]:
        s += 0.6
    if e.get("kind") == "behavior":
        s += 0.3  # prefer observed behaviour over principles at equal fit
    s += {"high": 0.3, "medium": 0.1}.get(e.get("confidence"), 0)
    return s


def candidates(f, n=28, kinds=("behavior", "principle", "internal")):
    lex = _INDEX.scores(f["query"])
    top = max(lex.values()) if lex else 1.0
    scored = []
    for e in CORPUS:
        if e.get("kind") not in kinds:
            continue
        l = lex.get(e["id"], 0) / top
        m = _meta_score(e, f)
        scored.append((e["id"], 2.0 * l + m, l, m))
    by_lex = sorted(scored, key=lambda x: -x[2])[: n // 2]
    by_meta = sorted(scored, key=lambda x: -x[3])[: n // 2]
    by_all = sorted(scored, key=lambda x: -x[1])
    seen, out = set(), []
    for row in by_lex + by_meta + by_all:
        if row[0] not in seen:
            seen.add(row[0]); out.append(row)
        if len(out) >= n:
            break
    return [{"id": i, "score": round(s, 3), "lexical": round(l, 3), "meta": round(m, 3)} for i, s, l, m in out]


def compact(e, n=260):
    """Short text for prompts."""
    u = e.get("user") or {}
    conds = ", ".join(f"{c.get('axis')}={c.get('value')}" for c in e.get("conditions") or [])
    if e["kind"] == "behavior":
        q = f' Quote: "{e["user_quote"]}"' if e.get("user_quote") else ""
        return (f"[{e['id']}] OBSERVED ({e.get('evidence_type','')}, {e.get('domain','')}; {e.get('source',{}).get('publisher','')}) "
                f"User: {u.get('description','')[:90]} ({u.get('knowledge','?')}, {u.get('familiarity','?')}). "
                f"Context: {e.get('context','')[:120]} Conditions: {conds or 'none stated'}. UI: {e.get('ui_element','')[:80]}. "
                f"Behaviour: {e.get('observed_behavior','')[:n]}{q} Mechanism: {e.get('mechanism','')[:200]}")
    if e["kind"] == "principle":
        return (f"[{e['id']}] PRINCIPLE ({e['source'].get('title','')}, {e['source'].get('published','')}) {e['title']}: "
                f"{e.get('observed_behavior','')[:n]} Mechanism: {e.get('mechanism','')[:200]} Limits: {e.get('limitations','')[:150]}")
    return f"[{e['id']}] PROJECT RESEARCH ({e['source']['title']}) {e['title']}: {e.get('observed_behavior','')[:n * 2]}"


RERANK_SYS = """You are a research librarian for a design-research tool. Given a screen, the experiment's
conditions, the people involved, and candidate research entries, judge which entries genuinely help
predict or explain how THESE people would read THIS screen under THESE conditions.

Be strict. An entry is relevant only if its behavioural mechanism plausibly transfers: similar
user knowledge or situation, a similar UI element or decision, or a condition that acts through the
same mechanism. Same domain alone is not enough. Do not force entries to fit; returning few or none
is a good answer.

Return ONLY JSON:
{"selected": [{"id": "...", "relevance": 3|2, "applies_because": "one sentence linking the mechanism to this screen/condition",
  "for": "everyone | novice | intermediate | expert | returning | condition:<axis>",
  "caution": "how this case differs from the current situation, short"}],
 "not_covered": "what about this screen/condition the evidence does NOT cover, one sentence"}
relevance 3 = directly analogous; 2 = same mechanism, different surface. Omit anything weaker."""

_CACHE, _LOCK = {}, threading.Lock()


def retrieve(design=None, conditions=None, people=None, kind=None, k=8, ask=None, kinds=("behavior", "principle", "internal"), purpose="participants"):
    """Hybrid retrieval with semantic rerank. `ask` is perspective._ask (injected to avoid import cycles).
    Returns {"entries": [...with applies_because...], "trace": {...}}."""
    f = facets_from(design, conditions, people, kind)
    cands = candidates(f, kinds=kinds)
    key = hashlib.sha1(json.dumps([f["query"][:2000], sorted(f["axes"].items()), sorted(f["levels"]), sorted(f["familiarity"]), purpose, list(kinds)], ensure_ascii=False).encode()).hexdigest()
    with _LOCK:
        if key in _CACHE:
            return _CACHE[key]
    trace = {"query_facets": {"ui_types": sorted(f["ui"]), "domains": sorted(f["domains"]), "conditions": f["axes"],
                              "knowledge_levels": sorted(f["levels"]), "familiarity": sorted(f["familiarity"])},
             "candidates": len(cands), "corpus_size": len(CORPUS), "method": "bm25+metadata → gemini rerank (if enabled)"}
    selected, not_covered = [], None
    if ask and cands:
        design = design or {}
        situ = "\n".join([
            f"SCREEN: {design.get('title','')} — {design.get('screen_type','')} in {design.get('domain','')}. {design.get('summary','')}",
            f"Key elements: " + "; ".join(r.get("label", "") for r in (design.get("regions") or [])[:14]),
            f"EXPERIMENT: {kind or 'first look'}; purpose: {purpose}",
            "CONDITIONS: " + ("; ".join(f"{c.get('label','')} ({c.get('axis')}={c.get('value')})" for c in conditions or []) or "none"),
            "PEOPLE: " + ("; ".join(f"{p.get('name','')}: {p.get('knowledge','?')} knowledge, {p.get('familiarity','?')} — {p.get('summary','')[:140]}" for p in people or []) or "general"),
        ])
        body = situ + "\n\nCANDIDATES:\n" + "\n".join(compact(BY_ID[c["id"]], 220) for c in cands)
        try:
            out = ask(RERANK_SYS, [{"type": "text", "text": body}], effort="low", max_tokens=2500)
            for s in out.get("selected") or []:
                if s.get("id") in BY_ID and int(s.get("relevance", 0) or 0) >= 2:
                    selected.append(s)
            not_covered = out.get("not_covered")
            trace["method_used"] = "semantic rerank"
        except Exception as e:  # fall back to the hybrid score, but only clearly matching entries
            trace["method_used"] = f"hybrid score only (rerank failed: {type(e).__name__})"
            selected = [{"id": c["id"], "relevance": 2, "applies_because": "matched on conditions/UI/lexical overlap (not semantically checked)", "for": "everyone"}
                        for c in cands if c["score"] >= 2.4][:k]
    else:
        trace["method_used"] = "hybrid score only"
        selected = [{"id": c["id"], "relevance": 2, "applies_because": "matched on conditions/UI/lexical overlap", "for": "everyone"}
                    for c in cands if c["score"] >= 2.4][:k]
    selected.sort(key=lambda s: -int(s.get("relevance", 2)))
    entries = []
    for s in selected[:k]:
        e = BY_ID[s["id"]]
        entries.append({**s, "kind": e["kind"], "title": e.get("title") or e.get("observed_behavior", "")[:90],
                        "behavior": e.get("observed_behavior"), "quote": e.get("user_quote"), "mechanism": e.get("mechanism"),
                        "source": e.get("source"), "evidence_type": e.get("evidence_type"), "confidence": e.get("confidence"),
                        "verified": (e.get("provenance") or {}).get("span_verified")})
    trace["selected"] = len(entries)
    trace["not_covered"] = not_covered
    res = {"entries": entries, "trace": trace}
    with _LOCK:
        _CACHE[key] = res
    return res


def for_person(entries, person, axes=None, cap=3):
    """Subset of the group's retrieved entries for one resident. Person-specific entries
    (their knowledge level, returning status, or a condition active for them) come first and
    at most ONE shared "everyone" entry is added, so evidence doesn't make everyone alike.
    (v2 eval: when all three residents got the same shared case, diversity dropped.)"""
    lvl = _norm_level((person or {}).get("knowledge"))
    fam = (person or {}).get("familiarity") or ""
    axes = set(axes or [])
    specific, shared = [], []
    for e in entries:
        tgt = (e.get("for") or "everyone").lower().strip()
        if tgt == lvl or (tgt == "returning" and fam == "returning") or \
           (tgt.startswith("condition:") and tgt.split(":", 1)[1].strip() in axes):
            specific.append(e)
        elif tgt in ("everyone", "all"):
            shared.append(e)
    return (specific[:cap - 1] + shared[:1]) if shared else specific[:cap]


def evidence_block(entries, header="RESEARCH EVIDENCE (real observed behaviour unless marked PRINCIPLE / PROJECT)"):
    if not entries:
        return ("RESEARCH EVIDENCE: none of the knowledge base clearly applies to this screen and situation. "
                "React from your profile only, and keep your reading tentative where it depends on assumptions.")
    lines = [header + ":"]
    for e in entries:
        full = BY_ID.get(e["id"], {})
        lines.append(compact(full, 300) + f"\n   Why it may apply here: {e.get('applies_because','')}" + (f" Caution: {e['caution']}" if e.get("caution") else ""))
    return "\n".join(lines)


def stats():
    kinds = {}
    for e in CORPUS:
        kinds[e["kind"]] = kinds.get(e["kind"], 0) + 1
    return kinds
