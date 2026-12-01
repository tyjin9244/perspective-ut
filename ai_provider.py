"""
Which model answers PERSPECTIVE's AI calls.

  GEMINI_API_KEY set           -> Google Gemini (Flash, multimodal)   [default when the key exists]
  otherwise                    -> Claude (local Claude Code login or ANTHROPIC_API_KEY)
  AI_PROVIDER=claude|gemini    -> force one

The key is read from the server environment only (.env.local locally, Vercel env vars in
production). It is never sent to the browser and never written to a tracked file.
"""
from __future__ import annotations

import base64
import os
import re
import threading
import time

_client = None
_model = None
_lock = threading.Lock()

# Flash = fast and image-capable. Override with GEMINI_MODEL if Google renames/retires it.
DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"
# Thinking tokens per effort level ("low" keeps live reactions fast).
THINKING = {"low": 0, "medium": 1024, "high": 4096}


def provider() -> str:
    forced = (os.environ.get("AI_PROVIDER") or "").strip().lower()
    if forced in ("claude", "gemini"):
        return forced
    return "gemini" if os.environ.get("GEMINI_API_KEY") else "claude"


def gemini_model() -> str:
    return _model or os.environ.get("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL


def _gclient():
    global _client
    with _lock:
        if _client is None:
            key = os.environ.get("GEMINI_API_KEY")
            if not key:
                raise RuntimeError("GEMINI_API_KEY is not set.")
            from google import genai
            _client = genai.Client(api_key=key)
        return _client


def _resolve_flash_model(client) -> str | None:
    """If the configured model is gone, pick the newest stable Flash model this key can use."""
    best = None
    for m in client.models.list():
        name = (m.name or "").split("/")[-1]
        actions = getattr(m, "supported_actions", None) or []
        if "flash" not in name or any(x in name for x in ("lite", "image", "tts", "live", "audio", "exp", "preview", "embedding")):
            continue
        if actions and "generateContent" not in actions:
            continue
        ver = [int(x) for x in re.findall(r"\d+", name)[:2]] or [0]
        if best is None or ver > best[0]:
            best = (ver, name)
    return best[1] if best else None


def _parts(content: list):
    """Anthropic-style content blocks -> Gemini parts (same prompts work for both providers)."""
    from google.genai import types
    parts = []
    for b in content:
        if b.get("type") == "text":
            parts.append(types.Part.from_text(text=b["text"]))
        elif b.get("type") == "image":
            src = b["source"]
            parts.append(types.Part.from_bytes(data=base64.b64decode(src["data"]), mime_type=src.get("media_type", "image/png")))
    return parts


def gemini_text(system: str, content: list, effort: str = "low", max_tokens: int = 3000) -> str:
    """One JSON-mode call. Retries briefly on rate limits / overload."""
    global _model
    from google.genai import types, errors
    client = _gclient()
    budget = THINKING.get(effort, 0)

    def config(with_thinking=True):
        kw = dict(system_instruction=system, response_mime_type="application/json",
                  max_output_tokens=max_tokens + (budget if with_thinking else 0) + 512, temperature=0.8)
        if with_thinking:
            kw["thinking_config"] = types.ThinkingConfig(thinking_budget=budget)
        return types.GenerateContentConfig(**kw)

    parts = _parts(content)
    with_thinking = True
    for attempt in range(4):
        try:
            resp = client.models.generate_content(model=gemini_model(), contents=[types.Content(role="user", parts=parts)],
                                                  config=config(with_thinking))
            text = resp.text or ""
            if not text.strip():
                fb = getattr(resp, "prompt_feedback", None)
                if fb and getattr(fb, "block_reason", None):
                    raise ValueError("The model declined this request. Try rephrasing it.")
                raise ValueError("Gemini returned an empty response.")
            return text
        except errors.APIError as e:
            code = getattr(e, "code", 0) or 0
            msg = str(e).lower()
            if code == 404 and attempt == 0:  # model retired/renamed -> find the current Flash
                found = _resolve_flash_model(client)
                if found and found != gemini_model():
                    _model = found
                    continue
            if code == 400 and "thinking" in msg and with_thinking:  # model doesn't take a budget
                with_thinking = False
                continue
            if code in (429, 500, 503) and attempt < 3:
                time.sleep(1.5 * (attempt + 1) + (2 if code == 429 else 0))
                continue
            raise
