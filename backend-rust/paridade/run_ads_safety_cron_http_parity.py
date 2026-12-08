"""Compare the ADS safety-profile cron trigger against Python on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent))
import run_ads_analytics_http_parity as parity  # noqa: E402

PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
FIXTURE = ROOT / "backend-rust" / "paridade" / "fixtures" / "ads_safety_cron.psql"
CRON_SECRET = "synthetic-ads-cron-secret-only"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use a prebuilt Rust API executable")
    args = parser.parse_args()
    if not parity.PYTHON.is_file() or not FIXTURE.is_file() or any(
        not (PG_BIN / name).is_file()
        for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")
    ):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    pg_port, py_port, rs_port = (parity.free_port() for _ in range(3))
    scratch = Path(tempfile.mkdtemp(prefix="pareto-ads-safety-cron-parity-"))
    processes = []
    pg_started = False
    failures = 0
    try:
        subprocess.run(
            [str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pg_started = True
        names = ("ads_safety_cron_python", "ads_safety_cron_rust")
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for url in urls:
            subprocess.run(
                [str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", url.rsplit("/", 1)[1]],
                check=True,
                stdout=subprocess.DEVNULL,
            )
            parity.bootstrap(url)
            subprocess.run(
                [str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE)],
                check=True,
                stdout=subprocess.DEVNULL,
            )

        common = os.environ.copy() | {"ENV": "test", "SECRET_KEY": "synthetic-cron-parity-only", "CRON_SECRET": CRON_SECRET}
        pyenv = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rsenv = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        for key, directory in (("CARGO_HOME", ROOT / ".cargo-vendas"), ("RUSTUP_HOME", ROOT / ".rustup-vendas")):
            if directory.is_dir():
                rsenv[key] = str(directory)

        if args.rust_bin:
            rust_bin = args.rust_bin.resolve(strict=True)
        else:
            subprocess.run(
                ["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"],
                cwd=ROOT / "backend-rust",
                env=rsenv,
                check=True,
            )
            rust_bin = ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"

        rust_log = (scratch / "rust.log").open("w", encoding="utf-8")
        processes.append(subprocess.Popen(
            [str(parity.PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"],
            cwd=ROOT / "backend", env=pyenv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        ))
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rsenv, stdout=rust_log, stderr=rust_log))
        parity.wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        parity.wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", scratch / "rust.log")

        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        endpoint = "/api/v1/cron/ads/safety-profile/rebuild?window_days=7"

        def call(base: str, secret: str | None, path: str = endpoint):
            import urllib.error
            import urllib.request

            headers = {"x-cron-secret": secret} if secret is not None else {}
            request = urllib.request.Request(base + path, method="POST", headers=headers)
            try:
                with urllib.request.urlopen(request, timeout=20) as response:
                    body = response.read()
                    return response.status, json.loads(body) if body else None
            except urllib.error.HTTPError as error:
                body = error.read()
                return error.code, json.loads(body) if body else None

        def compare(label: str, path: str, secret: str | None, expected: int):
            nonlocal failures
            results = [call(base, secret, path) for base in bases]
            if any(status != expected for status, _ in results) or results[0] != results[1]:
                print(f"FAIL {label}: Python={results[0]} Rust={results[1]} expected={expected}")
                failures += 1
            else:
                print(f"OK {label}: HTTP {expected}")

        compare("missing secret", endpoint, None, 403)
        compare("invalid window", "/api/v1/cron/ads/safety-profile/rebuild?window_days=6", CRON_SECRET, 400)
        before = [
            parity.sql(url, "SELECT company_id||'|'||product_sku||'|'||to_char(cancel_rate_orders,'FM999999990.00')||'|'||to_char(cancel_rate_revenue,'FM999999990.00')||'|'||to_char(suggested_buffer_percent,'FM999999990.00') FROM ads_safety_profile WHERE product_sku LIKE 'CRON-SAFETY-%' ORDER BY company_id")
            for url in urls
        ]
        if before[0] != before[1] or "CRON-SAFETY-A|99.00|99.00|99.00" not in before[0] or "CRON-SAFETY-B|77.00|77.00|77.00" not in before[0]:
            print(f"FAIL initial effects differ: Python={before[0]!r} Rust={before[1]!r}")
            failures += 1

        results = [call(base, CRON_SECRET) for base in bases]
        expected_body = {
            "status": "accepted",
            "message": "ADS safety profile rebuild started in background.",
            "window_days": 7,
        }
        if any(status != 200 or body != expected_body for status, body in results):
            print(f"FAIL accepted response: Python={results[0]} Rust={results[1]}")
            failures += 1
        else:
            print("OK accepted response matches")

        expected_after = "1|CRON-SAFETY-A|50.00|75.00|75.00\n2|CRON-SAFETY-B|77.00|77.00|77.00"
        deadline = time.monotonic() + 30
        after = [""] * 2
        while time.monotonic() < deadline:
            after = [
                parity.sql(url, "SELECT company_id||'|'||product_sku||'|'||to_char(cancel_rate_orders,'FM999999990.00')||'|'||to_char(cancel_rate_revenue,'FM999999990.00')||'|'||to_char(suggested_buffer_percent,'FM999999990.00') FROM ads_safety_profile WHERE product_sku LIKE 'CRON-SAFETY-%' ORDER BY company_id")
                for url in urls
            ]
            if all(value == expected_after for value in after):
                break
            time.sleep(0.25)
        if after[0] != expected_after or after[1] != expected_after:
            print(f"FAIL effects after trigger: Python={after[0]!r} Rust={after[1]!r}, expected={expected_after!r}")
            failures += 1
        else:
            print("OK before/after effects match: company 1 rebuilt, company 2 failure rolled back and isolated")

        print(f"ADS safety cron HTTP parity failures: {failures}")
        if failures:
            print("Rust log:", (scratch / "rust.log").read_text(encoding="utf-8", errors="replace")[-6000:])
        rust_log.close()
        return int(bool(failures))
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
