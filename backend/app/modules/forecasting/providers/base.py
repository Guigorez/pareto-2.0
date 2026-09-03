"""Provider interface used by the model-agnostic forecast engine."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import ClassVar

from ..schemas import ForecastRequest, ForecastResult


class ForecastProviderUnavailable(RuntimeError):
    """Raised when a requested provider cannot execute in this deployment.

    Provider discovery intentionally keeps unavailable providers visible so an
    agent can explain the capability gap. API routes map this exception to a
    ``503`` instead of leaking it as an opaque internal error.
    """


class ForecastProvider(ABC):
    """Interface implemented by statistical and foundation-model providers."""

    name: ClassVar[str] = "provider"
    version: ClassVar[str] = "1.0.0"

    @abstractmethod
    def forecast(self, request: ForecastRequest) -> ForecastResult:
        """Generate a forecast for one series."""

    def describe(self) -> dict[str, str]:
        """Expose stable provider metadata for provenance and observability."""

        return {"provider": self.name, "version": self.version, "status": "ready"}
