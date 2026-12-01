from __future__ import annotations

import os
import json
import base64
import time
import threading
import subprocess
from datetime import datetime
from dotenv import load_dotenv
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import ai_provider as AI

import deus_client
from prompts import (
    SYSTEM_PROMPT_SINGLE,
    SYSTEM_PROMPT_AB,
    build_user_prompt_single,
    build_user_prompt_ab,
)

# Load environment variables
load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env.local'))  # local secrets (git-ignored)
load_dotenv()

# Initialize Flask app
# Only the frontend assets are public (the repo root also holds source and .env files).
app = Flask(__name__, static_folder='pw', static_url_path='/pw')
CORS(app)
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024  # 50MB max file size

# --- Feature flags (for hosted deploys) ---
def _deus_enabled() -> bool:
    """Figma-URL / Deus features need the `deus` CLI + internal network — off unless enabled."""
    return os.environ.get("DEUS_ENABLED", "").strip().lower() in ("1", "true", "yes", "on")


@app.route('/api/verify', methods=['GET'])
def verify_password():
    """No access gate anymore; kept for compatibility."""
    return jsonify({"ok": True}), 200

# --- AI client: Google Gemini only (see ai_provider.py) ----------------------
# The classic analyzer endpoints below were written against a messages.create()
# interface; this small adapter serves them from Gemini so there is one AI path.
class _Resp:
    def __init__(self, text):
        self.content = [type("Block", (), {"text": text, "type": "text"})()]
        self.stop_reason = "end_turn"


class _Messages:
    @staticmethod
    def create(model=None, max_tokens=3000, system=None, messages=None, **_):
        sys_text = "\n\n".join(b.get("text", "") for b in system) if isinstance(system, list) else (system or "")
        return _Resp(AI.gemini_chat(sys_text, messages or [], max_tokens=min(int(max_tokens), 16000)))


class _GeminiClient:
    messages = _Messages()


def get_client() -> _GeminiClient:
    return _GeminiClient()


def build_system(prompt: str | None = None) -> list:
    return [{"type": "text", "text": prompt}] if prompt else []


# Model selection
CLAUDE_MODEL = AI.gemini_model()  # name kept for the classic endpoints; always the Gemini model
MAX_TOKENS = 20000  # Room for the full analysis plus the ut_plan section


def parse_claude_response(raw_response: str) -> dict:
    """
    Parse Claude's JSON response, handling markdown code blocks and malformed JSON.
    """
    raw_response = raw_response.strip()

    # Remove markdown code blocks if present (```json { ... }```)
    if raw_response.startswith('```'):
        # Find the first newline (after the opening ```)
        first_newline = raw_response.find('\n')
        if first_newline != -1:
            raw_response = raw_response[first_newline + 1:]
        else:
            # No newline found, try to find where JSON starts
            json_start = raw_response.find('{')
            if json_start != -1:
                raw_response = raw_response[json_start:]
            else:
                json_start = raw_response.find('[')
                if json_start != -1:
                    raw_response = raw_response[json_start:]

        # Remove the closing ```
        last_backticks = raw_response.rfind('```')
        if last_backticks != -1:
            raw_response = raw_response[:last_backticks]

    raw_response = raw_response.strip()

    # Try to find valid JSON boundaries
    json_start = raw_response.find('{')
    if json_start == -1:
        json_start = raw_response.find('[')

    if json_start != -1:
        raw_response = raw_response[json_start:]

        # Find matching closing brace/bracket by counting nesting
        brace_count = 0
        bracket_count = 0
        json_end = -1

        for i, char in enumerate(raw_response):
            if char == '{':
                brace_count += 1
            elif char == '}':
                brace_count -= 1
                if brace_count == 0:
                    json_end = i + 1
                    break
            elif char == '[':
                bracket_count += 1
            elif char == ']':
                bracket_count -= 1
                if bracket_count == 0 and brace_count == 0:
                    json_end = i + 1
                    break

        if json_end != -1:
            raw_response = raw_response[:json_end]
        else:
            # If matching brackets not found, use the fallback method
            last_brace = raw_response.rfind('}')
            last_bracket = raw_response.rfind(']')
            json_end = max(last_brace, last_bracket)
            if json_end != -1:
                raw_response = raw_response[:json_end + 1]

    try:
        return json.loads(raw_response)
    except json.JSONDecodeError as e:
        # Try to fix common issues
        try:
            # Fix 1: Replace smart quotes with regular quotes
            fixed = raw_response.replace('\u201c', '"').replace('\u201d', '"').replace('\u2018', "'").replace('\u2019', "'")

            # Fix 2: Escape literal newlines/tabs inside JSON string values
            # Claude sometimes writes actual newline characters inside strings instead of \n
            import re
            def escape_string_contents(m):
                # Escape literal control characters inside quoted strings
                s = m.group(0)
                s = s[1:-1]  # Strip surrounding quotes
                s = s.replace('\\', '\\\\')  # Must be first
                s = s.replace('"', '\\"')
                s = s.replace('\n', '\\n')
                s = s.replace('\r', '\\r')
                s = s.replace('\t', '\\t')
                return '"' + s + '"'

            # Only apply if first attempt failed
            try:
                return json.loads(fixed)
            except json.JSONDecodeError:
                # Use regex to find and fix unescaped newlines inside JSON strings
                # This pattern matches JSON strings (handles escaped quotes inside)
                fixed2 = re.sub(
                    r'"((?:[^"\\]|\\.)*)"',
                    lambda m: '"' + m.group(1).replace('\n', '\\n').replace('\r', '\\r').replace('\t', '\\t') + '"',
                    fixed,
                    flags=re.DOTALL
                )
                return json.loads(fixed2)
        except Exception:
            raise ValueError(f"Invalid JSON from the model: {str(e)}\nRaw (first 1000 chars): {raw_response[:1000]}")


def resolve_image_to_base64(image_file=None, deus_url=None) -> tuple[str, str]:
    """
    Resolve image to base64 encoding.

    Args:
        image_file: werkzeug FileStorage object (multipart upload)
        deus_url: Deus project URL string

    Returns:
        (base64_data, media_type) tuple

    Raises:
        ValueError: If neither or both parameters provided, or resolution fails
    """
    if not image_file and not deus_url:
        raise ValueError("Either image file or deus_url required")

    if image_file and deus_url:
        raise ValueError("Provide only one of image or deus_url, not both")

    if image_file:
        # Read uploaded file
        data = image_file.read()
        if not data:
            raise ValueError("Uploaded file is empty")

        media_type = image_file.content_type or "image/png"
        return base64.b64encode(data).decode('utf-8'), media_type

    else:  # deus_url
        if not _deus_enabled():
            raise ValueError("Figma URL isn't available on this deployment — upload a PNG or JPG instead.")
        # Export from Deus
        try:
            png_path = deus_client.export_image(deus_url)
            with open(png_path, 'rb') as f:
                data = f.read()

            # Cleanup temp file
            deus_client.cleanup_temp_file(png_path)

            return base64.b64encode(data).decode('utf-8'), "image/png"

        except Exception as e:
            raise ValueError(f"Failed to export image from Deus: {str(e)}")


def call_claude_vision_single(
    base64_image: str,
    media_type: str,
    deus_description: str = "",
    screen_context: str = ""
) -> dict:
    """
    Call Claude vision API for single screen analysis.

    Returns:
        Parsed JSON response from Claude
    """
    user_prompt = build_user_prompt_single(deus_description, screen_context)

    messages = [
        {
            "role": "user",
            "content": [
                {
                    "type": "image",
                    "source": {
                        "type": "base64",
                        "media_type": media_type,
                        "data": base64_image,
                    },
                },
                {
                    "type": "text",
                    "text": user_prompt,
                },
            ],
        }
    ]

    client = get_client()
    response = client.messages.create(
        model=CLAUDE_MODEL,
        max_tokens=MAX_TOKENS,
        system=build_system(SYSTEM_PROMPT_SINGLE),
        messages=messages,
    )

    # Retry with concise instruction if response was cut off
    if response.stop_reason == "max_tokens":
        retry_messages = messages + [
            {"role": "assistant", "content": response.content[0].text},
            {"role": "user", "content": "The JSON was cut off. Reply again with complete JSON only, keeping each field shorter."},
        ]
        response = client.messages.create(
            model=CLAUDE_MODEL,
            max_tokens=MAX_TOKENS,
            system=build_system(SYSTEM_PROMPT_SINGLE),
            messages=retry_messages,
        )

    raw_response = response.content[0].text

    try:
        return parse_claude_response(raw_response)
    except (json.JSONDecodeError, ValueError) as e:
        raise ValueError(f"The model returned invalid JSON: {str(e)}\nRaw: {raw_response[:500]}")


def call_claude_vision_ab(
    base64_image_a: str,
    media_type_a: str,
    base64_image_b: str,
    media_type_b: str,
    label_a: str,
    label_b: str,
    deus_description_a: str = "",
    deus_description_b: str = "",
    screen_context: str = "",
) -> dict:
    """
    Call Claude vision API for A/B comparison (both images in one message).

    Returns:
        Parsed JSON response from Claude
    """
    user_prompt = build_user_prompt_ab(
        deus_description_a,
        deus_description_b,
        label_a,
        label_b,
        screen_context,
    )

    messages = [
        {
            "role": "user",
            "content": [
                {
                    "type": "text",
                    "text": f"{user_prompt}\n\nImages:\n[Image A: {label_a}]",
                },
                {
                    "type": "image",
                    "source": {
                        "type": "base64",
                        "media_type": media_type_a,
                        "data": base64_image_a,
                    },
                },
                {
                    "type": "text",
                    "text": f"[Image B: {label_b}]",
                },
                {
                    "type": "image",
                    "source": {
                        "type": "base64",
                        "media_type": media_type_b,
                        "data": base64_image_b,
                    },
                },
            ],
        }
    ]

    client = get_client()
    response = client.messages.create(
        model=CLAUDE_MODEL,
        max_tokens=MAX_TOKENS,
        system=build_system(SYSTEM_PROMPT_AB),
        messages=messages,
    )

    # Retry with concise instruction if response was cut off
    if response.stop_reason == "max_tokens":
        retry_messages = messages + [
            {"role": "assistant", "content": response.content[0].text},
            {"role": "user", "content": "The JSON was cut off. Reply again with complete JSON only, keeping each field shorter."},
        ]
        response = client.messages.create(
            model=CLAUDE_MODEL,
            max_tokens=MAX_TOKENS,
            system=build_system(SYSTEM_PROMPT_AB),
            messages=retry_messages,
        )

    raw_response = response.content[0].text

    try:
        return parse_claude_response(raw_response)
    except (json.JSONDecodeError, ValueError) as e:
        raise ValueError(f"The model returned invalid JSON: {str(e)}\nRaw: {raw_response[:500]}")


# Routes

@app.route('/', methods=['GET'])
def index():
    """PERSPECTIVE — the research village."""
    return send_from_directory('.', 'index.html')


@app.route('/classic', methods=['GET'])
@app.route('/classic.html', methods=['GET'])
def classic():
    """The original UT Agent report workflow (embedded in the Research Archive)."""
    return send_from_directory('.', 'classic.html')


@app.route('/api/health', methods=['GET'])
def health():
    """Health check endpoint."""
    return jsonify({"status": "ok"}), 200


def classify_error(e):
    """Map an exception to (code, user-facing message, http status)."""
    if isinstance(e, AI.AIError):
        return (e.code, e.message, e.status)
    msg = str(e)
    low = msg.lower()
    if "could not process image" in low or "request_too_large" in low:
        return ("image", "Couldn't read that image. Try a different PNG or JPG screenshot.", 400)
    if "invalid json" in low or "returned invalid" in low:
        return ("parse", "Gemini's answer came back malformed. Try again.", 502)
    if isinstance(e, ValueError):
        return ("input", msg, 400)
    return ("server", f"Server error ({type(e).__name__}). Try again in a moment.", 500)


@app.route('/api/analyze-single', methods=['POST'])
def analyze_single():
    """
    Analyze a single screen design.

    Form data:
    - image: optional file upload (PNG/JPG)
    - deus_url: optional Deus URL string
    - screen_context: optional description of screen purpose
    """
    try:
        # Get inputs
        image_file = request.files.get('image')
        deus_url = request.form.get('deus_url', '').strip()
        screen_context = request.form.get('screen_context', '').strip()

        if not image_file and not deus_url:
            return jsonify({"error": "Add an image or a Deus URL to analyze.", "code": "input"}), 400

        # Resolve image
        base64_image, media_type = resolve_image_to_base64(image_file, deus_url)

        # Get deus description if deus_url provided
        deus_description = ""
        if deus_url and _deus_enabled():
            deus_description = deus_client.describe_screen(deus_url)

        # Call Claude
        result = call_claude_vision_single(
            base64_image,
            media_type,
            deus_description,
            screen_context,
        )
        result["_meta"] = {"model": CLAUDE_MODEL, "generated_at": datetime.now().astimezone().isoformat()}

        return jsonify(result), 200

    except Exception as e:
        code, message, status = classify_error(e)
        return jsonify({"error": message, "code": code}), status


@app.route('/api/analyze-ab', methods=['POST'])
def analyze_ab():
    """
    Analyze two screens (A/B comparison).

    Form data:
    - image_a: optional file upload
    - deus_url_a: optional Deus URL
    - image_b: optional file upload
    - deus_url_b: optional Deus URL
    - label_a: optional label (default "Variant A")
    - label_b: optional label (default "Variant B")
    - screen_context: optional description
    """
    try:
        # Get inputs
        image_file_a = request.files.get('image_a')
        deus_url_a = request.form.get('deus_url_a', '').strip()
        image_file_b = request.files.get('image_b')
        deus_url_b = request.form.get('deus_url_b', '').strip()
        label_a = request.form.get('label_a', 'Variant A').strip()
        label_b = request.form.get('label_b', 'Variant B').strip()
        screen_context = request.form.get('screen_context', '').strip()

        if not image_file_a and not deus_url_a:
            return jsonify({"error": "Add an image or Deus URL for Option A.", "code": "input"}), 400

        if not image_file_b and not deus_url_b:
            return jsonify({"error": "Add an image or Deus URL for Option B.", "code": "input"}), 400

        # Resolve both images
        base64_image_a, media_type_a = resolve_image_to_base64(image_file_a, deus_url_a)
        base64_image_b, media_type_b = resolve_image_to_base64(image_file_b, deus_url_b)

        # Get deus descriptions
        deus_description_a = ""
        if deus_url_a and _deus_enabled():
            deus_description_a = deus_client.describe_screen(deus_url_a)

        deus_description_b = ""
        if deus_url_b and _deus_enabled():
            deus_description_b = deus_client.describe_screen(deus_url_b)

        # Call Claude
        result = call_claude_vision_ab(
            base64_image_a,
            media_type_a,
            base64_image_b,
            media_type_b,
            label_a,
            label_b,
            deus_description_a,
            deus_description_b,
            screen_context,
        )
        result["_meta"] = {"model": CLAUDE_MODEL, "generated_at": datetime.now().astimezone().isoformat()}

        return jsonify(result), 200

    except Exception as e:
        code, message, status = classify_error(e)
        return jsonify({"error": message, "code": code}), status


@app.route('/api/suggest-title', methods=['POST'])
def suggest_title():
    """
    Suggest a title for an image by analyzing it with Claude Vision.

    Form data:
    - image: image file (required)
    """
    try:
        image_file = request.files.get('image')

        if not image_file:
            return jsonify({"error": "Image file required"}), 400

        # Read and encode image
        image_data = image_file.read()
        base64_image = base64.b64encode(image_data).decode('utf-8')

        # Determine media type
        content_type = image_file.content_type or 'image/png'
        if 'jpeg' in content_type or 'jpg' in content_type:
            media_type = 'image/jpeg'
        else:
            media_type = 'image/png'

        # Call Claude to suggest a title
        response = get_client().messages.create(
            model=CLAUDE_MODEL,
            max_tokens=100,
            system=build_system(),
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": media_type,
                                "data": base64_image,
                            },
                        },
                        {
                            "type": "text",
                            "text": "Give this screen a short 2-4 word title in English. Examples: 'Pension sign-up', 'Returns check', 'Fund comparison'. Return only the title, nothing else."
                        }
                    ],
                }
            ],
        )

        title = response.content[0].text.strip()
        return jsonify({"title": title}), 200

    except Exception as e:
        code, message, status = classify_error(e)
        return jsonify({"error": message, "code": code}), status


@app.route('/api/suggest-goal', methods=['POST'])
def suggest_goal():
    """
    Read a screen image and propose its main goal (one short phrase) to prefill the
    "Screen goal" field.

    Form data:
    - image: image file (required)
    """
    try:
        image_file = request.files.get('image')
        if not image_file:
            return jsonify({"error": "Image file required", "code": "input"}), 400

        image_data = image_file.read()
        base64_image = base64.b64encode(image_data).decode('utf-8')
        content_type = image_file.content_type or 'image/png'
        media_type = 'image/jpeg' if ('jpeg' in content_type or 'jpg' in content_type) else 'image/png'

        response = get_client().messages.create(
            model=CLAUDE_MODEL,
            max_tokens=60,
            system=build_system(),
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": media_type,
                                "data": base64_image,
                            },
                        },
                        {
                            "type": "text",
                            "text": "In one short English phrase (about 5-10 words), state this screen's main goal — what it wants the user to do or understand. Reply with only the phrase, no trailing period. Example: 'Encourage pension sign-up'.",
                        },
                    ],
                }
            ],
        )

        goal = response.content[0].text.strip().rstrip(".")
        return jsonify({"goal": goal}), 200

    except Exception as e:
        code, message, status = classify_error(e)
        return jsonify({"error": message, "code": code}), status


@app.route('/api/regenerate-section', methods=['POST'])
def regenerate_section():
    """
    Regenerate a single section (redesign / ut_plan) of an existing analysis,
    using the original screen image(s) plus an optional screen goal.

    Form data:
    - section: 'redesign' | 'ut_plan'
    - type: 'single' | 'ab'
    - screen_context: optional goal
    - image (single)  OR  image_a + image_b (ab)
    """
    try:
        section = request.form.get('section', '')
        rtype = request.form.get('type', 'single')
        context = request.form.get('screen_context', '').strip()
        if section not in ('redesign', 'ut_plan'):
            return jsonify({"error": "Unknown section.", "code": "input"}), 400

        content = []
        if rtype == 'ab':
            ia, ib = request.files.get('image_a'), request.files.get('image_b')
            if not ia or not ib:
                return jsonify({"error": "Both screen images are required.", "code": "input"}), 400
            for label, f in (("A", ia), ("B", ib)):
                b64 = base64.b64encode(f.read()).decode('utf-8')
                mt = 'image/jpeg' if (f.content_type and 'jpe' in f.content_type) else 'image/png'
                content.append({"type": "text", "text": f"[Screen {label}]"})
                content.append({"type": "image", "source": {"type": "base64", "media_type": mt, "data": b64}})
            system = build_system(SYSTEM_PROMPT_AB)
        else:
            f = request.files.get('image')
            if not f:
                return jsonify({"error": "The screen image is required.", "code": "input"}), 400
            b64 = base64.b64encode(f.read()).decode('utf-8')
            mt = 'image/jpeg' if (f.content_type and 'jpe' in f.content_type) else 'image/png'
            content.append({"type": "image", "source": {"type": "base64", "media_type": mt, "data": b64}})
            system = build_system(SYSTEM_PROMPT_SINGLE)

        instr = f"Regenerate ONLY the `{section}` part of your analysis for this screen"
        if rtype == 'ab':
            instr += " (comparing the two screens)"
        instr += ".\n"
        if context:
            instr += f"Screen goal: {context}\n"
        instr += (
            f'Respond with valid JSON containing exactly one top-level key "{section}", '
            "following the same schema for that field defined in the system prompt. "
            "No other keys, no commentary. Write all text in English. Make it a fresh take."
        )
        content.append({"type": "text", "text": instr})

        response = get_client().messages.create(
            model=CLAUDE_MODEL,
            max_tokens=MAX_TOKENS,
            system=system,
            messages=[{"role": "user", "content": content}],
        )
        parsed = parse_claude_response(response.content[0].text)
        if isinstance(parsed, dict) and section not in parsed:
            parsed = {section: parsed}  # model returned the object directly
        return jsonify({section: parsed[section]}), 200

    except Exception as e:
        code, message, status = classify_error(e)
        return jsonify({"error": message, "code": code}), status


TRANSLATE_SYSTEM = (
    "You translate a UX-analysis JSON object from Korean into natural, conversational English.\n"
    "Rules:\n"
    "- Return ONLY the same JSON object, with the exact same structure and keys.\n"
    "- Translate every Korean text value into clear, plain English, like explaining to a coworker.\n"
    "- Translate dimension_comparison keys (the dimension names) to English too.\n"
    "- Do NOT change numbers, booleans, ids, or enum values (high/medium/low, A/B/tie).\n"
    "- Leave values that are already English unchanged.\n"
    "- No emoji and no special symbols. Output valid JSON only, no markdown, no commentary."
)


@app.route('/api/translate', methods=['POST'])
def translate_result():
    """Translate a stored analysis result object to English."""
    try:
        payload = request.get_json(silent=True) or {}
        data = payload.get('data')
        if data is None:
            return jsonify({"error": "Missing 'data'"}), 400

        source = json.dumps(data, ensure_ascii=False)
        response = get_client().messages.create(
            model=CLAUDE_MODEL,
            max_tokens=MAX_TOKENS,
            system=build_system(TRANSLATE_SYSTEM),
            messages=[{
                "role": "user",
                "content": "Translate this analysis JSON to English:\n\n" + source,
            }],
        )
        translated = parse_claude_response(response.content[0].text)
        return jsonify(translated), 200

    except Exception as e:
        code, message, status = classify_error(e)
        return jsonify({"error": message, "code": code}), status


from perspective import bp as perspective_bp  # noqa: E402
app.register_blueprint(perspective_bp)


# --- AI call gate: every endpoint that calls Gemini passes through here -------
# Cost = Gemini calls the request will make. React makes one call per resident.
AI_ENDPOINTS = {
    "/api/p/understand": "understand", "/api/p/residents": "residents", "/api/p/react": "react",
    "/api/p/interview": "interview", "/api/p/insight": "insight", "/api/p/compare": "compare",
    "/api/p/mentor": "mentor", "/api/p/parse": "parse", "/api/p/redesign": "redesign",
    "/api/analyze-single": "classic", "/api/analyze-ab": "classic", "/api/suggest-title": "classic",
    "/api/suggest-goal": "classic", "/api/regenerate-section": "classic", "/api/translate": "classic",
}


def _visitor_id() -> str:
    fwd = request.headers.get("x-forwarded-for", "") or request.headers.get("x-real-ip", "")
    return (fwd.split(",")[0].strip() or request.remote_addr or "unknown")[:64]


@app.before_request
def _ai_gate():
    label = AI_ENDPOINTS.get(request.path)
    if not label or request.method != "POST":
        return None
    cost = 1
    if label == "react":
        body = request.get_json(silent=True) or {}
        cost = max(1, len(body.get("residents") or []))
    elif label == "classic" and request.path.startswith("/api/analyze"):
        cost = 2  # may continue a cut-off answer once
    AI.begin_request(label)
    try:
        AI.Limits.take(_visitor_id(), cost)
    except AI.AIError as e:
        return jsonify({"error": e.message, "code": e.code}), e.status
    return None


@app.after_request
def _ai_usage(resp):
    if AI_ENDPOINTS.get(request.path) and request.method == "POST":
        u = AI.request_usage()
        resp.headers["X-AI-Model"] = u["model"]
        resp.headers["X-AI-Calls"] = str(u["calls"])
        resp.headers["X-AI-Input-Tokens"] = str(u["input_tokens"])
        resp.headers["X-AI-Output-Tokens"] = str(u["output_tokens"])
        resp.headers["Access-Control-Expose-Headers"] = "X-AI-Model, X-AI-Calls, X-AI-Input-Tokens, X-AI-Output-Tokens"
    return resp


if __name__ == '__main__':
    # No auto-reloader: a reload mid-request made the browser think the server was down.
    app.run(debug=os.environ.get('FLASK_DEBUG') == '1', use_reloader=False, threaded=True, host='localhost', port=int(os.environ.get('PORT', 5001)))
