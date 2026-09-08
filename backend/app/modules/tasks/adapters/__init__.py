"""Domain reading adapters for task operational resources."""

from app.modules.tasks.adapters.finance_adapter import (
    actor_can_view_finance,
    resolve_financial_period,
    resolve_financial_posting,
)
from app.modules.tasks.adapters.procurement_adapter import (
    actor_can_view_purchases,
    resolve_purchase_operation,
)

__all__ = [
    "actor_can_view_finance",
    "resolve_financial_period",
    "resolve_financial_posting",
    "actor_can_view_purchases",
    "resolve_purchase_operation",
]

