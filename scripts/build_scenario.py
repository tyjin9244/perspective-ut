"""
Record the SAMPLE SCENARIO: run the real pipeline once (current AI provider + research grounding)
over the bundled sample designs and the village's default residents, and freeze every answer in
pw/samples/scenario.json. In the app, sample designs then replay these answers with no API calls;
only designs the user uploads call the AI live.

Recorded:
  understanding[file]                       screen map (regions) per sample
  profiles[residentId]                      the 9 default residents
  reactions[key][variant][residentId]       key = file | "transition:v1.png>v2.png" | "compare:v1.png+v2.png"
                                            variant = "default" (group's preset conditions) | "none"
  retrieval[key][variant][groupId]          research the reactions drew on
  interviews[file][residentId]              [{q, reply, mood, followups, notable, grounding, regions}]
  insights[file][groupId]                   one insight per design × group
  mentor                                    [{q, ...Wren answer}]

Usage: .venv/bin/python scripts/build_scenario.py      (takes a few minutes)
"""
from __future__ import annotations

import base64
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, ROOT)
import app  # noqa: E402

C = app.app.test_client()
SAMPLES = os.path.join(ROOT, "pw", "samples")
OUT = os.path.join(SAMPLES, "scenario.json")
PARTIAL = os.path.join(ROOT, "scripts", ".scenario.partial.json")  # resume point

GROUPS = {
    "g_cafe": {"name": "Novice Café", "kind": "novice", "residents": ["r_mina", "r_theo", "r_ana"], "names": ["Mina", "Theo", "Ana"],
               "traits": "People with little familiarity with this product category or domain. They rely on everyday language and visible cues, and have no habits with this product yet.",
               "purpose": "Find what a first-time, low-knowledge user misreads or misses.",
               "conditions": [{"label": "First-time experience", "detail": "Has never used this product before", "axis": "familiarity", "value": "new"},
                              {"label": "Low trust", "detail": "Wary of being misled; checks for catches before committing", "axis": "trust", "value": "low"}]},
    "g_library": {"name": "Expert Library", "kind": "expert", "residents": ["r_haruki", "r_priya", "r_lena"], "names": ["Haruki", "Priya", "Lena"],
                  "traits": "People with advanced domain knowledge and established expectations from comparable tools. They notice imprecise numbers and missing detail.",
                  "purpose": "Find where the design falls short of an informed user’s expectations for accuracy and depth.",
                  "conditions": [{"label": "More product options", "detail": "Is weighing this against several comparable products and plans", "axis": "complexity", "value": "complex"}]},
    "g_plaza": {"name": "Returning Users’ Plaza", "kind": "returning", "residents": ["r_jun", "r_rosa", "r_sam"], "names": ["Jun", "Rosa", "Sam"],
                "traits": "People who have used the current or an earlier version of this product regularly. They have learned habits and know where things used to be.",
                "purpose": "Find transition friction: what breaks for people who already know the product.",
                "conditions": [{"label": "Familiar with previous version", "detail": "Uses the current live version several times a month", "axis": "familiarity", "value": "familiar"},
                               {"label": "Time pressure", "detail": "Has about a minute and wants to get the usual task done", "axis": "time", "value": "pressure"}]},
}
OPENERS = ["What is this screen telling you?", "What would you do first here?", "Is anything here unclear to you?", "What does this number mean to you?"]
EXTRA_Q = {
    "v1.png": ["Can you spend this money now?", "Do you trust what this screen tells you?"],
    "v2.png": ["Can you spend this money now?", "What does “close the gap” make you think you have to do?", "Do you trust the projection?"],
    "product.png": ["Would you buy this lamp?", "Is the price clear to you?"],
    "onboarding.png": ["Which option would you pick and why?", "What happens after you choose?"],
}
QUICK = ["What am I missing?", "Do my findings contradict each other?", "How do the requirements change my options?", "What should I test next?"]


def img(file):
    return "data:image/png;base64," + base64.b64encode(open(os.path.join(SAMPLES, file), "rb").read()).decode()


def save(S):
    json.dump(S, open(PARTIAL, "w", encoding="utf-8"), ensure_ascii=False)


def post(path, body, tries=7):
    out = {}
    for i in range(tries):
        r = C.post("/api/p/" + path, json=body)
        out = r.get_json() or {}
        if r.status_code == 200 and "error" not in out:
            return out
        print(f"    retry {path} ({r.status_code}: {out.get('error', '')[:80]})", flush=True)
        time.sleep((20 if out.get("code") == "rate_limit" or r.status_code == 429 else 4) * (i + 1))
    raise RuntimeError(f"{path} failed: {out}")


def gid_done(S, job):
    key, variant, gid, _, _ = job
    return gid in S["retrieval"].get(key, {}).get(variant, {})


def ctx(conds):
    return {"global": [], "group": conds, "individual": [], "overridden": [], "constraints": []}


def main():
    manifest = json.load(open(os.path.join(SAMPLES, "manifest.json")))
    files = [m["file"] for m in manifest]
    names = {m["file"]: m["name"] for m in manifest}
    goal = manifest[0].get("goal", "")
    S = {"version": 1, "recorded": time.strftime("%Y-%m-%d"), "provider": C.get("/api/p/health").get_json(),
         "understanding": {}, "profiles": {}, "reactions": {}, "retrieval": {}, "interviews": {}, "insights": {}, "mentor": []}
    S["provider"] = {k: S["provider"].get(k) for k in ("provider", "model")}
    if os.path.exists(PARTIAL):
        S = json.load(open(PARTIAL, encoding="utf-8"))
        print("resuming from checkpoint", flush=True)
    S.setdefault("_done", [])

    if "understand" not in S["_done"]:
     print("understand…", flush=True)
     with ThreadPoolExecutor(4) as ex:
        for f, u in zip(files, ex.map(lambda f: post("understand", {"image": img(f), "w": 1080, "h": 2340}), files)):
            S["understanding"][f] = u
     S["_done"].append("understand"); save(S)

    und_main = S["understanding"]["v2.png"]
    for gid, g in GROUPS.items():
        if all(r in S["profiles"] for r in g["residents"]):
            continue
        print(f"profiles {gid}…", flush=True)
        out = post("residents", {"group": {k: g[k] for k in ("name", "kind", "traits", "purpose")},
                                 "understanding": {**und_main, "summary": goal + " " + und_main.get("summary", "")},
                                 "count": 3, "names": g["names"], "image": img("v2.png")})
        for rid, p in zip(g["residents"], out.get("residents", [])):
            S["profiles"][rid] = {"summary": p.get("summary"), "age": p.get("age_band"), "attributes": p.get("attributes", []), "basedOn": "sample", "evidence": out.get("evidence", [])}
        save(S)

    def people(gid):
        g = GROUPS[gid]
        return [{"id": rid, "name": n, "profile": S["profiles"][rid], "memory": {"sessions": []}} for rid, n in zip(g["residents"], g["names"])]

    jobs = []  # (key, variant, gid, kind, designs files)
    for f in files:
        for gid in GROUPS:
            jobs += [(f, "default", gid, "first_look", [f]), (f, "none", gid, "first_look", [f])]
    for gid in GROUPS:
        jobs += [("transition:v1.png>v2.png", "default", gid, "transition", ["v1.png", "v2.png"]),
                 ("compare:v1.png+v2.png", "default", gid, "compare", ["v1.png", "v2.png"])]
    jobs = [j for j in jobs if gid_done(S, j) is False]

    def run_react(job):
        key, variant, gid, kind, fs = job
        conds = GROUPS[gid]["conditions"] if variant == "default" else []
        ps = people(gid)
        return job, post("react", {"kind": kind, "designs": [{"name": names[x], "image": img(x)} for x in fs], "residents": ps,
                                   "contexts": {p["id"]: ctx(conds) for p in ps}, "understanding": S["understanding"][fs[-1]],
                                   "groupKind": GROUPS[gid]["kind"], "rag": True})
    print(f"reactions ({len(jobs)} runs)…", flush=True)
    with ThreadPoolExecutor(3) as ex:
        for (key, variant, gid, kind, fs), out in ex.map(run_react, jobs):
            for rx in out.get("reactions", []):
                S["reactions"].setdefault(key, {}).setdefault(variant, {})[rx["residentId"]] = rx
            S["retrieval"].setdefault(key, {}).setdefault(variant, {})[gid] = out.get("retrieval")
            print(f"  {key} / {variant} / {gid}", flush=True)
            save(S)

    ijobs = []
    for f in files:
        for gid, g in GROUPS.items():
            for rid in g["residents"]:
                for q in OPENERS + EXTRA_Q.get(f, []):
                    if not any(x["q"] == q for x in S["interviews"].get(f, {}).get(rid, [])):
                        ijobs.append((f, gid, rid, q))

    def run_iv(job):
        f, gid, rid, q = job
        rx = S["reactions"][f]["default"].get(rid) or {}
        p = next(x for x in people(gid) if x["id"] == rid)
        try:
          out = post("interview", {"resident": p, "designs": [{"name": names[f], "image": img(f)}], "question": q, "history": [],
                                 "context": ctx(GROUPS[gid]["conditions"]), "understanding": S["understanding"][f],
                                 "firstImpression": rx.get("first_impression"), "evidenceIds": rx.get("evidence_given", [])})
        except RuntimeError as e:
            print(f"    skip {f}/{rid}/{q}: {e}", flush=True)
            out = None
        return job, out
    print(f"interviews ({len(ijobs)})…", flush=True)
    with ThreadPoolExecutor(2) as ex:
        for n, ((f, gid, rid, q), out) in enumerate(ex.map(run_iv, ijobs), 1):
            if out is None:
                continue
            S["interviews"].setdefault(f, {}).setdefault(rid, []).append({"q": q, **{k: out.get(k) for k in ("reply", "mood", "followups", "notable", "grounding", "referenced_region_ids")}})
            if n % 10 == 0:
                print(f"  {n}/{len(ijobs)}", flush=True)
                save(S)
    save(S)

    print("insights…", flush=True)
    def run_ins(job):
        f, gid = job
        rxs = S["reactions"][f]["default"]
        g = GROUPS[gid]
        material = {"kind": "first_look", "group": g["name"], "reactions": [{"who": n, "first": rxs.get(rid, {}).get("first_impression"), "interpretation": rxs.get(rid, {}).get("interpretation"),
                                                                          "mood": rxs.get(rid, {}).get("mood"), "influence": rxs.get(rid, {}).get("context_influence")} for rid, n in zip(g["residents"], g["names"])]}
        return job, post("insight", {"image": img(f), "designName": names[f], "context": ctx(g["conditions"]), "material": material})
    with ThreadPoolExecutor(2) as ex:
        for (f, gid), out in ex.map(run_ins, [(f, gid) for f in files for gid in GROUPS if gid not in S["insights"].get(f, {})]):
            S["insights"].setdefault(f, {})[gid] = out
            save(S)

    print("mentor…", flush=True)
    exps = []
    for gid, g in GROUPS.items():
        rxs = S["reactions"]["v2.png"]["default"]
        exps.append({"group": g["name"], "design": names["v2.png"], "kind": "first_look", "conditions": {"local": [c["label"] for c in g["conditions"]]},
                     "reactions": [{"who": n, "first": rxs.get(rid, {}).get("first_impression"), "interpretation": rxs.get(rid, {}).get("interpretation"), "mood": rxs.get(rid, {}).get("mood")}
                                   for rid, n in zip(g["residents"], g["names"])]})
    conds = [c for g in GROUPS.values() for c in g["conditions"]]
    def run_m(q):
        try:
            return q, _m(q)
        except RuntimeError as e:
            print(f"    skip mentor {q}: {e}", flush=True); return q, None
    def _m(q):
        return post("mentor", {"question": q, "designs": [{"name": names["v2.png"], "image": img("v2.png")}], "understanding": S["understanding"]["v2.png"],
                                  "experiments": exps, "insights": [], "constraints": [], "history": [], "conditions": conds})
    with ThreadPoolExecutor(2) as ex:
        for q, out in ex.map(run_m, [q for q in QUICK if not any(m["q"] == q for m in S["mentor"])]):
            if out is not None:
                S["mentor"].append({"q": q, **out})
            save(S)

    S.pop("_done", None)
    json.dump(S, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    print(f"wrote {OUT}: {os.path.getsize(OUT) // 1024} KB")


if __name__ == "__main__":
    main()
