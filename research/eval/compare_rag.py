"""
Baseline vs research-grounded (RAG) comparison.

Holds EVERYTHING constant — same design image, same three participant profiles, same
conditions — and changes one variable at a time:
  arm A  baseline   : rag=False (v1 behaviour: profile + conditions only)
  arm B  grounded   : rag=True  (v2: + retrieved observed behaviour)
each under two condition sets (no condition vs "Low trust" + "Time pressure"), so we can also
see whether a condition shifts reactions through a mechanism or just turns them negative.

Outputs research/eval/results/<date>/{raw.json, report.md}. A blind judge (Claude, arms
shuffled and unlabeled) scores each reaction set; we also compute simple objective measures.
The judge is itself an AI: treat its scores as a structured second opinion, not ground truth.

Usage: .venv/bin/python research/eval/compare_rag.py [design.png]
"""
from __future__ import annotations

import base64
import json
import os
import random
import sys
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, ROOT)

import app  # noqa: E402  (registers the perspective blueprint)

client = app.app.test_client()

# Fixed, hand-written profiles so both arms see identical people. They are illustrative
# assumptions (not research participants) and are labelled as such in the report.
PEOPLE = [
    {"id": "p1", "name": "Mina", "profile": {"summary": "24, first job, opened the pension app because HR told her to; reads big numbers as money she has.",
     "attributes": [{"key": "domain_knowledge", "label": "Pension knowledge", "value": "Very limited; doesn't know what locked until 60 means in practice", "basis": "assumption"},
                    {"key": "familiarity", "label": "Familiarity", "value": "First time in this app", "basis": "assumption"},
                    {"key": "goal", "label": "Goal", "value": "Check that the account exists and close the app", "basis": "assumption"}]}, "memory": {"sessions": []}},
    {"id": "p2", "name": "Theo", "profile": {"summary": "41, self-employed carpenter, careful with money, checks that figures add up before believing them.",
     "attributes": [{"key": "domain_knowledge", "label": "Pension knowledge", "value": "Basic; knows tax relief exists but not the rules", "basis": "assumption"},
                    {"key": "trust", "label": "Trust", "value": "Suspicious of financial apps that push products", "basis": "assumption"},
                    {"key": "goal", "label": "Goal", "value": "Find out how much he would get and what it costs", "basis": "assumption"}]}, "memory": {"sessions": []}},
    {"id": "p3", "name": "Ana", "profile": {"summary": "58, school administrator, recently took over household finances after her husband died; anxious about falling behind.",
     "attributes": [{"key": "domain_knowledge", "label": "Pension knowledge", "value": "Low; relies on plain explanations", "basis": "assumption"},
                    {"key": "familiarity", "label": "Familiarity", "value": "New to managing her own savings", "basis": "assumption"},
                    {"key": "goal", "label": "Goal", "value": "Know whether she is on track for retirement in a few years", "basis": "assumption"}]}, "memory": {"sessions": []}},
]
CONDITION_SETS = {
    "none": [],
    "low-trust+time": [
        {"label": "Low trust", "detail": "Wary of being misled; looks for catches before committing", "axis": "trust", "value": "low"},
        {"label": "Time pressure", "detail": "Has about a minute and wants to get the task done", "axis": "time", "value": "pressure"}],
}

JUDGE_SYS = """You are an experienced UX research lead auditing synthetic participant reactions produced
by a design-research tool. You see the screen and several UNLABELED sets of reactions to it
(same people, same screen). Score each set 1-5 on:
- specificity: refers to concrete, visible elements and plausible readings of THIS screen
- realism: sounds like how real people with these profiles behave (incl. plausible misreadings),
  not like a UX expert or a caricature
- mechanism: the reaction's reasons are behaviourally plausible (why, not just what)
- diversity: the three people differ in meaningful, profile-driven ways
- condition_use: (only for sets that have conditions) conditions change specific parts of the
  reading through a mechanism, instead of turning everything negative. Use null if no conditions.
- non_generic: avoids generic UX clichés
Then name the single most useful hypothesis a designer could test from each set.
Return ONLY JSON: {"scores": [{"set": "S1", "specificity": n, "realism": n, "mechanism": n, "diversity": n,
 "condition_use": n|null, "non_generic": n, "best_hypothesis": "...", "notes": "1-2 sentences"}]}"""

NEG = {"confused", "skeptical", "worried", "frustrated"}


def _img(path):
    b64 = base64.b64encode(open(path, "rb").read()).decode()
    return "data:image/png;base64," + b64


def run(design_path):
    img = _img(design_path)
    und = client.post("/api/p/understand", json={"image": img, "w": 1080, "h": 2340}).get_json()
    arms = {}
    for rag in (False, True):
        for cname, conds in CONDITION_SETS.items():
            ctx = {"global": conds, "group": [], "individual": [], "overridden": [], "constraints": []}
            r = client.post("/api/p/react", json={"kind": "first_look", "designs": [{"name": "design", "image": img}],
                                                  "residents": PEOPLE, "contexts": {p["id"]: ctx for p in PEOPLE},
                                                  "understanding": und, "groupKind": "novice", "rag": rag}).get_json()
            arms[f"{'rag' if rag else 'baseline'}|{cname}"] = r
            print(f"  ran {'rag' if rag else 'baseline'} / {cname}: {len(r.get('reactions', []))} reactions", flush=True)
    return und, arms, img


def objective(arms):
    out = {}
    for k, r in arms.items():
        rx = [x for x in r.get("reactions", []) if not x.get("error")]
        out[k] = {"n": len(rx),
                  "negative_mood_share": round(sum(1 for x in rx if x.get("mood") in NEG) / max(len(rx), 1), 2),
                  "moods": [x.get("mood") for x in rx],
                  "evidence_cited_per_person": round(sum(len(x.get("evidence_used") or []) for x in rx) / max(len(rx), 1), 2),
                  "grounding_evidence_share": round(sum(1 for x in rx if x.get("grounding") == "evidence") / max(len(rx), 1), 2),
                  "avg_first_impression_words": round(sum(len((x.get("first_impression") or "").split()) for x in rx) / max(len(rx), 1), 1),
                  "retrieved": len(((r.get("retrieval") or {}).get("entries")) or []),
                  "retrieval_trace": (r.get("retrieval") or {}).get("trace")}
    return out


def judge(img, arms):
    import perspective as P
    keys = list(arms)
    random.seed(7)
    order = keys[:]
    random.shuffle(order)
    label = {k: f"S{i + 1}" for i, k in enumerate(order)}
    blocks = [P._data_url_to_block(img)]
    text = []
    for k in order:
        cond = k.split("|")[1]
        conds = "none" if cond == "none" else "; ".join(c["label"] for c in CONDITION_SETS[cond])
        text.append(f"=== {label[k]} (conditions: {conds}) ===")
        for x in arms[k].get("reactions", []):
            who = next((p["name"] for p in PEOPLE if p["id"] == x.get("residentId")), "?")
            text.append(f"{who}: \"{x.get('first_impression','')}\" | reads it as: {x.get('interpretation','')} | looks at: {x.get('focus_reason','')} | next: {x.get('would_do_next','')} | mood: {x.get('mood','')}")
    people = "\n".join(f"{p['name']}: {p['profile']['summary']}" for p in PEOPLE)
    out = P._ask(JUDGE_SYS, blocks + [{"type": "text", "text": f"PEOPLE:\n{people}\n\n" + "\n".join(text)}], effort="medium", max_tokens=3000)
    inv = {v: k for k, v in label.items()}
    return {inv.get(s.get("set"), s.get("set")): s for s in out.get("scores", [])}, label


def report(und, arms, obj, scores, path):
    L = [f"# Baseline vs research-grounded reactions — {date.today()}", "",
         f"Design: {und.get('title','')} ({und.get('screen_type','')}, {und.get('domain','')})", "",
         "Same image, same three hand-written profiles (illustrative assumptions), same conditions per pair. "
         "Only `rag` changes between baseline and grounded. Judge = Claude, blind to arm labels (sets shuffled).", "",
         "## Objective measures", "", "| arm | negative mood share | evidence cited / person | reactions grounded in evidence | avg words | entries retrieved |", "|---|---|---|---|---|---|"]
    for k, o in obj.items():
        L.append(f"| {k} | {o['negative_mood_share']} | {o['evidence_cited_per_person']} | {o['grounding_evidence_share']} | {o['avg_first_impression_words']} | {o['retrieved']} |")
    L += ["", "## Blind judge scores (1-5)", "", "| arm | specificity | realism | mechanism | diversity | condition use | non-generic |", "|---|---|---|---|---|---|---|"]
    for k in arms:
        s = scores.get(k, {})
        L.append(f"| {k} | {s.get('specificity')} | {s.get('realism')} | {s.get('mechanism')} | {s.get('diversity')} | {s.get('condition_use')} | {s.get('non_generic')} |")
    L += ["", "## Reactions side by side", ""]
    for k, r in arms.items():
        L.append(f"### {k}")
        if scores.get(k):
            L.append(f"_Judge: {scores[k].get('notes','')}_  \nBest hypothesis: {scores[k].get('best_hypothesis','')}\n")
        for x in r.get("reactions", []):
            who = next((p["name"] for p in PEOPLE if p["id"] == x.get("residentId")), "?")
            ev = ", ".join(f"{u['id']} ({u.get('how','')})" for u in x.get("evidence_used") or [])
            L.append(f"- **{who}** ({x.get('mood')}): \"{x.get('first_impression','')}\" — {x.get('interpretation','')}" + (f"  \n  evidence: {ev}" if ev else ""))
        tr = (r.get("retrieval") or {}).get("trace")
        if tr:
            L.append(f"\nRetrieval: {tr.get('selected')} of {tr.get('candidates')} candidates kept ({tr.get('method_used')}). Not covered: {tr.get('not_covered')}")
            for e in (r.get("retrieval") or {}).get("entries", []):
                L.append(f"  - `{e['id']}` [{e['kind']}] {e.get('applies_because','')}")
        L.append("")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(L))


if __name__ == "__main__":
    design = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "pw", "samples", "v2.png")
    out_dir = os.path.join(HERE, "results", str(date.today()) + os.environ.get("EVAL_TAG", ""))
    os.makedirs(out_dir, exist_ok=True)
    und, arms, img = run(design)
    obj = objective(arms)
    scores, labels = judge(img, arms)
    json.dump({"design": os.path.basename(design), "understanding": und, "arms": arms, "objective": obj, "judge": scores, "judge_labels": labels},
              open(os.path.join(out_dir, "raw.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    report(und, arms, obj, scores, os.path.join(out_dir, "report.md"))
    print(json.dumps(obj, indent=1, ensure_ascii=False)[:3000])
    print(json.dumps(scores, indent=1, ensure_ascii=False)[:3000])
