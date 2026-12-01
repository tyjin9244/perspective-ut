"""
Steps 3-5 of the research pipeline: SELECT the most behaviour-rich sources,
STRUCTURE them into cases with Claude, then VERIFY every case against the
source text and BUILD the knowledge base.

Anti-fabrication design:
  * The extractor only sees one source text at a time and must return, for each
    case, a `source_span`: a sentence copied verbatim from that text that
    supports the observed behaviour.
  * `verify` checks every span and every user quote as a normalised substring of
    the stored source text. A case whose span is not found is DROPPED. A quote
    that is not found is REMOVED (the case keeps its verified span).
  * Interpretation and mechanism are labelled by who made them: "source" when
    the text states the reason, "extractor" when Claude inferred it.

Usage: .venv/bin/python research/pipeline/structure.py triage|select|extract|verify|build|all
"""
from __future__ import annotations

import json
import os
import re
import sys
import unicodedata
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, ROOT)
CACHE = os.path.join(HERE, "..", "cache")
TEXT = os.path.join(CACHE, "text")
EXTRACTED = os.path.join(CACHE, "extracted")
SOURCES = os.path.join(CACHE, "sources.json")
SELECTED = os.path.join(CACHE, "selected.json")
OUT = os.path.join(ROOT, "knowledge", "cases.json")

AXES = ["trust", "time", "knowledge", "familiarity", "complexity", "information", "revenue",
        "device", "emotion", "stakes", "accessibility", "other"]
UI_TYPES = ["navigation", "form", "label/copy", "number/figure", "call to action", "banner/promotion",
            "table/chart", "onboarding", "error/validation", "pricing/fees", "consent/permission",
            "search", "notification", "status/progress", "content page", "dashboard", "settings",
            "identity/login", "payment/checkout", "feed/recommendation", "whole flow", "other"]

EXTRACT_SYS = """You build a research knowledge base of REAL observed user behaviour for a design tool.
You receive ONE published source (a government service team's blog post or an open-access HCI
paper). Extract the cases in it where real people were observed or interviewed using, reading or
deciding about an interface, service or product.

Strict rules:
- Only what the source reports about real participants/users. Skip the authors' opinions, plans,
  team process, recruitment tips, and generic advice that is not tied to an observation.
- source_span: copy ONE OR TWO consecutive sentences VERBATIM from the source (exact characters)
  that state the observation. No ellipses, no edits. If you cannot, do not output the case.
- user_quote: ONLY words the source attributes to a user/participant, copied verbatim, without the
  surrounding quotation marks. If the source has no such quote for this case, use null. Never
  paraphrase into a quote. Never use staff/researcher words as a user quote.
- interpretation: why it happened. Set interpretation_by "source" if the source states the reason,
  "extractor" if you are inferring it (keep inferences modest).
- mechanism: the general behavioural mechanism in one sentence (e.g. "Unfamiliar terms are skipped,
  not looked up, when the task feels routine"). This is always your abstraction.
- design_implication: what a designer could take from it, phrased as something to check or test,
  not a universal rule.
- If the source reports a design change and what happened after it, fill design_change.
- conditions: only those the source supports. Axes: trust, time, knowledge, familiarity,
  complexity, information, revenue, device, emotion, stakes, accessibility, other.
  value is a short word (low/high/pressure/new/familiar/complex/incomplete/negative/mobile/...).
- user.knowledge: novice | intermediate | expert | mixed | unknown (domain knowledge).
  user.familiarity: new | returning | unknown (with this product).
- evidence_type: usability test | think-aloud | interview | survey | diary study | field observation |
  experiment | analytics reported by team | design iteration.
- sample: the number of participants if the source states it (e.g. "12 participants"), else null.
- confidence: high (direct observation, clear sample), medium (reported observation, little detail),
  low (anecdotal or second-hand).
- 0 to 8 cases. Return {"cases": []} if the source has no real observations. Quality over count.

Return ONLY JSON:
{"cases": [{"domain": "finance|commerce|social|work software|data dashboard|public service|health|education|other",
 "product": "what product/service, short",
 "user": {"description": "who, in the source's terms", "knowledge": "...", "familiarity": "...", "goal": "..."},
 "context": "the situation they were in",
 "conditions": [{"axis": "...", "value": "...", "note": "why this applies"}],
 "ui_element": "the specific element", "ui_type": "one of: %s",
 "observed_behavior": "what they did/said/misread, past tense, specific",
 "user_quote": "verbatim or null", "quote_speaker": "e.g. 'participant', 'a claimant' or null",
 "interpretation": "...", "interpretation_by": "source|extractor",
 "mechanism": "...", "design_implication": "...",
 "design_change": {"before": "...", "after": "...", "result": "as reported, or null"} or null,
 "evidence_type": "...", "sample": "... or null", "confidence": "high|medium|low",
 "source_span": "verbatim sentence(s)"}]}""" % ", ".join(UI_TYPES)


def _load(path, default):
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    return default


def _save(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)


# ------------------------------------------------------------------ triage

TRIAGE_SYS = """You screen sources for a knowledge base of OBSERVED USER BEHAVIOUR with interfaces,
services and product content. For each numbered source (title + opening text), score:
3 = reports specific observations of how real users read, misunderstood, used or decided about an
    interface/screen/content/flow (usability testing, interviews about a product, think-aloud, A/B
    or design iteration with what users did);
2 = some concrete user observations mixed with other material;
1 = mostly about research process, team practice, recruitment, events, strategy or technology;
0 = no user observations.
Also tag the product domain: finance | commerce | social | work software | data dashboard |
public service | health | education | other.
Return ONLY JSON: {"scores": [{"n": 1, "score": 0-3, "domain": "..."}]}"""


def triage(batch=60, workers=4):
    import perspective as P
    src = _load(SOURCES, {})
    todo = [s for s in src.values() if s.get("fetched") and "triage" not in s]
    seen_titles = set()
    for s in list(todo):  # duplicate posts (same title) are triaged once
        t = s["title"].strip().lower()
        if t in seen_titles:
            s["triage"] = {"score": 0, "domain": "duplicate"}; todo.remove(s)
        seen_titles.add(t)
    def run(chunk):
        lines = []
        for n, s in enumerate(chunk, 1):
            with open(os.path.join(TEXT, s["id"] + ".txt"), encoding="utf-8") as f:
                head = re.sub(r"\s+", " ", f.read()[:420])
            extra = (" ABSTRACT: " + s["abstract"][:380]) if s.get("abstract") else ""
            lines.append(f"{n}. [{s['publisher']}] {s['title']} — {head}{extra}")
        out = P._ask(TRIAGE_SYS, [{"type": "text", "text": "\n".join(lines)}], effort="low", max_tokens=4000)
        for r in out.get("scores", []):
            try:
                chunk[int(r["n"]) - 1]["triage"] = {"score": int(r.get("score", 0)), "domain": r.get("domain", "other")}
            except Exception:
                pass
        return len(chunk)
    chunks = [todo[i:i + batch] for i in range(0, len(todo), batch)]
    with ThreadPoolExecutor(workers) as ex:
        for n in ex.map(run, chunks):
            print(f"  triaged {n}", flush=True)
    _save(SOURCES, src)
    dist = {}
    for s in src.values():
        if "triage" in s:
            k = f"{s['kind']}:{s['triage']['score']}"
            dist[k] = dist.get(k, 0) + 1
    print(json.dumps(dist, indent=1, sort_keys=True))


# ------------------------------------------------------------------ select

def select(n_total=120, per_publisher=14):
    """Keep sources triaged 3 (then 2), spreading across publishers and domains."""
    src = _load(SOURCES, {})
    pool = [s for s in src.values() if s.get("fetched") and (s.get("triage") or {}).get("score", 0) >= 2]
    pool.sort(key=lambda s: (-(s["triage"]["score"]), -(s.get("quotes", 0) + s.get("signal", 0) / 3)))
    per, dom, chosen = {}, {}, []
    for s in pool:
        pub, d = s["publisher"], s["triage"].get("domain", "other")
        if per.get(pub, 0) >= per_publisher and pub != "arXiv":
            continue
        if pub == "arXiv" and per.get(pub, 0) >= 45:
            continue
        per[pub] = per.get(pub, 0) + 1; dom[d] = dom.get(d, 0) + 1
        chosen.append(s["id"])
        if len(chosen) >= n_total:
            break
    _save(SELECTED, chosen)
    print(f"selected {len(chosen)} sources; by publisher {per}; by domain {dom}")
    return chosen


# ----------------------------------------------------------------- extract

def _extract_one(s):
    import perspective as P
    path = os.path.join(EXTRACTED, s["id"] + ".json")
    if os.path.exists(path):
        return s["id"], "cached"
    with open(os.path.join(TEXT, s["id"] + ".txt"), encoding="utf-8") as f:
        text = f.read()[:45000]
    head = f"SOURCE: {s['title']}\nPUBLISHER: {s['publisher']}\nURL: {s['url']}\nDOMAIN HINT: {s.get('domain_hint') or 'see text'}\n\n--- TEXT ---\n"
    try:
        out = P._ask(EXTRACT_SYS, [{"type": "text", "text": head + text}], effort="medium", max_tokens=9000)
    except Exception as e:  # keep going; record the failure
        return s["id"], f"error: {type(e).__name__}: {str(e)[:120]}"
    out["_meta"] = {"source_id": s["id"], "model": P.P_MODEL, "extracted_on": str(date.today())}
    _save(path, out)
    return s["id"], f"{len(out.get('cases', []))} cases"


def extract(workers=6):
    src = _load(SOURCES, {})
    chosen = [src[i] for i in _load(SELECTED, [])]
    os.makedirs(EXTRACTED, exist_ok=True)
    with ThreadPoolExecutor(workers) as ex:
        futs = [ex.submit(_extract_one, s) for s in chosen]
        for f in as_completed(futs):
            sid, msg = f.result()
            print(f"  {sid} {src[sid]['title'][:60]!r}: {msg}", flush=True)


# ------------------------------------------------------------------ verify

def _norm(s):
    s = unicodedata.normalize("NFKC", s or "")
    s = s.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"').replace("–", "-").replace("—", "-")
    s = re.sub(r"\s+", " ", s).strip().lower()
    return s.strip(" \"'")


def _found(needle, hay):
    n = _norm(needle)
    if len(n) < 12:
        return False
    if n in hay:
        return True
    # allow a trailing/leading punctuation difference
    return n.rstrip(".!?") in hay


def verify_and_build():
    src = _load(SOURCES, {})
    stats = {"sources_extracted": 0, "cases_proposed": 0, "dropped_unverified_span": 0,
             "quotes_proposed": 0, "quotes_verified": 0, "quotes_removed": 0}
    cases, seen = [], set()
    for fn in sorted(os.listdir(EXTRACTED)):
        data = _load(os.path.join(EXTRACTED, fn), {})
        sid = data.get("_meta", {}).get("source_id") or fn[:-5]
        s = src.get(sid)
        if not s:
            continue
        stats["sources_extracted"] += 1
        with open(os.path.join(TEXT, sid + ".txt"), encoding="utf-8") as f:
            hay = _norm(f.read())
        for i, c in enumerate(data.get("cases", [])):
            stats["cases_proposed"] += 1
            if not _found(c.get("source_span", ""), hay):
                stats["dropped_unverified_span"] += 1
                continue
            q = c.get("user_quote")
            qv = False
            if q:
                stats["quotes_proposed"] += 1
                if _found(q, hay):
                    qv = True; stats["quotes_verified"] += 1
                else:
                    stats["quotes_removed"] += 1
                    c["user_quote"] = None; c["quote_speaker"] = None
            key = _norm(c.get("source_span", ""))[:120]
            if key in seen:
                continue
            seen.add(key)
            c["conditions"] = [x for x in (c.get("conditions") or []) if isinstance(x, dict) and x.get("axis") in AXES]
            c["id"] = f"case-{sid}-{i + 1}"
            c["kind"] = "behavior"
            c["source"] = {"id": sid, "title": s["title"], "url": s["url"], "publisher": s["publisher"],
                           "published": s.get("published"), "license": s.get("license"),
                           "authors": s.get("authors")}
            c["provenance"] = {"extracted_by": data.get("_meta", {}).get("model"),
                               "extracted_on": data.get("_meta", {}).get("extracted_on"),
                               "span_verified": True, "quote_verified": qv if q else None}
            cases.append(c)
    stats["cases_kept"] = len(cases)
    stats["with_verified_quote"] = sum(1 for c in cases if c.get("user_quote"))
    for k in ("domain", "evidence_type", "ui_type", "confidence"):
        d = {}
        for c in cases:
            d[str(c.get(k)).lower()] = d.get(str(c.get(k)).lower(), 0) + 1
        stats["by_" + k] = dict(sorted(d.items(), key=lambda x: -x[1]))
    d = {}
    for c in cases:
        for x in c["conditions"]:
            d[x["axis"]] = d.get(x["axis"], 0) + 1
    stats["by_condition_axis"] = dict(sorted(d.items(), key=lambda x: -x[1]))
    stats["sources_with_cases"] = len({c["source"]["id"] for c in cases})
    stats["built_on"] = str(date.today())
    _save(OUT, cases)
    _save(os.path.join(CACHE, "..", "dataset_stats.json"), stats)
    print(json.dumps(stats, indent=1))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "all"
    if cmd in ("triage", "all"):
        triage()
    if cmd in ("select", "all"):
        select()
    if cmd in ("extract", "all"):
        extract()
    if cmd in ("verify", "build", "all"):
        verify_and_build()
