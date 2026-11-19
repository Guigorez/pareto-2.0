"""
Finance Module Aggregator Router.
Composes modular sub-routers:
- postings: CRUD, recurrence, comments, audit
- categories: categories and DRE subcategories
- dre: income statement, comparative, period closing & approvals
- boletos: upload, parsing, and attachment serving
"""

from fastapi import APIRouter

from .routers.boletos import router as boletos_router
from .routers.categories import router as categories_router
from .routers.dre import router as dre_router
from .routers.patrimonio import router as patrimonio_router
from .routers.postings import router as postings_router

router = APIRouter()

router.include_router(postings_router)
router.include_router(categories_router)
router.include_router(dre_router)
router.include_router(boletos_router)
router.include_router(patrimonio_router)

__all__ = ["router"]
