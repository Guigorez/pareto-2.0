"""Shared styling and formatting helpers for import report XLSX workbooks."""

from openpyxl.styles import Alignment, Border, Font, Side

FONT_NORMAL = Font(name="Calibri", size=11)
FONT_BOLD = Font(name="Calibri", size=11, bold=True)
FONT_DESC = Font(name="Calibri", size=9.0)

ALIGN_LEFT = Alignment(horizontal="left", vertical="center")
ALIGN_LEFT_TOP = Alignment(horizontal="left", vertical="top", wrap_text=True)
ALIGN_CENTER = Alignment(horizontal="center", vertical="center")
ALIGN_CENTER_WRAP = Alignment(horizontal="center", vertical="center", wrap_text=True)
ALIGN_RIGHT = Alignment(horizontal="right", vertical="center")

USD_CURRENCY_FORMAT = '_-[$$-409]* #,##0.00_ ;_-[$$-409]* \\-#,##0.00\\ ;_-[$$-409]* "-"??_ ;_-@_ '
KG_UNIT_FORMAT = '0.000"kg"'
KG_TOTAL_FORMAT = '#,##0.00"kg"'
THIN_SIDE = Side(style="thin")


def border_outer(ws, min_row: int, max_row: int, min_col: int, max_col: int) -> None:
    """Apply thin border only to the outside perimeter of a cell range."""
    thin = Side(style="thin")
    for row in range(min_row, max_row + 1):
        for col in range(min_col, max_col + 1):
            cell = ws.cell(row=row, column=col)
            b_left = thin if col == min_col else cell.border.left
            b_right = thin if col == max_col else cell.border.right
            b_top = thin if row == min_row else cell.border.top
            b_bottom = thin if row == max_row else cell.border.bottom
            cell.border = Border(left=b_left, right=b_right, top=b_top, bottom=b_bottom)


def set_styled_cell(ws, row: int, col: int, value, font=None, alignment=None, number_format=None):
    """Write a cell value with optional font, alignment, and number format."""
    cell = ws.cell(row=row, column=col, value=value)
    if font:
        cell.font = font
    if alignment:
        cell.alignment = alignment
    if number_format:
        cell.number_format = number_format
    return cell


def amount_to_words_usd(amount: float, *, include_zero_cents: bool = False) -> str:
    """Spell out a USD amount in uppercase English legal invoice wording."""
    try:
        if not amount or amount <= 0:
            return (
                "SAY US DOLLARS ZERO AND CENTS ZERO ONLY"
                if include_zero_cents
                else "SAY US DOLLARS ZERO ONLY"
            )
        dollars = int(amount)
        cents = int(round((amount - dollars) * 100))
        units = [
            "", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN",
            "ELEVEN", "TWELVE", "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN",
            "EIGHTEEN", "NINETEEN",
        ]
        tens = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"]

        def _num_to_words(n: int, is_top: bool = True) -> str:
            if n == 0:
                return ""
            words: list[str] = []
            if n >= 1000000:
                words.append(_num_to_words(n // 1000000, False) + " MILLION")
                n %= 1000000
                if n > 0:
                    words.append(",")
            if n >= 1000:
                words.append(_num_to_words(n // 1000, False) + " THOUSAND")
                n %= 1000
                if n > 0:
                    words.append(",")
            if n >= 100:
                words.append(units[n // 100] + " HUNDRED")
                n %= 100
                if n > 0:
                    words.append("AND")
            elif is_top and n > 0 and words:
                words.append("AND")
            if n > 0:
                if n < 20:
                    words.append(units[n])
                else:
                    u = n % 10
                    words.append(f"{tens[n // 10]}-{units[u]}" if u > 0 else tens[n // 10])
            return " ".join(words).strip()

        dollar_part = _num_to_words(dollars) or "ZERO"
        res = f"SAY US DOLLARS {dollar_part}"
        if cents > 0:
            res += f" AND {_num_to_words(cents, False)} CENTS"
        elif include_zero_cents:
            res += " AND CENTS ZERO"
        res += " ONLY"
        return " ".join(res.split()).replace(" ,", ",")
    except Exception:
        return f"SAY US DOLLARS {amount:,.2f} ONLY"
