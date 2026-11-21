"""
Base Agent Interface
====================
Abstract interface for domain specialist agents under Guilhermina (and future Nala).
"""

from abc import ABC, abstractmethod
from typing import Any, Dict
from sqlalchemy.ext.asyncio import AsyncSession


class BaseAgent(ABC):
    """
    Standard interface for domain specialist agents.
    """

    def __init__(self, name: str, role: str):
        self.name = name
        self.role = role

    @abstractmethod
    async def analyze(self, session: AsyncSession, company_id: int, **kwargs) -> Dict[str, Any]:
        """
        Executes domain analysis and returns a structured dictionary result.
        """
        pass
