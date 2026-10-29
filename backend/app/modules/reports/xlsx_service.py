import io
import os
import urllib.request
from datetime import datetime
from openpyxl import Workbook
from openpyxl.drawing.image import Image as OpenpyxlImage
from openpyxl.drawing.spreadsheet_drawing import OneCellAnchor, AnchorMarker, XDRPositiveSize2D
from openpyxl.utils.units import pixels_to_EMU
from PIL import Image as PILImage
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont
from openpyxl.styles.colors import Color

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
    font_normal = Font(name="Calibri", size=11)
    font_bold = Font(name="Calibri", size=11, bold=True)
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

    # Spells out USD amount
    def amount_to_words_usd(amount: float) -> str:
        try:
            if not amount or amount <= 0:
                return "SAY US DOLLARS ZERO ONLY"
            dollars = int(amount)
            cents = int(round((amount - dollars) * 100))
            
            units = ["", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN",
                     "ELEVEN", "TWELVE", "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN", "EIGHTEEN", "NINETEEN"]
            tens = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"]
            
            def num_to_words(n: int, is_top: bool = True) -> str:
                if n == 0:
                    return ""
                words = []
                if n >= 1000000:
                    m = n // 1000000
                    words.append(num_to_words(m, False) + " MILLION")
                    n %= 1000000
                    if n > 0:
                        words.append(",")
                if n >= 1000:
                    t = n // 1000
                    words.append(num_to_words(t, False) + " THOUSAND")
                    n %= 1000
                    if n > 0:
                        words.append(",")
                if n >= 100:
                    h = n // 100
                    words.append(units[h] + " HUNDRED")
                    n %= 100
                    if n > 0:
                        words.append("AND")
                elif is_top and n > 0 and len(words) > 0:
                    words.append("AND")
                    
                if n > 0:
                    if n < 20:
                        words.append(units[n])
                    else:
                        t = n // 10
                        u = n % 10
                        words.append(f"{tens[t]}-{units[u]}" if u > 0 else tens[t])
                return " ".join(words).strip()
                
            dollar_part = num_to_words(dollars) or "ZERO"
            res = f"SAY US DOLLARS {dollar_part}"
            if cents > 0:
                cent_part = num_to_words(cents, False)
                res += f" AND {cent_part} CENTS"
            res += " ONLY"
            return " ".join(res.split()).replace(" ,", ",")
        except Exception:
            return f"SAY US DOLLARS {amount:,.2f} ONLY"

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
                        req = urllib.request.Request(photo_url, headers={'User-Agent': 'Mozilla/5.0'})
                        with urllib.request.urlopen(req, timeout=5) as response:
                            img_data = response.read()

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


def generate_mold_invoice_xlsx(operation: dict, containers: list[dict], overrides: dict | None = None) -> bytes:
    """Generate official Mold Proforma Invoice Excel workbook matching the factory standard."""
    import openpyxl
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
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

    def mold_amount_to_words_usd(amount: float) -> str:
        try:
            if not amount or amount <= 0:
                return "SAY US DOLLARS ZERO AND CENTS ZERO ONLY"
            dollars = int(amount)
            cents = int(round((amount - dollars) * 100))
            units = ["", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN",
                     "ELEVEN", "TWELVE", "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN", "EIGHTEEN", "NINETEEN"]
            tens = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"]

            def num_to_words(n: int, is_top: bool = True) -> str:
                if n == 0:
                    return ""
                words = []
                if n >= 1000000:
                    words.append(num_to_words(n // 1000000, False) + " MILLION")
                    n %= 1000000
                    if n > 0:
                        words.append(",")
                if n >= 1000:
                    words.append(num_to_words(n // 1000, False) + " THOUSAND")
                    n %= 1000
                    if n > 0:
                        words.append(",")
                if n >= 100:
                    words.append(units[n // 100] + " HUNDRED")
                    n %= 100
                    if n > 0:
                        words.append("AND")
                elif is_top and n > 0 and len(words) > 0:
                    words.append("AND")
                if n > 0:
                    if n < 20:
                        words.append(units[n])
                    else:
                        u = n % 10
                        words.append(f"{tens[n // 10]}-{units[u]}" if u > 0 else tens[n // 10])
                return " ".join(words).strip()

            dollar_part = num_to_words(dollars) or "ZERO"
            res = f"SAY US DOLLARS {dollar_part}"
            if cents > 0:
                res += f" AND {num_to_words(cents, False)} CENTS"
            else:
                res += " AND CENTS ZERO"
            res += " ONLY"
            return " ".join(res.split()).replace(" ,", ",")
        except Exception:
            return f"SAY US DOLLARS {amount:,.2f} ONLY"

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
    assets_dir = os.path.join(os.path.dirname(__file__), "assets")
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
        num_groups = len(grouped) or 1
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
                req = urllib.request.Request(photo_url, headers={'User-Agent': 'Mozilla/5.0'})
                with urllib.request.urlopen(req, timeout=3) as resp:
                    p_data = resp.read()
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

    font_normal = Font(name="Calibri", size=11)
    font_bold = Font(name="Calibri", size=11, bold=True)
    font_desc = Font(name="Calibri", size=9.0)

    align_left = Alignment(horizontal="left", vertical="center")
    align_left_top = Alignment(horizontal="left", vertical="top", wrap_text=True)
    align_center = Alignment(horizontal="center", vertical="center")
    align_center_wrap = Alignment(horizontal="center", vertical="center", wrap_text=True)
    align_right = Alignment(horizontal="right", vertical="center")

    thin_border = Side(style="thin")

    def _border_outer(ws, min_row, max_row, min_col, max_col):
        for row in range(min_row, max_row + 1):
            for col in range(min_col, max_col + 1):
                cell = ws.cell(row=row, column=col)
                b_left = cell.border.left
                b_right = cell.border.right
                b_top = cell.border.top
                b_bottom = cell.border.bottom
                if col == min_col: b_left = thin_border
                if col == max_col: b_right = thin_border
                if row == min_row: b_top = thin_border
                if row == max_row: b_bottom = thin_border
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
    ref_name = operation.get("name") or "—"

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
                    except:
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
