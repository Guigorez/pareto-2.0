from app.modules.reports.xlsx.common import (
    io,
    Workbook,
    Border,
)
from app.modules.reports.xlsx.spare_parts import _populate_spare_parts_sheet
from app.modules.reports.xlsx.styles import (
    ALIGN_CENTER as align_center,
    ALIGN_CENTER_WRAP as align_center_wrap,
    ALIGN_LEFT as align_left,
    ALIGN_LEFT_TOP as align_left_top,
    ALIGN_RIGHT as align_right,
    FONT_BOLD as font_bold,
    FONT_DESC as font_desc,
    FONT_NORMAL as font_normal,
    THIN_SIDE as thin_border,
    border_outer as _border_outer,
    set_styled_cell as _set_cell,
)

def generate_packing_list_xlsx(operation: dict, containers: list[dict]) -> bytes:
    """
    Generate a Packing List (PL) Excel workbook that replicates
    the layout of the reference supplier template (Ningbo Chendian / Runchen).
    - One sheet per container ('PL', 'PL (2)', etc.)
    - Exact columns: Carton ID (B:D), Product Code (E:G), Goods Description (H:K),
      Quantity (L:M), Unit (N), QTT/CTN (O:P), Cartons (Q:R), Measures L (S), W (T), H (U),
      CBM (V:W), TTL CBM (X:Y), CTN NW (Z:AA), CTN GW (AB:AC), TTL NW (AD:AE), TTL GW (AF:AG).
    - Total This Page and Consignment Total cross-sheet formulas.
    - Additional Info and Signatory Company / Signature blocks.
    - Appends 'Spare Parts Details' sheet when spare parts are present.
    """
    import math
    import json
    import datetime

    wb = Workbook()
    wb.remove(wb.active)

    active_containers = [c for c in containers if c.get("items")]
    if not active_containers:
        ws = wb.create_sheet("PL")
        ws["B2"] = "Nenhum contêiner com itens encontrado."
        output = io.BytesIO()
        wb.save(output)
        return output.getvalue()

    total_sheets = len(active_containers)

    col_widths = {
        "A": 0.5, "B": 3.86, "C": 1.71, "D": 3.14, "E": 4.57, "F": 13.0,
        "G": 7.43, "H": 14.14, "I": 12.86, "J": 8.43, "K": 2.0, "L": 5.57,
        "M": 1.0, "N": 3.86, "O": 4.43, "P": 3.86, "Q": 13.0, "R": 13.0,
        "S": 5.43, "T": 5.86, "U": 5.14, "V": 3.86, "W": 13.0, "X": 13.0,
        "Y": 6.29, "Z": 3.86, "AA": 4.57, "AB": 3.86, "AC": 5.71, "AD": 3.86,
        "AE": 6.86, "AF": 4.71, "AG": 10.43
    }

    sheet_info = []
    for idx, c in enumerate(active_containers, 1):
        s_title = "PL" if idx == 1 else f"PL ({idx})"
        item_count = len(c.get("items", []))
        start_r = 26
        last_r = start_r + item_count - 1 if item_count > 0 else start_r
        tot_r = last_r + 1
        cons_r = tot_r + 1
        sheet_info.append({
            "idx": idx,
            "title": s_title,
            "container": c,
            "start_row": start_r,
            "last_row": last_r,
            "total_row": tot_r,
            "cons_row": cons_r
        })

    factory = operation.get("factory") or operation.get("supplier_factory") or {}
    seller_name = factory.get("name") or operation.get("supplier") or active_containers[0].get("supplier") or "Ningbo Chendian Electrical Appliance Technology Co.,Ltd."
    seller_email = factory.get("email") or "manager@ramllykitchen.com"
    seller_address = factory.get("address") or "No. 169 Weiyi Road, Andong, Industrial Park, Qianwan New District"
    seller_city = factory.get("city") or "Ningbo, Zhejiang Province"
    seller_contact = factory.get("contact") or factory.get("phone") or "+86-13819624981"

    company = operation.get("company") or {}
    buyer_lines = [
        company.get("name") or "NOVOON COMERCIO VAREJISTA DE ELETRODOMÉSTICOS LTDA",
        f"Tax ID: CNPJ: {company.get('cnpj')}" if company.get("cnpj") else "Tax ID: CNPJ: 55842202/0002-53",
        company.get("address") or "Rodovia Deputado Antonio Heil, 1001. Km: 01 Sala: 102",
        company.get("city_state") or "Itaipava, Itajaí, Santa Catarina, Brazil - 88316-000",
        f"Tel: {company.get('phone')}" if company.get("phone") else "Tel: +55 71 9132-0839",
        company.get("email") or "bruno.pena@animoshop.com.br",
    ]

    method_dispatch = operation.get("transport_type") or "Sea"
    type_shipment = operation.get("shipment_type") or "FCL"
    country_origin = operation.get("country_origin") or "China"
    country_dest = operation.get("country_destination") or "Brazil"
    vessel = operation.get("vessel_name") or "—"
    voyage = operation.get("voyage_number") or "—"
    pol = operation.get("dispatch_port") or "Ningbo"
    dep_date = operation.get("departure_date") or datetime.datetime.now()
    pod = operation.get("dispatch_destination") or "Navegantes"
    final_dest = operation.get("dispatch_destination") or "Navegantes"
    invoice_no = operation.get("invoice_number") or operation.get("name") or "—"
    bl_no = operation.get("bl_number") or "—"

    for s_meta in sheet_info:
        idx = s_meta["idx"]
        s_title = s_meta["title"]
        c = s_meta["container"]
        c_items = c.get("items", [])
        c_name = c.get("name", "—")
        start_r = s_meta["start_row"]
        last_r = s_meta["last_row"]
        tot_r = s_meta["total_row"]
        cons_r = s_meta["cons_row"]
        foot_start = cons_r + 1

        ws = wb.create_sheet(title=s_title)
        ws.views.sheetView[0].showGridLines = True
        ws.row_dimensions[1].height = 1.5

        for col_letter, width in col_widths.items():
            ws.column_dimensions[col_letter].width = width

        # Section 1: Seller, Logo, Invoice Info
        ws.merge_cells("B2:M2")
        _set_cell(ws, 2, 2, "Seller", font_bold, align_left)
        ws.merge_cells("R2:AG2")
        _set_cell(ws, 2, 18, "Pages", font_normal, align_right)

        ws.merge_cells("B3:M3")
        _set_cell(ws, 3, 2, f"Name: {seller_name}", font_bold, align_left)
        ws.merge_cells("R3:AG3")
        _set_cell(ws, 3, 18, f"{idx} of {total_sheets}", font_normal, align_right)

        ws.merge_cells("B4:M4")
        _set_cell(ws, 4, 2, f"Email: {seller_email}", font_normal, align_left)
        ws.merge_cells("R4:AG4")

        ws.merge_cells("B5:M5")
        _set_cell(ws, 5, 2, f"Adress: {seller_address}", font_normal, align_left)
        ws.merge_cells("R5:Y5")
        _set_cell(ws, 5, 18, "Invoice Number & Date", font_normal, align_left)
        ws.merge_cells("Z5:AG5")
        _set_cell(ws, 5, 26, "Bill of Lading", font_normal, align_left)

        ws.merge_cells("B6:M6")
        _set_cell(ws, 6, 2, seller_city, font_normal, align_left)
        ws.merge_cells("R6:U6")
        _set_cell(ws, 6, 18, invoice_no, font_bold, align_left)
        ws.merge_cells("V6:Y6")
        _set_cell(ws, 6, 22, dep_date, font_bold, align_left, "DD-MM-YYYY" if isinstance(dep_date, (datetime.date, datetime.datetime)) else None)
        ws.merge_cells("Z6:AG6")
        _set_cell(ws, 6, 26, bl_no, font_bold, align_left)

        ws.merge_cells("B7:M7")
        _set_cell(ws, 7, 2, f"Contact: {seller_contact}", font_normal, align_left)
        ws.merge_cells("R7:Y7")
        _set_cell(ws, 7, 18, "Reference", font_normal, align_left)
        ws.merge_cells("Z7:AG7")
        _set_cell(ws, 7, 26, "Buyer Reference", font_normal, align_left)

        ws.merge_cells("B8:M8")
        ws.merge_cells("R8:Y8")
        _set_cell(ws, 8, 18, c_name, font_bold, align_left)
        ws.merge_cells("Z8:AG8")

        ws.merge_cells("N2:Q8")

        # Section 2: Consignee & Buyer
        ws.merge_cells("B9:Q9")
        _set_cell(ws, 9, 2, "Consignee", font_normal, align_left)
        ws.merge_cells("R9:AG9")
        _set_cell(ws, 9, 18, "Buyer", font_normal, align_left)

        for line_i, line_t in enumerate(buyer_lines):
            r = 10 + line_i
            ws.merge_cells(f"B{r}:Q{r}")
            _set_cell(ws, r, 2, line_t, font_bold, align_left)
            ws.merge_cells(f"R{r}:AG{r}")
            _set_cell(ws, r, 18, line_t, font_bold, align_left)

        # Section 3: Shipping Details
        ws.merge_cells("B16:I16")
        _set_cell(ws, 16, 2, "Method of Dispatch", font_normal, align_left)
        ws.merge_cells("J16:Q16")
        _set_cell(ws, 16, 10, "Type of Shipment", font_normal, align_left)
        ws.merge_cells("R16:Y16")
        _set_cell(ws, 16, 18, "Country of Origin of Goods", font_normal, align_left)
        ws.merge_cells("Z16:AG16")
        _set_cell(ws, 16, 26, "Country of Final Destination", font_normal, align_left)

        ws.merge_cells("B17:I17")
        _set_cell(ws, 17, 2, method_dispatch, font_bold, align_left)
        ws.merge_cells("J17:Q17")
        _set_cell(ws, 17, 10, type_shipment, font_bold, align_left)
        ws.merge_cells("R17:Y17")
        _set_cell(ws, 17, 18, country_origin, font_bold, align_left)
        ws.merge_cells("Z17:AG17")
        _set_cell(ws, 17, 26, country_dest, font_bold, align_left)

        ws.merge_cells("B18:I18")
        _set_cell(ws, 18, 2, "Vessel / Aircraft", font_normal, align_left)
        ws.merge_cells("J18:Q18")
        _set_cell(ws, 18, 10, "Voyage No", font_normal, align_left)
        ws.merge_cells("R18:AG18")
        _set_cell(ws, 18, 18, "Packing Information", font_normal, align_left)

        ws.merge_cells("B19:I19")
        _set_cell(ws, 19, 2, vessel, font_bold, align_left)
        ws.merge_cells("J19:Q19")
        _set_cell(ws, 19, 10, voyage, font_bold, align_left)
        ws.merge_cells("R19:AG23")
        seal_no = c.get("seal_number") or ""
        p_info = f"CONTAINER: {c_name}" + (f"\nSEAL: {seal_no}" if seal_no else "")
        _set_cell(ws, 19, 18, p_info, font_bold, align_left_top)

        ws.merge_cells("B20:I20")
        _set_cell(ws, 20, 2, "Port of Loading", font_normal, align_left)
        ws.merge_cells("J20:Q20")
        _set_cell(ws, 20, 10, "Date of Departure", font_normal, align_left)

        ws.merge_cells("B21:I21")
        _set_cell(ws, 21, 2, pol, font_bold, align_left)
        ws.merge_cells("J21:Q21")
        _set_cell(ws, 21, 10, dep_date, font_bold, align_left, "DD-MM-YYYY" if isinstance(dep_date, (datetime.date, datetime.datetime)) else None)

        ws.merge_cells("B22:I22")
        _set_cell(ws, 22, 2, "Port of Discharge", font_normal, align_left)
        ws.merge_cells("J22:Q22")
        _set_cell(ws, 22, 10, "Final Destination", font_normal, align_left)

        ws.merge_cells("B23:I23")
        _set_cell(ws, 23, 2, pod, font_bold, align_left)
        ws.merge_cells("J23:Q23")
        _set_cell(ws, 23, 10, final_dest, font_bold, align_left)

        # Section 4: Product Table Headers
        ws.merge_cells("B24:D25")
        _set_cell(ws, 24, 2, "Carton ID", font_normal, align_center)
        ws.merge_cells("E24:G25")
        _set_cell(ws, 24, 5, "Product Code", font_normal, align_center)
        ws.merge_cells("H24:K25")
        _set_cell(ws, 24, 8, "Goods Description", font_normal, align_center)
        ws.merge_cells("L24:N25")
        _set_cell(ws, 24, 12, "Quantity", font_normal, align_center)
        ws.merge_cells("O24:P25")
        _set_cell(ws, 24, 15, "QTT/CTN", font_normal, align_center)
        ws.merge_cells("Q24:R25")
        _set_cell(ws, 24, 17, "Cartons", font_normal, align_center)

        ws.merge_cells("S24:U24")
        _set_cell(ws, 24, 19, "Measures", font_normal, align_center)
        _set_cell(ws, 25, 19, "L", font_normal, align_center)
        _set_cell(ws, 25, 20, "W", font_normal, align_center)
        _set_cell(ws, 25, 21, "H", font_normal, align_center)

        ws.merge_cells("V24:W25")
        _set_cell(ws, 24, 22, "CBM", font_normal, align_center)
        ws.merge_cells("X24:Y25")
        _set_cell(ws, 24, 24, "TTL CBM", font_normal, align_center)
        ws.merge_cells("Z24:AA25")
        _set_cell(ws, 24, 26, "CTN NW", font_normal, align_center)
        ws.merge_cells("AB24:AC25")
        _set_cell(ws, 24, 28, "CTN GW", font_normal, align_center)
        ws.merge_cells("AD24:AE25")
        _set_cell(ws, 24, 30, "TTL NW", font_normal, align_center)
        ws.merge_cells("AF24:AG25")
        _set_cell(ws, 24, 32, "TTL GW", font_normal, align_center)

        ws.row_dimensions[24].height = 20
        ws.row_dimensions[25].height = 15

        # Section 5: Data Rows
        for it_idx, item in enumerate(c_items):
            cur_r = 26 + it_idx
            is_sp = item.get("is_spare_part") or False
            p_code = item.get("product_code") or item.get("product_sku") or item.get("exporter") or item.get("supplier") or ""
            p_name = item.get("product_name") or ""
            voltage = item.get("voltage") or ""

            if is_sp:
                if item.get("description"):
                    desc_body = item.get("description")
                    desc = f"Spare parts\n{desc_body}" if not desc_body.startswith("Spare parts") else desc_body
                elif item.get("spare_parts_json"):
                    try:
                        p_list = json.loads(item["spare_parts_json"])
                        lines = [f"{p.get('name', 'Part')}：{p.get('quantity', 0)}pcs" for p in p_list]
                        desc = "Spare parts\n" + "\n".join(lines)
                    except (TypeError, ValueError):
                        desc = f"Spare parts\n{p_name}"
                else:
                    desc = f"Spare parts\n{p_name}"
            else:
                if voltage and voltage not in p_name:
                    desc = f"{p_name}\n{p_code} {voltage}".strip()
                else:
                    desc = f"{p_name}\n{p_code}".strip() if p_code not in p_name else p_name

            qty = int(item.get("quantity") or 0)
            unit = item.get("unit") or "pcs"
            q_per_ctn = int(item.get("quantity_per_carton") or 1)
            cartons = int(item.get("carton_quantity") or (math.ceil(qty / max(q_per_ctn, 1)) if qty > 0 else 1) or 1)

            l_val = float(item.get("carton_length") or 0.0)
            w_val = float(item.get("carton_width") or 0.0)
            h_val = float(item.get("carton_height") or 0.0)

            unit_cbm = float(item.get("cbm") or (((l_val * w_val * h_val) / 1_000_000.0) if (l_val and w_val and h_val) else 0.0))
            ttl_cbm = float(item.get("total_cbm") or (unit_cbm * cartons))

            ctn_nw = float(item.get("carton_net_weight") or 0.0)
            ctn_gw = float(item.get("carton_gross_weight") or 0.0)
            ttl_nw = float(item.get("total_net_weight") or 0.0)
            ttl_gw = float(item.get("total_gross_weight") or 0.0)

            if ctn_nw == 0.0 and ttl_nw > 0.0 and cartons > 0:
                ctn_nw = round(ttl_nw / cartons, 2)
            if ctn_gw == 0.0 and ttl_gw > 0.0 and cartons > 0:
                ctn_gw = round(ttl_gw / cartons, 2)

            ws.merge_cells(f"B{cur_r}:D{cur_r}")
            _set_cell(ws, cur_r, 2, item.get("carton_id") or "", font_normal, align_center)

            ws.merge_cells(f"E{cur_r}:G{cur_r}")
            _set_cell(ws, cur_r, 5, p_code, font_normal, align_center)

            ws.merge_cells(f"H{cur_r}:K{cur_r}")
            _set_cell(ws, cur_r, 8, desc, font_desc, align_center_wrap)

            ws.merge_cells(f"L{cur_r}:M{cur_r}")
            _set_cell(ws, cur_r, 12, qty, font_normal, align_center, "#,##0")

            _set_cell(ws, cur_r, 14, unit, font_normal, align_center)

            ws.merge_cells(f"O{cur_r}:P{cur_r}")
            _set_cell(ws, cur_r, 15, q_per_ctn, font_normal, align_center, "#,##0")

            ws.merge_cells(f"Q{cur_r}:R{cur_r}")
            if q_per_ctn > 0:
                _set_cell(ws, cur_r, 17, f"=L{cur_r}/O{cur_r}", font_normal, align_center, "#,##0")
            else:
                _set_cell(ws, cur_r, 17, cartons, font_normal, align_center, "#,##0")

            _set_cell(ws, cur_r, 19, l_val if l_val > 0 else "", font_normal, align_center, "0.0" if l_val else None)
            _set_cell(ws, cur_r, 20, w_val if w_val > 0 else "", font_normal, align_center, "0.0" if w_val else None)
            _set_cell(ws, cur_r, 21, h_val if h_val > 0 else "", font_normal, align_center, "0.0" if h_val else None)

            ws.merge_cells(f"V{cur_r}:W{cur_r}")
            if l_val > 0 and w_val > 0 and h_val > 0:
                _set_cell(ws, cur_r, 22, f"=(S{cur_r}*T{cur_r}*U{cur_r})/1000000", font_normal, align_center, "0.0000")
            else:
                _set_cell(ws, cur_r, 22, round(unit_cbm, 4) if unit_cbm else "", font_normal, align_center, "0.0000" if unit_cbm else None)

            ws.merge_cells(f"X{cur_r}:Y{cur_r}")
            if l_val > 0 and w_val > 0 and h_val > 0:
                _set_cell(ws, cur_r, 24, f"=V{cur_r}*Q{cur_r}", font_normal, align_center, "0.000")
            else:
                _set_cell(ws, cur_r, 24, round(ttl_cbm, 3) if ttl_cbm else "", font_normal, align_center, "0.000" if ttl_cbm else None)

            ws.merge_cells(f"Z{cur_r}:AA{cur_r}")
            _set_cell(ws, cur_r, 26, ctn_nw if ctn_nw > 0 else "", font_normal, align_center, "0.00" if ctn_nw else None)

            ws.merge_cells(f"AB{cur_r}:AC{cur_r}")
            _set_cell(ws, cur_r, 28, ctn_gw if ctn_gw > 0 else "", font_normal, align_center, "0.00" if ctn_gw else None)

            ws.merge_cells(f"AD{cur_r}:AE{cur_r}")
            if ctn_nw > 0:
                _set_cell(ws, cur_r, 30, f"=Z{cur_r}*Q{cur_r}", font_normal, align_center, "0.00")
            else:
                _set_cell(ws, cur_r, 30, round(ttl_nw, 2) if ttl_nw else "", font_normal, align_center, "0.00" if ttl_nw else None)

            ws.merge_cells(f"AF{cur_r}:AG{cur_r}")
            if ctn_gw > 0:
                _set_cell(ws, cur_r, 32, f"=Q{cur_r}*AB{cur_r}", font_normal, align_center, "0.00")
            else:
                _set_cell(ws, cur_r, 32, round(ttl_gw, 2) if ttl_gw else "", font_normal, align_center, "0.00" if ttl_gw else None)

            line_c = max(1, len(desc.splitlines()))
            ws.row_dimensions[cur_r].height = max(26, line_c * 16)

        # Section 6: Totals
        ws.merge_cells(f"B{tot_r}:E{tot_r}")
        ws.merge_cells(f"F{tot_r}:H{tot_r}")
        _set_cell(ws, tot_r, 6, "Total This Page", font_bold, align_left)

        ws.merge_cells(f"L{tot_r}:M{tot_r}")
        _set_cell(ws, tot_r, 12, f"=SUM(L26:L{last_r})", font_bold, align_center, "#,##0")

        ws.merge_cells(f"Q{tot_r}:R{tot_r}")
        _set_cell(ws, tot_r, 17, f"=SUM(Q26:Q{last_r})", font_bold, align_center, "#,##0")

        ws.merge_cells(f"X{tot_r}:Y{tot_r}")
        _set_cell(ws, tot_r, 24, f"=SUM(X26:X{last_r})", font_bold, align_center, "0.000")

        ws.merge_cells(f"AD{tot_r}:AE{tot_r}")
        _set_cell(ws, tot_r, 30, f"=SUM(AD26:AD{last_r})", font_bold, align_center, "0.00")

        ws.merge_cells(f"AF{tot_r}:AG{tot_r}")
        _set_cell(ws, tot_r, 32, f"=SUM(AF26:AF{last_r})", font_bold, align_center, "0.00")
        ws.row_dimensions[tot_r].height = 20

        # Consignment Total
        ws.merge_cells(f"B{cons_r}:E{cons_r}")
        ws.merge_cells(f"F{cons_r}:P{cons_r}")
        _set_cell(ws, cons_r, 6, "Consignment Total", font_bold, align_left)

        def _make_cons_formula(col_let):
            if total_sheets == 1:
                return f"={col_let}{tot_r}"
            terms = []
            for s in sheet_info:
                if s["idx"] == idx:
                    terms.append(f"{col_let}{tot_r}")
                else:
                    t_title = s["title"]
                    ref_prefix = f"'{t_title}'!" if (" " in t_title or "(" in t_title) else f"{t_title}!"
                    terms.append(f"{ref_prefix}{col_let}{s['total_row']}")
            return "=" + " + ".join(terms)

        ws.merge_cells(f"Q{cons_r}:R{cons_r}")
        _set_cell(ws, cons_r, 17, _make_cons_formula("Q"), font_bold, align_center, "#,##0")

        ws.merge_cells(f"X{cons_r}:Y{cons_r}")
        _set_cell(ws, cons_r, 24, _make_cons_formula("X"), font_bold, align_center, "0.000")

        ws.merge_cells(f"AD{cons_r}:AE{cons_r}")
        _set_cell(ws, cons_r, 30, _make_cons_formula("AD"), font_bold, align_center, "0.00")

        ws.merge_cells(f"AF{cons_r}:AG{cons_r}")
        _set_cell(ws, cons_r, 32, _make_cons_formula("AF"), font_bold, align_center, "0.00")
        ws.row_dimensions[cons_r].height = 20

        # Section 7: Footer
        ws.merge_cells(f"B{foot_start}:Q{foot_start}")
        _set_cell(ws, foot_start, 2, "Additional Info", font_normal, align_left)
        ws.merge_cells(f"R{foot_start}:AG{foot_start}")
        _set_cell(ws, foot_start, 18, "Place and Date of Issue", font_normal, align_left)

        mfg_info = (
            "Manufaturing: Name: NINGBO RUNCHEN INTELLIGENT TECHNOLOGY CO., LTD\n"
            "Email: manager@ramllykitchen.com\n"
            "Adress: No. 518, Huan Qu Nan Road Andong Town Industrial Park, Hangzhou Bay New District, Zhejiang Province China"
        )
        ws.merge_cells(f"B{foot_start + 1}:Q{foot_start + 10}")
        _set_cell(ws, foot_start + 1, 2, mfg_info, font_normal, align_left_top)

        ws.merge_cells(f"R{foot_start + 1}:Y{foot_start + 1}")
        _set_cell(ws, foot_start + 1, 18, "Ningbo", font_bold, align_left)
        ws.merge_cells(f"Z{foot_start + 1}:AG{foot_start + 1}")
        _set_cell(ws, foot_start + 1, 26, dep_date, font_bold, align_left, "DD-MM-YYYY" if isinstance(dep_date, (datetime.date, datetime.datetime)) else None)

        ws.merge_cells(f"R{foot_start + 2}:AG{foot_start + 2}")
        _set_cell(ws, foot_start + 2, 18, "Signatory Company", font_normal, align_left)

        ws.merge_cells(f"R{foot_start + 3}:AG{foot_start + 3}")
        _set_cell(ws, foot_start + 3, 18, seller_name, font_bold, align_left)

        ws.merge_cells(f"R{foot_start + 4}:AG{foot_start + 4}")
        _set_cell(ws, foot_start + 4, 18, "Name of Authorized Signatory", font_normal, align_left)

        ws.merge_cells(f"R{foot_start + 5}:Y{foot_start + 5}")
        _set_cell(ws, foot_start + 5, 18, "Jiliang", font_bold, align_left)
        ws.merge_cells(f"Z{foot_start + 5}:AG{foot_start + 5}")
        _set_cell(ws, foot_start + 5, 26, "Fan", font_bold, align_left)

        ws.merge_cells(f"R{foot_start + 6}:AG{foot_start + 6}")
        _set_cell(ws, foot_start + 6, 18, "Signature", font_normal, align_left)

        ws.merge_cells(f"R{foot_start + 7}:AG{foot_start + 10}")
        _set_cell(ws, foot_start + 7, 18, "YOUR SIGNATURE AND COMPANY STAMP HERE", font_bold, align_center)

        # Borders
        _border_outer(ws, 2, 8, 2, 13)
        _border_outer(ws, 2, 8, 14, 17)
        _border_outer(ws, 2, 8, 18, 33)

        for c_idx in range(18, 34):
            ws.cell(row=5, column=c_idx).border = Border(top=thin_border, bottom=ws.cell(row=5, column=c_idx).border.bottom, left=ws.cell(row=5, column=c_idx).border.left, right=ws.cell(row=5, column=c_idx).border.right)
            ws.cell(row=6, column=c_idx).border = Border(bottom=thin_border, top=ws.cell(row=6, column=c_idx).border.top, left=ws.cell(row=6, column=c_idx).border.left, right=ws.cell(row=6, column=c_idx).border.right)
        for r_i in range(5, 9):
            ws.cell(row=r_i, column=25).border = Border(right=thin_border, bottom=ws.cell(row=r_i, column=25).border.bottom, top=ws.cell(row=r_i, column=25).border.top, left=ws.cell(row=r_i, column=25).border.left)

        _border_outer(ws, 9, 15, 2, 17)
        _border_outer(ws, 9, 15, 18, 33)
        for c_idx in range(2, 34):
            ws.cell(row=9, column=c_idx).border = Border(bottom=thin_border, top=ws.cell(row=9, column=c_idx).border.top, left=ws.cell(row=9, column=c_idx).border.left, right=ws.cell(row=9, column=c_idx).border.right)

        _border_outer(ws, 16, 23, 2, 33)
        for r_i in range(16, 24):
            for div_c in [9, 17]:
                cell = ws.cell(row=r_i, column=div_c)
                cell.border = Border(right=thin_border, bottom=cell.border.bottom, top=cell.border.top, left=cell.border.left)
        for r_i in [16, 17]:
            cell = ws.cell(row=r_i, column=25)
            cell.border = Border(right=thin_border, bottom=cell.border.bottom, top=cell.border.top, left=cell.border.left)
        for c_idx in range(2, 34):
            ws.cell(row=17, column=c_idx).border = Border(bottom=thin_border, top=ws.cell(row=17, column=c_idx).border.top, left=ws.cell(row=17, column=c_idx).border.left, right=ws.cell(row=17, column=c_idx).border.right)
        for c_idx in range(18, 34):
            ws.cell(row=18, column=c_idx).border = Border(bottom=thin_border, top=ws.cell(row=18, column=c_idx).border.top, left=ws.cell(row=18, column=c_idx).border.left, right=ws.cell(row=18, column=c_idx).border.right)
        for r_i in [19, 21]:
            for c_idx in range(2, 18):
                ws.cell(row=r_i, column=c_idx).border = Border(bottom=thin_border, top=ws.cell(row=r_i, column=c_idx).border.top, left=ws.cell(row=r_i, column=c_idx).border.left, right=ws.cell(row=r_i, column=c_idx).border.right)

        # Headers borders
        _border_outer(ws, 24, 25, 2, 33)
        hdr_divs = [4, 7, 11, 14, 16, 18, 23, 25, 27, 29, 31, 33]
        for r_i in [24, 25]:
            for c_idx in hdr_divs:
                cell = ws.cell(row=r_i, column=c_idx)
                cell.border = Border(right=thin_border, bottom=cell.border.bottom, top=cell.border.top, left=cell.border.left)
        for c_idx in [19, 20, 21]:
            ws.cell(row=24, column=c_idx).border = Border(bottom=thin_border, top=ws.cell(row=24, column=c_idx).border.top, left=ws.cell(row=24, column=c_idx).border.left, right=ws.cell(row=24, column=c_idx).border.right)
            cell = ws.cell(row=25, column=c_idx)
            cell.border = Border(right=thin_border, top=thin_border, bottom=cell.border.bottom, left=cell.border.left)

        # Data rows borders
        _border_outer(ws, 26, last_r, 2, 33)
        data_divs = [4, 7, 11, 13, 14, 16, 18, 19, 20, 21, 23, 25, 27, 29, 31, 33]
        for r_i in range(26, last_r + 1):
            for c_idx in range(2, 34):
                cell = ws.cell(row=r_i, column=c_idx)
                b_r = thin_border if c_idx in data_divs else cell.border.right
                cell.border = Border(bottom=thin_border, right=b_r, left=cell.border.left, top=cell.border.top)

        # Totals borders
        _border_outer(ws, tot_r, cons_r, 2, 33)
        for c_idx in range(2, 34):
            ws.cell(row=tot_r, column=c_idx).border = Border(bottom=thin_border, top=ws.cell(row=tot_r, column=c_idx).border.top, left=ws.cell(row=tot_r, column=c_idx).border.left, right=ws.cell(row=tot_r, column=c_idx).border.right)
        for r_i in [tot_r, cons_r]:
            for c_idx in [5, 13, 18, 25, 31, 33]:
                cell = ws.cell(row=r_i, column=c_idx)
                cell.border = Border(right=thin_border, bottom=cell.border.bottom, top=cell.border.top, left=cell.border.left)

        # Footer borders
        _border_outer(ws, foot_start, foot_start + 10, 2, 17)
        for c_idx in range(2, 18):
            ws.cell(row=foot_start, column=c_idx).border = Border(bottom=thin_border, top=ws.cell(row=foot_start, column=c_idx).border.top, left=ws.cell(row=foot_start, column=c_idx).border.left, right=ws.cell(row=foot_start, column=c_idx).border.right)

        _border_outer(ws, foot_start, foot_start + 10, 18, 33)
        for r_i in [foot_start, foot_start + 1, foot_start + 2, foot_start + 3, foot_start + 4, foot_start + 6]:
            for c_idx in range(18, 34):
                ws.cell(row=r_i, column=c_idx).border = Border(bottom=thin_border, top=ws.cell(row=r_i, column=c_idx).border.top, left=ws.cell(row=r_i, column=c_idx).border.left, right=ws.cell(row=r_i, column=c_idx).border.right)
        for r_i in [foot_start + 1, foot_start + 5]:
            cell = ws.cell(row=r_i, column=25)
            cell.border = Border(right=thin_border, bottom=cell.border.bottom, top=cell.border.top, left=cell.border.left)

    has_spare_parts = any(i.get("is_spare_part") for c in containers for i in c.get("items", []))
    if has_spare_parts:
        ws_sp = wb.create_sheet(title="Spare Parts Details")
        _populate_spare_parts_sheet(ws_sp, operation, containers)

    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()


