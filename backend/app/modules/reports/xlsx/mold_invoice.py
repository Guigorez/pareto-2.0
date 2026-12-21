from app.modules.reports.xlsx.common import (
    io,
    os,
    datetime,
    OneCellAnchor,
    AnchorMarker,
    XDRPositiveSize2D,
    pixels_to_EMU,
    PILImage,
    CellRichText,
    TextBlock,
    InlineFont,
    Color,
)

def generate_mold_invoice_xlsx(operation: dict, containers: list[dict], overrides: dict | None = None) -> bytes:
    """Generate official Mold Proforma Invoice Excel workbook matching the factory standard."""
    import openpyxl
    from openpyxl.styles import Font, Alignment, Border, Side
    from openpyxl.drawing.image import Image as XlsxImage

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "PROFORMA INVOICE"
    ws.views.sheetView[0].showGridLines = True

    # Page setup
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.orientation = ws.ORIENTATION_PORTRAIT
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0

    thin = Side(border_style="thin", color="000000")
    border_all = Border(left=thin, right=thin, top=thin, bottom=thin)

    def style_range(ws_obj, cell_range, border=border_all):
        for row in ws_obj[cell_range]:
            for cell in row:
                if border:
                    cell.border = border

    def format_en_full_date(d_val) -> str:
        if not d_val or d_val == "—":
            return ""
        d_str = str(d_val).split("T")[0].strip()
        try:
            parts = d_str.split("-")
            if len(parts) == 3:
                year, month, day = int(parts[0]), int(parts[1]), int(parts[2])
                months = ["January", "February", "March", "April", "May", "June",
                          "July", "August", "September", "October", "November", "December"]
                m_name = months[month - 1]
                return f"{day:02d} {m_name} {year}"
        except Exception:
            pass
        return d_str

    from app.modules.reports.xlsx.styles import amount_to_words_usd

    def mold_amount_to_words_usd(amount: float) -> str:
        return amount_to_words_usd(amount, include_zero_cents=True)

    ov = overrides or {}
    factory_data = {}
    if operation.get("mold_factory_data"):
        factory_data = operation.get("mold_factory_data")
    elif containers:
        factory_data = containers[0].get("mold_factory_data") or containers[0].get("factory_data") or {}

    # Column dimensions
    col_widths = {"A": 3, "B": 14, "C": 18, "D": 38, "E": 14, "F": 12, "G": 16, "H": 16}
    for col, w in col_widths.items():
        ws.column_dimensions[col].width = w

    # Row 1: Title
    ws.merge_cells("B1:H1")
    ws["B1"] = "PROFORMA INVOICE"
    ws["B1"].font = Font(name="Calibri", size=16, bold=True, color="000000")
    ws["B1"].alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 28

    # Extract Meta & Dates
    inv_no = ov.get("invoice_number") or operation.get("invoice_number") or ""
    raw_issue = ov.get("issue_date") or datetime.now().strftime("%Y-%m-%d")
    issue_dt = format_en_full_date(raw_issue)
    due_dt = format_en_full_date(ov.get("due_date") or "")
    buyer_ref = ov.get("buyer_reference") or ""

    # Top Box: B2:D6 (Seller)
    seller_name = ov.get("seller", {}).get("name") or ov.get("shipper", {}).get("name") or factory_data.get("seller_name") or factory_data.get("name") or "—"
    seller_address = ov.get("seller", {}).get("address") or ov.get("shipper", {}).get("address") or factory_data.get("seller_address") or ""
    seller_phone = ov.get("seller", {}).get("phone") or ov.get("shipper", {}).get("contact") or factory_data.get("seller_phone") or ""

    ws.merge_cells("B2:D6")
    ws["B2"] = f"Seller: {seller_name}\nAddres: {seller_address}\nTel/Mobile: {seller_phone}"
    ws["B2"].font = Font(name="Calibri", size=9.5, color="000000")
    ws["B2"].alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)
    style_range(ws, "B2:D6")

    # Logo Box: E2:E6
    ws.merge_cells("E2:E6")
    style_range(ws, "E2:E6")
    assets_dir = os.path.join(os.path.dirname(__file__), "..", "assets")
    custom_logo = (ov.get("logo_url") or factory_data.get("logo_url") or "").strip()
    is_aoja = "aoja" in seller_name.lower() or "aoja" in factory_data.get("name", "").lower() or "aoja" in custom_logo.lower()
    logo_path = None
    if custom_logo and is_aoja:
        logo_path = os.path.join(assets_dir, "aoja_logo.png")
    elif custom_logo:
        candidates = [
            custom_logo,
            os.path.join(assets_dir, os.path.basename(custom_logo)),
            os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../../../frontend/public", custom_logo.lstrip("/\\"))),
        ]
        for c_path in candidates:
            if os.path.exists(c_path):
                logo_path = c_path
                break
    elif is_aoja:
        logo_path = os.path.join(assets_dir, "aoja_logo.png")
    if logo_path and os.path.exists(logo_path):
        try:
            pil_logo = PILImage.open(logo_path)
            orig_w, orig_h = pil_logo.size
            max_w, max_h = 95, 45
            scale = min(max_w / orig_w, max_h / orig_h, 1.0)
            target_w = int(orig_w * scale)
            target_h = int(orig_h * scale)

            col_off = max(0, int((14 * 7.5 - target_w) / 2))
            row_off = max(0, int((90 - target_h) / 2))

            _from = AnchorMarker(
                col=4,  # Column E (0-indexed)
                colOff=pixels_to_EMU(col_off),
                row=1,  # Row 2 (0-indexed)
                rowOff=pixels_to_EMU(row_off)
            )
            size = XDRPositiveSize2D(pixels_to_EMU(target_w), pixels_to_EMU(target_h))
            img = XlsxImage(logo_path)
            img.width = target_w
            img.height = target_h
            img.anchor = OneCellAnchor(_from=_from, ext=size)
            ws.add_image(img)
        except Exception:
            pass

    # Meta Grid: F2:H6
    ws.merge_cells("F2:H2")
    ws["F2"] = "Page\n1 of 1"
    ws["F2"].font = Font(name="Calibri", size=8.5, color="000000")
    ws["F2"].alignment = Alignment(horizontal="right", vertical="top", wrap_text=True)
    style_range(ws, "F2:H2")

    ws.merge_cells("F3:G3")
    ws["F3"] = "Invoice Number"
    ws["F3"].font = Font(name="Calibri", size=9, color="000000")
    ws["F3"].alignment = Alignment(horizontal="left", vertical="center")
    style_range(ws, "F3:G3")
    ws["H3"] = "Issue Date"
    ws["H3"].font = Font(name="Calibri", size=9, color="000000")
    ws["H3"].alignment = Alignment(horizontal="left", vertical="center")
    ws["H3"].border = border_all

    ws.merge_cells("F4:G4")
    ws["F4"] = inv_no
    ws["F4"].font = Font(name="Calibri", size=9.5, bold=True, color="000000")
    ws["F4"].alignment = Alignment(horizontal="left", vertical="center")
    style_range(ws, "F4:G4")
    ws["H4"] = issue_dt
    ws["H4"].font = Font(name="Calibri", size=9.5, bold=True, color="000000")
    ws["H4"].alignment = Alignment(horizontal="left", vertical="center")
    ws["H4"].border = border_all

    ws.merge_cells("F5:G5")
    ws["F5"] = "Buyer Reference"
    ws["F5"].font = Font(name="Calibri", size=9, color="000000")
    ws["F5"].alignment = Alignment(horizontal="left", vertical="center")
    style_range(ws, "F5:G5")
    ws["H5"] = "Due Date"
    ws["H5"].font = Font(name="Calibri", size=9, color="000000")
    ws["H5"].alignment = Alignment(horizontal="left", vertical="center")
    ws["H5"].border = border_all

    ws.merge_cells("F6:G6")
    ws["F6"] = buyer_ref
    ws["F6"].font = Font(name="Calibri", size=9.5, color="000000")
    ws["F6"].alignment = Alignment(horizontal="left", vertical="center")
    style_range(ws, "F6:G6")
    ws["H6"] = due_dt
    ws["H6"].font = Font(name="Calibri", size=9.5, color="000000")
    ws["H6"].alignment = Alignment(horizontal="left", vertical="center")
    ws["H6"].border = border_all

    # Buyer Data (B7:E11)
    buyer_ov = ov.get("buyer") or {}
    buyer_comp = buyer_ov.get("company_name") or "NOVOON COMERCIO VAREJISTA DE ELETRODOMÉSTICOS LTDA"
    buyer_tax = buyer_ov.get("tax_id") or "55842202/0001-72"
    buyer_add1 = buyer_ov.get("address_line1") or "Rodovia Deputado Antonio Heil, 1001. Km: 01 ARMZ: G3 Sala: 91"
    buyer_add2 = buyer_ov.get("address_line2") or "Itajaí / SC"
    buyer_phone = buyer_ov.get("phone") or "+55 71 9132-0839"
    buyer_email = buyer_ov.get("email") or "bruno.pena@animoshop.com.br"

    full_address = f"{buyer_add1} {buyer_add2}".strip() if buyer_add2 else buyer_add1
    contact_phone = buyer_phone if "Bruno" in buyer_phone else f"Bruno Pena {buyer_phone}".strip()
    contact_email = f"/{buyer_email}" if buyer_email else ""
    contact_line = f"Tel: {contact_phone}{contact_email}"

    ws.merge_cells("B7:E11")
    t1 = TextBlock(InlineFont(rFont="Tahoma", sz=8.0, u="single"), "Buyer\n")
    t2 = TextBlock(InlineFont(rFont="Trebuchet MS", sz=8.0, b=True, u="single"), f"{buyer_comp} Tax ID: CNPJ: {buyer_tax}\n")
    t3 = TextBlock(InlineFont(rFont="Trebuchet MS", sz=8.0, b=True, u="single"), f"{full_address}\n")
    t4 = TextBlock(InlineFont(rFont="Tahoma", sz=8.0, u="single", color=Color(rgb="FF0562C1")), contact_line)

    ws["B7"] = CellRichText([t1, t2, t3, t4])
    ws["B7"].alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)
    if buyer_email:
        ws["B7"].hyperlink = f"mailto:{buyer_email}"
    style_range(ws, "B7:E11")

    # Build mold items
    mold_items = ov.get("mold_items")
    if not mold_items:
        # Group unique items from containers
        container_items = [it for c in containers for it in c.get("items", [])]
        raw_list = container_items or operation.get("items", [])
        grouped = {}
        for it in raw_list:
            p_code = it.get("product_code") or ""
            p_name = it.get("product_name") or it.get("description") or ""
            lower = p_name.lower()
            if not p_code or p_code == "—":
                if "3l" in lower or "2.5l" in lower or "ra311" in lower:
                    p_code = "RA311M"
                elif "8l" in lower or "ra862" in lower or "ra861" in lower:
                    p_code = "RA862D"
                elif "12l" in lower or "rc008" in lower:
                    p_code = "RC008"
                else:
                    p_code = p_name

            if p_code not in grouped:
                if "12" in lower or p_code == "RC008":
                    desc = "High Quality Steel 12l air fryer Injection Mold"
                elif "8" in lower or "4" in lower or p_code == "RA862D":
                    desc = "High Quality Steel 4,5l air fryer Injection Mold"
                elif "3" in lower or "2" in lower or p_code == "RA311M":
                    desc = "High Quality Steel 2l air fryer Injection Mold"
                else:
                    desc = f"High Quality Steel {p_name} Injection Mold"

                grouped[p_code] = {
                    "product_code": "",
                    "description": desc,
                    "quantity": 1,
                    "unit_type": "mold",
                    "fob_total": 0.0,
                }
            unit_fob = it.get("unit_fob") or 0.0
            qty = it.get("quantity") or 0
            grouped[p_code]["fob_total"] += unit_fob * qty

        mold_items = []
        for code, g in grouped.items():
            price = round(g["fob_total"] * 0.70, 2) if g["fob_total"] > 0 else 10271.0
            mold_items.append({
                "product_code": g["product_code"],
                "description": g["description"],
                "quantity": g["quantity"],
                "unit_type": g["unit_type"],
                "price": price,
                "amount": round(g["quantity"] * price, 2),
            })

    if not mold_items:
        mold_items = [
            {"product_code": "", "description": "High Quality Steel 2l air fryer Injection Mold", "quantity": 1, "unit_type": "mold", "price": 10271.0, "amount": 10271.0},
            {"product_code": "", "description": "High Quality Steel 4,5l air fryer Injection Mold", "quantity": 1, "unit_type": "mold", "price": 10271.0, "amount": 10271.0},
            {"product_code": "", "description": "High Quality Steel 12l air fryer Injection Mold", "quantity": 1, "unit_type": "mold", "price": 10271.0, "amount": 10271.0},
        ]

    total_amount = round(sum(it.get("amount", 0.0) for it in mold_items), 2)

    # Payment Terms Box (F7:H11)
    if ov.get("custom_payment_text") or ov.get("shipping", {}).get("payment_text"):
        pay_text = ov.get("custom_payment_text") or ov.get("shipping", {}).get("payment_text")
    else:
        contract_val = float(ov.get("contract_value") or 0.0)
        contract_no = ov.get("contract_number") or inv_no
        installment_label = ov.get("installment_label") or "SECOND INSTALLMENT"
        if contract_val > 0:
            balance_after = max(0.0, round(contract_val - total_amount, 2))
            pay_text = (
                f"SWIFT TRANSFER\n"
                f"{installment_label} IN THE VALUE OF USD  $ {total_amount:,.2f}\n"
                f"FOR THE PAYMENT OF CONTRACT NO. {contract_no}            CONTRACT VALUE: USD {contract_val:,.2f}\n"
                f"BALANCE AFTER PAYMENT: USD  {balance_after:,.2f}"
            )
        else:
            pay_text = (
                f"SWIFT TRANSFER\n"
                f"{installment_label} IN THE VALUE OF USD  $ {total_amount:,.2f}\n"
                f"FOR THE PAYMENT OF CONTRACT NO. {contract_no}"
            )

    ws.merge_cells("F7:H11")
    ws["F7"] = f"Terms / Method of Payment\n{pay_text}"
    ws["F7"].font = Font(name="Calibri", size=9.5, color="000000")
    ws["F7"].alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)
    style_range(ws, "F7:H11")

    # Row 12: Headers
    headers = [
        ("B12", "Product Code"),
        ("C12", "Reference Photos"),
        ("D12", "Goods Description"),
        ("E12", "Unit Quantity"),
        ("F12", "Unit Type"),
        ("G12", "Price"),
        ("H12", "Amount"),
    ]
    for pos, val in headers:
        ws[pos] = val
        ws[pos].font = Font(name="Calibri", size=9.5, color="000000")
        ws[pos].alignment = Alignment(horizontal="center", vertical="center")
        ws[pos].border = border_all
    ws.row_dimensions[12].height = 22

    # Mold Photo Path
    mold_photo_path = os.path.join(assets_dir, "mold_tool_photo.png")

    current_row = 13
    for it in mold_items:
        ws.row_dimensions[current_row].height = 55
        ws[f"B{current_row}"] = it.get("product_code") or ""
        ws[f"B{current_row}"].font = Font(name="Calibri", size=9.5, color="000000")
        ws[f"B{current_row}"].alignment = Alignment(horizontal="center", vertical="center")
        ws[f"B{current_row}"].border = border_all

        ws[f"C{current_row}"] = ""
        ws[f"C{current_row}"].border = border_all
        if os.path.exists(mold_photo_path):
            try:
                pil_mold = PILImage.open(mold_photo_path)
                orig_w, orig_h = pil_mold.size
                max_w, max_h = 75, 48
                scale = min(max_w / orig_w, max_h / orig_h, 1.0)
                target_w = int(orig_w * scale)
                target_h = int(orig_h * scale)

                cell_w_px = int(18 * 7.5)
                cell_h_px = int(55 * 1.33)

                col_off = max(0, (cell_w_px - target_w) // 2)
                row_off = max(0, (cell_h_px - target_h) // 2)

                _from = AnchorMarker(
                    col=2,  # Column C (0-indexed)
                    colOff=pixels_to_EMU(col_off),
                    row=current_row - 1,  # 0-indexed row
                    rowOff=pixels_to_EMU(row_off)
                )
                size = XDRPositiveSize2D(pixels_to_EMU(target_w), pixels_to_EMU(target_h))
                pimg = XlsxImage(mold_photo_path)
                pimg.width = target_w
                pimg.height = target_h
                pimg.anchor = OneCellAnchor(_from=_from, ext=size)
                ws.add_image(pimg)
            except Exception:
                pass

        ws[f"D{current_row}"] = it.get("description") or ""
        ws[f"D{current_row}"].font = Font(name="Calibri", size=9.5, color="000000")
        ws[f"D{current_row}"].alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        ws[f"D{current_row}"].border = border_all

        ws[f"E{current_row}"] = it.get("quantity", 1)
        ws[f"E{current_row}"].font = Font(name="Calibri", size=9.5, color="000000")
        ws[f"E{current_row}"].alignment = Alignment(horizontal="center", vertical="center")
        ws[f"E{current_row}"].border = border_all

        ws[f"F{current_row}"] = it.get("unit_type") or "mold"
        ws[f"F{current_row}"].font = Font(name="Calibri", size=9.5, color="000000")
        ws[f"F{current_row}"].alignment = Alignment(horizontal="center", vertical="center")
        ws[f"F{current_row}"].border = border_all

        price_val = float(it.get("price") or 0.0)
        ws[f"G{current_row}"] = price_val
        ws[f"G{current_row}"].font = Font(name="Calibri", size=9.5, color="000000")
        ws[f"G{current_row}"].alignment = Alignment(horizontal="right", vertical="center")
        ws[f"G{current_row}"].number_format = "$ #,##0.00"
        ws[f"G{current_row}"].border = border_all

        amt_val = float(it.get("amount") or (price_val * it.get("quantity", 1)))
        ws[f"H{current_row}"] = amt_val
        ws[f"H{current_row}"].font = Font(name="Calibri", size=9.5, color="000000")
        ws[f"H{current_row}"].alignment = Alignment(horizontal="right", vertical="center")
        ws[f"H{current_row}"].number_format = "$ #,##0.00"
        ws[f"H{current_row}"].border = border_all
        current_row += 1

    # Filler rows (3 empty rows)
    for _ in range(3):
        ws.row_dimensions[current_row].height = 24
        for c in ["B", "C", "D", "E", "F", "G"]:
            ws[f"{c}{current_row}"] = ""
            ws[f"{c}{current_row}"].border = border_all
        ws[f"H{current_row}"] = 0
        ws[f"H{current_row}"].font = Font(name="Calibri", size=9.5, color="000000")
        ws[f"H{current_row}"].alignment = Alignment(horizontal="right", vertical="center")
        ws[f"H{current_row}"].number_format = "$   -"
        ws[f"H{current_row}"].border = border_all
        current_row += 1

    # Total This Page
    ws.merge_cells(f"B{current_row}:G{current_row}")
    ws[f"B{current_row}"] = "Total This Page"
    ws[f"B{current_row}"].font = Font(name="Tahoma", size=8.0, color="000000")
    ws[f"B{current_row}"].alignment = Alignment(horizontal="left", vertical="center")
    style_range(ws, f"B{current_row}:G{current_row}")
    ws[f"H{current_row}"] = total_amount
    ws[f"H{current_row}"].font = Font(name="Tahoma", size=8.0, bold=False, color="000000")
    ws[f"H{current_row}"].alignment = Alignment(horizontal="right", vertical="center")
    ws[f"H{current_row}"].number_format = "$ #,##0.00"
    ws[f"H{current_row}"].border = border_all
    current_row += 1

    # Consignment Total
    ws.merge_cells(f"B{current_row}:G{current_row}")
    ws[f"B{current_row}"] = "Consignment Total"
    ws[f"B{current_row}"].font = Font(name="Tahoma", size=8.0, color="000000")
    ws[f"B{current_row}"].alignment = Alignment(horizontal="left", vertical="center")
    style_range(ws, f"B{current_row}:G{current_row}")
    ws[f"H{current_row}"] = total_amount
    ws[f"H{current_row}"].font = Font(name="Tahoma", size=8.0, bold=False, color="000000")
    ws[f"H{current_row}"].alignment = Alignment(horizontal="right", vertical="center")
    ws[f"H{current_row}"].number_format = "$ #,##0.00"
    ws[f"H{current_row}"].border = border_all
    current_row += 1

    # Additional Info (Left: 3 rows) & TOTAL / Words / Currency (Right)
    info_start = current_row
    info_end = current_row + 2

    add_info = ov.get("additional_info") or (
        f"THIRD INSTALLMENT : USD  ${total_amount:,.2f}\n"
        f"Payment to be made according to updated banking details as per Amendment No. 3 to Contract {inv_no}{' dated ' + issue_dt if issue_dt else ''}"
    )

    ws.merge_cells(f"B{info_start}:E{info_end}")
    ws[f"B{info_start}"] = f"Additional Info\n{add_info}"
    ws[f"B{info_start}"].font = Font(name="Tahoma", size=8.0, color="000000")
    ws[f"B{info_start}"].alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)
    style_range(ws, f"B{info_start}:E{info_end}")

    # Right side: TOTAL
    ws.merge_cells(f"F{info_start}:G{info_start}")
    ws[f"F{info_start}"] = "TOTAL:"
    ws[f"F{info_start}"].font = Font(name="Trebuchet MS", size=8.0, bold=True, color="000000")
    ws[f"F{info_start}"].alignment = Alignment(horizontal="left", vertical="center")
    style_range(ws, f"F{info_start}:G{info_start}")
    ws[f"H{info_start}"] = total_amount
    ws[f"H{info_start}"].font = Font(name="Trebuchet MS", size=8.0, bold=True, color="000000")
    ws[f"H{info_start}"].alignment = Alignment(horizontal="right", vertical="center")
    ws[f"H{info_start}"].number_format = "$ #,##0.00"
    ws[f"H{info_start}"].border = border_all

    # Words row
    words_text = mold_amount_to_words_usd(total_amount)
    ws.merge_cells(f"F{info_start+1}:H{info_start+1}")
    ws[f"F{info_start+1}"] = words_text
    ws[f"F{info_start+1}"].font = Font(name="Trebuchet MS", size=8.0, bold=True, color="000000")
    ws[f"F{info_start+1}"].alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
    style_range(ws, f"F{info_start+1}:H{info_start+1}")

    # Currency row
    curr_val = ov.get("currency") or "USD"
    ws.merge_cells(f"F{info_start+2}:H{info_start+2}")
    t_c1 = TextBlock(InlineFont(rFont="Tahoma", sz=8.0), "Currency\n")
    t_c2 = TextBlock(InlineFont(rFont="Trebuchet MS", sz=8.0, b=True), curr_val)
    ws[f"F{info_start+2}"] = CellRichText([t_c1, t_c2])
    ws[f"F{info_start+2}"].alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)
    style_range(ws, f"F{info_start+2}:H{info_start+2}")

    # Bank Details (Left: 7 rows) & Signatory (Right)
    bank_start = info_end + 1
    bank_end = bank_start + 6

    bank_ov = ov.get("bank") or {}
    ben_name = bank_ov.get("beneficiary_name") or factory_data.get("beneficiary_name") or seller_name or ""
    ben_acc = bank_ov.get("beneficiary_account_number") or bank_ov.get("beneficiary_account") or factory_data.get("beneficiary_account") or ""
    ben_add = bank_ov.get("beneficiary_address") or factory_data.get("beneficiary_address") or seller_address or ""
    swift = bank_ov.get("swift_code") or factory_data.get("swift_code") or ""
    ben_bank = bank_ov.get("beneficiary_bank") or factory_data.get("beneficiary_bank") or ""
    ben_bank_add = bank_ov.get("beneficiary_bank_address") or factory_data.get("beneficiary_bank_address") or ""
    bank_code = bank_ov.get("bank_code") or factory_data.get("bank_code") or ""
    branch_code = bank_ov.get("branch_code") or factory_data.get("branch_code") or ""

    bank_lines = [
        "Bank Details",
        f"Beneficiar Name : {ben_name}" if ben_name else "Beneficiar Name : —",
        f"Beneficiary Account No.: {ben_acc}" if ben_acc else "Beneficiary Account No.: —",
        f"Beneficiary Address: {ben_add}" if ben_add else "Beneficiary Address: —",
        f"Swift Code: {swift}" if swift else "Swift Code: —",
        f"Beneficiary Bank: {ben_bank}" if ben_bank else "Beneficiary Bank: —",
        f"Beneficiary Bank's Address: {ben_bank_add}{' Bank Code: ' + bank_code if bank_code else ''}",
        f"Branch Code: {branch_code}" if branch_code else "Branch Code: —",
    ]

    ws.merge_cells(f"B{bank_start}:E{bank_end}")
    t_b1 = TextBlock(InlineFont(rFont="Tahoma", sz=8.0), "Bank Details\n")
    t_b2 = TextBlock(InlineFont(rFont="Calibri", sz=8.5, b=True), "\n".join(bank_lines[1:]))
    ws[f"B{bank_start}"] = CellRichText([t_b1, t_b2])
    ws[f"B{bank_start}"].alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)
    style_range(ws, f"B{bank_start}:E{bank_end}")

    # Signatory details
    sig_ov = ov.get("signatory") or {}
    sig_comp = sig_ov.get("signatory_company") or factory_data.get("signatory_company") or seller_name or ""
    sig_1 = sig_ov.get("authorized_signatory") or factory_data.get("authorized_signatory") or ""
    sig_2 = sig_ov.get("authorized_signatory_2") or factory_data.get("authorized_signatory_2") or ""
    sig_line = f"{sig_1}                                                 {sig_2}".strip() if (sig_1 and sig_2) else (sig_1 or sig_2 or "")

    ws.merge_cells(f"F{bank_start}:H{bank_start}")
    t_s1 = TextBlock(InlineFont(rFont="Tahoma", sz=8.0), "Signatory Company\n")
    t_s2 = TextBlock(InlineFont(rFont="Trebuchet MS", sz=8.0, b=True), sig_comp)
    ws[f"F{bank_start}"] = CellRichText([t_s1, t_s2])
    ws[f"F{bank_start}"].alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)
    style_range(ws, f"F{bank_start}:H{bank_start}")

    ws.merge_cells(f"F{bank_start+1}:H{bank_start+1}")
    t_n1 = TextBlock(InlineFont(rFont="Tahoma", sz=8.0), "Name of Authorized Signatory\n")
    t_n2 = TextBlock(InlineFont(rFont="Trebuchet MS", sz=8.0, b=True), sig_line)
    ws[f"F{bank_start+1}"] = CellRichText([t_n1, t_n2])
    ws[f"F{bank_start+1}"].alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)
    style_range(ws, f"F{bank_start+1}:H{bank_start+1}")

    ws.merge_cells(f"F{bank_start+2}:H{bank_end}")
    ws[f"F{bank_start+2}"] = "Signature\n"
    ws[f"F{bank_start+2}"].font = Font(name="Tahoma", size=8.0, color="000000")
    ws[f"F{bank_start+2}"].alignment = Alignment(horizontal="left", vertical="top")
    style_range(ws, f"F{bank_start+2}:H{bank_end}")

    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()


