"""Create a safe local checkpoint for the Jules synchronization branch.

The command builds a commit from the current working tree using a temporary
Git index. It does not change the active branch, the working tree, or the
user's regular index. The resulting commit is pushed only to a dedicated
``codex/*`` branch, never to ``main``.
"""

from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_BRANCH = "codex/jules-sync"

_SECRET_PATTERNS = (
    ("private key", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----")),
    ("GitHub token", re.compile(r"\b(?:ghp_|github_pat_)[A-Za-z0-9_\-]{12,}\b")),
    ("Stripe live key", re.compile(r"\bsk_live_[A-Za-z0-9]{16,}\b")),
    ("Google API key", re.compile(r"\bAIza[0-9A-Za-z_\-]{20,}\b")),
    (
        "credential assignment",
        re.compile(
            r"(?im)\b(?:aws_secret_access_key|client_secret|private_key)\s*[:=]\s*"
            r"[\"']?(?!\$\{|\{\{|<|YOUR_|CHANGEME|example|placeholder|None|null)"
            r"[^\s\"']{12,}"
        ),
    ),
)


class CheckpointError(RuntimeError):
    """Raised when a checkpoint cannot be produced safely."""


def _git(args: list[str], *, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    result = subprocess.run(
        ["git", *args],
        cwd=ROOT,
        env=env,
        check=False,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if result.returncode:
        detail = result.stderr.strip() or result.stdout.strip()
        raise CheckpointError(f"git {' '.join(args)} falhou: {detail}")
    return result


MAX_CHECKPOINT_FILE_SIZE = 5_000_000  # 5 MB

BLOCKED_EXTENSIONS = (
    ".safetensors",
    ".ckpt",
    ".pt",
    ".pth",
    ".h5",
    ".bin",
    ".onnx",
    ".dump",
    ".weights",
)

BLOCKED_DIR_PATTERNS = (
    ".hf_cache",
    ".cache",
    "node_modules",
    ".venv",
    "venv",
    "postgres_data",
)


def is_sensitive_path(path: str) -> bool:
    """Return whether a path is too risky for unattended publication."""

    normalized = path.replace("\\", "/").lower()
    name = Path(normalized).name

    if name in {".env", ".env.local", ".env.production", ".env.development"}:
        return True
    if name.startswith(".env.") and not name.endswith(".example"):
        return True
    if name.endswith((".pem", ".key", ".p12", ".pfx", ".tfvars")):
        return True
    if name.startswith("id_rsa") or name.startswith("id_ed25519"):
        return True
    if name in {"credentials.json", "service-account.json", "serviceaccount.json"}:
        return True
    if "/secrets/" in f"/{normalized}/":
        return True
    if any(name.endswith(ext) for ext in BLOCKED_EXTENSIONS):
        return True
    parts = set(normalized.split("/"))
    if any(blocked in parts for blocked in BLOCKED_DIR_PATTERNS):
        return True
    return False


def find_secret_indicators(text: str) -> list[str]:
    """Return high-confidence secret indicators found in text."""

    return [label for label, pattern in _SECRET_PATTERNS if pattern.search(text)]


def _changed_paths(env: dict[str, str]) -> list[str]:
    raw = _git(["diff", "--cached", "--name-only", "-z"], env=env).stdout
    return [path for path in raw.split("\0") if path]


def _staged_text(path: str, env: dict[str, str]) -> str:
    result = subprocess.run(
        ["git", "show", f":{path}"],
        cwd=ROOT,
        env=env,
        check=False,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if result.returncode:
        return ""
    return result.stdout.decode("utf-8", errors="ignore")


def _staged_file_size(path: str, env: dict[str, str]) -> int:
    result = subprocess.run(
        ["git", "cat-file", "-s", f":{path}"],
        cwd=ROOT,
        env=env,
        check=False,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if result.returncode == 0:
        raw = result.stdout.decode("utf-8", errors="ignore").strip()
        if raw.isdigit():
            return int(raw)
    return 0


def _scan_staged(paths: list[str], env: dict[str, str]) -> list[str]:
    findings: list[str] = []
    for path in paths:
        if is_sensitive_path(path):
            findings.append(f"arquivo sensível ou bloqueado: {path}")
            continue
        file_size = _staged_file_size(path, env)
        if file_size > MAX_CHECKPOINT_FILE_SIZE:
            findings.append(
                f"arquivo excede tamanho máximo ({file_size} bytes > {MAX_CHECKPOINT_FILE_SIZE} bytes): {path}"
            )
            continue
        indicators = find_secret_indicators(_staged_text(path, env))
        findings.extend(f"{indicator}: {path}" for indicator in indicators)
    return findings


def _validate_branch(branch: str) -> None:
    if branch in {"main", "master"} or not branch.startswith("codex/"):
        raise CheckpointError(
            f"branch de sincronização inválida: {branch!r}; use uma branch codex/* dedicada"
        )


def _working_tree_has_changes() -> bool:
    result = _git(["status", "--porcelain=v1", "--untracked-files=all"])
    return bool(result.stdout.strip())


def _remote_head(remote: str, branch: str) -> str | None:
    result = _git(["ls-remote", "--heads", remote, f"refs/heads/{branch}"])
    output = result.stdout.strip()
    return output.split()[0] if output else None


def _has_commit(ref: str) -> bool:
    result = subprocess.run(
        ["git", "cat-file", "-e", f"{ref}^{{commit}}"],
        cwd=ROOT,
        check=False,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    return result.returncode == 0


def _is_ancestor(ancestor: str, descendant: str) -> bool:
    if ancestor == descendant:
        return True
    result = subprocess.run(
        ["git", "merge-base", "--is-ancestor", ancestor, descendant],
        cwd=ROOT,
        check=False,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    return result.returncode == 0


def _checkpoint_parents(head: str, remote_head: str | None) -> list[str]:
    if remote_head is None or remote_head == head:
        return [head]
    if _is_ancestor(remote_head, head):
        return [head]
    if _is_ancestor(head, remote_head):
        return [remote_head]
    # A merge checkpoint keeps both histories without force-pushing either one.
    return [remote_head, head]


def _working_tree_paths() -> list[str]:
    """Collect changed and untracked paths without writing Git objects."""

    outputs = (
        _git(["diff", "--name-only", "-z"]).stdout,
        _git(["diff", "--cached", "--name-only", "-z"]).stdout,
        _git(["ls-files", "--others", "--exclude-standard", "-z"]).stdout,
    )
    return sorted({path for output in outputs for path in output.split("\0") if path})


def _scan_working_tree(paths: list[str]) -> list[str]:
    """Scan the current files for the same risks used by the staged scan."""

    findings: list[str] = []
    for path in paths:
        if is_sensitive_path(path):
            findings.append(f"arquivo sensível ou bloqueado: {path}")
            continue
        candidate = (ROOT / path).resolve()
        if not candidate.is_relative_to(ROOT) or not candidate.is_file():
            continue
        file_size = candidate.stat().st_size
        if file_size > MAX_CHECKPOINT_FILE_SIZE:
            findings.append(
                f"arquivo excede tamanho máximo ({file_size} bytes > {MAX_CHECKPOINT_FILE_SIZE} bytes): {path}"
            )
            continue
        if file_size > 2_000_000:
            continue
        indicators = find_secret_indicators(candidate.read_bytes().decode("utf-8", errors="ignore"))
        findings.extend(f"{indicator}: {path}" for indicator in indicators)
    return findings


def _checkpoint_commit(remote: str, branch: str, *, dry_run: bool) -> tuple[str, list[str], bool]:
    head = _git(["rev-parse", "HEAD"]).stdout.strip()

    if dry_run:
        paths = _working_tree_paths()
        findings = _scan_working_tree(paths)
        if findings:
            formatted = "\n".join(f"- {finding}" for finding in findings)
            raise CheckpointError(
                "dry-run interrompido: possível segredo ou arquivo sensível detectado:\n"
                + formatted
            )
        return head, paths, bool(paths)

    remote_head = _remote_head(remote, branch)
    if remote_head and not _has_commit(remote_head):
        _git(["fetch", "--no-tags", remote, branch])

    has_changes = _working_tree_has_changes()

    if not has_changes and remote_head is None:
        return head, [], False
    if not has_changes and remote_head == head:
        return head, [], False
    if not has_changes and remote_head and _is_ancestor(remote_head, head):
        return head, [], False
    if not has_changes and remote_head and _is_ancestor(head, remote_head):
        return remote_head, [], False

    with tempfile.TemporaryDirectory(prefix="pareto-jules-index-") as temp_dir:
        env = os.environ.copy()
        env["GIT_INDEX_FILE"] = str(Path(temp_dir) / "index")
        _git(["read-tree", "HEAD"], env=env)
        _git(["add", "--all", "--", "."], env=env)

        paths = _changed_paths(env)
        findings = _scan_staged(paths, env)
        if findings:
            formatted = "\n".join(f"- {finding}" for finding in findings)
            raise CheckpointError(
                "checkpoint interrompido: possível segredo ou arquivo sensível detectado:\n"
                + formatted
            )

        tree = _git(["write-tree"], env=env).stdout.strip()
        timestamp = datetime.now().astimezone().strftime("%Y-%m-%d %H:%M %z")
        message_kind = "checkpoint local para Jules" if has_changes else "reconciliação do checkpoint Jules"
        message = f"chore(sync): {message_kind} ({timestamp})"
        commit_args = ["commit-tree", tree]
        for parent in _checkpoint_parents(head, remote_head):
            commit_args.extend(["-p", parent])
        commit_args.extend(["-m", message])
        commit = _git(commit_args, env=env).stdout.strip()
        return commit, paths, True


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--branch", default=DEFAULT_BRANCH)
    parser.add_argument("--remote", default="origin")
    parser.add_argument("--push", action="store_true", help="publica a branch de sincronização")
    parser.add_argument("--dry-run", action="store_true", help="inspeciona sem criar commit nem fazer push")
    args = parser.parse_args()

    try:
        _validate_branch(args.branch)
        _git(["rev-parse", "--show-toplevel"])
        commit, paths, created = _checkpoint_commit(args.remote, args.branch, dry_run=args.dry_run)
    except CheckpointError as error:
        print(f"ERRO: {error}", file=sys.stderr)
        return 2

    if args.dry_run:
        print(f"DRY-RUN: branch atual preservada; destino planejado: {args.remote}/{args.branch}")
        print(f"DRY-RUN: {len(paths)} arquivo(s) versionável(is) encontrado(s).")
        for path in paths[:80]:
            print(f"  - {path}")
        if len(paths) > 80:
            print(f"  ... e mais {len(paths) - 80}")
        return 0

    if created:
        print(f"Checkpoint criado: {commit}")
    else:
        print("Nenhuma alteração versionável encontrada; usando o HEAD atual.")

    if not args.push:
        print(f"Nenhum push executado. Use --push para publicar em {args.remote}/{args.branch}.")
        return 0

    _git(["push", args.remote, f"{commit}:refs/heads/{args.branch}"])
    print(f"Publicado em {args.remote}/{args.branch}: {commit}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
