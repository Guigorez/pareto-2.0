"""Generate and compare the five operation XLSX reports from a shared fixture.

Run after `cargo test --bin pareto-sales-api writes_operation_report_parity_workbooks_for_python_comparison`:
`python backend-rust/paridade/check_operation_reports_parity.py`
"""
from __future__ import annotations

import json
import sys
import importlib
from datetime import date, datetime
from pathlib import Path

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from app.modules.reports.xlsx.commercial_invoice import generate_commercial_invoice_xlsx  # noqa: E402
from app.modules.reports.xlsx.common import _prefetched_images_ctx  # noqa: E402
from app.modules.reports.xlsx.packing_list import generate_packing_list_xlsx  # noqa: E402
from app.modules.reports.xlsx.spare_parts import generate_spare_parts_xlsx  # noqa: E402
from app.modules.reports.xlsx.summary import generate_operation_summary_xlsx  # noqa: E402
from app.modules.reports.xlsx.unit_cost import generate_unit_cost_xlsx  # noqa: E402

OUT = ROOT / "backend-rust" / "target" / "operation-reports-parity"
DURABLE = ROOT / "backend-rust" / "paridade"
FIXTURE = json.loads((ROOT / "backend-rust/paridade/fixtures/operation_reports.json").read_text(encoding="utf-8"))
PHOTO_URL = "https://fixture.invalid/report-photo.png"
PHOTO = ROOT / "backend/app/modules/reports/assets/mold_tool_photo.png"
OP = FIXTURE["operation"]
CONTAINERS = FIXTURE["containers"]
GENERATORS = {
    "summary": lambda: generate_operation_summary_xlsx(OP, CONTAINERS),
    "commercial_invoice": lambda: generate_commercial_invoice_xlsx(OP, CONTAINERS),
    "packing_list": lambda: generate_packing_list_xlsx(OP, CONTAINERS),
    "spare_parts": lambda: generate_spare_parts_xlsx(OP, CONTAINERS),
    "unit_cost": lambda: generate_unit_cost_xlsx(OP, CONTAINERS),
}


def norm(value):
    if isinstance(value, (datetime, date)):
        return value.date().isoformat() if isinstance(value, datetime) else value.isoformat()
    if isinstance(value, float):
        return round(value, 10)
    return value


def inspect(path: Path):
    wb = load_workbook(path, data_only=False)
    result = {"sheets": list(wb.sheetnames), "worksheets": {}, "images": {}}
    for ws in wb.worksheets:
        cells = {cell.coordinate: norm(cell.value) for row in ws.iter_rows() for cell in row if cell.value is not None}
        formulas = {cell: value for cell, value in cells.items() if isinstance(value, str) and value.startswith("=")}
        result["worksheets"][ws.title] = {
            "cells": cells,
            "formulas": formulas,
            "merged_ranges": sorted(str(rng) for rng in ws.merged_cells.ranges),
        }
        result["images"][ws.title] = [image._data().hex() for image in ws._images]
    return result


def compare(name, py, rust):
    diff = {"sheet_names": {"python": py["sheets"], "rust": rust["sheets"]} if py["sheets"] != rust["sheets"] else None,
            "sheets": {}, "images": {}, "embedded_images": {}}
    for sheet in dict.fromkeys(py["sheets"] + rust["sheets"]):
        p = py["worksheets"].get(sheet)
        r = rust["worksheets"].get(sheet)
        if p is None or r is None:
            diff["sheets"][sheet] = {"missing_sheet": "python" if p is None else "rust"}
            continue
        p_cells, r_cells = p["cells"], r["cells"]
        keys = sorted(set(p_cells) | set(r_cells))
        cell_diff = [{"cell": key, "python": p_cells.get(key), "rust": r_cells.get(key)}
                     for key in keys if p_cells.get(key) != r_cells.get(key)]
        formulas = {"python": p["formulas"], "rust": r["formulas"]}
        if cell_diff or p["merged_ranges"] != r["merged_ranges"]:
            diff["sheets"][sheet] = {
                "python_nonempty_cells": len(p_cells), "rust_nonempty_cells": len(r_cells),
                "cell_differences": cell_diff,
                "formula_differences": formulas if formulas["python"] != formulas["rust"] else None,
                "merged_ranges": {"python": p["merged_ranges"], "rust": r["merged_ranges"]}
                    if p["merged_ranges"] != r["merged_ranges"] else None,
            }
        p_images, r_images = py["images"].get(sheet, []), rust["images"].get(sheet, [])
        diff["embedded_images"][sheet] = {
            "python_count": len(p_images), "rust_count": len(r_images),
            "python_sha256": [__import__("hashlib").sha256(bytes.fromhex(data)).hexdigest() for data in p_images],
            "rust_sha256": [__import__("hashlib").sha256(bytes.fromhex(data)).hexdigest() for data in r_images],
        }
        if p_images != r_images:
            diff["images"][sheet] = {"python_count": len(p_images), "rust_count": len(r_images),
                                     "python_sha256": __import__("hashlib").sha256(bytes.fromhex(p_images[0])).hexdigest() if p_images else [],
                                     "rust_sha256": __import__("hashlib").sha256(bytes.fromhex(r_images[0])).hexdigest() if r_images else []}
    return diff


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    DURABLE.mkdir(parents=True, exist_ok=True)
    results = {}
    failures = {}
    for name, generate in GENERATORS.items():
        path = OUT / f"python_{name}.xlsx"
        shim = None
        image_token = _prefetched_images_ctx.set({PHOTO_URL: PHOTO.read_bytes()})
        try:
            path.write_bytes(generate())
        except Exception as exc:  # Retain template failures as evidence, not parity claims.
            failures[name] = {"exception": type(exc).__name__, "message": str(exc)}
            # These narrow shims let us inspect cell/template behavior after
            # recording the original source failure. They are not source fixes.
            try:
                if name in ("summary", "unit_cost"):
                    module = importlib.import_module(f"app.modules.reports.xlsx.{name}")

                    def merged_safe_widths(ws):
                        for col_idx in range(1, ws.max_column + 1):
                            letter = get_column_letter(col_idx)
                            longest = max((len(str(ws.cell(row=r, column=col_idx).value))
                                           for r in range(1, ws.max_row + 1)
                                           if ws.cell(row=r, column=col_idx).value is not None), default=0)
                            ws.column_dimensions[letter].width = min(longest + 2, 50)

                    module._set_column_width = merged_safe_widths
                    path.write_bytes(GENERATORS[name]())
                    shim = "width helper skips MergedCell failures; Python source remains unchanged"
                elif name == "commercial_invoice":
                    module = importlib.import_module("app.modules.reports.xlsx.commercial_invoice")
                    import datetime as datetime_module
                    module.datetime = datetime_module
                    path.write_bytes(GENERATORS[name]())
                    shim = "datetime import binding corrected in memory; Python source remains unchanged"
                else:
                    continue
            except Exception as shim_exc:
                failures[name]["shim_exception"] = f"{type(shim_exc).__name__}: {shim_exc}"
                continue
        finally:
            _prefetched_images_ctx.reset(image_token)
        rust_path = OUT / f"rust_{name}.xlsx"
        if not rust_path.exists():
            failures[name] = {"exception": "RustFixtureMissing", "message": f"{rust_path.name} was not generated; run the Rust parity fixture first"}
            continue
        results[name] = compare(name, inspect(path), inspect(rust_path))
        if shim:
            results[name]["comparison_shim"] = shim
    payload = {
        "fixture": "paridade/fixtures/operation_reports.json",
        "python_template_failures": failures,
        "template_diagnosis": {
            "summary": "Fixture-independent template defect: common.py:_set_column_width reads column_letter from a MergedCell after summary.py creates merged headings. Diagnostic comparison uses only a merged-cell-safe width helper.",
            "unit_cost": "Same common.py:_set_column_width defect after unit_cost.py merges A1:K1. Diagnostic comparison uses only a merged-cell-safe width helper.",
            "commercial_invoice": "Fixture-independent template defect: common.py exports datetime as the datetime class, while commercial_invoice.py calls datetime.datetime.now(). Diagnostic comparison binds the stdlib datetime module in memory.",
        },
        "reports": results,
    }
    comparison_json = json.dumps(payload, ensure_ascii=False, indent=2)
    (OUT / "comparison.json").write_text(comparison_json, encoding="utf-8")
    (DURABLE / "operation_reports_comparison.json").write_text(comparison_json, encoding="utf-8")
    lines = ["# Operation report parity comparison", "", "Generated from the same synthetic operation and two containers by the Python and Rust generators.",
             "Compared populated cell values, formulas, sheet order, merged ranges, and embedded image bytes. The fixture contains two active containers, three line items, one spare-parts row, and the local PNG `backend/app/modules/reports/assets/mold_tool_photo.png`.", ""]
    if failures:
        lines += ["## Python generator failures", ""]
        lines += [f"- `{name}`: `{detail['exception']}: {detail['message']}`" for name, detail in failures.items()]
        lines += [f"- `{name}` diagnostic shim error: `{detail['shim_exception']}`" for name, detail in failures.items() if "shim_exception" in detail]
        lines += [""]
        lines += ["## Why the Python generators fail", "",
                  "- `summary` and `unit_cost`: the shared `_set_column_width` in `backend/app/modules/reports/xlsx/common.py` calls `column_letter` on a merged cell after the templates create merged headings. This reproduces with the supplied fixture and follows from the helper implementation, so it is a template defect, not missing fixture data.",
                  "- `commercial_invoice`: the generator calls `datetime.datetime.now()` although `common.py` exports `datetime` as the datetime class. It fails before saving with the supplied fixture, so this is a template import defect, not missing fixture data.",
                  "- Diagnostic comparisons use in-memory shims for only those Python defects; they do not edit Python source and are not recorded as native Python execution success.", ""]
    for name, result in results.items():
        sheet_diffs = result["sheets"]
        total_cells = sum(len(info.get("cell_differences", [])) for info in sheet_diffs.values())
        lines += [f"## {name}", "", f"- Sheet names: {'different' if result['sheet_names'] else 'match'}",
                  f"- Sheets with cell/layout differences: {len(sheet_diffs)}; differing non-empty cells: {total_cells}",
                  f"- Embedded image differences: {len(result['images'])}"]
        if result.get("comparison_shim"):
            lines.append(f"- Diagnostic comparison shim: {result['comparison_shim']}")
        image_counts = [f"{sheet}: Python {info['python_count']}, Rust {info['rust_count']}" for sheet, info in result["embedded_images"].items() if info["python_count"] or info["rust_count"]]
        lines.append(f"- Embedded images counted: {'; '.join(image_counts) if image_counts else 'none'}")
        for sheet, info in sheet_diffs.items():
            if "missing_sheet" in info:
                lines.append(f"- `{sheet}` missing from {info['missing_sheet']}")
                continue
            lines.append(f"- `{sheet}`: {info['python_nonempty_cells']} Python cells, {info['rust_nonempty_cells']} Rust cells")
            if info.get("formula_differences"):
                lines.append(f"  - Formula sets differ: Python {len(info['formula_differences']['python'])}, Rust {len(info['formula_differences']['rust'])}")
            if info.get("merged_ranges"):
                lines.append(f"  - Merged ranges differ: Python {len(info['merged_ranges']['python'])}, Rust {len(info['merged_ranges']['rust'])}")
            for cell in info.get("cell_differences", []):
                lines.append(f"  - `{cell['cell']}` Python={cell['python']!r}; Rust={cell['rust']!r}")
        if result["images"]:
            lines.append(f"- Image bytes differ by sheet: {', '.join(result['images'])}")
        lines.append("")
    (OUT / "comparison.md").write_text("\n".join(lines), encoding="utf-8")
    (DURABLE / "operation_reports_comparison.md").write_text("\n".join(lines), encoding="utf-8")
    print(DURABLE / "operation_reports_comparison.md")
    print(f"Python template failures: {len(failures)}; report comparisons: {len(results)}")
    print(f"Comparison JSON: {OUT / 'comparison.json'}")
    return 1 if failures or any(r["sheet_names"] or r["sheets"] or r["images"] for r in results.values()) else 0


if __name__ == "__main__":
    raise SystemExit(main())
