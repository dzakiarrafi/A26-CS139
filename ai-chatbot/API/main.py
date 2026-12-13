"""ASGI entrypoint for `uvicorn main:app`."""

from __future__ import annotations

from pathlib import Path
import sys

API_DIR = Path(__file__).resolve().parent
if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))

from app.main import app, create_app  # noqa: E402

__all__ = ["app", "create_app"]
