#!/usr/bin/env python3
"""
╔══════════════════════════════════════════════════════╗
║            PARETO 2.0 — DEV LAUNCHER                ║
║   O Sistema Operacional do Economista (Dev Mode)    ║
╚══════════════════════════════════════════════════════╝

Premium CLI launcher for the Pareto 2.0 development environment.
Manages backend (FastAPI), frontend (Next.js), and database (Docker/SQLite)
services with graceful lifecycle management.

Usage:
    python dev.py              # Interactive menu
    python dev.py --full       # Full Stack (skip menu)
    python dev.py --backend    # Backend only (skip menu)
    python dev.py --frontend   # Frontend only (skip menu)
    python dev.py --clean      # Kill all processes (skip menu)
    python dev.py --restart    # Restart all (skip menu)
"""

from __future__ import annotations

import atexit
import os
import platform
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path
from typing import Optional

# ─── Ensure Rich is available ────────────────────────────────────────────────
try:
    from rich.console import Console
    from rich.panel import Panel
    from rich.prompt import Prompt
    from rich.rule import Rule
    from rich.table import Table
    from rich.text import Text
    from rich import box
except ImportError:
    print("\n[!] 'rich' library not found. Installing...")
    subprocess.check_call([sys.executable, "-m", "pip", "install", "rich", "-q"])
    from rich.console import Console
    from rich.panel import Panel
    from rich.prompt import Prompt
    from rich.rule import Rule
    from rich.table import Table
    from rich.text import Text
    from rich import box

# ─── Constants ────────────────────────────────────────────────────────────────

ROOT_DIR = Path(__file__).parent.resolve()
BACKEND_DIR = ROOT_DIR / "backend"
FRONTEND_DIR = ROOT_DIR / "frontend"
VENV_DIR = BACKEND_DIR / ".venv"

BACKEND_PORT = 8000
FRONTEND_PORT = 3000

# Process registry (for graceful shutdown)
_active_processes: list[subprocess.Popen] = []

console = Console()


# ═══════════════════════════════════════════════════════════════════════════════
# UTILITIES
# ═══════════════════════════════════════════════════════════════════════════════


def get_python_executable() -> str:
    """Find the correct Python executable inside the backend venv."""
    if platform.system() == "Windows":
        venv_python = VENV_DIR / "Scripts" / "python.exe"
    else:
        venv_python = VENV_DIR / "bin" / "python"

    if venv_python.exists():
        return str(venv_python)

    console.print("[yellow]⚠ Venv not found at expected path. Using system Python.[/yellow]")
    return sys.executable


def is_port_in_use(port: int) -> bool:
    """Check if a TCP port is already in use."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex(("127.0.0.1", port)) == 0


def get_pid_on_port(port: int) -> Optional[int]:
    """Get the PID occupying a port (Windows only)."""
    try:
        result = subprocess.run(
            ["netstat", "-ano"],
            capture_output=True, text=True, timeout=5
        )
        for line in result.stdout.splitlines():
            if f":{port}" in line and "LISTENING" in line:
                parts = line.strip().split()
                if parts:
                    return int(parts[-1])
    except Exception:
        pass
    return None


def kill_process_on_port(port: int) -> bool:
    """Kill the process occupying a specific port."""
    pid = get_pid_on_port(port)
    if pid and pid > 0:
        try:
            subprocess.run(
                ["taskkill", "/F", "/PID", str(pid), "/T"],
                capture_output=True, timeout=10
            )
            time.sleep(0.5)
            return not is_port_in_use(port)
        except Exception:
            pass
    return False


def kill_all_dev_processes():
    """Kill all known dev processes (python backend, node frontend)."""
    killed_count = 0

    # Kill registered child processes first
    for proc in _active_processes:
        try:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    proc.kill()
                killed_count += 1
        except Exception:
            pass
    _active_processes.clear()

    # Kill by port
    for port in [BACKEND_PORT, FRONTEND_PORT]:
        if is_port_in_use(port):
            if kill_process_on_port(port):
                killed_count += 1

    # Cleanup Next.js lock file
    next_lock = FRONTEND_DIR / ".next" / "dev" / "lock"
    if next_lock.exists():
        try:
            next_lock.unlink(missing_ok=True)
        except Exception:
            pass

    # Fallback: kill python/node processes related to our project

    try:
        # Kill uvicorn processes
        subprocess.run(
            ["taskkill", "/F", "/IM", "python.exe", "/FI", f"WINDOWTITLE eq *uvicorn*"],
            capture_output=True, timeout=5
        )
    except Exception:
        pass

    return killed_count


def check_docker_running() -> bool:
    """Check if Docker Desktop is running."""
    try:
        result = subprocess.run(
            ["docker", "info"],
            capture_output=True, timeout=5
        )
        return result.returncode == 0
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return False


def check_docker_container(container_name: str = "db") -> str:
    """Check status of a docker container. Returns: 'running', 'stopped', 'not_found'."""
    try:
        result = subprocess.run(
            ["docker", "ps", "-a", "--filter", f"name={container_name}", "--format", "{{.Status}}"],
            capture_output=True, text=True, timeout=5
        )
        status = result.stdout.strip()
        if not status:
            return "not_found"
        if status.startswith("Up"):
            return "running"
        return "stopped"
    except Exception:
        return "not_found"


def needs_docker() -> bool:
    """Check if the project is configured to use local Docker PostgreSQL."""
    env_file = BACKEND_DIR / ".env"
    if env_file.exists():
        content = env_file.read_text(encoding="utf-8", errors="ignore")
        for line in content.splitlines():
            stripped = line.strip()
            if stripped.startswith("DATABASE_URL="):
                # If it's SQLite or remote Neon, we don't need local Docker
                if "sqlite" in stripped or "neon.tech" in stripped:
                    return False
    return True


def start_docker_db():
    """Start the PostgreSQL container via docker-compose."""
    console.print("  [cyan]🐳 Starting PostgreSQL container...[/cyan]")
    try:
        subprocess.run(
            ["docker", "compose", "up", "-d", "db"],
            cwd=str(ROOT_DIR),
            capture_output=True, timeout=30
        )
        # Wait for healthy
        for _ in range(15):
            if check_docker_container("db") == "running":
                console.print("  [green]✓ PostgreSQL is ready[/green]")
                return True
            time.sleep(1)
        console.print("  [yellow]⚠ PostgreSQL started but health check timed out[/yellow]")
        return True
    except FileNotFoundError:
        console.print("  [red]✗ Docker not found. Install Docker Desktop.[/red]")
        return False
    except Exception as e:
        console.print(f"  [red]✗ Docker error: {e}[/red]")
        return False


# ═══════════════════════════════════════════════════════════════════════════════
# SERVICE LAUNCHERS
# ═══════════════════════════════════════════════════════════════════════════════


def launch_backend() -> Optional[subprocess.Popen]:
    """Launch the FastAPI backend with Uvicorn."""
    python_exe = get_python_executable()

    console.print("  [cyan]🐍 Starting FastAPI backend...[/cyan]")

    # Check port
    if is_port_in_use(BACKEND_PORT):
        console.print(f"  [yellow]⚠ Port {BACKEND_PORT} is already in use.[/yellow]")
        choice = Prompt.ask(
            "    Kill existing process?",
            choices=["y", "n"], default="y"
        )
        if choice == "y":
            kill_process_on_port(BACKEND_PORT)
            time.sleep(1)
        else:
            console.print("  [dim]Skipping backend launch.[/dim]")
            return None

    env = os.environ.copy()
    # Ensure the venv's Scripts dir is at the front of PATH
    if platform.system() == "Windows":
        venv_scripts = str(VENV_DIR / "Scripts")
    else:
        venv_scripts = str(VENV_DIR / "bin")
    env["PATH"] = venv_scripts + os.pathsep + env.get("PATH", "")
    env["VIRTUAL_ENV"] = str(VENV_DIR)

    proc = subprocess.Popen(
        [
            python_exe, "-m", "uvicorn",
            "app.main:app",
            "--reload",
            "--host", "localhost",
            "--port", str(BACKEND_PORT),
        ],
        cwd=str(BACKEND_DIR),
        env=env,
        creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if platform.system() == "Windows" else 0,
    )
    _active_processes.append(proc)

    # Wait a bit and verify
    time.sleep(2)
    if proc.poll() is not None:
        console.print("  [red]✗ Backend failed to start! Check logs above.[/red]")
        return None

    console.print(f"  [green]✓ Backend running → http://localhost:{BACKEND_PORT}[/green]")
    return proc


def launch_frontend() -> Optional[subprocess.Popen]:
    """Launch the Next.js frontend dev server."""
    console.print("  [cyan]⚛️  Starting Next.js frontend...[/cyan]")

    # Check port
    if is_port_in_use(FRONTEND_PORT):
        console.print(f"  [yellow]⚠ Port {FRONTEND_PORT} is already in use.[/yellow]")
        choice = Prompt.ask(
            "    Kill existing process?",
            choices=["y", "n"], default="y"
        )
        if choice == "y":
            kill_process_on_port(FRONTEND_PORT)
            time.sleep(1)
        else:
            console.print("  [dim]Skipping frontend launch.[/dim]")
            return None

    # Detect npm/npx
    npm_cmd = "npm.cmd" if platform.system() == "Windows" else "npm"

    proc = subprocess.Popen(
        [npm_cmd, "run", "dev"],
        cwd=str(FRONTEND_DIR),
        creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if platform.system() == "Windows" else 0,
    )
    _active_processes.append(proc)

    # Wait a bit and verify
    time.sleep(3)
    if proc.poll() is not None:
        console.print("  [red]✗ Frontend failed to start! Check logs above.[/red]")
        return None

    console.print(f"  [green]✓ Frontend running → http://localhost:{FRONTEND_PORT}[/green]")
    return proc


# ═══════════════════════════════════════════════════════════════════════════════
# LAUNCH MODES
# ═══════════════════════════════════════════════════════════════════════════════


def mode_full_stack():
    """🚀 Full Stack: Backend + Frontend + Docker (if needed)."""
    console.print()
    console.print(Rule("[bold green]🚀 Full Stack Mode[/bold green]"))
    console.print()

    # Step 1: Docker (if PostgreSQL)
    if needs_docker():
        docker_status = check_docker_container("db")
        if docker_status == "running":
            console.print("  [green]✓ PostgreSQL already running[/green]")
        else:
            if check_docker_running():
                start_docker_db()
            else:
                console.print("  [yellow]⚠ Docker not running. Skipping PostgreSQL.[/yellow]")
                console.print("  [dim]  (Backend will use DATABASE_URL from .env)[/dim]")
    else:
        console.print("  [dim]📦 Using SQLite — Docker not required[/dim]")

    # Step 2: Backend
    backend_proc = launch_backend()

    # Step 3: Frontend
    frontend_proc = launch_frontend()

    # Status Dashboard
    _show_status_dashboard(backend_proc, frontend_proc)

    # Wait for processes
    _wait_for_exit(backend_proc, frontend_proc)


def mode_backend_only():
    """🐍 Backend Only: Just FastAPI."""
    console.print()
    console.print(Rule("[bold cyan]🐍 Backend Only Mode[/bold cyan]"))
    console.print()

    # Docker (if PostgreSQL)
    if needs_docker():
        docker_status = check_docker_container("db")
        if docker_status == "running":
            console.print("  [green]✓ PostgreSQL already running[/green]")
        elif check_docker_running():
            start_docker_db()
    else:
        console.print("  [dim]📦 Using SQLite — Docker not required[/dim]")

    backend_proc = launch_backend()
    _show_status_dashboard(backend_proc, None)
    _wait_for_exit(backend_proc, None)


def mode_frontend_only():
    """⚛️ Frontend Only: Just Next.js."""
    console.print()
    console.print(Rule("[bold magenta]⚛️  Frontend Only Mode[/bold magenta]"))
    console.print()

    console.print("  [dim]ℹ️  Frontend will connect to API at: http://localhost:8000[/dim]")

    if not is_port_in_use(BACKEND_PORT):
        console.print("  [yellow]⚠ Backend (port 8000) is NOT running.[/yellow]")
        console.print("  [yellow]  API calls will fail until backend is started.[/yellow]")

    frontend_proc = launch_frontend()
    _show_status_dashboard(None, frontend_proc)
    _wait_for_exit(None, frontend_proc)


def mode_clean_kill():
    """🧹 Clean & Kill: Terminate all dev processes."""
    console.print()
    console.print(Rule("[bold red]🧹 Clean & Kill[/bold red]"))
    console.print()

    with console.status("[bold]Cleaning up processes...", spinner="dots"):
        killed = kill_all_dev_processes()

    # Verify
    backend_free = not is_port_in_use(BACKEND_PORT)
    frontend_free = not is_port_in_use(FRONTEND_PORT)

    table = Table(box=box.ROUNDED, show_header=False, padding=(0, 2))
    table.add_column("Service", style="bold")
    table.add_column("Status")

    table.add_row(
        f"Port {BACKEND_PORT} (Backend)",
        "[green]✓ Free[/green]" if backend_free else "[red]✗ Still in use[/red]"
    )
    table.add_row(
        f"Port {FRONTEND_PORT} (Frontend)",
        "[green]✓ Free[/green]" if frontend_free else "[red]✗ Still in use[/red]"
    )

    console.print(table)
    console.print()

    if backend_free and frontend_free:
        console.print("[green]✓ Environment is clean. Ready for a fresh start.[/green]")
    else:
        console.print("[yellow]⚠ Some ports still occupied. Try killing processes manually.[/yellow]")


def mode_restart():
    """🔄 Restart: Clean + Full Stack."""
    console.print()
    console.print(Rule("[bold yellow]🔄 Restart All[/bold yellow]"))
    console.print()

    console.print("  [dim]Step 1/2: Cleaning...[/dim]")
    with console.status("[bold]Terminating existing processes...", spinner="dots"):
        kill_all_dev_processes()
        time.sleep(2)

    console.print("  [green]✓ Clean complete[/green]")
    console.print()
    console.print("  [dim]Step 2/2: Starting...[/dim]")

    mode_full_stack()


def mode_bios_monitor():
    """💻 BIOS Monitor: Open the retro system dashboard."""
    console.print()
    console.print(Rule("[bold cyan]💻 Starting BIOS Terminal Monitor...[/bold cyan]"))
    console.print()

    # Check if bios.py exists in the same directory
    bios_path = ROOT_DIR / "bios.py"
    if not bios_path.exists():
        console.print(f"[red]✗ BIOS monitor script not found at {bios_path}[/red]")
        return

    try:
        subprocess.run([sys.executable, str(bios_path)])
    except Exception as e:
        console.print(f"[red]✗ Error launching BIOS monitor: {e}[/red]")


def mode_bios_web():
    """🌐 BIOS Web Monitor: Start the lightweight browser UI."""
    console.print()
    console.print(Rule("[bold green]🌐 Starting BIOS Web Monitor...[/bold green]"))
    console.print()

    bios_web_path = ROOT_DIR / "bios_web.py"
    if not bios_web_path.exists():
        console.print(f"[red]✗ BIOS web script not found at {bios_web_path}[/red]")
        return

    proc = subprocess.Popen(
        [sys.executable, str(bios_web_path)],
        creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if platform.system() == "Windows" else 0,
    )
    _active_processes.append(proc)

    console.print("[green]✓ BIOS Web Monitor running in background → http://localhost:9000[/green]")
    _wait_for_exit(None, None)


def mode_bios_bot():
    """🤖 Start Telegram Watchdog."""
    console.print()
    console.print(Rule("[bold magenta]🤖 Starting Telegram Watchdog...[/bold magenta]"))
    console.print()

    bios_bot_path = ROOT_DIR / "bios_bot.py"
    if not bios_bot_path.exists():
        console.print(f"[red]✗ BIOS bot script not found at {bios_bot_path}[/red]")
        return

    proc = subprocess.Popen(
        [sys.executable, str(bios_bot_path)],
        creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if platform.system() == "Windows" else 0,
    )
    _active_processes.append(proc)

    console.print("[green]✓ Telegram Watchdog running in background. Monitoring services...[/green]")
    _wait_for_exit(None, None)


def mode_bios_kill_zombies():
    """🧟 Kill Zombie Processes on ports 8000/3000."""
    console.print()
    console.print(Rule("[bold yellow]🧟 Hunting Zombie Processes...[/bold yellow]"))
    console.print()

    killed = 0
    for port in [BACKEND_PORT, FRONTEND_PORT]:
        if is_port_in_use(port):
            console.print(f"  [cyan]Target found on port {port}. Eradicating...[/cyan]")
            if kill_process_on_port(port):
                console.print(f"  [green]✓ Port {port} cleared.[/green]")
                killed += 1
            else:
                console.print(f"  [red]✗ Failed to kill process on port {port}.[/red]")
        else:
            console.print(f"  [dim]Port {port} is clear.[/dim]")

    if killed > 0:
        console.print(f"\n[bold green]Eliminated {killed} zombies.[/bold green]")
    else:
        console.print("\n[bold dim]No zombies found.[/bold dim]")

    # Ensure lock is gone
    next_lock = FRONTEND_DIR / ".next" / "dev" / "lock"
    if next_lock.exists():
        try:
            next_lock.unlink(missing_ok=True)
            console.print("[green]✓ Next.js dev lock file cleared.[/green]")
        except Exception:
            pass



def mode_bios_breakglass():
    """🔨 Emergency Break-Glass: Access database directly to clear sessions."""
    console.print()
    console.print(Rule("[bold red]🔨 EMERGENCY BREAK-GLASS[/bold red]"))
    console.print()

    bios_bg_path = ROOT_DIR / "bios_breakglass.py"
    if not bios_bg_path.exists():
        console.print(f"[red]✗ Break-glass script not found at {bios_bg_path}[/red]")
        return

    python_exe = get_python_executable()
    try:
        # Run directly in foreground (blocks until user exits)
        subprocess.run([python_exe, str(bios_bg_path)])
    except Exception as e:
        console.print(f"[red]✗ Error launching Break-Glass script: {e}[/red]")


def mode_sync():
    """🔄 Sync Vendas & Estoque manually."""
    console.print()
    console.print(Rule("[bold magenta]🔄 Sales & Inventory Synchronizer[/bold magenta]"))
    console.print()

    table = Table(box=box.ROUNDED, show_header=False, border_style="magenta", padding=(0, 2))
    table.add_column("Key", style="bold magenta", width=3, justify="center")
    table.add_column("Mode", style="bold white")
    table.add_column("Description", style="dim")
    table.add_row("1", "Delta Sync", "Últimos 7 dias (Rápido)")
    table.add_row("2", "Full Sync", "Dia atual completo")
    table.add_row("3", "Deep Re-Sync", "Últimos 2 meses c/ detecção de cancelamentos")
    table.add_row("0", "Cancel", "Voltar")
    console.print(table)
    console.print()
    
    choice = Prompt.ask(
        "[bold magenta]?[/bold magenta] Select sync mode",
        choices=["0", "1", "2", "3"],
        default="1"
    )
    
    if choice == "0":
        return
        
    sync_code = ""
    if choice == "1":
        sync_code = (
            "import asyncio\n"
            "from app.core.scheduler import sync_sales_all_companies, sync_inventory_all_companies\n"
            "async def main():\n"
            "    await sync_inventory_all_companies()\n"
            "    await sync_sales_all_companies('delta')\n"
            "asyncio.run(main())\n"
        )
        mode_name = "Delta Sync"
    elif choice == "2":
        sync_code = (
            "import asyncio\n"
            "from app.core.scheduler import sync_sales_all_companies, sync_inventory_all_companies\n"
            "async def main():\n"
            "    await sync_inventory_all_companies()\n"
            "    await sync_sales_all_companies('full')\n"
            "asyncio.run(main())\n"
        )
        mode_name = "Full Sync"
    elif choice == "3":
        sync_code = (
            "import asyncio\n"
            "from app.core.scheduler import resync_recent_all_companies, sync_inventory_all_companies\n"
            "async def main():\n"
            "    await sync_inventory_all_companies()\n"
            "    await resync_recent_all_companies()\n"
            "asyncio.run(main())\n"
        )
        mode_name = "Deep Re-Sync"

    console.print(f"\n[cyan]Starting {mode_name}... (This might take a minute depending on VPN/Database connection)[/cyan]")
    
    python_exe = get_python_executable()
    env = os.environ.copy()
    if platform.system() == "Windows":
        venv_scripts = str(VENV_DIR / "Scripts")
    else:
        venv_scripts = str(VENV_DIR / "bin")
    env["PATH"] = venv_scripts + os.pathsep + env.get("PATH", "")
    env["VIRTUAL_ENV"] = str(VENV_DIR)

    try:
        subprocess.run(
            [python_exe, "-c", sync_code],
            cwd=str(BACKEND_DIR),
            env=env,
        )
        console.print(f"\n[bold green]✓ {mode_name} completed.[/bold green]\n")
    except Exception as e:
        console.print(f"\n[red]✗ Sync failed: {e}[/red]\n")


# ═══════════════════════════════════════════════════════════════════════════════
# UI COMPONENTS
# ═══════════════════════════════════════════════════════════════════════════════


def _show_header():
    """Display the Pareto launcher header."""
    header_text = Text()
    header_text.append("PARETO 2.0", style="bold white")
    header_text.append(" — ", style="dim")
    header_text.append("Dev Launcher", style="bold cyan")

    subtitle = Text()
    subtitle.append("O Sistema Operacional do Economista", style="italic dim")

    content = Text.assemble(header_text, "\n", subtitle)

    console.print()
    console.print(Panel(
        content,
        border_style="cyan",
        box=box.DOUBLE,
        padding=(1, 4),
    ))
    console.print()


def _show_menu() -> str:
    """Display the interactive menu and return the user's choice."""
    table = Table(
        box=box.ROUNDED,
        show_header=False,
        padding=(0, 2),
        border_style="dim",
    )
    table.add_column("Key", style="bold cyan", width=3, justify="center")
    table.add_column("Mode", style="bold white", min_width=20)
    table.add_column("Description", style="dim")

    table.add_row("1", "🚀 Full Stack", "Backend + Frontend + Docker")
    table.add_row("2", "🐍 Backend Only", "FastAPI only (saves ~2GB RAM)")
    table.add_row("3", "⚛️  Frontend Only", "Next.js only (needs API running)")
    table.add_row("4", "🧹 Clean & Kill", "Kill all processes on ports 3000/8000")
    table.add_row("5", "🔄 Restart All", "Clean + Full Stack")
    table.add_row("6", "💻 BIOS Monitor", "Terminal TUI dashboard")
    table.add_row("7", "🌐 BIOS Web Monitor", "Lightweight browser UI (Port 9000)")
    table.add_row("8", "🤖 Start Telegram Watchdog", "Background alerting service")
    table.add_row("9", "🧟 Kill Zombies", "Free up stuck ports (8000/3000)")
    table.add_row("S", "🔄 Sync Vendas & Estoque", "Run ERP Sync manually")
    table.add_row("A", "🔨 Break-Glass", "Emergency direct database access")
    table.add_row("0", "❌ Exit", "Close launcher")

    console.print(table)
    console.print()

    choice = Prompt.ask(
        "[bold cyan]?[/bold cyan] Select mode",
        choices=["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "s", "S", "a", "A"],
        default="1"
    ).upper()
    return choice


def _show_status_dashboard(
    backend: Optional[subprocess.Popen],
    frontend: Optional[subprocess.Popen],
):
    """Display a status dashboard after launching services."""
    console.print()

    table = Table(
        title="[bold]Service Status[/bold]",
        box=box.ROUNDED,
        padding=(0, 2),
        border_style="green",
    )
    table.add_column("Service", style="bold")
    table.add_column("Status", justify="center")
    table.add_column("URL", style="cyan")
    table.add_column("PID", style="dim", justify="right")

    # Backend row
    if backend is not None:
        is_alive = backend.poll() is None
        table.add_row(
            "🐍 Backend (FastAPI)",
            "[green]● Running[/green]" if is_alive else "[red]● Stopped[/red]",
            f"http://localhost:{BACKEND_PORT}",
            str(backend.pid) if is_alive else "—",
        )
    else:
        table.add_row(
            "🐍 Backend (FastAPI)",
            "[dim]○ Not started[/dim]",
            "—",
            "—",
        )

    # Frontend row
    if frontend is not None:
        is_alive = frontend.poll() is None
        table.add_row(
            "⚛️  Frontend (Next.js)",
            "[green]● Running[/green]" if is_alive else "[red]● Stopped[/red]",
            f"http://localhost:{FRONTEND_PORT}",
            str(frontend.pid) if is_alive else "—",
        )
    else:
        table.add_row(
            "⚛️  Frontend (Next.js)",
            "[dim]○ Not started[/dim]",
            "—",
            "—",
        )

    # Database row
    env_file = BACKEND_DIR / ".env"
    db_text = "📦 SQLite"
    db_status = "[green]● Active[/green]"
    db_url = str(BACKEND_DIR / "pareto_app.db")
    
    if env_file.exists():
        content = env_file.read_text(encoding="utf-8", errors="ignore")
        if "neon.tech" in content:
            db_text = "🚀 Neon (Cloud)"
            db_status = "[green]● Online[/green]"
            db_url = "neon.tech"
        elif needs_docker():
            db_text = "🐳 PostgreSQL (Docker)"
            docker_status = check_docker_container("db")
            if docker_status == "running":
                db_status = "[green]● Running[/green]"
                db_url = "localhost:5432"
            else:
                db_status = "[yellow]● Not running[/yellow]"
                db_url = "—"
    
    table.add_row(db_text, db_status, db_url, "—")

    console.print(table)
    console.print()
    console.print("[dim]Press [bold]Ctrl+C[/bold] to stop all services and exit.[/dim]")
    console.print()


def _wait_for_exit(
    backend: Optional[subprocess.Popen],
    frontend: Optional[subprocess.Popen],
):
    """Wait for Ctrl+C, then gracefully shut down."""
    try:
        while True:
            # Check if processes are still alive
            if backend and backend.poll() is not None:
                console.print("[red]⚠ Backend process exited unexpectedly![/red]")
                break
            if frontend and frontend.poll() is not None:
                console.print("[red]⚠ Frontend process exited unexpectedly![/red]")
                break
            time.sleep(2)

    except KeyboardInterrupt:
        console.print()
        console.print(Rule("[bold yellow]Shutting down...[/bold yellow]"))
        _graceful_shutdown()


def _graceful_shutdown():
    """Terminate all active processes gracefully."""
    for proc in _active_processes:
        try:
            if proc.poll() is None:
                console.print(f"  [dim]Stopping PID {proc.pid}...[/dim]")
                if platform.system() == "Windows":
                    # On Windows, send CTRL_BREAK_EVENT to the process group
                    proc.send_signal(signal.CTRL_BREAK_EVENT)
                    try:
                        proc.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        proc.kill()
                        proc.wait(timeout=3)
                else:
                    proc.terminate()
                    try:
                        proc.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        proc.kill()
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass

    _active_processes.clear()
    console.print("[green]✓ All services stopped cleanly.[/green]")
    console.print()


# Register cleanup on exit
atexit.register(_graceful_shutdown)


# ═══════════════════════════════════════════════════════════════════════════════
# MAIN ENTRY POINT
# ═══════════════════════════════════════════════════════════════════════════════


def main():
    """Main entry point for the Pareto Dev Launcher."""
    # Handle CLI arguments for non-interactive usage
    if len(sys.argv) > 1:
        arg = sys.argv[1].lower().strip("-")
        _show_header()
        dispatch = {
            "full": mode_full_stack,
            "backend": mode_backend_only,
            "frontend": mode_frontend_only,
            "clean": mode_clean_kill,
            "restart": mode_restart,
            "bios": mode_bios_monitor,
            "bios-web": mode_bios_web,
            "bios-bot": mode_bios_bot,
            "bios-zombies": mode_bios_kill_zombies,
            "bios-breakglass": mode_bios_breakglass,
            "sync": mode_sync,
        }
        if arg in dispatch:
            dispatch[arg]()
            return
        else:
            console.print(f"[red]Unknown option: {sys.argv[1]}[/red]")
            console.print("[dim]Valid: --full, --backend, --frontend, --clean, --restart, --sync[/dim]")
            return

    # Interactive menu mode
    _show_header()

    # Pre-flight: Show current environment state
    env_info = []
    if is_port_in_use(BACKEND_PORT):
        env_info.append(f"[yellow]● Backend (:{BACKEND_PORT}) is running[/yellow]")
    if is_port_in_use(FRONTEND_PORT):
        env_info.append(f"[yellow]● Frontend (:{FRONTEND_PORT}) is running[/yellow]")
    if env_info:
        console.print("[bold]Current Environment:[/bold]")
        for info in env_info:
            console.print(f"  {info}")
        console.print()

    choice = _show_menu()

    dispatch = {
        "1": mode_full_stack,
        "2": mode_backend_only,
        "3": mode_frontend_only,
        "4": mode_clean_kill,
        "5": mode_restart,
        "6": mode_bios_monitor,
        "7": mode_bios_web,
        "8": mode_bios_bot,
        "9": mode_bios_kill_zombies,
        "S": mode_sync,
        "A": mode_bios_breakglass,
        "0": lambda: console.print("[dim]Bye! 👋[/dim]"),
    }

    dispatch[choice]()


if __name__ == "__main__":
    main()
