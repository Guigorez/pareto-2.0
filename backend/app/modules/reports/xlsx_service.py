import io
import urllib.request
from datetime import datetime
from openpyxl import Workbook
from openpyxl.drawing.image import Image as OpenpyxlImage
from PIL import Image as PILImage
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side

# Colors matching the Pareto design system
PRIMARY_COLOR = "1E293B" # slate-800
ACCENT_COLOR = "10B981"  # emerald-500
HEADER_TEXT_COLOR = "FFFFFF"
ROW_ALT_BG = "F1F5F9"    # slate-100

def _apply_header_style(cell):
    cell.font = Font(bold=True, color=HEADER_TEXT_COLOR, size=10)
    cell.fill = PatternFill(start_color=PRIMARY_COLOR, end_color=PRIMARY_COLOR, fill_type="solid")
    cell.alignment = Alignment(horizontal="center", vertical="center")

def _apply_section_style(cell):
    cell.font = Font(bold=True, color=HEADER_TEXT_COLOR, size=11)
    cell.fill = PatternFill(start_color=ACCENT_COLOR, end_color=ACCENT_COLOR, fill_type="solid")
    cell.alignment = Alignment(horizontal="left", vertical="center")

def _set_column_width(ws):
    for col in ws.columns:
        max_length = 0
        column = col[0].column_letter
        for cell in col:
            try:
                if len(str(cell.value)) > max_length:
                    max_length = len(str(cell.value))
            except:
                pass
        ws.column_dimensions[column].width = min(max_length + 2, 50)

def _create_base_workbook():
    wb = Workbook()
    ws = wb.active
    return wb, ws

def generate_operation_summary_xlsx(operation: dict, containers: list[dict]) -> bytes:
    wb, ws = _create_base_workbook()
    ws.title = "Resumo"

    # Header
    ws.merge_cells("A1:E1")
    cell = ws["A1"]
    cell.value = "RESUMO DE OPERAÇÃO"
    _apply_header_style(cell)
    ws.row_dimensions[1].height = 25

    # Basic Info Section
    ws.append([])
    ws.append(["DADOS DA OPERAÇÃO"])
    _apply_section_style(ws.cell(row=ws.max_row, column=1))
    ws.merge_cells(start_row=ws.max_row, start_column=1, end_row=ws.max_row, end_column=5)

    ws.append(["Nome", operation.get("name", "-")])
    ws.append(["Status", operation.get("status", "-").upper()])
    ws.append(["Câmbio (USD/BRL)", operation.get("exchange_rate", 0)])
    ws.append(["Criado em", str(operation.get("created_at", "-"))[:10]])

    # Premises Section
    ws.append([])
    ws.append(["PREMISSAS DE CUSTO"])
    _apply_section_style(ws.cell(row=ws.max_row, column=1))
    ws.merge_cells(start_row=ws.max_row, start_column=1, end_row=ws.max_row, end_column=5)

    ws.append(["Frete Marítimo (USD)", operation.get("freight_value", 0)])
    ws.append(["Seguro (USD)", operation.get("insurance_value", 0)])
    ws.append(["THC (BRL)", operation.get("thc_value", 0)])
    ws.append(["Siscomex (BRL)", operation.get("siscomex_value", 0)])
    ws.append(["Despachante (BRL)", operation.get("customs_broker_fee", 0)])
    ws.append(["Transporte Nacional (BRL)", operation.get("national_transport_cost", 0)])

    # Containers Table
    ws.append([])
    ws.append(["CONTÊINERES / PEDIDOS"])
    _apply_section_style(ws.cell(row=ws.max_row, column=1))
    ws.merge_cells(start_row=ws.max_row, start_column=1, end_row=ws.max_row, end_column=5)

    headers = ["ID", "Nome", "Fornecedor", "FOB Total (BRL)", "Custo Final (BRL)"]
    ws.append(headers)
    for cell in ws[ws.max_row]:
        _apply_header_style(cell)

    for c in containers:
        ws.append([
            c.get("id", ""),
            c.get("name", ""),
            c.get("supplier", "-"),
            c.get("total_products_value", 0),
            c.get("final_total_cost", 0)
        ])

    # Totals
    total_fob = sum(c.get("total_products_value", 0) for c in containers)
    total_final = sum(c.get("final_total_cost", 0) for c in containers)
    ws.append(["TOTAL", "", "", total_fob, total_final])
    for cell in ws[ws.max_row]:
        cell.font = Font(bold=True)

    _set_column_width(ws)
    
    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()

def generate_commercial_invoice_xlsx(operation: dict, containers: list[dict]) -> bytes:
    """
    Generate a Commercial Invoice (CI) Excel workbook that replicates
    the layout of the reference file 'CI - Ningbo Chendian.xlsx'.
    One sheet per container. Single row per product (no merged product rows).
    """
    from openpyxl.utils import get_column_letter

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
    # Style constants
    # =====================================================================
    thin_border = Border(
        left=Side(style="thin"),
        right=Side(style="thin"),
        top=Side(style="thin"),
        bottom=Side(style="thin"),
    )
    font_normal = Font(name="Calibri", size=11)
    font_bold = Font(name="Calibri", size=11, bold=True)
    font_header_label = Font(name="Calibri", size=11)
    align_left = Alignment(horizontal="left", vertical="center")
    align_left_top = Alignment(horizontal="left", vertical="top", wrap_text=True)
    align_center = Alignment(horizontal="center", vertical="center")
    align_center_wrap = Alignment(horizontal="center", vertical="center", wrap_text=True)
    align_right = Alignment(horizontal="right", vertical="center")

    usd_fmt = '_-[$$-409]* #,##0.00_ ;_-[$$-409]* \\-#,##0.00\\ ;_-[$$-409]* "-"??_ ;_-@_ '
    kg_unit_fmt = '0.000"kg"'
    kg_total_fmt = '#,##0.00"kg"'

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
        # Removed inner borders assignment here
        return cell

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
        cell_consg = _set_cell(ws, 9, 2, "Consignee", font_normal, align_left)
        ws.merge_cells("J9:Q9")
        cell_buyer = _set_cell(ws, 9, 10, "Buyer", font_normal, align_left)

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


def generate_proforma_invoice_xlsx(operation: dict, containers: list[dict]) -> bytes:
    """
    Generate a Proforma Invoice (PI) Excel workbook that replicates
    the layout of the reference file 'PI-Chendian - Novas Air Fryers USD 16,545.60.xlsx'.
    One sheet per container. Single row per product (no merged product rows).
    """
    from openpyxl.utils import get_column_letter
    import datetime

    # Spells out USD amount
    def amount_to_words_usd(amount: float) -> str:
        try:
            dollars = int(amount)
            cents = int(round((amount - dollars) * 100))
            
            def num_to_words(n):
                if n == 0:
                    return "ZERO"
                
                units = ["", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN",
                         "ELEVEN", "TWELVE", "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN", "EIGHTEEN", "NINETEEN"]
                tens = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"]
                
                words = []
                if n >= 1000:
                    t = n // 1000
                    words.append(num_to_words(t) + " THOUSAND")
                    n %= 1000
                    if n > 0:
                        words.append(",")
                
                if n >= 100:
                    h = n // 100
                    words.append(units[h] + " HUNDRED")
                    n %= 100
                
                if n > 0:
                    if n < 20:
                        words.append(units[n])
                    else:
                        t = n // 10
                        u = n % 10
                        if u > 0:
                            words.append(f"{tens[t]}-{units[u]}")
                        else:
                            words.append(tens[t])
                
                return " ".join(w for w in words if w)
            
            dollar_part = num_to_words(dollars)
            cent_part = num_to_words(cents)
            
            res = f"SAY US DOLLARS {dollar_part}"
            if cents > 0:
                res += f" AND CENTS {cent_part}"
            res += " ONLY"
            res = " ".join(res.split()).replace(" ,", ",")
            return res
        except Exception:
            return f"SAY US DOLLARS {amount:,.2f} ONLY"

    def format_br_currency(val):
        s = f"{val:,.2f}"
        s = s.replace(",", "TEMP").replace(".", ",").replace("TEMP", ".")
        return s

    wb = Workbook()
    # Remove default sheet — we'll create one per container
    wb.remove(wb.active)

    # =====================================================================
    # Precompute global totals & Aggregate Containers
    # =====================================================================
    all_items_global = []
    for c in containers:
        all_items_global.extend(c.get("items", []))
        
    global_qty = sum(i.get("quantity", 0) for i in all_items_global)
    global_amount = sum(
        i.get("total_exw", 0) if i.get("total_exw", 0) > 0 else (i.get("quantity", 0) * i.get("unit_exw", 0)) 
        for i in all_items_global
    )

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
    thin_border = Border(
        left=Side(style="thin"),
        right=Side(style="thin"),
        top=Side(style="thin"),
        bottom=Side(style="thin"),
    )
    font_normal = Font(name="Calibri", size=11)
    font_bold = Font(name="Calibri", size=11, bold=True)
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
            # Keep the first container that has factory_data
            if not merged_container.get("factory_data") and container.get("factory_data"):
                merged_container["factory_data"] = container["factory_data"]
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

        # Row 1 spacer
        ws.row_dimensions[1].height = 2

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
        factory_data = container.get("factory_data") or {}

        s_name = factory_data.get("shipper_name") or supplier_name or "—"
        s_add = factory_data.get("shipper_address") or "—"
        s_contact = factory_data.get("shipper_contact") or "—"
        s_mail = factory_data.get("shipper_email") or "—"

        shipper_text = (
            f"Shipper: {s_name}\n"
            f"ADD: {s_add}\n"
            f"Contact: {s_contact}\n"
            f"Mail: {s_mail}"
        )
        _set_cell(ws, 2, 2, shipper_text, font_bold, align_left_top)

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
        invoice_no = operation.get("invoice_number") or operation.get("name", "—")
        _set_cell(ws, 6, 10, invoice_no, font_bold, align_left)
        
        # Calculate Issue Date + Due Date (Issue + 90 days)
        now_dt = datetime.datetime.now()
        issue_date_val = now_dt
        due_date_val = now_dt + datetime.timedelta(days=90)

        ws.merge_cells("N6:Q6")
        _set_cell(ws, 6, 14, issue_date_val, font_bold, align_left, number_format="DD-MM-YYYY")

        ws.merge_cells("J7:M7")
        _set_cell(ws, 7, 10, "Buyer Reference", font_normal, align_left)
        ws.merge_cells("N7:Q7")
        _set_cell(ws, 7, 14, "Due Date", font_normal, align_left)

        ws.merge_cells("J8:M8")
        _set_cell(ws, 8, 10, container.get("name", "—"), font_bold, align_left)
        ws.merge_cells("N8:Q8")
        _set_cell(ws, 8, 14, due_date_val, font_bold, align_left, number_format="DD-MM-YYYY")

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
        # SECTION 3: SHIPPING DETAILS (rows 16-19)
        # =================================================================
        pct_primeiro = float(operation.get("financeiro_pct_primeiro") or 0)
        pct_segundo = float(operation.get("financeiro_pct_segundo") or 0)
        
        if pct_primeiro == 0 and pct_segundo == 0:
            pct_primeiro = 100.0

        val_primeiro = global_amount * (pct_primeiro / 100.0)
        val_segundo = global_amount * (pct_segundo / 100.0)

        val_primeiro_str = format_br_currency(val_primeiro)
        val_segundo_str = format_br_currency(val_segundo)
        
        if pct_segundo > 0:
            payment_text = f"Swift Transfer\n{pct_primeiro:g}% DEPOSIT (USD {val_primeiro_str}), {pct_segundo:g}% (USD {val_segundo_str}) BEFORE DELIVERY"
        else:
            payment_text = f"Swift Transfer\n{pct_primeiro:g}% DEPOSIT (USD {val_primeiro_str})"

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
        _set_cell(ws, 17, 2, "Sea", font_bold, align_left)
        ws.merge_cells("F17:I17")
        _set_cell(ws, 17, 6, "FCL", font_bold, align_left)
        ws.merge_cells("J17:M19")
        _set_cell(ws, 17, 10, payment_text, font_bold, align_left_top)
        ws.merge_cells("N17:Q17")
        _set_cell(ws, 17, 14, "45-50 days", font_bold, align_left)

        # Row 18 labels
        ws.merge_cells("B18:E18")
        _set_cell(ws, 18, 2, "Port of Loading", font_normal, align_left)
        ws.merge_cells("F18:I18")
        _set_cell(ws, 18, 6, "Port of Discharge", font_normal, align_left)
        ws.merge_cells("N18:Q18")
        _set_cell(ws, 18, 14, "Delivery Date", font_normal, align_left)

        # Row 19 values
        ws.merge_cells("B19:E19")
        port_of_loading = factory_data.get("port_of_loading") or ""
        _set_cell(ws, 19, 2, port_of_loading, font_bold, align_left)
        ws.merge_cells("F19:I19")
        _set_cell(ws, 19, 6, "Navegantes", font_bold, align_left)
        ws.merge_cells("N19:Q19")
        _set_cell(ws, 19, 14, "—", font_bold, align_left)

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
        _set_cell(ws, hdr_row, 10, "Unit Quantity", font_normal, align_center)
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

        aggregated_rows = {}
        for item in items:
            variants = item.get("variants", [])
            unit_exw = item.get("unit_exw", 0)
            item_code = item.get("product_code") or ""
            photo_url = item.get("photo_url") or ""
            
            if variants and len(variants) > 0:
                for v in variants:
                    v_qty = v.get("quantity", 0)
                    if v_qty <= 0: continue
                    key = (item.get("product_name", ""), v.get("voltage", ""), unit_exw)
                    if key not in aggregated_rows:
                        aggregated_rows[key] = {
                            "qty": 0,
                            "unit_price": unit_exw,
                            "amount": 0.0,
                            "voltage": v.get("voltage", ""),
                            "desc_base": item.get("product_name", "") + (f"\n{item.get('description', '')}" if item.get("is_spare_part") and item.get("description") else ""),
                            "product_code": item_code or "—",
                            "photo_url": photo_url
                        }
                    elif item_code and aggregated_rows[key]["product_code"] == "—":
                        aggregated_rows[key]["product_code"] = item_code
                    aggregated_rows[key]["qty"] += v_qty
                    aggregated_rows[key]["amount"] += (v_qty * unit_exw)
            else:
                qty = item.get("quantity", 0)
                amount = item.get("total_exw", 0) if item.get("total_exw", 0) > 0 else (qty * unit_exw)
                key = (item.get("product_name", ""), item.get("voltage", ""), unit_exw)
                if key not in aggregated_rows:
                    aggregated_rows[key] = {
                        "qty": 0,
                        "unit_price": unit_exw,
                        "amount": 0.0,
                        "voltage": item.get("voltage", ""),
                        "desc_base": item.get("product_name", "") + (f"\n{item.get('description', '')}" if item.get("is_spare_part") and item.get("description") else ""),
                        "product_code": item_code or "—",
                        "photo_url": photo_url
                    }
                elif item_code and aggregated_rows[key]["product_code"] == "—":
                    aggregated_rows[key]["product_code"] = item_code
                aggregated_rows[key]["qty"] += qty
                aggregated_rows[key]["amount"] += amount

        for row_data in aggregated_rows.values():
                qty = row_data["qty"]
                unit_price = row_data["unit_price"]
                amount = row_data["amount"]
                product_code = row_data["product_code"]
                voltage = row_data["voltage"]
                photo_url = row_data.get("photo_url", "")
                desc = row_data["desc_base"]
                if voltage:
                    desc = f"{desc}\n{voltage}"

                page_qty += qty
                page_amount += amount

                ws.row_dimensions[data_row].height = 50

                # Code B:C
                ws.merge_cells(f"B{data_row}:C{data_row}")
                _set_cell(ws, data_row, 2, product_code, font_normal, align_center)
                ws.cell(row=data_row, column=3).border = Border(right=Side(style="thin"))

                # Photo D:E
                ws.merge_cells(f"D{data_row}:E{data_row}")
                
                if photo_url:
                    try:
                        req = urllib.request.Request(photo_url, headers={'User-Agent': 'Mozilla/5.0'})
                        with urllib.request.urlopen(req, timeout=5) as response:
                            img_data = response.read()
                            
                        pil_img = PILImage.open(io.BytesIO(img_data))
                        pil_img.thumbnail((58, 58), PILImage.Resampling.LANCZOS)
                        
                        canvas = PILImage.new("RGB", (114, 62), (255, 255, 255))
                        
                        offset_x = (114 - pil_img.width) // 2
                        offset_y = (62 - pil_img.height) // 2
                        
                        if pil_img.mode in ('RGBA', 'LA') or (pil_img.mode == 'P' and 'transparency' in pil_img.info):
                            pil_img = pil_img.convert("RGBA")
                            canvas.paste(pil_img, (offset_x, offset_y), pil_img)
                        else:
                            canvas.paste(pil_img, (offset_x, offset_y))
                            
                        canvas_bytes = io.BytesIO()
                        canvas.save(canvas_bytes, format="PNG")
                        canvas_bytes.seek(0)
                        
                        img = OpenpyxlImage(canvas_bytes)
                        img.width = 114
                        img.height = 62
                        
                        # add image to top left corner of D{data_row}
                        ws.add_image(img, f"D{data_row}")
                        _set_cell(ws, data_row, 4, "", font_normal, align_center)
                    except Exception:
                        _set_cell(ws, data_row, 4, "Img Err", font_normal, align_center)
                else:
                    _set_cell(ws, data_row, 4, "—", font_normal, align_center)
                    
                ws.cell(row=data_row, column=5).border = Border(right=Side(style="thin"))

                # Desc F:I
                ws.merge_cells(f"F{data_row}:I{data_row}")
                _set_cell(ws, data_row, 6, desc, font_normal, align_center_wrap)
                ws.cell(row=data_row, column=9).border = Border(right=Side(style="thin"))

                # Qty J:K
                ws.merge_cells(f"J{data_row}:K{data_row}")
                _set_cell(ws, data_row, 10, qty, font_normal, align_center)
                ws.cell(row=data_row, column=11).border = Border(right=Side(style="thin"))

                # Unit Type L:M
                ws.merge_cells(f"L{data_row}:M{data_row}")
                _set_cell(ws, data_row, 12, "pcs", font_normal, align_center)
                ws.cell(row=data_row, column=13).border = Border(right=Side(style="thin"))

                # Price N:O
                ws.merge_cells(f"N{data_row}:O{data_row}")
                _set_cell(ws, data_row, 14, unit_price, font_normal, align_center, usd_fmt)
                ws.cell(row=data_row, column=15).border = Border(right=Side(style="thin"))

                # Amount P:Q
                ws.merge_cells(f"P{data_row}:Q{data_row}")
                _set_cell(ws, data_row, 16, amount, font_normal, align_center, usd_fmt)

                data_row += 1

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
        f_name = factory_data.get("factory_name") or s_name
        f_email = factory_data.get("factory_email") or s_mail
        f_add = factory_data.get("factory_address") or s_add
        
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
        _set_cell(ws, bank_hdr_row, 10, "FOB", font_bold, align_left)
        ws.merge_cells(f"P{bank_hdr_row}:Q{bank_hdr_row}")
        _set_cell(ws, bank_hdr_row, 16, "USD", font_bold, align_left)

        # Single merged block for Bank details (same approach as Shipper)
        bank_name = factory_data.get("beneficiary_name") or "—"
        bank_address = factory_data.get("beneficiary_address") or "—"
        bank_account = factory_data.get("beneficiary_account_number") or "—"
        bank_swift = factory_data.get("swift_code") or "—"
        bank_ben_bank = factory_data.get("beneficiary_bank") or "—"
        bank_ben_address = factory_data.get("beneficiary_bank_address") or "—"

        bank_text = (
            f"Beneficiary Name：{bank_name}\n"
            f"Beneficiary Address：{bank_address}\n"
            f"Beneficiary Account Number： {bank_account}\n"
            f"Swift Code：{bank_swift}\n"
            f"Beneficiary Bank：{bank_ben_bank}\n"
            f"Beneficiary Bank Address：{bank_ben_address}"
        )
        bank_start = bank_hdr_row + 1
        bank_end = bank_start + 7  # 8 rows
        ws.merge_cells(f"B{bank_start}:I{bank_end}")
        _set_cell(ws, bank_start, 2, bank_text, font_bold, align_left_top)

        # Signatory company and name J68:Q72
        _set_cell(ws, bank_start, 10, "Signatory Company", font_normal, align_left)
        ws.merge_cells(f"J{bank_start}:Q{bank_start}")

        sig_name_row = bank_start + 1
        ws.merge_cells(f"J{sig_name_row}:Q{sig_name_row}")
        _set_cell(ws, sig_name_row, 10, f"{supplier_name} ", font_bold, align_left)

        sig_label_row = sig_name_row + 1
        ws.merge_cells(f"J{sig_label_row}:Q{sig_label_row}")
        _set_cell(ws, sig_label_row, 10, "Name of Authorized Signatory", font_normal, align_left)

        sig_value_row = sig_label_row + 1
        ws.merge_cells(f"J{sig_value_row}:M{sig_value_row}")
        signatory_1 = factory_data.get("authorized_signatory") or ""
        _set_cell(ws, sig_value_row, 10, signatory_1, font_bold, align_left)
        ws.merge_cells(f"N{sig_value_row}:Q{sig_value_row}")
        signatory_2 = factory_data.get("authorized_signatory_2") or ""
        _set_cell(ws, sig_value_row, 14, signatory_2, font_bold, align_left)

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


def generate_packing_list_xlsx(operation: dict, containers: list[dict]) -> bytes:
    wb, ws = _create_base_workbook()
    ws.title = "Packing List"

    ws.merge_cells("A1:H1")
    cell = ws["A1"]
    cell.value = "PACKING LIST"
    _apply_header_style(cell)

    for container in containers:
        items = container.get("items", [])
        if not items: continue

        ws.append([f"CONTAINER: {container.get('name', '')} - {container.get('supplier', '-')}"])
        _apply_section_style(ws.cell(row=ws.max_row, column=1))
        ws.merge_cells(start_row=ws.max_row, start_column=1, end_row=ws.max_row, end_column=8)

        headers = ["Produto", "NCM", "Qtd Cartons", "LxWxH (cm)", "CBM Total", "Peso Liq. (kg)", "Peso Bruto (kg)", "% Ocup."]
        ws.append(headers)
        for cell in ws[ws.max_row]:
            _apply_header_style(cell)

        c_cbm = 0.0
        c_gross = 0.0
        for item in items:
            l, w, h = item.get("carton_length", 0), item.get("carton_width", 0), item.get("carton_height", 0)
            cbm = item.get("total_cbm", 0)
            gross = item.get("total_gross_weight", 0)
            c_cbm += cbm
            c_gross += gross
            ws.append([
                item.get("product_name", ""),
                item.get("ncm_code", ""),
                item.get("carton_quantity", 0),
                f"{l}x{w}x{h}",
                cbm,
                item.get("total_net_weight", 0),
                gross,
                f"{item.get('cbm_percent', 0):.1f}%"
            ])
        
        ws.append(["TOTAL DO CONTÊINER", "", "", "", c_cbm, "", c_gross, ""])
        ws.cell(row=ws.max_row, column=5).font = Font(bold=True)
        ws.cell(row=ws.max_row, column=7).font = Font(bold=True)
        ws.append([])

    _set_column_width(ws)
    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()

def generate_unit_cost_xlsx(operation: dict, containers: list[dict]) -> bytes:
    wb, ws = _create_base_workbook()
    ws.title = "Custo Unitário"

    ws.merge_cells("A1:K1")
    cell = ws["A1"]
    cell.value = "CUSTO UNITÁRIO POR PRODUTO"
    _apply_header_style(cell)

    for container in containers:
        items = container.get("items", [])
        if not items: continue

        ws.append([f"CONTAINER: {container.get('name', '')} - {container.get('supplier', '-')}"])
        _apply_section_style(ws.cell(row=ws.max_row, column=1))
        ws.merge_cells(start_row=ws.max_row, start_column=1, end_row=ws.max_row, end_column=11)

        headers = ["Produto", "Qtd", "Unit. FOB (USD)", "Unit. CIF (BRL)", "II", "IPI", "PIS", "COFINS", "Custo Imp. Unit.", "Custo Final Unit.", "Margem %"]
        ws.append(headers)
        for cell in ws[ws.max_row]:
            _apply_header_style(cell)

        for item in items:
            ws.append([
                item.get("product_name", ""),
                item.get("quantity", 0),
                item.get("unit_fob", 0),
                item.get("customs_value", 0) / max(item.get("quantity", 1), 1),
                item.get("ii_value", 0),
                item.get("ipi_value", 0),
                item.get("pis_value", 0),
                item.get("cofins_value", 0),
                item.get("unit_import_cost", 0),
                item.get("unit_final_cost", 0),
                f"{item.get('margin_contribution_percent', 0):.1f}%"
            ])
        ws.append([])

    _set_column_width(ws)
    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()
