from app.modules.reports.xlsx.common import (
    io,
    datetime,
    Workbook,
    Font,
    Border,
    Side,
)

from app.modules.reports.xlsx.styles import (
    ALIGN_CENTER as align_center,
    ALIGN_CENTER_WRAP as align_center_wrap,
    ALIGN_LEFT as align_left,
    ALIGN_LEFT_TOP as align_left_top,
    ALIGN_RIGHT as align_right,
    FONT_BOLD as font_bold,
    FONT_NORMAL as font_normal,
    KG_TOTAL_FORMAT as kg_total_fmt,
    KG_UNIT_FORMAT as kg_unit_fmt,
    USD_CURRENCY_FORMAT as usd_fmt,
    border_outer as _border_outer,
    set_styled_cell as _set_cell,
)

def generate_commercial_invoice_xlsx(operation: dict, containers: list[dict]) -> bytes:
    """
    Generate a Commercial Invoice (CI) Excel workbook that replicates
    the layout of the reference file 'CI - Ningbo Chendian.xlsx'.
    One sheet per container. Single row per product (no merged product rows).
    """

    wb = Workbook()
    # Remove default sheet — we'll create one per container
    wb.remove(wb.active)

    # =====================================================================
    # Precompute global totals for "Consignment Total" row
    # =====================================================================
    all_items_global = [item for c in containers for item in c.get("items", [])]
    global_qty = sum(i.get("quantity", 0) for i in all_items_global)
    global_nw = sum(i.get("total_net_weight", 0) for i in all_items_global)
    global_gw = sum(i.get("total_gross_weight", 0) for i in all_items_global)
    global_amount = sum(i.get("total_fob", 0) for i in all_items_global)

    total_sheets = len([c for c in containers if c.get("items")])

    # =====================================================================
    # Generate one sheet per container
    # =====================================================================
    sheet_idx = 0
    for container in containers:
        items = container.get("items", [])
        if not items:
            continue
        sheet_idx += 1

        sheet_name = f"CI" if sheet_idx == 1 else f"CI ({sheet_idx})"
        ws = wb.create_sheet(title=sheet_name)

        # Column widths (matching reference)
        col_widths = {
            "A": 0.5, "B": 8, "C": 8, "D": 8.5, "E": 8.5,
            "F": 34, "G": 11.5, "H": 5.5, "I": 9, "J": 8,
            "K": 9.5, "L": 8, "M": 11.5, "N": 11.5, "O": 8.5,
            "P": 8, "Q": 11.5,
        }
        for col_letter, width in col_widths.items():
            ws.column_dimensions[col_letter].width = width

        # Row 1 spacer
        ws.row_dimensions[1].height = 2

        supplier_name = container.get("supplier") or items[0].get("supplier", "") or items[0].get("exporter", "") or "—"

        # =================================================================
        # SECTION 1: SELLER (rows 2-8 left) + PAGES (rows 2-4 right)
        # =================================================================
        ws.merge_cells("B2:G2")
        _set_cell(ws, 2, 2, "Seller", font_bold, align_left)
        ws.merge_cells("J2:Q2")
        _set_cell(ws, 2, 10, "Pages", font_normal, align_right)

        ws.merge_cells("B3:G3")
        _set_cell(ws, 3, 2, f"Name: {supplier_name}", font_bold, align_left)
        ws.merge_cells("J3:Q3")
        _set_cell(ws, 3, 10, f"{sheet_idx} of {total_sheets}", font_normal, align_right)

        ws.merge_cells("B4:G4")
        _set_cell(ws, 4, 2, "Email: —", font_bold, align_left)
        ws.merge_cells("J4:Q4")

        ws.merge_cells("B5:G5")
        _set_cell(ws, 5, 2, "Address: —", font_bold, align_left)
        ws.merge_cells("J5:M5")
        _set_cell(ws, 5, 10, "Invoice Number & Date", font_normal, align_left)
        ws.merge_cells("N5:Q5")
        _set_cell(ws, 5, 14, "Bill of Lading", font_normal, align_left)

        ws.merge_cells("B6:G6")
        _set_cell(ws, 6, 2, "", font_bold, align_left)
        ws.merge_cells("J6:K6")
        invoice_no = operation.get("invoice_number") or operation.get("name", "—")
        _set_cell(ws, 6, 10, invoice_no, font_bold, align_left)
        ws.merge_cells("L6:M6")
        now_dt = datetime.datetime.now()
        _set_cell(ws, 6, 12, now_dt, font_bold, align_right, number_format="DD-MM-YYYY")
        ws.merge_cells("N6:Q6")
        _set_cell(ws, 6, 14, "—", font_bold, align_left)

        ws.merge_cells("B7:G7")
        _set_cell(ws, 7, 2, "Contact: —", font_bold, align_left)
        ws.merge_cells("J7:M7")
        _set_cell(ws, 7, 10, "Reference", font_normal, align_left)
        ws.merge_cells("N7:Q7")
        _set_cell(ws, 7, 14, "Buyer Reference", font_normal, align_left)

        ws.merge_cells("B8:G8")
        _set_cell(ws, 8, 2, "", font_bold, align_left)
        ws.merge_cells("J8:M8")
        _set_cell(ws, 8, 10, container.get("name", "—"), font_bold, align_left)
        ws.merge_cells("N8:Q8")
        _set_cell(ws, 8, 14, "", font_bold, align_left)
        
        # Add internal borders for Invoice Info section
        for c in range(10, 18):
            ws.cell(row=6, column=c).border = Border(bottom=Side(style="thin"))
        for r in range(5, 9):
            cell = ws.cell(row=r, column=13)
            cell.border = Border(bottom=cell.border.bottom, right=Side(style="thin"))
        # Add top border for Invoice Info headers (above row 5) to separate Page numbers from headers
        for c in range(10, 18):
            cell = ws.cell(row=5, column=c)
            cell.border = Border(top=Side(style="thin"), bottom=cell.border.bottom, left=cell.border.left, right=cell.border.right)

        # Logo area placeholder
        ws.merge_cells("H2:I8")

        # =================================================================
        # SECTION 2: CONSIGNEE / BUYER (rows 9-15)
        # =================================================================
        ws.merge_cells("B9:I9")
        _set_cell(ws, 9, 2, "Consignee", font_normal, align_left)
        ws.merge_cells("J9:Q9")
        _set_cell(ws, 9, 10, "Buyer", font_normal, align_left)

        buyer_data = [
            "NOVOON COMERCIO VAREJISTA DE ELETRODOMÉSTICOS LTDA",
            "Tax ID: CNPJ: 55842202/0002-53",
            "Rodovia Deputado Antonio Heil, 1001. Km: 01 Sala: 102",
            "Itaipava, Itajaí, Santa Catarina, Brazil - 88316-000",
            "Tel: +55 71 9132-0839",
            "bruno.pena@animoshop.com.br",
        ]
        for i, line in enumerate(buyer_data):
            row = 10 + i
            _set_cell(ws, row, 2, line, font_bold, align_left)
            _set_cell(ws, row, 10, line, font_bold, align_left)

        # =================================================================
        # SECTION 3: SHIPPING DETAILS (rows 16-23)
        # =================================================================
        shipping_grid = [
            # (label_left, value_left, label_mid_left, value_mid_left, label_mid_right, value_mid_right, label_right, value_right)
            ("Method of Dispatch", "Sea", "Type of Shipment", "FCL", "Country of Origin of Goods", "China", "Country of Final Destination", "Brazil"),
            ("Vessel / Aircraft", "—", "Voyage No", "—", "Terms / Method of Payment", "Swift Transfer", "Lead Time", "45-50 days"),
            ("Port of Loading", "—", "Date of Departure", "—", None, None, "Delivery Date", "—"),
            ("Port of Discharge", "—", "Final Destination", "—", None, None, None, None),
        ]

        for i, row_data in enumerate(shipping_grid):
            label_row = 16 + i * 2
            value_row = label_row + 1

            # Left block B:E
            ws.merge_cells(f"B{label_row}:E{label_row}")
            _set_cell(ws, label_row, 2, row_data[0], font_normal, align_left)
            ws.merge_cells(f"B{value_row}:E{value_row}")
            _set_cell(ws, value_row, 2, row_data[1], font_bold, align_left)

            # Mid-left block F:I
            ws.merge_cells(f"F{label_row}:I{label_row}")
            _set_cell(ws, label_row, 6, row_data[2], font_normal, align_left)
            ws.merge_cells(f"F{value_row}:I{value_row}")
            _set_cell(ws, value_row, 6, row_data[3], font_bold, align_left)

            # Mid-right block J:M
            ws.merge_cells(f"J{label_row}:M{label_row}")
            if row_data[4]:
                _set_cell(ws, label_row, 10, row_data[4], font_normal, align_left)
            ws.merge_cells(f"J{value_row}:M{value_row}")
            if row_data[5]:
                _set_cell(ws, value_row, 10, row_data[5], font_bold, align_left_top)

            # Right block N:Q
            ws.merge_cells(f"N{label_row}:Q{label_row}")
            if row_data[6]:
                _set_cell(ws, label_row, 14, row_data[6], font_normal, align_left)
            ws.merge_cells(f"N{value_row}:Q{value_row}")
            if row_data[7]:
                _set_cell(ws, value_row, 14, row_data[7], font_bold, align_left)
                
        # Add internal vertical borders for Shipping Details section
        for r in range(16, 24):
            for c in [5, 9, 13]:  # Columns E, I, M
                cell = ws.cell(row=r, column=c)
                cell.border = Border(right=Side(style="thin"), bottom=cell.border.bottom, top=cell.border.top, left=cell.border.left)

        # Add internal horizontal borders under value rows in Shipping Details section
        for r in [17, 19, 21]:
            for c in range(2, 18):
                cell = ws.cell(row=r, column=c)
                cell.border = Border(
                    left=cell.border.left,
                    right=cell.border.right,
                    top=cell.border.top,
                    bottom=Side(style="thin")
                )

        # Payment details (rows 20-21 mid-right area was used for payment terms text in reference)
        # We already set "Swift Transfer" above. The reference had multi-line payment info.

        # =================================================================
        # SECTION 4: PRODUCT TABLE HEADERS (row 24)
        # =================================================================
        hdr_row = 24
        headers = [
            ("B", "C", "Product Code"),
            ("D", "F", "Goods Description"),
            ("G", "H", "HS Code"),
            ("I", "J", "Unit Quantity"),
        ]
        for start_col, end_col, label in headers:
            ws.merge_cells(f"{start_col}{hdr_row}:{end_col}{hdr_row}")
            col_idx = ws[f"{start_col}1"].column
            _set_cell(ws, hdr_row, col_idx, label, font_normal, align_center)

        single_headers = [
            ("K", "Type"), ("L", "Unit NW"), ("M", "N.W."),
            ("N", "G.W."), ("O", "Price"),
        ]
        for col_letter, label in single_headers:
            col_idx = ws[f"{col_letter}1"].column
            _set_cell(ws, hdr_row, col_idx, label, font_normal, align_center)

        ws.merge_cells(f"P{hdr_row}:Q{hdr_row}")
        _set_cell(ws, hdr_row, 16, "Amount", font_normal, align_center)

        # =================================================================
        # SECTION 5: PRODUCT DATA ROWS (1 row per item)
        # =================================================================
        data_row = 25
        page_qty = 0
        page_nw = 0.0
        page_gw = 0.0
        page_amount = 0.0

        for item in items:
            qty = item.get("quantity", 0)
            qty_per_ctn = item.get("quantity_per_carton", 1) or 1
            unit_nw_kg = item.get("carton_net_weight", 0) / qty_per_ctn if qty_per_ctn > 0 else 0
            total_nw = item.get("total_net_weight", 0)
            total_gw = item.get("total_gross_weight", 0)
            unit_price = item.get("unit_fob", 0)
            amount = item.get("total_fob", 0)

            product_code = item.get("exporter") or item.get("supplier") or "—"
            voltage = item.get("voltage") or ""
            desc = item.get("product_name", "")
            if voltage:
                desc = f"{desc}\n{voltage}"

            page_qty += qty
            page_nw += total_nw
            page_gw += total_gw
            page_amount += amount

            # Set row height
            ws.row_dimensions[data_row].height = 50

            # Product Code (B:C merged)
            ws.merge_cells(f"B{data_row}:C{data_row}")
            _set_cell(ws, data_row, 2, product_code, font_normal, align_center)
            ws.cell(row=data_row, column=3).border = Border(right=Side(style="thin"))

            # Goods Description (D:F merged)
            ws.merge_cells(f"D{data_row}:F{data_row}")
            _set_cell(ws, data_row, 4, desc, font_normal, align_center_wrap)
            ws.cell(row=data_row, column=6).border = Border(right=Side(style="thin"))

            # HS Code (G:H merged)
            ws.merge_cells(f"G{data_row}:H{data_row}")
            _set_cell(ws, data_row, 7, item.get("ncm_code", ""), font_normal, align_center)
            ws.cell(row=data_row, column=8).border = Border(right=Side(style="thin"))

            # Unit Quantity (I:J merged)
            ws.merge_cells(f"I{data_row}:J{data_row}")
            _set_cell(ws, data_row, 9, qty, font_normal, align_center)
            ws.cell(row=data_row, column=10).border = Border(right=Side(style="thin"))

            # Type
            _set_cell(ws, data_row, 11, "pcs", font_normal, align_center)
            ws.cell(row=data_row, column=11).border = Border(right=Side(style="thin"))

            # Unit NW (kg)
            _set_cell(ws, data_row, 12, unit_nw_kg, font_normal, align_center, kg_unit_fmt)
            ws.cell(row=data_row, column=12).border = Border(right=Side(style="thin"))

            # N.W. (kg)
            _set_cell(ws, data_row, 13, total_nw, font_normal, align_center, kg_total_fmt)
            ws.cell(row=data_row, column=13).border = Border(right=Side(style="thin"))

            # G.W. (kg)
            _set_cell(ws, data_row, 14, total_gw, font_normal, align_center, kg_total_fmt)
            ws.cell(row=data_row, column=14).border = Border(right=Side(style="thin"))

            # Price (USD)
            _set_cell(ws, data_row, 15, unit_price, font_normal, align_center, usd_fmt)
            ws.cell(row=data_row, column=15).border = Border(right=Side(style="thin"))

            # Amount (P:Q merged)
            ws.merge_cells(f"P{data_row}:Q{data_row}")
            _set_cell(ws, data_row, 16, amount, font_normal, align_center, usd_fmt)

            data_row += 1

        # =================================================================
        # SECTION 6: TOTALS
        # =================================================================
        # Total This Page
        total_row = data_row
        _set_cell(ws, total_row, 4, "Total This Page", font_normal, align_left)
        ws.merge_cells(f"I{total_row}:J{total_row}")
        _set_cell(ws, total_row, 9, page_qty, font_normal, align_center)
        _set_cell(ws, total_row, 13, page_nw, font_normal, align_center, kg_total_fmt)
        _set_cell(ws, total_row, 14, page_gw, font_normal, align_center, kg_total_fmt)
        ws.merge_cells(f"P{total_row}:Q{total_row}")
        _set_cell(ws, total_row, 16, page_amount, font_normal, align_center, usd_fmt)

        # Consignment Total
        cons_row = total_row + 1
        _set_cell(ws, cons_row, 4, "Consignment Total", font_normal, align_left)
        ws.merge_cells(f"I{cons_row}:J{cons_row}")
        _set_cell(ws, cons_row, 9, global_qty, font_normal, align_center)
        _set_cell(ws, cons_row, 13, global_nw, font_normal, align_center, kg_total_fmt)
        _set_cell(ws, cons_row, 14, global_gw, font_normal, align_center, kg_total_fmt)
        ws.merge_cells(f"P{cons_row}:Q{cons_row}")
        _set_cell(ws, cons_row, 16, global_amount, font_normal, align_center, usd_fmt)
        
        # Add vertical dividers for Totals section to match the grid above
        for r in [total_row, cons_row]:
            for c in [3, 6, 8, 10, 11, 12, 13, 14, 15]:
                cell = ws.cell(row=r, column=c)
                cell.border = Border(right=Side(style="thin"), bottom=cell.border.bottom, top=cell.border.top, left=cell.border.left)

        # =================================================================
        # SECTION 7: MANUFACTURING + TOTAL
        # =================================================================
        mfg_row = cons_row + 1
        ws.merge_cells(f"B{mfg_row}:I{mfg_row}")
        _set_cell(ws, mfg_row, 2, "Manufacturing:", font_normal, align_left)
        ws.merge_cells(f"J{mfg_row}:O{mfg_row}")
        _set_cell(ws, mfg_row, 10, "TOTAL:", font_bold, align_left)
        ws.merge_cells(f"P{mfg_row}:Q{mfg_row}")
        _set_cell(ws, mfg_row, 16, global_amount, font_normal, align_center, usd_fmt)

        # Manufacturing details
        mfg_detail_start = mfg_row + 1
        mfg_detail_end = mfg_detail_start + 2
        ws.merge_cells(f"B{mfg_detail_start}:I{mfg_detail_end}")
        _set_cell(ws, mfg_detail_start, 2,
                  f"Name: {supplier_name}\nEmail: —\nAddress: —",
                  font_bold, align_left_top)

        # SAY DOLLARS line
        ws.merge_cells(f"J{mfg_detail_start}:Q{mfg_detail_start + 1}")
        _set_cell(ws, mfg_detail_start, 10,
                  f"SAY US DOLLARS {global_amount:,.2f} ONLY",
                  font_bold, align_left_top)

        # Incoterms + Currency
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
        _set_cell(ws, bank_hdr_row, 10, "FOB", font_bold, align_left)
        ws.merge_cells(f"P{bank_hdr_row}:Q{bank_hdr_row}")
        _set_cell(ws, bank_hdr_row, 16, "USD", font_bold, align_left)

        # Bank details text block
        bank_start = bank_hdr_row + 1
        bank_end = bank_start + 5
        ws.merge_cells(f"B{bank_start}:I{bank_end}")
        _set_cell(ws, bank_start, 2,
                  "Beneficiary Name: —\nBeneficiary Address: —\nBeneficiary Account Number: —\nSwift Code: —\nBeneficiary Bank: —\nBeneficiary Bank Address: —",
                  Font(name="Calibri", size=11, bold=True), align_left_top)

        # Signatory info
        _set_cell(ws, bank_start, 10, "Signatory Company", font_normal, align_left)
        ws.merge_cells(f"J{bank_start}:Q{bank_start}")

        sig_name_row = bank_start + 1
        ws.merge_cells(f"J{sig_name_row}:Q{sig_name_row}")
        _set_cell(ws, sig_name_row, 10, supplier_name, font_bold, align_left)

        sig_label_row = sig_name_row + 1
        ws.merge_cells(f"J{sig_label_row}:Q{sig_label_row}")
        _set_cell(ws, sig_label_row, 10, "Name of Authorized Signatory", font_normal, align_left)

        sig_value_row = sig_label_row + 1
        ws.merge_cells(f"J{sig_value_row}:Q{sig_value_row}")
        _set_cell(ws, sig_value_row, 10, "—", font_bold, align_left)

        sig_sig_row = sig_value_row + 1
        ws.merge_cells(f"J{sig_sig_row}:Q{sig_sig_row}")
        _set_cell(ws, sig_sig_row, 10, "Signature", font_normal, align_left)

        stamp_row = sig_sig_row + 1
        ws.merge_cells(f"J{stamp_row}:Q{bank_end}")
        _set_cell(ws, stamp_row, 10, "YOUR SIGNATURE AND COMPANY STAMP HERE", font_bold, align_center)

        # Add internal vertical divider between Manufacturing/Bank Details (left) and Signatory/Totals (right)
        for r in range(mfg_row, bank_end + 1):
            cell = ws.cell(row=r, column=9)  # Column I
            cell.border = Border(
                right=Side(style="thin"),
                left=cell.border.left,
                top=cell.border.top,
                bottom=cell.border.bottom
            )

        # Add internal horizontal dividers for Manufacturing + Bank Details + Signatory section
        # 1. Under Manufacturing row (mfg_row) - columns 10 to 17 (J to Q)
        for c in range(10, 18):
            cell = ws.cell(row=mfg_row, column=c)
            cell.border = Border(
                left=cell.border.left,
                right=cell.border.right,
                top=cell.border.top,
                bottom=Side(style="thin")
            )

        # Explicitly remove bottom border for Manufacturing header columns 2 to 9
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

        # 2. Under Incoterms row (inco_row) - columns 2 to 17 (B to Q)
        for c in range(2, 18):
            cell = ws.cell(row=inco_row, column=c)
            cell.border = Border(
                left=Side(style="thin") if c in [2, 10, 16] else None,
                right=Side(style="thin") if c in [9, 15, 17] else None,
                top=cell.border.top,
                bottom=Side(style="thin")
            )

        # 3. Under Bank Details header row (bank_hdr_row) - columns 2 to 17 (B to Q)
        for c in range(2, 18):
            cell = ws.cell(row=bank_hdr_row, column=c)
            cell.border = Border(
                left=Side(style="thin") if c in [2, 10, 16] else None,
                right=Side(style="thin") if c in [9, 15, 17] else None,
                top=cell.border.top,
                bottom=Side(style="thin")
            )

        # 4. Under Signatory rows (sig_name_row, sig_value_row, sig_sig_row) - columns 10 to 17 (J to Q)
        for r in [sig_name_row, sig_value_row, sig_sig_row]:
            for c in range(10, 18):
                cell = ws.cell(row=r, column=c)
                cell.border = Border(
                    left=Side(style="thin") if c == 10 else None,
                    right=Side(style="thin") if c == 17 else None,
                    top=cell.border.top,
                    bottom=Side(style="thin")
                )

        # Draw box around seller top
        _border_outer(ws, 2, 8, 2, 7)
        # Draw box around logo top
        _border_outer(ws, 2, 8, 8, 9)
        # Draw box around pages/invoice info top right
        _border_outer(ws, 2, 8, 10, 17)
        # Draw box around consignee/buyer
        _border_outer(ws, 9, 15, 2, 9)
        _border_outer(ws, 9, 15, 10, 17)
        # Draw box around shipping details
        _border_outer(ws, 16, 23, 2, 17)
        # Draw box around product table headers
        _border_outer(ws, 24, 24, 2, 17)
        # Draw box around product data
        if data_row > 25:
            _border_outer(ws, 25, data_row - 1, 2, 17)
        # Draw box around totals
        _border_outer(ws, total_row, cons_row, 2, 17)
        # Draw box around manufacturing/bank/signatory bottom
        _border_outer(ws, mfg_row, bank_end, 2, 17)

    # If no sheets were created, add a placeholder
    if not wb.sheetnames:
        ws = wb.create_sheet("CI")
        ws["B2"] = "Nenhum contêiner com itens encontrado."

    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()


