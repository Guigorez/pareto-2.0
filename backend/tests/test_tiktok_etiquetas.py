from unittest.mock import AsyncMock, patch, MagicMock
import datetime
import pytest
from app.modules.finance.marketplace.services import MarketplaceService, _PROCESSOR_MAP
from app.modules.finance.marketplace.processors.tiktok import TikTokProcessor
from app.modules.purchase.router_etiquetas import exportar_etiquetas


SAMPLE_TIKTOK_CSV = """Order ID,Package ID,Order Status,Order Substatus,Cancelation/Return Type,Normal or Pre-order,SKU ID,Seller SKU,Product Name,Variation,Product Category,Quantity,Sku Quantity of return,SKU Unit Original Price,SKU Subtotal Before Discount,SKU Platform Discount,SKU Seller Discount,SKU Subtotal After Discount,Shipping Fee After Discount,Original Shipping Fee,Shipping Fee Seller Discount,Shipping Fee Platform Discount,Payment platform discount,Order Amount,Payment Method,Order Refund Amount,Cancel By,Cancel Reason,Created Time,Paid Time,RTS Time,Shipped Time,Delivered Time,Cancelled Time,Fulfillment Type,Warehouse Name,Tracking ID,Delivery Option Type,Delivery Option,Weight(kg),Shipping Provider Name,Buyer Username,CPF Number,CPF Name,Recipient,Phone #,Street Name,Street Number,Neighborhood,House Name or Number,City,State,Country,Zipcode,Shipping Information,Invoice Status,Buyer Message,Seller Note,Order Channel,Creator Handle
Platform unique order ID.,The order's Package ID,Current order status.,,The filed to explain the order is in cancellation or in return/refund.,,Platform SKU ID.,Seller sku input by the seller in the product system.,Platform product name.,Platform SKU variation,SKU's product category.,SKU sold quantity in the order.,SKU returned quantity in the order.,1 SKU original price.,It equals to SKU Unit Original Price * Sku Quantity.,Total platform discount in this SKU ID.,Total seller discount in this SKU ID.,It equals SKU Subtotal Before Discount - SKU Platform Discount - SKU Seller Discount.,It equals to Original Shipping Fee - Shipping Fee Seller Discount - Shipping Fee Platform Discount.,The order's original shipping fee.,The order's  shipping fee discount from the seller.,The order's  shipping fee discount from the platform.,"The discount provided by a third-party payment platform, which the buyer used to place the order.",Order total amount paid by the buyer.,The order's payment method.,Order total refund amount of all returned SKUs.,The order is cancelled by whom.,The order cancel reason.,Order created time.,Order paid time.,The time when the seller clicks 'arrange shipment'.,The time when the order status changes to In Transit.,The time when the order status changes to Delivered.,The time when the order status changes to Cancelled.,,,The order's tracking number.,,The order's delivery option.,,The order's shipping provider name.,,,,,,,,,,,,,,,,,,,
5.8684184896625216e+17,1.2164413691501297e+18,A ser enviado,Aguardando coleta,,Normal,1.7377877830081265e+18,5012,Air Fryer 2.5L RA311M 1000W,127V,Fritadeiras,1,0,"BRL 158,90","BRL 158,90","BRL 0,00","BRL 0,00","BRL 158,90","BRL 0,00","BRL 26,39","BRL 0,00","BRL 26,39",,"BRL 158,90",Pix,,,,10/28/2026 1:37:53 PM,10/28/2026 1:38:46 PM,10/28/2026 1:44:12 PM,,,,Fulfillment by seller,Lisalog,630721705,Shipped via platform,Entrega padrão,2.5,Jadlog BR 4PL,nathaliakelly00,9340105605,NATHALIA KELLY OLIVEIRA MAGALHAES,nathalia Kelly,(+55)319******41,Rua Portugal,321,Nações Unidas,casa,Sabará,MG,Brasil,34590360,"nathalia Kelly
(+55)319******41
Rua Portugal 321 Nações Unidas casa
Sabará, MG
34590360
Brasil",NF-e valid,,,Videos,julia_menezes019
5.8684640176167488e+17,1.2164758609595284e+18,A ser enviado,Aguardando coleta,,Normal,1.737787783008192e+18,5013,Air Fryer 2.5L RA311M 1000W,220V,Fritadeiras,1,0,"BRL 158,90","BRL 158,90","BRL 23,84","BRL 0,00","BRL 135,06","BRL 8,39","BRL 26,39","BRL 0,00","BRL 18,00",,"BRL 143,45",Pix,,,,10/28/2026 11:21:15 PM,10/28/2026 11:22:37 PM,10/28/2026 11:26:37 PM,,,,Fulfillment by seller,Lisalog,630822400,Shipped via platform,Entrega padrão,2.5,Jadlog BR 4PL,larissamatosnery,7608752513,LARISSA DE MATOS SOUZA NERY,larissamatosnery,(+55)759******77,rua travessa 18 de maio,88,oriente,casa,Itaberaba,BA,Brasil,46880000,"larissamatosnery
(+55)759******77
rua travessa 18 de maio 88 oriente casa
Itaberaba, BA
46880000
Brasil",NF-e valid,,,Product cards,
"""


def test_detect_marketplace_tiktok():
    raw_bytes = SAMPLE_TIKTOK_CSV.encode("utf-8")
    detected = MarketplaceService.detect_marketplace(raw_bytes, "pedidos_tiktok_2026-10.csv")
    assert detected == "tiktok"
    assert "tiktok" in _PROCESSOR_MAP
    assert _PROCESSOR_MAP["tiktok"] is TikTokProcessor


def test_tiktok_processor_metrics_and_cleaning():
    processor = TikTokProcessor()
    raw_bytes = SAMPLE_TIKTOK_CSV.encode("utf-8")
    df = processor.process_file(raw_bytes, "pedidos_tiktok.csv")

    assert not df.empty
    assert len(df) == 2
    assert "Id do Pedido Unificado" in df.columns
    assert "Produto" in df.columns
    assert "SKU" in df.columns
    assert "Tracking ID" in df.columns

    # Verifica valores
    assert df.iloc[0]["Id do Pedido Unificado"] == "5.8684184896625216e+17"
    assert df.iloc[0]["Tracking ID"] == "630721705"
    assert df.iloc[0]["Produto"] == "Air Fryer 2.5L RA311M 1000W"
    assert df.iloc[0]["SKU"] == "5012"
    assert df.iloc[0]["faturamento"] == 158.90
    assert df.iloc[0]["frete"] == 0.0

    assert df.iloc[1]["Id do Pedido Unificado"] == "5.8684640176167488e+17"
    assert df.iloc[1]["Tracking ID"] == "630822400"
    assert df.iloc[1]["SKU"] == "5013"
    assert df.iloc[1]["faturamento"] == 143.45
    assert df.iloc[1]["frete"] == 8.39
    assert df.iloc[1]["MarketPlace"] == "TikTok"


@pytest.mark.asyncio
async def test_exportar_etiquetas_tiktok():
    raw_bytes = SAMPLE_TIKTOK_CSV.encode("utf-8")
    
    mock_request = MagicMock()
    mock_request.state.company = {"id": 2, "slug": "novoon"}
    
    upload_file = MagicMock()
    upload_file.filename = "tiktok_orders.csv"
    upload_file.read = AsyncMock(return_value=raw_bytes)
    
    mock_db = AsyncMock()
    mock_db_res = MagicMock()
    mock_db_res.scalars.return_value.all.return_value = []
    mock_db.execute.return_value = mock_db_res
    
    mock_erp_rows = [
        {
            "SEUPEDIDO": "586841848966252104",
            "Número": "12959",
            "Origem": "TIKTOK",
            "Data": datetime.datetime(2026, 10, 28, 13, 37, 53),
            "Nome Cliente": "NATHALIA KELLY OLIVEIRA MAGALHAES",
            "Mktp Envio": "AWAITING_SHIPMENT",
            "has_etiquetas_log": 0,
            "NF_DT_EMISSAO": datetime.datetime(2026, 10, 28, 14, 0, 0),
            "LOGISTICA": 201,
            "COD_RASTREAMENTO": "630721705",
        },
        {
            "SEUPEDIDO": "586846401761674822",
            "Número": "12988",
            "Origem": "TIKTOK",
            "Data": datetime.datetime(2026, 10, 28, 23, 21, 15),
            "Nome Cliente": "LARISSA DE MATOS SOUZA NERY",
            "Mktp Envio": "AWAITING_SHIPMENT",
            "has_etiquetas_log": 1,
            "NF_DT_EMISSAO": datetime.datetime(2026, 10, 28, 9, 30, 0),
            "LOGISTICA": 201,
            "COD_RASTREAMENTO": "630822400",
        }
    ]
    
    with patch("app.modules.purchase.router_etiquetas.require_procurement_capability", new_callable=AsyncMock), \
         patch("app.core.erp_gateway.query_rows", return_value=mock_erp_rows):
        
        response = await exportar_etiquetas(request=mock_request, file=upload_file, db=mock_db)
        
        assert response["total_uploaded"] == 2
        assert response["total_records"] == 2
        assert len(response["missing_ids"]) == 0
        assert len(response["records"]) == 2
        
        rec1 = response["records"][0]
        assert rec1["Número"] == "12959"
        assert rec1["Origem"] == "TIKTOK"
        assert rec1["Bloco"] == "Tarde"
        assert rec1["has_etiquetas_log"] == 0
        assert rec1["Nome Cliente"] == "NATHALIA KELLY OLIVEIRA MAGALHAES"
        
        rec2 = response["records"][1]
        assert rec2["Número"] == "12988"
        assert rec2["Origem"] == "TIKTOK"
        assert rec2["Bloco"] == "Manhã"
        assert rec2["has_etiquetas_log"] == 1


def test_tiktok_processor_xlsx_structure():
    import io
    import openpyxl

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "OrderSKUList"

    # Header
    ws.append(["Order ID", "Package ID", "Order Status", "Seller SKU", "Product Name", "Tracking ID", "Order Amount", "Shipping Fee After Discount", "SKU Platform Discount", "SKU Seller Discount"])
    # TikTok metadata row
    ws.append(["Platform unique order ID.", "The order's Package ID", "Current order status.", "Seller sku", "Platform product name.", "The order's tracking number.", "Order total amount", "Fee", "Discount", "Discount"])
    # Data row
    ws.append(["586975273840051765", "1216441369150129736", "A ser enviado", "5012", "Air Fryer 2.5L", "632126780", "BRL 165,24", "BRL 0,00", "BRL 0,00", "BRL 0,00"])

    buf = io.BytesIO()
    wb.save(buf)
    file_bytes = buf.getvalue()

    proc = TikTokProcessor()
    df = proc.process_file(file_bytes, "Para enviar pedido-2026-11-05.xlsx")

    assert not df.empty
    assert len(df) == 1
    assert "Id do Pedido Unificado" in df.columns
    assert "Tracking ID" in df.columns
    assert df.iloc[0]["Id do Pedido Unificado"] == "586975273840051765"
    assert df.iloc[0]["Tracking ID"] == "632126780"
    assert df.iloc[0]["Produto"] == "Air Fryer 2.5L"
    assert df.iloc[0]["faturamento"] == 165.24


@pytest.mark.asyncio
async def test_exportar_etiquetas_does_not_fallback_to_other_tenant():
    raw_bytes = SAMPLE_TIKTOK_CSV.encode("utf-8")
    
    # User is in animoshop tenant
    mock_request = MagicMock()
    mock_request.state.company = {"id": 1, "slug": "animoshop", "name": "AnimoShop Dev"}
    
    upload_file = MagicMock()
    upload_file.filename = "tiktok_orders.xlsx"
    upload_file.read = AsyncMock(return_value=raw_bytes)
    
    mock_db = AsyncMock()
    mock_novoon_company = MagicMock()
    mock_novoon_company.erp_server = "erp.ambarxcall.com.br"
    mock_novoon_company.erp_database = "AmbarNovoOn"
    mock_novoon_company.erp_user = "novoon"
    mock_novoon_company.erp_password = "pwd"
    
    # execute mock
    mock_exec_res = MagicMock()
    mock_exec_res.scalar_one_or_none.return_value = mock_novoon_company
    mock_exec_res.scalars.return_value.all.return_value = []
    mock_db.execute.return_value = mock_exec_res
    
    # First query (animoshop) returns [], fallback query (novoon) returns rows
    mock_erp_rows = [
        {
            "SEUPEDIDO": "586841848966252104",
            "Número": "13240",
            "Origem": "TIKTOK",
            "Data": datetime.datetime(2026, 11, 5, 10, 0, 0),
            "Nome Cliente": "CLIENTE NOVOON",
            "Mktp Envio": "AWAITING_SHIPMENT",
            "has_etiquetas_log": 0,
            "NF_DT_EMISSAO": datetime.datetime(2026, 11, 5, 11, 0, 0),
            "LOGISTICA": 201,
            "COD_RASTREAMENTO": "632126780",
        }
    ]
    
    query_calls = []
    def fake_query_rows(sql, params, creds=None):
        query_calls.append(creds)
        if creds is not None:
            return mock_erp_rows
        return []

    with patch("app.modules.purchase.router_etiquetas.require_procurement_capability", new_callable=AsyncMock), \
         patch("app.core.erp_gateway.query_rows", side_effect=fake_query_rows):
        
        response = await exportar_etiquetas(request=mock_request, file=upload_file, db=mock_db)
        
        # Tenant isolation: when the active company has no rows, never query
        # another company's ERP credentials as a fallback.
        assert response["total_records"] == 0
        assert response["records"] == []
        assert query_calls
        assert all(creds is None for creds in query_calls)
