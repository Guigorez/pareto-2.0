"""Compare purchase simulation responses and non-mutation on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import run_purchase_costs_http_parity as common

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = ROOT / "backend-rust" / "paridade" / "fixtures" / "purchase_simulation.json"
VARIANT_FIXTURE = ROOT / "backend-rust" / "paridade" / "fixtures" / "purchase_simulation_variants_contract.json"
PATH = "/api/v1/purchase/simulate"


def response_differences(left, right, path="$", tolerance=1e-7):
    """Return paths whose response values differ, allowing float serialization noise."""
    if isinstance(left, (int, float)) and not isinstance(left, bool) and isinstance(right, (int, float)) and not isinstance(right, bool):
        return [] if abs(left - right) <= tolerance * max(1.0, abs(left), abs(right)) else [(path, left, right)]
    if type(left) is not type(right):
        return [(path, left, right)]
    if isinstance(left, dict):
        diffs = []
        for key in sorted(set(left) | set(right)):
            if key not in left or key not in right:
                diffs.append((f"{path}.{key}", left.get(key, "<missing>"), right.get(key, "<missing>")))
            else:
                diffs.extend(response_differences(left[key], right[key], f"{path}.{key}", tolerance))
        return diffs
    if isinstance(left, list):
        diffs = []
        if len(left) != len(right):
            diffs.append((f"{path}.length", len(left), len(right)))
        for index, (a, b) in enumerate(zip(left, right)):
            diffs.extend(response_differences(a, b, f"{path}[{index}]", tolerance))
        return diffs
    return [] if left == right else [(path, left, right)]


def grant_simulation(pg_url: str) -> None:
    sql = """import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
async def main():
    url=os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://')
    engine=create_async_engine(url)
    async with engine.begin() as c:
        await c.execute(text(\"INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('procurement.simulate','procurement','simulate',false,now(),now()) ON CONFLICT (key) DO NOTHING\"))
        await c.execute(text(\"INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT 1,id,now() FROM access_capabilities WHERE key='procurement.simulate' ON CONFLICT DO NOTHING\"))
        await c.execute(text(\"INSERT INTO purchase_ncm_tax(company_id,ncm_code,ii_rate,ipi_rate,pis_rate,cofins_rate,icms_rate) VALUES (1,'11111111',0.125,0.04,0.021,0.0965,0.18),(1,'22222222',0.08,0.05,0.021,0.0965,0.18),(2,'99999999',0.5,0.5,0.5,0.5,0.5)\"))
        await c.execute(text(\"INSERT INTO app_config(company_id,key,value) VALUES (1,'difal_rate','14'),(1,'marketplace_SHOPEE_share','55'),(1,'marketplace_ML_share','35')\"))
    await engine.dispose()
asyncio.run(main())"""
    env = os.environ.copy()
    env.update(DATABASE_URL=pg_url, PYTHONPATH=str(ROOT / "backend"))
    subprocess.run([str(common.PYTHON), "-c", sql], cwd=ROOT / "backend", env=env, check=True)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--rust-bin", type=Path, help="existing pareto-sales-api executable")
    args = parser.parse_args()
    if not common.PYTHON.is_file() or any(not (common.PG_BIN / exe).is_file() for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    pg_port, jwks_port, py_port, rs_port = (common.free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    from datetime import datetime, timedelta, timezone
    import jwt
    from cryptography.hazmat.primitives.asymmetric import rsa
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": common.KID,
        "n": common.b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
        "e": common.b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big"))}]}).encode()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json": self.wfile.write(jwks)
        def log_message(self, *_): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
    import threading
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    scratch = Path(tempfile.mkdtemp(prefix="pareto-purchase-simulation-parity-"))
    pg_started = False
    processes: list[subprocess.Popen] = []
    log_handle = None
    python_log_handle = None
    try:
        pg_bin = common.PG_BIN
        subprocess.run([str(pg_bin / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(pg_bin / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{db}" for db in ("purchase_sim_py", "purchase_sim_rs"))
        for db in ("purchase_sim_py", "purchase_sim_rs"):
            subprocess.run([str(pg_bin / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db], check=True)
        os.environ.update(PURCHASE_COMPANY=common.COMPANY, PURCHASE_OTHER_COMPANY=common.OTHER_COMPANY)
        for url in urls:
            common.bootstrap(url)
            grant_simulation(url)

        now = datetime.now(timezone.utc)
        tokens = {sub: jwt.encode({"sub": sub, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key,
                                  algorithm="RS256", headers={"kid": common.KID})
                  for sub in ("cost-manager-sub", "cost-reader-sub", "other-reader-sub")}
        common_env = os.environ.copy() | {"CLERK_ISSUER": issuer, "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json", "ENV": "test", "SECRET_KEY": "simulation-parity-only"}
        pyenv = common_env | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rsenv = common_env | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        for name, var in ((".cargo-vendas", "CARGO_HOME"), (".rustup-vendas", "RUSTUP_HOME")):
            if (ROOT / name).is_dir(): rsenv[var] = str(ROOT / name)
        rust_bin = args.rust_bin.resolve() if args.rust_bin else ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"
        if not args.rust_bin:
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", env=rsenv, check=True)
        log_path = scratch / "rust.log"
        log_handle = log_path.open("w", encoding="utf-8")
        python_log_path = scratch / "python.log"
        python_log_handle = python_log_path.open("w", encoding="utf-8")
        processes.append(subprocess.Popen([str(common.PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "error"], cwd=ROOT / "backend", env=pyenv, stdout=python_log_handle, stderr=python_log_handle))
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rsenv, stdout=log_handle, stderr=log_handle))
        common.wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        common.wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", log_path)
        payload = json.loads(FIXTURE.read_text(encoding="utf-8"))
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        failures = 0
        for label, token, expected, company in (
            ("auth required", None, 401, common.COMPANY),
            ("capability denied", tokens["cost-reader-sub"], 403, common.COMPANY),
            ("company isolation", tokens["cost-manager-sub"], 403, common.OTHER_COMPANY),
        ):
            results = [common.request(base, token, PATH, "POST", payload, company=company) for base in bases]
            if results[0][0] == expected and results[1][0] == expected:
                print(f"OK {label}: both HTTP {expected}")
            else:
                print(f"FAIL {label}: Python={results[0]} Rust={results[1]}"); failures += 1
        py = common.request(bases[0], tokens["cost-manager-sub"], PATH, "POST", payload)
        rs = common.request(bases[1], tokens["cost-manager-sub"], PATH, "POST", payload)
        if py[0] == 200 and rs[0] == 200:
            differences = response_differences(py[1], rs[1])
            if differences:
                print(f"FAIL authorized multi-SKU simulation: {len(differences)} response differences")
                for path, python_value, rust_value in differences[:40]:
                    print(f"  {path}: Python={python_value!r} Rust={rust_value!r}")
                failures += 1
            else:
                print("OK authorized multi-SKU simulation: full HTTP responses match")
        else:
            rs_summary = {"status": rs[0], "detail": rs[1].get("detail") if isinstance(rs[1], dict) else rs[1]}
            print(f"FAIL authorized multi-SKU simulation: Python HTTP {py[0]}, Rust {json.dumps(rs_summary)}"); failures += 1

        # The Python handler currently cannot serialize transient variants:
        # PurchaseItemResponse requires id and item_id, while SimulationItem
        # only provides PurchaseItemVariantCreate. Keep this contract fixture
        # independent and assert the Rust calculation against its expected math.
        variant_case = json.loads(VARIANT_FIXTURE.read_text(encoding="utf-8"))
        py_variant = common.request(bases[0], tokens["cost-manager-sub"], PATH, "POST", variant_case["payload"])
        rs_variant = common.request(bases[1], tokens["cost-manager-sub"], PATH, "POST", variant_case["payload"])
        if py_variant[0] == 500 and rs_variant[0] == 200:
            print("KNOWN PYTHON VARIANT DEFECT: HTTP 500; response schema requires variants.0.id and variants.0.item_id")
        elif py_variant[0] == 200 and rs_variant[0] == 200:
            variant_diffs = response_differences(py_variant[1], rs_variant[1])
            if variant_diffs:
                print(f"FAIL variant HTTP parity: {len(variant_diffs)} differences")
                for path, python_value, rust_value in variant_diffs[:20]:
                    print(f"  {path}: Python={python_value!r} Rust={rust_value!r}")
                failures += 1
        else:
            print(f"FAIL variant contract statuses: Python={py_variant[0]} Rust={rs_variant[0]}")
            failures += 1
        actual_variants = rs_variant[1].get("items", [{}])[0].get("variants", []) if rs_variant[0] == 200 else []
        expected_variants = variant_case["expected_variants"]
        projected_variants = [{key: variant.get(key) for key in expected_variants[idx]} for idx, variant in enumerate(actual_variants[:len(expected_variants)])]
        differences = response_differences(expected_variants, projected_variants)
        if differences:
            print("FAIL variant Rust contract fixture:")
            for path, expected_value, actual_value in differences:
                print(f"  {path}: expected={expected_value!r} actual={actual_value!r}")
            failures += 1
        else:
            print("OK variant Rust contract fixture: per-SKU costs and margins match")

        def assert_http_parity(label: str, case_payload: dict):
            nonlocal failures
            py_res = common.request(bases[0], tokens["cost-manager-sub"], PATH, "POST", case_payload)
            rs_res = common.request(bases[1], tokens["cost-manager-sub"], PATH, "POST", case_payload)
            if py_res[0] == 200 and rs_res[0] == 200:
                diffs = response_differences(py_res[1], rs_res[1])
                if diffs:
                    print(f"FAIL {label}: {len(diffs)} response differences")
                    for path, pv, rv in diffs[:40]:
                        print(f"  {path}: Python={pv!r} Rust={rv!r}")
                    failures += 1
                else:
                    print(f"OK {label}: full HTTP responses match")
            else:
                print(f"FAIL {label}: Python={py_res[0]} Rust={rs_res[0]}")
                failures += 1

        assert_http_parity(
            "empty items simulation",
            {"items": [], "operation_params": {"name": "Empty sim", "exchange_rate": 5.0}},
        )

        assert_http_parity(
            "shared product, custom_costs, company-2 NCM isolation",
            {
                "items": [
                    {
                        "id": 201,
                        "product_name": "Shared Cooler",
                        "ncm_code": "99999999",
                        "quantity": 30,
                        "quantity_per_carton": 6,
                        "unit_fob": 10.0,
                        "carton_length": 30,
                        "carton_width": 20,
                        "carton_height": 20,
                        "carton_net_weight": 6.0,
                        "carton_gross_weight": 7.0,
                        "sale_price": 120.0,
                    },
                    {
                        "id": 202,
                        "product_name": "shared cooler ",
                        "ncm_code": "11111111",
                        "quantity": 70,
                        "quantity_per_carton": 10,
                        "unit_fob": 11.0,
                        "carton_length": 35,
                        "carton_width": 25,
                        "carton_height": 20,
                        "carton_net_weight": 9.0,
                        "carton_gross_weight": 10.0,
                        "sale_price": 140.0,
                    },
                ],
                "operation_params": {
                    "name": "Shared + custom costs",
                    "incoterms": "FOB",
                    "exchange_rate": 5.1,
                    "freight_value": 400,
                    "insurance_value": 40,
                    "thc_value": 100,
                    "storage_fee": 250,
                    "li_licensing_fee": 90,
                    "other_customs_expenses": 60,
                    "national_transport_cost": 320,
                    "lisa_reception_fee": 140,
                    "advisory_fee": 200,
                    "extra_cost": 80,
                    "icms_fixed_cost": 0,
                    "custom_costs": [
                        {"id": "freight_value", "value": 9999, "currency": "USD", "category": "nacionalizacao"},
                        {"id": "extra_handling", "value": 50, "currency": "USD", "category": "nacionalizacao"},
                        {"id": "extra_origin", "value": 75, "currency": "BRL", "category": "origem"},
                        {"id": "extra_other", "value": 999, "currency": "BRL", "category": "outros"},
                    ],
                },
            },
        )

        # Configure dynamic commission_rules and freight_rules on both DBs and verify HTTP parity
        shopee_rules = json.dumps([
            {"minPrice": 0, "maxPrice": 99.99, "percent": 20, "fixedFee": 8, "pixSubsidyPercent": 3},
            {"minPrice": 100, "maxPrice": None, "percent": 15, "fixedFee": 22, "pixSubsidyPercent": 2},
        ])
        ml_freight_rules = json.dumps({
            "priceTiers": [{"minPrice": 79.0}, {"minPrice": 120.0}],
            "weightRows": [
                {"minWeightKg": 0.0, "values": [14.5, 18.5]},
                {"minWeightKg": 5.0, "values": [26.0, 32.5]},
            ],
        })
        for url in urls:
            conn = f"postgresql://postgres@127.0.0.1:{pg_port}/{url.rsplit('/', 1)[1]}"
            subprocess.run(
                [
                    str(common.PG_BIN / "psql.exe"),
                    conn,
                    "-v",
                    "ON_ERROR_STOP=1",
                    "-c",
                    f"INSERT INTO app_config(company_id,key,value) VALUES "
                    f"(1,'marketplace_SHOPEE_commission_rules','{shopee_rules}'),"
                    f"(1,'marketplace_ML_freight_rules','{ml_freight_rules}')",
                ],
                check=True,
                stdout=subprocess.DEVNULL,
            )

        assert_http_parity(
            "dynamic commission_rules, freight_rules and cubic billed weight",
            {
                "items": [
                    {
                        "id": 301,
                        "product_name": "Cubic ML item",
                        "ncm_code": "22222222",
                        "quantity": 25,
                        "quantity_per_carton": 1,
                        "unit_fob": 14.0,
                        "carton_length": 40,
                        "carton_width": 30,
                        "carton_height": 30,
                        "carton_net_weight": 1.2,
                        "carton_gross_weight": 1.5,
                        "sale_price": 125.0,
                    }
                ],
                "operation_params": {
                    "name": "Dynamic rules",
                    "exchange_rate": 5.0,
                    "freight_value": 150,
                    "insurance_value": 15,
                    "icms_fixed_cost": 12,
                },
            },
        )

        # Dual-voltage variant with non-FOB import costs and NCM taxes verified against Python math_logic
        dual_non_fob_payload = {
            "items": [
                {
                    "id": 902,
                    "product_name": "Dual with NCM & freight",
                    "ncm_code": "11111111",
                    "quantity": 20,
                    "quantity_per_carton": 2,
                    "unit_fob": 5.0,
                    "carton_length": 30,
                    "carton_width": 20,
                    "carton_height": 20,
                    "carton_net_weight": 2.4,
                    "carton_gross_weight": 3.0,
                    "sale_price": 120.0,
                    "voltage_mode": "dual",
                    "variants": [
                        {"voltage": "127V", "quantity": 8, "fob_unit_price": 5.2, "selling_price": 115.0, "sku": "D-127"},
                        {"voltage": "220V", "quantity": 12, "fob_unit_price": 5.6, "selling_price": 135.0, "sku": "D-220"},
                    ],
                }
            ],
            "operation_params": {
                "name": "Dual non-FOB",
                "exchange_rate": 5.2,
                "freight_value": 200,
                "insurance_value": 25,
                "thc_value": 110,
                "customs_broker_fee": 350,
                "extra_cost": 90,
                "icms_fixed_cost": 17,
            },
        }
        rs_dual = common.request(bases[1], tokens["cost-manager-sub"], PATH, "POST", dual_non_fob_payload)
        if rs_dual[0] != 200:
            print(f"FAIL dual non-FOB variant simulation: Rust HTTP {rs_dual[0]}")
            failures += 1
        else:
            math_probe = (
                "import json; from types import SimpleNamespace; "
                "from app.modules.purchase.math_logic import calculate_operation_math; "
                "from app.modules.purchase.router_simulation import SimItem, SimOp; "
                "p = json.loads(input()); "
                "op = SimOp(**p['operation_params']); "
                "d = dict(p['items'][0]); "
                "d.update({'ii_tax_rate': 0.125, 'ipi_tax_rate': 0.04, 'pis_tax_rate': 0.021, 'cofins_tax_rate': 0.0965, 'icms_rate': 0.18}); "
                "d['variants'] = [SimpleNamespace(**v) for v in d['variants']]; "
                "it = SimItem(**d); "
                "cfg = json.loads(input()); "
                "calculate_operation_math([it], op, cfg, 5.2); "
                "keys = ['voltage','quantity','fob_unit_price','selling_price','unit_import_cost','unit_final_cost','margin_contribution','margin_contribution_percent','margin_net','margin_net_percent','margin_no_difal','margin_no_difal_percent']; "
                "print(json.dumps([{k: getattr(v, k) for k in keys} for v in it.variants]))"
            )
            cfg_for_probe = {
                "difal_rate": "14",
                "marketplace_SHOPEE_share": "55",
                "marketplace_ML_share": "35",
                "marketplace_SHOPEE_commission_rules": shopee_rules,
                "marketplace_ML_freight_rules": ml_freight_rules,
            }
            probe_env = os.environ.copy() | {"PYTHONPATH": str(ROOT / "backend")}
            probe_out = subprocess.check_output(
                [str(common.PYTHON), "-c", math_probe],
                cwd=ROOT / "backend",
                env=probe_env,
                input=json.dumps(dual_non_fob_payload) + "\n" + json.dumps(cfg_for_probe),
                text=True,
            )
            expected_dual = json.loads(probe_out.strip().splitlines()[-1])
            actual_dual = rs_dual[1].get("items", [{}])[0].get("variants", [])
            projected_dual = [
                {k: actual_dual[idx].get(k) for k in expected_dual[idx]}
                for idx in range(len(expected_dual))
            ]
            dual_diffs = response_differences(expected_dual, projected_dual)
            if dual_diffs:
                print(f"FAIL dual non-FOB variant math vs Python math_logic: {len(dual_diffs)} differences")
                for path, ev, av in dual_diffs:
                    print(f"  {path}: expected={ev!r} actual={av!r}")
                failures += 1
            else:
                print("OK dual non-FOB variant simulation: Rust matches Python math_logic across all variant fields")
        for label, url in zip(("Python", "Rust"), urls):
            db_name = url.rsplit("/", 1)[1]
            conn = f"postgresql://postgres@127.0.0.1:{pg_port}/{db_name}"
            counts = subprocess.check_output([
                str(common.PG_BIN / "psql.exe"), conn, "-Atc",
                "SELECT (SELECT count(*) FROM purchase_item)::text || '|' || (SELECT count(*) FROM purchase_order)::text",
            ], text=True).strip()
            if counts != "2|0":
                print(f"FAIL {label} simulation changed persisted purchase rows: {counts}"); failures += 1
            else:
                print(f"OK {label} simulation left purchase rows unchanged: items=2 orders=0")
        if failures:
            return 1
        return 0
    finally:
        for process in processes: process.terminate()
        for process in processes:
            try: process.wait(timeout=10)
            except subprocess.TimeoutExpired: process.kill()
        if log_handle: log_handle.close()
        if python_log_handle: python_log_handle.close()
        if pg_started:
            subprocess.run([str(common.PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "immediate", "stop"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        jwks_server.shutdown()
        import shutil
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
