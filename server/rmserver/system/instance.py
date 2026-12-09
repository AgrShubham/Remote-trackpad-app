"""Single-instance OS mutex / file lock enforcement."""

import ctypes
import os
import sys

from rmserver.config import MUTEX_NAME

if sys.platform != "win32":
    import fcntl
else:
    fcntl = None

_mutex_handle = None


def acquire_single_instance_mutex() -> bool:
    """Acquire an OS-level lock so only one server host runs at a time."""
    global _mutex_handle
    if sys.platform == "win32":
        try:
            error_already_exists = 183
            _mutex_handle = ctypes.windll.kernel32.CreateMutexW(None, False, MUTEX_NAME)
            if ctypes.windll.kernel32.GetLastError() == error_already_exists:
                return False
        except Exception:
            pass
    else:
        try:
            lock_path = "/tmp/remote_mouse_pro_server.lock"
            _mutex_handle = open(lock_path, "w")
            fcntl.flock(_mutex_handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            _mutex_handle.write(str(os.getpid()))
            _mutex_handle.flush()
        except Exception:
            return False
    return True

