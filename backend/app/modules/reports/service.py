"""
Reports Service — PDF Generator
=================================
Generates 4 professional PDF reports for Import Operations:
1. Resumo de Operação (internal summary)
2. Proforma Invoice / PI (for supplier)
3. Packing List (for carrier)
4. Custo Unitário (unit cost breakdown for management)

Uses fpdf2 (pure Python, no system deps, works on Windows).
"""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from fpdf import FPDF, XPos, YPos

# Avoid circular imports
if TYPE_CHECKING:
    pass


# ---------------------------------------------------------------------------
# Helpers / Shared Styles
# ---------------------------------------------------------------------------

PRIMARY   = (30, 41, 59)    # slate-800
SECONDARY = (71, 85, 105)   # slate-600
ACCENT    = (16, 185, 129)  # emerald-500
LIGHT_BG  = (248, 250, 252) # slate-50
ROW_ALT   = (241, 245, 249) # slate-100
WHITE     = (255, 255, 255)
RED       = (239, 68, 68)

def _s(text: str) -> str:
    """Sanitize strings to latin-1 to avoid FPDFUnicodeEncodingException with Helvetica."""
    if text is None:
        return ""
    s = str(text).replace("—", "-").replace("×", "x").replace("”", '"').replace("“", '"')
    return s.encode("latin-1", "replace").decode("latin-1")



def _header(pdf: FPDF, title: str, subtitle: str = "") -> None:
    """Shared page header with gradient-like banner."""
    pdf.set_fill_color(*PRIMARY)
    pdf.rect(0, 0, 210, 18, "F")
    pdf.set_y(3)
    pdf.set_font("Helvetica", "B", 13)
    pdf.set_text_color(*WHITE)
    pdf.cell(0, 8, _s(title), align="L", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    if subtitle:
        pdf.set_font("Helvetica", "", 8)
        pdf.set_text_color(200, 220, 240)
        pdf.cell(0, 4, _s(subtitle), align="L", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_text_color(*PRIMARY)
    pdf.ln(4)


def _section_title(pdf: FPDF, text: str) -> None:
    pdf.set_fill_color(*ACCENT)
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_text_color(*WHITE)
    pdf.cell(0, 6, _s(f"  {text}"), fill=True, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_text_color(*PRIMARY)
    pdf.ln(1)


def _kv(pdf: FPDF, label: str, value: str, w_label: int = 50) -> None:
    """Key-value row."""
    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(*SECONDARY)
    pdf.cell(w_label, 5, _s(label + ":"), new_x=XPos.RIGHT)
    pdf.set_font("Helvetica", "", 8)
    pdf.set_text_color(*PRIMARY)
    pdf.cell(0, 5, _s(value), new_x=XPos.LMARGIN, new_y=YPos.NEXT)


def _table_header(pdf: FPDF, cols: list[tuple[str, int]]) -> None:
    """Table header row."""
    pdf.set_fill_color(*PRIMARY)
    pdf.set_font("Helvetica", "B", 7.5)
    pdf.set_text_color(*WHITE)
    for label, width in cols:
        pdf.cell(width, 6, _s(label), border=0, fill=True, align="C")
    pdf.ln()
    pdf.set_text_color(*PRIMARY)


def _table_row(pdf: FPDF, cells: list[tuple[str, int]], idx: int, aligns: list[str] | None = None) -> None:
    """Table data row with alternating background."""
    if idx % 2 == 0:
        pdf.set_fill_color(*WHITE)
    else:
        pdf.set_fill_color(*ROW_ALT)
    pdf.set_font("Helvetica", "", 7.5)
    for i, (val, width) in enumerate(cells):
        align = (aligns[i] if aligns else "L")
        pdf.cell(width, 5.5, _s(str(val)[:40]), border=0, fill=True, align=align)
    pdf.ln()


def _footer_date(pdf: FPDF) -> None:
    pdf.set_y(-10)
    pdf.set_font("Helvetica", "I", 7)
    pdf.set_text_color(150, 150, 150)
    pdf.cell(0, 5, _s(f"Gerado em {datetime.now().strftime('%d/%m/%Y %H:%M')} - Pareto ERP"), align="C")


def _fmt_brl(v: float) -> str:
    return f"R$ {v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def _fmt_usd(v: float) -> str:
    return f"$ {v:,.2f}"


# ---------------------------------------------------------------------------
# PDF 1: Resumo de Operação
# ---------------------------------------------------------------------------

def generate_operation_summary(operation: dict, containers: list[dict]) -> bytes:
    """
    Full internal summary of the import operation.
    Includes: basic info, costs premissas, container list, KPIs.
    """
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_margins(10, 22, 10)
    pdf.set_auto_page_break(auto=True, margin=12)
    pdf.add_page()

    _header(pdf, "RESUMO DE OPERAÇÃO", f"Pareto ERP - Emissão: {datetime.now().strftime('%d/%m/%Y')}")

    # Basic Info
    _section_title(pdf, "DADOS DA OPERAÇÃO")
    pdf.ln(1)
    _kv(pdf, "Nome", operation.get("name", "—"))
    _kv(pdf, "Status", operation.get("status", "—").upper())
    _kv(pdf, "Câmbio (USD/BRL)", _fmt_brl(operation.get("exchange_rate", 0)))
    _kv(pdf, "Criado em", str(operation.get("created_at", "-"))[:10])
    pdf.ln(3)

    # Premissas
    _section_title(pdf, "PREMISSAS DE CUSTO")
    pdf.ln(1)
    _kv(pdf, "Frete Marítimo", _fmt_usd(operation.get("freight_value", 0)))
    _kv(pdf, "Seguro", _fmt_usd(operation.get("insurance_value", 0)))
    _kv(pdf, "THC", _fmt_brl(operation.get("thc_value", 0)))
    _kv(pdf, "Siscomex", _fmt_brl(operation.get("siscomex_value", 0)))
    _kv(pdf, "Despachante", _fmt_brl(operation.get("customs_broker_fee", 0)))
    _kv(pdf, "Transporte Nacional", _fmt_brl(operation.get("national_transport_cost", 0)))
    pdf.ln(3)

    # Containers
    if containers:
        _section_title(pdf, "CONTÊINERES / PEDIDOS")
        pdf.ln(1)
        cols = [("Nº", 10), ("Nome", 55), ("Fornecedor", 50), ("FOB Total", 32), ("Custo Final", 32)]
        _table_header(pdf, cols)
        for i, c in enumerate(containers):
            cells = [
                (str(c.get("id", "")), 10),
                (str(c.get("name") or "")[:30], 55),
                (str(c.get("supplier") or "-")[:25], 50),
                (_fmt_brl(c.get("total_products_value", 0)), 32),
                (_fmt_brl(c.get("final_total_cost", 0)), 32),
            ]
            _table_row(pdf, cells, i, ["C", "L", "L", "R", "R"])

        # Totals row
        total_fob   = sum(c.get("total_products_value", 0) for c in containers)
        total_final = sum(c.get("final_total_cost", 0) for c in containers)
        pdf.set_fill_color(*PRIMARY)
        pdf.set_font("Helvetica", "B", 7.5)
        pdf.set_text_color(*WHITE)
        pdf.cell(10 + 55 + 50, 6, "  TOTAL", fill=True)
        pdf.cell(32, 6, _fmt_brl(total_fob), fill=True, align="R")
        pdf.cell(32, 6, _fmt_brl(total_final), fill=True, align="R")
        pdf.ln()
        pdf.set_text_color(*PRIMARY)

    _footer_date(pdf)
    return bytes(pdf.output())


# ---------------------------------------------------------------------------
# PDF 2: Proforma Invoice (PI)
# ---------------------------------------------------------------------------

def generate_proforma_invoice(operation: dict, containers: list[dict]) -> bytes:
    """Commercial invoice / PI to send to the Chinese supplier."""
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_margins(10, 22, 10)
    pdf.set_auto_page_break(auto=True, margin=12)
    pdf.add_page()

    _header(pdf, "PROFORMA INVOICE", f"Ref: {operation.get('name', 'N/A')} - {datetime.now().strftime('%d/%m/%Y')}")

    # Buyer/Seller block
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_text_color(*SECONDARY)
    pdf.cell(95, 5, "SELLER", new_x=XPos.RIGHT)
    pdf.cell(0,  5, "BUYER")
    pdf.ln()
    pdf.set_font("Helvetica", "", 8)
    pdf.set_text_color(*PRIMARY)
    pdf.cell(95, 5, operation.get("supplier", "Fornecedor"), new_x=XPos.RIGHT)
    pdf.cell(0,  5, "Pareto Importações")
    pdf.ln(6)

    # Items per container
    for container in containers:
        items = container.get("items", [])
        if not items:
            continue
        _section_title(pdf, f"CONTAINER: {container.get('name', '')} - Fornecedor: {container.get('supplier', '-')}")
        pdf.ln(1)
        cols = [("Produto", 70), ("NCM", 22), ("Qtd", 16), ("Un. EXW (USD)", 28), ("Un. FOB (USD)", 28), ("Total FOB (USD)", 28)]
        _table_header(pdf, cols)
        for i, item in enumerate(items):
            cells = [
                (str(item.get("product_name") or "")[:35], 70),
                (item.get("ncm_code", ""), 22),
                (str(item.get("quantity", 0)), 16),
                (_fmt_usd(item.get("unit_exw", 0)), 28),
                (_fmt_usd(item.get("unit_fob", 0)), 28),
                (_fmt_usd(item.get("total_fob", 0)), 28),
            ]
            _table_row(pdf, cells, i, ["L", "C", "R", "R", "R", "R"])

        # Container subtotal
        subtotal = sum(item.get("total_fob", 0) for item in items)
        pdf.set_fill_color(*ACCENT)
        pdf.set_font("Helvetica", "B", 8)
        pdf.set_text_color(*WHITE)
        pdf.cell(70 + 22 + 16 + 28 + 28, 6, "  Subtotal do Contêiner", fill=True)
        pdf.cell(28, 6, _fmt_usd(subtotal), fill=True, align="R")
        pdf.ln()
        pdf.set_text_color(*PRIMARY)
        pdf.ln(3)

    # Grand total
    all_items = [item for c in containers for item in c.get("items", [])]
    grand_total_fob = sum(i.get("total_fob", 0) for i in all_items)
    grand_total_qty = sum(i.get("quantity", 0) for i in all_items)

    pdf.set_font("Helvetica", "B", 9)
    pdf.set_text_color(*PRIMARY)
    pdf.ln(2)
    _kv(pdf, "Total de Itens", str(grand_total_qty))
    _kv(pdf, "Grand Total FOB (USD)", _fmt_usd(grand_total_fob))
    _kv(pdf, "Câmbio (USD/BRL)", _fmt_brl(operation.get("exchange_rate", 0)))
    _kv(pdf, "Grand Total FOB (BRL)", _fmt_brl(grand_total_fob * operation.get("exchange_rate", 1)))

    _footer_date(pdf)
    return bytes(pdf.output())


# ---------------------------------------------------------------------------
# PDF 3: Packing List
# ---------------------------------------------------------------------------

def generate_packing_list(operation: dict, containers: list[dict]) -> bytes:
    """Packing list with carton dimensions, weights and CBM for the carrier."""
    pdf = FPDF(orientation="L", unit="mm", format="A4")  # Landscape for wide tables
    pdf.set_margins(8, 22, 8)
    pdf.set_auto_page_break(auto=True, margin=12)
    pdf.add_page()

    _header(pdf, "PACKING LIST", f"Ref: {operation.get('name', 'N/A')} - {datetime.now().strftime('%d/%m/%Y')}")

    for container in containers:
        items = container.get("items", [])
        if not items:
            continue
        _section_title(pdf, f"CONTAINER: {container.get('name', '')} - {container.get('supplier', '-')}")
        pdf.ln(1)

        # Landscape columns (wider)
        cols = [
            ("Produto", 65), ("NCM", 20), ("Qtd Cartons", 22),
            ("LxWxH (cm)", 30), ("CBM Total", 22),
            ("Peso Liq. (kg)", 26), ("Peso Bruto (kg)", 26), ("% Ocup.", 17)
        ]
        _table_header(pdf, cols)

        container_cbm = 0.0
        container_gross = 0.0

        for i, item in enumerate(items):
            cbm  = item.get("total_cbm", 0)
            gross = item.get("total_gross_weight", 0)
            container_cbm += cbm
            container_gross += gross

            l = item.get("carton_length", 0)
            w = item.get("carton_width",  0)
            h = item.get("carton_height", 0)

            cells = [
                (str(item.get("product_name") or "")[:32], 65),
                (item.get("ncm_code", ""), 20),
                (str(item.get("carton_quantity", 0)), 22),
                (f"{l}x{w}x{h}", 30),
                (f"{cbm:.3f}", 22),
                (f"{item.get('total_net_weight', 0):.1f}", 26),
                (f"{gross:.1f}", 26),
                (f"{item.get('cbm_percent', 0):.1f}%", 17),
            ]
            _table_row(pdf, cells, i, ["L", "C", "R", "C", "R", "R", "R", "R"])

        # Container totals
        pdf.set_fill_color(*PRIMARY)
        pdf.set_font("Helvetica", "B", 7.5)
        pdf.set_text_color(*WHITE)
        pdf.cell(65 + 20 + 22, 6, "  TOTAL DO CONTÊINER", fill=True)
        pdf.cell(30, 6, "", fill=True)
        pdf.cell(22, 6, f"{container_cbm:.3f} m³", fill=True, align="R")
        pdf.cell(26, 6, "", fill=True)
        pdf.cell(26, 6, f"{container_gross:.1f} kg", fill=True, align="R")
        pdf.cell(17, 6, "", fill=True)
        pdf.ln()
        pdf.set_text_color(*PRIMARY)
        pdf.ln(4)

    _footer_date(pdf)
    return bytes(pdf.output())


# ---------------------------------------------------------------------------
# PDF 4: Custo Unitário (Unit Cost Breakdown)
# ---------------------------------------------------------------------------

def generate_unit_cost(operation: dict, containers: list[dict]) -> bytes:
    """Detailed unit cost breakdown per product for management."""
    pdf = FPDF(orientation="L", unit="mm", format="A4")
    pdf.set_margins(8, 22, 8)
    pdf.set_auto_page_break(auto=True, margin=12)
    pdf.add_page()

    _header(pdf, "CUSTO UNITÁRIO POR PRODUTO",
            f"Ref: {operation.get('name', 'N/A')} - Câmbio: {_fmt_brl(operation.get('exchange_rate', 0))} - {datetime.now().strftime('%d/%m/%Y')}")

    for container in containers:
        items = container.get("items", [])
        if not items:
            continue

        _section_title(pdf, f"CONTAINER: {container.get('name', '')} - {container.get('supplier', '-')}")
        pdf.ln(1)

        cols = [
            ("Produto", 58), ("Qtd", 14),
            ("Unit. FOB (USD)", 26), ("Unit. CIF (BRL)", 26),
            ("II", 16), ("IPI", 14), ("PIS", 14), ("COFINS", 16),
            ("Custo Imp. Unit.", 26), ("Custo Final Unit.", 26),
            ("Margem %", 18),
        ]
        _table_header(pdf, cols)

        for i, item in enumerate(items):
            mc_pct = item.get("margin_contribution_percent", 0)
            mc_color = (239, 68, 68) if mc_pct < 20 else (16, 185, 129)
            cells = [
                (str(item.get("product_name") or "")[:30], 58),
                (str(item.get("quantity", 0)), 14),
                (_fmt_usd(item.get("unit_fob", 0)), 26),
                (_fmt_brl(item.get("customs_value", 0) / max(item.get("quantity", 1), 1)), 26),
                (_fmt_brl(item.get("ii_value", 0)), 16),
                (_fmt_brl(item.get("ipi_value", 0)), 14),
                (_fmt_brl(item.get("pis_value", 0)), 14),
                (_fmt_brl(item.get("cofins_value", 0)), 16),
                (_fmt_brl(item.get("unit_import_cost", 0)), 26),
                (_fmt_brl(item.get("unit_final_cost", 0)), 26),
                (f"{mc_pct:.1f}%", 18),
            ]
            # Row with alternating bg
            if i % 2 == 0:
                pdf.set_fill_color(*WHITE)
            else:
                pdf.set_fill_color(*ROW_ALT)
            pdf.set_font("Helvetica", "", 7.5)
            # All cells except last
            for j, (val, width) in enumerate(cells[:-1]):
                align = "R" if j > 1 else "L"
                pdf.cell(width, 5.5, _s(val), border=0, fill=True, align=align)
            # Last cell (margin %) with color
            pdf.set_text_color(*mc_color)
            pdf.set_font("Helvetica", "B", 7.5)
            pdf.cell(cells[-1][1], 5.5, _s(cells[-1][0]), border=0, fill=True, align="R")
            pdf.set_text_color(*PRIMARY)
            pdf.ln()

        pdf.ln(4)

    _footer_date(pdf)
    return bytes(pdf.output())
