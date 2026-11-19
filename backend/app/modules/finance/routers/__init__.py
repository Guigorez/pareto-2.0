"""Package containing modular sub-routers for the finance module."""

from .postings import router as postings_router
from .categories import router as categories_router
from .dre import router as dre_router
from .boletos import router as boletos_router
from .patrimonio import router as patrimonio_router

__all__ = [
    "postings_router",
    "categories_router",
    "dre_router",
    "boletos_router",
    "patrimonio_router",
]
