"""
Nala Base Agent
===============
Abstract base class for all Nala specialist procurement and COMEX agents.
"""

from abc import ABC, abstractmethod
from typing import Any, Dict
from sqlalchemy.ext.asyncio import AsyncSession


class BaseNalaAgent(ABC):
    """
    Abstract interface for Nala AI subagents.
    """

    def __init__(self, name: str, role: str):
        self.name = name
        self.role = role

    @abstractmethod
    async def analyze(
        self,
        session: AsyncSession,
        company_id: int,
        **kwargs: Any,
    ) -> Dict[str, Any]:
        """
        Executes domain-specific procurement analysis and returns structured JSON insights.
        """
        pass
