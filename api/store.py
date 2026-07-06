"""
Lightweight thread-safe JSON persistence for API state.
State lives under output/state/ (gitignored, survives server restarts).
"""
from __future__ import annotations
import json
import threading
from pathlib import Path
from typing import Any

STATE_DIR = Path("output/state")

_locks: dict[str, threading.Lock] = {}
_locks_guard = threading.Lock()


def _lock_for(name: str) -> threading.Lock:
    with _locks_guard:
        if name not in _locks:
            _locks[name] = threading.Lock()
        return _locks[name]


def load(name: str, default: Any) -> Any:
    """Read output/state/{name}.json, returning default if missing/corrupt."""
    path = STATE_DIR / f"{name}.json"
    with _lock_for(name):
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (FileNotFoundError, json.JSONDecodeError):
            return default


def save(name: str, value: Any) -> None:
    """Atomically write output/state/{name}.json."""
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    path = STATE_DIR / f"{name}.json"
    tmp = path.with_suffix(".json.tmp")
    with _lock_for(name):
        tmp.write_text(json.dumps(value, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(path)


def mutate(name: str, default: Any, fn) -> Any:
    """Load → apply fn(state) → save → return new state. Atomic per store name."""
    lock = _lock_for(name)
    path = STATE_DIR / f"{name}.json"
    with lock:
        try:
            state = json.loads(path.read_text(encoding="utf-8"))
        except (FileNotFoundError, json.JSONDecodeError):
            state = default
        state = fn(state)
        STATE_DIR.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(state, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(path)
        return state
