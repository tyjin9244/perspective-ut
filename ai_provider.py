"""
Every AI call in PERSPECTIVE goes through this module, to Google Gemini only.

  GEMINI_API_KEY   required. Read from the server environment only (.env.local locally,
                   Vercel Environment Variables in production). Never sent to the browser.
  GEMINI_MODEL     optional override of the model (default below).
  GEMINI_FALLBACK_MODEL  cheaper model used only while the main one answers 503 "high demand" or is out of quota
                   (default gemini-3.5-flash-lite; set it empty to turn fallback off).

Cost controls (all here, so no endpoint can bypass them):
  - one main model; the only switch is to the cheaper fallback model while the main one is overloaded
    (a 503 is rejected before generation, so it isn't billed). After a 503 the main model is skipped
    for COOLDOWN seconds so every call doesn't wait through it again.
  - up to TWO retries, only for a transient 503/500 ("overloaded", not billed), with backoff; 429 is never retried
  - at most GEMINI_CONCURRENCY calls in flight per instance, so a room of residents doesn't burst
  - images are read at medium resolution by default (about half the image tokens of high);
    region mapping asks for high. Override with GEMINI_MEDIA_RES=low|medium|high
  - per-visitor and service-wide call budgets (see Limits)
  - every call's token usage is recorded (per request and totals at /api/p/usage)
"""
from __future__ import annotations

import base64
import contextvars
import os
import random
import threading
import time
from collections import defaultdict, deque

# Stable, image-capable Flash model (checked against this key's model list, Nov 2026).
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash"
DEFAULT_FALLBACK_MODEL = "gemini-3.5-flash-lite"
# Thinking tokens per effort level ("low" keeps live reactions fast and cheap). Thinking is billed as output.
THINKING = {"low": 0, "medium": 512, "high": 1024}
MEDIA_DEFAULT = (os.environ.get("GEMINI_MEDIA_RES") or "medium").strip().lower()
RETRY_WAITS = (1.5, 3.0)  # pauses between attempts on an overloaded model
COOLDOWN = 90  # seconds to go straight to the fallback after the main model was overloaded
_busy_until = 0.0
_inflight = threading.BoundedSemaphore(int(os.environ.get("GEMINI_CONCURRENCY", "4")))

_client = None
_lock = threading.Lock()
_PLAIN: set = set()  # models that reject the optional settings (thinking budget, media resolution); learned from an unbilled 400


class AIError(Exception):
    """A failure with a clear cause the UI can show: code, message, HTTP status."""

    def __init__(self, code: str, message: str, status: int):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


def provider() -> str:
    return "gemini"


def gemini_model() -> str:
    return (os.environ.get("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip()


def fallback_model() -> str:
    v = os.environ.get("GEMINI_FALLBACK_MODEL")
    return (DEFAULT_FALLBACK_MODEL if v is None else v).strip()


def _models() -> list:
    """Models to try in order: main, then fallback. While the main is cooling down, fallback first."""
    main, fb = gemini_model(), fallback_model()
    if not fb or fb == main:
        return [main]
    return [fb, main] if time.time() < _busy_until else [main, fb]


def key_present() -> bool:
    return bool((os.environ.get("GEMINI_API_KEY") or "").strip())


def _gclient():
    global _client
    with _lock:
        if _client is None:
            key = (os.environ.get("GEMINI_API_KEY") or "").strip()
            if not key:
                raise AIError("no_key", "The server has no Gemini API key. Set GEMINI_API_KEY (locally in .env.local, "
                                        "on Vercel under Settings > Environment Variables), then redeploy.", 503)
            from google import genai
            _client = genai.Client(api_key=key)
        return _client


# ------------------------------------------------------------------ limits
class Limits:
    """Call budgets. In memory: on Vercel each running instance keeps its own counters,
    so the service-wide numbers are per instance (Fluid Compute usually keeps one warm).
    Pair them with a budget alert in Google AI Studio / Cloud billing as the hard cap."""
    VISITOR_PER_HOUR = int(os.environ.get("AI_LIMIT_VISITOR_HOUR", "60"))
    SERVICE_PER_MINUTE = int(os.environ.get("AI_LIMIT_SERVICE_MINUTE", "30"))
    SERVICE_PER_DAY = int(os.environ.get("AI_LIMIT_SERVICE_DAY", "1000"))

    _lock = threading.Lock()
    _visitor: dict = defaultdict(deque)
    _minute: deque = deque()
    _day: deque = deque()

    @classmethod
    def take(cls, visitor: str, n: int = 1):
        """Reserve n calls for this visitor or raise AIError (nothing is sent to Gemini)."""
        now = time.time()
        with cls._lock:
            v = cls._visitor[visitor]
            for q, span in ((v, 3600), (cls._minute, 60), (cls._day, 86400)):
                while q and q[0] < now - span:
                    q.popleft()
            if len(v) + n > cls.VISITOR_PER_HOUR:
                wait = int(v[0] + 3600 - now) // 60 + 1 if v else 60
                raise AIError("visitor_limit", f"You've reached this demo's limit of {cls.VISITOR_PER_HOUR} AI calls per hour. "
                                               f"Try again in about {wait} min. The sample designs still work without AI calls.", 429)
            if len(cls._minute) + n > cls.SERVICE_PER_MINUTE:
                raise AIError("service_busy", "Many people are using the AI right now. Wait a minute and try again.", 429)
            if len(cls._day) + n > cls.SERVICE_PER_DAY:
                raise AIError("service_limit", "The demo's daily AI budget is used up. It resets within 24 hours. "
                                               "The sample designs still work without AI calls.", 429)
            for _ in range(n):
                v.append(now); cls._minute.append(now); cls._day.append(now)

    @classmethod
    def snapshot(cls):
        now = time.time()
        with cls._lock:
            return {"visitor_per_hour": cls.VISITOR_PER_HOUR, "service_per_minute": cls.SERVICE_PER_MINUTE,
                    "service_per_day": cls.SERVICE_PER_DAY,
                    "service_last_minute": sum(1 for t in cls._minute if t > now - 60),
                    "service_last_day": sum(1 for t in cls._day if t > now - 86400)}


# ------------------------------------------------------------------ usage
# Per request: the endpoint starts a list in this context var; every call appends its usage.
# Worker threads must run inside contextvars.copy_context() to share it (see perspective.py).
_request_usage: contextvars.ContextVar = contextvars.ContextVar("ai_usage", default=None)
_label: contextvars.ContextVar = contextvars.ContextVar("ai_label", default="other")
_totals_lock = threading.Lock()
TOTALS: dict = defaultdict(lambda: {"calls": 0, "failed": 0, "input_tokens": 0, "output_tokens": 0, "thinking_tokens": 0})


def begin_request(label: str):
    _label.set(label)
    _request_usage.set([])


def request_usage():
    calls = [c for c in (_request_usage.get() or []) if c.get("model")]  # failed attempts aren't billed
    used = sorted({c.get("model") for c in calls if c.get("model")}) or [gemini_model()]
    return {"calls": len(calls), "input_tokens": sum(c["in"] for c in calls), "output_tokens": sum(c["out"] for c in calls),
            "thinking_tokens": sum(c["think"] for c in calls), "model": ",".join(used)}


def totals():
    with _totals_lock:
        return {k: dict(v) for k, v in TOTALS.items()}


def _record(resp=None, ok=True, model=None):
    um = getattr(resp, "usage_metadata", None) if resp is not None else None
    rec = {"in": getattr(um, "prompt_token_count", 0) or 0, "out": getattr(um, "candidates_token_count", 0) or 0,
           "think": getattr(um, "thoughts_token_count", 0) or 0, "model": model if ok else None}
    calls = _request_usage.get()
    if calls is not None:
        calls.append(rec)
    with _totals_lock:
        t = TOTALS[_label.get()]
        t["calls"] += 1
        t["failed"] += 0 if ok else 1
        t["input_tokens"] += rec["in"]; t["output_tokens"] += rec["out"]; t["thinking_tokens"] += rec["think"]
    print(f"[gemini] {_label.get()} model={model or gemini_model()} ok={ok} in={rec['in']} out={rec['out']} think={rec['think']}", flush=True)


# ------------------------------------------------------------------ calls
def _parts(content: list):
    """Content blocks ({type: text|image}) -> Gemini parts."""
    from google.genai import types
    parts = []
    for b in content:
        if b.get("type") == "text":
            parts.append(types.Part.from_text(text=b["text"]))
        elif b.get("type") == "image":
            src = b["source"]
            parts.append(types.Part.from_bytes(data=base64.b64decode(src["data"]), mime_type=src.get("media_type", "image/png")))
    return parts


def _explain(e) -> AIError:
    """Turn a Gemini SDK error into a cause a person can act on."""
    code = getattr(e, "code", 0) or 0
    low = str(e).lower()
    m = gemini_model()
    if code in (400, 401, 403) and ("api key" in low or "api_key" in low or "permission" in low or "unauthenticated" in low):
        return AIError("bad_key", "Gemini rejected the API key. Check GEMINI_API_KEY on the server (Google AI Studio > API keys).", 401)
    if code == 404:
        return AIError("model", f"The Gemini model '{m}' isn't available to this key. Set GEMINI_MODEL to a current Flash model.", 502)
    if code == 429:
        import re
        wait = re.search(r"retry in ([\d.]+)(m|s)", low)
        when = ""
        if wait:
            mins = float(wait.group(1)) if wait.group(2) == "m" else float(wait.group(1)) / 60
            when = f" It resets in about {max(1, round(mins))} min."
        if "free_tier" in low or "free tier" in low:
            per = "day" if "per day" in low or "perday" in low else "minute"
            return AIError("quota_free", f"This Gemini API key is on Google's Free Tier and has used its requests per {per} "
                                         f"for {m}.{when} To lift the limit, enable billing for the key's project in Google AI Studio.", 429)
        return AIError("quota", f"Gemini's quota for this API key is used up for now (Google's limit, not the app's).{when}", 429)
    if code in (500, 503) or "unavailable" in low or "overloaded" in low:
        return AIError("overloaded", _BUSY, 503)
    if code == 400 and ("image" in low or "inline_data" in low):
        return AIError("image", "Gemini couldn't read that image. Try a PNG or JPG screenshot.", 400)
    return AIError("gemini", f"Gemini returned an error ({code or type(e).__name__}): {str(e)[:160]}", 502)


_BUSY = ("Google's Gemini servers are busy right now (this is on Google's side, not your quota). "
         "We already retried a few times. Wait a minute and try again.")


def _generate(system: str, contents, max_tokens: int, effort: str, json_mode: bool, media: str | None = None) -> str:
    from google.genai import types, errors
    client = _gclient()
    budget = THINKING.get(effort, 0)
    res = {"low": types.MediaResolution.MEDIA_RESOLUTION_LOW, "medium": types.MediaResolution.MEDIA_RESOLUTION_MEDIUM,
           "high": types.MediaResolution.MEDIA_RESOLUTION_HIGH}.get(media or MEDIA_DEFAULT)

    def cfg(model):
        kw = dict(system_instruction=system or None, max_output_tokens=max_tokens + budget + 512, temperature=0.8)
        if model not in _PLAIN:
            kw["thinking_config"] = types.ThinkingConfig(thinking_budget=budget)
            if res is not None:
                kw["media_resolution"] = res
        if json_mode:
            kw["response_mime_type"] = "application/json"
        return types.GenerateContentConfig(**kw)
    global _busy_until
    # Plan: main model, fallback model, then one more round of each after a pause. Only an
    # overloaded (503) or out-of-quota (429, quotas are per model) answer moves on; anything else is raised.
    models = _models()
    plan = models + models if len(models) > 1 else models * 3
    step, resp, used = 0, None, None
    while step < len(plan):
        model = plan[step]
        try:
            with _inflight:
                resp = client.models.generate_content(model=model, contents=contents, config=cfg(model))
            used = model
            break
        except errors.APIError as e:
            if getattr(e, "code", 0) == 400 and "invalid_argument" in str(e).lower() and model not in _PLAIN:
                _PLAIN.add(model)  # rejected before generation: not billed; retry without the optional settings
                continue
            _record(None, ok=False, model=model)
            err = _explain(e)
            if err.code not in ("overloaded", "quota", "quota_free"):
                raise err from e
            if err.code != "overloaded" and len(models) == 1:
                raise err from e  # quota on the only model: a retry can't help
            if model == gemini_model():  # skip the main model for a while: 90 s when busy, 10 min when out of quota
                _busy_until = time.time() + (COOLDOWN if err.code == "overloaded" else 600)
            if err.code != "overloaded":  # that model's quota is gone: drop it from the rest of the plan
                plan = plan[:step + 1] + [m for m in plan[step + 1:] if m != model]
                if step + 1 >= len(plan):
                    raise err from e
            step += 1
            if step < len(plan) and step % len(models) == 0:  # tried every model once: pause before the next round
                time.sleep(RETRY_WAITS[min(step // len(models) - 1, len(RETRY_WAITS) - 1)] + random.random())
        except Exception as e:  # network and similar
            _record(None, ok=False, model=model)
            raise AIError("network", f"Couldn't reach Gemini: {type(e).__name__}.", 502) from e
    if resp is None:
        raise AIError("overloaded", _BUSY, 503)
    _record(resp, model=used)
    text = resp.text or ""
    if not text.strip():
        fb = getattr(resp, "prompt_feedback", None)
        if fb and getattr(fb, "block_reason", None):
            raise AIError("blocked", "Gemini declined this request (safety filter). Try a different image or question.", 400)
        raise AIError("empty", "Gemini returned an empty answer. Try again.", 502)
    return text


def gemini_text(system: str, content: list, effort: str = "low", max_tokens: int = 3000, media: str | None = None) -> str:
    """One JSON-mode call with a single user turn. media: image detail (low|medium|high), default MEDIA_DEFAULT."""
    from google.genai import types
    return _generate(system, [types.Content(role="user", parts=_parts(content))], max_tokens, effort, True, media)


def gemini_chat(system: str, messages: list, max_tokens: int = 3000, json_mode: bool = False) -> str:
    """Multi-turn call; messages use {role: user|assistant, content: str|blocks}."""
    from google.genai import types
    contents = []
    for m in messages:
        c = m["content"]
        blocks = [{"type": "text", "text": c}] if isinstance(c, str) else c
        contents.append(types.Content(role="model" if m["role"] == "assistant" else "user", parts=_parts(blocks)))
    return _generate(system, contents, max_tokens, "low", json_mode)
