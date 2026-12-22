"""Generate the multi-sheet Ads Excel workbook for /api/v1/bot-query and MCP."""

from __future__ import annotations

import base64
import hashlib
import io
import time
import zipfile
from datetime import date, datetime, timedelta
from typing import Any

import jwt
import openpyxl
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.writer.excel import ExcelWriter
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import Session as SQLModelSession

from app.core.config import settings
from app.modules.bot_query.constants import MAX_PERIOD_DAYS
from app.modules.bot_query.services._common import _normalize_optional_sku, _run_sync_sqlmodel
from app.modules.sales.ads_service import AdsService

DOWNLOAD_TOKEN_TTL_SECONDS = 900
_DOWNLOAD_TOKEN_TYP = "marketing_excel_download"


def _download_signing_key() -> bytes:
    return hashlib.sha256(
        f"pareto:marketing_excel_download:{settings.SECRET_KEY}".encode("utf-8")
    ).digest()


def create_marketing_excel_download_token(
    *,
    company_id: int,
    schema_name: str,
    start_date: str,
    end_date: str,
    product_sku: str | None = None,
    channel: str | None = None,
    ttl_seconds: int = DOWNLOAD_TOKEN_TTL_SECONDS,
) -> str:
    """Create a short-lived compact signed token scoped strictly to one Ads Excel export."""
    now = int(time.time())
    claims: dict[str, Any] = {
        "t": _DOWNLOAD_TOKEN_TYP,
        "c": int(company_id),
        "s": start_date,
        "e": end_date,
        "iat": now,
        "exp": now + ttl_seconds,
    }
    if product_sku:
        claims["k"] = product_sku
    if channel:
        claims["m"] = channel
    return jwt.encode(claims, _download_signing_key(), algorithm="HS256")


def verify_marketing_excel_download_token(token: str) -> dict[str, Any]:
    """Verify and decode a signed Ads Excel download token."""
    payload = jwt.decode(
        token,
        _download_signing_key(),
        algorithms=["HS256"],
        options={"require": ["exp"]},
    )
    tok_type = payload.get("t") or payload.get("typ")
    if tok_type != _DOWNLOAD_TOKEN_TYP:
        raise jwt.InvalidTokenError("Invalid download token type")
    return {
        "company_id": int(payload.get("c") if "c" in payload else payload["company_id"]),
        "start_date": str(payload.get("s") or payload["start_date"]),
        "end_date": str(payload.get("e") or payload["end_date"]),
        "product_sku": payload.get("k") if "k" in payload else payload.get("product_sku"),
        "channel": payload.get("m") if "m" in payload else payload.get("channel"),
    }


def _summarize_consolidated_rows(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """Build compact totals and per-channel ACOS/TACOS summary from consolidated rows."""
    by_channel: dict[str, dict[str, Any]] = {}
    tot_spent = 0.0
    tot_ads_orders = 0
    tot_orders = 0
    tot_ads_rev = 0.0
    tot_sales_rev = 0.0

    for row in rows:
        code = (row.get("marketplace") or row.get("channel") or "GLOBAL").strip().upper()
        bucket = by_channel.setdefault(
            code,
            {
                "channel": _format_marketplace_label(code),
                "channel_code": code,
                "spent": 0.0,
                "ads_orders": 0,
                "total_orders": 0,
                "ads_revenue": 0.0,
                "total_revenue": 0.0,
            },
        )
        spent = float(row.get("weekly_spent") or 0.0)
        ads_orders = int(row.get("total_orders_with_ads") or 0)
        orders = int(row.get("total_orders") or 0)
        ads_rev = float(row.get("weekly_revenue") or 0.0)
        sales_rev = float(row.get("weekly_total_sales_revenue") or 0.0)

        bucket["spent"] += spent
        bucket["ads_orders"] += ads_orders
        bucket["total_orders"] += orders
        bucket["ads_revenue"] += ads_rev
        bucket["total_revenue"] += sales_rev

        tot_spent += spent
        tot_ads_orders += ads_orders
        tot_orders += orders
        tot_ads_rev += ads_rev
        tot_sales_rev += sales_rev

    def _finalize(entry: dict[str, Any]) -> dict[str, Any]:
        sp = round(entry["spent"], 2)
        ar = round(entry["ads_revenue"], 2)
        tr = round(entry["total_revenue"], 2)
        return {
            **entry,
            "spent": sp,
            "ads_revenue": ar,
            "total_revenue": tr,
            "acos_percent": round(sp / ar * 100, 2) if ar > 0 else None,
            "tacos_percent": round(sp / tr * 100, 2) if tr > 0 else None,
        }

    return {
        "totals": _finalize(
            {
                "spent": tot_spent,
                "ads_orders": tot_ads_orders,
                "total_orders": tot_orders,
                "ads_revenue": tot_ads_rev,
                "total_revenue": tot_sales_rev,
            }
        ),
        "by_channel": [_finalize(b) for b in sorted(by_channel.values(), key=lambda x: x["channel"])],
    }

_WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sab"]
_WEEKDAY_FULL = [
    "Domingo",
    "Segunda-feira",
    "Terça-feira",
    "Quarta-feira",
    "Quinta-feira",
    "Sexta-feira",
    "Sábado",
]
_MONTH_NAMES_PT = [
    "JANEIRO",
    "FEVEREIRO",
    "MARÇO",
    "ABRIL",
    "MAIO",
    "JUNHO",
    "JULHO",
    "AGOSTO",
    "SETEMBRO",
    "OUTUBRO",
    "NOVEMBRO",
    "DEZEMBRO",
]
_MARKETPLACE_LABELS = {
    "ML": "Mercado Livre",
    "AMAZON": "Amazon",
    "SHOPEE": "Shopee",
    "TIKTOK": "TikTok",
    "MAGALU": "Magalu",
    "SITE": "Site",
}

_CURRENCY_FMT = '"R$" #,##0.00'
_PCT_FMT = "0.0%"

_FILL_DARK = PatternFill(fill_type="solid", start_color="FF0F172A", end_color="FF0F172A")
_FILL_SLATE = PatternFill(fill_type="solid", start_color="FF1E293B", end_color="FF1E293B")
_FILL_SUMMARY = PatternFill(fill_type="solid", start_color="FFE2E8F0", end_color="FFE2E8F0")
_FILL_SELECTOR = PatternFill(fill_type="solid", start_color="FFDBEAFE", end_color="FFDBEAFE")
_FILL_GREEN = PatternFill(fill_type="solid", start_color="FF86EFAC", end_color="FF86EFAC")
_FILL_YELLOW = PatternFill(fill_type="solid", start_color="FFFDE68A", end_color="FFFDE68A")
_FILL_RED = PatternFill(fill_type="solid", start_color="FFFCA5A5", end_color="FFFCA5A5")
_FILL_ROW_EVEN = PatternFill(fill_type="solid", start_color="FFF8FAFC", end_color="FFF8FAFC")
_FILL_ROW_ODD = PatternFill(fill_type="solid", start_color="FFF1F5F9", end_color="FFF1F5F9")
_FILL_WHITE = PatternFill(fill_type="solid", start_color="FFFFFFFF", end_color="FFFFFFFF")

_FILL_ML = PatternFill(fill_type="solid", start_color="FFFACC15", end_color="FFFACC15")
_FILL_SHOPEE = PatternFill(fill_type="solid", start_color="FFEE4D2D", end_color="FFEE4D2D")
_FILL_TIKTOK = PatternFill(fill_type="solid", start_color="FF111827", end_color="FF111827")

_FONT_WHITE_BOLD = Font(color="FFFFFFFF", bold=True, size=11)
_FONT_DARK_BOLD = Font(color="FF0F172A", bold=True, size=11)
_FONT_BLACK = Font(color="FF000000")
_FONT_BOLD = Font(bold=True)
_FONT_SUBHEADER = Font(bold=True, size=9)

_SIDE_WHITE_MEDIUM = Side(style="medium", color="FFFFFFFF")


def _js_weekday_index(dt: date) -> int:
    """Convert Python weekday (Mon=0..Sun=6) to JS getDay (Sun=0..Sat=6)."""
    return (dt.weekday() + 1) % 7


def _format_dd_mm(dt: date) -> str:
    return dt.strftime("%d/%m")


def _format_marketplace_label(value: str | None) -> str:
    code = (value or "").strip().upper()
    if code in _MARKETPLACE_LABELS:
        return _MARKETPLACE_LABELS[code]
    return value.strip() if value and value.strip() else "Global"


def _normalize_mkt_code(row: Any) -> str:
    mkt = (
        AdsService._normalize_marketplace(getattr(row, "marketplace", None))
        or AdsService._normalize_marketplace(getattr(row, "channel", None))
        or (getattr(row, "marketplace", None) or getattr(row, "channel", None) or "GLOBAL")
    )
    return str(mkt).strip().upper()


def _marketplace_header_style(channel_code: str | None) -> tuple[PatternFill, Font]:
    code = (channel_code or "").strip().upper()
    if code == "ML":
        return _FILL_ML, _FONT_DARK_BOLD
    if code == "SHOPEE":
        return _FILL_SHOPEE, _FONT_WHITE_BOLD
    if code == "TIKTOK":
        return _FILL_TIKTOK, _FONT_WHITE_BOLD
    return _FILL_SLATE, _FONT_WHITE_BOLD


def _is_single_mon_sun_week(start_date: date, end_date: date) -> bool:
    return start_date.weekday() == 0 and (end_date - start_date).days == 6


def _enumerate_dates(start_date: date, end_date: date) -> list[date]:
    if start_date > end_date:
        return []
    days: list[date] = []
    cur = start_date
    guard = 0
    while cur <= end_date and guard < MAX_PERIOD_DAYS:
        days.append(cur)
        cur += timedelta(days=1)
        guard += 1
    return days


def _consolidate_range_rows(
    grid_rows: list[Any],
    start_date: date,
    end_date: date,
    *,
    norm_channel: str | None = None,
) -> list[dict[str, Any]]:
    """Consolidate weekly grid slices strictly within [start_date, end_date]."""
    if not grid_rows or start_date > end_date:
        return []
    single_week_mode = _is_single_mon_sun_week(start_date, end_date)
    buckets: dict[tuple[Any, ...], list[Any]] = {}

    for row in grid_rows:
        mkt_code = _normalize_mkt_code(row)
        if norm_channel and mkt_code != norm_channel:
            continue
        key = (
            getattr(row, "ads_group_id", None) or "",
            (getattr(row, "product_sku", "") or "").strip(),
            mkt_code,
            getattr(row, "ads_category", None) or "DIARIO",
        )
        buckets.setdefault(key, []).append(row)

    consolidated: list[dict[str, Any]] = []
    for slices in buckets.values():
        base = slices[-1]
        mkt_code = _normalize_mkt_code(base)
        day_map: dict[date, Any] = {}
        for sl in slices:
            for d in getattr(sl, "days", []) or []:
                if start_date <= d.date <= end_date and d.date not in day_map:
                    day_map[d.date] = d
        days = [day_map[dt] for dt in sorted(day_map.keys())]
        if not days:
            continue

        has_activity = any(
            float(getattr(d, attr, 0) or 0) > 0
            for d in days
            for attr in (
                "spent",
                "budget",
                "revenue",
                "total_sales_revenue",
                "orders_with_ads",
                "total_orders",
                "impressions",
                "clicks",
                "add_to_cart",
            )
        )
        if not single_week_mode and not has_activity:
            continue

        spent_sum = sum(float(d.spent or 0.0) for d in days)
        sales_rev_sum = sum(float(d.total_sales_revenue or 0.0) for d in days)
        orders_sum = sum(int(d.total_orders or 0) for d in days)
        ads_orders_sum = sum(int(d.orders_with_ads or 0) for d in days)

        is_exact_week_slice = (
            single_week_mode
            and len(slices) == 1
            and getattr(slices[0], "week_start_date", None) == start_date
            and len(days) == 7
        )
        if is_exact_week_slice:
            period_ads_rev = float(getattr(slices[0], "weekly_revenue", 0.0) or 0.0)
        else:
            _, period_ads_rev = AdsService._reconcile_ads_revenue(
                [
                    (
                        float(d.total_sales_revenue or 0.0),
                        int(d.total_orders or 0),
                        int(d.orders_with_ads or 0),
                    )
                    for d in days
                ]
            )

        acos = round(spent_sum / period_ads_rev * 100, 1) if period_ads_rev > 0 else None
        tacos = round(spent_sum / sales_rev_sum * 100, 1) if sales_rev_sum > 0 else None

        consolidated.append(
            {
                "product_sku": (getattr(base, "product_sku", "") or "").strip(),
                "product_name": getattr(base, "product_name", None),
                "group_code": getattr(base, "group_code", None),
                "channel": getattr(base, "channel", None) or mkt_code,
                "marketplace": mkt_code,
                "weekly_spent": round(spent_sum, 2),
                "weekly_revenue": round(period_ads_rev, 2),
                "weekly_total_sales_revenue": round(sales_rev_sum, 2),
                "total_orders_with_ads": ads_orders_sum,
                "total_orders": orders_sum,
                "weekly_acos": acos,
                "weekly_tacos": tacos,
                "days_by_date": {d.date: d for d in days},
            }
        )

    consolidated.sort(
        key=lambda r: (
            (r["product_name"] or r["group_code"] or r["product_sku"]).lower(),
            r["marketplace"].lower(),
            r["product_sku"],
        )
    )
    return consolidated


def _get_acos_display(value: float | None) -> str:
    if value is None:
        return "--"
    formatted = f"{value:.1f}".rstrip("0").rstrip(".")
    return f"{formatted.replace('.', ',')}%"


def _apply_acos_fill(cell: Any, acos_pct: float | None, spent: float, ads_orders: int) -> None:
    if acos_pct is not None:
        if acos_pct < 5:
            cell.fill = _FILL_GREEN
        elif acos_pct < 7:
            cell.fill = _FILL_YELLOW
        else:
            cell.fill = _FILL_RED
    elif spent > 0 and ads_orders == 0:
        cell.fill = _FILL_RED


def _apply_tacos_fill(cell: Any, tacos_pct: float | None, spent: float, total_orders: int) -> None:
    if tacos_pct is not None:
        if tacos_pct < 3:
            cell.fill = _FILL_GREEN
        elif tacos_pct < 5:
            cell.fill = _FILL_YELLOW
        else:
            cell.fill = _FILL_RED
    elif spent > 0 and total_orders == 0:
        cell.fill = _FILL_RED


def _write_daily_block_strip(
    ws: Any,
    start_row: int,
    month_dates: list[date],
    blocks: list[dict[str, Any]],
) -> int:
    row_cursor = start_row
    super_row = row_cursor
    dia_cell = ws.cell(row=super_row, column=1, value="Dia")
    dia_cell.fill = _FILL_DARK
    dia_cell.font = _FONT_WHITE_BOLD
    dia_cell.border = Border(right=_SIDE_WHITE_MEDIUM)

    w_col = 2
    for blk in blocks:
        start_col = w_col
        end_col = w_col + 4
        ws.merge_cells(start_row=super_row, start_column=start_col, end_row=super_row, end_column=end_col)
        mkt_fill, mkt_font = _marketplace_header_style(blk.get("channel_code"))
        header_cell = ws.cell(row=super_row, column=start_col, value=blk["header"])
        header_cell.alignment = Alignment(horizontal="center")
        header_cell.font = mkt_font
        for c in range(start_col, end_col + 1):
            c_cell = ws.cell(row=super_row, column=c)
            c_cell.fill = mkt_fill
            c_cell.border = Border(
                left=_SIDE_WHITE_MEDIUM if c == start_col else None,
                right=_SIDE_WHITE_MEDIUM if c == end_col else None,
            )
        w_col = end_col + 1
    row_cursor += 1

    sub_row = row_cursor
    sc = 2
    sub_labels = ["Gasto", "Vendas por Ads", "Vendas Totais", "ACOS", "TACOS"]
    for _ in blocks:
        for offset, lbl in enumerate(sub_labels):
            cell = ws.cell(row=sub_row, column=sc + offset, value=lbl)
            cell.font = _FONT_SUBHEADER
            cell.alignment = Alignment(horizontal="center")
        sc += 5
    row_cursor += 1

    data_start_row = row_cursor
    for d_idx, dt in enumerate(month_dates):
        row_fill = _FILL_WHITE if d_idx % 2 == 0 else _FILL_ROW_EVEN
        wd = _WEEKDAY_SHORT[_js_weekday_index(dt)]
        date_cell = ws.cell(row=row_cursor, column=1, value=f"{wd} {_format_dd_mm(dt)}")
        date_cell.fill = row_fill

        dc = 2
        for blk in blocks:
            day = blk["by_date"].get(dt)
            spent = float(day["spent"]) if day else 0.0
            ads_orders = int(day["ads_orders"]) if day else 0
            total_orders = int(day["total_orders"]) if day else 0
            ads_rev = float(day["ads_revenue"]) if day else 0.0
            tot_rev = float(day["total_revenue"]) if day else 0.0

            acos_dec = (
                day["acos"] / 100.0
                if day and day.get("acos") is not None
                else (spent / ads_rev if ads_rev > 0 else None)
            )
            tacos_dec = (
                day["tacos"] / 100.0
                if day and day.get("tacos") is not None
                else (spent / tot_rev if tot_rev > 0 else None)
            )

            for offset in range(5):
                cell = ws.cell(row=row_cursor, column=dc + offset)
                cell.fill = row_fill
                cell.alignment = Alignment(horizontal="center")

            c_spent = ws.cell(row=row_cursor, column=dc, value=spent)
            c_spent.number_format = _CURRENCY_FMT
            ws.cell(row=row_cursor, column=dc + 1, value=ads_orders)
            ws.cell(row=row_cursor, column=dc + 2, value=total_orders)

            c_acos = ws.cell(row=row_cursor, column=dc + 3, value=acos_dec if acos_dec is not None else "--")
            c_acos.number_format = _PCT_FMT
            _apply_acos_fill(
                c_acos,
                acos_dec * 100 if acos_dec is not None else None,
                spent,
                ads_orders,
            )

            c_tacos = ws.cell(row=row_cursor, column=dc + 4, value=tacos_dec if tacos_dec is not None else "--")
            c_tacos.number_format = _PCT_FMT
            _apply_tacos_fill(
                c_tacos,
                tacos_dec * 100 if tacos_dec is not None else None,
                spent,
                total_orders,
            )
            dc += 5
        row_cursor += 1

    data_end_row = row_cursor - 1
    tot_label = ws.cell(row=row_cursor, column=1, value="TOTAL DO MÊS")
    tot_label.fill = _FILL_SUMMARY
    tot_label.font = _FONT_BOLD

    tc = 2
    for blk in blocks:
        col_spent = get_column_letter(tc)
        col_ads = get_column_letter(tc + 1)
        col_tot = get_column_letter(tc + 2)

        for offset in range(5):
            cell = ws.cell(row=row_cursor, column=tc + offset)
            cell.fill = _FILL_SUMMARY
            cell.font = _FONT_BOLD
            cell.alignment = Alignment(horizontal="center")

        c_tot_spent = ws.cell(
            row=row_cursor,
            column=tc,
            value=f"=SUM({col_spent}{data_start_row}:{col_spent}{data_end_row})" if month_dates else blk["total_spent"],
        )
        c_tot_spent.number_format = _CURRENCY_FMT

        ws.cell(
            row=row_cursor,
            column=tc + 1,
            value=f"=SUM({col_ads}{data_start_row}:{col_ads}{data_end_row})" if month_dates else blk["total_ads_orders"],
        )
        ws.cell(
            row=row_cursor,
            column=tc + 2,
            value=f"=SUM({col_tot}{data_start_row}:{col_tot}{data_end_row})" if month_dates else blk["total_orders"],
        )

        tot_acos = blk["total_spent"] / blk["total_ads_revenue"] if blk["total_ads_revenue"] > 0 else None
        tot_tacos = blk["total_spent"] / blk["total_sales_revenue"] if blk["total_sales_revenue"] > 0 else None

        c_tot_acos = ws.cell(row=row_cursor, column=tc + 3, value=tot_acos if tot_acos is not None else "--")
        c_tot_acos.number_format = _PCT_FMT
        if tot_acos is not None:
            _apply_acos_fill(c_tot_acos, tot_acos * 100, blk["total_spent"], blk["total_ads_orders"])

        c_tot_tacos = ws.cell(row=row_cursor, column=tc + 4, value=tot_tacos if tot_tacos is not None else "--")
        c_tot_tacos.number_format = _PCT_FMT
        if tot_tacos is not None:
            _apply_tacos_fill(c_tot_tacos, tot_tacos * 100, blk["total_spent"], blk["total_orders"])

        tc += 5

    return row_cursor + 1


_FIXED_XLSX_TIMESTAMP = datetime(2000, 1, 1, 0, 0, 0)
_FIXED_ZIP_DATE_TIME = (2000, 1, 1, 0, 0, 0)


def _save_deterministic_xlsx(wb: openpyxl.Workbook) -> bytes:
    """Serialize the workbook with fixed metadata and ZIP timestamps.

    openpyxl otherwise stamps the current time into ``docProps/core.xml`` and
    every ZIP entry. Rebuilding the same export a second later (e.g. when the
    signed download URL is fetched after the metadata response) then produces
    different DEFLATE output and a different ``size_bytes``.
    """
    wb.properties.created = _FIXED_XLSX_TIMESTAMP
    wb.properties.modified = _FIXED_XLSX_TIMESTAMP
    raw = io.BytesIO()
    archive = zipfile.ZipFile(raw, "w", zipfile.ZIP_DEFLATED, allowZip64=True)
    ExcelWriter(wb, archive).save()

    normalized = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw.getvalue()), "r") as src, zipfile.ZipFile(
        normalized, "w", zipfile.ZIP_DEFLATED
    ) as dst:
        for item in src.infolist():
            fixed = zipfile.ZipInfo(item.filename, date_time=_FIXED_ZIP_DATE_TIME)
            fixed.compress_type = zipfile.ZIP_DEFLATED
            fixed.external_attr = item.external_attr
            dst.writestr(fixed, src.read(item.filename))
    return normalized.getvalue()


def build_ads_excel_bytes(
    *,
    active_data: list[dict[str, Any]],
    month_grid: list[dict[str, Any]],
    start_date: date,
    end_date: date,
    month_start: date,
    month_end: date,
) -> tuple[bytes, list[str]]:
    """Render the Ads Excel workbook replicating the frontend multi-tab template."""
    period_dates = _enumerate_dates(start_date, end_date)
    month_dates = _enumerate_dates(month_start, month_end)
    is_single_week_range = _is_single_mon_sun_week(start_date, end_date)

    wb = openpyxl.Workbook()
    ws_dados = wb.active
    ws_dados.title = "Dados"
    ws_dados.sheet_state = "hidden"

    day_options = [
        f"{_WEEKDAY_FULL[_js_weekday_index(dt)]} {_format_dd_mm(dt)}".strip()
        for dt in period_dates
    ]
    end_data_col = get_column_letter(2 + len(period_dates) * 7)

    for i, day_str in enumerate(day_options):
        ws_dados.cell(row=1, column=3 + i * 7, value=day_str)

    list_start_row = max(len(active_data), 1) + 4
    for i, day_str in enumerate(day_options):
        ws_dados.cell(row=list_start_row + i, column=1, value=day_str)
    list_end_row = list_start_row + len(day_options) - 1

    categories: dict[str, list[tuple[dict[str, Any], int]]] = {
        "Geral": [],
        "Shopee": [],
        "Mercado Livre": [],
        "TikTok": [],
    }

    for p_idx, row in enumerate(active_data):
        title = row["product_name"] or row["group_code"] or row["product_sku"]
        raw_mkt = row["marketplace"] or row["channel"] or "-"
        ws_dados.cell(row=p_idx + 2, column=1, value=title)
        ws_dados.cell(row=p_idx + 2, column=2, value=raw_mkt)

        day_by_date = row["days_by_date"]
        for d_idx, dt in enumerate(period_dates):
            day = day_by_date.get(dt)
            start_col = 3 + d_idx * 7
            if day:
                ws_dados.cell(row=p_idx + 2, column=start_col, value=float(day.spent or 0.0))
                ws_dados.cell(row=p_idx + 2, column=start_col + 1, value=int(day.orders_with_ads or 0))
                ws_dados.cell(row=p_idx + 2, column=start_col + 2, value=int(day.total_orders or 0))
                ws_dados.cell(
                    row=p_idx + 2,
                    column=start_col + 3,
                    value=float(day.acos) / 100.0 if day.acos is not None else "--",
                )
                ws_dados.cell(
                    row=p_idx + 2,
                    column=start_col + 4,
                    value=float(day.tacos) / 100.0 if day.tacos is not None else "--",
                )
                ws_dados.cell(row=p_idx + 2, column=start_col + 5, value=float(day.revenue or 0.0))
                ws_dados.cell(row=p_idx + 2, column=start_col + 6, value=float(day.total_sales_revenue or 0.0))
            else:
                ws_dados.cell(row=p_idx + 2, column=start_col, value=0.0)
                ws_dados.cell(row=p_idx + 2, column=start_col + 1, value=0)
                ws_dados.cell(row=p_idx + 2, column=start_col + 2, value=0)
                ws_dados.cell(row=p_idx + 2, column=start_col + 3, value="--")
                ws_dados.cell(row=p_idx + 2, column=start_col + 4, value="--")
                ws_dados.cell(row=p_idx + 2, column=start_col + 5, value=0.0)
                ws_dados.cell(row=p_idx + 2, column=start_col + 6, value=0.0)

        entry = (row, p_idx)
        categories["Geral"].append(entry)
        mkt_code = (raw_mkt or "").strip().upper()
        if mkt_code == "SHOPEE":
            categories["Shopee"].append(entry)
        elif mkt_code == "ML":
            categories["Mercado Livre"].append(entry)
        elif mkt_code == "TIKTOK":
            categories["TikTok"].append(entry)

    tab_colors = {
        "Shopee": "EE4D2D",
        "Mercado Livre": "FACC15",
        "TikTok": "111827",
    }
    headers = ["Produto", "Canal", "Gasto", "Vendas ADS", "Vendas Total", "ACOS", "TACOS"]
    weekly_start_col = 9
    weekly_headers = [
        "Produto",
        "Canal",
        "Gasto Total",
        "Vendas ADS",
        "Vendas Totais",
        "ACOS Médio",
        "TACOS Médio",
    ]

    for category_name, items in categories.items():
        ws = wb.create_sheet(title=category_name)
        if category_name in tab_colors:
            ws.sheet_properties.tabColor = tab_colors[category_name]

        if not items:
            ws.cell(row=1, column=1, value="Sem dados para este canal no período.")
            ws.column_dimensions["A"].width = 40
            continue

        sel_title = ws.cell(row=1, column=1, value="🔽 SELECIONE O DIA:")
        sel_title.font = Font(bold=True, size=12)
        sel_cell = ws.cell(row=1, column=2, value=day_options[0] if day_options else "")
        sel_cell.font = Font(bold=True, size=12, color="FF1D4ED8")
        sel_cell.fill = _FILL_SELECTOR

        if day_options:
            dv = DataValidation(
                type="list",
                formula1=f"=Dados!$A${list_start_row}:$A${list_end_row}",
                allow_blank=False,
                showErrorMessage=True,
                errorTitle="Dia inválido",
                error="Selecione um dia da lista.",
            )
            ws.add_data_validation(dv)
            dv.add(sel_cell)

        resumo_title = ws.cell(
            row=1,
            column=weekly_start_col,
            value="📊 RESUMO SEMANAL" if is_single_week_range else "📊 RESUMO DO PERÍODO",
        )
        resumo_title.font = Font(bold=True, size=14)

        cr = 3
        for idx, h in enumerate(headers):
            c = ws.cell(row=cr, column=idx + 1, value=h)
            c.font = _FONT_WHITE_BOLD
            c.fill = _FILL_DARK
            c.alignment = Alignment(horizontal="center")

        for idx, h in enumerate(weekly_headers):
            c = ws.cell(row=cr, column=weekly_start_col + idx, value=h)
            c.font = _FONT_WHITE_BOLD
            c.fill = _FILL_DARK
            c.alignment = Alignment(horizontal="center")

        ws.column_dimensions[get_column_letter(50)].hidden = True
        ws.column_dimensions[get_column_letter(51)].hidden = True

        w_total_spent = 0.0
        w_total_sales_ads = 0
        w_total_orders = 0
        w_total_ads_rev = 0.0
        w_total_rev = 0.0

        for p_idx, (row, original_index) in enumerate(items):
            row_num = cr + 1 + p_idx
            title = row["product_name"] or row["group_code"] or row["product_sku"]
            channel_val = row["marketplace"] or row["channel"] or "-"

            ws.cell(row=row_num, column=1, value=title)
            ws.cell(row=row_num, column=2, value=channel_val)

            match_formula = f"MATCH($B$1, Dados!$C$1:${end_data_col}$1, 0)"
            dados_row = original_index + 2
            c_spent = ws.cell(row=row_num, column=3, value=f"=OFFSET(Dados!$B{dados_row}, 0, {match_formula} + 0)")
            c_spent.number_format = _CURRENCY_FMT
            ws.cell(row=row_num, column=4, value=f"=OFFSET(Dados!$B{dados_row}, 0, {match_formula} + 1)")
            ws.cell(row=row_num, column=5, value=f"=OFFSET(Dados!$B{dados_row}, 0, {match_formula} + 2)")
            c_acos = ws.cell(row=row_num, column=6, value=f"=OFFSET(Dados!$B{dados_row}, 0, {match_formula} + 3)")
            c_acos.number_format = _PCT_FMT
            c_tacos = ws.cell(row=row_num, column=7, value=f"=OFFSET(Dados!$B{dados_row}, 0, {match_formula} + 4)")
            c_tacos.number_format = _PCT_FMT
            ws.cell(row=row_num, column=50, value=f"=OFFSET(Dados!$B{dados_row}, 0, {match_formula} + 5)")
            ws.cell(row=row_num, column=51, value=f"=OFFSET(Dados!$B{dados_row}, 0, {match_formula} + 6)")

            row_fill = _FILL_ROW_EVEN if p_idx % 2 == 0 else _FILL_ROW_ODD
            for c in range(1, 8):
                cell = ws.cell(row=row_num, column=c)
                cell.fill = row_fill
                if c >= 2:
                    cell.alignment = Alignment(horizontal="center")

            total_spent = float(row["weekly_spent"])
            total_sales = int(row["total_orders_with_ads"])
            total_orders = int(row["total_orders"])
            w_avg_acos = row["weekly_acos"]
            w_avg_tacos = row["weekly_tacos"]
            row_ads_rev = float(row["weekly_revenue"])
            row_tot_rev = float(row["weekly_total_sales_revenue"])

            w_total_spent += total_spent
            w_total_sales_ads += total_sales
            w_total_orders += total_orders
            w_total_ads_rev += row_ads_rev
            w_total_rev += row_tot_rev

            ws.cell(row=row_num, column=weekly_start_col, value=title)
            ws.cell(row=row_num, column=weekly_start_col + 1, value=channel_val)
            w_spent_cell = ws.cell(row=row_num, column=weekly_start_col + 2, value=total_spent)
            w_spent_cell.number_format = _CURRENCY_FMT
            ws.cell(row=row_num, column=weekly_start_col + 3, value=total_sales)
            ws.cell(row=row_num, column=weekly_start_col + 4, value=total_orders)
            w_acos_cell = ws.cell(
                row=row_num,
                column=weekly_start_col + 5,
                value=f"{w_avg_acos:.1f}%" if w_avg_acos is not None else "--",
            )
            w_tacos_cell = ws.cell(
                row=row_num,
                column=weekly_start_col + 6,
                value=f"{w_avg_tacos:.1f}%" if w_avg_tacos is not None else "--",
            )

            for c in range(weekly_start_col, weekly_start_col + 7):
                cell = ws.cell(row=row_num, column=c)
                cell.fill = row_fill
                if c >= weekly_start_col + 1:
                    cell.alignment = Alignment(horizontal="center")

            _apply_acos_fill(w_acos_cell, w_avg_acos, total_spent, total_sales)
            _apply_tacos_fill(w_tacos_cell, w_avg_tacos, total_spent, total_orders)

        last_data_row = cr + len(items)
        ws.conditional_formatting.add(
            f"F4:F{last_data_row}",
            FormulaRule(formula=["AND(ISNUMBER(F4), F4>=0, F4<0.05)"], fill=_FILL_GREEN, font=_FONT_BLACK),
        )
        ws.conditional_formatting.add(
            f"F4:F{last_data_row}",
            FormulaRule(formula=["AND(ISNUMBER(F4), F4>=0.05, F4<0.07)"], fill=_FILL_YELLOW, font=_FONT_BLACK),
        )
        ws.conditional_formatting.add(
            f"F4:F{last_data_row}",
            FormulaRule(formula=["AND(ISNUMBER(F4), F4>=0.07)"], fill=_FILL_RED, font=_FONT_BLACK),
        )
        ws.conditional_formatting.add(
            f"G4:G{last_data_row}",
            FormulaRule(formula=["AND(ISNUMBER(G4), G4>=0, G4<0.03)"], fill=_FILL_GREEN, font=_FONT_BLACK),
        )
        ws.conditional_formatting.add(
            f"G4:G{last_data_row}",
            FormulaRule(formula=["AND(ISNUMBER(G4), G4>=0.03, G4<0.05)"], fill=_FILL_YELLOW, font=_FONT_BLACK),
        )
        ws.conditional_formatting.add(
            f"G4:G{last_data_row}",
            FormulaRule(formula=["AND(ISNUMBER(G4), G4>=0.05)"], fill=_FILL_RED, font=_FONT_BLACK),
        )

        sum_row_num = last_data_row + 1
        ws.cell(row=sum_row_num, column=1, value="TOTAL DO DIA")
        c_sum_spent = ws.cell(row=sum_row_num, column=3, value=f"=SUM(C4:C{sum_row_num - 1})")
        c_sum_spent.number_format = _CURRENCY_FMT
        ws.cell(row=sum_row_num, column=4, value=f"=SUM(D4:D{sum_row_num - 1})")
        ws.cell(row=sum_row_num, column=5, value=f"=SUM(E4:E{sum_row_num - 1})")
        c_sum_acos = ws.cell(
            row=sum_row_num,
            column=6,
            value=f'=IF(SUM(AX4:AX{sum_row_num - 1})>0, SUM(C4:C{sum_row_num - 1})/SUM(AX4:AX{sum_row_num - 1}), "--")',
        )
        c_sum_acos.number_format = _PCT_FMT
        c_sum_tacos = ws.cell(
            row=sum_row_num,
            column=7,
            value=f'=IF(SUM(AY4:AY{sum_row_num - 1})>0, SUM(C4:C{sum_row_num - 1})/SUM(AY4:AY{sum_row_num - 1}), "--")',
        )
        c_sum_tacos.number_format = _PCT_FMT
        for c in range(1, 8):
            cell = ws.cell(row=sum_row_num, column=c)
            cell.fill = _FILL_SUMMARY
            cell.font = _FONT_BOLD
            if c >= 2:
                cell.alignment = Alignment(horizontal="center")

        ws.cell(
            row=sum_row_num,
            column=weekly_start_col,
            value="TOTAL DA SEMANA" if is_single_week_range else "TOTAL DO PERÍODO",
        )
        w_sum_spent = ws.cell(row=sum_row_num, column=weekly_start_col + 2, value=w_total_spent)
        w_sum_spent.number_format = _CURRENCY_FMT
        ws.cell(row=sum_row_num, column=weekly_start_col + 3, value=w_total_sales_ads)
        ws.cell(row=sum_row_num, column=weekly_start_col + 4, value=w_total_orders)
        g_avg_acos = (w_total_spent / w_total_ads_rev * 100) if w_total_ads_rev > 0 else 0.0
        g_avg_tacos = (w_total_spent / w_total_rev * 100) if w_total_rev > 0 else 0.0
        ws.cell(
            row=sum_row_num,
            column=weekly_start_col + 5,
            value=f"{g_avg_acos:.1f}%" if w_total_ads_rev > 0 else "--",
        )
        ws.cell(
            row=sum_row_num,
            column=weekly_start_col + 6,
            value=f"{g_avg_tacos:.1f}%" if w_total_rev > 0 else "--",
        )
        for c in range(weekly_start_col, weekly_start_col + 7):
            cell = ws.cell(row=sum_row_num, column=c)
            cell.fill = _FILL_SUMMARY
            cell.font = _FONT_BOLD
            if c >= weekly_start_col + 1:
                cell.alignment = Alignment(horizontal="center")

        w_cr = sum_row_num + 3
        det_title = ws.cell(
            row=w_cr,
            column=1,
            value="📊 DETALHAMENTO DA SEMANA" if is_single_week_range else "📊 DETALHAMENTO DIÁRIO DO PERÍODO",
        )
        det_title.font = Font(bold=True, size=14)
        w_cr += 2

        for chunk_idx in range(0, len(items), 3):
            if chunk_idx > 0:
                w_cr += 2
            chunk = items[chunk_idx : chunk_idx + 3]

            dia_hdr = ws.cell(row=w_cr, column=1, value="Dia")
            dia_hdr.fill = _FILL_DARK
            dia_hdr.font = _FONT_WHITE_BOLD
            dia_hdr.border = Border(right=_SIDE_WHITE_MEDIUM)

            w_col = 2
            for row, _ in chunk:
                start_col = w_col
                end_col = w_col + 4
                ws.merge_cells(start_row=w_cr, start_column=start_col, end_row=w_cr, end_column=end_col)
                title = row["product_name"] or row["group_code"] or row["product_sku"]
                raw_mkt = row["marketplace"] or row["channel"]
                mkt_label = _format_marketplace_label(raw_mkt)
                mkt_fill, mkt_font = _marketplace_header_style(raw_mkt)
                h_cell = ws.cell(row=w_cr, column=start_col, value=f"{title} — {mkt_label}")
                h_cell.alignment = Alignment(horizontal="center")
                h_cell.font = mkt_font
                for c in range(start_col, end_col + 1):
                    c_cell = ws.cell(row=w_cr, column=c)
                    c_cell.fill = mkt_fill
                    c_cell.border = Border(
                        left=_SIDE_WHITE_MEDIUM if c == start_col else None,
                        right=_SIDE_WHITE_MEDIUM if c == end_col else None,
                    )
                w_col = end_col + 1
            w_cr += 1

            sc = 2
            sub_labels = ["Gasto", "Vendas por Ads", "Vendas Totais", "ACOS", "TACOS"]
            for _ in chunk:
                for offset, lbl in enumerate(sub_labels):
                    cell = ws.cell(row=w_cr, column=sc + offset, value=lbl)
                    cell.font = _FONT_SUBHEADER
                    cell.alignment = Alignment(horizontal="center")
                sc += 5
            w_cr += 1

            for dt in period_dates:
                wd = _WEEKDAY_SHORT[_js_weekday_index(dt)]
                ws.cell(row=w_cr, column=1, value=f"{wd} {_format_dd_mm(dt)}")
                dc = 2
                for row, _ in chunk:
                    w_day = row["days_by_date"].get(dt)
                    if w_day:
                        c_sp = ws.cell(row=w_cr, column=dc, value=float(w_day.spent or 0.0))
                        c_sp.number_format = _CURRENCY_FMT
                        ws.cell(row=w_cr, column=dc + 1, value=int(w_day.orders_with_ads or 0))
                        ws.cell(row=w_cr, column=dc + 2, value=int(w_day.total_orders or 0))

                        c_ac = ws.cell(row=w_cr, column=dc + 3, value=_get_acos_display(w_day.acos))
                        _apply_acos_fill(
                            c_ac,
                            w_day.acos,
                            float(w_day.spent or 0.0),
                            int(w_day.orders_with_ads or 0),
                        )

                        c_tc = ws.cell(row=w_cr, column=dc + 4, value=_get_acos_display(w_day.tacos))
                        _apply_tacos_fill(
                            c_tc,
                            w_day.tacos,
                            float(w_day.spent or 0.0),
                            int(w_day.total_orders or 0),
                        )
                        for offset in range(5):
                            ws.cell(row=w_cr, column=dc + offset).alignment = Alignment(horizontal="center")
                    dc += 5
                w_cr += 1

        max_col = max(16, 1 + 3 * 5)
        for col_idx in range(1, max_col + 1):
            ws.column_dimensions[get_column_letter(col_idx)].width = 16
        ws.column_dimensions["A"].width = 28
        ws.column_dimensions[get_column_letter(weekly_start_col)].width = 28

    # === ABA "Mês - Por Canal" (01, 02, 03... do mês atual) ===
    month_label = f"{_MONTH_NAMES_PT[month_start.month - 1]} DE {month_start.year}"
    ws_mes_canal = wb.create_sheet(title="Mês - Por Canal")
    ws_mes_canal.sheet_properties.tabColor = "2563EB"
    canal_banner = ws_mes_canal.cell(
        row=1,
        column=1,
        value=f"📊 MÊS ATUAL POR CANAL — {month_label} ({_format_dd_mm(month_start)} a {_format_dd_mm(month_end)})",
    )
    canal_banner.font = Font(bold=True, size=14)

    channel_series_map: dict[str, dict[str, Any]] = {
        "ML": {
            "header": "Mercado Livre",
            "channel_code": "ML",
            "by_date": {},
            "total_spent": 0.0,
            "total_ads_orders": 0,
            "total_orders": 0,
            "total_ads_revenue": 0.0,
            "total_sales_revenue": 0.0,
        },
        "SHOPEE": {
            "header": "Shopee",
            "channel_code": "SHOPEE",
            "by_date": {},
            "total_spent": 0.0,
            "total_ads_orders": 0,
            "total_orders": 0,
            "total_ads_revenue": 0.0,
            "total_sales_revenue": 0.0,
        },
        "TIKTOK": {
            "header": "TikTok",
            "channel_code": "TIKTOK",
            "by_date": {},
            "total_spent": 0.0,
            "total_ads_orders": 0,
            "total_orders": 0,
            "total_ads_revenue": 0.0,
            "total_sales_revenue": 0.0,
        },
    }

    for row in month_grid:
        code = (row["marketplace"] or row["channel"] or "GLOBAL").strip().upper()
        if code not in channel_series_map:
            channel_series_map[code] = {
                "header": _format_marketplace_label(code),
                "channel_code": code,
                "by_date": {},
                "total_spent": 0.0,
                "total_ads_orders": 0,
                "total_orders": 0,
                "total_ads_revenue": 0.0,
                "total_sales_revenue": 0.0,
            }
        series = channel_series_map[code]
        series["total_spent"] += float(row["weekly_spent"])
        series["total_ads_orders"] += int(row["total_orders_with_ads"])
        series["total_orders"] += int(row["total_orders"])
        series["total_ads_revenue"] += float(row["weekly_revenue"])
        series["total_sales_revenue"] += float(row["weekly_total_sales_revenue"])

        for dt, d in row["days_by_date"].items():
            prev = series["by_date"].setdefault(
                dt,
                {"spent": 0.0, "ads_orders": 0, "total_orders": 0, "ads_revenue": 0.0, "total_revenue": 0.0},
            )
            prev["spent"] += float(d.spent or 0.0)
            prev["ads_orders"] += int(d.orders_with_ads or 0)
            prev["total_orders"] += int(d.total_orders or 0)
            prev["ads_revenue"] += float(d.revenue or 0.0)
            prev["total_revenue"] += float(d.total_sales_revenue or 0.0)

    channel_blocks = list(channel_series_map.values())
    canal_cursor = 3
    for i in range(0, len(channel_blocks), 3):
        if i > 0:
            canal_cursor += 2
        canal_cursor = _write_daily_block_strip(
            ws_mes_canal,
            canal_cursor,
            month_dates,
            channel_blocks[i : i + 3],
        )

    for col_idx in range(1, max(16, 1 + 3 * 5) + 1):
        ws_mes_canal.column_dimensions[get_column_letter(col_idx)].width = 16
    ws_mes_canal.column_dimensions["A"].width = 22

    # === ABA "Mês - Por Produto" (mesmo produto lado a lado: Shopee | TikTok | Mercado Livre) ===
    ws_mes_produto = wb.create_sheet(title="Mês - Por Produto")
    ws_mes_produto.sheet_properties.tabColor = "0D9488"
    prod_banner = ws_mes_produto.cell(
        row=1,
        column=1,
        value=f"📊 MÊS ATUAL POR PRODUTO — {month_label} ({_format_dd_mm(month_start)} a {_format_dd_mm(month_end)})",
    )
    prod_banner.font = Font(bold=True, size=14)

    rows_by_product: dict[str, list[dict[str, Any]]] = {}
    for row in month_grid:
        prod_name = row["product_name"] or row["group_code"] or row["product_sku"]
        rows_by_product.setdefault(prod_name, []).append(row)

    channel_order = ["SHOPEE", "TIKTOK", "ML"]
    ordered_products = sorted(rows_by_product.keys(), key=lambda s: s.lower())
    prod_cursor = 3
    if not ordered_products:
        ws_mes_produto.cell(row=3, column=1, value="Sem dados no mês atual.")
    else:
        for p_idx, prod_name in enumerate(ordered_products):
            if p_idx > 0:
                prod_cursor += 2
            prod_rows = sorted(
                rows_by_product[prod_name],
                key=lambda r: (
                    channel_order.index(r["marketplace"]) if r["marketplace"] in channel_order else 99,
                    _format_marketplace_label(r["marketplace"]).lower(),
                ),
            )
            product_blocks: list[dict[str, Any]] = []
            for row in prod_rows:
                code = (row["marketplace"] or row["channel"] or "GLOBAL").strip().upper()
                mkt_label = _format_marketplace_label(code)
                by_date = {
                    dt: {
                        "spent": float(d.spent or 0.0),
                        "ads_orders": int(d.orders_with_ads or 0),
                        "total_orders": int(d.total_orders or 0),
                        "ads_revenue": float(d.revenue or 0.0),
                        "total_revenue": float(d.total_sales_revenue or 0.0),
                        "acos": d.acos,
                        "tacos": d.tacos,
                    }
                    for dt, d in row["days_by_date"].items()
                }
                product_blocks.append(
                    {
                        "header": f"{prod_name} — {mkt_label}",
                        "channel_code": code,
                        "by_date": by_date,
                        "total_spent": float(row["weekly_spent"]),
                        "total_ads_orders": int(row["total_orders_with_ads"]),
                        "total_orders": int(row["total_orders"]),
                        "total_ads_revenue": float(row["weekly_revenue"]),
                        "total_sales_revenue": float(row["weekly_total_sales_revenue"]),
                    }
                )
            for i in range(0, len(product_blocks), 3):
                if i > 0:
                    prod_cursor += 2
                prod_cursor = _write_daily_block_strip(
                    ws_mes_produto,
                    prod_cursor,
                    month_dates,
                    product_blocks[i : i + 3],
                )

    for col_idx in range(1, max(16, 1 + 3 * 5) + 1):
        ws_mes_produto.column_dimensions[get_column_letter(col_idx)].width = 16
    ws_mes_produto.column_dimensions["A"].width = 22

    return _save_deterministic_xlsx(wb), wb.sheetnames


async def export_company_marketing_excel(
    db: AsyncSession,
    *,
    company_id: int,
    start_date: date | None = None,
    end_date: date | None = None,
    product_sku: str | None = None,
    channel: str | None = None,
    include_base64: bool = True,
) -> dict[str, Any]:
    """Build the multi-tab /marketing Ads Excel workbook for the company."""
    today = date.today()
    resolved_start = start_date or today
    resolved_end = end_date or resolved_start
    if resolved_start > resolved_end or (resolved_end - resolved_start).days >= MAX_PERIOD_DAYS:
        raise ValueError("Período inválido ou superior a 366 dias.")

    sku_clean = _normalize_optional_sku(product_sku)
    clean_channel = channel.strip().upper() if channel and channel.strip() else None
    if channel is not None and not clean_channel:
        raise ValueError("channel não pode estar vazio.")
    norm_channel = (AdsService._normalize_marketplace(clean_channel) or clean_channel) if clean_channel else None

    month_start = today.replace(day=1)
    month_end = (
        resolved_end
        if resolved_end > today and resolved_end.year == month_start.year and resolved_end.month == month_start.month
        else today
    )

    def _load_and_build(sm: SQLModelSession) -> tuple[bytes, list[str], int, int, dict[str, Any], dict[str, Any]]:
        raw_active = AdsService.get_weekly_grid_range(
            sm,
            company_id,
            resolved_start,
            resolved_end,
            product_sku=sku_clean,
        )
        if resolved_start == month_start and resolved_end == month_end:
            raw_month = raw_active
        else:
            raw_month = AdsService.get_weekly_grid_range(
                sm,
                company_id,
                month_start,
                month_end,
                product_sku=sku_clean,
            )

        active_data = _consolidate_range_rows(
            raw_active,
            resolved_start,
            resolved_end,
            norm_channel=norm_channel,
        )
        month_grid = _consolidate_range_rows(
            raw_month,
            month_start,
            month_end,
            norm_channel=norm_channel,
        )
        xlsx_bytes, sheet_names = build_ads_excel_bytes(
            active_data=active_data,
            month_grid=month_grid,
            start_date=resolved_start,
            end_date=resolved_end,
            month_start=month_start,
            month_end=month_end,
        )
        return (
            xlsx_bytes,
            sheet_names,
            len(active_data),
            len(month_grid),
            _summarize_consolidated_rows(active_data),
            _summarize_consolidated_rows(month_grid),
        )

    xlsx_bytes, sheet_names, rows_count, month_rows_count, period_summary, month_summary = await _run_sync_sqlmodel(
        db, _load_and_build
    )

    start_fmt = resolved_start.strftime("%d-%m")
    end_fmt = resolved_end.strftime("%d-%m")
    date_label = start_fmt if resolved_start == resolved_end else f"{start_fmt} a {end_fmt}"
    filename = f"Ads {date_label} Geral.xlsx"

    payload: dict[str, Any] = {
        "company_id": company_id,
        "filename": filename,
        "mime_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "size_bytes": len(xlsx_bytes),
        "period": {
            "start": resolved_start.isoformat(),
            "end": resolved_end.isoformat(),
            "inclusive": True,
        },
        "current_month_period": {
            "start": month_start.isoformat(),
            "end": month_end.isoformat(),
            "inclusive": True,
        },
        "channel": norm_channel or "ALL",
        "sku": sku_clean,
        "sheets": sheet_names,
        "rows_count": rows_count,
        "month_rows_count": month_rows_count,
        "period_summary": period_summary,
        "current_month_summary": month_summary,
        "xlsx_bytes": xlsx_bytes,
        "read_only": True,
    }
    if include_base64:
        payload["file_base64"] = base64.b64encode(xlsx_bytes).decode("ascii")
    return payload
