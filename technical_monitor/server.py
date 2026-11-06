"""Serve the standalone Pareto technical monitor on localhost.

The monitor deliberately uses only the Python standard library. It probes
public application surfaces and optional GitHub workflow metadata server-side,
so credentials never reach the browser. It is an observer, not a control plane.
"""

from __future__ import annotations

import argparse
import ctypes
import json
import os
import platform
import shutil
import socket
import threading
import time
import webbrowser
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin
from urllib.request import Request, urlopen


ROOT_DIR = Path(__file__).resolve().parents[1]
INDEX_PATH = Path(__file__).resolve().parent / "static" / "index.html"
DEFAULT_BACKEND_URL = "https://pareto-backend.kindgrass-6cb50414.brazilsouth.azurecontainerapps.io"
DEFAULT_FRONTEND_URL = "https://pareto-2-0.vercel.app"
DEFAULT_GITHUB_REPOSITORY = "Guigorez/pareto-2.0"
DEFAULT_PORT = 9000
SNAPSHOT_TTL_SECONDS = 15

PAGE_TARGETS = (
    ("home", "Home", "Visão geral", "/home"),
    ("tasks", "Tarefas", "Trabalho", "/tarefas"),
    ("sales", "Vendas", "Comercial", "/vendas"),
    ("inventory", "Estoque", "Operação", "/vendas/inventario"),
    ("purchases", "Compras", "Suprimentos", "/compras"),
    ("finance", "Financeiro", "Financeiro", "/financeiro"),
    ("settings", "Configurações", "Administração", "/configuracoes?tab=geral"),
)

LOCAL_SERVICES = (
    ("local-backend", "Backend local", "FastAPI", 8000),
    ("local-frontend", "Frontend local", "Next.js", 3000),
    ("local-database", "PostgreSQL local", "Banco", 5432),
)

SYNC_SCHEDULE = (
    {"time": "08:00", "mode": "delta", "scope": "vendas + estoque"},
    {"time": "14:00", "mode": "delta", "scope": "vendas + estoque"},
    {"time": "17:00", "mode": "delta", "scope": "vendas + estoque"},
    {"time": "23:59", "mode": "full", "scope": "vendas + estoque"},
    {
        "time": "02:00",
        "mode": "reconcile",
        "scope": "últimos dois meses",
    },
)


def _utc_now() -> str:
    return datetime.now(UTC).isoformat()


def _clamp_percent(value: float) -> float:
    return round(max(0.0, min(100.0, value)), 1)


class _MemoryStatus(ctypes.Structure):
    _fields_ = [
        ("dwLength", ctypes.c_ulong),
        ("dwMemoryLoad", ctypes.c_ulong),
        ("ullTotalPhys", ctypes.c_ulonglong),
        ("ullAvailPhys", ctypes.c_ulonglong),
        ("ullTotalPageFile", ctypes.c_ulonglong),
        ("ullAvailPageFile", ctypes.c_ulonglong),
        ("ullTotalVirtual", ctypes.c_ulonglong),
        ("ullAvailVirtual", ctypes.c_ulonglong),
        ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
    ]


def _windows_filetime(value: Any) -> int:
    return (value.dwHighDateTime << 32) + value.dwLowDateTime


def _windows_cpu_percent() -> float | None:
    if platform.system() != "Windows":
        return None

    from ctypes import wintypes

    def sample() -> tuple[int, int]:
        idle = wintypes.FILETIME()
        kernel = wintypes.FILETIME()
        user = wintypes.FILETIME()
        if not ctypes.windll.kernel32.GetSystemTimes(
            ctypes.byref(idle),
            ctypes.byref(kernel),
            ctypes.byref(user),
        ):
            raise OSError("GetSystemTimes failed")
        idle_ticks = _windows_filetime(idle)
        total_ticks = _windows_filetime(kernel) + _windows_filetime(user)
        return idle_ticks, total_ticks

    try:
        idle_before, total_before = sample()
        time.sleep(0.075)
        idle_after, total_after = sample()
        total_delta = total_after - total_before
        if total_delta <= 0:
            return None
        idle_delta = idle_after - idle_before
        return _clamp_percent((1 - idle_delta / total_delta) * 100)
    except (AttributeError, OSError):
        return None


def _cpu_percent() -> float | None:
    windows_value = _windows_cpu_percent()
    if windows_value is not None:
        return windows_value
    try:
        load = os.getloadavg()[0]
        return _clamp_percent(load / max(1, os.cpu_count() or 1) * 100)
    except (AttributeError, OSError):
        return None


def _memory_snapshot() -> dict[str, float | None]:
    if platform.system() == "Windows":
        status = _MemoryStatus()
        status.dwLength = ctypes.sizeof(_MemoryStatus)
        try:
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status)):
                total = status.ullTotalPhys
                used = total - status.ullAvailPhys
                return {
                    "percent": _clamp_percent(status.dwMemoryLoad),
                    "used_gb": round(used / (1024**3), 1),
                    "total_gb": round(total / (1024**3), 1),
                }
        except AttributeError:
            pass

    meminfo = Path("/proc/meminfo")
    if meminfo.exists():
        values: dict[str, int] = {}
        for line in meminfo.read_text(encoding="utf-8").splitlines():
            key, _, raw_value = line.partition(":")
            if raw_value:
                values[key] = int(raw_value.strip().split()[0]) * 1024
        total = values.get("MemTotal", 0)
        available = values.get("MemAvailable", 0)
        if total:
            used = total - available
            return {
                "percent": _clamp_percent(used / total * 100),
                "used_gb": round(used / (1024**3), 1),
                "total_gb": round(total / (1024**3), 1),
            }

    return {"percent": None, "used_gb": None, "total_gb": None}


def _system_snapshot() -> dict[str, Any]:
    disk = shutil.disk_usage(ROOT_DIR)
    if platform.system() == "Windows":
        try:
            uptime_seconds = int(ctypes.windll.kernel32.GetTickCount64() / 1000)
        except AttributeError:
            uptime_seconds = None
    else:
        uptime_seconds = None
        uptime_path = Path("/proc/uptime")
        if uptime_path.exists():
            uptime_seconds = int(float(uptime_path.read_text().split()[0]))

    return {
        "os": platform.system(),
        "release": platform.release(),
        "python": platform.python_version(),
        "cpu_percent": _cpu_percent(),
        "memory": _memory_snapshot(),
        "disk": {
            "percent": _clamp_percent(disk.used / disk.total * 100),
            "used_gb": round(disk.used / (1024**3), 1),
            "total_gb": round(disk.total / (1024**3), 1),
        },
        "uptime_seconds": uptime_seconds,
    }


def _status_for_http(status_code: int | None, latency_ms: float | None) -> str:
    if status_code is None:
        return "critical"
    if status_code >= 500:
        return "critical"
    if status_code >= 400 or (latency_ms is not None and latency_ms >= 2500):
        return "warning"
    return "healthy"


def _probe_url(
    target_id: str,
    label: str,
    area: str,
    url: str,
    timeout: float = 6.0,
) -> dict[str, Any]:
    started = time.perf_counter()
    request = Request(
        url,
        headers={
            "User-Agent": "Pareto-Technical-Monitor/1.0",
            "Cache-Control": "no-cache",
        },
        method="GET",
    )
    status_code: int | None = None
    final_url = url
    error: str | None = None

    try:
        with urlopen(request, timeout=timeout) as response:
            status_code = response.status
            final_url = response.geturl()
            response.read(1)
    except HTTPError as exc:
        status_code = exc.code
        final_url = exc.geturl()
        error = f"HTTP {exc.code}"
    except (URLError, TimeoutError, OSError) as exc:
        error = type(exc).__name__

    elapsed_ms = round((time.perf_counter() - started) * 1000, 1)
    latency_ms = elapsed_ms if status_code is not None else None
    redirected = final_url.rstrip("/") != url.rstrip("/")
    return {
        "id": target_id,
        "label": label,
        "area": area,
        "url": url,
        "status": _status_for_http(status_code, latency_ms),
        "status_code": status_code,
        "latency_ms": latency_ms,
        "redirected": redirected,
        "error": error,
        "failure_ms": elapsed_ms if status_code is None else None,
        "checked_at": _utc_now(),
    }


def _probe_port(
    target_id: str,
    label: str,
    area: str,
    port: int,
) -> dict[str, Any]:
    started = time.perf_counter()
    is_up = False
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=0.35):
            is_up = True
    except OSError:
        pass
    latency_ms = round((time.perf_counter() - started) * 1000, 1)
    return {
        "id": target_id,
        "label": label,
        "area": area,
        "port": port,
        "status": "healthy" if is_up else "offline",
        "status_code": None,
        "latency_ms": latency_ms if is_up else None,
        "redirected": False,
        "error": None if is_up else "Serviço local não iniciado",
        "checked_at": _utc_now(),
    }


def _workflow_snapshot(
    repository: str,
    workflow_file: str,
    label: str,
) -> dict[str, Any]:
    token = os.getenv("GITHUB_TOKEN", "").strip()
    api_url = (
        f"https://api.github.com/repos/{repository}/actions/workflows/"
        f"{workflow_file}/runs?per_page=1"
    )
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "Pareto-Technical-Monitor/1.0",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"

    try:
        with urlopen(Request(api_url, headers=headers), timeout=6.0) as response:
            data = json.load(response)
        runs = data.get("workflow_runs") or []
        if not runs:
            return {
                "label": label,
                "status": "unknown",
                "summary": "Nenhuma execução encontrada",
                "url": f"https://github.com/{repository}/actions/workflows/{workflow_file}",
            }
        run = runs[0]
        conclusion = run.get("conclusion")
        run_status = run.get("status")
        if run_status != "completed":
            health = "warning"
        elif conclusion == "success":
            health = "healthy"
        else:
            health = "critical"
        return {
            "label": label,
            "status": health,
            "workflow_status": run_status,
            "conclusion": conclusion,
            "started_at": run.get("run_started_at") or run.get("created_at"),
            "updated_at": run.get("updated_at"),
            "branch": run.get("head_branch"),
            "sha": (run.get("head_sha") or "")[:8],
            "summary": run.get("display_title") or run.get("name") or label,
            "url": run.get("html_url")
            or f"https://github.com/{repository}/actions/workflows/{workflow_file}",
        }
    except HTTPError as exc:
        summary = (
            "Repositório privado: configure GITHUB_TOKEN somente no processo local"
            if exc.code in {401, 403, 404} and not token
            else f"GitHub respondeu HTTP {exc.code}"
        )
    except (URLError, TimeoutError, OSError, ValueError) as exc:
        summary = f"GitHub indisponível: {type(exc).__name__}"

    return {
        "label": label,
        "status": "unknown",
        "summary": summary,
        "url": f"https://github.com/{repository}/actions/workflows/{workflow_file}",
    }


def build_snapshot() -> dict[str, Any]:
    backend_url = os.getenv("PARETO_BACKEND_URL", DEFAULT_BACKEND_URL).rstrip("/")
    frontend_url = os.getenv("PARETO_FRONTEND_URL", DEFAULT_FRONTEND_URL).rstrip("/")
    repository = os.getenv("GITHUB_REPOSITORY", DEFAULT_GITHUB_REPOSITORY).strip()

    remote_jobs = [
        (
            _probe_url,
            ("cloud-backend", "Backend produção", "Cloud", f"{backend_url}/health"),
        ),
        (
            _probe_url,
            ("cloud-frontend", "Frontend produção", "Cloud", frontend_url),
        ),
    ]
    remote_jobs.extend(
        (
            _probe_url,
            (f"page-{target_id}", label, area, urljoin(f"{frontend_url}/", path.lstrip("/"))),
        )
        for target_id, label, area, path in PAGE_TARGETS
    )

    with ThreadPoolExecutor(max_workers=8) as executor:
        remote_futures = [
            executor.submit(function, *arguments)
            for function, arguments in remote_jobs
        ]
        local_futures = [
            executor.submit(_probe_port, target_id, label, area, port)
            for target_id, label, area, port in LOCAL_SERVICES
        ]
        guardian_future = executor.submit(
            _workflow_snapshot,
            repository,
            "sre_observer.yml",
            "SRE Guardian",
        )
        sync_future = executor.submit(
            _workflow_snapshot,
            repository,
            "erp_sync.yml",
            "ERP Sync",
        )
        remote_targets = [future.result() for future in remote_futures]
        local_targets = [future.result() for future in local_futures]
        guardian = guardian_future.result()
        sync = sync_future.result()

    return {
        "generated_at": _utc_now(),
        "system": _system_snapshot(),
        "cloud": remote_targets[:2],
        "pages": remote_targets[2:],
        "local_services": local_targets,
        "automations": {"guardian": guardian, "sync": sync},
        "sync_policy": {
            "owner": "GitHub Actions + backend",
            "monitor_mode": "read_only",
            "schedule_timezone": "America/Bahia",
            "schedule": SYNC_SCHEDULE,
            "manual_url": (
                f"https://github.com/{repository}/actions/workflows/erp_sync.yml"
            ),
            "decision": (
                "O sync não pertence ao dev.bat. O backend executa a regra de "
                "negócio, o GitHub agenda e o monitor apenas observa."
            ),
        },
        "configuration": {
            "backend_url": backend_url,
            "frontend_url": frontend_url,
            "github_repository": repository,
            "github_token_configured": bool(os.getenv("GITHUB_TOKEN", "").strip()),
        },
    }


class SnapshotCache:
    def __init__(self, ttl_seconds: int = SNAPSHOT_TTL_SECONDS) -> None:
        self.ttl_seconds = ttl_seconds
        self._lock = threading.Lock()
        self._value: dict[str, Any] | None = None
        self._created_at = 0.0

    def get(self, force: bool = False) -> dict[str, Any]:
        with self._lock:
            expired = time.monotonic() - self._created_at >= self.ttl_seconds
            if force or self._value is None or expired:
                self._value = build_snapshot()
                self._created_at = time.monotonic()
            return self._value


SNAPSHOTS = SnapshotCache()


class TechnicalMonitorHandler(BaseHTTPRequestHandler):
    server_version = "ParetoTechnicalMonitor/1.0"

    def _send_headers(self, status: int, content_type: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; style-src 'self' 'unsafe-inline'; "
            "script-src 'self' 'unsafe-inline'; img-src 'self' data:; "
            "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
        )
        self.end_headers()

    def _send_json(self, payload: dict[str, Any], status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self._send_headers(status, "application/json; charset=utf-8")
        self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802
        path, _, query = self.path.partition("?")
        if path == "/":
            if not INDEX_PATH.exists():
                self._send_json({"error": "Monitor UI not found"}, status=500)
                return
            self._send_headers(200, "text/html; charset=utf-8")
            self.wfile.write(INDEX_PATH.read_bytes())
            return
        if path == "/api/snapshot":
            force = "refresh=1" in query
            try:
                self._send_json(SNAPSHOTS.get(force=force))
            except Exception as exc:  # keep the local UI alive on probe failures
                self._send_json(
                    {"error": type(exc).__name__, "generated_at": _utc_now()},
                    status=503,
                )
            return
        if path == "/health":
            self._send_json({"status": "ok", "timestamp": _utc_now()})
            return
        self._send_json({"error": "Not found"}, status=404)

    def log_message(self, format: str, *args: Any) -> None:
        if self.path != "/api/snapshot":
            super().log_message(format, *args)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Pareto standalone technical monitor")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument(
        "--check",
        action="store_true",
        help="Build one snapshot, print a safe summary and exit.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    if args.check:
        snapshot = build_snapshot()
        print(
            json.dumps(
                {
                    "generated_at": snapshot["generated_at"],
                    "cloud": snapshot["cloud"],
                    "automations": snapshot["automations"],
                    "page_count": len(snapshot["pages"]),
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return

    server = ThreadingHTTPServer(("127.0.0.1", args.port), TechnicalMonitorHandler)
    url = f"http://127.0.0.1:{args.port}"
    print(f"Pareto Technical Monitor: {url}")
    print("Somente localhost. Pressione Ctrl+C para encerrar.")
    if not args.no_browser:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nEncerrando Pareto Technical Monitor.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
