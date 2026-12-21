"""Parse Shopee exports without retaining buyer identifying information."""

from collections import Counter
from datetime import date, datetime
from io import BytesIO
import re
import unicodedata

from fastapi import HTTPException
from openpyxl import load_workbook


def _normal(value):
    text = unicodedata.normalize("NFKD", str(value or "").strip().lower())
    return "".join(c for c in text if not unicodedata.combining(c))


def _matches(actual, expected):
    # Some Shopee exports contain U+FFFD in the cell content itself. Treat
    # each replacement run as an unknown sequence, rather than assuming an encoding.
    pattern = ".*".join(re.escape(part) for part in _normal(actual).split("\ufffd"))
    return re.fullmatch(pattern, _normal(expected)) is not None


def _value(row, *names):
    for name in names:
        for key, value in row.items():
            if _matches(key, name) and _text(value) is not None:
                return value
    return None


def _text(value):
    if value is None:
        return None
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    result = str(value).strip()
    return result if result and result != "-" else None


def _number(value):
    if value is None or value == "":
        return None


    if isinstance(value, (int, float)):
        return float(value)
    raw = str(value).strip().replace("R$", "").replace(" ", "")
    if "," in raw:
        raw = raw.replace(".", "").replace(",", ".")
    try:
        return float(raw)
    except ValueError:
        return None


def _order_paid_amount(row):
    values = [_number(_value(row, name)) for name in (
        "Valor pago pelo comprador", "Subtotal do produto", "Preço acordado", "Valor Total"
    )]
    # Preserve column priority except when zero masks a positive item value.
    has_positive = any(v is not None and v > 0 for v in values)
    return next((v for v in values if v is not None and (v != 0 or not has_positive)), None)


def _date(value):
    if isinstance(value, datetime):
        return value.replace(tzinfo=None)
    if isinstance(value, date):
        return datetime.combine(value, datetime.min.time())
    try:
        return datetime.fromisoformat(str(value).strip()) if value else None
    except ValueError:
        return None


def _reason_is(reason, expected):
    if not reason:
        return False
    # Order exports wrap the reason in a longer cancellation explanation.
    fragment = re.split(r"motivo\s*:\s*", reason, flags=re.IGNORECASE)[-1]
    return _matches(fragment.split(".")[0].strip(), expected)


def expects_physical_return(sources, solution, status, cancellation):
    if "failed_delivery" in sources or _reason_is(cancellation, "Entrega mal sucedida"):
        return True
    return bool(solution and _matches(solution, "Retorno e Reembolso") and not
                (status and _matches(status, "Solicitação cancelada pelo comprador")))


def parse_shopee(data: bytes):
    """Return source type, parsed records and ignored pre-shipment counts.

    Files are read by signature, not extension: Shopee sometimes serves OOXML
    under an .xls name. BIFF and malformed files are deliberately rejected.
    """
    if not data.startswith(b"PK\x03\x04"):
        raise HTTPException(422, "Arquivo inválido ou formato XLS legado não suportado; envie uma planilha OOXML.")
    try:
        workbook = load_workbook(BytesIO(data), data_only=True, read_only=False)
        values = iter(workbook.active.values)
        headers = next(values)
    except Exception as exc:
        raise HTTPException(422, "Planilha vazia ou corrompida.") from exc
    headers = [str(value or "").strip() for value in headers]
    has = lambda name: any(_matches(h, name) for h in headers)
    if not has("ID do pedido"):
        raise HTTPException(422, "Layout Shopee desconhecido: ID do pedido ausente.")
    if has("ID da Devolução") and has("Solução para Retorno e Reembolso"):
        source = "return_refund"
    elif has("Estado de Entrega Não Concluída"):
        source = "failed_delivery"
    elif has("Cancelar Motivo"):
        source = "cancelled"
    else:
        raise HTTPException(422, "Layout de planilha Shopee desconhecido.")
    records, skipped = [], Counter()
    total = 0
    for values_row in values:
        if not any(v is not None and str(v).strip() for v in values_row):
            continue
        total += 1
        row = dict(zip(headers, values_row))
        get = lambda *names: _value(row, *names)
        reason = _text(get("Motivo da Devolução", "Cancelar Motivo"))
        shipped = _date(get("Tempo de Envio"))
        returned = _number(get("Returned quantity", "Quantidade de Devoluções")) or 0
        if source == "cancelled" and not (shipped or returned > 0 or _reason_is(reason, "Entrega mal sucedida") or _reason_is(reason, "Pacote perdido em trânsito")):
            skipped[reason or "Não informado"] += 1
            continue
        order_id = _text(get("ID do pedido"))
        sku = _text(get("SKU da Variação", "Número de referência SKU", "SKU principal", "Nº de referência do SKU principal"))
        if not order_id or not sku:
            raise HTTPException(422, f"Linha {total + 1}: pedido ou SKU ausente.")
        solution = _text(get("Solução para Retorno e Reembolso"))
        status = _text(get("Status da Devolução / Reembolso"))
        cancellation = reason if source == "cancelled" else None
        physical = expects_physical_return({source}, solution, status, cancellation)
        records.append({
            "order_id": order_id, "return_id": _text(get("ID da Devolução")), "sku": sku,
            "parent_sku": _text(get("SKU principal", "Nº de referência do SKU principal")),
            "product_name": _text(get("Nome do Produto")), "variation_name": _text(get("Nome da variação")),
            "quantity": int(_number(get("Quantidade")) or returned or 1), "returned_quantity": int(returned),
            "expects_physical_return": physical, "shopee_order_status": _text(get("Status do pedido")),
            "shopee_return_status": status, "shopee_solution": solution,
            "shopee_failed_delivery_status": _text(get("Estado de Entrega Não Concluída")),
            "shopee_return_reason": reason if source == "return_refund" else None,
            "cancellation_reason": cancellation, "buyer_return_notes": _text(get("Observações da Devolução", "Observação do comprador")),
            "logistics_responsibility": _text(get("Responsabilidade Logística")),
            "outbound_tracking_code": _text(get("Número de rastreamento", "Número de rastreio")),
            "return_tracking_code": _text(get("Número de rastreamento de devolução")),
            "return_shipping_option": _text(get("Opção de envio de devolução")),
            "return_tracking_status": _text(get("Status de rastreamento de devolução")),
            "order_created_at": _date(get("Data de criação do pedido")), "shipped_at": shipped,
            "return_requested_at": _date(get("Tempo de envio de devolução")),
            "return_delivered_at": _date(get("Tempo de entrega de devolução concluída")),
            "seller_action_due_at": _date(get("Ação do Vendedor solicitada até")),
            "refund_amount": _number(get("Quantia total de reembolsos")),
            "order_paid_amount": _order_paid_amount(row),
            "compensation_amount": _number(get("Valor de compensação")),
        })
    if not total:
        raise HTTPException(422, "Planilha sem linhas de dados.")
    return {"source_type": source, "total_rows": total, "items": records, "skipped_summary": dict(skipped)}
