"""Local, isolated HTTP benchmark for the Rust and Python read APIs.

PostgreSQL data, auth material, load limits, and requests are synthetic/local.
The runner compares complete status/body semantics before taking measurements.
"""
from __future__ import annotations

import argparse
import base64
import concurrent.futures
import ctypes
from ctypes import wintypes
import json
import os
import shutil
import socket
import statistics
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

try:
    import psutil
except ModuleNotFoundError:
    psutil = None


ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG = Path(r"C:\Program Files\PostgreSQL\18\bin")
FIXTURES = {
    "sales": HERE / "fixtures" / "sales_dashboard.sql",
    "inventory": HERE / "fixtures" / "supply_api.psql",
}
CASES = {
    "sales_dashboard": {
        "fixture": "sales", "company": "parity-fixture", "subject": "parity-sub",
        "path": "/api/v1/sales/dashboard?start_date=2026-04-01&end_date=2026-04-30&include_products=true",
    },
    "inventory_analytics": {
        "fixture": "inventory", "company": "supply-parity", "subject": "active-sub",
        "path": "/api/v1/inventory/analytics",
    },
    "health": {"fixture": None, "company": None, "subject": None, "path": "/health"},
}
KID = "pareto-read-benchmark"


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def public_jwks(key: rsa.RSAPrivateKey) -> dict:
    numbers = key.public_key().public_numbers()
    return {"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
                      "n": b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
                      "e": b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big"))}]}


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def get(base: str, case: dict, token: str | None) -> tuple[int, object]:
    headers = {"Accept": "application/json"}
    if token:
        headers.update({"Authorization": f"Bearer {token}", "x-company-slug": case["company"]})
    request = urllib.request.Request(base + case["path"], headers=headers, method="GET")
    try:
        response = urllib.request.urlopen(request, timeout=30)
    except urllib.error.HTTPError as error:
        raw = error.read()
        try:
            return error.code, json.loads(raw) if raw else None
        except ValueError:
            return error.code, raw.decode("utf-8", errors="replace")
    with response:
        raw = response.read()
        return response.status, json.loads(raw) if raw else None


def business_value(value):
    if isinstance(value, dict):
        return {key: business_value(child) for key, child in sorted(value.items()) if key != "timestamp"}
    if isinstance(value, list):
        return [business_value(child) for child in value]
    if isinstance(value, float):
        return round(value, 6)
    return value


def percentile(values: list[float], pct: float) -> float:
    ordered = sorted(values)
    index = max(0, min(len(ordered) - 1, int((len(ordered) - 1) * pct + 0.5)))
    return ordered[index]


def issue_token(key, issuer: str, subject: str) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode({"sub": subject, "iss": issuer, "iat": now,
                       "exp": now + timedelta(minutes=45)}, key, algorithm="RS256",
                      headers={"kid": KID})


class Runtime:
    def __init__(self, name: str, db_url: str, port: int, issuer: str, jwks_url: str,
                 rust_bin: Path | None, scratch: Path):
        self.name, self.db_url, self.port = name, db_url, port
        env = os.environ.copy()
        env.update({"DATABASE_URL": db_url, "CLERK_ISSUER": issuer,
                    "CLERK_JWKS_URL": jwks_url, "ENV": "test",
                    "SECRET_KEY": "local-read-benchmark-only", "RUST_LOG": "error"})
        if name == "python":
            env["BIND_ADDR"] = f"127.0.0.1:{port}"
            env["PYTHONPATH"] = str(ROOT / "backend")
            command = [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1",
                       "--port", str(port), "--lifespan", "off", "--log-level", "error"]
            cwd = ROOT / "backend"
        else:
            env["BIND_ADDR"] = f"127.0.0.1:{port}"
            command, cwd = [str(rust_bin)], ROOT / "backend-rust"
        self.log_handle = (scratch / f"{name}-{port}.log").open("w", encoding="utf-8")
        self.process = subprocess.Popen(command, cwd=cwd, env=env, stdout=self.log_handle,
                                        stderr=subprocess.STDOUT)
        self.base = f"http://127.0.0.1:{port}"

    def ready(self):
        deadline = time.monotonic() + 90
        while time.monotonic() < deadline:
            if self.process.poll() is not None:
                raise RuntimeError(f"{self.name} exited during startup ({self.process.returncode})")
            try:
                with urllib.request.urlopen(self.base + "/health", timeout=2):
                    return
            except (OSError, urllib.error.URLError):
                time.sleep(0.2)
        raise RuntimeError(f"{self.name} did not become ready within 90 seconds")

    def stop(self):
        if os.name == "nt":
            for pid in reversed(_win32_tree_pids(self.process.pid)):
                if pid != self.process.pid:
                    _win32_terminate_pid(pid)
        if self.process.poll() is None:
            self.process.terminate()
            try:
                self.process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait(timeout=5)
        self.log_handle.close()


class _ProcessMemoryCounters(ctypes.Structure):
    _fields_ = [
        ("cb", wintypes.DWORD),
        ("PageFaultCount", wintypes.DWORD),
        ("PeakWorkingSetSize", ctypes.c_size_t),
        ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
        ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t),
        ("PeakPagefileUsage", ctypes.c_size_t),
    ]


class _ProcessEntry32W(ctypes.Structure):
    _fields_ = [
        ("dwSize", wintypes.DWORD),
        ("cntUsage", wintypes.DWORD),
        ("th32ProcessID", wintypes.DWORD),
        ("th32DefaultHeapID", ctypes.c_size_t),
        ("th32ModuleID", wintypes.DWORD),
        ("cntThreads", wintypes.DWORD),
        ("th32ParentProcessID", wintypes.DWORD),
        ("pcPriClassBase", wintypes.LONG),
        ("dwFlags", wintypes.DWORD),
        ("szExeFile", wintypes.WCHAR * 260),
    ]


def _win32_kernel32():
    if os.name != "nt":
        return None
    cached = getattr(_win32_kernel32, "_dll", None)
    if cached is not None:
        return cached
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    k32.OpenProcess.restype = wintypes.HANDLE
    k32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    k32.CloseHandle.restype = wintypes.BOOL
    k32.CloseHandle.argtypes = [wintypes.HANDLE]
    k32.TerminateProcess.restype = wintypes.BOOL
    k32.TerminateProcess.argtypes = [wintypes.HANDLE, wintypes.UINT]
    k32.CreateToolhelp32Snapshot.restype = wintypes.HANDLE
    k32.CreateToolhelp32Snapshot.argtypes = [wintypes.DWORD, wintypes.DWORD]
    k32.Process32FirstW.restype = wintypes.BOOL
    k32.Process32FirstW.argtypes = [wintypes.HANDLE, ctypes.POINTER(_ProcessEntry32W)]
    k32.Process32NextW.restype = wintypes.BOOL
    k32.Process32NextW.argtypes = [wintypes.HANDLE, ctypes.POINTER(_ProcessEntry32W)]
    k32.K32GetProcessMemoryInfo.restype = wintypes.BOOL
    k32.K32GetProcessMemoryInfo.argtypes = [wintypes.HANDLE, ctypes.POINTER(_ProcessMemoryCounters), wintypes.DWORD]
    k32.GetProcessTimes.restype = wintypes.BOOL
    k32.GetProcessTimes.argtypes = [
        wintypes.HANDLE,
        ctypes.POINTER(wintypes.FILETIME),
        ctypes.POINTER(wintypes.FILETIME),
        ctypes.POINTER(wintypes.FILETIME),
        ctypes.POINTER(wintypes.FILETIME),
    ]
    _win32_kernel32._dll = k32
    return k32


def _win32_tree_pids(root_pid: int) -> list[int]:
    k32 = _win32_kernel32()
    if k32 is None:
        return [root_pid]
    snap = k32.CreateToolhelp32Snapshot(0x00000002, 0)
    if snap in (None, wintypes.HANDLE(-1).value):
        return [root_pid]
    children: dict[int, list[int]] = {}
    try:
        entry = _ProcessEntry32W()
        entry.dwSize = ctypes.sizeof(_ProcessEntry32W)
        ok = k32.Process32FirstW(snap, ctypes.byref(entry))
        while ok:
            children.setdefault(int(entry.th32ParentProcessID), []).append(int(entry.th32ProcessID))
            ok = k32.Process32NextW(snap, ctypes.byref(entry))
    finally:
        k32.CloseHandle(snap)
    ordered: list[int] = []
    stack = [root_pid]
    while stack:
        pid = stack.pop(0)
        if pid not in ordered:
            ordered.append(pid)
            stack.extend(children.get(pid, ()))
    return ordered


def _win32_terminate_pid(pid: int):
    k32 = _win32_kernel32()
    if k32 is None:
        return
    handle = k32.OpenProcess(0x0001, False, pid)
    if handle:
        try:
            k32.TerminateProcess(handle, 1)
        finally:
            k32.CloseHandle(handle)


class _Win32Probe:
    def __init__(self, root_pid: int):
        self._k32 = _win32_kernel32()
        if self._k32 is None:
            raise RuntimeError("psutil is required on non-Windows platforms")
        self._root_pid = root_pid
        self._handles: dict[int, int] = {}
        self.refresh_pids()

    def refresh_pids(self) -> list[int]:
        pids = _win32_tree_pids(self._root_pid)
        for pid in pids:
            if pid not in self._handles:
                handle = self._k32.OpenProcess(0x1000 | 0x0010, False, pid)
                if handle:
                    self._handles[pid] = handle
        return pids

    def rss_by_pid(self) -> dict[int, int]:
        out: dict[int, int] = {}
        pmc = _ProcessMemoryCounters()
        pmc.cb = ctypes.sizeof(_ProcessMemoryCounters)
        for pid, handle in list(self._handles.items()):
            if self._k32.K32GetProcessMemoryInfo(handle, ctypes.byref(pmc), pmc.cb):
                out[pid] = int(pmc.WorkingSetSize)
        return out

    def cpu_by_pid(self) -> dict[int, float]:
        out: dict[int, float] = {}
        ft_c, ft_e, ft_k, ft_u = (
            wintypes.FILETIME(),
            wintypes.FILETIME(),
            wintypes.FILETIME(),
            wintypes.FILETIME(),
        )
        for pid, handle in list(self._handles.items()):
            if self._k32.GetProcessTimes(
                handle, ctypes.byref(ft_c), ctypes.byref(ft_e), ctypes.byref(ft_k), ctypes.byref(ft_u)
            ):
                user_100ns = (ft_u.dwHighDateTime << 32) | ft_u.dwLowDateTime
                kernel_100ns = (ft_k.dwHighDateTime << 32) | ft_k.dwLowDateTime
                out[pid] = (user_100ns + kernel_100ns) * 1e-7
        return out

    def close(self):
        for handle in self._handles.values():
            self._k32.CloseHandle(handle)
        self._handles.clear()


class Sampler:
    def __init__(self, process: subprocess.Popen):
        self.root_pid = process.pid
        self.target = psutil.Process(process.pid) if psutil is not None else None
        self.win32 = _Win32Probe(process.pid) if psutil is None else None
        self.peak_rss = 0
        self.cpu_start: dict[int, float] = {}
        self.cpu_last: dict[int, float] = {}
        self.cpu_end_total = 0.0
        self.running = False
        self.thread = None

    def _read_tree_rss(self, refresh: bool = False) -> int:
        if self.target is not None:
            procs = [self.target, *self.target.children(recursive=True)]
            total = 0
            for proc in procs:
                try:
                    total += proc.memory_info().rss
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    pass
            return total
        if refresh:
            self.win32.refresh_pids()
        return sum(self.win32.rss_by_pid().values())

    def _read_tree_cpu(self, refresh: bool = False) -> dict[int, float]:
        if self.target is not None:
            procs = [self.target, *self.target.children(recursive=True)]
            out: dict[int, float] = {}
            for proc in procs:
                try:
                    out[proc.pid] = sum(proc.cpu_times()[:2])
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    pass
            return out
        if refresh:
            self.win32.refresh_pids()
        return self.win32.cpu_by_pid()

    def start(self):
        self.cpu_start = self._read_tree_cpu(refresh=True)
        self.cpu_last = dict(self.cpu_start)
        self.peak_rss = max(self.peak_rss, self._read_tree_rss(refresh=False))
        self.running = True
        self.thread = threading.Thread(target=self.sample, daemon=True)
        self.thread.start()

    def sample(self):
        tick = 0
        while self.running:
            try:
                refresh = (tick % 25 == 0)
                self.peak_rss = max(self.peak_rss, self._read_tree_rss(refresh=refresh))
                if refresh:
                    for pid, cpu in self._read_tree_cpu(refresh=False).items():
                        self.cpu_start.setdefault(pid, 0.0)
                        self.cpu_last[pid] = cpu
            except Exception:
                return
            tick += 1
            time.sleep(0.01)

    def stop(self):
        self.running = False
        if self.thread:
            self.thread.join(timeout=1)
        try:
            self.peak_rss = max(self.peak_rss, self._read_tree_rss(refresh=True))
            for pid, cpu in self._read_tree_cpu(refresh=False).items():
                self.cpu_start.setdefault(pid, 0.0)
                self.cpu_last[pid] = cpu
            self.cpu_end_total = sum(
                max(0.0, self.cpu_last[pid] - self.cpu_start.get(pid, 0.0)) for pid in self.cpu_last
            )
        except Exception:
            pass
        finally:
            if self.win32 is not None:
                self.win32.close()
            if self.win32 is not None:
                self.win32.close()


def request_many(base: str, case: dict, token: str | None, count: int, concurrency: int) -> list[float]:
    def worker(n):
        times = []
        for _ in range(n):
            started = time.perf_counter_ns()
            status, _ = get(base, case, token)
            elapsed = (time.perf_counter_ns() - started) / 1_000_000
            if status != 200:
                raise RuntimeError(f"unexpected HTTP {status} for {case['path']}")
            times.append(elapsed)
        return times

    chunks = [count // concurrency + (i < count % concurrency) for i in range(concurrency)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=concurrency) as pool:
        return [duration for result in pool.map(worker, chunks) for duration in result]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", required=True, type=Path, help="already-built Rust API executable; no build is run")
    parser.add_argument("--concurrency", type=int, nargs="+", default=[1, 8])
    parser.add_argument("--warmup", type=int, default=8, help="requests per process phase (kept under the app's local 100/minute limit)")
    parser.add_argument("--samples", type=int, default=90, help="measured requests per process phase (kept under the app's local 100/minute limit)")
    parser.add_argument("--output", type=Path, default=HERE / "benchmark_read_apis.json")
    args = parser.parse_args()
    rust_bin = args.rust_bin.resolve()
    if not rust_bin.is_file():
        raise SystemExit(f"Rust executable not found: {rust_bin}")
    if args.samples < 30 or args.warmup < 5 or args.samples + args.warmup > 99 or any(c < 1 for c in args.concurrency):
        raise SystemExit("Use at least 30 measured requests, 5 warmup requests, at most 99 combined requests per phase, and positive concurrency values")
    if not PYTHON.is_file() or any(not (PG / exe).is_file() for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 executables")

    scratch = Path(tempfile.mkdtemp(prefix="pareto-read-benchmark-"))
    pg_data, pg_log = scratch / "postgres-data", scratch / "postgres.log"
    pg_port, issuer_port = free_port(), free_port()
    issuer = f"http://127.0.0.1:{issuer_port}"
    jwks_url = issuer + "/.well-known/jwks.json"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwks = json.dumps(public_jwks(key)).encode()

    class JwksHandler(BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            if self.path != "/.well-known/jwks.json":
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            self.wfile.write(jwks)

        def log_message(self, *_args):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", issuer_port), JwksHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    pg_started = False
    results = {"created_at": datetime.now(timezone.utc).isoformat(), "machine": os.environ.get("COMPUTERNAME"),
               "method": {"postgresql": "18, disposable local instance", "auth": "synthetic RS256 JWT + local JWKS",
                          "phases": "semantic comparison first; then one API process at a time, isolated DB per runtime/endpoint/concurrency",
                          "warmup_requests_per_phase": args.warmup, "measured_requests_per_phase": args.samples,
                          "rate_limit_control": "default 100/minute; each phase uses at most 99 requests including health readiness when measuring /health",
                          "concurrency": args.concurrency, "latency": "HTTP request round trip, milliseconds",
                          "throughput": "successful requests divided by measured phase wall time",
                          "cpu": "process user+system CPU time divided by phase wall time; one core = 100%",
                          "memory": "peak RSS sampled every 10 ms during measured phase",
                          "fixtures": {name: str(path.relative_to(ROOT)) for name, path in FIXTURES.items()}},
               "rust_binary": {"path": str(rust_bin), "sha256": None, "build_type": "release" if "release" in rust_bin.parts else "debug/other",
                               "last_write_time": datetime.fromtimestamp(rust_bin.stat().st_mtime, timezone.utc).isoformat()},
               "parity": [], "measurements": []}
    import hashlib
    digest = hashlib.sha256()
    with rust_bin.open("rb") as binary:
        for block in iter(lambda: binary.read(1024 * 1024), b""):
            digest.update(block)
    results["rust_binary"]["sha256"] = digest.hexdigest()
    source_files = list((ROOT / "backend-rust" / "src").rglob("*.rs"))
    newest_source = max((p.stat().st_mtime for p in source_files), default=0)
    results["rust_binary"]["newer_than_rust_sources"] = rust_bin.stat().st_mtime >= newest_source
    results["rust_binary"]["newest_rust_source_time"] = datetime.fromtimestamp(newest_source, timezone.utc).isoformat()
    tokens = {case["subject"]: issue_token(key, issuer, case["subject"])
              for case in CASES.values() if case["subject"]}

    def create_db(db_name: str, fixture_name: str | None) -> str:
        subprocess.run([str(PG / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db_name], check=True)
        url = f"postgresql://postgres@127.0.0.1:{pg_port}/{db_name}"
        if fixture_name:
            subprocess.run([str(PG / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURES[fixture_name])],
                           check=True, stdout=subprocess.DEVNULL)
        return url

    try:
        subprocess.run([str(PG / "initdb.exe"), "-D", str(pg_data), "-U", "postgres", "--auth=trust", "--encoding=UTF8", "--locale=C"],
                       check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG / "pg_ctl.exe"), "-D", str(pg_data), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(pg_log), "start"],
                       check=True, stdout=subprocess.DEVNULL)
        pg_started = True

        # Phase A: status and complete business fields must agree before load is measured.
        for case_name, case in CASES.items():
            runtimes = []
            for runtime_name in ("python", "rust"):
                db_url = create_db(f"parity_{case_name}_{runtime_name}", case["fixture"])
                runtime = Runtime(runtime_name, db_url, free_port(), issuer, jwks_url,
                                  rust_bin if runtime_name == "rust" else None, scratch)
                runtime.ready()
                runtimes.append(runtime)
            try:
                observed = []
                for runtime in runtimes:
                    observed.append(get(runtime.base, case, tokens.get(case["subject"])))
                equal = (observed[0][0] == observed[1][0] == 200 and
                         business_value(observed[0][1]) == business_value(observed[1][1]))
                parity = {"case": case_name, "python_status": observed[0][0], "rust_status": observed[1][0],
                          "business_fields_equal": business_value(observed[0][1]) == business_value(observed[1][1]),
                          "passed": equal}
                if not equal:
                    parity["python_body"] = observed[0][1]
                    parity["rust_body"] = observed[1][1]
                results["parity"].append(parity)
            finally:
                for runtime in runtimes:
                    runtime.stop()
        if not all(row["passed"] for row in results["parity"]):
            results["benchmark_status"] = "not_measured_parity_failed"
            return write_result(args.output, results, 2)

        # Phase B: fresh process/database per cell so load and process metrics do not overlap.
        for case_name, case in CASES.items():
            for concurrency in args.concurrency:
                for runtime_name in ("python", "rust"):
                    suffix = f"{case_name}_{runtime_name}_c{concurrency}"
                    db_url = create_db(suffix, case["fixture"])
                    runtime = Runtime(runtime_name, db_url, free_port(), issuer, jwks_url,
                                      rust_bin if runtime_name == "rust" else None, scratch)
                    try:
                        runtime.ready()
                        token = tokens.get(case["subject"])
                        request_many(runtime.base, case, token, args.warmup, concurrency)
                        sampler = Sampler(runtime.process)
                        sampler.start()
                        started = time.perf_counter()
                        latencies = request_many(runtime.base, case, token, args.samples, concurrency)
                        wall = time.perf_counter() - started
                        sampler.stop()
                        cpu_secs = max(0.0, sampler.cpu_end_total)
                        results["measurements"].append({
                            "case": case_name, "runtime": runtime_name, "concurrency": concurrency,
                            "samples": len(latencies), "warmup": args.warmup,
                            "p50_ms": round(percentile(latencies, .50), 3),
                            "p95_ms": round(percentile(latencies, .95), 3),
                            "p99_ms": round(percentile(latencies, .99), 3),
                            "mean_ms": round(statistics.fmean(latencies), 3),
                            "throughput_rps": round(len(latencies) / wall, 2),
                            "wall_seconds": round(wall, 3),
                            "peak_rss_mb": round(sampler.peak_rss / (1024 * 1024), 2),
                            "cpu_seconds": round(cpu_secs, 3),
                            "cpu_percent_one_core": round(cpu_secs / wall * 100, 2),
                            "status": 200,
                        })
                    finally:
                        runtime.stop()
        results["benchmark_status"] = "completed"
        return write_result(args.output, results, 0)
    finally:
        if pg_started:
            subprocess.run([str(PG / "pg_ctl.exe"), "-D", str(pg_data), "stop", "-m", "fast"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        jwks_server.shutdown()
        shutil.rmtree(scratch, ignore_errors=True)


def write_result(path: Path, results: dict, exit_code: int) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(results, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps(results, indent=2, ensure_ascii=False))
    print(f"Result saved to {path}")
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
