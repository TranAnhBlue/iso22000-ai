"""Thread-safe once-per-process guard for idempotent startup/seed routines."""

from __future__ import annotations

import threading
from typing import Callable


class OnceGuard:
    """Ensures an initialization/seed function executes at most once per process."""

    def __init__(self) -> None:
        self._done = False
        self._lock = threading.Lock()

    def run(self, fn: Callable[[], None]) -> bool:
        """Execute `fn` if not yet executed. Returns True if `fn` ran in this call."""
        if self._done:
            return False
        with self._lock:
            if self._done:
                return False
            fn()
            self._done = True
            return True

    def reset(self) -> None:
        """Reset guard state (useful for unit tests)."""
        with self._lock:
            self._done = False
