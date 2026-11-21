from contextvars import ContextVar
from datetime import datetime
import io
import ipaddress
import os
import socket
from typing import Dict, Optional
from urllib.parse import urlparse

import httpx

from openpyxl import Workbook
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont
from openpyxl.drawing.image import Image as OpenpyxlImage
from openpyxl.drawing.spreadsheet_drawing import AnchorMarker, OneCellAnchor, XDRPositiveSize2D
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.styles.colors import Color
from openpyxl.utils.units import pixels_to_EMU
from PIL import Image as PILImage

__all__ = [
    "ACCENT_COLOR",
    "Alignment",
    "AnchorMarker",
    "Border",
    "CellRichText",
    "Color",
    "Font",
    "HEADER_TEXT_COLOR",
    "InlineFont",
    "OneCellAnchor",
    "OpenpyxlImage",
    "PILImage",
    "PRIMARY_COLOR",
    "PatternFill",
    "ROW_ALT_BG",
    "Side",
    "TextBlock",
    "Workbook",
    "XDRPositiveSize2D",
    "_apply_header_style",
    "_apply_section_style",
    "_create_base_workbook",
    "_fetch_remote_image_bytes",
    "_prefetched_images_ctx",
    "_set_column_width",
    "datetime",
    "io",
    "is_safe_public_url",
    "os",
    "pixels_to_EMU",
]

# Optional per-request cache populated asynchronously by reports/router.py
_prefetched_images_ctx: ContextVar[Optional[Dict[str, bytes]]] = ContextVar(
    "xlsx_prefetched_images", default=None
)


def is_safe_public_url(url: str) -> bool:
    """Reject non-HTTP(S) schemes and private/loopback/link-local hosts (SSRF guard)."""
    try:
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            return False
        host = parsed.hostname.strip().lower()
        if host in ("localhost", "localhost.localdomain") or host.endswith(".local"):
            return False
        for info in socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80)):
            ip = ipaddress.ip_address(info[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved:
                return False
        return True
    except Exception:
        return False


def _fetch_remote_image_bytes(photo_url: str, timeout: float = 5.0) -> Optional[bytes]:
    cache = _prefetched_images_ctx.get()
    if cache is not None and photo_url in cache:
        return cache[photo_url]
    if not is_safe_public_url(photo_url):
        return None
    resp = httpx.get(
        photo_url,
        headers={"User-Agent": "Mozilla/5.0"},
        timeout=timeout,
        follow_redirects=False,
    )
    return resp.content if resp.status_code == 200 else None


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
            except (AttributeError, TypeError, ValueError):
                pass
        ws.column_dimensions[column].width = min(max_length + 2, 50)

def _create_base_workbook():
    wb = Workbook()
    ws = wb.active
    return wb, ws

