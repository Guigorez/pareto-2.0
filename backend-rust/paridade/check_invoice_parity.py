"""Generate the Python reference invoices and compare them to Rust fixtures.

Run after `cargo test --bin pareto-sales-api write_synthetic_invoice_workbooks_for_python_parity_check`:
`python backend-rust/paridade/check_invoice_parity.py`
"""
from __future__ import annotations

import sys
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from app.modules.reports.xlsx.common import _prefetched_images_ctx  # noqa: E402
from app.modules.reports.xlsx.mold_invoice import generate_mold_invoice_xlsx  # noqa: E402
from app.modules.reports.xlsx.proforma_invoice import generate_proforma_invoice_xlsx  # noqa: E402

OUT = ROOT / "backend-rust" / "target" / "invoice-parity"
PHOTO = ROOT / "backend" / "app" / "modules" / "reports" / "assets" / "mold_tool_photo.png"
photo_url = "https://fixture.invalid/photo.png"
photo_bytes = PHOTO.read_bytes()

operation = {"name": "SYNTHETIC-PI", "invoice_number": "BASE-PI", "dispatch_port": "Navegantes"}
containers = [{
    "supplier": "Fixture Factory",
    "factory_data": {
        "shipper_name": "Fixture Seller", "shipper_address": "Fixture Road 1",
        "shipper_contact": "+1 555 0100", "shipper_email": "seller@example.test",
        "port_of_loading": "Ningbo",
    },
    "mold_factory_data": {"seller_name": "Fixture Tooling", "seller_address": "Tool Road", "seller_phone": "+1 555 0101"},
    "items": [{
        "product_name": "Fixture kettle", "product_code": "FK-1", "description": "Fixture description",
        "quantity": 2, "unit_fob": 100.0, "unit_exw": 80.0, "photo_url": photo_url,
        "variants": [{"quantity": 2, "fob_unit_price": 100.0, "sku": "FK-1-B"}],
    }],
}]
proforma = {
    "title": "PROFORMA FIXTURE", "invoice_number": "EDITED-PI-42", "issue_date": "2026-01-15",
    "due_date": "2026-04-15", "buyer_reference": "BUYER-REF-42",
    "buyer": {"company_name": "Fixture Buyer Ltd", "tax_id": "11/222", "address_line1": "Buyer Road 2",
              "address_line2": "Fixture City", "phone": "+1 555 0102", "email": "buyer@example.test"},
    "shipper": {"name": "Edited Seller", "address": "Edited Road", "contact": "+1 555 0103", "email": "edited@example.test"},
    "shipping": {"method_of_dispatch": "Air", "type_of_shipment": "LCL", "port_of_loading": "Shanghai",
                 "port_of_discharge": "Itajai", "lead_time": "14 days", "delivery_date": "2026-05-01",
                 "payment_text": "Fixture payment terms", "pct_primeiro": 30.0, "pct_segundo": 70.0},
    "manufacturer": {"name": "Fixture Manufacturer", "address": "Factory Road", "email": "mfg@example.test"},
    "bank": {"beneficiary_name": "Fixture Beneficiary", "beneficiary_account_number": "123-456",
             "swift_code": "FIXTURESWIFT", "beneficiary_bank": "Fixture Bank", "beneficiary_bank_address": "Bank Road",
             "bank_code": "F01", "branch_code": "B01"},
    "signatory": {"signatory_company": "Fixture Signatory Ltd", "authorized_signatory": "Signer One", "authorized_signatory_2": "Signer Two"},
    "currency": "USD", "incoterm": "FOB",
}
mold = {
    "invoice_number": "EDITED-MOLD-42", "issue_date": "2026-01-15", "due_date": "2026-04-15",
    "buyer_reference": "MOLD-REF-42",
    "buyer": proforma["buyer"], "seller": {"name": "Fixture Tooling Ltd", "address": "Tool Road 7", "phone": "+1 555 0101"},
    "shipping": {"payment_text": "Fixture mold payment"}, "contract_number": "CONTRACT-42", "contract_value": 1000.0,
    "installment_label": "THIRD INSTALLMENT", "custom_payment_text": "Fixture mold payment",
    "additional_info": "Fixture additional info", "currency": "USD",
    "mold_items": [{"product_code": "MOLD-7", "description": "Fixture mold tool", "quantity": 2,
                    "unit_type": "set", "price": 125.5, "amount": 251.0}],
    "bank": proforma["bank"], "signatory": proforma["signatory"],
}

ctx = _prefetched_images_ctx.set({photo_url: photo_bytes})
try:
    (OUT / "python_proforma.xlsx").write_bytes(generate_proforma_invoice_xlsx(operation, containers, proforma))
finally:
    _prefetched_images_ctx.reset(ctx)
(OUT / "python_mold.xlsx").write_bytes(generate_mold_invoice_xlsx(operation, containers, mold))

def sheet(path: Path):
    return load_workbook(path, data_only=True).active

rust_pi, py_pi = sheet(OUT / "rust_proforma.xlsx"), sheet(OUT / "python_proforma.xlsx")
for cell, expected in {"B1": "PROFORMA FIXTURE", "J6": "EDITED-PI-42", "J8": "BUYER-REF-42",
                       "B2": "Shipper: Edited Seller", "B10": "Fixture Buyer Ltd",
                       "B17": "Air", "B19": "Shanghai", "J17": "Fixture payment terms"}.items():
    assert expected in str(rust_pi[cell].value), ("Rust proforma", cell, rust_pi[cell].value)
    assert expected in str(py_pi[cell].value), ("Python proforma", cell, py_pi[cell].value)
assert round(rust_pi["P21"].value, 2) == round(py_pi["P21"].value, 2) == 60.0
rust_pi_images = load_workbook(OUT / "rust_proforma.xlsx").active._images
py_pi_images = load_workbook(OUT / "python_proforma.xlsx").active._images
assert len(rust_pi_images) == len(py_pi_images) == 1
assert rust_pi_images[0]._data() == py_pi_images[0]._data() == photo_bytes

rust_mold, py_mold = sheet(OUT / "rust_mold.xlsx"), sheet(OUT / "python_mold.xlsx")
for cell, expected in {"B2": "Seller: Fixture Tooling Ltd", "F4": "EDITED-MOLD-42",
                       "F6": "MOLD-REF-42", "B7": "Fixture Buyer Ltd", "F7": "Fixture mold payment",
                       "D13": "Fixture mold tool", "F13": "set"}.items():
    assert expected in str(rust_mold[cell].value), ("Rust mold", cell, rust_mold[cell].value)
    assert expected in str(py_mold[cell].value), ("Python mold", cell, py_mold[cell].value)
assert round(rust_mold["G13"].value, 2) == round(py_mold["G13"].value, 2) == 125.5
assert round(rust_mold["H13"].value, 2) == round(py_mold["H13"].value, 2) == 251.0
rust_mold_images = load_workbook(OUT / "rust_mold.xlsx").active._images
py_mold_images = load_workbook(OUT / "python_mold.xlsx").active._images
assert len(rust_mold_images) == 1
assert rust_mold_images[0]._data() == photo_bytes
# The Python mold generator currently resolves xlsx/assets/mold_tool_photo.png,
# while the shipped asset is in reports/assets; record that reference gap.
assert len(py_mold_images) == 0
assert PHOTO.exists()
print("invoice parity fixtures passed: edited fields, item amounts, and proforma image bytes match Python")
print("mold image: Rust embeds the shipped asset; Python reference resolves a missing xlsx/assets path")
