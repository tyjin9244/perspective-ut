"""Vercel serverless entry point.

Vercel's @vercel/python runtime serves the module-level WSGI `app`.
We add the repo root to sys.path so `from app import app` resolves when the
function runs from /var/task/api (app.py, prompts.py and the data files are
bundled via `includeFiles` in vercel.json).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import app  # noqa: E402,F401  (exposed for the Vercel Python runtime)
