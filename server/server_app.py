"""Remote Trackpad Pro — Dedicated PC Host Server & System Tray Entrypoint."""

import atexit
import sys
import threading


def _run_gui_host() -> None:
    import tkinter as tk
    from tkinter import messagebox

    from rmserver.config import HTTP_PORT
    from rmserver.network.worker import WorkerSupervisor
    from rmserver.system.instance import acquire_single_instance_mutex
    from rmserver.system.network import get_lan_ip
    from rmserver.ui.dashboard import ControlDashboard
    from rmserver.ui.tray import SystemTrayHost

    if not acquire_single_instance_mutex():
        root = tk.Tk()
        root.withdraw()
        messagebox.showinfo(
            "Remote Mouse Server",
            "Remote Mouse Server is already running in your System Tray / Menu Bar.",
        )
        sys.exit(0)

    lan_ip = get_lan_ip()
    supervisor = WorkerSupervisor()
    atexit.register(supervisor.stop)
    supervisor.start()
    supervisor.start_watchdog()

    dashboard = ControlDashboard(lan_ip, HTTP_PORT)
    tray = SystemTrayHost(dashboard, supervisor)
    dashboard.tray_host = tray

    start_minimized = ("--tray" in sys.argv) or ("--minimized" in sys.argv)

    if sys.platform == "darwin":
        tray.run(lan_ip, HTTP_PORT, detached=True)
        dashboard.show()
    else:
        if not start_minimized:
            threading.Thread(target=dashboard.show, daemon=True).start()
        tray.run(lan_ip, HTTP_PORT, detached=False)


def main() -> None:
    if "--worker" in sys.argv:
        from rmserver.network.worker import run_worker

        run_worker()
        return
    _run_gui_host()


if __name__ == "__main__":
    main()
