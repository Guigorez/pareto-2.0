#!/usr/bin/env python3
"""
╔══════════════════════════════════════════════════════╗
║          PARETO 2.0 — DEPLOY PIPELINE               ║
║   Safe, visual Git deployment in 5 phases           ║
╚══════════════════════════════════════════════════════╝

Usage:
    python deploy.py                              # Interactive pipeline
    python deploy.py --skip-tests                  # Skip test phase
    python deploy.py --message "feat: new feature" # Direct commit message
    python deploy.py --skip-tests --message "fix: hotfix"  # Combined
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path
from typing import Optional

# ─── Ensure Rich is available ────────────────────────────────────────────────
try:
    from rich.console import Console
    from rich.panel import Panel
    from rich.prompt import Prompt, Confirm
    from rich.rule import Rule
    from rich.table import Table
    from rich.text import Text
    from rich import box
except ImportError:
    print("\n[!] 'rich' library not found. Installing...")
    subprocess.check_call([sys.executable, "-m", "pip", "install", "rich", "-q"])
    from rich.console import Console
    from rich.panel import Panel
    from rich.prompt import Prompt, Confirm
    from rich.rule import Rule
    from rich.table import Table
    from rich.text import Text
    from rich import box


# ─── Constants ────────────────────────────────────────────────────────────────

ROOT_DIR = Path(__file__).parent.resolve()
BACKEND_DIR = ROOT_DIR / "backend"
VENV_DIR = BACKEND_DIR / ".venv"
GITHUB_REPO_URL = "https://github.com/Guigorez/pareto"

console = Console()


# ═══════════════════════════════════════════════════════════════════════════════
# UTILITIES
# ═══════════════════════════════════════════════════════════════════════════════


def run_git(*args: str, capture: bool = True) -> subprocess.CompletedProcess:
    """Run a git command and return the result."""
    return subprocess.run(
        ["git"] + list(args),
        cwd=str(ROOT_DIR),
        capture_output=capture,
        text=True,
        timeout=60,
    )


def get_python_executable() -> str:
    """Find the correct Python executable inside the backend venv."""
    import platform
    if platform.system() == "Windows":
        venv_python = VENV_DIR / "Scripts" / "python.exe"
    else:
        venv_python = VENV_DIR / "bin" / "python"
    return str(venv_python) if venv_python.exists() else sys.executable


def get_current_branch() -> str:
    """Get the current git branch name."""
    result = run_git("rev-parse", "--abbrev-ref", "HEAD")
    return result.stdout.strip() if result.returncode == 0 else "unknown"


def get_remote_url() -> str:
    """Get the remote origin URL."""
    result = run_git("remote", "get-url", "origin")
    return result.stdout.strip() if result.returncode == 0 else ""


def get_short_hash() -> str:
    """Get the short hash of the latest commit."""
    result = run_git("rev-parse", "--short", "HEAD")
    return result.stdout.strip() if result.returncode == 0 else "unknown"


# ═══════════════════════════════════════════════════════════════════════════════
# PHASE 1: PRE-FLIGHT CHECKS
# ═══════════════════════════════════════════════════════════════════════════════


def phase_preflight() -> dict:
    """
    Check repository state. Returns a dict with:
    - branch: current branch
    - has_changes: bool
    - staged: list of staged files
    - unstaged: list of unstaged files
    - untracked: list of untracked files
    """
    console.print()
    console.print(Rule("[bold white]PHASE 1/5 — PRE-FLIGHT CHECKS[/bold white]", style="bold white"))
    console.print()

    # 1. Branch check
    branch = get_current_branch()
    if branch == "main":
        console.print(f"  [green]✓ Branch:[/green] {branch}")
    else:
        console.print(f"  [yellow]⚠ Branch:[/yellow] {branch} [dim](not main)[/dim]")

    # 2. Get file status
    result = run_git("status", "--porcelain")
    lines = [l for l in result.stdout.splitlines() if l.strip()]

    staged = []
    unstaged = []
    untracked = []

    for line in lines:
        status_code = line[:2]
        filepath = line[3:]

        if status_code[0] in ("A", "M", "D", "R") and status_code[1] == " ":
            staged.append((status_code[0], filepath))
        elif status_code == "??":
            untracked.append(filepath)
        else:
            unstaged.append((status_code.strip(), filepath))

    has_changes = bool(staged or unstaged or untracked)

    if not has_changes:
        console.print("  [green]✓ Working tree is clean — nothing to deploy.[/green]")
        console.print()
        return {"branch": branch, "has_changes": False, "staged": [], "unstaged": [], "untracked": []}

    # 3. Show summary table
    console.print(f"  [yellow]● Changes detected:[/yellow]")
    console.print()

    table = Table(box=box.SQUARE, padding=(0, 2), show_header=True, border_style="dim white")
    table.add_column("Status", style="bold", width=10)
    table.add_column("File", style="white")

    status_labels = {
        "M": "[yellow]Modified[/yellow]",
        "A": "[green]Added[/green]",
        "D": "[red]Deleted[/red]",
        "R": "[cyan]Renamed[/cyan]",
        "??": "[dim]New file[/dim]",
        "MM": "[yellow]Modified[/yellow]",
        "AM": "[green]Added+Mod[/green]",
    }

    for code, filepath in staged:
        table.add_row(status_labels.get(code, f"[dim]{code}[/dim]"), filepath)
    for code, filepath in unstaged:
        table.add_row(status_labels.get(code, f"[dim]{code}[/dim]"), filepath)
    for filepath in untracked:
        table.add_row(status_labels.get("??"), filepath)

    console.print(table)

    total = len(staged) + len(unstaged) + len(untracked)
    console.print(f"\n  [bold]{total}[/bold] file(s) changed")

    return {
        "branch": branch,
        "has_changes": True,
        "staged": staged,
        "unstaged": unstaged,
        "untracked": untracked,
    }


# ═══════════════════════════════════════════════════════════════════════════════
# PHASE 2: TESTS
# ═══════════════════════════════════════════════════════════════════════════════


def phase_tests(skip: bool = False) -> bool:
    """
    Run backend tests. Returns True if tests pass (or were skipped).
    """
    console.print()
    console.print(Rule("[bold white]PHASE 2/5 — TESTS[/bold white]", style="bold white"))
    console.print()

    if skip:
        console.print("  [dim]⏭ Tests skipped (--skip-tests)[/dim]")
        return True

    tests_dir = BACKEND_DIR / "tests"
    test_files = list(tests_dir.glob("test_*.py")) if tests_dir.exists() else []

    if not test_files:
        console.print("  [dim]⏭ No test files found — skipping[/dim]")
        return True

    console.print(f"  [cyan]🧪 Running {len(test_files)} test file(s)...[/cyan]")
    console.print()

    python_exe = get_python_executable()

    result = subprocess.run(
        [python_exe, "-m", "pytest", str(tests_dir), "-v", "--tb=short", "--no-header"],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        timeout=120,
    )

    # Show output
    if result.stdout:
        for line in result.stdout.splitlines():
            if "PASSED" in line:
                console.print(f"  [green]{line.strip()}[/green]")
            elif "FAILED" in line:
                console.print(f"  [red]{line.strip()}[/red]")
            elif "ERROR" in line:
                console.print(f"  [red]{line.strip()}[/red]")
            elif "passed" in line or "failed" in line:
                console.print(f"  [bold]{line.strip()}[/bold]")

    if result.returncode != 0:
        console.print()
        console.print("  [red]✗ Tests FAILED. Deploy blocked.[/red]")

        if result.stderr:
            console.print(f"  [dim]{result.stderr[:500]}[/dim]")

        force = Confirm.ask(
            "\n  [yellow]Force deploy anyway?[/yellow]",
            default=False,
        )
        if not force:
            console.print("  [red]Deploy aborted.[/red]")
            return False
        console.print("  [yellow]⚠ Forcing deploy with failed tests...[/yellow]")
        return True

    console.print()
    console.print("  [green]✓ All tests passed[/green]")
    return True


# ═══════════════════════════════════════════════════════════════════════════════
# PHASE 3: STAGE & COMMIT
# ═══════════════════════════════════════════════════════════════════════════════


COMMIT_TEMPLATES = {
    "1": ("feat", "Nova funcionalidade"),
    "2": ("fix", "Correção de bug"),
    "3": ("chore", "Manutenção / refatoração"),
    "4": ("docs", "Documentação"),
    "5": ("style", "Estilo / formatação"),
    "6": ("perf", "Performance"),
}


def phase_commit(preset_message: Optional[str] = None) -> Optional[str]:
    """
    Stage all files and create a commit.
    Returns the commit hash, or None if aborted.
    """
    console.print()
    console.print(Rule("[bold white]PHASE 3/5 — STAGE & COMMIT[/bold white]", style="bold white"))
    console.print()

    # Stage all changes
    console.print("  [cyan]📦 Staging all changes...[/cyan]")
    result = run_git("add", ".")
    if result.returncode != 0:
        console.print(f"  [red]✗ git add failed: {result.stderr}[/red]")
        return None
    console.print("  [green]✓ All files staged[/green]")
    console.print()

    # Get commit message
    if preset_message:
        commit_msg = preset_message
        console.print(f'  [dim]Using preset message: "{commit_msg}"[/dim]')
    else:
        # Show template menu
        table = Table(box=box.SQUARE, show_header=False, padding=(0, 2), border_style="white")
        table.add_column("Key", style="bold cyan", width=3, justify="center")
        table.add_column("Prefix", style="bold white", width=8)
        table.add_column("Description", style="dim")

        for key, (prefix, desc) in COMMIT_TEMPLATES.items():
            table.add_row(key, f"{prefix}:", desc)
        table.add_row("7", "custom", "Escrever mensagem livre")

        console.print("  [bold]Commit type:[/bold]")
        console.print(table)
        console.print()

        choice = Prompt.ask(
            "  [bold cyan]?[/bold cyan] Select type",
            choices=["1", "2", "3", "4", "5", "6", "7"],
            default="1",
        )

        if choice == "7":
            commit_msg = Prompt.ask("  [bold cyan]?[/bold cyan] Commit message")
        else:
            prefix = COMMIT_TEMPLATES[choice][0]
            description = Prompt.ask(f"  [bold cyan]?[/bold cyan] {prefix}: ")
            commit_msg = f"{prefix}: {description}"

    # Preview
    console.print()
    console.print(Panel(
        f"[bold white]{commit_msg}[/bold white]",
        title="[dim]COMMIT PREVIEW[/dim]",
        border_style="white",
        padding=(0, 2),
    ))

    if not preset_message:
        if not Confirm.ask("  Confirm commit?", default=True):
            # Unstage
            run_git("reset", "HEAD")
            console.print("  [yellow]Commit cancelled. Changes unstaged.[/yellow]")
            return None

    # Execute commit
    result = run_git("commit", "-m", commit_msg)
    if result.returncode != 0:
        console.print(f"  [red]✗ Commit failed: {result.stderr.strip()}[/red]")
        return None

    commit_hash = get_short_hash()
    console.print(f"  [green]✓ Committed:[/green] [bold]{commit_hash}[/bold]")
    return commit_hash


# ═══════════════════════════════════════════════════════════════════════════════
# PHASE 4: GIT PUSH
# ═══════════════════════════════════════════════════════════════════════════════


def phase_push(branch: str) -> bool:
    """
    Push to remote origin. Returns True on success.
    """
    console.print()
    console.print(Rule("[bold white]PHASE 4/5 — GIT PUSH[/bold white]", style="bold white"))
    console.print()

    console.print(f"  [bold white]INITIATING TRANSFER TO ORIGIN/{branch.upper()}[/bold white]")
    
    # Sci-Fi Dashboard simulation (Image 2 style)
    from rich.layout import Layout
    from rich.align import Align
    dash = Table.grid(padding=2)
    dash.add_column(justify="center")
    dash.add_column(justify="center")
    dash.add_column(justify="center")
    
    dash.add_row(
        Panel("COPYING...\n\n[bold white]////|\\\\[/bold white]\n   O   \n[bold white]\\\\\\\\|////[/bold white]", box=box.SQUARE, border_style="white", style="white"),
        Panel("DATA VOLUME\n[bold white]████████████░░░░░░[/bold white]\n280.50          OF 561TB\n\nOVERALL PROGRESS 68%", box=box.SQUARE, border_style="white", style="white"),
        Panel("EST. TIME\n[bold white]0h:12m:43s[/bold white]\n\nLESS THAN 15 MIN.", box=box.SQUARE, border_style="white", style="white")
    )
    console.print(Panel(dash, box=box.SQUARE, border_style="white"))
    
    import time
    with console.status("[bold white]TRANSMITTING DATA...[/bold white]", spinner="bouncingBar"):
        time.sleep(1.5) # Fake delay for visual impact
        result = run_git("push", "origin", branch)

    # git push outputs to stderr even on success
    output = (result.stdout + result.stderr).strip()

    if result.returncode != 0:
        console.print(f"  [red]✗ Push failed![/red]")
        console.print()

        if "rejected" in output.lower() or "non-fast-forward" in output.lower():
            console.print("  [yellow]The remote has changes you don't have locally.[/yellow]")
            console.print("  [yellow]Run: [bold]git pull --rebase origin main[/bold] and try again.[/yellow]")
        elif "could not resolve" in output.lower() or "unable to access" in output.lower():
            console.print("  [yellow]Network error. Check your internet connection.[/yellow]")
        else:
            console.print(f"  [dim]{output[:500]}[/dim]")

        return False

    console.print(f"  [green]✓ Push successful[/green]")
    return True


# ═══════════════════════════════════════════════════════════════════════════════
# PHASE 5: POST-DEPLOY SUMMARY
# ═══════════════════════════════════════════════════════════════════════════════


def phase_summary(branch: str, commit_hash: str, file_count: int):
    """Show final deploy summary."""
    console.print()
    console.print(Rule("[bold white]PHASE 5/5 — DEPLOY COMPLETE ✓[/bold white]", style="bold white"))
    console.print()

    # Build GitHub commit URL
    remote_url = get_remote_url()
    github_url = ""
    if "github.com" in remote_url:
        # Convert git@github.com:user/repo.git or https://github.com/user/repo.git
        clean_url = remote_url.replace(".git", "").replace("git@github.com:", "https://github.com/")
        github_url = f"{clean_url}/commit/{commit_hash}"

    table = Table(box=box.SQUARE, show_header=False, padding=(0, 2), border_style="white")
    table.add_column("Key", style="bold")
    table.add_column("Value", style="white")

    table.add_row("Commit", f"[bold cyan]{commit_hash}[/bold cyan]")
    table.add_row("Branch", branch)
    table.add_row("Files", f"{file_count} changed")
    if github_url:
        table.add_row("GitHub", f"[link={github_url}]{github_url}[/link]")

    console.print(table)
    console.print()
    console.print("[bold green]🎉 Deploy completed successfully![/bold green]")
    console.print()


# ═══════════════════════════════════════════════════════════════════════════════
# UI
# ═══════════════════════════════════════════════════════════════════════════════


def show_header():
    """Display the deploy pipeline header."""
    header_text = Text()
    header_text.append("PARETO 2.0", style="bold white")
    header_text.append(" // ", style="dim")
    header_text.append("SYSTEM DEPLOY", style="bold white")

    subtitle = Text()
    subtitle.append("PRE-FLIGHT -> TESTS -> COMMIT -> PUSH -> DONE", style="bold dim white")

    content = Text.assemble(header_text, "\n", subtitle)

    console.print()
    console.print(Panel(
        content,
        border_style="white",
        box=box.SQUARE,
        padding=(1, 4),
    ))


# ═══════════════════════════════════════════════════════════════════════════════
# MAIN PIPELINE
# ═══════════════════════════════════════════════════════════════════════════════


def main():
    parser = argparse.ArgumentParser(description="Pareto 2.0 Deploy Pipeline")
    parser.add_argument("--skip-tests", action="store_true", help="Skip test phase")
    parser.add_argument("--message", "-m", type=str, help="Commit message (skip prompt)")
    args = parser.parse_args()

    show_header()

    # ── Phase 1: Pre-flight ──
    preflight = phase_preflight()

    if not preflight["has_changes"]:
        console.print("[dim]Nothing to deploy. Bye! 👋[/dim]")
        return

    # ── Phase 2: Tests ──
    tests_ok = phase_tests(skip=args.skip_tests)
    if not tests_ok:
        return

    # ── Phase 3: Stage & Commit ──
    commit_hash = phase_commit(preset_message=args.message)
    if not commit_hash:
        return

    # ── Phase 4: Push ──
    push_ok = phase_push(preflight["branch"])
    if not push_ok:
        return

    # ── Phase 5: Summary ──
    file_count = len(preflight["staged"]) + len(preflight["unstaged"]) + len(preflight["untracked"])
    phase_summary(preflight["branch"], commit_hash, file_count)


if __name__ == "__main__":
    main()
