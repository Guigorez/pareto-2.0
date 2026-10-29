import io
import json
import pytest
import openpyxl
from httpx import AsyncClient, ASGITransport

from app.main import app
from app.modules.reports.xlsx_service import generate_packing_list_xlsx, generate_spare_parts_xlsx


def test_spare_parts_xlsx_matches_reference_structure():
    """
    Validates that generate_spare_parts_xlsx matches the reference format of
    'Spare parts details  RC26065.xls' with exact columns, headers and totals.
    """
    mock_op = {"id": 1, "name": "RC26065", "supplier": "Runchen"}
    mock_containers = [{
        "id": 1,
        "name": "RC2606LQ0549-1",
        "supplier": "Runchen",
        "container_type": "40' HC",
        "items": [
            {
                "product_name": "Air Fryer 3.5L RA311M",
                "product_code": "RA311M",
                "voltage": "220V",
                "quantity": 1500,
                "carton_quantity": 1500,
                "carton_length": 30.0,
                "carton_width": 30.0,
                "carton_height": 35.0,
                "total_cbm": 47.25,
                "total_net_weight": 4500.0,
                "total_gross_weight": 5100.0,
                "is_spare_part": False
            },
            {
                "product_name": "Peças de Reposição - RA311M",
                "product_code": "RA311M",
                "voltage": "220V",
                "product_sku": "RC2606LQ0549-1",
                "description": "Motor：6pcs\nHeating tube：6pcs\nFuse：6pcs\nThermostat：6pcs",
                "quantity": 24,
                "carton_quantity": 1,
                "carton_length": 20.0,
                "carton_width": 30.0,
                "carton_height": 11.0,
                "total_cbm": 0.0066,
                "carton_net_weight": 2.5,
                "carton_gross_weight": 2.7,
                "total_net_weight": 2.5,
                "total_gross_weight": 2.7,
                "is_spare_part": True,
                "spare_parts_json": json.dumps([
                    {"name": "Motor", "quantity": 6},
                    {"name": "Heating tube", "quantity": 6},
                    {"name": "Fuse", "quantity": 6},
                    {"name": "Thermostat", "quantity": 6}
                ])
            },
            {
                "product_name": "Peças de Reposição - RA311M",
                "product_code": "RA311M",
                "voltage": "220V",
                "product_sku": "RC2606LQ0549-1",
                "description": "Color box：6pcs",
                "quantity": 6,
                "carton_quantity": 1,
                "carton_length": 55.5,
                "carton_width": 52.0,
                "carton_height": 4.0,
                "total_cbm": 0.011544,
                "carton_net_weight": 2.28,
                "carton_gross_weight": 2.28,
                "total_net_weight": 2.28,
                "total_gross_weight": 2.28,
                "is_spare_part": True,
                "spare_parts_json": json.dumps([
                    {"name": "Color box", "quantity": 6}
                ])
            }
        ]
    }]

    # Generate standalone spare parts sheet
    sp_bytes = generate_spare_parts_xlsx(mock_op, mock_containers)
    assert len(sp_bytes) > 0

    wb_sp = openpyxl.load_workbook(io.BytesIO(sp_bytes))
    ws_sp = wb_sp.active
    assert ws_sp.title == "Spare Parts Details"

    # Check Headers
    assert ws_sp.cell(row=1, column=1).value == "生产单号"
    assert ws_sp.cell(row=1, column=2).value == "Voltage"
    assert ws_sp.cell(row=1, column=3).value == "型号（model）"
    assert ws_sp.cell(row=1, column=4).value == "Spare parts list"
    assert ws_sp.cell(row=1, column=5).value == "配件照片"
    assert ws_sp.cell(row=1, column=6).value == "QTY （pcs）"
    assert ws_sp.cell(row=1, column=7).value == "出货箱数(CARTON)"
    assert ws_sp.cell(row=1, column=8).value == "外箱尺寸(SIZE)"
    assert ws_sp.cell(row=1, column=11).value == "体积(CBM)"
    assert ws_sp.cell(row=1, column=12).value == "净重(N.W)"
    assert ws_sp.cell(row=1, column=13).value == "毛重(G.W)"
    assert ws_sp.cell(row=1, column=14).value == "总净重(TOTAI N.W)"
    assert ws_sp.cell(row=1, column=15).value == "总毛重(TOTAL G.W.)"
    assert "shipping Mark" in str(ws_sp.cell(row=1, column=16).value)

    # Check Subheaders row 2
    assert ws_sp.cell(row=2, column=8).value == "长(L)"
    assert ws_sp.cell(row=2, column=9).value == "宽(W)"
    assert ws_sp.cell(row=2, column=10).value == "高(H)"
    assert ws_sp.cell(row=2, column=12).value == "KGS"

    # Check Data Rows
    row3_vals = [ws_sp.cell(row=3, column=c).value for c in range(1, 17)]
    assert row3_vals[0] == "RC2606LQ0549-1"
    assert row3_vals[1] == "220V"
    assert row3_vals[2] == "RA311M"
    assert "Motor" in str(row3_vals[3])
    assert row3_vals[5] == 24  # QTY
    assert row3_vals[6] == 1   # CARTON
    assert row3_vals[7] == 20.0 # Length
    assert row3_vals[8] == 30.0 # Width
    assert row3_vals[9] == 11.0 # Height
    assert round(row3_vals[10], 4) == 0.0066 # CBM
    assert row3_vals[13] == 2.5 # Total NW
    assert row3_vals[14] == 2.7 # Total GW
    assert "Spare parts" in str(row3_vals[15])
    assert "Total：24pcs" in str(row3_vals[15])

    # Check Row 4 (Color box)
    row4_vals = [ws_sp.cell(row=4, column=c).value for c in range(1, 17)]
    assert row4_vals[5] == 6   # QTY
    assert row4_vals[6] == 1   # CARTON

    # Check Summary Row
    summary_row = [ws_sp.cell(row=5, column=c).value for c in range(1, 17)]
    assert "Total" in str(summary_row[4])
    assert summary_row[5] == 30  # 24 + 6 total pcs
    assert summary_row[6] == 2   # 1 + 1 total cartons
    assert round(summary_row[10], 4) == round(0.0066 + 0.011544, 4)
    assert round(summary_row[13], 2) == round(2.5 + 2.28, 2)
    assert round(summary_row[14], 2) == round(2.7 + 2.28, 2)


def test_packing_list_contains_both_sheets_when_spare_parts_present():
    """
    Validates that generate_packing_list_xlsx outputs:
    Sheet 1: 'Packing List' (full operation & container breakdown)
    Sheet 2: 'Spare Parts Details' (matching supplier RC26065 format)
    """
    mock_op = {"id": 1, "name": "RC26065", "supplier": "Runchen"}
    mock_containers = [{
        "id": 1,
        "name": "CTN-01",
        "supplier": "Runchen",
        "container_type": "40' HC",
        "items": [
            {
                "product_name": "Air Fryer 8L",
                "product_code": "RA861D",
                "voltage": "127V",
                "quantity": 1000,
                "carton_quantity": 500,
                "carton_length": 60,
                "carton_width": 60,
                "carton_height": 60,
                "total_cbm": 54.0,
                "total_net_weight": 4000.0,
                "total_gross_weight": 4500.0,
                "is_spare_part": False
            },
            {
                "product_name": "Peças de Reposição - RA861D",
                "product_code": "RA861D",
                "voltage": "127V",
                "description": "Pot: 8pcs\nmotor: 8pcs",
                "quantity": 16,
                "carton_quantity": 1,
                "carton_length": 60,
                "carton_width": 60,
                "carton_height": 60,
                "total_cbm": 0.216,
                "total_net_weight": 17.0,
                "total_gross_weight": 17.45,
                "is_spare_part": True
            }
        ]
    }]

    pl_bytes = generate_packing_list_xlsx(mock_op, mock_containers)
    assert len(pl_bytes) > 0

    wb = openpyxl.load_workbook(io.BytesIO(pl_bytes))
    assert "PL" in wb.sheetnames
    assert "Spare Parts Details" in wb.sheetnames

    # Check Packing List Sheet (PL)
    ws_pl = wb["PL"]
    # Check Section 1 & 2 headers
    assert ws_pl.cell(row=2, column=2).value == "Seller"
    assert ws_pl.cell(row=2, column=18).value == "Pages"
    assert ws_pl.cell(row=9, column=2).value == "Consignee"
    assert ws_pl.cell(row=9, column=18).value == "Buyer"
    assert ws_pl.cell(row=16, column=2).value == "Method of Dispatch"

    # Check Product Table Headers on row 24
    assert ws_pl.cell(row=24, column=2).value == "Carton ID"
    assert ws_pl.cell(row=24, column=5).value == "Product Code"
    assert ws_pl.cell(row=24, column=8).value == "Goods Description"
    assert ws_pl.cell(row=24, column=12).value == "Quantity"
    assert ws_pl.cell(row=24, column=17).value == "Cartons"

    # Check Items
    assert ws_pl.cell(row=26, column=5).value == "RA861D"
    assert ws_pl.cell(row=26, column=12).value == 1000
    assert ws_pl.cell(row=27, column=12).value == 16
    assert "Spare parts" in str(ws_pl.cell(row=27, column=8).value)

    # Check Total This Page row
    assert ws_pl.cell(row=28, column=6).value == "Total This Page"
    assert ws_pl.cell(row=28, column=12).value == "=SUM(L26:L27)"
    assert ws_pl.cell(row=28, column=17).value == "=SUM(Q26:Q27)"

    # Check Consignment Total row
    assert ws_pl.cell(row=29, column=6).value == "Consignment Total"
    assert ws_pl.cell(row=29, column=17).value == "=Q28"

    # Check Footer Additional Info and Signatory Company
    assert ws_pl.cell(row=30, column=2).value == "Additional Info"
    assert ws_pl.cell(row=30, column=18).value == "Place and Date of Issue"
    assert "RUNCHEN" in str(ws_pl.cell(row=31, column=2).value)
    assert ws_pl.cell(row=34, column=18).value == "Name of Authorized Signatory"
    assert ws_pl.cell(row=37, column=18).value == "YOUR SIGNATURE AND COMPANY STAMP HERE"

