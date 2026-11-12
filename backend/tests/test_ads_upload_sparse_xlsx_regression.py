import io
import zipfile
from types import SimpleNamespace
from unittest.mock import MagicMock

from app.modules.sales.ads_upload_service import AdsUploadService


def _sparse_shopee_xlsx() -> bytes:
    strings = [
        "Periodo: 15/10/2026 - 15/10/2026",
        "#",
        "Nome do Anuncio",
        "Status",
        "ID do produto",
        "Impressoes",
        "Cliques",
        "Despesas",
        "GMV",
        "1",
        "Em andamento",
        "1001",
        "3000",
        "80",
        "30,00",
        "450,00",
    ]

    def cell(reference: str, index: int) -> str:
        return f'<c r="{reference}" t="s"><v>{index}</v></c>'

    rows = [
        f'<row r="1">{cell("A1", 0)}</row>',
        "<row r=\"2\">"
        + "".join(cell(f"{column}2", index) for column, index in zip("ABCDEFGH", range(1, 9)))
        + "</row>",
        # Shopee may omit a blank B3 cell; the remaining cells retain their Excel coordinates.
        "<row r=\"3\">"
        + "".join(
            cell(reference, index)
            for reference, index in zip(("A3", "C3", "D3", "E3", "F3", "G3", "H3"), range(9, 16))
        )
        + "</row>",
    ]
    sheet = (
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f"<sheetData>{''.join(rows)}</sheetData></worksheet>"
    )
    shared = (
        '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        + "".join(f"<si><t>{value}</t></si>" for value in strings)
        + "</sst>"
    )

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("xl/sharedStrings.xml", shared)
        archive.writestr("xl/worksheets/sheet1.xml", sheet)
    return buffer.getvalue()


def test_sparse_xlsx_cells_keep_product_id_aligned_and_match_catalog_sku():
    session = MagicMock()
    query = MagicMock()
    session.query.return_value = query
    query.filter.return_value = query
    query.first.return_value = None
    query.all.side_effect = [
        [SimpleNamespace(shopee_product_id="1001", product_sku="SKU-1001")],
        [],
        [],
        [],
    ]

    preview = AdsUploadService.preview_shopee_file(
        session=session,
        company_id=1,
        content=_sparse_shopee_xlsx(),
        filename="synthetic_sparse.xlsx",
    )

    assert preview["summary"]["matched_rows_count"] == 1
    assert preview["summary"]["unmapped_rows_count"] == 0
    assert preview["matches"][0]["shopee_product_id"] == "1001"
    assert preview["matches"][0]["product_sku"] == "SKU-1001"
    session.add.assert_not_called()
    session.commit.assert_not_called()
    session.flush.assert_not_called()
