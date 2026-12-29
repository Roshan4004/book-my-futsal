"""Helpers for management commands that start background threads."""
import threading
import time


def wait_for_background_threads(timeout=90):
    """
    Wait for emails and push notifications started in daemon threads.

    A web worker stays alive long enough for them to finish. A cron command exits
    as soon as it is done, which would kill them halfway. Threads may start further
    threads, so this repeats until none are left or the timeout passes.

    Returns True if everything finished in time.
    """
    deadline = time.monotonic() + timeout
    while True:
        others = [t for t in threading.enumerate() if t is not threading.current_thread()]
        if not others:
            return True
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            return False
        others[0].join(min(remaining, 1))
