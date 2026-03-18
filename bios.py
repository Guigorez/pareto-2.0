#!/usr/bin/env python3
"""
╔══════════════════════════════════════════════════════╗
║            PARETO 2.0 — SYSTEM BIOS                  ║
║   O Sistema Operacional do Economista (Dev Mode)     ║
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
from typing import Dict, Any
from pathlib import Path

try:
    from rich.console import Console
    from rich.layout import Layout
    from rich.live import Live
    from rich.panel import Panel
    from rich.table import Table
    from rich.text import Text
    from rich.align import Align
    from rich import box
except ImportError:
    print("\n[!] 'rich' library not found. Please run 'python -m pip install rich' first.")
    sys.exit(1)

# Ports to monitor
SERVICES = {
    "Backend (FastAPI)": 8000,
    "Frontend (Next.js)": 3000,
    "Database (PostgreSQL)": 5432,
}

# Theme colors (retro BIOS)
COLOR_BG = "on black"  # Standard terminal bg
COLOR_BORDER = "cyan"
COLOR_TEXT = "white"
COLOR_OK = "bold green"
COLOR_WARN = "bold yellow"
COLOR_FAIL = "bold red"


def is_port_in_use(port: int) -> bool:
    """Check if a TCP port is in use on localhost."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.1)
        return s.connect_ex(("127.0.0.1", port)) == 0


def get_system_health() -> Dict[str, str]:
    """Get basic system health metrics using native os/platform modules."""
    health = {
        "os": platform.system(),
        "release": platform.release(),
        "python": platform.python_version(),
    }

    # Try to get CPU load avg (Unix only)
    try:
        if hasattr(os, "getloadavg"):
            load1, load5, load15 = os.getloadavg()
            health["load"] = f"{load1:.2f}, {load5:.2f}, {load15:.2f}"
        else:
            health["load"] = "N/A (Windows)"
    except Exception:
        health["load"] = "Unavailable"

    # Try to get basic memory info (Linux)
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
                total_mb = total // 1024
                used_mb = used // 1024
                health["memory"] = f"{used_mb}MB / {total_mb}MB ({percent:.1f}%)"
        else:
            # Fallback for Mac/Windows without psutil
            health["memory"] = "N/A (Requires psutil)"
    except Exception:
        health["memory"] = "Unavailable"

    # Disk Space (Root / or C:)
    try:
        path = "/" if platform.system() != "Windows" else "C:\\"
        total, used, free = shutil.disk_usage(path)
        percent = (used / total) * 100
        health["disk"] = f"{used // (2**30)}GB / {total // (2**30)}GB ({percent:.1f}%)"
    except Exception:
        health["disk"] = "Unavailable"

    return health

def check_env_health() -> Dict[str, str]:
    """Check for essential environment variables without exposing their full values."""
    env_status = {}

    # Try to load .env manually if python-dotenv is missing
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

    # Critical keys to verify
    critical_keys = {
        "DATABASE_URL": "Backend Database",
        "BETTER_AUTH_SECRET": "Auth Secret",
        "NEXT_PUBLIC_APP_URL": "Frontend URL",
    }

    for key, desc in critical_keys.items():
        val = env_vars.get(key, "").strip()
        if not val:
            env_status[desc] = f"[{COLOR_FAIL}]MISSING[/{COLOR_FAIL}]"
        else:
            # Hide actual value, show a hint
            hint = f"{val[:5]}..." if len(val) > 8 else "***"
            env_status[desc] = f"[{COLOR_OK}]OK ({hint})[/{COLOR_OK}]"

    return env_status


def generate_header() -> Panel:
    """Generate the ASCII art header panel."""
    ascii_art = r"""
   ___  ___  ___  ______________   ___   ____
  / _ \/ _ |/ _ \/ __/_  __/ __ \ |_  | / __ \
 / ___/ __ / , _/ _/  / / / /_/ / / __// /_/ /
/_/  /_/ |_/_/|_/___/ /_/  \____/ /____/\____/

    """

    text = Text(ascii_art, style=f"bold {COLOR_TEXT}")
    subtitle = Text("\nSYSTEM BIOS v2.0", style="dim cyan", justify="center")

    content = Text.assemble(text, subtitle)

    return Panel(
        Align.center(content, vertical="middle"),
        box=box.DOUBLE,
        border_style=COLOR_BORDER,
        title="[bold cyan]Main Board[/bold cyan]",
        padding=(1, 2)
    )


def generate_health_panel() -> Panel:
    """Generate the system health metrics panel."""
    health = get_system_health()

    table = Table(box=None, expand=True, show_header=False)
    table.add_column("Metric", style=f"bold {COLOR_TEXT}")
    table.add_column("Value", style="cyan", justify="right")

    table.add_row("OS:", f"{health['os']} {health['release']}")
    table.add_row("Python:", health["python"])
    table.add_row("CPU Load:", health["load"])
    table.add_row("Memory:", health["memory"])
    table.add_row("Disk (Root):", health.get("disk", "N/A"))
    table.add_row("System Time:", datetime.now().strftime("%Y-%m-%d %H:%M:%S"))

    return Panel(
        table,
        box=box.ROUNDED,
        border_style=COLOR_BORDER,
        title="[bold cyan]System Health[/bold cyan]",
        padding=(1, 1)
    )


def generate_services_panel() -> Panel:
    """Generate the services status panel."""
    table = Table(box=box.SIMPLE, expand=True)
    table.add_column("Service", style=f"bold {COLOR_TEXT}")
    table.add_column("Port", style="dim")
    table.add_column("Status", justify="right")

    for name, port in SERVICES.items():
        is_up = is_port_in_use(port)
        if is_up:
            status = f"[{COLOR_OK}]● OK[/{COLOR_OK}]"
        else:
            status = f"[{COLOR_FAIL}]○ DOWN[/{COLOR_FAIL}]"

        table.add_row(name, str(port), status)

    # Add ENV Check below services
    table.add_row("", "", "")
    table.add_row("[bold cyan]--- Env Check ---[/bold cyan]", "", "")

    env_health = check_env_health()
    for desc, status in env_health.items():
        table.add_row(f"Env: {desc}", "-", status)

    return Panel(
        table,
        box=box.ROUNDED,
        border_style=COLOR_BORDER,
        title="[bold cyan]Service & Env Status[/bold cyan]",
        padding=(1, 1)
    )


def generate_footer() -> Panel:
    """Generate the footer panel with instructions."""
    text = Text("Press [Ctrl+C] to Exit | Auto-refreshing every 2s", style="dim white", justify="center")
    return Panel(text, box=box.ROUNDED, border_style="dim cyan")


def make_layout() -> Layout:
    """Create the main screen layout."""
    layout = Layout(name="root")

    layout.split(
        Layout(name="header", size=10),
        Layout(name="main"),
        Layout(name="footer", size=3),
    )

    layout["main"].split_row(
        Layout(name="left"),
        Layout(name="right"),
    )

    return layout


def update_layout(layout: Layout):
    """Update all dynamic content in the layout."""
    layout["header"].update(generate_header())
    layout["left"].update(generate_health_panel())
    layout["right"].update(generate_services_panel())
    layout["footer"].update(generate_footer())


def get_recent_logs() -> str:
    """Read the last 15 lines of the backend API log (if available)."""
    log_path = Path(__file__).parent / "backend" / "api.log"
    if not log_path.exists():
        return "[dim]No recent error logs found.[/dim]"

    try:
        with open(log_path, "r", encoding="utf-8") as f:
            lines = f.readlines()
            # Get last 15 lines
            recent = lines[-15:]
            if not recent:
                return "[dim]Log is empty.[/dim]"
            return "".join(recent).strip()
    except Exception as e:
        return f"[red]Error reading logs: {e}[/red]"

def generate_logs_panel() -> Panel:
    """Generate the recent logs panel."""
    logs_text = get_recent_logs()

    return Panel(
        logs_text,
        box=box.ROUNDED,
        border_style=COLOR_BORDER,
        title="[bold cyan]Recent API Logs (Tailing)[/bold cyan]",
        padding=(1, 2)
    )

def make_layout() -> Layout:
    """Create the main screen layout."""
    layout = Layout(name="root")

    layout.split(
        Layout(name="header", size=10),
        Layout(name="main"),
        Layout(name="logs", size=15),
        Layout(name="footer", size=3),
    )

    layout["main"].split_row(
        Layout(name="left"),
        Layout(name="right"),
    )

    return layout

def update_layout(layout: Layout):
    """Update all dynamic content in the layout."""
    layout["header"].update(generate_header())
    layout["left"].update(generate_health_panel())
    layout["right"].update(generate_services_panel())
    layout["logs"].update(generate_logs_panel())
    layout["footer"].update(generate_footer())


def init_sentry():
    """Initialize Sentry if configured in environment."""
    dsn = os.getenv("SENTRY_DSN")
    if dsn:
        try:
            import sentry_sdk
            sentry_sdk.init(
                dsn=dsn,
                traces_sample_rate=1.0,
                profiles_sample_rate=1.0,
            )
        except ImportError:
            pass

def main():
    """Main loop for the BIOS monitor."""
    init_sentry()
    console = Console()
    layout = make_layout()
    update_layout(layout)

    try:
        with Live(layout, refresh_per_second=1, screen=True, console=console):
            while True:
                time.sleep(2)
                update_layout(layout)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
