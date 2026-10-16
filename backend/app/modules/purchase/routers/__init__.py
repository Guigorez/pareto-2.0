"""Modular sub-routers for purchase operations."""

from .items import router as items_router
from .documents import router as documents_router
from .notes import router as notes_router

__all__ = ["items_router", "documents_router", "notes_router"]
