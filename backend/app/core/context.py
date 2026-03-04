from contextvars import ContextVar
from typing import Optional

# Holds the active company dict for the current request context
company_context: ContextVar[Optional[dict]] = ContextVar("company_context", default=None)
