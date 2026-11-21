from app.modules.reports.xlsx.common import (
    io,
    Workbook,
    OpenpyxlImage,
    PILImage,
    Font,
    Alignment,
    PatternFill,
    Border,
    Side,
    _fetch_remote_image_bytes,
)

def _populate_spare_parts_sheet(ws, operation: dict, containers: list[dict]):
    """
    Populates an openpyxl Worksheet replicating the exact layout of reference file
    'Spare parts details  RC26065.xls':
    Columns:
      A: 生产单号 (PO / Container / Order)
      B: Voltage
      C: 型号（model）
      D: Spare parts list
      E: 配件照片 (Photo)
      F: QTY （pcs）
      G: 出货箱数(CARTON)
      H: 外箱尺寸(SIZE) - 长(L)
      I: 外箱尺寸(SIZE) - 宽(W)
      J: 外箱尺寸(SIZE) - 高(H)
      K: 体积(CBM)
      L: 净重(N.W) KGS
      M: 毛重(G.W) KGS
      N: 总净重(TOTAI N.W) KGS
      O: 总毛重(TOTAL G.W.) KGS
      P: 唛头 \nshipping Mark
    """
    ws.title = "Spare Parts Details"
    ws.views.sheetView[0].showGridLines = True

    thin_side = Side(style="thin", color="B0B0B0")
    border_all = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)
    header_fill = PatternFill(start_color="F2F2F2", end_color="F2F2F2", fill_type="solid")
    font_header = Font(name="Calibri", size=10, bold=True)
    font_data = Font(name="Calibri", size=10)
    font_total = Font(name="Calibri", size=10, bold=True)

    headers_r1 = [
        "生产单号", "Voltage", "型号（model）", "Spare parts list", "配件照片",
        "QTY （pcs）", "出货箱数(CARTON)", "外箱尺寸(SIZE)", "", "",
        "体积(CBM)", "净重(N.W)", "毛重(G.W)", "总净重(TOTAI N.W)", "总毛重(TOTAL G.W.)",
        "唛头 \nshipping Mark"
    ]
    headers_r2 = [
        "", "", "", "", "",
        "", "", "长(L)", "宽(W)", "高(H)",
        "", "KGS", "KGS", "KGS", "KGS", ""
    ]

    ws.append(headers_r1)
    ws.append(headers_r2)

    ws.merge_cells("A1:A2")
    ws.merge_cells("B1:B2")
    ws.merge_cells("C1:C2")
    ws.merge_cells("D1:D2")
    ws.merge_cells("E1:E2")
    ws.merge_cells("F1:F2")
    ws.merge_cells("G1:G2")
    ws.merge_cells("H1:J1")
    ws.merge_cells("K1:K2")
    ws.merge_cells("P1:P2")

    for r in [1, 2]:
        ws.row_dimensions[r].height = 24
        for c in range(1, 17):
            cell = ws.cell(row=r, column=c)
            cell.fill = header_fill
            cell.font = font_header
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            cell.border = border_all

    col_widths = {
        "A": 18, "B": 12, "C": 20, "D": 28, "E": 16,
        "F": 13, "G": 16, "H": 9, "I": 9, "J": 9,
        "K": 14, "L": 12, "M": 12, "N": 16, "O": 16, "P": 34
    }
    for col_letter, width in col_widths.items():
        ws.column_dimensions[col_letter].width = width

    spare_items = []
    for container in containers:
        for item in container.get("items", []):
            is_sp = item.get("is_spare_part") or False
            name_lower = (item.get("product_name") or "").lower()
            if is_sp or "peça" in name_lower or "spare" in name_lower or "reposição" in name_lower:
                spare_items.append((container, item))

    if not spare_items:
        ws.append(["—", "—", "Nenhuma peça de reposição cadastrada", "—", "—", 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, "—"])
        start_row = 3
        ws.row_dimensions[start_row].height = 22
        for c in range(1, 17):
            cell = ws.cell(row=start_row, column=c)
            cell.font = font_data
            cell.alignment = Alignment(horizontal="center", vertical="center")
            cell.border = border_all
        return

    import math
    import json
    start_row = 3
    current_row = start_row
    total_qty = 0
    total_cartons = 0
    total_cbm = 0.0
    total_nw = 0.0
    total_gw = 0.0

    for container, item in spare_items:
        po_code = (
            item.get("product_sku")
            or item.get("product_code")
            or container.get("name")
            or operation.get("name")
            or "—"
        )
        voltage = item.get("voltage") or "—"
        
        # Determine model
        model = item.get("product_code") or ""
        if not model:
            raw_name = item.get("product_name", "")
            raw_name = raw_name.replace("Peças de Reposição - ", "").replace("Peças de Reposição (Avulsas)", "Avulso").replace("Peças de Reposição", "").strip()
            model = raw_name or "—"

        # Format spare parts list
        spare_parts_text = ""
        if item.get("spare_parts_json"):
            try:
                parts = json.loads(item["spare_parts_json"])
                if isinstance(parts, list):
                    lines = []
                    for p in parts:
                        p_name = (p.get("name") or "").strip()
                        p_qty = p.get("quantity") or 0
                        if p_name:
                            lines.append(f"{p_name}：{p_qty}pcs")
                    spare_parts_text = "\n".join(lines)
            except Exception:
                pass
        if not spare_parts_text:
            spare_parts_text = item.get("description") or item.get("product_name") or "—"

        qty = int(item.get("quantity") or 0)
        q_per_ctn = int(item.get("quantity_per_carton") or 1)
        cartons = int(item.get("carton_quantity") or math.ceil(qty / max(q_per_ctn, 1)) or 1)

        l_val = float(item.get("carton_length") or 0.0)
        w_val = float(item.get("carton_width") or 0.0)
        h_val = float(item.get("carton_height") or 0.0)

        item_cbm = float(item.get("total_cbm") or 0.0)
        if item_cbm == 0.0 and l_val > 0 and w_val > 0 and h_val > 0:
            item_cbm = round(((l_val * w_val * h_val) / 1_000_000.0) * cartons, 6)

        nw_carton = float(item.get("carton_net_weight") or 0.0)
        gw_carton = float(item.get("carton_gross_weight") or 0.0)
        
        item_total_nw = float(item.get("total_net_weight") or 0.0)
        if item_total_nw == 0.0 and nw_carton > 0:
            item_total_nw = round(nw_carton * cartons, 2)
        elif nw_carton == 0.0 and item_total_nw > 0 and cartons > 0:
            nw_carton = round(item_total_nw / cartons, 2)

        item_total_gw = float(item.get("total_gross_weight") or 0.0)
        if item_total_gw == 0.0 and gw_carton > 0:
            item_total_gw = round(gw_carton * cartons, 2)
        elif gw_carton == 0.0 and item_total_gw > 0 and cartons > 0:
            gw_carton = round(item_total_gw / cartons, 2)

        # Shipping mark format matching reference file
        shipping_mark = (
            f"Spare parts \nModel {model} {voltage if voltage != '—' else ''}\n"
            f"{spare_parts_text}\n\n"
            f"Total：{qty}pcs"
        ).strip()

        row_data = [
            po_code,
            voltage,
            model,
            spare_parts_text,
            "—",
            qty,
            cartons,
            l_val if l_val > 0 else "—",
            w_val if w_val > 0 else "—",
            h_val if h_val > 0 else "—",
            round(item_cbm, 6),
            round(nw_carton, 2) if nw_carton > 0 else "—",
            round(gw_carton, 2) if gw_carton > 0 else "—",
            round(item_total_nw, 2) if item_total_nw > 0 else "—",
            round(item_total_gw, 2) if item_total_gw > 0 else "—",
            shipping_mark
        ]
        ws.append(row_data)

        # Row height based on line count
        num_lines = max(spare_parts_text.count("\n") + 1, shipping_mark.count("\n") + 1, 2)
        ws.row_dimensions[current_row].height = max(32, num_lines * 16)

        for col_idx in range(1, 17):
            cell = ws.cell(row=current_row, column=col_idx)
            cell.font = font_data
            cell.border = border_all
            
            if col_idx in (1, 2, 3):
                cell.alignment = Alignment(horizontal="center", vertical="center")
            elif col_idx in (4, 16):
                cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
            elif col_idx == 5:
                cell.alignment = Alignment(horizontal="center", vertical="center")
            elif col_idx in (6, 7, 8, 9, 10):
                cell.alignment = Alignment(horizontal="center", vertical="center")
                if col_idx in (6, 7):
                    cell.number_format = '#,##0'
            elif col_idx == 11:
                cell.alignment = Alignment(horizontal="right", vertical="center")
                cell.number_format = '0.000000'
            else:
                cell.alignment = Alignment(horizontal="right", vertical="center")
                cell.number_format = '#,##0.00'

        # Optional photo embedding
        photo_url = item.get("photo_url")
        if photo_url:
            try:
                p_data = _fetch_remote_image_bytes(photo_url, timeout=3.0)
                if not p_data:
                    raise ValueError("No image data")
                pil_img = PILImage.open(io.BytesIO(p_data))
                pil_img.thumbnail((90, 70), PILImage.Resampling.LANCZOS)
                c_bytes = io.BytesIO()
                pil_img.save(c_bytes, format="PNG")
                c_bytes.seek(0)
                img = OpenpyxlImage(c_bytes)
                img.width = pil_img.width
                img.height = pil_img.height
                ws.add_image(img, f"E{current_row}")
                ws.cell(row=current_row, column=5, value="")
            except Exception:
                pass

        total_qty += qty
        total_cartons += cartons
        total_cbm += item_cbm
        total_nw += item_total_nw
        total_gw += item_total_gw
        current_row += 1

    # Total Row
    tot_row = current_row
    ws.append([
        "", "", "", "",
        "合计  Total",
        total_qty,
        total_cartons,
        "", "", "",
        round(total_cbm, 6),
        "", "",
        round(total_nw, 2),
        round(total_gw, 2),
        ""
    ])
    ws.row_dimensions[tot_row].height = 26
    for col_idx in range(1, 17):
        cell = ws.cell(row=tot_row, column=col_idx)
        cell.font = font_total
        cell.border = border_all
        if col_idx == 5:
            cell.alignment = Alignment(horizontal="center", vertical="center")
        elif col_idx in (6, 7):
            cell.alignment = Alignment(horizontal="center", vertical="center")
            cell.number_format = '#,##0'
        elif col_idx == 11:
            cell.alignment = Alignment(horizontal="right", vertical="center")
            cell.number_format = '0.000000'
        elif col_idx in (14, 15):
            cell.alignment = Alignment(horizontal="right", vertical="center")
            cell.number_format = '#,##0.00'


def generate_spare_parts_xlsx(operation: dict, containers: list[dict]) -> bytes:
    """
    Generate standalone Spare Parts Details spreadsheet matching 'Spare parts details  RC26065.xls'.
    """
    wb = Workbook()
    ws = wb.active
    _populate_spare_parts_sheet(ws, operation, containers)
    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()


