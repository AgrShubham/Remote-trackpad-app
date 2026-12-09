"""Desktop UI layer: local API client, native viewers, system tray, and dashboard."""

from rmserver.ui.dashboard import ControlDashboard
from rmserver.ui.tray import SystemTrayHost

__all__ = ["ControlDashboard", "SystemTrayHost"]

