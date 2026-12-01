"""Smoke-test the live AI path (whichever provider is configured) end to end.
Usage:  .venv/bin/python scripts/test_ai.py            (local, via Flask test client)
        .venv/bin/python scripts/test_ai.py https://ut-mastery-v3.vercel.app   (deployed)
Never prints the API key."""
import base64, json, os, sys, time
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, ROOT)
base = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else None
if base:
    import requests
    call = lambda m, path, body=None: (requests.get(base + path, timeout=150) if m == "GET" else requests.post(base + path, json=body, timeout=150))
    js = lambda r: (r.status_code, r.json())
else:
    import app
    c = app.app.test_client()
    call = lambda m, path, body=None: c.get(path) if m == "GET" else c.post(path, json=body)
    js = lambda r: (r.status_code, r.get_json())
img = "data:image/png;base64," + base64.b64encode(open(os.path.join(ROOT, "pw/samples/v2.png"), "rb").read()).decode()
def step(name, m, path, body=None):
    t = time.time(); st, out = js(call(m, path, body)); dt = time.time() - t
    ok = st == 200 and "error" not in (out or {})
    print(f"{'PASS' if ok else 'FAIL'} {name:<12} {st} {dt:5.1f}s", "" if ok else out.get("error"))
    return out if ok else None
h = step("health", "GET", "/api/p/health"); print("     provider:", h and h.get("provider"), "model:", h and h.get("model"))
und = step("understand", "POST", "/api/p/understand", {"image": img, "w": 1080, "h": 2340}) or {}
print("     screen:", und.get("title"), "|", len(und.get("regions") or []), "regions")
person = {"id": "p1", "name": "Mina", "profile": {"summary": "24, first job, new to pensions", "attributes": [{"key": "domain_knowledge", "label": "Pension knowledge", "value": "Very limited", "basis": "assumption"}]}, "memory": {"sessions": []}}
ctx = {"global": [{"label": "Low trust", "axis": "trust", "value": "low"}], "group": [], "individual": [], "overridden": [], "constraints": []}
rx = step("react+RAG", "POST", "/api/p/react", {"kind": "first_look", "designs": [{"name": "v2", "image": img}], "residents": [person], "contexts": {"p1": ctx}, "understanding": und, "groupKind": "novice", "rag": True})
if rx:
    r = rx["reactions"][0]; print("     bubble:", r.get("first_impression")); print("     evidence used:", [u["id"] for u in r.get("evidence_used", [])], "| retrieved:", len(rx["retrieval"]["entries"]))
iv = step("interview", "POST", "/api/p/interview", {"resident": person, "designs": [{"name": "v2", "image": img}], "question": "What does the locked part mean to you?", "history": [], "context": ctx, "understanding": und, "evidenceIds": (rx or {}).get("reactions", [{}])[0].get("evidence_given", [])})
if iv: print("     reply:", iv.get("reply"))
mt = step("wren", "POST", "/api/p/mentor", {"question": "What am I missing?", "designs": [{"name": "v2", "image": img}], "understanding": und, "experiments": [], "insights": [], "constraints": [], "history": []})
if mt: print("     wren:", (mt.get("reply") or "")[:200]); print("     analysis fields:", list((mt.get("analysis") or {}).keys())[:8], "| citations:", len(mt.get("citations") or []))
