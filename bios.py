#!/usr/bin/env python3
"""
╔══════════════════════════════════════════════════════╗
║            PARETO 2.0 — SYSTEM BIOS                  ║
║        [ CYBER-BRUTALIST DIAGNOSTIC MODE ]           ║
╚══════════════════════════════════════════════════════╝

A retro-style monitoring console for the Pareto 2.0 dev environment.
Uses native standard libraries and rich to display system health and service status.
"""

import os
import platform
import socket
import sys
import time
import shutil
from datetime import datetime
from typing import Dict, Any, Optional
from pathlib import Path

try:
    from rich.console import Console, Group
    from rich.layout import Layout
    from rich.live import Live
    from rich.table import Table
    from rich.text import Text
    from rich import box
except ImportError:
    print(
        "\n[!] 'rich' library not found. Please run 'python -m pip install rich' first."
    )
    sys.exit(1)

# Ports to monitor
SERVICES = {
    "Backend (FastAPI)": 8000,
    "Frontend (Next.js)": 3000,
    "Database (PostgreSQL)": 5432,
    "Telegram Watchdog": None,  # Background process, no specific port
}

# Theme colors (Sci-Fi Brutalist)
COLOR_TITLE = "bold white"
COLOR_LINE = "dim white"
COLOR_TEXT = "white"
COLOR_OK = "bold #4ade80"  # Neon green
COLOR_WARN = "bold #facc15" # Neon yellow
COLOR_FAIL = "bold #f87171" # Neon red
COLOR_BAR = "white"
COLOR_BAR_BG = "dim white"
COLOR_HIGHLIGHT = "bold white"


def is_port_in_use(port: int) -> bool:
    """Check if a TCP port is in use on localhost."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.1)
        return s.connect_ex(("127.0.0.1", port)) == 0


def ping_tcp(port: int, timeout: float = 0.5) -> Optional[float]:
    """Ping a TCP port and return the response time in milliseconds."""
    start = time.time()
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(timeout)
            if s.connect_ex(("127.0.0.1", port)) == 0:
                elapsed = (time.time() - start) * 1000
                return elapsed
    except Exception:
        pass
    return None


def check_bot_running() -> bool:
    """Check if the telegram watchdog is running using simple pgrep/tasklist."""
    try:
        if platform.system() == "Windows":
            output = os.popen('tasklist /FI "IMAGENAME eq python.exe" /V').read()
            return "bios_bot.py" in output
        else:
            output = os.popen('pgrep -f "bios_bot.py"').read()
            return bool(output.strip())
    except Exception:
        return False


def get_uptime_native() -> str:
    """Get system uptime natively."""
    try:
        if platform.system() == "Windows":
            import ctypes

            uptime_ms = ctypes.windll.kernel32.GetTickCount64()
            uptime_sec = uptime_ms / 1000
        else:
            with open("/proc/uptime", "r") as f:
                uptime_sec = float(f.readline().split()[0])

        hours = int(uptime_sec // 3600)
        minutes = int((uptime_sec % 3600) // 60)
        return f"{hours}h {minutes}m"
    except Exception:
        return "N/A"


def get_system_health() -> Dict[str, Any]:
    """Get basic system health metrics using native os/platform modules."""
    health = {
        "os": platform.system(),
        "release": platform.release(),
        "python": platform.python_version(),
        "uptime": get_uptime_native(),
    }

    # CPU Load
    try:
        if hasattr(os, "getloadavg"):
            load1, load5, load15 = os.getloadavg()
            health["load"] = f"{load1:.2f}, {load5:.2f}, {load15:.2f}"
            health["load_pct"] = (
                min((load1 / os.cpu_count()) * 100, 100) if os.cpu_count() else 0
            )
        else:
            health["load"] = "N/A (Windows)"
            health["load_pct"] = 0
    except Exception:
        health["load"] = "Unavailable"
        health["load_pct"] = 0

    # Memory
    try:
        if platform.system() == "Linux":
            with open("/proc/meminfo", "r") as f:
                lines = f.readlines()
                total = free = buffers = cached = 0
                for line in lines:
                    if line.startswith("MemTotal:"):
                        total = int(line.split()[1])
                    elif line.startswith("MemFree:"):
                        free = int(line.split()[1])
                    elif line.startswith("Buffers:"):
                        buffers = int(line.split()[1])
                    elif line.startswith("Cached:"):
                        cached = int(line.split()[1])

                used = total - free - buffers - cached
                percent = (used / total) * 100 if total > 0 else 0
                total_gb = total / (1024 * 1024)
                used_gb = used / (1024 * 1024)
                health["memory"] = (
                    f"{used_gb:.1f}GB / {total_gb:.1f}GB ({percent:.1f}%)"
                )
                health["memory_pct"] = percent
        else:
            health["memory"] = "N/A (Requires psutil)"
            health["memory_pct"] = 0
    except Exception:
        health["memory"] = "Unavailable"
        health["memory_pct"] = 0

    return health


def check_env_health() -> Dict[str, str]:
    """Check for essential environment variables without exposing their full values."""
    env_status = {}
    env_path = Path(__file__).parent / "backend" / ".env"
    env_vars = os.environ.copy()

    if env_path.exists():
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#"):
                    parts = line.split("=", 1)
                    if len(parts) == 2:
                        env_vars[parts[0]] = parts[1]

    critical_keys = {
        "DATABASE_URL": "Backend Database",
        "NEXT_PUBLIC_API_URL": "Frontend API URL",
    }

    for key, desc in critical_keys.items():
        val = env_vars.get(key, "").strip()
        if not val:
            env_status[desc] = f"[{COLOR_FAIL}]MISSING[/{COLOR_FAIL}]"
        else:
            hint = f"{val[:5]}..." if len(val) > 8 else "***"
            env_status[desc] = f"[{COLOR_OK}]OK ({hint})[/{COLOR_OK}]"

    return env_status


def create_bar(percentage: float, width: int = 30, color: str = COLOR_BAR) -> str:
    """Create a solid block bar chart for a percentage."""
    percentage = max(0, min(100, percentage))
    filled_chars = int((percentage / 100) * width)
    empty_chars = width - filled_chars
    return f"[{color}]{'█' * filled_chars}[/{color}][{COLOR_BAR_BG}]{'░' * empty_chars}[/{COLOR_BAR_BG}]"


def get_recent_logs() -> str:
    """Read the last 15 lines of the backend API log (if available)."""
    log_path = Path(__file__).parent / "backend" / "api.log"
    if not log_path.exists():
        return f"[{COLOR_LINE}]No recent error logs found.[/]"

    try:
        with open(log_path, "r", encoding="utf-8") as f:
            lines = f.readlines()
            recent = lines[-15:]
            if not recent:
                return f"[{COLOR_LINE}]Log is empty.[/]"
            return "".join(recent).strip()
    except Exception as e:
        return f"[{COLOR_FAIL}]Error reading logs: {e}[/]"


def generate_global_scope(health: Dict[str, Any]) -> Group:
    """Generate the top section: System Health and Pings."""

    # Calculate global latency
    api_ping = ping_tcp(SERVICES["Backend (FastAPI)"])
    db_ping = ping_tcp(SERVICES["Database (PostgreSQL)"])

    api_str = f"{api_ping:.0f}ms" if api_ping is not None else "N/A"
    db_str = f"{db_ping:.0f}ms" if db_ping is not None else "N/A"

    # Calculate a composite "Efficiency" or "System Load" score based on memory and cpu
    # Lower load means higher efficiency.
    sys_load = max(health.get("load_pct", 0), health.get("memory_pct", 0))
    efficiency = max(0, 100 - sys_load)
    if efficiency == 100 and sys_load == 0:
        # If we couldn't measure, pretend it's perfect or N/A
        efficiency = 100

    meter_color = (
        COLOR_OK if efficiency > 60 else (COLOR_WARN if efficiency > 30 else COLOR_FAIL)
    )

    table = Table(box=None, expand=True, show_header=False, padding=(0, 2))
    table.add_column("Label", style=COLOR_TEXT)
    table.add_column("Value", style="bold " + COLOR_TEXT)

    table.add_row("OS:", f"{health['os']} {health['release']}")
    table.add_row("Uptime:", health["uptime"])
    table.add_row("Memory Usage:", health["memory"])
    table.add_row("CPU Load Avg:", health["load"])
    table.add_row("API Latency:", api_str)
    table.add_row("DB Latency:", db_str)

    meter_str = f"{create_bar(efficiency, 30, meter_color)} [bold {meter_color}]{efficiency:.1f}%[/]"
    table.add_row("System Health:", meter_str)

    header = Text("System Health (Global Scope)", style=COLOR_TITLE)
    line = Text("═" * 80, style=COLOR_LINE)

    return Group(header, line, table, Text("\n"))


def generate_services_table() -> Group:
    """Generate the Component Status table with bar impacts."""

    header = Text("Component Status", style=COLOR_TITLE)
    line = Text("─" * 80, style=COLOR_LINE)

    table = Table(
        box=box.SQUARE, expand=True, border_style=COLOR_LINE, header_style=COLOR_LINE
    )
    table.add_column("#", justify="right", style=COLOR_TEXT)
    table.add_column("Component", style=COLOR_HIGHLIGHT)
    table.add_column("Status", justify="right")
    table.add_column("Ping", justify="right", style=COLOR_TEXT)
    table.add_column("Impact", style=COLOR_BAR)

    idx = 1
    for name, port in SERVICES.items():
        ping_time = None
        is_up = False

        if port is not None:
            is_up = is_port_in_use(port)
            if is_up:
                ping_time = ping_tcp(port)
        else:
            if name == "Telegram Watchdog":
                is_up = check_bot_running()

        status_text = (
            f"[{COLOR_OK}]Operational[/]" if is_up else f"[{COLOR_FAIL}]Offline[/]"
        )
        ping_text = f"{ping_time:.0f}ms" if ping_time is not None else "N/A"

        # Calculate visual impact: Database is heavy (100%), Backend is 80%, Frontend 40%, Bot 10%
        # If offline, impact drops
        base_impact = 100
        if "Database" in name:
            base_impact = 100
        elif "Backend" in name:
            base_impact = 80
        elif "Frontend" in name:
            base_impact = 50
        elif "Watchdog" in name:
            base_impact = 10

        actual_impact = base_impact if is_up else 0
        impact_bar = create_bar(actual_impact, 20)

        table.add_row(f"{idx}.", name, status_text, ping_text, impact_bar)
        idx += 1

    # Env variables inside the component list (as an infrastructure component)
    env_health = check_env_health()
    all_ok = all("OK" in status for status in env_health.values())
    env_status = f"[{COLOR_OK}]Valid[/]" if all_ok else f"[{COLOR_FAIL}]Missing Keys[/]"
    table.add_row(
        f"{idx}.",
        "Environment Keys",
        env_status,
        "N/A",
        create_bar(100 if all_ok else 20, 20),
    )

    return Group(header, line, table, Text("\n"))


def generate_logs_section() -> Group:
    header = Text("Recent Logs (Tailing)", style=COLOR_TITLE)
    line = Text("─" * 80, style=COLOR_LINE)

    logs = get_recent_logs()

    return Group(header, line, Text(logs, style="dim white"))


def make_layout() -> Layout:
    """Create the main screen layout."""
    layout = Layout(name="root")

    # We use a single vertical layout stack
    layout.split_column(
        Layout(name="global", size=11),
        Layout(name="services", size=12),
        Layout(name="logs"),
        Layout(name="footer", size=1),
    )
    return layout


def update_layout(layout: Layout):
    """Update all dynamic content in the layout."""
    health = get_system_health()
    layout["global"].update(generate_global_scope(health))
    layout["services"].update(generate_services_table())
    layout["logs"].update(generate_logs_section())

    footer_text = Text(
        f"Press [Ctrl+C] to Exit | Auto-refreshing | Last Update: {datetime.now().strftime('%H:%M:%S')}",
        style="dim white",
        justify="center",
    )
    layout["footer"].update(footer_text)


def main():
    """Main loop for the BIOS monitor."""
    console = Console()
    layout = make_layout()
    update_layout(layout)

    try:
        with Live(layout, refresh_per_second=2, screen=True, console=console):
            while True:
                time.sleep(1)
                update_layout(layout)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
