"""Realtime transport for purchase operation conversations."""

from app.core.realtime import RealtimeHub


OPERATION_CHAT_CHANNEL = "purchase_operation_chat"
operation_chat_hub = RealtimeHub()


def operation_chat_key(company_id: int, operation_id: int) -> str:
    return f"{OPERATION_CHAT_CHANNEL}:{company_id}:{operation_id}"

