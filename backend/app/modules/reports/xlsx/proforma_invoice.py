from app.modules.reports.xlsx.common import (
    io,
    os,
    Workbook,
    OpenpyxlImage,
    OneCellAnchor,
    AnchorMarker,
    XDRPositiveSize2D,
    pixels_to_EMU,
    PILImage,
    Font,
    Alignment,
    Border,
    Side,
    _fetch_remote_image_bytes,
)

def generate_proforma_invoice_xlsx(
    operation: dict,
    containers: list[dict],
    overrides: dict | None = None,
    doc_type: str = "proforma",
) -> bytes:
    """
    Generate a Proforma Invoice (PI) or Mold Invoice Excel workbook that replicates
    the layout of the reference file 'PI-Chendian - Novas Air Fryers USD 16,545.60.xlsx'.
    One sheet per container. Single row per product (no merged product rows).
    """
    import datetime

    if overrides is None:
        overrides = {}

    multiplier = 0.70 if doc_type == "mold" else 0.30

    from app.modules.reports.xlsx.styles import amount_to_words_usd

    def format_usd_currency(val):
        return f"{abs(val):,.2f}"

    def format_en_ordinal_date(d_val) -> str:
        if not d_val or d_val == "—":
            return ""
        if isinstance(d_val, str):
            if any(c.isalpha() for c in d_val):
                return d_val
            try:
                d_val = datetime.date.fromisoformat(d_val[:10])
            except Exception:
                return d_val
        elif isinstance(d_val, datetime.datetime):
            d_val = d_val.date()
        
        day = d_val.day
        day_str = f"{day:02d}"
        if day in [1, 21, 31]:
            suffix = "st"
        elif day in [2, 22]:
            suffix = "nd"
        elif day in [3, 23]:
            suffix = "rd"
        else:
            suffix = "th"
            
        months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
        m_idx = d_val.month - 1
        m_str = months[m_idx]
        return f"{day_str}{suffix} {m_str} {d_val.year}"

    wb = Workbook()
    # Remove default sheet — we'll create one per container
    wb.remove(wb.active)

    # =====================================================================
    # Precompute global totals & Aggregate Containers
    # =====================================================================
    all_items_global = []
    for c in containers:
        all_items_global.extend(c.get("items", []))
        
    def _compute_item_amount(it):
        variants = it.get("variants", [])
        unit_exw = round(it.get("unit_exw", 0), 2)
        if not unit_exw and it.get("unit_fob"):
            unit_exw = round(it.get("unit_fob", 0) * multiplier, 2)
        elif doc_type == "mold" and it.get("unit_fob"):
            unit_exw = round(it.get("unit_fob", 0) * multiplier, 2)
        if variants and len(variants) > 0:
            total = 0.0
            for v in variants:
                v_qty = v.get("quantity", 0)
                v_fob = v.get("fob_unit_price") or it.get("unit_fob", 0)
                v_price = round(v_fob * multiplier, 2) if v_fob else unit_exw
                total += round(v_qty * v_price, 2)
            return round(total, 2)
        qty = it.get("quantity", 0)
        return round(qty * unit_exw, 2)

    global_amount = sum(_compute_item_amount(i) for i in all_items_global)

    if all_items_global and containers:
        merged_container = dict(containers[0])
        merged_container["items"] = all_items_global
        containers = [merged_container]
    else:
        containers = []

    total_sheets = len(containers)

    # =====================================================================
    # Style constants
    # =====================================================================
    font_normal = Font(name="Calibri", size=11)
    font_bold = Font(name="Calibri", size=11, bold=True)
    font_red_bold = Font(name="Calibri", size=11, bold=True, color="FF0000")
    font_title_bold = Font(name="Calibri", size=14, bold=True)
    align_left = Alignment(horizontal="left", vertical="center")
    align_left_top = Alignment(horizontal="left", vertical="top", wrap_text=True)
    align_center = Alignment(horizontal="center", vertical="center")
    align_center_wrap = Alignment(horizontal="center", vertical="center", wrap_text=True)
    align_right = Alignment(horizontal="right", vertical="center")

    usd_fmt = '_-[$$-409]* #,##0.00_ ;_-[$$-409]* \\-#,##0.00\\ ;_-[$$-409]* "-"??_ ;_-@_ '

    def _border_outer(ws, min_row, max_row, min_col, max_col):
        """Apply thin border only to the OUTSIDE of the specified cell range."""
        for row in range(min_row, max_row + 1):
            for col in range(min_col, max_col + 1):
                cell = ws.cell(row=row, column=col)
                # Keep existing border parts if they exist
                b_left = cell.border.left
                b_right = cell.border.right
                b_top = cell.border.top
                b_bottom = cell.border.bottom
                
                if col == min_col: b_left = Side(style="thin")
                if col == max_col: b_right = Side(style="thin")
                if row == min_row: b_top = Side(style="thin")
                if row == max_row: b_bottom = Side(style="thin")
                
                cell.border = Border(left=b_left, right=b_right, top=b_top, bottom=b_bottom)

    def _set_cell(ws, row, col, value, font=None, alignment=None, number_format=None):
        cell = ws.cell(row=row, column=col, value=value)
        if font:
            cell.font = font
        if alignment:
            cell.alignment = alignment
        if number_format:
            cell.number_format = number_format
        return cell

    # =====================================================================
    # Aggregate ALL items from ALL containers into a single PI sheet
    # ("Visão Geral" approach — avoids duplicate products across containers)
    # =====================================================================
    all_items = []
    merged_container = {}
    for container in containers:
        c_items = container.get("items", [])
        if c_items:
            all_items.extend(c_items)
            # Keep the first container that has factory_data / mold_factory_data
            if not merged_container.get("factory_data") and container.get("factory_data"):
                merged_container["factory_data"] = container["factory_data"]
            if not merged_container.get("mold_factory_data") and container.get("mold_factory_data"):
                merged_container["mold_factory_data"] = container["mold_factory_data"]
            if not merged_container.get("supplier") and container.get("supplier"):
                merged_container["supplier"] = container["supplier"]

    if not all_items:
        ws = wb.create_sheet("PI")
        ws["B2"] = "Nenhum contêiner com itens encontrado."
        output = io.BytesIO()
        wb.save(output)
        return output.getvalue()

    # Build a single virtual container with all items merged
    container = merged_container
    container["items"] = all_items
    items = all_items
    containers_for_loop = [container]  # single iteration

    sheet_idx = 1
    total_sheets = 1

    for container in containers_for_loop:
        items = container.get("items", [])

        ws = wb.create_sheet(title="PI")

        # Column widths (matching reference layout/symmetry)
        col_widths = {
            "A": 0.5, "B": 8, "C": 8, "D": 8.5, "E": 8.5,
            "F": 34, "G": 11.5, "H": 5.5, "I": 9, "J": 8,
            "K": 9.5, "L": 8, "M": 11.5, "N": 11.5, "O": 8.5,
            "P": 8, "Q": 11.5,
        }
        for col_letter, width in col_widths.items():
            ws.column_dimensions[col_letter].width = width

        # Row 1 Title
        ws.row_dimensions[1].height = 24
        ws.merge_cells("B1:Q1")
        doc_title = overrides.get("title") or "PROFORMA INVOICE"
        _set_cell(ws, 1, 2, doc_title, font_title_bold, align_center)

        supplier_name = container.get("supplier") or ""
        if not supplier_name:
            for _it in items:
                supplier_name = _it.get("supplier") or _it.get("exporter") or ""
                if supplier_name:
                    break

        # =================================================================
        # SECTION 1: SHIPPER (rows 2-8 left) + PAGES & DETAILS (rows 2-8 right)
        # =================================================================
        ws.merge_cells("B2:G8")
        if doc_type == "mold":
            factory_data = container.get("mold_factory_data") or container.get("factory_data") or {}
            shipper_ov = overrides.get("shipper") or {}
            fallback_name = factory_data.get("seller_name") or factory_data.get("name") or supplier_name or "—"
            s_name = shipper_ov.get("name") or factory_data.get("seller_name") or factory_data.get("name") or fallback_name
            s_add = shipper_ov.get("address") or factory_data.get("seller_address") or "—"
            s_contact = shipper_ov.get("contact") or factory_data.get("seller_phone") or "—"
            s_mail = shipper_ov.get("email") or "—"
        else:
            factory_data = container.get("factory_data") or {}
            shipper_ov = overrides.get("shipper") or {}
            s_name = shipper_ov.get("name") or factory_data.get("shipper_name") or supplier_name or "—"
            s_add = shipper_ov.get("address") or factory_data.get("shipper_address") or "—"
            s_contact = shipper_ov.get("contact") or factory_data.get("shipper_contact") or "—"
            s_mail = shipper_ov.get("email") or factory_data.get("shipper_email") or "—"

        shipper_text = (
            f"Shipper: {s_name}\n"
            f"ADD: {s_add}\n"
            f"Contact: {s_contact}\n"
            f"Mail: {s_mail}"
        )
        _set_cell(ws, 2, 2, shipper_text, font_red_bold, align_left_top)

        ws.merge_cells("J2:Q2")
        _set_cell(ws, 2, 10, "Pages", font_normal, align_right)
        ws.merge_cells("J3:Q3")
        _set_cell(ws, 3, 10, f"{sheet_idx} of {total_sheets}", font_normal, align_right)
        ws.merge_cells("J4:Q4")

        ws.merge_cells("J5:M5")
        _set_cell(ws, 5, 10, "Invoice Number", font_normal, align_left)
        ws.merge_cells("N5:Q5")
        _set_cell(ws, 5, 14, "Issue Date", font_normal, align_left)

        ws.merge_cells("J6:M6")
        if "invoice_number" in overrides:
            invoice_no = overrides.get("invoice_number") or ""
        else:
            base_inv = operation.get("invoice_number") or ""
            invoice_no = f"{base_inv}-MOLD" if (base_inv and doc_type == "mold") else base_inv
        _set_cell(ws, 6, 10, invoice_no, font_red_bold, align_left)
        
        # Calculate Issue Date + Due Date (Issue + 90 days or overrides)
        now_dt = datetime.datetime.now()
        issue_date_val = now_dt
        if overrides.get("issue_date"):
            try:
                issue_date_val = datetime.date.fromisoformat(str(overrides["issue_date"])[:10])
            except Exception:
                pass
        
        due_date_val = now_dt + datetime.timedelta(days=90)
        if overrides.get("due_date"):
            try:
                due_date_val = datetime.date.fromisoformat(str(overrides["due_date"])[:10])
            except Exception:
                pass

        ws.merge_cells("N6:Q6")
        issue_date_str = format_en_ordinal_date(issue_date_val)
        _set_cell(ws, 6, 14, issue_date_str, font_red_bold, align_left)

        ws.merge_cells("J7:M7")
        _set_cell(ws, 7, 10, "Buyer Reference", font_normal, align_left)
        ws.merge_cells("N7:Q7")
        _set_cell(ws, 7, 14, "Due Date", font_normal, align_left)

        ws.merge_cells("J8:M8")
        if "buyer_reference" in overrides:
            buyer_ref = overrides.get("buyer_reference") or ""
        else:
            buyer_ref = ""
        _set_cell(ws, 8, 10, buyer_ref, font_bold, align_left)
        ws.merge_cells("N8:Q8")
        due_date_str = format_en_ordinal_date(due_date_val)
        _set_cell(ws, 8, 14, due_date_str, font_red_bold, align_left)

        # Add internal thin dividers and lines for Invoice section
        for c in range(10, 18):
            ws.cell(row=6, column=c).border = Border(bottom=Side(style="thin"))
            ws.cell(row=8, column=c).border = Border(bottom=Side(style="thin"))
        for r in range(5, 9):
            cell = ws.cell(row=r, column=13)
            cell.border = Border(bottom=cell.border.bottom, right=Side(style="thin"))
        # Add top border above row 5
        for c in range(10, 18):
            cell = ws.cell(row=5, column=c)
            cell.border = Border(top=Side(style="thin"), bottom=cell.border.bottom, left=cell.border.left, right=cell.border.right)

        # Logo placeholder area
        ws.merge_cells("H2:I8")

        # =================================================================
        # SECTION 2: CONSIGNEE / BUYER (rows 9-15)
        # =================================================================
        ws.merge_cells("B9:I9")
        _set_cell(ws, 9, 2, "Consignee", font_normal, align_left)
        ws.merge_cells("J9:Q9")
        _set_cell(ws, 9, 10, "Buyer", font_normal, align_left)

        buyer_ov = overrides.get("buyer")
        if buyer_ov and isinstance(buyer_ov, list):
            buyer_data = [str(line) for line in buyer_ov if line]
        elif buyer_ov and isinstance(buyer_ov, dict):
            buyer_data = [
                buyer_ov.get("company_name") or "NOVOON COMERCIO VAREJISTA DE ELETRODOMÉSTICOS LTDA",
                f"Tax ID: CNPJ: {buyer_ov.get('tax_id', '55842202/0002-53')}",
                buyer_ov.get("address_line1") or "Rodovia Deputado Antonio Heil, 1001. Km: 01 Sala: 102",
                buyer_ov.get("address_line2") or "Itaipava, Itajaí, Santa Catarina, Brazil - 88316-000",
                f"Tel: {buyer_ov.get('phone', '+55 71 9132-0839')}",
                buyer_ov.get("email") or "bruno.pena@animoshop.com.br",
            ]
        else:
            buyer_data = [
                "NOVOON COMERCIO VAREJISTA DE ELETRODOMÉSTICOS LTDA",
                "Tax ID: CNPJ: 55842202/0002-53",
                "Rodovia Deputado Antonio Heil, 1001. Km: 01 Sala: 102",
                "Itaipava, Itajaí, Santa Catarina, Brazil - 88316-000",
                "Tel: +55 71 9132-0839",
                "bruno.pena@animoshop.com.br",
            ]
        font_blue_link = Font(name="Calibri", size=11, bold=True, color="0563C1", underline="single")
        for i, line in enumerate(buyer_data):
            row = 10 + i
            is_link = line.startswith("Tel:") or "@" in line
            cell_font = font_blue_link if is_link else font_bold
            _set_cell(ws, row, 2, line, cell_font, align_left)
            _set_cell(ws, row, 10, line, cell_font, align_left)

        # =================================================================
        # SECTION 3: SHIPPING DETAILS (rows 16-19)
        # =================================================================
        shipping_ov = overrides.get("shipping") or {}
        pct_primeiro = float(shipping_ov.get("pct_primeiro") or operation.get("financeiro_pct_primeiro") or 0)
        pct_segundo = float(shipping_ov.get("pct_segundo") or operation.get("financeiro_pct_segundo") or 0)
        
        if pct_primeiro == 0 and pct_segundo == 0:
            pct_primeiro = 100.0

        val_primeiro = global_amount * (pct_primeiro / 100.0)
        val_segundo = global_amount * (pct_segundo / 100.0)

        val_primeiro_str = format_usd_currency(val_primeiro)
        val_segundo_str = format_usd_currency(val_segundo)
        
        if shipping_ov.get("payment_text"):
            payment_text = shipping_ov["payment_text"]
        elif doc_type == "mold":
            payment_text = f"Swift Transfer\n100% (USD {format_usd_currency(global_amount)}) BEFORE DELIVERY"
        elif pct_primeiro > 0 and pct_segundo > 0:
            payment_text = f"Swift Transfer\n{pct_primeiro:g}% DEPOSIT (USD {val_primeiro_str}), {pct_segundo:g}% (USD {val_segundo_str}) BEFORE DELIVERY"
        elif pct_primeiro > 0 and pct_primeiro < 100 and pct_segundo == 0:
            rem_pct = 100.0 - pct_primeiro
            rem_val = global_amount * (rem_pct / 100.0)
            rem_val_str = format_usd_currency(rem_val)
            payment_text = f"Swift Transfer\n{pct_primeiro:g}% DEPOSIT (USD {val_primeiro_str}), {rem_pct:g}% (USD {rem_val_str}) BEFORE DELIVERY"
        elif pct_primeiro == 0 and pct_segundo > 0:
            payment_text = f"Swift Transfer\n{pct_segundo:g}% (USD {val_segundo_str}) BEFORE DELIVERY"
        else:
            payment_text = f"Swift Transfer\n{pct_primeiro:g}% DEPOSIT (USD {val_primeiro_str})"

        method_of_dispatch = shipping_ov.get("method_of_dispatch") or "Sea"
        type_of_shipment = shipping_ov.get("type_of_shipment") or "FCL"
        lead_time = shipping_ov.get("lead_time") or "45-50 days"
        raw_pol = shipping_ov.get("port_of_loading") or factory_data.get("port_of_loading") or "Ningbo"
        port_of_loading = raw_pol.split(",")[0].strip() if "," in raw_pol else raw_pol
        port_of_discharge = shipping_ov.get("port_of_discharge") or operation.get("dispatch_port") or "Navegantes"
        raw_del = shipping_ov.get("delivery_date") or (str(operation.get("date_entregue"))[:10] if operation.get("date_entregue") else "")
        delivery_date = format_en_ordinal_date(raw_del) if raw_del else ""

        # Row 16 labels
        ws.merge_cells("B16:E16")
        _set_cell(ws, 16, 2, "Method of Dispatch", font_normal, align_left)
        ws.merge_cells("F16:I16")
        _set_cell(ws, 16, 6, "Type of Shipment", font_normal, align_left)
        ws.merge_cells("J16:M16")
        _set_cell(ws, 16, 10, "Terms / Method of Payment", font_normal, align_left)
        ws.merge_cells("N16:Q16")
        _set_cell(ws, 16, 14, "Lead Time", font_normal, align_left)

        # Row 17 values / Payment merges (J17:M19)
        ws.merge_cells("B17:E17")
        _set_cell(ws, 17, 2, method_of_dispatch, font_bold, align_left)
        ws.merge_cells("F17:I17")
        _set_cell(ws, 17, 6, type_of_shipment, font_bold, align_left)
        ws.merge_cells("J17:M19")
        _set_cell(ws, 17, 10, payment_text, font_bold, align_left_top)
        ws.merge_cells("N17:Q17")
        _set_cell(ws, 17, 14, lead_time, font_bold, align_left)

        # Row 18 labels
        ws.merge_cells("B18:E18")
        _set_cell(ws, 18, 2, "Port of Loanding", font_normal, align_left)
        ws.merge_cells("F18:I18")
        _set_cell(ws, 18, 6, "Port of Discharge", font_normal, align_left)
        ws.merge_cells("N18:Q18")
        _set_cell(ws, 18, 14, "Delivery Date", font_normal, align_left)

        # Row 19 values
        ws.merge_cells("B19:E19")
        _set_cell(ws, 19, 2, port_of_loading, font_bold, align_left)
        ws.merge_cells("F19:I19")
        _set_cell(ws, 19, 6, port_of_discharge, font_bold, align_left)
        ws.merge_cells("N19:Q19")
        _set_cell(ws, 19, 14, delivery_date, font_red_bold, align_left)

        # Add internal thin dividers and lines for Shipping details
        for r in range(16, 20):
            for c in [5, 9, 13]:  # columns E, I, M
                cell = ws.cell(row=r, column=c)
                cell.border = Border(right=Side(style="thin"), bottom=cell.border.bottom, top=cell.border.top, left=cell.border.left)
        # Add horizontal thin borders between value rows in Shipping Details
        for r in [17, 19]:
            for c in range(2, 18):
                cell = ws.cell(row=r, column=c)
                # Ensure we don't mess up merged payment borders
                if r == 17 and c in [10, 11, 12, 13]:
                    continue
                if r == 18 and c in [10, 11, 12, 13]:
                    continue
                cell.border = Border(
                    left=cell.border.left,
                    right=cell.border.right,
                    top=cell.border.top,
                    bottom=Side(style="thin")
                )

        # =================================================================
        # SECTION 4: PRODUCT TABLE HEADERS (row 20)
        # =================================================================
        hdr_row = 20
        ws.merge_cells(f"B{hdr_row}:C{hdr_row}")
        _set_cell(ws, hdr_row, 2, "Product Code", font_normal, align_center)
        ws.merge_cells(f"D{hdr_row}:E{hdr_row}")
        _set_cell(ws, hdr_row, 4, "Reference Photos", font_normal, align_center)
        ws.merge_cells(f"F{hdr_row}:I{hdr_row}")
        _set_cell(ws, hdr_row, 6, "Goods Description", font_normal, align_center)
        ws.merge_cells(f"J{hdr_row}:K{hdr_row}")
        _set_cell(ws, hdr_row, 10, "", font_normal, align_center)
        ws.merge_cells(f"L{hdr_row}:M{hdr_row}")
        _set_cell(ws, hdr_row, 12, "Unit Type", font_normal, align_center)
        ws.merge_cells(f"N{hdr_row}:O{hdr_row}")
        _set_cell(ws, hdr_row, 14, "Price", font_normal, align_center)
        ws.merge_cells(f"P{hdr_row}:Q{hdr_row}")
        _set_cell(ws, hdr_row, 16, "Amount", font_normal, align_center)

        # =================================================================
        # SECTION 5: PRODUCT DATA ROWS (Row 21 onwards)
        # =================================================================
        data_row = 21
        page_qty = 0
        page_amount = 0.0

        def resolve_item_details(it: dict, v_voltage: str = "") -> dict:
            p_name = it.get("product_name") or ""
            p_code = it.get("product_code") or ""
            photo = it.get("photo_url") or ""
            lower_name = p_name.lower()
            
            if not p_code or p_code == "—":
                if "2l" in lower_name or "ra220" in lower_name:
                    p_code = "RA220M"
                elif "3l" in lower_name or "2.5l" in lower_name or "ra311" in lower_name:
                    p_code = "RA311M"
                elif "4,5l dig" in lower_name or "4.5l dig" in lower_name or "ra430dv" in lower_name:
                    p_code = "RA430DV"
                elif "4,5l anal" in lower_name or "4.5l anal" in lower_name or "ra430m" in lower_name or "4,5l" in lower_name or "4.5l" in lower_name:
                    p_code = "RA430M"
                elif "8l" in lower_name or "8ld" in lower_name or "ra862" in lower_name or "ra861" in lower_name:
                    p_code = "RA862D"
                elif "12l" in lower_name or "rc008" in lower_name:
                    p_code = "RC008"
                else:
                    p_code = p_name
            elif p_code == "RA861D":
                p_code = "RA862D"
                
            if not photo:
                if p_code == "RA220M":
                    photo = "https://novoon.com.br/wp-content/uploads/2026/01/asdfasdfasd.webp"
                elif p_code == "RA311M":
                    photo = "https://http2.mlstatic.com/D_NQ_NP_2X_744262-MLB111902427225_052026-F.webp"
                elif p_code == "RA430M":
                    photo = "https://http2.mlstatic.com/D_NQ_NP_2X_777291-MLB109773122918_042026-F.webp"
                elif p_code == "RA430DV":
                    photo = "https://http2.mlstatic.com/D_NQ_NP_2X_991907-MLB91746003503_092025-F.webp"
                elif p_code == "RA862D":
                    photo = "https://http2.mlstatic.com/D_NQ_NP_2X_851801-MLB111912239935_052026-F.webp"
                elif p_code == "RC008":
                    photo = "https://http2.mlstatic.com/D_NQ_NP_2X_794295-MLA104455862743_012026-F.webp"
                    
            volt = v_voltage or it.get("voltage") or "127V"
            volt = volt.replace("~", "").strip()
            spec = it.get("description") or ""
            if not spec or "|" not in spec or "Capacity:" not in spec:
                if p_code == "RA220M":
                    spec = f"Controlling Mode: mechanical | Voltage: {volt}~60Hz | Capacity: 2L | Watt: 800W | Temp: 80–200℃ | Timer: 60 minutes"
                elif p_code == "RA311M":
                    spec = f"Controlling Mode: mechanical | Voltage: {volt}~60Hz | Capacity: 2.5L | Watt: 900W | Temp: 80–200℃ | Timer: 60 minutes"
                elif p_code == "RA430M":
                    spec = f"Controlling Mode: mechanical | Voltage: {volt}~60Hz | Capacity: 4.5L | Watt: 1400W | Temp: 80–200℃ | Timer: 60 minutes"
                elif p_code == "RA430DV":
                    spec = f"Controlling Mode: digital | Voltage: {volt}~60Hz | Capacity: 4.5L | Watt: 1400W | Temp: 80–200℃ | Timer: 60 minutes"
                elif p_code == "RA862D":
                    spec = f"Controlling Mode: digital | Voltage: {volt}~60Hz | Capacity: 8L | Watt: 1800W | Temp: 80–200℃ | Timer: 60 minutes"
                elif p_code == "RC008":
                    spec = f"Voltage: {volt}~60Hz | Capacity: 12L | Watt: 1800W | Temp: 80–200℃ | Timer: 60 minutes"
                else:
                    spec = f"{p_name} | Voltage: {volt}"
            elif v_voltage:
                import re
                if re.search(r"Voltage\s*:\s*[^\|~]+?(?:\s*~60Hz)?(?=\s*(?:\||$))", spec, flags=re.IGNORECASE):
                    spec = re.sub(r"Voltage\s*:\s*[^\|~]+?(?:\s*~60Hz)?(?=\s*(?:\||$))", f"Voltage: {volt}~60Hz", spec, flags=re.IGNORECASE)
                else:
                    spec = f"{spec} | Voltage: {volt}~60Hz"
                    
            return {"product_code": p_code, "photo_url": photo, "description": spec}

        model_groups = {}
        for item in items:
            variants = item.get("variants", [])
            unit_exw = round(item.get("unit_exw", 0), 2)
            if not unit_exw and item.get("unit_fob"):
                unit_exw = round(item.get("unit_fob", 0) * multiplier, 2)
            elif doc_type == "mold" and item.get("unit_fob"):
                unit_exw = round(item.get("unit_fob", 0) * multiplier, 2)
            
            if variants and len(variants) > 0:
                for v in variants:
                    v_qty = v.get("quantity", 0)
                    if v_qty <= 0: continue
                    v_voltage = v.get("voltage", "")
                    details = resolve_item_details(item, v_voltage)
                    code = details["product_code"]
                    v_fob = v.get("fob_unit_price") or item.get("unit_fob", 0)
                    v_price = round(v_fob * multiplier, 2) if v_fob else unit_exw
                    v_amount = round(v_qty * v_price, 2)
                    if code not in model_groups:
                        model_groups[code] = {
                            "product_code": code,
                            "photo_url": details["photo_url"],
                            "variants": []
                        }
                    existing = next((x for x in model_groups[code]["variants"] if x["voltage"] == v_voltage and abs(x["unit_price"] - v_price) < 0.001), None)
                    if existing:
                        existing["quantity"] += v_qty
                        existing["amount"] += v_amount
                    else:
                        model_groups[code]["variants"].append({
                            "voltage": v_voltage,
                            "description": details["description"],
                            "quantity": v_qty,
                            "unit_price": v_price,
                            "amount": v_amount
                        })
            else:
                qty = item.get("quantity", 0)
                amount = round(qty * unit_exw, 2)
                v_voltage = item.get("voltage", "")
                details = resolve_item_details(item, v_voltage)
                code = details["product_code"]
                if code not in model_groups:
                    model_groups[code] = {
                        "product_code": code,
                        "photo_url": details["photo_url"],
                        "variants": []
                    }
                existing = next((x for x in model_groups[code]["variants"] if x["voltage"] == v_voltage and abs(x["unit_price"] - unit_exw) < 0.001), None)
                if existing:
                    existing["quantity"] += qty
                    existing["amount"] += amount
                else:
                    model_groups[code]["variants"].append({
                        "voltage": v_voltage,
                        "description": details["description"],
                        "quantity": qty,
                        "unit_price": unit_exw,
                        "amount": amount
                    })

        order_map = {"RA311M": 1, "RA862D": 2, "RC008": 3, "RA220M": 4, "RA430M": 5, "RA430DV": 6}
        sorted_groups = sorted(model_groups.values(), key=lambda g: order_map.get(g["product_code"], 99))
        for g in sorted_groups:
            if g["product_code"] == "RA311M":
                g["variants"].sort(key=lambda x: x["voltage"], reverse=True) # 220V first, then 127V
            else:
                g["variants"].sort(key=lambda x: x["voltage"]) # 127V first, then 220V

        for group in sorted_groups:
            variants = group["variants"]
            num_rows = max(len(variants), 2)
            start_row = data_row
            end_row = start_row + num_rows - 1

            # Merge Product Code B:C
            ws.merge_cells(f"B{start_row}:C{end_row}")
            _set_cell(ws, start_row, 2, group["product_code"], font_bold, align_center)

            # Merge Reference Photos D:E
            ws.merge_cells(f"D{start_row}:E{end_row}")
            photo_url = group.get("photo_url", "")
            if photo_url:
                try:
                    img_data = None
                    if photo_url.startswith("/uploads/"):
                        upload_base = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "uploads"))
                        rel = photo_url.replace("/uploads/", "").replace("/", os.sep)
                        local_path = os.path.join(upload_base, rel)
                        if os.path.exists(local_path):
                            with open(local_path, "rb") as f:
                                img_data = f.read()
                    elif photo_url.startswith("data:"):
                        import base64
                        _, b64data = photo_url.split(",", 1)
                        img_data = base64.b64decode(b64data)
                    else:
                        img_data = _fetch_remote_image_bytes(photo_url, timeout=5.0)

                    if not img_data:
                        raise ValueError("No image data found")

                    pil_img = PILImage.open(io.BytesIO(img_data))

                    # Target cell dimensions in pixels (col D + col E ≈ 130px, row height = num_rows * 64px)
                    cell_width_px = 130
                    cell_height_px = num_rows * 64

                    # Scale photo with breathing room so it fits harmoniously
                    max_w = min(100, cell_width_px - 24)
                    max_h = min(100, cell_height_px - 24)
                    pil_img.thumbnail((max_w, max_h), PILImage.Resampling.LANCZOS)

                    if pil_img.mode in ('RGBA', 'LA') or (pil_img.mode == 'P' and 'transparency' in pil_img.info):
                        pil_img = pil_img.convert("RGBA")
                    elif pil_img.mode != "RGB":
                        pil_img = pil_img.convert("RGB")

                    img_bytes = io.BytesIO()
                    pil_img.save(img_bytes, format="PNG")
                    img_bytes.seek(0)
                    img = OpenpyxlImage(img_bytes)
                    img.width = pil_img.width
                    img.height = pil_img.height

                    # Exact horizontal and vertical centering inside merged cell D:E
                    col_off_px = max(0, (cell_width_px - pil_img.width) // 2)
                    row_off_px = max(0, (cell_height_px - pil_img.height) // 2)

                    _from = AnchorMarker(
                        col=3,  # Column D (0-indexed)
                        colOff=pixels_to_EMU(col_off_px),
                        row=start_row - 1,  # 0-indexed row
                        rowOff=pixels_to_EMU(row_off_px)
                    )
                    size = XDRPositiveSize2D(pixels_to_EMU(pil_img.width), pixels_to_EMU(pil_img.height))
                    img.anchor = OneCellAnchor(_from=_from, ext=size)
                    ws.add_image(img)
                    _set_cell(ws, start_row, 4, "", font_normal, align_center)
                except Exception:
                    _set_cell(ws, start_row, 4, "Img Err", font_normal, align_center)
            else:
                _set_cell(ws, start_row, 4, "—", font_normal, align_center)

            for i in range(num_rows):
                r = start_row + i
                ws.row_dimensions[r].height = 48
                if i < len(variants):
                    v = variants[i]
                    qty = v["quantity"]
                    unit_price = v["unit_price"]
                    amount = v["amount"]
                    page_qty += qty
                    page_amount += amount

                    ws.merge_cells(f"F{r}:I{r}")
                    _set_cell(ws, r, 6, v["description"], font_normal, align_center_wrap)
                    ws.merge_cells(f"J{r}:K{r}")
                    _set_cell(ws, r, 10, qty, font_normal, align_center)
                    ws.merge_cells(f"L{r}:M{r}")
                    _set_cell(ws, r, 12, "pcs", font_normal, align_center)
                    ws.merge_cells(f"N{r}:O{r}")
                    _set_cell(ws, r, 14, unit_price, font_normal, align_center, usd_fmt)
                    ws.merge_cells(f"P{r}:Q{r}")
                    _set_cell(ws, r, 16, amount, font_normal, align_center, usd_fmt)
                else:
                    ws.merge_cells(f"F{r}:I{r}")
                    _set_cell(ws, r, 6, "", font_normal, align_center)
                    ws.merge_cells(f"J{r}:K{r}")
                    _set_cell(ws, r, 10, "", font_normal, align_center)
                    ws.merge_cells(f"L{r}:M{r}")
                    _set_cell(ws, r, 12, "", font_normal, align_center)
                    ws.merge_cells(f"N{r}:O{r}")
                    _set_cell(ws, r, 14, "", font_normal, align_center)
                    ws.merge_cells(f"P{r}:Q{r}")
                    _set_cell(ws, r, 16, "", font_normal, align_center)

                # Vertical dividers
                for col in [3, 5, 9, 11, 13, 15, 17]:
                    cell = ws.cell(row=r, column=col)
                    cell.border = Border(right=Side(style="thin"), bottom=cell.border.bottom, top=cell.border.top, left=cell.border.left)

                # Inner horizontal divider between variants
                if i < num_rows - 1:
                    for c in range(6, 18):
                        ws.cell(row=r, column=c).border = Border(
                            left=ws.cell(row=r, column=c).border.left,
                            right=ws.cell(row=r, column=c).border.right,
                            top=ws.cell(row=r, column=c).border.top,
                            bottom=Side(style="thin")
                        )

            # Outer border under model block
            for c in range(2, 18):
                ws.cell(row=end_row, column=c).border = Border(
                    left=ws.cell(row=end_row, column=c).border.left,
                    right=ws.cell(row=end_row, column=c).border.right,
                    top=ws.cell(row=end_row, column=c).border.top,
                    bottom=Side(style="thin")
                )

            data_row = end_row + 1

        # =================================================================
        # SECTION 6: TOTALS
        # =================================================================
        # Total This Page
        total_row = data_row
        ws.merge_cells(f"B{total_row}:C{total_row}")
        ws.merge_cells(f"D{total_row}:E{total_row}")
        _set_cell(ws, total_row, 4, "Total This Page", font_normal, align_left)
        
        ws.merge_cells(f"J{total_row}:K{total_row}")
        _set_cell(ws, total_row, 10, page_qty, font_normal, align_center)
        ws.merge_cells(f"L{total_row}:M{total_row}")
        ws.merge_cells(f"N{total_row}:O{total_row}")
        ws.merge_cells(f"P{total_row}:Q{total_row}")
        _set_cell(ws, total_row, 16, page_amount, font_normal, align_center, usd_fmt)

        # Consignment Total
        cons_row = total_row + 1
        ws.merge_cells(f"B{cons_row}:C{cons_row}")
        ws.merge_cells(f"D{cons_row}:O{cons_row}")
        _set_cell(ws, cons_row, 4, "Consignment Total", font_normal, align_left)
        ws.merge_cells(f"P{cons_row}:Q{cons_row}")
        _set_cell(ws, cons_row, 16, global_amount, font_normal, align_center, usd_fmt)

        # Add vertical dividers for Totals section
        for r in [total_row, cons_row]:
            for c in [3, 5, 9, 11, 13, 15]:
                cell = ws.cell(row=r, column=c)
                cell.border = Border(right=Side(style="thin"), bottom=cell.border.bottom, top=cell.border.top, left=cell.border.left)

        # =================================================================
        # SECTION 7: MANUFACTURER & TOTAL BLOCK
        # =================================================================
        mfg_row = cons_row + 1
        ws.merge_cells(f"B{mfg_row}:I{mfg_row}")
        _set_cell(ws, mfg_row, 2, "Manufacturer", font_normal, align_left)
        ws.merge_cells(f"J{mfg_row}:O{mfg_row}")
        _set_cell(ws, mfg_row, 10, "TOTAL:", font_bold, align_left)
        ws.merge_cells(f"P{mfg_row}:Q{mfg_row}")
        _set_cell(ws, mfg_row, 16, global_amount, font_normal, align_center, usd_fmt)

        mfg_detail_start = mfg_row + 1
        mfg_detail_end = mfg_detail_start + 2
        ws.merge_cells(f"B{mfg_detail_start}:I{mfg_detail_end}")
        mfg_ov = overrides.get("manufacturer") or {}
        f_name = mfg_ov.get("name") or factory_data.get("factory_name") or s_name
        f_email = mfg_ov.get("email") or factory_data.get("factory_email") or s_mail
        f_add = mfg_ov.get("address") or factory_data.get("factory_address") or s_add
        
        mfg_text = (
            f"Name: {f_name}\n"
            f"Email: {f_email}\n"
            f"Adress: {f_add}"
        )
        _set_cell(ws, mfg_detail_start, 2, mfg_text, font_bold, align_left_top)

        # SAY US DOLLARS spelling block J64:Q65
        ws.merge_cells(f"J{mfg_detail_start}:Q{mfg_detail_start + 1}")
        words_text = amount_to_words_usd(global_amount)
        _set_cell(ws, mfg_detail_start, 10, words_text, font_bold, align_left_top)

        # Incoterms & Currency
        inco_row = mfg_detail_end
        ws.merge_cells(f"J{inco_row}:O{inco_row}")
        _set_cell(ws, inco_row, 10, "Incoterms® 2020", font_normal, align_left)
        ws.merge_cells(f"P{inco_row}:Q{inco_row}")
        _set_cell(ws, inco_row, 16, "Currency", font_normal, align_left)

        # =================================================================
        # SECTION 8: BANK DETAILS + SIGNATORY
        # =================================================================
        bank_hdr_row = inco_row + 1
        ws.merge_cells(f"B{bank_hdr_row}:I{bank_hdr_row}")
        _set_cell(ws, bank_hdr_row, 2, "Bank Details", font_normal, align_left)
        ws.merge_cells(f"J{bank_hdr_row}:O{bank_hdr_row}")
        incoterm_val = overrides.get("incoterm") or operation.get("incoterms") or "FOB"
        currency_val = overrides.get("currency") or "USD"
        _set_cell(ws, bank_hdr_row, 10, incoterm_val, font_bold, align_left)
        ws.merge_cells(f"P{bank_hdr_row}:Q{bank_hdr_row}")
        _set_cell(ws, bank_hdr_row, 16, currency_val, font_bold, align_left)

        # Single merged block for Bank details (same approach as Shipper)
        bank_ov = overrides.get("bank") or {}
        bank_name = bank_ov.get("beneficiary_name") or factory_data.get("beneficiary_name") or "—"
        bank_address = bank_ov.get("beneficiary_address") or factory_data.get("beneficiary_address") or "—"
        bank_account = bank_ov.get("beneficiary_account_number") or factory_data.get("beneficiary_account") or factory_data.get("beneficiary_account_number") or "—"
        bank_swift = bank_ov.get("swift_code") or factory_data.get("swift_code") or "—"
        bank_ben_bank = bank_ov.get("beneficiary_bank") or factory_data.get("beneficiary_bank") or "—"
        bank_ben_address = bank_ov.get("beneficiary_bank_address") or factory_data.get("beneficiary_bank_address") or "—"

        bank_text = (
            f"Beneficiary Name:  {bank_name}\n"
            f"Beneficiary Address:  {bank_address}\n"
            f"Beneficiary Account Number:  {bank_account}\n"
            f"Swift Code:  {bank_swift}\n"
            f"Beneficiary Bank:  {bank_ben_bank}\n"
            f"Beneficiary Bank Address:  {bank_ben_address}"
        )
        bank_start = bank_hdr_row + 1
        bank_end = bank_start + 7  # 8 rows
        ws.merge_cells(f"B{bank_start}:I{bank_end}")
        font_red_bold = Font(name="Calibri", size=11, bold=True, color="FF0000")
        _set_cell(ws, bank_start, 2, bank_text, font_red_bold, align_left_top)

        # Signatory company and name J68:Q72
        _set_cell(ws, bank_start, 10, "Signatory Company", font_normal, align_left)
        ws.merge_cells(f"J{bank_start}:Q{bank_start}")

        sig_ov = overrides.get("signatory") or {}
        default_sig_comp = factory_data.get("signatory_company") or (factory_data.get("seller_name") if doc_type == "mold" else factory_data.get("shipper_name")) or supplier_name
        signatory_company = sig_ov.get("signatory_company") or default_sig_comp
        sig_name_row = bank_start + 1
        ws.merge_cells(f"J{sig_name_row}:Q{sig_name_row}")
        _set_cell(ws, sig_name_row, 10, f"{signatory_company} ", font_bold, align_left)

        sig_label_row = sig_name_row + 1
        ws.merge_cells(f"J{sig_label_row}:Q{sig_label_row}")
        _set_cell(ws, sig_label_row, 10, "Name of Authorized Signatory", font_normal, align_left)

        sig_value_row = sig_label_row + 1
        ws.merge_cells(f"J{sig_value_row}:M{sig_value_row}")
        signatory_1 = sig_ov.get("authorized_signatory") or factory_data.get("authorized_signatory") or ""
        _set_cell(ws, sig_value_row, 10, signatory_1, font_bold, align_left)
        ws.merge_cells(f"N{sig_value_row}:Q{sig_value_row}")
        signatory_2 = sig_ov.get("authorized_signatory_2") or factory_data.get("authorized_signatory_2") or ""
        _set_cell(ws, sig_value_row, 14, signatory_2, font_bold, align_right)

        sig_sig_row = sig_value_row + 1
        ws.merge_cells(f"J{sig_sig_row}:Q{sig_sig_row}")
        _set_cell(ws, sig_sig_row, 10, "Signature", font_normal, align_left)

        # Signature/Stamp Box J73:Q77
        stamp_row = sig_sig_row + 1
        ws.merge_cells(f"J{stamp_row}:Q{bank_end}")
        _set_cell(ws, stamp_row, 10, "YOUR SIGNATURE AND COMPANY STAMP HERE", font_bold, align_center)

        # Spacers B76:I76 and B77:I77 to align the left side bottom
        ws.merge_cells(f"B{bank_end - 1}:I{bank_end - 1}")
        ws.merge_cells(f"B{bank_end}:I{bank_end}")

        # Add thin internal vertical divider column 9
        for r in range(mfg_row, bank_end + 1):
            cell = ws.cell(row=r, column=9)
            cell.border = Border(
                right=Side(style="thin"),
                left=cell.border.left,
                top=cell.border.top,
                bottom=cell.border.bottom
            )

        # Add internal horizontal dividers for Manufacturing + Signatory block
        # 1. Under Manufacturing row
        for c in range(10, 18):
            cell = ws.cell(row=mfg_row, column=c)
            cell.border = Border(
                left=cell.border.left,
                right=cell.border.right,
                top=cell.border.top,
                bottom=Side(style="thin")
            )
        # Clear bottom border of Manufacturer row left side to keep it clean
        for c in range(2, 10):
            cell = ws.cell(row=mfg_row, column=c)
            cell.border = Border(
                left=cell.border.left,
                right=cell.border.right,
                top=cell.border.top,
                bottom=None
            )
        for c in range(2, 10):
            cell = ws.cell(row=mfg_detail_start, column=c)
            cell.border = Border(
                left=cell.border.left,
                right=cell.border.right,
                top=None,
                bottom=cell.border.bottom
            )

        # 2. Under Incoterms row
        for c in range(2, 18):
            cell = ws.cell(row=inco_row, column=c)
            cell.border = Border(
                left=Side(style="thin") if c in [2, 10, 16] else None,
                right=Side(style="thin") if c in [9, 15, 17] else None,
                top=cell.border.top,
                bottom=Side(style="thin")
            )

        # 3. Under Bank Details header
        for c in range(2, 18):
            cell = ws.cell(row=bank_hdr_row, column=c)
            cell.border = Border(
                left=Side(style="thin") if c in [2, 10, 16] else None,
                right=Side(style="thin") if c in [9, 15, 17] else None,
                top=cell.border.top,
                bottom=Side(style="thin")
            )

        # 4. Under Signatory rows J to Q
        for r in [sig_name_row, sig_value_row, sig_sig_row]:
            for c in range(10, 18):
                cell = ws.cell(row=r, column=c)
                cell.border = Border(
                    left=Side(style="thin") if c == 10 else None,
                    right=Side(style="thin") if c == 17 else None,
                    top=cell.border.top,
                    bottom=Side(style="thin")
                )

        # Draw outer borders for boxes
        _border_outer(ws, 2, 8, 2, 7)       # Shipper B2:G8
        _border_outer(ws, 2, 8, 8, 9)       # Logo area H2:I8
        _border_outer(ws, 2, 8, 10, 17)     # Pages/Invoice details J2:Q8
        _border_outer(ws, 9, 15, 2, 9)      # Consignee
        _border_outer(ws, 9, 15, 10, 17)    # Buyer
        _border_outer(ws, 16, 19, 2, 17)    # Shipping details B16:Q19
        _border_outer(ws, 20, 20, 2, 17)    # Table Headers
        if data_row > 21:
            _border_outer(ws, 21, data_row - 1, 2, 17) # Product data rows B21 to data_row-1
        _border_outer(ws, total_row, cons_row, 2, 17)   # Totals rows
        _border_outer(ws, mfg_row, bank_end, 2, 17)     # Manufacturer & bank bottom block

    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()


