"""Backward-compatible facade for modular XLSX builders under app.modules.reports.xlsx."""

from app.modules.reports.xlsx import (
    _fetch_remote_image_bytes,
    _populate_spare_parts_sheet,
    _prefetched_images_ctx,
    generate_commercial_invoice_xlsx,
    generate_mold_invoice_xlsx,
    generate_operation_summary_xlsx,
    generate_packing_list_xlsx,
    generate_proforma_invoice_xlsx,
    generate_spare_parts_xlsx,
    generate_unit_cost_xlsx,
    is_safe_public_url,
)

__all__ = [
    "_fetch_remote_image_bytes",
    "_populate_spare_parts_sheet",
    "_prefetched_images_ctx",
    "generate_commercial_invoice_xlsx",
    "generate_mold_invoice_xlsx",
    "generate_operation_summary_xlsx",
    "generate_packing_list_xlsx",
    "generate_proforma_invoice_xlsx",
    "generate_spare_parts_xlsx",
    "generate_unit_cost_xlsx",
    "is_safe_public_url",
]
