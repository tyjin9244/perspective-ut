"""
Step 1-2 of the research pipeline: DISCOVER candidate sources and FETCH their text.

Only sources whose licence allows reuse are collected:
  - GOV.UK / ONS department blogs: Open Government Licence v3.0 (OGL), which
    permits copying and adapting with attribution.
  - arXiv papers whose licence (read from the abstract page) is CC BY, CC BY-SA
    or CC0. Papers under arXiv's default non-exclusive licence or CC BY-NC are
    skipped.

Nothing is invented here: we store the page text exactly as published (HTML
stripped) plus where and when it came from. Later steps extract cases from this
text and verify every quote against it.

Usage:  .venv/bin/python research/pipeline/collect.py discover|fetch|all
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import time
import xml.etree.ElementTree as ET
from datetime import date

import requests
from bs4 import BeautifulSoup

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "..", "cache")
TEXT = os.path.join(CACHE, "text")
SOURCES = os.path.join(CACHE, "sources.json")
UA = {"User-Agent": "Mozilla/5.0 (research knowledge-base builder; non-commercial)"}
OGL = "Open Government Licence v3.0"

# GOV.UK-family blogs (all OGL). The domain hint helps metadata, extraction decides finally.
GOV_BLOGS = {
    "dwpdigital.blog.gov.uk": "public services: benefits & pensions",
    "mojdigital.blog.gov.uk": "public services: justice / internal caseworker tools",
    "dfedigital.blog.gov.uk": "public services: education & student finance",
    "companieshouse.blog.gov.uk": "public services: business filing & finance",
    "insidegovuk.blog.gov.uk": "public services: information website",
    "gds.blog.gov.uk": "public services: platforms (Pay, Notify, Verify, forms)",
    "designnotes.blog.gov.uk": "public services: design patterns",
    "accessibility.blog.gov.uk": "accessibility",
    "defradigital.blog.gov.uk": "public services: environment / licensing",
    "dvladigital.blog.gov.uk": "public services: driving & vehicle tax",
    "digitalblog.ons.gov.uk": "data & statistics websites / dashboards",
}
GOV_QUERIES = ["usability testing", "what we learned from user research", "users told us",
               "participants struggled", "we found that users", "research showed", "dashboard users",
               "payment", "online form users", "staff tool caseworkers"]

# arXiv (cs.HC) queries chosen to cover the domains the brief asks for.
ARXIV_QUERIES = [
    'abs:"usability study" AND abs:"e-commerce"',
    'abs:"online shopping" AND abs:interview AND cat:cs.HC',
    'abs:"social media" AND abs:"interview study" AND cat:cs.HC',
    'abs:feed AND abs:"semi-structured interviews" AND cat:cs.HC',
    'abs:dashboard AND abs:"user study" AND cat:cs.HC',
    'abs:"data visualization" AND abs:"think-aloud" AND cat:cs.HC',
    'abs:"mobile banking" AND cat:cs.HC',
    'abs:"financial" AND abs:"interview" AND abs:"app" AND cat:cs.HC',
    'abs:"dark patterns" AND abs:"user study" AND cat:cs.HC',
    'abs:"think-aloud" AND abs:"usability" AND cat:cs.HC',
    'abs:"onboarding" AND abs:"novice" AND cat:cs.HC',
    'abs:"older adults" AND abs:"usability" AND cat:cs.HC',
    'abs:"spreadsheet" AND abs:"user study" AND cat:cs.HC',
    'abs:"enterprise software" AND cat:cs.HC',
    'abs:"trust" AND abs:"interface" AND abs:"interview" AND cat:cs.HC',
    'abs:"redesign" AND abs:"users" AND abs:"interview" AND cat:cs.HC',
    'abs:"privacy" AND abs:"cookie" AND abs:"user study"',
    'abs:"subscription" AND abs:"cancel" AND cat:cs.HC',
]
# Round 2: fill domain gaps found after the first triage (finance, commerce, dashboards, workplace tools).
ARXIV_QUERIES_2 = [
    'abs:"banking app" AND abs:users',
    'abs:"personal finance" AND abs:interview AND cat:cs.HC',
    'abs:"investment" AND abs:"interview" AND cat:cs.HC',
    'abs:"retirement" AND abs:"interview"',
    'abs:"buy now pay later"',
    'abs:"cryptocurrency" AND abs:"interview" AND cat:cs.HC',
    'abs:"financial literacy" AND abs:interface',
    'abs:"checkout" AND abs:"user study"',
    'abs:"product reviews" AND abs:"interview" AND cat:cs.HC',
    'abs:"price" AND abs:"online shopping" AND abs:study AND cat:cs.HC',
    'abs:"e-commerce" AND abs:"interview" AND cat:cs.HC',
    'abs:"dashboard" AND abs:"interview study"',
    'abs:"analytics dashboard" AND abs:"users"',
    'abs:"visualization" AND abs:"misinterpret"',
    'abs:"workplace" AND abs:"software" AND abs:"interview study" AND cat:cs.HC',
    'abs:"notifications" AND abs:"interview" AND cat:cs.HC',
    'abs:"interface update" AND abs:users',
    'abs:"older adults" AND abs:"banking"',
]
OK_LICENSES = ("licenses/by/4.0", "licenses/by-sa/4.0", "publicdomain/zero/1.0", "licenses/by/3.0")


def _get(url, **kw):
    for i in range(3):
        try:
            r = requests.get(url, headers=UA, timeout=30, **kw)
            if r.status_code == 200:
                return r
            if r.status_code in (404, 403):
                return None
        except requests.RequestException:
            pass
        time.sleep(2 + i * 3)
    return None


def _sid(url):
    return hashlib.sha1(url.encode()).hexdigest()[:10]


def load_sources():
    if os.path.exists(SOURCES):
        with open(SOURCES, encoding="utf-8") as f:
            return json.load(f)
    return {}


def save_sources(s):
    os.makedirs(CACHE, exist_ok=True)
    with open(SOURCES, "w", encoding="utf-8") as f:
        json.dump(s, f, ensure_ascii=False, indent=1)


# ----------------------------------------------------------------- discover

def discover_gov(sources):
    for blog, hint in GOV_BLOGS.items():
        for q in GOV_QUERIES:
            for page in (1, 2):
                url = f"https://{blog}/page/{page}/?s={requests.utils.quote(q)}" if page > 1 else f"https://{blog}/?s={requests.utils.quote(q)}"
                r = _get(url)
                if not r:
                    break
                soup = BeautifulSoup(r.text, "html.parser")
                links = 0
                for a in soup.select("h2 a[href], h3 a[href]"):
                    href = a["href"].split("#")[0]
                    if blog not in href or not re.search(r"/20\d\d/\d\d/\d\d/", href):
                        continue
                    sid = _sid(href)
                    if sid not in sources:
                        sources[sid] = {"id": sid, "url": href, "title": a.get_text(" ", strip=True), "kind": "gov-blog",
                                        "publisher": blog, "domain_hint": hint, "license": OGL, "query": q}
                    links += 1
                if not links:
                    break
                time.sleep(0.4)
        print(f"  {blog}: {sum(1 for s in sources.values() if s['publisher'] == blog)} posts")


def discover_arxiv(sources, queries=None):
    ns = {"a": "http://www.w3.org/2005/Atom"}
    for q in queries or ARXIV_QUERIES:
        r = _get("https://export.arxiv.org/api/query", params={"search_query": q, "max_results": 25, "sortBy": "relevance"})
        time.sleep(3.1)  # arXiv asks for >=3s between API calls
        if not r:
            continue
        root = ET.fromstring(r.text)
        n = 0
        for e in root.findall("a:entry", ns):
            aid = e.find("a:id", ns).text.rsplit("/abs/", 1)[-1]
            aid_nov = re.sub(r"v\d+$", "", aid)
            url = f"https://arxiv.org/abs/{aid_nov}"
            sid = _sid(url)
            if sid in sources:
                continue
            sources[sid] = {"id": sid, "url": url, "arxiv": aid_nov, "kind": "arxiv",
                            "title": " ".join(e.find("a:title", ns).text.split()),
                            "abstract": " ".join(e.find("a:summary", ns).text.split()),
                            "published": e.find("a:published", ns).text[:10],
                            "authors": [x.find("a:name", ns).text for x in e.findall("a:author", ns)][:8],
                            "publisher": "arXiv", "query": q, "license": None}
            n += 1
        print(f"  arXiv [{q[:50]}]: +{n}")


# -------------------------------------------------------------------- fetch

def _gov_text(html):
    soup = BeautifulSoup(html, "html.parser")
    body = soup.select_one(".entry-content") or soup.select_one("article")
    if not body:
        return None, None
    for bad in body.select("script, style, .sharedaddy, .govuk-related-items, nav, form, .comments"):
        bad.decompose()
    blocks = []
    for el in body.find_all(["h2", "h3", "h4", "p", "li", "blockquote"]):
        t = el.get_text(" ", strip=True)
        if t and not (el.name in ("p", "li") and el.find_parent("blockquote")):
            blocks.append(("## " if el.name in ("h2", "h3", "h4") else "> " if el.name == "blockquote" else "") + t)
    meta = soup.select_one("time[datetime]")
    return "\n".join(blocks), (meta["datetime"][:10] if meta else None)


def _arxiv_license(aid):
    r = _get(f"https://arxiv.org/abs/{aid}")
    if not r:
        return None
    m = re.search(r'href="(https?://(?:creativecommons\.org|arxiv\.org)/licenses?/[^"]+|http://creativecommons\.org/publicdomain/zero/1\.0/)"', r.text)
    return m.group(1) if m else "arXiv non-exclusive licence (no reuse grant)"


def _arxiv_text(aid):
    r = _get(f"https://arxiv.org/html/{aid}")
    if not r:
        return None
    soup = BeautifulSoup(r.text, "html.parser")
    for bad in soup.select("script, style, .ltx_bibliography, .ltx_page_footer, nav, .ltx_note, figure.ltx_table"):
        bad.decompose()
    out, keep = [], False
    for el in soup.select("h2, h3, h4, p, li, blockquote"):
        t = el.get_text(" ", strip=True)
        if el.name in ("h2", "h3", "h4"):
            low = t.lower()
            # keep findings-bearing sections; skip related work / method boilerplate
            keep = not re.search(r"related work|background|reference|acknowledg|appendix|limitation|ethic|method|procedure|recruit", low) or re.search(r"finding|result", low)
            if keep:
                out.append("## " + t)
        elif keep and t:
            out.append(t)
    text = "\n".join(out)
    return text if len(text) > 2000 else None


SKIP_TITLE = re.compile(r"\b(job|hiring|recruit|vacanc|conference|meetup|podcast|weeknotes?|awards?|apprentice|career|"
                        r"cloud|migrat|infrastructure|devops|security|procurement|spending|contract|budget|"
                        r"community of practice|day in the life|meet the|welcome|celebrat|anniversary)\b", re.I)


def _fetch_one(s):
    """Fetch + clean one source. Returns (source, text|None)."""
    if s["kind"] == "gov-blog":
        r = _get(s["url"])
        if not r:
            s["skip"] = "unreachable"; return s, None
        text, dt = _gov_text(r.text)
        if not text:
            s["skip"] = "no article body"; return s, None
        s["published"] = dt
        return s, text
    lic = _arxiv_license(s["arxiv"])
    s["license"] = lic
    if not lic or not any(k in lic for k in OK_LICENSES):
        s["skip"] = "licence does not allow reuse"; return s, None
    text = _arxiv_text(s["arxiv"])
    if not text:
        s["skip"] = "no HTML full text"; return s, None
    return s, text


def fetch(sources, limit_arxiv=60):
    from concurrent.futures import ThreadPoolExecutor
    os.makedirs(TEXT, exist_ok=True)
    todo = []
    for s in sources.values():
        if s.get("fetched") or s.get("skip"):
            continue
        if SKIP_TITLE.search(s["title"]):
            s["skip"] = "title not about users (pre-filter)"; continue
        todo.append(s)
    gov = [s for s in todo if s["kind"] == "gov-blog"]
    ax = [s for s in todo if s["kind"] == "arxiv"]
    with ThreadPoolExecutor(8) as ex:  # gov.uk blogs: modest parallelism
        results = list(ex.map(_fetch_one, gov))
    with ThreadPoolExecutor(2) as ex:  # arXiv: be gentle
        results += list(ex.map(_fetch_one, ax))
    for s, text in results:
        if not text:
            continue
        signal = len(re.findall(r"\b(participants?|users? (?:told|said|struggled|found|expected|thought|were|didn)|interviewees?|respondents?|P\d{1,2}\b|we (?:saw|observed|found|learned|heard))", text, re.I))
        quotes = len(re.findall(r"[“\"][^”\"]{15,300}[”\"]", text))
        s.update({"fetched": str(date.today()), "chars": len(text), "signal": signal, "quotes": quotes})
        with open(os.path.join(TEXT, s["id"] + ".txt"), "w", encoding="utf-8") as f:
            f.write(text)
    save_sources(sources)


def _fetch_old(sources, limit_arxiv=60):
    os.makedirs(TEXT, exist_ok=True)
    n_ax = sum(1 for s in sources.values() if s["kind"] == "arxiv" and s.get("fetched"))
    for s in sources.values():
        path = os.path.join(TEXT, s["id"] + ".txt")
        if s.get("fetched") or s.get("skip"):
            continue
        if s["kind"] == "gov-blog":
            r = _get(s["url"])
            if not r:
                s["skip"] = "unreachable"; continue
            text, dt = _gov_text(r.text)
            if not text:
                s["skip"] = "no article body"; continue
            s["published"] = dt
        else:
            if n_ax >= limit_arxiv:
                continue
            lic = _arxiv_license(s["arxiv"])
            s["license"] = lic
            if not lic or not any(k in lic for k in OK_LICENSES):
                s["skip"] = "licence does not allow reuse"; time.sleep(1); continue
            text = _arxiv_text(s["arxiv"])
            time.sleep(1.5)
            if not text:
                s["skip"] = "no HTML full text"; continue
            n_ax += 1
        # cheap pre-filter: the text must describe observed people, not just process
        signal = len(re.findall(r"\b(participants?|users? (?:told|said|struggled|found|expected|thought|were|didn)|interviewees?|respondents?|P\d{1,2}\b|we (?:saw|observed|found|learned|heard))", text, re.I))
        quotes = len(re.findall(r"[“\"][^”\"]{15,300}[”\"]", text))
        s.update({"fetched": str(date.today()), "chars": len(text), "signal": signal, "quotes": quotes})
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
        time.sleep(0.3)
    save_sources(sources)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "all"
    src = load_sources()
    if cmd in ("discover", "all"):
        print("Discovering GOV.UK blogs…"); discover_gov(src); save_sources(src)
        print("Discovering arXiv…"); discover_arxiv(src); save_sources(src)
    if cmd == "discover2":
        print("Discovering arXiv (round 2: domain gaps)…"); discover_arxiv(src, ARXIV_QUERIES_2); save_sources(src)
    if cmd in ("fetch", "all", "discover2"):
        print("Fetching…"); fetch(src)
    kinds = {}
    for s in src.values():
        k = (s["kind"], "fetched" if s.get("fetched") else s.get("skip", "pending"))
        kinds[k] = kinds.get(k, 0) + 1
    print(json.dumps({f"{a}/{b}": c for (a, b), c in sorted(kinds.items())}, indent=1))
